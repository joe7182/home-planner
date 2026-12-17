// Worked examples for the plan checks: docs/worked-examples/checks.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runChecks as runChecksCore } from '../../src/core/calc/checks.js';
import { renderCheck } from '../../src/i18n/index.js';
const runChecks = (p, o) => runChecksCore(p, o).map((r) => ({ ...r, ...renderCheck(r, 'ar') }));
import { defaultSite } from '../../src/core/calc/generator.js';
import { rectPoly } from '../../src/core/geometry/polygon.js';

// rectPoly edges: 0 = north (west→east), 1 = east, 2 = south (east→west), 3 = west (south→north); `at` = centre along the edge
const room = (id, name, kind, x, y, w, h) => ({ id, name, type: 'room', kind, poly: rectPoly(x, y, w, h) });
const win = (id, roomId, edge, at, w, h) => ({ id, room: roomId, edge, at, type: 'window', w, h, sill: 0.9, swing: 1 });
const door = (id, roomId, edge, at) => ({ id, room: roomId, edge, at, type: 'door', w: 0.9, h: 2.1, sill: 0, swing: 1 });
const project = (rooms, openings, site = null) => ({ wallH: 3, site, floors: [{ id: 'f0', name: 'الأرضي', rooms, openings }] });
const pick = (res, key, roomName) => res.find((r) => r.key === key && (roomName == null || r.room === roomName));

test('C1 one bedroom, one window, one outside door', () => {
  const res = runChecks(project([room('r1', 'غرفة نوم', 'bed', 0, 0, 4, 3)], [win('o1', 'r1', 0, 2, 1.2, 1.2), door('o2', 'r1', 2, 2)]));
  assert.deepEqual(res.map((r) => [r.key, r.status, r.text]), [
    ['site.missing', 'warn', 'لم تُدخل الأرض'],
    ['area.min', 'ok', '12.0 م² / 12'],
    ['bed.minDim', 'ok', '3.0 م'],
    ['window.ratio', 'ok', '12% (1.44 م²)'],
    ['vent.cross', 'warn', 'شباك + باب خارجي'],
    ['entry.extDoor', 'ok', '1 باب'],
    ['access.fromEntry', 'ok', 'نعم'],
  ]);
  assert.ok(Math.abs(pick(res, 'window.ratio').value - 0.12) < 1e-12);
});

test('C2 a bath and a store entered only through a bedroom', () => {
  const rooms = [room('r1', 'غرفة نوم', 'bed', 0, 0, 4, 4), room('r2', 'حمام', 'bath', 4, 0, 2, 2), { ...room('r3', 'مخزن', 'service', 4, 2, 2, 2), role: 'storage' }];
  const ops = [win('o1', 'r1', 0, 2, 1.5, 1.2), door('o2', 'r1', 2, 2), door('o3', 'r2', 3, 1), door('o4', 'r3', 3, 1)];
  const res = runChecks(project(rooms, ops));
  assert.equal(pick(res, 'area.min', 'غرفة نوم').text, '16.0 م² / 12');
  assert.equal(pick(res, 'window.ratio', 'غرفة نوم').text, '11% (1.80 م²)');
  assert.equal(pick(res, 'area.min', 'حمام').text, '4.0 م² / 3.5');
  assert.equal(pick(res, 'area.min', 'مخزن'), undefined); assert.equal(pick(res, 'window.ratio', 'مخزن'), undefined);
  assert.ok(res.filter((r) => r.key === 'access.fromEntry').every((r) => r.status === 'ok'));
  assert.deepEqual([pick(res, 'access.notViaBed', 'حمام').status, pick(res, 'access.notViaBed', 'حمام').text], ['ok', 'حمام ملحق (مقبول)']);
  assert.deepEqual([pick(res, 'access.notViaBed', 'مخزن').status, pick(res, 'access.notViaBed', 'مخزن').text], ['bad', 'الطريق الوحيد عبر غرفة نوم']);
});

test('C3 a window on the wall shared with the neighbour (rule w1)', () => {
  const site = { ...defaultSite('iraq'), W: 8, D: 10, setS: 0, setB: 0, setF: 0, garden: 0, passage: 0 };
  const res = runChecks(project([room('r1', 'صالة', 'living', 0, 0, 8, 5)], [win('o1', 'r1', 3, 2.5, 1.2, 1.2), door('o2', 'r1', 2, 4)], site));
  assert.deepEqual([pick(res, 'party.window').status, pick(res, 'party.window').text], ['bad', 'شباك 1.2×1.2 على الجدار الأيسر']);
  assert.equal(pick(res, 'area.min').text, '40.0 م² / 20');
  assert.deepEqual([pick(res, 'window.ratio').status, pick(res, 'window.ratio').text], ['bad', '4% (1.44 م²)']);
  assert.equal(pick(res, 'site.setbacks').status, 'ok');
  assert.equal(pick(res, 'site.coverage').text, '40.0 من 80.0 م² (50%)');
  assert.equal(pick(res, 'site.missing'), undefined);
});

test('C-note (Phase 6b): cross ventilation of a room with one usable outside wall is a note, not a warning', () => {
  // a 4 × 4 bedroom with rooms west, east and south of it: only its north wall is outside. One window there → it cannot
  // be cross-ventilated by its layout → 'note' (v3); B said 'warn'
  const below = room('r4', 'ممر', 'corridor', 0, 4, 12, 1.2);
  const rooms = [room('r1', 'غرفة نوم', 'bed', 4, 0, 4, 4), room('r2', 'صالة', 'living', 0, 0, 4, 4), room('r3', 'مطبخ', 'kitchen', 8, 0, 4, 4), below];
  const ops = [win('o1', 'r1', 0, 2, 1.2, 1.2), door('o2', 'r1', 2, 2)];
  const v3 = pick(runChecks(project(rooms, ops)), 'vent.cross', 'غرفة نوم'); const B = pick(runChecks(project(rooms, ops), { mode: 'B' }), 'vent.cross', 'غرفة نوم');
  assert.equal(v3.status, 'note'); assert.equal(B.status, 'warn'); assert.equal(v3.exteriorWalls, 1);
  // a second outside wall shorter than checks.minWindowWall (1.0 m) cannot take a window: still one usable wall → note
  const sliver = [room('r1', 'غرفة نوم', 'bed', 4, 0, 4, 4), room('r2', 'صالة', 'living', 0, 0, 4, 4), room('r3', 'مطبخ', 'kitchen', 8, 0, 4, 3.2), below];
  assert.equal(pick(runChecks(project(sliver, ops)), 'vent.cross', 'غرفة نوم').status, 'note');
  // two usable outside walls (north and east) and a window on one only: the layout could do better → 'bad'
  const corner = [room('r1', 'غرفة نوم', 'bed', 4, 0, 4, 4), room('r2', 'صالة', 'living', 0, 0, 4, 4), below];
  assert.equal(pick(runChecks(project(corner, ops)), 'vent.cross', 'غرفة نوم').status, 'bad');
  assert.equal(pick(runChecks(project(corner, [...ops, win('o3', 'r1', 1, 2, 1.2, 1.2)])), 'vent.cross', 'غرفة نوم').status, 'ok');
});
