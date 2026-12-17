import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importPlan } from '../src/core/model/import.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const fixture = (name) => fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', name + '.json'), 'utf8');
export const legacy = (tool, name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'legacy-outputs', `${tool}__${name}.json`), 'utf8'));
export const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

/** A's import rule for a window drawn with sill 0: A moved it to 0.9 m, and then it did not fit and was dropped.
 *  v3 keeps the sill at 0 (documented in import-legacy.test.js). Apply this only to reproduce A's own numbers. */
export function asA(project) {
  for (const fl of project.floors) fl.openings = fl.openings.filter((o) => !(o.type === 'window' && o.sill === 0 && 0.9 + o.h > project.wallH));
  return project;
}

/** importPlan as A and B read a plan: they left out an opening too wide for its wall, v3 shortens it to fit and says so
 *  (photo-path fix C, calculation 0.11.0). Use only to reproduce the old tools' own numbers. */
export function importOld(text) { return asOldTools(importPlan(text)); }
/** The same for an importer's own output ({project, report}). */
export function asOldTools(out) {
  const ids = new Set(((out.report && out.report.changes) || []).filter((c) => c.what === 'opening-shortened').map((c) => c.id));
  if (ids.size) for (const fl of out.project.floors) fl.openings = fl.openings.filter((o) => !ids.has(o.id));
  return out;
}

/** Timing for speed tests that must not fail on a busy machine: `warmup` untimed runs (JIT), then the best of `runs`
 *  timed runs, in ms. Another process can only make a run slower, so the best run is the closest to the code's own
 *  speed. Speed tests assert best < budget × SLOW, where the budget is the target written in the test name and SLOW is
 *  a generous allowance for a loaded or slower machine (set HP_SPEED_SLACK to change it; 1 checks the target exactly). */
export const SLOW = Number(process.env.HP_SPEED_SLACK || 2);
export function bestMs(fn, { runs = 5, warmup = 1 } = {}) {
  for (let i = 0; i < warmup; i++) fn(i);
  let best = Infinity;
  for (let i = 0; i < runs; i++) { const t0 = performance.now(); fn(i); best = Math.min(best, performance.now() - t0); }
  return best;
}
