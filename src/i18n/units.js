// Units of the registry rows as the page shows them (Phase 6b: the Arabic trace showed "per input [low, high]").
// Symbols (W, m², °C, kWh, A, V …) stay as they are; a unit with words gets an Arabic form here. English: unchanged.
// tests/unit/units-ar.test.js fails on a registry unit with an English word and no entry here.
const AR = {
  min: 'دقيقة',
  'day of month': 'يوم من الشهر',
  '° → SHGC(θ)/SHGC(0)': '° ← SHGC(θ)/SHGC(0)',
  month: 'شهر',
  'K vs July design dry bulb': 'K مقارنة بحرارة التصميم في تموز',
  'fraction of daily range below the peak, hours 0–23 (A index)': 'جزء من المدى اليومي تحت الذروة، الساعات 0–23',
  'occ persons, ps/pl W per person, lw W/m², eq/eqL W, hrs AC hours': 'occ أشخاص، ps/pl واط للشخص، lw واط/م²، eq/eqL واط، hrs ساعات التكييف',
  'per input [low, high]': 'لكل مُدخل [الأدنى، الأعلى]',
  '°C / K / °C ± around the city value; km for measured neighbours': '°C / K / °C ± حول قيمة المدينة؛ كم للمحطات المقيسة المجاورة',
  '1/K above 35 °C': '1/K فوق 35 °C',
  day: 'يوم',
  'per input [better, worse]… see note': 'لكل مُدخل [الأفضل، الأسوأ]… انظر المصدر',
  'cement:sand:gravel by volume': 'سمنت:رمل:حصى بالحجم',
  'bed/master/guest/hall/kitchen/bath/wc/maid m²; bedDim/corr/stairW/wallH/setF/setS/setB/garden m; car [w,d] m': 'المساحات م²؛ الأبعاد والارتدادات م؛ الكراج [العرض، العمق] م',
  '% of room floor area': '% من مساحة أرضية الغرفة',
  'm, count': 'م، عدد',
  '× hall minimum': '× الحد الأدنى للهول',
  '× minimum area': '× أقل مساحة',
  'm² / m / × minimum area': 'م² / م / × أقل مساحة', 'm² [smallest, largest]': 'م² [أصغر، أكبر]', 'share of plot area': 'نسبة من مساحة الأرض',
  '[id, text, pattern, switchable]': '[الرقم، النص، النمط، قابلة للإيقاف]',
  'm / factors (see names)': 'م / معاملات (انظر الأسماء)',
  'spot | line | mixed': 'نقطية | خطية | مختلطة',
  'twin sockets per room': 'فيش مزدوج لكل غرفة',
  'room kinds': 'أنواع الغرف',
  'room kind: true | false': 'نوع الغرفة: نعم | لا',
  'point types': 'أنواع النقاط',
  rooms: 'غرف',
  sockets: 'أفياش',
  '[mm², Iz method A (A), Iz method B (A), Iz method C (A), mV/A/m]': '[mm²، Iz بالطريقة A (A)، Iz بالطريقة B (A)، Iz بالطريقة C (A)، mV/A/m]',
  '% of nominal voltage': '% من الجهد الاسمي',
  '[ambient °C, Ca]': '[حرارة المحيط °C، Ca]',
  circuits: 'دوائر',
  '[circuits, Cg]': '[الدوائر، Cg]',
  'm² per circuit, by breaker A': 'م² لكل دائرة، حسب أمبير القاطع',
  '× total lighting current': '× تيار الإنارة الكلي',
  '× circuit rating': '× سعة الدائرة',
  '× full load': '× الحمل الكامل',
  'storage | instantaneous': 'خزان | فوري',
  'area | circuits': 'المساحة | الدوائر',
  'basic | bedrooms | all': 'الأجهزة | غرف النوم | الكل',
  '× Σ running current of the ACs on the line': '× Σ تيار تشغيل المكيّفات على الخط',
  '× running current [low, high]': '× تيار التشغيل [الأدنى، الأعلى]',
  'per input [better, worse]': 'لكل مُدخل [الأفضل، الأسوأ]',
  'grid on (1) or off (0), hour 0–23': 'الوطنية موجودة (1) أو مقطوعة (0)، الساعة 0–23',
  'when the generator runs': 'متى تعمل المولّدة',
  'country codes': 'رموز البلدان',
  'room kinds; m': 'أنواع الغرف؛ م',
  'own | shared': 'خاصة | مشتركة',
  'how the backup is wired': 'كيف يُوصل الاحتياط',
  'A, × rest': 'A، × الباقي',
  '× rated current': '× التيار المقنن',
  'kWh per m² floor per 21 June': 'kWh لكل م² أرضية في 21 حزيران',
  '[id, W each, quantity, hours per day, % of the hours at night]': '[الرقم، واط للواحد، العدد، ساعات في اليوم، % الساعات ليلاً]',
  'kWh nominal, usable depth of discharge, V': 'kWh الاسمية، عمق التفريغ المستعمل، V',
  batteries: 'بطاريات',
  'h (from, to)': 'ساعة (من، إلى)',
  '× running power': '× قدرة التشغيل',
  '× EER': '× EER',
  count: 'عدد',
  'W/W': 'واط/واط',
  '1/K': '1/K',
  '-': '',
};

export const UNIT_AR = AR;
/** A registry unit in the page language. */
export function unitText(unit, lang) {
  if (unit == null) return '';
  if (lang !== 'ar') return unit === '-' ? '' : String(unit);
  if (Object.prototype.hasOwnProperty.call(AR, unit)) return AR[unit];
  return String(unit).replace(/\bm²/g, 'م²').replace(/\bm³/g, 'م³');
}
/** True when a unit needs words in Arabic (it has an English word of three letters or more, symbols aside). */
export const unitHasWords = (u) => /[a-z]{3,}/i.test(String(u || '').replace(/kWh|kWp|kPa|BTU|lux|lm|ach|Wp|SHGC|EER|mV/g, ''));
