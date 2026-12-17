// Test helper (Model and drawings, phase 2): a route for the walker, found by a breadth-first search over 0.25 m cells
// using the same moveBody() the 3D view uses, so a route found here is one a person can walk with the keys.
import { moveBody, entrance } from '../src/core/scene/walk.js';

const CELL = 0.25;
const key = (p) => `${Math.round(p.x / CELL)}|${Math.round(p.y / CELL)}|${Math.round(p.feet * 10)}`;

/** Breadth-first search from `from` until `goal(pos)` is true; returns the list of positions or null. */
export function findRoute(world, from, goal, { box, limit = 60000 } = {}) {
  const start = { ...from }; const seen = new Map([[key(start), null]]); const q = [start]; const node = new Map([[key(start), start]]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let i = 0; i < q.length && i < limit; i++) {
    const p = q[i];
    if (goal(p)) { const out = [p]; let k = seen.get(key(p)); while (k) { out.push(node.get(k)); k = seen.get(k); } return out.reverse(); }
    for (const [dx, dy] of dirs) {
      const L = Math.hypot(dx, dy) * CELL; const n = moveBody(world, p, dx * CELL, dy * CELL);
      if (Math.hypot(n.x - p.x, n.y - p.y) < L * 0.9) continue; // blocked (slid only part of the way)
      if (box && (n.x < box.x0 || n.x > box.x1 || n.y < box.y0 || n.y > box.y1)) continue;
      const s = { x: Math.round(n.x / CELL) * CELL, y: Math.round(n.y / CELL) * CELL, feet: n.feet };
      // snap to the cell centre only when the walker can stand there too
      const t = moveBody(world, n, s.x - n.x, s.y - n.y); if (Math.hypot(t.x - s.x, t.y - s.y) > 0.02) continue; s.feet = t.feet;
      const k = key(s); if (seen.has(k)) continue; seen.set(k, key(p)); node.set(k, s); q.push(s);
    }
  }
  return null;
}

/** A point just outside the house in front of the front door (the walk's own starting point, src/core/scene/walk.js). */
export function frontDoor(project, world) { const e = entrance(project, world); return e && { x: e.x, y: e.y, feet: e.feet }; }
const pip = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
export const inRoom = pip;

/** Every cell the walker can reach from `from` (the same search, run to the end). */
export function reachable(world, from, opts = {}) {
  const out = []; findRoute(world, from, (p) => { out.push(p); return false; }, opts); return out;
}

/** The house's box (every room of every floor) grown by `m` metres: the search stays inside it. */
export function houseBox(project, m = 1.5) {
  const pts = project.floors.flatMap((f) => f.rooms.flatMap((r) => r.poly)); const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, y0: Math.min(...ys) - m, y1: Math.max(...ys) + m };
}
