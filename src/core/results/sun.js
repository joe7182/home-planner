// Sun results (Phase 3a): for every window on an outside wall, the sun on its glass on 21 June and 21 December (daily
// energy, sun hours with first/last time, peak), over the cooling season and the year; for every room the sums, the
// largest hourly gain, the gain per m² of floor and the glass ratio. The window model is calc/windowGain.js (unchanged):
// windowDay for the 21st of each month ('start' sampling, as A's and B's sun tables), and the year/season sums are
// windowYear's own rule (21st × days in the month). Window geometry (facing, reveal, light-well ray cast and sky
// factor) is found exactly as calc/cooling.js prepareHouse finds it for the cooling load (checked in the tests).
import { buildWalls, azimuthOf, markParty, groupId } from '../geometry/walls.js';
import { placeOpenings } from '../geometry/openings.js';
import { floorH, floorBase, houseTop, tallLimit } from '../geometry/heights.js';
import { overhangAbove } from '../calc/cooling.js';
import { clearRooms, planWalls } from '../geometry/clear.js';
import { area } from '../geometry/polygon.js';
import { rayBlocker, raySkyFactor } from '../calc/well.js';
import { skyDay, windowDay } from '../calc/windowGain.js';
import { DAYS } from '../calc/sunpos.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input } from '../assumptions/trace.js';
import { shgcTrace } from './cooling.js';

const OPEN_SKY = new Set(['shaft', 'open', 'terrace']);
const SUN_KEYS = ['sun.position.method', 'sun.ashrae.ABC', 'sun.clearness', 'sun.albedo', 'sun.Y.vertical', 'sun.groundViewVertical', 'sun.step.min', 'sun.designDay'];
const GLASS_KEYS = ['glass.angular', 'glass.diffuseFactor', 'glass.frameFraction', 'glass.revealDepth'];
const WELL_KEYS = ['well.wallsToRoof', 'well.groundReflection'];
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Compass point (8) of an azimuth in degrees. */
export const compass = (az) => DIRS[Math.round((((az % 360) + 360) % 360) / 45) % 8];
const r3 = (x) => Math.round(x * 1000) / 1000;

/**
 * Every window on an outside wall with the geometry the window model needs (same rules as prepareHouse, mode v3).
 * @returns [{fi, floor, unitId, unitName, id, w, h, sill, az, inWell, win}]
 */
export function findWindows(project, s) {
  const st = s.slabT, top = houseTop(project, st), north = project.orientation.north;
  const reveal = s.q.tExt / 2; const out = []; const units = [];
  project.floors.forEach((fl, fi) => {
    const H = floorH(project, fi); const runs = markParty(buildWalls(fl), fl, project.party); const { placed } = placeOpenings(fl, H, runs, tallLimit(project, fi, st));
    const base = floorBase(project, fi, st) + st; const byG = new Map(); const T = planWalls(project); const C = T ? clearRooms(fl, T, runs) : null;
    for (const r of fl.rooms) {
      if (OPEN_SKY.has(r.type) || r.type === 'void') continue; const g = groupId(fl, r); let u = byG.get(g);
      if (!u) { const lead = fl.rooms.find((q) => q.id === g); u = { fi, floor: fl.name, id: g, name: lead.name, stairs: lead.type === 'stairs', A: 0 }; byG.set(g, u); units.push(u); }
      u.A += C ? C.rooms.get(r.id).area : area(r.poly);
    }
    const roomOf = (id) => fl.rooms.find((q) => q.id === id);
    for (const run of runs) {
      if (!run.ext) continue; const u = byG.get(run.rooms[0]); if (!u) continue;
      const ops = placed.filter((p) => p.run.key === run.key); if (run.party && !ops.length) continue;
      const az = azimuthOf(run.nrm[0], run.nrm[1], north); const ux = (run.x2 - run.x1) / run.len, uy = (run.y2 - run.y1) / run.len;
      const well = run.shaft ? roomOf(run.rooms[1]) : null;
      for (const p of ops) {
        if (p.op.type !== 'window') continue;
        const oh = overhangAbove(project, fi, run, p, H, st, reveal);
        let win = { w: p.op.w, h: p.op.h, faceAz: az, reveal, inWell: false, ...(oh ? { oh } : {}) };
        if (well) {
          const hAbove = Math.max(0.1, top - (base + p.op.sill + p.op.h / 2));
          const wg = { poly: well.poly, px: run.x1 + ux * p.pos, py: run.y1 + uy * p.pos, hAbove, north };
          win = { ...win, inWell: true, blocker: rayBlocker(wg), skyF: raySkyFactor(wg, az), hAbove, well: well.name };
        }
        out.push({ fi, floor: fl.name, unitId: u.id, unitName: u.name, id: p.op.id, w: p.op.w, h: p.op.h, sill: p.op.sill, az, inWell: !!well, win, ...(oh ? { overhang: oh.depth } : {}), ...(p.op.rise === 2 ? { rise: 2 } : {}) });
      }
    }
  });
  return { windows: out, units };
}

/** Sun results of a project. @param s resolveSettings(project) @param R getResults(project) (optional: links to cooling) */
export function sunResults(project, s, ov = {}, R) {
  const site = { lat: s.city.lat, lon: s.city.lon, tz: s.city.tz }; const cn = val('sun.clearness', ov);
  const shg = R && R.cooling ? (() => { try { return R.cooling().setup.shgc; } catch { return null; } })() : null;
  const shgT = shg || shgcTrace(s, ov).trace;
  const env = { glassFrac: val('glass.frameFraction', ov), albedo: val('sun.albedo', ov), shgc: shgT.value, diffuseFactor: val('glass.diffuseFactor', ov) };
  const skies = Array.from({ length: 12 }, (_, k) => skyDay(site, k + 1, { cn, sampling: 'start', ov }));
  const season = val('cooling.months', ov);
  const A = (keys) => keys.map((k) => use(k, ov));
  const { windows, units } = findWindows(project, s); const traces = [];
  let cool = []; try { cool = R && R.cooling ? R.cooling().units : []; } catch { cool = []; }

  for (const W of windows) {
    const days = skies.map((sky) => windowDay(W.win, env, sky));
    const year = days.reduce((a, d, k) => a + d.wh * DAYS[k] / 1000, 0);
    const seas = season.reduce((a, m) => a + days[m - 1].wh * DAYS[m - 1] / 1000, 0);
    const asm = [...A(SUN_KEYS), ...A(GLASS_KEYS), ...(W.inWell ? A(WELL_KEYS) : [])];
    const common = { windowWidthM: input(W.w, 'm', 'your plan'), windowHeightM: input(W.h, 'm', 'your plan'), glassAreaM2: r3(W.w * W.h * env.glassFrac), faceAzimuthDeg: Math.round(W.az * 10) / 10,
      revealM: W.win.reveal, lightWell: W.inWell, skyFactor: W.inWell ? r3(W.win.skyF) : 1, shgcEffective: shgT };
    const opt = { assumptions: asm };
    const d6 = days[5], d12 = days[11];
    W.days = days;
    W.t = {
      dayJun: tr(d6.wh / 1000, 'kWh', 'sun.window.day', { ...common, month: 6, dayOfMonth: 21, beamKWh: d6.beamWh / 1000 }, opt),
      dayDec: tr(d12.wh / 1000, 'kWh', 'sun.window.day', { ...common, month: 12, dayOfMonth: 21, beamKWh: d12.beamWh / 1000 }, opt),
      peakJun: tr(d6.peak, 'W', 'sun.window.peak', { ...common, month: 6, dayOfMonth: 21 }, opt),
      hoursJun: tr(d6.hours, 'h', 'sun.window.hours', { ...common, month: 6, dayOfMonth: 21, firstH: d6.first, lastH: d6.last }, opt),
      hoursDec: tr(d12.hours, 'h', 'sun.window.hours', { ...common, month: 12, dayOfMonth: 21, firstH: d12.first, lastH: d12.last }, opt),
      year: tr(year, 'kWh', 'sun.window.year', { ...common, dailyKWhByMonth: days.map((d) => r3(d.wh / 1000)), daysInMonth: DAYS }, opt),
      season: tr(seas, 'kWh', 'sun.window.season', { ...common, seasonMonths: season, dailyKWhByMonth: season.map((m) => r3(days[m - 1].wh / 1000)) }, opt),
    };
    W.first = { jun: d6.first, dec: d12.first }; W.last = { jun: d6.last, dec: d12.last }; W.compass = compass(W.az);
    traces.push(...Object.values(W.t));
  }

  const rooms = units.filter((u) => !u.stairs).map((u) => {
    const ws = windows.filter((w) => w.fi === u.fi && w.unitId === u.id);
    const key = (w) => `${w.w}×${w.h} m · ${Math.round(w.az)}° · #${w.id}`;
    const sum = (f) => ws.reduce((a, w) => a + w.t[f].value, 0);
    const nest = (f) => (ws.length ? Object.fromEntries(ws.map((w) => [key(w), w.t[f]])) : { windows: 0 });
    const winA = ws.reduce((a, w) => a + w.w * w.h, 0);
    const hourly = Array.from({ length: 24 }, (_, h) => ws.reduce((a, w) => a + w.days[5].hourly[h], 0));
    const pkH = hourly.reduce((b, v, h) => (v > hourly[b] ? h : b), 0);
    const dayJun = tr(sum('dayJun'), 'kWh', 'sun.room.day', { ...nest('dayJun'), month: 6 });
    const t = {
      dayJun, dayDec: tr(sum('dayDec'), 'kWh', 'sun.room.day', { ...nest('dayDec'), month: 12 }),
      year: tr(sum('year'), 'kWh', 'sun.room.year', nest('year')), season: tr(sum('season'), 'kWh', 'sun.room.season', nest('season')),
      peakHour: tr(hourly[pkH], 'W', 'sun.room.peakHour', { ...nest('dayJun'), peakHourOfDay: pkH, month: 6 }),
      perFloor: tr(dayJun.value / u.A, 'kWh/m²', 'sun.room.perFloor', { roomDayKWh: dayJun, floorAreaM2: input(Math.round(u.A * 100) / 100, 'm²', 'your plan') }, { assumptions: A(['sun.roomGain.mid', 'sun.roomGain.high']) }),
      glassRatio: tr(winA / u.A * 100, '%', 'sun.room.glassRatio', { windowAreaM2: input(Math.round(winA * 100) / 100, 'm²', 'your plan'), floorAreaM2: input(Math.round(u.A * 100) / 100, 'm²', 'your plan') }),
    };
    const pf = t.perFloor.value; const level = pf > val('sun.roomGain.high', ov) ? 'high' : pf > val('sun.roomGain.mid', ov) ? 'mid' : 'low';
    const c = cool.find((x) => x.fi === u.fi && x.id === u.id);
    traces.push(...Object.values(t)); if (c) traces.push(c.parts.sun);
    return { fi: u.fi, floor: u.floor, id: u.id, name: u.name, areaM2: u.A, windows: ws.length, glassM2: winA, level, t, coolSun: c ? c.parts.sun : null, peakHour: pkH };
  });
  const floors = project.floors.map((fl, fi) => ({ name: fl.name, windows: windows.filter((w) => w.fi === fi), rooms: rooms.filter((r) => r.fi === fi) }));
  return { site, env, shgc: shgT, floors, windows, rooms, traces, warnings: s.warnings };
}
