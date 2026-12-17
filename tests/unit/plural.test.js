// Phase 6b: Arabic number grammar in one helper. Number before noun; the noun form follows the count.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { count, nounFor, NOUNS } from '../../src/i18n/plural.js';
import { DICTS } from '../../src/i18n/index.js';

test('Arabic counts: 1 singular, 2–10 plural, 11–99 singular, 100+ singular; words for 1 and 2 in sentences', () => {
  assert.equal(count(1, 'room'), '1 غرفة');
  assert.equal(count(2, 'room'), '2 غرف');
  assert.equal(count(7, 'room'), '7 غرف');
  assert.equal(count(7, 'ac'), '7 مكيّفات');
  assert.equal(count(15, 'panel'), '15 لوح');
  assert.equal(count(3, 'panel'), '3 ألواح');
  assert.equal(count(50943, 'piece', 'ar', { fmt: (n) => n.toLocaleString('en-US') }), '50,943 قطعة');
  assert.equal(count(103, 'circuit'), '103 دوائر'); // 103: few (3–10 after the hundreds)
  assert.equal(count(100, 'circuit'), '100 دائرة');
  assert.equal(count(1, 'room', 'ar', { words: true }), 'غرفة واحدة');
  assert.equal(count(2, 'room', 'ar', { words: true }), 'غرفتان');
  assert.equal(count(1, 'room', 'en'), '1 room');
  assert.equal(count(7, 'room', 'en'), '7 rooms');
  assert.equal(nounFor(238.5, 'piece'), 'قطعة');
});

test('every noun has four Arabic forms and two English forms', () => {
  for (const [k, N] of Object.entries(NOUNS)) { assert.equal(N.ar.length, 4, k); assert.equal(N.en.length, 2, k); }
});

test('Arabic texts never put a bare count before a singular noun that needs the helper (7 غرفة, 7 مكيّف …)', () => {
  // render every Arabic text with a count of 7 in each numeric parameter and look for "7 <singular>" of a helper noun
  const sg = Object.values(NOUNS).map((N) => N.ar[0]);
  const bad = [];
  const p = new Proxy({}, { get: (_, k) => (k === Symbol.toPrimitive ? undefined : 7) });
  for (const [k, v] of Object.entries(DICTS.ar)) {
    if (typeof v !== 'function' || k.startsWith('fx.')) continue;
    let s; try { s = v(p); } catch { continue; }
    if (typeof s !== 'string') continue;
    for (const w of sg) if (new RegExp('(^|[^\\d.,])7 ' + w + '(?![\\u0600-\\u06FF])').test(s)) bad.push(`${k}: ${s.slice(0, 80)}`);
  }
  // B's plan-check sentences are kept word for word (tests compare them with B's output)
  const keep = (x) => /^(entry\.|check\.|gen\.|chk\.)/.test(x);
  assert.deepEqual(bad.filter((x) => !keep(x)), []);
});

test('the dictionaries import the helper instead of writing count words by hand', () => {
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'), '../../src/i18n');
  const users = fs.readdirSync(dir).filter((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes("from './plural.js'"));
  assert.ok(users.length >= 6, users.join(', '));
});
