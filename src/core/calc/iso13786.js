// EN ISO 13786:2017 periodic heat transfer of a layered wall or roof (transfer-matrix / harmonic method).
// Layer matrix (ISO 13786 §6, eq. for a homogeneous layer), δ = √(λT/(πρc)), ξ = d/δ:
//   Z11 = Z22 = cosh ξ cos ξ + i sinh ξ sin ξ
//   Z12 = −δ/(2λ)·[sinh ξ cos ξ + cosh ξ sin ξ + i(cosh ξ sin ξ − sinh ξ cos ξ)]
//   Z21 = −λ/δ·[sinh ξ cos ξ − cosh ξ sin ξ + i(sinh ξ cos ξ + cosh ξ sin ξ)]
// Surface resistance R: [[1, −R], [0, 1]].  Z = Zs_in · Z_n … Z_1 · Zs_out (outside layer first in `layers`).
// Periodic thermal transmittance Y = −1/Z12; decrement factor f = |Y|/U; time shift = −arg(Y)/ω (mod T).
// Checked against an independent finite-difference simulation in tests/unit/iso13786.test.js.

const c = (re, im = 0) => [re, im];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const mm = (A, B) => [[add(mul(A[0][0], B[0][0]), mul(A[0][1], B[1][0])), add(mul(A[0][0], B[0][1]), mul(A[0][1], B[1][1]))],
  [add(mul(A[1][0], B[0][0]), mul(A[1][1], B[1][0])), add(mul(A[1][0], B[0][1]), mul(A[1][1], B[1][1]))]];

/** Transfer matrix of one homogeneous layer for period T (s). layer = {d m, lambda W/mK, rho kg/m³, c J/kgK} or {R} for an air gap/resistance. */
export function layerMatrix(L, T = 86400) {
  if (L.R != null && L.d == null) return [[c(1), c(-L.R)], [c(0), c(1)]];
  const delta = Math.sqrt(L.lambda * T / (Math.PI * L.rho * L.c)), x = L.d / delta;
  const sh = Math.sinh(x), ch = Math.cosh(x), s = Math.sin(x), co = Math.cos(x);
  const z11 = c(ch * co, sh * s);
  const z12 = c(-delta / (2 * L.lambda) * (sh * co + ch * s), -delta / (2 * L.lambda) * (ch * s - sh * co));
  const z21 = c(-L.lambda / delta * (sh * co - ch * s), -L.lambda / delta * (sh * co + ch * s));
  return [[z11, z12], [z21, z11]];
}

/** Whole element, outside surface → inside surface. */
export function wallMatrix(layers, { Rse, Rsi }, T = 86400) {
  let Z = [[c(1), c(-Rse)], [c(0), c(1)]];
  for (const L of layers) Z = mm(layerMatrix(L, T), Z);
  return mm([[c(1), c(-Rsi)], [c(0), c(1)]], Z);
}

export const thermalResistance = (layers, { Rse, Rsi }) => Rse + Rsi + layers.reduce((s, L) => s + (L.R != null && L.d == null ? L.R : L.d / L.lambda), 0);

/** U (W/m²K), |Y| (W/m²K), decrement f, time shift (h), complex Y — for period T (default 24 h). */
export function dynamicProps(layers, rs, T = 86400) {
  const U = 1 / thermalResistance(layers, rs);
  const Z = wallMatrix(layers, rs, T); const Y = div(c(-1), Z[0][1]);
  const mag = Math.hypot(Y[0], Y[1]); const w = 2 * Math.PI / T;
  let lag = -Math.atan2(Y[1], Y[0]) / w; lag = ((lag % T) + T) % T;
  return { U, Y: mag, f: mag / U, lagH: lag / 3600, Yc: Y };
}

/**
 * Inside surface heat flux (W/m², + into the room) for a 24-value hourly outside (sol-air) temperature profile and a
 * constant inside temperature Ti: q(h) = U(θ̄e − Ti) + Σk Re(Y_k·Ĉ_k·e^{iωk h}). Each harmonic k uses Y at period 24/k h.
 * `cache` (optional Map) keeps Y_k for a construction so hundreds of variants stay fast.
 */
export function harmonicFlux(layers, rs, te, Ti, cache) {
  const n = te.length; const key = cache ? JSON.stringify([layers, rs, n]) : null;
  let Yk = key && cache.get(key);
  if (!Yk) { Yk = []; for (let k = 1; k <= n / 2; k++) Yk[k] = dynamicProps(layers, rs, 86400 / k).Yc; if (key) cache.set(key, Yk); }
  const U = 1 / thermalResistance(layers, rs); const mean = te.reduce((a, b) => a + b, 0) / n;
  const q = new Array(n).fill(U * (mean - Ti));
  for (let k = 1; k <= n / 2; k++) {
    let re = 0, im = 0; for (let h = 0; h < n; h++) { const a = 2 * Math.PI * k * h / n; re += te[h] * Math.cos(a); im -= te[h] * Math.sin(a); }
    re /= n; im /= n; const mult = k === n / 2 ? 1 : 2; const YC = mul(Yk[k], [re, im]);
    for (let h = 0; h < n; h++) { const a = 2 * Math.PI * k * h / n; q[h] += mult * (YC[0] * Math.cos(a) - YC[1] * Math.sin(a)); }
  }
  return q;
}
