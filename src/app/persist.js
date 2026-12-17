// Browser persistence. Rule (delivery decision §6): browser storage is never the only copy of a project.
// - Autosave: IndexedDB, a short time after each change. Every call is inside try/catch: if storage is blocked
//   (private mode, file:// limits, a sandbox), the tool keeps working and says autosave is off.
// - Durable copy: an explicit project file the user saves (download) and opens (file picker).
import { CALC_VERSION } from '../core/version.js';

// The autosave records the calculation version that made it (`calc`, from 0.9.0 on; an autosave without it is older),
// and the project it stores says the same (meta.calcVersion). A project restored from an older version keeps that
// version in memory, so the results say once that they may differ; the copy written back is this version's, so the
// note is not repeated on every later reload (before 0.15.0 the stored project kept the old version for good).
const DB = 'home-planner-v3', STORE = 'autosave', KEY = 'current';

function openDb() {
  return new Promise((resolve, reject) => {
    let req; try { req = indexedDB.open(DB, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => { const t = db.transaction(STORE, mode); const r = fn(t.objectStore(STORE)); t.oncomplete = () => { db.close(); resolve(r && r.result); }; t.onerror = () => { db.close(); reject(t.error); }; });
}

/** Autosave helper bound to a store. Returns {available(), load(), clear(), flush()}. */
export function createAutosave(store, { delay = 800 } = {}) {
  let ok = typeof indexedDB !== 'undefined', timer = null;
  const save = async () => {
    timer = null; if (!ok) return;
    try { const p = store.get(); const project = { ...p, meta: { ...p.meta, calcVersion: CALC_VERSION } };
      await tx('readwrite', (s) => s.put({ project, savedAt: new Date().toISOString(), calc: CALC_VERSION }, KEY)); store.markAutosaved(); }
    catch (e) { ok = false; }
  };
  store.subscribe((_, info) => { if (info && info.saved) return; if (timer) clearTimeout(timer); timer = setTimeout(save, delay); });
  return {
    available: () => ok,
    async load() { if (!ok) return null; try { return (await tx('readonly', (s) => s.get(KEY))) || null; } catch (e) { ok = false; return null; } },
    async clear() { if (!ok) return; try { await tx('readwrite', (s) => s.delete(KEY)); } catch (e) { /* ignore */ } },
    flush: () => (timer ? (clearTimeout(timer), save()) : Promise.resolve()),
  };
}

/** Offer a file for download (the user's browser saves it). `data`: text or bytes (Uint8Array). */
export function downloadText(name, data, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ask the user for a file and read it as text (or data URL with asDataUrl). Resolves null if cancelled. */
export function pickFile(accept, { asDataUrl = false } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; inp.remove(); if (!f) { resolve(null); return; }
      const rd = new FileReader(); rd.onload = () => resolve({ name: f.name, data: rd.result }); rd.onerror = () => resolve(null);
      if (asDataUrl) rd.readAsDataURL(f); else rd.readAsText(f);
    });
    document.body.appendChild(inp); inp.click();
  });
}
