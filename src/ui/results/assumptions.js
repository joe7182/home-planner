// Values-used tab ("assumptions panel"): every registry value with its source and status; numbers can be changed (kept in
// project.assumptions, checked by the validator against the row's allowed range), each changed value is marked and can be
// reset, all at once too. Data-table values the results use (materials, city, glass) are listed read-only below.
import { asmName } from '../../i18n/asm-name.js';
import { sourceShown } from '../../i18n/sources.js';
import { unitText } from '../../i18n/units.js';
import { REGISTRY, use } from '../../core/assumptions/registry.js';
import { collectAssumptions } from '../../core/assumptions/trace.js';
import { setAssumption } from '../../core/model/ops.js';
import { fmtNum } from '../trace/trace.js';
import { readableValue } from '../trace/readable.js';
import { GENERATOR, generatorOnlyRow } from '../../app/features.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmtV = (v) => (typeof v === 'number' ? fmtNum(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : 4) : (() => { const s = JSON.stringify(v); return s.length > 120 ? s.slice(0, 117) + '…' : s; })());
const ui = { q: '', used: false, changed: false, weak: false };

function usedRows(R) {
  const m = new Map(); const add = (t) => { for (const [k, a] of collectAssumptions(t)) if (!m.has(k)) m.set(k, a); };
  try { const C = R.cooling(); add(C.total); C.units.forEach((u) => add(u.acTrace)); } catch { /* no rooms */ }
  for (const k of ['pv', 'quantities', 'electrical', 'sun', 'upgrades', 'checks']) {
    let v; try { v = R[k](); } catch { v = null; } if (!v || !v.traces) continue; for (const t of v.traces) add(t);
  }
  return m;
}

export function render(R, ctx) {
  const { t } = ctx; const ov = R.ov || {}; const used = usedRows(R); const nChanged = Object.keys(ov).length;
  const keys = Object.keys(REGISTRY).filter((k) => {
    if (!GENERATOR && generatorOnlyRow(k) && !(k in ov)) return false; // rows only the (switched off) plan drawing reads
    const row = use(k, ov); const st = row.verify ? 'verify' : row.status;
    if (ui.used && !used.has(k)) return false; if (ui.changed && !(k in ov)) return false; if (ui.weak && st !== 'verify' && st !== 'estimate') return false;
    if (ui.q && !(k + ' ' + t('asm.' + k) + ' ' + (row.source || '') + ' ' + sourceShown(row.source || '', ctx.lang, t)).toLowerCase().includes(ui.q.toLowerCase())) return false; return true;
  });
  const row = (k) => {
    const def = REGISTRY[k]; const a = use(k, ov); const st = k in ov ? 'user' : a.verify ? 'verify' : a.status; const num = typeof def.value === 'number';
    const val = num ? `<input type="number" step="any" data-asm="${esc(k)}" value="${a.value}" ${def.min != null ? `min="${def.min}"` : ''} ${def.max != null ? `max="${def.max}"` : ''} aria-label="${esc(t('asm.' + k))}">`
      : `<div class="tr-struct" title="${esc(t('asm.readOnly'))}">${readableValue(k, a.value, t)}</div>`;
    return `<tr class="${k in ov ? 'asm-changed' : ''}"><th scope="row"><span class="tr-name" data-key="${esc(k)}">${esc(t('asm.' + k))}</span></th><td>${val} ${esc(unitText(def.unit, ctx.lang))}
      ${k in ov ? `<div class="note">${esc(t('asm.default', { v: fmtV(def.value) }))} <button type="button" data-asm-reset="${esc(k)}">${esc(t('asm.reset'))}</button></div>` : ''}</td>
      <td><span class="chip st-${st}"><span class="tr-st st-${st}">${esc(t('trace.mark.' + st))}</span> ${esc(t('trace.status.' + st))}</span></td><td class="tr-source" dir="auto">${esc(sourceShown(a.source || '', ctx.lang, ctx.t))}${def.min != null ? ` · ${esc(t('trace.allowed', { min: def.min, max: def.max }))}` : ''}</td></tr>`;
  };
  const data = [...used.values()].filter((a) => !(a.key in REGISTRY));
  return `<h3>${esc(t('asm.title'))}</h3><p class="note">${esc(t('asm.note'))}</p>
    <div class="asm-bar"><label>${esc(t('asm.search'))} <input type="search" data-asm-q value="${esc(ui.q)}"></label>
      <label><input type="checkbox" data-asm-f="used" ${ui.used ? 'checked' : ''}> ${esc(t('asm.onlyUsed'))}</label>
      <label><input type="checkbox" data-asm-f="changed" ${ui.changed ? 'checked' : ''}> ${esc(t('asm.onlyChanged'))}</label>
      <label><input type="checkbox" data-asm-f="weak" ${ui.weak ? 'checked' : ''}> ${esc(t('asm.onlyWeak'))}</label>
      <span class="asm-count">${esc(t('asm.count', { n: keys.length, all: Object.keys(REGISTRY).filter((k) => GENERATOR || !generatorOnlyRow(k) || k in ov).length }))}</span>
      ${nChanged ? `<b>${esc(t('asm.changed', { n: nChanged }))}</b> <button type="button" data-asm-reset-all>${esc(t('asm.resetAll'))}</button>` : ''}</div>
    <div class="res-scroll"><table class="res-tab asm-tab"><thead><tr>${['key', 'value', 'status', 'source'].map((c) => `<th scope="col">${esc(t('asm.col.' + c))}</th>`).join('')}</tr></thead><tbody>${keys.map(row).join('')}</tbody></table></div>
    ${data.length ? `<h3>${esc(t('trace.values'))}</h3><div class="res-scroll"><table class="res-tab asm-tab"><tbody>${data.map((a) => { const st = a.verify ? 'verify' : a.status; return `<tr><th scope="row" data-key="${esc(a.key)}">${esc(asmName(a.key, t) || t('trace.unnamed'))}</th><td class="ltr">${esc(fmtV(a.value))} ${esc(unitText(a.unit, ctx.lang))}</td><td><span class="chip st-${st}"><span class="tr-st st-${st}">${esc(t('trace.mark.' + st))}</span> ${esc(t('trace.status.' + st))}</span></td><td class="tr-source" dir="auto">${esc(sourceShown(a.source || '', ctx.lang, ctx.t))}${a.conflict ? ' · ' + esc(a.conflict) : ''}</td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
}

export function bind(el, ctx, R, rerender) {
  const { store, t } = ctx; // a changed value redraws through the store; filters redraw through rerender
  el.querySelector('[data-asm-q]')?.addEventListener('change', (e) => { ui.q = e.target.value; rerender(); });
  el.querySelectorAll('[data-asm-f]').forEach((c) => c.addEventListener('change', () => { ui[c.dataset.asmF] = c.checked; rerender(); }));
  el.querySelectorAll('[data-asm]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.asm; const v = i.value === '' ? undefined : +i.value;
    const r = store.dispatch((p) => setAssumption(p, k, v), 'value ' + k);
    if (!r.ok) { ctx.toast(t('asm.bad', { key: k, why: (r.errors || [r.error]).join('; ') }), 'bad'); i.value = (store.get().assumptions || {})[k] ?? REGISTRY[k].value; }
  }));
  el.querySelectorAll('[data-asm-reset]').forEach((b) => b.addEventListener('click', () => store.dispatch((p) => setAssumption(p, b.dataset.asmReset, undefined), 'reset ' + b.dataset.asmReset)));
  el.querySelector('[data-asm-reset-all]')?.addEventListener('click', () => store.dispatch((p) => Object.keys(p.assumptions || {}).reduce((q, k) => setAssumption(q, k, undefined), p), 'reset all values'));
}
