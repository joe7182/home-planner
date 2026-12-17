// Solar heat through one window (A's model with B's light-well ray cast).
// Per 5-minute step: q = Aglass·SHGC·[ DNI·cosθ·sunlit·f(θ) + fd·( DHI·Y·skyF + GHI·ρ·0.5 ) ]
import { solarPos, DAYS } from './sunpos.js';
import { clearSky, Yfactor } from './irradiance.js';
import { angFactor, shadedSunlit } from './glazing.js';
import { val } from '../assumptions/registry.js';
const D2R = Math.PI / 180;

/**
 * Precomputed sky for one design day: sun position + clear-sky DNI/DHI at 5-min steps.
 * sampling 'centre' = step centres (A's hourly cooling cache), 'start' = h = i/12 (A's and B's sun-hours tables).
 */
export function skyDay(site, month, { cn, day = 21, sampling = 'centre', ov = {} } = {}) {
  const steps = [];
  for (let i = 0; i < 288; i++) {
    const h = sampling === 'centre' ? (i + 0.5) / 12 : i / 12; const s = solarPos(site.lat, site.lon, site.tz, month, day, h);
    const cs = clearSky(s.alt, month, cn ?? val('sun.clearness', ov), ov); steps.push({ h, alt: s.alt, az: s.az, dni: cs.dni, dhi: cs.dhi });
  }
  return { month, day, steps };
}

/**
 * One window over one design day.
 * win = {w, h, faceAz, reveal, blocker?(az,alt)→bool, skyF?=1, inWell?=false, oh? (an overhang above: glazing.js shadedSunlit)}
 * env = {glassFrac, albedo, shgc=1, diffuseFactor}
 * @returns {{hourly:number[24] (W, hourly mean), hourlyBeam:number[24], wh, beamWh, peak, hours, first, last}}
 */
export function windowDay(win, env, sky) {
  const glassA = win.w * win.h * env.glassFrac, shgc = env.shgc ?? 1, fd = env.diffuseFactor;
  const skyF = win.skyF ?? 1, groundOn = !win.inWell;
  const hourly = new Array(24).fill(0), hourlyBeam = new Array(24).fill(0);
  let wh = 0, beamWh = 0, peak = 0, hours = 0, first = null, last = null;
  for (let i = 0; i < 288; i++) {
    const s = sky.steps[i]; if (s.alt <= 0) continue;
    const gamma = s.az - win.faceAz; const cosI = Math.cos(s.alt * D2R) * Math.cos(gamma * D2R);
    let beam = 0;
    if (cosI > 0) {
      let lit = shadedSunlit(win.w, win.h, win.reveal, s.alt, gamma, win.oh);
      if (lit > 0 && win.blocker && win.blocker(s.az, s.alt)) lit = 0;
      if (lit > 0) { beam = s.dni * cosI * lit * angFactor(Math.acos(Math.min(1, cosI)) / D2R); hours += 1 / 12; if (first === null) first = s.h; last = s.h; }
    }
    const ghi = s.dni * Math.sin(s.alt * D2R) + s.dhi;
    const diffuse = s.dhi * Yfactor(cosI) * skyF + (groundOn ? ghi * env.albedo * 0.5 : 0);
    const q = glassA * shgc * (beam + fd * diffuse), qb = glassA * shgc * beam;
    const hr = Math.floor(i / 12); hourly[hr] += q / 12; hourlyBeam[hr] += qb / 12;
    wh += q / 12; beamWh += qb / 12; peak = Math.max(peak, q);
  }
  return { hourly, hourlyBeam, wh, beamWh, peak, hours, first, last };
}

/** Year total (kWh) using the 21st of each month × days in the month (A `windowGainYear`). */
export function windowYear(win, env, site, cn, ov = {}) {
  let kwh = 0; for (let m = 1; m <= 12; m++) kwh += windowDay(win, env, skyDay(site, m, { cn, sampling: 'start', ov })).wh * DAYS[m - 1] / 1000;
  return kwh;
}
