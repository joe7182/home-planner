// Glass types, window films and inside curtains, copied from old tool A (GLASS, FILMS, CURTAINS). A calls them
// "typical published values" but names no source for any row: status 'estimate'. U = whole opening W/m²K
// (aluminium frame, approximate); SHGC at normal incidence. Names: i18n 'glass.<id>', 'film.<id>', 'curtain.<id>'.
import { dataRow } from '../assumptions/trace.js';

const SRC = 'old tool A glazing table ("typical published values", no source named)';
export const GLASS = {
  s4: { U: 5.9, shgc: 0.86, dbl: false }, s6: { U: 5.8, shgc: 0.82, dbl: false }, s10: { U: 5.6, shgc: 0.78, dbl: false },
  st6: { U: 5.8, shgc: 0.62, dbl: false }, sr6: { U: 5.4, shgc: 0.40, dbl: false },
  d6: { U: 2.8, shgc: 0.70, dbl: true }, dt: { U: 2.8, shgc: 0.50, dbl: true }, dr: { U: 2.6, shgc: 0.30, dbl: true },
  dle: { U: 1.7, shgc: 0.27, dbl: true }, dlp: { U: 1.8, shgc: 0.56, dbl: true },
};
/** Films: SHGC when applied to single clear 6 mm glass (SHGC 0.82); vlt = visible light let through, %. */
export const FILMS = {
  none: { shgc: null, vlt: null }, c70: { shgc: 0.50, vlt: 70 }, c50: { shgc: 0.42, vlt: 50 }, c35: { shgc: 0.36, vlt: 35 }, c20: { shgc: 0.31, vlt: 20 },
  d35: { shgc: 0.58, vlt: 35 }, d20: { shgc: 0.52, vlt: 20 }, d5: { shgc: 0.46, vlt: 5 }, r35: { shgc: 0.34, vlt: 35 }, r15: { shgc: 0.24, vlt: 15 },
};
/** Inside curtains: interior attenuation coefficient (fraction of the solar gain that still enters). */
export const CURTAINS = { none: 1, light: 0.85, blind: 0.75, heavy: 0.65 };

export const glassRow = (id) => { const g = GLASS[id]; return g && { U: dataRow(`glass.${id}.U`, g.U, 'W/m²K', 'estimate', SRC), shgc: dataRow(`glass.${id}.shgc`, g.shgc, '-', 'estimate', SRC) }; };
export const filmRow = (id) => { const f = FILMS[id]; return f && f.shgc != null ? dataRow(`film.${id}.shgc`, f.shgc, '- (on 6 mm clear)', 'estimate', SRC) : null; };
export const curtainRow = (id) => (id in CURTAINS ? dataRow(`curtain.${id}.iac`, CURTAINS[id], '-', id === 'none' ? 'exact' : 'estimate', id === 'none' ? 'no curtain' : SRC) : null);
