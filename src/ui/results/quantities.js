// Quantities & cost tab: the take-off item by item (each quantity, its range and its cost open their trace), your unit
// prices (none is built in: cost appears only for the items you priced, marked "your value"), the hollow-block note when
// a block wall is chosen, and the measured lengths and areas floor by floor.
import { masonryUnitName } from './masonry-name.js';
import { setProject } from '../../core/model/ops.js';
import { PRICEABLE } from '../../core/results/quantities.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const UNIT = { pcs: 'pcs', bag: 'bag', 'm³': 'm3', 'm²': 'm2', kg: 'kg', m: 'm' };
const DIGITS = { bricks_or_blocks: 0, cement_bags_50kg: 0, doors: 0, rebar: 0 };

export function render(R, ctx, host) {
  const { t } = ctx; const Q = R.quantities(); if (!Q) return null;
  const u = (unit) => t('qtb.unit.' + (UNIT[unit] || 'pcs'));
  const cur = Q.currency;
  const curLabel = cur ? esc(cur) : esc(t('qtb.noCurrency'));
  const block = Q.notes.blockSpread ? `<section class="res-block" role="note" aria-labelledby="qtb-block-h"><h3 id="qtb-block-h">${esc(t('cool.blockTitle'))}</h3>
    <p>${esc(t('results.blockSpread'))}</p><p>${esc(t('qtb.blockQty'))}</p></section>` : '';
  const warn = Q.notes.warnings.map((w) => `<p class="res-warn">${esc(t(w.key, w.params))}</p>`).join('');
  const C = Q.cost;
  const cards = `<div class="res-cards">
    <div class="res-card"><div class="res-card-h">${esc(t('qtb.floorArea'))}</div><div class="res-big">${host.num(Q.floorArea, { digits: 1, unit: u('m²'), label: t('qtb.floorArea') })}</div><p class="note">${esc(t('qtb.floorAreaNote'))}</p></div>
    <div class="res-card"><div class="res-card-h">${esc(t('qtb.costTotal'))}</div>${C ? `<div class="res-big">${host.num(C.totalTrace, { digits: 0, unit: cur, label: t('qtb.costTotal') })}</div>
      <p class="note">${t('qtb.costRange', { range: host.num(C.rangeTrace, { digits: 0, unit: cur }), n: C.priced, all: PRICEABLE.length })}</p>` : `<p class="note">${esc(t('qtb.noPrices'))}</p>`}</div>
    <div class="res-card"><div class="res-card-h">${esc(t('qtb.costPerM2'))}</div>${C && C.perM2Trace ? `<div class="res-big">${host.num(C.perM2Trace, { digits: 0, unit: cur ? cur + '/' + u('m²') : '', label: t('qtb.costPerM2') })}</div><p class="note">${esc(t('qtb.partial'))}</p>` : `<p class="note">${esc(t('qtb.noPrices'))}</p>`}</div>
  </div>`;
  const slab = `<p class="note">${t('qtb.slab', { cm: esc(Math.round(Q.slabT * 100)), roof: esc(t('opt.roof.' + Q.roof)), masonry: esc(t('opt.masonry.' + Q.masonry)) })}</p>`;
  const rows = Q.items.map((it) => {
    const name = it.key === 'bricks_or_blocks' ? masonryUnitName(Q.masonry, t) : t('formula.qty.' + it.key);
    const price = it.priceable ? `<input type="number" class="qtb-price" min="0" step="any" inputmode="decimal" data-price="${esc(it.key)}" value="${it.price ?? ''}" aria-label="${esc(t('qtb.priceFor', { item: name }))}">${it.price != null ? ` <span class="tr-st st-user" title="${esc(t('trace.status.user'))}">${esc(t('trace.mark.user'))}</span><span class="note">${esc(t('trace.status.user'))}</span>` : ''}`
      : `<span class="note">${esc(t('qtb.notPriced'))}</span>`;
    return `<tr><th scope="row"><bdi>${esc(name)}</bdi></th>
      <td class="num">${host.num(it.trace, { digits: DIGITS[it.key] ?? 2, unit: u(it.trace.unit), label: name })}</td>
      <td class="num">${it.rangeTrace ? host.num(it.rangeTrace, { digits: DIGITS[it.key] ?? 1, unit: u(it.trace.unit), label: name }) : '<span class="note">–</span>'}</td>
      <td>${price}</td><td class="num">${it.costTrace ? host.num(it.costTrace, { digits: 0, unit: cur, label: name }) : ''}</td></tr>`;
  }).join('');
  const table = `<div class="res-scroll"><table class="res-tab qtb-items"><thead><tr>${['item', 'qty', 'range', 'price', 'cost'].map((k) => `<th scope="col">${esc(t('qtb.col.' + k, { cur: cur || t('qtb.noCurrency') }))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const curBox = `<div class="qtb-bar"><label>${esc(t('qtb.currency'))} <input type="text" maxlength="12" class="qtb-cur" data-price-cur value="${esc(cur)}" placeholder="${esc(t('qtb.currencyPh'))}"></label>
    <span class="note">${esc(t('qtb.pricesNote'))}</span> <span class="note">(${curLabel})</span></div>`;
  const fcols = ['floorArea', 'slabArea', 'roofArea', 'extLen', 'intLen', 'netExt', 'netInt', 'fence'];
  const fu = { extLen: 'm', intLen: 'm' };
  const floors = `<h3>${esc(t('qtb.byFloor'))}</h3><div class="res-scroll"><table class="res-tab qtb-floors"><thead><tr><th scope="col">${esc(t('cool.col.floor'))}</th>${fcols.map((k) => `<th scope="col">${esc(t('qtb.fcol.' + k))}</th>`).join('')}</tr></thead><tbody>
    ${Q.floors.map((F) => `<tr><th scope="row"><bdi>${esc(F.name)}</bdi></th>${fcols.map((k) => `<td class="num">${host.num(F[k], { digits: 1, unit: u(fu[k] || 'm²') })}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const hollow = Q.notes.hollow ? `<p class="note">${esc(t('qtb.hollowNote'))}</p>` : '';
  return `<p class="note">${esc(t('qtb.method'))}</p>${block}${warn}${cards}${slab}${curBox}${table}${hollow}
    <div class="res-warn" role="note">${esc(t('qtb.notIncluded'))}</div>${floors}`;
}

export function bind(el, ctx) {
  const { store, t } = ctx;
  el.querySelectorAll('[data-price]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.price; const raw = i.value.trim(); const cur = { ...(store.get().prices || {}) };
    if (raw === '') delete cur[k];
    else { const v = Number(raw); if (!(Number.isFinite(v) && v > 0)) { ctx.toast(t('qtb.badPrice'), 'bad'); i.value = cur[k] ?? ''; return; } cur[k] = v; }
    if (cur[k] === (store.get().prices || {})[k]) return; // unchanged (a second 'change' when the redraw removes the focused field)
    const r = store.dispatch((p) => setProject(p, { prices: cur }), 'price ' + k);
    if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad');
  }));
  el.querySelector('[data-price-cur]')?.addEventListener('change', (e) => {
    const v = e.target.value.trim().slice(0, 12); const cur = { ...(store.get().prices || {}) };
    if (v) cur.currency = v; else delete cur.currency;
    if (cur.currency === (store.get().prices || {}).currency) return;
    const r = store.dispatch((p) => setProject(p, { prices: cur }), 'currency');
    if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad');
  });
}
