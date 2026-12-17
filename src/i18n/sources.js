// Source text of a value row ({key, value, unit, status, source}) in the reader's language. The English source is the
// row itself (registry rows, data rows built by dataRow() in src/core/data and src/core/results); Arabic is written here:
// an exact-text map for fixed strings and an ordered list of rules for composed strings (prefix + a city's citation,
// station names, numbers). Standard titles, table numbers, symbols, units, code names and file paths stay Latin; every
// ordinary word is Arabic, and the old tools are «أداة سابقة» (never "tool A / B"), this version «هذه النسخة».
// Tested on every reachable source: tests/unit/sources-ar.test.js.
//
//   sourceText(source, lang) → string   ('en': unchanged; 'ar': Arabic, or the English unchanged if no rule matches)
import { CONSTRUCTIONS } from '../core/data/materials.js';
import { REGISTRY } from '../core/assumptions/registry.js';
import { asmName } from './asm-name.js';

const HB = 'ASHRAE Handbook—Fundamentals';
const OLD = 'أداة سابقة'; // tool A or tool B
const OLD2 = 'أداة سابقة أخرى'; // the other one, where both are named apart
const BOTH = 'الأداتان السابقتان';
const BOTH_IN = 'في الأداتين السابقتين';
const NOW = 'هذه النسخة'; // v3
const FROM_OLD = 'منقول من أداة سابقة'; // "copied from A/B"
const NO_SRC = 'بلا مصدر فيها'; // "no source in A"
const PLOT_TAB = 'تبويب الأرض والإعدادات';
const B28 = `قيمة افتراضية من ${OLD} (الإصدار 2.8)، «قيمة تصميم شائعة» (لا قانون ملزم للبيوت)؛ تقدير`;
const BLONDEL = 'قاعدة Blondel للدرج 2R + G ≈ 0.60–0.64 m (François Blondel، Cours d\'architecture، 1675–1683): 2 × 0.17 + 0.28 = 0.62 m.';
const IET_A2 = 'IET On-Site Guide، الملحق A، الجدول A2 (المنازل)';
const EN12464 = 'EN 12464-1، جدول «مناطق الحركة داخل المباني»';
const V_AR = 'الجهد الاسمي أحادي الطور من جدول لطرف ثالث يتبع قائمة IEC World Plugs (worldstandards.eu، تموز 2025)؛ ليس مواصفة رسمية؛ تحقّق من شركة الكهرباء';
const V_EN = 'nominal single-phase voltage from a third-party table of the IEC World Plugs list (worldstandards.eu, July 2025); not an official standard; check with your utility';

const EXACT = {
  // ---------- sun, sky, glazing ----------
  'NOAA GML "General Solar Position Calculations" (Spencer 1971 Fourier series for declination and equation of time); same code in A and B':
    'NOAA GML «حسابات موقع الشمس العامة» (متسلسلة فورييه لـ Spencer 1971 للميل ومعادلة الزمن)؛ والشيفرة نفسها في الأداتين السابقتين',
  'ASHRAE Handbook—Fundamentals 1985/1989, Ch. 27 Fenestration, Table 1 (A, B, C on the 21st of each month; Threlkeld & Jordan clear sky); copied from A':
    `${HB} 1985/1989، الفصل 27 (النوافذ)، الجدول 1 (المعاملات A وB وC في يوم 21 من كل شهر؛ السماء الصافية لـ Threlkeld & Jordan)؛ ${FROM_OLD}`,
  'A default. ASHRAE clearness number; 1.0 = standard clear sky. Dust/haze in Iraq and the Gulf lowers it; no local measurement used':
    `قيمة افتراضية من ${OLD}. رقم الصفاء في ASHRAE؛ 1.0 = سماء صافية قياسية. الغبار والعجاج في العراق والخليج يخفّضانه؛ لم يُستعمل قياس محلي`,
  'A default; typical value for dry soil / concrete paving (common textbook value, not a local measurement)':
    `قيمة افتراضية من ${OLD}؛ قيمة نموذجية للتربة الجافة / الرصف الخرساني (قيمة شائعة في الكتب، لا قياس محلي)`,
  'View factor of a vertical surface to an infinite flat ground = (1−cos 90°)/2 = 0.5 (isotropic model; e.g. Duffie & Beckman, Solar Engineering of Thermal Processes, eq. 2.15.1)':
    'معامل الرؤية لسطح رأسي نحو أرض مستوية لا نهائية = (1−cos 90°)/2 = 0.5 (نموذج متجانس الاتجاهات؛ مثلًا Duffie & Beckman، Solar Engineering of Thermal Processes، المعادلة 2.15.1)',
  'ASHRAE Handbook—Fundamentals 2009, Ch. 14 (sky diffuse on a vertical surface relative to horizontal; Machler & Iqbal 1985); copied from A':
    `${HB} 2009، الفصل 14 (إشعاع السماء المنتشر على سطح رأسي نسبةً إلى الأفقي؛ Machler & Iqbal 1985)؛ ${FROM_OLD}`,
  'A and B: sun position sampled every 5 minutes': `${BOTH}: يُحسب موقع الشمس كل 5 دقائق`,
  'A and B (and the ASHRAE A/B/C table): the 21st of each month represents it': `${BOTH} (وجدول A/B/C من ASHRAE): يوم 21 يمثّل الشهر كله`,
  'A table, no source given in A. Shape is close to clear single glazing angular data, but not taken from a cited table':
    `جدول من ${OLD}، ${NO_SRC}. شكله قريب من بيانات الزاوية للزجاج المفرد الشفاف، لكنه غير مأخوذ من جدول مذكور`,
  "A constant (DIFF_FACTOR), no source in A. v3 test computes the hemispherical average of glass.angular, 2∫f(θ)sinθcosθdθ = 0.855 (tests/unit/sun.test.js), so 0.86 agrees with A's own table to 0.005":
    `ثابت في ${OLD} (DIFF_FACTOR)، ${NO_SRC}. اختبار في ${NOW} يحسب المتوسط على نصف الكرة لـ glass.angular، 2∫f(θ)sinθcosθdθ = 0.855 (tests/unit/sun.test.js)، فتوافق 0.86 جدول تلك الأداة نفسه بفارق 0.005`,
  'A default: glass area = 80 % of the opening (frame takes 20 %)': `قيمة افتراضية من ${OLD}: مساحة الزجاج = 80 ٪ من الفتحة (الإطار يأخذ 20 ٪)`,
  'A: the glass sits in the middle of the wall, so the reveal that shades it is t/2': `${OLD}: الزجاج في منتصف سماكة الجدار، فعمق جانب الفتحة الذي يظلّله t/2`,
  'A: film SHGC values are given for single clear 6 mm glass (SHGC 0.82); a film scales a glass by film SHGC ÷ 0.82':
    `${OLD}: قيم SHGC للأفلام معطاة لزجاج مفرد شفاف 6 mm (SHGC 0.82)؛ والفيلم يضرب أي زجاج في SHGC الفيلم ÷ 0.82`,
  'A: on double glazing a film keeps only 85 % of its effect (ratio = 1 − 0.85 (1 − film/0.82)); no source in A':
    `${OLD}: على الزجاج المزدوج يحتفظ الفيلم بـ 85 ٪ فقط من أثره (النسبة = 1 − 0.85 (1 − الفيلم/0.82))؛ ${NO_SRC}`,
  'A: outside shutters / louvres closed in sun hours let 20 % of the solar gain through; no source in A':
    `${OLD}: الشيش/الأباجورات الخارجية المغلقة في ساعات الشمس تُدخل 20 ٪ من الكسب الشمسي؛ ${NO_SRC}`,
  'old tool A glazing table ("typical published values", no source named)': `جدول الزجاج في ${OLD} («قيم منشورة نموذجية»، بلا مصدر مذكور)`,
  'no curtain': 'بلا ستارة',
  'A glass guide: one fixed sun intensity on the glass (600 W/m², a strong sun on a facade) used only to compare glass types side by side; not a design value':
    `دليل الزجاج في ${OLD}: شدة شمس ثابتة واحدة على الزجاج (600 W/m²، شمس قوية على واجهة) تُستعمل فقط لمقارنة أنواع الزجاج جنبًا إلى جنب؛ ليست قيمة تصميمية`,
  'A sun tab rule of thumb: above 0.3 kWh/m² of floor on a summer design day the solar gain is "medium"; A names no source (docs/v3-plan.md §1.3: "neither has a source; v3 keeps one, marked as a rule of thumb")':
    `قاعدة تقريبية في تبويب الشمس في ${OLD}: فوق 0.3 kWh/m² من الأرضية في يوم التصميم الصيفي يكون الكسب الشمسي «متوسطًا»؛ لا تذكر الأداة مصدرًا (docs/v3-plan.md §1.3: «لا مصدر لأيٍّ منهما؛ ${NOW} تُبقي واحدًا وتصفه بأنه قاعدة تقريبية»)`,
  'A sun tab rule of thumb: above 0.5 kWh/m² of floor on a summer design day the room needs shading or a lower-gain glass; A names no source':
    `قاعدة تقريبية في تبويب الشمس في ${OLD}: فوق 0.5 kWh/m² من الأرضية في يوم التصميم الصيفي تحتاج الغرفة إلى تظليل أو زجاج أقل كسبًا؛ لا تذكر الأداة مصدرًا`,

  // ---------- light well ----------
  'B (shaftBlocker): the walls of a light well rise to the top of the building': `${OLD} (shaftBlocker): جدران المنور ترتفع إلى أعلى المبنى`,
  'A: no ground-reflected light reaches a window that faces a light well': `${OLD}: لا يصل ضوء منعكس من الأرض إلى شباك يطل على منور`,

  // ---------- cooling ----------
  'A: May–September evaluated; peak taken over these months': `${OLD}: تُحسب الأشهر أيار–أيلول؛ وتؤخذ الذروة على هذه الأشهر`,
  'A (MOFF), no source given in A': `${OLD} (MOFF)، ${NO_SRC}`,
  'ASHRAE Handbook—Fundamentals 2009, Ch. 14, Table 6 "Fraction of daily temperature range" (peak at 15:00); copied from A':
    `${HB} 2009، الفصل 14، الجدول 6 «نسبة المدى اليومي لدرجة الحرارة» (الذروة في 15:00)؛ ${FROM_OLD}`,
  'A default indoor design temperature': `درجة الحرارة الداخلية التصميمية الافتراضية في ${OLD}`,
  'A: indoor design relative humidity 50 %': `${OLD}: الرطوبة النسبية الداخلية التصميمية 50 ٪`,
  'ASHRAE Handbook—Fundamentals 2009, Ch. 18, sol-air temperature: h_o = 17 W/m²K (≈ 3.4 m/s wind); A uses /17':
    `${HB} 2009، الفصل 18، درجة حرارة الهواء الشمسي: h_o = 17 W/m²K (≈ رياح 3.4 m/s)؛ و${OLD} تقسم على 17`,
  'ASHRAE Handbook—Fundamentals 2009, Ch. 18: εΔR/h_o = 3.9 K for horizontal surfaces, 0 for vertical; A uses −3.9 on roofs':
    `${HB} 2009، الفصل 18: εΔR/h_o = 3.9 K للسطوح الأفقية، و0 للرأسية؛ و${OLD} تستعمل −3.9 على السقوف`,
  'A default solar absorptance of the outside wall (medium colour)': `امتصاصية الشمس الافتراضية للجدار الخارجي في ${OLD} (لون متوسط)`,
  'A default solar absorptance of the roof surface': `امتصاصية الشمس الافتراضية لسطح السقف في ${OLD}`,
  'A: U of an outside door (wood/metal), no source in A': `${OLD}: معامل U لباب خارجي (خشب/معدن)، ${NO_SRC}`,
  'A: absorptance of an outside door': `${OLD}: امتصاصية باب خارجي`,
  'A: U of an inside door to an unconditioned space': `${OLD}: معامل U لباب داخلي يفتح على فراغ غير مكيّف`,
  'A: U of a floor/ceiling slab to an unconditioned or outside space below/above': `${OLD}: معامل U لبلاطة أرضية/سقف تجاور من الأسفل/الأعلى فراغًا غير مكيّف أو الخارج`,
  'A: a party wall (neighbour) gets 30 % of the outdoor–indoor difference': `${OLD}: الجدار المشترك (مع الجار) يأخذ 30 ٪ من فرق الحرارة بين الخارج والداخل`,
  'A: an unconditioned room gets 50 % of the outdoor–indoor difference': `${OLD}: الغرفة غير المكيّفة تأخذ 50 ٪ من فرق الحرارة بين الخارج والداخل`,
  'A: the stair well gets 60 % of the outdoor–indoor difference': `${OLD}: بيت الدرج يأخذ 60 ٪ من فرق الحرارة بين الخارج والداخل`,
  "A: a party wall (shared with the neighbour's house, no window) gets 30 % of the outdoor–indoor difference; no source in A. Estimate: about 0 when the neighbour's room behind it is cooled, about the uncooled-room factor when it is not, up to 1 when the neighbour's plot is empty. Change it per project when the neighbour is known":
    `${OLD}: الجدار المشترك (مع بيت الجار، بلا شبابيك) يأخذ 30 ٪ من فرق الحرارة بين الخارج والداخل؛ ${NO_SRC}. تقدير: نحو 0 حين تكون غرفة الجار خلفه مكيّفة، ونحو معامل الغرفة غير المكيّفة حين لا تكون، وحتى 1 حين تكون أرض الجار فارغة. غيّره لكل مشروع حين يُعرف الجار`,
  'A: an uncooled room next to a cooled one (kinds bath, corridor, lobby, service, garage by use.defaults, or a room you set to not cooled) is taken at T_in + 0.5 (T_o − T_in); no source in A. Cross-checks, not the source of 0.5: ASHRAE Handbook—Fundamentals 2017, Ch. 18, §6.5 "Heat gain through interior surfaces" (eq. 32): when nothing is known except that the adjacent space is of conventional construction, has no heat sources and no significant solar gain, t_b − t_i = (t_o − t_i) − 2.8 K (5 °F), i.e. k ≈ 0.89 at a 25 K difference (higher than 0.5). EN ISO 13789:2017 adjustment factor b = H_ue/(H_iu + H_ue) (formula as quoted by Nepomuceno et al., Buildings 12(2):146, 2022, eq. 11; the standard itself not re-read here), worked for the uncooled rooms of the 10×20 m Basra simple-mode plan with air temperatures only (no sun), gives about 0.0–0.4 for ground-floor baths and corridors with no outside wall and 0.5–1.0 for first-floor rooms under the roof. 0.5 lies between: it can be high for an inner room and low for a room under the roof':
    `${OLD}: الغرفة غير المكيّفة المجاورة لغرفة مكيّفة (الأنواع: حمام، ممر، مدخل، خدمة، كراج بحسب use.defaults، أو غرفة جعلتها غير مكيّفة) تؤخذ بـ T_in + 0.5 (T_o − T_in)؛ ${NO_SRC}. للمقارنة، لا مصدرًا للقيمة 0.5: ${HB} 2017، الفصل 18، §6.5 «كسب الحرارة عبر السطوح الداخلية» (المعادلة 32): حين لا يُعرف إلا أن الفراغ المجاور من إنشاء تقليدي، بلا مصادر حرارة ولا كسب شمسي يُذكر، t_b − t_i = (t_o − t_i) − 2.8 K (5 °F)، أي k ≈ 0.89 عند فرق 25 K (أعلى من 0.5). معامل التصحيح في EN ISO 13789:2017، b = H_ue/(H_iu + H_ue) (الصيغة كما نقلها Nepomuceno et al. في مجلة Buildings 12(2):146، 2022، المعادلة 11؛ المواصفة نفسها لم تُراجع هنا)، محسوبًا للغرف غير المكيّفة في مخطط البصرة 10×20 m من الوضع المبسّط بحرارة الهواء وحدها (بلا شمس)، يعطي نحو 0.0–0.4 لحمامات الطابق الأرضي وممراته التي ليس لها جدار خارجي، و0.5–1.0 لغرف الطابق الأول تحت السقف. القيمة 0.5 بينهما: قد تكون عالية لغرفة داخلية ومنخفضة لغرفة تحت السقف`,
  'A: the stair well gets 60 % of the outdoor–indoor difference (above the uncooled-room factor: the stair well rises to the roof and warm air collects in it); no source in A':
    `${OLD}: بيت الدرج يأخذ 60 ٪ من فرق الحرارة بين الخارج والداخل (أعلى من معامل الغرفة غير المكيّفة: بيت الدرج يرتفع إلى السطح ويتجمّع فيه الهواء الحار)؛ ${NO_SRC}`,
  "A (OPEN_SHARE): a room joined by a doorless opening takes 50 % of the open neighbour's load": `${OLD} (OPEN_SHARE): الغرفة المتصلة بفتحة بلا باب تأخذ 50 ٪ من حمل الغرفة المفتوحة عليها`,
  'A default air changes per hour for rooms with an outside door or window': `عدد تبديلات الهواء في الساعة الافتراضي في ${OLD} للغرف ذات باب أو شباك خارجي`,
  'A: air changes per hour for rooms without outside openings': `${OLD}: تبديلات الهواء في الساعة للغرف بلا فتحات خارجية`,
  'ASHRAE Handbook—Fundamentals 2009, Ch. 18, Table 20 solar radiant time series (medium-weight construction); copied from A':
    `${HB} 2009، الفصل 18، الجدول 20، السلسلة الزمنية الإشعاعية الشمسية (إنشاء متوسط الوزن)؛ ${FROM_OLD}`,
  'ρ·cp of air ≈ 1.2 kg/m³ × 1005 J/kgK (standard air)': 'ρ·cp للهواء ≈ 1.2 kg/m³ × 1005 J/kgK (هواء قياسي)',
  'latent heat of vaporisation of water at about 20 °C, 2.454 MJ/kg (steam tables)': 'الحرارة الكامنة لتبخّر الماء عند نحو 20 °C، 2.454 MJ/kg (جداول البخار)',
  'A/B slab thickness (A slabT 10 cm, B max(0.08, slabT)); used only to reproduce A and B. v3 takes the slab from the chosen roof construction':
    `سماكة البلاطة ${BOTH_IN} (الأولى slabT = 10 cm، والثانية max(0.08, slabT))؛ تُستعمل فقط لإعادة نتائجهما. ${NOW} تأخذ البلاطة من تركيب السقف المختار`,
  'Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601 (Magnus form over water); copied from A':
    `Alduchov & Eskridge (1996)، J. Appl. Meteor. 35:601 (صيغة Magnus فوق الماء)؛ ${FROM_OLD}`,
  'ASHRAE Handbook—Fundamentals 2009, Ch. 1, eq. 35 (SI); copied from A': `${HB} 2009، الفصل 1، المعادلة 35 (SI)؛ ${FROM_OLD}`,
  'sea-level pressure; altitude of the city ignored (A and B)': `الضغط عند مستوى سطح البحر؛ يُهمل ارتفاع المدينة (كما ${BOTH_IN})`,
  'A USE_DEF. People sensible/latent per person are ASHRAE Handbook—Fundamentals Ch. 18 Table 1 activity values (verify the activity rows); occupancy, lighting, equipment and hours are estimates':
    `${OLD} (USE_DEF). الحرارة المحسوسة والكامنة للشخص من قيم النشاط في ${HB}، الفصل 18، الجدول 1 (تُراجَع صفوف النشاط)؛ أما عدد الأشخاص والإنارة والأجهزة والساعات فتقديرات`,
  'v3 default: the selected unit must deliver at least 100 % of the load (reviewer decision). A accepted 95 % (−5 %)':
    `القيمة الافتراضية في ${NOW}: يجب أن تعطي الوحدة المختارة 100 ٪ من الحمل على الأقل (قرار المراجع). ${OLD} قبلت 95 ٪ (−5 ٪)`,
  'v3: no hidden safety factor. An engineer may add a deliberate margin (e.g. 0.10 = +10 %) to the room load before the AC is chosen; it is shown in the trace':
    `${NOW}: لا معامل أمان مخفيًّا. يمكن للمهندس أن يضيف هامشًا مقصودًا (مثلًا 0.10 = +10 ٪) إلى حمل الغرفة قبل اختيار المكيّف؛ ويظهر في الشرح`,
  'v3: plausible spread of each estimate input, used only to show the peak load as a range. Roof/wall absorptance: clean light to dusty/medium surfaces; ach: tight to leaky; roof soil c: dry to moist soil; hollow block R: the conflict between S4 (0.18) and S1 (0.72), see docs/to-verify.md. The spreads themselves are estimates':
    `${NOW}: المدى المعقول لكل مُدخل تقديري، يُستعمل فقط لعرض حمل الذروة كمدى. امتصاصية السقف/الجدار: من سطوح فاتحة نظيفة إلى مغبرّة/متوسطة؛ تبديلات الهواء: من بيت محكم إلى كثير التسرّب؛ c لتراب السطح: من تربة جافة إلى رطبة؛ R للبلوك المجوّف: التعارض بين S4 (0.18) وS1 (0.72)، انظر docs/to-verify.md. المديات نفسها تقديرات`,
  'v3 (reviewer rule: an estimate city gets a wider cooling range). For a city whose station fails the station rule, the cooling range also varies the design dry bulb, daily range and wet bulb from the lowest to the highest of: the city value ± these half-widths, and the values of measured places in the table within radiusKm. The half-widths are about half the largest differences between measured stations less than 150 km apart in this dataset (dry bulb 4.5 K, daily range 8.4 K, wet bulb 2.6 K; docs/sources/cities.md)':
    `${NOW} (قاعدة المراجع: المدينة التقديرية تأخذ مدى تبريد أوسع). للمدينة التي لا تحقق محطتها قاعدة المحطة، يغيّر مدى التبريد أيضًا درجة الحرارة الجافة التصميمية والمدى اليومي ودرجة الحرارة الرطبة من أدنى إلى أعلى ما يلي: قيمة المدينة ± أنصاف العروض هذه، وقيم الأماكن المقيسة في الجدول ضمن radiusKm. أنصاف العروض نحو نصف أكبر الفروق بين محطات مقيسة يفصل بينها أقل من 150 km في هذه البيانات (الجافة 4.5 K، المدى اليومي 8.4 K، الرطبة 2.6 K؛ docs/sources/cities.md)`,

  // ---------- AC selection and energy ----------
  'A: common split-unit nominal sizes': `${OLD}: المقاسات الاسمية الشائعة لمكيّفات السبلت`,
  'A: capacity falls 1 %/K above 35 °C (standard) or 46 °C (T3/inverter); not from a manufacturer table':
    `${OLD}: تنخفض السعة 1 ٪/K فوق 35 °C (العادي) أو 46 °C (T3/إنفرتر)؛ ليست من جدول مصنّع`,
  'A: sensible heat ratio of the unit (0.9 when outdoor air is drier than indoor, else 0.8)': `${OLD}: نسبة الحرارة المحسوسة للوحدة (0.9 حين يكون هواء الخارج أجفّ من الداخل، وإلا 0.8)`,
  'A default EER at rating conditions': `قيمة EER الافتراضية في ${OLD} عند ظروف التصنيف`,
  'A: EER falls 2 %/K above 35 °C': `${OLD}: تنخفض EER بمقدار 2 ٪/K فوق 35 °C`,
  'A: inverter units use 1/1.25 of the energy at part load': `${OLD}: وحدات الإنفرتر تستهلك 1/1.25 من الطاقة عند الحمل الجزئي`,
  'A: share of the design-day hourly load that occurs on an average day': `${OLD}: نسبة الحمل الساعي ليوم التصميم التي تحدث في يوم متوسط`,
  'A: days per cooling month': `${OLD}: عدد الأيام في كل شهر تبريد`,
  'A: smallest load considered': `${OLD}: أصغر حمل يُحسب`,
  'A: power factor for the current': `${OLD}: معامل القدرة لحساب التيار`,
  'A default EER at rating conditions; take it from the datasheet of the chosen unit (cooling capacity ÷ electric input at rating)':
    `قيمة EER الافتراضية في ${OLD} عند ظروف التصنيف؛ خذها من النشرة الفنية للوحدة المختارة (سعة التبريد ÷ القدرة الكهربائية الداخلة عند التصنيف)`,
  'A: power factor for the current; from the datasheet (rated current = input power ÷ (V · PF))':
    `${OLD}: معامل القدرة لحساب التيار؛ من النشرة الفنية (التيار الاسمي = القدرة الداخلة ÷ (V · PF))`,
  'A (solarCalc and seasonKwh): the efficiency correction for outdoor temperature is kept between 0.5 and 1.2 × the rated EER; no source in A':
    `${OLD} (solarCalc وseasonKwh): تصحيح الكفاءة بحسب حرارة الخارج يبقى بين 0.5 و1.2 × EER الاسمي؛ ${NO_SRC}`,

  // ---------- PV ----------
  'A default panel rating': `قدرة اللوح الافتراضية في ${OLD}`,
  'A: one 550 W panel ≈ 2.28 × 1.13 m': `${OLD}: لوح واحد 550 W ≈ 2.28 × 1.13 m`,
  'A: roof area per panel area including rows and walkways': `${OLD}: مساحة السطح لكل مساحة لوح، مع المسافات بين الصفوف والممرات`,
  'A default performance ratio (temperature, dust, wiring, inverter losses together)': `نسبة الأداء الافتراضية في ${OLD} (خسائر الحرارة والغبار والأسلاك والعاكس معًا)`,
  'A: clear-sky → real-sky factor Apr–Oct. Used only for cities without PVGIS data': `${OLD}: معامل التحويل من السماء الصافية إلى السماء الفعلية لأشهر نيسان–تشرين الأول. يُستعمل فقط للمدن التي ليس لها بيانات PVGIS`,
  'A: clear-sky → real-sky factor Nov–Mar. Used only for cities without PVGIS data': `${OLD}: معامل التحويل من السماء الصافية إلى السماء الفعلية لأشهر تشرين الثاني–آذار. يُستعمل فقط للمدن التي ليس لها بيانات PVGIS`,
  'A default: the panels run the air conditioners in daytime hours only (other choices: none, day + bedrooms at night, all hours)':
    `قيمة افتراضية من ${OLD}: الألواح تشغّل المكيّفات في ساعات النهار فقط (الخيارات الأخرى: لا شيء، النهار + غرف النوم ليلًا، كل الساعات)`,
  'A (solarCalc): hours 7:00–17:00 count as daytime (used directly from the panels); other hours go through the battery':
    `${OLD} (solarCalc): الساعات 7:00–17:00 نهار (تُستعمل طاقتها من الألواح مباشرة)؛ وبقية الساعات تمر عبر البطارية`,
  'A: energy used at night passes the battery (÷ 0.95)': `${OLD}: الطاقة المستعملة ليلًا تمر عبر البطارية (÷ 0.95)`,
  'A default: the battery covers the night use of 1 day': `قيمة افتراضية من ${OLD}: البطارية تغطي استهلاك ليلة واحدة`,
  'A: battery nominal capacity ÷ (DoD × 0.92)': `${OLD}: السعة الاسمية للبطارية ÷ (DoD × 0.92)`,
  "A battery list (BATTS). Nominal kWh = V × Ah (51.2 V × 100/200 Ah, 12 V × 200 Ah). Usable depth of discharge 90 % (LiFePO4) and 50 % (lead/gel) are common manufacturer recommendations, not taken from a cited datasheet: use your battery's datasheet":
    `قائمة البطاريات في ${OLD} (BATTS). السعة الاسمية kWh = V × Ah (51.2 V × 100/200 Ah، 12 V × 200 Ah). عمق التفريغ المستعمل 90 ٪ (LiFePO4) و50 ٪ (رصاص/جل) توصيات شائعة من المصنّعين، لا من نشرة فنية مذكورة: استعمل نشرة بطاريتك`,
  'A (sizePV): 12 V batteries are bought in sets of 4 for a 48 V bank': `${OLD} (sizePV): بطاريات 12 V تُشترى أربعًا أربعًا لبنك 48 V`,
  'A: inverter continuous rating ≥ 1.25 × peak load; surge ≤ 2 × rating': `${OLD}: القدرة المستمرة للعاكس ≥ 1.25 × حمل الذروة؛ والقدرة اللحظية ≤ 2 × القدرة المستمرة`,
  'A: common inverter sizes': `${OLD}: مقاسات العواكس الشائعة`,
  "A (solarCalc): the largest non-inverter AC adds 2 × its running power while it starts (A's own note says the starting current is 3–5 × the running current for seconds); no source in A":
    `${OLD} (solarCalc): أكبر مكيّف غير إنفرتر يضيف 2 × قدرة تشغيله عند الإقلاع (ملاحظة الأداة نفسها تقول إن تيار الإقلاع 3–5 × تيار التشغيل لثوانٍ)؛ ${NO_SRC}`,
  'A (solarCalc): with more than 2 ACs, 80 % of their running power is taken as running at the same moment; no source in A':
    `${OLD} (solarCalc): مع أكثر من مكيّفين يُعدّ 80 ٪ من قدرة تشغيلها عاملًا في اللحظة نفسها؛ ${NO_SRC}`,
  'A (solarCalc): the other appliances add 50 % of their summed watts to the peak; no source in A':
    `${OLD} (solarCalc): الأجهزة الأخرى تضيف 50 ٪ من مجموع قدراتها إلى الذروة؛ ${NO_SRC}`,
  'A default appliance list (LOADS_DEF): typical wattages and hours, not measured; used until you enter your own list':
    `قائمة الأجهزة الافتراضية في ${OLD} (LOADS_DEF): قدرات وساعات نموذجية غير مقيسة؛ تُستعمل حتى تُدخل قائمتك`,
  'PVGIS user manual (EC JRC), "Estimated system losses": default 14 % for losses in cables, power inverters, dirt on the modules. A general default, not measured for Iraq or the Gulf; PVGIS irradiation data itself contains no system loss':
    'دليل مستخدم PVGIS (EC JRC)، «خسائر المنظومة المقدّرة»: افتراضيًا 14 ٪ لخسائر الكابلات والعواكس والأوساخ على الألواح. قيمة افتراضية عامة غير مقيسة للعراق أو الخليج؛ وبيانات الإشعاع في PVGIS نفسها لا تتضمن خسائر المنظومة',
  'v3: extra loss from desert dust beyond the ordinary dirt in the 14 %, with cleaning about every 2 weeks. No source found for Iraq; Gulf field studies vary widely with cleaning. Shown as a range':
    `${NOW}: خسارة إضافية من غبار الصحراء فوق الأوساخ العادية المحسوبة في الـ 14 ٪، مع تنظيف كل أسبوعين تقريبًا. لم يوجد مصدر للعراق؛ ودراسات الخليج الميدانية تتفاوت كثيرًا بحسب التنظيف. تُعرض كمدى`,
  'v3: power temperature coefficient of crystalline modules, typical datasheet value; enter the datasheet value of the chosen panel':
    `${NOW}: معامل حرارة القدرة للألواح البلورية، قيمة نموذجية من النشرات الفنية؛ أدخل قيمة نشرة اللوح المختار`,
  'v3: energy-weighted cell temperature above the 24 h mean air temperature (daytime air above the daily mean, plus heating by sunlight; PVGIS manual: modules with poor ventilation run up to 15 °C hotter at 1000 W/m²). Shown as a range':
    `${NOW}: زيادة حرارة الخلية الموزونة بالطاقة فوق متوسط حرارة الهواء على 24 h (هواء النهار أعلى من المتوسط اليومي، مع التسخين بالشمس؛ دليل PVGIS: الألواح ضعيفة التهوية تسخن حتى 15 °C أكثر عند 1000 W/m²). تُعرض كمدى`,
  'v3: spread of each estimate PV loss, used only to show the panel count as a range (soiling: frequent to rare cleaning; coefficient: good to ordinary modules; cell rise: open rack to close to the roof)':
    `${NOW}: مدى كل خسارة تقديرية في المنظومة الشمسية، يُستعمل فقط لعرض عدد الألواح كمدى (الأوساخ: من تنظيف متكرر إلى نادر؛ المعامل: من ألواح جيدة إلى عادية؛ ارتفاع حرارة الخلية: من حامل مفتوح إلى ملاصق للسطح)`,
  'estimate (clear-sky): ASHRAE A/B/C clear sky × sky factor (A method)': `تقدير (سماء صافية): سماء ASHRAE الصافية بمعاملات A/B/C × معامل السماء (طريقة ${OLD})`,

  // ---------- quantities ----------
  'A and B default waste on bricks/blocks': `الهدر الافتراضي في الطابوق/البلوك ${BOTH_IN}`,
  'A and B default waste on mortar and plaster': `الهدر الافتراضي في المونة واللبخ ${BOTH_IN}`,
  'B default floor tile waste': `هدر كاشي الأرضيات الافتراضي في ${OLD}`,
  'A and B: dry volume of mortar materials = 1.33 × wet volume (common site-estimating rule, no standard cited)':
    `${BOTH}: الحجم الجاف لمواد المونة = 1.33 × الحجم الرطب (قاعدة تقدير موقعية شائعة، بلا مواصفة مذكورة)`,
  'A and B: dry volume of concrete materials = 1.54 × wet volume (common site-estimating rule, no standard cited)':
    `${BOTH}: الحجم الجاف لمواد الخرسانة = 1.54 × الحجم الرطب (قاعدة تقدير موقعية شائعة، بلا مواصفة مذكورة)`,
  'A and B: loose bulk density of cement used to convert m³ to bags; common site-estimating value, no standard cited':
    `${BOTH}: الكثافة الظاهرية للسمنت السائب، لتحويل m³ إلى أكياس؛ قيمة تقدير موقعية شائعة، بلا مواصفة مذكورة`,
  'cement bag size sold in Iraq and the Gulf': 'حجم كيس السمنت المباع في العراق والخليج',
  "A and B: nominal mix 1:2:4 for slabs (plain estimate; the structural mix is the engineer's choice)": `${BOTH}: خلطة اسمية 1:2:4 للبلاطات (تقدير بسيط؛ الخلطة الإنشائية يختارها المهندس)`,
  'B default rebar in slabs per m³ of concrete; the real figure comes from the structural design (not done by this tool)':
    `حديد التسليح الافتراضي في البلاطات لكل m³ خرسانة في ${OLD}؛ الرقم الحقيقي من التصميم الإنشائي (لا تقوم به هذه الأداة)`,
  'B: mortar of a hollow-unit wall = 50 % of a full bed (input hollowF, default 50 %); no source': `${OLD}: مونة جدار البلوك المجوّف = 50 ٪ من فرشة كاملة (المُدخل hollowF، افتراضيًا 50 ٪)؛ بلا مصدر`,
  'A default plaster thickness 12 mm on every wall face (calculation choices; project.calc.plasterMm)': `سماكة اللبخ الافتراضية في ${OLD}: 12 mm على كل وجه جدار (خيارات الحساب؛ project.calc.plasterMm)`,
  'A default plaster mix 1:4 (calculation choices; project.calc.mixP)': `خلطة اللبخ الافتراضية في ${OLD}: 1:4 (خيارات الحساب؛ project.calc.mixP)`,
  'your plaster thickness (project.calc.plasterMm)': 'سماكة اللبخ التي أدخلتها (project.calc.plasterMm)',
  'your plaster mix (project.calc.mixP)': 'خلطة اللبخ التي أدخلتها (project.calc.mixP)',
  'presets of old tools A and B (PRESETS), common product sizes, no source cited': 'إعدادات جاهزة في أداتين سابقتين (PRESETS)، مقاسات منتجات شائعة، بلا مصدر مذكور',
  'A default street fence height': `ارتفاع سياج الشارع الافتراضي في ${OLD}`,
  'A default side/back fence height': `ارتفاع السياج الجانبي/الخلفي الافتراضي في ${OLD}`,
  'A default terrace/roof parapet height (B used 1.1 m); check the local building code': `ارتفاع دروة السطح/الشرفة الافتراضي في ${OLD} (${OLD2} استعملت 1.1 m)؛ راجع قانون البناء المحلي`,
  'Void/stair railing height: tool B RAIL constant (3D drawing only), no source; not used in quantities yet; check the local building code':
    `ارتفاع درابزين الفراغ/الدرج: الثابت RAIL في ${OLD} (للرسم ثلاثي الأبعاد فقط)، بلا مصدر؛ لا يُستعمل في الكميات بعد؛ راجع قانون البناء المحلي`,
  'v3: plausible spread of each estimate input of the take-off, used only to show each quantity as a range. Waste: careful to careless site work; rebar: light to heavy slab reinforcement (the real figure comes from the structural design); dry-volume factors: the spread of the common site-estimating rules (mortar about 1.27–1.35, concrete 1.52–1.57); cement bulk density: loose cement; hollow-block mortar share: thin to full bed. No standard cited: the spreads themselves are estimates':
    `${NOW}: المدى المعقول لكل مُدخل تقديري في حساب الكميات، يُستعمل فقط لعرض كل كمية كمدى. الهدر: من عمل موقع دقيق إلى مهمل؛ الحديد: من تسليح بلاطة خفيف إلى ثقيل (الرقم الحقيقي من التصميم الإنشائي)؛ معاملات الحجم الجاف: تفاوت قواعد التقدير الموقعية الشائعة (المونة نحو 1.27–1.35، الخرسانة 1.52–1.57)؛ الكثافة الظاهرية للسمنت: سمنت سائب؛ حصة مونة البلوك المجوّف: من فرشة رقيقة إلى كاملة. بلا مواصفة مذكورة: المديات نفسها تقديرات`,

  // ---------- materials (S1–S4: docs/sources/materials-research.md) ----------
  'S1 Table 1 p.41 كاشي موزائيك (Table 2 p.43 of the same paper says 2.02)': 'S1، الجدول 1، ص 41: كاشي موزائيك (الجدول 2، ص 43 من البحث نفسه يعطي 2.02)',
  'S2 "Reinforced concrete (1% steel) λ = 2.30" (BR 443 / ISO 10456)': 'S2: «خرسانة مسلحة (1 ٪ حديد) λ = 2.30» (BR 443 / ISO 10456)',
  'S2 cp list 840': 'S2، قائمة cp: 840',
  'S2 cp list: brick, concrete and stone 840': 'S2، قائمة cp: الطابوق والخرسانة والحجر 840',
  'S2 cp list: gypsum, plasters 840': 'S2، قائمة cp: الجص واللبخ 840',
  'S2 cp list: plasters and renders 840': 'S2، قائمة cp: اللبخ الداخلي والخارجي 840',
  'S2 cp list: stone 840': 'S2، قائمة cp: الحجر 840',
  'S3 Approved Document L1 Table A19 (1 % steel, 2300)': 'S3: Approved Document L1، الجدول A19 (1 ٪ حديد، 2300)',
  'S4 "Expanded polystyrene - molded beads - 24kg/m3" 0.035': 'S4: «بوليسترين ممدّد — حبيبات مقولبة — 24 kg/m³» 0.035',
  'S4 "Foam concretes and cellular concretes - 640 kg/m3" c = 900 (no Iraqi c found)': 'S4: «الخرسانة الرغوية والخرسانة الخلوية — 640 kg/m³» c = 900 (لم توجد قيمة c عراقية)',
  'S4 M05': 'S4، M05',
  'S4 M05 200mm concrete block (effective)': 'S4، M05: بلوك خرساني 200 mm (طبقة مكافئة)',
  'S4 same entry, 1210': 'S4، البند نفسه: 1210',
  'S4 same entry, 24 kg/m³': 'S4، البند نفسه: 24 kg/m³',
  'ESTIMATE: no source found for dry roof soil; 840 used (same as S2 masonry)': 'تقدير: لم يوجد مصدر لتراب السطح الجاف؛ استُعملت 840 (مثل البناء في S2)',
  'BS EN ISO 6946 as given in BR 443 (2019): heat flow horizontal': 'BS EN ISO 6946 كما ورد في BR 443 (2019): تدفّق الحرارة أفقي',
  'BS EN ISO 6946 as given in BR 443 (2019): heat flow downwards (roof in summer: heat flows down into the room)':
    'BS EN ISO 6946 كما ورد في BR 443 (2019): تدفّق الحرارة إلى الأسفل (السقف صيفًا: تنزل الحرارة إلى الغرفة)',

  // ---------- plan checks, generator, simple mode ----------
  'B DEFAULT_MINS.iraq (v2.8), marked in B "proposed defaults — reviewers confirm"; no source. Not taken from an Iraqi building code':
    `${OLD}، DEFAULT_MINS.iraq (الإصدار 2.8)، وموسومة فيها «قيم افتراضية مقترحة — يؤكدها المراجعون»؛ بلا مصدر. غير مأخوذة من قانون بناء عراقي`,
  'B DEFAULT_MINS.gulf (v2.8), marked in B "proposed defaults — reviewers confirm"; no source. Not taken from a Gulf municipality code':
    `${OLD}، DEFAULT_MINS.gulf (الإصدار 2.8)، وموسومة فيها «قيم افتراضية مقترحة — يؤكدها المراجعون»؛ بلا مصدر. غير مأخوذة من قانون بلدية خليجي`,
  'B defaultSite mins.wfr: window area ≥ 10 % of the room area, proposed default, no source': `${OLD} (defaultSite، mins.wfr): مساحة الشبابيك ≥ 10 ٪ من مساحة الغرفة، قيمة افتراضية مقترحة، بلا مصدر`,
  'B defaultSite: example answers filled into the land form before the user changes them (W/D 20×30 for Gulf only when the pattern is switched in the form)':
    `${OLD} (defaultSite): أجوبة مثال تُملأ في نموذج الأرض قبل أن يغيّرها المستخدم (العرض/العمق 20×30 للنمط الخليجي فقط عند تبديل النمط في النموذج)`,
  'B minAreaFor: a sitting room (جلوس/جلسة) needs 0.7 × the hall minimum; B choice, no source': `${OLD} (minAreaFor): غرفة الجلوس (جلوس/جلسة) تحتاج 0.7 × الحد الأدنى للصالة؛ اختيار تلك الأداة، بلا مصدر`,
  'B rule w1: a side boundary with less than 1 m setback (plus passage on the east) is a party wall with the neighbour; no window there':
    `القاعدة w1 في ${OLD}: الحد الجانبي بارتداد أقل من 1 m (مع الممر في جهة الشرق) جدار مشترك مع الجار؛ لا شباك فيه`,
  'B runChecks: a double-height void counts for the room below when their boxes overlap by more than 0.5 m²': `${OLD} (runChecks): الفراغ المزدوج الارتفاع يُحسب للغرفة التي تحته حين يتداخل مستطيلاهما بأكثر من 0.5 m²`,
  'B runChecks: comparison tolerance (floating point only)': `${OLD} (runChecks): سماحية المقارنة (لأخطاء التقريب العددي فقط)`,
  'B state.wallH initial value, used by the generator when the user gave no wall height (recorded B runs used 3.0 for both patterns)':
    `القيمة الابتدائية لـ state.wallH في ${OLD}، يستعملها المولّد حين لا يعطي المستخدم ارتفاع جدار (التشغيلات المسجّلة لتلك الأداة استعملت 3.0 للنمطين)`,
  'B v2.8 RULES: the 21 layout rules of the plan generator, shown to the user; rules marked not switchable are fixed in B':
    `${OLD} (الإصدار 2.8)، RULES: قواعد التوزيع الـ 21 لمولّد المخطط، تُعرض للمستخدم؛ والقواعد الموسومة بأنها لا تُطفأ ثابتة في تلك الأداة`,
  "v3 auto layout (Phase 6b review): a stair or light well is drawn at most this much deeper than its own depth; a row holding one keeps the depth its rooms need and the rest of the plot's depth becomes the back yard (B stretched the stair and light well to the row's full depth).":
    'الرسم التلقائي في الإصدار 3 (مراجعة المرحلة 6ب): يُرسم الدرج أو المنور أعمق من حاجته بهذا القدر على الأكثر؛ ويبقى للصف الذي يضمّه العمق الذي تحتاجه غرفه، ويصير باقي عمق الأرض حديقة خلفية (كانت الأداة السابقة تمدّ الدرج والمنور إلى كامل عمق الصف).',
  "v3 auto layout on large plots (after the user's review of 20 × 30 plans): on a plot of more than minPlot m² the layout uses the land for rooms instead of a big back yard, inner gardens or a big light well. Behind the house only a service strip of backStrip m is left (none where the back setback already gives one); depth the rooms do not use goes to the front garden. A light well is at most wellMax m² (it is drawn shorter than its row where it can be); living rooms, majlis, dining room and kitchen grow to growCap × their minimum area, bedrooms bedGrow wider than their minimum; when the house is still under the coverage aim, its rows get deeper, up to capOuter m (back and street rows) and capInner m (middle row). Choices of this tool, from common practice for large Iraqi houses as read by the reviewer; not a regulation":
    'الرسم التلقائي على الأراضي الكبيرة (بعد مراجعة صاحب البيت لمخططات 20 × 30): على أرض أكبر من minPlot م² يستعمل الرسم الأرض للغرف بدل حوش خلفي كبير أو حدائق داخلية أو منور كبير. لا يبقى خلف البيت إلا ممر خدمة عمقه backStrip م (ولا شيء حيث يعطيه الارتداد الخلفي أصلاً)؛ العمق الذي لا تحتاجه الغرف يذهب إلى الحديقة الأمامية. المنور لا يزيد على wellMax م² (ويُرسم أقصر من صفه حين يمكن)؛ غرف المعيشة والمجلس والطعام والمطبخ تكبر حتى growCap ضعف أقل مساحة لها، وغرف النوم أعرض من أقل عرض لها بنسبة bedGrow؛ وحين تبقى مساحة البناء دون النسبة المقصودة تتعمق الصفوف حتى capOuter م (الصف الخلفي وصف الشارع) وcapInner م (الصف الأوسط). اختيارات هذه الأداة، من الشائع في البيوت العراقية الكبيرة كما قرأه المراجع؛ ليست تعليمات بلدية',
  "v3 auto layout on large plots: rooms added when a row still has width after its own rooms have grown, each [smallest, largest] m², in this order: guest bedroom with its own bath and laundry in the back row; store in the middle row, with a second light well and a sitting room beside the hall; separate dining room next to the guest room and an office in the street row. Each added room is named for what it is and listed in the notes, so it can be deleted. Choices of this tool, not a regulation":
    'الرسم التلقائي على الأراضي الكبيرة: غرف تُضاف حين يبقى في الصف عرض بعد أن تكبر غرفه، لكل منها [أصغر، أكبر] م²، بهذا الترتيب: غرفة نوم ضيوف بحمامها وغرفة غسيل في الصف الخلفي؛ مخزن في الصف الأوسط، ومنور ثانٍ وغرفة جلوس بجانب الهول؛ غرفة طعام منفصلة بجانب غرفة الضيوف ومكتب في صف الشارع. كل غرفة مضافة تُسمى باسمها وتُذكر في الملاحظات ليمكن حذفها. اختيارات هذه الأداة، ليست تعليمات بلدية',
  "Ground-floor coverage the auto layout aims at on large plots, as a share of the plot area: about 65 % for plots of 241–400 m² and 60 % for 401–600 m², read from a Baghdad municipality planning document whose extracted text was garbled (to verify against the original); a 300 m² villa description found by the reviewer also gives 60 %. Above 600 m² the 401–600 m² figure is used (no figure found). The layout builds up to this share where the rooms and daylight allow it; the plan says what it reached":
    'نسبة البناء في الطابق الأرضي التي يقصدها الرسم التلقائي على الأراضي الكبيرة، من مساحة الأرض: نحو 65 % للأراضي من 241 إلى 400 م² و60 % من 401 إلى 600 م²، مقروءة من وثيقة تخطيط لأمانة بغداد نصها المستخرج مشوّه (يجب التحقق من الأصل)؛ ووصف فيلا 300 م² وجده المراجع يعطي 60 % أيضاً. فوق 600 م² تُستعمل نسبة 401–600 م² (لم يُعثر على رقم). يبني الرسم حتى هذه النسبة حيث تسمح الغرف والإضاءة، ويقول المخطط ما بلغه',
  "v3 auto layout (Phase 6b): a living room, majlis, dining room or kitchen grows to at most this many times its minimum area when a row has width to spare; the rest widens the row's light well (a room lit only from the light well cannot get enough window for a much larger area). Design choice, no source":
    'الرسم التلقائي (المرحلة 6ب): غرفة المعيشة أو المجلس أو غرفة الطعام أو المطبخ تكبر إلى هذا العدد من أضعاف أقل مساحة لها على الأكثر حين يبقى في الصف عرض زائد؛ الباقي يوسّع المنور في الصف نفسه (غرفة لا يصلها الضوء إلا من المنور لا تجد شبابيك كافية لمساحة أكبر بكثير). اختيار تصميم، بلا مصدر',
  "v3 (Phase 6b): an outside wall shorter than this cannot take a window (a 0.6 m window, a small window, with 0.2 m each side), so it does not count as an outside wall when cross ventilation is judged; a room left with one usable outside wall gets a note, not a warning. Design choice, no source":
    'الأداة (المرحلة 6ب): الحائط الخارجي الأقصر من هذا لا يتسع لشباك (شباك صغير بعرض 0.6 م، مع 0.2 م من كل جانب)، فلا يُعدّ حائطاً خارجياً عند الحكم على التهوية المتقاطعة؛ الغرفة التي يبقى لها حائط خارجي واحد صالح تأخذ ملاحظة لا تنبيهاً. اختيار تصميم، بلا مصدر',
  "B v2.8 generatePlan, layoutFloor, packBand and roomSpecs constants: B's own layout choices, no source in B":
    `ثوابت generatePlan وlayoutFloor وpackBand وroomSpecs في ${OLD} (الإصدار 2.8): اختيارات توزيع خاصة بها، ${NO_SRC}`,
  'B: generator geometry lives on a 0.1 m grid (G = round to 0.1 m)': `${OLD}: هندسة المولّد على شبكة 0.1 m (G = التقريب إلى 0.1 m)`,
  "Blondel's stair formula 2R + G ≈ 0.60–0.64 m (François Blondel, Cours d'architecture, 1675–1683): 2 × 0.17 + 0.28 = 0.62 m. B generator riser":
    `${BLONDEL} ارتفاع القائمة في مولّد ${OLD}`,
  "Blondel's stair formula 2R + G ≈ 0.60–0.64 m (François Blondel, Cours d'architecture, 1675–1683): 2 × 0.17 + 0.28 = 0.62 m. B generator tread (going)":
    `${BLONDEL} عمق النائمة في مولّد ${OLD}`,
  "This tool's choice for walking inside the 3D view: eye 1.6 m above the floor (a standing adult); the body is a circle of 0.2 m radius, so it fits a 0.7 m door; what stops it is anything between one step and 1.5 m above the feet, so it ducks under a low lintel or the flight above on a stair that starts at a door, as a person does; it steps up at most 0.4 m (a stair riser is 0.17 m, a front step 0.15 m), so a 0.9 m window sill or a 1.0 m parapet stops it; walking 1.4 m/s (an ordinary walking pace), 2.8 m/s with Shift":
    'اختيار هذه الأداة للتجوّل داخل العرض ثلاثي الأبعاد: العين على ارتفاع 1.6 m فوق الأرضية (شخص بالغ واقف)؛ الجسم دائرة نصف قطرها 0.2 m فيمرّ من باب عرضه 0.7 m؛ ويوقفه ما كان بين درجة واحدة و1.5 m فوق القدمين، فينحني تحت عتبة منخفضة أو تحت الشاحط الذي فوقه على درج يبدأ عند باب، كما يفعل الناس؛ ويصعد 0.4 m على الأكثر في الخطوة، فتوقفه جلسة شباك على 0.9 m أو دروة على 1.0 m؛ والمشي 1.4 m/s (سرعة مشي عادية)، و2.8 m/s عند الإسراع',
  "This tool's choice: two rooms that overlap by up to this much (their facing edges this far apart, each inside the other room) share one wall, on the larger room's edge line, instead of getting an outside wall each a few centimetres apart. A plan read from a photo often overlaps rooms by 5–15 cm; 0.15 m is about the thickness of an inside wall. A larger overlap is left as drawn, and the plan editor marks it":
    'اختيار هذه الأداة: غرفتان متداخلتان بما لا يزيد على هذا المقدار (حافتاهما المتقابلتان على هذا البعد، كلٌّ منهما داخل الغرفة الأخرى) يكون بينهما جدار داخلي واحد على خط حافة الغرفة الأكبر، بدل جدار خارجي لكلٍّ منهما على بعد سنتيمترات من الآخر. قراءة المخطط من صورة كثيراً ما تُداخل الغرف بين 5 و15 cm؛ و0.15 m قرابة سماكة جدار داخلي. التداخل الأكبر يبقى كما رُسم، ومحرّر المخطط يُعلّمه',
  'your minimum sizes (Plot tab, project.site.mins)': `حدودك الدنيا للمقاسات (${PLOT_TAB}، project.site.mins)`,
  'your window-to-floor percentage (Plot tab, project.site.mins.wfr)': `نسبتك لمساحة الشبابيك إلى الأرضية (${PLOT_TAB}، project.site.mins.wfr)`,
  "Simple mode: largest plot width or depth accepted (answers 0 < W, D ≤ this value). Same input guard as the Plot tab land form (B land form limit 200 m); an input guard of this tool, not a reference value. The smallest plot is the generator's own small-site check, not this row":
    `الوضع المبسّط: أكبر عرض أو عمق مقبول للأرض (الأجوبة 0 < W، D ≤ هذه القيمة). الحد نفسه في نموذج الأرض في ${PLOT_TAB} (حد نموذج الأرض في ${OLD}: 200 m)؛ حدّ إدخال من هذه الأداة، لا قيمة مرجعية. أصغر قطعة يحددها فحص المولّد نفسه للأراضي الصغيرة، لا هذا الصف`,
  'Simple mode: most bedrooms accepted (whole numbers 1 to this value). Same input guard as the Plot tab land form (B form limit 1–8 bedrooms); the generator has no limit of its own, and more bedrooms than the plot holds give generator warnings, not an error':
    `الوضع المبسّط: أكبر عدد مقبول من غرف النوم (أعداد صحيحة من 1 إلى هذه القيمة). الحد نفسه في نموذج الأرض في ${PLOT_TAB} (حد النموذج في ${OLD}: 1–8 غرف نوم)؛ ليس للمولّد حدّ خاص به، وغرف النوم الزائدة على ما تتسع له القطعة تعطي تحذيرات من المولّد لا خطأ`,

  // ---------- electrical and lighting ----------
  'B default single-phase voltage; used only to reproduce B (mode B). v3 uses supply.voltage': `جهد الطور الواحد الافتراضي في ${OLD}؛ يُستعمل فقط لإعادة نتائجها (نمط مطابقة الأداة السابقة). ${NOW} تستعمل supply.voltage`,
  'IEC 60038 standard nominal low voltage 230 V. Used only when the project city has no country value (src/core/data/cities.js SUPPLY_VOLTAGE); change it to your network voltage':
    'الجهد المنخفض الاسمي القياسي في IEC 60038: 230 V. يُستعمل فقط حين لا تكون لبلد مدينة المشروع قيمة (src/core/data/cities.js SUPPLY_VOLTAGE)؛ غيّره إلى جهد شبكتك',
  [V_EN]: V_AR,
  [V_EN + ' (some tables give 220 V)']: V_AR + ' (بعض الجداول تذكر 220 V)',
  'DEWA Regulations for Electrical Installations 2017: 230/400 V ±10 %, 50 Hz (not re-read here); same in the IEC World Plugs table':
    'لوائح DEWA للتركيبات الكهربائية 2017: 230/400 V ±10 ٪، 50 Hz (لم تُراجع هنا)؛ والقيمة نفسها في جدول IEC World Plugs',
  'B MCB: common final-circuit breaker ratings': `${OLD}، MCB: مقاسات قواطع الدوائر النهائية الشائعة`,
  'B MAIN_MCB: common main breaker ratings': `${OLD}، MAIN_MCB: مقاسات القاطع الرئيسي الشائعة`,
  'B: a new lighting circuit after 4 rooms': `${OLD}: دائرة إنارة جديدة بعد كل 4 غرف`,
  'B: a new lighting circuit when the next room would pass 1000 W': `${OLD}: دائرة إنارة جديدة حين تتجاوز الغرفة التالية 1000 W`,
  'B: at most 8 sockets per socket circuit. v3 (Phase 7b) applies it to the kitchen too: the kitchen\'s sockets (worktop, fridge, hood) are on circuits of their own, never shared with another room (B), at most this many per circuit (B put them all on one). A convention, not a requirement: the IET On-Site Guide sets the floor area of a radial, not its number of sockets':
    `${OLD}: 8 مقابس على الأكثر في دائرة المقابس. ${NOW} (المرحلة 7ب) تطبّقها على المطبخ أيضاً: مقابس المطبخ (السطح والثلاجة والشفاط) في دوائر خاصة به لا يشاركها فيها غيره (${OLD})، وعلى الأكثر هذا العدد في الدائرة (كانت ${OLD} تضعها كلها في دائرة واحدة). عُرف لا شرط: دليل IET On-Site Guide يحدد مساحة أرضية الدائرة لا عدد مقابسها`,
  'v3 (Phase 7b) convention of this tool, not a code requirement: an air conditioner point stays at least acFromHob (on the plan) from the cooker hood and cooker points, out of the oil vapour and heat over the hob, and never above the TV: not within the TV\'s width plus acBesideTv either side. After the Phase 7b review: nor above the bed head, not within the bed\'s width plus acBesideBed either side, so the cold air does not fall on the sleeper\'s head. AC makers\' installation manuals warn against oil mist and heat sources without one distance for every unit; read the manual of the unit you buy':
    `عُرف من ${NOW} (المرحلة 7ب)، لا شرط في كود: نقطة المكيّف تبعد في المخطط هذه المسافة (acFromHob) على الأقل عن نقطتي الشفاط والطباخ، بعيداً عن بخار الزيت وحرارة الطبخ، ولا تكون فوق التلفاز أبداً: لا ضمن عرضه وهذه المسافة (acBesideTv) من كل جانب. وبعد مراجعة المرحلة 7ب: ولا فوق رأس السرير، لا ضمن عرض السرير وهذه المسافة (acBesideBed) من كل جانب، كي لا ينزل الهواء البارد على رأس النائم. كتيبات تركيب المكيّفات تحذّر من بخار الزيت ومصادر الحرارة دون مسافة واحدة لكل جهاز؛ اقرأ كتيب جهازك`,
  'v3 (Phase 7b) convention of this tool, not a code requirement: downlights stand at most this far apart, and at most half of it from the edge of their field (the room, or the inside of the cove in a "mixed" room), so every room gets an even grid. A room gets the larger of the lumen-method count and the count of this grid; a room lit by its cove alone ("line" style) has no downlights. Lumen-method practice limits the spacing by the fitting\'s maximum spacing-to-height ratio, from its photometric data; 2.0 m is a convention for ceilings near 3 m, not a value from a table':
    `عُرف من ${NOW} (المرحلة 7ب)، لا شرط في كود: لا تزيد المسافة بين سبوتين على هذه القيمة، ولا بين السبوت وحافة مكانه على نصفها (الغرفة، أو داخل الكرنيش في الغرفة «المختلطة»)، لتأخذ كل غرفة شبكة منتظمة. عدد سبوتات الغرفة هو الأكبر من عدد طريقة اللومن وعدد هذه الشبكة؛ والغرفة المضاءة بالكرنيش وحده (النمط «الخطي») بلا سبوتات. في طريقة اللومن تُحدّ المسافة بأقصى نسبة مسافة إلى ارتفاع من بيانات الضوء للجهاز؛ و2.0 م عُرف لسقوف قرب 3 م، ليست قيمة من جدول`,
  'v3 (Phase 7b) convention of this tool, not a requirement of BS 7671 or the IET On-Site Guide (they set no number of sockets in a room): on every wall of the room kinds in elec.socketGap.kinds, along each stretch where a socket can go (minLen long or more), neighbouring sockets are at most maxGap apart and the ends of the stretch at most maxGap / 2 from a socket; sockets are added until they are. The number comes from the US rule that no point along a wall is more than 1.8 m (6 ft) from a socket (NFPA 70, NEC 210.52(A)), which does not apply in Iraq or the Gulf and is quoted only as the origin of the number':
    `عُرف من ${NOW} (المرحلة 7ب)، لا شرط في BS 7671 ولا في IET On-Site Guide (لا يحددان عدد المقابس في الغرفة): على حوائط أنواع الغرف في elec.socketGap.kinds، وعلى طول كل امتداد يصلح لمقبس (طوله minLen أو أكثر)، لا تزيد المسافة بين مقبسين متجاورين على maxGap، ولا بين طرف الامتداد وأقرب مقبس على نصفها؛ وتُضاف المقابس حتى يتحقق ذلك. أصل الرقم قاعدة أمريكية: لا نقطة على الحائط أبعد من 1.8 م (6 أقدام) عن مقبس (NFPA 70، NEC 210.52(A))، وهي لا تُطبّق في العراق ولا الخليج وتُذكر أصلاً للرقم فقط`,
  'v3 (Phase 7b): the room kinds whose walls follow elec.socketGap (sitting rooms, where furniture moves). Other rooms take their number of sockets from elec.sockets':
    `${NOW} (المرحلة 7ب): أنواع الغرف التي تتبع حوائطها elec.socketGap (غرف الجلوس، حيث يتنقل الأثاث). الغرف الأخرى تأخذ عدد مقابسها من elec.sockets`,
  'B: socket circuits are 20 A radials; their design current is taken as the breaker rating (loads unknown)': `${OLD}: دوائر المقابس شعاعية 20 A؛ يؤخذ تيارها التصميمي مساويًا لمقاس القاطع (الأحمال غير معروفة)`,
  'B SOCKET_RULES. Kitchen: one every 1.2 m on the longest free wall + fridge + hood (own circuit). Corridor: one per 6 m. Bath: one shaver/washer socket outside the wet zone':
    `${OLD}، SOCKET_RULES. المطبخ: مقبس كل 1.2 m على أطول جدار حر + الثلاجة + الشفاط (دائرة خاصة). الممر: مقبس لكل 6 m. الحمام: مقبس واحد لماكينة الحلاقة/الغسالة خارج المنطقة الرطبة`,
  "v3: rooms of these kinds (open terraces and roof terraces, outdoor spaces) get at least ⌈area / elec.socketRadial.maxArea⌉ sockets (the limit of the socket radial's breaker) instead of fewer from elec.sockets, so each part fits IET OSG Table H2.1: the layout can then share the space between radials of ≤ 50 m² each. A design choice of this tool, not a requirement; B: always elec.sockets":
    `${NOW}: الغرف من هذه الأنواع (الشرفات المفتوحة وشرفات السطح والفراغات الخارجية) تأخذ على الأقل ⌈المساحة / elec.socketRadial.maxArea⌉ مقبسًا (حدّ قاطع الدائرة الشعاعية للمقابس) بدل عدد أقل من elec.sockets، كي يوافق كل جزء IET OSG، الجدول H2.1: فيمكن للتوزيع أن يقسم الفراغ بين دوائر شعاعية لا تزيد كلٌّ منها على 50 m². اختيار تصميمي لهذه الأداة لا اشتراط؛ ${OLD}: دائمًا elec.sockets`,
  'B: rooms that get a split AC (plus a service room named maid/driver: خادم|سائق)': `${OLD}: الغرف التي يوضع فيها مكيّف سبلت (وغرفة الخدمة المسمّاة خادم|سائق)`,
  'B fallback: split AC by floor area (≤ 16 m² → 12000 BTU 6 A; ≤ 24 m² → 18000 BTU 9 A; larger → 24000 BTU 12 A). Not from a load calculation; v3 uses the cooling result (opts.acByRoom) when given':
    `البديل في ${OLD}: مكيّف سبلت بحسب مساحة الأرضية (≤ 16 m² → 12000 BTU و6 A؛ ≤ 24 m² → 18000 BTU و9 A؛ أكبر → 24000 BTU و12 A). ليس من حساب أحمال؛ ${NOW} تستعمل نتيجة التبريد (opts.acByRoom) إن وُجدت`,
  'B and v3: air conditioners taken at 100 % of their rated current. Conservative design rule; NOT from Table A2 (Table A2 has no air-conditioning row)':
    `${OLD} و${NOW}: تؤخذ المكيّفات بـ 100 ٪ من تيارها الاسمي. قاعدة تصميم متحفّظة؛ ليست من الجدول A2 (لا صف للتكييف في الجدول A2)`,
  'B: one water heater per bathroom; a 1.5 kW tank (storage, thermostatic) heater is assumed. Take the rating from the heater':
    `${OLD}: سخّان ماء واحد لكل حمام؛ ويُفترض سخّان خزّان 1.5 kW (تخزيني بثرموستات). خذ القدرة من السخّان نفسه`,
  'v3: bathroom water heaters are tank (storage, thermostatic) heaters, so Table A2 takes them at 100 %. B treated them as instantaneous':
    `${NOW}: سخّانات الحمامات سخّانات خزّان (تخزينية بثرموستات)، فيأخذها الجدول A2 بـ 100 ٪. ${OLD} عاملتها كسخّانات فورية`,
  'B: 0 = gas cooking; enter the electric cooker rating if there is one': `${OLD}: 0 = طبخ بالغاز؛ أدخل قدرة الطباخ الكهربائي إن وُجد`,
  'B: extra factor on the maximum demand after the Table A2 allowances (leave 1 unless your electrician says otherwise)': `${OLD}: معامل إضافي على الطلب الأقصى بعد سماحات الجدول A2 (اتركه 1 ما لم يقل كهربائيك غير ذلك)`,
  'IET On-Site Guide, Appendix A, Table A2 (household): lighting 66 % of the total current demand': `${IET_A2}: الإنارة 66 ٪ من مجموع الطلب على التيار`,
  'IET On-Site Guide, Appendix A, Table A2 (household), standard arrangements of final circuits: 100 % of the largest circuit + 40 % of every other circuit':
    `${IET_A2}، الترتيبات القياسية للدوائر النهائية: 100 ٪ من أكبر دائرة + 40 ٪ من كل دائرة أخرى`,
  "v3 (after the Phase 7b review): Table A2's allowance for standard socket circuits (elec.demand.sockets) is counted on the Appendix H standard arrangement that covers the same floor: ⌈kitchen area ÷ limit⌉ + ⌈other socket-room area ÷ limit⌉ circuits of the floor's socket breaker rating, limit from elec.socketRadial.maxArea. Circuits this tool adds only to keep at most elec.circuit.maxSockets sockets per circuit or to keep rooms whole add no load, so they do not raise the demand; the number of sockets never does. 'circuits' counts every socket circuit, as Phase 7 and B did. This reading of Table A2 is the tool's own (design-rule), not a quoted rule":
    `${NOW} (بعد مراجعة المرحلة 7b): حصة دوائر المقابس القياسية في الجدول A2 (elec.demand.sockets) تُحسب على الترتيب القياسي في الملحق H الذي يغطي مساحة الطابق نفسها: ⌈مساحة المطبخ ÷ الحد⌉ + ⌈مساحة الغرف الأخرى ذات المقابس ÷ الحد⌉ دائرة بقيمة قاطع المقابس في الطابق، والحد من elec.socketRadial.maxArea. الدوائر التي تضيفها ${NOW} فقط لتبقى elec.circuit.maxSockets مقابس على الأكثر في الدائرة أو لتبقى الغرفة كاملة على دائرة واحدة لا تضيف حملًا، فلا ترفع الطلب؛ وعدد المقابس لا يرفعه أبدًا. وخيار «عدّ كل الدوائر» يعدّ كل دوائر المقابس كما في المرحلة 7 و${OLD}. هذه القراءة للجدول A2 من ${NOW} (قاعدة تصميم)، لا نص منقول`,
  "v3 (Phase 13): what the one-line answer puts on the generator line: the appliances of your Solar PV list plus the ACs of the bedrooms. \"basic\" = the appliances only; \"all\" = every AC too. Your choice in the Amperes tab replaces it":
    `${NOW} (المرحلة 13): ما يضعه الجواب المختصر على خط المولّدة: أجهزة قائمتك في تبويب الطاقة الشمسية ومعها مكيّفات غرف النوم. «الأجهزة فقط» بلا مكيّفات؛ «الكل» مع كل المكيّفات. اختيارك في تبويب الأمبيرات يحلّ محله`,
  "v3 (Phase 13): the ACs you put on the generator line are taken as running together (a July afternoon, compressors seldom stop). No diversity is taken off; the appliances get the diversity of the Solar PV tab (pv.otherDiversity)":
    `${NOW} (المرحلة 13): المكيّفات التي تضعها على خط المولّدة تُحسب عاملة معًا (عصر يوم من تموز، نادرًا ما يتوقف الضاغط). لا يُطرح تنوّع؛ والأجهزة تأخذ نسبة التزامن من تبويب الطاقة الشمسية (pv.otherDiversity)`,
  "v3 (Phase 13): current of a fixed-speed (non-inverter) AC while its compressor starts, for about a second, as a multiple of its running current. Low 2 = the design value of an earlier version of this tool (pv.acStartFactor); high 5 = the top of the 3–5 × its own note gives. Not from a datasheet: divide your unit's locked-rotor current (LRA) by its running current. Inverter ACs start slowly and are taken as 1 (no extra), also an estimate":
    `${NOW} (المرحلة 13): تيار مكيّف ثابت السرعة (غير إنفرتر) لحظة إقلاع الضاغط، نحو ثانية، كمضاعف لتيار تشغيله. الأدنى 2 = قيمة التصميم في ${OLD} (pv.acStartFactor)؛ الأعلى 5 = أعلى المدى 3–5 × الذي تذكره ملاحظتها. ليس من ورقة مواصفات: اقسم تيار الإقلاع المقفل (LRA) لجهازك على تيار تشغيله. مكيّفات الإنفرتر تُقلع ببطء وتُحسب 1 (بلا زيادة)، وهذا تقدير أيضًا`,
  "v3 (Phase 13): spread of the two estimates the running current rests on, used only to show the amperes as a range: AC efficiency at rating (EER) and power factor. A value you set yourself is used for both ends (no spread)":
    `${NOW} (المرحلة 13): مدى التقديرين اللذين يقوم عليهما تيار التشغيل، يُستعمل فقط لإظهار الأمبيرات كمدى: كفاءة المكيّف عند التقييم (EER) ومعامل القدرة. القيمة التي تضعها بنفسك تُستعمل للطرفين (بلا مدى)`,
  "v3 (Phase 13): no grid hours are built in. They differ by city, district and season and are not published as a figure this tool can cite. Until you tick your own hours in the Amperes tab, the day is drawn with the grid off all day (the worst case)":
    `${NOW} (المرحلة 13): لا ساعات للوطنية مبنية في الأداة. تختلف بالمدينة والمنطقة والموسم، ولا تُنشر كرقم يمكن الاستشهاد به. حتى تحدد ساعاتك في تبويب الأمبيرات يُرسم اليوم بلا وطنية طوال اليوم (أسوأ حالة)`,
  "v3 (Phase 13): the neighbourhood generator is taken to run in every hour the grid is off, unless you tick its hours yourself":
    `${NOW} (المرحلة 13): المولّدة الأهلية تُحسب عاملة في كل ساعة تنقطع فيها الوطنية، إلا إذا حددت ساعاتها بنفسك`,
  "v3 (Phase 13): in a cut only the backup line runs (the tier you chose); the solar inverter and the generator feed that same line, solar first, then the battery, then the generator. The battery charges from spare solar only and is used only in cuts. Grid on: the whole house runs":
    `${NOW} (المرحلة 13): في الانقطاع يعمل خط الاحتياط وحده (ما اخترته)؛ إنفرتر الألواح والمولّدة يغذيان الخط نفسه، الشمس أولًا ثم البطارية ثم المولّدة. البطارية تُشحن من فائض الشمس فقط ولا تُستعمل إلا في الانقطاع. حين تكون الوطنية موجودة يعمل البيت كله`,
  "v3 (Phase 13): days in July. Money is shown for one month like the July design day, never for a year":
    `${NOW} (المرحلة 13): أيام تموز. المال يُعرض لشهر مثل يوم تموز التصميمي فقط، لا لسنة أبدًا`,
  "v3 (pre-release fixes): countries where a neighbourhood generator that sells amperes by the month is the usual backup when the national grid is cut. Only Iraq by default. Elsewhere (the Gulf cities) the Amperes tab has no generator: it shows the grid and your panels, with the grid on all day until you tick your own hours":
    `${NOW} (إصلاحات ما قبل الإصدار): البلدان التي تكون فيها المولّدة الأهلية التي تبيع الأمبيرات شهريًا هي الاحتياط المعتاد عند انقطاع الكهرباء الوطنية. العراق وحده افتراضيًا. في غيرها (مدن الخليج) لا مولّدة في تبويب الأمبيرات: يعرض الوطنية وألواحك، والوطنية موجودة طوال اليوم حتى تحدد ساعاتك`,
  "v3 (Phase 4, second corrections) convention of this tool, not a code requirement: a habitable room of these kinds always has a main light on the ceiling. Where elec.style gives such a room a cove strip only (\"line\", the default for bedrooms), the room is lit as \"mixed\": the strip, plus downlights in the even grid of elec.light.maxSpacing inside the cove (at least one), on a gang of their own. Corridors keep the strip alone":
    `عُرف من ${NOW} (التصحيحات الثانية للمرحلة 4)، لا شرط في كود: الغرفة المسكونة من هذه الأنواع لها دائماً إنارة رئيسية في السقف. حيث يعطي elec.style هذه الغرفة شريط إنارة في الكرنيش وحده (النمط «شريط»، المعتاد لغرف النوم) تُنار الغرفة بالنمط «مختلط»: الشريط، ومعه سبوتات في الشبكة المنتظمة لـ elec.light.maxSpacing داخل الكرنيش (واحد على الأقل)، على مفتاح خاص بها. الممرات تبقى بالشريط وحده`,
  "v3 (pre-release fixes, after the Phase 7b review) convention of this tool, not a code requirement: in stairs, corridors and lobbies the even grid of elec.light.maxSpacing is replaced by a wider one, at most maxSpacing apart, because people pass through them and do not read or work there. The lumen method for the room's own light level still decides when it asks for more downlights. On the 10 × 20 test plan the 2 m grid gave 6 downlights on the 9.24 m² stair, where the lumen method asks 3":
    `عُرف من ${NOW} (إصلاحات ما قبل الإصدار، بعد مراجعة المرحلة 7ب)، لا شرط في كود: في الدرج والممرات والردهات تحلّ محلّ الشبكة المنتظمة (elec.light.maxSpacing) شبكة أوسع لا تزيد المسافة فيها على هذه القيمة، لأن الناس يمرّون فيها ولا يقرؤون أو يعملون. وتبقى طريقة اللومن بشدة إضاءة الغرفة هي الحاكمة حين تطلب سبوتات أكثر. في مخطط الاختبار 10 × 20 أعطت شبكة 2 م ستة سبوتات للدرج ومساحته 9.24 م²، وطريقة اللومن تطلب 3`,
  "v3 (Phase 4 corrections) convention of this tool, not a requirement of BS 7671: an open-air space (a garden, deck, planting bed or pool on the ground; a terrace or balcony upstairs) has no ceiling, so it gets no ceiling lights. It gets wall lights instead, on the house walls that bound it, one every lightSpacing metres of wall and at least one on each such wall of minWall metres or more, lightZ above its floor, clear of doors and windows; only a space with no house wall gets them on its boundary walls (fence or parapet), boundaryZ above the floor on the ground and 0.3 m under the parapet's top upstairs. No light stands over water or lawn. A terrace or balcony with a cover, and an open space of a kind in coveredKinds (the car shade), keep ceiling lights. The sockets of open-air spaces are weatherproof outdoor points, elec.sockets' terrace count each (none in a pool space), on socket radials of their own: these count no floor area against IET OSG Table H2.1, and each counts as one standard circuit in the maximum demand":
    `عُرف من ${NOW} (تصحيحات المرحلة 4)، لا شرط في المواصفة البريطانية للتمديدات: الفراغ المكشوف (حديقة أو أرضية خشبية أو حوض زراعة أو مسبح في الأرضي، وسطح أو بلكونة في الطوابق العليا) لا سقف له، فلا يأخذ إنارة سقف. يأخذ بدلها إنارة جدارية على حوائط البيت المحيطة به، واحدة لكل lightSpacing متر من الحائط وواحدة على الأقل على كل حائط منها طوله minWall متر أو أكثر، على ارتفاع lightZ من أرضيته، بعيداً عن الأبواب والشبابيك؛ والفراغ الذي لا حائط بيت له وحده يأخذها على حوائطه الحدودية (سياج أو ستارة)، على ارتفاع boundaryZ في الأرضي و0.3 م تحت أعلى الستارة في الطوابق العليا. لا إنارة فوق الماء أو الثيل. السطح أو البلكونة المسقوفة، والفراغ المكشوف من الأنواع في coveredKinds (مظلة السيارة)، تبقى لهما إنارة السقف. أفياش الفراغات المكشوفة نقاط خارجية مقاومة للماء، عددها في كل فراغ عدد السطح في elec.sockets (ولا شيء في فراغ المسبح)، على دوائر أفياش خاصة بها: لا تُحسب لها مساحة أرضية على حدّ IET OSG، الجدول H2.1، وتُحسب كل واحدة دائرة قياسية واحدة في أقصى الطلب`,
  "BS 7671:2018 Section 702 (swimming pools), Regulation 702.32: zone 1 reaches 2.0 m horizontally from the rim of the basin and zone 2 a further 1.5 m beyond it (reachM, 3.5 m in all), both up to 2.5 m above the ground (zoneH). This tool places no point inside zones 1 and 2: no point in a pool space, and no wall point lower than zoneH in an open-air space nearer than reachM to the pool space's outline (taken as the rim, since the water's own edge is not drawn); a point the rules would put there is moved along its walls, or left out. The pool's own electrics (pump, pool lights, any point in the zones) are not in this set: a specialist designs them. Recalled from the printed regulations; the printed text was not re-read for this project":
    `المواصفة البريطانية للتمديدات BS 7671:2018، القسم 702 (أحواض السباحة)، البند 702.32: المنطقة 1 تمتد 2.0 م أفقياً من حافة الحوض، والمنطقة 2 مسافة 1.5 م أخرى بعدها (reachM، 3.5 م في المجموع)، وكلتاهما حتى 2.5 م فوق الأرض (zoneH). لا تضع هذه الأداة أي نقطة داخل المنطقتين 1 و2: لا نقطة في فراغ المسبح، ولا نقطة جدارية أوطأ من zoneH في فراغ مكشوف أقرب من reachM إلى حدود فراغ المسبح (تُعدّ حدوده حافة الحوض لأن حافة الماء نفسها غير مرسومة)؛ النقطة التي كانت القواعد ستضعها هناك تُنقل على حوائط فراغها، أو تُترك. كهرباء المسبح نفسه (المضخة وإنارة المسبح وأي نقطة في المنطقتين) ليست ضمن هذه المخططات: يصممها مختص. مكتوب من الذاكرة من نص المواصفة المطبوع؛ لم يُراجَع النص المطبوع لهذا المشروع`,
  "v3 (Phase 4 corrections) practice floor of this tool, not a requirement of BS 7671: a lighting circuit is not given a cable smaller than lightMm2, and a fixed power load (split AC, water heater, cooker) not smaller than fixedMm2, even where the current, the rating factors and the voltage drop would allow a smaller one, as electricians wire houses in Iraq and the Gulf. Socket circuits keep the calculated size. The schedule prints the calculated minimum beside the size used, and the voltage drop is worked out for the size used":
    `حدّ أدنى في العُرف المتّبع من ${NOW} (تصحيحات المرحلة 4)، لا شرط في المواصفة البريطانية للتمديدات: لا تُعطى دائرة الإنارة كيبلاً أصغر من lightMm2، ولا الحمل الثابت (المكيّف المنفصل والسخان والطباخ) أصغر من fixedMm2، حتى حين يسمح التيار ومعاملات التصحيح وهبوط الجهد بأصغر منه، كما يمدّ الكهربائيون البيوت في العراق والخليج. دوائر الأفياش تبقى على المقاس المحسوب. يطبع الجدول أصغر مقاس محسوب بجانب المقاس المستعمل، ويُحسب هبوط الجهد للمقاس المستعمل`,
  "v3 (Phase 4) convention of this tool, not a requirement of BS 7671: every light and strip of a room is worked by the room's switch at its first door (downlights on one gang, the strip on another); a stair (when stairsTwoWay is true), or a corridor whose longer side is corridorMinLen or more, with two doors or more gets a second switch at the door farthest from the first, the two wired two-way; a room with no switch of its own is worked by the nearest switch of a room beside it. The user can move any light to another switch":
    `عُرف من ${NOW} (المرحلة 4)، لا شرط في المواصفة البريطانية للتمديدات: كل سبوت وشريط في الغرفة يعمل من مفتاح الغرفة عند بابها الأول (السبوتات على زر، والشريط على زر ثانٍ في المفتاح نفسه)؛ الدرج (إذا كانت stairsTwoWay صحيحة)، أو الممر الذي ضلعه الأطول corridorMinLen أو أكثر، إذا كان له بابان أو أكثر يأخذ مفتاحاً ثانياً عند الباب الأبعد عن الأول، والمفتاحان يعملان بطريقة الاتجاهين؛ الغرفة التي لا مفتاح لها تعمل من أقرب مفتاح في غرفة مجاورة. يستطيع المستخدم نقل أي ضوء إلى مفتاح آخر`,
  'BS 7671:2018, additional protection by an RCD of rated residual operating current not exceeding mA (30 mA): Regulation 411.3.3 (socket-outlets of rated current not exceeding socketMaxA, 32 A); 522.6.202 (cables concealed in a wall at a depth of less than 50 mm, as the routes of this tool are, besides running in the safe zones); 522.6.203 (cables in a wall with metallic parts, at any depth); 701.411.3.3 (every circuit of a room containing a bath or shower). Recalled from the printed regulations; the printed text was not re-read for this project':
    'المواصفة البريطانية للتمديدات BS 7671:2018، حماية إضافية بقاطع تيار متبقٍ (RCD) لا يزيد تياره المتبقي المقنّن على mA (30 mA): المادة 411.3.3 (المآخذ التي لا يزيد تيارها المقنّن على socketMaxA، أي 32 A)؛ المادة 522.6.202 (الكابلات المدفونة في الجدار على عمق أقل من 50 mm، كمسارات هذه الأداة، مع مرورها في المناطق الآمنة)؛ المادة 522.6.203 (الكابلات في جدار فيه أجزاء معدنية، على أي عمق)؛ المادة 701.411.3.3 (كل دائرة في غرفة فيها حوض استحمام أو دُش). منقولة من الذاكرة عن النص المطبوع؛ لم يُقرأ النص المطبوع مجدداً لهذا المشروع',
  "v3 (pre-release fixes, after the Phase 7b review) convention of this tool, not a requirement of BS 7671: the washing-machine socket of the laundry gets a radial circuit of its own (a heating element of about 2 kW, and a fault there leaves the other sockets on). 'shared' puts it on the general socket radials as before. Demand counts it as a socket circuit":
    `عُرف من ${NOW} (إصلاحات ما قبل الإصدار، بعد مراجعة المرحلة 7ب)، لا شرط في المواصفة البريطانية للتمديدات: مأخذ الغسالة في غرفة الغسيل على دائرة خاصة به (فيها سخان قدرته نحو 2 كيلوواط، وعطل فيها لا يقطع بقية المآخذ). «مشتركة» تضعه على دوائر المآخذ العامة كما كان. ويُحسب في الطلب الأقصى دائرة مآخذ`,
  'IET On-Site Guide, Appendix A, Table A2 (household), cooking appliances: 10 A + 30 % of the full load in excess of 10 A (the +5 A for a socket in the cooker unit is not applied, as in B)':
    `${IET_A2}، أجهزة الطبخ: 10 A + 30 ٪ من الحمل الكامل الزائد على 10 A (لا تُضاف 5 A لمقبس وحدة الطباخ، كما في ${OLD})`,
  'IET On-Site Guide, Appendix A, Table A2 (household), instantaneous water heaters: 100 % of the largest + 100 % of the second + 25 % of the rest. B applied this to all heaters':
    `${IET_A2}، سخّانات الماء الفورية: 100 ٪ من الأكبر + 100 ٪ من الثاني + 25 ٪ من الباقي. ${OLD} طبّقت هذا على كل السخّانات`,
  'IET On-Site Guide, Appendix A, Table A2 (household), thermostatically controlled water heaters: 100 % of full load (no diversity)':
    `${IET_A2}، سخّانات الماء ذات الثرموستات: 100 ٪ من الحمل الكامل (بلا معامل تباين)`,
  'IET On-Site Guide (BS 7671:2018), Appendix H, Table H2.1 (final circuits using BS 1363 socket-outlets): a 20 A radial in 2.5 mm² serves at most 50 m² of floor area':
    'IET On-Site Guide (BS 7671:2018)، الملحق H، الجدول H2.1 (الدوائر النهائية بمقابس BS 1363): الدائرة الشعاعية 20 A بمقطع 2.5 mm² تخدم 50 m² من الأرضية على الأكثر',
  'BS 7671:2018 Table 4D1A (single-core 70 °C thermoplastic insulated cables, copper, two cables single-phase a.c., ambient 30 °C; columns for reference methods A, B, C) and Table 4D1B (voltage drop, mV/A/m); copied from B':
    `BS 7671:2018، الجدول 4D1A (كابلات أحادية القلب معزولة بلدائن حرارية 70 °C، نحاس، كابلان لتيار متناوب أحادي الطور، حرارة محيطة 30 °C؛ أعمدة لطرق التمديد المرجعية A وB وC) والجدول 4D1B (هبوط الجهد، mV/A/m)؛ ${FROM_OLD}`,
  'B default installation method: B = enclosed in conduit on/in a wall (BS 7671 Appendix 4 reference methods)':
    `طريقة التمديد الافتراضية في ${OLD}: B = داخل أنبوب على الجدار أو فيه (طرق التمديد المرجعية في BS 7671، الملحق 4)`,
  'BS 7671:2018 Appendix 4, Table 4Ab (installations supplied from a public LV network: lighting 3 %, other uses 5 %)':
    'BS 7671:2018، الملحق 4، الجدول 4Ab (التركيبات المغذّاة من شبكة LV عامة: الإنارة 3 ٪، والاستعمالات الأخرى 5 ٪)',
  'B: voltage drop is computed with the breaker rating In (not the design current Ib) over the length to the farthest point, i.e. the whole load at the end — conservative':
    `${OLD}: يُحسب هبوط الجهد بمقاس القاطع In (لا بالتيار التصميمي Ib) على الطول حتى أبعد نقطة، أي كأن الحمل كله في النهاية — تقدير متحفّظ`,
  'v3: cable ambient in walls/roof spaces, estimate (summer in Iraq and the Gulf; not measured). BS 7671 tables are for 30 °C':
    `${NOW}: حرارة محيط الكابلات داخل الجدران وفراغات السقف، تقدير (صيف العراق والخليج؛ غير مقيسة). جداول BS 7671 معدّة لـ 30 °C`,
  'BS 7671:2018 Table 4B1, rating factor for ambient air temperatures other than 30 °C, column "70 °C thermoplastic" insulation. Between rows v3 takes the next HIGHER temperature (conservative)':
    `BS 7671:2018، الجدول 4B1، معامل التصحيح لدرجات حرارة الهواء المحيط غير 30 °C، عمود العزل «لدائن حرارية 70 °C». بين الصفوف تأخذ ${NOW} درجة الحرارة الأعلى التالية (تحفّظًا)`,
  'v3: number of circuits grouped together along the route. Default 1 assumes each circuit runs in its own conduit/route. Where several circuits share a conduit (often near the board) set the number':
    `${NOW}: عدد الدوائر المجمّعة معًا على المسار. القيمة الافتراضية 1 تفترض أن كل دائرة تمر في أنبوبها/مسارها الخاص. حيث تشترك عدة دوائر في أنبوب واحد (غالبًا قرب اللوحة) أدخل العدد`,
  'BS 7671:2018 Table 4C1, rating factors for one circuit or one multicore cable or for a group of circuits, row 1 "bunched in air, on a surface, embedded or enclosed". Between columns v3 takes the next LARGER number of circuits (conservative)':
    `BS 7671:2018، الجدول 4C1، معاملات التصحيح لدائرة واحدة أو كابل متعدد القلوب أو لمجموعة دوائر، الصف 1 «مجمّعة في الهواء، على سطح، مدفونة أو داخل غلاف». بين الأعمدة تأخذ ${NOW} العدد الأكبر التالي من الدوائر (تحفّظًا)`,
  'B v2.8 default, "common design value" (no code is mandatory for houses); estimate': B28,
  'B v2.8 default, "common design value" (no code is mandatory for houses); estimate (B "hall")': B28 + ' (فئة «الصالة» في تلك الأداة)',
  'B v2.8 default, "common design value" (no code is mandatory for houses); estimate (B "room"; v3 also uses it for kind "office" — no office row)':
    B28 + ` (فئة «الغرفة» في تلك الأداة؛ و${NOW} تستعملها أيضًا لنوع «المكتب» — لا صف للمكتب)`,
  'B v2.8 default, "common design value" (no code is mandatory for houses); estimate (outdoor lighting); v3 also uses it for type "open" spaces':
    B28 + ` (الإنارة الخارجية)؛ و${NOW} تستعملها أيضًا للفراغات من نوع «مفتوح»`,
  'B v2.8 default, "common design value" (no code is mandatory for houses); estimate for general light; B cites licht.de licht.wissen 14 p. 28 (≥ 500 lx on the worktop) for the task strip, not for this value':
    B28 + ` للإنارة العامة؛ تستشهد تلك الأداة بـ licht.de licht.wissen 14 ص 28 (≥ 500 lx على سطح العمل) لشريط إنارة العمل، لا لهذه القيمة`,
  'EN 12464-1 (lighting of indoor work places), table "Traffic zones inside buildings": corridors and circulation areas 100 lx (as cited by B). A workplace standard borrowed for a house':
    `EN 12464-1 (إنارة أماكن العمل الداخلية)، جدول «مناطق الحركة داخل المباني»: الممرات ومناطق الحركة 100 lx (كما تستشهد بها ${OLD}). مواصفة لأماكن العمل مستعارة لبيت`,
  'EN 12464-1, table "Traffic zones inside buildings", stairs (as cited by B)': `${EN12464}، الدرج (كما تستشهد بها ${OLD})`,
  'EN 12464-1, table "Traffic zones inside buildings": circulation areas 100 lx (as cited by B)': `${EN12464}: مناطق الحركة 100 lx (كما تستشهد بها ${OLD})`,
  'licht.de, licht.wissen 14 "Living better with light", p. 34: ≥ 300 lx in the bathroom (as cited by B; publication not re-read here)':
    `licht.de، licht.wissen 14 «العيش أفضل مع الضوء»، ص 34: ≥ 300 lx في الحمام (كما تستشهد بها ${OLD}؛ لم تُراجع النشرة هنا)`,
  'B default LED efficacy; catalogue value': `الكفاءة الضوئية الافتراضية لـ LED في ${OLD}؛ قيمة من الكتالوج`,
  'B default maintenance factor': `معامل الصيانة الافتراضي في ${OLD}`,
  'B default utilisation factor for downlights in a light-coloured room (lumen method, e.g. SLL Code for Lighting); depends on room index and reflectances':
    `معامل الاستفادة الافتراضي للسبوتات في غرفة فاتحة اللون في ${OLD} (طريقة اللومن، مثلًا SLL Code for Lighting)؛ يعتمد على دليل الغرفة والانعكاسات`,
  'B default utilisation factor for indirect (cove) light': `معامل الاستفادة الافتراضي للإنارة غير المباشرة (الكرنيش) في ${OLD}`,
  'B default lumens of one downlight; take it from the catalogue of the fitting you buy': `لومنات السبوت الواحد الافتراضية في ${OLD}؛ خذها من كتالوج الوحدة التي تشتريها`,
  'B default for a common 2835 LED strip; catalogue value': `القيمة الافتراضية في ${OLD} لشريط LED شائع من نوع 2835؛ قيمة من الكتالوج`,
  'B: the gypsum cove runs this far in from the walls': `${OLD}: يبعد الكرنيش الجبسي هذه المسافة عن الجدران`,
  'B: a cove narrower than this falls back to downlights only': `${OLD}: الكرنيش الأضيق من هذا يُستبدل بسبوتات فقط`,
  'B STYLE_DEFAULTS: spot = downlights; line = LED strip in a gypsum cove; mixed = strip + downlights for what the strip lacks':
    `${OLD}، STYLE_DEFAULTS: نقطي = سبوتات سقفية؛ خطي = شريط LED في كرنيش جبسي؛ مختلط = شريط + سبوتات لما ينقص الشريط`,
  'B CCT_RULES (colour temperature advice)': `${OLD}، CCT_RULES (نصائح حرارة لون الضوء)`,
  'B generateElectrical placement constants (where points go on the plan; heights above floor). Not measured quantities':
    `ثوابت التوزيع في ${OLD} (generateElectrical): أين توضع النقاط على المخطط وارتفاعاتها عن الأرضية. ليست كميات مقيسة`,

  'v3 points: height of the centre of each point above the finished floor. Common practice, not a code requirement; local practice and the electrician decide':
    'توزيع النقاط: ارتفاع مركز كل نقطة عن الأرضية النهائية. عُرف شائع وليس شرطاً في كود؛ العرف المحلي والكهربائي يقرران',
  'v3 points: a point stays this far from a corner and from a door or window frame; bedside points this far beside the bed; the data point this far beside the TV socket; worktop sockets this far either side of the hob centre; nothing low behind a bed head or a worktop below these heights':
    'توزيع النقاط: تبعد النقطة هذه المسافة عن الزاوية وعن إطار الباب أو الشباك؛ نقاط جانب السرير هذه المسافة عن السرير؛ نقطة البيانات هذه المسافة عن فيش التلفاز؛ أفياش سطح المطبخ هذه المسافة على جانبي مركز الطباخ؛ ولا نقطة خلف رأس السرير أو سطح المطبخ تحت هذين الارتفاعين',
  'v3 points: point types allowed under a window (below its sill); every other point keeps out of the whole height of a window':
    'توزيع النقاط: أنواع النقاط المسموحة تحت الشباك (تحت جلسته)؛ وكل نقطة أخرى تبتعد عن الشباك بكامل ارتفاعه',
  "BS 7671:2018 Section 701: zone 1 above the shower tray up to 2.25 m (701.32.3), zone 2 0.6 m beyond zone 1 (701.32.4); socket-outlets at least 3 m from the zone 1 boundary, shaver supply units excepted (701.512.3). The shower tray is the tool's proposal and can be moved":
    'BS 7671:2018 القسم 701: المنطقة 1 فوق حوض الدش حتى 2.25 م (701.32.3)، والمنطقة 2 بعرض 0.6 م بعد المنطقة 1 (701.32.4)؛ الأفياش على بعد 3 م على الأقل من حد المنطقة 1 عدا وحدة ماكينة الحلاقة (701.512.3). حوض الدش اقتراح من الأداة ويمكن تحريكه',
  'v3 points: sizes of the furniture the tool proposes (bed, bedside table, TV, wardrobe, worktop, shower tray) to place the points around them, and the size of the distribution board on its wall. Typical sizes; move or resize to your own':
    'توزيع النقاط: مقاسات الأثاث الذي تقترحه الأداة (سرير، كومودينو، تلفاز، دولاب، سطح مطبخ، حوض دش) لتوضع النقاط حوله، ومقاس لوحة التوزيع على حائطها. مقاسات شائعة؛ حرّكها أو غيّرها لتناسبك',

  // ---------- user inputs (input() rows) ----------
  'your plan / your choice': 'مخططك / اختيارك',
  'your choice': 'اختيارك',
};

const num = '(-?\\d+(?:\\.\\d+)?)';
/** Ordered rules for composed strings: [regex, (match, sub) → Arabic]. `sub(x)` translates a variable part that is itself
 *  a known source (falls back to the English part). */
const RULES = [
  // design conditions of a city: a fixed prefix + the city's citation
  [/^cooling 0\.4 % dry bulb: (.*)$/s, (m, sub) => 'درجة الحرارة الجافة 0.4 ٪ للتبريد: ' + sub(m[1])],
  [/^mean daily dry-bulb range of the hottest month: (.*)$/s, (m, sub) => 'متوسط المدى اليومي لدرجة الحرارة الجافة في أحرّ شهر: ' + sub(m[1])],
  [/^mean coincident wet bulb \(MCWB\) of the 0\.4 % dry bulb: (.*)$/s, (m, sub) => 'متوسط درجة الحرارة الرطبة المتزامنة (MCWB) مع الجافة 0.4 ٪: ' + sub(m[1])],
  // the user's own design value, with the city's value and its citation
  [new RegExp(`^your value for this project \\((cooling design dry bulb|daily range|coincident wet bulb); the city's value is ${num} (\\S+): (.*)\\)$`, 's'),
    (m, sub) => `قيمتك لهذا المشروع (${{ 'cooling design dry bulb': 'درجة الحرارة الجافة التصميمية للتبريد', 'daily range': 'المدى اليومي', 'coincident wet bulb': 'درجة الحرارة الرطبة المتزامنة' }[m[1]]}؛ قيمة المدينة ${m[2]} ${m[3]}: ${sub(m[4])})`],
  // the ASHRAE station citation of a city (cities.js citySources), with its verify / estimate tail
  [new RegExp(`^ASHRAE Handbook—Fundamentals (\\d{4}), ch\\. (\\d+) \\(climatic design conditions\\), station (.+?) \\(WMO (\\d+), grade (\\w), ([\\d–-]+), elevation ${num} m\\), ${num} km from the city point; read ([\\d-]+) from ashrae-meteo\\.info \\(independent viewer of the ASHRAE tables, not the printed Handbook\\)(?:\\. (.*))?$`, 's'),
    (m, sub) => `${HB} ${m[1]}، الفصل ${m[2]} (ظروف التصميم المناخية)، المحطة ${m[3]} (WMO ${m[4]}، الدرجة ${m[5]}، ${m[6]}، الارتفاع ${m[7]} m)، على بعد ${m[8]} km من نقطة المدينة؛ قُرئت في ${m[9]} من ashrae-meteo.info (موقع مستقل يعرض جداول ASHRAE، لا الكتاب المطبوع)` + (m[10] ? '. ' + sub(m[10]) : '')],
  [/^Paid standard read through a third-party viewer: check against the printed table$/, () => 'مواصفة مدفوعة قُرئت عبر موقع عرض لطرف ثالث: تُراجَع مقابل الجدول المطبوع'],
  [/^Estimate: (.*)$/s, (m, sub) => 'تقدير: ' + m[1].split(/; (?=station |the city )/).map(sub).join('؛ ')],
  [new RegExp(`^station ${num} km away \\(rule: within ${num} km\\)$`), (m) => `المحطة على بعد ${m[1]} km (القاعدة: ضمن ${m[2]} km)`],
  [/^the city has no elevation in Wikidata, so the height difference to the station could not be checked$/, () => 'ليس للمدينة ارتفاع في Wikidata، فتعذّر فحص فرق الارتفاع عن المحطة'],
  [new RegExp(`^station ${num} m (lower|higher) than the city \\(Wikidata elevation ${num} m; rule: within ${num} m\\)$`),
    (m) => `المحطة ${m[2] === 'lower' ? 'أخفض' : 'أعلى'} من المدينة بـ ${m[1]} m (ارتفاع المدينة في Wikidata ${m[3]} m؛ القاعدة: ضمن ${m[4]} m)`],
  // position and time zone of a city
  [new RegExp(`^Wikidata (Q\\d+) coordinate location \\(P625\\) ${num}, ${num}, read ([\\d-]+); stored value within 0\\.01° \\(about 1 km\\) of it$`),
    (m) => `Wikidata ${m[1]}، خاصية الموقع الجغرافي (P625): ${m[2]}، ${m[3]}، قُرئت في ${m[4]}؛ القيمة المخزّنة ضمن 0.01° (نحو 1 km) منها`],
  [/^IANA time zone database (\w+), zone ([\w/]+): UTC\+(\d+), no daylight saving( \(abolished in 2008; last rule 1991–2007\))?$/,
    (m) => `قاعدة بيانات المناطق الزمنية IANA (الإصدار ${m[1]})، المنطقة ${m[2]}: UTC+${m[3]}، بلا توقيت صيفي${m[4] ? ' (أُلغي سنة 2008؛ آخر قاعدة 1991–2007)' : ''}`],
  // PVGIS monthly irradiation of a city (calc/pv.js monthlyPSH)
  [/^PVGIS ([\d.]+) \(European Commission Joint Research Centre\), non-interactive API, tool MRcalc; (\S+) (\d{4})–(\d{4}); retrieved ([\d-]+)$/,
    (m) => `PVGIS ${m[1]} (مركز البحوث المشترك التابع للمفوضية الأوروبية)، واجهة API غير تفاعلية، الخدمة MRcalc؛ قاعدة البيانات ${m[2]} للأعوام ${m[3]}–${m[4]}؛ جُلبت في ${m[5]}`],
  // a registry value the user changed (registry.js use()); the default is a number
  [/^changed by the user \(default (.*)\)$/s, (m) => `غيّرها المستخدم (القيمة الافتراضية ${m[1]})`],
  [/^your price \((project\.prices\.[\w.]+)\)$/, (m) => `سعرك (${m[1]})`],
  // the slab of the chosen roof (results/quantities.js)
  [/^thickness of the concrete layer of the roof construction "(\w+)" \((\d+(?:\.\d+)?) cm\), used for every slab and for the storey height; A used 10 cm$/,
    (m) => `سماكة الطبقة الخرسانية في تركيب السقف «${(CONSTRUCTIONS[m[1]] && CONSTRUCTIONS[m[1]].name) || m[1]}» (${m[2]} cm)، وتُستعمل لكل بلاطة ولارتفاع الطابق؛ ${OLD} استعملت 10 cm`],
  // material property citations S1 (Iraqi measurements): "S1 Table 1 p.40 <Arabic material name>"
  [/^S1 Table (\d+) p\.(\d+)(?: ([^A-Za-z]*))?$/, (m) => `S1، الجدول ${m[1]}، ص ${m[2]}` + (m[3] ? ': ' + m[3] : '')],
];

function tx(s) {
  if (Object.prototype.hasOwnProperty.call(EXACT, s)) return EXACT[s];
  const sub = (x) => tx(x) ?? x;
  for (const [re, fn] of RULES) { const m = re.exec(s); if (m) return fn(m, sub); }
  return null;
}

/** The source of a value row in the reader's language ('ar' or 'en'). Unknown text is returned unchanged. */
export function sourceText(source, lang) {
  const s = source == null ? '' : String(source);
  if (lang !== 'ar' || !s) return s;
  return tx(s) ?? s;
}

// Phase 6b: what reaches the screen names no registry key and no project file. A key inside a source text (a row that
// refers to another value) becomes that value's name; a file path in brackets goes. The registry text keeps both.
let KEY_RE = null;
const keyRe = () => KEY_RE || (KEY_RE = new RegExp('(^|[^\\w.])(' + Object.keys(REGISTRY).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\w.])', 'g'));
/** The source text as the page shows it: in the page language, keys named, paths removed. t: the page's word function. */
export function sourceShown(source, lang, t) {
  return sourceText(source, lang)
    .replace(/\s*\((?:src|docs|tests)\/[^)]*\)/g, '')
    .replace(keyRe(), (m, pre, k) => pre + (asmName(k, t) || k));
}
