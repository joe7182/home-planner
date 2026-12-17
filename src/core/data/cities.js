// Places for the calculations: the 18 Iraqi governorates (by their capital) and Gulf cities. Ids are country code +
// an IATA-like code; the first 15 ids are unchanged because saved projects use them. Names: i18n 'site.city.<id>'
// (src/i18n/ui-cities.js). Every value has a status and a source; docs/sources/cities.md has the table and the method.
//
// - lat, lon: Wikidata "coordinate location" (P625) of the city item, read 2026-12-15, stored to 0.01° (about 1 km).
//   Where the old city list's point was within 0.01° of Wikidata on both axes it was kept, so the PVGIS data and saved
//   results do not move for a sub-kilometre difference.
// - tz: UTC offset in hours from the IANA time zone database (tzdata 2026f): Asia/Baghdad UTC+3 with no daylight saving
//   since 2008 (last Iraq DST rule 1991–2007); Asia/Riyadh, Asia/Qatar, Asia/Kuwait, Asia/Bahrain UTC+3; Asia/Dubai,
//   Asia/Muscat UTC+4; none observes daylight saving.
// - Tdb (°C, cooling 0.4 % dry bulb), WB (°C, its mean coincident wet bulb, MCWB) and DR (K, mean daily dry-bulb range of
//   the hottest month): ASHRAE Handbook—Fundamentals 2025, ch. 14 climatic design conditions, read station by station from
//   the viewer ashrae-meteo.info (an independent site, not ASHRAE's; not checked against the printed Handbook).
//   Station: the nearest one of quality grade A or B (measured), preferring one within 100 m of the city's elevation and
//   150 km. Status 'verify' when that station is within 50 km and 100 m of elevation (ASHRAE is a paid standard and the
//   values were read from a third-party viewer, not the printed table); else 'estimate' with the reason.
import { dataRow } from '../assumptions/trace.js';

export const DESIGN_EDITION = 'ASHRAE Handbook—Fundamentals 2025, ch. 14 (climatic design conditions)';
const VIEWER = 'read 2026-12-15 from ashrae-meteo.info (independent viewer of the ASHRAE tables, not the printed Handbook)';
export const TZ_NAME = { IQ: 'Asia/Baghdad', SA: 'Asia/Riyadh', AE: 'Asia/Dubai', QA: 'Asia/Qatar', KW: 'Asia/Kuwait', BH: 'Asia/Bahrain', OM: 'Asia/Muscat' };
const TZ_OFFSET = { IQ: 3, SA: 3, AE: 4, QA: 3, KW: 3, BH: 3, OM: 4 };
const TZ_SRC = (cc) => `IANA time zone database 2026f, zone ${TZ_NAME[cc]}: UTC+${TZ_OFFSET[cc]}, no daylight saving${cc === 'IQ' ? ' (abolished in 2008; last rule 1991–2007)' : ''}`;

/** One place: position (stored, Wikidata item, Wikidata point), design values, ASHRAE station
 *  [WMO, name, distance km, station elevation m, grade, period], and why the design values are only an estimate (if so). */
const P = (lat, lon, qid, wd, Tdb, DR, WB, station) => ({ lat, lon, qid, wd, Tdb, DR, WB, station });

/** City elevation in m, Wikidata elevation above sea level (P2044) of the same item, read 2026-12-15; null where the
 *  item has none. Used only to compare with the station's elevation. */
const CITY_ELEV = {"IQ-BGW":34,"IQ-BSR":5,"IQ-MSL":223,"IQ-EBL":420,"IQ-NJF":60,"IQ-ISU":882,"IQ-DHK":565,"IQ-KIK":350,"IQ-BQB":null,"IQ-RMD":50,"IQ-HLA":34,"IQ-KRB":28,"IQ-DIW":34,"IQ-SMW":9,"IQ-NSR":7,"IQ-AMR":12,"IQ-KUT":21,"IQ-TKT":137,"SA-RUH":612,"SA-JED":12,"SA-DMM":10,"SA-MKK":277,"SA-MED":608,"SA-AHB":2400,"SA-TUU":750,"SA-HOF":155,"AE-DXB":0,"AE-AUH":14,"AE-SHJ":14,"AE-AAN":292,"QA-DOH":0,"KW-KWI":16,"KW-JHR":null,"BH-MNM":null,"OM-MCT":69,"OM-SLL":18,"OM-OHS":4};

/** Station rule (reviewer, Phase 4): a city takes its nearest measured station's design values as its own only when
 *  the station is within STATION_RULE.maxKm and its elevation within STATION_RULE.maxDz of the city's. Otherwise the
 *  city is an `estimate`: the station and distance are named in the trace, the cooling range is widened
 *  (designSpread), and nothing is interpolated between stations. A city without a known elevation cannot pass the
 *  height check and is an estimate too. */
export const STATION_RULE = Object.freeze({ maxKm: 50, maxDz: 150 });

/** Input guards for a user's own design values (project.climate.design): plausible summer conditions, chosen by the
 *  tool, not reference values. The wet bulb must also stay below the dry bulb. */
export const DESIGN_LIMITS = Object.freeze({ Tdb: [25, 55], DR: [1, 25], WB: [5, 35] });
function estimateWhy(id, p) {
  const [, , km, stEl] = p.station; const el = CITY_ELEV[id]; const why = [];
  if (km > STATION_RULE.maxKm) why.push(`station ${km} km away (rule: within ${STATION_RULE.maxKm} km)`);
  if (el == null) why.push('the city has no elevation in Wikidata, so the height difference to the station could not be checked');
  else if (Math.abs(stEl - el) > STATION_RULE.maxDz) why.push(`station ${Math.abs(stEl - el)} m ${stEl < el ? 'lower' : 'higher'} than the city (Wikidata elevation ${el} m; rule: within ${STATION_RULE.maxDz} m)`);
  return why.length ? why.join('; ') : null;
}
const PLACES = {
  'IQ-BGW': P(33.31, 44.37, 'Q1530', [33.31528, 44.36611], 47.6, 16.4, 22.5, ['406500', 'BAGHDAD INTL', 10, 35, 'B', '2003-2023']),
  'IQ-BSR': P(30.51, 47.81, 'Q48195', [30.515, 47.81], 49.4, 17.9, 21.8, ['406890', 'BASRAH INTL', 14.7, 3, 'A', '2003-2023']),
  'IQ-MSL': P(36.34, 43.13, 'Q83317', [36.34167, 43.12917], 45.4, 15.4, 21, ['406080', 'MOSUL', 4.3, 216, 'B', '2003-2023']),
  'IQ-EBL': P(36.19, 44.01, 'Q132754', [36.19111, 44.00944], 45, 16, 19.9, ['406356', 'ERBIL INTL', 6, 409, 'B', '2009-2023']),
  'IQ-NJF': P(32.03, 44.34, 'Q168193', [32.02895, 44.33962], 47.8, 14.6, 22.5, ['406700', 'NAJAF', 9, 32, 'B', '2010-2023']),
  'IQ-ISU': P(35.55, 45.43, 'Q191204', [35.55, 45.43333], 43.3, 19.2, 19.3, ['406230', 'SULAYMANIYAH', 1.5, 853, 'B', '2009-2023']),
  'IQ-DHK': P(36.85, 42.98, 'Q152831', [36.85, 42.98333], 45.4, 15.4, 21, ['406080', 'MOSUL', 62.2, 216, 'B', '2003-2023']),
  'IQ-KIK': P(35.47, 44.4, 'Q173310', [35.46667, 44.4], 45.8, 13.1, 21.9, ['406210', 'KIRKUK', 4.6, 323, 'B', '2003-2023']),
  'IQ-BQB': P(33.74, 44.64, 'Q270821', [33.74472, 44.64361], 47.4, 16.7, 21.5, ['406506', 'BALAD AB', 33.9, 49, 'B', '2003-2019']),
  'IQ-RMD': P(33.43, 43.3, 'Q192961', [33.42583, 43.29917], 47.6, 16.4, 22.5, ['406500', 'BAGHDAD INTL', 91.9, 35, 'B', '2003-2023']),
  'IQ-HLA': P(32.48, 44.43, 'Q243846', [32.48333, 44.43333], 47.8, 14.6, 22.5, ['406700', 'NAJAF', 60.3, 32, 'B', '2010-2023']),
  'IQ-KRB': P(32.62, 44.03, 'Q199909', [32.61667, 44.03333], 47.6, 16.4, 22.5, ['406500', 'BAGHDAD INTL', 76.3, 35, 'B', '2003-2023']),
  'IQ-DIW': P(31.99, 44.92, 'Q694939', [31.98917, 44.92472], 47.8, 14.6, 22.5, ['406700', 'NAJAF', 57.5, 32, 'B', '2010-2023']),
  'IQ-SMW': P(31.32, 45.28, 'Q750679', [31.31667, 45.28333], 48.6, 14.8, 22.5, ['406760', 'NASIRIYA', 96.3, 3, 'B', '2011-2023']),
  'IQ-NSR': P(31.04, 46.26, 'Q38811', [31.04389, 46.2575], 48.6, 14.8, 22.5, ['406760', 'NASIRIYA', 3.8, 3, 'B', '2011-2023']),
  'IQ-AMR': P(31.83, 47.15, 'Q366010', [31.83333, 47.15], 48.6, 15.2, 24.4, ['406800', 'AMARAH', 2.5, 9, 'B', '2010-2023']),
  'IQ-KUT': P(32.51, 45.82, 'Q328030', [32.51472, 45.81889], 48.6, 15.2, 24.4, ['406800', 'AMARAH', 146.8, 9, 'B', '2010-2023']),
  'IQ-TKT': P(34.6, 43.68, 'Q165444', [34.6, 43.68333], 47.4, 16.7, 21.5, ['406506', 'BALAD AB', 96.3, 49, 'B', '2003-2019']),
  'SA-RUH': P(24.64, 46.72, 'Q3692', [24.63833, 46.715], 45.1, 13, 19.7, ['404380', 'RIYADH KING SALMAN AB', 9.4, 635, 'B', '1998-2021']),
  'SA-JED': P(21.53, 39.16, 'Q374365', [21.52917, 39.16111], 41.1, 8.7, 23.5, ['410240', 'JEDDAH KING ABDULAZIZ INTL', 16.8, 15, 'A', '1999-2023']),
  'SA-DMM': P(26.43, 50.1, 'Q160320', [26.43333, 50.1], 46.2, 13.4, 22.6, ['404160', 'DHAHARAN KING ABDULAZIZ AB', 19.4, 26, 'A', '1999-2023']),
  'SA-MKK': P(21.42, 39.83, 'Q5806', [21.4225, 39.82611], 45.4, 12.4, 24.5, ['410300', 'MAKKAH', 6, 240, 'A', '1995-2018']),
  'SA-MED': P(24.47, 39.61, 'Q35484', [24.47, 39.61], 45.4, 12.3, 18.8, ['404300', 'MEDINA PRINCE ABDULAZIZ INTL', 13.3, 656, 'A', '1999-2023']),
  'SA-AHB': P(18.22, 42.5, 'Q190948', [18.21667, 42.5], 32.3, 12.5, 13.4, ['411120', 'ABHA', 16.8, 2090, 'A', '1999-2023']),
  'SA-TUU': P(28.4, 36.58, 'Q244232', [28.39722, 36.57889], 42, 14.3, 18.8, ['403750', 'TABUK', 5.3, 778, 'A', '1999-2023']),
  'SA-HOF': P(25.36, 49.6, 'Q27136', [25.3608, 49.5997], 47.5, 15.2, 21.9, ['404200', 'AL-AHSA', 14.3, 179, 'A', '1999-2023']),
  'AE-DXB': P(25.27, 55.31, 'Q612', [25.26972, 55.30944], 43.5, 9, 23.6, ['411940', 'DUBAI INTL', 5.7, 10, 'A', '1999-2023']),
  'AE-AUH': P(24.45, 54.4, 'Q1519', [24.45111, 54.39694], 44.7, 10.2, 23.6, ['412160', 'ABU DHABI BATEEN', 6.7, 5, 'A', '1999-2023']),
  'AE-SHJ': P(25.34, 55.41, 'Q289693', [25.3375, 55.41194], 43.5, 9, 23.6, ['411940', 'DUBAI INTL', 10.4, 10, 'A', '1999-2023']),
  'AE-AAN': P(24.21, 55.74, 'Q234600', [24.2075, 55.74472], 46.1, 12.9, 22.5, ['412180', 'AL AIN INTL', 15, 265, 'A', '1999-2023']),
  'QA-DOH': P(25.29, 51.53, 'Q3861', [25.28611, 51.52944], 44.7, 9.3, 22.5, ['411700', 'DOHA INTL', 4.5, 11, 'A', '1999-2023']),
  'KW-KWI': P(29.37, 47.98, 'Q35178', [29.375, 47.98], 46.9, 9.5, 21.7, ['405810', 'KUWAIT CITY', 2.1, 8, 'B', '2007-2023']),
  'KW-JHR': P(29.35, 47.68, 'Q1077024', [29.35, 47.68333], 49, 13.2, 21.6, ['405860', 'JAHRA', 4, 56, 'B', '2007-2023']),
  'BH-MNM': P(26.22, 50.58, 'Q3882', [26.21667, 50.58333], 41.7, 6.8, 23.6, ['411500', 'BAHRAIN INTL', 7.8, 2, 'A', '1999-2023']),
  'OM-MCT': P(23.61, 58.59, 'Q3826', [23.61389, 58.59222], 40.2, 3.9, 22.4, ['412580', 'MINA SULTAN QABOOS', 2.6, 3, 'B', '2001-2023']),
  'OM-SLL': P(17.02, 54.09, 'Q1294439', [17.01972, 54.08972], 33.7, 5, 21.8, ['413160', 'SALALAH', 2.1, 22, 'A', '1999-2023']),
  'OM-OHS': P(24.34, 56.73, 'Q943270', [24.342, 56.72989], 41.7, 6.3, 22.6, ['412460', 'SOHAR MAJIS', 16.4, 2, 'A', '1999-2023']),
};

/** The calculation view of each place (same shape as before: lat, lon, tz, Tdb, DR, WB) plus country and IANA zone. */
export const CITIES = Object.fromEntries(Object.entries(PLACES).map(([id, p]) => {
  const country = id.slice(0, 2);
  return [id, { lat: p.lat, lon: p.lon, tz: TZ_OFFSET[country], Tdb: p.Tdb, DR: p.DR, WB: p.WB, country, tzName: TZ_NAME[country] }];
}));
export const DEFAULT_CITY = 'IQ-BGW';

/** Status and source text of every value of a place (used by the trace rows and by docs/sources/cities.md). */
export function citySources(cityId) {
  const p = PLACES[cityId]; if (!p) return null;
  const [wmo, name, km, elev, grade, period] = p.station;
  const st = `${DESIGN_EDITION}, station ${name} (WMO ${wmo}, grade ${grade}, ${period}, elevation ${elev} m), ${km} km from the city point; ${VIEWER}`;
  const why = estimateWhy(cityId, p);
  const design = why
    ? { status: 'estimate', source: `${st}. Estimate: ${why}` }
    : { status: 'verify', source: `${st}. Paid standard read through a third-party viewer: check against the printed table` };
  const pos = { status: 'referenced', source: `Wikidata ${p.qid} coordinate location (P625) ${p.wd[0]}, ${p.wd[1]}, read 2026-12-15; stored value within 0.01° (about 1 km) of it` };
  return { Tdb: design, DR: design, WB: design, lat: pos, lon: pos, tz: { status: 'referenced', source: TZ_SRC(cityId.slice(0, 2)) }, station: { wmo, name, km, elev, grade, period }, qid: p.qid, wd: p.wd };
}

/** Design conditions of a city as trace rows, each with its own status and source. `user` = project.climate.design
 *  ({Tdb, DR, WB}, any of them): a value there replaces the city's for this project and shows as the user's value. */
export function designRows(cityId, user = null) {
  const c = CITIES[cityId]; if (!c) return null; const s = citySources(cityId);
  const mine = (k, unit, what) => (user && typeof user[k] === 'number'
    ? dataRow(`climate.design.${k}`, user[k], unit, 'user', `your value for this project (${what}; the city's value is ${c[k]} ${unit}: ${s[k].source})`)
    : null);
  const own = { Tdb: mine('Tdb', '°C', 'cooling design dry bulb'), DR: mine('DR', 'K', 'daily range'), WB: mine('WB', '°C', 'coincident wet bulb') };
  return {
    ...designRowsOfCity(cityId, c, s), ...Object.fromEntries(Object.entries(own).filter(([, v]) => v)),
  };
}
function designRowsOfCity(cityId, c, s) {
  return {
    Tdb: dataRow(`city.${cityId}.Tdb`, c.Tdb, '°C', s.Tdb.status, 'cooling 0.4 % dry bulb: ' + s.Tdb.source),
    DR: dataRow(`city.${cityId}.DR`, c.DR, 'K', s.DR.status, 'mean daily dry-bulb range of the hottest month: ' + s.DR.source),
    WB: dataRow(`city.${cityId}.WB`, c.WB, '°C', s.WB.status, 'mean coincident wet bulb (MCWB) of the 0.4 % dry bulb: ' + s.WB.source),
  };
}

/** How far an estimate city's design values may be off, for the cooling range: from the lowest to the highest of
 *  (a) the city's own value ± `half` (registry row city.estimateSpread) and (b) the values of the measured places in
 *  this table within `radiusKm` of the city (status not estimate). Never interpolated. null when the city is not an
 *  estimate. @returns {Tdb:[lo,hi], DR:[lo,hi], WB:[lo,hi], neighbours:[id]} */
export function designSpread(cityId, half, radiusKm = half.radiusKm ?? 100) {
  const c = CITIES[cityId]; if (!c || citySources(cityId).Tdb.status !== 'estimate') return null;
  const t = Math.PI / 180; const km = (a, b) => 6371 * Math.hypot((b.lon - a.lon) * t * Math.cos(((a.lat + b.lat) / 2) * t), (b.lat - a.lat) * t);
  const near = Object.keys(CITIES).filter((id) => id !== cityId && citySources(id).Tdb.status !== 'estimate' && km(c, CITIES[id]) <= radiusKm);
  const span = (k) => { const v = [c[k] - half[k], c[k] + half[k], ...near.map((id) => CITIES[id][k])]; return [Math.min(...v), Math.max(...v)].map((x) => Math.round(x * 10) / 10); };
  return { Tdb: span('Tdb'), DR: span('DR'), WB: span('WB'), neighbours: near };
}

/** Position of a city as trace rows (latitude, longitude, UTC offset). */
export function positionRows(cityId) {
  const c = CITIES[cityId]; if (!c) return null; const s = citySources(cityId);
  return {
    lat: dataRow(`city.${cityId}.lat`, c.lat, '°', s.lat.status, s.lat.source),
    lon: dataRow(`city.${cityId}.lon`, c.lon, '°', s.lon.status, s.lon.source),
    tz: dataRow(`city.${cityId}.tz`, c.tz, 'h', s.tz.status, s.tz.source),
  };
}

// Supply voltage by country (single phase, nominal). Status 'estimate': taken from a third-party table that follows the
// IEC "World Plugs" list (worldstandards.eu, updated July 2025), which sources disagree with in places (Saudi Arabia is
// also listed as 220 V). The UAE value matches the DEWA Regulations for Electrical Installations 2017 (230/400 V ±10 %),
// seen in a search summary, not re-read. A user value (project.assumptions['supply.voltage']) always wins.
const V_SRC = 'nominal single-phase voltage from a third-party table of the IEC World Plugs list (worldstandards.eu, July 2025); not an official standard; check with your utility';
export const SUPPLY_VOLTAGE = {
  IQ: [230, V_SRC], SA: [230, V_SRC + ' (some tables give 220 V)'], AE: [230, 'DEWA Regulations for Electrical Installations 2017: 230/400 V ±10 %, 50 Hz (not re-read here); same in the IEC World Plugs table'],
  QA: [240, V_SRC], KW: [240, V_SRC], BH: [230, V_SRC], OM: [240, V_SRC],
};

/** The project's supply voltage as one trace row: the user's value, else the city's country value, else the registry
 *  default (IEC 60038 230 V). Every current (AC, circuits, demand, cables, PV generator) uses this one row. */
export function supplyVoltageRow(cityId, ov = {}, use) {
  if (Object.prototype.hasOwnProperty.call(ov, 'supply.voltage')) return use('supply.voltage', ov);
  const cc = String(cityId || '').slice(0, 2); const c = SUPPLY_VOLTAGE[cc];
  return c ? dataRow(`supply.${cc}.voltage`, c[0], 'V', 'estimate', c[1]) : use('supply.voltage', ov);
}

/** Old tool A's city list (no source given), frozen: ONLY for tests and imports that reproduce tool A. Never used by
 *  the v3 calculations. [lat, lon, tz, Tdb °C, DR K, WB °C] */
export const A_CITIES = Object.freeze({
  'IQ-BGW': [33.31, 44.37, 3, 48, 17, 22], 'IQ-BSR': [30.51, 47.81, 3, 49, 17, 23], 'IQ-EBL': [36.19, 44.01, 3, 44.5, 17, 21],
  'IQ-MSL': [36.34, 43.13, 3, 45.5, 18, 21], 'IQ-NJF': [32.03, 44.35, 3, 48, 17, 22],
  'SA-RUH': [24.71, 46.68, 3, 44.5, 14, 19], 'SA-JED': [21.49, 39.19, 3, 42, 10, 25], 'SA-DMM': [26.43, 50.10, 3, 46, 14, 23], 'SA-MKK': [21.39, 39.86, 3, 45, 12, 23],
  'AE-DXB': [25.20, 55.27, 4, 43, 10, 25], 'AE-AUH': [24.45, 54.38, 4, 45, 12, 24], 'QA-DOH': [25.29, 51.53, 3, 44.5, 11, 24],
  'KW-KWI': [29.37, 47.98, 3, 47, 15, 21], 'BH-MNM': [26.23, 50.59, 3, 41, 7, 27], 'OM-MCT': [23.59, 58.41, 4, 44, 9, 25],
});
