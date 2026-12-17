// Words of the app shell (top bar, tabs, save status). Each UI area keeps its own dictionary file (ui-*.js) so they can
// be written in parallel; src/i18n/index.js merges them and the test checks AR and EN have the same keys.
import { countAr } from './plural.js';

export const AR = {
  'app.title': 'مخطط بيتك',
  'app.tab.plan': 'المخطط', 'app.tab.site': 'الأرض والإعدادات', 'app.tab.file': 'الملف والاستيراد', 'app.tab.results': 'النتائج',
  'app.new': 'مشروع جديد', 'app.open': 'فتح ملف…', 'app.save': 'حفظ في ملف', 'app.undo': 'تراجع', 'app.redo': 'إعادة',
  'app.savedAt': (p) => 'حُفظ في ملف ' + p.time, 'app.neverSaved': 'لم يُحفظ في ملف بعد',
  'app.update.ready': 'نسخة جديدة من الأداة جاهزة.', 'app.update.versions': (p) => `الجديدة ${p.app}، الحسابات ${p.calc}، البناء ${p.build}؛ المفتوحة الآن ${p.appNow}، الحسابات ${p.calcNow}، البناء ${p.buildNow}.`,
  'app.update.calcChanged': 'تغيّرت طريقة الحساب: قد تتغيّر بعض النتائج بعد إعادة التحميل.', 'app.update.sameCalc': 'الحسابات نفسها، فالنتائج لا تتغيّر.',
  'app.update.saveFirst': 'الحفظ التلقائي غير متاح هنا: احفظ عملك في ملف قبل إعادة التحميل.', 'app.update.reload': 'أعد التحميل الآن', 'app.update.later': 'لاحقاً',
  'app.update.chip': 'تحديث متاح', 'app.offlineReady': 'حُفظت الأداة في هذا المتصفح: تعمل الآن دون إنترنت.',
  'app.onlyBrowser': 'آخر التغييرات في هذا المتصفح فقط', 'app.short.onlyBrowser': 'في المتصفح فقط', 'app.nowhere': 'غير محفوظ في أي مكان: احفظ في ملف', 'app.short.nowhere': 'غير محفوظ', 'app.short.savedAt': (p) => 'في ملف ' + p.time, 'app.short.autosaveOn': 'نسخة في المتصفح', 'app.short.autosaveOff': 'لا حفظ تلقائي: احفظ في ملف',
  'app.autosaveOn': 'حفظ تلقائي في هذا المتصفح', 'app.autosaveOff': 'الحفظ التلقائي غير متاح هنا: احفظ في ملف',
  'app.restored': (p) => 'استُعيد آخر عمل من الحفظ التلقائي (' + p.time + '). احفظه في ملف للاحتفاظ به.',
  'app.confirmNew': 'سيُستبدل المشروع الحالي. يمكنك التراجع بعد ذلك.',
  'app.new.ask': (p) => `سيُستبدل المشروع الحالي${p.name ? ' «' + p.name + '»' : ''} (${countAr(p.rooms, 'room')}) بمشروع فارغ. يمكنك التراجع ما دامت الصفحة مفتوحة، أما بعد إعادة تحميلها فلا يعود إلا من ملف حفظته. هل تريد المتابعة؟`,
  'app.new.ok': 'نعم، مشروع جديد', 'app.new.cancel': 'إلغاء', 'app.openFailed': (p) => 'تعذّر فتح الملف: ' + p.reason,
  'app.opened': (p) => 'فُتح: ' + p.name, 'app.defaultFloor': 'الأرضي', 'app.defaultName': 'بيتي',
  'app.langSwitch': 'Switch to English', 'app.langOther': 'English', 'app.listSep': '، ',
  'app.footer': (p) => `الإصدار ${p.app} · نسخة الحسابات ${p.calc} · النتائج أولية ويجب أن يراجعها مهندس`,
  'app.refused': (p) => 'لم يُنفَّذ: ' + p.reason,
};
export const EN = {
  'app.title': 'Your House Plan',
  'app.tab.plan': 'Plan', 'app.tab.site': 'Plot & settings', 'app.tab.file': 'File & import', 'app.tab.results': 'Results',
  'app.new': 'New project', 'app.open': 'Open file…', 'app.save': 'Save to file', 'app.undo': 'Undo', 'app.redo': 'Redo',
  'app.savedAt': (p) => 'Saved to file ' + p.time, 'app.neverSaved': 'Not saved to a file yet',
  'app.update.ready': 'A new version of the tool is ready.', 'app.update.versions': (p) => `New ${p.app}, calculations ${p.calc}, build ${p.build}; open now ${p.appNow}, calculations ${p.calcNow}, build ${p.buildNow}.`,
  'app.update.calcChanged': 'The calculations changed: some results may change after the reload.', 'app.update.sameCalc': 'Same calculations, so the results do not change.',
  'app.update.saveFirst': 'Autosave is not available here: save your work to a file before reloading.', 'app.update.reload': 'Reload now', 'app.update.later': 'Later',
  'app.update.chip': 'Update available', 'app.offlineReady': 'The tool is kept in this browser: it now works offline.',
  'app.onlyBrowser': 'Latest changes only in this browser', 'app.short.onlyBrowser': 'Only in browser', 'app.nowhere': 'Not saved anywhere: save to a file', 'app.short.nowhere': 'Not saved', 'app.short.savedAt': (p) => 'In file ' + p.time, 'app.short.autosaveOn': 'Copy in browser', 'app.short.autosaveOff': 'No autosave: save a file',
  'app.autosaveOn': 'Autosave in this browser', 'app.autosaveOff': 'Autosave is not available here: save to a file',
  'app.restored': (p) => 'Your last work was restored from autosave (' + p.time + '). Save it to a file to keep it.',
  'app.confirmNew': 'The current project will be replaced. You can undo afterwards.',
  'app.new.ask': (p) => `The current project${p.name ? ' «' + p.name + '»' : ''} (${p.rooms} rooms) will be replaced by an empty one. Undo brings it back while this page stays open; after a reload only a file you saved can. Continue?`,
  'app.new.ok': 'Yes, new project', 'app.new.cancel': 'Cancel', 'app.openFailed': (p) => 'Could not open the file: ' + p.reason,
  'app.opened': (p) => 'Opened: ' + p.name, 'app.defaultFloor': 'Ground', 'app.defaultName': 'My house',
  'app.langSwitch': 'التحويل إلى العربية', 'app.langOther': 'العربية', 'app.listSep': ', ',
  'app.footer': (p) => `Version ${p.app} · calculation version ${p.calc} · results are preliminary and must be reviewed by an engineer`,
  'app.refused': (p) => 'Not done: ' + p.reason,
};
