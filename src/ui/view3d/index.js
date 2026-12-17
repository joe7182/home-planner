// 3D tab (Phase 3b; walking inside: Model and drawings, phase 2). The view itself (view.js, three.js meshes, the camera
// and the walk) is its own bundle, loaded with three.js the first time the tab is shown (three-loader.js): the web app's
// first visit downloads neither. This stub hands it the core functions it needs, so their code is in the page once.
import { getResults } from '../../core/results/index.js';
import { sceneModel, sunVector } from '../../core/scene/model3d.js';
import { walkWorld, moveBody, walkStep, jumpList, entrance } from '../../core/scene/walk.js';
import { groupId } from '../../core/geometry/walls.js';
import { DAYS } from '../../core/calc/sunpos.js';
import { val } from '../../core/assumptions/registry.js';
import { loadThree, loadView3d } from './three-loader.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const DEPS = { getResults, sceneModel, sunVector, groupId, DAYS, loadThree, walkWorld, moveBody, walkStep, jumpList, entrance, val };

export function mount(el, ctx) {
  const { t } = ctx; let impl = null, failed = null, visible = false;
  el.innerHTML = `<div class="v3d"><div class="v3d-stage"><p class="v3d-msg note">${esc(t('v3d.loading'))}</p></div></div>`;
  const api = {
    async show() {
      visible = true; if (impl) return impl.show(); if (failed) return;
      try { const M = await loadView3d(); if (!impl) { impl = M.mount(el, ctx, DEPS); ctx.view3d = api; } }
      catch (e) { failed = e; el.querySelector('.v3d-stage').innerHTML = `<p class="v3d-msg bad">${esc(t('v3d.loadFailed', { reason: e.message }))}</p>`; return; }
      if (visible) return impl.show();
    },
    hide() { visible = false; if (impl) impl.hide(); },
    debug: () => (impl ? impl.debug() : null),
  };
  ctx.view3d = api;
  return api;
}
