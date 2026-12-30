// Live-Verbindungen je Konto. Andere Module schicken hierüber Nachrichten, ohne die Räume zu kennen.
import { db } from './db.js';

export const online = new Map(); // userId -> Set<WebSocket>
export const hooks = { kick: () => {}, refreshUser: () => {} };
export const send = (ws, msg) => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(JSON.stringify(msg)); };
export const push = (userId, msg) => online.get(userId)?.forEach((ws) => send(ws, msg));
export const isOnline = (userId) => online.has(userId);

export function notify(userId, type, data) {
  const at = Date.now();
  const { lastInsertRowid: id } = db.run('INSERT INTO notifications(user_id,type,data,created_at) VALUES(?,?,?,?)', userId, type, JSON.stringify(data), at);
  db.run('DELETE FROM notifications WHERE user_id=? AND id NOT IN (SELECT id FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 60)', userId, userId);
  push(userId, { t: 'notification', item: { id: Number(id), type, data, read: 0, created_at: at } });
}
