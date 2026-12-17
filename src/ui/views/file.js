// File & import view (Phase 2): paste a plan (Claude's reply, a file of the old tools A or B, or a v3 project) and read
// the import report in words; the "read a plan from a photo" prompt to copy to Claude (no API, no network); save / open
// a project file; the current project as JSON (read only). No alert/confirm/prompt: questions are asked in the page.
import { importPlan } from '../../core/model/import.js';
import { pickFile } from '../../app/persist.js';
import { askInline } from './site.js';
import { mountExports } from './exports.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hasRooms = (p) => p.floors.some((F) => F.rooms.length);

/** Core report notes are English sentences (src/core/model/import*.js); the known ones are shown in the UI language. */
const NOTE_PATTERNS = [
  [/^party sides from site \(B rule w1\): (.*)$/, 'file.note.partyW1', (m) => ({ sides: m[1] })],
  [/^curved stair given as polygon kept as is: (.*)$/, 'file.note.curvedPoly', (m) => ({ room: m[1] })],
  [/^no A or B markers/, 'file.note.common', () => ({})],
  [/^file has markers of both A and B/, 'file.note.both', () => ({})],
  [/^saved by a newer version/, 'file.note.newer', () => ({})],
  [/^saved with calculation version (\S+); this tool uses (\S+),/, 'file.note.calcVersion', (m) => ({ saved: m[1], current: m[2] })],
];

/** Import result → HTML in words. res = importPlan()'s {project, report} or {error, errors}. */
/** The import report. `simple` (the start screen, for the home owner): plain words and rounded numbers, no format
 *  names or markers, no technical notes; the engineer's File tab shows those too. */
/** Floors, rooms, outdoor spaces (an importer's count, yards and terraces apart) and openings of an opened plan. */
export function roomCounts(p, r) {
  const c = { floors: p.floors.length, rooms: p.floors.reduce((s, F) => s + F.rooms.length, 0), openings: p.floors.reduce((s, F) => s + (F.openings || []).length, 0) };
  if (r && r.counts && r.counts.outdoor != null) { c.rooms = r.counts.rooms; c.outdoor = r.counts.outdoor; }
  return c;
}

export function reportHtml(res, t, { simple = false } = {}) {
  const tr = (key, fallback, params) => { try { return t(key, params); } catch (e) { return fallback; } };
  const n2 = (v) => (v == null || v === '' || !Number.isFinite(+v) ? v ?? '' : String(Math.round(+v * 100) / 100));
  if (res.error) {
    const code = /^no-migration-from-/.test(res.error) ? 'no-migration' : res.error;
    return `<div class="hp-badbox"><p><b>${esc(t('file.rep.failed'))}</b> ${esc(tr('file.err.' + code, res.error, { code: res.error }))}</p>` +
      (res.errors && res.errors.length ? `<p>${esc(t('file.rep.reasons', { n: res.errors.length }))}</p><ul class="hp-code">${res.errors.slice(0, 30).map((x) => `<li dir="ltr"><code>${esc(x)}</code></li>`).join('')}</ul>${res.errors.length > 30 ? `<p class="note">${esc(t('file.rep.more', { n: res.errors.length - 30 }))}</p>` : ''}` : '') + '</div>';
  }
  const r = res.report; const p = res.project;
  const counts = roomCounts(p, r);
  let h = '<div class="hp-okbox">';
  if (!simple) h += `<p><b>${esc(t('file.rep.format'))}</b> <span data-format="${esc(r.format)}">${esc(tr('file.fmt.' + r.format, r.format))}</span></p>`;
  h += `<p>${esc(t('file.rep.counts', counts))}</p>`;
  if (p.walls) h += `<p>${esc(t('file.rep.walls', { ext: Math.round(p.walls.ext * 100), int: Math.round(p.walls.int * 100) }))}</p>`;
  else if (r.format !== 'v4') h += `<p class="note">${esc(t('file.rep.noWalls'))}</p>`;
  if (r.facade) h += `<p>${esc(p.meta && p.meta.sheets ? t('file.rep.sheets', { list: p.meta.sheets.map((s) => t('file.sheet.' + s)).join(t('file.list.sep')) }) : t('file.rep.sheets.none'))}</p>`;
  if (r.facade === 'plan-only') h += `<p class="bad">${esc(t('facade.h'))} ${esc(t('facade.note'))}</p>`;
  if (p.meta && p.meta.scale && p.meta.scale.estimated) h += `<p class="bad">${esc(t('file.rep.estimated', { W: n2(p.meta.scale.W), D: n2(p.meta.scale.D), basis: p.meta.scale.basis || '' }))}</p>`;
  const mk = [...(r.markersA || []).map((m) => 'A: ' + m), ...(r.markersB || []).map((m) => 'B: ' + m)];
  if (!simple && mk.length) h += `<p class="note">${esc(t('file.rep.markers'))} <code dir="ltr">${esc(mk.join(', '))}</code></p>`;
  h += '</div>';
  const sz = r.sizes || [];
  if (sz.length) {
    const pct = (x) => { const d = (x.clear - x.written) / x.written * 100; return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(Math.round(d)) + ' %'; };
    h += `<h3>${esc(t('file.rep.sizes'))}</h3><table class="hp-table st-sizes"><thead><tr><th scope="col">${esc(t('file.rep.sizes.room'))}</th><th scope="col">${esc(t('file.rep.sizes.written'))}</th><th scope="col">${esc(t('file.rep.sizes.tool'))}</th><th scope="col">${esc(t('file.rep.sizes.diff'))}</th></tr></thead><tbody>${
      sz.map((x) => `<tr><th scope="row">${esc(x.room)}</th><td>${esc(t('file.rep.sizes.val', { w: n2(x.w), h: n2(x.h), a: (Math.round(x.written * 10) / 10).toFixed(1) }))}</td><td>${esc(t('file.rep.sizes.area', { a: (Math.round(x.clear * 10) / 10).toFixed(1) }))}</td><td>${esc(pct(x))}</td></tr>`).join('')}</tbody></table>`;
  }
  const sk = r.skipped || [];
  h += `<h3>${esc(t('file.rep.skipped', { n: sk.length }))}</h3>`;
  h += sk.length ? `<ul>${sk.map((x) => `<li>${esc(t('file.rep.skipItem', { what: tr('file.what.' + x.what, x.what), floor: x.floor || '', room: x.room || '', type: x.type ? tr('file.optype.' + x.type, x.type) : '', w: n2(x.w ?? ''), reason: tr('file.reason.' + x.reason, x.reason, { wallLen: n2(x.wallLen) }), wallLen: n2(x.wallLen ?? '') }))}</li>`).join('')}</ul>` : `<p class="note">${esc(t('file.rep.none'))}</p>`;
  const ch = r.changes || [];
  h += `<h3>${esc(t('file.rep.changes', { n: ch.length }))}</h3>`;
  h += ch.length ? `<ul>${ch.map((x) => `<li>${esc(tr('file.change.' + x.what, x.what + (x.note ? ': ' + x.note : ''), { ...x, room: x.room || '', type: x.type ? tr('file.optype.' + x.type, x.type) : '', from: n2(x.from), to: n2(x.to), wallLen: n2(x.wallLen), lower: x.dim === 'h' }))}</li>`).join('')}</ul>` : `<p class="note">${esc(t('file.rep.none'))}</p>`;
  if (!simple) {
    const notes = (r.notes || []).map((n) => { for (const [re, key, fn] of NOTE_PATTERNS) { const m = String(n).match(re); if (m) return { text: t(key, fn(m)) }; } return { text: String(n), raw: true }; });
    h += `<h3>${esc(t('file.rep.notes', { n: notes.length }))}</h3>`;
    h += notes.length ? `<ul>${notes.map((x) => `<li${x.raw ? ' dir="auto"' : ''}>${esc(x.text)}</li>`).join('')}</ul>` : `<p class="note">${esc(t('file.rep.none'))}</p>`;
  }
  if (p.meta && p.meta.notes) h += `<p class="note">${esc(t(simple ? 'file.rep.readerNote' : 'file.rep.fileNote'))} <span dir="auto">${esc(p.meta.notes)}</span></p>`;
  return h;
}

/** Shorten long data: URLs (background images) for the read-only JSON view. */
const viewJson = (p) => JSON.stringify(p, (k, v) => (typeof v === 'string' && v.length > 200 && /^data:/.test(v) ? `${v.slice(0, 40)}… (${Math.round(v.length * 0.75 / 1024)} KB)` : v), 1);

export function mount(el, ctx) {
  const { store, t } = ctx; let visible = false;
  el.innerHTML = `<div class="hp-file">
  <section class="hp-card" aria-labelledby="file-h-paste"><h2 id="file-h-paste">${esc(t('file.h.paste'))}</h2>
    <p class="note">${esc(t('file.paste.note'))}</p>
    <label class="hp-block" for="file-paste">${esc(t('file.paste.label'))}</label>
    <textarea id="file-paste" rows="8" dir="ltr" spellcheck="false" placeholder='{"version":3,"floors":[…]}'></textarea>
    <div class="hp-row"><button type="button" class="primary" id="file-import">${esc(t('file.paste.import'))}</button><button type="button" id="file-clear">${esc(t('file.paste.clear'))}</button></div>
    <div id="file-ask" class="hp-slot"></div>
    <div id="file-report" aria-live="polite"></div>
  </section>
  <section class="hp-card" aria-labelledby="file-h-photo"><h2 id="file-h-photo">${esc(t('file.h.photo'))}</h2>
    <ol class="hp-steps"><li>${esc(t('file.photo.s1'))}</li><li>${esc(t('file.photo.s2'))}</li><li>${esc(t('file.photo.s3'))}</li><li>${esc(t('file.photo.s4'))}</li></ol>
    <p class="note">${esc(t('file.photo.note'))}</p>
    <label class="hp-block" for="file-prompt">${esc(t('file.photo.label'))}</label>
    <textarea id="file-prompt" rows="12" readonly></textarea>
    <div class="hp-row"><button type="button" class="primary" id="file-copy">${esc(t('file.photo.copy'))}</button><span id="file-copy-status" class="note" role="status" aria-live="polite"></span></div>
  </section>
  <section class="hp-card" aria-labelledby="file-h-file"><h2 id="file-h-file">${esc(t('file.h.file'))}</h2>
    <p class="note">${esc(t('file.file.note'))}</p>
    <div class="hp-row"><button type="button" class="primary" id="file-save">${esc(t('file.file.save'))}</button><button type="button" id="file-open">${esc(t('file.file.open'))}</button></div>
  </section>
  <div id="file-exports"></div>
  <section class="hp-card" aria-labelledby="file-h-json"><h2 id="file-h-json">${esc(t('file.h.json'))}</h2>
    <p class="note">${esc(t('file.json.note'))}</p>
    <details id="file-json-box"><summary>${esc(t('file.json.show'))}</summary><pre id="file-json" class="hp-json" dir="ltr" tabindex="0" aria-label="${esc(t('file.h.json'))}"></pre></details>
    <div class="hp-row"><button type="button" id="file-download">${esc(t('file.json.download'))}</button></div>
  </section>
</div>`;
  const $ = (id) => el.querySelector('#' + id);
  $('file-prompt').value = t('file.prompt');
  mountExports($('file-exports'), ctx);

  /** Check the text first (a broken file is reported without asking), ask before replacing the project, then open it through the app shell. */
  function openText(text, name, back) {
    const pre = importPlan(text);
    if (pre.error) { $('file-report').innerHTML = reportHtml(pre, t); return; }
    const go = () => {
      const res = ctx.openProjectText(text, name);
      $('file-report').innerHTML = reportHtml(res, t);
      if (!res.error) $('file-report').insertAdjacentHTML('afterbegin', `<p class="hp-done">${esc(t('file.rep.opened'))}</p>`);
      back && back.focus();
    };
    askInline($('file-ask'), { text: t(hasRooms(store.get()) ? 'file.ask.replace' : 'file.ask.replaceEmpty', { name: store.get().meta.name || '' }), ok: t('file.ask.ok'), cancel: t('site.cancel'), onOk: go, onCancel: () => back && back.focus() });
  }
  $('file-import').addEventListener('click', () => {
    const text = $('file-paste').value; if (!text.trim()) { $('file-report').innerHTML = `<p class="bad">${esc(t('file.paste.empty'))}</p>`; $('file-paste').focus(); return; }
    openText(text, t('file.paste.name'), $('file-import'));
  });
  $('file-clear').addEventListener('click', () => { $('file-paste').value = ''; $('file-report').innerHTML = ''; $('file-ask').innerHTML = ''; $('file-paste').focus(); });

  $('file-copy').addEventListener('click', async () => {
    const text = t('file.prompt'); const st = $('file-copy-status');
    const fallback = () => { const ta = $('file-prompt'); ta.focus(); ta.select(); try { ta.setSelectionRange(0, ta.value.length); } catch (e) { /* ignore */ } st.textContent = t('file.photo.manual'); };
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return; }
      await navigator.clipboard.writeText(text); st.textContent = t('file.photo.copied');
    } catch (e) { fallback(); }
  });

  $('file-save').addEventListener('click', () => ctx.saveProjectFile());
  $('file-download').addEventListener('click', () => ctx.saveProjectFile());
  $('file-open').addEventListener('click', async () => { const f = await pickFile('.json,application/json'); if (f) openText(f.data, f.name, $('file-open')); });

  const fillJson = () => { if ($('file-json-box').open) $('file-json').textContent = viewJson(store.get()); };
  $('file-json-box').addEventListener('toggle', fillJson);
  store.subscribe(() => { if (visible) fillJson(); });
  return { show() { visible = true; fillJson(); }, hide() { visible = false; } };
}
