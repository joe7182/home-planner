// Walking inside the house (Model and drawings, phase 2). Pure: it reads the same boxes and slabs the 3D view draws
// (scene/model3d.js) and answers where a walker stands and where a step takes them. The 3D view only moves its camera.
// The body is a vertical cylinder (registry walk.body): a box stops it when the box's top is more than a step above the
// feet and its bottom is below the head, so a wall, a window's sill wall and glass, a parapet, a railing, a fence and a
// slatted screen stop it, while a doorway (only the lintel is left, above the head) lets it through and a stair's next
// step (one riser up) carries it up. Doors are drawn open and are not obstacles (a doorway is simply open).
// Plan coordinates throughout: x, y in the plan (m), feet = height of the floor stood on (m, 0 = ground).
import { inPoly, centroid, convexPieces, area } from '../geometry/polygon.js';
import { openingPoint } from '../geometry/openings.js';
import { val } from '../assumptions/registry.js';

const BLOCKING = new Set(['wall', 'fence', 'parapet', 'glass', 'rail', 'step', 'well', 'slat']);

/** The walking world of a scene model: blocking boxes (oriented rectangles in plan with a height band) and the tops
 *  one can stand on (slab polygons and step boxes). */
export function walkWorld(model, ov) {
  const body = val('walk.body', ov); const blocks = [], tops = [];
  for (const b of model.boxes) {
    if (!BLOCKING.has(b.kind)) continue;
    const ux = Math.cos(b.rot), uy = Math.sin(b.rot);
    const r = { cx: b.at[0], cy: b.at[1], ux, uy, ha: b.along / 2, hb: b.thick / 2, y0: b.y0, y1: b.y1, kind: b.kind };
    blocks.push(r); if (b.kind === 'step') tops.push({ rect: r, y: b.y1 });
  }
  // open door leaves: they do not stop the walker (a doorway is open), but where to stand and look takes them in, so a
  // jump never lands with a leaf at arm's length
  for (const d of model.doors || []) {
    const ux = Math.cos(d.ang), uy = Math.sin(d.ang);
    blocks.push({ cx: d.hinge[0] + ux * d.w / 2, cy: d.hinge[1] + uy * d.w / 2, ux, uy, ha: d.w / 2, hb: 0.025, y0: d.y0, y1: d.y0 + d.h, kind: 'leaf' });
  }
  for (const s of model.slabs) tops.push({ poly: s.poly, y: s.yTop, thick: s.thick });
  // a 2 m grid over the plan: each cell lists the boxes and tops that reach into it, so a step looks at a few, not all
  const grid = new Map(); const put = (o, x0, y0, x1, y1) => { for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) { const k = i + '|' + j; if (!grid.has(k)) grid.set(k, { blocks: [], tops: [] }); grid.get(k)[o.t].push(o.v); } };
  for (const r of blocks) { const e = Math.abs(r.ha * r.ux) + Math.abs(r.hb * r.uy), f = Math.abs(r.ha * r.uy) + Math.abs(r.hb * r.ux); put({ t: 'blocks', v: r }, r.cx - e, r.cy - f, r.cx + e, r.cy + f); }
  for (const t of tops) {
    if (t.rect) { const r = t.rect; const e = Math.abs(r.ha * r.ux) + Math.abs(r.hb * r.uy), f = Math.abs(r.ha * r.uy) + Math.abs(r.hb * r.ux); put({ t: 'tops', v: t }, r.cx - e, r.cy - f, r.cx + e, r.cy + f); }
    else { const xs = t.poly.map((p) => p[0]), ys = t.poly.map((p) => p[1]); put({ t: 'tops', v: t }, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); }
  }
  return { blocks, tops, body, grid };
}
const CELL = 2;
const EMPTY = { blocks: [], tops: [] };
const cellAt = (world, x, y) => world.grid.get(Math.floor(x / CELL) + '|' + Math.floor(y / CELL)) || EMPTY;
/** Boxes within reach of (x, y) (the cell and its eight neighbours), each once. */
function blocksNear(world, x, y) {
  const i0 = Math.floor(x / CELL), j0 = Math.floor(y / CELL); const out = new Set();
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const c = world.grid.get(i + '|' + j); if (c) for (const b of c.blocks) out.add(b); }
  return [...out];
}

const inRect = (r, x, y, m = 0) => { const dx = x - r.cx, dy = y - r.cy; const a = dx * r.ux + dy * r.uy, b = -dx * r.uy + dy * r.ux; return Math.abs(a) <= r.ha + m && Math.abs(b) <= r.hb + m; };

/** Longest frame (s) one walk step covers: a slower frame still moves the walker by its real time (no slow motion on a
 *  slow computer or phone); a longer pause (the page hidden, a stall) moves it by this much only. moveBody cuts the
 *  move into parts of 0.1 m or less, so a long frame never jumps a wall or a step. */
export const WALK_DT_MAX = 0.25;
/** Turning speed with the arrow keys (rad/s): a choice of this view, not a reference value. */
export const WALK_TURN = 1.8;

/**
 * One frame of walking, the same at any frame rate: the walker turns by turn × WALK_TURN × dt and moves by speed × dt
 * (body.run with run), through moveBody (walls, steps). @param input {f, s, turn, run} forward/back, sideways (−1…1),
 * turn (−1, 0, 1), run (bool) @param dt seconds since the last frame (cut at WALK_DT_MAX) @param body walk.body
 * @returns {{x, y, feet, yaw}}
 */
export function walkStep(world, pos, input, dt, body) {
  const t = Math.max(0, Math.min(WALK_DT_MAX, dt)); const { f = 0, s = 0, turn = 0, run = false } = input;
  const yaw = pos.yaw + turn * WALK_TURN * t; const L = Math.hypot(f, s);
  if (L <= 0.05) return { x: pos.x, y: pos.y, feet: pos.feet, yaw };
  const sp = (run ? body.run : body.speed) * t / Math.max(1, L);
  const dx = (Math.cos(yaw) * f - Math.sin(yaw) * s) * sp, dy = (Math.sin(yaw) * f + Math.cos(yaw) * s) * sp;
  const n = moveBody(world, pos, dx, dy); return { x: n.x, y: n.y, feet: n.feet, yaw };
}

/** Height of the surface under (x, y) for a walker whose feet are at `feet`: the highest top no more than one step up
 *  (registry walk.body.stepUp); the ground (0) when nothing is under. Falling is instant (no jumping, no flying). */
export function groundAt(world, x, y, feet) {
  const lim = feet + world.body.stepUp + 1e-6; let best = 0;
  for (const t of cellAt(world, x, y).tops) {
    if (t.y > lim || t.y <= best) continue;
    if (t.rect ? inRect(t.rect, x, y, 1e-3) : inPoly(t.poly, x, y)) best = t.y; // 1 mm: a point on the line between two steps stands on one
  }
  return best;
}

/** Push a circle (x, y, radius) out of one oriented rectangle; returns the new centre or null when they do not touch. */
function pushOut(r, x, y, rad) {
  const dx = x - r.cx, dy = y - r.cy; const a = dx * r.ux + dy * r.uy, b = -dx * r.uy + dy * r.ux;
  const ca = Math.max(-r.ha, Math.min(r.ha, a)), cb = Math.max(-r.hb, Math.min(r.hb, b));
  const ea = a - ca, eb = b - cb; const d = Math.hypot(ea, eb);
  if (d >= rad) return null;
  let na, nb;
  if (d > 1e-9) { na = ca + ea / d * rad; nb = cb + eb / d * rad; }
  else if (r.ha - Math.abs(a) < r.hb - Math.abs(b)) { na = a < 0 ? -r.ha - rad : r.ha + rad; nb = b; } // centre inside: out by the nearest side
  else { na = a; nb = b < 0 ? -r.hb - rad : r.hb + rad; }
  return [r.cx + na * r.ux - nb * r.uy, r.cy + na * r.uy + nb * r.ux];
}

/** A slab overhead whose underside is lower than the body's top (a ceiling, a roof without a hatch): it stops a step. */
function ceilingAt(world, x, y, feet) {
  const lo = feet + world.body.stepUp + 1e-6, hi = feet + world.body.height;
  return cellAt(world, x, y).tops.some((t) => t.poly && t.y > lo && t.y - t.thick < hi && inPoly(t.poly, x, y));
}
const blocksAt = (world, x, y, feet) => { const lo = feet + world.body.stepUp + 1e-6, hi = feet + world.body.height; return blocksNear(world, x, y).filter((r) => r.kind !== 'leaf' && r.y1 > lo && r.y0 < hi); };

/**
 * One move of the walker by (dx, dy) in plan metres. Walls stop it (it slides along them); steps carry it up; it falls
 * to the floor below an edge. Moves longer than 0.1 m are cut into parts so a thin wall is never jumped over.
 * @returns {{x, y, feet}}
 */
export function moveBody(world, pos, dx, dy) {
  const rad = world.body.radius; let { x, y, feet } = pos;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1));
  for (let i = 0; i < n; i++) {
    let nx = x + dx / n, ny = y + dy / n;
    const f = groundAt(world, nx, ny, feet); if (ceilingAt(world, nx, ny, f)) continue;
    const near = blocksAt(world, nx, ny, f);
    for (let k = 0; k < 4; k++) { let moved = false; for (const r of near) { const p = pushOut(r, nx, ny, rad); if (p) { nx = p[0]; ny = p[1]; moved = true; } } if (!moved) break; }
    // still inside something after pushing (a corner between two boxes): stay where it was
    if (near.some((r) => pushOut(r, nx, ny, rad * 0.98)) || ceilingAt(world, nx, ny, groundAt(world, nx, ny, feet))) continue;
    x = nx; y = ny; feet = groundAt(world, x, y, feet);
  }
  return { x, y, feet };
}

/** A point inside a room polygon: its centroid when that is inside, else the centroid of its largest convex piece. */
export function insidePoint(poly) {
  const c = centroid(poly); if (inPoly(poly, c[0], c[1])) return c;
  const pieces = convexPieces(poly); let best = null, ba = -1;
  for (const q of pieces) { const a = area(q); if (a > ba) { ba = a; best = q; } }
  return best ? centroid(best) : c;
}


// What the eye sees through: glass, a railing and a slatted screen; what it does not: walls, steps, fences, parapets.
const SEE_THROUGH = new Set(['glass', 'rail', 'slat']);
/** How far one sees from (x, y) at height `eyeY` looking along plan angle `yaw`, up to `max` metres: a box that reaches
 *  from below the eye to up to 0.3 m above it fills the middle of the picture, so it counts. */
let RAY = 0; // a stamp per ray, so a box that lies in several cells is tested once
export function viewDistance(world, x, y, eyeY, yaw, max = 20) {
  const dx = Math.cos(yaw), dy = Math.sin(yaw); const stamp = ++RAY; let best = max;
  // the cells the ray crosses, in order (a box is listed in every cell its outline reaches, so these are all it can hit)
  let i = Math.floor(x / CELL), j = Math.floor(y / CELL); const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1;
  let tx = Math.abs(dx) < 1e-12 ? Infinity : ((dx > 0 ? (i + 1) * CELL : i * CELL) - x) / dx, ty = Math.abs(dy) < 1e-12 ? Infinity : ((dy > 0 ? (j + 1) * CELL : j * CELL) - y) / dy;
  const ddx = Math.abs(dx) < 1e-12 ? Infinity : CELL / Math.abs(dx), ddy = Math.abs(dy) < 1e-12 ? Infinity : CELL / Math.abs(dy);
  for (let t = 0; t <= best;) {
    const c = world.grid.get(i + '|' + j);
    if (c) for (const r of c.blocks) {
      if (r.ray === stamp) continue; r.ray = stamp; if (SEE_THROUGH.has(r.kind) || r.y0 >= eyeY + 0.3 || r.y1 <= eyeY) continue;
      // the ray in the box's own axes, then the slab method
      const ox = x - r.cx, oy = y - r.cy; const oa = ox * r.ux + oy * r.uy, ob = -ox * r.uy + oy * r.ux, da = dx * r.ux + dy * r.uy, db = -dx * r.uy + dy * r.ux;
      let t0 = 0, t1 = best;
      for (const [o, d, h] of [[oa, da, r.ha], [ob, db, r.hb]]) {
        if (Math.abs(d) < 1e-12) { if (Math.abs(o) > h) { t0 = Infinity; break; } continue; }
        let ta = (-h - o) / d, tb = (h - o) / d; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      }
      if (t0 <= t1 && t0 < best) best = t0;
    }
    if (tx < ty) { t = tx; i += si; tx += ddx; } else { t = ty; j += sj; ty += ddy; }
  }
  return best;
}
/** Distance from (x, y) to the nearest box that reaches into the body's height band above `feet` (up to 3 m). */
function clearance(world, x, y, feet, top) {
  let d = 3;
  for (const r of blocksNear(world, x, y)) {
    if (r.y1 <= feet + 0.05 || r.y0 >= feet + top) continue;
    const dx = x - r.cx, dy = y - r.cy; const a = dx * r.ux + dy * r.uy, b = -dx * r.uy + dy * r.ux;
    d = Math.min(d, Math.hypot(Math.max(0, Math.abs(a) - r.ha), Math.max(0, Math.abs(b) - r.hb)));
  }
  return d;
}
// The view of a picture about 100° wide: the distance straight ahead, with the two sides 26° out counted half as much,
// so a wall or an open door leaf just beside the line of sight also counts.
const sightAt = (world, x, y, eyeY, a) => { const d = viewDistance(world, x, y, eyeY, a); const m = Math.min(6, d); return 0.5 * d + 0.25 * (Math.min(m, viewDistance(world, x, y, eyeY, a - 0.45)) + Math.min(m, viewDistance(world, x, y, eyeY, a + 0.45))); }; // the sides never more than ahead
const YAWS = Array.from({ length: 16 }, (_, i) => -Math.PI + i * Math.PI / 8);
/**
 * Where to stand in a room and which way to look: points over the room clear of walls and of any step or box above
 * the floor up to the eye, on the room's floor, each looked from in 16 directions; the point and direction with the
 * longest clear view (ahead and to both sides of the picture) win (a little weight on being away from walls), so one never lands with a wall at arm's length.
 * @returns {{x, y, feet, yaw, view}|null}
 */
export function bestSpot(world, polys, floorY, open = false) {
  for (const minClear of [0.45, 0.3, 0.2]) { const b = spotWith(world, polys, floorY, open, minClear); if (b) return b; } // a small room: nearer the walls
  return null;
}
function spotWith(world, polys, floorY, open, minClear) {
  const eye = world.body.eye; let best = null;
  const xs = polys.flatMap((q) => q.map((p) => p[0])), ys = polys.flatMap((q) => q.map((p) => p[1]));
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  const A = polys.reduce((t, q) => t + area(q), 0); const h = Math.max(0.15, Math.sqrt(A / 80)); // about 80 points a room
  for (let x = X0 + h / 2; x < X1; x += h) for (let y = Y0 + h / 2; y < Y1; y += h) {
    if (!polys.some((q) => inPoly(q, x, y))) continue;
    const feet = groundAt(world, x, y, floorY); if (!open && Math.abs(feet - floorY) > 0.05) continue; // on the floor, not on a step
    const c = clearance(world, x, y, feet, eye + 0.3); if (c < minClear || ceilingAt(world, x, y, feet)) continue;
    let v = -1, yaw = 0; for (const a of YAWS) { const d = sightAt(world, x, y, feet + eye, a); if (d > v) { v = d; yaw = a; } }
    if (v < 1) continue; // the eye inside a step or boxed in
    const score = Math.min(v, 15) + 0.5 * Math.min(c, 2);
    if (!best || score > best.score) best = { x, y, feet, yaw, view: v, score };
  }
  if (!best) return null; const { score, ...out } = best; return out;
}

/**
 * The jump list: every room on every floor (parts of an L-shaped room are one room; light wells and voids are left
 * out). Each stands where the room is open and looks along its longest clear view (bestSpot); a stair room stands at
 * the foot of its flight, looking up it. A room too small for any clear point keeps its middle.
 * @returns {Array<{fi, room, name, type, kind, x, y, feet, yaw}>}  yaw: plan angle of the view direction (rad, atan2)
 */
export function jumpList(project, model, world) {
  const out = [];
  project.floors.forEach((fl, fi) => {
    const z0 = model.floors[fi] ? model.floors[fi].z0 : 0;
    for (const r of fl.rooms) {
      if (r.partOf != null || r.type === 'shaft' || r.type === 'void') continue;
      const parts = [r, ...fl.rooms.filter((q) => q.partOf === r.id)];
      const open = fi === 0 && r.type === 'open'; const floorY = open ? 0 : z0;
      let at = null;
      if (r.type === 'stairs') at = stairFoot(world, model, fl, fi, r, z0);
      if (!at) at = bestSpot(world, parts.map((q) => q.poly), floorY, open || r.type === 'stairs');
      // a small room (under 6 m²), or one whose best place still has an open door leaf at arm's length: stand in its
      // doorway and look in, as one does at the door of a bathroom or a dressing room
      if (r.type === 'room' && (parts.reduce((t, q) => t + area(q.poly), 0) < 6 || (at && leafNear(world, at.x, at.y) < 0.8))) at = inDoorway(world, fl, parts, z0) || at;
      // a picture that is mostly wall near by (often a plan read with rooms overlapping): of its doorway looking in and
      // its middle looking along its long side, the one with the more open picture
      if (r.type !== 'stairs' && !open && (!at || picture(world, at, parts) < NARROW)) {
        const alt = [inDoorway(world, fl, parts, z0), alongMiddle(world, parts, floorY)].filter((c) => c && viewDistance(world, c.x, c.y, c.feet + world.body.eye, c.yaw) >= 1.5)
          .reduce((a, c) => (!a || picture(world, c, parts) > picture(world, a, parts) ? c : a), null);
        if (alt && (!at || picture(world, alt, parts) > picture(world, at, parts) + 0.2)) at = alt;
      }
      if (!at) { // nothing clear: the middle, looking the longest way
        const big = parts.reduce((a, q) => (area(q.poly) > area(a.poly) ? q : a), r); const [x, y] = insidePoint(big.poly); const feet = groundAt(world, x, y, floorY);
        const yaw = YAWS.reduce((a, b) => (viewDistance(world, x, y, feet + world.body.eye, b) > viewDistance(world, x, y, feet + world.body.eye, a) ? b : a)); at = { x, y, feet, yaw };
      }
      out.push({ fi, room: r.id, name: r.name || '', type: r.type, kind: r.kind || null, x: at.x, y: at.y, feet: at.feet, yaw: at.yaw });
    }
  });
  return out;
}
/** How open a picture of a room is: the mean distance (each up to 6 m) seen along 17 lines across the frame (±46°,
 *  about the width of the walking view), each counted only to 1.5 m past where it leaves the room, so a view out of a
 *  window or a door does not count as the room. Under NARROW m the picture is mostly wall at arm's length. */
const NARROW = 2.2;
function picture(world, at, parts) {
  const inside = (x, y) => parts.some((q) => inPoly(q.poly, x, y)); let t = 0;
  for (let i = -8; i <= 8; i++) {
    const a = at.yaw + i * 0.1, c = Math.cos(a), sn = Math.sin(a); let last = -1;
    for (let d = 0; d <= 6; d += 0.1) if (inside(at.x + c * d, at.y + sn * d)) last = d;
    t += Math.min(6, last < 0 ? 0.5 : last + 1.5, viewDistance(world, at.x, at.y, at.feet + world.body.eye, a));
  }
  return t / 17;
}
/** The middle of a room's largest part, looking along its long side (the longer way of the two that see further). */
function alongMiddle(world, parts, floorY) {
  const big = parts.reduce((a, q) => (area(q.poly) > area(a.poly) ? q : a)); const [x, y] = insidePoint(big.poly); const feet = groundAt(world, x, y, floorY);
  const xs = big.poly.map((p) => p[0]), ys = big.poly.map((p) => p[1]); const along = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 0 : Math.PI / 2;
  const eye = feet + world.body.eye; const yaw = [along, along + Math.PI].reduce((a, b) => (viewDistance(world, x, y, eye, b) > viewDistance(world, x, y, eye, a) ? b : a));
  return { x, y, feet, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
}
/** Distance from (x, y) to the nearest open door leaf (up to 3 m). */
function leafNear(world, x, y) {
  let d = 3;
  for (const r of blocksNear(world, x, y)) {
    if (r.kind !== 'leaf') continue; const dx = x - r.cx, dy = y - r.cy; const a = dx * r.ux + dy * r.uy, b = -dx * r.uy + dy * r.ux;
    d = Math.min(d, Math.hypot(Math.max(0, Math.abs(a) - r.ha), Math.max(0, Math.abs(b) - r.hb)));
  }
  return d;
}
/** Standing in a room's doorway (in its reveal, just past the wall's middle line), looking in: the door with the longest view in; null without one. */
function inDoorway(world, fl, parts, z0) {
  const inside = (x, y) => parts.some((q) => inPoly(q.poly, x, y)); let best = null;
  for (const op of fl.openings || []) {
    if (op.type === 'window' || op.type === 'screen') continue; const own = fl.rooms.find((q) => q.id === op.room); const p = own && openingPoint(own, op); if (!p) continue;
    const a = own.poly[op.edge], b = own.poly[(op.edge + 1) % own.poly.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    if (inside(p.x + nx * 0.3, p.y + ny * 0.3) === inside(p.x - nx * 0.3, p.y - ny * 0.3)) continue; // not a door of this room
    if (!inside(p.x + nx * 0.3, p.y + ny * 0.3)) { nx = -nx; ny = -ny; } // n points into the room
    // a little back from the door outside the room where there is floor and room to stand (the door then frames the
    // room instead of its jambs filling the picture); else in the doorway itself, just inside
    let x = p.x + nx * 0.05, y = p.y + ny * 0.05;
    for (const back of [0.8, 0.5]) {
      const bx = p.x - nx * back, by = p.y - ny * back; const f = groundAt(world, bx, by, z0);
      if (f > z0 + 0.05 || f < z0 - 0.3 || ceilingAt(world, bx, by, f) || clearance(world, bx, by, f, world.body.eye + 0.3) < 0.25) continue; // on this floor, or one step down outside
      if (viewDistance(world, bx, by, f + world.body.eye, Math.atan2(ny, nx)) < back + 1.5) continue;
      x = bx; y = by; break;
    }
    const feet = groundAt(world, x, y, z0); if (feet > z0 + 0.05 || feet < z0 - 0.3) continue;
    // straight in, or turned up to 35° toward where the room opens out, still seeing 1.5 m ahead into the room
    const a0 = Math.atan2(ny, nx);
    for (const da of [0, 0.3, -0.3, 0.6, -0.6]) {
      const yaw = a0 + da; if (viewDistance(world, x, y, feet + world.body.eye, yaw) < 1.5 || !inside(x + Math.cos(yaw) * 1.2, y + Math.sin(yaw) * 1.2)) continue;
      const v = picture(world, { x, y, feet, yaw }, parts); if (!best || v > best.v + 1e-9) best = { x, y, feet, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), v };
    }
  }
  if (!best) return null; const { v, ...out } = best; return out;
}

/** The foot of a stair's flight: a point before its lowest step from which walking straight ahead climbs, clear of a
 *  door leaf or a wall beside the eye where it can be, or null. */
function stairFoot(world, model, fl, fi, r, z0) {
  const st = model.boxes.filter((b) => b.kind === 'step' && b.fi === fi && b.room === r.id).sort((a, b) => a.y1 - b.y1);
  if (st.length < 2) return null;
  const dx = st[1].at[0] - st[0].at[0], dy = st[1].at[1] - st[0].at[1], L = Math.hypot(dx, dy); if (L < 1e-6) return null;
  const ux = dx / L, uy = dy / L; const room = (px, py) => fl.rooms.some((q) => q.type !== 'shaft' && q.type !== 'void' && inPoly(q.poly, px, py));
  const side = [0, 0.25, -0.25, 0.5, -0.5].filter((c) => Math.abs(c) < (Math.abs(ux) > Math.abs(uy) ? st[0].thick : st[0].along) / 2); // across the flight, toward the doorway
  let best = null; // of the points from which a step straight ahead climbs, the one with the widest view up the flight
  for (const back of [0.8, 0.6, 0.45, 0.3]) for (const c of side) {
    const px = st[0].at[0] - ux * back - uy * c, py = st[0].at[1] - uy * back + ux * c; if (!room(px, py)) continue;
    const f0 = groundAt(world, px, py, z0); if (Math.abs(f0 - z0) > 0.05 || ceilingAt(world, px, py, f0)) continue;
    if (viewDistance(world, px, py, f0 + world.body.eye, Math.atan2(uy, ux)) < 0.6) continue; // the eye not inside a step or a wall
    let pos = { x: px, y: py, feet: f0 }; for (let i = 0; i < 24 && pos.feet < z0 + 0.3; i++) pos = moveBody(world, pos, ux * 0.05, uy * 0.05);
    if (pos.feet < z0 + 0.3) continue; // no step straight ahead
    const yaw = Math.atan2(uy, ux), v = sightAt(world, px, py, f0 + world.body.eye, yaw) + clearance(world, px, py, f0, world.body.eye + 0.3);
    if (!best || v > best.v + 1e-9) best = { x: px, y: py, feet: f0, yaw, v };
  }
  if (!best) return null; const { v, ...out } = best; return out;
}

/**
 * Where a walk starts: outside the house in front of a ground-floor door on an outside wall (the entrance hall's
 * first, then the street side), 2.5 m back where the view through the doorway is clear (else nearer, down to 1 m),
 * looking at the door. Null when the ground floor has no such door.
 * @returns {{x, y, feet, yaw, door:{x, y}} | null}
 */
export function entrance(project, world) {
  const fl = project.floors[0]; if (!fl) return null; const cands = []; const eye = world.body.eye;
  for (const op of fl.openings || []) {
    if (op.type === 'window') continue; const r = fl.rooms.find((q) => q.id === op.room); const p = r && openingPoint(r, op); if (!p) continue;
    const a = r.poly[op.edge], b = r.poly[(op.edge + 1) % r.poly.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    for (const s of [1, -1]) {
      if (fl.rooms.some((q) => q.type !== 'open' && inPoly(q.poly, p.x + nx * s * 0.5, p.y + ny * s * 0.5))) continue; // that side is inside the house
      const side = Math.abs(ny) > Math.abs(nx) ? (ny * s > 0 ? 'S' : 'N') : (nx * s > 0 ? 'E' : 'W');
      const other = fl.rooms.find((q) => q !== r && q.type !== 'shaft' && inPoly(q.poly, p.x - nx * s * 0.3, p.y - ny * s * 0.3)); // the room behind the door
      const hall = [r, other].some((q) => q && q.type === 'room' && q.kind === 'lobby'); const yaw = Math.atan2(-ny * s, -nx * s);
      for (const back of [2.5, 2, 1.5, 1]) { // the furthest point back that sees the door with nothing in between
        const x = p.x + nx * s * back, y = p.y + ny * s * back;
        if (fl.rooms.some((q) => (q.type !== 'open' || q.kind === 'planting' || q.kind === 'pool') && inPoly(q.poly, x, y))) continue; // not in the house, a bed or the pool
        const feet = groundAt(world, x, y, 0);
        // the eye sees through the doorway: the view straight ahead goes past the door's line (a wall standing in the
        // doorway, or anything in front of it, and this spot shows no door)
        if (clearance(world, x, y, feet, eye + 0.3) < 0.3 || viewDistance(world, x, y, feet + eye, yaw) < back + 0.3) continue;
        cands.push({ x, y, feet, yaw, door: { x: p.x, y: p.y }, side, open: r.type === 'open', hall }); break;
      }
    }
  }
  // a door start only for the entrance hall's door or a door on the street side, and only with nothing within 1 m
  // beside the eye; otherwise (a plan without a clear front door) the street gate, looking at the house
  const street = project.street || 'S'; const roomy = (c) => clearance(world, c.x, c.y, c.feet, eye + 0.3) >= 1; // nothing, glass included, within 1 m
  const pick = cands.find((c) => c.hall && roomy(c) && (c.side === street || !cands.some((d) => d.side === street))) || cands.find((c) => c.side === street && !c.open && roomy(c)) || gate(project, world, street)
    || cands.find((c) => c.hall) || cands.find((c) => !c.open) || cands[0];
  if (!pick) return null; const { side, open, hall, ...out } = pick; return out;
}
/** At the street gate: just inside the plot's street side (the ground floor's outline, open spaces included), the
 *  point along it with the best clear view of the house, looking straight in. door: the point looked at. */
function gate(project, world, street) {
  const fl = project.floors[0]; const pts = fl.rooms.flatMap((r) => r.poly); if (!pts.length) return null; const eye = world.body.eye;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  const ns = street === 'S' || street === 'N'; const [a0, a1] = ns ? [X0, X1] : [Y0, Y1]; const edge = { S: Y1, N: Y0, E: X1, W: X0 }[street] ?? Y1; const inward = street === 'S' || street === 'E' ? -1 : 1;
  const yaw = ns ? Math.atan2(inward, 0) : Math.atan2(0, inward); let best = null;
  // a slatted gate in the street boundary (floors[0].extras) is where one comes in; else anywhere along it
  const at = (x) => (ns ? x[0] : x[1]), off = (x) => (ns ? x[1] : x[0]);
  const gates = (fl.extras || []).filter((x) => x.type === 'screen' && [[x.x1, x.y1], [x.x2, x.y2]].every((q) => Math.abs(off(q) - edge) < 0.5)).map((x) => ({ t: (at([x.x1, x.y1]) + at([x.x2, x.y2])) / 2, w: Math.abs(at([x.x1, x.y1]) - at([x.x2, x.y2])) }));
  const scan = Array.from({ length: Math.max(0, Math.floor((a1 - a0 - 1.2) / 0.25) + 1) }, (_, i) => a0 + 0.6 + i * 0.25);
  // a gate one walks through (up to 2 m) before a car gate, before anywhere along the boundary
  for (const along of [gates.filter((g) => g.w <= 2).map((g) => g.t), gates.filter((g) => g.w > 2).map((g) => g.t), scan]) {
    gateAt(along); if (best) break;
  }
  function gateAt(along) { for (const t of along) for (const back of [0.8, 1.2, 1.6]) {
    const x = ns ? t : edge + inward * back, y = ns ? edge + inward * back : t;
    if (fl.rooms.some((q) => (q.type !== 'open' || q.kind === 'planting' || q.kind === 'pool') && inPoly(q.poly, x, y))) continue; // not in the house, a bed or the pool
    const feet = groundAt(world, x, y, 0); if (feet > 0.3 || ceilingAt(world, x, y, feet) || clearance(world, x, y, feet, eye + 0.3) < 0.4) continue;
    const v = sightAt(world, x, y, feet + eye, yaw); if (!best || v > best.v) best = { x, y, feet, yaw, v };
  } }
  if (!best) return null; const d = Math.min(20, viewDistance(world, best.x, best.y, best.feet + eye, yaw));
  return { x: best.x, y: best.y, feet: best.feet, yaw, door: { x: best.x + Math.cos(yaw) * d, y: best.y + Math.sin(yaw) * d } };
}
