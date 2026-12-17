// Shared helpers for end-to-end tests of the built page in the installed Chrome.
// Two outputs, one suite:
//   default      the single file dist/home-planner.html, opened from file:// (no server);
//   HP_SITE=1    the web app dist/site/ (or HP_SITE=<folder>), served by a small static server on 127.0.0.1 started
//                here, with its service worker. Requests to that server are the app's own files and are allowed; any
//                other request is still recorded and aborted.
// HP_DIST=<file> tests another single-file build (e.g. a temp build).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import http from 'node:http';
import { chromium } from 'playwright-core';
import { ROOT } from '../helpers.js';

// HP_BROWSER: another Chromium-family browser to run the suite in (e.g. Edge); default the installed Chrome.
export const CHROME = process.env.HP_BROWSER || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const SITE = process.env.HP_SITE ? path.resolve(process.env.HP_SITE === '1' ? path.join(ROOT, 'dist', 'site') : process.env.HP_SITE) : null;
export const DIST = SITE ? path.join(SITE, 'index.html') : process.env.HP_DIST ? path.resolve(process.env.HP_DIST) : path.join(ROOT, 'dist', 'home-planner.html');
// HP_GENERATOR=1: the build has the automatic plan drawing on (build.mjs --generator; npm run test:generator)
export const GEN = process.env.HP_GENERATOR === '1';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
/** A static file server for a site folder on 127.0.0.1 (a random free port), at the root or under `base` (as GitHub
 *  Pages serves a project site at /<repository>/). Returns {url, close, hits}. */
export async function serveSite(dir, base = '/') {
  const hits = [];
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); hits.push(p);
    if (!p.startsWith(base)) { res.writeHead(404); res.end('not found'); return; } p = '/' + p.slice(base.length); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(dir, p); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); server.unref();
  return { url: `http://127.0.0.1:${server.address().port}${base}`, hits, close: () => new Promise((r) => server.close(r)) };
}
let shared = null; // one server per test process for HP_SITE
export const appUrl = async () => (SITE ? (shared ||= await serveSite(SITE)).url : pathToFileURL(DIST).href);

/** Open the built page. Returns {browser, context, page, requests, errors, close}. Every non-file request is recorded and
 *  aborted; console errors and page errors are recorded. acceptDownloads is on for save-to-file tests. */
/** storage: browser-kept choices set before the page loads (e.g. { 'hp.skin': 'd1', 'hp.lang': 'en' }), only where not set.
 *  Default: engineer mode (most tests work on every tab); pass {} for a true first visit (simple mode). */
export async function openApp({ viewport = { width: 1366, height: 768 }, userDataDir = null, context: extra = {}, storage = { 'hp.mode': 'engineer' } } = {}) {
  if (!fs.existsSync(DIST)) throw new Error('build first: ' + DIST);
  let browser = null, context;
  if (userDataDir) context = await chromium.launchPersistentContext(userDataDir, { executablePath: CHROME, headless: true, acceptDownloads: true, viewport, ...extra });
  else { browser = await chromium.launch({ executablePath: CHROME, headless: true }); context = await browser.newContext({ acceptDownloads: true, viewport, ...extra }); }
  const page = context.pages()[0] || await context.newPage(); const requests = [], errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  const url = await appUrl(); const own = SITE ? new URL(url).origin : null;
  await context.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:') || (own && u.startsWith(own + '/'))) return r.continue(); requests.push(u); return r.abort(); });
  if (storage) await context.addInitScript((kv) => { try { for (const [k, v] of Object.entries(kv)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); } catch { /* no storage */ } }, storage);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__hp && window.__hp.store);
  return { browser, context, page, requests, errors, close: async () => { if (browser) await browser.close(); else await context.close(); } };
}
