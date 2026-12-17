// Exposed roof: the parts of a floor not covered by the floor above. Ported from B v2.8 `uncoveredPolys` (exact polygon
// subtraction). A used 0.25 m strips, which equals this result for grid-aligned rectangles.
import { convexPieces, subtractConvex, area, bbox } from './polygon.js';

/** Types that have no roof slab of their own (open to the sky). */
export const OPEN_SKY = new Set(['shaft', 'terrace', 'open']);

/**
 * Convex polygons of `floor` (except open-sky spaces) not covered by any room of `above` (except its open-sky spaces).
 * above = null → the whole floor footprint is roof.
 */
export function uncoveredPolys(floor, above, { skyAbove = OPEN_SKY } = {}) {
  // skyAbove: room types of the floor above that do NOT cover. Thermal roof: terrace does not cover (sun reaches the
  // slab). Concrete take-off passes a set without 'terrace', because the terrace slab is counted on its own floor.
  const cutters = above ? above.rooms.filter((r) => !skyAbove.has(r.type)).flatMap((r) => convexPieces(r.poly)) : [];
  const cb = cutters.map(bbox); const out = [];
  for (const r of floor.rooms) {
    if (OPEN_SKY.has(r.type) || r.type === 'void') continue;
    for (const S of convexPieces(r.poly)) {
      let pcs = [S]; const sb = bbox(S);
      cutters.forEach((C, k) => {
        const b = cb[k]; if (b.x0 >= sb.x1 - 1e-9 || b.x1 <= sb.x0 + 1e-9 || b.y0 >= sb.y1 - 1e-9 || b.y1 <= sb.y0 + 1e-9) return;
        pcs = pcs.flatMap((P) => subtractConvex(P, C));
      });
      out.push(...pcs.filter((P) => area(P) > 1e-6).map((P) => ({ room: r.id, poly: P })));
    }
  }
  return out;
}

export const roofArea = (floor, above) => uncoveredPolys(floor, above).reduce((s, p) => s + area(p.poly), 0);
