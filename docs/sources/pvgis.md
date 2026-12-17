# PVGIS monthly solar irradiation: source, terms, coverage

Generated data: `src/core/data/pvgis-monthly.js`
Generator: `scripts/fetch-pvgis.mjs`
Retrieved: 2026-12-15 (terms pages and API data were both read on this date)

## 1. Terms of use

| Source (opened 2026-12-15) | What it says (paraphrased unless quoted) |
|---|---|
| PVGIS "Usage conditions & data protection": https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en | PVGIS information is free, and the page places no restrictions on its use. Commercial software may use PVGIS results if it credits the source and does not suggest Commission endorsement. Users should credit the Photovoltaic Geographic Information System (PVGIS) of the European Commission Joint Research Centre and link the main PVGIS page, or show a visible attribution wherever results appear, e.g. "Data and calculations based on PVGIS – © European Union, Joint Research Centre". The service has no SLA. The Commission may impose technical limits or change or withdraw the service. It accepts no responsibility for how the information is used, and map designations imply no position on borders or legal status. |
| PVGIS data download page: https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/pvgis-data-download_en | Downloadable data are free for public use if the source is acknowledged, with the line "PVGIS © European Communities, 2001-2026". |
| PVGIS API (non-interactive service) page: https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/getting-started-pvgis/api-non-interactive-service_en | No separate licence. Rate limit is "30 calls/second per IP address". Requests over the limit get HTTP 429, and an overloaded server returns HTTP 529. AJAX (browser) access to the API is not allowed. |
| European Commission legal notice: https://commission.europa.eu/legal-notice_en | Implements the Commission's reuse policy, Decision 2011/833/EU of 12 December 2011. Commission-owned content is under CC BY 4.0 unless marked otherwise: give credit and indicate changes. Third-party material and industrial-property items (logos, trademarks) are excluded. |
| Decision 2011/833/EU on EUR-Lex: https://eur-lex.europa.eu/eli/dec/2011/833/oj | **Not read.** EUR-Lex returned an empty, bot-challenged response to automated fetches. The notes above rely on the Commission legal notice's summary of the Decision. |

**Verdict:** we may reuse and redistribute values derived from PVGIS in a free MIT-licensed tool if we attribute the source and do not imply Commission endorsement. The PVGIS usage page explicitly allows use even in commercial software, so a free tool is covered.

Caveats on the terms:
- The PVGIS usage page does not cite Decision 2011/833/EU or CC BY 4.0. The link between them comes from the general Commission legal notice. Both point the same way: reuse is allowed with attribution.
- The data are covered by the PVGIS/Commission terms, not by the repo's MIT licence. Keep the attribution alongside the data and in the UI wherever the numbers are shown.
- The irradiation behind SARAH-3 comes from EUMETSAT CM SAF satellite products. We redistribute PVGIS's computed outputs, which PVGIS's own terms cover, not CM SAF raw data.

### Attribution to display

Use this in the UI and docs wherever the values are shown (from the PVGIS usage page):

> Data and calculations based on PVGIS – © European Union, Joint Research Centre

Plus a link to https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en.
The data download page uses a shorter variant, "PVGIS © European Communities, 2001-2026". Either should satisfy the requirement. The generated module stores the first in `meta.attribution`.

## 2. Coverage

PVGIS 5.3 (production since September 2024) offers these radiation databases (per the API page and the PVGIS 5.3 release page, https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/pvgis-releases/pvgis-53_en):
- **PVGIS-SARAH3**: satellite (Meteosat) data covering Europe, Africa and much of Asia, 2005–2023, extended 25 km offshore. Replaces SARAH2.
- **PVGIS-ERA5**: ECMWF reanalysis, global, 2005–2023 (ERA5+Land in 5.3).
- **PVGIS-NSRDB**: the Americas only.
- PVGIS-COSMO and PVGIS-CMSAF are listed as deprecated.

The API picks a default database per location (SARAH, NSRDB or ERA5). The run made no `raddatabase` request, and the API response's `inputs.meteo_data` reported the following:

| id | City | lat, lon | Tilt | Database used | Years | Annual H(h) kWh/m² | Annual H(i) kWh/m² |
|---|---|---|---|---|---|---|---|
| IQ-BGW | Baghdad | 33.31, 44.37 | 33 | PVGIS-SARAH3 | 2005–2023 | 1992 | 2222 |
| IQ-BSR | Basra | 30.51, 47.81 | 31 | PVGIS-SARAH3 | 2005–2023 | 2041 | 2238 |
| IQ-MSL | Mosul | 36.34, 43.13 | 36 | PVGIS-SARAH3 | 2005–2023 | 1880 | 2115 |
| IQ-EBL | Erbil | 36.19, 44.01 | 36 | PVGIS-SARAH3 | 2005–2023 | 1885 | 2117 |
| IQ-NJF | Najaf | 32.03, 44.34 | 32 | PVGIS-SARAH3 | 2005–2023 | 2052 | 2276 |
| IQ-ISU | Sulaymaniyah | 35.55, 45.43 | 36 | PVGIS-SARAH3 | 2005–2023 | 1873 | 2089 |
| IQ-DHK | Duhok | 36.85, 42.98 | 37 | PVGIS-SARAH3 | 2005–2023 | 1864 | 2088 |
| IQ-KIK | Kirkuk | 35.47, 44.40 | 35 | PVGIS-SARAH3 | 2005–2023 | 1921 | 2155 |
| IQ-BQB | Baqubah | 33.74, 44.64 | 34 | PVGIS-SARAH3 | 2005–2023 | 1980 | 2209 |
| IQ-RMD | Ramadi | 33.43, 43.30 | 33 | PVGIS-SARAH3 | 2005–2023 | 2006 | 2242 |
| IQ-HLA | Hillah | 32.48, 44.43 | 32 | PVGIS-SARAH3 | 2005–2023 | 2026 | 2253 |
| IQ-KRB | Karbala | 32.62, 44.03 | 33 | PVGIS-SARAH3 | 2005–2023 | 2009 | 2234 |
| IQ-DIW | Diwaniyah | 31.99, 44.92 | 32 | PVGIS-SARAH3 | 2005–2023 | 2042 | 2263 |
| IQ-SMW | Samawah | 31.32, 45.28 | 31 | PVGIS-SARAH3 | 2005–2023 | 2047 | 2258 |
| IQ-NSR | Nasiriyah | 31.04, 46.26 | 31 | PVGIS-SARAH3 | 2005–2023 | 2039 | 2247 |
| IQ-AMR | Amarah | 31.83, 47.15 | 32 | PVGIS-SARAH3 | 2005–2023 | 2011 | 2218 |
| IQ-KUT | Kut | 32.51, 45.82 | 33 | PVGIS-SARAH3 | 2005–2023 | 2010 | 2228 |
| IQ-TKT | Tikrit | 34.60, 43.68 | 35 | PVGIS-SARAH3 | 2005–2023 | 1968 | 2206 |
| SA-RUH | Riyadh | 24.64, 46.72 | 25 | PVGIS-SARAH3 | 2005–2023 | 2247 | 2413 |
| SA-JED | Jeddah | 21.53, 39.16 | 22 | PVGIS-SARAH3 | 2005–2023 | 2301 | 2433 |
| SA-DMM | Dammam | 26.43, 50.10 | 26 | PVGIS-SARAH3 | 2005–2023 | 2146 | 2317 |
| SA-MKK | Mecca | 21.42, 39.83 | 21 | PVGIS-SARAH3 | 2005–2023 | 2293 | 2417 |
| SA-MED | Medina | 24.47, 39.61 | 24 | PVGIS-SARAH3 | 2005–2023 | 2332 | 2514 |
| SA-AHB | Abha | 18.22, 42.50 | 18 | PVGIS-SARAH3 | 2005–2023 | 2219 | 2336 |
| SA-TUU | Tabuk | 28.40, 36.58 | 28 | PVGIS-SARAH3 | 2005–2023 | 2323 | 2567 |
| SA-HOF | Hofuf | 25.36, 49.60 | 25 | PVGIS-SARAH3 | 2005–2023 | 2196 | 2362 |
| AE-DXB | Dubai | 25.27, 55.31 | 25 | PVGIS-SARAH3 | 2005–2023 | 2171 | 2338 |
| AE-AUH | Abu Dhabi | 24.45, 54.40 | 24 | PVGIS-SARAH3 | 2005–2023 | 2185 | 2342 |
| AE-SHJ | Sharjah | 25.34, 55.41 | 25 | PVGIS-SARAH3 | 2005–2023 | 2188 | 2358 |
| AE-AAN | Al Ain | 24.21, 55.74 | 24 | PVGIS-SARAH3 | 2005–2023 | 2221 | 2395 |
| QA-DOH | Doha | 25.29, 51.53 | 25 | PVGIS-SARAH3 | 2005–2023 | 2144 | 2304 |
| KW-KWI | Kuwait City | 29.37, 47.98 | 29 | PVGIS-SARAH3 | 2005–2023 | 2007 | 2196 |
| KW-JHR | Al Jahra | 29.35, 47.68 | 29 | PVGIS-SARAH3 | 2005–2023 | 2045 | 2236 |
| BH-MNM | Manama | 26.22, 50.58 | 26 | PVGIS-SARAH3 | 2005–2023 | 2124 | 2290 |
| OM-MCT | Muscat | 23.61, 58.59 | 24 | PVGIS-SARAH3 | 2005–2023 | 2141 | 2288 |
| OM-SLL | Salalah | 17.02, 54.09 | 17 | PVGIS-SARAH3 | 2005–2023 | 2118 | 2239 |
| OM-OHS | Sohar | 24.34, 56.73 | 24 | PVGIS-SARAH3 | 2005–2023 | 2157 | 2320 |

PVGIS served all 37 places (regenerated 2026-12-15 for the Phase 4 city list), so none is marked `estimate (clear-sky)`. The run did not query ERA5. Per the PVGIS documentation it is global, so it would also cover every city.

**The coordinates come from `src/core/data/cities.js`**: the Wikidata coordinate location of each city, stored to 0.01° (see `docs/sources/cities.md`). PVGIS returns values for exactly those points. In Phase 4, 7 of the first 15 places kept their old point (within 0.01° of Wikidata) and their data are identical to the earlier run. Eight moved: Najaf, Riyadh, Jeddah, Mecca, Dubai, Abu Dhabi, Manama and Muscat. Their annual totals changed by less than 0.5 %, except Muscat (old point inland near Seeb, new point the old town): horizontal 2206 → 2141 kWh/m², tilted 2367 → 2288 kWh/m².

## 3. What the numbers are

- Endpoint: `https://re.jrc.ec.europa.eu/api/v5_3/MRcalc` with `horirrad=1&selectrad=1&angle=round(|lat|)&outputformat=json`, default database, all available years, and default horizon shading (`usehorizon=1`, DEM-calculated).
- `Hh_month`: long-term mean of PVGIS `H(h)_m` (global horizontal irradiation, kWh/m² per month) for each calendar month, averaged over 2005–2023.
- `Hi_month`: the same for `H(i)_m`, a fixed plane tilted round(|lat|)° facing the equator.
- `Hh_day` / `Hi_day`: the monthly mean divided by the days in the month, giving kWh/m²/day. February uses 28.25 days (the long-term mean including leap years).
- `aspect: 0` follows PVGIS's convention (0 = south). MRcalc has no aspect parameter. The inclined plane is always equator-facing, and the response reports azimuth 0.

## 4. Regenerate

```
node scripts/fetch-pvgis.mjs                 # writes src/core/data/pvgis-monthly.js
node scripts/fetch-pvgis.mjs --raw <dir>     # also saves raw API JSON per city (keep <dir> outside the repo)
```

The script sends one request per place (37), using the places and coordinates in `src/core/data/cities.js`, one at a time, at least 1.5 s apart, with a generic User-Agent ("home-planner-v3 data build script ..."). It retries network errors, 429 and 5xx responses up to 3 times. A city the API refuses is written with `database: null, status: "estimate (clear-sky)"`. A regenerated file will have a new `retrieved` date, and values may change if JRC updates its datasets (for example, extending them past 2023).

## 5. Caveats

- **Sanity check:** all values look plausible for hot desert or arid sites:
  - Horizontal irradiation ranges from about 1,880 kWh/m²/yr (Mosul, Erbil) to about 2,300 (Mecca, Jeddah), a mean of 5.2–6.3 kWh/m²/day.
  - Every city has its minimum in December.
  - The tilted plane gains 5–13% over horizontal, with more gain at higher latitudes.
  - None of this was "corrected".
- **Points worth a second look, not errors:**
  - **Spring, not July (updated for the 37 places, Phase 4).**
    - *Monthly totals* on a horizontal surface peak in May at Jeddah, Mecca, Abha, Dubai, Sharjah, Al Ain, Muscat and Sohar (May has 31 days, June 30), and in April at Salalah.
    - *Per day*, three places peak before June:
      - Muscat in May: 7.33 vs 7.21 kWh/m²/day in June.
      - Abha in April: 6.78 vs 6.78 in June.
      - Salalah in April: 7.17 vs 5.93 in June.
    - July is clearly lower than the peak in all of them (Dubai: 7.08 per day in July vs 7.65 in June; Muscat 6.61; Salalah 4.29).
    - Possible causes, none checked independently: summer dust and haze along the Red Sea and Gulf of Oman coasts; summer cloud in the Asir mountains (Abha); the Dhofar monsoon (khareef, Salalah).
    - Muscat's figures changed in Phase 4 because its point moved to the old town (see section 2). On the tilted plane (tilt = latitude) every city peaks in spring or autumn, by geometry. v3 sizes the summer case on July, which is below these peaks, so the result errs on the safe side. The generated data file carries the same note (`meta.notes`).
  - **Monthly air temperature (added Phase 2):** `T2m` = monthly mean of the daily (24 h) air temperature at 2 m, from the same MRcalc call with `avtemp=1` (PVGIS API documentation, MRcalc parameters: "Output monthly average values of daily (24h) temperature"). Used only for the PV temperature loss. Same attribution and terms as the irradiation data.
  - Muscat (58.4°E) and Dubai and Abu Dhabi (about 54–55°E) lie toward the eastern edge of the Meteosat prime (0°) disk. Satellite retrievals at high viewing angles are usually less accurate. PVGIS still chose SARAH3 there.
- One run hit a transient network failure for Abu Dhabi. The script now retries network errors, and the final data for every city came from a successful API response.
- The PVGIS API page's link for v5_3 points to a v5_1 URL (a documentation glitch). The script calls `/api/v5_3/` directly, and the response confirms PVGIS-SARAH3 for 2005–2023.
- These are long-term means. Individual years vary by several percent (see the raw data).
- PVGIS's own disclaimer applies: no warranty or SLA, and the Commission is not responsible for how the data are used.
