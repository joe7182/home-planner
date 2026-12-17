// Service worker of the web app (Phase 6). Template: build/build.mjs fills VERSION and FILES and writes dist/site/sw.js.
// - Offline after the first visit: every file of the app is put in one cache when the worker installs, and every
//   request for them is answered from that cache (no network needed).
// - Versioned cache: its name carries a hash of the page, so each build has its own cache; the old one is deleted
//   only when the new version takes over. A page is never put together from two versions.
// - Never a stale calculation version without saying so: a new version installs in the background and then WAITS.
//   The open page is told (it asks this worker for its versions) and shows an update prompt naming the calculation
//   versions; the new version takes over only when the user reloads through that prompt (message 'skip').
// - Requests to other sites are not touched (the page's Content-Security-Policy blocks them anyway).
const VERSION = /*VERSION*/;
const FILES = /*FILES*/;
const CACHE = 'hp-v3-' + VERSION.build;

self.addEventListener('install', (e) => {
  // cache: 'reload' so the files come from the server, not from the browser's HTTP cache (which may hold old ones)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hp-v3-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const page = await c.match('index.html'); if (page) return page; }
    return fetch(req); // not one of the app's files (e.g. a path typed by hand): the network, as without a worker
  }));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
  else if (e.data === 'version') { const to = (e.ports && e.ports[0]) || e.source; if (to) to.postMessage({ type: 'hp-version', ...VERSION }); }
});
