// Tic-Tac-Toe und 4 Gewinnt
import { base, drawAll, finish, isInt, leaveDefault, myTurn, need } from './util.js';

function line(b, w, h, at, len) {
  const p = b[at], x = at % w, y = (at / w) | 0;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const cells = [at];
    for (const s of [1, -1])
      for (let i = 1; ; i++) {
        const X = x + dx * i * s, Y = y + dy * i * s;
        if (X < 0 || Y < 0 || X >= w || Y >= h || b[Y * w + X] !== p) break;
        cells.push(Y * w + X);
      }
    if (cells.length >= len) return cells;
  }
  return null;
}
function place(s, at, seat, w, h, len) {
  s.board[at] = seat; s.last = at;
  const l = line(s.board, w, h, at, len);
  if (l) { s.line = l; return finish(s, [seat], 'line'); }
  if (s.board.every((c) => c !== null)) return drawAll(s, 'full');
  s.turn = 1 - seat;
}
const common = {
  min: 2, max: 2, turnSeconds: 45,
  active: (s) => [s.turn],
  view: (s) => ({ board: s.board, turn: s.turn, last: s.last, line: s.line }),
  leave: (s, seat) => leaveDefault(s, seat),
};

export const connect4 = {
  ...common, id: 'vier-gewinnt', name: '4 Gewinnt', tagline: 'Vier in eine Reihe, bevor es der andere merkt.', minutes: 5,
  rules: ['Wirf abwechselnd eine Scheibe in eine der sieben Spalten. Sie fällt auf den untersten freien Platz.', 'Wer zuerst vier eigene Scheiben waagerecht, senkrecht oder diagonal verbindet, gewinnt.', 'Ist das Gitter voll, endet das Spiel unentschieden.'],
  create: () => ({ ...base(2), board: Array(42).fill(null), last: null, line: null }),
  move(s, seat, m) {
    myTurn(s, seat); need(isInt(m.col, 0, 6), 'Diese Spalte gibt es nicht.');
    for (let y = 5; y >= 0; y--) if (s.board[y * 7 + m.col] === null) return place(s, y * 7 + m.col, seat, 7, 6, 4);
    need(false, 'Diese Spalte ist voll.');
  },
};
export const tictactoe = {
  ...common, id: 'tic-tac-toe', name: 'Tic-Tac-Toe', tagline: 'Drei Felder, eine Minute, keine Ausreden.', minutes: 2,
  rules: ['Setzt abwechselnd euer Zeichen auf ein freies Feld.', 'Drei in einer Reihe gewinnen. Ist alles voll, endet es unentschieden.'],
  create: () => ({ ...base(2), board: Array(9).fill(null), last: null, line: null }),
  move(s, seat, m) {
    myTurn(s, seat); need(isInt(m.cell, 0, 8) && s.board[m.cell] === null, 'Dieses Feld ist nicht frei.');
    place(s, m.cell, seat, 3, 3, 3);
  },
};
