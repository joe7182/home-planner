# Building-material thermal properties: sourced values (Iraq / Gulf)

Research date: 2026-12-15. I opened and read every value below in the source named, either as PDF text or as a rendered page image. No value comes from memory. Where a source has a problem (an internal inconsistency, a unit typo, a source that is not named), the row says so.

Units: λ in W/(m·K), ρ in kg/m³, c in J/(kg·K), R in m²·K/W, U/C in W/(m²·K).

## Source register

| Key | Source | Org / author | Year | URL | Type |
|---|---|---|---|---|---|
| **S1** | *Thermal Conductivity of Building Materials in Iraq* (Arabic text), Tikrit J. Eng. Sci. 28(4):37-49, DOI 10.25130/tjes.28.4.4 | M.A. Al-Doury, R.K. Mohammed (Building Research Center, Ministry of Construction & Housing, Iraq); A.A. Hasan, R.H. Al-Jawad (Middle Technical Univ.) | 2021 | https://pdfs.semanticscholar.org/7f9d/ff6da17cb6f33fc439bae16d26124b8aff96.pdf | **Primary, measured.** Hot-wire method (Tc-31) at room temperature on Iraqi samples. Concrete was re-measured by hot plate. Table 1 (pp. 40-42) holds the measurements. Table 2 (p. 43) compares them with CIBSE/IHVE, ASHRAE, Australian and Jordanian values. |
| **S2** | *Conventions for U-value calculations*, BR 443, 2019 edition | B. Anderson, L. Kosmina / BRE | 2019 | https://www.cibse.org/media/wzrjrf3l/conventions-for-u-value-calculations.pdf (a free copy on cibse.org; BRE sells the official one) | **Secondary.** It reproduces the BS EN ISO 6946 surface resistances, quotes CIBSE Guide A for mortar, and gives default specific heats with a pointer to "BS EN ISO 10456 and CIBSE Guide". |
| **S3** | *Approved Document L1, Conservation of fuel and power in dwellings*, 2002 edition (England & Wales), Appendix A, **Table A19** "Thermal conductivity of some common building materials", p. 34 | UK government (ODPM); copy hosted by Government of Jersey | 2002 | https://WWW.GOV.JE/SiteCollectionDocuments/Planning%20and%20building/AD%20Part%20L1.pdf | **Secondary.** Government default table. The table does not name its upstream source. Its note reads "certified test values should be used in preference". The column header says "(kg/m2)", which is a typo for kg/m³. |
| **S4** | EnergyPlus dataset `ASHRAE_2005_HOF_Materials.idf` | NREL / US DOE (EnergyPlus) | dataset (EnergyPlus 8.4+) | https://raw.githubusercontent.com/NREL/EnergyPlus/develop/datasets/ASHRAE_2005_HOF_Materials.idf | **Secondary.** File header: "created from ASHRAE Handbook of Fundamentals, 2005, Chapter 30, Table 19 and Table 22", plus "Chapter 25, Table 4". |
| **S5** | *TEK 06-02C, R-Values and U-Factors of Single Wythe Concrete Masonry Walls*: Table 2 (image) and Table 5 | Concrete Masonry & Hardscapes Association (CMHA, formerly NCMA) | current web edition (cites refs up to 2023) | https://www.cmha.org/resource/tek-06-02c/ ; Table 2 image: https://www.cmha.org/wp-content/uploads/2018/08/TEK-06-02C-Table-2.png | **Primary (calculated).** Series-parallel (isothermal planes) method for US three-web hollow units with mortar joints. **Surface air films are included** in the R values. |
| **S6** | *Insulation Materials*, lecture notes for 4th-year undergraduates: Tables 2.2 (p. 19) and 2.7 (p. 22) | Dr. Tawfeeq Wasmi M. Salih, Al-Mustansiriyah University, Baghdad | 2015-16 | https://uomustansiriyah.edu.iq/media/lectures/5/5_2016_04_20!10_55_39_AM.pdf | **Weak secondary.** The reference list includes the "Iraqi Code of Thermal Insulation, Ministry of Construction & Housing, Iraq, 2013", but the tables do not attribute their values. The values are rounded and some look wrong (for example, XPS λ = 0.08). |
| **S7** | *Improvement of the Mechanical and Thermal Properties of Clay Bricks by Using Local Materials in Iraq*, Eng. & Tech. Journal 30(19), Tables 10-12 (pp. ~3320) | Haqi Ismael Qatta, University of Technology, Baghdad | 2012 | https://iasj.rdd.edu.iq/journals/uploads/2025/03/13/392e1ae893b14504328ad5f28872a083.pdf | **Primary, measured.** λ by guarded hot plate (ASTM C177). Bricks from the Nahrawan factory, Baghdad. |
| **S8** | IES VE 2021 help, "Table 6 Thermal Conductivity, Specific Heat Capacity and Density" | IES Ltd (software vendor) | 2021 | https://help.iesve.com/ve2021/table_6_thermal_conductivity__specific_heat_capacity_and_density.htm | **Secondary, source not stated.** Codes such as BK01, CM01, TZ01 look like ASHRAE material codes, but the page does not say so. |
| **S9** | Ravatherm XPS X 300 SL Technical Data Sheet, Version 1, 2021-09-01 | Ravago Building Solutions (manufacturer) | 2021 | https://cdn.shopify.com/s/files/1/0024/1270/7886/files/ravatherm-xps-x-300-sl-tds-version-1-20210901.pdf | **Primary (manufacturer declared λD, EN 13164).** It does not list density or specific heat. |
| **S10** | *Evaluation of Energy-Efficient Building Envelopes with Thermal Insulation for Iraqi Climatology*, Research Square preprint, DOI 10.21203/rs.3.rs-7810125/v1, Table 1 | Mahmoud Fadhel Idan, University of Al Maarif, Ramadi | 2025 | https://assets-eu.researchsquare.com/files/rs-7810125/v1_covered_e28c60a2-d3a8-4323-b3cb-41b5e52c1898.pdf | **Secondary, not peer reviewed.** Rsi/Rse table that matches the ISO 6946 values. |

---

## 1. Fired clay solid brick (طابوق, 24 × 11.5 × 7.5 cm)

| Property | Value | Unit | Source | Table / page | Verbatim snippet (<15 words) | P/S |
|---|---|---|---|---|---|---|
| λ | **0.54** | W/mK | S1 | Table 1, p. 40, row الطابوق الصلد | "الطابوق الصلد … 1460 … 0.54" | Primary (Iraqi, measured) |
| ρ | **1460** (Table 1); 1450 (Table 2) | kg/m³ | S1 | Table 1 p. 40; Table 2 p. 43 | "طابوق صلد … 1450 0.54" | Primary. The two tables differ by 10 kg/m³. |
| R of a 0.24 m wall leaf | 0.444 | m²K/W | S1 | Table 1, p. 40 | "0.444 … 0.54 … 1460 … 0.24" | Primary |
| λ (perforated/hollow brick, 0.24 m) | no λ; C = 1.37 W/m²K, R = 0.73 m²K/W; ρ 1200 | various | S1 | Table 1, p. 40, الطابوق المثقب | "0.73 1.37 ----- 1200 0.24" | Primary |
| λ | 0.9 (solid), 0.63 (10-hole hollow brick) | W/mK | S7 | Table 10 | "Solid brick 0.9 0.9 0.9" | Primary (Iraqi, measured) |
| ρ | 1780 (solid), 1300 (hollow) | kg/m³ | S7 | Table 12 | "Solid brick 1780 1780 1780" | Primary |
| c | 0.61 / 0.66 / 0.71 kJ/(kg·K), i.e. **610-710 J/kgK** | J/kgK | S7 | Table 11, row "0%" | "0% 0.71 0.66 0.61" | Primary, but **inconsistent**: the same 0 % reference brick gives three values, and the unit is printed as "Kj / g.k" (typo). |
| λ / ρ (other published values quoted by S1) | CIBSE/IHVE 0.59 @1500; ASHRAE 0.72 @1970; Jordanian code 0.8 @1850; other Iraqi studies 0.58 @1500, 0.61 @1537, 0.66 @1800 | — | S1 (reproducing) | Table 2, p. 43 | "طابوق صلد" row | Tertiary (S1 quoting CIBSE, ASHRAE and the Jordanian code) |
| λ (UK default) | 0.77 outer leaf / 0.56 inner leaf | W/mK | S2 | §3 Masonry, PDF p. 15-16 | "Outer leaves (of a cavity wall): λ=0.77 W/m·K" | Secondary |
| λ, ρ (UK default) | 0.77 / 0.56 at 1700 | W/mK, kg/m³ | S3 | Table A19 | "Brickwork (outer leaf) 1700 0.77" | Secondary |
| λ, ρ, c (ASHRAE fired clay, density series) | 0.57 @1440; 0.675 @1600; 0.78 @1760; 0.895 @1920; c 790 | — | S4 | HOF 2005 Ch. 25 Table 4 entries | "Brick - fired clay - 1440 kg/m3 - 102mm … 0.57 … 790" | Secondary (reproduces ASHRAE) |
| c | 840 | J/kgK | S2 | §16, PDF p. 66 | "Brick, concrete and stone cp=840 J/(kg∙K)" | Secondary (points to ISO 10456 / CIBSE) |
| c, ρ | 850, 1900 (λ 0.5 in Table 2.2) | — | S6 | Tables 2.7, 2.2 | "Brick 850 1900" | Weak secondary |

**Range for Iraqi solid brick:** λ 0.54-0.9, ρ 1450-1780, c 610-850. The best-documented Iraqi value is S1: λ 0.54 at ρ 1460. No measured Iraqi c is reliable.

## 2. Cement-sand mortar and cement plaster

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (mortar 1:3) | **0.99**, **2020** | W/mK, kg/m³ | S1 | Table 1, p. 41 | "مونة السمنت والرمل 3:1 … 2020 … 0.99" | Primary (Iraqi) |
| λ, ρ (other mixes) | 1:1 → 1.2 @2070; 1:2 → 1.08 @2050; 1:4 → 0.96 @2000; 1:5 → 0.75 @1980 | — | S1 | Table 1, p. 41 | "مونة السمنت والرمل 2:1 … 2050 … 1.08" | Primary |
| λ, ρ (mortar 1:3, comparison table) | 1.14 @2000 | — | S1 | Table 2, p. 43 | "مونة اسمنت 1:3 … 2000 1.14" | Primary, but it **conflicts** with Table 1 (0.99 @2020) in the same paper. |
| λ (CIBSE values quoted by S1) | 0.54 @1570 (CIBSE/IHVE); 0.72 @1858 (ASHRAE); 1.2 @1900 (Jordanian) | — | S1 | Table 2, p. 43 | — | Tertiary |
| λ | 0.88 (protected) / 0.94 (exposed) | W/mK | S2 | §3, PDF p. 15 | "Mortar conductivity is given in the CIBSE Guide A as" | Secondary (reproduces CIBSE Guide A) |
| λ, ρ | 0.88 / 0.94 at 1750 | — | S3 | Table A19 | "Mortar (protected) 1750 0.88" | Secondary |
| λ, ρ, c (stucco / cement-lime mortar) | stucco 0.72 / 1856 / 840; mortar 1.4 @1920, 0.97 @1600 (c 900) | — | S4 | Ch. 30 Table 19 (F07); Ch. 25 Table 4 | "F07 25mm stucco … 0.72 … 1856 … 840" | Secondary (ASHRAE) |
| λ, ρ, c (cement plaster) | 0.72 / 1860 / 800 | — | S8 | Table 6 | "Cement Plaster 0.720 800 1860" | Secondary (source not stated) |
| c | 840 | J/kgK | S2 | PDF p. 66 | "Gypsum, plasters and renders, plasterboard cp=840" | Secondary |
| λ | 1.0 (cement plaster) | W/mK | S6 | Table 2.2 | "Cement plaster 1" | Weak |

**Range:** λ 0.72-1.4, ρ 1750-2070, c 800-900. Iraqi measured value: S1 1:3 mortar, 0.99 @2020. Use it with care because S1 Table 2 gives 1.14 for the same mix.

## 3. Gypsum plaster (جص)

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (ordinary جص) | **0.36**, **980** | — | S1 | Table 1, p. 40, جص عادي | "جص عادي … 980 … 0.36" | Primary (Iraqi) |
| λ, ρ (fine/finishing جص فني) | **0.57**, **1200** | — | S1 | Table 1, p. 40 | "جص فني … 1200 … 0.57" | Primary |
| λ (published values quoted by S1) | CIBSE/IHVE 0.46 @1300; ASHRAE 0.16 @801; Jordanian 0.36; Australian 0.16 @880; other Iraqi 0.41 @1326, 0.49 @1400 | — | S1 | Table 2, p. 43, row جص | — | Tertiary |
| λ, ρ (UK default) | 0.18 @600; 0.30 @900; 0.43 @1200 | — | S3 | Table A19 | "Gypsum 600 0.18" | Secondary |
| λ, ρ (plaster) | dense 0.57 @1300; lightweight 0.18 @600 | — | S3 | Table A19 | "Plaster (dense) 1300 0.57" | Secondary |
| λ, ρ, c | 0.42 / 1200 / 837 (gypsum plastering); 0.819 / 1682 / 837 (sand aggregate) | — | S8 | Table 6 | "Gypsum Plastering 0.420 837 1200" | Secondary (source not stated) |
| c | 840 | J/kgK | S2 | PDF p. 66 | "Gypsum, plasters and renders, plasterboard cp=840" | Secondary |
| c, ρ | 1000, 1500 (λ 0.8) | — | S6 | Tables 2.7, 2.2 | "Gypsum 1000 1500" | Weak. The ρ and λ disagree with S1. |

**Range:** λ 0.36-0.57 (Iraqi measured), ρ 980-1200, c 837-1000.

## 4. Hollow concrete block, 20 cm and 15 cm

λ is not a meaningful property here, so the table gives R of the block as a whole, an effective λ/ρ where the source uses one, and mass per m² where it can be found or derived.

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| **R, 20 cm Iraqi hollow concrete block** | **0.72**; C = 1.4 W/m²K; ρ 1440 | m²K/W | S1 | Table 1, p. 40, كتل خرسانية مجوفة | "كتل خرسانية مجوفة … 1.4 … 1440 … 0.2 … 0.72" | Primary (Iraqi). The number of cores is not stated, and the text does not say whether ρ 1440 is gross (block volume) or net density. S1 Table 2 lists "كتل خرسانية" at 1520 kg/m³, λ 1.2, which may be a different (solid?) product. |
| R, hollow 24 cm lime-brick block | 0.29; C = 3.45; ρ 1400 | — | S1 | Table 1, p. 40 | "كتل طابوق جيري مجوف … 3.45 … 1400 … 0.24" | Primary. The paper notes the product is no longer used. |
| **R, 8 in (203 mm) hollow CMU, cores empty, incl. air films** | 2.56 / 2.43 / 2.31 / 2.20 / 2.09 / 1.99 h·ft²·°F/Btu at 85/95/105/115/125/135 pcf (1362-2163 kg/m³); ×0.176 = 0.451 / 0.428 / 0.407 / 0.387 / 0.368 / 0.350 | m²K/W | S5 | Table 2 (cores empty column) | "8 in. … 135 0.502 1.99" | Primary (calculated, US three-web units) |
| **R, 6 in (152 mm) hollow CMU, cores empty, incl. air films** | 2.37 / 2.26 / 2.15 / 2.05 / 1.95 / 1.85 h·ft²·°F/Btu at 85-135 pcf; ×0.176 = 0.417 / 0.398 / 0.378 / 0.361 / 0.343 / 0.326 | m²K/W | S5 | Table 2 | "6 in. … 135 0.541 1.85" | Primary (calculated) |
| Air films used in S5 | inside 0.68 (0.12), outside 0.17 (0.03) | h·ft²·°F/Btu (m²K/W) | S5 | Table 5 | "Inside surface air film 0.68 (0.12)" | Primary |
| *Derived* R, block only (S5 R minus 0.150 m²K/W of films) | 8 in: 0.30 (85 pcf) to 0.20 (135 pcf); 6 in: 0.27 (85 pcf) to 0.18 (135 pcf) | m²K/W | derived from S5 | — | — | My arithmetic, not stated in the source |
| Effective λ, ρ, c: 200 mm concrete block (ASHRAE load-calc layer M05) | 1.11 / 800 / 920 → *derived* R = 0.203/1.11 = **0.18**, mass = 0.203×800 = **163 kg/m²** | — | S4 | HOF 2005 Ch. 30 Table 19, M05 | "M05 200mm concrete block … 1.11 … 800 … 920" | Secondary (ASHRAE). R and mass are my arithmetic. |
| Effective λ, ρ, c: 200 mm lightweight block (M03) | 0.5 / 464 / 880 → *derived* R 0.41, 94 kg/m² | — | S4 | Ch. 30 Table 19 | "M03 200mm lightweight concrete block … 0.5 … 464 … 880" | Secondary |
| Effective λ, ρ, c: 150 mm lightweight block (M02) | 0.49 / 512 / 880 → *derived* R 0.31, 78 kg/m² | — | S4 | Ch. 30 Table 19 | "M02 150mm lightweight concrete block … 0.49 … 512 … 880" | Secondary |
| Unit mass, 200 mm US sand-and-gravel block | "15-16 kg, 2 or 3 cores" (unit name only) | kg/unit | S4 | Ch. 25 Table 4 entry name | "Sand and Gravel Aggregrate: 15-16 kg - 2 or 3 cores" | Secondary. **Do not use the λ = 1.13 in this entry**: every Ch. 25 block entry in the file has the same 1.13, which looks like a placeholder. |
| λ "equivalent", Iraqi lecture notes | hollow block 20 cm 0.5; 15 cm 0.6; 10 cm 0.7 | W/mK | S6 | Table 2.2 | "Block (Hollow) - 20 cm 0.5" | Weak. 0.20/0.5 gives R ≈ 0.40. |

**Gulf (UAE/Saudi) hollow block R or mass from a datasheet: NOT FOUND.** The Dubai Municipality block guides returned the DM homepage, and the UAE EPDs returned HTTP 403. **15 cm Iraqi block, measured: NOT FOUND** (only S6 has a value).

## 5. Autoclaved aerated concrete / Thermostone (ثرمستون)

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (Thermostone) | **0.21**, **760** | — | S1 | Table 1, p. 40 and Table 2, p. 43 | "الثرمستون … 760 … 0.21" | Primary (Iraqi, measured) |
| Other Thermostone values quoted by S1 | CIBSE/IHVE 0.23 @800; ASHRAE 0.18; other Iraqi 0.27 @800, 0.17 @685, 0.24 @680 | — | S1 | Table 2, p. 43 | "ثرمستون" row | Tertiary |
| c, ρ (Thermostone) | 750, 890 | — | S6 | Table 2.7 | "Thermostone 750 890" | Weak |
| λ (Thermostone) | 0.3 (20 cm), 0.4 (10 cm) | W/mK | S6 | Table 2.2 | "Thermostone – 20 cm 0.3" | Weak. λ that depends on thickness is not physical. |
| λ, ρ (generic AAC block) | 0.18 @600 | — | S3 | Table A19 | "Autoclaved aerated concrete block 600 0.18" | Secondary |
| λ, ρ, c (cellular concrete) | 0.20 @640, c 900 | — | S4 | Ch. 25 Table 4 | "Foam concretes and cellular concretes - 640 kg/m3 … 0.2 … 900" | Secondary (ASHRAE) |
| λ, ρ, c (AAC block) | 0.24 / 750 / 1000; slab 0.16 / 500 / 840 | — | S8 | Table 6 | "Aerated Concrete Block 0.240 1000 750" | Secondary (source not stated) |

**Thermostone manufacturer datasheet: NOT FOUND online.** Range: λ 0.18-0.24 at 600-760 kg/m³ (0.21 measured in Iraq). c 750-1000.

## 6. Reinforced and plain (normal-weight) concrete

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (plain 1:2:4) | **1.49**, **2300** | — | S1 | Table 1, p. 41 and Table 2 | "خرسانة 4:2:1 … 2300 … 1.49" | Primary (Iraqi; hot plate. The paper says hot-wire gave 2.78, which was rejected.) |
| Published values quoted by S1 | CIBSE 2.2 @2500; ASHRAE 1.5 @2310; Jordanian 1.65 @2200; Australian 1.43 @2400 | — | S1 | Table 2 | — | Tertiary |
| λ, ρ (reinforced) | 2.3 @2300 (1 % steel); 2.5 @2400 (2 % steel) | — | S3 | Table A19 | "Reinforced concrete (1% steel) 2300 2.3" | Secondary |
| λ (reinforced) | 2.30 | W/mK | S2 | PDF p. 16 | "Reinforced concrete beam (1% steel) λ= 2.30 W/m·K" | Secondary |
| λ, ρ (plain) | medium 1.13 @1800, 1.33 @2000, 1.59 @2200; high density 1.93 @2400 | — | S3 | Table A19 | "Concrete (high density) 2400 1.93" | Secondary |
| λ, ρ, c (sand & gravel concrete) | 1.95 @2240; 2.15 @2400; 1.45 @2080; c 900 | — | S4 | Ch. 25 Table 4; M15 in Ch. 30 | "M15 200mm heavyweight concrete … 1.95 … 2240 … 900" | Secondary (ASHRAE) |
| c | 840 | J/kgK | S2 | PDF p. 66 | "Brick, concrete and stone cp=840" | Secondary |
| c, ρ / λ | 900, 2500 / RC 2, plain 0.8 | — | S6 | Tables 2.7, 2.2 | "Concrete 900 2500" | Weak. Plain 0.8 is far below every other source. |

**Range:** plain λ 1.45-2.15 (Iraqi 1.49), reinforced 2.3-2.5, ρ 2240-2400, c 840-900.

## 7. Earth / soil roof fill (تراب التسطيح / طين)

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (roof fill soil, "تربة التهوير") | **0.25**, **1450** | — | S1 | Table 1, p. 41 | "تربة التهوير … 1450 … 0.25" | Primary (Iraqi). The moisture state is not stated; room-temperature lab samples. |
| λ, ρ (river sand) | 0.24 @1690; Karbala sand 0.33 @2110 | — | S1 | Table 1, p. 41 | "الرمل النهري … 1690 … 0.24" | Primary |
| λ, ρ (mud brick, لبن) | 0.61 @1560 | — | S1 | Table 1, p. 40 | "طابوق الطين (اللبن) … 1560 … 0.61" | Primary |
| λ (ground, for floor calcs) | clay/silt 1.5; sand/gravel 2.0 (unit misprinted as W/m²K) | W/mK | S2 | §9, PDF p. 45 | "Clay/silt 1.5 W/m2K" | Secondary. This is moist in-situ ground, not dry roof fill. |
| λ, ρ, c | soil 1.729 / 1842 / 837; clay soil (12.5 % moisture) 1.18 / 1800 / 1250 | — | S8 | Table 6 | "Soil 1.729 837 1842" | Secondary (source not stated; moist soils) |
| λ | clay 1.2 | W/mK | S6 | Table 2.2 | "Clay 1.2" | Weak |

**c for dry Iraqi roof soil: NOT FOUND** in any Iraqi source. The only c values found are S8's (837 for "Soil", and 1250 for moist clay soil). Note the large gap between λ for dry fill (0.25, S1) and for moist ground (1.2-2.0).

## 8. Floor/roof tiles: cement tile / terrazzo (كاشي موزائيك)

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (mosaic tile) | **0.93**, **2230** | — | S1 | Table 1, p. 41 | "كاشي موزائيك … 2230 … 0.93" | Primary, but S1 Table 2 gives **2.02** @2230 for the same material, which is **inconsistent**. |
| λ, ρ (ordinary tile, الكاشي العادي) | 1.56, 2030 | — | S1 | Table 1, p. 40 | "الكاشي العادي … 2030 … 1.56" | Primary |
| λ, ρ (concrete roof paving slab, بلاط خرسانة للتسطيح) | 0.85 @2240 (Table 1) vs 2.16 @2240 (Table 2) | — | S1 | Tables 1 & 2 | "بلاط خرسانة للتسطيح … 2240 … 0.85" | Primary, **inconsistent** |
| Published values quoted by S1 (mosaic tile) | CIBSE/IHVE 1.1 @2100; ASHRAE 1.8 | — | S1 | Table 2 | — | Tertiary |
| λ, ρ, c (terrazzo) | 1.8 / 2560 / 790 | — | S4 | Ch. 30 Table 19, F18 | "F18 Terrazzo … 1.8 … 2560 … 790" | Secondary (ASHRAE) |
| λ, ρ, c (terrazzo) | 1.802 / 2243 / 837 | — | S8 | Table 6 | "Terrazzo – TZ01 1.802 837 2243" | Secondary |
| λ, ρ (tiles) | ceramic 1.3 @2300; roof concrete tiles 1.5 @2100; clay 1.0 @2000 | — | S3 | Table A19 | "Tiles (ceramic) 2300 1.3" | Secondary |

**Range:** λ 0.93-2.02 (the Iraqi paper contradicts itself), 1.1-1.8 internationally; ρ 2030-2560; c 790-837 (no Iraqi c).

## 9. EPS and XPS boards

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ (Styropor, ستايروبور) | 0.03 (ρ 25 in Table 2) | W/mK | S1 | Table 1 p. 41; Table 2 p. 43 | "الستايروبور … 0.03" | Primary (Iraqi); type (EPS/XPS) not stated |
| λ, ρ (EPS) | 0.04 @15 | — | S3 | Table A19 | "Expanded polystyrene (EPS) board 15 0.04" | Secondary |
| λ, ρ, c (EPS molded beads) | 0.037 @16; 0.036 @20; 0.035 @24; 0.033 @32; c 1210 | — | S4 | Ch. 25 Table 4 | "Expanded polystyrene - molded beads - 16kg/m3 … 0.037 … 1210" | Secondary (ASHRAE) |
| λ, ρ, c (XPS) | 0.029 / 29 / 1210 | — | S4 | Ch. 25 Table 4 | "Expanded polystyrene - extruded … 0.029 … 29 … 1210" | Secondary (ASHRAE) |
| λD (XPS) | 0.030 (<60 mm), 0.031 (≥60 mm) | W/mK | S9 | TDS | "Thermal Conductivity Declared 0.030 < 60mm W/m.K" | Primary (manufacturer); no ρ or c |
| R/inch (EPS, XPS) | EPS 4.0 (0.70 m²K/W per inch → λ ≈ 0.036); XPS 5.0 (0.88 → λ ≈ 0.029) | — | S5 | Table 5 | "Extruded polystyrene (XPS) 5.0 (0.88)" | Secondary; λ is my conversion |
| c | 1450 (mineral wool, EPS and XPS) | J/kgK | S2 | PDF p. 66 | "Mineral wool, expanded and extruded polystyrene cp=1450" | Secondary |
| λ, ρ, c (EPS) | 0.035 / 25 / 1400 | — | S8 | Table 6 | "Eps Slab 0.035 1400 25" | Secondary |
| c, ρ | EPS 1500 @24; XPS 1900 @32 | — | S6 | Table 2.7 | "EPS 1500 24" | Weak (Table 2.1 gives XPS λ 0.08, an outlier) |

**Range:** EPS λ 0.033-0.040 at 15-32 kg/m³; XPS λ 0.029-0.031 at ~29 kg/m³. c 1210 (ASHRAE) to 1450 (BR 443). **XPS density from a manufacturer: NOT FOUND** (S9 does not list it).

## 10. Bitumen waterproofing membrane

| Property | Value | Unit | Source | Table / page | Snippet | P/S |
|---|---|---|---|---|---|---|
| λ, ρ (roofing bitumen 20/30, قير التسطيح) | **0.24**, **1070** | — | S1 | Table 1, p. 41 | "قير التسطيح 20/30 … 1070 … 0.24" | Primary (Iraqi) |
| λ, ρ (felt, اللباد) | 0.35, 1400 | — | S1 | Table 1, p. 41 | "اللباد … 1400 … 0.35" | Primary |
| Published value quoted by S1 (bitumen) | CIBSE/IHVE 0.43 @1600 | — | S1 | Table 2 | "القير … 1600 0.43" | Tertiary |
| λ, ρ | felt/bitumen layers 0.23 @1100; asphalt 0.7 @2100 | — | S3 | Table A19 | "Felt/bitumen layers 1100 0.23" | Secondary |
| λ, ρ, c (built-up roofing) | 0.16 / 1120 / 1460 | — | S4 | Ch. 30 Table 19, F13 | "F13 Built-up roofing … 0.16 … 1120 … 1460" | Secondary (ASHRAE) |
| λ, ρ, c | felt/bitumen 0.5 / 1700 / 1000; roofing felt 0.19 / 960 / 837 | — | S8 | Table 6 | "Felt/Bitumen Layers 0.500 1000 1700" | Secondary |
| λ | 0.17 | W/mK | S6 | Table 2.1 | "Bitumen 0.17" | Weak |

**Range:** λ 0.16-0.5, ρ 960-1700, c 837-1460 (no Iraqi c). The layer is thin, so its λ barely affects U.

## 11. Surface resistances (ISO 6946)

| Case | Rsi | Rse | Unit | Source | Page | Snippet | P/S |
|---|---|---|---|---|---|---|---|
| Wall, horizontal heat flow | **0.13** | **0.04** | m²K/W | S2 | §4.1, PDF p. 20 | "Horizontal Wall, window 0.13 0.04" | Secondary (states it reproduces BS EN ISO 6946) |
| Roof, upward heat flow | **0.10** | **0.04** | m²K/W | S2 | PDF p. 20 | "Upwards Roof 0.10 0.04" | Secondary |
| Downward heat flow (listed as "Floor") | **0.17** | **0.04** | m²K/W | S2 | PDF p. 20 | "Downwards Floor 0.17 0.04" | Secondary. Use this for a roof in summer, when heat flows down. |
| Same three values (upward / horizontal / downward) | 0.10 / 0.13 / 0.17 | 0.04 | m²K/W | S10 | Table 1 | "Internal surface thermal resistance 0.1 0.13 0.17" | Secondary (preprint) |
| US convention (for comparison only) | 0.12 | 0.03 | m²K/W | S5 | Table 5 | "Outside surface air film 0.17 (0.03)" | Not ISO; do not mix with the ISO values |

S2 says these apply to high-emissivity surfaces in still air. Ventilated-cavity cases are in S2 §4.7.3.

---

## Gaps and cautions

1. **The Iraqi Thermal Insulation Code (2013) and the Iraqi Energy Code were not read.** No official free copy was found; only user uploads on Scribd, which I did not open or verify. S6 lists the 2013 code as a reference but does not attribute its tables to it. Its key table is reported to be Table 4-8/1 (max U-values), according to comfortable-house.com, a secondary website.
2. **Thermostone datasheet: NOT FOUND.** The only Iraqi Thermostone value is S1's measurement (0.21 @760).
3. **Gulf hollow block (UAE/Saudi) R and mass per m² from a manufacturer or a municipality: NOT FOUND.** The Dubai Municipality TG-01 and DMS-001 PDF links did not resolve, and the UAE block EPDs were blocked (HTTP 403). The best available evidence for a block as a whole: S1 (Iraqi 20 cm, R 0.72, with ambiguous ρ), S5 (US CMU, calculated), and S4 (ASHRAE effective layer).
4. **No source read for:** 15 cm Iraqi hollow block (measured); c for dry roof soil; XPS density from a manufacturer; Saudi SBC 601/602 tables (not searched in depth).
5. **Specific heat c has no Iraqi measured value** except S7 (brick, internally inconsistent). Everything else comes from S2 (BR 443 defaults), S4 (ASHRAE via EnergyPlus) or S8 (IES, source not stated).
6. **S1 internal inconsistencies:** mosaic tile (0.93 vs 2.02), concrete paving slab (0.85 vs 2.16), 1:3 mortar (0.99 @2020 vs 1.14 @2000), brick ρ (1460 vs 1450). The paper does not say which table is the corrected one. Table 1 is the one the text says to use ("كما مثبتة في الجدول 1").
7. **Not obtained:** a primary ISO 10456 Table 3 or a legitimate free reproduction of it. Two hosts were blocked (SEAI DEAP guide, Cloudflare; AAU "Thermal properties building materials 2021", HTTP 403). The Baghdad *Journal of Engineering* RTS paper (which tabulates Iraqi roof/wall λ, ρ, c) was also blocked by a Cloudflare challenge, so none of its values are used.
8. Values marked *derived* are my arithmetic on sourced numbers (unit conversion, R = d/λ, mass = ρ·d, removing the air films from S5). Keep them labelled as derived.
