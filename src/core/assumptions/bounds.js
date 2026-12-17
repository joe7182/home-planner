// Allowed input ranges for registry numbers that had none (Phase 3b, reviewer: refuse out-of-range values, never fall
// back silently). These are the limits the validator accepts for a user's value: physically plausible bounds chosen
// by the tool, NOT reference values (the reference value and its source stay in the row). Rows that already carry
// min/max keep theirs. A test checks that every numeric row has a range that contains its default.
export const BOUNDS = {
  'sun.groundViewVertical': [0, 1], 'sun.step.min': [1, 60], 'sun.designDay': [1, 28], 'glass.diffuseFactor': [0.5, 1],
  'glass.filmRefShgc': [0.5, 0.95], 'well.groundReflection': [0, 1],
  'cooling.Tin': [18, 30], 'cooling.indoorRH': [0.3, 0.7], 'cooling.ho': [5, 40], 'cooling.roofLongwave': [0, 10],
  'cooling.doorU': [0.5, 7], 'cooling.doorAlpha': [0.1, 1], 'cooling.interiorDoorU': [0.5, 7], 'cooling.slabU': [0.2, 5],
  'cooling.partyFactor': [0, 1], 'cooling.unconditionedFactor': [0, 1], 'cooling.stairsFactor': [0, 1], 'cooling.openShare': [0, 1],
  'cooling.achInner': [0, 2], 'cooling.air.rhoCp': [1000, 1300], 'cooling.air.hfg': [2.3e6, 2.6e6], 'cooling.slabThickness': [0.08, 0.4],
  'psy.patm': [80, 105],
  'ac.minLoad': [0, 2000], 'ac.eer': [1.5, 7], 'ac.eerDerate': [0, 0.05], 'ac.powerFactor': [0.6, 1],
  'energy.daysPerMonth': [28, 31], 'energy.useFactor': [0.2, 1], 'energy.inverterGain': [1, 2],
  'pv.skySummer': [0.3, 1], 'pv.skyWinter': [0.3, 1], 'pv.batteryChargeEff': [0.7, 1], 'pv.inverterEff': [0.7, 1],
  'pv.inverterOversize': [1, 2], 'pv.panelArea': [1, 4], 'pv.roofSpacing': [1, 3], 'pv.panelWp': [50, 1000], 'pv.bank12V': [1, 16],
  'qty.cementDensity': [1200, 1600], 'qty.bag': [20, 60], 'qty.dryFactorMortar': [1.1, 1.6], 'qty.dryFactorConcrete': [1.3, 1.7],
  'qty.wasteUnits': [0, 0.3], 'qty.wasteMortar': [0, 0.4], 'qty.tileWaste': [0, 0.3], 'qty.rebarPerM3': [30, 250],
  'qty.parapetHeight': [0, 2], 'qty.railHeight': [0.8, 1.5], 'qty.fenceFront': [0, 4], 'qty.fenceSide': [0, 5],
  'site.wfr': [5, 50], 'checks.jalsaFactor': [0.3, 1], 'checks.partySetback': [0, 5], 'checks.voidOverlap': [0, 5], 'checks.areaTolerance': [0, 0.01], 'gen.v3.growCap': [1, 5], 'gen.v3.shaftSlack': [0, 5], 'checks.minWindowWall': [0.5, 3],
  'gen.grid': [0.05, 0.5], 'gen.wallH': [2.4, 4.5], 'stair.riser': [0.12, 0.2], 'stair.tread': [0.22, 0.35], 'wall.overlapSnap': [0, 0.3],
  'elec.strip.minWidth': [0, 3], 'elec.circuit.socketA': [10, 32], 'elec.demand.lighting': [0.3, 1], 'elec.demand.heatersStorage': [0.5, 1], 'elec.demand.ac': [0.5, 1],
};
