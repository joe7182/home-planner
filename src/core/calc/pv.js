// Solar PV sizing (A `solarCalc`), with v3's irradiation source: PVGIS monthly data embedded at build time when the city
// is covered, else A's clear-sky estimate × sky factors, marked "estimate (clear-sky)".
import { solarPos, DAYS } from './sunpos.js';
import { clearSky } from './irradiance.js';
import { PVGIS_MONTHLY } from '../data/pvgis-monthly.js';
import { val, use } from '../assumptions/registry.js';
import { tr } from '../assumptions/trace.js';
const D2R = Math.PI / 180;

/** A: clear-sky kWh/m²/day on an equator-facing plane tilted `tilt`° (21st of the month, cn = 1, ground reflectance 0.2). */
export function tiltedClearSky(site, m, tilt) {
  let wh = 0; const t = tilt * D2R, faceAz = site.lat >= 0 ? Math.PI : 0;
  for (let i = 0; i < 288; i++) {
    const s = solarPos(site.lat, site.lon, site.tz, m, 21, i / 12); if (s.alt <= 0) continue; const { dni, dhi } = clearSky(s.alt, m, 1);
    const alt = s.alt * D2R, az = s.az * D2R; const cosI = Math.sin(alt) * Math.cos(t) + Math.cos(alt) * Math.sin(t) * Math.cos(az - faceAz);
    const ghi = dni * Math.sin(alt) + dhi; wh += (dni * Math.max(0, cosI) + dhi * (1 + Math.cos(t)) / 2 + ghi * 0.2 * (1 - Math.cos(t)) / 2) / 12;
  }
  return wh / 1000;
}

/** Peak sun hours per month (kWh/m²/day on the tilted plane) with the source of the numbers. */
export function monthlyPSH(cityId, site, ov = {}) {
  const c = cityId && PVGIS_MONTHLY.cities[cityId];
  if (c && c.database) return { source: 'pvgis', status: 'referenced', ref: `${PVGIS_MONTHLY.meta.source}; ${c.database} ${c.years.join('–')}; retrieved ${PVGIS_MONTHLY.meta.retrieved}`, attribution: PVGIS_MONTHLY.meta.attribution, tilt: c.tilt, psh: c.Hi_day.slice() };
  const tilt = Math.round(Math.abs(site.lat)), sS = val('pv.skySummer', ov), sW = val('pv.skyWinter', ov);
  return { source: 'clear-sky', status: 'estimate', ref: 'estimate (clear-sky): ASHRAE A/B/C clear sky × sky factor (A method)', tilt, psh: Array.from({ length: 12 }, (_, k) => tiltedClearSky(site, k + 1, tilt) * (k + 1 >= 4 && k + 1 <= 10 ? sS : sW)) };
}

/**
 * Size panels, batteries and inverter for daily energy. Es/Ew = {day, night} kWh/day in summer/winter;
 * peakW/surgeW from the loads. A's formulas, constants in the registry.
 */
export function sizePV({ Es, Ew, peakW, surgeW, pshS, pshW, PR, Wp, batt, days, volt }, ov = {}) {
  const ch = val('pv.batteryChargeEff', ov), inv = val('pv.inverterEff', ov);
  const PRs = typeof PR === 'number' ? PR : PR.s, PRw = typeof PR === 'number' ? PR : PR.w; // scalar (A) or {s, w} (v3)
  const need = (E, p, pr) => (E.day + E.night / ch) / (p * pr);
  const kwpS = need(Es, pshS, PRs), kwpW = need(Ew, pshW, PRw), kwp = Math.max(kwpS, kwpW);
  const panels = Math.max(1, Math.ceil(kwp * 1000 / Wp)), kwpReal = panels * Wp / 1000;
  const nightMax = Math.max(Es.night, Ew.night), battNom = nightMax * days / (batt.dod * inv);
  let batts = Math.max(1, Math.ceil(battNom / batt.kwh)); if (batt.v < 48) batts = Math.ceil(batts / 4) * 4;
  const sizes = val('pv.inverterSizes', ov); const over = val('pv.inverterOversize', ov);
  let invKW = sizes.find((k) => k * 1000 >= peakW * over && k * 2000 >= surgeW), invN = 1;
  if (!invKW) { invKW = 15; invN = Math.ceil(Math.max(peakW * over / 15000, surgeW / 30000)); }
  return { kwpS, kwpW, kwp, panels, kwpReal, battNom, batts, invKW, invN, areaNeed: panels * val('pv.panelArea', ov) * val('pv.roofSpacing', ov), genAmps: Math.ceil(peakW / (volt * val('ac.powerFactor', ov))) };
}

export const yearKwh = (kwpReal, psh, PR) => psh.reduce((s, p, k) => s + kwpReal * p * PR * DAYS[k], 0);

/**
 * v3 performance ratio per month from stated losses (reviewer item):
 *   PR_m = (1 − system loss) × (1 − extra dust) × (1 + γ·(T2m_m + cell rise − 25))
 * T2m = PVGIS monthly mean 24 h air temperature (embedded at build time). Without PVGIS data A's PR (estimate) is used.
 * Returns base PR and the low/high PR when the estimate factors move within their spread (`pv.sensitivity`).
 */
export function pvPerformance(cityId, site, ov = {}) {
  const c = cityId && PVGIS_MONTHLY.cities[cityId];
  if (!c || !c.T2m) {
    const pr = val('pv.performanceRatio', ov);
    return { status: 'estimate', PR: Array(12).fill(pr), low: Array(12).fill(pr), high: Array(12).fill(pr), months: [],
      trace: tr(pr, '-', 'pv.performanceRatio', { temperatureSource: { key: 'pv.in.noPvgis' } }, { assumptions: [use('pv.performanceRatio', ov)], warnings: [{ key: 'pv.warn.prSingle' }] }) };
  }
  const sys = val('pv.systemLoss', ov), spread = val('pv.sensitivity', ov);
  const pick = (k, side) => (Object.prototype.hasOwnProperty.call(ov, k) || side == null ? val(k, ov) : spread[k][side]);
  const pr = (side) => { // side: null = base, 0 = better, 1 = worse
    const soil = pick('pv.soilingExtra', side), g = pick('pv.tempCoeff', side), rise = pick('pv.cellRise', side);
    return c.T2m.map((t) => { const tf = 1 + g * (t + rise - 25); return { T2m: t, cell: t + rise, tempFactor: tf, PR: (1 - sys) * (1 - soil) * tf }; });
  };
  const months = pr(null), better = pr(0), worse = pr(1);
  const PR = months.map((m) => m.PR);
  return {
    status: 'calculated', PR, low: worse.map((m) => m.PR), high: better.map((m) => m.PR), months,
    trace: tr(PR, '-', 'pv.performanceRatio.v3', {
            temperatureSource: { key: 'pv.in.pvgisT2m', params: { db: c.database, years: c.years.join('–') } },
      julyPR: PR[6], decemberPR: PR[11], julyRange: [worse[6].PR, better[6].PR],
    }, {
      assumptions: ['pv.systemLoss', 'pv.soilingExtra', 'pv.tempCoeff', 'pv.cellRise', 'pv.sensitivity'].map((k) => use(k, ov)),
      warnings: [{ key: 'pv.warn.prRange' }],
    }),
  };
}

/** Panel sizing at the base PR and at the worse / better ends (July = summer month, December = winter month). */
export function sizePVRange(inputs, perf, ov = {}) {
  const at = (arr) => sizePV({ ...inputs, PR: { s: arr[6], w: arr[11] } }, ov);
  return { base: at(perf.PR), low: at(perf.high), high: at(perf.low) };
}
