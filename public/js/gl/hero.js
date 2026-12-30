// Der Tisch auf der Startseite: Figuren fallen hinein, die Kamera folgt der Maus, ein Klick lässt den nächsten Würfel rollen.
import { bounce, chain, clamp, dot, ease, move, rotX, rotY, rotZ, scale, sub } from './math.js';
import { C, cardTex, die, dominoTex, geo, numTex, ownModels, piece } from './props.js';
import { tryStage } from './stage.js';
import { holed } from './geo.js';
import { calm } from '../lib/prefs.js';

export function heroScene(canvas) {
  const s = tryStage(canvas); if (!s) return null;
  const board = holed(5, 4, 0.4, 0.34), cast = [], dice = [];
  let mx = 0, my = 0, cx = 0, cy = 0, raf = 0, t0 = 0, dead = false, visible = true;
  const put = (x, z, make, delay = 0, y = 0) => cast.push({ x, y, z, make, delay });
  function fill() {
    put(0.3, -2.4, (t) => [{ g: board, m: chain(t, move(0, 2.35, 0), scale(1.02)), color: C.red }, ...[[0, 0, 0], [1, 0, 1], [2, 0, 0], [3, 0, 1], [4, 0, 1], [1, 1, 0], [2, 1, 1], [3, 1, 0], [2, 2, 0]].map(([a, b, c]) => piece('disc', chain(t, move(0, 2.35, 0), scale(1.02), move(a - 2, b - 1.5, 0), rotX(Math.PI / 2)), c ? '#ffffff' : C.sun))], 0);
    put(-2.75, -0.55, (t) => [piece('king', chain(t, scale(2.15)), C.paper)], 0.16);
    put(3.3, -0.55, (t) => [piece('knight', chain(t, rotY(-0.55), scale(2)), C.sun)], 0.24);
    put(-1.35, 0.95, (t) => [piece('pawn', chain(t, scale(1.75)), C.mint)], 0.34);
    put(3.05, 1.5, (t) => [0, 1, 2].map((i) => piece('stone', chain(t, move(i * 0.03, i * 0.24, 0), scale(1.35, 1.25, 1.35)), i % 2 ? C.paper : C.red)), 0.42);
    put(-3.1, 1.75, (t) => [{ g: geo('tile'), m: chain(t, move(0, 0.12, 0), rotY(1.05)), tex: dominoTex(6, 5) }], 0.5);
    put(1.55, -0.35, (t) => [{ g: geo('card'), m: chain(t, move(0, 0.03, 0), rotY(0.5)), tex: cardTex('#1f8ef0', '8'), gloss: 0.5 }, { g: geo('card'), m: chain(t, move(0.42, 0.07, 0.18), rotY(-0.05)), tex: cardTex('#10b583', '3'), gloss: 0.5 }], 0.3);
    put(4.35, 0.9, (t) => [piece('keg', chain(t, move(0, 0.42, 0), rotX(Math.PI / 2)), '#ffffff', { tex: numTex(77, '#edc38b', '#a02a1c'), gloss: 0.35 })], 0.55);
    [[0.15, 1.6, 5, '#fbf7ea', C.ink, 0.45, 0.4], [1.5, 2.15, 3, C.sun, C.ink, 0.6, -0.5]].forEach(([x, z, n, bg, pip, delay, yaw]) => { const d = { x, z, n, yaw, bg, pip, roll: null }; dice.push(d); put(x, z, (t) => { let k = 1; if (d.roll) k = d.roll.k; const h = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 2.1, spin = (1 - ease(k)) * 9; return [die(d.n, chain(t, move(0, 0.55 + Math.max(0, h) * (k < 0.8 ? 1 : 0) + (k >= 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI) * 0.22 : 0), 0), rotY(d.yaw + spin * 0.3), rotX(spin), rotZ(spin * 0.7), scale(1.1)), d.bg, d.pip)]; }, delay); });
  }
  function draw(now) {
    raf = 0; if (dead) return; if (!t0) t0 = now; const age = calm() ? 99 : (now - t0) / 1000; let busy = age < 1.9;
    cx += (mx - cx) * 0.07; cy += (my - cy) * 0.07; if (Math.abs(mx - cx) + Math.abs(my - cy) > 0.002) busy = true;
    for (const d of dice) if (d.roll) { d.roll.k = clamp((now - d.roll.t) / 900); if (d.roll.k >= 1) d.roll = null; else busy = true; }
    const w = canvas.clientWidth, h = canvas.clientHeight, narrow = w < 820; s.size(w, h);
    const items = cast.flatMap((c) => { const k = clamp((age - c.delay) / 1.1), y = (1 - bounce(k)) * 9; return k <= 0 ? [] : c.make(chain(move(c.x, c.y + y, c.z), rotZ((1 - ease(k)) * 0.35))); });
    const dist = narrow ? 17 : 13.4; s.render({ eye: [cx * 1.6, 4.9 - cy * 0.7 + (narrow ? 1.4 : 0), dist], at: [0.55, 1.35, 0], fov: narrow ? 0.5 : 0.52, range: 7.5, ground: { y: 0, dark: 0.42 }, items, shift: narrow ? [0, 0] : [-0.44, 0.06] });
    canvas.classList.add('on'); if (busy) ask();
  }
  const ask = () => { if (!dead && visible) raf ||= requestAnimationFrame(draw); };
  const onMove = (e) => { if (e.pointerType !== 'mouse' || calm()) return; mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; ask(); };
  addEventListener('pointermove', onMove, { passive: true });
  const hit = (e) => { if (!s.last) return null; const r = s.ray(e.clientX, e.clientY); return dice.find((d) => { const o = sub([d.x, 0.55, d.z], r.from), t = dot(o, r.dir), q = dot(o, o) - t * t; return q < 0.75; }); };
  canvas.addEventListener('click', (e) => { const d = hit(e); if (!d || d.roll) return; d.n = 1 + Math.floor(Math.random() * 6); d.yaw = Math.random() * 1.6 - 0.8; if (!calm()) d.roll = { t: performance.now(), k: 0 }; canvas.dispatchEvent(new CustomEvent('dice', { detail: d.n })); ask(); });
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = hit(e) ? 'pointer' : ''; });
  const ro = new ResizeObserver(ask); ro.observe(canvas); const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; ask(); }); io.observe(canvas);
  Promise.all([ownModels(), document.fonts.load('40px "Archivo Black"')]).then(() => { if (dead) return; fill(); ask(); });
  return { dispose() { dead = true; ro.disconnect(); io.disconnect(); removeEventListener('pointermove', onMove); s.dispose(); } };
}
