// Project store: the current project, undo/redo, and save status. No DOM; tested in Node.
// Every change goes through dispatch(op): op(project) → new project (pure ops from core/model/ops.js). The result is
// validated (core/model/validate.js); an invalid result is refused and nothing changes.
// Drags call beginGesture() … endGesture(): all the small steps of one drag become a single undo step.
import { validateProject } from '../core/model/validate.js';

export function createStore(initial, { limit = 100, validate = validateProject } = {}) {
  let cur = initial; const undo = [], redo = []; const subs = new Set();
  let gesture = null; let fileSavedVersion = null, fileSavedAt = null, version = 0, autosavedVersion = null;
  const emit = (info) => { for (const f of subs) f(cur, info); };
  const push = (prev, label) => { undo.push({ p: prev, label }); if (undo.length > limit) undo.shift(); redo.length = 0; };

  function commit(next, label, { record = true } = {}) {
    const errors = validate(next);
    if (errors.length) return { ok: false, errors };
    const prev = cur; cur = next; version++;
    if (gesture) { if (!gesture.changed) { gesture.changed = true; push(gesture.start, gesture.label || label); } }
    else if (record) push(prev, label);
    emit({ label }); return { ok: true };
  }

  return {
    get: () => cur,
    /** Apply op(project) → project. Returns {ok, errors?, error?}. */
    dispatch(op, label = '') {
      let next; try { next = op(cur); } catch (e) { return { ok: false, error: e.code || e.message }; }
      if (next === cur) return { ok: true, unchanged: true };
      return commit(next, label);
    },
    /** Replace the whole project (new, open file, import, generator). Undoable. */
    replace(next, label = 'replace') { return commit(next, label); },
    beginGesture(label = '') { gesture = { start: cur, label, changed: false }; },
    endGesture() { gesture = null; },
    /** Abandon the current drag (e.g. a second finger starts a pinch): the project returns to where the drag began and
     *  the drag leaves no undo step. (The redo list, cleared when the drag first changed something, stays cleared.) */
    cancelGesture() {
      const g = gesture; gesture = null; if (!g || !g.changed) return false;
      undo.pop(); cur = g.start; version++; emit({ label: g.label, cancelled: true }); return true;
    },
    undo() { if (!undo.length || gesture) return false; const u = undo.pop(); redo.push({ p: cur, label: u.label }); cur = u.p; version++; emit({ label: u.label, undo: true }); return true; },
    redo() { if (!redo.length || gesture) return false; const r = redo.pop(); undo.push({ p: cur, label: r.label }); cur = r.p; version++; emit({ label: r.label, redo: true }); return true; },
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0,
    undoLabel: () => (undo.length ? undo[undo.length - 1].label : null), redoLabel: () => (redo.length ? redo[redo.length - 1].label : null),
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    /** Save status for the UI: unsaved changes since the last file save, time of that save, autosave state. */
    markSavedToFile(at = new Date()) { fileSavedVersion = version; fileSavedAt = at; emit({ saved: true }); },
    markAutosaved() { autosavedVersion = version; },
    status: () => ({ unsavedToFile: fileSavedVersion !== version, lastSavedToFile: fileSavedAt, autosaved: autosavedVersion === version, version }),
  };
}
