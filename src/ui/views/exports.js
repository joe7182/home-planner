// Exports (Phase 5, File tab): the plan as DXF with layers, the four schedules (bill of quantities, loads, panels,
// doors and windows) as CSV each or one XLSX workbook, and the printable report (print, or save as PDF from the print
// dialog). The file contents are built by pure functions in src/core/export/ (tested by re-reading the files); this
// module only collects the inputs, names the files and hands them to the browser. No network.
import { paperFill, planTokensCss, PAPER_FONT } from '../theme/paper.js';
import { getResults } from '../../core/results/index.js';
import { exportDXF } from '../../core/export/dxf.js';
import { scheduleTables } from '../../core/export/tables.js';
import { toCSV, csvFormatFor } from '../../core/export/csv.js';
import { toXLSX } from '../../core/export/xlsx.js';
import { reportModel } from '../../core/export/report.js';
import { reportHtml, chooseScale } from '../print/report-html.js';
import { downloadText } from '../../app/persist.js';
import { contentBox } from '../../core/geometry/hit.js';
import { drawFloor } from '../editor/draw.js';
import { t as words } from '../../i18n/index.js';
import { loadElecSet } from '../view3d/three-loader.js';
import { elecSetKit, elecSetInput } from '../print/elec-set-kit.js';
import { APP_VERSION } from '../../core/version.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const today = () => new Date().toISOString().slice(0, 10);
const baseName = (p) => (p.meta.name || 'home-plan').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'home-plan';

/** The plan drawing of one floor as a standalone SVG for the report, with the plan's own drawing rules copied from the
 *  page's stylesheet (so it follows any later restyle of the plan). */
export function planSvg(project, fi, t) {
  const F = project.floors[fi]; if (!F || !F.rooms.length) return '';
  const b = contentBox(F, null); const pad = 0.8; const x = b.x0 - pad, y = b.y0 - pad, w = b.x1 - b.x0 + 2 * pad, h = b.y1 - b.y0 + 2 * pad;
  // labels about 1.8 mm high on paper at the scale the report will choose for this size (the screen size is 12 px)
  const paper = chooseScale(w, h); const { markup } = drawFloor(project, fi, { scale: 12 / (1.8 * paper / 1000), t, underlaySize: null, fill: paperFill });
  // paper looks the same whatever skin or theme the screen shows: fixed sheet colours for the copied rules, and room
  // fills from the paper palette (the report legend uses the same ones), written inline so no screen rule wins
  let css = planTokensCss('.rep-plan');
  try { for (const sh of document.styleSheets) for (const r of sh.cssRules || []) if (r.selectorText && /(^|[\s,])\.ed-/.test(r.selectorText)) css += r.cssText + '\n'; } catch { /* a sheet we cannot read */ }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" class="rep-plan" role="img" aria-label="${esc(F.name || '')}"><style>${css}</style>${markup}</svg>`;
}

/** The embedded Cairo face (from the page's own @font-face rules) and the paper typeface: the sheet is set in the same
 *  font on every computer, whatever the screen skin. Empty when the page has no embedded fonts (tests run from source). */
function paperFonts() {
  let css = '';
  try { for (const sh of document.styleSheets) for (const r of sh.cssRules || []) if (r.type === 5 && /HP Cairo/.test(r.cssText)) css += r.cssText + '\n'; } catch { /* a sheet we cannot read */ }
  return css + "html body .hp-report{font-family:" + PAPER_FONT + "}";
}

/** Print the report: a hidden frame holds it, the browser's print dialog prints it or saves it as PDF. */
function printHtml(html) {
  const old = document.getElementById('hp-print-frame'); if (old) old.remove();
  const f = document.createElement('iframe'); f.id = 'hp-print-frame'; f.title = 'print'; f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;inset-inline-start:-9999px';
  f.addEventListener('load', () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { /* blocked: the frame stays for a second try */ } }, { once: true });
  f.srcdoc = html; document.body.appendChild(f);
}

/** Everything an export needs, in the current language. Files (DXF, CSV, XLSX) take the plain words: the screen's
 *  bidi isolation marks around names (ctx.t) would show as boxes or escapes in CAD and spreadsheet programs. The
 *  printed report is HTML in the browser, so it keeps them (I.tScreen). */
/** "CSV for Excel": the separator Excel will expect on this computer, guessed from the browser's region (its decimal
 *  mark). A browser cannot read the Windows list-separator setting itself, so the choice is shown and can be changed. */
export function excelCsvFormat(locale) {
  let mark = '.';
  try { mark = (new Intl.NumberFormat(locale || navigator.language).formatToParts(1.5).find((x) => x.type === 'decimal') || {}).value || '.'; } catch { mark = '.'; }
  return csvFormatFor(mark);
}

export function exportInputs(store, ctx) {
  const p = store.get(); const lang = ctx.lang; const R = getResults(p);
  return { p, R, lang, t: (key, params) => words({ key, params }, lang), tScreen: ctx.t, date: today(), name: baseName(p) };
}

export function mountExports(host, ctx) {
  const { store, t } = ctx; const XL = excelCsvFormat();
  host.innerHTML = `<section class="hp-card" aria-labelledby="file-h-export"><h2 id="file-h-export">${esc(t('file.h.export'))}</h2>
    <p class="note">${esc(t('file.export.note'))}</p>
    <div class="hp-row">
      <button type="button" id="exp-report" class="primary">${esc(t('file.export.report'))}</button>
      <button type="button" id="exp-elecset">${esc(t('es.button'))}</button>
      <button type="button" id="exp-xlsx">${esc(t('file.export.xlsx'))}</button>
      <button type="button" id="exp-dxf">${esc(t('file.export.dxf'))}</button>
    </div>
    <p class="note" id="exp-es-how">${esc(t('es.howto'))}</p>
    <div class="hp-row"><label for="exp-dxf-labels">${esc(t('file.export.dxfLabels'))}</label>
      <select id="exp-dxf-labels"><option value="latin">${esc(t('file.export.dxfLatin'))}</option><option value="as-typed">${esc(t('file.export.dxfTyped'))}</option></select></div>
    <p class="note">${esc(t('file.export.dxfNote'))}</p>
    <p class="note">${esc(t('file.export.csvNote'))}</p>
    <div class="hp-row"><label for="exp-csv-fmt">${esc(t('file.export.csvFmt'))}</label>
      <select id="exp-csv-fmt"><option value="std">${esc(t('file.export.csvStd'))}</option><option value="excel">${esc(t('file.export.csvExcel', { sep: XL.sep }))}</option></select></div>
    <div class="hp-row" id="exp-csv">${['boq', 'loads', 'panels', 'openings'].map((id) => `<button type="button" data-csv="${id}">${esc(t('file.export.csv.' + id))}</button>`).join('')}</div>
    <p class="note">${esc(t('file.export.csvExcelNote'))}</p>
    <p id="exp-status" class="note" role="status" aria-live="polite"></p>
  </section>`;
  const $ = (id) => host.querySelector('#' + id); const status = (msg, bad) => { $('exp-status').textContent = msg; $('exp-status').classList.toggle('bad', !!bad); };
  const run = (fn) => { try { fn(); } catch (e) { status(t('file.export.failed', { msg: e.message }), true); } };
  const empty = () => { if (store.get().floors.some((F) => F.rooms.length)) return false; status(t('file.export.empty'), true); return true; };

  $('exp-dxf').addEventListener('click', () => run(() => {
    if (empty()) return; const I = exportInputs(store, ctx);
    const labels = $('exp-dxf-labels').value; const lang = labels === 'latin' ? 'en' : I.lang; // Latin labels: English words
    const tw = (key, params) => words({ key, params }, lang);
    downloadText(`${I.name}.dxf`, exportDXF(I.p, I.R, { lang, t: tw, date: I.date, labels }), 'application/dxf'); status(t('file.export.done', { name: `${I.name}.dxf` }));
  }));
  $('exp-xlsx').addEventListener('click', () => run(() => {
    if (empty()) return; const I = exportInputs(store, ctx);
    const tables = scheduleTables(I.p, I.R, { lang: I.lang, t: I.t });
    downloadText(`${I.name}.xlsx`, toXLSX(tables, { lang: I.lang, title: I.p.meta.name || '', date: I.date }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    status(t('file.export.done', { name: `${I.name}.xlsx` }));
  }));
  $('exp-csv').addEventListener('click', (e) => run(() => {
    const id = e.target.closest('[data-csv]')?.dataset.csv; if (!id || empty()) return; const I = exportInputs(store, ctx);
    const table = scheduleTables(I.p, I.R, { lang: I.lang, t: I.t }).find((x) => x.id === id);
    const excel = $('exp-csv-fmt').value === 'excel'; const file = `${I.name}-${id}${excel ? '-excel' : ''}.csv`;
    downloadText(file, toCSV(table, { lang: I.lang, ...(excel ? XL : {}) }), 'text/csv;charset=utf-8'); status(t('file.export.done', { name: file }));
  }));
  // the electrical drawing set: its code is loaded on first use, then printed in its own frame like the report
  $('exp-elecset').addEventListener('click', async () => {
    if (empty()) return; let I; try { I = exportInputs(store, ctx); } catch (e) { status(t('file.export.failed', { msg: e.message }), true); return; }
    if (!I.R.electrical().E.floors.some((F) => F.board)) { status(t('es.noElec'), true); return; }
    let mod; try { mod = await loadElecSet(); } catch (e) { status(t('es.loadFailed', { reason: e.message }), true); return; }
    run(() => {
      const city = I.R.settings && I.R.settings.cityId ? I.t('site.city.' + I.R.settings.cityId) : '';
      const fonts = paperFonts().replace('.hp-report', '.hp-elecset');
      const { html } = mod.elecSetHtml(elecSetInput(I.p, I.R, I.lang, { date: I.date, version: APP_VERSION, city, fonts }), elecSetKit(I.p));
      printHtml(html); status(t('es.printing'));
    });
  });
  $('exp-report').addEventListener('click', () => run(() => {
    if (empty()) return; const I = exportInputs(store, ctx);
    const model = reportModel(I.p, I.R, { lang: I.lang, t: I.tScreen, date: I.date });
    const dir = I.lang === 'ar' ? 'rtl' : 'ltr';
    const body = reportHtml(model, { lang: I.lang, dir, planSvg: (fi) => planSvg(I.p, fi, I.tScreen) });
    // its own document in a frame: the report's @page rules then apply to the report only, not to the app
    printHtml(`<!DOCTYPE html><html lang="${I.lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(model.title || I.name)}</title><style>${paperFonts()}</style></head><body style="margin:0">${body}</body></html>`);
    status(t('file.export.printing'));
  }));
}
