// "Fit the background image to the land" (B v2.8 `frameOfImage` + `fitUnderlay`, ported as pure functions; no DOM).
//
// B's method (house-plan-tool-v2.8.html, "image underlay"):
//   1. A pixel is ink when its mean of R, G, B is below 170, or when it is a strong colour (max − min > 70 and max > 120).
//      Alpha is ignored, as in B (B drew the image on a canvas first). Callers should flatten transparent images on white.
//   2. Count ink pixels in every row and every column.
//   3. The rows whose count is at least half of the largest row count are "long lines"; the first and the last of them are
//      the top and bottom of the drawing's outer frame (the outer walls). Same for columns → left and right.
//   4. The frame is stretched onto a target box in metres: the plot (0, 0, W, D) when land answers exist, else the outline
//      of the rooms drawn on that floor. x and y get separate scales, because scanned or resized plans are often stretched.
//
// One change from B, a design rule of v3 (not in B): B never reports "no frame" (with a blank or noisy image every row
// passes the "half of the largest" test, so B fits the whole image). frameOfImage returns null unless the longest row of
// ink covers at least `minLine` of the image width AND the longest column at least `minLine` of its height (default 0.25).
// minLine = 0 gives B's exact behaviour.

/** B's ink test for one RGB pixel. */
export const isInk = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return (r + g + b) / 3 < 170 || (mx - mn > 70 && mx > 120); };

/**
 * Find the outer frame of a drawing in an RGBA image.
 * @param img {width, height, data} with data = RGBA bytes (ImageData or any array-like of length width·height·4)
 * @param opts {minLine?: number} share of the width/height the longest ink row/column must cover (default 0.25; 0 = B)
 * @returns {{x0, x1, y0, y1, rowMax, colMax}|null} pixel bounds (x1, y1 exclusive), or null when no frame is found
 */
export function frameOfImage(img, { minLine = 0.25 } = {}) {
  const W = img && img.width | 0, H = img && img.height | 0; const d = img && img.data;
  if (!(W > 0 && H > 0) || !d || d.length < W * H * 4) return null;
  const rows = new Array(H).fill(0), cols = new Array(W).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (isInk(d[i], d[i + 1], d[i + 2])) { rows[y]++; cols[x]++; } }
  let rMax = 0, cMax = 0; for (const v of rows) if (v > rMax) rMax = v; for (const v of cols) if (v > cMax) cMax = v;
  if (rMax < minLine * W || cMax < minLine * H) return null;
  let y0 = -1, y1 = -1, x0 = -1, x1 = -1;
  for (let y = 0; y < H; y++) if (rows[y] >= 0.5 * rMax) { if (y0 < 0) y0 = y; y1 = y; }
  for (let x = 0; x < W; x++) if (cols[x] >= 0.5 * cMax) { if (x0 < 0) x0 = x; x1 = x; }
  if (y0 < 0 || x0 < 0 || x1 <= x0 || y1 <= y0) return null;
  return { x0, x1: x1 + 1, y0, y1: y1 + 1, rowMax: rMax, colMax: cMax };
}

const R = (v) => Math.round(v * 100) / 100; // B's R: 0.01

/** Target box for the fit, as B chose it: the plot when there are land answers (W, D > 0), else the box around the rooms
 *  of the floor. @returns {{x0, y0, x1, y1, basis: 'plot'|'rooms'}|null} */
export function fitTarget(site, rooms) {
  if (site && +site.W > 0 && +site.D > 0) return { x0: 0, y0: 0, x1: +site.W, y1: +site.D, basis: 'plot' };
  const P = (rooms || []).flatMap((r) => r.poly || []); if (!P.length) return null;
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const b = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), basis: 'rooms' };
  return b.x1 > b.x0 && b.y1 > b.y0 ? b : null;
}

/** B `fitUnderlay`: stretch the frame (pixels) onto the box (metres). dx, dy = plan position (m) of the image's top-left
 *  pixel. @returns {{pxPerM, pxPerMy, dx, dy}} */
export function fitFrameToBox(frame, box) {
  const pxPerM = (frame.x1 - frame.x0) / (box.x1 - box.x0), pxPerMy = (frame.y1 - frame.y0) / (box.y1 - box.y0);
  return { pxPerM, pxPerMy, dx: R(box.x0 - frame.x0 / pxPerM), dy: R(box.y0 - frame.y0 / pxPerMy) };
}

/** Scale by two points (v3: the first point stays where it is on the plan). p1, p2 = plan points (m) picked on the image;
 *  real = their true distance (m). Both scales change by the same factor, so a stretch found by the fit is kept.
 *  @returns {{pxPerM, pxPerMy?, dx, dy}|null} null when the points coincide or the distance is not positive */
export function scaleByTwoPoints(u, p1, p2, real) {
  const dPlan = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); if (!(dPlan > 1e-9) || !(real > 0)) return null;
  const k = dPlan / real; const sx = u.pxPerM, sy = u.pxPerMy || u.pxPerM;
  const px = (p1[0] - u.dx) * sx, py = (p1[1] - u.dy) * sy; // image pixel under the first point
  const out = { pxPerM: sx * k, dx: R(p1[0] - px / (sx * k)), dy: R(p1[1] - py / (sy * k)) };
  if (u.pxPerMy) out.pxPerMy = sy * k;
  return out;
}
