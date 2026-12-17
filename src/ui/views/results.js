// Results view (Phase 3a): a row of result tabs, the calculation choices, and one trace panel shared by every tab.
// Every number of every tab is drawn with host.num(trace): clicking it shows how it was calculated (ui/trace/trace.js).
//
// Tab module contract (src/ui/results/<tab>.js):
//   export function render(R, ctx, host) → HTML string    R = getResults(project) (core/results/index.js)
//   export function bind?(el, ctx, R, redraw)              optional: wire inputs after the HTML is placed; redraw() redraws
// A tab is recomputed only when shown and only if the project changed (results are cached per project version).
import { calcVersionNote } from '../../core/model/migrate.js';
import { getResults } from '../../core/results/index.js';
import { CHOICES } from '../../core/results/settings.js';
import { setProject } from '../../core/model/ops.js';
import { createTraceHost } from '../trace/trace.js';
import { scaleNoticeHtml, facadeNoticeHtml, wireScale } from './scale.js';
import * as Cooling from '../results/cooling.js';
import * as Sun from '../results/sun.js';
import * as Upgrades from '../results/upgrades.js';
import * as Pv from '../results/pv.js';
import * as Ampere from '../results/ampere.js';
import * as Quantities from '../results/quantities.js';
import * as Electrical from '../results/electrical.js';
import * as Points from '../results/points.js';
import * as Checks from '../results/checks.js';
import * as Assumptions from '../results/assumptions.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const TABS = [['cooling', Cooling], ['sun', Sun], ['upgrades', Upgrades], ['pv', Pv], ['ampere', Ampere], ['quantities', Quantities], ['electrical', Electrical], ['points', Points], ['checks', Checks], ['assumptions', Assumptions]];
const SET_KEYS = ['wall', 'roof', 'interior', 'glass', 'film', 'curtain', 'acUnit', 'masonry'];
const STATUSES = ['verify', 'estimate', 'user', 'design-rule', 'referenced', 'exact'];

export function mount(el, ctx) {
  const { t, store } = ctx; let tab = 'cooling'; let shownFor = null; let visible = false;
  el.innerHTML = `<div class="res">
    <nav class="res-tabs" role="tablist" aria-label="${esc(t('app.tab.results'))}">${TABS.map(([k]) => `<button type="button" role="tab" id="rtab-${k}" aria-controls="res-body" data-rtab="${k}" aria-selected="${k === tab}">${esc(t('res.tab.' + k))}</button>`).join('')}</nav>
    <p class="res-warn res-calcnote" hidden></p>
    <div class="res-scale"></div>
    <details class="res-settings"><summary>${esc(t('res.settings'))} <span class="res-assumed-n"></span></summary><div class="res-set-body"></div></details>
    <p class="res-legend note">${esc(t('res.legend'))} ${STATUSES.map((s) => `<span class="chip st-${s}"><span class="tr-st st-${s}">${esc(t('trace.mark.' + s))}</span> ${esc(t('trace.status.' + s))}</span>`).join(' ')}</p>
    <div id="res-body" class="res-body" role="tabpanel" tabindex="-1"></div>
    <p class="res-time note" aria-live="off"></p>
  </div>`;
  wireScale(el.querySelector('.res-scale'), ctx);
  const body = el.querySelector('.res-body'); const setBody = el.querySelector('.res-set-body'); const host = createTraceHost(body, ctx);

  function settingsHtml(R) {
    const s = R.settings; const def = new Set(s.defaulted || []);
    const sel = (k) => `<label class="res-set"><span>${esc(t('res.set.' + k))}${def.has(k) ? ` <em class="res-assumed">${esc(t('res.assumed'))}</em>` : ''}</span>
      <select data-calc="${k}">${CHOICES[k].map((v) => `<option value="${v}" ${v === s[k] ? 'selected' : ''}>${esc(t(`opt.${k}.${v}`))}</option>`).join('')}</select></label>`;
    return `<div class="res-set-grid">${SET_KEYS.map(sel).join('')}
      <label class="res-set res-check"><input type="checkbox" data-calc="shutters" ${s.shutters ? 'checked' : ''}> <span>${esc(t('res.set.shutters'))}${def.has('shutters') ? ` <em class="res-assumed">${esc(t('res.assumed'))}</em>` : ''}</span></label></div>
      <p class="note">${esc(t('res.assumedNote'))}</p>`;
  }

  function draw() {
    const p = store.get(); shownFor = p;
    // results of this project were last worked out by another calculation version (a file or an autosave): say so
    const cv = calcVersionNote(p); const cn = el.querySelector('.res-calcnote');
    cn.hidden = !cv; cn.textContent = cv ? t('res.calcFrom', cv) : '';
    el.querySelector('.res-scale').innerHTML = scaleNoticeHtml(p, t, 'res-scale') + facadeNoticeHtml(p, t); // a guessed scale; outside windows not read from an elevation
    for (const [k] of TABS) el.querySelector(`#rtab-${k}`).setAttribute('aria-selected', String(k === tab));
    host.reset();
    if (!p.floors.some((F) => F.rooms.length) && tab !== 'assumptions') { body.innerHTML = `<p class="note">${esc(t('res.empty'))}</p>`; setBody.innerHTML = ''; return; }
    let R; const t0 = performance.now();
    try {
      R = getResults(p);
      setBody.innerHTML = settingsHtml(R);
      el.querySelector('.res-assumed-n').textContent = (R.settings.defaulted || []).length ? `(${(R.settings.defaulted || []).length} ${t('res.assumed')})` : '';
      const mod = TABS.find(([k]) => k === tab)[1];
      const html = mod.render(R, ctx, host);
      body.innerHTML = html == null ? `<p class="note">${esc(t('res.notYet'))}</p>` : html;
      host.marks(body);
      if (mod.bind) mod.bind(body, ctx, R, draw);
    } catch (e) {
      body.innerHTML = `<p class="bad">${esc(t('res.error', { msg: e.message }))}</p>`; console.error(e); // eslint-disable-line no-console
    }
    el.querySelector('.res-time').textContent = t('res.time', { ms: Math.round(performance.now() - t0) });
  }

  el.querySelector('.res-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-rtab]'); if (!b) return; tab = b.dataset.rtab; host.close(); draw(); });
  el.querySelector('.res-tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const ks = TABS.map(([k]) => k); const i = ks.indexOf(tab);
    const rtl = !!el.closest('[dir=rtl]'); const step = (e.key === 'ArrowLeft') === rtl ? 1 : -1;
    tab = ks[(i + step + ks.length) % ks.length]; draw(); el.querySelector('#rtab-' + tab).focus(); e.preventDefault();
  });
  setBody.addEventListener('change', (e) => {
    const k = e.target.dataset.calc; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const r = store.dispatch((p) => setProject(p, { calc: { ...(p.calc || {}), [k]: v } }), 'calc ' + k);
    if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad');
  });
  store.subscribe(() => { if (visible && store.get() !== shownFor) draw(); });

  return {
    show() { visible = true; if (store.get() !== shownFor || !body.innerHTML) draw(); },
    hide() { visible = false; host.close(); },
    api: { showResultTab(k) { tab = k; draw(); }, host },
  };
}
