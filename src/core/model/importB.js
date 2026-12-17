// Importer for tool B (house-plan-tool v2.8, "version":3 with kind/poly/part/stair/site). Pure: json in, {project, report} out.
import { r2, rectPoly, area } from '../geometry/polygon.js';
import { curvedStairGeom } from '../geometry/stairs.js';
import { FROM_B_KIND, guessKindFromName, guessRoleFromName } from './kinds.js';
import { emptyProject, normNorth, openingFields, rectSideToEdge, polySideToEdge, dropUnplaceable, newReport, finishCounts, readWalls, finishReading, readSize, readSheets, readExtras } from './common.js';

const B_GRID = 0.1;
const gsnap = (v) => r2(Math.round(v / B_GRID) * B_GRID);
const B_TYPES = new Set(['room', 'stairs', 'shaft', 'part', 'terrace', 'void']);
// a file with A's markers too (the reading prompt: 'open' = a yard open to the street) keeps A's open spaces; B itself
// (importB called alone, as the tests of B's own reading do) turned them into rooms
const AB_TYPES = new Set([...B_TYPES, 'open']);

export function importB(d, det = { markersA: [], markersB: [] }) {
  const project = emptyProject(); const report = newReport('B', det);
  project.meta.importedFrom = 'B'; project.meta.notes = d.note ? String(d.note) : '';
  if (typeof d.north === 'number') project.orientation.north = normNorth(d.north);
  if (typeof d.wallH === 'number' && d.wallH > 2 && d.wallH < 5) project.wallH = d.wallH;
  if (d.site && typeof d.site === 'object') {
    project.site = JSON.parse(JSON.stringify(d.site));
    // B rule w1: a side boundary is a party wall unless there is ≥ 1 m of side setback (W) / setback + passage (E)
    const s = d.site;
    if (!s.rules || s.rules.w1 !== false) {
      const setS = +s.setS || 0, pas = +s.passage || 0; const party = [];
      if (setS < 1) party.push('W'); if (setS + pas < 1) party.push('E');
      project.party = party; report.notes.push('party sides from site (B rule w1): ' + (party.join(',') || 'none'));
    }
  }
  // A's fields, if the file carries both markers (they do not collide with B's)
  if (Array.isArray(d.party) && !project.party.length) project.party = d.party.map((x) => String(x).toUpperCase()).filter((x) => 'NSEW'.includes(x) && x.length === 1);
  if (['N', 'S', 'E', 'W'].includes(String(d.front).toUpperCase())) project.street = String(d.front).toUpperCase();
  // fence and roof-parapet heights as A reads them (the reading request gives the parapet from the elevation)
  for (const [k, to] of [['fenceFront', 'front'], ['fenceSide', 'side'], ['parapet', 'parapet']]) if (typeof d[k] === 'number' && d[k] >= 0 && d[k] < 8) project.fences[to] = r2(d[k]);
  readSheets(d, project, report);
  const reading = !!(d.sheets || d.scale || d.walls); // the photo-path request's format

  readWalls(d, project, report);
  const sizes = [];
  let rid = 0, oid = 0;
  (d.floors || []).forEach((F, fi) => {
    const fl = { id: 'f' + fi, name: F.name || 'دور ' + (fi + 1), rooms: [], openings: [] };
    // this floor's own wall height (clear, floor to ceiling) when the reading gives it from a section
    if (typeof F.h === 'number' && F.h >= 2 && F.h <= 8) { fl.h = r2(F.h); if (Math.abs(fl.h - project.wallH) < 1e-9) delete fl.h; }
    const ex = readExtras(F.extras); if (ex.length) fl.extras = ex;
    // B saves a floor's background image as a data-URL string and reopens it at 40 px/m, opacity 0.6, offset 0
    // (B house-plan-tool-v2.8.html, file load). Kept with the same values; the scale can be set again in the Plot tab.
    if (typeof F.underlay === 'string' && /^data:image\//.test(F.underlay)) { fl.underlay = { src: F.underlay, pxPerM: 40, alpha: 0.6, dx: 0, dy: 0 }; report.changes.push(`floor ${fi + 1}: background image kept at B's default scale (40 px/m)`); }
    const idByName = new Map(); const pending = [];
    for (const r of F.rooms || []) {
      let poly, box = null;
      if (Array.isArray(r.poly) && r.poly.length >= 3) {
        poly = r.poly.map((q) => [r2(+q[0] || 0), r2(+q[1] || 0)]).filter((q, k, a) => k === 0 || q[0] !== a[k - 1][0] || q[1] !== a[k - 1][1]);
        if (poly.length >= 3 && poly[0][0] === poly[poly.length - 1][0] && poly[0][1] === poly[poly.length - 1][1]) poly.pop();
        if (poly.length < 3 || area(poly) < 0.05) { report.skipped.push({ what: 'room', floor: fl.name, room: r.name, reason: 'degenerate-polygon' }); continue; }
      } else {
        // a pasted reading: round the edges (x and x + w), not the width, so two rooms that share an edge keep sharing
        // it (follow-up 1); B's own files keep B's rule (each value on its own), which their tests compare exactly
        const x = gsnap(+r.x || 0), y = gsnap(+r.y || 0);
        const w = reading ? r2(gsnap((+r.x || 0) + (+r.w || 0)) - x) : gsnap(+r.w || 0), h = reading ? r2(gsnap((+r.y || 0) + (+r.h || 0)) - y) : gsnap(+r.h || 0);
        if (w < B_GRID || h < B_GRID) { report.skipped.push({ what: 'room', floor: fl.name, room: r.name, reason: 'smaller-than-grid' }); continue; }
        if (x !== +r.x || y !== +r.y || w !== +r.w || h !== +r.h) report.changes.push({ what: 'snapped-0.1', room: r.name });
        poly = rectPoly(x, y, w, h); box = { x, y, w, h };
      }
      const type = (det.markersA && det.markersA.length ? AB_TYPES : B_TYPES).has(r.type) ? r.type : 'room';
      const room = { id: 'r' + (++rid), name: String(r.name || 'غرفة ' + (fl.rooms.length + 1)), type, poly };
      if (r.kind) room.kind = FROM_B_KIND[r.kind] || 'other';
      // Phase 4 corrections: «ديك» (the reading prompt's word for a timber deck until then) reads as a rooster in Arabic;
      // a deck so named is called «تراس خشبي»
      if (room.kind === 'deck' && /^\s*(?:أرضية خشبية\s*)?\(?\s*(?:ال)?ديك\s*\)?\s*$/.test(room.name)) room.name = 'تراس خشبي';
      if (r.rail === true && type === 'terrace') room.rail = true;
      if (r.cover === true && type === 'terrace') room.cover = true;
      if (r.fromStair != null) room._fromStair = String(r.fromStair);
      readSize(r, fi, room, sizes);
      if (type === 'part') { room._group = r.group != null ? String(r.group) : null; pending.push(room); } else idByName.set(room.name, room.id);
      fl.rooms.push(room);
      if (type === 'stairs') {
        room.kind = 'stairs'; room.stair = { style: 'straight' };
        if (r.stair && r.stair.style === 'curved') {
          const side = ['N', 'S', 'E', 'W'].includes(String(r.stair.open).toUpperCase()) ? String(r.stair.open).toUpperCase() : 'E';
          if (!box) { room.stair = { style: 'curved', open: side, centre: (r.stair.c || []).map(Number), radius: +r.stair.rad || 0, openEdge: poly.length - 1 }; report.notes.push('curved stair given as polygon kept as is: ' + room.name); }
          else {
            const G = curvedStairGeom(box, side); room.poly = G.poly; room.stair = G.stair;
            const behind = r.stair.behind != null ? String(r.stair.behind) : null;
            G.leftovers.forEach((P, i) => {
              const q = { id: 'r' + (++rid), poly: P, fromStair: room.id };
              if (behind) { q.type = 'part'; q._group = behind; q.name = behind + ' · خلف الدرج' + (i ? ' 2' : ''); pending.push(q); }
              else { q.type = 'room'; q.kind = 'service'; q.name = 'خزانة خلف الدرج' + (i ? ' 2' : ''); }
              fl.rooms.push(q);
            });
          }
        }
      }
    }
    for (const q of fl.rooms) if (q._fromStair != null) { const st = fl.rooms.find((x) => x.name === q._fromStair && x.type === 'stairs'); if (st) q.fromStair = st.id; delete q._fromStair; }
    for (const q of pending) {
      const pid = q._group != null ? idByName.get(q._group) : undefined; delete q._group;
      if (pid) { const par = fl.rooms.find((x) => x.id === pid); q.partOf = pid; q.type = par.type; if (par.kind) q.kind = par.kind; }
      else { q.type = 'room'; report.changes.push({ what: 'part-without-parent', room: q.name }); }
    }
    for (const q of fl.rooms) if (q.type === 'room' && !q.kind) q.kind = guessKindFromName(q.name);
    for (const o of F.openings || []) {
      const room = fl.rooms.find((r) => r.name === o.room);
      if (!room) { report.skipped.push({ what: 'opening', floor: fl.name, room: o.room, reason: 'room-missing' }); continue; }
      const f = openingFields(o, true, report);
      let pl;
      if (o.edge != null) {
        const k = +o.edge; const P = room.poly; if (!(k >= 0 && k < P.length)) { report.skipped.push({ what: 'opening', floor: fl.name, room: o.room, reason: 'edge-missing' }); continue; }
        const L = Math.hypot(P[(k + 1) % P.length][0] - P[k][0], P[(k + 1) % P.length][1] - P[k][1]);
        pl = { edge: k, at: o.at == null ? L / 2 : Math.max(0, Math.min(L, +o.at)) };
      } else if (room.poly.length === 4 && isRect(room.poly)) pl = rectSideToEdge(room, o.side || 'N', o.at != null ? +o.at : null);
      else pl = polySideToEdge(room, o.side || 'N', o.at != null ? +o.at : null);
      fl.openings.push({ id: 'o' + (++oid), room: room.id, edge: pl.edge, at: r2(pl.at), ...f, ...(+o.rise === 2 && f.type === 'window' ? { rise: 2 } : {}) });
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

const isRect = (P) => P[0][1] === P[1][1] && P[1][0] === P[2][0] && P[2][1] === P[3][1] && P[3][0] === P[0][0] && P[1][0] > P[0][0] && P[2][1] > P[1][1];
