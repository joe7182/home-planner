// Pure helpers of the plan editor: hit-testing, snapping, overlap, view fitting, stair lines. No DOM.
// Coordinates are metres, x to the right, y down (as stored in room.poly).
import { r2, inPoly, area, bbox, convexPieces, clipHalf, signedArea, isAxisRect } from './polygon.js';

/** Snap a value to a grid step g (m); g ≤ 0 = no grid, value rounded to 0.01 m. */
export const snapValue = (v, g) => { const s = g > 0 ? r2(Math.round(v / g) * g) : r2(v); return s === 0 ? 0 : s; }; // never -0
/** Snap a point [x, y]. */
export const snapPoint = (p, g) => [snapValue(p[0], g), snapValue(p[1], g)];

/** Closest point of segment a→b to p: {t (distance from a, clamped to 0…L), L, d (distance), x, y}. */
export function projectOnSegment(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy);
  if (L < 1e-12) return { t: 0, L: 0, d: Math.hypot(p[0] - a[0], p[1] - a[1]), x: a[0], y: a[1] };
  const t = Math.max(0, Math.min(L, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  const x = a[0] + dx / L * t, y = a[1] + dy / L * t;
  return { t, L, d: Math.hypot(p[0] - x, p[1] - y), x, y };
}

/** Nearest edge of a polygon to p: {edge, at (distance from corner `edge` along the edge), d, L}. */
export function nearestEdge(poly, p) {
  let best = null;
  for (let k = 0; k < poly.length; k++) {
    const q = projectOnSegment(poly[k], poly[(k + 1) % poly.length], p);
    if (q.L > 1e-9 && (!best || q.d < best.d)) best = { edge: k, at: q.t, d: q.d, L: q.L };
  }
  return best;
}

/** Room under p: the smallest-area room containing it (so a small room drawn on a big one can be picked). Id or null. */
export function roomAt(floor, p) {
  let best = null, ba = Infinity;
  for (const r of floor.rooms) { if (!inPoly(r.poly, p[0], p[1])) continue; const a = area(r.poly); if (a < ba) { ba = a; best = r.id; } }
  return best;
}

/** Room edge near p, for placing an opening: {room, edge, at, d, L} within tol, else null.
 *  A room that contains p wins over a closer edge of a room that does not (click inside the room you mean). */
export function edgeAt(floor, p, tol) {
  let best = null;
  for (const r of floor.rooms) {
    const e = nearestEdge(r.poly, p); if (!e || e.d > tol) continue;
    const inside = inPoly(r.poly, p[0], p[1]); const score = e.d - (inside ? tol : 0);
    if (!best || score < best.score) best = { room: r.id, edge: e.edge, at: e.at, d: e.d, L: e.L, score };
  }
  if (best) delete best.score;
  return best;
}

/** Corner of poly within tol of p: index or −1 (closest wins). */
export function vertexAt(poly, p, tol) {
  let k = -1, bd = tol;
  poly.forEach((v, i) => { const d = Math.hypot(v[0] - p[0], v[1] - p[1]); if (d <= bd) { bd = d; k = i; } });
  return k;
}

/** Middle of an edge within tol of p: edge index or −1. */
export function midEdgeAt(poly, p, tol) {
  let k = -1, bd = tol;
  for (let i = 0; i < poly.length; i++) { const m = edgeMid(poly, i); const d = Math.hypot(m[0] - p[0], m[1] - p[1]); if (d <= bd) { bd = d; k = i; } }
  return k;
}
export const edgeMid = (poly, k) => { const a = poly[k], b = poly[(k + 1) % poly.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };

/** Unit normal of edge k of poly that points into the polygon. */
export function inwardNormal(poly, k) {
  const a = poly[k], b = poly[(k + 1) % poly.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let nx = -uy, ny = ux;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!inPoly(poly, mx + nx * 1e-3, my + ny * 1e-3)) { nx = -nx; ny = -ny; }
  return [nx, ny];
}

/** Where an opening lies on its room edge: centre c, ends a and b, unit direction u (edge start → end), inward normal n.
 *  `at` is clamped to the edge. Null if the edge does not exist. */
export function openingSegment(room, op) {
  const P = room.poly; const k = op.edge; if (!(k >= 0 && k < P.length)) return null;
  const A = P[k], B = P[(k + 1) % P.length]; const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 1e-9) return null;
  const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L]; const t = Math.max(0, Math.min(L, op.at ?? L / 2)); const h = (op.w || 0) / 2;
  const c = [A[0] + u[0] * t, A[1] + u[1] * t];
  return { c, a: [c[0] - u[0] * h, c[1] - u[1] * h], b: [c[0] + u[0] * h, c[1] + u[1] * h], u, n: inwardNormal(P, k), L };
}

/** Opening of the floor within tol of p (distance to its segment): id or null. */
export function openingAt(floor, p, tol) {
  let best = null, bd = tol;
  for (const o of floor.openings || []) {
    const room = floor.rooms.find((r) => r.id === o.room); if (!room) continue; const s = openingSegment(room, o); if (!s) continue;
    const d = projectOnSegment(s.a, s.b, p).d; if (d <= bd) { bd = d; best = o.id; }
  }
  return best;
}

/** Distance along edge `edge` of room for point p (projection, clamped): used to drag an opening along its wall. */
export function atOnEdge(room, edge, p) { const P = room.poly; return projectOnSegment(P[edge], P[(edge + 1) % P.length], p).t; }

/** Area of the intersection of two simple polygons (sum over their convex pieces). */
export function overlapArea(P, Q) {
  const bp = bbox(P), bq = bbox(Q);
  if (bp.x1 <= bq.x0 || bq.x1 <= bp.x0 || bp.y1 <= bq.y0 || bq.y1 <= bp.y0) return 0;
  let s = 0;
  for (const pc of convexPieces(P)) for (const qc of convexPieces(Q)) {
    const sg = signedArea(qc) > 0 ? 1 : -1; let rest = pc;
    for (let i = 0; i < qc.length && rest.length; i++) rest = clipHalf(rest, qc[i], qc[(i + 1) % qc.length], sg);
    if (rest.length) s += area(rest);
  }
  return s;
}

/** Ids of rooms of a floor that overlap another room of the same floor by more than minArea m². */
export function overlappingRooms(floor, minArea = 0.01) {
  const out = new Set(); const R = floor.rooms;
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    if (overlapArea(R[i].poly, R[j].poly) > minArea) { out.add(R[i].id); out.add(R[j].id); }
  }
  return out;
}

/** Area of a room plus its extra pieces (partOf). */
export function groupArea(floor, id) {
  return floor.rooms.reduce((s, r) => s + (r.id === id || r.partOf === id ? area(r.poly) : 0), 0);
}

/** {x, y, w, h} of an axis-aligned rectangle polygon, else null. */
export function rectOf(poly) {
  if (!isAxisRect(poly)) return null; const b = bbox(poly);
  return { x: r2(b.x0), y: r2(b.y0), w: r2(b.w), h: r2(b.h) };
}

/** The same corners, in the same order, moved to rectangle {x, y, w, h}: each corner keeps its side (min or max x/y). */
export function rectPolyLike(poly, rect) {
  const b = bbox(poly); const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  return poly.map(([x, y]) => [r2(x < mx ? rect.x : rect.x + rect.w), r2(y < my ? rect.y : rect.y + rect.h)]);
}

/** Ids of rooms (other than exceptId) lying wholly inside box {x, y, w, h} (± tol). */
export function roomsInsideBox(floor, box, exceptId, tol = 0.011) {
  return floor.rooms.filter((r) => r.id !== exceptId && r.poly.every(([x, y]) => x >= box.x - tol && x <= box.x + box.w + tol && y >= box.y - tol && y <= box.y + box.h + tol)).map((r) => r.id);
}

/** View that shows box {x0, y0, x1, y1} in a W × H px area with pad metres around it: {scale (px per m), cx, cy}. */
export function fitView(box, W, H, pad = 1, limits = { min: 2, max: 400 }, inset = null) {
  if (!box || !(W > 0) || !(H > 0)) return { scale: 40, cx: 6, cy: 6 };
  // inset {top, right, bottom, left} px: screen edges covered by floating controls; the box fits in what is left
  const I = { top: 0, right: 0, bottom: 0, left: 0, ...(inset || {}) };
  const aw = Math.max(W * 0.4, W - I.left - I.right), ah = Math.max(H * 0.4, H - I.top - I.bottom);
  const bw = Math.max(1, box.x1 - box.x0) + 2 * pad, bh = Math.max(1, box.y1 - box.y0) + 2 * pad;
  const scale = Math.max(limits.min, Math.min(limits.max, Math.min(aw / bw, ah / bh)));
  // the box centre goes to the centre of the free area, not of the whole view
  const dx = (I.left - I.right) / 2, dy = (I.top - I.bottom) / 2;
  return { scale, cx: (box.x0 + box.x1) / 2 - dx / scale, cy: (box.y0 + box.y1) / 2 - dy / scale };
}

/** Zoom by factor keeping plan point p where it is on screen. */
export function zoomAt(view, p, factor, limits = { min: 2, max: 400 }) {
  const scale = Math.max(limits.min, Math.min(limits.max, view.scale * factor)); const k = view.scale / scale;
  return { scale, cx: p[0] - (p[0] - view.cx) * k, cy: p[1] - (p[1] - view.cy) * k };
}

/** Step lines of a straight stair: one line across the short side every `tread` m along the long side of the
 *  polygon's bounding box (the caller clips them to the polygon). Returns [[[x1, y1], [x2, y2]], …]. */
export function straightStairLines(poly, tread = 0.28) {
  const b = bbox(poly); const along = b.w >= b.h; const Lg = along ? b.w : b.h; const n = Math.max(2, Math.round(Lg / tread)); const step = Lg / n; const out = [];
  for (let i = 1; i < n; i++) {
    const s = (along ? b.x0 : b.y0) + step * i;
    out.push(along ? [[s, b.y0], [s, b.y1]] : [[b.x0, s], [b.x1, s]]);
  }
  return out;
}

/** Box of a floor's rooms and its underlay image (if its pixel size is known): {x0, y0, x1, y1} or null. */
export function contentBox(floor, underlaySize = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of floor.rooms) for (const [x, y] of r.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const u = floor.underlay;
  if (u && underlaySize && u.pxPerM > 0) {
    const ux = +u.dx || 0, uy = +u.dy || 0;
    x0 = Math.min(x0, ux); y0 = Math.min(y0, uy); x1 = Math.max(x1, ux + underlaySize.w / u.pxPerM); y1 = Math.max(y1, uy + underlaySize.h / (u.pxPerMy || u.pxPerM));
  }
  return isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

/** Does a two-line room label (name, area) fit inside a room's box at font size fs (plan metres)?
 *  Text width is estimated at 0.6 em per character (a safe average for Arabic and Latin UI fonts).
 *  Returns {k, show}: k = font scale to use (shrunk down to minK); show = false when even minK does not fit,
 *  so the label is hidden and shown only on hover or selection (review of Phase 2, point 5). */
export function labelFit(name, areaText, box, fs, minK = 0.7) {
  const w = Math.max(String(name || '').length, String(areaText || '').length, 1) * 0.6 * fs, h = 2.5 * fs;
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0; const room = Math.min((bw * 0.92) / w, (bh * 0.92) / h);
  if (room >= 1) return { k: 1, show: true };
  if (room >= minK) return { k: room, show: true };
  return { k: minK, show: false };
}
