// Schach mit vollständigen Regeln. Feld 0 = a8, 63 = h1. Großbuchstaben sind Weiß (Sitz 0).
import { base, drawAll, finish, isInt, leaveDefault, myTurn, need } from './util.js';

const N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], R = [[1, 0], [-1, 0], [0, 1], [0, -1]], Q = [...D, ...R];
const white = (p) => p >= 'A' && p <= 'Z';
const own = (p, side) => p !== '.' && white(p) === (side === 0);

export function attacked(b, sq, by) {
  const x = sq % 8, y = sq >> 3;
  const at = (X, Y) => (X < 0 || Y < 0 || X > 7 || Y > 7 ? '.' : b[Y * 8 + X]);
  const is = (p, t) => p !== '.' && white(p) === (by === 0) && t.includes(p.toLowerCase());
  const pd = by === 0 ? 1 : -1; // Weiße Bauern greifen nach oben an, stehen also eine Reihe darunter
  if (is(at(x - 1, y + pd), 'p') || is(at(x + 1, y + pd), 'p')) return true;
  if (N.some(([a, c]) => is(at(x + a, y + c), 'n')) || Q.some(([a, c]) => is(at(x + a, y + c), 'k'))) return true;
  for (const [dirs, t] of [[D, 'bq'], [R, 'rq']])
    for (const [a, c] of dirs)
      for (let i = 1; i < 8; i++) {
        const p = at(x + a * i, y + c * i);
        if (p === '.') { if (x + a * i < 0 || x + a * i > 7 || y + c * i < 0 || y + c * i > 7) break; continue; }
        if (is(p, t)) return true;
        break;
      }
  return false;
}
export const inCheck = (g, side) => attacked(g.b, g.b.indexOf(side === 0 ? 'K' : 'k'), 1 - side);

export function apply(g, m) {
  const b = g.b.slice(), p = b[m.from], side = white(p) ? 0 : 1, t = p.toLowerCase();
  const capture = b[m.to] !== '.' || (t === 'p' && m.to === g.ep);
  b[m.to] = m.promo ? (side === 0 ? m.promo.toUpperCase() : m.promo) : p; b[m.from] = '.';
  if (t === 'p' && m.to === g.ep) b[m.to + (side === 0 ? 8 : -8)] = '.';
  if (t === 'k' && Math.abs(m.to - m.from) === 2) {
    const r = m.to > m.from; b[r ? m.to - 1 : m.to + 1] = b[r ? m.to + 1 : m.to - 2]; b[r ? m.to + 1 : m.to - 2] = '.';
  }
  let c = g.castle;
  for (const [sq, f] of [[60, 'KQ'], [4, 'kq'], [63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']])
    if (m.from === sq || m.to === sq) for (const ch of f) c = c.replace(ch, '');
  return { b, castle: c, ep: t === 'p' && Math.abs(m.to - m.from) === 16 ? (m.to + m.from) / 2 : -1, half: capture || t === 'p' ? 0 : g.half + 1, side: 1 - side, capture };
}

export function legal(g) {
  const out = [], { b, side } = g;
  const add = (from, to, promo) => { const m = promo ? { from, to, promo } : { from, to }; const n = apply(g, m); if (!inCheck(n, side)) out.push(m); };
  for (let f = 0; f < 64; f++) {
    const p = b[f]; if (!own(p, side)) continue;
    const x = f % 8, y = f >> 3, t = p.toLowerCase();
    if (t === 'p') {
      const d = side === 0 ? -1 : 1, last = side === 0 ? 0 : 7, start = side === 0 ? 6 : 1;
      const push = (to) => ((to >> 3) === last ? ['q', 'r', 'b', 'n'].forEach((k) => add(f, to, k)) : add(f, to));
      const one = f + d * 8;
      if (b[one] === '.') { push(one); if (y === start && b[one + d * 8] === '.') add(f, one + d * 8); }
      for (const dx of [-1, 1]) {
        if (x + dx < 0 || x + dx > 7) continue;
        const to = one + dx;
        if ((b[to] !== '.' && !own(b[to], side)) || to === g.ep) push(to);
      }
    } else {
      const dirs = t === 'n' ? N : t === 'b' ? D : t === 'r' ? R : Q, far = t === 'n' || t === 'k' ? 1 : 7;
      for (const [dx, dy] of dirs)
        for (let i = 1; i <= far; i++) {
          const X = x + dx * i, Y = y + dy * i;
          if (X < 0 || Y < 0 || X > 7 || Y > 7) break;
          const q = b[Y * 8 + X];
          if (own(q, side)) break;
          add(f, Y * 8 + X);
          if (q !== '.') break;
        }
      if (t === 'k' && f === (side === 0 ? 60 : 4) && !attacked(b, f, 1 - side)) {
        const [K, QQ] = side === 0 ? ['K', 'Q'] : ['k', 'q'];
        if (g.castle.includes(K) && b[f + 1] === '.' && b[f + 2] === '.' && !attacked(b, f + 1, 1 - side)) add(f, f + 2);
        if (g.castle.includes(QQ) && b[f - 1] === '.' && b[f - 2] === '.' && b[f - 3] === '.' && !attacked(b, f - 1, 1 - side)) add(f, f - 2);
      }
    }
  }
  return out;
}
export const startPos = () => ({ b: [...'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR'], castle: 'KQkq', ep: -1, half: 0, side: 0 });
export function fromFen(fen) {
  const [p, s, c, e, h] = fen.split(' ');
  return { b: [...p.replace(/\//g, '').replace(/\d/g, (d) => '.'.repeat(d))], side: s === 'w' ? 0 : 1, castle: c === '-' ? '' : c, ep: e === '-' ? -1 : (8 - e[1]) * 8 + e.charCodeAt(0) - 97, half: Number(h || 0) };
}
const deadDraw = (b) => {
  const r = b.map((p, i) => [p.toLowerCase(), i]).filter(([p]) => p !== '.' && p !== 'k');
  if (r.length === 0 || (r.length === 1 && 'bn'.includes(r[0][0]))) return true;
  const color = (i) => ((i % 8) + (i >> 3)) % 2;
  return r.every(([p]) => p === 'b') && new Set(r.map(([, i]) => color(i))).size === 1;
};
// Für die Stellungswiederholung zählt en passant nur, wenn es wirklich möglich ist.
const key = (g) => {
  const ep = g.ep >= 0 && legal(g).some((m) => m.to === g.ep && g.b[m.from].toLowerCase() === 'p');
  return g.b.join('') + g.side + g.castle + (ep ? g.ep : '');
};
const sq = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3));
const L = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' };

export const chess = {
  id: 'schach', name: 'Schach', tagline: 'Der König unter den Brettspielen, mit allen Regeln.', min: 2, max: 2, minutes: 20, turnSeconds: 120,
  rules: ['Es gelten die üblichen Schachregeln mit Rochade, en passant und Umwandlung.', 'Schachmatt gewinnt. Patt, dreifache Stellungswiederholung, 50 Züge ohne Schlag- oder Bauernzug und zu wenig Material enden automatisch unentschieden.', 'Für jeden Zug hast du zwei Minuten. Du kannst jederzeit Remis anbieten.'],
  create() { const g = startPos(); return { ...base(2), g, seen: { [key(g)]: 1 }, log: [], last: null, offer: null }; },
  move(s, seat, m) {
    if (m.type === 'offer') { need(s.offer === null, 'Es liegt schon ein Remisangebot vor.'); s.offer = seat; return; }
    if (m.type === 'accept') { need(s.offer === 1 - seat, 'Es liegt kein Remisangebot vor.'); return drawAll(s, 'agreed'); }
    if (m.type === 'decline') { need(s.offer === 1 - seat, 'Es liegt kein Remisangebot vor.'); s.offer = null; return; }
    myTurn(s, seat); need(isInt(m.from, 0, 63) && isInt(m.to, 0, 63), 'Dieses Feld gibt es nicht.');
    const moves = legal(s.g), mv = moves.find((k) => k.from === m.from && k.to === m.to && (k.promo || undefined) === (m.promo || undefined));
    need(mv, 'Dieser Zug ist nicht erlaubt.');
    const p = s.g.b[mv.from].toLowerCase(), g = apply(s.g, mv), castle = p === 'k' && Math.abs(mv.to - mv.from) === 2;
    const twins = moves.filter((k) => k.to === mv.to && k.from !== mv.from && s.g.b[k.from] === s.g.b[mv.from] && p !== 'p');
    const hint = twins.length ? (twins.every((k) => k.from % 8 !== mv.from % 8) ? sq(mv.from)[0] : twins.every((k) => k.from >> 3 !== mv.from >> 3) ? sq(mv.from)[1] : sq(mv.from)) : '';
    let note = castle ? (mv.to > mv.from ? '0-0' : '0-0-0') : L[p] + hint + (g.capture ? (p === 'p' ? sq(mv.from)[0] : '') + 'x' : '') + sq(mv.to) + (mv.promo ? '=' + L[mv.promo] : '');
    delete g.capture;
    s.g = g; s.last = mv; s.turn = g.side; if (s.offer === 1 - seat) s.offer = null;
    if (g.half === 0) s.seen = {};
    const k = key(g); s.seen[k] = (s.seen[k] || 0) + 1;
    const free = legal(g).length, check = inCheck(g, g.side);
    s.log.push(note + (check ? (free ? '+' : '#') : ''));
    if (!free) return check ? finish(s, [seat], 'mate') : drawAll(s, 'stalemate');
    if (deadDraw(g.b)) return drawAll(s, 'material');
    if (s.seen[k] >= 3) return drawAll(s, 'repetition');
    if (g.half >= 100) return drawAll(s, 'fifty');
  },
  active: (s) => [s.turn],
  view: (s, seat) => ({ board: s.g.b.join(''), turn: s.turn, last: s.last, log: s.log, offer: s.offer, check: inCheck(s.g, s.g.side) ? s.g.b.indexOf(s.g.side === 0 ? 'K' : 'k') : -1, moves: !s.over && seat === s.turn ? legal(s.g) : [] }),
  leave: (s, seat) => leaveDefault(s, seat),
};
