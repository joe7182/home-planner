// One entry point for any plan text: detects the format and calls the right importer.
import { detectFormat } from './detect.js';
import { importA } from './importA.js';
import { importB } from './importB.js';
import { validateProject } from './validate.js';
import { migrate, calcVersionNote } from './migrate.js';

/** Accepts a JSON string (with any text around the outer braces, as pasted from Claude) or an object. */
export function importPlan(input) {
  let d = input;
  if (typeof input === 'string') {
    try { d = JSON.parse(input.replace(/^[^{]*/, '').replace(/[^}]*$/, '')); } catch (e) { return { error: 'not-json' }; }
  }
  if (!d || !Array.isArray(d.floors) || !d.floors.length) return { error: 'no-floors' };
  const det = detectFormat(d);
  if (det.format === 'v4') {
    const m = migrate(d); if (m.error) return { error: m.error };
    const errors = validateProject(m.project); if (errors.length) return { error: 'invalid-v4', errors };
    const notes = [...m.applied]; if (m.newer) notes.push('saved by a newer version of the tool: fields it added may be ignored');
    const cv = calcVersionNote(m.project); if (cv) notes.push(`saved with calculation version ${cv.saved}; this tool uses ${cv.current}, so some results may differ (see CHANGELOG)`);
    return { project: m.project, report: { format: 'v4', counts: {}, skipped: [], changes: [], notes } };
  }
  const out = det.format === 'A' ? importA(d, det) : importB(d, det);
  if (det.format === 'common') { out.report.format = 'common'; out.report.notes.push('no A or B markers: read with B rules (0.1 m precision)'); }
  if (det.markersA.length && det.markersB.length) out.report.notes.push('file has markers of both A and B: read as B, A fields copied');
  return out;
}
