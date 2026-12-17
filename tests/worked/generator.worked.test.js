// Worked examples for the plan generator: docs/worked-examples/generator.md
import { t } from '../../src/i18n/index.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stairSize, packRow, generatePlan, defaultSite } from '../../src/core/calc/generator.js';

const streetRow = () => [
  { name: 'غرفة ضيوف', kind: 'majlis', area: 16, minDim: 3.2 },
  { name: 'حمام ضيوف', kind: 'bath', area: 2, minDim: 1.2, maxGrow: 0.1 },
  { name: 'مدخل', kind: 'lobby', area: 4, minDim: 1.1 },
];

test('P1 stair footprint from Blondel riser/tread', () => {
  assert.deepEqual(stairSize(1.0, 3.0), { w: 2.2, d: 3.2 });
  assert.deepEqual(stairSize(1.0, 3.6), { w: 2.2, d: 3.3 });
});

test('P2 packing the street row: spare width goes to the guest room', () => {
  const { rooms, warn } = packRow(streetRow(), { width: 10, depth: 4 });
  assert.deepEqual(rooms.map((r) => [r.x, r.w, r.h]), [[0, 7.3, 4], [7.3, 1.3, 4], [8.6, 1.4, 4]]);
  assert.deepEqual(warn, []);
});

test('P3 the same row on a 5 m plot: too narrow, scaled down and warned', () => {
  const { rooms, warn } = packRow(streetRow(), { width: 5, depth: 4 });
  assert.deepEqual(rooms.map((r) => r.w), [3.2, 1, 0.8]);
  assert.equal(warn.length, 1); assert.ok(t(warn[0], 'ar').includes('(6.3 م مطلوبة، 5 م متاحة)'));
});

test('P4 north from the street side, and a plot that is too small', () => {
  const s = { ...defaultSite('iraq'), W: 8, D: 10, garden: 3, street: 'E', floors: 1, bedrooms: 1, ensuite: 0 };
  const plan = generatePlan(s);
  assert.equal(plan.north, 90);
  assert.equal(t(plan.warn[0], 'ar'), 'المساحة القابلة للبناء صغيرة جداً (8 × 7 م) بعد الارتدادات والحديقة والكراج.');
});
