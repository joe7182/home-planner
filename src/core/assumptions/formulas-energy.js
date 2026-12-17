// Formulas of the 'energy' result areas (Phase 3a): Sun, Glass & upgrades, Solar PV. Same shape as formulas.js:
// id → { expr, ref }. The text says what the code does (src/core/calc/windowGain.js, cooling.js, pv.js and
// src/core/results/{sun,upgrades,pv}.js), not more.
const F = (expr, ref) => ({ expr, ref });

const WIN = 'old tool A window-gain model with B\'s light-well ray cast (src/core/calc/windowGain.js); clear sky: ASHRAE Handbook—Fundamentals A/B/C on the 21st of each month; sun position: NOAA (Spencer 1971)';
const A_PV = 'old tool A solarCalc / sizePV (src/core/calc/pv.js)';
export const FORMULAS = {
  // ---------- Sun ----------
  'sun.window.day': F('E_day = Σ over the 288 five-minute steps of the 21st (sun above the horizon) of A_glass · SHGC_eff · [DNI · cosθ · F_lit · f(θ) + f_d · (DHI · Y(θ) · F_sky + GHI · ρ_ground · 0.5 · [not in a light well])] · (1/12 h);  A_glass = w · h · frame fraction;  DNI = cn · A · exp(−B / sin β), DHI = C · DNI;  F_lit = part of the glass not shaded by the reveal, 0 when the light well blocks the sun', WIN),
  'sun.window.peak': F('q_max = largest instantaneous value of the same sum over the 5-minute steps of the day (W)', WIN),
  'sun.window.hours': F('hours = (number of 5-minute steps in which direct sun reaches the glass: in front of the facade, not fully shaded by the reveal, not blocked by the light well) / 12;  first – last = clock time of the first and last such step (local standard time, no daylight saving)', WIN),
  'sun.window.year': F('E_year = Σ over the 12 months of E_day(21st of the month) · days in the month / 1000', 'old tool A windowGainYear (src/core/calc/windowGain.js windowYear)'),
  'sun.window.season': F('E_season = Σ over the cooling months (May–September) of E_day(21st of the month) · days in the month / 1000', 'same daily values as E_year; months as in the cooling calculation'),
  'sun.room.day': F('E_room = Σ windows of the room of E_day (21st of the month)', 'sum of the window values above'),
  'sun.room.year': F('E_room,year = Σ windows of the room of E_year', 'sum of the window values above'),
  'sun.room.season': F('E_room,season = Σ windows of the room of E_season', 'sum of the window values above'),
  'sun.room.peakHour': F('q_room = max over the hours h of Σ windows of the hourly mean gain at h (21 June)', 'hourly means of the window model above'),
  'sun.room.perFloor': F('e = E_room(21 June) / floor area;  above 0.3 kWh/m² "medium", above 0.5 kWh/m² "high" (rule of thumb of old tool A)', 'old tool A sun tab; the two limits have no source'),
  'sun.room.glassRatio': F('glass ratio = Σ window opening area (w · h) / floor area', 'your plan'),
  // ---------- Glass guide and upgrades ----------
  'glass.guide.solar': F('q_sun = SHGC · I  (W through 1 m² of glass, one fixed sun intensity I, for comparison only)', 'old tool A glass guide'),
  'glass.guide.conduction': F('q_cond = U · (T_db − T_in)  (W through 1 m² of window at the design temperature difference)', 'conduction through glazing, ASHRAE Handbook—Fundamentals'),
  'glass.table': F('value read from the glazing data table (no calculation)', 'old tool A glazing table'),
  'glass.film.vlt': F('VLT = share of visible light the film lets through (data table)', 'old tool A film table'),
  'upgrade.peak': F('Q_house\' = Σ room peaks with one choice changed (same plan, same method and values as the cooling tab; each room at its own peak hour)', 'cooling calculation (src/core/calc/cooling.js evalHouse) run again with the changed choice'),
  'upgrade.saving': F('ΔQ = Q_house − Q_house\';  range: both sides with every estimate input at the end of its spread that lowers (raises) today\'s total, the same direction for the changed house', 'difference of two cooling calculations; spreads: cooling.sensitivity'),
  'upgrade.savingPct': F('ΔQ / Q_house · 100', 'difference of two cooling calculations'),
  'upgrade.acBtu': F('Σ cooled rooms of the AC size chosen for the room\'s new peak (same AC rule as the cooling tab)', 'old tool A rule, v3 tolerance (see AC selection)'),
  // ---------- Solar PV ----------
  'pv.psh.pvgis': F('PSH_m = H_i,m = long-term mean daily irradiation on the panel plane (tilt = round |latitude|, facing the equator) in month m, kWh/m²/day = peak sun hours', 'PVGIS 5.3 (EC JRC), MRcalc, embedded at build time'),
  'pv.psh.clearSky': F('PSH_m = clear-sky irradiation on the panel plane (21st of the month, cn = 1, ground reflectance 0.2) · sky factor (Apr–Oct summer, Nov–Mar winter)', 'old tool A tiltedPSH; ASHRAE clear sky; the sky factors are estimates'),
  'pv.loadsEnergy': F('E_other,day = Σ W · n · h · (1 − night share) / 1000;  E_other,night = Σ W · n · h · night share / 1000  (kWh/day, same in summer and winter)', A_PV),
  'pv.acEnergy': F('E_AC = Σ cooled rooms Σ hours h of the room\'s AC hours that the chosen mode covers of min(Q_room(July, h), capacity) / COP(h) · use factor / 1000;  COP(h) = EER · clamp(1 − derate · (T_o(h) − 35), limits) · (inverter gain if inverter);  day = hours 7–17, the rest is night', A_PV + '; room loads and AC sizes from the cooling tab'),
  'pv.dailyEnergy': F('summer (July): E = E_other + E_AC;  winter (December): E = E_other (no AC)', A_PV),
  'pv.peakLoad': F('P_peak = Σ electric power of the ACs on solar · (diversity if more than 2 ACs) + other-loads share · Σ W · n of the other loads', A_PV),
  'pv.surge': F('P_surge = P_peak + start factor · largest AC electric power (non-inverter ACs only)', A_PV),
  'pv.kwp': F('kWp = max(summer, winter) of (E_day + E_night / η_charge) / (PSH · PR);  summer = July, winter = December', A_PV + '; PR per month from the stated losses (pv.performanceRatio.v3)'),
  'pv.panels': F('panels = ⌈kWp · 1000 / W_p⌉ (at least 1);  installed kWp = panels · W_p / 1000', A_PV),
  'pv.kwpInstalled': F('installed kWp = panels · W_p / 1000', 'old tool A solarCalc / sizePV (src/core/calc/pv.js)'),
  'pv.loss': F('value used as it is in the performance ratio or the battery sizing (see its source and status)', 'registry row'),
  'pv.battery': F('batteries = ⌈max(E_night summer, E_night winter) · days / (DoD · η_inverter) / kWh per battery⌉ (12 V batteries in sets of 4)', A_PV),
  'pv.inverter': F('smallest standard size S with S ≥ oversize · P_peak and 2 · S ≥ P_surge;  if none: n × 15 kW with n = ⌈max(oversize · P_peak / 15 kW, P_surge / 30 kW)⌉', A_PV),
  'pv.area': F('roof area = panels · area of one panel · spacing factor (rows and walkways)', A_PV),
  'pv.genAmps': F('I = ⌈P_peak / (V · power factor)⌉  (generator amperes for the same peak, for comparison)', A_PV),
  'pv.month': F('E_m = installed kWp · PSH_m · PR_m · days in month m', A_PV + '; PR_m from the stated losses'),
  'pv.year': F('E_year = Σ_m installed kWp · PSH_m · PR_m · days in month m', A_PV + '; PR_m from the stated losses'),
  'pv.roofFree': F('roof over rooms = Σ floor area of the rooms not covered by a floor above (open courts and light wells not counted)', 'your plan (same roof areas as the cooling tab)'),
};
