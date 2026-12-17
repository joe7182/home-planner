// The look of the app (Phase 4b): skin (D2 «الحوش», the default and product identity; D1 «ورقة الرسم», the drafting
// look) and theme (light, dark, or as the device). Kept in this browser, apart from the project, the mode and the
// language. Rules (reviewer, Phase 4b):
//   - with no explicit choice, simple mode shows D2 and engineer mode suggests D1 (the first time a hint says so);
//   - once the user picks a skin, it sticks for both modes;
//   - the theme follows the device until the user picks light or dark.
// Only <html data-skin data-theme> changes; every colour, radius and type size comes from src/ui/theme/tokens.css.
export const SKINS = ['d2', 'd1'];
export const THEMES = ['system', 'light', 'dark'];
const SKIN_KEY = 'hp.skin', THEME_KEY = 'hp.theme', HINT_KEY = 'hp.skinHint';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window: works for this visit */ } };

/** The skin shown for a mode when the user has not chosen one. */
export const defaultSkin = (mode) => (mode === 'engineer' ? 'd1' : 'd2');

/**
 * @param {{ doc?: Document, mode: () => string }} o
 * @returns {{ skin(), theme(), chosenSkin(), setSkin(s), setTheme(t), apply(), suggestHint(): boolean, onChange(f) }}
 */
export function createLook({ doc = document, mode }) {
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const fns = new Set();
  const chosenSkin = () => { const v = read(SKIN_KEY); return SKINS.includes(v) ? v : null; };
  const themeChoice = () => { const v = read(THEME_KEY); return THEMES.includes(v) ? v : 'system'; };
  const look = {
    chosenSkin,
    themeChoice,
    skin: () => chosenSkin() || defaultSkin(mode()),
    theme: () => { const c = themeChoice(); return c === 'system' ? (media && media.matches ? 'dark' : 'light') : c; },
    setSkin(s) { if (!SKINS.includes(s)) return; keep(SKIN_KEY, s); look.apply(); },
    setTheme(t) { if (!THEMES.includes(t)) return; keep(THEME_KEY, t === 'system' ? null : t); look.apply(); },
    apply() {
      const el = doc.documentElement; el.dataset.skin = look.skin(); el.dataset.theme = look.theme();
      const meta = doc.querySelector('meta[name="theme-color"]');
      const bar = getComputedStyle(el).getPropertyValue('--surface').trim(); if (meta && bar) meta.setAttribute('content', bar);
      for (const f of fns) f();
    },
    /** True once: engineer mode with no chosen skin shows D1, and says how to change it. */
    suggestHint() { if (chosenSkin() || mode() !== 'engineer' || read(HINT_KEY)) return false; keep(HINT_KEY, '1'); return true; },
    onChange(f) { fns.add(f); return () => fns.delete(f); },
  };
  if (media && media.addEventListener) media.addEventListener('change', () => { if (themeChoice() === 'system') look.apply(); });
  return look;
}
