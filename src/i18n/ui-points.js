// Words of the Phase 7 electrical points: point types, walls, references, the rules a point can break, the furniture
// the tool proposes, the Points tab, the schedule, and the warnings of calc/points.js (elp.w.*).
import { countAr, countEn } from './plural.js';
const TYPE_AR = {
  light: 'نقطة إنارة (سقف)', strip: 'شريط إنارة', switch: 'مفتاح إنارة', socket: 'فيش', bedside: 'فيش جانب السرير', tv: 'فيش التلفاز', data: 'نقطة بيانات (إنترنت)',
  counter: 'فيش سطح المطبخ', fridge: 'فيش الثلاجة', washer: 'فيش الغسالة', hood: 'فيش الشفاط', cooker: 'نقطة الطباخ', shaver: 'فيش ماكينة الحلاقة', heater: 'نقطة السخان',
  ac: 'نقطة المكيّف', board: 'لوحة التوزيع', wlight: 'إنارة جدارية خارجية (مقاومة للماء)', socketOut: 'فيش خارجي مقاوم للماء',
};
const TYPE_EN = {
  light: 'light point (ceiling)', strip: 'LED strip', switch: 'light switch', socket: 'socket', bedside: 'bedside socket', tv: 'TV socket', data: 'data point (internet)',
  counter: 'worktop socket', fridge: 'fridge socket', washer: 'washing machine socket', hood: 'cooker hood socket', cooker: 'cooker point', shaver: 'shaver supply', heater: 'water heater point',
  ac: 'air conditioner point', board: 'distribution board', wlight: 'outdoor wall light (weatherproof)', socketOut: 'weatherproof outdoor socket',
};
const RULE_AR = {
  latch: 'ليس على جهة فتح الباب: لا مكان له هناك (الحائط قصير أو مفتوح)',
  corner: 'قريبة جداً من الزاوية', offFace: 'خارج حائطها', height: 'ارتفاعها خارج الحائط', opening: 'داخل فتحة باب أو قريبة منها', window: 'في عرض شباك',
  doorLeaf: 'خلف درفة الباب', wardrobe: 'خلف الدولاب', bed: 'خلف رأس السرير', worktop: 'خلف سطح المطبخ تحت ارتفاعه', zone1: 'في المنطقة 1 للدش',
  zone2: 'في المنطقة 2 للدش', socketZone: 'فيش على أقل من 3 م من المنطقة 1', clash: 'فوق نقطة أخرى',
  acHob: 'المكيّف قريب من الشفاط أو الطباخ', acTv: 'المكيّف فوق التلفاز', acBed: 'المكيّف فوق رأس السرير',
};
const RULE_EN = {
  latch: 'not on the latch side of the door: no room there (the wall is too short or open)',
  corner: 'too close to the corner', offFace: 'off its wall', height: 'height outside the wall', opening: 'in or too near a door opening', window: 'within a window',
  doorLeaf: 'behind the door leaf', wardrobe: 'behind the wardrobe', bed: 'behind the bed head', worktop: 'low behind the worktop', zone1: 'in shower zone 1',
  zone2: 'in shower zone 2', socketZone: 'socket within 3 m of zone 1', clash: 'on top of another point',
  acHob: 'AC too near the cooker hood or the cooker', acTv: 'AC above the TV', acBed: 'AC above the bed head',
};
const WALL_AR = { N: 'الحائط الشمالي', NE: 'الحائط الشمالي الشرقي', E: 'الحائط الشرقي', SE: 'الحائط الجنوبي الشرقي', S: 'الحائط الجنوبي', SW: 'الحائط الجنوبي الغربي', W: 'الحائط الغربي', NW: 'الحائط الشمالي الغربي' };
const WALL_EN = { N: 'north wall', NE: 'north-east wall', E: 'east wall', SE: 'south-east wall', S: 'south wall', SW: 'south-west wall', W: 'west wall', NW: 'north-west wall' };
const FURN_AR = { bed: 'سرير', tv: 'تلفاز', wardrobe: 'دولاب', worktop: 'سطح المطبخ', shower: 'دش' };
const FURN_EN = { bed: 'bed', tv: 'TV', wardrobe: 'wardrobe', worktop: 'worktop', shower: 'shower' };
// a code put into a sentence arrives bidi-isolated (src/ui/app.js): look it up bare
const code = (v) => String(v ?? '').replace(/[\u2068\u2069]/g, '');
const whatAr = (p) => { const k = code(p.type); const w = TYPE_AR[k] || FURN_AR[k] || 'نقطة'; return code(p.room) ? `${w} في ${p.room}` : w; };
const whatEn = (p) => { const k = code(p.type); const w = TYPE_EN[k] || FURN_EN[k] || 'a point'; return code(p.room) ? `${w} in ${p.room}` : w; };
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));
const rulesAr = (list) => (list || []).map((v) => RULE_AR[String(v).replace(/[\u2068\u2069]/g, '')] || 'قاعدة أخرى').join('، ');
const rulesEn = (list) => (list || []).map((v) => RULE_EN[String(v).replace(/[\u2068\u2069]/g, '')] || 'another rule').join(', ');

export const AR = {
  ...pre('pt.type.', TYPE_AR), ...pre('pt.rule.', RULE_AR), ...pre('pt.wall.', WALL_AR), ...pre('pt.furn.', FURN_AR),
  'pt.ref.cornerL': 'من الزاوية اليسرى', 'pt.ref.cornerR': 'من الزاوية اليمنى', 'pt.ref.latchCornerL': 'من الزاوية اليسرى (بعد الزاوية من جهة فتح الباب)', 'pt.ref.latchCornerR': 'من الزاوية اليمنى (بعد الزاوية من جهة فتح الباب)', 'pt.ref.ceiling': 'من الحائطين الأيسر والأعلى في المخطط',
  'pt.ref.latch': 'من إطار الباب (جهة القفل)', 'pt.ref.doorL': 'من إطار الباب (يساره)', 'pt.ref.doorR': 'من إطار الباب (يمينه)',
  'pt.ref.openL': 'من حافة الفتحة (يسارها)', 'pt.ref.openR': 'من حافة الفتحة (يمينها)',
  'pt.planAria': (p) => `مخطط نقاط الكهرباء: ${p.floor}`, 'pt.elevAria': (p) => `واجهة الحائط ${p.wall} من الداخل`,
  'pt.wallTitle': (p) => `${p.wall} · طوله ${p.len} م · من الداخل`, 'pt.fromLeft': 'الأبعاد من الزاوية اليسرى وأنت تواجه الحائط؛ h = الارتفاع عن الأرضية النهائية',
  'pt.zone1': 'المنطقة 1', 'pt.lights': (p) => `${p.n} × نقطة إنارة`, 'pt.ceiling': 'السقف', 'pt.board.main': 'الرئيسي', 'pt.noCircuit': 'تيار ضعيف',
  'pt.by.user': 'أنت', 'pt.by.rule': 'القاعدة',
  'pt.why.spacing': (p) => `شبكة منتظمة لا تزيد المسافة فيها على ${p.s} م؛ طريقة اللومن وحدها تعطي ${p.lm}`,
  'pt.why.lumen': (p) => `طريقة اللومن لـ${p.lux} لوكس؛ أكثر مما تحتاجه شبكة ${p.s} م`,
  'pt.why.main': (p) => `الإنارة الرئيسية للغرفة مع شريط الكرنيش؛ ${p.rest}`,
  'pt.why.outdoor': (p) => `فراغ مكشوف بلا سقف: إنارة جدارية كل ${p.s} م على حوائط البيت`,
  'pt.strip.cove': (p) => `شريط LED في الكرنيش، ${p.m} م`, 'pt.strip.task': (p) => `شريط LED تحت الخزائن العلوية، ${p.m} م`,
  'pt.strip.taskWhere': 'تحت الخزائن العلوية', 'pt.strip.taskRef': 'على طول حائط سطح المطبخ', 'pt.strip.coveRef': 'حول الغرفة، بعيداً عن الحوائط بعرض الكرنيش',
  'pt.rules.h': 'أعراف تستعملها الأداة (قواعد تصميم، لا شروط من كود؛ غيّرها في «القيم المستخدمة»):',
  'pt.rules.lights': (p) => `سبوتات السقف: الأكبر من عدد طريقة اللومن (شدة الإضاءة المطلوبة × المساحة ÷ ${p.lm} لومن لكل سبوت بعد الفواقد) وعدد شبكة منتظمة لا تزيد المسافة فيها على ${p.s} م (${p.cs} م في ${p.ck}). في الغرفة ذات الكرنيش تكون السبوتات داخل الكرنيش؛ والغرفة المضاءة بالكرنيش وحده (الممر عادةً) بلا سبوتات، إلا ${p.mk} فلها دائماً إنارة رئيسية في السقف.`,
  'pt.rules.sockets': (p) => `الأفياش في غرف الجلوس (${p.kinds}): على طول الحائط بين الأبواب والفتحات، لا تزيد المسافة بين فيشين متجاورين على ${p.g} م، ولا بين طرف الحائط وأقرب فيش على ${p.half} م. الغرف الأخرى: عدد ثابت لكل نوع غرفة.`,
  'pt.rules.ac': (p) => `المكيّف: على بعد ${p.a} م على الأقل من الشفاط والطباخ في المخطط، ولا يكون فوق التلفاز (عرضه و${p.b} م من كل جانب) ولا فوق رأس السرير (عرضه و${p.c} م من كل جانب).`,
  'pt.rules.kitchen': (p) => `أفياش المطبخ (السطح والثلاجة والشفاط): في دوائر خاصة بالمطبخ، ${p.n} أفياش على الأكثر في الدائرة، و${p.area} م² من الأرضية على الأكثر لدائرة 20 أمبير (IET On-Site Guide، الجدول H2.1، يُراجَع).`,
  'pt.rules.stack': 'يجوز أن يكون فيش تحت مفتاح مباشرة (ارتفاعان مختلفان ونزول كابل واحد)؛ ولا تتداخل نقطتان أبداً.',
  'pt.rep.intro': 'لكل طابق: مخطط النقاط (رمز كل نقطة ورقمها، والرقم بجانبها بعدها بالمتر عن مرجعها)، ثم واجهة كل حائط عليه نقاط كما يُرى من داخل الغرفة (h = الارتفاع عن الأرضية، والأبعاد تحتها من الزاوية اليسرى وأنت تواجه الحائط)، ثم جدول النقاط.',
  'pt.rep.plan': (p) => `مخطط نقاط الكهرباء: ${p.floor}`, 'pt.rep.planNote': 'الرقم بجانب كل نقطة: بعدها بالمتر عن مرجعها (أقرب زاوية أو إطار باب) كما في الجدول. الخطوط المتقطعة: أثاث تقترحه الأداة لتوضع النقاط حوله، ويمكن تحريكه.',
  'pt.rep.elev': (p) => `${p.floor} · ${p.room} · ${p.wall}`, 'pt.rep.sched': (p) => `جدول النقاط: ${p.floor}`,
  'pt.ui.floor': 'الطابق', 'pt.ui.count': (p) => `${countAr(p.n, 'point')} على الحوائط في هذا الطابق` + (p.bad ? ` · منها ${p.bad} تخالف قاعدة (انظر الجدول)` : ' · كلها تحقق القواعد'),
  'pt.ui.hint': 'المس نقطة أو قطعة أثاث لتختارها، واسحبها على حائطها لتحرّكها. أو اختر سطرا من الجدول.',
  'pt.ui.none': 'لم تختر نقطة. المس نقطة في المخطط أو سطرا في الجدول لترى مكانها وتعدّله.',
  'pt.ui.refLine': (p) => `${p.d} م ${p.ref}`, 'pt.ui.reset': 'أرجعها إلى مكان القاعدة', 'pt.ui.switch': 'المفتاح الذي يشغّله', 'pt.ui.swReset': 'أرجعه إلى مفتاح القاعدة',
  'pt.ui.swNote': 'أيّ مفتاح يشغّل أيّ ضوء عُرف من هذه الأداة لا قاعدة في المواصفة؛ اختر مفتاحاً آخر إن أردت. يظهر اختيارك في مخطط الإنارة.', 'pt.ui.wallLen': (p) => `طول الحائط ${p.len} م`,
  'pt.ui.byUser': 'حرّكتها أنت: تبقى في مكانها عند إعادة الحساب ما دام الحائط موجودا', 'pt.ui.byRule': 'مكانها من القواعد',
  'pt.ui.checksNote': 'الأداة لا تصحّح مكانك من تلقاء نفسها: حرّكها أو أبقها إن كان لك سبب، والكهربائي يقرّر.',
  'pt.ui.ok': 'تحقق كل قواعد المكان.', 'pt.ui.furnLen': (p) => `طولها على الحائط ${p.len} م`, 'pt.ui.furnOffset': 'بعد منتصفها عن الزاوية اليسرى',
  'pt.ui.furnNote': 'أثاث تقترحه الأداة لتوضع النقاط حوله (فيش جانب السرير، التلفاز، سطح المطبخ…). حرّكه فتتبعه النقاط التي لم تحرّكها أنت.',
  'pt.ui.wall': 'واجهة الحائط', 'pt.ui.dropped': (p) => `${p.n} من تعديلاتك لم تعد تنطبق (حائطها أو مفتاحها تغيّر)، فعادت إلى ما تضعه القاعدة.`,
  'pt.ui.badOffset': (p) => `البعد يجب أن يكون بين 0 و ${p.len} م (طول الحائط).`, 'pt.ui.badZ': 'الارتفاع يجب أن يكون بين 0 و 10 م.',
  'pt.ui.dragAt': (p) => `على بعد ${p.d} م من الزاوية اليسرى`,
  'pt.title': 'جدول نقاط الكهرباء', 'pt.col.room': 'الغرفة', 'pt.col.wall': 'الحائط', 'pt.col.ref': 'يُقاس من', 'pt.col.d': 'البعد عن المرجع',
  'pt.col.offset': 'البعد عن الزاوية اليسرى', 'pt.col.z': 'الارتفاع عن الأرضية', 'pt.col.circuit': 'الدائرة', 'pt.col.breaker': 'القاطع', 'pt.col.by': 'من وضعها',
  'pt.col.checks': 'قواعد لم تتحقق',
  'pt.count': (p) => `${countAr(p.n, 'point')} على الحوائط`, 'pt.countBad': (p) => (p.n ? `${p.n} لم تحقق كل القواعد` : 'كل النقاط تحقق القواعد'),
  'pt.note.method': 'كل نقطة على حائط من حوائط غرفتها، والحائط يُرى من داخل الغرفة. «البعد عن الزاوية اليسرى» يُقاس وأنت تواجه الحائط؛ «البعد عن المرجع» من أقرب زاوية أو إطار باب، والمفتاح دائماً من إطار بابه جهة القفل.',
  'pt.note.ref': 'نقاط الإنارة في السقف: صف واحد لكل غرفة بعددها. مواقعها في مخطط النقاط.',
  'pt.note.accuracy': 'المواقع والأبعاد هندسة دقيقة من مخططك (إلى السنتيمتر). أما الارتفاعات والمسافات عن الأبواب والأثاث فأعراف شائعة («تقدير» أو «قاعدة تصميم») وليست شروطاً من كود، إلا مناطق الحمام (BS 7671 القسم 701، تُراجَع). يمكنك تغييرها كلها في «القيم المستخدمة»، والعرف المحلي والكهربائي يقرران.',
  'pt.note.status': 'الحالة: «تقدير» لأن الارتفاع عُرف؛ «قيمتك» لنقطة حرّكتها أنت.',
  'elp.w.rule': (p) => `${p.floor}: ${p.room}، ${TYPE_AR[code(p.rule)] || 'نقطة'}: ${rulesAr(p.rules)}${p.user ? ' — وضعتها أنت هنا، ولم تُصحَّح' : ' — لم يجد التوزيع مكاناً أفضل'}.`,
  'elp.w.socketGap': (p) => `${p.floor}: ${p.room}: ${p.n === 1 ? 'مسافة واحدة' : `${p.n} مسافات`} بين الأفياش على الحائط أكبر من ${p.max} م (عرف الأداة)${p.user ? ' — فتحتها الأفياش التي حرّكتها' : ' — لم يجد التوزيع مكاناً يسدها'}.`,
  'elp.w.dropped': (p) => `${p.floor}: ${whatAr(p)}، وكنت حرّكتها: لم يعد حائطها موجوداً؛ وضعتها القاعدة من جديد.`,
  'elp.w.droppedSwitch': (p) => `${p.floor}: ${whatAr(p)}: المفتاح الذي اخترته لها لم يعد موجوداً؛ عادت إلى مفتاح القاعدة.`,
  'elp.w.droppedFurniture': (p) => `${p.floor}: ${whatAr(p)}، وكنت حرّكتها: لم يعد حائطها موجوداً؛ عادت إلى الاقتراح.`,
};

export const EN = {
  ...pre('pt.type.', TYPE_EN), ...pre('pt.rule.', RULE_EN), ...pre('pt.wall.', WALL_EN), ...pre('pt.furn.', FURN_EN),
  'pt.ref.cornerL': 'from the left corner', 'pt.ref.cornerR': 'from the right corner', 'pt.ref.latchCornerL': 'from the left corner (round the corner on the door\'s latch side)', 'pt.ref.latchCornerR': 'from the right corner (round the corner on the door\'s latch side)', 'pt.ref.ceiling': 'from the left and top walls on the plan',
  'pt.ref.latch': 'from the door frame (latch side)', 'pt.ref.doorL': 'from the door frame (its left)', 'pt.ref.doorR': 'from the door frame (its right)',
  'pt.ref.openL': 'from the opening edge (its left)', 'pt.ref.openR': 'from the opening edge (its right)',
  'pt.planAria': (p) => `Electrical points plan: ${p.floor}`, 'pt.elevAria': (p) => `Wall ${p.wall} seen from inside`,
  'pt.wallTitle': (p) => `${p.wall} · ${p.len} m long · seen from inside`, 'pt.fromLeft': 'Dimensions from the left corner as you face the wall; h = height above the finished floor',
  'pt.zone1': 'zone 1', 'pt.lights': (p) => `${p.n} × light point`, 'pt.ceiling': 'ceiling', 'pt.board.main': 'main', 'pt.noCircuit': 'low current',
  'pt.by.user': 'you', 'pt.by.rule': 'rule',
  'pt.why.spacing': (p) => `even grid at most ${p.s} m apart; the lumen method alone gives ${p.lm}`,
  'pt.why.lumen': (p) => `lumen method for ${p.lux} lx; more than the ${p.s} m grid needs`,
  'pt.why.main': (p) => `the room's main light, beside the cove strip; ${p.rest}`,
  'pt.why.outdoor': (p) => `open-air space with no ceiling: wall lights every ${p.s} m on the house walls`,
  'pt.strip.cove': (p) => `LED strip in the cove, ${p.m} m`, 'pt.strip.task': (p) => `LED strip under the wall cabinets, ${p.m} m`,
  'pt.strip.taskWhere': 'under the wall cabinets', 'pt.strip.taskRef': 'along the worktop wall', 'pt.strip.coveRef': 'round the room, the cove\'s width in from the walls',
  'pt.rules.h': 'Conventions this tool uses (design rules, not code requirements; change them in "values used"):',
  'pt.rules.lights': (p) => `Ceiling downlights: the larger of the lumen-method count (illuminance wanted × area ÷ ${p.lm} lm per downlight after losses) and an even grid at most ${p.s} m apart (${p.cs} m in ${p.ck}). In a room with a cove the downlights stand inside the cove; a room lit by its cove alone (a corridor by default) has none, except ${p.mk}, which always have a main light on the ceiling.`,
  'pt.rules.sockets': (p) => `Sockets in sitting rooms (${p.kinds}): along the wall between doors and openings, neighbouring sockets at most ${p.g} m apart and the end of a wall at most ${p.half} m from one. Other rooms: a set number per room kind.`,
  'pt.rules.ac': (p) => `Air conditioner: at least ${p.a} m from the cooker hood and the cooker on the plan, and not above the TV (its width and ${p.b} m either side) nor above the bed head (its width and ${p.c} m either side).`,
  'pt.rules.kitchen': (p) => `Kitchen sockets (worktop, fridge, hood): on circuits of the kitchen's own, at most ${p.n} sockets per circuit and at most ${p.area} m² of floor per 20 A circuit (IET On-Site Guide, Table H2.1, to verify).`,
  'pt.rules.stack': 'A socket may stand directly below a switch (two heights, one cable drop); two points never overlap.',
  'pt.rep.intro': 'For each floor: the points plan (each point\'s code and number; the figure beside it is its distance in metres from its reference), then every wall that carries points as seen from inside the room (h = height above the floor; the dimensions under it run from the left corner as you face the wall), then the points schedule.',
  'pt.rep.plan': (p) => `Electrical points plan: ${p.floor}`, 'pt.rep.planNote': 'The figure by each point: its distance in metres from its reference (the nearest corner or door frame), as in the schedule. Dashed: furniture the tool proposes so the points can be placed around it; you can move it.',
  'pt.rep.elev': (p) => `${p.floor} · ${p.room} · ${p.wall}`, 'pt.rep.sched': (p) => `Points schedule: ${p.floor}`,
  'pt.ui.floor': 'Floor', 'pt.ui.count': (p) => `${countEn(p.n, 'point')} on the walls of this floor` + (p.bad ? ` · ${p.bad} break a rule (see the schedule)` : ' · all meet the rules'),
  'pt.ui.hint': 'Tap a point or a piece of furniture to select it; drag it along its wall to move it. Or pick a row of the schedule.',
  'pt.ui.none': 'No point selected. Tap a point on the plan or a row of the schedule to see where it goes and change it.',
  'pt.ui.refLine': (p) => `${p.d} m ${p.ref}`, 'pt.ui.reset': 'Back to where the rule puts it', 'pt.ui.switch': 'Worked by switch', 'pt.ui.swReset': 'Back to the switch the rule gives',
  'pt.ui.swNote': 'Which switch works which light is this tool\'s convention, not a regulation; choose another switch if you want. Your choice shows on the lighting plan.', 'pt.ui.wallLen': (p) => `wall length ${p.len} m`,
  'pt.ui.byUser': 'moved by you: it keeps its place when the plan is recalculated, as long as its wall exists', 'pt.ui.byRule': 'placed by the rules',
  'pt.ui.checksNote': 'The tool does not correct your choice by itself: move it, or keep it if you have a reason; the electrician decides.',
  'pt.ui.ok': 'Meets every placement rule.', 'pt.ui.furnLen': (p) => `length along the wall ${p.len} m`, 'pt.ui.furnOffset': 'Its centre from the left corner',
  'pt.ui.furnNote': 'Furniture the tool proposes so the points can be placed around it (bedside, TV, worktop sockets…). Move it and the points you have not moved follow.',
  'pt.ui.wall': 'Wall elevation', 'pt.ui.dropped': (p) => `${p.n} of your changes no longer apply (their wall or switch changed); they went back to what the rule gives.`,
  'pt.ui.badOffset': (p) => `The distance must be between 0 and ${p.len} m (the wall length).`, 'pt.ui.badZ': 'The height must be between 0 and 10 m.',
  'pt.ui.dragAt': (p) => `${p.d} m from the left corner`,
  'pt.title': 'Electrical points schedule', 'pt.col.room': 'Room', 'pt.col.wall': 'Wall', 'pt.col.ref': 'Measured from', 'pt.col.d': 'Distance from the reference',
  'pt.col.offset': 'Distance from the left corner', 'pt.col.z': 'Height above floor', 'pt.col.circuit': 'Circuit', 'pt.col.breaker': 'Breaker', 'pt.col.by': 'Set by',
  'pt.col.checks': 'Rules not met',
  'pt.count': (p) => `${countEn(p.n, 'point')} on the walls`, 'pt.countBad': (p) => (p.n ? `${p.n} do not meet every rule` : 'every point meets the rules'),
  'pt.note.method': 'Each point is on one wall of its room, the wall seen from inside the room. "Distance from the left corner" is measured as you face the wall; "distance from the reference" is from the nearest corner or door frame, and a switch always from its door frame on the latch side.',
  'pt.note.ref': 'Ceiling lights: one row per room with their number. Their places are on the points plan.',
  'pt.note.accuracy': 'Positions and dimensions are exact geometry from your plan (to the centimetre). Heights and clearances from doors and furniture are common practice ("estimate" or "design rule"), not code requirements, except the bathroom zones (BS 7671 Section 701, to verify). You can change them all in "values used"; local practice and the electrician decide.',
  'pt.note.status': 'Status: "estimate" because a height is a convention; "your value" for a point you moved.',
  'elp.w.rule': (p) => `${p.floor}: ${p.room}, ${TYPE_EN[code(p.rule)] || 'a point'}: ${rulesEn(p.rules)}${p.user ? ' — you put it here; not corrected' : ' — the layout found no better place'}.`,
  'elp.w.socketGap': (p) => `${p.floor}: ${p.room}: ${p.n === 1 ? 'one gap' : `${p.n} gaps`} between sockets along the walls over ${p.max} m (the tool's convention)${p.user ? ' — opened by sockets you moved' : ' — the layout found no place to close it'}.`,
  'elp.w.dropped': (p) => `${p.floor}: ${whatEn(p)}, which you moved: its wall no longer exists; the rules placed it again.`,
  'elp.w.droppedSwitch': (p) => `${p.floor}: ${whatEn(p)}: the switch you chose for it no longer exists; back on the rule's switch.`,
  'elp.w.droppedFurniture': (p) => `${p.floor}: ${whatEn(p)}, which you moved: its wall no longer exists; back to the proposal.`,
};
