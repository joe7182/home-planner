// AC unit selection for one room, and its seasonal energy. Ported from A (`pickAC`, `seasonKwh`).
// v3 default: the selected unit delivers ≥ 100 % of the load at the design temperature (`ac.tolerance` = 0, editable).
// A accepted a unit 5 % below the need (`s ≥ 0.95·nominal`). The trace shows the margin = delivered capacity ÷ load.
import { val, use } from '../assumptions/registry.js';
import { tr } from '../assumptions/trace.js';

/** Capacity factor at the outdoor design temperature (A: 1 %/K above 35 °C standard, above 46 °C T3/inverter; floor 0.5). */
export function capacityFactor(Tdb, unit, ov = {}) {
  const d = val('ac.derate', ov); const r = unit === 'std' ? d.std : d.t3;
  return Math.max(d.floor, 1 - r.perK * Math.max(0, Tdb - r.from));
}

/**
 * @param T peak total load (W), Sn peak sensible (W), S {Tdb, Wo, Wi, unit:'std'|'inv', eer, volt}
 * @param tolerance accepted shortfall (0 = ≥ 100 %); A used 0.05
 */
export function pickAC(T, Sn, S, ov = {}, tolerance = val('ac.tolerance', ov)) {
  const shr = S.Wo < S.Wi ? val('ac.shr', ov).dry : val('ac.shr', ov).humid;
  const need0 = Math.max(T, Sn / shr, val('ac.minLoad', ov)); const dm = val('ac.designMargin', ov);
  const need = need0 * (1 + dm); // explicit design margin, default 0 (never hidden)
  const fac = capacityFactor(S.Tdb, S.unit, ov); const nom = need / fac * 3.412;
  const sizes = val('ac.sizes', ov); const big = sizes[sizes.length - 1];
  let size = sizes.find((s) => s >= nom * (1 - tolerance)), n = 1;
  if (!size) { n = Math.ceil(nom / (big * (1 - tolerance))); size = big; }
  const eerD = S.eer * Math.max(0.5, 1 - val('ac.eerDerate', ov) * Math.max(0, S.Tdb - 35));
  const delivered = n * size / 3.412 * fac; const P = delivered / eerD;
  const margin = delivered / need;
  const warnings = margin < 1 ? [{ key: 'ac.warn.under', params: { pct: +(margin * 100).toFixed(0), tol: +(tolerance * 100).toFixed(0) } }] : [];
  return {
    need, shr, fac, nom, size, n, btu: n * size, delivered, margin, P, eerAtDesign: eerD, amps: P / (S.volt * val('ac.powerFactor', ov)), inv: S.unit === 'inv', warnings,
    trace: tr(n * size, 'BTU/h', 'ac.select', { loadW: need, loadBeforeMarginW: need0, designMargin: dm, peakTotalW: T, peakSensibleW: Sn, shr, capacityFactor: fac, nominalNeedBTU: nom, deliveredW: delivered, margin }, {
      assumptions: ['ac.sizes', 'ac.tolerance', 'ac.designMargin', 'ac.shr', 'ac.derate', 'ac.minLoad'].map((k) => use(k, ov)), warnings,
    }),
  };
}

/** Seasonal energy (kWh) of one room's unit: hourly load (capped at capacity) ÷ COP over the AC hours of each month. */
export function seasonKwh(unitHrs, months, monthsLoad, ac, S, ov = {}) {
  let e = 0; const cap = ac.btu / 3.412 * ac.fac; const der = val('ac.eerDerate', ov), gain = val('energy.inverterGain', ov);
  for (const m of months) { const tot = monthsLoad[m]; for (let h = 0; h < 24; h++) {
    if (!unitHrs.some(([a, b]) => h >= a && h < b)) continue;
    const L = Math.min(cap, Math.max(0, tot[h])); const cop = S.eer * Math.min(1.2, Math.max(0.5, 1 - der * (S.TO[m][h] - 35))) * (S.unit === 'inv' ? gain : 1); e += L / cop;
  } }
  return e * val('energy.daysPerMonth', ov) * val('energy.useFactor', ov) / 1000;
}
