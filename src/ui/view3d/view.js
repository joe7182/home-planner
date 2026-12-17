// 3D view (Phase 3b; walking inside: Model and drawings, phase 2). The shapes come from the pure plan → 3D function
// (core/scene/model3d.js) and the walk from the pure core/scene/walk.js; this file only turns them into three.js meshes,
// places the sun with sunVector() (the same solarPos as the calculations) and moves the camera.
// It is a separate bundle (window.HP3D), loaded on first use with three.js (index.js, three-loader.js): inert text in the
// single file, its own file in the web app. It imports nothing: the app hands it the core functions (D), so no core
// code is in the page twice.
// Smooth enough on a phone: boxes and slabs are merged into one mesh per material; nothing is drawn while nothing
// changes (the walk draws only while a key or a finger moves); shadows are drawn again only when the sun or the house
// changes, never while walking; the drawing resolution is capped on touch screens.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hm = (h) => { const m = Math.round(h * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const HEAT_LO = 80, HEAT_HI = 250; // W/m², A's colour scale (display only)
const COL = { sky: 0xdfe7ee, wall: 0xf2f0eb, int: 0xe9e5dd, fence: 0xe9e6df, parapet: 0xf6f4ef, glass: 0x7f97a6, rail: 0x3f4246, step: 0xd6d2c9, floor: 0xd3cfc6, terrace: 0xcfcac0, open: 0xc9c5bc, roof: 0xd9d6cf, door: 0x6b4a2f, slat: 0x6b4a2f, pool: 0x3f8fae, deck: 0x8a6a48, well: 0xece9e2, ground: 0xa3a19a, neigh: 0xd7d2c6, road: 0x6c6c68, lawn: 0x7a9455, planting: 0x6e5a40, leaf: 0x5f7f40, trunk: 0x6b5238, frame: 0x3c4043, coping: 0xf8f7f3, edge: 0xdedad2, pave: 0xb3b0a9, kerb: 0xa09c94, ceil: 0xffffff, skirt: 0x8f8a80, cornice: 0xd8d3c9, zenith: 0xc9dcec, shade: 0x3a3428, grout: 0x50483c };

export function mount(el, ctx, D) {
  const { t, store } = ctx;
  const { getResults, sceneModel, sunVector, groupId, DAYS, loadThree, walkWorld, moveBody, walkStep, jumpList, entrance, val } = D;
  const st = { month: null, day: 21, hour: null, upTo: -1, roof: true, heat: false, neigh: false, plants: true };
  let three = null, G = null, visible = false, builtFor = null, model = null, R = null, raf = 0, failed = null;
  const cam = { theta: 0.6, phi: 1.08, r: 30, target: [0, 3, 0], user: false };
  // the walk: where the walker stands (plan x, y; feet height), which way they look (yaw: plan angle, pitch: up/down)
  const W = { on: false, x: 0, y: 0, feet: 0, yaw: 0, pitch: 0, keys: new Set(), joy: null, world: null, list: [], raf: 0, last: 0, saved: null, fps: { show: false, frames: 0, t0: 0, value: null }, frames: 0 };
  let pieces = 0, hiddenPieces = 0;

  el.innerHTML = `<div class="v3d">
    <div class="v3d-bar">
      <label>${esc(t('v3d.month'))} <select data-k="month">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${esc(t('pv.mon.' + (i + 1)))}</option>`).join('')}</select></label>
      <label>${esc(t('v3d.day'))} <input data-k="day" type="number" min="1" max="31" step="1" inputmode="numeric"></label>
      <label class="v3d-time">${esc(t('v3d.time'))} <input data-k="hour" type="range" min="4" max="20" step="0.25"> <output class="v3d-hm"></output></label>
      <button type="button" data-act="peak">${esc(t('v3d.peak'))}</button>
      <label class="v3d-out">${esc(t('v3d.floors'))} <select data-k="upTo"></select></label>
      <label class="chk v3d-out"><input type="checkbox" data-k="roof"> ${esc(t('v3d.roof'))}</label>
      <label class="chk v3d-out"><input type="checkbox" data-k="heat"> ${esc(t('v3d.heat'))}</label>
      <label class="chk v3d-out"><input type="checkbox" data-k="neigh"> ${esc(t('v3d.neigh'))}</label>
      <label class="chk v3d-out"><input type="checkbox" data-k="plants"> ${esc(t('v3d.plants'))}</label>
      <button type="button" class="v3d-out" data-act="reset">${esc(t('v3d.reset'))}</button>
      <button type="button" data-act="png">${esc(t('v3d.png'))}</button>
      <button type="button" class="v3d-out primary" data-act="walk">${esc(t('v3d.walk'))}</button>
    </div>
    <div class="v3d-walkbar" hidden>
      <button type="button" class="primary" data-act="out">${esc(t('v3d.walk.out'))}</button>
      <label>${esc(t('v3d.walk.go'))} <select data-k="jump"></select></label>
      <label class="chk"><input type="checkbox" data-k="fps"> ${esc(t('v3d.walk.fps'))}</label>
      <p class="v3d-where note" aria-live="polite"></p>
      <p class="v3d-help note">${esc(t('v3d.walk.help'))}</p>
    </div>
    <p class="v3d-sunline" aria-live="polite"></p>
    <div class="v3d-stage"><p class="v3d-msg note">${esc(t('v3d.loading'))}</p></div>
    <p class="v3d-sum note"></p>
    <div class="v3d-notes note"></div>
  </div>`;
  const $ = (s) => el.querySelector(s); const stage = $('.v3d-stage');

  // ------------------------------------------------------------------ three.js scene (made once)
  function init(THREE) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); } catch (e) { throw Object.assign(new Error('webgl'), { webgl: true }); }
    if (!renderer.getContext()) throw Object.assign(new Error('webgl'), { webgl: true });
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; // a phone or tablet: resolution capped
    renderer.setPixelRatio(Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // shadows drawn again only when the sun or the house changes (shadowsAgain)
    const canvas = renderer.domElement; canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', t('v3d.canvas')); canvas.className = 'v3d-canvas';
    stage.innerHTML = '<div class="v3d-fps" hidden></div><div class="v3d-joy" hidden></div>'; stage.appendChild(canvas);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(COL.sky); // then the look's --canvas (setBg)
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1200);
    const hemi = new THREE.HemisphereLight(0xf2f5fa, 0xe6e1d7, 0.5); scene.add(hemi); const amb = new THREE.AmbientLight(0xffffff, 0.12); scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff6e6, 0.95); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    scene.add(sun); scene.add(sun.target);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ color: COL.ground })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const group = new THREE.Group(); scene.add(group);
    const mats = {}; for (const [k, c] of Object.entries(COL)) mats[k] = new THREE.MeshLambertMaterial({ color: c });
    // glass: see-through, with a highlight where the sun or the sky catches it
    // look A (white modern, the user's choice): the floor is 60 cm light stone tiles with a fine grout line, drawn in code
    const fc = document.createElement('canvas'); fc.width = fc.height = 256; const f2 = fc.getContext('2d'); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rgba = (c, a) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`; f2.fillStyle = rgba(COL.floor, 1); f2.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { f2.fillStyle = rgba(rnd() < 0.5 ? COL.ceil : COL.shade, 0.02 + rnd() * 0.03); f2.fillRect(i * 128, j * 128, 128, 128); }
    f2.strokeStyle = rgba(COL.grout, 0.35); f2.lineWidth = 1.5; for (let k = 0; k <= 2; k++) { f2.beginPath(); f2.moveTo(k * 128, 0); f2.lineTo(k * 128, 256); f2.moveTo(0, k * 128); f2.lineTo(256, k * 128); f2.stroke(); }
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4; ft.repeat.set(1 / 1.2, 1 / 1.2); // the plan's metres: 2 tiles in 1.2 m
    mats.floor = new THREE.MeshLambertMaterial({ map: ft });
    mats.glass = new THREE.MeshPhongMaterial({ color: COL.glass, specular: COL.zenith, shininess: 60, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    // soft shading where a wall meets the floor, the ground or a slab: a strip that fades from the corner (alphaMap reads
    // the green channel: white at the corner, black 0.35 m away), drawn in code
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const g2 = cv.getContext('2d'); const gr = g2.createLinearGradient(0, 64, 0, 0);
    const grey = (v) => `rgb(${v},${v},${v})`; // a mask's strength, not a colour
    for (const [at, v] of [[0, 255], [0.25, 90], [0.6, 22], [1, 0]]) gr.addColorStop(at, grey(v)); g2.fillStyle = gr; g2.fillRect(0, 0, 4, 64);
    mats.shade = new THREE.MeshBasicMaterial({ color: COL.shade, transparent: true, opacity: 0.3, alphaMap: new THREE.CanvasTexture(cv), depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    // drawn nowhere, still casting shadow (B: a hidden roof or hidden floor keeps blocking the sun)
    mats.hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 12).toNonIndexed();
    const unitBall = new THREE.IcosahedronGeometry(1, 2).toNonIndexed(); // a crown or a shrub
    // the two long faces of a unit box, u along, v up: the shading strips
    const sides = (() => { const g = new THREE.BoxGeometry(1, 1, 1); const idx = g.index.array; const keep = []; for (const q of g.groups) if (q.materialIndex >= 4) for (let i = q.start; i < q.start + q.count; i++) keep.push(idx[i]); g.setIndex(keep); g.clearGroups(); return g.toNonIndexed(); })();
    G = { THREE, renderer, canvas, scene, camera, sun, hemi, amb, group, mats, ground, owned: [], unitBox, unitCyl, unitBall, sides };
    scene.fog = new THREE.Fog(COL.sky, 60, 400); // the ground fades into the sky instead of a hard horizon (setBg, build)
    bindCamera(canvas); bindWalk(canvas);
    const ro = new ResizeObserver(() => { if (visible) { size(); draw(); } }); ro.observe(stage);
    // the shell rebuilds the views when the language changes: give the WebGL context back then (browsers allow only a few)
    if (ctx.signal) ctx.signal.addEventListener('abort', () => { ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(W.raf); for (const o of G.owned) o.dispose(); G.renderer.dispose(); G.renderer.forceContextLoss(); G = null; });
  }
  const shadowsAgain = () => { if (G) G.renderer.shadowMap.needsUpdate = true; };

  function size() {
    const w = Math.max(320, stage.clientWidth || 800), h = Math.max(360, Math.round(Math.min(window.innerHeight * (W.on ? 0.78 : 0.7), w * (W.on ? 0.7 : 0.62))));
    // the drawing buffer follows the stage; the shown width is the CSS 100 %, so a scrollbar that appears later (the
    // walk view is taller) never leaves the canvas wider than the page
    G.renderer.setSize(w, h, false); G.canvas.style.height = h + 'px'; G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
  }
  function placeCamera() {
    if (W.on && model) {
      const [cx, cy] = model.centre; const eye = val('walk.body').eye; const c = Math.cos(W.pitch);
      G.camera.position.set(W.x - cx, W.feet + eye, W.y - cy);
      G.camera.lookAt(W.x - cx + Math.cos(W.yaw) * c, W.feet + eye + Math.sin(W.pitch), W.y - cy + Math.sin(W.yaw) * c);
    } else {
      const [tx, ty, tz] = cam.target;
      G.camera.position.set(tx + cam.r * Math.sin(cam.phi) * Math.sin(cam.theta), ty + cam.r * Math.cos(cam.phi), tz + cam.r * Math.sin(cam.phi) * Math.cos(cam.theta));
      G.camera.lookAt(tx, ty, tz);
    }
    // the ground fades into the sky beyond the house, however far back the camera stands (walking: from the eye)
    if (model) { const S = model.size, d = W.on ? 0 : cam.r; G.scene.fog.near = d + S * 1.5; G.scene.fog.far = d + S * 8; }
  }
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { if (!G) return; placeCamera(); G.renderer.render(G.scene, G.camera); W.frames++; });
  }

  function bindCamera(c) {
    const ptr = new Map(); let pinch = 0;
    c.addEventListener('pointerdown', (e) => { if (W.on) return; c.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    c.addEventListener('pointermove', (e) => {
      if (W.on || !ptr.has(e.pointerId)) return; const prev = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 1) { cam.theta -= (e.clientX - prev[0]) * 0.008; cam.phi = Math.max(0.12, Math.min(1.5, cam.phi - (e.clientY - prev[1]) * 0.008)); }
      else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && d > 0) zoom(pinch / d); pinch = d; }
      draw();
    });
    const up = (e) => { ptr.delete(e.pointerId); pinch = 0; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (W.on) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1); draw(); }, { passive: false });
    c.addEventListener('keydown', (e) => {
      if (W.on) return; const k = e.key; let used = true;
      if (k === 'ArrowLeft') cam.theta += 0.12; else if (k === 'ArrowRight') cam.theta -= 0.12;
      else if (k === 'ArrowUp') cam.phi = Math.max(0.12, cam.phi - 0.08); else if (k === 'ArrowDown') cam.phi = Math.min(1.5, cam.phi + 0.08);
      else if (k === '+' || k === '=') zoom(1 / 1.15); else if (k === '-' || k === '_') zoom(1.15); else if (k === 'Home') resetView(); else used = false;
      if (used) { e.preventDefault(); draw(); }
    });
  }
  const zoom = (f) => { cam.user = true; cam.r = Math.max(4, Math.min(300, cam.r * f)); };
  function resetView() {
    const p = store.get(); const th = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[p.street] ?? 0;
    cam.theta = th + 0.6; cam.phi = 1.08; cam.user = false; if (model) { cam.r = Math.max(14, model.size * 1.5); cam.target = [0, model.top / 2, 0]; }
  }

  // ------------------------------------------------------------------ walking inside
  const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  function bindWalk(c) {
    // keys by their place on the keyboard (e.code), so W A S D work with an Arabic layout too
    c.addEventListener('keydown', (e) => {
      if (!W.on) return;
      if (e.code === 'Escape') { if (document.pointerLockElement !== c) { e.preventDefault(); walkOut(); } return; }
      if (!WALK_KEYS.has(e.code)) return; e.preventDefault(); W.keys.add(e.code); kick();
    });
    c.addEventListener('keyup', (e) => { if (W.keys.delete(e.code)) kick(); });
    c.addEventListener('blur', () => { W.keys.clear(); W.joy = null; });
    // mouse: click to look with the mouse (pointer lock); without it, drag to look. Touch: left half walks, right half looks.
    let look = null;
    c.addEventListener('pointerdown', (e) => {
      if (!W.on) return; c.focus();
      if (e.pointerType === 'mouse') { if (c.requestPointerLock && document.pointerLockElement !== c) { try { const r = c.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* not allowed here: drag to look */ } } look = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      const rect = c.getBoundingClientRect(); c.setPointerCapture(e.pointerId);
      if (e.clientX - rect.left < rect.width / 2 && !W.joy) { W.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }; showJoy(); kick(); }
      else look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    c.addEventListener('pointermove', (e) => {
      if (!W.on) return;
      if (W.joy && e.pointerId === W.joy.id) { const R0 = 50; W.joy.dx = Math.max(-1, Math.min(1, (e.clientX - W.joy.x0) / R0)); W.joy.dy = Math.max(-1, Math.min(1, (e.clientY - W.joy.y0) / R0)); showJoy(); kick(); return; }
      if (document.pointerLockElement === c) return; // pointer lock: the document's mousemove turns
      if (look && e.pointerId === look.id) { turnBy(e.clientX - look.x, e.clientY - look.y, e.pointerType === 'mouse' ? 0.005 : 0.006); look.x = e.clientX; look.y = e.clientY; }
    });
    const end = (e) => { if (W.joy && e.pointerId === W.joy.id) { W.joy = null; showJoy(); } if (look && e.pointerId === look.id) look = null; };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    const onMove = (e) => { if (W.on && document.pointerLockElement === c) turnBy(e.movementX, e.movementY, 0.0025); };
    document.addEventListener('mousemove', onMove);
    if (ctx.signal) ctx.signal.addEventListener('abort', () => document.removeEventListener('mousemove', onMove));
  }
  function turnBy(dx, dy, k) { W.yaw += dx * k; W.pitch = Math.max(-1.3, Math.min(1.3, W.pitch - dy * k)); draw(); }
  function showJoy() {
    const j = stage.querySelector('.v3d-joy'); if (!j) return; j.hidden = !W.joy;
    if (W.joy) { const s = stage.getBoundingClientRect(); j.style.left = (W.joy.x0 - s.left - 40) + 'px'; j.style.top = (W.joy.y0 - s.top - 40) + 'px'; j.style.setProperty('--jx', (W.joy.dx * 30) + 'px'); j.style.setProperty('--jy', (W.joy.dy * 30) + 'px'); }
  }
  const kick = () => { if (!W.raf && W.on) { W.last = 0; W.raf = requestAnimationFrame(walkFrame); } };
  /** One frame of walking: keys and the joystick move the walker through walk.js (walls, steps); draws only while moving. */
  function walkFrame(now) {
    W.raf = 0; if (!W.on || !G) return;
    const dt = W.last ? (now - W.last) / 1000 : 1 / 60; W.last = now; const body = val('walk.body'); const k = W.keys; // real time: walkStep cuts it at WALK_DT_MAX
    let f = 0, s = 0, turn = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) f += 1; if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
    if (k.has('KeyD')) s += 1; if (k.has('KeyA')) s -= 1; if (k.has('ArrowRight')) turn += 1; if (k.has('ArrowLeft')) turn -= 1;
    if (W.joy) { f -= W.joy.dy; s += W.joy.dx; }
    const L = Math.hypot(f, s);
    const n = walkStep(W.world, W, { f, s, turn, run: k.has('ShiftLeft') || k.has('ShiftRight') }, dt, body); W.x = n.x; W.y = n.y; W.feet = n.feet; W.yaw = n.yaw;
    placeCamera(); G.renderer.render(G.scene, G.camera); W.frames++; countFps(now);
    if (L > 0.05 || turn !== 0 || W.joy) W.raf = requestAnimationFrame(walkFrame); else { W.last = 0; where(); countFps(null); }
  }
  /** Frames per second while moving (shown when asked; the user's own phone is the only honest phone number). */
  function countFps(now) {
    const F = W.fps; const box = stage.querySelector('.v3d-fps');
    if (now == null) { F.frames = 0; F.t0 = 0; if (box && F.show) box.textContent = t('v3d.walk.still'); return; }
    if (!F.t0) { F.t0 = now; F.frames = 0; return; }
    F.frames++; if (now - F.t0 >= 500) { F.value = Math.round(F.frames * 1000 / (now - F.t0)); F.t0 = now; F.frames = 0; if (box && F.show) box.textContent = t('v3d.walk.fpsNow', { n: F.value }); }
  }
  function roomName(fi, id) { const r = store.get().floors[fi]?.rooms.find((q) => q.id === id); if (!r) return ''; return r.name || (r.type === 'room' ? t('ed.kind.' + (r.kind || 'other')) : t('ed.type.' + r.type)); }
  const floorName = (fi) => store.get().floors[fi]?.name || t('v3d.walk.floor', { n: fi + 1 });
  /** Says which room the walker is in (by the floor stood on and the room polygon under the feet). */
  function where() {
    const p = store.get(); let fi = -1, id = null;
    if (model) for (let i = model.floors.length - 1; i >= 0; i--) if (W.feet >= model.floors[i].z0 - 0.3) { fi = i; break; }
    const fl = p.floors[fi]; const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const r = fl && fl.rooms.find((q) => q.type !== 'shaft' && inside(q.poly, W.x, W.y)); if (r) id = r.partOf ?? r.id;
    $('.v3d-where').textContent = id != null ? t('v3d.walk.where', { room: roomName(fi, id), floor: floorName(fi) }) : t('v3d.walk.outside');
    const sel = $('[data-k=jump]'); const k = id != null ? fi + ':' + id : ''; if ([...sel.options].some((o) => o.value === k)) sel.value = k;
  }
  function walkIn() {
    if (!G || !model) return; W.saved = { upTo: st.upTo, roof: st.roof };
    st.upTo = -1; st.roof = true; W.on = true; build();
    const p = store.get(); const e = entrance(p, W.world) || (W.list[0] ? { ...W.list[0] } : { x: model.centre[0], y: model.centre[1], feet: 0, yaw: 0 });
    Object.assign(W, { x: e.x, y: e.y, feet: e.feet, yaw: e.yaw, pitch: 0 });
    G.camera.fov = 70; G.camera.near = 0.05; size(); placeSun(); // indoors: a soft even fill and a gentler sun (placeSun)
    el.querySelector('.v3d').classList.add('v3d-walking'); $('.v3d-walkbar').hidden = false; G.canvas.setAttribute('aria-label', t('v3d.walk.canvas'));
    fillJump(); where(); draw(); G.canvas.focus();
  }
  function walkOut() {
    if (!W.on) return; W.on = false; W.keys.clear(); W.joy = null; cancelAnimationFrame(W.raf); W.raf = 0; showJoy();
    if (document.pointerLockElement === G.canvas && document.exitPointerLock) document.exitPointerLock();
    if (W.saved) { st.upTo = W.saved.upTo; st.roof = W.saved.roof; W.saved = null; }
    G.camera.fov = 42; G.camera.near = 0.1; placeSun(); el.querySelector('.v3d').classList.remove('v3d-walking'); $('.v3d-walkbar').hidden = true; G.canvas.setAttribute('aria-label', t('v3d.canvas'));
    build(); $('[data-act=walk]').focus();
  }
  function fillJump() {
    const byFloor = new Map(); for (const j of W.list) { if (!byFloor.has(j.fi)) byFloor.set(j.fi, []); byFloor.get(j.fi).push(j); }
    $('[data-k=jump]').innerHTML = `<option value="">${esc(t('v3d.walk.start'))}</option>` + [...byFloor].map(([fi, js]) => `<optgroup label="${esc(floorName(fi))}">${js.map((j) => `<option value="${j.fi}:${esc(j.room)}">${esc(roomName(j.fi, j.room))}</option>`).join('')}</optgroup>`).join('');
  }
  function jumpTo(v) {
    if (!v) { const e = entrance(store.get(), W.world); if (e) Object.assign(W, { x: e.x, y: e.y, feet: e.feet, yaw: e.yaw, pitch: 0 }); }
    else { const j = W.list.find((x) => x.fi + ':' + x.room === v); if (j) Object.assign(W, { x: j.x, y: j.y, feet: j.feet, yaw: j.yaw, pitch: 0 }); }
    where(); draw();
  }

  // ------------------------------------------------------------------ meshes from the model
  function clear() {
    for (const m of G.group.children.slice()) G.group.remove(m);
    for (const o of G.owned) o.dispose(); G.owned = []; pieces = 0; hiddenPieces = 0;
  }
  function build() {
    const { THREE, mats, group } = G; clear();
    const p = store.get(); R = getResults(p); const s = R.settings;
    model = sceneModel(p, { slab: s.slabT, tExt: s.q.tExt, tInt: s.q.tInt });
    const [cx, cy] = model.centre; const nF = p.floors.length; const upTo = st.upTo < 0 || st.upTo >= nF ? nF - 1 : st.upTo;
    const heat = st.heat ? heatColours(p) : null;
    const own = (o) => { G.owned.push(o); return o; };
    // everything goes into one merged mesh per material (and per shadow use)
    const groups = new Map();
    const put = (geo, matrix, mat, cast, recv) => { const k = mat.uuid + (cast ? 'c' : '') + (recv ? 'r' : ''); let g = groups.get(k); if (!g) groups.set(k, (g = { mat, cast, recv, parts: [] })); g.parts.push([geo, matrix]); pieces++; if (mat === mats.hidden) hiddenPieces++; };
    const hidden = (fi, isRoof) => fi > upTo || (isRoof && fi === upTo && !st.roof);
    const add = (geo, matrix, mat, fi, cast, isRoof = false) => (hidden(fi, isRoof) ? put(geo, matrix, mats.hidden, true, false) : put(geo, matrix, mat, cast, true));
    const M = (x, y, z, rotY, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(sx, sy, sz));
    // a piece placed along a box: s metres along it from its middle, at height y (centre), w long, h high, d deep, o out
    const along = (b, s, y, w, h, d, o = 0) => { const ux = Math.cos(b.rot), uy = Math.sin(b.rot); return M(b.at[0] - cx + ux * s - uy * o, y, b.at[1] - cy + uy * s + ux * o, -b.rot, w, h, d); };
    const shadeStrip = (b, y0, up, fi) => { const m = along(b, 0, y0 + (up ? 0.175 : -0.175), b.along, 0.35, b.thick + 0.03); add(G.sides, up ? m : m.multiply(new THREE.Matrix4().makeScale(1, -1, 1)), mats.shade, fi, false); };
    for (const b of model.boxes) {
      if (b.kind === 'rail') { // a metal railing (A104): a top rail, a bottom rail and square bars about every 11 cm
        const H = b.y1 - b.y0, n = Math.max(2, Math.round(b.along / 0.11));
        add(G.unitBox, along(b, 0, b.y1 - 0.025, b.along, 0.05, 0.05), mats.rail, b.fi, true); add(G.unitBox, along(b, 0, b.y0 + 0.09, b.along, 0.03, 0.03), mats.rail, b.fi, true);
        for (let i = 0; i < n; i++) add(G.unitBox, along(b, -b.along / 2 + b.along * (i + 0.5) / n, b.y0 + H / 2, 0.016, H, 0.016), mats.rail, b.fi, true);
        continue;
      }
      add(G.unitBox, M(b.at[0] - cx, (b.y0 + b.y1) / 2, b.at[1] - cy, -b.rot, b.along, b.y1 - b.y0, b.thick), b.kind === 'wall' && !b.ext ? mats.int : mats[b.kind], b.fi, b.shadow);
      if (b.kind === 'glass') { // the frame round it, mullions about every 1.3 m, a transom about every 2.4 m of height
        const H = b.y1 - b.y0, F = 0.06, D = 0.08; const nm = Math.max(1, Math.ceil(b.along / 1.3)), nt = H > 2.6 ? Math.ceil(H / 2.4) - 1 : 0;
        for (const y of [b.y0 + F / 2, b.y1 - F / 2]) add(G.unitBox, along(b, 0, y, b.along, F, D), mats.frame, b.fi, true);
        for (let i = 0; i <= nm; i++) add(G.unitBox, along(b, -b.along / 2 + (b.along - F) * i / nm + F / 2, b.y0 + H / 2, i === 0 || i === nm ? F : 0.045, H, D), mats.frame, b.fi, true);
        for (let i = 1; i <= nt; i++) add(G.unitBox, along(b, 0, b.y0 + H * i / (nt + 1), b.along, 0.045, D), mats.frame, b.fi, true);
      }
      if (b.kind === 'parapet' || b.kind === 'fence') { // a coping on top, 3 cm over each face; shading at its foot
        add(G.unitBox, along(b, 0, b.y1 + 0.025, b.along + 0.02, 0.05, b.thick + 0.06), mats.coping, b.fi, true);
        if (b.kind === 'fence' || b.roof) shadeStrip(b, b.y0, true, b.fi);
      }
      if (b.kind === 'wall' && !b.band) { // the inside: a skirting, a line under the ceiling, soft shading in both corners
        const F = model.floors[b.fi]; if (!F) continue;
        if (Math.abs(b.y0 - F.z0) < 0.03) { add(G.unitBox, along(b, 0, b.y0 + 0.05, b.along, 0.1, b.thick + 0.024), mats.skirt, b.fi, false); shadeStrip(b, b.y0 + 0.1, true, b.fi); }
        if (Math.abs(b.y1 - (F.z0 + F.h)) < 0.03) { add(G.unitBox, along(b, 0, b.y1 - 0.025, b.along, 0.05, b.thick + 0.012), mats.cornice, b.fi, false); shadeStrip(b, b.y1 - 0.05, false, b.fi); }
      }
    }
    for (const sl of model.slabs) {
      const sh = new THREE.Shape(); sl.poly.forEach(([x, y], k) => (k ? sh.lineTo(x - cx, y - cy) : sh.moveTo(x - cx, y - cy)));
      const g = own(new THREE.ExtrudeGeometry(sh, { depth: sl.thick, bevelEnabled: false })); g.rotateX(Math.PI / 2);
      let mat = mats[sl.kind]; const hc = heat && sl.kind === 'floor' ? heat.get(sl.fi + ':' + sl.room) : null;
      if (hc != null) mat = own(new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(hc, 0.62, 0.5) }));
      add(g, M(0, sl.yTop, 0, 0, 1, 1, 1), mat, sl.fi, sl.fi > 0 || sl.kind === 'roof', sl.kind === 'roof');
      if (sl.kind === 'floor' || sl.kind === 'terrace' || sl.kind === 'roof') {
        // a ceiling under it, a little lighter than the walls (for the room below; a roof's for its own floor)
        if (sl.fi > 0 || sl.kind === 'roof') { const c = own(new THREE.ShapeGeometry(sh)); c.rotateX(Math.PI / 2); add(c, M(0, sl.yTop - sl.thick - 0.002, 0, 0, 1, 1, 1), mats.ceil, sl.kind === 'roof' ? sl.fi : sl.fi - 1, false, sl.kind === 'roof'); }
        // the slab's edge seen from outside: a band 2.5 cm proud of the wall face where no room of this floor goes on
        const rooms = p.floors[sl.fi].rooms.filter((r) => r.type !== 'shaft' && r.type !== 'void');
        sl.poly.forEach((a, k) => {
          const b2 = sl.poly[(k + 1) % sl.poly.length]; const L = Math.hypot(b2[0] - a[0], b2[1] - a[1]); if (L < 0.1) return; const ux = (b2[0] - a[0]) / L, uy = (b2[1] - a[1]) / L;
          const mx = (a[0] + b2[0]) / 2, my = (a[1] + b2[1]) / 2; let nx = uy, ny = -ux; if (rooms.some((r) => inPolyV(r.poly, mx + nx * 0.05, my + ny * 0.05))) { nx = -nx; ny = -ny; }
          if (rooms.some((r) => inPolyV(r.poly, mx + nx * 0.35, my + ny * 0.35))) return; // inside the house there
          const off = (sl.kind === 'terrace' ? 0 : s.q.tExt / 2) + 0.0125; const box = { at: [mx + nx * off, my + ny * off], rot: Math.atan2(uy, ux) };
          add(G.unitBox, along(box, 0, sl.yTop - sl.thick / 2, L + (sl.kind === 'terrace' ? 0 : s.q.tExt), sl.thick, 0.025), mats.edge, sl.fi, false, sl.kind === 'roof');
          if (sl.fi === 0 && sl.kind === 'floor') shadeStrip({ ...box, along: L + s.q.tExt, thick: 0.03 }, 0, true, 0); // where the house meets the ground
        });
      }
    }
    for (const d of model.doors) {
      const piv = M(d.hinge[0] - cx, d.y0 + d.h / 2, d.hinge[1] - cy, -d.ang, 1, 1, 1); const leaf = piv.multiply(M(d.w / 2, 0, 0, 0, d.w, d.h, 0.05));
      add(G.unitBox, leaf, mats.door, d.fi, true);
    }
    for (const c of model.columns) add(G.unitCyl, M(c.at[0] - cx, (c.y0 + c.y1) / 2, c.at[1] - cy, 0, c.r, c.y1 - c.y0, c.r), mats.step, c.fi, true);
    if (st.neigh) neighbours(p, cx, cy, put, M);
    street(p, cx, cy, put, M);
    if (st.plants) for (const q of model.plants) { // plain shapes: a trunk and a round crown, or a round shrub
      if (q.kind === 'tree') { add(G.unitCyl, M(q.at[0] - cx, q.y0 + (q.h - q.r) / 2, q.at[1] - cy, 0, 0.12, q.h - q.r, 0.12), mats.trunk, 0, true); add(G.unitBall, M(q.at[0] - cx, q.y0 + q.h - q.r, q.at[1] - cy, q.at[0], q.r, q.r * 1.1, q.r), mats.leaf, 0, true); }
      else add(G.unitBall, M(q.at[0] - cx, q.y0 + q.h / 2, q.at[1] - cy, q.at[1], q.r, q.h / 2, q.r), mats.leaf, 0, true);
    }

    for (const g of groups.values()) {
      const geo = own(merged(THREE, g.parts)); const m = new THREE.Mesh(geo, g.mat); m.castShadow = g.cast; m.receiveShadow = g.recv; group.add(m);
    }
    if (W.on) { W.world = walkWorld(model, p.assumptions); W.list = jumpList(p, model, W.world); }
    if (!cam.user) resetView();
    placeSun(); size(); notes(p, upTo); shadowsAgain(); draw();
  }
  /** One geometry from many: each part's triangles moved by its matrix (normals too), positions and normals joined. */
  function merged(THREE, parts) {
    let n = 0; const done = parts.map(([g, m]) => { const c = (g.index ? g.toNonIndexed() : g.clone()); c.applyMatrix4(m); n += c.attributes.position.count; return c; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const c of done) { pos.set(c.attributes.position.array, o * 3); nor.set(c.attributes.normal.array, o * 3); if (c.attributes.uv) uv.set(c.attributes.uv.array, o * 2); o += c.attributes.position.count; c.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeBoundingSphere(); return g;
  }

  function heatColours(p) {
    const C = R.cooling(); const m = new Map();
    for (const u of C.units) {
      const wm2 = u.areaM2 > 0 ? u.peak.value / u.areaM2 : 0; const k = Math.min(1, Math.max(0, (wm2 - HEAT_LO) / (HEAT_HI - HEAT_LO)));
      const fl = p.floors[u.fi]; for (const r of fl.rooms) if (groupId(fl, r) === u.id) m.set(u.fi + ':' + r.id, (120 - 120 * k) / 360);
    }
    return m;
  }
  function neighbours(p, cx, cy, put, M) {
    const { mats } = G; const all = p.floors.flatMap((f) => f.rooms.flatMap((r) => r.poly)); const xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
    const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys); const NH = model.top + 0.5, T = 7;
    const blk = (w, h, d, x, y, z, mat, cast = true) => put(G.unitBox, M(x - cx, y, z - cy, 0, w, h, d), mat, cast, true);
    const P = new Set(p.party || []);
    if (P.has('W')) blk(T, NH, Y1 - Y0, X0 - T / 2 - 0.03, NH / 2, (Y0 + Y1) / 2, mats.neigh); if (P.has('E')) blk(T, NH, Y1 - Y0, X1 + T / 2 + 0.03, NH / 2, (Y0 + Y1) / 2, mats.neigh);
    if (P.has('N')) blk(X1 - X0, NH, T, (X0 + X1) / 2, NH / 2, Y0 - T / 2 - 0.03, mats.neigh); if (P.has('S')) blk(X1 - X0, NH, T, (X0 + X1) / 2, NH / 2, Y1 + T / 2 + 0.03, mats.neigh);
  }
  /** The street on the plot's street side (the project's street, else south): a 2 m pavement on a 15 cm kerb, then a 7 m
   *  road; drawn as a setting, not measured. */
  function street(p, cx, cy, put, M) {
    const { mats } = G; const all = p.floors.flatMap((f) => f.rooms.flatMap((r) => r.poly)); if (!all.length) return; const xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
    const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys); const f = p.street || 'S'; const span = Math.max(X1 - X0, Y1 - Y0) + 120;
    const ns = f === 'S' || f === 'N'; const e = f === 'S' ? Y1 : f === 'N' ? Y0 : f === 'E' ? X1 : X0, d = f === 'S' || f === 'E' ? 1 : -1;
    const blk = (across, w, h, mat) => { const c = e + d * across; put(G.unitBox, ns ? M((X0 + X1) / 2 - cx, h / 2, c - cy, 0, span, h, w) : M(c - cx, h / 2, (Y0 + Y1) / 2 - cy, 0, w, h, span), mat, false, true); };
    blk(1.0, 2.0, 0.15, mats.pave); blk(2.075, 0.15, 0.17, mats.kerb); blk(5.65, 7, 0.02, mats.road);
  }

  const inPolyV = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  // ------------------------------------------------------------------ sun (one function with the calculations)
  function sunNow() { const s = R.settings; return sunVector(s.city, store.get().orientation?.north || 0, st.month, Math.min(st.day, DAYS[st.month - 1]), st.hour); }
  function placeSun() {
    const v = sunNow(); const D0 = 160, Rr = Math.max(16, model.size * 0.85 + 10); const sc = G.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 1; sc.far = 400; sc.updateProjectionMatrix();
    G.sun.target.position.set(0, 0, 0); G.sun.target.updateMatrixWorld();
    G.sun.position.set(v.x * D0, v.y * D0, v.z * D0); G.sun.intensity = v.up ? 0.8 * Math.min(1, v.y * 2.5 + 0.2) : 0; G.hemi.intensity = v.up ? 0.45 : 0.22;
    if (W.on) { G.hemi.intensity = 0.87; G.sun.intensity *= 0.55; } // walking: the sky barely reaches inside, so a soft even fill and a gentler sun
    const date = `${st.day} ${t('pv.mon.' + st.month)}`; const time = hm(st.hour);
    $('.v3d-sunline').textContent = v.up ? t('v3d.sun', { date, time, alt: Math.round(v.alt), az: Math.round(v.az), dir: t('sun.dir.' + DIRS[Math.round(v.az / 45) % 8]) }) : t('v3d.night', { date, time });
    $('.v3d-hm').textContent = time; shadowsAgain();
    return v;
  }

  const cityName = (id) => { try { return t('site.city.' + id); } catch { return id; } };
  function notes(p, upTo) {
    const s = R.settings;
    $('.v3d-sum').textContent = t('v3d.summary', { floors: p.floors.length, wallH: p.wallH, slab: s.slabT, top: Math.round(model.top * 100) / 100 });
    const peak = peakTime();
    const parts = [t('v3d.sunSource', { city: cityName(s.cityId) }), t('v3d.hiddenRoof')];
    for (const w of s.warnings.filter((x) => x.key === 'results.defaultCity')) parts.unshift(t(w.key, w.params));
    if (peak) {
      const night = !sunVector(s.city, p.orientation?.north || 0, peak.m, 21, peak.h).up;
      parts.push(t(night ? 'v3d.peakNight' : 'v3d.peakNote', { date: `21 ${t('pv.mon.' + peak.m)}`, time: hm(peak.h) }));
    }
    if (st.heat) parts.push(t('v3d.heatLegend', { lo: HEAT_LO, hi: HEAT_HI }));
    if (st.neigh) parts.push(t('v3d.neighNote'));
    if (W.on) parts.push(t('v3d.walk.note'));
    if (model.warnings.length) parts.push(t('v3d.skipped', { n: model.warnings.length }));
    $('.v3d-notes').innerHTML = parts.map((x) => `<p>${esc(x)}</p>`).join('');
    const sel = $('[data-k=upTo]'); sel.innerHTML = `<option value="-1">${esc(t('v3d.floorsAll'))}</option>` + p.floors.map((f, i) => (i < p.floors.length - 1 ? `<option value="${i}">${esc(t('v3d.upTo', { name: f.name || String(i + 1) }))}</option>` : '')).join('');
    sel.value = String(st.upTo < 0 || st.upTo >= p.floors.length - 1 ? -1 : upTo);
  }
  /** Month and time of the cooling peak of most rooms (A samples each hour at minute 32; shown as h:30). */
  function peakTime() {
    const C = R.cooling(); const n = new Map(); for (const u of C.units) { const k = u.peakMonth + ':' + u.peakHour; n.set(k, (n.get(k) || 0) + 1); }
    let best = null, bn = 0; for (const [k, c] of n) if (c > bn) { bn = c; best = k; }
    if (!best) return null; const [m, h] = best.split(':').map(Number); return { m, h: h + 0.5 };
  }

  function syncInputs() {
    $('[data-k=month]').value = String(st.month); $('[data-k=day]').value = String(st.day); $('[data-k=hour]').value = String(st.hour);
    $('[data-k=roof]').checked = st.roof; $('[data-k=heat]').checked = st.heat; $('[data-k=neigh]').checked = st.neigh; $('[data-k=plants]').checked = st.plants;
  }
  el.querySelector('.v3d-bar').addEventListener('input', (e) => {
    const k = e.target.dataset.k; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value);
    if (k === 'day' && !(v >= 1 && v <= 31)) return;
    st[k] = v; if (!G || !model) return;
    if (k === 'month' || k === 'day' || k === 'hour') { placeSun(); draw(); } else build();
  });
  el.querySelector('.v3d-walkbar').addEventListener('input', (e) => {
    const k = e.target.dataset.k; if (k === 'jump') { jumpTo(e.target.value); G.canvas.focus(); }
    if (k === 'fps') { W.fps.show = e.target.checked; const b = stage.querySelector('.v3d-fps'); b.hidden = !W.fps.show; b.textContent = W.fps.value ? t('v3d.walk.fpsNow', { n: W.fps.value }) : t('v3d.walk.still'); }
  });
  el.querySelector('.v3d-walkbar').addEventListener('click', (e) => { if (e.target.closest('[data-act=out]')) walkOut(); });
  el.querySelector('.v3d-bar').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act; if (!a || !G) return;
    if (a === 'reset') { resetView(); draw(); }
    if (a === 'walk') walkIn();
    if (a === 'peak') { const pk = peakTime(); if (pk) { st.month = pk.m; st.day = 21; st.hour = pk.h; syncInputs(); placeSun(); draw(); } }
    if (a === 'png') {
      placeCamera(); G.renderer.render(G.scene, G.camera); // render now: the drawing buffer is read in the same task
      const url = G.canvas.toDataURL('image/png'); const name = ((store.get().meta?.name || 'home-plan').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'home-plan') + '-3d.png';
      const link = document.createElement('a'); link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
    }
  });

  // the sky and the ground are look A's own in every skin and theme: a daytime picture stays light in dark mode too
  function setBg() {
    if (!G) return; const h = '#' + COL.sky.toString(16).padStart(6, '0'); if (G.ground) G.ground.material.color.set(COL.ground);
    // the sky: the look's background colour at the horizon, a little blue toward the top
    const c = document.createElement('canvas'); c.width = 2; c.height = 256; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256);
    const z = new G.THREE.Color(COL.zenith).lerp(new G.THREE.Color(h), 0.35); g.addColorStop(0, '#' + z.getHexString()); g.addColorStop(0.55, h); g.addColorStop(1, h); x.fillStyle = g; x.fillRect(0, 0, 2, 256);
    if (G.scene.background && G.scene.background.isTexture) G.scene.background.dispose(); const tex = new G.THREE.CanvasTexture(c); tex.colorSpace = G.THREE.SRGBColorSpace; G.scene.background = tex; G.scene.fog.color.set(h);
  }
  const lookWatch = new MutationObserver(() => { if (G && visible) { setBg(); draw(); } });
  lookWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-skin', 'data-theme'] });
  if (ctx.signal) ctx.signal.addEventListener('abort', () => lookWatch.disconnect());
  async function show() {
    visible = true; if (failed) return;
    try {
      if (!three) { three = await loadThree(); init(three); }
    } catch (e) {
      failed = e; stage.innerHTML = `<p class="v3d-msg bad">${esc(e.webgl ? t('v3d.noWebgl') : t('v3d.loadFailed', { reason: e.message }))}</p>`; return;
    }
    setBg();
    const p = store.get();
    if (!p.floors.some((f) => f.rooms.length)) { if (W.on) walkOut(); clear(); model = null; $('.v3d-sum').textContent = ''; $('.v3d-notes').innerHTML = `<p>${esc(t('v3d.empty'))}</p>`; draw(); return; }
    if (st.month == null) { // start at the cooling peak of most rooms; if that is after sunset, at 15:00 that day (said in the notes)
      R = getResults(p); const pk = peakTime() || { m: 7, h: 15 }; st.month = pk.m; st.hour = pk.h;
      if (!sunVector(R.settings.city, p.orientation?.north || 0, pk.m, 21, pk.h).up) st.hour = 15;
      syncInputs();
    }
    if (builtFor !== p) { builtFor = p; build(); if (W.on) { fillJump(); where(); } } else { size(); draw(); }
  }
  store.subscribe(() => { if (visible && G) show(); });
  const api = {
    show, hide() { visible = false; cancelAnimationFrame(raf); W.keys.clear(); W.joy = null; },
    /** for tests: the unit vector from the house toward the light, the model and the sun vector of the current inputs;
     *  meshes / hidden count the pieces drawn (boxes, slabs, door leaves), merged into fewer meshes */
    debug: () => (G && model ? { light: (() => { const p = G.sun.position, q = G.sun.target.position; const d = [p.x - q.x, p.y - q.y, p.z - q.z]; const L = Math.hypot(...d); return d.map((x) => x / L); })(), sun: sunNow(), state: { ...st }, meshes: pieces, hidden: hiddenPieces, drawn: G.group.children.length, cam: { ...cam }, top: model.top, city: R.settings.city, north: store.get().orientation?.north || 0, walk: { on: W.on, x: W.x, y: W.y, feet: W.feet, yaw: W.yaw, pitch: W.pitch, frames: W.frames, fps: W.fps.value, list: W.list.map((j) => ({ fi: j.fi, room: j.room, x: j.x, y: j.y, feet: j.feet })) } } : null),
  };
  ctx.view3d = api;
  return api;
}
