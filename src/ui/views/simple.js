// Simple mode start with the automatic plan drawing on (src/app/features.js; off in the release, where start.js is the
// start screen and this module gives it renderNumbers). Three questions → a generated
// plan → a few headline answers. The logic is src/core/simple/index.js; this view only asks, shows errors, puts the
// project in the store and draws the headlines with the shared trace panel (every number opens how it was calculated).
import { masonryUnitName } from '../results/masonry-name.js';
import { lineWords, startWords } from '../results/ampere.js';
import { calcVersionNote } from '../../core/model/migrate.js';
import { SIMPLE_QUESTIONS, simpleDefaults, simpleErrors, simpleProject, headline, isSimpleReady, landLimits, patternOfCity } from '../../core/simple/index.js';
import { getResults } from '../../core/results/index.js';
import { CITIES } from '../../core/data/cities.js';
import { createTraceHost } from '../trace/trace.js';
import { localizeGenerated } from '../../i18n/names.js';
import { askInline } from './site.js';
import { icon } from '../theme/icons.js';
import '../../app/features.js'; // the build switch __HP_GENERATOR__, read directly so the release build leaves the plan drawing out
/* global __HP_GENERATOR__ */
import { mountStart } from './start.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const DIGITS = { builtArea: 1, coolingLoad: 0, ac: 0, solarPanels: 0, mainBreaker: 0, maxDemand: 1, blocks: 0 };

/** The main numbers of a plan with rooms and a city (headline traces), into `out`; warnings: the auto layout's notes
 *  (null when the plan was not made by it); lead: HTML put first (the start screen's example banner). Returns false
 *  when the results fail (the error is shown). Shared by the generator's simple mode and the start screen. */
export function renderNumbers(out, host, ctx, p, warnings = null, lead = '') {
  const { t } = ctx; const lastWarn = warnings;
  let items; try { items = headline(getResults(p)); } catch (e) { out.innerHTML = `<p class="bad">${esc(t('res.error', { msg: e.message }))}</p>`; return false; }
  const card = (it) => {
    const label = it.id === 'blocks' ? masonryUnitName(getResults(p).quantities().masonry, t) : t(it.labelKey, it.params);
    const val = it.trace ? host.num(it.trace, { digits: DIGITS[it.id] ?? 0, label }) : `<span class="bad">${esc(t(it.error.key, it.error.params))}</span>`;
    const parts = it.parts ? `<details><summary>${esc(t('simple.h.acParts'))}</summary><ul>${it.parts.map((q) => `<li><bdi>${esc(q.room)}</bdi>: ${host.num(q.trace, { digits: 0, label: q.room })}</li>`).join('')}</ul></details>` : '';
    const amp = it.id === 'genAmps' && it.trace ? getResults(p).ampere() : null; const sw = amp && startWords(amp, it.params.tier, t);
    const gen = amp ? `<p class="sm-genline">${esc(t('simple.genLine', { a: it.trace.value, low: it.params.low, high: it.params.high, what: lineWords(amp, it.params.tier, t) }))}</p>${sw ? `<p class="sm-start">${esc(sw)}</p>` : ''}` : '';
    return `<div class="res-card sm-h sm-h-${it.id}"><div class="res-card-h">${esc(label)}</div><div class="res-big">${val}</div>${gen}${it.noteKey ? `<p class="note sm-why">${esc(t(it.noteKey, it.noteParams || {}))}</p>` : it.id === 'coolingLoad' || it.id === 'solarPanels' || it.id === 'blocks' ? `<p class="note">${esc(t('simple.rangeNote'))}</p>` : ''}${parts}</div>`;
  };
  // what the auto layout changed from the answers (fewer rooms, merged rooms) is shown in plain view above the numbers;
  // its other notes are listed below them, open (pre-release review: a home owner must see what was dropped or merged
  // without opening anything); so is how a large plot's land was used and which rooms were added for it (gen.large)
  const LAND = new Set(['gen.warn.large', 'gen.warn.added', 'gen.warn.largeKept']); const isChange = (w) => w.key.startsWith('gen.fit.') || LAND.has(w.key);
  const changes = (lastWarn || []).filter(isChange); const rest = (lastWarn || []).filter((w) => !isChange(w));
  const chg = changes.length ? `<div class="hp-warnbox sm-changes"><p><b>${esc(t('simple.changes'))}</b></p><ul>${changes.map((w) => `<li>${esc(t(w.key, w.params))}</li>`).join('')}</ul></div>` : '';
  const warn = rest.length ? `<details class="sm-warn" open><summary>${esc(t('site.gen.warnings', { n: rest.length }))}</summary><ul>${rest.map((w) => `<li>${esc(t(w.key, w.params))}</li>`).join('')}</ul></details>` : '';
  const cv = calcVersionNote(p);
  out.innerHTML = `${lead}<h3>${esc(t('simple.answers'))}</h3>${cv ? `<p class="res-warn res-calcnote">${esc(t('res.calcFrom', cv))}</p>` : ''}<p class="hp-warnbox sm-stale-note" role="status" hidden></p><p class="note">${esc(t('simple.legend'))}</p>${chg}
    <div class="res-cards">${items.map(card).join('')}</div>${warn}
    <p class="hp-warnbox">${esc(t('simple.engineerNote'))}</p>
    <div class="hp-row"><button type="button" data-go="plan">${esc(t('simple.goPlan'))}</button><button type="button" data-go="view3d">${esc(t('simple.go3d'))}</button><button type="button" data-go="engineer">${esc(t('simple.goEngineer'))}</button></div>`;
  host.marks(out, '.res-cards'); return true;
}
/** The panel's buttons (open the plan, the 3D view, engineer mode). */
export function wireNumbers(out, ctx) {
  out.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    if (b.dataset.go === 'engineer') { ctx.setMode('engineer'); ctx.showTab('results'); } else ctx.showTab(b.dataset.go);
  });
}

// The automatic plan drawing is off in the release: the start screen (start.js). A separate function, so that build
// leaves the questions and the generator out (src/app/features.js).
export function mount(el, ctx) { return __HP_GENERATOR__ ? mountQuestions(el, ctx) : mountStart(el, ctx); }

function mountQuestions(el, ctx) {
  const { t, store } = ctx; let visible = false; let shownFor = null; let lastWarn = null; let made = null; // made: the project this view put in the store
  // answers: from the project when it was made here or in the Plot tab, else the defaults
  const fromProject = () => {
    const p = store.get(); const d = simpleDefaults(); const s = p.site || {}; const c = p.climate && p.climate.cityId;
    return { W: s.W ?? d.W, D: s.D ?? d.D, city: c && CITIES[c] ? c : d.city, bedrooms: s.bedrooms ?? d.bedrooms };
  };
  const [qLand, qCity, qBeds] = SIMPLE_QUESTIONS;
  const cityName = (id) => t('site.city.' + id);
  const cities = () => [...qCity.options].sort((a, b) => (a.slice(0, 2) === b.slice(0, 2) ? cityName(a).localeCompare(cityName(b), ctx.lang) : (a.slice(0, 2) === 'IQ' ? -1 : b.slice(0, 2) === 'IQ' ? 1 : a.localeCompare(b))));
  const fld = (f, v) => `<label class="sm-f"><span>${esc(t(f.labelKey))}</span>
      <input type="number" inputmode="decimal" data-q="${f.id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${esc(v)}" aria-describedby="sm-err-${f.id}">
      <span class="sm-err bad" id="sm-err-${f.id}" role="alert"></span></label>`;

  function formHtml(a) {
    return `<form class="sm-form sm-card sm-main" novalidate>
      <div class="sm-card-h"><span class="sm-ic">${icon('land')}</span><span><b>${esc(t('simple.title'))}</b><small>${esc(t('simple.intro'))}</small></span><span class="sm-tag">${esc(t('simple.recommended'))}</span></div>
      <fieldset><legend>${esc(t(qLand.labelKey))}</legend><p class="note">${esc(t(qLand.helpKey))}</p>
        <div class="hp-row">${qLand.fields.map((f) => fld(f, a[f.id])).join('')}</div><p class="note sm-landlim"></p></fieldset>
      <fieldset><legend>${esc(t(qCity.labelKey))}</legend><p class="note">${esc(t(qCity.helpKey))}</p>
        <label class="sm-f"><span class="vh">${esc(t(qCity.labelKey))}</span><select data-q="city" aria-describedby="sm-err-city">${cities().map((id) => `<option value="${esc(id)}" ${id === a.city ? 'selected' : ''}>${esc(cityName(id))}</option>`).join('')}</select>
        <span class="sm-err bad" id="sm-err-city" role="alert"></span></label><p class="note sm-pattern"></p></fieldset>
      <fieldset><legend>${esc(t(qBeds.labelKey))}</legend><p class="note">${esc(t(qBeds.helpKey))}</p>
        ${fld({ id: 'bedrooms', labelKey: qBeds.labelKey, min: qBeds.min, max: qBeds.max, step: 1 }, a.bedrooms)}</fieldset>
      <div class="hp-row"><button type="submit" class="primary" id="sm-make">${esc(t('simple.make'))}</button></div>
      <div id="sm-ask"></div>
    </form>`;
  }

  el.innerHTML = `<div class="sm">
    <h2 class="sm-hero">${esc(t('simple.howStart'))}</h2><p class="note sm-lead">${esc(t('simple.howStartNote'))}</p>
    <div class="sm-grid"><div class="sm-q"></div>
      <div class="sm-alt">
        <section class="sm-card"><div class="sm-card-h"><span class="sm-ic">${icon('draw')}</span><span><b>${esc(t('simple.alt.draw'))}</b><small>${esc(t('simple.alt.drawNote'))}</small></span></div>
          <button type="button" data-sm-go="plan">${icon('chevL', 'sm-dir')}<span>${esc(t('simple.goPlan'))}</span></button></section>
        <section class="sm-card"><div class="sm-card-h"><span class="sm-ic">${icon('photo')}</span><span><b>${esc(t('simple.alt.photo'))}</b><small>${esc(t('simple.alt.photoNote'))}</small></span></div>
          <button type="button" data-sm-go="photo">${icon('chevL', 'sm-dir')}<span>${esc(t('simple.alt.photoGo'))}</span></button></section>
        <section class="sm-card sm-file"><div class="sm-card-h"><span class="sm-ic">${icon('open')}</span><span><b>${esc(t('simple.alt.file'))}</b><small>${esc(t('simple.alt.fileNote'))}</small></span></div>
          <button type="button" data-sm-go="open">${icon('open')}<span>${esc(t('app.open'))}</span></button></section>
      </div></div>
    <section class="sm-out" aria-live="polite"></section>
  </div>`;
  const $ = (s) => el.querySelector(s); const out = $('.sm-out'); const host = createTraceHost(out, ctx);

  function answers() {
    const a = {}; for (const i of el.querySelectorAll('[data-q]')) a[i.dataset.q] = i.tagName === 'SELECT' ? i.value : i.value.trim() === '' ? '' : Number(i.value);
    return a;
  }
  function showErrors(errs) {
    for (const s of el.querySelectorAll('.sm-err')) s.textContent = '';
    for (const i of el.querySelectorAll('[data-q]')) i.removeAttribute('aria-invalid');
    for (const e of errs) {
      const f = e.field || 'W'; const s = el.querySelector('#sm-err-' + f); if (s) s.textContent = (s.textContent ? s.textContent + ' ' : '') + t(e.key, e.params);
      const i = el.querySelector(`[data-q="${f}"]`); if (i) i.setAttribute('aria-invalid', 'true');
    }
  }
  function hints() {
    const a = answers(); if (!CITIES[a.city]) return; const L = landLimits(a.city);
    $('.sm-landlim').textContent = t('simple.landLimits', { w: L.W[0], d: L.D[0], max: L.W[1] });
    $('.sm-pattern').textContent = t('simple.pattern.' + patternOfCity(a.city));
  }

  function make() {
    const a = answers(); const errs = simpleErrors(a); showErrors(errs);
    if (errs.length) { const first = el.querySelector('[aria-invalid=true]'); if (first) first.focus(); return; }
    // the plan is made first (it is cheap): a refusal is shown at once, before the question about replacing the plan
    const r = simpleProject(a);
    if (!r.project) {
      showErrors(r.errors || []); ctx.toast(t((r.errors[0] || {}).key || 'simple.e.generate', (r.errors[0] || {}).params || {}), 'bad');
      const first = el.querySelector('[aria-invalid=true]'); if (first) first.focus(); return;
    }
    const go = () => {
      const cur = store.get(); const p = localizeGenerated(r.project, ctx.lang);
      p.meta.name = cur.meta.name; // the project's own name stays
      const res = store.replace(p, 'simple');
      if (!res.ok) { ctx.toast(t('app.refused', { reason: (res.errors || []).slice(0, 3).join('; ') }), 'bad'); return; }
      if (ctx.editor && ctx.editor.setFloor) ctx.editor.setFloor(0);
      made = store.get(); lastWarn = r.warnings; drawOut(); showNumbers();
    };
    if (store.get().floors.some((F) => F.rooms.length)) {
      askInline($('#sm-ask'), { text: t('simple.replaceAsk'), ok: t('simple.replaceOk'), cancel: t('site.cancel'), onOk: go, onCancel: () => $('#sm-make').focus() });
    } else go();
  }

  // after «ارسم المخطط» the numbers are below the questions: bring them into view and put the focus on their heading,
  // so a screen reader reads them next (Phase 6b)
  function showNumbers() {
    const h = out.querySelector('h3'); if (!h) { $('#sm-make').focus(); return; }
    h.id = 'sm-out-h'; h.tabIndex = -1;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    h.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); h.focus({ preventScroll: true });
  }
  function drawOut() {
    const p = store.get(); shownFor = p; host.reset();
    if (!isSimpleReady(p)) { out.innerHTML = `<p class="note">${esc(t(p.floors.some((F) => F.rooms.length) ? 'simple.noCity' : 'simple.empty'))}</p>`; return; }
    if (renderNumbers(out, host, ctx, p, lastWarn)) stale();
  }
  // answers changed but the plan not made again: the numbers shown are the current plan's, greyed and labelled so
  function stale() {
    const note = out.querySelector('.sm-stale-note'); if (!note) return;
    const p = store.get(); const s = p.site || {}; const a = answers(); const c = p.climate && p.climate.cityId;
    const differs = s.W != null && (a.W !== s.W || a.D !== s.D || a.bedrooms !== s.bedrooms || a.city !== c);
    out.classList.toggle('sm-stale', differs); note.hidden = !differs;
    note.textContent = differs ? t('simple.stale', { w: s.W, d: s.D, city: CITIES[c] ? t('site.city.' + c) : '', beds: s.bedrooms }) : '';
  }
  wireNumbers(out, ctx);

  // the other ways to start: draw by hand, read a plan from a photo (copy-paste to Claude, in the File tab), open a file
  el.querySelector('.sm-alt').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sm-go]'); if (!b) return; const go = b.dataset.smGo;
    if (go === 'plan') ctx.showTab('plan');
    else if (go === 'photo') { ctx.setMode('engineer'); ctx.showTab('file'); const p = document.getElementById('file-prompt'); if (p) p.scrollIntoView({ block: 'center' }); }
    else if (go === 'open') { const o = document.getElementById('btn-open'); if (o) o.click(); }
  });

  function fillForm() {
    $('.sm-q').innerHTML = formHtml(fromProject()); hints();
    $('.sm-form').addEventListener('submit', (e) => { e.preventDefault(); make(); });
    // errors are shown when the button is pressed, not when a field is left: a message appearing on blur moves the
    // button away from under the pointer and the click is lost. Typing in a field clears its own message.
    $('.sm-form').addEventListener('change', (e) => { if (e.target.dataset.q === 'city') hints(); stale(); });
    $('.sm-form').addEventListener('input', (e) => {
      const q = e.target.dataset.q; if (!q) return; e.target.removeAttribute('aria-invalid');
      const m = el.querySelector('#sm-err-' + q); if (m) m.textContent = '';
      stale();
    });
  }
  fillForm();
  store.subscribe(() => { if (visible && store.get() !== shownFor) drawOut(); });
  return {
    // a project changed elsewhere (plan edits, a file, undo): the answers are read again from it, its warnings dropped
    show() { visible = true; const p = store.get(); if (p !== shownFor) { if (p !== made) { lastWarn = null; fillForm(); } drawOut(); } },
    hide() { visible = false; host.close(); },
  };
}
