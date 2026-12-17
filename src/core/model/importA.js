// Importer for tool A (home-planner v2, "version":3 with party/front/use/group). Pure: json in, {project, report} out.
import { r2, rectPoly } from '../geometry/polygon.js';
import { FROM_A_USE, guessKindFromName, guessRoleFromName } from './kinds.js';
import { emptyProject, normNorth, openingFields, rectSideToEdge, dropUnplaceable, newReport, finishCounts, readWalls, finishReading, readSize } from './common.js';

const A_GRID = 0.25; // A: rooms smaller than one grid cell are skipped
const A_TYPES = new Set(['room', 'stairs', 'shaft', 'open']);

export function importA(d, det = { markersA: [], markersB: [] }) {
  const project = emptyProject(); const report = newReport('A', det);
  project.meta.importedFrom = 'A'; project.meta.notes = d.note ? String(d.note) : '';
  if (typeof d.north === 'number') project.orientation.north = normNorth(d.north);
  if (typeof d.wallH === 'number' && d.wallH > 2 && d.wallH < 5) project.wallH = d.wallH;
  if (Array.isArray(d.party)) project.party = [...new Set(d.party.map((s) => String(s).toUpperCase()).filter((s) => 'NSEW'.includes(s) && s.length === 1))];
  if (['N', 'S', 'E', 'W'].includes(String(d.front).toUpperCase())) project.street = String(d.front).toUpperCase();
  for (const [k, to] of [['fenceFront', 'front'], ['fenceSide', 'side'], ['parapet', 'parapet']]) if (typeof d[k] === 'number' && d[k] >= 0 && d[k] < 8) project.fences[to] = d[k];
  if (d.style && typeof d.style === 'object') project.style = d.style;
  if (Array.isArray(d.loads)) project.pv.loads = d.loads.filter((l) => Array.isArray(l) && l.length >= 5).map((l) => [String(l[0]), +l[1] || 0, +l[2] || 0, +l[3] || 0, +l[4] || 0]);

  readWalls(d, project, report); const sizes = [];
  let rid = 0, oid = 0;
  (d.floors || []).forEach((F, fi) => {
    const fl = { id: 'f' + fi, name: F.name || 'دور ' + (fi + 1), rooms: [], openings: [] };
    const lead = new Map();
    for (const r of F.rooms || []) {
      const x = r2(+r.x || 0), y = r2(+r.y || 0), w = r2(+r.w || 0), h = r2(+r.h || 0);
      if (w < A_GRID || h < A_GRID) { report.skipped.push({ what: 'room', floor: fl.name, room: r.name, reason: 'smaller-than-grid' }); continue; }
      const type = A_TYPES.has(r.type) ? r.type : 'room';
      const room = { id: 'r' + (++rid), name: String(r.name || 'غرفة ' + (fl.rooms.length + 1)), type, poly: rectPoly(x, y, w, h) };
      if (type === 'room') room.kind = FROM_A_USE[r.use] || guessKindFromName(room.name);
      if (type === 'stairs') { room.kind = 'stairs'; room.stair = { style: 'straight' }; }
      if (r.group) { const g = String(r.group); if (lead.has(g)) room.partOf = lead.get(g); else lead.set(g, room.id); }
      const th = {};
      if (typeof r.cond === 'boolean') th.cooled = r.cond;
      if (r.occ != null && isFinite(+r.occ)) th.occupants = Math.max(0, +r.occ);
      if (r.eq != null && isFinite(+r.eq)) th.equipmentW = Math.max(0, +r.eq);
      if (Object.keys(th).length) room.thermal = th;
      fl.rooms.push(room); readSize(r, fi, room, sizes);
    }
    for (const o of F.openings || []) {
      const same = fl.rooms.filter((r) => r.name === o.room);
      const room = same[Math.min(same.length - 1, Math.max(0, +o.part || 0))];
      if (!room) { report.skipped.push({ what: 'opening', floor: fl.name, room: o.room, reason: 'room-missing' }); continue; }
      const f = openingFields(o, true, report);
      const { edge, at } = rectSideToEdge(room, o.side || 'N', o.at != null ? +o.at : null);
      fl.openings.push({ id: 'o' + (++oid), room: room.id, edge, at: r2(at), ...f });
    }
    project.floors.push(fl);
  });
  dropUnplaceable(project, report);
  finishCounts(project, report);
  finishReading(d, project, report, sizes);
  // roles from names (B's name rules), once, here; stored in the project and editable from then on
  for (const fl of project.floors) for (const q of fl.rooms) { if (q.partOf != null || q.role) continue; const role = guessRoleFromName(q.name, q.kind); if (role) q.role = role; }
  return { project, report };
}
