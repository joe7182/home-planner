// Worked examples: docs/worked-examples/lighting.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomLighting, downlightGrid, lumenMethod } from '../../src/core/calc/lighting.js';
import { generateElectrical } from '../../src/core/calc/electrical.js';
import { rectPoly } from '../../src/core/geometry/polygon.js';
import { simpleProject } from '../../src/core/simple/index.js';
import { getResults } from '../../src/core/results/index.js';
import { val } from '../../src/core/assumptions/registry.js';
import { setAssumption } from '../../src/core/model/ops.js';

const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} vs ${b}`);
const P = { lmFitting: 1000, efficacy: 100, uf: 0.5, mf: 0.8, lmPerM: 1200, wPerM: 12, ufLine: 0.35, coveInset: 0.5, minWidth: 0.8 };

test('LT1 bedroom 4×5 m, 100 lx, downlights: 2000 lm → 5 downlights, 50 W, 2 × 3 grid', () => {
  assert.deepEqual(lumenMethod(100, 20, P), { lumens: 2000, perFitting: 400, n: 5 });
  const L = roomLighting(100, 20, 'spot', { rect: { x: 0, y: 0, w: 4, h: 5 } }, P);
  assert.equal(L.nFit, 5); assert.equal(L.watts, 50); assert.equal(L.stripM, 0);
  const g = downlightGrid(5, { x: 0, y: 0, w: 4, h: 5 }, null, 0.3);
  [[1, 5 / 6], [3, 5 / 6], [1, 2.5], [3, 2.5], [1, 25 / 6]].forEach(([x, y], i) => { near(g[i][0], x, 1e-12); near(g[i][1], y, 1e-12); });
});

test('LT2 same bedroom, B default "line": cove 3×4 m → 14 m strip, 4704 lm, no downlights, 168 W; the whole generator adds a main light: 2 × 2 downlights in the cove, 208 W, own gang (0.15.0)', () => {
  const L = roomLighting(100, 20, 'line', { rect: { x: 0, y: 0, w: 4, h: 5 } }, P);
  assert.equal(L.style, 'line'); assert.equal(L.stripM, 14); near(L.stripLm, 4704, 1e-9); assert.equal(L.nFit, 0); assert.equal(L.watts, 168);
  const p = { wallH: 3, floors: [{ id: 'f0', name: 'G', rooms: [
    { id: 'bed', name: 'bed', type: 'room', kind: 'bed', poly: rectPoly(0, 0, 4, 5) },
    { id: 'lob', name: 'lobby', type: 'room', kind: 'lobby', poly: rectPoly(0, 5, 2, 2) }],
  openings: [{ id: 'd1', room: 'lob', edge: 2, at: 1, w: 0.9, h: 2.1, sill: 0, swing: 1, type: 'door' }] }] };
  const F = generateElectrical(p).floors[0]; const r = F.rooms.find((x) => x.id === 'bed');
  assert.equal(r.style, 'mixed'); assert.equal(r.stripM, 14); near(r.stripLm, 4704, 1e-9); assert.equal(r.nFit, 4); assert.equal(r.watts, 208); assert.equal(r.lumens, 2000);
  assert.deepEqual([r.lightRule.by, r.lightRule.nLumen, r.lightRule.nSpacing, r.lightRule.field, r.lightRule.mainLight], ['spacing', 0, 4, 'cove', true]);
  const pts = F.points.filter((q) => q.roomId === 'bed');
  assert.deepEqual(pts.filter((q) => q.type === 'light').map((q) => [q.x, q.y]), [[1.25, 1.5], [2.75, 1.5], [1.25, 3.5], [2.75, 3.5]]);
  const strip = pts.find((q) => q.type === 'strip'); assert.ok(pts.filter((q) => q.type === 'light').every((q) => q.sw === strip.sw && q.gang !== strip.gang), 'one switch, the downlights on their own gang');
});

test('LT3 majlis 6×6 m, 200 lx, mixed: strip 20 m gives 6720 of 7200 lm → 2 downlights, 260 W', () => {
  const L = roomLighting(200, 36, 'mixed', { rect: { x: 0, y: 0, w: 6, h: 6 } }, P);
  assert.equal(L.stripM, 20); near(L.stripLm, 6720, 1e-9); assert.equal(L.nFit, 2); assert.equal(L.watts, 260);
  // the same room drawn as a polygon (not an axis rectangle) gets the same strip from the inset outline
  const poly = [[0, 0], [6, 0], [6, 6], [3, 6], [0, 6]];
  const Lp = roomLighting(200, 36, 'mixed', { poly }, P); near(Lp.stripM, 20, 1e-9); assert.equal(Lp.nFit, 2);
});

test('LT4 stair 2.2×4.2 m: 3 downlights by the lumen method (3 m grid asks 2, the 2 m grid asked 6); corridor 10×1.1 m: 4 by the 3 m grid (was 5)', () => {
  const p = simpleProject({ W: 10, D: 20, city: 'IQ-BSR', bedrooms: 3 }, { 'site.defaults': { ...val('site.defaults'), floors: 2 } }).project;
  const room = (q, k) => getResults(q).electrical().E.floors[0].rooms.find((r) => r.kind === k);
  const st = room(p, 'stairs'), co = room(p, 'corridor');
  assert.deepEqual([st.area, st.lux, st.nFit, st.lightRule.nLumen, st.lightRule.nSpacing, st.lightRule.by, st.lightRule.luxEst], [9.24, 100, 3, 3, 2, 'lumen', 129.87]);
  assert.deepEqual([co.area, co.nFit, co.lightRule.nLumen, co.lightRule.nSpacing, co.lightRule.by, co.lightRule.luxEst], [11, 4, 3, 4, 'spacing', 145.45]);
  const q = setAssumption(p, 'elec.light.circulation', { kinds: [], maxSpacing: 3 });
  assert.deepEqual([room(q, 'stairs').nFit, room(q, 'corridor').nFit], [6, 5]);
});
