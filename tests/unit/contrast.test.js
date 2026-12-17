// Phase 4b: text contrast in all four looks (D2/D1 × light/dark), computed from the token file itself, so a changed
// colour cannot slip through. WCAG 2.x contrast ratio, normal text: at least 4.5:1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers.js';

const CSS = fs.readFileSync(path.join(ROOT, 'src/ui/theme/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The colour tokens of one skin and theme: the block whose selector names both. */
function tokens(skin, theme) {
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].includes(`[data-skin='${skin}'][data-theme='${theme}']`)) continue;
    const out = {}; for (const d of m[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
    return out;
  }
  throw new Error(`no token block for ${skin} ${theme}`);
}
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const h = hex.replace('#', ''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [text token, background tokens it is used on]
const PAIRS = [
  ...['ink', 'ink-2', 'ink-3'].map((k) => [k, ['bg', 'surface', 'surface-2', 'canvas']]),
  ...['accent', 'verify', 'estimate', 'ref', 'rule'].map((k) => [k, ['surface', 'surface-2', 'bg']]),
  ['accent-ink', ['accent']], ['accent', ['accent-soft']], ['verify', ['verify-soft']], ['estimate', ['estimate-soft']],
  ['ref', ['ref-soft']], ['rule', ['rule-soft']], ['ink', ['accent-soft', 'verify-soft', 'estimate-soft', 'ref-soft', 'rule-soft']],
  ['surface', ['verify', 'estimate', 'ref', 'rule', 'ink']], // the symbol inside a status chip
  ['ink', ['rm-live', 'rm-sleep', 'rm-wet', 'rm-circ', 'rm-open', 'rm-shaft', 'street']],
  ['ink-2', ['rm-live', 'rm-sleep', 'rm-wet', 'rm-circ', 'rm-open', 'rm-shaft', 'street']],
];

for (const skin of ['d2', 'd1']) for (const theme of ['light', 'dark']) {
  test(`contrast ${skin} ${theme}: every text colour is at least 4.5:1 on the backgrounds it is used on`, () => {
    const T = tokens(skin, theme); const low = [];
    for (const [fg, bgs] of PAIRS) for (const bg of bgs) {
      assert.match(T[fg] || '', /^#[0-9a-f]{6}$/i, `${skin} ${theme} --${fg}`); assert.match(T[bg] || '', /^#[0-9a-f]{6}$/i, `${skin} ${theme} --${bg}`);
      const r = ratio(T[fg], T[bg]); if (r < 4.5) low.push(`--${fg} on --${bg}: ${r.toFixed(2)}`);
    }
    assert.deepEqual(low, []);
  });
}

test('both skins define the same colour tokens in both themes, and the same size tokens', () => {
  const keys = (s, t) => Object.keys(tokens(s, t)).sort();
  const ref = keys('d2', 'light');
  for (const [s, t] of [['d2', 'dark'], ['d1', 'light'], ['d1', 'dark']]) assert.deepEqual(keys(s, t), ref, `${s} ${t}`);
  const size = (sel) => { const m = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((x) => x[1].trim() === sel); return [...m[2].matchAll(/--([\w-]+)\s*:/g)].map((d) => d[1]).sort(); };
  assert.deepEqual(size(":root[data-skin='d1']"), size(":root, :root[data-skin='d2']"));
});
