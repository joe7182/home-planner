// Phase 6b: the quantities name the unit actually counted («طابوق 24×11.5×7.5 سم»), not «الطابوق / البلوك».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { masonryUnitName } from '../../src/ui/results/masonry-name.js';
import { MASONRY } from '../../src/core/data/masonry.js';
import { t } from '../../src/i18n/index.js';

test('every masonry choice has a named unit with its size, in Arabic and English', () => {
  const T = (lang) => (key, params) => t({ key, params }, lang);
  assert.equal(masonryUnitName('iraq', T('ar')), 'طابوق 24×11.5×7.5 سم');
  for (const id of Object.keys(MASONRY)) for (const lang of ['ar', 'en']) {
    const s = masonryUnitName(id, T(lang));
    assert.match(s, /\d+(\.\d+)?×\d+(\.\d+)?×\d+(\.\d+)? (سم|cm)$/, `${id} ${lang}: ${s}`);
    assert.doesNotMatch(s, /\/|qtb\./, `${id} ${lang}: one unit, no key: ${s}`);
  }
});
