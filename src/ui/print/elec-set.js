// The electrical drawing set (Phase 4 of the model and drawings round): one HTML document the browser prints, or saves as
// one PDF. Sheets, in order:
//   E-001 cover: what the set is, how exact each part is, what it does not cover, the sheet index
//   E-002 legend: every symbol, code and line, in Arabic and English, and the switch convention
//   per floor: E-1nn lighting and switches (a line from each switch to each light it works in the same room; a tag with
//     the switch and its room beside lights worked from another room), E-2nn power (sockets and loads, each tagged with
//     its circuit), E-3nn cable routes, indicative: per floor one sheet each for the lighting, the socket and the fixed-load
//     circuits (each circuit from its points to the board, parallel runs side by side at an even spacing)
//   E-401 board and circuit schedule, E-402 single-line diagram
//   E-5nn room sheets (A3): the room's own plan (its lights, switch lines, points and circuits) and each wall that carries
//     points (elevation) beside the room's points schedule
// Plans are A3 (landscape, or portrait for a plan deeper than wide when that gives a larger scale; see planPaper) at a true scale (the largest of 1:50, 1:75, 1:100, 1:200 that fits; room plans also 1:25) with a
// 5 m scale bar; the cover, legend and board schedule A4. Words on the plans are kept clear of the symbols (o.avoid).
// Every sheet: project, date, sheet number and title at the top, "sheet N of M" and the preliminary line in both
// languages at the bottom (page margin boxes). Held parts (earthing, fault level, disconnection times) are not on the
// sheets; the cover says so in one line.
//
// Loaded on first use (its own bundle, window.HPSET, like the 3D view): it imports nothing. The app hands it the core
// functions in `kit` and the words in `input.w` (this set's language) and `input.wl(key, params, lang)` (any language).
//
//   elecSetHtml(input, kit) → { html, sheets: [{ id, kind, size, title, floor?, room? }] }

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NUM = '(?:[A-Za-z]+[-.]?)?[+−-]?\\d[\\dA-Za-z,.:/²-]*(?:\\s?%)?';
const NUM_RE = new RegExp(`${NUM}(?:\\s?[–×=]\\s?${NUM})*`, 'g');
const txt = (s) => esc(s).replace(NUM_RE, (m) => `<span class="es-n" dir="ltr">${m}</span>`);
const isoNums = (s) => String(s ?? '').replace(NUM_RE, (m) => '⁦' + m + '⁩');
const cssStr = (s) => '"' + String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ').replace(/</g, '\\3C ') + '"';
const n3 = (v) => String(Math.round(v * 1000) / 1000);
/** Text for an SVG <text> inside a left-to-right drawing: Arabic isolated right-to-left (RLI … PDI) with its numbers
 *  isolated left-to-right, so the words keep their order. */
const bi = (s) => (/[\u0600-\u06FF]/.test(String(s ?? '')) ? '\u2067' + isoNums(s) + '\u2069' : String(s ?? ''));

/** Paper (mm, inside the margins) and the box a plan may take on it. */
export const PAPER = { a3: { w: 400, h: 277 }, a3p: { w: 277, h: 400 }, a4: { w: 190, h: 277 } };
export const PLAN_BOX = { w: 300, h: 268 };
// A3 portrait: the plan at the left edge, the notes and circuit list in a column of at least 95 mm beside it
export const PLAN_BOX_P = { w: 178, h: 391 };
export const planBox = (size) => (size === 'a3p' ? PLAN_BOX_P : PLAN_BOX);
export const isA3 = (size) => size === 'a3' || size === 'a3p';
export const ROOM_BOX = { w: 200, h: 190 };
export const SCALES = [25, 50, 75, 100, 200]; // standard drawing scales, largest first
export const PLAN_SCALES = [50, 75, 100, 200];
export const BAR_M = 5;
export const PLAN_PAD = 0.4; // m of paper round a floor plan
const ROOM_COLS = { l: 205, r: 189, gap: 6 }; // mm: a room sheet's two columns
/** The route sheets of a floor: lighting, sockets (the general, kitchen and washer radials), fixed loads. */
export const ROUTE_GROUPS = ['light', 'sockets', 'fixed'];
export const routeGroupOf = (c) => (c.type === 'lighting' ? 'light' : ['sockets', 'kitchen-sockets', 'washer'].includes(c.type) ? 'sockets' : 'fixed');
// colours: the paper palette (ELEC_PAPER in src/ui/theme/paper.js), handed in by the kit; set when a set is made
let C = null;
const RC = (i) => C.routes[i % C.routes.length]; // a circuit's route colour

export function chooseScale(wM, hM, box, list = SCALES) { for (const k of list) if (wM * 1000 / k <= box.w + 1e-9 && hM * 1000 / k <= box.h + 1e-9) return k; return 500; }
/** The paper of a set's plan sheets (lighting, power, routes), one for the whole set so it reads as one: A3 portrait
 *  when every floor's plan is deeper than wide and portrait gives no floor a smaller scale and at least one a larger
 *  scale; else A3 landscape. `exts`: each floor's plan extent in metres, {w, h}. */
export function planPaper(exts) {
  if (!exts.length || !exts.every((e) => e.h > e.w)) return 'a3';
  const L = exts.map((e) => chooseScale(e.w, e.h, PLAN_BOX, PLAN_SCALES)), P = exts.map((e) => chooseScale(e.w, e.h, PLAN_BOX_P, PLAN_SCALES));
  return P.every((p, i) => p <= L[i]) && P.some((p, i) => p < L[i]) ? 'a3p' : 'a3';
}
/** Shelf packing (mm): items [{w, h}] in order into the bins [{w, h}] one after the other; the bin of each item, or null
 *  when they do not all fit. */
export function packInto(items, bins, gap = 3) {
  const out = []; let b = 0, rowW = 0, rowH = 0, usedH = 0;
  for (const it of items) {
    for (;;) {
      if (b >= bins.length) return null; const B = bins[b];
      if (it.w > B.w) { b++; rowW = rowH = usedH = 0; continue; }
      if (rowW && rowW + gap + it.w <= B.w && usedH + Math.max(rowH, it.h) <= B.h) { rowW += gap + it.w; rowH = Math.max(rowH, it.h); break; }
      const top = usedH + (rowW ? rowH + gap : 0);
      if (top + it.h <= B.h) { usedH = top; rowW = it.w; rowH = it.h; break; }
      b++; rowW = rowH = usedH = 0;
    }
    out.push(b);
  }
  return out;
}
function viewBoxOf(svg) {
  const m = /<svg\b[^>]*\bviewBox="([-\d.eE]+) ([-\d.eE]+) ([-\d.eE]+) ([-\d.eE]+)"/.exec(svg);
  return m ? { x: +m[1], y: +m[2], w: +m[3], h: +m[4] } : null;
}
/** The root <svg> sized in mm at a paper scale, optionally looking at another part of the drawing (viewBox), with
 *  extra drawing (overlay, in metres) on top. */
function onPaper(svg, scale, overlay = '', vb = null) {
  const box = vb || viewBoxOf(svg); if (!box) return '';
  const w = box.w * 1000 / scale, h = box.h * 1000 / scale;
  // one class attribute (a second one is dropped by the browser): the drawing's own class and es-svg
  const open = svg.replace(/<svg\b([^>]*)>/, (all, attrs) => { const cls = (/\sclass="([^"]*)"/.exec(attrs) || [])[1];
    return `<svg${attrs.replace(/\s(viewBox|class|width|height)="[^"]*"/g, '')} viewBox="${n3(box.x)} ${n3(box.y)} ${n3(box.w)} ${n3(box.h)}" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm" class="${cls ? cls + ' ' : ''}es-svg" data-scale="${scale}">`; })
    .replace(/<\/svg>\s*$/, '');
  // the overlay (switch lines, routes) goes under the room names (drawn last), so the names stay readable on their halo
  const names = /(?:<text\b[^>]*class="pt-room"[^>]*>[^<]*<\/text>)+$/.exec(open);
  return (names ? open.slice(0, names.index) + overlay + names[0] : open + overlay) + '</svg>';
}
function scaleBar(scale, w) {
  const len = BAR_M * 1000 / scale; let seg = '';
  for (let i = 0; i < BAR_M; i++) seg += `<rect x="${i}" y="0" width="1" height="0.3" fill="${i % 2 ? C.paper : C.ink}" stroke="${C.ink}" stroke-width="0.02"/>`;
  return `<div class="es-scale" data-scale="${scale}"><span data-scale-text>${esc(w('es.scale'))} <span class="es-n" dir="ltr">1:${scale}</span></span>
    <span class="es-bar" data-scale-bar data-metres="${BAR_M}"><svg width="${len.toFixed(3)}mm" height="${(0.3 * len / BAR_M).toFixed(3)}mm" viewBox="0 0 ${BAR_M} 0.3" preserveAspectRatio="none">${seg}</svg>
    <span class="es-bar-lab" dir="ltr"><span>0</span><span>${BAR_M} ${esc(w('es.metre'))}</span></span></span></div>`;
}
function northArrow(deg, w) {
  const d = Number.isFinite(+deg) ? +deg : 0;
  return `<svg class="es-north" width="14mm" height="14mm" viewBox="-20 -20 40 40" role="img" aria-label="${esc(w('es.north'))}"><circle r="18" fill="none" stroke="${C.ink}" stroke-width="0.6"/>
    <g transform="rotate(${d})"><path d="M0 -15 L6 8 L0 3 L-6 8 Z" fill="${C.ink}"/><text x="0" y="14.5" text-anchor="middle" font-size="7">${esc(w('es.north'))}</text></g></svg>`;
}

// ------------------------------------------------------------------ overlays (metres, on the floor's plan drawing)
/** Lines from each switch to the lights it works, one chain per gang (switch → nearest light → next nearest …), the
 *  two-way link between paired switches of the floor, and the strips' outlines. A light gets a line only where the line
 *  from its switch stays inside the switch's own space (o.seen(sw, a, b), model metres), and each step of the chain
 *  too; any other light (another room, or across another space: the far wing of an L-shaped terrace) gets a tag with
 *  the switch instead. Every light and strip gets exactly one line ending at it (data-light) or one tag naming it. */
const TAG_NEAR = 3; // m: lights this close share one switch tag
export function switchLines(F, at, K, o = {}) {
  const only = o.only || (() => true); const tw = o.twoWayTo || (() => '');
  const rootOf = o.rootOf || ((id) => id); const swName = o.swName || ((sw) => sw.id); // a switch's tag: its code and its room
  const seen = o.seen || (() => true);
  const pts = F.points || []; const byId = new Map(pts.map((p) => [p.id, p]));
  const lights = pts.filter((p) => (p.type === 'light' || p.type === 'strip' || p.type === 'wlight') && only(p));
  const centre = (p) => (p.type === 'strip' ? [p.x + (p.cw || 0) / 2, p.y + (p.ch || 0) / 2] : at.get(p.id) || [p.x, p.y]);
  const touch = (p, from) => { if (p.type !== 'strip') return centre(p); const x = Math.max(p.x, Math.min(p.x + (p.cw || 0), from[0])), y = Math.max(p.y, Math.min(p.y + (p.ch || 0), from[1])); return [x, y]; };
  const spot = (p, from) => (p.type !== 'strip' ? [p.x, p.y] : [Math.max(p.x, Math.min(p.x + (p.cw || 0), from[0])), Math.max(p.y, Math.min(p.y + (p.ch || 0), from[1]))]); // in the model
  let s = '';
  for (const p of lights) if (p.type === 'strip') {
    const st = `fill="none" stroke="${C.light}" stroke-width="${n3(0.016 * K)}" stroke-dasharray="${n3(0.16 * K)} ${n3(0.05 * K)}" class="es-strip" data-strip="${esc(p.id)}"`;
    s += p.path ? `<polyline points="${p.path.map((q) => n3(q[0]) + ',' + n3(q[1])).join(' ')}" ${st}/>`
      : `<rect x="${n3(p.x)}" y="${n3(p.y)}" width="${n3(Math.max(0.02, p.cw || 0))}" height="${n3(Math.max(0.02, p.ch || 0))}" ${st}/>`;
  }
  const sws = pts.filter((p) => p.type === 'switch' && at.has(p.id));
  for (const sw of sws) {
    const all = lights.filter((p) => p.sw === sw.id); if (!all.length) continue;
    // lights in another room than their switch: a tag beside each group (room and gang) instead of a line across the rooms
    const mine = all.filter((p) => rootOf(p.roomId) === rootOf(sw.roomId) && seen(sw, [sw.x, sw.y], spot(p, [sw.x, sw.y])));
    const away = new Map(); for (const p of all.filter((q) => !mine.includes(q))) { const k = rootOf(p.roomId) + '|' + (p.gang || 1); if (!away.has(k)) away.set(k, []); away.get(k).push(p); }
    // one tag per cluster: lights within TAG_NEAR of each other (a ceiling grid) share it, lights farther apart (wall
    // lights round a garden) each get their own, so no light stands far from the tag that names it
    const clusters = []; for (const list0 of away.values()) {
      const gs = []; for (const p of list0) {
        const c = centre(p); const hit = gs.filter((g) => g.some((q) => { const d = centre(q); return Math.hypot(d[0] - c[0], d[1] - c[1]) <= TAG_NEAR; }));
        const g = hit.length ? hit[0] : []; if (!hit.length) gs.push(g); g.push(p);
        for (const h of hit.slice(1)) { g.push(...h); gs.splice(gs.indexOf(h), 1); }
      }
      clusters.push(...gs);
    }
    for (const list of clusters) {
      const cs = list.map(centre); const mx = cs.reduce((a, c) => a + c[0], 0) / cs.length, my = cs.reduce((a, c) => a + c[1], 0) / cs.length;
      const a = cs.reduce((m, c) => (Math.hypot(c[0] - mx, c[1] - my) < Math.hypot(m[0] - mx, m[1] - my) ? c : m), cs[0]);
      const g = list[0].gang || 1; const word = swName(sw) + ((sw.gangs || 1) > 1 ? ` (${g})` : '');
      s += `<text x="${n3(a[0])}" y="${n3(a[1] - 0.14 * K)}" font-size="${n3(0.07 * K)}" text-anchor="middle" fill="${C.light}" font-weight="700" stroke="${C.paper}" stroke-width="${n3(0.025 * K)}" paint-order="stroke" class="es-swtag" data-sw="${esc(sw.id)}" data-lights="${esc(list.map((p) => p.id).join(' '))}">${esc(bi(word))}</text>`;
    }
    const gangs = new Map(); for (const p of mine) { const g = p.gang || 1; if (!gangs.has(g)) gangs.set(g, []); gangs.get(g).push(p); }
    for (const [g, list] of [...gangs].sort((a, b) => a[0] - b[0])) {
      let cur = at.get(sw.id), curM = [sw.x, sw.y]; const left = [...list]; let first = true;
      while (left.length) {
        // the nearest light the line reaches without leaving the space; if none from here, a new line from the switch
        let bi = -1, bd = Infinity; left.forEach((p, i) => { const c = touch(p, cur); const d = Math.hypot(c[0] - cur[0], c[1] - cur[1]); if (d < bd && seen(sw, curM, spot(p, curM))) { bd = d; bi = i; } });
        if (bi < 0) { if (curM[0] === sw.x && curM[1] === sw.y) break; cur = at.get(sw.id); curM = [sw.x, sw.y]; continue; }
        const p = left.splice(bi, 1)[0]; const end = touch(p, cur); curM = spot(p, curM); const dx = end[0] - cur[0], dy = end[1] - cur[1]; const L = Math.hypot(dx, dy) || 1;
        const mid = [(cur[0] + end[0]) / 2 - dy / L * Math.min(0.6, L * 0.18), (cur[1] + end[1]) / 2 + dx / L * Math.min(0.6, L * 0.18)];
        s += `<path d="M${n3(cur[0])} ${n3(cur[1])}Q${n3(mid[0])} ${n3(mid[1])} ${n3(end[0])} ${n3(end[1])}" fill="none" stroke="${C.light}" stroke-width="${n3(0.012 * K)}" stroke-dasharray="${n3(0.06 * K)} ${n3(0.035 * K)}" data-sw="${esc(sw.id)}" data-light="${esc(p.id)}" class="es-swline"/>`;
        if (first && (sw.gangs || 1) > 1) s += `<text x="${n3(end[0] + 0.1 * K)}" y="${n3(end[1] - 0.08 * K)}" font-size="${n3(0.07 * K)}" fill="${C.light}" font-weight="700" direction="ltr" class="es-gang">${g}</text>`;
        first = false; cur = end;
      }
    }
  }
  // two-way: the pair on this floor joined by a line; a pair on another floor named beside the switch
  const done = new Set();
  for (const sw of sws) {
    if (!sw.pair || done.has(sw.id)) continue; done.add(sw.id); done.add(sw.pair);
    const other = byId.get(sw.pair); const a = at.get(sw.id);
    if (other && at.has(other.id)) {
      const b = at.get(other.id);
      s += `<line x1="${n3(a[0])}" y1="${n3(a[1])}" x2="${n3(b[0])}" y2="${n3(b[1])}" stroke="${C.ink2}" stroke-width="${n3(0.01 * K)}" stroke-dasharray="${n3(0.02 * K)} ${n3(0.03 * K)}" class="es-2w" data-pair="${esc(sw.id)} ${esc(other.id)}"/>`
        + `<text x="${n3((a[0] + b[0]) / 2)}" y="${n3((a[1] + b[1]) / 2 - 0.05 * K)}" font-size="${n3(0.07 * K)}" text-anchor="middle" fill="${C.ink2}" direction="ltr">2W</text>`;
    } else {
      done.delete(sw.pair);
      s += `<text x="${n3(a[0])}" y="${n3(a[1] - 0.16 * K)}" font-size="${n3(0.065 * K)}" text-anchor="middle" fill="${C.ink2}" class="es-2w" data-pair="${esc(sw.id)} ${esc(sw.pair)}">${esc(bi(tw(sw.pair)))}</text>`;
    }
  }
  return s;
}

/** A polyline moved sideways by d (m, to the left of its direction), its corners mitred (at most 3 d out). */
function offsetLine(r, d) {
  if (!d) return r.map((q) => [q[0], q[1]]);
  const nrm = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  return r.map((q, i) => {
    const n1 = i > 0 ? nrm(r[i - 1], q) : null, n2 = i < r.length - 1 ? nrm(q, r[i + 1]) : null;
    if (!n1 || !n2) { const m = n1 || n2; return [q[0] + m[0] * d, q[1] + m[1] * d]; }
    const mx = n1[0] + n2[0], my = n1[1] + n2[1]; const L = Math.hypot(mx, my);
    if (L < 1e-6) return [q[0] + n1[0] * d, q[1] + n1[1] * d];
    const k = Math.min(3, 1 / Math.max(1e-6, (mx * n1[0] + my * n1[1]) / L)); return [q[0] + mx / L * d * k, q[1] + my / L * d * k];
  });
}
/** Each circuit's route from the board to its points (the routes the cable lengths come from), one colour per circuit;
 *  the circuits of the drawing side by side at an even spacing (each its own lane, the same all along its route, so runs
 *  that share a wall stay apart and parallel); a drop from the route's end to each point, long-dashed where it is a cable
 *  outside the house (a point on a boundary wall or in the open); the circuit and its length (the one its cable size was
 *  worked out with) at its farthest point. o.circuits(c) picks the circuits drawn. */
export function routeLines(F, K, o = {}) {
  const only = o.only || (() => true); const pick = o.circuits || (() => true); let s = '';
  const drawn = (c) => (F.points || []).filter((p) => p.circuit === c.id && p.type !== 'switch' && p.route && p.route.length && only(p));
  const live = (F.circuits || []).map((c, i) => ({ c, i })).filter(({ c }) => pick(c) && drawn(c).length);
  const N = live.length; const gap = 0.055 * K;
  live.forEach(({ c, i }, rank) => {
    const pts = drawn(c);
    const col = RC(i); const lane = (rank - (N - 1) / 2) * gap;
    const seen = new Set(); let seg = '';
    for (const p of pts) {
      const r = p.route.filter((q, k) => !k || Math.hypot(q[0] - p.route[k - 1][0], q[1] - p.route[k - 1][1]) > 1e-6); const q = r.length > 1 ? offsetLine(r, lane) : r; // a point whose wall spot is the board's: no run along the wall, the drop alone
      for (let k = 1; k < r.length; k++) {
        const a = r[k - 1], b = r[k]; const key = [n3(a[0]), n3(a[1]), n3(b[0]), n3(b[1])].join(); const yek = [n3(b[0]), n3(b[1]), n3(a[0]), n3(a[1])].join();
        if (seen.has(key) || seen.has(yek)) continue; seen.add(key);
        seg += `<line x1="${n3(q[k - 1][0])}" y1="${n3(q[k - 1][1])}" x2="${n3(q[k][0])}" y2="${n3(q[k][1])}"/>`;
      }
      // the drop ends at the point; for a strip, at its nearest side (not across the room to its middle)
      // a point fed in a chain in the open (p.legFrom, calc/electrical.js): its leg starts at the point before it
      const e = p.legFrom || q[q.length - 1]; const tgt = p.type === 'strip' ? [Math.max(p.x, Math.min(p.x + (p.cw || 0), e[0])), Math.max(p.y, Math.min(p.y + (p.ch || 0), e[1]))] : [p.x, p.y];
      if (p.outdoorLeg) seg += `<line x1="${n3(e[0])}" y1="${n3(e[1])}" x2="${n3(tgt[0])}" y2="${n3(tgt[1])}" stroke-dasharray="${n3(0.16 * K)} ${n3(0.06 * K)}" stroke-width="${n3(0.012 * K)}" class="es-outleg" data-pt="${esc(p.id)}"/>`;
      else if (Math.hypot(tgt[0] - e[0], tgt[1] - e[1]) > 0.02) seg += `<line x1="${n3(e[0])}" y1="${n3(e[1])}" x2="${n3(tgt[0])}" y2="${n3(tgt[1])}" stroke-dasharray="${n3(0.03 * K)} ${n3(0.03 * K)}" stroke-width="${n3(0.006 * K)}"/>`;
    }
    const far = pts.reduce((m, p) => ((p.cable ?? 0) > (m.cable ?? 0) ? p : m), pts[0]);
    const start = pts[0].route[0];
    const lab = o.label ? o.label(c) : c.id;
    s += `<g class="es-route" data-circuit="${esc(c.id)}" data-start="${n3(start[0])},${n3(start[1])}" data-n="${pts.length}" stroke="${col}" stroke-width="${n3(0.014 * K)}" fill="none">${seg}</g>`
      + `<text x="${n3(far.x)}" y="${n3(far.y - 0.12 * K)}" font-size="${n3(0.075 * K)}" text-anchor="middle" fill="${col}" font-weight="700" direction="ltr" stroke="${C.paper}" stroke-width="${n3(0.02 * K)}" paint-order="stroke">${esc(lab)}</text>`;
  });
  return s;
}

// ------------------------------------------------------------------ the set
export function elecSetHtml(input, kit) {
  C = kit.paper;
  const { project, X, lang, dir = lang === 'ar' ? 'rtl' : 'ltr', w, wl, date = '', version = '', name = '', city = '', fonts = '' } = input;
  const E = X.E; const north = (project.orientation && project.orientation.north) || 0;
  const sep = w('elb.sep'); const fmt = kit.fmt; const zones = kit.zones;
  const sheets = []; const add = (sh) => { sheets.push(sh); return sh; };
  const floors = E.floors.map((F, fi) => ({ F, fi, fl: project.floors.find((q) => q.id === F.id) || project.floors[fi] })).filter((x) => x.fl && x.fl.rooms.length && x.F.board);
  const floorName = (id) => { const F = E.floors.find((q) => q.id === id); return F ? F.name : ''; };
  const floorOfPoint = (pid) => floorName(String(pid).split('/')[0]);
  const roomsOf = (fl) => new Map(fl.rooms.map((r) => [r.id, r]));
  const rootIn = (fl) => { const M = roomsOf(fl); return (id) => { const r = M.get(id); return r && r.partOf != null ? r.partOf : id; }; };
  const swNameIn = (fl) => { const M = roomsOf(fl); return (sw) => `${kit.pointLabel(sw)} · ${(M.get(sw.roomId) || {}).name || sw.room || ''}`; };
  // a switch line stays inside the switch's own space (the room and its parts): kit.lineInRooms over their outlines
  const seenIn = (fl) => { const root = rootIn(fl); const polys = new Map(); for (const r of fl.rooms) { const k = root(r.id); if (!polys.has(k)) polys.set(k, []); polys.get(k).push(r.poly); }
    return (sw, a, b) => kit.lineInRooms(polys.get(root(sw.roomId)) || [], a, b); };
  const hasPool = (F) => (F.rooms || []).some((r) => r.pool);
  const poolLine = () => w('es.plan.pool', { keep: fmt(kit.poolKeep.reachM, 1), h: fmt(kit.poolKeep.zoneH, 1) });

  add({ id: 'E-001', kind: 'cover', size: 'a4', title: w('es.s.cover') });
  add({ id: 'E-002', kind: 'legend', size: 'a4', title: w('es.s.legend') });
  const planSize = planPaper(floors.map((x) => kit.planExtent(x.fl, PLAN_PAD)));
  floors.forEach((x, k) => add({ id: `E-1${String(k + 1).padStart(2, '0')}`, kind: 'light', size: planSize, floor: x.fi, title: w('es.s.light', { floor: x.F.name }) }));
  floors.forEach((x, k) => add({ id: `E-2${String(k + 1).padStart(2, '0')}`, kind: 'power', size: planSize, floor: x.fi, title: w('es.s.power', { floor: x.F.name }) }));
  let rk = 0; // route sheets: per floor, one per group of circuits that has any
  for (const x of floors) for (const g of ROUTE_GROUPS) if (x.F.circuits.some((c) => routeGroupOf(c) === g)) add({ id: `E-3${String(++rk).padStart(2, '0')}`, kind: 'routes', size: planSize, floor: x.fi, group: g, title: w('es.s.routes', { floor: x.F.name, group: g }) });
  add({ id: 'E-401', kind: 'board', size: 'a4', title: w('es.s.board') });
  add({ id: 'E-402', kind: 'sld', size: 'a3', title: w('es.s.sld') });
  let rn = 0;
  for (const x of floors) for (const r of x.fl.rooms) {
    if (r.partOf != null) continue;
    const has = x.F.points.some((p) => p.roomId === r.id && p.type !== 'board');
    if (has) add({ id: `E-5${String(++rn).padStart(2, '0')}`, kind: 'room', size: 'a3', floor: x.fi, room: r.id, title: w('es.s.room', { floor: x.F.name, room: r.name || '' }) });
  }

  // ---- plan sheets
  const lightish = (p) => p.type === 'light' || p.type === 'strip' || p.type === 'wlight';
  const planOf = (x, sh) => {
    const { F, fl } = x; const at = new Map(); const kind = sh.kind;
    const base = kit.planExtent(fl, PLAN_PAD); const sc = chooseScale(base.w, base.h, planBox(sh.size), PLAN_SCALES); const K = sc / 50 * 1.4;
    const opt = { t: w, k: K, at, pad: PLAN_PAD, avoid: true, furniture: kind === 'power' };
    if (kind === 'light') { opt.show = (p) => lightish(p) || p.type === 'switch'; opt.tag = (p) => (p.type === 'switch' ? p.circuit || '' : ''); }
    else if (kind === 'power') { opt.show = (p) => !lightish(p) && p.type !== 'switch'; opt.tag = (p) => p.circuit || ''; }
    else { opt.show = () => false; opt.roomNames = true; }
    const svg = kit.pointsPlanSvg(fl, F, opt);
    const over = kind === 'light' ? switchLines(F, at, K, { twoWayTo: (id) => w('es.plan.twoWayTo', { floor: floorOfPoint(id) }), rootOf: rootIn(fl), swName: swNameIn(fl), seen: seenIn(fl) })
      : kind === 'routes' ? routeLines(F, K, { circuits: (c) => routeGroupOf(c) === sh.group, label: (c) => `${c.id} ${fmt(c.Lf ?? c.L ?? 0, 1)} m` }) : '';
    return { svg: onPaper(svg, sc, over), sc };
  };
  const circuitList = (F, colours, pick = () => true) => `<table class="es-mini"><tbody>${(F.circuits || []).map((c, i) => (pick(c) ? `<tr><td>${colours ? `<span class="es-sw" style="background:${RC(i)}"></span>` : ''}<span class="es-n" dir="ltr">${esc(c.id)}</span></td><td>${txt(w('elb.type.' + c.type))}</td><td>${txt(c.rooms.join(sep))}</td></tr>` : '')).join('')}</tbody></table>`;
  const outdoorOn = (F) => (F.rooms || []).some((r) => r.air && !r.pool && F.points.some((p) => p.roomId === r.id));
  const planSheet = (sh, head) => {
    const x = floors.find((q) => q.fi === sh.floor); const { svg, sc } = planOf(x, sh); const F = x.F;
    const nl = F.points.filter(lightish).length, ns = F.points.filter((p) => p.type === 'switch').length;
    const legs = sh.kind === 'routes' && F.points.some((p) => p.outdoorLeg && p.circuit && F.circuits.some((c) => c.id === p.circuit && routeGroupOf(c) === sh.group));
    let note = sh.kind === 'light' ? `<p class="es-note">${txt(w('es.plan.lightNote'))}</p><p class="es-note">${txt(w('es.plan.lights', { n: nl, s: ns }))}</p>`
      : sh.kind === 'power' ? `<p class="es-note">${txt(w('es.plan.powerNote'))}</p>` : `<p class="es-note es-indicative">${txt(w('es.plan.routesNote'))}</p>${legs ? `<p class="es-note">${txt(w('es.plan.outLeg'))}</p>` : ''}`;
    // a room lit by its cove strip alone (Phase 4, second corrections): the rule printed, and the rooms that always have a main light
    const stripOnly = sh.kind === 'light' ? (F.rooms || []).filter((r) => r.lightRule && r.lightRule.by === 'line' && F.points.some((p) => p.roomId === r.id && p.type === 'strip')) : [];
    if (stripOnly.length) note += `<p class="es-note" data-strip-only="${esc(stripOnly.map((r) => r.id).join(' '))}">${txt(w('es.plan.stripOnly', { rooms: stripOnly.map((r) => r.name).join(sep), main: Object.keys(kit.mainKinds || {}).filter((k) => kit.mainKinds[k] === true).map((k) => w('ed.kind.' + k)).join(sep) }))}</p>`;
    if (sh.kind !== 'routes' && outdoorOn(F)) note += `<p class="es-note" data-outdoor>${txt(w('es.plan.outdoorNote'))}</p>`;
    if (sh.kind !== 'routes' && hasPool(F)) note += `<p class="es-note" data-pool>${txt(poolLine())}</p>`;
    const list = sh.kind === 'routes' ? `<h3>${esc(w('es.plan.circuitsOn'))}</h3>${circuitList(F, true, (c) => routeGroupOf(c) === sh.group)}`
      : sh.kind === 'power' ? `<h3>${esc(w('es.plan.circuits'))}</h3>${circuitList(F, false)}` : '';
    return `<div class="es-plan"><div class="es-draw" dir="ltr">${svg}</div><aside class="es-side">${head}${scaleBar(sc, w)}${northArrow(north, w)}${note}${list}</aside></div>`;
  };

  // ---- cover
  const cover = () => {
    const acc = ['pos', 'circ', 'cable', 'rcd', 'sw', 'route'].map((k) => `<tr><th scope="row">${txt(w('es.acc.' + k))}</th><td>${txt(w('es.acc.' + k + '.s'))}</td><td>${txt(w('es.acc.' + k + '.b'))}</td></tr>`).join('');
    return `<h1>${esc(w('es.title'))}</h1><p class="es-big">${txt(name)}</p><p>${txt(w('es.cover.meta', { city, date, version }))}</p>
      <p>${txt(w('es.cover.intro'))}</p><p data-print-how>${txt(w('es.cover.print'))}</p><p class="es-held" data-held>${txt(w('es.cover.notCovered'))}</p>${floors.some(({ F }) => hasPool(F)) ? `<p class="es-held" data-pool>${txt(poolLine())}</p>` : ''}
      <h2>${esc(w('es.acc.h'))}</h2><table class="es-tab"><thead><tr><th>${esc(w('es.acc.part'))}</th><th>${esc(w('es.acc.std'))}</th><th>${esc(w('es.acc.basis'))}</th></tr></thead><tbody>${acc}</tbody></table>
      <h2>${esc(w('es.index.h'))}</h2><table class="es-tab es-index"><thead><tr><th>${esc(w('es.index.no'))}</th><th>${esc(w('es.index.sheet'))}</th><th>${esc(w('es.index.size'))}</th></tr></thead><tbody>
      ${sheets.map((s) => `<tr><td><span class="es-n" dir="ltr">${s.id}</span></td><td>${txt(s.title)}</td><td><span class="es-n" dir="ltr">${isA3(s.size) ? 'A3' : 'A4'}</span></td></tr>`).join('')}</tbody></table>`;
  };

  // ---- legend (both languages)
  const legend = () => {
    const used = new Set(); for (const { F } of floors) for (const p of F.points) used.add(p.type === 'socket' ? (p.label || 'socket') : p.type === 'oven' ? 'cooker' : p.rule || p.type);
    used.add('board');
    const outdoor = floors.some(({ F }) => outdoorOn(F)); const outSock = floors.some(({ F }) => F.points.some((p) => p.type === 'socket' && (F.rooms.find((r) => r.id === p.roomId) || {}).air));
    const legs = floors.some(({ F }) => F.points.some((p) => p.outdoorLeg)); const tags = floors.some(({ F, fl }) => { const root = rootIn(fl); const sw = new Map(F.points.filter((p) => p.type === 'switch').map((p) => [p.id, p])); const see = seenIn(fl); return F.points.some((p) => { const s = lightish(p) && sw.get(p.sw); return s && (root(s.roomId) !== root(p.roomId) || !see(s, [s.x, s.y], p.type === 'strip' ? [Math.max(p.x, Math.min(p.x + (p.cw || 0), s.x)), Math.max(p.y, Math.min(p.y + (p.ch || 0), s.y))] : [p.x, p.y])); }); });
    const sym = (k) => {
      const col = { light: C.light, power: C.power, load: C.load, data: C.data, board: C.ink9 }[kit.POINT_GROUP[k] || 'power'];
      if (k === 'board') return `<svg width="10mm" height="6mm" viewBox="0 0 10 6"><rect x="2" y="1.5" width="6" height="3" fill="${C.ink9}"/><text x="5" y="3.9" font-size="2" text-anchor="middle" fill="${C.paper}">DB</text></svg>`;
      if (k === 'light') return `<svg width="10mm" height="6mm" viewBox="0 0 10 6"><circle cx="5" cy="3" r="2" fill="${C.paper}" stroke="${col}" stroke-width="0.3"/><path d="M3.6 1.6L6.4 4.4M6.4 1.6L3.6 4.4" stroke="${col}" stroke-width="0.3"/></svg>`;
      if (k === 'strip') return `<svg width="10mm" height="6mm" viewBox="0 0 10 6"><rect x="1" y="2.5" width="8" height="1" fill="none" stroke="${col}" stroke-width="0.4"/></svg>`;
      return `<svg width="10mm" height="6mm" viewBox="0 0 10 6"><circle cx="5" cy="3" r="2.3" fill="${C.paper}" stroke="${col}" stroke-width="0.3"/><text x="5" y="3.7" font-size="1.9" text-anchor="middle" fill="${col}">${esc(kit.POINT_CODE[k] || '')}</text></svg>`;
    };
    const rows = kit.ORDER.filter((k) => used.has(k)).map((k) => `<tr data-code="${esc(k)}"><td>${sym(k)}</td><td><span class="es-n" dir="ltr">${esc(kit.POINT_CODE[k] || '')}</span></td><td lang="ar" dir="rtl">${esc(wl('pt.type.' + k, {}, 'ar'))}</td><td lang="en" dir="ltr">${esc(wl('pt.type.' + k, {}, 'en'))}</td></tr>`).join('')
      + (outSock ? `<tr data-code="socketOut"><td>${sym('socketOut')}</td><td><span class="es-n" dir="ltr">${esc(kit.POINT_CODE.socketOut)}</span></td><td lang="ar" dir="rtl">${esc(wl('pt.type.socketOut', {}, 'ar'))}</td><td lang="en" dir="ltr">${esc(wl('pt.type.socketOut', {}, 'en'))}</td></tr>` : '');
    const line = (svg, key) => `<tr><td>${svg}</td><td></td><td lang="ar" dir="rtl">${txt(wl(key, {}, 'ar'))}</td><td lang="en" dir="ltr">${esc(wl(key, {}, 'en'))}</td></tr>`;
    const lines = line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><path d="M1 5Q5 0 9 5" fill="none" stroke="${C.light}" stroke-width="0.3" stroke-dasharray="1 0.6"/></svg>`, 'es.leg.swLine')
      + line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><line x1="1" y1="3" x2="9" y2="3" stroke="${C.ink2}" stroke-width="0.25" stroke-dasharray="0.4 0.6"/><text x="5" y="2.2" font-size="1.8" text-anchor="middle" fill="${C.ink2}">2W</text></svg>`, 'es.leg.twoWay')
      + line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><line x1="1" y1="3" x2="9" y2="3" stroke="${RC(0)}" stroke-width="0.4"/></svg>`, 'es.leg.route')
      + line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><line x1="1" y1="3" x2="9" y2="3" stroke="${RC(0)}" stroke-width="0.2" stroke-dasharray="0.6 0.6"/></svg>`, 'es.leg.drop')
      + line('<svg width="10mm" height="6mm" viewBox="0 0 10 6"><text x="5" y="4" font-size="2.6" text-anchor="middle" font-weight="700">S1</text></svg>', 'es.leg.tag')
      + line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><text x="5" y="4" font-size="2.6" text-anchor="middle" font-weight="700" fill="${C.light}">2</text></svg>`, 'es.leg.gang')
      + (tags ? line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><text x="5" y="4" font-size="2.2" text-anchor="middle" font-weight="700" fill="${C.light}">SW1 ·</text></svg>`, 'es.leg.swTag') : '')
      + (legs ? line(`<svg width="10mm" height="6mm" viewBox="0 0 10 6"><line x1="1" y1="3" x2="9" y2="3" stroke="${RC(0)}" stroke-width="0.35" stroke-dasharray="2.2 0.8"/></svg>`, 'es.leg.outLeg') : '');
    const para = (key, p) => `<p class="es-conv" lang="ar" dir="rtl">${txt(wl(key, p, 'ar'))}</p><p class="es-conv" lang="en" dir="ltr">${esc(wl(key, p, 'en'))}</p>`;
    const extra = (outdoor ? `<div data-outdoor>${para('es.leg.outdoor', { s: fmt(kit.outdoor.lightSpacing, 1), z: fmt(kit.outdoor.lightZ, 1) })}</div>` : '')
      + `<div data-practice>${para('es.leg.practice', { l: fmt(kit.cableMin.lightMm2, 1), f: fmt(kit.cableMin.fixedMm2, 1) })}</div>`;
    return `<table class="es-tab es-legend"><thead><tr><th>الرمز · Symbol</th><th>Code</th><th lang="ar" dir="rtl">بالعربية</th><th lang="en" dir="ltr">English</th></tr></thead><tbody>${rows}</tbody></table>
      <h2>${esc(wl('es.leg.lines', {}, 'ar'))} · ${esc(wl('es.leg.lines', {}, 'en'))}</h2><table class="es-tab es-legend"><tbody>${lines}</tbody></table>
      <p class="es-conv" lang="ar" dir="rtl" data-convention>${txt(wl('es.leg.convention', {}, 'ar'))}</p><p class="es-conv" lang="en" dir="ltr" data-convention>${esc(wl('es.leg.convention', {}, 'en'))}</p>${extra}`;
  };

  // ---- board schedule
  const cableRows = 'elec.cableTable elec.Ca.table elec.Cg.table elec.vdLimit';
  const verify = `<span class="es-verify">${esc(w('es.verify'))}</span>`;
  // circuits whose cable is a size up for its rating factors (Phase 4, second corrections): one line per case, naming
  // the factor and its registry rows (elec.ambient, an estimate: verify); found from each circuit's own trace
  const derate = () => {
    const col = { A: 1, B: 2, C: 3 }[kit.method] || 2; const T = kit.cableTable || []; const groups = new Map();
    for (const { F } of floors) for (const c of F.circuits) {
      const st = (c.trace && c.trace.inputs && c.trace.inputs.steps) || []; if (!st.length || c.In == null || c.Ca == null) continue;
      const i0 = T.findIndex((r) => r[col] >= Math.max(c.In, c.Ib || 0)); if (i0 < 0 || st[0].mm2 <= T[i0][0] || c.mm2Calc !== st[0].mm2) continue;
      const k = [c.In, T[i0][0], st[0].mm2, c.Ca, c.Cg, c.ambient, c.nGrouped].join('|');
      if (!groups.has(k)) groups.set(k, { c, m0: T[i0], m1: st[0], ids: new Map() });
      const g = groups.get(k); if (!g.ids.has(F.name)) g.ids.set(F.name, []); g.ids.get(F.name).push(c.id);
    }
    return [...groups.values()].map(({ c, m0, m1, ids }) => {
      const who = [...ids].map(([f, l]) => `${f} ${l.join(sep)}`).join(' · '); const cg = c.Cg < 1;
      return `<p class="es-note" data-derate="${esc([...ids.values()].flat().join(' '))}" data-row="elec.Ca.table${cg ? ' elec.Cg.table' : ''}" data-st="verify" data-estimate="elec.ambient${cg ? ' elec.grouping.n' : ''}">${txt(w('es.board.derate', {
        ids: who, In: c.In, m0: fmt(m0[0], m0[0] % 1 ? 1 : 0), iz0: fmt(m0[col], m0[col] % 1 ? 1 : 0), method: kit.method, amb: fmt(c.ambient, 0), Ca: fmt(c.Ca, 2), cg, n: c.nGrouped, Cg: fmt(c.Cg, 2),
        izd: fmt(m0[col] * c.Ca * c.Cg, 1), mm: fmt(m1.mm2, m1.mm2 % 1 ? 1 : 0), ize: fmt(m1.IzEff, 1), an: w('asm.elec.ambient'), gn: w('asm.elec.grouping.n') }))} ${verify}</p>`;
    }).join('');
  };
  const board = () => {
    let s = ''; let over = null; let overFloors = new Set();
    for (const m of X.messages) if (m.key === 'elb.w.mainOver125All') overFloors = new Set((m.params.items || []).map((q) => q.floor)); else if (m.key === 'elb.w.mainOver125') overFloors.add(m.params.floor);
    for (const { F, fi } of floors) {
      const D = X.floors[fi] && X.floors[fi].demand; const fromBelow = fi > 0 && F.board && !F.board.main;
      const mc = F.mainCable || {};
      s += `<h2>${txt(w('es.board.h', { floor: F.name, room: F.board.room || '' }))}</h2>
        <table class="es-kv"><tbody>
          <tr><th scope="row">${esc(w('es.board.main'))}</th><td data-main-in="${F.mainIn ?? ''}">${F.mainIn != null ? `<span class="es-n" dir="ltr">${F.mainIn} A</span>` : esc(w('es.board.mainBySupply'))}</td></tr>
          <tr><th scope="row">${esc(w('es.board.mainCable'))}</th><td data-row="${cableRows}" data-st="verify">${mc.mm2 ? `<span class="es-n" dir="ltr">${fmt(mc.mm2, mc.mm2 % 1 ? 1 : 0)} mm²</span>` : esc(w('es.board.noCable'))}${mc.L != null ? `, <span class="es-n" dir="ltr">${fmt(mc.L, 1)} m</span>` : ''} (${esc(fromBelow ? w('es.board.riser') : w('es.board.fromSupply'))}) ${verify}</td></tr>
          ${D ? `<tr><th scope="row">${esc(w('es.board.demand'))}</th><td data-demand="${D.total.value}"><span class="es-n" dir="ltr">${fmt(D.total.value, 1)} A</span></td></tr>` : ''}
        </tbody></table>${D && overFloors.has(F.name) ? `<p class="es-note" data-supply>${txt(w('es.board.supply', { A: fmt(D.total.value, 1) }))}</p>` : ''}`;
      const mm = (v) => (v != null ? fmt(v, v % 1 ? 1 : 0) : '–');
      const rows = F.circuits.map((c) => { const overVd = c.vdPct != null && c.vdLimit != null && c.vdPct > c.vdLimit + 1e-9;
        return `<tr data-circuit="${esc(c.id)}"${overVd ? ' class="es-over" data-over-vd' : ''}><td><span class="es-n" dir="ltr">${esc(c.id)}</span></td><td>${txt(w('elb.type.' + c.type))}</td><td>${txt(c.rooms.join(sep))}</td>
        <td class="es-num" data-points="${c.points}">${c.points}</td><td class="es-num" data-ib="${c.Ib}">${fmt(c.Ib, 2)}</td><td class="es-num" data-in="${c.In ?? ''}">${c.In ?? '–'}</td>
        <td class="es-num" data-row="${cableRows}" data-st="verify">${mm(c.mm2)} ${verify}</td><td class="es-num" data-mm2-calc="${c.mm2Calc ?? ''}">${mm(c.mm2Calc ?? c.mm2)}</td><td class="es-num">${fmt(c.Lf ?? c.L ?? 0, 1)}</td>
        <td class="es-num" data-vd="${c.vdPct ?? ''}">${c.vdPct != null ? fmt(c.vdPct, 2) : '–'}${overVd ? ` <span class="es-verify">${esc(w('es.over'))}</span>` : ''}</td><td class="es-num" data-vd-limit="${c.vdLimit ?? ''}">${c.vdLimit != null ? fmt(c.vdLimit, 0) : '–'}</td>
        <td data-row="elec.rcd" data-st="verify" data-why="${esc((c.rcd && c.rcd.why || []).join(' '))}">${c.rcd ? `<span class="es-n" dir="ltr">${c.rcd.mA} mA</span> <span class="es-n es-small" dir="ltr">${esc(c.rcd.why.join(', '))}</span> ${verify}` : '–'}</td></tr>`; }).join('');
      // the total row counts the points only: Ib and the breakers are not added up (their sums are not the demand)
      const tp = F.circuits.reduce((a, c) => a + (c.points || 0), 0);
      s += `<table class="es-tab es-sched" data-floor="${fi}"><thead><tr><th>${esc(w('es.col.circuit'))}</th><th>${esc(w('es.col.type'))}</th><th>${esc(w('es.col.rooms'))}</th><th>${esc(w('es.col.points'))}</th>
        <th>${esc(w('es.col.Ib'))} (A)</th><th>${esc(w('es.col.In'))} (A)</th><th>${esc(w('es.col.cable'))} (mm²)</th><th>${esc(w('es.col.mm2Calc'))} (mm²)</th><th>${esc(w('es.col.L'))} (m)</th><th>${esc(w('es.col.vd'))} (%)</th><th>${esc(w('es.col.vdLim'))} (%)</th><th>${esc(w('es.col.rcd'))}</th></tr></thead>
        <tbody>${rows}<tr class="es-total" data-total-points="${tp}"><td>${esc(w('es.total'))}</td><td></td><td></td><td class="es-num">${tp}</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table>`;
    }
    // the maximum demand above 125 A: one sentence for the house (it is in the messages once)
    for (const m of X.messages) if (m.key === 'elb.w.mainOver125All' || m.key === 'elb.w.mainOver125') { over = w(m.key, m.params); break; }
    if (over) s += `<p class="es-note" data-over125>${txt(over)}</p>`;
    return s + derate() + `<p class="es-note" data-ib-note>${txt(w('es.board.ibNote'))}</p><p class="es-note" data-vd-note>${txt(w('es.board.vdNote', { l: fmt(kit.vdLimit.light, 0), o: fmt(kit.vdLimit.other, 0) }))}</p>`
      + `<p class="es-note" data-practice>${txt(w('es.leg.practice', { l: fmt(kit.cableMin.lightMm2, 1), f: fmt(kit.cableMin.fixedMm2, 1) }))}</p><p class="es-note">${txt(w('es.board.verifyNote'))}</p><p class="es-note">${txt(w('es.board.rcdNote'))}</p>`;
  };

  // ---- single-line diagram (mm, not to scale)
  const sld = () => {
    const W = PAPER.a3.w, H = 250; const cols = Math.max(1, floors.length); const cw = W / cols; let s = '';
    floors.forEach(({ F, fi }, k) => {
      const x0 = k * cw + 6; const bx = x0 + 10; const top = 8; const fromBelow = fi > 0 && !F.board.main; const mc = F.mainCable || {};
      s += `<g class="es-sld-board" data-floor="${fi}">`;
      s += `<text x="${x0}" y="${top}" font-size="3.4" font-weight="700">${esc(bi(w('es.sld.board', { floor: F.name })))}</text>`;
      s += `<text x="${x0}" y="${top + 6}" font-size="2.6">${esc(bi(fromBelow ? w('es.sld.feeder') : w('es.sld.supply', { V: X.volt })))}</text>`;
      s += `<line x1="${bx}" y1="${top + 8}" x2="${bx}" y2="${top + 14}" stroke="${C.ink}" stroke-width="0.35"/>`;
      s += `<rect x="${bx - 4}" y="${top + 14}" width="8" height="7" fill="${C.paper}" stroke="${C.ink}" stroke-width="0.35"/><text x="${bx + 6}" y="${top + 19}" font-size="2.6">${esc(bi(F.mainIn != null ? `${w('es.board.main')} ${F.mainIn} A` : `${w('es.board.main')}: ${w('es.board.mainBySupply')}`))}</text>`;
      s += `<text x="${bx + 6}" y="${top + 26}" font-size="2.4">${esc(bi(`${w('es.board.mainCable')}: ${mc.mm2 ? `${fmt(mc.mm2, mc.mm2 % 1 ? 1 : 0)} mm²` : w('es.board.noCable')}${mc.L != null ? `، ${fmt(mc.L, 1)} m` : ''} (${w('es.verify')})`.replace('، ', lang === 'ar' ? '، ' : ', ')))}</text>`;
      const n = F.circuits.length; const y0 = top + 32; const rh = Math.max(5.2, Math.min(9, (H - y0 - 4) / Math.max(1, n)));
      s += `<line x1="${bx}" y1="${top + 21}" x2="${bx}" y2="${y0 + (n - 0.5) * rh}" stroke="${C.ink}" stroke-width="0.8"/>`;
      F.circuits.forEach((c, i) => {
        const y = y0 + i * rh + rh / 2; const r = Math.min(2.2, rh * 0.36);
        s += `<g class="es-sld-c" data-circuit="${esc(c.id)}"><line x1="${bx}" y1="${y}" x2="${bx + 8}" y2="${y}" stroke="${C.ink}" stroke-width="0.3"/>`
          + `<circle cx="${bx + 8 + r}" cy="${y}" r="${r}" fill="${C.paper}" stroke="${C.ink}" stroke-width="0.3"/><text x="${bx + 8 + r}" y="${y + 0.7}" font-size="${(r * 0.5).toFixed(2)}" text-anchor="middle">30mA</text>`
          + `<line x1="${bx + 8 + 2 * r}" y1="${y}" x2="${bx + 13 + 2 * r}" y2="${y}" stroke="${C.ink}" stroke-width="0.3"/>`
          + `<rect x="${bx + 13 + 2 * r}" y="${y - r}" width="${2 * r + 2}" height="${2 * r}" fill="${C.paper}" stroke="${C.ink}" stroke-width="0.3"/><text x="${bx + 14 + 3 * r}" y="${y + 0.8}" font-size="${(r * 0.85).toFixed(2)}" text-anchor="middle" direction="ltr">${c.In ?? '–'}A</text>`
          + `<line x1="${bx + 15 + 4 * r}" y1="${y}" x2="${bx + 24 + 4 * r}" y2="${y}" stroke="${C.ink}" stroke-width="0.3"/>`
          + `<text x="${bx + 25 + 4 * r}" y="${y + 0.9}" font-size="2.5" direction="ltr"><tspan font-weight="700">${esc(c.id)}</tspan> · ${c.mm2 != null ? fmt(c.mm2, c.mm2 % 1 ? 1 : 0) + ' mm²' : '–'} · ${fmt(c.Lf ?? c.L ?? 0, 1)} m</text>`
          + `<text x="${bx + 25 + 4 * r}" y="${y + 0.9 + 2.9}" font-size="2.2" fill="${C.ink2}">${esc(bi(w('elb.type.' + c.type) + ': ' + c.rooms.join(sep)))}</text></g>`;
      });
      s += '</g>';
    });
    return `<div class="es-draw" dir="ltr"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" class="es-sld" font-family="Arial, 'HP Cairo', sans-serif">${s}</svg></div><p class="es-note">${txt(w('es.sld.note'))}</p>`;
  };

  // ---- room sheet
  const sched = kit.scheduleRows(E, w);
  const roomSheet = (sh, head) => {
    const x = floors.find((q) => q.fi === sh.floor); const { F, fl, fi } = x; const r = fl.rooms.find((q) => q.id === sh.room);
    const ids = new Set([r.id, ...fl.rooms.filter((q) => q.partOf === r.id).map((q) => q.id)]);
    const own = (p) => ids.has(p.roomId);
    const xs = fl.rooms.filter((q) => ids.has(q.id)).flatMap((q) => q.poly.map((v) => v[0])), ys = fl.rooms.filter((q) => ids.has(q.id)).flatMap((q) => q.poly.map((v) => v[1]));
    const pad = 0.7; const vb = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
    const sc = chooseScale(vb.w, vb.h, ROOM_BOX); const K = sc / 50 * 1.4; const at = new Map();
    // the room's own switches and the switches that work its lights (which may be in the room beside it)
    const swIds = new Set(F.points.filter((p) => own(p) && lightish(p)).map((p) => p.sw));
    const svg = kit.pointsPlanSvg(fl, F, { t: w, k: K, at, avoid: true, furniture: true, show: (p) => own(p) || swIds.has(p.id), tag: (p) => p.circuit || '' });
    const over = routeLines(F, K * 0.8, { only: own, label: (c) => c.id }) + switchLines(F, at, K, { only: own, twoWayTo: (id) => w('es.plan.twoWayTo', { floor: floorOfPoint(id) }), rootOf: rootIn(fl), swName: swNameIn(fl), seen: seenIn(fl) });
    const lights = F.points.filter((p) => own(p) && lightish(p));
    const byLabel = new Map(F.points.filter((p) => p.type === 'switch').map((p) => [p.id, kit.pointLabel(p) + (p.roomId !== r.id ? ` (${p.room})` : '')]));
    const swWords = [...new Set(lights.map((p) => byLabel.get(p.sw) || '–'))].join(sep);
    // the schedule, right; the plan, left; the walls (elevations) at one scale for the room, the largest of the standard
    // scales whose drawings fit under the plan and under the schedule (else 1:100, running on to the next page)
    const groups = sched.filter((g) => g.fi === fi && ids.has(g.roomId));
    const rows = groups.flatMap((g) => g.rows);
    const schedH = rows.length ? 14 + rows.length * 5.4 : 0; const planH = vb.h * 1000 / sc;
    const H = kit.floorH(project, project.floors.indexOf(fl)); const pts = kit.wallPoints(F).filter(own);
    const faces = (F.faces || []).filter((q) => ids.has(q.roomId) && pts.some((p) => p.face === q.key));
    const evAt = (s2) => faces.map((f) => { const ev = kit.elevationSvg(f, F, H, { t: w, zones, k: s2 / 50, bare: true }); const b = viewBoxOf(ev) || { w: 1, h: 1 }; return { f, ev, s2, w: b.w * 1000 / s2, h: b.h * 1000 / s2 + 6 }; });
    const bins = [{ w: ROOM_COLS.l, h: PAPER.a3.h - 10 - planH - 22 }, { w: ROOM_COLS.r, h: PAPER.a3.h - 4 - schedH }];
    let evs = [], where = [];
    if (faces.length) {
      for (const s2 of SCALES.slice(1)) { const it = evAt(s2); const p = packInto(it, bins); if (p) { evs = it; where = p; break; } }
      if (!evs.length) { evs = evAt(100); where = packInto(evs, [bins[0], { w: ROOM_COLS.r, h: 1e9 }]) || evs.map(() => 1); }
    }
    const fig = (e) => `<figure class="es-elev" data-face="${esc(e.f.key)}"><figcaption>${txt(kit.wallWords(e.f.label, w))} · ${esc(w('es.scale'))} <span class="es-n" dir="ltr">1:${e.s2}</span></figcaption><div dir="ltr">${onPaper(e.ev, e.s2)}</div></figure>`;
    const col = (k) => { const list = evs.filter((e, i) => where[i] === k); return list.length ? `<div class="es-elevs">${list.map(fig).join('')}</div>` : ''; };
    const left = `${head}<div class="es-room-plan" dir="ltr">${onPaper(svg, sc, over, vb)}</div>${scaleBar(sc, w)}
      <p class="es-note">${lights.length ? txt(w('es.room.lights', { n: lights.length, sw: swWords })) : esc(w('es.room.noLights'))}</p>${col(0)}`;
    let right = '';
    if (rows.length) {
      right += `<h3>${esc(w('es.room.sched'))}</h3><table class="es-tab es-rsched"><thead><tr><th>${esc(w('xt.col.mark'))}</th><th>${esc(w('xt.col.type'))}</th><th>${esc(w('pt.col.wall'))}</th><th>${esc(w('pt.col.ref'))}</th>
        <th>${esc(w('pt.col.d'))} (m)</th><th>${esc(w('pt.col.z'))} (m)</th><th>${esc(w('pt.col.circuit'))}</th><th>${esc(w('pt.col.breaker'))} (A)</th></tr></thead><tbody>
        ${rows.map((q) => `<tr><td><span class="es-n" dir="ltr">${esc(q.label)}</span></td><td>${txt(q.type)}</td><td>${txt(q.wallWords || '')}</td><td>${txt(q.ref || '')}</td><td class="es-num">${q.d != null ? fmt(q.d, 2) : ''}</td><td class="es-num">${q.z != null ? fmt(q.z, 2) : ''}</td><td><span class="es-n" dir="ltr">${esc(q.circuit || '')}</span></td><td class="es-num">${q.breaker ?? ''}</td></tr>`).join('')}</tbody></table>`;
    }
    right += col(1);
    return `<div class="es-room"><div class="es-room-l">${left}</div><div class="es-room-r">${right}</div></div>`;
  };

  // the sheet's heading: above the body; beside the drawing on a plan sheet and above the plan on a room sheet (so the
  // drawing has the page's full height)
  const headOf = (sh) => `<h2 class="es-h"><span class="es-n" dir="ltr">${sh.id}</span> · ${txt(sh.title)}</h2>`;
  const bodyOf = (sh) => (sh.kind === 'cover' ? headOf(sh) + cover() : sh.kind === 'legend' ? headOf(sh) + legend() : sh.kind === 'board' ? headOf(sh) + board() : sh.kind === 'sld' ? headOf(sh) + sld()
    : sh.kind === 'room' ? roomSheet(sh, headOf(sh)) : planSheet(sh, headOf(sh)));
  const body = sheets.map((sh, i) => `<section class="es-sheet es-${sh.size} es-k-${sh.kind}" data-sheet="${sh.id}" data-kind="${sh.kind}" style="page:es-p${i}">
    ${bodyOf(sh)}</section>`).join('\n');

  // ---- page rules: the title block in the margin boxes of every page
  const head = isoNums([name || '', city, date].filter(Boolean).join('  ·  '));
  const prelim = wl('es.prelim', {}, 'ar') + '\n' + wl('es.prelim', {}, 'en');
  const of = `${cssStr(w('es.page') + ' ')} counter(page) ${cssStr(' ' + w('es.of') + ' ')} counter(pages)`;
  const named = sheets.map((sh, i) => `@page es-p${i} { size: ${sh.size === 'a3' ? 'A3 landscape' : sh.size === 'a3p' ? 'A3 portrait' : 'A4 portrait'}; @top-right { content: ${cssStr(isoNums(sh.id + '  ·  ' + sh.title))}; } }`).join('\n');
  const css = `
@page { margin: 10mm 10mm;
  @top-left { content: ${cssStr(head)}; font: 8pt/1.2 system-ui, sans-serif; border-bottom: 0.5pt solid ${C.ink}; vertical-align: bottom; padding-bottom: 1.5mm; }
  @top-right { font: bold 8pt/1.2 system-ui, sans-serif; border-bottom: 0.5pt solid ${C.ink}; vertical-align: bottom; padding-bottom: 1.5mm; }
  @bottom-left { content: ${cssStr(prelim)}; white-space: pre; font: 7pt/1.25 system-ui, sans-serif; border-top: 0.5pt solid ${C.ink}; vertical-align: top; padding-top: 1mm; }
  @bottom-right { content: ${of}; font: 8pt/1.2 system-ui, sans-serif; font-variant-numeric: tabular-nums; border-top: 0.5pt solid ${C.ink}; vertical-align: top; padding-top: 1mm; }
}
${named}
.hp-elecset { color: ${C.ink}; background: ${C.paper}; font: 8.5pt/1.35 system-ui, "Segoe UI", Tahoma, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.hp-elecset .es-sheet { break-before: page; }
.hp-elecset .es-sheet:first-of-type { break-before: auto; }
.hp-elecset h1 { font-size: 16pt; margin: 0 0 4mm; border-bottom: 1pt solid ${C.ink}; padding-bottom: 2mm; }
.hp-elecset h2 { font-size: 11pt; margin: 0 0 2.5mm; break-after: avoid; }
.hp-elecset h2.es-h { font-size: 10pt; border-bottom: 0.5pt solid ${C.ink}; padding-bottom: 1mm; }
.hp-elecset h3 { font-size: 9pt; margin: 3mm 0 1.5mm; break-after: avoid; }
.hp-elecset p { margin: 0 0 2mm; }
.hp-elecset .es-big { font-size: 13pt; font-weight: 700; }
.hp-elecset .es-held { border: 0.5pt solid ${C.ink}; padding: 1.5mm 2mm; }
.hp-elecset .es-note { font-size: 7.5pt; border-inline-start: 0.5pt solid ${C.ink}; padding-inline-start: 2mm; }
.hp-elecset .es-n { unicode-bidi: isolate; font-variant-numeric: tabular-nums lining-nums; white-space: nowrap; }
.hp-elecset .es-small { font-size: 6.5pt; }
.hp-elecset table { border-collapse: collapse; width: 100%; margin: 0 0 3mm; font-variant-numeric: tabular-nums; }
.hp-elecset thead { display: table-header-group; }
.hp-elecset tr, .hp-elecset figure { break-inside: avoid; }
.hp-elecset th, .hp-elecset td { border: 0.5pt solid ${C.ink}; padding: 0.6mm 1.2mm; text-align: start; vertical-align: top; }
.hp-elecset .es-sched { font-size: 7pt; }
.hp-elecset .es-num { text-align: end; }
.hp-elecset .es-total td { font-weight: 700; }
.hp-elecset .es-kv { width: auto; min-width: 60%; }
.hp-elecset .es-kv th { font-weight: 400; }
.hp-elecset .es-verify { font-size: 6.5pt; border: 0.4pt solid ${C.ink}; padding: 0 0.6mm; white-space: nowrap; }
.hp-elecset .es-mini { font-size: 7pt; } .hp-elecset .es-mini td { border: 0; border-bottom: 0.3pt solid ${C.rule}; padding: 0.3mm 1mm; }
.hp-elecset .es-sw { display: inline-block; width: 3mm; height: 1.6mm; margin-inline-end: 1mm; vertical-align: middle; }
.hp-elecset .es-plan { display: flex; gap: 4mm; align-items: flex-start; }
.hp-elecset .es-draw { flex: none; }
.hp-elecset .es-side { flex: 1 1 auto; min-width: 0; }
.hp-elecset .es-side h3 { margin-top: 2mm; }
.hp-elecset .es-scale { display: flex; flex-direction: column; align-items: flex-start; gap: 1mm; margin-bottom: 2mm; }
.hp-elecset .es-bar { display: inline-flex; flex-direction: column; } .hp-elecset .es-bar-lab { display: flex; justify-content: space-between; font-size: 7pt; }
.hp-elecset .es-north { display: block; margin: 0 0 2mm; }
.hp-elecset .es-room-plan { margin-bottom: 1mm; }
.hp-elecset .es-room { display: flex; gap: ${ROOM_COLS.gap}mm; align-items: flex-start; }
.hp-elecset .es-room-l { flex: none; width: ${ROOM_COLS.l}mm; } .hp-elecset .es-room-r { flex: 1 1 auto; min-width: 0; }
.hp-elecset .es-rsched { font-size: 7pt; }
.hp-elecset .es-elevs { display: flex; flex-wrap: wrap; gap: 3mm; align-items: flex-start; }
.hp-elecset .es-elev { margin: 0; } .hp-elecset .es-elev figcaption { font-size: 7.5pt; font-weight: 700; margin-bottom: 0.5mm; }
.hp-elecset .es-over td { background: ${C.rule}; }
.hp-elecset .es-conv { border: 0.5pt solid ${C.ink}; padding: 1.5mm 2mm; break-inside: avoid; }
.hp-elecset svg text { font-family: Arial, 'HP Cairo', sans-serif; }
`;
  const html = `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(((name ? name + ' · ' : '') + w('es.title')).replace(/[\u2066-\u2069]/g, ''))}</title><style>${fonts}${css}</style></head>
<body style="margin:0"><div class="hp-elecset" lang="${lang}" dir="${dir}">${body}</div></body></html>`;
  return { html, sheets };
}
