// App icons (Phase 6): renders build/icons/icon.svg and icon-maskable.svg to the PNG sizes the web app manifest and
// home screens use, with the installed Chrome. Run once after changing an SVG: node scripts/icons.mjs
// The PNGs are kept in build/icons/ so the build itself needs no browser.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from '../tests/helpers.js';
import { CHROME } from '../tests/build/browser.js';

const DIR = path.join(ROOT, 'build', 'icons');
const JOBS = [['icon.svg', 'icon-192.png', 192], ['icon.svg', 'icon-512.png', 512], ['icon-maskable.svg', 'icon-maskable-512.png', 512], ['icon-maskable.svg', 'apple-touch-icon.png', 180]];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  for (const [svg, png, size] of JOBS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const src = fs.readFileSync(path.join(DIR, svg), 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:transparent">${src}</body></html>`);
    await page.screenshot({ path: path.join(DIR, png), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await page.close(); console.log(png, size);
  }
} finally { await browser.close(); }
