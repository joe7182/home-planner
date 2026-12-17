// Worked examples: docs/worked-examples/sun.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solarPos } from '../../src/core/calc/sunpos.js';
import { clearSky, verticalIrradiance } from '../../src/core/calc/irradiance.js';
import { angFactor, revealSunlit } from '../../src/core/calc/glazing.js';
import { profileSkyFactor } from '../../src/core/calc/well.js';

const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} vs ${b}`);
const s = solarPos(33.31, 44.37, 3, 6, 21, 12);

test('S1 Baghdad 21 June 12:00: altitude 80.106°, azimuth 174.857°, declination 23.452°', () => {
  near(s.alt, 80.106, 5e-4); near(s.az, 174.857, 5e-4); near(s.decl, 23.452, 5e-4); near(s.eqt, -1.328, 5e-4); near(s.ha, -0.962, 5e-4);
});

test('S2 south wall at that moment: beam 136.09 + sky 67.56 + ground 89.00 = 292.65 W/m²', () => {
  const cs = clearSky(s.alt, 6, 0.9); near(cs.dni, 795.24, 0.005); near(cs.dhi, 106.56, 0.005);
  const v = verticalIrradiance(s, cs, 180, { albedo: 0.2 });
  near(v.beam, 136.09, 0.005); near(v.sky, 67.56, 0.005); near(v.ground, 89.00, 0.005); near(v.beam + v.sky + v.ground, 292.65, 0.01);
});

test('S3 angular factor at 55° = 0.87', () => near(angFactor(55), 0.87, 1e-12));
test('S4 reveal: 1.2×1.5 m window, 0.12 m deep, sun 60° high and 30° off normal → 0.79150 sunlit', () => near(revealSunlit(1.2, 1.5, 0.12, 60, 30), 0.79150, 5e-6));
test('S5 long light well 2 m wide, window 4 m down → sky factor 0.10557', () => near(profileSkyFactor(2, 4), 0.105573, 1e-6));
