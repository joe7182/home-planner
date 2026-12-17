// Plan generator, ported from B v2.8 (`defaultSite`, `buildable`, `roomSpecs`, `packBand`, `generatePlan`, `layoutFloor`).
// Pure: generatePlan(site, opts) → the same import JSON B produces ({version:3, north, wallH, site, floors, warn}); feed it to
// importPlan(). Same answers → same plan. The street is always at the bottom of the drawing (largest y).
// Every layout number comes from the registry: B's RULES ('gen.rules'), the layout constants ('gen.layout'),
// the 0.1 m grid ('gen.grid'), stair riser/tread ('stair.riser', 'stair.tread', Blondel) and the minimum sizes
// ('site.mins.iraq' / 'site.mins.gulf', B DEFAULT_MINS, estimates).
// Warnings are B's Arabic texts, unchanged.
//
// opts.mode 'B' gives B's plan exactly (tests/unit/generator.test.js compares it with B's recorded output). The default
// (v3) adds three fixes found in Phase 6b: room widths are rounded up to the grid, not to the nearest step (a room
// could end 0.1 m² under its minimum); an en-suite bedroom gains the area of the bath box actually carved out of it
// (B added the minimum bath area, smaller than the box); a store left with nothing to open onto becomes part of its
// bathroom instead of a closed room. It also reads the programme choices calc/fit.js makes when a plan does not fit:
// site.groundBeds (bedrooms on the ground floor), site.kitchenBack (kitchen in the back row instead of the middle row),
// site.noDining, site.noGuestWC, site.noUpperLounge. The app never uses generatePlan
// directly: calc/fit.js (fitPlan) checks every plan and changes the programme until it passes.
// site.large (set only by calc/fit.js on a plot over gen.large.minPlot that the plain layout leaves half empty): the
// house uses the land. Behind it only a service strip; depth the rows do not use goes to the front garden, and the rows
// get deeper toward the coverage aim (gen.large.coverage); a row's spare width goes first to its own rooms (higher growth
// caps), then to added rooms (gen.large.extras), never to inner gardens or a wider light well; a light well can be drawn
// shorter than its row (at most gen.large.wellMax). site.large = {deep, cut, grow, add: [ids]} are fit's choices.
import { val } from '../assumptions/registry.js';

const STREET_AZ = { S: 180, E: 90, N: 0, W: 270 };
const FLOOR_LABELS = ['الأرضي', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'];
export const floorLabel = (i) => FLOOR_LABELS[i] || ('الدور ' + i);
/** A generator warning as a message ({key, params}); words in src/i18n/ui-site.js (gen.warn.*). Room and floor names in
 *  params are the generator's own (Arabic) names; the English dictionary translates them (src/i18n/names.js). */
const W = (key, params) => ({ key, params });

const gridOf = (ov) => val('gen.grid', ov);
const G0 = (v) => Math.round(v * 10) / 10; // B's G on the default 0.1 m grid (used by buildable without overrides)
const makeG = (grid) => (grid === 0.1 ? G0 : (v) => Math.round(v / grid) * grid);
/** Round up to the grid (v3): Math.ceil with a small tolerance so 4.4000000001 stays 4.4. */
const makeUp = (grid) => (v) => Math.round(Math.ceil(v / grid - 1e-6) * grid * 1e6) / 1e6;
const layoutOf = (ov = {}) => ({ ...val('gen.layout', {}), ...(ov['gen.layout'] || {}) });

/** B `defaultSite(pattern)`: the example answers B fills into the land form. */
export function defaultSite(pattern = 'iraq', ov = {}) {
  const m = val('site.mins.' + pattern, ov); const D = val('site.defaults', ov); const rules = val('gen.rules', ov);
  return {
    pattern, W: D.W, D: D.D, corner: false, street: 'S', northAdj: 0, setF: m.setF, setS: m.setS, setB: m.setB, garden: m.garden, garage: { w: 0, d: 0 }, passage: 0,
    open: { ...D.open }, floors: D.floors, roofUsed: true, bedrooms: D.bedrooms, ensuite: D.ensuite, majlis: pattern === 'gulf' ? 'one' : 'guest', majlisDoor: pattern === 'gulf', maid: false, driver: false, dirtyK: false, laundry: pattern === 'gulf', family: D.family, cars: D.cars,
    mins: { bed: m.bed, bedDim: m.bedDim, master: m.master, guest: m.guest, hall: m.hall, kitchen: m.kitchen, bath: m.bath, wc: m.wc, maid: m.maid, corr: m.corr, stairW: m.stairW, wfr: val('site.wfr', ov) },
    rules: Object.fromEntries(rules.map((r) => [r[0], true])),
  };
}

/** B `buildable(site)`: the rectangle left after setbacks, front garden and side passage. */
export function buildable(s, ov = {}) {
  const G = makeG(gridOf(ov)); const g = s.garden || 0, p = s.passage || 0;
  const x0 = G(s.setS), x1 = G(s.W - s.setS - p), y0 = G(s.setB), y1 = G(s.D - s.setF - g);
  return { x0, x1, y0, y1, w: G(x1 - x0), d: G(y1 - y0) };
}

/** The RULES list with the user's on/off state, for display. */
export function rulesFor(site, ov = {}) {
  return val('gen.rules', ov).filter((r) => r[2] === 'both' || r[2] === site.pattern)
    .map(([id, text, pattern, switchable]) => ({ id, text, pattern, switchable, on: !switchable || site.rules?.[id] !== false }));
}

function stairBox(stairW, wallH, K, G, riser, tread) {
  return { fixedW: G(stairW * 2 + K.stairGap), fixedD: Math.max(K.stairMinDepth, G((wallH + K.stairSlab) / riser * tread / 2 + K.stairLanding)) };
}
/** Footprint B gives a two-flight straight stair: width 2 × stair width + gap, depth from Blondel riser/tread (m). */
export function stairSize(stairW, wallH, ov = {}) {
  const b = stairBox(stairW, wallH, layoutOf(ov), makeG(gridOf(ov)), val('stair.riser', ov), val('stair.tread', ov)); return { w: b.fixedW, d: b.fixedD };
}
/** One row packed by B's packBand (for worked examples and the UI preview). items: {name, kind, area?, minDim?, maxGrow?, fixedW?} */
export function packRow(items, { x0 = 0, y = 0, width, depth }, ov = {}) {
  const warn = []; const K = layoutOf(ov); const GRID = gridOf(ov); const rooms = packBand(items, x0, y, width, depth, warn, 'row', K, makeG(GRID), GRID); return { rooms, warn };
}

function roomSpecs(s, K, G, wallH, ov) {
  const m = s.mins; const sp = {}; const riser = val('stair.riser', ov), tread = val('stair.tread', ov);
  sp.bed = (i, master) => ({ name: master ? 'غرفة نوم رئيسية' : 'غرفة نوم ' + i, kind: 'bed', area: master ? m.master : m.bed, minDim: m.bedDim });
  sp.bath = (n) => ({ name: n || 'حمام', kind: 'bath', area: m.bath, minDim: K.bathMinDim });
  sp.wc = (n) => ({ name: n || 'حمام ضيوف', kind: 'bath', area: m.wc, minDim: K.wcMinDim, maxGrow: K.wcMaxGrow });
  sp.ens = () => ({ name: 'حمام ملحق', kind: 'bath', area: m.bath, minDim: K.ensMinDim });
  sp.kitchen = () => ({ name: 'مطبخ', kind: 'kitchen', area: m.kitchen, minDim: K.kitchenMinDim });
  sp.dirty = () => ({ name: 'مطبخ تحضيري', kind: 'kitchen', area: Math.max(K.dirtyMinArea, m.kitchen * K.dirtyAreaFactor), minDim: K.dirtyMinDim });
  sp.hall = (n) => ({ name: n || (s.pattern === 'gulf' ? 'صالة عائلية' : 'هول'), kind: 'hall', area: m.hall, minDim: K.hallMinDim });
  sp.lounge = () => ({ name: 'جلوس', kind: 'hall', area: G(m.hall * K.loungeAreaFactor), minDim: K.loungeMinDim });
  sp.dining = () => ({ name: 'طعام', kind: 'dining', area: Math.max(K.diningMinArea, m.hall * K.diningAreaFactor), minDim: K.diningMinDim });
  sp.majlis = (n) => ({ name: n || 'مجلس', kind: 'majlis', area: m.guest, minDim: K.majlisMinDim });
  sp.guest = () => ({ name: 'غرفة ضيوف', kind: 'majlis', area: m.guest, minDim: K.guestMinDim });
  sp.lobby = () => ({ name: 'مدخل', kind: 'lobby', area: Math.max(K.lobbyMinArea, m.corr * K.lobbyAreaFactor), minDim: m.corr });
  sp.maid = () => ({ name: 'غرفة خادمة', kind: 'service', area: m.maid, minDim: K.maidMinDim, maxGrow: K.maidMaxGrow });
  sp.driver = () => ({ name: 'غرفة سائق', kind: 'service', area: m.maid, minDim: K.maidMinDim, maxGrow: K.maidMaxGrow });
  sp.laundry = () => ({ name: 'غسيل', kind: 'service', area: Math.max(K.laundryMinArea, m.wc * K.laundryAreaFactor), minDim: K.laundryMinDim, maxGrow: K.laundryMaxGrow });
  // straight stair, two flights side by side: width 2 × stair width + gap; depth = (storey height / riser) treads of `tread`, halved, + landing
  sp.stairs = () => ({ name: 'درج', kind: 'stairs', type: 'stairs', ...stairBox(m.stairW, wallH, K, G, riser, tread), minDim: 0 });
  sp.open = () => ({ name: s.open.kind === 'garden' ? 'حديقة داخلية' : 'منور', kind: 'open', type: 'shaft', fixedW: s.open.w, fixedD: s.open.d, minDim: 0 });
  sp.garage = () => ({ name: 'كراج', kind: 'garage', fixedW: s.garage.w, fixedD: s.garage.d, minDim: 0 });
  return sp;
}

// pack rooms of one band across width Wb at depth d: fixed-width rooms keep their width, the rest share the remainder by area
function packBand(items, x0, y, Wb, d, warn, name, K, G, GRID, UP = G, cap = null, wholeRow = false, gardenAs = null) {
  const fills = items.filter((i) => i.fill && !i.fixedW);
  if (fills.length) {
    const others = items.filter((i) => !fills.includes(i));
    const room = G(Wb - others.reduce((a, i) => a + (i.fixedW ? i.fixedW : Math.max(i.minDim || K.defaultMinDim, G((i.area || K.defaultArea) / d)) * K.fillReserve), 0));
    const minFill = Math.min(...fills.map((i) => i.fillMin ?? K.fillMin));
    if (room >= minFill) { const each = G(room / fills.length); items = items.map((i) => (fills.includes(i) ? { ...i, fixedW: each } : i)); } else items = others;
  }
  const fixed = items.filter((i) => i.fixedW), flex = items.filter((i) => !i.fixedW);
  const fixedW = fixed.reduce((s, i) => s + i.fixedW, 0); const rem = G(Wb - fixedW);
  const base = flex.map((i) => Math.max(i.minDim || K.defaultMinDim, UP((i.area || K.defaultArea) / d))); const sumBase = base.reduce((a, c) => a + c, 0);
  const sumA = flex.reduce((a, i) => a + (i.area || K.defaultArea), 0) || 1;
  let widths; let openExtra = 0, openItem = null;
  if (sumBase <= rem + (UP === G ? 0 : 1e-6)) {
    let surplus = rem - sumBase;
    widths = flex.map((i, k) => { const add = Math.min(surplus * (i.area || K.defaultArea) / sumA, base[k] * (i.maxGrow ?? K.maxGrow)); return base[k] + add; });
    surplus = rem - widths.reduce((a, c) => a + c, 0);
    const pref = ['hall', 'majlis', 'dining', 'kitchen', 'lobby'];
    if (cap == null) { // B: all the spare width to the first kind found
      for (const kind of pref) { if (surplus <= 0.001) break; const idx = flex.map((i, k) => (i.kind === kind ? k : -1)).filter((k) => k >= 0); if (!idx.length) continue; const each = surplus / idx.length; idx.forEach((k) => { widths[k] += each; }); surplus = 0; }
    } else { // v3: each room grows to at most cap × its area; the rest widens the row's light well (gen.v3.growCap)
      for (const kind of pref) {
        if (surplus <= 0.001) break; const idx = flex.map((i, k) => (i.kind === kind ? k : -1)).filter((k) => k >= 0); if (!idx.length) continue;
        const each = surplus / idx.length; idx.forEach((k) => { const add = Math.min(each, Math.max(0, cap * (flex[k].area || K.defaultArea) / d - widths[k])); widths[k] += add; surplus -= add; });
      }
      const well = items.find((i) => i.kind === 'open' && i.fixedW && i.alignX == null);
      if (surplus > 0.001 && well) { openExtra = G(surplus); openItem = well; surplus = 0; }
      // no light well: wide spare width becomes an inner garden at the start of the row (lights its neighbours) instead
      // of making the widest room larger than its windows can serve
      else if (wholeRow && surplus >= K.rearGardenMin && flex.some((i) => ['bed', 'majlis', 'hall', 'kitchen', 'dining', 'service'].includes(i.kind))) { items = [{ name: 'حديقة داخلية', kind: 'yard', type: 'shaft', ...(gardenAs || {}), fixedW: G(surplus), minDim: 0, area: 0 }, ...items]; surplus = 0; } // at the row's start: the hall stays over the lobby at the end
    }
    if (surplus > 0.001) { const k = widths.indexOf(Math.max(...widths)); widths[k] += surplus; }
  } else {
    widths = base.map((w) => w * rem / sumBase);
    if (warn) warn.push(W('gen.warn.rowWidth', { floor: name, rooms: flex.map((i) => i.name), need: G(sumBase), have: rem }));
  }
  const out = []; let x = x0, fi = 0;
  items.forEach((it, k) => {
    let w = it.fixedW ? it.fixedW + (it === openItem ? openExtra : 0) : G(widths[fi++]); if (k === items.length - 1) w = G(x0 + Wb - x); w = Math.max(GRID, w);
    const o = { ...it, x: G(x), y: G(y), w: G(w), h: G(d) }; if (it.wideAt && w >= it.wideAt) { o.name = it.wideName; o.kind = it.wideKind; }
    out.push(o); x = G(x + w);
  });
  return out;
}

/**
 * A ground-floor row on a large plot (site.large): the row's own rooms grow first (living rooms, majlis, dining room,
 * kitchen and office to grow × their area, bedrooms bedGrow wider, the rest as packBand), then the added rooms of this row
 * are put in, in order, while the width left takes each at its smallest; they grow to their largest; what is still left
 * goes to every room by area. No inner garden, and a light well keeps its own width. A row whose rooms do not fit at their
 * minimum is packed by packBand (squeezed, with its warning).
 */
function packLarge(items, x0, y, Wb, d, warn, name, K, G, GRID, UP, L, extras, mid = false) {
  const base = (i) => Math.max(i.minDim || K.defaultMinDim, UP((i.area || K.defaultArea) / d));
  const LIVING = ['hall', 'majlis', 'dining', 'kitchen', 'office'];
  // the middle row has no outside wall: a room there takes its daylight through one light well's wall, so it grows only as
  // far as the glass that wall can hold (the window rules below: winH high, at most winMaxCount windows of winMaxW)
  const wellD = L.cut ? Math.min(d, Math.floor(L.wellMax / L.openW * 10 + 1e-6) / 10) : d;
  const glass = (len) => { let best = 0; for (let c = 1; c <= Math.min(K.winMaxCount, Math.floor((len - K.winEndGap) / K.winSpacing)); c++) best = Math.max(best, c * Math.min(K.winMaxW, (len - K.winEndGap * (c + 1)) / c)); return best * K.winH; };
  const LIT = ['hall', 'majlis', 'dining', 'kitchen', 'office', 'bed'];
  const litW = (i) => (mid && LIT.includes(i.kind) ? Math.max(base(i), Math.floor(glass(wellD) / L.wfr / d * 10) / 10) : Infinity);
  let capW = (i) => Math.min(litW(i), i.maxArea ? Math.max(base(i), G(i.maxArea / d)) : LIVING.includes(i.kind) ? Math.max(base(i), G(L.grow * (i.area || K.defaultArea) / d))
    : i.kind === 'bed' ? base(i) * (1 + L.bedGrow) : base(i) * (1 + (i.maxGrow ?? K.maxGrow)));
  const fixedSum = (list) => list.reduce((a, i) => a + (i.fixedW || 0), 0);
  let list = items.slice(); const own = list.filter((i) => !i.fixedW);
  const rem = G(Wb - fixedSum(list)); if (own.reduce((a, i) => a + base(i), 0) > rem + 1e-6) return { row: packBand(items, x0, y, Wb, d, warn, name, K, G, GRID, UP, null, false), added: [] };
  const w = new Map(own.map((i) => [i, base(i)]));
  const fill = (set, S, capped = true) => { // S shared by area, each up to its cap; returns what is left
    for (let pass = 0; pass < 8 && S > 0.001; pass++) {
      const open = set.filter((i) => !capped || w.get(i) < capW(i) - 1e-6); if (!open.length) break;
      const A = open.reduce((a, i) => a + (i.area || K.defaultArea), 0); let used = 0;
      for (const i of open) { const add = Math.min(S * (i.area || K.defaultArea) / A, capped ? capW(i) - w.get(i) : Infinity); w.set(i, w.get(i) + add); used += add; }
      S -= used;
    }
    return S;
  };
  // own rooms first grow as any row's do (packBand's maxGrow), then the added rooms go in, then everything grows to its cap
  const capFull = capW; let firstStage = true; capW = (i) => (firstStage ? Math.min(capFull(i), base(i) * (1 + (i.maxGrow ?? K.maxGrow))) : capFull(i));
  let S = fill(own, rem - own.reduce((a, i) => a + base(i), 0)); firstStage = false;
  const added = [];
  for (const unit of extras) { // a unit: one added room, or a second light well with the room it lights
    const need = unit.reduce((a, i) => a + (i.fixedW || base(i)), 0); if (S < need - 1e-6) continue;
    const at = unit[0].pos === 'start' ? 0 : unit[0].before ? (() => { const idx = list.findIndex((i) => unit[0].before.includes(i.kind)); return idx >= 0 ? idx : list.length; })() : unit[0].after ? (() => { for (const k of unit[0].after) { const idx = list.map((i) => i.kind).lastIndexOf(k); if (idx >= 0) return idx + 1; } return list.length; })() : list.length;
    list.splice(at, 0, ...unit); for (const i of unit) if (!i.fixedW) w.set(i, base(i)); S -= need; added.push(...unit);
  }
  S = fill(own, S); S = fill(added.filter((i) => !i.fixedW), S);
  // still width: first to rooms that need no daylight (a store: a room lit only by a light well cannot take more), then to all
  const dark = list.filter((i) => !i.fixedW && i.kind === 'service' && /مخزن|غسيل/.test(i.name)); if (S > 0.001 && dark.length) { const c0 = capW; capW = (i) => (dark.includes(i) ? Math.max(c0(i), G(2 * (i.maxArea || i.area) / d)) : c0(i)); S = fill(dark, S); capW = c0; }
  // a store stops at twice its largest size; what is left goes to the rooms with daylight to spare, else to the store after
  // all (a room lit only by a light well cannot take it), else to every room (and a row whose rooms cannot take it in
  // daylight fails its check: calc/fit.js then tries fewer added rooms or less growth)
  if (S > 0.001) { const free = list.filter((i) => !i.fixedW && litW(i) === Infinity && !dark.includes(i)); S = fill(free.length ? free : dark.length ? dark : list.filter((i) => !i.fixedW), S, false); }
  const out = []; let x = x0;
  list.forEach((it, k) => {
    let wd = it.fixedW ? it.fixedW : G(w.get(it)); if (k === list.length - 1) wd = G(x0 + Wb - x); wd = Math.max(GRID, wd);
    out.push({ ...it, x: G(x), y: G(y), w: G(wd), h: G(d) }); x = G(x + wd);
  });
  return { row: out, added: added.filter((i) => i.kind !== 'open').map((i) => i.name) };
}

/**
 * @param s site answers (B shape: pattern, W, D, setbacks, garden, garage, passage, open, floors, bedrooms, ensuite, majlis, …, mins, rules)
 * @param opts {wallH?: number (default registry 'gen.wallH'), overrides?: {key: value}}
 * @returns {version:3, north, wallH, site, floors:[{name, rooms, openings, bandDepths}], warn:[string]}
 */
export function generatePlan(s, opts = {}) {
  const ov = opts.overrides || {}; const K = layoutOf(ov); const GRID = gridOf(ov); const G = makeG(GRID);
  const wallH = opts.wallH ?? val('gen.wallH', ov);
  const v3 = opts.mode !== 'B'; const UP = v3 ? makeUp(GRID) : G;
  const L = v3 && s.large ? { ...val('gen.large', ov), grow: val('gen.large', ov).growCap, slack: val('gen.v3.shaftSlack', ov), wfr: (s.mins.wfr || val('site.wfr', ov)) / 100, openW: (s.open && s.open.w) || 2, ...s.large } : null; // calc/fit.js
  const ctxAll = { K, G, GRID, UP, v3, growCap: v3 ? val('gen.v3.growCap', ov) : null, shaftSlack: v3 ? val('gen.v3.shaftSlack', ov) : null, quick: v3 && !!opts.quick, large: L };
  let b = buildable(s, ov); const sp = roomSpecs(s, K, G, wallH, ov); const rl = s.rules; const warn = []; const gulf = s.pattern === 'gulf';
  if (b.w < K.smallSiteW || b.d < K.smallSiteD) warn.push(W('gen.warn.smallSite', { w: b.w, d: b.d }));
  const stairs = s.floors > 1 ? sp.stairs() : null; const open = s.open.kind !== 'none' && s.open.w > 0 && s.open.d > 0 ? sp.open() : null;
  const floors = [];
  // ---------- ground floor bands (front = street = bottom) ----------
  const front = [], mid = [], back = [];
  if (s.garage.w > 0 && s.garage.d > 0) front.push(sp.garage());
  if (gulf && s.driver && rl.z5 !== false) front.push(sp.driver());
  if (s.majlis !== 'none') { if (gulf) { if (s.majlis === 'two') front.push({ ...sp.majlis('مجلس نساء'), ens: true, ensName: 'حمام مجلس النساء' }); front.push({ ...sp.majlis('مجلس رجال'), ens: true, ensName: 'حمام المجلس' }); } else front.push(sp.guest()); }
  if (!gulf && !s.noGuestWC) front.push(sp.wc()); // Iraqi pattern: guest toilet by the entrance
  front.push(sp.lobby()); front.role = 'street';
  // middle band (left → right): stairs, kitchen, lightwell, [dining], [guest WC], hall — the hall sits over the lobby
  if (stairs) mid.push(stairs); if (!s.kitchenBack) mid.push(sp.kitchen()); if (open) mid.push(open);
  const hall = sp.hall(); if (gulf) { if (b.w >= K.diningSiteW && !s.noDining) mid.push(sp.dining()); else { hall.name = 'صالة عائلية وطعام'; hall.area += sp.dining().area; } }
  if (gulf && s.majlis === 'none' && !s.noGuestWC) mid.push(sp.wc()); mid.push(hall);
  // back band (left → right): bathrooms first, then service, then bedrooms
  const backBaths = [];
  const bedBaseW = Math.max(s.mins.bedDim, K.bedMinWidth) + (s.ensuite > 0 ? K.ensWidth : 0);
  const rearFixed = (s.ensuite < s.bedrooms ? K.sharedBathW : 0) + (gulf && s.maid ? 2 * K.maidPairW : 0) + (s.laundry ? K.laundryW : 0);
  const rearCap = Math.max(0, Math.floor((b.w - rearFixed + 1e-6) / bedBaseW));
  let bedsGround = s.floors > 1 ? Math.max(s.bedrooms >= 2 ? 1 : 0, Math.min(gulf ? K.groundBedsGulf : K.groundBedsIraq, rearCap, s.bedrooms - 1)) : s.bedrooms;
  if (s.floors > 1 && Number.isInteger(s.groundBeds)) bedsGround = Math.max(0, Math.min(s.bedrooms, s.groundBeds));
  const bedsUp = s.bedrooms - bedsGround; let ensLeft = s.ensuite;
  const bedList = []; for (let i = 1; i <= s.bedrooms; i++) bedList.push(sp.bed(i, i === 1));
  const groundBeds = bedList.slice(s.bedrooms - bedsGround); const upBeds = bedList.slice(0, bedsUp);
  // en-suites: master first; an en-suite bedroom is wider (bath + the bedroom's own minimum width)
  for (const bd of bedList) { if (ensLeft > 0) { bd.ens = true; ensLeft--; bd.minDim = G(s.mins.bedDim + K.ensWidth); bd.area = G(bd.area + (v3 ? G(K.ensWidth * Math.max(K.ensDepthMin, Math.min(K.ensDepthMax, Math.ceil(s.mins.bath / K.ensWidth * 10) / 10))) : s.mins.bath)); } }
  for (const bd of groundBeds) back.push(bd);
  if (s.floors === 1 || groundBeds.some((bd) => !bd.ens)) backBaths.push(sp.bath());
  if (gulf && s.maid && rl.z5 !== false) { backBaths.push(sp.bath('حمام الخادمة')); backBaths.push(sp.maid()); }
  if (s.laundry) backBaths.push(sp.laundry());
  if (s.dirtyK) backBaths.push(sp.dirty());
  back.unshift(...backBaths); if (s.kitchenBack) back.unshift(sp.kitchen()); back.role = 'rear';
  if (L) { // the rooms a large plot may add (gen.large.extras), in order, each row its own; fit chooses which (site.large.add)
    const X = val('gen.large.extras', ov); const ok = (id) => (L.add || []).includes(id); const m = s.mins;
    const ensBox = G(K.ensWidth * Math.max(K.ensDepthMin, Math.min(K.ensDepthMax, Math.ceil(m.bath / K.ensWidth * 10) / 10)));
    const add = (id, spec) => ({ ...spec, area: X[id][0] + (spec.ens ? ensBox : 0), maxArea: X[id][1] + (spec.ens ? ensBox : 0), added: true });
    back.extras = []; mid.extras = []; front.extras = []; mid.role = 'mid';
    if (ok('guestBed')) back.extras.push([add('guestBed', { name: 'غرفة نوم ضيوف', kind: 'bed', minDim: G(m.bedDim + K.ensWidth), ens: true, ensName: 'حمام غرفة نوم ضيوف' })]);
    if (ok('laundry') && !s.laundry) back.extras.push([add('laundry', { ...sp.laundry(), maxGrow: undefined, pos: 'start' })]);
    if (ok('store')) mid.extras.push([add('store', { name: 'مخزن', kind: 'service', minDim: K.laundryMinDim, ...(mid.some((i) => i.kind === 'stairs') ? { after: ['stairs'] } : { pos: 'start' }) })]); // the stairs keep the row's start (stacked over each other)
    if (ok('sitting')) mid.extras.push([add('sitting', { name: 'جلوس', kind: 'hall', minDim: K.loungeMinDim, before: ['hall'] }), { ...sp.open(), name: 'منور 2', added: true }]); // the hall stays over the lobby
    if (ok('dining') && !mid.some((i) => i.kind === 'dining')) front.extras.push([add('dining', { ...sp.dining(), after: ['majlis'] })]);
    if (ok('office')) front.extras.push([add('office', { name: 'مكتب', kind: 'office', minDim: K.guestMinDim, after: ['dining', 'majlis'] })]);
  }
  const corridor = () => ({ name: 'ممر', kind: 'corridor', fixedD: G(Math.max(s.mins.corr, K.corrMin)), minDim: 0, area: 0 });
  let bands = [back, [corridor()], mid, front]; // top → bottom; street at the bottom
  if (rl.z2 === false || rl.z3 === false) bands = [front, [corridor()], mid, back];
  // measure first: depth the rows cannot use becomes an open back yard
  const meas = layoutFloor(s, b, sp, bands, 'الأرضي', [], { stairs, open, measure: true, wallH }, ctxAll); let yard = null; let bb = b; let large = null;
  if (L) { // a large plot: a service strip behind, the rest of the depth to the rows (deep) and to the front garden
    const C = val('gen.large.coverage', ov); const P = s.W * s.D; const aim = P <= 400 ? C.upTo400 : P <= 600 ? C.upTo600 : C.above600;
    const strip = G(Math.max(0, L.backStrip - (s.setB || 0))); const N = G(b.d - meas.leftover);
    let Dh = L.deep ? G(Math.max(N, Math.min(UP(aim * P / b.w), b.d - strip))) : N; let left = G(b.d - Dh);
    if (left < K.backYardMin) { Dh = b.d; left = 0; }
    const back = left > 0 ? G(Math.min(left, strip)) : 0; const back2 = back >= K.backYardMin ? back : 0; // a strip too thin to use joins the rows
    const dH = back2 ? Dh : G(Math.min(b.d, Dh + back));
    bb = { ...b, y0: G(b.y0 + back2), d: dH, y1: G(b.y0 + back2 + dH) };
    if (back2) yard = { name: 'ممر خدمة خلفي', kind: 'yard', type: 'shaft', x: b.x0, y: b.y0, w: b.w, h: back2 };
    ctxAll.deepCaps = dH > N + 1e-6;
    large = { aim, back: G((s.setB || 0) + back2), front: G(s.D - bb.y1), deep: ctxAll.deepCaps, cut: !!L.cut, grow: L.grow, add: (L.add || []).slice() };
  } else if (meas.leftover >= K.backYardMin) {
    bb = { ...b, y0: G(b.y0 + meas.leftover), d: G(b.d - meas.leftover) };
    yard = { name: gulf ? 'حديقة خلفية' : 'حوش خلفي', kind: 'yard', type: 'shaft', x: b.x0, y: b.y0, w: b.w, h: G(meas.leftover) };
    warn.push(W('gen.warn.leftover', { m: G(meas.leftover), yard: yard.name }));
  }
  const g0 = layoutFloor(s, bb, sp, bands, 'الأرضي', warn, { stairs, open, wallH }, ctxAll);
  if (g0 && large) large.added = g0.added || [];
  if (!g0) return { broken: true, warn }; // quick (calc/fit.js): a row did not fit, the rest is not drawn
  if (yard) g0.rooms.unshift({ name: yard.name, type: 'shaft', kind: 'yard', x: yard.x, y: yard.y, w: yard.w, h: yard.h });
  floors.push(g0); b = bb;
  // ---------- upper floors (rules u1, u2, z9) ----------
  const gD = floors[0].bandDepths; const gRooms = floors[0].rooms; const gHall = gRooms.find((r) => r.kind === 'hall' && r.name === hall.name) || gRooms.find((r) => r.kind === 'hall');
  const terrace = (name, area) => ({ name, kind: 'terrace', type: 'terrace', area, minDim: K.terraceMinDim, fill: true });
  for (let f = 1; f < s.floors; f++) {
    const beds = upBeds.map((bd) => ({ ...bd, name: bd.name + (f > 1 ? ' (' + f + ')' : '') }));
    const dRear = gD[0], dStreet = gD[gD.length - 1];
    const wOf = (bd) => Math.max(bd.minDim || s.mins.bedDim, G((bd.area || s.mins.bed) / dRear));
    const yardCopies = gRooms.filter((r) => r.kind === 'yard' && r.y >= b.y0 - 1e-6 && (!v3 || r.y < b.y0 + gD[0] - 1e-6)) // v3: back-row gardens only.map((r) => ({ name: r.name, kind: 'yard', type: 'shaft', fixedW: r.w, alignX: r.x, minDim: 0, area: 0 }));
    const freeW = G(b.w - yardCopies.reduce((a, c) => a + c.fixedW, 0));
    let cap = 0, used = 0; for (const bd of beds) { if (used + wOf(bd) <= freeW + 1e-6) { used += wOf(bd); cap++; } else break; } cap = Math.max(1, cap);
    let rearBeds, streetBeds;
    if (rl.u1 !== false) { rearBeds = beds.slice(0, cap); streetBeds = beds.slice(cap); }
    else { const half = Math.ceil(beds.length / 2); rearBeds = beds.slice(0, half); streetBeds = beds.slice(half); if (!streetBeds.length && rearBeds.length > 1) streetBeds.push(rearBeds.pop()); }
    const rear = [...rearBeds]; const rearSpare = G(b.w - rearBeds.reduce((a, bd) => a + wOf(bd) * K.bedSpareFactor, 0) - yardCopies.reduce((a, c) => a + c.fixedW, 0));
    if (rl.u1 !== false && rearSpare >= K.rearTerraceMin) rear.unshift(terrace('تراس خلفي', G(rearSpare * dRear)));
    rear.push(...yardCopies);
    const midU = []; if (stairs) midU.push(stairs); if (beds.some((bd) => !bd.ens)) midU.push(sp.bath('حمام مشترك'));
    midU.push({ name: 'غسيل ومخزن', kind: 'service', minDim: K.upperServiceMinDim, area: 0, fill: true, fillMin: K.upperServiceFillMin, wideName: 'مطبخ صغير وغسيل', wideKind: 'kitchen', wideAt: K.upperKitchenAt });
    if (open) midU.push(open);
    const wells2 = L ? gRooms.filter((r) => r.kind === 'open' && r.name === 'منور 2') : []; // site.large: over the added sitting room
    if (!s.noUpperLounge) { const lounge = sp.lounge(); lounge.minDim = K.upperLoungeMinDim; midU.push(lounge); }
    if (rl.u2 !== false && gHall) {
      const vw = G(Math.min(gHall.w - K.voidKeep, gHall.w * K.voidShare)); const vx = G(gHall.x + gHall.w - vw);
      for (const g of wells2.filter((q) => q.x < vx)) { // in x order, before the void: the row is packed between fixed items in list order
        midU.push({ ...sp.open(), name: g.name, fixedW: g.w, alignX: g.x }); const gap = G(vx - g.x - g.w);
        if (gap >= GRID) midU.push({ ...terrace('تراس', 0), minDim: 0 }); // over the hall where the void does not reach: roof terrace
      }
      if (vw >= K.voidMin) midU.push({ name: 'فراغ مزدوج', kind: 'void', type: 'void', fixedW: vw, alignX: G(gHall.x + gHall.w - vw), minDim: 0, area: 0 });
      else if (f === 1) warn.push(W('gen.warn.noVoid', { hall: gHall.name }));
    }
    for (const g of wells2.filter((q) => !midU.some((it) => it.alignX === q.x))) midU.push({ ...sp.open(), name: g.name, fixedW: g.w, alignX: g.x }, { ...terrace('تراس', 0), minDim: 0 });
    let bandsU, depths;
    if (streetBeds.length) {
      const corrD = G(Math.max(s.mins.corr, K.corrMin)); const st = [...streetBeds]; const usedS = streetBeds.reduce((a, bd) => a + wOf(bd) * K.bedSpareFactor, 0);
      if (rl.u1 !== false && b.w - usedS >= K.frontTerraceMin) st.unshift(terrace('تراس أمامي', G((b.w - usedS) * (dStreet - corrD))));
      bandsU = [rear, [corridor()], midU, [{ ...corridor(), name: 'ممر أمامي' }], st]; depths = [gD[0], gD[1], gD[2], corrD, G(dStreet - corrD)];
    } else if (rl.u1 !== false) {
      bandsU = [rear, [corridor()], midU, [{ ...terrace('تراس أمامي', G(b.w * dStreet)), fill: false, ...(v3 ? { fixedW: b.w } : {}) }]]; depths = gD.slice();
    } else { bandsU = [rear, [corridor()], midU]; depths = gD.slice(0, 3); }
    const fu = layoutFloor(s, b, sp, bandsU, floorLabel(f), warn, { stairs, open, upper: true, ground: floors[0], depths, wallH }, ctxAll);
    if (!fu) return { broken: true, warn }; floors.push(fu);
  }
  const north = ((180 - STREET_AZ[s.street] + (s.northAdj || 0)) % 360 + 360) % 360;
  return { version: 3, north, wallH, site: s, floors, warn, ...(large ? { large } : {}) };
}

const QUICK_STOP = new Set(['gen.warn.rowWidth', 'gen.warn.noPlace', 'gen.warn.depth', 'gen.warn.depthFor']);
function layoutFloor(s, b, sp, bands, name, warn, ctx, { K, G, GRID, UP = G, v3 = false, growCap = null, shaftSlack = null, quick = false, large = null, deepCaps = false }) {
  const addedRooms = [];
  const m = s.mins; const rooms = [], openings = [];
  // band depths: bands made only of fixed-depth items (corridors) keep them; the rest share the remaining depth by their
  // natural depth, never below the deepest fixed item they hold (stairs, lightwell, garage)
  const natural = (band) => Math.max(...band.map((i) => i.fixedD || Math.max(i.minDim || 0, Math.sqrt(i.area || K.naturalArea))), K.naturalMin);
  const isFixed = (band) => band.length && band.every((i) => i.fixedD && !i.area);
  let depths = bands.map((band) => (!band.length ? 0 : isFixed(band) ? Math.max(...band.map((i) => i.fixedD)) : NaN));
  const flexIdx = bands.map((band, i) => (isNaN(depths[i]) ? i : -1)).filter((i) => i >= 0); const remD = G(b.d - depths.filter((d) => !isNaN(d)).reduce((a, c) => a + c, 0));
  const nat = flexIdx.map((i) => natural(bands[i])); const sumNat = nat.reduce((a, c) => a + c, 0);
  flexIdx.forEach((i, k) => { depths[i] = G(remD * nat[k] / sumNat); });
  // caps: a bedroom or guest row deeper than 6 m, or a living row deeper than 7.5 m, is wasted depth → back yard
  // site.large with deeper rows: only the street and rear rows (they have an outside wall for windows) go deeper
  const outer = (i) => i === 0 || i === bands.length - 1;
  const capOf = (i) => Math.min(outer(i) ? (deepCaps ? large.capOuter : K.capOuter) : K.capInner, Math.max(deepCaps && outer(i) ? Infinity : G(K.capFactor * natural(bands[i])), ...bands[i].filter((it) => it.fixedD).map((it) => it.fixedD)));
  let leftover = 0;
  for (let pass = 0; pass < K.depthPasses; pass++) {
    flexIdx.forEach((i) => { const cap = Math.max(capOf(i), ...bands[i].filter((it) => it.fixedD).map((it) => it.fixedD)); if (depths[i] > cap + 1e-9) { leftover = G(leftover + depths[i] - cap); depths[i] = G(cap); } });
    const room = flexIdx.filter((i) => depths[i] < capOf(i) - 1e-9); if (leftover <= 0 || !room.length) break;
    const share = G(leftover / room.length); room.forEach((i) => { const add = Math.min(share, G(capOf(i) - depths[i])); depths[i] = G(depths[i] + add); leftover = G(leftover - add); });
  }
  // v3: every row gets at least the depth at which its rooms fit across the plot at their minimum sizes (B shares the
  // depth by a square-root rule, so a row of wide rooms could be squeezed while another row had depth to spare). The
  // depth comes from the back yard first, then from the rows with the most to spare.
  if (v3) {
    const fitD = (band) => {
      const items = band.filter((it) => !it.fill); const F = items.reduce((a, it) => a + (it.fixedW || 0), 0); const flex = items.filter((it) => !it.fixedW);
      const from = Math.max(K.naturalMin, ...band.filter((it) => it.fixedD).map((it) => it.fixedD));
      for (let d = from; d <= b.d + 1e-9; d = G(d + GRID)) if (F + flex.reduce((a, i) => a + Math.max(i.minDim || K.defaultMinDim, UP((i.area || K.defaultArea) / d)), 0) <= b.w + 1e-6) return G(d);
      return Infinity;
    };
    const need = new Map(flexIdx.map((i) => [i, fitD(bands[i])]));
    for (const i of flexIdx) {
      let take = G(need.get(i) - depths[i]); if (!(take > 1e-9) || !Number.isFinite(take)) continue;
      const fromYard = Math.min(take, leftover); leftover = G(leftover - fromYard); depths[i] = G(depths[i] + fromYard); take = G(take - fromYard);
      for (const j of flexIdx.filter((x) => x !== i).sort((a, c) => (depths[c] - need.get(c)) - (depths[a] - need.get(a)))) {
        if (take <= 1e-9) break; const spare = G(depths[j] - need.get(j)); if (!(spare > 1e-9)) continue;
        const t = Math.min(spare, take); depths[j] = G(depths[j] - t); depths[i] = G(depths[i] + t); take = G(take - t);
      }
    }
  }
  if (ctx.measure) return { leftover };
  for (let pass = 0; pass < K.depthPasses; pass++) flexIdx.forEach((i) => {
    const need = Math.max(0, ...bands[i].filter((it) => it.fixedD).map((it) => it.fixedD));
    if (need > depths[i] + 1e-9) {
      const take = G(need - depths[i]); const j = flexIdx.filter((x) => x !== i).sort((a, c) => depths[c] - depths[a])[0];
      if (j == null) { warn.push(W('gen.warn.depth', { floor: name })); return; }
      depths[i] = G(need); depths[j] = G(depths[j] - take);
      if (depths[j] < K.naturalMin) warn.push(W('gen.warn.depthFor', { floor: name, room: bands[i].find((it) => it.fixedD).name, need }));
    }
  });
  const last = flexIdx[flexIdx.length - 1]; depths[last] = G(b.d - depths.filter((d, i) => i !== last).reduce((a, c) => a + c, 0));
  if (ctx.depths && ctx.depths.length === bands.length) depths = ctx.depths.slice(); // upper floors: same band depths as the ground floor
  let y = b.y0; const placed = [];
  bands.forEach((band, i) => {
    if (!band.length) return; const d = depths[i];
    let items = band.slice();
    // stacking (z9): stairs and lightwell keep the ground-floor position on upper floors (B mutates the shared specs here)
    if (ctx.upper && s.rules.z9 !== false && ctx.ground) {
      const gRooms = ctx.ground.rooms;
      for (const it of items) { if (it.kind === 'stairs' || it.kind === 'open') { const g = gRooms.find((r) => r.kind === it.kind && r.name === it.name) || gRooms.find((r) => r.kind === it.kind); if (g) { it.fixedX = g.x; it.fixedY = g.y; it.fixedD = g.h; it.fixedW = g.w; if (it.kind === 'open') it.alignX = g.x; } } }
    }
    // rule y2: spare width in a ground-floor row → inner garden at the end of the rear row, covered carport at the start of the street row
    if (!ctx.upper && band.role) {
      const baseOf = (it) => (it.fixedW ? it.fixedW : Math.max(it.minDim || K.defaultMinDim, G((it.area || K.defaultArea) / d)) * (1 + (it.maxGrow ?? K.maxGrow)));
      const surplus = G(b.w - items.reduce((a, it) => a + baseOf(it), 0));
      if (band.role === 'rear' && !large && surplus >= K.rearGardenMin && s.rules.y2 !== false) items.push({ name: s.pattern === 'gulf' ? 'حديقة داخلية' : 'حديقة داخلية (منور)', kind: 'yard', type: 'shaft', fixedW: G(Math.min(surplus, K.rearGardenMax)), minDim: 0, area: 0 });
      if (band.role === 'street' && surplus >= K.carportMin && s.rules.y2 !== false && !items.some((it) => it.kind === 'garage')) items.unshift({ name: 'كراج مسقف', kind: 'garage', fixedW: Math.min(G(surplus), K.carportMax), minDim: 0, area: 0 });
    }
    // items that must sit exactly over the floor below are fixed at their x; the rooms between them are packed segment by segment
    const aligned = items.filter((it) => it.alignX != null).sort((a, c) => a.alignX - c.alignX); let row;
    if (!aligned.length && large && !ctx.upper && band.extras) { const r = packLarge(items, b.x0, y, b.w, d, warn, name, K, G, GRID, UP, large, band.extras, band.role === 'mid'); row = r.row; addedRooms.push(...r.added); }
    else if (!aligned.length) row = packBand(items, b.x0, y, b.w, d, warn, name, K, G, GRID, UP, growCap, true, large && ctx.upper ? { name: 'تراس', kind: 'terrace', type: 'terrace' } : null);
    else {
      row = []; let cx = b.x0, rest = items.slice();
      for (const al of aligned) {
        const idx = rest.indexOf(al); const left = rest.slice(0, idx); rest = rest.slice(idx + 1); const segW = G(al.alignX - cx);
        if (left.length && segW >= K.alignMinSeg) row.push(...packBand(left, cx, y, segW, d, warn, name, K, G, GRID, UP, growCap));
        else if (left.length) warn.push(W('gen.warn.noPlace', { floor: name, rooms: left.map((it) => it.name), before: al.name }));
        row.push({ ...al, x: G(al.alignX), y: G(y), w: G(al.fixedW), h: G(d) }); cx = G(al.alignX + al.fixedW);
      }
      if (rest.length) row.push(...packBand(rest, cx, y, G(b.x1 - cx), d, warn, name, K, G, GRID, UP, growCap));
    }
    // rule g3: a bathroom keeps a bathroom's depth on the corridor side; the rest of its column becomes dressing / wash area / store
    // NAME RULES (/غسيل|خادمة|سائق/, /ضيوف/ …): they only ever see rooms this generator has just created from its own
    // programme, inside generatePlan. Imported or user-renamed rooms never reach this code (generatePlan does not read
    // project rooms), and every later calculation uses the room's kind/role, not its name. Tested in
    // tests/unit/name-rules.test.js (an imported «غرفة خادمة» without the maid role gets no maid treatment).
    const hallSideOf = i < 1 ? 'S' : 'N';
    for (let k = 0; k < row.length; k++) {
      const r = row[k]; if (s.rules.g3 === false) break;
      if (!((r.kind === 'bath' && !r.ensOf) || (r.kind === 'service' && /غسيل|خادمة|سائق/.test(r.name)))) continue;
      const bd = G(Math.min(/خادمة|سائق/.test(r.name) ? K.serviceDepthMax : K.bathDepthMax, Math.max(K.bathDepthMin, (r.area || K.bathAreaDefault) / r.w * K.bathDepthFactor))); const rest = G(r.h - bd);
      if (rest < K.bathRestMin) continue;
      const nb = [row[k - 1], row[k + 1]].filter(Boolean); const bed = nb.find((q) => q.kind === 'bed' && !q.ens); const lob = nb.find((q) => ['lobby', 'hall', 'corridor'].includes(q.kind));
      const svc = nb.find((q) => q.kind === 'service');
      let piece = null;
      if (bed) piece = { name: bed.name + ' · ملابس', kind: 'part', type: 'part', group: bed.name };
      else if (svc) piece = { name: svc.name + ' ·', kind: 'part', type: 'part', group: svc.name };
      else if (lob) piece = /ضيوف/.test(r.name) ? { name: 'مغاسل', kind: 'service', minDim: 0 } : { name: 'مخزن', kind: 'service', minDim: 0 };
      if (!piece) piece = v3 ? { name: r.name + ' ·', kind: 'part', type: 'part', group: r.name } : { name: 'مخزن', kind: 'service', minDim: 0, maxGrow: 0 };
      const by = hallSideOf === 'S' ? G(r.y + r.h - bd) : r.y, py = hallSideOf === 'S' ? r.y : G(r.y + bd);
      row.splice(k, 1, { ...r, y: by, h: bd }, { ...piece, x: r.x, y: py, w: r.w, h: rest }); k++;
    }
    // rule g2: the en-suite is a 2.2 m box in the bedroom's corridor-side corner; the bedroom is an L around it
    const out = [];
    for (const r of row) {
      if ((r.kind === 'bed' || r.kind === 'majlis') && r.ens) {
        const bw = K.ensWidth, minMain = r.kind === 'bed' ? m.bedDim : K.ensMajlisMain; const bd = G(Math.max(K.ensDepthMin, Math.min(K.ensDepthMax, Math.ceil(m.bath / bw * 10) / 10, r.h - K.ensRoomKeep)));
        if (r.w - bw < minMain - 1e-6 || r.h - bd < K.ensRoomKeep) { warn.push(W('gen.warn.noEnsuite', { floor: name, room: r.name, need: G(bw + minMain) })); out.push({ ...r, ens: false }); continue; }
        const hallSide = i < 1 ? 'S' : 'N';
        const by = hallSide === 'S' ? G(r.y + r.h - bd) : r.y; const partY = hallSide === 'S' ? r.y : G(r.y + bd);
        out.push({ ...r, x: G(r.x + bw), w: G(r.w - bw), ens: true, ensSide: hallSide });
        out.push({ name: r.name + ' ·', kind: 'part', type: 'part', group: r.name, x: r.x, y: partY, w: bw, h: G(r.h - bd) });
        out.push({ ...sp.ens(), name: r.ensName || ('حمام ' + r.name), x: r.x, y: by, w: bw, h: bd, ensOf: r.name, ensSide: hallSide });
      } else out.push(r);
    }
    // v3 (Phase 6b review): a stair or light well is drawn at most gen.v3.shaftSlack deeper than it needs, on the corridor
    // side; the strip left beside it becomes part of the room next to it (B stretched both to the row's full depth)
    if (shaftSlack != null) {
      const xs = out.slice().sort((p, q) => p.x - q.x); const isShaft = (r) => r.kind === 'stairs' || r.kind === 'open';
      const notHost = ['stairs', 'open', 'part', 'void', 'bath', 'yard', 'corridor', 'terrace', 'garage'];
      for (let k = 0; k < xs.length; k++) {
        if (!isShaft(xs[k])) continue; let e = k; while (e + 1 < xs.length && isShaft(xs[e + 1]) && Math.abs(xs[e + 1].x - (xs[e].x + xs[e].w)) < 1e-6) e++;
        const run = xs.slice(k, e + 1); k = e;
        if (!run.every((r) => Math.abs(r.h - d) < 1e-6)) continue;
        let h, top;
        if (ctx.upper) { // the floor below decides: the same cut, exactly over it
          const g = ctx.ground && ctx.ground.rooms.find((q) => q.kind === run[0].kind && Math.abs(q.x - run[0].x) < 1e-6);
          if (!g || g.h > d - 1e-6) continue; h = g.h; top = Math.abs(g.y - y) < 1e-6;
        } else {
          const alone = !run.some((r) => r.kind === 'stairs'); if (!run.every((r) => r.fixedD) || (alone && !(large && large.cut))) continue; // a light well alone keeps B's depth (cut alone, more plans failed their checks), except where site.large asks to cut it
          h = G(Math.max(...run.map((r) => r.fixedD)) + shaftSlack); top = hallSideOf === 'N'; // the corridor side keeps the shafts
          if (alone) { const rw = G(run[run.length - 1].x + run[run.length - 1].w - run[0].x); h = G(Math.max(Math.max(...run.map((r) => r.fixedD)), Math.min(d, Math.floor(large.wellMax / rw * 10 + 1e-6) / 10))); } // as long as gen.large.wellMax allows
          if (d - h < K.bathRestMin - 1e-9) continue;
        }
        const x0 = run[0].x, x1 = G(run[run.length - 1].x + run[run.length - 1].w);
        const beside = (r) => Math.abs(r.h - d) < 1e-6 && (Math.abs(r.x - x1) < 1e-6 || Math.abs(r.x + r.w - x0) < 1e-6);
        const host = xs.find((r) => !notHost.includes(r.kind) && beside(r))
          || (ctx.upper ? run.find((r) => r.kind === 'stairs') : null); // upstairs with no room beside it: a landing of the stair
        if (!host) continue;
        for (const r of run) { r.h = h; if (!top) r.y = G(y + d - h); }
        out.push({ name: host.name + ' ·', kind: 'part', type: 'part', group: host.name, x: x0, y: top ? G(y + h) : y, w: G(x1 - x0), h: G(d - h) });
      }
    }
    for (const r of out) { rooms.push(r); placed.push({ ...r, band: i }); }
    y = G(y + d);
  });
  if (quick && warn.some((w) => QUICK_STOP.has(w.key))) return null;
  // ---------- doors ----------
  const hallRoom = placed.find((r) => r.kind === 'hall' && !r.added) || placed.find((r) => r.kind === 'hall'); /* not an added sitting room (site.large) */ const lobby = placed.find((r) => r.kind === 'lobby');
  const frontIdx = bands.length - 1;
  const touches = (a, c) => { // shared edge side (from a), length and offset
    const ov = (a1, a2, c1, c2) => Math.min(a2, c2) - Math.max(a1, c1);
    if (Math.abs(a.y + a.h - c.y) < 1e-6 && ov(a.x, a.x + a.w, c.x, c.x + c.w) > K.touchMin) return ['S', ov(a.x, a.x + a.w, c.x, c.x + c.w), Math.max(a.x, c.x) - a.x];
    if (Math.abs(c.y + c.h - a.y) < 1e-6 && ov(a.x, a.x + a.w, c.x, c.x + c.w) > K.touchMin) return ['N', ov(a.x, a.x + a.w, c.x, c.x + c.w), Math.max(a.x, c.x) - a.x];
    if (Math.abs(a.x + a.w - c.x) < 1e-6 && ov(a.y, a.y + a.h, c.y, c.y + c.h) > K.touchMin) return ['E', ov(a.y, a.y + a.h, c.y, c.y + c.h), Math.max(a.y, c.y) - a.y];
    if (Math.abs(c.x + c.w - a.x) < 1e-6 && ov(a.y, a.y + a.h, c.y, c.y + c.h) > K.touchMin) return ['W', ov(a.y, a.y + a.h, c.y, c.y + c.h), Math.max(a.y, c.y) - a.y];
    return null;
  };
  const door = (room, side, w, at, swing) => {
    const len = (side === 'N' || side === 'S') ? room.w : room.h; w = Math.min(w, G(len - K.doorEndGap)); if (w < K.doorMinW) return false;
    openings.push({ room: room.name, side, type: 'door', w, h: K.doorH, sill: 0, at: G(Math.max(w / 2 + K.doorMargin, Math.min(len - w / 2 - K.doorMargin, at))), swing: swing || 1 }); return true;
  };
  const doorTo = (room, target, w = K.doorW) => { const t = touches(room, target); if (!t) return false; w = Math.min(w, G(t[1] - K.doorEndGap)); if (w < K.doorMinW) return false; return door(room, t[0], w, t[2] + Math.min(t[1] / 2, w / 2 + K.doorEndGap)); };
  const circ = placed.filter((r) => r.kind === 'hall' || r.kind === 'lobby' || r.kind === 'corridor');
  for (const r of placed) {
    if (r.kind === 'open' || r.kind === 'hall' || r.kind === 'void') continue;
    if (r.kind === 'part') continue; // dressing / entry parts open onto their own room
    if (r.kind === 'garage') { door(r, 'S', Math.min(K.garageDoorMax, G(r.w - K.garageDoorGap)), r.w / 2); continue; }
    if (r.kind === 'service' && r.name === 'غرفة سائق') { door(r, 'S', K.doorW, K.driverDoorAt); continue; }
    if (r.ensOf) { const bed = placed.find((q) => q.name === r.ensOf); const part = placed.find((q) => q.kind === 'part' && q.group === r.ensOf); if ((bed && doorTo(r, bed, K.bathDoorW)) || (part && doorTo(r, part, K.bathDoorW))) continue; }
    if (r.kind === 'majlis' && s.pattern === 'gulf') { if (s.majlisDoor && s.rules.z2b !== false && r.band === frontIdx) door(r, 'S', K.mainDoorW, r.w / 2); if (lobby && doorTo(r, lobby, K.innerDoorW)) continue; }
    if (r.kind === 'lobby') { door(r, 'S', K.mainDoorW, r.w / 2); if (hallRoom) doorTo(r, hallRoom, K.innerDoorW); continue; }
    if (r.kind === 'stairs') { if (hallRoom && doorTo(r, hallRoom, K.innerDoorW)) continue; }
    if (large && r.kind === 'corridor') { let any = false; for (const h of placed.filter((q) => q.kind === 'hall')) if (doorTo(r, h, K.innerDoorW)) any = true; if (any) continue; } // site.large: the hall and the added sitting room
    let ok = false; for (const c of circ) { if (doorTo(r, c, r.kind === 'bath' ? K.bathDoorW : K.doorW)) { ok = true; break; } }
    if (!ok) { for (const c of placed) { if (c === r || ['part', 'open', 'bed', 'bath', 'void', 'terrace', 'stairs'].includes(c.kind)) continue; if (doorTo(r, c, r.kind === 'terrace' ? K.terraceDoorW : K.doorW)) { ok = true; break; } } }
    if (!ok) warn.push(W('gen.warn.noDoor', { floor: name, room: r.name }));
  }
  // ---------- windows (rules s1..s4, w1) ----------
  const bx0 = b.x0, bx1 = b.x1, by0 = b.y0, by1 = b.y1; const openRooms = placed.filter((r) => r.kind === 'open' || r.kind === 'terrace' || r.kind === 'yard');
  const partyMin = val('checks.partySetback');
  const sideW = s.rules.w1 === false || s.setS >= partyMin, sideE = s.rules.w1 === false || (s.setS + (s.passage || 0)) >= partyMin;
  const extSides = (r) => {
    const sides = []; sides.segs = {};
    if (Math.abs(r.y - by0) < 1e-6) sides.push('N'); if (Math.abs(r.y + r.h - by1) < 1e-6) sides.push('S');
    if (sideW && Math.abs(r.x - bx0) < 1e-6) sides.push('W'); if (sideE && Math.abs(r.x + r.w - bx1) < 1e-6) sides.push('E');
    openRooms.forEach((o, k) => { if (o === r) return; const t = touches(r, o); if (t) { const key = t[0] + '*' + k; sides.push(key); sides.segs[key] = { len: t[1], off: t[2] }; } });
    return sides;
  };
  const north = ((180 - STREET_AZ[s.street] + (s.northAdj || 0)) % 360 + 360) % 360;
  const compassOf = (side) => { const screen = { N: 0, E: 90, S: 180, W: 270 }[side[0]]; return (screen - north + 360) % 360; };
  const isWest = (az) => az >= K.westFrom && az < K.westTo;
  const wfr = (s.mins.wfr || val('site.wfr')) / 100;
  for (const r of placed) {
    if (['part', 'open', 'stairs', 'garage', 'corridor', 'lobby', 'terrace', 'yard'].includes(r.kind)) continue;
    const area = placed.filter((q) => q.name === r.name || (q.kind === 'part' && q.group === r.name)).reduce((t, q) => t + q.w * q.h, 0);
    const sides = extSides(r); sides.rect = {}; for (const sd of sides) sides.rect[sd] = r;
    for (const pr of placed.filter((q) => q.kind === 'part' && q.group === r.name)) { const ps = extSides(pr); for (const sd of ps) { const key = sd + '#' + pr.name; sides.push(key); sides.rect[key] = pr; if (ps.segs[sd]) sides.segs[key] = ps.segs[sd]; } }
    if (!sides.length) { if (r.kind !== 'bath' && r.kind !== 'void' && !(large && r.kind === 'service' && /مخزن|غسيل|مغاسل/.test(r.name))) warn.push(W('gen.warn.noWindow', { floor: name, room: r.name })); continue; }
    const rectOf = (sd) => sides.rect[sd] || r; const segOf = (sd) => sides.segs[sd] || { len: (sd[0] === 'N' || sd[0] === 'S') ? rectOf(sd).w : rectOf(sd).h, off: 0 };
    if (r.kind === 'bath') { const sd = sides.find((x) => x.includes('*')) || sides[0]; const sg = segOf(sd); if (sg.len >= K.bathWinMinWall) openings.push({ room: r.name, side: sd[0], type: 'window', w: K.bathWin, h: K.bathWin, sill: K.bathSill, at: G(sg.off + sg.len / 2) }); continue; }
    // prefer the lightwell/garden, then non-west exterior sides (rule s2), west last
    sides.sort((p, q) => { const sc = (x) => (x.includes('*') ? 0 : (s.rules.s2 !== false && isWest(compassOf(x)) ? 2 : 1)); return sc(p) - sc(q); });
    // v3: the glass needed is rounded up and met in full (B rounded it to the nearest 0.1 m² and stopped 0.05 m² short)
    const winDone = v3 ? 1e-6 : K.winDone;
    let need = v3 ? UP(area * wfr) : G(area * wfr); const h = K.winH; let placedSides = 0;
    for (const sd of sides) {
      if (need <= winDone) break; const sg = segOf(sd); const maxW = Math.min(K.winMaxW, G(sg.len - K.winEndGap)); if (maxW < K.winMinW) continue;
      const share = (sides.length >= 2 && sd === sides[0]) ? Math.max(K.winMinW, need / h - K.crossVentKeep) : need / h;
      const westSmall = (s.rules.s2 !== false && isWest(compassOf(sd)) && sd === sides[sides.length - 1] && sides.length > 1);
      const count = westSmall ? 1 : Math.max(1, Math.min(K.winMaxCount, Math.ceil(share / K.winMaxW), Math.floor((sg.len - K.winEndGap) / K.winSpacing)));
      for (let k = 0; k < count; k++) {
        let w = Math.min(maxW, share / count); w = Math.max(K.winMinW, Math.ceil(w * 10 - 1e-9) / 10); const useW = westSmall ? Math.min(w, K.westMaxW) : w;
        const ww = count > 1 ? Math.max(K.winMinW, G(Math.min(useW, (sg.len - K.winEndGap * (count + 1)) / count))) : useW;
        openings.push({ room: rectOf(sd).name, side: sd[0], type: 'window', w: ww, h, sill: K.winSill, at: G(sg.off + sg.len * (k + 1) / (count + 1)) }); need = G(need - ww * h);
      }
      placedSides++;
    }
    if (v3 && sides.length >= 2) { // v3: a second window on another wall than the ones used (B could put it on the same wall)
      const used = new Set(openings.filter((o) => o.type === 'window' && (o.room === r.name || sides.some((x) => rectOf(x).name === o.room))).map((o) => o.room + '|' + o.side));
      const cand = sides.filter((x) => !used.has(rectOf(x).name + '|' + x[0])).map((x) => ({ x, sg: segOf(x) })).sort((p, q) => q.sg.len - p.sg.len)[0];
      if (cand) { const w = Math.min(K.secondWinW, G(cand.sg.len - 2 * K.doorMargin)); if (w >= K.winMinW - 1e-9) openings.push({ room: rectOf(cand.x).name, side: cand.x[0], type: 'window', w, h, sill: K.winSill, at: G(cand.sg.off + cand.sg.len / 2) }); }
    } else if (placedSides === 1 && sides.length >= 2) { const sd = sides[1]; const sg = segOf(sd); if (sg.len >= K.secondWinMinWall) openings.push({ room: rectOf(sd).name, side: sd[0], type: 'window', w: K.secondWinW, h, sill: K.winSill, at: G(sg.off + sg.len / 2) }); }
    if (need > winDone && r.kind !== 'service') warn.push(W('gen.warn.lowWindows', { floor: name, room: r.name, pct: wfr * 100, have: G(area * wfr - need), need: G(area * wfr) }));
  }
  for (const r of placed) {
    if (r.area && r.kind !== 'part' && !r.fixedW && !['lobby', 'corridor'].includes(r.kind)) {
      const a = placed.filter((q) => q.name === r.name || (q.kind === 'part' && q.group === r.name)).reduce((t, q) => t + q.w * q.h, 0);
      if (a > (['kitchen', 'hall', 'dining'].includes(r.kind) || r.ens ? K.oversizeLiving : K.oversizeOther) * r.area) warn.push(W('gen.warn.oversize', { floor: name, room: r.name, area: G(a), min: r.area }));
    }
  }
  return { name, rooms: rooms.map((r) => ({ name: r.name, type: r.type || 'room', kind: r.kind, x: r.x, y: r.y, w: r.w, h: r.h, group: r.group })), openings, bandDepths: depths, ...(addedRooms.length ? { added: addedRooms } : {}) };
}
