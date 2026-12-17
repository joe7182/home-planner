// The auto layout the app uses (src/core/calc/fit.js, Phase 6b item 2): never a plan that fails the tool's own checks;
// when the programme does not fit it is made smaller and every change is said; when nothing fits it refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPlan, judge } from '../../src/core/calc/fit.js';
import { generatePlan, defaultSite } from '../../src/core/calc/generator.js';
import { simpleSite } from '../../src/core/simple/index.js';
import { val } from '../../src/core/assumptions/registry.js';
import { t } from '../../src/i18n/index.js';

const site = (W, D, city, bedrooms, floors = 2) => {
  const ov = floors === val('site.defaults').floors ? {} : { 'site.defaults': { ...val('site.defaults'), floors } };
  return { s: simpleSite({ W, D, city, bedrooms }, ov), ov };
};

test('a plan that passes as asked is kept as asked (no change said)', () => {
  const { s } = site(10, 20, 'IQ-BSR', 3);
  const r = fitPlan(s, { wallH: 3 }); assert.ok(r.plan); assert.deepEqual(r.changes, []);
  assert.ok(judge(r.plan, s, 3).ok);
  assert.ok(!r.plan.warn.some((w) => w.key.startsWith('gen.fit.')));
});

test('a programme too big for the plot: fewer rooms, every change said first, and the plan passes every check', () => {
  const { s, ov } = site(7.5, 20, 'IQ-BGW', 3, 1);
  const r = fitPlan(s, { wallH: 3, overrides: ov }); assert.ok(r.plan);
  assert.ok(judge(r.plan, s, 3, ov).ok);
  assert.ok(r.changes.length > 0); assert.deepEqual(r.plan.warn.slice(0, r.changes.length), r.changes);
  const beds = r.plan.floors.flatMap((F) => F.rooms).filter((q) => q.kind === 'bed').length;
  const said = r.changes.find((c) => c.key === 'gen.fit.bedrooms'); assert.ok(said); assert.equal(said.params.asked, 3); assert.equal(said.params.built, beds);
  for (const c of r.changes) for (const lang of ['ar', 'en']) assert.ok(t(c, lang).length > 20, `${c.key} ${lang}`);
  assert.deepEqual(r.plan.site, s, 'the plan keeps the answers as asked');
});

test('B\'s own layout of the same answers would squeeze a row below the minimum sizes (what fitPlan prevents)', () => {
  const { s, ov } = site(7.5, 20, 'IQ-BGW', 3, 1);
  const plan = generatePlan(JSON.parse(JSON.stringify(s)), { wallH: 3, overrides: ov, mode: 'B' });
  assert.ok(plan.warn.some((w) => w.key === 'gen.warn.rowWidth'));
  assert.equal(judge(plan, s, 3, ov).ok, false);
});

test('a plot that takes no house at the minimum sizes is refused, with what is left to build on', () => {
  const { s } = site(10, 20, 'KW-KWI', 3);
  const r = fitPlan(s, { wallH: 3.2 }); assert.equal(r.plan, null);
  assert.deepEqual(r.error, { key: 'gen.e.noFit', params: { w: 7, d: 12 } });
  assert.match(t(r.error, 'en'), /7 × 12 m/); assert.match(t(r.error, 'ar'), /7 × 12/);
});

test('same answers → the same plan; a result can be changed without changing the next one', () => {
  const { s } = site(12, 25, 'IQ-BGW', 5);
  const a = fitPlan(s, { wallH: 3 }); a.plan.floors[0].rooms[0].w = 99;
  const b = fitPlan(s, { wallH: 3 }); assert.notEqual(b.plan.floors[0].rooms[0].w, 99);
  assert.deepEqual(fitPlan(JSON.parse(JSON.stringify(s)), { wallH: 3 }), b);
});

test('the generator\'s default site (12 × 25, 2 floors, 4 bedrooms, 4 en-suites): Iraq as asked; Gulf (9 × 17 m after setbacks) with 3 bedrooms, no en-suite and no light well, said', () => {
  const out = {};
  for (const pattern of ['iraq', 'gulf']) {
    const s = defaultSite(pattern); const wallH = val('site.mins.' + pattern).wallH;
    const r = fitPlan(s, { wallH }); assert.ok(r.plan, pattern); assert.ok(judge(r.plan, s, wallH).ok, pattern); out[pattern] = r.changes;
  }
  assert.deepEqual(out, { iraq: [], gulf: [{ key: 'gen.fit.bedrooms', params: { asked: 4, built: 3 } }, { key: 'gen.fit.ensuite', params: { asked: 3, built: 0 } }, { key: 'gen.fit.drop.open', params: {} }] });
});

test('Phase 6b review: a stair is drawn at most gen.v3.shaftSlack past its own depth, stacked over the floor below; the strip beside it is part of the room next to it', async () => {
  const { stairSize } = await import('../../src/core/calc/generator.js');
  let cut = 0;
  for (const [W, D, city, beds] of [[10, 20, 'IQ-BSR', 3], [12, 25, 'IQ-BGW', 3], [12, 25, 'AE-DXB', 3], [15, 30, 'IQ-BSR', 4], [15, 30, 'KW-KWI', 5]]) {
    const { s } = site(W, D, city, beds); const wallH = val('site.mins.' + s.pattern).wallH;
    const r = fitPlan(s, { wallH }); assert.ok(r.plan, `${W}×${D} ${city}`);
    const need = stairSize(s.mins.stairW, wallH).d; const slack = val('gen.v3.shaftSlack');
    const st = r.plan.floors.map((F) => F.rooms.find((q) => q.kind === 'stairs'));
    assert.ok(st[0].h <= need + slack + 1e-6, `${W}×${D} ${city}: stair ${st[0].h} m deep, needs ${need}`);
    for (const u of st.slice(1)) assert.deepEqual([u.x, u.y, u.w, u.h], [st[0].x, st[0].y, st[0].w, st[0].h], 'stacked exactly');
    for (const F of r.plan.floors) for (const q of F.rooms.filter((x) => x.kind === 'part' && x.group)) assert.ok(F.rooms.some((x) => x.name === q.group), `${q.name}: its room is on the floor`);
    if (st[0].h < r.plan.floors[0].bandDepths[2] - 1e-6) cut++;
  }
  assert.ok(cut >= 3, `stairs cut short in ${cut} of 5 plans`);
});
