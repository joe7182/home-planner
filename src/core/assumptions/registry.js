// Assumptions registry: every number the calculations use that is not a user input or a physical constant.
// status:  referenced  – a citation is given (source); `verify:true` means the source is a paid standard whose table we
//                        could not re-read here: the value must be checked against the named table (docs/to-verify.md).
//          estimate    – no source; an engineering estimate, shown as such in the trace.
//          design-rule – a choice of this tool (or of A/B) that is not a measured quantity.
// A project stores only overrides ({key: value}); `use()` resolves them.

import { CHECK_ROWS } from './rows/checks.js';
import { ELEC_ROWS } from './rows/electrical.js';
import { SIMPLE_ROWS } from './rows/simple.js';
import { ROWS as AMP_ROWS } from './rows/ampere.js';

const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });

const CORE = {
  // ---------- sun and sky ----------
  'sun.position.method': R('NOAA / Spencer (1971) series', '-', 'referenced', 'NOAA GML "General Solar Position Calculations" (Spencer 1971 Fourier series for declination and equation of time); same code in A and B'),
  'sun.ashrae.ABC': R([[1230, .142, .058], [1215, .144, .060], [1186, .156, .071], [1136, .180, .097], [1104, .196, .121], [1088, .205, .134], [1085, .207, .136], [1107, .201, .122], [1151, .177, .092], [1192, .160, .073], [1221, .149, .063], [1233, .142, .057]],
    'W/m², -, -', 'referenced', 'ASHRAE Handbook—Fundamentals 1985/1989, Ch. 27 Fenestration, Table 1 (A, B, C on the 21st of each month; Threlkeld & Jordan clear sky); copied from A', { verify: true }),
  'sun.clearness': R(0.9, '-', 'estimate', 'A default. ASHRAE clearness number; 1.0 = standard clear sky. Dust/haze in Iraq and the Gulf lowers it; no local measurement used', { min: 0.6, max: 1.15 }),
  'sun.albedo': R(0.2, '-', 'estimate', 'A default; typical value for dry soil / concrete paving (common textbook value, not a local measurement)', { min: 0, max: 0.6 }),
  'sun.groundViewVertical': R(0.5, '-', 'referenced', 'View factor of a vertical surface to an infinite flat ground = (1−cos 90°)/2 = 0.5 (isotropic model; e.g. Duffie & Beckman, Solar Engineering of Thermal Processes, eq. 2.15.1)'),
  'sun.Y.vertical': R('Y = max(0.45, 0.55 + 0.437 cosθ + 0.313 cos²θ)', '-', 'referenced', 'ASHRAE Handbook—Fundamentals 2009, Ch. 14 (sky diffuse on a vertical surface relative to horizontal; Machler & Iqbal 1985); copied from A', { verify: true }),
  'sun.step.min': R(5, 'min', 'design-rule', 'A and B: sun position sampled every 5 minutes'),
  'sun.designDay': R(21, 'day of month', 'design-rule', 'A and B (and the ASHRAE A/B/C table): the 21st of each month represents it'),

  // ---------- glazing ----------
  'glass.angular': R([[0, 1], [40, .96], [50, .91], [60, .83], [70, .64], [80, .33], [90, 0]], '° → SHGC(θ)/SHGC(0)', 'estimate',
    'A table, no source given in A. Shape is close to clear single glazing angular data, but not taken from a cited table'),
  'glass.diffuseFactor': R(0.86, '-', 'estimate', 'A constant (DIFF_FACTOR), no source in A. v3 test computes the hemispherical average of glass.angular, 2∫f(θ)sinθcosθdθ = 0.855 (tests/unit/sun.test.js), so 0.86 agrees with A\'s own table to 0.005'),
  'glass.frameFraction': R(0.8, '-', 'estimate', 'A default: glass area = 80 % of the opening (frame takes 20 %)', { min: 0.5, max: 1 }),
  'glass.revealDepth': R('half the wall thickness', 'm', 'design-rule', 'A: the glass sits in the middle of the wall, so the reveal that shades it is t/2'),
  'glass.filmRefShgc': R(0.82, '-', 'design-rule', 'A: film SHGC values are given for single clear 6 mm glass (SHGC 0.82); a film scales a glass by film SHGC ÷ 0.82'),
  'glass.filmOnDouble': R(0.85, '-', 'estimate', 'A: on double glazing a film keeps only 85 % of its effect (ratio = 1 − 0.85 (1 − film/0.82)); no source in A', { min: 0.5, max: 1 }),
  'glass.shutterFactor': R(0.2, '-', 'estimate', 'A: outside shutters / louvres closed in sun hours let 20 % of the solar gain through; no source in A', { min: 0.05, max: 0.6 }),

  // ---------- light well ----------
  'well.wallsToRoof': R(true, '-', 'design-rule', 'B (shaftBlocker): the walls of a light well rise to the top of the building'),
  'well.groundReflection': R(0, '-', 'design-rule', 'A: no ground-reflected light reaches a window that faces a light well'),

  // ---------- cooling: outdoor design conditions ----------
  'cooling.months': R([5, 6, 7, 8, 9], 'month', 'design-rule', 'A: May–September evaluated; peak taken over these months'),
  'cooling.monthOffset': R({ 5: -5, 6: -1.5, 7: 0, 8: -0.5, 9: -3.5 }, 'K vs July design dry bulb', 'estimate', 'A (MOFF), no source given in A'),
  'cooling.dailyRange.profile': R([0.87, 0.92, 0.96, 0.99, 1.00, 0.98, 0.93, 0.84, 0.71, 0.56, 0.39, 0.23, 0.11, 0.03, 0.00, 0.03, 0.10, 0.21, 0.34, 0.47, 0.58, 0.68, 0.76, 0.82], 'fraction of daily range below the peak, hours 0–23 (A index)', 'referenced',
    'ASHRAE Handbook—Fundamentals 2009, Ch. 14, Table 6 "Fraction of daily temperature range" (peak at 15:00); copied from A', { verify: true }),
  'cooling.Tin': R(24, '°C', 'design-rule', 'A default indoor design temperature'),
  'cooling.indoorRH': R(0.5, '-', 'design-rule', 'A: indoor design relative humidity 50 %'),
  'cooling.ho': R(17, 'W/m²K', 'referenced', 'ASHRAE Handbook—Fundamentals 2009, Ch. 18, sol-air temperature: h_o = 17 W/m²K (≈ 3.4 m/s wind); A uses /17', { verify: true }),
  'cooling.roofLongwave': R(3.9, 'K', 'referenced', 'ASHRAE Handbook—Fundamentals 2009, Ch. 18: εΔR/h_o = 3.9 K for horizontal surfaces, 0 for vertical; A uses −3.9 on roofs', { verify: true }),
  'cooling.wallAlpha': R(0.6, '-', 'estimate', 'A default solar absorptance of the outside wall (medium colour)', { min: 0.2, max: 0.95 }),
  'cooling.roofAlpha': R(0.75, '-', 'estimate', 'A default solar absorptance of the roof surface', { min: 0.2, max: 0.95 }),
  'cooling.doorU': R(3, 'W/m²K', 'estimate', 'A: U of an outside door (wood/metal), no source in A'),
  'cooling.doorAlpha': R(0.6, '-', 'estimate', 'A: absorptance of an outside door'),
  'cooling.interiorDoorU': R(2.5, 'W/m²K', 'estimate', 'A: U of an inside door to an unconditioned space'),
  'cooling.slabU': R(2.5, 'W/m²K', 'estimate', 'A: U of a floor/ceiling slab to an unconditioned or outside space below/above'),
  'cooling.partyFactor': R(0.3, '-', 'estimate', 'A: a party wall (shared with the neighbour\'s house, no window) gets 30 % of the outdoor–indoor difference; no source in A. Estimate: about 0 when the neighbour\'s room behind it is cooled, about the uncooled-room factor when it is not, up to 1 when the neighbour\'s plot is empty. Change it per project when the neighbour is known'),
  'cooling.unconditionedFactor': R(0.5, '-', 'estimate', 'A: an uncooled room next to a cooled one (kinds bath, corridor, lobby, service, garage by use.defaults, or a room you set to not cooled) is taken at T_in + 0.5 (T_o − T_in); no source in A. Cross-checks, not the source of 0.5: ASHRAE Handbook—Fundamentals 2017, Ch. 18, §6.5 "Heat gain through interior surfaces" (eq. 32): when nothing is known except that the adjacent space is of conventional construction, has no heat sources and no significant solar gain, t_b − t_i = (t_o − t_i) − 2.8 K (5 °F), i.e. k ≈ 0.89 at a 25 K difference (higher than 0.5). EN ISO 13789:2017 adjustment factor b = H_ue/(H_iu + H_ue) (formula as quoted by Nepomuceno et al., Buildings 12(2):146, 2022, eq. 11; the standard itself not re-read here), worked for the uncooled rooms of the 10×20 m Basra simple-mode plan with air temperatures only (no sun), gives about 0.0–0.4 for ground-floor baths and corridors with no outside wall and 0.5–1.0 for first-floor rooms under the roof. 0.5 lies between: it can be high for an inner room and low for a room under the roof'),
  'cooling.stairsFactor': R(0.6, '-', 'estimate', 'A: the stair well gets 60 % of the outdoor–indoor difference (above the uncooled-room factor: the stair well rises to the roof and warm air collects in it); no source in A'),
  'cooling.openShare': R(0.5, '-', 'estimate', 'A (OPEN_SHARE): a room joined by a doorless opening takes 50 % of the open neighbour\'s load'),
  'cooling.ach': R(0.6, '1/h', 'estimate', 'A default air changes per hour for rooms with an outside door or window', { min: 0.2, max: 2 }),
  'cooling.achInner': R(0.1, '1/h', 'estimate', 'A: air changes per hour for rooms without outside openings'),
  'cooling.rts.solar': R([.53, .17, .08, .05, .04, .03, .02, .02, .01, .01, .01, .01, .01, .01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], '-', 'referenced',
    'ASHRAE Handbook—Fundamentals 2009, Ch. 18, Table 20 solar radiant time series (medium-weight construction); copied from A', { verify: true }),
  'cooling.air.rhoCp': R(1206, 'J/m³K', 'referenced', 'ρ·cp of air ≈ 1.2 kg/m³ × 1005 J/kgK (standard air)'),
  'cooling.air.hfg': R(2454000, 'J/kg', 'referenced', 'latent heat of vaporisation of water at about 20 °C, 2.454 MJ/kg (steam tables)'),
  'cooling.slabThickness': R(0.10, 'm', 'design-rule', 'A/B slab thickness (A slabT 10 cm, B max(0.08, slabT)); used only to reproduce A and B. v3 takes the slab from the chosen roof construction'),
  'psy.pws': R('0.61094·exp(17.625T/(T+243.04)) kPa', '-', 'referenced', 'Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601 (Magnus form over water); copied from A'),
  'psy.W.fromWB': R('ASHRAE psychrometric equation for W from dry and wet bulb', '-', 'referenced', 'ASHRAE Handbook—Fundamentals 2009, Ch. 1, eq. 35 (SI); copied from A', { verify: true }),
  'psy.patm': R(101.325, 'kPa', 'design-rule', 'sea-level pressure; altitude of the city ignored (A and B)'),

  // ---------- room use defaults (A USE_DEF) ----------
  'use.defaults': R({
    bed: { occ: 2, ps: 70, pl: 45, lw: 5, eq: 150, eqL: 0, cond: true, hrs: [[0, 8], [14, 17], [21, 24]] },
    living: { occ: 4, ps: 75, pl: 55, lw: 6, eq: 350, eqL: 0, cond: true, hrs: [[10, 24]] },
    majlis: { occ: 6, ps: 75, pl: 55, lw: 8, eq: 200, eqL: 0, cond: true, hrs: [[17, 23]] },
    kitchen: { occ: 2, ps: 80, pl: 80, lw: 8, eq: 900, eqL: 300, cond: true, hrs: [[11, 15], [18, 21]] },
    office: { occ: 1, ps: 75, pl: 55, lw: 6, eq: 300, eqL: 0, cond: true, hrs: [[9, 18]] },
    bath: { occ: 0, ps: 75, pl: 55, lw: 4, eq: 0, eqL: 0, cond: false, hrs: [[7, 23]] },
    corridor: { occ: 0, ps: 75, pl: 55, lw: 4, eq: 0, eqL: 0, cond: false, hrs: [[10, 24]] },
    storage: { occ: 0, ps: 75, pl: 55, lw: 3, eq: 150, eqL: 0, cond: false, hrs: [[8, 20]] },
  }, 'occ persons, ps/pl W per person, lw W/m², eq/eqL W, hrs AC hours', 'estimate',
    'A USE_DEF. People sensible/latent per person are ASHRAE Handbook—Fundamentals Ch. 18 Table 1 activity values (verify the activity rows); occupancy, lighting, equipment and hours are estimates', { verifyPart: 'ps, pl' }),

  // ---------- AC selection and energy ----------
  'ac.sizes': R([9000, 12000, 18000, 24000, 30000, 36000], 'BTU/h', 'design-rule', 'A: common split-unit nominal sizes'),
  'ac.designMargin': R(0, '-', 'design-rule', 'v3: no hidden safety factor. An engineer may add a deliberate margin (e.g. 0.10 = +10 %) to the room load before the AC is chosen; it is shown in the trace', { min: 0, max: 0.5 }),
  'cooling.sensitivity': R({
    'cooling.roofAlpha': [0.6, 0.9], 'cooling.wallAlpha': [0.45, 0.75], 'cooling.ach': [0.3, 1.0],
    'mat.roofSoil.c': [800, 1200], 'mat.blockHollow20.R': [0.18, 0.72],
  }, 'per input [low, high]', 'estimate', 'v3: plausible spread of each estimate input, used only to show the peak load as a range. Roof/wall absorptance: clean light to dusty/medium surfaces; ach: tight to leaky; roof soil c: dry to moist soil; hollow block R: the conflict between S4 (0.18) and S1 (0.72), see docs/to-verify.md. The spreads themselves are estimates'),
  'city.estimateSpread': R({ Tdb: 2, DR: 3, WB: 1.5, radiusKm: 100 }, '°C / K / °C ± around the city value; km for measured neighbours', 'estimate', 'v3 (reviewer rule: an estimate city gets a wider cooling range). For a city whose station fails the station rule, the cooling range also varies the design dry bulb, daily range and wet bulb from the lowest to the highest of: the city value ± these half-widths, and the values of measured places in the table within radiusKm. The half-widths are about half the largest differences between measured stations less than 150 km apart in this dataset (dry bulb 4.5 K, daily range 8.4 K, wet bulb 2.6 K; docs/sources/cities.md)'),
  'ac.tolerance': R(0, '-', 'design-rule', 'v3 default: the selected unit must deliver at least 100 % of the load (reviewer decision). A accepted 95 % (−5 %)', { min: 0, max: 0.15 }),
  'ac.minLoad': R(300, 'W', 'design-rule', 'A: smallest load considered'),
  'ac.shr': R({ dry: 0.9, humid: 0.8 }, '-', 'estimate', 'A: sensible heat ratio of the unit (0.9 when outdoor air is drier than indoor, else 0.8)'),
  'ac.derate': R({ std: { from: 35, perK: 0.01 }, t3: { from: 46, perK: 0.01 }, floor: 0.5 }, '-', 'estimate', 'A: capacity falls 1 %/K above 35 °C (standard) or 46 °C (T3/inverter); not from a manufacturer table'),
  'ac.eer': R(3.0, 'W/W', 'estimate', 'A default EER at rating conditions; take it from the datasheet of the chosen unit (cooling capacity ÷ electric input at rating)', { min: 1.5, max: 6 }),
  'ac.eerDerate': R(0.02, '1/K above 35 °C', 'estimate', 'A: EER falls 2 %/K above 35 °C'),
  'supply.voltage': R(230, 'V', 'design-rule', 'IEC 60038 standard nominal low voltage 230 V. Used only when the project city has no country value (src/core/data/cities.js SUPPLY_VOLTAGE); change it to your network voltage', { min: 200, max: 250 }),
  'ac.powerFactor': R(0.9, '-', 'estimate', 'A: power factor for the current; from the datasheet (rated current = input power ÷ (V · PF))', { min: 0.5, max: 1 }),
  'energy.daysPerMonth': R(30.5, 'day', 'design-rule', 'A: days per cooling month'),
  'energy.useFactor': R(0.8, '-', 'estimate', 'A: share of the design-day hourly load that occurs on an average day'),
  'energy.inverterGain': R(1.25, '-', 'estimate', 'A: inverter units use 1/1.25 of the energy at part load'),

  // ---------- PV (A) ----------
  'pv.systemLoss': R(0.14, '-', 'referenced', 'PVGIS user manual (EC JRC), "Estimated system losses": default 14 % for losses in cables, power inverters, dirt on the modules. A general default, not measured for Iraq or the Gulf; PVGIS irradiation data itself contains no system loss', { min: 0.05, max: 0.3 }),
  'pv.soilingExtra': R(0.05, '-', 'estimate', 'v3: extra loss from desert dust beyond the ordinary dirt in the 14 %, with cleaning about every 2 weeks. No source found for Iraq; Gulf field studies vary widely with cleaning. Shown as a range', { min: 0, max: 0.3 }),
  'pv.tempCoeff': R(-0.0035, '1/K', 'estimate', 'v3: power temperature coefficient of crystalline modules, typical datasheet value; enter the datasheet value of the chosen panel', { min: -0.006, max: -0.002 }),
  'pv.cellRise': R(30, 'K', 'estimate', 'v3: energy-weighted cell temperature above the 24 h mean air temperature (daytime air above the daily mean, plus heating by sunlight; PVGIS manual: modules with poor ventilation run up to 15 °C hotter at 1000 W/m²). Shown as a range', { min: 10, max: 50 }),
  'pv.sensitivity': R({ 'pv.soilingExtra': [0.02, 0.15], 'pv.tempCoeff': [-0.0045, -0.003], 'pv.cellRise': [20, 40] }, 'per input [better, worse]… see note', 'estimate', 'v3: spread of each estimate PV loss, used only to show the panel count as a range (soiling: frequent to rare cleaning; coefficient: good to ordinary modules; cell rise: open rack to close to the roof)'),
  'pv.performanceRatio': R(0.75, '-', 'estimate', 'A default performance ratio (temperature, dust, wiring, inverter losses together)', { min: 0.5, max: 0.9 }),
  'pv.skySummer': R(0.85, '-', 'estimate', 'A: clear-sky → real-sky factor Apr–Oct. Used only for cities without PVGIS data'),
  'pv.skyWinter': R(0.65, '-', 'estimate', 'A: clear-sky → real-sky factor Nov–Mar. Used only for cities without PVGIS data'),
  'pv.batteryChargeEff': R(0.95, '-', 'estimate', 'A: energy used at night passes the battery (÷ 0.95)'),
  'pv.inverterEff': R(0.92, '-', 'estimate', 'A: battery nominal capacity ÷ (DoD × 0.92)'),
  'pv.inverterSizes': R([3, 5, 6, 8, 10, 12, 15, 20, 25, 30], 'kW', 'design-rule', 'A: common inverter sizes'),
  'pv.inverterOversize': R(1.25, '-', 'design-rule', 'A: inverter continuous rating ≥ 1.25 × peak load; surge ≤ 2 × rating'),
  'pv.panelArea': R(2.6, 'm²', 'estimate', 'A: one 550 W panel ≈ 2.28 × 1.13 m'),
  'pv.roofSpacing': R(1.35, '-', 'estimate', 'A: roof area per panel area including rows and walkways'),
  'pv.panelWp': R(550, 'Wp', 'design-rule', 'A default panel rating'),

  // ---------- quantities (A and B take-off) ----------
  'qty.cementDensity': R(1440, 'kg/m³', 'estimate', 'A and B: loose bulk density of cement used to convert m³ to bags; common site-estimating value, no standard cited'),
  'qty.bag': R(50, 'kg', 'design-rule', 'cement bag size sold in Iraq and the Gulf'),
  'qty.dryFactorMortar': R(1.33, '-', 'estimate', 'A and B: dry volume of mortar materials = 1.33 × wet volume (common site-estimating rule, no standard cited)'),
  'qty.dryFactorConcrete': R(1.54, '-', 'estimate', 'A and B: dry volume of concrete materials = 1.54 × wet volume (common site-estimating rule, no standard cited)'),
  'qty.concreteMix': R([1, 2, 4], 'cement:sand:gravel by volume', 'design-rule', 'A and B: nominal mix 1:2:4 for slabs (plain estimate; the structural mix is the engineer\'s choice)'),
  'qty.wasteUnits': R(0.05, '-', 'estimate', 'A and B default waste on bricks/blocks'),
  'qty.wasteMortar': R(0.10, '-', 'estimate', 'A and B default waste on mortar and plaster'),
  'qty.tileWaste': R(0.08, '-', 'estimate', 'B default floor tile waste'),
  'qty.rebarPerM3': R(90, 'kg/m³', 'estimate', 'B default rebar in slabs per m³ of concrete; the real figure comes from the structural design (not done by this tool)'),
  'qty.hollowMortarShare': R(0.5, '-', 'estimate', 'B: mortar of a hollow-unit wall = 50 % of a full bed (input hollowF, default 50 %); no source', { min: 0, max: 1 }),
  'qty.parapetHeight': R(1.0, 'm', 'design-rule', 'A default terrace/roof parapet height (B used 1.1 m); check the local building code'),
  'qty.railHeight': R(1.0, 'm', 'estimate', 'Void/stair railing height: tool B RAIL constant (3D drawing only), no source; not used in quantities yet; check the local building code'),
  'qty.fenceFront': R(1.8, 'm', 'design-rule', 'A default street fence height'),
  'qty.fenceSide': R(2.5, 'm', 'design-rule', 'A default side/back fence height'),
};
// checks/generator and electrical rows live in rows/ (merged below)

/** Resolve a key with the project's overrides. Throws on an unknown key (so no number can be used without a row). */
// Rows added in Phase 3a by the result areas, one file each (so parallel work never edits the same file).
import { ROWS as ENERGY_ROWS } from './registry-energy.js';
import { ROWS as BUILD_ROWS } from './registry-build.js';
function merge(...parts) {
  const out = {};
  for (const part of parts) for (const [k, v] of Object.entries(part)) { if (k in out) throw new Error('registry key defined twice: ' + k); out[k] = v; }
  return out;
}
import { BOUNDS } from './bounds.js';
export const REGISTRY = merge(CORE, CHECK_ROWS, ELEC_ROWS, ENERGY_ROWS, BUILD_ROWS, SIMPLE_ROWS, AMP_ROWS);
for (const [k, [min, max]] of Object.entries(BOUNDS)) { // allowed input ranges for rows that had none
  const r = REGISTRY[k]; if (!r) throw new Error('bounds for unknown registry key ' + k);
  if (r.min == null) r.min = min; if (r.max == null) r.max = max;
}

export function use(key, overrides = {}) {
  const row = REGISTRY[key]; if (!row) throw new Error('assumption not in registry: ' + key);
  const over = Object.prototype.hasOwnProperty.call(overrides, key);
  return { key, value: over ? overrides[key] : row.value, unit: row.unit, status: over ? 'user' : row.status, source: over ? 'changed by the user (default ' + JSON.stringify(row.value) + ')' : row.source, ...(row.verify && !over ? { verify: true } : {}) };
}

export const val = (key, overrides) => use(key, overrides).value;
