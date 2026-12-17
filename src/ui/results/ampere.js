// Amperes tab (Phase 13): how many amperes to ask the neighbourhood generator for, for what you choose to run on it;
// your grid hours; one July design day hour by hour (grid, generator, solar + battery, what stays off); the options
// side by side (more amperes, inverter ACs, solar), with money only from the prices you enter. Every number opens
// its trace. Settings are kept in project.ampere.
import { fmtNum } from '../trace/trace.js';
import { setProject } from '../../core/model/ops.js';
import { TIERS } from '../../core/results/ampere.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PARTS = ['solar', 'batteryOut', 'grid', 'gen', 'notServed'];
const COLOUR = { solar: 'var(--accent)', batteryOut: 'var(--rule)', grid: 'var(--ref)', gen: 'var(--estimate)', notServed: 'var(--verify)' };
const PRICES = [['grid', 0.001], ['ampMonth', 1], ['inverterExtra', 1], ['solarCost', 1]];

/** The label of a part of the day; outside the generator countries 'off' says nothing about amperes. */
const partKey = (A, k) => (!A.generator && k === 'notServed' ? 'amp.gs.part.notServed' : 'amp.part.' + k);

/** A room's AC with its size: «غرفة نوم 1، 18٬000 BTU» or, with two units, «… 2 × 30٬000 BTU». */
export const acWords = (u, t) => t('amp.acSize', { room: u.name, n: u.n, size: fmtNum(u.size, 0) });

/** The plain sentence on the starting current (null when every AC on the line is an inverter unit). */
export function startWords(A, tier, t) {
  const T = A.tiers[tier]; if (!T.base.largestFixedA) return null;
  return t('amp.answer.start', { low: fmtNum(T.start.range.low, 0), high: fmtNum(T.start.range.high, 0) });
}

/** What runs on the line, as words: the appliances and the ACs of the rooms. */
export function lineWords(A, tier, t) {
  const T = A.tiers[tier]; const appl = A.appliances.map((l) => (l.id ? t('pv.load.' + l.id) : l.name));
  return t('amp.line.' + tier, { appl, n: T.units.reduce((a, u) => a + u.n, 0), rooms: T.units.map((u) => acWords(u, t)) });
}

function chart(A, t) {
  const W = 720, H = 220, pad = 34, bw = (W - pad - 8) / 24; const hrs = A.day.hours;
  const top = Math.max(1, ...hrs.map((x) => x.load)) / 1000; const step = top > 8 ? 2 : top > 4 ? 1 : 0.5; const ymax = Math.ceil(top / step) * step;
  const y = (kw) => H - 22 - (kw / ymax) * (H - 34);
  let bars = '';
  hrs.forEach((x, h) => {
    let base = 0; const x0 = pad + h * bw + 1;
    for (const k of PARTS) { const v = x[k] / 1000; if (v <= 1e-6) continue; bars += `<rect x="${x0.toFixed(1)}" y="${y(base + v).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${(y(base) - y(base + v)).toFixed(1)}" fill="${COLOUR[k]}"${k === 'notServed' ? ' fill-opacity="0.35"' : ''}><title>${h}:00 ${esc(t(partKey(A, k)))} ${fmtNum(v, 2)} kW</title></rect>`; base += v; }
    if (A.grid[h]) bars += `<rect x="${x0.toFixed(1)}" y="${H - 14}" width="${(bw - 2).toFixed(1)}" height="4" fill="var(--ref)"/>`;
  });
  let axis = '';
  for (let v = 0; v <= ymax + 1e-9; v += step) axis += `<line x1="${pad}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pad - 4}" y="${y(v) + 4}" text-anchor="end" class="am-ax">${fmtNum(v, step < 1 ? 1 : 0)}</text>`;
  for (let h = 0; h < 24; h += 3) axis += `<text x="${pad + h * bw + bw / 2}" y="${H - 1}" text-anchor="middle" class="am-ax">${h}</text>`;
  const legend = PARTS.filter((k) => A.generator || k !== 'gen').map((k) => `<span class="am-key"><i style="background:${COLOUR[k]}${k === 'notServed' ? ';opacity:.35' : ''}"></i>${esc(t(partKey(A, k)))}</span>`).join('');
  return `<figure class="am-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('amp.chart.aria'))}" class="ltr">${axis}${bars}</svg>
    <figcaption>${legend}<span class="am-key"><i class="am-gridmark"></i>${esc(t('amp.chart.gridOn'))}</span> · ${esc(t('amp.chart.unit'))}</figcaption></figure>`;
}

export function render(R, ctx, host) {
  const { t } = ctx; const A = R.ampere(); const c = A.cfg; const def = new Set(c.defaulted);
  const assumed = (k) => (def.has(k) ? ` <em class="res-assumed">${esc(t('res.assumed'))}</em>` : '');
  const T = A.line; const rng = (tr, d = 1) => (tr.range ? `<span class="note ltr">${fmtNum(tr.range.low, d)} – ${fmtNum(tr.range.high, d)}</span>` : '');
  const warn = A.warnings.map((w) => `<p class="res-warn">${esc(t(w.key, w.params))}</p>`).join('');

  const G = A.generator; const sw = startWords(A, c.tier, t);
  // 1. the answer (only where a neighbourhood generator is the usual backup; elsewhere grid + solar)
  const answer = !G ? `<div class="res-card am-answer am-gridsolar"><div class="res-card-h">${esc(t('amp.gs.h'))}</div><p>${esc(t('amp.gs.line'))}</p></div>` : `<div class="res-card am-answer"><div class="res-card-h">${esc(t('amp.answer.h'))}</div>
    <div class="res-big">${host.num(T.sub, { digits: 0, label: t('amp.answer.h') })}</div>
    <p>${esc(t('amp.answer.line', { a: T.sub.value, low: fmtNum(T.run.range.low, 0), high: fmtNum(T.run.range.high, 0) }))} ${esc(lineWords(A, c.tier, t))}</p>
    ${sw ? `<p class="am-start">${esc(sw)}</p>` : ''}</div>`;

  // 2. the tiers
  const tiers = !G ? '' : `<h3>${esc(t('amp.tiers.h'))}${assumed('tier')}</h3><div class="res-scroll"><table class="res-tab am-tiers"><thead><tr><th scope="col"></th>${['what', 'run', 'start', 'ask'].map((k) => `<th scope="col">${esc(t('amp.tcol.' + k))}</th>`).join('')}</tr></thead><tbody>
    ${TIERS.map((k) => { const x = A.tiers[k]; return `<tr class="${k === c.tier ? 'en-current' : ''}"><th scope="row"><label><input type="radio" name="am-tier" data-am-tier="${k}" ${k === c.tier ? 'checked' : ''}> ${esc(t('amp.tier.' + k))}</label></th>
      <td>${esc(lineWords(A, k, t))}</td><td class="num">${host.num(x.run, { digits: 1 })} ${rng(x.run)}</td><td class="num">${host.num(x.start, { digits: 1 })} ${rng(x.start)}</td><td class="num"><b>${host.num(x.sub, { digits: 0 })}</b></td></tr>`; }).join('')}
    </tbody></table></div>`;
  const acs = `<details><summary>${esc(t('amp.acs.h'))}</summary><div class="res-scroll"><table class="res-tab"><thead><tr>${['room', 'btu', 'w', 'a', 'kwh'].map((k) => `<th scope="col">${esc(t('amp.acol.' + k))}</th>`).join('')}</tr></thead><tbody>
    ${A.units.map((u) => `<tr><th scope="row"><bdi>${esc(u.floor)} – ${esc(u.name)}</bdi></th><td class="num">${u.n > 1 ? `${u.n} × ` : ''}${fmtNum(u.size, 0)}</td><td class="num">${fmtNum(u.P, 0)}</td><td class="num">${fmtNum(u.P / (A.voltage * A.pf), 2)}</td><td class="num">${fmtNum(u.hourly.reduce((a, b) => a + b, 0) / 1000, 2)}</td></tr>`).join('')}
    </tbody></table></div><p class="note">${esc(t('amp.acs.note', { V: A.voltage, pf: A.pf }))}</p></details>`;

  // 3. your hours, amperes and solar
  const hourBtns = (key, arr) => `<div class="am-hours" role="group" aria-label="${esc(t('amp.set.' + key))}">${arr.map((on, h) => `<button type="button" class="am-h${on ? ' on' : ''}" data-am-hour="${key}" data-h="${h}" aria-pressed="${on ? 'true' : 'false'}">${h}</button>`).join('')}</div>`;
  const genOwn = c.gen != null;
  const form = `<details class="res-settings am-set" open><summary>${esc(t(G ? 'amp.set.h' : 'amp.gs.setH'))}</summary>
    <p><b>${esc(t('amp.set.grid'))}</b>${assumed('grid')}</p><p class="note">${esc(t(G ? 'amp.set.gridNote' : 'amp.gs.gridNote'))}</p>${hourBtns('grid', c.grid)}
    ${G ? `<p><label><input type="checkbox" data-am-genown ${genOwn ? 'checked' : ''}> ${esc(t('amp.set.genOwn'))}</label></p>${genOwn ? hourBtns('gen', c.gen) : `<p class="note">${esc(t('amp.set.genAuto'))}</p>`}` : ''}
    <div class="res-set-grid">${G ? `<label class="res-set"><span>${esc(t('amp.set.genA'))}${assumed('genA')}</span><input type="number" data-am="genA" min="1" max="200" step="1" value="${A.genA}"></label>` : ''}
    <label class="res-set"><span>${esc(t('amp.set.solar'))}</span><select data-am="solar"><option value="no" ${c.solar ? '' : 'selected'}>${esc(t('amp.set.solarNo'))}</option><option value="yes" ${c.solar ? 'selected' : ''}>${esc(t('amp.set.solarYes'))}</option></select></label></div></details>`;

  // 4. the day
  const E = A.E; const dayTab = `<h3>${esc(t('amp.day.h'))}</h3><p class="note">${esc(t(G ? 'amp.day.note' : 'amp.gs.dayNote'))}</p>${chart(A, t)}
    <div class="res-scroll"><table class="res-tab am-dayt"><tbody>${['load', 'grid', ...(G ? ['gen'] : []), 'solar', 'batteryOut', 'notServed'].map((k) => `<tr><th scope="row">${esc(t(partKey(A, k)))}</th><td class="num">${host.num(E[k], { digits: 2, label: t(partKey(A, k)) })}</td></tr>`).join('')}</tbody></table></div>
    ${A.unserved.length ? `<p class="note">${esc(t('amp.day.off', { hours: A.unserved.join('، ') }))}</p>` : ''}`;

  // 5. options and money
  const cur = A.money.currency; const m = (v, d = 0) => (v == null ? '–' : `${fmtNum(v, d)}${cur ? ' ' + esc(cur) : ''}`);
  const opts = `<h3>${esc(t('amp.opt.h'))}</h3><p class="note">${esc(t('amp.opt.note'))}</p><div class="res-scroll"><table class="res-tab am-opts"><thead><tr><th scope="col"></th>${(G ? ['amps', 'start', 'grid', 'gen', 'off', 'month', 'saving', 'payback'] : ['grid', 'solarKWh', 'off', 'month', 'saving', 'payback']).map((k) => `<th scope="col">${esc(t('amp.ocol.' + k))}</th>`).join('')}</tr></thead><tbody>
    ${A.options.map((o) => `<tr><th scope="row">${esc(t((G ? 'amp.opt.' : 'amp.gs.opt.') + o.id))}</th>${G ? `<td class="num">${fmtNum(o.amps, 0)}</td><td class="num">${o.startA == null ? '–' : fmtNum(o.startA, 0)}</td>` : ''}<td class="num">${fmtNum(o.gridKWh, 1)}</td><td class="num">${fmtNum(G ? o.genKWh : o.solarKWh, 1)}</td><td class="num">${fmtNum(o.offKWh, 1)}</td>
      <td class="num">${m(o.month.total)}</td><td class="num">${o.id === 'today' ? '' : m(o.saving)}</td><td class="num">${o.payback == null ? '–' : fmtNum(o.payback, 0)}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">${esc(t(G ? 'amp.opt.what' : 'amp.gs.optWhat'))}</p>
    <details class="res-settings am-prices" ${A.money.entered ? 'open' : ''}><summary>${esc(t('amp.price.h'))}</summary><p class="note">${esc(t(G ? 'amp.price.note' : 'amp.gs.priceNote'))}</p><div class="res-set-grid">
    ${PRICES.filter(([k]) => G || k !== 'ampMonth').map(([k, st]) => `<label class="res-set"><span>${esc(t('amp.price.' + k))}</span><input type="number" data-am-price="${k}" min="0" step="${st}" value="${c.prices[k] ?? ''}" placeholder="${esc(t('amp.price.empty'))}"></label>`).join('')}
    <label class="res-set"><span>${esc(t('amp.price.currency'))}</span><input type="text" data-am-price="currency" maxlength="12" value="${esc(c.prices.currency)}"></label></div></details>`;

  return `<p class="note">${esc(t(G ? 'amp.method' : 'amp.gs.method'))}</p>${warn}${answer}${tiers}${acs}${form}${dayTab}${opts}<p class="note">${esc(t('amp.notIncluded'))}</p>`;
}

export function bind(el, ctx, R) {
  const { store, t } = ctx;
  const save = (patch, label) => { const r = store.dispatch((p) => setProject(p, { ampere: { ...(p.ampere || {}), ...patch } }), label); if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad'); };
  const cfg = () => R.ampere().cfg;
  el.querySelectorAll('[data-am-tier]').forEach((i) => i.addEventListener('change', () => save({ tier: i.dataset.amTier }, 'ampere tier')));
  el.querySelectorAll('[data-am-hour]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.amHour; const arr = [...(cfg()[k] || cfg().grid.map((x) => 1 - x))]; const h = +b.dataset.h; arr[h] = arr[h] ? 0 : 1; save({ [k]: arr }, 'ampere ' + k);
  }));
  el.querySelector('[data-am-genown]')?.addEventListener('change', (e) => {
    if (e.target.checked) save({ gen: cfg().grid.map((x) => 1 - x) }, 'ampere gen');
    else { const r = store.dispatch((p) => { const a = { ...(p.ampere || {}) }; delete a.gen; return setProject(p, { ampere: a }); }, 'ampere gen'); if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad'); }
  });
  el.querySelector('[data-am="genA"]')?.addEventListener('change', (e) => {
    const v = +e.target.value; if (!(Number.isInteger(v) && v >= 1 && v <= 200)) { ctx.toast(t('pv.bad', { min: 1, max: 200 }), 'bad'); e.target.value = R.ampere().genA; return; }
    save({ genA: v }, 'ampere genA');
  });
  el.querySelector('[data-am="solar"]')?.addEventListener('change', (e) => save({ solar: e.target.value === 'yes' }, 'ampere solar'));
  el.querySelectorAll('[data-am-price]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.amPrice; const prices = { ...(store.get().ampere?.prices || {}) };
    if (k === 'currency') prices.currency = i.value.slice(0, 12);
    else if (i.value === '') delete prices[k];
    else { const v = +i.value; if (!(Number.isFinite(v) && v >= 0)) { ctx.toast(t('pv.bad', { min: 0, max: '∞' }), 'bad'); return; } prices[k] = v; }
    save({ prices }, 'ampere price');
  }));
}
