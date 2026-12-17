// Shared pieces of the importers: the empty v4 project, side → edge conversion, opening defaults, final placement check.
import { r2, centroid } from '../geometry/polygon.js';
import { placeOpenings, END_MARGIN } from '../geometry/openings.js';
import { floorH, tallLimit } from '../geometry/heights.js';
import { floorBox } from '../geometry/walls.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { area } from '../geometry/polygon.js';

export const SCHEMA_VERSION = 4;
export const APP_VERSION = '3.0.0';

export function emptyProject() {
  return {
    format: 'home-planner', schemaVersion: SCHEMA_VERSION,
    meta: { name: '', notes: '', importedFrom: null, app: APP_VERSION },
    units: 'm', orientation: { north: 0 }, street: 'S', party: [],
    fences: {}, wallH: 3, site: null, climate: null, assumptions: {}, prices: {}, pv: {}, style: null, electrical: {},
    floors: [],
  };
}

export const normNorth = (n) => ((n % 360) + 360) % 360;

/** Opening defaults shared by A and B (`fromJSON`): door/opening 0.9 × 2.1 sill 0, window 1.2 × 1.2 sill 0.9. */
export function openingFields(o, keepOpeningType, report) {
  let type = o.type === 'door' ? 'door' : o.type === 'opening' ? 'opening' : 'window';
  if (type === 'opening' && !keepOpeningType) type = 'opening';
  const isWin = type === 'window';
  const w = +o.w || (isWin ? 1.2 : 0.9), h = +o.h || (isWin ? 1.2 : 2.1);
  let sill = 0;
  if (isWin) {
    if (o.sill === 0) { sill = 0; report.changes.push({ what: 'window-sill-0-kept', room: o.room, note: 'A and B turned sill 0 into 0.9 (`+o.sill||0.9`); v3 keeps 0' }); }
    else sill = +o.sill || 0.9;
  }
  return { type, w: r2(w), h: r2(h), sill: r2(sill), swing: o.swing === -1 ? -1 : 1 };
}

/** Rectangle room (poly from rectPoly: corners NW, NE, SE, SW): side N/E/S/W + `at` → edge + distance along that edge. */
export function rectSideToEdge(room, side, at) {
  const s = String(side || 'N').toUpperCase(); const x0 = room.poly[0][0], y0 = room.poly[0][1];
  const w = room.poly[1][0] - x0, h = room.poly[2][1] - y0;
  const clamp = (v, L) => Math.max(0, Math.min(L, v));
  if (s === 'E') return { edge: 1, at: at == null ? h / 2 : clamp(at, h) };
  if (s === 'S') return { edge: 2, at: at == null ? w / 2 : clamp(w - at, w) };
  if (s === 'W') return { edge: 3, at: at == null ? h / 2 : clamp(h - at, h) };
  return { edge: 0, at: at == null ? w / 2 : clamp(at, w) };
}

/** B's rule for side N/S/E/W on a polygon room: the edge facing that way most; `at` measured from the room box's left (N/S) or top (E/W). */
export function polySideToEdge(room, side, at) {
  const P = room.poly; const want = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[String(side).toUpperCase()] || [0, -1];
  let bk = 0, bs = -2; const [gx, gy] = centroid(P);
  for (let k = 0; k < P.length; k++) {
    const a = P[k], b = P[(k + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if ((gx - mx) * nx + (gy - my) * ny > 0) { nx = -nx; ny = -ny; }
    const sc = nx * want[0] + ny * want[1] + L * 1e-3; if (sc > bs) { bs = sc; bk = k; }
  }
  const A = P[bk], B = P[(bk + 1) % P.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (at == null) return { edge: bk, at: L / 2 };
  const ns = Math.abs(want[1]) > 0; const x0 = Math.min(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1]));
  const c0 = ns ? A[0] : A[1], c1 = ns ? B[0] : B[1], target = (ns ? x0 : y0) + at;
  const t = Math.abs(c1 - c0) > 1e-9 ? (target - c0) / (c1 - c0) * L : L / 2;
  return { edge: bk, at: Math.max(0, Math.min(L, t)) };
}

/** Drop openings that do not fit their wall (same rule as A and B) and list them in the report. */
export function dropUnplaceable(project, report) {
  for (const [fi, fl] of project.floors.entries()) {
    const H = floorH(project, fi); const tall = tallLimit(project, fi); const { rejected } = placeOpenings(fl, H, undefined, tall);
    const bad = new Set();
    for (const x of rejected) {
      const room = fl.rooms.find((r) => r.id === x.op.room); const name = room ? room.name : x.op.room;
      // too wide for its wall / too tall for the storey: shortened to fit (0.1 m of wall kept at each end, A and B's rule)
      // and said, if it keeps at least half its size; otherwise left out and said
      const fit = x.reason === 'too-wide' ? Math.floor((x.runLen - 2 * END_MARGIN) * 100 + 1e-6) / 100
        : x.reason === 'too-tall' ? Math.floor(((x.op.rise === 2 && tall ? tall : H) - (x.op.sill || 0)) * 100 + 1e-6) / 100 : null;
      const was = x.reason === 'too-tall' ? x.op.h : x.op.w;
      if (fit != null && fit >= was / 2 && fit > 0) {
        if (x.reason === 'too-tall') x.op.h = fit; else x.op.w = fit;
        report.changes.push({ what: 'opening-shortened', id: x.op.id, floor: fl.name, room: name, type: x.op.type, dim: x.reason === 'too-tall' ? 'h' : 'w', from: was, to: fit, ...(x.runLen ? { wallLen: r2(x.runLen) } : {}) });
        continue;
      }
      bad.add(x.op.id);
      report.skipped.push({ what: 'opening', floor: fl.name, room: name, type: x.op.type, w: x.op.w, reason: x.reason, ...(x.runLen ? { wallLen: r2(x.runLen) } : {}) });
    }
    fl.openings = fl.openings.filter((o) => !bad.has(o.id));
  }
}

export function newReport(format, det) {
  return { format, markersA: det.markersA, markersB: det.markersB, counts: { floors: 0, rooms: 0, openings: 0 }, skipped: [], changes: [], notes: [] };
}

export function finishCounts(project, report) {
  report.counts.floors = project.floors.length;
  // rooms and outdoor spaces (yards, deck, pool, terraces, light wells) counted apart (follow-up 4)
  const outdoor = (r) => r.type === 'open' || r.type === 'terrace' || r.type === 'shaft';
  report.counts.rooms = project.floors.reduce((s, f) => s + f.rooms.filter((r) => r.partOf == null && !outdoor(r)).length, 0);
  report.counts.outdoor = project.floors.reduce((s, f) => s + f.rooms.filter((r) => r.partOf == null && outdoor(r)).length, 0);
  // the 0.1 m rounding line once, with how many rooms it touched (follow-up 2)
  const snapped = report.changes.filter((c) => c && c.what === 'snapped-0.1');
  if (snapped.length > 1) { const k = report.changes.indexOf(snapped[0]); report.changes = report.changes.filter((c) => !(c && c.what === 'snapped-0.1')); report.changes.splice(k, 0, { what: 'snapped-0.1-n', n: snapped.length }); }
  report.counts.openings = project.floors.reduce((s, f) => s + f.openings.length, 0);
}

// The reading prompt (calculation 0.11.0), read by both importers: the plan's wall thicknesses, so room areas are the
// clear floor between the wall faces (geometry/clear.js); old files and earlier readings have none and keep their
// polygons as room areas.
export function readWalls(d, project, report) {
  if (d.walls && typeof d.walls === 'object') {
    if (okWall(+d.walls.ext) && okWall(+d.walls.int)) project.walls = { ext: r2(+d.walls.ext), int: r2(+d.walls.int) };
    else report.notes.push('wall thicknesses ignored (each must be 0.05–0.6 m)');
  }
}

const posNum = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Which sheets the reading used (plan, elevation, section, roof). Outside windows, sills and heights are read from an
 *  elevation; a reading without one cannot know them, and the cooling depends on that glass: meta.facade 'plan-only'
 *  makes the start screen and the results say so until the owner marks the windows checked. */
export function readSheets(d, project, report) {
  if (!d.sheets && !d.scale && !d.walls) return; // not a reading in the current request's format (B's own files, old readings)
  const S = Array.isArray(d.sheets) ? [...new Set(d.sheets.map((x) => String(x).toLowerCase()).filter((x) => ['plan', 'elevation', 'section', 'roof'].includes(x)))] : [];
  if (S.length) project.meta.sheets = S;
  project.meta.facade = S.includes('elevation') ? 'elevations' : 'plan-only'; report.facade = project.meta.facade;
}

/** floors[i].extras of a reading: slatted screens and outside stairs (only the 3D draws them). */
export function readExtras(X) {
  if (!Array.isArray(X)) return []; const out = []; const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? r2(v) : null);
  for (const x of X) {
    if (!x || typeof x !== 'object') continue;
    if (x.type === 'screen') { const q = { type: 'screen', x1: n(x.x1), y1: n(x.y1), x2: n(x.x2), y2: n(x.y2), h: n(x.h) }; if (Object.values(q).some((v) => v === null) || !(q.h > 0)) continue; if (n(x.sill) > 0) q.sill = n(x.sill); out.push(q); }
    else if (x.type === 'stair') { const up = String(x.up || '').toUpperCase(); const q = { type: 'stair', x: n(x.x), y: n(x.y), w: n(x.w), d: n(x.d), rise: n(x.rise), up }; if ([q.x, q.y, q.w, q.d, q.rise].some((v) => v === null) || !(q.w > 0 && q.d > 0 && q.rise > 0) || !['N', 'E', 'S', 'W'].includes(up)) continue; out.push(q); }
  }
  return out;
}
const okWall = (v) => typeof v === 'number' && v >= 0.05 && v <= 0.6;
/** A room's written clear size [w, h] from the reading, kept for the reading report. */
export function readSize(r, fi, room, sizes) {
  if (room.type === 'open' || room.type === 'terrace' || room.type === 'shaft') return; // no walls to measure inside (follow-up 3)
  if (Array.isArray(r.size) && posNum(+r.size[0]) && posNum(+r.size[1])) sizes.push({ fi, id: room.id, room: room.name, w: +r.size[0], h: +r.size[1] });
}

/** After placing the openings: the scale flag (estimated, the overall size assumed) and written vs clear room sizes. */
export function finishReading(d, project, report, sizes) {
  // the reading's scale: estimated (no written sizes) → every size rests on a guessed scale until one real length is set
  if (d.scale && typeof d.scale === 'object' && d.scale.estimated === true && project.floors.length) {
    const b = floorBox(project.floors[0]); const A = Array.isArray(d.scale.assumed) ? d.scale.assumed.map(Number) : [];
    project.meta.scale = { estimated: true, W: posNum(A[0]) ? r2(A[0]) : r2(b.x1 - b.x0), D: posNum(A[1]) ? r2(A[1]) : r2(b.y1 - b.y0), basis: String(d.scale.basis || '') };
    report.scaleEstimated = true;
  }
  // each written room size against the tool's clear size (to the wall faces when the plan has its walls)
  const T = planWalls(project); const C = new Map();
  report.sizes = sizes.map((s) => {
    const F = project.floors[s.fi]; if (!C.has(s.fi)) C.set(s.fi, T ? clearRooms(F, T) : null); const c = C.get(s.fi);
    const clear = c ? c.group(s.id) : F.rooms.filter((q) => q.id === s.id || q.partOf === s.id).reduce((t, q) => t + area(q.poly), 0);
    return { room: s.room, w: s.w, h: s.h, written: s.w * s.h, clear };
  });
}
