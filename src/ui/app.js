// App shell: top bar (file, undo/redo, save status), tabs, and the views. Entry point of both outputs.
// View contract: each view module exports mount(el, ctx) → { show?(ctx), hide?(), api? }.
//   ctx = { store, t(key, params), lang, toast(text, kind), showTab(name), editor (the plan editor's api, see
//           src/ui/editor/index.js), newProject(), openProjectText(text, name), saveProjectFile() }
import { createStore } from '../app/store.js';
import { createAutosave, downloadText, pickFile } from '../app/persist.js';
import { importPlan } from '../core/model/import.js';
import { newProject } from '../core/model/ops.js';
import { stampForSave, migrate, OLDER_CALC } from '../core/model/migrate.js';
import { APP_VERSION, CALC_VERSION } from '../core/version.js';
import { t as tr } from '../i18n/index.js';
import * as Editor from './editor/index.js';
import { mount as mountSite, askInline } from './views/site.js'; // mount only: a whole-module import would keep the switched-off
// plan drawing in the release page (src/app/features.js)
import * as FileView from './views/file.js';
import * as Results from './views/results.js';
import * as View3d from './view3d/index.js';
import { mount as mountSimple } from './views/simple.js';
import { createLook, SKINS, THEMES } from './theme/look.js';
import { icon } from './theme/icons.js';
import { watchUpdates } from './update.js';
import { GENERATOR } from '../app/features.js';

// Language: Arabic (right to left) or English (left to right). Kept in this browser (localStorage) when it can be;
// the project file does not carry it. Switching rebuilds the views in the new language; the project, undo history
// and autosave are the same objects before and after.
export const LANGS = ['ar', 'en'];
const LANG_KEY = 'hp.lang';
function readLang() { try { const v = localStorage.getItem(LANG_KEY); return LANGS.includes(v) ? v : 'ar'; } catch { return 'ar'; } }
// Words put into a sentence (room and floor names the user typed, in either language) are bidi-isolated (FSI…PDI), so
// an Arabic name inside an English sentence, or an English name inside an Arabic one, keeps its own order.
const iso = (v) => (typeof v === 'string' && /\p{L}/u.test(v) ? '\u2068' + v + '\u2069' : Array.isArray(v) ? v.map(iso) : v);
const isoParams = (p) => (p && typeof p === 'object' ? Object.fromEntries(Object.entries(p).map(([k, v]) => [k, iso(v)])) : p);
function keepLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch { /* private window or file: the switch still works for this visit */ } }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hhmm = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const TABS = [['start', { mount: mountSimple }], ['plan', Editor], ['site', { mount: mountSite }], ['file', FileView], ['results', Results], ['view3d', View3d]];
// Simple mode (a home owner): the start screen (with the plan drawing switched off, src/app/features.js: plot and city,
// then a plan from a photo, by hand or from a file; with it on: the three questions), the plan and the 3D view. Engineer mode: every tab. Switching only
// shows and hides tabs; the project is the same. Kept in this browser like the language. A first visit opens in simple
// mode, on the start screen in the D2 look (the product identity, Phase 4b design decision).
export const MODES = { simple: ['start', 'plan', 'view3d'], engineer: ['plan', 'site', 'file', 'results', 'view3d'] };
const MODE_KEY = 'hp.mode';
function readMode() { try { const v = localStorage.getItem(MODE_KEY); return v in MODES ? v : 'simple'; } catch { return 'simple'; } }
function keepMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch { /* the switch still works for this visit */ } }

export function start(root = document.body) {
  let lang = readLang(); let t = (key, params) => tr({ key, params: isoParams(params) }, lang);
  const store = createStore(newProject({ name: t('app.defaultName'), floorName: t('app.defaultFloor') }));
  const autosave = createAutosave(store);
  let ctx = null, life = null, mode = readMode(), current = MODES[mode][0], onLang = () => {};
  const look = createLook({ mode: () => mode }); look.apply();
  // leaving with changes not in a file asks first, except a reload for an update when the autosave holds the work
  let updating = false;
  window.addEventListener('beforeunload', (e) => { autosave.flush(); if (!updating && store.status().unsavedToFile && store.status().version > 0) { e.preventDefault(); e.returnValue = ''; } });

  function render() {
    t = (key, params) => tr({ key, params: isoParams(params) }, lang);
    if (life) life.abort(); life = new AbortController(); const signal = life.signal;
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('app.title');
    // the views see the same store, but their subscriptions end when the views are rebuilt
    const viewStore = { ...store, subscribe(f) { const u = store.subscribe(f); signal.addEventListener('abort', u); return u; } };
    const ib = (id, ic, label, extra = '') => `<button id="${id}" type="button" class="ib" aria-label="${esc(label)}" title="${esc(label)}"${extra}>${icon(ic)}</button>`;
    root.innerHTML = `
    <header class="topbar" role="banner">
      <div class="tb-cell tb-brand"><span class="tb-mark">${icon('plan')}</span><span class="tb-name"><h1 class="brand">${esc(t('app.title'))}</h1><small id="tb-project" class="tb-sub"></small></span><span class="ver">v3</span></div>
      <nav class="tabs tb-cell" role="tablist" aria-label="${esc(t('app.tabs'))}">${TABS.map(([k]) => `<button role="tab" id="tab-${k}" aria-controls="view-${k}" aria-selected="false" data-tab="${k}" ${MODES[mode].includes(k) ? '' : 'hidden'}>${esc(t('app.tab.' + k))}</button>`).join('')}</nav>
      <div class="tb-cell tb-status status" aria-live="polite"><span class="tb-dot" aria-hidden="true"></span><span class="tb-st"><span id="save-state"></span><small id="autosave-state"></small></span></div>
      <div class="tb-cell tb-file actions">
        ${ib('btn-undo', 'undo', t('app.undo'), ' aria-keyshortcuts="Control+Z"')}${ib('btn-redo', 'redo', t('app.redo'), ' aria-keyshortcuts="Control+Y"')}
        ${ib('btn-new', 'new', t('app.new'))}${ib('btn-open', 'open', t('app.open'))}
        <button id="btn-save" type="button" class="primary" aria-keyshortcuts="Control+S">${icon('save')}<span>${esc(t('app.save'))}</span></button>
      </div>
      <div class="tb-cell tb-prefs">
        <div class="seg modes" role="group" aria-label="${esc(t('app.mode'))}">${Object.keys(MODES).map((m) => `<button type="button" data-mode="${m}" aria-pressed="${m === mode}">${esc(t('app.mode.' + m))}</button>`).join('')}</div>
        ${ib('btn-look', 'look', t('app.look'), ' aria-haspopup="true" aria-expanded="false" aria-controls="look-pop"')}
        <button id="btn-lang" type="button" class="ib ib-text" lang="${lang === 'ar' ? 'en' : 'ar'}" aria-label="${esc(t('app.langSwitch'))}">${esc(t('app.langOther'))}</button>
        <div id="look-pop" class="look-pop" role="group" aria-label="${esc(t('app.look'))}" hidden>
          <fieldset><legend>${esc(t('app.look.skin'))}</legend>${SKINS.map((s) => `<label class="look-opt"><input type="radio" name="hp-skin" value="${s}"> <span><b>${esc(t('app.look.' + s))}</b><small>${esc(t('app.look.' + s + 'Note'))}</small></span></label>`).join('')}</fieldset>
          <fieldset><legend>${esc(t('app.look.theme'))}</legend><div class="seg">${THEMES.map((v) => `<label class="seg-opt"><input type="radio" name="hp-theme" value="${v}"> <span>${esc(t('app.look.' + v))}</span></label>`).join('')}</div></fieldset>
        </div>
      </div>
    </header>
    <div id="new-ask" class="app-ask"></div>
    <main>${TABS.map(([k]) => `<section class="view" id="view-${k}" role="tabpanel" aria-labelledby="tab-${k}" hidden></section>`).join('')}</main>
    <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
    <footer class="foot">${esc(t('app.footer', { app: APP_VERSION, calc: CALC_VERSION }))}</footer>`;
    const $ = (id) => root.querySelector('#' + id);

    let toastTimer = null;
    const toast = (text, kind = 'info') => { const el = $('toast'); el.textContent = text; el.className = 'toast ' + kind; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 5000); };

    const views = {};
    ctx = {
      store: viewStore, t, lang, signal, toast, editor: null,
      /** Switch the whole app to another language (rebuilds the views; the project and undo history stay). */
      mode: () => mode,
      /** Simple or engineer mode: shows the tabs of that mode (the project does not change). */
      setMode(m) {
        if (!(m in MODES) || m === mode) return; mode = m; keepMode(m);
        root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
        for (const [k] of TABS) $('tab-' + k).hidden = !MODES[m].includes(k);
        root.dataset.mode = m; look.apply(); if (look.suggestHint()) toast(t('app.look.hint'));
        ctx.showTab(m === 'simple' || !MODES[m].includes(current) ? MODES[m][0] : current); // simple mode opens on its questions
      },
      setLang(l) { if (!LANGS.includes(l) || l === lang) return; lang = l; keepLang(l); const tab = current; render(); ctx.showTab(tab); onLang(); },
      showTab(name) {
        if (!views[name]) return; if (!MODES[mode].includes(name)) name = MODES[mode][0];
        if (views[current] && views[current].hide) views[current].hide();
        for (const [k] of TABS) { $('view-' + k).hidden = k !== name; $('tab-' + k).setAttribute('aria-selected', String(k === name)); }
        current = name; if (views[name].show) views[name].show(ctx);
        root.dataset.view = name;
        if (ctx.fitStatus) ctx.fitStatus(); // the selected tab's label (bold) changes the width left for the save status
      },
      newProject() { store.replace(newProject({ name: t('app.defaultName'), floorName: t('app.defaultFloor') }), 'new'); if (ctx.editor) ctx.editor.setFloor(0); toast(t('app.confirmNew')); },
      /** Open any plan text (v4 project file, A or B file, Claude's JSON). Returns importPlan's result. */
      openProjectText(text, name = '') {
        const res = importPlan(text);
        if (res.error) { toast(t('app.openFailed', { reason: res.error + (res.errors ? ' — ' + res.errors.slice(0, 3).join('; ') : '') }), 'bad'); return res; }
        const r = store.replace(res.project, 'open');
        if (!r.ok) { toast(t('app.openFailed', { reason: (r.errors || []).slice(0, 3).join('; ') }), 'bad'); return { error: 'invalid', errors: r.errors }; }
        if (ctx.editor) ctx.editor.setFloor(0);
        if (res.report.format === 'v4') store.markSavedToFile(new Date()); // it came from a file: nothing unsaved yet
        toast(t('app.opened', { name: name || res.report.format })); return res;
      },
      saveProjectFile() {
        const p = stampForSave(store.get()); const base = (p.meta.name || 'home-plan').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'home-plan';
        downloadText(`${base}.home-plan.json`, JSON.stringify(p, null, 1)); store.markSavedToFile(new Date());
      },
    };
    for (const [k, mod] of TABS) { views[k] = mod.mount($('view-' + k), ctx) || {}; if (k === 'plan') ctx.editor = views[k].api || null; }

    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => ctx.showTab(b.dataset.tab)));
    root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => ctx.setMode(b.dataset.mode)));
    root.querySelector('.tabs').addEventListener('keydown', (e) => { // arrow keys move between tabs (WAI-ARIA tabs)
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const ks = MODES[mode]; const i = ks.indexOf(current);
      const step = (e.key === 'ArrowLeft') === (document.dir === 'rtl' || root.closest('[dir=rtl]') != null) ? 1 : -1; const n = ks[(i + step + ks.length) % ks.length];
      ctx.showTab(n); $('tab-' + n).focus(); e.preventDefault();
    });
    // a project with rooms is replaced only after a question in the page: the undo history does not survive a reload,
    // and the autosave keeps only the current project, so a wrong click then a reload would lose the plan
    $('btn-new').addEventListener('click', () => {
      const p = store.get(); const rooms = p.floors.reduce((s, F) => s + F.rooms.filter((r) => r.partOf == null).length, 0);
      if (!rooms) { ctx.newProject(); return; }
      askInline($('new-ask'), { text: t('app.new.ask', { name: p.meta.name || '', rooms }), ok: t('app.new.ok'), cancel: t('app.new.cancel'),
        onOk: () => ctx.newProject(), onCancel: () => $('btn-new').focus() });
    });
    $('btn-open').addEventListener('click', async () => { const f = await pickFile('.json,application/json'); if (f) ctx.openProjectText(f.data, f.name); });
    $('btn-save').addEventListener('click', () => ctx.saveProjectFile());
    $('btn-undo').addEventListener('click', () => store.undo());
    $('btn-redo').addEventListener('click', () => store.redo());
    // look: skin and theme (kept in this browser); the menu is in the page, closed by Escape or a click elsewhere
    const pop = $('look-pop'); const lookBtn = $('btn-look');
    const syncLook = () => { for (const i of pop.querySelectorAll('input[name=hp-skin]')) i.checked = i.value === look.skin(); for (const i of pop.querySelectorAll('input[name=hp-theme]')) i.checked = i.value === look.themeChoice(); };
    const closeLook = (focus) => { if (pop.hidden) return; pop.hidden = true; lookBtn.setAttribute('aria-expanded', 'false'); if (focus) lookBtn.focus(); };
    lookBtn.addEventListener('click', () => { const open = pop.hidden; pop.hidden = !open; lookBtn.setAttribute('aria-expanded', String(open)); if (open) { syncLook(); (pop.querySelector('input:checked') || pop.querySelector('input')).focus(); } });
    pop.addEventListener('change', (e) => { if (e.target.name === 'hp-skin') look.setSkin(e.target.value); else if (e.target.name === 'hp-theme') look.setTheme(e.target.value); syncLook(); });
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeLook(true); e.stopPropagation(); } });
    document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !pop.contains(e.target) && !lookBtn.contains(e.target)) closeLook(false); }, { signal });
    $('btn-lang').addEventListener('click', () => { ctx.setLang(lang === 'ar' ? 'en' : 'ar'); const b = root.querySelector('#btn-lang'); if (b) b.focus(); });
    document.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { store.undo(); e.preventDefault(); }
      else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { store.redo(); e.preventDefault(); }
      else if ((e.ctrlKey || e.metaKey) && k === 's') { ctx.saveProjectFile(); e.preventDefault(); }
    }, { signal });

    // save state: the full sentence when it fits, else a short form that still says the same thing (never cut off);
    // the full sentence is always the tooltip
    const status = { save: ['', ''], auto: ['', ''] };
    const fitText = (cell) => {
      cell.style.minWidth = '';
      for (const [id, k] of [['save-state', 'save'], ['autosave-state', 'auto']]) { const e = $(id); e.textContent = status[k][0]; e.title = status[k][0]; }
      const over = () => ['save-state', 'autosave-state'].some((id) => $(id).scrollWidth > $(id).clientWidth + 1);
      if (over()) { $('save-state').textContent = status.save[1]; $('autosave-state').textContent = status.auto[1]; }
      // still too long: widen the cell by exactly what is missing (measured, not guessed: the dot and padding differ by look)
      if (over()) { const miss = Math.max(...['save-state', 'autosave-state'].map((id) => $(id).scrollWidth - $(id).clientWidth)); cell.style.minWidth = Math.ceil(cell.getBoundingClientRect().width + miss + 2) + 'px'; }
    };
    // the top bar on one row while its cells fit the window; else the section tabs go to a row of their own (how much
    // room the cells need depends on the look, the language, the mode and the project, so it is measured, not guessed)
    const fitStatus = () => {
      const cell = $('save-state').closest('.tb-status'); const bar = cell.closest('.topbar');
      bar.classList.remove('tb-wrap'); fitText(cell);
      if (bar.scrollWidth > bar.clientWidth + 1) { bar.classList.add('tb-wrap'); fitText(cell); }
    };
    const paint = () => {
      // where the work is (Phase 6): 'file' (every change is in the saved file), 'browser' (the latest changes are only
      // in this browser's autosave), 'none' (autosave unavailable and changes not in a file)
      const st = store.status(); const tm = st.lastSavedToFile ? hhmm(st.lastSavedToFile) : null;
      const where = !st.unsavedToFile ? 'file' : autosave.available() ? 'browser' : 'none';
      const last = tm ? t('app.savedAt', { time: tm }) : t('app.neverSaved');
      status.save = where === 'file' ? [t('app.savedAt', { time: tm }), t('app.short.savedAt', { time: tm })]
        : where === 'browser' ? [t('app.onlyBrowser') + ' · ' + last, t('app.short.onlyBrowser')]
          : [t('app.nowhere') + ' · ' + last, t('app.short.nowhere')];
      root.dataset.save = where;
      status.auto = autosave.available() ? [t('app.autosaveOn'), t('app.short.autosaveOn')] : [t('app.autosaveOff'), t('app.short.autosaveOff')];
      $('save-state').className = st.unsavedToFile ? 'dirty' : 'clean';
      $('btn-undo').disabled = !store.canUndo(); $('btn-redo').disabled = !store.canRedo();
      $('save-state').closest('.tb-status').classList.toggle('is-dirty', st.unsavedToFile);
      const p = store.get(); const s = p.site || {};
      $('tb-project').textContent = (p.meta.name || '') + (s.W > 0 && s.D > 0 ? ` · ${s.W} × ${s.D} ${t('app.m')}` : '');
      fitStatus();
    };
    window.addEventListener('resize', fitStatus, { signal }); ctx.fitStatus = fitStatus;
    viewStore.subscribe(paint); paint();
    ctx.paint = paint;
  }
  render();

  // restore the last autosave (browser copy) if there is one
  autosave.load().then((saved) => {
    if (!saved || !saved.project) { ctx.paint(); return; }
    const m = migrate(saved.project); // same upgrades as an opened file (schema, renamed keys)
    // results made by another calculation version: say so (the results view shows it while this project is open)
    const from = saved.calc || (m.project && m.project.meta && m.project.meta.calcVersion) || OLDER_CALC;
    if (!m.error && from !== CALC_VERSION) m.project = { ...m.project, meta: { ...m.project.meta, calcVersion: from } };
    const r = m.error ? { ok: false } : store.replace(m.project, 'restore');
    if (r.ok) { if (ctx.editor) ctx.editor.setFloor(0); ctx.toast(t('app.restored', { time: hhmm(new Date(saved.savedAt)) })); }
    ctx.paint();
  });
  root.dataset.mode = mode; ctx.showTab(current);
  if (look.suggestHint()) ctx.toast(ctx.t('app.look.hint'));
  // web app only: offline files and the update prompt (src/ui/update.js); nothing in the single file
  const updates = watchUpdates({ t: () => ctx.t, toast: (s) => ctx.toast(s), where: () => root.dataset.save,
    beforeReload: async () => { updating = autosave.available(); await autosave.flush(); } });
  onLang = () => { if (updates) updates.repaint(); };
  window.__hp = { store, look, updates, features: { generator: GENERATOR }, get ctx() { return ctx; } }; // for end-to-end tests and debugging (read-only use)
  return ctx;
}

start(document.getElementById('app'));
