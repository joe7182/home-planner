// Schedules as plain data tables (Phase 5 exports): bill of quantities, load schedule, panel schedule, door and window
// schedule. Pure: reads the project and its results (R = getResults(project)) and returns tables that csv.js and
// xlsx.js write. No number is made here: every number cell is a value of R (or of the plan) at full precision, and
// rounding happens only when a writer displays it (csv.js rounds to the column's `digits`; xlsx keeps the full value).
//
//   scheduleTables(project, R, { lang, t }) → [{ id, title, columns, rows, totals?, notes }]
//     columns: [{ key, label, unit?, type: 'text' | 'number', digits? }]   (digits: decimals shown, default 2)
//     rows:    [{ <key>: value, …, _kind }]  _kind: 'item' | 'circuit' | 'board' | 'demand' | 'subtotal' | 'opening'
//              (keys starting with "_" are not cells: the writers skip them; _status is the status key of the row)
//     totals:  one row like the others (the last row of the table), or absent
//     notes:   sentences in the language of `t`, written under the table
//   t(key, params) is the language's lookup (the UI's ctx.t). Words for this module are the xt.* keys of
//   src/i18n/ui-export-tables.js; the rest are existing keys (qtb.*, elb.*, trace.status.*, formula.qty.*).
//
// Status of a row: the worst status (trace.js STATUS_ORDER: verify < estimate < user < design-rule < referenced < exact)
// of the traces its numbers come from, shown as words (trace.status.*). Rows that rest on an estimate or a verify
// value therefore say so.
//
// Opening marks (door and window schedule): on each floor, in the order the openings are stored, doors are numbered
// D1, D2 …, windows W1, W2 …, doorless openings O1, O2 … ; the numbers start again on every floor (the floor column
// tells them apart). The letters are the same in both languages.
import { statusOf, STATUS_ORDER } from '../assumptions/trace.js';
import { use, val } from '../assumptions/registry.js';
import { placeOpenings } from '../geometry/openings.js';
import { floorH, tallLimit } from '../geometry/heights.js';
import { groupId } from '../geometry/walls.js';
import { PRICEABLE } from '../results/quantities.js';
import { scheduleRows } from './points-draw.js';

/** The table ids, in the order scheduleTables returns them. */
export const TABLE_IDS = ['boq', 'loads', 'panels', 'openings', 'points'];

const UNIT_WORD = { pcs: 'pcs', bag: 'bag', 'm³': 'm3', 'm²': 'm2', kg: 'kg', m: 'm', m3: 'm3', m2: 'm2' };
const sum = (a) => a.reduce((s, x) => s + (typeof x === 'number' && Number.isFinite(x) ? x : 0), 0);
/** The worst of several statuses (unknown or empty ones ignored). */
export function worst(...list) {
  let best = null;
  for (const s of list) { if (!s) continue; const i = STATUS_ORDER.indexOf(s); if (i < 0) continue; if (best == null || i < STATUS_ORDER.indexOf(best)) best = s; }
  return best || 'exact';
}
const st = (tr) => (tr ? statusOf(tr) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** A number for a sentence (notes only): at most `d` decimals, no padding. */
const say = (v, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(d) : '');

/**
 * @param project the project (v4 model)
 * @param R       getResults(project)
 * @param o       { lang: 'ar' | 'en', t: (key, params) => string }
 */
export function scheduleTables(project, R, { lang = 'ar', t } = {}) {
  if (typeof t !== 'function') throw new Error('scheduleTables needs t(key, params)');
  const w = (key, params) => t(key, params || {}); // every word goes through here (keys are checked by the export test)
  const ctx = { project, R, lang, w, statusWord: (s) => w('trace.status.' + s) };
  return [boqTable(ctx), loadTable(ctx), panelTable(ctx), openingTable(ctx), pointsTable(ctx)].map((x) => ({ ...x, lang }));
}

// ------------------------------------------------------------------------------------------------ bill of quantities
function boqTable({ R, w, statusWord }) {
  const Q = R.quantities(); const C = Q.cost; const cur = Q.currency || '';
  const curUnit = cur || undefined;
  const columns = [
    { key: 'item', label: w('qtb.col.item'), type: 'text' },
    { key: 'code', label: w('xt.col.code'), type: 'text' },
    { key: 'qty', label: w('qtb.col.qty'), type: 'number', digits: 2 },
    { key: 'unit', label: w('xt.col.unit'), type: 'text' },
    { key: 'low', label: w('xt.col.low'), type: 'number', digits: 2 },
    { key: 'high', label: w('xt.col.high'), type: 'number', digits: 2 },
    { key: 'status', label: w('xt.col.status'), type: 'text' },
    { key: 'price', label: w('xt.col.price'), unit: curUnit, type: 'number', digits: 2 },
    { key: 'cost', label: w('xt.col.cost'), unit: curUnit, type: 'number', digits: 2 },
    { key: 'costLow', label: w('xt.col.costLow'), unit: curUnit, type: 'number', digits: 2 },
    { key: 'costHigh', label: w('xt.col.costHigh'), unit: curUnit, type: 'number', digits: 2 },
  ];
  const rows = Q.items.map((it) => {
    const s = statusOf(it.trace); const ct = it.costTrace;
    return {
      _kind: 'item', _status: s, _key: it.key,
      item: w('formula.qty.' + it.key), code: it.key, qty: it.trace.value, unit: w('qtb.unit.' + (UNIT_WORD[it.trace.unit] || 'pcs')),
      low: it.rangeTrace ? it.rangeTrace.value[0] : null, high: it.rangeTrace ? it.rangeTrace.value[1] : null,
      status: statusWord(s),
      price: ct ? it.price : null, cost: ct ? ct.value : null,
      costLow: ct && ct.range ? ct.range.low : null, costHigh: ct && ct.range ? ct.range.high : null,
    };
  });
  const totals = C
    ? { _kind: 'total', item: w('xt.boq.total'), cost: C.total, costLow: C.totalTrace.range ? C.totalTrace.range.low : null, costHigh: C.totalTrace.range ? C.totalTrace.range.high : null, status: statusWord(worst('user', ...rows.filter((r) => r.cost != null).map((r) => r._status))), _status: worst('user', ...rows.filter((r) => r.cost != null).map((r) => r._status)) }
    : { _kind: 'total', item: w('xt.boq.totalNone') };
  const warnKeys = new Map();
  for (const it of Q.items) for (const x of it.trace.warnings || []) if (x && x.key && !warnKeys.has(x.key)) warnKeys.set(x.key, x);
  const notes = [
    w('qtb.method'),
    w('xt.boq.rangeNote'),
    w('xt.note.status'),
    w('qtb.slab', { cm: Math.round(Q.slabT * 100), roof: w('opt.roof.' + Q.roof), masonry: w('opt.masonry.' + Q.masonry) }),
    ...(C ? [w('xt.boq.priced', { n: C.priced, all: PRICEABLE.length, cur: cur || w('qtb.noCurrency') }), w('qtb.w.costNotIncluded'),
      ...(C.perM2 != null ? [w('xt.boq.perM2', { v: say(C.perM2, 0), cur: cur || w('qtb.noCurrency'), area: say(Q.floorArea.value, 1) })] : [])]
      : [w('qtb.noPrices')]),
    w('xt.boq.concrete'),
    ...[...warnKeys.values()].map((x) => w(x.key, x.params)),
    ...(Q.notes.blockSpread ? [w('qtb.blockQty')] : []),
    ...(Q.notes.hollow ? [w('qtb.hollowNote')] : []),
    ...Q.notes.warnings.map((x) => w(x.key, x.params)),
    w('qtb.notIncluded'),
    w('xt.note.numbers'),
  ];
  return { id: 'boq', title: w('xt.boq.title'), columns, rows, totals, notes };
}

// ------------------------------------------------------------------------------------------------ load schedule
/** Connected load of a circuit in W, where the calculation states one; null for socket circuits (sized by their
 *  breaker, loads unknown) and for ACs sized from the area table (no electric power given). */
export function circuitLoadW(x, roomsById) {
  const c = x.c; const ins = (x.IbT && x.IbT.inputs) || {};
  if (c.type === 'lighting') return sum(c.roomIds.map((id) => (roomsById.get(id) ? roomsById.get(id).room.watts : 0)));
  if (c.type === 'water-heater' || c.type === 'cooker') return num(ins.loadW);
  if (c.type === 'ac') { const a = ins.acCurrent; return a && a.inputs ? num(a.inputs.electricPowerW) : null; }
  return null;
}
const circuitStatus = (x) => worst(st(x.IbT), st(x.InT), st(x.cableT), st(x.vdT));
const circuitWarnings = (c, w) => (c.warnings || []).map((x) => (x.key ? w(x.key, x.params) : x.text)).join(' | ');

function loadTable({ R, w, statusWord }) {
  const X = R.electrical();
  const columns = [
    { key: 'floor', label: w('xt.col.floor'), type: 'text' },
    { key: 'id', label: w('elb.ccol.id'), type: 'text' },
    { key: 'type', label: w('elb.ccol.type'), type: 'text' },
    { key: 'rooms', label: w('elb.ccol.rooms'), type: 'text' },
    { key: 'points', label: w('elb.ccol.points'), type: 'number', digits: 0 },
    { key: 'load', label: w('xt.col.load'), unit: 'W', type: 'number', digits: 0 },
    { key: 'Ib', label: w('elb.ccol.Ib'), unit: 'A', type: 'number', digits: 2 },
    { key: 'In', label: w('elb.ccol.In'), unit: 'A', type: 'number', digits: 0 },
    { key: 'cable', label: w('elb.ccol.cable'), unit: 'mm²', type: 'number', digits: 1 },
    { key: 'Ca', label: 'Ca', type: 'number', digits: 2 },
    { key: 'Cg', label: 'Cg', type: 'number', digits: 2 },
    { key: 'L', label: w('elb.ccol.L'), unit: 'm', type: 'number', digits: 1 },
    { key: 'Lf', label: w('elb.ccol.Lf'), unit: 'm', type: 'number', digits: 1 },
    { key: 'vd', label: w('elb.ccol.vd'), unit: '%', type: 'number', digits: 2 },
    { key: 'vdLimit', label: w('xt.col.vdLimit'), unit: '%', type: 'number', digits: 1 },
    { key: 'status', label: w('xt.col.status'), type: 'text' },
    { key: 'warnings', label: w('xt.col.warnings'), type: 'text' },
  ];
  const rows = []; const all = [];
  for (const F of X.floors) {
    const roomsById = new Map(F.rooms.map((x) => [x.room.id, x])); const mine = [];
    for (const x of F.circuits) {
      const c = x.c; const s = circuitStatus(x);
      const row = {
        _kind: 'circuit', _status: s, _floorId: F.id, _key: c.key,
        floor: F.name, id: c.id, type: w('elb.type.' + c.type), rooms: c.rooms.join(w('elb.sep')), points: c.points,
        load: circuitLoadW(x, roomsById), Ib: c.Ib, In: num(c.In), cable: num(c.mm2), Ca: num(c.Ca), Cg: num(c.Cg),
        L: num(c.L), Lf: num(c.Lf), vd: num(c.vdPct), vdLimit: num(c.vdLimit), status: statusWord(s), warnings: circuitWarnings(c, w),
      };
      rows.push(row); mine.push(row); all.push(row);
    }
    if (mine.length) rows.push(loadSum(mine, { _kind: 'subtotal', _floorId: F.id, floor: F.name, id: w('xt.load.floorTotal'), type: w('xt.load.circuits', { n: mine.length }) }));
  }
  const totals = loadSum(all, { _kind: 'total', floor: w('xt.load.total'), type: w('xt.load.circuits', { n: all.length }) });
  const c = X.cable;
  const notes = [
    w('elb.method', { volt: X.volt, method: X.method }), w('elb.prelim'),
    w('xt.load.cond', { t: c.ambient, Ca: c.Ca, Cg: c.Cg, n: c.nGrouped, st: statusWord(worst(st(c.CaT), st(c.CgT))) }),
    w('elb.cgFlag', { n: c.nGrouped }), ...(c.low ? [w('elb.w.ambientLow', { t: c.ambient })] : []),
    w(X.rules.heaterRule === 'instantaneous' ? 'elb.rule.heaterInst' : 'elb.rule.heaterTank'), w('elb.rule.ac', { pct: Math.round(X.rules.acFactor * 100) }),
    w('elb.acSource', { cooling: X.ac.fromCooling, table: X.ac.fromTable }),
    w('xt.load.loadNote'), w('xt.load.sumNote'), w('xt.note.status'),
    ...X.messages.map((m) => (m.key ? w(m.key, m.params) : m.raw)),
    w('elb.notIncluded'), w('xt.note.numbers'),
  ];
  return { id: 'loads', title: w('xt.loads.title'), columns, rows, totals, notes };
}
function loadSum(rows, head) {
  const loads = rows.map((r) => r.load).filter((v) => v != null);
  return { ...head, points: sum(rows.map((r) => r.points)), load: loads.length ? sum(loads) : null, Ib: sum(rows.map((r) => r.Ib)), In: sum(rows.map((r) => r.In)), _status: worst(...rows.map((r) => r._status)), status: '' };
}

// ------------------------------------------------------------------------------------------------ panel schedule
function panelTable({ project, R, w, statusWord }) {
  const X = R.electrical(); const ov = project.assumptions || {};
  const columns = [
    { key: 'floor', label: w('xt.col.floor'), type: 'text' },
    { key: 'board', label: w('xt.col.board'), type: 'text' },
    { key: 'item', label: w('xt.col.item'), type: 'text' },
    { key: 'desc', label: w('xt.col.desc'), type: 'text' },
    { key: 'rooms', label: w('elb.ccol.rooms'), type: 'text' },
    { key: 'count', label: w('xt.col.circuits'), type: 'number', digits: 0 },
    { key: 'current', label: w('xt.col.current'), unit: 'A', type: 'number', digits: 2 },
    { key: 'breaker', label: w('elb.ccol.In'), unit: 'A', type: 'number', digits: 0 },
    { key: 'cable', label: w('elb.ccol.cable'), unit: 'mm²', type: 'number', digits: 1 },
    { key: 'status', label: w('xt.col.status'), type: 'text' },
    { key: 'note', label: w('xt.col.note'), type: 'text' },
  ];
  const rows = []; let boards = 0, circuits = 0;
  for (const F of X.floors) {
    if (!F.board) { rows.push({ _kind: 'board', _floorId: F.id, _status: 'exact', floor: F.name, board: '', item: w('xt.panel.board'), note: w('elb.noBoard'), status: '' }); continue; }
    boards++; circuits += F.circuits.length;
    const where = w(F.board.main ? 'elb.boardMain' : 'elb.boardSub', { room: F.board.room || '' }); const D = F.demand;
    const head = { _kind: 'board', _floorId: F.id, floor: F.name, board: where, item: w('xt.panel.board'), desc: w(F.board.main ? 'xt.panel.mainBoard' : 'xt.panel.subBoard'), count: F.circuits.length };
    if (D) {
      const s = worst(st(D.total), st(D.mainIn), st(D.mainCable));
      const extra = num(D.total.inputs.extraFactor);
      const how = w('xt.panel.how', { light: say(D.parts.light.value), sockets: say(D.parts.sockets.value), heaters: say(D.parts.heaters.value), cooker: say(D.parts.cooker.value), ac: say(D.parts.ac.value), div: say(D.total.inputs.IbDiv), extra: say(extra, 3), total: say(D.total.value) });
      const extraNotes = [D.mainIn.value == null ? w('xt.panel.noMain', { A: say(D.total.value) }) : '', D.mainCable && D.mainCable.value == null ? w('elb.mainCableNone') : ''].filter(Boolean);
      rows.push({ ...head, current: D.total.value, breaker: num(D.mainIn.value), cable: D.mainCable ? num(D.mainCable.value) : null, _status: s, status: statusWord(s), note: [how, ...extraNotes].join(' ') });
    } else rows.push({ ...head, _status: 'exact', status: '', note: '' });
    for (const x of F.circuits) {
      const c = x.c; const s = circuitStatus(x);
      rows.push({ _kind: 'circuit', _floorId: F.id, _key: c.key, _status: s, floor: F.name, board: where, item: c.id, desc: w('elb.type.' + c.type), rooms: c.rooms.join(w('elb.sep')),
        current: c.Ib, breaker: num(c.In), cable: num(c.mm2), status: statusWord(s), note: circuitWarnings(c, w) });
    }
    if (D) {
      const part = (k, label, rule) => { const s = st(D.parts[k]); rows.push({ _kind: 'demand', _floorId: F.id, _part: k, _status: s, floor: F.name, board: where, item: w(label), desc: rule, current: D.parts[k].value, status: statusWord(s) }); };
      const ru = X.rules; const pc = (v) => say(v * 100, 1);
      const sk = val('elec.demand.sockets', ov), hi = val('elec.demand.heatersInstant', ov), ck = val('elec.demand.cooker', ov);
      part('light', 'xt.panel.d.light', w('xt.panel.r.light', { pct: pc(val('elec.demand.lighting', ov)) }));
      part('sockets', 'xt.panel.d.sockets', w('xt.panel.r.sockets', { largest: pc(sk.largest), others: pc(sk.others) }));
      part('heaters', 'xt.panel.d.heaters', ru.heaterRule === 'instantaneous' ? w('xt.panel.r.heatersInst', { first: pc(hi.first), second: pc(hi.second), rest: pc(hi.rest) }) : w('xt.panel.r.heatersTank', { pct: pc(val('elec.demand.heatersStorage', ov)) }));
      part('cooker', 'xt.panel.d.cooker', w('xt.panel.r.cooker', { first: ck.firstA, rest: pc(ck.rest) }));
      part('ac', 'xt.panel.d.ac', w('xt.panel.r.ac', { pct: pc(ru.acFactor) }));
      const sT = st(D.total);
      rows.push({ _kind: 'demand', _floorId: F.id, _part: 'div', _status: sT, floor: F.name, board: where, item: w('xt.panel.d.div'), desc: w('xt.panel.r.div'), current: num(D.total.inputs.IbDiv), status: statusWord(sT) });
      rows.push({ _kind: 'demand', _floorId: F.id, _part: 'total', _status: sT, floor: F.name, board: where, item: w('elb.maxDemand'), desc: w('xt.panel.r.total', { f: say(num(D.total.inputs.extraFactor), 3) }), current: D.total.value, breaker: num(D.mainIn.value), status: statusWord(sT) });
    }
    rows.push({ _kind: 'subtotal', _floorId: F.id, floor: F.name, board: where, item: w('xt.panel.boardTotal'), desc: w('xt.panel.sumNote'), count: F.circuits.length,
      current: sum(F.circuits.map((x) => x.c.Ib)), breaker: sum(F.circuits.map((x) => x.c.In)), status: '' });
  }
  const totals = { _kind: 'total', floor: w('xt.load.total'), item: w('xt.panel.boards', { n: boards }), count: circuits, status: '' };
  const notes = [w('xt.panel.intro'), w('elb.prelim'), w('xt.panel.perBoard'), w('xt.note.status'), w('elb.notIncluded'), w('xt.note.numbers')];
  return { id: 'panels', title: w('xt.panels.title'), columns, rows, totals, notes };
}

// ------------------------------------------------------------------------------------------------ doors and windows
const MARK = { door: 'D', window: 'W', opening: 'O' };
const TYPE_KEY = { door: 'xt.op.door', window: 'xt.op.window', opening: 'xt.op.opening' };

/** Openings of the project with their mark and the rooms on each side (also used by the tests). */
export function openingList(project) {
  const out = [];
  project.floors.forEach((fl, fi) => {
    const { placed, rejected } = placeOpenings(fl, floorH(project, fi), undefined, tallLimit(project, fi));
    const at = new Map(placed.map((p) => [p.op, p])); const why = new Map(rejected.map((r) => [r.op, r.reason]));
    const n = { door: 0, window: 0, opening: 0 };
    const nameOf = (g) => { const r = fl.rooms.find((q) => q.id === g); return r ? (r.name || r.id) : String(g); };
    for (const op of fl.openings || []) {
      const type = MARK[op.type] ? op.type : 'window'; n[type]++;
      const p = at.get(op); const room = fl.rooms.find((r) => r.id === op.room);
      const own = room ? groupId(fl, room) : op.room;
      let other;
      if (p) { const [a, b] = p.run.rooms; other = a === own ? b : a; }
      out.push({ fi, floor: fl.name, op, type, mark: MARK[type] + n[type], placed: !!p, reason: p ? null : (why.get(op) || 'not-placed'),
        sideA: room ? nameOf(own) : String(op.room), sideB: p ? (other == null ? null : nameOf(other)) : undefined });
    }
  });
  return out;
}

function openingTable({ project, w, statusWord }) {
  const ov = project.assumptions || {}; const ff = use('glass.frameFraction', ov); const ffStatus = ff.verify ? 'verify' : ff.status;
  const columns = [
    { key: 'floor', label: w('xt.col.floor'), type: 'text' },
    { key: 'mark', label: w('xt.col.mark'), type: 'text' },
    { key: 'id', label: w('xt.col.id'), type: 'text' },
    { key: 'type', label: w('xt.col.type'), type: 'text' },
    { key: 'sideA', label: w('xt.col.sideA'), type: 'text' },
    { key: 'sideB', label: w('xt.col.sideB'), type: 'text' },
    { key: 'count', label: w('xt.col.count'), type: 'number', digits: 0 },
    { key: 'w', label: w('xt.col.width'), unit: 'm', type: 'number', digits: 2 },
    { key: 'h', label: w('xt.col.height'), unit: 'm', type: 'number', digits: 2 },
    { key: 'sill', label: w('xt.col.sill'), unit: 'm', type: 'number', digits: 2 },
    { key: 'area', label: w('xt.col.area'), unit: 'm²', type: 'number', digits: 2 },
    { key: 'glass', label: w('xt.col.glass'), unit: 'm²', type: 'number', digits: 2 },
    { key: 'status', label: w('xt.col.status'), type: 'text' },
    { key: 'note', label: w('xt.col.note'), type: 'text' },
  ];
  const list = openingList(project); const rows = [];
  for (const x of list) {
    const o = x.op; const area = o.w * o.h; const isWin = x.type === 'window';
    const s = isWin ? worst('exact', ffStatus) : 'exact';
    rows.push({
      _kind: 'opening', _status: s, _type: x.type, _placed: x.placed, _floorIndex: x.fi,
      floor: x.floor, mark: x.mark, id: String(o.id), type: w(TYPE_KEY[x.type]), sideA: x.sideA,
      sideB: x.sideB === undefined ? '' : x.sideB === null ? w('xt.op.outside') : x.sideB,
      count: x.placed ? 1 : 0, w: o.w, h: o.h, sill: num(o.sill) ?? 0, area, glass: isWin ? area * ff.value : null,
      status: statusWord(s), note: x.placed ? '' : w('xt.op.notPlaced', { reason: w('xt.op.why.' + (['room-missing', 'edge-missing', 'no-wall', 'too-wide', 'too-tall'].includes(x.reason) ? x.reason : 'other')) }),
    });
  }
  const placed = rows.filter((r) => r._placed);
  const types = ['door', 'window', ...(rows.some((r) => r._type === 'opening') ? ['opening'] : [])];
  for (const ty of types) {
    const R = placed.filter((r) => r._type === ty);
    rows.push({ _kind: 'subtotal', _type: ty, _status: worst(...R.map((r) => r._status)), floor: w('xt.op.allFloors'), type: w(TYPE_KEY[ty]), mark: w('xt.op.subtotal'),
      count: R.length, area: sum(R.map((r) => r.area)), glass: ty === 'window' ? sum(R.map((r) => r.glass)) : null, status: '' });
  }
  const totals = { _kind: 'total', floor: w('xt.load.total'), mark: w('xt.op.all'), count: placed.length, area: sum(placed.map((r) => r.area)), glass: sum(placed.map((r) => r.glass)), status: '' };
  const notes = [
    w('xt.op.markRule'), w('xt.op.sides'),
    w('xt.op.glassNote', { f: ff.value, st: statusWord(ffStatus) }),
    w('xt.op.qtyLink'),
    ...(rows.some((r) => r._kind === 'opening' && !r._placed) ? [w('xt.op.notPlacedNote')] : []),
    w('xt.note.status'), w('xt.note.numbers'),
  ];
  return { id: 'openings', title: w('xt.openings.title'), columns, rows, totals, notes };
}

// ------------------------------------------------------------------------------------------------ electrical points (Phase 7)
/** Every point room by room: its wall, the reference it is measured from, the distance from that reference and from
 *  the wall's left corner, its height, its circuit and breaker. Positions are geometry (exact to the centimetre the
 *  model keeps); heights and clearances are conventions (registry, estimate / design-rule) unless you set them. */
function pointsTable({ R, w, statusWord }) {
  const columns = [
    { key: 'floor', label: w('xt.col.floor'), type: 'text' },
    { key: 'room', label: w('pt.col.room'), type: 'text' },
    { key: 'mark', label: w('xt.col.mark'), type: 'text' },
    { key: 'id', label: w('xt.col.id'), type: 'text' },
    { key: 'type', label: w('xt.col.type'), type: 'text' },
    { key: 'wall', label: w('pt.col.wall'), type: 'text' },
    { key: 'ref', label: w('pt.col.ref'), type: 'text' },
    { key: 'd', label: w('pt.col.d'), unit: 'm', type: 'number', digits: 2 },
    { key: 'offset', label: w('pt.col.offset'), unit: 'm', type: 'number', digits: 2 },
    { key: 'z', label: w('pt.col.z'), unit: 'm', type: 'number', digits: 2 },
    { key: 'circuit', label: w('pt.col.circuit'), type: 'text' },
    { key: 'breaker', label: w('pt.col.breaker'), unit: 'A', type: 'number', digits: 0 },
    { key: 'by', label: w('pt.col.by'), type: 'text' },
    { key: 'status', label: w('xt.col.status'), type: 'text' },
    { key: 'checks', label: w('pt.col.checks'), type: 'text' },
  ];
  let E = null; try { E = R.electrical().E; } catch { E = null; }
  const rows = [];
  for (const g of E ? scheduleRows(E, w) : []) for (const x of g.rows) {
    const s = x.user ? 'user' : 'estimate';
    rows.push({ _kind: 'point', _status: s, _id: x.id, _floorIndex: g.fi, floor: g.floor, room: g.room, mark: x.label, id: x.id, type: x.type,
      wall: x.wallWords, ref: x.ref, d: x.d, offset: x.offset, z: x.z, circuit: x.circuit, breaker: x.breaker, by: x.by, status: statusWord(s), checks: x.checks });
  }
  const pts = rows.filter((r) => r.offset != null);
  const totals = { _kind: 'total', floor: w('xt.load.total'), mark: w('pt.count', { n: pts.length }), status: '', checks: w('pt.countBad', { n: pts.filter((r) => r.checks).length }) };
  const notes = [w('pt.note.method'), w('pt.note.ref'), w('pt.note.accuracy'), w('pt.note.status'), w('xt.note.numbers')];
  return { id: 'points', title: w('pt.title'), columns, rows, totals, notes };
}

