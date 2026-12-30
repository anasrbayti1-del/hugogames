// Geometrie aus Formeln: Drehkörper, abgerundete Quader, ausgestanzte Formen
import { cross, dir, norm, point } from './math.js';
import { rgb } from './stage.js';

export function lathe(prof, seg = 48) {
  // Scharfe Kanten (über 35 Grad) bekommen eigene Normalen
  const seg2 = prof.slice(1).map((b, i) => { const a = prof[i], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; });
  const rows = [];
  for (let i = 0; i < seg2.length; i++) {
    const mix = (j) => { const s = seg2[j]; if (!s) return seg2[i]; const c = s[0] * seg2[i][0] + s[1] * seg2[i][1]; if (c < 0.82) return seg2[i]; const m = [s[0] + seg2[i][0], s[1] + seg2[i][1]], l = Math.hypot(...m); return [m[0] / l, m[1] / l]; };
    rows.push([prof[i], mix(i - 1)], [prof[i + 1], mix(i + 1)]);
  }
  const p = [], n = [], u = [], ix = [], W = seg + 1;
  for (const [[r, y], [nr, ny]] of rows) for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(r * c, y, r * s); n.push(nr * c, ny, nr * s); u.push(0.5 + c * r * 0.5, 0.5 + s * r * 0.5); }
  for (let r = 0; r < rows.length; r += 2) for (let k = 0; k < seg; k++) { const a = r * W + k, b = a + W; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  return { p, n, u, i: ix };
}
export function box(w, h, d, r = 0.08, k = 4, atlas = false) {
  const H = [w / 2, h / 2, d / 2], p = [], n = [], u = [], ix = []; r = Math.min(r, ...H);
  const axis = (L) => { const a = []; for (let i = 0; i <= k; i++) a.push(-L + r - r * Math.tan(((1 - i / k) * Math.PI) / 4)); return [...a, ...a.map((v) => -v).reverse()]; };
  const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]]; // u-, v-, Normalachse, Seite
  faces.forEach(([a, b, c, s], f) => {
    const A = axis(H[a]), B = axis(H[b]), o = p.length / 3;
    for (const y of B) for (const x of A) {
      const q = []; q[a] = x; q[b] = y; q[c] = H[c] * s;
      const inn = q.map((v, i) => Math.max(-H[i] + r, Math.min(H[i] - r, v))), m = norm(q.map((v, i) => v - inn[i]));
      p.push(...inn.map((v, i) => v + m[i] * r)); n.push(...m);
      const uu = (x * (s > 0 ? 1 : -1)) / H[a] / 2 + 0.5, vv = 0.5 - y / H[b] / 2;
      if (atlas) u.push(((f % 3) + uu) / 3, ((f / 3 | 0) + vv) / 2); else u.push(uu, vv);
    }
    const W = A.length; for (let y = 0; y < B.length - 1; y++) for (let x = 0; x < W - 1; x++) { const i = o + y * W + x; ix.push(...(s > 0 ? [i, i + 1, i + W, i + 1, i + W + 1, i + W] : [i, i + W, i + 1, i + 1, i + W, i + W + 1])); }
  });
  return { p, n, u, i: ix };
}
export function sphere(r = 1, a = 40, b = 24) {
  const p = [], n = [], u = [], ix = [];
  for (let y = 0; y <= b; y++) for (let x = 0; x <= a; x++) { const t = (y / b) * Math.PI, f = (x / a) * Math.PI * 2, q = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; p.push(...q.map((v) => v * r)); n.push(...q); u.push(1 - x / a, y / b); }
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const i = y * (a + 1) + x; ix.push(i, i + 1, i + a + 1, i + 1, i + a + 2, i + a + 1); }
  return { p, n, u, i: ix };
}
export function torus(R, r, a = 56, b = 20) {
  const p = [], n = [], ix = [];
  for (let i = 0; i <= a; i++) for (let k = 0; k <= b; k++) { const s = (i / a) * Math.PI * 2, t = (k / b) * Math.PI * 2; p.push((R + r * Math.cos(t)) * Math.cos(s), r * Math.sin(t), (R + r * Math.cos(t)) * Math.sin(s)); n.push(Math.cos(t) * Math.cos(s), Math.sin(t), Math.cos(t) * Math.sin(s)); }
  for (let i = 0; i < a; i++) for (let k = 0; k < b; k++) { const o = i * (b + 1) + k; ix.push(o, o + 1, o + b + 1, o + 1, o + b + 2, o + b + 1); }
  return { p, n, i: ix };
}
const area = (s) => s.reduce((a, [x, y], i) => { const [X, Y] = s[(i + 1) % s.length]; return a + x * Y - X * y; }, 0) / 2;
function ears(s) {
  const v = s.map((_, i) => i), out = []; let guard = 9999;
  const C = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (v.length > 3 && guard--) for (let i = 0; i < v.length; i++) {
    const [a, b, c] = [v[(i + v.length - 1) % v.length], v[i], v[(i + 1) % v.length]];
    if (C(s[a], s[b], s[c]) <= 1e-9 && guard > 50) continue;
    if (v.some((q) => q !== a && q !== b && q !== c && C(s[a], s[b], s[q]) >= 0 && C(s[b], s[c], s[q]) >= 0 && C(s[c], s[a], s[q]) >= 0) && guard > 50) continue;
    out.push(a, b, c); v.splice(i, 1); break;
  }
  return [...out, ...v];
}
/** Fläche in der xy-Ebene mit Tiefe in z und gefasten Kanten */
export function extrude(shape, depth, bevel = 0.05, smooth = false) {
  if (area(shape) < 0) shape = shape.slice().reverse();
  const N = shape.length, off = shape.map((c, i) => { const a = shape[(i + N - 1) % N], b = shape[(i + 1) % N], e = norm([c[1] - a[1], a[0] - c[0], 0]), f = norm([b[1] - c[1], c[0] - b[0], 0]), m = norm([e[0] + f[0], e[1] + f[1], 0]), k = Math.min(1.6, 1 / Math.max(0.5, m[0] * e[0] + m[1] * e[1])); return [c[0] - m[0] * bevel * k, c[1] - m[1] * bevel * k]; });
  const p = [], n = [], ix = [], z = depth / 2, tri = ears(off);
  for (const s of [1, -1]) { const o = p.length / 3; off.forEach(([x, y]) => { p.push(x, y, z * s); n.push(0, 0, s); }); for (let t = 0; t < tri.length; t += 3) ix.push(o + tri[t], o + tri[t + (s > 0 ? 1 : 2)], o + tri[t + (s > 0 ? 2 : 1)]); }
  const out = off.map(([x, y], i) => norm([shape[i][0] - x, shape[i][1] - y, 0])), quad = (a, b, c, d, i, j, tilt = 0) => { if (smooth) { const o = p.length / 3, f = (k) => norm([out[k][0], out[k][1], tilt]); p.push(...a, ...b, ...c, ...d); n.push(...f(i), ...f(j), ...f(j), ...f(i)); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); return; } const m = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])), o = p.length / 3; p.push(...a, ...b, ...c, ...d); n.push(...m, ...m, ...m, ...m); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = shape[i], b = shape[j], c = off[i], d = off[j]; quad([...a, -z + bevel], [...b, -z + bevel], [...b, z - bevel], [...a, z - bevel], i, j); quad([...a, z - bevel], [...b, z - bevel], [...d, z], [...c, z], i, j, 0.8); quad([...b, -z + bevel], [...a, -z + bevel], [...c, -z], [...d, -z], j, i, -0.8); }
  return { p, n, i: ix };
}
/** Platte mit runden Löchern (4 Gewinnt), Mitte im Ursprung */
export function holed(cols, rows, r, depth, edge = 0.12) {
  const p = [], n = [], ix = [], K = 40, z = depth / 2;
  const quad = (a, b, c, d, m) => { const o = p.length / 3; p.push(...a, ...b, ...c, ...d); for (const q of m) n.push(...q); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
    const X = cx - (cols - 1) / 2, Y = cy - (rows - 1) / 2;
    const sq = (a) => { const c = Math.cos(a), s = Math.sin(a), k = 0.5 / Math.max(Math.abs(c), Math.abs(s)); return [X + c * k, Y + s * k]; }, ci = (a) => [X + Math.cos(a) * r, Y + Math.sin(a) * r];
    for (let k = 0; k < K; k++) {
      const a = (k / K) * Math.PI * 2, b = ((k + 1) / K) * Math.PI * 2, F = [0, 0, 1], B = [0, 0, -1], na = [-Math.cos(a), -Math.sin(a), 0], nb = [-Math.cos(b), -Math.sin(b), 0];
      quad([...ci(a), z], [...sq(a), z], [...sq(b), z], [...ci(b), z], [F, F, F, F]); quad([...ci(b), -z], [...sq(b), -z], [...sq(a), -z], [...ci(a), -z], [B, B, B, B]); quad([...ci(b), z], [...ci(b), -z], [...ci(a), -z], [...ci(a), z], [nb, nb, na, na]);
    }
  }
  const w = cols / 2, h = rows / 2;
  return merge([{ g: { p, n, i: ix } }, ...[[0, -h - edge / 2, cols + edge * 2, edge], [0, h + edge / 2, cols + edge * 2, edge], [-w - edge / 2, 0, edge, rows], [w + edge / 2, 0, edge, rows]].map(([x, y, a, b]) => ({ g: box(a, b, depth, 0.03, 2), m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1] }))]);
}
/** Fasst mehrere Teile {g,m?,c?} zu einem Netz zusammen */
export function merge(parts) {
  const colored = parts.some((q) => q.c || q.g.c), o = { p: [], n: [], i: [], ...(colored ? { c: [] } : {}) };
  for (const { g, m, c } of parts) {
    const b = o.p.length / 3, N = g.p.length / 3, k = c ? rgb(c) : [1, 1, 1];
    for (let i = 0; i < N; i++) { const q = [g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]], w = [g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]]; o.p.push(...(m ? point(m, q) : q)); o.n.push(...(m ? norm(dir(m, w)) : w)); if (colored) o.c.push(...(g.c ? [g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2]] : k)); }
    for (const i of g.i) o.i.push(b + i);
  }
  return o;
}
export function bounds(g) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < g.p.length; i++) { a[i % 3] = Math.min(a[i % 3], g.p[i]); b[i % 3] = Math.max(b[i % 3], g.p[i]); } return [a, b]; }
