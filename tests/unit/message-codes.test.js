// Messages in the app get their words bidi-isolated (FSI…PDI, src/ui/app.js) before they reach the text. A message that
// looks up a code (a point type, a rule, a material) must look it up bare, or the code itself reaches the screen: the
// release-candidate review found «⁨socket⁩ (⁨f0/r20/socket1⁩): ⁨opening⁩» in the electrical tab. Here: those messages
// with isolated parameters, and every message of the shipped example, in both languages, carry no code and no id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DICTS } from '../../src/i18n/index.js';
import { importPlan } from '../../src/core/model/import.js';
import { getResults } from '../../src/core/results/index.js';

const iso = (v) => (typeof v === 'string' && /\p{L}/u.test(v) ? '\u2068' + v + '\u2069' : Array.isArray(v) ? v.map(iso) : v);
const say = (lang, key, params) => DICTS[lang][key](Object.fromEntries(Object.entries(params).map(([k, v]) => [k, iso(v)]))).replace(/[\u2068\u2069]/g, '');
const ID = /\bf\d+\/r\d+|\bf\d+\/board\b/;

test('a point rule message names the point and the rule in words, without its id', () => {
  const p = { floor: 'الأرضي', room: 'موقف سيارة', point: 'f0/r20/socket1', rule: 'socket', rules: ['opening'], user: false };
  const ar = say('ar', 'elp.w.rule', p), en = say('en', 'elp.w.rule', p);
  assert.ok(ar.includes('فيش') && ar.includes('داخل فتحة باب أو قريبة منها'), ar);
  assert.ok(en.includes('socket') && en.includes('in or too near a door opening'), en);
  for (const s of [ar, en]) assert.ok(!ID.test(s) && !s.includes('opening)') && !/\(\s*\)/.test(s), s);
  assert.ok(!/[A-Za-z]/.test(ar), `no Latin letters in the Arabic: ${ar}`);
  // a rule the words do not know yet says so in words, not as a code
  assert.ok(!say('en', 'elp.w.rule', { ...p, rules: ['newRule'] }).includes('newRule'));
});

test('a moved point that lost its wall is named by kind and room, not by id', () => {
  for (const key of ['elp.w.dropped', 'elp.w.droppedSwitch', 'elp.w.droppedFurniture']) {
    const p = { floor: 'الأول', point: key.endsWith('Furniture') ? 'f1/r3/bed#0' : 'f1/r3/light2', room: 'غرفة نوم 1', type: key.endsWith('Furniture') ? 'bed' : 'light' };
    const ar = say('ar', key, p), en = say('en', key, p);
    for (const s of [ar, en]) { assert.ok(!ID.test(s) && !s.includes('#0'), s); assert.ok(s.includes('غرفة نوم 1'), s); }
    assert.ok(!/[A-Za-z]/.test(ar), ar);
  }
});

test('a wall layer line names its material in words', () => {
  const ar = say('ar', 'trace.layer', { mat: 'mortarCement', mm: 12, lambda: 0.99 }), en = say('en', 'trace.layer', { mat: 'mortarCement', mm: 12, lambda: 0.99 });
  assert.ok(ar.startsWith('مونة') && en.startsWith('cement-sand mortar'), `${ar} | ${en}`);
});

test('every message of the shipped example, isolated as the app does, carries no code or id in either language', () => {
  const raw = fs.readFileSync(new URL('../../src/ui/examples/sample-10x20.json', import.meta.url), 'utf8');
  const R = getResults(importPlan(raw).project); const out = [];
  const walk = (o, d) => { if (!o || d > 7 || typeof o !== 'object') return; if (Array.isArray(o)) { for (const x of o) walk(x, d + 1); return; } if (typeof o.key === 'string' && o.params && DICTS.ar[o.key] !== undefined) out.push(o); for (const k in o) walk(o[k], d + 1); };
  for (const k of ['checks', 'electrical', 'ampere', 'cooling', 'quantities', 'solar', 'glass', 'sun', 'lighting']) { const v = typeof R[k] === 'function' ? R[k]() : R[k]; walk(v, 0); }
  assert.ok(out.length > 50, `messages found: ${out.length}`);
  for (const m of out) for (const lang of ['ar', 'en']) {
    const f = DICTS[lang][m.key]; if (typeof f !== 'function') continue; const s = say(lang, m.key, m.params);
    assert.ok(!ID.test(s) && !/undefined|NaN|\[object/.test(s), `${lang} ${m.key}: ${s}`);
    if (lang === 'en') assert.ok(!/\b[a-z]+[A-Z][a-zA-Z]*\b/.test(s), `a code in ${m.key}: ${s}`);
  }
});
