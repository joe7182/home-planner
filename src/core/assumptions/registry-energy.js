// Registry rows of the 'energy' result areas (Phase 3a): Sun, Glass & upgrades, Solar PV.
// Same row shape as registry.js: R(value, unit, status, source, {min, max}). Every value here comes from old tool A
// (no source in A) or is a presentation choice of v3; none is a measured or published reference value.
const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });
export const ROWS = {
  // ---------- Sun tab ----------
  'sun.roomGain.mid': R(0.3, 'kWh per m² floor per 21 June', 'estimate', 'A sun tab rule of thumb: above 0.3 kWh/m² of floor on a summer design day the solar gain is "medium"; A names no source (docs/v3-plan.md §1.3: "neither has a source; v3 keeps one, marked as a rule of thumb")', { min: 0, max: 2 }),
  'sun.roomGain.high': R(0.5, 'kWh per m² floor per 21 June', 'estimate', 'A sun tab rule of thumb: above 0.5 kWh/m² of floor on a summer design day the room needs shading or a lower-gain glass; A names no source', { min: 0, max: 2 }),

  // ---------- Glass guide ----------
  'glass.guide.irradiance': R(600, 'W/m²', 'design-rule', 'A glass guide: one fixed sun intensity on the glass (600 W/m², a strong sun on a facade) used only to compare glass types side by side; not a design value', { min: 100, max: 1000 }),

  // ---------- Solar PV (A solarCalc / LOADS_DEF / BATTS) ----------
  'pv.defaultLoads': R([['fridge', 150, 1, 10, 50], ['freezer', 120, 1, 8, 50], ['led', 12, 15, 5, 90], ['tv', 120, 2, 5, 60], ['router', 40, 1, 24, 50], ['washer', 500, 1, 1, 0], ['pump', 750, 1, 1, 0], ['fans', 75, 3, 8, 60]],
    '[id, W each, quantity, hours per day, % of the hours at night]', 'estimate', 'A default appliance list (LOADS_DEF): typical wattages and hours, not measured; used until you enter your own list'),
  'pv.batteries': R({ lfp5: { kwh: 5.12, dod: 0.9, v: 51.2 }, lfp10: { kwh: 10.24, dod: 0.9, v: 51.2 }, gel: { kwh: 2.4, dod: 0.5, v: 12 } }, 'kWh nominal, usable depth of discharge, V', 'estimate',
    'A battery list (BATTS). Nominal kWh = V × Ah (51.2 V × 100/200 Ah, 12 V × 200 Ah). Usable depth of discharge 90 % (LiFePO4) and 50 % (lead/gel) are common manufacturer recommendations, not taken from a cited datasheet: use your battery\'s datasheet'),
  'pv.bank12V': R(4, 'batteries', 'design-rule', 'A (sizePV): 12 V batteries are bought in sets of 4 for a 48 V bank'),
  'pv.autonomyDays': R(1, 'day', 'design-rule', 'A default: the battery covers the night use of 1 day', { min: 0.5, max: 5 }),
  'pv.acMode': R('day', '-', 'design-rule', 'A default: the panels run the air conditioners in daytime hours only (other choices: none, day + bedrooms at night, all hours)'),
  'pv.dayHours': R([7, 17], 'h (from, to)', 'design-rule', 'A (solarCalc): hours 7:00–17:00 count as daytime (used directly from the panels); other hours go through the battery'),
  'pv.acDiversity': R(0.8, '-', 'estimate', 'A (solarCalc): with more than 2 ACs, 80 % of their running power is taken as running at the same moment; no source in A', { min: 0.5, max: 1 }),
  'pv.otherDiversity': R(0.5, '-', 'estimate', 'A (solarCalc): the other appliances add 50 % of their summed watts to the peak; no source in A', { min: 0.2, max: 1 }),
  'pv.acStartFactor': R(2, '× running power', 'estimate', 'A (solarCalc): the largest non-inverter AC adds 2 × its running power while it starts (A\'s own note says the starting current is 3–5 × the running current for seconds); no source in A', { min: 1, max: 6 }),
  'pv.copLimits': R([0.5, 1.2], '× EER', 'estimate', 'A (solarCalc and seasonKwh): the efficiency correction for outdoor temperature is kept between 0.5 and 1.2 × the rated EER; no source in A'),
};
