// Calculation settings of a project: what the results use, with every default stated.
// project.calc (optional; added in Phase 3a, additive, no migration needed) holds the user's construction choices:
//   {wall, roof, interior, glass, film, curtain, shutters, acUnit, masonry, mixP, plasterMm}
// The city comes from project.climate.cityId (set in the Plot tab). Missing values use CALC_DEFAULTS and are listed in
// `defaulted` so the results can say "assumed".
import { CONSTRUCTIONS, MATERIALS, SURFACE } from '../data/materials.js';
import { CITIES, DEFAULT_CITY, designRows, supplyVoltageRow } from '../data/cities.js';
import { GLASS, FILMS, CURTAINS } from '../data/glazing.js';
import { MASONRY } from '../data/masonry.js';
import { val, use } from '../assumptions/registry.js';

export const CALC_DEFAULTS = {
  wall: 'brick24', roof: 'roofTrad', interior: 'brick12int', glass: 's6', film: 'none', curtain: 'none', shutters: false,
  acUnit: 'std', masonry: 'iraq', mixP: 4, plasterMm: 12,
};
export const CHOICES = {
  wall: Object.keys(CONSTRUCTIONS).filter((k) => CONSTRUCTIONS[k].kind === 'wall'),
  roof: Object.keys(CONSTRUCTIONS).filter((k) => CONSTRUCTIONS[k].kind === 'roof'),
  interior: Object.keys(CONSTRUCTIONS).filter((k) => CONSTRUCTIONS[k].kind === 'interior'),
  glass: Object.keys(GLASS), film: Object.keys(FILMS), curtain: Object.keys(CURTAINS), acUnit: ['std', 't3', 'inv'], masonry: Object.keys(MASONRY),
};
/** Wall construction that matches a masonry system (used as the default wall when only the system is chosen). */
const WALL_OF_MASONRY = { iraq: 'brick24', red: 'brick24', gulf: 'block20', gulf15: 'block20', aac: 'thermostone20' };

/** Check project.calc (used by the validator). @returns string[] errors */
export function calcErrors(calc) {
  if (calc == null) return []; if (typeof calc !== 'object') return ['calc: object'];
  const e = [];
  for (const [k, list] of Object.entries(CHOICES)) if (calc[k] != null && !list.includes(calc[k])) e.push(`calc.${k}: one of ${list.join('|')}`);
  if (calc.shutters != null && typeof calc.shutters !== 'boolean') e.push('calc.shutters: true/false');
  if (calc.mixP != null && !(calc.mixP >= 2 && calc.mixP <= 8)) e.push('calc.mixP: 2–8');
  if (calc.plasterMm != null && !(calc.plasterMm >= 0 && calc.plasterMm <= 30)) e.push('calc.plasterMm: 0–30');
  return e;
}

/** Resolve the settings of a project. Pure. */
export function resolveSettings(project) {
  const c = project.calc || {}; const defaulted = [];
  const pick = (k, fallback = CALC_DEFAULTS[k]) => { if (c[k] != null) return c[k]; defaulted.push(k); return fallback; };
  const masonry = pick('masonry', project.site && project.site.pattern === 'gulf' ? 'gulf' : CALC_DEFAULTS.masonry);
  const s = {
    masonry, wall: pick('wall', WALL_OF_MASONRY[masonry] || CALC_DEFAULTS.wall), roof: pick('roof'), interior: pick('interior'),
    glass: pick('glass'), film: pick('film'), curtain: pick('curtain'), shutters: pick('shutters'), acUnit: pick('acUnit'), mixP: pick('mixP'), plasterMm: pick('plasterMm'),
  };
  const cityId = project.climate && CITIES[project.climate.cityId] ? project.climate.cityId : null;
  if (!cityId) defaulted.push('city');
  s.cityId = cityId || DEFAULT_CITY; s.city = { id: s.cityId, ...CITIES[s.cityId] };
  s.design = designRows(s.cityId, cityId && project.climate.design); // the user's own design values for this project win
  s.voltage = supplyVoltageRow(s.cityId, project.assumptions || {}, use); // one supply voltage for every current
  const wallC = CONSTRUCTIONS[s.wall], roofC = CONSTRUCTIONS[s.roof];
  // one slab thickness everywhere: the concrete layer of the chosen roof (quantities used A's 10 cm before Phase 3a)
  const slab = roofC.layers.find((L) => L.mat === 'concreteRC'); s.slabT = slab ? slab.d : 0.15;
  const M = MASONRY[masonry]; const wallCore = wallC.layers.reduce((a, L) => (L.d > a.d ? L : a), wallC.layers[0]);
  s.q = { ...M.q, hollowF: val('qty.hollowMortarShare', project.assumptions || {}), mixP: s.mixP, plasterT: s.plasterMm / 1000, slabT: s.slabT };
  s.warnings = [];
  if (Math.abs(wallCore.d - M.q.tExt) > 0.025) s.warnings.push({ key: 'results.wallMismatch', params: { wallCm: Math.round(wallCore.d * 100), masonryCm: Math.round(M.q.tExt * 100) } });
  if (!cityId) s.warnings.push({ key: 'results.defaultCity', params: { city: s.cityId } });
  if (wallC.layers.some((L) => MATERIALS[L.mat] && MATERIALS[L.mat].conflict)) s.warnings.push({ key: 'results.blockSpread', params: {} });
  s.defaulted = defaulted; s.surface = SURFACE;
  return s;
}
