# Facts for the website page and the post

The website page and the reel are written from this file only. The first list holds what is tested and may be said
publicly, each with how it was tested. The second holds what must not be said yet. A feature goes into the first list
only when a test or a recorded check stands behind it.

Release: app 3.0.0, calculation version 0.15.1. Tests at that point: 498 calculation and unit tests,
90 browser tests on the single file, 90 on the web app (all passing; 10 more cover the plan drawing, which is off).
Of these, 164 ship in the public repository; the rest need test plans that cannot be published. "Browser tests" run in Chrome on a Windows
computer, without a window (headless), driven by a script.

Pictures for the page and the post: [`screens/`](screens/) (16 images, all of the made-up «بيت 10 × 20 م، طابقان»,
Arabic interface; the README says what each shows). Show only these, never a real person's house.

An independent end-user test ran on 17 Dec 2026 on a real two-floor house whose plan was read from photos with Claude
(the plan and the report are private). It worked end to end; every problem it found is in the README's Known limits
and in the third list below.

## May be said (tested)

| What may be said | How it was tested |
|---|---|
| Arabic first (right to left), English available, one click to switch. | Browser tests switch the language on every screen and read the text; a scan fails on ordinary English words inside Arabic text (`tests/build/lang-simple.test.js`, `tests/unit/asm-names.test.js`). |
| Works with no internet connection: one HTML file, opened in the browser, makes no network request. | Browser test records every request and fails on any (`tests/build/no-network.test.js`). |
| Can also be hosted as a web app: works offline after the first visit and can be installed; a new version waits until the user chooses to reload. Works under a sub-path such as GitHub Pages gives. | Browser tests with the server stopped, with a new release, and under `/home-planner-v3/` (`tests/build/webapp.test.js`). |
| Nothing from the project is sent anywhere; work is autosaved in the browser and saved to a file by the user. | No-network test above; autosave and file save/open tests (`tests/build/app-shell.test.js`, `tests/build/file.test.js`). |
| The plan can come from a photo of a drawing: the tool gives a ready request to copy to an AI assistant that reads images, and opens the assistant's answer. The user checks the reading against the drawing. | The tool side is tested (`tests/build/start.test.js`). The reading itself was tried with Claude only, on a few drawings. Say "for example Claude", never that it reads any plan correctly. |
| The plan can be drawn by hand: floors, rooms, doors, windows, stairs. | Browser tests of the plan editor, with a mouse and with emulated touch (`tests/build/editor.test.js`, `tests/build/editor-touch.test.js`). |
| Cooling load and AC size per room, by an hourly method (ASHRAE daily range, sol-air temperature), for 37 cities: the 18 Iraqi governorates and Gulf cities. | Hand calculations checked by tests (`docs/worked-examples/`, `tests/worked/thermal.worked.test.js`), and comparison with the two older tools' outputs (`tests/fixtures/legacy-outputs/`). |
| Sun on each facade and window; a 3D view with the sun's shadows. | Sun position worked examples (`tests/worked/sun.worked.test.js`); 3D view browser tests (`tests/build/view3d.test.js`). Say the shadows are illustrative. |
| Walk inside the house in 3D: through doors, up the stairs, to any room, at the same pace on a slow computer as on a fast one. | Browser test walks from the front door to an upstairs bedroom with keys only, and jumps to every room (`tests/build/walk3d.test.js`). The same keys held for the same times reach the same upstairs room at 60 and at 5 frames a second (`tests/unit/walk.test.js`). The three examples were walked upstairs by the same route finder. |
| Three example houses to try, made up for the tool (10 × 20 m two floors, 7.5 × 20 m two floors, 12 × 20 m one floor). The website and the reel show these, never a real person's house. | `tests/unit/generator-off.test.js`: exactly these three ship, none matches a test plan, each imports with no change and fails only cross ventilation; `tests/build/start.test.js` opens them; plans and 3D checked by eye on 17 Dec 2026. |
| Glass, film, curtain and insulation options and their effect on the cooling load. | `tests/unit/results-energy.test.js`. |
| Solar panels: output from PVGIS data embedded in the tool. | `tests/worked/pv-quantities.worked.test.js`. |
| Quantities: bricks or blocks, mortar, plaster, slab concrete, finishes. (A plain note, not a feature: cost appears only if the user types their own prices.) | `tests/worked/pv-quantities.worked.test.js`, `tests/unit/quantities.test.js`. |
| Electrical: lighting and socket points per room, circuits, breakers and cable sizes by the methods of BS 7671 and the IET On-Site Guide, with every doubtful value marked "verify". | Hand calculations checked by tests (`tests/worked/demand.worked.test.js`, `cables.worked.test.js`, `lighting.worked.test.js`, `points.worked.test.js`). |
| A printable electrical drawing set (PDF): lighting and switch plans, power plans, cable routes (indicative), board schedule, single-line diagram, a sheet per room with wall views and heights; every sheet marked preliminary and not for construction. Plans of narrow, deep plots go on A3 portrait (the 10 × 20 example at 1:75). Saved as PDF from the browser's print window, with the steps written next to the button. | Printed to PDF in headless Chrome and the pages read back: sizes, scale, sheet order, title block (`tests/build/elec-set-print.test.js`, `tests/unit/elecset.test.js`). |
| A plan check: room areas and sizes, corridor widths, window area, cross ventilation, access between rooms, against minimums the user can change. | `tests/worked/checks.worked.test.js`, `tests/unit/checks.test.js`. |
| Click any number to see how it was worked out, which values it used, and how sure each value is. | The traces of the results are checked by a test helper (`tests/trace-check.js`) in `tests/unit/results-build.test.js`, `results-cooling.test.js` and `results-energy.test.js`. |
| Exports: a printable report (PDF from the print dialog), an Excel workbook, CSV files, a DXF plan with layers. | Report printed to A4 PDF in headless Chrome (`tests/build/report-print.test.js`); files downloaded and read back (`tests/build/exports.test.js`). |
| Opens fast: under 2 s on a mid laptop, measured in Chrome slowed down 4 times. | `tests/build/budget.test.js`: medians over five runs: 0.8–1.1 s (single file), 1.4–1.9 s (web app, first visit), 0.4–0.6 s (repeat visit). The margin to 2 s is thin when the computer is busy. |
| Two looks, light and dark; a simple mode and an engineer mode. | `tests/build/skins.test.js`, `tests/build/design-readable.test.js`. |
| Tried end to end on a real two-floor house, its plan read from photos with Claude: imported on the first try, plan, 3D, results and the electrical set all made. | Independent end-user test, 17 Dec 2026 (private report). Do not quote its numbers: its plan is not public. |
| Free and open source (licence: see `LICENSE`); credit as in the README and `LICENSE`. | — |

## Must not be said yet

- That it designs or draws a house plan by itself, or "AI designs your house". The automatic plan drawing is off.
- That it reads any plan from a photo correctly, or that it works with ChatGPT, Gemini or any assistant other than
  Claude. Only Claude was tried, and every reading must be checked by the user.
- That there is AI inside the tool. There is none: the user copies and pastes to an assistant of their choice.
- That results are ready for construction, approved, checked by a licensed engineer, or compliant with any code. They
  are preliminary; values marked "verify" or "estimate" are not checked.
- That the electrical design is complete or safe to install: earthing, RCD selection, fault levels, disconnection
  times, surge protection and phase balance are not designed. Cable routes are indicative.
- Anything about structure (columns, beams, foundations, reinforcement) or plumbing.
- Heating loads: only summer cooling is calculated.
- That it works on phones or tablets, or in Firefox or Safari. Phones were only emulated in Chrome; Firefox and Safari
  were not tried.
- That the DXF opens in AutoCAD, or that the Excel and CSV files open correctly in Excel. Neither was tried; the DXF
  passed the ezdxf library's audit only (Phase 5b).
- That the printed sheets come out right on paper. Printing was tried to PDF in headless Chrome only (and headless Edge in an earlier phase).
- Built-in prices or costs: the tool has none.
- That the 3D shadows are exact: the sun's direction is tested, the shadow shapes were checked by eye only.
- Cities or countries beyond the 37 in the tool.
- That the 3D walk climbs every stair: rooms overlapping by more than 15 cm can still close a stair doorway (README,
  known limits; up to 15 cm they share one wall, `tests/unit/overlap-walls.test.js`). Say "walk inside" and show the 10 × 20 example.
- That the print button saves a PDF by itself. It opens the browser's print window on the default printer; the user
  chooses "Save as PDF" and unticks headers and footers.
- That the main breaker and maximum demand on the board are a supply recommendation. They are a cautious upper figure
  from the tool's rules; a large house needs a three-phase supply sized by a licensed electrician.
- That switches and points are placed as an electrician would. They follow rules by room and door; every room sheet
  needs review.
- That the walk up the stairs is easy: it takes practice; "Go to" jumps to any room.
- That a covered balcony or overhang shades its room in the calculation: it does not yet.
- That it was tried with saving by hand from the print window, on a real phone, on paper, in Excel or AutoCAD, or
  hosted on GitHub Pages: none was done yet.
- That the whole test suite is public. Only part of it ships in the repository; the full suite runs privately on plans
  that cannot be published (README, for developers).

## Limits to state with any claim (from the README's Known limits)

- Results are preliminary, for discussion with an engineer and a licensed electrician; "verify" values are unchecked.
- Cooling is summer only; no heating.
- Electrical: board totals are a cautious upper figure (a large house needs three-phase, sized by an electrician);
  switch positions and points follow rules and need review; the table exports' subtotal row sums breaker ratings.
- Printing: choose "Save as PDF" in the print window (it opens on the default printer) and untick headers and footers.
- Plan from a photo: tried with Claude only; check every room; glass balcony doors may be read as windows (add a door);
  set north if the drawing has no arrow; rooms overlapping by more than 15 cm keep two walls.
- 3D walk: stairs take practice; "Go to" jumps to any room.
- Small text and layout issues remain (code names on the "Values used" page, English units in Arabic pages, a cut status
  text at 1366 px and on phones, crowded labels on busy plans, near-empty continuation pages, "Open air" for every
  outdoor space in the DXF).
- Not tried: real phones, Firefox, Safari, AutoCAD, Excel itself, paper, other assistants, saving by hand from the print
  window, GitHub Pages.
