// Glass & upgrades results (Phase 3a): what each single change does to the house cooling peak (sum of room peaks, the
// number the ACs are chosen from): every other glass type, film, curtain, outside shutters, roof and outside wall. The
// cooling calculation is run again with the one choice changed (calc/cooling.js evalHouse on the same prepared house,
// one shared ISO 13786 cache: the geometry and the sun on the windows do not depend on these choices). Each new peak
// carries a range: today's estimate spreads (cooling.sensitivity) applied in the same direction as for today's total.
// The glass/film guide lists the table values (SHGC, U, VLT) with what they mean for one m² of window.
import { evalHouse, v3Settings, outdoorProfile, humRatio } from '../calc/cooling.js';
import { pickAC } from '../calc/acSelect.js';
import * as MAT from '../data/materials.js';
import { CONSTRUCTIONS } from '../data/materials.js';
import { GLASS, FILMS, CURTAINS, glassRow, filmRow } from '../data/glazing.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input, dataRow } from '../assumptions/trace.js';
import { coolingSetup, coolingResults, shgcTrace, constructionTrace } from './cooling.js';

const GLAZING_SRC = 'old tool A glazing table ("typical published values", no source named)';
const AC_KEYS = ['ac.sizes', 'ac.tolerance', 'ac.designMargin', 'ac.shr', 'ac.derate', 'ac.minLoad'];
const slabOf = (roofId) => { const L = CONSTRUCTIONS[roofId].layers.find((x) => x.mat === 'concreteRC'); return L ? L.d : 0.15; };

/** v3 settings S for a set of choices (the same steps as coolingSetup, without preparing the house again). */
export function settingsFor(project, s2, site, ov = {}) {
  const shg = shgcTrace(s2, ov); const g = GLASS[s2.glass];
  const S = { ...v3Settings(site, { wall: s2.wall, roof: s2.roof, interior: s2.interior, glassU: g.U, shgc: shg.shgc, iac: shg.iac, extF: shg.ext, unit: s2.acUnit === 'std' ? 'std' : 't3' }, MAT, ov), wallH: project.wallH };
  if (s2.acUnit === 'inv') S.unit = 'inv';
  return { S, shg };
}

// The estimate inputs of the cooling range, applied to a copy of S (same rules as calc/sensitivity.js).
const withLayer = (layers, mat, f) => layers.map((L) => (L.mat === mat ? f(L) : L));
const usesMat = (layers, mat) => layers.some((L) => L.mat === mat);
export function applySpread(S, key, v, ov = {}) {
  // design.*: the design conditions of an estimate city (no station), as in calc/sensitivity.js (Phase 6b: the upgrades
  // tab threw for these 12 cities)
  if (key === 'design.Tdb') return { ...S, Tdb: v, TO: outdoorProfile(v, S.DR, ov), Wo: humRatio(v, Math.min(S.WB, v)) };
  if (key === 'design.DR') return { ...S, DR: v, TO: outdoorProfile(S.Tdb, v, ov) };
  if (key === 'design.WB') return { ...S, WB: v, Wo: humRatio(S.Tdb, Math.min(v, S.Tdb)) };
  if (key === 'cooling.roofAlpha') return { ...S, rAlpha: v };
  if (key === 'cooling.wallAlpha') return { ...S, wAlpha: v };
  if (key === 'cooling.ach') return { ...S, ach: v };
  if (key === 'mat.roofSoil.c') return usesMat(S.roofLayers, 'roofSoil') ? { ...S, roofLayers: withLayer(S.roofLayers, 'roofSoil', (L) => ({ ...L, c: v })) } : S;
  if (key === 'mat.blockHollow20.R') {
    if (!usesMat(S.wallLayers, 'blockHollow20')) return S;
    const wallLayers = withLayer(S.wallLayers, 'blockHollow20', (L) => ({ ...L, lambda: L.d / v }));
    return { ...S, wallLayers, Uwall: 1 / (S.wallRs.Rse + S.wallRs.Rsi + wallLayers.reduce((a, L) => a + L.d / L.lambda, 0)) };
  }
  throw new Error('unknown sensitivity input ' + key);
}

/** House peak (Σ cooled room peaks) and Σ AC size for settings S. */
function house(G, S, ov, cache) {
  let peak = 0, btu = 0, n = 0;
  for (const F of evalHouse(G, S, ov, cache)) for (const x of F.units) { if (!x.unit.cond) continue; peak += x.peak.T; btu += pickAC(x.peak.T, x.peak.S, S, ov).btu; n++; }
  return { peak, btu, n };
}

/** The alternatives: one change each, relative to today's choices. */
export function alternatives(s) {
  const out = [];
  for (const g of Object.keys(GLASS)) if (g !== s.glass) out.push({ group: 'glass', id: g, change: { glass: g, film: 'none' } });
  for (const f of Object.keys(FILMS)) if (f !== s.film) out.push({ group: 'film', id: f, change: { film: f } });
  for (const c of Object.keys(CURTAINS)) if (c !== s.curtain) out.push({ group: 'curtain', id: c, change: { curtain: c } });
  out.push({ group: 'shutters', id: s.shutters ? 'off' : 'on', change: { shutters: !s.shutters } });
  for (const r of Object.keys(CONSTRUCTIONS)) if (CONSTRUCTIONS[r].kind === 'roof' && r !== s.roof) out.push({ group: 'roof', id: r, change: { roof: r } });
  for (const w of Object.keys(CONSTRUCTIONS)) if (CONSTRUCTIONS[w].kind === 'wall' && w !== s.wall) out.push({ group: 'wall', id: w, change: { wall: w } });
  return out;
}

const vltTrace = (id) => { const f = FILMS[id]; return f && f.vlt != null ? tr(f.vlt, '%', 'glass.film.vlt', { film: input(id, '-', 'your choice') }, { assumptions: [dataRow(`film.${id}.vlt`, f.vlt, '%', 'estimate', GLAZING_SRC)] }) : null; };

/** Today's total AC size (Σ of the unit chosen for each cooled room) as a trace, read from the cooling result alone.
 *  Same number as house(…).btu of today's house (same peaks, same pickAC); exported so a caller that needs only this
 *  total (simple mode headlines) does not run every alternative below. */
export function acTotalTrace(C, ov = {}) {
  const btu = C.units.reduce((a, u) => a + u.ac.btu, 0);
  return tr(btu, 'BTU/h', 'upgrade.acBtu', { cooledRooms: C.units.length, housePeakW: C.total }, { assumptions: AC_KEYS.map((k) => use(k, ov)) });
}

/** Upgrade results. @param R getResults(project) (uses R.cooling() for today's total) */
export function upgradeResults(project, s, ov = {}, R) {
  const C = R && R.cooling ? R.cooling() : coolingResults(project, s, ov);
  if (!C.units.length) return { none: true, rows: [], guide: guide(s, ov), traces: guideTraces(guide(s, ov)) };
  const set = coolingSetup(project, s, ov); const cache = new Map();
  const items = C.range.items.map((i) => ({ key: i.key, up: i.peakHi >= i.peakLo ? i.hi : i.lo, down: i.peakHi >= i.peakLo ? i.lo : i.hi }));
  const spread = (S, side, list) => list.reduce((x, i) => applySpread(x, i.key, i[side], ov), S);
  const usedKeys = new Set(items.map((i) => i.key)); const ranges = val('cooling.sensitivity', ov);
  // an estimate input that today's house does not have (e.g. a hollow-block wall chosen as the change): its direction is
  // found on the changed house, one input at a time, as calc/sensitivity.js does for today's house
  const extra = (G, S2) => Object.entries(ranges).filter(([k]) => !usedKeys.has(k) && !Object.prototype.hasOwnProperty.call(ov, k) && applySpread(S2, k, ranges[k][0], ov) !== S2)
    .map(([k, [lo, hi]]) => { const up = house(G, applySpread(S2, k, hi, ov), ov, cache).peak >= house(G, applySpread(S2, k, lo, ov), ov, cache).peak; return { key: k, lo, hi, up: up ? hi : lo, down: up ? lo : hi }; });
  const base = house(set.G, set.S, ov, cache);
  const baseLow = C.range.low, baseHigh = C.range.high;
  const acRows = AC_KEYS.map((k) => use(k, ov));
  const today = { peak: C.total, btu: acTotalTrace(C, ov) };
  const rangeItems = C.range.items.map((i) => ({ key: i.key, lo: i.lo, hi: i.hi }));
  const rows = alternatives(s).map((a) => {
    const s2 = { ...s, ...a.change };
    let G = set.G, S2;
    if (slabOf(s2.roof) !== s.slabT) { const set2 = coolingSetup(project, { ...s2, slabT: slabOf(s2.roof) }, ov); G = set2.G; S2 = set2.S; } else S2 = settingsFor(project, s2, set.site, ov).S;
    const shg2 = shgcTrace(s2, ov);
    const h = house(G, S2, ov, cache);
    const more = extra(G, S2); const list = [...items, ...more]; const rangeItems2 = [...rangeItems, ...more.map((i) => ({ key: i.key, lo: i.lo, hi: i.hi }))];
    const lo = Math.min(h.peak, house(G, spread(S2, 'down', list), ov, cache).peak), hi = Math.max(h.peak, house(G, spread(S2, 'up', list), ov, cache).peak);
    const changed = a.group === 'roof' ? { roofU: constructionTrace(s2.roof, 'roof', ov).U } : a.group === 'wall' ? { wallU: constructionTrace(s2.wall, 'wall', ov).U } : { shgcEffective: shg2.trace };
    const peak = tr(h.peak, 'W', 'upgrade.peak', { upgradeChange: input(`${a.group}: ${a.id}`, '-', 'one change to your choices'), ...changed, housePeakTodayW: C.total }, { range: { low: lo, high: hi, items: rangeItems2 } });
    const sv = C.total.value - h.peak; const svA = baseLow - lo, svB = baseHigh - hi;
    const saving = tr(sv, 'W', 'upgrade.saving', { housePeakTodayW: C.total, housePeakWithChangeW: peak }, { range: { low: Math.min(sv, svA, svB), high: Math.max(sv, svA, svB), items: rangeItems2 }, assumptions: [use('cooling.sensitivity', ov)] });
    const pct = tr(sv / C.total.value * 100, '%', 'upgrade.savingPct', { savingW: saving, housePeakTodayW: C.total });
    const btu = tr(h.btu, 'BTU/h', 'upgrade.acBtu', { cooledRooms: h.n, housePeakWithChangeW: peak, acTodayBTU: base.btu }, { assumptions: acRows });
    return { ...a, peak, saving, pct, btu, btuDelta: h.btu - base.btu, vlt: a.group === 'film' ? vltTrace(a.id) : null, shgcEff: shg2.eff, low: lo, high: hi };
  });
  const G2 = guide(s, ov);
  const traces = [today.peak, today.btu, ...rows.flatMap((r) => [r.peak, r.saving, r.pct, r.btu, ...(r.vlt ? [r.vlt] : [])]), ...guideTraces(G2)];
  return { today, base, rows, guide: G2, traces, filmOnDouble: GLASS[s.glass].dbl && s.film !== 'none', warnings: s.warnings };
}

/** Glass and film guide: table values and what they mean for 1 m² of window. */
function guide(s, ov) {
  const I = val('glass.guide.irradiance', ov); const Tin = use('cooling.Tin', ov); const dT = s.design.Tdb.value - Tin.value;
  const glass = Object.entries(GLASS).map(([id, g]) => {
    const rows = glassRow(id); const gi = input(id, '-', 'glass type');
    return {
      id, dbl: g.dbl, current: id === s.glass,
      shgc: tr(g.shgc, '-', 'glass.table', { glass: gi }, { assumptions: [rows.shgc] }),
      U: tr(g.U, 'W/m²K', 'glass.table', { glass: gi }, { assumptions: [rows.U] }),
      solar: tr(g.shgc * I, 'W', 'glass.guide.solar', { glass: gi, shgcGlass: g.shgc, irradianceWPerM2: I }, { assumptions: [rows.shgc, use('glass.guide.irradiance', ov)] }),
      cond: tr(g.U * dT, 'W', 'glass.guide.conduction', { glass: gi, Ug: g.U, Tdb: s.design.Tdb.value, Tin: Tin.value }, { assumptions: [rows.U, s.design.Tdb, Tin] }),
    };
  });
  const films = Object.entries(FILMS).filter(([id]) => id !== 'none').map(([id, f]) => ({
    id, kind: { c: 'ceramic', d: 'dyed', r: 'reflective' }[id[0]], current: id === s.film, vlt: vltTrace(id),
    shgc6: tr(f.shgc, '-', 'glass.table', { film: input(id, '-', 'film type') }, { assumptions: [filmRow(id)] }),
    onGlass: shgcTrace({ ...s, film: id, curtain: 'none', shutters: false }, ov).trace,
  }));
  return { I, dT, glass, films, currentGlass: s.glass };
}
const guideTraces = (G) => [...G.glass.flatMap((g) => [g.shgc, g.U, g.solar, g.cond]), ...G.films.flatMap((f) => [f.vlt, f.shgc6, f.onGlass])];
