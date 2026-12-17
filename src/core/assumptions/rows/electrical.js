// Registry rows for lighting and electrical (B). Same row shape as registry.js:
// { value, unit, status: 'referenced'|'estimate'|'design-rule', source, verify?, min?, max?, note? }.
// Values are B v2.8's (house-plan-tool-v2.8.html: LUX_DEFAULTS, SOCKET_RULES, STYLE_DEFAULTS, CCT_RULES, CABLE_TABLE, MCB,
// MAIN_MCB, ELEC_DEF and the constants inside generateElectrical) unless the row says "v3".
// Values from paid standards (BS 7671:2018, IET On-Site Guide, EN 12464-1) could not be read for this project: they carry
// `verify: true` and the exact table name. Numbers marked "recalled" were typed from memory of the printed tables and are
// NOT checked; they must be compared with the printed table before the tool is used for real work.

const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });
const B_EST = 'B v2.8 default, "common design value" (no code is mandatory for houses); estimate';

export const ELEC_ROWS = {
  // ---------- illuminance per room kind (v3 kind names; B "hall" = living, B "room" = other; office uses "other") ----------
  'elec.lux.bed': R(100, 'lx', 'estimate', B_EST, { min: 20, max: 1000 }),
  'elec.lux.living': R(150, 'lx', 'estimate', B_EST + ' (B "hall")', { min: 20, max: 1000 }),
  'elec.lux.majlis': R(200, 'lx', 'estimate', B_EST, { min: 20, max: 1000 }),
  'elec.lux.dining': R(200, 'lx', 'estimate', B_EST, { min: 20, max: 1000 }),
  'elec.lux.kitchen': R(300, 'lx', 'estimate', B_EST + ' for general light; B cites licht.de licht.wissen 14 p. 28 (≥ 500 lx on the worktop) for the task strip, not for this value', { min: 20, max: 1000 }),
  'elec.lux.bath': R(300, 'lx', 'referenced', 'licht.de, licht.wissen 14 "Living better with light", p. 34: ≥ 300 lx in the bathroom (as cited by B; publication not re-read here)', { verify: true, min: 20, max: 1000 }),
  'elec.lux.corridor': R(100, 'lx', 'referenced', 'EN 12464-1 (lighting of indoor work places), table "Traffic zones inside buildings": corridors and circulation areas 100 lx (as cited by B). A workplace standard borrowed for a house', { verify: true, min: 20, max: 1000 }),
  'elec.lux.lobby': R(100, 'lx', 'referenced', 'EN 12464-1, table "Traffic zones inside buildings": circulation areas 100 lx (as cited by B)', { verify: true, min: 20, max: 1000 }),
  'elec.lux.stairs': R(100, 'lx', 'referenced', 'EN 12464-1, table "Traffic zones inside buildings", stairs (as cited by B)', {
    verify: true, min: 20, max: 1000,
    note: 'DOUBTFUL: B uses 100 lx; the printed EN 12464-1 may give 150 lx for stairs (100 lx is the corridor value). Kept at B\'s 100 until checked',
  }),
  'elec.lux.terrace': R(50, 'lx', 'estimate', B_EST + ' (outdoor lighting); v3 also uses it for type "open" spaces', { min: 5, max: 500 }),
  'elec.lux.service': R(300, 'lx', 'estimate', B_EST, { min: 20, max: 1000 }),
  'elec.lux.garage': R(100, 'lx', 'estimate', B_EST, { min: 20, max: 1000 }),
  'elec.lux.other': R(150, 'lx', 'estimate', B_EST + ' (B "room"; v3 also uses it for kind "office" — no office row)', { min: 20, max: 1000 }),

  'elec.style': R({ bed: 'line', living: 'mixed', majlis: 'mixed', dining: 'mixed', kitchen: 'spot', bath: 'spot', corridor: 'line', lobby: 'spot', stairs: 'spot', service: 'spot', garage: 'spot', terrace: 'spot', other: 'spot' },
    'spot | line | mixed', 'design-rule', 'B STYLE_DEFAULTS: spot = downlights; line = LED strip in a gypsum cove; mixed = strip + downlights for what the strip lacks'),
  'elec.cct': R({ bed: '2700–3000K', living: '3000K', majlis: '3000K', dining: '3000K', kitchen: '4000K', bath: '4000K', corridor: '3000K', lobby: '3000K', stairs: '3000K', service: '4000K', garage: '4000K', terrace: '3000K', other: '3000K' },
    'K', 'design-rule', 'B CCT_RULES (colour temperature advice)'),
  'elec.sockets': R({ bed: 3, living: 4, majlis: 4, dining: 2, kitchen: 0, bath: 1, corridor: 1, lobby: 1, stairs: 0, terrace: 1, service: 2, garage: 1, other: 2 },
    'twin sockets per room', 'design-rule', 'B SOCKET_RULES. Kitchen: one every 1.2 m on the longest free wall + fridge + hood (own circuit). Corridor: one per 6 m. Bath: one shaver/washer socket outside the wet zone'),
  'elec.socketsByArea': R([], 'room kinds', 'design-rule',
    'v3: rooms of these kinds (open terraces and roof terraces, outdoor spaces) get at least ⌈area / elec.socketRadial.maxArea⌉ sockets (the limit of the socket radial\'s breaker) instead of fewer from elec.sockets, so each part fits IET OSG Table H2.1: the layout can then share the space between radials of ≤ 50 m² each. A design choice of this tool, not a requirement; B: always elec.sockets'),

  // ---------- lumen method and line light ----------
  'elec.light.lmFitting': R(1000, 'lm', 'estimate', 'B default lumens of one downlight; take it from the catalogue of the fitting you buy', { min: 100, max: 10000 }),
  'elec.light.efficacy': R(100, 'lm/W', 'estimate', 'B default LED efficacy; catalogue value', { min: 30, max: 250 }),
  'elec.light.uf': R(0.5, '-', 'estimate', 'B default utilisation factor for downlights in a light-coloured room (lumen method, e.g. SLL Code for Lighting); depends on room index and reflectances', { min: 0.2, max: 1 }),
  'elec.light.mf': R(0.8, '-', 'estimate', 'B default maintenance factor', { min: 0.5, max: 1 }),
  'elec.strip.lmPerM': R(1200, 'lm/m', 'estimate', 'B default for a common 2835 LED strip; catalogue value', { min: 100, max: 5000 }),
  'elec.strip.wPerM': R(12, 'W/m', 'estimate', 'B default for a common 2835 LED strip; catalogue value', { min: 1, max: 40 }),
  'elec.strip.uf': R(0.35, '-', 'estimate', 'B default utilisation factor for indirect (cove) light', { min: 0.1, max: 1 }),
  'elec.strip.coveInset': R(0.5, 'm', 'design-rule', 'B: the gypsum cove runs this far in from the walls', { min: 0.2, max: 1.5 }),
  'elec.strip.minWidth': R(0.8, 'm', 'design-rule', 'B: a cove narrower than this falls back to downlights only'),
  'elec.light.maxSpacing': R(2.0, 'm', 'design-rule',
    'v3 (Phase 7b) convention of this tool, not a code requirement: downlights stand at most this far apart, and at most half of it from the edge of their field (the room, or the inside of the cove in a "mixed" room), so every room gets an even grid. A room gets the larger of the lumen-method count and the count of this grid; a room lit by its cove alone ("line" style) has no downlights. Lumen-method practice limits the spacing by the fitting\'s maximum spacing-to-height ratio, from its photometric data; 2.0 m is a convention for ceilings near 3 m, not a value from a table',
    { min: 0.5, max: 10 }),
  'elec.light.circulation': R({ kinds: ['stairs', 'corridor', 'lobby'], maxSpacing: 3.0 }, 'room kinds; m', 'design-rule',
    'v3 (pre-release fixes, after the Phase 7b review) convention of this tool, not a code requirement: in stairs, corridors and lobbies the even grid of elec.light.maxSpacing is replaced by a wider one, at most maxSpacing apart, because people pass through them and do not read or work there. The lumen method for the room\'s own light level still decides when it asks for more downlights. On the 10 × 20 test plan the 2 m grid gave 6 downlights on the 9.24 m² stair, where the lumen method asks 3'),
  'elec.light.mainKinds': R({ bed: true, living: true, majlis: true, dining: true, kitchen: true, other: true }, 'room kind: true | false', 'design-rule',
    'v3 (Phase 4, second corrections) convention of this tool, not a code requirement: a habitable room of these kinds always has a main light on the ceiling. Where elec.style gives such a room a cove strip only ("line", the default for bedrooms), the room is lit as "mixed": the strip, plus downlights in the even grid of elec.light.maxSpacing inside the cove (at least one), on a gang of their own. Corridors keep the strip alone'),
  'elec.washerCircuit': R('own', 'own | shared', 'design-rule',
    'v3 (pre-release fixes, after the Phase 7b review) convention of this tool, not a requirement of BS 7671: the washing-machine socket of the laundry gets a radial circuit of its own (a heating element of about 2 kW, and a fault there leaves the other sockets on). \'shared\' puts it on the general socket radials as before. Demand counts it as a socket circuit'),
  'elec.switch.twoWay': R({ stairsTwoWay: true, corridorMinLen: 5 }, 'm', 'design-rule',
    "v3 (Phase 4) convention of this tool, not a requirement of BS 7671: every light and strip of a room is worked by the room's switch at its first door (downlights on one gang, the strip on another); a stair (when stairsTwoWay is true), or a corridor whose longer side is corridorMinLen or more, with two doors or more gets a second switch at the door farthest from the first, the two wired two-way; a room with no switch of its own is worked by the nearest switch of a room beside it. The user can move any light to another switch"),
  'elec.outdoor': R({ lightSpacing: 4, lightZ: 2.2, boundaryZ: 1.5, minWall: 1, coveredKinds: ['garage'] }, 'm', 'design-rule',
    "v3 (Phase 4 corrections) convention of this tool, not a requirement of BS 7671: an open-air space (a garden, deck, planting bed or pool on the ground; a terrace or balcony upstairs) has no ceiling, so it gets no ceiling lights. It gets wall lights instead, on the house walls that bound it, one every lightSpacing metres of wall and at least one on each such wall of minWall metres or more, lightZ above its floor, clear of doors and windows; only a space with no house wall gets them on its boundary walls (fence or parapet), boundaryZ above the floor on the ground and 0.3 m under the parapet's top upstairs. No light stands over water or lawn. A terrace or balcony with a cover, and an open space of a kind in coveredKinds (the car shade), keep ceiling lights. The sockets of open-air spaces are weatherproof outdoor points, elec.sockets' terrace count each (none in a pool space), on socket radials of their own: these count no floor area against IET OSG Table H2.1, and each counts as one standard circuit in the maximum demand"),
  'elec.pool.keepOut': R({ reachM: 3.5, zoneH: 2.5 }, 'm', 'referenced',
    "BS 7671:2018 Section 702 (swimming pools), Regulation 702.32: zone 1 reaches 2.0 m horizontally from the rim of the basin and zone 2 a further 1.5 m beyond it (reachM, 3.5 m in all), both up to 2.5 m above the ground (zoneH). This tool places no point inside zones 1 and 2: no point in a pool space, and no wall point lower than zoneH in an open-air space nearer than reachM to the pool space's outline (taken as the rim, since the water's own edge is not drawn); a point the rules would put there is moved along its walls, or left out. The pool's own electrics (pump, pool lights, any point in the zones) are not in this set: a specialist designs them. Recalled from the printed regulations; the printed text was not re-read for this project",
    { verify: true }),
  'elec.cable.practiceMin': R({ lightMm2: 1.5, fixedMm2: 2.5 }, 'mm²', 'design-rule',
    'v3 (Phase 4 corrections) practice floor of this tool, not a requirement of BS 7671: a lighting circuit is not given a cable smaller than lightMm2, and a fixed power load (split AC, water heater, cooker) not smaller than fixedMm2, even where the current, the rating factors and the voltage drop would allow a smaller one, as electricians wire houses in Iraq and the Gulf. Socket circuits keep the calculated size. The schedule prints the calculated minimum beside the size used, and the voltage drop is worked out for the size used'),
  'elec.rcd': R({ mA: 30, socketMaxA: 32 }, 'mA; A', 'referenced',
    'BS 7671:2018, additional protection by an RCD of rated residual operating current not exceeding mA (30 mA): Regulation 411.3.3 (socket-outlets of rated current not exceeding socketMaxA, 32 A); 522.6.202 (cables concealed in a wall at a depth of less than 50 mm, as the routes of this tool are, besides running in the safe zones); 522.6.203 (cables in a wall with metallic parts, at any depth); 701.411.3.3 (every circuit of a room containing a bath or shower). Recalled from the printed regulations; the printed text was not re-read for this project',
    { verify: true }),
  'elec.layout': R({
    downlightInset: 0.3, socketZ: 0.3, switchZ: 1.2, acZ: 2.2, heaterZ: 2.0, ovenZ: 0.6, cornerOffset: 0.4, wallOffset: 0.08,
    doorClear: 0.5, wallEnd: 0.25, minSegment: 0.3, socketSpacing: 2.5, kitchenFirst: 0.4, kitchenEnd: 0.2, kitchenSpacing: 1.2,
    fridgeOffset: 0.3, hoodOffset: 0.2, taskZ: 1.4, taskFromWall: 0.6, taskEnd: 0.3, taskMin: 0.6, switchFromDoor: 0.2, switchEnd: 0.15,
    corridorSocketEvery: 6, boardZ: 1.6, boardFromDoor: 1.5, boardEnd: 0.3, mainCableGround: 3, riserFallback: 5,
  }, 'm', 'design-rule', 'B generateElectrical placement constants (where points go on the plan; heights above floor). Not measured quantities'),

  // ---------- v3 (Phase 7): where each point goes on its wall ----------
  'elec.place.z': R({ switch: 1.2, socket: 0.3, bedside: 0.6, tv: 1.1, data: 1.1, counter: 1.1, fridge: 0.3, washer: 0.6, hood: 2.0, cooker: 0.6, shaver: 1.2, heater: 2.0, ac: 2.2, board: 1.6 },
    'm', 'estimate', 'v3 points: height of the centre of each point above the finished floor. Common practice, not a code requirement; local practice and the electrician decide'),
  'elec.place.offsets': R({ cornerMin: 0.15, openingClear: 0.15, bedsideGap: 0.15, tvDataGap: 0.25, hobClear: 0.3, bedBlockH: 1.0, worktopBlockH: 0.95 },
    'm', 'design-rule', 'v3 points: a point stays this far from a corner and from a door or window frame; bedside points this far beside the bed; the data point this far beside the TV socket; worktop sockets this far either side of the hob centre; nothing low behind a bed head or a worktop below these heights'),
  'elec.place.keepAway': R({ acFromHob: 1.5, acBesideTv: 0.3, acBesideBed: 0.3 }, 'm', 'design-rule',
    'v3 (Phase 7b) convention of this tool, not a code requirement: an air conditioner point stays at least acFromHob (on the plan) from the cooker hood and cooker points, out of the oil vapour and heat over the hob, and never above the TV: not within the TV\'s width plus acBesideTv either side. After the Phase 7b review: nor above the bed head, not within the bed\'s width plus acBesideBed either side, so the cold air does not fall on the sleeper\'s head. AC makers\' installation manuals warn against oil mist and heat sources without one distance for every unit; read the manual of the unit you buy'),
  'elec.socketGap': R({ maxGap: 3.6, minLen: 0.6 }, 'm', 'design-rule',
    'v3 (Phase 7b) convention of this tool, not a requirement of BS 7671 or the IET On-Site Guide (they set no number of sockets in a room): on every wall of the room kinds in elec.socketGap.kinds, along each stretch where a socket can go (minLen long or more), neighbouring sockets are at most maxGap apart and the ends of the stretch at most maxGap / 2 from a socket; sockets are added until they are. The number comes from the US rule that no point along a wall is more than 1.8 m (6 ft) from a socket (NFPA 70, NEC 210.52(A)), which does not apply in Iraq or the Gulf and is quoted only as the origin of the number',
    { verify: true, note: 'NEC 210.52(A) wording recalled, not re-read; the value is this tool\'s convention either way' }),
  'elec.socketGap.kinds': R(['living', 'majlis', 'dining'], 'room kinds', 'design-rule',
    'v3 (Phase 7b): the room kinds whose walls follow elec.socketGap (sitting rooms, where furniture moves). Other rooms take their number of sockets from elec.sockets'),
  'elec.place.underWindow': R(['socket', 'data'], 'point types', 'design-rule', 'v3 points: point types allowed under a window (below its sill); every other point keeps out of the whole height of a window'),
  'elec.bathZones': R({ zoneH: 2.25, zone2W: 0.6, socketsFromZone1: 3.0 }, 'm', 'referenced',
    'BS 7671:2018 Section 701: zone 1 above the shower tray up to 2.25 m (701.32.3), zone 2 0.6 m beyond zone 1 (701.32.4); socket-outlets at least 3 m from the zone 1 boundary, shaver supply units excepted (701.512.3). The shower tray is the tool\'s proposal and can be moved',
    { verify: true }),
  'elec.furniture': R({ bed: 1.6, bedMaster: 1.8, bedSingle: 1.0, bedL: 2.0, bedside: 0.5, tvW: 1.2, wardrobeMin: 1.2, wardrobeMax: 2.4, wardrobeD: 0.6, worktopMin: 1.8, worktopD: 0.6, showerW: 0.9, boardW: 0.4, boardH: 0.5 },
    'm', 'estimate', 'v3 points: sizes of the furniture the tool proposes (bed, bedside table, TV, wardrobe, worktop, shower tray) to place the points around them, and the size of the distribution board on its wall. Typical sizes; move or resize to your own'),

  // ---------- circuits ----------
  'elec.volt.B': R(230, 'V', 'design-rule', 'B default single-phase voltage; used only to reproduce B (mode B). v3 uses supply.voltage', { min: 200, max: 250 }),
  'elec.method': R('B', 'A | B | C', 'design-rule', 'B default installation method: B = enclosed in conduit on/in a wall (BS 7671 Appendix 4 reference methods)'),
  'elec.circuit.maxLightRooms': R(4, 'rooms', 'design-rule', 'B: a new lighting circuit after 4 rooms', { min: 1, max: 20 }),
  'elec.circuit.maxLightW': R(1000, 'W', 'design-rule', 'B: a new lighting circuit when the next room would pass 1000 W', { min: 100, max: 3000 }),
  'elec.circuit.maxSockets': R(8, 'sockets', 'design-rule', 'B: at most 8 sockets per socket circuit. v3 (Phase 7b) applies it to the kitchen too: the kitchen\'s sockets (worktop, fridge, hood) are on circuits of their own, never shared with another room (B), at most this many per circuit (B put them all on one). A convention, not a requirement: the IET On-Site Guide sets the floor area of a radial, not its number of sockets', { min: 1, max: 20 }),
  'elec.circuit.socketA': R(20, 'A', 'design-rule', 'B: socket circuits are 20 A radials; their design current is taken as the breaker rating (loads unknown)'),
  'elec.mcb': R([6, 10, 16, 20, 25, 32, 40, 50, 63], 'A', 'design-rule', 'B MCB: common final-circuit breaker ratings'),
  'elec.mainMcb': R([32, 40, 50, 63, 80, 100, 125], 'A', 'design-rule', 'B MAIN_MCB: common main breaker ratings'),
  'elec.cableTable': R([[1, 11, 13.5, 15.5, 44], [1.5, 14.5, 17.5, 20, 29], [2.5, 20, 24, 27, 18], [4, 26, 32, 37, 11], [6, 34, 41, 47, 7.3], [10, 46, 57, 65, 4.4], [16, 61, 76, 87, 2.8], [25, 80, 101, 114, 1.75], [35, 99, 125, 141, 1.25], [50, 119, 151, 182, 0.93]],
    '[mm², Iz method A (A), Iz method B (A), Iz method C (A), mV/A/m]', 'referenced',
    'BS 7671:2018 Table 4D1A (single-core 70 °C thermoplastic insulated cables, copper, two cables single-phase a.c., ambient 30 °C; columns for reference methods A, B, C) and Table 4D1B (voltage drop, mV/A/m); copied from B',
    { verify: true, note: 'DOUBTFUL: 2.5 mm² method A is 20 A in B; the printed Table 4D1A may say 19.5 A. Kept at B\'s 20 until checked' }),
  'elec.vdLimit': R({ light: 3, other: 5 }, '% of nominal voltage', 'referenced', 'BS 7671:2018 Appendix 4, Table 4Ab (installations supplied from a public LV network: lighting 3 %, other uses 5 %)', { verify: true }),
  'elec.vdUsesIn': R(true, '-', 'design-rule', 'B: voltage drop is computed with the breaker rating In (not the design current Ib) over the length to the farthest point, i.e. the whole load at the end — conservative'),

  // ---------- v3: correction factors ----------
  'elec.ambient': R(45, '°C', 'estimate', 'v3: cable ambient in walls/roof spaces, estimate (summer in Iraq and the Gulf; not measured). BS 7671 tables are for 30 °C', { min: 25, max: 60 }),
  'elec.Ca.table': R([[25, 1.03], [30, 1.00], [35, 0.94], [40, 0.87], [45, 0.79], [50, 0.71], [55, 0.61], [60, 0.50]], '[ambient °C, Ca]', 'referenced',
    'BS 7671:2018 Table 4B1, rating factor for ambient air temperatures other than 30 °C, column "70 °C thermoplastic" insulation. Between rows v3 takes the next HIGHER temperature (conservative)',
    { verify: true, note: 'values recalled, not read from the printed table; for 35–60 °C they agree to ±0.005 with Ca = √((70 − t)/(70 − 30)) (IEC 60364-5-52 Annex B form), see tests/unit/electrical-v3.test.js' }),
  'elec.grouping.n': R(1, 'circuits', 'estimate', 'v3: number of circuits grouped together along the route. Default 1 assumes each circuit runs in its own conduit/route. Where several circuits share a conduit (often near the board) set the number', { min: 1, max: 20 }),
  'elec.Cg.table': R([[1, 1.00], [2, 0.80], [3, 0.70], [4, 0.65], [5, 0.60], [6, 0.57], [7, 0.54], [8, 0.52], [9, 0.50], [12, 0.45], [16, 0.41], [20, 0.38]], '[circuits, Cg]', 'referenced',
    'BS 7671:2018 Table 4C1, rating factors for one circuit or one multicore cable or for a group of circuits, row 1 "bunched in air, on a surface, embedded or enclosed". Between columns v3 takes the next LARGER number of circuits (conservative)',
    { verify: true, note: 'values recalled, not read from the printed table' }),
  'elec.socketRadial.maxArea': R({ 20: 50 }, 'm² per circuit, by breaker A', 'referenced',
    'IET On-Site Guide (BS 7671:2018), Appendix H, Table H2.1 (final circuits using BS 1363 socket-outlets): a 20 A radial in 2.5 mm² serves at most 50 m² of floor area', { verify: true }),

  // ---------- loads ----------
  'elec.load.heaterW': R(1500, 'W', 'estimate', 'B: one water heater per bathroom; a 1.5 kW tank (storage, thermostatic) heater is assumed. Take the rating from the heater', { min: 0, max: 10000 }),
  'elec.load.ovenW': R(0, 'W', 'design-rule', 'B: 0 = gas cooking; enter the electric cooker rating if there is one', { min: 0, max: 20000 }),
  'elec.load.acByArea': R([[16, 12000, 6], [24, 18000, 9], [9999, 24000, 12]], '[≤ m², BTU/h, A]', 'estimate',
    'B fallback: split AC by floor area (≤ 16 m² → 12000 BTU 6 A; ≤ 24 m² → 18000 BTU 9 A; larger → 24000 BTU 12 A). Not from a load calculation; v3 uses the cooling result (opts.acByRoom) when given'),
  'elec.load.acKinds': R(['bed', 'living', 'majlis', 'dining', 'other'], 'room kinds', 'design-rule', 'B: rooms that get a split AC (plus a service room named maid/driver: خادم|سائق)'),

  // ---------- maximum demand (IET On-Site Guide Appendix A Table A2, household installations) ----------
  'elec.demand.lighting': R(0.66, '× total lighting current', 'referenced', 'IET On-Site Guide, Appendix A, Table A2 (household): lighting 66 % of the total current demand', { verify: true }),
  'elec.demand.sockets': R({ largest: 1, others: 0.4 }, '× circuit rating', 'referenced', 'IET On-Site Guide, Appendix A, Table A2 (household), standard arrangements of final circuits: 100 % of the largest circuit + 40 % of every other circuit', { verify: true }),
  'elec.demand.socketsBy': R('area', 'area | circuits', 'design-rule',
    "v3 (after the Phase 7b review): Table A2's allowance for standard socket circuits (elec.demand.sockets) is counted on the Appendix H standard arrangement that covers the same floor: ⌈kitchen area ÷ limit⌉ + ⌈other socket-room area ÷ limit⌉ circuits of the floor's socket breaker rating, limit from elec.socketRadial.maxArea. Circuits this tool adds only to keep at most elec.circuit.maxSockets sockets per circuit or to keep rooms whole add no load, so they do not raise the demand; the number of sockets never does. 'circuits' counts every socket circuit, as Phase 7 and B did. This reading of Table A2 is the tool's own (design-rule), not a quoted rule"),
  'elec.demand.heatersInstant': R({ first: 1, second: 1, rest: 0.25 }, '× full load', 'referenced', 'IET On-Site Guide, Appendix A, Table A2 (household), instantaneous water heaters: 100 % of the largest + 100 % of the second + 25 % of the rest. B applied this to all heaters', { verify: true }),
  'elec.demand.heatersStorage': R(1, '× full load', 'referenced', 'IET On-Site Guide, Appendix A, Table A2 (household), thermostatically controlled water heaters: 100 % of full load (no diversity)', { verify: true }),
  'elec.demand.heaterType': R('storage', 'storage | instantaneous', 'design-rule', 'v3: bathroom water heaters are tank (storage, thermostatic) heaters, so Table A2 takes them at 100 %. B treated them as instantaneous'),
  'elec.demand.cooker': R({ firstA: 10, rest: 0.3 }, 'A, × rest', 'referenced', 'IET On-Site Guide, Appendix A, Table A2 (household), cooking appliances: 10 A + 30 % of the full load in excess of 10 A (the +5 A for a socket in the cooker unit is not applied, as in B)', { verify: true }),
  'elec.demand.ac': R(1, '× rated current', 'design-rule', 'B and v3: air conditioners taken at 100 % of their rated current. Conservative design rule; NOT from Table A2 (Table A2 has no air-conditioning row)'),
  'elec.demand.extra': R(1, '-', 'design-rule', 'B: extra factor on the maximum demand after the Table A2 allowances (leave 1 unless your electrician says otherwise)', { min: 0.3, max: 1 }),
};
