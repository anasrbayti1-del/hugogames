import { base, finish, isInt, leaveDefault, myTurn, need } from './util.js';
export const FLEET = [5, 4, 3, 3, 2];

export const schiffe = {
  id: 'schiffe-versenken', name: 'Schiffe versenken', tagline: 'Flotte verstecken, Koordinaten raten, Treffer landen.', min: 2, max: 2, minutes: 10, turnSeconds: 60, seconds: (s) => (s.ships[0] && s.ships[1] ? 60 : 150),
  rules: ['Verteile fünf Schiffe mit den Längen 5, 4, 3, 3 und 2 auf dem Raster. Dafür habt ihr zweieinhalb Minuten. Sie dürfen sich nicht überlappen.', 'Schießt abwechselnd auf ein Feld. Wer trifft, darf gleich noch einmal.', 'Wer zuerst die ganze gegnerische Flotte versenkt, gewinnt.'],
  create: () => ({ ...base(2), ships: [null, null], shots: [[], []], last: null }),
  move(s, seat, m) {
    if (m.ships) {
      need(!s.ships[seat], 'Deine Flotte steht schon.');
      need(Array.isArray(m.ships) && m.ships.length === FLEET.length, 'Es fehlen Schiffe.');
      const used = new Set();
      s.ships[seat] = m.ships.map((sh, i) => {
        need(sh && isInt(sh.at, 0, 99) && typeof sh.v === 'boolean', 'Ein Schiff steht falsch.');
        const len = FLEET[i], x = sh.at % 10, y = (sh.at / 10) | 0;
        need(sh.v ? y + len <= 10 : x + len <= 10, 'Ein Schiff ragt über den Rand.');
        const cells = Array.from({ length: len }, (_, k) => sh.at + k * (sh.v ? 10 : 1));
        for (const c of cells) { need(!used.has(c), 'Zwei Schiffe überlappen sich.'); used.add(c); }
        return cells;
      });
      return;
    }
    need(s.ships[0] && s.ships[1], 'Es stehen noch nicht beide Flotten.');
    myTurn(s, seat); need(isInt(m.cell, 0, 99) && !s.shots[seat].includes(m.cell), 'Auf dieses Feld hast du schon geschossen.');
    s.shots[seat].push(m.cell); s.last = { by: seat, cell: m.cell };
    const foe = s.ships[1 - seat], hit = foe.some((c) => c.includes(m.cell));
    if (foe.every((c) => c.every((k) => s.shots[seat].includes(k)))) return finish(s, [seat], 'sunk');
    if (!hit) s.turn = 1 - seat;
  },
  active: (s) => (s.ships[0] && s.ships[1] ? [s.turn] : [0, 1].filter((i) => !s.ships[i])),
  view(s, seat) {
    const report = (by) => s.shots[by].map((c) => ({ cell: c, hit: !!s.ships[1 - by]?.some((k) => k.includes(c)) }));
    const sunk = (by) => (s.ships[1 - by] || []).filter((k) => k.every((c) => s.shots[by].includes(c)));
    return { phase: s.ships[0] && s.ships[1] ? 'play' : 'setup', ready: s.ships.map(Boolean), turn: s.turn, last: s.last, mine: s.ships[seat], fired: report(seat), received: report(1 - seat), sunk: sunk(seat), foe: s.over ? s.ships[1 - seat] : null };
  },
  leave: (s, seat) => leaveDefault(s, seat),
};
