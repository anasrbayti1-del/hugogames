// Mühle. 24 Punkte: drei Ringe zu je acht Punkten, im Uhrzeigersinn ab oben links.
import { base, drawAll, finish, isInt, leaveDefault, myTurn, need } from './util.js';

export const NEAR = Array.from({ length: 24 }, (_, i) => {
  const r = (i / 8) | 0, k = i % 8, a = [r * 8 + ((k + 1) % 8), r * 8 + ((k + 7) % 8)];
  if (k % 2 === 1) { if (r > 0) a.push(i - 8); if (r < 2) a.push(i + 8); }
  return a;
});
export const MILLS = [];
for (let r = 0; r < 3; r++) for (const k of [0, 2, 4, 6]) MILLS.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
for (const k of [1, 3, 5, 7]) MILLS.push([k, 8 + k, 16 + k]);

const inMill = (b, i) => MILLS.some((m) => m.includes(i) && m.every((c) => b[c] === b[i]));
const count = (b, p) => b.filter((c) => c === p).length;
const fly = (s, p) => s.hand[p] === 0 && count(s.board, p) === 3;

export function moves(s) {
  const p = s.turn, b = s.board;
  if (s.take) {
    const foe = b.flatMap((c, i) => (c === 1 - p ? [i] : [])), free = foe.filter((i) => !inMill(b, i));
    return (free.length ? free : foe).map((take) => ({ take }));
  }
  const empty = b.flatMap((c, i) => (c === null ? [i] : []));
  if (s.hand[p] > 0) return empty.map((to) => ({ to }));
  return b.flatMap((c, i) => (c !== p ? [] : (fly(s, p) ? empty : NEAR[i].filter((t) => b[t] === null)).map((to) => ({ from: i, to }))));
}
function pass(s, seat) {
  s.take = false; s.turn = 1 - seat;
  if (s.hand[1 - seat] === 0 && count(s.board, 1 - seat) < 3) return finish(s, [seat], 'captured');
  if (!moves(s).length) return finish(s, [seat], 'blocked');
  if (s.quiet >= 60) drawAll(s, 'quiet');
}
export const muehle = {
  id: 'muehle', name: 'Mühle', tagline: 'Drei in einer Reihe, dann wird weggenommen.', min: 2, max: 2, minutes: 10, turnSeconds: 60,
  rules: ['Setzt abwechselnd eure neun Steine. Danach zieht ihr entlang der Linien auf freie Nachbarpunkte.', 'Drei eigene Steine auf einer Linie sind eine Mühle. Dafür nimmst du einen gegnerischen Stein, der in keiner Mühle steht. Gibt es keinen solchen, darfst du auch aus einer Mühle nehmen.', 'Mit nur noch drei Steinen darfst du auf jeden freien Punkt springen.', 'Wer weniger als drei Steine hat oder nicht mehr ziehen kann, verliert. Nach 60 Zügen ohne Mühle endet es unentschieden.'],
  create: () => ({ ...base(2), board: Array(24).fill(null), hand: [9, 9], take: false, last: null, quiet: 0 }),
  move(s, seat, m) {
    myTurn(s, seat);
    if (s.take) {
      need(isInt(m.take, 0, 23) && moves(s).some((k) => k.take === m.take), 'Diesen Stein darfst du nicht nehmen.');
      s.board[m.take] = null; s.last = { take: m.take }; return pass(s, seat);
    }
    need(isInt(m.to, 0, 23) && moves(s).some((k) => k.to === m.to && k.from === (m.from ?? undefined)), 'Dieser Zug ist nicht erlaubt.');
    if (m.from === undefined || m.from === null) s.hand[seat]--; else { s.board[m.from] = null; s.quiet++; }
    s.board[m.to] = seat; s.last = { from: m.from ?? null, to: m.to };
    if (inMill(s.board, m.to)) { s.take = true; s.quiet = 0; return; }
    pass(s, seat);
  },
  active: (s) => [s.turn],
  view: (s, seat) => ({ board: s.board, hand: s.hand, take: s.take, turn: s.turn, last: s.last, fly: [fly(s, 0), fly(s, 1)], moves: !s.over && seat === s.turn ? moves(s) : [] }),
  leave: (s, seat) => leaveDefault(s, seat),
};
