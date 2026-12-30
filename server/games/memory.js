import { base, byScore, isInt, leaveDefault, myTurn, need, next } from './util.js';
export const memory = {
  id: 'memory', name: 'Memory', tagline: 'Wo war noch mal der Leuchtturm?', min: 2, max: 4, minutes: 8, turnSeconds: 30,
  rules: ['Decke pro Zug zwei der 36 Karten auf.', 'Passen sie zusammen, bekommst du das Paar und bist gleich noch einmal dran.', 'Passen sie nicht, bleiben sie offen, bis die nächste Person ihre erste Karte aufdeckt.', 'Die meisten Paare gewinnen.'],
  create: (n, rng) => ({ ...base(n), turn: rng.int(n), cards: rng.shuffle(Array.from({ length: 36 }, (_, i) => i >> 1)), won: Array(36).fill(null), open: [], miss: false, pairs: Array(n).fill(0) }),
  move(s, seat, m) {
    myTurn(s, seat); need(isInt(m.card, 0, 35), 'Diese Karte gibt es nicht.');
    if (s.miss) { s.open = []; s.miss = false; }
    need(s.won[m.card] === null && !s.open.includes(m.card), 'Diese Karte liegt schon offen.');
    s.open.push(m.card);
    if (s.open.length < 2) return;
    if (s.cards[s.open[0]] === s.cards[s.open[1]]) {
      s.open.forEach((i) => (s.won[i] = seat)); s.open = []; s.pairs[seat]++;
      if (s.won.every((w) => w !== null)) byScore(s, s.pairs, 'pairs');
    } else { s.miss = true; s.turn = next(s, seat); }
  },
  active: (s) => [s.turn],
  view: (s) => ({ cards: s.cards.map((c, i) => (s.won[i] !== null || s.open.includes(i) || s.over ? c : null)), won: s.won, open: s.open, miss: s.miss, pairs: s.pairs, turn: s.turn }),
  leave(s, seat) { const was = s.turn === seat; leaveDefault(s, seat); if (was && !s.miss) s.open = []; },
};
