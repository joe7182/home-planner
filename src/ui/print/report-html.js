// Printed report as HTML (Phase 5): the report model (src/core/export/report.js) laid out as A4 engineering sheets for
// the browser's print / save as PDF. Black ink on white, hairline rules, square corners, tabular numerals; no app colour
// tokens, so paper looks the same for every user and every app skin.
//
//   reportHtml(model, { lang, dir, planSvg(floorIndex) → '<svg viewBox="x y w h" …>' (metres), fill?(legendItem) → colour })
//   → one HTML fragment (root <div class="hp-report" lang dir>, its own <style>).
//
// Sheets: @page A4, margin 15 mm. The title block lives in the page margin boxes (Chrome 131+): top left project ·
// city · date, top right the sheet title (one named page per section, so each section's own title), bottom left
// version and "preliminary – to be checked by an engineer", bottom right "page N of M" (counter(page), counter(pages)).
// Each section starts on a new page except the cover; each plan sheet too. Table headers repeat on every page, rows do
// not split. Every run of digits sits in a left-to-right span, so numbers and ranges keep their order in Arabic.
// Plan sheets: the floor is drawn at a real paper scale, 1:50, 1:100 or 1:200 (the first that fits the sheet; 1:500 only
// if none does), with that ratio printed, a 5 m scale bar of the same scale, a north arrow (rotate(north), as the
// editor's) and a legend of the space fills and wall types on that floor.
import { paperFill, INK } from '../theme/paper.js';

export const SCALES = [50, 100, 200];
const FALLBACK_SCALE = 500;
/** Room the drawing may take on a plan sheet (mm): A4 portrait 210 × 297 less 15 mm margins, less the sheet title,
 *  the scale line and the legend. */
export const PLAN_BOX_MM = { w: 180, h: 185 };
const BAR_M = 5; // scale bar length in metres

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// a number token: digits with grouping and decimals, Latin letters glued to it (L1, 3.0.0-dev, 2026-12-15), a percent;
// joined into one token across a range dash, × or = ("22,751 – 26,296", "2 × 9,000"), so its parts keep their order
const NUM = '(?:[A-Za-z]+[-.]?)?[+−-]?\\d[\\dA-Za-z,.:/-]*(?:\\s?%)?';
const NUM_RE = new RegExp(`${NUM}(?:\\s?[–×=]\\s?${NUM})*`, 'g');
const nums = (escaped) => escaped.replace(NUM_RE, (m) => `<span class="rep-n" dir="ltr">${m}</span>`);
/** The same tokens isolated left-to-right with Unicode controls (LRI … PDI), for text that cannot hold a span. */
const isoNums = (s) => String(s ?? '').replace(NUM_RE, (m) => '\u2066' + m + '\u2069');
const txt = (v) => nums(esc(v && typeof v === 'object' ? v.text : v));
/** A CSS string literal (for margin-box content): no quote, backslash, newline or "<" can break out of it. */
const cssStr = (s) => '"' + String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ').replace(/</g, '\\3C ') + '"';
const pageName = (id) => 'rep-' + String(id).replace(/[^a-z0-9-]/gi, '');

/** Paper scale for a drawing of w × h metres: the largest drawing (smallest ratio) of SCALES that fits the box. */
export function chooseScale(wM, hM, box = PLAN_BOX_MM) {
  for (const n of SCALES) if (wM * 1000 / n <= box.w + 1e-9 && hM * 1000 / n <= box.h + 1e-9) return n;
  return FALLBACK_SCALE;
}

function viewBoxOf(svg) {
  const m = /<svg\b[^>]*\bviewBox\s*=\s*["']\s*([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([-\d.eE]+)\s*["']/.exec(svg);
  if (!m) return null; const [x, y, w, h] = m.slice(1).map(Number);
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}
/** The root <svg> with its size set in mm (its own width/height dropped). */
function sized(svg, wMm, hMm) {
  return svg.replace(/<svg\b([^>]*)>/, (all, attrs) => `<svg${attrs.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/g, '')} width="${wMm.toFixed(2)}mm" height="${hMm.toFixed(2)}mm" class="rep-plan-svg">`);
}

function scaleBar(n, W) {
  const len = BAR_M * 1000 / n; const seg = [];
  for (let i = 0; i < BAR_M; i++) seg.push(`<rect x="${i}" y="0" width="1" height="0.3" fill="${i % 2 ? INK.paper : INK.ink}" stroke="${INK.ink}" stroke-width="0.02"/>`);
  return `<span class="rep-bar" data-scale-bar data-metres="${BAR_M}" data-scale="${n}"><svg class="rep-bar-svg" width="${len.toFixed(3)}mm" height="${(0.3 * len / BAR_M).toFixed(3)}mm" viewBox="0 0 ${BAR_M} 0.3" preserveAspectRatio="none">${seg.join('')}</svg>`
    + `<span class="rep-bar-lab" dir="ltr"><span>0</span><span>${BAR_M} ${esc(W.metre)}</span></span></span>`;
}
function northArrow(deg, W) {
  const d = Number.isFinite(+deg) ? +deg : 0;
  return `<svg class="rep-north" data-north="${d}" width="14mm" height="14mm" viewBox="-20 -20 40 40" role="img" aria-label="${esc(W.north)}">
    <circle r="18" fill="none" stroke="${INK.ink}" stroke-width="0.6"/><g transform="rotate(${d})"><path d="M0 -15 L6 8 L0 3 L-6 8 Z" fill="${INK.ink}"/>
    <text x="0" y="14.5" text-anchor="middle" font-size="7" fill="${INK.ink}">${esc(W.north)}</text></g></svg>`;
}
function legend(L, n, W, fill) {
  if (!L) return '';
  const fills = (L.fills || []).map((f) => `<li><span class="rep-sw" style="background:${esc(fill(f))}"></span>${esc(f.label)}</li>`).join('');
  const walls = (L.walls || []).map((w) => { const mm = Math.max(0.15, w.w * 1000 / n); return `<li><svg class="rep-wsw" width="12mm" height="4mm" viewBox="0 0 12 4"><line class="rep-w rep-w-${esc(w.cls)}" x1="0.5" y1="2" x2="11.5" y2="2" stroke-width="${mm.toFixed(2)}"/></svg>${esc(w.label)}</li>`; }).join('');
  return `<div class="rep-legend" data-legend><div class="rep-legend-h">${esc(W.legend)}</div>
    ${fills ? `<div><div class="rep-legend-sub">${esc(W.fills)}</div><ul>${fills}</ul></div>` : ''}${walls ? `<div><div class="rep-legend-sub">${esc(W.walls)}</div><ul>${walls}</ul></div>` : ''}</div>`;
}

function planSheet(b, o, W) {
  let svg = ''; try { svg = o.planSvg ? String(o.planSvg(b.floor) || '') : ''; } catch { svg = ''; }
  const vb = svg && viewBoxOf(svg);
  if (!vb) return `<figure class="rep-plan" data-floor="${b.floor}"><figcaption>${txt(b.title)}</figcaption><p class="rep-note">–</p></figure>`;
  const n = chooseScale(vb.w, vb.h); const wMm = vb.w * 1000 / n, hMm = vb.h * 1000 / n;
  return `<figure class="rep-plan" data-floor="${b.floor}" data-scale="${n}"><figcaption>${txt(b.title)}</figcaption>
    <div class="rep-plan-draw">${sized(svg, wMm, hMm)}</div>
    <div class="rep-plan-foot"><div class="rep-scale"><span class="rep-scale-t" data-scale-text>${esc(W.scale)} <span class="rep-n" dir="ltr">1:${n}</span></span>${scaleBar(n, W)}</div>
      ${northArrow(b.north, W)}${legend(b.legend, n, W, o.fill)}</div></figure>`;
}

/** Room for a drawing other than the floor plan sheet (mm): an elevation shares its page with others. */
export const ELEV_BOX_MM = { w: 180, h: 110 };
/** A Phase 7 drawing (points plan or wall elevation): SVG in metres drawn at a real paper scale, the ratio printed. */
function drawingSheet(b, W) {
  const vb = b.svg && viewBoxOf(b.svg);
  if (!vb) return `<figure class="rep-draw rep-draw-${esc(b.kind)}"><figcaption>${txt(b.title)}</figcaption><p class="rep-note">–</p></figure>`;
  const n = b.scale || chooseScale(vb.w, vb.h, ELEV_BOX_MM); // the model chose the scale (its symbols are sized for it)
  const wMm = vb.w * 1000 / n, hMm = vb.h * 1000 / n;
  return `<figure class="rep-draw rep-draw-${esc(b.kind)}" data-scale="${n}"><figcaption>${txt(b.title)} · <span class="rep-scale-t" data-scale-text>${esc(W.scale)} <span class="rep-n" dir="ltr">1:${n}</span></span></figcaption>
    <div class="rep-draw-svg" dir="ltr">${sized(b.svg, wMm, hMm)}</div>${b.note ? `<p class="rep-note">${txt(b.note)}</p>` : ''}</figure>`;
}

/** A value with its unit: a number and a Latin unit symbol stay together, left to right (24,378 W in Arabic too). */
function vu(v, u) {
  if (!u) return txt(v);
  if (v && typeof v === 'object' && 'value' in v && !/[\u0590-\u08FF]/.test(u)) return `<span class="rep-n" dir="ltr">${esc(v.text)} <span class="rep-u">${esc(u)}</span></span>`;
  return `${txt(v)} <span class="rep-u">${txt(u)}</span>`;
}

function block(b, o, W) {
  switch (b.type) {
    case 'para': return `<p>${txt(b.text)}</p>`;
    case 'note': return `<p class="rep-note">${txt(b.text)}</p>`;
    case 'list': return `<ul class="rep-list">${(b.items || []).map((i) => `<li>${txt(i)}</li>`).join('')}</ul>`;
    case 'kv': { const anySt = (b.rows || []).some((r) => r[3]);
      return `<table class="rep-kv"><tbody>${(b.rows || []).map(([l, v, u, s]) => `<tr><th scope="row">${txt(l)}</th><td class="rep-v">${vu(v, u)}</td>${anySt ? `<td class="rep-st">${txt(s)}</td>` : ''}</tr>`).join('')}</tbody></table>`; }
    case 'table': {
      const isNum = (c) => c && typeof c === 'object' && 'value' in c;
      const td = (c) => `<td${isNum(c) ? ' class="rep-num"' : ''}>${txt(c)}</td>`;
      return `<table class="rep-tab"><thead><tr>${(b.columns || []).map((c) => `<th scope="col">${txt(c)}</th>`).join('')}</tr></thead><tbody>
        ${(b.rows || []).map((r) => `<tr>${r.map(td).join('')}</tr>`).join('')}${b.totals ? `<tr class="rep-total">${b.totals.map(td).join('')}</tr>` : ''}</tbody></table>`;
    }
    case 'plan': return planSheet(b, o, W);
    case 'drawing': return drawingSheet(b, W);
    default: return '';
  }
}

function css(model, W) {
  const M = model.meta || {};
  const head = isoNums([M.name || W.noName, M.city, M.date].filter(Boolean).join('  ·  '));
  const pages = model.sections.map((s) => `@page ${pageName(s.id)} { @top-right { content: ${cssStr(s.title)}; } }`).join('\n');
  const of = `${cssStr(W.page + ' ')} counter(page) ${cssStr(' ' + W.of + ' ')} counter(pages)`;
  return `
@page { size: A4; margin: 15mm;
  @top-left { content: ${cssStr(head)}; font: 8pt/1.2 system-ui, sans-serif; color: ${INK.ink}; border-bottom: 0.5pt solid ${INK.ink}; vertical-align: bottom; padding-bottom: 1.5mm; }
  @top-right { font: bold 8pt/1.2 system-ui, sans-serif; color: ${INK.ink}; border-bottom: 0.5pt solid ${INK.ink}; vertical-align: bottom; padding-bottom: 1.5mm; }
  @bottom-left { content: ${cssStr(isoNums(W.version) + '  ·  ' + W.prelim)}; font: 7.5pt/1.2 system-ui, sans-serif; color: ${INK.ink}; border-top: 0.5pt solid ${INK.ink}; vertical-align: top; padding-top: 1.5mm; }
  @bottom-right { content: ${of}; font: 8pt/1.2 system-ui, sans-serif; font-variant-numeric: tabular-nums; color: ${INK.ink}; border-top: 0.5pt solid ${INK.ink}; vertical-align: top; padding-top: 1.5mm; }
}
${pages}
.hp-report { color: ${INK.ink}; background: ${INK.paper}; font: 9.5pt/1.4 system-ui, "Segoe UI", Tahoma, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.hp-report * { border-radius: 0 !important; box-shadow: none !important; }
.hp-report .rep-sec { break-before: page; }
.hp-report .rep-sec:first-of-type { break-before: auto; }
${model.sections.map((s) => `.hp-report .rep-sec-${pageName(s.id).slice(4)} { page: ${pageName(s.id)}; }`).join('\n')}
.hp-report h1 { font-size: 16pt; margin: 0 0 6mm; padding-bottom: 2mm; border-bottom: 1pt solid ${INK.ink}; font-weight: 700; }
.hp-report h2 { font-size: 12pt; margin: 0 0 3mm; padding-bottom: 1mm; border-bottom: 0.5pt solid ${INK.ink}; break-after: avoid; }
.hp-report p { margin: 0 0 2mm; break-inside: avoid; orphans: 3; widows: 3; }
.hp-report p:has(+ table), .hp-report p:has(+ ul) { break-after: avoid; }
.hp-report .rep-note { font-size: 8.5pt; border-inline-start: 0.5pt solid ${INK.ink}; padding-inline-start: 2mm; }
.hp-report .rep-n { unicode-bidi: isolate; font-variant-numeric: tabular-nums lining-nums; white-space: nowrap; }
.hp-report table { border-collapse: collapse; width: 100%; margin: 0 0 4mm; font-variant-numeric: tabular-nums; }
.hp-report thead { display: table-header-group; }
.hp-report tr, .hp-report li, .hp-report figure { break-inside: avoid; }
.hp-report th, .hp-report td { border: 0.5pt solid ${INK.ink}; padding: 0.8mm 1.5mm; text-align: start; vertical-align: top; }
.hp-report thead th { font-weight: 700; border-bottom-width: 1pt; }
.hp-report .rep-num { text-align: end; white-space: nowrap; }
.hp-report .rep-total td { font-weight: 700; border-top-width: 1pt; }
.hp-report .rep-kv { width: auto; min-width: 60%; }
.hp-report .rep-kv th { font-weight: 400; width: 45%; }
.hp-report .rep-st { font-size: 8pt; }
.hp-report .rep-list { margin: 0 0 3mm; padding-inline-start: 5mm; }
.hp-report .rep-plan { margin: 0; break-before: page; }
.hp-report .rep-sec .rep-plan:first-of-type, .hp-report h2 + .rep-plan { break-before: auto; }
.hp-report .rep-plan figcaption { font-weight: 700; margin-bottom: 2mm; }
.hp-report .rep-plan-draw { border: 0.5pt solid ${INK.ink}; display: flex; justify-content: center; align-items: center; padding: 2mm; }
.hp-report .rep-plan-svg { display: block; flex: none; }
.hp-report .rep-draw { margin: 0 0 4mm; }
.hp-report .rep-draw-elevation { display: inline-block; vertical-align: top; margin-inline-end: 4mm; max-width: 100%; } /* short walls share a row */
.hp-report .rep-draw-elevation .rep-draw-svg { padding: 1mm; }
.hp-report .rep-draw-elevation figcaption { font-weight: 600; font-size: 8pt; }
.hp-report .rep-draw-plan { break-before: page; }
.hp-report .rep-draw figcaption { font-weight: 700; margin-bottom: 1.5mm; }
.hp-report .rep-draw-svg { border: 0.5pt solid ${INK.ink}; display: flex; justify-content: center; padding: 2mm; }
.hp-report .rep-plan-foot { display: flex; gap: 5mm; align-items: flex-start; margin-top: 3mm; border-top: 0.5pt solid ${INK.ink}; padding-top: 2mm; }
.hp-report .rep-scale { display: flex; flex-direction: column; gap: 1.5mm; }
.hp-report .rep-bar { display: inline-flex; flex-direction: column; direction: ltr; }
.hp-report .rep-bar-svg { display: block; flex: none; }
.hp-report .rep-bar-lab { display: flex; justify-content: space-between; font-size: 7pt; font-variant-numeric: tabular-nums; }
.hp-report .rep-north { flex: none; }
.hp-report .rep-legend { flex: 1; font-size: 8pt; display: flex; gap: 4mm; flex-wrap: wrap; }
.hp-report .rep-legend-h { font-weight: 700; width: 100%; }
.hp-report .rep-legend-sub { text-decoration: underline; }
.hp-report .rep-legend ul { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 4mm; }
.hp-report .rep-legend li { display: flex; align-items: center; gap: 1.5mm; margin: 0.4mm 0; }
.hp-report .rep-sw { display: inline-block; width: 6mm; height: 3.5mm; border: 0.5pt solid ${INK.ink}; flex: none; }
.hp-report .rep-wsw { flex: none; }
.hp-report .rep-w { stroke: ${INK.ink}; stroke-linecap: butt; }
.hp-report .rep-w-party { stroke: ${INK.ink2}; }
.hp-report .rep-w-parapet { stroke: ${INK.ink3}; }
.hp-report .rep-w-fence { stroke-dasharray: 1.2 0.6; }
.hp-report .rep-w-rail { stroke-dasharray: 0.5 0.5; }
@media screen { .hp-report { max-width: 210mm; margin: 0 auto; padding: 15mm; } .hp-report .rep-sec + .rep-sec { border-top: 1pt dashed ${INK.ink}; margin-top: 10mm; padding-top: 10mm; } }
`;
}

export function reportHtml(model, { lang = (model.meta && model.meta.lang) || 'ar', dir = lang === 'ar' ? 'rtl' : 'ltr', planSvg = null, fill = null } = {}) {
  const W = model.words || {};
  const o = { planSvg, fill: fill || ((f) => paperFill({ type: f.type, kind: f.kind })) };
  const secs = model.sections.map((s, i) => `<section class="rep-sec rep-sec-${pageName(s.id).slice(4)}" data-section="${esc(s.id)}">
    ${i === 0 ? `<h1>${txt(model.title)}</h1>` : `<h2>${txt(s.title)}</h2>`}${s.blocks.map((b) => block(b, o, W)).join('\n')}</section>`).join('\n');
  return `<div class="hp-report" lang="${esc(lang)}" dir="${esc(dir)}"><style>${css(model, W)}</style>${secs}</div>`;
}
