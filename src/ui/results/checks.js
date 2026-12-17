// Plan checks tab: B's checks (calc/checks.js), floor by floor, each with its status, label, result text and note in the
// chosen language (src/i18n renderCheck), and — where the check has a number — the measured value and the minimum as
// traces (the minimum sizes are your own from the Plot tab, else the pattern's defaults, which are estimates).
import { renderCheck } from '../../i18n/index.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MARK = { ok: '✓', note: 'i', warn: '!', bad: '✗' };
const DIGITS = { 'area.min': 1, 'bed.minDim': 2, 'corridor.width': 2, 'window.ratio': 2, 'site.coverage': 2, 'party.window': 2 };

export function render(R, ctx, host) {
  const { t } = ctx; const lang = ctx.lang || 'ar'; const K = R.checks(); if (!K) return null;
  const pill = (st) => `<span class="chb-st chb-${st}"><span aria-hidden="true">${MARK[st]}</span> ${esc(t('chb.st.' + st))}</span>`;
  const sum = `<p>${t('chb.summary', { n: K.rows.length, bad: host.num(K.counts.bad, { digits: 0, label: t('chb.st.bad') }), warn: host.num(K.counts.warn, { digits: 0, label: t('chb.st.warn') }), note: host.num(K.counts.note, { digits: 0, label: t('chb.st.note') }), ok: host.num(K.counts.ok, { digits: 0, label: t('chb.st.ok') }) })}</p>
    <p class="note">${esc(K.ownMins ? t('chb.minsOwn') : t('chb.minsDefault', { pattern: t('chb.pattern.' + K.pattern) }))}</p>`;
  const floors = [...new Set(K.rows.map((r) => r.floorIndex))].map((fi) => {
    const rows = K.rows.filter((r) => r.floorIndex === fi);
    const body = rows.map((r) => {
      const w = renderCheck(r, lang); const d = DIGITS[r.key] ?? 2;
      return `<tr class="chb-row-${r.status}"><td>${pill(r.status)}</td><th scope="row"><bdi>${esc(r.room)}</bdi></th><td>${esc(w.label)}</td><td>${esc(w.text)}</td>
        <td class="num">${r.valueTrace ? host.num(r.valueTrace, { digits: d, label: w.label }) : ''}</td><td class="num">${r.limitTrace ? host.num(r.limitTrace, { digits: d, label: w.label }) : ''}</td><td class="note">${esc(w.note)}</td></tr>`;
    }).join('');
    return `<h3>${esc(rows[0].floor)}</h3><div class="res-scroll"><table class="res-tab chb-tab"><thead><tr>${['status', 'room', 'check', 'result', 'value', 'limit', 'note'].map((k) => `<th scope="col">${esc(t('chb.col.' + k))}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }).join('');
  const how = `<details class="chb-how"><summary>${esc(t('chb.how'))}</summary><ul>${['area', 'window', 'vent', 'access', 'bed', 'setbacks'].map((k) => `<li>${esc(t('chb.how.' + k))}</li>`).join('')}</ul></details>`;
  return `<p class="note">${esc(t('chb.method'))}</p>${sum}${floors}${how}<div class="res-warn" role="note">${esc(t('chb.disclaimer'))}</div>`;
}
