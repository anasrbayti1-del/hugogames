// Ansichten für Schach, Dame, 4 Gewinnt, Tic-Tac-Toe, Mühle und Schiffe versenken
import { board4, board8, has3d } from '../gl/board3d.js';
import { fill, h } from '../lib/dom.js';
import { chessPiece } from '../lib/icons.js';
import { prefs, setPref } from '../lib/prefs.js';
import { button, choice, dialog } from '../lib/ui.js';

/** Umschalter zwischen 3D-Tisch und klassischem 2D-Brett */
function dual(make3d, flat) {
  const box = h('div.dual'); let three = null, last = null, want = prefs().three && has3d();
  const sw = has3d() ? choice('Darstellung', [['3', '3D-Tisch'], ['2', '2D-Brett']], want ? '3' : '2', (v) => { want = v === '3'; setPref('three', want); build(); }) : null;
  function build() { three?.dispose(); three = null; if (want) { const c = h('canvas.table3d', { role: 'img', 'aria-label': 'Spieltisch in 3D. Für die Bedienung mit Tastatur oder Screenreader auf 2D-Brett umschalten.' }); fill(box, c); three = make3d(c); } if (!three) { want = false; fill(box, flat.el); } if (last) push(last); }
  const push = (s) => { last = s; three ? three.set(s) : flat.set(s); };
  build(); return { el: h('div.board-wrap', box, sw), set: push, dispose: () => three?.dispose() };
}
const NAMES = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
const field = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3));

function eight(ctx, isDame) {
  let v, picked = null, room;
  const flat = (() => {
    const el = h('div.b8', { role: 'grid', 'aria-label': 'Spielbrett' }); let cur;
    return { el, set(s) { const focus = el.contains(document.activeElement) ? Number(document.activeElement.dataset.i) : null; cur = s; const order = Array.from({ length: 64 }, (_, i) => (s.flip ? 63 - i : i));
      fill(el, order.map((i) => { const p = s.board[i], dark = ((i % 8) + (i >> 3)) % 2, white = isDame ? p.toLowerCase() === 'w' : p < 'a'; return h('button', { type: 'button', 'data-i': String(i), class: [dark ? 'd' : '', cur.last?.includes(i) ? 'last' : '', s.picked === i ? 'pick' : '', s.targets.includes(i) ? 'to' : '', s.check === i ? 'chk' : ''].join(' '), 'aria-label': `${field(i)}${p === '.' ? '' : ', ' + (white ? 'weißer ' : isDame ? 'roter ' : 'schwarzer ') + (isDame ? (p < 'a' ? 'Damestein' : 'Stein') : NAMES[p.toLowerCase()])}`, onclick: () => tap(i) }, p === '.' ? null : isDame ? h('i.man', { class: (white ? 'w' : 'b') + (p < 'a' ? ' king' : '') }) : chessPiece(p)); }));
      if (focus !== null) el.querySelector(`[data-i="${focus}"]`)?.focus(); } };
  })();
  const view = dual((c) => board8(c, (i) => tap(i)), flat);
  const targets = () => (picked === null ? [] : [...new Set(v.moves.filter((m) => m.from === picked).map((m) => m.to))]);
  const show = () => view.set({ board: v.board, dame: isDame, flip: room.you === 1, picked, targets: targets(), movable: [...new Set(v.moves.map((m) => m.from))], last: v.last ? [v.last.from, v.last.to] : null, check: v.check ?? -1 });
  async function tap(i) {
    if (!v.moves.length) return; if (picked !== null && targets().includes(i)) {
      const opts = v.moves.filter((m) => m.from === picked && m.to === i); let m = opts[0];
      if (opts.length > 1) m = await new Promise((ok) => { const d = dialog('Bauer umwandeln', h('div.row', opts.map((o) => h('button.btn.ghost.promo', { type: 'button', 'aria-label': NAMES[o.promo], onclick: () => { ok(o); d.close(); } }, chessPiece(room.you === 0 ? o.promo.toUpperCase() : o.promo), NAMES[o.promo])))); d.addEventListener('close', () => ok(null)); });
      if (m) { picked = null; ctx.send(m.promo ? { from: m.from, to: m.to, promo: m.promo } : { from: m.from, to: m.to }); } else show(); return;
    }
    picked = picked === i ? null : v.moves.some((m) => m.from === i) ? i : null; show();
  }
  const side = h('div.game-extra');
  return { el: h('div', view.el, side), dispose: view.dispose, update(nv, r) {
    v = nv; room = r; picked = v.chain ?? (v.moves.some((m) => m.from === picked) ? picked : null); show(); if (isDame) { fill(side, r.over ? null : v.moves[0]?.hit !== undefined && h('p.note', 'Du musst schlagen.')); return; }
    const pairs = []; for (let i = 0; i < v.log.length; i += 2) pairs.push(h('li', h('span', v.log[i]), h('span', v.log[i + 1] ?? '')));
    fill(side, !r.over && (v.offer === null ? button('Remis anbieten', () => ctx.send({ type: 'offer' }), 'ghost small') : v.offer === r.you ? h('p.note', 'Remis angeboten. Dein Zug nimmt nichts zurück, die andere Person entscheidet.') : h('div.note.row', h('span', 'Dir wird Remis angeboten.'), button('Annehmen', () => ctx.send({ type: 'accept' }), 'small'), button('Ablehnen', () => ctx.send({ type: 'decline' }), 'ghost small'))), pairs.length ? h('details', h('summary', 'Zugliste'), h('ol.log', pairs)) : null);
  } };
}
export const schach = (ctx) => eight(ctx, false);
export const dame = (ctx) => eight(ctx, true);

export function vier(ctx) {
  let v, room; const drop = (c) => { if (v.turn === room.you && !room.over) ctx.send({ col: c }); };
  const el = h('div.c4', { role: 'group', 'aria-label': 'Spielgitter' }), flat = { el, set(s) { const f = el.contains(document.activeElement) ? document.activeElement.dataset.c : null; fill(el, Array.from({ length: 7 }, (_, c) => h('button', { type: 'button', 'data-c': String(c), 'aria-label': `Spalte ${c + 1}, ${s.board.filter((p, i) => i % 7 === c && p !== null).length} von 6 belegt`, onclick: () => drop(c) }, Array.from({ length: 6 }, (_, y) => { const i = y * 7 + c, p = s.board[i]; return h('i', { class: [p === 0 ? 'r' : p === 1 ? 'y' : '', s.line?.includes(i) ? 'win' : '', s.last === i ? 'new' : ''].join(' ') }); })))); if (f) el.querySelector(`[data-c="${f}"]`)?.focus(); } };
  const view = dual((c) => board4(c, drop), flat);
  return { el: view.el, dispose: view.dispose, update(nv, r) { v = nv; room = r; view.set({ board: v.board, line: v.line, last: v.last, mine: v.turn === r.you && !r.over ? r.you : null }); } };
}
export function ttt(ctx) {
  const el = h('div.ttt', { role: 'group', 'aria-label': 'Spielfeld' }); let old = [];
  return { el, update(v, r) {
    fill(el, v.board.map((p, i) => h('button', { type: 'button', disabled: p !== null || v.turn !== r.you || !!r.over, class: v.line?.includes(i) ? 'win' : '', 'aria-label': `Feld ${i + 1}, ${p === null ? 'frei' : p ? 'Kreis' : 'Kreuz'}`, onclick: () => ctx.send({ cell: i }) }, p === null ? null : h('svg', { viewBox: '0 0 100 100', class: old[i] === p ? '' : 'draw' }, p ? h('circle', { cx: 50, cy: 50, r: 30, class: 'o' }) : h('path', { d: 'M22 22L78 78M78 22L22 78', class: 'x' }))))); old = v.board;
  } };
}

const XY = Array.from({ length: 24 }, (_, i) => { const r = [41, 28, 15][(i / 8) | 0], k = i % 8, [x, y] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]][k]; return [50 + x * r, 50 + y * r]; });
export function muehle(ctx) {
  let v, r, pick = null; const el = h('div.mill'), info = h('p.note');
  function draw() {
    const go = v.moves, to = v.take ? [] : go.filter((m) => (m.from ?? null) === pick).map((m) => m.to), takes = go.map((m) => m.take).filter((t) => t !== undefined), from = go.map((m) => m.from).filter((f) => f !== undefined);
    fill(el, h('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, [41, 28, 15].map((q) => h('rect', { x: 50 - q, y: 50 - q, width: q * 2, height: q * 2 })), [[50, 9, 50, 35], [50, 65, 50, 91], [9, 50, 35, 50], [65, 50, 91, 50]].map(([a, b, c, d]) => h('line', { x1: a, y1: b, x2: c, y2: d }))),
      XY.map(([x, y], i) => { const p = v.board[i]; return h('button', { type: 'button', style: { left: x + '%', top: y + '%' }, class: [p === null ? '' : p ? 'b' : 'w', to.includes(i) ? 'to' : '', takes.includes(i) ? 'take' : '', pick === i ? 'pick' : '', v.last?.to === i ? 'last' : ''].join(' '), 'aria-label': `Punkt ${i + 1}, ${p === null ? 'frei' : p ? 'dunkler Stein' : 'heller Stein'}`, onclick: () => { if (takes.includes(i)) return ctx.send({ take: i }); if (to.includes(i)) { const m = pick === null ? { to: i } : { from: pick, to: i }; pick = null; return ctx.send(m); } pick = from.includes(i) && pick !== i ? i : null; draw(); } }); }));
  }
  return { el: h('div.board-wrap', el, info), update(nv, room) { v = nv; r = room; if (pick !== null && v.board[pick] !== r.you) pick = null; draw(); const me = v.hand[r.you]; info.textContent = r.over ? '' : v.turn !== r.you ? `Auf der Hand: du ${me}, Gegenseite ${v.hand[1 - r.you]}.` : v.take ? 'Mühle! Nimm einen markierten Stein.' : me ? `Setze einen Stein. Du hast noch ${me}.` : v.fly[r.you] ? 'Du darfst springen: Wähle einen Stein und einen freien Punkt.' : 'Wähle einen Stein und ziehe ihn auf einen Nachbarpunkt.'; } };
}

const LEN = [5, 4, 3, 3, 2], SHIP = ['Flugzeugträger', 'Schlachtschiff', 'Kreuzer', 'U-Boot', 'Zerstörer'];
export function schiffe(ctx) {
  let ships = [], pick = 0, vert = false, room, hover = null, setup = false;
  const el = h('div.fleet'), cellsOf = (s, i) => Array.from({ length: LEN[i] }, (_, k) => s.at + k * (s.v ? 10 : 1));
  const ok = (at, v, i) => (v ? ((at / 10) | 0) + LEN[i] <= 10 : (at % 10) + LEN[i] <= 10) && !cellsOf({ at, v }, i).some((c) => ships.some((s, j) => s && j !== i && cellsOf(s, j).includes(c)));
  const random = () => { do { ships = []; for (let i = 0; i < 5; i++) { let a, v, n = 0; do { a = Math.floor(Math.random() * 100); v = Math.random() < 0.5; } while (!ok(a, v, i) && ++n < 200); ships[i] = { at: a, v }; } } while (!ships.every((s, i) => ok(s.at, s.v, i))); };
  const name = (c) => 'ABCDEFGHIJ'[c % 10] + (((c / 10) | 0) + 1);
  const grid = (label, cell) => h('div.sea', h('h3', label), h('div.sea-grid', { role: 'group', 'aria-label': label }, Array.from({ length: 100 }, (_, c) => cell(c))));
  function plan() {
    const mine = new Map(ships.flatMap((s, i) => (s ? cellsOf(s, i).map((c) => [c, i]) : []))), ghost = hover !== null && pick !== null ? cellsOf({ at: hover, v: vert }, pick).filter((c) => c < 100 && (vert || ((c / 10) | 0) === ((hover / 10) | 0))) : [], good = hover !== null && pick !== null && ok(hover, vert, pick);
    fill(el, grid('Stelle deine Flotte auf', (c) => h('button', { type: 'button', class: [mine.has(c) ? 'ship' : '', mine.get(c) === pick ? 'pick' : '', ghost.includes(c) ? (good ? 'good' : 'bad') : ''].join(' '), 'aria-label': name(c) + (mine.has(c) ? ', ' + SHIP[mine.get(c)] : ''), onpointerenter: (e) => { if (e.pointerType === 'mouse' && hover !== c) { hover = c; plan(); } }, onclick: () => { hover = null; if (mine.has(c) && mine.get(c) !== pick) { pick = mine.get(c); vert = ships[pick].v; } else if (pick !== null && ok(c, vert, pick)) { ships[pick] = { at: c, v: vert }; const n = LEN.findIndex((_, i) => !ships[i]); pick = n < 0 ? pick : n; } plan(); } })),
      h('div.stack', h('p', 'Wähle ein Schiff und klicke auf sein oberes oder linkes Ende.'), h('div.ships', LEN.map((l, i) => h('button.shipbtn', { type: 'button', class: (pick === i ? 'on' : '') + (ships[i] ? ' set' : ''), onclick: () => { pick = i; vert = ships[i]?.v ?? vert; plan(); } }, h('span', SHIP[i]), h('span.pegs', Array.from({ length: l }, () => h('i')))))),
        h('div.row', button(vert ? 'Senkrecht' : 'Waagerecht', () => { vert = !vert; if (ships[pick] && ok(ships[pick].at, vert, pick)) ships[pick].v = vert; plan(); }, 'ghost', 'rotate'), button('Zufällig verteilen', () => { random(); pick = 0; plan(); }, 'ghost')), h('button.btn', { type: 'button', disabled: LEN.some((_, i) => !ships[i]), onclick: () => ctx.send({ ships: ships.map((s) => ({ at: s.at, v: s.v })) }) }, 'Flotte ist bereit')));
  }
  return { el, update(v, r) {
    room = r; if (v.phase === 'setup' && !v.mine) { if (!setup) { setup = true; plan(); } return; } setup = false; if (v.phase === 'setup') { fill(el, h('p.note', 'Deine Flotte steht. Warte, bis die andere Seite fertig ist.')); return; }
    const f = new Map(v.fired.map((s) => [s.cell, s.hit])), g = new Map(v.received.map((s) => [s.cell, s.hit])), sunk = new Set(v.sunk.flat()), mine = new Set(v.mine.flat()), foe = new Set((v.foe ?? []).flat()), my = v.turn === r.you && !r.over, focus = el.querySelector('.aim')?.contains(document.activeElement) ? document.activeElement.dataset.c : null;
    const a = grid('Gegnerisches Meer', (c) => h('button', { type: 'button', 'data-c': String(c), disabled: !my || f.has(c), class: [f.has(c) ? (f.get(c) ? 'hit' : 'miss') : '', sunk.has(c) ? 'sunk' : '', foe.has(c) && !f.get(c) ? 'ship' : '', v.last?.by === r.you && v.last.cell === c ? 'new' : ''].join(' '), 'aria-label': `${name(c)}${f.has(c) ? (f.get(c) ? ', Treffer' : ', Wasser') : ''}`, onclick: () => ctx.send({ cell: c }) })); a.classList.add('aim');
    fill(el, a, grid('Deine Flotte', (c) => h('span', { class: [mine.has(c) ? 'ship' : '', g.has(c) ? (g.get(c) ? 'hit' : 'miss') : '', v.last?.by === 1 - r.you && v.last.cell === c ? 'new' : ''].join(' ') }))); if (focus) el.querySelector(`.aim [data-c="${focus}"]`)?.focus();
  } };
}
