// Schema migrations. A project saved by any v3 release must open in every later one (delivery decision §6).
// Each entry upgrades one schemaVersion to the next and has its own test (tests/unit/migrate.test.js checks that every
// entry has a fixture). Files of the old tools A and B are not migrated here: they are imported (model/import.js).
import { SCHEMA_VERSION, APP_VERSION } from './common.js';
import { CALC_VERSION } from '../version.js';

/** [{from, to, note, run(project) → project}] — empty while schema 4 is the only v3 schema. */
export const MIGRATIONS = [];

/** Assumption keys renamed within schema 4 (calculation versions). A saved value moves to the new key, with a note.
 *  0.3.0: one supply voltage for the whole project (A's ac.voltage 220 and B's elec.volt 230 were two rows). */
export const RENAMED_KEYS = { 'ac.voltage': 'supply.voltage', 'elec.volt': 'supply.voltage' };
function renameKeys(p, applied) {
  const a = p.assumptions; if (!a || typeof a !== 'object') return p;
  const old = Object.keys(a).filter((k) => k in RENAMED_KEYS); if (!old.length) return p;
  const b = { ...a };
  for (const k of old) { const n = RENAMED_KEYS[k]; if (!(n in b)) b[n] = a[k]; delete b[k]; applied.push(`your value for ${k} (${a[k]}) is now ${n}`); }
  return { ...p, assumptions: b };
}

/** Bring a v3 project file up to the current schema. Returns {project, applied:[notes], newer:boolean}. */
export function migrate(p) {
  let q = p; const applied = [];
  if (typeof q.schemaVersion !== 'number') return { error: 'no-schema-version' };
  q = renameKeys(q, applied);
  if (q.schemaVersion > SCHEMA_VERSION) return { project: q, applied, newer: true };
  while (q.schemaVersion < SCHEMA_VERSION) {
    const m = MIGRATIONS.find((x) => x.from === q.schemaVersion); if (!m) return { error: 'no-migration-from-' + q.schemaVersion };
    q = m.run(q); q.schemaVersion = m.to; applied.push(m.note);
  }
  return { project: q, applied, newer: false };
}

/** Stamp versions before saving to a file: which app and which calculation version produced it. */
export function stampForSave(p, now = new Date()) {
  return { ...p, meta: { ...p.meta, app: APP_VERSION, calcVersion: CALC_VERSION, modified: now.toISOString() } };
}

/** An autosave from before 0.9.0 does not say its calculation version: it is 0.8.0 or earlier. */
export const OLDER_CALC = '≤ 0.8.0';

/** Note for the UI when a file was saved with another calculation version (results may differ). */
export function calcVersionNote(p) {
  const v = p.meta && p.meta.calcVersion; if (!v || v === CALC_VERSION) return null;
  return { saved: v, current: CALC_VERSION };
}
