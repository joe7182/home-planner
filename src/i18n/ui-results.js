// Words of the results shell, the Cooling & AC tab and the Assumptions tab (Phase 3a).
import { countAr } from './plural.js';
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));
const CON_AR = { brick24: 'طابوق 24 سم ملبوخ', block20: 'بلوك مجوّف 20 سم ملبوخ', thermostone20: 'ثرمستون 20 سم ملبوخ', brick12int: 'طابوق 12 سم داخلي (جص على الوجهين)',
  roofBare: 'بلاطة 15 سم فقط', roofTrad: 'كاشي + مونة + تراب 10 سم + بلاطة 15 سم', roofTradEps5: 'التقليدي + EPS 5 سم', roofTradEps10: 'التقليدي + EPS 10 سم' };
const CON_EN = { brick24: '24 cm brick, plastered', block20: '20 cm hollow block, plastered', thermostone20: '20 cm AAC (Thermostone), plastered', brick12int: '12 cm inside brick (gypsum both faces)',
  roofBare: '15 cm slab only', roofTrad: 'tiles + mortar + 10 cm soil + 15 cm slab', roofTradEps5: 'traditional + 5 cm EPS', roofTradEps10: 'traditional + 10 cm EPS' };
const GLASS_AR = { s4: 'مفرد شفاف 4 مم', s6: 'مفرد شفاف 6 مم', s10: 'مفرد شفاف 10 مم', st6: 'مفرد ملوّن 6 مم', sr6: 'مفرد عاكس 6 مم', d6: 'مزدوج شفاف 6-12-6', dt: 'مزدوج ملوّن', dr: 'مزدوج عاكس', dle: 'مزدوج Low-E للتحكم الشمسي', dlp: 'مزدوج Low-E عادي' };
const GLASS_EN = { s4: 'single clear 4 mm', s6: 'single clear 6 mm', s10: 'single clear 10 mm', st6: 'single tinted 6 mm', sr6: 'single reflective 6 mm', d6: 'double clear 6-12-6', dt: 'double tinted', dr: 'double reflective', dle: 'double Low-E solar control', dlp: 'double Low-E standard' };
const FILM_AR = { none: 'بدون فيلم', c70: 'سيراميك · ضوء 70%', c50: 'سيراميك · ضوء 50%', c35: 'سيراميك · ضوء 35%', c20: 'سيراميك · ضوء 20%', d35: 'مصبوغ · ضوء 35%', d20: 'مصبوغ · ضوء 20%', d5: 'مصبوغ · ضوء 5%', r35: 'عاكس فضي · ضوء 35%', r15: 'عاكس فضي · ضوء 15%' };
const FILM_EN = { none: 'no film', c70: 'ceramic · 70 % light', c50: 'ceramic · 50 % light', c35: 'ceramic · 35 % light', c20: 'ceramic · 20 % light', d35: 'dyed · 35 % light', d20: 'dyed · 20 % light', d5: 'dyed · 5 % light', r35: 'silver reflective · 35 % light', r15: 'silver reflective · 15 % light' };
const CUR_AR = { none: 'بدون ستائر', light: 'ستائر خفيفة', blind: 'ستائر شرائح', heavy: 'ستائر ثقيلة مغلقة' };
const CUR_EN = { none: 'no curtains', light: 'light curtains', blind: 'blinds', heavy: 'heavy closed curtains' };
const MAS_AR = { iraq: 'طابوق عراقي 24 سم', gulf: 'بلوك 20 سم (خليجي)', gulf15: 'بلوك 15 سم', aac: 'ثرمستون 20 سم', red: 'طابوق أحمر 25 سم' };
const MAS_EN = { iraq: 'Iraqi brick 24 cm', gulf: '20 cm block (Gulf)', gulf15: '15 cm block', aac: '20 cm AAC', red: 'red brick 25 cm' };
const AC_AR = { std: 'عادي (سعته على 35°م)', t3: 'T3 للمناخ الحار', inv: 'انفرتر T3' };
const AC_EN = { std: 'standard (rated at 35 °C)', t3: 'T3 hot-climate', inv: 'inverter T3' };
const TAB_AR = { points: 'نقاط الكهرباء', cooling: 'التبريد والمكيّفات', sun: 'الشمس', upgrades: 'الزجاج والتحسينات', pv: 'الألواح الشمسية', quantities: 'الكميات والكلفة', electrical: 'الكهرباء', checks: 'فحص المخطط', assumptions: 'القيم المعتمدة' };
const TAB_EN = { points: 'Electrical points', cooling: 'Cooling & AC', sun: 'Sun', upgrades: 'Glass & upgrades', pv: 'Solar PV', quantities: 'Quantities & cost', electrical: 'Electrical', checks: 'Plan checks', assumptions: 'Values used' };
const SET_AR = { wall: 'الجدار الخارجي', roof: 'السطح', interior: 'الجدار الداخلي', glass: 'الزجاج', film: 'فيلم الزجاج', curtain: 'الستائر', shutters: 'شتر خارجي يُغلق وقت الشمس', acUnit: 'نوع المكيّف', masonry: 'نظام البناء (للكميات)' };
const SET_EN = { wall: 'Outside wall', roof: 'Roof', interior: 'Inside wall', glass: 'Glass', film: 'Window film', curtain: 'Curtains', shutters: 'Outside shutters closed in sun hours', acUnit: 'AC type', masonry: 'Masonry system (quantities)' };

export const AR = {
  ...pre('opt.wall.', CON_AR), ...pre('opt.roof.', CON_AR), ...pre('opt.interior.', CON_AR), ...pre('opt.glass.', GLASS_AR), ...pre('opt.film.', FILM_AR),
  ...pre('opt.curtain.', CUR_AR), ...pre('opt.masonry.', MAS_AR), ...pre('opt.acUnit.', AC_AR), ...pre('res.tab.', TAB_AR), ...pre('res.set.', SET_AR),
  'res.settings': 'اختيارات الحساب', 'res.assumed': 'مفترض', 'res.assumedNote': 'القيم المعلّمة «مفترض» لم تخترها بعد؛ الحساب يستعمل القيمة الظاهرة.',
  'res.empty': 'لا توجد غرف بعد. ارسم الغرف في «المخطط» أو ولّد مخططاً أو استورد واحداً.', 'res.notYet': 'هذا القسم لم يُبنَ بعد في هذه النسخة.',
  'res.error': (p) => 'تعذّر الحساب: ' + p.msg, 'res.legend': 'كل رقم مسطّر يُفتح بالضغط ليُظهر كيف حُسب. العلامة بجانبه حالته:',
  'res.time': (p) => `حُسب في ${p.ms} م.ث`,
  'res.calcFrom': (p) => `هذا المشروع حُفظ بنسخة حسابات ${p.saved}. النتائج هنا محسوبة بالنسخة ${p.current}، فقد تختلف عمّا رأيته حين حفظته (التغييرات في CHANGELOG).`,
  'cool.method': 'الطريقة: حساب ساعي مبسّط بمنحنى المدى اليومي لـ ASHRAE ودرجة حرارة الشمس-الهواء؛ الجدران والسطح بطريقة EN ISO 13786.',
  'cool.total': 'حمل التبريد للبيت', 'cool.totalNote': 'مجموع ذروات الغرف (كل غرفة في ساعة ذروتها)؛ ذروة البيت في ساعة واحدة أقل من هذا أو تساويه. يُستعمل لاختيار المكيّفات غرفةً غرفة.',
  'cool.range': 'المدى مع التقديرات', 'cool.acCount': 'المكيّفات', 'cool.acSum': (p) => `${countAr(p.n, 'ac')} · مجموع ${p.btu} BTU/س`,
  'cool.blockTitle': 'تنبيه: جدار بلوك مجوّف', 'cool.block': (p) => `المصادر تختلف كثيراً في عزل البلوك المجوّف (R بين 0.18 و 0.72 م²·ك/واط). لذلك حمل التبريد بين ${p.low} و ${p.high} واط (عرض ${p.pct}٪ من القيمة الأساسية، و${p.pctLow}٪ فوق الحد الأدنى). اطلب من مورّد البلوك قيمة R مقاسة.`,
  'cool.col.floor': 'الطابق', 'cool.col.room': 'الغرفة', 'cool.col.area': 'م²', 'cool.col.peak': 'الذروة', 'cool.col.when': 'الشهر/الساعة', 'cool.col.range': 'المدى (واط)',
  'cool.noHeating': 'هذا حمل التبريد في الصيف فقط؛ حمل التدفئة في الشتاء لا تحسبه هذه النسخة (مخطط لمرحلة لاحقة).',
  'cool.neighTop': (p) => `هذا أكبر جزء من الذروة في ${p.n} من ${countAr(p.of, "room")}.`,
  'cool.neighWhy': 'هذا الجزء كبير لأن فرق الحرارة في الذروة نحو 25 درجة، والجدران الداخلية غير معزولة، ومساحتها المجاورة للحمّامات والممرات والدرج كبيرة؛ نفترض أن هذه الأماكن غير المكيّفة في منتصف المسافة بين حرارة الغرفة والخارج (k = 0.5، تقدير)، ويمكنك تغييره هنا:',
  'cool.k.cooling.unconditionedFactor': 'k غرفة غير مكيّفة (حمام، ممر، مخزن):', 'cool.k.cooling.stairsFactor': 'k بيت الدرج:', 'cool.k.cooling.partyFactor': 'k جدار الجار:',
  'cool.col.wm2': 'واط/م²', 'cool.col.ac': 'المكيّف', 'cool.col.margin': 'المعطى ÷ المطلوب', 'cool.col.top': 'أكبر جزء', 'cool.parts': 'أجزاء الذروة',
  'cool.uLine': (p) => `U الجدار ${p.wall} · U السطح ${p.roof} · معامل شمس الزجاج ${p.shgc}`,
  'cool.none': 'لا توجد غرف مكيّفة في المخطط.',
  'asm.title': 'كل القيم التي تعتمد عليها الحسابات', 'asm.note': 'القيم التي ليست من مخططك: مصدرها وحالتها. غيّر قيمة لترى أثرها؛ القيمة المغيّرة تُعلّم «قيمتك» في كل نتيجة تستعملها، ويمكن إرجاعها.',
  'asm.search': 'بحث', 'asm.onlyUsed': 'فقط ما تستعمله النتائج المعروضة', 'asm.onlyChanged': 'فقط ما غيّرته', 'asm.onlyWeak': 'فقط «يُراجَع» و«تقدير»',
  'asm.col.key': 'المفتاح', 'asm.col.value': 'القيمة', 'asm.col.status': 'الحالة', 'asm.col.source': 'المصدر', 'asm.reset': 'إرجاع', 'asm.resetAll': 'إرجاع كل القيم',
  'asm.changed': (p) => `${countAr(p.n, 'value')} غيّرتها`, 'asm.readOnly': 'قيمة مركّبة: تعديلها في نسخة لاحقة.', 'asm.default': (p) => 'الافتراضي ' + p.v, 'asm.count': (p) => `${p.n} من ${p.all}`, 'asm.bad': (p) => `لم تُقبل القيمة لـ ${p.key}: ${p.why}`,
};
export const EN = {
  ...pre('opt.wall.', CON_EN), ...pre('opt.roof.', CON_EN), ...pre('opt.interior.', CON_EN), ...pre('opt.glass.', GLASS_EN), ...pre('opt.film.', FILM_EN),
  ...pre('opt.curtain.', CUR_EN), ...pre('opt.masonry.', MAS_EN), ...pre('opt.acUnit.', AC_EN), ...pre('res.tab.', TAB_EN), ...pre('res.set.', SET_EN),
  'res.settings': 'Calculation choices', 'res.assumed': 'assumed', 'res.assumedNote': 'Choices marked "assumed" are not chosen yet; the calculation uses the value shown.',
  'res.empty': 'No rooms yet. Draw rooms in "Plan", generate a plan or import one.', 'res.notYet': 'This section is not built yet in this version.',
  'res.error': (p) => 'Could not calculate: ' + p.msg, 'res.legend': 'Every underlined number opens to show how it was calculated. The mark next to it is its status:',
  'res.time': (p) => `calculated in ${p.ms} ms`,
  'res.calcFrom': (p) => `This project was saved with calculation version ${p.saved}. The results here are worked out with ${p.current}, so they may differ from what you saw when you saved it (changes in CHANGELOG).`,
  'cool.method': 'Method: simplified hourly method using the ASHRAE daily-range profile and sol-air temperature; walls and roof by EN ISO 13786.',
  'cool.total': 'House cooling load', 'cool.totalNote': 'Sum of room peaks (each room at its own peak hour); the house peak at one hour is at most this. Used to choose the ACs room by room.',
  'cool.range': 'Range with the estimates', 'cool.acCount': 'Air conditioners', 'cool.acSum': (p) => `${p.n} units · ${p.btu} BTU/h in total`,
  'cool.blockTitle': 'Note: hollow-block wall', 'cool.block': (p) => `Sources disagree widely on the insulation of hollow concrete block (R from 0.18 to 0.72 m²K/W). So the cooling load lies between ${p.low} and ${p.high} W (a band of ${p.pct} % of the base value, ${p.pctLow} % above the low end). Ask the block supplier for a measured R.`,
  'cool.col.floor': 'Floor', 'cool.col.room': 'Room', 'cool.col.area': 'm²', 'cool.col.peak': 'Peak', 'cool.col.when': 'Month/hour', 'cool.col.range': 'Range (W)',
  'cool.noHeating': 'This is the summer cooling load only; this version does not calculate the winter heating load (planned for a later phase).',
  'cool.neighTop': (p) => `This is the largest part of the peak in ${p.n} of ${p.of} rooms.`,
  'cool.neighWhy': 'This part is large because the peak outdoor–indoor difference is about 25 K, the inside walls are uninsulated, and much of their area faces baths, corridors and stairs; these uncooled spaces are assumed halfway between room and outdoor temperature (k = 0.5, an estimate), which you can change here:',
  'cool.k.cooling.unconditionedFactor': 'k uncooled room (bath, corridor, store):', 'cool.k.cooling.stairsFactor': 'k stair well:', 'cool.k.cooling.partyFactor': 'k neighbour\'s wall:',
  'cool.col.wm2': 'W/m²', 'cool.col.ac': 'AC', 'cool.col.margin': 'Delivered ÷ needed', 'cool.col.top': 'Largest part', 'cool.parts': 'Parts of the peak',
  'cool.uLine': (p) => `Wall U ${p.wall} · roof U ${p.roof} · glass solar factor ${p.shgc}`,
  'cool.none': 'There are no cooled rooms in the plan.',
  'asm.title': 'Every value the calculations rest on', 'asm.note': 'The values that are not from your plan: their source and status. Change a value to see its effect; a changed value is marked "your value" in every result that uses it, and can be reset.',
  'asm.search': 'Search', 'asm.onlyUsed': 'Only those used by the results shown', 'asm.onlyChanged': 'Only those you changed', 'asm.onlyWeak': 'Only "verify" and "estimate"',
  'asm.col.key': 'Key', 'asm.col.value': 'Value', 'asm.col.status': 'Status', 'asm.col.source': 'Source', 'asm.reset': 'Reset', 'asm.resetAll': 'Reset all values',
  'asm.changed': (p) => `${p.n} value(s) you changed`, 'asm.readOnly': 'Compound value: editing comes in a later version.', 'asm.default': (p) => 'default ' + p.v, 'asm.count': (p) => `${p.n} of ${p.all}`, 'asm.bad': (p) => `Value for ${p.key} not accepted: ${p.why}`,
};
