// The estimated-scale notice (calculation 0.11.0): a plan read from a photo with no written dimensions has every size
// resting on the scale Claude guessed. The notice says so, with the overall size it assumed, and offers "set one real
// length": the owner picks the overall width or depth, or one room side (measured inside), types the real value, and
// the whole plan is scaled (core/model/ops.js rescalePlan; one undoable step). Shown on the start screen and above
// the results while the scale is estimated.
import { rescalePlan, setProject } from '../../core/model/ops.js';
import { floorBox } from '../../core/geometry/walls.js';
import { clearRooms, planWalls } from '../../core/geometry/clear.js';
import { bbox } from '../../core/geometry/polygon.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r2 = (v) => Math.round(v * 100) / 100;
const LIM = [0.5, 200]; // input guard (m), not a reference value

/** True while the plan's sizes rest on a guessed scale. */
export const scaleEstimated = (p) => !!(p && p.meta && p.meta.scale && p.meta.scale.estimated);

/** The lengths the owner can set: overall width and depth, and each room's inside width and depth (ground floor). */
function choices(p) {
  const out = []; const F = p.floors[0]; if (!F) return out; const b = floorBox(F); if (!b) return out;
  out.push({ v: 'width', what: 'width', now: r2(b.x1 - b.x0) }, { v: 'depth', what: 'depth', now: r2(b.y1 - b.y0) });
  const T = planWalls(p); const C = T ? clearRooms(F, T) : null;
  for (const r of F.rooms) {
    if (r.partOf != null || r.type !== 'room') continue;
    const P = (C && C.rooms.get(r.id).poly) || r.poly; const q = bbox(P);
    out.push({ v: r.id + ':w', what: 'room', room: r.id, axis: 'w', name: r.name, now: r2(q.x1 - q.x0) }, { v: r.id + ':h', what: 'room', room: r.id, axis: 'h', name: r.name, now: r2(q.y1 - q.y0) });
  }
  return out;
}

/** The notice with its form ('' when the scale is not estimated). `id`: a prefix unique on the page. */
export function scaleNoticeHtml(p, t, id) {
  if (!scaleEstimated(p)) return '';
  const s = p.meta.scale; const C = choices(p);
  const label = (c) => (c.what === 'room' ? t('scale.room', { room: c.name, depth: c.axis === 'h', v: c.now }) : t('scale.' + (c.what === 'width' ? 'w' : 'd'), { v: c.now }));
  return `<div class="hp-warnbox sc-note" role="note" data-scale-form="${esc(id)}">
    <p><b>${esc(t('scale.h'))}</b> ${esc(t('scale.note', { W: s.W, D: s.D, basis: s.basis || '' }))}</p>
    <div class="hp-row sc-row">
      <label class="sm-f"><span>${esc(t('scale.what'))}</span><select id="${esc(id)}-what">${C.map((c) => `<option value="${esc(c.v)}">${esc(label(c))}</option>`).join('')}</select></label>
      <label class="sm-f"><span>${esc(t('scale.real'))}</span><input type="number" inputmode="decimal" id="${esc(id)}-real" min="${LIM[0]}" max="${LIM[1]}" step="0.01" aria-describedby="${esc(id)}-err"></label>
      <button type="button" class="primary" data-scale-apply="${esc(id)}">${esc(t('scale.apply'))}</button>
    </div>
    <p class="sm-err bad" id="${esc(id)}-err" role="alert"></p>
  </div>`;
}

/** Plan-only reading (Model and drawings): the outside windows were not read from an elevation, so their sizes, sills
 *  and heights are guesses, and the cooling rests on that glass. Shown on the start screen and above the results until
 *  the owner says the windows are checked (meta.facade 'checked'; one undoable step). */
export const facadeGuessed = (p) => !!(p && p.meta && p.meta.facade === 'plan-only');
export function facadeNoticeHtml(p, t) {
  if (!facadeGuessed(p)) return '';
  return `<div class="hp-warnbox sc-facade" role="note"><p><b>${esc(t('facade.h'))}</b> ${esc(t('facade.note'))}</p>
    <div class="hp-row"><button type="button" data-facade-ok>${esc(t('facade.ok'))}</button></div></div>`;
}

/** Wire every notice inside `el` (delegated: call once per container). */
export function wireScale(el, ctx) {
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-facade-ok]') && el.contains(e.target)) {
      const r = ctx.store.dispatch((p) => setProject(p, { facade: 'checked' }), 'facade');
      if (r && r.ok) ctx.toast(ctx.t('facade.done')); return;
    }
    const b = e.target.closest('[data-scale-apply]'); if (!b || !el.contains(b)) return;
    const id = b.dataset.scaleApply; const { t, store } = ctx;
    const inp = el.querySelector('#' + id + '-real'), sel = el.querySelector('#' + id + '-what'), err = el.querySelector('#' + id + '-err');
    err.textContent = ''; inp.removeAttribute('aria-invalid');
    const v = Number(String(inp.value).trim());
    if (!Number.isFinite(v) || v < LIM[0] || v > LIM[1]) { err.textContent = t('scale.e', { min: LIM[0], max: LIM[1] }); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
    const c = choices(store.get()).find((x) => x.v === sel.value); if (!c) return;
    let k = null;
    const r = store.dispatch((p) => { const q = rescalePlan(p, { what: c.what, real: v, fi: 0, room: c.room, axis: c.axis }); k = q.meta.scale.confirmed.k; return q; }, 'scale');
    if (r && !r.ok && /^bad-scale/.test(r.error || '')) { err.textContent = t('scale.far'); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
    if (!r || !r.ok) { ctx.toast(t('app.refused', { reason: (r && (r.error || (r.errors || []).slice(0, 3).join('; '))) || '' }), 'bad'); return; }
    // in plain words: how much larger or smaller, and the house's overall size now (not the raw factor)
    const box = floorBox(store.get().floors[0]); const d = Math.abs(k - 1) * 100;
    ctx.toast(t('scale.done', { same: d < 0.05, larger: k > 1, pct: d < 1 ? (Math.round(d * 10) / 10).toFixed(1) : Math.round(d), W: box ? r2(box.x1 - box.x0) : '', D: box ? r2(box.y1 - box.y0) : '' }));
  });
}
