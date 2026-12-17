// Registry rows of the Phase 13 ampere / three-source planner. Same row shape as registry.js. No tariff, ampere price,
// grid-hour or generator-hour figure is built in: those are your inputs (project.ampere). What is here is how the
// tool counts, each with its status.
const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });

export const ROWS = {
  'amp.tier': R('bedrooms', 'basic | bedrooms | all', 'design-rule',
    'v3 (Phase 13): what the one-line answer puts on the generator line: the appliances of your Solar PV list plus the ACs of the bedrooms. "basic" = the appliances only; "all" = every AC too. Your choice in the Amperes tab replaces it'),
  'amp.acTogether': R(1, '× Σ running current of the ACs on the line', 'design-rule',
    'v3 (Phase 13): the ACs you put on the generator line are taken as running together (a July afternoon, compressors seldom stop). No diversity is taken off; the appliances get the diversity of the Solar PV tab (pv.otherDiversity)', { min: 0.5, max: 1 }),
  'amp.startFactor': R([2, 5], '× running current [low, high]', 'estimate',
    'v3 (Phase 13): current of a fixed-speed (non-inverter) AC while its compressor starts, for about a second, as a multiple of its running current. Low 2 = the design value of an earlier version of this tool (pv.acStartFactor); high 5 = the top of the 3–5 × its own note gives. Not from a datasheet: divide your unit\'s locked-rotor current (LRA) by its running current. Inverter ACs start slowly and are taken as 1 (no extra), also an estimate'),
  'amp.sensitivity': R({ 'ac.eer': [3.5, 2.5], 'ac.powerFactor': [0.95, 0.8] }, 'per input [better, worse]', 'estimate',
    'v3 (Phase 13): spread of the two estimates the running current rests on, used only to show the amperes as a range: AC efficiency at rating (EER) and power factor. A value you set yourself is used for both ends (no spread)'),
  'amp.gridHours': R(new Array(24).fill(0), 'grid on (1) or off (0), hour 0–23', 'design-rule',
    'v3 (Phase 13): no grid hours are built in. They differ by city, district and season and are not published as a figure this tool can cite. Until you tick your own hours in the Amperes tab, the day is drawn with the grid off all day (the worst case)'),
  'amp.generatorCountries': R(['IQ'], 'country codes', 'design-rule',
    'v3 (pre-release fixes): countries where a neighbourhood generator that sells amperes by the month is the usual backup when the national grid is cut. Only Iraq by default. Elsewhere (the Gulf cities) the Amperes tab has no generator: it shows the grid and your panels, with the grid on all day until you tick your own hours'),
  'amp.genRuns': R('grid-off', 'when the generator runs', 'design-rule',
    'v3 (Phase 13): the neighbourhood generator is taken to run in every hour the grid is off, unless you tick its hours yourself'),
  'amp.backupLine': R('one-line', 'how the backup is wired', 'design-rule',
    'v3 (Phase 13): in a cut only the backup line runs (the tier you chose); the solar inverter and the generator feed that same line, solar first, then the battery, then the generator. The battery charges from spare solar only and is used only in cuts. Grid on: the whole house runs'),
  'amp.julyDays': R(31, 'day', 'design-rule', 'v3 (Phase 13): days in July. Money is shown for one month like the July design day, never for a year', { min: 1, max: 31 }),
};
