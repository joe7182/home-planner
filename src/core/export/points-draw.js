// Phase 7 drawings of the electrical points, as plain SVG strings in metres (pure: the screen, the printed report and
// the tests use the same markup). Three outputs:
//   pointsPlanSvg   one floor: walls, doors and windows, the proposed furniture, every point with its symbol, its short
//                   code and its offset (the distance from the reference written in the schedule)
//   elevationSvg    one wall seen from inside the room: its doors and windows, the furniture against it, every point at
//                   its height, with a dimension chain from the left corner and the height of each point
//   scheduleRows    the points schedule, room by room: type, wall, reference, offset, height, circuit, breaker
// Positions and dimensions are the model's own numbers (calc/points.js), rounded to the centimetre as stored.
// Every word comes from t(key, params) (keys pt.*). Point codes are short Latin letters in both languages (as the DXF).

import { val } from '../assumptions/registry.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (v) => (Math.round(v * 1000) / 1000).toString();
export const m2 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '–');

/** Short code of each point type (rule type), Latin in both languages. */
export const POINT_CODE = {
  light: 'L', strip: 'LED', switch: 'SW', socket: 'S', bedside: 'SB', tv: 'TV', data: 'D', counter: 'SK', fridge: 'FR', washer: 'WM',
  hood: 'HD', cooker: 'CK', shaver: 'SH', heater: 'WH', ac: 'AC', board: 'DB', wlight: 'WL', socketOut: 'SO',
};
/** Drawing groups (colour on screen and paper; the code says the type). */
export const POINT_GROUP = {
  light: 'light', strip: 'light', switch: 'light', socket: 'power', bedside: 'power', tv: 'power', counter: 'power', fridge: 'power', washer: 'power',
  hood: 'power', shaver: 'power', cooker: 'load', heater: 'load', ac: 'load', data: 'data', board: 'board', wlight: 'light',
};
const COLOUR = { light: '#b26a00', power: '#1f5fbf', load: '#b3261e', data: '#2e7d32', board: '#222' };
export const ORDER = ['board', 'switch', 'socket', 'bedside', 'tv', 'data', 'counter', 'fridge', 'washer', 'hood', 'cooker', 'shaver', 'heater', 'ac', 'wlight', 'light', 'strip'];

/** Paper scale of a drawing w × h m in a box (mm): the largest of 1:50, 1:100, 1:200 that fits, else 1:500. */
export const PAPER_SCALES = [50, 100, 200];
export function paperScale(wM, hM, box) { for (const k of PAPER_SCALES) if (wM * 1000 / k <= box.w + 1e-9 && hM * 1000 / k <= box.h + 1e-9) return k; return 500; }
/** Boxes on an A4 sheet (mm): the points plan takes a page; an elevation shares its page. */
export const BOX = { plan: { w: 180, h: 240 }, elevation: { w: 180, h: 110 } };
/** Size of a floor's points plan drawing in metres (its viewBox). */
export function planExtent(floor, pad = 0.8) {
  const xs = floor.rooms.flatMap((r) => r.poly.map((q) => q[0])), ys = floor.rooms.flatMap((r) => r.poly.map((q) => q[1]));
  return xs.length ? { w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad } : null;
}

/**
 * The conventions behind the counts and keep-away distances of the points (Phase 7b), as sentences with the values
 * in use (the project's own where it changed them): lights, sockets in sitting rooms, AC keep-away, kitchen circuits,
 * stacking. Design rules of this tool, not code requirements.
 */
export function rulesList(ov, t) {
  const v = (k) => val(k, ov || {}); const G = v('elec.socketGap'); const K = v('elec.place.keepAway');
  const sep = t('elb.sep'); const kinds = v('elec.socketGap.kinds').map((k) => t('ed.kind.' + k)).join(sep);
  return [
    t('pt.rules.lights', { s: v('elec.light.maxSpacing'), cs: v('elec.light.circulation').maxSpacing, ck: v('elec.light.circulation').kinds.map((k) => t('ed.kind.' + k)).join(sep), lm: Math.round(v('elec.light.lmFitting') * v('elec.light.uf') * v('elec.light.mf')), mk: Object.keys(v('elec.light.mainKinds')).filter((k) => v('elec.light.mainKinds')[k] === true).map((k) => t('ed.kind.' + k)).join(sep) }),
    t('pt.rules.sockets', { g: G.maxGap, half: Math.round(G.maxGap / 2 * 100) / 100, kinds }),
    t('pt.rules.ac', { a: K.acFromHob, b: K.acBesideTv, c: K.acBesideBed ?? 0 }),
    t('pt.rules.kitchen', { n: v('elec.circuit.maxSockets'), area: v('elec.socketRadial.maxArea')[20] ?? '–' }),
    t('pt.rules.stack'),
  ];
}

/**
 * Whether the straight line from a to b stays inside the given outlines (polygons [[x, y]], metres): every point along it,
 * every 5 cm, lies inside one of them or within `tol` m of one's edge (points on a wall sit a little inside or outside
 * it). A switch line drawn only where this holds never crosses another space.
 */
export function lineInRooms(polys, a, b, tol = 0.12) {
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const near = (P, x, y) => P.some((q, i) => { const r = P[(i + 1) % P.length]; const dx = r[0] - q[0], dy = r[1] - q[1]; const L2 = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / L2)); return Math.hypot(x - q[0] - t * dx, y - q[1] - t * dy) <= tol; });
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const k = Math.max(1, Math.ceil(L / 0.05));
  for (let i = 0; i <= k; i++) { const x = a[0] + (b[0] - a[0]) * i / k, y = a[1] + (b[1] - a[1]) * i / k; if (!polys.some((P) => inside(P, x, y) || near(P, x, y))) return false; }
  return true;
}

const ruleOf = (p) => p.rule || (p.type === 'socket' ? (p.label || 'socket') : p.type === 'oven' ? 'cooker' : p.type);
/** Wall points of a floor result (the board included), in schedule order. */
export function wallPoints(F) {
  const pts = (F.points || []).filter((p) => p.face && p.type !== 'light' && p.type !== 'strip');
  if (F.board && F.board.face) pts.unshift({ ...F.board, type: 'board', rule: 'board', room: F.board.room, roomId: F.board.roomId });
  return pts;
}
const facePoint = (f, o) => [f.left[0] + f.u[0] * o, f.left[1] + f.u[1] * o];
const off = (p, v, d) => [p[0] + v[0] * d, p[1] + v[1] * d];
const ptsAttr = (list) => list.map((q) => n(q[0]) + ',' + n(q[1])).join(' ');

/** Outline of a furniture anchor on the plan: [a, b, c, d] (wall side first). */
export function anchorPoly(an, f) {
  const d = an.type === 'tv' ? 0.08 : an.depth; const a = facePoint(f, an.offset - an.len / 2), b = facePoint(f, an.offset + an.len / 2);
  return [a, b, off(b, f.inward, d), off(a, f.inward, d)];
}

/** Code of a point and its number in its room (SB1, SB2…): the label drawn on plans and elevations. */
export function pointLabel(p) { const c = (p.outdoor && ruleOf(p) === 'socket' ? POINT_CODE.socketOut : POINT_CODE[ruleOf(p)]) || String(ruleOf(p)).toUpperCase().slice(0, 3); const k = /(\d+)$/.exec(p.id || ''); return c + (k && ruleOf(p) !== 'board' ? k[1] : ''); }

/**
 * One floor's points plan.
 * @param floor the project floor (rooms, openings)
 * @param F the electrical floor result (points, board, faces, furniture)
 * @param o {t, sel: point id | null, selAnchor: key | null, pad (m), roomNames: true, k: symbol and text size factor (1 = sized for 1:50 paper),
 *   (Phase 4 drawing set) show(p) → false leaves a light or wall point out (the board is always drawn), furniture: false
 *   leaves the furniture out, tag(p) → text written beside a wall point (its circuit), at: a Map filled with id → [x, y]
 *   of each drawn symbol's centre (for the switch lines)}
 */
export function pointsPlanSvg(floor, F, o = {}) {
  const t = o.t || ((k) => k); const pad = o.pad ?? 0.8; const K = o.k || 1; const show = o.show || (() => true); const at = o.at || null;
  const xs = floor.rooms.flatMap((r) => r.poly.map((q) => q[0])), ys = floor.rooms.flatMap((r) => r.poly.map((q) => q[1]));
  if (!xs.length) return '';
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - Math.min(...xs) + 2 * pad, h = Math.max(...ys) - Math.min(...ys) + 2 * pad;
  let s = '';
  // rooms and their outlines as walls
  for (const r of floor.rooms) {
    const out = r.type === 'open' || r.type === 'terrace' || r.type === 'void' || r.type === 'shaft';
    s += `<polygon points="${ptsAttr(r.poly)}" fill="${out ? '#f4f4f1' : '#fff'}" stroke="#555" stroke-width="${r.partOf != null ? 0.02 : 0.1}" stroke-linejoin="miter"/>`;
  }
  // openings (once each): a white gap over the wall, a door leaf, a window's glass line
  const seen = new Set();
  for (const f of F.faces || []) for (const op of f.openings || []) {
    if (seen.has(op.id)) continue; seen.add(op.id);
    const a = facePoint(f, op.offset - op.w / 2), b = facePoint(f, op.offset + op.w / 2);
    s += `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#fff" stroke-width="0.14"/>`;
    if (op.type === 'window') s += `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#4a7fb5" stroke-width="0.03"/>`;
    if (op.type === 'door' && op.hinge != null) {
      const hg = facePoint(f, op.hinge); const dir = op.into ? f.inward : [-f.inward[0], -f.inward[1]]; const tip = off(hg, dir, op.w);
      const cl = facePoint(f, op.hinge < op.offset ? op.offset + op.w / 2 : op.offset - op.w / 2);
      s += `<line x1="${n(hg[0])}" y1="${n(hg[1])}" x2="${n(tip[0])}" y2="${n(tip[1])}" stroke="#777" stroke-width="0.02"/>`;
      s += `<path d="M${n(cl[0])} ${n(cl[1])} A${n(op.w)} ${n(op.w)} 0 0 ${sweepOf(hg, cl, tip)} ${n(tip[0])} ${n(tip[1])}" fill="none" stroke="#999" stroke-width="0.012" stroke-dasharray="0.05 0.04"/>`;
    }
  }
  // room names (small, centre of the outline's box); with o.avoid (the drawing set) they are written last, in a clear
  // spot inside the room, on a white halo
  const avoid = !!o.avoid; const occ = []; // boxes [x0, y0, x1, y1] (m) already taken by a symbol or a word
  const hit = (b) => occ.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  const textBox = (x, y, str, fs, anchor = 'middle') => { const wd = String(str).length * fs * 0.56; const x0 = anchor === 'middle' ? x - wd / 2 : x; return [x0, y - fs * 0.8, x0 + wd, y + fs * 0.25]; };
  if (o.roomNames !== false && !avoid) for (const r of floor.rooms) {
    if (r.partOf != null || !r.name) continue; const rx = r.poly.map((q) => q[0]), ry = r.poly.map((q) => q[1]);
    s += `<text x="${n((Math.min(...rx) + Math.max(...rx)) / 2)}" y="${n((Math.min(...ry) + Math.max(...ry)) / 2)}" font-size="${n(0.15 * K)}" text-anchor="middle" fill="#888">${esc(r.name)}</text>`;
  }
  // furniture the tool proposed (dashed), the selected one in bold
  const faceBy = new Map((F.faces || []).map((f) => [f.key, f]));
  for (const an of o.furniture === false ? [] : F.furniture || []) {
    const f = faceBy.get(an.face); if (!f) continue; const q = anchorPoly(an, f); const sel = o.selAnchor === an.key;
    const c = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
    s += `<g class="pt-furn" data-anchor="${esc(an.key)}"><polygon points="${ptsAttr(q)}" fill="${sel ? '#fff6d6' : 'none'}" stroke="#8a8a8a" stroke-width="${sel ? 0.04 : 0.02}" stroke-dasharray="0.08 0.05"/>`
      + `<text x="${n(c[0])}" y="${n(c[1] + 0.04 * K)}" font-size="${n(0.1 * K)}" text-anchor="middle" fill="#8a8a8a">${esc(t('pt.furn.' + an.type))}</text></g>`;
  }
  // lights (ceiling)
  for (const p of F.points || []) {
    if (p.type !== 'light' || !show(p)) continue; if (at) at.set(p.id, [p.x, p.y]); occ.push([p.x - 0.09 * K, p.y - 0.09 * K, p.x + 0.09 * K, p.y + 0.09 * K]);
    s += `<g class="pt-pt pt-g-light" data-pt="${esc(p.id || '')}"><circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(0.07 * K)}" fill="#fff" stroke="${COLOUR.light}" stroke-width="${n(0.012 * K)}"/>`
      + `<path d="M${n(p.x - 0.05 * K)} ${n(p.y - 0.05 * K)}L${n(p.x + 0.05 * K)} ${n(p.y + 0.05 * K)}M${n(p.x + 0.05 * K)} ${n(p.y - 0.05 * K)}L${n(p.x - 0.05 * K)} ${n(p.y + 0.05 * K)}" stroke="${COLOUR.light}" stroke-width="${n(0.01 * K)}"/></g>`;
  }
  // wall points: symbol, code, offset from the reference
  // points close together on one wall (one above the other) are drawn in lanes, each further into the room
  const R0 = 0.09 * K; const step = 2 * R0 + 0.12 * K; const lanes = new Map(); const laneOf = new Map(); // (no mark is written on the results)
  const wallPts = wallPoints(F).filter((p) => ruleOf(p) === 'board' || show(p));
  for (const p of [...wallPts].sort((a, b) => (a.face < b.face ? -1 : a.face > b.face ? 1 : a.offset - b.offset || a.z - b.z))) {
    if (ruleOf(p) === 'board') continue; const L = lanes.get(p.face) || []; lanes.set(p.face, L);
    let k = 0; while (L.some((q) => q.k === k && Math.abs(q.o - p.offset) < 2.3 * R0)) k++; L.push({ k, o: p.offset }); laneOf.set(p.id, k);
  }
  const geo = [];
  for (const p of wallPts) {
    const f = faceBy.get(p.face); if (!f) continue; const rule = ruleOf(p);
    const lane = laneOf.get(p.id) || 0;
    const wallP = facePoint(f, p.offset); // the offset figure sits past the circle, into the room: on a wall drawn upright the figure's width is along that
    // direction, so the lanes there are wider
    const across = Math.abs(f.inward[0]) > 0.7 ? 0.2 * K : 0.07 * K; const st = 2 * R0 + 0.04 * K + across;
    const c = off(wallP, f.inward, rule === 'board' ? 0.1 : 0.06 + R0 + lane * st); const tx = off(wallP, f.inward, rule === 'board' ? 0.3 + 0.08 * K : 0.06 + 2 * R0 + 0.02 * K + across / 2 + lane * st);
    geo.push({ p, f, rule, wallP, c, tx });
    occ.push([c[0] - R0, c[1] - R0, c[0] + R0, c[1] + R0]);
    if (p.ref && p.ref.d != null && rule !== 'board') occ.push(textBox(tx[0], tx[1] + 0.025 * K, m2(p.ref.d), 0.07 * K));
  }
  for (const { p, f, rule, wallP, c, tx } of geo) {
    const col = COLOUR[POINT_GROUP[rule] || 'power']; const sel = o.sel === p.id;
    const bad = (p.checks || []).length > 0;
    let g = `<line x1="${n(wallP[0])}" y1="${n(wallP[1])}" x2="${n(c[0])}" y2="${n(c[1])}" stroke="${col}" stroke-width="0.015"/>`;
    if (rule === 'board') { const a = off(facePoint(f, p.offset - 0.2), f.inward, 0.02), b = off(facePoint(f, p.offset + 0.2), f.inward, 0.02); g = `<polygon points="${ptsAttr([a, b, off(b, f.inward, 0.16), off(a, f.inward, 0.16)])}" fill="#222"/>`; }
    else g += `<circle cx="${n(c[0])}" cy="${n(c[1])}" r="${n(sel ? R0 * 1.25 : R0)}" fill="${bad ? '#fde7e5' : '#fff'}" stroke="${bad ? '#b3261e' : col}" stroke-width="${n((sel ? 0.02 : 0.011) * K)}"/>`;
    g += `<text x="${n(c[0])}" y="${n(c[1] + 0.022 * K)}" font-size="${n(0.065 * K)}" text-anchor="middle" fill="${rule === 'board' ? '#fff' : col}" font-family="Arial, sans-serif">${esc(pointLabel(p))}</text>`;
    if (p.ref && p.ref.d != null) g += `<text x="${n(tx[0])}" y="${n(tx[1] + 0.025 * K)}" font-size="${n(0.07 * K)}" text-anchor="middle" fill="#333" font-family="Arial, sans-serif" direction="ltr">${esc(m2(p.ref.d))}</text>`;
    const tag = o.tag && rule !== 'board' ? o.tag(p) : ''; // the circuit, beside the symbol on the side away from the offset figure
    if (tag) {
      // beside the symbol on the side away from the offset figure; with o.avoid, the first of eight spots round the symbol
      // that is clear of the other symbols and words
      let tg = off(c, f.u, -(R0 + 0.1 * K));
      if (avoid) {
        const fs = 0.065 * K; const u = f.u, v = f.inward; const hw = String(tag).length * fs * 0.28; // half the word's width
        const dirs = [[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [0, -1], [-1, -1], [1, -1]].map(([a, b]) => { const x = a * u[0] + b * v[0], y = a * u[1] + b * v[1]; const L = Math.hypot(x, y) || 1; return [x / L, y / L]; });
        // the word runs along x: away from the symbol by its half width sideways, by its height up or down
        const spot = dirs.map((dd) => [c[0] + dd[0] * (R0 + 0.03 * K + hw), c[1] + dd[1] * (R0 + 0.03 * K + fs * 0.6)]).find((q) => !hit(textBox(q[0], q[1] + 0.022 * K, tag, fs)));
        if (spot) tg = spot; occ.push(textBox(tg[0], tg[1] + 0.022 * K, tag, fs));
      }
      g += `<text x="${n(tg[0])}" y="${n(tg[1] + 0.022 * K)}" font-size="${n(0.065 * K)}" text-anchor="middle" fill="#000" font-weight="700" font-family="Arial, sans-serif" direction="ltr"${avoid ? ` stroke="#fff" stroke-width="${n(0.02 * K)}" paint-order="stroke"` : ''} class="pt-tag">${esc(tag)}</text>`;
    }
    if (at) at.set(p.id, c);
    s += `<g class="pt-pt pt-g-${POINT_GROUP[rule] || 'power'}${sel ? ' pt-sel' : ''}${bad ? ' pt-bad' : ''}" data-pt="${esc(p.id || '')}" data-face="${esc(p.face)}">${g}</g>`;
  }
  if (avoid && o.roomNames !== false) for (const r of floor.rooms) {
    if (r.partOf != null || !r.name) continue;
    const others = floor.rooms.filter((q) => q !== r && q.partOf !== r.id && q.type !== 'void').map((q) => q.poly);
    const fs = 0.15 * K; const free = (x, y) => !others.some((P) => inPolyXY(P, x, y));
    const at2 = nameSpot(r, fs, (b) => !hit(b) && free((b[0] + b[2]) / 2, (b[1] + b[3]) / 2), textBox, free);
    occ.push(textBox(at2[0], at2[1], r.name, fs));
    // a room too narrow for its name (a strip of balcony): the name turns to run along it
    const rot = at2[2] ? ` transform="rotate(-90 ${n(at2[0])} ${n(at2[1] - fs * 0.3)})"` : '';
    s += `<text${rot} x="${n(at2[0])}" y="${n(at2[1])}" font-size="${n(fs)}" text-anchor="middle" fill="#666" stroke="#fff" stroke-width="${n(0.05 * K)}" paint-order="stroke" stroke-linejoin="round" class="pt-room">${esc(r.name)}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x0)} ${n(y0)} ${n(w)} ${n(h)}" class="pt-plan" role="img" aria-label="${esc(t('pt.planAria', { floor: floor.name || '' }))}">${s}</svg>`;
}
/** Where a room's name goes: the spot nearest the middle of its outline's box, on a grid of spots inside the outline,
 *  where the whole word fits inside the room and is clear (ok(box)); the middle when none is. */
function inPolyXY(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function nameSpot(r, fs, ok, textBox, free = () => true) {
  const P = r.poly; const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const mid = [(x0 + x1) / 2, (y0 + y1) / 2 + fs * 0.3];
  const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const step = Math.max(0.1, fs * 0.8); const spots = [];
  for (let y = y0 + fs; y <= y1 - fs * 0.3; y += step) for (let x = x0 + step / 2; x <= x1; x += step) spots.push([x, y]);
  spots.sort((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) - Math.hypot(b[0] - mid[0], b[1] - mid[1]));
  for (const q of spots) { const b = textBox(q[0], q[1], r.name, fs); if (inside(b[0], b[1]) && inside(b[2], b[1]) && inside(b[0], b[3]) && inside(b[2], b[3]) && ok(b)) return q; }
  // no room for it across: along the room (turned a quarter), its middle inside the room and in no other room
  const wd = String(r.name).length * fs * 0.56;
  const along = spots.filter((q) => { const c = [q[0], q[1] - fs * 0.3]; return inside(c[0], c[1] - wd / 2) && inside(c[0], c[1] + wd / 2) && inside(c[0] - fs / 2, c[1]) && inside(c[0] + fs / 2, c[1]) && free(c[0], c[1]); });
  const clear = along.find((q) => { const c = [q[0], q[1] - fs * 0.3]; return ok([c[0] - fs * 0.55, c[1] - wd / 2, c[0] + fs * 0.45, c[1] + wd / 2]); });
  if (clear || along[0]) return [...(clear || along[0]), true];
  return spots.find((q) => free(q[0], q[1])) || mid;
}
function sweepOf(c, a, b) { const v1 = [a[0] - c[0], a[1] - c[1]], v2 = [b[0] - c[0], b[1] - c[1]]; return v1[0] * v2[1] - v1[1] * v2[0] > 0 ? 1 : 0; }

/**
 * Elevation of one wall face as seen from inside its room: x along the face from its left corner, z up.
 * @param face {key, label, len, openings}
 * @param F the electrical floor result (points, board, furniture)
 * @param H wall height (m)
 * @param o {t, sel, zones: {zoneH} (bath), title}
 */
export function elevationSvg(face, F, H, o = {}) {
  const t = o.t || ((k) => k); const K = o.k || 1; const L = face.len; const pts = wallPoints(F).filter((p) => p.face === face.key).sort((a, b) => a.offset - b.offset || a.z - b.z);
  const dimRows = pts.length; const below = (0.35 + dimRows * 0.2) * K; const padX = 0.45 * K, top = (o.bare ? 0.2 : 0.45) * K; // bare: no title or note inside (the printed caption has them)
  const W = L + 2 * padX, Ht = H + top + below; const Y = (z) => top + (H - z); // svg y of a height
  let s = `<rect x="${n(padX)}" y="${n(Y(H))}" width="${n(L)}" height="${n(H)}" fill="#fafaf7" stroke="#444" stroke-width="${n(0.03 * K)}"/>`;
  s += `<line x1="${n(padX - 0.2)}" y1="${n(Y(0))}" x2="${n(padX + L + 0.2)}" y2="${n(Y(0))}" stroke="#444" stroke-width="${n(0.03 * K)}"/>`;
  for (const op of face.openings || []) {
    const x = padX + op.offset - op.w / 2;
    s += `<rect x="${n(x)}" y="${n(Y(op.sill + op.h))}" width="${n(op.w)}" height="${n(op.h)}" fill="${op.type === 'window' ? '#e3eef8' : '#fff'}" stroke="#666" stroke-width="${n(0.02 * K)}"/>`;
    if (op.type === 'door' && op.hinge != null) { const hx = padX + op.hinge, lx = padX + (op.hinge < op.offset ? op.offset + op.w / 2 : op.offset - op.w / 2); s += `<path d="M${n(lx)} ${n(Y(0))}L${n(hx)} ${n(Y(op.h / 2))}L${n(lx)} ${n(Y(op.h))}" fill="none" stroke="#aaa" stroke-width="${n(0.012 * K)}"/>`; }
  }
  const FH = { bed: 1.0, wardrobe: 2.2, worktop: 0.9, tv: null, shower: 0.1 };
  for (const an of (F.furniture || []).filter((a) => a.face === face.key)) {
    const x = padX + an.offset - an.len / 2;
    const [z0, z1] = an.type === 'tv' ? [1.1 - 0.35, 1.1 + 0.35] : [0, FH[an.type] ?? 0.5];
    s += `<rect x="${n(x)}" y="${n(Y(z1))}" width="${n(an.len)}" height="${n(z1 - z0)}" fill="none" stroke="#8a8a8a" stroke-width="${n(0.015 * K)}" stroke-dasharray="${n(0.06 * K)} ${n(0.04 * K)}"/>`;
    s += `<text x="${n(x + an.len / 2)}" y="${n(Y((z0 + z1) / 2) + 0.05 * K)}" font-size="${n(0.13 * K)}" text-anchor="middle" fill="#8a8a8a">${esc(t('pt.furn.' + an.type))}</text>`;
    if (an.type === 'shower' && o.zones) s += `<rect x="${n(x)}" y="${n(Y(o.zones.zoneH))}" width="${n(an.len)}" height="${n(o.zones.zoneH)}" fill="#d9ecff" fill-opacity="0.45" stroke="#4a7fb5" stroke-width="${n(0.012 * K)}"/><text x="${n(x + an.len / 2)}" y="${n(Y(o.zones.zoneH) + 0.18 * K)}" font-size="${n(0.12 * K)}" text-anchor="middle" fill="#4a7fb5">${esc(t('pt.zone1'))}</text>`;
  }
  pts.forEach((p, i) => {
    const rule = ruleOf(p); const col = COLOUR[POINT_GROUP[rule] || 'power']; const x = padX + p.offset; const y = Y(p.z); const sel = o.sel === p.id; const bad = (p.checks || []).length > 0;
    // the height goes left of the plate when another point near the same height sits just to its right (TV and data)
    const hLeft = pts.some((q) => q !== p && q.offset > p.offset && q.offset - p.offset < 0.45 * K && Math.abs(q.z - p.z) < 0.15 * K);
    const hw = rule === 'board' ? 0.2 : Math.max(0.05, 0.035 * K), hh = rule === 'board' ? 0.25 : Math.max(0.05, 0.035 * K); // plates at real size, never under ~0.7 mm on paper
    s += `<g class="pt-pt${sel ? ' pt-sel' : ''}${bad ? ' pt-bad' : ''}" data-pt="${esc(p.id || '')}"><rect x="${n(x - hw)}" y="${n(y - hh)}" width="${n(2 * hw)}" height="${n(2 * hh)}" fill="${rule === 'board' ? '#222' : bad ? '#fde7e5' : '#fff'}" stroke="${bad ? '#b3261e' : col}" stroke-width="${n((sel ? 0.03 : 0.018) * K)}"/>`
      + `<text x="${n(x)}" y="${n(y - hh - 0.05 * K)}" font-size="${n(0.11 * K)}" text-anchor="middle" fill="${col}" font-family="Arial, sans-serif">${esc(pointLabel(p))}</text>`
      // height: a thin line from the floor, the value beside the point
      + `<line x1="${n(x)}" y1="${n(Y(0))}" x2="${n(x)}" y2="${n(y + hh)}" stroke="${col}" stroke-width="${n(0.006 * K)}" stroke-dasharray="${n(0.03 * K)} ${n(0.03 * K)}"/>`
      + `${hLeft ? `<text x="${n(x - hw - 0.03 * K)}" y="${n(y + 0.035 * K)}" font-size="${n(0.1 * K)}" fill="#333" font-family="Arial, sans-serif" direction="ltr" text-anchor="end">h ${esc(m2(p.z))}</text>` : `<text x="${n(x + hw + 0.03 * K)}" y="${n(y + 0.035 * K)}" font-size="${n(0.1 * K)}" fill="#333" font-family="Arial, sans-serif" direction="ltr">h ${esc(m2(p.z))}</text>`}`;
    // offset from the left corner: one dimension row per point under the floor line
    const yd = Y(0) + (0.3 + i * 0.2) * K;
    s += `<line x1="${n(padX)}" y1="${n(yd)}" x2="${n(x)}" y2="${n(yd)}" stroke="#333" stroke-width="${n(0.008 * K)}"/><line x1="${n(padX)}" y1="${n(yd - 0.04 * K)}" x2="${n(padX)}" y2="${n(yd + 0.04 * K)}" stroke="#333" stroke-width="${n(0.008 * K)}"/><line x1="${n(x)}" y1="${n(yd - 0.04 * K)}" x2="${n(x)}" y2="${n(yd + 0.04 * K)}" stroke="#333" stroke-width="${n(0.008 * K)}"/>`
      + `<text x="${n(x + 0.04 * K)}" y="${n(yd + 0.035 * K)}" font-size="${n(0.1 * K)}" fill="#333" font-family="Arial, sans-serif" direction="ltr">${esc(pointLabel(p))} ${esc(m2(p.offset))}</text></g>`;
  });
  if (!o.bare) s += `<text x="${n(padX)}" y="${n(0.28 * K)}" font-size="${n(0.16 * K)}" fill="#222">${esc(o.title || t('pt.wallTitle', { wall: t('pt.wall.' + face.label.replace(/\d+$/, '')) + face.label.replace(/^\D+/, ''), len: m2(L) }))}</text>`;
  if (!o.bare) s += `<text x="${n(padX)}" y="${n(Y(0) + 0.18 * K)}" font-size="${n(0.1 * K)}" fill="#666">${esc(t('pt.fromLeft'))}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(Ht)}" class="pt-elev" data-face="${esc(face.key)}" role="img" aria-label="${esc(t('pt.elevAria', { wall: face.label }))}">${s}</svg>`;
}

/** Words of a wall label: N → «north wall», N2 → «north wall 2». */
export function wallWords(label, t) { const side = String(label || '').replace(/\d+$/, ''); const k = String(label || '').slice(side.length); return t('pt.wall.' + side) + (k ? ' ' + k : ''); }
/** Words of a point's reference: «from the left corner», «from door frame (right edge)». */
export function refWords(ref, t) {
  if (!ref) return '';
  if (ref.kind === 'corner') return t(ref.latch ? (ref.end === 'L' ? 'pt.ref.latchCornerL' : 'pt.ref.latchCornerR') : (ref.end === 'L' ? 'pt.ref.cornerL' : 'pt.ref.cornerR'));
  if (ref.kind === 'ceiling') return t('pt.ref.ceiling');
  return t(ref.latch ? 'pt.ref.latch' : ref.kind === 'door' ? (ref.edge === 'L' ? 'pt.ref.doorL' : 'pt.ref.doorR') : (ref.edge === 'L' ? 'pt.ref.openL' : 'pt.ref.openR'));
}

/**
 * The points schedule of the whole house: [{floor, fi, room, roomId, rows: [{id, label, rule, type, wall, ref, d, offset, z, circuit, breaker, by, checks}]}].
 * Lights are one row per room (count and the rule that gave it, ceiling, their circuit); each LED strip one row.
 * @param E generateElectrical output (v3)
 */
export function scheduleRows(E, t) {
  const out = [];
  E.floors.forEach((F, fi) => {
    const inB = new Map((F.circuits || []).map((c) => [c.id, c.In]));
    const byRoom = new Map(); const room = (id, name) => { if (!byRoom.has(id)) byRoom.set(id, { floor: F.name, fi, room: name, roomId: id, rows: [] }); return byRoom.get(id); };
    const ord = (p) => { const i = ORDER.indexOf(ruleOf(p)); return i < 0 ? 99 : i; };
    const airR = new Set((F.rooms || []).filter((r) => r.air).map((r) => r.id)); // open-air spaces: weatherproof outdoor sockets
    for (const p of wallPoints(F).sort((a, b) => ord(a) - ord(b))) {
      const rule = ruleOf(p);
      room(p.roomId, p.room).rows.push({
        id: p.id, label: pointLabel(p), rule, type: t('pt.type.' + (rule === 'socket' && airR.has(p.roomId) ? 'socketOut' : rule)), wall: p.wall, wallWords: wallWords(p.wall, t), ref: refWords(p.ref, t), d: p.ref ? p.ref.d : null,
        offset: p.offset, z: rule === 'board' ? p.z : p.z, circuit: rule === 'board' ? t('pt.board.main') : (p.circuit || (rule === 'data' ? t('pt.noCircuit') : '–')),
        breaker: rule === 'board' ? (F.mainIn ?? null) : (p.circuit ? inB.get(p.circuit) ?? null : null), by: p.user ? t('pt.by.user') : t('pt.by.rule'), user: !!p.user,
        checks: (p.checks || []).map((v) => t('pt.rule.' + v)).join(t('elb.sep')),
      });
    }
    // lights: one row per room, with the rule that gave their number; then each LED strip (cove or under the wall
    // cabinets), so a room lit by its cove alone still has its row (Phase 7b)
    const roomOf = new Map((F.rooms || []).map((r) => [r.id, r]));
    const lightCircuit = (id) => (F.circuits || []).find((x) => x.type === 'lighting' && x.roomIds.includes(id));
    const why = (r) => {
      const L = r && r.lightRule; if (!L || L.by === 'line') return '';
      const w = L.by === 'spacing' ? t('pt.why.spacing', { s: L.maxSpacing, lm: L.nLumen }) : t('pt.why.lumen', { lux: r.lux, s: L.maxSpacing });
      return L.mainLight ? t('pt.why.main', { rest: w }) : w; // a habitable room's main light beside its strip (elec.light.mainKinds)
    };
    const lights = new Map(); for (const p of F.points || []) if (p.type === 'light') { const k = p.roomId; if (!lights.has(k)) lights.set(k, { n: 0, p }); lights.get(k).n++; }
    for (const [id, { n: k, p }] of lights) {
      const c = lightCircuit(id); const w = why(roomOf.get(id));
      room(id, p.room).rows.push({ id: `${F.id}/${id}/lights`, label: 'L', rule: 'light', type: t('pt.lights', { n: k }) + (w ? ` (${w})` : ''), wall: '', wallWords: t('pt.ceiling'), ref: t('pt.ref.ceiling'), d: null,
        offset: null, z: p.z, circuit: c ? c.id : '–', breaker: c ? c.In : null, by: t('pt.by.rule'), user: false, checks: '' });
    }
    for (const p of F.points || []) {
      if (p.type !== 'strip') continue; const c = lightCircuit(p.roomId);
      room(p.roomId, p.room).rows.push({ id: `${F.id}/${p.roomId}/${p.task ? 'task' : 'strip'}`, label: 'LED', rule: 'strip', type: t(p.task ? 'pt.strip.task' : 'pt.strip.cove', { m: p.m }), wall: '',
        wallWords: t(p.task ? 'pt.strip.taskWhere' : 'pt.ceiling'), ref: t(p.task ? 'pt.strip.taskRef' : 'pt.strip.coveRef'), d: null, offset: null, z: p.z, circuit: c ? c.id : '–', breaker: c ? c.In : null,
        by: t('pt.by.rule'), user: false, checks: '' });
    }
    for (const r of byRoom.values()) out.push(r);
  });
  return out;
}
