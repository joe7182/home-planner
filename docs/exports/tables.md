# Schedule exports (CSV and XLSX)

Four schedules can be saved as tables, each as a CSV file and all together as one Excel workbook (.xlsx, one sheet per schedule). Every number comes from the tool's own results for the plan. Nothing is made up for the export. Code: `src/core/export/tables.js` (the tables), `csv.js`, `xlsx.js`. Words: `src/i18n/ui-export-tables.js` (keys `xt.*`).

## What each schedule contains

**1. Bill of quantities.** One row per take-off item: bricks or blocks, cement bags, sand, gravel, rebar, concrete, floor tiles, inside paint, outside paint, doors and window area. Each row gives:
- the item code
- the quantity and its unit
- low and high values where the item rests on estimates (waste, dry-volume factors, rebar per m³ and so on, moved within their stated spread)
- the status in words (from your plan, design rule, estimate, verify…)
- the unit price, cost and cost range, only when you typed a price

The tool has no prices of its own. With no price, the cost cells are left empty, never 0. Concrete is priced through its cement, sand and gravel. The total row adds up the priced items only. The notes give the method, the cost per m² (priced items only) and what is not included.

**2. Load schedule.** One row per circuit, floor by floor. Each row gives the circuit id, type, rooms served, points, connected load (W), design current, breaker, cable size, Ca, Cg, cable quantity, farthest point, voltage drop and its limit, status and warnings. Each floor ends with a subtotal row, and the table ends with a house total.

Where the connected load comes from:
- lighting: the watts of the circuit's rooms
- water heater and cooker: their power in the values used
- AC: its electric power from the cooling calculation

Socket circuits have no known load, so their cell is empty. Their design current is their breaker rating, as in the electrical tab. An AC sized from the area table also has no load figure. Totals of design current and of breakers are sums, not the maximum demand.

**3. Panel schedule.** One block per floor board:
- **Board row:** where the board is (main board or sub-board, and the room), the number of circuits, the maximum demand, the main breaker, the main cable, and a sentence that shows how the maximum demand was found.
- **Circuit rows:** one per circuit, with its breaker and cable.
- **Demand lines:** lighting, sockets, water heaters, cooker and ACs, each with the diversity rule and the registry percentage. Then the sum after diversity and the maximum demand.
- **Board total row:** the number of circuits, Σ design current and Σ breakers.

Each board's demand comes from its own circuits only, as in the electrical tab, so demands are not added across floors.

**4. Door and window schedule.** One row per opening: floor, mark, id, type, the room on each side, count, width, height, sill, area (w × h), glass area (windows) and status.
- **Room on each side:** side 1 is the room the opening was drawn on (for a piece of a room, the room's own name). Side 2 is the room or "outside" across the wall.
- **Glass area:** w × h × `glass.frameFraction`, which is 0.8, an estimate. So window rows have the status "estimate".
- **Mark rule:** on each floor, in the order the openings are saved, doors are D1, D2…, windows W1, W2…, doorless openings O1, O2…. Numbering starts again on every floor, and the floor column tells them apart. The letters are the same in Arabic and English.
- **Openings that do not fit:** an opening that does not fit its wall is listed with count 0 and a note. It is left out of the totals, as it is in the quantities.
- **Totals:** per type (count, area, glass) and for all openings. The door count and the window area equal the quantities' "doors" and "window area" items.

**Status.** Every row says the weakest value it rests on, in words. The order from weakest is verify, estimate, your value, design rule, referenced, from your plan. A number that rests on an estimate or a value to verify carries that status in its row.

## File formats

- **CSV** (one file per schedule):
  - Text is UTF-8 with a byte-order mark, so Excel shows Arabic.
  - Fields are separated by commas, lines end with CRLF, and quoting follows RFC 4180.
  - Line 1 is the column labels with units, e.g. `Design current (A)`. Then come the rows, then the totals row, then an empty line, then the notes, one per line.
  - **Numbers:** dot as the decimal mark, no thousands separator. Each column is rounded to the decimals it shows (0, 1 or 2), with no trailing zeros. An empty cell stays empty.
  - A text cell that starts with `= + - @` gets a leading apostrophe, so a spreadsheet does not run it as a formula.
  - **CSV for Excel** (choice above the CSV buttons, file name ends `-excel.csv`): the same cells with `;` between fields and a decimal comma, when the browser's region writes numbers as `1,5`; otherwise identical to the standard file. The region is read from the browser (`Intl.NumberFormat`), because a page cannot read the Windows list-separator setting. No `sep=` line. Tested: unit test (same cells as the standard file) and a browser test in a `de-DE` browser.
- **XLSX** (one workbook):
  - The workbook is written by hand as a ZIP of stored entries, each with its CRC-32 and UTF-8 names, holding the standard Office Open XML parts.
  - Each sheet has a bold header row that is frozen, then the rows, then a bold totals row (board and subtotal rows are bold too), then the notes.
  - Numbers are stored at full precision. They are shown with grouping and 0 or 2 decimals.
  - The sheet is right-to-left when the language is Arabic.
  - Sheet names are the schedule titles, cut to 31 characters and free of `[]:*?/\`.
  - The date is passed in by the caller and is not read from the clock: the same input gives the same bytes.

## How it was tested

`tests/unit/export-tables.test.js` (11 tests) runs the test plans, each without prices and with test prices on three items, in Arabic and English.
- The CSV is read back with an RFC 4180 parser written in the test. Every cell must equal the table, and every number must equal the results within the CSV rounding.
- The XLSX is unzipped by a reader written in the test. It checks the local headers against the central directory, the CRC-32 of every entry, that the file starts with `PK`, and that `[Content_Types].xml` comes first. The sheet XML is parsed and every number is compared at full precision.
- Checks against the results:
  - the quantities, ranges and costs match the quantity results
  - the circuits match the electrical results
  - Σ breakers matches each board's total
  - the maximum demand, its five parts, the main breaker and the main cable match each floor's results
  - connected load ÷ voltage gives the design current
  - door count and window area match the quantities
  - an opening that does not fit is not counted
- Arabic and English give the same numbers. Labels are never empty and never show a raw key.
- Right-to-left is set only for Arabic. Without prices, no cost cell is 0.

## Not verified

- The files were **not opened in real Excel or LibreOffice**; that could not be done here. The workbook follows the Office Open XML structure. As an extra check outside the test suite, Python's `zipfile` and the `openpyxl` library on the development machine opened a sample. They read the four sheets, right-to-left, the frozen header, bold headers and the numbers. Opening it in Excel and LibreOffice is still to do.
- How Excel guesses the CSV separator depends on the regional setting. The "CSV for Excel" choice follows the browser's region, which usually matches Windows but not always (a user can change either). Not checked in a real Excel: whether a double-clicked `-excel.csv` splits into columns in a `;` region. The XLSX avoids the question and stays the recommended button.
- The electrical and quantity numbers are only as good as the calculations behind them. The export adds no check of its own: an electrician still checks the load and panel schedules.
