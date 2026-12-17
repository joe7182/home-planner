// SVG drawing of one floor for the plan editor. Builds markup strings (fast for a full redraw of ~200 rooms).
// The drawing is in plan metres (x right, y down); walls are drawn at their real thickness, thin lines with
// non-scaling strokes, text sized from the current zoom so it stays readable.
import { buildWalls, markParty, floorBox } from '../../core/geometry/walls.js';
import { placeOpenings } from '../../core/geometry/openings.js';
import { floorH, tallLimit } from '../../core/geometry/heights.js';
import { clearRooms, planWalls } from '../../core/geometry/clear.js';
import { curvedSteps } from '../../core/geometry/stairs.js';
import { centroid, inPoly, area } from '../../core/geometry/polygon.js';
import { overlappingRooms, openingSegment, straightStairLines, groupArea, inwardNormal, labelFit } from '../../core/geometry/hit.js';
// a label's direction from its own first letter (an Arabic name reads right to left even in the English app)
const dirOf = (s) => (/^[^\p{L}]*[\u0590-\u08FF]/u.test(String(s || '')) ? 'rtl' : 'ltr');

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n = (v) => Math.round(v * 1000) / 1000;
const pts = (P) => P.map(([x, y]) => n(x) + ',' + n(y)).join(' ');
const NS = 'vector-effect="non-scaling-stroke"';

// Room colours: on screen from the look's tokens (classes k-<kind>, editor.css); on paper from theme/paper.js (o.fill).

// Thickness (m) and class of a wall run.
export const T_EXT = 0.24, T_INT = 0.12;
export function wallStyle(r) {
  if (r.rail) return { w: 0.05, cls: 'rail' };
  if (r.fence) return { w: 0.1, cls: 'fence' };
  if (r.parapet) return { w: 0.12, cls: 'parapet' };
  if (r.ext) return { w: T_EXT, cls: r.party ? 'party' : 'ext' };
  return { w: T_INT, cls: 'int' };
}

// Walls, placed openings and overlaps depend only on the floor object (ops return new objects on change), the
// wall height and the party sides: cached, so panning, zooming and selecting never rebuild walls.
const cache = new WeakMap();
export function analyse(floor, project) {
  const c = cache.get(floor);
  const wk = JSON.stringify(project.walls || null);
  const fi = project.floors.indexOf(floor); const H = floorH(project, fi); const tall = fi >= 0 ? tallLimit(project, fi) : null;
  if (c && c.wallH === H && c.tall === tall && c.party === JSON.stringify(project.party || []) && c.walls === wk) return c;
  const runs = markParty(buildWalls(floor), floor, project.party || []);
  const { placed, rejected } = placeOpenings(floor, H, runs, tall);
  // a plan read from a drawing (with its wall thicknesses): room areas are the clear floor between the wall faces
  const T = planWalls(project);
  const out = { wallH: H, tall, party: JSON.stringify(project.party || []), walls: wk, runs, placed, rejected, overlaps: overlappingRooms(floor), clear: T ? clearRooms(floor, T, runs) : null };
  cache.set(floor, out); return out;
}

/** Box of the room the label sits in (the main room, without its parts: the label is drawn inside it). */
function groupBox(F, r) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}

/** Point well inside a polygon for its label: the centroid, or the middle of the widest horizontal chord through it. */
function labelPoint(P) {
  const c = centroid(P); if (inPoly(P, c[0], c[1])) return c;
  const xs = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] > c[1]) !== (b[1] > c[1])) xs.push(a[0] + (c[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
  xs.sort((a, b) => a - b); let best = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
  return best ? [(best[0] + best[1]) / 2, c[1]] : c;
}

function stairMarks(r, project) {
  let h = '';
  if (r.stair && r.stair.style === 'curved' && Array.isArray(r.stair.centre) && r.stair.centre.length === 2) {
    try {
      const S = curvedSteps(r, project.wallH); const { cx, cy, rad, rIn, a0, sweep } = S; const k = Math.min(S.n, 40);
      for (let i = 0; i <= k; i++) { const a = a0 + sweep * i / k; h += `<line x1="${n(cx + rIn * Math.cos(a))}" y1="${n(cy + rIn * Math.sin(a))}" x2="${n(cx + rad * Math.cos(a))}" y2="${n(cy + rad * Math.sin(a))}"/>`; }
      const e = a0 + sweep; h += `<path d="M${n(cx + rIn * Math.cos(a0))} ${n(cy + rIn * Math.sin(a0))} A${n(rIn)} ${n(rIn)} 0 0 ${sweep > 0 ? 1 : 0} ${n(cx + rIn * Math.cos(e))} ${n(cy + rIn * Math.sin(e))}" fill="none"/>`;
    } catch { /* malformed stair data: outline only */ }
    return `<g class="ed-steps">${h}</g>`;
  }
  for (const [a, b] of straightStairLines(r.poly)) h += `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}"/>`;
  // arrow from the open side (if set) toward the far side, along the long axis
  const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const along = x1 - x0 >= y1 - y0; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const o = r.stair && r.stair.open;
  let A, B; if (along) { const fromE = o === 'E'; A = [fromE ? x1 - 0.2 : x0 + 0.2, cy]; B = [fromE ? x0 + 0.3 : x1 - 0.3, cy]; } else { const fromS = o === 'S'; A = [cx, fromS ? y1 - 0.2 : y0 + 0.2]; B = [cx, fromS ? y0 + 0.3 : y1 - 0.3]; }
  const ux = Math.sign(B[0] - A[0]), uy = Math.sign(B[1] - A[1]); const s = 0.18;
  h += `<path class="ed-arrow" d="M${n(A[0])} ${n(A[1])} L${n(B[0])} ${n(B[1])} M${n(B[0] - ux * s - uy * s)} ${n(B[1] - uy * s - ux * s)} L${n(B[0])} ${n(B[1])} L${n(B[0] - ux * s + uy * s)} ${n(B[1] - uy * s + ux * s)}" fill="none"/>`;
  return `<g class="ed-steps" clip-path="url(#ed-clip-${esc(r.id)})">${h}</g>`;
}

function openingMarks(op, seg, thick, bad) {
  const { a, b, n: nv } = seg; const t2 = thick / 2 + 0.01; const w = op.w;
  const q = (p, s) => [p[0] + nv[0] * s, p[1] + nv[1] * s];
  const box = [q(a, -t2), q(b, -t2), q(b, t2), q(a, t2)];
  let h = `<polygon class="ed-gap" points="${pts(box)}"/>`;
  if (op.type === 'window') {
    const t4 = thick / 4; h += `<polygon class="ed-win" points="${pts([q(a, -t4), q(b, -t4), q(b, t4), q(a, t4)])}" ${NS}/><line class="ed-win" x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" ${NS}/>`;
  } else if (op.type === 'door') {
    const sw = op.swing === -1 ? -1 : 1; const hinge = sw === 1 ? a : b; const closed = sw === 1 ? b : a; // hinge at the start (swing 1) or end (−1) of the gap
    const inner = q(hinge, thick / 2), open = [inner[0] + nv[0] * w, inner[1] + nv[1] * w], cl = q(closed, thick / 2);
    const v1 = [cl[0] - inner[0], cl[1] - inner[1]], v2 = [open[0] - inner[0], open[1] - inner[1]]; const sweep = v1[0] * v2[1] - v1[1] * v2[0] > 0 ? 1 : 0;
    h += `<line class="ed-leaf" x1="${n(inner[0])}" y1="${n(inner[1])}" x2="${n(open[0])}" y2="${n(open[1])}" ${NS}/><path class="ed-swing" d="M${n(cl[0])} ${n(cl[1])} A${n(w)} ${n(w)} 0 0 ${sweep} ${n(open[0])} ${n(open[1])}" ${NS}/>`;
  } else {
    h += `<line class="ed-jamb" x1="${n(q(a, -t2)[0])}" y1="${n(q(a, -t2)[1])}" x2="${n(q(a, t2)[0])}" y2="${n(q(a, t2)[1])}" ${NS}/><line class="ed-jamb" x1="${n(q(b, -t2)[0])}" y1="${n(q(b, -t2)[1])}" x2="${n(q(b, t2)[0])}" y2="${n(q(b, t2)[1])}" ${NS}/>`;
  }
  return `<g class="ed-op ed-op-${op.type}${bad ? ' ed-op-bad' : ''}" data-op-id="${esc(op.id)}">${h}</g>`;
}

/**
 * Markup of a floor (inside the plan layer).
 * @param {object} project
 * @param {number} fi floor index
 * @param {{scale:number, t:Function, underlaySize:{w,h}|null}} o
 */
export function drawFloor(project, fi, o) {
  const F = project.floors[fi]; if (!F) return { markup: '', analysis: null };
  const A = analyse(F, project); const fs = 12 / o.scale; let h = '';
  const u = F.underlay;
  if (u && u.src && o.underlaySize && u.pxPerM > 0) {
    h += `<image class="ed-underlay" href="${esc(u.src)}" x="${n(+u.dx || 0)}" y="${n(+u.dy || 0)}" width="${n(o.underlaySize.w / u.pxPerM)}" height="${n(o.underlaySize.h / (u.pxPerMy || u.pxPerM))}" opacity="${u.alpha ?? 0.6}" preserveAspectRatio="none"/>`;
  }
  const fo = u && u.src ? ' fill-opacity="0.6"' : '';
  let clips = '';
  for (const r of F.rooms) {
    const ov = A.overlaps.has(r.id);
    h += `<polygon class="ed-room t-${r.type} k-${r.type === 'room' ? r.kind : r.type}${ov ? ' ed-overlap' : ''}" data-room-id="${esc(r.id)}" points="${pts(r.poly)}"${o.fill ? ` style="fill:${o.fill(r)}"` : ''}${fo}><title>${esc(r.name || '')}</title></polygon>`;
    if (r.type === 'void') h += `<polygon class="ed-void" points="${pts(r.poly)}"/>`;
    if (ov) h += `<polygon class="ed-overlap-mark" points="${pts(r.poly)}" ${NS}/>`;
  }
  for (const r of F.rooms) if (r.type === 'stairs') { clips += `<clipPath id="ed-clip-${esc(r.id)}"><polygon points="${pts(r.poly)}"/></clipPath>`; h += stairMarks(r, project); }
  // walls
  let wl = '';
  for (const r of A.runs) { const s = wallStyle(r); wl += `<line class="ed-wall w-${s.cls}" x1="${r.x1}" y1="${r.y1}" x2="${r.x2}" y2="${r.y2}" stroke-width="${s.w}"/>`; }
  h += `<g class="ed-walls">${wl}</g>`;
  // openings
  let ol = '';
  const roomById = new Map(F.rooms.map((r) => [r.id, r]));
  for (const p of A.placed) {
    const r = p.run; const ux = (r.x2 - r.x1) / r.len, uy = (r.y2 - r.y1) / r.len; const room = roomById.get(p.op.room);
    const c = [r.x1 + ux * p.pos, r.y1 + uy * p.pos]; const nv = inwardNormal(room.poly, p.op.edge);
    const hw = p.op.w / 2; const seg = { a: [c[0] - ux * hw, c[1] - uy * hw], b: [c[0] + ux * hw, c[1] + uy * hw], u: [ux, uy], n: nv };
    // keep a→b in the room-edge direction so swing 1/−1 means the same hinge end as in the file
    const s0 = openingSegment(room, p.op); if (s0 && s0.u[0] * ux + s0.u[1] * uy < 0) { const t = seg.a; seg.a = seg.b; seg.b = t; seg.u = [-ux, -uy]; }
    ol += openingMarks(p.op, seg, wallStyle(r).w, false);
  }
  for (const x of A.rejected) { const room = roomById.get(x.op.room); const seg = room && openingSegment(room, x.op); if (seg) ol += openingMarks(x.op, seg, T_INT, true); }
  h += `<g class="ed-openings">${ol}</g>`;
  // labels (main rooms; a room and its parts are one room)
  let lb = '';
  for (const r of F.rooms) {
    if (r.partOf != null && roomById.has(r.partOf)) continue;
    const [x, y] = labelPoint(r.poly); const a = A.clear ? A.clear.group(r.id) : groupArea(F, r.id); const at = o.t('ed.areaVal', { a: a.toFixed(1) });
    const fit = labelFit(r.name, at, groupBox(F, r), fs);
    lb += `<text class="ed-label${fit.show ? '' : ' ed-label-hide'}" data-for="${esc(r.id)}" direction="${dirOf(r.name)}" x="${n(x)}" y="${n(y)}" font-size="${n(fs * fit.k)}"><tspan x="${n(x)}" dy="-0.2em">${esc(r.name || '')}</tspan><tspan class="ed-area" x="${n(x)}" dy="1.25em">\u2066${esc(at)}\u2069</tspan></text>`;
  }
  h += `<g class="ed-labels" stroke-width="${n(3 / o.scale)}">${lb}</g>`;
  // street side
  const box = floorBox(F, { includeShafts: true }); const side = project.street;
  if (box && ['N', 'S', 'E', 'W'].includes(side)) {
    const g = 0.8, th = 0.5; let rx, ry, rw, rh;
    if (side === 'N') { rx = box.x0; ry = box.y0 - g - th; rw = box.x1 - box.x0; rh = th; } else if (side === 'S') { rx = box.x0; ry = box.y1 + g; rw = box.x1 - box.x0; rh = th; }
    else if (side === 'E') { rx = box.x1 + g; ry = box.y0; rw = th; rh = box.y1 - box.y0; } else { rx = box.x0 - g - th; ry = box.y0; rw = th; rh = box.y1 - box.y0; }
    h += `<g class="ed-street"><rect x="${n(rx)}" y="${n(ry)}" width="${n(rw)}" height="${n(rh)}"/><text x="${n(rx + rw / 2)}" y="${n(ry + rh / 2)}" font-size="${n(fs)}" dominant-baseline="middle">${esc(o.t('ed.street'))}</text></g>`;
  }
  return { markup: `<defs>${clips}</defs>` + h, analysis: A };
}

/** Grid pattern markup (defs) for the current zoom and snap step, plus the rect that uses it. */
export function drawGrid(scale, snapStep, vb) {
  const major = scale < 8 ? 5 : 1; const minor = snapStep > 0 && snapStep * scale >= 7 ? snapStep : major === 1 && 0.5 * scale >= 7 ? 0.5 : 0;
  const sw = n(1 / scale);
  let defs = `<pattern id="ed-grid-major" width="${major}" height="${major}" patternUnits="userSpaceOnUse"><path class="ed-gmaj" d="M${major} 0 L0 0 0 ${major}" fill="none" stroke-width="${sw}"/></pattern>`;
  if (minor) defs += `<pattern id="ed-grid-minor" width="${minor}" height="${minor}" patternUnits="userSpaceOnUse"><path class="ed-gmin" d="M${minor} 0 L0 0 0 ${minor}" fill="none" stroke-width="${sw}"/></pattern>`;
  const R = (id) => `<rect x="${n(vb.x)}" y="${n(vb.y)}" width="${n(vb.w)}" height="${n(vb.h)}" fill="url(#${id})"/>`;
  return `<defs>${defs}</defs>${minor ? R('ed-grid-minor') : ''}${R('ed-grid-major')}<path class="ed-origin" d="M-0.3 0 L0.3 0 M0 -0.3 L0 0.3" ${NS}/>`;
}

export { area };
