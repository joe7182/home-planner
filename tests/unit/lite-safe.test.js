// Delivery decision §6: the calculation core stays free of browser-only and sandbox-refused APIs, so a "lite" edition
// could be built later from the same source; and no part of the UI uses alert/confirm/prompt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers.js';

const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => { const p = path.join(d, f.name); return f.isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });
const code = (p) => fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

test('src/core uses no DOM, storage, network, print or dialog APIs', () => {
  const bad = /(?<![\w'".-])(window|document|localStorage|sessionStorage|indexedDB|navigator)\s*\.|\bfetch\s*\(|XMLHttpRequest|WebSocket|\b(alert|confirm|prompt)\s*\(|\bprint\s*\(/;
  for (const f of files(path.join(ROOT, 'src/core'))) { const m = code(f).match(bad); assert.equal(m, null, `${path.relative(ROOT, f)}: ${m && m[0]}`); }
});

test('no alert/confirm/prompt anywhere in src (in-page dialogs only)', () => {
  for (const f of files(path.join(ROOT, 'src'))) { const m = code(f).match(/\b(window\.)?(alert|confirm|prompt)\s*\(/); assert.equal(m, null, `${path.relative(ROOT, f)}: ${m && m[0]}`); }
});
