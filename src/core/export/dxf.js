// DXF export of the plan (Phase 5). Pure: project + results in, ASCII text out. No DOM, no clock, no randomness.
//
// Format: the AutoCAD R12 subset (AC1009) that AutoCAD, LibreCAD and QCAD all read: HEADER, TABLES (LTYPE, LAYER,
// STYLE), ENTITIES, EOF. Entities used: LINE, POLYLINE/VERTEX/SEQEND (closed flag 70 = 1), CIRCLE, ARC, TEXT. No
// LWPOLYLINE (R14+), no DIMENSION, no blocks, no handles. Lines end with CRLF.
//
// Units and axes: metres ($INSUNITS 6). X = plan x; Y = −plan y (the plan is stored with y pointing down, as on screen;
// a CAD drawing has y up, so the drawing is flipped once, not mirrored). Floor 0 keeps the plan's own x; floor i is
// moved right by i × (width of all floors' content + FLOOR_GAP). The move is written in the title block.
//
// Layers: one set per floor, prefixed F0-, F1-, … (ASCII; the floor's own name is only in a TEXT), plus TITLE:
//   ROOMS       one closed POLYLINE per room (extra pieces of a room included), the room's polygon exactly
//   WALLS       one LINE per wall run from buildWalls (wall centre lines; total length = buildWalls exactly)
//   WALLS-FACE  the two faces of each wall at the masonry thickness of the results settings (outside / inside wall),
//               broken at openings; run ends extended by half the thickness so corners close (as the 3D model)
//   DOORS       doors and doorless openings: the gap as one closed POLYLINE each; a door adds its leaf (LINE) and swing (ARC)
//   WINDOWS     one closed POLYLINE (the gap) per window, plus the glass line
//   STAIRS      step lines (and the walking arrow of a straight stair; the inner arc of a curved stair)
//   TEXT-NAMES  per room: its name, in text style ROOMNAMES (one place to give the names an Arabic-capable font)
//   TEXT-ROOMS  per room: its area (groupArea: the same sum the plan editor labels with)
//   ELEC        one CIRCLE + short code per electrical point of R.electrical() (and one for the board), strip outlines
//   DIMS        overall building size (and the plot, when the land answers give one) as lines + text
// Text: DXF R12 is ANSI. Every character outside printable ASCII is written as \U+XXXX (AutoCAD's escape), so Arabic
// names survive. CAD programs draw the letters in stored (logical) order without Arabic shaping; see docs/exports/dxf.md.
// opts.labels 'latin' (the default when unsure, Phase 5b): every text in Latin letters: the words come from the
// dictionary given (English), and a room, floor or project name with non-Latin letters is replaced by its use and a
// number ("Bedroom 2"), so nothing depends on the CAD program's Arabic support. 'as-typed' keeps the names as typed.
import { buildWalls, floorBox } from '../geometry/walls.js';
import { placeOpenings } from '../geometry/openings.js';
import { floorH, tallLimit } from '../geometry/heights.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { curvedSteps } from '../geometry/stairs.js';
import { centroid, inPoly } from '../geometry/polygon.js';
import { groupArea, openingSegment, inwardNormal, straightStairLines } from '../geometry/hit.js';
import { APP_VERSION, CALC_VERSION } from '../version.js';
import { pointLabel, wallPoints } from './points-draw.js';

export const FLOOR_GAP = 6; // m between floors drawn side by side (room for the dimension lines)
export const LAYER_KINDS = ['ROOMS', 'WALLS', 'WALLS-FACE', 'DOORS', 'WINDOWS', 'STAIRS', 'TEXT-NAMES', 'TEXT-ROOMS', 'ELEC', 'ELEC-DIMS', 'ELEV', 'ELEC-TABLE', 'DIMS'];
export const NAME_STYLE = 'ROOMNAMES';
const LATIN = /^[\x20-\x7e\u00a0-\u024f]*$/; // printable ASCII and Latin letters with accents
const COLOR = { ROOMS: 8, WALLS: 7, 'WALLS-FACE': 7, DOORS: 3, WINDOWS: 4, STAIRS: 6, 'TEXT-NAMES': 2, 'TEXT-ROOMS': 2, ELEC: 1, 'ELEC-DIMS': 1, ELEV: 140, 'ELEC-TABLE': 7, DIMS: 5, TITLE: 7 };
// Drawing sizes (symbol and text sizes on paper, m): presentation only, no calculation uses them.
const TXT = { name: 0.25, area: 0.2, elec: 0.12, dim: 0.25, title: 0.5, line: 0.3, caption: 0.45 };
const SYM = { point: 0.1, board: 0.2, dimOffset: 1.0, tick: 0.15 };
// Short codes of the electrical points (also listed in the legend with their words).
const ELEC_CODE = ['light', 'switch', 'socket', 'bedside', 'tv', 'data', 'counter', 'fridge', 'washer', 'hood', 'cooker', 'shaver', 'heater', 'ac', 'strip', 'board', 'wlight', 'socketOut'];

/** Floor layer prefix: F0, F1, … */
export const floorPrefix = (fi) => 'F' + fi;

/** Number as DXF text: fixed, up to 9 decimals, no exponent, no −0. */
export function num(v) {
  if (!Number.isFinite(v)) v = 0;
  let s = v.toFixed(9); if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
}

/** Text for a DXF R12 TEXT value: one line, printable ASCII, other characters as \U+XXXX (bidi marks dropped). */
export function dxfText(s) {
  let out = '';
  for (const ch of String(s ?? '').replace(/[‎‏‪-‮⁦-⁩]/g, '').replace(/[\r\n\t]+/g, ' ')) {
    const c = ch.codePointAt(0);
    if (c >= 0x20 && c < 0x7f) out += ch;
    else if (c <= 0xffff) out += '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
    else { const h = Math.floor((c - 0x10000) / 0x400) + 0xd800, l = ((c - 0x10000) % 0x400) + 0xdc00; out += '\\U+' + h.toString(16).toUpperCase() + '\\U+' + l.toString(16).toUpperCase(); }
  }
  return out;
}

/** Inverse of dxfText for the \U+XXXX escapes (used by the tests and by anyone reading the file back). */
export function decodeDxfText(s) {
  return String(s).replace(/(?:\\U\+[0-9A-Fa-f]{4})+/g, (m) => String.fromCharCode(...m.split('\\U+').slice(1).map((h) => parseInt(h, 16))));
}

/** Point well inside a polygon for its label: the centroid, or the middle of the widest horizontal chord (as the editor). */
function labelPoint(P) {
  const c = centroid(P); if (inPoly(P, c[0], c[1])) return c;
  const xs = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] > c[1]) !== (b[1] > c[1])) xs.push(a[0] + (c[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
  xs.sort((a, b) => a - b); let best = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
  return best ? [(best[0] + best[1]) / 2, c[1]] : c;
}

/** Pieces of an axis-aligned line [[x,y],[x,y]] that lie inside polygon P (even-odd). */
function clipToPoly(P, seg) {
  const [[ax, ay], [bx, by]] = seg; const vertical = Math.abs(ax - bx) < 1e-12; const s = vertical ? ax : ay; const ts = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length]; const pu = vertical ? p[0] : p[1], qu = vertical ? q[0] : q[1];
    if ((pu > s) !== (qu > s)) { const pv = vertical ? p[1] : p[0], qv = vertical ? q[1] : q[0]; ts.push(pv + (s - pu) * (qv - pv) / (qu - pu)); }
  }
  ts.sort((a, b) => a - b); const out = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push(vertical ? [[s, ts[i]], [s, ts[i + 1]]] : [[ts[i], s], [ts[i + 1], s]]);
  return out;
}

/** Writer of R12 entities; remembers every layer used so the LAYER table can declare exactly those. */
function writer() {
  const L = []; const used = new Set();
  const g = (code, v) => { L.push(String(code), String(v)); };
  const head = (type, layer) => { used.add(layer); g(0, type); g(8, layer); };
  return {
    lines: L, used,
    line(layer, a, b) { head('LINE', layer); g(10, num(a[0])); g(20, num(a[1])); g(30, 0); g(11, num(b[0])); g(21, num(b[1])); g(31, 0); },
    poly(layer, pts, closed) {
      head('POLYLINE', layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, closed ? 1 : 0);
      for (const p of pts) { head('VERTEX', layer); g(10, num(p[0])); g(20, num(p[1])); g(30, 0); }
      head('SEQEND', layer);
    },
    circle(layer, c, r) { head('CIRCLE', layer); g(10, num(c[0])); g(20, num(c[1])); g(30, 0); g(40, num(r)); },
    arc(layer, c, r, a0, a1) { head('ARC', layer); g(10, num(c[0])); g(20, num(c[1])); g(30, 0); g(40, num(r)); g(50, num(a0)); g(51, num(a1)); },
    // align 'left' (insertion point = baseline start) or 'center' (middle centre: 72 = 1, 73 = 2, alignment point 11/21)
    text(layer, p, h, s, align = 'left', style = null) {
      head('TEXT', layer); g(10, num(p[0])); g(20, num(p[1])); g(30, 0); g(40, num(h)); g(1, dxfText(s)); if (style) g(7, style);
      if (align === 'center') { g(72, 1); g(11, num(p[0])); g(21, num(p[1])); g(31, 0); g(73, 2); }
    },
  };
}

/**
 * @param {object} project v4 project
 * @param {object} R getResults(project) (settings for the wall thickness, electrical() for the points)
 * @param {{lang?:string, t:(key:string, params?:object)=>string, date?:string|Date, city?:string, labels?:'latin'|'as-typed'}} opts
 *   t: the language's dictionary lookup (keys dxf.*, src/i18n/ui-export-dxf.js). date: shown in the title (the function
 *   never reads the clock). city: display name of the city; else the settings' city name through t, else its id.
 * @returns {string} the DXF file (ASCII)
 */
export function exportDXF(project, R, opts = {}) {
  const t = opts.t; if (typeof t !== 'function') throw new Error('exportDXF: opts.t (dictionary lookup) is required');
  const T = (k, p) => t('dxf.' + k, p || {});
  const floors = project.floors || [];
  // names: as typed, or (labels 'latin') Latin only: a non-Latin name becomes its use + a number on that floor
  const latin = opts.labels === 'latin';
  const useName = (r) => { for (const k of [r.type === 'room' ? 'ed.kind.' + r.kind : 'ed.type.' + r.type, 'ed.kind.other']) { let s = null; try { s = t(k); } catch { s = null; } if (s && s !== k && LATIN.test(s)) return s; } return 'Room'; };
  const nameOf = new Map(); // room id → label
  floors.forEach((fl, fi) => {
    const seen = new Map(); const rs = (fl.rooms || []).filter((r) => !(r.partOf != null && (fl.rooms || []).some((q) => q.id === r.partOf)));
    const count = new Map(); for (const r of rs) if (r.name && latin && !LATIN.test(r.name)) count.set(useName(r), (count.get(useName(r)) || 0) + 1);
    for (const r of rs) {
      if (!r.name) continue;
      if (!latin || LATIN.test(r.name)) { nameOf.set(fi + ':' + r.id, r.name); continue; }
      const u = useName(r); const k = (seen.get(u) || 0) + 1; seen.set(u, k); nameOf.set(fi + ':' + r.id, count.get(u) > 1 ? `${u} ${k}` : u);
    }
  });
  const floorName = (fl, fi) => (!latin || LATIN.test(fl.name || '') ? fl.name || '' : T('floorN', { n: fi }));
  const projName = (s) => (!latin || LATIN.test(s || '') ? s : '');
  const W = writer();
  const q = R && R.settings && R.settings.q; const tExt = q && q.tExt > 0 ? q.tExt : null, tInt = q && q.tInt > 0 ? q.tInt : null;
  const notes = [];

  // Electrical points. Wrapped: a plan with no rooms, or any error in the electrical calculation, still gives a
  // plan, without the ELEC layer (a note in the title block says so).
  let EL = null;
  const hasRooms = floors.some((f) => (f.rooms || []).length);
  if (hasRooms) { try { EL = R && typeof R.electrical === 'function' ? R.electrical() : null; } catch (e) { EL = null; } }
  if (!EL || !EL.E || !Array.isArray(EL.E.floors)) { EL = null; notes.push(T('noElec')); }

  // global box of all floors (rooms, and the plot when given) → floor offsets
  // the plot is drawn only when the house has a known place on it (a site with setbacks: generator or old tool B); a size
  // typed on the start screen says nothing about where the drawn house stands
  const site = project.site; const placed = site && ['setF', 'setS', 'setB'].every((k) => Number.isFinite(site[k]));
  const plot = placed && +site.W > 0 && +site.D > 0 ? { x0: 0, y0: 0, x1: +site.W, y1: +site.D } : null;
  let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
  const grow = (b) => { if (!b) return; gx0 = Math.min(gx0, b.x0); gy0 = Math.min(gy0, b.y0); gx1 = Math.max(gx1, b.x1); gy1 = Math.max(gy1, b.y1); };
  for (const fl of floors) grow(floorBox(fl, { includeShafts: true })); grow(plot);
  if (!Number.isFinite(gx0)) { gx0 = 0; gy0 = 0; gx1 = 0; gy1 = 0; }
  const step = gx1 - gx0 + FLOOR_GAP;

  floors.forEach((fl, fi) => {
    const pre = floorPrefix(fi) + '-'; const dx = fi * step; const H = floorH(project, fi);
    const P = ([x, y]) => [x + dx, -y]; // plan → drawing
    const rooms = fl.rooms || []; const roomById = new Map(rooms.map((r) => [r.id, r]));

    // caption above the floor
    W.text('TITLE', P([gx0, gy0 - 2.2]), TXT.caption, T('floor', { n: fi, name: floorName(fl, fi), dx: num(dx) }));
    if (!rooms.length) return;

    // ROOMS
    for (const r of rooms) W.poly(pre + 'ROOMS', r.poly.map(P), true);

    // WALLS (centre lines) and placed openings on the same runs
    const runs = buildWalls(fl); const { placed, rejected } = placeOpenings(fl, H, runs, tallLimit(project, fi));
    for (const run of runs) W.line(pre + 'WALLS', P([run.x1, run.y1]), P([run.x2, run.y2]));
    const thick = (run) => (run.ext ? tExt : tInt);

    // WALLS-FACE: both faces, broken at the openings placed on the run (rails have no faces)
    if (tExt && tInt) {
      for (const run of runs) {
        if (run.rail) continue; const t0 = thick(run); const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const nx = -uy, ny = ux;
        const at = (s, o) => P([run.x1 + ux * s + nx * o, run.y1 + uy * s + ny * o]);
        const gaps = placed.filter((p) => p.run === run).map((p) => [p.pos - p.op.w / 2, p.pos + p.op.w / 2]).sort((a, b) => a[0] - b[0]);
        let cur = -t0 / 2; const pieces = [];
        for (const [a, b] of gaps) { if (a - cur > 1e-9) pieces.push([cur, a]); cur = Math.max(cur, b); }
        if (run.len + t0 / 2 - cur > 1e-9) pieces.push([cur, run.len + t0 / 2]);
        for (const [a, b] of pieces) for (const o of [-t0 / 2, t0 / 2]) W.line(pre + 'WALLS-FACE', at(a, o), at(b, o));
      }
    }

    // DOORS / WINDOWS: placed ones on their wall (as the editor draws them), the others on their room edge
    const drawOpening = (op, seg, t0) => {
      const layer = pre + (op.type === 'window' ? 'WINDOWS' : 'DOORS'); const { a, b, n: nv } = seg; const w = op.w; const h2 = t0 / 2;
      const off = (p, s) => [p[0] + nv[0] * s, p[1] + nv[1] * s];
      W.poly(layer, [off(a, -h2), off(b, -h2), off(b, h2), off(a, h2)].map(P), true);
      if (op.type === 'window') { W.line(layer, P(a), P(b)); return; }
      if (op.type !== 'door') return; // doorless opening: the gap only
      const sw = op.swing === -1 ? -1 : 1; const hinge = sw === 1 ? a : b, closed = sw === 1 ? b : a;
      const inner = off(hinge, h2), open = [inner[0] + nv[0] * w, inner[1] + nv[1] * w], cl = off(closed, h2);
      W.line(layer, P(inner), P(open));
      const C = P(inner), A1 = P(cl), A2 = P(open); const ang = (p) => (Math.atan2(p[1] - C[1], p[0] - C[0]) * 180 / Math.PI + 360) % 360;
      const v1 = [A1[0] - C[0], A1[1] - C[1]], v2 = [A2[0] - C[0], A2[1] - C[1]]; const ccw = v1[0] * v2[1] - v1[1] * v2[0] > 0; // DXF arcs run counter-clockwise
      W.arc(layer, C, w, ccw ? ang(A1) : ang(A2), ccw ? ang(A2) : ang(A1));
    };
    for (const p of placed) {
      const run = p.run; const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const room = roomById.get(p.op.room);
      const c = [run.x1 + ux * p.pos, run.y1 + uy * p.pos]; const hw = p.op.w / 2;
      const seg = { a: [c[0] - ux * hw, c[1] - uy * hw], b: [c[0] + ux * hw, c[1] + uy * hw], n: inwardNormal(room.poly, p.op.edge) };
      const s0 = openingSegment(room, p.op); if (s0 && s0.u[0] * ux + s0.u[1] * uy < 0) { const x = seg.a; seg.a = seg.b; seg.b = x; } // swing 1/−1 keeps its hinge end
      drawOpening(p.op, seg, thick(run) || 0);
    }
    for (const x of rejected) { const room = roomById.get(x.op.room); const seg = room && openingSegment(room, x.op); if (seg) drawOpening(x.op, seg, tInt || 0); }
    if (rejected.length) notes.push(T('rejected', { floor: fl.name || '', n: rejected.length }));

    // STAIRS
    for (const r of rooms) {
      if (r.type !== 'stairs') continue; const layer = pre + 'STAIRS';
      if (r.stair && r.stair.style === 'curved' && Array.isArray(r.stair.centre) && r.stair.centre.length === 2) {
        try {
          const S = curvedSteps(r, H); const { cx, cy, rad, rIn, a0, sweep } = S; const k = Math.min(S.n, 40); const inner = [];
          for (let i = 0; i <= k; i++) { const a = a0 + sweep * i / k; const c = Math.cos(a), s = Math.sin(a); W.line(layer, P([cx + rIn * c, cy + rIn * s]), P([cx + rad * c, cy + rad * s])); inner.push(P([cx + rIn * c, cy + rIn * s])); }
          W.poly(layer, inner, false);
        } catch { /* malformed stair data: the outline on ROOMS only */ }
        continue;
      }
      for (const ln of straightStairLines(r.poly)) for (const [a, b] of clipToPoly(r.poly, ln)) W.line(layer, P(a), P(b));
      const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const along = x1 - x0 >= y1 - y0; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const o = r.stair && r.stair.open; let A, B;
      if (along) { const fromE = o === 'E'; A = [fromE ? x1 - 0.2 : x0 + 0.2, cy]; B = [fromE ? x0 + 0.3 : x1 - 0.3, cy]; } else { const fromS = o === 'S'; A = [cx, fromS ? y1 - 0.2 : y0 + 0.2]; B = [cx, fromS ? y0 + 0.3 : y1 - 0.3]; }
      const ux = Math.sign(B[0] - A[0]), uy = Math.sign(B[1] - A[1]); const s = 0.18;
      W.line(layer, P(A), P(B)); W.line(layer, P([B[0] - ux * s - uy * s, B[1] - uy * s - ux * s]), P(B)); W.line(layer, P([B[0] - ux * s + uy * s, B[1] - uy * s + ux * s]), P(B));
    }

    // TEXT-NAMES / TEXT-ROOMS: one name and one area per room (a room and its extra pieces are one room), area = groupArea;
    // a plan read from a drawing (with its wall thicknesses): the inside area, between the wall faces (geometry/clear.js)
    const TW = planWalls(project); const CL = TW ? clearRooms(fl, TW, runs) : null;
    for (const r of rooms) {
      if (r.partOf != null && roomById.has(r.partOf)) continue;
      const [x, y] = labelPoint(r.poly);
      if (r.name) W.text(pre + 'TEXT-NAMES', P([x, y - 0.18]), TXT.name, nameOf.get(fi + ':' + r.id), 'center', NAME_STYLE);
      W.text(pre + 'TEXT-ROOMS', P([x, y + 0.2]), TXT.area, T('area', { a: (CL ? CL.group(r.id) : groupArea(fl, r.id)).toFixed(2) }), 'center');
    }

    // ELEC: a circle and a label per point (wall points: code + number in the room, as the points plan and schedule);
    // ELEC-DIMS: by each wall point its distance from its reference (the schedule says which reference)
    const EF = EL ? (EL.E.floors.find((F) => F.id === fl.id) || EL.E.floors[fi]) : null;
    if (EF) {
      const layer = pre + 'ELEC'; const code = (type) => (ELEC_CODE.includes(type) ? T('code.' + type) : String(type).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3));
      const mark = (pt, r, label) => { W.circle(layer, P(pt), r); W.text(layer, P([pt[0] + r + 0.03, pt[1] - 0.03]), TXT.elec, label); };
      const faceBy = new Map((EF.faces || []).map((f) => [f.key, f]));
      for (const p of EF.points || []) {
        if (p.type === 'strip') {
          if (Array.isArray(p.path) && p.path.length >= 2) W.poly(layer, p.path.map(P), p.path.length > 2 && !p.open);
          else W.poly(layer, [[p.x, p.y], [p.x + p.cw, p.y], [p.x + p.cw, p.y + p.ch], [p.x, p.y + p.ch]].map(P), true);
          mark([p.x + (p.cw || 0) / 2, p.y + (p.ch || 0) / 2], SYM.point, code('strip'));
        } else mark([p.x, p.y], SYM.point, p.face ? pointLabel(p) : code(p.type === 'oven' ? 'cooker' : p.type));
        const f = p.face && faceBy.get(p.face);
        if (f && p.ref) W.text(pre + 'ELEC-DIMS', P([p.x + f.inward[0] * 0.25, p.y + f.inward[1] * 0.25 + 0.05]), TXT.elec, num(p.ref.d));
      }
      if (EF.board) { mark([EF.board.x, EF.board.y], SYM.board, code('board')); const f = EF.board.face && faceBy.get(EF.board.face); if (f && EF.board.ref) W.text(pre + 'ELEC-DIMS', P([EF.board.x + f.inward[0] * 0.35, EF.board.y + f.inward[1] * 0.35 + 0.05]), TXT.elec, num(EF.board.ref.d)); }

      // ELEV: every wall that carries points, seen from inside its room (x from its left corner, z up), drawn in rows
      // above this floor's caption; under each wall the list "code  x=offset  h=height". ELEC-TABLE above them: the
      // points schedule, one line per point.
      const wpts = wallPoints(EF); const withPts = (EF.faces || []).filter((f) => wpts.some((p) => p.face === f.key));
      const colW = gx1 - gx0; let ox = gx0 + dx, oy = -gy0 + 4, rowH = 0;
      const EV = pre + 'ELEV';
      for (const f of withPts) {
        const ps = wpts.filter((p) => p.face === f.key).sort((a, b) => a.offset - b.offset || a.z - b.z);
        const w = f.len, h = H + 0.6 + ps.length * 0.22 + 0.6;
        if (ox + w > gx0 + dx + colW + 1e-9 && ox > gx0 + dx) { ox = gx0 + dx; oy += rowH + 1; rowH = 0; }
        const base = oy + 0.6 + ps.length * 0.22 + 0.3; // floor line of this elevation
        const at = (x, z) => [ox + x, base + z];
        W.poly(EV, [at(0, 0), at(w, 0), at(w, H), at(0, H)], true);
        for (const op of f.openings || []) W.poly(EV, [at(op.offset - op.w / 2, op.sill), at(op.offset + op.w / 2, op.sill), at(op.offset + op.w / 2, op.sill + op.h), at(op.offset - op.w / 2, op.sill + op.h)], true);
        for (const p of ps) {
          const hw = p.rule === 'board' ? 0.2 : 0.05, hh = p.rule === 'board' ? 0.25 : 0.05;
          W.poly(EV, [at(p.offset - hw, p.z - hh), at(p.offset + hw, p.z - hh), at(p.offset + hw, p.z + hh), at(p.offset - hw, p.z + hh)], true);
          W.text(EV, at(p.offset - hw, p.z + hh + 0.04), TXT.elec, pointLabel(p));
        }
        W.text(EV, at(0, H + 0.15), TXT.elec * 1.5, T('elev', { room: nameOf.get(fi + ':' + f.roomId) || '', wall: f.label, len: num(f.len) }));
        ps.forEach((p, i) => W.text(EV, [ox, base - 0.35 - i * 0.22], TXT.elec, `${pointLabel(p)}  x=${num(p.offset)}  h=${num(p.z)}`));
        ox += w + 1; rowH = Math.max(rowH, h + 0.5);
      }
      // the reference in short: CL / CR corner left / right, DL / DR door frame left / right edge, OL / OR opening edge
      const refCode = (r) => (r.kind === 'corner' ? 'C' + (r.end || 'L') : r.kind === 'door' ? 'D' + (r.edge || 'L') : r.kind === 'ceiling' ? '' : 'O' + (r.edge || 'L'));
      let ty = oy + rowH + 1; const TB = pre + 'ELEC-TABLE';
      W.text(TB, [gx0 + dx, ty + 0.3], TXT.elec * 1.5, T('table', { floor: floorName(fl, fi) }));
      for (const p of [...wpts].reverse()) {
        const brk = p.rule === 'board' ? EF.mainIn : (EF.circuits || []).find((c) => c.id === p.circuit)?.In;
        const line = `${p.id}  ${pointLabel(p)}  ${nameOf.get(fi + ':' + p.roomId) || ''}  ${p.wall}  x=${num(p.offset)}  h=${num(p.z)}  ref=${p.ref ? num(p.ref.d) + ' ' + refCode(p.ref) : '-'}  ${p.rule === 'board' ? 'main' : (p.circuit || '-')}${brk ? ' ' + brk + ' A' : ''}${p.user ? '  *' : ''}`;
        ty += 0.22; W.text(TB, [gx0 + dx, ty], TXT.elec, line);
      }
    }

    // DIMS: building box (and the plot): a line beside each side with end ticks and the length
    const dims = (b, off, what) => {
      const layer = pre + 'DIMS'; const tk = SYM.tick; const yT = b.y0 - off, xL = b.x0 - off;
      W.line(layer, P([b.x0, yT]), P([b.x1, yT])); W.line(layer, P([b.x0, yT - tk]), P([b.x0, yT + tk])); W.line(layer, P([b.x1, yT - tk]), P([b.x1, yT + tk]));
      W.text(layer, P([(b.x0 + b.x1) / 2, yT - 0.3]), TXT.dim, T('len', { what, m: (b.x1 - b.x0).toFixed(2) }), 'center');
      W.line(layer, P([xL, b.y0]), P([xL, b.y1])); W.line(layer, P([xL - tk, b.y0]), P([xL + tk, b.y0])); W.line(layer, P([xL - tk, b.y1]), P([xL + tk, b.y1]));
      W.text(layer, P([xL - 0.3, (b.y0 + b.y1) / 2]), TXT.dim, T('len', { what, m: (b.y1 - b.y0).toFixed(2) }), 'center');
    };
    const box = floorBox(fl, { includeShafts: true });
    if (box) dims(box, SYM.dimOffset, T('building'));
    if (plot) { W.poly(pre + 'DIMS', [[plot.x0, plot.y0], [plot.x1, plot.y0], [plot.x1, plot.y1], [plot.x0, plot.y1]].map(P), true); dims(plot, SYM.dimOffset * 2, T('plot')); }
  });

  // TITLE block under the drawings, then the legend
  const city = opts.city || (() => {
    const id = R && R.settings && R.settings.cityId; if (!id) return '-';
    let s = null; try { s = t('site.city.' + id); } catch { s = null; }
    return (s && s !== 'site.city.' + id ? s : id) + (R.settings.defaulted && R.settings.defaulted.includes('city') ? ' ' + T('cityDefault') : '');
  })();
  const date = opts.date instanceof Date ? opts.date.toISOString().slice(0, 10) : (opts.date ? String(opts.date) : '-');
  const meta = project.meta || {};
  const title = [
    [TXT.title, T('title', { name: projName(meta.name) || T('untitled') })],
    [TXT.line, T('city', { city })], [TXT.line, T('date', { date })],
    [TXT.line, T('versions', { app: APP_VERSION, calc: CALC_VERSION })],
    [TXT.line, T('prelim')], [TXT.line, T('units')],
    [TXT.line, T('floors', { n: floors.length, gap: num(FLOOR_GAP), step: num(step) })],
    [TXT.line, T('flip')], [TXT.line, T('nameStyle', { style: NAME_STYLE })],
    ...notes.map((s) => [TXT.line, s]),
    [TXT.line, T('legend')],
    ...LAYER_KINDS.map((k) => [TXT.line, T('layerLine', { layer: 'Fn-' + k, what: T('layer.' + k) })]),
    [TXT.line, T('layerLine', { layer: 'TITLE', what: T('layer.TITLE') })],
    ...(EL ? ELEC_CODE.map((k) => [TXT.line, T('codeLine', { code: T('code.' + k), what: T('codeName.' + k) })]) : []),
  ];
  let y = -gy1 - 4;
  for (const [h, s] of title) { W.text('TITLE', [gx0, y], h, s); y -= h * 1.8; }

  // ---- assemble: HEADER, TABLES (layers actually used), ENTITIES, EOF
  const out = []; const g = (c, v) => out.push(String(c), String(v));
  const xMax = gx1 + (floors.length > 1 ? (floors.length - 1) * step : 0);
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1252');
  g(9, '$INSUNITS'); g(70, 6);
  g(9, '$MEASUREMENT'); g(70, 1);
  g(9, '$EXTMIN'); g(10, num(gx0 - 5)); g(20, num(y - 1)); g(30, 0);
  g(9, '$EXTMAX'); g(10, num(xMax + 5)); g(20, num(-gy0 + 5)); g(30, 0);
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'ENDTAB');
  const layers = ['0', ...[...W.used].filter((l) => l !== '0').sort()];
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.length);
  for (const l of layers) { g(0, 'LAYER'); g(2, l); g(70, 0); g(62, COLOR[l.replace(/^F\d+-/, '')] || 7); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'STYLE'); g(70, 2);
  for (const st of ['STANDARD', NAME_STYLE]) { g(0, 'STYLE'); g(2, st); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 0.2); g(3, 'txt'); g(4, ''); }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES'); out.push(...W.lines); g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
