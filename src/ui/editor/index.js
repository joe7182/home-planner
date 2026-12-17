// Plan editor (Phase 2): floors bar, SVG plan canvas with tools, inspector, room list and an "add room" form.
// Contract (see src/ui/app.js): mount(el, ctx) → { show(ctx), hide(), api }.
// api: setFloor(fi), floorIndex(), refresh(), onFloorChange(cb) → unsubscribe, pickPoints(n, promptText) → Promise of
//      [[x, y], …] in plan metres (not snapped) or null (Esc / cancel); plus setTool, tool, select, selection, view, fit,
//      planToClient (used by tests and other views).
// Every project change goes through ctx.store.dispatch with the pure ops of core/model/ops.js; drags are one gesture.
import * as O from '../../core/model/ops.js';
import { TYPES, KINDS, ROLE_KINDS, OPEN_SPACE_KINDS } from '../../core/model/kinds.js';
const NOT_ROOM = new Set(['stairs', 'pool', 'deck', 'lawn', 'planting']); // stairs have their own type; a pool, deck, lawn or planting bed is an open space
import { curvedStairGeom } from '../../core/geometry/stairs.js';
import { area, rectPoly, r2 } from '../../core/geometry/polygon.js';
import * as H from '../../core/geometry/hit.js';
import { drawFloor, drawGrid, esc, analyse } from './draw.js';
import { icon } from '../theme/icons.js';

const TOOLS = [['select', 'KeyV', 'V'], ['pan', 'KeyH', 'H'], ['rect', 'KeyR', 'R'], ['poly', 'KeyP', 'P'], ['corners', 'KeyC', 'C'],
  ['door', 'KeyD', 'D'], ['window', 'KeyW', 'W'], ['opening', 'KeyO', 'O'], ['stairs', 'KeyS', 'S'], ['part', 'KeyA', 'A']];
const SNAPS = [0.5, 0.25, 0.1, 0.05, 0];
const SIDES = ['N', 'E', 'S', 'W'];
const X_FIELDS = { screen: ['x1', 'y1', 'x2', 'y2', 'h', 'sill'], stair: ['x', 'y', 'w', 'd', 'rise'] }; // floors[i].extras, as validate.js reads them
const OPEN_KINDS = OPEN_SPACE_KINDS;
const MIN_SIDE = 0.2; // m: smaller rectangles are taken as a click, not a room
const DRAG_PX = 3; // pointer travel before a press becomes a drag
const REPLACED = new Set(['open', 'new', 'restore', 'replace']);
const OP_DEFAULT = { door: { h: 2.1, sill: 0 }, opening: { h: 2.1, sill: 0 }, window: { h: 1.2, sill: 0.9 } };
const num = (v) => { const x = parseFloat(String(v).replace(',', '.')); return Number.isFinite(x) ? x : null; };
const f2 = (v) => (Math.round(v * 100) / 100).toString();

export function mount(el, ctx0) {
  let ctx = ctx0; const store = ctx.store;
  const t = (k, p) => ctx.t(k, p);
  const hasKey = (k) => { try { ctx.t(k, {}); return true; } catch { return false; } };
  const st = {
    fi: 0, tool: 'select', snap: 0.1, grid: true, view: { scale: 40, cx: 6, cy: 6 }, fitted: false, needFit: true,
    sel: { rooms: new Set(), ops: new Set(), vertex: null }, draft: null, drag: null, pick: null, hover: null, space: false,
    floorUi: null, cutD: 0.5, analysis: null, pickCancel: null, toastedRefusal: false,
  };
  const floorCbs = new Set(); const ulSizes = new Map();

  el.innerHTML = shell();
  const $ = (s) => el.querySelector(s);
  const svg = $('.ed-svg'), gGrid = $('.ed-g-grid'), gPlan = $('.ed-g-plan'), gSel = $('.ed-g-sel'), gTool = $('.ed-g-tool');
  const stage = $('.ed-stage');

  function shell() {
    const TI = { select: 'select', pan: 'pan', rect: 'rect', poly: 'poly', corners: 'corners', door: 'door', window: 'window', opening: 'opening', stairs: 'stairs', part: 'part' };
    // tool rail: icon + name (+ key); the name shows under the icon in simple mode and as a tip on hover/focus in engineer mode
    const tb = TOOLS.map(([k, , L], i) => `${i === 2 || i === 5 || i === 8 ? '<span class="ed-sep" aria-hidden="true"></span>' : ''}<button type="button" class="ed-tool" data-tool="${k}" aria-label="${esc(t('ed.tool.' + k))}" aria-pressed="${k === 'select'}" aria-keyshortcuts="${L}" aria-describedby="ed-tip-${k}">${icon(TI[k])}<span class="ed-tl">${esc(t('ed.tool.' + k))}</span><kbd>${L}</kbd><span class="ed-tip" id="ed-tip-${k}" role="tooltip"><b>${esc(t('ed.tool.' + k))}</b> <kbd>${L}</kbd><br>${esc(t('ed.hint.' + k))}</span></button>`).join('');
    const snaps = SNAPS.map((g) => `<option value="${g}"${g === 0.1 ? ' selected' : ''}>${g ? esc(t('ed.snapM', { g })) : esc(t('ed.snapOff'))}</option>`).join('');
    const kinds = KINDS.filter((k) => !NOT_ROOM.has(k)).map((k) => `<option value="k:${k}">${esc(t('ed.kind.' + k))}</option>`).join('')
      + `<optgroup label="${esc(t('ed.otherTypes'))}">${TYPES.filter((x) => x !== 'room').map((x) => `<option value="t:${x}">${esc(t('ed.type.' + x))}</option>`).join('')}</optgroup>`;
    const fld = (id, label, val, step = '0.05') => `<label class="ed-num">${esc(label)} <input id="ed-add-${id}" name="${id}" type="number" step="${step}" value="${val}" dir="ltr" required></label>`;
    const fb = (act, ic, label) => `<button type="button" class="ed-fbtn" data-act="${act}" aria-label="${esc(label)}" title="${esc(label)}">${icon(ic)}<span class="ed-fbl">${esc(label)}</span></button>`;
    return `<div class="ed" data-side="open">
  <div class="ed-tools ed-rail" role="group" aria-label="${esc(t('ed.tools'))}">${tb}</div>
  <div class="ed-stage">
    <svg class="ed-svg" tabindex="0" role="application" aria-label="${esc(t('ed.canvas'))}" aria-describedby="ed-hint" xmlns="http://www.w3.org/2000/svg" data-tool="select">
      <g class="ed-g-grid"></g><g class="ed-g-plan"></g><g class="ed-g-sel"></g><g class="ed-g-tool"></g>
    </svg>
    <div class="ed-top">
      <div class="ed-floors ed-float" role="group" aria-label="${esc(t('ed.floors'))}">
        <span class="ed-ttl">${esc(t('ed.floors'))}</span><span class="ed-ftabs"></span>
        ${fb('floor-add', 'plus', t('ed.floorAdd'))}${fb('floor-copy', 'copy', t('ed.floorCopy'))}${fb('floor-rename', 'pencil', t('ed.floorRename'))}${fb('floor-del', 'trash', t('ed.floorDelete'))}
        <span class="ed-finline"></span>
      </div>
      <div class="ed-viewset ed-float">
        <label class="ed-snapl" title="${esc(t('ed.snap'))}">${icon('snap')}<span class="vh">${esc(t('ed.snap'))}</span><select class="ed-snap" aria-label="${esc(t('ed.snap'))}">${snaps}</select></label>
        <label class="ed-chk" title="${esc(t('ed.grid'))}"><input type="checkbox" class="ed-gridchk" checked> ${icon('grid')}<span class="ed-fbl">${esc(t('ed.grid'))}</span></label>
      </div>
    </div>
    <div class="ed-north" aria-hidden="true"></div>
    <div class="ed-zoom ed-float" role="group" aria-label="${esc(t('ed.view'))}">
      <button type="button" class="ib" data-act="zoom-out" aria-label="${esc(t('ed.zoomOut'))}" title="${esc(t('ed.zoomOut'))}">${icon('zout')}</button>
      <button type="button" class="ib" data-act="zoom-in" aria-label="${esc(t('ed.zoomIn'))}" title="${esc(t('ed.zoomIn'))}">${icon('zin')}</button>
      <button type="button" class="ib ed-fitb" data-act="fit" aria-keyshortcuts="F" aria-label="${esc(t('ed.fit'))}" title="${esc(t('ed.fit'))} (F)">${icon('fit')}</button>
    </div>
    <div class="ed-pickbar" role="status" hidden><span class="ed-pick-text"></span> <span class="ed-pick-count"></span> <button type="button" data-act="pick-cancel">${esc(t('ed.cancelEsc'))}</button></div>
    <div class="ed-status"><span class="ed-coords" dir="ltr"></span><span id="ed-hint" class="ed-hint"></span><span class="ed-warn" role="status"></span></div>
    <button type="button" class="ed-side-open ed-float" data-act="side-toggle" aria-expanded="false" aria-controls="ed-side">${icon('panel')}<span>${esc(t('ed.panelShow'))}</span></button>
  </div>
  <aside class="ed-side" id="ed-side" aria-label="${esc(t('ed.panel'))}">
    <div class="ed-side-head"><b>${esc(t('ed.panel'))}</b><button type="button" class="ib" data-act="side-toggle" aria-expanded="true" aria-controls="ed-side" aria-label="${esc(t('ed.panelHide'))}" title="${esc(t('ed.panelHide'))}">${icon('close')}</button></div>
    <section class="ed-insp" aria-label="${esc(t('ed.inspector'))}"></section>
    <section class="ed-list"></section>
    <form class="ed-add" novalidate>
      <h3>${esc(t('ed.addTitle'))}</h3>
      <label class="ed-wide">${esc(t('ed.name'))} <input id="ed-add-name" name="name" type="text" autocomplete="off"></label>
      <label class="ed-wide">${esc(t('ed.kind'))} <select id="ed-add-kind" name="kind">${kinds}</select></label>
      ${fld('x', t('ed.x'), 0)}${fld('y', t('ed.y'), 0)}${fld('w', t('ed.w'), 4)}${fld('h', t('ed.h'), 3)}
      <button type="submit" class="primary ed-wide">${esc(t('ed.addBtn'))}</button>
      <p class="note ed-wide">${esc(t('ed.addNote'))}</p>
    </form>
  </aside>
</div>`;
  }

  // ------------------------------------------------------------------ state helpers
  const project = () => store.get();
  const floor = () => project().floors[st.fi];
  const roomById = (id) => (floor() ? floor().rooms.find((r) => r.id === id) : null);
  const opById = (id) => (floor() ? (floor().openings || []).find((o) => o.id === id) : null);
  const visible = () => !el.hidden;
  function clampFloor() { const n = project().floors.length; if (st.fi >= n) setFloorIdx(n - 1); }
  function setFloorIdx(fi) {
    fi = Math.max(0, Math.min(project().floors.length - 1, fi | 0)); const changed = fi !== st.fi; st.fi = fi;
    clearSel(); st.draft = null; st.floorUi = null;
    if (changed) for (const cb of floorCbs) { try { cb(fi); } catch (e) { console.warn(e); } }
    schedule();
  }
  function clearSel() { st.sel.rooms.clear(); st.sel.ops.clear(); st.sel.vertex = null; }
  function pruneSel() {
    const F = floor(); if (!F) { clearSel(); return; }
    const R = new Set(F.rooms.map((r) => r.id)), Op = new Set((F.openings || []).map((o) => o.id));
    for (const id of [...st.sel.rooms]) if (!R.has(id)) st.sel.rooms.delete(id);
    for (const id of [...st.sel.ops]) if (!Op.has(id)) st.sel.ops.delete(id);
    const v = st.sel.vertex; if (v && (!R.has(v.room) || !roomById(v.room).poly[v.k] || !st.sel.rooms.has(v.room))) st.sel.vertex = null;
  }
  const selRoom = () => (st.sel.rooms.size === 1 ? roomById([...st.sel.rooms][0]) : null);

  function refuse(r) {
    if (st.drag && st.drag.started) { if (st.toastedRefusal) return; st.toastedRefusal = true; }
    const code = r.error ? String(r.error).split(':')[0] : null;
    const reason = code && hasKey('ed.err.' + code) ? t('ed.err.' + code) : (r.error || (r.errors || []).slice(0, 2).join('; ') || '?');
    ctx.toast(t('app.refused', { reason }), 'bad');
  }
  /** Dispatch an op; toast if refused. Returns the store result. */
  function act(op, label) { const r = store.dispatch(op, label); if (!r.ok) refuse(r); return r; }

  // ------------------------------------------------------------------ view
  function viewBox() { const W = svg.clientWidth || 600, Hh = svg.clientHeight || 400; const { scale, cx, cy } = st.view; const w = W / scale, h = Hh / scale; return { x: cx - w / 2, y: cy - h / 2, w, h }; }
  function applyView() {
    const vb = viewBox(); svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    gGrid.innerHTML = st.grid ? drawGrid(st.view.scale, st.snap, vb) : '';
  }
  function ulSize(F) {
    const u = F && F.underlay; if (!u || !u.src) return null;
    if (ulSizes.has(u.src)) return ulSizes.get(u.src);
    ulSizes.set(u.src, null); const im = new Image();
    im.onload = () => { ulSizes.set(u.src, { w: im.naturalWidth, h: im.naturalHeight }); schedule(true, false); };
    im.src = u.src; return null;
  }
  function fit() {
    const F = floor(); const W = svg.clientWidth, Hh = svg.clientHeight; if (!(W > 0 && Hh > 0)) return false;
    const box = F ? H.contentBox(F, ulSize(F)) : null;
    st.view = H.fitView(box || { x0: 0, y0: 0, x1: 12, y1: 12 }, W, Hh, 1, undefined, covered(W, Hh)); st.fitted = true; st.needFit = false; return true;
  }
  /** Screen edges the floating controls cover (Phase 6b: at ~1024 px the floors bar covered the top rooms). Each control
   *  takes from the side where it costs least: the wide top bar from the top, the north arrow from the left, the zoom
   *  buttons from the bottom. The north arrow first moves below the top bar if that bar wrapped onto two lines. */
  function covered(W, Hh) {
    const r = svg.getBoundingClientRect(); const I = { top: 0, right: 0, bottom: 0, left: 0 }; const gap = 8;
    const top = el.querySelector('.ed-top'); const north = el.querySelector('.ed-north');
    if (top && north && getComputedStyle(north).bottom === 'auto') { // the arrow sits at the top (wide screens)
      north.style.top = ''; const tb = top.getBoundingClientRect().bottom, nb = north.getBoundingClientRect();
      if (nb.top < tb + 6) north.style.top = Math.round(tb + 6 - (north.offsetParent || el).getBoundingClientRect().top) + 'px';
    }
    const parts = [...el.querySelectorAll('.ed-top > *, .ed-zoom, .ed-north, .ed-side-open')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0 && b.bottom > r.top && b.top < r.bottom && b.right > r.left && b.left < r.right);
    for (const b of parts) {
      const fromTop = b.bottom - r.top + gap, fromBottom = r.bottom - b.top + gap, fromLeft = b.right - r.left + gap, fromRight = r.right - b.left + gap;
      const v = Math.min(fromTop, fromBottom), h = Math.min(fromLeft, fromRight);
      if (v / Hh <= h / W) { if (fromTop <= fromBottom) I.top = Math.max(I.top, fromTop); else I.bottom = Math.max(I.bottom, fromBottom); }
      else if (fromLeft <= fromRight) I.left = Math.max(I.left, fromLeft); else I.right = Math.max(I.right, fromRight);
    }
    return I;
  }
  const toPlan = (e) => { const m = svg.getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, p.y]; };
  const snapP = (p) => H.snapPoint(p, st.snap);
  const tolM = (px = 8) => px / st.view.scale;

  // ------------------------------------------------------------------ rendering (batched per frame)
  let raf = 0; const want = { plan: false, panels: false };
  function schedule(plan = true, panels = true) {
    want.plan = want.plan || plan; want.panels = want.panels || panels;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; flush(); });
  }
  function flush() {
    if (!visible()) return;
    sizeStage(); if (st.needFit) fit();
    const doPanels = want.panels && !(st.drag && st.drag.started);
    const doPlan = want.plan; want.plan = false; if (doPanels) want.panels = false;
    if (doPlan) renderPlan();
    if (doPanels) renderPanels();
  }
  function renderPlan() {
    applyView(); const p = project();
    const r = drawFloor(p, st.fi, { scale: st.view.scale, t, underlaySize: ulSize(floor()) });
    gPlan.innerHTML = r.markup; st.analysis = r.analysis;
    renderSel(); renderTool(); renderStatus(); renderNorth();
  }
  /** Labels hidden because the room is small: shown for the selected rooms and the room under the pointer. */
  function showHiddenLabels() {
    for (const el of gPlan.querySelectorAll('.ed-label-hide')) { const id = el.getAttribute('data-for'); el.classList.toggle('ed-show', st.sel.rooms.has(id) || st.hoverRoom === id); }
  }
  function renderSel() {
    const F = floor(); if (!F) { gSel.innerHTML = ''; return; }
    showHiddenLabels();
    const s = st.view.scale; const P = (Q) => Q.map(([x, y]) => `${x},${y}`).join(' '); let h = '';
    for (const id of st.sel.rooms) {
      const r = roomById(id); if (!r) continue;
      for (const q of F.rooms) if (q.id !== id && (q.partOf === id || (r.partOf != null && (q.id === r.partOf || q.partOf === r.partOf)))) h += `<polygon class="ed-sel-part" points="${P(q.poly)}" vector-effect="non-scaling-stroke"/>`;
      h += `<polygon class="ed-sel-room" data-sel-room="${esc(id)}" points="${P(r.poly)}" vector-effect="non-scaling-stroke"/>`;
    }
    for (const id of st.sel.ops) {
      const o = opById(id); const r = o && roomById(o.room); const g = r && H.openingSegment(r, o); if (!g) continue;
      const th = 0.2; const q = (p, k) => [p[0] + g.n[0] * k, p[1] + g.n[1] * k];
      h += `<polygon class="ed-sel-op" data-sel-op="${esc(id)}" points="${P([q(g.a, -th), q(g.b, -th), q(g.b, th), q(g.a, th)])}" vector-effect="non-scaling-stroke"/>`;
    }
    const r = selRoom();
    if (st.tool === 'corners' && r) {
      const rv = 5.5 / s, rm = 4 / s;
      r.poly.forEach((v, k) => { const on = st.sel.vertex && st.sel.vertex.room === r.id && st.sel.vertex.k === k; h += `<circle class="ed-h-v${on ? ' on' : ''}" data-vertex="${k}" cx="${v[0]}" cy="${v[1]}" r="${rv}" vector-effect="non-scaling-stroke"/>`; });
      r.poly.forEach((_, k) => { const m = H.edgeMid(r.poly, k); h += `<rect class="ed-h-m" data-mid="${k}" x="${m[0] - rm}" y="${m[1] - rm}" width="${2 * rm}" height="${2 * rm}"/>`; });
    }
    gSel.innerHTML = h;
  }
  function renderTool() {
    const s = st.view.scale; let h = ''; const d = st.draft; const fs = 12 / s;
    const cross = (p, cls = 'ed-cross') => { const k = 6 / s; return `<path class="${cls}" d="M${p[0] - k} ${p[1]} L${p[0] + k} ${p[1]} M${p[0]} ${p[1] - k} L${p[0]} ${p[1] + k}" vector-effect="non-scaling-stroke"/>`; };
    if (d && d.kind === 'rect') {
      const x = Math.min(d.a[0], d.b[0]), y = Math.min(d.a[1], d.b[1]), w = Math.abs(d.b[0] - d.a[0]), hh = Math.abs(d.b[1] - d.a[1]);
      h += `<rect class="ed-draft" x="${x}" y="${y}" width="${w}" height="${hh}" vector-effect="non-scaling-stroke"/><text class="ed-dim" x="${x + w / 2}" y="${y - 4 / s}" font-size="${fs}" stroke-width="${3 / s}">${esc(t('ed.dims', { w: f2(w), h: f2(hh) }))}</text>`;
    } else if (d && d.kind === 'poly') {
      const pts = d.cursor ? [...d.pts, d.cursor] : d.pts;
      h += `<polyline class="ed-draft" points="${pts.map((p) => p.join(',')).join(' ')}" vector-effect="non-scaling-stroke"/>`;
      h += `<circle class="ed-first" cx="${d.pts[0][0]}" cy="${d.pts[0][1]}" r="${6 / s}" vector-effect="non-scaling-stroke"/>`;
      for (const p of d.pts) h += cross(p);
    }
    if (st.pick) { const P = st.pick.pts; P.forEach((p, i) => { h += cross(p, 'ed-pick') + `<text class="ed-dim" x="${p[0] + 7 / s}" y="${p[1] - 7 / s}" font-size="${fs}" stroke-width="${3 / s}">${i + 1}</text>`; }); if (P.length > 1) h += `<polyline class="ed-pickline" points="${P.map((p) => p.join(',')).join(' ')}" vector-effect="non-scaling-stroke"/>`; }
    if (st.hover && ['rect', 'poly', 'stairs', 'part'].includes(st.tool) && !st.pick) h += cross(st.hover);
    gTool.innerHTML = h;
  }
  function renderStatus() {
    const c = st.hover || null; $('.ed-coords').textContent = c ? `x ${c[0].toFixed(2)}  y ${c[1].toFixed(2)} m` : '';
    $('.ed-hint').textContent = st.pick ? '' : t('ed.hint.' + st.tool);
    const A = st.analysis; const w = [];
    if (A && A.overlaps.size) { const F = floor(); w.push(t('ed.warnOverlap', { names: F.rooms.filter((r) => A.overlaps.has(r.id)).map((r) => r.name || r.id).join(t('app.listSep')) })); }
    if (A && A.rejected.length) w.push(t('ed.warnRejected', { n: A.rejected.length }));
    const we = $('.ed-warn'); const txt = w.join(' · '); if (we.textContent !== txt) we.textContent = txt;
  }
  function renderNorth() {
    const nth = (project().orientation && project().orientation.north) || 0;
    $('.ed-north').innerHTML = `<svg viewBox="-20 -20 40 40" width="44" height="44"><circle r="18" class="ed-nc"/><g transform="rotate(${nth})"><path d="M0 -15 L6 8 L0 3 L-6 8 Z" class="ed-na"/><text y="-6" class="ed-nt" font-size="9" transform="translate(0 20)">${esc(t('ed.northLetter'))}</text></g></svg>`;
  }

  // ------------------------------------------------------------------ panels
  function renderPanels() {
    const ae = document.activeElement; const key = ae && el.contains(ae) && ae.id ? ae.id : null;
    renderFloors(); renderInspector(); renderList();
    if (key && document.activeElement !== ae) { const n = el.querySelector('#' + CSS.escape(key)); if (n) n.focus({ preventScroll: true }); }
    el.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === st.tool)));
    svg.dataset.tool = st.tool;
  }
  function renderFloors() {
    const p = project();
    $('.ed-ftabs').innerHTML = p.floors.map((F, i) => `<button type="button" id="ed-ft-${i}" class="ed-ftab" data-floor="${i}" aria-pressed="${i === st.fi}">${esc(F.name || t('ed.floorN', { n: i }))}</button>`).join('');
    $('[data-act=floor-del]').disabled = p.floors.length < 2;
    $('[data-act=floor-del]').title = p.floors.length < 2 ? t('ed.floorDelNeed2') : '';
    const box = $('.ed-finline'); const F = floor();
    if (st.floorUi === 'rename') box.innerHTML = `<label>${esc(t('ed.floorName'))} <input id="ed-fname" type="text" value="${esc(F.name || '')}"></label> <button type="button" data-act="floor-rename-ok">${esc(t('ed.ok'))}</button> <button type="button" data-act="floor-ui-cancel">${esc(t('ed.cancel'))}</button>`;
    else if (st.floorUi === 'delete') box.innerHTML = `<span class="ed-ask">${esc(t('ed.floorDelAsk', { name: F.name || t('ed.floorN', { n: st.fi }) }))}</span> <button type="button" id="ed-fdel-yes" class="danger" data-act="floor-del-yes">${esc(t('ed.yesDelete'))}</button> <button type="button" data-act="floor-ui-cancel">${esc(t('ed.cancel'))}</button>`;
    else box.innerHTML = '';
  }
  const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
  const nfield = (f, label, val, step = '0.01') => `<label class="ed-num">${esc(label)} <input id="ed-i-${f}" data-f="${f}" type="number" step="${step}" value="${val == null ? '' : f2(val)}" dir="ltr"></label>`;
  function renderInspector() {
    const box = $('.ed-insp'); const F = floor(); if (!F) { box.innerHTML = ''; return; }
    const nR = st.sel.rooms.size, nO = st.sel.ops.size;
    if (!nR && !nO) { box.innerHTML = `<h3>${esc(t('ed.inspector'))}</h3><p class="note">${esc(t('ed.nothingSelected'))}</p>` + floorInspector(F); return; }
    if (nR + nO > 1) { box.innerHTML = `<h3>${esc(t('ed.inspector'))}</h3><p>${esc(t('ed.multiSel', { rooms: nR, ops: nO }))}</p><button type="button" class="danger" id="ed-i-del" data-act="delete-sel">${esc(t('ed.deleteSel'))}</button>`; return; }
    if (nO) { box.innerHTML = openingInspector(opById([...st.sel.ops][0])); return; }
    const r = selRoom(); box.innerHTML = r ? roomInspector(r) : '';
  }
  /** This floor: its own wall height, and the screens and outside stairs outside its rooms (floors[i].extras). */
  function floorInspector(F) {
    let h = `<h3>${esc(t('ed.floorSet'))}</h3>` + nfield('fl-h', t('ed.floorH'), F.h) + `<p class="note ed-wide">${esc(t('ed.floorHNote', { h: f2(project().wallH) }))}</p>`;
    h += `<fieldset class="ed-wide"><legend>${esc(t('ed.extras'))}</legend>`; const X = F.extras || [];
    if (!X.length) h += `<p class="note">${esc(t('ed.x.none'))}</p>`;
    X.forEach((x, i) => {
      h += `<div class="ed-extra"><strong>${esc(t('ed.x.' + x.type))}</strong> `;
      for (const k of X_FIELDS[x.type] || []) h += `<label class="ed-num">${esc(t('ed.x.' + k))} <input data-f="x-${i}-${k}" type="number" step="0.05" value="${x[k] == null ? '' : f2(x[k])}" dir="ltr"></label>`;
      if (x.type === 'stair') h += `<label class="ed-num">${esc(t('ed.x.up'))} <select data-f="x-${i}-up">${SIDES.map((s) => opt(s, t('ed.side.' + s), x.up)).join('')}</select></label>`;
      h += ` <button type="button" class="danger" data-act="x-del" data-i="${i}">${esc(t('ed.x.del'))}</button></div>`;
    });
    h += `<button type="button" data-act="x-add-screen">${esc(t('ed.x.addScreen'))}</button> <button type="button" data-act="x-add-stair">${esc(t('ed.x.addStair'))}</button></fieldset>`;
    return h;
  }
  function roomInspector(r) {
    const F = floor(); const part = r.partOf != null ? roomById(r.partOf) : null; let h = `<h3>${esc(t(part ? 'ed.selPart' : 'ed.selRoom'))}</h3>`;
    h += `<label class="ed-wide">${esc(t('ed.name'))} <input id="ed-i-name" data-f="name" type="text" value="${esc(r.name || '')}"></label>`;
    if (part) h += `<p class="ed-wide">${esc(t('ed.partOf', { name: part.name || part.id }))} <button type="button" data-act="select-room" data-id="${esc(part.id)}">${esc(t('ed.selectMain'))}</button></p>`;
    h += `<label class="ed-wide">${esc(t('ed.type'))} <select id="ed-i-type" data-f="type"${part ? ' disabled' : ''}>${TYPES.map((x) => opt(x, t('ed.type.' + x), r.type)).join('')}</select></label>`;
    if (r.type === 'room') {
      h += `<label class="ed-wide">${esc(t('ed.kind'))} <select id="ed-i-kind" data-f="kind"${part ? ' disabled' : ''}>${KINDS.filter((k) => !NOT_ROOM.has(k)).map((k) => opt(k, t('ed.kind.' + k), r.kind)).join('')}</select></label>`;
      const roles = Object.keys(ROLE_KINDS).filter((x) => ROLE_KINDS[x].includes(r.kind));
      if (roles.length && !part) h += `<label class="ed-wide">${esc(t('ed.role'))} <select id="ed-i-role" data-f="role">${opt('', t('ed.role.none'), r.role || '')}${roles.map((x) => opt(x, t('ed.role.' + x), r.role || '')).join('')}</select></label><p class="note ed-wide">${esc(t('ed.roleHelp'))}</p>`;
    }
    if (r.type === 'open' && !part) h += `<label class="ed-wide">${esc(t('ed.okind'))} <select data-f="okind">${opt('', t('ed.okind.none'), r.kind || '')}${OPEN_KINDS.map((k) => opt(k, t('ed.kind.' + k), r.kind || '')).join('')}</select></label>`;
    if (r.type === 'terrace' && !part) h += `<label class="chk ed-wide"><input type="checkbox" data-f="rail"${r.rail ? ' checked' : ''}> ${esc(t('ed.rail'))}</label>`
      + `<label class="chk ed-wide"><input type="checkbox" data-f="cover"${r.cover ? ' checked' : ''}> ${esc(t('ed.cover'))}</label>`;
    const R = H.rectOf(r.poly);
    if (R) h += nfield('x', t('ed.x'), R.x) + nfield('y', t('ed.y'), R.y) + nfield('w', t('ed.w'), R.w) + nfield('h', t('ed.h'), R.h);
    else h += `<p class="note ed-wide">${esc(t('ed.polyNote', { n: r.poly.length }))}</p>`;
    const a = area(r.poly), ga = H.groupArea(F, part ? part.id : r.id); const C = analyse(F, project()).clear;
    if (C) { const ca = C.rooms.get(r.id).area, cg = C.group(part ? part.id : r.id); h += `<p class="ed-wide">${esc(t('ed.areaClear', { a: ca.toFixed(2) }))}${Math.abs(cg - ca) > 1e-6 ? ' · ' + esc(t('ed.areaGroup', { a: cg.toFixed(2) })) : ''}</p><p class="note ed-wide">${esc(t('ed.areaLines', { a: a.toFixed(2) }))}</p>`; } else
    h += `<p class="ed-wide">${esc(t('ed.areaIs', { a: a.toFixed(2) }))}${Math.abs(ga - a) > 1e-6 ? ' · ' + esc(t('ed.areaGroup', { a: ga.toFixed(2) })) : ''}</p>`;
    if (r.type === 'stairs') {
      const s = r.stair || { style: 'straight' };
      h += `<label class="ed-num">${esc(t('ed.stairStyle'))} <select id="ed-i-style" data-f="style">${opt('straight', t('ed.stair.straight'), s.style)}${opt('curved', t('ed.stair.curved'), s.style)}</select></label>`;
      h += `<label class="ed-num">${esc(t('ed.stairOpen'))} <select id="ed-i-open" data-f="open">${opt('', '—', s.open || '')}${SIDES.map((x) => opt(x, t('ed.side.' + x), s.open || '')).join('')}</select></label>`;
      h += `<p class="note ed-wide">${esc(t(s.style === 'curved' ? 'ed.stairCurvedNote' : 'ed.stairStraightNote'))}</p>`;
    }
    if (st.tool === 'corners') {
      const v = st.sel.vertex && st.sel.vertex.room === r.id ? st.sel.vertex.k : null;
      h += `<fieldset class="ed-wide ed-corner"><legend>${esc(t('ed.corners'))}</legend>`;
      h += v == null ? `<p class="note">${esc(t('ed.cornerPick'))}</p>` : `<p>${esc(t('ed.cornerSel', { k: v + 1, x: f2(r.poly[v][0]), y: f2(r.poly[v][1]) }))}</p>`;
      h += `<label class="ed-num">${esc(t('ed.cutD'))} <input id="ed-i-cut" data-f="cut" type="number" step="0.05" min="0.05" value="${st.cutD}" dir="ltr"></label>`;
      h += `<button type="button" id="ed-i-cutbtn" data-act="cut-corner"${v == null ? ' disabled' : ''}>${esc(t('ed.cutBtn'))}</button> <button type="button" id="ed-i-delv" data-act="delete-vertex"${v == null ? ' disabled' : ''}>${esc(t('ed.delVertex'))}</button></fieldset>`;
    }
    h += `<button type="button" class="danger ed-wide" id="ed-i-del" data-act="delete-sel">${esc(t('ed.deleteRoom'))}</button>`;
    return h;
  }
  function openingInspector(o) {
    const r = roomById(o.room); const g = r && H.openingSegment(r, o);
    let h = `<h3>${esc(t('ed.selOpening'))}</h3><p class="ed-wide note">${esc(t('ed.opOn', { room: r ? r.name || r.id : o.room, k: o.edge + 1, L: g ? f2(g.L) : '?' }))}</p>`;
    h += `<label class="ed-wide">${esc(t('ed.opType'))} <select id="ed-i-otype" data-f="o-type">${['door', 'window', 'opening'].map((x) => opt(x, t('ed.op.' + x), o.type)).join('')}</select></label>`;
    h += nfield('o-w', t('ed.opW'), o.w) + nfield('o-h', t('ed.opH'), o.h) + nfield('o-sill', t('ed.opSill'), o.sill) + nfield('o-at', t('ed.opAt'), o.at);
    if (o.type === 'window') h += `<label class="chk ed-wide"><input type="checkbox" data-f="o-rise"${o.rise === 2 ? ' checked' : ''}> ${esc(t('ed.opRise'))}</label>`;
    if (o.type === 'door') h += `<label class="ed-wide">${esc(t('ed.swing'))} <select id="ed-i-swing" data-f="o-swing">${opt(1, t('ed.swing.1'), o.swing === -1 ? -1 : 1)}${opt(-1, t('ed.swing.-1'), o.swing === -1 ? -1 : 1)}</select></label>`;
    const bad = st.analysis && st.analysis.rejected.find((x) => x.op.id === o.id);
    if (bad) h += `<p class="bad ed-wide">${esc(t('ed.opRejected', { reason: hasKey('ed.rej.' + bad.reason) ? t('ed.rej.' + bad.reason) : bad.reason }))}</p>`;
    h += `<button type="button" class="danger ed-wide" id="ed-i-del" data-act="delete-sel">${esc(t('ed.deleteOpening'))}</button>`;
    return h;
  }
  function renderList() {
    const F = floor(); const box = $('.ed-list'); if (!F) { box.innerHTML = ''; return; }
    const names = new Map(F.rooms.map((r) => [r.id, r.name || r.id])); const C = analyse(F, project()).clear; // inside areas for a plan with walls
    const items = F.rooms.map((r) => {
      const what = r.type === 'room' ? t('ed.kind.' + (r.kind || 'other')) : t('ed.type.' + r.type);
      const sub = r.partOf != null ? t('ed.partOfShort', { name: names.get(r.partOf) || r.partOf }) : what;
      return `<li><button type="button" id="ed-rl-${esc(r.id)}" data-room="${esc(r.id)}" aria-pressed="${st.sel.rooms.has(r.id)}" class="${r.partOf != null ? 'ed-rl-part' : ''}${st.analysis && st.analysis.overlaps.has(r.id) ? ' ed-rl-ov' : ''}"><b><bdi>${esc(r.name || r.id)}</bdi></b> <span class="note">${esc(sub)} · ${esc(t('ed.areaVal', { a: (C ? C.rooms.get(r.id).area : area(r.poly)).toFixed(1) }))}</span></button></li>`;
    }).join('');
    box.innerHTML = `<h3 id="ed-list-h">${esc(t('ed.roomList', { n: F.rooms.length }))}</h3>${F.rooms.length ? `<ul class="ed-rooms" aria-labelledby="ed-list-h">${items}</ul>` : `<p class="note">${esc(t('ed.noRooms'))}</p>`}`;
  }

  // ------------------------------------------------------------------ project actions
  function addRoomObj(room, label) {
    let id = null; const r = act((p) => { const x = O.addRoom(p, st.fi, room); id = x.id; return x.project; }, label);
    if (r.ok && id) { clearSel(); st.sel.rooms.add(id); schedule(); }
    return r.ok ? id : null;
  }
  const defaultName = () => t('ed.roomN', { n: (floor() ? floor().rooms.filter((r) => r.partOf == null).length : 0) + 1 });
  function commitRect(a, b) {
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = r2(Math.abs(b[0] - a[0])), h = r2(Math.abs(b[1] - a[1]));
    if (w < MIN_SIDE || h < MIN_SIDE) return;
    if (st.tool === 'rect') addRoomObj({ name: defaultName(), type: 'room', kind: 'other', x, y, w, h }, 'room.add');
    else if (st.tool === 'stairs') addRoomObj({ name: t('ed.stairsName'), type: 'stairs', x, y, w, h, stair: { style: 'straight' } }, 'stairs.add');
    else if (st.tool === 'part') { const m = mainOfSel(); if (m) addRoomObj({ name: `${m.name || ''} · ${t('ed.partSuffix')}`, x, y, w, h, partOf: m.id }, 'part.add'); }
  }
  function mainOfSel() { const r = selRoom(); if (!r) return null; return r.partOf != null ? roomById(r.partOf) : r; }
  function closePoly() {
    const d = st.draft; if (!d || d.kind !== 'poly' || d.pts.length < 3) return false;
    if (area(d.pts) < 0.05) { ctx.toast(t('app.refused', { reason: t('ed.err.tooSmall') }), 'bad'); return true; }
    st.draft = null; addRoomObj({ name: defaultName(), type: 'room', kind: 'other', poly: d.pts }, 'room.add'); schedule(); return true;
  }
  function deleteSelection() {
    const fi = st.fi;
    if (st.tool === 'corners' && st.sel.vertex) { const { room, k } = st.sel.vertex; const r = act((p) => O.deleteVertex(p, fi, room, k), 'corner.delete'); if (r.ok) st.sel.vertex = null; schedule(); return; }
    const rooms = [...st.sel.rooms], ops = [...st.sel.ops]; if (!rooms.length && !ops.length) return;
    const r = act((p) => { let q = rooms.length ? O.deleteRooms(p, fi, rooms) : p; const left = new Set((q.floors[fi].openings || []).map((o) => o.id)); const o2 = ops.filter((id) => left.has(id)); return o2.length ? O.deleteOpenings(q, fi, o2) : q; }, 'delete');
    if (r.ok) { clearSel(); ctx.toast(t('ed.deleted', { n: rooms.length + ops.length })); }
    schedule();
  }
  function nudge(dx, dy) {
    const fi = st.fi;
    if (st.tool === 'corners' && st.sel.vertex) { const { room, k } = st.sel.vertex; const v = roomById(room).poly[k]; act((p) => O.moveVertex(p, fi, room, k, [v[0] + dx, v[1] + dy]), 'corner.move'); return; }
    if (st.sel.rooms.size) { act((p) => O.moveRooms(p, fi, [...st.sel.rooms], dx, dy), 'move'); return; }
    if (st.sel.ops.size) { const s = dx + dy; act((p) => { let q = p; for (const id of st.sel.ops) { const o = q.floors[fi].openings.find((x) => x.id === id); q = O.updateOpening(q, fi, id, { at: o.at + s }); } return q; }, 'opening.move'); }
  }
  function setStair(id, style, open) {
    const fi = st.fi; const r = roomById(id); if (!r) return; const cur = r.stair || { style: 'straight' };
    if (style === 'straight' && cur.style !== 'curved') { act((p) => O.updateRoom(p, fi, id, { stair: { style: 'straight', ...(open ? { open } : {}) } }), 'stair'); schedule(); return; }
    const box = cur.style === 'curved' && cur.src ? cur.src : H.rectOf(r.poly);
    if (!box) { ctx.toast(t('app.refused', { reason: t('ed.err.stairNotRect') }), 'bad'); schedule(); return; }
    const side = open || cur.open || 'E';
    const res = act((p) => {
      if (style === 'curved') {
        const G = curvedStairGeom(box, side);
        return O.setStairShape(p, fi, id, { poly: G.poly, stair: G.stair, leftovers: G.leftovers.map((P, i) => ({ name: t('ed.behindStair') + (i ? ' 2' : ''), kind: 'service', poly: P })) });
      }
      return O.setStairShape(p, fi, id, { poly: rectPoly(box.x, box.y, box.w, box.h), stair: { style: 'straight', ...(open ? { open } : {}) } });
    }, 'stair');
    schedule();
  }
  function onInspector(f, input) {
    const fi = st.fi; const v = input.value;
    if (f === 'cut') { const d = num(v); if (d > 0) st.cutD = d; return; }
    if (f === 'fl-h') { const x = v.trim() === '' ? null : num(v); if (v.trim() !== '' && x == null) { ctx.toast(t('app.refused', { reason: t('ed.err.badNumber') }), 'bad'); schedule(); return; } act((p) => O.setFloorHeight(p, fi, x), 'floor.height'); schedule(); return; }
    if (f.startsWith('x-')) { // one field of one screen or outside stair
      const [, i, k] = f.split('-'); const X = (floor().extras || []).map((x) => ({ ...x }));
      if (!X[+i]) return; if (k === 'up') X[+i].up = v; else { const x = v.trim() === '' && k === 'sill' ? null : num(v); if (x == null && k !== 'sill') { ctx.toast(t('app.refused', { reason: t('ed.err.badNumber') }), 'bad'); schedule(); return; } if (x == null) delete X[+i].sill; else X[+i][k] = x; }
      act((p) => O.setExtras(p, fi, X), 'extras.edit'); schedule(); return;
    }
    if (f === 'o-rise') { const id = [...st.sel.ops][0]; act((p) => O.updateOpening(p, fi, id, { rise: input.checked ? 2 : null }), 'opening.edit'); schedule(); return; }
    if (f.startsWith('o-')) {
      const id = [...st.sel.ops][0]; const o = opById(id); if (!o) return; const k = f.slice(2);
      if (k === 'type') { act((p) => O.updateOpening(p, fi, id, { type: v, ...OP_DEFAULT[v], ...(v === 'door' && o.swing == null ? { swing: 1 } : {}) }), 'opening.edit'); }
      else if (k === 'swing') act((p) => O.updateOpening(p, fi, id, { swing: +v === -1 ? -1 : 1 }), 'opening.edit');
      else { const x = num(v); if (x == null || x < 0 || ((k === 'w' || k === 'h') && x <= 0)) { ctx.toast(t('app.refused', { reason: t('ed.err.badNumber') }), 'bad'); schedule(); return; } act((p) => O.updateOpening(p, fi, id, { [k]: x }), 'opening.edit'); }
      schedule(); return;
    }
    const r = selRoom(); if (!r) return; const id = r.id;
    if (f === 'name') act((p) => O.updateRoom(p, fi, id, { name: v }), 'room.edit');
    else if (f === 'type') act((p) => O.updateRoom(p, fi, id, { type: v }), 'room.edit');
    else if (f === 'kind') act((p) => O.updateRoom(p, fi, id, { kind: v }), 'room.edit');
    else if (f === 'okind') act((p) => O.updateRoom(p, fi, id, { kind: v || null }), 'room.edit');
    else if (f === 'rail') act((p) => O.updateRoom(p, fi, id, { rail: input.checked ? true : null }), 'room.edit');
    else if (f === 'cover') act((p) => O.updateRoom(p, fi, id, { cover: input.checked ? true : null }), 'room.edit');
    else if (f === 'role') act((p) => O.updateRoom(p, fi, id, { role: v || null }), 'room.edit');
    else if (f === 'style') setStair(id, v, (r.stair && r.stair.open) || null);
    else if (f === 'open') { if (r.stair && r.stair.style === 'curved') setStair(id, 'curved', v || 'E'); else setStair(id, 'straight', v || null); }
    else if ('xywh'.includes(f) && f.length === 1) {
      const R = H.rectOf(r.poly); const x = num(v); if (!R) return;
      if (x == null || ((f === 'w' || f === 'h') && x < MIN_SIDE)) { ctx.toast(t('app.refused', { reason: t('ed.err.badNumber') }), 'bad'); schedule(); return; }
      R[f] = x; act((p) => O.setRoomPoly(p, fi, id, H.rectPolyLike(r.poly, R)), 'room.resize');
    }
    schedule();
  }

  // ------------------------------------------------------------------ tools
  function setTool(name) {
    if (!TOOLS.some(([k]) => k === name)) return; st.tool = name; st.draft = null; if (name !== 'corners') st.sel.vertex = null;
    if (name === 'part' && !mainOfSel()) ctx.toast(t('ed.partNeedsRoom'));
    schedule();
  }
  function startPan(e) { st.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: st.view.cx, cy: st.view.cy, started: false, id: e.pointerId }; capture(e); }
  function capture(e) { try { svg.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } }

  function onDown(e) {
    if (e.button === 2) return;
    if (document.activeElement !== svg) svg.focus({ preventScroll: true });
    const P = toPlan(e); const F = floor(); if (!F) return;
    if (e.button === 1 || st.space || st.tool === 'pan') { e.preventDefault(); startPan(e); return; }
    if (e.button !== 0) return;
    if (st.pick) { st.pick.pts.push([Math.round(P[0] * 1000) / 1000, Math.round(P[1] * 1000) / 1000]); if (st.pick.pts.length >= st.pick.n) { const pts = st.pick.pts; st.pick.done(pts); } else { updatePickBar(); renderTool(); } return; }
    const tol = tolM(); const tool = st.tool;
    if (tool === 'select') {
      const oid = H.openingAt(F, P, tol);
      if (oid) { if (!e.shiftKey) clearSel(); st.sel.ops.add(oid); st.drag = { kind: 'op', id: oid, sx: e.clientX, sy: e.clientY, started: false }; capture(e); schedule(); return; }
      const rid = H.roomAt(F, P);
      if (rid) {
        if (e.shiftKey) { if (st.sel.rooms.has(rid)) st.sel.rooms.delete(rid); else st.sel.rooms.add(rid); }
        else if (!st.sel.rooms.has(rid)) { clearSel(); st.sel.rooms.add(rid); }
        st.sel.ops.clear();
        if (st.sel.rooms.has(rid)) { const ref = roomById(rid).poly.reduce((m, v) => [Math.min(m[0], v[0]), Math.min(m[1], v[1])], [Infinity, Infinity]); st.drag = { kind: 'move', p0: P, ref, applied: [0, 0], sx: e.clientX, sy: e.clientY, started: false }; capture(e); }
        schedule(); return;
      }
      if (!e.shiftKey) clearSel(); schedule(); startPan(e); return;
    }
    if (tool === 'corners') {
      const r = selRoom();
      if (r) {
        const k = H.vertexAt(r.poly, P, tol);
        if (k >= 0) { st.sel.vertex = { room: r.id, k }; st.drag = { kind: 'vertex', id: r.id, k, sx: e.clientX, sy: e.clientY, started: false }; capture(e); schedule(); return; }
        const m = H.midEdgeAt(r.poly, P, tol);
        if (m >= 0) {
          store.beginGesture('corner.add'); const mid = H.edgeMid(r.poly, m).map(r2); const fi = st.fi;
          const res = act((p) => O.insertVertex(p, fi, r.id, m, mid), 'corner.add');
          if (res.ok) { st.sel.vertex = { room: r.id, k: m + 1 }; st.drag = { kind: 'vertex', id: r.id, k: m + 1, sx: e.clientX, sy: e.clientY, started: true, gesture: true, inserted: true }; capture(e); } else store.endGesture();
          schedule(); return;
        }
      }
      const rid = H.roomAt(F, P); if (rid) { clearSel(); st.sel.rooms.add(rid); schedule(); return; }
      clearSel(); schedule(); startPan(e); return;
    }
    if (tool === 'door' || tool === 'window' || tool === 'opening') {
      const hit = H.edgeAt(F, P, Math.max(0.3, tolM(12)));
      if (!hit) { ctx.toast(t('ed.noWall')); return; }
      let id = null; const fi = st.fi;
      const res = act((p) => { const x = O.addOpening(p, fi, { room: hit.room, edge: hit.edge, at: r2(hit.at), type: tool, ...(tool === 'door' ? { swing: 1 } : {}) }); id = x.id; return x.project; }, 'opening.add');
      if (res.ok) { clearSel(); st.sel.ops.add(id); } schedule(); return;
    }
    if (tool === 'rect' || tool === 'stairs' || tool === 'part') {
      if (tool === 'part' && !mainOfSel()) { ctx.toast(t('ed.partNeedsRoom')); return; }
      const a = snapP(P); st.draft = { kind: 'rect', a, b: a }; st.drag = { kind: 'draw', sx: e.clientX, sy: e.clientY, started: false }; capture(e); renderTool(); return;
    }
    if (tool === 'poly') {
      const q = snapP(P); const d = st.draft;
      if (!d) { st.draft = { kind: 'poly', pts: [q], cursor: q }; renderTool(); return; }
      const f = d.pts[0];
      if (d.pts.length >= 3 && Math.hypot(q[0] - f[0], q[1] - f[1]) <= Math.max(tol, 1e-9)) { closePoly(); return; }
      const l = d.pts[d.pts.length - 1]; if (q[0] !== l[0] || q[1] !== l[1]) d.pts.push(q); renderTool();
    }
  }
  function onMove(e) {
    const P = toPlan(e); const d = st.drag;
    st.hover = snapP(P); if (st.pick) st.hover = P;
    if (!d) {
      const F = floor(); const hrId = F ? H.roomAt(F, P) : null; const hr = hrId ? roomById(hrId) : null; const hid = hr ? (hr.partOf != null ? hr.partOf : hr.id) : null;
      if (hid !== st.hoverRoom) { st.hoverRoom = hid; showHiddenLabels(); }
      if (st.draft && st.draft.kind === 'poly') st.draft.cursor = snapP(P); renderTool(); renderStatus(); return;
    }
    if (!d.started) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_PX) return; d.started = true; st.toastedRefusal = false; if (d.kind === 'move' || d.kind === 'op' || (d.kind === 'vertex' && !d.gesture)) { store.beginGesture(d.kind); d.gesture = true; } }
    const fi = st.fi;
    if (d.kind === 'pan') { st.view = { ...st.view, cx: d.cx - (e.clientX - d.sx) / st.view.scale, cy: d.cy - (e.clientY - d.sy) / st.view.scale }; applyView(); return; }
    if (d.kind === 'draw') { st.draft.b = snapP(P); renderTool(); renderStatus(); return; }
    if (d.kind === 'move') {
      const raw = [P[0] - d.p0[0], P[1] - d.p0[1]];
      const tgt = [0, 1].map((i) => (st.snap > 0 ? r2(H.snapValue(d.ref[i] + raw[i], st.snap) - d.ref[i]) : r2(raw[i])));
      const dx = r2(tgt[0] - d.applied[0]), dy = r2(tgt[1] - d.applied[1]);
      if (dx || dy) { const ids = [...st.sel.rooms]; const res = act((p) => O.moveRooms(p, fi, ids, dx, dy), 'move'); if (res.ok) d.applied = tgt; }
      return;
    }
    if (d.kind === 'vertex') {
      const r = roomById(d.id); if (!r) return; const q = snapP(P); const v = r.poly[d.k];
      if (v && (v[0] !== q[0] || v[1] !== q[1])) act((p) => O.moveVertex(p, fi, d.id, d.k, q), 'corner.move');
      return;
    }
    if (d.kind === 'op') {
      const o = opById(d.id); const r = o && roomById(o.room); if (!r) return;
      const at = st.snap > 0 ? H.snapValue(H.atOnEdge(r, o.edge, P), st.snap) : r2(H.atOnEdge(r, o.edge, P));
      if (at !== o.at) act((p) => O.updateOpening(p, fi, d.id, { at }), 'opening.move');
    }
  }
  function onUp(e) {
    const d = st.drag; if (!d) return; st.drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (d.gesture) store.endGesture();
    if (d.kind === 'draw') { const dr = st.draft; st.draft = null; if (dr && d.started) commitRect(dr.a, snapP(toPlan(e))); }
    schedule();
  }
  function onCancel() { const d = st.drag; st.drag = null; if (d && d.gesture) store.endGesture(); if (d && d.kind === 'draw') st.draft = null; schedule(); }
  function onWheel(e) {
    e.preventDefault(); const f = Math.exp(-Math.max(-300, Math.min(300, e.deltaY)) * 0.0015);
    st.view = H.zoomAt(st.view, toPlan(e), f); schedule(true, false);
  }
  function zoomBy(f) { st.view = H.zoomAt(st.view, [st.view.cx, st.view.cy], f); schedule(true, false); }

  // Pinch-zoom with two touch pointers (review of Phase 2, point 3). Capture listeners run before the tool handlers;
  // while two fingers are down the tools see nothing, and a one-finger action that had begun is cancelled first.
  const touches = new Map(); let pinch = null;
  const mid = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  const planOfClient = (x, y) => { const R = svg.getBoundingClientRect(); return [st.view.cx + (x - R.left - R.width / 2) / st.view.scale, st.view.cy + (y - R.top - R.height / 2) / st.view.scale]; };
  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return; touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      if (st.drag) { if (st.drag.gesture) store.cancelGesture(); st.drag = null; st.draft = null; }
      const m = mid(); pinch = { d0: Math.max(m.d, 1), s0: st.view.scale, P0: planOfClient(m.x, m.y) }; capture(e); e.stopImmediatePropagation(); schedule();
    } else if (touches.size > 2) e.stopImmediatePropagation();
  }, { capture: true });
  svg.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || touches.size < 2) return; e.stopImmediatePropagation();
    const m = mid(); const sc = Math.max(2, Math.min(400, pinch.s0 * m.d / pinch.d0)); const R = svg.getBoundingClientRect();
    st.view = { ...st.view, scale: sc, cx: pinch.P0[0] - (m.x - R.left - R.width / 2) / sc, cy: pinch.P0[1] - (m.y - R.top - R.height / 2) / sc };
    schedule(true, false);
  }, { capture: true });
  const endTouch = (e) => { if (!touches.has(e.pointerId)) return; touches.delete(e.pointerId); if (pinch) { e.stopImmediatePropagation(); if (touches.size < 2) pinch = null; } };
  svg.addEventListener('pointerup', endTouch, { capture: true });
  svg.addEventListener('pointercancel', endTouch, { capture: true });
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onCancel);
  svg.addEventListener('pointerleave', () => { if (!st.drag) { st.hover = null; renderTool(); renderStatus(); } });
  svg.addEventListener('dblclick', (e) => { if (st.tool === 'poly' && st.draft) { e.preventDefault(); closePoly(); } });
  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });

  // ------------------------------------------------------------------ pick points (used by the image calibration)
  function updatePickBar() {
    const bar = $('.ed-pickbar'); if (!st.pick) { bar.hidden = true; return; }
    bar.hidden = false; $('.ed-pick-text').textContent = st.pick.text || t('ed.pickDefault', { n: st.pick.n });
    $('.ed-pick-count').textContent = t('ed.pickCount', { k: st.pick.pts.length, n: st.pick.n });
  }
  function pickPoints(n, promptText) {
    if (st.pick) st.pick.done(null);
    if (!visible() && ctx.showTab) ctx.showTab('plan');
    return new Promise((resolve) => {
      st.draft = null;
      st.pick = { n: Math.max(1, n | 0), pts: [], text: promptText || '', done: (v) => { st.pick = null; updatePickBar(); schedule(); resolve(v); } };
      updatePickBar(); schedule();
    });
  }

  // ------------------------------------------------------------------ UI events
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    const p = project(); const fi = st.fi;
    if (b.dataset.tool) { setTool(b.dataset.tool); return; }
    if (b.dataset.floor != null) { setFloorIdx(+b.dataset.floor); return; }
    if (b.dataset.room != null) {
      const id = b.dataset.room; if (!roomById(id)) return; if (e.shiftKey) { if (st.sel.rooms.has(id)) st.sel.rooms.delete(id); else st.sel.rooms.add(id); } else { clearSel(); st.sel.rooms.add(id); }
      st.sel.ops.clear(); revealRoom(id); schedule(); return;
    }
    switch (b.dataset.act) {
      case 'floor-add': case 'floor-copy': {
        let idx = null; const copy = b.dataset.act === 'floor-copy';
        const r = act((q) => { const x = O.addFloor(q, { name: t('ed.floorN', { n: q.floors.length }), copyFrom: copy ? fi : null }); idx = x.index; return x.project; }, copy ? 'floor.copy' : 'floor.add');
        if (r.ok) { setFloorIdx(idx); ctx.toast(t(copy ? 'ed.floorCopied' : 'ed.floorAdded')); }
        return;
      }
      case 'floor-rename': st.floorUi = 'rename'; renderFloors(); { const i = $('#ed-fname'); if (i) { i.focus(); i.select(); } } return;
      case 'floor-del': if (p.floors.length < 2) { ctx.toast(t('ed.floorDelNeed2')); return; } st.floorUi = 'delete'; renderFloors(); { const y = $('#ed-fdel-yes'); if (y) y.focus(); } return;
      case 'floor-ui-cancel': st.floorUi = null; renderFloors(); $('[data-act=floor-rename]').focus(); return;
      case 'floor-rename-ok': { const v = $('#ed-fname').value.trim(); st.floorUi = null; if (v) act((q) => O.renameFloor(q, fi, v), 'floor.rename'); schedule(); return; }
      case 'x-add-screen': case 'x-add-stair': { // placed at the floor's corner, to be moved by its numbers
        const F = floor(); const xs = F.rooms.flatMap((r) => r.poly.map((q) => q[0])), ys = F.rooms.flatMap((r) => r.poly.map((q) => q[1])); const x0 = xs.length ? Math.min(...xs) : 0, y0 = ys.length ? Math.max(...ys) : 0;
        const add = b.dataset.act === 'x-add-screen' ? { type: 'screen', x1: r2(x0), y1: r2(y0), x2: r2(x0 + 2), y2: r2(y0), h: 2 } : { type: 'stair', x: r2(x0), y: r2(y0 + 0.5), w: 0.9, d: 3, rise: r2((F.h ?? p.wallH) + 0.15), up: 'N' };
        act((q) => O.setExtras(q, fi, [...(F.extras || []), add]), 'extras.add'); schedule(); return;
      }
      case 'x-del': { const i = +b.dataset.i; act((q) => O.setExtras(q, fi, (floor().extras || []).filter((_, k) => k !== i)), 'extras.delete'); schedule(); return; }
      case 'floor-del-yes': { st.floorUi = null; const r = act((q) => O.removeFloor(q, fi), 'floor.delete'); if (r.ok) setFloorIdx(Math.max(0, fi - 1)); schedule(); return; }
      case 'side-toggle': { const ed = $('.ed'); const open = ed.dataset.side !== 'open'; ed.dataset.side = open ? 'open' : 'closed';
        for (const x of el.querySelectorAll('[data-act=side-toggle]')) x.setAttribute('aria-expanded', String(open));
        (open ? $('.ed-side [data-act=side-toggle]') : $('.ed-side-open')).focus(); return; }
      case 'zoom-in': zoomBy(1.25); return;
      case 'zoom-out': zoomBy(0.8); return;
      case 'fit': fit(); schedule(true, false); return;
      case 'pick-cancel': if (st.pick) st.pick.done(null); return;
      case 'delete-sel': deleteSelection(); return;
      case 'delete-vertex': if (st.sel.vertex) deleteSelection(); return;
      case 'cut-corner': { const v = st.sel.vertex; if (!v) return; const d = num($('#ed-i-cut') ? $('#ed-i-cut').value : st.cutD) || st.cutD; st.cutD = d; const r = act((q) => O.cutCorner(q, fi, v.room, v.k, d), 'corner.cut'); if (r.ok) st.sel.vertex = null; schedule(); return; }
      case 'select-room': clearSel(); if (roomById(b.dataset.id)) st.sel.rooms.add(b.dataset.id); schedule(); return;
      default:
    }
  });
  el.addEventListener('change', (e) => {
    const x = e.target;
    if (x.classList.contains('ed-snap')) { st.snap = +x.value; schedule(true, false); return; }
    if (x.classList.contains('ed-gridchk')) { st.grid = x.checked; applyView(); return; }
    if (x.dataset.f) onInspector(x.dataset.f, x);
  });
  el.addEventListener('keydown', (e) => {
    if (e.target.id === 'ed-fname') { if (e.key === 'Enter') { e.preventDefault(); $('[data-act=floor-rename-ok]').click(); } else if (e.key === 'Escape') { e.preventDefault(); $('[data-act=floor-ui-cancel]').click(); } }
  });
  $('.ed-add').addEventListener('submit', (e) => {
    e.preventDefault(); const fm = e.currentTarget; const v = (k) => fm.elements[k].value;
    const x = num(v('x')), y = num(v('y')), w = num(v('w')), h = num(v('h'));
    if ([x, y, w, h].some((q) => q == null) || w < MIN_SIDE || h < MIN_SIDE) { ctx.toast(t('app.refused', { reason: t('ed.err.badNumber') }), 'bad'); return; }
    const [kt, kv] = v('kind').split(':'); const name = v('name').trim() || (kt === 't' ? t('ed.type.' + kv) : defaultName());
    const room = { name, x, y, w, h, ...(kt === 't' ? { type: kv } : { type: 'room', kind: kv }) };
    const id = addRoomObj(room, 'room.add');
    if (id) { ctx.toast(t('ed.added', { name })); fm.elements.name.value = ''; fm.elements.x.value = f2(x + w); revealRoom(id); }
  });
  function revealRoom(id) {
    const r = roomById(id); if (!r) return; const vb = viewBox(); const b = H.contentBox({ rooms: [r] });
    if (b.x0 < vb.x || b.y0 < vb.y || b.x1 > vb.x + vb.w || b.y1 > vb.y + vb.h) { st.view = { ...st.view, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 }; schedule(true, false); }
  }

  const onKey = (e) => {
    if (!visible()) return;
    const tg = e.target; const inField = tg && tg.tagName && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable);
    if (e.key === 'Escape') {
      if (st.pick) { st.pick.done(null); e.preventDefault(); return; }
      if (inField) return;
      if (st.floorUi) { st.floorUi = null; renderFloors(); return; }
      if (st.draft) st.draft = null; else if (st.tool !== 'select') st.tool = 'select'; else { clearSel(); }
      st.sel.vertex = null; schedule(); e.preventDefault(); return;
    }
    if (inField || (tg && tg.closest && tg.closest('[role=tablist]'))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onCanvasOrBody = tg === svg || tg === document.body || tg === document.documentElement;
    if (e.code === 'Space' && onCanvasOrBody) { st.space = true; e.preventDefault(); return; }
    if (e.key === 'Delete' || (e.key === 'Backspace' && tg === svg)) { deleteSelection(); e.preventDefault(); return; }
    if (e.key === 'Enter' && st.draft && st.draft.kind === 'poly' && (tg === svg || onCanvasOrBody)) { if (closePoly()) e.preventDefault(); return; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key]) {
      if (!st.sel.rooms.size && !st.sel.ops.size && !st.sel.vertex) return;
      const s = (st.snap > 0 ? st.snap : 0.01) * (e.shiftKey ? 10 : 1); nudge(r2(arrows[e.key][0] * s), r2(arrows[e.key][1] * s)); e.preventDefault(); return;
    }
    if (e.key === '+' || e.key === '=') { zoomBy(1.25); e.preventDefault(); return; }
    if (e.key === '-' || e.key === '_') { zoomBy(0.8); e.preventDefault(); return; }
    if (e.code === 'KeyF') { fit(); schedule(true, false); e.preventDefault(); return; }
    const tl = TOOLS.find(([, code]) => code === e.code); if (tl && !e.shiftKey) { setTool(tl[0]); e.preventDefault(); }
  };
  const onKeyUp = (e) => { if (e.code === 'Space') st.space = false; };
  // listeners outside the view end with the shell (ctx.signal aborts when the language changes and the views are rebuilt)
  const life = ctx.signal ? { signal: ctx.signal } : {};
  const onEnd = (ro) => { if (ctx.signal) ctx.signal.addEventListener('abort', () => ro.disconnect()); return ro; };
  document.addEventListener('keydown', onKey, life);
  document.addEventListener('keyup', onKeyUp, life);
  window.addEventListener('blur', () => { st.space = false; }, life);

  // On a wide screen the canvas fills the window height below the toolbars; on a phone (CSS) it is 60 % of the height.
  function sizeStage() {
    if (!visible()) return; const ed = $('.ed');
    if (window.innerWidth <= 760) { ed.style.height = ''; return; }
    const top = ed.getBoundingClientRect().top + window.scrollY; const h = Math.max(420, Math.round(window.innerHeight - top - 12));
    if (ed.style.height !== h + 'px') ed.style.height = h + 'px';
  }
  window.addEventListener('resize', () => { sizeStage(); }, life);
  if (typeof ResizeObserver === 'function') onEnd(new ResizeObserver(() => { if (!visible()) return; if (!st.fitted || st.needFit) { if (fit()) schedule(true, false); } else applyView(); })).observe(stage);

  store.subscribe((p, info) => {
    if (info && REPLACED.has(info.label)) { st.needFit = true; st.floorUi = null; }
    clampFloor(); pruneSel(); schedule();
  });

  const api = {
    setFloor(fi) { setFloorIdx(fi); },
    floorIndex: () => st.fi,
    refresh() { want.plan = true; want.panels = true; flush(); },
    onFloorChange(cb) { floorCbs.add(cb); return () => floorCbs.delete(cb); },
    pickPoints,
    setTool, tool: () => st.tool,
    select(ids = [], opIds = []) { clearSel(); for (const id of ids) st.sel.rooms.add(id); for (const id of opIds) st.sel.ops.add(id); pruneSel(); schedule(); },
    selection: () => ({ rooms: [...st.sel.rooms], openings: [...st.sel.ops], vertex: st.sel.vertex ? { ...st.sel.vertex } : null }),
    view: () => ({ ...st.view }),
    fit() { fit(); schedule(true, false); },
    /** Client (page) pixel position of a plan point, for tests and overlays. */
    planToClient(x, y) { const m = svg.getScreenCTM(); const q = new DOMPoint(x, y).matrixTransform(m); return { x: q.x, y: q.y }; },
  };

  return {
    show(c) {
      if (c) ctx = c; if (st.pickCancel) { clearTimeout(st.pickCancel); st.pickCancel = null; }
      want.plan = want.panels = true; flush();
    },
    hide() {
      st.draft = null; st.space = false; if (st.drag) onCancel();
      // showTab('plan') while on the plan calls hide() then show(): cancel a pending pick only if we really left
      if (st.pick && !st.pickCancel) st.pickCancel = setTimeout(() => { st.pickCancel = null; if (!visible() && st.pick) st.pick.done(null); }, 0);
    },
    api,
  };
}

