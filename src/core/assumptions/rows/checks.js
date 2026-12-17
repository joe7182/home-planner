// Registry rows for plan checks and the plan generator (B). Same row shape as registry.js:
// { value, unit, status: 'referenced'|'estimate'|'design-rule', source, verify?, min?, max? }.
const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });

// B v2.8 RULES: [id, text shown to the user (Arabic, as in B), pattern 'both'|'iraq'|'gulf', switchable by the user]
export const B_RULES = [
  ['z2', 'الضيوف عند الشارع: غرفة الضيوف / المجلس في الصف الأمامي ملاصقاً للمدخل', 'both', true],
  ['z3', 'الخصوصية: غرف النوم في الصف الخلفي (أبعد ما يكون عن المدخل) أو في الدور الأعلى', 'both', true],
  ['z2b', 'باب مستقل للمجلس على الشارع', 'gulf', true],
  ['z4', 'المطبخ ملاصق للهول/الطعام وبجانب المنور إن وُجد', 'both', false],
  ['z5', 'الخدمة: غرفة الخادمة بحمامها قرب المطبخ، غرفة السائق بجانب الكراج بباب خارجي', 'gulf', false],
  ['z7', 'المنور / الحديقة الداخلية في عمق البيت وتُفتح عليه المطبخ والحمامات وغرف النوم المجاورة', 'both', false],
  ['z9', 'الغرف الرطبة متراكبة بين الأدوار: الدرج والمنور والحمامات في نفس الموقع في كل دور', 'both', true],
  ['u1', 'الدور الأعلى ليس نسخة من الأرضي: ما لا تحتاجه غرف النوم يصير تراساً مفتوحاً (فوق الضيوف من جهة الشارع، أو خلفياً)', 'both', true],
  ['u2', 'فراغ بارتفاع دورين فوق الهول، مفتوح على صالة الدور الأعلى بدرابزين، ليصل الضوء والهواء للأرضي', 'both', true],
  ['y1', 'فناء أمامي مفتوح (حديقة وموقف سيارة) بين الشارع والبيت', 'iraq', false],
  ['y2', 'العرض الزائد لا يُضخّم الغرف (حد 1.3× من البعد الأدنى): يصير حديقة داخلية في الصف الخلفي أو كراجاً مسقفاً في الصف الأمامي', 'both', true],
  ['z10', 'الدرج في الهول قرب المدخل ولا يُشاهَد من غرفة الضيوف', 'both', false],
  ['g2', 'الحمام الملحق صندوق 2.2 م في زاوية الغرفة من جهة الممر، يُدخَل إليه من داخل الغرفة؛ الغرفة تلتف حوله بعمقها الكامل ومدخلها بجانبه', 'both', false],
  ['g3', 'الحمام والغسيل بعمق 2.2–3 م من جهة الممر، وباقي العمق غرفة ملابس للنوم المجاورة أو مغاسل عند المدخل أو مخزن', 'both', true],
  ['b1', 'باب كل غرفة على الهول أو الصالة؛ لا يُدخَل لغرفة من غرفة نوم إلا الحمام الملحق', 'both', false],
  ['b5', 'الباب يُفتح إلى داخل الغرفة', 'both', false],
  ['w1', 'لا شبابيك على الجدران الجانبية الملاصقة للجيران (ارتداد جانبي أقل من 1 م): الضوء من الواجهة والخلف والمنور والحديقة الداخلية والتراس فقط', 'both', true],
  ['s1', 'مساحة شبابيك الغرفة ≥ النسبة المحددة من مساحتها (توزَّع على الحوائط الخارجية)', 'both', false],
  ['s2', 'الحائط الغربي آخر خيار للشباك، وعليه أصغر شباك يحقق النسبة', 'both', true],
  ['s3', 'الشباك الواحد لا يزيد عرضه على 2.4 م؛ ما زاد يُقسَّم', 'both', false],
  ['s4', 'شباك الحمام 0.6×0.6 بعتبة 1.6 م على المنور أو الخارج', 'both', false],
];

const MINS_UNIT = 'bed/master/guest/hall/kitchen/bath/wc/maid m²; bedDim/corr/stairW/wallH/setF/setS/setB/garden m; car [w,d] m';

// Layout constants of B's generatePlan / layoutFloor / packBand / roomSpecs, by name. They are B's own layout choices
// (no source in B and none found): shown to the user as design rules, editable through overrides.
const GEN_LAYOUT = {
  // room specs (roomSpecs): minimum width of each generated room type, m; growth limits (share of base width)
  bathMinDim: 1.6, wcMinDim: 1.2, wcMaxGrow: 0.1, ensMinDim: 1.8, kitchenMinDim: 2.6,
  dirtyMinArea: 6, dirtyAreaFactor: 0.6, dirtyMinDim: 2.2, hallMinDim: 3.2, loungeAreaFactor: 0.7, loungeMinDim: 3.0,
  diningMinArea: 9, diningAreaFactor: 0.45, diningMinDim: 2.8, majlisMinDim: 3.5, guestMinDim: 3.2,
  lobbyMinArea: 4, lobbyAreaFactor: 3, maidMinDim: 2.4, maidMaxGrow: 0.15, laundryMinArea: 4, laundryAreaFactor: 1.5,
  laundryMinDim: 1.8, laundryMaxGrow: 0.1, stairGap: 0.2, stairMinDepth: 3.2, stairSlab: 0.1, stairLanding: 0.3,
  // packBand
  defaultMinDim: 1, defaultArea: 4, fillReserve: 1.3, fillMin: 2.0, maxGrow: 0.3,
  // generatePlan
  smallSiteW: 6, smallSiteD: 8, diningSiteW: 14, bedMinWidth: 3.0, ensWidth: 2.2, sharedBathW: 2.1, maidPairW: 2.6,
  laundryW: 2.4, groundBedsIraq: 2, groundBedsGulf: 3, corrMin: 1.0, backYardMin: 1.0, terraceMinDim: 2.0,
  bedSpareFactor: 1.25, rearTerraceMin: 2.0, upperLoungeMinDim: 2.6, upperServiceMinDim: 1.0, upperServiceFillMin: 0.9,
  upperKitchenAt: 2.5, voidKeep: 2.6, voidShare: 0.65, voidMin: 2.0, frontTerraceMin: 2.5,
  // layoutFloor: band depths
  naturalArea: 9, naturalMin: 2.2, capOuter: 6.0, capInner: 7.5, capFactor: 1.4, depthPasses: 3,
  // rule y2: spare width
  rearGardenMin: 1.5, rearGardenMax: 3.5, carportMin: 3.0, carportMax: 6.0,
  // rule g3: bath depth on the corridor side
  bathDepthMin: 2.2, bathDepthMax: 3.0, serviceDepthMax: 3.6, bathAreaDefault: 3.5, bathDepthFactor: 1.2, bathRestMin: 1.2,
  // rule g2: en-suite box
  ensDepthMin: 2.0, ensDepthMax: 2.6, ensRoomKeep: 1.5, ensMajlisMain: 3.0,
  // doors
  alignMinSeg: 0.5, touchMin: 0.9, doorEndGap: 0.3, doorMinW: 0.6, doorH: 2.1, doorMargin: 0.1, doorW: 0.9, bathDoorW: 0.8,
  garageDoorMax: 3, garageDoorGap: 0.4, driverDoorAt: 0.8, mainDoorW: 1.2, innerDoorW: 1.0, terraceDoorW: 1.2,
  // windows (rules s1–s4, w1)
  bathWin: 0.6, bathSill: 1.6, bathWinMinWall: 1.0, winH: 1.2, winSill: 0.9, winMaxW: 2.4, winEndGap: 0.6, winMinW: 0.6,
  winDone: 0.05, crossVentKeep: 0.9, westMaxW: 1.0, winMaxCount: 3, winSpacing: 1.2, secondWinW: 0.9, secondWinMinWall: 1.5,
  westFrom: 225, westTo: 315,
  // oversize warning: area > factor × minimum
  oversizeLiving: 2.6, oversizeOther: 2.2,
};

export const CHECK_ROWS = {
  // ---------- minimum sizes (B DEFAULT_MINS) ----------
  'site.mins.iraq': R({ bed: 12, bedDim: 3.0, master: 16, guest: 16, hall: 20, kitchen: 9, bath: 3.5, wc: 2, maid: 8, corr: 1.1, stairW: 1.0, wallH: 3.0, setF: 0, setS: 0, setB: 0, garden: 5, car: [2.5, 5] },
    MINS_UNIT, 'estimate', 'B DEFAULT_MINS.iraq (v2.8), marked in B "proposed defaults — reviewers confirm"; no source. Not taken from an Iraqi building code'),
  'site.mins.gulf': R({ bed: 14, bedDim: 3.2, master: 20, guest: 24, hall: 24, kitchen: 12, bath: 4.5, wc: 2.5, maid: 9, corr: 1.2, stairW: 1.1, wallH: 3.2, setF: 3, setS: 1.5, setB: 3, garden: 2, car: [2.5, 5.5] },
    MINS_UNIT, 'estimate', 'B DEFAULT_MINS.gulf (v2.8), marked in B "proposed defaults — reviewers confirm"; no source. Not taken from a Gulf municipality code'),
  'site.wfr': R(10, '% of room floor area', 'estimate', 'B defaultSite mins.wfr: window area ≥ 10 % of the room area, proposed default, no source'),
  'site.defaults': R({ W: 12, D: 25, Wgulf: 20, Dgulf: 30, open: { kind: 'shaft', w: 2, d: 2 }, floors: 2, bedrooms: 4, ensuite: 4, family: 5, cars: 1 },
    'm, count', 'design-rule', 'B defaultSite: example answers filled into the land form before the user changes them (W/D 20×30 for Gulf only when the pattern is switched in the form)'),

  // ---------- checks (B runChecks) ----------
  'checks.jalsaFactor': R(0.7, '× hall minimum', 'estimate', 'B minAreaFor: a sitting room (جلوس/جلسة) needs 0.7 × the hall minimum; B choice, no source'),
  'checks.partySetback': R(1.0, 'm', 'design-rule', 'B rule w1: a side boundary with less than 1 m setback (plus passage on the east) is a party wall with the neighbour; no window there'),
  'checks.voidOverlap': R(0.5, 'm²', 'design-rule', 'B runChecks: a double-height void counts for the room below when their boxes overlap by more than 0.5 m²'),
  'checks.minWindowWall': R(1.0, 'm', 'design-rule', "v3 (Phase 6b): an outside wall shorter than this cannot take a window (a 0.6 m window, a small window, with 0.2 m each side), so it does not count as an outside wall when cross ventilation is judged; a room left with one usable outside wall gets a note, not a warning. Design choice, no source"),
  'checks.areaTolerance': R(1e-9, 'm²', 'design-rule', 'B runChecks: comparison tolerance (floating point only)'),

  // ---------- generator (B generatePlan) ----------
  'gen.rules': R(B_RULES, '[id, text, pattern, switchable]', 'design-rule', 'B v2.8 RULES: the 21 layout rules of the plan generator, shown to the user; rules marked not switchable are fixed in B'),
  'gen.grid': R(0.1, 'm', 'design-rule', 'B: generator geometry lives on a 0.1 m grid (G = round to 0.1 m)'),
  'gen.wallH': R(3.0, 'm', 'design-rule', 'B state.wallH initial value, used by the generator when the user gave no wall height (recorded B runs used 3.0 for both patterns)'),
  'gen.layout': R(GEN_LAYOUT, 'm / factors (see names)', 'design-rule', 'B v2.8 generatePlan, layoutFloor, packBand and roomSpecs constants: B\'s own layout choices, no source in B'),
  'gen.v3.shaftSlack': R(1.0, 'm', 'design-rule', "v3 auto layout (Phase 6b review): a stair or light well is drawn at most this much deeper than its own depth; a row holding one keeps the depth its rooms need and the rest of the plot's depth becomes the back yard (B stretched the stair and light well to the row's full depth)."),
  'gen.large': R({ minPlot: 240, backStrip: 1.5, wellMax: 9, growCap: 2.5, bedGrow: 0.6, capOuter: 7.5, capInner: 8.5 }, 'm² / m / × minimum area', 'design-rule', "v3 auto layout on large plots (after the user's review of 20 × 30 plans): on a plot of more than minPlot m² the layout uses the land for rooms instead of a big back yard, inner gardens or a big light well. Behind the house only a service strip of backStrip m is left (none where the back setback already gives one); depth the rooms do not use goes to the front garden. A light well is at most wellMax m² (it is drawn shorter than its row where it can be); living rooms, majlis, dining room and kitchen grow to growCap × their minimum area, bedrooms bedGrow wider than their minimum; when the house is still under the coverage aim, its rows get deeper, up to capOuter m (back and street rows) and capInner m (middle row). Choices of this tool, from common practice for large Iraqi houses as read by the reviewer; not a regulation"),
  'gen.large.extras': R({ guestBed: [12, 20], laundry: [4, 9], store: [4, 12], sitting: [14, 24], dining: [12, 20], office: [9, 16] }, 'm² [smallest, largest]', 'design-rule', "v3 auto layout on large plots: rooms added when a row still has width after its own rooms have grown, each [smallest, largest] m², in this order: guest bedroom with its own bath and laundry in the back row; store in the middle row, with a second light well and a sitting room beside the hall; separate dining room next to the guest room and an office in the street row. Each added room is named for what it is and listed in the notes, so it can be deleted. Choices of this tool, not a regulation"),
  'gen.large.coverage': R({ upTo400: 0.65, upTo600: 0.60, above600: 0.60 }, 'share of plot area', 'estimate', "Ground-floor coverage the auto layout aims at on large plots, as a share of the plot area: about 65 % for plots of 241–400 m² and 60 % for 401–600 m², read from a Baghdad municipality planning document whose extracted text was garbled (to verify against the original); a 300 m² villa description found by the reviewer also gives 60 %. Above 600 m² the 401–600 m² figure is used (no figure found). The layout builds up to this share where the rooms and daylight allow it; the plan says what it reached", { verify: true }),
  'gen.v3.growCap': R(2, '× minimum area', 'design-rule', "v3 auto layout (Phase 6b): a living room, majlis, dining room or kitchen grows to at most this many times its minimum area when a row has width to spare; the rest widens the row's light well (a room lit only from the light well cannot get enough window for a much larger area). Design choice, no source"),
  'stair.riser': R(0.17, 'm', 'referenced', "Blondel's stair formula 2R + G ≈ 0.60–0.64 m (François Blondel, Cours d'architecture, 1675–1683): 2 × 0.17 + 0.28 = 0.62 m. B generator riser"),
  'stair.tread': R(0.28, 'm', 'referenced', "Blondel's stair formula 2R + G ≈ 0.60–0.64 m (François Blondel, Cours d'architecture, 1675–1683): 2 × 0.17 + 0.28 = 0.62 m. B generator tread (going)"),
  'wall.overlapSnap': R(0.15, 'm', 'design-rule', "This tool's choice: two rooms that overlap by up to this much (their facing edges this far apart, each inside the other room) share one wall, on the larger room's edge line, instead of getting an outside wall each a few centimetres apart. A plan read from a photo often overlaps rooms by 5–15 cm; 0.15 m is about the thickness of an inside wall. A larger overlap is left as drawn, and the plan editor marks it"),
  // the walk inside the 3D view (Model and drawings, phase 2): display only, no result uses them
  'walk.body': R({ eye: 1.6, radius: 0.2, stepUp: 0.4, height: 1.5, speed: 1.4, run: 2.8 }, 'm / m/s', 'design-rule',
    "This tool's choice for walking inside the 3D view: eye 1.6 m above the floor (a standing adult); the body is a circle of 0.2 m radius, so it fits a 0.7 m door; what stops it is anything between one step and 1.5 m above the feet, so it ducks under a low lintel or the flight above on a stair that starts at a door, as a person does; it steps up at most 0.4 m (a stair riser is 0.17 m, a front step 0.15 m), so a 0.9 m window sill or a 1.0 m parapet stops it; walking 1.4 m/s (an ordinary walking pace), 2.8 m/s with Shift"),
};
