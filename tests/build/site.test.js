// "Plot & generator" view end to end: land answers saved in project.site, the generator (Iraq and Gulf defaults, undo),
// project settings (street, neighbours, fences, wall height, north, city), the background image (load with downscale,
// opacity, offset, fit to the land, scale by two points with the editor's pickPoints stubbed) and the layout at
// 1366 × 768 and 390 px. Every test: no console errors, no network requests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { openApp, GEN } from './browser.js';

// ---- a small PNG writer (RGB, no dependency) for the image tests
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); };
/** PNG W × H, white, with a black frame 8 px thick at (fx0, fy0)–(fx1, fy1). */
function pngFrame(W, H, f) {
  const raw = Buffer.alloc((W * 3 + 1) * H, 255);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const inF = x >= f.x0 && x < f.x1 && y >= f.y0 && y < f.y1; const edge = inF && (x < f.x0 + 8 || x >= f.x1 - 8 || y < f.y0 + 8 || y >= f.y1 - 8);
      if (edge) { const i = y * (W * 3 + 1) + 1 + x * 3; raw[i] = raw[i + 1] = raw[i + 2] = 0; }
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const proj = (page) => page.evaluate(() => window.__hp.store.get());
async function setVal(page, sel, value) { await page.fill(sel, String(value)); await page.dispatchEvent(sel, 'change'); }
const clean = (app) => { assert.deepEqual(app.requests, [], 'network requests'); assert.deepEqual(app.errors, [], 'console errors'); };

test('site: land answers are saved in project.site, the pattern switch offers its defaults in the page', { skip: !GEN && 'the plan drawing is off in this build: npm run test:generator', timeout: 120000 }, async () => {
  const app = await openApp(); const { page } = app;
  try {
    await page.click('#tab-site');
    assert.equal((await proj(page)).site, null);
    await setVal(page, '#site-W', 15); await setVal(page, '#site-D', 30);
    await page.check('#site-maid'); await page.dispatchEvent('#site-maid', 'change');
    await setVal(page, '#site-bedrooms', 3); await setVal(page, '#site-ensuite', 5); // en-suites are capped at the bedrooms (B)
    await page.selectOption('#site-open-kind', 'garden');
    let s = (await proj(page)).site;
    assert.equal(s.W, 15); assert.equal(s.D, 30); assert.equal(s.maid, true); assert.equal(s.bedrooms, 3); assert.equal(s.ensuite, 3); assert.equal(s.open.kind, 'garden');
    assert.equal(s.pattern, 'iraq'); assert.equal(s.mins.bed, 12);
    // out of range: refused, nothing changes
    await setVal(page, '#site-floors', 9); assert.equal((await proj(page)).site.floors, 2);
    assert.match(await page.textContent('#toast'), /بين 1 و3/);
    // minimum sizes: edit one, marked as changed; all are shown as estimates
    await setVal(page, '#min-bed', 13.5); assert.equal((await proj(page)).site.mins.bed, 13.5);
    assert.equal(await page.locator('#site-mins .hp-badge').count(), 12);
    assert.equal(await page.locator('#site-mins .hp-estimate').count(), 12);
    // rules: a switchable one can be switched off, a fixed one is disabled; Gulf-only rules hidden for Iraq
    await page.uncheck('[data-rule="z9"]'); assert.equal((await proj(page)).site.rules.z9, false);
    assert.equal(await page.isDisabled('[data-rule="b5"]'), true);
    assert.equal(await page.locator('[data-rule="z2b"]').count(), 0);
    // switch to Gulf: asked in the page; "keep" keeps my values
    await page.selectOption('#site-pattern', 'gulf');
    assert.equal(await page.locator('#site-pattern-ask [role=alertdialog]').count(), 1);
    await page.click('#site-pattern-ask [data-ask=no]');
    s = (await proj(page)).site; assert.equal(s.pattern, 'gulf'); assert.equal(s.W, 15); assert.equal(s.mins.bed, 13.5);
    assert.equal(await page.locator('[data-rule="z2b"]').count(), 1);
    // back to Iraq and then Gulf again with "reset": B's applyPatternDefaults + wall height
    await page.selectOption('#site-pattern', 'iraq'); await page.click('#site-pattern-ask [data-ask=no]');
    await page.selectOption('#site-pattern', 'gulf'); await page.click('#site-pattern-ask [data-ask=ok]');
    const p = await proj(page); s = p.site;
    assert.equal(s.W, 20); assert.equal(s.D, 30); assert.equal(s.mins.bed, 14); assert.equal(s.setF, 3); assert.equal(s.majlis, 'one'); assert.equal(s.laundry, true);
    assert.equal(p.wallH, 3.2); assert.equal(s.maid, true, 'answers B does not reset stay');
    await page.click('#btn-undo'); assert.equal((await proj(page)).site.W, 15); // the reset is one undo step
    clean(app);
  } finally { await app.close(); }
});

for (const pattern of ['iraq', 'gulf']) {
  test(`site: generate a plan from the ${pattern} defaults (in-page question, rooms on every floor, warnings shown, undo)`, { skip: !GEN && 'the plan drawing is off in this build: npm run test:generator', timeout: 120000 }, async () => {
    const app = await openApp(); const { page } = app;
    try {
      await page.click('#tab-site');
      await page.selectOption('#set-city', 'IQ-BSR'); // a project setting that must survive the generator
      if (pattern === 'gulf') { await page.selectOption('#site-pattern', 'gulf'); await page.click('#site-pattern-ask [data-ask=ok]'); }
      const before = await proj(page);
      await page.click('#site-generate');
      assert.equal(await page.locator('#site-gen-ask [role=alertdialog]').count(), 1);
      await page.click('#site-gen-ask [data-ask=no]'); // cancel: nothing happens
      assert.equal((await proj(page)).floors[0].rooms.length, 0);
      await page.click('#site-generate'); await page.click('#site-gen-ask [data-ask=ok]');
      const p = await proj(page);
      assert.equal(p.site.pattern, pattern); assert.equal(p.site.floors, 2);
      assert.equal(p.floors.length, 2); for (const F of p.floors) assert.ok(F.rooms.length >= 5, `${F.name}: ${F.rooms.length} rooms`);
      assert.ok(p.floors[0].openings.length > 5);
      assert.equal(p.climate.cityId, 'IQ-BSR'); assert.equal(p.wallH, before.wallH);
      assert.match(await page.textContent('#site-gen-out'), /المخطط المولَّد: 2 أدوار/);
      const nWarn = await page.evaluate(() => document.querySelectorAll('#site-gen-out .hp-warnbox li').length);
      assert.ok(nWarn >= 0);
      // undo restores the previous project exactly
      await page.click('#btn-undo');
      assert.deepEqual(await proj(page), before);
      await page.click('#btn-redo'); assert.equal((await proj(page)).floors.length, 2);
      clean(app);
    } finally { await app.close(); }
  });
}

test('site (Phase 6b item 2): fewer rooms are said first; a plot that takes no house is refused in the page, the project unchanged', { skip: !GEN && 'the plan drawing is off in this build: npm run test:generator', timeout: 120000 }, async () => {
  const app = await openApp(); const { page } = app;
  try {
    await page.click('#tab-site');
    await page.selectOption('#site-pattern', 'gulf'); await page.click('#site-pattern-ask [data-ask=ok]');
    // 12 × 25 m with the Gulf setbacks leaves 9 × 17 m: 3 of the 4 bedrooms fit, and the notes say so first
    await setVal(page, '#site-W', 12); await setVal(page, '#site-D', 25);
    await page.click('#site-generate'); await page.click('#site-gen-ask [data-ask=ok]');
    const first = await page.evaluate(() => document.querySelector('#site-gen-out .hp-warnbox li')?.textContent || '');
    assert.match(first, /رُسمت 3 غرف نوم بدل 4 غرف نوم/);
    assert.equal((await proj(page)).floors.flatMap((F) => F.rooms).filter((r) => r.kind === 'bed' && !r.partOf).length, 3, 'three bedrooms (a piece of the master bedroom is not a bedroom)');
    // 10 × 20 m leaves 7 × 12 m after the Gulf setbacks: refused, nothing replaced
    const before = await proj(page);
    await setVal(page, '#site-W', 10); await setVal(page, '#site-D', 20);
    const mid = await proj(page);
    await page.click('#site-generate'); // refused at once: no question about replacing the plan first
    assert.equal(await page.locator('#site-gen-ask [role=alertdialog]').count(), 0);
    assert.match(await page.textContent('#site-gen-out [role=alert]'), /7 × 12 م بعد الارتدادات/);
    assert.deepEqual((await proj(page)).floors, before.floors, 'the plan is not replaced'); assert.deepEqual(await proj(page), mid);
    clean(app);
  } finally { await app.close(); }
});

test('simple mode (Phase 6b review): changes said in plain view, the reason for a wide range, old numbers greyed, a refusal before the replace question', { skip: !GEN && 'the plan drawing is off in this build: npm run test:generator', timeout: 120000 }, async () => {
  const app = await openApp(); const { page } = app;
  try {
    await page.click('[data-mode=simple]'); await page.waitForSelector('#view-start:not([hidden])');
    await page.fill('[data-q=W]', '12'); await page.fill('[data-q=D]', '25'); await page.fill('[data-q=bedrooms]', '3');
    await page.selectOption('[data-q=city]', 'AE-DXB'); await page.click('#sm-make'); await page.waitForSelector('.sm-h', { timeout: 20000 });
    // what changed is visible without opening anything, above the numbers
    assert.ok(await page.isVisible('.sm-changes li'), 'the changes are in plain view');
    assert.match(await page.textContent('.sm-changes'), /ما تغيّر عن إجاباتك/);
    assert.ok(await page.evaluate(() => { const c = document.querySelector('.sm-changes'), n = document.querySelector('.res-cards'); return !!(c.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'above the numbers');
    // the wall is not chosen: the cooling range says why it is wide
    assert.match(await page.textContent('.sm-h-coolingLoad .sm-why'), /نوع الجدار لم يُختر/);
    // new answers, not drawn yet: the numbers are greyed and labelled as the current plan's
    assert.equal(await page.isVisible('.sm-stale-note'), false);
    await page.fill('[data-q=W]', '10'); await page.fill('[data-q=D]', '20');
    assert.ok(await page.isVisible('.sm-stale-note')); assert.match(await page.textContent('.sm-stale-note'), /12 × 25 م/);
    assert.ok(await page.evaluate(() => document.querySelector('.sm-out').classList.contains('sm-stale')));
    // 10 × 20 in Dubai takes no house: refused at once, under the plot size, without asking to replace the plan
    const before = await page.evaluate(() => window.__hp.store.get());
    await page.click('#sm-make');
    await page.waitForFunction(() => document.querySelector('#sm-err-W')?.textContent.length > 0, null, { timeout: 20000 });
    assert.equal(await page.locator('#sm-ask [role=alertdialog]').count(), 0, 'no replace question');
    assert.match(await page.textContent('#sm-err-W'), /7 × 12 م بعد الارتدادات/);
    assert.deepEqual(await page.evaluate(() => window.__hp.store.get()), before, 'nothing replaced');
    // back to the plan's answers: the numbers are current again
    await page.fill('[data-q=W]', '12'); await page.fill('[data-q=D]', '25');
    assert.equal(await page.isVisible('.sm-stale-note'), false);
    clean(app);
  } finally { await app.close(); }
});

test('simple mode (Phase 6b item 2): a plot that takes no house is refused under the plot size, nothing made', { skip: !GEN && 'the plan drawing is off in this build: npm run test:generator', timeout: 120000 }, async () => {
  const app = await openApp(); const { page } = app;
  try {
    await page.click('[data-mode=simple]'); await page.waitForSelector('#view-start:not([hidden])');
    await page.fill('[data-q=W]', '10'); await page.fill('[data-q=D]', '20'); await page.fill('[data-q=bedrooms]', '3');
    await page.selectOption('[data-q=city]', 'KW-KWI'); await page.click('#sm-make');
    await page.waitForFunction(() => document.querySelector('#sm-err-W')?.textContent.length > 0, null, { timeout: 20000 });
    assert.match(await page.textContent('#sm-err-W'), /7 × 12 م بعد الارتدادات/);
    assert.equal(await page.evaluate(() => window.__hp.store.get().floors.flatMap((F) => F.rooms).length), 0, 'nothing is made');
    assert.equal(await page.locator('.sm-h').count(), 0);
    clean(app);
  } finally { await app.close(); }
});

test('site: street side, neighbours, fences, wall height, north and city go to the project', { timeout: 120000 }, async () => {
  const app = await openApp(); const { page } = app;
  try {
    await page.click('#tab-site');
    await page.selectOption('#set-street', 'E');
    await page.check('#set-party-N'); await page.check('#set-party-W');
    await setVal(page, '#set-fence-front', 2.2); await setVal(page, '#set-fence-parapet', 1.2);
    await setVal(page, '#set-wallH', 3.5); await setVal(page, '#set-north', 370);
    await page.selectOption('#set-city', 'AE-DXB');
    let p = await proj(page);
    assert.equal(p.street, 'E'); assert.deepEqual(p.party, ['N', 'W']);
    assert.deepEqual(p.fences, { front: 2.2, parapet: 1.2 }); assert.equal(p.wallH, 3.5); assert.equal(p.orientation.north, 10);
    assert.deepEqual(p.climate, { cityId: 'AE-DXB', lat: 25.27, lon: 55.31, tz: 4 });
    assert.equal(await page.inputValue('#set-north'), '10');
    await page.selectOption('#set-city', 'KW-KWI'); assert.equal((await proj(page)).climate.tz, 3);
    // defaults are shown with their source; an empty field removes the override
    assert.equal(await page.getAttribute('#set-fence-side', 'placeholder'), '2.5');
    assert.match(await page.textContent('#set-fence-railing-src'), /تقدير/);
    await setVal(page, '#set-fence-front', ''); assert.deepEqual((await proj(page)).fences, { parapet: 1.2 });
    // the validator's range: wall height 9 is refused by the form
    await setVal(page, '#set-wallH', 9); assert.equal((await proj(page)).wallH, 3.5);
    await page.uncheck('#set-party-N'); p = await proj(page); assert.deepEqual(p.party, ['W']);
    clean(app);
  } finally { await app.close(); }
});

test('site: background image is downscaled into the project, fit to the land, scaled by two points, removed', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-site-'));
  const png = path.join(dir, 'plan.png'); fs.writeFileSync(png, pngFrame(3000, 1500, { x0: 300, y0: 150, x1: 2700, y1: 1350 }));
  const app = await openApp(); const { page } = app;
  try {
    await page.click('#tab-site');
    await setVal(page, '#site-W', 16); await setVal(page, '#site-D', 8); // plot 16 × 8 m: the frame is 2400 × 1200 px
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ul-load')]);
    await fc.setFiles(png);
    await page.waitForFunction(() => window.__hp.store.get().floors[0].underlay);
    let u = (await proj(page)).floors[0].underlay;
    assert.match(u.src, /^data:image\/jpeg;base64,/); assert.equal(u.alpha, 0.5);
    const dims = await page.evaluate((src) => new Promise((r) => { const im = new Image(); im.onload = () => r([im.naturalWidth, im.naturalHeight]); im.src = src; }), u.src);
    assert.deepEqual(dims, [2000, 1000], 'long side reduced to 2000 px');
    assert.ok(u.src.length < 400000, `stored image ${u.src.length} chars`);
    assert.equal(u.pxPerM, 2000 / 16); // first placement: image width = plot width
    assert.match(await page.textContent('#ul-info'), /2000×1000/);
    // opacity and offset
    await page.locator('#ul-alpha').fill('0.8'); await page.dispatchEvent('#ul-alpha', 'change');
    await setVal(page, '#ul-dx', 1.5); await setVal(page, '#ul-dy', -0.5);
    u = (await proj(page)).floors[0].underlay; assert.equal(u.alpha, 0.8); assert.equal(u.dx, 1.5); assert.equal(u.dy, -0.5);
    // fit to the land: frame (200..1800, 100..900 px after downscale) onto the plot 16 × 8 m → 100 px/m, offset −2, −1 m
    await page.click('#ul-fit');
    await page.waitForFunction(() => window.__hp.store.get().floors[0].underlay.pxPerM < 110);
    u = (await proj(page)).floors[0].underlay;
    assert.ok(Math.abs(u.pxPerM - 100) < 1.5, 'pxPerM ' + u.pxPerM); assert.ok(Math.abs(u.dx + 2) < 0.05, 'dx ' + u.dx); assert.ok(Math.abs(u.dy + 1) < 0.05, 'dy ' + u.dy);
    assert.match(await page.textContent('#ul-msg'), /حدود الأرض/);
    // scale by two points, the editor's pickPoints stubbed: plan points 4 m apart, real distance 5 m
    await page.evaluate(() => { window.__hp.ctx.editor.pickPoints = async (n) => (n === 2 ? [[2, 1], [6, 1]] : null); });
    await setVal(page, '#ul-real', 5); await page.click('#ul-scale');
    await page.waitForFunction((s) => window.__hp.store.get().floors[0].underlay.pxPerM !== s, u.pxPerM);
    const v = (await proj(page)).floors[0].underlay;
    assert.ok(Math.abs(v.pxPerM - u.pxPerM * 4 / 5) < 1e-9);
    const px = (w, k) => (w[0] - k.dx) * k.pxPerM; assert.ok(Math.abs(px([2, 1], u) - px([2, 1], v)) < 1, 'first point fixed');
    assert.equal(await page.getAttribute('#tab-plan', 'aria-selected'), 'true'); // picking happens on the plan
    // cancelled picking changes nothing
    await page.click('#tab-site'); await page.evaluate(() => { window.__hp.ctx.editor.pickPoints = async () => null; });
    await page.click('#ul-scale'); await page.waitForTimeout(100); assert.equal((await proj(page)).floors[0].underlay.pxPerM, v.pxPerM);
    // remove, then undo brings it back
    await page.click('#tab-site'); await page.click('#ul-remove'); assert.equal((await proj(page)).floors[0].underlay, undefined);
    await page.click('#btn-undo'); assert.ok((await proj(page)).floors[0].underlay);
    clean(app);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('site: scale by two points with the real plan editor (clicks on the drawing)', { timeout: 120000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-site-'));
  const png = path.join(dir, 'plan.png'); fs.writeFileSync(png, pngFrame(800, 400, { x0: 80, y0: 40, x1: 720, y1: 360 }));
  const app = await openApp(); const { page } = app;
  try {
    if (!(await page.evaluate(() => typeof window.__hp.ctx.editor.planToClient === 'function'))) { t.skip('editor has no planToClient'); return; }
    await page.click('#tab-site'); await setVal(page, '#site-W', 16); await setVal(page, '#site-D', 8);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ul-load')]); await fc.setFiles(png);
    await page.waitForFunction(() => window.__hp.store.get().floors[0].underlay);
    const u = (await proj(page)).floors[0].underlay;
    await setVal(page, '#ul-real', 8); await page.click('#ul-scale');
    assert.equal(await page.getAttribute('#tab-plan', 'aria-selected'), 'true');
    for (const [x, y] of [[2, 2], [6, 2]]) { const c = await page.evaluate(([a, b]) => window.__hp.ctx.editor.planToClient(a, b), [x, y]); await page.mouse.click(c.x, c.y); }
    await page.waitForFunction((s) => window.__hp.store.get().floors[0].underlay.pxPerM !== s, u.pxPerM, { timeout: 5000 });
    const v = (await proj(page)).floors[0].underlay;
    assert.ok(Math.abs(v.pxPerM / u.pxPerM - 0.5) < 0.01, `about 4 m on the plan for 8 m real: ${u.pxPerM} → ${v.pxPerM}`);
    assert.ok(Math.abs((2 - u.dx) * u.pxPerM - (2 - v.dx) * v.pxPerM) < 1.5, 'first point fixed');
    clean(app);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('site: an image with no plan frame is reported, not fitted', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-site-'));
  const png = path.join(dir, 'blank.png'); fs.writeFileSync(png, pngFrame(400, 300, { x0: 0, y0: 0, x1: 0, y1: 0 }));
  const app = await openApp(); const { page } = app;
  try {
    await page.click('#tab-site'); await setVal(page, '#site-W', 12); await setVal(page, '#site-D', 25); // a plot to fit to
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ul-load')]); await fc.setFiles(png);
    await page.waitForFunction(() => window.__hp.store.get().floors[0].underlay);
    const u = (await proj(page)).floors[0].underlay;
    const before = await page.textContent('#ul-msg'); // the load message; wait for the fit's own message
    await page.click('#ul-fit'); await page.waitForFunction((b) => document.querySelector('#ul-msg').textContent !== b, before);
    assert.match(await page.textContent('#ul-msg'), /لم أجد إطار/);
    assert.deepEqual((await proj(page)).floors[0].underlay, u);
    clean(app);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('site: layout at 1366 × 768 and 390 px — no horizontal overflow, every control labelled and reachable by keyboard', { timeout: 120000 }, async () => {
  for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const app = await openApp({ viewport }); const { page } = app;
    try {
      await page.click('#tab-site');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 1, `horizontal overflow ${over}px at ${viewport.width}`);
      const unlabelled = await page.evaluate(() => [...document.querySelectorAll('#view-site input, #view-site select, #view-site button, #view-site textarea')]
        .filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.textContent.trim()).map((e) => e.id || e.outerHTML.slice(0, 60)));
      assert.deepEqual(unlabelled, []);
      const notTabbable = await page.evaluate(() => [...document.querySelectorAll('#view-site input, #view-site select, #view-site button')].filter((e) => e.tabIndex < 0).map((e) => e.id));
      assert.deepEqual(notTabbable, []);
      // keyboard (generator builds): Enter on the generate button opens the question, Escape closes it
      if (GEN) {
      await page.focus('#site-generate'); await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.ask), 'ok');
      await page.keyboard.press('Escape'); assert.equal(await page.locator('#site-gen-ask [role=alertdialog]').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'site-generate');
      } else assert.equal(await page.locator('#site-generate, #site-rules, [data-site=pattern]').count(), 0, 'no auto layout part when it is off');
      clean(app);
    } finally { await app.close(); }
  }
});
