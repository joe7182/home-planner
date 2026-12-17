// Trace panel (Phase 3a, first deliverable): every result number is a button; clicking it opens a side panel that
// shows how the number was obtained — formula, reference, inputs (nested results open in turn), every value it rests on
// with its source and status (referenced / estimate / verify / design rule / your value), the range where inputs are
// estimates, and warnings. All result tabs use this one component.
//
//   const host = createTraceHost(rootEl, ctx);       // once per view; owns the side panel and click handling
//   host.num(trace, {digits, unit, label})            // → HTML of a clickable number with its status mark
//   host.badge(trace)                                 // → HTML of the status mark alone
//   host.open(trace)                                  // open the panel on a trace
//   host.reset()                                      // forget registered traces (call before re-rendering a view)
import { asmName } from '../../i18n/asm-name.js';
import { sourceShown } from '../../i18n/sources.js';
import { unitText } from '../../i18n/units.js';
import { nounFor } from '../../i18n/plural.js';
import { statusOf, isTrace, collectWarnings, collectAssumptions, walk, STATUS_ORDER } from '../../core/assumptions/trace.js';
import { readableValue } from './readable.js';
import { REGISTRY } from '../../core/assumptions/registry.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const fmtNum = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : '–');
const autoDigits = (v) => { const a = Math.abs(v); return Number.isInteger(v) || a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3; };

/** Words with a fallback: a missing optional label shows the raw name (inputs), never throws. */
function opt(ctx, key, fallback, params) { try { return ctx.t(key, params); } catch { return fallback; } }
const isMsg = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.key === 'string' && !('value' in v) && !('peakLo' in v);
// input name → dictionary family for its word values (anything else is looked up as trace.val.<value>)
const VAL_NS = { acUnit: 'opt.acUnit.', use: 'ed.kind.', kind: 'ed.kind.', role: 'ed.role.', circuitType: 'elb.type.', group: 'elb.type.', type: 'elb.type.', acMode: 'pv.mode.', batteryType: 'pv.batt.', pshSource: 'pv.source.' };

export function createTraceHost(root, ctx) {
  const reg = new Map(); let seq = 0; const stack = []; let returnFocus = null;
  const panel = document.createElement('aside');
  panel.className = 'tr-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-labelledby', 'tr-title'); panel.tabIndex = -1;
  // the panel is in the page only while open: each view has its own host, and only one #tr-title may exist
  if (ctx.signal) ctx.signal.addEventListener('abort', () => panel.remove());
  const id = (t) => { for (const [k, v] of reg) if (v === t) return k; const k = 't' + (++seq); reg.set(k, t); return k; };
  const statusWord = (s) => ctx.t('trace.status.' + s);

  // count words used as units take the noun form the number needs (src/i18n/plural.js: «3 ألواح», «15 لوح»); the
  // number comes first and the unit follows in the page's direction. In Arabic, lengths and areas read م, م², م³;
  // engineering symbols (W, kWh, BTU/h) stay as written.
  const NOUN = { pcs: 'piece', bag: 'bag', panels: 'panel', batteries: 'battery', rooms: 'room', sockets: 'socket', circuits: 'circuit' };
  const AR_UNIT = { 'm²': 'م²', 'm³': 'م³', m: 'م' };
  const unitFor = (raw, n) => {
    if (!raw || raw === '-' || raw === 'count') return '';
    if (NOUN[raw]) return nounFor(typeof n === 'number' ? n : 0, NOUN[raw], ctx.lang);
    return ctx.lang === 'ar' && AR_UNIT[raw] ? AR_UNIT[raw] : raw;
  };
  function parts(t, o = {}) {
    const v = t.value; const raw = o.unit ?? t.unit;
    if (Array.isArray(v)) return { n: v.map((x) => fmtNum(x, o.digits ?? autoDigits(x))).join(' – '), u: unitFor(raw, v[v.length - 1]) };
    if (typeof v === 'number') return { n: fmtNum(v, o.digits ?? autoDigits(v)), u: unitFor(raw, v) };
    return { n: v == null ? '–' : String(v), u: '' };
  }
  function value(t, o = {}) { const p = parts(t, o); return p.u ? p.n + ' ' + p.u : p.n; }
  const valueHtml = (t, o) => { const p = parts(t, o); return `<bdi class="tr-n">${esc(p.n)}</bdi>${p.u ? ' ' + esc(p.u) : ''}`; };
  const badge = (t) => { const s = statusOf(t); return `<span class="tr-st st-${s}" title="${esc(statusWord(s))}" aria-hidden="true">${esc(ctx.t('trace.mark.' + s))}</span>`; };
  function num(t, o = {}) {
    if (!isTrace(t)) return esc(t == null ? '–' : String(t));
    const s = statusOf(t); const label = o.label ? o.label + ': ' : '';
    return `<button type="button" class="tr-num st-${s}" data-trace="${id(t)}" aria-label="${esc(label + value(t, o) + ' — ' + statusWord(s) + '. ' + ctx.t('trace.howOpen'))}">${valueHtml(t, o)}${badge(t)}</button>`;
  }

  function inputRow(name, v) {
    // the inputs a range moved: one line each (registry key, its low…high, and the house total at each end)
    if (Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && 'key' in x && 'peakLo' in x)) {
      const label0 = opt(ctx, 'trace.in.' + name, name);
      return `<tr><th scope="row">${esc(label0)}</th><td colspan="2"><ul class="tr-varied">${v.map((x) => { return `<li data-key="${esc(x.key)}">${esc(asmName(x.key, ctx.t) || ctx.t('trace.unnamed'))}: <span class="ltr">${esc(fmtNum(x.lo, autoDigits(x.lo)))} … ${esc(fmtNum(x.hi, autoDigits(x.hi)))} → ${esc(fmtNum(x.peakLo, 0))} … ${esc(fmtNum(x.peakHi, 0))} W</span></li>`; }).join('')}</ul></td></tr>`;
    }
    const label = opt(ctx, 'trace.in.' + name, name);
    if (isTrace(v)) return `<tr><th scope="row"><bdi>${esc(label)}</bdi></th><td>${num(v)}</td><td class="tr-src">${esc(opt(ctx, 'formula.' + v.formulaId, v.formulaId))}</td></tr>`;
    if (v && typeof v === 'object' && 'value' in v && v.status) return `<tr><th scope="row">${esc(label)}</th><td class="ltr">${esc(fmtAny(v.value))}${v.unit && v.unit !== '-' ? ' ' + esc(v.unit) : ''}</td><td class="tr-src"><span class="tr-st st-input">${esc(ctx.t('trace.mark.input'))}</span> ${esc(ctx.t('trace.status.input'))}</td></tr>`;
    const words = isWords(v);
    return `<tr><th scope="row">${esc(label)}</th><td${words ? '' : ' class="ltr"'}>${valHtml(name, v)}</td><td></td></tr>`;
  }
  // A value in the inputs table: a message ({key, params}) is translated; a word the calculation uses as a value
  // (a room kind, a circuit type, a mode…) is shown in the reader's language when the dictionary has it; numbers and
  // lists stay as they are. Lists of records (cable sizing steps) are one line per record.
  function valText(name, v) {
    if (isMsg(v)) return opt(ctx, v.key, v.key, v.params);
    if (typeof v === 'string' && name === 'factor') return asmName(v, ctx.t) || ctx.t('trace.unnamed'); // a registry key: its name
    if (typeof v === 'string') { const ns = VAL_NS[name]; return (ns && opt(ctx, ns + v, null)) || opt(ctx, 'trace.val.' + v, v); }
    if (Array.isArray(v) && v.every((x) => typeof x === 'string' || isMsg(x))) return v.map((x) => valText(name, x)).join(ctx.t('app.listSep'));
    return fmtAny(v);
  }
  function valHtml(name, v) {
    if (Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x) && !isMsg(x))) {
      return `<ul class="tr-varied">${v.map((x) => `<li>${Object.entries(x).map(([k, y]) => `${esc(opt(ctx, 'trace.in.' + k, k))}: <span${isWords(y) ? '' : ' class="ltr"'}>${esc(valText(k, y))}</span>`).join(' · ')}</li>`).join('')}</ul>`;
    }
    return esc(valText(name, v));
  }
  const isWords = (v) => isMsg(v) || (typeof v === 'string' && !/^[\d\s.:,+\-–−×/%°]*$/.test(v)) || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' || isMsg(x)));
  function rowHtml(a) {
    const st = a.verify ? 'verify' : a.status; const reg = REGISTRY[a.key];
    const name = asmName(a.key, ctx.t) || ctx.t('trace.unnamed');
    return `<tr class="st-row-${st}" data-key="${esc(a.key)}"><th scope="row"><span class="tr-name">${esc(name)}</span></th>
      <td class="${a.value && typeof a.value === 'object' ? 'tr-struct' : 'ltr'}">${a.value && typeof a.value === 'object' ? readableValue(a.key, a.value, ctx.t) : esc(fmtAny(a.value))}${unitText(a.unit, ctx.lang) ? ' <span class="note" dir="auto">' + esc(unitText(a.unit, ctx.lang)) + '</span>' : ''}</td>
      <td><span class="chip st-${st}"><span class="tr-st st-${st}">${esc(ctx.t('trace.mark.' + st))}</span> ${esc(statusWord(st))}</span>${a.verify ? `<div class="tr-verify">${esc(ctx.t('trace.verifyNote'))}</div>` : ''}${a.conflict ? `<div class="tr-verify ltr">${esc(a.conflict)}</div>` : ''}<div class="tr-source" dir="auto">${esc(sourceShown(a.source || '', ctx.lang, ctx.t))}</div>${reg && reg.min != null ? `<div class="tr-source">${esc(ctx.t('trace.allowed', { min: reg.min, max: reg.max }))}</div>` : ''}</td></tr>`;
  }
  function render() {
    const t = stack[stack.length - 1]; if (!t) { close(); return; }
    const s = statusOf(t); const f = { expr: opt(ctx, 'fx.expr.' + t.formulaId, '?'), ref: opt(ctx, 'fx.ref.' + t.formulaId, '') };
    const title = opt(ctx, 'formula.' + t.formulaId, t.formulaId);
    const own = t.assumptions || []; const warn = collectWarnings(t).slice(0, 12);
    // the user's own values anywhere below this result (e.g. the design temperatures under the house total), so they are seen without opening each level
    const mine = [...collectAssumptions(t).values()].filter((a) => a.status === 'user' && !own.some((o) => o.key === a.key));
    const inputs = Object.entries(t.inputs || {});
    const range = t.range ? `<section class="tr-range"><h3>${esc(ctx.t('trace.range'))}</h3><p><b><bdi class="tr-n">${esc(fmtNum(t.range.low, 0))} – ${esc(fmtNum(t.range.high, 0))}</bdi> ${esc(unitFor(t.unit, t.range.high))}</b></p><p class="note">${esc(ctx.t('trace.rangeNote'))}</p>${(t.range.items || []).length ? `<ul class="tr-varied">${t.range.items.map((i) => `<li data-key="${esc(i.key)}">${esc(asmName(i.key, ctx.t) || ctx.t('trace.unnamed'))}: <bdi class="tr-n">${esc(fmtAny(i.lo))} … ${esc(fmtAny(i.hi))}${i.peakLo != null ? ` → ${esc(fmtNum(i.peakLo, 0))} … ${esc(fmtNum(i.peakHi, 0))} W` : ''}</bdi></li>`).join('')}</ul>` : ''}</section>` : '';
    panel.innerHTML = `
      <header class="tr-head">
        ${stack.length > 1 ? `<button type="button" class="tr-back" data-tr-back>${esc(ctx.t('trace.back'))}</button>` : ''}
        <h2 id="tr-title">${esc(title)}</h2>
        <button type="button" class="tr-close" data-tr-close aria-label="${esc(ctx.t('trace.close'))}">×</button>
      </header>
      <div class="tr-body">
        <p class="tr-value"><span class="ltr">${esc(value(t))}</span> <span class="chip st-${s}"><span class="tr-st st-${s}">${esc(ctx.t('trace.mark.' + s))}</span> <span class="tr-stword">${esc(statusWord(s))}</span></span></p>
        <p class="note">${esc(ctx.t('trace.statusWhy.' + s))}</p>
        ${mine.length ? `<section class="tr-mine"><h3>${esc(ctx.t('trace.mine'))}</h3><table class="tr-tab tr-asm">${mine.map(rowHtml).join('')}</table></section>` : ''}
        ${range}
        <section><h3>${esc(ctx.t('trace.formula'))}</h3><p class="tr-expr" dir="auto">${esc(f.expr)}</p><p class="tr-ref">${esc(ctx.t('trace.reference'))}: <bdi>${esc(f.ref)}</bdi></p>${(t.refs || []).length ? `<p class="tr-ref ltr">${t.refs.map(esc).join(' · ')}</p>` : ''}</section>
        ${inputs.length ? `<section><h3>${esc(ctx.t('trace.inputs'))}</h3><table class="tr-tab">${inputs.map(([k, v]) => inputRow(k, v)).join('')}</table></section>` : ''}
        ${own.length ? `<section><h3>${esc(ctx.t('trace.values'))}</h3><p class="note">${esc(ctx.t('trace.valuesNote'))}</p><table class="tr-tab tr-asm">${[...own].sort((a, b) => order(a) - order(b)).map(rowHtml).join('')}</table></section>` : ''}
        ${warn.length ? `<section class="tr-warn"><h3>${esc(ctx.t('trace.warnings'))}</h3><ul>${warn.map((w) => `<li>${esc(typeof w === 'string' ? w : opt(ctx, w.key, w.key, w.params))}</li>`).join('')}</ul></section>` : ''}
      </div>`;
    if (!panel.isConnected) document.body.appendChild(panel);
    panel.hidden = false; const h = panel.querySelector('#tr-title'); h.tabIndex = -1; h.focus();
  }
  const order = (a) => ['verify', 'estimate', 'user', 'design-rule', 'referenced', 'exact'].indexOf(a.verify ? 'verify' : a.status);
  function open(t, from) {
    if (!isTrace(t)) return;
    if (from) { stack.length = 0; returnFocus = from; } // a number on the page: a fresh path
    else if (panel.hidden) { stack.length = 0; returnFocus = document.activeElement; }
    stack.push(t); render();
  }
  function close() { panel.hidden = true; panel.remove(); stack.length = 0; const f = returnFocus; returnFocus = null; if (f && f.isConnected) f.focus(); }

  const onClick = (e) => {
    const b = e.target.closest('[data-trace]'); if (!b) return;
    const t = reg.get(b.dataset.trace); if (t) { e.preventDefault(); open(t, panel.contains(b) ? null : b); }
  };
  root.addEventListener('click', onClick);
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-tr-close]')) { close(); return; }
    if (e.target.closest('[data-tr-back]')) { stack.pop(); render(); return; }
    onClick(e);
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); if (stack.length > 1) { stack.pop(); render(); } else close(); } });
  // ---- status marks once per card or table (Phase 6b) ----------------------------------------------------------
  // Most numbers of a card or table rest on the same unconfirmed values (the city's design temperatures, say). Those
  // shared values are named once above the group; a number keeps its own mark only for what it uses beyond them.
  const UNSURE = new Set(['verify', 'estimate']);
  const worst = (list) => list.reduce((b, x) => (STATUS_ORDER.indexOf(x) < STATUS_ORDER.indexOf(b) ? x : b), 'exact');
  function rowsOf(t) { // key → status of every value the result rests on
    const m = new Map();
    walk(t, (n) => {
      for (const a of n.assumptions || []) m.set(a.key, a.verify ? 'verify' : a.status);
      for (const [k, v] of Object.entries(n.inputs || {})) if (v && typeof v === 'object' && !isTrace(v) && v.status && v.status !== 'input') m.set('in:' + k + ':' + (v.key || ''), v.status);
    });
    return m;
  }
  const GROUP = '.res-cards, table, .res-group'; // a row of cards, a table, or a block a view marks as one
  function marks(container, sel = GROUP) {
    for (const g of container.querySelectorAll(sel)) {
      if (g.closest('.tr-panel')) continue;
      const btns = [...g.querySelectorAll('button.tr-num[data-trace]')].filter((b) => b.parentElement.closest(sel) === g && reg.get(b.dataset.trace));
      if (!btns.length) continue;
      const rows = btns.map((b) => rowsOf(reg.get(b.dataset.trace)));
      const unsure = (m) => new Set([...m].filter(([, st]) => UNSURE.has(st)).map(([k]) => k));
      // a value is shared when at least half of the numbers that rest on unconfirmed values use it
      // values of one family (elec.lux.bed, elec.lux.bath …: each room kind its own lighting level) count together, so
      // "each room's lighting level is an estimate" is said once; a key of two parts is its own family
      const fam = (k) => (k.split('.').length > 2 ? k.replace(/\.[^.]+$/, '') : k);
      const majority = (us) => { const sets = us.filter((u) => u.size); const tally = new Map(); const keys = new Set();
        for (const u of sets) { const fs = new Set(); for (const k of u) if (!k.startsWith('in:')) { keys.add(k); fs.add(fam(k)); } for (const f of fs) tally.set(f, (tally.get(f) || 0) + 1); }
        return new Set([...keys].filter((k) => (tally.get(fam(k)) || 0) * 2 >= sets.length)); };
      const uns = rows.map(unsure); const whole = majority(uns);
      // in a table each column also has its own common values (the roof column rests on the roof's values …)
      const col = btns.map((b) => { const c = b.closest('td, th'); return g.tagName === 'TABLE' && c ? c.cellIndex : -1; });
      // … and when every number of a column rests on unconfirmed values (each room kind its own lighting level, say),
      // the column's values are named once with the rest
      const colShared = new Map(); for (const c of new Set(col)) if (c >= 0) {
        const us = uns.filter((_, i) => col[i] === c);
        colShared.set(c, us.length > 1 && us.every((u) => u.size) ? new Set(us.flatMap((u) => [...u].filter((k) => !k.startsWith('in:')))) : majority(us));
      }
      const allowed = (i) => new Set([...whole, ...(colShared.get(col[i]) || [])]);
      const shared = new Set([...whole, ...[...colShared.values()].flatMap((x) => [...x])]);
      if (!shared.size) continue;
      btns.forEach((b, i) => {
        const ok = allowed(i); const rest = [...rows[i]].filter(([k]) => !ok.has(k)).map(([, st]) => st);
        const st = worst(rest.length ? rest : ['exact']); const mark = b.querySelector('.tr-st');
        b.classList.add('st-inherits');
        if (mark) { mark.className = 'tr-st st-' + st; mark.textContent = ctx.t('trace.mark.' + st); mark.title = statusWord(st); mark.hidden = !UNSURE.has(st); }
      });
      const stOf = (k) => rows.find((m) => m.has(k)).get(k); const nV = [...shared].filter((k) => stOf(k) === 'verify').length;
      const st = nV ? 'verify' : 'estimate';
      const names = [...shared].map((k) => asmName(k, ctx.t) || ctx.t('trace.unnamed'));
      const note = document.createElement('p'); note.className = 'st-shared st-' + st;
      note.innerHTML = `<span class="tr-st st-${st}" aria-hidden="true">${esc(ctx.t('trace.mark.' + st))}</span> ${esc(ctx.t('trace.shared', { n: shared.size, v: nV, e: shared.size - nV }))} <details class="st-shared-list"><summary>${esc(ctx.t('trace.sharedList'))}</summary>${names.map((x) => `<bdi>${esc(x)}</bdi>`).join(ctx.lang === 'ar' ? '، ' : ', ')}</details>`;
      if (g.tagName === 'TABLE' || g.classList.contains('res-cards')) (g.closest('.res-scroll') || g).before(note); else { const h = g.querySelector(':scope > .res-card-h, :scope > h3, :scope > h4'); if (h) h.after(note); else g.prepend(note); }
    }
  }

  return { num, badge, open, close, marks, reset() { reg.clear(); }, isOpen: () => !panel.hidden, panel, value };
}

function fmtAny(v) {
  if (typeof v === 'number') return fmtNum(v, autoDigits(v));
  if (typeof v === 'boolean') return v ? '✓' : '✗';
  if (Array.isArray(v)) { const s = JSON.stringify(v); return s.length > 160 ? s.slice(0, 157) + '…' : s; }
  if (v && typeof v === 'object') { const s = JSON.stringify(v); return s.length > 160 ? s.slice(0, 157) + '…' : s; }
  return v == null ? '–' : String(v);
}
