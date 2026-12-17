// Sun position. NOAA GML "General Solar Position Calculations" (Spencer 1971 series). Identical to A and B `solarPos`.
// Azimuth: degrees clockwise from true north. Altitude: degrees above the horizon (no refraction).
const D2R = Math.PI / 180;
export const DOY0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * @param lat deg (+N), lon deg (+E), tz hours (+E of UTC), month 1–12, day 1–31, hourDec local clock time (h)
 * @returns {{alt:number, az:number, decl:number, eqt:number, ha:number}} degrees; eqt in minutes; ha hour angle (deg)
 */
export function solarPos(lat, lon, tz, month, day, hourDec) {
  const doy = DOY0[month - 1] + day;
  const g = 2 * Math.PI / 365 * (doy - 1 + (hourDec - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = hourDec * 60 + eqt + 4 * lon - 60 * tz, ha = (tst / 4 - 180) * D2R, la = lat * D2R;
  const cosz = Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha);
  const z = Math.acos(Math.max(-1, Math.min(1, cosz)));
  let az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(decl) - Math.sin(la) * Math.cos(z)) / (Math.cos(la) * Math.sin(z))))) / D2R;
  if (ha > 0) az = 360 - az;
  return { alt: 90 - z / D2R, az, decl: decl / D2R, eqt, ha: ha / D2R };
}

/** Sun positions for one design day at the centres of 5-min steps: rows[h][k], h = 0..23, k = 0..11 (as A `solarCache`). */
export function sunDay(site, month, day = 21) {
  const rows = [];
  for (let h = 0; h < 24; h++) { const row = []; for (let k = 0; k < 12; k++) row.push(solarPos(site.lat, site.lon, site.tz, month, day, h + (k + 0.5) / 12)); rows.push(row); }
  return rows;
}
