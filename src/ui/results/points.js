// Points tab (Phase 7): where each electrical point goes, floor by floor.
//   - the points plan (core/export/points-draw.js, the same drawing as the printed report): tap a point or a piece of
//     furniture to select it; drag it along its wall to move it (mouse, pen or finger)
//   - the selected point: its wall, reference, distance, height, circuit, and any rule it breaks; type a new distance or
//     height, or put it back where the rule places it. A moved point is "yours": it keeps its place when the plan is
//     recalculated as long as its wall still exists. A rule it breaks is shown, never corrected silently.
//   - the selected furniture (bed, TV, wardrobe, worktop, shower): move it along its wall; the points around it follow
//   - the elevation of the selected wall (doors, windows, furniture, each point at its height)
//   - the points schedule, room by room (a table; cards on a phone)
// The view state (floor, selection) lives here, across redraws; the edits live in the project (setPointEdit, setFurniture).
import { pointsPlanSvg, elevationSvg, scheduleRows, wallPoints, wallWords, refWords, pointLabel, m2, planExtent, rulesList } from '../../core/export/points-draw.js';
import { setPointEdit, setFurniture, setLightSwitch } from '../../core/model/ops.js';
import { val } from '../../core/assumptions/registry.js';
import { floorH } from '../../core/geometry/heights.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const S = { floor: null, sel: null, anchor: null, face: null }; // view state, kept across redraws
const lightsOf = (F) => (F.points || []).filter((p) => (p.type === 'light' || p.type === 'strip' || p.type === 'wlight') && p.id);
/** Reset the view state (tests; a new project). */
export function resetView() { S.floor = null; S.sel = null; S.anchor = null; S.face = null; }

function floorOf(R, project) {
  const E = R.electrical().E; const fls = project.floors.filter((f) => f.rooms.length);
  if (!fls.some((f) => f.id === S.floor)) S.floor = fls.length ? fls[0].id : null;
  const fl = project.floors.find((f) => f.id === S.floor); const F = fl && E.floors.find((x) => x.id === fl.id);
  return { E, fl, F, fls };
}

export function render(R, ctx) {
  const { t } = ctx; const project = R.project || ctx.store.get();
  const { E, fl, F, fls } = floorOf(R, project); if (!fl || !F) return null;
  const pts = wallPoints(F); const faceBy = new Map((F.faces || []).map((f) => [f.key, f]));
  if (S.sel && !pts.some((p) => p.id === S.sel) && !lightsOf(F).some((p) => p.id === S.sel)) S.sel = null;
  if (S.anchor && !(F.furniture || []).some((a) => a.key === S.anchor)) S.anchor = null;
  const P = S.sel && pts.find((p) => p.id === S.sel); const A = S.anchor && (F.furniture || []).find((a) => a.key === S.anchor);
  const withPts = (F.faces || []).filter((f) => pts.some((p) => p.face === f.key));
  if (P) S.face = P.face; else if (A) S.face = A.face;
  if (!faceBy.has(S.face) || !withPts.some((f) => f.key === S.face)) S.face = withPts.length ? withPts[0].key : null;
  const roomName = (id) => (fl.rooms.find((r) => r.id === id) || {}).name || '';
  const H = floorH(project, project.floors.indexOf(fl)); const zones = val('elec.bathZones', project.assumptions || {});

  const floorSel = fls.length > 1 ? `<label class="pt-floor">${esc(t('pt.ui.floor'))} <select data-pt-floor>${fls.map((f) => `<option value="${esc(f.id)}" ${f.id === S.floor ? 'selected' : ''}>${esc(E.floors.find((x) => x.id === f.id)?.name || f.name || f.id)}</option>`).join('')}</select></label>` : '';
  const nBad = pts.filter((p) => (p.checks || []).length).length;
  const rules = `<details class="note pt-rules"><summary>${esc(t('pt.rules.h'))}</summary><ul>${rulesList(R.ov, t).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
  const head = `<p class="note">${esc(t('pt.note.accuracy'))}</p>${rules}${floorSel}
    <p class="pt-count ${nBad ? 'res-warn' : 'note'}">${esc(t('pt.ui.count', { n: pts.length, bad: nBad }))}</p>`;
  // symbols about the same size on screen whatever the house size: the drawing fills ~700 px (wider on a phone: it scrolls)
  const ex = planExtent(fl); const K = Math.max(1.2, (ex ? ex.w : 10) / 7);
  const plan = `<div class="pt-plan-wrap" dir="ltr" tabindex="0" aria-label="${esc(t('pt.planAria', { floor: fl.name || '' }))}">${pointsPlanSvg(fl, F, { t, sel: S.sel, selAnchor: S.anchor, k: K })}</div><p class="note pt-hint">${esc(t('pt.ui.hint'))}</p>`;

  let panel = `<section class="res-card pt-panel" aria-live="polite"><p class="note">${esc(t('pt.ui.none'))}</p></section>`;
  if (P) {
    const f = faceBy.get(P.face); const c = (F.circuits || []).find((x) => x.id === P.circuit);
    const checks = (P.checks || []).map((v) => `<li>${esc(t('pt.rule.' + v))}</li>`).join('');
    panel = `<section class="res-card pt-panel" aria-labelledby="pt-sel-h"><h3 id="pt-sel-h"><span class="ltr">${esc(pointLabel(P))}</span> · ${esc(t('pt.type.' + (P.rule || P.type)))} · <bdi>${esc(roomName(P.roomId))}</bdi></h3>
      <p>${esc(wallWords(f ? f.label : P.wall, t))} · ${esc(t('pt.ui.refLine', { d: m2(P.ref && P.ref.d), ref: refWords(P.ref, t) }))}</p>
      <div class="pt-form">
        <label>${esc(t('pt.col.offset'))} (m) <input type="number" step="0.01" min="0" max="${f ? f.len : ''}" data-pt-off value="${m2(P.offset)}" inputmode="decimal"></label>
        <label>${esc(t('pt.col.z'))} (m) <input type="number" step="0.01" min="0" max="${H}" data-pt-z value="${m2(P.z)}" inputmode="decimal"></label>
        ${P.user ? `<button type="button" class="btn" data-pt-reset>${esc(t('pt.ui.reset'))}</button>` : ''}
      </div>
      <p class="note">${esc(t('pt.ui.wallLen', { len: m2(f && f.len) }))} · ${esc(t('pt.col.circuit'))}: <span class="ltr">${esc(P.rule === 'board' ? t('pt.board.main') : P.circuit || t('pt.noCircuit'))}</span>${c ? ` · ${esc(t('pt.col.breaker'))} <span class="ltr">${esc(c.In)} A</span>` : ''} · ${esc(P.user ? t('pt.ui.byUser') : t('pt.ui.byRule'))}</p>
      ${checks ? `<div class="res-warn" role="note"><strong>${esc(t('pt.col.checks'))}:</strong><ul>${checks}</ul><p class="note">${esc(t('pt.ui.checksNote'))}</p></div>` : `<p class="note pt-ok">${esc(t('pt.ui.ok'))}</p>`}
    </section>`;
  } else if (S.sel && lightsOf(F).some((p) => p.id === S.sel)) {
    // a ceiling light or strip: the switch that works it (the tool's convention, or the user's choice)
    const LT = lightsOf(F).find((p) => p.id === S.sel); const sws = (F.points || []).filter((q) => q.type === 'switch');
    panel = `<section class="res-card pt-panel" aria-labelledby="pt-sel-h"><h3 id="pt-sel-h">${esc(t('pt.type.' + LT.type))} · <bdi>${esc(roomName(LT.roomId))}</bdi></h3>
      <div class="pt-form"><label>${esc(t('pt.ui.switch'))} <select data-pt-sw>${sws.map((s) => `<option value="${esc(s.id)}" ${s.id === LT.sw ? 'selected' : ''}>${esc(pointLabel(s))} · ${esc(roomName(s.roomId))}</option>`).join('')}</select></label>
        ${LT.swBy === 'user' ? `<button type="button" class="btn" data-pt-swreset>${esc(t('pt.ui.swReset'))}</button>` : ''}</div>
      <p class="note">${esc(LT.swBy === 'user' ? t('pt.by.user') : t('pt.by.rule'))} · ${esc(t('pt.ui.swNote'))}</p></section>`;
  } else if (A) {
    const f = faceBy.get(A.face);
    panel = `<section class="res-card pt-panel" aria-labelledby="pt-sel-h"><h3 id="pt-sel-h">${esc(t('pt.furn.' + A.type))} · <bdi>${esc(roomName(A.roomId))}</bdi></h3>
      <p>${esc(wallWords(f ? f.label : '', t))} · ${esc(t('pt.ui.furnLen', { len: m2(A.len) }))}</p>
      <div class="pt-form"><label>${esc(t('pt.ui.furnOffset'))} (m) <input type="number" step="0.01" min="0" max="${f ? f.len : ''}" data-an-off value="${m2(A.offset)}" inputmode="decimal"></label>
        ${A.user ? `<button type="button" class="btn" data-an-reset>${esc(t('pt.ui.reset'))}</button>` : ''}</div>
      <p class="note">${esc(t('pt.ui.furnNote'))}</p></section>`;
  }

  const fsel = withPts.length ? `<label class="pt-wallsel">${esc(t('pt.ui.wall'))} <select data-pt-face>${withPts.map((f) => `<option value="${esc(f.key)}" ${f.key === S.face ? 'selected' : ''}>${esc(roomName(f.roomId))} · ${esc(wallWords(f.label, t))}</option>`).join('')}</select></label>` : '';
  const face = S.face && faceBy.get(S.face);
  const elev = face ? `<div class="pt-elev-wrap" dir="ltr">${elevationSvg(face, F, H, { t, sel: S.sel, zones })}</div>` : '';

  const dropped = (F.dropped || []).length ? `<p class="res-warn">${esc(t('pt.ui.dropped', { n: F.dropped.length }))}</p>` : '';
  const cols = ['mark', 'type', 'wall', 'ref', 'd', 'offset', 'z', 'circuit', 'breaker', 'checks'];
  const colName = (k) => (k === 'mark' ? t('xt.col.mark') : k === 'type' ? t('xt.col.type') : t('pt.col.' + k));
  const sched = scheduleRows(E, t).filter((g) => g.fi === E.floors.indexOf(F)).map((g) => `<h4><bdi>${esc(g.room || '')}</bdi></h4>
    <div class="res-scroll"><table class="res-tab pt-sched"><thead><tr>${cols.map((k) => `<th scope="col">${esc(colName(k))}${['d', 'offset', 'z'].includes(k) ? ' (m)' : k === 'breaker' ? ' (A)' : ''}</th>`).join('')}</tr></thead><tbody>
    ${g.rows.map((x) => `<tr class="${x.id === S.sel ? 'pt-row-sel' : ''}${x.checks ? ' pt-row-bad' : ''}" ${x.offset != null ? `data-pt-row="${esc(x.id)}" tabindex="0"` : ''}>
      <th scope="row" data-l="${esc(colName('mark'))}"><span class="ltr">${esc(x.label)}</span>${x.user ? ` <span class="chip st-user">${esc(t('pt.by.user'))}</span>` : ''}</th>
      <td data-l="${esc(colName('type'))}">${esc(x.type)}</td><td data-l="${esc(colName('wall'))}">${esc(x.wallWords)}</td><td data-l="${esc(colName('ref'))}">${esc(x.ref)}</td>
      <td class="num" data-l="${esc(colName('d'))}">${x.d != null ? m2(x.d) : ''}</td><td class="num" data-l="${esc(colName('offset'))}">${x.offset != null ? m2(x.offset) : ''}</td>
      <td class="num" data-l="${esc(colName('z'))}">${m2(x.z)}</td><td data-l="${esc(colName('circuit'))}"><span class="ltr">${esc(x.circuit)}</span></td>
      <td class="num" data-l="${esc(colName('breaker'))}">${x.breaker != null ? esc(x.breaker) : ''}</td><td data-l="${esc(colName('checks'))}" class="${x.checks ? 'pt-flag' : ''}">${esc(x.checks)}</td></tr>`).join('')}
    </tbody></table></div>`).join('');

  return `<div class="pt">${head}
    <div class="pt-top"><div class="pt-left">${plan}</div><div class="pt-right">${panel}<div class="pt-elev">${fsel}${elev}</div></div></div>
    ${dropped}<h3>${esc(t('pt.title'))}</h3><p class="note">${esc(t('pt.note.method'))}</p>${sched}
    <p class="note">${esc(t('pt.note.status'))}</p></div>`;
}

export function bind(el, ctx, R, redraw) {
  const { store, t } = ctx; const project = R.project || store.get();
  const { fl, F } = floorOf(R, project); if (!fl || !F) return;
  const faceBy = new Map((F.faces || []).map((f) => [f.key, f])); const pts = wallPoints(F);
  const dispatch = (fn, label) => { const r = store.dispatch(fn, label); if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad'); return r.ok; };
  // a typed or dragged distance keeps the height as it was (yours if you set one, else the rule's)
  const zOf = (P) => { const e = (project.electrical && project.electrical.points || {})[P.id]; return e && e.z != null ? e.z : undefined; };
  const savePoint = (P, offset, z) => {
    const f = faceBy.get(P.face); if (!f) return;
    if (!Number.isFinite(offset) || offset < 0 || offset > f.len + 1e-9) { ctx.toast(t('pt.ui.badOffset', { len: m2(f.len) }), 'bad'); redraw(); return; }
    if (z !== undefined && (!Number.isFinite(z) || z < 0 || z > 10)) { ctx.toast(t('pt.ui.badZ'), 'bad'); redraw(); return; }
    if (Math.abs(offset - P.offset) < 0.005 && (z === undefined || Math.abs(z - P.z) < 0.005) && P.user) return;
    dispatch((p) => setPointEdit(p, P.id, { face: P.face, offset, ...(z !== undefined ? { z } : {}) }), 'point ' + P.id);
  };
  const saveAnchor = (A, offset) => {
    const f = faceBy.get(A.face); if (!f) return;
    if (!Number.isFinite(offset) || offset < 0 || offset > f.len + 1e-9) { ctx.toast(t('pt.ui.badOffset', { len: m2(f.len) }), 'bad'); redraw(); return; }
    if (Math.abs(offset - A.offset) < 0.005) return;
    dispatch((p) => setFurniture(p, A.key, { face: A.face, offset }), 'furniture ' + A.key);
  };

  el.querySelector('[data-pt-floor]')?.addEventListener('change', (e) => { S.floor = e.target.value; S.sel = null; S.anchor = null; S.face = null; redraw(); });
  el.querySelector('[data-pt-face]')?.addEventListener('change', (e) => { S.face = e.target.value; S.sel = null; S.anchor = null; redraw(); });
  const P = S.sel && pts.find((p) => p.id === S.sel); const A = S.anchor && (F.furniture || []).find((a) => a.key === S.anchor);
  const num = (sel) => { const i = el.querySelector(sel); return i ? Number(String(i.value).replace(',', '.')) : NaN; };
  const LT = S.sel && lightsOf(F).find((p) => p.id === S.sel);
  if (LT) {
    el.querySelector('[data-pt-sw]')?.addEventListener('change', (e) => dispatch((p) => setLightSwitch(p, LT.id, e.target.value), 'light switch ' + LT.id));
    el.querySelector('[data-pt-swreset]')?.addEventListener('click', () => dispatch((p) => setLightSwitch(p, LT.id, null), 'light switch reset ' + LT.id));
  }
  if (P) {
    el.querySelector('[data-pt-off]')?.addEventListener('change', () => savePoint(P, num('[data-pt-off]'), zOf(P)));
    el.querySelector('[data-pt-z]')?.addEventListener('change', () => savePoint(P, P.offset, num('[data-pt-z]')));
    el.querySelector('[data-pt-reset]')?.addEventListener('click', () => dispatch((p) => setPointEdit(p, P.id, null), 'point reset ' + P.id));
  }
  if (A) {
    el.querySelector('[data-an-off]')?.addEventListener('change', () => saveAnchor(A, num('[data-an-off]')));
    el.querySelector('[data-an-reset]')?.addEventListener('click', () => dispatch((p) => setFurniture(p, A.key, null), 'furniture reset ' + A.key));
  }
  el.querySelectorAll('[data-pt-row]').forEach((row) => {
    const go = () => { S.sel = row.dataset.ptRow; S.anchor = null; redraw(); el.querySelector('.pt-plan-wrap')?.scrollIntoView({ block: 'nearest' }); };
    row.addEventListener('click', go); row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });

  // plan: tap selects; drag moves along the wall (the offset is the projection on the wall line, to the centimetre)
  const svg = el.querySelector('.pt-plan-wrap svg'); if (!svg) return;
  let drag = null;
  const toModel = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [q.x, q.y]; };
  svg.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('[data-pt], [data-anchor]'); if (!g) return;
    const isPt = g.hasAttribute('data-pt'); const id = isPt ? g.dataset.pt : g.dataset.anchor;
    const item = isPt ? pts.find((p) => p.id === id) : (F.furniture || []).find((a) => a.key === id);
    if (isPt && !item) { if (lightsOf(F).some((p) => p.id === id)) { S.sel = id; S.anchor = null; redraw(); } return; } // a ceiling light: chosen, not moved
    if (!item || !faceBy.get(item.face)) return;
    const q = toModel(e); if (!q) return;
    drag = { g, isPt, item, f: faceBy.get(item.face), q0: q, moved: false, off: item.offset }; g.setPointerCapture?.(e.pointerId); e.preventDefault();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return; const q = toModel(e); if (!q) return; const { f } = drag;
    const d = (q[0] - drag.q0[0]) * f.u[0] + (q[1] - drag.q0[1]) * f.u[1];
    if (!drag.moved && Math.abs(d) < 0.05) return; drag.moved = true;
    drag.off = Math.round(Math.min(f.len, Math.max(0, drag.item.offset + d)) * 100) / 100;
    const s = drag.off - drag.item.offset; drag.g.setAttribute('transform', `translate(${s * f.u[0]} ${s * f.u[1]})`);
    svg.setAttribute('aria-description', t('pt.ui.dragAt', { d: m2(drag.off) }));
  });
  const end = () => {
    if (!drag) return; const { isPt, item, moved, off } = drag; drag = null;
    if (!moved) { if (isPt) { S.sel = item.id; S.anchor = null; } else { S.anchor = item.key; S.sel = null; } redraw(); return; }
    if (isPt) { S.sel = item.id; S.anchor = null; savePoint(item, off, zOf(item)); } else { S.anchor = item.key; S.sel = null; saveAnchor(item, off); }
    redraw();
  };
  // a finger on a point or a piece of furniture moves it, not the page
  svg.addEventListener('touchstart', (e) => { if (e.target.closest && e.target.closest('[data-pt], [data-anchor]')) e.preventDefault(); }, { passive: false });
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', () => { drag = null; redraw(); });
}
