// Rooms that overlap a little (a plan read from a photo often does, by 5–15 cm) share one wall (walls.js,
// wall.overlapSnap): before, each room's edge gave an outside wall of its own, a few centimetres apart, and the 3D walk
// met a wall across the stair opening. The plan here is the shipped made-up 10 × 20 example with its stair room drawn
// 0.1 m into the living room on both floors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { importPlan } from '../../src/core/model/import.js';
import { getResults } from '../../src/core/results/index.js';
import { buildWalls } from '../../src/core/geometry/walls.js';
import { placeOpenings } from '../../src/core/geometry/openings.js';
import { clearRooms } from '../../src/core/geometry/clear.js';
import { area } from '../../src/core/geometry/polygon.js';
import { sceneModel } from '../../src/core/scene/model3d.js';
import { walkWorld } from '../../src/core/scene/walk.js';
import { val } from '../../src/core/assumptions/registry.js';
import { findRoute, frontDoor, houseBox } from '../walk-route.js';

const SAMPLE = fs.readFileSync(new URL('../../src/ui/examples/sample-10x20.json', import.meta.url), 'utf8');
const base = () => importPlan(SAMPLE).project;
/** The example with every stair room's east edge (x = 2.5, toward the living room) moved to 2.5 + d. */
function overlapped(d) {
  const p = base();
  for (const fl of p.floors) for (const r of fl.rooms) if (r.type === 'stairs') r.poly = r.poly.map(([x, y]) => [Math.abs(x - 2.5) < 1e-9 ? 2.5 + d : x, y]);
  return p;
}
const onLine = (runs, x, y0, y1) => runs.filter((r) => r.dir === 'v' && r.x1 > x - 0.2 && r.x1 < x + 0.2 && Math.min(r.y2, y1) - Math.max(r.y1, y0) > 0.05);

test('overlap walls: the snap distance is a registry design value, about one inside wall', () => {
  const s = val('wall.overlapSnap'); assert.ok(s >= 0.1 && s <= 0.2, String(s));
});

test('overlap walls: a stair room 0.1 m into the living room gives one shared wall, on the living room line, and its opening stays on it', () => {
  const p = overlapped(0.1);
  for (const fl of p.floors) {
    const st = fl.rooms.find((r) => r.type === 'stairs'), lv = fl.rooms.find((r) => r.type === 'room' && Math.abs(r.poly[0][0] - 2.5) < 1e-9 && r.poly.some(([, y]) => y === 4.5));
    const runs = buildWalls(fl); const between = onLine(runs, 2.55, 4.6, 9.9);
    assert.equal(between.length, 1, fl.name + ': ' + between.map((r) => r.key + ' ' + r.rooms).join(' ; '));
    const w = between[0]; assert.equal(w.x1, 2.5, 'on the larger room\'s line'); assert.ok(!w.ext, 'an inside wall');
    assert.deepEqual([...w.rooms].sort(), [lv.id, st.id].sort()); assert.ok(w.snap && w.snap.g === st.id && Math.abs(w.snap.d - 0.1) < 1e-9);
    // without the snap (B's rule) there were two outside walls 0.1 m apart
    const old = onLine(buildWalls(fl, { snap: 0 }), 2.55, 4.6, 9.9); assert.equal(old.length, 2); assert.ok(old.every((r) => r.ext));
    // the stair opening is placed on the shared wall, none rejected that was placed before
    const { placed, rejected } = placeOpenings(fl, 3, runs); const op = fl.openings.find((o) => o.room === st.id && o.type === 'opening');
    assert.equal(placed.find((q) => q.op === op).run, w); assert.deepEqual(rejected, []); assert.equal(placed.length, fl.openings.length);
  }
});

test('overlap walls: the clear size of the smaller room stops at the shared wall', () => {
  const T = { ext: 0.24, int: 0.12 };
  const a = clearRooms(base().floors[0], T), b = clearRooms(overlapped(0.1).floors[0], T);
  const st = base().floors[0].rooms.find((r) => r.type === 'stairs').id;
  // the stair room is 0.1 m wider as drawn, but its clear floor ends at the same wall face as before
  assert.ok(Math.abs(area(a.rooms.get(st).poly) - area(b.rooms.get(st).poly)) < 1e-6, `${area(a.rooms.get(st).poly)} vs ${area(b.rooms.get(st).poly)}`);
});

test('overlap walls: the 3D walk goes from the front door up the stair of the overlapped plan; a plan without overlaps is unchanged', () => {
  for (const d of [0.05, 0.1, 0.15]) {
    const p = overlapped(d); const s = getResults(p).settings; const m = sceneModel(p, { slab: s.slabT, tExt: s.q.tExt, tInt: s.q.tInt }); const w = walkWorld(m);
    const r = findRoute(w, frontDoor(p, w), (q) => Math.abs(q.feet - m.floors[1].z0) < 0.05, { box: houseBox(p) });
    assert.ok(r, `overlap ${d} m: a route up the stairs`);
  }
  for (const fl of base().floors) assert.deepEqual(buildWalls(fl), buildWalls(fl, { snap: 0 }), 'no overlap: the same walls with or without the rule');
});

test('overlap walls: more than the snap distance is left as drawn (two walls), for the editor to show as an overlap', () => {
  const fl = overlapped(0.3).floors[0];
  assert.equal(onLine(buildWalls(fl), 2.6, 4.6, 9.9).length, 2);
});
