// Independent check for ISO 13786: Crank–Nicolson finite differences, outside air cos(ωt), inside air 0.
/** FD simulation: outside air θe(t) = cos(ωt), inside air 0. Returns amplitude ratio |q_i|/1 and lag (h) of the inside flux. */
export function fdSim(layers, Rse, Rsi, periodH = 24) {
  const nodes = []; // node properties: thickness share, capacity, conductance to next
  for (const L of layers) { const n = Math.max(8, Math.ceil(L.d / 0.005)); for (let i = 0; i < n; i++) nodes.push({ dx: L.d / n, k: L.lambda, C: L.rho * L.c * L.d / n }); }
  const N = nodes.length; const G = []; // conductance between node i and i+1 (half cells)
  for (let i = 0; i < N - 1; i++) G.push(1 / (nodes[i].dx / (2 * nodes[i].k) + nodes[i + 1].dx / (2 * nodes[i + 1].k)));
  const Ge = 1 / (Rse + nodes[0].dx / (2 * nodes[0].k)), Gi = 1 / (Rsi + nodes[N - 1].dx / (2 * nodes[N - 1].k));
  const P = periodH * 3600, dt = 30, steps = Math.round(P / dt), w = 2 * Math.PI / P;
  const T = new Float64Array(N); const a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), d = new Float64Array(N);
  let qs = [];
  for (let cyc = 0; cyc < 12; cyc++) {
    for (let s = 0; s < steps; s++) {
      const t0 = (cyc * steps + s) * dt, te0 = Math.cos(w * t0), te1 = Math.cos(w * (t0 + dt));
      for (let i = 0; i < N; i++) {
        const gl = i === 0 ? Ge : G[i - 1], gr = i === N - 1 ? Gi : G[i]; const Tl0 = i === 0 ? te0 : T[i - 1], Tr0 = i === N - 1 ? 0 : T[i + 1];
        const Cd = nodes[i].C / dt;
        a[i] = i === 0 ? 0 : -gl / 2; c[i] = i === N - 1 ? 0 : -gr / 2; b[i] = Cd + (gl + gr) / 2;
        d[i] = Cd * T[i] + (gl * (Tl0 - T[i]) + gr * (Tr0 - T[i])) / 2 + (i === 0 ? gl / 2 * te1 : 0);
      }
      for (let i = 1; i < N; i++) { const m = a[i] / b[i - 1]; b[i] -= m * c[i - 1]; d[i] -= m * d[i - 1]; }
      T[N - 1] = d[N - 1] / b[N - 1]; for (let i = N - 2; i >= 0; i--) T[i] = (d[i] - c[i] * T[i + 1]) / b[i];
      if (cyc === 11) qs.push({ t: (s + 1) * dt, q: Gi * T[N - 1] }); // flux into the room
    }
  }
  // fundamental Fourier component of q over the last period
  let re = 0, im = 0; for (const { t, q } of qs) { re += q * Math.cos(w * t); im += q * Math.sin(w * t); }
  re *= 2 / qs.length; im *= 2 / qs.length; const amp = Math.hypot(re, im); let lag = Math.atan2(im, re) / w / 3600; if (lag < 0) lag += periodH;
  return { amp, lag };
}

