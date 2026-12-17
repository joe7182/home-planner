// Phase 4 corrections (the reviewer's round on the electrical drawing set): open spaces, the pool, outdoor sockets, the
// cable practice floor, and what the board schedule says about them. A house with a garden, a pool in it, a timber deck,
// a car shade and a balcony:
//   an open space has no ceiling: no ceiling light over the lawn, the pool water or the deck; wall lights on the house
//     walls round it instead, one every elec.outdoor.lightSpacing; the car shade (a roofed shade) keeps ceiling lights;
//   no point within elec.pool.keepOut.reachM of the pool's edge below zoneH (BS 7671 Section 702); one line on the cover
//     and on the floor's plans says the pool's electrics are not in the set;
//   outdoor sockets grouped on radials of their own (not one per circuit), with no floor area counted;
//   lighting never below 1.5 mm², a split AC or water heater never below 2.5 mm² (elec.cable.practiceMin), the
//     calculated minimum kept beside it; the schedule's voltage-drop limit column and its "over the limit" mark;
//   a main breaker the tool does not size is "set by the electrician from the supply", never an empty cell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importPlan } from '../../src/core/model/import.js';
import { getResults } from '../../src/core/results/index.js';
import { val, REGISTRY } from '../../src/core/assumptions/registry.js';
import { elecSetHtml, packInto } from '../../src/ui/print/elec-set.js';
import { elecSetKit, elecSetInput } from '../../src/ui/print/elec-set-kit.js';
import { buildWalls } from '../../src/core/geometry/walls.js';

function reading() {
  return {
    version: 3, north: 0, wallH: 3, front: 'S', walls: { ext: 0.24, int: 0.12 }, scale: { estimated: false }, sheets: ['plan'], parapet: 1, note: '',
    floors: [{ name: 'الأرضي', h: 3.2, rooms: [
      { name: 'صالة', kind: 'hall', type: 'room', x: 0, y: 0, w: 6, h: 5 },
      { name: 'مطبخ', kind: 'kitchen', type: 'room', x: 6, y: 0, w: 4, h: 5 },
      { name: 'غرفة نوم', kind: 'bed', type: 'room', x: 0, y: 5, w: 5, h: 4 },
      { name: 'حمام', kind: 'bath', type: 'room', x: 5, y: 5, w: 2.5, h: 4 },
      { name: 'ممر', kind: 'corridor', type: 'room', x: 7.5, y: 5, w: 2.5, h: 4 },
      { name: 'حديقة', kind: 'lawn', type: 'open', x: 0, y: 9, w: 6, h: 9 },
      { name: 'مسبح', kind: 'pool', type: 'open', x: 1.5, y: 13.5, w: 3, h: 3 },
      { name: 'تراس خشبي', kind: 'deck', type: 'open', x: 6, y: 9, w: 4, h: 3 },
      { name: 'مظلة سيارة', kind: 'garage', type: 'open', x: 10, y: 0, w: 4, h: 6 },
    ], openings: [
      { room: 'صالة', side: 'N', type: 'door', w: 1, h: 2.1, sill: 0, at: 3 },
      { room: 'صالة', side: 'S', type: 'opening', w: 1.2, h: 2.1, sill: 0, at: 4.5 },
      { room: 'غرفة نوم', side: 'E', type: 'door', w: 0.9, h: 2.1, sill: 0, at: 1 },
      { room: 'حمام', side: 'E', type: 'door', w: 0.8, h: 2.1, sill: 0, at: 2 },
      { room: 'ممر', side: 'N', type: 'opening', w: 1, h: 2.1, sill: 0, at: 1.2 },
      { room: 'ممر', side: 'S', type: 'door', w: 1, h: 2.1, sill: 0, at: 1.2 },
      { room: 'مطبخ', side: 'S', type: 'door', w: 0.9, h: 2.1, sill: 0, at: 1 },
    ] }],
  };
}
const project = () => importPlan(reading()).project;

test('open spaces: no ceiling light over the lawn, the pool or the deck; wall lights on the house walls; the car shade keeps its ceiling lights', () => {
  const p = project(); const X = getResults(p).electrical(); const F = X.E.floors[0];
  const O = val('elec.outdoor'); assert.equal(REGISTRY['elec.outdoor'].status, 'design-rule');
  const room = (name) => F.rooms.find((r) => r.name === name);
  for (const name of ['حديقة', 'مسبح', 'تراس خشبي']) {
    const r = room(name); assert.ok(r && r.air && r.noCeiling, name);
    assert.equal(F.points.filter((q) => q.roomId === r.id && q.type === 'light').length, 0, `${name}: no ceiling light`);
  }
  const shade = room('مظلة سيارة'); assert.ok(shade.air && !shade.noCeiling); assert.ok(F.points.some((q) => q.roomId === shade.id && q.type === 'light'), 'car shade: ceiling lights');
  // the garden has house walls (the bedroom's and the hall's): its wall lights are on them, at lightZ
  const wl = F.points.filter((q) => q.roomId === room('حديقة').id && q.type === 'wlight'); assert.ok(wl.length >= 1, 'garden wall lights');
  for (const q of wl) { assert.equal(q.mount, 'house', q.id); assert.equal(q.z, O.lightZ, q.id); }
  // each wall light is on a switch (a light with no switch would be drawn with no line and no tag)
  for (const q of F.points.filter((x) => x.type === 'wlight')) assert.ok(F.points.some((s) => s.id === q.sw && s.type === 'switch'), `${q.id}: switch`);
  // the pool has no switch and no socket
  assert.equal(F.points.filter((q) => q.roomId === room('مسبح').id).length, 0, 'nothing in the pool');
});

test('pool: no point within reachM of its edge below zoneH (BS 7671 Section 702, verify); the set says the pool is not in it', () => {
  const p = project(); const R = getResults(p); const F = R.electrical().E.floors[0];
  const K = val('elec.pool.keepOut'); assert.equal(REGISTRY['elec.pool.keepOut'].status, 'referenced'); assert.equal(REGISTRY['elec.pool.keepOut'].verify, true);
  const pool = p.floors[0].rooms.find((r) => r.kind === 'pool');
  const dist = (x, y) => { const P = pool.poly; let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); d = Math.min(d, Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y)); } return d; };
  for (const q of F.points.filter((x) => x.type !== 'light' && x.type !== 'strip' && x.type !== 'board')) {
    const r = F.rooms.find((x) => x.id === q.roomId); if (!r || !r.air) continue;
    if ((q.z ?? 0) < K.zoneH) assert.ok(dist(q.x, q.y) >= K.reachM - 1e-6, `${q.id} at ${dist(q.x, q.y).toFixed(2)} m from the pool`);
  }
  for (const lang of ['ar', 'en']) {
    const { html, sheets } = elecSetHtml(elecSetInput(p, R, lang, { date: '2026-12-17', version: 'test' }), elecSetKit(p));
    const sec = (id) => { const a = html.indexOf(`data-sheet="${id}"`); const b = html.indexOf('<section', a + 1); return html.slice(a, b < 0 ? undefined : b); };
    assert.ok(sec('E-001').includes('data-pool'), lang + ': cover'); assert.ok(sec('E-101').includes('data-pool') && sec('E-201').includes('data-pool'), lang + ': plans');
    assert.ok(sec('E-002').includes('data-outdoor') && sec('E-002').includes('data-practice'), lang + ': legend');
    assert.ok(sheets.some((s) => s.kind === 'routes'));
  }
});

test('outdoor sockets: weatherproof, grouped on radials of their own that count no floor area; one standard circuit each in the demand', () => {
  const p = project(); const X = getResults(p).electrical(); const F = X.E.floors[0];
  const air = new Set(F.rooms.filter((r) => r.air).map((r) => r.id));
  const out = F.points.filter((q) => q.type === 'socket' && air.has(q.roomId)); assert.ok(out.length >= 2, `${out.length} outdoor sockets`);
  const circ = F.circuits.filter((c) => c.outdoor); assert.ok(circ.length >= 1);
  assert.ok(circ.length < out.length, 'grouped, not one socket per circuit');
  for (const c of circ) { assert.equal(c.areaServed, 0); assert.ok(c.points <= val('elec.circuit.maxSockets')); }
  for (const q of out) assert.ok(circ.some((c) => c.id === q.circuit), q.id);
  assert.equal(F.socketDemand.outdoor, circ.length);
});

test('cable practice floor: lighting ≥ 1.5 mm², AC, water heater and cooker ≥ 2.5 mm²; the calculated minimum kept; the schedule shows it with the drop limits', () => {
  const p = project(); const R = getResults(p); const X = R.electrical(); const F = X.E.floors[0];
  const M = val('elec.cable.practiceMin'); assert.equal(REGISTRY['elec.cable.practiceMin'].status, 'design-rule');
  for (const c of F.circuits) {
    assert.ok(c.mm2Calc <= c.mm2, c.id);
    if (c.type === 'lighting') assert.ok(c.mm2 >= M.lightMm2, c.id);
    if (['ac', 'water-heater', 'cooker'].includes(c.type)) assert.ok(c.mm2 >= M.fixedMm2, c.id);
    if (c.mm2 > c.mm2Calc) assert.equal(c.trace.inputs.steps.at(-1).reason.key, 'elb.step.practice', c.id);
  }
  assert.ok(F.circuits.some((c) => c.mm2 > c.mm2Calc), 'the floor raised at least one cable here');
  const { html } = elecSetHtml(elecSetInput(p, R, 'en', { date: '2026-12-17', version: 'test' }), elecSetKit(p));
  for (const c of F.circuits) {
    assert.match(html, new RegExp(`data-circuit="${c.id}"[^>]*>[\\s\\S]*?data-mm2-calc="${c.mm2Calc}"[\\s\\S]*?data-vd-limit="${c.vdLimit}"`), c.id);
    assert.equal(new RegExp(`data-circuit="${c.id}" class="es-over"`).test(html), c.vdPct > c.vdLimit, c.id);
  }
  assert.ok(html.includes('data-ib-note') && html.includes('data-vd-note'));
  // a main breaker the tool does not size is set by the electrician: words, never an empty-looking dash
  const q = structuredClone(R.electrical()); q.E.floors[0].mainIn = null;
  const { html: h2 } = elecSetHtml({ ...elecSetInput(p, R, 'en', { date: '2026-12-17', version: 'test' }), X: q }, elecSetKit(p));
  assert.match(h2, /data-main-in="">set by the electrician from the supply data</);
});

test('routes keep to the house: no circuit runs along a boundary wall or a parapet', () => {
  const p = project(); const F = getResults(p).electrical().E.floors[0];
  const runs = buildWalls(p.floors[0]).filter((r) => r.fence || r.parapet || r.rail); assert.ok(runs.length >= 3, 'the plan has boundary walls');
  const onRun = (a, b, r) => { const d = (q) => { const { x1, y1, x2, y2 } = r; const dx = x2 - x1, dy = y2 - y1; const t = Math.max(0, Math.min(1, ((q[0] - x1) * dx + (q[1] - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(x1 + t * dx - q[0], y1 + t * dy - q[1]); }; return d(a) < 0.05 && d(b) < 0.05; };
  for (const q of F.points.filter((x) => x.route)) for (let k = 1; k < q.route.length; k++) {
    const a = q.route[k - 1], b = q.route[k]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) continue;
    for (const r of runs) assert.ok(!onRun(a, b, r), `${q.id}: route along ${r.key}`);
  }
});

test('packInto: shelves in order, the next bin when one is full, null when they do not fit', () => {
  assert.deepEqual(packInto([{ w: 50, h: 40 }, { w: 50, h: 40 }, { w: 50, h: 40 }], [{ w: 105, h: 45 }, { w: 60, h: 100 }]), [0, 0, 1]);
  assert.equal(packInto([{ w: 50, h: 60 }], [{ w: 105, h: 45 }]), null);
});
