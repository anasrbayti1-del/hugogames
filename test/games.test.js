import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../server/games/index.js';
import { apply, fromFen, legal, startPos } from '../server/games/chess.js';
import { points, totals, CATS } from '../server/games/kniffel.js';
import { GameError } from '../server/games/util.js';
import { tombolaCard } from '../server/games/lotto.js';

// Reproduzierbarer Zufall
export function seeded(seed) {
  const r = { int(n) { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); } };
  r.shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = r.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return r;
}
const perft = (g, d) => (d === 0 ? 1 : legal(g).reduce((n, m) => n + perft(apply(g, m), d - 1), 0));

test('Schach: Zugzahlen stimmen mit bekannten Referenzwerten überein', () => {
  assert.equal(perft(startPos(), 3), 8902);
  assert.equal(perft(startPos(), 4), 197281);
  assert.equal(perft(fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3), 97862);
  assert.equal(perft(fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 4), 43238);
  assert.equal(perft(fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3), 9467);
  assert.equal(perft(fromFen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 3), 62379);
});
const sq = (n) => (8 - n[1]) * 8 + n.charCodeAt(0) - 97;
const playChess = (list) => { const g = games.schach, s = g.create(2); list.split(' ').forEach((m) => g.move(s, s.turn, { from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)), promo: m[4] })); return s; };
test('Schach: Schäfermatt, Wiederholung und Notation', () => {
  const s = playChess('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7');
  assert.deepEqual(s.over.outcome, ['win', 'loss']); assert.equal(s.log.at(-1), 'Dxf7#');
  assert.equal(playChess('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').over.reason, 'repetition');
  assert.throws(() => playChess('e2e5'), GameError);
});
test('4 Gewinnt: Diagonale gewinnt, volle Spalte wird abgelehnt', () => {
  const g = games['vier-gewinnt'], s = g.create(2);
  for (const c of [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]) g.move(s, s.turn, { col: c });
  assert.deepEqual(s.over.winners, [0]);
  const f = g.create(2); for (let i = 0; i < 6; i++) g.move(f, f.turn, { col: 0 });
  assert.throws(() => g.move(f, f.turn, { col: 0 }), /voll/);
  assert.throws(() => g.move(f, 1 - f.turn, { col: 1 }), /nicht am Zug/);
});
test('Kniffel: Wertung', () => {
  assert.equal(points('full', [2, 2, 3, 3, 3]), 25); assert.equal(points('full', [2, 2, 3, 3, 4]), 0);
  assert.equal(points('klein', [1, 2, 3, 4, 4]), 30); assert.equal(points('gross', [2, 3, 4, 5, 6]), 40); assert.equal(points('gross', [1, 2, 3, 4, 6]), 0);
  assert.equal(points('kniffel', [6, 6, 6, 6, 6]), 50); assert.equal(points('4', [4, 4, 1, 2, 4]), 12); assert.equal(points('drei', [5, 5, 5, 1, 2]), 18);
  assert.equal(totals({ 1: 3, 2: 6, 3: 9, 4: 12, 5: 15, 6: 18 }).sum, 98);
});
test('Dame: Schlagzwang', () => {
  const g = games.dame, s = g.create(2);
  s.board = Array(64).fill('.'); s.board[42] = 'w'; s.board[33] = 'b'; s.board[17] = 'b'; s.board[62] = 'w'; s.board[1] = 'b';
  assert.throws(() => g.move(s, 0, { from: 62, to: 53 }), /schlagen/);
  g.move(s, 0, { from: 42, to: 24 }); assert.equal(s.chain, 24); assert.equal(s.turn, 0);
  g.move(s, 0, { from: 24, to: 10 }); assert.equal(s.turn, 1);
});
test('Mühle: Mühle erlaubt genau eine Wegnahme', () => {
  const g = games.muehle, s = g.create(2);
  for (const to of [0, 8, 1, 9, 2]) g.move(s, s.turn, { to });
  assert.equal(s.take, true); assert.equal(s.turn, 0);
  assert.throws(() => g.move(s, 0, { to: 5 }), GameError);
  g.move(s, 0, { take: 8 }); assert.equal(s.board[8], null); assert.equal(s.turn, 1);
});
test('UNO: Karten bleiben vollständig, Erwischen kostet zwei Karten', () => {
  const g = games.uno, r = seeded(5), s = g.create(3, r); s.turn = 0; s.color = 'r'; s.pile = ['r5'];
  s.hands[0] = ['r1', 'r2']; g.move(s, 0, { type: 'play', index: 0 }, r); assert.equal(s.risk, 0);
  g.move(s, 1, { type: 'catch' }, r); assert.equal(s.hands[0].length, 3);
  s.turn = 0; s.hands[0] = ['r1', 'W4']; assert.throws(() => g.move(s, 0, { type: 'play', index: 1, color: 'b' }, r), /\+4/);
});
test('Tombola: Karten sind regelgerecht', () => {
  const r = seeded(9);
  for (let i = 0; i < 200; i++) {
    const c = tombolaCard(r);
    for (let y = 0; y < 3; y++) assert.equal(c.slice(y * 9, y * 9 + 9).filter(Boolean).length, 5);
    assert.equal(new Set(c.filter(Boolean)).size, 15);
  }
});

// Zufallsspiele: Jedes Spiel muss mit jeder Spielerzahl immer regelgerecht zu Ende gehen.
const pick = {
  uno: (v, r) => (v.playable.length && r.int(8) ? { type: 'play', index: v.playable[r.int(v.playable.length)], color: 'rygb'[r.int(4)] } : v.drawn ? { type: 'pass' } : { type: 'draw' }),
  schach: (v, r) => v.moves[r.int(v.moves.length)], dame: (v, r) => v.moves[r.int(v.moves.length)], muehle: (v, r) => v.moves[r.int(v.moves.length)],
  'vier-gewinnt': (v, r) => { const f = [0, 1, 2, 3, 4, 5, 6].filter((c) => v.board[c] === null); return { col: f[r.int(f.length)] }; },
  'tic-tac-toe': (v, r) => { const f = v.board.flatMap((c, i) => (c === null ? [i] : [])); return { cell: f[r.int(f.length)] }; },
  kniffel: (v, r) => { const o = Object.keys(v.options); return v.rolls === 0 || (v.rolls < 3 && r.int(2)) ? { type: 'roll', hold: [r.int(5)] } : { type: 'score', cat: o[r.int(o.length)] }; },
  memory: (v, r) => { const f = v.cards.flatMap((c, i) => (v.won[i] === null && (v.miss || !v.open.includes(i)) ? [i] : [])); return { card: f[r.int(f.length)] }; },
  domino: (v) => { const i = v.fits.findIndex((f) => f.length); return i >= 0 ? { type: 'play', index: i, end: v.fits[i][0] } : v.stock ? { type: 'draw' } : { type: 'pass' }; },
  'schiffe-versenken': (v, r) => { if (v.phase === 'setup') return { ships: [0, 10, 20, 30, 40].map((at) => ({ at, v: false })) }; const f = Array.from({ length: 100 }, (_, i) => i).filter((i) => !v.fired.some((s) => s.cell === i)); return { cell: f[r.int(f.length)] }; },
};
for (const [id, g] of Object.entries(games))
  test(`${g.name}: 150 Zufallsspiele enden sauber, auch wenn jemand aussteigt`, () => {
    for (let k = 0; k < 150; k++) {
      const r = seeded(k * 7919 + 13), n = g.min + r.int(g.max - g.min + 1); let s = g.create(n, r), steps = 0;
      while (!s.over) {
        assert.ok(++steps < 6000, 'endet nicht');
        if (k % 5 === 0 && r.int(40) === 0) { const a = s.out.flatMap((o, i) => (o ? [] : [i])); g.leave(s, a[r.int(a.length)]); if (s.over) break; }
        if (g.tick) { g.tick(s); if (s.over) break; if (r.int(3) === 0) for (let i = 0; i < n && !s.over; i++) if (!s.out[i]) try { g.move(s, i, { type: id === 'bingo' ? 'bingo' : 'claim' }, r); } catch (e) { if (!(e instanceof GameError)) throw e; } }
        else { const a = g.active(s); assert.ok(a.length && a.every((i) => !s.out[i]), 'niemand am Zug'); g.move(s, a[0], pick[id](g.view(s, a[0]), r), r); }
        s = JSON.parse(JSON.stringify(s)); // Zustand muss speicherbar sein
        if (id === 'uno') assert.equal(s.hands.flat().length + s.draw.length + s.pile.length, 108);
        if (id === 'domino') assert.equal(s.hands.flat().length + s.stock.length + s.chain.length, 28);
      }
      assert.equal(s.over.outcome.length, n); assert.ok(s.over.winners.length >= 1);
      assert.ok(s.over.winners.every((w) => !s.out[w]) || s.over.winners.length === n);
    }
  });
test('Ansichten verraten keine verdeckten Karten', () => {
  const r = seeded(3), u = games.uno, s = u.create(3, r); assert.equal(u.view(s, 0).hands, undefined);
  assert.ok(games.memory.view(games.memory.create(2, r), 0).cards.every((c) => c === null));
  const f = games['schiffe-versenken'], fs = f.create(2); f.move(fs, 1, { ships: [0, 10, 20, 30, 40].map((at) => ({ at, v: false })) });
  assert.ok(!JSON.stringify(f.view(fs, 0)).includes('[0,1,2,3,4]'));
});
void CATS;
