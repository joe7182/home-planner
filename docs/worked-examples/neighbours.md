# Worked example: the "neighbours and uncooled rooms" part of a room's cooling load

Test: `tests/worked/neighbours.worked.test.js`.

## N1. Guest room, simple mode 10 × 20 m, Basra, 3 bedrooms, at its peak hour

The case a reviewer checked by hand in simple mode: land 10 × 20 m, city Basra (IQ-BSR), 3 bedrooms, the plan the
generator makes (`simpleProject`, `src/core/simple/index.js`). Room: ground floor «غرفة ضيوف» (guest room, kind majlis,
cooled), 0 – 7.3 m × 10.9 – 15 m, wall height 3 m. In this room the neighbour part is the largest of the nine parts. (Phase 6b review: the stair is now drawn 1 m past its own depth; until then it bordered this room, 179.38 W more.)

Formula (`cooling.neigh`, tool A's method, factor k per neighbour type):

Q(h) = Σ U · A · k · (T_o(h) − T_in) over every surface between the room and a space that is not cooled.

### What lies around the room, and what is counted

| side | space on the other side | cooled? | counted as |
|---|---|---|---|
| north, x 0 – 2.2 | «مطبخ ·», the part of the kitchen beside the stair (the stair ends 1 m past its own depth, Phase 6b review) | yes | not counted |
| north, x 2.2 – 4.4 | kitchen | yes | not counted (cooled on both sides) |
| north, x 4.4 – 6.4 | light well | outside | outside wall (part "walls", not this part) |
| north, x 6.4 – 7.3 | hall «هول» | yes | not counted |
| west, x = 0 | the neighbour's house (party side W) | – | party wall, k = `cooling.partyFactor` 0.3 |
| east, y 10.9 – 13.1 | guest bath «حمام ضيوف» | no (kind bath, `use.defaults`) | wall, k = `cooling.unconditionedFactor` 0.5 |
| east, y 13.1 – 15 | wash room «مغاسل» | no (kind service) | wall, k 0.5 |
| south | outside | – | outside wall (part "walls") |
| ceiling | first floor: front corridor «ممر أمامي» 0 – 10 × 10.9 – 12 | no (kind corridor) | slab 7.3 × 1.1 m, k 0.5 |
| ceiling | first floor: terrace 0 – 3.2 × 12 – 15 | outside | roof (part "roof") |
| ceiling | first floor: bedroom 2 | yes | not counted |
| floor | soil (ground floor) | – | not counted: a slab on the ground is never taken against outdoor air |

Each wall is counted once: only by the cooled room, and only when the room on the other side is not cooled.

### Inputs

- Basra design dry bulb 49.4 °C, daily range 17.9 K (city table); July offset 0 (`cooling.monthOffset`).
- Room peak (sum of all nine parts) in July at hour index 15, where the daily-range fraction is X = 0.03
  (`cooling.dailyRange.profile`): T_o = 49.4 − 17.9 · 0.03 = **48.863 °C**; T_in = 24 °C → T_o − T_in = **24.863 K**.
- Inside wall (default `brick12int`): gypsum 12 mm (λ 0.36) + solid brick 120 mm (λ 0.54) + gypsum 12 mm, with
  Rsi = 0.13 on both faces (ISO 6946): U_int = 1/(0.13 + 0.033333 + 0.222222 + 0.033333 + 0.13) = 1/0.548889 = **1.82186 W/m²K**.
- Party wall = the outside wall (default `brick24`): cement mortar 12 mm (λ 0.99) + brick 240 mm (λ 0.54) + gypsum 12 mm,
  Rse 0.04, Rsi 0.13: U_wall = 1/(0.04 + 0.012121 + 0.444444 + 0.033333 + 0.13) = 1/0.659899 = **1.51538 W/m²K**.
- Slab U = `cooling.slabU` 2.5 W/m²K (estimate). No door in any of these walls.

### Surface by surface

| surface | U (W/m²K) | A (m²) | k | U·A·k (W/K) | W at 24.863 K |
|---|---|---|---|---|---|
| party wall, 4.1 × 3 | 1.51538 | 12.30 | 0.3 | 5.5918 | 139.03 |
| wall to the guest bath, 2.2 × 3 | 1.82186 | 6.60 | 0.5 | 6.0121 | 149.48 |
| wall to the wash room, 1.9 × 3 | 1.82186 | 5.70 | 0.5 | 5.1923 | 129.10 |
| ceiling under the front corridor, 7.3 × 1.1 | 2.5 | 8.03 | 0.5 | 10.0375 | 249.56 |
| **sum** | | | | **26.8337** | **667.17** |

Expected: neighbour part of the guest room at its peak hour **667.17 W**, and the trace lists these four surfaces with
the same U, A, k and W.

### Why it is large, and how sure it is

The part is large for three plain reasons: the outdoor–indoor difference at the Basra peak is 25 K; the 12 cm brick
partition has no insulation (U 1.82, more than the 24 cm outside wall); and 32.6 m² of walls and ceiling of this room touch
uncooled space. The k values are estimates (tool A, no source):

- ASHRAE Handbook—Fundamentals 2017, Ch. 18, §6.5, eq. 32 suggests, when nothing is known about a neighbouring space
  without heat sources or sun, t_b − t_i = (t_o − t_i) − 2.8 K, i.e. k = (24.863 − 2.8)/24.863 = 0.887 here. With that
  k for the bath, wash room and corridor the part would be 139.03 + (149.48 + 129.10 + 249.56) · 0.8874/0.5 = 1076 W.
- With k = 0.3 for those three (an inner room that stays near the cooled rooms) the room's own peak moves to August
  15 h (T_o 48.363 °C, 24.363 K), and the part there is (5.5918 + (6.0121 + 5.1923 + 10.0375) · 0.6) · 24.363 =
  18.3369 · 24.363 = **446.74 W** (checked in the test with the project value
  `cooling.unconditionedFactor` = 0.3, status "user").

So 0.5 is a middle value. Change the three k values per project in "values used" when the neighbouring spaces are known
(for example a cooled neighbour: party factor near 0), or mark a corridor or bath as cooled when it has its own AC.
