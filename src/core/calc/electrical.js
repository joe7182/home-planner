// Electrical layout of a house: board, lights, switches, sockets, loads, cable routes along the walls, circuits,
// breakers, cables, voltage drop, maximum demand, main breaker and main cable. Ported from B v2.8 `generateElectrical`
// (house-plan-tool-v2.8.html) with its helpers (wallGraph + Dijkstra, inward, nearestRunOf, intoRoom, groupRects…).
//
//   mode 'B'  : B's rules exactly (tests/unit/electrical-legacy.test.js reproduces B's recorded output).
//   mode 'v3' : (default) the reviewer fixes: ambient factor Ca and grouping factor Cg in the cable choice
//               (Iz·Ca·Cg ≥ In), tank water heaters at 100 %, AC from the cooling result (opts.acByRoom), 50 m² check
//               on 20 A socket radials, AC 100 % labelled as a design rule; rooms identified by id (B: by name);
//               socket circuits made to meet that 50 m² limit (socketRadials: rooms whole, fewest circuits; B: 8 sockets
//               per circuit in order of distance, rooms cut anywhere).
//               Phase 7b (conventions, design-rule rows): downlights = max(lumen method, an even grid ≤ elec.light.maxSpacing
//               apart; inside the cove in a 'mixed' room); sitting rooms get sockets by elec.socketGap (calc/points.js);
//               the kitchen's own socket circuits also ≤ elec.circuit.maxSockets each.
//
// Rectangles: B handles rooms without `poly` (rectangles) differently from rooms with `poly` (cove = inset polygon,
// downlight grid clipped to the outline). In v3 every room is a polygon; an axis-aligned 4-corner polygon takes B's
// rectangle path. For B's own files this is exactly the set of rooms B saw as rectangles (all three fixtures).
//
// Output is plain data (no functions, no cycles), every room and circuit has a stable `key` ("f0/r12", "f0/L1").
import { buildWalls, groupId } from '../geometry/walls.js';
import { placeOpenings } from '../geometry/openings.js';
import { floorH, tallLimit } from '../geometry/heights.js';
import { r2 as R, area as polyArea, centroid, inPoly, isAxisRect, bbox, EPS } from '../geometry/polygon.js';
import { use } from '../assumptions/registry.js';
import { tr } from '../assumptions/trace.js';
import { roomLighting, downlightGrid, spacingGrid } from './lighting.js';
import { breakerFor, selectCable, caFor, cgFor } from './cables.js';
import { maxDemand } from './demand.js';
import { placeFloorPoints, houseRun } from './points.js';

// ---------------------------------------------------------------- kinds
/** B's name → kind words (B `KIND_WORDS`, checked in this order). */
export const B_KIND_WORDS = [['bed', /نوم/], ['bath', /حمام|تواليت|مرافق/], ['kitchen', /مطبخ/], ['majlis', /مجلس|ضيوف|استقبال/], ['corridor', /موزع/], ['service', /مستودع|ملابس|خزانة/], ['lobby', /مدخل|ردهة/], ['corridor', /ممر/], ['hall', /هول|صالة|جلوس|جلسة|معيشة|عائل/], ['dining', /طعام|سفرة/], ['service', /خادم|سائق|غسيل|مخزن/], ['garage', /كراج|مرآب|سيارة/], ['stairs', /درج/]];
/** B `kindOf` for a room whose file gave no kind (type first, then the name words, else 'room'). Returns B kind names. */
/** The room (its name) and the kind of point (its tag: socket, light, bed …) a point id names: ids are
 *  floor/room/tag+number (points.js). Messages say these, never the id. */
const pointWho = (rooms, id) => { const q = String(id).split('/'); if (q.length < 3) return { room: '', type: '' }; const r = (rooms || []).find((x) => x.id === q[1]); return { room: r ? r.name || '' : '', type: q[2].replace(/\d+$/, '') }; };

export function bKindFromName(room) {
  if (room.type === 'stairs') return 'stairs'; if (room.type === 'shaft') return 'open'; if (room.type === 'terrace') return 'terrace'; if (room.type === 'void') return 'void';
  for (const [k, re] of B_KIND_WORDS) if (re.test(room.name || '')) return k;
  return 'room';
}
const V3_TO_B = { living: 'hall', other: 'room', office: 'room' };
const B_TO_ROW = { hall: 'living', room: 'other' };
/** B kind of a v3 room (v3 kind mapped back: living → hall, other/office → room). */
export function bKindOf(room) {
  if (room.kind) return V3_TO_B[room.kind] || room.kind;
  return bKindFromName({ ...room, name: '' });
}
/** Registry row kind for v3 mode. */
function v3RowKind(room) {
  if (room.type === 'stairs') return 'stairs';
  if (room.type === 'terrace' || room.type === 'open') return 'terrace';
  const k = room.kind || 'other'; return k === 'office' ? 'other' : k;
}

// ---------------------------------------------------------------- geometry helpers (B)
/** B's shape of a room: rectangle {x,y,w,h} for an axis-aligned 4-corner polygon, else the polygon with its rounded box. */
function shapeOf(room) {
  const b = bbox(room.poly); const x = R(b.x0), y = R(b.y0); const box = { x, y, w: R(b.x1 - x), h: R(b.y1 - y) };
  return isAxisRect(room.poly) ? { rect: box, box, poly: null } : { rect: null, box, poly: room.poly };
}
const areaOfShape = (s, room) => (s.rect ? s.rect.w * s.rect.h : polyArea(room.poly));
const centroidOfShape = (s) => (s.rect ? [s.rect.x + s.rect.w / 2, s.rect.y + s.rect.h / 2] : centroid(s.poly));

/** A point 0.5 m in from corner k of P toward its centroid (B `inward`). */
export function inward(P, k) {
  const [gx, gy] = centroid(P); const v = P[k % P.length]; const d = Math.hypot(gx - v[0], gy - v[1]) || 1; const s = Math.min(0.5, d / 2);
  return [v[0] + (gx - v[0]) / d * s, v[1] + (gy - v[1]) / d * s];
}
/** Nearest wall run to (x, y) (B `nearestRunOf`; the first run wins a tie, so run order matters). */
export function nearestRunOf(runs, x, y, pred = () => true) {
  let best = null, bd = Infinity;
  for (const run of runs) {
    if (!pred(run)) continue;
    const dx = run.x2 - run.x1, dy = run.y2 - run.y1, t = Math.max(0, Math.min(1, ((x - run.x1) * dx + (y - run.y1) * dy) / (run.len * run.len)));
    const d = Math.hypot(x - (run.x1 + dx * t), y - (run.y1 + dy * t)); if (d < bd) { bd = d; best = { run, pos: t * run.len, d }; }
  }
  return best;
}

/**
 * Runs in B's order. v3 `buildWalls` sorts runs by key; B kept them in the order its edge loop met them (rooms in file
 * order, edges in polygon order). B breaks ties (equal wall lengths, equidistant walls) by that order, so the layout
 * depends on it. This rebuilds B's order from the same pieces B's step 2 makes.
 */
export function bRunOrder(floor, runs) {
  const E = [];
  for (const r of floor.rooms) {
    const g = groupId(floor, r); const P = r.poly;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < EPS) continue;
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len; let nx = -uy, ny = ux;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!inPoly(P, mx + nx * 1e-3, my + ny * 1e-3)) { nx = -nx; ny = -ny; }
      E.push({ ax: a[0], ay: a[1], len, ux, uy, nx, ny, g });
    }
  }
  const first = new Map(); let idx = 0;
  const onRun = (run, x, y) => { const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const t = (x - run.x1) * ux + (y - run.y1) * uy; return t > -1e-6 && t < run.len + 1e-6 && Math.abs((x - run.x1) * uy - (y - run.y1) * ux) < 1e-5; };
  for (const e of E) {
    const ov = [];
    for (const f of E) {
      if (f === e || Math.abs(e.ux * f.uy - e.uy * f.ux) > 1e-6 || Math.abs((f.ax - e.ax) * e.uy - (f.ay - e.ay) * e.ux) > 1e-5 || e.nx * f.nx + e.ny * f.ny >= 0) continue;
      const t1 = (f.ax - e.ax) * e.ux + (f.ay - e.ay) * e.uy, t2 = t1 + f.len * (f.ux * e.ux + f.uy * e.uy);
      const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(e.len, Math.max(t1, t2)); if (hi - lo > EPS) ov.push([lo, hi, f.g]);
    }
    const bp = [0, e.len, ...ov.flatMap((o) => [o[0], o[1]])].sort((a, b) => a - b); const ts = [];
    for (const t of bp) if (!ts.length || t - ts[ts.length - 1] > EPS) ts.push(t);
    for (let k = 0; k + 1 < ts.length; k++) {
      const tm = (ts[k] + ts[k + 1]) / 2; const o = ov.find((o) => tm > o[0] && tm < o[1]); const other = o ? o[2] : null;
      if (other === e.g) continue;
      const x = e.ax + e.ux * tm, y = e.ay + e.uy * tm; idx++;
      const cands = runs.filter((rn) => onRun(rn, x, y));
      // the run this piece became: same pair of rooms, and its normal points away from rooms[0] (B step 3)
      const dot = (rn) => rn.nrm[0] * e.nx + rn.nrm[1] * e.ny;
      // (pair [own, other] first; B swaps the pair only for terrace/shaft/void/rail walls)
      const run = cands.find((rn) => rn.rooms[0] === e.g && rn.rooms[1] === other && dot(rn) < 0) || cands.find((rn) => rn.rooms[0] === other && rn.rooms[1] === e.g && dot(rn) > 0)
        || cands.find((rn) => rn.rooms[0] === e.g || rn.rooms[1] === e.g) || cands[0];
      if (run && !first.has(run)) first.set(run, idx);
    }
  }
  const lineKey = (e) => {
    let line; if (e.dir === 'h') line = 'h:' + e.y1; else if (e.dir === 'v') line = 'v:' + e.x1;
    else { const ux = (e.x2 - e.x1) / e.len, uy = (e.y2 - e.y1) / e.len; line = 'd:' + ux.toFixed(5) + ',' + uy.toFixed(5) + ':' + (ux * e.y1 - uy * e.x1).toFixed(4); }
    const flags = ['ext', 'shaft', 'shaftOuter', 'parapet', 'fence', 'rail', 'open'].map((k) => (e[k] ? 1 : 0)).join('');
    return line + ':' + flags + ':' + [e.rooms[0], e.rooms[1]].map(String).sort().join('|') + ':' + e.nrm.join(',');
  };
  const groupFirst = new Map();
  for (const run of runs) { const lk = lineKey(run); const f = first.get(run) ?? Infinity; if (!groupFirst.has(lk) || f < groupFirst.get(lk)) groupFirst.set(lk, f); }
  const tAlong = (r) => (r.x1 * (r.x2 - r.x1) + r.y1 * (r.y2 - r.y1)) / r.len;
  return runs.map((run, i) => ({ run, i, g: groupFirst.get(lineKey(run)), lk: lineKey(run) }))
    .sort((a, b) => a.g - b.g || (a.lk === b.lk ? tAlong(a.run) - tAlong(b.run) : (a.lk < b.lk ? -1 : 1)) || a.i - b.i).map((x) => x.run);
}

// ---------------------------------------------------------------- wall graph + Dijkstra (B `wallGraph`)
function wallGraph(runs) {
  const nodes = new Map(); const key = (x, y) => R(x) + ',' + R(y);
  const add = (x, y) => { const k = key(x, y); if (!nodes.has(k)) nodes.set(k, { x: R(x), y: R(y), adj: [] }); return k; };
  const link = (a, b) => { const A = nodes.get(a), B = nodes.get(b); const d = Math.hypot(A.x - B.x, A.y - B.y); A.adj.push([b, d]); B.adj.push([a, d]); };
  const cache = new Map();
  return {
    nodes,
    addOnRun(run, pos) { const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; return add(run.x1 + ux * pos, run.y1 + uy * pos); },
    finish() {
      for (const run of runs) { add(run.x1, run.y1); add(run.x2, run.y2); }
      // every node lying on a run (another wall's end, a door, a fixture) splits that run so cables can turn there
      for (const run of runs) {
        const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const pts = [];
        for (const [k, n] of nodes) { const t = (n.x - run.x1) * ux + (n.y - run.y1) * uy; if (t < -1e-6 || t > run.len + 1e-6) continue; const px = run.x1 + ux * t, py = run.y1 + uy * t; if (Math.hypot(px - n.x, py - n.y) < 1e-6) pts.push([t, k]); }
        pts.sort((a, b) => a[0] - b[0]); for (let i = 1; i < pts.length; i++) if (pts[i][1] !== pts[i - 1][1]) link(pts[i - 1][1], pts[i][1]);
      }
    },
    dijkstra(src) {
      if (cache.has(src)) return cache.get(src);
      const dist = new Map([[src, 0]]), prev = new Map(); const Q = new Set([src]); const done = new Set();
      while (Q.size) {
        let u = null, du = Infinity; for (const k of Q) { const d = dist.get(k); if (d < du) { du = d; u = k; } }
        Q.delete(u); done.add(u);
        for (const [v, w] of nodes.get(u).adj) { if (done.has(v)) continue; const nd = du + w; if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); Q.add(v); } }
      }
      const res = { dist, prev }; cache.set(src, res); return res;
    },
    path(prev, src, dst) { const p = [dst]; while (p[0] !== src) { const q = prev.get(p[0]); if (q == null) return null; p.unshift(q); } return p.map((k) => [nodes.get(k).x, nodes.get(k).y]); },
  };
}

// ---------------------------------------------------------------- configuration
const KINDS = ['bed', 'living', 'majlis', 'dining', 'kitchen', 'bath', 'corridor', 'lobby', 'stairs', 'terrace', 'service', 'garage', 'other'];
const NOT_B = { key: 'elb.in.notAppliedB' }; // Ca/Cg in mode B: B applied no correction factors
/** Socket circuits (Table A2's standard circuits): the general radials, the kitchen's, the washing machine's own. */
export const SOCKET_TYPES = ['sockets', 'kitchen-sockets', 'washer'];
/** Fixed power loads: each on a circuit of its own, wired no smaller than elec.cable.practiceMin.power (v3). */
const FIXED_LOADS = ['ac', 'water-heater', 'cooker'];
const LABEL = { lighting: 'إنارة', 'kitchen-sockets': 'أفياش مطبخ', sockets: 'أفياش', washer: 'غسالة', ac: 'مكيف', 'water-heater': 'سخان', cooker: 'فرن/طباخ' };

function readConfig(ov, mode) {
  const U = (k) => use(k, ov); const v = (k) => U(k).value;
  const cfg = {
    lux: Object.fromEntries(KINDS.map((k) => [k, v('elec.lux.' + k)])), style: v('elec.style'), cct: v('elec.cct'), sockets: v('elec.sockets'),
    lmFitting: v('elec.light.lmFitting'), efficacy: v('elec.light.efficacy'), uf: v('elec.light.uf'), mf: v('elec.light.mf'),
    maxSpacing: v('elec.light.maxSpacing'), circulation: v('elec.light.circulation'), mainKinds: mode === 'v3' ? v('elec.light.mainKinds') : {}, washer: mode === 'B' ? 'shared' : v('elec.washerCircuit'), keepAway: v('elec.place.keepAway'), socketGap: v('elec.socketGap'), socketGapKinds: v('elec.socketGap.kinds'), twoWay: v('elec.switch.twoWay'), rcd: v('elec.rcd'),
    lmPerM: v('elec.strip.lmPerM'), wPerM: v('elec.strip.wPerM'), ufLine: v('elec.strip.uf'), coveInset: v('elec.strip.coveInset'), minWidth: v('elec.strip.minWidth'),
    lay: v('elec.layout'), volt: mode === 'B' ? v('elec.volt.B') : v('supply.voltage'), method: v('elec.method'),
    maxLightRooms: v('elec.circuit.maxLightRooms'), maxLightW: v('elec.circuit.maxLightW'), maxSockets: v('elec.circuit.maxSockets'), socketA: v('elec.circuit.socketA'),
    mcb: v('elec.mcb'), mainMcb: v('elec.mainMcb'), table: v('elec.cableTable'), vdLimit: v('elec.vdLimit'),
    heaterW: v('elec.load.heaterW'), ovenW: v('elec.load.ovenW'), acByArea: v('elec.load.acByArea'), acKinds: v('elec.load.acKinds'),
    slabT: Math.max(0.08, v('cooling.slabThickness')),
    demand: {
      lighting: v('elec.demand.lighting'), sockets: v('elec.demand.sockets'), socketsBy: mode === 'B' ? 'circuits' : v('elec.demand.socketsBy'), cooker: v('elec.demand.cooker'), ac: v('elec.demand.ac'), extra: v('elec.demand.extra'),
      heaters: mode === 'B' || v('elec.demand.heaterType') === 'instantaneous' ? { type: 'instantaneous', ...v('elec.demand.heatersInstant') } : { type: 'storage', factor: v('elec.demand.heatersStorage') },
    },
    place: { z: v('elec.place.z'), offsets: v('elec.place.offsets'), under: v('elec.place.underWindow') }, bathZones: v('elec.bathZones'), furniture: v('elec.furniture'),
    ambient: v('elec.ambient'), nGroup: v('elec.grouping.n'), CaTable: v('elec.Ca.table'), CgTable: v('elec.Cg.table'), radialArea: v('elec.socketRadial.maxArea'), socketsByArea: v('elec.socketsByArea'),
    outdoor: v('elec.outdoor'), poolKeep: v('elec.pool.keepOut'), cableMin: v('elec.cable.practiceMin'), parapetH: v('qty.parapetHeight'),
  };
  const usedOf = (list) => list.map(U);
  return { cfg, usedOf };
}

// ---------------------------------------------------------------- main
/**
 * @param project v4 project
 * @param cfgOverrides registry overrides {key: value} (merged over project.assumptions)
 * @param opts {mode:'v3'|'B', acByRoom?:{roomId:{btu,amps}}, kindOf?:(room)=>B kind (mode B only), voltRow?: the project's supply-voltage row, slabT?: slab thickness of the chosen roof (m) — both v3 only}
 * @returns {mode, floors:[{id,name,board,rooms,points,circuits,demand,IbDiv,IbDesign,IbTotal,mainIn,mainCable,pointCount,pointsByType,warnings,trace}], warnings, cable:{ambient,Ca,Cg,…}}
 */
export function generateElectrical(project, cfgOverrides = {}, opts = {}) {
  const mode = opts.mode === 'B' ? 'B' : 'v3';
  const ov = { ...(project.assumptions || {}), ...cfgOverrides };
  const { cfg, usedOf: usedOf0 } = readConfig(ov, mode);
  // derived inputs from the results layer (not user changes): the project's supply voltage (opts.voltRow: its row, with
  // the country source) and the slab of the chosen roof (opts.slabT). Without them the registry rows are used.
  if (mode === 'v3' && opts.voltRow) cfg.volt = opts.voltRow.value;
  if (mode === 'v3' && opts.slabT != null) cfg.slabT = opts.slabT;
  const usedOf = (list) => usedOf0(list).map((r) => (r.key === 'supply.voltage' && mode === 'v3' && opts.voltRow ? opts.voltRow : r));
  const lay = cfg.lay;
  const out = { mode, floors: [], warnings: [], board: null, cable: null };
  const warn = (code, text, extra = {}) => { const w = { code, text, ...extra }; out.warnings.push(w); return w; };

  // ---- rating factors (v3) — one value for the whole installation, shown in every circuit trace
  let Ca = 1, Cg = 1, caInfo = null, cgInfo = null;
  if (mode === 'v3') {
    caInfo = caFor(cfg.ambient, cfg.CaTable); cgInfo = cgFor(cfg.nGroup, cfg.CgTable);
    Ca = caInfo.Ca ?? 0; Cg = cgInfo.Cg;
    if (caInfo.outside) warn('ambient-outside-table', `cable ambient ${cfg.ambient} °C is above BS 7671 Table 4B1 (max ${cfg.CaTable[cfg.CaTable.length - 1][0]} °C): no cable can be chosen`);
    if (cfg.ambient < 40) warn('ambient-low', `cable ambient set to ${cfg.ambient} °C, below 40 °C: walls and roof spaces in Iraq and the Gulf are usually hotter in summer; cables may be undersized`);
    if (cgInfo.outside) warn('grouping-outside-table', `${cfg.nGroup} grouped circuits is beyond Table 4C1 as entered (max ${cgInfo.rowN}); Cg ${cgInfo.Cg} used`);
    out.cable = {
      ambient: cfg.ambient, Ca: caInfo.Ca, CaRowT: caInfo.rowT, nGrouped: cfg.nGroup, Cg, CgRowN: cgInfo.rowN,
      trace: tr(Ca * Cg, '-', 'elec.Ca·Cg', { ambient: cfg.ambient, Ca: caInfo.Ca, CaTableRow: caInfo.rowT, nGrouped: cfg.nGroup, Cg, CgTableColumn: cgInfo.rowN }, {
        refs: ['BS 7671:2018 Table 4B1 (70 °C thermoplastic)', 'BS 7671:2018 Table 4C1 (bunched / enclosed)'], assumptions: usedOf(['elec.ambient', 'elec.Ca.table', 'elec.grouping.n', 'elec.Cg.table']),
      }),
    };
  }
  const acByRoom = mode === 'v3' ? (opts.acByRoom || {}) : {};

  project.floors.forEach((fl, fi) => {
    // each floor its own wall height (geometry/heights.js): ceiling lights, drops and the riser to the floor below
    const H = floorH(project, fi); const Hdown = floorH(project, Math.max(0, fi - 1));
    // v3 (Phase 4 corrections): cables run on the house's own walls only, never along a fence, a parapet or a railing
    // (a point on one is reached by a straight outdoor leg from the nearest house wall)
    const runs = bRunOrder(fl, buildWalls(fl, mode === 'B' ? { snap: 0 } : {})); const gRuns = mode === 'v3' ? runs.filter(houseRun) : runs; const g = wallGraph(gRuns);
    const placed = placeOpenings(fl, H, runs, tallLimit(project, fi)).placed;
    const doorsAll = placed.filter((p) => p.op.type === 'door').map((p) => ({ o: { ...p.op, pos: p.pos }, run: p.run }));
    const F = { id: fl.id, name: fl.name, rooms: [], points: [], circuits: [], board: null, warnings: [] };
    const fwarn = (code, text, extra = {}) => { const w = warn(code, text, { floor: fl.id, ...extra }); F.warnings.push(w); };
    const roomById = new Map(fl.rooms.map((r) => [r.id, r]));
    const kindR = (r) => (mode === 'B' ? (B_TO_ROW[(opts.kindOf || bKindOf)(r)] || (opts.kindOf || bKindOf)(r)) : v3RowKind(r));
    const kindCache = new Map(); const kindOf = (r) => { if (!kindCache.has(r.id)) kindCache.set(r.id, kindR(r)); return kindCache.get(r.id); };
    const shapes = new Map(fl.rooms.map((r) => [r.id, shapeOf(r)]));
    const groupRects = (room) => { const gid = groupId(fl, room); return fl.rooms.filter((q) => groupId(fl, q) === gid); };
    const mains = fl.rooms.filter((r) => r.partOf == null && r.type !== 'shaft' && r.type !== 'void');
    const rkey = (r) => (mode === 'B' ? r.name : r.id); // B groups points by room name (rooms with one name merge); v3 by id

    // --- board (rule): ground floor → lobby (else living, corridor, garage) wall, 1.5 m from the outside door; never in
    // a bedroom, bath or kitchen; upper floors → sub-board on the wall nearest the board below
    if (fi === 0) {
      const extDoors = doorsAll.filter((d) => d.run.rooms[1] == null);
      let host = null, run = null, pos = 0; const pref = ['lobby', 'living', 'corridor', 'garage'];
      const rank = (d) => { const k = pref.indexOf(kindOf(roomById.get(d.run.rooms[0]))); return k < 0 ? 99 : k; };
      let pick = [...extDoors].sort((a, b) => rank(a) - rank(b))[0]; const pickedBad = pick && rank(pick) >= 99; if (pickedBad) pick = null;
      if (pick) { run = pick.run; host = roomById.get(run.rooms[0]); pos = Math.min(run.len - lay.boardEnd, Math.max(lay.boardEnd, pick.o.pos + pick.o.w / 2 + lay.boardFromDoor)); if (pos > run.len - lay.boardEnd) pos = Math.max(lay.boardEnd, pick.o.pos - pick.o.w / 2 - lay.boardFromDoor); }
      else {
        host = mains.find((r) => ['lobby', 'living', 'corridor'].includes(kindOf(r))) || mains[0];
        if (host) { const near = nearestRunOf(runs, ...centroidOfShape(shapes.get(host.id)), (r) => r.rooms[0] === host.id); if (near) { run = near.run; pos = near.pos; } }
        fwarn(pickedBad ? 'board-door-room' : 'board-no-door', pickedBad ? ('الباب الخارجي في غرفة لا تصلح للوحة؛ وُضعت اللوحة على حائط ' + (host ? host.name : '') + '.') : ('لا باب خارجي: وُضعت اللوحة على حائط ' + (host ? host.name : '') + '. ضع الباب أولاً.'), { room: host ? host.id : null, key: pickedBad ? 'elb.w.boardDoorRoom' : 'elb.w.boardNoDoor', params: { floor: fl.name, room: host ? host.name : '' } });
      }
      if (!run) { fwarn('board-no-wall', 'لا حوائط، لا لوحة.', { key: 'elb.w.boardNoWall', params: { floor: fl.name } }); out.floors.push(finishFloor(F)); return; }
      const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len;
      F.board = { x: R(run.x1 + ux * pos), y: R(run.y1 + uy * pos), runKey: run.key, pos, room: host ? host.name : '', roomId: host ? host.id : null, h: lay.boardZ, main: true };
      out.board = F.board;
    } else {
      const b0 = out.board; if (!b0) { out.floors.push(finishFloor(F)); return; }
      const near = nearestRunOf(gRuns, b0.x, b0.y); if (!near) { out.floors.push(finishFloor(F)); return; }
      const run = near.run; const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const host = roomById.get(run.rooms[0]) || {};
      F.board = { x: R(run.x1 + ux * near.pos), y: R(run.y1 + uy * near.pos), runKey: run.key, pos: near.pos, room: host.name, roomId: host.id ?? null, h: lay.boardZ, main: false, riser: R(Hdown + cfg.slabT + Math.hypot(b0.x - run.x1 - ux * near.pos, b0.y - run.y1 - uy * near.pos)) };
    }
    let bRun = runs.find((x) => x.key === F.board.runKey); let bKey = g.addOnRun(bRun, F.board.pos);
    const P = (pt) => { F.points.push(pt); return pt; };

    // --- per room: lighting (lumen method), switch, sockets, loads
    for (const r of mains) {
      const kind = kindOf(r); const rects = groupRects(r); const A = rects.reduce((s, q) => s + areaOfShape(shapes.get(q.id), q), 0);
      const lux = cfg.lux[kind] ?? cfg.lux.other; const luxKey = 'elec.lux.' + (cfg.lux[kind] != null ? kind : 'other');
      const main = rects.reduce((a, c) => (areaOfShape(shapes.get(c.id), c) > areaOfShape(shapes.get(a.id), a) ? c : a), rects[0]);
      const S = shapes.get(main.id); const box = S.box; const shapeP = S.poly;
      // v3 (Phase 4, second corrections, elec.light.mainKinds): a habitable room never has its cove strip alone; it is lit
      // as "mixed", the strip plus a main grid of downlights inside the cove
      const style0 = cfg.style[kind] || 'spot'; const mainFix = style0 === 'line' && cfg.mainKinds[kind] === true;
      const L = roomLighting(lux, A, mainFix ? 'mixed' : style0, S.rect ? { rect: S.rect } : { poly: shapeP }, cfg);
      // downlights: B's grid of the lumen-method count over the room. v3 (Phase 7b): the field is the room, or the inside
      // of the cove in a "mixed" room; the count is the larger of the lumen method and the even grid at most
      // elec.light.maxSpacing apart (a convention: comparable density between rooms, the reason shown per room)
      let grid, lightRule = null;
      if (mode === 'v3' && L.style !== 'line') {
        const cv = L.cove; const cb = cv && cv.poly ? bbox(cv.poly) : null;
        const fBox = cv ? (cv.rect || { x: cb.x0, y: cb.y0, w: cb.x1 - cb.x0, h: cb.y1 - cb.y0 }) : box; const fPoly = cv ? (cv.rect ? null : cv.poly) : shapeP; const fIn = cv ? 0 : lay.downlightInset;
        // stairs, corridors and lobbies: a wider grid (elec.light.circulation), the lumen method still decides when it asks for more
        const circ = cfg.circulation.kinds.includes(kind); const ms = circ ? cfg.circulation.maxSpacing : cfg.maxSpacing;
        const sp = spacingGrid(ms, fBox, fPoly, fIn); const nLumen = L.nFit;
        if (sp.length > nLumen) { grid = sp; L.nFit = sp.length; } else grid = downlightGrid(nLumen, fBox, fPoly, fIn);
        L.watts = R(L.nFit * cfg.lmFitting / cfg.efficacy + L.stripW);
        lightRule = { by: sp.length > nLumen ? 'spacing' : 'lumen', nLumen, nSpacing: sp.length, maxSpacing: ms, circulation: circ, field: cv ? 'cove' : 'room', ...(mainFix ? { mainLight: true } : {}),
          luxEst: R((L.nFit * cfg.lmFitting * cfg.uf * cfg.mf + L.stripLm) / A), m2PerLight: R(A / L.nFit) };
      } else {
        grid = downlightGrid(L.nFit, box, shapeP, lay.downlightInset);
        if (mode === 'v3') lightRule = { by: 'line', nLumen: 0, nSpacing: 0, maxSpacing: cfg.maxSpacing, field: 'cove', luxEst: R(L.stripLm / A), m2PerLight: null };
      }
      // v3 (Phase 4 corrections, elec.outdoor): an open-air space with no ceiling gets no ceiling light (its wall lights
      // are placed with the wall points); a pool space gets no point at all (elec.pool.keepOut)
      const air = mode === 'v3' && (r.type === 'open' || r.type === 'terrace');
      const isPool = air && r.type === 'open' && r.kind === 'pool';
      const noCeil = air && !(r.type === 'terrace' && r.cover) && !(r.type === 'open' && cfg.outdoor.coveredKinds.includes(r.kind));
      if (noCeil) { grid = []; L.cove = null; L.short = 0; }
      const room = {
        key: `${fl.id}/${r.id}`, id: r.id, name: r.name, kind: mode === 'B' ? kind : (r.type === 'room' && r.kind ? r.kind : kind), area: R(A), lux, lumens: R(L.lumens), style: L.style, nFit: L.nFit,
        stripM: L.stripM, stripLm: R(L.stripLm), short: L.short, watts: L.watts, cct: cfg.cct[kind] || cfg.cct.other, sockets: 0, ac: null, heater: 0, oven: 0, warnings: [],
        ...(lightRule ? { lightRule } : {}), ...(air ? { air: true } : {}), ...(noCeil ? { noCeiling: true } : {}), ...(isPool ? { pool: true } : {}),
      };
      room.trace = tr(room.watts, 'W', 'elec.roomLighting', {
        lux, areaM2: A, requiredLm: L.lumens, style: L.style, downlights: L.nFit, lmPerDownlightEffective: cfg.lmFitting * cfg.uf * cfg.mf,
        stripM: L.stripM, stripLmEffective: L.stripLm, shortLm: L.short, shape: S.rect ? 'rectangle' : 'polygon',
        ...(lightRule && lightRule.by !== 'line' ? { downlightsByLumenMethod: lightRule.nLumen, downlightsBySpacing: lightRule.nSpacing, maxSpacingM: lightRule.maxSpacing, downlightField: { key: lightRule.field === 'cove' ? 'elb.in.fieldCove' : 'elb.in.fieldRoom' }, decidedBy: { key: lightRule.by === 'spacing' ? 'elb.in.bySpacing' : 'elb.in.byLumen' }, luxEstimated: lightRule.luxEst } : {}),
      }, { refs: ['lumen method: n = ⌈E·A / (Φ·UF·MF)⌉; strip lm = length × lm/m × UF(indirect) × MF', ...(lightRule && lightRule.by !== 'line' ? ['v3: n = max(lumen method, ⌈w/s⌉ × ⌈h/s⌉ grid of the field)'] : [])], assumptions: usedOf([luxKey, 'elec.style', ...(L.style === 'spot' ? ['elec.light.lmFitting', 'elec.light.efficacy', 'elec.light.uf', 'elec.light.mf'] : ['elec.strip.lmPerM', 'elec.strip.wPerM', 'elec.strip.uf', 'elec.strip.coveInset', 'elec.strip.minWidth', 'elec.light.lmFitting', 'elec.light.efficacy', 'elec.light.uf', 'elec.light.mf']), ...(lightRule && lightRule.by !== 'line' ? ['elec.light.maxSpacing'] : []), ...(mainFix ? ['elec.light.mainKinds'] : [])]) });
      if (L.short > 0) { fwarn('strip-short', fl.name + ': ' + r.name + ' شريط اللاين لايت وحده يعطي ' + L.stripLm.toFixed(0) + ' لومن من ' + L.lumens.toFixed(0) + ' المطلوبة؛ اختر «لاين لايت + سبوتات» أو شريطاً أقوى.', { room: r.id, key: 'elb.w.stripShort', params: { floor: fl.name, room: r.name, lm: +L.stripLm.toFixed(0), need: +L.lumens.toFixed(0) } }); }
      const base = { room: r.name, roomId: r.id, rk: rkey(r) };
      if (L.cove) {
        if (L.cove.rect) P({ type: 'strip', ...base, x: L.cove.rect.x, y: L.cove.rect.y, cw: L.cove.rect.w, ch: L.cove.rect.h, m: L.stripM, w: L.stripW, z: H - 0.1 });
        else { const xs = L.cove.poly.map((q) => q[0]), ys = L.cove.poly.map((q) => q[1]); P({ type: 'strip', ...base, x: R(Math.min(...xs)), y: R(Math.min(...ys)), cw: R(Math.max(...xs) - Math.min(...xs)), ch: R(Math.max(...ys) - Math.min(...ys)), path: L.cove.poly.map((q) => [R(q[0]), R(q[1])]), m: L.stripM, w: L.stripW, z: H - 0.1 }); }
      }
      for (const q of grid) P({ type: 'light', ...base, x: R(q[0]), y: R(q[1]), w: R(cfg.lmFitting / cfg.efficacy), z: H });

      // switch: inside the room beside the latch side of its first door
      const doors = doorsAll.filter((x) => x.run.rooms[0] === r.id || x.run.rooms[1] === r.id);
      const putSwitch = ({ o, run }, extra = {}) => {
        const sw = o.swing || 1; const pos = Math.max(lay.switchEnd, Math.min(run.len - lay.switchEnd, o.pos + (sw > 0 ? 1 : -1) * (o.w / 2 + lay.switchFromDoor)));
        const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const [nx, ny] = intoRoom(fl, run, o); const side = o.room === r.id ? 1 : -1;
        P({ type: 'switch', ...base, x: R(run.x1 + ux * pos + nx * side * lay.wallOffset), y: R(run.y1 + uy * pos + ny * side * lay.wallOffset), runKey: run.key, pos, z: lay.switchZ, ...extra });
      };
      if (isPool) { /* no point in a pool space */ } else if (doors.length) putSwitch(doors[0]);
      // v3 (Phase 4): a stair with no door still gets a switch of its own (on its longest free wall), two-way with the
      // stair above or below it (pairStairs)
      else if (mode === 'v3' && kind === 'stairs' && cfg.twoWay.stairsTwoWay) { const at = centroidOfShape(S); P({ type: 'switch', ...base, x: R(at[0]), y: R(at[1]), z: lay.switchZ }); }
      // v3 (Phase 4): a stair, or a corridor whose longer side is elec.switch.twoWay.corridorMinLen or more, with two doors
      // or more gets a second switch at the door farthest from the first; the two work its lights two-way
      if (mode === 'v3' && doors.length > 1 && (kind === 'stairs' ? cfg.twoWay.stairsTwoWay : kind === 'corridor' && Math.max(shapes.get(r.id).box.w, shapes.get(r.id).box.h) >= cfg.twoWay.corridorMinLen - 1e-9)) {
        const at = (d) => { const ux = (d.run.x2 - d.run.x1) / d.run.len, uy = (d.run.y2 - d.run.y1) / d.run.len; return [d.run.x1 + ux * d.o.pos, d.run.y1 + uy * d.o.pos]; };
        const a = at(doors[0]); let far = null, fd = 0;
        for (const d of doors.slice(1)) { const b = at(d); const dd = Math.hypot(b[0] - a[0], b[1] - a[1]); if (dd > fd + 1e-9) { fd = dd; far = d; } }
        if (far && fd >= 1) putSwitch(far, { door: far.o.id, way: 2 });
      }
      // sockets along the room's own walls, ≥ 0.5 m from door edges; bath: on a wall without a door
      const walls = runs.filter((x) => x.rooms[0] === r.id || x.rooms[1] === r.id);
      const doorSpans = walls.flatMap((w) => doorsAll.filter((d) => d.run.key === w.key).map((d) => ({ key: w.key, a: d.o.pos - d.o.w / 2 - lay.doorClear, b: d.o.pos + d.o.w / 2 + lay.doorClear })));
      const free = (w) => { const spans = doorSpans.filter((d) => d.key === w.key); const segs = []; let cur = lay.wallEnd; for (const d of spans.sort((p, q) => p.a - q.a)) { if (d.a > cur) segs.push([cur, d.a]); cur = Math.max(cur, d.b); } if (cur < w.len - lay.wallEnd) segs.push([cur, w.len - lay.wallEnd]); return segs.filter((s) => s[1] - s[0] >= lay.minSegment); };
      const wallsByLen = [...walls].sort((p, q) => q.len - p.len);
      let n = kind === 'kitchen' ? 0 : (cfg.sockets[kind] ?? cfg.sockets.other); if (kind === 'corridor') { const own = shapes.get(r.id).box; n = Math.max(1, Math.ceil(Math.max(own.w, own.h) / lay.corridorSocketEvery)); }
      // v3: open terraces get one socket per radial-area limit (elec.socketsByArea), so their floor can be shared
      // between radials within IET OSG Table H2.1 (socketRadials splits a room by its sockets)
      if (mode === 'v3' && cfg.socketsByArea.includes(kind)) {
        const maxA = cfg.radialArea[breakerFor(cfg.socketA, cfg.mcb)];
        if (maxA > 0) { const need = Math.ceil(A / maxA - 1e-9); if (need > n) { room.socketsByArea = { base: n, wanted: need, areaM2: R(A), maxAreaM2: maxA }; n = need; } }
      }
      if (isPool) n = 0;
      const putSocket = (w, pos, label) => { const ux = (w.x2 - w.x1) / w.len, uy = (w.y2 - w.y1) / w.len; const own = w.rooms[0] === r.id; const nrm = own ? [-w.nrm[0], -w.nrm[1]] : [w.nrm[0], w.nrm[1]]; P({ type: 'socket', ...base, label, x: R(w.x1 + ux * pos + nrm[0] * lay.wallOffset), y: R(w.y1 + uy * pos + nrm[1] * lay.wallOffset), runKey: w.key, pos, z: lay.socketZ }); room.sockets++; };
      if (kind === 'kitchen') {
        const w = wallsByLen.find((x) => free(x).length) || wallsByLen[0];
        if (w) {
          const segs = free(w); for (const [a, b] of segs) for (let p = a + lay.kitchenFirst; p <= b - lay.kitchenEnd; p += lay.kitchenSpacing) putSocket(w, p, 'counter');
          // task light: LED strip under the wall cabinets along the counter wall, 1.4 m high, 0.6 m in from the wall
          const own = w.rooms[0] === r.id; const nrm = own ? [-w.nrm[0], -w.nrm[1]] : [w.nrm[0], w.nrm[1]]; const ux = (w.x2 - w.x1) / w.len, uy = (w.y2 - w.y1) / w.len;
          const len = R(Math.max(lay.taskMin, w.len - 2 * lay.taskEnd)); const sx = R(w.x1 + ux * lay.taskEnd + nrm[0] * lay.taskFromWall), sy = R(w.y1 + uy * lay.taskEnd + nrm[1] * lay.taskFromWall);
          P({ type: 'strip', task: true, ...base, x: Math.min(sx, R(sx + ux * len)), y: Math.min(sy, R(sy + uy * len)), cw: w.dir === 'h' ? len : w.dir === 'v' ? 0.02 : R(Math.abs(ux * len)), ch: w.dir === 'h' ? 0.02 : w.dir === 'v' ? len : R(Math.abs(uy * len)), ...(w.dir === 'd' ? { path: [[sx, sy], [R(sx + ux * len), R(sy + uy * len)]] } : {}), open: true, m: len, w: R(len * cfg.wPerM), z: lay.taskZ });
          room.taskM = len; room.watts = R(room.watts + len * cfg.wPerM);
          const w2 = wallsByLen.find((x) => x !== w && free(x).length); if (w2) { const s = free(w2)[0]; putSocket(w2, s[0] + lay.fridgeOffset, 'fridge'); }
          putSocket(w, Math.min(w.len - lay.fridgeOffset, (segs[0]?.[0] ?? lay.fridgeOffset) + lay.hoodOffset), 'hood');
        }
      } else if (kind === 'bath') {
        const w = wallsByLen.find((x) => free(x).length && !doorSpans.some((d) => d.key === x.key)) || wallsByLen.find((x) => free(x).length);
        if (w && n > 0) { const s = free(w)[0]; putSocket(w, (s[0] + s[1]) / 2, 'shaver'); }
      } else {
        for (const w of wallsByLen) {
          if (room.sockets >= n) break;
          for (const [a, b] of free(w)) { if (room.sockets >= n) break; const count = Math.min(n - room.sockets, Math.max(1, Math.floor((b - a) / lay.socketSpacing))); for (let i = 0; i < count && room.sockets < n; i++) putSocket(w, a + (b - a) * (i + 1) / (count + 1), ''); }
        }
        if (room.sockets < n) fwarn('sockets-no-room', fl.name + ': ' + r.name + ' لم تتسع حوائطها لـ' + n + ' أفياش بعيداً عن الأبواب (' + room.sockets + ' فقط).', { room: r.id, wanted: n, placed: room.sockets, key: 'elb.w.socketsNoRoom', params: { floor: fl.name, room: r.name, n, placed: room.sockets } });
      }
      // v3: the laundry's washing-machine socket on a radial of its own (elec.washerCircuit 'own'), marked here so the
      // circuits see it; it is the same socket the placement would mark ('washer', src/core/calc/points.js)
      if (cfg.washer === 'own' && kind === 'service' && r.role === 'storage') { const w = F.points.find((p) => p.roomId === r.id && p.type === 'socket' && !p.label); if (w) w.label = 'washer'; }
      // loads: split AC, water heater, cooker
      const given = acByRoom[r.id];
      if (given || cfg.acKinds.includes(kind) || (kind === 'service' && r.role === 'maid')) {
        let ac;
        if (given) ac = { btu: given.btu, amps: given.amps, from: 'cooling', trace: tr(given.amps, 'A', 'elec.ac.fromCooling', { btu: given.btu, amps: given.amps }, { refs: ['cooling calculation (acSelect)'] }) };
        else {
          const cls = cfg.acByArea.find((c) => A <= c[0]) || cfg.acByArea[cfg.acByArea.length - 1];
          ac = { btu: cls[1], amps: cls[2], from: 'area-table', trace: tr(cls[2], 'A', 'elec.ac.byArea', { areaM2: A, upToM2: cls[0], btu: cls[1] }, { assumptions: usedOf(['elec.load.acByArea']), warnings: mode === 'v3' ? ['AC size from B\'s floor-area table (estimate); pass the cooling result to use the real load'] : [] }) };
        }
        room.ac = ac; const at = shapeP ? inward(shapeP, 0) : [box.x + lay.cornerOffset, box.y + lay.cornerOffset];
        P({ type: 'ac', ...base, x: R(at[0]), y: R(at[1]), amps: ac.amps, z: lay.acZ });
      }
      if (kind === 'bath' && cfg.heaterW > 0) { room.heater = cfg.heaterW; const at = shapeP ? inward(shapeP, 1) : [box.x + box.w - lay.cornerOffset, box.y + lay.cornerOffset]; P({ type: 'heater', ...base, x: R(at[0]), y: R(at[1]), w: cfg.heaterW, z: lay.heaterZ }); }
      if (kind === 'kitchen' && cfg.ovenW > 0) { room.oven = cfg.ovenW; const at = centroidOfShape(S); P({ type: 'oven', ...base, x: R(at[0]), y: R(at[1]), w: cfg.ovenW, z: lay.ovenZ }); }
      F.rooms.push(room);
    }

    // --- v3 (Phase 7): every wall point on its wall by the placement rules (calc/points.js), the user's moved points
    // kept, every rule a point breaks reported; the board may move off a door leaf, so its graph node is redone
    if (mode === 'v3') {
      const firstDoor = (id) => { const d = doorsAll.find((x) => x.run.rooms[0] === id || x.run.rooms[1] === id); return d ? d.o.id : null; };
      const E = project.electrical || {};
      const res = placeFloorPoints({ fl, F, runs, placed, mains, kindOf, H, north: (project.orientation && project.orientation.north) || 0, Zh: cfg.place.z, P: cfg.place.offsets,
        Z: cfg.bathZones, FU: cfg.furniture, under: new Set(cfg.place.under), lay, firstDoor, edits: E.points || {}, furn: E.furniture || {},
        K: cfg.keepAway, G: cfg.socketGap, gapKinds: new Set(cfg.socketGapKinds),
        outdoor: { rooms: new Set(F.rooms.filter((x) => x.noCeiling && !x.pool).map((x) => x.id)), air: new Set(F.rooms.filter((x) => x.air).map((x) => x.id)), spacing: cfg.outdoor.lightSpacing,
          z: cfg.outdoor.lightZ, boundaryZ: fi === 0 ? Math.min(cfg.outdoor.lightZ, cfg.outdoor.boundaryZ) : Math.max(0.3, cfg.parapetH - 0.3), minWall: cfg.outdoor.minWall, w: R(cfg.lmFitting / cfg.efficacy) },
        pool: { polys: mains.filter((x) => x.type === 'open' && x.kind === 'pool').flatMap((x) => groupRects(x).map((q) => q.poly)), keep: cfg.poolKeep.reachM, zoneH: cfg.poolKeep.zoneH } });
      F.faces = res.faces; F.furniture = res.anchors; F.pointChecks = res.checks; F.dropped = res.dropped; F.poolOut = res.poolOut;
      // open-air spaces: their sockets as placed; their wall lights counted (elec.outdoor)
      const wEach = R(cfg.lmFitting / cfg.efficacy);
      for (const room of F.rooms.filter((x) => x.air)) {
        room.sockets = F.points.filter((p) => p.roomId === room.id && p.type === 'socket').length;
        if (!room.noCeiling) continue;
        const n = F.points.filter((p) => p.roomId === room.id && p.type === 'wlight').length;
        Object.assign(room, { style: 'wall', nFit: n, stripM: 0, stripLm: 0, short: 0, watts: R(n * wEach), lightRule: { by: 'outdoor', n, spacing: cfg.outdoor.lightSpacing, z: cfg.outdoor.lightZ } });
        room.trace = tr(room.watts, 'W', 'elec.outdoorLighting', { wallLights: n, spacingM: cfg.outdoor.lightSpacing, heightM: cfg.outdoor.lightZ, wPerLight: wEach, ...(room.pool ? { poolSpace: true } : {}) },
          { refs: room.pool ? ['BS 7671:2018 Section 702'] : [], assumptions: [room.trace.assumptions[0], ...usedOf(['elec.outdoor', 'elec.light.lmFitting', 'elec.light.efficacy', ...(room.pool ? ['elec.pool.keepOut'] : [])])] });
      }
      const pools = F.rooms.filter((x) => x.pool);
      if (pools.length) fwarn('pool-out', `${fl.name}: pool electrics are not in this set; no point within ${cfg.poolKeep.reachM} m of the pool (${res.poolOut.length} left out)`, { key: 'elb.w.poolOut', params: { floor: fl.name, rooms: pools.map((x) => x.name).join('، '), keep: cfg.poolKeep.reachM, n: res.poolOut.length } });
      // sitting rooms: the sockets the gap convention added (elec.socketGap), and the gaps left open
      for (const x of res.sockets) { const room = F.rooms.find((q) => q.id === x.roomId); if (room) { room.sockets += x.added; room.socketGap = { base: x.base, added: x.added, maxGap: x.maxGap }; } }
      for (const x of res.gaps) fwarn('socket-gap', `${fl.name}: ${x.room}: ${x.n} gap(s) between sockets over ${x.maxGap} m`, { room: x.roomId, key: 'elp.w.socketGap', params: { floor: fl.name, room: x.room, n: x.n, max: x.maxGap, user: x.user } });
      bRun = gRuns.find((x) => x.key === F.board.runKey);
      if (bRun) bKey = g.addOnRun(bRun, F.board.pos); else { const nb = nearestRunOf(gRuns, F.board.x, F.board.y); if (nb) { bRun = nb.run; bKey = g.addOnRun(nb.run, nb.pos); } }
      if (!F.board.main && out.board) F.board.riser = R(Hdown + cfg.slabT + Math.hypot(out.board.x - F.board.x, out.board.y - F.board.y));
      for (const c of res.checks) fwarn('point-rule', `${fl.name}: ${c.room} ${c.id}: ${c.rules.join(', ')}`, { room: c.roomId, point: c.id, key: 'elp.w.rule', params: { floor: fl.name, room: c.room, point: c.id, rule: c.rule, rules: c.rules, user: c.user } });
      for (const d of res.dropped) fwarn('point-dropped', `${fl.name}: ${d.id}: its wall no longer exists; placed again by the rules`, { point: d.id, key: d.kind === 'furniture' ? 'elp.w.droppedFurniture' : 'elp.w.dropped', params: { floor: fl.name, point: d.id, ...pointWho(F.rooms, d.id) } });
    }

    // --- attach points to the wall graph, shortest routes from the board (Dijkstra)
    // (Phase 4 corrections) an open space with no house wall (a car shade or a garden away from the house): the cable from
    // the house to its points runs outside (an outdoor leg, drawn as such)
    const detached = new Set(mode === 'v3' ? F.rooms.filter((x) => x.air && !gRuns.some((r) => (r.rooms || []).includes(x.id))).map((x) => x.id) : []);
    for (const p of F.points) {
      const own = p.runKey ? gRuns.find((x) => x.key === p.runKey) : null;
      if (own) p.node = g.addOnRun(own, p.pos);
      else { const near = nearestRunOf(gRuns, p.x, p.y); if (near && (p.runKey || detached.has(p.roomId))) p.outdoorLeg = true; if (near) { p.node = g.addOnRun(near.run, near.pos); const ux = (near.run.x2 - near.run.x1) / near.run.len, uy = (near.run.y2 - near.run.y1) / near.run.len; p.drop = Math.hypot(p.x - (near.run.x1 + ux * near.pos), p.y - (near.run.y1 + uy * near.pos)); } }
    }
    g.finish(); const { dist, prev } = g.dijkstra(bKey);
    for (const p of F.points) {
      const d = dist.get(p.node); p.len = d == null ? null : R(d + (p.drop || 0));
      p.route = p.node ? g.path(prev, bKey, p.node) : null;
      p.cable = p.len == null ? null : R(p.len + (H - F.board.h) + (p.type === 'light' ? 0 : H - p.z));
      if (p.len == null) fwarn('no-route', fl.name + ': ' + p.room + ' لا يصلها مسار على الحوائط.', { room: p.roomId, point: p.type, key: 'elb.w.noRoute', params: { floor: fl.name, room: p.room } });
    }

    // --- circuits: lighting by distance (≤ 4 rooms / ≤ 1000 W), sockets (kitchen alone; ≤ 8 per circuit, the kitchen too in
    // v3), one per AC / heater / cooker
    const hop = (q, p) => {
      if ((q.type === 'light' || q.type === 'strip') && (p.type === 'light' || p.type === 'strip') && q.rk === p.rk) return Math.hypot(q.x - p.x, q.y - p.y);
      if (mode === 'v3' && q.outdoorLeg && p.outdoorLeg && q.roomId === p.roomId) return Math.hypot(q.x - p.x, q.y - p.y) + (p.type === 'light' ? 0 : H - p.z);
      const d = g.dijkstra(q.node).dist.get(p.node); return (d ?? 0) + (q.drop || 0) + (p.drop || 0) + (H - p.z);
    };
    const chain = (pts) => { const left = [...pts].filter((p) => p.node); if (!left.length) return 0; left.sort((a, b) => (a.len ?? 0) - (b.len ?? 0)); let cur = left.shift(); let L = cur.cable ?? 0; while (left.length) { let bi = 0, bd = Infinity; for (let i = 0; i < left.length; i++) { const d = hop(cur, left[i]); if (d < bd) { bd = d; bi = i; } } L += bd; cur = left.splice(bi, 1)[0]; } return R(L); };
    const farthest = (pts) => R(Math.max(0, ...pts.map((p) => p.cable ?? 0)));
    const roomArea = new Map(F.rooms.map((x) => [x.id, x.area]));
    // v3 (Phase 4, second corrections): a circuit's points in one space reached by an outdoor leg (a car shade or garden
    // away from the house, a boundary wall) are fed in a chain: one leg from the house to the nearest, then point to point
    // (p.via, p.legFrom), not each by a leg of its own from the same spot; their lengths follow the chain
    const legChain = (pts) => {
      const by = new Map(); for (const p of pts) if (p.outdoorLeg && p.len != null && !p.via) { if (!by.has(p.roomId)) by.set(p.roomId, []); by.get(p.roomId).push(p); }
      for (const list of by.values()) {
        const left = [...list].sort((a, b) => a.len - b.len); let cur = left.shift();
        while (left.length) {
          let bi = 0, bd = Infinity; left.forEach((q, i) => { const d = Math.hypot(q.x - cur.x, q.y - cur.y); if (d < bd) { bd = d; bi = i; } });
          const q = left.splice(bi, 1)[0]; q.via = cur.id; q.legFrom = [cur.x, cur.y]; q.route = cur.route; q.len = R(cur.len + bd);
          q.cable = R(q.len + (H - F.board.h) + (q.type === 'light' ? 0 : H - q.z)); cur = q;
        }
      }
    };
    const mk = (id, type, pts, Ib, areaOf = null) => {
      if (mode === 'v3') legChain(pts);
      const In = breakerFor(Ib, cfg.mcb); const L = chain(pts); const Lf = farthest(pts); const lim = type === 'lighting' ? cfg.vdLimit.light : cfg.vdLimit.other;
      const minMm2 = mode !== 'v3' ? 0 : type === 'lighting' ? cfg.cableMin.lightMm2 : FIXED_LOADS.includes(type) ? cfg.cableMin.fixedMm2 : 0;
      const sz = In ? selectCable({ In, Ib, L: Lf, method: cfg.method, volt: cfg.volt, table: cfg.table, limitPct: lim, Ca, Cg, minMm2 }) : { mm2: null, Iz: null, IzEff: null, vd: null, vdPct: null, ok: false, steps: [], warnings: [{ key: 'elb.w.overBreaker', params: { Ib: R(Ib), max: cfg.mcb[cfg.mcb.length - 1] }, text: `design current ${R(Ib)} A is above the largest breaker (${cfg.mcb[cfg.mcb.length - 1]} A)` }] };
      const roomIds = [...new Set(pts.map((p) => p.roomId))];
      if (mode === 'v3') for (const p of pts) { p.circuit = id; p.circuitKey = `${fl.id}/${id}`; }
      const c = { key: `${fl.id}/${id}`, id, type, label: LABEL[type], rooms: [...new Set(pts.map((p) => p.room))], roomIds, points: pts.length, Ib: R(Ib), In, L, Lf, mm2: sz.mm2, ...(mode === 'v3' ? { mm2Calc: sz.mm2Calc ?? null, mm2Min: minMm2 || null } : {}), Iz: sz.Iz, vd: sz.vd, vdPct: sz.vdPct, vdLimit: lim, warnings: sz.warnings.map((w) => ({ ...w, params: { ...w.params, circuit: `${fl.name} ${id}` } })) };
      if (mode === 'v3') { c.IzEff = sz.IzEff == null ? null : R(sz.IzEff); c.Ca = caInfo.Ca; c.Cg = Cg; c.ambient = cfg.ambient; c.nGrouped = cfg.nGroup; }
      if (SOCKET_TYPES.includes(type) && mode === 'v3') {
        // floor area served: each room in full, except a room whose sockets the layout split over several circuits
        // (areaOf: its part of the floor, in proportion to the sockets this circuit feeds)
        const served = roomIds.reduce((s, id2) => s + ((areaOf && areaOf.has(id2) ? areaOf.get(id2) : roomArea.get(id2)) || 0), 0); const max = cfg.radialArea[In];
        c.areaServed = R(served);
        if (max == null) c.warnings.push({ key: 'elb.w.radialNoLimit', params: { In, circuit: `${fl.name} ${id}` }, text: `no floor-area limit in the registry for a ${In} A socket radial (elec.socketRadial.maxArea)` });
        else if (served > max + 1e-9) { c.warnings.push({ key: 'elb.w.radial', params: { In, area: R(served), max, circuit: `${fl.name} ${id}` }, text: `${In} A socket radial serves ${R(served)} m² of floor, more than ${max} m² (IET On-Site Guide Appendix H, Table H2.1): split it` }); }
      }
      c.trace = tr(c.mm2, 'mm²', 'elec.cable', {
        Ib: R(Ib), In, chainLengthM: L, farthestPointM: Lf, method: cfg.method,
        ...(mode === 'v3' ? { ambient: cfg.ambient, Ca: caInfo.Ca, CaTableRowC: caInfo.rowT, nGrouped: cfg.nGroup, Cg, CgTableColumn: cgInfo.rowN, IzRequired: In / (Ca * Cg), IzTable: sz.Iz, IzEffective: sz.IzEff } : { Ca: NOT_B, Cg: NOT_B, IzRequired: In, IzTable: sz.Iz }),
        vdCurrent: In, vdCurrentNote: { key: 'elb.in.vdUsesIn' }, vd: sz.vd, vdPct: sz.vdPct, vdLimitPct: lim, steps: sz.steps,
        ...(c.areaServed != null ? { areaServedM2: c.areaServed, areaLimitM2: cfg.radialArea[In] ?? null } : {}),
      }, {
        refs: ['BS 7671:2018 Table 4D1A/4D1B', ...(mode === 'v3' ? ['Table 4B1 (Ca)', 'Table 4C1 (Cg)'] : []), 'Appendix 4 Table 4Ab (voltage drop)'],
        assumptions: usedOf([...(mode === 'B' ? ['elec.method', 'elec.cableTable', 'elec.mcb', 'elec.vdLimit', 'elec.vdUsesIn', 'elec.volt.B'] : ['elec.method', 'elec.cableTable', 'elec.mcb', 'elec.vdLimit', 'elec.vdUsesIn', 'supply.voltage', 'elec.ambient', 'elec.Ca.table', 'elec.grouping.n', 'elec.Cg.table']), ...(c.areaServed != null ? ['elec.socketRadial.maxArea'] : [])]),
        warnings: c.warnings,
      });
      for (const w of c.warnings) warn('circuit', `${fl.name} ${id}: ${w.text}`, { floor: fl.id, circuit: c.key, key: w.key, params: w.params });
      F.circuits.push(c);
    };
    const isLight = (p) => p.type === 'light' || p.type === 'strip' || p.type === 'wlight';
    const roomOrder = [...new Set(F.points.filter(isLight).sort((a, b) => (a.len ?? 0) - (b.len ?? 0)).map((p) => p.rk))];
    let li = 1, grp = [], grpRooms = 0;
    const flush = () => { if (!grp.length) return; const W = grp.reduce((s, p) => s + p.w, 0); mk('L' + (li++), 'lighting', grp, W / cfg.volt); grp = []; grpRooms = 0; };
    for (const rn of roomOrder) { const pts = F.points.filter((p) => isLight(p) && p.rk === rn); const W = pts.reduce((s, p) => s + p.w, 0); if (grp.length && (grpRooms >= cfg.maxLightRooms || grp.reduce((s, p) => s + p.w, 0) + W > cfg.maxLightW)) flush(); grp.push(...pts); grpRooms++; }
    flush();
    const socks = F.points.filter((p) => p.type === 'socket'); const kit = socks.filter((p) => p.label === 'counter' || p.label === 'fridge' || p.label === 'hood');
    const washers = mode === 'v3' && cfg.washer === 'own' ? socks.filter((p) => p.label === 'washer') : [];
    const airRooms = new Set(F.rooms.filter((x) => x.air).map((x) => x.id)); const outdoorS = mode === 'v3' ? socks.filter((p) => airRooms.has(p.roomId)) : [];
    for (const p of outdoorS) p.outdoor = true; // a weatherproof outdoor socket (code SO on the drawings)
    const rest = socks.filter((p) => !kit.includes(p) && !washers.includes(p) && !outdoorS.includes(p)).sort((a, b) => (a.len ?? 0) - (b.len ?? 0)); let si = 1;
    if (mode === 'B') {
      // B: all kitchen sockets on one circuit; the others in order of distance from the board, 8 per circuit
      if (kit.length) mk('S' + (si++), 'kitchen-sockets', kit, cfg.socketA);
      for (let i = 0; i < rest.length; i += cfg.maxSockets) mk('S' + (si++), 'sockets', rest.slice(i, i + cfg.maxSockets), cfg.socketA);
    } else {
      // v3: rooms kept whole, ≤ maxSockets sockets and ≤ the radial's floor-area limit per circuit, fewest circuits
      const maxA = cfg.radialArea[breakerFor(cfg.socketA, cfg.mcb)]; const seq = new Map(F.points.map((p, i) => [p, i]));
      // the kitchen's sockets on circuits of their own (B), within the same socket and floor-area limits (Phase 7b)
      for (const b of socketRadials(kit, cfg.maxSockets, maxA, roomArea, seq)) mk('S' + (si++), 'kitchen-sockets', b.pts, cfg.socketA, b.area);
      for (const b of socketRadials(rest, cfg.maxSockets, maxA, roomArea, seq)) mk('S' + (si++), 'sockets', b.pts, cfg.socketA, b.area);
      for (const p of washers) mk('S' + (si++), 'washer', [p], cfg.socketA); // elec.washerCircuit 'own'
      // open-air spaces: weatherproof sockets on radials of their own, no floor area counted (elec.outdoor)
      const none = new Map(F.rooms.filter((x) => x.air).map((x) => [x.id, 0]));
      for (const b of socketRadials(outdoorS, cfg.maxSockets, null, none, seq)) { mk('S' + (si++), 'sockets', b.pts, cfg.socketA, b.area); F.circuits[F.circuits.length - 1].outdoor = true; }
    }
    let ai = 1; for (const p of F.points.filter((q) => q.type === 'ac')) mk('AC' + (ai++), 'ac', [p], p.amps);
    let hi = 1; for (const p of F.points.filter((q) => q.type === 'heater')) mk('WH' + (hi++), 'water-heater', [p], p.w / cfg.volt);
    let oi = 1; for (const p of F.points.filter((q) => q.type === 'oven')) mk('K' + (oi++), 'cooker', [p], p.w / cfg.volt);
    F.IbTotal = R(F.circuits.reduce((s, c) => s + (c.In || 0), 0));
    // v3: a switch belongs to the lighting circuit of its room (for the points schedule)
    if (mode === 'v3') for (const p of F.points) if (p.type === 'switch') { const c = F.circuits.find((x) => x.type === 'lighting' && x.roomIds.includes(p.roomId)); if (c) { p.circuit = c.id; p.circuitKey = c.key; } }
    // v3 (Phase 4): which switch works which light (the tool's convention, the user's choice kept), and the 30 mA RCD
    // each circuit needs and why (elec.rcd)
    if (mode === 'v3') {
      const nDrop = F.dropped.length; linkSwitches(F, (project.electrical || {}).lightSwitch || {}, runs);
      for (const d of F.dropped.slice(nDrop)) F.warnings.push(warn('switch-dropped', `${F.name}: ${d.id}: the switch chosen for it no longer exists; on the rule's switch again`, { floor: F.id, point: d.id, key: 'elp.w.droppedSwitch', params: { floor: F.name, point: d.id, ...pointWho(F.rooms, d.id) } }));
      const bathRooms = new Set(F.rooms.filter((x) => x.kind === 'bath').map((x) => x.id));
      for (const c of F.circuits) {
        const why = []; if (SOCKET_TYPES.includes(c.type) && (c.In || 0) <= cfg.rcd.socketMaxA) why.push('411.3.3');
        why.push('522.6.202'); if (c.roomIds.some((id) => bathRooms.has(id))) why.push('701.411.3.3');
        c.rcd = { mA: cfg.rcd.mA, why };
      }
    }

    // --- maximum demand (IET On-Site Guide Table A2), main breaker and main cable
    const of = (t, k) => F.circuits.filter((c) => t.includes(c.type)).map((c) => c[k] || 0);
    // sockets: Table A2's standard-circuit allowance. v3 ('area'): counted on the Appendix H standard arrangement that
    // covers the same floor (⌈kitchen area / limit⌉ + ⌈other socket area / limit⌉ circuits of the floor's socket breaker),
    // so circuits this tool adds only for its 8-socket cap or to keep rooms whole add no load (elec.demand.socketsBy)
    let sockA = of(SOCKET_TYPES, 'In'); F.socketDemand = null;
    if (cfg.demand.socketsBy === 'area') {
      const sc = F.circuits.filter((c) => SOCKET_TYPES.includes(c.type));
      const In = sc.length ? Math.max(...sc.map((c) => c.In || 0)) : 0; const maxA = cfg.radialArea[In];
      if (sc.length && maxA > 0) {
        const areaOfType = (...ts) => [...new Set(sc.filter((c) => ts.includes(c.type) && !c.outdoor).flatMap((c) => c.roomIds))].reduce((s, id) => s + (roomArea.get(id) || 0), 0);
        const aK = areaOfType('kitchen-sockets'), aO = areaOfType('sockets', 'washer');
        const need = (a) => (a > 0 ? Math.max(1, Math.ceil(a / maxA - 1e-9)) : 0);
        const nOut = sc.filter((c) => c.outdoor).length; const n = Math.min(sc.length, need(aK) + need(aO) + nOut);
        F.socketDemand = { circuits: sc.length, counted: n, kitchenM2: R(aK), otherM2: R(aO), In, maxA, ...(nOut ? { outdoor: nOut } : {}) };
        sockA = Array(n).fill(In);
      }
    }
    F.socketDemandA = sockA;
    const D = maxDemand({ light: of(['lighting'], 'Ib'), sockets: sockA, heaters: of(['water-heater'], 'Ib'), cooker: of(['cooker'], 'Ib'), ac: of(['ac'], 'Ib') }, cfg.demand);
    F.demand = D.demand; F.IbDiv = D.IbDiv; F.IbDesign = D.IbDesign; F.mainIn = breakerFor(F.IbDesign, cfg.mainMcb);
    const dWarn = [];
    if (mode === 'v3' && F.circuits.some((c) => c.type === 'water-heater')) dWarn.push({ key: cfg.demand.heaters.type === 'storage' ? 'elb.w.heatersTank' : 'elb.w.heatersInst' });
    if (F.circuits.some((c) => c.type === 'ac')) dWarn.push({ key: 'elb.w.ac100' });
    F.demandTrace = tr(F.IbDesign, 'A', 'elec.maxDemand', { ...F.demand, IbDiv: F.IbDiv, extraFactor: cfg.demand.extra, heaterRule: cfg.demand.heaters.type, ...(F.socketDemand ? { socketCircuits: F.socketDemand.circuits, socketCircuitsCounted: F.socketDemand.counted } : {}) }, { refs: ['IET On-Site Guide, Appendix A, Table A2 (household)'], assumptions: usedOf(['elec.demand.lighting', 'elec.demand.sockets', cfg.demand.heaters.type === 'storage' ? 'elec.demand.heatersStorage' : 'elec.demand.heatersInstant', ...(mode === 'v3' ? ['elec.demand.heaterType'] : []), 'elec.demand.cooker', 'elec.demand.ac', 'elec.demand.extra', 'elec.mainMcb', ...(F.socketDemand ? ['elec.demand.socketsBy', 'elec.socketRadial.maxArea'] : [])]), warnings: dWarn });
    if (F.mainIn) {
      const Lm = fi === 0 ? lay.mainCableGround : (F.board.riser || lay.riserFallback);
      const sz = selectCable({ In: F.mainIn, Ib: F.mainIn, L: Lm, method: cfg.method, volt: cfg.volt, table: cfg.table, limitPct: null, Ca, Cg });
      F.mainCable = sz.mm2 ? { mm2: sz.mm2, Iz: sz.Iz, vd: sz.vd, vdPct: sz.vdPct, L: Lm, ...(mode === 'v3' ? { IzEff: R(sz.IzEff) } : {}) } : { mm2: null, L: Lm };
      F.mainCable.trace = tr(F.mainCable.mm2, 'mm²', 'elec.mainCable', { In: F.mainIn, L: Lm, Ca: mode === 'v3' ? caInfo.Ca : NOT_B, Cg: mode === 'v3' ? Cg : NOT_B, IzTable: sz.Iz ?? null, vdPct: sz.vdPct ?? null }, { assumptions: usedOf(['elec.cableTable', 'elec.layout']), warnings: [...sz.warnings.map((w) => ({ ...w, params: { ...w.params, circuit: fl.name } })), { key: 'elb.w.mainNoVdB' }] });
      if (!sz.mm2) warn('main-cable-table', `${fl.name}: main cable for ${F.mainIn} A is beyond the built-in table${mode === 'v3' ? ` after Ca·Cg = ${+(Ca * Cg).toFixed(3)}` : ''}; the electrician sizes it`, { floor: fl.id });
    } else fwarn('main-over-125', fl.name + ': أقصى الطلب ' + F.IbDesign + ' A أكبر من 125 A بعد التنوع؛ يحدد الكهربائي القاطع الرئيسي أو يوزَّع على ثلاثة أطوار.', { key: 'elb.w.mainOver125', params: { floor: fl.name, A: F.IbDesign } });
    out.floors.push(finishFloor(F));
  });
  // v3 (Phase 4): a stair's switches on two floors, one above the other, work its lights two-way (elec.switch.twoWay)
  if (mode === 'v3' && cfg.twoWay.stairsTwoWay) pairStairs(out.floors, project);
  return out;
}

/** Pair the switch of a stair with the switch of the stair above it (their outlines overlap on plan): both way 2. */
function pairStairs(floors, project) {
  const box = (r) => { const xs = r.poly.map((q) => q[0]), ys = r.poly.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.3 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.3;
  for (let i = 0; i + 1 < floors.length; i++) {
    const fa = project.floors[i], fb = project.floors[i + 1]; if (!fa || !fb) continue;
    for (const ra of fa.rooms.filter((r) => r.type === 'stairs')) for (const rb of fb.rooms.filter((r) => r.type === 'stairs' && over(box(ra), box(r)))) {
      const sa = floors[i].points.find((p) => p.type === 'switch' && p.roomId === ra.id && !p.pair);
      const sb = floors[i + 1].points.find((p) => p.type === 'switch' && p.roomId === rb.id && !p.pair);
      if (sa && sb) { sa.pair = sb.id; sb.pair = sa.id; sa.way = 2; sb.way = 2; if (!sb.gangs) sb.gangs = 1; if (!sa.gangs) sa.gangs = 1; }
    }
  }
}

/**
 * v3 socket radials: which socket points share a circuit. Rooms stay whole (all of a room's sockets on one circuit)
 * unless the room alone has more than `maxN` sockets or more floor than `maxA` m²; such a room is split into the fewest
 * parts that fit (its sockets in placement order, near-equal counts), each part serving the room's floor in proportion
 * to its sockets. The rooms and parts are then packed into the fewest circuits with ≤ maxN sockets and ≤ maxA m² each:
 * a search over the rooms in order of distance from the board (as `pts` is ordered), each tried first on the earliest
 * circuit it fits, with a fixed node budget per circuit count — the same plan always gives the same circuits.
 * A part that alone is over maxA (a room above the limit with too few sockets to split) gets a circuit of its own and
 * keeps the floor-area warning.
 * @param pts socket points ({roomId, len}) in order of distance from the board
 * @param maxN most sockets per circuit (Infinity: no limit)
 * @param maxA most floor area per circuit, m² (null/undefined: no limit)
 * @param roomArea Map roomId → floor area (m²)
 * @param seq Map point → placement index (to split a room along its walls); optional
 * @returns [{pts, area: Map roomId → m² served by this circuit}] ordered by distance from the board
 */
export function socketRadials(pts, maxN, maxA, roomArea, seq = null) {
  if (!pts.length) return [];
  const lim = maxA == null ? Infinity : maxA; const TOL = 1e-9;
  const byRoom = new Map();
  for (const p of pts) { if (!byRoom.has(p.roomId)) byRoom.set(p.roomId, []); byRoom.get(p.roomId).push(p); }
  const items = [];
  for (const [id, list] of byRoom) {
    const own = seq ? [...list].sort((a, b) => seq.get(a) - seq.get(b)) : list; const n = own.length; const A = roomArea.get(id) || 0;
    const fits = (k) => Math.ceil(n / k) <= maxN && A * Math.ceil(n / k) / n <= lim + TOL;
    let k = 1; while (k < n && !fits(k)) k++;
    if (!fits(k)) k = Math.max(1, Math.ceil(n / maxN)); // no split meets the area limit: split for the socket count only
    let at = 0;
    for (let j = 0; j < k; j++) { const m = Math.floor(n / k) + (j < n % k ? 1 : 0); items.push({ id, pts: own.slice(at, at + m), n: m, a: k === 1 ? A : A * m / n }); at += m; }
  }
  const sum = (f) => items.reduce((s, it) => s + f(it), 0);
  const lower = Math.max(1, Math.ceil(sum((it) => it.n) / maxN - TOL), lim === Infinity ? 1 : Math.ceil(sum((it) => Math.min(it.a, lim)) / lim - TOL));
  const CAP = 20000; // search nodes per circuit count; with one circuit per item the first path always succeeds
  const solve = (K) => {
    const bins = []; let nodes = 0;
    const go = (i) => {
      if (i === items.length) return true;
      if (++nodes > CAP) return false;
      const it = items[i];
      for (const b of bins) {
        if (b.n + it.n > maxN || b.a + it.a > lim + TOL) continue;
        b.items.push(it); b.n += it.n; b.a += it.a;
        if (go(i + 1)) return true;
        b.items.pop(); b.n -= it.n; b.a -= it.a;
        if (nodes > CAP) return false;
      }
      if (bins.length < K) { bins.push({ items: [it], n: it.n, a: it.a }); if (go(i + 1)) return true; bins.pop(); }
      return false;
    };
    return go(0) ? bins : null;
  };
  let bins = null;
  for (let K = Math.min(lower, items.length); K <= items.length && !bins; K++) bins = solve(K);
  const idx = new Map(pts.map((p, i) => [p, i]));
  return bins.map((b) => {
    const set = new Set(b.items.flatMap((it) => it.pts)); const area = new Map();
    for (const it of b.items) area.set(it.id, (area.get(it.id) || 0) + it.a);
    const own = pts.filter((p) => set.has(p));
    return { pts: own, area, near: Math.min(...own.map((p) => p.len ?? 0)), first: idx.get(own[0]) };
  }).sort((x, y) => x.near - y.near || x.first - y.first).map(({ pts: p, area }) => ({ pts: p, area }));
}

function intoRoom(fl, run, o) {
  const r = fl.rooms.find((x) => x.id === o.room) || fl.rooms.find((x) => x.id === run.rooms[0]);
  const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len; const px = run.x1 + ux * (o.pos ?? run.len / 2), py = run.y1 + uy * (o.pos ?? run.len / 2);
  let nx = -uy, ny = ux;
  if (r) { const gid = groupId(fl, r); const grp = fl.rooms.filter((q) => groupId(fl, q) === gid); const inside = (x, y) => grp.some((q) => inPoly(q.poly, x, y)); if (!inside(px + nx * 0.05, py + ny * 0.05) && inside(px - nx * 0.05, py - ny * 0.05)) { nx = -nx; ny = -ny; } }
  return [nx, ny];
}

/** Strip working fields from points (graph node ids, room key) and add the counts. */
/**
 * v3 (Phase 4): the switch that works each light and strip (p.sw, p.gang, p.swBy) and what each switch works (s.works,
 * s.gangs, s.pair). The tool's convention (a design choice, not a regulation): a room's lights on the room's first
 * switch, the downlights on one gang and the strip on another; a two-way second switch (way 2) paired with the first; a
 * room with no switch of its own on the nearest switch of a room it shares a wall with, else the nearest switch of the
 * floor. The user's choice (project.electrical.lightSwitch {lightId: switchId}) is kept while that switch exists; one
 * whose switch is gone is reported in F.dropped and the convention applies. Lights and strips get ids here
 * ("f0/r3/light2"), the same on every run as long as the room keeps its lights.
 */
export function linkSwitches(F, edits = {}, runs = []) {
  // outdoor wall lights (wlight) keep the id the wall-point placement gave them (the user's moves are stored by it)
  const seq = new Map(); const lights = F.points.filter((p) => p.type === 'light' || p.type === 'strip' || p.type === 'wlight');
  for (const p of lights) { if (p.type === 'wlight') continue; const k = `${p.roomId}/${p.type}`; const n = (seq.get(k) || 0) + 1; seq.set(k, n); p.id = `${F.id}/${p.roomId}/${p.type}${n}`; }
  const sws = F.points.filter((p) => p.type === 'switch' && p.id); const byId = new Map(sws.map((s) => [s.id, s]));
  const own = new Map(); for (const s of sws) if (s.way !== 2 && !own.has(s.roomId)) own.set(s.roomId, s);
  for (const s of sws) if (s.way === 2) { const m = own.get(s.roomId); if (m) { s.pair = m.id; m.pair = s.id; m.way = 2; } else own.set(s.roomId, s); }
  const beside = (a, b) => runs.some((w) => (w.rooms[0] === a && w.rooms[1] === b) || (w.rooms[0] === b && w.rooms[1] === a));
  const nearest = (p, list) => { let best = null, bd = Infinity; for (const s of list) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd - 1e-9) { bd = d; best = s; } } return best; };
  const mains = [...own.values()]; const kindOf = new Map((F.rooms || []).map((x) => [x.id, x.kind]));
  const CIRC = new Set(['corridor', 'lobby']); // a room with no door is entered from a hall or corridor first, if it is beside one
  for (const p of lights) {
    const e = edits[p.id]; const u = e != null ? byId.get(e) : null;
    if (u) { p.sw = u.id; p.swBy = 'user'; continue; }
    if (e != null) (F.dropped || (F.dropped = [])).push({ id: p.id, kind: 'switch' });
    const s = own.get(p.roomId);
    if (s) { p.sw = s.id; p.swBy = 'room'; continue; }
    // never from inside a bathroom, unless no other switch is on the floor
    const dry = mains.filter((x) => kindOf.get(x.roomId) !== 'bath'); const nb = dry.filter((x) => beside(x.roomId, p.roomId));
    const n = nearest(p, nb.filter((x) => CIRC.has(kindOf.get(x.roomId)))) || nearest(p, nb) || nearest(p, dry) || nearest(p, mains);
    p.sw = n ? n.id : null; p.swBy = n ? 'near' : null;
  }
  for (const s of sws) {
    const mine = lights.filter((p) => p.sw === s.id); const groups = [...new Set(mine.map((p) => `${p.roomId}/${p.type}`))];
    for (const p of mine) p.gang = groups.indexOf(`${p.roomId}/${p.type}`) + 1;
    s.works = mine.map((p) => p.id); s.gangs = groups.length || (s.pair ? 1 : 0);
  }
  return F;
}

function finishFloor(F) {
  const byType = {}; for (const p of F.points) byType[p.type] = (byType[p.type] || 0) + 1;
  F.points = F.points.map(({ rk, node, ...p }) => p);
  F.pointCount = F.points.length; F.pointsByType = byType;
  return F;
}

/** Find a room or circuit result by its key ("f0/r3", "f0/L1"). */
export function findByKey(result, key) {
  for (const F of result.floors) { const x = F.rooms.find((r) => r.key === key) || F.circuits.find((c) => c.key === key); if (x) return x; }
  return null;
}
