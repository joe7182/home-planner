// Phase 7: where every electrical point goes on its wall. Pure geometry and rules, no drawing.
//
// A room's walls are taken as "faces": the collinear wall runs (geometry/walls.js) that bound one room group on one
// line, seen from inside the room. Every wall point gets a face, a distance along it measured from the face's LEFT end
// as seen standing in the room facing that wall, a reference it is dimensioned from (the nearest corner or door-frame
// edge; a switch always from the latch edge of its door) and a height above the finished floor. Lights are ceiling
// points, dimensioned from the room's left and top walls on the plan.
//
// The rules are registry values: elec.place.z (heights, estimate), elec.place.offsets and elec.place.underWindow
// (design-rule), elec.bathZones (BS 7671 Section 701, referenced, verify) and elec.furniture (sizes, estimate). Local
// practice and the electrician decide; every value is editable per project, and every point can be moved by the user
// (project.electrical.points). What a point must satisfy (`violations`, checked by the tests on every plan):
//   - it lies on its face, at least `cornerMin` from either end ('corner');
//   - it is outside every door, window and doorless opening on that face, by `openingClear` ('opening', 'window');
//     points of the types in elec.place.underWindow may sit under a window, below its sill;
//   - it is not behind a door leaf ('doorLeaf'): the stretch of wall one leaf width past the hinge, in the room the
//     door opens into;
//   - not behind a wardrobe, nor low behind a bed head or a worktop ('wardrobe', 'bed', 'worktop'); the points that
//     belong behind a worktop (worktop sockets, cooker, hood, fridge, washer) excepted; bedside points go beside the bed;
//   - in a bathroom: no point in zone 1, nor in zone 2 except the shaver supply and the water heater, below the zone
//     height ('zone1', 'zone2'); no socket within 3 m of zone 1 except the shaver supply ('socketZone');
//   - two points do not overlap ('clash'); a socket may stand directly below a switch (different heights, one chase);
//   - v3 (Phase 7b, conventions in elec.place.keepAway): an AC point at least acFromHob from the hood and cooker points
//     on the plan ('acHob'), and not above the TV, nor within acBesideTv either side of it ('acTv').
//   - v3 (pre-release fixes): nor above the bed head, nor within acBesideBed either side of the bed ('acBed').
// And per room (elec.socketGap, sitting rooms): no two neighbouring sockets along a usable stretch of wall more than
// maxGap apart, no end of a stretch more than maxGap / 2 from one; sockets are added to the room until it holds.
//   - a light switch the rules could not put on the latch side of any door of its room (no wall there) is flagged
//     ('latch'), not hidden.
// A point the user moved is kept where it was put; a rule it breaks is reported, never corrected silently.
import { groupId, azimuthOf } from '../geometry/walls.js';
import { openingSegment } from '../geometry/hit.js';
import { r2 as R, inPoly } from '../geometry/polygon.js';

const EPS = 1e-6;
export const STEP = 0.05; // m: the search step along a face
export const HALF = 0.05; // m: half the width and height of a wall point (one 86 mm plate, rounded up)
/** Distance from plan point [x, y] to polygon P (0 inside it). */
export function distToPoly(P, x, y) {
  if (inPoly(P, x, y)) return 0; let d = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]; const dx = b[0] - a[0], dy = b[1] - a[1]; const L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
    d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
  }
  return d;
}
/** A run of the house itself (not a fence, a parapet, a railing or the outer wall of a light well). */
export const houseRun = (run) => !run.fence && !run.parapet && !run.rail && !run.shaftOuter;

// ---------------------------------------------------------------- faces
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Compass word of an outward plan normal. */
export const compassOf = (nrm, north = 0) => COMPASS[Math.round(azimuthOf(nrm[0], nrm[1], north) / 45) % 8];

/**
 * The faces of every room group of a floor.
 * @param fl floor (rooms with poly, partOf)
 * @param runs buildWalls(fl)
 * @param placed placeOpenings(fl, H, runs).placed
 * @param north the plan's north angle (orientation.north)
 * @returns Map groupId → [{key, roomId, label, side, left:[x,y], u, inward, len, ext, runs:[{run,t0,t1}], openings}]
 */
export function floorFaces(fl, runs, placed, north = 0) {
  const groups = new Set(fl.rooms.map((r) => groupId(fl, r)));
  const out = new Map();
  for (const g of groups) {
    const lines = new Map();
    for (const run of runs) {
      const side = run.rooms[0] === g ? 0 : run.rooms[1] === g ? 1 : -1; if (side < 0 || run.len < EPS) continue;
      const z0 = (v) => (v === 0 ? 0 : v); // no −0 in the results
      const inward = side === 0 ? [z0(-run.nrm[0]), z0(-run.nrm[1])] : [z0(run.nrm[0]), z0(run.nrm[1])];
      const u = [z0(inward[1]), z0(-inward[0])]; // facing the wall, the viewer's right in plan axes (x right, y down)
      const c = run.x1 * inward[0] + run.y1 * inward[1];
      const lk = `${inward[0].toFixed(4)},${inward[1].toFixed(4)}:${c.toFixed(3)}`;
      if (!lines.has(lk)) lines.set(lk, { inward, u, list: [] });
      const t1 = run.x1 * u[0] + run.y1 * u[1], t2 = run.x2 * u[0] + run.y2 * u[1];
      lines.get(lk).list.push({ run, a: Math.min(t1, t2), b: Math.max(t1, t2) });
    }
    const faces = [];
    for (const { inward, u, list } of lines.values()) {
      list.sort((p, q) => p.a - q.a); let cur = null;
      for (const it of list) {
        if (cur && it.a <= cur.b + 1e-4) { cur.items.push(it); cur.b = Math.max(cur.b, it.b); continue; }
        cur = { inward, u, a: it.a, b: it.b, items: [it] }; faces.push(cur);
      }
    }
    const res = faces.map((f) => {
      const r0 = f.items[0].run; const t0 = r0.x1 * f.u[0] + r0.y1 * f.u[1];
      const left = [R(r0.x1 + f.u[0] * (f.a - t0)), R(r0.y1 + f.u[1] * (f.a - t0))];
      const fo = {
        roomId: g, left, u: f.u, inward: f.inward, len: R(f.b - f.a), ext: f.items.some((x) => x.run.ext && !x.run.shaft),
        runs: f.items.map((x) => ({ run: x.run, t0: x.a - f.a, t1: x.b - f.a })), side: compassOf([-f.inward[0], -f.inward[1]], north),
      };
      fo.key = `${g}:${fo.side}:${left[0]},${left[1]}`;
      return fo;
    });
    // a room with two faces on one side (an L-shaped room) numbers them, left to right as seen from inside: N1, N2
    const order = (p, q) => COMPASS.indexOf(p.side) - COMPASS.indexOf(q.side) || (p.left[0] * p.u[0] + p.left[1] * p.u[1]) - (q.left[0] * q.u[0] + q.left[1] * q.u[1]);
    res.sort(order);
    const count = {}; for (const f of res) count[f.side] = (count[f.side] || 0) + 1;
    const seen = {}; for (const f of res) { seen[f.side] = (seen[f.side] || 0) + 1; f.label = count[f.side] > 1 ? f.side + seen[f.side] : f.side; }
    for (const f of res) f.openings = faceOpenings(fl, f, placed);
    out.set(g, res);
  }
  return out;
}

/** Plan point at `offset` along face f (on the wall line). */
export const facePoint = (f, offset) => [f.left[0] + f.u[0] * offset, f.left[1] + f.u[1] * offset];
/** Offset along face f of plan point p (projected). */
export const faceOffset = (f, p) => (p[0] - f.left[0]) * f.u[0] + (p[1] - f.left[1]) * f.u[1];
/** The run of face f under `offset`, and the position along that run (for routing). */
export function runAt(f, offset) {
  let best = f.runs[0], bd = Infinity;
  for (const x of f.runs) { const d = offset < x.t0 ? x.t0 - offset : offset > x.t1 ? offset - x.t1 : 0; if (d < bd) { bd = d; best = x; } }
  const p = facePoint(f, Math.max(best.t0, Math.min(best.t1, offset))); const run = best.run;
  return { run, pos: Math.max(0, Math.min(run.len, Math.hypot(p[0] - run.x1, p[1] - run.y1))) };
}

/** Doors, windows and doorless openings on face f: offset of the centre, width, sill, height; for a door its hinge
 *  end on the face and whether its leaf opens into this room. */
function faceOpenings(fl, f, placed) {
  const out = []; const mine = new Set(f.runs.map((x) => x.run));
  for (const p of placed) {
    if (!mine.has(p.run)) continue;
    const run = p.run; const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len;
    const c = [run.x1 + ux * p.pos, run.y1 + uy * p.pos];
    const o = { id: p.op.id, type: p.op.type, offset: R(faceOffset(f, c)), w: p.op.w, sill: p.op.type === 'window' ? (p.op.sill || 0) : 0, h: p.op.h };
    if (p.op.type === 'door') {
      const room = fl.rooms.find((r) => r.id === p.op.room); const seg = room && openingSegment(room, p.op);
      const e = seg ? seg.u : [ux, uy]; const s = p.op.swing === -1 ? 1 : -1; // swing 1: hinge at the start of the gap (room-edge direction)
      o.hinge = R(faceOffset(f, [c[0] + s * e[0] * p.op.w / 2, c[1] + s * e[1] * p.op.w / 2]));
      o.into = room ? groupId(fl, room) === f.roomId : false;
    }
    out.push(o);
  }
  return out.sort((a, b) => a.offset - b.offset);
}

// ---------------------------------------------------------------- what a point must keep clear of
/** Spans of face f a point must keep clear of: [{a, b, z0, z1, why}], offsets along the face, heights above floor. */
export function blockedSpans(f, P, anchors = []) {
  const s = [];
  for (const o of f.openings) {
    const half = o.w / 2 + P.openingClear;
    s.push({ a: o.offset - half, b: o.offset + half, z0: -1, z1: o.sill + o.h + P.openingClear, why: o.type === 'window' ? 'window' : 'opening', opening: o.id, sill: o.sill });
    if (o.type === 'door' && o.into && o.hinge != null) {
      const leaf = o.hinge < o.offset ? [o.hinge - o.w - P.openingClear, o.hinge] : [o.hinge, o.hinge + o.w + P.openingClear];
      s.push({ a: leaf[0], b: leaf[1], z0: -1, z1: o.h + P.openingClear, why: 'doorLeaf', opening: o.id });
    }
  }
  for (const an of anchors) {
    if (an.face !== f.key) continue; const a = an.offset - an.len / 2, b = an.offset + an.len / 2;
    if (an.type === 'wardrobe') s.push({ a, b, z0: -1, z1: 99, why: 'wardrobe', anchor: an.key });
    if (an.type === 'bed') s.push({ a, b, z0: -1, z1: P.bedBlockH, why: 'bed', anchor: an.key });
    if (an.type === 'worktop') s.push({ a, b, z0: -1, z1: P.worktopBlockH, why: 'worktop', anchor: an.key });
  }
  return s;
}

/** Socket-outlet rule types (BS 7671 701.512.3 applies to them in a bathroom). */
export const SOCKETS = new Set(['socket', 'bedside', 'tv', 'counter', 'fridge', 'washer', 'shaver', 'hood']);
const ZONE2_OK = new Set(['shaver', 'heater']);
const BEHIND_WORKTOP = new Set(['counter', 'cooker', 'fridge', 'washer', 'hood']);
const distRect = (p, q) => Math.hypot(Math.max(q.x0 - p[0], 0, p[0] - q.x1), Math.max(q.y0 - p[1], 0, p[1] - q.y1));

/**
 * Rules point pt ({offset, z, type (rule type), id?, anchor?}) breaks on face f.
 * @param ctx {P, Z, H, anchors, shower (zone 1 rectangle) | null, under: Set, taken?: points placed so far, spanCache?: Map}
 */
export function violations(pt, f, ctx) {
  const v = []; const { P } = ctx;
  const ew = Math.max(0, (pt.hw ?? HALF) - HALF);
  if (!(pt.offset >= -EPS && pt.offset <= f.len + EPS)) v.push('offFace');
  else if (pt.offset < P.cornerMin + ew - EPS || pt.offset > f.len - P.cornerMin - ew + EPS) v.push('corner');
  if (!(pt.z >= (pt.hh ?? HALF) - EPS && pt.z <= ctx.H - (pt.hh ?? HALF) + EPS)) v.push('height');
  const hw = pt.hw ?? HALF, hh = pt.hh ?? HALF; // half width / height (the board is larger than a plate)
  const a = pt.offset - hw, b = pt.offset + hw, z0 = pt.z - hh, z1 = pt.z + hh;
  let spans = ctx.spanCache && ctx.spanCache.get(f.key);
  if (!spans) { spans = blockedSpans(f, P, ctx.anchors); if (ctx.spanCache) ctx.spanCache.set(f.key, spans); }
  for (const s of spans) {
    if (b <= s.a + EPS || a >= s.b - EPS || z1 <= s.z0 + EPS || z0 >= s.z1 - EPS) continue;
    if (s.why === 'window' && ctx.under.has(pt.type) && z1 <= s.sill - P.openingClear + EPS) continue;
    if (s.anchor && pt.anchor === s.anchor && s.why !== 'bed') continue; // a bedside point goes beside the bed, never behind it
    if (s.why === 'worktop' && BEHIND_WORKTOP.has(pt.type)) continue;
    v.push(s.why);
  }
  if (ctx.shower && pt.z < ctx.Z.zoneH - EPS) {
    const d = distRect(facePoint(f, pt.offset), ctx.shower);
    if (d < EPS) v.push('zone1'); else if (d < ctx.Z.zone2W - EPS && !ZONE2_OK.has(pt.type)) v.push('zone2');
  }
  if (ctx.shower && SOCKETS.has(pt.type) && pt.type !== 'shaver' && distRect(facePoint(f, pt.offset), ctx.shower) < ctx.Z.socketsFromZone1 - EPS) v.push('socketZone');
  if (pt.type === 'ac' && ctx.K) {
    const c = facePoint(f, pt.offset);
    if (ctx.taken) for (const q of ctx.taken) if ((q.rule === 'hood' || q.rule === 'cooker') && q.face && q.face.split(':')[0] === f.roomId && Math.hypot(q.x - c[0], q.y - c[1]) < ctx.K.acFromHob - EPS) { v.push('acHob'); break; }
    for (const an of ctx.anchors || []) if (an.type === 'tv' && an.face === f.key && Math.abs(an.offset - pt.offset) < an.len / 2 + ctx.K.acBesideTv + (pt.hw ?? HALF) - EPS) { v.push('acTv'); break; }
    for (const an of ctx.anchors || []) if (an.type === 'bed' && an.face === f.key && Math.abs(an.offset - pt.offset) < an.len / 2 + (ctx.K.acBesideBed ?? 0) + (pt.hw ?? HALF) - EPS) { v.push('acBed'); break; }
  }
  if (ctx.taken) for (const q of ctx.taken) if (q !== pt && q.id !== pt.id && q.face === f.key && Math.abs(q.offset - pt.offset) < (q.hw ?? HALF) + (pt.hw ?? HALF) - EPS && Math.abs(q.z - pt.z) < (q.hh ?? HALF) + (pt.hh ?? HALF) - EPS) { v.push('clash'); break; }
  return [...new Set(v)];
}

/** Nearest offset to `want` on face f (searching both ways, or one way when dir is ±1) where a point breaks no rule. */
export function findSpot(f, want, z, type, ctx, extra = {}, dir = 0, maxD = Infinity) {
  const lo = ctx.P.cornerMin, hi = f.len - ctx.P.cornerMin; if (hi < lo - EPS) return null;
  const w = R(Math.max(lo, Math.min(hi, want)));
  const ok = (o) => violations({ offset: o, z, type, ...extra }, f, ctx).length === 0;
  for (let k = 0; k * STEP <= Math.min(f.len, maxD) + EPS; k++) {
    const cand = k === 0 ? [w] : dir > 0 ? [R(w + k * STEP)] : dir < 0 ? [R(w - k * STEP)] : [R(w + k * STEP), R(w - k * STEP)];
    for (const o of cand) if (o >= lo - EPS && o <= hi + EPS && ok(o)) return o;
  }
  return null;
}

/** Free stretches of face f for a point of `type` at height z: [[a, b]] (offsets on the STEP grid). */
export function freeStretches(f, z, type, ctx, extra = {}, lo = ctx.P.cornerMin, hi = f.len - ctx.P.cornerMin) {
  const out = []; let start = null, last = null;
  for (let o = R(Math.ceil((lo - EPS) / STEP) * STEP); o <= hi + EPS; o = R(o + STEP)) {
    const good = violations({ offset: o, z, type, ...extra }, f, ctx).length === 0;
    if (good) { if (start == null) start = o; last = o; } else if (start != null) { out.push([start, last]); start = null; }
  }
  if (start != null) out.push([start, last]);
  return out;
}

/** k offsets spread evenly over the free stretches of face f within [lo, hi], `skip` spans left out. */
function spread(f, k, z, type, ctx, extra, lo, hi, skip = []) {
  const st = freeStretches(f, z, type, ctx, extra, lo, hi).flatMap(([a, b]) => {
    let parts = [[a, b]];
    for (const [x, y] of skip) parts = parts.flatMap(([p, q]) => (y < p || x > q ? [[p, q]] : [[p, Math.min(q, x)], [Math.max(p, y), q]]).filter(([m, n]) => n >= m));
    return parts;
  });
  const T = st.reduce((s, [a, b]) => s + (b - a), 0); if (!st.length || k < 1) return [];
  const out = [];
  for (let i = 0; i < k; i++) {
    let t = T * (i + 0.5) / k;
    for (const [a, b] of st) { if (t <= b - a + EPS) { out.push(R(Math.min(b, Math.max(a, Math.round((a + t) / STEP) * STEP)))); break; } t -= b - a; }
  }
  return out;
}

// ---------------------------------------------------------------- socket gaps (v3, Phase 7b; elec.socketGap)
/** Point types that count as a socket a lamp or appliance can be plugged into along a wall (the hood's is high up). */
const GAP_SOCKETS = new Set([...SOCKETS].filter((x) => x !== 'hood'));
const near2 = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const endOf = (f) => [f.left[0] + f.u[0] * f.len, f.left[1] + f.u[1] * f.len];

/**
 * The "wall spaces" of one room for sockets at height z: the stretches where a socket can go (other points ignored),
 * joined round a corner when one runs into the corner and the next wall's starts from it (only the corner clearance
 * between them), so a wall space runs along the floor line until a door, an opening or a blocked stretch breaks it.
 * Each: {parts: [{f, a, b, t0}], T}: t0 the distance along the space where the part starts, T its length (the
 * corners included).
 */
export function wallSpaces(faces, z, ctx) {
  const lim = ctx.P.cornerMin + STEP + EPS; const free = { ...ctx, taken: null };
  const st = new Map(faces.map((f) => [f.key, freeStretches(f, z, 'socket', free)]));
  const next = new Map(faces.map((f) => [f.key, faces.find((x) => x !== f && near2(x.left, endOf(f)))]));
  const prev = new Map(); for (const [k, x] of next) if (x) prev.set(x.key, faces.find((f) => f.key === k));
  const used = new Set(); const id = (f, i) => `${f.key}#${i}`; const out = [];
  const after = (f, i) => { const L = st.get(f.key); if (i < L.length - 1 || L[i][1] < f.len - lim) return null; const g = next.get(f.key); const M = g && st.get(g.key); return M && M.length && M[0][0] <= lim ? [g, 0] : null; };
  const before = (f, i) => { if (i > 0 || st.get(f.key)[0][0] > lim) return null; const g = prev.get(f.key); const M = g && st.get(g.key); return M && M.length && M[M.length - 1][1] >= g.len - lim ? [g, M.length - 1] : null; };
  for (const f of faces) st.get(f.key).forEach((_, i0) => {
    if (used.has(id(f, i0))) return;
    // walk back to the start of this space (stop if it closes on itself), then forward
    let [g, i] = [f, i0]; const seen = new Set([id(g, i)]);
    for (let b = before(g, i); b && !seen.has(id(b[0], b[1])); b = before(g, i)) { [g, i] = b; seen.add(id(g, i)); }
    const parts = []; let t = 0;
    for (let c = [g, i]; c && !used.has(id(c[0], c[1])); c = after(c[0], c[1])) {
      const [h, j] = c; const [a, b] = st.get(h.key)[j]; used.add(id(h, j));
      if (parts.length) { const p = parts[parts.length - 1]; t += (p.f.len - p.b) + a; }
      parts.push({ f: h, a, b, t0: t }); t += b - a;
    }
    out.push({ parts, T: t });
  });
  return out;
}
/** Distance along wall space sp of a point at `offset` on face key fk, or null when it is not on the space. */
const tOf = (sp, fk, offset) => { const p = sp.parts.find((x) => x.f.key === fk && offset >= x.a - EPS && offset <= x.b + EPS); return p ? p.t0 + (offset - p.a) : null; };
/** Face and offset at distance t along wall space sp (t in a corner between two parts: the nearer part end). */
function atT(sp, t) {
  for (let i = 0; i < sp.parts.length; i++) {
    const p = sp.parts[i]; const e = p.t0 + (p.b - p.a);
    if (t <= e + EPS) return t >= p.t0 - EPS || i === 0 ? { f: p.f, o: R(Math.max(p.a, Math.min(p.b, p.a + (t - p.t0)))) } : (p.t0 - t < t - (sp.parts[i - 1].t0 + sp.parts[i - 1].b - sp.parts[i - 1].a) ? { f: p.f, o: p.a } : { f: sp.parts[i - 1].f, o: sp.parts[i - 1].b });
  }
  const p = sp.parts[sp.parts.length - 1]; return { f: p.f, o: p.b };
}
/** Gaps of one wall space for sockets at distances ts: [{a, b, end}] (distances along the space). */
function gapsOf(sp, ts, G) {
  const s = [...ts].sort((p, q) => p - q); const out = [];
  if (!s.length) return [{ a: 0, b: sp.T, end: 'both' }];
  if (s[0] > G.maxGap / 2 + EPS) out.push({ a: 0, b: s[0], end: 'L' });
  for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > G.maxGap + EPS) out.push({ a: s[i - 1], b: s[i], end: null });
  if (sp.T - s[s.length - 1] > G.maxGap / 2 + EPS) out.push({ a: s[s.length - 1], b: sp.T, end: 'R' });
  return out;
}
/**
 * Socket slots of one room by the gap convention: every wall space minLen long or more gets the fewest sockets, at
 * the centres of equal parts of its length (moved out of a corner to the nearer wall), that leave no gap; `atLeast`
 * sockets in all, the extra ones where the spacing is widest. @returns [{f, o}] in order along the spaces
 */
export function gapSlots(faces, z, ctx, G, atLeast = 0) {
  const sps = wallSpaces(faces, z, ctx).filter((sp) => sp.T >= G.minLen - EPS);
  const put = (sp, k) => [...Array(k)].map((_, j) => atT(sp, sp.T * (j + 0.5) / k));
  const ok = (sp, k) => !gapsOf(sp, put(sp, k).map((x) => tOf(sp, x.f.key, x.o)), G).length;
  const ks = sps.map((sp) => { let k = Math.max(1, Math.ceil(sp.T / G.maxGap - 1e-9)); while (!ok(sp, k) && k < 50) k++; return k; });
  for (let n = ks.reduce((a, b) => a + b, 0); sps.length && n < atLeast; n++) { let bi = 0; sps.forEach((sp, i) => { if (sp.T / ks[i] > sps[bi].T / ks[bi] + EPS) bi = i; }); ks[bi]++; }
  return sps.flatMap((sp, i) => put(sp, ks[i]));
}
/**
 * Gaps that break the socket-gap convention in one room: on each wall space minLen long or more, neighbouring sockets
 * more than G.maxGap apart along the floor line, or an end of the space more than G.maxGap / 2 from the nearest
 * socket (a space with none is one gap). Sockets: the points with a socket rule type (hood excepted).
 * @returns [{face, offset, a, b, end}] (face and offset: where the gap starts)
 */
export function socketGaps(faces, points, z, ctx, G) {
  const out = []; const socks = points.filter((p) => p.face && GAP_SOCKETS.has(p.rule));
  for (const sp of wallSpaces(faces, z, ctx)) {
    if (sp.T < G.minLen - EPS) continue;
    const ts = socks.map((p) => tOf(sp, p.face, p.offset)).filter((x) => x != null);
    for (const g of gapsOf(sp, ts, G)) { const at = atT(sp, g.a); out.push({ face: at.f.key, offset: at.o, a: R(g.a), b: R(g.b), end: g.end }); }
  }
  return out;
}

// ---------------------------------------------------------------- furniture anchors (proposed; the user can move them)
/**
 * Proposed anchors of one room: bed and wardrobe (bedrooms), TV wall (bedrooms, living rooms, majlis), worktop
 * (kitchen), shower tray (bathroom). Each: {key, type, roomId, face, offset (centre along the face), len, depth}.
 * A user's choice (project.electrical.furniture[key] = {face, offset}) replaces the proposal when its face still exists.
 */
export function proposeAnchors(room, kind, faces, FU, ctx, saved = {}) {
  const out = []; const key = (t) => `${ctx.floorId}/${room.id}/${t}`;
  const c2 = { ...ctx, anchors: out, spanCache: null, taken: null, shower: null };
  const stretches = (f, z, type = 'anchor') => freeStretches(f, z, type, c2);
  const longest = (f, z, type) => stretches(f, z, type).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0] || null;
  const free = (f, z = 0.3, type) => { const s = longest(f, z, type); return s ? s[1] - s[0] : 0; };
  const noDoor = (f) => !f.openings.some((o) => o.type !== 'window');
  const noWin = (f) => !f.openings.some((o) => o.type === 'window');
  const byLen = (list) => [...list].sort((p, q) => q.len - p.len || (p.key < q.key ? -1 : 1));
  const add = (type, f, offset, len, depth) => {
    const k = key(type); const s = saved[k]; const fs = s && faces.find((x) => x.key === s.face);
    const an = fs && s.offset >= 0 && s.offset <= fs.len
      ? { key: k, type, roomId: room.id, face: fs.key, offset: R(s.offset), len, depth, user: true }
      : { key: k, type, roomId: room.id, face: f.key, offset: R(offset), len, depth, ...(s ? { dropped: true } : {}) };
    out.push(an); return an;
  };
  const tvOn = (list, want) => {
    for (const f of list) { const s = longest(f, 1.1); if (!s || s[1] - s[0] < FU.tvW / 2) continue; const w = want ? want(f) : (s[0] + s[1]) / 2; return add('tv', f, Math.max(s[0], Math.min(s[1], w)), FU.tvW, 0.1); }
    return null;
  };
  if (kind === 'bed') {
    let W = room.role === 'master' ? FU.bedMaster : FU.bed;
    const cand = byLen(faces.filter(noDoor)).sort((p, q) => (noWin(q) - noWin(p)) || q.len - p.len);
    const hf = cand.find((f) => free(f) >= W + 2 * FU.bedside) || cand.find((f) => free(f) >= FU.bedSingle + 2 * FU.bedside)
      || byLen(faces).find((f) => free(f) >= FU.bedSingle) || null;
    if (hf) {
      const s = longest(hf, 0.3) || [0, hf.len]; if (s[1] - s[0] < W + 2 * FU.bedside) W = FU.bedSingle;
      const bed = add('bed', hf, (s[0] + s[1]) / 2, W, FU.bedL);
      const bf = faces.find((x) => x.key === bed.face) || hf;
      const opp = faces.filter((f) => f.inward[0] * bf.inward[0] + f.inward[1] * bf.inward[1] < -0.99).sort((p, q) => q.len - p.len);
      tvOn(opp, (f) => faceOffset(f, facePoint(bf, bed.offset)));
      const used = new Set(out.map((a) => a.face));
      const wf = byLen(faces.filter((f) => !used.has(f.key) && noWin(f))).find((f) => free(f) >= FU.wardrobeMin);
      if (wf) { const t = longest(wf, 0.3); const len = R(Math.min(FU.wardrobeMax, t[1] - t[0])); add('wardrobe', wf, t[0] + len / 2, len, FU.wardrobeD); }
    }
  } else if (kind === 'living' || kind === 'majlis') {
    tvOn([...byLen(faces.filter(noDoor)), ...byLen(faces.filter((f) => !noDoor(f)))]);
  } else if (kind === 'kitchen') {
    const f = byLen(faces).sort((p, q) => free(q, 0.3, 'socket') - free(p, 0.3, 'socket'))[0];
    if (f && free(f, 0.3, 'socket') >= 0.6) { const s = longest(f, 0.3, 'socket'); add('worktop', f, (s[0] + s[1]) / 2, R(s[1] - s[0]), FU.worktopD); }
  } else if (kind === 'bath') {
    const door = faces.flatMap((f) => f.openings.filter((o) => o.type !== 'window').map((o) => facePoint(f, o.offset)))[0];
    const f = byLen(faces.filter(noDoor))[0] || byLen(faces)[0];
    if (f && f.len >= FU.showerW) {
      const ends = [FU.showerW / 2, f.len - FU.showerW / 2];
      const dist = (o) => (door ? Math.hypot(facePoint(f, o)[0] - door[0], facePoint(f, o)[1] - door[1]) : -o);
      add('shower', f, dist(ends[1]) > dist(ends[0]) ? ends[1] : ends[0], FU.showerW, FU.showerW);
    }
  }
  return out;
}

/** Zone 1 of a shower anchor as a plan rectangle (its tray), or null. */
export function showerRect(an, faces) {
  if (!an) return null; const f = faces.find((x) => x.key === an.face); if (!f) return null;
  const a = facePoint(f, an.offset - an.len / 2), b = facePoint(f, an.offset + an.len / 2);
  const c = [a[0] + f.inward[0] * an.depth, a[1] + f.inward[1] * an.depth], d = [b[0] + f.inward[0] * an.depth, b[1] + f.inward[1] * an.depth];
  const xs = [a[0], b[0], c[0], d[0]], ys = [a[1], b[1], c[1], d[1]];
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Dimension reference of an offset on face f: the nearest corner or door/opening frame edge (windows excluded). */
export function refOf(f, off) {
  let best = off <= f.len - off ? { kind: 'corner', end: 'L', d: R(off) } : { kind: 'corner', end: 'R', d: R(f.len - off) };
  for (const o of f.openings) {
    if (o.type === 'window') continue;
    for (const [e, side] of [[o.offset - o.w / 2, 'L'], [o.offset + o.w / 2, 'R']]) {
      const d = Math.abs(off - e); if ((side === 'L' ? off <= e : off >= e) && d < best.d - EPS) best = { kind: o.type === 'door' ? 'door' : 'opening', id: o.id, edge: side, d: R(d) };
    }
  }
  return best;
}

// ---------------------------------------------------------------- one floor
/**
 * Re-place the wall points of one floor (v3) by the Phase 7 rules, add the data points, apply the user's edits and
 * check every point. Mutates the points (face, wall, offset, ref, z, x, y, runKey, pos, id, rule, user, checks).
 * @param o {fl, F (points, board), runs, placed, mains, kindOf, H, north, Zh (elec.place.z), P (elec.place.offsets),
 *          Z (elec.bathZones), FU (elec.furniture), under (Set), lay (elec.layout), firstDoor(roomId) → opening id,
 *          edits: {pointId: {face, offset, z}}, furn: {anchorKey: {face, offset}}}
 *          K (elec.place.keepAway), G (elec.socketGap), gapKinds (Set of room kinds that follow G)
 * @returns {faces: [face…] (plain), anchors, dropped: [{id, kind:'point'|'furniture'}], checks: [{id, room, rules}],
 *          sockets: [{roomId, base, added, maxGap}] (sitting rooms), gaps: [{roomId, room, n, maxGap, user, gaps}]}
 */
export function placeFloorPoints(o) {
  const { fl, F, runs, placed, mains, kindOf, H, north, Zh, P, Z, FU, under, lay, firstDoor, edits = {}, furn = {}, K = null, G = null, gapKinds = new Set() } = o;
  const facesBy = floorFaces(fl, runs, placed, north);
  const allFaces = [...facesBy.values()].flat();
  const taken = []; const anchorsAll = []; const dropped = []; const checks = []; const ctxOf = new Map(); const sockets = []; const gapRooms = [];
  // plan position: on the wall line for the board (as B), wallOffset into the room for the other points (as B)
  const at = (f, off, d) => { const q = facePoint(f, off); return [R(q[0] + f.inward[0] * d), R(q[1] + f.inward[1] * d)]; };
  const put = (p, f, off, z, ref) => {
    off = R(off); const ra = runAt(f, off); const [x, y] = at(f, off, p.rule === 'board' ? 0 : lay.wallOffset);
    Object.assign(p, { face: f.key, wall: f.label, offset: off, z: R(z), x, y, runKey: ra.run.key, pos: R(ra.pos), ref: ref || refOf(f, off) });
    if (!taken.includes(p)) taken.push(p);
  };
  // nearest face to a plan point (for points the rules below could not place)
  const nearest = (faces, x, y) => {
    let best = null, bd = Infinity;
    for (const f of faces) { const t = Math.max(0, Math.min(f.len, faceOffset(f, [x, y]))); const q = facePoint(f, t); const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd - EPS) { bd = d; best = { f, t }; } }
    return best;
  };
  // v3 (Phase 4 corrections, elec.outdoor and elec.pool.keepOut): wall lights of open-air spaces with no ceiling, and
  // the pool's zones 1 and 2, where no point goes
  const OD = o.outdoor || null; const POOL = o.pool && o.pool.polys.length ? o.pool : null; const poolOut = [];
  const inPool = (x, y, z) => !!POOL && z < POOL.zoneH - EPS && POOL.polys.some((poly) => distToPoly(poly, x, y) < POOL.keep - EPS);
  const wallLights = (r, faces, ctx) => {
    const segsOf = (f, house) => { const out = []; for (const x of [...f.runs].sort((p, q) => p.t0 - q.t0)) { if (houseRun(x.run) !== house) continue; const last = out[out.length - 1]; if (last && x.t0 <= last[1] + 1e-4) last[1] = Math.max(last[1], x.t1); else out.push([x.t0, x.t1]); } return out; };
    let house = true; let list = faces.flatMap((f) => segsOf(f, true).map((s) => ({ f, s })));
    if (!list.some(({ s }) => s[1] - s[0] >= OD.minWall - EPS)) { house = false; list = faces.flatMap((f) => segsOf(f, false).map((s) => ({ f, s }))); }
    const z = house ? OD.z : OD.boundaryZ;
    for (const { f, s } of list) {
      const L = s[1] - s[0]; if (L < OD.minWall - EPS) continue; const n = Math.max(1, Math.round(L / OD.spacing));
      for (let i = 0; i < n; i++) {
        const want = s[0] + L * (i + 0.5) / n; const off = findSpot(f, want, z, 'wlight', ctx, {}, 0, L / n / 2);
        if (off == null || off < s[0] - EPS || off > s[1] + EPS) continue;
        const q = facePoint(f, off); if (inPool(q[0], q[1], z)) { poolOut.push({ rule: 'wlight', room: r.name, roomId: r.id }); continue; }
        const p = { type: 'wlight', room: r.name, roomId: r.id, rk: r.id, w: OD.w, mount: house ? 'house' : 'boundary' }; F.points.push(p); put(p, f, off, z);
      }
    }
  };
  const seq = new Map(); const nextId = (r, tag) => { const k = `${r.id}/${tag}`; const n = (seq.get(k) || 0) + 1; seq.set(k, n); return `${fl.id}/${r.id}/${tag}${n}`; };

  // the board first (it is on a wall like the others)
  if (F.board && F.board.runKey) {
    const host = F.board.roomId != null ? (facesBy.get(F.board.roomId) || []) : [];
    const pool = host.length ? host : allFaces; const nb = nearest(pool, F.board.x, F.board.y);
    if (nb) {
      const ctx = { P, Z, H, K, anchors: [], shower: null, under, taken, spanCache: new Map() };
      const b = F.board; b.id = `${fl.id}/board`; b.rule = 'board'; b.hw = R(FU.boardW / 2); b.hh = R(FU.boardH / 2);
      const e = edits[b.id]; const fe = e && pool.find((f) => f.key === e.face);
      if (fe && e.offset >= 0 && e.offset <= fe.len) { put(b, fe, e.offset, e.z ?? Zh.board); b.user = true; } else {
        if (e) dropped.push({ id: b.id, kind: 'point' });
        // the wall the rule chose first, then the host room's other walls, nearest first
        const dist = (f) => { const t = Math.max(0, Math.min(f.len, faceOffset(f, [b.x, b.y]))); const q = facePoint(f, t); return Math.hypot(q[0] - b.x, q[1] - b.y); };
        let done = false;
        for (const f of [nb.f, ...pool.filter((x) => x !== nb.f).sort((p, q) => dist(p) - dist(q))]) {
          const s = findSpot(f, f === nb.f ? nb.t : Math.max(0, Math.min(f.len, faceOffset(f, [b.x, b.y]))), Zh.board, 'board', ctx, { id: b.id, hw: b.hw, hh: b.hh });
          if (s != null) { put(b, f, s, Zh.board); done = true; break; }
        }
        if (!done) put(b, nb.f, nb.t, Zh.board);
      }
      b.h = b.z; ctxOf.set(b, { f: pool.find((f) => f.key === b.face), ctx });
    }
  }

  for (const r of mains) {
    const faces = facesBy.get(r.id) || []; if (!faces.length) continue;
    const kind = kindOf(r);
    const ctx = { P, Z, H, K, anchors: [], shower: null, under, taken, floorId: fl.id, spanCache: new Map() };
    const anchors = proposeAnchors(r, kind, faces, FU, ctx, furn);
    for (const a of anchors) if (a.dropped) dropped.push({ id: a.key, kind: 'furniture' });
    ctx.anchors = anchors; ctx.spanCache = new Map(); ctx.shower = showerRect(anchors.find((a) => a.type === 'shower'), faces);
    anchorsAll.push(...anchors);
    if (OD && OD.rooms.has(r.id)) wallLights(r, faces, ctx);
    const A = (t) => anchors.find((a) => a.type === t); const faceOf = (an) => an && faces.find((f) => f.key === an.face);
    const pts = F.points.filter((p) => p.roomId === r.id && p.type !== 'light' && p.type !== 'strip');
    if (!pts.length) continue;
    // rule type and id of every wall point; the data point beside the TV
    const tv = A('tv');
    const general = pts.filter((p) => p.type === 'socket' && !p.label);
    if (kind === 'bed') { const bed = A('bed'); if (bed) general.slice(0, 2).forEach((p) => { p.label = 'bedside'; p.anchor = bed.key; }); if (tv && general[2]) general[2].label = 'tv'; }
    if ((kind === 'living' || kind === 'majlis') && tv && general[0]) general[0].label = 'tv';
    // the laundry's washer socket (the electrical calculation may have marked it already, elec.washerCircuit)
    if (kind === 'service' && r.role === 'storage' && general[0] && !pts.some((p) => p.label === 'washer')) general[0].label = 'washer';
    if (tv && pts.some((p) => p.label === 'tv')) { const d = { type: 'data', room: r.name, roomId: r.id, rk: pts[0].rk }; F.points.push(d); pts.push(d); }
    for (const p of pts) { p.rule = p.type === 'socket' ? (p.label || 'socket') : p.type === 'oven' ? 'cooker' : p.type; p.id = nextId(r, p.rule); }
    // sitting rooms (elec.socketGap.kinds): the general sockets go to the slots of the gap convention (gapSlots), worked
    // out from the geometry alone so the number and the ids stay the same whatever the user moves; sockets are added
    // to the room's count when it needs more
    let slots = null;
    if (G && gapKinds.has(kind)) {
      const gen = pts.filter((p) => p.rule === 'socket'); slots = gapSlots(faces, Zh.socket, ctx, G, gen.length);
      for (let i = gen.length; i < slots.length; i++) { const d = { type: 'socket', room: r.name, roomId: r.id, rk: pts[0].rk, label: '', z: Zh.socket, rule: 'socket', gap: true }; d.id = nextId(r, 'socket'); F.points.push(d); pts.push(d); }
      sockets.push({ roomId: r.id, base: gen.length, added: Math.max(0, slots.length - gen.length), maxGap: G.maxGap });
      gapRooms.push({ r, faces, ctx });
    }

    // the user's points first: kept where they were put, if their wall still exists
    for (const p of pts) {
      const e = edits[p.id]; if (!e) continue; const f = faces.find((x) => x.key === e.face);
      if (f && e.offset >= 0 && e.offset <= f.len) { put(p, f, e.offset, e.z ?? Zh[p.rule] ?? p.z); p.user = true; } else dropped.push({ id: p.id, kind: 'point' });
    }
    const todo = (p) => !p.user;
    const place = (p, f, want, z, extra = {}, dir = 0, maxD = Infinity) => {
      const s = f ? findSpot(f, want, z, p.rule, ctx, { id: p.id, anchor: p.anchor, ...extra }, dir, maxD) : null;
      if (s != null) { put(p, f, s, z); return true; } return false;
    };
    const anywhere = (p, z, list = faces) => {
      for (const f of [...list].sort((a, b) => b.len - a.len)) if (place(p, f, f.len / 2, z)) return true;
      const nb = nearest(faces, p.x ?? 0, p.y ?? 0); if (nb) put(p, nb.f, nb.t, z); return false;
    };

    // switch: inside the room on the latch side of a door, switchFromDoor past the frame. The room's first door first,
    // then its other doors; when the wall on the latch side is too short, just round the corner on that side (the
    // next wall, near the corner); only if no door allows it, the longest free wall
    for (const p of pts.filter((q) => q.type === 'switch' && todo(q))) {
      const z = Zh.switch; const first = p.door || firstDoor(r.id);
      const doors = faces.flatMap((f) => f.openings.filter((op) => op.type === 'door').map((op) => ({ f, op }))).sort((x, y) => (y.op.id === first) - (x.op.id === first));
      let done = false;
      for (const { f, op } of doors) {
        const hingeLeft = op.hinge != null ? op.hinge < op.offset : false; const dir = hingeLeft ? 1 : -1;
        const latch = op.offset + dir * op.w / 2;
        const s = findSpot(f, latch + dir * lay.switchFromDoor, z, 'switch', ctx, { id: p.id }, dir, 1.0);
        if (s != null) { put(p, f, s, z, { kind: 'door', id: op.id, edge: dir > 0 ? 'R' : 'L', d: R(Math.abs(s - latch)), latch: true }); done = true; break; }
        // round the corner on the latch side: the wall that starts where this one ends (dir > 0) or ends where it starts
        const nf = dir > 0 ? faces.find((x) => x !== f && near2(x.left, endOf(f))) : faces.find((x) => x !== f && near2(endOf(x), f.left));
        if (nf) {
          const want = dir > 0 ? P.cornerMin : nf.len - P.cornerMin; const s2 = findSpot(nf, want, z, 'switch', ctx, { id: p.id }, dir, 0.6);
          if (s2 != null) { put(p, nf, s2, z, { kind: 'corner', end: dir > 0 ? 'L' : 'R', d: R(dir > 0 ? s2 : nf.len - s2), latch: true, door: op.id }); done = true; break; }
        }
      }
      // no room on the latch side of any door: the hinge side of the first door, past its leaf, flagged ('latch')
      if (!done && doors.length) {
        const { f, op } = doors[0]; const hingeLeft = op.hinge != null ? op.hinge < op.offset : false; const dir = hingeLeft ? -1 : 1;
        const hEdge = op.offset + dir * op.w / 2; const past = op.into ? op.w + P.openingClear : 0;
        const s3 = findSpot(f, hEdge + dir * (past + lay.switchFromDoor), z, 'switch', ctx, { id: p.id }, dir, 1.0);
        if (s3 != null) { put(p, f, s3, z, { kind: 'door', id: op.id, edge: dir > 0 ? 'R' : 'L', d: R(Math.abs(s3 - hEdge)) }); done = true; }
      }
      if (!done) anywhere(p, z);
      p.noLatch = doors.length > 0 && (!done || !p.ref || !p.ref.latch); // a room with no door (open stairs) has no latch side
    }
    // kitchen: hob (cooker point) at the middle of the worktop, the hood above it, worktop sockets either side
    const wt = A('worktop'); const fw = faceOf(wt);
    if (kind === 'kitchen' && fw) {
      const c = wt.offset; const lo = c - wt.len / 2 + lay.kitchenFirst, hi = c + wt.len / 2 - lay.kitchenEnd;
      for (const p of pts.filter((q) => q.rule === 'cooker' && todo(q))) if (!place(p, fw, c, Zh.cooker)) anywhere(p, Zh.cooker);
      for (const p of pts.filter((q) => q.rule === 'hood' && todo(q))) if (!place(p, fw, c, Zh.hood)) anywhere(p, Zh.hood);
      const cs = pts.filter((q) => q.rule === 'counter' && todo(q));
      const offs = spread(fw, cs.length, Zh.counter, 'counter', ctx, {}, Math.max(lo, P.cornerMin), Math.min(hi, fw.len - P.cornerMin), [[c - P.hobClear, c + P.hobClear]]);
      cs.forEach((p, i) => { if (offs[i] == null || !place(p, fw, offs[i], Zh.counter)) anywhere(p, Zh.counter, [fw, ...faces]); });
      for (const p of pts.filter((q) => q.rule === 'fridge' && todo(q))) {
        let ok = false;
        for (const f of [...faces].filter((x) => x !== fw).sort((a, b) => b.len - a.len)) { const st = freeStretches(f, Zh.fridge, 'fridge', ctx, { id: p.id })[0]; if (st && place(p, f, st[0] + lay.fridgeOffset, Zh.fridge)) { ok = true; break; } }
        if (!ok && !place(p, fw, c + wt.len / 2 - lay.fridgeOffset, Zh.fridge)) anywhere(p, Zh.fridge);
      }
    }
    // bedroom and TV wall: bedside points beside the bed head, the TV socket behind the screen, data beside it
    const bed = A('bed'); const fb = faceOf(bed);
    pts.filter((q) => q.rule === 'bedside' && todo(q)).forEach((p, i) => {
      const s = i % 2 === 0 ? -1 : 1; const want = bed.offset + s * (bed.len / 2 + P.bedsideGap + HALF);
      if (!place(p, fb, want, Zh.bedside, {}, s, FU.bedside) && !place(p, fb, want, Zh.bedside)) anywhere(p, Zh.bedside);
    });
    const ft = faceOf(tv);
    for (const p of pts.filter((q) => q.rule === 'tv' && todo(q))) if (!place(p, ft, tv.offset, Zh.tv)) anywhere(p, Zh.tv);
    for (const p of pts.filter((q) => q.rule === 'data' && todo(q))) {
      const t = pts.find((q) => q.rule === 'tv'); const f = t && faces.find((x) => x.key === t.face);
      if (!(f && (place(p, f, t.offset + P.tvDataGap, Zh.data, {}, 1, 1) || place(p, f, t.offset - P.tvDataGap, Zh.data, {}, -1, 1) || place(p, f, t.offset, Zh.data)))) anywhere(p, Zh.data);
    }
    // bathroom: shaver supply away from the shower, water heater beside it
    for (const p of pts.filter((q) => q.rule === 'shaver' && todo(q))) {
      const shf = faceOf(A('shower')); const hasDoor = (f) => (f.openings.some((x) => x.type !== 'window') ? 1 : 0);
      const list = [...faces].sort((a, b) => ((a === shf) - (b === shf)) || (hasDoor(a) - hasDoor(b)) || b.len - a.len);
      if (!list.some((f) => place(p, f, f.len / 2, Zh.shaver))) anywhere(p, Zh.shaver);
    }
    for (const p of pts.filter((q) => q.rule === 'heater' && todo(q))) {
      const sh = A('shower'); const shf = faceOf(sh);
      if (!(shf && place(p, shf, sh.offset, Zh.heater)) && !faces.some((f) => place(p, f, f.len / 2, Zh.heater))) anywhere(p, Zh.heater);
    }
    // AC: high, on an outside wall where there is one, the middle of its longest free stretch
    for (const p of pts.filter((q) => q.rule === 'ac' && todo(q))) {
      const cand = faces.map((f) => ({ f, s: freeStretches(f, Zh.ac, 'ac', ctx, { id: p.id }).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0] })).filter((x) => x.s)
        .sort((a, b) => (b.f.ext - a.f.ext) || ((b.s[1] - b.s[0]) - (a.s[1] - a.s[0])));
      if (!(cand[0] && place(p, cand[0].f, (cand[0].s[0] + cand[0].s[1]) / 2, Zh.ac))) anywhere(p, Zh.ac);
    }
    // sitting rooms: the general sockets to the slots above (a slot a socket of yours already stands near is yours)
    if (slots) {
      for (const u of pts.filter((q) => q.rule === 'socket' && q.user)) {
        let bi = -1, bd = G.maxGap / 2 + EPS; slots.forEach((sl, i) => { const d = Math.abs(sl.o - u.offset); if (!sl.used && sl.f.key === u.face && d <= bd) { bd = d; bi = i; } });
        if (bi >= 0) slots[bi].used = true;
      }
      const open = slots.filter((sl) => !sl.used);
      pts.filter((q) => q.rule === 'socket' && todo(q) && q.face == null).forEach((p, i) => { if (open[i]) place(p, open[i].f, open[i].o, Zh.socket); });
    }
    // the other points (sockets, washer): spread along the longest free stretches (as B: one per socketSpacing of free wall),
    // stretches shorter than elec.layout.minSegment left out (v3, Phase 7b: no socket squeezed into a corner below a switch)
    const rest = pts.filter((q) => todo(q) && q.face == null);
    let i = 0;
    for (const f of [...faces].sort((a, b) => b.len - a.len)) {
      if (i >= rest.length) break;
      const z0 = Zh[rest[i].rule] ?? Zh.socket;
      for (const [a, b] of freeStretches(f, z0, rest[i].rule, ctx).filter(([a1, b1]) => b1 - a1 >= lay.minSegment - EPS)) {
        if (i >= rest.length) break;
        const n = Math.min(rest.length - i, Math.max(1, Math.floor((b - a) / lay.socketSpacing)));
        for (let k = 0; k < n && i < rest.length; k++) { const p = rest[i]; const z = Zh[p.rule] ?? Zh.socket; if (place(p, f, a + (b - a) * (k + 1) / (n + 1), z)) i++; else break; }
      }
    }
    for (const p of rest) if (p.face == null) anywhere(p, Zh[p.rule] ?? Zh.socket);
    // an open-air space beside a pool: a point the rules put in zones 1 or 2 moves along the space's walls to the first
    // free spot outside them (longest wall first), or is left out (elec.pool.keepOut); a point the user put there stays
    if (POOL && OD && OD.air.has(r.id)) for (const p of [...pts]) {
      if (p.user || p.face == null || !inPool(p.x, p.y, p.z)) continue; let moved = false;
      for (const f of [...faces].sort((a, b) => b.len - a.len)) {
        for (const [a, b] of freeStretches(f, p.z, p.rule, ctx, { id: p.id })) { for (let t = a; t <= b + EPS; t = R(t + STEP)) { const q = facePoint(f, t); if (!inPool(q[0] + f.inward[0] * lay.wallOffset, q[1] + f.inward[1] * lay.wallOffset, p.z)) { put(p, f, t, p.z); moved = true; break; } } if (moved) break; }
        if (moved) break;
      }
      if (!moved) { poolOut.push({ rule: p.rule, room: p.room, roomId: p.roomId, id: p.id }); pts.splice(pts.indexOf(p), 1); F.points.splice(F.points.indexOf(p), 1); const k = taken.indexOf(p); if (k >= 0) taken.splice(k, 1); }
    }
    for (const p of pts) ctxOf.set(p, { f: faces.find((f) => f.key === p.face), ctx });
  }
  // check every wall point (the user's included) against all the rules, with all points placed
  for (const [p, { f, ctx }] of ctxOf) {
    if (!f) continue; const v = violations({ offset: p.offset, z: p.z, type: p.rule, id: p.id, anchor: p.anchor, hw: p.hw, hh: p.hh }, f, ctx);
    if (p.rule === 'switch' && p.noLatch && !p.user) v.push('latch'); // the rule could not be met: said, not hidden
    p.checks = v; if (v.length) checks.push({ id: p.id, room: p.room, roomId: p.roomId, rule: p.rule, rules: v, user: !!p.user });
  }
  // sitting rooms: gaps between sockets the layout could not close, or that the user's moves opened
  const gaps = [];
  for (const { r, faces, ctx } of gapRooms) {
    const g = socketGaps(faces, taken.filter((p) => p.roomId === r.id), Zh.socket, ctx, G);
    if (g.length) gaps.push({ roomId: r.id, room: r.name, n: g.length, maxGap: G.maxGap, user: taken.some((p) => p.roomId === r.id && p.user && GAP_SOCKETS.has(p.rule)), gaps: g });
  }
  // lights: ceiling points, dimensioned from the left and top walls of their room on the plan
  for (const p of F.points) {
    if (p.type !== 'light') continue; const r = fl.rooms.find((q) => q.id === p.roomId); if (!r) continue;
    const xs = r.poly.map((q) => q[0]), ys = r.poly.map((q) => q[1]);
    p.id = nextId(r, 'light'); p.rule = 'light'; p.ref = { kind: 'ceiling', dx: R(p.x - Math.min(...xs)), dy: R(p.y - Math.min(...ys)) };
  }
  const plain = allFaces.map((f) => ({ key: f.key, roomId: f.roomId, label: f.label, side: f.side, left: f.left, u: f.u, inward: f.inward, len: f.len, ext: f.ext, openings: f.openings }));
  return { faces: plain, anchors: anchorsAll, dropped, checks, sockets, gaps, poolOut };
}
