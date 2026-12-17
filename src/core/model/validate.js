// Checks a v4 project against the rules of schema/home-planner-v4.schema.json plus the cross-references a JSON Schema
// cannot express (ids unique, partOf and opening.room point to rooms of the same floor, edge exists on the polygon).
// No dependency: hand-written, kept in step with the schema file by tests/unit/schema.test.js.
import { TYPES, KINDS, ROLES, ROLE_KINDS } from './kinds.js';
import { REGISTRY } from '../assumptions/registry.js';
import { calcErrors } from '../results/settings.js';
import { pvErrors } from '../results/pv.js';
import { ampereErrors } from '../results/ampere.js';
import { CITIES, DESIGN_LIMITS } from '../data/cities.js';

/** A changed list/table value must keep the default's shape: same type, array length, object keys; numbers stay numbers. */
function sameShape(def, v) {
  if (typeof def === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (typeof def === 'string' || typeof def === 'boolean') return typeof v === typeof def;
  if (Array.isArray(def)) return Array.isArray(v) && v.length === def.length && def.every((d, i) => sameShape(d, v[i]));
  if (def && typeof def === 'object') return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(def).length === Object.keys(v).length && Object.keys(def).every((k) => k in v && sameShape(def[k], v[k]));
  return v === def;
}

export const OPENING_TYPES = ['window', 'door', 'opening'];
const num = (v) => typeof v === 'number' && Number.isFinite(v);

/** @returns {string[]} errors (empty = valid). Paths like floors[0].rooms[2].poly. */
export function validateProject(p) {
  const e = []; const err = (path, msg) => e.push(`${path}: ${msg}`);
  if (!p || typeof p !== 'object') return ['project: not an object'];
  if (p.format !== 'home-planner') err('format', 'must be "home-planner"');
  if (p.schemaVersion !== 4) err('schemaVersion', 'must be 4');
  if (!num(p.wallH) || p.wallH < 2 || p.wallH > 8) err('wallH', 'number 2–8 m');
  if (p.orientation && !num(p.orientation.north)) err('orientation.north', 'number (degrees)');
  if (p.street != null && !['N', 'E', 'S', 'W'].includes(p.street)) err('street', 'N, E, S or W');
  if (p.walls != null) for (const k of ['ext', 'int']) if (!num(p.walls[k]) || p.walls[k] < 0.05 || p.walls[k] > 0.6) err('walls.' + k, 'number 0.05–0.6 m');
  if (p.meta && p.meta.scale != null && (typeof p.meta.scale !== 'object' || typeof p.meta.scale.estimated !== 'boolean')) err('meta.scale', 'object with estimated true/false');
  if (p.party != null && (!Array.isArray(p.party) || p.party.some((s) => !['N', 'E', 'S', 'W'].includes(s)))) err('party', 'array of N/E/S/W');
  if (p.assumptions) for (const [k, v] of Object.entries(p.assumptions)) {
    const row = REGISTRY[k]; if (!row) { err(`assumptions.${k}`, 'unknown assumption key'); continue; }
    if (typeof row.value === 'number' && !num(v)) err(`assumptions.${k}`, 'number');
    else if (typeof row.value !== 'number' && !sameShape(row.value, v)) err(`assumptions.${k}`, 'same shape as the default (' + JSON.stringify(row.value).slice(0, 60) + ')');
    else if (num(v) && ((row.min != null && v < row.min) || (row.max != null && v > row.max))) err(`assumptions.${k}`, `allowed ${row.min ?? '−∞'} – ${row.max ?? '∞'}`);
  }
  if (p.climate && p.climate.design != null) { // the user's own design values for this project (any of Tdb, DR, WB)
    const d = p.climate.design;
    if (typeof d !== 'object' || Array.isArray(d)) err('climate.design', 'object {Tdb, DR, WB}');
    else {
      for (const [k, v] of Object.entries(d)) {
        const lim = DESIGN_LIMITS[k]; if (!lim) { err(`climate.design.${k}`, 'unknown (Tdb, DR or WB)'); continue; }
        if (!num(v) || v < lim[0] || v > lim[1]) err(`climate.design.${k}`, `number ${lim[0]}–${lim[1]}`);
      }
      const c = CITIES[p.climate.cityId]; const Tdb = num(d.Tdb) ? d.Tdb : c && c.Tdb, WB = num(d.WB) ? d.WB : c && c.WB;
      if (num(Tdb) && num(WB) && WB >= Tdb) err('climate.design.WB', `below the dry bulb (${Tdb} °C)`);
    }
  }
  for (const m of calcErrors(p.calc)) e.push(m);
  for (const m of pvErrors(p.pv)) e.push(m);
  for (const m of ampereErrors(p.ampere)) e.push(m);
  for (const m of electricalErrors(p.electrical)) e.push(m);
  if (p.prices != null) { // the user's own unit prices (no price is built in): {itemKey: number > 0, currency?: text}
    if (typeof p.prices !== 'object' || Array.isArray(p.prices)) e.push('prices: object');
    else for (const [k, v] of Object.entries(p.prices)) {
      if (k === 'currency') { if (typeof v !== 'string' || v.length > 12) e.push('prices.currency: text of at most 12 characters'); }
      else if (!(typeof v === 'number' && Number.isFinite(v) && v > 0)) e.push(`prices.${k}: a number above 0`);
    }
  }
  if (!Array.isArray(p.floors) || !p.floors.length) { err('floors', 'non-empty array'); return e; }
  p.floors.forEach((F, fi) => {
    const fp = `floors[${fi}]`; if (!Array.isArray(F.rooms)) { err(`${fp}.rooms`, 'array'); return; }
    if (F.h != null && (!num(F.h) || F.h < 2 || F.h > 8)) err(`${fp}.h`, 'number 2–8 m (this floor\'s wall height)');
    for (const m of extrasErrors(F.extras, fp)) e.push(m);
    const ids = new Map();
    F.rooms.forEach((r, ri) => {
      const rp = `${fp}.rooms[${ri}]`;
      if (typeof r.id !== 'string' || !r.id) err(`${rp}.id`, 'non-empty string'); else if (ids.has(r.id)) err(`${rp}.id`, `duplicate "${r.id}"`); else ids.set(r.id, r);
      if (!TYPES.includes(r.type)) err(`${rp}.type`, `one of ${TYPES.join('|')}`);
      if (r.rail != null && (r.rail !== true || r.type !== 'terrace')) err(`${rp}.rail`, 'true, on a terrace or balcony only (its open edges are railings)');
      if (r.cover != null && (r.cover !== true || r.type !== 'terrace')) err(`${rp}.cover`, 'true, on a terrace or balcony only (a framed balcony: a slab over it and side walls)');
      if (r.kind != null && !KINDS.includes(r.kind)) err(`${rp}.kind`, `one of ${KINDS.join('|')}`);
      if (r.role != null) { if (!ROLES.includes(r.role)) err(`${rp}.role`, `one of ${ROLES.join('|')}`); else if (!ROLE_KINDS[r.role].includes(r.kind)) err(`${rp}.role`, `role ${r.role} needs kind ${ROLE_KINDS[r.role].join('|')}`); }
      if (!Array.isArray(r.poly) || r.poly.length < 3 || r.poly.some((q) => !Array.isArray(q) || q.length !== 2 || !num(q[0]) || !num(q[1]))) err(`${rp}.poly`, 'at least 3 [x, y] number pairs');
    });
    F.rooms.forEach((r, ri) => { if (r.partOf != null && (!ids.has(r.partOf) || r.partOf === r.id)) err(`${fp}.rooms[${ri}].partOf`, `no room "${r.partOf}" on this floor`); });
    (F.openings || []).forEach((o, oi) => {
      const op = `${fp}.openings[${oi}]`; const room = ids.get(o.room);
      if (!room) err(`${op}.room`, `no room "${o.room}" on this floor`);
      if (!OPENING_TYPES.includes(o.type)) err(`${op}.type`, `one of ${OPENING_TYPES.join('|')}`);
      if (!Number.isInteger(o.edge) || o.edge < 0 || (room && Array.isArray(room.poly) && o.edge >= room.poly.length)) err(`${op}.edge`, 'index of a polygon edge of its room');
      for (const k of ['at', 'w', 'h', 'sill']) if (!num(o[k]) || o[k] < 0) err(`${op}.${k}`, 'number ≥ 0');
      if (o.rise != null && (o.rise !== 2 || o.type !== 'window')) err(`${op}.rise`, '2, on a window only (glass through two storeys)');
      if (num(o.w) && o.w <= 0) err(`${op}.w`, '> 0'); if (num(o.h) && o.h <= 0) err(`${op}.h`, '> 0');
    });
  });
  return e;
}

/** floors[i].extras (Model and drawings): things outside the rooms that only the 3D draws: a slatted screen (a line
 *  x1,y1 → x2,y2, height h, from sill) and an outside stair (a rectangle x,y,w,d climbing toward `up` by `rise`). */
function extrasErrors(X, fp) {
  const out = []; if (X == null) return out; if (!Array.isArray(X)) return [`${fp}.extras: array`];
  X.forEach((x, i) => {
    const p = `${fp}.extras[${i}]`; if (!x || typeof x !== 'object') { out.push(`${p}: object`); return; }
    const need = x.type === 'screen' ? ['x1', 'y1', 'x2', 'y2', 'h'] : x.type === 'stair' ? ['x', 'y', 'w', 'd', 'rise'] : null;
    if (!need) { out.push(`${p}.type: screen or stair`); return; }
    for (const k of need) if (!num(x[k])) out.push(`${p}.${k}: number`);
    for (const k of ['h', 'w', 'd', 'rise']) if (num(x[k]) && x[k] <= 0) out.push(`${p}.${k}: > 0`);
    if (x.sill != null && (!num(x.sill) || x.sill < 0)) out.push(`${p}.sill: number ≥ 0`);
    if (x.type === 'stair' && !['N', 'E', 'S', 'W'].includes(x.up)) out.push(`${p}.up: N, E, S or W (the side it climbs toward)`);
  });
  return out;
}

/** project.electrical (Phase 7): only the user's moved points {id: {face, offset, z?}}, furniture {key: {face, offset}} and
 *  (Phase 4) the switch that works a light {lightId: switchId};
 *  electrical values themselves are changed in "values used" (project.assumptions). */
function electricalErrors(E) {
  const out = []; if (E == null) return out;
  if (typeof E !== 'object' || Array.isArray(E)) return ['electrical: object'];
  for (const k of Object.keys(E)) if (k !== 'points' && k !== 'furniture' && k !== 'lightSwitch') out.push(`electrical.${k}: not read (electrical values are changed in "values used", project.assumptions)`);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const LS = E.lightSwitch;
  if (LS != null) {
    if (typeof LS !== 'object' || Array.isArray(LS)) out.push('electrical.lightSwitch: object');
    else for (const [id, s] of Object.entries(LS)) if (typeof s !== 'string' || !s) out.push(`electrical.lightSwitch.${id}: the id of a switch (text)`);
  }
  for (const part of ['points', 'furniture']) {
    const M = E[part]; if (M == null) continue;
    if (typeof M !== 'object' || Array.isArray(M)) { out.push(`electrical.${part}: object`); continue; }
    for (const [id, x] of Object.entries(M)) {
      if (!x || typeof x !== 'object') { out.push(`electrical.${part}.${id}: object`); continue; }
      if (typeof x.face !== 'string' || !x.face) out.push(`electrical.${part}.${id}.face: text`);
      if (!fin(x.offset) || x.offset < 0) out.push(`electrical.${part}.${id}.offset: a number ≥ 0 (m)`);
      if (part === 'points' && x.z != null && !(fin(x.z) && x.z >= 0 && x.z <= 10)) out.push(`electrical.points.${id}.z: a number from 0 to 10 (m)`);
    }
  }
  return out;
}
