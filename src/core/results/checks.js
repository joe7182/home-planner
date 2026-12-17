// Plan-check results with traces. The checks are calc/checks.js (runChecks, unchanged: B's rules, words as message keys
// rendered by src/i18n renderCheck). This module adds a trace to every check that has a number: the measured value
// (room area, smallest dimension, window ratio, coverage, window on a party wall) and the minimum it is compared with
// (your minimum sizes from the Plot tab, else the pattern's defaults: estimates, B DEFAULT_MINS).
import { runChecks, minsFor, bKind } from '../calc/checks.js';
import { groupId } from '../geometry/walls.js';
import { area } from '../geometry/polygon.js';
import { use, val } from '../assumptions/registry.js';
import { tr, input } from '../assumptions/trace.js';

export function checkResults(project, s, ov = {}) {
  const rows = runChecks(project, { overrides: ov }); const A = (keys) => keys.map((k) => use(k, ov));
  const site = project.site || null; const pat = site && site.pattern === 'gulf' ? 'gulf' : 'iraq'; const own = !!(site && site.mins);
  const m = minsFor(site, ov);
  const minsRow = own ? { ...use('site.mins.' + pat, ov), value: site.mins, status: 'user', source: 'your minimum sizes (Plot tab, project.site.mins)' } : use('site.mins.' + pat, ov);
  const wfrRow = own && site.mins.wfr != null ? { ...use('site.wfr', ov), value: site.mins.wfr, status: 'user', source: 'your window-to-floor percentage (Plot tab, project.site.mins.wfr)' } : use('site.wfr', ov);
  const roomOf = (r) => (r.roomId == null ? null : project.floors[r.floorIndex].rooms.find((q) => q.id === r.roomId) || null);
  const partsOf = (r) => { const fl = project.floors[r.floorIndex]; return fl.rooms.filter((q) => groupId(fl, q) === r.roomId); };
  const roots = [];
  const out = rows.map((r) => {
    const room = roomOf(r); let valueTrace = null, limitTrace = null;
    const parts = room ? partsOf(r) : [];
    if (r.key === 'area.min') {
      const kind = bKind(room); const sitting = room.role === 'sitting' && (kind === 'majlis' || kind === 'hall');
      valueTrace = tr(r.value, 'm²', 'check.area', { room: r.room, parts: parts.length });
      limitTrace = tr(r.limit, 'm²', 'check.minArea', { kind, role: room.role || '-', pattern: pat }, { assumptions: [minsRow, ...(sitting ? A(['checks.jalsaFactor']) : [])] });
    } else if (r.key === 'bed.minDim' || r.key === 'corridor.width') {
      valueTrace = tr(r.value, 'm', 'check.dim', { room: r.room, parts: parts.length });
      limitTrace = tr(r.limit, 'm', 'check.minDim', { size: r.key === 'bed.minDim' ? 'bedDim' : 'corr' }, { assumptions: [minsRow] });
    } else if (r.key === 'window.ratio') {
      const Ar = r.floorArea ?? parts.reduce((a, q) => a + area(q.poly), 0);
      const areaT = tr(Ar, 'm²', 'check.area', { room: r.room, parts: parts.length });
      valueTrace = tr(r.value, '-', 'check.windowRatio', { windowAreaM2: input(Math.round(r.windowArea * 100) / 100, 'm²', 'your plan'), floorAreaM2: areaT, highWindowsViaVoidM2: r.viaVoid });
      limitTrace = tr(r.limit, '-', 'check.minRatio', { percent: r.limit * 100 }, { assumptions: [wfrRow] });
    } else if (r.key === 'site.coverage') {
      valueTrace = tr(r.value, '-', 'check.coverage', { builtAreaM2: r.builtArea, plotAreaM2: input(r.plotArea, 'm²', 'your plot (Plot tab)') });
    } else if (r.key === 'party.window') {
      valueTrace = tr(r.value, 'm²', 'check.partyWindow', { side: r.side }, { assumptions: A(['checks.partySetback']) });
    }
    if (valueTrace) roots.push(valueTrace); if (limitTrace) roots.push(limitTrace);
    return { ...r, valueTrace, limitTrace };
  });
  const n = (st) => out.filter((r) => r.status === st).length;
  const counts = Object.fromEntries(['ok', 'note', 'warn', 'bad'].map((st) => [st, tr(n(st), '-', 'check.count', { result: st, checks: out.length })]));
  roots.push(...Object.values(counts));
  return { rows: out, counts, mins: m, wfr: (m.wfr ?? val('site.wfr', ov)), ownMins: own, pattern: pat, hasSite: !!site, traces: roots };
}
