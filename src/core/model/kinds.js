// Room `type` and `kind` vocabulary of schema v4, and how A's `use` and B's `kind` map onto it (plan §2.2).
export const TYPES = ['room', 'stairs', 'shaft', 'open', 'terrace', 'void'];
export const KINDS = ['bed', 'living', 'majlis', 'dining', 'kitchen', 'office', 'bath', 'corridor', 'lobby', 'service', 'garage', 'stairs', 'pool', 'deck', 'lawn', 'planting', 'other'];
/** Kinds of an open space outside (Model and drawings): a pool and a timber deck, a lawn and a raised planting bed; the
 *  3D shows water, boards, grass, and soil with shrubs. */
/** Kinds an open space (type open) may carry: what the 3D draws on it. */
export const OPEN_SPACE_KINDS = ['pool', 'deck', 'lawn', 'planting'];
export const OUTDOOR_KINDS = ['pool', 'deck', 'garage', 'lawn', 'planting'];

/** Room roles (v3): refine a kind for the plan-check and electrical rules that B keyed on Arabic names. Stored in the
 *  project (editable), so no rule reads the room name any more. Name matching happens once, at import of A/B files. */
export const ROLES = ['master', 'sitting', 'guestWC', 'maid', 'storage'];
export const ROLE_KINDS = { master: ['bed'], sitting: ['living', 'majlis'], guestWC: ['bath'], maid: ['service'], storage: ['service'] };

/** Role guess from an A/B room name (B's own name tests), only where the kind allows the role. */
export function guessRoleFromName(name, kind) {
  name = String(name || '');
  if (kind === 'bed' && /رئيس/.test(name)) return 'master';
  if ((kind === 'living' || kind === 'majlis') && /جلوس|جلسة/.test(name)) return 'sitting';
  if (kind === 'bath' && /ضيوف|مجلس/.test(name)) return 'guestWC';
  if (kind === 'service' && /خادم|سائق/.test(name)) return 'maid';
  if (kind === 'service' && /غسيل|مخزن|مغاسل|لوندري|مستودع|ملابس|خزانة/.test(name)) return 'storage';
  return null;
}

export const FROM_A_USE = { bed: 'bed', living: 'living', guest: 'majlis', kitchen: 'kitchen', office: 'office', bath: 'bath', corridor: 'corridor', storage: 'service' };
export const FROM_B_KIND = { bed: 'bed', bath: 'bath', kitchen: 'kitchen', hall: 'living', dining: 'dining', majlis: 'majlis', lobby: 'lobby', corridor: 'corridor', service: 'service', garage: 'garage', stairs: 'stairs', office: 'office', pool: 'pool', deck: 'deck', lawn: 'lawn', planting: 'planting' };

/** Name → kind guess, used only when a room has no use/kind. Based on A `guessUse`, with one v3 change: baths are
 *  tested first, because A's order read «حمام ضيوف» (guest bath) as majlis and «حمام غرفة النوم» (en-suite) as bedroom. */
export function guessKindFromName(name) {
  name = String(name || '');
  if (/حمام|WC|مرحاض|تواليت|bath|toilet/i.test(name)) return 'bath';
  if (/نوم|bed/i.test(name)) return 'bed';
  if (/مطبخ|kitchen/i.test(name)) return 'kitchen';
  if (/استقبال|ضيوف|مجلس|ديوان|guest|majlis/i.test(name)) return 'majlis';
  if (/مدخل|lobby/i.test(name)) return 'lobby';
  if (/ممر|موزع|موزّع|corridor/i.test(name)) return 'corridor';
  if (/مخزن|غسيل|خدمة|ملابس|store|laundry|dressing/i.test(name)) return 'service';
  if (/كراج|مظلة سيارة|موقف سيارة|garage|carport|car shade/i.test(name)) return 'garage';
  if (/مسبح|حوض سباحة|pool/i.test(name)) return 'pool';
  if (/تراس خشبي|أرضية خشبية|ديك|deck/i.test(name)) return 'deck';
  if (/حوض زراعة|أحواض زراعة|planter|planting bed/i.test(name)) return 'planting';
  if (/ثيل|عشب|lawn|grass/i.test(name)) return 'lawn';
  if (/طعام|dining/i.test(name)) return 'dining';
  if (/مكتب|office|study/i.test(name)) return 'office';
  if (/صالة|معيشة|هول|جلوس|living|hall/i.test(name)) return 'living';
  return 'other';
}
