// Registry rows of the 'build' result areas (Phase 3a). Same row shape as registry.js: R(value, unit, status, source, {min, max}).
const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });
export const ROWS = {
  // Quantities: plausible spread of each estimate input of the take-off, used only to show each quantity (and its cost)
  // as a range. None of these spreads comes from a standard: they are the tool's estimates, shown as such.
  'qty.sensitivity': R({
    'qty.wasteUnits': [0.03, 0.10], 'qty.wasteMortar': [0.05, 0.20], 'qty.tileWaste': [0.05, 0.12], 'qty.rebarPerM3': [70, 120],
    'qty.dryFactorMortar': [1.27, 1.35], 'qty.dryFactorConcrete': [1.52, 1.57], 'qty.cementDensity': [1400, 1500], 'qty.hollowMortarShare': [0.3, 0.7],
  }, 'per input [low, high]', 'estimate',
  'v3: plausible spread of each estimate input of the take-off, used only to show each quantity as a range. Waste: careful to careless site work; rebar: light to heavy slab reinforcement (the real figure comes from the structural design); dry-volume factors: the spread of the common site-estimating rules (mortar about 1.27–1.35, concrete 1.52–1.57); cement bulk density: loose cement; hollow-block mortar share: thin to full bed. No standard cited: the spreads themselves are estimates'),
};
