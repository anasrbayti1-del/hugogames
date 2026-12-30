import { notify, push } from '../bus.js';
import { db } from '../db.js';
import { fail, limit, route, text } from '../lib/http.js';
import { award } from './achievements.js';
import { blocked, brief, byName, seenOnline, settingsOf } from './users.js';

const pair = (a, b) => [Math.min(a, b), Math.max(a, b)];
export const friendIds = (id) => db.all('SELECT CASE WHEN a=? THEN b ELSE a END f FROM friendships WHERE accepted=1 AND (a=? OR b=?)', id, id, id).map((r) => r.f);

route('GET', '/api/friends', { auth: true }, (ctx) => {
  const id = ctx.user.id;
  const rows = db.all('SELECT u.*, f.accepted, f.requested_by FROM friendships f JOIN users u ON u.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=? ORDER BY u.username COLLATE NOCASE', id, id, id);
  return {
    friends: rows.filter((r) => r.accepted).map((r) => ({ ...brief(r), online: seenOnline(r), invites: settingsOf(r).invites })).sort((a, b) => b.online - a.online),
    received: rows.filter((r) => !r.accepted && r.requested_by !== id).map(brief), sent: rows.filter((r) => !r.accepted && r.requested_by === id).map(brief),
    blocked: db.all('SELECT u.* FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=?', id).map(brief),
  };
});
route('POST', '/api/friends', { auth: true, member: true }, (ctx) => {
  limit('friend:' + ctx.user.id, 30, 36e5);
  const u = byName(text(ctx.body.name, 'Der Spielername', { min: 1, max: 40 })), id = ctx.user.id;
  if (u.id === id) fail(400, 'Das bist du selbst.');
  if (u.guest) fail(400, `${u.username} spielt als Gast und hat noch kein Konto.`);
  const [a, b] = pair(id, u.id), f = db.get('SELECT * FROM friendships WHERE a=? AND b=?', a, b);
  if (f?.accepted) fail(400, `Du bist schon mit ${u.username} befreundet.`);
  if (f && f.requested_by === id) fail(400, 'Deine Anfrage ist schon unterwegs.');
  if (f) {
    db.run('UPDATE friendships SET accepted=1, created_at=? WHERE a=? AND b=?', Date.now(), a, b);
    notify(u.id, 'friend_accepted', { name: ctx.user.username }); push(u.id, { t: 'friends' }); award(id); award(u.id);
    return { state: 'friend' };
  }
  if (blocked(id, u.id) || !settingsOf(u).friendRequests) fail(403, `${u.username} nimmt gerade keine Anfragen an.`);
  db.run('INSERT INTO friendships VALUES(?,?,?,0,?)', a, b, id, Date.now());
  notify(u.id, 'friend_request', { name: ctx.user.username }); push(u.id, { t: 'friends' });
  return { state: 'sent' };
});
route('DELETE', '/api/friends/:name', { auth: true }, (ctx) => {
  const u = byName(ctx.params.name); db.run('DELETE FROM friendships WHERE a=? AND b=?', ...pair(ctx.user.id, u.id)); push(u.id, { t: 'friends' }); return { ok: true };
});
route('POST', '/api/blocks', { auth: true }, (ctx) => {
  const u = byName(ctx.body.name); if (u.id === ctx.user.id) fail(400, 'Das bist du selbst.');
  db.run('DELETE FROM friendships WHERE a=? AND b=?', ...pair(ctx.user.id, u.id)); db.run('INSERT OR IGNORE INTO blocks VALUES(?,?)', ctx.user.id, u.id); push(u.id, { t: 'friends' }); return { ok: true };
});
route('DELETE', '/api/blocks/:name', { auth: true }, (ctx) => { db.run('DELETE FROM blocks WHERE user_id=? AND blocked_id=?', ctx.user.id, byName(ctx.params.name).id); return { ok: true }; });
