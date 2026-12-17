// Solar PV tab: your settings (AC on solar, battery, panel, battery days, appliance list; kept in project.pv), the
// status line (PVGIS sun data referenced, losses estimates), the system (panels with range, kWp, batteries, inverter,
// roof area, generator amperes, yearly yield with range), the daily energy, the months, and every loss with its source.
// The PVGIS attribution is shown whenever PVGIS data is used. Every number opens its trace.
import { fmtNum } from '../trace/trace.js';
import { setProject } from '../../core/model/ops.js';
import { statusOf } from '../../core/assumptions/trace.js';
import { AC_MODES, BATTERIES } from '../../core/results/pv.js';
import { sourceShown } from '../../i18n/sources.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** The appliance list as stored rows [name, W, n, h, night %] (default rows get their name in the current language). */
export const loadRows = (cfg, t) => cfg.loads.map((l) => [l.id ? t('pv.load.' + l.id) : l.name, l.W, l.n, l.h, l.night]);

export function render(R, ctx, host) {
  const { t } = ctx; const V = R.pv(); const c = V.cfg; const def = new Set(c.defaulted);
  const assumed = (k) => (def.has(k) ? ` <em class="res-assumed">${esc(t('res.assumed'))}</em>` : '');
  const form = `<details class="res-settings en-pvset" open><summary>${esc(t('pv.settings'))}</summary><div class="res-set-grid">
    <label class="res-set"><span>${esc(t('pv.set.acMode'))}${assumed('acMode')}</span><select data-pv="acMode">${AC_MODES.map((m) => `<option value="${m}" ${m === c.acMode ? 'selected' : ''}>${esc(t('pv.mode.' + m))}</option>`).join('')}</select></label>
    <label class="res-set"><span>${esc(t('pv.set.batt'))}${assumed('batt')}</span><select data-pv="batt">${BATTERIES.map((b) => `<option value="${b}" ${b === c.batt ? 'selected' : ''}>${esc(t('pv.batt.' + b))}</option>`).join('')}</select></label>
    <label class="res-set"><span>${esc(t('pv.set.Wp'))}${assumed('Wp')}</span><input type="number" data-pv="Wp" min="50" max="1000" step="5" value="${c.Wp}"></label>
    <label class="res-set"><span>${esc(t('pv.set.days'))}${assumed('days')}</span><input type="number" data-pv="days" min="0.5" max="5" step="0.5" value="${c.days}"></label></div>
    <h4>${esc(t('pv.loads'))}${assumed('loads')}</h4><p class="note">${esc(t('pv.loadsNote'))}</p>
    <div class="res-scroll"><table class="res-tab en-loads"><thead><tr>${['name', 'W', 'n', 'h', 'night', 'kwh', ''].map((k) => `<th scope="col">${k ? esc(t('pv.lcol.' + k)) : ''}</th>`).join('')}</tr></thead><tbody>
    ${loadRows(c, t).map((l, i) => `<tr><td><input type="text" data-load="${i}" data-k="0" value="${esc(l[0])}" aria-label="${esc(t('pv.lcol.name'))}"></td>
      ${[[1, 0, 100000, 10], [2, 0, 1000, 1], [3, 0, 24, 0.5], [4, 0, 100, 10]].map(([k, mn, mx, st]) => `<td><input type="number" data-load="${i}" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${l[k]}" aria-label="${esc(t('pv.lcol.' + ['', 'W', 'n', 'h', 'night'][k]))}"></td>`).join('')}
      <td class="num">${fmtNum(l[1] * l[2] * l[3] / 1000, 2)}</td><td><button type="button" data-load-del="${i}" aria-label="${esc(t('pv.delLoad', { name: l[0] }))}">×</button></td></tr>`).join('')}</tbody></table></div>
    <p><button type="button" data-load-add>${esc(t('pv.addLoad'))}</button> ${def.has('loads') ? '' : `<button type="button" data-load-reset>${esc(t('pv.resetLoads'))}</button>`}</p></details>`;

  const sPsh = statusOf(V.psh[6]); const sLoss = V.losses.map((l) => statusOf(l.t)).includes('verify') ? 'verify' : V.losses.some((l) => statusOf(l.t) === 'estimate') ? 'estimate' : 'referenced'; const sRes = statusOf(V.panels);
  const st = (s) => `<span class="chip st-${s}"><span class="tr-st st-${s}">${esc(t('trace.mark.' + s))}</span> ${esc(t('trace.status.' + s))}</span>`;
  const status = `<p class="en-status">${esc(t('pv.status.sun'))}: ${st(sPsh)} · ${esc(t('pv.status.losses'))}: ${st(sLoss)} · ${esc(t('pv.status.result'))}: ${st(sRes)}</p>
    <p class="note">${esc(t(V.source === 'pvgis' ? 'pv.source.pvgis' : 'pv.source.clearSky', { city: t('site.city.' + R.settings.cityId), tilt: V.tilt }))}</p>`;
  const warn = V.warnings.filter((w) => w.key === 'results.defaultCity' || w.key.startsWith('pv.warn.')).map((w) => `<p class="res-warn">${esc(t(w.key, w.params))}</p>`).join('');
  const rangeTxt = (tr) => (tr.range ? `<span class="note ltr">${fmtNum(tr.range.low, 0)} – ${fmtNum(tr.range.high, 0)}</span>` : '');
  const card = (h, body, note = '') => `<div class="res-card"><div class="res-card-h">${esc(h)}</div><div class="res-big">${body}</div>${note ? `<p class="note">${note}</p>` : ''}</div>`;
  const cards = `<div class="res-cards">
    ${card(t('pv.panels'), host.num(V.panels, { digits: 0, label: t('pv.panels') }), `${esc(t('pv.range'))} ${rangeTxt(V.panels)} · ${host.num(V.kwpReal, { digits: 2, label: t('pv.kwpReal') })}`)}
    ${card(t('pv.batts'), host.num(V.batts, { digits: 0, label: t('pv.batts') }), esc(t('pv.batt.' + c.batt)))}
    ${card(t('pv.inv'), (V.sizing.base.invN > 1 ? `${V.sizing.base.invN} × ${V.sizing.base.invKW} kW = ` : '') + host.num(V.inv, { digits: 0, label: t('pv.inv') }), `${esc(t('pv.peak'))} ${host.num(V.peak, { digits: 0 })} · ${esc(t('pv.surgeW'))} ${host.num(V.surge, { digits: 0 })}`)}
    ${card(t('pv.area'), host.num(V.area, { digits: 0, label: t('pv.area') }), `${esc(t('pv.roof'))} ${host.num(V.roof, { digits: 0 })}${V.area.value > V.roof.value ? ` <b class="bad">${esc(t('pv.roofShort'))}</b>` : ''}`)}
    ${card(t('pv.year'), host.num(V.year, { digits: 0, label: t('pv.year') }), `${esc(t('pv.range'))} ${rangeTxt(V.year)}`)}
    ${card(t('pv.amps'), host.num(V.amps, { digits: 0, label: t('pv.amps') }), esc(t('pv.ampsNote')))}</div>`;
  const surgeNote = V.surge.value > V.peak.value ? `<p class="res-warn">${esc(t('pv.surgeNote'))}</p>` : '';
  const E = V.E; const energy = `<h3>${esc(t('pv.energy'))}</h3><div class="res-scroll"><table class="res-tab"><thead><tr><th scope="col"></th>${['appl', 'ac', 'total'].map((k) => `<th scope="col">${esc(t('pv.ecol.' + k))}</th>`).join('')}</tr></thead><tbody>
    <tr><th scope="row">${esc(t('pv.erow.sDay'))}</th><td class="num">${host.num(V.other.day, { digits: 2 })}</td><td class="num">${host.num(V.acT.day, { digits: 2 })}</td><td class="num"><b>${host.num(E.sDay, { digits: 2 })}</b></td></tr>
    <tr><th scope="row">${esc(t('pv.erow.sNight'))}</th><td class="num">${host.num(V.other.night, { digits: 2 })}</td><td class="num">${host.num(V.acT.night, { digits: 2 })}</td><td class="num"><b>${host.num(E.sNight, { digits: 2 })}</b></td></tr>
    <tr><th scope="row">${esc(t('pv.erow.wDay'))}</th><td class="num">${host.num(V.other.day, { digits: 2 })}</td><td class="num">0</td><td class="num"><b>${host.num(E.wDay, { digits: 2 })}</b></td></tr>
    <tr><th scope="row">${esc(t('pv.erow.wNight'))}</th><td class="num">${host.num(V.other.night, { digits: 2 })}</td><td class="num">0</td><td class="num"><b>${host.num(E.wNight, { digits: 2 })}</b></td></tr></tbody></table></div>
    <p class="note">${t('pv.kwpLine', { kwp: host.num(V.kwp, { digits: 2, label: t('pv.kwp') }) })}</p>`;
  const months = `<h3>${esc(t('pv.months'))}</h3><div class="res-scroll"><table class="res-tab en-months"><thead><tr><th scope="col">${esc(t('pv.mcol.m'))}</th>${MONTHS.map((m) => `<th scope="col">${esc(t('pv.mon.' + m))}</th>`).join('')}</tr></thead><tbody>
    <tr><th scope="row">${esc(t('pv.mcol.psh'))}</th>${V.psh.map((x) => `<td class="num">${host.num(x, { digits: 2, unit: '' })}</td>`).join('')}</tr>
    <tr><th scope="row">${esc(t('pv.mcol.pr'))}</th>${V.pr.map((x) => `<td class="num">${host.num(x, { digits: 3 })}</td>`).join('')}</tr>
    <tr><th scope="row">${esc(t('pv.mcol.kwh'))}</th>${V.months.map((x) => `<td class="num">${host.num(x, { digits: 0, unit: '' })}</td>`).join('')}</tr></tbody></table></div>
    ${V.attribution ? `<p class="en-attrib ltr">${esc(V.attribution)}. <span class="note">${esc(V.ref)}</span></p>` : `<p class="res-warn">${esc(t('pv.noPvgis'))}</p>`}`;
  const losses = `<h3>${esc(t('pv.lossesTitle'))}</h3><p class="note">${esc(t('pv.lossesNote'))}</p><div class="res-scroll"><table class="res-tab"><thead><tr>${['what', 'value', 'status', 'source'].map((k) => `<th scope="col">${esc(t('pv.loss.col.' + k))}</th>`).join('')}</tr></thead><tbody>
    ${V.losses.map((l) => { const a = l.t.assumptions[0]; const s = a.verify ? 'verify' : a.status; return `<tr><th scope="row">${esc(t('pv.loss.' + l.key))}</th><td class="num">${host.num(l.t, { digits: Math.abs(l.t.value) < 0.01 ? 4 : 2 })}</td><td>${st(s)}</td><td class="tr-source" dir="auto">${esc(sourceShown(a.source || "", ctx.lang, t))}</td></tr>`; }).join('')}</tbody></table></div>`;
  return `<p class="note">${esc(t('pv.method'))}</p>${warn}${status}${form}${cards}${surgeNote}${energy}${months}${losses}<p class="note">${esc(t('pv.notIncluded'))}</p>`;
}

export function bind(el, ctx, R) {
  const { store, t } = ctx;
  const save = (patch, label) => { const r = store.dispatch((p) => setProject(p, { pv: { ...(p.pv || {}), ...patch } }), label); if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad'); };
  const rows = () => loadRows(R.pv().cfg, t);
  el.querySelectorAll('[data-pv]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.pv; const v = i.type === 'number' ? +i.value : i.value;
    if (i.type === 'number' && !(Number.isFinite(v) && v >= +i.min && v <= +i.max)) { ctx.toast(t('pv.bad', { min: i.min, max: i.max }), 'bad'); i.value = R.pv().cfg[k]; return; }
    save({ [k]: v }, 'pv ' + k);
  }));
  el.querySelectorAll('[data-load]').forEach((i) => i.addEventListener('change', () => {
    const L = rows(); const r = +i.dataset.load, k = +i.dataset.k;
    if (k === 0) L[r][0] = i.value; else { const v = +i.value; if (!(Number.isFinite(v) && v >= +i.min && v <= +i.max)) { ctx.toast(t('pv.bad', { min: i.min, max: i.max }), 'bad'); i.value = L[r][k]; return; } L[r][k] = v; }
    save({ loads: L }, 'pv loads');
  }));
  el.querySelectorAll('[data-load-del]').forEach((b) => b.addEventListener('click', () => { const L = rows(); L.splice(+b.dataset.loadDel, 1); save({ loads: L }, 'pv loads'); }));
  el.querySelector('[data-load-add]')?.addEventListener('click', () => { const L = rows(); L.push([t('pv.newLoad'), 100, 1, 1, 0]); save({ loads: L }, 'pv loads'); });
  el.querySelector('[data-load-reset]')?.addEventListener('click', () => { const r = store.dispatch((p) => { const pv = { ...(p.pv || {}) }; delete pv.loads; return setProject(p, { pv }); }, 'pv loads reset'); if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad'); });
}
