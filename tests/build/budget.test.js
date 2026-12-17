// Phase 6: load budget, in the spirit of a Lighthouse check: "usable in about 2 s on a mid laptop".
// Usable = the app's store exists and the first tab is drawn with its buttons (the time a user can start clicking).
// A mid laptop is stood in for by Chrome's CPU throttling at 4× slower than this machine (Lighthouse's desktop preset
// uses 1×, its mobile preset 4×); this is an approximation, not a measurement on a real mid laptop.
// Budget 2000 ms for: the single file (file://, engineer mode, the plan editor); the web app's first visit from a cold
// cache (simple mode, the first-visit default), which also downloads the page, here over a 10 Mbit/s link with 40 ms
// latency and gzip as GitHub Pages sends it; and its repeat visit from the offline cache. Bytes: page under 640 KB gzip
// (600 until calculation 0.12.0; raised with the reviewer's approval for the Model and drawings round: the single file
// keeps the 3D, the walk inside and the electrical drawing set in one file that works with no network, while the web app
// is to load the 3D and the drawing set on first use; the 2 s limit above is unchanged and still enforced).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { ROOT } from '../helpers.js';
import { CHROME } from './browser.js';

const ONE = path.join(ROOT, 'dist', 'home-planner.html'), SITE = path.join(ROOT, 'dist', 'site');
const RUNS = 3, CPU = 4;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** A gzip static server for the site (as GitHub Pages sends it). */
async function gzipServer(dir) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    let p = new URL(req.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; const f = path.join(dir, p);
    if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    const body = fs.readFileSync(f); const gz = /\.(html|js|webmanifest|svg)$/.test(f);
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', ...(gz ? { 'content-encoding': 'gzip' } : {}) });
    res.end(gz ? zlib.gzipSync(body, { level: 9 }) : body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) };
}

/** Time from navigation start to usable, in ms, in a page with CPU (and optionally network) throttling. */
async function usable(page, url, net) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  if (net) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 }); }
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__hp && window.__hp.store && document.querySelector('.view:not([hidden]) button'), null, { polling: 'raf', timeout: 30000 });
  const ms = await page.evaluate(() => performance.now());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.detach();
  return ms;
}

test(`load budget at ${CPU}× CPU slowdown: single file, web app first visit and repeat visit each usable in under 2 s`, { timeout: 300000 }, async () => {
  const gz = zlib.gzipSync(fs.readFileSync(path.join(SITE, 'index.html')), { level: 9 }).length;
  assert.ok(gz < 640 * 1024, `page ${(gz / 1024).toFixed(0)} KB gzip`);
  const browser = await chromium.launch({ executablePath: CHROME, headless: true }); const site = await gzipServer(SITE);
  const out = { single: [], first: [], repeat: [] };
  try {
    for (let i = 0; i < RUNS; i++) {
      for (const mode of ['engineer', 'simple']) {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
        await ctx.addInitScript((m) => { try { localStorage.setItem('hp.mode', m); } catch { /* none */ } }, mode);
        const page = await ctx.newPage();
        if (mode === 'engineer') out.single.push(await usable(page, pathToFileURL(ONE).href));
        else {
          out.first.push(await usable(page, site.url, true));
          await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
          out.repeat.push(await usable(page, site.url, true));
        }
        await ctx.close();
      }
    }
  } finally { await browser.close(); await site.close(); }
  const m = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(median(v))]));
  console.log(`# budget (median of ${RUNS}, ${CPU}× CPU): single file ${m.single} ms; web app first visit ${m.first} ms, repeat ${m.repeat} ms; page ${(gz / 1024).toFixed(0)} KB gzip; all: ${JSON.stringify(out)}`);
  assert.ok(m.single < 2000, `single file ${m.single} ms`); assert.ok(m.repeat < 2000, `repeat visit ${m.repeat} ms`); assert.ok(m.first < 2000, `first visit ${m.first} ms`);
});
