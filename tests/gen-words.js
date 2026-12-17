// Wording of the automatic plan drawing, which is switched off in the release (src/app/features.js): none of it may
// reach a screen, the report or an export (tests/unit/generator-off.test.js, tests/build/start.test.js).
// generator wording, in both languages (not the neighbourhood power generator of the amperes tab: «مولدة» / "generator")
export const GEN_WORDS = [/الرسم التلقائي/, /ارسم المخطط/, /ثلاثة أسئلة/, /الأسئلة الثلاثة/, /مخطط أوّلي/, /المخطط التلقائي/, /مولَّد/, /للمولّد/, /رسم المخطط من الأجوبة/,
  /auto[ -]?layout/i, /draw the plan/i, /three questions/i, /generated plan/i, /plan generator/i, /generator (rules|grid|wall)/i, /large plots/i, /first plan of your house/i];
export const genWordsIn = (text) => GEN_WORDS.filter((re) => re.test(text)).map(String);
