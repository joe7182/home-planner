# Worked examples: plan generator (ported from B `generatePlan`)

Test: `tests/worked/generator.worked.test.js`. Sizes in metres; B rounds the generator geometry to 0.1 m (`gen.grid`).
The layout numbers used below are B's own choices (registry `gen.layout`, status *design-rule*).

## P1. Stair footprint (Blondel)

Rule: a straight stair in two flights side by side. Width = 2 × stair width + 0.2 m gap. Depth = (storey height ÷ riser)
treads of the tread depth, halved (two flights), plus a 0.3 m landing; at least 3.2 m. Storey height = wall height + 0.1 m
slab. Riser 0.17 m and tread 0.28 m satisfy Blondel's 2R + G = 0.62 m (registry `stair.riser`, `stair.tread`, referenced).

Hand calculation (stair width 1.0 m):
- Width 2 × 1.0 + 0.2 = 2.2 m.
- Wall 3.0 m: 3.1 ÷ 0.17 = 18.24 risers; × 0.28 = 5.11 m; ÷ 2 = 2.55; + 0.3 = 2.85 → 2.9 m on the grid; below 3.2 → **3.2 m**.
- Wall 3.6 m: 3.7 ÷ 0.17 = 21.76; × 0.28 = 6.09; ÷ 2 = 3.05; + 0.3 = 3.35 → **3.3 m** (above 3.2, kept).

Expected: 2.2 × 3.2 m (3.0 m walls), 2.2 × 3.3 m (3.6 m walls).

## P2. Packing the street row: spare width goes to the guest room

Inputs: row 10 m wide, 4 m deep. Guest room 16 m² (smallest side 3.2), guest WC 2 m² (smallest side 1.2, may grow 10 %),
entrance 4 m² (smallest side 1.1). Other rooms may grow 30 %.

Hand calculation:
- Base width of each room = max(smallest side, area ÷ depth): guest max(3.2, 4.0) = 4.0; WC max(1.2, 0.5) = 1.2;
  entrance max(1.1, 1.0) = 1.1. Sum 6.3 m ≤ 10 m, spare 3.7 m.
- Spare shared by area (total 22 m²), capped by each room's growth: guest min(3.7 × 16/22 = 2.69, 4.0 × 0.3 = 1.2) = 1.2;
  WC min(0.34, 0.12) = 0.12; entrance min(0.67, 0.33) = 0.33. Widths 5.2, 1.32, 1.43 → still 2.05 m spare.
- The rest goes to the living spaces in B's order (hall, majlis, …): the guest room is a majlis → 5.2 + 2.05 = 7.25 → 7.3.
- WC 1.32 → 1.3. The last room takes what is left: 10 − 7.3 − 1.3 = 1.4.

Expected: guest 7.3, WC 1.3, entrance 1.4 m wide, all 4 m deep, no warning.

## P3. The same row on a 5 m wide plot: too narrow

Hand calculation: the bases need 6.3 m but only 5 m is there, so every base is scaled by 5 / 6.3 = 0.794:
guest 4.0 × 0.794 = 3.17 → 3.2; WC 1.2 × 0.794 = 0.95 → 1.0; entrance takes the rest 5 − 3.2 − 1.0 = 0.8. B warns that the
row does not fit ("6.3 م مطلوبة، 5 م متاحة").

Expected: widths 3.2, 1.0, 0.8 and one warning containing "(6.3 م مطلوبة، 5 م متاحة)".

## P4. North from the street side, and a plot that is too small

Inputs: Iraqi defaults, land 8 × 10 m, front garden 3 m, street on the east side, one floor, one bedroom.

Hand calculation:
- The drawing always has the street at the bottom. Street east → compass azimuth of the bottom side is 90°, so the plan's
  north angle = 180 − 90 = **90°**.
- Buildable: 8 m wide, 10 − 3 = 7 m deep. B warns when the buildable area is under 6 m wide or 8 m deep: 7 < 8 → the first
  warning is "المساحة القابلة للبناء صغيرة جداً (8 × 7 م) …".

Expected: `north` 90, first warning as above.
