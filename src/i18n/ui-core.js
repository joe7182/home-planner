// Words for messages the calculation core returns as {key, params} (Phase 4: the sentences that used to be written
// inside the core in Arabic or English). Arabic texts of the plan generator and of the electrical layout are B's own
// sentences word for word (tests/unit/generator.test.js renders them and compares with B's output).
// Room and floor names in params are the generator's or the user's; English translates only generator names.
import { countAr } from './plural.js';
import { enName } from './names.js';
import * as ENERGY from './ui-energy.js';

const MAT_AR = { brickSolid: 'طابوق طيني صلد', thermostone: 'ثرمستون', blockHollow20: 'بلوك مجوّف 20 سم', mortarCement: 'مونة سمنت ورمل', gypsum: 'جص', concreteRC: 'خرسانة مسلحة', roofSoil: 'تراب التسطيح', tileMosaic: 'كاشي موزائيك', eps: 'بوليسترين EPS' };
const MAT_EN = { brickSolid: 'solid clay brick', thermostone: 'Thermostone (AAC)', blockHollow20: 'hollow concrete block 20 cm', mortarCement: 'cement-sand mortar', gypsum: 'gypsum plaster', concreteRC: 'reinforced concrete', roofSoil: 'roof soil fill', tileMosaic: 'mosaic tile', eps: 'EPS insulation' };
const loadName = (D, p) => p.name ?? D['pv.load.' + p.id] ?? p.id;

// a code put into a sentence arrives bidi-isolated (src/ui/app.js): look it up bare
const bare = (v) => String(v ?? '').replace(/[\u2068\u2069]/g, '');
const list = (a, sep) => (Array.isArray(a) ? a : [a]).join(sep);
const enList = (a) => list((Array.isArray(a) ? a : [a]).map(enName), ', ');

const GEN_AR = {
  rowWidth: (p) => `${p.floor}: عرض الأرض لا يكفي لصف ${list(p.rooms, '، ')} بأبعادها الدنيا (${p.need} م مطلوبة، ${p.have} م متاحة) — قلّل غرف هذا الصف أو ادمجها يدوياً.`,
  smallSite: (p) => `المساحة القابلة للبناء صغيرة جداً (${p.w} × ${p.d} م) بعد الارتدادات والحديقة والكراج.`,
  large: (p) => `الأرض كبيرة، فاستُعملت للغرف بدل حوش خلفي كبير أو حدائق داخلية: يغطي الطابق الأرضي ${p.cov} % من الأرض (${p.built} م²؛ النسبة المقصودة نحو ${p.aim} %، قابلة للتعديل${p.cov > p.aim ? '؛ هذا أكثر منها، فتحقّق من حدّ البلدية في منطقتك' : ''}). بقية الأرض: حديقة أمامية عمقها ${p.front} م (${p.frontArea} م²)${p.back > 0 ? `، وخلف البيت ممر خدمة أو ارتداد خلفي عمقه ${p.back} م` : ''}، ومنور أو منوران مجموعهما ${p.wells} م²${p.sides > 0.5 ? `، وارتدادات جانبية ${p.sides} م²` : ''}.`,
  added: (p) => `أُضيفت هذه الغرف لأن الأرض كبيرة: ${list(p.rooms, '، ')}. احذف ما لا تريده.`,
  largeKept: (p) => `الأرض كبيرة لكن الرسم لم يجد ترتيباً يستعمل الأرض كلها وينجح في فحوص المخطط (الإضاءة والتهوية والوصول)، فبقي المخطط كما هو: حوش خلفي ${p.yard} م، وحدائق داخلية ${p.inner} م²، وأكبر منور ${p.well} م².`,
  leftover: (p) => `بقي ${p.m} م من العمق لا تحتاجه الغرف، جُعل ${p.yard} مفتوحاً للسماء. عدّله أو احذفه كما تشاء.`,
  noVoid: (p) => `عرض الأرض لا يكفي لفراغ مزدوج فوق ${p.hall} مع صالة علوية؛ أُلغي الفراغ.`,
  depth: (p) => `${p.floor}: عمق الأرض لا يكفي.`,
  depthFor: (p) => `${p.floor}: عمق الأرض لا يكفي لعمق ${p.room} (${p.need} م).`,
  noPlace: (p) => `${p.floor}: لا مكان لـ${list(p.rooms, '، ')} قبل ${p.before}.`,
  noEnsuite: (p) => `${p.floor}: ${p.room} ضيقة لحمام ملحق بجانبها (تحتاج عرض ${p.need} م)، أُلغي الحمام الملحق.`,
  noDoor: (p) => `${p.floor}: ${p.room} لا يلامس الهول، ضع بابها يدوياً.`,
  noWindow: (p) => `${p.floor}: ${p.room} بلا حائط خارجي، لا شباك.`,
  lowWindows: (p) => `${p.floor}: ${p.room} شبابيكها أقل من ${p.pct}% (${p.have} من ${p.need} م²).`,
  oversize: (p) => `${p.floor}: ${p.room} كبيرة (${p.area} م² مقابل حد أدنى ${p.min}): قسّمها لغرفتين أو كبّر الحوش/الحديقة.`,
};
const r1 = (x) => (typeof x === 'number' ? +x.toFixed(2) : x);
const GEN_EN = {
  rowWidth: (p) => `${enName(p.floor)}: the plot is too narrow for the row ${enList(p.rooms)} at their minimum sizes (${p.need} m needed, ${p.have} m available). Remove rooms from this row or merge them by hand.`,
  smallSite: (p) => `The buildable area is very small (${p.w} × ${p.d} m) after setbacks, garden and garage.`,
  large: (p) => `The plot is large, so the land is used for rooms instead of a big back yard or inner gardens: the ground floor covers ${p.cov} % of the plot (${p.built} m²; the aim is about ${p.aim} %, editable${p.cov > p.aim ? '; this is more, so check your municipality\'s limit' : ''}). The rest of the land: a front garden ${p.front} m deep (${p.frontArea} m²)${p.back > 0 ? `, a service strip or rear setback ${p.back} m deep behind the house` : ''}, light wells of ${p.wells} m² in all${p.sides > 0.5 ? `, and side setbacks of ${p.sides} m²` : ''}.`,
  added: (p) => `These rooms were added because the plot is large: ${enList(p.rooms)}. Delete any you do not want.`,
  largeKept: (p) => `The plot is large, but no layout that uses all of it passed the plan checks (daylight, air, access), so the plan stays as it was: a back yard ${p.yard} m deep, inner gardens of ${p.inner} m², and a largest light well of ${p.well} m².`,
  leftover: (p) => `${p.m} m of depth is not needed by the rooms; it was made into ${enName(p.yard)}, open to the sky. Change or delete it as you like.`,
  noVoid: (p) => `The plot is too narrow for a double-height void over the ${enName(p.hall)} with an upstairs hall; the void was left out.`,
  depth: (p) => `${enName(p.floor)}: the plot is not deep enough.`,
  depthFor: (p) => `${enName(p.floor)}: the plot is not deep enough for the ${enName(p.room)} (${p.need} m).`,
  noPlace: (p) => `${enName(p.floor)}: no room left for ${enList(p.rooms)} before the ${enName(p.before)}.`,
  noEnsuite: (p) => `${enName(p.floor)}: ${enName(p.room)} is too narrow for an en-suite beside it (needs ${p.need} m of width); the en-suite was left out.`,
  noDoor: (p) => `${enName(p.floor)}: ${enName(p.room)} does not touch the hall; place its door by hand.`,
  noWindow: (p) => `${enName(p.floor)}: ${enName(p.room)} has no outside wall, so no window.`,
  lowWindows: (p) => `${enName(p.floor)}: ${enName(p.room)} has windows below ${r1(p.pct)} % of its floor (${p.have} of ${p.need} m²).`,
  oversize: (p) => `${enName(p.floor)}: ${enName(p.room)} is large (${p.area} m² against a minimum of ${p.min}): split it into two rooms or enlarge the yard or garden.`,
};

// the auto layout's changes to the programme (calc/fit.js) and its refusal
const KEEP_AR = 'لتبقى كل غرفة بأقل مساحتها وتنجح فحوص المخطط';
const KEEP_EN = 'so every room keeps its minimum size and passes the plan checks';
const FIT_AR = {
  'fit.bedrooms': (p) => `رُسمت ${countAr(p.built, 'bedroom', { words: true })} بدل ${p.asked === 2 ? 'غرفتَي نوم' : countAr(p.asked, 'bedroom')}: لا تتسع الأرض لأكثر منها ${KEEP_AR}.`,
  'fit.ensuite': (p) => (p.built ? `رُسم ${countAr(p.built, 'ensuite', { words: true })} بدل ${p.asked === 2 ? 'حمامين ملحقين' : countAr(p.asked, 'ensuite')}` : `لم تُرسم حمامات ملحقة (طُلب ${countAr(p.asked, 'ensuite')})`) + `؛ غرف النوم الأخرى تشترك في حمام، ${KEEP_AR}.`,
  'fit.drop.laundry': `لم تُرسم غرفة الغسيل، ${KEEP_AR}.`,
  'fit.drop.open': `لم يُرسم المنور، ${KEEP_AR}.`,
  'fit.drop.dining': `دُمجت غرفة الطعام في الصالة، ${KEEP_AR}.`,
  'fit.drop.majlis2': `رُسم مجلس واحد بدل مجلسين، ${KEEP_AR}.`,
  'fit.drop.guestWC': `لم يُرسم حمام الضيوف عند المدخل، ${KEEP_AR}.`,
  'fit.drop.upperLounge': `لم تُرسم الجلسة في الطابق العلوي، ${KEEP_AR}.`,
  'fit.drop.void': `لم يُرسم الفراغ المزدوج فوق الصالة، ${KEEP_AR}.`,
  'e.noFit': (p) => `لا يتسع ما يبقى للبناء (${p.w} × ${p.d} م بعد الارتدادات) لبيت بأقل مساحات الغرف، حتى بغرفة نوم واحدة. كبّر الأرض أو زد عدد الطوابق أو غيّر أقل المساحات في تبويب الأرض.`,
};
const FIT_EN = {
  'fit.bedrooms': (p) => `${p.built} bedroom${p.built === 1 ? '' : 's'} drawn instead of ${p.asked}: the plot does not take more ${KEEP_EN}.`,
  'fit.ensuite': (p) => (p.built ? `${p.built} en-suite bathroom${p.built === 1 ? '' : 's'} drawn instead of ${p.asked}` : `No en-suite bathrooms drawn (${p.asked} asked)`) + `; the other bedrooms share a bathroom, ${KEEP_EN}.`,
  'fit.drop.laundry': `The laundry was left out, ${KEEP_EN}.`,
  'fit.drop.open': `The light well was left out, ${KEEP_EN}.`,
  'fit.drop.dining': `The dining room was merged into the hall, ${KEEP_EN}.`,
  'fit.drop.majlis2': `One majlis drawn instead of two, ${KEEP_EN}.`,
  'fit.drop.guestWC': `The guest toilet by the entrance was left out, ${KEEP_EN}.`,
  'fit.drop.upperLounge': `The upper floor's sitting room was left out, ${KEEP_EN}.`,
  'fit.drop.void': `The double-height space over the hall was left out, ${KEEP_EN}.`,
  'e.noFit': (p) => `What is left to build on (${p.w} × ${p.d} m after setbacks) does not take a house at the minimum room sizes, even with one bedroom. Use a larger plot, more floors, or change the minimum sizes in the Plot tab.`,
};

const ELB_AR = {
  'w.boardDoorRoom': (p) => `${p.floor}: الباب الخارجي في غرفة لا تصلح للوحة؛ وُضعت اللوحة على حائط ${p.room}.`,
  'w.boardNoDoor': (p) => `${p.floor}: لا باب خارجي: وُضعت اللوحة على حائط ${p.room}. ضع الباب أولاً.`,
  'w.boardNoWall': (p) => `${p.floor}: لا حوائط، لا لوحة.`,
  'w.stripShort': (p) => `${p.floor}: ${p.room} شريط اللاين لايت وحده يعطي ${p.lm} لومن من ${p.need} المطلوبة؛ اختر «لاين لايت + سبوتات» أو شريطاً أقوى.`,
  'w.socketsNoRoom': (p) => `${p.floor}: ${p.room} لم تتسع حوائطها لـ${p.n} أفياش بعيداً عن الأبواب (${p.placed} فقط).`,
  'w.noRoute': (p) => `${p.floor}: ${p.room} لا يصلها مسار على الحوائط.`,
  'w.mainOver125': (p) => `${p.floor}: أقصى الطلب ${p.A} أمبير أكبر من 125 أمبير بعد التنوع؛ يحدد الكهربائي القاطع الرئيسي أو يوزَّع على ثلاثة أطوار.`,
  'w.poolOut': (p) => `${p.floor}: كهرباء المسبح (${p.rooms}) ليست ضمن هذه المخططات، ويصممها مختص؛ لا نقطة على بعد أقل من ${p.keep} م من حافته${p.n ? ` (تُركت نقاط كانت القواعد ستضعها هناك، عددها ${p.n})` : ''}.`,
  'wallLights': (p) => `${p.n} إنارة جدارية`,
  'w.mainOver125All': (p) => `أقصى الطلب بعد التنوع أكبر من 125 أمبير في ${p.items.map((x) => `${x.floor} (${x.A} أمبير)`).join('، ')}؛ يحدد الكهربائي القاطع الرئيسي أو يوزَّع الحمل على ثلاثة أطوار.`,
  'w.radialNoLimit': (p) => `${p.circuit}: لا حد لمساحة الأرضية في السجل لدائرة أفياش ${p.In} أمبير.`,
  'w.heatersTank': 'السخانات أُخذت سخانات خزان بترموستات بنسبة 100٪ (الجدول A2)؛ نسخة سابقة من الأداة استعملتت قاعدة السخان الفوري.',
  'w.heatersInst': 'السخانات أُخذت سخانات فورية (100٪ + 100٪ + 25٪).',
  'w.ac100': 'المكيّفات بنسبة 100٪ من تيارها: قاعدة تصميم محافظة، ليست من الجدول A2.',
  'w.mainNoVdB': 'الكابل الرئيسي: لا تكبير بسبب هبوط الجهد (كما في نسخة سابقة من الأداة).',
  'in.notAppliedB': 'غير مطبّق (نسخة سابقة من الأداة)',
  'in.byLumen': 'طريقة اللومن', 'in.bySpacing': 'شبكة المسافة', 'in.fieldRoom': 'الغرفة كلها', 'in.fieldCove': 'داخل الكرنيش',
  'in.vdUsesIn': 'هبوط الجهد محسوب بتيار القاطع In لا بتيار التصميم Ib (كما في B؛ محافظ)',
  'step.current': 'التيار: أصغر كابل يحقق Iz·Ca·Cg ≥ In',
  'step.vdUp': (p) => `هبوط الجهد أكبر من ${p.max}٪: مقاس أكبر`,
  'step.practice': (p) => `أصغر مقاس في العُرف المتّبع ${p.min} mm²: مقاس أكبر من المحسوب`,
};
const ELB_EN = {
  'w.boardDoorRoom': (p) => `${p.floor}: the outside door is in a room that cannot take the board; the board was put on a wall of ${p.room}.`,
  'w.boardNoDoor': (p) => `${p.floor}: no outside door: the board was put on a wall of ${p.room}. Place the door first.`,
  'w.boardNoWall': (p) => `${p.floor}: no walls, so no board.`,
  'w.stripShort': (p) => `${p.floor}: ${p.room}: the LED strip alone gives ${p.lm} lm of the ${p.need} lm needed; choose "strip + spots" or a stronger strip.`,
  'w.socketsNoRoom': (p) => `${p.floor}: ${p.room}: its walls only fit ${p.placed} of ${p.n} sockets away from the doors.`,
  'w.noRoute': (p) => `${p.floor}: no wall route reaches ${p.room}.`,
  'w.mainOver125': (p) => `${p.floor}: maximum demand ${p.A} A is above 125 A after diversity; the electrician sets the main breaker or splits the load over three phases.`,
  'w.poolOut': (p) => `${p.floor}: the pool's electrics (${p.rooms}) are not in this set; a specialist designs them. No point is placed within ${p.keep} m of its edge${p.n ? ` (${p.n} point${p.n > 1 ? 's' : ''} the rules would have put there left out)` : ''}.`,
  'wallLights': (p) => `${p.n} wall light${p.n === 1 ? '' : 's'}`,
  'w.mainOver125All': (p) => `Maximum demand is above 125 A after diversity on ${p.items.map((x) => `${x.floor} (${x.A} A)`).join(', ')}; the electrician sets the main breakers or splits the load over three phases.`,
  'w.radialNoLimit': (p) => `${p.circuit}: no floor-area limit in the registry for a ${p.In} A socket radial.`,
  'w.heatersTank': 'Water heaters taken as tank (thermostatic) heaters at 100 % (Table A2); an earlier version of this tool used the instantaneous-heater rule.',
  'w.heatersInst': 'Water heaters taken as instantaneous (100 % + 100 % + 25 %).',
  'w.ac100': 'Air conditioners at 100 % of rated current: a conservative design rule, not from Table A2.',
  'w.mainNoVdB': 'Main cable: no upsizing for voltage drop (as in an earlier version of this tool).',
  'in.notAppliedB': 'not applied (earlier version)',
  'in.byLumen': 'the lumen method', 'in.bySpacing': 'the spacing grid', 'in.fieldRoom': 'the whole room', 'in.fieldCove': 'inside the cove',
  'in.vdUsesIn': 'voltage drop uses the breaker rating In, not Ib (as in an earlier version of this tool; conservative)',
  'step.current': 'current: smallest cable with Iz·Ca·Cg ≥ In',
  'step.vdUp': (p) => `voltage drop above ${p.max} %: one size up`,
  'step.practice': (p) => `practice minimum ${p.min} mm²: larger than calculated`,
};

const MISC_AR = {
  "readable.key.mat.roofSoil.c": "الحرارة النوعية لتراب السطح (J/kgK)",
  "readable.key.mat.blockHollow20.R": "المقاومة الحرارية للبلوك المجوّف (m²K/W)",
  "readable.key.design.Tdb": "الحرارة الجافة للتصميم (°م)",
  "readable.key.design.DR": "المدى اليومي للتصميم (ك)",
  "readable.key.design.WB": "الحرارة الرطبة للتصميم (°م)",
  "readable.key.Tdb": "الحرارة الجافة ± (°م)",
  "readable.key.DR": "المدى اليومي ± (ك)",
  "readable.key.WB": "الحرارة الرطبة ± (°م)",
  "readable.key.radiusKm": "نصف قطر المحطات المجاورة (كم)",
  "readable.key.dry": "هواء خارجي أجفّ من الداخل",
  "readable.key.humid": "هواء خارجي أرطب",
  "readable.key.occ": "أشخاص",
  "readable.key.ps": "حرارة محسوسة لكل شخص (W)",
  "readable.key.pl": "حرارة كامنة لكل شخص (W)",
  "readable.key.lw": "إنارة (W/m²)",
  "readable.key.eq": "أجهزة (W)",
  "readable.key.eqL": "أجهزة كامنة (W)",
  "readable.key.cond": "مكيّفة",
  "readable.key.hrs": "ساعات التشغيل",
  "readable.key.5": "أيار",
  "readable.key.6": "حزيران",
  "readable.key.7": "تموز",
  "readable.key.8": "آب",
  "readable.key.9": "أيلول",
  "readable.key.kwh": "kWh",
  "readable.key.dod": "عمق التفريغ",
  "readable.key.v": "الفولتية (V)",
  'readable.rule.both': 'النمطان', 'readable.rule.fixed': 'لا تُوقَف',
  'trace.layer': (p) => `${MAT_AR[bare(p.mat)] || 'مادة'} ${p.mm} مم · λ ${p.lambda}`,
  'pv.in.appliance': (p) => `${loadName(ENERGY.AR, p)}: ${p.W} واط × ${p.n} × ${countAr(p.h, 'hour')}، ${p.night}٪ ليلاً`,
  'view3d.openingSkipped': 'فتحة لم تُرسم في المجسم (لا تتسع في جدارها).',
  'ac.warn.under': (p) => `السعة المختارة ${p.pct}٪ من الحمل (السماحية ${p.tol}٪).`,
  'pv.in.noPvgis': 'لا شيء (لا بيانات PVGIS لهذا المكان)',
  'pv.in.pvgisT2m': (p) => `متوسط حرارة الهواء الشهري T2m من PVGIS (${p.db}، ${p.years})`,
  'pv.warn.prSingle': 'نسبة الأداء تقدير واحد من نسخة سابقة من الأداة (الحرارة والغبار والأسلاك معاً).',
  'pv.warn.prRange': 'الغبار ومعامل الحرارة وحرارة الخلية تقديرات: عدد الألواح يُعرض مدى.',
  'trace.what.roomParts': 'الغرفة وأجزاؤها',
  'trace.what.counterStrip': 'طول حائط المطبخ − 2 × فراغ الطرف (الشريط تحت الخزائن العلوية)',
  'trace.what.roomsStairs': 'الغرف + الدرج',
  'trace.what.roomsTerraces': 'الغرف + التراسات',
  'trace.what.roofUncovered': 'السطح غير المغطى بالدور الأعلى',
  'trace.what.extWalls': 'الجدران الخارجية',
  'trace.what.intWalls': 'الجدران الداخلية',
  'trace.what.roomsStairsAll': 'الغرف + الدرج، كل الأدوار',
};
const MISC_EN = {
  "readable.key.mat.roofSoil.c": "Roof soil specific heat (J/kgK)",
  "readable.key.mat.blockHollow20.R": "Hollow block thermal resistance (m²K/W)",
  "readable.key.design.Tdb": "Design dry bulb (°C)",
  "readable.key.design.DR": "Design daily range (K)",
  "readable.key.design.WB": "Design wet bulb (°C)",
  "readable.key.Tdb": "Dry bulb ± (°C)",
  "readable.key.DR": "Daily range ± (K)",
  "readable.key.WB": "Wet bulb ± (°C)",
  "readable.key.radiusKm": "Radius for neighbouring stations (km)",
  "readable.key.dry": "outside air drier than inside",
  "readable.key.humid": "outside air more humid",
  "readable.key.occ": "people",
  "readable.key.ps": "sensible heat per person (W)",
  "readable.key.pl": "latent heat per person (W)",
  "readable.key.lw": "lighting (W/m²)",
  "readable.key.eq": "equipment (W)",
  "readable.key.eqL": "equipment latent (W)",
  "readable.key.cond": "air-conditioned",
  "readable.key.hrs": "hours of use",
  "readable.key.5": "May",
  "readable.key.6": "June",
  "readable.key.7": "July",
  "readable.key.8": "August",
  "readable.key.9": "September",
  "readable.key.kwh": "kWh",
  "readable.key.dod": "depth of discharge",
  "readable.key.v": "voltage (V)",
  'readable.rule.both': 'both patterns', 'readable.rule.fixed': 'always on',
  'trace.layer': (p) => `${MAT_EN[bare(p.mat)] || 'material'} ${p.mm} mm · λ ${p.lambda}`,
  'pv.in.appliance': (p) => `${loadName(ENERGY.EN, p)}: ${p.W} W × ${p.n} × ${p.h} h, ${p.night} % at night`,
  'view3d.openingSkipped': 'An opening was not drawn in 3D (it does not fit its wall).',
  'ac.warn.under': (p) => `The selected capacity is ${p.pct} % of the load (tolerance ${p.tol} %).`,
  'pv.in.noPvgis': 'none (no PVGIS data for this place)',
  'pv.in.pvgisT2m': (p) => `PVGIS monthly mean air temperature T2m (${p.db}, ${p.years})`,
  'pv.warn.prSingle': "The performance ratio is an earlier version's single estimate (temperature, dust and wiring together).",
  'pv.warn.prRange': 'Dust, temperature coefficient and cell temperature are estimates: the panel count is shown as a range.',
  'trace.what.roomParts': 'room and its parts',
  'trace.what.counterStrip': 'counter wall length − 2 × end gap (strip under the wall cabinets)',
  'trace.what.roomsStairs': 'rooms + stairs',
  'trace.what.roomsTerraces': 'rooms + terraces',
  'trace.what.roofUncovered': 'roof not covered by the floor above',
  'trace.what.extWalls': 'outside walls',
  'trace.what.intWalls': 'inside walls',
  'trace.what.roomsStairsAll': 'rooms + stairs, all floors',
};

// Word values the calculation puts in a trace's inputs (shown in the "how it was calculated" panel). Room kinds,
// roles, circuit types, PV modes and battery types use the editor's and the tabs' own words (src/ui/trace/trace.js
// VAL_NS); these are the rest.
const VAL_AR = {
  day: 'نهار', night: 'ليل', summer: 'صيف', winter: 'شتاء', B: 'قواعد نسخة سابقة من الأداة', v3: 'هذه النسخة', storage: 'سخان خزان', instant: 'سخان فوري',
  spot: 'سبوتات', line: 'لاين لايت', mixed: 'لاين لايت + سبوتات', rectangle: 'مستطيل', polygon: 'مضلع', iraq: 'العراق', gulf: 'الخليج',
  bedDim: 'أقل بُعد لغرفة النوم', corr: 'عرض الممر', '-': '–', ok: 'سليم', note: 'ملاحظة', warn: 'تنبيه', bad: 'مشكلة', terrace: 'تراس', hall: 'هول',
  yard: 'حوش', open: 'منور / حديقة', void: 'فراغ مزدوج', shaft: 'منور', part: 'جزء من غرفة',
};
const VAL_EN = {
  day: 'day', night: 'night', summer: 'summer', winter: 'winter', B: "an earlier version's rules", v3: 'this version', storage: 'tank heater', instant: 'instantaneous heater',
  spot: 'spots', line: 'LED strip', mixed: 'LED strip + spots', rectangle: 'rectangle', polygon: 'polygon', iraq: 'Iraq', gulf: 'Gulf',
  bedDim: 'bedroom least dimension', corr: 'corridor width', '-': '–', ok: 'fine', note: 'note', warn: 'warning', bad: 'problem', terrace: 'terrace', hall: 'hall',
  yard: 'yard', open: 'light well / garden', void: 'double-height void', shaft: 'light well', part: 'part of a room',
};

const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));
export const AR = { ...pre('gen.warn.', GEN_AR), ...pre('gen.', FIT_AR), ...pre('elb.', ELB_AR), ...MISC_AR, ...pre('trace.val.', VAL_AR) };
export const EN = { ...pre('gen.warn.', GEN_EN), ...pre('gen.', FIT_EN), ...pre('elb.', ELB_EN), ...MISC_EN, ...pre('trace.val.', VAL_EN) };
