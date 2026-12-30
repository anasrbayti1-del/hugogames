// Zeichnet viele kleine 3D-Bilder mit nur einem einzigen WebGL-Kontext und kopiert sie in normale 2D-Flächen.
import { chain, clamp, rotY } from './math.js';
import { ground, ownModels, still } from './props.js';
import { tryStage } from './stage.js';
import { bounds } from './geo.js';
import { calm } from '../lib/prefs.js';

let stage; const shared = () => (stage === undefined ? (stage = tryStage(document.createElement('canvas'))) : stage);
const dpr = () => Math.min(devicePixelRatio || 1, 2);
function shot(target, scene) {
  const s = shared(); if (!s) return false; const r = target.getBoundingClientRect(); if (!r.width) return false;
  s.size(r.width, r.height, dpr()); s.render(scene); target.width = s.canvas.width; target.height = s.canvas.height; target.getContext('2d').drawImage(s.canvas, 0, 0); return true;
}
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); e.target.paint?.(); } }), { rootMargin: '200px' });
const base = Promise.all([document.fonts.load('40px "Archivo Black"'), ownModels()]);

export function gameStill(canvas, id, { zoom = 1 } = {}) {
  let angle = -0.3, raf = 0, items;
  const paint = () => base.then(() => { items ??= [...ground(), ...still[id]()]; const r = rotY(angle); return shot(canvas, { eye: [0, 2.7, 7.6 / zoom], at: [0, 0.92, 0], fov: 0.44, range: 3.6, items: items.map((i) => ({ ...i, m: chain(r, i.m) })) }); });
  canvas.paint = paint; seen.observe(canvas);
  const host = canvas.closest('a,button') ?? canvas; let goal = -0.3;
  const step = () => { raf = 0; angle += (goal - angle) * 0.12; paint(); if (Math.abs(goal - angle) > 0.004) raf = requestAnimationFrame(step); };
  host.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || calm()) return; const b = host.getBoundingClientRect(); goal = -0.3 + ((e.clientX - b.left) / b.width - 0.5) * 1.3; raf ||= requestAnimationFrame(step); });
  host.addEventListener('pointerleave', () => { goal = -0.3; if (!calm()) raf ||= requestAnimationFrame(step); });
  return canvas;
}

/* ---------- Minecraft-Bauten ---------- */
const DYE = { white: '#e9ecec', light_gray: '#8e8e86', gray: '#3e4447', black: '#1d1d21', brown: '#724728', red: '#a12722', orange: '#f07613', yellow: '#f8c527', lime: '#70b919', green: '#546d1b', cyan: '#158991', light_blue: '#3aafd9', blue: '#35399d', purple: '#792aac', magenta: '#bd44b3', pink: '#ed8dac' };
const MAT = [['grass_block', '#6fa844'], ['dark_oak', '#4a3019'], ['pale_oak', '#e0d3cc'], ['spruce', '#765433'], ['birch', '#cbb679'], ['jungle', '#a87855'], ['acacia', '#ad5d32'], ['mangrove', '#773633'], ['cherry', '#e6b1a8'], ['bamboo', '#c4ab4c'], ['crimson', '#6b344b'], ['warped', '#2b6963'], ['oak', '#a9854f'], ['deepslate', '#4d4d52'], ['blackstone', '#2c262f'], ['sandstone', '#ddd0a0'], ['redstone', '#a81a07'], ['glowstone', '#f0c26d'], ['end_stone', '#dee0a4'], ['cobblestone', '#7f7f7f'], ['stone', '#828282'], ['bricks', '#98604f'], ['brick', '#98604f'], ['dirt', '#866043'], ['gravel', '#857f7e'], ['sand', '#dccfa3'], ['quartz', '#ece7df'], ['purpur', '#a97da9'], ['prismarine', '#63a094'], ['sea_lantern', '#cfe3da'], ['copper', '#c06c50'], ['iron', '#d8d8d8'], ['gold', '#f6d03d'], ['diamond', '#62ede4'], ['emerald', '#2acb58'], ['lapis', '#1f438c'], ['netherite', '#423d3f'], ['netherrack', '#622626'], ['nether', '#2d161b'], ['obsidian', '#181026'], ['andesite', '#888889'], ['diorite', '#bdbdbe'], ['granite', '#956755'], ['tuff', '#6c6d66'], ['calcite', '#dfe0dc'], ['mud', '#8a6750'], ['snow', '#f7fdfd'], ['ice', '#8fb3f5'], ['water', '#3a5fd0'], ['lava', '#ea6a12'], ['glass', '#c4e4ea'], ['leaves', '#4a8a2c'], ['moss', '#5a6e2e'], ['vine', '#4a8a2c'], ['hay', '#b89a1c'], ['bookshelf', '#8a6a3e'], ['terracotta', '#985e43'], ['lantern', '#e8a84e'], ['torch', '#ffd768'], ['melon', '#72931e'], ['pumpkin', '#c67618'], ['clay', '#a1a6b3'], ['chain', '#4a4f5c'], ['chest', '#a2792c'], ['barrel', '#876439'], ['flower', '#d4506a'], ['poppy', '#d0261c'], ['path', '#94793f'], ['tulip', '#d4506a'], ['grass', '#6fa844'], ['fern', '#5c8f3a']];
export const blockColor = (n) => { const l = /_(?:leaves|sapling)$/.test(n); if (l) return n.startsWith('cherry') ? '#e8b0cc' : '#4a8a2c'; for (const k of ['light_gray', 'light_blue', ...Object.keys(DYE)]) if (n.startsWith(k + '_') && !/red_sand|red_nether|blue_ice|brown_mush/.test(n)) return DYE[k]; if (/^red_sand/.test(n)) return '#ba6321'; return MAT.find(([k]) => n.includes(k))?.[1] ?? '#9a93a8'; };
const DIRS = [[[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]], [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]]];
export function voxels(v) {
  const raw = atob(v.cells), at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= v.w || y >= v.h || z >= v.l ? 0 : raw.charCodeAt(y * v.w * v.l + z * v.w + x)), cols = v.names.map((n) => [1, 3, 5].map((i) => (parseInt(blockColor(n).slice(i, i + 2), 16) / 255) ** 2.2));
  const p = [], n = [], c = [], ix = [];
  for (let y = 0; y < v.h; y++) for (let z = 0; z < v.l; z++) for (let x = 0; x < v.w; x++) {
    const b = at(x, y, z); if (!b) continue; const k = 0.9 + (((x * 73 + y * 179 + z * 283) % 17) / 17) * 0.18, col = (cols[b - 1] ?? [0.3, 0.3, 0.3]).map((q) => q * k);
    for (const [d, q] of DIRS) { if (at(x + d[0], y + d[1], z + d[2])) continue; const o = p.length / 3; for (const e of q) { p.push(x + e[0] - v.w / 2, y + e[1], z + e[2] - v.l / 2); n.push(...d); c.push(...col); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  }
  return { p: new Float32Array(p), n: new Float32Array(n), c: new Float32Array(c), i: new Uint32Array(ix) };
}
function buildScene(g, v, yaw, pitch, zoom = 1) {
  const R = Math.hypot(v.w, v.h, v.l) / 2, d = (R / Math.sin(0.27)) * 1.04 / zoom, at = [0, v.h * 0.42, 0];
  return { eye: [Math.sin(yaw) * Math.cos(pitch) * d, at[1] + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d], at, fov: 0.54, range: R * 1.25, ground: { y: 0, dark: 0.35 }, items: [{ g, m: rotY(0), gloss: 0.05 }] };
}
/** Draufsicht eines Map Arts, ein Pixel je Block und mit der Schattierung einer echten Minecraft-Karte. */
export function mapImage(canvas, names, top) {
  const cells = atob(top.cells), shade = top.shade && atob(top.shade), g = canvas.getContext('2d'), L = [0.71, 0.86, 1]; canvas.width = top.w; canvas.height = top.l;
  const im = g.createImageData(top.w, top.l), cols = names.map((n) => [1, 3, 5].map((i) => parseInt(blockColor(n).slice(i, i + 2), 16)));
  for (let i = 0; i < cells.length; i++) { const c = cols[cells.charCodeAt(i) - 1]; if (!c) continue; const k = shade ? L[shade.charCodeAt(i)] : 1; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = c[j] * k; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return canvas;
}
/** 16 x 16 Texel in der Farbe eines Blocks, als Symbol für Kategorien */
export function blockTile(canvas, name) {
  const g = canvas.getContext('2d'), base = [1, 3, 5].map((i) => parseInt(blockColor(name).slice(i, i + 2), 16)); canvas.width = canvas.height = 16; let q = name.length * 7919 + 3;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { q = (q * 48271) % 2147483647; const line = (/plank/.test(name) && y % 4 === 3) || (/brick/.test(name) && (y % 8 === 7 || (x + (y >> 3) * 8) % 16 === 15)); const k = (line ? 0.68 : 0.88) + (q % 100) / 420; g.fillStyle = `rgb(${base.map((v) => Math.min(255, Math.round(v * k))).join(' ')})`; g.fillRect(x, y, 1, 1); }
  return canvas;
}
/** Kleines Vorschaubild für Listen. Das Netz wird danach wieder freigegeben. */
export function buildStill(canvas, v) { canvas.paint = () => { const g = voxels(v); shot(canvas, buildScene(g, v, 0.7, 0.5)); stage?.drop(g); }; seen.observe(canvas); return canvas; }
/** Drehbare Ansicht für die Detailseite. Mausrad und senkrechtes Wischen gehören weiter der Seite. */
export function buildViewer(canvas, v) {
  const s = tryStage(canvas); if (!s) return null; const g = voxels(v); let yaw = 0.7, pitch = 0.45, zoom = 1, held = null, raf = 0, far = 0;
  const draw = () => { raf = 0; if (!canvas.isConnected) return; s.size(canvas.clientWidth, canvas.clientHeight); const c = buildScene(g, v, yaw, pitch, zoom); if (c.eye[1] > 190) far = 1; const k = 60 / Math.max(60, Math.hypot(...c.eye)); if (k < 1) { c.eye = c.eye.map((q) => q * k); c.at = c.at.map((q) => q * k); c.range *= k; c.items[0].m = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]; } s.render(c); };
  const ask = () => (raf ||= requestAnimationFrame(draw));
  canvas.addEventListener('pointerdown', (e) => { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!held) return; yaw -= (e.clientX - held[0]) * 0.008; pitch = clamp(pitch + (e.clientY - held[1]) * 0.006, 0.02, 1.4); held = [e.clientX, e.clientY]; ask(); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => (held = null));
  canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!k) return; e.preventDefault(); yaw += k[0]; pitch = clamp(pitch + k[1], 0.02, 1.4); ask(); });
  const ro = new ResizeObserver(ask); ro.observe(canvas); void far;
  return { zoom: (f) => { zoom = clamp(zoom * f, 0.6, 3.5); ask(); }, dispose() { ro.disconnect(); s.dispose(); } };
}
