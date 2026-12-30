import { notify } from '../bus.js';
import { db } from '../db.js';
import { games } from '../games/index.js';

const G = Object.keys(games).length;
// test bekommt den aktuellen Stand der Person und, nach einem Spiel, das Ergebnis.
export const achievements = [
  ['erstes-spiel', 'Angekommen', 'Beende dein erstes Spiel.', (c) => c.played >= 1, 'played', 1],
  ['erster-sieg', 'Erster Sieg', 'Gewinne ein Spiel.', (c) => c.wins >= 1, 'wins', 1],
  ['siege-10', 'Zweistellig', 'Gewinne 10 Spiele.', (c) => c.wins >= 10, 'wins', 10],
  ['siege-50', 'Stammgast', 'Gewinne 50 Spiele.', (c) => c.wins >= 50, 'wins', 50],
  ['siege-250', 'Tischlegende', 'Gewinne 250 Spiele.', (c) => c.wins >= 250, 'wins', 250],
  ['serie-3', 'Lauf', 'Gewinne im selben Spiel dreimal hintereinander.', (c) => c.streak >= 3, 'streak', 3],
  ['serie-7', 'Nicht zu stoppen', 'Gewinne im selben Spiel siebenmal hintereinander.', (c) => c.streak >= 7, 'streak', 7],
  ['vielseitig', 'Einmal quer durchs Regal', `Spiele alle ${G} Spiele mindestens einmal.`, (c) => c.kinds >= G, 'kinds', G],
  ['wertung-1200', 'Vierstellig und mehr', 'Erreiche in einem Spiel 1200 Wertungspunkte.', (c) => c.rating >= 1200, 'rating', 1200],
  ['matt', 'Matt in Szene gesetzt', 'Gewinne eine Schachpartie durch Matt.', (c, m) => m?.game === 'schach' && m.won && m.reason === 'mate'],
  ['kniffel', 'Fünf Gleiche', 'Trage einen Kniffel mit 50 Punkten ein.', (c, m) => m?.game === 'kniffel' && m.state.cards[m.seat].kniffel === 50],
  ['tombola', 'Volle Karte', 'Hol dir in der Tombola den Hauptpreis.', (c, m) => m?.game === 'tombola' && m.state.prizes.tombola === m.seat],
  ['memory', 'Elefantengedächtnis', 'Finde in einem Memory mindestens 12 Paare.', (c, m) => m?.game === 'memory' && m.state.pairs[m.seat] >= 12],
  ['grosse-runde', 'Volles Haus', 'Gewinne ein Spiel mit mindestens fünf Leuten.', (c, m) => !!m?.won && m.state.n >= 5],
  ['freunde-5', 'Runde gefunden', 'Hab fünf Freunde auf HugoGames.', (c) => c.friends >= 5, 'friends', 5],
  ['baumeister', 'Baumeister', 'Veröffentliche ein Schematic auf dem Marktplatz.', (c) => c.schematics >= 1, 'schematics', 1],
  ['beliebt', 'Bauplan gefragt', 'Deine Schematics wurden zusammen 25-mal heruntergeladen.', (c) => c.downloads >= 25, 'downloads', 25],
].map(([key, name, text, test, metric, goal]) => ({ key, name, text, test, metric, goal }));

function standing(id) {
  const s = db.get('SELECT COALESCE(SUM(wins),0) wins, COALESCE(SUM(wins+losses+draws),0) played, COUNT(*) kinds, COALESCE(MAX(best_streak),0) streak, COALESCE(MAX(CASE WHEN ranked>0 THEN rating END),0) rating FROM stats WHERE user_id=?', id);
  const f = db.get('SELECT COUNT(*) friends FROM friendships WHERE accepted=1 AND (a=? OR b=?)', id, id);
  const m = db.get('SELECT COUNT(*) schematics, COALESCE(SUM(downloads),0) downloads FROM schematics WHERE user_id=? AND hidden=0', id);
  return { ...s, ...f, ...m };
}
export function award(userId, match) {
  const have = new Set(db.all('SELECT key FROM achievements WHERE user_id=?', userId).map((r) => r.key)), c = standing(userId), fresh = [];
  for (const a of achievements)
    if (!have.has(a.key) && a.test(c, match)) {
      db.run('INSERT OR IGNORE INTO achievements VALUES(?,?,?)', userId, a.key, Date.now());
      fresh.push(a); notify(userId, 'achievement', { key: a.key, name: a.name, text: a.text });
    }
  return fresh;
}
export function achievementList(userId) {
  const have = new Map(db.all('SELECT key,earned_at FROM achievements WHERE user_id=?', userId).map((r) => [r.key, r.earned_at])), c = standing(userId);
  return achievements.map((a) => ({ key: a.key, name: a.name, text: a.text, earned_at: have.get(a.key) ?? null, progress: a.metric ? Math.min(1, c[a.metric] / a.goal) : null, now: a.metric ? Math.min(c[a.metric], a.goal) : null, goal: a.goal ?? null }));
}
