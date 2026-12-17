// Words of the "Plot & settings" view (site.*) and of the "File & import" view (file.*). AR and EN have the same keys
// (checked by tests/unit/i18n.test.js). The Arabic rule texts are B's own (registry gen.rules), the English ones are
// translations. The photo prompt merges the Claude prompts of the old tools A and B (see file.prompt).
import { countAr } from './plural.js';
import { B_RULES } from '../core/assumptions/rows/checks.js';

const PROMPT_AR = `أنت مساعد هندسي. أمامك صورة مخطط معماري لدور واحد أو أكثر. استخرج الغرف بأشكالها الحقيقية (مستطيلات، أو مضلعات إذا فيها حوائط مائلة) وأعد النتيجة بصيغة JSON فقط بدون أي شرح.

القواعد:
- وحدة القياس: المتر. قرّب كل قيمة إلى أقرب 0.1 م.
- نقطة الأصل (0,0) هي الزاوية العلوية اليسرى للمخطط، x يزيد نحو اليمين، y يزيد نحو الأسفل.
- كل دور في المخطط عنصر مستقل في "floors" بنفس نقطة الأصل، لتتطابق الأدوار فوق بعضها. الأدوار المكررة (متكرر) انسخها.
- الغرفة المستطيلة: x, y لزاويتها العلوية اليسرى، w العرض، h العمق.
- الغرفة التي فيها حائط مائل أو زاوية مشطوفة (مدخل بزاوية، واجهة مائلة، شرفة مثلثة): لا تحوّلها إلى مستطيل. أعطها "poly": قائمة زواياها بالترتيب حول الغرفة [[x,y],[x,y],…] بدقة 0.01 م، واحسب الإحداثيات من الأطوال والزوايا المكتوبة على المخطط. الحائط المائل المشترك بين غرفتين يجب أن يكون بنفس النقطتين بالضبط في الغرفتين.
- الغرفة على شكل L بحوائط قائمة: مستطيل رئيسي + "part" كما في الأسفل.
- المنور: أي مساحة مكتوب عليها «منور» أو مرسومة بتهشير/نقش بلاط أو رمادي داخل البيت ومحاطة بحوائط = "type":"shaft" (مفتوح للسماء). لا تدمجه في غرفة ولا تتجاهله. ارسم حدوده الحقيقية بالضبط: إذا التفّ حول درج أو انكسر فاستخدم "poly" أو "part".
- الدرج الدائري (درجات على شكل مروحة حول مركز ونصف دائرة أو قوس، أو مكتوب R): "type":"stairs" و"stair":{"style":"curved","open":"E","behind":"منور"} حيث "open" الجهة المستقيمة المفتوحة على الصالة (N S E W) و"behind" اسم الغرفة أو المنور الذي خلف القوس (يأخذ الأركان الفارغة خلف القوس)، وx,y,w,h للمستطيل الذي يحتوي نصف الدائرة: طول الجهة المفتوحة = 2 × نصف القطر R والعمق = R. الدرج المستقيم بدون "stair".
- "type" لكل غرفة: "room" للغرف والممرات والحمامات، "stairs" لبيت الدرج، "shaft" للمنور أو الحوش الداخلي (مفتوح للسماء ومحاط بالبيت من كل الجهات)، "open" للحديقة الأمامية أو الحوش أو موقف السيارة المكشوف بين البيت والشارع (وضع بابه الخارجي أو فتحته في "openings" على حائطه الخارجي)، و"part" لمستطيل إضافي يكمل غرفة غير مستطيلة مع "group" باسم الغرفة الأم (بدل تقسيمها لغرفتين)، و"terrace" للتراس أو البلكونة المكشوفة في الأدوار العليا، و"void" للفراغ المزدوج (فتحة في البلاطة فوق صالة الدور الأسفل).
- مساحة داخل البيت عليها اسم (جلسة، معيشة، صالة…) = "room" حتى لو واجهتها زجاج أو منحنية؛ "terrace" فقط إذا مكتوب تراس/بلكونة/سطح أو واضح أنها مكشوفة بلا سقف.
- "kind" لكل غرفة لتصنيفها في الفحوصات وحساب التكييف: bed / bath / kitchen / hall / dining / majlis / lobby / corridor / service / garage.
- الغرف المتجاورة يجب أن تتلامس تماماً (نفس الإحداثيات على الحافة المشتركة) ولا تتداخل.
- الأبعاد المكتوبة داخل الغرفة هي مقاساتها من الداخل، بين وجوه الجدران. ضع كل غرفة بحيث يصل مستطيلها إلى الوجه الخارجي للحائط الخارجي وإلى منتصف الحائط الداخلي: w = العرض المكتوب + سُمك الحائط الخارجي من كل جهة خارجية + نصف سُمك الحائط الداخلي من كل جهة داخلية (وكذلك h). بهذا يساوي مجموع كل صف عرض البيت كله مع جدرانه. وأعطِ كل غرفة مقاسها المكتوب من الداخل في "size":[العرض,العمق] (null لجهة بلا رقم).
- "walls": سُمك الجدران بالمتر كما رُسمت: {"ext":الخارجية,"int":الداخلية}. قِسها مقابل بُعد مكتوب؛ وإن لم تستطع فاستعمل 0.24 للخارجية و0.12 للداخلية واذكر ذلك في "note".
- "scale": إذا كانت على المخطط أبعاد مكتوبة فضع {"estimated":false}. إن لم توجد أبعاد مكتوبة، فقدّر المقياس من أشياء معروفة الحجم، وأكثر من شيء واحد إن أمكن: الباب نحو 0.9 م عرضاً، سرير مفرد نحو 2 م طولاً، سيارة نحو 4.5 م طولاً، درجة السلم نحو 0.3 م عمقاً. ثم ضع {"estimated":true,"assumed":[عرض البيت,عمق البيت],"basis":"ما قدّرت منه"} بالمقاس الكلي الذي افترضته للبيت، واذكر في "note" أنك قدّرت.
- الفتحات: لكل شباك أو باب على حائط خارجي أو داخلي: "room" اسم الغرفة، "side" أحد N S E W (N = أعلى المخطط، E = يمين المخطط)؛ وإذا كانت الفتحة على حائط مائل لغرفة لها "poly" فاستخدم بدل side: "edge" رقم الحائط (0 = من الزاوية 0 إلى الزاوية 1، 1 = من الزاوية 1 إلى 2 …) و"at" مسافة منتصف الفتحة من بداية ذلك الحائط، "type" window أو door أو opening (فتحة بلا باب، مثل مدخل الدرج أو قوس)، "w" العرض، "h" الارتفاع، "sill" ارتفاع العتبة (0 للباب)، "at" المسافة من بداية حائط الغرفة إلى منتصف الفتحة (من اليسار للحوائط الأفقية، من الأعلى للرأسية)، و"swing" للباب: 1 إذا كانت المفصلة عند بداية حائط الغرفة (اليسار/الأعلى) و-1 عند نهايته؛ الباب يُفتح دائماً إلى داخل الغرفة المذكورة في "room". إن لم يُعرف الارتفاع استخدم 1.2 للشباك و2.1 للباب.
- كل انقطاع في خط الحائط = فتحة: باب إذا عليه قوس فتح أو يوصل بين فراغين أو للخارج (حتى لو لم يُرسم القوس)، وشباك إذا الحائط مرسوم بخطين رفيعين أو باللون الرمادي/الأزرق داخله. لا تترك أي انقطاع في حائط خارجي بدون فتحة، ولا تنسَ باب المطبخ أو باب الخدمة على الجانب أو الخلف.
- "party": جهات البيت الملاصقة لبيوت الجيران (حائط مشترك طويل بلا شبابيك، أو مكتوب عليه "جار")، قائمة من N S E W بنفس معنى side. إن لم تعرف ضع [].
- "front": جهة الشارع والمدخل الرئيسي (N S E W)؛ عادةً جهة الكراج أو الحديقة الأمامية أو باب البيت.
- "north": زاوية الشمال بالدرجات لو ظهر سهم الشمال (0 = أعلى الصورة، يزيد مع عقارب الساعة)، وإلا 0.
- "wallH": ارتفاع الحوائط بالمتر إن ذُكر، وإلا 3.
- اللوحات: قد تُعطى أكثر من لوحة: مساقط الأدوار، والواجهات (منظر البيت من الخارج)، والمقاطع، ومسقط السطح. استعملها كلها. "sheets": أنواع اللوحات التي قرأتها من plan و elevation و section و roof. بلا لوحة واجهة لا يمكن معرفة عرض الشبابيك الخارجية وارتفاعها وجلستها: قل ذلك في "note".
- من الواجهات: ضع كل شباك وباب خارجي على حائط المسقط الذي يقع فيه، بعرضه "w" وارتفاعه "h" وجلسته "sill" كما هي مكتوبة على الواجهة (الشباك من الأرض إلى السقف جلسته 0). الشباك أو الزجاج الذي يمتد من دور إلى الدور الذي فوقه (بجانب الدرج أو فوق صالة): ضعه مرة واحدة على الدور الأسفل، "h" ارتفاعه كله، و"rise":2؛ والمكان فوقه في الدور الأعلى يكون "void" أو الدرج.
- من المقاطع: الارتفاع الصافي لكل دور من الأرضية إلى السقف كـ "h" على الدور (مثلاً 3.4 للأرضي و3.1 للأول). إن كُتبت المناسيب فقط: الفرق بينها ناقص البلاطة (نحو 0.2 م).
- "parapet": ارتفاع سياج السطح بالمتر (من الواجهة أو المقطع)، وإلا 1.
- الشرفة (البالكون): "type":"terrace" بحدودها هي، حتى لو بارزة عن الدور الذي تحتها؛ و"rail":true إذا كان حدّها درابزين (قضبان أو زجاج) لا جداراً مصمتاً؛ و"cover":true إذا كانت مؤطّرة: سقف فوقها بارز وجداران جانبيان بارتفاع الطابق.
- "extras" على الدور للأشياء خارج الغرف: ساتر شرائح {"type":"screen","x1":…,"y1":…,"x2":…,"y2":…,"h":الارتفاع,"sill":0} على خطه؛ ودرج خارجي {"type":"stair","x":…,"y":…,"w":…,"d":…,"rise":الارتفاع الذي يصعده,"up":"N"} حيث "up" الجهة التي يصعد نحوها.
- المسبح: "type":"open","kind":"pool"؛ التراس الخشبي (الأرضية الخشبية، وسمِّه «تراس خشبي»): "type":"open","kind":"deck"؛ مظلة السيارة أو موقفها المكشوف: "type":"open","kind":"garage" واسمه «مظلة سيارة»؛ الثيل (العشب، غالباً ملوّن بالأخضر): "type":"open","kind":"lawn"؛ حوض الزراعة: "type":"open","kind":"planting". الملحق المنفصل (بناء صغير مستقل في الأرض): غرفه غرف عادية، أسماؤها تبدأ بـ «ملحق: ».
- مخطط بلا أسماء غرف: سمِّ كل غرفة من أثاثها وتجهيزاتها (سرير ← غرفة نوم، مرحاض ومغسلة ← حمام، مجلى وطباخ ← مطبخ، كنب ← معيشة، طاولة وكراسٍ ← طعام، سيارة ← كراج) وقل في "note" إن الأسماء مستنتجة.

الصيغة:
{"version":3,"north":0,"wallH":3,"party":[],"front":"S","walls":{"ext":0.24,"int":0.12},"scale":{"estimated":false},"sheets":["plan"],"parapet":1,"note":"","floors":[{"name":"الأرضي","h":3,"rooms":[{"name":"صالة","kind":"hall","type":"room","x":0,"y":0,"w":5.2,"h":4,"size":[4.9,3.7]},{"name":"درج","kind":"stairs","type":"stairs","x":5.2,"y":0,"w":2.5,"h":4},{"name":"مدخل","kind":"lobby","type":"room","poly":[[0,4],[3,4],[3,6],[1,6],[0,5]]}],"openings":[{"room":"صالة","side":"N","type":"window","w":1.5,"h":1.2,"sill":0.9,"at":2.5},{"room":"صالة","side":"E","type":"door","w":0.9,"h":2.1,"sill":0,"at":1,"swing":1},{"room":"مدخل","edge":3,"type":"door","w":1.0,"h":2.1,"sill":0,"at":0.7,"swing":1}]}]}

قبل أن ترسل، تحقق بنفسك:
1) كل اسم غرفة مكتوب على المخطط موجود في JSON، وكل منور موجود كـ shaft.
2) في كل صف أفقي من البيت مجموع عروض المستطيلات = عرض البيت كله، وفي كل عمود مجموع الأعماق = عمقه (لا فراغات ولا تداخل)، والمقاسات المكتوبة من الداخل مع الجدران تعطي المجموع نفسه.
3) كل باب وشباك وانقطاع في الحائط على الصورة له فتحة في "openings"، وعددها نفس عدد الأقواس والشبابيك في الصورة.
4) الحوائط المائلة مائلة والدرج الدائري دائري، لا مستطيلات بدلها.
5) إذا الأرقام المكتوبة على الصورة لا تتطابق مع بعضها، اذكر ذلك في "note" واعتمد الأرقام المكتوبة على الأطوال المقيسة بالعين.
6) كل شباك خارجي على الواجهة موجود على حائط المسقط الذي يواجه جهتها، والزجاج الممتد على دورين موجود مرة واحدة بـ "rise":2.`;

const PROMPT_EN = `You are an engineering assistant. In front of you is a picture of an architectural floor plan of one or more floors. Extract the rooms with their real shapes (rectangles, or polygons where there are angled walls) and return the result as JSON only, with no explanation.

Rules:
- Unit: metre. Round every value to the nearest 0.1 m.
- The origin (0,0) is the top-left corner of the plan; x grows to the right, y grows downwards.
- Every floor of the plan is its own item in "floors", with the same origin, so the floors line up on top of each other. Copy repeated (typical) floors.
- A rectangular room: x, y of its top-left corner, w the width, h the depth.
- A room with an angled wall or a cut corner (angled entrance, slanted facade, triangular balcony): do not turn it into a rectangle. Give it "poly": the list of its corners in order around the room [[x,y],[x,y],…] to 0.01 m, computed from the lengths and angles written on the plan. An angled wall shared by two rooms must have exactly the same two points in both rooms.
- An L-shaped room with square walls: a main rectangle + "part" as below.
- Light well: any space marked «منور» (light well), or drawn with hatching / a tile pattern / grey inside the house and closed by walls = "type":"shaft" (open to the sky). Do not merge it into a room and do not ignore it. Draw its real outline exactly: if it wraps around a stair or has a bend, use "poly" or "part".
- Round stair (steps fanning around a centre in a half circle or arc, or marked R): "type":"stairs" and "stair":{"style":"curved","open":"E","behind":"منور"} where "open" is the straight side open to the hall (N S E W) and "behind" is the name of the room or light well behind the arc (it takes the empty corners behind the arc); x,y,w,h is the rectangle holding the half circle: open side length = 2 × radius R, depth = R. A straight stair has no "stair".
- "type" of each room: "room" for rooms, corridors and bathrooms; "stairs" for the stair hall; "shaft" for a light well or an inner courtyard (open to the sky, closed by the house on all sides); "open" for a front garden, yard or open car space between the house and the street (put its outside gate or opening in "openings" on its outside wall); "part" for an extra rectangle that completes a non-rectangular room, with "group" = name of the main room (instead of splitting it into two rooms); "terrace" for an open terrace or balcony on upper floors; "void" for a double-height void (an opening in the slab above the hall of the floor below).
- A named space inside the house (sitting area, living, hall…) = "room" even if its front is glass or curved; "terrace" only if it is marked terrace/balcony/roof or is clearly open with no roof.
- "kind" of each room, used by the checks and the cooling calculation: bed / bath / kitchen / hall / dining / majlis / lobby / corridor / service / garage.
- Neighbouring rooms must touch exactly (same coordinates on the shared edge) and must not overlap.
- Sizes written inside a room are its INSIDE sizes, between the wall faces. Place each room so that its rectangle reaches the outer face of an outside wall and the centre line of an inside wall: w = the written width + the outside-wall thickness on each outside side + half the inside-wall thickness on each inside side (the same for h). Each row then adds up to the overall width of the house with its walls. Give each room its written inside size as "size":[width,depth] (null for a side with no number).
- "walls": the wall thicknesses in metres as drawn: {"ext":outside,"int":inside}. Measure them against a written size; if you cannot, use 0.24 outside and 0.12 inside and say so in "note".
- "scale": if the plan has written dimensions, give {"estimated":false}. If it has none, estimate the scale from things of known size, more than one where you can: a door about 0.9 m wide, a single bed about 2 m long, a car about 4.5 m long, a stair tread about 0.3 m deep. Then give {"estimated":true,"assumed":[house width,house depth],"basis":"what you estimated from"} with the overall size of the house you assumed, and say in "note" that you estimated.
- Openings: for every window or door on an outside or inside wall: "room" the room name, "side" one of N S E W (N = top of the plan, E = right of the plan); if the opening is on an angled wall of a room that has "poly", use instead of side: "edge" the wall number (0 = from corner 0 to corner 1, 1 = from corner 1 to 2 …) and "at" the distance of the opening's centre from the start of that wall; "type" window, door or opening (a doorless opening, such as a stair entrance or an arch); "w" the width; "h" the height; "sill" the sill height (0 for a door); "at" the distance from the start of the room's wall to the centre of the opening (from the left on horizontal walls, from the top on vertical walls); and "swing" for a door: 1 if the hinge is at the start of the room's wall (left/top), -1 at its end; a door always opens into the room named in "room". If the height is unknown use 1.2 for a window and 2.1 for a door.
- Every break in a wall line = an opening: a door if it has a swing arc, or joins two spaces or leads outside (even if no arc is drawn); a window if the wall is drawn with two thin lines or grey/blue inside. Leave no break in an outside wall without an opening, and do not forget the kitchen door or a service door at the side or back.
- "party": the sides of the house that touch the neighbours' houses (a long shared wall with no windows, or marked "جار" (neighbour)), a list of N S E W with the same meaning as side. If you do not know, put [].
- "front": the side of the street and the main entrance (N S E W); usually the side of the garage, the front garden or the house door.
- "north": the north angle in degrees if a north arrow is shown (0 = top of the picture, growing clockwise), else 0.
- "wallH": the wall height in metres if given, else 3.
- Sheets: you may be given more than one sheet: floor plans, elevations (the outside views of the house), sections and the roof plan. Use them all. "sheets": the kinds of sheet you read, from plan, elevation, section, roof. Without an elevation the outside windows' widths, heights and sills cannot be known: say so in "note".
- From the elevations: put each outside window and door on the plan wall it is in, with its width "w", height "h" and sill "sill" as dimensioned on the elevation (a window from floor to ceiling has sill 0). A window or glass panel that runs from one floor up through the floor above (beside a stair, over a hall): put it once, on the lower floor, with "h" its full height and "rise":2; the space above it on the upper floor must be "void" or the stair.
- From the sections: each floor's clear height, floor to ceiling, as "h" on the floor (for example 3.4 on the ground floor and 3.1 on the first). If only the levels are written: their difference less the slab (about 0.2 m).
- "parapet": the roof parapet height in metres (from the elevation or section), else 1.
- Balcony: "type":"terrace" with its own outline, even where it stands out beyond the floor below; "rail":true if its edge is a railing (bars or glass) rather than a solid wall; "cover":true if it is framed: a slab over it and side walls the storey's height.
- "extras" on a floor, for things outside the rooms: a slatted screen {"type":"screen","x1":…,"y1":…,"x2":…,"y2":…,"h":height,"sill":0} along its line; an outside stair {"type":"stair","x":…,"y":…,"w":…,"d":…,"rise":the height it climbs,"up":"N"} where "up" is the side it climbs toward.
- A pool: "type":"open","kind":"pool"; a timber deck: "type":"open","kind":"deck"; a car shade or open parking: "type":"open","kind":"garage"; a lawn (grass, often coloured green): "type":"open","kind":"lawn"; a planting bed: "type":"open","kind":"planting". A detached annex (a small separate building on the plot): its rooms are ordinary rooms, their names starting with "Annex: ".
- A plan with no room names: name each room from its furniture and fixtures (bed → bedroom, WC and basin → bathroom, sink and cooker → kitchen, sofas → living, table and chairs → dining, car → garage) and say in "note" that the names are inferred.

Format:
{"version":3,"north":0,"wallH":3,"party":[],"front":"S","walls":{"ext":0.24,"int":0.12},"scale":{"estimated":false},"sheets":["plan"],"parapet":1,"note":"","floors":[{"name":"Ground","h":3,"rooms":[{"name":"Hall","kind":"hall","type":"room","x":0,"y":0,"w":5.2,"h":4,"size":[4.9,3.7]},{"name":"Stair","kind":"stairs","type":"stairs","x":5.2,"y":0,"w":2.5,"h":4},{"name":"Entrance","kind":"lobby","type":"room","poly":[[0,4],[3,4],[3,6],[1,6],[0,5]]}],"openings":[{"room":"Hall","side":"N","type":"window","w":1.5,"h":1.2,"sill":0.9,"at":2.5},{"room":"Hall","side":"E","type":"door","w":0.9,"h":2.1,"sill":0,"at":1,"swing":1},{"room":"Entrance","edge":3,"type":"door","w":1.0,"h":2.1,"sill":0,"at":0.7,"swing":1}]}]}

Before you send, check it yourself:
1) Every room name written on the plan is in the JSON, and every light well is there as a shaft.
2) In every horizontal row of the house the widths of the rectangles add up to the overall width of the house, and in every column the depths add up to its depth (no gaps, no overlaps); the written inside sizes plus the walls give the same totals.
3) Every door, window and wall break in the picture has an item in "openings", and their number equals the number of swing arcs and windows in the picture.
4) Angled walls stay angled and a round stair stays round, not rectangles.
5) If the numbers written on the picture do not agree with each other, say so in "note" and trust the written numbers over lengths measured by eye.
6) Every outside window on an elevation is on the plan wall that faces that way, and glass through two floors is there once, with "rise":2.`;

const RULES_EN = {
  z2: 'Guests at the street: the guest room / majlis in the front row, next to the entrance',
  z3: 'Privacy: bedrooms in the back row (as far as possible from the entrance) or on the upper floor',
  z2b: 'A separate majlis door on the street',
  z4: 'The kitchen next to the hall/dining, and next to the light well if there is one',
  z5: 'Service: the maid\'s room with its bathroom near the kitchen; the driver\'s room next to the garage with an outside door',
  z7: 'The light well / inner garden deep in the house; the kitchen, bathrooms and bedrooms next to it open onto it',
  z9: 'Wet rooms stacked between floors: stair, light well and bathrooms in the same place on every floor',
  u1: 'The upper floor is not a copy of the ground floor: what the bedrooms do not need becomes an open terrace (above the guest rooms on the street side, or at the back)',
  u2: 'A double-height void above the hall, open to the upper lounge with a railing, so light and air reach the ground floor',
  y1: 'An open front yard (garden and car parking) between the street and the house',
  y2: 'Extra width does not inflate the rooms (limit 1.3× the minimum dimension): it becomes an inner garden in the back row or a covered carport in the front row',
  z10: 'The stair in the hall near the entrance, not seen from the guest room',
  g2: 'The en-suite bathroom is a 2.2 m box in the corner of the room on the corridor side, entered from inside the room; the room wraps around it at full depth with its entrance next to it',
  g3: 'Bathroom and laundry 2.2–3 m deep on the corridor side; the rest of the depth is a dressing room for the next bedroom, wash basins at the entrance, or a store',
  b1: 'Every room\'s door opens onto the hall or lounge; no room is entered through a bedroom except its en-suite bathroom',
  b5: 'Doors open into the room',
  w1: 'No windows on side walls that touch the neighbours (side setback under 1 m): light comes from the facade, the back, the light well, the inner garden and the terrace only',
  s1: 'Window area of a room ≥ the set share of its floor area (spread over the outside walls)',
  s2: 'The west wall is the last choice for a window, and gets the smallest window that meets the share',
  s3: 'One window is at most 2.4 m wide; wider is split',
  s4: 'Bathroom window 0.6 × 0.6 with a 1.6 m sill, on the light well or outside',
};

const pre = (prefix, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [prefix + k, v]));
const tz = (n) => (n >= 0 ? '+' : '') + n;

export const AR = {
  // ---------------------------------------------------------------- plot answers (B's form words)
  'site.intro': 'أدخل الأرض وأجب عن الأسئلة، تُرسم لك مسودة بالقواعد المكتوبة أدناه. ثم عدّل كل شيء بيدك في «المخطط». الشارع دائماً في أسفل الرسم المولَّد.',
  'site.h.plot': 'الأرض والأسئلة', 'site.fs.land': '1 · النمط والأرض', 'site.fs.unbuilt': '2 · ما يُترك بلا بناء', 'site.fs.light': '3 · ضوء وهواء', 'site.fs.house': '4 · البيت',
  'site.f.pattern': 'نمط البيت', 'site.f.W': 'عرض الأرض على الشارع (م)', 'site.f.D': 'عمق الأرض (م)', 'site.f.corner': 'أرض زاوية (شارعان)', 'site.f.street': 'جهة الشارع من البيت (البوصلة)', 'site.f.northAdj': 'انحراف عن الجهات الأربع (°)',
  'site.f.setF': 'ارتداد أمامي (م)', 'site.f.setS': 'ارتداد جانبي (م)', 'site.f.setB': 'ارتداد خلفي (م)', 'site.f.garden': 'فناء أمامي (حديقة + موقف)، عمقه (م)', 'site.f.garage.w': 'كراج داخل البناء: عرض (م)', 'site.f.garage.d': 'كراج: عمق (م)', 'site.f.passage': 'ممر جانبي، عرضه (م)',
  'site.f.open.kind': 'الفراغ المفتوح', 'site.f.open.w': 'عرضه (م)', 'site.f.open.d': 'عمقه (م)',
  'site.f.floors': 'عدد الأدوار', 'site.f.roofUsed': 'السطح مستعمل', 'site.f.bedrooms': 'غرف النوم', 'site.f.ensuite': 'منها بحمام ملحق', 'site.f.majlis': 'المجلس', 'site.f.majlisDoor': 'باب مستقل للمجلس على الشارع',
  'site.f.maid': 'غرفة خادمة', 'site.f.driver': 'غرفة سائق', 'site.f.dirtyK': 'مطبخ تحضيري', 'site.f.laundry': 'غرفة غسيل', 'site.f.family': 'عدد أفراد العائلة', 'site.f.cars': 'مواقف السيارات',
  'site.o.pattern.iraq': 'عراقي', 'site.o.pattern.gulf': 'خليجي', 'site.o.street.S': 'جنوب', 'site.o.street.N': 'شمال', 'site.o.street.E': 'شرق', 'site.o.street.W': 'غرب',
  'site.o.open.kind.shaft': 'منور', 'site.o.open.kind.garden': 'حديقة داخلية', 'site.o.open.kind.none': 'لا شيء',
  'site.o.majlis.guest': 'غرفة ضيوف', 'site.o.majlis.one': 'مجلس واحد', 'site.o.majlis.two': 'مجلس رجال ونساء', 'site.o.majlis.none': 'بلا',
  'site.badNumber': (p) => `قيمة غير مقبولة: أدخل رقماً بين ${p.min} و${p.max}. لم يتغير شيء.`,
  'site.buildable': (p) => `المساحة القابلة للبناء بعد الارتدادات والحديقة والممر: ${p.w} × ${p.d} م، زاويتها العليا اليسرى عند (${p.x}، ${p.y}).` + (p.saved ? '' : ' (هذه القيم الافتراضية، تُحفظ في المشروع عند أول تعديل أو عند الرسم.)'),
  'site.pattern.ask': (p) => `تغيّر النمط إلى «${p.pattern}». هل تريد قيمه الافتراضية؟ تتغير: الحدود الدنيا، الارتدادات، الفناء الأمامي، أبعاد الأرض، المجلس، الغسيل، وارتفاع الحوائط. يمكنك التراجع بعد ذلك.`,
  'site.pattern.reset': 'نعم، ضع القيم الافتراضية', 'site.pattern.keep': 'لا، أبقِ قيمي', 'site.pattern.done': (p) => `وُضعت القيم الافتراضية للنمط (ارتفاع الحوائط ${p.wallH} م).`,
  // ---------------------------------------------------------------- minimum sizes
  'site.h.mins': 'الحدود الدنيا (تُفحص بها النتيجة ويُرسم بها المخطط التلقائي)', 'site.h.minsOff': 'الحدود الدنيا (يُفحص بها المخطط)',
  'site.introOff': 'مقاس الأرض، والحدود الدنيا للغرف التي يقيس عليها فحص المخطط، وإعدادات المشروع (الجيران، الأسوار، الارتفاع، الشمال، المدينة)، وصورة المخطط خلف الرسم للمقارنة.',
  'site.h.plotOff': 'الأرض', 'site.fs.size': 'مقاس الأرض',
  'site.mins.noteOff': 'حدود دنيا يقيس عليها فحص المخطط مساحات الغرف. كلها تقديرات من نسخة سابقة من الأداة بلا مصدر، وليست من كود بناء عراقي أو خليجي؛ عدّلها حسب الكود المحلي.',
  'site.mins.note': 'قيم مقترحة تتغير مع النمط؛ عدّلها حسب الكود المحلي. كلها تقديرات من نسخة سابقة من الأداة بلا مصدر، وليست من كود بناء عراقي أو خليجي.',
  'site.mins.col.item': 'البند', 'site.mins.col.value': 'القيمة', 'site.mins.col.default': 'الافتراضي للنمط', 'site.mins.col.status': 'الحالة', 'site.mins.changed': 'معدّلة',
  'site.min.bed': 'غرفة نوم', 'site.min.bedDim': 'أصغر بُعد لغرفة نوم', 'site.min.master': 'غرفة نوم رئيسية', 'site.min.guest': 'مجلس / ضيوف', 'site.min.hall': 'هول / صالة', 'site.min.kitchen': 'مطبخ',
  'site.min.bath': 'حمام', 'site.min.wc': 'حمام ضيوف', 'site.min.maid': 'غرفة خادمة', 'site.min.corr': 'عرض الممر', 'site.min.stairW': 'عرض الدرج', 'site.min.wfr': 'شبابيك ÷ مساحة الغرفة',
  'site.unit.m2': 'م²', 'site.unit.m': 'م', 'site.unit.pct': '%',
  'site.status.estimate': 'تقدير', 'site.status.referenced': 'له مرجع', 'site.status.design-rule': 'قاعدة تصميم',
  // ---------------------------------------------------------------- rules
  'site.h.rules': 'القواعد المستعملة في الرسم', 'site.rules.note': 'كل سطر قاعدة مكتوبة لا تخمين. أوقف ما لا يناسبك قبل الرسم. تظهر قواعد النمط المختار فقط.', 'site.rules.fixed': 'ثابتة في هذه النسخة',
  ...pre('site.rule.', Object.fromEntries(B_RULES.map((r) => [r[0], r[1]]))),
  // ---------------------------------------------------------------- generator
  'site.h.gen': 'رسم المخطط من الأجوبة', 'site.gen.note': 'يُستبدل المخطط الحالي بمخطط مولَّد من الأجوبة أعلاه. تبقى الأجوبة وإعدادات المشروع (المدينة، الأسوار، ارتفاع الحوائط). يمكنك التراجع.',
  'site.gen.button': 'ارسم المخطط من الأجوبة', 'site.gen.ask': 'سيُستبدل المخطط الحالي بمخطط جديد مولَّد من الأجوبة. يمكنك التراجع بعد ذلك. هل تريد المتابعة؟', 'site.gen.ok': 'نعم، ارسم', 'site.cancel': 'إلغاء',
  'site.gen.done': (p) => `رُسم المخطط: ${countAr(p.floors, 'floor')}، ${countAr(p.rooms, 'room')}، ${countAr(p.openings, 'opening')}.`, 'site.gen.result': (p) => `المخطط المولَّد: ${countAr(p.floors, 'floor')}، ${countAr(p.rooms, 'room')}، ${countAr(p.openings, 'opening')} (أبواب وشبابيك).`,
  'site.gen.party': (p) => 'جهات الجيران حُسبت من الارتداد الجانبي (قاعدة w1): ' + p.sides, 'site.none': 'لا شيء', 'site.gen.goPlan': 'افتح المخطط',
  'site.gen.warnings': (p) => `ملاحظات الرسم التلقائي (${p.n}):`, 'site.gen.warnSource': 'هذه الملاحظات من قواعد الرسم التلقائي نفسه.', 'site.gen.noWarnings': 'لا ملاحظات من الرسم التلقائي.',
  'site.gen.same': 'نفس الأجوبة تعطي نفس المخطط كل مرة. عدّل أي غرفة أو باب أو شباك من تبويب «المخطط».',
  'site.gen.engineer': 'هذا مخطط أولي تناقشه مع العائلة وتأخذه للمهندس. الهيكل والأساسات تحتاج مهندساً.',
  // ---------------------------------------------------------------- project settings
  'site.h.settings': 'إعدادات المشروع', 'site.set.sides': 'الشارع والجيران', 'site.set.street': 'جهة الشارع في الرسم',
  'site.side.N': 'أعلى الرسم (N)', 'site.side.E': 'يمين الرسم (E)', 'site.side.S': 'أسفل الرسم (S)', 'site.side.W': 'يسار الرسم (W)',
  'site.set.party': 'جهات ملاصقة للجيران (حائط مشترك)', 'site.set.sidesNote': 'الجهات هنا جهات الرسم (N = أعلى الرسم)، أما الجهات الحقيقية فتأتي من زاوية الشمال.',
  'site.set.fences': 'الأسوار والستائر (م)', 'site.fence.front': 'سور الشارع', 'site.fence.side': 'سور جانبي وخلفي', 'site.fence.parapet': 'ستارة السطح والتراس', 'site.fence.railing': 'درابزين الفراغ المزدوج',
  'site.fence.default': (p) => `فارغ = ${p.v} م (${p.status}: ${p.src})`, 'site.fence.railingDefault': 'فارغ = 1.0 م (تقدير: قيمة نسخة سابقة من الأداة في الرسم ثلاثي الأبعاد، RAIL، بلا مصدر). لا يدخل في الكميات حالياً.',
  'site.fence.src.front': 'القيمة الافتراضية في نسخة سابقة من الأداة', 'site.fence.src.side': 'القيمة الافتراضية في نسخة سابقة من الأداة', 'site.fence.src.parapet': 'نسخة سابقة من الأداة؛ نسخة سابقة من الأداة استعملتت 1.1 م. راجع كود البناء المحلي', 'site.fence.src.railing': 'نسخة سابقة من الأداة (ثابت RAIL في الرسم ثلاثي الأبعاد)، بلا مصدر؛ لا يدخل في الكميات حالياً',
  'site.fence.note': 'اترك الحقل فارغاً لاستعمال القيمة الافتراضية. هذه ليست قيماً من كود بناء.',
  'site.set.building': 'البناء والموقع', 'site.set.wallH': 'ارتفاع الحائط للدور (م، 2–8)', 'site.set.north': 'زاوية الشمال (°)',
  'site.set.northNote': '0 = الشمال في أعلى الرسم، وتزيد مع عقارب الساعة (90 = الشمال إلى يمين الرسم).',
  'site.set.city': 'المدينة', 'site.city.none': '— لم تُحدد —', 'site.city.unset': 'لم تُحدد مدينة بعد: حسابات الشمس والحرارة تحتاجها.',
  'site.city.info': (p) => `خط العرض ${p.lat}°، خط الطول ${p.lon}°، التوقيت UTC${tz(p.tz)}. الإحداثيات من Wikidata.`,
  'site.design.h': 'قيمك للتصميم (اختياري):', 'site.design.Tdb': 'الحرارة الجافة (°م)', 'site.design.DR': 'المدى اليومي (ك)', 'site.design.WB': 'الحرارة الرطبة (°م)',
  'site.design.note': 'اتركها فارغة لتُستعمل قيمة المدينة. قيمتك تُستعمل لهذا المشروع فقط وتظهر «قيمتك» في الحسابات؛ تغيير المدينة يمسحها.',
  'site.city.design': (p) => `ظروف التصميم: الحرارة الجافة ${p.Tdb} °م، الرطبة ${p.WB} °م، المدى اليومي ${p.DR} ك — من محطة ${p.station} (${p.km} كم)، ASHRAE 2025. الحالة: ${p.status}.`,
  'site.set.designTemps': 'ظروف التصميم لكل مدينة من أقرب محطة في جداول ASHRAE 2025؛ إن كانت المحطة بعيدة فالقيمة تقدير. المصدر لكل قيمة في «القيم المستعملة».',
  // ---------------------------------------------------------------- background image
  'site.h.underlay': 'صورة خلفية للتتبّع', 'site.ul.note': (p) => `صورة مخطط تحت الرسم لكل دور. تُصغَّر إلى ${p.max} بكسل على الضلع الأطول وتُحفظ داخل ملف المشروع (JPEG)، فيبقى الملف صغيراً ويُفتح مع صورته.`,
  'site.ul.floor': 'الدور', 'site.ul.floorN': (p) => 'دور ' + p.n, 'site.ul.load': 'حمّل صورة…', 'site.ul.none': 'لا صورة لهذا الدور.',
  'site.ul.info': (p) => `الصورة ${p.w}×${p.h} بكسل (${p.kb} ك.ب داخل الملف) · المقياس ${p.s}${p.sy ? ' أفقياً، ' + p.sy + ' رأسياً' : ''} بكسل/م · الإزاحة (${p.dx}، ${p.dy}) م · الشفافية ${p.a}`,
  'site.ul.alpha': 'وضوح الصورة', 'site.ul.dx': 'إزاحة أفقية (م)', 'site.ul.dy': 'إزاحة رأسية (م)',
  'site.ul.scaleH': 'المقياس من نقطتين', 'site.ul.scaleNote': 'اكتب المسافة الحقيقية بين نقطتين تعرفهما في الصورة (مثلاً طرفا حائط مكتوب طوله)، ثم اضغط الزر وانقر النقطتين على المخطط. تبقى النقطة الأولى في مكانها.',
  'site.ul.real': 'المسافة الحقيقية (م)', 'site.ul.scale': 'انقر نقطتين على المخطط', 'site.ul.needReal': 'اكتب المسافة الحقيقية أولاً (رقم أكبر من صفر).',
  'site.ul.noEditor': 'محرر المخطط غير جاهز.', 'site.ul.pickPrompt': (p) => `انقر النقطة الأولى ثم الثانية على الصورة (المسافة الحقيقية بينهما ${p.real} م). Esc للإلغاء.`,
  'site.ul.pickCancelled': 'أُلغي ضبط المقياس.', 'site.ul.samePoint': 'النقطتان متطابقتان: اختر نقطتين متباعدتين.', 'site.ul.scaled': (p) => `ضُبط المقياس: ${p.s} بكسل/م.`,
  'site.ul.fitH': 'مطابقة مع الأرض', 'site.ul.fitNote': 'تبحث الأداة عن الإطار الخارجي للمخطط في الصورة (أول وآخر صف وعمود تعبرها خطوط حبر طويلة = الحوائط الخارجية) وتمطّه على حدود الأرض إن أُدخلت أبعادها، وإلا على حدود الغرف المرسومة في هذا الدور. مقياس أفقي ورأسي منفصلان كما في نسخة سابقة من الأداة. راجع النتيجة بعينك.',
  'site.ul.fit': 'طابق الصورة مع الأرض', 'site.ul.remove': 'احذف الصورة',
  'site.ul.fitNoTarget': 'لا أرض ولا غرف لمطابقة الصورة معها: أدخل أبعاد الأرض أو ارسم الغرف أولاً.',
  'site.ul.fitNoFrame': 'لم أجد إطار المخطط في الصورة (لا خطوط حبر طويلة). اضبط المقياس من نقطتين بدلاً من ذلك.',
  'site.ul.fitted': (p) => `طوبقت الصورة مع ${p.basis} (${p.w} × ${p.d} م): الإطار ${p.fw}×${p.fh} بكسل، المقياس ${p.s} أفقياً و${p.sy} رأسياً بكسل/م. قارن الحوائط بالصورة تحتها.`,
  'site.ul.basis.plot': 'حدود الأرض', 'site.ul.basis.rooms': 'حدود الغرف المرسومة',
  'site.ul.badImage': 'تعذّرت قراءة الصورة. جرّب JPG أو PNG.', 'site.ul.removed': 'حُذفت الصورة (يمكنك التراجع).',
  'site.ul.loaded': (p) => `حُمّلت «${p.name}»: ${p.ow}×${p.oh} ← ${p.w}×${p.h} بكسل، ${p.kb} ك.ب محفوظة داخل ملف المشروع.`,

  // ================================================================ FILE & IMPORT
  'file.h.paste': 'لصق مخطط (JSON)', 'file.paste.note': 'الصق رد المساعد، أو محتوى ملف من الأداتين القديمتين (A أو B)، أو ملف مشروع v3. يُفحص النص أولاً، ثم يُطلب تأكيدك قبل استبدال المشروع الحالي (يمكن التراجع).',
  'file.paste.label': 'نص المخطط', 'file.paste.import': 'افحص وافتح', 'file.paste.clear': 'امسح', 'file.paste.empty': 'المربع فارغ: الصق نص المخطط أولاً.', 'file.paste.name': 'النص الملصوق',
  'file.ask.replace': (p) => `سيُستبدل المشروع الحالي${p.name ? ' «' + p.name + '»' : ''} بالمخطط الجديد. يمكنك التراجع بعد ذلك. هل تريد المتابعة؟`,
  'file.ask.replaceEmpty': 'سيُستبدل المشروع الحالي (لا غرف فيه بعد) بالمخطط الجديد. يمكنك التراجع بعد ذلك. هل تريد المتابعة؟', 'file.ask.ok': 'نعم، افتح',
  'file.rep.opened': 'فُتح المخطط. هذا تقرير الاستيراد:', 'file.rep.failed': 'لم يُفتح.', 'file.rep.reasons': (p) => `الأسباب (${p.n}):`, 'file.rep.more': (p) => `و${p.n} أسباب أخرى.`,
  'file.err.not-json': 'النص ليس JSON صالحاً (تأكد أنك نسخت الرد كاملاً من { إلى }).', 'file.err.no-floors': 'لا يوجد فيه "floors" بدور واحد على الأقل.',
  'file.err.invalid-v4': 'ملف مشروع v3 لكنه لا يطابق قواعد الصيغة 4.', 'file.err.invalid': 'نتيجة الاستيراد لا تطابق قواعد الصيغة 4.',
  'file.err.no-schema-version': 'ملف مشروع بلا رقم صيغة (schemaVersion).', 'file.err.no-migration': (p) => `لا توجد ترقية لهذه الصيغة القديمة (${p.code}).`,
  'file.rep.format': 'الصيغة المكتشفة:', 'file.fmt.v4': 'ملف مشروع v3 (الصيغة 4)', 'file.fmt.A': 'الأداة A (مخطط بيتك v2، الحرارة والطاقة)', 'file.fmt.B': 'الأداة B (أداة مخطط البيت v2.8، التصميم والهندسة) أو رد المساعد بصيغتها', 'file.fmt.common': 'صيغة مشتركة بلا علامات A أو B (قُرئت بقواعد B)',
  'file.rep.counts': (p) => `الأدوار ${p.floors} · الغرف ${p.rooms}${p.outdoor ? ` · المساحات الخارجية ${p.outdoor}` : ''} · الفتحات ${p.openings}`,
  'file.rep.sheets': (p) => `اللوحات التي قُرئت: ${p.list}.`, 'file.list.sep': '، ', 'file.rep.sheets.none': 'لم تذكر القراءة اللوحات التي استعملتها.',
  'file.sheet.plan': 'المسقط', 'file.sheet.elevation': 'الواجهات', 'file.sheet.section': 'المقاطع', 'file.sheet.roof': 'مسقط السطح',
  'file.change.snapped-0.1-n': (p) => `قُرّبت أبعاد ${countAr(p.n, 'room')} إلى 0.1 م.`, 'file.rep.markers': 'العلامات التي حددت الصيغة:',
  'file.rep.skipped': (p) => `ما تُرك (${p.n})`, 'file.rep.changes': (p) => `ما تغيّر (${p.n})`, 'file.rep.notes': (p) => `ملاحظات (${p.n})`, 'file.rep.none': 'لا شيء.', 'file.rep.fileNote': 'ملاحظة الملف:',
  'file.rep.skipItem': (p) => `${p.what}${p.type ? ' (' + p.type + (p.w !== '' ? ' ' + p.w + ' م' : '') + ')' : ''}${p.room ? ' في «' + p.room + '»' : ''}${p.floor ? '، ' + p.floor : ''}: ${p.reason}`,
  'file.what.room': 'غرفة', 'file.what.opening': 'فتحة', 'file.optype.window': 'شباك', 'file.optype.door': 'باب', 'file.optype.opening': 'فتحة بلا باب',
  'file.reason.smaller-than-grid': 'أصغر من خلية الشبكة', 'file.reason.degenerate-polygon': 'شكلها غير صالح (أقل من 3 زوايا أو مساحة شبه صفر)', 'file.reason.room-missing': 'الغرفة المذكورة غير موجودة',
  'file.reason.edge-missing': 'رقم الحائط غير موجود في الغرفة', 'file.reason.no-wall': 'لا يوجد حائط في هذا المكان', 'file.reason.too-wide': (p) => 'أعرض من الحائط' + (p.wallLen ? ` (طول الحائط ${p.wallLen} م)` : ''), 'file.reason.too-tall': 'أعلى من ارتفاع الحائط',
  'file.change.window-sill-0-kept': (p) => `شباك بعتبة 0${p.room ? ' في «' + p.room + '»' : ''}: بقيت العتبة 0 (الأداتان القديمتان كانتا تجعلانها 0.9 م).`,
  'file.change.snapped-0.1': (p) => `«${p.room}»: قُرّبت الأبعاد إلى 0.1 م.`, 'file.change.part-without-parent': (p) => `«${p.room}»: جزء بلا غرفة أم، صار غرفة مستقلة.`,
  'file.change.opening-shortened': (p) => `«${p.room}»: ${p.type} ${p.lower ? 'خُفِّض ارتفاعه' : 'قُصِّر'} من ${p.from} م إلى ${p.to} م ليتّسع في حائطه${p.wallLen ? ' (طول الحائط ' + p.wallLen + ' م)' : ''}.`,
  'file.rep.walls': (p) => `سُمك الجدران: الخارجية ${p.ext} سم، الداخلية ${p.int} سم. مساحة كل غرفة تُقاس من الداخل، بين وجوه الجدران.`,
  'file.rep.noWalls': 'هذه القراءة لم تذكر سُمك الجدران: مساحة كل غرفة هي مستطيلها المرسوم حتى خطوط الجدران، فهي أكبر قليلاً من المساحة الداخلية.',
  'file.rep.estimated': (p) => `المقاسات تقديرية: لا أبعاد مكتوبة على المخطط، فافترضت القراءة أن البيت ${p.W} × ${p.D} م${p.basis ? ' (' + p.basis + ')' : ''}. أدخل طولاً حقيقياً واحداً تحت.`,
  'file.rep.sizes': 'المقاسات المكتوبة على المخطط مقابل الأداة', 'file.rep.sizes.room': 'الغرفة', 'file.rep.sizes.written': 'مكتوب على المخطط', 'file.rep.sizes.tool': 'في الأداة (من الداخل)', 'file.rep.sizes.diff': 'الفرق',
  'file.rep.sizes.val': (p) => `${p.w} × ${p.h} = ${p.a} م²`, 'file.rep.sizes.area': (p) => `${p.a} م²`,
  'file.rep.readerNote': 'ملاحظة القراءة:',
  'file.note.partyW1': (p) => 'جهات الجيران من ارتدادات الأرض (قاعدة B رقم w1): ' + (p.sides === 'none' ? 'لا شيء' : p.sides), 'file.note.curvedPoly': (p) => `درج دائري جاء مضلعاً، بقي كما هو: ${p.room}`,
  'file.note.common': 'لا علامات A أو B: قُرئ بقواعد B (دقة 0.1 م).', 'file.note.both': 'في الملف علامات A وB معاً: قُرئ كـB ونُسخت حقول A (الجيران، جهة الشارع…).',
  'file.note.newer': 'حُفظ بإصدار أحدث من الأداة: قد تُهمل حقول أضافها.', 'file.note.calcVersion': (p) => `حُفظ بنسخة حسابات ${p.saved}، والأداة تستعمل ${p.current}: قد تختلف بعض النتائج (انظر CHANGELOG).`,
  'file.h.photo': 'قراءة مخطط من صورة (عبر مساعد ذكاء اصطناعي)', 'file.photo.s1': 'انسخ النص أدناه.', 'file.photo.s2': 'افتح مساعد ذكاء اصطناعي يقرأ الصور، مثل Claude، أرفق صورة مخططك، والصق النص.', 'file.photo.s3': 'انسخ رد Claude كاملاً والصقه في مربع «لصق مخطط» أعلاه.', 'file.photo.s4': 'راجع الغرف بنفسك في «المخطط»: الذكاء الاصطناعي يقرأ الصورة، لكن الأبعاد مسؤوليتك.',
  'file.photo.note': 'لا تتصل هذه الأداة بالإنترنت: النسخ واللصق يتمّان بيدك.', 'file.photo.label': 'نص الطلب للمساعد', 'file.photo.copy': 'انسخ النص',
  'file.photo.copied': 'تم النسخ ✓ الصقه في المساعد مع صورة المخطط.', 'file.photo.manual': 'النسخ التلقائي غير متاح هنا: النص محدَّد في المربع، انسخه بـ Ctrl+C.',
  'file.prompt': PROMPT_AR,
  'file.h.file': 'ملف المشروع', 'file.file.note': 'المشروع يُحفظ ملفاً على جهازك (.home-plan.json) ويُفتح منه. الحفظ التلقائي في المتصفح ليس النسخة الوحيدة: احفظ في ملف.', 'file.file.save': 'حفظ في ملف', 'file.file.open': 'فتح ملف…',
  'file.h.export': 'التصدير والطباعة', 'file.export.note': 'كل ملف يُبنى من الحسابات نفسها التي تراها في النتائج، بلغة الواجهة الحالية. القيم التقديرية أو التي تحتاج تحقّقاً تحمل حالتها في الملف.',
  'file.export.report': 'طباعة التقرير (أو حفظه PDF)', 'file.export.xlsx': 'الجداول في ملف Excel', 'file.export.dxf': 'المخطط بصيغة DXF (طبقات)',
  'file.export.dxfLabels': 'نصوص ملف DXF:', 'file.export.dxfLatin': 'بحروف لاتينية (إنكليزية): تُقرأ في أي برنامج CAD', 'file.export.dxfTyped': 'الأسماء كما كُتبت (العربية تحتاج خطاً عربياً في برنامج CAD)',
  'file.export.dxfNote': 'برامج CAD ترسم الحروف العربية منفصلة ما لم يُختر لها خط يدعمها. مع «كما كُتبت» تكون أسماء الغرف وحدها في طبقة Fn-TEXT-NAMES وبنمط النص ROOMNAMES، فيكفي أن يُغيَّر خط هذا النمط.',
  'file.export.csvFmt': 'صيغة CSV:', 'file.export.csvStd': 'عادية (فاصلة ,) لأي برنامج', 'file.export.csvExcel': (p) => `لـ Excel على هذا الجهاز (فاصل «${p.sep}» حسب منطقة المتصفح)`,
  'file.export.csvExcelNote': 'لفتح الجداول في Excel يُنصح بملف Excel أعلاه. إن ظهر ملف CSV في عمود واحد، فاختر الصيغة الأخرى.',
  'file.export.csvNote': 'أو كل جدول وحده بصيغة CSV:', 'file.export.csv.boq': 'جدول الكميات', 'file.export.csv.loads': 'جدول الأحمال', 'file.export.csv.panels': 'جدول اللوحات', 'file.export.csv.openings': 'جدول الأبواب والشبابيك',
  'file.export.done': ({ name }) => `جُهّز الملف ${name}.`, 'file.export.printing': 'فُتحت نافذة الطباعة. لحفظه PDF اختر «حفظ بصيغة PDF» فيها.', 'file.export.empty': 'لا توجد غرف بعد، فلا شيء يُصدَّر.', 'file.export.failed': ({ msg }) => `تعذّر التصدير: ${msg}`,
  'file.h.json': 'المشروع الحالي بصيغة JSON', 'file.json.note': 'للقراءة فقط. الصور الخلفية مختصرة في العرض وكاملة في الملف.', 'file.json.show': 'اعرض JSON', 'file.json.download': 'نزّل JSON',
};

export const EN = {
  'site.intro': 'Enter the plot and answer the questions; a draft is drawn with the written rules below. Then change everything by hand in «Plan». In the generated drawing the street is always at the bottom.',
  'site.h.plot': 'Plot and questions', 'site.fs.land': '1 · Pattern and plot', 'site.fs.unbuilt': '2 · What stays unbuilt', 'site.fs.light': '3 · Light and air', 'site.fs.house': '4 · The house',
  'site.f.pattern': 'House pattern', 'site.f.W': 'Plot width on the street (m)', 'site.f.D': 'Plot depth (m)', 'site.f.corner': 'Corner plot (two streets)', 'site.f.street': 'Street side of the house (compass)', 'site.f.northAdj': 'Deviation from the four directions (°)',
  'site.f.setF': 'Front setback (m)', 'site.f.setS': 'Side setback (m)', 'site.f.setB': 'Back setback (m)', 'site.f.garden': 'Front yard (garden + parking), depth (m)', 'site.f.garage.w': 'Garage inside the building: width (m)', 'site.f.garage.d': 'Garage: depth (m)', 'site.f.passage': 'Side passage, width (m)',
  'site.f.open.kind': 'Open space', 'site.f.open.w': 'Its width (m)', 'site.f.open.d': 'Its depth (m)',
  'site.f.floors': 'Number of floors', 'site.f.roofUsed': 'Roof is used', 'site.f.bedrooms': 'Bedrooms', 'site.f.ensuite': 'Of which with en-suite bathroom', 'site.f.majlis': 'Majlis', 'site.f.majlisDoor': 'Separate majlis door on the street',
  'site.f.maid': 'Maid\'s room', 'site.f.driver': 'Driver\'s room', 'site.f.dirtyK': 'Preparation ("dirty") kitchen', 'site.f.laundry': 'Laundry room', 'site.f.family': 'Family members', 'site.f.cars': 'Car parking spaces',
  'site.o.pattern.iraq': 'Iraqi', 'site.o.pattern.gulf': 'Gulf', 'site.o.street.S': 'South', 'site.o.street.N': 'North', 'site.o.street.E': 'East', 'site.o.street.W': 'West',
  'site.o.open.kind.shaft': 'Light well', 'site.o.open.kind.garden': 'Inner garden', 'site.o.open.kind.none': 'None',
  'site.o.majlis.guest': 'Guest room', 'site.o.majlis.one': 'One majlis', 'site.o.majlis.two': 'Men\'s and women\'s majlis', 'site.o.majlis.none': 'None',
  'site.badNumber': (p) => `Value not accepted: enter a number between ${p.min} and ${p.max}. Nothing changed.`,
  'site.buildable': (p) => `Buildable area after setbacks, front yard and passage: ${p.w} × ${p.d} m, top-left corner at (${p.x}, ${p.y}).` + (p.saved ? '' : ' (These are the defaults; they are saved in the project on the first change or when you generate.)'),
  'site.pattern.ask': (p) => `The pattern changed to «${p.pattern}». Use its default values? These change: minimum sizes, setbacks, front yard, plot size, majlis, laundry and wall height. You can undo afterwards.`,
  'site.pattern.reset': 'Yes, use the defaults', 'site.pattern.keep': 'No, keep my values', 'site.pattern.done': (p) => `Pattern defaults applied (wall height ${p.wallH} m).`,
  'site.h.mins': 'Minimum sizes (used to check the result and by the auto layout)', 'site.h.minsOff': 'Minimum sizes (the plan check uses them)',
  'site.introOff': 'The plot size, the room minimums the plan check measures against, the project settings (neighbours, fences, height, north, city), and the plan photo behind the drawing to compare.',
  'site.h.plotOff': 'Plot', 'site.fs.size': 'Plot size',
  'site.mins.noteOff': 'Minimums the plan check measures room sizes against. All are estimates from an earlier version of this tool with no source, not taken from an Iraqi or Gulf building code; edit them to your local code.',
  'site.mins.note': 'Proposed values that change with the pattern; edit them to your local code. All are estimates from an earlier version of this tool with no source, not taken from an Iraqi or Gulf building code.',
  'site.mins.col.item': 'Item', 'site.mins.col.value': 'Value', 'site.mins.col.default': 'Pattern default', 'site.mins.col.status': 'Status', 'site.mins.changed': 'changed',
  'site.min.bed': 'Bedroom', 'site.min.bedDim': 'Smallest bedroom dimension', 'site.min.master': 'Master bedroom', 'site.min.guest': 'Majlis / guest room', 'site.min.hall': 'Hall / lounge', 'site.min.kitchen': 'Kitchen',
  'site.min.bath': 'Bathroom', 'site.min.wc': 'Guest WC', 'site.min.maid': 'Maid\'s room', 'site.min.corr': 'Corridor width', 'site.min.stairW': 'Stair width', 'site.min.wfr': 'Windows ÷ room floor area',
  'site.unit.m2': 'm²', 'site.unit.m': 'm', 'site.unit.pct': '%',
  'site.status.estimate': 'estimate', 'site.status.referenced': 'referenced', 'site.status.design-rule': 'design rule',
  'site.h.rules': 'Rules used for the drawing', 'site.rules.note': 'Each line is a written rule, not a guess. Switch off what does not suit you before generating. Only the rules of the chosen pattern are shown.', 'site.rules.fixed': 'fixed in this version',
  ...pre('site.rule.', RULES_EN),
  'site.h.gen': 'Draw the plan from the answers', 'site.gen.note': 'The current plan is replaced by a plan generated from the answers above. The answers and the project settings (city, fences, wall height) are kept. You can undo.',
  'site.gen.button': 'Draw the plan from the answers', 'site.gen.ask': 'The current plan will be replaced by a new plan generated from the answers. You can undo afterwards. Continue?', 'site.gen.ok': 'Yes, draw it', 'site.cancel': 'Cancel',
  'site.gen.done': (p) => `Plan drawn: ${p.floors} floors, ${p.rooms} rooms, ${p.openings} openings.`, 'site.gen.result': (p) => `Generated plan: ${p.floors} floors, ${p.rooms} rooms, ${p.openings} openings (doors and windows).`,
  'site.gen.party': (p) => 'Neighbour sides taken from the side setback (rule w1): ' + p.sides, 'site.none': 'none', 'site.gen.goPlan': 'Open the plan',
  'site.gen.warnings': (p) => `Auto layout notes (${p.n}):`, 'site.gen.warnSource': 'These notes come from the auto layout\'s own rules.', 'site.gen.noWarnings': 'No notes from the auto layout.',
  'site.gen.same': 'The same answers give the same plan every time. Change any room, door or window in the «Plan» tab.',
  'site.gen.engineer': 'This is a first draft to discuss with the family and take to an engineer. Structure and foundations need an engineer.',
  'site.h.settings': 'Project settings', 'site.set.sides': 'Street and neighbours', 'site.set.street': 'Street side in the drawing',
  'site.side.N': 'Top of the drawing (N)', 'site.side.E': 'Right of the drawing (E)', 'site.side.S': 'Bottom of the drawing (S)', 'site.side.W': 'Left of the drawing (W)',
  'site.set.party': 'Sides touching the neighbours (shared wall)', 'site.set.sidesNote': 'These sides are sides of the drawing (N = top of the drawing); the real compass directions come from the north angle.',
  'site.set.fences': 'Fences and parapets (m)', 'site.fence.front': 'Street fence', 'site.fence.side': 'Side and back fence', 'site.fence.parapet': 'Roof and terrace parapet', 'site.fence.railing': 'Double-height void railing',
  'site.fence.default': (p) => `empty = ${p.v} m (${p.status}: ${p.src})`, 'site.fence.railingDefault': 'empty = 1.0 m (estimate: value of an earlier version of this tool in its 3D drawing, RAIL, no source). Not used in the quantities yet.',
  'site.fence.src.front': 'default of an earlier version of this tool', 'site.fence.src.side': 'default of an earlier version of this tool', 'site.fence.src.parapet': 'an earlier version of this tool; an earlier version of this tool used 1.1 m. Check the local building code', 'site.fence.src.railing': 'an earlier version of this tool (RAIL constant of its 3D drawing), no source; not used in the quantities yet',
  'site.fence.note': 'Leave a field empty to use the default. These are not values from a building code.',
  'site.set.building': 'Building and location', 'site.set.wallH': 'Wall height per floor (m, 2–8)', 'site.set.north': 'North angle (°)',
  'site.set.northNote': '0 = north at the top of the drawing, growing clockwise (90 = north to the right of the drawing).',
  'site.set.city': 'City', 'site.city.none': '— not set —', 'site.city.unset': 'No city set yet: the sun and heat calculations need one.',
  'site.city.info': (p) => `Latitude ${p.lat}°, longitude ${p.lon}°, time zone UTC${tz(p.tz)}. Coordinates from Wikidata.`,
  'site.design.h': 'Your design values (optional):', 'site.design.Tdb': 'Dry bulb (°C)', 'site.design.DR': 'Daily range (K)', 'site.design.WB': 'Wet bulb (°C)',
  'site.design.note': 'Leave empty to use the city\'s value. Your value is used for this project only and shows as "your value" in the calculations; choosing another city clears it.',
  'site.city.design': (p) => `Design conditions: dry bulb ${p.Tdb} °C, wet bulb ${p.WB} °C, daily range ${p.DR} K — from station ${p.station} (${p.km} km), ASHRAE 2025. Status: ${p.status}.`,
  'site.set.designTemps': 'Design conditions per city come from the nearest station in the ASHRAE 2025 tables; where the station is far away the value is an estimate. Each value\'s source is in "Values used".',
  'site.h.underlay': 'Background image for tracing', 'site.ul.note': (p) => `A plan picture under the drawing, per floor. It is reduced to ${p.max} px on the long side and saved inside the project file (JPEG), so the file stays small and opens with its picture.`,
  'site.ul.floor': 'Floor', 'site.ul.floorN': (p) => 'Floor ' + p.n, 'site.ul.load': 'Load image…', 'site.ul.none': 'No image for this floor.',
  'site.ul.info': (p) => `Image ${p.w}×${p.h} px (${p.kb} KB in the file) · scale ${p.s}${p.sy ? ' horizontal, ' + p.sy + ' vertical' : ''} px/m · offset (${p.dx}, ${p.dy}) m · opacity ${p.a}`,
  'site.ul.alpha': 'Image opacity', 'site.ul.dx': 'Horizontal offset (m)', 'site.ul.dy': 'Vertical offset (m)',
  'site.ul.scaleH': 'Scale from two points', 'site.ul.scaleNote': 'Type the real distance between two points you know in the picture (for example the ends of a wall with a written length), then press the button and click the two points on the plan. The first point stays where it is.',
  'site.ul.real': 'Real distance (m)', 'site.ul.scale': 'Click two points on the plan', 'site.ul.needReal': 'Type the real distance first (a number above zero).',
  'site.ul.noEditor': 'The plan editor is not ready.', 'site.ul.pickPrompt': (p) => `Click the first and then the second point on the picture (real distance ${p.real} m). Esc to cancel.`,
  'site.ul.pickCancelled': 'Scale setting cancelled.', 'site.ul.samePoint': 'The two points are the same: pick two points apart.', 'site.ul.scaled': (p) => `Scale set: ${p.s} px/m.`,
  'site.ul.fitH': 'Fit to the land', 'site.ul.fitNote': 'The tool looks for the outer frame of the plan in the picture (the first and last row and column crossed by long lines of ink = the outer walls) and stretches it onto the plot if its size was entered, else onto the outline of the rooms drawn on this floor. Separate horizontal and vertical scales, as in an earlier version of this tool. Check the result by eye.',
  'site.ul.fit': 'Fit the image to the land', 'site.ul.remove': 'Remove the image',
  'site.ul.fitNoTarget': 'No plot and no rooms to fit the image to: enter the plot size or draw the rooms first.',
  'site.ul.fitNoFrame': 'No plan frame found in the picture (no long lines of ink). Set the scale from two points instead.',
  'site.ul.fitted': (p) => `Image fitted to the ${p.basis} (${p.w} × ${p.d} m): frame ${p.fw}×${p.fh} px, scale ${p.s} horizontal and ${p.sy} vertical px/m. Compare the walls with the picture under them.`,
  'site.ul.basis.plot': 'plot outline', 'site.ul.basis.rooms': 'outline of the drawn rooms',
  'site.ul.badImage': 'The image could not be read. Try a JPG or PNG.', 'site.ul.removed': 'Image removed (you can undo).',
  'site.ul.loaded': (p) => `Loaded «${p.name}»: ${p.ow}×${p.oh} → ${p.w}×${p.h} px, ${p.kb} KB saved inside the project file.`,

  'file.h.paste': 'Paste a plan (JSON)', 'file.paste.note': 'Paste the assistant\'s reply, the content of a file of the old tools (A or B), or a v3 project file. The text is checked first; then you are asked before the current project is replaced (undo is possible).',
  'file.paste.label': 'Plan text', 'file.paste.import': 'Check and open', 'file.paste.clear': 'Clear', 'file.paste.empty': 'The box is empty: paste the plan text first.', 'file.paste.name': 'pasted text',
  'file.ask.replace': (p) => `The current project${p.name ? ' «' + p.name + '»' : ''} will be replaced by the new plan. You can undo afterwards. Continue?`,
  'file.ask.replaceEmpty': 'The current project (no rooms yet) will be replaced by the new plan. You can undo afterwards. Continue?', 'file.ask.ok': 'Yes, open it',
  'file.rep.opened': 'The plan was opened. Import report:', 'file.rep.failed': 'Not opened.', 'file.rep.reasons': (p) => `Reasons (${p.n}):`, 'file.rep.more': (p) => `and ${p.n} more.`,
  'file.err.not-json': 'The text is not valid JSON (make sure you copied the whole reply from { to }).', 'file.err.no-floors': 'It has no "floors" with at least one floor.',
  'file.err.invalid-v4': 'A v3 project file, but it does not follow the rules of schema 4.', 'file.err.invalid': 'The import result does not follow the rules of schema 4.',
  'file.err.no-schema-version': 'A project file without a schema number (schemaVersion).', 'file.err.no-migration': (p) => `No upgrade exists for this old schema (${p.code}).`,
  'file.rep.format': 'Format detected:', 'file.fmt.v4': 'v3 project file (schema 4)', 'file.fmt.A': 'tool A (home planner v2, heat and energy)', 'file.fmt.B': 'tool B (house plan tool v2.8, design and engineering) or an assistant reply in its format', 'file.fmt.common': 'common format without A or B markers (read with B\'s rules)',
  'file.rep.counts': (p) => `Floors ${p.floors} · rooms ${p.rooms}${p.outdoor ? ` · outdoor spaces ${p.outdoor}` : ''} · openings ${p.openings}`,
  'file.rep.sheets': (p) => `Sheets read: ${p.list}.`, 'file.list.sep': ', ', 'file.rep.sheets.none': 'The reading did not say which sheets it used.',
  'file.sheet.plan': 'plan', 'file.sheet.elevation': 'elevations', 'file.sheet.section': 'sections', 'file.sheet.roof': 'roof plan',
  'file.change.snapped-0.1-n': (p) => `Dimensions of ${p.n} rooms rounded to 0.1 m.`, 'file.rep.markers': 'Markers that decided the format:',
  'file.rep.skipped': (p) => `Left out (${p.n})`, 'file.rep.changes': (p) => `Changed (${p.n})`, 'file.rep.notes': (p) => `Notes (${p.n})`, 'file.rep.none': 'None.', 'file.rep.fileNote': 'Note in the file:',
  'file.rep.skipItem': (p) => `${p.what}${p.type ? ' (' + p.type + (p.w !== '' ? ' ' + p.w + ' m' : '') + ')' : ''}${p.room ? ' in «' + p.room + '»' : ''}${p.floor ? ', ' + p.floor : ''}: ${p.reason}`,
  'file.what.room': 'room', 'file.what.opening': 'opening', 'file.optype.window': 'window', 'file.optype.door': 'door', 'file.optype.opening': 'doorless opening',
  'file.reason.smaller-than-grid': 'smaller than one grid cell', 'file.reason.degenerate-polygon': 'invalid shape (fewer than 3 corners or almost no area)', 'file.reason.room-missing': 'the named room does not exist',
  'file.reason.edge-missing': 'the wall number does not exist in the room', 'file.reason.no-wall': 'there is no wall at that place', 'file.reason.too-wide': (p) => 'wider than the wall' + (p.wallLen ? ` (wall length ${p.wallLen} m)` : ''), 'file.reason.too-tall': 'taller than the wall height',
  'file.change.window-sill-0-kept': (p) => `Window with sill 0${p.room ? ' in «' + p.room + '»' : ''}: the sill stays 0 (the old tools made it 0.9 m).`,
  'file.change.snapped-0.1': (p) => `«${p.room}»: dimensions rounded to 0.1 m.`, 'file.change.part-without-parent': (p) => `«${p.room}»: a part without a main room became a room of its own.`,
  'file.change.opening-shortened': (p) => `«${p.room}»: ${p.type} ${p.lower ? 'made lower' : 'made narrower'} from ${p.from} m to ${p.to} m to fit its wall${p.wallLen ? ' (wall length ' + p.wallLen + ' m)' : ''}.`,
  'file.rep.walls': (p) => `Wall thickness: outside ${p.ext} cm, inside ${p.int} cm. Each room's area is measured inside, between the wall faces.`,
  'file.rep.noWalls': 'This reading gives no wall thickness: each room\'s area is its drawn rectangle up to the wall lines, a little more than the inside area.',
  'file.rep.estimated': (p) => `The sizes are estimated: the plan has no written dimensions, so the reading assumed the house is ${p.W} × ${p.D} m${p.basis ? ' (' + p.basis + ')' : ''}. Enter one real length below.`,
  'file.rep.sizes': 'Sizes written on the plan against the tool', 'file.rep.sizes.room': 'Room', 'file.rep.sizes.written': 'Written on the plan', 'file.rep.sizes.tool': 'In the tool (inside)', 'file.rep.sizes.diff': 'Difference',
  'file.rep.sizes.val': (p) => `${p.w} × ${p.h} = ${p.a} m²`, 'file.rep.sizes.area': (p) => `${p.a} m²`,
  'file.rep.readerNote': 'Note from the reading:',
  'file.note.partyW1': (p) => 'Neighbour sides from the plot setbacks (B rule w1): ' + (p.sides === 'none' ? 'none' : p.sides), 'file.note.curvedPoly': (p) => `Round stair given as a polygon, kept as is: ${p.room}`,
  'file.note.common': 'No A or B markers: read with B\'s rules (0.1 m precision).', 'file.note.both': 'The file has markers of both A and B: read as B, and A\'s fields (neighbours, street side…) copied.',
  'file.note.newer': 'Saved by a newer version of the tool: fields it added may be ignored.', 'file.note.calcVersion': (p) => `Saved with calculation version ${p.saved}; this tool uses ${p.current}, so some results may differ (see CHANGELOG).`,
  'file.h.photo': 'Read a plan from a photo (through an AI assistant)', 'file.photo.s1': 'Copy the text below.', 'file.photo.s2': 'Open an AI assistant that reads images, such as Claude, attach the picture of your plan, and paste the text.', 'file.photo.s3': 'Copy Claude\'s whole reply and paste it into the «Paste a plan» box above.', 'file.photo.s4': 'Check the rooms yourself in «Plan»: the AI reads the picture, but the dimensions are your responsibility.',
  'file.photo.note': 'This tool does not connect to the internet: copying and pasting is done by you.', 'file.photo.label': 'Request text for the assistant', 'file.photo.copy': 'Copy the text',
  'file.photo.copied': 'Copied ✓ Paste it into the assistant with the plan picture.', 'file.photo.manual': 'Automatic copy is not available here: the text is selected in the box, copy it with Ctrl+C.',
  'file.prompt': PROMPT_EN,
  'file.h.file': 'Project file', 'file.file.note': 'The project is saved as a file on your device (.home-plan.json) and opened from it. Autosave in the browser is not the only copy: save to a file.', 'file.file.save': 'Save to file', 'file.file.open': 'Open file…',
  'file.h.export': 'Export and print', 'file.export.note': 'Each file is built from the same calculations you see in the results, in the current interface language. Estimate and to-verify values carry their status in the file.',
  'file.export.report': 'Print the report (or save as PDF)', 'file.export.xlsx': 'Schedules as an Excel file', 'file.export.dxf': 'Plan as DXF (layers)',
  'file.export.dxfLabels': 'DXF text:', 'file.export.dxfLatin': 'Latin letters (English): reads in any CAD program', 'file.export.dxfTyped': 'Names as typed (Arabic needs an Arabic font in the CAD program)',
  'file.export.dxfNote': 'CAD programs draw Arabic letters unjoined unless given a font that supports them. With "as typed", room names alone are on layer Fn-TEXT-NAMES in text style ROOMNAMES, so changing that one style\'s font is enough.',
  'file.export.csvFmt': 'CSV format:', 'file.export.csvStd': 'Standard (comma ,) for any program', 'file.export.csvExcel': (p) => `For Excel on this computer ("${p.sep}" separator, from the browser's region)`,
  'file.export.csvExcelNote': 'To open the schedules in Excel, the Excel file above is recommended. If a CSV opens in a single column, choose the other format.',
  'file.export.csvNote': 'Or each schedule on its own as CSV:', 'file.export.csv.boq': 'Bill of quantities', 'file.export.csv.loads': 'Load schedule', 'file.export.csv.panels': 'Panel schedule', 'file.export.csv.openings': 'Door and window schedule',
  'file.export.done': ({ name }) => `${name} is ready.`, 'file.export.printing': 'The print window is open. To keep a PDF, choose "Save as PDF" there.', 'file.export.empty': 'There are no rooms yet, so there is nothing to export.', 'file.export.failed': ({ msg }) => `Export failed: ${msg}`,
  'file.h.json': 'Current project as JSON', 'file.json.note': 'Read only. Background images are shortened in this view and complete in the file.', 'file.json.show': 'Show JSON', 'file.json.download': 'Download JSON',
};
