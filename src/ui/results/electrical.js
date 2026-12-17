// Electrical tab: cable conditions (ambient → Ca, grouping → Cg, both editable here), the standing demand rules, the
// warnings, then floor by floor: the board, rooms (lighting, sockets, AC from the cooling result, heater), circuits
// (design current, breaker, cable, lengths, voltage drop) and the maximum demand with the main breaker and cable.
// Every number opens its trace. Core warnings written in Arabic by the calculation are shown as they are.
import { setAssumption, setProject } from '../../core/model/ops.js';
import { REGISTRY } from '../../core/assumptions/registry.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function msg(m, t) {
  if (m.key) return esc(t(m.key, m.params));
  return `<span lang="ar" dir="rtl">${esc(m.raw)}</span>`; // a sentence the core writes in Arabic: shown as it is
}

export function render(R, ctx, host) {
  const { t } = ctx; const X = R.electrical(); if (!X) return null;
  const n = (tr, o = {}) => (tr ? host.num(tr, o) : '<span class="note">–</span>');
  const c = X.cable;
  const num = (k, v) => { const row = REGISTRY[k]; return `<input type="number" step="any" data-elec-asm="${k}" value="${v}" min="${row.min}" max="${row.max}" aria-label="${esc(t('elb.set.' + k))}">`; };
  const cond = `<section class="res-card elb-cond" aria-labelledby="elb-cond-h"><h3 id="elb-cond-h">${esc(t('elb.cond'))}</h3>
    <div class="elb-cond-grid">
      <div><div class="res-card-h">${esc(t('elb.ambient'))}</div><div class="res-big">${n(c.ambientT, { digits: 0, unit: '°C', label: t('elb.ambient') })}</div>
        <label class="note">${esc(t('elb.set.elec.ambient'))} ${num('elec.ambient', c.ambient)}</label></div>
      <div><div class="res-card-h">${esc(t('elb.Ca'))}</div><div class="res-big">${n(c.CaT, { digits: 2, label: t('elb.Ca') })}</div><p class="note">${esc(t('elb.CaNote'))}</p></div>
      <div><div class="res-card-h">${esc(t('elb.Cg'))}</div><div class="res-big">${n(c.CgT, { digits: 2, label: t('elb.Cg') })}</div>
        <label class="note">${esc(t('elb.set.elec.grouping.n'))} ${num('elec.grouping.n', c.nGrouped)}</label></div>
      <div><div class="res-card-h">${esc(t('elb.CaCg'))}</div><div class="res-big">${n(c.CaCgT, { digits: 3, label: t('elb.CaCg') })}</div></div>
    </div>
    ${c.low ? `<p class="res-warn">${esc(t('elb.w.ambientLow', { t: c.ambient }))}</p>` : ''}
    <p class="res-warn elb-cg">${esc(t('elb.cgFlag', { n: c.nGrouped }))}</p></section>`;
  const s = R.settings; const ov = R.ov || {}; const cur = (k) => (k in ov ? ov[k] : REGISTRY[k].value);
  const chip = (k) => { const st = k in ov ? 'user' : REGISTRY[k].status; return `<span class="chip st-${st}"><span class="tr-st st-${st}" aria-hidden="true">${esc(t('trace.mark.' + st))}</span> ${esc(t('trace.status.' + st))}</span>`; };
  const acCard = `<section class="res-card elb-ac" aria-labelledby="elb-ac-h"><h3 id="elb-ac-h">${esc(t('elb.acCard'))}</h3>
    <p class="note">${esc(t('elb.acCardNote'))}</p>
    <div class="elb-cond-grid">
      <label class="note">${esc(t('elb.set.acUnit'))} <select data-elec-calc="acUnit">${['std', 't3', 'inv'].map((v) => `<option value="${v}" ${v === s.acUnit ? 'selected' : ''}>${esc(t('opt.acUnit.' + v))}</option>`).join('')}</select></label>
      <label class="note">${esc(t('elb.set.ac.eer'))} ${num('ac.eer', cur('ac.eer'))} ${chip('ac.eer')}</label>
      <label class="note">${esc(t('elb.set.ac.powerFactor'))} ${num('ac.powerFactor', cur('ac.powerFactor'))} ${chip('ac.powerFactor')}</label>
    </div>${s.acUnit === 'inv' ? `<p class="note">${esc(t('elb.acInvNote'))}</p>` : ''}</section>`;
  const rules = `<ul class="note elb-rules"><li>${esc(t(X.rules.heaterRule === 'instantaneous' ? 'elb.rule.heaterInst' : 'elb.rule.heaterTank'))}</li><li>${esc(t('elb.rule.ac', { pct: Math.round(X.rules.acFactor * 100) }))}</li>
    <li>${esc(t('elb.acSource', { cooling: X.ac.fromCooling, table: X.ac.fromTable }))}${X.ac.coolingError ? ' ' + esc(t('elb.coolingError', { msg: X.ac.coolingError })) : ''}</li></ul>`;
  const warn = X.messages.length ? `<section class="res-warn elb-msgs" role="note"><h3>${esc(t('elb.warnings', { n: X.messages.length }))}</h3><ul>${X.messages.map((m) => `<li>${msg(m, t)}</li>`).join('')}</ul></section>` : '';

  const floors = X.floors.map((F) => {
    const head = `<h3><bdi>${esc(F.name)}</bdi>${F.board ? ' · ' + esc(t(F.board.main ? 'elb.boardMain' : 'elb.boardSub', { room: F.board.room || '' })) : ''}</h3>`;
    if (!F.board) return head + `<p class="note">${esc(t('elb.noBoard'))}</p>`;
    const roomRows = F.rooms.map((x) => {
      const r = x.room;
      const wallL = r.lightRule && r.lightRule.by === 'outdoor';
      const light = wallL ? (r.nFit ? t('elb.wallLights', { n: r.nFit }) : '–') : [x.downT && r.nFit ? t('elb.downlights', { n: n(x.downT, { digits: 0, unit: '' }) }) : '', x.stripT ? t('elb.stripM', { m: n(x.stripT, { digits: 1, unit: '' }) }) : '', x.taskT ? t('elb.taskM', { m: n(x.taskT, { digits: 1, unit: '' }) }) : '']
        .filter(Boolean).join(' + ') || (x.downT ? n(x.downT, { digits: 0, unit: '' }) : '');
      const ac = x.acT ? `${n(x.acBtuT, { digits: 0, unit: 'BTU/h' })} · ${n(x.acT, { digits: 2, unit: 'A' })}` : '';
      return `<tr><th scope="row"><bdi>${esc(r.name)}</bdi></th><td class="num">${n(x.areaT, { digits: 1, unit: '' })}</td><td class="num">${n(x.luxT, { digits: 0, unit: '' })}</td><td class="num">${n(x.lumensT, { digits: 0, unit: '' })}</td>
        <td>${light}${r.short > 0 ? ` <span class="bad">${esc(t('elb.short'))}</span>` : ''}${r.lightRule && r.lightRule.by !== 'line' && r.nFit ? ` <span class="note">(${esc(r.lightRule.by === 'outdoor' ? t('pt.why.outdoor', { s: r.lightRule.spacing }) : r.lightRule.by === 'spacing' ? t('pt.why.spacing', { s: r.lightRule.maxSpacing, lm: r.lightRule.nLumen }) : t('pt.why.lumen', { lux: r.lux, s: r.lightRule.maxSpacing }))})</span>` : ''}</td><td class="num">${n(x.wattsT, { digits: 0, unit: '' })}</td><td class="ltr">${esc(r.cct || '')}</td>
        <td class="num">${n(x.socketsT, { digits: 0, unit: '' })}</td><td class="num">${ac}</td><td class="num">${x.heaterT ? n(x.heaterT, { digits: 0, unit: 'W' }) : ''}</td></tr>`;
    }).join('');
    const rooms = `<h4>${esc(t('elb.rooms'))}</h4><div class="res-scroll"><table class="res-tab elb-rooms"><thead><tr>${['room', 'area', 'lux', 'lm', 'light', 'w', 'cct', 'sockets', 'ac', 'heater'].map((k) => `<th scope="col">${esc(t('elb.rcol.' + k))}</th>`).join('')}</tr></thead><tbody>${roomRows}</tbody></table></div>`;
    const circRows = F.circuits.map((x) => {
      const cc = x.c; const over = cc.vdPct != null && cc.vdPct > cc.vdLimit;
      return `<tr><th scope="row" class="ltr">${esc(cc.id)}</th><td>${esc(t('elb.type.' + cc.type))}</td><td>${cc.rooms.map((r) => `<bdi>${esc(r)}</bdi>`).join(esc(t('elb.sep')))}</td><td class="num">${n(x.pointsT, { digits: 0, unit: '' })}</td>
        <td class="num">${n(x.IbT, { digits: 2, unit: 'A' })}</td><td class="num">${n(x.InT, { digits: 0, unit: 'A' })}</td><td class="num">${cc.mm2 != null ? n(x.cableT, { digits: 1, unit: 'mm²' }) : `<span class="bad">${esc(t('elb.noCable'))}</span> ${n(x.cableT)}`}</td>
        <td class="num">${n(x.LT, { digits: 1, unit: 'm' })}</td><td class="num">${n(x.LfT, { digits: 1, unit: 'm' })}</td>
        <td class="num ${over ? 'bad' : ''}">${x.vdT ? n(x.vdT, { digits: 2, unit: '%' }) : ''} <span class="note">≤ ${esc(cc.vdLimit)}%</span></td></tr>`;
    }).join('');
    const circuits = `<h4>${esc(t('elb.circuits'))} <span class="note">${esc(t('elb.prelim'))}</span></h4><div class="res-scroll"><table class="res-tab elb-circuits"><thead><tr>${['id', 'type', 'rooms', 'points', 'Ib', 'In', 'cable', 'L', 'Lf', 'vd'].map((k) => `<th scope="col">${esc(t('elb.ccol.' + k))}</th>`).join('')}</tr></thead><tbody>${circRows}</tbody></table></div>`;
    const D = F.demand;
    const demand = D ? `<p class="elb-demand">${t('elb.demand', {
      light: n(D.parts.light, { digits: 2, unit: 'A' }), sockets: n(D.parts.sockets, { digits: 1, unit: 'A' }), heaters: n(D.parts.heaters, { digits: 2, unit: 'A' }),
      cooker: n(D.parts.cooker, { digits: 1, unit: 'A' }), ac: n(D.parts.ac, { digits: 2, unit: 'A' }), total: n(D.total, { digits: 1, unit: 'A', label: t('elb.maxDemand') }),
      main: n(D.mainIn, { digits: 0, unit: 'A' }), cable: D.mainCable && D.mainCable.value != null ? n(D.mainCable, { digits: 0, unit: 'mm²' }) : `${esc(t('elb.mainCableNone'))} ${D.mainCable ? n(D.mainCable) : ''}`,
      board: esc(t(F.board.main ? 'elb.main' : 'elb.sub')),
    })}</p>` : '';
    return head + rooms + circuits + demand;
  }).join('');
  return `<p class="note">${esc(t('elb.method', { volt: X.volt, method: X.method }))}</p>${cond}${acCard}${rules}${warn}${floors}
    <div class="res-warn" role="note">${esc(t('elb.notIncluded'))}</div>`;
}

export function bind(el, ctx) {
  const { store, t } = ctx;
  el.querySelectorAll('[data-elec-calc]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.elecCalc; const r = store.dispatch((p) => setProject(p, { calc: { ...(p.calc || {}), [k]: i.value } }), 'calc ' + k);
    if (!r.ok) ctx.toast((r.errors || [r.error]).join('; '), 'bad');
  }));
  el.querySelectorAll('[data-elec-asm]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.elecAsm; const raw = i.value.trim(); const v = raw === '' ? undefined : Number(raw);
    if (v !== undefined && !Number.isFinite(v)) { ctx.toast(t('asm.bad', { key: k, why: t('elb.notNumber') }), 'bad'); i.value = (store.get().assumptions || {})[k] ?? REGISTRY[k].value; return; }
    if ((store.get().assumptions || {})[k] === v) return; // unchanged (a second 'change' when the redraw removes the focused field)
    const r = store.dispatch((p) => setAssumption(p, k, v), 'value ' + k);
    if (!r.ok) { ctx.toast(t('asm.bad', { key: k, why: (r.errors || [r.error]).join('; ') }), 'bad'); i.value = (store.get().assumptions || {})[k] ?? REGISTRY[k].value; }
  }));
}
