# Worked examples: plan checks (ported from B `runChecks`)

Test: `tests/worked/checks.worked.test.js`. Coordinates in metres, x to the east, y to the south. Wall height 3 m.
Minimum sizes when the plan has no land answers: B's Iraqi defaults (registry `site.mins.iraq`, status *estimate*):
bedroom 12 m², smallest side 3 m, bath 3.5 m², hall 20 m², windows ≥ 10 % of the floor (`site.wfr`).

## C1. One bedroom, one window, one outside door

Inputs: bedroom 4 × 3 m. Window 1.2 × 1.2 m on the north wall. Door 0.9 m on the south wall (to the outside). No land entered.

Hand calculation:
- No land → one row "land not entered" (warn), as B.
- Area 4 × 3 = 12 m² ≥ 12 → ok, shown "12.0 م² / 12".
- Smallest side: the room is 4 × 3, its width is 3 m ≥ 3 → ok, "3.0 م".
- Window ratio 1.2 × 1.2 = 1.44 m²; 1.44 / 12 = 12 % ≥ 10 % → ok, "12% (1.44 م²)".
- Cross ventilation: windows on one wall only (north), but the outside door is on another wall (south) → warn, "شباك + باب خارجي".
- The door is on an outside wall → the house has 1 outside door (ok); the bedroom is reached from it (ok).

Expected: 7 rows: land warn, area ok, side ok, windows ok 12 %, ventilation warn, outside door ok "1 باب", access ok.

## C2. A bath and a store entered only through a bedroom

Inputs: bedroom 4 × 4 m (x 0–4, y 0–4) with a 1.5 × 1.2 m window on the north wall and an outside door on the south wall.
Bath 2 × 2 m (x 4–6, y 0–2), door to the bedroom. Store «مخزن» 2 × 2 m (x 4–6, y 2–4), kind service with role `storage`, door to the bedroom. (Since Phase 2 the rule reads the role, not the name: a store gets no window or area check because its role is storage. Files from A and B get the role from the name at import.)

Hand calculation:
- Bedroom 16 m² ≥ 12 ok; windows 1.8 / 16 = 11.25 % → "11% (1.80 م²)" ok.
- Bath 4 m² ≥ 3.5 ok. A store has no minimum area and is not a habitable room (no window check).
- Door graph: outside — bedroom — bath, bedroom — store. Everything is reachable from the entrance.
- "Not through a bedroom": remove the bedroom from the graph; the bath and the store are cut off. B accepts this only for a
  bath whose one door goes to a bedroom (an en-suite) → bath ok "حمام ملحق (مقبول)", store bad "الطريق الوحيد عبر غرفة نوم".

Expected: bath `access.notViaBed` ok, store `access.notViaBed` bad.

## C3. A window on the wall shared with the neighbour (rule w1)

Inputs: land 8 × 10 m, no setbacks, no front garden (B rule w1 on). One living room «صالة» 8 × 5 m (x 0–8, y 0–5), window
1.2 × 1.2 m on the west wall, outside door on the south wall.

Hand calculation:
- Side setback 0 < 1 m → both side walls (x = 0 and x = 8) are party walls with the neighbours.
- The window is on x = 0 → bad, "شباك 1.2×1.2 على الجدار الأيسر".
- Area 40 m² ≥ hall minimum 20 → ok. Windows 1.44 / 40 = 3.6 % → "4% (1.44 م²)", bad. (B, and v3, still count the
  party-wall window in the ratio; the w1 row tells the user to move it.)
- Built area 40 m² of 80 m² land → "40.0 من 80.0 م² (50%)"; the room is inside the buildable 8 × 10 m → setbacks ok.

Expected: `party.window` bad, `window.ratio` bad 4 %, `site.setbacks` ok, `site.coverage` "40.0 من 80.0 م² (50%)".

## C-note. A room with one usable outside wall (Phase 6b)

A 4 × 4 m bedroom with rooms to its west, east and south: only its north wall is outside. One window there, a door to
the corridor south of it.

- Outside walls long enough for a window (`checks.minWindowWall`, 1.0 m): north only → 1.
- One wall cannot give cross ventilation, whatever the layout does → `vent.cross` is **note** (B said warn).
- The same room when the east neighbour is only 3.2 m deep: a 0.8 m piece of the east wall is outside, too short for a
  window → still one usable wall → note.
- Without the east neighbour: north and east walls are outside (two usable walls) and the window is on one → **bad**
  (the layout could add a window on the east wall); with a second window on the east wall → ok.

Expected: note, note, bad, ok.
