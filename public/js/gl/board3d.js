// 3D-Bretter für Schach, Dame und 4 Gewinnt sowie der Würfeltisch. Eingaben landen immer bei denselben Funktionen wie auf dem 2D-Brett.
import { bounce, chain, clamp, dot, ease, lerp, move, rotX, rotY, rotZ, scale, sub } from './math.js';
import { box, holed } from './geo.js';
import { C, die, geo, ownModels, piece } from './props.js';
import { tryStage } from './stage.js';
import { calm } from '../lib/prefs.js';

const KIND = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };
function loop(canvas, frame) {
  const s = tryStage(canvas); if (!s) return null; let raf = 0, dead = false;
  const run = (now) => { raf = 0; if (dead || !canvas.isConnected) return; s.size(canvas.clientWidth, canvas.clientHeight); if (frame(s, now)) ask(); };
  const ask = () => { if (!dead) raf ||= requestAnimationFrame(run); }; const ro = new ResizeObserver(ask); ro.observe(canvas); ownModels().then(ask);
  return { s, ask, dispose() { dead = true; ro.disconnect(); s.dispose(); } };
}
const slab = box(8.7, 0.36, 8.7, 0.1, 3), cell = box(0.985, 0.08, 0.985, 0.02, 2);

/** Schach und Dame: set({ board, flip, picked, targets, last, check }) */
export function board8(canvas, onCell) {
  let st = null, items = []; let hover = -1;
  const pos = (i) => { const x = (i % 8) - 3.5, z = (i >> 3) - 3.5; return st?.flip ? [-x, -z] : [x, z]; };
  const L = loop(canvas, (s, now) => {
    if (!st) return false; let busy = false; const out = [{ g: slab, m: move(0, -0.24, 0), color: C.dark, gloss: 0.5 }];
    for (let i = 0; i < 64; i++) { const [x, z] = pos(i), dark = ((i % 8) + (i >> 3)) % 2; let c = dark ? '#6f7fd8' : '#eef0fb'; if (st.last?.includes(i)) c = dark ? '#d9a832' : '#ffe08a'; if (st.check === i) c = '#ff7a66'; if (st.picked === i) c = '#4fd6a8'; if (hover === i && st.targets.includes(i)) c = '#9fe9cd'; out.push({ g: cell, m: move(x, -0.04, z), color: c, gloss: 0.35 }); }
    for (const t of st.targets) if (st.board[t] === '.') { const [x, z] = pos(t); out.push({ g: geo('stone'), m: chain(move(x, 0, z), scale(0.42, 0.18, 0.42)), color: C.mint }); }
    for (const p of items) {
      const [tx, tz] = pos(p.at), k = calm() ? 1 : clamp((now - p.t) / 420), e = ease(k); if (k < 1) busy = true;
      const x = lerp(p.from[0], tx, e), z = lerp(p.from[1], tz, e), y = (p.hop ? Math.sin(k * Math.PI) * (p.hop > 1 ? 0.9 : 0.25) : 0) + (st.picked === p.at ? 0.18 : 0); p.now = [x, z];
      const low = p.ch.toLowerCase(), white = p.ch === (st.dame ? p.ch : p.ch.toUpperCase()) && (st.dame ? low === 'w' : true), col = white ? C.paper : st.dame ? C.red : C.ink;
      if (st.dame) { out.push(piece('stone', chain(move(x, y, z), scale(0.98)), col)); if (p.ch !== low) out.push(piece('stone', chain(move(x, y + 0.19, z), scale(0.98)), col), piece('crown', chain(move(x, y + 0.19, z), scale(0.98)), C.sun)); }
      else out.push(piece(KIND[low], chain(move(x, y, z), rotY((white !== !!st.flip ? 0 : Math.PI) + (low === 'n' ? Math.PI / 2 : 0)), scale(1.02)), col));
    }
    const a = canvas.clientWidth / canvas.clientHeight, f = Math.max(1, 1.12 / a); s.render({ eye: [0, 10.4 * f, 8.3 * f], at: [0, 0, 0.35], fov: 0.62, range: 6.6, ground: { y: -0.42, dark: 0.3 }, items: out }); return busy;
  });
  if (!L) return null;
  const at = (e) => { if (!L.s.last) return -1; const r = L.s.ray(e.clientX, e.clientY), t = -r.from[1] / r.dir[1]; let x = Math.floor(r.from[0] + r.dir[0] * t + 4), z = Math.floor(r.from[2] + r.dir[2] * t + 4); if (x < 0 || z < 0 || x > 7 || z > 7) return -1; if (st?.flip) { x = 7 - x; z = 7 - z; } return z * 8 + x; };
  canvas.addEventListener('click', (e) => { const c = at(e); if (c >= 0) onCell(c); });
  canvas.addEventListener('pointermove', (e) => { const c = at(e); if (c !== hover) { hover = c; canvas.style.cursor = st?.targets.includes(c) || st?.movable?.includes(c) ? 'pointer' : ''; L.ask(); } });
  return { ...L, set(n) {
    const first = !st || st.flip !== n.flip; st = n; const now = performance.now(), want = [...n.board].flatMap((ch, i) => (ch === '.' ? [] : [{ ch, at: i }])), pool = items.slice(), next = [];
    const grab = (f) => { const i = pool.findIndex(f); return i < 0 ? null : pool.splice(i, 1)[0]; };
    for (const w of want) { const old = grab((p) => p.ch === w.ch && p.at === w.at); if (old) { next.push(old); w.ok = 1; } }
    for (const w of want) if (!w.ok) { const old = grab((p) => p.ch === w.ch) ?? grab((p) => p.ch.toLowerCase() === 'p' ? p.ch === (w.ch < 'a' ? 'P' : 'p') && n.last?.[0] === p.at : p.ch.toLowerCase() === w.ch.toLowerCase()); const far = old ? Math.max(Math.abs((old.at % 8) - (w.at % 8)), Math.abs((old.at >> 3) - (w.at >> 3))) : 0; next.push({ ...w, from: old && !first ? old.now ?? pos(old.at) : pos(w.at), t: first ? 0 : now, hop: old ? (n.dame ? far : w.ch.toLowerCase() === 'n' ? 2 : 1) : 0 }); }
    items = next; if (first) items.forEach((p) => { p.from = pos(p.at); p.t = 0; }); L.ask();
  } };
}

/** 4 Gewinnt: set({ board, line, mine }) */
export function board4(canvas, onCol) {
  let st = null, hover = -1; const born = new Map(), frame = holed(7, 6, 0.41, 0.36, 0.16), base = box(8.4, 0.3, 1.9, 0.1, 3);
  const L = loop(canvas, (s, now) => {
    if (!st) return false; let busy = false; const out = [{ g: frame, m: move(0, 3.3, 0), color: C.blue }, { g: base, m: move(0, 0, 0), color: C.blue }];
    st.board.forEach((p, i) => { if (p === null) return; const x = (i % 7) - 3, y = 5 - ((i / 7) | 0), k = calm() ? 1 : clamp((now - (born.get(i) ?? 0)) / (260 + (6 - y) * 70)); if (k < 1) busy = true; let yy = lerp(7.2, y, bounce(k)); const win = st.line?.includes(i); out.push(piece('disc', chain(move(x, yy + 0.8, 0), rotX(Math.PI / 2), scale(win ? 1.03 : 1)), p ? C.sun : C.red, { gloss: win ? 1.6 : 0.8 })); if (st.line && !win) out.at(-1).color = p ? '#a88a3c' : '#a8504a'; });
    if (hover >= 0 && st.mine !== null && st.board[hover] === null) out.push(piece('disc', chain(move(hover - 3, 7.15, 0), rotX(Math.PI / 2)), st.mine ? C.sun : C.red));
    const a = canvas.clientWidth / canvas.clientHeight, f = Math.max(1, 1.08 / a); s.render({ eye: [1.6, 5, 14.6 * f], at: [0, 3.75, 0], fov: 0.58, range: 6.5, ground: { y: -0.15, dark: 0.3 }, items: out }); return busy;
  });
  if (!L) return null;
  const col = (e) => { if (!L.s.last) return -1; const r = L.s.ray(e.clientX, e.clientY), t = -r.from[2] / r.dir[2], x = Math.round(r.from[0] + r.dir[0] * t + 3); return x < 0 || x > 6 ? -1 : x; };
  canvas.addEventListener('click', (e) => { const c = col(e); if (c >= 0) onCol(c); });
  canvas.addEventListener('pointermove', (e) => { const c = e.pointerType === 'mouse' ? col(e) : -1; if (c !== hover) { hover = c; canvas.style.cursor = st?.mine !== null && c >= 0 ? 'pointer' : ''; L.ask(); } });
  canvas.addEventListener('pointerleave', () => { hover = -1; L.ask(); });
  return { ...L, set(n) { const fresh = !st; n.board.forEach((p, i) => { if (p !== null && !born.has(i)) born.set(i, fresh ? 0 : performance.now()); if (p === null) born.delete(i); }); st = n; L.ask(); } };
}

/** Würfeltisch: set({ dice, held, rolled }) – rolled zählt die Würfe und löst die Animation aus */
export function diceTable(canvas, onDie) {
  let st = null, d = []; const felt = box(9.2, 0.3, 4.6, 0.14, 4);
  const L = loop(canvas, (s, now) => {
    if (!st) return false; let busy = false; const out = [{ g: felt, m: move(0, -0.15, 0), color: C.blue, gloss: 0.12 }];
    d.forEach((q, i) => {
      const k = calm() ? 1 : clamp((now - q.t) / (700 + i * 90)); if (k < 1) busy = true; const e = ease(k), gz = st.held[i] ? 1.35 : -0.35; q.z ??= gz; q.z += (gz - q.z) * 0.22; if (Math.abs(gz - q.z) > 0.01) busy = true; else q.z = gz;
      const x = lerp(-9 - i, (i - 2) * 1.55, e), y = 0.5 + Math.abs(Math.sin(e * Math.PI * 2.5)) * (1 - e) * 2.4, spin = (1 - e) * 13;
      out.push(die(st.dice[i], chain(move(x, st.blank ? 0.5 : y, q.z), rotY((st.held[i] ? 0 : q.yaw) + spin * 0.4), rotX(spin), rotZ(-spin * 0.8)), st.held[i] ? '#ffc21f' : '#fbf7ea', C.ink));
    });
    const a = canvas.clientWidth / canvas.clientHeight, f = Math.max(1, 1.9 / a); s.render({ eye: [0, 8.2 * f, 7.4 * f], at: [0, 0.2, 0.3], fov: 0.5, range: 6, ground: { y: -0.3, dark: 0.3 }, items: out }); return busy;
  });
  if (!L) return null;
  canvas.addEventListener('click', (e) => { if (!L.s.last || !st) return; const r = L.s.ray(e.clientX, e.clientY); const i = d.findIndex((q, j) => { const o = sub([(j - 2) * 1.55, 0.5, q.z], r.from), t = dot(o, r.dir); return dot(o, o) - t * t < 0.5; }); if (i >= 0) onDie(i); });
  return { ...L, set(n) { const now = performance.now(), roll = st && n.rolled !== st.rolled; d = n.dice.map((_, i) => (d[i] && !(roll && !n.fixed[i]) ? d[i] : { t: roll ? now : 0, yaw: Math.random() * 0.8 - 0.4, z: d[i]?.z })); st = n; L.ask(); } };
}
export const has3d = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
