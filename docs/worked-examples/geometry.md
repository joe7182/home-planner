# Worked examples: geometry (walls, roof, openings) and importers

Test: `tests/worked/geometry.worked.test.js`. Coordinates in metres, x to the east, y to the south (screen down), as in A and B.

## G1. Two rooms side by side: wall lengths and roof

Inputs: one floor, wall height 3 m. Room A = rectangle x 0–4, y 0–3. Room B = rectangle x 4–8, y 0–3. Nothing above.

Hand calculation:
- The edge x = 4 from y 0 to 3 belongs to both rooms (A's east edge, B's west edge, facing each other) → one interior wall, length 3 m.
- Every other edge has no room on the other side → exterior. A: north 4 + west 3 + south 4 = 11 m. B: north 4 + east 3 + south 4 = 11 m. Exterior total = 22 m.
- B's engine splits the north side at x = 4 because two different rooms own the two halves → the north side is two runs (4 m + 4 m), same for the south: 6 exterior runs in total.
- Roof: no floor above, so the whole footprint is roof = 8 × 3 = 24 m².

Expected: interior 1 run, 3 m; exterior 6 runs, 22 m; roof 24 m².

## G2. Roof under a partial upper floor

Inputs: ground floor as G1. First floor: only room C = x 0–4, y 0–3 (over A).

Hand calculation: ground roof = ground footprint not covered by first-floor rooms = 24 − 12 = 12 m² (over B). First-floor roof = 12 m² (nothing above). Total roof 24 m².

Expected: ground roof 12 m², first-floor roof 12 m².

## G3. Does an opening fit its wall?

Rule (A and B): width ≤ wall length − 0.2 m; sill + height ≤ wall height; the centre is kept at least w/2 + 0.1 m from each end.

Inputs: room A of G1 (4 m north wall), wall height 3 m.
- Window 3.9 m wide: 3.9 > 4 − 0.2 = 3.8 → rejected "too-wide".
- Window 1.2 × 2.9 m, sill 0.9: 0.9 + 2.9 = 3.8 > 3 → rejected "too-tall".
- Window 1.2 × 1.2 m, sill 1.0, centre asked at 0.5 m from the corner: minimum centre = 1.2/2 + 0.1 = 0.7 m → placed at 0.7 m.

## I1. Importing a tool-A file: side + distance → edge + distance

A stores an opening as room name + side (N/E/S/W) + `at` (distance from the left end seen from inside the plan: from x0 on N/S, from y0 on E/W). v3 stores room + polygon edge + centre distance along that edge, edges numbered from the NW corner clockwise: 0 = N (west→east), 1 = E (north→south), 2 = S (east→west), 3 = W (south→north).

Inputs: A kitchen x 3.75, y 0, w 3.75, h 3.75; window `side: "W", at: 0.9` (the centre, as A uses it).

Hand calculation: W is edge 3, which runs from the SW corner (y = 3.75) up to the NW corner (y = 0). A's 0.9 m is measured from y = 0, so along edge 3 the distance is 3.75 − 0.9 = 2.85 m.

Expected: edge 3, at 2.85.

## I2. Importing a tool-A group: the first room is the room, later rectangles are its parts

Inputs: A rooms "صالة" (x 0, y 0, w 4, h 4, group 1) and "صالة" (x 4, y 0, w 2, h 2, group 1).

Hand calculation: A joins rectangles with the same group into one room (one cooling unit, one name). v3 keeps the first as the room and gives the second `partOf` = the first room's id; the shared edge (x = 4, y 0–2) is not a wall.

Expected: 2 v3 rooms, the second with `partOf` equal to the first's id; no interior wall run between them.
