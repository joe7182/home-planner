// Review of Phase 2, point 4: the only rules that still read room NAMES are inside the plan generator, and they only
// see the rooms the generator itself creates. An imported or user-renamed room never reaches them; every rule that
// runs on a project reads the stored kind/role instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generatePlan, defaultSite } from '../../src/core/calc/generator.js';
import { generateElectrical } from '../../src/core/calc/electrical.js';
import { runChecks } from '../../src/core/calc/checks.js';
import * as O from '../../src/core/model/ops.js';
import { ROOT } from '../helpers.js';

test('generator name rules: generatePlan reads only the land answers, never a project', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/core/calc/generator.js'), 'utf8');
  assert.match(src, /export function generatePlan\(s, opts = \{\}\)/, 'signature: (site answers, options)');
  assert.ok(!/import[^;]*model\/(import|ops)/.test(src), 'generator does not load projects');
  const s = defaultSite('iraq'); assert.deepEqual(generatePlan(s), generatePlan(structuredClone(s)), 'same answers → same plan');
});

function oneRoom(name, kind, role) {
  let p = O.newProject({ name: 't', floorName: 'G' });
  const r = O.addRoom(p, 0, { name, kind, role, x: 0, y: 0, w: 3, h: 3 }); p = r.project;
  return O.addOpening(p, 0, { room: r.id, edge: 0, type: 'door' }).project;
}
const acOf = (p) => generateElectrical(p).floors[0].rooms[0].ac || null;

test('a room renamed «غرفة خادمة» is not treated as a maid room; a room with role maid is, whatever its name', () => {
  assert.equal(acOf(oneRoom('غرفة خادمة', 'service', undefined)), null, 'name alone gives no maid AC');
  assert.ok(acOf(oneRoom('Room X', 'service', 'maid')), 'role maid gives the maid AC');
});

test('checks follow the role, not the name: «غرفة النوم الرئيسية» without role gets the bedroom minimum; role master gets the master minimum', () => {
  const limit = (name, role) => { const p = O.setProject(oneRoom(name, 'bed', role), { site: defaultSite('iraq') }); const r = runChecks(p).find((x) => x.key === 'area.min'); assert.ok(r, 'area row exists'); return r.limit; };
  const byName = limit('غرفة النوم الرئيسية', undefined), byRole = limit('Room X', 'master'), plain = limit('Room Y', undefined);
  assert.equal(byName, plain); assert.ok(byRole > plain, `master minimum ${byRole} > bedroom minimum ${plain}`);
});
