// Quantities & cost results with traces. The take-off itself is calc/quantities.js (unchanged, so the legacy tests hold):
// this module runs it once with the settings of the project, explains each number afterwards (every value of a trace is
// exactly the calculation's number), moves the estimate inputs within their stated spread to give each quantity a range,
// and prices the items with the user's own prices only (project.prices; no price is built in).
//
// project.prices: { <item key>: unit price > 0, …, currency?: string }. Keys are the take-off item keys (PRICEABLE).
import { takeoff, cost, unitsPerM2 } from '../calc/quantities.js';
import { MASONRY, MASONRY_SOURCE } from '../data/masonry.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input, dataRow } from '../assumptions/trace.js';
import { floorH } from '../geometry/heights.js';

/** Items shown, in this order. Priceable = B's cost items (concrete is priced through its cement, sand and gravel). */
export const ITEMS = ['bricks_or_blocks', 'cement_bags_50kg', 'sand', 'gravel', 'rebar', 'concrete', 'floor_tiles', 'paint_interior_incl_ceilings', 'paint_exterior', 'doors', 'windows_area'];
export const PRICEABLE = ITEMS.filter((k) => k !== 'concrete');
/** Estimate inputs that move each item (for its range). */
const MOVES = {
  bricks_or_blocks: ['qty.wasteUnits'],
  cement_bags_50kg: ['qty.wasteMortar', 'qty.cementDensity', 'qty.dryFactorMortar', 'qty.dryFactorConcrete', 'qty.hollowMortarShare'],
  sand: ['qty.wasteMortar', 'qty.dryFactorMortar', 'qty.dryFactorConcrete', 'qty.hollowMortarShare'],
  gravel: ['qty.dryFactorConcrete'], rebar: ['qty.rebarPerM3'], floor_tiles: ['qty.tileWaste'],
};

/** Prices the user typed, cleaned: only positive numbers of known items. */
export function pricesOf(project) {
  const p = project.prices || {}; const out = {};
  for (const k of PRICEABLE) if (typeof p[k] === 'number' && Number.isFinite(p[k]) && p[k] > 0) out[k] = p[k];
  return out;
}
export const currencyOf = (project) => (project.prices && typeof project.prices.currency === 'string' ? project.prices.currency : '');

/** Run the take-off with every estimate input of the spread at its low (side 0) or high (side 1) end; user values stay. */
function takeoffAt(project, s, ov, spread, side) {
  const o = { ...ov }; for (const [k, v] of Object.entries(spread)) if (!(k in ov)) o[k] = v[side];
  const q = { ...s.q, hollowF: 'qty.hollowMortarShare' in ov ? s.q.hollowF : spread['qty.hollowMortarShare'][side] };
  return takeoff(project, q, 'v3', o);
}

export function quantityResults(project, s, ov = {}) {
  const q = s.q; const T = takeoff(project, q, 'v3', ov); const A = (keys) => keys.map((k) => use(k, ov));
  const F = T.floors; const S = (k) => F.reduce((a, x) => a + (x[k] || 0), 0);
  const def = new Set(s.defaulted || []); const choice = (k, v, unit = '-') => input(v, unit, def.has(k) ? 'assumed (not chosen yet)' : 'your choice');
  const M = MASONRY[s.masonry].q;
  const masonryRow = dataRow('masonry.' + s.masonry, { unitCm: [M.uL, M.uH, M.uW].map((x) => +(x * 100).toFixed(1)), wallExtM: M.tExt, wallIntM: M.tInt, jointM: M.joint, hollow: M.hollow, mortarMix: '1:' + M.mixM }, 'm, -', 'estimate', MASONRY_SOURCE);
  const plasterRows = [
    dataRow('masonry.plasterMm', s.plasterMm, 'mm', def.has('plasterMm') ? 'design-rule' : 'user', def.has('plasterMm') ? 'A default plaster thickness 12 mm on every wall face (calculation choices; project.calc.plasterMm)' : 'your plaster thickness (project.calc.plasterMm)'),
    dataRow('masonry.plasterMix', '1:' + s.mixP, 'cement:sand', def.has('mixP') ? 'design-rule' : 'user', def.has('mixP') ? 'A default plaster mix 1:4 (calculation choices; project.calc.mixP)' : 'your plaster mix (project.calc.mixP)'),
  ];
  const roofDef = def.has('roof');
  const slabRow = dataRow('masonry.slabFromRoof', q.slabT, 'm', 'design-rule', `thickness of the concrete layer of the roof construction "${s.roof}" (${Math.round(q.slabT * 100)} cm), used for every slab and for the storey height; A used 10 cm`);
  const hollowRows = q.hollow ? A(['qty.hollowMortarShare']) : [];
  const nExt = unitsPerM2(q, q.tExt).n, nInt = unitsPerM2(q, q.tInt).n;
  const r2 = (x) => Math.round(x * 100) / 100;

  // ---- measured quantities (exact: your plan)
  const m = (v, unit, inputs) => tr(v, unit, 'plan.measure', inputs);
  const floorRows = F.map((x, fi) => ({
    name: x.name, index: fi,
    floorArea: m(x.floor, 'm²', { floor: x.name, what: { key: 'trace.what.roomsStairs' } }),
    slabArea: m(x.slabArea, 'm²', { floor: x.name, what: { key: 'trace.what.roomsTerraces' } }),
    roofArea: m(x.roofArea, 'm²', { floor: x.name, what: { key: 'trace.what.roofUncovered' } }),
    extLen: m(x.extLen, 'm', { floor: x.name, what: { key: 'trace.what.extWalls' } }),
    intLen: m(x.intLen, 'm', { floor: x.name, what: { key: 'trace.what.intWalls' } }),
    netExt: m(x.netExt, 'm²', { floor: x.name, wallLengthM: x.extLen, storeyHeightM: input(floorH(project, fi), 'm', 'your plan'), openingsM2: x.openExt }),
    netInt: m(x.netInt, 'm²', { floor: x.name, wallLengthM: x.intLen, storeyHeightM: input(floorH(project, fi), 'm', 'your plan'), openingsM2: x.openInt }),
    fence: m(x.fenceArea, 'm²', { floor: x.name, fenceLengthM: x.fenceLen }),
  }));
  const floorArea = m(T.floorArea, 'm²', { what: { key: 'trace.what.roomsStairsAll' } });

  // ---- the items, each value exactly the take-off's
  const concrete = tr(T.items.concrete.qty, 'm³', 'qty.concrete', {
    slabAreaM2: input(r2(S('slabArea')), 'm²', 'your plan (rooms and terraces)'), roofAreaM2: input(r2(S('roofArea')), 'm²', 'your plan (roof not covered by the floor above)'),
    slabThicknessFromRoofM: q.slabT, roofConstruction: choice('roof', s.roof),
  }, { assumptions: [slabRow], warnings: roofDef ? [{ key: 'qtb.w.slabDefaultRoof', params: { cm: Math.round(q.slabT * 100) } }] : [] });
  const mixRows = A(['qty.dryFactorConcrete', 'qty.concreteMix']);
  const wallsIn = {
    masonry: choice('masonry', s.masonry), netWallAreaExtM2: input(r2(S('netExt')), 'm²', 'your plan'), unitsPerM2Ext: nExt,
    netWallAreaIntM2: input(r2(S('netInt')), 'm²', 'your plan'), unitsPerM2Int: nInt, fenceAreaM2: input(r2(S('fenceArea')), 'm²', 'your plan (fences and parapets)'),
  };
  const bags = (v) => v * val('qty.cementDensity', ov) / val('qty.bag', ov);
  const traces = {
    bricks_or_blocks: tr(T.items.bricks_or_blocks.qty, 'pcs', 'qty.bricks_or_blocks', { ...wallsIn, beforeWaste: S('units'), waste: val('qty.wasteUnits', ov) },
      { assumptions: [masonryRow, ...A(['qty.wasteUnits'])] }),
    cement_bags_50kg: tr(T.items.cement_bags_50kg.qty, 'bag', 'qty.cement_bags_50kg', {
      mortar: bags(T.mCem), plaster: bags(T.pCem), concrete: bags(T.cCem), mortarMix: '1:' + q.mixM, plasterMix: '1:' + q.mixP,
      plasterAreaM2: input(r2(S('plasterArea')), 'm²', 'your plan (both faces of every wall)'), plasterThicknessMm: s.plasterMm, concreteM3: concrete,
    }, { assumptions: [masonryRow, ...plasterRows, ...hollowRows, ...A(['qty.cementDensity', 'qty.bag', 'qty.dryFactorMortar', 'qty.wasteMortar']), ...mixRows] }),
    sand: tr(T.items.sand.qty, 'm³', 'qty.sand', { mortar: T.mSand, plaster: T.pSand, concrete: T.cSand, mortarMix: '1:' + q.mixM, plasterMix: '1:' + q.mixP, concreteM3: concrete },
      { assumptions: [masonryRow, ...plasterRows, ...hollowRows, ...A(['qty.dryFactorMortar', 'qty.wasteMortar']), ...mixRows] }),
    gravel: tr(T.items.gravel.qty, 'm³', 'qty.gravel', { concreteM3: concrete }, { assumptions: mixRows }),
    rebar: tr(T.items.rebar.qty, 'kg', 'qty.rebar', { concreteM3: concrete, kgPerM3: val('qty.rebarPerM3', ov) }, { assumptions: A(['qty.rebarPerM3']) }),
    concrete,
    floor_tiles: tr(T.items.floor_tiles.qty, 'm²', 'qty.floor_tiles', { floorAreaM2: input(r2(S('tileArea')), 'm²', 'your plan (clear floor of rooms and terraces, between the wall faces)'), waste: val('qty.tileWaste', ov) }, { assumptions: A(['qty.tileWaste']) }),
    paint_interior_incl_ceilings: tr(T.items.paint_interior_incl_ceilings.qty, 'm²', 'qty.paint_interior_incl_ceilings', { wallFacesM2: input(r2(S('paintIn')), 'm²', 'your plan (inside face of outside walls + both faces of inside walls, without openings)'), ceilingsM2: input(r2(S('ceil')), 'm²', 'your plan') }),
    paint_exterior: tr(T.items.paint_exterior.qty, 'm²', 'qty.paint_exterior', { outsideWallsM2: input(r2(S('paintOut')), 'm²', 'your plan (outside face, without openings)') }),
    doors: tr(T.items.doors.qty, 'pcs', 'qty.doors', { doors: input(S('doors'), 'pcs', 'your plan') }),
    windows_area: tr(T.items.windows_area.qty, 'm²', 'qty.windows_area', { windowAreaM2: input(r2(S('winArea')), 'm²', 'your plan') }),
  };

  // ---- ranges: estimate inputs moved within their stated spread, all to the low end, then all to the high end
  const spreadRow = use('qty.sensitivity', ov); const spread = spreadRow.value;
  const lo = takeoffAt(project, s, ov, spread, 0), hi = takeoffAt(project, s, ov, spread, 1);
  for (const [k, keys] of Object.entries(MOVES)) {
    const t = traces[k]; const moved = keys.filter((x) => !(x in ov) && (x !== 'qty.hollowMortarShare' || q.hollow));
    if (!moved.length) continue;
    const a = lo.items[k].qty, b = hi.items[k].qty;
    t.range = { low: Math.min(a, b, t.value), high: Math.max(a, b, t.value), items: moved.map((x) => ({ key: x, lo: spread[x][0], hi: spread[x][1] })) };
    t.assumptions.push(spreadRow);
  }
  /** A range as a trace of its own ([low, high]): opens the quantity it belongs to. */
  const rangeTrace = (t, unit) => (t.range ? tr([t.range.low, t.range.high], unit, 'qty.range', { quantity: t }, { assumptions: [spreadRow] }) : null);

  // ---- cost (your prices only)
  const prices = pricesOf(project); const cur = currencyOf(project); const C = cost(T.items, prices, T.floorArea);
  const items = ITEMS.map((k) => ({ key: k, qty: T.items[k].qty, unit: T.items[k].unit, trace: traces[k], rangeTrace: rangeTrace(traces[k], traces[k].unit), priceable: PRICEABLE.includes(k), price: prices[k] ?? null, costTrace: null }));
  let costTotal = null, costPerM2 = null, costRange = null;
  if (C.rows.length) {
    const ins = {}; let low = 0, high = 0;
    for (const row of C.rows) {
      const it = items.find((x) => x.key === row.key); const t = it.trace;
      const price = { value: row.price, unit: cur, status: 'user', source: 'your price (project.prices.' + row.key + ')' };
      it.costTrace = tr(row.cost, cur, 'qty.cost', { quantity: t, unitPrice: price },
        t.range ? { range: { low: t.range.low * row.price, high: t.range.high * row.price, items: t.range.items } } : {});
      ins[row.key] = it.costTrace; low += (t.range ? t.range.low : t.value) * row.price; high += (t.range ? t.range.high : t.value) * row.price;
    }
    costTotal = tr(C.total, cur, 'qty.costTotal', ins, { range: { low, high, items: [] }, warnings: [{ key: 'qtb.w.costNotIncluded', params: {} }] });
    costRange = rangeTrace(costTotal, cur);
    costPerM2 = C.perM2 == null ? null : tr(C.perM2, cur + '/m²', 'qty.costPerM2', { total: costTotal, floorAreaM2: floorArea }, { range: { low: low / T.floorArea, high: high / T.floorArea, items: [] } });
  }

  const notes = { blockSpread: s.warnings.some((w) => w.key === 'results.blockSpread'), warnings: s.warnings.filter((w) => w.key === 'results.wallMismatch'), hollow: !!q.hollow };
  const roots = [...ITEMS.map((k) => traces[k]), ...items.filter((x) => x.rangeTrace).map((x) => x.rangeTrace), ...(costRange ? [costRange] : []), ...items.filter((x) => x.costTrace).map((x) => x.costTrace), ...(costTotal ? [costTotal] : []), ...(costPerM2 ? [costPerM2] : []), floorArea,
    ...floorRows.flatMap((r) => [r.floorArea, r.slabArea, r.roofArea, r.extLen, r.intLen, r.netExt, r.netInt, r.fence])];
  return {
    takeoff: T, items, floors: floorRows, floorArea, masonry: s.masonry, slabT: q.slabT, roof: s.roof,
    cost: C.rows.length ? { rows: C.rows, total: C.total, perM2: C.perM2, currency: cur, totalTrace: costTotal, rangeTrace: costRange, perM2Trace: costPerM2, priced: C.rows.length } : null,
    currency: cur, notes, traces: roots,
  };
}
