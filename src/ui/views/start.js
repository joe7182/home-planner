// Start screen when the automatic plan drawing is off (src/app/features.js; the release build). Three steps:
//  1. the plot size and the city (the city gives the climate and the sun; the size the share of the land the house covers);
//  2. the plan, one way out of three: from a photo of the owner's or the engineer's drawing (the ready request copied to
//     Claude, its answer pasted back, then checked against the drawing by the user: the reading is not checked by the
//     tool), drawn by hand, or a saved project file; plus an example to try the tool (a plan made up for this tool,
//     copied from no one's drawing; never a design for the user's plot);
//  3. the main numbers of the plan (the same panel as the generator's simple mode: simple.js renderNumbers), or what to
//     do next while there is no plan.
// No alert/confirm/prompt: questions are asked in the page (askInline). Nothing is sent anywhere: copy and paste are
// done by the user.
import { importPlan } from '../../core/model/import.js';
import { setProject } from '../../core/model/ops.js';
import { isSimpleReady } from '../../core/simple/index.js';
import { DEFAULT_CITY } from '../../core/data/cities.js';
import { createTraceHost } from '../trace/trace.js';
import { askInline, CITIES } from './site.js';
import { reportHtml, roomCounts } from './file.js';
import { scaleNoticeHtml, facadeNoticeHtml, wireScale } from './scale.js';
import { floorBox } from '../../core/geometry/walls.js';
import { renderNumbers, wireNumbers } from './simple.js';
import { icon } from '../theme/icons.js';
import EX_SAMPLE from '../examples/sample-10x20.json';
import EX_NARROW from '../examples/sample-7.5x20.json';
import EX_ONE from '../examples/sample-12x20.json';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hasRooms = (p) => p.floors.some((F) => F.rooms.length);
// examples: plans made up for this tool, copied from no one's drawing (the release ships no plan read from a real
// drawing). W × D: the plot each is drawn on. The first, two floors with a stair, is the one every results tab and the
// walk inside are shown on.
export const EXAMPLES = [
  { id: 'sample10x20', plan: EX_SAMPLE, W: 10, D: 20 },
  { id: 'sampleNarrow', plan: EX_NARROW, W: 7.5, D: 20 },
  { id: 'sampleOneFloor', plan: EX_ONE, W: 12, D: 20 },
];
const LIM = { W: [4, 200], D: [6, 200] }; // input guards (the Plot tab's), not reference values

export function mountStart(el, ctx) {
  const { t, store } = ctx; let visible = false; let shownFor = null;
  const cityName = (id) => t('site.city.' + id);
  const cities = [...CITIES].sort((a, b) => (a.id.slice(0, 2) === b.id.slice(0, 2) ? cityName(a.id).localeCompare(cityName(b.id), ctx.lang) : a.id.slice(0, 2) === 'IQ' ? -1 : b.id.slice(0, 2) === 'IQ' ? 1 : a.id.localeCompare(b.id)));
  const climateOf = (id) => { const c = CITIES.find((x) => x.id === id); return c ? { cityId: c.id, lat: c.lat, lon: c.lon, tz: c.tz } : null; };
  const isExample = (p) => !!(p.meta && p.meta.example);
  const num = (id, v) => `<label class="sm-f"><span>${esc(t('start.plot.' + id))}</span>
      <input type="number" inputmode="decimal" id="st-${id}" data-plot="${id}" min="${LIM[id][0]}" max="${LIM[id][1]}" step="0.1" value="${v == null ? '' : esc(v)}" aria-describedby="st-err-${id}">
      <span class="sm-err bad" id="st-err-${id}" role="alert"></span></label>`;
  const step = (n, key, body) => `<li class="st-step" id="st-step-${n}"><h4 class="st-step-h"><span class="st-n" aria-hidden="true">${n}</span>${esc(t(key))}</h4>${body}</li>`;
  const list = (keys) => `<ul class="st-list">${keys.map((k) => `<li>${esc(t(k))}</li>`).join('')}</ul>`;

  el.innerHTML = `<div class="sm st">
    <h2 class="sm-hero">${esc(t('start.hero'))}</h2><p class="note sm-lead">${esc(t('start.lead'))}</p>
    <section class="sm-card st-plot" aria-labelledby="st-plot-h">
      <div class="sm-card-h"><span class="sm-ic">${icon('land')}</span><span><b id="st-plot-h">${esc(t('start.plot.h'))}</b><small>${esc(t('start.plot.note'))}</small></span></div>
      <div class="hp-row st-plot-f"><span class="st-wd"></span>
        <label class="sm-f"><span>${esc(t('start.plot.city'))}</span><select id="st-city">${cities.map((c) => `<option value="${esc(c.id)}">${esc(cityName(c.id))}</option>`).join('')}</select></label></div>
    </section>
    <h3 class="st-h">${esc(t('start.plan.h'))}</h3>
    <div class="sm-grid">
      <section class="sm-card sm-main st-photo" aria-labelledby="st-photo-h">
        <div class="sm-card-h"><span class="sm-ic">${icon('photo')}</span><span><b id="st-photo-h">${esc(t('start.photo.title'))}</b><small>${esc(t('start.photo.sub'))}</small></span></div>
        <ol class="st-steps">
          ${step(1, 'start.photo.s1', list(['start.photo.s1.a', 'start.photo.s1.b', 'start.photo.s1.c', 'start.photo.s1.d']))}
          ${step(2, 'start.photo.s2', `<p class="note">${esc(t('start.photo.s2.note'))}</p>
            <div class="hp-row"><button type="button" class="primary" id="st-copy">${icon('copy')}<span>${esc(t('start.photo.copy'))}</span></button><span id="st-copy-status" class="note" role="status" aria-live="polite"></span></div>
            <details class="st-prompt"><summary>${esc(t('start.photo.show'))}</summary><label class="vh" for="st-prompt">${esc(t('file.photo.label'))}</label><textarea id="st-prompt" rows="10" readonly></textarea></details>`)}
          ${step(3, 'start.photo.s3', `<p class="note">${esc(t('start.photo.s3.note'))}</p>`)}
          ${step(4, 'start.photo.s4', `<label class="hp-block" for="st-paste">${esc(t('start.photo.pasteLabel'))}</label>
            <textarea id="st-paste" rows="5" dir="ltr" spellcheck="false" placeholder='{"version":3,"floors":[…]}'></textarea>
            <div class="hp-row"><button type="button" class="primary" id="st-open">${icon('paste')}<span>${esc(t('start.photo.open'))}</span></button></div>
            <div id="st-ask" class="hp-slot"></div><div id="st-report" aria-live="polite"></div>`)}
          ${step(5, 'start.photo.s5', `<p class="note">${esc(t('start.photo.s5.note'))}</p>${list(['start.photo.s5.a', 'start.photo.s5.b', 'start.photo.s5.c', 'start.photo.s5.d', 'start.photo.s5.e'])}
            <p class="note">${esc(t('start.photo.s5.how'))}</p>
            <div class="hp-row"><button type="button" data-st="plan">${esc(t('start.photo.checkPlan'))}</button><button type="button" data-st="underlay">${esc(t('start.photo.underlay'))}</button></div>`)}
        </ol>
        <p class="hp-warnbox st-must" role="note"><b>${esc(t('start.photo.mustH'))}</b> ${esc(t('start.photo.must'))}</p>
      </section>
      <div class="sm-alt">
        <section class="sm-card" aria-labelledby="st-draw-h"><div class="sm-card-h"><span class="sm-ic">${icon('draw')}</span><span><b id="st-draw-h">${esc(t('simple.alt.draw'))}</b><small>${esc(t('start.draw.note'))}</small></span></div>
          <button type="button" data-st="draw">${icon('chevL', 'sm-dir')}<span>${esc(t('start.draw.go'))}</span></button></section>
        <section class="sm-card sm-file" aria-labelledby="st-file-h"><div class="sm-card-h"><span class="sm-ic">${icon('open')}</span><span><b id="st-file-h">${esc(t('simple.alt.file'))}</b><small>${esc(t('simple.alt.fileNote'))}</small></span></div>
          <button type="button" data-st="open">${icon('open')}<span>${esc(t('app.open'))}</span></button></section>
        <section class="sm-card st-ex" aria-labelledby="st-ex-h"><div class="sm-card-h"><span class="sm-ic">${icon('plan')}</span><span><b id="st-ex-h">${esc(t('start.ex.title'))}</b><small>${esc(t('start.ex.note'))}</small></span></div>
          <div class="st-ex-list">${EXAMPLES.map((x) => `<button type="button" data-ex="${esc(x.id)}">${esc(t('start.ex.' + x.id))}</button>`).join('')}</div>
          <div id="st-ex-ask" class="hp-slot"></div></section>
      </div>
    </div>
    <section class="sm-out" aria-live="polite"></section>
  </div>`;
  const $ = (s) => el.querySelector(s); const out = $('.sm-out'); const host = createTraceHost(out, ctx);
  $('#st-prompt').value = t('file.prompt');

  // ---------- 1 · plot and city: kept in the view, written to the project when valid; an example's own size is not
  // taken as the user's plot
  const ans = { W: null, D: null, city: DEFAULT_CITY };
  function readProject() {
    const p = store.get(); if (isExample(p)) return; const s = p.site || {}; const c = p.climate && p.climate.cityId;
    if (s.W > 0 && s.D > 0) { ans.W = s.W; ans.D = s.D; }
    if (c && CITIES.some((x) => x.id === c)) ans.city = c;
  }
  function fillPlot() {
    const f = document.activeElement; if (f && f.dataset && f.dataset.plot) return; // not while typing
    $('.st-wd').innerHTML = num('W', ans.W) + num('D', ans.D); $('#st-city').value = ans.city;
  }
  const dispatch = (op, label) => { const r = store.dispatch(op, label); if (r && !r.ok) ctx.toast(t('app.refused', { reason: r.error || (r.errors || []).slice(0, 3).join('; ') }), 'bad'); return r && r.ok; };
  /** The plot answers onto a project (a new or opened plan, or the current one): the city when the plan has none or
   *  `force`, the size when both are given and the plan has none or `force`. Pure: returns the changed copy. */
  function withAnswers(p, force) {
    const q = { ...p }; const c = q.climate && q.climate.cityId;
    if (force || !c) q.climate = climateOf(ans.city);
    const s = q.site || {}; if (ans.W > 0 && ans.D > 0 && (force || !(s.W > 0 && s.D > 0))) q.site = { ...s, W: ans.W, D: ans.D };
    return q;
  }
  el.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.plot; const isCity = e.target.id === 'st-city'; if (!k && !isCity) return;
    if (k) {
      const raw = e.target.value.trim(); const v = Number(raw); const m = $('#st-err-' + k); m.textContent = ''; e.target.removeAttribute('aria-invalid');
      if (raw !== '' && (!Number.isFinite(v) || v < LIM[k][0] || v > LIM[k][1])) { m.textContent = t('start.e.num', { min: LIM[k][0], max: LIM[k][1] }); e.target.setAttribute('aria-invalid', 'true'); return; }
      ans[k] = raw === '' ? null : Math.round(v * 100) / 100;
    } else ans.city = e.target.value;
    const p = store.get(); if (isExample(p)) return; // an example keeps its own land
    const q = withAnswers(p, true); const patch = {};
    if (isCity || JSON.stringify(q.climate) !== JSON.stringify(p.climate)) patch.climate = q.climate;
    if (q.site !== p.site && ans.W > 0 && ans.D > 0) patch.site = q.site;
    if (Object.keys(patch).length) dispatch((x) => setProject(x, patch), isCity ? 'city' : 'plot');
  });

  // ---------- 2 · the plan
  /** Open plan text (Claude's answer, an example): checked first (a broken text is reported without asking), then the
   *  question before replacing a plan, then one store step with the plot answers. */
  function openPlan(text, { slot, report, back, example = null, label }) {
    const res = importPlan(text);
    if (res.error) { if (report) report.innerHTML = reportHtml(res, t); if (back) back.focus(); return; }
    const go = () => {
      let p = res.project;
      p = example ? { ...p, meta: { ...p.meta, name: t('start.ex.name', { label: t('start.ex.' + example.id) }), example: example.id } }
        : { ...p, meta: { ...p.meta, name: t('start.photo.name') } }; // a pasted reading is a new drawing: a neutral name, never the replaced plan's (an example's above all)
      if (example) { p = { ...p, climate: p.climate || climateOf(ans.city) }; if (!(p.site && p.site.W > 0)) p.site = { W: example.W, D: example.D }; } else p = withAnswers(p, false);
      const r = store.replace(p, label);
      if (!r.ok) { ctx.toast(t('app.openFailed', { reason: (r.errors || []).slice(0, 3).join('; ') }), 'bad'); return; }
      if (ctx.editor && ctx.editor.setFloor) ctx.editor.setFloor(0);
      if (example) { ctx.toast(t('start.ex.opened', { label: t('start.ex.' + example.id) })); drawOut(); const h = out.querySelector('h3'); if (h) { h.tabIndex = -1; h.focus(); } return; }
      const counts = roomCounts(p, res.report); // rooms and outdoor spaces apart
      // after a reading: coverage needs the plot; offer the house's own outline as a starting plot (said plainly)
      const b = floorBox(p.floors[0]); const hw = b ? { W: Math.round((b.x1 - b.x0) * 100) / 100, D: Math.round((b.y1 - b.y0) * 100) / 100 } : null;
      const plot = !(p.site && p.site.W > 0 && p.site.D > 0) && hw ? `<p class="hp-warnbox st-plotoffer" role="note">${esc(t('start.plot.offer', hw))} <button type="button" data-plot-house="${hw.W}x${hw.D}">${esc(t('start.plot.useHouse', hw))}</button></p>` : '';
      report.innerHTML = `<div class="hp-okbox"><p class="hp-done">${esc(t('start.photo.opened'))} ${esc(t('file.rep.counts', counts))}</p><p><b>${esc(t('start.photo.nowCheck'))}</b></p></div>${plot}
        <details class="st-rep"${res.report.scaleEstimated || (res.report.sizes || []).length ? ' open' : ''}><summary>${esc(t('start.photo.report'))}</summary>${reportHtml(res, t, { simple: true })}</details>`;
      const h = $('#st-step-5 .st-step-h'); h.tabIndex = -1; h.scrollIntoView({ block: 'center' }); h.focus({ preventScroll: true });
    };
    if (hasRooms(store.get())) askInline(slot, { text: example ? t('start.ex.ask') : t('file.ask.replace', { name: store.get().meta.name || '' }), ok: example ? t('start.ex.ok') : t('file.ask.ok'), cancel: t('site.cancel'), onOk: go, onCancel: () => back && back.focus() });
    else go();
  }
  $('#st-open').addEventListener('click', () => {
    const text = $('#st-paste').value;
    if (!text.trim()) { $('#st-report').innerHTML = `<p class="bad">${esc(t('file.paste.empty'))}</p>`; $('#st-paste').focus(); return; }
    openPlan(text, { slot: $('#st-ask'), report: $('#st-report'), back: $('#st-open'), label: 'photo' });
  });
  $('#st-copy').addEventListener('click', async () => {
    const text = t('file.prompt'); const st = $('#st-copy-status');
    const fallback = () => { $('.st-prompt').open = true; const ta = $('#st-prompt'); ta.focus(); ta.select(); try { ta.setSelectionRange(0, ta.value.length); } catch (e) { /* ignore */ } st.textContent = t('file.photo.manual'); };
    try { if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return; } await navigator.clipboard.writeText(text); st.textContent = t('file.photo.copied'); } catch (e) { fallback(); }
  });
  el.addEventListener('click', (e) => {
    const ph = e.target.closest('[data-plot-house]');
    if (ph && el.contains(ph)) {
      const [W, D] = ph.dataset.plotHouse.split('x').map(Number); ans.W = W; ans.D = D;
      if (dispatch((x) => setProject(x, { site: { ...(x.site || {}), W, D } }), 'plot')) { fillPlot(); ph.parentElement.textContent = t('start.plot.used', { W, D }); }
      return;
    }
    const b = e.target.closest('[data-st],[data-ex]'); if (!b || !el.contains(b)) return;
    if (b.dataset.ex) { const x = EXAMPLES.find((q) => q.id === b.dataset.ex); openPlan(JSON.stringify(x.plan), { slot: $('#st-ex-ask'), back: b, example: x, label: 'example' }); return; }
    const go = b.dataset.st;
    if (go === 'plan' || go === 'draw') ctx.showTab('plan');
    else if (go === 'open') { const o = document.getElementById('btn-open'); if (o) o.click(); }
    else if (go === 'underlay') { ctx.setMode('engineer'); ctx.showTab('site'); const h = document.getElementById('site-h-ul'); if (h) { h.tabIndex = -1; h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); } }
  });

  // ---------- 3 · the numbers, or what to do next
  function drawOut() {
    const p = store.get(); shownFor = p; host.reset();
    if (!isSimpleReady(p)) {
      const key = hasRooms(p) ? (p.climate && p.climate.cityId ? 'start.noRoom' : 'start.noCity') : 'start.empty';
      out.innerHTML = `<div class="st-next"><h3>${esc(t('start.next.h'))}</h3><p>${esc(t(key))}</p></div>`; return;
    }
    const lead = (isExample(p) ? `<p class="hp-warnbox st-exnote" role="note">${esc(t('start.ex.banner'))}</p>` : '') + scaleNoticeHtml(p, t, 'st-scale') + facadeNoticeHtml(p, t);
    renderNumbers(out, host, ctx, p, null, lead);
  }
  wireNumbers(out, ctx); wireScale(out, ctx);
  readProject(); fillPlot();
  store.subscribe(() => { if (visible && store.get() !== shownFor) { readProject(); fillPlot(); drawOut(); } });
  return {
    show() { visible = true; const p = store.get(); if (p !== shownFor) { readProject(); fillPlot(); drawOut(); } },
    hide() { visible = false; host.close(); },
  };
}
