// Room cooling load, door closed. "Simplified hourly method using the ASHRAE daily-range profile and sol-air
// temperature" (A's method), with two v3 changes selectable by mode:
//   mode 'A'  : walls/roof by A's single lag + decrement shift; light wells by A's profile test (to prove the port).
//   mode 'v3' : walls/roof by EN ISO 13786 harmonics on the sol-air profile; light wells by exact ray cast + 3-D sky factor.
// Output per unit (a room with its parts): hourly load per component per month (data for later tools), peak, AC.
import { buildWalls, groupId, azimuthOf, markParty } from '../geometry/walls.js';
import { placeOpenings, riseParts, risesAbove } from '../geometry/openings.js';
import { floorH, floorBase, houseTop, tallLimit } from '../geometry/heights.js';
import { overhangOver } from '../geometry/overhang.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { convexPieces, area, bbox, clipHalf, signedArea } from '../geometry/polygon.js';
import { skyDay, windowDay } from './windowGain.js';
import { Yfactor } from './irradiance.js';
import { profileBlocker, profileSkyFactor, rayBlocker, raySkyFactor, exitDistance, planDir } from './well.js';
import { harmonicFlux } from './iso13786.js';
import { val } from '../assumptions/registry.js';
const D2R = Math.PI / 180;
export const COMP = ['roof', 'walls', 'sun', 'glass', 'neigh', 'air', 'people', 'inner', 'lat'];
const OPEN_SKY = new Set(['shaft', 'open', 'terrace']);

// ---------- psychrometrics (A) ----------
export const pws = (T) => 0.61094 * Math.exp(17.625 * T / (T + 243.04));
export function humRatio(db, wb, p = 101.325) { const ps = pws(wb), ws = 0.622 * ps / (p - ps); return Math.max(0, ((2501 - 2.326 * wb) * ws - 1.006 * (db - wb)) / (2501 + 1.86 * db - 4.186 * wb)); }
export function humRatioRH(T, rh, p = 101.325) { const pv = rh * pws(T); return 0.622 * pv / (p - pv); }

/** Hourly outdoor dry bulb per month: Tdb + offset(m) − DR·X(h). */
export function outdoorProfile(Tdb, DR, ov = {}) {
  const X = val('cooling.dailyRange.profile', ov), off = val('cooling.monthOffset', ov); const TO = {};
  for (const m of val('cooling.months', ov)) TO[m] = X.map((x) => Tdb + off[m] - DR * x);
  return TO;
}

/** A's lag/decrement shift of a 24-h profile (mode 'A' only). */
export function lagged(arr, lag, df) {
  const mean = arr.reduce((a, b) => a + b, 0) / 24;
  return arr.map((_, h) => { const t = h - lag, i0 = Math.floor(t), fr = t - i0; const a = arr[((i0 % 24) + 24) % 24], b = arr[(((i0 + 1) % 24) + 24) % 24]; return mean + df * ((a + (b - a) * fr) - mean); });
}
/** Solar radiant time series applied to an hourly solar gain. */
export function rts(q, R) { const out = new Array(24).fill(0); for (let h = 0; h < 24; h++) { let s = 0; for (let k = 0; k < 14; k++) s += R[k] * q[(h - k + 24) % 24]; out[h] = s; } return out; }

// ---------- geometry helpers ----------
function intersectConvex(P, C) {
  const sg = Math.sign(signedArea(C)) || 1; let R = P;
  for (let i = 0; i < C.length && R.length; i++) R = clipHalf(R, C[i], C[(i + 1) % C.length], sg);
  return R.length ? area(R) : 0;
}
function overlapArea(P, Q) { let s = 0; for (const a of convexPieces(P)) for (const b of convexPieces(Q)) s += intersectConvex(a, b); return s; }

/** Room-use defaults for a v3 kind (A's USE_DEF keys). */
export function useOf(room, ov = {}) {
  const D = val('use.defaults', ov);
  const k = { bed: 'bed', living: 'living', dining: 'living', majlis: 'majlis', kitchen: 'kitchen', office: 'office', bath: 'bath', corridor: 'corridor', lobby: 'corridor', service: 'storage', garage: 'storage' }[room.kind] || 'living';
  return { key: k, ...D[k] };
}

/**
 * Geometry → thermal units for every floor. Done once per plan; evaluation (`evalUnit`) is then fast.
 * ctx = {site:{lat,lon,tz}, cn, albedo, glassFrac, slab, reveal, mode, ov}
 */
export function prepareHouse(project, ctx) {
  const ov = ctx.ov || {}; const months = val('cooling.months', ov); const st = ctx.slab;
  const top = houseTop(project, st), north = project.orientation.north; let prevPlaced = [];
  const skies = {}, HI = {}, rows6 = {};
  for (const m of months) {
    skies[m] = skyDay(ctx.site, m, { cn: ctx.cn, sampling: 'centre', ov });
    rows6[m] = Array.from({ length: 24 }, (_, h) => skies[m].steps[h * 12 + 6]); // A samples each hour at sub-step 6
    HI[m] = rows6[m].map((s) => (s.alt > 0 ? s.dni * Math.sin(s.alt * D2R) + s.dhi : 0));
  }
  const env = { glassFrac: ctx.glassFrac, albedo: ctx.albedo, shgc: 1, diffuseFactor: val('glass.diffuseFactor', ov) };
  const wallIrr = (az, obs) => { const I = {}; for (const m of months) I[m] = rows6[m].map((s) => {
    if (s.alt <= 0) return 0; const alt = s.alt * D2R, g = (s.az - az) * D2R, cosI = Math.cos(alt) * Math.cos(g);
    let beam = s.dni * Math.max(0, cosI); if (obs && cosI > 0 && obs.blocked(s.az, s.alt)) beam = 0;
    const ghi = s.dni * Math.sin(alt) + s.dhi; return beam + s.dhi * Yfactor(cosI) * (obs ? obs.skyF : 1) + (obs ? 0 : ghi * ctx.albedo * 0.5); }); return I; };

  const floors = project.floors.map((fl, fi) => {
    // each floor its own wall height (geometry/heights.js); a window rising through the floor above (rise 2) is
    // counted once, here, and its upper part only takes its area out of the wall above (riseParts)
    const H = floorH(project, fi); const runs = markParty(buildWalls(fl), fl, project.party); const { placed } = placeOpenings(fl, H, runs, tallLimit(project, fi, st));
    const parts = fi > 0 ? riseParts(prevPlaced, floorH(project, fi - 1), st, runs).parts : []; prevPlaced = placed;
    const base = floorBase(project, fi, st) + st; const units = [], byG = new Map();
    // v3: a room's floor area (lights, equipment, air volume) is its clear area between the wall faces; A: the polygon
    const T = ctx.mode === 'A' ? null : planWalls(project); const C = T ? clearRooms(fl, T, runs) : null;
    for (const r of fl.rooms) {
      if (OPEN_SKY.has(r.type) || r.type === 'void') continue; const g = groupId(fl, r); let u = byG.get(g);
      if (!u) { const lead = fl.rooms.find((q) => q.id === g); const d = useOf(lead, ov); const stairs = lead.type === 'stairs'; const th = lead.thermal || {};
        u = { id: g, name: lead.name, kind: kindOf(lead), d, stairs, H, cond: stairs ? false : (th.cooled ?? d.cond), occ: stairs ? 0 : (th.occupants ?? d.occ), eq: stairs ? 0 : (th.equipmentW ?? d.eq),
          rooms: [], A: 0, walls: [], wins: [], doors: [], neigh: [], slabs: [], openings: [], roofA: 0, floorExt: 0, floorUnc: 0, ceilUnc: 0, winA: 0, hasExt: false, west: false, partyA: 0 };
        byG.set(g, u); units.push(u); }
      u.rooms.push(r); u.A += C ? C.rooms.get(r.id).area : area(r.poly);
    }
    const roomOf = (id) => fl.rooms.find((q) => q.id === id);
    for (const run of runs) {
      const ops = placed.filter((p) => p.run.key === run.key);
      const opA = ops.reduce((s, p) => s + p.op.w * Math.max(0, Math.min(p.op.h, H - (p.op.sill || 0))), 0) + parts.filter((p) => p.run.key === run.key).reduce((s, p) => s + p.op.w * Math.min(p.op.h, H), 0);
      const net = Math.max(0, run.len * H - opA);
      if (run.ext) {
        const u = byG.get(run.rooms[0]); if (!u) continue; // fences, parapets, outer well walls: no room behind them
        if (run.party && !ops.length) { u.neigh.push({ A: net, kind: 'ext', k: val('cooling.partyFactor', ov), factor: 'cooling.partyFactor', to: null }); u.partyA += net; continue; }
        const az = azimuthOf(run.nrm[0], run.nrm[1], north); const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len;
        const well = run.shaft ? roomOf(run.rooms[1]) : null;
        const obsAt = (s, zc) => {
          if (!well) return null; const hAbove = Math.max(0.1, top - zc);
          if (ctx.mode === 'A') { const b = bbox(well.poly); const D = run.nrm[0] !== 0 ? b.x1 - b.x0 : b.y1 - b.y0; return { blocked: profileBlocker(D, hAbove, az), skyF: profileSkyFactor(D, hAbove), D, hAbove }; }
          const w = { poly: well.poly, px: run.x1 + ux * s, py: run.y1 + uy * s, hAbove, north }; return { blocked: rayBlocker(w), skyF: raySkyFactor(w, az), hAbove };
        };
        const I = wallIrr(az, obsAt(run.len / 2, base + H / 2));
        u.walls.push({ A: net, az, I, shaft: !!well, key: run.key });
        for (const p of ops) {
          if (p.op.type === 'window') {
            const obs = obsAt(p.pos, base + p.op.sill + p.op.h / 2);
            const oh = ctx.mode === 'A' ? null : overhangAbove(project, fi, run, p, H, st, ctx.reveal);
            const win = { w: p.op.w, h: p.op.h, faceAz: az, reveal: ctx.reveal, inWell: !!obs, ...(obs ? { blocker: obs.blocked, skyF: obs.skyF } : {}), ...(oh ? { oh } : {}) };
            const sol = {}; for (const m of months) sol[m] = windowDay(win, env, skies[m]).hourly;
            u.wins.push({ A: p.op.w * p.op.h, az, sol, shaft: !!obs, id: p.op.id, ...(oh ? { oh: oh.depth } : {}), ...(p.op.rise === 2 ? { rise: 2 } : {}) }); u.winA += p.op.w * p.op.h; u.hasExt = true; if (az >= 225 && az < 315 && !obs) u.west = true;
          } else { u.doors.push({ A: p.op.w * p.op.h, I, id: p.op.id }); u.hasExt = true; }
        }
      } else if (!run.rail) {
        const ua = byG.get(run.rooms[0]), ub = byG.get(run.rooms[1]);
        // each side counts the wall only when the OTHER side is not cooled: a wall between two cooled rooms is never
        // counted, a wall between a cooled and an uncooled room is counted once (by the cooled room's unit)
        for (const [u, o2, oid] of [[ua, ub, run.rooms[1]], [ub, ua, run.rooms[0]]]) {
          if (!u || (o2 && o2.cond)) continue; const factor = o2 && o2.stairs ? 'cooling.stairsFactor' : 'cooling.unconditionedFactor'; const k = val(factor, ov);
          const q = o2 ? null : roomOf(oid); const to = o2 ? { id: o2.id, name: o2.name, kind: o2.kind } : q ? { id: q.id, name: q.name, kind: kindOf(q) } : null;
          u.neigh.push({ A: net, kind: 'int', k, factor, to });
          for (const p of ops) { if (p.op.type === 'opening' && o2) u.openings.push({ k, unit: o2 }); else u.neigh.push({ A: p.op.w * p.op.h, kind: 'door', k, factor, to }); }
        }
      }
    }
    // roof, ceiling and floor exposure by exact polygon overlap with the floors above and below
    const above = project.floors[fi + 1], below = fi > 0 ? project.floors[fi - 1] : null;
    const cls = (F, r) => { if (OPEN_SKY.has(r.type)) return 'sky'; if (r.type === 'void') return 'void'; const L = roomOf2(F, r); const d = useOf(L, ov); const stairs = L.type === 'stairs'; const c = stairs ? false : ((L.thermal || {}).cooled ?? d.cond); return c ? 'cond' : (stairs ? 'stairs' : 'unc'); };
    // A ground-floor slab (on soil) is not counted: only slabs over an outside space, or under/over an uncooled room.
    // u.slabs keeps each piece (raw area, k and the row k comes from) for the trace; the sums are what evalUnit uses.
    const slabTo = (F, q, c) => { const L = roomOf2(F, q); const factor = c === 'stairs' ? 'cooling.stairsFactor' : 'cooling.unconditionedFactor'; return { factor, k: val(factor, ov), to: { id: L.id, name: L.name, kind: kindOf(L), floor: F.name } }; };
    for (const u of units) for (const r of u.rooms) {
      const Ar = area(r.poly);
      if (!above) u.roofA += Ar; else { let cov = 0; for (const q of above.rooms) { const o = overlapArea(r.poly, q.poly); if (o <= 1e-9) continue; const c = cls(above, q); if (c === 'sky') continue; cov += o; if (c === 'unc' || c === 'stairs') { const s = slabTo(above, q, c); u.ceilUnc += o * s.k; u.slabs.push({ where: 'ceiling', A: o, ...s }); } } u.roofA += Math.max(0, Ar - cov); }
      if (below) { let cov = 0; for (const q of below.rooms) { const o = overlapArea(r.poly, q.poly); if (o <= 1e-9) continue; const c = cls(below, q); if (c === 'sky') continue; cov += o; if (c === 'unc' || c === 'stairs') { const s = slabTo(below, q, c); u.floorUnc += o * s.k; u.slabs.push({ where: 'floor', A: o, ...s }); } } const ex = Math.max(0, Ar - cov); u.floorExt += ex; if (ex > 1e-9) u.slabs.push({ where: 'outdoor', A: ex, k: 1, factor: null, to: null }); }
    }
    return { name: fl.name, units };
  });
  return { HI, floors, months };
}
const roomOf2 = (F, r) => (r.partOf != null ? F.rooms.find((q) => q.id === r.partOf) || r : r);

/** The slab that stands out over a window: the floor above its top (two floors up for a rise-2 window). */
export function overhangAbove(project, fi, run, p, H, st, reveal) {
  const rise = risesAbove(p, H); const fa = fi + (rise ? 2 : 1); const topZ = (p.op.sill || 0) + p.op.h;
  const ceil = rise ? H + st + floorH(project, fi + 1) : H;
  if (run.shaft) return null; // a light-well window: the well rule (calc/well.js) shades it
  return overhangOver(project.floors[fa], fa, project.floors[fi], run, p.pos, p.op.w, reveal, ceil - topZ);
}
/** Kind word of a room for the trace: its kind for a room ('corridor', 'bath', …), else its type ('stairs', 'void'). */
const kindOf = (r) => (!r.type || r.type === 'room' ? r.kind || 'other' : r.type);

/**
 * Hourly load of one unit for every month.
 * S = {Tin, TO:{m:[24]}, Wo, Wi, ach, wAlpha, rAlpha, Uwall, Uint, Uroof, Ug, shgcEff, wallH, mode,
 *      A mode: wLag, wDf, rLag, rDf;  v3 mode: wallLayers, roofLayers, wallRs, roofRs}
 */
export function evalUnit(u, S, G, extra = null, ov = {}, cache) {
  const z = () => new Array(24).fill(0); const res = { months: {}, peak: null }; const d = u.d;
  const ho = val('cooling.ho', ov), lw = val('cooling.roofLongwave', ov), R = val('cooling.rts.solar', ov);
  const Q = (u.hasExt ? S.ach : val('cooling.achInner', ov)) * u.A * (u.H ?? S.wallH) / 3600, dW = Math.max(0, S.Wo - S.Wi);
  const rhoCp = val('cooling.air.rhoCp', ov), hfg = val('cooling.air.hfg', ov), slabU = val('cooling.slabU', ov);
  const doorU = val('cooling.doorU', ov), doorA = val('cooling.doorAlpha', ov), idoorU = val('cooling.interiorDoorU', ov);
  for (const m of G.months) {
    const To = S.TO[m]; const c = {}; for (const k of COMP) c[k] = z();
    for (const w of u.walls) {
      const sa = To.map((t, h) => t + S.wAlpha * w.I[m][h] / ho);
      if (S.mode === 'A') { const te = lagged(sa, S.wLag, S.wDf); for (let h = 0; h < 24; h++) c.walls[h] += S.Uwall * w.A * (te[h] - S.Tin); }
      else { const q = harmonicFlux(S.wallLayers, S.wallRs, sa, S.Tin, cache); for (let h = 0; h < 24; h++) c.walls[h] += w.A * q[h]; }
    }
    for (const dr of u.doors) for (let h = 0; h < 24; h++) c.walls[h] += doorU * dr.A * (To[h] + doorA * dr.I[m][h] / ho - S.Tin);
    if (u.roofA > 0) {
      const sa = To.map((t, h) => t + S.rAlpha * G.HI[m][h] / ho - lw);
      if (S.mode === 'A') { const te = lagged(sa, S.rLag, S.rDf); for (let h = 0; h < 24; h++) c.roof[h] += S.Uroof * u.roofA * (te[h] - S.Tin); }
      else { const q = harmonicFlux(S.roofLayers, S.roofRs, sa, S.Tin, cache); for (let h = 0; h < 24; h++) c.roof[h] += u.roofA * q[h]; }
    }
    for (const w of u.wins) { const cl = rts(w.sol[m], R); for (let h = 0; h < 24; h++) { c.sun[h] += cl[h] * S.shgcEff; c.glass[h] += S.Ug * w.A * (To[h] - S.Tin); } }
    for (const n of u.neigh) { const U = n.kind === 'ext' ? S.Uwall : n.kind === 'int' ? S.Uint : idoorU; for (let h = 0; h < 24; h++) c.neigh[h] += U * n.A * n.k * (To[h] - S.Tin); }
    if (extra) for (let h = 0; h < 24; h++) c.neigh[h] += extra[m][h];
    const slab = slabU * (u.floorExt + u.floorUnc + u.ceilUnc);
    for (let h = 0; h < 24; h++) { c.neigh[h] += slab * (To[h] - S.Tin); c.air[h] = rhoCp * Q * (To[h] - S.Tin); c.people[h] = u.occ * d.ps; c.inner[h] = d.lw * u.A + u.eq; c.lat[h] = Q * 1.2 * hfg * dW + u.occ * d.pl + d.eqL; }
    const tot = z(), sen = z(); for (let h = 0; h < 24; h++) for (const k of COMP) { tot[h] += c[k][h]; if (k !== 'lat') sen[h] += c[k][h]; }
    res.months[m] = { total: tot, sensible: sen, comp: c };
    for (let h = 0; h < 24; h++) if (!res.peak || tot[h] > res.peak.T) { const comp = {}; for (const k of COMP) comp[k] = c[k][h]; res.peak = { m, h, T: tot[h], S: sen[h], L: tot[h] - sen[h], comp, To: To[h] }; }
  }
  return res;
}

/** All units of the house; doorless openings couple a room to its open neighbour (A OPEN_SHARE), one pass as in A. */
export function evalHouse(G, S, ov = {}, cache = new Map()) {
  const share = val('cooling.openShare', ov);
  return G.floors.map((F) => {
    const rows = F.units.map((u) => evalUnit(u, S, G, null, ov, cache));
    F.units.forEach((u, j) => {
      if (!u.openings.length) return; const extra = {};
      for (const m of G.months) { extra[m] = new Array(24).fill(0); for (const o of u.openings) { const k = F.units.indexOf(o.unit); if (k < 0) continue; const t = rows[k].months[m].total; for (let h = 0; h < 24; h++) extra[m][h] += share * Math.max(0, t[h]); } }
      rows[j] = evalUnit(u, S, G, extra, ov, cache);
    });
    return { name: F.name, units: F.units.map((u, j) => ({ unit: u, ...rows[j] })) };
  });
}

/**
 * v3 settings: every U from the sourced construction layers (ISO 6946 surface resistances), outdoor profile from the
 * design conditions, humidity from the wet bulb. design = {Tdb, DR, WB}; choice = {wall, roof, interior, glassU, shgc,
 * iac, extF, unit, eer, volt}. Constructions come from src/core/data/materials.js.
 */
export function v3Settings(design, choice, C, ov = {}) {
  const U = (con, rs) => 1 / (rs.Rse + rs.Rsi + con.layers.reduce((s, L) => s + L.d / L.lambda, 0));
  const wall = C.CONSTRUCTIONS[choice.wall], roof = C.CONSTRUCTIONS[choice.roof];
  const inner = { Rse: C.SURFACE.wall.Rsi, Rsi: C.SURFACE.wall.Rsi }; // both faces inside: 0.13 + 0.13 (A used 0.26 too)
  const intCon = C.CONSTRUCTIONS[choice.interior];
  return {
    mode: 'v3', Tdb: design.Tdb, DR: design.DR, WB: design.WB, Tin: val('cooling.Tin', ov), TO: outdoorProfile(design.Tdb, design.DR, ov),
    Wo: humRatio(design.Tdb, Math.min(design.WB, design.Tdb)), Wi: humRatioRH(val('cooling.Tin', ov), val('cooling.indoorRH', ov)),
    ach: val('cooling.ach', ov), wAlpha: val('cooling.wallAlpha', ov), rAlpha: val('cooling.roofAlpha', ov),
    Uwall: U(wall, C.SURFACE.wall), Uroof: U(roof, C.SURFACE.roofSummer), Uint: U(intCon, inner), Ug: choice.glassU,
    shgcEff: choice.shgc * (choice.iac ?? 1) * (choice.extF ?? 1), unit: choice.unit || 'std', eer: choice.eer ?? val('ac.eer', ov), volt: choice.volt ?? val('supply.voltage', ov),
    wallLayers: wall.layers, wallRs: C.SURFACE.wall, roofLayers: roof.layers, roofRs: C.SURFACE.roofSummer,
  };
}
