// Plan → 3D, as a pure function (Phase 3b). It returns plain shapes (boxes, flat slabs, door leaves, a column) in
// plan coordinates and metres; the viewer (src/ui/views/view3d.js) only turns them into three.js meshes. So every
// height, opening, stair, roof and fence the picture shows is tested here without a browser.
//
// Geometry: B v2.8 (angled walls as boxes along their own direction, polygon slabs, curved stair steps, terrace
// parapets, rails at voids; a hidden roof or hidden upper floor still casts shadows, so with the roof off the sun
// enters only through openings). Fence heights as A / the quantities take-off. Sun direction: sunVector() below, from
// the same solarPos() and the same plan north as the cooling and sun calculations.
//
// Heights: each floor its own wall height h_i (geometry/heights.js; the project's wallH when not given); storey pitch
// = h_i + slab. Floor i: slab from base = Σ pitches below to base + slab; walls from z0 = base + slab to z0 + h_i; the
// roof over the parts the floor above does not cover sits on top of the walls (same slab). A window that rises through
// the floor above (rise 2) is one glass box from its sill up; the wall above it is cut for it (riseParts).
// A void or an upper stair has no slab of its own: its outside walls close the slab band below them.
import { buildWalls, floorBox, boxSide, groupId } from '../geometry/walls.js';
import { placeOpenings, riseParts, openingPoint } from '../geometry/openings.js';
import { floorH, floorBase, houseTop, tallLimit } from '../geometry/heights.js';
import { uncoveredPolys } from '../geometry/roof.js';
import { curvedSteps } from '../geometry/stairs.js';
import { bbox, area, centroid, inPoly, convexPieces } from '../geometry/polygon.js';
import { solarPos } from '../calc/sunpos.js';
import { planDir } from '../calc/well.js';
import { val } from '../assumptions/registry.js';

const D2R = Math.PI / 180;

/** Fence / parapet height of a run: the same rule as the quantities take-off (calc/quantities.js fenceHeight). */
export function fenceHeight(run, fi, project, box, ov = {}) {
  const F = project.fences || {};
  if (fi > 0 || run.parapet) return F.parapet ?? val('qty.parapetHeight', ov);
  return boxSide(run, box) === project.street ? (F.front ?? val('qty.fenceFront', ov)) : (F.side ?? val('qty.fenceSide', ov));
}

/**
 * @param project v4 project
 * @param o {slab (m, the roof build-up's concrete layer, as the calculations), tExt, tInt (wall thickness m), ov (assumptions)}
 * @returns {{pitch, wallH, slab, floors:[{fi, base, z0}], boxes, slabs, doors, columns, centre:[x,y], size, top, warnings}}
 *   boxes:   {kind, fi, room?, run?, at:[x,y] plan centre, along (m, run direction), thick (m), y0, y1, rot (rad, plan angle
 *             of the run direction: atan2(uy, ux)), shadow (casts shadows)}
 *            kind: wall | fence | parapet | glass | rail | step | well | slat (a slatted screen, floors[i].extras)
 *   slabs:   {kind: floor | open | pool | deck | lawn | planting | terrace | roof | landing, fi, room, poly (plan), yTop, thick}
 *   doors:   {fi, hinge:[x,y], y0, w, h, ang (rad, plan angle of the open leaf)}
 *   columns: {fi, at:[x,y], y0, y1, r}
 *   plants:  {kind: tree | shrub, at:[x,y], y0 (ground under it), h (total height), r (crown radius)} (drawing only)
 */
export function sceneModel(project, o = {}) {
  const ov = o.ov || project.assumptions || {}; const slab = o.slab; const tExt = o.tExt, tInt = o.tInt;
  if (!(slab > 0) || !(tExt > 0) || !(tInt > 0)) throw new Error('sceneModel: slab, tExt and tInt are required (from the results settings)');
  const pitch = floorH(project, 0) + slab; const railH = (project.fences || {}).railing ?? val('qty.railHeight', ov); const riser = val('stair.riser', ov), tread = val('stair.tread', ov);
  const boxes = [], slabs = [], doors = [], columns = [], floors = [], warnings = [], plants = [], landings = [];
  const all = project.floors.flatMap((f) => f.rooms.map((r) => r.poly)).flat();
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const b = xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } : { x0: 0, x1: 0, y0: 0, y1: 0 };
  const groundBox = project.floors[0] ? floorBox(project.floors[0]) : null; let prevPlaced = [], prevStairs = [], stairsNow = [];

  project.floors.forEach((fl, fi) => {
    prevStairs = stairsNow; stairsNow = [];
    const H = floorH(project, fi); const pitch = H + slab; const base = floorBase(project, fi, slab), z0 = base + slab; floors.push({ fi, base, z0, h: H });
    const above = project.floors[fi + 1] || null;
    // floor slabs: every room except light wells and voids; a stair room upstairs has no slab (the stair comes up
    // through it); a ground-floor open space (garden, open garage, court) is a thin paving at ground level (A)
    for (const r of fl.rooms) {
      if (r.type === 'shaft' || r.type === 'void' || (r.type === 'stairs' && fi > 0)) continue;
      if (r.type === 'open' && fi === 0) { // paving 8 cm; a pool's water at 2 cm; a lawn at 5 cm; a planting bed raised 35 cm in a kerb
        const k = ['pool', 'deck', 'lawn', 'planting'].includes(r.kind) ? r.kind : 'open'; const y = OPEN_TOP[k];
        slabs.push({ kind: k, fi, room: r.id, poly: r.poly, yTop: y, thick: y }); if (k === 'lawn' || k === 'planting') plants.push(...plantsIn(r, k, y)); continue;
      }
      slabs.push({ kind: r.type === 'terrace' ? 'terrace' : 'floor', fi, room: r.id, poly: r.poly, yTop: z0, thick: slab });
    }
    // roof: the parts of this floor the floor above does not cover (B: exact polygon subtraction, same as the
    // thermal roof area); terraces, light wells and open spaces have none
    for (const p of uncoveredPolys(fl, above)) slabs.push({ kind: 'roof', fi, room: p.room, poly: p.poly, yTop: z0 + H + slab, thick: slab });
    // a framed balcony (a terrace with "cover": true, A104's upper volume): a slab over it at the storey's top where
    // the floor above leaves it open, drawn as a roof so the parapet runs round it; its side walls follow below
    for (const r of fl.rooms) if (r.type === 'terrace' && r.cover) for (const p of uncoveredPolys({ rooms: [{ ...r, type: 'room' }] }, above)) slabs.push({ kind: 'roof', fi, room: r.id, poly: p.poly, yTop: z0 + H + slab, thick: slab, cover: true });

    const runs = buildWalls(fl); const { placed, rejected } = placeOpenings(fl, H, runs, tallLimit(project, fi, slab));
    const up = fi > 0 ? riseParts(prevPlaced, floorH(project, fi - 1), slab, runs).parts : []; prevPlaced = placed;
    const noSlab = new Set(fl.rooms.filter((r) => r.type === 'void' || (r.type === 'stairs' && fi > 0)).map((r) => r.id));
    for (const x of rejected) warnings.push({ key: 'view3d.openingSkipped', fi, op: x.op.id ?? null, reason: x.reason });
    const box = fi === 0 ? groundBox : floorBox(fl);
    // a curved stair is entered from its open side: its railing there stays open for 1 m at the first step, and at the
    // last step of the curved stair arriving from the floor below (phase 2, so one can walk onto and off it)
    const stairEnds = [];
    for (const r of fl.rooms) if (r.type === 'stairs' && r.stair && r.stair.style === 'curved') stairEnds.push(r.poly[0]);
    for (const r of (project.floors[fi - 1] || { rooms: [] }).rooms) if (r.type === 'stairs' && r.stair && r.stair.style === 'curved') stairEnds.push(r.poly[r.poly.length - 1]);
    for (const run of runs) {
      const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len, rot = Math.atan2(uy, ux);
      const pt = (s) => [run.x1 + ux * s, run.y1 + uy * s];
      if (run.rail) {
        let a = 0, b = run.len;
        for (const [gx, gy] of stairEnds) {
          const s = (gx - run.x1) * ux + (gy - run.y1) * uy, off = Math.abs((gx - run.x1) * uy - (gy - run.y1) * ux);
          if (off > 0.3 || s < -0.3 || s > run.len + 0.3) continue; if (s < run.len / 2) a = Math.max(a, 1); else b = Math.min(b, run.len - 1);
        }
        if (b - a > 0.05) boxes.push({ kind: 'rail', fi, run: run.key, at: pt((a + b) / 2), along: b - a, thick: 0.05, y0: z0, y1: z0 + railH, rot, shadow: false });
        continue;
      }
      const low = run.fence || run.parapet; const kind = run.parapet || (run.fence && fi > 0) ? 'parapet' : run.fence ? 'fence' : 'wall';
      const hh = low ? fenceHeight(run, fi, project, box, ov) : H;
      // a ground-floor fence stands on the ground, not on the house slab
      const y0 = run.fence && fi === 0 ? 0 : z0; const t = run.ext ? tExt : tInt;
      const ops = [...placed, ...up, ...screenCuts(fl, run, low)].filter((p) => p.run === run).map((p) => ({ ...p, from: p.pos - p.op.w / 2, to: p.pos + p.op.w / 2 })).sort((a, c) => a.from - c.from);
      // the slab band under a void or an upper stair's outside wall: wall too, except where a tall glass passes
      if (fi > 0 && run.ext && !low && noSlab.has(run.rooms[0])) {
        let c0 = 0; const band = (a, c) => { if (c - a > 1e-6) boxes.push({ kind, fi, run: run.key, room: run.rooms[0], ext: true, band: true, at: pt((a + c) / 2), along: c - a, thick: tExt, y0: base, y1: z0, rot, shadow: true }); };
        for (const p of ops.filter((q) => q.op.cont)) { band(c0, p.from); c0 = p.to; } band(c0, run.len);
      }
      // solid piece [from,to] between heights a..c. Only the run's two ends grow by t/2, so walls meet at corners
      // and openings keep their true width.
      const solid = (from, to, a, c) => {
        if (to - from < 1e-6 || c - a < 1e-6) return;
        const f = from - (from < 1e-6 ? t / 2 : 0), e = to + (to > run.len - 1e-6 ? t / 2 : 0);
        boxes.push({ kind, fi, run: run.key, room: run.rooms[0], ext: !!run.ext, at: pt((f + e) / 2), along: e - f, thick: t, y0: y0 + a, y1: y0 + c, rot, shadow: true });
      };
      let cur = 0;
      for (const p of ops) {
        solid(cur, p.from, 0, hh); const op = p.op; const sill = op.sill || 0;
        if (op.type === 'screen') { solid(p.from, p.to, 0, op.sill); solid(p.from, p.to, op.sill + op.h, hh); } // slats stand in the gap (extras)
        else if (op.cont) solid(p.from, p.to, op.h, hh); // the upper part of a tall window from the floor below: its glass is that floor's box
        else if (op.type === 'window') {
          solid(p.from, p.to, 0, sill); solid(p.from, p.to, sill + op.h, hh);
          boxes.push({ kind: 'glass', fi, run: run.key, room: op.room, op: op.id ?? null, at: pt(p.pos), along: op.w, thick: Math.min(0.03, t), y0: y0 + sill, y1: y0 + sill + op.h, rot, shadow: false });
        } else {
          solid(p.from, p.to, Math.min(op.h, hh), hh); // lintel above a door or doorless opening
          if (op.type === 'door') {
            // leaf open flat (90°) into its own room, so a doorway reads as open (B drew about 75°): hinge at the start or
            // end of the opening (swing sign), the leaf beside the opening, not across it
            const sw = op.swing === -1 ? -1 : 1; const hinge = pt(sw > 0 ? p.from : p.to);
            const own = fl.rooms.find((q) => q.id === op.room); const g = own ? groupId(fl, own) : op.room;
            const into = run.rooms[0] === g ? [-run.nrm[0], -run.nrm[1]] : [run.nrm[0], run.nrm[1]]; // nrm points away from rooms[0]
            const dx = into[0], dy = into[1];
            doors.push({ fi, op: op.id ?? null, room: op.room, hinge, y0, w: op.w, h: Math.min(op.h, hh), ang: Math.atan2(dy, dx) });
          }
        }
        cur = p.to;
      }
      solid(cur, run.len, 0, hh);
    }

    // things outside the rooms (floors[i].extras): slatted screens and outside stairs, standing on the ground on the
    // ground floor, on the floor surface above it
    const g0 = fi === 0 ? 0 : z0;
    for (const x of fl.extras || []) {
      if (x.type === 'screen') {
        const L = Math.hypot(x.x2 - x.x1, x.y2 - x.y1); if (L < 0.05) continue; const rot = Math.atan2(x.y2 - x.y1, x.x2 - x.x1); const n = Math.max(2, Math.floor(L / SLAT_PITCH));
        for (let j = 0; j < n; j++) { const s = (j + 0.5) / n; boxes.push({ kind: 'slat', fi, at: [x.x1 + (x.x2 - x.x1) * s, x.y1 + (x.y2 - x.y1) * s], along: SLAT_W, thick: SLAT_D, y0: g0 + (x.sill || 0), y1: g0 + (x.sill || 0) + x.h, rot, shadow: true }); }
      } else if (x.type === 'stair') {
        const ns = x.up === 'N' || x.up === 'S'; const L = ns ? x.d : x.w; const n = Math.max(2, Math.round(x.rise / riser)); const tread = L / n;
        for (let j = 0; j < n; j++) {
          const k = x.up === 'S' || x.up === 'E' ? j : n - 1 - j; // step j counted from the bottom
          const at = ns ? [x.x + x.w / 2, x.y + tread * (k + 0.5)] : [x.x + tread * (k + 0.5), x.y + x.d / 2];
          boxes.push({ kind: 'step', fi, at, along: ns ? x.w : tread, thick: ns ? tread : x.d, y0: g0, y1: g0 + x.rise * (j + 1) / n, rot: 0, shadow: true });
        }
        outsideStairTop(x, g0, ns, n, slabs, fi, boxes, landings, railH);
      }
    }
    coverSides(fl, fi, z0, H, tExt, project.street, boxes);
    roofParapets(fi, slabs, project.floors[fi + 1], landings, (project.fences || {}).parapet ?? val('qty.parapetHeight', ov), tExt, boxes);

    // stairs: steps from this floor's surface up to the next floor's surface (one storey pitch)
    for (const r of fl.rooms) {
      if (r.type !== 'stairs') continue;
      if (r.stair && r.stair.style === 'curved' && r.stair.centre) {
        const k = curvedSteps(r, H, riser); const rise = pitch / k.n, rm = (k.rad + k.rIn) / 2, tw = rm * Math.abs(k.sweep) / k.n * 1.04;
        for (let j = 0; j < k.n; j++) {
          const a = k.a0 + k.sweep * (j + 0.5) / k.n; // a radial step: its long side points at the centre
          boxes.push({ kind: 'step', fi, room: r.id, at: [k.cx + Math.cos(a) * rm, k.cy + Math.sin(a) * rm], along: k.rad - k.rIn, thick: tw, y0: z0 + rise * j, y1: z0 + rise * (j + 1), rot: a, shadow: true });
        }
        columns.push({ fi, at: [k.cx, k.cy], y0: z0, y1: z0 + pitch, r: 0.06 });
        continue;
      }
      // Which way it climbs follows the doorways (phase 2, so one can walk up it): the flights run along the side of the
      // room's box that puts this floor's doorway into the stair room and the floor above's doorway nearest an end of
      // the flights (the longer side when it is a tie or no doorway is known, as A and B); the bottom at the end of the
      // doorway below. Both doorways at the same end and the box at least 2 m across: two flights with a landing at
      // the far end (the usual dog-leg stair); else one straight flight. A stair to the roof (no floor above) over a
      // stair below climbs the same way as that one (stacked flights). No doorway known: one flight from x0 / y0 up.
      // Steps much shallower than the registry's tread count against a way, as a metre of doorway gap per 0.05 m short (a
      // 13 cm step across a 2.5 m stair room is not a stair one can climb; 0.25 m per metre let it win over a 0.5 m gap).
      const q = bbox(r.poly); const downs = stairDoors(fl, r.poly), ups = above ? stairDoors(above, r.poly) : [];
      const layout = (along) => {
        const L = along ? q.x1 - q.x0 : q.y1 - q.y0, D = along ? q.y1 - q.y0 : q.x1 - q.x0;
        const ax = (p) => (along ? p.x - q.x0 : p.y - q.y0), cr = (p) => (along ? p.y - q.y0 : p.x - q.x0); // along / across the flights
        const endOf = (pts) => { if (!pts.length) return null; const b = pts.reduce((a, p) => (Math.min(ax(p), L - ax(p)) < Math.min(ax(a), L - ax(a)) ? p : a)); return { end: ax(b) <= L - ax(b) ? 0 : 1, side: cr(b) <= D / 2 ? 0 : 1, gap: Math.min(ax(b), L - ax(b)), w: b.w }; };
        const lo = endOf(downs), hi = endOf(ups);
        const n = Math.max(8, Math.round(pitch / riser)); const dog = lo && hi && lo.end === hi.end && D >= 2;
        // a doorway in a long wall (not in the end wall) opens onto a floor: the flight starts past its far jamb (b0), and
        // a doorway above in a long wall is reached over a landing as deep (t0); a third of the run at most
        const off = (e) => (e && e.gap > 0.05 ? Math.min(L / 3, e.gap + e.w / 2) : 0); const b0 = off(lo);
        const bottomEnd = lo ? lo.end : hi ? 1 - hi.end : 0; const t0 = !dog && hi && hi.end !== bottomEnd ? off(hi) : 0;
        const go = dog ? (L - Math.min(1.2, Math.max(0.9, D / 2)) - b0) / Math.ceil(n / 2) : (L - b0 - t0) / n; // the depth of a step this way
        return { along, L, D, lo, hi, b0, t0, bottomEnd, score: (lo ? lo.gap : 0) + (hi ? hi.gap : 0) + 20 * Math.max(0, tread - go) + (along === (q.x1 - q.x0 >= q.y1 - q.y0) ? 0 : 0.01) };
      };
      const below = !ups.length && prevStairs.find((s) => Math.abs(s.q.x0 - q.x0) + Math.abs(s.q.x1 - q.x1) + Math.abs(s.q.y0 - q.y0) + Math.abs(s.q.y1 - q.y1) < 0.1);
      const lay = below ? below.lay : [layout(true), layout(false)].sort((a, b2) => a.score - b2.score)[0];
      stairsNow.push({ q, lay });
      const { along, L, D, lo, hi, b0, t0, bottomEnd } = lay;
      const n = Math.max(8, Math.round(pitch / riser)); const rise = pitch / n;
      const box = (s, c, ls, lc, y0, y1) => boxes.push({ kind: 'step', fi, room: r.id, at: along ? [q.x0 + s, q.y0 + c] : [q.x0 + c, q.y0 + s], along: along ? ls : lc, thick: along ? lc : ls, y0, y1, rot: 0, shadow: true });
      if (lo && hi && lo.end === hi.end && D >= 2) {
        const land = Math.min(1.2, Math.max(0.9, D / 2)); const n1 = Math.ceil(n / 2), n2 = n - n1; const run1 = (L - land - b0) / n1, run2 = (L - land) / n2;
        const s1 = lo.side, s2 = 1 - s1, half = D / 2; // the first flight on the side of the bottom doorway const half = D / 2;
        const sAt = (k, run, up) => (lo.end === 0 ? (up ? b0 + run * (k + 0.5) : L - land - run * (k + 0.5)) : (up ? L - b0 - run * (k + 0.5) : land + run * (k + 0.5)));
        for (let j = 0; j < n1; j++) box(sAt(j, run1, true), half * (s1 + 0.5), run1, half, z0 + rise * j, z0 + rise * (j + 1));
        box(lo.end === 0 ? L - land / 2 : land / 2, D / 2, land, D, z0 + rise * (n1 - 1), z0 + rise * n1); // the landing
        for (let j = 0; j < n2; j++) box(sAt(j, run2, false), half * (s2 + 0.5), run2, half, z0 + rise * (n1 + j), z0 + rise * (n1 + j + 1));
        // the doorway above on the same side as the one below: the second flight ends beside it, not at it, so a landing
        // at the top spans the first flight's half at that end (one riser thick, as the landing between the flights, over the first
        // steps; the headroom under it is the storey height less a few risers). Without it the stair ends at a wall.
        if (hi.side === s1) { const dep = Math.min(L / 3, Math.max(0.9, hi.gap + hi.w / 2)); box(lo.end === 0 ? dep / 2 : L - dep / 2, half * (s1 + 0.5), dep, half, z0 + pitch - rise, z0 + pitch); }
      } else {
        const fromHi = bottomEnd === 1; const run = (L - b0 - t0) / n;
        for (let j = 0; j < n; j++) box(fromHi ? L - b0 - run * (j + 0.5) : b0 + run * (j + 0.5), D / 2, run, D, z0 + rise * j, z0 + rise * (j + 1));
        if (t0 > 0) box(fromHi ? t0 / 2 : L - t0 / 2, D / 2, t0, D, z0 + pitch - rise, z0 + pitch); // the landing at the top, beside the doorway above
      }
    }
  });

  const top = houseTop(project, slab);
  return { pitch, wallH: project.wallH, slab, floors, boxes, slabs, doors, columns, plants, centre: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], size: Math.max(b.x1 - b.x0, b.y1 - b.y0), top, warnings };
}

const OPEN_TOP = { open: 0.08, pool: 0.02, deck: 0.08, lawn: 0.05, planting: 0.35 };

/**
 * The top of an outside stair (floors[i].extras): when a roof slab is at the height it climbs to, a landing 0.2 m thick
 * reaches from the flight across to that roof's nearest edge (up to 6 m away): beside the flight's top end when the roof
 * lies to one side (A102: the stair along the east side turns west onto the roof), or straight on from it. Railings
 * stand on the flight's open side and on the landing's two long sides. Without a roof at that height: no landing.
 */
function outsideStairTop(x, g0, ns, n, slabs, fi, boxes, landings, railH) {
  const topY = g0 + x.rise; let best = null;
  const end = x.up === 'N' ? [x.x + x.w / 2, x.y] : x.up === 'S' ? [x.x + x.w / 2, x.y + x.d] : x.up === 'W' ? [x.x, x.y + x.d / 2] : [x.x + x.w, x.y + x.d / 2];
  for (const sl of slabs) {
    if (sl.kind !== 'roof' || Math.abs(sl.yTop - topY) > 0.3) continue;
    sl.poly.forEach((a, k) => { const b = sl.poly[(k + 1) % sl.poly.length]; const q = nearestOn(a, b, end); const d = Math.hypot(q[0] - end[0], q[1] - end[1]); if (!best || d < best.d) best = { d, q, y: sl.yTop }; });
  }
  const W = Math.max(0.9, ns ? x.w : x.d); let rect = null; // x0, y0, x1, y1 in plan
  if (best && best.d <= 6) {
    const [px, py] = best.q;
    if (ns) { // the flight runs north–south: a roof to the west or east is reached beside the top end, else straight on
      const band = x.up === 'N' ? [x.y, x.y + W] : [x.y + x.d - W, x.y + x.d];
      if (px < x.x - 0.05) rect = [px - 0.1, band[0], x.x, band[1]]; else if (px > x.x + x.w + 0.05) rect = [x.x + x.w, band[0], px + 0.1, band[1]];
      else rect = x.up === 'N' ? [x.x, py - 0.1, x.x + x.w, x.y] : [x.x, x.y + x.d, x.x + x.w, py + 0.1];
    } else {
      const band = x.up === 'W' ? [x.x, x.x + W] : [x.x + x.w - W, x.x + x.w];
      if (py < x.y - 0.05) rect = [band[0], py - 0.1, band[1], x.y]; else if (py > x.y + x.d + 0.05) rect = [band[0], x.y + x.d, band[1], py + 0.1];
      else rect = x.up === 'W' ? [px - 0.1, x.y, x.x, x.y + x.d] : [x.x + x.w, x.y, px + 0.1, x.y + x.d];
    }
    if (rect[2] - rect[0] < 0.05 || rect[3] - rect[1] < 0.05) rect = null;
  }
  const yTop = best && rect ? best.y : topY;
  if (rect) {
    const [x0, y0, x1, y1] = rect; landings.push(rect);
    boxes.push({ kind: 'step', fi, at: [(x0 + x1) / 2, (y0 + y1) / 2], along: x1 - x0, thick: y1 - y0, y0: yTop - 0.2, y1: yTop, rot: 0, shadow: true, landing: true });
    const long = x1 - x0 >= y1 - y0; // railings on the two long sides
    for (const e of long ? [y0, y1] : [x0, x1]) boxes.push({ kind: 'rail', fi, at: long ? [(x0 + x1) / 2, e] : [e, (y0 + y1) / 2], along: long ? x1 - x0 : y1 - y0, thick: 0.05, y0: yTop, y1: yTop + railH, rot: long ? 0 : Math.PI / 2, shadow: false });
  }
  // the flight's railing, step by step, on the side away from the landing (else the west or south side)
  const L = ns ? x.d : x.w; const tr = L / n;
  const side = rect ? (ns ? (rect[0] < x.x ? x.x + x.w : x.x) : (rect[1] < x.y ? x.y + x.d : x.y)) : (ns ? x.x : x.y + x.d);
  for (let j = 0; j < n; j++) {
    const k = x.up === 'S' || x.up === 'E' ? j : n - 1 - j; const yy = g0 + x.rise * (j + 1) / n;
    boxes.push({ kind: 'rail', fi, at: ns ? [side, x.y + tr * (k + 0.5)] : [x.x + tr * (k + 0.5), side], along: tr, thick: 0.05, y0: yy, y1: yy + railH, rot: ns ? Math.PI / 2 : 0, shadow: false, stair: true });
  }
}
/** A point inside a polygon: its centroid, else the centroid of its largest convex piece. */
const insidePt = (P) => { const c = centroid(P); if (inPoly(P, c[0], c[1])) return c; let best = null, ba = -1; for (const q of convexPieces(P)) { const a = area(q); if (a > ba) { ba = a; best = q; } } return best ? centroid(best) : c; };
const nearestOn = (a, b, p) => { const vx = b[0] - a[0], vy = b[1] - a[1]; const L2 = vx * vx + vy * vy || 1e-12; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L2)); return [a[0] + t * vx, a[1] + t * vy]; };

/**
 * The side walls of a framed balcony (terrace "cover": true): its front is its open edge facing the street (else its
 * longest open edge); on each open edge square to the front with one end on the house, a wall the storey's height (under
 * the cover slab), a little thicker than the parapet or railing it stands over so that one does not show through. Its
 * edges along the house and its front stay as they are.
 */
function coverSides(fl, fi, z0, H, t, street, boxes) {
  const sv = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[street] || [0, 1];
  for (const r of fl.rooms) {
    if (r.type !== 'terrace' || !r.cover) continue;
    const house = fl.rooms.filter((q) => q !== r && !['terrace', 'open', 'shaft', 'void'].includes(q.type));
    const onHouse = (x, y) => house.some((q) => q.poly.some((a, k) => { const n = nearestOn(a, q.poly[(k + 1) % q.poly.length], [x, y]); return Math.hypot(n[0] - x, n[1] - y) < 0.05; }));
    const P = r.poly; let sa = 0; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; sa += a[0] * b[1] - b[0] * a[1]; });
    const edges = P.map((a, k) => { const b = P[(k + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      return { a, b, L, ux, uy, nx: sa > 0 ? uy : -uy, ny: sa > 0 ? -ux : ux, open: L >= 0.2 && !onHouse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; }).filter((e) => e.open);
    if (!edges.length) continue;
    const front = edges.find((e) => e.nx * sv[0] + e.ny * sv[1] > 0.7) || edges.reduce((p, q) => (q.L > p.L ? q : p));
    for (const e of edges) {
      if (Math.abs(e.ux * front.ux + e.uy * front.uy) > 0.3 || onHouse(e.a[0], e.a[1]) === onHouse(e.b[0], e.b[1])) continue; // not a side
      boxes.push({ kind: 'wall', fi, room: r.id, ext: true, cover: true, at: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], along: e.L + t, thick: t + 0.02, y0: z0, y1: z0 + H, rot: Math.atan2(e.uy, e.ux), shadow: true });
    }
  }
}

/**
 * The parapet round a roof (A104: 1.0 m all round): on every stretch of a roof slab's edge where, just outside it, there
 * is neither more roof of this floor, nor a room of the floor above (its wall or slab goes on there), nor a stair's
 * landing. A roof under a terrace of the floor above is that terrace's floor: its edge is the terrace's own. Round a light well this is the well's raised rim (A104's two boxes on the roof). Drawing only: the quantities
 * do not count it yet (a follow-up).
 */
function roofParapets(fi, slabs, above, landings, h, t, boxes) {
  const roofs = slabs.filter((sl) => sl.kind === 'roof' && sl.fi === fi); if (!roofs.length) return;
  const upper = above ? above.rooms.filter((r) => r.type !== 'shaft' && r.type !== 'void').map((r) => r.poly) : [];
  const cuts = [...roofs.flatMap((sl) => sl.poly), ...upper.flat()];
  const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const all = above ? above.rooms.map((r) => r.poly) : [];
  for (const sl of roofs) {
    const c = insidePt(sl.poly); if (all.some((q) => inside(q, c[0], c[1]))) continue; // under a terrace or a room of the floor above: its floor, not a roof
    const P = sl.poly; let sa = 0; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; sa += a[0] * b[1] - b[0] * a[1]; }); const ccw = sa > 0;
    P.forEach((a, k) => {
      const b = P[(k + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; const nx = ccw ? uy : -uy, ny = ccw ? -ux : ux; // outward
      const at = (pts, tol) => pts.map((c) => [(c[0] - a[0]) * ux + (c[1] - a[1]) * uy, Math.abs((c[0] - a[0]) * uy - (c[1] - a[1]) * ux)]).filter(([s, d]) => s > 0.01 && s < L - 0.01 && d < tol).map(([s]) => s);
      const ss = [0, L, ...at(cuts, 0.02), ...at(landings.flatMap(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]), 0.3)].sort((p, q) => p - q); // split at corners and at a landing's sides
      let run = null; const flush = () => { if (run && run[1] - run[0] > 0.05) { const m = (run[0] + run[1]) / 2; boxes.push({ kind: 'parapet', fi, roof: true, at: [a[0] + ux * m - nx * t / 2, a[1] + uy * m - ny * t / 2], along: run[1] - run[0] + (run[0] < 0.01 ? t / 2 : 0) + (run[1] > L - 0.01 ? t / 2 : 0), thick: t, y0: sl.yTop, y1: sl.yTop + h, rot: Math.atan2(uy, ux), shadow: true }); } run = null; };
      for (let i = 0; i + 1 < ss.length; i++) {
        const s0 = ss[i], s1 = ss[i + 1]; if (s1 - s0 < 0.01) continue; const m = (s0 + s1) / 2; const qx = a[0] + ux * m + nx * 0.05, qy = a[1] + uy * m + ny * 0.05;
        const open = !roofs.some((o) => o !== sl && inside(o.poly, qx, qy)) && !upper.some((q) => inside(q, qx, qy)) && !landings.some(([x0, y0, x1, y1]) => qx > x0 - 0.05 && qx < x1 + 0.05 && qy > y0 - 0.05 && qy < y1 + 0.05);
        if (open) run = run ? [run[0], s1] : [s0, s1]; else flush();
      }
      flush();
    });
  }
}

/**
 * Plants in a lawn or a planting bed (a drawing choice, not a planting plan): a bed gets a row of shrubs about every
 * 0.9 m along its long side; a lawn gets one small tree per 30 m² (at most four), kept 1.2 m from its edges, and shrubs in
 * its corners. Placed the same way every time (no random numbers), so a picture can be made again.
 */
function plantsIn(r, k, y0) {
  const out = []; const bb = bbox(r.poly); const w = bb.x1 - bb.x0, d = bb.y1 - bb.y0; let seed = [...String(r.id)].reduce((t, c) => t * 31 + c.charCodeAt(0), 7) >>> 0;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296); const inside = (x, y) => { let c = false; const P = r.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  if (k === 'planting') {
    const along = w >= d; const L = along ? w : d; const n = Math.max(1, Math.round(L / 0.9));
    for (let i = 0; i < n; i++) { const s = (i + 0.5) / n; const x = along ? bb.x0 + w * s : bb.x0 + w / 2, y = along ? bb.y0 + d / 2 : bb.y0 + d * s; if (inside(x, y)) out.push({ kind: 'shrub', at: [x, y], y0, h: 0.7 + rnd() * 0.6, r: 0.35 + rnd() * 0.15 }); }
    return out;
  }
  const A = area(r.poly), nt = Math.min(4, Math.floor(A / 30)); const pts = [];
  for (let gx = bb.x0 + 1.2; gx <= bb.x1 - 1.2; gx += 0.6) for (let gy = bb.y0 + 1.2; gy <= bb.y1 - 1.2; gy += 0.6) if (inside(gx, gy) && [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([ex, ey]) => inside(gx + ex, gy + ey))) pts.push([gx, gy]);
  for (let i = 0; i < nt && pts.length; i++) { // spread: each next tree the point furthest from those placed
    const p = i === 0 ? pts[Math.floor(rnd() * pts.length)] : pts.reduce((a, q) => (Math.min(...out.map((o) => Math.hypot(o.at[0] - q[0], o.at[1] - q[1]))) > Math.min(...out.map((o) => Math.hypot(o.at[0] - a[0], o.at[1] - a[1]))) ? q : a));
    out.push({ kind: 'tree', at: p, y0, h: 3.5 + rnd() * 1.5, r: 1.1 + rnd() * 0.4 });
  }
  for (const [cx, cy] of [[bb.x0 + 0.5, bb.y0 + 0.5], [bb.x1 - 0.5, bb.y0 + 0.5], [bb.x0 + 0.5, bb.y1 - 0.5], [bb.x1 - 0.5, bb.y1 - 0.5]]) if (inside(cx, cy) && rnd() < 0.6) out.push({ kind: 'shrub', at: [cx, cy], y0, h: 0.6 + rnd() * 0.5, r: 0.3 + rnd() * 0.15 });
  return out;
}

/** Doorways (doors and doorless openings) of a floor that lie on the edge of a stair room's polygon. */
function stairDoors(fl, poly) {
  const out = [];
  for (const op of fl.openings || []) {
    if (op.type === 'window') continue; const own = fl.rooms.find((q) => q.id === op.room); const p = own && openingPoint(own, op); if (!p) continue;
    if (poly.some((a, i) => { const b = poly[(i + 1) % poly.length]; const vx = b[0] - a[0], vy = b[1] - a[1]; const L2 = vx * vx + vy * vy || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a[0]) * vx + (p.y - a[1]) * vy) / L2)); return Math.hypot(p.x - a[0] - t * vx, p.y - a[1] - t * vy) < 0.05; })) out.push({ ...p, w: op.w || 0.9 });
  }
  return out;
}

// a slatted screen: 4 cm slats, 6 cm deep, one every 12 cm (a drawing choice, not a measured product)
const SLAT_W = 0.04, SLAT_D = 0.06, SLAT_PITCH = 0.12;
/** The stretch of a fence or parapet run that a slatted screen of this floor replaces (same line, within 5 cm). */
function screenCuts(fl, run, low) {
  if (!low) return []; const out = []; const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len;
  for (const x of fl.extras || []) {
    if (x.type !== 'screen') continue; const off = (px, py) => Math.abs((px - run.x1) * uy - (py - run.y1) * ux);
    if (off(x.x1, x.y1) > 0.05 || off(x.x2, x.y2) > 0.05) continue;
    const s1 = (x.x1 - run.x1) * ux + (x.y1 - run.y1) * uy, s2 = (x.x2 - run.x1) * ux + (x.y2 - run.y1) * uy;
    const a = Math.max(0, Math.min(s1, s2)), b = Math.min(run.len, Math.max(s1, s2)); if (b - a < 0.05) continue;
    out.push({ op: { type: 'screen', sill: x.sill || 0, h: x.h, w: b - a }, run, pos: (a + b) / 2 });
  }
  return out;
}

/**
 * Unit vector toward the sun in the 3D scene (x = plan x, y = up, z = plan y), for a site and plan north.
 * The same solarPos() and planDir() as the calculations (calc/sunpos.js, calc/well.js), so the picture and the numbers
 * use one sun. Returns also alt/az (deg) for the label.
 */
export function sunVector(site, north, month, day, hour) {
  const s = solarPos(site.lat, site.lon, site.tz, month, day, hour); const [px, py] = planDir(s.az, north || 0);
  const ca = Math.cos(s.alt * D2R);
  return { x: px * ca, y: Math.sin(s.alt * D2R), z: py * ca, alt: s.alt, az: s.az, up: s.alt > 0 };
}
