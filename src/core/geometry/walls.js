// Wall engine: walls are derived from room outlines (polygons). Ported from B v2.8 `buildWalls`, extended with
// A's ground-level open spaces (`type:"open"`: open garage/garden/courtyard, bounded by fences) and the outer
// wall of a light well (A's `shaftEdges`).
//
// Rule (B): every room edge is split where a collinear, opposite-facing edge of another room overlaps it. A shared
// piece is an interior wall, an unshared piece is exterior. Then each piece is typed by what lies on its two sides.
// Pieces on one line with the same type and the same pair of rooms are merged into runs.
//
// Rooms that overlap a little (a plan read from a photo often does, by 5–15 cm) have two parallel, opposite-facing
// edges a few centimetres apart instead of one shared line. Up to wall.overlapSnap apart they count as one shared
// wall, on the line of the larger room's edge (the smaller room's edge gives no wall there), and the short ends of
// the smaller room's side walls that poke into the larger room are dropped. Without this each edge became an outside
// wall: two walls a few cm apart, one of them across any door or stair opening in the other.

import { r2, r6, EPS, inPoly, signedArea } from './polygon.js';
import { val } from '../assumptions/registry.js';

/** Group id of a room: its parent's id for an extra piece (`partOf`), else its own id. */
export function groupId(floor, room) {
  if (room.partOf != null && floor.rooms.some((q) => q.id === room.partOf)) return room.partOf;
  return room.id;
}

const HALL_KINDS = new Set(['living', 'corridor', 'lobby']);

/**
 * @param {{rooms:Array<{id:string,type:string,kind?:string,poly:number[][],partOf?:string,stair?:object}>}} floor
 * @returns {Array<Run>} runs: {key,x1,y1,x2,y2,len,dir:'h'|'v'|'d',ext,shaft,shaftOuter,parapet,fence,rail,open,rooms:[a,b|null],nrm:[nx,ny]}
 *   nrm is the unit normal pointing away from rooms[0] (outward for exterior walls).
 * @param opts.snap small-overlap distance (m); default wall.overlapSnap; 0 = B's rule exactly (two walls)
 */
export function buildWalls(floor, opts = {}) {
  const typeOf = new Map(), kindOf = new Map(), railed = new Set();
  for (const r of floor.rooms) { if (r.partOf != null) continue; typeOf.set(r.id, r.type || 'room'); kindOf.set(r.id, r.kind || 'other'); if (r.rail === true) railed.add(r.id); }
  // 1. every room edge with its inward normal (toward its own room)
  const E = [];
  for (const r of floor.rooms) {
    const g = groupId(floor, r); const P = r.poly;
    const openEdge = r.stair && r.stair.style === 'curved' ? (r.stair.openEdge ?? P.length - 1) : -1;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < EPS) continue;
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len; let nx = -uy, ny = ux;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!inPoly(P, mx + nx * 1e-3, my + ny * 1e-3)) { nx = -nx; ny = -ny; }
      E.push({ ax: a[0], ay: a[1], len, ux, uy, nx, ny, g, open: i === openEdge });
    }
  }
  // 2. split each edge where collinear opposite-facing edges of other rooms overlap it; an edge up to `snap` inside
  //    the other room (a small overlap) counts too, the wall going on the larger room's line
  const snap = opts.snap ?? val('wall.overlapSnap'); const areaOf = new Map();
  for (const r of floor.rooms) { const g = groupId(floor, r); areaOf.set(g, (areaOf.get(g) || 0) + Math.abs(signedArea(r.poly))); }
  const keeps = (e, f) => { const a = areaOf.get(e.g), b = areaOf.get(f.g); return Math.abs(a - b) > 1e-9 ? a > b : String(e.g) < String(f.g); };
  const pieces = [], seen = new Set(), snapped = new Map(); // snapped: smaller room's group -> larger room's groups
  for (const e of E) {
    const ov = [];
    for (const f of E) {
      if (f === e) continue;
      if (Math.abs(e.ux * f.uy - e.uy * f.ux) > 1e-6) continue;
      if (e.nx * f.nx + e.ny * f.ny >= 0) continue;
      const d = (f.ax - e.ax) * e.nx + (f.ay - e.ay) * e.ny; // > 0: f lies inside e's room
      const near = Math.abs(d) > 1e-5; if (near && (!(snap > 0) || d < 0 || d > snap + 1e-9 || f.g === e.g)) continue;
      const t1 = (f.ax - e.ax) * e.ux + (f.ay - e.ay) * e.uy, t2 = t1 + f.len * (f.ux * e.ux + f.uy * e.uy);
      const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(e.len, Math.max(t1, t2)); if (!(hi - lo > EPS)) continue;
      if (!near) ov.push([lo, hi, f.g, f.open, 0]);
      else if (keeps(e, f)) ov.push([lo, hi, f.g, f.open, d]);
      else { ov.push([lo, hi, e.g, false, -1]); if (!snapped.has(e.g)) snapped.set(e.g, new Map()); snapped.get(e.g).set(f.g, d); }
    }
    ov.sort((a, b) => (a[4] === 0 ? 0 : 1) - (b[4] === 0 ? 0 : 1)); // an exact shared line first
    const bp = [0, e.len, ...ov.flatMap((o) => [o[0], o[1]])].sort((a, b) => a - b); const ts = [];
    for (const t of bp) if (!ts.length || t - ts[ts.length - 1] > EPS) ts.push(t);
    for (let k = 0; k + 1 < ts.length; k++) {
      const t0 = ts[k], t1 = ts[k + 1], tm = (t0 + t1) / 2; const o = ov.find((o) => tm > o[0] && tm < o[1]); const other = o ? o[2] : undefined;
      if (other === e.g) continue; // between two pieces of one room: no wall
      let x1 = r6(r2(e.ax + e.ux * t0)), y1 = r6(r2(e.ay + e.uy * t0)), x2 = r6(r2(e.ax + e.ux * t1)), y2 = r6(r2(e.ay + e.uy * t1));
      if (Math.hypot(x2 - x1, y2 - y1) < EPS) continue;
      const dir = Math.abs(y1 - y2) < 1e-9 ? 'h' : Math.abs(x1 - x2) < 1e-9 ? 'v' : 'd';
      const flip = dir === 'h' ? x1 > x2 : dir === 'v' ? y1 > y2 : (x1 > x2 || (x1 === x2 && y1 > y2));
      if (flip) { [x1, x2] = [x2, x1]; [y1, y2] = [y2, y1]; }
      const sk = x1 + ',' + y1 + '-' + x2 + ',' + y2 + '|' + [e.g, other ?? 'out'].sort().join('|'); if (seen.has(sk)) continue; seen.add(sk);
      pieces.push({ x1, y1, x2, y2, dir, A: e.g, B: other, nx: e.nx, ny: e.ny, open: e.open || !!(o && o[3]), snapD: o && o[4] > 0 ? o[4] : 0 });
    }
  }
  // the ends of a smaller room's side walls inside the larger room it overlaps a little: no wall
  if (snapped.size) {
    const polys = new Map(); for (const r of floor.rooms) { const g = groupId(floor, r); if (!polys.has(g)) polys.set(g, []); polys.get(g).push(r.poly); }
    for (let i = pieces.length - 1; i >= 0; i--) {
      const pc = pieces[i]; const big = snapped.get(pc.A); if (!big || Math.hypot(pc.x2 - pc.x1, pc.y2 - pc.y1) > snap + 1e-6) continue;
      const mx = (pc.x1 + pc.x2) / 2, my = (pc.y1 + pc.y2) / 2;
      if ([...big.keys()].some((g) => (polys.get(g) || []).some((P) => inPoly(P, mx, my)))) pieces.splice(i, 1);
    }
  }
  // 3. wall kind by what lies on each side
  const edges = [];
  const OPENAIR = new Set(['shaft', 'open', 'terrace']);
  for (const pc of pieces) {
    const id = pc.A, other = pc.B;
    const tA = typeOf.get(id) || 'room', tB = other === undefined ? 'out' : (typeOf.get(other) || 'room');
    const w = { ext: false, shaft: false, shaftOuter: false, parapet: false, fence: false, rail: false, open: false };
    let pair = [id, other ?? null];
    if (tA === 'terrace' && tB === 'terrace') continue;
    if (tA === 'shaft' && tB === 'shaft') continue; // one well drawn in two pieces (B v2.7)
    if (tA === 'open' && tB === 'open') continue; // garage next to garden: one open space (A)
    if ((tA === 'open' && tB === 'shaft') || (tA === 'shaft' && tB === 'open')) {
      // A: a light well is not a cell, so the open space's edge toward it is a fence (parapet upstairs) owned by the open space
      const opId = tA === 'open' ? id : other; w.ext = true; w.fence = true; pair = [opId, null];
      const own = opId === id; edges.push({ x1: pc.x1, y1: pc.y1, x2: pc.x2, y2: pc.y2, dir: pc.dir, rooms: pair, nrm: [r6(own ? -pc.nx : pc.nx), r6(own ? -pc.ny : pc.ny)], ...w });
      continue;
    }
    if (pc.open && tB !== 'out') { w.rail = true; pair = tA === 'stairs' ? [other, id] : [id, other]; }
    else if (tB === 'out') {
      w.ext = true;
      if (tA === 'terrace') { if (railed.has(id)) w.rail = true; else w.parapet = true; } // a balcony with a railing: see-through bars
      else if (tA === 'open') w.fence = true;
      else if (tA === 'shaft') w.shaftOuter = true; // the neighbour/back wall that closes the well
    } else if (tA === 'terrace' || tB === 'terrace') {
      const tId = tA === 'terrace' ? id : other, oId = tA === 'terrace' ? other : id, oT = tA === 'terrace' ? tB : tA;
      w.ext = true; if (oT === 'shaft' || oT === 'open') { if (railed.has(tId)) w.rail = true; else w.parapet = true; pair = [tId, oId]; } else { pair = [oId, tId]; w.open = true; }
    } else if (tA === 'open' || tB === 'open') {
      const oId = tA === 'open' ? other : id, opId = tA === 'open' ? id : other; w.ext = true; w.open = true; pair = [oId, opId];
    } else if (tA === 'shaft' || tB === 'shaft') {
      w.ext = true; w.shaft = true; pair = tA === 'shaft' ? [other, id] : [id, other];
    } else if (tA === 'void' || tB === 'void') {
      if (tA === 'void' && tB === 'void') continue;
      const vId = tA === 'void' ? id : other, oId = tA === 'void' ? other : id;
      if (HALL_KINDS.has(kindOf.get(oId))) { w.rail = true; pair = [oId, vId]; }
    }
    const own = pair[0] === id; const nrm = [r6(own ? -pc.nx : pc.nx), r6(own ? -pc.ny : pc.ny)];
    const ed = { x1: pc.x1, y1: pc.y1, x2: pc.x2, y2: pc.y2, dir: pc.dir, rooms: pair, nrm, ...w };
    if (pc.snapD) ed.snap = { g: pc.B, d: pc.snapD }; // the smaller room's edge is d behind this line, inside it
    edges.push(ed);
  }
  // 4. merge contiguous or overlapping pieces on one line with the same kind and pair (two rooms that overlap a
  //    little split a shared edge differently from each side; the pieces then overlap instead of meeting end to end)
  const runs = [], byLine = new Map();
  for (const e of edges) {
    let line;
    if (e.dir === 'h') line = 'h:' + e.y1; else if (e.dir === 'v') line = 'v:' + e.x1;
    else { const L = Math.hypot(e.x2 - e.x1, e.y2 - e.y1), ux = (e.x2 - e.x1) / L, uy = (e.y2 - e.y1) / L; line = 'd:' + ux.toFixed(5) + ',' + uy.toFixed(5) + ':' + (ux * e.y1 - uy * e.x1).toFixed(4); }
    const flags = ['ext', 'shaft', 'shaftOuter', 'parapet', 'fence', 'rail', 'open'].map((k) => (e[k] ? 1 : 0)).join('');
    // a plain wall between two rooms is one list whichever room's edge gave it: pieces cut differently from the two
    // sides (a third room overlapping one of them) then merge into one run instead of two walls on one line
    const plain = snap > 0 && e.rooms[1] != null && flags === '0000000';
    const lk = line + ':' + flags + ':' + [e.rooms[0], e.rooms[1]].map(String).sort().join('|') + ':' + (plain ? 'both' : e.nrm.join(','));
    if (!byLine.has(lk)) byLine.set(lk, []); byLine.get(lk).push(e);
  }
  for (const list of byLine.values()) {
    const L0 = list[0]; const ux = L0.x2 - L0.x1, uy = L0.y2 - L0.y1; const t = (e) => e.x1 * ux + e.y1 * uy;
    list.sort((a, b) => t(a) - t(b)); let c = null;
    for (const e of list) {
      if (c && t(e) <= t({ x1: c.x2, y1: c.y2 }) + 1e-6) { if (t({ x1: e.x2, y1: e.y2 }) > t({ x1: c.x2, y1: c.y2 })) { c.x2 = e.x2; c.y2 = e.y2; } }
      else { c = { ...e, rooms: [...e.rooms], nrm: [...e.nrm] }; runs.push(c); }
    }
  }
  for (const r of runs) { r.len = Math.hypot(r.x2 - r.x1, r.y2 - r.y1); r.key = r.dir + ':' + r.x1 + ',' + r.y1 + '-' + r.x2 + ',' + r.y2; }
  runs.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return runs;
}

/** Compass azimuth (deg from north, clockwise) of an outward plan normal, given the plan's north angle. Same as A and B. */
export function azimuthOf(nx, ny, north = 0) {
  const screenAz = (Math.atan2(nx, -ny) * 180 / Math.PI + 360) % 360;
  return (screenAz - north + 360) % 360;
}

/** Bounding box of the built footprint of a floor (rooms except light wells), as A's floorBox (A includes wells; see note). */
export function floorBox(floor, { includeShafts = true } = {}) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of floor.rooms) { if (!includeShafts && r.type === 'shaft') continue; for (const [x, y] of r.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
  return isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

/** Which plan side (N/S/E/W = top/bottom/right/left of the drawing) an axis-aligned run lies on, if it lies on the box edge. */
export function boxSide(run, box) {
  if (!box) return null; const e = 1e-6;
  if (run.dir === 'h') { if (Math.abs(run.y1 - box.y0) < e) return 'N'; if (Math.abs(run.y1 - box.y1) < e) return 'S'; }
  if (run.dir === 'v') { if (Math.abs(run.x1 - box.x0) < e) return 'W'; if (Math.abs(run.x1 - box.x1) < e) return 'E'; }
  return null;
}

/** Mark exterior runs that lie on a party (neighbour) side of the building box. A's rule (`isParty`). */
export function markParty(runs, floor, partySides) {
  const box = floorBox(floor, { includeShafts: false }); const P = new Set(partySides || []);
  for (const r of runs) r.party = !!(r.ext && !r.fence && P.has(boxSide(r, box)));
  return runs;
}
