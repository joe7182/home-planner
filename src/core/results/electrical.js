// Electrical results with traces. The layout and sizing are calc/electrical.js (generateElectrical, unchanged, so the
// legacy tests hold): this module runs it once, mode 'v3', with the AC of every cooled room taken from the cooling
// result (opts.acByRoom), and explains each number shown afterwards. Every trace value is exactly the calculation's.
//
// Standing rules (all from the registry, shown in the tab): cable ambient 45 °C (estimate) → Ca; grouping (estimate,
// default one circuit per conduit) → Cg, flagged; a warning when the ambient is set below 40 °C; tank water heaters at
// 100 % and air conditioners at 100 % in the maximum demand.
import { generateElectrical, SOCKET_TYPES } from '../calc/electrical.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input } from '../assumptions/trace.js';
import { floorH } from '../geometry/heights.js';

const r2 = (x) => Math.round(x * 100) / 100;

/** Core warning → message {key, params} where the words are ours; texts the core writes in Arabic are kept raw. */
function message(w, E) {
  const c = E.cable || {};
  switch (w.code) {
    case 'ambient-low': return { key: 'elb.w.ambientLow', params: { t: c.ambient } };
    case 'ambient-outside-table': return { key: 'elb.w.ambientOut', params: { t: c.ambient } };
    case 'grouping-outside-table': return { key: 'elb.w.groupOut', params: { n: c.nGrouped, col: c.CgRowN, cg: c.Cg } };
    case 'main-cable-table': { const F = E.floors.find((f) => f.id === w.floor); return { key: 'elb.w.mainCable', params: { floor: F ? F.name : '', In: F ? F.mainIn : '' } }; }
    default:
      // every other warning carries its own message key (circuits, board, strips, sockets, routes, main over 125 A);
      // `text` is kept only because mode B reproduces B's own warning list
      if (w.key) return { key: w.key, params: w.params || {} };
      return { raw: w.text, code: w.code };
  }
}

/**
 * @returns {E (generateElectrical output), ac: {fromCooling, fromTable, coolingError}, cable: {ambientT, CaT, CgT, CaCgT, ambient, nGrouped, Ca, Cg, low},
 *           floors: [{name, board, rooms:[…traces], circuits:[…traces], demand:{parts, total, mainIn, mainCable}}], messages, rules, traces}
 */
export function electricalResults(project, s, ov = {}, R) {
  const A = (keys) => keys.map((k) => (k === 'supply.voltage' || k === 'supply.voltage' || k === 'supply.voltage' ? s.voltage : use(k, ov))); // the project's one supply voltage row
  // ---- AC of every cooled room from the cooling result (same room ids); the area table stays for the others
  const acByRoom = {}; const coolUnits = new Map(); let coolingError = null; let S = null;
  try {
    const C = R && R.cooling ? R.cooling() : null;
    if (C) { S = C.setup.S; for (const u of C.units) { acByRoom[u.id] = { btu: u.ac.btu, amps: u.ac.amps }; coolUnits.set(u.id, u); } }
  } catch (e) { coolingError = e.message; }
  const E = generateElectrical(project, {}, { mode: 'v3', acByRoom, voltRow: s.voltage, slabT: s.slabT });
  const volt = s.voltage.value;

  // ---- cable conditions (one for the whole installation)
  const cab = E.cable;
  const ambientT = tr(cab.ambient, '°C', 'elec.ambientT', {}, { assumptions: A(['elec.ambient']), warnings: cab.ambient < 40 ? [{ key: 'elb.w.ambientLow', params: { t: cab.ambient } }] : [] });
  const CaT = tr(cab.Ca, '-', 'elec.Ca', { ambient: ambientT, CaTableRowC: cab.CaRowT }, { assumptions: A(['elec.Ca.table']) });
  const CgT = tr(cab.Cg, '-', 'elec.Cg', { nGrouped: cab.nGrouped, CgTableColumn: cab.CgRowN }, { assumptions: A(['elec.grouping.n', 'elec.Cg.table']), warnings: [{ key: 'elb.cgFlag', params: { n: cab.nGrouped } }] });
  const cable = { ambientT, CaT, CgT, CaCgT: cab.trace, ambient: cab.ambient, nGrouped: cab.nGrouped, Ca: cab.Ca, Cg: cab.Cg, low: cab.ambient < 40, userAmbient: 'elec.ambient' in ov, userGrouping: 'elec.grouping.n' in ov };
  const roots = [ambientT, CaT, CgT, cab.trace];
  let fromCooling = 0, fromTable = 0;

  const floors = E.floors.map((F) => {
    const rooms = F.rooms.map((room) => {
      const luxRow = room.trace.assumptions[0]; // the calculation lists the room's lux row first
      const areaT = tr(room.area, 'm²', 'plan.measure', { room: room.name, what: { key: 'trace.what.roomParts' } });
      const luxT = tr(room.lux, 'lx', 'elec.luxRoom', { kind: room.kind }, { assumptions: [luxRow] });
      const lumensT = tr(room.lumens, 'lm', 'elec.lumens', { lux: luxT, areaM2: areaT });
      const lightAsm = A(['elec.style', 'elec.light.lmFitting', 'elec.light.uf', 'elec.light.mf']);
      const LR = room.lightRule && room.lightRule.by !== 'line' && room.lightRule.by !== 'outdoor' ? room.lightRule : null;
      // an open-air space with no ceiling has wall lights, no downlights (elec.outdoor): its count is in room.trace
      const downT = room.lightRule && room.lightRule.by === 'outdoor' ? null : tr(room.nFit, 'pcs', 'elec.downlights', { requiredLm: lumensT, style: room.style, lmPerDownlightEffective: val('elec.light.lmFitting', ov) * val('elec.light.uf', ov) * val('elec.light.mf', ov), stripLmEffective: room.stripLm,
        ...(LR ? { downlightsByLumenMethod: LR.nLumen, downlightsBySpacing: LR.nSpacing, maxSpacingM: LR.maxSpacing, decidedBy: { key: LR.by === 'spacing' ? 'elb.in.bySpacing' : 'elb.in.byLumen' }, luxEstimated: LR.luxEst } : {}), lighting: room.trace },
      { assumptions: LR ? [...lightAsm, ...A([LR.circulation ? 'elec.light.circulation' : 'elec.light.maxSpacing'])] : lightAsm });
      const stripT = room.stripM > 0 ? tr(room.stripM, 'm', 'elec.strip', { style: room.style, coveInsetM: val('elec.strip.coveInset', ov), stripLmEffective: room.stripLm, shortLm: room.short, lighting: room.trace },
        { assumptions: A(['elec.strip.coveInset', 'elec.strip.minWidth', 'elec.strip.lmPerM', 'elec.strip.uf', 'elec.light.mf', 'elec.strip.wPerM']) }) : null;
      const taskT = room.taskM ? tr(room.taskM, 'm', 'plan.measure', { room: room.name, what: { key: 'trace.what.counterStrip' } }, { assumptions: A(['elec.layout']) }) : null;
      const wattsT = room.taskM ? tr(room.watts, 'W', 'elec.roomLighting', { lightingWithoutTaskW: room.trace, taskStripM: taskT, taskStripW: r2(room.taskM * val('elec.strip.wPerM', ov)) }, { assumptions: A(['elec.strip.wPerM']) }) : room.trace;
      const socketsT = room.socketGap
        ? tr(room.sockets, 'pcs', 'elec.socketCount', { kind: room.kind, byRoomKind: room.socketGap.base, addedForGaps: room.socketGap.added, maxGapM: room.socketGap.maxGap }, { assumptions: A(['elec.sockets', 'elec.socketGap', 'elec.socketGap.kinds']) })
        : tr(room.sockets, 'pcs', 'elec.socketCount', { kind: room.kind }, { assumptions: A(['elec.sockets', 'elec.layout']) });
      const heaterT = room.heater ? tr(room.heater, 'W', 'elec.heater', {}, { assumptions: A(['elec.load.heaterW']) }) : null;
      let acT = null, acBtuT = null;
      if (room.ac) {
        const u = room.ac.from === 'cooling' ? coolUnits.get(room.id) : null;
        if (u) {
          fromCooling++;
          acBtuT = u.acTrace;
          acT = tr(room.ac.amps, 'A', 'elec.ac.fromCooling', { acSelected: u.acTrace, acUnit: S.unit, units: u.ac.n, eerAtDesign: u.ac.eerAtDesign, electricPowerW: u.ac.P, voltage: S.volt, powerFactor: val('ac.powerFactor', ov) },
            { assumptions: A(['ac.eer', 'ac.eerDerate', 'supply.voltage', 'ac.powerFactor']) });
        } else {
          fromTable++;
          acT = room.ac.trace;
          acBtuT = tr(room.ac.btu, 'BTU/h', 'elec.ac.byArea', room.ac.trace.inputs, { assumptions: room.ac.trace.assumptions, warnings: [{ key: 'elb.acTableNote', params: {} }] });
        }
      }
      const t = { areaT, luxT, lumensT, downT, stripT, taskT, wattsT, socketsT, heaterT, acT, acBtuT };
      roots.push(...Object.values(t).filter(Boolean));
      return { room, ...t };
    });
    const roomOf = new Map(rooms.map((x) => [x.room.id, x]));
    const circuits = F.circuits.map((c) => {
      let IbT;
      if (c.type === 'lighting') {
        const W = c.roomIds.reduce((a, id) => a + (roomOf.get(id) ? roomOf.get(id).room.watts : 0), 0);
        IbT = tr(c.Ib, 'A', 'elec.Ib', { circuitType: c.type, rooms: c.rooms.join(', '), lightingW: r2(W), voltage: volt }, { assumptions: A(['supply.voltage', 'elec.circuit.maxLightRooms', 'elec.circuit.maxLightW']) });
      } else if (SOCKET_TYPES.includes(c.type)) {
        IbT = tr(c.Ib, 'A', 'elec.Ib', { circuitType: c.type, rooms: c.rooms.join(', ') }, { assumptions: A(['elec.circuit.socketA', 'elec.circuit.maxSockets']) });
      } else if (c.type === 'ac') {
        const x = roomOf.get(c.roomIds[0]);
        IbT = tr(c.Ib, 'A', 'elec.Ib', { circuitType: c.type, rooms: c.rooms.join(', '), acCurrent: x && x.acT ? x.acT : c.Ib });
      } else {
        const key = c.type === 'cooker' ? 'elec.load.ovenW' : 'elec.load.heaterW';
        IbT = tr(c.Ib, 'A', 'elec.Ib', { circuitType: c.type, rooms: c.rooms.join(', '), loadW: val(key, ov), voltage: volt }, { assumptions: A([key, 'supply.voltage']) });
      }
      const InT = tr(c.In, 'A', 'elec.breaker', { Ib: IbT }, { assumptions: A(['elec.mcb']) });
      const pointsT = tr(c.points, 'pcs', 'elec.points', { rooms: c.rooms.join(', ') });
      const LT = tr(c.L, 'm', 'elec.cableRun', { points: c.points, board: F.board ? F.board.room : '' }, { assumptions: A(['elec.layout']) });
      const LfT = tr(c.Lf, 'm', 'elec.farthest', { board: F.board ? F.board.room : '', storeyHeightM: input(floorH(project, Math.max(0, project.floors.findIndex((f) => f.id === F.id))), 'm', 'your plan') }, { assumptions: A(['elec.layout']) });
      const row = c.mm2 != null ? val('elec.cableTable', ov).find((x) => x[0] === c.mm2) : null;
      const vdT = c.vdPct != null ? tr(c.vdPct, '%', 'elec.vd', { In: InT, farthestPointM: LfT, cable: c.trace, mVperAm: row ? row[4] : null, voltage: volt, vd: c.vd, vdLimitPct: c.vdLimit },
        { assumptions: A(['elec.cableTable', 'elec.vdUsesIn', 'supply.voltage', 'elec.vdLimit']) }) : null;
      const t = { pointsT, IbT, InT, cableT: c.trace, LT, LfT, vdT };
      roots.push(...Object.values(t).filter(Boolean));
      return { c, ...t };
    });
    let demand = null;
    if (F.demand) {
      const D = F.demand; const of = (types, k) => F.circuits.filter((c) => types.includes(c.type)).map((c) => c[k] || 0);
      const heaterKey = val('elec.demand.heaterType', ov) === 'instantaneous' ? 'elec.demand.heatersInstant' : 'elec.demand.heatersStorage';
      const g = (v, group, currents, keys) => tr(v, 'A', 'elec.demandGroup', { group, circuitsA: currents }, { assumptions: A(keys) });
      const parts = {
        light: g(D.light, 'lighting', of(['lighting'], 'Ib'), ['elec.demand.lighting']),
        sockets: F.socketDemand
          ? tr(D.sockets, 'A', 'elec.demandGroup', { group: 'sockets', circuitsA: F.socketDemandA, socketCircuits: F.socketDemand.circuits, socketCircuitsCounted: F.socketDemand.counted, kitchenSocketAreaM2: F.socketDemand.kitchenM2, otherSocketAreaM2: F.socketDemand.otherM2, areaLimitM2: F.socketDemand.maxA },
            { assumptions: A(['elec.demand.sockets', 'elec.demand.socketsBy', 'elec.socketRadial.maxArea']) })
          : g(D.sockets, 'sockets', of(SOCKET_TYPES, 'In'), ['elec.demand.sockets']),
        heaters: g(D.heaters, 'water-heater', of(['water-heater'], 'Ib'), [heaterKey, 'elec.demand.heaterType']),
        cooker: g(D.cooker, 'cooker', of(['cooker'], 'Ib'), ['elec.demand.cooker']),
        ac: g(D.ac, 'ac', of(['ac'], 'Ib'), ['elec.demand.ac']),
      };
      const dt = F.demandTrace;
      const total = tr(F.IbDesign, 'A', 'elec.maxDemand', { ...parts, IbDiv: F.IbDiv, extraFactor: dt.inputs.extraFactor, heaterRule: dt.inputs.heaterRule }, { refs: dt.refs, assumptions: dt.assumptions, warnings: dt.warnings });
      const mainIn = tr(F.mainIn, 'A', 'elec.mainBreaker', { maxDemand: total }, { assumptions: A(['elec.mainMcb']) });
      const mainCable = F.mainCable ? F.mainCable.trace : null;
      demand = { parts, total, mainIn, mainCable };
      roots.push(...Object.values(parts), total, mainIn, ...(mainCable ? [mainCable] : []));
    }
    return { id: F.id, name: F.name, board: F.board, rooms, circuits, demand };
  });

  let messages = E.warnings.map((w) => ({ ...message(w, E), floor: w.floor || null }));
  // the maximum demand above 125 A: one sentence for the house naming each floor, not the same sentence per floor
  const big = messages.filter((m) => m.key === 'elb.w.mainOver125');
  if (big.length > 1) {
    const at = messages.indexOf(big[0]); messages = messages.filter((m) => m.key !== 'elb.w.mainOver125');
    messages.splice(at, 0, { key: 'elb.w.mainOver125All', params: { items: big.map((m) => ({ floor: m.params.floor, A: m.params.A })) }, floor: null });
  }
  const rules = { heaterRule: val('elec.demand.heaterType', ov), acFactor: val('elec.demand.ac', ov), heaterW: val('elec.load.heaterW', ov) };
  return { E, ac: { fromCooling, fromTable, coolingError }, cable, floors, messages, rules, volt, method: val('elec.method', ov), traces: roots };
}
