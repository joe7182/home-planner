// Phase 4a review: structured values (gen.rules, cooling.sensitivity, every list or table in the registry) are shown
// readably in both languages: names from the dictionaries, numbers as numbers, never raw JSON.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readableValue, keyName } from '../../src/ui/trace/readable.js';
import { REGISTRY } from '../../src/core/assumptions/registry.js';
import { t } from '../../src/i18n/index.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

test('gen.rules: one line per rule with its words and pattern, in each language', () => {
  const rules = REGISTRY['gen.rules'].value;
  for (const lang of ['ar', 'en']) {
    const html = readableValue('gen.rules', rules, (k, p) => t({ key: k, params: p }, lang));
    assert.equal((html.match(/<li>/g) || []).length, rules.length);
    assert.ok(text(html).includes(t({ key: 'site.rule.' + rules[0][0] }, lang)), lang);
    assert.doesNotMatch(text(html), /\[\[|\["|true|false/, lang);
  }
  const en = text(readableValue('gen.rules', rules, (k, p) => t({ key: k, params: p }, 'en')));
  assert.doesNotMatch(en, /[\u0600-\u06FF]/, 'no Arabic in the English rules');
});

test('cooling.sensitivity: each varied value by its name with its low – high', () => {
  const v = REGISTRY['cooling.sensitivity'].value;
  const T = (k, p) => t({ key: k, params: p }, 'en'); const en = text(readableValue('cooling.sensitivity', v, T));
  for (const [k, [lo, hi]] of Object.entries(v)) {
    assert.notEqual(keyName(k, T), k, 'has a name: ' + k);
    assert.ok(en.includes(`${keyName(k, T)}: ${lo.toLocaleString('en-US')} – ${hi.toLocaleString('en-US')}`), k + ' in ' + en);
  }
});

test('no structured registry value is shown as raw JSON, in either language', () => {
  for (const [k, row] of Object.entries(REGISTRY)) {
    if (!row.value || typeof row.value !== 'object') continue;
    for (const lang of ['ar', 'en']) {
      const s = text(readableValue(k, row.value, (key, p) => t({ key, params: p }, lang)));
      assert.doesNotMatch(s, /[{}]|\[\[|":/, `${k} ${lang}: ${s.slice(0, 120)}`);
    }
  }
});
