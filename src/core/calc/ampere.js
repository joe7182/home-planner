// Phase 13: the ampere / three-source planner. Pure functions; every number they use is passed in (the results area
// src/core/results/ampere.js reads them from the registry and the project, and adds the traces).
//
// 1. Generator amperes for what you choose to run on the generator line (a "tier"):
//      running current  I_run = Σ_AC P_AC / (V · PF) + d_other · Σ_appliances W · n / (V · PF)
//      starting peak    I_start = I_run + (k_start − 1) · I_largest fixed-speed AC   (inverter ACs start slowly: no extra)
//    The ACs you choose are taken as running together (a July afternoon); the other appliances with the diversity
//    d_other. Nothing here is a code requirement: it is arithmetic on the AC powers of the cooling tab and your list.
// 2. One July design day, hour by hour, with three sources: the national grid (hours you enter), the neighbourhood
//    generator (when the grid is off, up to the amperes you subscribe) and solar panels + battery (optional). Each
//    hour: load = solar used + battery out + grid + generator + not served; panels = solar used + battery in + spilled.
//    Grid on: the whole house runs. A cut: only the backup line runs (the tier's loads; the solar inverter and the
//    generator are taken to feed the same line), solar first, then the battery, then the generator up to its amperes;
//    the rest is off ("not served"). The battery charges from spare solar only. The day is run twice so the battery
//    ends the day where it started (a repeating July day).
const sum = (a) => a.reduce((x, y) => x + y, 0);

/** Current of a load: I = W / (V · PF). */
export const ampsOf = (W, V, pf) => W / (V * pf);

/**
 * Generator amperes for one tier.
 * @param acs [{P (W, electric input at the design condition), inverter:boolean}]  the ACs of the tier
 * @param otherW Σ W · n of the other appliances of the tier
 * @param o {V, pf, otherDiv, startFactor}
 * @returns {acA, otherA, run, start, largestFixedA}
 */
export function generatorNeed(acs, otherW, { V, pf, otherDiv, startFactor }) {
  const acA = sum(acs.map((a) => ampsOf(a.P, V, pf)));
  const otherA = ampsOf(otherW * otherDiv, V, pf);
  const fixed = acs.filter((a) => !a.inverter).map((a) => ampsOf(a.P, V, pf));
  const largestFixedA = fixed.length ? Math.max(...fixed) : 0;
  const run = acA + otherA;
  return { acA, otherA, run, start: run + (startFactor - 1) * largestFixedA, largestFixedA };
}

/**
 * An appliance's daily energy spread evenly over the hours (W per hour, average): (1 − night %) of its hours in the
 * day hours [d0, d1), the rest in the other hours. Hours that do not fit are dropped (h ≤ 24 is checked on input).
 */
export function applianceHourly({ W, n, h, night }, d0, d1) {
  const out = new Array(24).fill(0); const dayH = d1 - d0, nightH = 24 - dayH;
  const eDay = W * n * h * (1 - night / 100), eNight = W * n * h * night / 100; // Wh
  for (let k = 0; k < 24; k++) out[k] = k >= d0 && k < d1 ? (dayH ? eDay / dayH : 0) : (nightH ? eNight / nightH : 0);
  return out.map((x) => Math.min(x, W * n));
}

/**
 * Solar output per hour (W): the July daily yield E (Wh) shared over the hours in proportion to the sine of the sun's
 * altitude at the middle of each hour (sinAlt[h], 0 when the sun is down).
 */
export function solarHourly(E, sinAlt) {
  const s = sum(sinAlt.map((x) => Math.max(0, x)));
  return sinAlt.map((x) => (s > 0 ? E * Math.max(0, x) / s : 0));
}

/**
 * One day, hour by hour.
 * @param load   W[24]: everything the house would use in each hour
 * @param genLoad W[24]: the part of it that is on the generator line (the tier); off-line loads stay off in a cut
 * @param grid   boolean[24]: the national grid is on in that hour
 * @param gen    boolean[24]: the generator runs in that hour
 * @param genW   the most the generator line gives (subscribed amperes · V · PF)
 * @param pv     W[24] from the panels (zeros without panels)
 * @param batt   {usable Wh, eff (charge × discharge, one way each √)} or null
 * @returns {hours:[{load, solar, batteryIn, batteryOut, grid, gen, notServed, spilled, soc}], totals, closes}
 */
export function dayBalance({ load, genLoad, grid, gen, genW, pv, batt }) {
  const cap = batt ? batt.usable : 0; const eta = batt ? Math.sqrt(batt.eff) : 1;
  const run = (soc0) => {
    let soc = soc0; const hours = [];
    for (let h = 0; h < 24; h++) {
      // grid on: the whole house runs. A cut: only the backup line runs (the tier's loads; the solar inverter and the
      // generator feed the same line); the rest is off
      const L = load[h]; const runs = grid[h] ? L : Math.min(L, genLoad[h]); let off = L - runs;
      const solar = Math.min(pv[h], runs); let rest = runs - solar; let spare = pv[h] - solar;
      // the battery charges from spare panel power only, and gives power only in a cut
      const room = (cap - soc) / eta; const bIn = Math.min(spare, Math.max(0, room)); soc += bIn * eta; spare -= bIn;
      let g = 0, gn = 0, bOut = 0;
      if (grid[h]) { g = rest; rest = 0; } else {
        bOut = Math.min(rest, soc * eta); soc -= bOut / eta; rest -= bOut;
        if (gen[h]) { gn = Math.min(rest, genW); rest -= gn; }
        off += rest; rest = 0;
      }
      hours.push({ h, load: L, solar, batteryIn: bIn, batteryOut: bOut, grid: g, gen: gn, notServed: off, spilled: spare, soc });
    }
    return { hours, end: soc };
  };
  const first = run(cap); const day = run(first.end);
  const T = (k) => sum(day.hours.map((x) => x[k]));
  const totals = { load: T('load'), solar: T('solar'), batteryIn: T('batteryIn'), batteryOut: T('batteryOut'), grid: T('grid'), gen: T('gen'), notServed: T('notServed'), spilled: T('spilled'), pv: sum(pv) };
  const closes = Math.abs(totals.load - (totals.solar + totals.batteryOut + totals.grid + totals.gen + totals.notServed)) < 1e-6
    && Math.abs(totals.pv - (totals.solar + totals.batteryIn + totals.spilled)) < 1e-6;
  // generator amperes the day actually needed: the largest hourly generator power ÷ (V · PF) is computed by the caller
  return { hours: day.hours, totals, closes, socStart: first.end, socEnd: day.end };
}

/**
 * Generator amperes still needed in the cuts once solar and battery have done their part (largest hour), so the
 * comparison "with solar" can say how many amperes it saves. Same dispatch as dayBalance with an unlimited generator.
 */
export function genPeakW(args) {
  const d = dayBalance({ ...args, genW: Infinity });
  return { W: Math.max(0, ...d.hours.map((x) => x.gen)), day: d };
}

/**
 * Money, only from the prices you enter (null = not entered: the line is not computed).
 * July month = July design day × days (estimate of one hot month, not a year).
 * @returns {gridMonth, genMonth, total} in your currency, each null when its price is missing
 */
export function monthCost({ gridKWhDay, amps, days }, { gridPrice, ampMonth }) {
  const gridMonth = gridPrice == null ? null : gridKWhDay * days * gridPrice;
  const genMonth = amps === 0 ? 0 : ampMonth == null ? null : amps * ampMonth; // no amperes, nothing to pay
  return { gridMonth, genMonth, total: gridMonth == null || genMonth == null ? null : gridMonth + genMonth };
}

/** Months of July-like use to pay back an extra cost from a monthly saving (null when either is missing or ≤ 0). */
export const paybackMonths = (extra, saving) => (extra == null || saving == null || !(saving > 0) ? null : extra / saving);
