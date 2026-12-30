import { base, byScore, isInt, leaveDefault, myTurn, need, next } from './util.js';

export const CATS = ['1', '2', '3', '4', '5', '6', 'drei', 'vier', 'full', 'klein', 'gross', 'kniffel', 'chance'];
export function points(cat, d) {
  const c = [0, 0, 0, 0, 0, 0, 0]; d.forEach((v) => c[v]++);
  const sum = d.reduce((a, b) => a + b, 0), run = (n) => { let r = 0; for (let i = 1; i <= 6; i++) { r = c[i] ? r + 1 : 0; if (r >= n) return true; } return false; };
  switch (cat) {
    case 'drei': return c.some((n) => n >= 3) ? sum : 0;
    case 'vier': return c.some((n) => n >= 4) ? sum : 0;
    case 'full': return (c.includes(3) && c.includes(2)) || c.includes(5) ? 25 : 0;
    case 'klein': return run(4) ? 30 : 0;
    case 'gross': return run(5) ? 40 : 0;
    case 'kniffel': return c.includes(5) ? 50 : 0;
    case 'chance': return sum;
    default: return c[Number(cat)] * Number(cat);
  }
}
export function totals(card) {
  const up = CATS.slice(0, 6).reduce((a, k) => a + (card[k] ?? 0), 0), low = CATS.slice(6).reduce((a, k) => a + (card[k] ?? 0), 0);
  return { up, bonus: up >= 63 ? 35 : 0, low, sum: up + low + (up >= 63 ? 35 : 0) };
}
export const kniffel = {
  id: 'kniffel', name: 'Kniffel', tagline: 'Drei Würfe, fünf Würfel, dreizehn Entscheidungen.', min: 2, max: 6, minutes: 20, turnSeconds: 60,
  rules: ['Du hast bis zu drei Würfe pro Zug und darfst dazwischen beliebige Würfel liegen lassen.', 'Danach trägst du das Ergebnis in ein freies Feld ein. Passt es nicht, stehen dort null Punkte.', 'Ab 63 Punkten im oberen Teil gibt es 35 Bonuspunkte. Weitere Kniffel zählen nur in freien Feldern.', 'Nach 13 Runden gewinnt die höchste Summe.'],
  create: (n, rng) => ({ ...base(n), turn: rng.int(n), dice: [1, 2, 3, 4, 5], rolls: 0, held: [false, false, false, false, false], cards: Array.from({ length: n }, () => ({})), last: null }),
  move(s, seat, m, rng) {
    myTurn(s, seat);
    if (m.type === 'roll') {
      need(s.rolls < 3, 'Du hast schon dreimal gewürfelt.');
      const h = s.rolls === 0 ? [] : m.hold;
      need(Array.isArray(h) && h.every((i) => isInt(i, 0, 4)), 'Ungültige Auswahl.'); need(new Set(h).size < 5, 'Du hältst alle Würfel fest.');
      s.held = s.dice.map((_, i) => h.includes(i)); s.dice = s.dice.map((v, i) => (s.held[i] ? v : rng.int(6) + 1)); s.rolls++; s.last = null; return;
    }
    need(m.type === 'score' && CATS.includes(m.cat), 'Dieses Feld gibt es nicht.');
    need(s.rolls > 0, 'Würfle zuerst.'); need(s.cards[seat][m.cat] === undefined, 'Dieses Feld ist schon belegt.');
    const p = points(m.cat, s.dice); s.cards[seat][m.cat] = p; s.last = { by: seat, cat: m.cat, points: p };
    this.after(s, next(s, seat));
  },
  after(s, turn) {
    // Fertig, wenn alle verbliebenen Karten voll sind
    if (s.cards.every((c, i) => s.out[i] || Object.keys(c).length === CATS.length)) return byScore(s, s.cards.map((c) => totals(c).sum));
    s.turn = turn; s.rolls = 0; s.held = [false, false, false, false, false];
    while (Object.keys(s.cards[s.turn]).length === CATS.length) s.turn = next(s, s.turn);
  },
  active: (s) => [s.turn],
  view: (s, seat) => ({ dice: s.dice, rolls: s.rolls, held: s.held, cards: s.cards, totals: s.cards.map(totals), turn: s.turn, last: s.last, options: s.rolls > 0 && !s.over ? Object.fromEntries(CATS.filter((c) => s.cards[s.turn][c] === undefined).map((c) => [c, points(c, s.dice)])) : {} }),
  leave(s, seat) { const was = s.turn === seat; leaveDefault(s, seat); if (!s.over && was) this.after(s, s.turn); },
};
