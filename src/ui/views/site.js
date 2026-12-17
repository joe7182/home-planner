// Plot & settings view (Phase 2; with the automatic plan drawing off, src/app/features.js, only the plot size, the
// minimum sizes, the settings and the background image): B's land answers (project.site), minimum sizes, B's layout rules, the plan generator,
// project settings (street side, neighbours, fences, wall height, north, city) and the background image for tracing.
// Every project change goes through a pure op (setProject / setUnderlay) via ctx.store; nothing here touches the project
// directly. No alert/confirm/prompt: questions are asked in the page (askInline).
import { PHOTO_MATTE } from '../theme/paper.js';
import { localizeGenerated } from '../../i18n/names.js';
import { setProject, setUnderlay } from '../../core/model/ops.js';
import { defaultSite, rulesFor, buildable } from '../../core/calc/generator.js';
import { fitPlan } from '../../core/calc/fit.js';
import { importPlan } from '../../core/model/import.js';
import { use, val } from '../../core/assumptions/registry.js';
import { PVGIS_MONTHLY } from '../../core/data/pvgis-monthly.js';
import { CITIES as PLACES, citySources, DESIGN_LIMITS } from '../../core/data/cities.js';
import { frameOfImage, fitTarget, fitFrameToBox, scaleByTwoPoints } from '../../core/geometry/fitland.js';
import { pickFile } from '../../app/persist.js';
import '../../app/features.js'; // the build switch __HP_GENERATOR__, read directly so the release build leaves the plan drawing out
/* global __HP_GENERATOR__ */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (v, d = 2) => (Number.isFinite(v) ? String(Math.round(v * 10 ** d) / 10 ** d) : '–');
const clone = (o) => JSON.parse(JSON.stringify(o));
const SIDES = ['N', 'E', 'S', 'W'];
export const IMG_MAX_PX = 2000; // long side of a stored background image (keeps project files small)
const IMG_QUALITY = 0.85;

/** City list for the climate setting: every city with PVGIS data (src/core/data/cities.js, docs/sources/cities.md). Time zone by country (Iraq, Saudi Arabia, Kuwait, Qatar,
 *  Bahrain UTC+3; UAE, Oman UTC+4; none of them uses daylight saving time). */
const TZ = { IQ: 3, SA: 3, KW: 3, QA: 3, BH: 3, AE: 4, OM: 4 };
export const CITIES = Object.entries(PVGIS_MONTHLY.cities).map(([id, c]) => ({ id, lat: c.lat, lon: c.lon, tz: TZ[id.slice(0, 2)] }));

/** Ask a question inside the page (the "lite" edition must run where window dialogs are blocked).
 *  slot: element that holds the question; returns nothing; onOk / onCancel are called once. */
export function askInline(slot, { text, ok, cancel, onOk, onCancel }) {
  const id = 'ask-' + Math.random().toString(36).slice(2, 8);
  slot.innerHTML = `<div class="hp-ask" role="alertdialog" aria-labelledby="${id}"><p id="${id}">${esc(text)}</p><div class="hp-row"><button type="button" class="primary" data-ask="ok">${esc(ok)}</button><button type="button" data-ask="no">${esc(cancel)}</button></div></div>`;
  const box = slot.firstElementChild; let done = false;
  const finish = (yes) => { if (done) return; done = true; slot.innerHTML = ''; if (yes) onOk && onOk(); else onCancel && onCancel(); };
  box.querySelector('[data-ask=ok]').addEventListener('click', () => finish(true));
  box.querySelector('[data-ask=no]').addEventListener('click', () => finish(false));
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
  box.querySelector('[data-ask=ok]').focus();
}

// ---------------------------------------------------------------- the land answers (B's form, same fields and limits)
// [path, kind, opts]; label key 'site.f.' + path; option label key 'site.o.' + path + '.' + value. min/max are input
// guards of this form (B's own input limits where B had them), not reference values.
const PLOT = [
  ['site.fs.land', [['pattern', 'select', { opts: ['iraq', 'gulf'] }], ['W', 'num', { min: 4, max: 200, step: 0.1 }], ['D', 'num', { min: 6, max: 200, step: 0.1 }],
    ['corner', 'check'], ['street', 'select', { opts: ['S', 'N', 'E', 'W'] }], ['northAdj', 'num', { min: -45, max: 45, step: 5 }]]],
  ['site.fs.unbuilt', [['setF', 'num', { min: 0, max: 50, step: 0.5 }], ['setS', 'num', { min: 0, max: 50, step: 0.5 }], ['setB', 'num', { min: 0, max: 50, step: 0.5 }],
    ['garden', 'num', { min: 0, max: 50, step: 0.5 }], ['garage.w', 'num', { min: 0, max: 30, step: 0.1 }], ['garage.d', 'num', { min: 0, max: 30, step: 0.1 }], ['passage', 'num', { min: 0, max: 20, step: 0.5 }]]],
  ['site.fs.light', [['open.kind', 'select', { opts: ['shaft', 'garden', 'none'] }], ['open.w', 'num', { min: 0, max: 30, step: 0.1 }], ['open.d', 'num', { min: 0, max: 30, step: 0.1 }]]],
  ['site.fs.house', [['floors', 'num', { min: 1, max: 3, step: 1, int: true }], ['roofUsed', 'check'], ['bedrooms', 'num', { min: 1, max: 8, step: 1, int: true }],
    ['ensuite', 'num', { min: 0, max: 8, step: 1, int: true }], ['majlis', 'select', { opts: ['guest', 'one', 'two', 'none'] }], ['majlisDoor', 'check'],
    ['maid', 'check'], ['driver', 'check'], ['dirtyK', 'check'], ['laundry', 'check'], ['family', 'num', { min: 1, max: 40, step: 1, int: true }], ['cars', 'num', { min: 0, max: 10, step: 1, int: true }]]],
];
const MINS = [['bed', 'm2'], ['bedDim', 'm'], ['master', 'm2'], ['guest', 'm2'], ['hall', 'm2'], ['kitchen', 'm2'], ['bath', 'm2'], ['wc', 'm2'], ['maid', 'm2'], ['corr', 'm'], ['stairW', 'm'], ['wfr', 'pct']];
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; for (const k of ks.slice(0, -1)) { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; a = a[k]; } a[ks[ks.length - 1]] = v; };

/** The site answers with every field present (a site saved by B or by an older form may miss some). */
export function fullSite(s) {
  const pattern = s && s.pattern === 'gulf' ? 'gulf' : 'iraq'; const d = defaultSite(pattern); if (!s) return d;
  return { ...d, ...clone(s), pattern, garage: { ...d.garage, ...(s.garage || {}) }, open: { ...d.open, ...(s.open || {}) }, mins: { ...d.mins, ...(s.mins || {}) }, rules: { ...d.rules, ...(s.rules || {}) } };
}

/** B `applyPatternDefaults`: what changes when the user switches Iraq ↔ Gulf and accepts the defaults. Also the wall height. */
export function patternDefaults(site, pattern) {
  const m = val('site.mins.' + pattern); const D = val('site.defaults'); const s = clone(site); s.pattern = pattern;
  for (const k of ['bed', 'bedDim', 'master', 'guest', 'hall', 'kitchen', 'bath', 'wc', 'maid', 'corr', 'stairW']) s.mins[k] = m[k];
  s.setF = m.setF; s.setS = m.setS; s.setB = m.setB; s.garden = m.garden;
  s.W = pattern === 'gulf' ? D.Wgulf : D.W; s.D = pattern === 'gulf' ? D.Dgulf : D.D;
  s.majlis = pattern === 'gulf' ? 'one' : 'guest'; s.majlisDoor = pattern === 'gulf'; s.laundry = pattern === 'gulf';
  return { site: s, wallH: m.wallH };
}

/** Plan generator → new project (B import), keeping the land answers and the project's own settings. */
export function generateProject(cur, site, lang = 'ar') {
  // the auto layout (calc/fit.js): checked against the plan checks; the programme is made smaller (and said) when it does not fit
  const fitted = fitPlan(clone(site), { wallH: cur.wallH, overrides: cur.assumptions || {} });
  if (!fitted.plan) return { refusal: fitted.error };
  const plan = fitted.plan; const res = importPlan(plan); if (res.error) return { error: res.error, errors: res.errors };
  const p = res.project; p.site = clone(site); p.wallH = cur.wallH;
  for (const k of ['climate', 'fences', 'assumptions', 'prices', 'pv', 'style', 'electrical']) if (cur[k] != null) p[k] = clone(cur[k]);
  p.meta.name = cur.meta.name; p.meta.notes = cur.meta.notes || '';
  // in English the new rooms get English names (only the generator's own names; B's name rules already ran on import)
  return { project: localizeGenerated(p, lang), warn: plan.warn, report: res.report };
}

// ---------------------------------------------------------------- images
const loadImg = (src) => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error('bad-image')); im.src = src; });
/** Downscale to ≤ IMG_MAX_PX on the long side and re-encode as JPEG (flattened on white). */
async function shrinkImage(dataUrl) {
  const im = await loadImg(dataUrl); const W0 = im.naturalWidth, H0 = im.naturalHeight; if (!W0 || !H0) throw new Error('bad-image');
  const k = Math.min(1, IMG_MAX_PX / Math.max(W0, H0)); const W = Math.max(1, Math.round(W0 * k)), H = Math.max(1, Math.round(H0 * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = PHOTO_MATTE; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
  return { src: c.toDataURL('image/jpeg', IMG_QUALITY), width: W, height: H, origW: W0, origH: H0 };
}
async function pixelsOf(src) {
  const im = await loadImg(src); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d'); g.fillStyle = PHOTO_MATTE; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height);
}
const ulOf = (F) => (!F || F.underlay == null ? null : typeof F.underlay === 'string' ? { src: F.underlay, pxPerM: 40, alpha: 0.6, dx: 0, dy: 0 } : F.underlay);

// ---------------------------------------------------------------- the view
export function mount(el, ctx) {
  const { store, t } = ctx; let visible = false; let lastWarn = null; const imgSize = new Map(); // src → {w, h}
  const opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`;
  const fid = (p) => 'site-' + p.replace(/\./g, '-');

  // with the automatic plan drawing off (src/app/features.js) the plot is only its size: the pattern, setbacks, light
  // and house answers, B's rules and the generate button feed the generator alone and are not shown
  const PLOT_SHOWN = __HP_GENERATOR__ ? PLOT : [['site.fs.size', PLOT[0][1].filter(([p]) => p === 'W' || p === 'D')]];
  const plotHtml = PLOT_SHOWN.map(([lg, fields]) => `<fieldset class="hp-fs"><legend>${esc(t(lg))}</legend>${fields.map(([p, kind, o = {}]) => {
    const lab = esc(t('site.f.' + p));
    if (kind === 'check') return `<label class="hp-check"><input type="checkbox" id="${fid(p)}" data-site="${p}"> ${lab}</label>`;
    if (kind === 'select') return `<label class="hp-field"><span>${lab}</span><select id="${fid(p)}" data-site="${p}">${o.opts.map((v) => opt(v, t('site.o.' + p + '.' + v))).join('')}</select></label>`;
    return `<label class="hp-field"><span>${lab}</span><input type="number" id="${fid(p)}" data-site="${p}" min="${o.min}" max="${o.max}" step="${o.step}" inputmode="decimal"></label>`;
  }).join('')}</fieldset>`).join('');

  el.innerHTML = `<div class="hp-site">
  <p class="note">${esc(t(__HP_GENERATOR__ ? 'site.intro' : 'site.introOff'))}</p>
  <section class="hp-card" aria-labelledby="site-h-plot"><h2 id="site-h-plot">${esc(t(__HP_GENERATOR__ ? 'site.h.plot' : 'site.h.plotOff'))}</h2>
    <form id="site-form" class="hp-grid" novalidate>${plotHtml}</form>
    <div id="site-pattern-ask" class="hp-slot"></div>
    <p class="note" id="site-buildable" aria-live="polite"></p>
  </section>
  <section class="hp-card" aria-labelledby="site-h-mins"><h2 id="site-h-mins">${esc(t(__HP_GENERATOR__ ? 'site.h.mins' : 'site.h.minsOff'))}</h2>
    <p class="note">${esc(t(__HP_GENERATOR__ ? 'site.mins.note' : 'site.mins.noteOff'))}</p>
    <div class="hp-scroll"><table class="hp-table" id="site-mins"><thead><tr><th scope="col">${esc(t('site.mins.col.item'))}</th><th scope="col">${esc(t('site.mins.col.value'))}</th><th scope="col">${esc(t('site.mins.col.default'))}</th><th scope="col">${esc(t('site.mins.col.status'))}</th></tr></thead><tbody></tbody></table></div>
  </section>
  ${__HP_GENERATOR__ ? `<section class="hp-card" aria-labelledby="site-h-rules"><h2 id="site-h-rules">${esc(t('site.h.rules'))}</h2>
    <p class="note">${esc(t('site.rules.note'))}</p><ul class="hp-rules" id="site-rules"></ul>
  </section>
  <section class="hp-card" aria-labelledby="site-h-gen"><h2 id="site-h-gen">${esc(t('site.h.gen'))}</h2>
    <p class="note">${esc(t('site.gen.note'))}</p>
    <div class="hp-row"><button type="button" class="primary" id="site-generate">${esc(t('site.gen.button'))}</button></div>
    <div id="site-gen-ask" class="hp-slot"></div><div id="site-gen-out" aria-live="polite"></div>
    <p class="hp-warnbox">${esc(t('site.gen.engineer'))}</p>
  </section>` : ''}
  <section class="hp-card" aria-labelledby="site-h-set"><h2 id="site-h-set">${esc(t('site.h.settings'))}</h2>
    <div class="hp-grid">
      <fieldset class="hp-fs"><legend>${esc(t('site.set.sides'))}</legend>
        <label class="hp-field"><span>${esc(t('site.set.street'))}</span><select id="set-street">${SIDES.map((s) => opt(s, t('site.side.' + s))).join('')}</select></label>
        <fieldset class="hp-fs hp-inner"><legend>${esc(t('site.set.party'))}</legend>${SIDES.map((s) => `<label class="hp-check"><input type="checkbox" id="set-party-${s}" data-party="${s}"> ${esc(t('site.side.' + s))}</label>`).join('')}</fieldset>
        <p class="note">${esc(t('site.set.sidesNote'))}</p>
      </fieldset>
      <fieldset class="hp-fs"><legend>${esc(t('site.set.fences'))}</legend>
        ${['front', 'side', 'parapet', 'railing'].map((k) => `<label class="hp-field"><span>${esc(t('site.fence.' + k))}</span><input type="number" id="set-fence-${k}" data-fence="${k}" min="0" max="6" step="0.1" inputmode="decimal" aria-describedby="set-fence-${k}-src"></label><p class="note hp-src" id="set-fence-${k}-src"></p>`).join('')}
        <p class="note">${esc(t('site.fence.note'))}</p>
      </fieldset>
      <fieldset class="hp-fs"><legend>${esc(t('site.set.building'))}</legend>
        <label class="hp-field"><span>${esc(t('site.set.wallH'))}</span><input type="number" id="set-wallH" min="2" max="8" step="0.1" inputmode="decimal"></label>
        <label class="hp-field"><span>${esc(t('site.set.north'))}</span><input type="number" id="set-north" min="0" max="359" step="1" inputmode="numeric" aria-describedby="set-north-note"></label>
        <p class="note" id="set-north-note">${esc(t('site.set.northNote'))}</p>
        <label class="hp-field"><span>${esc(t('site.set.city'))}</span><select id="set-city">${opt('', t('site.city.none'))}${CITIES.map((c) => opt(c.id, t('site.city.' + c.id))).join('')}</select></label>
        <p class="note" id="set-city-info" aria-live="polite"></p>
        <p class="note">${esc(t('site.set.designTemps'))}</p>
        <div class="hp-row" role="group" aria-labelledby="set-design-h"><span id="set-design-h">${esc(t('site.design.h'))}</span>
          ${['Tdb', 'DR', 'WB'].map((k) => `<label class="hp-field"><span>${esc(t('site.design.' + k))}</span><input type="number" id="set-design-${k}" data-design="${k}" min="${DESIGN_LIMITS[k][0]}" max="${DESIGN_LIMITS[k][1]}" step="0.1" inputmode="decimal"></label>`).join('')}</div>
        <p class="note">${esc(t('site.design.note'))}</p>
      </fieldset>
    </div>
  </section>
  <section class="hp-card" aria-labelledby="site-h-ul"><h2 id="site-h-ul">${esc(t('site.h.underlay'))}</h2>
    <p class="note">${esc(t('site.ul.note', { max: IMG_MAX_PX }))}</p>
    <div class="hp-row"><label class="hp-field"><span>${esc(t('site.ul.floor'))}</span><select id="ul-floor"></select></label>
      <button type="button" id="ul-load">${esc(t('site.ul.load'))}</button></div>
    <p id="ul-info" class="note" aria-live="polite"></p>
    <div id="ul-controls">
      <div class="hp-row">
        <label class="hp-field"><span>${esc(t('site.ul.alpha'))}</span><input type="range" id="ul-alpha" min="0.1" max="1" step="0.05"></label>
        <label class="hp-field"><span>${esc(t('site.ul.dx'))}</span><input type="number" id="ul-dx" step="0.1" inputmode="decimal"></label>
        <label class="hp-field"><span>${esc(t('site.ul.dy'))}</span><input type="number" id="ul-dy" step="0.1" inputmode="decimal"></label>
      </div>
      <fieldset class="hp-fs"><legend>${esc(t('site.ul.scaleH'))}</legend>
        <p class="note">${esc(t('site.ul.scaleNote'))}</p>
        <div class="hp-row"><label class="hp-field"><span>${esc(t('site.ul.real'))}</span><input type="number" id="ul-real" min="0.1" step="0.01" inputmode="decimal"></label>
          <button type="button" id="ul-scale">${esc(t('site.ul.scale'))}</button></div>
      </fieldset>
      <fieldset class="hp-fs"><legend>${esc(t('site.ul.fitH'))}</legend>
        <p class="note">${esc(t('site.ul.fitNote'))}</p>
        <div class="hp-row"><button type="button" id="ul-fit">${esc(t('site.ul.fit'))}</button><button type="button" id="ul-remove">${esc(t('site.ul.remove'))}</button></div>
      </fieldset>
    </div>
    <p id="ul-msg" class="note" aria-live="polite"></p>
  </section>
</div>`;
  const $ = (id) => el.querySelector('#' + id);
  const refuse = (r) => { if (r && !r.ok) ctx.toast(t('app.refused', { reason: r.error || (r.errors || []).slice(0, 3).join('; ') }), 'bad'); return r && r.ok; };
  const dispatch = (op, label) => { const r = store.dispatch(op, label); return refuse(r); };
  const site = () => fullSite(store.get().site);
  const saveSite = (s, label = 'site', extra = {}) => dispatch((p) => setProject(p, { site: s, ...extra }), label);
  const badNum = (o) => ctx.toast(t('site.badNumber', { min: o.min, max: o.max }), 'bad');

  // ---------- fill the page from the project
  function fillPlot() {
    const s = site();
    for (const [, fields] of PLOT_SHOWN) for (const [p, kind] of fields) {
      const e = $(fid(p)); const v = getPath(s, p); if (document.activeElement === e && kind === 'num') continue;
      if (kind === 'check') e.checked = !!v; else e.value = v == null ? '' : String(v);
    }
    const b = buildable(s); if (__HP_GENERATOR__) $('site-buildable').textContent = t('site.buildable', { w: fmt(b.w, 1), d: fmt(b.d, 1), x: fmt(b.x0, 1), y: fmt(b.y0, 1), saved: store.get().site ? 1 : 0 });
    // minimum sizes: rows built once, values updated in place (a rebuild would drop what the user is typing)
    const defs = { ...val('site.mins.' + s.pattern), wfr: val('site.wfr') };
    const st = { status: use('site.mins.' + s.pattern).status, wfr: use('site.wfr').status };
    const tb = $('site-mins').tBodies[0];
    if (!tb.rows.length) tb.innerHTML = MINS.map(([k, u]) => `<tr data-row="${k}"><th scope="row"><label for="min-${k}">${esc(t('site.min.' + k))}</label></th><td><input type="number" id="min-${k}" data-min="${k}" min="0" max="${u === 'pct' ? 100 : 500}" step="${u === 'm' ? 0.1 : 0.5}" inputmode="decimal"> ${esc(t('site.unit.' + u))}</td><td class="hp-def"></td><td><span class="hp-badge"></span></td></tr>`).join('');
    for (const [k] of MINS) {
      const row = tb.querySelector(`[data-row="${k}"]`); const v = s.mins[k], d = defs[k]; const status = k === 'wfr' ? st.wfr : st.status; const changed = Number(v) !== Number(d);
      const inp = row.querySelector('input'); if (document.activeElement !== inp) inp.value = String(v);
      row.classList.toggle('hp-changed', changed); row.querySelector('.hp-def').textContent = fmt(d, 2) + (changed ? ' · ' + t('site.mins.changed') : '');
      const b = row.querySelector('.hp-badge'); b.className = 'hp-badge hp-' + status; b.textContent = t('site.status.' + status);
    }
    // rules (only the ones of this pattern): list rebuilt when the pattern changes, else only the ticks
    const ul = $('site-rules'); if (!__HP_GENERATOR__ || !ul) return; const rs = rulesFor(s);
    if (ul.dataset.pattern !== s.pattern) {
      ul.dataset.pattern = s.pattern;
      ul.innerHTML = rs.map((r) => `<li><label class="hp-check"><input type="checkbox" data-rule="${esc(r.id)}"${r.switchable ? '' : ' disabled'}> <span><b class="hp-rid">${esc(r.id)}</b> ${esc(t('site.rule.' + r.id))}${r.pattern !== 'both' ? ` <span class="hp-badge">${esc(t('site.o.pattern.' + r.pattern))}</span>` : ''}${r.switchable ? '' : ` <span class="hp-badge">${esc(t('site.rules.fixed'))}</span>`}</span></label></li>`).join('');
    }
    for (const r of rs) { const c = ul.querySelector(`[data-rule="${r.id}"]`); if (c) c.checked = r.on; }
  }
  function fillSettings() {
    const p = store.get(); const F = p.fences || {};
    $('set-street').value = p.street || 'S';
    for (const s of SIDES) $('set-party-' + s).checked = (p.party || []).includes(s);
    const def = { front: use('qty.fenceFront'), side: use('qty.fenceSide'), parapet: use('qty.parapetHeight'), railing: use('qty.railHeight') };
    for (const k of ['front', 'side', 'parapet', 'railing']) {
      const e = $('set-fence-' + k); if (document.activeElement !== e) e.value = F[k] != null ? String(F[k]) : '';
      const d = def[k]; e.placeholder = d ? fmt(d.value, 2) : '1';
      $(`set-fence-${k}-src`).textContent = d ? t('site.fence.default', { v: fmt(d.value, 2), status: t('site.status.' + d.status), src: t('site.fence.src.' + k) }) : t('site.fence.railingDefault');
    }
    if (document.activeElement !== $('set-wallH')) $('set-wallH').value = String(p.wallH);
    if (document.activeElement !== $('set-north')) $('set-north').value = String((p.orientation && p.orientation.north) || 0);
    const cid = p.climate && p.climate.cityId; $('set-city').value = CITIES.some((c) => c.id === cid) ? cid : '';
    const P = p.climate && PLACES[p.climate.cityId]; const S = P && citySources(p.climate.cityId);
    const D = (p.climate && p.climate.design) || {};
    for (const k of ['Tdb', 'DR', 'WB']) { const e = $('set-design-' + k); e.disabled = !P; e.placeholder = P ? String(P[k]) : ''; if (document.activeElement !== e) e.value = D[k] != null ? String(D[k]) : ''; }
    $('set-city-info').textContent = p.climate ? t('site.city.info', { lat: fmt(p.climate.lat, 2), lon: fmt(p.climate.lon, 2), tz: p.climate.tz }) + (P ? ' ' + t('site.city.design', { Tdb: P.Tdb, WB: P.WB, DR: P.DR, station: S.station.name, km: S.station.km, status: t('trace.status.' + S.Tdb.status) }) : '') : t('site.city.unset');
  }
  const curFloor = () => { const n = store.get().floors.length; const fi = ctx.editor && ctx.editor.floorIndex ? ctx.editor.floorIndex() : 0; return Math.max(0, Math.min(n - 1, fi | 0)); };
  let localFloor = 0; const ulFloor = () => (ctx.editor && ctx.editor.floorIndex ? curFloor() : Math.min(localFloor, store.get().floors.length - 1));
  function fillUnderlay() {
    const p = store.get(); const fi = ulFloor();
    $('ul-floor').innerHTML = p.floors.map((F, i) => opt(String(i), F.name || t('site.ul.floorN', { n: i + 1 }), i === fi)).join('');
    const u = ulOf(p.floors[fi]); $('ul-controls').hidden = !u;
    if (!u) { $('ul-info').textContent = t('site.ul.none'); return; }
    const sz = imgSize.get(u.src);
    if (!sz) loadImg(u.src).then((im) => { imgSize.set(u.src, { w: im.naturalWidth, h: im.naturalHeight }); if (visible) fillUnderlay(); }).catch(() => {});
    $('ul-info').textContent = t('site.ul.info', { w: sz ? sz.w : '…', h: sz ? sz.h : '…', kb: Math.round(u.src.length * 0.75 / 1024), s: fmt(u.pxPerM, 1), sy: u.pxPerMy ? fmt(u.pxPerMy, 1) : '', dx: fmt(u.dx, 2), dy: fmt(u.dy, 2), a: fmt(u.alpha, 2) });
    $('ul-alpha').value = String(u.alpha ?? 0.5); $('ul-alpha').setAttribute('aria-valuetext', fmt(u.alpha ?? 0.5, 2));
    if (document.activeElement !== $('ul-dx')) $('ul-dx').value = String(u.dx || 0);
    if (document.activeElement !== $('ul-dy')) $('ul-dy').value = String(u.dy || 0);
  }
  const fill = () => { fillPlot(); fillSettings(); fillUnderlay(); };

  // ---------- land answers
  $('site-form').addEventListener('submit', (e) => e.preventDefault());
  $('site-form').addEventListener('change', (e) => {
    const p = e.target.dataset.site; if (!p) return; const spec = PLOT.flatMap((x) => x[1]).find((f) => f[0] === p); const [, kind, o = {}] = spec;
    const s = site(); let v;
    if (kind === 'check') v = e.target.checked; else if (kind === 'select') v = e.target.value;
    else { v = Number(e.target.value); if (e.target.value === '' || !Number.isFinite(v) || v < o.min || v > o.max) { badNum(o); e.target.value = String(getPath(s, p)); fillPlot(); return; } if (o.int) v = Math.round(v); }
    if (!__HP_GENERATOR__) { const cur = store.get().site || {}; if (!dispatch((q) => setProject(q, { site: { ...cur, [p]: v } }), 'site')) fillPlot(); return; } // the size alone
    const oldPattern = s.pattern; setPath(s, p, v);
    if (s.ensuite > s.bedrooms) s.ensuite = s.bedrooms; // B formToSite
    if (!saveSite(s)) { fillPlot(); return; }
    if (p === 'pattern' && v !== oldPattern) {
      askInline($('site-pattern-ask'), { text: t('site.pattern.ask', { pattern: t('site.o.pattern.' + v) }), ok: t('site.pattern.reset'), cancel: t('site.pattern.keep'),
        onOk: () => { const d = patternDefaults(site(), v); if (saveSite(d.site, 'site-defaults', { wallH: d.wallH })) ctx.toast(t('site.pattern.done', { wallH: fmt(d.wallH, 1) })); $(fid('pattern')).focus(); },
        onCancel: () => $(fid('pattern')).focus() });
    }
  });
  $('site-mins').addEventListener('change', (e) => {
    const k = e.target.dataset.min; if (!k) return; const v = Number(e.target.value);
    if (e.target.value === '' || !Number.isFinite(v) || v < 0 || v > (k === 'wfr' ? 100 : 500)) { badNum({ min: 0, max: k === 'wfr' ? 100 : 500 }); e.target.value = String(site().mins[k]); return; }
    const s = site(); s.mins[k] = v;
    if (!__HP_GENERATOR__) { dispatch((q) => setProject(q, { site: { ...(q.site || {}), mins: s.mins } }), 'site-mins'); return; } // the minimum sizes alone
    saveSite(s, 'site-mins');
  });
  if (__HP_GENERATOR__) $('site-rules').addEventListener('change', (e) => {
    const id = e.target.dataset.rule; if (!id) return; const s = site(); s.rules[id] = e.target.checked; saveSite(s, 'site-rules');
  });

  // ---------- generator
  if (__HP_GENERATOR__) $('site-generate').addEventListener('click', () => {
    // a plot that takes no house is refused at once, before the question about replacing the plan (Phase 6b review)
    const refusal = (g) => { lastWarn = null; $('site-gen-out').innerHTML = `<div class="hp-warnbox" role="alert"><p>${esc(t(g.refusal.key, g.refusal.params))}</p></div>`; $('site-generate').focus(); };
    const g0 = generateProject(store.get(), site(), ctx.lang); if (g0.refusal) { refusal(g0); return; }
    askInline($('site-gen-ask'), { text: t('site.gen.ask'), ok: t('site.gen.ok'), cancel: t('site.cancel'),
      onCancel: () => $('site-generate').focus(),
      onOk: () => {
        const s = site(); const g = generateProject(store.get(), s, ctx.lang); // the same answers: from the layout's cache
        if (g.refusal) { refusal(g); return; }
        if (g.error) { ctx.toast(t('app.refused', { reason: g.error + (g.errors ? ': ' + g.errors.slice(0, 3).join('; ') : '') }), 'bad'); return; }
        const r = store.replace(g.project, 'generate'); if (!refuse(r)) return;
        if (ctx.editor && ctx.editor.setFloor) ctx.editor.setFloor(0);
        lastWarn = { warn: g.warn, counts: g.report.counts, party: g.project.party };
        renderGenOut(); ctx.toast(t('site.gen.done', g.report.counts)); $('site-generate').focus();
      } });
  });
  function renderGenOut() {
    if (!__HP_GENERATOR__) return;
    if (!lastWarn) { $('site-gen-out').innerHTML = ''; return; }
    const { warn, counts, party } = lastWarn;
    $('site-gen-out').innerHTML = `<div class="hp-okbox"><p>${esc(t('site.gen.result', counts))}</p><p class="note">${esc(t('site.gen.party', { sides: party.length ? party.map((s) => t('site.side.' + s)).join(t('app.listSep')) : t('site.none') }))}</p>
      <button type="button" id="site-go-plan">${esc(t('site.gen.goPlan'))}</button></div>` +
      (warn.length ? `<div class="hp-warnbox"><p><b>${esc(t('site.gen.warnings', { n: warn.length }))}</b> <span class="note">${esc(t('site.gen.warnSource'))}</span></p><ul>${warn.map((w) => `<li>${esc(t(w.key, w.params))}</li>`).join('')}</ul></div>` : `<p class="note">${esc(t('site.gen.noWarnings'))}</p>`) +
      `<p class="note">${esc(t('site.gen.same'))}</p>`;
    $('site-go-plan').addEventListener('click', () => ctx.showTab('plan'));
  }

  // ---------- project settings
  $('set-street').addEventListener('change', (e) => { dispatch((p) => setProject(p, { street: e.target.value }), 'street'); fillSettings(); });
  el.querySelectorAll('[data-party]').forEach((c) => c.addEventListener('change', () => {
    const party = SIDES.filter((s) => $('set-party-' + s).checked); dispatch((p) => setProject(p, { party }), 'party'); fillSettings();
  }));
  el.querySelectorAll('[data-fence]').forEach((c) => c.addEventListener('change', () => {
    const k = c.dataset.fence; const F = { ...(store.get().fences || {}) };
    if (c.value === '') delete F[k];
    else { const v = Number(c.value); if (!Number.isFinite(v) || v < 0 || v > 6) { badNum({ min: 0, max: 6 }); c.value = F[k] != null ? String(F[k]) : ''; return; } F[k] = v; }
    dispatch((p) => setProject(p, { fences: F }), 'fences'); fillSettings();
  }));
  $('set-wallH').addEventListener('change', (e) => {
    const v = Number(e.target.value); if (e.target.value === '' || !Number.isFinite(v) || v < 2 || v > 8) { badNum({ min: 2, max: 8 }); e.target.value = String(store.get().wallH); return; }
    dispatch((p) => setProject(p, { wallH: v }), 'wallH'); fillSettings();
  });
  $('set-north').addEventListener('change', (e) => {
    const v = Number(e.target.value); if (e.target.value === '' || !Number.isFinite(v)) { badNum({ min: 0, max: 359 }); e.target.value = String((store.get().orientation || {}).north || 0); return; }
    dispatch((p) => setProject(p, { north: v }), 'north'); e.target.blur(); fillSettings(); e.target.focus();
  });
  el.querySelectorAll('[data-design]').forEach((c) => c.addEventListener('change', () => {
    const k = c.dataset.design; const cl = store.get().climate; if (!cl) return; const D = { ...(cl.design || {}) }; const lim = DESIGN_LIMITS[k];
    if (c.value === '') delete D[k];
    else { const v = Number(c.value); if (!Number.isFinite(v) || v < lim[0] || v > lim[1]) { badNum({ min: lim[0], max: lim[1] }); c.value = D[k] != null ? String(D[k]) : ''; return; } D[k] = v; }
    const climate = { ...cl }; if (Object.keys(D).length) climate.design = D; else delete climate.design;
    dispatch((p) => setProject(p, { climate }), 'design ' + k); fillSettings();
  }));
  // a new city drops the user's own design values: they belonged to the old one
  $('set-city').addEventListener('change', (e) => {
    const c = CITIES.find((x) => x.id === e.target.value);
    dispatch((p) => setProject(p, { climate: c ? { cityId: c.id, lat: c.lat, lon: c.lon, tz: c.tz } : null }), 'city'); fillSettings();
  });

  // ---------- background image
  const setUl = (fi, u, label) => dispatch((p) => setUnderlay(p, fi, u), label);
  const ulMsg = (text, bad) => { $('ul-msg').textContent = text; $('ul-msg').className = 'note' + (bad ? ' bad' : ''); };
  $('ul-floor').addEventListener('change', (e) => { const fi = +e.target.value; localFloor = fi; if (ctx.editor && ctx.editor.setFloor) ctx.editor.setFloor(fi); fillUnderlay(); });
  $('ul-load').addEventListener('click', async () => {
    const fi = ulFloor(); const f = await pickFile('image/*', { asDataUrl: true }); if (!f) return;
    if (!/^data:image\//.test(f.data)) { ulMsg(t('site.ul.badImage'), true); return; }
    let im; try { im = await shrinkImage(f.data); } catch (e) { ulMsg(t('site.ul.badImage'), true); return; }
    const p = store.get(); const box = fitTarget(p.site, (p.floors[fi] || {}).rooms);
    // first placement: image width = width of the plot (or of the rooms); else 40 px/m (B's value when it read an image from a file)
    const pxPerM = box ? im.width / (box.x1 - box.x0) : 40;
    const u = { src: im.src, pxPerM, alpha: 0.5, dx: box ? box.x0 : 0, dy: box ? box.y0 : 0 };
    imgSize.set(im.src, { w: im.width, h: im.height });
    if (setUl(fi, u, 'underlay')) ulMsg(t('site.ul.loaded', { name: f.name, w: im.width, h: im.height, ow: im.origW, oh: im.origH, kb: Math.round(im.src.length * 0.75 / 1024) }));
    fillUnderlay();
  });
  $('ul-alpha').addEventListener('change', (e) => { const fi = ulFloor(); const u = ulOf(store.get().floors[fi]); if (!u) return; setUl(fi, { ...u, alpha: Math.max(0.1, Math.min(1, +e.target.value)) }, 'underlay-alpha'); fillUnderlay(); });
  for (const k of ['dx', 'dy']) $('ul-' + k).addEventListener('change', (e) => {
    const fi = ulFloor(); const u = ulOf(store.get().floors[fi]); if (!u) return; const v = Number(e.target.value);
    if (e.target.value === '' || !Number.isFinite(v) || Math.abs(v) > 1000) { badNum({ min: -1000, max: 1000 }); e.target.value = String(u[k] || 0); return; }
    setUl(fi, { ...u, [k]: Math.round(v * 100) / 100 }, 'underlay-offset'); fillUnderlay();
  });
  $('ul-scale').addEventListener('click', async () => {
    const fi = ulFloor(); const u = ulOf(store.get().floors[fi]); if (!u) return;
    const real = Number($('ul-real').value); if (!(real > 0)) { ulMsg(t('site.ul.needReal'), true); $('ul-real').focus(); return; }
    if (!ctx.editor || !ctx.editor.pickPoints) { ulMsg(t('site.ul.noEditor'), true); return; }
    ctx.showTab('plan'); let pts = null;
    try { pts = await ctx.editor.pickPoints(2, t('site.ul.pickPrompt', { real: fmt(real, 2) })); } catch (e) { pts = null; }
    if (!pts || pts.length < 2) { ctx.toast(t('site.ul.pickCancelled')); return; }
    const u2 = ulOf(store.get().floors[fi]); if (!u2) return;
    const s = scaleByTwoPoints(u2, pts[0], pts[1], real); if (!s) { ctx.toast(t('site.ul.samePoint'), 'bad'); return; }
    const next = { ...u2, ...s }; if (!s.pxPerMy) delete next.pxPerMy;
    if (setUl(fi, next, 'underlay-scale')) { const m = t('site.ul.scaled', { s: fmt(s.pxPerM, 1) }); ctx.toast(m); ulMsg(m); }
    if (ctx.editor.refresh) ctx.editor.refresh();
  });
  $('ul-fit').addEventListener('click', async () => {
    const fi = ulFloor(); const p = store.get(); const u = ulOf(p.floors[fi]); if (!u) return;
    const box = fitTarget(p.site, p.floors[fi].rooms); if (!box) { ulMsg(t('site.ul.fitNoTarget'), true); return; }
    let img; try { img = await pixelsOf(u.src); } catch (e) { ulMsg(t('site.ul.badImage'), true); return; }
    const frame = frameOfImage(img); if (!frame) { ulMsg(t('site.ul.fitNoFrame'), true); return; }
    const f = fitFrameToBox(frame, box); const next = { ...ulOf(store.get().floors[fi]), pxPerM: f.pxPerM, dx: f.dx, dy: f.dy };
    if (Math.abs(f.pxPerMy - f.pxPerM) > 0.005 * f.pxPerM) next.pxPerMy = f.pxPerMy; else delete next.pxPerMy;
    if (setUl(fi, next, 'underlay-fit')) ulMsg(t('site.ul.fitted', { basis: t('site.ul.basis.' + box.basis), w: fmt(box.x1 - box.x0, 2), d: fmt(box.y1 - box.y0, 2), fw: frame.x1 - frame.x0, fh: frame.y1 - frame.y0, s: fmt(f.pxPerM, 1), sy: fmt(f.pxPerMy, 1) }));
    if (ctx.editor && ctx.editor.refresh) ctx.editor.refresh(); fillUnderlay();
  });
  $('ul-remove').addEventListener('click', () => { const fi = ulFloor(); if (setUl(fi, null, 'underlay-remove')) { ulMsg(t('site.ul.removed')); $('ul-load').focus(); } fillUnderlay(); });

  store.subscribe(() => { if (visible) fill(); });
  if (ctx.editor && ctx.editor.onFloorChange) ctx.editor.onFloorChange(() => { if (visible) fillUnderlay(); });
  return {
    show() { visible = true; fill(); renderGenOut(); },
    hide() { visible = false; },
  };
}
