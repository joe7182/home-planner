// Formulas of the 'build' result areas (Phase 3a). Same shape as formulas.js: id → { expr, ref }.
const F = (expr, ref) => ({ expr, ref });
export const FORMULAS = {
  // ---------- measured on the plan (quantities, electrical, checks) ----------
  'plan.measure': F('measured on your plan: areas of the room polygons (shoelace formula), lengths of the wall runs, wall faces = run length × storey height − openings', 'your plan'),
  // ---------- quantities: cost ----------
  'qty.cost': F('cost = quantity × your unit price', 'your prices (no price is built into the tool)'),
  'qty.costTotal': F('total = Σ cost of the items you priced (items without a price are left out)', 'your prices'),
  'qty.range': F('low / high = the same take-off with every estimate input at the low / high end of its stated spread, all together (inputs you changed stay as you set them)', 'v3 sensitivity run'),
  'qty.costPerM2': F('cost per m² = total ÷ floor area of all floors (rooms and stairs)', 'your prices; floor area from your plan'),
  // ---------- electrical ----------
  'elec.ambientT': F('cable ambient temperature: one value for the whole installation (walls and roof spaces in summer)', 'v3 estimate; BS 7671 current ratings are for 30 °C'),
  'elec.Ca': F('C_a = row of Table 4B1 (70 °C thermoplastic) at the next higher listed temperature ≥ ambient', 'BS 7671:2018 Table 4B1 — verify'),
  'elec.Cg': F('C_g = column of Table 4C1 (bunched / enclosed) at the next larger listed number ≥ circuits grouped together', 'BS 7671:2018 Table 4C1 — verify'),
  'elec.luxRoom': F('E = illuminance chosen for the room kind', 'see the value it rests on'),
  'elec.lumens': F('Φ = E · A', 'lumen method (CIBSE / SLL Code for Lighting)'),
  'elec.downlights': F('spot: n = ⌈Φ / (Φ_lamp · UF · MF)⌉ (at least 1);  mixed: n = ⌈(Φ − strip lumens) / (Φ_lamp · UF · MF)⌉;  line: 0', 'lumen method (CIBSE / SLL Code for Lighting); old tool B'),
  'elec.strip': F('strip length = perimeter of the gypsum cove set in from the walls;  strip lumens = length · lm/m · UF(indirect) · MF', 'old tool B'),
  'elec.socketCount': F('sockets placed = the number for the room kind (kitchen: one every 1.2 m of counter + fridge + hood; corridor: one per 6 m; bath: one shaver socket), as far as the walls away from doors allow', 'old tool B rule'),
  'elec.heater': F('water-heater load = rating of one tank heater per bathroom', 'old tool B rule'),
  'elec.Ib': F('I_b = W / V (lighting, water heater, cooker);  socket circuit: I_b = its breaker rating (loads unknown);  AC: rated current of the unit', 'old tool B rule'),
  'elec.breaker': F('I_n = smallest standard breaker rating ≥ I_b', 'old tool B rule (common MCB ratings)'),
  'elec.cableRun': F('cable quantity = board → nearest point → next nearest point … along the walls (shortest path), with the drops from ceiling level; two lights in one room: straight in the ceiling', 'old tool B rule'),
  'elec.farthest': F('L = shortest route along the walls from the board to the farthest point of the circuit + drop to the board + drop to the point', 'old tool B rule (Dijkstra on the wall graph)'),
  'elec.vd': F('vd % = mV/A/m · I_n · L / 1000 / V · 100  (the whole breaker current at the farthest point; one cable size up while vd % > limit)', 'BS 7671:2018 Table 4D1B and Appendix 4 Table 4Ab — verify'),
  'elec.points': F('number of points on the circuit (lights, strips, sockets, loads)', 'your plan and the layout rules'),
  'elec.demandGroup': F('group demand = the Table A2 rule of the group applied to its circuit currents (lighting 66 %; sockets 100 % largest + 40 % others; tank heaters 100 %; cooker 10 A + 30 % of the rest; AC 100 %, design rule)', 'IET On-Site Guide, Appendix A, Table A2 (household) — verify'),
  'elec.mainBreaker': F('main I_n = smallest main breaker rating ≥ maximum demand', 'old tool B rule (common main breaker ratings)'),
  // ---------- plan checks ----------
  'check.area': F('A = Σ areas of the room and its parts (shoelace formula)', 'your plan'),
  'check.minArea': F('minimum area = your minimum size for this kind and role (Plot tab), else the default of the pattern; sitting room = 0.7 × hall minimum', 'old tool B (minAreaFor)'),
  'check.dim': F('bedroom: the largest of the parts\' smallest widths;  corridor: the smallest of the parts\' smallest widths', 'your plan; old tool B'),
  'check.minDim': F('minimum = your minimum size (Plot tab), else the default of the pattern', 'old tool B'),
  'check.windowRatio': F('ratio = Σ (width · height) of windows on outside walls and light wells, and of high windows of a double-height space above, ÷ room area', 'your plan; old tool B'),
  'check.minRatio': F('minimum ratio = window-to-floor percentage ÷ 100', 'old tool B'),
  'check.coverage': F('coverage = built area of the ground floor ÷ (plot width · plot depth)', 'your plan and plot'),
  'check.partyWindow': F('window area = width · height', 'your plan'),
  'check.count': F('number of check rows with this result', 'plan checks'),
};
