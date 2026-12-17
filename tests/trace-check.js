// Checks one trace tree: every node names a formula of the registry, its value is a finite number (or a pair for a
// range), every assumption row has a known key, a status and a source. Returns error strings (empty = good).
import { FORMULAS } from '../src/core/assumptions/formulas.js';
import { REGISTRY } from '../src/core/assumptions/registry.js';
import { walk, isTrace, STATUS_ORDER } from '../src/core/assumptions/trace.js';

const DATA_PREFIX = /^(mat|surface|city|glass|film|curtain|masonry|supply\.[A-Z]{2})\./;
const STATUSES = new Set([...STATUS_ORDER, 'input']);
export function checkTrace(t, where = 'trace') {
  const e = []; let n = 0;
  if (!isTrace(t)) return [`${where}: not a trace`];
  walk(t, (x) => {
    n++; const at = `${where} › ${x.formulaId}`;
    if (!(x.formulaId in FORMULAS)) e.push(`${at}: formulaId not in FORMULAS`);
    const v = x.value; const ok = (q) => q === null || (typeof q === 'number' && Number.isFinite(q));
    if (!(ok(v) || (Array.isArray(v) && v.every(ok)))) e.push(`${at}: value ${JSON.stringify(v)}`);
    for (const a of x.assumptions || []) {
      if (!a || !a.key) { e.push(`${at}: assumption without key`); continue; }
      if (!(a.key in REGISTRY) && !DATA_PREFIX.test(a.key)) e.push(`${at}: unknown assumption ${a.key}`);
      if (!STATUSES.has(a.status) && a.status !== 'user') e.push(`${at}: ${a.key} status ${a.status}`);
      if (!a.source) e.push(`${at}: ${a.key} has no source text`);
    }
    if (x.range && !(x.range.low <= x.range.high)) e.push(`${at}: range low > high`);
  });
  return e;
}
