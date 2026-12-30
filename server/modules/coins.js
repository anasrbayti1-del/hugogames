// Taler sind eine reine Spielwährung: kein Kauf gegen Geld, keine Auszahlung. Jede Änderung steht in coin_log.
import { push } from '../bus.js';
import { db } from '../db.js';

export const START_COINS = 500; // muss zum Standardwert der Spalte users.coins passen
export const WIN_REWARD = 20; // je gewonnener Partie mit Wertung

/** Bucht Taler. Beim Bezahlen immer innerhalb von db.tx aufrufen. */
export function earn(userId, delta, reason, label = '') {
  db.run('UPDATE users SET coins=coins+? WHERE id=?', delta, userId);
  db.run('INSERT INTO coin_log(user_id,delta,reason,label,created_at) VALUES(?,?,?,?,?)', userId, delta, reason, label, Date.now());
  // Erst nach Abschluss der laufenden Transaktion melden, damit nie ein zurückgerollter Stand ankommt.
  setImmediate(() => { const u = db.get('SELECT coins FROM users WHERE id=?', userId); if (u) push(userId, { t: 'coins', coins: u.coins }); });
}
