# Contributing · المساهمة

Thank you for helping. This tool gives numbers people may build with, so the rules below are about honesty first.
شكراً لمساعدتك. أرقام هذه الأداة قد يُبنى عليها، لذلك القواعد أدناه تبدأ بالصدق.

## Rules

1. **No number without a source.** Every value a calculation uses is a row in the registry
   (`src/core/assumptions/registry.js`) with its source and a status: *referenced* (cited table or formula),
   *estimate* (a stated engineering judgement) or *verify* (from a paid standard that was not opened, or not yet
   checked). Do not invent a value; if there is no source, mark it estimate and say why, or leave the feature out.
   A result that depends on an estimate or verify value must show that status.
2. **`docs/to-verify.md` is generated.** After changing the registry run `node scripts/list-verify.mjs`; a test fails
   if the file is out of date.
3. **No network at runtime.** The page's Content-Security-Policy forbids it and a test checks it. Data such as PVGIS
   is embedded at build time, with its attribution. The "plan from a photo" flow stays copy and paste to an AI
   assistant chosen by the user; no API keys in the tool.
4. **Out of scope:** structural design (columns, beams, foundations, reinforcement) and plumbing sizing.
5. **Both languages.** Every word the user sees is in `src/i18n/` in Arabic and English with the same keys
   (`tests/unit/i18n-coverage.test.js`). Arabic is written first and must read naturally, not as a translation.
6. **Colours only from the token file** (`src/ui/theme/tokens.css`) for the screen and from the fixed paper palette
   (`src/ui/theme/paper.js`) for print; `tests/unit/colours.test.js` fails on any other colour in `src/ui`.
   Contrast is checked by `tests/unit/contrast.test.js` (WCAG 4.5:1) in all four looks.
7. **No `alert`, `confirm` or `prompt`.** Use the in-page dialogs and the toast.
8. **When a formula or a default value changes,** bump `CALC_VERSION` in `src/core/version.js` and say what changed in
   `CHANGELOG.md`. Saved projects carry the calculation version they were made with.
9. **A schema change ships a migration** (`src/core/model/migrate.js`) and a test that opens a file saved by the
   previous release.

## Working on the code

```
npm install            # esbuild and playwright-core (dev only; the app has no runtime dependencies besides three.js, vendored)
npm run build          # dist/home-planner.html (single file) and dist/site/ (web app)
npm test               # calculations and worked examples (Node only)
npm run test:browser   # the built single file in the installed Chrome
npm run test:site      # the same suite against the web app, served on 127.0.0.1 with its service worker
npm run test:all       # all of the above
```

The browser tests use the installed Google Chrome (`tests/build/browser.js`); set `HP_BROWSER` to another
Chromium-family browser (for example Edge) to run them there. They make no network requests: any request outside the
page itself is recorded and fails the test.

Layout: `src/core/` (pure calculations, no DOM, no storage, no network), `src/app/` (store and persistence),
`src/ui/` (views), `src/i18n/` (words), `build/` (build script, service worker template, icons), `tests/`,
`docs/` (plan, phase reports, assumptions, worked examples, sources).

A change is ready when `npm run test:all` passes, the words exist in both languages, and the README's "what it does
not do" is still true.
