// Solar PV results (Phase 3a): monthly peak sun hours (PVGIS where the city is covered, else A's clear-sky estimate),
// the performance ratio per month from the stated losses, the daily energy (your appliance list + the ACs of the
// cooling tab, in the hours the chosen mode covers), and A's sizing (calc/pv.js sizePV / sizePVRange, unchanged):
// panels with their range, batteries, inverter, roof area, generator amperes for comparison, monthly and yearly yield.
//
// Settings live in project.pv (all optional; missing ones use the defaults below and are listed in `defaulted`):
//   { loads: [[name, W each, quantity, hours per day, % of the hours at night]], acMode: 'none'|'day'|'daybed'|'all',
//     Wp: panel watts, batt: 'lfp5'|'lfp10'|'gel', days: battery days }
import { monthlyPSH, pvPerformance, sizePVRange } from '../calc/pv.js';
import { DAYS } from '../calc/sunpos.js';
import { evalHouse } from '../calc/cooling.js';
import { PVGIS_MONTHLY } from '../data/pvgis-monthly.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input, dataRow } from '../assumptions/trace.js';
import { coolingSetup, coolingResults } from './cooling.js';

export const AC_MODES = ['none', 'day', 'daybed', 'all'];
export const BATTERIES = ['lfp5', 'lfp10', 'gel'];
const fin = (x, lo, hi) => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi);

/** Read project.pv with defaults. @returns {loads, acMode, Wp, batt, days, defaulted:[], warnings:[], userLoads} */
/** Check project.pv (used by the validator): a bad value is refused with a message, never replaced silently.
 *  loads: [[name, W 0–1 000 000, count 0–1000, hours/day 0–24, night % 0–100]], acMode, Wp 50–1000, batt, days 0.5–5. */
export function pvErrors(pv) {
  if (pv == null) return []; if (typeof pv !== 'object' || Array.isArray(pv)) return ['pv: object'];
  const e = []; const KEYS = ['loads', 'acMode', 'Wp', 'batt', 'days'];
  for (const k of Object.keys(pv)) if (!KEYS.includes(k)) e.push(`pv.${k}: unknown setting`);
  if (pv.loads != null) {
    if (!Array.isArray(pv.loads)) e.push('pv.loads: list');
    else pv.loads.forEach((l, i) => {
      if (!Array.isArray(l) || l.length !== 5 || typeof l[0] !== 'string' || l[0].length > 60) { e.push(`pv.loads[${i}]: [name, W, count, hours, night %]`); return; }
      [['W', l[1], 0, 1e6], ['count', l[2], 0, 1000], ['hours', l[3], 0, 24], ['night %', l[4], 0, 100]].forEach(([n, v, lo, hi]) => { if (!fin(v, lo, hi)) e.push(`pv.loads[${i}] ${n}: ${lo}–${hi}`); });
    });
  }
  if (pv.acMode != null && !AC_MODES.includes(pv.acMode)) e.push(`pv.acMode: one of ${AC_MODES.join('|')}`);
  if (pv.Wp != null && !fin(pv.Wp, 50, 1000)) e.push('pv.Wp: 50–1000');
  if (pv.batt != null && !BATTERIES.includes(pv.batt)) e.push(`pv.batt: one of ${BATTERIES.join('|')}`);
  if (pv.days != null && !fin(pv.days, 0.5, 5)) e.push('pv.days: 0.5–5');
  return e;
}

export function readPv(pv = {}, ov = {}) {
  const p = pv && typeof pv === 'object' ? pv : {}; const defaulted = [], warnings = [];
  let loads, userLoads = false;
  if (Array.isArray(p.loads)) {
    loads = p.loads.filter((l) => Array.isArray(l) && l.length >= 5).map((l) => {
      const n = [+l[1], +l[2], +l[3], +l[4]]; const ok = fin(n[0], 0, 1e6) && fin(n[1], 0, 1000) && fin(n[2], 0, 24) && fin(n[3], 0, 100);
      if (!ok) warnings.push({ key: 'pv.warn.badLoad', params: { name: String(l[0]) } });
      return { name: String(l[0]), W: fin(n[0], 0, 1e6) ? n[0] : 0, n: fin(n[1], 0, 1000) ? n[1] : 0, h: fin(n[2], 0, 24) ? n[2] : 0, night: fin(n[3], 0, 100) ? n[3] : 0 };
    });
    userLoads = true;
  } else { loads = val('pv.defaultLoads', ov).map(([id, W, n, h, night]) => ({ id, name: id, W, n, h, night })); defaulted.push('loads'); }
  const pick = (k, ok, def) => { if (p[k] != null && ok(p[k])) return p[k]; if (p[k] != null) warnings.push({ key: 'pv.warn.badValue', params: { k } }); defaulted.push(k); return def; };
  return {
    loads, userLoads, acMode: pick('acMode', (v) => AC_MODES.includes(v), val('pv.acMode', ov)), Wp: pick('Wp', (v) => fin(v, 50, 1000), val('pv.panelWp', ov)),
    batt: pick('batt', (v) => BATTERIES.includes(v), 'lfp5'), days: pick('days', (v) => fin(v, 0.5, 5), val('pv.autonomyDays', ov)), defaulted, warnings,
  };
}

/** Energy of the ACs on solar per day (July design day), split day/night, with peak and surge (A solarCalc). */
export function acEnergy(project, s, ov, C, mode) {
  const out = { day: 0, night: 0, P: 0, surge: 0, units: 0, rooms: [] };
  if (mode === 'none' || !C.units.length) return out;
  const set = coolingSetup(project, s, ov); const S = set.S; const house = evalHouse(set.G, S, ov);
  const months = val('cooling.months', ov); const m = months.includes(7) ? 7 : months[months.length - 1];
  const [d0, d1] = val('pv.dayHours', ov); const [cmin, cmax] = val('pv.copLimits', ov);
  const der = val('ac.eerDerate', ov), gain = val('energy.inverterGain', ov), uf = val('energy.useFactor', ov), start = val('pv.acStartFactor', ov);
  house.forEach((F, fi) => F.units.forEach((x) => {
    const u = x.unit; if (!u.cond) return; const c = C.units.find((q) => q.fi === fi && q.id === u.id); if (!c) return;
    const ac = c.ac; const cap = ac.btu / 3.412 * ac.fac; let used = false, eDay = 0, eNight = 0;
    for (let h = 0; h < 24; h++) {
      if (!u.d.hrs.some(([a, b]) => h >= a && h < b)) continue; const day = h >= d0 && h < d1;
      if (!(mode === 'all' || day || (mode === 'daybed' && u.d.key === 'bed'))) continue;
      const L = Math.min(cap, Math.max(0, x.months[m].total[h])); const cop = S.eer * Math.min(cmax, Math.max(cmin, 1 - der * (S.TO[m][h] - 35))) * (S.unit === 'inv' ? gain : 1);
      const e = L / cop / 1000 * uf; if (day) eDay += e; else eNight += e; used = true;
    }
    if (used) { out.units++; out.P += ac.P; if (S.unit !== 'inv') out.surge = Math.max(out.surge, ac.P * start); }
    out.day += eDay; out.night += eNight; out.rooms.push({ fi, id: u.id, name: u.name, day: eDay, night: eNight, used, P: ac.P });
  }));
  out.month = m; out.inverter = S.unit === 'inv'; out.eer = S.eer; out.volt = S.volt;
  return out;
}

/** PV results. @param R getResults(project) (uses R.cooling() for the ACs) */
export function pvResults(project, s, ov = {}, R) {
  const site = { lat: s.city.lat, lon: s.city.lon, tz: s.city.tz }; const cfg = readPv(project.pv, ov); const A = (keys) => keys.map((k) => (k === 'elec.volt' || k === 'supply.voltage' || k === 'supply.voltage' ? s.voltage : use(k, ov)));
  const P = monthlyPSH(s.cityId, site, ov); const perf = pvPerformance(s.cityId, site, ov); const pvgis = P.source === 'pvgis';
  const cityIn = input(s.cityId, '-', s.defaulted.includes('city') ? 'not chosen: Baghdad assumed' : 'your choice');
  const cityWarn = s.defaulted.includes('city') ? [{ key: 'results.defaultCity', params: { city: s.cityId } }] : [];
  const pshRow = pvgis ? dataRow(`city.${s.cityId}.pvgis.Hi_day`, P.psh, 'kWh/m²/day', 'referenced', P.ref) : null;
  const psh = P.psh.map((v, k) => tr(v, 'kWh/m²/day', pvgis ? 'pv.psh.pvgis' : 'pv.psh.clearSky', { pvCity: cityIn, month: k + 1, tiltDeg: P.tilt },
    { assumptions: pvgis ? [pshRow] : [...A(['sun.position.method', 'sun.ashrae.ABC']), use(k + 1 >= 4 && k + 1 <= 10 ? 'pv.skySummer' : 'pv.skyWinter', ov)], refs: pvgis ? [P.attribution] : [], warnings: cityWarn }));
  const prRange = perf.status === 'calculated';
  const pr = perf.PR.map((v, k) => tr(v, '-', perf.trace.formulaId, { ...perf.trace.inputs, month: k + 1, ...(perf.months[k] ? { T2m: perf.months[k].T2m, cellC: perf.months[k].cell, tempFactor: perf.months[k].tempFactor } : {}) },
    { assumptions: perf.trace.assumptions, warnings: perf.trace.warnings, ...(prRange ? { range: { low: perf.low[k], high: perf.high[k], items: Object.entries(val('pv.sensitivity', ov)).map(([key, [a, b]]) => ({ key, lo: a, hi: b })) } } : {}) }));

  // daily energy: appliances
  let oDay = 0, oNight = 0, oPeak = 0;
  for (const l of cfg.loads) { const e = l.W * l.n * l.h / 1000; oNight += e * l.night / 100; oDay += e * (1 - l.night / 100); oPeak += l.W * l.n; }
  const loadIn = cfg.userLoads ? { applianceCount: input(cfg.loads.length, 'appliances', 'your list'), applianceList: cfg.loads.map((l) => ({ key: 'pv.in.appliance', params: { name: l.name, W: l.W, n: l.n, h: l.h, night: l.night } })) } : { applianceCount: cfg.loads.length, applianceList: cfg.loads.map((l) => ({ key: 'pv.in.appliance', params: { id: l.id, W: l.W, n: l.n, h: l.h, night: l.night } })) };
  const loadAsm = cfg.userLoads ? [] : [use('pv.defaultLoads', ov)];
  const other = { day: tr(oDay, 'kWh/day', 'pv.loadsEnergy', { ...loadIn, dayOrNight: 'day' }, { assumptions: loadAsm }), night: tr(oNight, 'kWh/day', 'pv.loadsEnergy', { ...loadIn, dayOrNight: 'night' }, { assumptions: loadAsm }) };

  // daily energy: ACs (from the cooling tab)
  let C = null; try { C = R && R.cooling ? R.cooling() : coolingResults(project, s, ov); } catch { C = null; }
  const modeIn = cfg.defaulted.includes('acMode') ? cfg.acMode : input(cfg.acMode, '-', 'your choice');
  const ac = C ? acEnergy(project, s, ov, C, cfg.acMode) : { day: 0, night: 0, P: 0, surge: 0, units: 0, rooms: [] };
  const acAsm = cfg.acMode === 'none' ? (cfg.defaulted.includes('acMode') ? [use('pv.acMode', ov)] : []) : [...A(['ac.eer', 'ac.eerDerate', 'energy.useFactor', 'pv.copLimits', 'pv.dayHours', 'use.defaults']), ...(ac.inverter ? [use('energy.inverterGain', ov)] : []), ...(cfg.defaulted.includes('acMode') ? [use('pv.acMode', ov)] : [])];
  const acIn = { acMode: modeIn, acUnitsOnSolar: ac.units, designMonth: ac.month ?? 7, ...(C && cfg.acMode !== 'none' ? { houseCoolingW: C.total } : {}) };
  const acT = { day: tr(ac.day, 'kWh/day', 'pv.acEnergy', { ...acIn, dayOrNight: 'day' }, { assumptions: acAsm }), night: tr(ac.night, 'kWh/day', 'pv.acEnergy', { ...acIn, dayOrNight: 'night' }, { assumptions: acAsm }) };
  const Es = { day: oDay + ac.day, night: oNight + ac.night }, Ew = { day: oDay, night: oNight };
  const E = {
    sDay: tr(Es.day, 'kWh/day', 'pv.dailyEnergy', { pvSeason: 'summer', appliancesKWh: other.day, acKWh: acT.day }), sNight: tr(Es.night, 'kWh/day', 'pv.dailyEnergy', { pvSeason: 'summer', appliancesKWh: other.night, acKWh: acT.night }),
    wDay: tr(Ew.day, 'kWh/day', 'pv.dailyEnergy', { pvSeason: 'winter', appliancesKWh: other.day }), wNight: tr(Ew.night, 'kWh/day', 'pv.dailyEnergy', { pvSeason: 'winter', appliancesKWh: other.night }),
  };
  const div = ac.units > 2 ? val('pv.acDiversity', ov) : 1; const peakW = ac.P * div + oPeak * val('pv.otherDiversity', ov); const surgeW = peakW + ac.surge;
  const peakT = tr(peakW, 'W', 'pv.peakLoad', { acPowerW: ac.P, acUnitsOnSolar: ac.units, acDiversity: div, appliancesW: oPeak, ...(C && ac.units ? { houseCoolingW: C.total } : {}) },
    { assumptions: [...A(['pv.otherDiversity']), ...(ac.units > 2 ? A(['pv.acDiversity']) : []), ...(ac.units ? A(['ac.eer', 'ac.eerDerate', 'ac.derate']) : []), ...loadAsm] });
  const surgeT = tr(surgeW, 'W', 'pv.surge', { peakLoadW: peakT, largestAcStartW: ac.surge, inverterAC: !!ac.inverter }, { assumptions: ac.surge ? A(['pv.acStartFactor']) : [] });

  // sizing (A, unchanged)
  const B = val('pv.batteries', ov)[cfg.batt];
  const volt = s.voltage.value; // the project's one supply voltage
  const inputs = { Es, Ew, peakW, surgeW, pshS: P.psh[6], pshW: P.psh[11], Wp: cfg.Wp, batt: B, days: cfg.days, volt };
  const RG = sizePVRange(inputs, perf, ov); const b = RG.base;
  const WpIn = cfg.defaulted.includes('Wp') ? cfg.Wp : input(cfg.Wp, 'Wp', 'your choice'); const WpAsm = cfg.defaulted.includes('Wp') ? [use('pv.panelWp', ov)] : [];
  const prItems = prRange ? Object.entries(val('pv.sensitivity', ov)).map(([key, [a, c]]) => ({ key, lo: a, hi: c })) : [];
  const rng = (k) => (prRange ? { range: { low: RG.low[k], high: RG.high[k], items: prItems } } : {});
  const kwp = tr(b.kwp, 'kWp', 'pv.kwp', { summerDayKWh: E.sDay, summerNightKWh: E.sNight, pshJuly: psh[6], prJuly: pr[6], kwpSummer: b.kwpS, winterDayKWh: E.wDay, winterNightKWh: E.wNight, pshDecember: psh[11], prDecember: pr[11], kwpWinter: b.kwpW },
    { assumptions: A(['pv.batteryChargeEff']), ...rng('kwp') });
  const panels = tr(b.panels, 'panels', 'pv.panels', { kwpNeeded: kwp, panelWp: WpIn }, { assumptions: WpAsm, ...rng('panels') });
  const kwpReal = tr(b.kwpReal, 'kWp', 'pv.kwpInstalled', { panelCount: panels, panelWp: WpIn }, { assumptions: WpAsm, ...rng('kwpReal') });
  const battIn = cfg.defaulted.includes('batt') ? cfg.batt : input(cfg.batt, '-', 'your choice'); const daysIn = cfg.defaulted.includes('days') ? cfg.days : input(cfg.days, 'day', 'your choice');
  const batts = tr(b.batts, 'batteries', 'pv.battery', { summerNightKWh: E.sNight, winterNightKWh: E.wNight, batteryType: battIn, batteryDays: daysIn, usableShare: B.dod, kwhEach: B.kwh, batteryVolts: B.v, nominalKWh: b.battNom },
    { assumptions: [...A(['pv.batteries', 'pv.inverterEff', 'pv.batteryChargeEff']), ...(B.v < 48 ? A(['pv.bank12V']) : []), ...(cfg.defaulted.includes('days') ? A(['pv.autonomyDays']) : [])] });
  const inv = tr(b.invKW * b.invN, 'kW', 'pv.inverter', { peakLoadW: peakT, surgeW: surgeT, inverterSizeKW: b.invKW, inverterCount: b.invN }, { assumptions: A(['pv.inverterSizes', 'pv.inverterOversize']) });
  const area = tr(b.areaNeed, 'm²', 'pv.area', { panelCount: panels }, { assumptions: A(['pv.panelArea', 'pv.roofSpacing']), ...rng('areaNeed') });
  const amps = tr(b.genAmps, 'A', 'pv.genAmps', { peakLoadW: peakT, supplyVolts: volt }, { assumptions: A(['supply.voltage', 'ac.powerFactor']) });
  let roofA = 0; try { roofA = coolingSetup(project, s, ov).G.floors.reduce((a, F) => a + F.units.reduce((x, u) => x + u.roofA, 0), 0); } catch { roofA = 0; }
  const roof = tr(roofA, 'm²', 'pv.roofFree', { floorCount: input(project.floors.length, 'floors', 'your plan') });
  const months = P.psh.map((p, k) => tr(b.kwpReal * p * perf.PR[k] * DAYS[k], 'kWh', 'pv.month', { kwpInstalled: kwpReal, pshMonth: psh[k], prMonth: pr[k], daysInMonth: DAYS[k] },
    prRange ? { range: { low: b.kwpReal * p * perf.low[k] * DAYS[k], high: b.kwpReal * p * perf.high[k] * DAYS[k], items: prItems } } : {}));
  const yr = (arr) => P.psh.reduce((a, p, k) => a + b.kwpReal * p * arr[k] * DAYS[k], 0);
  const year = tr(yr(perf.PR), 'kWh', 'pv.year', { kwpInstalled: kwpReal, monthlyKWh: months.map((x) => Math.round(x.value)), pshSource: P.source },
    { assumptions: pvgis ? [pshRow] : [], ...(prRange ? { range: { low: yr(perf.low), high: yr(perf.high), items: prItems } } : {}), refs: pvgis ? [P.attribution] : [] });
  // year must also rest on the PR and PSH rows: nest them
  year.inputs.prJuly = pr[6]; year.inputs.pshJuly = psh[6];
  const lossKeys = ['pv.systemLoss', 'pv.soilingExtra', 'pv.tempCoeff', 'pv.cellRise', 'pv.batteryChargeEff', 'pv.inverterEff', ...(prRange ? [] : ['pv.performanceRatio'])];
  const losses = lossKeys.map((k) => ({ key: k, t: tr(val(k, ov), REG_UNIT(k), 'pv.loss', {}, { assumptions: [use(k, ov)] }) }));
  const traces = [...psh, ...pr, other.day, other.night, acT.day, acT.night, ...Object.values(E), peakT, surgeT, kwp, panels, kwpReal, batts, inv, area, amps, roof, ...months, year, ...losses.map((l) => l.t)];
  return {
    cfg, source: P.source, attribution: pvgis ? PVGIS_MONTHLY.meta.attribution : null, ref: P.ref, tilt: P.tilt, psh, pr, perf, other, ac, acT, E, peak: peakT, surge: surgeT,
    sizing: RG, inputs, kwp, panels, kwpReal, batts, inv, area, amps, roof, months, year, losses, traces, warnings: [...s.warnings, ...cfg.warnings],
  };
}
const REG_UNIT = (k) => use(k).unit;
