#!/usr/bin/env node
// Build-time fetch of monthly solar irradiation from PVGIS (EU JRC) for the
// tool's city list. Writes src/core/data/pvgis-monthly.js.
//
// Usage:
//   node scripts/fetch-pvgis.mjs [--raw <dir>]
//
//   --raw <dir>  also save each raw API response as <dir>/<id>.json
//                (keep this outside the repo).
//
// No dependencies: Node >= 20 built-in fetch. Requests are sequential and
// spaced >= 1.5 s apart (PVGIS's published limit is 30 calls/s per IP).
// Terms and attribution: see docs/sources/pvgis.md.

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITIES as PLACES } from '../src/core/data/cities.js';
import { EN as NAMES } from '../src/i18n/ui-cities.js';

const API_BASE = 'https://re.jrc.ec.europa.eu/api/v5_3/MRcalc';
const USER_AGENT = 'home-planner-v3 data build script (offline house planner; build-time PVGIS fetch)';
const DELAY_MS = 1500;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = join(ROOT, 'src', 'core', 'data', 'pvgis-monthly.js');

// Places and coordinates come from src/core/data/cities.js (Wikidata points stored to 0.01°, see
// docs/sources/cities.md); English names from src/i18n/ui-cities.js. Order: Iraq, then the Gulf countries.
const CITIES = Object.entries(PLACES).map(([id, c]) => [id, NAMES['site.city.' + id].replace(/ \(.*\)$/, ''), c.lat, c.lon]);

const ATTRIBUTION = 'Data and calculations based on PVGIS – © European Union, Joint Research Centre';
const LICENCE_URL = 'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
// Days per month; February uses 28.25 (long-term mean incl. leap years).
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function fetchCity(lat, lon, angle) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    horirrad: '1',
    selectrad: '1',
    avtemp: '1',
    angle: String(angle),
    outputformat: 'json',
  });
  // MRcalc has no aspect parameter; the inclined plane is equator-facing
  // (the response reports azimuth 0 = south).
  const url = `${API_BASE}?${params}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let res, text;
    try {
      res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
      text = await res.text();
    } catch (err) {
      // Network-level failure (DNS, reset, timeout): retry, then report.
      if (attempt < 3) {
        console.warn(`  network error (${err.cause?.code ?? err.message}), retrying in ${attempt * 10} s`);
        await sleep(attempt * 10_000);
        continue;
      }
      return { url, error: `network error: ${err.cause?.code ?? err.message}` };
    }
    if (res.ok) return { url, json: JSON.parse(text) };
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 3) {
      console.warn(`  HTTP ${res.status}, retrying in ${attempt * 10} s`);
      await sleep(attempt * 10_000);
      continue;
    }
    let message = text.slice(0, 300);
    try { message = JSON.parse(text).message ?? message; } catch { /* keep raw text */ }
    return { url, error: `HTTP ${res.status}: ${message}` };
  }
}

function summarise(json) {
  const monthly = json.outputs.monthly;
  const years = [...new Set(monthly.map((m) => m.year))].sort((a, b) => a - b);
  const sumH = Array(12).fill(0), sumI = Array(12).fill(0), sumT = Array(12).fill(0), n = Array(12).fill(0), nT = Array(12).fill(0);
  for (const m of monthly) {
    const k = m.month - 1;
    sumH[k] += m['H(h)_m'];
    sumI[k] += m['H(i)_m'];
    if (typeof m.T2m === 'number') { sumT[k] += m.T2m; nT[k] += 1; }
    n[k] += 1;
  }
  const Hh_month = sumH.map((s, k) => round(s / n[k], 2));
  const Hi_month = sumI.map((s, k) => round(s / n[k], 2));
  return {
    years: [years[0], years[years.length - 1]],
    yearCount: years.length,
    incompleteMonths: n.some((c) => c !== years.length),
    Hh_month,
    Hi_month,
    Hh_day: Hh_month.map((v, k) => round(v / DAYS[k], 3)),
    Hi_day: Hi_month.map((v, k) => round(v / DAYS[k], 3)),
    T2m: nT.every((c) => c > 0) ? sumT.map((s, k) => round(s / nT[k], 1)) : null,
  };
}

async function main() {
  const rawDir = argValue('--raw');
  if (rawDir) await mkdir(rawDir, { recursive: true });

  const cities = {};
  const datasetPerCity = {};
  const yearsSeen = [];
  const notes = [];

  for (let i = 0; i < CITIES.length; i++) {
    const [id, name, lat, lon] = CITIES[i];
    const tilt = Math.round(Math.abs(lat));
    if (i > 0) await sleep(DELAY_MS);
    console.log(`${id} ${name} (${lat}, ${lon}) tilt ${tilt}`);
    let result;
    try {
      result = await fetchCity(lat, lon, tilt);
    } catch (err) {
      result = { error: String(err) };
    }
    if (rawDir) {
      await writeFile(join(rawDir, `${id}.json`), JSON.stringify(result.json ?? result, null, 1));
    }
    if (result.error || !result.json?.outputs?.monthly?.length) {
      console.warn(`  not served: ${result.error ?? 'empty response'}`);
      cities[id] = { name, lat, lon, tilt, aspect: 0, database: null, status: 'estimate (clear-sky)' };
      datasetPerCity[id] = null;
      notes.push(`${id}: PVGIS did not serve this location (${result.error ?? 'empty response'}).`);
      continue;
    }
    const md = result.json.inputs.meteo_data;
    const s = summarise(result.json);
    if (s.incompleteMonths) notes.push(`${id}: some months have fewer years than others.`);
    { const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const k = s.Hh_day.indexOf(Math.max(...s.Hh_day));
      if (k !== 5 && k !== 6) notes.push(`${id}: irradiation on a horizontal surface peaks in ${MN[k]}, not in June or July (sun is highest in June; likely summer dust and haze, or summer cloud in the south-western mountains and the Dhofar monsoon; not checked independently). On the tilted plane (tilt = latitude) every city peaks in spring or autumn by geometry. v3 sizes the summer case on July, below these peaks, so on the safe side.`); }
    yearsSeen.push(...s.years);
    datasetPerCity[id] = md.radiation_db;
    cities[id] = {
      name, lat, lon, tilt, aspect: 0,
      database: md.radiation_db,
      years: s.years,
      Hh_month: s.Hh_month, Hi_month: s.Hi_month,
      Hh_day: s.Hh_day, Hi_day: s.Hi_day,
      T2m: s.T2m,
    };
    const annH = s.Hh_month.reduce((a, b) => a + b, 0);
    const annI = s.Hi_month.reduce((a, b) => a + b, 0);
    console.log(`  ${md.radiation_db} ${s.years.join('-')}  annual H(h)=${annH.toFixed(0)}  H(i)=${annI.toFixed(0)} kWh/m2`);
  }

  const data = {
    meta: {
      source: 'PVGIS 5.3 (European Commission Joint Research Centre), non-interactive API, tool MRcalc',
      datasetPerCity,
      apiEndpoint: `${API_BASE}?lat=..&lon=..&horirrad=1&selectrad=1&avtemp=1&angle=round(|lat|)&outputformat=json`,
      retrieved: new Date().toISOString().slice(0, 10),
      yearsRange: yearsSeen.length ? [Math.min(...yearsSeen), Math.max(...yearsSeen)] : null,
      attribution: ATTRIBUTION,
      licenceUrl: LICENCE_URL,
      notes: [
        'T2m: monthly mean of the daily (24 h) air temperature at 2 m, °C (PVGIS avtemp=1), long-term mean over the years served.',
        'Units: Hh_month / Hi_month in kWh/m2 per month (long-term mean of each calendar month over all years served); Hh_day / Hi_day in kWh/m2/day (monthly mean divided by days in month, Feb = 28.25).',
        'Hh = global irradiation on a horizontal plane; Hi = global irradiation on a fixed plane tilted round(|lat|) degrees, facing the equator (south, azimuth 0). MRcalc has no aspect parameter; the response reports azimuth 0.',
        'Default database for each location was used (no raddatabase parameter); horizon shading from PVGIS DEM is included (usehorizon default 1).',
        'City coordinates come from src/core/data/cities.js: Wikidata coordinate location (P625) stored to 0.01°; see docs/sources/cities.md.',
        'Cities with database null were not served by PVGIS; the tool should fall back to a clear-sky estimate.',
        ...notes,
      ],
    },
    cities,
  };

  const header = `// GENERATED by scripts/fetch-pvgis.mjs on ${data.meta.retrieved}. Do not edit by hand.\n` +
    `// ${ATTRIBUTION}.\n// Source & terms: docs/sources/pvgis.md\n\n`;
  await writeFile(OUT_FILE, `${header}export const PVGIS_MONTHLY = ${JSON.stringify(data, null, 2)};\n\nexport default PVGIS_MONTHLY;\n`);
  console.log(`wrote ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
