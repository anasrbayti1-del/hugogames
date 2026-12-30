import { alive, base, finish, isInt, leaveDefault, myTurn, need, next } from './util.js';
const fits = (s, t) => (s.ends === null ? ['r'] : ['l', 'r'].filter((e) => t.includes(s.ends[e === 'l' ? 0 : 1])));
const can = (s, seat) => s.hands[seat].some((t) => fits(s, t).length);
const pips = (h) => h.reduce((a, t) => a + t[0] + t[1], 0);
function advance(s) {
  s.turn = next(s);
  if (!s.stock.length && !alive(s).some((i) => can(s, i))) {
    const a = alive(s), best = Math.min(...a.map((i) => pips(s.hands[i])));
    finish(s, a.filter((i) => pips(s.hands[i]) === best), 'stuck');
  }
}
export const domino = {
  id: 'domino', name: 'Domino', tagline: 'Gleiche Augen anlegen, Hand leer spielen.', min: 2, max: 4, minutes: 8, turnSeconds: 45,
  rules: ['Zu zweit startet jeder mit sieben Steinen, sonst mit fünf. Es beginnt, wer den höchsten Doppelstein hat, sonst der höchste Stein.', 'Lege einen Stein an ein offenes Ende mit gleicher Augenzahl an. Geht nichts, ziehst du, bis etwas passt oder der Vorrat leer ist. Dann musst du passen.', 'Wer zuerst alle Steine los ist, gewinnt. Kann niemand mehr legen, gewinnt die Hand mit den wenigsten Augen.'],
  create(n, rng) {
    const all = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) all.push([a, b]);
    rng.shuffle(all);
    const hands = Array.from({ length: n }, () => all.splice(0, n === 2 ? 7 : 5));
    const rank = (t) => (t[0] === t[1] ? 100 + t[0] : t[0] + t[1]), best = hands.map((h) => Math.max(...h.map(rank)));
    return { ...base(n), hands, stock: all, chain: [], ends: null, last: null, turn: best.indexOf(Math.max(...best)) };
  },
  move(s, seat, m) {
    myTurn(s, seat);
    if (m.type === 'draw') { need(!can(s, seat), 'Du kannst legen.'); need(s.stock.length, 'Der Vorrat ist leer.'); s.hands[seat].push(s.stock.pop()); s.last = { type: 'draw', by: seat }; return; }
    if (m.type === 'pass') { need(!can(s, seat) && !s.stock.length, 'Du kannst noch legen oder ziehen.'); s.last = { type: 'pass', by: seat }; return advance(s); }
    need(m.type === 'play' && isInt(m.index, 0, s.hands[seat].length - 1), 'Diesen Stein hast du nicht.');
    const t = s.hands[seat][m.index], f = fits(s, t); need(f.length && f.includes(m.end ?? 'r'), 'Der Stein passt dort nicht.');
    s.hands[seat].splice(m.index, 1);
    if (s.ends === null) { s.chain = [t]; s.ends = [t[0], t[1]]; }
    else if (m.end === 'l') { const u = t[1] === s.ends[0] ? t : [t[1], t[0]]; s.chain.unshift(u); s.ends[0] = u[0]; }
    else { const u = t[0] === s.ends[1] ? t : [t[1], t[0]]; s.chain.push(u); s.ends[1] = u[1]; }
    s.last = { type: 'play', by: seat, end: m.end ?? 'r' };
    if (!s.hands[seat].length) return finish(s, [seat], 'empty');
    advance(s);
  },
  active: (s) => [s.turn],
  view: (s, seat) => ({ hand: s.hands[seat], fits: s.hands[seat].map((t) => (!s.over && s.turn === seat ? fits(s, t) : [])), counts: s.hands.map((h) => h.length), stock: s.stock.length, chain: s.chain, ends: s.ends, turn: s.turn, last: s.last, canPlay: can(s, seat), reveal: s.over ? s.hands : null }),
  leave(s, seat) {
    leaveDefault(s, seat, () => { s.stock.unshift(...s.hands[seat]); s.hands[seat] = []; });
  },
};
