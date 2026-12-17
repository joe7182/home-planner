// Store: undo/redo, drag gestures as one step, refusal of invalid results, file-save status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/app/store.js';
import * as O from '../../src/core/model/ops.js';

const fresh = () => { const r = O.addRoom(O.newProject(), 0, { name: 'A', x: 0, y: 0, w: 4, h: 3 }); return { p: r.project, a: r.id }; };

test('dispatch, undo, redo; a new change clears redo', () => {
  const { p, a } = fresh(); const s = createStore(p);
  assert.ok(s.dispatch((q) => O.updateRoom(q, 0, a, { name: 'B' }), 'rename').ok);
  assert.equal(s.get().floors[0].rooms[0].name, 'B'); assert.equal(s.undoLabel(), 'rename');
  assert.ok(s.undo()); assert.equal(s.get().floors[0].rooms[0].name, 'A');
  assert.ok(s.redo()); assert.equal(s.get().floors[0].rooms[0].name, 'B');
  s.undo(); s.dispatch((q) => O.moveRooms(q, 0, [a], 1, 0), 'move'); assert.equal(s.canRedo(), false);
});

test('a drag of many small moves is one undo step', () => {
  const { p, a } = fresh(); const s = createStore(p);
  s.beginGesture('drag'); for (let i = 0; i < 10; i++) s.dispatch((q) => O.moveRooms(q, 0, [a], 0.1, 0), 'step'); s.endGesture();
  assert.equal(s.get().floors[0].rooms[0].poly[0][0], 1);
  s.undo(); assert.equal(s.get().floors[0].rooms[0].poly[0][0], 0); assert.equal(s.canUndo(), false);
});

test('an op that throws or gives an invalid project changes nothing', () => {
  const { p, a } = fresh(); const s = createStore(p); const before = s.get();
  assert.equal(s.dispatch((q) => O.updateRoom(q, 0, 'zz', { name: 'x' })).ok, false);
  assert.equal(s.dispatch((q) => ({ ...q, wallH: 50 })).ok, false); // validator: wallH 2–8
  assert.equal(s.get(), before); assert.equal(s.canUndo(), false);
});

test('undo history is limited; save status shows unsaved changes since the last file save', () => {
  const { p, a } = fresh(); const s = createStore(p, { limit: 5 });
  for (let i = 0; i < 8; i++) s.dispatch((q) => O.moveRooms(q, 0, [a], 1, 0));
  let n = 0; while (s.undo()) n++; assert.equal(n, 5);
  assert.equal(s.status().unsavedToFile, true); s.markSavedToFile(new Date(0)); assert.equal(s.status().unsavedToFile, false);
  s.redo(); assert.equal(s.status().unsavedToFile, true); assert.equal(s.status().lastSavedToFile.getTime(), 0);
});

test('cancel a drag: the project returns to its start and no undo step is left (earlier steps untouched)', () => {
  const { p, a } = fresh(); const s = createStore(p);
  s.dispatch((q) => O.updateRoom(q, 0, a, { name: 'B' }), 'rename');
  s.beginGesture('drag'); s.dispatch((q) => O.moveRooms(q, 0, [a], 1, 0)); assert.equal(s.cancelGesture(), true);
  assert.equal(s.get().floors[0].rooms[0].poly[0][0], 0); assert.equal(s.undoLabel(), 'rename');
  s.beginGesture('drag'); assert.equal(s.cancelGesture(), false, 'a drag that changed nothing'); assert.equal(s.undoLabel(), 'rename');
});
