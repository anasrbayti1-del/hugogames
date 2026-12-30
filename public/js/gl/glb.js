// Lädt unbewegte GLB-Modelle (glTF 2.0). Farben der Materialien werden in die Eckpunkte übernommen, die erste Farbtextur wird verwendet.
import { chain, I, move, scale } from './math.js';
import { bounds, merge } from './geo.js';

export async function loadGlb(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' fehlt');
  const buf = await r.arrayBuffer(), v = new DataView(buf); if (v.getUint32(0, true) !== 0x46546c67) throw new Error('Keine GLB-Datei');
  let js, bin; for (let o = 12; o < buf.byteLength; ) { const n = v.getUint32(o, true), t = v.getUint32(o + 4, true); if (t === 0x4e4f534a) js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, n))); else if (t === 0x004e4942) bin = o + 8; o += 8 + n; }
  if (js.extensionsRequired?.length) throw new Error('Nicht unterstützte Komprimierung: ' + js.extensionsRequired.join(', '));
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, S = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = (k) => { const a = js.accessors[k], b = js.bufferViews[a.bufferView], C = T[a.componentType], s = S[a.type], st = b.byteStride || s * C.BYTES_PER_ELEMENT, out = new Float64Array(a.count * s), base = bin + (b.byteOffset || 0) + (a.byteOffset || 0), max = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1; for (let i = 0; i < a.count; i++) { const row = new C(buf.slice(base + i * st, base + i * st + s * C.BYTES_PER_ELEMENT)); for (let j = 0; j < s; j++) out[i * s + j] = row[j] / max; } return out; };
  const parts = []; let image = null, uv = [];
  const quat = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1];
  const walk = (k, m) => {
    const n = js.nodes[k], here = chain(m, n.matrix ?? chain(move(...(n.translation ?? [0, 0, 0])), quat(n.rotation ?? [0, 0, 0, 1]), scale(...(n.scale ?? [1, 1, 1]))));
    for (const q of js.meshes[n.mesh]?.primitives ?? []) {
      if ((q.mode ?? 4) !== 4) continue;
      const p = acc(q.attributes.POSITION), N = p.length / 3, i = q.indices === undefined ? Array.from({ length: N }, (_, j) => j) : [...acc(q.indices)], mat = js.materials?.[q.material]?.pbrMetallicRoughness ?? {}, f = mat.baseColorFactor ?? [1, 1, 1, 1];
      let nn = q.attributes.NORMAL !== undefined ? acc(q.attributes.NORMAL) : null;
      if (!nn) { nn = new Float64Array(p.length); for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t], i[t + 1], i[t + 2]].map((j) => [p[j * 3], p[j * 3 + 1], p[j * 3 + 2]]), x = [b[1] - a[1], b[2] - a[2], b[0] - a[0]], y = [c[1] - a[1], c[2] - a[2], c[0] - a[0]], w = [x[0] * y[1] - x[1] * y[0], x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2]]; for (const j of [i[t], i[t + 1], i[t + 2]]) for (let e = 0; e < 3; e++) nn[j * 3 + e] += w[e]; } }
      const c = new Float64Array(p.length); for (let j = 0; j < p.length; j++) c[j] = f[j % 3]; parts.push({ g: { p, n: nn, c, i }, m: here });
      const u = q.attributes.TEXCOORD_0 !== undefined ? acc(q.attributes.TEXCOORD_0) : new Float64Array(N * 2); uv.push(...u); image ??= mat.baseColorTexture?.index ?? null;
    }
    n.children?.forEach((c) => walk(c, here));
  };
  (js.scenes[js.scene ?? 0].nodes ?? []).forEach((k) => walk(k, I()));
  const g = merge(parts); let tex = null;
  if (image !== null) { const im = js.images[js.textures[image].source], b = js.bufferViews[im.bufferView]; tex = await createImageBitmap(new Blob([new Uint8Array(buf, bin + (b.byteOffset || 0), b.byteLength)], { type: im.mimeType })); g.u = uv; }
  return { g, tex };
}
/** Bringt ein Modell auf Grundfläche und Höhe der eingebauten Figur und stellt es auf den Boden. */
export function fit(g, like) {
  const [a, b] = bounds(g), [c, d] = bounds(like), k = Math.min((d[1] - c[1]) / (b[1] - a[1]), Math.max(d[0] - c[0], d[2] - c[2]) / Math.max(b[0] - a[0], b[2] - a[2]) || 1), off = [-(a[0] + b[0]) / 2, -a[1], -(a[2] + b[2]) / 2];
  for (let i = 0; i < g.p.length; i++) g.p[i] = (g.p[i] + off[i % 3]) * k + (i % 3 === 1 ? c[1] : 0); return g;
}
