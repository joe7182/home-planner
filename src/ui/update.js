// Web app updates (Phase 6). Only in the site build (dist/site/, served over http/https): the page head then has
// <meta name="hp-site" content="sw.js">. The single file (file://) has no service worker and this does nothing.
//
// - Registers the service worker (build/sw.js): the app then works offline after the first visit.
// - Looks for a new version on every start. A new version installs in the background and waits; this page asks it
//   for its versions and shows a prompt that names the app and calculation versions, the running ones and the new
//   ones, and says whether results may change. The new version is used only after the user chooses to reload, so a
//   page never moves to another calculation version silently, and never keeps an old one without saying so.
// - Before the reload the autosave is written, so the work in progress comes back (as after any reload).
import { APP_VERSION, CALC_VERSION } from '../core/version.js';

export function siteWorker() {
  const meta = typeof document !== 'undefined' && document.querySelector('meta[name="hp-site"]');
  return meta && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) ? meta.content : null;
}

/** Ask a worker for its versions ({app, calc, build}); null if it does not answer in time. */
function versionOf(worker) {
  return new Promise((resolve) => {
    const ch = new MessageChannel(); const timer = setTimeout(() => resolve(null), 3000);
    ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data && e.data.type === 'hp-version' ? e.data : null); };
    try { worker.postMessage('version', [ch.port2]); } catch { clearTimeout(timer); resolve(null); }
  });
}

/**
 * @param {{ t: () => (key:string, params?:object)=>string, toast: (s:string)=>void, beforeReload: () => Promise<any>,
 *           where: () => string }} o  t: the current language's lookup (it can change); where: 'file'|'browser'|'none'
 */
export function watchUpdates(o) {
  const url = siteWorker(); if (!url) return null;
  const el = document.createElement('div'); el.id = 'hp-update'; el.className = 'hp-update'; el.hidden = true;
  el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el);
  let next = null, now = null, worker = null, collapsed = false, reloading = false;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const paint = () => {
    if (!next) { el.hidden = true; return; }
    const t = o.t(); el.hidden = false; el.dataset.collapsed = collapsed ? 'yes' : 'no';
    if (collapsed) { el.innerHTML = `<button type="button" class="hp-up-chip" data-up="open">${esc(t('app.update.chip'))}</button>`; return; }
    const calcChanged = next.calc !== CALC_VERSION;
    el.innerHTML = `<p><b>${esc(t('app.update.ready'))}</b> ${esc(t('app.update.versions', { app: next.app, calc: next.calc, build: next.build || '?', appNow: APP_VERSION, calcNow: CALC_VERSION, buildNow: (now && now.build) || '?' }))}
      <span class="${calcChanged ? 'hp-up-calc' : ''}">${esc(t(calcChanged ? 'app.update.calcChanged' : 'app.update.sameCalc'))}</span>
      ${o.where() === 'none' ? `<span class="hp-up-calc">${esc(t('app.update.saveFirst'))}</span>` : ''}</p>
      <div class="hp-up-act"><button type="button" class="primary" data-up="reload">${esc(t('app.update.reload'))}</button><button type="button" data-up="later">${esc(t('app.update.later'))}</button></div>`;
  };
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-up]'); if (!b) return;
    if (b.dataset.up === 'later') { collapsed = true; paint(); }
    else if (b.dataset.up === 'open') { collapsed = false; paint(); }
    else if (b.dataset.up === 'reload' && worker) { reloading = true; b.disabled = true; try { await o.beforeReload(); } catch { /* reload anyway */ } worker.postMessage('skip'); }
  });
  // the open page's own build: the worker that serves it (the controller) knows it; the page itself cannot hold its own hash
  const show = async (w) => {
    worker = w; const c = navigator.serviceWorker.controller;
    [next, now] = await Promise.all([versionOf(w), c ? versionOf(c) : null]); next ||= { app: '?', calc: '?', build: '?' }; paint();
  };
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) { location.reload(); return; }
    if (!hadController) o.toast(o.t()('app.offlineReady')); // first visit: the files are now kept for offline use
  });
  const ready = navigator.serviceWorker.register(url, { scope: './' }).then((reg) => {
    const watch = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) show(w); });
    if (reg.waiting && navigator.serviceWorker.controller) show(reg.waiting);
    watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
    reg.update().catch(() => { /* offline: keep the version we have */ });
    return reg;
  }).catch(() => null); // storage blocked, or the worker file missing: the page works as before, without offline use
  return { ready, repaint: paint, state: () => (next ? { ...next, buildNow: now && now.build, collapsed } : null) };
}
