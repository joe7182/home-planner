// Peak cooling load as a range when inputs are estimates (reviewer item, Phase 2 start).
// Method: one input at a time is set to the low and the high end of its stated spread (`cooling.sensitivity`, an
// estimate row); the house is re-evaluated. Then all inputs are set together to the side that lowers / raises the house
// total, giving the low and high ends. Inputs the user has set (override present) are not varied: they are not estimates.
// Pure: G and S are not changed.
import { evalHouse, outdoorProfile, humRatio } from './cooling.js';
import { val, use } from '../assumptions/registry.js';
import { tr } from '../assumptions/trace.js';

const LABEL = {
  'cooling.roofAlpha': 'roof solar absorptance', 'cooling.wallAlpha': 'wall solar absorptance', 'cooling.ach': 'outside air changes per hour',
  'mat.roofSoil.c': 'roof soil specific heat (J/kgK)', 'mat.blockHollow20.R': 'hollow block thermal resistance (m²K/W)',
  'design.Tdb': 'design dry bulb (°C)', 'design.DR': 'design daily range (K)', 'design.WB': 'design wet bulb (°C)',
};
const withLayer = (layers, mat, f) => layers.map((L) => (L.mat === mat ? f(L) : L));
const usesMat = (layers, mat) => layers.some((L) => L.mat === mat);

/** Apply one input value to a copy of S. design.* = the city's design conditions (an estimate city, station rule). */
function apply(S, key, v, ov = {}) {
  if (key === 'design.Tdb') return { ...S, Tdb: v, TO: outdoorProfile(v, S.DR, ov), Wo: humRatio(v, Math.min(S.WB, v)) };
  if (key === 'design.DR') return { ...S, DR: v, TO: outdoorProfile(S.Tdb, v, ov) };
  if (key === 'design.WB') return { ...S, WB: v, Wo: humRatio(S.Tdb, Math.min(v, S.Tdb)) };
  if (key === 'cooling.roofAlpha') return { ...S, rAlpha: v };
  if (key === 'cooling.wallAlpha') return { ...S, wAlpha: v };
  if (key === 'cooling.ach') return { ...S, ach: v };
  if (key === 'mat.roofSoil.c') return { ...S, roofLayers: withLayer(S.roofLayers, 'roofSoil', (L) => ({ ...L, c: v })) };
  if (key === 'mat.blockHollow20.R') {
    const wallLayers = withLayer(S.wallLayers, 'blockHollow20', (L) => ({ ...L, lambda: L.d / v }));
    const Uwall = 1 / (S.wallRs.Rse + S.wallRs.Rsi + wallLayers.reduce((s, L) => s + L.d / L.lambda, 0));
    return { ...S, wallLayers, Uwall };
  }
  throw new Error('unknown sensitivity input ' + key);
}

function applies(S, key) {
  if (key === 'mat.roofSoil.c') return usesMat(S.roofLayers || [], 'roofSoil');
  if (key === 'mat.blockHollow20.R') return usesMat(S.wallLayers || [], 'blockHollow20');
  return true;
}

const peaks = (G, S, ov, cache) => { const out = []; for (const F of evalHouse(G, S, ov, cache)) for (const u of F.units) if (u.unit.cond) out.push(u.peak.T); return out; };
const sum = (a) => a.reduce((s, x) => s + x, 0);

/**
 * @returns {base, low, high, units:[{name, base, low, high}], items:[{key,label,lo,hi,peakLo,peakHi}], trace}
 * Peaks are the sum of room peaks (each room's own peak hour), as used for AC sizing.
 */
export function peakRange(G, S, ov = {}, extra = {}) {
  if (S.mode !== 'v3') throw new Error('peakRange needs v3 settings (ISO 13786 layers)');
  const cache = new Map(); const ranges = { ...val('cooling.sensitivity', ov), ...extra };
  const baseU = peaks(G, S, ov, cache); const base = sum(baseU);
  const items = [];
  for (const [key, [lo, hi]] of Object.entries(ranges)) {
    if (Object.prototype.hasOwnProperty.call(ov, key) || !applies(S, key)) continue;
    const pLo = sum(peaks(G, apply(S, key, lo, ov), ov, cache)), pHi = sum(peaks(G, apply(S, key, hi, ov), ov, cache));
    items.push({ key, label: LABEL[key], lo, hi, peakLo: pLo, peakHi: pHi });
  }
  let Slow = S, Shigh = S;
  for (const it of items) {
    const upIsHi = it.peakHi >= it.peakLo;
    Shigh = apply(Shigh, it.key, upIsHi ? it.hi : it.lo, ov); Slow = apply(Slow, it.key, upIsHi ? it.lo : it.hi, ov);
  }
  const lowU = peaks(G, Slow, ov, cache), highU = peaks(G, Shigh, ov, cache);
  const names = []; G.floors.forEach((F, fi) => { for (const u of F.units) if (u.cond) names.push({ name: u.name, id: u.id, fi }); });
  const units = baseU.map((b, i) => ({ ...names[i], base: b, low: Math.min(b, lowU[i]), high: Math.max(b, highU[i]) }));
  const low = Math.min(base, sum(lowU)), high = Math.max(base, sum(highU));
  return {
    base, low, high, units, items,
    trace: tr([low, high], 'W', 'cooling.peakRange', { baseW: base, lowW: low, highW: high, varied: items.map((i) => ({ key: i.key, lo: i.lo, hi: i.hi, peakLo: Math.round(i.peakLo), peakHi: Math.round(i.peakHi) })) }, {
      assumptions: [use('cooling.sensitivity', ov), ...(Object.keys(extra).length ? [use('city.estimateSpread', ov)] : [])],
      warnings: items.length ? [{ key: 'results.rangeInputs', params: { n: items.length } }] : [],
    }),
  };
}
