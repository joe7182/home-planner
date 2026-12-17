// The words for an assumption key, so no registry key reaches the screen (Phase 6b). Registry rows have their own
// name (asm.<key>); keys made from data rows are named from their parts: city.<id>.<prop>, mat.<id>.<prop>,
// glass|film|curtain.<id>.<prop>, masonry.<id>, supply.<country>.voltage, surface.<kind>, climate.design.<prop>.
// Returns null when no name can be made (the test tests/unit/asm-names.test.js fails on any such key).
const has = (t, k) => { try { t(k); return true; } catch { return false; } };
const tr = (t, k) => (has(t, k) ? t(k) : null);

const PATTERNS = [
  [/^city\.([^.]+)\.(.+)$/, (m, t) => both(t, 'site.city.' + m[1], 'asmp.city.' + m[2])],
  [/^mat\.([^.]+)\.(.+)$/, (m, t) => both(t, 'asmp.mat.' + m[1], 'asmp.prop.' + m[2])],
  [/^glass\.([^.]+)\.(.+)$/, (m, t) => both(t, 'opt.glass.' + m[1], 'asmp.prop.' + m[2])],
  [/^film\.([^.]+)\.(.+)$/, (m, t) => both(t, 'opt.film.' + m[1], 'asmp.prop.' + m[2])],
  [/^curtain\.([^.]+)\.(.+)$/, (m, t) => both(t, 'opt.curtain.' + m[1], 'asmp.prop.' + m[2])],
  [/^masonry\.([^.]+)$/, (m, t) => tr(t, 'asmp.masonry.' + m[1]) ?? (has(t, 'opt.masonry.' + m[1]) ? t('asmp.masonryUnit', { name: t('opt.masonry.' + m[1]) }) : null)],
  [/^supply\.([^.]+)\.voltage$/, (m, t) => (has(t, 'asmp.country.' + m[1]) ? t('asmp.supplyVoltage', { country: t('asmp.country.' + m[1]) }) : null)],
  [/^surface\.([^.]+)$/, (m, t) => tr(t, 'asmp.surface.' + m[1])],
  [/^climate\.design\.([^.]+)$/, (m, t) => tr(t, 'asmp.design.' + m[1])],
];
function both(t, a, b) { const x = tr(t, a); const y = tr(t, b); return x && y ? t('asmp.join', { what: y, of: x }) : null; }

/** @returns the name of an assumption key in t's language, or null */
export function asmName(key, t) {
  const own = tr(t, 'asm.' + key); if (own) return own;
  for (const [re, fn] of PATTERNS) { const m = re.exec(key); if (m) return fn(m, t); }
  return null;
}
