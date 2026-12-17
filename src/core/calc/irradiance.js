// Clear-sky irradiance on a surface (A's model). B's Meinel beam-only model is kept for the A-vs-B comparison tests only.
import { val } from '../assumptions/registry.js';
const D2R = Math.PI / 180;

/** ASHRAE A/B/C clear sky on the 21st of `month`: beam normal DNI = cn·A·exp(−B/sin β); horizontal sky diffuse = C·DNI. */
export function clearSky(alt, month, cn, ov = {}) {
  if (alt <= 0) return { dni: 0, dhi: 0 };
  const [A, B, C] = val('sun.ashrae.ABC', ov)[month - 1];
  const dni = cn * A * Math.exp(-B / Math.sin(alt * D2R));
  return { dni, dhi: C * dni };
}

/** ASHRAE Y: sky diffuse on a vertical surface ÷ on a horizontal one, from cos(incidence). */
export const Yfactor = (cosI) => (cosI > -0.2 ? 0.55 + 0.437 * cosI + 0.313 * cosI * cosI : 0.45);

/** cos(incidence) on a vertical surface whose outward normal has compass azimuth `faceAz`. */
export const cosIncVertical = (alt, az, faceAz) => Math.cos(alt * D2R) * Math.cos((az - faceAz) * D2R);

/**
 * Irradiance components on a vertical surface (W/m²). skyF scales sky diffuse (light-well obstruction);
 * groundOn=false drops ground reflection (window in a light well, A's rule).
 */
export function verticalIrradiance(s, cs, faceAz, { albedo, skyF = 1, groundOn = true, groundView = 0.5 }) {
  if (s.alt <= 0) return { cosI: 0, beam: 0, sky: 0, ground: 0 };
  const cosI = cosIncVertical(s.alt, s.az, faceAz);
  const beam = cs.dni * Math.max(0, cosI);
  const sky = cs.dhi * Yfactor(cosI) * skyF;
  const ghi = cs.dni * Math.sin(s.alt * D2R) + cs.dhi;
  const ground = groundOn ? ghi * albedo * groundView : 0;
  return { cosI, beam, sky, ground, ghi };
}

/** Horizontal (roof) irradiance: beam·sin β + sky diffuse. */
export function horizontalIrradiance(s, cs) {
  if (s.alt <= 0) return 0;
  return cs.dni * Math.sin(s.alt * D2R) + cs.dhi;
}

/** B's model (beam only): 1361·0.7^(AM^0.678), Kasten–Young air mass. Not used by v3 results; kept for comparison. */
export function meinelDNI(alt) {
  if (alt <= 0) return 0;
  const am = 1 / (Math.sin(alt * D2R) + 0.50572 * Math.pow(alt + 6.07995, -1.6364));
  return 1361 * Math.pow(0.7, Math.pow(am, 0.678));
}
