// What stands out over a window (Model and drawings, Phase 1): the slab of a floor above that reaches beyond this
// wall — a balcony, a terrace or an upper floor built out over the facade. Pure geometry from the plan: for each
// 5 cm along the wall, how far out the slab above covers, measured straight out from the wall line. The result is the
// profile glazing.js shadedSunlit takes ({G, segs}). Light wells, voids, open yards and an upper stair carry no slab.
// Only slab over OUTSIDE space counts: a point inside a room or stair of the window's own floor is a wall beside the
// window, not a projection (a window in a light well is left to the light-well rule, calc/well.js).
import { inPoly } from './polygon.js';

const STEP = 0.05; // m, along the wall and outwards
const REACH = 4; // m beyond each side of the window that can still shade it
const MAXOUT = 4; // m: deepest projection looked for
const FIRST = 0.05; // m: a slab edge within 5 cm of the wall line is the same wall face, not a projection

const slabRooms = (F, fa) => F.rooms.filter((r) => !['shaft', 'void', 'open'].includes(r.type) && !(r.type === 'stairs' && fa > 0));

/**
 * @param F the floor whose slab is above the window (index fa); own the window's floor; run, pos, w: the window on its run
 * @param reveal the glass set-back from the wall face (m): the depth is counted from the glass
 * @param G the gap from the glass top up to that slab's underside (m)
 * @returns {{G, segs:[[x0,x1,P]], depth} | null} null when nothing stands out
 */
export function overhangOver(F, fa, own, run, pos, w, reveal, G) {
  if (!F) return null; const rooms = slabRooms(F, fa); if (!rooms.length) return null;
  const inside = own.rooms.filter((r) => r.type === 'room' || r.type === 'stairs' || r.type === 'void');
  const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len, nx = run.nrm[0], ny = run.nrm[1];
  // plan y grows downwards: the run runs left to right, seen from outside, when ux·ny − uy·nx > 0
  const ltr = ux * ny - uy * nx > 0; const covered = (x, y) => rooms.some((r) => inPoly(r.poly, x, y)) && !inside.some((r) => inPoly(r.poly, x, y));
  const segs = []; let any = false, deepest = 0;
  for (let x = -REACH; x < w + REACH - 1e-9; x += STEP) {
    const xc = x + STEP / 2; const s = ltr ? pos - w / 2 + xc : pos + w / 2 - xc;
    const px = run.x1 + ux * s, py = run.y1 + uy * s; let d = 0;
    for (let t = FIRST; t <= MAXOUT + 1e-9; t += STEP) { if (!covered(px + nx * t, py + ny * t)) break; d = t + STEP / 2; }
    if (d <= 0) continue; any = true; const P = Math.round((d + reveal) * 1000) / 1000; deepest = Math.max(deepest, d);
    const last = segs[segs.length - 1];
    if (last && Math.abs(last[1] - x) < 1e-6 && last[2] === P) last[1] = x + STEP; else segs.push([x, x + STEP, P]);
  }
  if (!any) return null;
  return { G: Math.max(0, G), segs: segs.map(([a, b, P]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000, P]), depth: Math.round(deepest * 100) / 100 };
}
