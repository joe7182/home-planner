// Breaker, cable size, rating factors and voltage drop for one circuit. Ported from B v2.8 (`sizeFor` and the
// voltage-drop loop inside `mk` of generateElectrical), plus the v3 rating factors Ca (ambient) and Cg (grouping).
// Pure functions; the tables are passed in (electrical.js reads them from the registry: elec.cableTable, elec.Ca.table,
// elec.Cg.table, elec.mcb, elec.vdLimit).
import { r2 } from '../geometry/polygon.js';

export const METHOD_COL = { A: 1, B: 2, C: 3 };

/** Smallest standard breaker In ≥ Ib (B), or null when Ib is above the largest rating. */
export const breakerFor = (Ib, ratings) => ratings.find((m) => m >= Ib) ?? null;

/**
 * Ambient rating factor Ca from a [[t °C, Ca], …] table (ascending t). Between rows the next HIGHER temperature is used
 * (conservative); below the first row the first row is used; above the last row → Ca null (outside the table).
 */
export function caFor(ambient, table) {
  const row = table.find((r) => r[0] >= ambient - 1e-9);
  if (!row) return { Ca: null, rowT: null, outside: true };
  return { Ca: row[1], rowT: row[0], outside: false };
}

/** Grouping factor Cg from a [[n circuits, Cg], …] table: the next LARGER n listed is used; above the last → last row + flag. */
export function cgFor(n, table) {
  const k = Math.max(1, Math.ceil(n));
  const row = table.find((r) => r[0] >= k);
  if (!row) { const last = table[table.length - 1]; return { Cg: last[1], rowN: last[0], outside: true }; }
  return { Cg: row[1], rowN: row[0], outside: false };
}

/**
 * Cable for one circuit (B rule + v3 rating factors).
 *  1. smallest cable with Iz·Ca·Cg ≥ In (In ≥ Ib by the breaker choice). B: Ca = Cg = 1, i.e. Iz ≥ In.
 *  2. voltage drop = mV/A/m × I × L / 1000 with I = In (B: conservative, the whole breaker current at the farthest point);
 *     while vd% (rounded to 0.01 as B) > limit, go one size up (B). limitPct null → no voltage-drop step (B's main cable).
 * @param o {In, Ib, L, method:'A'|'B'|'C', volt, table, limitPct|null, Ca=1, Cg=1}
 * @returns {mm2, Iz, IzEff, vd, vdPct, steps:[...], ok, vdOk, warnings}
 */
export function selectCable({ In, Ib = In, L, method, volt, table, limitPct = null, Ca = 1, Cg = 1, minMm2 = 0 }) {
  const col = METHOD_COL[method]; const k = Ca * Cg; const need = Math.max(In, Ib);
  const warnings = [];
  let i = table.findIndex((c) => c[col] * k >= need);
  if (i < 0) {
    warnings.push({ key: 'elb.w.noCable', params: { mm2: table[table.length - 1][0], A: need, k: +k.toFixed(3) }, text: `no cable in the built-in table (up to ${table[table.length - 1][0]} mm²) carries ${need} A after Ca·Cg = ${+k.toFixed(3)}` });
    return { mm2: null, Iz: null, IzEff: null, vd: null, vdPct: null, ok: false, vdOk: null, steps: [], warnings };
  }
  const at = (j, reason) => { const row = table[j]; const vd = row[4] * In * L / 1000; return { mm2: row[0], Iz: row[col], IzEff: row[col] * k, vd: r2(vd), vdPct: r2(vd / volt * 100), reason }; };
  const steps = [at(i, { key: 'elb.step.current' })];
  let cur = steps[0];
  if (limitPct != null) {
    while (cur.vdPct > limitPct) {
      if (i >= table.length - 1) { warnings.push({ key: 'elb.w.vdMax', params: { vd: cur.vdPct, max: limitPct, mm2: cur.mm2 }, text: `voltage drop ${cur.vdPct} % > ${limitPct} % even with the largest cable in the table (${cur.mm2} mm²)` }); break; }
      i++; cur = at(i, { key: 'elb.step.vdUp', params: { max: limitPct } }); steps.push(cur);
    }
  }
  // v3 (Phase 4 corrections, elec.cable.practiceMin): a practice floor above the calculated size; the drop is worked out
  // for the size used, and the calculated size is kept (mm2Calc)
  const mm2Calc = cur.mm2;
  if (minMm2 > 0 && cur.mm2 < minMm2 - 1e-9) { const j = table.findIndex((r) => r[0] >= minMm2 - 1e-9); if (j > i) { i = j; cur = at(i, { key: 'elb.step.practice', params: { min: minMm2 } }); steps.push(cur); } }
  return { mm2: cur.mm2, mm2Calc, Iz: cur.Iz, IzEff: cur.IzEff, vd: cur.vd, vdPct: cur.vdPct, ok: true, vdOk: limitPct == null ? null : cur.vdPct <= limitPct, steps, warnings };
}
