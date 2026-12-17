// Words of the schedule exports (src/core/export/tables.js): bill of quantities, load schedule, panel schedule, door
// and window schedule. Every key starts with "xt.". Existing words are reused where they exist (qtb.*, elb.*,
// trace.status.*, formula.qty.*).
import { countAr } from './plural.js';
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));

const XT_AR = {
  // column headings
  'col.code': 'الرمز', 'col.unit': 'الوحدة', 'col.low': 'الحد الأدنى', 'col.high': 'الحد الأعلى', 'col.status': 'الحالة',
  'col.price': 'سعر الوحدة', 'col.cost': 'الكلفة', 'col.costLow': 'أدنى كلفة', 'col.costHigh': 'أعلى كلفة',
  'col.floor': 'الطابق', 'col.load': 'الحمل الموصول', 'col.vdLimit': 'حد هبوط الجهد', 'col.warnings': 'تنبيهات',
  'col.board': 'اللوحة', 'col.item': 'البند', 'col.desc': 'الوصف', 'col.circuits': 'عدد الدوائر', 'col.current': 'التيار', 'col.note': 'ملاحظة',
  'col.mark': 'الرمز', 'col.id': 'المعرّف', 'col.type': 'النوع', 'col.sideA': 'الغرفة (الجهة الأولى)', 'col.sideB': 'الجهة الثانية',
  'col.count': 'العدد', 'col.width': 'العرض', 'col.height': 'الارتفاع', 'col.sill': 'ارتفاع الجلسة', 'col.area': 'المساحة (عرض × ارتفاع)', 'col.glass': 'مساحة الزجاج',
  // bill of quantities
  'boq.title': 'جدول الكميات', 'boq.total': 'المجموع (البنود المسعّرة فقط)', 'boq.totalNone': 'المجموع: لا أسعار بعد',
  'boq.rangeNote': 'الحد الأدنى والأعلى: الكمية حين تُحرَّك قيم التقدير (الهدر، معاملات الحجم الجاف، حديد التسليح …) ضمن مداها المذكور. بند بلا مدى لا يعتمد على تقدير.',
  'boq.priced': (p) => `الأسعار أسعارك أنت (${p.cur})؛ ${p.n} من ${p.all} بنود مسعّرة. لا توجد أسعار مضمّنة في الأداة: خانة الكلفة فارغة لكل بند بلا سعر.`,
  'boq.perM2': (p) => `الكلفة لكل م² من مساحة الأرضية (${p.area} م²): ${p.v} ${p.cur}، للبنود المسعّرة فقط.`,
  'boq.concrete': 'الخرسانة لا تُسعَّر وحدها: سعرها داخل الإسمنت والرمل والحصى.',
  // load schedule
  'loads.title': 'جدول الأحمال', 'load.floorTotal': 'مجموع الطابق', 'load.total': 'المجموع', 'load.circuits': (p) => `${countAr(p.n, 'circuit')}`,
  'load.cond': (p) => `ظروف الكابلات لكل الدوائر: حرارة المحيط ${p.t}°م ← Ca = ${p.Ca}؛ ${countAr(p.n, 'circuit')} متجمعة ← Cg = ${p.Cg} (${p.st}).`,
  'load.loadNote': 'الحمل الموصول: الإنارة = واط غرفها؛ السخان والطباخ = قدرتهما في القيم المعتمدة؛ المكيّف = قدرته الكهربائية من حساب التبريد. دوائر الأفياش ومكيّفات جدول المساحة بلا حمل معروف فخانتها فارغة، وتيار التصميم لدائرة الأفياش هو تيار قاطعها.',
  'load.sumNote': 'مجموع تيارات التصميم ومجموع القواطع ليسا أقصى الطلب: أقصى الطلب بعد التنوع في جدول اللوحات. مجموع الحمل الموصول يشمل الدوائر التي لها حمل معروف فقط.',
  // panel schedule
  'panels.title': 'جدول اللوحات', 'panel.board': 'اللوحة', 'panel.mainBoard': 'لوحة رئيسية', 'panel.subBoard': 'لوحة فرعية',
  'panel.how': (p) => `أقصى الطلب بعد التنوع (IET On-Site Guide، الجدول A2): إنارة ${p.light} + أفياش ${p.sockets} + سخانات ${p.heaters} + طباخ ${p.cooker} + مكيّفات ${p.ac} = ${p.div} أمبير؛ × ${p.extra} = ${p.total} أمبير؛ القاطع الرئيسي أصغر قاطع لا يقل عنه.`,
  'panel.noMain': (p) => `أقصى الطلب ${p.A} أمبير أكبر من أكبر قاطع رئيسي في القائمة: يحدده الكهربائي.`,
  'panel.d.light': 'الطلب: الإنارة', 'panel.d.sockets': 'الطلب: الأفياش', 'panel.d.heaters': 'الطلب: السخانات', 'panel.d.cooker': 'الطلب: الطباخ', 'panel.d.ac': 'الطلب: المكيّفات',
  'panel.d.div': 'المجموع بعد التنوع',
  'panel.r.light': (p) => `${p.pct}٪ من مجموع تيار الإنارة`,
  'panel.r.sockets': (p) => `${p.largest}٪ من أكبر دائرة + ${p.others}٪ من كل دائرة أخرى (تيار القاطع)`,
  'panel.r.heatersTank': (p) => `سخانات خزان: ${p.pct}٪ من الحمل الكامل`,
  'panel.r.heatersInst': (p) => `سخانات فورية: ${p.first}٪ + ${p.second}٪ + ${p.rest}٪ للباقي`,
  'panel.r.cooker': (p) => `${p.first} أمبير + ${p.rest}٪ من الباقي`,
  'panel.r.ac': (p) => `${p.pct}٪ من تيار المكيّفات (قاعدة تصميم، ليست من الجدول A2)`,
  'panel.r.div': 'مجموع البنود الخمسة أعلاه',
  'panel.r.total': (p) => `المجموع بعد التنوع × ${p.f}`,
  'panel.boardTotal': 'مجموع اللوحة', 'panel.sumNote': 'مجموع تيارات التصميم ومجموع القواطع (ليس أقصى الطلب)',
  'panel.boards': (p) => `${countAr(p.n, 'board')}`,
  'panel.intro': 'لكل لوحة: مكانها، القاطع الرئيسي والكابل الرئيسي، أقصى الطلب وكيف حُسب، ثم دوائرها بقواطعها وكابلاتها، ثم بنود الطلب، ثم المجموع.',
  'panel.perBoard': 'أقصى الطلب محسوب لكل لوحة من دوائرها هي فقط، كما في تبويب الكهرباء؛ لا يُجمع بين الطوابق.',
  // door and window schedule
  'openings.title': 'جدول الأبواب والشبابيك', 'op.door': 'باب', 'op.window': 'شباك', 'op.opening': 'فتحة بلا باب', 'op.outside': 'الخارج',
  'op.notPlaced': (p) => `لم توضع على جدار (${p.reason})؛ ليست في المجاميع.`,
  'op.why.room-missing': 'الغرفة غير موجودة', 'op.why.edge-missing': 'الضلع غير موجود', 'op.why.no-wall': 'لا جدار في مكانها',
  'op.why.too-wide': 'أعرض من الجدار', 'op.why.too-tall': 'أعلى من الجدار', 'op.why.other': 'سبب آخر',
  'op.allFloors': 'كل الطوابق', 'op.subtotal': 'المجموع حسب النوع', 'op.all': 'كل الفتحات',
  'op.markRule': 'الرموز: في كل طابق، بترتيب حفظ الفتحات، الأبواب D1 وD2 …، والشبابيك W1 وW2 …، والفتحات بلا باب O1 وO2 …؛ يبدأ الترقيم من جديد في كل طابق (عمود الطابق يميّزها).',
  'op.sides': 'الجهة الأولى هي الغرفة التي رُسمت عليها الفتحة، والثانية ما على الجهة الأخرى من الجدار (غرفة أو الخارج).',
  'op.glassNote': (p) => `مساحة الزجاج = العرض × الارتفاع × ${p.f} (نسبة الزجاج من الفتحة بعد الإطار، ${p.st})؛ لذلك حالة صفوف الشبابيك هي حالة هذه النسبة.`,
  'op.qtyLink': 'مجموع عدد الأبواب ومجموع مساحة الشبابيك هما بندا «الأبواب» و«مساحة الشبابيك» في جدول الكميات.',
  'op.notPlacedNote': 'فتحة لم توضع على جدار لا تدخل في الكميات ولا في المجاميع.',
  // shared
  'note.status': 'الحالة: أضعف قيمة يعتمد عليها الصف («يُراجَع» ثم «تقدير» ثم «قيمتك» ثم «قاعدة تصميم» ثم «بمصدر» ثم «من مخططك»). افتح الرقم في الأداة لترى مصدره.',
  'note.numbers': 'الأرقام: فاصلة عشرية نقطة، بلا فاصل للآلاف. ملف CSV يقرّب كل عمود إلى عدد المنازل المبيّن؛ ملف XLSX يحفظ القيمة كاملة.',
};

const XT_EN = {
  // column headings
  'col.code': 'Code', 'col.unit': 'Unit', 'col.low': 'Low', 'col.high': 'High', 'col.status': 'Status',
  'col.price': 'Unit price', 'col.cost': 'Cost', 'col.costLow': 'Low cost', 'col.costHigh': 'High cost',
  'col.floor': 'Floor', 'col.load': 'Connected load', 'col.vdLimit': 'Voltage drop limit', 'col.warnings': 'Warnings',
  'col.board': 'Board', 'col.item': 'Item', 'col.desc': 'Description', 'col.circuits': 'Circuits', 'col.current': 'Current', 'col.note': 'Note',
  'col.mark': 'Mark', 'col.id': 'Id', 'col.type': 'Type', 'col.sideA': 'Room (side 1)', 'col.sideB': 'Side 2',
  'col.count': 'Count', 'col.width': 'Width', 'col.height': 'Height', 'col.sill': 'Sill height', 'col.area': 'Area (width × height)', 'col.glass': 'Glass area',
  // bill of quantities
  'boq.title': 'Bill of quantities', 'boq.total': 'Total (priced items only)', 'boq.totalNone': 'Total: no prices yet',
  'boq.rangeNote': 'Low and high: the quantity when the estimate values (waste, dry-volume factors, rebar …) are moved within their stated spread. An item with no range rests on no estimate.',
  'boq.priced': (p) => `Prices are your own (${p.cur}); ${p.n} of ${p.all} items priced. The tool has no built-in prices: the cost cells of an item without a price are empty.`,
  'boq.perM2': (p) => `Cost per m² of floor area (${p.area} m²): ${p.v} ${p.cur}, priced items only.`,
  'boq.concrete': 'Concrete is not priced on its own: its price is in the cement, sand and gravel.',
  // load schedule
  'loads.title': 'Load schedule', 'load.floorTotal': 'Floor total', 'load.total': 'Total', 'load.circuits': (p) => `${p.n} circuit(s)`,
  'load.cond': (p) => `Cable conditions for every circuit: ambient ${p.t} °C → Ca = ${p.Ca}; ${p.n} circuit(s) grouped → Cg = ${p.Cg} (${p.st}).`,
  'load.loadNote': 'Connected load: lighting = the watts of its rooms; water heater and cooker = their power in the values used; AC = its electric power from the cooling calculation. Socket circuits and ACs from the area table have no known load, so the cell is empty; a socket circuit\'s design current is its breaker rating.',
  'load.sumNote': 'The sums of design currents and of breakers are not the maximum demand: the demand after diversity is in the panel schedule. The connected-load sum covers only circuits with a known load.',
  // panel schedule
  'panels.title': 'Panel schedule', 'panel.board': 'Board', 'panel.mainBoard': 'Main board', 'panel.subBoard': 'Sub-board',
  'panel.how': (p) => `Maximum demand after diversity (IET On-Site Guide, Table A2): lighting ${p.light} + sockets ${p.sockets} + water heaters ${p.heaters} + cooker ${p.cooker} + ACs ${p.ac} = ${p.div} A; × ${p.extra} = ${p.total} A; the main breaker is the smallest rating not below it.`,
  'panel.noMain': (p) => `The maximum demand of ${p.A} A is above the largest main breaker listed: the electrician chooses it.`,
  'panel.d.light': 'Demand: lighting', 'panel.d.sockets': 'Demand: sockets', 'panel.d.heaters': 'Demand: water heaters', 'panel.d.cooker': 'Demand: cooker', 'panel.d.ac': 'Demand: ACs',
  'panel.d.div': 'Sum after diversity',
  'panel.r.light': (p) => `${p.pct} % of the total lighting current`,
  'panel.r.sockets': (p) => `${p.largest} % of the largest circuit + ${p.others} % of every other (breaker rating)`,
  'panel.r.heatersTank': (p) => `tank heaters: ${p.pct} % of full load`,
  'panel.r.heatersInst': (p) => `instantaneous heaters: ${p.first} % + ${p.second} % + ${p.rest} % of the rest`,
  'panel.r.cooker': (p) => `${p.first} A + ${p.rest} % of the rest`,
  'panel.r.ac': (p) => `${p.pct} % of the AC current (a design rule, not from Table A2)`,
  'panel.r.div': 'sum of the five lines above',
  'panel.r.total': (p) => `sum after diversity × ${p.f}`,
  'panel.boardTotal': 'Board total', 'panel.sumNote': 'sum of design currents and of breakers (not the demand)',
  'panel.boards': (p) => `${p.n} board(s)`,
  'panel.intro': 'For each board: where it is, the main breaker and main cable, the maximum demand and how it was found, then its circuits with breaker and cable, then the demand lines, then the totals.',
  'panel.perBoard': 'The maximum demand of each board is found from its own circuits only, as in the electrical tab; it is not added up across floors.',
  // door and window schedule
  'openings.title': 'Door and window schedule', 'op.door': 'Door', 'op.window': 'Window', 'op.opening': 'Doorless opening', 'op.outside': 'Outside',
  'op.notPlaced': (p) => `Not placed on a wall (${p.reason}); left out of the totals.`,
  'op.why.room-missing': 'room missing', 'op.why.edge-missing': 'edge missing', 'op.why.no-wall': 'no wall there',
  'op.why.too-wide': 'wider than the wall', 'op.why.too-tall': 'taller than the wall', 'op.why.other': 'other reason',
  'op.allFloors': 'All floors', 'op.subtotal': 'Total by type', 'op.all': 'All openings',
  'op.markRule': 'Marks: on each floor, in the order the openings are saved, doors are D1, D2 …, windows W1, W2 …, doorless openings O1, O2 …; the numbers start again on every floor (the floor column tells them apart).',
  'op.sides': 'Side 1 is the room the opening was drawn on; side 2 is what lies on the other side of the wall (a room or the outside).',
  'op.glassNote': (p) => `Glass area = width × height × ${p.f} (share of the opening that is glass after the frame, ${p.st}); so the window rows carry the status of that share.`,
  'op.qtyLink': 'The door count and the window area totals are the "doors" and "window area" items of the bill of quantities.',
  'op.notPlacedNote': 'An opening that is not placed on a wall is in neither the quantities nor the totals.',
  // shared
  'note.status': 'Status: the weakest value the row rests on ("verify", then "estimate", "your value", "design rule", "referenced", "from your plan"). Open the number in the tool to see where it comes from.',
  'note.numbers': 'Numbers: dot as decimal mark, no thousands separator. The CSV file rounds each column to the decimals shown; the XLSX file keeps the full value.',
};

export const AR = pre('xt.', XT_AR);
export const EN = pre('xt.', XT_EN);
