# Worked examples: sun position, clear-sky irradiance, glazing, light well

Test: `tests/worked/sun.worked.test.js`. The intermediate numbers below were computed with a separate script written from the
formulas (not by calling the v3 code); the test checks that the v3 code gives the same final results.

## S1. Sun position, Baghdad, 21 June, 12:00 local clock time

Inputs: latitude 33.31° N, longitude 44.37° E, time zone UTC+3, 21 June (day of year 172), clock 12:00.

Formulas: NOAA "General Solar Position Calculations" (Spencer 1971 series).
1. Fractional year γ = 2π/365 · (172 − 1 + (12 − 12)/24) = 2.94363 rad.
2. Equation of time = 229.18 · (0.000075 + 0.001868 cos γ − 0.032077 sin γ − 0.014615 cos 2γ − 0.040849 sin 2γ) = −1.328 min.
3. Declination δ = 0.006918 − 0.399912 cos γ + 0.070257 sin γ − … = 0.40931 rad = 23.452°.
4. True solar time = 12·60 + (−1.328) + 4·44.37 − 60·3 = 716.152 min.
5. Hour angle = 716.152/4 − 180 = −0.962° (just before solar noon).
6. cos(zenith) = sin φ sin δ + cos φ cos δ cos(ha) = 0.985127 → zenith 9.894° → altitude 80.106°.
7. Azimuth = acos[(sin δ − sin φ cos z)/(cos φ sin z)] = 174.857°; the hour angle is negative (morning side), so it stays 174.857° (just east of south).

Expected: altitude 80.106°, azimuth 174.857°, declination 23.452°.

## S2. Clear-sky irradiance on a south wall at that moment

Inputs: the sun of S1; June ASHRAE clear-sky constants A = 1088 W/m², B = 0.205, C = 0.134 (ASHRAE Fundamentals 1985/89, Ch. 27, Table 1 — marked "verify" in the registry); clearness 0.9; ground reflectance 0.2; wall facing south (azimuth 180°).

1. Direct normal: DNI = 0.9 · 1088 · exp(−0.205 / sin 80.106°) = 0.9 · 1088 · exp(−0.208095) = 795.24 W/m².
2. Diffuse horizontal: 0.134 · 795.24 = 106.56 W/m². Global horizontal = 795.24 · sin 80.106° + 106.56 = 889.97 W/m².
3. Incidence on the south wall: cos θ = cos(alt) · cos(az − 180°) = 0.171135.
4. Beam on the wall = 795.24 · 0.171135 = 136.09 W/m².
5. Sky diffuse on the wall = 106.56 · Y, with Y = 0.55 + 0.437 cos θ + 0.313 cos²θ = 0.633953 → 67.56 W/m².
6. Ground-reflected = 889.97 · 0.2 · 0.5 = 89.00 W/m².

Expected: 136.09 + 67.56 + 89.00 = 292.65 W/m² on the wall.

## S3. Glass transmission at 55° incidence (angular factor)

The angular table (registry `glass.angular`, status estimate) has 50° → 0.91 and 60° → 0.83. Linear interpolation at 55°: 0.91 + (0.83 − 0.91) · 0.5 = 0.87.

Expected: 0.87.

## S4. Sunlit part of a recessed window (reveal shading)

Inputs: window 1.2 m wide × 1.5 m high, set back 0.12 m (half of a 24 cm wall); sun altitude 60°, sun 30° off the wall normal.

1. Side fin shadow width = depth · tan(30°) = 0.12 · 0.57735 = 0.06928 m.
2. Head shadow height = depth · tan(alt)/cos(30°) = 0.12 · 1.73205/0.86603 = 0.12 · 2.0 = 0.24 m.
3. Sunlit fraction = (1.2 − 0.06928)(1.5 − 0.24)/(1.2 · 1.5) = 1.13072 · 1.26 / 1.8 = 0.79150.

Expected: 0.79150.

## S5. Sky seen from the bottom of a long light well

Inputs: well 2 m wide, the window 4 m below the top. Long well (2-D section): the window sees sky above the angle β = atan(4/2) = 63.435°.

A diffuse sky on a vertical window (isotropic): the share of the sky the window still sees is 1 − sin β = 1 − 0.894427 = 0.105573 (A's profile model; v3's 3-D integral gives the same number for a long well, see `tests/unit/sun.test.js`).

Expected: 0.10557.
