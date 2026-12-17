import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectPoly, area, centroid, convexPieces, subtractConvex, inPoly } from '../../src/core/geometry/polygon.js';
import { buildWalls, azimuthOf } from '../../src/core/geometry/walls.js';
import { uncoveredPolys, roofArea } from '../../src/core/geometry/roof.js';
import { curvedStairGeom } from '../../src/core/geometry/stairs.js';
import { placeOpenings } from '../../src/core/geometry/openings.js';
import { near } from '../helpers.js';

const room = (id, type, x, y, w, h, extra = {}) => ({ id, name: id, type, poly: rectPoly(x, y, w, h), ...extra });
const sum = (runs, p) => runs.filter(p).reduce((s, r) => s + r.len, 0);

test('polygon basics: area, centroid, L-shape split, subtraction', () => {
  assert.equal(area(rectPoly(0, 0, 4, 3)), 12);
  assert.deepEqual(centroid(rectPoly(0, 0, 4, 2)), [2, 1]);
  const L = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]];
  assert.equal(area(L), 12);
  assert.ok(near(convexPieces(L).reduce((s, P) => s + area(P), 0), 12));
  const left = subtractConvex(rectPoly(0, 0, 4, 4), rectPoly(1, 1, 2, 2));
  assert.ok(near(left.reduce((s, P) => s + area(P), 0), 12));
  assert.ok(inPoly(L, 1, 3) && !inPoly(L, 3, 3));
});

test('walls: two rooms side by side give 1 interior wall and 14 m of exterior wall', () => {
  const runs = buildWalls({ rooms: [room('a', 'room', 0, 0, 4, 3), room('b', 'room', 4, 0, 3, 3)] });
  assert.equal(sum(runs, (r) => !r.ext), 3);
  assert.equal(sum(runs, (r) => r.ext), 2 * (7 + 3) - 0); // perimeter of the 7 × 3 block = 20
  assert.equal(runs.filter((r) => !r.ext).length, 1);
});

test('walls: a part (partOf) has no wall to its parent; light well walls are exterior shaft walls', () => {
  const runs = buildWalls({ rooms: [room('a', 'room', 0, 0, 4, 3), room('a2', 'room', 4, 0, 2, 2, { partOf: 'a' }), room('s', 'shaft', 4, 2, 2, 1)] });
  assert.equal(runs.filter((r) => !r.ext).length, 0);
  const shaftRuns = runs.filter((r) => r.shaft);
  assert.equal(sum(shaftRuns, () => true), 2 + 1); // well top (2 m, against the part) + well left (1 m, against the room)
  assert.ok(shaftRuns.every((r) => r.rooms[0] === 'a' && r.rooms[1] === 's'));
});

test('walls: open space (A) gets a fence to the outside and toward a light well; open|open has no wall', () => {
  const runs = buildWalls({ rooms: [room('g', 'open', 0, 0, 3, 3), room('h', 'open', 3, 0, 3, 3), room('s', 'shaft', 0, 3, 3, 1)] });
  assert.ok(!runs.some((r) => r.rooms.includes('g') && r.rooms.includes('h')));
  const toWell = runs.find((r) => r.key === 'h:0,3-3,3');
  assert.ok(toWell.fence && toWell.ext && toWell.rooms[0] === 'g' && toWell.rooms[1] === null);
});

test('walls: outward normal of an exterior wall points away from its room; azimuth follows A/B', () => {
  const runs = buildWalls({ rooms: [room('a', 'room', 0, 0, 4, 3)] });
  const south = runs.find((r) => r.key === 'h:0,3-4,3');
  assert.deepEqual(south.nrm, [0, 1]);
  assert.equal(azimuthOf(0, 1, 0), 180);
  assert.equal(azimuthOf(1, 0, 0), 90);
  assert.equal(azimuthOf(0, -1, 90), 270); // plan-up faces west when north points to the plan's right
});

test('roof: upper floor covers part of the lower floor; light wells and open spaces are not roof', () => {
  const lower = { rooms: [room('a', 'room', 0, 0, 6, 4), room('s', 'shaft', 6, 0, 1, 4), room('g', 'open', 0, 4, 7, 3)] };
  const upper = { rooms: [room('b', 'room', 0, 0, 4, 4)] };
  assert.equal(roofArea(lower, upper), 8);
  assert.equal(roofArea(lower, null), 24);
  assert.ok(uncoveredPolys(lower, upper).every((p) => p.room === 'a'));
});

test('curved stair: half disc + the two corners fill the rectangle exactly', () => {
  const q = { x: 1.2, y: 6.9, w: 1.9, h: 3.8 }; const G = curvedStairGeom(q, 'E');
  const half = area(G.poly), left = G.leftovers.reduce((s, P) => s + area(P), 0);
  assert.ok(near(half + left, q.w * q.h, 0.01));
  // 16-segment polygon of a half disc of radius 1.9: (16/2)·r²·sin(π/16) = 5.6337 m² (true half disc 5.6706)
  assert.ok(near(half, 8 * 1.9 * 1.9 * Math.sin(Math.PI / 16), 0.01));
  assert.equal(G.stair.radius, 1.9);
});

test('openings: fit rule of A and B (w ≤ wall − 0.2 m, sill + h ≤ wall height, 0.1 m kept at the ends)', () => {
  const fl = { rooms: [room('a', 'room', 0, 0, 1.0, 3)], openings: [
    { id: 'o1', room: 'a', edge: 0, at: 0.5, type: 'window', w: 0.8, h: 1.2, sill: 0.9 }, // exactly 1.0 − 0.2: fits
    { id: 'o2', room: 'a', edge: 1, at: 0.1, type: 'door', w: 0.9, h: 2.1, sill: 0 }, // clamped to 0.55 from the end
    { id: 'o3', room: 'a', edge: 2, at: 0.5, type: 'window', w: 0.9, h: 1.2, sill: 0.9 }, // too wide
    { id: 'o4', room: 'a', edge: 3, at: 1.5, type: 'window', w: 1.0, h: 2.2, sill: 0.9 }] }; // too tall for 3 m
  const { placed, rejected } = placeOpenings(fl, 3);
  assert.deepEqual(placed.map((p) => p.op.id), ['o1', 'o2']);
  assert.ok(near(placed[1].pos, 0.55));
  assert.deepEqual(rejected.map((r) => r.reason), ['too-wide', 'too-tall']);
});

test('DISAGREEMENT name guess: baths are recognised before bedroom and majlis words (A read «حمام ضيوف» as majlis)', async () => {
  const { guessKindFromName: g } = await import('../../src/core/model/kinds.js');
  assert.equal(g('حمام ضيوف'), 'bath'); assert.equal(g('حمام غرفة النوم الرئيسية'), 'bath'); assert.equal(g('غرفة نوم 1'), 'bed');
  assert.equal(g('مجلس الضيوف'), 'majlis'); assert.equal(g('غرفة ملابس'), 'service');
});
