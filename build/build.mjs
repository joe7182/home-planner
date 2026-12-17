// Build: two outputs of the same page.
//  1. dist/home-planner.html: one self-contained file that works from file:// with no network.
//  2. dist/site/ (Phase 6): the web app for a static host. The same page plus a web app manifest, icons and a service
//     worker (sw.js) that keeps the app working offline after the first visit. Its cache is named after a hash of the
//     page, so a new build is a new cache, never a mix; a new version waits until the user reloads (update prompt).
// The Content-Security-Policy forbids every network fetch from the page, so a stray request fails instead of leaking.
// The site's policy adds only 'self' for the manifest, the icons and the service worker file.
// Options: --out <file> (only the single file, at another path); --site <dir> (only the site, in another folder);
// --generator (the automatic plan drawing on: src/app/features.js; off by default, off in every release build).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const OUT = arg('--site') ? null : path.resolve(arg('--out') || path.join(ROOT, 'dist', 'home-planner.html'));
const SITE = arg('--out') ? null : path.resolve(arg('--site') || path.join(ROOT, 'dist', 'site'));
const GENERATOR = process.argv.includes('--generator');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

// Whitespace only (Phase 13, to stay under the 600 KB gzip budget): names are kept, so behaviour and error names are
// unchanged; about 26 KB gzip less than the plain bundle.
// Syntax too (names still kept): it folds the __HP_GENERATOR__ switch, so with the plan drawing off (the release)
// its code is left out of the page, not only hidden (src/app/features.js).
const r = await build({ entryPoints: [path.join(ROOT, 'src/ui/app.js')], bundle: true, format: 'iife', write: false, target: 'es2020', charset: 'utf8', legalComments: 'none', minifyWhitespace: true, minifySyntax: true, define: { __HP_GENERATOR__: GENERATOR ? 'true' : 'false' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
// the 3D view (src/ui/view3d/view.js): its own bundle, window.HP3D, run on first use like three.js (three-loader.js).
// It imports nothing; the app hands it the core functions, so no code is in the page twice.
const r3 = await build({ entryPoints: [path.join(ROOT, 'src/ui/view3d/view.js')], bundle: true, format: 'iife', globalName: 'HP3D', write: false, target: 'es2020', charset: 'utf8', legalComments: 'none', minifyWhitespace: true, minifySyntax: true });
if (r3.outputFiles[0].text.includes('src/core')) throw new Error('view.js must not import the core (the app hands it the functions)');
const view3d = r3.outputFiles[0].text;
if (/<\/script|<!--|<script/i.test(view3d)) throw new Error('view3d bundle contains a script tag sequence: cannot embed as text');
// the electrical drawing set (src/ui/print/elec-set.js): its own bundle, window.HPSET, run on first use like the 3D view;
// it imports nothing either (the app hands it the core functions, src/ui/print/elec-set-kit.js)
const r4 = await build({ entryPoints: [path.join(ROOT, 'src/ui/print/elec-set.js')], bundle: true, format: 'iife', globalName: 'HPSET', write: false, target: 'es2020', charset: 'utf8', legalComments: 'none', minifyWhitespace: true, minifySyntax: true, metafile: true });
if (Object.keys(r4.metafile.inputs).length !== 1) throw new Error('elec-set.js must not import anything (the app hands it the functions): ' + Object.keys(r4.metafile.inputs).join(', '));
const elecset = r4.outputFiles[0].text;
if (/<\/script|<!--|<script/i.test(elecset)) throw new Error('elecset bundle contains a script tag sequence: cannot embed as text');
const cssFiles = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name.endsWith('.css')) cssFiles.push(p); } };
walk(path.join(ROOT, 'src/ui')); cssFiles.sort((a, b) => (a.endsWith('app.css') ? -1 : b.endsWith('app.css') ? 1 : a.localeCompare(b)));
// fonts (Phase 4b): subsets from scripts/fonts.py, embedded as data (the CSP allows font data, nothing else).
// SIL OFL 1.1, notice in src/ui/theme/fonts/OFL.txt and below in the page head.
const font = (f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'src/ui/theme/fonts', f)).toString('base64') + ") format('woff2')";
const NUM_RANGE = 'U+0030-0039'; // digits only: periods and dashes inside Arabic sentences stay in the text face
const fontCss = `@font-face { font-family: 'HP Cairo'; src: ${font('cairo.woff2')}; font-weight: 400 700; font-style: normal; font-display: swap; }
@font-face { font-family: 'HP Mono'; src: ${font('dmmono-400.woff2')}; font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: 'HP Mono'; src: ${font('dmmono-500.woff2')}; font-weight: 500 800; font-style: normal; font-display: swap; }
@font-face { font-family: 'HP Mono Num'; src: ${font('dmmono-400.woff2')}; font-weight: 400; font-style: normal; font-display: swap; unicode-range: ${NUM_RANGE}; }
@font-face { font-family: 'HP Mono Num'; src: ${font('dmmono-500.woff2')}; font-weight: 500 800; font-style: normal; font-display: swap; unicode-range: ${NUM_RANGE}; }
`;
const css = (fontCss + cssFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n')).replace(/<\/style/gi, '<\\/style');
// app icon in the D2 identity colours (the plan mark of the top bar): build/icons/, PNGs made by scripts/icons.mjs
const ICONS = path.join(ROOT, 'build', 'icons');
const favicon = 'data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(ICONS, 'icon.svg'), 'utf8').trim());
// D2 light colours for the browser chrome, read from the token file (one source)
const tokens = fs.readFileSync(path.join(ROOT, 'src/ui/theme/tokens.css'), 'utf8');
const d2 = (name) => { const m = tokens.match(new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})')); if (!m) throw new Error('token ' + name); return m[1]; };
// three.js (vendored r128) goes in as inert text and is run only when the 3D view is first opened (ui/view3d/three-loader.js)
const three = fs.readFileSync(path.join(ROOT, 'vendor/three/three.min.js'), 'utf8');
if (/<\/script|<!--|<script/i.test(three)) throw new Error('three.min.js contains a script tag sequence: cannot embed as text');
const page = (site) => `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${site ? "'self' " : ''}'unsafe-inline'; style-src 'unsafe-inline'; img-src ${site ? "'self' " : ''}data: blob:; font-src data:${site ? "; manifest-src 'self'; worker-src 'self'" : ''}">
<meta name="theme-color" content="${d2('surface')}">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${favicon}">${site ? `
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="hp-site" content="sw.js">` : ''}
<!-- Fonts: Cairo, Copyright 2009 The Cairo Project Authors (https://github.com/Gue3bara/Cairo); DM Mono, Copyright 2020
     The DM Mono Project Authors (https://www.github.com/googlefonts/dm-mono). Both under the SIL Open Font License 1.1
     (https://openfontlicense.org); subsets, see src/ui/theme/fonts/OFL.txt in the source. -->
<meta name="generator" content="home-planner-v3 ${pkg.version}">
<title>مخطط بيتك v3</title>
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
${site ? '' : `<script type="text/plain" id="hp-three-src">
${three}</script>
<script type="text/plain" id="hp-3d-src">
${view3d}</script>
<script type="text/plain" id="hp-set-src">
${elecset}</script>
`}<script>${js}</script>
</body>
</html>
`;
const rel = (p) => path.relative(ROOT, p) || p;
if (OUT) {
  const html = page(false); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, html);
  console.log(`${rel(OUT)} ${(html.length / 1024).toFixed(0)} KB${GENERATOR ? ' (generator on)' : ''}`);
}
if (SITE) {
  const html = page(true);
  // the build number names the offline cache: it covers the page and the files fetched on first use, so a change to
  // the drawing set or the 3D view alone still makes a returning visitor's browser fetch the new files
  const build = crypto.createHash('sha256').update(html).update(three).update(view3d).update(elecset).digest('hex').slice(0, 12);
  const { APP_VERSION, CALC_VERSION } = await import(pathToFileURL(path.join(ROOT, 'src/core/version.js')).href);
  fs.rmSync(SITE, { recursive: true, force: true }); fs.mkdirSync(path.join(SITE, 'icons'), { recursive: true });
  fs.writeFileSync(path.join(SITE, 'index.html'), html);
  // the web app: three.js and the 3D view are their own files, fetched on first use (and kept by the offline cache)
  fs.writeFileSync(path.join(SITE, 'three.min.js'), three); fs.writeFileSync(path.join(SITE, 'view3d.js'), view3d); fs.writeFileSync(path.join(SITE, 'elecset.js'), elecset);
  const icons = ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
  for (const f of icons) fs.copyFileSync(path.join(ICONS, f), path.join(SITE, 'icons', f));
  const manifest = {
    id: './', name: 'مخطط بيتك v3 · Home planner', short_name: 'مخطط بيتك', lang: 'ar', dir: 'rtl',
    description: 'مخطط بيت مع التبريد والشمس والكهرباء والكميات، يعمل دون إنترنت. Home planner: cooling, sun, electrical and quantities, offline.',
    start_url: './', scope: './', display: 'standalone', background_color: d2('bg'), theme_color: d2('surface'),
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
  fs.writeFileSync(path.join(SITE, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
  const files = ['./', 'index.html', 'manifest.webmanifest', 'three.min.js', 'view3d.js', 'elecset.js', ...icons.map((f) => 'icons/' + f)];
  const sw = fs.readFileSync(path.join(ROOT, 'build', 'sw.js'), 'utf8')
    .replace('/*VERSION*/', JSON.stringify({ app: APP_VERSION, calc: CALC_VERSION, build }))
    .replace('/*FILES*/', JSON.stringify(files));
  if (sw.includes('/*VERSION*/') || sw.includes('/*FILES*/')) throw new Error('sw.js placeholders');
  fs.writeFileSync(path.join(SITE, 'sw.js'), sw);
  fs.writeFileSync(path.join(SITE, '.nojekyll'), ''); // GitHub Pages: serve the files as they are
  const total = fs.readdirSync(SITE, { recursive: true }).map((f) => path.join(SITE, f)).filter((f) => fs.statSync(f).isFile()).reduce((a, f) => a + fs.statSync(f).size, 0);
  console.log(`${rel(SITE)}/ build ${build}, ${(total / 1024).toFixed(0)} KB in all (index.html ${(html.length / 1024).toFixed(0)} KB)`);
}
