// Editor helpers (src/core/geometry/hit.js): hit-testing, snapping, overlap, view fitting, stair lines. Pure, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../../src/core/geometry/hit.js';
import { rectPoly } from '../../src/core/geometry/polygon.js';
import { near } from '../helpers.js';

const room = (id, x, y, w, h, extra = {}) => ({ id, name: id, type: 'room', kind: 'bed', poly: rectPoly(x, y, w, h), ...extra });
const L = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]];

test('snap: grid steps 0.5 / 0.25 / 0.1 / 0.05 and off (0.01 m)', () => {
  assert.equal(H.snapValue(1.26, 0.5), 1.5); assert.equal(H.snapValue(1.26, 0.25), 1.25); assert.equal(H.snapValue(1.26, 0.1), 1.3);
  assert.equal(H.snapValue(1.26, 0.05), 1.25); assert.equal(H.snapValue(1.2649, 0), 1.26); assert.ok(Object.is(H.snapValue(-0.04, 0.1), 0), "0, never -0");
  assert.deepEqual(H.snapPoint([0.33, 2.71], 0.1), [0.3, 2.7]);
});

test('projection on a segment and the nearest edge of a polygon', () => {
  const q = H.projectOnSegment([0, 0], [4, 0], [1, 2]); assert.deepEqual([q.t, q.L, q.d, q.x, q.y], [1, 4, 2, 1, 0]);
  assert.equal(H.projectOnSegment([0, 0], [4, 0], [9, 0]).t, 4); // clamped
  assert.equal(H.projectOnSegment([1, 1], [1, 1], [4, 5]).d, 5); // degenerate
  const e = H.nearestEdge(rectPoly(0, 0, 4, 3), [3.9, 1]); assert.equal(e.edge, 1); assert.ok(near(e.at, 1)); assert.ok(near(e.d, 0.1));
  const s = H.nearestEdge(rectPoly(0, 0, 4, 3), [1, 3.05]); assert.equal(s.edge, 2); assert.ok(near(s.at, 3)); // edge 2 runs x 4 → 0
});

test('room under a point: the smallest containing room wins; none outside', () => {
  const F = { rooms: [room('big', 0, 0, 10, 10), room('small', 2, 2, 2, 2)] };
  assert.equal(H.roomAt(F, [3, 3]), 'small'); assert.equal(H.roomAt(F, [8, 8]), 'big'); assert.equal(H.roomAt(F, [11, 1]), null);
  assert.equal(H.roomAt({ rooms: [{ id: 'L', poly: L }] }, [3, 3]), null);
});

test('edge for an opening: the room clicked inside wins at a shared wall; tolerance respected', () => {
  const F = { rooms: [room('a', 0, 0, 4, 3), room('b', 4, 0, 3, 3)] };
  const inA = H.edgeAt(F, [3.9, 1], 0.3); assert.equal(inA.room, 'a'); assert.equal(inA.edge, 1); assert.ok(near(inA.at, 1));
  const inB = H.edgeAt(F, [4.1, 1], 0.3); assert.equal(inB.room, 'b'); assert.equal(inB.edge, 3); assert.ok(near(inB.at, 2)); // b's edge 3 runs y 3 → 0
  assert.equal(H.edgeAt(F, [2, 1.5], 0.3), null);
  const out = H.edgeAt(F, [2, -0.2], 0.3); assert.equal(out.room, 'a'); assert.equal(out.edge, 0);
});

test('corner and mid-edge handles', () => {
  const P = rectPoly(0, 0, 4, 3);
  assert.equal(H.vertexAt(P, [4.05, 2.95], 0.1), 2); assert.equal(H.vertexAt(P, [2, 2], 0.1), -1);
  assert.equal(H.midEdgeAt(P, [2, 0.05], 0.1), 0); assert.equal(H.midEdgeAt(P, [0, 1.5], 0.1), 3); assert.equal(H.midEdgeAt(P, [1, 1], 0.1), -1);
  assert.deepEqual(H.edgeMid(P, 1), [4, 1.5]);
});

test('inward normals and opening segments (both corner orders)', () => {
  const P = rectPoly(0, 0, 4, 3); assert.deepEqual(H.inwardNormal(P, 0).map((v) => v + 0), [0, 1]); assert.deepEqual(H.inwardNormal(P, 1).map((v) => v + 0), [-1, 0]);
  const Q = [...P].reverse(); assert.deepEqual(H.inwardNormal(Q, 0).map((v) => v + 0), [0, -1]); // reversed: edge 0 is (0,3)→(4,3), inside is up
  const s = H.openingSegment({ poly: P }, { edge: 0, at: 1, w: 0.8 });
  assert.deepEqual(s.c, [1, 0]); assert.ok(near(s.a[0], 0.6) && near(s.b[0], 1.4)); assert.deepEqual(s.u, [1, 0]); assert.equal(s.L, 4);
  assert.equal(H.openingSegment({ poly: P }, { edge: 7, at: 1, w: 1 }), null);
  const F = { rooms: [{ id: 'a', poly: P }], openings: [{ id: 'o1', room: 'a', edge: 0, at: 1, w: 0.8 }, { id: 'o2', room: 'a', edge: 1, at: 1.5, w: 1 }] };
  assert.equal(H.openingAt(F, [1.2, 0.05], 0.1), 'o1'); assert.equal(H.openingAt(F, [3.95, 1.6], 0.1), 'o2'); assert.equal(H.openingAt(F, [3, 0], 0.1), null);
  assert.ok(near(H.atOnEdge({ poly: P }, 2, [1, 3.4]), 3));
});

test('overlap: area of intersection, neighbours sharing a wall do not overlap, L-shapes handled', () => {
  assert.equal(H.overlapArea(rectPoly(0, 0, 4, 3), rectPoly(4, 0, 3, 3)), 0);
  assert.ok(near(H.overlapArea(rectPoly(0, 0, 4, 3), rectPoly(3, 1, 3, 3)), 2));
  assert.ok(near(H.overlapArea(L, rectPoly(1, 1, 2, 2)), 3)); // the L's notch (2…4, 2…4) is outside
  assert.ok(near(H.overlapArea(rectPoly(0, 0, 2, 2), rectPoly(0.5, 0.5, 1, 1)), 1)); // contained
  const F = { rooms: [room('a', 0, 0, 4, 3), room('b', 4, 0, 3, 3), room('c', 6.5, 2.5, 2, 2), room('d', 20, 0, 1, 1)] };
  assert.deepEqual([...H.overlappingRooms(F)].sort(), ['b', 'c']);
  assert.deepEqual([...H.overlappingRooms({ rooms: [room('a', 0, 0, 4, 3), room('b', 3.998, 0, 3, 3)] })], []); // 0.006 m² is below the 0.01 m² limit
});

test('rectangles: read back, resized with the corner order kept; group area; rooms inside a box', () => {
  assert.deepEqual(H.rectOf(rectPoly(1, 2, 3, 4)), { x: 1, y: 2, w: 3, h: 4 }); assert.equal(H.rectOf(L), null);
  const P = [[5, 1], [5, 4], [1, 4], [1, 1]]; // other start corner, other direction
  assert.deepEqual(H.rectPolyLike(P, { x: 0, y: 0, w: 2, h: 3 }), [[2, 0], [2, 3], [0, 3], [0, 0]]);
  const F = { rooms: [room('a', 0, 0, 4, 3), room('p', 4, 0, 1, 1, { partOf: 'a' }), room('b', 10, 0, 1, 1), room('in', 1, 1, 1, 1)] };
  assert.equal(H.groupArea(F, 'a'), 13); assert.equal(H.groupArea(F, 'b'), 1);
  assert.deepEqual(H.roomsInsideBox(F, { x: 0, y: 0, w: 4, h: 3 }, 'a'), ['in']);
});

test('view: fit a box, zoom about a point keeps that point fixed', () => {
  const v = H.fitView({ x0: 0, y0: 0, x1: 10, y1: 20 }, 600, 440, 1); assert.equal(v.scale, 20); assert.deepEqual([v.cx, v.cy], [5, 10]);
  assert.deepEqual(H.fitView(null, 600, 400), { scale: 40, cx: 6, cy: 6 });
  const z = H.zoomAt({ scale: 20, cx: 5, cy: 10 }, [9, 2], 2); assert.equal(z.scale, 40);
  // screen offset of (9,2) from the centre is (p − c)·scale; it must stay the same
  assert.ok(near((9 - 5) * 20, (9 - z.cx) * 40) && near((2 - 10) * 20, (2 - z.cy) * 40));
  assert.equal(H.zoomAt({ scale: 300, cx: 0, cy: 0 }, [0, 0], 10).scale, 400); // limit
});

test('straight stair step lines run across the short side, about one per 0.28 m', () => {
  const lines = H.straightStairLines(rectPoly(0, 0, 1.2, 2.8));
  assert.equal(lines.length, 9); assert.ok(near(lines[0][0][1], 0.28) && near(lines[8][0][1], 2.52));
  assert.ok(lines.every(([a, b]) => a[1] === b[1] && a[0] === 0 && b[0] === 1.2));
  const across = H.straightStairLines(rectPoly(0, 0, 3, 1)); assert.ok(across.every(([a, b]) => a[0] === b[0]));
});

test('content box includes the underlay image once its size is known', () => {
  const F = { rooms: [room('a', 0, 0, 4, 3)], underlay: { src: 'data:', pxPerM: 50, alpha: 0.5, dx: -1, dy: -2 } };
  assert.deepEqual(H.contentBox(F), { x0: 0, y0: 0, x1: 4, y1: 3 });
  assert.deepEqual(H.contentBox(F, { w: 500, h: 250 }), { x0: -1, y0: -2, x1: 9, y1: 3 });
  assert.equal(H.contentBox({ rooms: [] }), null);
});

test('room labels: full size when they fit, shrunk to 70 % at most, else hidden (shown on hover/selection)', () => {
  const box = (w, h) => ({ x0: 0, y0: 0, x1: w, y1: h });
  assert.deepEqual(H.labelFit('غرفة نوم', '16.9 م²', box(4, 4), 0.1), { k: 1, show: true });
  const s = H.labelFit('غرفة نوم', '16.9 م²', box(0.5, 4), 0.1); assert.ok(s.show && s.k < 1 && s.k >= 0.7);
  assert.deepEqual(H.labelFit('حمام غرفة النوم الرئيسية', '3.8 م²', box(0.8, 0.8), 0.1), { k: 0.7, show: false });
});
