// Cooling results with traces: per room the peak (split in its nine parts), the AC unit, the range when estimate
// inputs move; for the house the sum of room peaks and its range. The calculation itself is calc/cooling.js
// (unchanged, so the legacy tests still hold); this module runs it once and explains each number afterwards.
import { prepareHouse, evalHouse, v3Settings, COMP } from '../calc/cooling.js';
import { pickAC } from '../calc/acSelect.js';
import { peakRange } from '../calc/sensitivity.js';
import { designSpread } from '../data/cities.js';
import { dynamicProps } from '../calc/iso13786.js';
import { MATERIALS, CONSTRUCTIONS, SURFACE, propStatus } from '../data/materials.js';
import * as MAT from '../data/materials.js';
import { GLASS, FILMS, CURTAINS, glassRow, filmRow, curtainRow } from '../data/glazing.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input, dataRow } from '../assumptions/trace.js';

const SUN_KEYS = ['sun.position.method', 'sun.ashrae.ABC', 'sun.clearness', 'sun.albedo', 'sun.Y.vertical', 'sun.groundViewVertical', 'sun.step.min', 'sun.designDay'];
const OUTDOOR_KEYS = ['cooling.months', 'cooling.monthOffset', 'cooling.dailyRange.profile', 'cooling.Tin'];
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;

/** Material property rows of a construction (each property with its own source and status). */
export function layerRows(con) {
  const rows = [];
  for (const L of con.layers) {
    const m = MATERIALS[L.mat]; if (!m) continue;
    for (const p of ['lambda', 'rho', 'c']) {
      const extra = m.conflict && p === 'lambda' ? { verify: true, conflict: m.conflict } : {};
      rows.push(dataRow(`mat.${L.mat}.${p}`, m[p], { lambda: 'W/mK', rho: 'kg/m³', c: 'J/kgK' }[p], propStatus(m, p), m.src[p], extra));
    }
  }
  return rows;
}
const surfaceRow = (kind) => { const s = SURFACE[kind]; return dataRow(`surface.${kind}`, { Rsi: s.Rsi, Rse: s.Rse }, 'm²K/W', 'referenced', s.src); };

/** U-value and ISO 13786 dynamic properties of a construction, as traces. */
export function constructionTrace(conId, kind, ov = {}) {
  const con = CONSTRUCTIONS[conId]; const rs = kind === 'roof' ? SURFACE.roofSummer : kind === 'interior' ? { Rsi: SURFACE.wall.Rsi, Rse: SURFACE.wall.Rsi } : SURFACE.wall;
  const layers = con.layers.map((L) => ({ key: 'trace.layer', params: { mat: L.mat, mm: Math.round(L.d * 1000), lambda: L.lambda } }));
  const Rsum = con.layers.reduce((s, L) => s + L.d / L.lambda, 0); const U = 1 / (rs.Rse + rs.Rsi + Rsum);
  const rows = [...layerRows(con), surfaceRow(kind === 'roof' ? 'roofSummer' : 'wall')];
  const Ut = tr(U, 'W/m²K', 'thermal.U', { construction: input(conId, '-', 'your choice'), layers, Rse: rs.Rse, Rsi: rs.Rsi, sumDoverLambda: Rsum }, { assumptions: rows });
  if (kind === 'interior') return { U: Ut };
  const d = dynamicProps(con.layers, rs);
  const dyn = tr(d.f, '-', 'thermal.dynamic', { U: Ut, admittanceY12: d.Y, timeLagH: d.lagH }, { assumptions: rows });
  return { U: Ut, dyn, lagH: d.lagH, f: d.f };
}

/** SHGC of the glass as installed (glass × film × curtain × shutters), A's rule. */
export function shgcTrace(s, ov = {}) {
  const g = GLASS[s.glass], f = FILMS[s.film]; const ref = val('glass.filmRefShgc', ov), onDbl = val('glass.filmOnDouble', ov);
  let ratio = f.shgc ? f.shgc / ref : 1; if (f.shgc && g.dbl) ratio = 1 - onDbl * (1 - ratio);
  const iac = CURTAINS[s.curtain]; const ext = s.shutters ? val('glass.shutterFactor', ov) : 1;
  const rows = [glassRow(s.glass).shgc, ...(f.shgc ? [filmRow(s.film), use('glass.filmRefShgc', ov), ...(g.dbl ? [use('glass.filmOnDouble', ov)] : [])] : []),
    ...(s.curtain !== 'none' ? [curtainRow(s.curtain)] : []), ...(s.shutters ? [use('glass.shutterFactor', ov)] : [])];
  const v = g.shgc * ratio * iac * ext;
  return { shgc: g.shgc * ratio, iac, ext, eff: v, trace: tr(v, '-', 'cooling.shgcEff', { glass: input(s.glass, '-', 'your choice'), film: input(s.film, '-', 'your choice'), shgcGlass: g.shgc, filmRatio: ratio, curtainIAC: iac, shutterFactor: ext }, { assumptions: rows }) };
}

/** Build everything the cooling results need. @returns {G, S, site, shg, cons} */
export function coolingSetup(project, s, ov = {}) {
  // design values from s.design: the city's, or the user's for this project (project.climate.design)
  const site = { id: s.cityId, name: s.cityId, lat: s.city.lat, lon: s.city.lon, tz: s.city.tz, Tdb: s.design.Tdb.value, DR: s.design.DR.value, WB: s.design.WB.value };
  const G = prepareHouse(project, { site, cn: val('sun.clearness', ov), albedo: val('sun.albedo', ov), glassFrac: val('glass.frameFraction', ov), slab: s.slabT, reveal: s.q.tExt / 2, mode: 'v3', ov });
  const shg = shgcTrace(s, ov); const g = GLASS[s.glass];
  const S = { ...v3Settings(site, { wall: s.wall, roof: s.roof, interior: s.interior, glassU: g.U, shgc: shg.shgc, iac: shg.iac, extF: shg.ext, unit: s.acUnit === 'std' ? 'std' : 't3', volt: s.voltage.value }, MAT, ov), wallH: project.wallH };
  if (s.acUnit === 'inv') S.unit = 'inv';
  const cons = { wall: constructionTrace(s.wall, 'wall', ov), roof: constructionTrace(s.roof, 'roof', ov), interior: constructionTrace(s.interior, 'interior', ov) };
  return { G, S, site, shg, cons };
}

/** Outdoor temperature at a month/hour, as a trace. */
function outdoorTrace(S, s, m, h, ov) {
  return tr(S.TO[m][h], '°C', 'cooling.outdoor', { Tdb: s.design.Tdb.value, monthOffset: val('cooling.monthOffset', ov)[m], DR: s.design.DR.value, month: m, hour: h }, { assumptions: [s.design.Tdb, s.design.DR, ...['cooling.months', 'cooling.monthOffset', 'cooling.dailyRange.profile'].map((k) => use(k, ov))] });
}

/**
 * Every surface of the neighbour part of one room at one outdoor temperature, one record each (the order of the
 * calculation): the space on the other side (room, kind, floor), its area under a name that says which surface it is
 * (partyWallM2, wallM2, doorM2, ceilingM2, floorM2, floorOutdoorM2), U, the registry row k comes from (factor; none for
 * a floor over an outside space, k = 1) and k, and W = U·A·k·(T_o − T_in). Σ W + the doorless-opening share = the part.
 */
export function neighbourSurfaces(u, S, To, ov = {}) {
  const dT = To - S.Tin; const idU = val('cooling.interiorDoorU', ov), slabU = val('cooling.slabU', ov); const out = [];
  const to = (t) => (t ? { room: t.name, kind: t.kind, ...(t.floor != null ? { floor: t.floor } : {}) } : {});
  for (const n of u.neigh) {
    const U = n.kind === 'ext' ? S.Uwall : n.kind === 'int' ? S.Uint : idU; const name = { ext: 'partyWallM2', int: 'wallM2', door: 'doorM2' }[n.kind];
    out.push({ ...to(n.to), [name]: n.A, U, factor: n.factor, k: n.k, W: U * n.A * n.k * dT });
  }
  for (const s of u.slabs || []) {
    const name = { ceiling: 'ceilingM2', floor: 'floorM2', outdoor: 'floorOutdoorM2' }[s.where];
    out.push({ ...to(s.to), [name]: s.A, U: slabU, ...(s.factor ? { factor: s.factor } : {}), k: s.k, W: slabU * s.A * s.k * dT });
  }
  return out;
}

/** The nine parts of one room's peak, each a trace whose value is exactly the calculation's number. */
function componentTraces(u, pk, S, s, set, ov) {
  const { m, h } = pk; const To = outdoorTrace(S, s, m, h, ov); const Tin = use('cooling.Tin', ov); const A = (keys) => keys.map((k) => use(k, ov));
  const outdoor = [s.design.Tdb, s.design.DR, ...A(OUTDOOR_KEYS)];
  const H = u.H ?? S.wallH; const ach = u.hasExt ? S.ach : val('cooling.achInner', ov); const V = u.A * H;
  const winA = u.wins.reduce((a, w) => a + w.A, 0), wallA = u.walls.reduce((a, w) => a + w.A, 0), doorA = u.doors.reduce((a, d) => a + d.A, 0);
  const anyShaft = u.walls.some((w) => w.shaft) || u.wins.some((w) => w.shaft);
  const d = u.d; const c = pk.comp;
  const parts = {
    roof: tr(c.roof, 'W', 'cooling.roof', { roofAreaM2: input(r2(u.roofA), 'm²', 'your plan (roof not covered by the floor above)'), U: set.cons.roof.U, decrementAndLag: set.cons.roof.dyn, outdoor: To, roofAbsorptance: S.rAlpha, peakMonth: m, peakHour: h },
      { assumptions: [...outdoor, ...A(['cooling.roofAlpha', 'cooling.ho', 'cooling.roofLongwave']), ...A(SUN_KEYS)] }),
    walls: tr(c.walls, 'W', 'cooling.walls', { wallAreaNetM2: input(r2(wallA), 'm²', 'your plan (outside walls, without openings and party walls)'), doorAreaM2: input(r2(doorA), 'm²', 'your plan'), U: set.cons.wall.U, decrementAndLag: set.cons.wall.dyn, outdoor: To, wallAbsorptance: S.wAlpha, lightWell: anyShaft },
      { assumptions: [...outdoor, ...A(['cooling.wallAlpha', 'cooling.ho', 'cooling.doorU', 'cooling.doorAlpha']), ...A(SUN_KEYS), ...(anyShaft ? A(['well.wallsToRoof', 'well.groundReflection']) : [])] }),
    sun: tr(c.sun, 'W', 'cooling.sun', { windows: u.wins.length, windowAreaM2: input(r2(winA), 'm²', 'your plan'), shgcEffective: set.shg.trace, peakMonth: m, peakHour: h },
      { assumptions: [...A(['cooling.rts.solar', 'glass.angular', 'glass.diffuseFactor', 'glass.frameFraction', 'glass.revealDepth']), ...A(SUN_KEYS), ...(u.wins.some((w) => w.shaft) ? A(['well.wallsToRoof', 'well.groundReflection']) : [])] }),
    glass: tr(c.glass, 'W', 'cooling.glass', { Ug: S.Ug, windowAreaM2: input(r2(winA), 'm²', 'your plan'), outdoor: To, Tin: Tin.value }, { assumptions: [glassRow(s.glass).U, Tin, ...outdoor] }),
    // the k of each surface and the spaces counted as uncooled are listed surface by surface (neighbourSurfaces); the
    // k rows and use.defaults (which room kinds are cooled) are the values this part rests on
    neigh: tr(c.neigh, 'W', 'cooling.neigh', { neighbourSurfaces: neighbourSurfaces(u, S, S.TO[m][h], ov), partyWallM2: r2(u.partyA), Uinterior: set.cons.interior.U,
      slabExposedM2: r2((u.slabs || []).reduce((a, x) => a + x.A, 0)), doorlessOpenings: u.openings.length, outdoor: To, Tin: Tin.value },
      { assumptions: [...outdoor, ...A(['cooling.partyFactor', 'cooling.unconditionedFactor', 'cooling.stairsFactor', 'cooling.interiorDoorU', 'cooling.slabU', 'use.defaults', ...(u.openings.length ? ['cooling.openShare'] : [])])] }),
    air: tr(c.air, 'W', 'cooling.air', { airChangesPerHour: ach, floorAreaM2: input(r2(u.A), 'm²', 'your plan'), wallHeightM: input(H, 'm', 'your plan'), volumeM3: r1(V), outdoor: To, Tin: Tin.value },
      { assumptions: [...outdoor, ...A([u.hasExt ? 'cooling.ach' : 'cooling.achInner', 'cooling.air.rhoCp'])] }),
    people: tr(c.people, 'W', 'cooling.people', { occupants: u.occ, sensibleWPerPerson: d.ps, use: d.key }, { assumptions: A(['use.defaults']) }),
    inner: tr(c.inner, 'W', 'cooling.inner', { lightingWPerM2: d.lw, floorAreaM2: input(r2(u.A), 'm²', 'your plan'), equipmentW: u.eq, use: d.key }, { assumptions: A(['use.defaults']) }),
    lat: tr(c.lat, 'W', 'cooling.lat', { airChangesPerHour: ach, volumeM3: r1(V), outdoorHumidityRatio: S.Wo, indoorHumidityRatio: S.Wi, occupants: u.occ, latentWPerPerson: d.pl, equipmentLatentW: d.eqL },
      { assumptions: [s.design.WB, s.design.Tdb, ...A(['cooling.air.hfg', 'cooling.indoorRH', 'cooling.Tin', 'use.defaults', u.hasExt ? 'cooling.ach' : 'cooling.achInner'])] }),
  };
  return parts;
}

/**
 * Cooling results of a project. @param s resolveSettings(project) @param ov project.assumptions
 * @returns {units:[{fi, floor, id, name, areaM2, peak (trace), parts, peakMonth, peakHour, ac (pickAC), acTrace, range}],
 *           total (trace with range), range (peakRange result), settings: {wall, roof, ...}, warnings}
 */
export function coolingResults(project, s, ov = {}) {
  const set = coolingSetup(project, s, ov); const { G, S } = set;
  // an estimate city (station rule): its design values are varied too, within designSpread; a user value is not varied
  const spread = designSpread(s.cityId, val('city.estimateSpread', ov));
  const extra = spread ? Object.fromEntries(['Tdb', 'DR', 'WB'].filter((k) => s.design[k].status === 'estimate').map((k) => ['design.' + k, spread[k]])) : {};
  const house = evalHouse(G, S, ov); const R = peakRange(G, S, ov, extra);
  const units = []; let k = 0;
  house.forEach((F, fi) => F.units.forEach((x) => {
    const u = x.unit; if (!u.cond) return; const pk = x.peak; const rg = R.units[k++];
    if (rg.id !== u.id || rg.fi !== fi) throw new Error('range rows out of step with the rooms');
    const parts = componentTraces(u, pk, S, s, set, ov);
    const sum = COMP.reduce((a, c) => a + pk.comp[c], 0);
    const peak = tr(pk.T, 'W', 'cooling.unit.peak', { ...parts, peakMonth: pk.m, peakHour: pk.h, sensibleW: pk.S, latentW: pk.L }, {
      range: { low: rg.low, high: rg.high, items: R.items.map((i) => ({ key: i.key, lo: i.lo, hi: i.hi })) },
      warnings: Math.abs(sum - pk.T) > 1e-6 * Math.max(1, pk.T) ? [{ key: 'results.partsMismatch', params: { sum, total: pk.T } }] : [],
    });
    const ac = pickAC(pk.T, pk.S, S, ov);
    ac.trace.inputs.peakTotalW = peak; // the AC trace opens the room's peak
    units.push({ fi, floor: F.name, id: u.id, name: u.name, areaM2: u.A, peak, parts, peakMonth: pk.m, peakHour: pk.h, ac, acTrace: ac.trace, range: rg });
  }));
  const total = tr(R.base, 'W', 'cooling.house', Object.fromEntries(units.map((u) => [`${u.floor} · ${u.name}`, u.peak])), {
    range: { low: R.low, high: R.high, items: R.items.map((i) => ({ key: i.key, lo: i.lo, hi: i.hi, peakLo: i.peakLo, peakHi: i.peakHi })) },
    assumptions: [use('cooling.sensitivity', ov)],
  });
  // the range rests on everything the total rests on, plus the spreads: its trace opens the total too
  const rangeTrace = tr([R.low, R.high], 'W', 'cooling.peakRange', { houseTotalW: total, ...R.trace.inputs }, { assumptions: R.trace.assumptions, warnings: R.trace.warnings });
  R.trace = rangeTrace;
  const blockSpread = s.warnings.some((w) => w.key === 'results.blockSpread') ? { low: R.low, high: R.high, base: R.base, pct: (R.high - R.low) / R.base } : null;
  return { units, total, range: R, blockSpread, setup: { wallU: set.cons.wall.U, roofU: set.cons.roof.U, shgc: set.shg.trace, S }, warnings: s.warnings };
}
