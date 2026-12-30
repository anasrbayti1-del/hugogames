// Ansichten für UNO, Domino und Memory
import { fill, h, pl } from '../lib/dom.js';
import { icon, motif, motifs } from '../lib/icons.js';
import { button, dialog } from '../lib/ui.js';

const COL = { r: 'Rot', y: 'Gelb', g: 'Grün', b: 'Blau' }, VAL = { S: 'Aussetzen', R: 'Richtungswechsel', D: '+2' };
const label = (c) => (c === 'W0' ? 'Farbwahl' : c === 'W4' ? '+4' : `${COL[c[0]]} ${VAL[c[1]] ?? c[1]}`);
const face = (c) => { const v = c === 'W0' ? '' : c === 'W4' ? '+4' : c[1] === 'D' ? '+2' : c[1] === 'S' ? icon('skip', 34) : c[1] === 'R' ? icon('reverse', 34) : c[1]; return [h('span.mid', c[0] === 'W' ? h('i.four') : null, h('b', v))]; };
export function uno(ctx) {
  const foes = h('div.foes'), table = h('div.uno-table'), hand = h('div.hand', { role: 'group', 'aria-label': 'Deine Karten' }), bar = h('div.row.center'), info = h('p.note', { role: 'status' }); let known = 0;
  const play = (v, i) => { const c = v.hand[i]; if (c[0] !== 'W') return ctx.send({ type: 'play', index: i }); const d = dialog('Welche Farbe soll gelten?', h('div.colors', Object.entries(COL).map(([k, n]) => h('button', { type: 'button', class: 'c-' + k, onclick: () => { d.close(); ctx.send({ type: 'play', index: i, color: k }); } }, n)))); };
  return { el: h('div.uno', foes, table, info, hand, bar), update(v, r) {
    const my = v.turn === r.you && !r.over, n = (i) => (i === r.you ? 'Du' : r.players[i].name), l = v.last;
    fill(foes, Array.from({ length: r.players.length - 1 }, (_, k) => (r.you + k + 1) % r.players.length).map((i) => h('div.foe', { class: (v.turn === i && !r.over ? 'turn' : '') + (r.players[i].out ? ' out' : '') }, h('b', r.players[i].name), h('span.backs', Array.from({ length: Math.min(v.counts[i], 9) }, () => h('i'))), h('small', pl(v.counts[i], 'Karte', 'Karten')), v.said[i] && v.counts[i] === 1 && h('em', 'UNO'))));
    fill(table, h('button.ucard.back', { type: 'button', disabled: !my || v.drawn, 'aria-label': `Karte ziehen, ${v.left} im Stapel`, onclick: () => ctx.send({ type: 'draw' }) }, h('span', 'Ziehen')), h('div.ucard.flip', { class: 'c-' + (v.top[0] === 'W' ? 'w' : v.top[0]), 'aria-label': 'Oben liegt ' + label(v.top) }, face(v.top)), h('div.now', { class: 'c-' + v.color }, h('span', 'Es gilt'), h('b', COL[v.color])), r.players.length > 2 && h('div.dir', { class: v.dir > 0 ? '' : 'rev', title: 'Spielrichtung' }, icon('rotate', 34)));
    info.textContent = !l ? 'Los geht’s.' : l.type === 'uno' ? `${n(l.by)}: UNO!` : l.type === 'catch' ? `${n(l.by)} ${l.by === r.you ? 'hast' : 'hat'} ${l.who === r.you ? 'dich' : r.players[l.who].name} erwischt: zwei Strafkarten.` : l.type === 'draw' ? `${n(l.by)} ${l.by === r.you ? 'hast' : 'hat'} gezogen.` : l.type === 'pass' ? `${n(l.by)} ${l.by === r.you ? 'hast' : 'hat'} gepasst.` : `${n(l.by)}: ${label(l.card)}.${l.hit !== undefined ? ` ${n(l.hit)} ${l.hit === r.you ? 'nimmst' : 'nimmt'} Karten und ${l.hit === r.you ? 'setzt' : 'setzt'} aus.` : l.skip !== undefined ? ` ${n(l.skip)} ${l.skip === r.you ? 'setzt' : 'setzt'} aus.` : ''}`;
    const order = v.hand.map((c, i) => [c, i]).sort((a, b) => 'rygbW'.indexOf(a[0][0]) - 'rygbW'.indexOf(b[0][0]) || a[0].localeCompare(b[0]));
    fill(hand, order.map(([c, i]) => h('button.ucard', { type: 'button', class: 'c-' + (c[0] === 'W' ? 'w' : c[0]) + (v.playable.includes(i) ? ' can' : '') + (known && i >= known ? ' new' : ''), 'aria-disabled': v.playable.includes(i) ? null : 'true', 'aria-label': label(c), onclick: () => { if (v.playable.includes(i)) play(v, i); } }, face(c)))); hand.style.setProperty('--n', order.length); known = v.hand.length;
    fill(bar, r.over ? null : [v.drawn && my && button('Weitergeben', () => ctx.send({ type: 'pass' }), 'ghost'), v.hand.length <= 2 && !v.said[r.you] && button('UNO rufen', () => ctx.send({ type: 'uno' }), 'red'), v.risk !== null && v.risk !== r.you && button(`${r.players[v.risk].name} erwischen`, () => ctx.send({ type: 'catch' }), 'yellow')]);
  } };
}

const pip = { 0: '', 1: 'e', 2: 'ai', 3: 'aei', 4: 'acgi', 5: 'acegi', 6: 'acdfgi' };
export const half = (n) => h('span.half', [...'abcdefghi'].map((k) => h('i', { class: pip[n].includes(k) ? 'p' : '' })));
export const die2d = (n) => h('span.die2', half(n));
const tile = (a, b, cls = '') => h('span.tile', { class: cls }, half(a), half(b));
export function domino(ctx) {
  const chain = h('div.chain'), hand = h('div.tiles', { role: 'group', 'aria-label': 'Deine Steine' }), foes = h('div.foes'), bar = h('div.row.center'); let pick = null, v, r;
  function draw() {
    const my = v.turn === r.you && !r.over, per = Math.max(3, Math.floor(((chain.clientWidth || 700) - 30) / 88)), rows = []; if (pick !== null && !v.fits[pick]?.length) pick = null; const ends = pick === null ? [] : v.fits[pick];
    const put = (end) => { const i = pick; pick = null; ctx.send({ type: 'play', index: i, end }); }, spot = (end) => h('button.spot', { type: 'button', onclick: () => put(end) }, end === 'l' ? 'Am Anfang anlegen' : v.chain.length ? 'Am Ende anlegen' : 'Hier anfangen');
    for (let i = 0; i < v.chain.length; i += per) rows.push(v.chain.slice(i, i + per));
    fill(chain, rows.length ? rows.map((q, y) => h('div.crow', { class: y % 2 ? 'rev' : '' }, q.map(([a, b], x) => tile(...(y % 2 ? [b, a] : [a, b]), (a === b ? 'dbl' : '') + (v.last?.type === 'play' && ((v.last.end === 'l' && y + x === 0) || (v.last.end === 'r' && y * per + x === v.chain.length - 1)) ? ' new' : ''))))) : h('p.muted', my ? 'Du beginnst. Wähle einen Stein.' : 'Der erste Stein kommt gleich.'), ends.length ? h('div.row.center', ends.map(spot)) : null);
    fill(foes, r.players.map((p, i) => [p, i]).filter(([, i]) => i !== r.you).map(([p, i]) => h('div.foe', { class: (v.turn === i && !r.over ? 'turn' : '') + (p.out ? ' out' : '') }, h('b', p.name), v.reveal ? h('span.row', v.reveal[i].map((t) => tile(...t, 'mini'))) : h('span.backs', Array.from({ length: v.counts[i] }, () => h('i'))), h('small', pl(v.counts[i], 'Stein', 'Steine')))));
    fill(hand, v.hand.map((t, i) => h('button', { type: 'button', class: (v.fits[i].length ? 'can' : '') + (pick === i ? ' pick' : ''), 'aria-label': `Stein ${t[0]} zu ${t[1]}`, 'aria-disabled': v.fits[i].length ? null : 'true', onclick: () => { if (!v.fits[i].length) return; if (v.fits[i].length === 1) { pick = i; return put(v.fits[i][0]); } pick = pick === i ? null : i; draw(); } }, tile(...t))));
    fill(bar, my && !v.canPlay ? (v.stock ? button(`Ziehen (${v.stock} übrig)`, () => ctx.send({ type: 'draw' })) : button('Passen', () => ctx.send({ type: 'pass' }))) : h('span.muted', `Vorrat: ${pl(v.stock, 'Stein', 'Steine')}`));
  }
  const ro = new ResizeObserver(() => v && draw()); ro.observe(chain);
  return { el: h('div.domino', foes, chain, hand, bar), dispose: () => ro.disconnect(), update(a, b) { v = a; r = b; draw(); } };
}

export function memory(ctx) {
  const pairs = h('div.foes'), cells = Array.from({ length: 36 }, (_, i) => h('button.mcard', { type: 'button', onclick: () => ctx.send({ card: i }) }, h('span.in', h('span.bk'), h('span.fr')))), grid = h('div.mem', { role: 'group', 'aria-label': 'Karten' }, cells);
  return { el: h('div', pairs, grid), update(v, r) {
    const my = v.turn === r.you && !r.over; fill(pairs, r.players.map((p, i) => h('div.foe', { class: (v.turn === i && !r.over ? 'turn' : '') + (p.out ? ' out' : '') }, h('b', i === r.you ? 'Du' : p.name), h('small', pl(v.pairs[i], 'Paar', 'Paare')))));
    cells.forEach((c, i) => { const k = v.cards[i], up = k !== null; if (up && c.dataset.k !== String(k)) { fill(c.querySelector('.fr'), motif(k)); c.dataset.k = k; } c.classList.toggle('up', up); c.classList.toggle('won', v.won[i] !== null); c.classList.toggle('mine', v.won[i] === r.you); c.classList.toggle('free', my && v.won[i] === null && (v.miss || !v.open.includes(i))); c.setAttribute('aria-label', `Karte ${i + 1}, ${up ? motifs[k][0] : 'verdeckt'}`); });
  } };
}
