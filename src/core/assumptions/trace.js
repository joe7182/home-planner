// Trace objects: every shown result carries how it was obtained (Phase 3a: the trace panel renders exactly this).
//   {value, unit, formulaId, inputs:{name: number | string | input | trace}, refs:[string],
//    assumptions:[{key, value, unit, status, source, verify?}], warnings:[string | {key, params}], range?}
// - formulaId names a row of FORMULAS (formulas.js): the formula text and its reference.
// - assumptions are registry rows (`use()`), or rows of a data table (`dataRow()`: materials, cities, glass).
// - inputs that the user drew or typed are wrapped with `input()` so they show as "your input", not as a bare number.
// - range = {low, high, items:[{label, lo, hi}]} where estimate inputs were moved within their stated spread.
// The STATUS of a result is never stored by hand: `statusOf()` derives it from everything the result depends on.

export function tr(value, unit, formulaId, inputs = {}, { refs = [], assumptions = [], warnings = [], range = null } = {}) {
  const t = { value, unit, formulaId, inputs, refs, assumptions, warnings };
  if (range) t.range = range;
  return t;
}

/** A value the user drew or typed (a room area, a chosen wall, the plot size). */
export const input = (value, unit, from = '') => ({ value, unit, status: 'input', source: from || 'your plan / your choice' });

/** A row of a data table used like a registry row (material property, city design value, glass type). */
export const dataRow = (key, value, unit, status, source, extra = {}) => ({ key, value, unit, status, source, ...extra });

export const isTrace = (x) => !!x && typeof x === 'object' && 'formulaId' in x && 'value' in x;

/** Worst-first order of statuses: a result is as uncertain as its least certain input. */
export const STATUS_ORDER = ['verify', 'estimate', 'user', 'design-rule', 'referenced', 'exact'];
const rank = (s) => { const i = STATUS_ORDER.indexOf(s); return i < 0 ? STATUS_ORDER.length : i; };
const statusOfRow = (a) => (a.verify ? 'verify' : a.status);

/**
 * Status of a result: 'verify' if any value it uses must be checked against a paid table, else 'estimate' if any value
 * has no source, else 'user' if the user changed a default, else 'design-rule' if it rests on a choice of the tool,
 * else 'referenced'; 'exact' when it uses no assumption at all (pure geometry of the user's plan).
 */
export function statusOf(t) {
  let best = 'exact';
  const see = (s) => { if (s && rank(s) < rank(best)) best = s; };
  walk(t, (node) => { for (const a of node.assumptions || []) see(statusOfRow(a)); for (const v of Object.values(node.inputs || {})) if (v && typeof v === 'object' && !isTrace(v) && v.status && v.status !== 'input') see(v.status); });
  return best;
}

/** Visit every trace node (depth first, each node once). */
export function walk(t, fn, seen = new Set()) {
  if (!isTrace(t) || seen.has(t)) return; seen.add(t); fn(t);
  for (const v of Object.values(t.inputs || {})) if (isTrace(v)) walk(v, fn, seen);
}

/** All assumptions used anywhere inside a trace tree (deduplicated by key). */
export function collectAssumptions(t, out = new Map()) {
  walk(t, (n) => { for (const a of n.assumptions || []) if (!out.has(a.key)) out.set(a.key, a); });
  return out;
}

/** All warnings inside a trace tree. */
export function collectWarnings(t, out = []) {
  walk(t, (n) => out.push(...(n.warnings || [])));
  return out;
}

/** The rows that make a result 'verify' or 'estimate' (what the trace panel lists first). */
export function weakest(t) {
  const rows = [...collectAssumptions(t).values()];
  return { verify: rows.filter((a) => a.verify), estimate: rows.filter((a) => !a.verify && a.status === 'estimate') };
}
