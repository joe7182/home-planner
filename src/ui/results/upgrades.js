// Glass & upgrades tab: today's house peak, then what each single change does to it (glass, film with its visible
// light, curtains, outside shutters, roof, outside wall): new peak, saving in W (with its range) and in %, and the total
// AC size. Then the glass and film guide (table values and what they mean for 1 m² of window). Every number is a trace.
import { fmtNum } from '../trace/trace.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const GROUPS = ['glass', 'film', 'curtain', 'shutters', 'roof', 'wall'];
const optName = (t, g, id) => (g === 'shutters' ? t('upg.shutters.' + id) : g === 'wall' || g === 'roof' ? t(`opt.${g}.${id}`) : g === 'glass' ? t('upg.newGlass', { name: t('opt.glass.' + id) }) : t(`opt.${g}.${id}`));

export function render(R, ctx, host) {
  const { t } = ctx; const U = R.upgrades(); const s = R.settings;
  const intro = `<p class="note">${esc(t('upg.method'))}</p>`;
  const guide = guideHtml(U.guide, ctx, host);
  if (U.none) return intro + `<p class="note">${esc(t('cool.none'))}</p>` + guide;
  const now = [['glass', t('opt.glass.' + s.glass)], ['film', t('opt.film.' + s.film)], ['curtain', t('opt.curtain.' + s.curtain)], ['shutters', t(s.shutters ? 'upg.yes' : 'upg.no')], ['roof', t('opt.roof.' + s.roof)], ['wall', t('opt.wall.' + s.wall)]];
  const head = `<div class="res-cards">
    <div class="res-card"><div class="res-card-h">${esc(t('upg.today'))}</div><div class="res-big">${host.num(U.today.peak, { digits: 0, label: t('upg.today') })}</div><p class="note">${esc(t('cool.totalNote'))}</p></div>
    <div class="res-card"><div class="res-card-h">${esc(t('upg.todayAc'))}</div><div class="res-big">${host.num(U.today.btu, { digits: 0, label: t('upg.todayAc') })}</div></div>
    <div class="res-card"><div class="res-card-h">${esc(t('upg.now'))}</div><ul class="en-now">${now.map(([k, v]) => `<li>${esc(t('res.set.' + k))}: <b>${esc(v)}</b></li>`).join('')}</ul></div></div>`;
  const tables = GROUPS.map((g) => {
    const rows = U.rows.filter((r) => r.group === g).sort((a, b) => b.saving.value - a.saving.value); if (!rows.length) return '';
    const film = g === 'film';
    return `<h3>${esc(t('upg.group.' + g))}</h3><div class="res-scroll"><table class="res-tab en-upg"><thead><tr>${['option', ...(film ? ['vlt'] : []), 'peak', 'saving', 'range', 'pct', 'ac'].map((c) => `<th scope="col">${esc(t('upg.col.' + c))}</th>`).join('')}</tr></thead><tbody>
      ${rows.map((r) => `<tr class="${r.saving.value < 0 ? 'en-worse' : ''}"><th scope="row">${esc(optName(t, g, r.id))}</th>
        ${film ? `<td class="num">${r.vlt ? host.num(r.vlt, { digits: 0, label: t('upg.col.vlt') }) : '–'}</td>` : ''}
        <td class="num">${host.num(r.peak, { digits: 0, label: t('upg.col.peak') })}</td>
        <td class="num"><b>${host.num(r.saving, { digits: 0, label: t('upg.col.saving') })}</b></td>
        <td class="num ltr">${fmtNum(r.saving.range.low, 0)} … ${fmtNum(r.saving.range.high, 0)}</td>
        <td class="num">${host.num(r.pct, { digits: 1, label: t('upg.col.pct') })}</td>
        <td class="num">${host.num(r.btu, { digits: 0, label: t('upg.col.ac') })}${r.btuDelta ? ` <span class="note ltr">(${r.btuDelta > 0 ? '+' : '−'}${fmtNum(Math.abs(r.btuDelta), 0)})</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
      ${film ? `<p class="note">${esc(t('upg.vltNote'))}</p>${U.filmOnDouble ? `<p class="res-warn">${esc(t('upg.filmStress'))}</p>` : `<p class="note">${esc(t('upg.filmStress'))}</p>`}` : ''}
      ${g === 'wall' ? `<p class="note">${esc(t('upg.wallNote'))}</p>` : ''}`;
  }).join('');
  return intro + head + `<p class="note">${esc(t('upg.rangeNote'))}</p>` + tables + `<p class="note">${esc(t('upg.noCost'))}</p>` + guide;
}

function guideHtml(G, ctx, host) {
  const { t } = ctx;
  const glass = `<div class="res-scroll"><table class="res-tab en-upg"><thead><tr>${['glass', 'shgc', 'u', 'solar', 'cond'].map((c) => `<th scope="col">${esc(t('upg.gcol.' + c, { I: G.I, dT: fmtNum(G.dT, 1) }))}</th>`).join('')}</tr></thead><tbody>
    ${G.glass.map((g) => `<tr class="${g.current ? 'en-current' : ''}"><th scope="row">${esc(t('opt.glass.' + g.id))}${g.current ? ` <span class="en-pill">${esc(t('upg.current'))}</span>` : ''}${g.id === 'dlp' ? `<br><span class="note">${esc(t('upg.dlpNote'))}</span>` : ''}</th>
      <td class="num">${host.num(g.shgc, { digits: 2 })}</td><td class="num">${host.num(g.U, { digits: 1 })}</td><td class="num">${host.num(g.solar, { digits: 0 })}</td><td class="num">${host.num(g.cond, { digits: 0 })}</td></tr>`).join('')}</tbody></table></div>`;
  const films = `<div class="res-scroll"><table class="res-tab en-upg"><thead><tr>${['film', 'kind', 'vlt', 'shgc6', 'onGlass', 'note'].map((c) => `<th scope="col">${esc(t('upg.fcol.' + c, { glass: t('opt.glass.' + G.currentGlass) }))}</th>`).join('')}</tr></thead><tbody>
    ${G.films.map((f) => `<tr class="${f.current ? 'en-current' : ''}"><th scope="row">${esc(t('opt.film.' + f.id))}${f.current ? ` <span class="en-pill">${esc(t('upg.current'))}</span>` : ''}</th><td>${esc(t('upg.kind.' + f.kind))}</td>
      <td class="num">${host.num(f.vlt, { digits: 0 })}</td><td class="num">${host.num(f.shgc6, { digits: 2 })}</td><td class="num">${host.num(f.onGlass, { digits: 2 })}</td>
      <td class="note">${esc(t(f.kind === 'ceramic' ? (f.vlt.value >= 50 ? 'upg.fnote.ceramicLight' : 'upg.fnote.ceramicDark') : 'upg.fnote.' + f.kind))}</td></tr>`).join('')}</tbody></table></div>`;
  return `<details class="en-help" open><summary>${esc(t('upg.guide'))}</summary>
    <p class="en-box">${esc(t('upg.thickness'))}</p>${glass}
    <h4>${esc(t('upg.filmsTitle'))}</h4><p class="note">${esc(t('upg.vltNote'))}</p>${films}
    <p class="note">${esc(t('upg.quickRule'))}</p><p class="note">${esc(t('upg.tableSource'))}</p></details>`;
}
