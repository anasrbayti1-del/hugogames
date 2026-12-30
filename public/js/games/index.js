import { dame, muehle, schach, schiffe, ttt, vier } from './boards.js';
import { domino, memory, uno } from './cards.js';
import { bingo, kniffel, tombola } from './luck.js';
export const views = { uno, schach, 'vier-gewinnt': vier, kniffel, tombola, bingo, memory, domino, dame, muehle, 'schiffe-versenken': schiffe, 'tic-tac-toe': ttt };
export const tint = { uno: '#3ccba3', schach: '#ffa487', 'vier-gewinnt': '#ffd768', kniffel: '#8b98f7', tombola: '#ff9db4', bingo: '#a6dcff', memory: '#ffc98a', domino: '#ff7d63', dame: '#7ddcc4', muehle: '#b9c3ff', 'schiffe-versenken': '#6fbdf5', 'tic-tac-toe': '#5a6cf0' };
