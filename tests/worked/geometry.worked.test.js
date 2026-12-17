// Worked examples: docs/worked-examples/geometry.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWalls } from '../../src/core/geometry/walls.js';
import { roofArea } from '../../src/core/geometry/roof.js';
import { placeOpenings } from '../../src/core/geometry/openings.js';
import { rectPoly } from '../../src/core/geometry/polygon.js';
import { importPlan } from '../../src/core/model/import.js';

const room = (id, x, y, w, h, type = 'room') => ({ id, name: id, type, kind: 'living', poly: rectPoly(x, y, w, h) });
const G = () => ({ name: 'G', rooms: [room('a', 0, 0, 4, 3), room('b', 4, 0, 4, 3)], openings: [] });
const sum = (rs) => rs.reduce((s, r) => s + r.len, 0);

test('G1 two rooms: 1 interior run of 3 m, 6 exterior runs totalling 22 m, roof 24 m²', () => {
  const runs = buildWalls(G()); const int = runs.filter((r) => !r.ext), ext = runs.filter((r) => r.ext);
  assert.equal(int.length, 1); assert.equal(sum(int), 3); assert.equal(ext.length, 6); assert.equal(sum(ext), 22);
  assert.equal(roofArea(G(), null), 24);
});

test('G2 partial upper floor: ground roof 12 m², first-floor roof 12 m²', () => {
  const F1 = { name: '1', rooms: [room('c', 0, 0, 4, 3)], openings: [] };
  assert.equal(roofArea(G(), F1), 12); assert.equal(roofArea(F1, null), 12);
});

test('G3 opening fit: 3.9 m too wide, 0.9 + 2.9 too tall, centre 0.5 clamped to 0.7', () => {
  const fl = G(); // edge 0 of room a = north wall, 4 m
  fl.openings = [
    { id: 'w1', room: 'a', edge: 0, at: 2, type: 'window', w: 3.9, h: 1.2, sill: 1 },
    { id: 'w2', room: 'a', edge: 0, at: 2, type: 'window', w: 1.2, h: 2.9, sill: 0.9 },
    { id: 'w3', room: 'a', edge: 0, at: 0.5, type: 'window', w: 1.2, h: 1.2, sill: 1 }];
  const { placed, rejected } = placeOpenings(fl, 3);
  assert.deepEqual(rejected.map((r) => [r.op.id, r.reason]), [['w1', 'too-wide'], ['w2', 'too-tall']]);
  assert.equal(placed.length, 1); assert.ok(Math.abs(placed[0].pos - 0.7) < 1e-9);
});

test('I1 A window side W at 0.9 on a 3.75 m deep kitchen → edge 3 at 2.85', () => {
  const a = { version: 3, north: 0, wallH: 3, floors: [{ name: 'G', rooms: [{ name: 'مطبخ', type: 'room', use: 'kitchen', x: 3.75, y: 0, w: 3.75, h: 3.75 }],
    openings: [{ room: 'مطبخ', side: 'W', type: 'window', w: 1.2, h: 1.2, sill: 1, at: 0.9 }] }] };
  const { project } = importPlan(a); const o = project.floors[0].openings[0];
  assert.equal(o.edge, 3); assert.ok(Math.abs(o.at - 2.85) < 1e-9);
});

test('I2 A group: second rectangle becomes partOf the first, no wall between them', () => {
  const a = { version: 3, north: 0, wallH: 3, floors: [{ name: 'G', rooms: [
    { name: 'صالة', type: 'room', use: 'living', x: 0, y: 0, w: 4, h: 4, group: 1 }, { name: 'صالة', type: 'room', use: 'living', x: 4, y: 0, w: 2, h: 2, group: 1 }], openings: [] }] };
  const { project } = importPlan(a); const [r1, r2] = project.floors[0].rooms;
  assert.equal(r2.partOf, r1.id); assert.equal(r1.partOf, undefined);
  assert.equal(buildWalls(project.floors[0]).filter((r) => !r.ext).length, 0);
});
