// A window that faces a light well (منور). Two models:
//  • profile (A): the well is treated as infinitely long along the facade, depth D in front of the window, far wall
//    hAbove above the window centre; beam blocked when tan(profile angle) < hAbove/D; sky factor 1 − sin(atan(hAbove/D)).
//  • ray (B, v3 default): exact ray from the window centre toward the sun through the real well outline (any shape);
//    blocked if the ray leaves the outline below the top of the building. v3 adds the matching sky factor by
//    integrating the obstruction angle over azimuth (3-D, cos² weighting), which equals A's factor for an infinitely
//    long well (checked in tests/unit/sun.test.js).
const D2R = Math.PI / 180;

/** Horizontal distance from point p along plan direction (dx,dy) to where the ray leaves polygon P. Infinity if never. */
export function exitDistance(P, px, py, dx, dy) {
  let L = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]; const ex = b[0] - a[0], ey = b[1] - a[1]; const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - px) * ey - (a[1] - py) * ex) / den, u = ((a[0] - px) * dy - (a[1] - py) * dx) / den;
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) L = Math.min(L, t);
  }
  return L;
}

/** Plan direction (screen coords, y down) toward compass azimuth az, given the plan's north angle. Same as B. */
export const planDir = (az, north) => { const a = (az + north) * D2R; return [Math.sin(a), -Math.cos(a)]; };

/** B's ray-cast blocker. well = {poly, px, py, hAbove (building top − window centre height), north}. */
export function rayBlocker(well) {
  return (az, alt) => {
    const [dx, dy] = planDir(az, well.north || 0); const L = exitDistance(well.poly, well.px, well.py, dx, dy);
    if (!isFinite(L) || L < 0) return true;
    return L * Math.tan(alt * D2R) < well.hAbove;
  };
}

/** A's profile blocker for a well of depth D in front of a facade with compass azimuth faceAz. */
export function profileBlocker(D, hAbove, faceAz) {
  return (az, alt) => { const g = (az - faceAz) * D2R; const tp = Math.tan(alt * D2R) / Math.cos(g); return tp < hAbove / D; };
}

export const profileSkyFactor = (D, hAbove) => 1 - Math.sin(Math.atan(hAbove / D));

/**
 * Sky factor of a vertical window in a well of any shape, relative to an unobstructed vertical window:
 * F = ∫ cosφ ∫_{β(φ)}^{π/2} cos²a da dφ ÷ (π/2), φ = azimuth relative to the window normal (−90°…90°),
 * β(φ) = atan(hAbove / L(φ)) with L the exit distance in that direction.
 */
export function raySkyFactor(well, faceAz, n = 180) {
  let s = 0; const dphi = Math.PI / n;
  for (let i = 0; i < n; i++) {
    const phi = -Math.PI / 2 + (i + 0.5) * dphi; const [dx, dy] = planDir(faceAz + phi / D2R, well.north || 0);
    const L = exitDistance(well.poly, well.px, well.py, dx, dy);
    const beta = !isFinite(L) ? 0 : Math.atan(well.hAbove / Math.max(L, 1e-9));
    const inner = (Math.PI / 2 - beta) / 2 - Math.sin(2 * beta) / 4; // ∫_β^{π/2} cos²a da
    s += Math.cos(phi) * inner * dphi;
  }
  return s / (Math.PI / 2);
}
