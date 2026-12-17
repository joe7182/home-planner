// Plane polygon helpers. Coordinates in metres, plan axes: x to the right, y down (screen convention, as in v2 A and B).
// Ported from B (house-plan-tool v2.8) with no change in behaviour except being pure functions.

export const EPS = 1e-6;
/** Round to 0.01 m (B's R). */
export const r2 = (v) => Math.round(v * 100) / 100;
/** Round to 1e-6 and normalise −0 to 0 (B's rnd6). */
export const r6 = (v) => { const x = Math.round(v * 1e6) / 1e6; return x === 0 ? 0 : x; };

export function rectPoly(x, y, w, h) {
  return [[x, y], [r2(x + w), y], [r2(x + w), r2(y + h)], [x, r2(y + h)]];
}

export function signedArea(P) {
  let s = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
export const area = (P) => Math.abs(signedArea(P));

export function centroid(P) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length]; const c = p[0] * q[1] - q[0] * p[1];
    a += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c;
  }
  a /= 2;
  if (Math.abs(a) < 1e-12) { const b = bbox(P); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }
  return [cx / (6 * a), cy / (6 * a)];
}

export function bbox(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Even-odd point in polygon. */
export function inPoly(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}

export function perimeter(P) {
  let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s;
}

export function isConvex(P) {
  let sg = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length];
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(z) < 1e-12) continue;
    if (!sg) sg = Math.sign(z); else if (Math.sign(z) !== sg) return false;
  }
  return true;
}

/** Convex pieces of a simple polygon (ear clipping); a convex polygon stays one piece. */
export function convexPieces(P) {
  if (isConvex(P)) return [P.map((p) => [...p])];
  const pts = P.map((p) => [...p]); const ccw = signedArea(pts) > 0; const idx = pts.map((_, i) => i); const out = []; let guard = 0;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (idx.length > 3 && guard++ < 500) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      const a = pts[i0], b = pts[i1], c = pts[i2]; const z = cr(a, b, c);
      if (ccw ? z <= 1e-12 : z >= -1e-12) continue;
      let inside = false;
      for (const j of idx) {
        if (j === i0 || j === i1 || j === i2) continue; const p = pts[j];
        const d1 = cr(a, b, p), d2 = cr(b, c, p), d3 = cr(c, a, p);
        if (ccw ? (d1 >= -1e-12 && d2 >= -1e-12 && d3 >= -1e-12) : (d1 <= 1e-12 && d2 <= 1e-12 && d3 <= 1e-12)) { inside = true; break; }
      }
      if (inside) continue;
      out.push([a, b, c]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx.map((i) => pts[i]));
  return out;
}

/** Part of convex polygon P on the side of line a→b where sg·cross ≥ 0. */
export function clipHalf(P, a, b, sg) {
  const out = []; const side = (p) => sg * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length]; const sp = side(p), sq = side(q);
    if (sp >= -1e-12) out.push(p);
    if ((sp > 1e-12 && sq < -1e-12) || (sp < -1e-12 && sq > 1e-12)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out.length >= 3 && area(out) > 1e-9 ? out : [];
}

/** Convex P minus convex C → convex pieces (exact). */
export function subtractConvex(P, C) {
  const sg = signedArea(C) > 0 ? 1 : -1; const out = []; let rest = P;
  for (let i = 0; i < C.length && rest.length; i++) {
    const a = C[i], b = C[(i + 1) % C.length]; const o = clipHalf(rest, a, b, -sg); if (o.length) out.push(o); rest = clipHalf(rest, a, b, sg);
  }
  return out;
}

/** Smallest distance between two parallel lines enclosing P (= min(w,h) for an axis rectangle). */
export function minWidth(P) {
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-9) continue;
    const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; let lo = Infinity, hi = -Infinity;
    for (const p of P) { const d = (p[0] - a[0]) * nx + (p[1] - a[1]) * ny; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    best = Math.min(best, hi - lo);
  }
  return best;
}

/** Polygon moved inward by d on every edge (miter joints); null if it collapses. */
export function inset(P, d) {
  const n = P.length, sg = signedArea(P) > 0 ? 1 : -1; const L = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1e-9) return null;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len; const nx = -uy * sg, ny = ux * sg; L.push({ x: a[0] + nx * d, y: a[1] + ny * d, ux, uy });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = L[(i + n - 1) % n], B = L[i]; const den = A.ux * B.uy - A.uy * B.ux;
    if (Math.abs(den) < 1e-9) { out.push([B.x, B.y]); continue; }
    const t = ((B.x - A.x) * B.uy - (B.y - A.y) * B.ux) / den; out.push([A.x + A.ux * t, A.y + A.uy * t]);
  }
  const a0 = signedArea(P), a1 = signedArea(out);
  if (Math.sign(a0) !== Math.sign(a1) || Math.abs(a1) < 0.3) return null;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], c = out[i], e = out[(i + 1) % n];
    if (((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1])) <= 0) return null;
  }
  return out;
}

/** True if P and Q share a piece of wall (collinear edges, overlap > 5 cm). */
export function sharesEdge(P, Q) {
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    for (let j = 0; j < Q.length; j++) {
      const c = Q[j], d = Q[(j + 1) % Q.length];
      if (Math.abs((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) > 1e-4 || Math.abs((d[0] - a[0]) * uy - (d[1] - a[1]) * ux) > 1e-4) continue;
      const t1 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, t2 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy;
      if (Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2)) > 0.05) return true;
    }
  }
  return false;
}

/** Is P an axis-aligned rectangle (4 corners)? */
export function isAxisRect(P) {
  if (P.length !== 4) return false;
  for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; if (Math.abs(a[0] - b[0]) > 1e-9 && Math.abs(a[1] - b[1]) > 1e-9) return false; }
  return true;
}
