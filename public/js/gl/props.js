// Alle eingebauten Spielfiguren und die Stillleben der zwölf Spiele. Eigene GLB-Modelle ersetzen einzelne Teile über assets/models/models.json.
import { box, extrude, holed, lathe, merge, sphere, torus } from './geo.js';
import { fit, loadGlb } from './glb.js';
import { chain, move, rotX, rotY, rotZ, scale } from './math.js';

export const C = { ink: '#1b2154', blue: '#2b3fe0', sun: '#ffc21f', red: '#ff4a33', mint: '#10b583', paper: '#fbf7ea', wood: '#d9a066', dark: '#7a4322' };
const once = {}; const memo = (k, f) => (once[k] ??= f());
const made = {}; // eigene Modelle
const arc = (cx, cy, r, a, b, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });
const foot = [[0, 0], [0.36, 0], [0.38, 0.03], [0.38, 0.09], [0.34, 0.14], [0.3, 0.16], [0.3, 0.2]];
const round = (s) => { for (let k = 0; k < 3; k++) s = s.flatMap((a, i) => { const b = s[(i + 1) % s.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }); return s; };
const build = {
  pawn: () => lathe([...foot.map(([r, y]) => [r * 0.86, y]), [0.17, 0.3], [0.12, 0.5], [0.12, 0.54], [0.2, 0.57], [0.2, 0.6], [0.11, 0.63], ...arc(0, 0.76, 0.17, -0.9, Math.PI / 2, 12)]),
  rook: () => merge([{ g: lathe([...foot, [0.21, 0.32], [0.19, 0.66], [0.27, 0.74], [0.27, 0.82], [0.17, 0.82], [0.17, 0.78], [0, 0.78]]) }, ...[0, 1, 2, 3, 4, 5].map((i) => ({ g: box(0.16, 0.12, 0.1, 0.02, 2), m: chain(rotY((i * Math.PI) / 3), move(0, 0.86, 0.22)) }))]),
  bishop: () => lathe([...foot, [0.17, 0.36], [0.12, 0.66], [0.21, 0.71], [0.21, 0.74], [0.12, 0.78], [0.17, 0.88], [0.17, 0.96], [0.11, 1.08], [0.04, 1.14], ...arc(0, 1.18, 0.055, -0.8, Math.PI / 2, 8)]),
  queen: () => merge([{ g: lathe([...foot, [0.18, 0.4], [0.13, 0.82], [0.23, 0.88], [0.23, 0.91], [0.14, 0.95], [0.24, 1.16], [0.18, 1.14], [0.1, 1.2], ...arc(0, 1.25, 0.065, -0.7, Math.PI / 2, 8)]) }, ...Array.from({ length: 8 }, (_, i) => ({ g: sphere(0.042, 12, 8), m: chain(rotY((i * Math.PI) / 4), move(0, 1.17, 0.215)) }))]),
  king: () => merge([{ g: lathe([...foot, [0.19, 0.42], [0.14, 0.88], [0.24, 0.94], [0.24, 0.97], [0.15, 1.01], [0.22, 1.22], [0.2, 1.25], [0, 1.3]]) }, { g: box(0.07, 0.24, 0.07, 0.02, 2), m: move(0, 1.4, 0) }, { g: box(0.2, 0.07, 0.07, 0.02, 2), m: move(0, 1.42, 0) }]),
  knight: () => merge([{ g: lathe([...foot, [0.24, 0.26], [0, 0.26]]) }, { g: extrude(round([[-0.24, 0.22], [0.22, 0.22], [0.2, 0.34], [0.1, 0.48], [0.1, 0.56], [0.26, 0.5], [0.34, 0.53], [0.36, 0.63], [0.27, 0.74], [0.16, 0.88], [0.08, 0.95], [0.03, 1.06], [-0.05, 0.97], [-0.16, 0.9], [-0.25, 0.74], [-0.29, 0.54], [-0.28, 0.36]]), 0.26, 0.07, true) }]),
  disc: () => lathe([[0, -0.07], [0.24, -0.07], [0.27, -0.1], [0.4, -0.1], [0.44, -0.06], [0.44, 0.06], [0.4, 0.1], [0.27, 0.1], [0.24, 0.07], [0, 0.07]], 56),
  stone: () => lathe([[0, 0], [0.36, 0], [0.4, 0.04], [0.4, 0.15], [0.36, 0.19], [0.3, 0.19], [0.28, 0.165], [0.2, 0.165], [0.18, 0.19], [0, 0.19]], 56),
  die: () => box(1, 1, 1, 0.17, 6, true),
  tile: () => box(0.96, 0.24, 1.92, 0.08, 4, true),
  keg: () => lathe([[0, 0], [0.3, 0], [0.33, 0.03], [0.37, 0.2], [0.38, 0.32], [0.37, 0.44], [0.33, 0.61], [0.3, 0.64], [0, 0.64]], 40),
  ball: () => sphere(0.5),
  card: () => box(1.3, 0.035, 2, 0.017, 2, true),
  square: () => box(1, 0.12, 1, 0.05, 3, true),
  cross: () => merge([Math.PI / 4, -Math.PI / 4].map((a) => ({ g: box(1.5, 0.3, 0.3, 0.09, 4), m: rotY(a) }))),
  ring: () => torus(0.52, 0.16),
  board: () => box(1, 1, 1, 0.02, 2),
  crown: () => lathe([[0, 0.19], [0.17, 0.19], [0.2, 0.32], [0.16, 0.3], [0, 0.24]], 40),
  ship: () => merge([
    { g: extrude([[-1.5, 0.02], [1.25, 0.02], [1.75, 0.52], [-1.62, 0.44]], 0.62, 0.1), c: C.blue }, { g: box(3.1, 0.07, 0.5, 0.03, 2), m: move(0, 0.5, 0), c: C.paper },
    { g: box(1.2, 0.34, 0.4, 0.06, 3), m: move(-0.2, 0.68, 0), c: '#ffffff' }, { g: box(0.6, 0.26, 0.34, 0.06, 3), m: move(-0.05, 0.95, 0), c: '#ffffff' },
    ...[-0.55, -0.12].map((x) => ({ g: lathe([[0, 0], [0.12, 0], [0.12, 0.42], [0.09, 0.42], [0.09, 0.36], [0, 0.36]], 28), m: chain(move(x, 0.95, 0), rotZ(0.12)), c: C.red })),
    ...[0.85, -1.1].map((x) => ({ g: merge([{ g: lathe([[0, 0], [0.17, 0], [0.15, 0.15], [0, 0.18]], 24) }, { g: box(0.4, 0.06, 0.06, 0.02, 2), m: move(x > 0 ? 0.25 : -0.25, 0.1, 0) }]), m: move(x, 0.53, 0), c: C.sun })),
  ]),
};
export const geo = (k) => made[k]?.g ?? memo(k, build[k]);
export const piece = (k, m, color, more = {}) => ({ g: geo(k), m, ...(made[k] ? { tex: made[k].tex, color: made[k].own ? '#ffffff' : color } : { color }), ...more });
let ready;
/** Eigene Modelle laden. Eintrag: "king": "koenig.glb" oder { "file": "koenig.glb", "keepColors": true } */
export const ownModels = () => (ready ??= fetch('/assets/models/models.json').then((r) => r.json()).then((l) => Promise.all(Object.entries(l).map(async ([k, v]) => {
  if (!build[k]) return console.warn('Unbekannter Modellplatz:', k); const f = typeof v === 'string' ? { file: v } : v;
  try { const { g, tex } = await loadGlb('/assets/models/' + f.file); if (!f.keepColors) delete g.c; made[k] = { g: fit(g, build[k]()), tex, own: !!f.keepColors }; } catch (e) { console.warn('Modell', k, e.message); }
}))).catch(() => {}));

/* ---------- gemalte Oberflächen ---------- */
const paint = (k, w, h, f) => memo('t:' + k, () => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; });
export const PIPS = { 0: [], 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
const dots = (g, n, x, y, s, col, r = 0.105) => { g.fillStyle = col; for (const [a, b] of PIPS[n]) { g.beginPath(); g.arc(x + a * s * 0.27, y + b * s * 0.27, s * r, 0, 7); g.fill(); } };
// Flächen im Atlas: +z, -z, +x, -x, +y, -y. Gegenüberliegende Seiten ergeben sieben.
const FACE = [2, 5, 3, 4, 1, 6];
export const dieTex = (bg = '#fbf7ea', pip = C.ink) => paint('die' + bg + pip, 768, 512, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 768, 512); FACE.forEach((n, f) => dots(g, n, (f % 3) * 256 + 128, ((f / 3) | 0) * 256 + 128, 256, pip)); });
/** Drehung, bei der die gewünschte Augenzahl oben liegt */
export const dieUp = { 1: rotX(0), 6: rotX(Math.PI), 2: rotX(-Math.PI / 2), 5: rotX(Math.PI / 2), 3: rotZ(Math.PI / 2), 4: rotZ(-Math.PI / 2) };
const top = (k, w, h, bg, f) => paint(k, w * 3, h * 2, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w * 3, h * 2); g.save(); g.beginPath(); g.rect(w, h, w, h); g.clip(); g.translate(w * 1.5, h * 1.5); f(g, w, h); g.restore(); });
// Die Oberseite liegt im Atlas quer, deshalb dreht der Zeichner sie um 90 Grad.
const upright = (g) => g.rotate(-Math.PI / 2);
export const dominoTex = (a, b) => top(`dom${a}${b}`, 256, 256, '#fbf7ea', (g, w) => { g.scale(1, 1); upright(g); g.scale(1, 0.5); g.fillStyle = C.ink; g.fillRect(-w * 0.42, -5, w * 0.84, 10); const q = (n, y) => dots(g, n, 0, y, w, C.ink, 0.1); q(a, -w / 2); q(b, w / 2); });
export const cardTex = (col, label) => top('card' + col + label, 400, 260, '#ffffff', (g, w, h) => { upright(g); const W = h, H = w; g.fillStyle = col; g.beginPath(); g.roundRect(-W / 2 + 16, -H / 2 + 16, W - 32, H - 32, 26); g.fill(); g.fillStyle = '#fff'; g.fillRect(-W / 2 + 16, -46, W - 32, 0); g.save(); g.rotate(Math.PI / 4); g.beginPath(); g.roundRect(-72, -72, 144, 144, 34); g.fill(); g.restore(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '110px "Archivo Black", sans-serif'; g.fillText(label, 0, 8); g.fillStyle = '#fff'; g.font = '44px "Archivo Black", sans-serif'; g.fillText(label, -W / 2 + 50, -H / 2 + 52); g.fillText(label, W / 2 - 50, H / 2 - 48); });
export const numTex = (n, bg, fg) => paint('num' + n + bg, 1024, 1024, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 1024, 1024); g.fillStyle = fg; g.font = '200px "Archivo Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(512, 512); g.fillText(n, 0, 12); g.restore(); });
const ballTex = (n, col) => paint('ball' + n, 512, 256, (g) => { g.fillStyle = col; g.fillRect(0, 0, 512, 256); for (const x of [128, 384]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 128, 50, 0, 7); g.fill(); g.fillStyle = C.ink; g.font = '56px "Archivo Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x, 131); } });
const symTex = (k, col, draw) => top('sym' + k, 256, 256, '#ffffff', (g) => { upright(g); g.fillStyle = col; g.beginPath(); g.roundRect(-106, -106, 212, 212, 30); g.fill(); g.fillStyle = '#fff'; draw(g); });
const star = (g, r = 74) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
const moon = (g) => { g.beginPath(); g.arc(0, 0, 66, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = C.blue; g.beginPath(); g.arc(28, -16, 56, 0, 7); g.fill(); };
const millTex = () => top('mill', 512, 512, C.wood, (g) => { g.strokeStyle = C.dark; g.lineWidth = 9; for (const r of [205, 140, 75]) g.strokeRect(-r, -r, r * 2, r * 2); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(a * 205, b * 205); g.lineTo(a * 75, b * 75); g.stroke(); } });
export const die = (n, m, bg, pip) => ({ g: geo('die'), m: chain(m, dieUp[n]), tex: made.die?.tex ?? dieTex(bg, pip), gloss: 0.9 });
const stack = (n, x, z, c) => Array.from({ length: n }, (_, i) => piece('stone', chain(move(x + Math.sin(i * 2.4) * 0.025, i * 0.19, z), rotY(i), scale(1.25, 1, 1.25)), c));

/* ---------- Minecraft-Boden: Grasblöcke mit Eichendielen, 16 Texel je Block wie im Spiel ---------- */
const noise = (n) => { let q = n; return () => (q = (q * 48271) % 2147483647) / 2147483647; };
const groundTex = () => paint('ground', 1536, 1024, (g) => {
  const r = noise(11), px = (f, x, y, w, h, c) => { g.fillStyle = c; g.fillRect((f % 3) * 512 + x, ((f / 3) | 0) * 512 + y, w, h); }, pick = (l) => l[Math.floor(r() * l.length)];
  const GRASS = ['#6aa83c', '#5f9c35', '#74b345', '#558d2f', '#66a23a'], DIRT = ['#866043', '#79553a', '#966c4a', '#6b4a32'], OAK = ['#b8945f', '#af8a55', '#c29d67', '#a58050'];
  for (let f = 0; f < 6; f++) for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) {
    const X = (x * 512) / 96, W = 512 / 96 + 1;
    if (f > 3) { // Ober- und Unterseite: 6 x 4 Blöcke, innen Dielen
      const deck = x >= 12 && x < 84 && y >= 10 && y < 58, row = y % 4, seam = (x + ((y >> 2) % 2) * 8) % 16 === 0;
      px(f, X, y * 8, W, 8, deck ? (row === 3 || seam ? '#7d5f38' : pick(OAK)) : pick(GRASS));
    } else if (y < 16) px(f, X, y * 32, W, 32, y < 3 + r() * 3 ? pick(GRASS) : pick(DIRT));
  }
});
const flower = (petal, x, z) => ({ g: memo('flower' + petal, () => merge([{ g: box(0.05, 0.3, 0.05, 0.001, 1), m: move(0, 0.15, 0), c: '#3f7f2a' }, { g: box(0.24, 0.08, 0.08, 0.001, 1), m: move(0, 0.34, 0), c: petal }, { g: box(0.08, 0.08, 0.24, 0.001, 1), m: move(0, 0.34, 0), c: petal }, { g: box(0.09, 0.1, 0.09, 0.001, 1), m: move(0, 0.35, 0), c: '#f2b51d' }])), m: move(x, 0, z), gloss: 0.05 });
export const ground = () => [{ g: memo('slab', () => box(6, 1, 4, 0.001, 1, true)), m: move(0, -0.5, 0.1), tex: groundTex(), gloss: 0.04 }, flower('#ffffff', -1.75, -1.62), flower('#e0352b', 1.5, -1.7), flower('#ffffff', 2.1, -1.55), flower('#ffffff', -2.35, 0.6)];

/* ---------- Stillleben je Spiel: Objekte rund um den Ursprung ---------- */
export const still = {
  uno: () => [['#e8372c', '7', 0.42, -0.95, 0], ['#ffb800', '+2', 0.02, 0, 0.05], ['#1f8ef0', '4', -0.4, 0.95, 0.1]].map(([c, l, a, x, y]) => ({ g: geo('card'), m: chain(move(x, 1.02 + (x ? 0 : 0.14), y), rotZ(-x * 0.26), rotX(Math.PI / 2 - 0.22), rotY(0)), tex: cardTex(c, l), gloss: 0.5 })),
  schach: () => [piece('king', chain(move(-0.52, 0, 0), scale(1.55)), C.paper), piece('knight', chain(move(0.62, 0, 0.35), rotY(-0.5), scale(1.55)), C.ink), piece('pawn', chain(move(0.02, 0.2, 1.15), rotY(0.7), rotZ(Math.PI / 2 + 0.12), scale(1.2)), C.paper)],
  'vier-gewinnt': () => [{ g: memo('holed4', () => holed(4, 3, 0.4, 0.34)), m: chain(move(0, 1.08, 0), scale(0.68)), color: C.blue }, ...[[0, 0, 1], [1, 0, 0], [2, 0, 1], [1, 1, 1], [3, 0, 0], [2, 1, 0]].map(([x, y, c]) => piece('disc', chain(move(0, 1.08, 0), scale(0.68), move(x - 1.5, y - 1, 0), rotX(Math.PI / 2)), c ? C.red : C.sun)), piece('disc', chain(move(1.05, 0.3, 1), rotY(0.4), rotX(1.25), scale(0.7)), C.red)],
  kniffel: () => [die(5, chain(move(-0.7, 0.5, 0.1), rotY(0.5)), '#ff4a33', '#ffffff'), die(6, chain(move(0.6, 0.5, 0.35), rotY(-0.35))), die(1, chain(move(0, 1.48, 0.12), rotY(0.2)), '#ffc21f', C.ink)],
  tombola: () => [[90, -0.85, 0, 0.2], [7, 0, 0, -0.1], [42, 0.85, 0, 0.15], [23, -0.42, 0.75, 0.05], [61, 0.42, 0.75, 0]].map(([n, x, y, z], i) => piece('keg', chain(move(x, y + 0.45, z - 0.2), rotY((2 - i) * 0.06), rotX(Math.PI / 2), scale(1.18)), '#ffffff', { tex: numTex(n, '#edc38b', '#a02a1c'), gloss: 0.35 })),
  bingo: () => [[12, C.red, -0.75, 0.62, 0], [48, C.mint, 0.68, 0.62, 0.2], [30, C.sun, -0.02, 0.5, 1.05], [71, C.blue, 0, 1.62, 0]].map(([n, c, x, y, z]) => piece('ball', chain(move(x, y, z), rotY(0.35 - x * 0.2), rotX(-0.25), scale(y < 0.6 ? 1 : 1.24)), '#ffffff', { tex: ballTex(n, c), gloss: 1 })),
  memory: () => [[-0.95, 0.28, 0], [0.12, -0.14, 1], [1.02, 0.32, 2]].map(([x, a, k]) => ({ g: geo('square'), m: chain(move(x, 0.68 + (k === 1 ? 0.12 : 0), k === 1 ? 0.45 : 0), rotY(-a), rotX(1.25), scale(1.22)), tex: k === 1 ? symTex('back', C.ink, (g) => { g.fillStyle = C.sun; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); }) : symTex('s' + k, k ? C.blue : C.red, k ? moon : star), gloss: 0.5 })),
  domino: () => [[-1.35, 1.35, 6, 4], [-0.72, 1.2, 5, 2], [-0.05, 0.98, 3, 3], [0.7, 0.62, 6, 1]].map(([x, a, p, q]) => ({ g: geo('tile'), m: chain(move(x + (1.4 - a) * 0.5, Math.sin(a) * 0.96 + 0.1 * Math.cos(a), 0), rotY(-Math.PI / 2), rotX(-a), rotY(Math.PI)), tex: dominoTex(p, q), gloss: 0.7 })),
  dame: () => [...stack(4, -0.68, 0, C.paper), ...stack(3, 0.55, 0.12, C.red), piece('crown', chain(move(0.55, 0.38, 0.12), scale(1.25, 1, 1.25)), C.sun), piece('stone', chain(move(0.1, 0.5, 1.02), rotY(0.3), rotX(1.2), scale(1.15)), C.paper)],
  muehle: () => [{ g: memo('mboard', () => box(2.9, 0.18, 2.9, 0.06, 3, true)), m: chain(move(0, 0.36, -0.25), scale(0.9), move(0, 0.09, 0)), tex: millTex(), gloss: 0.3 }, ...[[-1.16, 1.16, 0], [0, 1.16, 0], [1.16, 1.16, 0], [-0.79, 0, 1], [0.79, -0.79, 1], [0.42, 0, 1], [0, -1.16, 0]].map(([x, z, c]) => piece('stone', chain(move(0, 0.36, -0.25), scale(0.9), move(x, 0.18, z), scale(0.6, 0.9, 0.6)), c ? C.ink : C.paper))],
  'schiffe-versenken': () => [piece('ship', chain(move(0, 0.08, 0), rotY(-0.5), scale(0.95)), '#ffffff')],
  'tic-tac-toe': () => [piece('cross', chain(move(-0.62, 0.85, 0), rotY(0.25), rotX(1.35), scale(1.02)), C.red), piece('ring', chain(move(0.68, 0.7, 0.42), rotY(-0.3), rotX(1.4), scale(1.02)), C.sun)],
};
