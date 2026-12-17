// Large plots use their land (src/core/calc/fit.js useLand, generator.js site.large; reviewer's rules for plots over
// gen.large.minPlot): a service strip behind the house instead of a back yard, no inner garden, light wells within
// gen.large.wellMax where daylight allows, added rooms named in a note, the coverage said; small plots unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simpleProject } from '../../src/core/simple/index.js';
import { runChecks } from '../../src/core/calc/checks.js';
import { val } from '../../src/core/assumptions/registry.js';
import { t } from '../../src/i18n/index.js';
import { signedArea, bbox } from '../../src/core/geometry/polygon.js';

const make = (W, D, city, bedrooms, floors, extra = {}) => simpleProject({ W, D, city, bedrooms }, { 'site.defaults': { ...val('site.defaults'), floors }, ...extra });
const A = (q) => Math.abs(signedArea(q.poly));
const BACK = /حوش خلفي|حديقة خلفية|ممر خدمة خلفي/;

for (const [W, D, city, floors] of [[15, 30, 'IQ-BGW', 1], [15, 30, 'IQ-BGW', 2], [20, 30, 'IQ-BGW', 1], [20, 30, 'IQ-BGW', 2], [25, 40, 'IQ-BGW', 1], [20, 30, 'KW-KWI', 2], [25, 40, 'KW-KWI', 2]]) {
  test(`${W} × ${D} ${city}, ${floors} floor(s), 3 bedrooms: the land is used, every check passes, the notes say how`, () => {
    const r = make(W, D, city, 3, floors); const p = r.project; assert.ok(p);
    const bad = runChecks(p, { overrides: p.assumptions || {} }).filter((c) => c.status === 'bad'); assert.deepEqual(bad.map((c) => `${c.key} ${c.room}`), []);
    const g = p.floors[0].rooms; const gulf = city !== 'IQ-BGW'; const L = val('gen.large');
    // no back yard: the house starts at the service strip (Iraq) or the rear setback (Gulf, already deeper than the strip)
    assert.ok(!g.some((q) => /حوش خلفي|حديقة خلفية/.test(q.name)), 'no back yard');
    const houseY0 = Math.min(...g.filter((q) => !BACK.test(q.name)).map((q) => bbox(q.poly).y0));
    assert.ok(houseY0 <= (gulf ? 3 : L.backStrip) + 1e-6, `house starts ${houseY0} m from the back`);
    // no inner garden; every light well within the cap
    assert.ok(!g.some((q) => /حديقة داخلية/.test(q.name)), 'no inner garden');
    for (const q of g.filter((x) => x.type === 'shaft' && !BACK.test(x.name))) assert.ok(A(q) <= L.wellMax + 0.05, `${q.name} ${A(q)} m²`);
    // the bedrooms asked for are there; the notes say the coverage and the added rooms, in both languages
    assert.equal(p.floors.flatMap((F) => F.rooms).filter((q) => q.kind === 'bed' && !/ضيوف|·/.test(q.name)).length, 3); // a room's « ·» parts carry its kind
    const note = r.warnings.find((w) => w.key === 'gen.warn.large'); assert.ok(note, 'land note');
    const built = g.filter((q) => q.type !== 'shaft' && q.type !== 'open').reduce((s, q) => s + A(q), 0);
    assert.ok(Math.abs(note.params.cov - Math.round(built / (W * D) * 100)) <= 1, `coverage ${note.params.cov} %`);
    const added = r.warnings.find((w) => w.key === 'gen.warn.added');
    if (added) for (const nm of added.params.rooms) assert.ok(g.some((q) => q.name === nm), `${nm} is on the ground floor`);
    for (const w of [note, added].filter(Boolean)) for (const lang of ['ar', 'en']) assert.ok(t(w, lang).length > 30, `${w.key} ${lang}`);
    // stairs and light wells over each other on every floor
    if (floors > 1) for (const nm of ['درج', 'منور', 'منور 2']) {
      const xs = p.floors.map((F) => F.rooms.find((q) => q.name === nm)).filter(Boolean).map((q) => bbox(q.poly).x0.toFixed(2));
      assert.ok(new Set(xs).size <= 1, `${nm} stacked: ${xs}`);
    }
  });
}

test('a small plot (10 × 20) is drawn as before: no land note, no service strip', () => {
  for (const floors of [1, 2]) {
    const r = make(10, 20, 'IQ-BGW', 3, floors); assert.ok(r.project);
    assert.ok(!r.warnings.some((w) => /^gen\.warn\.(large|added|largeKept)$/.test(w.key)));
    assert.ok(!r.project.floors[0].rooms.some((q) => q.name === 'ممر خدمة خلفي'));
  }
});

test('the large-plot layout is a design rule the user can edit: a higher gen.large.minPlot keeps the old layout', () => {
  const r = make(20, 30, 'IQ-BGW', 3, 1, { 'gen.large': { ...val('gen.large'), minPlot: 1e9 } });
  assert.ok(!r.warnings.some((w) => w.key === 'gen.warn.large'));
  assert.ok(r.project.floors[0].rooms.some((q) => /حوش خلفي|حديقة/.test(q.name)), 'back yard or garden as before');
});
