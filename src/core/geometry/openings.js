// Openings (doors, windows, doorless openings) are stored by room + edge + `at` (distance of the centre from corner
// `edge` along edge → edge+1). This module puts them on the wall runs built by walls.js.
// Fit rule (same in A and B, `addOpeningOnRun`): w ≤ run length − 0.2 m and sill + h ≤ wall height; the centre is
// clamped so 0.1 m of wall stays at each end. A window with `rise: 2` (glass through two storeys, beside a stair or
// over a hall) may reach `tallH` instead: its own wall, the slab and the wall above (geometry/heights.js tallLimit).
import { buildWalls, groupId } from './walls.js';

export const END_MARGIN = 0.1; // m of wall left at each end of a run (A and B)

/** Point on the room edge where the opening's centre is. */
export function openingPoint(room, op) {
  const P = room.poly; const k = op.edge; if (!(k >= 0 && k < P.length)) return null;
  const a = P[k], b = P[(k + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return null;
  const t = op.at == null ? L / 2 : Math.max(0, Math.min(L, op.at));
  return { x: a[0] + (b[0] - a[0]) / L * t, y: a[1] + (b[1] - a[1]) / L * t, edgeLen: L };
}

/**
 * Resolve every opening of a floor to a wall run.
 * @returns {{placed:Array<{op,run,pos}>, rejected:Array<{op,reason}>, runs}}
 */
export function placeOpenings(floor, wallH, runs = buildWalls(floor), tallH = null) {
  const placed = [], rejected = [];
  for (const op of floor.openings || []) {
    const room = floor.rooms.find((r) => r.id === op.room);
    if (!room) { rejected.push({ op, reason: 'room-missing' }); continue; }
    const p = openingPoint(room, op); if (!p) { rejected.push({ op, reason: 'edge-missing' }); continue; }
    const g = groupId(floor, room); let best = null, bd = 1e-3;
    for (const run of runs) {
      if (run.rooms[0] !== g && run.rooms[1] !== g) continue;
      const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len;
      const s = (p.x - run.x1) * ux + (p.y - run.y1) * uy; if (s < -1e-6 || s > run.len + 1e-6) continue;
      // a wall shared over a small overlap stands on the other room's line, snap.d from this room's edge (walls.js)
      const off = run.snap && run.snap.g === g ? run.snap.d : 0;
      const d = Math.abs(Math.hypot(run.x1 + ux * s - p.x, run.y1 + uy * s - p.y) - off); if (d < bd) { bd = d; best = { run, s }; }
    }
    if (!best) { rejected.push({ op, reason: 'no-wall' }); continue; }
    const { run } = best;
    if (op.w > run.len - 2 * END_MARGIN + 1e-6) { rejected.push({ op, reason: 'too-wide', runLen: run.len }); continue; }
    const lim = op.rise === 2 && op.type === 'window' && tallH ? tallH : wallH;
    if ((op.sill || 0) + op.h > lim + 1e-6) { rejected.push({ op, reason: 'too-tall' }); continue; }
    const pos = Math.max(op.w / 2 + END_MARGIN, Math.min(run.len - op.w / 2 - END_MARGIN, best.s));
    placed.push({ op, run, pos });
  }
  return { placed, rejected, runs };
}

/** Does a placed opening rise above its own floor's wall (a rise-2 window taller than the wall)? */
export const risesAbove = (p, wallH) => p.op.rise === 2 && (p.op.sill || 0) + p.op.h > wallH + 1e-6;

/**
 * The upper part of every rise-2 window of the floor below, on this floor's wall runs: the same line, the same outward
 * side. Each is {op, run, pos} with op = {...the window, sill: 0, h: the part above this floor's wall base, cont: true,
 * of: the window's id}: the 3D cuts the wall for it and the wall areas leave it out, but its glass is counted once, on
 * the floor where the window starts. A part with no wall here (the line is not this floor's outside wall) is listed in
 * `lost` (the plan check says so).
 * @param lowerPlaced the floor below's placed openings; lowerH its wall height; slab the slab thickness
 */
export function riseParts(lowerPlaced, lowerH, slab, runs) {
  const parts = [], lost = [];
  for (const p of lowerPlaced) {
    if (!risesAbove(p, lowerH)) continue;
    const r = p.run; const ux = (r.x2 - r.x1) / r.len, uy = (r.y2 - r.y1) / r.len;
    const cx = r.x1 + ux * p.pos, cy = r.y1 + uy * p.pos; let best = null;
    for (const q of runs) {
      if (!q.ext || q.dir !== r.dir || q.nrm[0] !== r.nrm[0] || q.nrm[1] !== r.nrm[1]) continue;
      const vx = (q.x2 - q.x1) / q.len, vy = (q.y2 - q.y1) / q.len; const s = (cx - q.x1) * vx + (cy - q.y1) * vy;
      if (s < p.op.w / 2 - 1e-6 || s > q.len - p.op.w / 2 + 1e-6) continue;
      if (Math.hypot(q.x1 + vx * s - cx, q.y1 + vy * s - cy) > 1e-3) continue;
      best = { run: q, pos: s }; break;
    }
    const h = (p.op.sill || 0) + p.op.h - (lowerH + slab);
    if (!best) { lost.push({ op: p.op }); continue; }
    if (h > 1e-6) parts.push({ op: { ...p.op, id: (p.op.id ?? 'o') + '^', sill: 0, h, cont: true, of: p.op.id ?? null }, run: best.run, pos: best.pos });
  }
  return { parts, lost };
}
