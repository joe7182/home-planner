// Words of the DXF export (src/core/export/dxf.js): title block, legend, layer descriptions, point codes, notes.
// AR and EN have the same keys, all prefixed dxf. The point codes (dxf.code.*) are short Latin letters in both
// languages: CAD programs draw Arabic letters unjoined, which is hard to read at symbol size (docs/exports/dxf.md).
import { countAr } from './plural.js';
const LAYER_AR = {
  ROOMS: 'حدود الغرف (مضلع مغلق لكل غرفة وكل جزء منها)', WALLS: 'محاور الجدران (خط لكل جدار من محرك الجدران)',
  'WALLS-FACE': 'وجها الجدار بسمك البناء المختار، مقطوعان عند الفتحات', DOORS: 'الأبواب والفتحات بلا باب: الفتحة، ودرفة الباب وقوس فتحه',
  WINDOWS: 'الشبابيك: الفتحة وخط الزجاج', STAIRS: 'الدرج: خطوط الدرجات واتجاه الصعود', 'TEXT-NAMES': 'اسم كل غرفة (نمط النص ROOMNAMES)', 'TEXT-ROOMS': 'مساحة كل غرفة',
  ELEC: 'نقاط الكهرباء: دائرة ورمز ورقم لكل نقطة، واللوحة', 'ELEC-DIMS': 'بجانب كل نقطة على الحائط: بعدها عن مرجعها (الزاوية أو إطار الباب، كما في الجدول)',
  ELEV: 'واجهة كل حائط عليه نقاط، من داخل الغرفة: الأبواب والشبابيك والنقاط بارتفاعاتها، وتحتها x = البعد عن الزاوية اليسرى و h = الارتفاع', 'ELEC-TABLE': 'جدول النقاط: سطر لكل نقطة (الحائط، الأبعاد، الارتفاع، الدائرة، القاطع)', DIMS: 'الأبعاد الكلية للبناء وللقطعة', TITLE: 'بيانات المشروع وهذا الدليل',
};
const LAYER_EN = {
  ROOMS: 'room outlines (one closed polygon per room and per room piece)', WALLS: 'wall centre lines (one line per wall from the wall engine)',
  'WALLS-FACE': 'both wall faces at the chosen masonry thickness, broken at openings', DOORS: 'doors and doorless openings: the gap, the door leaf and its swing',
  WINDOWS: 'windows: the gap and the glass line', STAIRS: 'stairs: step lines and the walking direction', 'TEXT-NAMES': 'room names (text style ROOMNAMES)', 'TEXT-ROOMS': 'room areas',
  ELEC: 'electrical points: a circle, a code and a number per point, and the board', 'ELEC-DIMS': 'by each wall point: its distance from its reference (the corner or door frame, as in the schedule)',
  ELEV: 'each wall that carries points, seen from inside the room: doors, windows and the points at their heights; under it x = distance from the left corner, h = height', 'ELEC-TABLE': 'points schedule: one line per point (wall, distances, height, circuit, breaker)', DIMS: 'overall building and plot dimensions', TITLE: 'project data and this legend',
};
const CODE = { light: 'L', switch: 'SW', socket: 'S', bedside: 'SB', tv: 'TV', data: 'D', counter: 'SK', fridge: 'FR', washer: 'WM', hood: 'HD', cooker: 'CK', shaver: 'SH', ac: 'AC', heater: 'WH', oven: 'CK', strip: 'LED', board: 'DB', wlight: 'WL', socketOut: 'SO' };
const CODE_AR = { wlight: 'إنارة جدارية خارجية (مقاومة للماء)', socketOut: 'فيش خارجي مقاوم للماء', bedside: 'فيش جانب السرير', tv: 'فيش التلفاز', data: 'نقطة بيانات', counter: 'فيش سطح المطبخ', fridge: 'فيش الثلاجة', washer: 'فيش الغسالة', hood: 'فيش الشفاط', cooker: 'نقطة الطباخ', shaver: 'فيش ماكينة الحلاقة', light: 'نقطة إنارة (سبوت)', switch: 'مفتاح إنارة', socket: 'فيش (مأخذ)', ac: 'مكيّف', heater: 'سخان ماء', oven: 'فرن/طباخ', strip: 'شريط إنارة (لاين لايت)', board: 'لوحة التوزيع' };
const CODE_EN = { wlight: 'outdoor wall light (weatherproof)', socketOut: 'weatherproof outdoor socket', bedside: 'bedside socket', tv: 'TV socket', data: 'data point', counter: 'worktop socket', fridge: 'fridge socket', washer: 'washing machine socket', hood: 'cooker hood socket', cooker: 'cooker point', shaver: 'shaver supply', light: 'light point (downlight)', switch: 'light switch', socket: 'socket outlet', ac: 'air conditioner', heater: 'water heater', oven: 'cooker / oven', strip: 'LED strip', board: 'distribution board' };
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));

export const AR = {
  ...pre('dxf.layer.', LAYER_AR), ...pre('dxf.code.', CODE), ...pre('dxf.codeName.', CODE_AR),
  'dxf.title': (p) => `مخطط بيتك: ${p.name}`,
  'dxf.untitled': 'مشروع بلا اسم', 'dxf.floorN': (p) => `الطابق ${p.n}`,
  'dxf.nameStyle': (p) => `أسماء الغرف بنمط النص ${p.style}: لعرض العربية موصولة اختر له خطاً يدعمها (TTF أو SHX).`,
  'dxf.city': (p) => `المدينة: ${p.city}`,
  'dxf.cityDefault': '(افتراضية، لم تُختر)',
  'dxf.date': (p) => `التاريخ: ${p.date}`,
  'dxf.versions': (p) => `نسخة الأداة ${p.app} · نسخة الحساب ${p.calc}`,
  'dxf.prelim': 'مخطط أولي، يراجعه مهندس قبل التنفيذ.',
  'dxf.units': 'الوحدات: متر. وحدة رسم واحدة = 1 م.',
  'dxf.floors': (p) => `${countAr(p.n, 'floor')}، من اليسار إلى اليمين؛ كل طابق مزاح ${p.step} م عن السابق على محور X (عرض المخطط + ${p.gap} م).`,
  'dxf.flip': 'المحور Y معكوس عن ملف المشروع (Y = −y) ليظهر المخطط كما في الأداة.',
  'dxf.floor': (p) => `${p.name} (F${p.n})`,
  'dxf.area': (p) => `${p.a} م²`,
  'dxf.len': (p) => `${p.what} ${p.m} م`,
  'dxf.building': 'البناء',
  'dxf.plot': 'القطعة',
  'dxf.legend': 'الطبقات (Fn = رقم الطابق):',
  'dxf.layerLine': (p) => `${p.layer}: ${p.what}`,
  'dxf.codeLine': (p) => `${p.code} = ${p.what}`,
  'dxf.elev': (p) => `${p.room} - الحائط ${p.wall} من الداخل، طوله ${p.len} م`,
  'dxf.table': (p) => `جدول نقاط الكهرباء: ${p.floor} (x = البعد عن الزاوية اليسرى، h = الارتفاع، ref = البعد عن المرجع: CL/CR الزاوية اليسرى/اليمنى، DL/DR طرف إطار الباب، OL/OR طرف الفتحة؛ الحائط: N شمال، E شرق، S جنوب، W غرب؛ * = حرّكتها أنت)`,
  'dxf.noElec': 'لا طبقة كهرباء: المخطط بلا غرف أو تعذّر حساب الكهرباء.',
  'dxf.rejected': (p) => `${p.floor}: ${countAr(p.n, 'opening')} لا تقع على جدار أو لا تتسع فيه، رُسمت على حافة غرفتها.`,
};

export const EN = {
  ...pre('dxf.layer.', LAYER_EN), ...pre('dxf.code.', CODE), ...pre('dxf.codeName.', CODE_EN),
  'dxf.title': (p) => `Home planner: ${p.name}`,
  'dxf.untitled': 'Untitled project', 'dxf.floorN': (p) => `Floor ${p.n}`,
  'dxf.nameStyle': (p) => `Room names use text style ${p.style}: give it an Arabic-capable font (TTF or SHX) to show Arabic names joined.`,
  'dxf.city': (p) => `City: ${p.city}`,
  'dxf.cityDefault': '(default, not chosen)',
  'dxf.date': (p) => `Date: ${p.date}`,
  'dxf.versions': (p) => `Tool version ${p.app} · calculation version ${p.calc}`,
  'dxf.prelim': 'Preliminary – to be checked by an engineer.',
  'dxf.units': 'Units: metres. One drawing unit = 1 m.',
  'dxf.floors': (p) => `${p.n} floor(s), left to right; each floor is moved ${p.step} m along X from the one before (plan width + ${p.gap} m).`,
  'dxf.flip': 'Y is flipped from the project file (Y = −y) so the plan reads as in the tool.',
  'dxf.floor': (p) => `${p.name} (F${p.n})`,
  'dxf.area': (p) => `${p.a} m²`,
  'dxf.len': (p) => `${p.what} ${p.m} m`,
  'dxf.building': 'Building',
  'dxf.plot': 'Plot',
  'dxf.legend': 'Layers (Fn = floor number):',
  'dxf.layerLine': (p) => `${p.layer}: ${p.what}`,
  'dxf.codeLine': (p) => `${p.code} = ${p.what}`,
  'dxf.elev': (p) => `${p.room} - wall ${p.wall} seen from inside, ${p.len} m long`,
  'dxf.table': (p) => `Electrical points schedule: ${p.floor} (x = distance from the left corner, h = height, ref = distance from the reference: CL/CR left/right corner, DL/DR door frame edge, OL/OR opening edge; wall: N north, E east, S south, W west; * = moved by you)`,
  'dxf.noElec': 'No electrical layer: the plan has no rooms or the electrical calculation failed.',
  'dxf.rejected': (p) => `${p.floor}: ${p.n} opening(s) not on a wall or too big for it, drawn on their room edge.`,
};
