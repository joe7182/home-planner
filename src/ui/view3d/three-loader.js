// The 3D view's two parts are loaded only when the 3D view is first opened: three.js (vendored r128) and the view
// itself (view.js, its own bundle). The single file carries each as inert text (<script type="text/plain" id=…>), run
// here once as an inline script (the page's CSP allows inline scripts and nothing from the network). The web app has
// them as their own files (three.min.js, view3d.js), fetched from its own site on first use and kept by the offline
// cache. Nothing else in the app needs them.
const loading = new Map();
function loadPart(id, file, ready, doc, win) {
  const have = ready(win); if (have) return Promise.resolve(have);
  if (loading.has(id)) return loading.get(id);
  const pr = new Promise((resolve, reject) => {
    const done = () => { const v = ready(win); if (v) resolve(v); else { loading.delete(id); reject(new Error(file + ' did not start')); } };
    const src = doc.getElementById(id); const s = doc.createElement('script');
    if (src) { s.textContent = src.textContent; doc.head.appendChild(s); done(); return; } // runs now
    if (!doc.querySelector('meta[name="hp-site"]')) { loading.delete(id); reject(new Error(file + ' is not in this page')); return; }
    s.src = file; s.onload = done; s.onerror = () => { loading.delete(id); reject(new Error(file + ' could not be loaded')); }; doc.head.appendChild(s);
  });
  loading.set(id, pr); return pr;
}
export const loadThree = (doc = document, win = window) => loadPart('hp-three-src', 'three.min.js', (w) => (w.THREE && w.THREE.WebGLRenderer ? w.THREE : null), doc, win);
export const loadView3d = (doc = document, win = window) => loadPart('hp-3d-src', 'view3d.js', (w) => w.HP3D || null, doc, win);
/** The electrical drawing set (ui/print/elec-set.js), loaded the same way when it is first printed. */
export const loadElecSet = (doc = document, win = window) => loadPart('hp-set-src', 'elecset.js', (w) => w.HPSET || null, doc, win);
