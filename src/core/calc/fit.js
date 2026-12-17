// The auto layout the app uses (Phase 6b item 2). generatePlan (generator.js) is B's layout, rule for rule; on its own
// it can squeeze a row that does not fit across the plot below the minimum sizes, leave a store without a door, or round
// a room just under its minimum. fitPlan never hands such a plan to the user: it lays out the programme as asked, runs
// the tool's own plan checks on the result, and when anything fails it tries smaller programmes, in a fixed order, until
// one passes every check. Every change from what was asked is said, as a message at the top of the plan's notes.
// When no programme passes, it refuses and says how many bedrooms would fit (or that none would).
//
// What "passes" means: every plan check is 'ok' or 'note' (calc/checks.js, with the site's own minimum sizes), and the
// layout itself reported no squeezed row, no room without a door or a place, and no row too shallow for its stair.
//
// Order of changes (cheapest first; the first programme that passes is kept):
//   1. bedrooms moved between the ground and upper floor, the kitchen moved to the back row (nothing lost, not said)
//   2. fewer en-suite bathrooms (the bedroom shares the bathroom instead)
//   3. optional rooms left out: the laundry, the light well, the separate dining room (merged into the hall), the
//      second majlis, the guest toilet by the entrance, the double-height space over the hall, the upper floor's sitting room
//   4. fewer bedrooms
// Same answers → same plan (no randomness).
//
// Large plots (gen.large): when the plan that passes leaves land unused (a back yard deeper than the service strip, an
// inner garden, or a light well over gen.large.wellMax) on a plot over gen.large.minPlot, the same programme is drawn
// again with site.large (generator.js): rows deeper toward the coverage aim, a shorter light well, rooms grown and rooms
// added. Candidates are tried best first (a light well within its cap before deeper rows, then most rooms added, most growth); the first that passes every check, keeps
// every room asked for and adds no layout warning (a larger room's "oversize" note aside) is kept. When none passes,
// the plan stays as it was and a note says why the land is not used.
import { generatePlan, buildable } from './generator.js';
import { val } from '../assumptions/registry.js';
import { runChecks } from './checks.js';
import { importPlan } from '../model/import.js';

// layout warnings that mean the plan itself is not usable as drawn
const BROKEN = new Set(['gen.warn.rowWidth', 'gen.warn.noDoor', 'gen.warn.noPlace', 'gen.warn.depth', 'gen.warn.depthFor', 'gen.warn.noWindow', 'gen.warn.lowWindows']);
const W = (key, params) => ({ key, params });
const MAX_TRIES = 400, MAX_TOTAL = 3200; // layouts tried per bedroom count / in all before refusing
const clone = (o) => JSON.parse(JSON.stringify(o));

/** Whether a generated plan is good enough: {ok, plan, project?, why: [text]} (why: for tests and debugging). */
export function judge(plan, site, wallH, ov = {}) {
  const why = plan.warn.filter((w) => BROKEN.has(w.key)).map((w) => w.key); if (plan.broken && !why.length) why.push('broken');
  if (why.length) return { ok: false, why };
  const res = importPlan(plan); if (res.error) return { ok: false, why: ['import: ' + res.error] };
  const project = { ...res.project, site: clone(site), wallH };
  if (Object.keys(ov).length) project.assumptions = clone(ov);
  const bad = runChecks(project, { overrides: ov }).filter((r) => r.status === 'warn' || r.status === 'bad');
  return { ok: !bad.length, why: bad.map((r) => `${r.status} ${r.key} ${r.floor}/${r.room}`), project };
}

/** The optional rooms this site asks for, each with how to leave it out (cost = how much the owner loses). */
function optional(s) {
  const out = [];
  if (s.laundry) out.push({ id: 'laundry', cost: 2, apply: (x) => { x.laundry = false; } });
  if (s.open && s.open.kind !== 'none' && s.open.w > 0 && s.open.d > 0) out.push({ id: 'open', cost: 2, apply: (x) => { x.open = { ...x.open, kind: 'none' }; } });
  if (s.pattern === 'gulf') out.push({ id: 'dining', cost: 2, apply: (x) => { x.noDining = true; } });
  if (s.pattern === 'gulf' && s.majlis === 'two') out.push({ id: 'majlis2', cost: 3, apply: (x) => { x.majlis = 'one'; } });
  if (s.pattern !== 'gulf' || s.majlis === 'none') out.push({ id: 'guestWC', cost: 3, apply: (x) => { x.noGuestWC = true; } });
  if (s.floors > 1 && s.rules?.u2 !== false) out.push({ id: 'void', cost: 1, apply: (x) => { x.rules = { ...x.rules, u2: false }; } });
  if (s.floors > 1) out.push({ id: 'upperLounge', cost: 3, apply: (x) => { x.noUpperLounge = true; } });
  return out;
}

/** Every subset of the optional rooms, cheapest first. */
function subsets(list) {
  const all = [[]];
  for (const o of list) { const n = all.length; for (let i = 0; i < n; i++) all.push([...all[i], o]); }
  return all.map((set) => ({ set, cost: set.reduce((a, o) => a + o.cost, 0) })).sort((a, c) => a.cost - c.cost || a.set.length - c.set.length);
}

/**
 * @param site the Plot tab answers (B shape); not changed
 * @param opts {wallH?, overrides?}
 * @returns {plan, changes:[message], site} — plan.warn starts with the changes; plan.site is the asked site —
 *   or {plan: null, error: {key:'gen.e.noFit', params:{w, d}}} (w × d: what is left to build on)
 */
// same answers → same plan, so recent results are kept (the simple view and the tests ask for the same plots often)
const MEMO = new Map(); const MEMO_MAX = 64;
export function fitPlan(site, opts = {}) {
  const key = JSON.stringify([site, opts.wallH ?? null, opts.overrides || {}]);
  if (!MEMO.has(key)) { MEMO.set(key, fit(site, opts)); if (MEMO.size > MEMO_MAX) MEMO.delete(MEMO.keys().next().value); }
  return clone(MEMO.get(key));
}

function fit(site, opts) {
  const ov = opts.overrides || {}; const wallH = opts.wallH; const asked = clone(site);
  const make = (x, quick = true) => generatePlan(clone(x), { wallH, overrides: ov, quick });
  const tryOne = (x) => { const plan = make(x); return { plan, ...judge(plan, asked, plan.wallH, ov) }; };
  const first = tryOne(asked);
  if (first.ok) return useLand({ plan: first.plan, changes: [], site: asked }, asked, tryOne, ov);
  const opt = optional(asked); const sets = subsets(opt);
  // arrangements that lose nothing (not said): bedrooms between the floors, the kitchen in the back row
  const arrangements = (x) => {
    const ground = [undefined]; if (x.floors > 1) for (let g = x.bedrooms; g >= 0; g--) ground.push(g);
    const out = []; for (const kb of [false, true]) for (const g of ground) out.push({ g, kb, cost: (g === undefined ? 0 : 0.01) + (kb ? 0.02 : 0) });
    return out;
  };
  const variants = (beds) => {
    const out = [];
    for (const { set, cost } of sets) {
      for (let e = Math.min(asked.ensuite, beds); e >= 0; e--) {
        const x = clone(asked); x.bedrooms = beds; x.ensuite = e; for (const o of set) o.apply(x);
        const c = cost + (Math.min(asked.ensuite, beds) - e);
        for (const a of arrangements(x)) out.push({ x: { ...x, ...(a.g === undefined ? {} : { groundBeds: a.g }), ...(a.kb ? { kitchenBack: true } : {}) }, set, e, cost: c + a.cost });
      }
    }
    return out.sort((a, c) => a.cost - c.cost);
  };
  const done = (beds, v, r) => {
    const changes = [];
    if (beds < asked.bedrooms) changes.push(W('gen.fit.bedrooms', { asked: asked.bedrooms, built: beds }));
    const eAsked = Math.min(asked.ensuite, beds); if (v.e < eAsked) changes.push(W('gen.fit.ensuite', { asked: eAsked, built: v.e }));
    for (const o of v.set) changes.push(W('gen.fit.drop.' + o.id, {}));
    r.plan.warn = [...changes, ...r.plan.warn]; r.plan.site = asked;
    return { plan: r.plan, changes, site: asked };
  };
  // cheapest first within each bedroom count; a bedroom is worth more than every other change together. The search is
  // capped (MAX_TRIES per bedroom count, MAX_TOTAL in all) so a plot that cannot take the house is refused in time.
  let total = 0;
  for (let beds = asked.bedrooms; beds >= 1 && total < MAX_TOTAL; beds--) {
    let tries = 0;
    for (const v of variants(beds)) {
      if (beds === asked.bedrooms && v.cost === 0) continue; // the plan as asked: tried above
      if (++tries > MAX_TRIES || ++total > MAX_TOTAL) break;
      const r = tryOne(v.x); if (r.ok) return { ...useLand(done(beds, v, r), v.x, tryOne, ov), tries: total };
    }
  }
  const b = buildable(asked, ov);
  return { plan: null, changes: [], error: W('gen.e.noFit', { w: b.w, d: b.d }), why: first.why };
}

// ---------- large plots (gen.large) ----------
const ADD_SETS = [ // added rooms, richest first (generator.js site.large.add)
  ['guestBed', 'laundry', 'store', 'sitting', 'dining', 'office'], ['laundry', 'store', 'sitting', 'dining', 'office'],
  ['guestBed', 'laundry', 'store', 'dining', 'office'], ['laundry', 'store', 'dining', 'office'], ['laundry', 'store', 'dining'], ['laundry', 'store'], [],
];
const KEEP_OUT = new Set(['open', 'yard', 'part', 'void', 'terrace', 'corridor']); // not rooms the owner asked for
const roomsOf = (plan) => plan.floors.flatMap((f, i) => f.rooms.filter((r) => !KEEP_OUT.has(r.kind) && r.type !== 'shaft').map((r) => `${i}|${r.name}`));
/** Land the plan leaves unused on the ground floor: {yard: back yard depth, inner: inner gardens m², well: largest light well m²}. */
function waste(plan) {
  const g = plan.floors[0].rooms; const yard = g.find((r) => r.kind === 'yard' && (r.name === 'حوش خلفي' || r.name === 'حديقة خلفية'));
  return { yard: yard ? yard.h : 0, inner: g.filter((r) => r.kind === 'yard' && r !== yard).reduce((t, r) => t + r.w * r.h, 0), well: Math.max(0, ...g.filter((r) => r.kind === 'open').map((r) => r.w * r.h)) };
}
/** Unused ground-floor land inside the house's rows and behind it: back yard, inner gardens, light wells (m²). */
const unused = (plan) => plan.floors[0].rooms.filter((r) => r.kind === 'yard' || r.kind === 'open').reduce((t, r) => t + r.w * r.h, 0);
function useLand(res, x, tryOne, ov) {
  const L = val('gen.large', ov); if (x.W * x.D <= L.minPlot) return res;
  const w0 = waste(res.plan); if (w0.yard <= L.backStrip + 1e-6 && w0.inner < 1e-6 && w0.well <= L.wellMax + 1e-6) return res;
  const keep = new Set(roomsOf(res.plan)); const ok = (key) => key === 'gen.warn.oversize' || key === 'gen.warn.leftover' || key === 'gen.warn.noVoid'; // a hall kept to what its light well lights may be too narrow for a double-height space
  const before = new Set(res.plan.warn.map((w) => w.key));
  for (const cut of [true, false]) for (const deep of [true, false]) for (const add of ADD_SETS) for (const grow of [L.growCap, 1.8, 1.4]) {
    const y = { ...JSON.parse(JSON.stringify(x)), large: { deep, cut, grow, add } }; const r = tryOne(y);
    if (!r.ok) continue; const have = new Set(roomsOf(r.plan)); if ([...keep].some((k) => !have.has(k))) continue;
    if (r.plan.warn.some((w) => !before.has(w.key) && !ok(w.key))) continue;
    if (unused(r.plan) > unused(res.plan) - 1) continue; // it must leave at least 1 m² less land unused
    const plan = r.plan; plan.warn = [...res.changes, ...landNotes(plan, x), ...plan.warn]; plan.site = res.site;
    return { ...res, plan, large: plan.large };
  }
  if (w0.yard <= L.backStrip + 1e-6 && w0.inner < 1e-6) return res; // only a light well a little over the cap: nothing to say
  res.plan.warn = [...res.plan.warn, W('gen.warn.largeKept', { yard: w0.yard, inner: Math.round(w0.inner * 10) / 10, well: Math.round(w0.well * 10) / 10 })];
  return res;
}
/** The notes of a plan drawn for a large plot: what was added, what the ground floor covers, where the rest of the land is. */
function landNotes(plan, x) {
  const g = plan.floors[0].rooms; const A = (r) => r.w * r.h; const P = x.W * x.D; const R1 = (v) => Math.round(v * 10) / 10;
  const built = g.filter((r) => r.type !== 'shaft' && r.type !== 'open').reduce((t, r) => t + A(r), 0);
  const wells = g.filter((r) => r.kind === 'open').reduce((t, r) => t + A(r), 0); const strip = g.filter((r) => r.kind === 'yard').reduce((t, r) => t + A(r), 0);
  const L = plan.large; const sides = R1(x.W * x.D - built - wells - strip - L.front * x.W - L.back * x.W + strip);
  const out = [W('gen.warn.large', { cov: Math.round(built / P * 100), aim: Math.round(L.aim * 100), built: R1(built), front: L.front, frontArea: R1(L.front * x.W), back: L.back, wells: R1(wells), sides: Math.max(0, sides) })];
  if (L.added && L.added.length) out.push(W('gen.warn.added', { rooms: L.added }));
  return out;
}
