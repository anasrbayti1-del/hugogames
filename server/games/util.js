// Gemeinsame Bausteine. Ein Spielzustand ist immer reines JSON, damit er gespeichert werden kann.
import { randomInt } from 'node:crypto';

export class GameError extends Error {}
export const no = (msg) => { throw new GameError(msg); };
export const need = (cond, msg) => { if (!cond) no(msg); };
export const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

export const rng = {
  int: (n) => randomInt(n),
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; },
};

export const base = (n) => ({ n, turn: 0, out: Array(n).fill(false), over: null });
export const alive = (s) => s.out.flatMap((o, i) => (o ? [] : [i]));

export function next(s, from = s.turn, dir = 1) {
  let i = from;
  do i = (i + dir + s.n) % s.n; while (s.out[i] && i !== from);
  return i;
}
/** Beendet das Spiel. Mehrere Gewinner teilen sich ein Unentschieden, alle anderen verlieren. */
export function finish(s, winners, reason) {
  s.over = {
    winners, reason,
    outcome: Array.from({ length: s.n }, (_, i) => (!winners.includes(i) ? 'loss' : winners.length > 1 ? 'draw' : 'win')),
  };
}
export const drawAll = (s, reason) => finish(s, Array.from({ length: s.n }, (_, i) => i), reason);
export const myTurn = (s, seat) => need(s.turn === seat, 'Du bist gerade nicht am Zug.');

/** Standard, wenn jemand aussteigt: Bei zwei Spielern gewinnt der andere, sonst geht es ohne die Person weiter. */
export function leaveDefault(s, seat, onLeave) {
  if (s.over || s.out[seat]) return;
  s.out[seat] = true;
  const rest = alive(s);
  if (rest.length === 1) return finish(s, rest, 'forfeit');
  onLeave?.();
  if (s.turn === seat) s.turn = next(s, seat);
}
/** Gewinner nach Punkten unter allen, die noch dabei sind. */
export function byScore(s, score, reason = 'points') {
  const a = alive(s), best = Math.max(...a.map((i) => score[i]));
  finish(s, a.filter((i) => score[i] === best), reason);
}
