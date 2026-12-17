# Printed report (Phase 5)

The report is a printout of the results. The user prints it, or saves it as a PDF, from the browser. It contains no
number of its own: each number is read from the calculations (`getResults`) and then formatted.

- Model, pure: `src/core/export/report.js`. It provides `reportModel(project, R, { lang, t, date })`, which returns
  `{ title, meta, words, sections }`.
- Layout: `src/ui/print/report-html.js`. It provides `reportHtml(model, { lang, dir, planSvg(floorIndex), fill? })`,
  which returns one HTML fragment with its own `<style>`.
- Words: `src/i18n/ui-export-report.js` (`rep.*` keys, Arabic and English). The report also uses the words that
  already exist for the results tabs. The file is not registered in `src/i18n/index.js` yet.

## Sections (in print order)

1. **Cover.** Project name, city (marked "assumed" when none was chosen), date (passed in), app and calculation
   versions, and the standing line that the results are preliminary and must be reviewed by an engineer. It also gives
   the cooling method, "simplified hourly method using ASHRAE daily-range profile and sol-air temperature", and a list
   of contents.
2. **Plan.** One sheet per floor (see "Plan sheets" below).
3. **Rooms.** For each floor: name, type and area of every space. The parts of a room are added to the room. The floor
   total is the take-off's indoor area (rooms + stairs), followed by the house total.
4. **Cooling.** House total and its range, the AC count, and the design conditions (Tdb, WB, DR), each with its
   status and its station (name, WMO number, distance, ASHRAE edition). Then, room by room: peak, range, the AC chosen
   and its delivered capacity as a percentage of the load. The selection rule keeps this at 100 % or more. A room
   below 100 % (possible only if the user changes the tolerance) gets a note.
5. **Electrical.** For each floor: main breaker, maximum demand and number of circuits. Then the circuits (id, type,
   rooms, design current, breaker, cable, length), the calculation's warnings and the "not included" note.
6. **Solar PV.** Panels with their range, installed kWp, batteries and battery type, inverter, and yearly yield with
   its range. Then the monthly table (sun hours, performance ratio, kWh) and the PVGIS attribution.
7. **Quantities.** Each item with its quantity, unit, range and status. Price and cost columns appear only when the
   user has entered prices.
8. **Plan checks.** Every check row with its result (passes / warning / fails), room, check, value text and note.
9. **Values to verify and estimates used.** Every assumption row with the status `verify` or `estimate` that the
   traces of the areas shown use (cooling, electrical, PV, quantities, checks), with its value and source. Sun and
   upgrades are not in the report, so their values are not listed.
10. **Sources and attributions.** The PVGIS attribution text the app already uses, with dataset and retrieval date.
    Also the ASHRAE Handbook—Fundamentals 2025 edition (read through the independent viewer ashrae-meteo.info), the
    Wikidata coordinates source and the IANA time zone source of the city.

Status words: a number whose trace rests on a `verify` or `estimate` value shows that word. In key–value rows it sits
beside the value. In tables, a status column gives the weakest status of the numbers in that row. Design conditions
always show their status.

If one area fails (for example, cooling throws), its section becomes a single note, "This part could not be
calculated: …". The rest of the report is still made.

## Pagination and the sheet

- `@page { size: A4; margin: 15mm }`. The printed pages always use the same engineering-sheet look: black ink on
  white, hairline rules, square corners and tabular numerals. They use no app colour tokens.
- **Title block on every page**, made with CSS page-margin boxes:
  - top left: project · city · date
  - top right: the sheet title. Each section is its own named page, so the title is that section's.
  - bottom left: app and calculation versions, and "preliminary – to be checked by an engineer"
  - bottom right: "Page N of M", from `counter(page)` and `counter(pages)`
- Every section except the cover starts on a new page (`break-before: page`, and each section is its own named page).
  Each plan sheet also starts a new page.
- Table header rows repeat on each page (`thead { display: table-header-group }`). Rows, list items and figures do not
  split (`break-inside: avoid`).
- The report root has `lang` and `dir`. Every number, with any Latin letters attached to it (circuit ids such as L1,
  versions, dates, ranges such as "22,751 – 26,296"), is placed in a left-to-right span. In the margin boxes the same
  is done with LRI…PDI characters, because a span cannot be used there.

### Plan sheets

`planSvg(floorIndex)` must return an `<svg>` whose `viewBox` is in metres (content box + 0.8 m). The sheet then:

- picks a real paper scale, the first of 1:50, 1:100 or 1:200 at which the drawing fits 180 × 185 mm. 1:500 is used
  only if none of those fits.
- sizes the SVG in mm (width = viewBox width × 1000 / scale) and prints "Scale 1:n".
- draws a 5 m scale bar at that scale, with 1 m segments.
- draws a north arrow rotated by `project.orientation.north`, the same `rotate(north)` the editor's north arrow uses.
- draws a legend of the space fills and wall types used on that floor. Fill colours come from the editor's
  `fillOf()`, or from the `fill` option. Wall swatches are drawn at their real thickness at the scale. The wall-type
  rule copies `wallStyle()` of `src/ui/editor/draw.js` (`wallClass()` in report.js), so the two must be kept in step.

## How it was tested

- `tests/unit/export-report.test.js` (14 tests) runs on the three fixtures in both languages. It checks that every
  value in the model equals the calculation's own: cooling total and range, room peaks and ranges, AC sizes and margins
  (≥ 100 %), design conditions, main breakers, maximum demand, circuits and breakers, PV panels and range, kWp,
  batteries, inverter, yearly and monthly yield, every quantity and its range, and room and floor areas against the
  take-off. It also checks that:
  - every verify/estimate assumption, found by an independent deep scan of the traces, is listed, and nothing else is
  - Arabic and English give identical numbers
  - no section, table or list is empty, and no raw message key, "undefined" or "NaN" appears in the text
  - cost appears only with prices
  - a failing area becomes a note
  - the scale choice is right, and the HTML has its print rules
- `tests/build/report-print.test.js` uses the installed Chrome through playwright-core and does not need the app
  build. It renders a two-floor test plan in Arabic and English with a stand-in plan drawing and prints it with
  `page.pdf({ format: 'A4' })`. It reads the PDF text with a small reader (inside the test, which inflates the content
  streams and maps glyphs back through the ToUnicode maps) and checks:
  - the page count (Arabic 26, English 20)
  - "page i of N", the preliminary line and the date on every page
  - from each page's title block, that the sections come in order, each starting on its own page with its heading
  - that the totals appear in the text
  - in the print-media layout, that the scale text is present, the 5 m bar measures 5 000 / scale mm (±0.5 mm), the
    drawing width matches the scale, each plan sheet has a north arrow and a legend, and each section except the cover
    has `break-before: page`
  - zero console errors and zero network requests
- Chrome 159.0.8154.59 is installed. It supports the `@page` margin boxes with `counter(page)` / `counter(pages)`
  (support began in Chrome 131) and named pages. The test confirms this from the PDF text.

## Not verified

- The lead's real `planSvg` drawing has not been tested. The tests use a stand-in drawing of room polygons. The legend
  assumes that the drawing uses the editor's fill colours and the same wall classes.
- Printing from the app page (with the app's own CSS around the fragment) has not been tested. `@page` rules apply to
  the whole document, so the app must hide its other content when it prints.
- The look was checked by eye on a few pages only. The report was not tested on very large plans (1:500) or very
  long project names.
- Browsers other than Chrome were not tested. Firefox and Safari do not support page-margin boxes in the same way.
- Electrical warnings that the calculation writes in Arabic (raw text) are printed as they are in the English report
  too, as the results tab does.
