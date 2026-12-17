# Cities: source per value

Data: `src/core/data/cities.js` (values, status and source text per value; `citySources(id)`, `designRows(id)`,
`positionRows(id)`). Names: `src/i18n/ui-cities.js`. Read on 2026-12-15.

37 places: the 18 Iraqi governorates by their capital, and 19 Gulf cities. The first 15 ids are unchanged because saved
projects use them. New ids follow the same pattern (country code + IATA-like code).

## Summary

| value | sourced (`referenced`, or `verify` for the paid ASHRAE values) | `estimate` | source |
|---|---|---|---|
| latitude, longitude | 37 | 0 | Wikidata, coordinate location (P625) of the city item |
| time zone (UTC offset) | 37 | 0 | IANA time zone database 2026f |
| design dry bulb Tdb, mean coincident wet bulb WB, daily range DR | 25 places (`verify`) | 12 places | ASHRAE Handbook—Fundamentals 2025, ch. 14, read via ashrae-meteo.info |
| supply voltage | — | 7 countries (unchanged) | third-party IEC World Plugs table; see `SUPPLY_VOLTAGE` in `cities.js` |

The 9 design estimates are Duhok, Ramadi, Hillah, Karbala, Diwaniyah, Samawah, Kut, Tikrit and Abha. Each one's
estimate reason is in the table below and in its trace.

## Sources

**Coordinates: Wikidata** (CC0). The API `wbgetentities` was read for each item (QIDs in the table), using the city's
preferred or first coordinate location (P625) and elevation (P2044). GeoNames was not used because its API needs an
account. Wikidata gives the GeoNames id (P1566) of most items, if someone wants to cross-check.
- Stored to 0.01° (about 1 km). A city point is not more precise than that.
- Where the old city list's point was within 0.01° of Wikidata on both axes, it was kept ("old point kept"): Baghdad,
  Basra, Mosul, Erbil, Dammam, Doha, Kuwait City. Their PVGIS data did not move (checked: identical).
- Otherwise the Wikidata point rounded to 0.01°. Eight existing places moved: Najaf, Riyadh, Jeddah, Mecca, Dubai,
  Abu Dhabi, Manama, Muscat. Muscat moved the most (about 18 km): the old point was near Bawshar/Seeb, and Wikidata's
  "Muscat" point is the old town on the coast.
- Samawah's item has two coordinates; the first was used (31.31667, 45.28333). Sohar's item is the wilayat (district).

**Time zone: IANA tz database** release 2026f (https://data.iana.org/time-zones/tzdb/version; zone lines read from the
`asia` file of the tz repository). Asia/Baghdad UTC+3. Its last daylight-saving rule runs 1991–2007, and the file's
comment records that the cabinet abolished DST in March 2008, so Iraq has had no DST since 2008. Asia/Riyadh, Asia/Qatar,
Asia/Kuwait (link to Asia/Riyadh) and Asia/Bahrain (link to Asia/Qatar) are UTC+3. Asia/Dubai and Asia/Muscat (link to
Asia/Dubai) are UTC+4. None observes DST. Cross-checked with Node's ICU time zone data for January and July 2026.

**Design conditions: ASHRAE Handbook—Fundamentals 2025, chapter 14** (climatic design conditions), as shown station by
station on https://ashrae-meteo.info (v3.0).
- **It is not ASHRAE's site.** It is an independent viewer (contact by a private e-mail address, donations button). The
  values were not checked against the printed Handbook, which is paid. Following the project rule for paid standards,
  their status is `verify` (the table, edition and station are named). "Verify against the printed table" is listed in
  `docs/to-verify.md` (doubtful item 5).
- **Terms:** the viewer shows no terms of use, licence or copyright notice (home and help pages checked). The tables are
  ASHRAE's work. The tool stores three numbers per station, with the edition, station and WMO number cited.
- Values used, per station:
  - **Tdb:** "Cooling DB/MCWB 0.4 % DB"
  - **WB:** its "MCWB" (mean coincident wet bulb)
  - **DR:** "Hottest month DB range" (mean of daily max − min dry bulb in the hottest month)
- The fields were read from the viewer's JSON (`request_meteo_parametres.php`, `si_ip=SI`). Their meaning was matched
  against the viewer's 2025 table builder (`output_data/ashrae_2025.js`) and help page.
- **Edition:** 2025, the newest the viewer offers (2009, 2013, 2017, 2021 and 2025). 2021 has only 6 Iraqi stations
  (Baghdad, Basra, Erbil, Kirkuk, Mosul, Sulaymaniyah); 2025 has about 30. The 2021 value of the same station is in the
  table for comparison where that station exists in 2021. Baghdad: 2021 gives 47.1/15.4/21.9, and 2025 gives
  47.6/16.4/22.5.
- **Station grade** (2025 only): the viewer's tooltip says "Quality of stations, from A (best measured) to E
  (uncalibrated modelled)". Grades B–D are not defined there. The tool uses grade A and B stations only. Nearer
  stations of grade D/E (several US-military or modelled sites in Iraq) are listed in the last column but not used.

## Method

1. **Station:** the nearest grade A or B station whose elevation is within 100 m of the city's Wikidata elevation,
   within 150 km. If there is none, the nearest grade A or B station. Distance is great-circle from the city point (the
   Wikidata point) to the station.
   - The elevation preference only changes one choice: Kut. The nearest A/B station is Ilam (Iran, 1,337 m, 131 km); the
     next one at the same altitude is Amarah (9 m, 147 km).
   - Where Wikidata has no elevation (Baqubah, Al Jahra, Manama), elevation was not checked, so these are estimates.
2. **Status (station rule, reviewer, Phase 4 review):** `verify` (paid standard, read through a third-party viewer) when
   the station is within 50 km and within 150 m of the city's elevation. Otherwise `estimate`, with the reason in the
   source text: "station N km away", "station N m lower/higher" or "the city has no elevation in Wikidata". The rule is
   in code (`STATION_RULE` in `src/core/data/cities.js`), not hand-written per place. An estimate city's cooling range
   is widened (`designSpread`, registry row `city.estimateSpread`): from the lowest to the highest of the city value
   ± 2 K dry bulb, ± 3 K daily range, ± 1.5 K wet bulb, and the values of measured places within 100 km. The
   half-widths are about half the largest differences between measured stations less than 150 km apart in this
   dataset (dry bulb 4.5 K Dhahran/Bahrain, daily range 8.4 K Basra/Kuwait City, wet bulb 2.6 K Sulaymaniyah/Kirkuk).
   The user can replace the design values for one project (Plot tab).
3. **Estimates** use that station's values; nothing is interpolated, and no numbers are filled in from memory.

## Per place

Columns:
- **Tdb, DR, WB:** the values used.
- **old A:** the previous values from tool A (no source), for the 15 original places.
- **2021 edition:** same station in the 2021 tables, where present.
- **nearer lower-grade station:** a closer station of grade D/E that was not used, with its Tdb/DR/WB.

| id | place | lat, lon (stored) | Wikidata item and point | tz | Tdb °C | DR K | WB °C | status | ASHRAE 2025 station (WMO, grade, period, elevation) | distance | old A (Tdb/DR/WB) | 2021 edition, same station | nearer lower-grade station, not used |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IQ-BGW | Baghdad | 33.31, 44.37 (old point kept) | [Q1530](https://www.wikidata.org/wiki/Q1530) 33.31528, 44.36611, elev. 34 m | Asia/Baghdad UTC+3 | 47.6 | 16.4 | 22.5 | verify | BAGHDAD INTL (406500, B, 2003-2023, 35 m) | 10 km | 48/17/22 | 47.1/15.4/21.9 |  |
| IQ-BSR | Basra | 30.51, 47.81 (old point kept) | [Q48195](https://www.wikidata.org/wiki/Q48195) 30.515, 47.81, elev. 5 m | Asia/Baghdad UTC+3 | 49.4 | 17.9 | 21.8 | verify | BASRAH INTL (406890, A, 2003-2023, 3 m) | 14.7 km | 49/17/23 | 49.1/17.7/21.5 |  |
| IQ-MSL | Mosul (Nineveh) | 36.34, 43.13 (old point kept) | [Q83317](https://www.wikidata.org/wiki/Q83317) 36.34167, 43.12917, elev. 223 m | Asia/Baghdad UTC+3 | 45.4 | 15.4 | 21 | verify | MOSUL (406080, B, 2003-2023, 216 m) | 4.3 km | 45.5/18/21 | 45.2/15.2/20.8 |  |
| IQ-EBL | Erbil | 36.19, 44.01 (old point kept) | [Q132754](https://www.wikidata.org/wiki/Q132754) 36.19111, 44.00944, elev. 420 m | Asia/Baghdad UTC+3 | 45 | 16 | 19.9 | verify | ERBIL INTL (406356, B, 2009-2023, 409 m) | 6 km | 44.5/17/21 | 45/15.9/19.7 |  |
| IQ-NJF | Najaf | 32.03, 44.34 | [Q168193](https://www.wikidata.org/wiki/Q168193) 32.02895, 44.33962, elev. 60 m | Asia/Baghdad UTC+3 | 47.8 | 14.6 | 22.5 | verify | NAJAF (406700, B, 2010-2023, 32 m) | 9 km | 48/17/22 | – |  |
| IQ-ISU | Sulaymaniyah | 35.55, 45.43 | [Q191204](https://www.wikidata.org/wiki/Q191204) 35.55, 45.43333, elev. 882 m | Asia/Baghdad UTC+3 | 43.3 | 19.2 | 19.3 | verify | SULAYMANIYAH (406230, B, 2009-2023, 853 m) | 1.5 km | – | 43/19/19.3 |  |
| IQ-DHK | Duhok | 36.85, 42.98 | [Q152831](https://www.wikidata.org/wiki/Q152831) 36.85, 42.98333, elev. 565 m | Asia/Baghdad UTC+3 | 45.4 | 15.4 | 21 | **estimate**: station 62.2 km away; station 349 m lower than the city (Wikidata elevation 565 m) | MOSUL (406080, B, 2003-2023, 216 m) | 62.2 km | – | 45.2/15.2/20.8 |  |
| IQ-KIK | Kirkuk | 35.47, 44.4 | [Q173310](https://www.wikidata.org/wiki/Q173310) 35.46667, 44.4, elev. 350 m | Asia/Baghdad UTC+3 | 45.8 | 13.1 | 21.9 | verify | KIRKUK (406210, B, 2003-2023, 323 m) | 4.6 km | – | 45.8/13.1/21.1 |  |
| IQ-BQB | Baqubah (Diyala) | 33.74, 44.64 | [Q270821](https://www.wikidata.org/wiki/Q270821) 33.74472, 44.64361, no elevation | Asia/Baghdad UTC+3 | 47.4 | 16.7 | 21.5 | **estimate**: the city has no elevation in Wikidata, so the height difference to the station could not be checked | BALAD AB (406506, B, 2003-2019, 49 m) | 33.9 km | – | – |  |
| IQ-RMD | Ramadi (Anbar) | 33.43, 43.3 | [Q192961](https://www.wikidata.org/wiki/Q192961) 33.42583, 43.29917, elev. 50 m | Asia/Baghdad UTC+3 | 47.6 | 16.4 | 22.5 | **estimate**: station 91.9 km away | BAGHDAD INTL (406500, B, 2003-2023, 35 m) | 91.9 km | – | 47.1/15.4/21.9 | AL TAJI AAF (grade D, 89.5 km): 47.3/14.7/22.2 |
| IQ-HLA | Hillah (Babil) | 32.48, 44.43 | [Q243846](https://www.wikidata.org/wiki/Q243846) 32.48333, 44.43333, elev. 34 m | Asia/Baghdad UTC+3 | 47.8 | 14.6 | 22.5 | **estimate**: station 60.3 km away | NAJAF (406700, B, 2010-2023, 32 m) | 60.3 km | – | – | HILLAH (grade D, 4 km): 45.9/16.3/23.8 |
| IQ-KRB | Karbala | 32.62, 44.03 | [Q199909](https://www.wikidata.org/wiki/Q199909) 32.61667, 44.03333, elev. 28 m | Asia/Baghdad UTC+3 | 47.6 | 16.4 | 22.5 | **estimate**: station 76.3 km away | BAGHDAD INTL (406500, B, 2003-2023, 35 m) | 76.3 km | – | 47.1/15.4/21.9 | KARBALA (grade D, 5.7 km): 47.3/14.1/24.3 |
| IQ-DIW | Diwaniyah (Qadisiyyah) | 31.99, 44.92 | [Q694939](https://www.wikidata.org/wiki/Q694939) 31.98917, 44.92472, elev. 34 m | Asia/Baghdad UTC+3 | 47.8 | 14.6 | 22.5 | **estimate**: station 57.5 km away | NAJAF (406700, B, 2010-2023, 32 m) | 57.5 km | – | – | AL DIWANIYAH (grade E, 2.6 km): 48.7/14.9/21.5 |
| IQ-SMW | Samawah (Muthanna) | 31.32, 45.28 | [Q750679](https://www.wikidata.org/wiki/Q750679) 31.31667, 45.28333, elev. 9 m | Asia/Baghdad UTC+3 | 48.6 | 14.8 | 22.5 | **estimate**: station 96.3 km away | NASIRIYA (406760, B, 2011-2023, 3 m) | 96.3 km | – | – | SAMAWAH (grade D, 5.7 km): 47.7/15/22.6 |
| IQ-NSR | Nasiriyah (Dhi Qar) | 31.04, 46.26 | [Q38811](https://www.wikidata.org/wiki/Q38811) 31.04389, 46.2575, elev. 7 m | Asia/Baghdad UTC+3 | 48.6 | 14.8 | 22.5 | verify | NASIRIYA (406760, B, 2011-2023, 3 m) | 3.8 km | – | – |  |
| IQ-AMR | Amarah (Maysan) | 31.83, 47.15 | [Q366010](https://www.wikidata.org/wiki/Q366010) 31.83333, 47.15, elev. 12 m | Asia/Baghdad UTC+3 | 48.6 | 15.2 | 24.4 | verify | AMARAH (406800, B, 2010-2023, 9 m) | 2.5 km | – | – |  |
| IQ-KUT | Kut (Wasit) | 32.51, 45.82 | [Q328030](https://www.wikidata.org/wiki/Q328030) 32.51472, 45.81889, elev. 21 m | Asia/Baghdad UTC+3 | 48.6 | 15.2 | 24.4 | **estimate**: station 146.8 km away | AMARAH (406800, B, 2010-2023, 9 m) | 146.8 km | – | – | KUT (grade D, 6.8 km): 48.3/15.7/21.6 |
| IQ-TKT | Tikrit (Salahuddin) | 34.6, 43.68 | [Q165444](https://www.wikidata.org/wiki/Q165444) 34.6, 43.68333, elev. 137 m | Asia/Baghdad UTC+3 | 47.4 | 16.7 | 21.5 | **estimate**: station 96.3 km away | BALAD AB (406506, B, 2003-2019, 49 m) | 96.3 km | – | – | AL SAHRA AAF (grade D, 15.2 km): 47/15.5/20.8 |
| SA-RUH | Riyadh | 24.64, 46.72 | [Q3692](https://www.wikidata.org/wiki/Q3692) 24.63833, 46.715, elev. 612 m | Asia/Riyadh UTC+3 | 45.1 | 13 | 19.7 | verify | RIYADH KING SALMAN AB (404380, B, 1998-2021, 635 m) | 9.4 km | 44.5/14/19 | 44.9/13.1/19.5 |  |
| SA-JED | Jeddah | 21.53, 39.16 | [Q374365](https://www.wikidata.org/wiki/Q374365) 21.52917, 39.16111, elev. 12 m | Asia/Riyadh UTC+3 | 41.1 | 8.7 | 23.5 | verify | JEDDAH KING ABDULAZIZ INTL (410240, A, 1999-2023, 15 m) | 16.8 km | 42/10/25 | 41/9/23.7 |  |
| SA-DMM | Dammam | 26.43, 50.1 (old point kept) | [Q160320](https://www.wikidata.org/wiki/Q160320) 26.43333, 50.1, elev. 10 m | Asia/Riyadh UTC+3 | 46.2 | 13.4 | 22.6 | verify | DHAHARAN KING ABDULAZIZ AB (404160, A, 1999-2023, 26 m) | 19.4 km | 46/14/23 | 45.9/13.2/22.9 |  |
| SA-MKK | Mecca | 21.42, 39.83 | [Q5806](https://www.wikidata.org/wiki/Q5806) 21.4225, 39.82611, elev. 277 m | Asia/Riyadh UTC+3 | 45.4 | 12.4 | 24.5 | verify | MAKKAH (410300, A, 1995-2018, 240 m) | 6 km | 45/12/23 | 45.2/12.4/24.5 |  |
| SA-MED | Medina | 24.47, 39.61 | [Q35484](https://www.wikidata.org/wiki/Q35484) 24.47, 39.61, elev. 608 m | Asia/Riyadh UTC+3 | 45.4 | 12.3 | 18.8 | verify | MEDINA PRINCE ABDULAZIZ INTL (404300, A, 1999-2023, 656 m) | 13.3 km | – | 45.2/12.5/18.8 |  |
| SA-AHB | Abha | 18.22, 42.5 | [Q190948](https://www.wikidata.org/wiki/Q190948) 18.21667, 42.5, elev. 2400 m | Asia/Riyadh UTC+3 | 32.3 | 12.5 | 13.4 | **estimate**: station 310 m lower than the city (Wikidata elevation 2400 m) | ABHA (411120, A, 1999-2023, 2090 m) | 16.8 km | – | 32/12.4/13.7 |  |
| SA-TUU | Tabuk | 28.4, 36.58 | [Q244232](https://www.wikidata.org/wiki/Q244232) 28.39722, 36.57889, elev. 750 m | Asia/Riyadh UTC+3 | 42 | 14.3 | 18.8 | verify | TABUK (403750, A, 1999-2023, 778 m) | 5.3 km | – | 41.8/14.5/18.9 |  |
| SA-HOF | Hofuf (Al-Ahsa) | 25.36, 49.6 | [Q27136](https://www.wikidata.org/wiki/Q27136) 25.3608, 49.5997, elev. 155 m | Asia/Riyadh UTC+3 | 47.5 | 15.2 | 21.9 | verify | AL-AHSA (404200, A, 1999-2023, 179 m) | 14.3 km | – | 47.2/15.1/22.5 |  |
| AE-DXB | Dubai | 25.27, 55.31 | [Q612](https://www.wikidata.org/wiki/Q612) 25.26972, 55.30944, elev. 0 m | Asia/Dubai UTC+4 | 43.5 | 9 | 23.6 | verify | DUBAI INTL (411940, A, 1999-2023, 10 m) | 5.7 km | 43/10/25 | 43.3/9.2/23.6 |  |
| AE-AUH | Abu Dhabi | 24.45, 54.4 | [Q1519](https://www.wikidata.org/wiki/Q1519) 24.45111, 54.39694, elev. 14 m | Asia/Dubai UTC+4 | 44.7 | 10.2 | 23.6 | verify | ABU DHABI BATEEN (412160, A, 1999-2023, 5 m) | 6.7 km | 45/12/24 | 44.7/10.6/23.4 |  |
| AE-SHJ | Sharjah | 25.34, 55.41 | [Q289693](https://www.wikidata.org/wiki/Q289693) 25.3375, 55.41194, elev. 14 m | Asia/Dubai UTC+4 | 43.5 | 9 | 23.6 | verify | DUBAI INTL (411940, A, 1999-2023, 10 m) | 10.4 km | – | 43.3/9.2/23.6 |  |
| AE-AAN | Al Ain | 24.21, 55.74 | [Q234600](https://www.wikidata.org/wiki/Q234600) 24.2075, 55.74472, elev. 292 m | Asia/Dubai UTC+4 | 46.1 | 12.9 | 22.5 | verify | AL AIN INTL (412180, A, 1999-2023, 265 m) | 15 km | – | 46/13.2/22.5 |  |
| QA-DOH | Doha | 25.29, 51.53 (old point kept) | [Q3861](https://www.wikidata.org/wiki/Q3861) 25.28611, 51.52944, elev. 0 m | Asia/Qatar UTC+3 | 44.7 | 9.3 | 22.5 | verify | DOHA INTL (411700, A, 1999-2023, 11 m) | 4.5 km | 44.5/11/24 | 44.3/9.5/22.3 |  |
| KW-KWI | Kuwait City | 29.37, 47.98 (old point kept) | [Q35178](https://www.wikidata.org/wiki/Q35178) 29.375, 47.98, elev. 16 m | Asia/Kuwait UTC+3 | 46.9 | 9.5 | 21.7 | verify | KUWAIT CITY (405810, B, 2007-2023, 8 m) | 2.1 km | 47/15/21 | – |  |
| KW-JHR | Al Jahra | 29.35, 47.68 | [Q1077024](https://www.wikidata.org/wiki/Q1077024) 29.35, 47.68333, no elevation | Asia/Kuwait UTC+3 | 49 | 13.2 | 21.6 | **estimate**: the city has no elevation in Wikidata, so the height difference to the station could not be checked | JAHRA (405860, B, 2007-2023, 56 m) | 4 km | – | – |  |
| BH-MNM | Manama | 26.22, 50.58 | [Q3882](https://www.wikidata.org/wiki/Q3882) 26.21667, 50.58333, no elevation | Asia/Bahrain UTC+3 | 41.7 | 6.8 | 23.6 | **estimate**: the city has no elevation in Wikidata, so the height difference to the station could not be checked | BAHRAIN INTL (411500, A, 1999-2023, 2 m) | 7.8 km | 41/7/27 | 41.2/6.9/23.7 |  |
| OM-MCT | Muscat | 23.61, 58.59 | [Q3826](https://www.wikidata.org/wiki/Q3826) 23.61389, 58.59222, elev. 69 m | Asia/Muscat UTC+4 | 40.2 | 3.9 | 22.4 | verify | MINA SULTAN QABOOS (412580, B, 2001-2023, 3 m) | 2.6 km | 44/9/25 | 40.3/4/22.3 |  |
| OM-SLL | Salalah | 17.02, 54.09 | [Q1294439](https://www.wikidata.org/wiki/Q1294439) 17.01972, 54.08972, elev. 18 m | Asia/Muscat UTC+4 | 33.7 | 5 | 21.8 | verify | SALALAH (413160, A, 1999-2023, 22 m) | 2.1 km | – | 33.8/5/21.6 |  |
| OM-OHS | Sohar | 24.34, 56.73 | [Q943270](https://www.wikidata.org/wiki/Q943270) 24.342, 56.72989, elev. 4 m | Asia/Muscat UTC+4 | 41.7 | 6.3 | 22.6 | verify | SOHAR MAJIS (412460, A, 1999-2023, 2 m) | 16.4 km | – | 40.4/6.2/23.5 |  |

## Limits

- **Read from a third-party viewer, not the printed Handbook.** A transcription error on the viewer would carry over.
  The values are plausible against the old list and between neighbouring stations, and the 2021 and 2025 editions agree
  within about 0.6 K.
- **A station is a point.** Airport and harbour stations can differ from the city centre:
  - Muscat uses Mina Sultan Qaboos (harbour, grade B, 2.6 km from the Wikidata point): 40.2 °C and a daily range of
    3.9 K. Muscat Intl (grade A, 33.7 km, inland) gives 42.5/7.7/22.4, closer to most of the built-up area (Seeb,
    Bawshar).
  - Kuwait City uses the coastal Kuwait City station (DR 9.5 K). Kuwait Intl (grade A, 16.5 km) gives 48.3/14.6/21.6.
  - Sharjah uses Dubai Intl (10.4 km), because Sharjah Intl is 0.2 km further (10.6 km). Sharjah Intl gives
    44.4/11.9/23.5.

  The rule was applied as written, without choosing by hand.
- **Estimates:**
  - Duhok uses Mosul (62 km, about 350 m lower). Duhok is likely cooler, so the values are on the safe side.
  - Abha uses Abha station (17 km). Wikidata gives the city 2,400 m and the station is at 2,090 m.
  - Six central and southern Iraqi capitals use a station 58–147 km away: Ramadi, Karbala, Hillah, Diwaniyah,
    Samawah, Kut. Tikrit uses one 96 km away. All of these are on the same lowland plain.
- **Grades B–D are not defined** in what was readable. Grade B stations are treated as measured.
- **No other source with design conditions was read.** The Saudi Building Code SBC 601 tables and the Iraqi code are
  not open online in a readable form, so there is no second source to check against.
- The 2025 periods differ by station (for example 1995–2018 for Makkah, 2010–2023 for Najaf). Short periods weigh
  single hot years more.

## Regenerate

Not automated in the repository. The selection was done with build-time scripts kept outside it:
- `request_places.php` (nearest stations) and `request_meteo_parametres.php` (values) on ashrae-meteo.info v3.0.
- `wbgetentities` on wikidata.org.
- Generic user agent and requests spaced ≥ 0.7 s apart.

To redo it, follow the method above and update the `PLACES` rows in `cities.js`. Then run `node
scripts/fetch-pvgis.mjs`, which reads the coordinates from `cities.js`.
