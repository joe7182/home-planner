// Sun tab: every window on an outside wall (floor, room, facing, size, light well) with the sun on its glass on 21 June
// and 21 December (hours with first–last time, energy, peak), over the cooling season and the year; then room by room
// the sums, the gain per m² of floor with A's rule-of-thumb mark, the glass ratio and the sun part of the cooling peak.
// Every number opens its trace (formula, inputs, values used).
import { fmtNum } from '../trace/trace.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Decimal clock hour → "HH:MM" (local standard time). */
export const hm = (h) => { if (h == null) return '–'; const m = Math.round(h * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

export function render(R, ctx, host) {
  const { t } = ctx; const S = R.sun(); const s = R.settings;
  const city = t('site.city.' + s.cityId);
  const warn = (S.warnings || []).filter((w) => w.key === 'results.defaultCity').map((w) => `<p class="res-warn">${esc(t(w.key, w.params))}</p>`).join('');
  const head = `<p class="note">${esc(t('sun.method'))}</p>${warn}
    <p class="note">${t('sun.head', { city: esc(city), lat: fmtNum(s.city.lat, 2), shgc: host.num(S.shgc, { digits: 2, label: t('trace.in.shgcEffective') }) })}</p>`;
  if (!S.windows.length) return head + `<p class="note">${esc(t('sun.noWindows'))}</p>`;
  const span = (w, k) => (w.first[k] == null ? '' : `<br><span class="note ltr">${hm(w.first[k])}–${hm(w.last[k])}</span>`);
  const floors = S.floors.map((F) => {
    const wins = F.windows.length ? `<div class="res-scroll"><table class="res-tab en-sun"><thead><tr>${['room', 'size', 'facing', 'well', 'hJun', 'eJun', 'pJun', 'hDec', 'eDec', 'season', 'year'].map((c) => `<th scope="col">${esc(t('sun.col.' + c))}</th>`).join('')}</tr></thead><tbody>
      ${F.windows.map((w) => `<tr><th scope="row">${esc(w.unitName)}</th><td class="num ltr">${fmtNum(w.w, 2)}×${fmtNum(w.h, 2)}</td>
        <td>${esc(t('sun.dir.' + w.compass))} <span class="note ltr">${fmtNum(w.az, 0)}°</span></td>
        <td>${w.inWell ? `<span class="en-pill en-warn">${esc(t('sun.wellYes'))}</span>` : esc(t('sun.wellNo'))}</td>
        <td class="num">${host.num(w.t.hoursJun, { digits: 1, label: t('sun.col.hJun') })}${span(w, 'jun')}</td>
        <td class="num">${host.num(w.t.dayJun, { digits: 2, label: t('sun.col.eJun') })}</td>
        <td class="num">${host.num(w.t.peakJun, { digits: 0, label: t('sun.col.pJun') })}</td>
        <td class="num">${host.num(w.t.hoursDec, { digits: 1, label: t('sun.col.hDec') })}${span(w, 'dec')}</td>
        <td class="num">${host.num(w.t.dayDec, { digits: 2, label: t('sun.col.eDec') })}</td>
        <td class="num">${host.num(w.t.season, { digits: 0, label: t('sun.col.season') })}</td>
        <td class="num">${host.num(w.t.year, { digits: 0, label: t('sun.col.year') })}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(t('sun.noWindowsFloor'))}</p>`;
    const rooms = F.rooms.length ? `<h4>${esc(t('sun.rooms'))}</h4><div class="res-scroll"><table class="res-tab en-sun"><thead><tr>${['room', 'area', 'glass', 'ratio', 'eJun', 'perM2', 'peakH', 'eDec', 'season', 'year', 'cool'].map((c) => `<th scope="col">${esc(t('sun.rcol.' + c))}</th>`).join('')}</tr></thead><tbody>
      ${F.rooms.map((r) => `<tr><th scope="row"><bdi>${esc(r.name)}</bdi></th><td class="num">${fmtNum(r.areaM2, 1)}</td><td class="num">${fmtNum(r.glassM2, 2)}</td>
        <td class="num">${host.num(r.t.glassRatio, { digits: 0, label: t('sun.rcol.ratio') })}</td>
        <td class="num">${host.num(r.t.dayJun, { digits: 2, label: t('sun.rcol.eJun') })}</td>
        <td class="num">${host.num(r.t.perFloor, { digits: 3, label: t('sun.rcol.perM2') })} ${r.windows ? `<span class="en-pill en-${r.level}">${esc(t('sun.level.' + r.level))}</span>` : ''}</td>
        <td class="num">${host.num(r.t.peakHour, { digits: 0, label: t('sun.rcol.peakH') })}${r.windows ? `<br><span class="note ltr">${String(r.peakHour).padStart(2, '0')}:00–${String(r.peakHour + 1).padStart(2, '0')}:00</span>` : ''}</td>
        <td class="num">${host.num(r.t.dayDec, { digits: 2, label: t('sun.rcol.eDec') })}</td>
        <td class="num">${host.num(r.t.season, { digits: 0, label: t('sun.rcol.season') })}</td>
        <td class="num">${host.num(r.t.year, { digits: 0, label: t('sun.rcol.year') })}</td>
        <td class="num">${r.coolSun ? host.num(r.coolSun, { digits: 0, label: t('sun.rcol.cool') }) : `<span class="note">${esc(t('sun.notCooled'))}</span>`}</td></tr>`).join('')}</tbody></table></div>` : '';
    return `<h3><bdi>${esc(F.name)}</bdi></h3>${wins}${rooms}`;
  }).join('');
  const help = `<details class="en-help"><summary>${esc(t('sun.help'))}</summary>
    <ul>${['N', 'E', 'S', 'W'].map((d) => `<li><b>${esc(t('sun.dir.' + d))}:</b> ${esc(t('sun.advice.' + d))}</li>`).join('')}<li><b>${esc(t('sun.wellYes'))}:</b> ${esc(t('sun.advice.well'))}</li></ul>
    <p class="note">${esc(t('sun.read'))}</p><p class="note">${esc(t('sun.notIncluded'))}</p></details>`;
  return head + floors + help;
}
