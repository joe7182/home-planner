// Ampere / three-source planner (Phase 13). How many amperes you need from the neighbourhood generator for what you
// choose to run on it, and one July design day hour by hour with the national grid, the generator and solar panels +
// battery. Built on: the ACs the cooling tab chose (their electric power at the design condition and their hourly load
// on the July design day), the appliance list of the Solar PV tab, the PV system of that tab, and the supply voltage.
//
// Classes (docs/v3-plan.md §7): currents and energy are calculated (with ranges where they rest on estimates); grid
// hours, generator hours, tariffs, ampere prices and equipment prices are YOUR inputs — none is built in. Money is
// shown only when you enter the prices, and only for one month like the July design day.
//
// Settings live in project.ampere (all optional):
//   { tier: 'basic'|'bedrooms'|'all', grid: [24 × 0/1], gen: [24 × 0/1] | null, genA: subscribed amperes | null,
//     solar: boolean, prices: { grid: per kWh, ampMonth: per ampere per month, inverterExtra, solarCost, currency } }
import { generatorNeed, applianceHourly, solarHourly, dayBalance, genPeakW, monthCost, paybackMonths, ampsOf } from '../calc/ampere.js';
import { evalHouse } from '../calc/cooling.js';
import { solarPos } from '../calc/sunpos.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input } from '../assumptions/trace.js';
import { coolingSetup, coolingResults } from './cooling.js';
import { readPv } from './pv.js';

export const TIERS = ['basic', 'bedrooms', 'all'];
const START_ROW = 'amp.startFactor'; // a registry row (its name is asm.amp.startFactor), not a message key
const PRICE_KEYS = ['grid', 'ampMonth', 'inverterExtra', 'solarCost'];
const fin = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const hours01 = (a) => Array.isArray(a) && a.length === 24 && a.every((x) => x === 0 || x === 1);

/** Check project.ampere (used by the validator): a bad value is refused with a message, never replaced silently. */
export function ampereErrors(a) {
  if (a == null) return []; if (typeof a !== 'object' || Array.isArray(a)) return ['ampere: object'];
  const e = []; const KEYS = ['tier', 'grid', 'gen', 'genA', 'solar', 'prices'];
  for (const k of Object.keys(a)) if (!KEYS.includes(k)) e.push(`ampere.${k}: unknown setting`);
  if (a.tier != null && !TIERS.includes(a.tier)) e.push(`ampere.tier: one of ${TIERS.join('|')}`);
  if (a.grid != null && !hours01(a.grid)) e.push('ampere.grid: 24 values, each 0 or 1');
  if (a.gen != null && !hours01(a.gen)) e.push('ampere.gen: 24 values, each 0 or 1');
  if (a.genA != null && !fin(a.genA, 1, 200)) e.push('ampere.genA: 1–200');
  if (a.solar != null && typeof a.solar !== 'boolean') e.push('ampere.solar: true or false');
  if (a.prices != null) {
    if (typeof a.prices !== 'object' || Array.isArray(a.prices)) e.push('ampere.prices: object');
    else for (const [k, v] of Object.entries(a.prices)) {
      if (k === 'currency') { if (typeof v !== 'string' || v.length > 12) e.push('ampere.prices.currency: text of at most 12 characters'); }
      else if (!PRICE_KEYS.includes(k)) e.push(`ampere.prices.${k}: unknown price`);
      else if (!fin(v, 0, 1e12)) e.push(`ampere.prices.${k}: a number ≥ 0`);
    }
  }
  return e;
}

/** project.ampere with defaults; `defaulted` lists what you have not set. */
export function readAmpere(a = {}, ov = {}, generator = true) {
  const p = a && typeof a === 'object' ? a : {}; const defaulted = [];
  const pick = (k, ok, def) => { if (p[k] != null && ok(p[k])) return p[k]; defaulted.push(k); return def; };
  const prices = {}; const P = p.prices && typeof p.prices === 'object' ? p.prices : {};
  for (const k of PRICE_KEYS) prices[k] = fin(P[k], 0, 1e12) ? P[k] : null;
  prices.currency = typeof P.currency === 'string' ? P.currency : '';
  return {
    tier: pick('tier', (v) => TIERS.includes(v), val('amp.tier', ov)), grid: pick('grid', hours01, generator ? val('amp.gridHours', ov) : new Array(24).fill(1)),
    gen: pick('gen', hours01, null), genA: pick('genA', (v) => fin(v, 1, 200), null), solar: pick('solar', (v) => typeof v === 'boolean', false), prices, defaulted,
  };
}

/** Each cooled room's AC: electric power at the design condition and its hourly electric power on the July design day. */
function acUnits(project, s, ov, C) {
  const set = coolingSetup(project, s, ov); const S = set.S; const house = evalHouse(set.G, S, ov);
  const months = val('cooling.months', ov); const m = months.includes(7) ? 7 : months[months.length - 1];
  const [cmin, cmax] = val('pv.copLimits', ov); const der = val('ac.eerDerate', ov), gain = val('energy.inverterGain', ov);
  const out = [];
  house.forEach((F, fi) => F.units.forEach((x) => {
    const u = x.unit; if (!u.cond) return; const c = C.units.find((q) => q.fi === fi && q.id === u.id); if (!c) return;
    const ac = c.ac; const cap = ac.btu / 3.412 * ac.fac; const hourly = new Array(24).fill(0);
    for (let h = 0; h < 24; h++) {
      if (!u.d.hrs.some(([a, b]) => h >= a && h < b)) continue;
      const L = Math.min(cap, Math.max(0, x.months[m].total[h])); const cop = S.eer * Math.min(cmax, Math.max(cmin, 1 - der * (S.TO[m][h] - 35))) * (S.unit === 'inv' ? gain : 1);
      hourly[h] = L / cop;
    }
    out.push({ fi, id: u.id, name: u.name, floor: c.floor, bed: u.d.key === 'bed', P: ac.P, n: ac.n, size: ac.size, btu: ac.btu, inverter: S.unit === 'inv', hourly });
  }));
  return { units: out, month: m, inverter: S.unit === 'inv' };
}

const sumArr = (rows) => rows.reduce((acc, r) => acc.map((v, h) => v + r[h]), new Array(24).fill(0));

/** Ampere results. @param R getResults(project) (uses R.cooling() and R.pv()) */
export function ampereResults(project, s, ov = {}, R) {
  // a neighbourhood generator only where it is the usual backup (amp.generatorCountries); elsewhere grid + solar
  const generator = !s.city.country || val('amp.generatorCountries', ov).includes(s.city.country);
  const cfg = readAmpere(project.ampere, ov, generator); const pvCfg = readPv(project.pv, ov);
  const V = s.voltage.value; const VT = s.voltage;
  const C = R && R.cooling ? R.cooling() : coolingResults(project, s, ov);
  const A = acUnits(project, s, ov, C);
  const ovHas = (k) => Object.prototype.hasOwnProperty.call(ov, k);
  const spread = val('amp.sensitivity', ov); const eer = val('ac.eer', ov), pf = val('ac.powerFactor', ov);
  const end = (k, side) => (ovHas(k) ? val(k, ov) : spread[k][side]);
  const [kLow, kHigh] = val('amp.startFactor', ov); const together = val('amp.acTogether', ov); const otherDiv = val('pv.otherDiversity', ov);
  const otherW = pvCfg.loads.reduce((a, l) => a + l.W * l.n, 0);
  const tierUnits = (tier) => (tier === 'basic' ? [] : tier === 'bedrooms' ? A.units.filter((u) => u.bed) : A.units);
  const loadAsm = pvCfg.userLoads ? [] : [use('pv.defaultLoads', ov)];
  const asm = (keys) => keys.map((k) => (k === 'supply.voltage' ? VT : use(k, ov)));

  // ---- 1. amperes per tier: base, and the ends of the range (EER and power factor at their better / worse values)
  // a room with n units counts as n ACs of P/n each: one unit starts at a time
  const need = (units, eerX, pfX, k) => generatorNeed(units.flatMap((u) => Array.from({ length: u.n }, () => ({ P: u.P / u.n * eer / eerX * together, inverter: u.inverter }))), otherW, { V, pf: pfX, otherDiv, startFactor: k });
  const tiers = {};
  for (const tier of TIERS) {
    const us = tierUnits(tier);
    const b = need(us, eer, pf, kLow), lo = need(us, end('ac.eer', 0), end('ac.powerFactor', 0), kLow), hi = need(us, end('ac.eer', 1), end('ac.powerFactor', 1), kHigh);
    const items = Object.entries(spread).map(([key, [x, y]]) => ({ key, lo: ovHas(key) ? val(key, ov) : x, hi: ovHas(key) ? val(key, ov) : y }));
    const inputs = {
      ampTier: { key: 'amp.tier.' + tier }, acUnitsOnLine: us.length,
      acPowerW: us.reduce((a, u) => a + u.P * together, 0), acAmps: b.acA, appliancesW: otherW, applianceDiversity: otherDiv, appliancesAmps: b.otherA,
      supplyVolts: VT, powerFactor: pf,
    };
    const run = tr(b.run, 'A', 'amp.run', inputs, { assumptions: [...asm(['supply.voltage', 'ac.powerFactor', 'ac.eer', 'amp.acTogether', 'pv.otherDiversity', 'amp.sensitivity']), ...loadAsm],
      range: { low: lo.run, high: hi.run, items } });
    const start = tr(b.start, 'A', 'amp.start', { runningAmps: run, largestFixedSpeedAcAmps: b.largestFixedA, startFactor: kLow, inverterACs: A.inverter },
      { assumptions: asm(['amp.startFactor']), range: { low: lo.start, high: hi.start, items: [{ key: START_ROW, lo: kLow, hi: kHigh }] }, warnings: b.largestFixedA ? [{ key: 'amp.warn.start' }] : [] });
    const sub = tr(Math.ceil(b.run - 1e-9), 'A', 'amp.subscribe', { runningAmps: run }, {});
    tiers[tier] = { tier, units: us, base: b, low: lo, high: hi, run, start, sub };
  }
  const T = tiers[cfg.tier];

  // ---- 2. the July design day, hour by hour
  const [d0, d1] = val('pv.dayHours', ov);
  const appl = sumArr(pvCfg.loads.map((l) => applianceHourly(l, d0, d1)));
  const allAc = sumArr(A.units.map((u) => u.hourly)); const lineAc = sumArr(T.units.map((u) => u.hourly));
  const load = allAc.map((v, h) => v + appl[h]); const genLoad = lineAc.map((v, h) => v + appl[h]);
  const grid = cfg.grid.map((x) => x === 1); const gen = (generator ? cfg.gen || cfg.grid.map((x) => 1 - x) : new Array(24).fill(0)).map((x) => x === 1);
  const genA = generator ? cfg.genA ?? T.sub.value : 0; const genW = genA * V * pf;
  // solar + battery: the system of the Solar PV tab
  let pvW = new Array(24).fill(0), batt = null, P = null;
  const site = { lat: s.city.lat, lon: s.city.lon, tz: s.city.tz };
  const sinAlt = Array.from({ length: 24 }, (_, h) => Math.sin(solarPos(site.lat, site.lon, site.tz, 7, 21, h + 0.5).alt * Math.PI / 180));
  const pvSystem = () => {
    P = R && R.pv ? R.pv() : null; if (!P) return null;
    const Eday = P.kwpReal.value * 1000 * P.psh[6].value * P.pr[6].value; const B = val('pv.batteries', ov)[P.cfg.batt];
    return { pv: solarHourly(Eday, sinAlt), batt: { usable: P.batts.value * B.kwh * B.dod * 1000, eff: val('pv.batteryChargeEff', ov) * val('pv.inverterEff', ov) }, Eday };
  };
  const sys = cfg.solar ? pvSystem() : null; if (sys) { pvW = sys.pv; batt = sys.batt; }
  const day = dayBalance({ load, genLoad, grid, gen, genW, pv: pvW, batt });
  const kwh = (x) => x / 1000;
  const dayAsm = [...asm(generator ? ['amp.gridHours', 'amp.genRuns', 'amp.backupLine'] : ['amp.generatorCountries', 'amp.backupLine']), ...asm(['pv.dayHours', 'ac.eer', 'ac.eerDerate', 'pv.copLimits', 'use.defaults']), ...(A.inverter ? asm(['energy.inverterGain']) : []), ...loadAsm, ...(sys ? asm(['pv.batteryChargeEff', 'pv.inverterEff']) : [])];
  const gridIn = cfg.defaulted.includes('grid') ? { key: generator ? 'amp.in.gridUnknown' : 'amp.in.gridAllDay' } : input(cfg.grid.reduce((a, x) => a + x, 0), 'h', 'your hours');
  const dayIn = { gridHoursOn: gridIn, ...(generator ? { generatorAmps: cfg.genA == null ? T.sub : input(cfg.genA, 'A', 'your subscription') } : {}), ampTier: { key: 'amp.tier.' + cfg.tier }, solar: sys ? { key: 'amp.in.solarOn' } : { key: 'amp.in.solarOff' } };
  const E = {};
  for (const k of ['load', 'grid', 'gen', 'solar', 'batteryOut', 'notServed']) E[k] = tr(kwh(day.totals[k]), 'kWh', 'amp.day.' + (k === 'load' ? 'load' : 'source'), { ...dayIn, part: { key: !generator && k === 'notServed' ? 'amp.gs.part.notServed' : 'amp.part.' + k } }, { assumptions: dayAsm });
  const genPeakA = Math.max(0, ...day.hours.map((x) => x.gen)) / (V * pf);
  const unserved = day.hours.filter((x) => x.notServed > 1e-6).map((x) => x.h);
  const warnings = [];
  if (generator && cfg.defaulted.includes('grid')) warnings.push({ key: 'amp.warn.gridUnknown' });
  if (generator && cfg.genA != null && cfg.genA < T.base.run - 1e-9) warnings.push({ key: 'amp.warn.genShort', params: { have: cfg.genA, need: Math.ceil(T.base.run - 1e-9) } });

  // ---- 3. the options side by side: today, more amperes, inverter ACs, solar + battery (from the Solar PV tab)
  const days = val('amp.julyDays', ov); const pr = cfg.prices;
  const option = (id, { amps, d, startA, note }) => {
    const gridKWhDay = kwh(d.totals.grid); const m = monthCost({ gridKWhDay, amps, days }, { gridPrice: pr.grid, ampMonth: pr.ampMonth });
    return { id, amps, startA, closes: d.closes, gridKWh: gridKWhDay, genKWh: kwh(d.totals.gen), offKWh: kwh(d.totals.notServed), solarKWh: kwh(d.totals.solar + d.totals.batteryOut), month: m, note };
  };
  const opts = [option('today', { amps: genA, d: day, startA: T.start.value })];
  if (generator && cfg.tier !== 'all') {
    const Tall = tiers.all; const gl = sumArr(A.units.map((u) => u.hourly)).map((v, h) => v + appl[h]);
    const d = dayBalance({ load, genLoad: gl, grid, gen, genW: Tall.sub.value * V * pf, pv: pvW, batt });
    opts.push(option('moreAmps', { amps: Tall.sub.value, d, startA: Tall.start.value }));
  }
  if (!A.inverter) {
    const g = val('energy.inverterGain', ov); const div = (arr) => arr.map((v) => v / g);
    const lI = sumArr(A.units.map((u) => div(u.hourly))).map((v, h) => v + appl[h]); const glI = sumArr(T.units.map((u) => div(u.hourly))).map((v, h) => v + appl[h]);
    const d = dayBalance({ load: lI, genLoad: glI, grid, gen, genW, pv: pvW, batt });
    opts.push(option('inverter', { amps: genA, d, startA: T.base.run }));
  }
  if (!cfg.solar) {
    const sy = pvSystem();
    if (sy) { const g = genPeakW({ load, genLoad, grid, gen, pv: sy.pv, batt: sy.batt }); const a = Math.max(0, Math.ceil(g.W / (V * pf) - 1e-9)); const d = dayBalance({ load, genLoad, grid, gen, genW: a * V * pf, pv: sy.pv, batt: sy.batt }); opts.push(option('solar', { amps: a, d, startA: null })); }
  }
  const base = opts[0];
  for (const o of opts) {
    o.saving = o.month.total != null && base.month.total != null ? base.month.total - o.month.total : null;
    const extra = o.id === 'inverter' ? pr.inverterExtra : o.id === 'solar' ? pr.solarCost : null;
    o.payback = o.id === 'inverter' || o.id === 'solar' ? paybackMonths(extra, o.saving) : null;
  }
  const money = { currency: pr.currency, entered: pr.grid != null || pr.ampMonth != null, days };
  return {
    generator, cfg, voltage: V, pf, units: A.units, month: A.month, inverter: A.inverter, tiers, tier: cfg.tier, line: T,
    day, load, genLoad, pv: pvW, grid, gen, genA, genPeakA, unserved, E, sinAlt, options: opts, money, warnings,
    otherW, appliances: pvCfg.loads, traces: [...TIERS.flatMap((k) => [tiers[k].run, tiers[k].start, tiers[k].sub]), ...Object.values(E)],
  };
}

export { ampsOf };
