// Dame nach deutschen Regeln. Steine: w/b, Damen: W/B. Weiß (Sitz 0) spielt nach oben.
import { base, drawAll, finish, isInt, leaveDefault, myTurn, need } from './util.js';

const DI = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const side = (p) => (p === '.' ? -1 : p.toLowerCase() === 'w' ? 0 : 1);
const king = (p) => p === 'W' || p === 'B';

function from(b, f, jumpsOnly) {
  const p = b[f], me = side(p), x = f % 8, y = f >> 3, jumps = [], steps = [];
  const at = (X, Y) => (X < 0 || Y < 0 || X > 7 || Y > 7 ? null : b[Y * 8 + X]);
  for (const [dx, dy] of DI) {
    if (!king(p) && dy !== (me === 0 ? -1 : 1)) continue;
    for (let i = 1; i < 8; i++) {
      const q = at(x + dx * i, y + dy * i);
      if (q === null) break;
      if (q === '.') { steps.push({ from: f, to: (y + dy * i) * 8 + x + dx * i }); if (!king(p)) break; continue; }
      if (side(q) !== me && at(x + dx * (i + 1), y + dy * (i + 1)) === '.')
        jumps.push({ from: f, to: (y + dy * (i + 1)) * 8 + x + dx * (i + 1), hit: (y + dy * i) * 8 + x + dx * i });
      break;
    }
  }
  return jumps.length || jumpsOnly ? { jumps, steps: [] } : { jumps, steps };
}
export function moves(s) {
  if (s.chain !== null) return from(s.board, s.chain, true).jumps;
  const all = s.board.flatMap((p, i) => (side(p) === s.turn ? [from(s.board, i)] : []));
  const j = all.flatMap((a) => a.jumps);
  return j.length ? j : all.flatMap((a) => a.steps);
}
export const dame = {
  id: 'dame', name: 'Dame', tagline: 'Schlagen ist Pflicht. Falle stellen auch.', min: 2, max: 2, minutes: 10, turnSeconds: 60,
  rules: ['Steine ziehen ein Feld schräg nach vorn und schlagen schräg nach vorn über einen gegnerischen Stein.', 'Schlagen ist Pflicht. Kann derselbe Stein weiterschlagen, muss er das tun. Bei mehreren Möglichkeiten wählst du frei.', 'Auf der letzten Reihe wird ein Stein zur Dame und der Zug endet. Damen ziehen beliebig weit und landen beim Schlagen direkt hinter dem geschlagenen Stein.', 'Wer nicht mehr ziehen kann, verliert. Nach 40 Zügen, in denen nur Damen ziehen und nichts geschlagen wird, endet es unentschieden.'],
  create() {
    const board = Array.from({ length: 64 }, (_, i) => { const y = i >> 3; return ((i % 8) + y) % 2 === 0 ? '.' : y < 3 ? 'b' : y > 4 ? 'w' : '.'; });
    return { ...base(2), board, chain: null, last: null, quiet: 0 };
  },
  move(s, seat, m) {
    myTurn(s, seat); need(isInt(m.from, 0, 63) && isInt(m.to, 0, 63), 'Dieses Feld gibt es nicht.');
    const all = moves(s), mv = all.find((k) => k.from === m.from && k.to === m.to);
    need(mv, all[0]?.hit !== undefined ? 'Du musst schlagen.' : 'Dieser Zug ist nicht erlaubt.');
    const p = s.board[mv.from]; s.board[mv.from] = '.'; s.board[mv.to] = p; s.last = mv;
    if (mv.hit !== undefined) s.board[mv.hit] = '.';
    s.quiet = mv.hit !== undefined || !king(p) ? 0 : s.quiet + 1;
    const crown = !king(p) && mv.to >> 3 === (seat === 0 ? 0 : 7);
    if (crown) s.board[mv.to] = p.toUpperCase();
    if (mv.hit !== undefined && !crown && from(s.board, mv.to, true).jumps.length) { s.chain = mv.to; return; }
    s.chain = null; s.turn = 1 - seat;
    if (!moves(s).length) return finish(s, [seat], s.board.some((q) => side(q) === 1 - seat) ? 'blocked' : 'captured');
    if (s.quiet >= 40) drawAll(s, 'quiet');
  },
  active: (s) => [s.turn],
  view: (s, seat) => ({ board: s.board.join(''), turn: s.turn, last: s.last, chain: s.chain, moves: !s.over && seat === s.turn ? moves(s) : [] }),
  leave: (s, seat) => leaveDefault(s, seat),
};
