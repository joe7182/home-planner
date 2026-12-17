// Phase 4b review: every screen colour comes from the token file (src/ui/theme/tokens.css), every paper colour from the
// fixed paper palette (src/ui/theme/paper.js). No other file in src/ui writes a colour. The 3D house's own materials
// (0x… numbers, the same in every look) are kept in one table in view3d/view.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers.js';

const UI = path.join(ROOT, 'src', 'ui');
const ALLOWED = new Set(['theme/tokens.css', 'theme/paper.js']);
const files = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|css)$/.test(f.name)) files.push(p); } };
walk(UI);
const rel = (p) => path.relative(UI, p).split(path.sep).join('/');
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const FUNC = /\b(?:rgba?|hsla?)\(\s*\d/g;

test('no colour is written in src/ui outside the token file and the paper palette', () => {
  const found = [];
  for (const f of files) {
    if (ALLOWED.has(rel(f))) continue;
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => { for (const m of [...l.matchAll(HEX), ...l.matchAll(FUNC)]) found.push(`${rel(f)}:${i + 1} ${m[0]}`); });
  }
  assert.deepEqual(found, []);
});

test('3D material colours live in one table only', () => {
  const where = files.filter((f) => /\b0x[0-9a-fA-F]{6}\b/.test(fs.readFileSync(f, 'utf8'))).map(rel);
  assert.deepEqual(where, ['view3d/view.js']);
  const lines = fs.readFileSync(path.join(UI, 'view3d/view.js'), 'utf8').split('\n').filter((l) => /\b0x[0-9a-fA-F]{6}\b/.test(l));
  assert.ok(lines.every((l) => /^const COL = \{/.test(l) || /new THREE\.(HemisphereLight|AmbientLight|DirectionalLight)\(/.test(l)), lines.join('\n'));
});

test('the test itself finds a colour when there is one', () => {
  assert.equal('a { color: #1d6a4d; }'.match(HEX).length, 1); assert.equal('fill="#fff"'.match(HEX).length, 1);
  assert.equal('rgba(0, 0, 0, .5)'.match(FUNC).length, 1); assert.equal('#ed-add-name #tab-plan url(#ed-grid)'.match(HEX), null);
});
