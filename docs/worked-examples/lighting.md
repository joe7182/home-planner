# Worked examples: lighting (lumen method, cove line-light)

Test: `tests/worked/lighting.worked.test.js`. Code: `src/core/calc/lighting.js` (used by `electrical.js`).
Defaults (registry, `elec.*`): one downlight 1000 lm, LED 100 lm/W, UF 0.5, MF 0.8; LED strip 1200 lm/m, 12 W/m,
UF 0.35 for indirect light, cove 0.5 m in from the walls. All are estimates or catalogue values you should replace.

Method (lumen method): lumens needed = lux × floor area. One downlight gives lm × UF × MF on the floor.
Number of downlights = lumens needed ÷ that, rounded up (at least 1). Watts = downlights × lm ÷ (lm/W) + strip metres × W/m.

## LT1. Bedroom 4 × 5 m, 100 lx, downlights only ("spot")

- Lumens needed = 100 × 20 = 2000 lm.
- One downlight on the floor = 1000 × 0.5 × 0.8 = 400 lm.
- Downlights = 2000 ÷ 400 = 5 (exactly 5, no rounding).
- Watts = 5 × 1000 ÷ 100 = 50 W.
- Grid (B rule): columns = ⌈√(5 × 4 ÷ 5)⌉ = 2, rows = ⌈5 ÷ 2⌉ = 3; filled row by row: (1, 0.83), (3, 0.83), (1, 2.5),
  (3, 2.5), (1, 4.17) m from the north-west corner.

Expected: 5 downlights, 50 W.

## LT2. Same bedroom with B's default for bedrooms ("line": LED strip in a gypsum cove)

- Cove rectangle 0.5 m in from each wall: (4 − 1) × (5 − 1) = 3 × 4 m; strip length = 2 × (3 + 4) = 14 m.
- Strip light on the floor = 14 × 1200 × 0.35 × 0.8 = 4704 lm ≥ 2000 lm → no downlights needed.
- Watts = 14 × 12 = 168 W.

Expected: strip 14 m, 4704 lm, 0 downlights, 168 W. (Note: the cove gives 2.4 × the light asked for; with these default
strip values the line style is generous. Change `elec.strip.lmPerM` to your strip's catalogue value.)

In this version (calculation 0.15.0, `elec.light.mainKinds`) a bedroom is never lit by its strip alone: the whole
generator lights it as "mixed", the same strip plus a main light of downlights in the even grid of `elec.light.maxSpacing`
(2 m) inside the cove: ⌈3 ÷ 2⌉ × ⌈4 ÷ 2⌉ = 2 × 2 = 4 downlights, at (1.25, 1.5), (2.75, 1.5), (1.25, 3.5), (2.75, 3.5).
The lumen method asks none (the strip alone gives more than 2000 lm), so the grid decides. Watts = 168 + 4 × 10 = 208 W;
the downlights are on one gang of the switch and the strip on the other.

Expected (whole generator): style mixed, strip 14 m, 4 downlights by the grid, 208 W, two gangs. Corridors (not in
`elec.light.mainKinds`) keep the strip alone.

## LT3. Majlis 6 × 6 m, 200 lx, "mixed" (strip + downlights for the rest)

- Lumens needed = 200 × 36 = 7200 lm.
- Cove 5 × 5 m → strip 20 m → 20 × 1200 × 0.35 × 0.8 = 6720 lm.
- Missing 7200 − 6720 = 480 lm → downlights = ⌈480 ÷ 400⌉ = 2.
- Watts = 20 × 12 + 2 × 10 = 260 W.

Expected: strip 20 m, 2 downlights, 260 W.

## LT4. Stair 2.2 × 4.2 m and corridor 10 × 1.1 m, 100 lx, downlights (pre-release fixes)

Rule: `elec.light.circulation` (design-rule, a convention of this tool, not a code requirement): in stairs, corridors and
lobbies the even grid is at most 3.0 m apart instead of the 2.0 m of `elec.light.maxSpacing`. The room gets the larger
of the lumen-method count and the grid count, as in every other room. Plan: the 10 × 20 plan of simple mode (Basra,
3 bedrooms, 2 floors), ground floor.

Stair, 2.2 × 4.2 = 9.24 m²:
- Lumen method: 100 × 9.24 = 924 lm; 924 ÷ 400 = 2.31 → **3**.
- Grid at 3 m: ⌈2.2 ÷ 3⌉ × ⌈4.2 ÷ 3⌉ = 1 × 2 = 2. The lumen method's 3 is larger, so **3 downlights**.
- Before (2 m grid): ⌈2.2 ÷ 2⌉ × ⌈4.2 ÷ 2⌉ = 2 × 3 = 6, twice what the light level asks.
- Estimated light: 3 × 400 ÷ 9.24 = 129.87 lx.

Corridor, 10 × 1.1 = 11 m²:
- Lumen method: 1100 ÷ 400 = 2.75 → 3.
- Grid at 3 m: ⌈10 ÷ 3⌉ × ⌈1.1 ÷ 3⌉ = 4 × 1 = **4 downlights**, 2.5 m apart (was 5 with the 2 m grid).
- Estimated light: 4 × 400 ÷ 11 = 145.45 lx.

Expected: stair 3 (lumen), corridor 4 (grid). With `elec.light.circulation` kinds empty: stair 6, corridor 5.
