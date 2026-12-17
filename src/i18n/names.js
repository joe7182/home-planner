// Room and floor names the plan generator makes (B's Arabic names, which its own rules read; see generator.js NAME
// RULES), translated for English. Used (1) by the English dictionary when a generator warning names a room or floor,
// and (2) when a plan is generated while the app is in English, so the new rooms get English names. Names a user typed
// are never changed: only exact generator names (and the patterns below) are translated.
const EXACT = {
  'الأرضي': 'Ground floor', 'الأول': 'First floor', 'الثاني': 'Second floor', 'الثالث': 'Third floor', 'الرابع': 'Fourth floor', 'الخامس': 'Fifth floor',
  'غرفة نوم رئيسية': 'Master bedroom', 'حمام': 'Bathroom', 'حمام ضيوف': 'Guest WC', 'حمام ملحق': 'En-suite bath', 'مطبخ': 'Kitchen',
  'مطبخ تحضيري': 'Prep kitchen', 'صالة عائلية': 'Family hall', 'هول': 'Hall', 'جلوس': 'Sitting room', 'طعام': 'Dining', 'مجلس': 'Majlis',
  'غرفة ضيوف': 'Guest room', 'مدخل': 'Entrance', 'غرفة خادمة': 'Maid room', 'غرفة سائق': 'Driver room', 'غسيل': 'Laundry', 'درج': 'Stairs',
  'حديقة داخلية': 'Inner garden', 'منور': 'Light well', 'كراج': 'Garage', 'مجلس نساء': "Women's majlis", 'حمام مجلس النساء': "Women's majlis WC",
  'مجلس رجال': "Men's majlis", 'حمام المجلس': 'Majlis WC', 'صالة عائلية وطعام': 'Family hall and dining', 'حمام الخادمة': 'Maid bath', 'ممر': 'Corridor',
  'حديقة خلفية': 'Back garden', 'حوش خلفي': 'Back yard', 'تراس خلفي': 'Back terrace', 'حمام مشترك': 'Shared bathroom', 'غسيل ومخزن': 'Laundry and store',
  'مطبخ صغير وغسيل': 'Kitchenette and laundry', 'فراغ مزدوج': 'Double-height void', 'تراس أمامي': 'Front terrace', 'ممر أمامي': 'Front corridor',
  'حديقة داخلية (منور)': 'Inner garden (light well)', 'كراج مسقف': 'Covered carport', 'مغاسل': 'Wash basins', 'مخزن': 'Store',
  'مكتب': 'Office', 'غرفة نوم ضيوف': 'Guest bedroom', 'حمام غرفة نوم ضيوف': 'Guest bedroom bath', 'منور 2': 'Light well 2', 'ممر خدمة خلفي': 'Back service strip', 'تراس': 'Terrace',
  'خزانة خلف الدرج': 'Closet behind the stairs', 'خزانة خلف الدرج 2': 'Closet behind the stairs 2',
};
const PATTERNS = [
  [/^غرفة نوم (\d+)$/, (m) => `Bedroom ${m[1]}`],
  [/^الدور (\d+)$/, (m) => `Floor ${m[1]}`],
  [/^(.+) · ملابس$/, (m) => `${enName(m[1])} · dressing`],
  [/^(.+) · خلف الدرج( 2)?$/, (m) => `${enName(m[1])} · behind the stairs${m[2] || ''}`],
  [/^(.+) \((\d+)\)$/, (m) => `${enName(m[1])} (${m[2]})`],
  [/^حمام (.+)$/, (m) => `${enName(m[1])} bath`],
];

/** English for a generator name; any other name is returned unchanged (it is the user's). */
export function enName(name) {
  const s = String(name ?? ''); if (EXACT[s]) return EXACT[s];
  for (const [re, f] of PATTERNS) { const m = s.match(re); if (m && (re.source !== '^حمام (.+)$' || EXACT[m[1]] || /^غرفة نوم/.test(m[1]))) return f(m); }
  return s;
}
/** Names in the language: Arabic is the generator's own; English translates known generator names. */
export const nameIn = (lang) => (lang === 'en' ? enName : (n) => String(n ?? ''));

/** Give the rooms and floors of a just-generated project English names (only names the generator made). */
export function localizeGenerated(project, lang) {
  if (lang !== 'en') return project;
  const N = nameIn(lang);
  return { ...project, floors: project.floors.map((f) => ({ ...f, name: N(f.name), rooms: f.rooms.map((r) => (r.name != null ? { ...r, name: N(r.name) } : r)) })) };
}
