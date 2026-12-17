// Fit-to-land (B v2.8 frameOfImage + fitUnderlay), pure port in src/core/geometry/fitland.js. Synthetic RGBA images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameOfImage, fitFrameToBox, fitTarget, scaleByTwoPoints, isInk } from '../../src/core/geometry/fitland.js';

// deterministic pseudo-random numbers (no Math.random: same image every run)
const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function image(W, H, bg = [255, 255, 255]) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { data[i * 4] = bg[0]; data[i * 4 + 1] = bg[1]; data[i * 4 + 2] = bg[2]; data[i * 4 + 3] = 255; }
  const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; };
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, c); };
  return { width: W, height: H, data, set, rect };
}
const BLACK = [20, 20, 20];
/** A plan drawing: outer walls as a frame `t` px thick, two inner walls, a door gap in the bottom wall. */
function plan(W, H, f, t = 4) {
  const im = image(W, H);
  im.rect(f.x0, f.y0, f.x1, f.y0 + t, BLACK); im.rect(f.x0, f.y1 - t, f.x1, f.y1, BLACK); // top, bottom
  im.rect(f.x0, f.y0, f.x0 + t, f.y1, BLACK); im.rect(f.x1 - t, f.y0, f.x1, f.y1, BLACK); // left, right
  const mx = Math.round((f.x0 + f.x1) / 2), my = Math.round((f.y0 + f.y1) / 2);
  im.rect(mx, f.y0, mx + 2, my, BLACK); im.rect(f.x0, my, mx, my + 2, BLACK); // inner walls (shorter than the frame)
  im.rect(mx + 10, f.y1 - t, mx + 30, f.y1, [255, 255, 255]); // door gap in the outer wall
  return im;
}
function noise(im, density, seed) {
  const r = rng(seed); for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) if (r() < density) { const g = Math.floor(r() * 120); im.set(x, y, [g, g, g]); }
  return im;
}

test('ink test is B\'s: dark (mean < 170) or a strong colour', () => {
  assert.equal(isInk(0, 0, 0), true); assert.equal(isInk(169, 169, 169), true); assert.equal(isInk(170, 170, 170), false);
  assert.equal(isInk(255, 255, 255), false); assert.equal(isInk(220, 60, 60), true); assert.equal(isInk(200, 190, 170), false);
});

test('a clean rectangular frame is found exactly (x1, y1 exclusive)', () => {
  const f = { x0: 40, y0: 30, x1: 360, y1: 230 };
  const got = frameOfImage(plan(400, 260, f));
  assert.deepEqual({ x0: got.x0, x1: got.x1, y0: got.y0, y1: got.y1 }, f);
});

test('the frame is still found with 2 % salt noise and a coloured title strip outside it', () => {
  const f = { x0: 52, y0: 48, x1: 541, y1: 371 };
  const im = noise(plan(600, 420, f, 5), 0.02, 7);
  im.rect(60, 395, 200, 405, [30, 60, 200]); // blue text-like strip below the drawing (shorter than half the frame)
  const got = frameOfImage(im);
  for (const k of ['x0', 'x1', 'y0', 'y1']) assert.ok(Math.abs(got[k] - f[k]) <= 1, `${k}: ${got[k]} vs ${f[k]}`);
});

test('no frame: a blank image and an image of scattered noise give null (v3 guard); B\'s raw rule would fit the whole image', () => {
  assert.equal(frameOfImage(image(200, 150)), null);
  assert.equal(frameOfImage(noise(image(300, 200), 0.05, 3)), null);
  const raw = frameOfImage(image(200, 150), { minLine: 0 }); // B: every row passes "≥ half of the largest (0)"
  assert.deepEqual({ x0: raw.x0, x1: raw.x1, y0: raw.y0, y1: raw.y1 }, { x0: 0, x1: 200, y0: 0, y1: 150 });
  assert.equal(frameOfImage({ width: 0, height: 0, data: [] }), null);
  assert.equal(frameOfImage({ width: 10, height: 10, data: new Uint8Array(12) }), null, 'short data');
});

test('fit to the plot: frame stretched onto (0, 0, W, D) with separate x/y scales, B formulas', () => {
  const frame = { x0: 40, y0: 30, x1: 360, y1: 230 };
  const box = fitTarget({ W: 16, D: 10 }, []); assert.equal(box.basis, 'plot');
  const u = fitFrameToBox(frame, box);
  assert.equal(u.pxPerM, 20); assert.equal(u.pxPerMy, 20); assert.equal(u.dx, -2); assert.equal(u.dy, -1.5);
  // the frame corners land on the plot corners
  assert.equal(u.dx + frame.x0 / u.pxPerM, 0); assert.equal(u.dy + frame.y1 / u.pxPerMy, 10);
  const s = fitFrameToBox(frame, { x0: 0, y0: 0, x1: 16, y1: 8 }); assert.equal(s.pxPerMy, 25); // a stretched scan
});

test('fit target without land answers: the box around the rooms of the floor (B), null when there are none', () => {
  const rooms = [{ poly: [[2, 3], [6, 3], [6, 7], [2, 7]] }, { poly: [[6, 3], [9, 3], [9, 5]] }];
  assert.deepEqual(fitTarget(null, rooms), { x0: 2, y0: 3, x1: 9, y1: 7, basis: 'rooms' });
  assert.deepEqual(fitTarget({ W: 0, D: 0 }, rooms).basis, 'rooms');
  assert.equal(fitTarget(null, []), null);
  const u = fitFrameToBox({ x0: 100, y0: 50, x1: 380, y1: 210 }, fitTarget(null, rooms));
  assert.equal(u.pxPerM, 40); assert.equal(u.dx, 2 - 100 / 40); assert.equal(u.dy, 3 - 50 / 40);
});

test('scale by two points keeps the first point fixed and scales both axes by real/plan distance', () => {
  const u = { pxPerM: 40, dx: 1, dy: 2 };
  const p1 = [3, 4], p2 = [7, 4]; // 4 m apart on the plan; really 5 m
  const s = scaleByTwoPoints(u, p1, p2, 5);
  assert.equal(s.pxPerM, 32); assert.equal(s.pxPerMy, undefined);
  // the image pixel under p1 before = after
  const pxBefore = [(p1[0] - u.dx) * u.pxPerM, (p1[1] - u.dy) * u.pxPerM], pxAfter = [(p1[0] - s.dx) * s.pxPerM, (p1[1] - s.dy) * s.pxPerM];
  assert.ok(Math.abs(pxBefore[0] - pxAfter[0]) < 0.5 && Math.abs(pxBefore[1] - pxAfter[1]) < 0.5);
  // p2 is now 5 m from p1 in image terms
  assert.ok(Math.abs(Math.hypot(...[p2[0] - p1[0], p2[1] - p1[1]]) * u.pxPerM / s.pxPerM - 5) < 1e-9);
  const t = scaleByTwoPoints({ pxPerM: 20, pxPerMy: 25, dx: 0, dy: 0 }, [0, 0], [0, 2], 4); assert.equal(t.pxPerM, 10); assert.equal(t.pxPerMy, 12.5);
  assert.equal(scaleByTwoPoints(u, p1, p1, 5), null); assert.equal(scaleByTwoPoints(u, p1, p2, 0), null);
});
