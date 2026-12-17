// Phase 6b: a registry unit made of words is shown in Arabic on the Arabic page (symbols stay Latin).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTRY } from '../../src/core/assumptions/registry.js';
import { UNIT_AR, unitText, unitHasWords } from '../../src/i18n/units.js';

test('every registry unit with words has an Arabic form, and the Arabic form has no English word', () => {
  const missing = [], english = [];
  for (const [k, r] of Object.entries(REGISTRY)) {
    if (!unitHasWords(r.unit)) continue;
    if (!Object.prototype.hasOwnProperty.call(UNIT_AR, r.unit)) missing.push(`${k}: ${r.unit}`);
    else if (unitHasWords(UNIT_AR[r.unit].replace(/\b(occ|ps|pl|lw|eq|eqL|hrs|Iz)\b/g, ''))) english.push(`${k}: ${UNIT_AR[r.unit]}`);
  }
  assert.deepEqual(missing, []); assert.deepEqual(english, []);
});

test('symbols stay, English is unchanged, "-" is no unit', () => {
  assert.equal(unitText('W/m²K', 'ar'), 'W/م²K'); assert.equal(unitText('per input [low, high]', 'en'), 'per input [low, high]');
  assert.equal(unitText('-', 'ar'), ''); assert.equal(unitText('-', 'en'), ''); assert.equal(unitText('°C', 'ar'), '°C');
  assert.equal(unitText('per input [low, high]', 'ar'), 'لكل مُدخل [الأدنى، الأعلى]');
});
