# References

Where each method and number comes from. Per-number status (referenced / estimate / design-rule) is in
`docs/assumptions.md`; values from paid standards that still need checking against the printed table are in
`docs/to-verify.md`. Material properties carry their own source per property in `src/core/data/materials.js`; the
sources S1–S10 are described in `docs/sources/materials-research.md`.

## Methods

| Topic | Reference | Used in |
|---|---|---|
| Sun position | NOAA Global Monitoring Laboratory, "General Solar Position Calculations" (Spencer 1971 Fourier series) | `calc/sunpos.js` |
| Clear-sky irradiance (A, B, C constants) | ASHRAE Handbook—Fundamentals 1985/1989, Ch. 27 Fenestration, Table 1 (Threlkeld & Jordan) — verify | `calc/irradiance.js` |
| Sky diffuse on vertical surfaces (Y) | ASHRAE Handbook—Fundamentals 2009, Ch. 14 (Machler & Iqbal 1985) — verify | `calc/irradiance.js` |
| Ground view factor 0.5 | Duffie & Beckman, *Solar Engineering of Thermal Processes*, isotropic sky model | `calc/irradiance.js` |
| Cooling load method | Simplified hourly method using the ASHRAE daily-range profile (Fundamentals 2009 Ch. 14 Table 6) and sol-air temperature (Ch. 18), with the solar radiant time series (Ch. 18 Table 20). Not a full ASHRAE RTS or heat-balance calculation. — verify the tables | `calc/cooling.js` |
| Periodic heat transfer of walls and roofs | EN ISO 13786:2017, transfer-matrix method; checked against an independent finite-difference simulation (`tests/fdsim.js`) | `calc/iso13786.js` |
| Surface resistances | EN ISO 6946, as tabulated in BRE BR 443 (2019), Table 1: horizontal 0.13 / 0.04, downward 0.17 / 0.04 m²K/W | `data/materials.js` |
| Psychrometrics | Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601 (saturation pressure); ASHRAE Fundamentals 2009 Ch. 1 eq. 35 (humidity ratio from wet bulb) — verify | `calc/cooling.js` |
| Solar irradiation by month | PVGIS 5.3, European Commission Joint Research Centre, PVGIS-SARAH3 2005–2023, MRcalc; "Data and calculations based on PVGIS – © European Union, Joint Research Centre". Fetched at build time by `scripts/fetch-pvgis.mjs`; details and terms in `docs/sources/pvgis.md` | `data/pvgis-monthly.js`, `calc/pv.js` |
| Iraqi building materials | S1: Al-Doury & Mohammed, *Thermal Conductivity of Building Materials in Iraq*, Tikrit J. Eng. Sci. 28(4):37–49, DOI 10.25130/tjes.28.4.4 | `data/materials.js` |
| ASHRAE material data | S4: EnergyPlus dataset `ASHRAE_2005_HOF_Materials.idf` (NREL / US DOE) | `data/materials.js` |
| Masonry, mortar, concrete quantities | Site-estimating rules of the old tools (dry-volume factors 1.33 / 1.54, cement 1440 kg/m³, mix 1:2:4) — estimates, no standard cited | `calc/quantities.js` |
| Lighting | Lumen method (n = E·A/(Φ·UF·MF)); illuminance per room type from EN 12464-1 (traffic zones) and licht.de *licht.wissen 14*, other rooms common design values (estimate) — verify | `calc/lighting.js` |
| Cable size and voltage drop | BS 7671:2018 Tables 4D1A/4D1B (current rating, mV/A/m), Table 4B1 (ambient factor Ca), Table 4C1 (grouping factor Cg), Appendix 4 Table 4Ab (3 % / 5 % voltage drop) — verify all | `calc/cables.js` |
| Maximum demand | IET On-Site Guide, Appendix A Table A2 (diversity); Appendix H Table H2.1 (20 A radial ≤ 50 m²) — verify; air conditioners at 100 % is a v3 design rule | `calc/demand.js` |
| Plan checks | Minimum room sizes and window ratio: old tool B defaults, estimates (no source) | `calc/checks.js` |
| Stair proportions | Blondel's stair formula 2R + G ≈ 0.60–0.64 m (F. Blondel, *Cours d'architecture*, 1675–1683) | `calc/generator.js` |

## How to cite the cooling method

"Simplified hourly method using the ASHRAE daily-range profile and sol-air temperature; walls and roofs by EN ISO 13786."
Do not call it "the ASHRAE method".
