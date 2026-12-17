// Formulas of the Phase 13 ampere / three-source planner (src/core/calc/ampere.js, src/core/results/ampere.js). Same
// shape as formulas.js: id → { expr, ref }. The text says what the code does, not more.
const F = (expr, ref) => ({ expr, ref });
const AMP = 'arithmetic of this tool on the ACs of the cooling tab and the appliance list of the Solar PV tab (src/core/calc/ampere.js)';
export const FORMULAS = {
  'amp.run': F('I_run = Σ_AC on the line P_AC / (V · PF) + d_other · Σ_i W_i · n_i / (V · PF) over the appliances i;  P_AC = electric input of the room\'s AC at the design condition (cooling tab)', AMP),
  'amp.start': F('I_start = I_run + (k_start − 1) · I of the largest fixed-speed AC on the line (inverter ACs: no extra)', AMP),
  'amp.subscribe': F('amperes to ask for = ⌈I_run⌉', AMP),
  'amp.day.load': F('E = Σ_h (Σ_AC P_h + Σ_i W_i · n_i · hours of i spread over the day or night hours) / 1000;  P_h = cooling load of the room in hour h (at most the unit\'s capacity) / COP_h on the July design day', AMP),
  'amp.day.source': F('each hour h: grid on → the whole house from solar, then the grid; a cut → only the backup line, from solar, then the battery, then the generator up to I_sub · V · PF, the rest off.  E_x = Σ_h of part x / 1000', AMP),
};
