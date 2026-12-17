# DXF export

Code: `src/core/export/dxf.js`, `exportDXF(project, R, { lang, t, date, city, labels })` → text of a `.dxf` file.
Words: `src/i18n/ui-export-dxf.js` (keys `dxf.*`, Arabic and English). Test: `tests/unit/export-dxf.test.js`.

## What the file is

- **Format:** the AutoCAD R12 DXF subset (`$ACADVER AC1009`), plain ASCII, CRLF line ends. Sections: HEADER, TABLES
  (line type CONTINUOUS, the layers, text styles STANDARD and ROOMNAMES), ENTITIES, EOF. Entities used: LINE, POLYLINE with VERTEX and
  SEQEND (closed = flag 1), CIRCLE, ARC, TEXT. No LWPOLYLINE, no DIMENSION entities, no blocks.
- **Units:** metres (`$INSUNITS 6`, `$MEASUREMENT 1`). One drawing unit is 1 m.
- **Axes:** X is the plan's x. Y is the plan's y with its sign changed (Y = −y). The project stores y pointing down,
  as on screen. CAD has y pointing up. Flipping the sign shows the plan the same way round as in the tool.
- **Floors:** floor 0 keeps the plan's own x. Each later floor is moved to the right along X by
  (width of all floors' content, including the plot when known) + 6 m. All floors can then be seen at once. Every floor
  also has its own set of layers, so one floor can be switched off. The title block gives the exact move.

## Layers

Each floor has its own layers, prefixed `F0-`, `F1-` … by floor number. Layer names are ASCII only. The floor's own
name is written as text above its drawing.

| Layer | Contents |
|---|---|
| `Fn-ROOMS` | One closed polyline per room. A room's extra pieces are separate polylines. The corners are the stored polygon. |
| `Fn-WALLS` | One line per wall run from `buildWalls`, along the wall centre line. |
| `Fn-WALLS-FACE` | Both faces of each wall, at the outside/inside wall thickness from the results settings (the chosen masonry). Faces are broken at openings. Each run's ends extend by half the thickness so that corners close, as in the 3D model. Rails have no faces. |
| `Fn-DOORS` | Doors and doorless openings. Each has one closed polyline (the gap in the wall). A door also has its leaf (a line) and its swing (a 90° arc whose radius is the door width). |
| `Fn-WINDOWS` | One closed polyline per window (the gap) and the glass line. |
| `Fn-STAIRS` | Step lines, clipped to the stair outline. A straight stair has an arrow. A curved stair has radial steps and its inner arc. |
| `Fn-TEXT-NAMES` | For each room with a name (a room and its pieces count as one room): its name, in text style `ROOMNAMES`. |
| `Fn-TEXT-ROOMS` | For each room: its area, e.g. `21.28 m²`. |
| `Fn-ELEC` | One circle and a short code per electrical point from `R.electrical()`, plus the board. The codes are L light, SW switch, S socket, AC, WH water heater, CK cooker, LED strip, DB board. LED strips also have their outline. |
| `Fn-DIMS` | The overall building size and, when the land answers give a plot, the plot outline and size. Each is drawn as plain lines with end ticks and a text label. |
| `TITLE` | The floor captions and the title block. The title block holds the project name, city, date (passed in by the caller, never read from the clock), tool version, calculation version, the line "preliminary – to be checked by an engineer", units, the floor move, a note on the flipped Y axis, any notes, and a legend of the layers and point codes. |

Numbers are never made up. Room polygons, wall runs, opening places, stair lines and electrical points come from the
same functions the app uses: `buildWalls`, `placeOpenings`, `straightStairLines`/`curvedSteps`, and `R.electrical()`.
Room areas come from `groupArea`, the sum the plan editor puts on its labels. Wall thickness comes from `R.settings.q`.
Text heights and symbol sizes (e.g. a 0.1 m circle per point) are drawing sizes only.

If the plan has no rooms, or the electrical calculation throws, the file is still written without the ELEC layers, and
a note in the title block says so. Openings that do not fit a wall are drawn on their room edge, as in the editor, and
are listed in a title note.

## Arabic text

**Label choice (export card, «نصوص ملف DXF»):**

- **Latin letters (English)**, the default. All words are English. A room, floor or project name that has non-Latin
  letters is replaced by the room's use, numbered when a floor has more than one (`Bedroom 1`, `Bedroom 2`). A name
  already typed in Latin letters is kept. The file then has no Arabic at all, so it reads the same in any CAD program.
- **Names as typed.** Words in the interface language; names exactly as typed, Arabic included. The room names are
  alone on layer `Fn-TEXT-NAMES` and use text style `ROOMNAMES`. To show Arabic joined, give that one style an
  Arabic-capable TTF or SHX font in the CAD program; nothing else needs restyling.

R12 text is ANSI. Every character outside printable ASCII is written as AutoCAD's `\U+XXXX` escape. For example,
`حمام` becomes `\U+062D\U+0645\U+0627\U+0645` and `²` becomes `\U+00B2`. Bidi control marks are removed, and line
breaks become spaces. `decodeDxfText` in the same module reverses the escapes.

CAD programs draw these letters in the stored (logical) order. They do not join them or lay them out right to left the
way a browser does, so an Arabic name may appear as separate letters in reverse visual order. The text itself is correct,
and copying it out gives the right name. For this reason, the electrical point codes are short Latin letters in both
languages.

## How it was tested

`tests/unit/export-dxf.test.js` builds the DXF for the test plans (one and two floors) in Arabic and
English. It then reads each file back with a small group-code parser written in the test and
checks:

- the file is ASCII with CRLF line ends and contains code/value pairs only;
- the sections are HEADER, TABLES, ENTITIES in that order, it ends with EOF, `$ACADVER` is AC1009 and `$INSUNITS` is 6;
- every layer used is declared in the LAYER table, the table count is right, and every layer name is ASCII;
- every POLYLINE ends with SEQEND;
- per floor, the number of closed polylines on ROOMS equals the number of rooms. Each polyline's corners are the room
  polygon (moved and flipped), and its shoelace area equals `area(room.poly)` within 1e-6 m²;
- floors do not overlap, and the move stated in the title is the real one;
- room names (Arabic) come back unchanged after decoding `\U+XXXX`. Each area text equals `groupArea(...).toFixed(2)`;
- WALLS has one line per `buildWalls` run, and the total length equals the `buildWalls` total within 1e-6 m;
- closed polylines on DOORS plus WINDOWS equal the floor's openings, split by type. Arcs equal the doors and have the
  door width as radius and a 90° sweep;
- circles on ELEC equal `R.electrical()`'s points on that floor plus the board. Socket codes equal the socket count;
- the title block has the name, city, date, both versions and the engineer notice;
- the same input gives the same file;
- an empty plan, a plan with no floors, and an electrical calculation that throws still give a valid file without ELEC;
- the text escapes round-trip, including a character outside the 16-bit range;
- the Arabic and English dictionaries have the same `dxf.*` keys, and the English words contain no Arabic.

## Checked with ezdxf (Phase 5b)

The three fixture plans, each exported three ways (Latin labels; names as typed with Arabic words; names as typed with
English words), were read with **ezdxf 1.4.5** (Python, installed in a scratch folder, not part of the tool): the strict
reader `ezdxf.readfile`, then `doc.audit()`, then the tolerant `ezdxf.recover.readfile`. All nine files: version AC1009,
**0 audit errors, 0 fixes**, 0 recover errors. Every room name is in style `ROOMNAMES`; ezdxf's own
`decode_dxf_unicode` gives back every Arabic room name. The Latin files have names such as
`Bedroom 1`, `Kitchen`, `Corridor 1`.

## Not verified

- **The file was not opened in AutoCAD, LibreCAD, QCAD or any other CAD program.** No CAD program is installed where
  this was built; ezdxf (above) is a reader library, not a CAD program, and does not draw. Open the three fixture
  exports in at least LibreCAD and one AutoCAD-family program before release.
- `$INSUNITS` and `$MEASUREMENT` were added in later DXF versions than R12. Most readers ignore header variables they
  do not know, but this has not been checked in a real program.
- How Arabic `\U+XXXX` text looks in each program, and whether a font with Arabic letters is picked, was not checked
  (see above).
- Wall faces are not trimmed where walls meet at T-junctions, so short overlaps can show there.
