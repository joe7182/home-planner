// Pure edit operations on a v4 project (Phase 2 editor). Every op returns a NEW project (the input is never changed),
// so the store can keep old versions for undo without copying. Coordinates are metres, stored to 0.01 m (r2).
// Openings stay attached to their room by edge index + distance; ops that add or remove polygon corners re-attach
// them to the right edge at the same place on the wall. An op throws OpError for impossible requests; the store also
// runs validateProject on the result and refuses anything invalid.
import { r2, rectPoly, bbox } from '../geometry/polygon.js';
import { emptyProject, normNorth, dropUnplaceable } from './common.js';
import { floorBox } from '../geometry/walls.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { TYPES, ROLE_KINDS, OPEN_SPACE_KINDS } from './kinds.js';

export class OpError extends Error { constructor(code, detail = '') { super(code + (detail ? ': ' + detail : '')); this.code = code; } }

const clone = (p) => (typeof structuredClone === 'function' ? structuredClone(p) : JSON.parse(JSON.stringify(p)));
const nz = (v) => (v === 0 ? 0 : v); // no -0 in saved coordinates
const pt = (q) => [nz(r2(+q[0])), nz(r2(+q[1]))];
const floorOf = (p, fi) => { const F = p.floors[fi]; if (!F) throw new OpError('no-floor', String(fi)); return F; };
const roomOf = (F, id) => { const r = F.rooms.find((q) => q.id === id); if (!r) throw new OpError('no-room', id); return r; };
const opOf = (F, id) => { const o = (F.openings || []).find((q) => q.id === id); if (!o) throw new OpError('no-opening', id); return o; };
const edgeLen = (P, k) => { const a = P[k], b = P[(k + 1) % P.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };

/** Next free id with a prefix ('f', 'r', 'o'), unique in the whole project. */
export function nextId(p, prefix) {
  let n = 0; const see = (id) => { const m = typeof id === 'string' && id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length)) ? +id.slice(prefix.length) : -1; if (m >= n) n = m + 1; };
  for (const F of p.floors) { see(F.id); for (const r of F.rooms) see(r.id); for (const o of F.openings || []) see(o.id); }
  return prefix + n;
}

/** A new empty project with one floor. Names are user data (the UI passes them in its language). */
export function newProject({ name = '', floorName = '', wallH = 3 } = {}) {
  const p = emptyProject(); p.meta.name = name; p.wallH = wallH; p.floors.push({ id: 'f0', name: floorName, rooms: [], openings: [] });
  return p;
}

// ---------------------------------------------------------------- project-level fields
const TOP = new Set(['street', 'party', 'fences', 'wallH', 'site', 'climate', 'prices', 'pv', 'style', 'electrical', 'calc', 'ampere']);
/** Set top-level fields: street, party, fences, wallH, site, climate, … ; north via {north}; name/notes via {name, notes}. */
export function setProject(p, patch) {
  const q = clone(p);
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'north') q.orientation = { ...(q.orientation || {}), north: normNorth(+v) };
    else if (k === 'name' || k === 'notes') q.meta = { ...q.meta, [k]: String(v) };
    else if (k === 'facade') { if (!['plan-only', 'elevations', 'checked'].includes(v)) throw new OpError('bad-field', k); q.meta = { ...q.meta, facade: v }; }
    else if (TOP.has(k)) q[k] = clone(v);
    else throw new OpError('bad-field', k);
  }
  return q;
}

/** Change (value) or reset (undefined) one assumption override. Overrides are the only assumption values stored. */
export function setAssumption(p, key, value) {
  const q = clone(p); q.assumptions = { ...(q.assumptions || {}) };
  if (value === undefined) delete q.assumptions[key]; else q.assumptions[key] = value;
  return q;
}

// ---------------------------------------------------------------- electrical points and furniture (Phase 7)
/** Keep a point where the user put it: {face, offset, z} (offset along its wall face, m; height above floor, m).
 *  null removes the user's edit (the rules place it again). */
export function setPointEdit(p, id, e) {
  const q = clone(p); const E = { ...(q.electrical || {}) }; const P = { ...(E.points || {}) };
  if (e == null) delete P[id]; else P[id] = { face: String(e.face), offset: Math.round(+e.offset * 100) / 100, ...(e.z != null ? { z: Math.round(+e.z * 100) / 100 } : {}) };
  if (Object.keys(P).length) E.points = P; else delete E.points;
  if (Object.keys(E).length) q.electrical = E; else delete q.electrical;
  return q;
}
/** Work a light (or strip) from another switch: its id → the switch's id; null: back to the tool's convention. */
export function setLightSwitch(p, lightId, switchId) {
  const q = clone(p); const E = { ...(q.electrical || {}) }; const M = { ...(E.lightSwitch || {}) };
  if (switchId == null) delete M[lightId]; else M[lightId] = String(switchId);
  if (Object.keys(M).length) E.lightSwitch = M; else delete E.lightSwitch;
  if (Object.keys(E).length) q.electrical = E; else delete q.electrical;
  return q;
}
/** Move a proposed piece of furniture (bed, TV, wardrobe, worktop, shower tray): {face, offset}; null: back to the proposal. */
export function setFurniture(p, key, e) {
  const q = clone(p); const E = { ...(q.electrical || {}) }; const P = { ...(E.furniture || {}) };
  if (e == null) delete P[key]; else P[key] = { face: String(e.face), offset: Math.round(+e.offset * 100) / 100 };
  if (Object.keys(P).length) E.furniture = P; else delete E.furniture;
  if (Object.keys(E).length) q.electrical = E; else delete q.electrical;
  return q;
}

// ---------------------------------------------------------------- floors
export function addFloor(p, { name = '', copyFrom = null } = {}) {
  const q = clone(p); const id = nextId(q, 'f');
  const F = { id, name, rooms: [], openings: [] };
  if (copyFrom != null) {
    const src = floorOf(q, copyFrom); const map = new Map(); let n = +nextId(q, 'r').slice(1), m = +nextId(q, 'o').slice(1);
    for (const r of src.rooms) map.set(r.id, 'r' + (n++));
    F.rooms = src.rooms.map((r) => { const c = clone(r); c.id = map.get(r.id); if (c.partOf != null) c.partOf = map.get(c.partOf); if (c.fromStair != null) c.fromStair = map.get(c.fromStair); return c; });
    F.openings = (src.openings || []).map((o) => ({ ...clone(o), id: 'o' + (m++), room: map.get(o.room) }));
  }
  q.floors.push(F); return { project: q, id, index: q.floors.length - 1 };
}
export function removeFloor(p, fi) {
  if (p.floors.length < 2) throw new OpError('last-floor'); floorOf(p, fi);
  const q = clone(p); q.floors.splice(fi, 1); return q;
}
export function renameFloor(p, fi, name) { const q = clone(p); floorOf(q, fi).name = String(name); return q; }
/** This floor's own wall height (m), or null for the house's (project.wallH). */
export function setFloorHeight(p, fi, h) { const q = clone(p); const F = floorOf(q, fi); if (h == null) delete F.h; else { if (!(h >= 2 && h <= 8)) throw new OpError('bad-number'); F.h = r2(h); } return q; }
/** Things outside the rooms on this floor (slatted screens, outside stairs): the whole list, replaced. Empty: none. */
export function setExtras(p, fi, list) { const q = clone(p); const F = floorOf(q, fi); if (!list || !list.length) delete F.extras; else F.extras = clone(list); return q; }
export function setUnderlay(p, fi, underlay) {
  const q = clone(p); const F = floorOf(q, fi); if (underlay == null) delete F.underlay; else F.underlay = clone(underlay); return q;
}

// ---------------------------------------------------------------- rooms
function normaliseRoom(r) {
  if (!TYPES.includes(r.type)) throw new OpError('bad-type', r.type);
  if (r.type === 'stairs') { r.kind = 'stairs'; if (!r.stair) r.stair = { style: 'straight' }; }
  else { if (r.type !== 'room' && !(r.type === 'open' && OPEN_SPACE_KINDS.includes(r.kind))) delete r.kind; delete r.stair; } // an open space keeps pool, deck, lawn or planting
  if (r.type === 'room' && (!r.kind || r.kind === 'stairs')) r.kind = 'other';
  if (r.role != null && !(ROLE_KINDS[r.role] || []).includes(r.kind)) delete r.role;
  if (r.partOf == null) delete r.partOf;
  return r;
}

/** Add a room. room = {name, type?, kind?, role?, poly} (or {x,y,w,h} for a rectangle). Returns {project, id}. */
export function addRoom(p, fi, room) {
  const q = clone(p); const F = floorOf(q, fi); const id = nextId(q, 'r');
  const poly = (room.poly ? room.poly : rectPoly(r2(room.x), r2(room.y), r2(room.w), r2(room.h))).map(pt);
  if (poly.length < 3) throw new OpError('poly-too-small');
  const r = normaliseRoom({ id, name: String(room.name ?? ''), type: room.type || 'room', kind: room.kind, role: room.role, poly, ...(room.partOf ? { partOf: room.partOf } : {}), ...(room.fromStair ? { fromStair: room.fromStair } : {}), ...(room.stair ? { stair: clone(room.stair) } : {}), ...(room.thermal ? { thermal: clone(room.thermal) } : {}) });
  if (r.partOf != null) { const par = roomOf(F, r.partOf); if (par.partOf != null) throw new OpError('part-of-part'); r.type = par.type; if (par.kind) r.kind = par.kind; else delete r.kind; }
  if (r.fromStair != null && roomOf(F, r.fromStair).type !== 'stairs') throw new OpError('from-stair-not-stairs');
  F.rooms.push(r); return { project: q, id };
}

const ROOM_FIELDS = new Set(['name', 'type', 'kind', 'role', 'thermal', 'stair', 'partOf', 'rail', 'cover']);
/** Change room fields (not the polygon: use the vertex ops). A part keeps the type and kind of its main room. */
export function updateRoom(p, fi, id, patch) {
  const q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, id);
  for (const [k, v] of Object.entries(patch)) { if (!ROOM_FIELDS.has(k)) throw new OpError('bad-field', k); if (v === undefined || v === null) delete r[k]; else r[k] = clone(v); }
  if (r.partOf != null) { const par = roomOf(F, r.partOf); if (par.id === r.id || par.partOf != null) throw new OpError('bad-part'); if (F.rooms.some((x) => x.partOf === r.id)) throw new OpError('has-parts'); r.type = par.type; if (par.kind) r.kind = par.kind; else delete r.kind; }
  if (r.type !== 'terrace') { delete r.rail; delete r.cover; } // railings and a cover belong to a terrace or balcony
  normaliseRoom(r);
  for (const c of F.rooms) if (c.partOf === r.id) { c.type = r.type; if (r.kind) c.kind = r.kind; else delete c.kind; normaliseRoom(c); } // parts follow
  return q;
}

/** Delete rooms with their parts and their openings. */
export function deleteRooms(p, fi, ids) {
  const q = clone(p); const F = floorOf(q, fi); const gone = new Set(ids);
  for (const id of ids) roomOf(F, id);
  for (const r of F.rooms) if (gone.has(r.partOf)) gone.add(r.id);
  F.rooms = F.rooms.filter((r) => !gone.has(r.id));
  for (const r of F.rooms) if (gone.has(r.fromStair)) delete r.fromStair;
  F.openings = (F.openings || []).filter((o) => !gone.has(o.room));
  return q;
}

/** Move rooms (and their parts) by dx, dy. Openings move with their walls (they are stored relative to the room). */
export function moveRooms(p, fi, ids, dx, dy) {
  const q = clone(p); const F = floorOf(q, fi); const sel = new Set(ids);
  for (const id of ids) roomOf(F, id);
  for (const r of F.rooms) if (sel.has(r.partOf)) sel.add(r.id);
  for (const r of F.rooms) if (sel.has(r.id)) r.poly = r.poly.map(([x, y]) => pt([x + dx, y + dy]));
  return q;
}

// ---------------------------------------------------------------- polygon corners, with openings re-attached
const proj = (a, b, P) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return L < 1e-9 ? 0 : ((P[0] - a[0]) * (b[0] - a[0]) + (P[1] - a[1]) * (b[1] - a[1])) / L; };
const absPoint = (poly, o) => { const a = poly[o.edge], b = poly[(o.edge + 1) % poly.length]; const L = edgeLen(poly, o.edge); const t = L < 1e-9 ? 0 : Math.max(0, Math.min(L, o.at)); return [a[0] + (b[0] - a[0]) / L * t, a[1] + (b[1] - a[1]) / L * t]; };
/** Re-attach a room's openings after its polygon changed. edgeFor(oldEdge, point) → new edge index. at is clamped so the
 *  opening stays on its wall (centre between w/2 and L − w/2 when the wall is long enough). */
function reattach(F, room, oldPoly, edgeFor) {
  for (const o of F.openings || []) {
    if (o.room !== room.id) continue;
    const P = absPoint(oldPoly, o); const k = edgeFor(o.edge, P); const a = room.poly[k], b = room.poly[(k + 1) % room.poly.length];
    const L = edgeLen(room.poly, k); o.edge = k; const t = proj(a, b, P);
    o.at = r2(L >= o.w ? Math.max(o.w / 2, Math.min(L - o.w / 2, t)) : L / 2);
  }
}

/** Reshape a stair (straight ↔ curved, or another open side). The stair keeps its id; openings on it move to the
 *  nearest wall of the new outline at the same place; the old closets behind it (fromStair) are replaced by
 *  `leftovers` [{name, kind, poly}], linked with fromStair. */
export function setStairShape(p, fi, id, { poly, stair, leftovers = [] }) {
  let q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, id);
  if (r.type !== 'stairs') throw new OpError('not-stairs', id);
  if (!Array.isArray(poly) || poly.length < 3) throw new OpError('poly-too-small');
  const old = r.poly.map((v) => v.slice()); r.poly = poly.map(pt); r.stair = clone(stair);
  reattach(F, r, old, (e, P) => nearestEdge(r.poly, P));
  const gone = F.rooms.filter((x) => x.fromStair === id).map((x) => x.id);
  if (gone.length) q = deleteRooms(q, fi, gone);
  for (const L of leftovers) q = addRoom(q, fi, { name: L.name, type: 'room', kind: L.kind || 'service', poly: L.poly, fromStair: id }).project;
  return q;
}
function nearestEdge(poly, P) {
  let best = 0, bd = Infinity;
  for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; const L = edgeLen(poly, k); const t = Math.max(0, Math.min(L, proj(a, b, P))); const x = a[0] + (L ? (b[0] - a[0]) / L * t : 0), y = a[1] + (L ? (b[1] - a[1]) / L * t : 0); const d = Math.hypot(P[0] - x, P[1] - y); if (d < bd - 1e-9) { bd = d; best = k; } }
  return best;
}

/** Move one corner. Edge indices do not change; openings keep their distance from the edge start, clamped. */
export function moveVertex(p, fi, id, k, xy) {
  const q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, id); if (!r.poly[k]) throw new OpError('no-vertex', String(k));
  const old = r.poly.map((v) => v.slice()); r.poly[k] = pt(xy);
  reattach(F, r, old, (e) => e); return q;
}

/** Replace a room's outline with one of the SAME number of corners (numeric edit of a rectangle, rotate, mirror).
 *  Edge indices are kept; openings keep their place along each edge, clamped. */
export function setRoomPoly(p, fi, id, poly) {
  const q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, id);
  if (!Array.isArray(poly) || poly.length !== r.poly.length) throw new OpError('corner-count-changed');
  const old = r.poly.map((v) => v.slice()); r.poly = poly.map(pt);
  for (const o of F.openings || []) if (o.room === r.id) { const L = edgeLen(r.poly, o.edge), Lo = edgeLen(old, o.edge); const t = Lo > 1e-9 ? o.at / Lo * L : L / 2; o.at = r2(L >= o.w ? Math.max(o.w / 2, Math.min(L - o.w / 2, t)) : L / 2); }
  return q;
}

/** Add a corner after corner k (on edge k → k+1). Openings on edge k go to the half they lie on. */
export function insertVertex(p, fi, id, k, xy) {
  const q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, id); const n = r.poly.length; if (!(k >= 0 && k < n)) throw new OpError('no-edge', String(k));
  const old = r.poly.map((v) => v.slice()); const v = pt(xy);
  const s = proj(old[k], old[(k + 1) % n], v);
  r.poly.splice(k + 1, 0, v);
  reattach(F, r, old, (e, P) => (e < k ? e : e > k ? e + 1 : (proj(old[k], old[(k + 1) % n], P) <= s ? k : k + 1)));
  return q;
}

/** Remove corner k (needs ≥ 4 corners). The two edges at k become one; openings on them move onto it. */
export function deleteVertex(p, fi, id, k) {
  const q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, id); const n = r.poly.length;
  if (n <= 3) throw new OpError('min-3-corners'); if (!(k >= 0 && k < n)) throw new OpError('no-vertex', String(k));
  const old = r.poly.map((v) => v.slice()); r.poly.splice(k, 1);
  // old edge e (old[e] → old[e+1]); new polygon drops old[k]. Old edges k-1 and k merge into new edge (k-1+n-1)%(n-1).
  const merged = (k - 1 + n) % n; const newIdx = (e) => (e === merged || e === k ? (k === 0 ? n - 2 : k - 1) : e > k ? e - 1 : e);
  reattach(F, r, old, (e) => newIdx(e)); return q;
}

/** Cut corner k by d metres along both edges (B's cut-corner tool): corner k becomes two corners. */
export function cutCorner(p, fi, id, k, d) {
  const F0 = floorOf(p, fi); const r0 = roomOf(F0, id); const n = r0.poly.length;
  const V = r0.poly[k], A = r0.poly[(k - 1 + n) % n], B = r0.poly[(k + 1) % n];
  const la = Math.hypot(A[0] - V[0], A[1] - V[1]), lb = Math.hypot(B[0] - V[0], B[1] - V[1]);
  if (!(d > 0) || d >= la || d >= lb) throw new OpError('cut-too-big');
  const pa = [V[0] + (A[0] - V[0]) / la * d, V[1] + (A[1] - V[1]) / la * d], pb = [V[0] + (B[0] - V[0]) / lb * d, V[1] + (B[1] - V[1]) / lb * d];
  let q = insertVertex(p, fi, id, (k - 1 + n) % n, pa); // new corner before k: k shifts by one unless k = 0
  const kk = k === 0 ? 0 : k + 1; q = insertVertex(q, fi, id, kk, pb); // after V
  return deleteVertex(q, fi, id, kk);
}

// ---------------------------------------------------------------- openings
const OP_FIELDS = new Set(['type', 'w', 'h', 'sill', 'swing', 'at', 'edge', 'room', 'glazing', 'rise']);
const OP_DEFAULT = { door: { w: 0.9, h: 2.1, sill: 0 }, opening: { w: 0.9, h: 2.1, sill: 0 }, window: { w: 1.2, h: 1.2, sill: 0.9 } }; // A and B defaults

/** Add an opening on edge `edge` of a room, centre `at` metres from the edge start. Returns {project, id}. */
export function addOpening(p, fi, o) {
  const q = clone(p); const F = floorOf(q, fi); const r = roomOf(F, o.room); const type = o.type || 'window';
  if (!OP_DEFAULT[type]) throw new OpError('bad-type', type);
  if (!(o.edge >= 0 && o.edge < r.poly.length)) throw new OpError('no-edge', String(o.edge));
  const d = OP_DEFAULT[type]; const L = edgeLen(r.poly, o.edge);
  const op = { id: nextId(q, 'o'), room: r.id, edge: o.edge, at: 0, type, w: r2(o.w ?? d.w), h: r2(o.h ?? d.h), sill: r2(o.sill ?? d.sill), ...(o.swing != null ? { swing: o.swing } : {}) };
  if (op.w > L + 1e-9) throw new OpError('wider-than-wall', `${op.w} > ${r2(L)}`);
  op.at = r2(Math.max(op.w / 2, Math.min(L - op.w / 2, o.at ?? L / 2)));
  F.openings = [...(F.openings || []), op]; return { project: q, id: op.id };
}
export function updateOpening(p, fi, id, patch) {
  const q = clone(p); const F = floorOf(q, fi); const o = opOf(F, id);
  for (const [k, v] of Object.entries(patch)) { if (!OP_FIELDS.has(k)) throw new OpError('bad-field', k); if (v == null) delete o[k]; else o[k] = typeof v === 'number' ? r2(v) : clone(v); }
  if (o.type !== 'window') delete o.rise; // only a window's glass goes through two floors
  const r = roomOf(F, o.room); if (!(o.edge >= 0 && o.edge < r.poly.length)) throw new OpError('no-edge', String(o.edge));
  const L = edgeLen(r.poly, o.edge); if (o.w > L + 1e-9) throw new OpError('wider-than-wall');
  o.at = r2(Math.max(o.w / 2, Math.min(L - o.w / 2, o.at))); return q;
}
export function deleteOpenings(p, fi, ids) { const q = clone(p); const F = floorOf(q, fi); const s = new Set(ids); F.openings = (F.openings || []).filter((o) => !s.has(o.id)); return q; }

/** Snap a value to a grid (0.5 / 0.25 / 0.1 / 0.05 m in the editor). */
export const snap = (v, g) => nz(g > 0 ? r2(Math.round(v / g) * g) : r2(v));

// ---------------------------------------------------------------- scale of a plan read from a photo (calculation 0.11.0)
/**
 * Set one real length of a plan whose sizes were estimated (no written dimensions): the whole plan is scaled by
 * k = real / current. `what`: 'width' | 'depth' (the ground floor's outline, outer faces) or 'room' (one side of room
 * `room` on floor `fi`, axis 'w' (x) or 'h' (y); with the plan's walls this is its CLEAR side, so
 * k = (real + the walls inside that side) / side, the walls keeping their thickness).
 * Scaled: room corners, curved-stair centre and radius, opening places and widths (read with the same guessed scale),
 * the background image, the place of points and furniture the user moved. Not scaled: heights (storey, sills, opening
 * heights: a plan view does not show them) and wall thicknesses (real sizes). An opening that no longer fits its wall
 * is shortened as on import. The scale is then marked confirmed. Undo: the store keeps the previous project.
 */
export function rescalePlan(p, { what, real, fi = 0, room = null, axis = 'w' } = {}) {
  if (!(+real > 0)) throw new OpError('bad-length', String(real));
  const F = floorOf(p, fi); let side, wallsIn = 0;
  if (what === 'width' || what === 'depth') { const b = floorBox(floorOf(p, 0)); if (!b) throw new OpError('empty-plan'); side = what === 'width' ? b.x1 - b.x0 : b.y1 - b.y0; }
  else if (what === 'room') {
    const r = roomOf(F, room); const b = bbox(r.poly); side = axis === 'h' ? b.y1 - b.y0 : b.x1 - b.x0;
    const T = planWalls(p); const c = T ? clearRooms(F, T).rooms.get(r.id).poly : null;
    if (c) { const cb = bbox(c); wallsIn = side - (axis === 'h' ? cb.y1 - cb.y0 : cb.x1 - cb.x0); }
  } else throw new OpError('bad-field', String(what));
  if (!(side > 0)) throw new OpError('empty-plan');
  const k = Math.round(((+real + wallsIn) / side) * 1e6) / 1e6;
  if (!(k >= 0.2 && k <= 5)) throw new OpError('bad-scale', String(k));
  const q = clone(p); const s = (v) => nz(r2(v * k));
  for (const G of q.floors) {
    for (const r of G.rooms) {
      r.poly = r.poly.map(([x, y]) => [s(x), s(y)]);
      if (r.stair && Array.isArray(r.stair.centre)) { r.stair.centre = r.stair.centre.map(s); if (r.stair.radius != null) r.stair.radius = s(r.stair.radius); }
      if (r.stair && r.stair.src) r.stair.src = { x: s(r.stair.src.x), y: s(r.stair.src.y), w: s(r.stair.src.w), h: s(r.stair.src.h) };
    }
    for (const o of G.openings || []) { if (o.at != null) o.at = s(o.at); o.w = s(o.w); }
    if (G.underlay) G.underlay = { ...G.underlay, pxPerM: G.underlay.pxPerM / k, dx: (G.underlay.dx || 0) * k, dy: (G.underlay.dy || 0) * k };
  }
  const E = q.electrical || {};
  for (const key of ['points', 'furniture']) if (E[key]) for (const e of Object.values(E[key])) if (e.offset != null) e.offset = s(e.offset);
  dropUnplaceable(q, { changes: [], skipped: [] });
  q.meta = { ...q.meta, scale: { ...(p.meta.scale || {}), estimated: false, confirmed: { what, real: +real, k, ...(what === 'room' ? { room, axis } : {}) } } };
  return q;
}
