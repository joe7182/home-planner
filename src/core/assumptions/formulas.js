// Formula registry: every trace's formulaId has a row here (tested): the formula as written in the trace panel, the
// method it belongs to and where it comes from. The words around it (title, explanation) are in the dictionaries
// under 'formula.<id>' so they can be shown in Arabic and English. Symbols are language-neutral.
const F = (expr, ref) => ({ expr, ref });

const COOLING_METHOD = 'simplified hourly method using the ASHRAE daily-range profile and sol-air temperature; walls and roof by EN ISO 13786';
const CORE = {
  // ---------- cooling ----------
  'cooling.house': F('Σ room peaks (each room at its own hour; the house peak at one hour is ≤ this sum)', COOLING_METHOD),
  'cooling.unit.peak': F('Q = max over months May–Sep and hours 0–23 of (Q_roof + Q_walls + Q_sun + Q_glass + Q_neighbours + Q_air + Q_people + Q_inner + Q_latent)', COOLING_METHOD),
  'cooling.roof': F('Q_roof(h) = A_roof · q(h);  q from the EN ISO 13786 transfer matrix of the roof layers driven by T_sa(h) = T_o(h) + α_r · I_h(h) / h_o − ΔR_lw', 'EN ISO 13786:2017 (periodic thermal transmittance); sol-air temperature: ASHRAE Handbook—Fundamentals'),
  'cooling.walls': F('Q_walls(h) = Σ A_net · q(h) (EN ISO 13786, T_sa = T_o + α_w · I(h) / h_o)  +  Σ U_door · A_door · (T_o + α_door · I / h_o − T_in)', 'EN ISO 13786:2017; sol-air temperature: ASHRAE Handbook—Fundamentals'),
  'cooling.sun': F('Q_sun(h) = Σ windows RTS(G_glass) · SHGC_eff;  G_glass = beam (angle factor, reveal shade) + diffuse sky + ground, through glass area = opening × frame fraction', 'ASHRAE Handbook—Fundamentals, radiant time series (RTS), solar part'),
  'cooling.glass': F('Q_glass(h) = U_g · A_window · (T_o(h) − T_in)', 'conduction through glazing, ASHRAE Handbook—Fundamentals'),
  'cooling.neigh': F('Q(h) = Σ U · A · k · (T_o(h) − T_in) over party walls, walls/doors to unconditioned rooms  +  U_slab · A_exposed slab · (T_o(h) − T_in)', 'old tool A method (factor k per neighbour type)'),
  'cooling.air': F('Q_air(h) = ρc_p · (ACH · A · H / 3600) · (T_o(h) − T_in)', 'sensible air leakage, ASHRAE Handbook—Fundamentals'),
  'cooling.people': F('Q_people = n · q_sensible per person', 'ASHRAE Handbook—Fundamentals, heat gain from occupants'),
  'cooling.inner': F('Q_inner = lighting W/m² · A + equipment W', 'internal gains, ASHRAE Handbook—Fundamentals'),
  'cooling.lat': F('Q_latent = (ACH · A · H / 3600) · 1.2 · h_fg · max(0, W_o − W_i) + n · q_latent + equipment latent', 'latent load, ASHRAE Handbook—Fundamentals'),
  'cooling.outdoor': F('T_o(h) = T_db + month offset − DR · f(h);  f(h) = ASHRAE fraction of daily range', 'ASHRAE Handbook—Fundamentals 2009, Ch. 14, Table 6'),
  'cooling.peakRange': F('low / high = peak with each estimate input at the low / high end of its spread, all together', 'v3 sensitivity run (docs/worked-examples/thermal.md T11)'),
  'cooling.shgcEff': F('SHGC_eff = SHGC_glass · film ratio · IAC_curtain · F_shutter;  film ratio = SHGC_film / 0.82 (single glass) or 1 − 0.85 (1 − SHGC_film / 0.82) (double)', 'old tool A rule'),
  'thermal.U': F('U = 1 / (R_se + Σ d / λ + R_si)', 'EN ISO 6946; surface resistances as given in BRE BR 443 (2019)'),
  'thermal.dynamic': F('decrement factor f = |Y_12| / U, time lag φ = arg(Y_12) / ω, from the layer transfer matrices at a 24 h period', 'EN ISO 13786:2017'),
  // ---------- AC ----------
  'ac.select': F('need = max(Q, Q_sensible / SHR, minimum) · (1 + design margin);  nominal = need / capacity factor · 3.412;  smallest standard size ≥ nominal · (1 − tolerance)', 'old tool A rule, v3 tolerance 0 (≥ 100 %)'),
  // ---------- PV ----------
  'pv.performanceRatio': F('PR = single estimate (temperature, dust and wiring together)', 'old tool A default'),
  'pv.performanceRatio.v3': F('PR(month) = (1 − system loss) · (1 − extra dust) · (1 + γ · (T_2m + ΔT_cell − 25))', 'PVGIS system loss default; γ and ΔT_cell typical module values (estimates)'),
  // ---------- electrical ----------
  'elec.outdoorLighting': F('n = Σ max(1, round(wall length / spacing)) over the house walls of the space (walls of 1 m or more); W = n · watts of one light', 'convention of this tool for open-air spaces; none in the pool zones (BS 7671 Section 702) — verify'),
  'elec.roomLighting': F('Φ = E · A;  downlights n = ⌈Φ / (Φ_lamp · UF · MF)⌉, or strip lumens = length · lm/m · UF · MF;  W = lamp watts of the chosen layout', 'lumen method (CIBSE / SLL Code for Lighting); illuminance E from EN 12464-1 — verify'),
  'elec.ac.fromCooling': F('AC current = electric power of the unit chosen by the cooling calculation / (V · power factor)', 'from the cooling calculation of the same room'),
  'elec.ac.byArea': F('AC size and current from the floor-area table', 'old tool B table'),
  'elec.cable': F('I_n = breaker for I_b;  smallest cable with I_z · C_a · C_g ≥ I_n, and voltage drop at I_n to the farthest point ≤ limit', 'BS 7671:2018 Appendix 4 (Tables 4D1A/4D1B, 4B1, 4C1, 4Ab) — verify against the printed tables'),
  'elec.Ca·Cg': F('derating = C_a (ambient temperature) · C_g (grouping)', 'BS 7671:2018 Tables 4B1 and 4C1 — verify'),
  'elec.maxDemand': F('I_design = Σ load groups after the Table A2 diversity (lighting, sockets, water heaters, cooker; AC at 100 %) · extra factor', 'IET On-Site Guide, Appendix A, Table A2 (household) — verify'),
  'elec.mainCable': F('main cable: as a circuit cable, sized for the main breaker I_n over the board-to-meter length', 'BS 7671:2018 Appendix 4 — verify'),
  // ---------- quantities ----------
  'qty.bricks_or_blocks': F('units = Σ wall area · units per m² · (1 + waste)', 'old tools A and B'),
  'qty.cement_bags_50kg': F('bags = (mortar + plaster + concrete cement, m³ dry) · cement density / bag mass', 'old tools A and B'),
  'qty.sand': F('sand = mortar sand + plaster sand + concrete sand (dry volume, by mix ratio)', 'old tools A and B'),
  'qty.gravel': F('gravel = concrete volume · dry factor · gravel share of the 1:2:4 mix', 'old tools A and B'),
  'qty.rebar': F('rebar = concrete volume · kg per m³', 'old tool B rule of thumb'),
  'qty.floor_tiles': F('tiles = slab area · (1 + waste)', 'old tools A and B'),
  'qty.paint_interior_incl_ceilings': F('paint inside = inside wall faces − openings + ceilings', 'old tools A and B'),
  'qty.paint_exterior': F('paint outside = outside wall faces − openings', 'old tools A and B'),
  'qty.doors': F('count of doors', 'your plan'),
  'qty.windows_area': F('Σ window width · height', 'your plan'),
  'qty.concrete': F('concrete = (slab area + roof area) · slab thickness', 'old tools A and B'),
};

/** Is there a row for this formulaId? */
import { FORMULAS as ENERGY } from './formulas-energy.js';
import { FORMULAS as BUILD } from './formulas-build.js';
import { FORMULAS as AMPERE } from './formulas-ampere.js';
for (const part of [ENERGY, BUILD]) for (const k of Object.keys(part)) if (k in CORE) throw new Error('formula defined twice: ' + k);
export const FORMULAS = { ...CORE, ...ENERGY, ...BUILD, ...AMPERE };
export const hasFormula = (id) => Object.prototype.hasOwnProperty.call(FORMULAS, id);
