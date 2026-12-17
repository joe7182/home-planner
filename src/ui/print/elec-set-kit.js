// What the electrical drawing set (elec-set.js, loaded on first use) is handed: the core functions it draws with and
// the words, so its own bundle imports nothing and no code is in the page twice.
import { pointsPlanSvg, elevationSvg, scheduleRows, wallPoints, wallWords, pointLabel, POINT_CODE, POINT_GROUP, ORDER, planExtent, lineInRooms } from '../../core/export/points-draw.js';
import { floorH } from '../../core/geometry/heights.js';
import { val } from '../../core/assumptions/registry.js';
import { fmt } from '../../i18n/format.js';
import { ELEC_PAPER } from '../theme/paper.js';
import { t as words } from '../../i18n/index.js';

export function elecSetKit(project) {
  return { paper: ELEC_PAPER, pointsPlanSvg, elevationSvg, scheduleRows, wallPoints, wallWords, pointLabel, POINT_CODE, POINT_GROUP, ORDER, planExtent, lineInRooms, floorH, fmt,
    zones: val('elec.bathZones', project.assumptions || {}), poolKeep: val('elec.pool.keepOut', project.assumptions || {}), outdoor: val('elec.outdoor', project.assumptions || {}),
    cableMin: val('elec.cable.practiceMin', project.assumptions || {}), vdLimit: val('elec.vdLimit', project.assumptions || {}),
    cableTable: val('elec.cableTable', project.assumptions || {}), method: val('elec.method', project.assumptions || {}), mainKinds: val('elec.light.mainKinds', project.assumptions || {}) };
}

/** The set's input: the project, its electrical results and the words of a language (and of any language, for the
 *  legend and the preliminary line, which are in both). */
export function elecSetInput(project, R, lang, o = {}) {
  return { project, X: R.electrical(), lang, dir: lang === 'ar' ? 'rtl' : 'ltr', w: (key, params) => words({ key, params }, lang), wl: (key, params, l) => words({ key, params }, l),
    date: o.date || '', version: o.version || '', name: project.meta.name || '', city: o.city || '', fonts: o.fonts || '' };
}
