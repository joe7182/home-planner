// All results of a project, computed lazily and once per project version (the store gives a new object per change).
//   const R = getResults(project);  R.settings, R.cooling(), R.pv(), R.sun(), R.upgrades(), R.quantities(),
//   R.electrical(), R.checks()   — each area returns its own object of traces (see the area module).
// Area modules receive (project, settings, overrides, R) so one area can use another (electrical uses the cooling ACs).
import { resolveSettings } from './settings.js';
import { coolingResults } from './cooling.js';
import { pvResults } from './pv.js';
import { sunResults } from './sun.js';
import { upgradeResults } from './upgrades.js';
import { quantityResults } from './quantities.js';
import { electricalResults } from './electrical.js';
import { checkResults } from './checks.js';
import { ampereResults } from './ampere.js';

const AREAS = { cooling: coolingResults, pv: pvResults, sun: sunResults, upgrades: upgradeResults, quantities: quantityResults, electrical: electricalResults, checks: checkResults, ampere: ampereResults };
const cache = new WeakMap();

export function getResults(project) {
  let R = cache.get(project); if (R) return R;
  const ov = project.assumptions || {}; const settings = resolveSettings(project); const done = {}; const timing = {};
  R = { settings, ov, timing, project }; // project: the plan these results are for (the Points tab draws it)
  for (const [k, fn] of Object.entries(AREAS)) R[k] = () => {
    if (!(k in done)) { const t0 = (typeof performance !== 'undefined' ? performance : Date).now(); done[k] = fn(project, settings, ov, R); timing[k] = (typeof performance !== 'undefined' ? performance : Date).now() - t0; }
    return done[k];
  };
  cache.set(project, R); return R;
}
export const RESULT_AREAS = Object.keys(AREAS);
