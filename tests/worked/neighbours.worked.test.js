// Worked example: docs/worked-examples/neighbours.md (the neighbour part of the guest room, simple mode 10×20 Basra)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simpleProject } from '../../src/core/simple/index.js';
import { getResults } from '../../src/core/results/index.js';
import { validateProject } from '../../src/core/model/validate.js';
import { setAssumption } from '../../src/core/model/ops.js';
import { statusOf } from '../../src/core/assumptions/trace.js';

const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} vs ${b}`);
const reviewerCase = () => simpleProject({ W: 10, D: 20, city: 'IQ-BSR', bedrooms: 3 }).project;
const guestRoom = (project) => getResults(project).cooling().units.find((u) => u.fi === 0 && u.name === 'غرفة ضيوف');

// hand numbers of the worked example
const Uint = 1 / (0.13 + 0.012 / 0.36 + 0.12 / 0.54 + 0.012 / 0.36 + 0.13); // 1.82186
const Uwall = 1 / (0.04 + 0.012 / 0.99 + 0.24 / 0.54 + 0.012 / 0.36 + 0.13); // 1.51538
const To = 49.4 - 17.9 * 0.03, dT = To - 24; // 48.863, 24.863
const HAND = [ // [area field, room, U, A, factor, k, W]
  ['partyWallM2', null, Uwall, 12.3, 'cooling.partyFactor', 0.3, 139.028],
  ['wallM2', 'حمام ضيوف', Uint, 6.6, 'cooling.unconditionedFactor', 0.5, 149.480],
  ['wallM2', 'مغاسل', Uint, 5.7, 'cooling.unconditionedFactor', 0.5, 129.096],
  ['ceilingM2', 'ممر أمامي', 2.5, 8.03, 'cooling.unconditionedFactor', 0.5, 249.562],
];

test('N1 guest room, Basra 10×20 simple mode: neighbour part at the July 15 h peak = 667.17 W, surface by surface', () => {
  near(Uint, 1.82186, 5e-6); near(Uwall, 1.51538, 5e-6); near(To, 48.863, 1e-9);
  const u = guestRoom(reviewerCase()); assert.ok(u, 'the guest room is a cooled room of the plan');
  assert.equal(u.peakMonth, 7); assert.equal(u.peakHour, 15);
  const t = u.parts.neigh; near(t.inputs.outdoor.value, To, 1e-9); assert.equal(t.inputs.Tin, 24);
  const recs = t.inputs.neighbourSurfaces; assert.equal(recs.length, HAND.length);
  HAND.forEach(([field, room, U, A, factor, k, W], i) => {
    const r = recs[i];
    near(r[field], A, 1e-9); near(r.U, U, 1e-9); assert.equal(r.factor, factor); assert.equal(r.k, k); near(r.W, W, 5e-4);
    if (room) assert.equal(r.room, room); else assert.equal(r.room, undefined, 'a party wall has no room behind it in the plan');
  });
  assert.equal(recs[3].floor, 'الأول', 'the corridor above is on the first floor');
  near(HAND.reduce((a, x) => a + x[6], 0), 667.166, 5e-4);
  near(t.value, 667.166, 5e-3);
  near(recs.reduce((a, r) => a + r.W, 0), t.value, 1e-9);
  assert.equal(t.inputs.doorlessOpenings, 0);
});

test('N1 what is not counted: cooled neighbours (kitchen, hall, bedroom 2), the ground slab, and no wall twice', () => {
  const C = getResults(reviewerCase()).cooling();
  const u = C.units.find((x) => x.fi === 0 && x.name === 'غرفة ضيوف'); const recs = u.parts.neigh.inputs.neighbourSurfaces;
  for (const name of ['مطبخ', 'مطبخ ·', 'هول', 'غرفة نوم 2', 'درج']) assert.ok(!recs.some((r) => r.room === name), name);
  for (const x of C.units.filter((v) => v.fi === 0)) assert.ok(!x.parts.neigh.inputs.neighbourSurfaces.some((r) => 'floorM2' in r || 'floorOutdoorM2' in r), `${x.name}: no ground-floor slab`);
  const cooled = new Set(C.units.map((x) => x.name));
  for (const x of C.units) for (const r of x.parts.neigh.inputs.neighbourSurfaces) if (r.room) assert.ok(!cooled.has(r.room), `${x.name} → ${r.room} is cooled`);
  for (const x of C.units) near(x.parts.neigh.inputs.neighbourSurfaces.reduce((a, r) => a + r.W, 0), x.parts.neigh.value, 1e-6);
});

test('N1 k per neighbour type is a per-project value: project.assumptions, status "user", range 0–1', () => {
  const p = setAssumption(reviewerCase(), 'cooling.unconditionedFactor', 0.3);
  assert.deepEqual(validateProject(p), []);
  const u = guestRoom(p); const t = u.parts.neigh;
  // the room's peak moves to August 15 h (July offset 0, August −0.5 K): T_o = 48.363 °C, 24.363 K
  assert.equal(u.peakMonth, 8); assert.equal(u.peakHour, 15); near(t.inputs.outdoor.value, 48.363, 1e-9);
  near(t.value, (139.028 / dT + (149.480 + 129.096 + 249.562) / dT * 0.3 / 0.5) * 24.363, 5e-3); // 446.74 W
  const row = t.assumptions.find((a) => a.key === 'cooling.unconditionedFactor'); assert.equal(row.status, 'user'); assert.equal(row.value, 0.3);
  assert.deepEqual(t.inputs.neighbourSurfaces.map((r) => r.k), [0.3, 0.3, 0.3, 0.3]);
  assert.equal(statusOf(t), 'verify', 'still rests on the ASHRAE daily-range profile (verify)');
  for (const bad of [1.2, -0.1, 'x']) assert.match(validateProject(setAssumption(reviewerCase(), 'cooling.partyFactor', bad)).join(), /assumptions.cooling.partyFactor/);
});
