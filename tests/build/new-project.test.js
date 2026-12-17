// «مشروع جديد» in the top bar: a project with rooms is replaced only after a question in the page (no window dialog).
// The undo history does not survive a reload and the autosave keeps only the current project, so a wrong click
// followed by a reload used to lose the plan (reviewer, release candidate).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openApp } from './browser.js';

const SAMPLE = fs.readFileSync(new URL('../../src/ui/examples/sample-10x20.json', import.meta.url), 'utf8');

test('new project: an empty project is replaced at once; one with rooms only after «نعم»; «إلغاء» keeps it', { timeout: 120000 }, async () => {
  const app = await openApp();
  try {
    const { page } = app; const rooms = () => page.evaluate(() => window.__hp.store.get().floors.reduce((s, F) => s + F.rooms.length, 0));
    let dialogs = 0; page.on('dialog', (d) => { dialogs++; d.dismiss(); });
    // nothing in it yet: no question
    await page.click('#btn-new'); assert.equal(await page.locator('#new-ask .hp-ask').count(), 0);
    await page.evaluate((txt) => window.__hp.ctx.openProjectText(txt, 'sample'), SAMPLE);
    const n = await rooms(); assert.ok(n > 10, String(n));
    // with rooms: the question, naming the room count and that a reload loses it; the project is untouched meanwhile
    await page.click('#btn-new');
    const ask = page.locator('#new-ask .hp-ask'); await ask.waitFor();
    const text = await ask.textContent(); assert.match(text, /إعادة تحميل/); assert.match(text, /\d+ غرفة/);
    assert.equal(await rooms(), n);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.ask), 'ok', 'focus on the answer');
    await page.click('#new-ask [data-ask=no]'); assert.equal(await ask.count(), 0); assert.equal(await rooms(), n, 'cancel keeps the project');
    await page.click('#btn-new'); await ask.waitFor(); await page.keyboard.press('Escape'); assert.equal(await rooms(), n, 'Escape keeps it too');
    await page.click('#btn-new'); await ask.waitFor(); await page.click('#new-ask [data-ask=ok]');
    assert.equal(await rooms(), 0, 'yes: an empty project'); assert.equal(await ask.count(), 0);
    await page.click('#btn-undo'); assert.equal(await rooms(), n, 'undo brings it back');
    assert.equal(dialogs, 0, 'no window dialog'); assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
