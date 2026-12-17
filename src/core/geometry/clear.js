// Clear floor area of rooms: the floor between the wall faces, which is what a plan's written room sizes measure.
//
// The plan's lines (calculation 0.11.0): the outline of the house is the OUTER FACE of its outside walls, so a plot or
// house size written on a drawing is the outline; an edge two spaces share (two rooms, a room and a light well or a
// yard) is the CENTRE LINE of the wall between them. That is how a plan read from a drawing is laid out (its rows add up
// to the written overall width) and how the checked examples were traced. A room's clear polygon is its polygon moved
// inward by:
//   the whole wall thickness on an edge with nothing beyond it (an outside or party wall),
//   half the wall thickness on an edge shared with another room, a light well, a yard or a terrace,
//   nothing where there is no wall (between pieces of one room, the open side of a curved stair, a rail or a fence).
// The thickness of a wall facing outside, a light well or a yard is the outside-wall thickness, any other the
// inside-wall thickness, both the plan's own (project.walls). Only a plan read from a drawing has them (planWalls).
// The gross polygon (to wall lines) stays for the built area, the roof and the loads.
import { buildWalls, groupId } from './walls.js';
import { signedArea, minWidth } from './polygon.js';

const okT = (v) => typeof v === 'number' && v >= 0.05 && v <= 0.6;

/**
 * Wall thicknesses (m) of a plan read from a drawing (project.walls = {ext, int}), or null: a plan without them
 * (drawn by hand in the editor, made by the generator, older files) keeps its room polygons as the room areas.
 */
export function planWalls(project) {
  const w = project && project.walls;
  return w && okT(w.ext) && okT(w.int) ? { ext: w.ext, int: w.int } : null;
}

/** How far a run moves the face of the room `g` inward (m). */
function runDepth(run, g, t) {
  if (run.rail || run.fence || run.parapet) return 0;
  if (run.rooms[0] !== g && run.rooms[1] !== g) return 0;
  const th = run.ext ? t.ext : t.int;
  return run.rooms[1] == null ? th : th / 2;
}

/** Edge offsets of one room polygon: per edge, the run depths averaged over its length (pieces with no wall: 0). */
function edgeDepths(room, g, runs, t) {
  const P = room.poly; const out = []; const ccw = signedArea(P) > 0 ? 1 : -1;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-9) { out.push(0); continue; }
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let sum = 0;
    for (const run of runs) {
      if (run.rooms[0] !== g && run.rooms[1] !== g) continue;
      const vx = run.x2 - run.x1, vy = run.y2 - run.y1; const rl = Math.hypot(vx, vy); if (rl < 1e-9) continue;
      if (Math.abs(ux * vy / rl - uy * vx / rl) > 1e-6) continue; // not parallel
      // not on this edge's line, unless it is the wall shared over a small overlap, snap.d inside this room (walls.js):
      // then the face moves in by that distance as well
      const off = ((run.x1 - a[0]) * -uy + (run.y1 - a[1]) * ux) * ccw; let extra = 0;
      if (Math.abs(off) > 1e-5) { if (!(run.snap && run.snap.g === g && Math.abs(off - run.snap.d) < 1e-5)) continue; extra = off; }
      const s1 = (run.x1 - a[0]) * ux + (run.y1 - a[1]) * uy, s2 = (run.x2 - a[0]) * ux + (run.y2 - a[1]) * uy;
      const lo = Math.max(0, Math.min(s1, s2)), hi = Math.min(L, Math.max(s1, s2)); if (hi - lo < 1e-6) continue;
      sum += (hi - lo) * (runDepth(run, g, t) + extra);
    }
    out.push(Math.min(sum / L, 0.6));
  }
  return out;
}

/** Polygon P with edge i moved inward by d[i] (lines intersected at the corners); null if it folds over. */
export function insetEdges(P, d) {
  const n = P.length, sg = signedArea(P) > 0 ? 1 : -1; const L = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = len > 1e-9 ? (b[0] - a[0]) / len : 1, uy = len > 1e-9 ? (b[1] - a[1]) / len : 0;
    const nx = -uy * sg, ny = ux * sg; L.push({ x: a[0] + nx * d[i], y: a[1] + ny * d[i], ux, uy, nx, ny, d: d[i] });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = L[(i + n - 1) % n], B = L[i]; const den = A.ux * B.uy - A.uy * B.ux;
    if (Math.abs(den) < 1e-9) { out.push([P[i][0] + B.nx * B.d, P[i][1] + B.ny * B.d]); continue; }
    const s = ((B.x - A.x) * B.uy - (B.y - A.y) * B.ux) / den; out.push([A.x + A.ux * s, A.y + A.uy * s]);
  }
  const a0 = signedArea(P), a1 = signedArea(out);
  if (Math.sign(a0) !== Math.sign(a1) || Math.abs(a1) > Math.abs(a0) + 1e-9) return null;
  for (let i = 0; i < n; i++) { // an edge that turned round: the room is thinner than its walls there
    const a = P[i], b = P[(i + 1) % n], c = out[i], e = out[(i + 1) % n];
    if ((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) < -1e-9) return null;
  }
  return out;
}

/**
 * Clear areas of one floor.
 * @param floor {rooms, openings}
 * @param t {ext, int} wall thicknesses (planWalls)
 * @returns Map room id → {poly (clear polygon or null), area (m², clear), minWidth (m, clear), gross (m²)}, for every
 *   room piece; group(id) sums a room with its extra pieces.
 */
export function clearRooms(floor, t, runs = buildWalls(floor)) {
  const res = new Map();
  for (const r of floor.rooms) {
    const g = groupId(floor, r); const gross = Math.abs(signedArea(r.poly));
    const d = edgeDepths(r, g, runs, t); const C = insetEdges(r.poly, d);
    let A, w;
    if (C) { A = Math.abs(signedArea(C)); w = minWidth(C); }
    else { // folded over (a sliver thinner than its walls): the strips taken off, never below 0
      let cut = 0; for (let i = 0; i < r.poly.length; i++) { const a = r.poly[i], b = r.poly[(i + 1) % r.poly.length]; cut += Math.hypot(b[0] - a[0], b[1] - a[1]) * d[i]; }
      A = Math.max(0, gross - cut); w = 0;
    }
    res.set(r.id, { poly: C, area: A, minWidth: w, gross });
  }
  return {
    rooms: res,
    /** clear area of a room with its pieces (partOf) */
    group(id) { let s = 0; for (const r of floor.rooms) if (groupId(floor, r) === id) s += res.get(r.id).area; return s; },
    grossGroup(id) { let s = 0; for (const r of floor.rooms) if (groupId(floor, r) === id) s += res.get(r.id).gross; return s; },
  };
}
