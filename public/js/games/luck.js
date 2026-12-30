// Ansichten für Kniffel, Bingo und Tombola
import { diceTable, has3d } from '../gl/board3d.js';
import { fill, h, pl } from '../lib/dom.js';
import { prefs } from '../lib/prefs.js';
import { play } from '../lib/sound.js';
import { button } from '../lib/ui.js';
import { die2d } from './cards.js';

const TOP = [['1', 'Einer'], ['2', 'Zweier'], ['3', 'Dreier'], ['4', 'Vierer'], ['5', 'Fünfer'], ['6', 'Sechser']], LOW = [['drei', 'Dreierpasch'], ['vier', 'Viererpasch'], ['full', 'Full House'], ['klein', 'Kleine Straße'], ['gross', 'Große Straße'], ['kniffel', 'Kniffel'], ['chance', 'Chance']];
export function kniffel(ctx) {
  let hold = new Set(), v, r, turnKey = '', rolled = 0, sig = ''; const canvas = h('canvas.dice3d', { role: 'img', 'aria-label': 'Würfeltisch' }), three = prefs().three && has3d() ? diceTable(canvas, (i) => tap(i)) : null;
  const dice = h('div.dice', { role: 'group', 'aria-label': 'Würfel' }), bar = h('div.row.center'), sheet = h('div.sheet'), mine = () => v.turn === r.you && !r.over;
  function tap(i) { if (!mine() || v.rolls === 0 || v.rolls >= 3) return; hold.has(i) ? hold.delete(i) : hold.add(i); draw(); }
  function draw() {
    const my = mine(), held = v.dice.map((_, i) => (my ? hold.has(i) : v.held[i] && v.rolls > 0));
    three?.set({ dice: v.dice, held, rolled, fixed: v.held, blank: v.rolls === 0 });
    fill(dice, v.dice.map((n, i) => h('button', { type: 'button', class: (held[i] ? 'held' : '') + (v.rolls === 0 ? ' blank' : ''), disabled: !my || v.rolls === 0 || v.rolls >= 3, 'aria-pressed': String(held[i]), 'aria-label': `Würfel ${i + 1}: ${n}${held[i] ? ', bleibt liegen' : ''}`, onclick: () => tap(i) }, die2d(n))));
    fill(bar, r.over ? null : my ? [v.rolls < 3 && h('button.btn', { type: 'button', disabled: hold.size === 5, onclick: () => ctx.send({ type: 'roll', hold: [...hold] }) }, v.rolls === 0 ? 'Würfeln' : `Noch einmal würfeln (${3 - v.rolls} übrig)`), h('span.muted', v.rolls === 0 ? '' : v.rolls < 3 ? 'Tippe Würfel an, die liegen bleiben sollen, oder trage unten ein.' : 'Trage dein Ergebnis unten ein.')] : h('span.muted', v.rolls ? `Wurf ${v.rolls} von 3` : 'Gleich wird gewürfelt.'));
    const cell = (k, name) => h('tr', h('th', { scope: 'row' }, name), v.cards.map((c, i) => { const done = c[k] !== undefined, can = !done && i === v.turn && v.options[k] !== undefined; return h('td', { class: (v.last?.by === i && v.last.cat === k ? 'new' : '') + (i === r.you ? ' me' : '') }, done ? c[k] : can ? (my ? h('button', { type: 'button', class: v.options[k] ? 'pts' : 'zero', 'aria-label': `${name}: ${v.options[k]} Punkte eintragen`, onclick: () => ctx.send({ type: 'score', cat: k }) }, v.options[k]) : h('span.maybe', v.options[k])) : ''); })), sum = (name, f, cls = '') => h('tr.sum', { class: cls }, h('th', { scope: 'row' }, name), v.totals.map((t, i) => h('td', { class: i === r.you ? 'me' : '' }, f(t))));
    fill(sheet, h('table', h('thead', h('tr', h('th', ''), r.players.map((p, i) => h('th', { scope: 'col', class: (i === v.turn && !r.over ? 'turn' : '') + (p.out ? ' out' : '') }, i === r.you ? 'Du' : p.name)))), h('tbody', TOP.map((c) => cell(...c)), sum('Bonus ab 63', (t) => (t.bonus ? '35' : `${t.up}/63`)), LOW.map((c) => cell(...c)), sum('Gesamt', (t) => t.sum, 'total'))));
  }
  return { el: h('div.kniffel', h('div.dice-area', three && canvas, dice, bar), sheet), dispose: () => three?.dispose(), update(a, b) { v = a; r = b; const k = `${r.round}-${v.turn}-${Object.keys(v.cards[v.turn]).length}`; if (k !== turnKey) { turnKey = k; hold = new Set(); } const s = k + v.rolls; if (s !== sig) { if (v.rolls > 0) { if (sig) play('dice'); rolled++; } sig = s; } draw(); } };
}

// Selbst gesetzte Kreuze bleiben auf dem Gerät, damit sie ein Neuladen überstehen.
function marks(r) { const key = `hugo-marks-${r.code}-${r.round}`; let m; try { m = new Set(JSON.parse(sessionStorage.getItem(key) || '[]')); } catch { m = new Set(); } return { has: (n) => m.has(n), flip(n) { m.has(n) ? m.delete(n) : m.add(n); try { sessionStorage.setItem(key, JSON.stringify([...m])); } catch { /* egal */ } } }; }
function caller(max, group) {
  const ball = h('div.ball', { 'aria-live': 'assertive' }), before = h('div.before'), board = h('div.called', { class: 'n' + max, 'aria-label': 'Gezogene Zahlen' }), cells = Array.from({ length: max }, (_, i) => h('i', i + 1)); board.append(...cells); let n = -1;
  return { el: h('div.caller', h('div.row', ball, before), h('details', { open: innerWidth > 700 }, h('summary', 'Alle gezogenen Zahlen'), board)), set(called) { if (called.length === n) return; const last = called.at(-1); fill(ball, last ? h('span', { class: 'g' + (((last - 1) / (max === 75 ? 15 : 18)) | 0) }, max === 75 && h('small', group(last)), h('b', last)) : h('em', 'Gleich geht’s los')); if (n >= 0 && last) play('number'); n = called.length; fill(before, called.slice(-6, -1).reverse().map((x) => h('span', x))); cells.forEach((c, i) => c.classList.toggle('on', called.includes(i + 1))); } };
}
const wrong = (v, r, el) => { const l = v.last; el.textContent = v.ban && !r.over ? `Das war zu früh. Du kannst in ${pl(v.ban, 'Zahl', 'Zahlen')} wieder rufen.` : l?.type === 'wrong' ? `${r.players[l.by].name} hat zu früh gerufen.` : ''; };
export function bingo(ctx) {
  const c = caller(75, (n) => 'BINGO'[((n - 1) / 15) | 0]), grid = h('div.bcard'), info = h('p.note', { role: 'status' }), call = h('button.btn.red.big', { type: 'button', onclick: () => ctx.send({ type: 'bingo' }) }, 'Bingo!'); let m, key;
  return { el: h('div.lotto', c.el, h('div.stack', h('div.bhead', { 'aria-hidden': 'true' }, [...'BINGO'].map((x) => h('b', x))), grid, call, info)), update(v, r) {
    if (key !== r.round) { key = r.round; m = marks(r); } c.set(v.called); call.disabled = !!r.over || v.ban > 0 || r.players[r.you].out;
    fill(grid, v.card.map((n, i) => h('button', { type: 'button', class: (n === 0 || m.has(n) ? 'on' : '') + (n === 0 ? ' free' : '') + (v.line?.includes(i) && r.over.winners[0] === r.you ? ' win' : ''), 'aria-pressed': String(n === 0 || m.has(n)), 'aria-label': n ? String(n) : 'Freifeld', onclick: (e) => { if (!n || r.over) return; if (!m.has(n) && !v.called.includes(n)) { e.currentTarget.classList.remove('no'); void e.currentTarget.offsetWidth; e.currentTarget.classList.add('no'); return; } m.flip(n); e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', String(m.has(n))); } }, n || h('svg', { viewBox: '0 0 48 48', width: 30 }, h('path', { d: 'M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z', fill: 'currentColor' })))));
    wrong(v, r, info);
  } };
}
const PRIZE = { ambo: ['Ambo', '2 in einer Reihe', 2], terno: ['Terno', '3 in einer Reihe', 3], quaterna: ['Quaterna', '4 in einer Reihe', 4], cinquina: ['Cinquina', '5 in einer Reihe', 5], tombola: ['Tombola', 'ganze Karte', 10] };
export function tombola(ctx) {
  const c = caller(90), grid = h('div.tcard'), info = h('p.note', { role: 'status' }), prizes = h('ol.prizes'), score = h('div.foes'), call = h('button.btn.red.big', { type: 'button', onclick: () => ctx.send({ type: 'claim' }) }); let m, key;
  return { el: h('div.lotto', c.el, h('div.stack', score, prizes, grid, call, info)), update(v, r) {
    if (key !== r.round) { key = r.round; m = marks(r); } c.set(v.called); call.disabled = !!r.over || v.ban > 0 || r.players[r.you].out; call.textContent = v.next ? `${PRIZE[v.next][0]} rufen` : 'Fertig';
    fill(score, r.players.map((p, i) => h('div.foe', { class: p.out ? 'out' : '' }, h('b', i === r.you ? 'Du' : p.name), h('small', pl(v.score[i], 'Punkt', 'Punkte')))));
    fill(prizes, Object.entries(PRIZE).map(([k, [n, t, q]]) => h('li', { class: v.next === k ? 'next' : v.prizes[k] !== undefined ? 'gone' : '' }, h('b', n), h('small', v.prizes[k] !== undefined ? `an ${v.prizes[k] === r.you ? 'dich' : r.players[v.prizes[k]].name}` : `${t}, ${pl(q, 'Punkt', 'Punkte')}`))));
    fill(grid, v.card.map((n) => (n ? h('button', { type: 'button', class: m.has(n) ? 'on' : '', 'aria-pressed': String(m.has(n)), onclick: (e) => { if (r.over) return; if (!m.has(n) && !v.called.includes(n)) { e.currentTarget.classList.remove('no'); void e.currentTarget.offsetWidth; e.currentTarget.classList.add('no'); return; } m.flip(n); e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', String(m.has(n))); } }, n) : h('span'))));
    wrong(v, r, info);
  } };
}
