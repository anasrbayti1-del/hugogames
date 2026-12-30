// Bingo (75 Zahlen) und Tombola (90 Zahlen). Die Zahlen zieht der Server im festen Takt, reklamieren müssen die Spieler selbst.
import { alive, base, byScore, finish, leaveDefault, need } from './util.js';
const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const LINES = [...seq(0, 4).map((r) => seq(0, 4).map((c) => r * 5 + c)), ...seq(0, 4).map((c) => seq(0, 4).map((r) => r * 5 + c)), [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]];
export const bingo = {
  id: 'bingo', name: 'Bingo', tagline: 'Zuhören, abstreichen, schneller rufen.', min: 2, max: 12, minutes: 5, tickMs: 4000,
  rules: ['Alle bekommen eine eigene Karte mit 24 Zahlen und einem Freifeld in der Mitte. Alle vier Sekunden kommt eine neue Zahl.', 'Streiche gezogene Zahlen selbst ab. Bei fünf in einer Reihe, Spalte oder Diagonale rufst du Bingo.', 'Das erste richtige Bingo gewinnt. Nach einem falschen Ruf bist du für drei Zahlen gesperrt.'],
  create(n, rng) {
    const card = () => { const c = seq(0, 4).map((k) => rng.shuffle(seq(k * 15 + 1, k * 15 + 15)).slice(0, 5)); return seq(0, 24).map((i) => (i === 12 ? 0 : c[i % 5][(i / 5) | 0])); };
    return { ...base(n), cards: Array.from({ length: n }, card), bag: rng.shuffle(seq(1, 75)), called: [], ban: Array(n).fill(0), line: null, last: null };
  },
  tick(s) { if (!s.bag.length) return finish(s, alive(s), 'full'); s.called.push(s.bag.pop()); s.last = null; },
  move(s, seat, m) {
    need(m.type === 'bingo', 'Unbekannter Zug.'); need(s.called.length >= s.ban[seat], `Du bist noch für ${s.ban[seat] - s.called.length} Zahlen gesperrt.`);
    const hit = LINES.find((l) => l.every((i) => i === 12 || s.called.includes(s.cards[seat][i])));
    if (!hit) { s.ban[seat] = s.called.length + 3; s.last = { type: 'wrong', by: seat }; return; }
    s.line = hit; s.last = { type: 'bingo', by: seat }; finish(s, [seat], 'bingo');
  },
  active: () => [],
  view: (s, seat) => ({ card: s.cards[seat], called: s.called, ban: Math.max(0, s.ban[seat] - s.called.length), last: s.last, line: s.over ? s.line : null, winCard: s.over && s.line ? s.cards[s.over.winners[0]] : null }),
  leave: (s, seat) => leaveDefault(s, seat),
};

export const PRIZES = [['ambo', 2, 2], ['terno', 3, 3], ['quaterna', 4, 4], ['cinquina', 5, 5], ['tombola', 15, 10]];
export function tombolaCard(rng) {
  // 3 Reihen, 9 Spalten, 5 Zahlen je Reihe, jede Spalte hat mindestens eine Zahl
  for (;;) {
    const rows = seq(0, 2).map(() => new Set(rng.shuffle(seq(0, 8)).slice(0, 5)));
    if (!seq(0, 8).every((c) => rows.some((r) => r.has(c)))) continue;
    const card = Array(27).fill(0);
    for (let c = 0; c < 9; c++) {
      const at = seq(0, 2).filter((r) => rows[r].has(c)), pool = seq(c === 0 ? 1 : c * 10, c === 8 ? 90 : c * 10 + 9);
      const nums = rng.shuffle(pool).slice(0, at.length).sort((a, b) => a - b);
      at.forEach((r, i) => (card[r * 9 + c] = nums[i]));
    }
    return card;
  }
}
export const tombola = {
  id: 'tombola', name: 'Tombola', tagline: 'Der italienische Klassiker mit fünf Preisen pro Runde.', min: 2, max: 12, minutes: 6, tickMs: 3500,
  rules: ['Alle bekommen eine Karte mit 15 Zahlen aus 1 bis 90. Alle dreieinhalb Sekunden kommt eine neue Zahl. Streiche sie selbst ab.', 'Die Preise gehen der Reihe nach weg: Ambo (2 in einer Reihe, 2 Punkte), Terno (3, 3 Punkte), Quaterna (4, 4 Punkte), Cinquina (5, 5 Punkte) und Tombola (ganze Karte, 10 Punkte).', 'Einen Preis bekommt nur, wer ihn zuerst richtig ruft. Nach einem falschen Ruf bist du für drei Zahlen gesperrt.', 'Die Tombola beendet das Spiel. Die meisten Punkte gewinnen. Es geht nur um Punkte, nie um Geld.'],
  create: (n, rng) => ({ ...base(n), cards: Array.from({ length: n }, () => tombolaCard(rng)), bag: rng.shuffle(seq(1, 90)), called: [], ban: Array(n).fill(0), prizes: {}, score: Array(n).fill(0), last: null }),
  tick(s) { if (!s.bag.length) return byScore(s, s.score); s.called.push(s.bag.pop()); s.last = null; },
  move(s, seat, m) {
    need(m.type === 'claim', 'Unbekannter Zug.'); need(s.called.length >= s.ban[seat], `Du bist noch für ${s.ban[seat] - s.called.length} Zahlen gesperrt.`);
    const p = PRIZES.find(([k]) => s.prizes[k] === undefined), rows = seq(0, 2).map((r) => s.cards[seat].slice(r * 9, r * 9 + 9).filter((v) => v && s.called.includes(v)).length);
    const ok = p[0] === 'tombola' ? rows.every((r) => r === 5) : rows.some((r) => r >= p[1]);
    if (!ok) { s.ban[seat] = s.called.length + 3; s.last = { type: 'wrong', by: seat, prize: p[0] }; return; }
    s.prizes[p[0]] = seat; s.score[seat] += p[2]; s.last = { type: 'prize', by: seat, prize: p[0] };
    if (p[0] === 'tombola') byScore(s, s.score);
  },
  active: () => [],
  view: (s, seat) => ({ card: s.cards[seat], called: s.called, ban: Math.max(0, s.ban[seat] - s.called.length), last: s.last, prizes: s.prizes, score: s.score, next: PRIZES.find(([k]) => s.prizes[k] === undefined)?.[0] ?? null }),
  leave: (s, seat) => leaveDefault(s, seat),
};
