// The trace panel shows each result's formula and its reference in the page language: 'fx.expr.<formulaId>' and
// 'fx.ref.<formulaId>' (src/i18n/ui-formulas.js). English is the registry itself; Arabic keeps every symbol and
// standard title Latin but no ordinary English word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMULAS } from '../../src/core/assumptions/formulas.js';
import { AR, EN, cleanFx } from '../../src/i18n/ui-formulas.js';
import { DICTS } from '../../src/i18n/index.js';

const IDS = Object.keys(FORMULAS);
const KEYS = (id) => ['fx.expr.' + id, 'fx.ref.' + id];

// Standard titles that hold ordinary-looking words; they stay Latin and are removed before the word scan. (All-caps
// titles such as EN ISO 13786:2017, EN ISO 6946, BS 7671:2018, EN 12464-1, BRE BR 443, PVGIS, NOAA, RTS pass anyway.)
const TITLES = ['ASHRAE Handbook—Fundamentals', 'IET On-Site Guide', 'SLL Code for Lighting'];
// Latin words allowed in Arabic text: they are symbols, units or names, not English prose.
const ALLOW = new Set([
  'cos', 'sin', 'exp', 'arg', // math functions inside formulas (cosθ, sin β, exp(…), arg(Y_12))
  'cn', 'vd', // symbols without a subscript: clearness number (ASHRAE clear sky), voltage drop in %
  'lm', // lumen, in the unit lm/m
  'Dijkstra', 'Spencer', // the shortest-path algorithm and the author of the sun-position formula (Spencer 1971)
]);
// A run of 2+ Latin letters that is all lowercase or Capitalized-lowercase is an ordinary English word.
const isWord = (w) => /^[a-z]{2,}$/.test(w) || /^[A-Z][a-z]+$/.test(w);

function englishWords(text) {
  let s = text;
  for (const title of TITLES) s = s.split(title).join(' ');
  s = s.replace(/[\w./-]+\.(?:js|md)\b/g, ' '); // source file paths (src/core/calc/pv.js, docs/…/thermal.md)
  s = s.replace(/\b[a-zA-Z]\w*(?:\.\w+)+/g, ' '); // registry keys shown as keys (cooling.sensitivity, pv.performanceRatio.v3)
  const out = [];
  for (const tok of s.match(/[A-Za-z0-9_]+(?:,[A-Za-z0-9_]+)*/g) || []) {
    if (/[_\d]/.test(tok)) continue; // a symbol name with a subscript or a digit (Q_roof, E_room,year, T_2m, v3, 4Ab)
    if (isWord(tok) && !ALLOW.has(tok)) out.push(tok);
  }
  return out;
}
// Symbols with a subscript: Q_roof, α_r, ΔR_lw, E_room,year, Σ_m, ρc_p, Φ_lamp, η_charge …
const symbols = (text) => text.match(/[A-Za-z0-9Ͱ-Ͽ]*_[A-Za-z0-9Ͱ-Ͽ_]+(?:,[A-Za-z0-9Ͱ-Ͽ_]+)*/g) || [];

test('every formula id has its formula and reference in Arabic and English, and only those keys', () => {
  assert.ok(IDS.length > 100, 'the registry is read (' + IDS.length + ')');
  const missing = IDS.flatMap(KEYS).filter((k) => !(typeof AR[k] === 'string' && AR[k].trim() && typeof EN[k] === 'string' && EN[k].trim()));
  assert.deepEqual(missing, []);
  const expected = new Set(IDS.flatMap(KEYS));
  assert.deepEqual(Object.keys(AR).filter((k) => !expected.has(k)), [], 'Arabic rows without a formula');
  assert.deepEqual(Object.keys(EN).sort(), [...expected].sort());
  for (const k of expected) for (const L of ['ar', 'en']) assert.ok(DICTS[L][k], `${L} ${k} reaches the dictionaries`);
});

test('the English text is the registry, word for word', () => {
  for (const id of IDS) {
    assert.equal(EN['fx.expr.' + id], cleanFx(FORMULAS[id].expr, 'en'), id);
    assert.equal(EN['fx.ref.' + id], cleanFx(FORMULAS[id].ref, 'en'), id);
  }
});

test('the Arabic text has no ordinary English word (symbols, units, acronyms and standard titles stay Latin)', () => {
  const bad = [];
  for (const [k, v] of Object.entries(AR)) { const w = englishWords(v); if (w.length) bad.push(`${k}: ${[...new Set(w)].join(', ')}`); }
  assert.deepEqual(bad, []);
  // the scan itself works
  assert.deepEqual(englishWords('Q = max over months أيار–أيلول of (Q_roof) old tool A'), ['max', 'over', 'months', 'of', 'old', 'tool']);
  assert.deepEqual(englishWords('E_room,year · cosθ · ASHRAE Handbook—Fundamentals (src/core/calc/pv.js) cooling.sensitivity v3'), []);
});

test('the Arabic formula keeps every subscripted symbol of the English one', () => {
  const lost = [];
  for (const id of IDS) {
    const ar = AR['fx.expr.' + id];
    for (const s of new Set(symbols(FORMULAS[id].expr))) if (!ar.includes(s)) lost.push(`${id}: ${s}`);
  }
  assert.deepEqual(lost, []);
  assert.ok(symbols(FORMULAS['cooling.roof'].expr).includes('ΔR_lw'), 'the symbol scan finds Greek-prefixed symbols');
});

test('Arabic says "an earlier tool", never "tool A / tool B"', () => {
  for (const [k, v] of Object.entries(AR)) assert.doesNotMatch(v, /\btool\b|\bold\b/i, k);
  assert.match(AR['fx.ref.cooling.house'], /^طريقة ساعية مبسّطة بمنحنى المدى اليومي من ASHRAE ودرجة حرارة الهواء الشمسي/);
});
