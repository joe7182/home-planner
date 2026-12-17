// The Iraqi constructions with sourced layers: ISO 13786 values, cross-checked by finite differences, and what A used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONSTRUCTIONS, A_OLD, MATERIALS, surfaceFor } from '../../src/core/data/materials.js';
import { dynamicProps } from '../../src/core/calc/iso13786.js';
import { fdSim } from '../fdsim.js';

// v3 results (ISO 13786, 24 h period). Recorded so a change in data or code is visible.
const V3 = {
  brick24: { U: 1.515, f: 0.398, lag: 8.11 }, block20: { U: 2.509, f: 0.793, lag: 3.61 }, thermostone20: { U: 0.856, f: 0.522, lag: 7.23 },
  roofBare: { U: 3.241, f: 0.706, lag: 3.78 }, roofTrad: { U: 1.306, f: 0.193, lag: 10.32 }, roofTradEps5: { U: 0.456, f: 0.096, lag: 13.12 }, roofTradEps10: { U: 0.276, f: 0.084, lag: 13.66 },
};

for (const [k, con] of Object.entries(CONSTRUCTIONS).filter(([, c]) => c.kind !== 'interior')) {
  test(`${k}: ISO 13786 values; A used lag ${A_OLD[k].lag} h and decrement ${A_OLD[k].df} (difference recorded)`, () => {
    const p = dynamicProps(con.layers, surfaceFor(con));
    assert.ok(Math.abs(p.U - V3[k].U) < 5e-4 && Math.abs(p.f - V3[k].f) < 5e-4 && Math.abs(p.lagH - V3[k].lag) < 5e-3, JSON.stringify(p));
    const fd = fdSim(con.layers, surfaceFor(con).Rse, surfaceFor(con).Rsi);
    assert.ok(Math.abs(p.Y - fd.amp) / fd.amp < 0.01 && Math.abs(p.lagH - fd.lag) < 0.1, `FD ${JSON.stringify(fd)}`);
  });
}

test('every layer property names its source; only roof-soil specific heat is an estimate', () => {
  for (const [k, m] of Object.entries(MATERIALS)) for (const p of ['lambda', 'rho', 'c']) assert.ok(m.src[p] && m.src[p].length > 5, k + p);
  assert.deepEqual(Object.entries(MATERIALS).filter(([, m]) => m.cStatus === 'estimate').map(([k]) => k), ['roofSoil']);
});
