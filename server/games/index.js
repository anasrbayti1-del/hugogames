// Verzeichnis aller Spiele. Ein neues Spiel wird hier eingetragen und braucht eine Ansicht unter public/js/games/.
import { bingo, tombola } from './lotto.js';
import { chess } from './chess.js';
import { connect4, tictactoe } from './grid.js';
import { dame } from './dame.js';
import { domino } from './domino.js';
import { kniffel } from './kniffel.js';
import { memory } from './memory.js';
import { muehle } from './muehle.js';
import { schiffe } from './schiffe.js';
import { uno } from './uno.js';

export const games = Object.fromEntries([uno, chess, connect4, kniffel, tombola, bingo, memory, domino, dame, muehle, schiffe, tictactoe].map((g) => [g.id, g]));
export const catalog = Object.values(games).map(({ id, name, tagline, min, max, minutes, rules, turnSeconds, tickMs }) => ({ id, name, tagline, min, max, minutes, rules, turnSeconds: turnSeconds ?? null, live: !!tickMs }));
