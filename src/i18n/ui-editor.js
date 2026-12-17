// Words of the plan editor (src/ui/editor). Arabic is the UI language; English must have the same keys.
import { countAr } from './plural.js';
const KIND_AR = { bed: 'غرفة نوم', living: 'صالة / معيشة', majlis: 'مجلس / استقبال', dining: 'طعام', kitchen: 'مطبخ', office: 'مكتب', bath: 'حمام', corridor: 'ممر', lobby: 'مدخل / موزّع', service: 'خدمة / مخزن', garage: 'كراج', pool: 'مسبح', deck: 'تراس خشبي', lawn: 'ثيل (عشب)', planting: 'حوض زراعة', stairs: 'درج', other: 'أخرى' };
const KIND_EN = { bed: 'Bedroom', living: 'Living / hall', majlis: 'Majlis / reception', dining: 'Dining', kitchen: 'Kitchen', office: 'Office', bath: 'Bathroom', corridor: 'Corridor', lobby: 'Lobby', service: 'Service / store', garage: 'Garage', pool: 'Pool', deck: 'Timber deck', lawn: 'Lawn', planting: 'Planting bed', stairs: 'Stairs', other: 'Other' };
const TYPE_AR = { room: 'غرفة', stairs: 'درج', shaft: 'منور (فناء ضوء)', open: 'مكشوف (حديقة / كراج مفتوح)', terrace: 'سطح / تراس', void: 'فراغ مزدوج الارتفاع' };
const TYPE_EN = { room: 'Room', stairs: 'Stairs', shaft: 'Light well', open: 'Open air (garden / open garage)', terrace: 'Terrace', void: 'Double-height void' };
const ROLE_AR = { none: 'بلا دور', master: 'غرفة نوم رئيسية', sitting: 'جلوس العائلة', guestWC: 'حمام ضيوف', maid: 'غرفة خادمة / سائق', storage: 'مخزن / غسيل' };
const ROLE_EN = { none: 'No role', master: 'Master bedroom', sitting: 'Family sitting', guestWC: 'Guest WC', maid: 'Maid / driver room', storage: 'Store / laundry' };
const TOOL_AR = { select: 'تحديد ونقل', pan: 'تحريك العرض', rect: 'غرفة مستطيلة', poly: 'غرفة مضلّعة', corners: 'الزوايا', door: 'باب', window: 'شباك', opening: 'فتحة بلا باب', stairs: 'درج', part: 'جزء إضافي' };
const TOOL_EN = { select: 'Select & move', pan: 'Pan', rect: 'Rectangle room', poly: 'Polygon room', corners: 'Corners', door: 'Door', window: 'Window', opening: 'Opening', stairs: 'Stairs', part: 'Extra piece' };
const HINT_AR = {
  select: 'انقر غرفة أو فتحة لتحديدها (Shift للإضافة)، واسحبها لنقلها. اسحب في الفراغ لتحريك العرض. الأسهم تحرّك المحدد.',
  pan: 'اسحب لتحريك العرض. العجلة للتكبير والتصغير.',
  rect: 'اسحب لرسم غرفة مستطيلة (تلتقط الشبكة).',
  poly: 'انقر الزوايا واحدة بعد الأخرى، ثم Enter أو نقرتين أو انقر النقطة الأولى للإغلاق. Esc للإلغاء.',
  corners: 'حدّد غرفة، ثم اسحب زاوية لتحريكها، أو اسحب المربع وسط الضلع لإضافة زاوية. حدّد زاوية واضغط Delete لحذفها.',
  door: 'انقر قرب جدار من داخل الغرفة لوضع باب في مكان النقر.', window: 'انقر قرب جدار من داخل الغرفة لوضع شباك في مكان النقر.',
  opening: 'انقر قرب جدار لوضع فتحة بلا باب.', stairs: 'اسحب لرسم الدرج، ثم اختر في اللوحة مستقيم أو دائري والجهة المفتوحة.',
  part: 'حدّد الغرفة أولاً، ثم اسحب مستطيلاً ليكون جزءاً منها (مثل غرفة على شكل L).',
};
const HINT_EN = {
  select: 'Click a room or opening to select it (Shift adds), drag to move it. Drag on empty space to pan. Arrow keys move the selection.',
  pan: 'Drag to pan. Mouse wheel zooms.',
  rect: 'Drag to draw a rectangle room (snaps to the grid).',
  poly: 'Click the corners one by one, then Enter, double-click or click the first point to close. Esc cancels.',
  corners: 'Select a room, then drag a corner to move it, or drag the square in the middle of an edge to add a corner. Select a corner and press Delete to remove it.',
  door: 'Click near a wall, inside the room, to place a door there.', window: 'Click near a wall, inside the room, to place a window there.',
  opening: 'Click near a wall to place a doorless opening.', stairs: 'Drag to draw the stairs, then choose straight or curved and the open side in the panel.',
  part: 'Select the room first, then drag a rectangle to add it as an extra piece of that room (e.g. an L-shaped room).',
};
const SIDE_AR = { N: 'الشمال (أعلى المخطط)', E: 'الشرق (يمين)', S: 'الجنوب (أسفل)', W: 'الغرب (يسار)' };
const SIDE_EN = { N: 'North (top of plan)', E: 'East (right)', S: 'South (bottom)', W: 'West (left)' };
const ERR_AR = {
  'wider-than-wall': 'الفتحة أعرض من الجدار', 'min-3-corners': 'الغرفة تحتاج ثلاث زوايا على الأقل', 'cut-too-big': 'مسافة القص أطول من أحد الضلعين',
  'last-floor': 'لا يمكن حذف الطابق الوحيد', 'part-of-part': 'لا يمكن إضافة جزء إلى جزء', 'bad-part': 'ربط الجزء غير صحيح', 'has-parts': 'لهذه الغرفة أجزاء',
  'corner-count-changed': 'تغيّر عدد الزوايا', 'poly-too-small': 'الشكل صغير جداً', 'no-edge': 'الجدار غير موجود', 'no-vertex': 'الزاوية غير موجودة',
  'no-room': 'الغرفة غير موجودة', 'no-opening': 'الفتحة غير موجودة', 'no-floor': 'الطابق غير موجود', 'bad-type': 'نوع غير معروف', 'bad-field': 'حقل غير معروف',
  tooSmall: 'المساحة صغيرة جداً', badNumber: 'أدخل رقماً صحيحاً (والعرض والطول 0.2 م على الأقل)', stairNotRect: 'الدرج الدائري يحتاج درجاً مستطيلاً',
};
const ERR_EN = {
  'wider-than-wall': 'the opening is wider than the wall', 'min-3-corners': 'a room needs at least three corners', 'cut-too-big': 'the cut is longer than one of the two edges',
  'last-floor': 'the only floor cannot be deleted', 'part-of-part': 'a piece cannot be added to a piece', 'bad-part': 'invalid piece link', 'has-parts': 'this room has pieces',
  'corner-count-changed': 'the number of corners changed', 'poly-too-small': 'the shape is too small', 'no-edge': 'no such wall', 'no-vertex': 'no such corner',
  'no-room': 'no such room', 'no-opening': 'no such opening', 'no-floor': 'no such floor', 'bad-type': 'unknown type', 'bad-field': 'unknown field',
  tooSmall: 'the area is too small', badNumber: 'enter a valid number (width and length at least 0.2 m)', stairNotRect: 'a curved stair needs a rectangular stair',
};
const REJ_AR = { 'room-missing': 'غرفتها غير موجودة', 'edge-missing': 'جدارها غير موجود', 'no-wall': 'لا يوجد جدار في مكانها (ربما بين جزأين من غرفة واحدة)', 'too-wide': 'أعرض من الجدار (مع ترك 10 سم في كل طرف)', 'too-tall': 'أعلى من ارتفاع الجدار' };
const REJ_EN = { 'room-missing': 'its room is missing', 'edge-missing': 'its wall is missing', 'no-wall': 'there is no wall there (maybe between two pieces of one room)', 'too-wide': 'wider than the wall (10 cm left at each end)', 'too-tall': 'taller than the wall' };

const prefixed = (pre, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [pre + k, v]));

export const AR = {
  ...prefixed('ed.kind.', KIND_AR), ...prefixed('ed.type.', TYPE_AR), ...prefixed('ed.role.', ROLE_AR), ...prefixed('ed.tool.', TOOL_AR),
  ...prefixed('ed.hint.', HINT_AR), ...prefixed('ed.side.', SIDE_AR), ...prefixed('ed.err.', ERR_AR), ...prefixed('ed.rej.', REJ_AR),
  'ed.floors': 'الطوابق', 'ed.floorAdd': '+ طابق فارغ', 'ed.floorCopy': '+ نسخة من هذا الطابق', 'ed.floorRename': 'إعادة تسمية', 'ed.floorDelete': 'حذف الطابق',
  'ed.floorN': (p) => (p.n === 0 ? 'الأرضي' : 'الطابق ' + p.n), 'ed.floorName': 'اسم الطابق', 'ed.ok': 'حفظ', 'ed.cancel': 'إلغاء', 'ed.cancelEsc': 'إلغاء (Esc)',
  'ed.floorDelAsk': (p) => `حذف «${p.name}» بكل غرفه؟ (يمكن التراجع)`, 'ed.yesDelete': 'نعم، احذف', 'ed.floorDelNeed2': 'الحذف يحتاج طابقين على الأقل',
  'ed.floorAdded': 'أضيف طابق فارغ', 'ed.floorCopied': 'أضيفت نسخة من الطابق',
  'ed.view': 'العرض', 'ed.panel': 'لوحة الخصائص والغرف', 'ed.panelHide': 'إخفاء اللوحة', 'ed.panelShow': 'الخصائص',
  'ed.tools': 'أدوات الرسم', 'ed.snap': 'الالتقاط', 'ed.snapM': (p) => p.g + ' م', 'ed.snapOff': 'بلا التقاط', 'ed.grid': 'الشبكة',
  'ed.zoomIn': 'تكبير', 'ed.zoomOut': 'تصغير', 'ed.fit': 'ملاءمة المخطط',
  'ed.canvas': 'لوحة المخطط. للعمل بلوحة المفاتيح استخدم قائمة الغرف ونموذج الإضافة، والأسهم لتحريك المحدد، وDelete للحذف.',
  'ed.inspector': 'الخصائص', 'ed.nothingSelected': 'لم يُحدَّد شيء. انقر غرفة أو فتحة في المخطط أو في قائمة الغرف.',
  'ed.floorSet': 'هذا الطابق', 'ed.floorH': 'ارتفاع جدران هذا الطابق (م)', 'ed.floorHNote': (p) => `فارغ: ارتفاع البيت العام ${p.h} م.`, 'ed.extras': 'خارج الغرف (يرسمها العرض ثلاثي الأبعاد فقط)', 'ed.x.screen': 'ساتر شرائح', 'ed.x.stair': 'درج خارجي', 'ed.x.addScreen': 'إضافة ساتر', 'ed.x.addStair': 'إضافة درج خارجي', 'ed.x.del': 'حذف', 'ed.x.none': 'لا شيء.', 'ed.x.x1': 'من س', 'ed.x.y1': 'من ص', 'ed.x.x2': 'إلى س', 'ed.x.y2': 'إلى ص', 'ed.x.h': 'الارتفاع (م)', 'ed.x.sill': 'يبدأ على (م)', 'ed.x.x': 'س (م)', 'ed.x.y': 'ص (م)', 'ed.x.w': 'العرض (م)', 'ed.x.d': 'الطول (م)', 'ed.x.rise': 'يصعد (م)', 'ed.x.up': 'يصعد نحو',
  'ed.rail': 'حوافّه درابزين معدني بدل الجدار القصير', 'ed.cover': 'شرفة مؤطّرة: سقف فوقها وجداران جانبيان (في الرسم فقط)', 'ed.opRise': 'زجاج يمر بطابقين', 'ed.okind': 'المساحة المفتوحة', 'ed.okind.none': 'أرض مرصوفة',
  'ed.multiSel': (p) => `محدد: ${countAr(p.rooms, 'room')} و${countAr(p.ops, 'opening')}.`, 'ed.deleteSel': 'حذف المحدد', 'ed.deleted': (p) => `حُذف ${countAr(p.n, 'item')} (يمكن التراجع)`,
  'ed.selRoom': 'الغرفة المحددة', 'ed.selPart': 'جزء من غرفة', 'ed.name': 'الاسم', 'ed.type': 'النوع', 'ed.kind': 'الاستعمال', 'ed.role': 'الدور',
  'ed.roleHelp': 'الدور يدقّق الاستعمال لقواعد الفحص والكهرباء: غرفة النوم الرئيسية، جلوس العائلة، حمام الضيوف، غرفة الخادمة، المخزن أو الغسيل. اختياري.',
  'ed.partOf': (p) => `جزء من: ${p.name}`, 'ed.selectMain': 'حدّد الغرفة الرئيسية', 'ed.partOfShort': (p) => `جزء من ${p.name}`, 'ed.partSuffix': 'جزء',
  'ed.x': 'س (م)', 'ed.y': 'ص (م)', 'ed.w': 'العرض (م)', 'ed.h': 'الطول (م)',
  'ed.polyNote': (p) => `شكل مضلّع بـ${p.n} زوايا: عدّله بأداة الزوايا.`, 'ed.areaIs': (p) => `المساحة: ${p.a} م²`, 'ed.areaClear': (p) => `المساحة من الداخل: ${p.a} م²`, 'ed.areaLines': (p) => `حتى خطوط الجدران (كما رُسمت): ${p.a} م²`, 'ed.areaGroup': (p) => `مع الأجزاء: ${p.a} م²`, 'ed.areaVal': (p) => `${p.a} م²`,
  'ed.stairStyle': 'شكل الدرج', 'ed.stair.straight': 'مستقيم', 'ed.stair.curved': 'دائري (نصف دائرة)', 'ed.stairOpen': 'الجهة المفتوحة',
  'ed.stairStraightNote': 'السهم يبدأ من الجهة المفتوحة. خطوط الدرجات كل 28 سم تقريباً.',
  'ed.stairCurvedNote': 'الدرج الدائري يُبنى داخل المستطيل الأصلي؛ عند تغيير الشكل تبقى فتحاته على أقرب جدار، والجزءان خلف القوس يصبحان غرفتي خدمة مرتبطتين بالدرج.',
  'ed.behindStair': 'خزانة خلف الدرج',
  'ed.corners': 'الزوايا', 'ed.cornerPick': 'انقر زاوية (دائرة) في المخطط لتحديدها.', 'ed.cornerSel': (p) => `الزاوية ${p.k}: (${p.x}، ${p.y})`,
  'ed.cutD': 'مسافة قص الزاوية (م)', 'ed.cutBtn': 'قص الزاوية', 'ed.delVertex': 'حذف الزاوية',
  'ed.deleteRoom': 'حذف الغرفة', 'ed.selOpening': 'الفتحة المحددة', 'ed.opOn': (p) => `على جدار «${p.room}» رقم ${p.k} (طوله ${p.L} م)`,
  'ed.opType': 'نوع الفتحة', 'ed.op.door': 'باب', 'ed.op.window': 'شباك', 'ed.op.opening': 'فتحة بلا باب',
  'ed.opW': 'العرض (م)', 'ed.opH': 'الارتفاع (م)', 'ed.opSill': 'ارتفاع الجلسة (م)', 'ed.opAt': 'بُعد المنتصف عن بداية الجدار (م)',
  'ed.swing': 'جهة المفصّلة', 'ed.swing.1': 'عند بداية الجدار', 'ed.swing.-1': 'عند نهاية الجدار',
  'ed.opRejected': (p) => `لا تُحسب هذه الفتحة: ${p.reason}`, 'ed.deleteOpening': 'حذف الفتحة',
  'ed.roomList': (p) => `غرف هذا الطابق (${p.n})`, 'ed.noRooms': 'لا غرف بعد. ارسم غرفة أو أضفها بالأرقام.',
  'ed.addTitle': 'إضافة غرفة بالأرقام', 'ed.addBtn': 'إضافة الغرفة', 'ed.addNote': 'الأبعاد بالمتر. س و ص = الزاوية العليا اليسرى.', 'ed.otherTypes': 'أنواع أخرى',
  'ed.added': (p) => `أضيفت: ${p.name}`, 'ed.roomN': (p) => 'غرفة ' + p.n, 'ed.stairsName': 'درج',
  'ed.partNeedsRoom': 'حدّد الغرفة التي تريد إضافة جزء إليها أولاً.', 'ed.noWall': 'لا يوجد جدار قريب: انقر قرب ضلع غرفة.',
  'ed.dims': (p) => `${p.w} × ${p.h} م`, 'ed.street': 'الشارع', 'ed.northLetter': 'ش',
  'ed.warnOverlap': (p) => `تنبيه: غرف متداخلة: ${p.names}`, 'ed.warnRejected': (p) => `${countAr(p.n, 'opening')} لا تُحسب (انقرها لمعرفة السبب)`,
  'ed.pickDefault': (p) => `انقر ${countAr(p.n, 'point')} على المخطط.`, 'ed.pickCount': (p) => `(${p.k} من ${p.n})`,
};

export const EN = {
  ...prefixed('ed.kind.', KIND_EN), ...prefixed('ed.type.', TYPE_EN), ...prefixed('ed.role.', ROLE_EN), ...prefixed('ed.tool.', TOOL_EN),
  ...prefixed('ed.hint.', HINT_EN), ...prefixed('ed.side.', SIDE_EN), ...prefixed('ed.err.', ERR_EN), ...prefixed('ed.rej.', REJ_EN),
  'ed.floors': 'Floors', 'ed.floorAdd': '+ Empty floor', 'ed.floorCopy': '+ Copy of this floor', 'ed.floorRename': 'Rename', 'ed.floorDelete': 'Delete floor',
  'ed.floorN': (p) => (p.n === 0 ? 'Ground' : 'Floor ' + p.n), 'ed.floorName': 'Floor name', 'ed.ok': 'Save', 'ed.cancel': 'Cancel', 'ed.cancelEsc': 'Cancel (Esc)',
  'ed.floorDelAsk': (p) => `Delete "${p.name}" with all its rooms? (can be undone)`, 'ed.yesDelete': 'Yes, delete', 'ed.floorDelNeed2': 'Deleting needs at least two floors',
  'ed.floorAdded': 'Empty floor added', 'ed.floorCopied': 'Copy of the floor added',
  'ed.view': 'View', 'ed.panel': 'Properties and rooms', 'ed.panelHide': 'Hide the panel', 'ed.panelShow': 'Properties',
  'ed.tools': 'Drawing tools', 'ed.snap': 'Snap', 'ed.snapM': (p) => p.g + ' m', 'ed.snapOff': 'No snap', 'ed.grid': 'Grid',
  'ed.zoomIn': 'Zoom in', 'ed.zoomOut': 'Zoom out', 'ed.fit': 'Fit plan',
  'ed.canvas': 'Plan canvas. With the keyboard use the room list and the add form, arrow keys to move the selection, Delete to remove it.',
  'ed.inspector': 'Properties', 'ed.nothingSelected': 'Nothing selected. Click a room or opening on the plan or in the room list.',
  'ed.floorSet': 'This floor', 'ed.floorH': "This floor's wall height (m)", 'ed.floorHNote': (p) => `Empty: the house's wall height, ${p.h} m.`, 'ed.extras': 'Outside the rooms (drawn by the 3D view only)', 'ed.x.screen': 'Slatted screen', 'ed.x.stair': 'Outside stair', 'ed.x.addScreen': 'Add a screen', 'ed.x.addStair': 'Add an outside stair', 'ed.x.del': 'Delete', 'ed.x.none': 'None.', 'ed.x.x1': 'From x', 'ed.x.y1': 'From y', 'ed.x.x2': 'To x', 'ed.x.y2': 'To y', 'ed.x.h': 'Height (m)', 'ed.x.sill': 'Starts at (m)', 'ed.x.x': 'x (m)', 'ed.x.y': 'y (m)', 'ed.x.w': 'Width (m)', 'ed.x.d': 'Length (m)', 'ed.x.rise': 'Climbs (m)', 'ed.x.up': 'Climbs toward',
  'ed.rail': 'Railings on its edges instead of a low wall', 'ed.cover': 'Framed balcony: a slab over it and side walls (drawing only)', 'ed.opRise': 'Glass through two floors', 'ed.okind': 'Open space', 'ed.okind.none': 'Paving',
  'ed.multiSel': (p) => `Selected: ${p.rooms} rooms and ${p.ops} openings.`, 'ed.deleteSel': 'Delete selection', 'ed.deleted': (p) => `${p.n} item(s) deleted (can be undone)`,
  'ed.selRoom': 'Selected room', 'ed.selPart': 'Piece of a room', 'ed.name': 'Name', 'ed.type': 'Type', 'ed.kind': 'Use', 'ed.role': 'Role',
  'ed.roleHelp': 'A role refines the use for the plan checks and electrical rules: master bedroom, family sitting, guest WC, maid room, store or laundry. Optional.',
  'ed.partOf': (p) => `Piece of: ${p.name}`, 'ed.selectMain': 'Select the main room', 'ed.partOfShort': (p) => `piece of ${p.name}`, 'ed.partSuffix': 'piece',
  'ed.x': 'x (m)', 'ed.y': 'y (m)', 'ed.w': 'Width (m)', 'ed.h': 'Length (m)',
  'ed.polyNote': (p) => `Polygon with ${p.n} corners: edit it with the Corners tool.`, 'ed.areaIs': (p) => `Area: ${p.a} m²`, 'ed.areaClear': (p) => `Inside area: ${p.a} m²`, 'ed.areaLines': (p) => `To the wall lines (as drawn): ${p.a} m²`, 'ed.areaGroup': (p) => `with pieces: ${p.a} m²`, 'ed.areaVal': (p) => `${p.a} m²`,
  'ed.stairStyle': 'Stair shape', 'ed.stair.straight': 'Straight', 'ed.stair.curved': 'Curved (half circle)', 'ed.stairOpen': 'Open side',
  'ed.stairStraightNote': 'The arrow starts at the open side. Step lines about every 28 cm.',
  'ed.stairCurvedNote': 'A curved stair is built inside its original rectangle; when the shape changes its openings move to the nearest wall, and the two pieces behind the arc become service rooms linked to the stair.',
  'ed.behindStair': 'Closet behind the stairs',
  'ed.corners': 'Corners', 'ed.cornerPick': 'Click a corner (circle) on the plan to select it.', 'ed.cornerSel': (p) => `Corner ${p.k}: (${p.x}, ${p.y})`,
  'ed.cutD': 'Corner cut distance (m)', 'ed.cutBtn': 'Cut corner', 'ed.delVertex': 'Delete corner',
  'ed.deleteRoom': 'Delete room', 'ed.selOpening': 'Selected opening', 'ed.opOn': (p) => `On wall ${p.k} of "${p.room}" (${p.L} m long)`,
  'ed.opType': 'Opening type', 'ed.op.door': 'Door', 'ed.op.window': 'Window', 'ed.op.opening': 'Doorless opening',
  'ed.opW': 'Width (m)', 'ed.opH': 'Height (m)', 'ed.opSill': 'Sill height (m)', 'ed.opAt': 'Centre distance from the wall start (m)',
  'ed.swing': 'Hinge side', 'ed.swing.1': 'At the wall start', 'ed.swing.-1': 'At the wall end',
  'ed.opRejected': (p) => `This opening is not counted: ${p.reason}`, 'ed.deleteOpening': 'Delete opening',
  'ed.roomList': (p) => `Rooms on this floor (${p.n})`, 'ed.noRooms': 'No rooms yet. Draw a room or add one by numbers.',
  'ed.addTitle': 'Add a room by numbers', 'ed.addBtn': 'Add room', 'ed.addNote': 'Sizes in metres. x and y = top-left corner.', 'ed.otherTypes': 'Other types',
  'ed.added': (p) => `Added: ${p.name}`, 'ed.roomN': (p) => 'Room ' + p.n, 'ed.stairsName': 'Stairs',
  'ed.partNeedsRoom': 'Select the room you want to add a piece to first.', 'ed.noWall': 'No wall nearby: click near the edge of a room.',
  'ed.dims': (p) => `${p.w} × ${p.h} m`, 'ed.street': 'Street', 'ed.northLetter': 'N',
  'ed.warnOverlap': (p) => `Warning: overlapping rooms: ${p.names}`, 'ed.warnRejected': (p) => `${p.n} opening(s) not counted (click one to see why)`,
  'ed.pickDefault': (p) => `Click ${p.n} point(s) on the plan.`, 'ed.pickCount': (p) => `(${p.k} of ${p.n})`,
};
