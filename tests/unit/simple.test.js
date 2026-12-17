// Simple mode (src/core/simple/index.js): three questions → generated plan → headline answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../src/core/simple/index.js';
import { getResults } from '../../src/core/results/index.js';
import { validateProject } from '../../src/core/model/validate.js';
import { newProject, setProject } from '../../src/core/model/ops.js';
import { fitPlan } from '../../src/core/calc/fit.js';
import { CITIES, DEFAULT_CITY } from '../../src/core/data/cities.js';
import { use, val } from '../../src/core/assumptions/registry.js';
import { bestMs, SLOW } from '../helpers.js';
// the Plot tab's own functions (UI module, no DOM at import): the reference path for "same as the Plot tab"
import { fullSite, patternDefaults, generateProject, CITIES as PLOT_CITIES } from '../../src/ui/views/site.js';

const beds = (p) => p.floors.reduce((n, F) => n + F.rooms.filter((r) => r.kind === 'bed').length, 0);
const ans = (o = {}) => ({ ...S.simpleDefaults(), ...o });

/** What a user does in the Plot tab for the same answers: new project → (Gulf: switch pattern, accept its defaults) →
 *  plot size and bedrooms → city → Generate. */
function plotTabProject(a) {
  let cur = newProject({ wallH: 3 }); let site = fullSite(null);
  if (S.patternOfCity(a.city) === 'gulf') { const d = patternDefaults(site, 'gulf'); site = d.site; cur = setProject(cur, { wallH: d.wallH }); }
  site.W = a.W; site.D = a.D; site.bedrooms = a.bedrooms; if (site.ensuite > site.bedrooms) site.ensuite = site.bedrooms;
  const c = PLOT_CITIES.find((x) => x.id === a.city);
  cur = setProject(cur, { site, climate: { cityId: c.id, lat: c.lat, lon: c.lon, tz: c.tz } });
  return generateProject(cur, site);
}

test('questions: three, as data, with message keys, ranges and defaults; city options read from cities.js', () => {
  assert.deepEqual(S.SIMPLE_QUESTIONS.map((q) => q.id), ['land', 'city', 'bedrooms']);
  for (const q of S.SIMPLE_QUESTIONS) { assert.equal(q.labelKey, `simple.q.${q.id}.label`); assert.equal(q.helpKey, `simple.q.${q.id}.help`); }
  const [land, city, bed] = S.SIMPLE_QUESTIONS; const D = val('site.defaults');
  assert.deepEqual(land.fields.map((f) => [f.id, f.default]), [['W', D.W], ['D', D.D]]);
  for (const f of land.fields) assert.ok(f.min > 0 && f.min < f.default && f.default < f.max && f.step > 0);
  assert.deepEqual(city.options, Object.keys(CITIES)); assert.equal(city.default, DEFAULT_CITY);
  assert.deepEqual([bed.min, bed.max, bed.step, bed.default], [1, 8, 1, D.bedrooms]);
  for (const q of S.SIMPLE_QUESTIONS) for (const k of [q.labelKey, q.helpKey, ...(q.fields || []).map((f) => f.labelKey)]) assert.ok(S.SIMPLE_KEYS.includes(k), k);
});

test('defaults: a valid v4 project with rooms on every floor and the chosen city', () => {
  const { project, warnings } = S.simpleProject(S.simpleDefaults());
  assert.deepEqual(validateProject(project), []);
  assert.equal(project.climate.cityId, DEFAULT_CITY); assert.equal(project.site.pattern, 'iraq');
  assert.equal(project.floors.length, val('site.defaults').floors);
  for (const F of project.floors) assert.ok(F.rooms.some((r) => r.type === 'room'), `rooms on ${F.name}`);
  assert.ok(Array.isArray(warnings)); assert.ok(S.isSimpleReady(project));
});

test('warnings: the auto layout\'s own list (calc/fit.js), passed through unchanged (same count and order)', () => {
  for (const a of [ans(), ans({ W: 10, D: 20, bedrooms: 6 }), ans({ city: 'KW-KWI', W: 20, D: 30 })]) {
    const { project, warnings } = S.simpleProject(a);
    const { plan } = fitPlan(S.simpleSite(a), { wallH: project.wallH });
    assert.deepEqual(warnings, plan.warn);
  }
  // a plot that takes fewer bedrooms than asked: the plan says so first
  const w = S.simpleProject(ans({ W: 10, D: 20, bedrooms: 6 })).warnings; assert.equal(w[0].key, 'gen.fit.bedrooms'); assert.equal(w[0].params.asked, 6);
  // a plot that takes no house at the minimum sizes is refused with the reason
  const r = S.simpleProject(ans({ city: 'KW-KWI', W: 10, D: 20 }));
  assert.equal(r.project, null); assert.equal(r.errors[0].key, 'simple.e.noFit'); assert.deepEqual(r.errors[0].params, { w: 7, d: 12 });
});

test('each question changes what it should', () => {
  const area = (a) => getResults(S.simpleProject(a).project).quantities().floorArea.value;
  assert.ok(area(ans({ W: 16 })) > area(ans({ W: 12 })), 'wider plot → bigger built area');
  assert.ok(area(ans({ D: 30 })) > area(ans({ D: 20 })), 'deeper plot → bigger built area');
  assert.ok(beds(S.simpleProject(ans({ bedrooms: 6 })).project) > beds(S.simpleProject(ans({ bedrooms: 3 })).project), 'more bedrooms → more bed rooms');
  const k = S.simpleProject(ans({ city: 'KW-KWI', W: 20, D: 30 })).project;
  assert.equal(k.site.pattern, 'gulf'); assert.equal(k.climate.cityId, 'KW-KWI'); assert.equal(k.wallH, val('site.mins.gulf').wallH);
  assert.deepEqual([k.climate.lat, k.climate.lon, k.climate.tz], [CITIES['KW-KWI'].lat, CITIES['KW-KWI'].lon, CITIES['KW-KWI'].tz]);
  assert.equal(S.simpleProject(ans({ city: 'IQ-BSR' })).project.site.pattern, 'iraq');
  for (const id of Object.keys(CITIES)) assert.equal(S.patternOfCity(id), id.startsWith('IQ') ? 'iraq' : 'gulf');
});

test('out-of-range answers give errors, not a project', () => {
  const keys = (a) => S.simpleErrors(a).map((e) => e.key);
  assert.deepEqual(keys(S.simpleDefaults()), []);
  // land too small for the generator: its own small-site check on the buildable rectangle (gen.layout)
  const K = val('gen.layout'); const iq = S.landLimits('IQ-BGW'), gu = S.landLimits('KW-KWI');
  assert.ok(gu.W[0] > iq.W[0] && gu.D[0] > iq.D[0], 'Gulf setbacks need a bigger plot');
  assert.deepEqual(keys(ans({ W: iq.W[0], D: iq.D[0] })), []);
  assert.deepEqual(keys(ans({ W: iq.W[0] - 0.5 })), ['simple.e.landSmall']);
  assert.deepEqual(keys(ans({ D: iq.D[0] - 0.5 })), ['simple.e.landSmall']);
  assert.deepEqual(keys(ans({ city: 'KW-KWI', W: iq.W[0], D: 30 })), ['simple.e.landSmall'], 'enough for Iraq, not for the Gulf setbacks');
  const small = S.simpleErrors(ans({ W: 5 }))[0]; assert.equal(small.params.buildW, K.smallSiteW); assert.equal(small.params.minW, iq.W[0]);
  assert.deepEqual(keys(ans({ W: 0 })), ['simple.e.width']); assert.deepEqual(keys(ans({ W: 'x' })), ['simple.e.width']);
  assert.deepEqual(keys(ans({ D: 201 })), ['simple.e.depth']);
  for (const b of [0, 9, 2.5, '', null]) assert.deepEqual(keys(ans({ bedrooms: b })), ['simple.e.bedrooms'], String(b));
  assert.deepEqual(keys(ans({ city: 'XX-NOPE' })), ['simple.e.city']); assert.deepEqual(keys(ans({ city: undefined })), ['simple.e.city']);
  for (const a of [ans({ W: 5 }), ans({ bedrooms: 9 }), ans({ city: 'XX-NOPE' })]) {
    const r = S.simpleProject(a); assert.equal(r.project, null); assert.ok(r.errors.length);
  }
  for (const e of S.simpleErrors({ W: -1, D: 1e9, city: 'no', bedrooms: 99 })) assert.ok(S.SIMPLE_KEYS.includes(e.key), e.key);
  // the limits are registry rows (design-rule) with their range; an override inside that range is used
  assert.equal(use('simple.bedrooms').status, 'design-rule'); assert.equal(use('simple.landMax').status, 'design-rule');
  assert.deepEqual(S.simpleErrors(ans({ bedrooms: 7 }), { 'simple.bedrooms': 6 }).map((e) => e.key), ['simple.e.bedrooms']);
});

test('overrides: used by the generator and stored in the project', () => {
  const ov = { 'simple.bedrooms': 6 }; const { project } = S.simpleProject(ans({ bedrooms: 5 }), ov);
  assert.deepEqual(project.assumptions, ov); assert.deepEqual(validateProject(project), []);
});

test('same project as the Plot tab for the same answers (floors, rooms, openings, site, wall height, city)', () => {
  for (const a of [ans(), ans({ W: 10, D: 20, bedrooms: 3, city: 'IQ-BSR' }), ans({ W: 20, D: 30, city: 'KW-KWI' }), ans({ W: 15, D: 28, bedrooms: 6, city: 'AE-DXB' }), ans({ bedrooms: 1 })]) {
    const mine = S.simpleProject(a); const ref = plotTabProject(a);
    assert.ok(!ref.error, ref.error);
    assert.deepEqual(mine.project.floors, ref.project.floors, JSON.stringify(a));
    for (const k of ['site', 'wallH', 'climate', 'street', 'party', 'orientation', 'fences', 'assumptions']) assert.deepEqual(mine.project[k], ref.project[k], k);
    assert.deepEqual(mine.warnings, ref.warn);
  }
});

test('headlines: existing result traces (same objects as getResults, AC total = the upgrades tab\'s today)', () => {
  const { project } = S.simpleProject(S.simpleDefaults()); const R = getResults(project); const H = S.headline(R);
  const by = (id) => H.filter((h) => h.id === id);
  assert.ok(H.length >= 5 && H.length <= 8, `${H.length} items`);
  for (const h of H) { assert.equal(h.labelKey, 'simple.h.' + h.id); assert.ok(S.SIMPLE_KEYS.includes(h.labelKey)); assert.ok(h.trace && h.trace.formulaId, h.id); assert.equal(h.error, undefined); }
  assert.equal(by('builtArea')[0].trace, R.quantities().floorArea);
  assert.equal(by('coolingLoad')[0].trace, R.cooling().range.trace);
  assert.equal(by('solarPanels')[0].trace, R.pv().panels);
  assert.equal(by('blocks')[0].trace, R.quantities().items.find((x) => x.key === 'bricks_or_blocks').trace);
  const F = R.electrical().floors.filter((x) => x.demand);
  assert.deepEqual([...by('mainBreaker'), ...by('maxDemand')].map((h) => h.trace), F.map((x) => (x.demand.mainIn.value != null ? x.demand.mainIn : x.demand.total)));
  const ac = by('ac')[0]; const today = R.upgrades().today.btu;
  for (const k of ['value', 'unit', 'formulaId']) assert.deepEqual(ac.trace[k], today[k], k);
  assert.equal(ac.trace.inputs.housePeakW, R.cooling().total); assert.deepEqual(ac.trace.assumptions, today.assumptions);
  assert.equal(ac.trace.value, R.upgrades().base.btu, 'same number as the upgrades house sum');
  assert.equal(ac.params.rooms, R.cooling().units.length); assert.ok(ac.params.units >= ac.params.rooms);
  assert.deepEqual(ac.parts.map((p) => p.trace), R.cooling().units.map((u) => u.acTrace));
  assert.ok(Array.isArray(by('coolingLoad')[0].trace.value) && by('coolingLoad')[0].trace.value[0] <= by('coolingLoad')[0].trace.value[1]);
});

test('isSimpleReady: rooms and a known city', () => {
  const { project } = S.simpleProject(S.simpleDefaults());
  assert.equal(S.isSimpleReady(project), true);
  assert.equal(S.isSimpleReady(setProject(project, { climate: null })), false);
  assert.equal(S.isSimpleReady(setProject(project, { climate: { cityId: 'XX-NOPE', lat: 0, lon: 0, tz: 0 } })), false);
  assert.equal(S.isSimpleReady(setProject(newProject(), { climate: project.climate })), false, 'no rooms');
  assert.equal(S.isSimpleReady(null), false);
});

test('speed: answers → headlines on a typical plot, target under 300 ms (best of 5, fresh project each time)', () => {
  const answers = [ans(), ans({ W: 11, D: 24 }), ans({ W: 13, D: 26 })];
  const best = bestMs((i) => { const { project } = S.simpleProject(answers[i % 3]); S.headline(getResults(project)); });
  console.log(`simple mode answers → headlines: best ${best.toFixed(0)} ms`);
  assert.ok(best < 300 * SLOW, `${best.toFixed(0)} ms`);
});
