// Words of the trace panel: statuses, panel labels, formula titles ('formula.<id>' for every FORMULAS row: tested),
// input labels ('trace.in.<name>'), and the result warnings of the core ('results.*').
import { countAr } from './plural.js';
const STATUS_AR = {
  verify: 'يُراجَع', estimate: 'تقدير', user: 'قيمتك', 'design-rule': 'قاعدة تصميم', referenced: 'بمصدر', exact: 'من مخططك', input: 'مُدخَلك',
};
const STATUS_EN = {
  verify: 'verify', estimate: 'estimate', user: 'your value', 'design-rule': 'design rule', referenced: 'referenced', exact: 'from your plan', input: 'your input',
};
const MARK = { verify: '!', estimate: '≈', user: '✎', 'design-rule': '§', referenced: '✓', exact: '=', input: '✎' };
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));

const FORMULA_AR = {
  'cooling.house': 'حمل التبريد للبيت (مجموع ذروات الغرف)', 'cooling.unit.peak': 'ذروة حمل التبريد للغرفة', 'cooling.roof': 'حرارة السطح',
  'cooling.walls': 'حرارة الجدران الخارجية والأبواب', 'cooling.sun': 'الشمس الداخلة من الزجاج', 'cooling.glass': 'التوصيل عبر الزجاج',
  'cooling.neigh': 'الجيران والغرف غير المكيّفة والبلاطات', 'cooling.air': 'الهواء الداخل من الشقوق (محسوس)', 'cooling.people': 'الأشخاص (محسوس)',
  'cooling.inner': 'الإنارة والأجهزة', 'cooling.lat': 'الرطوبة (كامن)', 'cooling.outdoor': 'حرارة الخارج في تلك الساعة', 'cooling.peakRange': 'مدى الذروة مع التقديرات',
  'cooling.shgcEff': 'معامل الشمس للزجاج كما رُكّب', 'thermal.U': 'معامل انتقال الحرارة U', 'thermal.dynamic': 'التخميد والتأخير الزمني (ISO 13786)',
  'ac.select': 'اختيار المكيّف', 'pv.performanceRatio': 'نسبة أداء الألواح (تقدير واحد)', 'pv.performanceRatio.v3': 'نسبة أداء الألواح من الخسائر المذكورة',
  'elec.roomLighting': 'إنارة الغرفة', 'elec.outdoorLighting': 'إنارة الفراغ الخارجي (جدارية)', 'elec.ac.fromCooling': 'تيار المكيّف من حساب التبريد', 'elec.ac.byArea': 'المكيّف من جدول المساحة', 'elec.cable': 'مقطع الكابل',
  'elec.Ca·Cg': 'معامل التخفيض للحرارة والتجميع', 'elec.maxDemand': 'أقصى طلب للتيار', 'elec.mainCable': 'الكابل الرئيسي',
  'qty.bricks_or_blocks': 'عدد الطابوق / البلوك', 'qty.cement_bags_50kg': 'أكياس السمنت 50 كغم', 'qty.sand': 'الرمل', 'qty.gravel': 'الحصى', 'qty.rebar': 'حديد التسليح',
  'qty.floor_tiles': 'كاشي الأرضيات', 'qty.paint_interior_incl_ceilings': 'صبغ داخلي مع السقوف', 'qty.paint_exterior': 'صبغ خارجي', 'qty.doors': 'الأبواب',
  'qty.windows_area': 'مساحة الشبابيك', 'qty.concrete': 'الخرسانة',
};
const FORMULA_EN = {
  'cooling.house': 'House cooling load (sum of room peaks)', 'cooling.unit.peak': 'Room peak cooling load', 'cooling.roof': 'Heat through the roof',
  'cooling.walls': 'Heat through outside walls and doors', 'cooling.sun': 'Sun through the glass', 'cooling.glass': 'Conduction through the glass',
  'cooling.neigh': 'Neighbours, unconditioned rooms and slabs', 'cooling.air': 'Air leaking in (sensible)', 'cooling.people': 'People (sensible)',
  'cooling.inner': 'Lighting and equipment', 'cooling.lat': 'Moisture (latent)', 'cooling.outdoor': 'Outdoor temperature at that hour', 'cooling.peakRange': 'Peak range with the estimates',
  'cooling.shgcEff': 'Solar factor of the glass as installed', 'thermal.U': 'U-value (heat transfer coefficient)', 'thermal.dynamic': 'Decrement and time lag (ISO 13786)',
  'ac.select': 'AC selection', 'pv.performanceRatio': 'PV performance ratio (single estimate)', 'pv.performanceRatio.v3': 'PV performance ratio from the stated losses',
  'elec.roomLighting': 'Room lighting', 'elec.outdoorLighting': 'Lighting of an open-air space (wall lights)', 'elec.ac.fromCooling': 'AC current from the cooling calculation', 'elec.ac.byArea': 'AC from the area table', 'elec.cable': 'Cable size',
  'elec.Ca·Cg': 'Derating for ambient and grouping', 'elec.maxDemand': 'Maximum demand current', 'elec.mainCable': 'Main cable',
  'qty.bricks_or_blocks': 'Bricks / blocks', 'qty.cement_bags_50kg': 'Cement bags 50 kg', 'qty.sand': 'Sand', 'qty.gravel': 'Gravel', 'qty.rebar': 'Reinforcing steel',
  'qty.floor_tiles': 'Floor tiles', 'qty.paint_interior_incl_ceilings': 'Inside paint incl. ceilings', 'qty.paint_exterior': 'Outside paint', 'qty.doors': 'Doors',
  'qty.windows_area': 'Window area', 'qty.concrete': 'Concrete',
};
const IN_AR = {
  roof: 'السطح', walls: 'الجدران', sun: 'الشمس', glass: 'الزجاج', neigh: 'الجيران وغير المكيّف', air: 'الهواء', people: 'الأشخاص', inner: 'الإنارة والأجهزة', lat: 'الرطوبة',
  peakMonth: 'شهر الذروة', peakHour: 'ساعة الذروة', sensibleW: 'المحسوس (واط)', latentW: 'الكامن (واط)',
  roofAreaM2: 'مساحة السطح المكشوف (م²)', U: 'معامل U', decrementAndLag: 'التخميد والتأخير', outdoor: 'حرارة الخارج', roofAbsorptance: 'امتصاص السطح للشمس',
  wallAreaNetM2: 'صافي مساحة الجدران (م²)', doorAreaM2: 'مساحة الأبواب الخارجية (م²)', wallAbsorptance: 'امتصاص الجدار للشمس', lightWell: 'على منور',
  windows: 'عدد الشبابيك', windowAreaM2: 'مساحة الشبابيك (م²)', shgcEffective: 'معامل الشمس الفعلي', Ug: 'U الزجاج', Tin: 'حرارة الغرفة (°م)',
  partyWallM2: 'جدران الجيران (م²)', neighbourSurfaces: 'الأسطح المجاورة لغير المكيّف', wallM2: 'جدار (م²)', doorM2: 'باب داخلي (م²)', ceilingM2: 'سقف (م²)', floorM2: 'أرضية (م²)', floorOutdoorM2: 'أرضية فوق الخارج (م²)', factor: 'مصدر المعامل', k: 'المعامل k', W: 'الحمل (واط)', Uinterior: 'U الجدار الداخلي', slabExposedM2: 'بلاطات مكشوفة (م²)', doorlessOpenings: 'فتحات بلا باب',
  airChangesPerHour: 'تغييرات الهواء بالساعة', floorAreaM2: 'مساحة الأرضية (م²)', wallHeightM: 'ارتفاع الطابق (م)', volumeM3: 'الحجم (م³)',
  occupants: 'عدد الأشخاص', sensibleWPerPerson: 'محسوس لكل شخص (واط)', use: 'الاستعمال', lightingWPerM2: 'إنارة (واط/م²)', equipmentW: 'أجهزة (واط)',
  outdoorHumidityRatio: 'رطوبة الخارج (كغم/كغم)', indoorHumidityRatio: 'رطوبة الداخل (كغم/كغم)', latentWPerPerson: 'كامن لكل شخص (واط)', equipmentLatentW: 'كامن الأجهزة (واط)',
  construction: 'الإنشاء', layers: 'الطبقات', Rse: 'مقاومة السطح الخارجي', Rsi: 'مقاومة السطح الداخلي', sumDoverLambda: 'مجموع السُمك ÷ λ', admittanceY12: 'النفاذية الدورية |Y12|', timeLagH: 'التأخير الزمني (ساعة)',
  film: 'الفيلم', shgcGlass: 'معامل الشمس للزجاج', filmRatio: 'نسبة الفيلم', curtainIAC: 'الستائر (IAC)', shutterFactor: 'الشتر الخارجي',
  Tdb: 'حرارة التصميم (°م)', monthOffset: 'فرق الشهر (كلفن)', DR: 'المدى اليومي (كلفن)', month: 'الشهر', hour: 'الساعة',
  loadW: 'الحمل المطلوب (واط)', loadBeforeMarginW: 'الحمل قبل هامش التصميم (واط)', designMargin: 'هامش التصميم', peakTotalW: 'ذروة الغرفة', houseTotalW: 'حمل البيت', baseW: 'القيمة الأساسية (واط)', lowW: 'الحد الأدنى (واط)', highW: 'الحد الأعلى (واط)', varied: 'القيم التي حُرّكت', peakSensibleW: 'الذروة المحسوسة (واط)',
  shr: 'نسبة المحسوس SHR', capacityFactor: 'معامل السعة عند حرارة التصميم', nominalNeedBTU: 'السعة الاسمية المطلوبة (BTU/س)', deliveredW: 'ما يعطيه المكيّف (واط)', margin: 'المعطى ÷ المطلوب',
};
const IN_EN = {
  roof: 'Roof', walls: 'Walls', sun: 'Sun', glass: 'Glass', neigh: 'Neighbours & unconditioned', air: 'Air', people: 'People', inner: 'Lighting & equipment', lat: 'Moisture',
  peakMonth: 'Peak month', peakHour: 'Peak hour', sensibleW: 'Sensible (W)', latentW: 'Latent (W)',
  roofAreaM2: 'Exposed roof area (m²)', U: 'U-value', decrementAndLag: 'Decrement and lag', outdoor: 'Outdoor temperature', roofAbsorptance: 'Roof solar absorptance',
  wallAreaNetM2: 'Net wall area (m²)', doorAreaM2: 'Outside door area (m²)', wallAbsorptance: 'Wall solar absorptance', lightWell: 'Faces a light well',
  windows: 'Windows', windowAreaM2: 'Window area (m²)', shgcEffective: 'Effective solar factor', Ug: 'Glass U', Tin: 'Room temperature (°C)',
  partyWallM2: 'Party walls (m²)', neighbourSurfaces: 'Surfaces next to uncooled space', wallM2: 'Wall (m²)', doorM2: 'Inside door (m²)', ceilingM2: 'Ceiling (m²)', floorM2: 'Floor (m²)', floorOutdoorM2: 'Floor over outside (m²)', factor: 'Factor row', k: 'Factor k', W: 'Load (W)', Uinterior: 'Inside wall U', slabExposedM2: 'Exposed slabs (m²)', doorlessOpenings: 'Doorless openings',
  airChangesPerHour: 'Air changes per hour', floorAreaM2: 'Floor area (m²)', wallHeightM: 'Storey height (m)', volumeM3: 'Volume (m³)',
  occupants: 'People', sensibleWPerPerson: 'Sensible per person (W)', use: 'Use', lightingWPerM2: 'Lighting (W/m²)', equipmentW: 'Equipment (W)',
  outdoorHumidityRatio: 'Outdoor humidity ratio (kg/kg)', indoorHumidityRatio: 'Indoor humidity ratio (kg/kg)', latentWPerPerson: 'Latent per person (W)', equipmentLatentW: 'Equipment latent (W)',
  construction: 'Construction', layers: 'Layers', Rse: 'Outside surface resistance', Rsi: 'Inside surface resistance', sumDoverLambda: 'Σ thickness ÷ λ', admittanceY12: 'Periodic transmittance |Y12|', timeLagH: 'Time lag (h)',
  film: 'Film', shgcGlass: 'Glass solar factor', filmRatio: 'Film ratio', curtainIAC: 'Curtains (IAC)', shutterFactor: 'Outside shutters',
  Tdb: 'Design temperature (°C)', monthOffset: 'Month offset (K)', DR: 'Daily range (K)', month: 'Month', hour: 'Hour',
  loadW: 'Load to cover (W)', loadBeforeMarginW: 'Load before design margin (W)', designMargin: 'Design margin', peakTotalW: 'Room peak', houseTotalW: 'House load', baseW: 'Base value (W)', lowW: 'Low end (W)', highW: 'High end (W)', varied: 'Values moved', peakSensibleW: 'Sensible peak (W)',
  shr: 'Sensible heat ratio', capacityFactor: 'Capacity factor at design temperature', nominalNeedBTU: 'Nominal capacity needed (BTU/h)', deliveredW: 'Unit delivers (W)', margin: 'Delivered ÷ needed',
};

export const AR = {
  ...pre('trace.status.', STATUS_AR), ...pre('trace.mark.', MARK),
  'trace.statusWhy.verify': 'هذه النتيجة تعتمد على قيمة من جدول في مواصفة مدفوعة لم نستطع قراءته هنا، أو على مصدرين مختلفين. يجب أن يراجعها مهندس (انظر القائمة أدناه).',
  'trace.statusWhy.estimate': 'هذه النتيجة تعتمد على قيمة واحدة على الأقل بلا مصدر (تقدير هندسي). المدى أدناه يبيّن أثر التقديرات حيث حُسب.',
  'trace.statusWhy.user': 'هذه النتيجة تستعمل قيمة غيّرتها أنت.', 'trace.statusWhy.design-rule': 'هذه النتيجة تعتمد على قاعدة اختارتها الأداة وليست قياساً.',
  'trace.statusWhy.referenced': 'كل القيم التي تعتمد عليها هذه النتيجة لها مصدر مذكور.', 'trace.statusWhy.exact': 'هذه النتيجة من أبعاد مخططك فقط.', 'trace.statusWhy.input': '',
  'trace.unnamed': 'قيمة بلا اسم بعد', 'trace.shared': (p) => `أرقام هذا الجزء تعتمد على ${countAr(p.n, 'value')} غير مؤكدة (${p.v} للمراجعة، ${p.e} تقدير)، فلا نكرر علامتها على كل رقم. الرقم الذي يعتمد على قيمة غير مؤكدة أخرى يحمل علامته.`, 'trace.sharedList': 'ما هي؟', 'trace.howOpen': 'اضغط لترى كيف حُسب', 'trace.back': '‹ رجوع', 'trace.close': 'إغلاق', 'trace.formula': 'المعادلة', 'trace.reference': 'المرجع',
  'trace.inputs': 'المُدخلات', 'trace.values': 'القيم المعتمدة', 'trace.mine': 'قيمك أنت المستعملة في هذه النتيجة', 'trace.valuesNote': 'كل قيمة ليست من مخططك: مصدرها وحالتها. الأضعف أولاً.',
  'trace.range': 'المدى مع التقديرات', 'trace.rangeNote': 'حين تتحرك القيم التقديرية ضمن مداها المذكور، كلها معاً في الاتجاه نفسه.',
  'trace.warnings': 'تنبيهات', 'trace.verifyNote': 'يجب مطابقتها مع الجدول المطبوع (قائمة «ما يجب مراجعته» في ملفات المشروع).', 'trace.allowed': (p) => `المسموح ${p.min} – ${p.max}`,
  ...pre('formula.', FORMULA_AR), ...pre('trace.in.', IN_AR),
  'results.defaultCity': (p) => `لم تُحدَّد مدينة: الحساب يفترض بغداد. اختر المدينة في «الأرض والإعدادات».`,
  'results.rangeInputs': (p) => `الذروة تعتمد على ${p.n} من القيم التقديرية، فتظهر كمدى.`,
  'results.wallMismatch': (p) => `سُمك جدار حساب الحرارة (${p.wallCm} سم) يختلف عن نظام البناء للكميات (${p.masonryCm} سم).`,
  'results.blockSpread': 'الجدار من البلوك المجوّف: المصادر تختلف في عزله (R من 0.18 إلى 0.72)، لذلك حمل التبريد له مدى واسع.',
  'results.partsMismatch': (p) => `مجموع الأجزاء ${Math.round(p.sum)} لا يساوي الذروة ${Math.round(p.total)}: خطأ في الأداة.`,
};
export const EN = {
  ...pre('trace.status.', STATUS_EN), ...pre('trace.mark.', MARK),
  'trace.statusWhy.verify': 'This result rests on a value from a table in a paid standard that could not be read here, or on two sources that disagree. An engineer must check it (see the list below).',
  'trace.statusWhy.estimate': 'This result rests on at least one value with no source (an engineering estimate). Where computed, the range below shows what the estimates do.',
  'trace.statusWhy.user': 'This result uses a value you changed.', 'trace.statusWhy.design-rule': 'This result rests on a rule chosen by the tool, not a measurement.',
  'trace.statusWhy.referenced': 'Every value this result rests on has a stated source.', 'trace.statusWhy.exact': 'This result comes from the dimensions of your plan only.', 'trace.statusWhy.input': '',
  'trace.unnamed': 'a value with no name yet', 'trace.shared': (p) => `The numbers here rest on ${p.n} unconfirmed value${p.n === 1 ? '' : 's'} (${p.v} to check, ${p.e} estimate${p.e === 1 ? '' : 's'}), so their mark is not repeated on each number. A number that rests on another unconfirmed value keeps its mark.`, 'trace.sharedList': 'Which?', 'trace.howOpen': 'press to see how it was calculated', 'trace.back': '‹ Back', 'trace.close': 'Close', 'trace.formula': 'Formula', 'trace.reference': 'Reference',
  'trace.inputs': 'Inputs', 'trace.values': 'Values used', 'trace.mine': 'Your own values used in this result', 'trace.valuesNote': 'Every value that is not from your plan: its source and status. Weakest first.',
  'trace.range': 'Range with the estimates', 'trace.rangeNote': 'When the estimate values move within their stated spread, all together in the same direction.',
  'trace.warnings': 'Warnings', 'trace.verifyNote': 'Must be checked against the printed table (the "to verify" list in the project files).', 'trace.allowed': (p) => `allowed ${p.min} – ${p.max}`,
  ...pre('formula.', FORMULA_EN), ...pre('trace.in.', IN_EN),
  'results.defaultCity': () => 'No city chosen: the calculation assumes Baghdad. Choose the city in "Plot & settings".',
  'results.rangeInputs': (p) => `The peak depends on ${p.n} estimate value(s), so it is shown as a range.`,
  'results.wallMismatch': (p) => `The wall used for heat (${p.wallCm} cm) differs from the masonry system used for quantities (${p.masonryCm} cm).`,
  'results.blockSpread': 'Hollow-block wall: sources disagree on its insulation (R from 0.18 to 0.72), so the cooling load has a wide range.',
  'results.partsMismatch': (p) => `The parts add to ${Math.round(p.sum)}, not the peak ${Math.round(p.total)}: a tool error.`,
};
