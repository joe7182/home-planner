// Material take-off (bricks/blocks, mortar, plaster, slab concrete) and finishes, ported from A and B.
// Every result is addressable by a stable item key (B's CSV names), so later tools (quote checker, "what changes the
// cost") can read and compare quantities without parsing tables.
//   mode 'A'  : A's rules exactly (floor and slab include open yards; terrace slab counted twice is not possible in A).
//   mode 'v3' : open yards are not floor or slab; a terrace slab is counted once (on its own floor), not again as the
//               roof of the room below; walls use B's unit-depth and hollow-block mortar rules.
import { buildWalls, floorBox, boxSide } from '../geometry/walls.js';
import { placeOpenings, riseParts } from '../geometry/openings.js';
import { floorH, tallLimit } from '../geometry/heights.js';
import { uncoveredPolys, OPEN_SKY } from '../geometry/roof.js';
import { area } from '../geometry/polygon.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { val, use } from '../assumptions/registry.js';
import { tr } from '../assumptions/trace.js';

/** Units per m² of wall and the depth of the unit laid in it (B v2.8 `unitsPerM2`; A is the same for its presets). */
export function unitsPerM2(q, t) {
  const stretcher = Math.abs(t - q.uW) <= Math.abs(t - q.uL); const faceL = stretcher ? q.uL : q.uW; const depthU = stretcher ? q.uW : q.uL;
  const layers = Math.max(1, Math.round(t / depthU)); const depth = Math.min(depthU, t / layers);
  return { n: layers / ((faceL + q.joint) * (q.uH + q.joint)), stretcher, layers, faceL, depth, mismatch: t / layers - depthU > 0.02 };
}

/** One wall class: units, wet and dry mortar, cement and sand (m³). */
export function wallRow(area, t, q, ov = {}) {
  const u = unitsPerM2(q, t); const units = area * u.n; const wetFull = area * t - units * u.faceL * q.uH * u.depth;
  const hf = q.hollow ? (q.hollowF ?? 1) : 1; const wet = Math.max(0, wetFull) * hf; const dry = wet * val('qty.dryFactorMortar', ov);
  return { area, t, n: u.n, units, wet, dry, cem: dry / (1 + q.mixM), sand: dry * q.mixM / (1 + q.mixM), layers: u.layers, faceL: u.faceL, depth: u.depth, mismatch: u.mismatch, hf };
}

const fenceHeight = (run, fl, fi, project, box, ov) => {
  const F = project.fences || {};
  if (fi > 0 || run.parapet) return F.parapet ?? val('qty.parapetHeight', ov);
  return boxSide(run, box) === project.street ? (F.front ?? val('qty.fenceFront', ov)) : (F.side ?? val('qty.fenceSide', ov));
};

export function takeoffFloor(project, fi, q, mode = 'v3', ov = {}) {
  const fl = project.floors[fi], above = project.floors[fi + 1] || null, H = floorH(project, fi);
  const runs = buildWalls(fl); const box = floorBox(fl); const { placed } = placeOpenings(fl, H, runs, tallLimit(project, fi, q.slabT));
  // the upper part of a window rising from the floor below takes its area out of this floor's wall (riseParts)
  const up = fi > 0 ? riseParts(placeOpenings(project.floors[fi - 1], floorH(project, fi - 1), undefined, tallLimit(project, fi - 1, q.slabT)).placed, floorH(project, fi - 1), q.slabT, runs).parts : [];
  let extArea = 0, intArea = 0, extLen = 0, intLen = 0, openExt = 0, openInt = 0, fenceArea = 0, fenceLen = 0, railLen = 0;
  const fh = new Map();
  for (const run of runs) {
    if (run.rail) { railLen += run.len; continue; }
    if (run.shaftOuter) { fenceLen += run.len; fenceArea += run.len * H; continue; } // A: outer walls of a light well, full height
    if (run.fence || run.parapet) { const h = fenceHeight(run, fl, fi, project, box, ov); fh.set(run.key, h); fenceLen += run.len; fenceArea += run.len * h; continue; }
    if (run.ext) { extLen += run.len; extArea += run.len * H; } else { intLen += run.len; intArea += run.len * H; }
  }
  let doors = 0, winArea = 0;
  for (const { op, run } of placed) {
    if (op.type === 'door') doors++; else if (op.type === 'window') winArea += op.w * op.h;
    const inWall = op.w * Math.max(0, Math.min(op.h, H - (op.sill || 0))); // a rise-2 window: only the part in this floor's wall
    if (fh.has(run.key)) fenceArea -= op.w * Math.min(op.h, fh.get(run.key)); else if (run.ext) openExt += inWall; else openInt += inWall;
  }
  for (const { op } of up) openExt += op.w * Math.min(op.h, H);
  fenceArea = Math.max(0, fenceArea);
  const netExt = Math.max(0, extArea - openExt), netInt = Math.max(0, intArea - openInt);
  const rows = [{ key: 'ext', ...wallRow(netExt, q.tExt, q, ov) }, { key: 'int', ...wallRow(netInt, q.tInt, q, ov) }];
  if (fenceArea > 0) rows.push({ key: 'fence', ...wallRow(fenceArea, q.tExt, q, ov) });
  const dm = val('qty.dryFactorMortar', ov), dc = val('qty.dryFactorConcrete', ov); const [mc, ms, mg] = val('qty.concreteMix', ov); const mt = mc + ms + mg;
  const plasterArea = 2 * (netExt + netInt + fenceArea), pDry = plasterArea * q.plasterT * dm;
  const sum = (types) => fl.rooms.filter((r) => types(r.type)).reduce((s, r) => s + area(r.poly), 0);
  // v3: tiles and ceilings cover the clear floor between the wall faces (geometry/clear.js); A: the polygons
  const T = mode === 'A' ? null : planWalls(project); const C = T ? clearRooms(fl, T, runs) : null;
  const sumClear = (types) => (C ? fl.rooms.filter((r) => types(r.type)).reduce((s, r) => s + C.rooms.get(r.id).area, 0) : sum(types));
  let floor, slabArea, roofArea;
  if (mode === 'A') {
    floor = sum((t) => t !== 'shaft'); slabArea = sum((t) => t !== 'shaft' && t !== 'stairs');
    roofArea = uncoveredPolys(fl, above).reduce((s, p) => s + area(p.poly), 0);
  } else {
    floor = sum((t) => t === 'room' || t === 'stairs'); slabArea = sum((t) => t === 'room' || t === 'terrace');
    const skyNoTerrace = new Set([...OPEN_SKY].filter((t) => t !== 'terrace'));
    roofArea = uncoveredPolys(fl, above, { skyAbove: skyNoTerrace }).reduce((s, p) => s + area(p.poly), 0);
  }
  const cVol = (slabArea + roofArea) * q.slabT, cDry = cVol * dc;
  return {
    name: fl.name, rows, extLen, intLen, fenceLen, railLen, openExt, openInt, netExt, netInt, fenceArea, plasterArea, pDry,
    pCem: pDry / (1 + q.mixP), pSand: pDry * q.mixP / (1 + q.mixP), floor, slabArea, roofArea, cVol, cCem: cDry * mc / mt, cSand: cDry * ms / mt, cGravel: cDry * mg / mt,
    units: rows.reduce((s, r) => s + r.units, 0), mCem: rows.reduce((s, r) => s + r.cem, 0), mSand: rows.reduce((s, r) => s + r.sand, 0),
    doors, winArea, ceil: sumClear((t) => !['shaft', 'terrace', 'void', 'open'].includes(t)), tileArea: sumClear((t) => (mode === 'A' ? t !== 'shaft' && t !== 'stairs' : t === 'room' || t === 'terrace')), paintIn: netExt + 2 * netInt, paintOut: netExt,
  };
}

/**
 * Whole house. q = {uL,uH,uW,tExt,tInt,joint,hollow,hollowF,mixM,mixP,plasterT,slabT}; waste from q or the registry.
 * Returns floors, totals and `items` keyed by stable names with unit and trace.
 */
export function takeoff(project, q, mode = 'v3', ov = {}) {
  const floors = project.floors.map((_, i) => takeoffFloor(project, i, q, mode, ov)); const S = (k) => floors.reduce((s, F) => s + (F[k] || 0), 0);
  const wU = q.wasteU ?? val('qty.wasteUnits', ov), wM = q.wasteM ?? val('qty.wasteMortar', ov);
  const bags = (v) => v * val('qty.cementDensity', ov) / val('qty.bag', ov);
  const T = { totalUnits: S('units') * (1 + wU), mCem: S('mCem') * (1 + wM), mSand: S('mSand') * (1 + wM), pCem: S('pCem') * (1 + wM), pSand: S('pSand') * (1 + wM), cCem: S('cCem'), cSand: S('cSand'), cGravel: S('cGravel'), floorArea: S('floor'), cVol: S('cVol') };
  T.cementBags = bags(T.mCem + T.pCem + T.cCem); T.sandTotal = T.mSand + T.pSand + T.cSand; T.gravelTotal = T.cGravel;
  const rebar = T.cVol * val('qty.rebarPerM3', ov), tiles = S('tileArea') * (1 + val('qty.tileWaste', ov));
  const A = (keys) => keys.map((k) => use(k, ov));
  const item = (key, qty, unit, inputs, keys) => [key, { qty, unit, trace: tr(qty, unit, 'qty.' + key, inputs, { assumptions: A(keys) }) }];
  const items = Object.fromEntries([
    item('bricks_or_blocks', T.totalUnits, 'pcs', { beforeWaste: S('units'), waste: wU }, ['qty.wasteUnits']),
    item('cement_bags_50kg', T.cementBags, 'bag', { mortar: bags(T.mCem), plaster: bags(T.pCem), concrete: bags(T.cCem) }, ['qty.cementDensity', 'qty.bag', 'qty.dryFactorMortar', 'qty.dryFactorConcrete', 'qty.concreteMix', 'qty.wasteMortar']),
    item('sand', T.sandTotal, 'm3', { mortar: T.mSand, plaster: T.pSand, concrete: T.cSand }, ['qty.dryFactorMortar', 'qty.dryFactorConcrete', 'qty.concreteMix']),
    item('gravel', T.gravelTotal, 'm3', { concreteM3: T.cVol }, ['qty.dryFactorConcrete', 'qty.concreteMix']),
    item('rebar', rebar, 'kg', { concreteM3: T.cVol }, ['qty.rebarPerM3']),
    item('floor_tiles', tiles, 'm2', { floorArea: S('tileArea') }, ['qty.tileWaste']),
    item('paint_interior_incl_ceilings', S('paintIn') + S('ceil'), 'm2', { walls: S('paintIn'), ceilings: S('ceil') }, []),
    item('paint_exterior', S('paintOut'), 'm2', {}, []),
    item('doors', S('doors'), 'pcs', {}, []),
    item('windows_area', S('winArea'), 'm2', {}, []),
    item('concrete', T.cVol, 'm3', { slabT: q.slabT }, []),
  ]);
  floors.forEach((F, i) => { for (const [k, v, u] of [['floor_area', F.floor, 'm2'], ['exterior_wall_length', F.extLen, 'm'], ['interior_wall_length', F.intLen, 'm'], ['fence_length', F.fenceLen, 'm'], ['roof_area', F.roofArea, 'm2'], ['slab_area', F.slabArea, 'm2']]) items[`floor_${i}_${k}`] = { qty: v, unit: u }; });
  return { mode, q, floors, ...T, rebar, tiles, items };
}

/** Cost from user prices only (no invented prices): prices = {itemKey: price per unit}. Missing price → row without cost. */
export function cost(items, prices, floorArea) {
  let total = 0; const rows = [];
  for (const [key, it] of Object.entries(items)) {
    if (!(key in prices)) continue; const p = prices[key]; const c = p > 0 ? it.qty * p : null; if (c != null) total += c;
    rows.push({ key, qty: it.qty, unit: it.unit, price: p > 0 ? p : null, cost: c });
  }
  return { rows, total, perM2: floorArea > 0 ? total / floorArea : null, missing: rows.filter((r) => r.price == null).map((r) => r.key) };
}
