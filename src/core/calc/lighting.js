// Lighting of one room: lumen method for downlights, cove line-light (LED strip in a gypsum cove), downlight grid.
// Ported from B v2.8 `generateElectrical` (per-room lighting part). Pure functions, no registry access: the caller passes
// the numbers (electrical.js reads them from the registry and builds the trace).
import { r2, inset, minWidth, perimeter, inPoly, centroid } from '../geometry/polygon.js';

/**
 * Lumen method (B): required lumens = E·A; downlights n = ⌈E·A / (Φ·UF·MF)⌉ (at least 1).
 * @returns {{lumens:number, perFitting:number, n:number}}
 */
export function lumenMethod(lux, areaM2, { lmFitting, uf, mf }) {
  const lumens = lux * areaM2; const perFitting = lmFitting * uf * mf;
  return { lumens, perFitting, n: Math.max(1, Math.ceil(lumens / perFitting)) };
}

/**
 * Lighting of one room (B rules). `shape` is either {rect:{x,y,w,h}} (B saw a rectangle) or {poly} (angled room).
 * style 'spot' = downlights; 'line' = cove strip only (shortfall reported); 'mixed' = strip + downlights for the rest.
 * A cove narrower than minWidth (or one that collapses) falls back to 'spot'.
 * @returns {{style, lumens, nFit, stripM, stripLm, stripW, short, watts, cove:{poly}|{rect}|null}}
 */
export function roomLighting(lux, areaM2, styleIn, shape, p) {
  const lumens = lux * areaM2; let style = styleIn || 'spot';
  const ins = p.coveInset; const main = shape.rect;
  let cw = 0, ch = 0, coveP = null;
  if (main) { cw = r2(main.w - 2 * ins); ch = r2(main.h - 2 * ins); } else coveP = inset(shape.poly, ins);
  if (style !== 'spot' && (main ? (cw < p.minWidth || ch < p.minWidth) : (!coveP || minWidth(coveP) < p.minWidth))) style = 'spot';
  let stripM = 0, stripLm = 0, stripW = 0, nFit = 0, short = 0;
  if (style !== 'spot') {
    stripM = r2(main ? 2 * (cw + ch) : perimeter(coveP)); stripLm = stripM * p.lmPerM * p.ufLine * p.mf; stripW = r2(stripM * p.wPerM);
    const rem = lumens - stripLm;
    if (rem > 0) { if (style === 'mixed') nFit = Math.ceil(rem / (p.lmFitting * p.uf * p.mf)); else short = r2(rem); }
  } else nFit = Math.max(1, Math.ceil(lumens / (p.lmFitting * p.uf * p.mf)));
  const watts = r2(nFit * p.lmFitting / p.efficacy + stripW);
  const cove = style === 'spot' ? null : main ? { rect: { x: r2(main.x + ins), y: r2(main.y + ins), w: cw, h: ch } } : { poly: coveP };
  return { style, lumens, nFit, stripM, stripLm, stripW, short, watts, cove };
}

/**
 * Downlight positions (B). Rectangle: √n-column grid over the rectangle, filled row by row.
 * Angled room: the smallest grid over the bounding box (n, n+1, … cells) whose points fall inside the outline inset by
 * `inset` m gives ≥ n points; n of them are taken evenly; if none fit, the centroid is used.
 * @param box {x,y,w,h} bounding box (rectangle = the room)
 */
export function downlightGrid(n, box, poly, insetM) {
  const out = [];
  if (n <= 0) return out;
  if (!poly) {
    const cols = Math.ceil(Math.sqrt(n * box.w / box.h)), rows = Math.ceil(n / cols); let placed = 0;
    for (let i = 0; i < rows && placed < n; i++) for (let j = 0; j < cols && placed < n; j++) { placed++; out.push([box.x + box.w * (j + 0.5) / cols, box.y + box.h * (i + 0.5) / rows]); }
    return out;
  }
  const inner = inset(poly, insetM) || poly; let pts = [];
  for (let k = 1; k < 60 && pts.length < n; k++) {
    const cols = Math.ceil(Math.sqrt((n + k - 1) * box.w / box.h)), rows = Math.ceil((n + k - 1) / cols); pts = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const x = box.x + box.w * (j + 0.5) / cols, y = box.y + box.h * (i + 0.5) / rows; if (inPoly(inner, x, y)) pts.push([x, y]); }
  }
  if (pts.length < n) { const [gx, gy] = centroid(poly); while (pts.length < n) pts.push([gx, gy]); }
  for (let k = 0; k < n; k++) out.push(pts[Math.floor(k * pts.length / n)]);
  return out;
}

/**
 * v3 (Phase 7b): the even downlight grid of a field at most `s` m apart. Rectangle {x,y,w,h}: ⌈w/s⌉ × ⌈h/s⌉ cells,
 * one downlight at the centre of each (so neighbours are ≤ s apart and the edges ≤ s/2 from the nearest). Angled field
 * (poly): the same cells over its bounding box, the centres that fall inside the outline inset by `insetM`; if none
 * does, its centroid.
 * @returns [[x, y]] row by row
 */
export function spacingGrid(s, box, poly = null, insetM = 0) {
  const cols = Math.max(1, Math.ceil(box.w / s - 1e-9)), rows = Math.max(1, Math.ceil(box.h / s - 1e-9));
  const inner = poly ? (insetM > 0 ? inset(poly, insetM) || poly : poly) : null; const out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const x = box.x + box.w * (j + 0.5) / cols, y = box.y + box.h * (i + 0.5) / rows;
    if (!inner || inPoly(inner, x, y)) out.push([x, y]);
  }
  if (!out.length) out.push(poly ? centroid(poly) : [box.x + box.w / 2, box.y + box.h / 2]);
  return out;
}
