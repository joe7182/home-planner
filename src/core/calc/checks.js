// Plan checks, ported from B v2.8 `runChecks` (exact geometry and graph tests against the user's minimum sizes).
// Pure: runChecks(project, opts) → rows. Each row has a stable `key`, numbers (`value`, `limit`), and its words as
// message keys with parameters (`label`, `text`, `notes`: {key, params}); the words themselves live in the language
// dictionaries (src/i18n/ar.js reproduces B's Arabic exactly, src/i18n/en.js). No user-facing text in this file.
//
// What each check needs (v3 kind names; B's own names in brackets):
//   area.min        bed (role master → master minimum), living [hall] (role sitting → 0.7 × hall; also on majlis),
//                   majlis, kitchen, bath (role guestWC → wc minimum), service with role maid (maid/driver room).
//                   Other kinds: no area minimum. Roles are stored in the project (set from B's name rules at import).
//   bed.minDim      bed.          corridor.width  corridor.
//   window.ratio, vent.cross      habitable kinds: bed, living, majlis, kitchen, dining, service (not role storage:
//                   laundry/store/dressing), office and other [room]. bath, corridor, lobby, garage, stairs: not checked.
//   access.*        every room except light wells, voids, v3 open-air spaces and parts. A bath is the only room that may
//                   be entered through a bedroom (en-suite). Gulf guest path: majlis must be reachable from the street
//                   without crossing bed, living, kitchen, dining, corridor or service.
//   party.window, site.*   need project.site (B land answers); without it B shows one "land not entered" warning.
// v3 additions (B has no such thing): rooms of type `open` (A's open garage/garden/courtyard) are outdoors — no room
// checks, a door to them is an outside door, not built area; a doorless `opening` joins two rooms like a door
// (B turned A's openings into windows on import).
import { buildWalls, groupId, floorBox, boxSide } from '../geometry/walls.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { placeOpenings, risesAbove } from '../geometry/openings.js';
import { floorH, tallLimit } from '../geometry/heights.js';
import { area, bbox, minWidth, inPoly } from '../geometry/polygon.js';
import { val } from '../assumptions/registry.js';
import { buildable } from './generator.js';

const M = (key, params = {}) => ({ key, params }); // a message: words come from src/i18n

const TO_B_KIND = { living: 'hall', office: 'room', other: 'room' };
/** The kind B's checks would see for a v3 room. */
export function bKind(r) {
  if (r.type === 'stairs') return 'stairs'; if (r.type === 'shaft' || r.type === 'open') return 'open';
  if (r.type === 'terrace') return 'terrace'; if (r.type === 'void') return 'void';
  const k = r.kind || 'other'; return TO_B_KIND[k] || k;
}

/** Minimum sizes: the site's own, else the pattern's defaults from the registry (B DEFAULT_MINS + wfr). */
export function minsFor(site, ov = {}) {
  if (site && site.mins) return site.mins;
  const pat = site && site.pattern === 'gulf' ? 'gulf' : 'iraq'; const m = val('site.mins.' + pat, ov);
  return { bed: m.bed, bedDim: m.bedDim, master: m.master, guest: m.guest, hall: m.hall, kitchen: m.kitchen, bath: m.bath, wc: m.wc, maid: m.maid, corr: m.corr, stairW: m.stairW, wfr: val('site.wfr', ov) };
}

/** B `minAreaFor`, keyed on the room's role instead of its name. kind = B kind name. */
export function minAreaFor(kind, role, m, ov = {}) {
  if (!m) return null;
  if (kind === 'bed') return role === 'master' ? m.master : m.bed;
  if (role === 'sitting' && (kind === 'majlis' || kind === 'hall')) return Math.round(m.hall * val('checks.jalsaFactor', ov) * 10) / 10;
  if (kind === 'majlis') return m.guest; if (kind === 'hall') return m.hall; if (kind === 'kitchen') return m.kitchen;
  if (kind === 'bath') return role === 'guestWC' ? m.wc : m.bath;
  if (kind === 'service' && role === 'maid') return m.maid;
  return null;
}
/** B `HABITABLE` (B kind names); a service room with role storage (laundry, store, dressing) is not habitable. */
export const habitable = (k, role = null) => ['bed', 'hall', 'majlis', 'kitchen', 'dining', 'service', 'room'].includes(k) && !(k === 'service' && role === 'storage');


/**
 * @param project v4 project (floors[].rooms[], floors[].openings[], wallH, site)
 * @param opts {overrides?, mode?}  overrides of registry rows (project.assumptions is used when not given); mode 'B' keeps
 *   B's statuses exactly (for the tests against B). v3 (default): a room that has fewer than two outside walls (party
 *   walls do not count) cannot be cross-ventilated by its layout, so vent.cross is a 'note' there, not a warning
 *   (reviewer, Phase 6b).
 * @returns rows {floor, floorIndex, roomId, room, key, label, status:'ok'|'note'|'warn'|'bad', value, limit, unit, text, notes}
 *   label/text = message {key, params}; notes = [message]. Render with src/i18n (`renderCheck`).
 */
export function runChecks(project, opts = {}) {
  const ov = opts.overrides || project.assumptions || {}; const res = []; const floors = project.floors;
  const site = project.site || null; const m = minsFor(site, ov); const wfr = (m.wfr ?? val('site.wfr', ov)) / 100;
  const minWall = opts.mode === 'B' ? 0 : val('checks.minWindowWall', ov);
  const eps = val('checks.areaTolerance', ov), partyMin = val('checks.partySetback', ov), voidMin = val('checks.voidOverlap', ov);
  const labelParams = { bedDim: m.bedDim, corr: m.corr, wfrPct: wfr * 100 };
  const add = (fi, room, key, ok, text, notes, extra = {}) => res.push({
    floor: floors[fi].name, floorIndex: fi, roomId: room ? room.id : null, room: room ? room.name : '—', key, label: M('check.' + key, labelParams),
    status: ok === true ? 'ok' : ok === false ? 'bad' : ok === 'note' ? 'note' : 'warn', value: null, limit: null, unit: null, text, notes: notes || [], ...extra,
  });
  // a site from the generator or old tool B has its setbacks; one from the start screen has only the plot size (the house
  // drawn from a photo or by hand has no known place on its land): then the coverage only, no setback check
  const placed0 = !!(site && ['setF', 'setS', 'setB'].every((k) => Number.isFinite(site[k])));
  const b = placed0 ? buildable(site) : null; const plotA = site && +site.W > 0 && +site.D > 0 ? +site.W * +site.D : null;
  if (!site) add(0, null, 'site.missing', 'warn', M('site.notEntered'), [M('site.notEntered.note')]);
  const W = floors.map((fl, fi) => { const runs = buildWalls(fl, opts.mode === 'B' ? { snap: 0 } : {}); return { runs, placed: placeOpenings(fl, floorH(project, fi), runs, tallLimit(project, fi)).placed }; });
  // a window through two storeys (rise 2) needs no floor over it: just inside it, the floor above is a void or a stair
  floors.forEach((fl, fi) => {
    for (const p of W[fi].placed) {
      if (!risesAbove(p, floorH(project, fi))) continue;
      const r = p.run, ux = (r.x2 - r.x1) / r.len, uy = (r.y2 - r.y1) / r.len; const px = r.x1 + ux * p.pos - r.nrm[0] * 0.3, py = r.y1 + uy * p.pos - r.nrm[1] * 0.3;
      const q = floors[fi + 1] && floors[fi + 1].rooms.find((x) => inPoly(x.poly, px, py)); const ok = !!q && (q.type === 'void' || q.type === 'stairs');
      add(fi, fl.rooms.find((x) => x.id === p.op.room) || null, 'tallGlass.open', ok, M(ok ? 'tallGlass.ok' : 'tallGlass.solid', { above: q ? q.name : '' }), []);
    }
  });
  // v3: room sizes are the clear floor between the wall faces (geometry/clear.js); B's port keeps the polygon areas
  const T = opts.mode === 'B' ? null : planWalls(project);

  floors.forEach((fl, fi) => {
    const { runs, placed } = W[fi]; const C = T ? clearRooms(fl, T, runs) : null; const mainsAll = fl.rooms.filter((r) => r.partOf == null);
    const rectsOf = (r) => fl.rooms.filter((q) => groupId(fl, q) === r.id);
    const mains = mainsAll.filter((r) => !['shaft', 'stairs', 'void', 'terrace', 'open'].includes(r.type));
    // rule w1 (B `party`): exterior vertical run on a side boundary with < 1 m setback
    const party = (x) => {
      if (!b || !site.rules || site.rules.w1 === false || x.rooms[1] != null || x.dir !== 'v') return false;
      return (Math.abs(x.x1 - b.x0) < 1e-6 && site.setS < partyMin) || (Math.abs(x.x1 - b.x1) < 1e-6 && site.setS + (site.passage || 0) < partyMin);
    };
    // --- areas, minimum dimension, window ratio, cross ventilation
    for (const r of mains) {
      const kind = bKind(r); const rects = rectsOf(r); const A = C ? C.group(r.id) : rects.reduce((s, q) => s + area(q.poly), 0);
      const widths = rects.map((q) => (C ? C.rooms.get(q.id).minWidth : minWidth(q.poly))); const minDim = Math.min(...widths), maxDim = Math.max(...widths);
      const need = minAreaFor(kind, r.role || null, m, ov);
      if (need != null) add(fi, r, 'area.min', A + eps >= need, M('area.vsMin', { area: A, min: need }), [], { value: A, limit: need, unit: 'm²' });
      if (kind === 'bed') add(fi, r, 'bed.minDim', maxDim + eps >= m.bedDim, M('length.m', { v: maxDim }), [], { value: maxDim, limit: m.bedDim, unit: 'm' });
      if (kind === 'corridor') add(fi, r, 'corridor.width', minDim + eps >= m.corr, M('length.m', { v: minDim }), [], { value: minDim, limit: m.corr, unit: 'm' });
      if (!habitable(kind, r.role || null)) continue;
      const wins = [], sides = new Set();
      for (const { op, run } of placed) {
        if (run.rooms[0] !== r.id || !run.ext) continue;
        if (op.type === 'window') { wins.push(op); sides.add(run.dir + ':' + run.nrm.join(',')); } else sides.add('door:' + run.dir + ':' + run.nrm.join(','));
      }
      // a double-height void above this room lights it through its own high windows (counted for the room below)
      const up = floors[fi + 1]; let viaVoid = 0;
      if (up) {
        const ovl = (P, Q) => { const a = bbox(P), c = bbox(Q); return Math.max(0, Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0)) * Math.max(0, Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0)); };
        for (const v of up.rooms.filter((q) => q.type === 'void' && rects.some((q2) => ovl(q.poly, q2.poly) > voidMin))) {
          for (const { op, run } of W[fi + 1].placed) if (run.ext && run.rooms[0] === v.id && op.type === 'window') { wins.push(op); viaVoid += op.w * op.h; sides.add('void:' + run.dir + ':' + run.nrm.join(',')); }
        }
      }
      const openRuns = runs.filter((x) => x.ext && x.rooms[0] === r.id && !party(x)), onShaft = openRuns.some((x) => x.shaft || x.rooms[1] != null);
      const noWinNote = openRuns.length ? M('window.none.wallFree', { onShaft }) : M('window.none.noWall');
      const g = wins.reduce((t, o) => t + o.w * o.h, 0);
      add(fi, r, 'window.ratio', g / A + 1e-6 >= wfr, M('window.ratio.value', { ratio: g / A, area: g }), [...(viaVoid ? [M('window.viaVoid', { area: viaVoid })] : []), ...(g > 0 ? [] : [noWinNote])],
        { value: g / A, limit: wfr, unit: '-', windowArea: g, viaVoid, floorArea: A });
      const winSides = [...sides].filter((x) => !x.startsWith('door')); const allSides = [...sides];
      // outside walls by direction; v3 counts only those long enough for a window (checks.minWindowWall), B counts all
      const wallLen = new Map(); for (const x of openRuns) { const k = x.dir + ':' + x.nrm.join(','); wallLen.set(k, (wallLen.get(k) || 0) + x.len); }
      const extWalls = [...wallLen.values()].filter((L) => L + 1e-9 >= minWall).length;
      const oneWall = extWalls < 2 && opts.mode !== 'B'; // only one outside wall: cannot be cross-ventilated by its layout
      add(fi, r, 'vent.cross', winSides.length >= 2 ? true : oneWall ? 'note' : (allSides.length >= 2 ? 'warn' : (extWalls < 2 ? 'warn' : false)),
        M(winSides.length >= 2 ? 'vent.twoSides' : allSides.length >= 2 ? 'vent.windowAndDoor' : wins.length ? 'vent.oneWindow' : 'vent.noOpenings'),
        extWalls < 2 && winSides.length < 2 ? [M('vent.oneWall.note')] : [],
        { value: winSides.length, limit: 2, unit: 'walls with windows', openingWalls: allSides.length, exteriorWalls: extWalls });
    }
    // --- circulation graph: rooms = nodes, doors = edges, exterior doors = edge to "outside"
    const OUT = 'outside'; const nodes = new Map(); const openAir = new Set(fl.rooms.filter((r) => r.type === 'open').map((r) => r.id));
    for (const r of mainsAll) { if (r.type === 'shaft' || r.type === 'void' || r.type === 'open') continue; nodes.set(r.id, { r, kind: bKind(r), adj: new Set() }); }
    nodes.set(OUT, { kind: 'outside', adj: new Set() });
    const link = (a, c) => { nodes.get(a).adj.add(c); nodes.get(c).adj.add(a); };
    // v3: a ground-floor open-air space that a reading drew as a light well (type shaft) but that has a gate (a door or
    // doorless opening in its outside wall) or an outside wall on the street side is a front yard: a door into it is an
    // outside door (the usual Iraqi entrance through the front yard). Without either it stays a closed light well.
    const yards = new Set();
    if (fi === 0 && opts.mode !== 'B') {
      const box = floorBox(fl);
      for (const r of mainsAll) {
        if (r.type !== 'shaft') continue;
        const outer = (run) => run.rooms[0] === r.id && run.rooms[1] == null;
        const gate = placed.some(({ op, run }) => (op.type === 'door' || op.type === 'opening') && outer(run));
        const street = !!project.street && runs.some((run) => outer(run) && boxSide(run, box) === project.street);
        if (gate || street) yards.add(r.id);
      }
    }
    for (const { op, run } of placed) {
      if (op.type !== 'door' && op.type !== 'opening') continue;
      const a = run.rooms[0]; const c = run.rooms[1] == null || openAir.has(run.rooms[1]) || yards.has(run.rooms[1]) ? OUT : run.rooms[1];
      if (nodes.has(a) && nodes.has(c)) link(a, c);
    }
    for (const run of runs) { if (!run.rail || run.ext) continue; const a = run.rooms[0], c = run.rooms[1]; if (nodes.has(a) && nodes.has(c)) link(a, c); } // open side of a curved stair
    const bfs = (start, skip) => { const seen = new Set([start]); const q = [start]; while (q.length) { const n = q.shift(); for (const x of nodes.get(n).adj) { if (seen.has(x)) continue; if (skip && skip(x)) continue; seen.add(x); q.push(x); } } return seen; };
    const reach = bfs(OUT); const noBed = bfs(OUT, (id) => nodes.get(id).kind === 'bed');
    const nExt = nodes.get(OUT).adj.size; const hasExtDoor = nExt > 0;
    const upper = fi > 0 || (!hasExtDoor && fl.rooms.some((r) => r.type === 'stairs') && floors.length === 1);
    if (fi === 0 && !upper) add(fi, null, 'entry.extDoor', hasExtDoor, hasExtDoor ? M('entry.doors', { n: nExt }) : M('entry.none'), [], { value: nExt, limit: 1, unit: 'doors' });
    if (fi === 0 && upper) add(fi, null, 'entry.extDoor', 'warn', M('entry.upper'), [M('entry.upper.note')], { value: 0, limit: 1, unit: 'doors' });
    // a plan read from a picture: a room with no door path most often means a door the reading missed (follow-up 6)
    const noRoute = project.meta && project.meta.facade ? 'access.noRouteRead' : 'access.noRoute';
    const st = fl.rooms.find((r) => r.type === 'stairs'); const reachUp = upper && st ? bfs(st.id) : new Set();
    for (const [id, n] of nodes) {
      if (id === OUT || n.kind === 'open' || n.kind === 'part') continue;
      if (upper) { add(fi, n.r, 'access.fromStairs', st ? reachUp.has(id) : 'warn', M(st ? (reachUp.has(id) ? 'yes' : noRoute) : 'access.noStairs'), [], { value: st ? reachUp.has(id) : null }); continue; }
      add(fi, n.r, 'access.fromEntry', reach.has(id), M(reach.has(id) ? 'yes' : noRoute), [], { value: reach.has(id) });
      if (reach.has(id) && !noBed.has(id) && n.kind !== 'bed') {
        const onlyViaBed = [...n.adj].every((x) => nodes.get(x).kind === 'bed'); const ok = n.kind === 'bath' && onlyViaBed && n.adj.size === 1;
        add(fi, n.r, 'access.notViaBed', ok, M(ok ? 'access.ensuite' : 'access.viaBedOnly'), [], { value: ok });
      }
    }
    // --- guest path (Gulf): from the street to the majlis without crossing family space
    if (site && site.pattern === 'gulf' && fi === 0) {
      const fam = (id) => ['bed', 'hall', 'kitchen', 'dining', 'corridor', 'service'].includes(nodes.get(id).kind); const guestReach = bfs(OUT, fam);
      for (const [id, n] of nodes) if (n.kind === 'majlis') add(fi, n.r, 'guest.path', guestReach.has(id), M(guestReach.has(id) ? 'yes' : 'guest.crosses'), [], { value: guestReach.has(id) });
    }
    // --- rule w1: no window on a side wall shared with the neighbour
    if (b && site.rules && site.rules.w1 !== false) {
      const sideW = site.setS >= partyMin, sideE = (site.setS + (site.passage || 0)) >= partyMin;
      for (const { op, run } of placed) {
        if (op.type !== 'window' || run.rooms[1] != null || run.dir !== 'v') continue;
        const onW = Math.abs(run.x1 - b.x0) < 1e-6 && !sideW, onE = Math.abs(run.x1 - b.x1) < 1e-6 && !sideE;
        if (onW || onE) { const rm = fl.rooms.find((q) => q.id === run.rooms[0]); add(fi, rm || null, 'party.window', false, M('party.window.value', { w: op.w, h: op.h, side: onW ? 'W' : 'E' }), [M('party.window.note', { setback: partyMin })], { value: op.w * op.h, unit: 'm²', side: onW ? 'W' : 'E' }); }
      }
    }
    // --- built area vs plot and setbacks
    if (b || plotA) {
      const built = fl.rooms.filter((r) => r.type !== 'shaft' && r.type !== 'open');
      if (b) {
      const outside = built.filter((r) => { const q = bbox(r.poly); return q.x0 < b.x0 - 1e-6 || q.y0 < b.y0 - 1e-6 || q.x1 > b.x1 + 1e-6 || q.y1 > b.y1 + 1e-6; });
      add(fi, null, 'site.setbacks', outside.length === 0, outside.length ? M('setbacks.outside', { rooms: outside.map((r) => r.name) }) : M('setbacks.ok'), [], { value: outside.map((r) => r.id) });
      }
      if (fi === 0 && plotA) { const A = built.reduce((t, r) => t + area(r.poly), 0); const P = plotA; add(fi, null, 'site.coverage', true, M('coverage.value', { built: A, plot: P, ratio: A / P }), [], { value: A / P, limit: null, unit: '-', builtArea: A, plotArea: P }); }
    }
  });
  return res;
}
