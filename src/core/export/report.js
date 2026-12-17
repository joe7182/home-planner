// Printed report (Phase 5): a pure model of what the report says, built only from the calculations (getResults).
// No number is made here: every value is read from R (or measured from the plan with the same geometry the results
// use), then formatted. The words come through opts.t(key, params). The HTML is made by src/ui/print/report-html.js.
//
//   reportModel(project, R, { lang, t, date }) → { title, meta, sections: [{ id, title, blocks }] }
//   blocks (plain data):
//     {type:'para', text}                 {type:'note', text}               {type:'list', items:[text]}
//     {type:'kv', rows:[[label, value, unit, status]]}
//     {type:'table', columns:[text], rows:[[cell]], totals:[cell] | null}
//     {type:'plan', floor, title, north, legend:{fills, walls}}   (the renderer fills it with the drawing of floor `floor`)
//   value / cell: a string, or {text, value?, id?}: text is what is printed, value the calculation's raw number, id a
//   stable name for tests. status: the status word ('verify' / 'estimate' in the report language) when the number
//   rests on such a value, else ''. Tables carry a status column for the numbers of each row.
// Each area is built inside try/catch: an area that fails becomes a note (message rep.error), never a crash.
import { APP_VERSION, CALC_VERSION } from '../version.js';
import { statusOf, walk, isTrace, STATUS_ORDER } from '../assumptions/trace.js';
import { REGISTRY, val } from '../assumptions/registry.js';
import { pointsPlanSvg, elevationSvg, scheduleRows, wallPoints, wallWords, POINT_CODE, ORDER, paperScale, planExtent, BOX, rulesList } from './points-draw.js';
import { citySources, positionRows, DESIGN_EDITION } from '../data/cities.js';
import { PVGIS_MONTHLY } from '../data/pvgis-monthly.js';
import { groupId, buildWalls, markParty } from '../geometry/walls.js';
import { floorH } from '../geometry/heights.js';
import { area as polyArea } from '../geometry/polygon.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { fmt } from '../../i18n/format.js';

/** Section ids, in print order. */
export const REPORT_SECTIONS = ['cover', 'plan', 'rooms', 'cooling', 'electrical', 'points', 'pv', 'quantities', 'checks', 'verify', 'sources'];
/** Areas of getResults whose assumptions the report lists (the areas it shows). */
export const REPORT_AREAS = ['cooling', 'electrical', 'pv', 'quantities', 'checks'];
const WEAK = new Set(['verify', 'estimate']);
const QTY_UNIT = { pcs: 'pcs', bag: 'bag', 'm³': 'm3', 'm²': 'm2', kg: 'kg', m: 'm' };
const QTY_DIGITS = { bricks_or_blocks: 0, cement_bags_50kg: 0, doors: 0, rebar: 0 };

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? fmt(v, d) : '–');
const autoD = (v) => (Number.isInteger(v) ? 0 : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : 3);
const cell = (value, d, id) => ({ text: num(value, d), value, ...(id ? { id } : {}) });
const rangeCell = (lo, hi, d, id) => ({ text: `${num(lo, d)} – ${num(hi, d)}`, value: [lo, hi], ...(id ? { id } : {}) });

/** Status of a row of assumptions ('verify' wins over the stated status, as in the trace panel). */
const rowStatus = (a) => (a.verify ? 'verify' : a.status);
/** The weakest status of several traces. */
function worst(...traces) {
  let best = 'exact';
  for (const t of traces) { if (!isTrace(t)) continue; const s = statusOf(t); if (STATUS_ORDER.indexOf(s) < STATUS_ORDER.indexOf(best)) best = s; }
  return best;
}

/** Every trace reachable from an area result (deep, each object once). */
export function tracesIn(x, out = [], seen = new Set()) {
  if (!x || typeof x !== 'object' || seen.has(x)) return out; seen.add(x);
  if (isTrace(x)) { out.push(x); }
  for (const v of Array.isArray(x) ? x : Object.values(x)) if (v && typeof v === 'object') tracesIn(v, out, seen);
  return out;
}

/** Every assumption row used by the traces of the report's areas whose status is verify or estimate, by key. */
export function weakAssumptions(R, areas = REPORT_AREAS) {
  const m = new Map();
  for (const k of areas) {
    let v; try { v = R[k](); } catch { continue; }
    for (const t of tracesIn(v)) walk(t, (n) => { for (const a of n.assumptions || []) if (WEAK.has(rowStatus(a)) && !m.has(a.key)) m.set(a.key, a); });
  }
  return m;
}

/** Wall class and drawn thickness (m) of a wall run: the same rule as wallStyle() of the plan editor
 *  (src/ui/editor/draw.js), repeated here so the core does not import UI code. Keep the two in step. */
export function wallClass(r) {
  if (r.rail) return { cls: 'rail', w: 0.05 };
  if (r.fence) return { cls: 'fence', w: 0.1 };
  if (r.parapet) return { cls: 'parapet', w: 0.12 };
  if (r.ext) return r.party ? { cls: 'party', w: 0.24 } : { cls: 'ext', w: 0.24 };
  return { cls: 'int', w: 0.12 };
}
const WALL_ORDER = ['ext', 'party', 'int', 'parapet', 'fence', 'rail'];
const TYPE_ORDER = ['room', 'stairs', 'shaft', 'open', 'terrace', 'void'];

/** Legend of one floor: room fills used ({type, kind, label}) and wall types used ({cls, w, label}). */
export function planLegend(project, F, say) {
  const fills = new Map();
  for (const r of F.rooms) { const k = r.type === 'room' ? 'room:' + (r.kind || 'other') : r.type; if (!fills.has(k)) fills.set(k, { type: r.type, kind: r.type === 'room' ? r.kind || 'other' : null, label: r.type === 'room' ? say('ed.kind.' + (r.kind || 'other')) : say('ed.type.' + r.type) }); }
  const walls = new Map();
  try { for (const run of markParty(buildWalls(F), F, project.party || [])) { const c = wallClass(run); if (!walls.has(c.cls)) walls.set(c.cls, { ...c, label: say('rep.wall.' + c.cls) }); } } catch { /* no walls: legend of fills only */ }
  return {
    fills: [...fills.values()].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || String(a.kind).localeCompare(String(b.kind))),
    walls: [...walls.values()].sort((a, b) => WALL_ORDER.indexOf(a.cls) - WALL_ORDER.indexOf(b.cls)),
  };
}

export function reportModel(project, R, { lang = 'ar', t, date } = {}) {
  if (typeof t !== 'function') throw new Error('reportModel needs opts.t(key, params)');
  const say = (key, params) => t(key, params); // every word of the report
  const stWord = (s) => (WEAK.has(s) ? say('trace.status.' + s) : '');
  const st = (...traces) => stWord(worst(...traces));
  const s = R.settings; const cityId = s.cityId;
  const cityName = say('site.city.' + cityId);
  const area = (fn) => { try { const b = fn(); return b.length ? b : [{ type: 'note', text: say('rep.error', { msg: 'empty' }) }]; } catch (e) { return [{ type: 'note', text: say('rep.error', { msg: String((e && e.message) || e) }) }]; } };
  const projectName = (project.meta && project.meta.name) || '';
  const dateText = date instanceof Date ? date.toISOString().slice(0, 10) : date != null ? String(date) : '';

  const sections = [];
  const add = (id, blocks) => sections.push({ id, title: say('rep.sec.' + id), blocks });

  // ---------------------------------------------------------------- cover
  add('cover', area(() => {
    const rows = [
      [say('rep.cover.project'), projectName || say('rep.cover.noName'), '', ''],
      [say('rep.cover.city'), s.defaulted.includes('city') ? say('rep.cover.cityAssumed', { city: cityName }) : cityName, '', ''],
      ...(dateText ? [[say('rep.cover.date'), dateText, '', '']] : []),
      [say('rep.cover.app'), APP_VERSION, '', ''],
      [say('rep.cover.calc'), CALC_VERSION, '', ''],
      [say('rep.cover.method'), say('rep.cover.methodName'), '', ''],
    ];
    return [
      { type: 'kv', rows },
      { type: 'para', text: say('rep.cover.prelim') },
      { type: 'para', text: say('rep.cover.contents') },
      { type: 'list', items: REPORT_SECTIONS.filter((k) => k !== 'cover').map((k) => say('rep.sec.' + k)) },
    ];
  }));

  // ---------------------------------------------------------------- plan
  // each plan block carries what the sheet needs besides the drawing: the north angle (degrees, as the editor's north
  // arrow: rotate(north)) and the legend of the room fills and wall types used on that floor
  const north = (project.orientation && Number(project.orientation.north)) || 0;
  add('plan', area(() => (project.floors.length
    ? project.floors.map((F, fi) => ({ type: 'plan', floor: fi, title: say('rep.plan.floor', { floor: F.name }), north, legend: planLegend(project, F, say) }))
    : [{ type: 'note', text: say('rep.plan.none') }])));

  // ---------------------------------------------------------------- rooms
  add('rooms', area(() => {
    let Q = null; try { Q = R.quantities(); } catch { Q = null; }
    const blocks = [];
    const T = planWalls(project); // a plan read from a drawing: each room's area is inside, between the wall faces
    project.floors.forEach((F, fi) => {
      const groups = new Map(); const C = T ? clearRooms(F, T) : null;
      for (const r of F.rooms) {
        const g = groupId(F, r); if (!groups.has(g)) groups.set(g, { main: null, a: 0, gross: 0 });
        const x = groups.get(g); x.a += C ? C.rooms.get(r.id).area : polyArea(r.poly); x.gross += polyArea(r.poly); if (r.id === g) x.main = r;
      }
      const rows = [...groups.values()].filter((x) => x.main).map(({ main: r, a }) => [
        r.name || '–', r.type === 'room' ? say('ed.kind.' + (r.kind || 'other')) : say('ed.type.' + r.type), cell(a, 1, `rooms.${fi}.${r.id}`),
      ]);
      // the floor's indoor area is the take-off's (rooms + stairs); without it, the same sum from the same polygons
      const indoor = Q ? Q.floors[fi].floorArea.value : [...groups.values()].filter((x) => x.main && (x.main.type === 'room' || x.main.type === 'stairs')).reduce((acc, x) => acc + x.gross, 0);
      blocks.push({ type: 'para', text: say('rep.rooms.floor', { floor: F.name }) });
      if (!rows.length) { blocks.push({ type: 'note', text: say('rep.rooms.empty') }); return; }
      blocks.push({ type: 'table', columns: [say('rep.rooms.col.room'), say('rep.rooms.col.kind'), say(T ? 'rep.rooms.col.areaClear' : 'rep.rooms.col.area')], rows,
        totals: [say(T ? 'rep.rooms.floorTotalBuilt' : 'rep.rooms.floorTotal'), '', cell(indoor, 1, `rooms.${fi}.total`)] });
    });
    if (Q) blocks.push({ type: 'kv', rows: [[say(T ? 'rep.rooms.houseTotalBuilt' : 'rep.rooms.houseTotal'), cell(Q.floorArea.value, 1, 'rooms.total'), 'm²', '']] });
    return blocks;
  }));

  // ---------------------------------------------------------------- cooling
  add('cooling', area(() => {
    const C = R.cooling(); const blocks = [{ type: 'para', text: say('cool.method') }];
    for (const w of s.warnings) blocks.push({ type: 'note', text: say(w.key, w.params) });
    if (!C.units.length) { blocks.push({ type: 'note', text: say('cool.none') }); return blocks; }
    const nAc = C.units.reduce((a, u) => a + u.ac.n, 0), btu = C.units.reduce((a, u) => a + u.ac.btu, 0);
    blocks.push({ type: 'kv', rows: [
      [say('cool.total'), cell(C.total.value, 0, 'cool.total'), 'W', st(C.total)],
      [say('cool.range'), rangeCell(C.range.low, C.range.high, 0, 'cool.range'), 'W', st(C.range.trace)],
      [say('cool.acCount'), say('cool.acSum', { n: nAc, btu: num(btu, 0) }), '', ''],
    ] });
    // design conditions with their status and station
    const D = s.design; const src = citySources(cityId); const stn = src.station;
    blocks.push({ type: 'para', text: say('rep.cool.design') });
    const dRow = (k, label, unit) => [say(label), cell(D[k].value, 1, 'cool.design.' + k), unit, say('trace.status.' + rowStatus(D[k]))];
    blocks.push({ type: 'kv', rows: [dRow('Tdb', 'rep.cool.Tdb', '°C'), dRow('WB', 'rep.cool.WB', '°C'), dRow('DR', 'rep.cool.DR', 'K')] });
    blocks.push({ type: 'note', text: say('rep.cool.station', { name: stn.name, wmo: stn.wmo, km: stn.km, edition: DESIGN_EDITION }) });
    if (['Tdb', 'WB', 'DR'].some((k) => D[k].status === 'user')) blocks.push({ type: 'note', text: say('rep.cool.userDesign') });
    // room by room: peak, range, AC and its margin (delivered ÷ load, as a percentage; the selection rule keeps it ≥ 100 %)
    const pctOf = (m) => Math.floor(m * 100 + 1e-9);
    const rows = C.units.map((u) => [
      u.floor, u.name, cell(u.areaM2, 1), cell(u.peak.value, 0, `cool.peak.${u.fi}.${u.id}`), rangeCell(u.range.low, u.range.high, 0, `cool.range.${u.fi}.${u.id}`),
      { text: u.ac.n > 1 ? `${u.ac.n} × ${num(u.ac.size, 0)}` : num(u.ac.btu, 0), value: u.ac.btu, id: `cool.ac.${u.fi}.${u.id}` },
      { text: `${pctOf(u.ac.margin)} %`, value: u.ac.margin, id: `cool.margin.${u.fi}.${u.id}` },
      st(u.peak, u.acTrace),
    ]);
    blocks.push({ type: 'para', text: say('rep.cool.rooms') });
    blocks.push({ type: 'table',
      columns: [say('cool.col.floor'), say('cool.col.room'), say('cool.col.area'), say('cool.col.peak') + ' (W)', say('cool.col.range'), say('rep.cool.col.ac'), say('rep.cool.col.margin'), say('asm.col.status')],
      rows, totals: [say('cool.total'), '', '', cell(C.total.value, 0), rangeCell(C.range.low, C.range.high, 0), cell(btu, 0), '', st(C.total, C.range.trace)] });
    blocks.push({ type: 'note', text: say('rep.cool.marginNote') });
    for (const u of C.units) if (u.ac.margin < 1) blocks.push({ type: 'note', text: say('rep.cool.under', { room: u.name, pct: pctOf(u.ac.margin) }) });
    return blocks;
  }));

  // ---------------------------------------------------------------- electrical
  add('electrical', area(() => {
    const X = R.electrical(); const blocks = [{ type: 'para', text: say('elb.method', { volt: X.volt, method: X.method }) }];
    blocks.push({ type: 'para', text: say('rep.elec.summary') });
    blocks.push({ type: 'table', columns: [say('rep.elec.col.floor'), say('rep.elec.col.main'), say('rep.elec.col.demand'), say('rep.elec.col.circuits'), say('asm.col.status')],
      rows: X.floors.map((F, fi) => [F.name,
        F.demand ? cell(F.demand.mainIn.value, 0, `elec.main.${fi}`) : '–', F.demand ? cell(F.demand.total.value, 1, `elec.demand.${fi}`) : '–',
        cell(F.circuits.length, 0, `elec.circuits.${fi}`), F.demand ? st(F.demand.total, F.demand.mainIn) : '']), totals: null });
    for (const [fi, F] of X.floors.entries()) {
      blocks.push({ type: 'para', text: say('rep.elec.circuits', { floor: F.name }) + ' ' + say('elb.prelim') });
      if (!F.board) { blocks.push({ type: 'note', text: say('elb.noBoard') }); continue; }
      if (!F.circuits.length) { blocks.push({ type: 'note', text: say('rep.elec.noCircuits') }); continue; }
      blocks.push({ type: 'table',
        columns: [say('elb.ccol.id'), say('elb.ccol.type'), say('elb.ccol.rooms'), say('elb.ccol.Ib') + ' (A)', say('elb.ccol.In') + ' (A)', say('elb.ccol.cable') + ' (mm²)', say('elb.ccol.L') + ' (m)', say('asm.col.status')],
        rows: F.circuits.map((x) => [x.c.id, say('elb.type.' + x.c.type), x.c.rooms.join(say('elb.sep')), cell(x.c.Ib, 2), cell(x.c.In, 0, `elec.in.${fi}.${x.c.id}`),
          x.c.mm2 != null ? cell(x.c.mm2, 1) : say('elb.noCable'), cell(x.c.L, 1), st(x.IbT, x.InT, x.cableT, x.LT)]), totals: null });
    }
    if (X.messages.length) blocks.push({ type: 'para', text: say('elb.warnings', { n: X.messages.length }) }, { type: 'list', items: X.messages.map((m) => (m.key ? say(m.key, m.params) : m.raw)) });
    blocks.push({ type: 'note', text: say('elb.notIncluded') });
    return blocks;
  }));

  // ---------------------------------------------------------------- electrical points (Phase 7)
  // per floor: the points plan (symbols, codes, offsets), the elevation of every wall that carries points, and the
  // points schedule room by room. Drawings are SVG in metres (core/export/points-draw.js), printed at a real scale.
  add('points', area(() => {
    const X = R.electrical(); const E = X.E; const ov = project.assumptions || {};
    const zones = val('elec.bathZones', ov);
    const blocks = [{ type: 'para', text: say('pt.rep.intro') }, { type: 'note', text: say('pt.note.accuracy') }, { type: 'para', text: say('pt.rules.h') }, { type: 'list', items: rulesList(ov, say) }];
    const used = new Set(); for (const F of E.floors) for (const p of wallPoints(F)) used.add(p.rule);
    for (const k of ['light', 'strip']) if (E.floors.some((F) => F.points.some((p) => p.type === k))) used.add(k);
    blocks.push({ type: 'list', items: ORDER.filter((k) => used.has(k)).map((k) => `${POINT_CODE[k]} = ${say('pt.type.' + k)}`) });
    const sched = scheduleRows(E, say);
    E.floors.forEach((F, fi) => {
      const fl = project.floors.find((q) => q.id === F.id) || project.floors[fi]; if (!fl || !fl.rooms.length) return;
      const H = floorH(project, project.floors.indexOf(fl));
      // symbols and text about 2 mm on paper whatever scale the floor fits at (sized for 1:50, × scale / 50)
      const ex = planExtent(fl); const sc = paperScale(ex.w, ex.h, BOX.plan);
      blocks.push({ type: 'drawing', kind: 'plan', scale: sc, title: say('pt.rep.plan', { floor: F.name }), svg: pointsPlanSvg(fl, F, { t: say, k: sc / 50 * 1.4 }), note: say('pt.rep.planNote') });
      const pts = wallPoints(F);
      for (const f of (F.faces || []).filter((x) => pts.some((p) => p.face === x.key))) {
        const room = fl.rooms.find((r) => r.id === f.roomId);
        // walls at 1:100 (1:200 if longer than the sheet), the words and dimension rows sized for that scale (2 mm text)
        const sc = f.len * 1000 / 100 <= BOX.elevation.w - 15 ? 100 : 200; const svg = elevationSvg(f, F, H, { t: say, zones, k: sc / 50, bare: true });
        blocks.push({ type: 'drawing', kind: 'elevation', scale: sc, title: say('pt.rep.elev', { floor: F.name, room: (room && room.name) || '', wall: wallWords(f.label, say) }), svg });
      }
      // the schedule of the floor: one table, room by room (the room named on its first row)
      const groups = sched.filter((x) => x.fi === fi);
      if (groups.length) {
        blocks.push({ type: 'para', text: say('pt.rep.sched', { floor: F.name }) });
        blocks.push({ type: 'table', columns: [say('pt.col.room'), say('xt.col.mark'), say('xt.col.type'), say('pt.col.wall'), say('pt.col.ref'), say('pt.col.d') + ' (m)', say('pt.col.offset') + ' (m)', say('pt.col.z') + ' (m)', say('pt.col.circuit'), say('pt.col.breaker') + ' (A)', say('pt.col.checks')],
          rows: groups.flatMap((g) => g.rows.map((x, i) => [i ? '' : g.room || '', x.label, x.type, x.wallWords, x.ref, x.d != null ? cell(x.d, 2) : '', x.offset != null ? cell(x.offset, 2) : '', cell(x.z, 2), x.circuit, x.breaker != null ? cell(x.breaker, 0) : '', x.checks || (x.user ? say('pt.by.user') : '')])), totals: null });
      }
    });
    return blocks;
  }));

  // ---------------------------------------------------------------- solar PV
  add('pv', area(() => {
    const V = R.pv(); const b = V.sizing.base;
    const blocks = [{ type: 'para', text: say('pv.method') },
      { type: 'note', text: say(V.source === 'pvgis' ? 'pv.source.pvgis' : 'pv.source.clearSky', { city: cityName, tilt: V.tilt }) }];
    const rg = (tr, d, id) => (tr.range ? [[say('pv.range'), rangeCell(tr.range.low, tr.range.high, d, id), '', st(tr)]] : []);
    blocks.push({ type: 'para', text: say('rep.pv.system') });
    blocks.push({ type: 'kv', rows: [
      [say('pv.panels'), cell(V.panels.value, 0, 'pv.panels'), `× ${num(V.cfg.Wp, 0)} Wp`, st(V.panels)], ...rg(V.panels, 0, 'pv.panels.range'),
      [say('pv.kwpReal'), cell(V.kwpReal.value, 2, 'pv.kwp'), 'kWp', st(V.kwpReal)],
      [say('pv.batts'), cell(V.batts.value, 0, 'pv.batts'), '', st(V.batts)],
      [say('rep.pv.battType'), say('pv.batt.' + V.cfg.batt), '', ''],
      [say('pv.inv'), { text: (b.invN > 1 ? `${b.invN} × ${num(b.invKW, autoD(b.invKW))} = ` : '') + num(V.inv.value, autoD(V.inv.value)), value: V.inv.value, id: 'pv.inv' }, 'kW', st(V.inv)],
      [say('pv.year'), cell(V.year.value, 0, 'pv.year'), 'kWh', st(V.year)], ...rg(V.year, 0, 'pv.year.range'),
    ] });
    blocks.push({ type: 'para', text: say('rep.pv.months') });
    blocks.push({ type: 'table', columns: [say('pv.mcol.m'), say('pv.mcol.psh'), say('pv.mcol.pr'), say('pv.mcol.kwh'), say('asm.col.status')],
      rows: V.months.map((m, k) => [say('pv.mon.' + (k + 1)), cell(V.psh[k].value, 2), cell(V.pr[k].value, 3), cell(m.value, 0, `pv.month.${k + 1}`), st(V.psh[k], V.pr[k], m)]),
      totals: [say('pv.year'), '', '', cell(V.year.value, 0), st(V.year)] });
    if (V.attribution) blocks.push({ type: 'note', text: V.attribution });
    blocks.push({ type: 'note', text: say('pv.notIncluded') });
    return blocks;
  }));

  // ---------------------------------------------------------------- quantities
  add('quantities', area(() => {
    const Q = R.quantities(); const C = Q.cost; const cur = Q.currency || say('qtb.noCurrency');
    const blocks = [{ type: 'para', text: say('qtb.method') }];
    if (Q.notes.blockSpread) blocks.push({ type: 'note', text: say('results.blockSpread') });
    for (const w of Q.notes.warnings) blocks.push({ type: 'note', text: say(w.key, w.params) });
    const columns = [say('qtb.col.item'), say('qtb.col.qty'), say('rep.qty.col.unit'), say('qtb.col.range'), say('rep.qty.col.status'), ...(C ? [say('qtb.col.price', { cur }), say('qtb.col.cost', { cur })] : [])];
    const rows = Q.items.map((it) => {
      const d = QTY_DIGITS[it.key] ?? 1;
      return [say('formula.qty.' + it.key), cell(it.trace.value, d, 'qty.' + it.key), say('qtb.unit.' + (QTY_UNIT[it.trace.unit] || 'pcs')),
        it.trace.range ? rangeCell(it.trace.range.low, it.trace.range.high, d, 'qty.range.' + it.key) : '–', st(it.trace),
        ...(C ? [it.price != null ? cell(it.price, autoD(it.price)) : '', it.costTrace ? cell(it.costTrace.value, 0, 'qty.cost.' + it.key) : ''] : [])];
    });
    blocks.push({ type: 'table', columns, rows, totals: C ? [say('qtb.costTotal'), '', '', C.rangeTrace ? rangeCell(C.rangeTrace.value[0], C.rangeTrace.value[1], 0) : '', st(C.totalTrace), '', cell(C.total, 0, 'qty.costTotal')] : null });
    if (!C) blocks.push({ type: 'note', text: say('rep.qty.noCost') });
    blocks.push({ type: 'note', text: say('qtb.notIncluded') });
    return blocks;
  }));

  // ---------------------------------------------------------------- plan checks
  add('checks', area(() => {
    const K = R.checks(); const blocks = [{ type: 'para', text: say('chb.method') }];
    blocks.push({ type: 'para', text: say('chb.summary', { n: K.rows.length, bad: K.counts.bad.value, warn: K.counts.warn.value, note: K.counts.note.value, ok: K.counts.ok.value }) });
    blocks.push({ type: 'note', text: K.ownMins ? say('chb.minsOwn') : say('chb.minsDefault', { pattern: say('chb.pattern.' + K.pattern) }) });
    if (!K.rows.length) return blocks;
    blocks.push({ type: 'table', columns: [say('chb.col.status'), say('cool.col.floor'), say('chb.col.room'), say('chb.col.check'), say('chb.col.result'), say('chb.col.note'), say('asm.col.status')],
      rows: K.rows.map((r) => [{ text: say('chb.st.' + r.status), id: 'check.' + r.status }, r.floor, r.room, say(r.label.key, r.label.params), say(r.text.key, r.text.params),
        r.notes.map((n) => say(n.key, n.params)).join(''), st(r.valueTrace, r.limitTrace)]), totals: null });
    blocks.push({ type: 'note', text: say('chb.disclaimer') });
    return blocks;
  }));

  // ---------------------------------------------------------------- values to verify / estimates used
  add('verify', area(() => {
    const rows = [...weakAssumptions(R).values()].sort((a, b) => STATUS_ORDER.indexOf(rowStatus(a)) - STATUS_ORDER.indexOf(rowStatus(b)) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (!rows.length) return [{ type: 'para', text: say('rep.verify.none') }];
    const value = (v) => (typeof v === 'number' ? num(v, autoD(v)) : (() => { const x = typeof v === 'string' ? v : JSON.stringify(v); return x.length > 160 ? x.slice(0, 157) + '…' : x; })());
    return [{ type: 'para', text: say('rep.verify.intro') },
      { type: 'table', columns: [say('asm.col.key'), say('asm.col.value'), say('asm.col.status'), say('asm.col.source')],
        rows: rows.map((a) => [{ text: a.key in REGISTRY ? say('asm.' + a.key) : a.key, id: 'verify.' + a.key }, { text: value(a.value) + (a.unit && a.unit !== '-' ? ' ' + a.unit : '') },
          say('trace.status.' + rowStatus(a)), a.source + (a.conflict ? ' · ' + a.conflict : '')]), totals: null }];
  }));

  // ---------------------------------------------------------------- sources and attributions
  add('sources', area(() => {
    let pvgis = null; try { const V = R.pv(); pvgis = V.source === 'pvgis' ? { attribution: V.attribution, ref: V.ref } : null; } catch {
      const c = PVGIS_MONTHLY.cities[cityId]; pvgis = c && c.database ? { attribution: PVGIS_MONTHLY.meta.attribution, ref: PVGIS_MONTHLY.meta.source } : null;
    }
    const pos = positionRows(cityId);
    return [{ type: 'para', text: say('rep.src.intro') }, { type: 'list', items: [
      pvgis ? say('rep.src.pvgis', pvgis) : say('rep.src.pvgisNone'),
      say('rep.src.ashrae', { edition: DESIGN_EDITION }),
      say('rep.src.wikidata', { source: pos.lat.source }),
      say('rep.src.iana', { source: pos.tz.source }),
    ] }];
  }));

  return {
    title: say('rep.title', { name: projectName }),
    meta: { name: projectName, city: cityName, cityId, date: dateText, app: APP_VERSION, calc: CALC_VERSION, lang },
    // words of the sheet frame (title block) and of the plan sheets, so the renderer needs no dictionary
    words: {
      page: say('rep.footer.page'), of: say('rep.footer.of'), prelim: say('rep.footer.prelim'), version: say('rep.footer.version', { app: APP_VERSION, calc: CALC_VERSION }),
      scale: say('rep.plan.scale'), legend: say('rep.plan.legend'), fills: say('rep.plan.fills'), walls: say('rep.plan.walls'), north: say('ed.northLetter'), metre: say('rep.plan.metre'),
      noName: say('rep.cover.noName'),
    },
    sections,
  };
}
