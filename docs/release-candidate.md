# Release candidate: app 3.0.0, calculation version 0.15.1

Nothing here is published. Making the repository public, hosting the web app and tagging a release are the owner's
decisions.

## The two outputs

`npm run build` makes both, in `dist/` (not committed):

| Output | What it is | Size |
|---|---|---|
| `dist/home-planner.html` | The whole tool in one file. Open it in a browser; no server, no network. | about 1.9 MB |
| `dist/site/` | The web app: `index.html`, `sw.js`, `manifest.webmanifest`, `icons/`, the 3D files, `.nojekyll`. For a static host. | about 2.0 MB in all, about 0.47 MB gzip for the page |

The exact sizes and the build id are printed by the build.

## How to host it (static host)

- Any static host that serves files over **HTTPS** works. HTTPS is needed for the offline service worker.
- Upload the contents of `dist/site/` as they are. No server code, no database, no settings.
- **GitHub Pages from a sub-path** (`https://<user>.github.io/<repository>/`): works as it is. The app uses relative
  paths only, and the service worker's scope is the folder it is served from. A browser test serves the folder under
  `/home-planner-v3/` and checks the worker, the cache, offline use and that nothing is asked outside the sub-path
  (`tests/build/webapp.test.js`). It has not been tried on GitHub's own servers.
- Step-by-step GitHub Pages instructions, with a workflow file: [`hosting.md`](hosting.md).
- The single file needs no hosting: it can be attached to a GitHub release for download.

## The public repository

The development history stays private: until the release candidate, its commits held local paths and test plans that
cannot be published. The public repository is a new one whose first commit is a clean
tree, made by `scripts/export-public.mjs` (no copying by hand):

```
node scripts/export-public.mjs [target] [--test] [--commit]
```

- It takes the tracked files only and leaves out: `tests/fixtures/` (the test plans that cannot be published, and
  outputs computed from them), `tests/legacy/` (needs the two old tools), every test that reads a
  fixture, the worked examples computed from a test plan (ampere, cables, demand, points, pv-quantities, thermal),
  `docs/design/` except the README picture of the made-up example, the phase reports and plans, the change log and the
  script itself. This file and the website facts ship.
- It refuses to write anything if what remains holds a Windows user folder or the user name, an email address, a
  scratch path, a removed sources file, a private test plan or its source, or a Markdown link to a file left out.
- The target (default: the sibling folder `home-planner-v3-public`) is wiped except `.git` and `node_modules`, so every
  export is the same. `--test` builds there and runs the unit, worked and browser tests that ship. `--commit` makes the
  local commit there with the neutral author; until a remote is added the repository keeps that one commit, each new
  export replacing it. It adds no remote and pushes nothing.

## Licence

The repository already has the MIT licence (`LICENSE`). The proposal is to keep MIT: short, permissive,
and compatible with the embedded parts (three.js, MIT; the Cairo and DM Mono fonts, SIL OFL 1.1; PVGIS data with its
attribution). The alternatives are Apache-2.0 (adds an explicit patent grant) or GPL-3.0 (copies and changes must stay
open). This is the owner's choice.

## Not verified at release

Say these plainly on the public page and in the post:

- **Phones and tablets**: only emulated in desktop Chrome (390 × 844, touch). Not tried on a real phone or tablet, nor
  installed on a phone's home screen.
- **Firefox and Safari** (including Safari on iPhone and iPad): not tried. The tests run in Chrome; Edge was tried in
  an earlier phase.
- **macOS and Linux**: not tried; the tests ran on Windows.
- **DXF in AutoCAD** or another CAD program: not opened. The files passed the ezdxf library's audit (Phase 5b).
- **Excel**: the XLSX and CSV files were not opened in Excel. They are checked by reading them back in the tests.
- **Printing on paper**, and the browser's print dialog: not tried. The report and the electrical set were printed to
  PDF in headless Chrome.
- **Reading a plan from a photo with an assistant other than Claude**: not tried. With Claude it was tried on a few
  drawings, and every reading needs checking by the user.
- **GitHub Pages itself**: not tried on GitHub's servers (only a local server under a sub-path).
- **Screen readers**: not tried.
- **Engineering values** marked "verify" or "estimate": not checked by a licensed engineer. The list is
  [`to-verify.md`](to-verify.md).
