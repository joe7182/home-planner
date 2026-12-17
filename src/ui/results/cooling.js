// Cooling & AC tab: house total with its range, the hollow-block note when a block wall is chosen (shown first, in a
// box: the reviewer asked for the 22,050–30,575 W spread to stay prominent), then room by room: peak, range, AC, and the
// nine parts of each peak. Every number opens its trace.
import { COMP } from '../../core/calc/cooling.js';
import { fmtNum } from '../trace/trace.js';
import { REGISTRY } from '../../core/assumptions/registry.js';
import { setAssumption } from '../../core/model/ops.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function render(R, ctx, host) {
  const { t } = ctx; const C = R.cooling(); const s = R.settings;
  if (!C.units.length) return `<p class="note">${esc(t('cool.none'))}</p>`;
  const warn = s.warnings.filter((w) => w.key !== 'results.blockSpread').map((w) => `<p class="res-warn">${esc(t(w.key, w.params))}</p>`).join('');
  const B = C.blockSpread;
  const block = B ? `<section class="res-block" role="note" aria-labelledby="cool-block-h"><h3 id="cool-block-h">${esc(t('cool.blockTitle'))}</h3>
    <p>${esc(t('cool.block', { low: fmtNum(B.low, 0), high: fmtNum(B.high, 0), pct: Math.round(B.pct * 100), pctLow: Math.round((B.high / B.low - 1) * 100) }))}</p>
    <p class="res-band">${host.num(C.range.trace, { digits: 0 })}</p></section>` : '';
  const nAc = C.units.reduce((a, u) => a + u.ac.n, 0), btu = C.units.reduce((a, u) => a + u.ac.btu, 0);
  const head = `<div class="res-cards">
    <div class="res-card"><div class="res-card-h">${esc(t('cool.total'))}</div><div class="res-big">${host.num(C.total, { digits: 0, label: t('cool.total') })}</div><p class="note">${esc(t('cool.totalNote'))}</p></div>
    <div class="res-card"><div class="res-card-h">${esc(t('cool.range'))}</div><div class="res-big">${host.num(C.range.trace, { digits: 0, label: t('cool.range') })}</div></div>
    <div class="res-card"><div class="res-card-h">${esc(t('cool.acCount'))}</div><div class="res-big">${esc(t('cool.acSum', { n: nAc, btu: fmtNum(btu, 0) }))}</div></div>
  </div>
  <p class="note">${t('cool.uLine', { wall: host.num(C.setup.wallU), roof: host.num(C.setup.roofU), shgc: host.num(C.setup.shgc) })}</p>`;
  const top = (u) => COMP.reduce((a, c) => (u.parts[c].value > u.parts[a].value ? c : a), COMP[0]);
  const rows = C.units.map((u) => `<tr>
    <td><bdi>${esc(u.floor)}</bdi></td><th scope="row"><bdi>${esc(u.name)}</bdi></th><td class="num">${fmtNum(u.areaM2, 1)}</td>
    <td class="num">${host.num(u.peak, { digits: 0, label: u.name })}</td><td class="num ltr">${u.peakMonth}/${u.peakHour}</td>
    <td class="num ltr">${fmtNum(u.range.low, 0)} – ${fmtNum(u.range.high, 0)}</td><td class="num">${fmtNum(u.peak.value / u.areaM2, 0)}</td>
    <td class="num">${host.num(u.acTrace, { digits: 0, label: u.name })}${u.ac.n > 1 ? ` <span class="note">(${u.ac.n}×)</span>` : ''}</td>
    <td class="num ${u.ac.margin < 1 ? 'bad' : ''}">${fmtNum(u.ac.margin, 2)}</td><td>${esc(t('trace.in.' + top(u)))}</td></tr>`).join('');
  const table = `<div class="res-scroll"><table class="res-tab"><thead><tr>${['floor', 'room', 'area', 'peak', 'when', 'range', 'wm2', 'ac', 'margin', 'top'].map((k) => `<th scope="col">${esc(t('cool.col.' + k))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const parts = `<h3>${esc(t('cool.parts'))}</h3><div class="res-scroll"><table class="res-tab res-parts"><thead><tr><th scope="col">${esc(t('cool.col.room'))}</th>${COMP.map((c) => `<th scope="col">${esc(t('trace.in.' + c))}</th>`).join('')}</tr></thead><tbody>
    ${C.units.map((u) => `<tr><th scope="row"><bdi>${esc(u.name)}</bdi></th>${COMP.map((c) => `<td class="num">${host.num(u.parts[c], { digits: 0 })}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  // Phase 6b: «الجيران وغير المكيّف» is the largest part in many rooms; say why in one line, and let the three factors
  // behind it be changed here (they are estimates; the trace and docs/worked-examples/neighbours.md show the sum)
  const nTop = C.units.filter((u) => top(u) === 'neigh').length; const ov = R.ov || {};
  const kIn = (k) => { const row = REGISTRY[k]; const v = k in ov ? ov[k] : row.value; const st = k in ov ? 'user' : row.status;
    return `<label class="note cool-k">${esc(t('cool.k.' + k))} <input type="number" step="0.05" min="${row.min}" max="${row.max}" value="${v}" data-cool-asm="${k}" aria-label="${esc(t('cool.k.' + k))}"> <span class="chip st-${st}"><span class="tr-st st-${st}" aria-hidden="true">${esc(t('trace.mark.' + st))}</span> ${esc(t('trace.status.' + st))}</span></label>`; };
  const neigh = `<section class="res-card cool-neigh" aria-labelledby="cool-neigh-h"><h3 id="cool-neigh-h">${esc(t('trace.in.neigh'))}</h3>
    ${nTop ? `<p class="note">${esc(t('cool.neighTop', { n: nTop, of: C.units.length }))}</p>` : ''}<p class="note">${esc(t('cool.neighWhy'))}</p>
    <div class="elb-cond-grid">${['cooling.unconditionedFactor', 'cooling.stairsFactor', 'cooling.partyFactor'].map(kIn).join('')}</div></section>`;
  return `<p class="note">${esc(t('cool.method'))} ${esc(t('cool.noHeating'))}</p>${block}${warn}${head}${table}${parts}${neigh}`;
}

export function bind(el, ctx) {
  const { store, t } = ctx;
  el.querySelectorAll('[data-cool-asm]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.coolAsm; const raw = i.value.trim(); const v = raw === '' ? undefined : Number(raw);
    const back = () => { i.value = (store.get().assumptions || {})[k] ?? REGISTRY[k].value; };
    if (v !== undefined && !Number.isFinite(v)) { ctx.toast(t('asm.bad', { key: t('cool.k.' + k), why: t('elb.notNumber') }), 'bad'); back(); return; }
    if ((store.get().assumptions || {})[k] === v) return;
    const r = store.dispatch((p) => setAssumption(p, k, v), 'value ' + k);
    if (!r.ok) { ctx.toast(t('asm.bad', { key: t('cool.k.' + k), why: (r.errors || [r.error]).join('; ') }), 'bad'); back(); }
  }));
}
