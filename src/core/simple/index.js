// Simple mode (for a home owner, not an engineer): three questions → a generated plan → a few headline answers.
// Pure and UI-free. Everything the owner is not asked comes from the plan generator's defaults for the city's pattern
// ('iraq' for IQ cities, 'gulf' for the other countries): defaultSite, buildable and generatePlan (calc/generator.js),
// then importPlan (model/import.js). The project is the one the Plot tab makes for the same answers (same site, wall
// height of the pattern, city in project.climate). The headlines are existing result traces (results/index.js); no
// number is calculated here.
//
//   const answers = simpleDefaults();                      // {W, D, city, bedrooms}
//   const errs = simpleErrors(answers);                    // [{key, params, field}] — empty when the answers are usable
//   const { project, warnings } = simpleProject(answers);  // warnings: the generator's message objects, unchanged
//   const items = headline(getResults(project));           // [{id, labelKey, params, trace, parts?}]
import { defaultSite, buildable } from '../calc/generator.js';
import { fitPlan } from '../calc/fit.js';
import { importPlan } from '../model/import.js';
import { validateProject } from '../model/validate.js';
import { newProject, setProject } from '../model/ops.js';
import { CITIES, DEFAULT_CITY } from '../data/cities.js';
import { use, val } from '../assumptions/registry.js';
import { acTotalTrace } from '../results/upgrades.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const r1 = (v) => Math.round(v * 10) / 10;
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/** Generator pattern of a city: 'iraq' for Iraqi cities (id 'IQ-…'), 'gulf' for every other country. */
export const patternOfCity = (cityId) => (String(cityId || '').slice(0, 2) === 'IQ' ? 'iraq' : 'gulf');
/** City ids, read from data/cities.js each time (other cities may be added there). */
export const cityIds = () => Object.keys(CITIES);

// the generator's own small-site limit (same merge of overrides as the generator's layoutOf)
const layout = (ov = {}) => ({ ...val('gen.layout', {}), ...(ov['gen.layout'] || {}) });

/** Smallest and largest plot for a city's pattern, in metres: the smallest is the land whose buildable rectangle
 *  (after that pattern's setbacks and front garden, calc/generator.js buildable) just meets the generator's
 *  small-site check (gen.layout smallSiteW × smallSiteD); the largest is registry row 'simple.landMax'. */
export const landLimits = (cityId, ov = {}) => landLimitsOf(patternOfCity(cityId), ov);
function landLimitsOf(pattern, ov = {}) {
  const s = defaultSite(pattern, ov); const b = buildable(s, ov); const K = layout(ov); const max = val('simple.landMax', ov);
  return { W: [r1(s.W - b.w + K.smallSiteW), max], D: [r1(s.D - b.d + K.smallSiteD), max] };
}

/** The three questions as data. Label/help text: i18n 'simple.q.<id>.label' / 'simple.q.<id>.help' (and per field
 *  of the land question 'simple.q.land.W' / 'simple.q.land.D'; city names: 'site.city.<id>'). min/max/step are input guards;
 *  the land minimum depends on the city (landLimits): the value here is the smallest over all patterns. */
export const SIMPLE_QUESTIONS = Object.freeze([
  {
    id: 'land', kind: 'size', labelKey: 'simple.q.land.label', helpKey: 'simple.q.land.help', unit: 'm',
    get fields() {
      const D = val('site.defaults'); const lim = ['iraq', 'gulf'].map((p) => landLimitsOf(p)); const step = val('gen.grid');
      return [
        { id: 'W', labelKey: 'simple.q.land.W', min: Math.min(...lim.map((l) => l.W[0])), max: lim[0].W[1], step, default: D.W },
        { id: 'D', labelKey: 'simple.q.land.D', min: Math.min(...lim.map((l) => l.D[0])), max: lim[0].D[1], step, default: D.D },
      ];
    },
  },
  { id: 'city', kind: 'select', labelKey: 'simple.q.city.label', helpKey: 'simple.q.city.help', default: DEFAULT_CITY, optionKey: 'site.city.', get options() { return cityIds(); } },
  {
    id: 'bedrooms', kind: 'int', labelKey: 'simple.q.bedrooms.label', helpKey: 'simple.q.bedrooms.help', step: 1,
    get min() { return use('simple.bedrooms').min ?? 1; }, get max() { return val('simple.bedrooms'); }, get default() { return val('site.defaults').bedrooms; },
  },
]);

/** Default answers: B's example plot and bedrooms, default city. */
export function simpleDefaults() {
  const D = val('site.defaults'); return { W: D.W, D: D.D, city: DEFAULT_CITY, bedrooms: D.bedrooms };
}

/**
 * Answers out of range. @param a {W, D, city, bedrooms} @param ov assumption overrides
 * @returns [{key, params, field}] — keys: simple.e.city, simple.e.width, simple.e.depth, simple.e.landSmall, simple.e.bedrooms
 */
export function simpleErrors(a = {}, ov = {}) {
  const out = []; const e = (key, field, params = {}) => out.push({ key, params, field });
  const cityOk = Object.prototype.hasOwnProperty.call(CITIES, a.city);
  if (!cityOk) e('simple.e.city', 'city', { city: a.city == null ? '' : String(a.city) });
  const lim = landLimits(cityOk ? a.city : DEFAULT_CITY, ov); const W = num(a.W), D = num(a.D); const max = val('simple.landMax', ov);
  const okW = Number.isFinite(W) && W > 0 && W <= max, okD = Number.isFinite(D) && D > 0 && D <= max;
  if (!okW) e('simple.e.width', 'W', { min: lim.W[0], max });
  if (!okD) e('simple.e.depth', 'D', { min: lim.D[0], max });
  if (okW && okD && cityOk) {
    const s = { ...defaultSite(patternOfCity(a.city), ov), W, D }; const b = buildable(s, ov); const K = layout(ov);
    if (b.w < K.smallSiteW || b.d < K.smallSiteD) e('simple.e.landSmall', b.w < K.smallSiteW ? 'W' : 'D', { w: b.w, d: b.d, minW: lim.W[0], minD: lim.D[0], buildW: K.smallSiteW, buildD: K.smallSiteD });
  }
  const n = num(a.bedrooms); const bmin = use('simple.bedrooms', ov).min ?? 1, bmax = val('simple.bedrooms', ov);
  if (!(Number.isInteger(n) && n >= bmin && n <= bmax)) e('simple.e.bedrooms', 'bedrooms', { min: bmin, max: bmax });
  return out;
}

/** The generator's site answers for the simple answers: defaultSite of the city's pattern with W, D and bedrooms set
 *  (en-suites capped at the bedrooms, as the Plot tab form does). */
export function simpleSite(a, ov = {}) {
  const s = defaultSite(patternOfCity(a.city), ov); s.W = num(a.W); s.D = num(a.D); s.bedrooms = num(a.bedrooms);
  if (s.ensuite > s.bedrooms) s.ensuite = s.bedrooms;
  return s;
}

/**
 * A v4 project for the answers (passes validateProject), the same as the Plot tab makes: generator defaults of the
 * pattern, the pattern's wall height (site.mins.<pattern>.wallH, what the Plot tab sets with the pattern), the city in
 * project.climate. @param ov assumption overrides: used by the generator and stored as project.assumptions.
 * @returns {project, warnings, report} — warnings are the generator's own message objects, in its order;
 *          on bad answers {project: null, warnings: [], errors: [{key, params, field}]}.
 */
export function simpleProject(a, ov = {}) {
  const errors = simpleErrors(a, ov); if (errors.length) return { project: null, warnings: [], errors };
  const pattern = patternOfCity(a.city); const site = simpleSite(a, ov); const wallH = val('site.mins.' + pattern, ov).wallH;
  const c = CITIES[a.city]; const climate = { cityId: a.city, lat: c.lat, lon: c.lon, tz: c.tz };
  const fitted = fitPlan(site, { wallH, overrides: ov });
  if (!fitted.plan) return { project: null, warnings: [], errors: [{ key: 'simple.e.noFit', params: fitted.error.params, field: 'W' }] };
  const plan = fitted.plan; const res = importPlan(plan);
  if (res.error) return { project: null, warnings: plan.warn, errors: [{ key: 'simple.e.generate', params: { reason: res.error, detail: (res.errors || []).slice(0, 3).join('; ') }, field: null }] };
  const project = setProject(res.project, { site, wallH, climate });
  if (Object.keys(ov).length) project.assumptions = clone(ov);
  const bad = validateProject(project);
  if (bad.length) return { project: null, warnings: plan.warn, errors: [{ key: 'simple.e.generate', params: { reason: 'invalid-v4', detail: bad.slice(0, 3).join('; ') }, field: null }] };
  return { project, warnings: plan.warn, report: res.report };
}

/** Whether a project is enough for the headlines: at least one room and a known city. */
export function isSimpleReady(project) {
  if (!project || !Array.isArray(project.floors)) return false;
  const cityOk = !!(project.climate && Object.prototype.hasOwnProperty.call(CITIES, project.climate.cityId));
  return cityOk && project.floors.some((F) => (F.rooms || []).some((r) => r.type === 'room'));
}

/**
 * Headline answers for a home owner, each an existing result trace (a click shows how it was calculated).
 * @param R getResults(project)
 * @returns [{id, labelKey, params, trace, parts?, error?}] in display order:
 *   builtArea   – floor area of all floors (quantities floorArea, m²)
 *   coolingLoad – house cooling peak as a range [low, high] W (cooling peakRange; opens the total and every room)
 *   ac          – total AC size, BTU/h (upgrade.acBtu: Σ of each cooled room's unit); params {units, rooms};
 *                 parts: each room's chosen unit (ac.select traces)
 *   solarPanels – panel count with its range (pv.panels)
 *   mainBreaker – one per floor board (elec.mainBreaker, A; params {floor}); when no breaker size fits (above the
 *                 largest main breaker) the floor's maximum demand instead: id 'maxDemand' (elec.maxDemand, A)
 *   blocks      – bricks or blocks with their range (qty.bricks_or_blocks, pcs)
 *   genAmps     – amperes to ask the neighbourhood generator for (amp.subscribe, A) for the default tier (amp.tier: the
 *                 appliances + the bedroom ACs); params {tier, low, high} (running-current range); the view writes the
 *                 one line "ask for N A: enough for …" from R.ampere(); only where a neighbourhood generator is the usual
 *                 backup (amp.generatorCountries: Iraq by default), nothing in the Gulf cities
 * An area that fails gives {trace: null, error: {key: 'simple.h.error', params: {area, message}}} for its items.
 * Runs cooling, pv, quantities, electrical and ampere, never the upgrades area (that one re-runs every alternative).
 */
export function headline(R) {
  const out = [];
  const area = (name, ids, fn) => {
    let items; try { items = fn(); } catch (err) { items = ids.map((id) => ({ id, labelKey: 'simple.h.' + id, params: {}, trace: null, error: { key: 'simple.h.error', params: { area: name, message: String(err && err.message || err) } } })); }
    out.push(...items);
  };
  const item = (id, trace, params = {}, extra = {}) => ({ id, labelKey: 'simple.h.' + id, params, trace, ...extra });
  area('quantities', ['builtArea'], () => [item('builtArea', R.quantities().floorArea)]);
  area('cooling', ['coolingLoad', 'ac'], () => {
    const C = R.cooling();
    const units = C.units.reduce((a, u) => a + u.ac.n, 0);
    return [
      item('coolingLoad', C.range.trace, {}, C.blockSpread ? { noteKey: (R.settings.defaulted || []).includes('wall') ? 'simple.blockSpread.assumed' : 'simple.blockSpread.chosen' } : {}),
      item('ac', acTotalTrace(C, R.ov), { units, rooms: C.units.length }, { parts: C.units.map((u) => ({ floor: u.floor, room: u.name, units: u.ac.n, trace: u.acTrace })) }),
    ];
  });
  area('pv', ['solarPanels'], () => [item('solarPanels', R.pv().panels)]);
  area('electrical', ['mainBreaker'], () => R.electrical().floors.filter((F) => F.demand).map((F) => (F.demand.mainIn.value != null
    ? item('mainBreaker', F.demand.mainIn, { floor: F.name, floorId: F.id })
    : item('maxDemand', F.demand.total, { floor: F.name, floorId: F.id }, { noteKey: 'simple.maxDemand.note', noteParams: { max: Math.max(...val('elec.mainMcb', R.ov)) } }))));
  area('quantities', ['blocks'], () => [item('blocks', R.quantities().items.find((x) => x.key === 'bricks_or_blocks').trace)]);
  area('ampere', ['genAmps'], () => { const A = R.ampere(); if (!A.generator) return []; const T = A.line; return [item('genAmps', T.sub, { tier: A.tier, low: Math.floor(T.run.range.low), high: Math.ceil(T.run.range.high) })]; });
  return out;
}

/** All message keys this module can return (for the i18n tables). */
export const SIMPLE_KEYS = Object.freeze([
  'simple.q.land.label', 'simple.q.land.help', 'simple.q.land.W', 'simple.q.land.D',
  'simple.q.city.label', 'simple.q.city.help', 'simple.q.bedrooms.label', 'simple.q.bedrooms.help',
  'simple.e.city', 'simple.e.width', 'simple.e.depth', 'simple.e.landSmall', 'simple.e.bedrooms', 'simple.e.generate',
  'simple.h.builtArea', 'simple.h.coolingLoad', 'simple.h.ac', 'simple.h.solarPanels', 'simple.h.mainBreaker', 'simple.h.maxDemand', 'simple.maxDemand.note', 'simple.h.blocks', 'simple.h.genAmps', 'simple.genLine', 'simple.h.error',
]);
