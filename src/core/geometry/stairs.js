// Stairs geometry. Curved stair ported from B v2.8 (`curvedStairGeom`, `curvedSteps`).
import { r2, area } from './polygon.js';

export const STAIR_SEG = 16; // arc drawn as 16 straight pieces (0.2 % shorter than the true arc)

/**
 * Semicircular stair inside rectangle q = {x,y,w,h}; its straight side (the diameter) is open on side s (N/S/E/W).
 * Returns the stair outline (closing edge = the open diameter), the corner pieces left behind the arc, and metadata.
 */
export function curvedStairGeom(q, s) {
  const E = s === 'E', W = s === 'W', S = s === 'S';
  const Wd = (E || W) ? q.w : q.h, L = (E || W) ? q.h : q.w;
  const map = (u, v) => (E ? [q.x + u, q.y + v] : W ? [q.x + q.w - u, q.y + v] : S ? [q.x + v, q.y + u] : [q.x + v, q.y + q.h - u]);
  const g = (pt) => { const m = map(pt[0], pt[1]); return [r2(m[0]), r2(m[1])]; };
  const rad = Math.min(L / 2, Wd), cu = Wd, cv = L / 2, mid = STAIR_SEG / 2;
  const arcL = [];
  for (let k = 0; k <= STAIR_SEG; k++) { const a = (270 - 180 * k / STAIR_SEG) * Math.PI / 180; arcL.push([cu + rad * Math.cos(a), cv + rad * Math.sin(a)]); }
  const clean = (P) => {
    const out = []; for (const p of P.map(g)) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-6) out.push(p);
    while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
    return out;
  };
  const L1 = clean([[0, 0], [cu, 0], ...arcL.slice(0, mid + 1), [0, cv]]), L2 = clean([[0, cv], ...arcL.slice(mid), [cu, L], [0, L]]);
  const poly = clean(arcL);
  return {
    poly,
    leftovers: [L1, L2].filter((P) => P.length >= 3 && area(P) > 0.01),
    stair: { style: 'curved', open: s, centre: g([cu, cv]), radius: r2(rad), openEdge: poly.length - 1, src: { x: q.x, y: q.y, w: q.w, h: q.h } },
  };
}

/** Steps of a curved stair for 3D/plan: centre, radii, start angle, signed sweep (±π), riser count. */
export function curvedSteps(stairRoom, wallH, riserMax = 0.17) {
  const st = stairRoom.stair, P = stairRoom.poly, [cx, cy] = st.centre;
  const a0 = Math.atan2(P[0][1] - cy, P[0][0] - cx), am = Math.atan2(P[Math.floor(P.length / 2)][1] - cy, P[Math.floor(P.length / 2)][0] - cx);
  const d = ((am - a0) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; const sweep = d > 0 ? Math.PI : -Math.PI;
  const rad = st.radius, rIn = Math.max(0.3, Math.min(rad * 0.5, rad - 0.9));
  return { cx, cy, rad, rIn, a0, sweep, n: Math.max(10, Math.round((wallH + 0.15) / riserMax)) };
}
