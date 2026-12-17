// The automatic plan drawing is switched off for the release (src/app/features.js). Here: the switch is off outside a
// build; the rows only the generator reads are the ones the values tab hides; the example plans of the start screen are
// the hand-checked test plans; a plot entered as a size only gives the coverage and no setback check; and no
// generator wording reaches the printed report, the tables or the DXF of a plan read from a photo. The screens are
// scanned in the browser (tests/build/start.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GENERATOR, generatorOnlyRow } from '../../src/app/features.js';
import { REGISTRY } from '../../src/core/assumptions/registry.js';
import { importPlan } from '../../src/core/model/import.js';
import { setProject } from '../../src/core/model/ops.js';
import { getResults } from '../../src/core/results/index.js';
import { reportModel } from '../../src/core/export/report.js';
import { scheduleTables } from '../../src/core/export/tables.js';
import { exportDXF } from '../../src/core/export/dxf.js';
import { reportHtml } from '../../src/ui/print/report-html.js';
import { t } from '../../src/i18n/index.js';
import * as REP from '../../src/i18n/ui-export-report.js';
import { fixture, ROOT } from '../helpers.js';
import { genWordsIn } from '../gen-words.js';

// the test plans read from real drawings when present (they stay out of the public repository), and the made-up examples
const has = (f) => fs.existsSync(path.join(ROOT, 'tests/fixtures', f + '.json'));
const example = (f) => fs.readFileSync(path.join(ROOT, 'src/ui/examples', f + '.json'), 'utf8');
const PLANS = [...['test-plan-10x20', 'test-plan-7.5x20', 'test-plan-200m2'].filter(has).map((f) => [f, fixture(f)]),
  ...['sample-10x20', 'sample-7.5x20', 'sample-12x20'].map((f) => [f, example(f)])];
/** The app's words merged with the report's own (as tests/unit/export-report.test.js). */
const wordsFor = (lang) => (key, params) => {
  if (key.startsWith('rep.')) { const e = (lang === 'ar' ? REP.AR : REP.EN)[key]; return typeof e === 'function' ? e(params || {}) : e; }
  return t({ key, params }, lang);
};

test('the switch is off outside a build; the values tab hides exactly the generator-only rows', () => {
  assert.equal(GENERATOR, false);
  const hidden = Object.keys(REGISTRY).filter(generatorOnlyRow);
  assert.ok(hidden.length >= 10, 'gen.* rows hidden');
  for (const k of hidden) assert.match(k, /^(gen\.|simple\.|site\.defaults$)/);
  for (const k of Object.keys(REGISTRY)) if (/^site\.mins\.|^checks\.|^site\.wfr$/.test(k)) assert.ok(!generatorOnlyRow(k), k + ' is read by the plan check: stays');
  // every row whose Arabic or English name speaks of the generator is hidden
  for (const k of Object.keys(REGISTRY)) for (const lang of ['ar', 'en']) {
    const name = t({ key: 'asm.' + k }, lang); if (genWordsIn(name).length) assert.ok(generatorOnlyRow(k), `${k} (${name}) speaks of the generator but is shown`);
  }
});

test('the start screen ships only made-up examples: none is a copy of a test plan read from a real drawing; each imports cleanly and passes the plan check but for cross ventilation', () => {
  const shipped = fs.readdirSync(path.join(ROOT, 'src/ui/examples')).filter((f) => f.endsWith('.json'));
  assert.deepEqual(shipped.sort(), ['sample-10x20.json', 'sample-12x20.json', 'sample-7.5x20.json']);
  // the test plans read from real drawings are kept out of the public repository: compared with here when present
  const fixtures = ['test-plan-10x20', 'test-plan-7.5x20', 'test-plan-200m2'].map((f) => path.join(ROOT, 'tests/fixtures', f + '.json')).filter((f) => fs.existsSync(f)).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  const strip = (p) => JSON.stringify(p.floors.map((F) => F.rooms.map((r) => [r.x, r.y, r.w, r.h])));
  for (const f of shipped) {
    const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/ui/examples', f), 'utf8'));
    for (const fx of fixtures) assert.notEqual(strip(plan), strip(fx), f);
    assert.match(plan.note, /ليس منقولاً من مخطط أحد/);
    const r = importPlan(plan); assert.ok(!r.error, f); assert.deepEqual(r.report.skipped, []); assert.deepEqual(r.report.changes, []);
    const [, W, D] = f.match(/^sample-([\d.]+)x([\d.]+)\.json$/); const p = { ...r.project, site: { W: +W, D: +D } };
    const bad = getResults(p).checks().rows.filter((x) => (x.status === 'bad' || x.status === 'warn') && x.key !== 'vent.cross').map((x) => x.key + ' ' + x.room);
    assert.deepEqual(bad, [], f);
  }
  // the start screen opens them with nothing from the generator: plain imports
  const src = fs.readFileSync(path.join(ROOT, 'src/ui/views/start.js'), 'utf8');
  assert.doesNotMatch(src, /generator\.js|fit\.js|simpleProject|generatePlan|fitPlan/);
});

test('a plot entered as a size only (start screen): the coverage, no setback or party-wall check; a full site is unchanged', () => {
  const plain = importPlan(has('test-plan-7.5x20') ? fixture('test-plan-7.5x20') : example('sample-7.5x20')).project;
  const project = setProject(plain, { site: { W: 7.5, D: 20 } });
  const rows = getResults(project).checks().rows; const keys = new Set(rows.map((r) => r.key));
  assert.ok(keys.has('site.coverage'), 'coverage given');
  assert.ok(!keys.has('site.setbacks') && !keys.has('site.missing') && !keys.has('party.window'), [...keys].filter((k) => k.startsWith('site') || k.startsWith('party')).join(', '));
  assert.equal(rows.find((r) => r.key === 'site.coverage').plotArea, 150);
  // the rest of the check is the same as with no plot at all
  const strip = (R) => R.checks().rows.filter((r) => !r.key.startsWith('site.')).map((r) => [r.key, r.status, r.roomId, r.floorIndex]);
  assert.deepEqual(strip(getResults(project)), strip(getResults(plain)));
  // the DXF draws no plot for a size-only plot (its place under the house is not known): the same file as with none
  const words = (k, q) => t({ key: k, params: q }, 'en'); const dxf = (p) => exportDXF(p, getResults(p), { lang: 'en', t: words, date: '2026-12-16', labels: 'latin' });
  assert.equal(dxf(project), dxf(plain));
});

test('no generator wording in the report, the tables or the DXF of a plan read from a photo, in Arabic and English', () => {
  for (const [f, text] of PLANS) for (const lang of ['ar', 'en']) {
    const { project } = importPlan(text); const p = setProject(project, { climate: { cityId: 'IQ-BGW', lat: 33.31, lon: 44.37, tz: 3 }, site: { W: 10, D: 20 } });
    const R = getResults(p); const words = wordsFor(lang);
    const html = reportHtml(reportModel(p, R, { lang, t: words, date: '2026-12-16' }), { lang });
    assert.deepEqual(genWordsIn(html), [], `${f} ${lang}: report`);
    const tables = JSON.stringify(scheduleTables(p, R, { lang, t: words }));
    assert.deepEqual(genWordsIn(tables), [], `${f} ${lang}: tables`);
    const dxf = exportDXF(p, R, { lang, t: (k, q) => t({ key: k, params: q }, lang), date: '2026-12-16' });
    assert.deepEqual(genWordsIn(dxf), [], `${f} ${lang}: DXF`);
  }
});
