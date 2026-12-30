// UNO. Karten: Farbe r/y/g/b + 0-9, S (Aussetzen), R (Richtungswechsel), D (+2); W0 (Farbwahl), W4 (+4).
import { base, finish, isInt, leaveDefault, myTurn, need, next } from './util.js';

const COL = ['r', 'y', 'g', 'b'];
const deck = () => {
  const d = [];
  for (const c of COL) { d.push(c + '0'); for (const v of '123456789SRD') d.push(c + v, c + v); }
  for (let i = 0; i < 4; i++) d.push('W0', 'W4');
  return d;
};
function take(s, seat, n, rng) {
  let got = 0;
  for (; got < n; got++) {
    if (!s.draw.length) { if (s.pile.length < 2) break; const top = s.pile.pop(); s.draw = rng.shuffle(s.pile); s.pile = [top]; }
    s.hands[seat].push(s.draw.pop());
  }
  if (s.hands[seat].length > 1) s.said[seat] = false;
  return got;
}
const top = (s) => s.pile.at(-1);
export const playable = (s, seat, card) => {
  if (card === 'W0') return true;
  if (card === 'W4') return !s.hands[seat].some((c) => c[0] === s.color);
  return card[0] === s.color || (top(s)[0] !== 'W' && card[1] === top(s)[1]);
};
const options = (s, seat) => (s.drawn !== null ? [s.hands[seat].length - 1] : s.hands[seat].map((_, i) => i)).filter((i) => playable(s, seat, s.hands[seat][i]));

export const uno = {
  id: 'uno', name: 'UNO', tagline: 'Farbe oder Zahl. Und das Rufen nicht vergessen.', min: 2, max: 6, minutes: 10, turnSeconds: 40,
  rules: ['Lege eine Karte, die in Farbe, Zahl oder Symbol zur obersten Karte passt. Kannst oder willst du nicht, ziehst du eine und darfst sie sofort legen, wenn sie passt.', 'Aktionskarten: Aussetzen, Richtungswechsel, +2 und Farbwahl. +4 darfst du nur legen, wenn du keine Karte in der aktuellen Farbe hast. Zu zweit wirkt der Richtungswechsel wie Aussetzen.', 'Drücke „UNO rufen“, bevor du deine vorletzte Karte legst. Vergisst du es, können dich andere erwischen, bis die nächste Person zieht. Dann nimmst du zwei Karten.', 'Wer zuerst keine Karten mehr hat, gewinnt. Strafkarten lassen sich nicht stapeln.'],
  create(n, rng) {
    const s = { ...base(n), hands: [], draw: rng.shuffle(deck()), pile: [], color: '', dir: 1, drawn: null, said: Array(n).fill(false), risk: null, last: null };
    for (let i = 0; i < n; i++) s.hands.push(s.draw.splice(-7));
    const i = s.draw.findLastIndex((c) => c[0] !== 'W' && c[1] >= '0' && c[1] <= '9');
    s.pile.push(...s.draw.splice(i, 1)); s.color = top(s)[0]; s.turn = rng.int(n);
    return s;
  },
  move(s, seat, m, rng) {
    if (m.type === 'uno') {
      need(s.hands[seat].length <= 2 && !s.said[seat], 'UNO rufst du erst mit zwei Karten oder einer Karte.');
      s.said[seat] = true; if (s.risk === seat) s.risk = null; s.last = { type: 'uno', by: seat }; return;
    }
    if (m.type === 'catch') {
      need(s.risk !== null && s.risk !== seat, 'Gerade lässt sich niemand erwischen.');
      take(s, s.risk, 2, rng); s.last = { type: 'catch', by: seat, who: s.risk }; s.risk = null; return;
    }
    myTurn(s, seat);
    if (m.type === 'draw') {
      need(s.drawn === null, 'Du hast schon gezogen.'); s.risk = null;
      const got = take(s, seat, 1, rng); s.last = { type: 'draw', by: seat };
      if (got && playable(s, seat, s.hands[seat].at(-1))) { s.drawn = true; return; }
      s.turn = next(s, seat, s.dir); return;
    }
    if (m.type === 'pass') { need(s.drawn !== null, 'Zieh zuerst eine Karte.'); s.drawn = null; s.last = { type: 'pass', by: seat }; s.turn = next(s, seat, s.dir); return; }
    need(m.type === 'play' && isInt(m.index, 0, s.hands[seat].length - 1), 'Diese Karte hast du nicht.');
    need(options(s, seat).includes(m.index), s.hands[seat][m.index] === 'W4' ? '+4 geht nur ohne Karte in der aktuellen Farbe.' : 'Diese Karte passt nicht.');
    const card = s.hands[seat][m.index];
    if (card[0] === 'W') need(COL.includes(m.color), 'Wähle eine Farbe.');
    s.risk = null; s.drawn = null;
    s.hands[seat].splice(m.index, 1); s.pile.push(card); s.color = card[0] === 'W' ? m.color : card[0];
    s.last = { type: 'play', by: seat, card };
    if (!s.hands[seat].length) return finish(s, [seat], 'empty');
    if (s.hands[seat].length === 1 && !s.said[seat]) s.risk = seat;
    if (s.hands[seat].length > 1) s.said[seat] = false;
    const two = s.out.filter((o) => !o).length === 2;
    if (card[1] === 'R' && !two) s.dir = -s.dir;
    let t = next(s, seat, s.dir);
    if (card[1] === 'D' || card === 'W4') { take(s, t, card === 'W4' ? 4 : 2, rng); s.last.hit = t; t = next(s, t, s.dir); }
    else if (card[1] === 'S' || (card[1] === 'R' && two)) { s.last.skip = t; t = next(s, t, s.dir); }
    s.turn = t;
  },
  active: (s) => [s.turn],
  view: (s, seat) => ({ hand: s.hands[seat], counts: s.hands.map((h) => h.length), top: top(s), color: s.color, dir: s.dir, turn: s.turn, left: s.draw.length, drawn: s.drawn !== null, said: s.said, risk: s.risk, last: s.last, playable: !s.over && s.turn === seat ? options(s, seat) : [] }),
  leave(s, seat) {
    leaveDefault(s, seat, () => {
      s.draw.unshift(...s.hands[seat]); s.hands[seat] = []; if (s.risk === seat) s.risk = null;
      if (s.turn === seat) { s.drawn = null; s.turn = next(s, seat, s.dir); }
    });
  },
};
