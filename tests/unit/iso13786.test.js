// ISO 13786 periodic heat transfer. Written before the module. Independent check: a Crank–Nicolson finite-difference
// simulation of the same wall driven by a sinusoidal outdoor temperature, run to steady periodic state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layerMatrix, dynamicProps, harmonicFlux } from '../../src/core/calc/iso13786.js';
import { fdSim } from '../fdsim.js';

const brick = [{ d: 0.012, lambda: 0.72, rho: 1600, c: 1000 }, { d: 0.24, lambda: 0.72, rho: 1800, c: 840 }, { d: 0.012, lambda: 0.72, rho: 1600, c: 1000 }];
const slab = [{ d: 0.02, lambda: 1.1, rho: 2000, c: 840 }, { d: 0.10, lambda: 0.75, rho: 1700, c: 900 }, { d: 0.15, lambda: 1.7, rho: 2300, c: 1000 }, { d: 0.012, lambda: 0.72, rho: 1600, c: 1000 }];

test('a layer matrix has determinant 1 (passive layer)', () => {
  const Z = layerMatrix({ d: 0.2, lambda: 1, rho: 2000, c: 1000 }, 86400);
  const det = [Z[0][0][0] * Z[1][1][0] - Z[0][0][1] * Z[1][1][1] - (Z[0][1][0] * Z[1][0][0] - Z[0][1][1] * Z[1][0][1]), Z[0][0][0] * Z[1][1][1] + Z[0][0][1] * Z[1][1][0] - (Z[0][1][0] * Z[1][0][1] + Z[0][1][1] * Z[1][0][0])];
  assert.ok(Math.abs(det[0] - 1) < 1e-9 && Math.abs(det[1]) < 1e-9);
});

test('a massless wall (tiny capacity) has decrement 1 and lag 0', () => {
  const p = dynamicProps([{ d: 0.2, lambda: 1, rho: 1, c: 1 }], { Rse: 0.04, Rsi: 0.13 });
  assert.ok(Math.abs(p.f - 1) < 1e-4 && p.lagH < 0.01);
});

for (const [name, layers, Rsi] of [['24 cm brick wall', brick, 0.13], ['traditional roof (tile + earth + 15 cm slab)', slab, 0.17]]) {
  test(`ISO 13786 equals an independent finite-difference simulation: ${name}`, () => {
    const p = dynamicProps(layers, { Rse: 0.04, Rsi });
    const fd = fdSim(layers, 0.04, Rsi);
    assert.ok(Math.abs(p.Y - fd.amp) / fd.amp < 0.01, `|Y| ${p.Y} vs FD ${fd.amp}`);
    assert.ok(Math.abs(p.lagH - fd.lag) < 0.1, `lag ${p.lagH} vs FD ${fd.lag}`);
  });
}

test('harmonic flux: a constant outside temperature gives U·ΔT exactly; one cosine gives |Y| amplitude with the lag', () => {
  const opts = { Rse: 0.04, Rsi: 0.13 }; const p = dynamicProps(brick, opts);
  const flat = harmonicFlux(brick, opts, new Array(24).fill(40), 24);
  assert.ok(flat.every((q) => Math.abs(q - p.U * 16) < 1e-9));
  const te = Array.from({ length: 24 }, (_, h) => 24 + 10 * Math.cos(2 * Math.PI * (h - 15) / 24));
  const q = harmonicFlux(brick, opts, te, 24);
  const peakH = q.indexOf(Math.max(...q));
  assert.ok(Math.abs(Math.max(...q) - p.Y * 10) < 0.02 * p.Y * 10 + 1e-9);
  assert.equal(peakH, Math.round(15 + p.lagH) % 24);
});
