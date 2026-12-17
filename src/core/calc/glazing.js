// Glass: angle-dependent transmission (A) and the shade of the window reveal (A).
import { val } from '../assumptions/registry.js';
const D2R = Math.PI / 180;

/** SHGC(θ)/SHGC(0) by linear interpolation in the table `glass.angular` (θ = incidence angle, degrees). */
export function angFactor(theta, ov = {}) {
  const ANG = val('glass.angular', ov);
  for (let i = 1; i < ANG.length; i++) if (theta <= ANG[i][0]) { const [a0, f0] = ANG[i - 1], [a1, f1] = ANG[i]; return f0 + (f1 - f0) * (theta - a0) / (a1 - a0); }
  return 0;
}

/** Hemispherical (diffuse) average of the angular table: 2∫₀^{π/2} f(θ) sinθ cosθ dθ. Used to check glass.diffuseFactor. */
export function hemisphericalAverage(ov = {}, n = 9000) {
  let s = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 90, r = t * D2R; s += angFactor(t, ov) * 2 * Math.sin(r) * Math.cos(r) * (Math.PI / 2 / n); }
  return s;
}

/**
 * Sunlit fraction of the glass behind a reveal of depth d (glass set back from the wall face), A's rule:
 * the side reveal shades a strip d·|tan γ| wide, the head shades a strip d·tan(β)/cos(γ) high.
 * alt β and relative azimuth γ (sun azimuth − facade azimuth) in degrees.
 */
export function revealSunlit(w, h, d, alt, gamma) {
  const g = gamma * D2R; if (Math.cos(alt * D2R) * Math.cos(g) <= 0) return 0;
  const tg = Math.abs(Math.tan(g)), tp = Math.tan(alt * D2R) / Math.cos(g);
  const sw = Math.min(w, d * tg), sh = Math.min(h, d * tp);
  return Math.max(0, w - sw) * Math.max(0, h - sh) / (w * h);
}

// Overhang above a window (Model and drawings, Phase 1): a balcony or an upper floor that stands out over the wall.
// Its shadow is the standard overhang construction (ASHRAE Handbook—Fundamentals, the fenestration chapter: the shadow
// of a horizontal projection falls P·tan(β)/cos(γ) down the wall and P·tan(γ) sideways). Here the projection may vary
// along the wall (a balcony narrower or wider than the window), so it is a profile:
//   oh = {G: gap from the glass top up to the projection's underside (m), segs: [[x0, x1, P]]: along the wall in the
//         window's own coordinate (0 = its left edge seen from outside, w = its right edge), P the depth out from the
//         glass (m)}
// The glass is cut into ROWS horizontal strips below the reveal head's shadow; in each strip the reveal leaves one
// lit interval and the overhang shades every x whose sun ray reaches the projection's underside within its depth.
// With no overhang this is exactly revealSunlit (each strip keeps w − d·|tan γ|).
const OH_ROWS = 24;
export function shadedSunlit(w, h, d, alt, gamma, oh) {
  if (!oh || !oh.segs || !oh.segs.length) return revealSunlit(w, h, d, alt, gamma);
  const g = gamma * D2R; if (Math.cos(alt * D2R) * Math.cos(g) <= 0) return 0;
  const tg = Math.tan(g), tp = Math.tan(alt * D2R) / Math.cos(g); if (!(tp > 0)) return revealSunlit(w, h, d, alt, gamma);
  const sw = Math.min(w, d * Math.abs(tg)), sh = Math.min(h, d * tp); if (sh >= h || sw >= w) return 0;
  // sun on the left (γ > 0) → the left jamb shades the left strip; on the right → the right strip
  const L0 = tg > 0 ? sw : 0, L1 = tg > 0 ? w : w - sw; let lit = 0;
  for (let j = 0; j < OH_ROWS; j++) {
    const u = sh + (h - sh) * (j + 0.5) / OH_ROWS; // depth of the strip below the glass top
    const q = (u + oh.G) / tp; const shift = q * tg; // the ray from x meets the underside q out, at x − shift
    const cut = [];
    for (const [a, b, P] of oh.segs) if (P >= q - 1e-9) cut.push([Math.max(L0, a + shift), Math.min(L1, b + shift)]);
    cut.sort((m, n) => m[0] - n[0]); let shaded = 0, end = L0;
    for (const [a, b] of cut) { const s0 = Math.max(a, end); if (b > s0) { shaded += b - s0; end = b; } }
    lit += Math.max(0, L1 - L0 - shaded);
  }
  return lit * (h - sh) / OH_ROWS / (w * h);
}
