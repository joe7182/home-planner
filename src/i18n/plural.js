// Arabic number grammar in one place (Phase 6b). Arabic chooses the noun form by the count (Intl.PluralRules 'ar'):
//   1 → singular, 2 → dual, 3–10 → plural, 11–99 → singular, 100, 101, 102… → singular (other).
// Sentences use the words for 1 and 2 («غرفة واحدة», «غرفتان»); numbers shown as figures (a result, a table cell)
// keep the figure: 1 → «1 غرفة», 2–10 → «2 غرف» … «10 غرف», 11+ → «11 غرفة» (common practice in Arabic interfaces).
// The number always comes before the noun.
const PR_AR = new Intl.PluralRules('ar');
const PR_EN = new Intl.PluralRules('en');

/** Nouns: Arabic [singular, plural, "one" word, "two" word] and English [singular, plural]. */
export const NOUNS = {
  room: { ar: ['غرفة', 'غرف', 'غرفة واحدة', 'غرفتان'], en: ['room', 'rooms'] },
  bedroom: { ar: ['غرفة نوم', 'غرف نوم', 'غرفة نوم واحدة', 'غرفتا نوم'], en: ['bedroom', 'bedrooms'] },
  ensuite: { ar: ['حمام ملحق', 'حمامات ملحقة', 'حمام ملحق واحد', 'حمامان ملحقان'], en: ['en-suite bathroom', 'en-suite bathrooms'] },
  opening: { ar: ['فتحة', 'فتحات', 'فتحة واحدة', 'فتحتان'], en: ['opening', 'openings'] },
  door: { ar: ['باب', 'أبواب', 'باب واحد', 'بابان'], en: ['door', 'doors'] },
  window: { ar: ['شباك', 'شبابيك', 'شباك واحد', 'شباكان'], en: ['window', 'windows'] },
  floor: { ar: ['دور', 'أدوار', 'دور واحد', 'دوران'], en: ['floor', 'floors'] },
  circuit: { ar: ['دائرة', 'دوائر', 'دائرة واحدة', 'دائرتان'], en: ['circuit', 'circuits'] },
  board: { ar: ['لوحة', 'لوحات', 'لوحة واحدة', 'لوحتان'], en: ['board', 'boards'] },
  downlight: { ar: ['سبوت', 'سبوتات', 'سبوت واحد', 'سبوتان'], en: ['downlight', 'downlights'] },
  check: { ar: ['فحص', 'فحوص', 'فحص واحد', 'فحصان'], en: ['check', 'checks'] },
  warning: { ar: ['تنبيه', 'تنبيهات', 'تنبيه واحد', 'تنبيهان'], en: ['warning', 'warnings'] },
  note: { ar: ['ملاحظة', 'ملاحظات', 'ملاحظة واحدة', 'ملاحظتان'], en: ['note', 'notes'] },
  hour: { ar: ['ساعة', 'ساعات', 'ساعة واحدة', 'ساعتان'], en: ['hour', 'hours'] },
  item: { ar: ['عنصر', 'عناصر', 'عنصر واحد', 'عنصران'], en: ['item', 'items'] },
  point: { ar: ['نقطة', 'نقاط', 'نقطة واحدة', 'نقطتان'], en: ['point', 'points'] },
  ac: { ar: ['مكيّف', 'مكيّفات', 'مكيّف واحد', 'مكيّفان'], en: ['AC', 'ACs'] },
  value: { ar: ['قيمة', 'قيم', 'قيمة واحدة', 'قيمتان'], en: ['value', 'values'] },
  panel: { ar: ['لوح', 'ألواح', 'لوح واحد', 'لوحان'], en: ['panel', 'panels'] },
  battery: { ar: ['بطارية', 'بطاريات', 'بطارية واحدة', 'بطاريتان'], en: ['battery', 'batteries'] },
  socket: { ar: ['مأخذ', 'مآخذ', 'مأخذ واحد', 'مأخذان'], en: ['socket', 'sockets'] },
  piece: { ar: ['قطعة', 'قطع', 'قطعة واحدة', 'قطعتان'], en: ['piece', 'pieces'] },
  bag: { ar: ['كيس', 'أكياس', 'كيس واحد', 'كيسان'], en: ['bag', 'bags'] },
};

/** The noun form for a count, without the number: Arabic 'sg' or 'pl' (figures), English 'sg' or 'pl'. */
export function nounFor(n, noun, lang = 'ar') {
  const N = NOUNS[noun]; if (!N) throw new Error('no noun ' + noun);
  if (lang === 'en') return N.en[PR_EN.select(n) === 'one' ? 0 : 1];
  const c = PR_AR.select(n);
  return N.ar[c === 'two' || c === 'few' ? 1 : 0];
}

/**
 * A count with its noun, number first. @param n the count @param noun a key of NOUNS @param lang 'ar'|'en'
 * @param o.words true in a sentence: Arabic 1 and 2 as words («غرفتان») @param o.fmt number → text (default String)
 */
export function count(n, noun, lang = 'ar', o = {}) {
  const N = NOUNS[noun]; if (!N) throw new Error('no noun ' + noun);
  const fmt = o.fmt || String;
  if (lang === 'ar' && o.words && Number.isInteger(n)) { const c = PR_AR.select(n); if (c === 'one') return N.ar[2]; if (c === 'two') return N.ar[3]; }
  return `${fmt(n)} ${nounFor(n, noun, lang)}`;
}
export const countAr = (n, noun, o) => count(n, noun, 'ar', o);
export const countEn = (n, noun, o) => count(n, noun, 'en', o);
