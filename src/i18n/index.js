// Message rendering. Core modules return {key, params}; the words live here (Phase 4 adds the UI strings).
import { AR } from './ar.js';
import { EN } from './en.js';
import * as APP from './ui-app.js';
import * as EDITOR from './ui-editor.js';
import * as SITE from './ui-site.js';
import * as CITIES from './ui-cities.js';
import * as TRACE from './ui-trace.js';
import * as RESULTS from './ui-results.js';
import * as ENERGY from './ui-energy.js';
import * as BUILD from './ui-build.js';
import * as V3D from './ui-3d.js';
import * as CORE from './ui-core.js';
import * as ASM from './ui-asm.js';
import * as SIMPLE from './ui-simple.js';
import * as XDXF from './ui-export-dxf.js';
import * as XTAB from './ui-export-tables.js';
import * as XREP from './ui-export-report.js';
import * as FX from './ui-formulas.js';
import * as ASMP from './ui-asm-parts.js';
import * as POINTS from './ui-points.js';
import * as AMPERE from './ui-ampere.js';
import * as ELECSET from './ui-elecset.js';

// Core messages (ar.js/en.js) + one dictionary per UI area. A key defined twice is an error (checked in tests).
const parts = [[AR, EN], [APP.AR, APP.EN], [EDITOR.AR, EDITOR.EN], [SITE.AR, SITE.EN], [CITIES.AR, CITIES.EN], [TRACE.AR, TRACE.EN], [RESULTS.AR, RESULTS.EN], [ENERGY.AR, ENERGY.EN], [BUILD.AR, BUILD.EN], [V3D.AR, V3D.EN], [CORE.AR, CORE.EN], [ASM.AR, ASM.EN], [SIMPLE.AR, SIMPLE.EN], [XDXF.AR, XDXF.EN], [XTAB.AR, XTAB.EN], [XREP.AR, XREP.EN], [FX.AR, FX.EN], [ASMP.AR, ASMP.EN], [POINTS.AR, POINTS.EN], [AMPERE.AR, AMPERE.EN], [ELECSET.AR, ELECSET.EN]];
export const DICTS = { ar: Object.assign({}, ...parts.map((x) => x[0])), en: Object.assign({}, ...parts.map((x) => x[1])) };
export const DICT_PARTS = parts;

/** Render one message {key, params} in a language. An unknown key throws, so a missing text cannot pass silently. */
export function t(msg, lang = 'ar') {
  const d = DICTS[lang]; if (!d) throw new Error('unknown language ' + lang);
  const e = d[msg.key]; if (e == null) throw new Error(`no ${lang} text for message ${msg.key}`);
  return typeof e === 'function' ? e(msg.params || {}) : e;
}

/** A plan-check row as words: {label, text, note}. */
export const renderCheck = (row, lang = 'ar') => ({ label: t(row.label, lang), text: t(row.text, lang), note: row.notes.map((n) => t(n, lang)).join('') });
