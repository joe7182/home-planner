// The tool must not break its own rules on a plan it generated itself. Simple mode (three questions → generatePlan →
// importPlan) on several plots, floors, bedroom counts and cities; the electrical result of each (getResults, v3) is
// checked for warnings the circuit layout could have avoided.
//
//   elb.w.radial (IET On-Site Guide Appendix H, Table H2.1: a 20 A socket radial serves at most 50 m² of floor) —
//     none at all. The sockets of open-air spaces sit on radials of their own that count no floor area (elec.outdoor,
//     Phase 4 corrections; before, large roof terraces got one socket per 50 m², elec.socketsByArea, now empty).
//   every other circuit warning (cable beyond the table, voltage drop, breaker), no route, board placement — none.
//   Allowed (not a layout choice): main-over-125 / main-cable-table (the maximum demand of the house) and
//     sockets-no-room (a room's free wall is too short for the number of sockets the design rule asks for).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simpleProject, simpleDefaults, simpleErrors, patternOfCity } from '../../src/core/simple/index.js';
import { t } from '../../src/i18n/index.js';
import { getResults } from '../../src/core/results/index.js';
import { val } from '../../src/core/assumptions/registry.js';
import { generateElectrical, socketRadials, SOCKET_TYPES } from '../../src/core/calc/electrical.js';
import { setAssumption } from '../../src/core/model/ops.js';

const PLOTS = [[10, 20], [7.5, 20], [12, 25], [15, 30]];
const CITIES = ['IQ-BSR', 'IQ-BGW', 'IQ-EBL', 'KW-KWI', 'SA-RUH'];
const ALLOWED = new Set(['main-over-125', 'main-cable-table', 'sockets-no-room']);

/** Simple mode's own project, with the number of floors set through the generator default (site.defaults.floors). */
function make(a, floors) {
  const ov = floors === val('site.defaults').floors ? {} : { 'site.defaults': { ...val('site.defaults'), floors } };
  if (simpleErrors(a, ov).length) return null;
  const { project, errors } = simpleProject(a, ov);
  if (!project && errors[0].key === 'simple.e.noFit') return null; // the auto layout refuses: no house fits at the minimum sizes
  assert.ok(project, JSON.stringify(a)); assert.equal(project.floors.length, floors);
  return project;
}

/** Problems of one electrical result: [text]. */
const LATCH = []; // switches flagged 'latch' by the generated plans (see problems)
function problems(E, where) {
  const out = [];
  const maxA = val('elec.socketRadial.maxArea'); const maxN = val('elec.circuit.maxSockets');
  for (const F of E.floors) {
    const room = new Map(F.rooms.map((r) => [r.id, r]));
    const sockets = F.circuits.filter((c) => SOCKET_TYPES.includes(c.type));
    for (const c of sockets) {
      const lim = maxA[c.In];
      if (c.points > maxN) out.push(`${where} ${F.name} ${c.id}: ${c.points} sockets > ${maxN}`);
      if (lim != null && c.areaServed > lim + 1e-9) out.push(`${where} ${F.name} ${c.id}: ${c.areaServed} m² > ${lim} m² (${c.rooms.join(', ')})`);
    }
    // a room is split over circuits only when it alone is over a limit
    const ids = sockets.filter((c) => c.type === 'sockets').flatMap((c) => c.roomIds);
    for (const id of new Set(ids)) {
      const n = ids.filter((x) => x === id).length; const r = room.get(id);
      if (n > 1 && r.sockets <= maxN && r.area <= (maxA[20] ?? Infinity)) out.push(`${where} ${F.name}: ${r.name} split over ${n} circuits`);
    }
  }
  for (const w of E.warnings) {
    if (ALLOWED.has(w.code)) continue;
    // Phase 7: a switch with no room on the latch side of any door is flagged, not hidden; the one case in these plans is
    // the 1.3 × 1.4 m washbasin room of the two-floor 10 × 20 plans (door and window take its walls). Counted below.
    if (w.code === 'point-rule' && w.params && w.params.rule === 'switch' && w.params.rules.join() === 'latch') { LATCH.push(`${where} ${w.params.point}`); continue; }
    out.push(`${where}: ${w.code} ${w.key || ''} ${JSON.stringify(w.params || {})}`);
  }
  return out;
}

test('generated plans (simple mode): socket radials within the 50 m² limit, no other avoidable electrical warning', () => {
  const bad = []; let plans = 0, terraces = 0;
  const cases = [[simpleDefaults(), val('site.defaults').floors]];
  for (const [W, D] of PLOTS) for (const city of CITIES) for (const floors of [1, 2]) for (const bedrooms of [2, 3, 4, 5]) cases.push([{ W, D, city, bedrooms }, floors]);
  for (const [a, floors] of cases) {
    const p = make(a, floors); if (!p) continue; plans++;
    const E = getResults(p).electrical().E; const where = `${a.W}×${a.D} ${a.city} ${floors}F ${a.bedrooms}bd`;
    bad.push(...problems(E, where));
    // Phase 4 corrections: the sockets of open-air spaces on radials of their own, which count no floor area (elec.outdoor)
    for (const F of E.floors) for (const c of F.circuits.filter((x) => x.outdoor)) { terraces++; assert.equal(c.areaServed, 0, `${where} ${c.id}`); assert.ok(c.roomIds.every((id) => F.rooms.find((r) => r.id === id).air), `${where} ${c.id}`); }
  }
  // 7.5 m is too narrow for the Gulf setbacks (simpleErrors); a Gulf 10 × 20 plot leaves 7 × 12 m, which takes no house at
  // the Gulf minimum sizes (the auto layout refuses it, Phase 6b): 161 cases − 16 − 16
  assert.equal(plans, 129, `plans generated: ${plans}`);
  assert.deepEqual(bad, []);
  assert.ok(LATCH.length <= 6 && LATCH.every((x) => x.startsWith('10×20') && x.endsWith('/r13/switch1')), LATCH.join('; '));
  assert.ok(terraces > 15, `outdoor socket radials met (${terraces})`);
});

test('the reviewer\'s plan: 10×20 m, Basra, 3 bedrooms — no socket radial over 50 m², rooms whole, same circuits every run', () => {
  const p = make({ W: 10, D: 20, city: 'IQ-BSR', bedrooms: 3 }, 2);
  const E = getResults(p).electrical().E;
  assert.deepEqual(E.warnings.filter((w) => w.key === 'elb.w.radial'), []);
  for (const F of E.floors) {
    const c = F.circuits.filter((x) => x.type === 'sockets');
    for (const x of c) assert.ok(x.areaServed <= 50 && x.points <= 8, `${F.name} ${x.id}`);
    const ids = c.flatMap((x) => x.roomIds); assert.equal(new Set(ids).size, ids.length, 'each room on one circuit');
  }
  // before the fix (B's grouping, 8 sockets in order of distance): ground S2 57.2 m², S3 88.77 m², first S1 58.6 m²
  const sock = (X) => X.floors.map((F) => F.circuits.filter((x) => x.type === 'sockets').map((x) => [x.id, x.points, x.areaServed]));
  // Phase 6b item 2: the plan is the auto layout's (calc/fit.js: rows as deep as they need, rooms not under their minimum)
  // Phase 7: the points stand where the placement rules put them (calc/points.js), so the distances from the board that
  // order the rooms changed; the same 18 sockets, every radial still within 8 sockets and 50 m², rooms still whole
  // Phase 7b: sitting rooms take sockets by the gap convention (elec.socketGap), 23 + 18 sockets now (were 18 + 16);
  // still every radial within 8 sockets and 50 m², rooms whole
  // pre-release fixes: the laundry's washer socket on a circuit of its own (elec.washerCircuit), so the ground floor's
  // radials regroup (the laundry's other socket now rides with the hall)
  // Phase 4 corrections: the first floor's terrace socket on an outdoor radial of its own (S5, no floor area counted)
  assert.deepEqual(sock(E), [[['S2', 8, 35.67], ['S3', 8, 25.49], ['S4', 6, 34.8]], [['S2', 8, 48], ['S3', 6, 20.16], ['S4', 3, 25], ['S5', 1, 0]]]);
  const again = getResults(make({ W: 10, D: 20, city: 'IQ-BSR', bedrooms: 3 }, 2)).electrical().E;
  assert.deepEqual(sock(again), sock(E));
  // mode B is unchanged: B's grouping, rooms cut anywhere
  const B = generateElectrical(p, {}, { mode: 'B' });
  assert.deepEqual(B.floors[0].circuits.filter((x) => x.type === 'sockets').map((x) => x.points), [8, 8, 2]);
});

test('large terrace (v3, Phase 4 corrections): wall lights, no ceiling; its socket on an outdoor radial that counts no floor area, one standard circuit in the demand; mode B unchanged', () => {
  const p = make({ W: 15, D: 30, city: 'IQ-BSR', bedrooms: 3 }, 2);
  const E = generateElectrical(p); const B = generateElectrical(p, {}, { mode: 'B' });
  const F = E.floors[1]; const t = F.rooms.find((r) => r.kind === 'terrace' && r.area > 50); assert.ok(t, 'a roof terrace over 50 m²');
  assert.ok(t.air && t.noCeiling); assert.equal(t.lightRule.by, 'outdoor');
  assert.equal(F.points.filter((q) => q.roomId === t.id && q.type === 'light').length, 0, 'no ceiling light where there is no ceiling');
  const wl = F.points.filter((q) => q.roomId === t.id && q.type === 'wlight'); assert.equal(wl.length, t.nFit); assert.ok(wl.length >= 1);
  assert.equal(t.sockets, val('elec.sockets').terrace); assert.equal(t.socketsByArea, undefined);
  const on = F.circuits.filter((c) => c.roomIds.includes(t.id) && c.type === 'sockets'); assert.equal(on.length, 1); assert.ok(on[0].outdoor); assert.equal(on[0].areaServed, 0);
  assert.ok(!E.warnings.some((w) => w.key === 'elb.w.radial'));
  assert.equal(F.socketDemand.outdoor, 1);
  // mode B never reads these rows
  assert.equal(B.floors[1].rooms.find((r) => r.id === t.id).socketsByArea, undefined); assert.ok(!B.floors[1].circuits.some((c) => c.outdoor));
  assert.ok(!B.floors[1].points.some((q) => q.type === 'wlight'));
});

test('socketRadials: fewest circuits, rooms whole, a large room split by its sockets, an unsplittable room alone', () => {
  const pt = (roomId, len) => ({ roomId, len });
  const area = (o) => new Map(Object.entries(o));
  // three rooms of 30 m²: two per circuit is 60 m² > 50, so three circuits (B would have put all 6 sockets on one)
  let r = socketRadials([pt('a', 1), pt('a', 2), pt('b', 3), pt('b', 4), pt('c', 5), pt('c', 6)], 8, 50, area({ a: 30, b: 30, c: 30 }));
  assert.deepEqual(r.map((x) => x.pts.map((p) => p.roomId).join('')), ['aa', 'bb', 'cc']);
  // fewest: 20 + 30 fit together, then 25 + 25 — two circuits, not three
  r = socketRadials([pt('a', 1), pt('b', 2), pt('c', 3), pt('d', 4)], 8, 50, area({ a: 20, b: 25, c: 30, d: 25 }));
  assert.equal(r.length, 2); for (const x of r) assert.ok([...x.area.values()].reduce((s, v) => s + v, 0) <= 50);
  // socket limit: 5 + 5 sockets > 8 → two circuits even though the area fits
  r = socketRadials([...Array(5)].map((_, i) => pt('a', i)).concat([...Array(5)].map((_, i) => pt('b', 10 + i))), 8, 50, area({ a: 10, b: 10 }));
  assert.equal(r.length, 2);
  // an 84 m² room with 4 sockets: two circuits of 2 sockets, each serving 42 m²
  r = socketRadials([pt('h', 1), pt('h', 2), pt('h', 3), pt('h', 4)], 8, 50, area({ h: 84 }));
  assert.deepEqual(r.map((x) => [x.pts.length, x.area.get('h')]), [[2, 42], [2, 42]]);
  // a 102 m² room with one socket cannot be split: its own circuit, other rooms elsewhere
  r = socketRadials([pt('a', 1), pt('t', 2), pt('b', 3)], 8, 50, area({ a: 10, t: 102, b: 10 }));
  assert.deepEqual(r.map((x) => x.pts.map((p) => p.roomId).join('')), ['ab', 't']);
  // no area limit in the registry: sockets only
  r = socketRadials([pt('a', 1), pt('b', 2)], 8, undefined, area({ a: 500, b: 500 }));
  assert.equal(r.length, 1);
  // no socket limit (maxN = Infinity; the kitchen used it before Phase 7b): one circuit
  assert.equal(socketRadials([...Array(12)].map((_, i) => pt('k', i)), Infinity, 50, area({ k: 20 })).length, 1);
  assert.deepEqual(socketRadials([], 8, 50, new Map()), []);
});

test('every plot × floors × bedrooms (every city for 10 × 20, 3 bedrooms): the auto layout keeps its own rules and the plan checks find nothing (Phase 6b item 2)', async () => {
  // plots 10×20, 7.5×20, 12×25, 15×30; every city; 1 and 2 floors; 2–5 bedrooms. A plan is either refused with a reason
  // (the land is too small: simpleErrors, or simple.e.noFit from the auto layout) or it passes every plan check: no
  // 'warn', no 'bad' ('note' is allowed: a room that can only have one outside wall). Its electrical layout keeps its
  // own rules. The layout depends only on the city's pattern, so calc/fit.js gives the same plan for every city of a
  // pattern (kept in its cache); each city still gets its own results. Every city for the 10 × 20, 3-bedroom plans; the
  // five sample cities (both patterns) for the rest of the grid (the plan checks do not depend on the city).
  const { CITIES: ALL } = await import('../../src/core/data/cities.js');
  const bad = []; let plans = 0; const refused = new Set();
  for (const [W, D] of PLOTS) for (const floors of [1, 2]) for (const bedrooms of [2, 3, 4, 5]) for (const city of (W === 10 && bedrooms === 3 ? Object.keys(ALL) : CITIES)) {
    const where = `${W}×${D} ${city} ${floors}F ${bedrooms}b`;
    const ov = floors === val('site.defaults').floors ? {} : { 'site.defaults': { ...val('site.defaults'), floors } };
    const a = { W, D, city, bedrooms };
    if (simpleErrors(a, ov).length) { refused.add(`${W}×${D} ${patternOfCity(city)} pre`); continue; }
    const r = simpleProject(a, ov);
    if (!r.project) { assert.equal(r.errors[0].key, 'simple.e.noFit', where); assert.ok(t(r.errors[0], 'en').includes('m after setbacks')); refused.add(`${W}×${D} ${patternOfCity(city)} ${floors}F ${bedrooms}b`); continue; }
    plans++; assert.equal(r.project.floors.length, floors, where);
    const R = getResults(r.project);
    bad.push(...problems(R.electrical().E, where));
    for (const x of R.checks().rows) if (x.status === 'warn' || x.status === 'bad') bad.push(`${where} check ${x.status}: ${x.key} ${x.floor}/${x.room}`);
    // every change from the answers is said: fewer bedrooms than asked → the first note says so
    const beds = r.project.floors.flatMap((F) => F.rooms).filter((q) => q.kind === 'bed' && q.partOf == null).length;
    if (beds < bedrooms) assert.ok(r.warnings.some((w) => w.key === 'gen.fit.bedrooms' && w.params.built === beds), `${where}: ${beds} bedrooms, not said`);
  }
  assert.deepEqual(bad.slice(0, 20), []);
  // only the Gulf 10×20 plot (7 × 12 m left after setbacks) and the plots simple mode already refuses are refused
  assert.deepEqual([...refused].filter((x) => !x.endsWith(' pre')).sort(), ['10×20 gulf 1F 2b', '10×20 gulf 1F 3b', '10×20 gulf 1F 4b', '10×20 gulf 1F 5b', '10×20 gulf 2F 2b', '10×20 gulf 2F 3b', '10×20 gulf 2F 4b', '10×20 gulf 2F 5b']);
  assert.ok(plans > 150, `plans: ${plans}`);
});

test('the washing machine: the laundry\'s washer socket alone on a radial of its own (elec.washerCircuit), demand unchanged; \'shared\' puts it back', () => {
  const p = make({ W: 10, D: 20, city: 'IQ-BSR', bedrooms: 3 }, 2);
  const E = getResults(p).electrical().E; const F = E.floors[0];
  const w = F.circuits.filter((c) => c.type === 'washer');
  assert.deepEqual(w.map((c) => [c.id, c.points, c.In, c.rooms.join('+')]), [['S5', 1, 20, 'مغاسل']]);
  const pt = F.points.filter((q) => q.label === 'washer'); assert.equal(pt.length, 1); assert.equal(pt[0].circuit, 'S5'); assert.equal(pt[0].rule, 'washer');
  // the other sockets of the laundry stay on the general radials
  assert.ok(F.circuits.some((c) => c.type === 'sockets' && c.rooms.includes('مغاسل')));
  // 'shared': as before (Phase 7b): no washer circuit, the washer socket on a general radial
  const S = getResults(setAssumption(p, 'elec.washerCircuit', 'shared')).electrical().E;
  assert.deepEqual(S.floors.flatMap((G) => G.circuits.filter((c) => c.type === 'washer')), []);
  const sw = S.floors[0].points.find((q) => q.label === 'washer'); assert.ok(sw && /^S\d$/.test(sw.circuit));
  assert.equal(S.floors[0].circuits.find((c) => c.id === sw.circuit).type, 'sockets');
  // demand: the washer's floor is already in the floor the socket circuits serve (Table A2 standard arrangement)
  assert.deepEqual(E.floors.map((G) => G.mainIn), S.floors.map((G) => G.mainIn));
  // every generated plan with a laundry: one washer socket per laundry, each on its own circuit
  for (const [W, D] of PLOTS) for (const city of ['IQ-BGW', 'KW-KWI']) {
    const q = make({ W, D, city, bedrooms: 3 }, 2); if (!q) continue;
    for (const G of getResults(q).electrical().E.floors) {
      const ws = G.points.filter((x) => x.label === 'washer');
      assert.equal(new Set(ws.map((x) => x.roomId)).size, ws.length, `${W}x${D} ${city} ${G.name}: one washer socket per laundry`);
      for (const x of ws) { const c = G.circuits.find((k) => k.id === x.circuit); assert.equal(c.type, 'washer'); assert.equal(c.points, 1); }
    }
  }
  assert.equal(t({ key: 'elb.type.washer' }, 'en'), 'Washing machine (own circuit)');
  const row = val('elec.washerCircuit'); assert.equal(row, 'own');
});
