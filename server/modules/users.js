import { randomInt } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hooks, isOnline, online } from '../bus.js';
import { config } from '../config.js';
import { db } from '../db.js';
import { games } from '../games/index.js';
import { checkPassword, cleanCode, hashPassword, longCode, sha, token } from '../lib/crypto.js';
import { fail, int, limit, oneOf, route, text } from '../lib/http.js';
import { achievementList, award } from './achievements.js';

const DAY = 864e5;
const defaults = { visibility: 'all', showOnline: true, inRanking: true, friendRequests: true, invites: true };
const cookieName = config.secureCookies ? '__Host-hugo' : 'hugo';
const reserved = /^(admin|administrator|support|hugogames|hugo_games|system|moderator|team|gel(ö|oe)scht.*|gast[_-]?\d+)$/i;

export const settingsOf = (u) => ({ ...defaults, ...JSON.parse(u.settings) });
export const brief = (u) => ({ id: u.id, name: u.username, avatar: JSON.parse(u.avatar) });
const me = (u) => ({ ...brief(u), bio: u.bio, role: u.role, settings: settingsOf(u), coins: u.coins, guest: !!u.guest, created_at: u.created_at });

export function areFriends(a, b) { return !!db.get('SELECT 1 FROM friendships WHERE a=? AND b=? AND accepted=1', Math.min(a, b), Math.max(a, b)); }
export function blocked(a, b) { return !!db.get('SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)', a, b, b, a); }
export const byName = (n) => db.get('SELECT * FROM users WHERE username=?', String(n)) ?? fail(404, 'Dieses Profil gibt es nicht.');
/** Online-Status nur zeigen, wenn die Person das erlaubt. */
export const seenOnline = (u) => settingsOf(u).showOnline && isOnline(u.id);

export function sessionFrom(req) {
  const raw = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (!raw) return null;
  const hash = sha(raw), now = Date.now();
  const row = db.get('SELECT u.*, s.token_hash, s.last_used FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?', hash, now);
  if (!row || row.ban_reason !== null) return null;
  if (now - row.last_used > 6e5) {
    db.run('UPDATE sessions SET last_used=?, expires_at=? WHERE token_hash=?', now, now + config.sessionDays * DAY, hash);
    db.run('UPDATE users SET last_seen=? WHERE id=?', now, row.id);
  }
  return row;
}
const cookie = (res, value, age) => res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${config.secureCookies ? '; Secure' : ''}`);
function startSession(ctx, userId) {
  const t = token(), now = Date.now();
  db.run('INSERT INTO sessions VALUES(?,?,?,?,?,?)', sha(t), userId, now, now, now + config.sessionDays * DAY, agentLabel(ctx.req.headers['user-agent']));
  cookie(ctx.res, t, config.sessionDays * 86400);
}
// Gespeichert wird nur eine grobe Bezeichnung, nicht die ganze Browserkennung.
function agentLabel(ua = '') {
  const b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const o = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unbekanntes System';
  return `${b} auf ${o}`;
}
const password = (p) => {
  if (typeof p !== 'string' || p.length < 10) fail(400, 'Das Passwort braucht mindestens 10 Zeichen.');
  if (p.length > 200) fail(400, 'Das Passwort ist zu lang.');
  if (new Set(p.toLowerCase()).size < 5 || /^(1234567890|passwort|password|qwertz|qwerty)/i.test(p)) fail(400, 'Dieses Passwort ist zu leicht zu erraten.');
  return p;
};
const avatar = (a) => (a && Number.isInteger(a.icon) && a.icon >= 0 && a.icon < 12 && Number.isInteger(a.color) && a.color >= 0 && a.color < 8 ? JSON.stringify({ icon: a.icon, color: a.color }) : fail(400, 'Dieser Avatar ist ungültig.'));
const dummy = hashPassword(token());

route('POST', '/api/auth/register', {}, async (ctx) => {
  limit('reg:' + ctx.ip, 8, 36e5);
  const { username, password: pw, age, terms } = ctx.body;
  const name = text(username, 'Der Spielername', { min: 3, max: 20 });
  if (!/^[a-zA-Z0-9äöüÄÖÜß_-]+$/.test(name)) fail(400, 'Im Spielernamen gehen nur Buchstaben, Zahlen, - und _.');
  if (reserved.test(name)) fail(400, 'Dieser Spielername ist reserviert.');
  password(pw);
  if (pw.toLowerCase().includes(name.toLowerCase())) fail(400, 'Das Passwort darf deinen Spielernamen nicht enthalten.');
  if (age !== true) fail(400, 'Bitte bestätige die Altersangabe.');
  if (terms !== true) fail(400, 'Bitte stimme den Nutzungsbedingungen zu.');
  if (db.get('SELECT 1 FROM users WHERE username=?', name)) fail(409, 'Dieser Spielername ist schon vergeben.');
  const recovery = longCode(), now = Date.now(), ph = await hashPassword(pw);
  // Ein Gast behält beim Registrieren seine Statistik, seinen Raum und seine Sitzung.
  if (ctx.user?.guest) {
    try { db.run('UPDATE users SET username=?,pass_hash=?,recovery_hash=?,guest=0 WHERE id=?', name, ph, sha(cleanCode(recovery)), ctx.user.id); } catch { fail(409, 'Dieser Spielername ist schon vergeben.'); }
    const u = db.get('SELECT * FROM users WHERE id=?', ctx.user.id); hooks.refreshUser(u); return { user: me(u), recovery };
  }
  let id;
  try {
    id = Number(db.run('INSERT INTO users(username,pass_hash,recovery_hash,avatar,created_at,last_seen) VALUES(?,?,?,?,?,?)', name, ph, sha(cleanCode(recovery)),
      JSON.stringify({ icon: Math.floor(Math.random() * 12), color: Math.floor(Math.random() * 8) }), now, now).lastInsertRowid);
  } catch { fail(409, 'Dieser Spielername ist schon vergeben.'); }
  startSession(ctx, id);
  return { user: me(db.get('SELECT * FROM users WHERE id=?', id)), recovery };
});
/** Spielen ohne Konto: eigener Datensatz ohne Passwort, erreichbar nur über das Cookie dieses Browsers. */
route('POST', '/api/auth/guest', {}, (ctx) => {
  if (ctx.user) return { user: me(ctx.user) };
  limit('guest:' + ctx.ip, 20, 36e5); const now = Date.now();
  for (let i = 0; i < 20; i++) {
    const name = 'Gast_' + randomInt(10_000, 1_000_000);
    if (db.run('INSERT OR IGNORE INTO users(username,pass_hash,recovery_hash,avatar,guest,created_at,last_seen) VALUES(?,?,?,?,1,?,?)', name, '', '', JSON.stringify({ icon: randomInt(12), color: randomInt(8) }), now, now).changes) {
      const u = db.get('SELECT * FROM users WHERE username=?', name); startSession(ctx, u.id); return { user: me(u) };
    }
  }
  fail(503, 'Gerade geht das nicht. Bitte versuche es noch einmal.');
});
// Gäste mit offener Support-Anfrage bleiben, damit ihre Meldung nicht verschwindet.
const GONE = "guest=1 AND NOT EXISTS(SELECT 1 FROM tickets t WHERE t.user_id=users.id AND t.status<>'closed')";
export function dropIdleGuests() { for (const u of db.all(`SELECT id FROM users WHERE ${GONE} AND last_seen<?`, Date.now() - 7 * DAY)) if (!isOnline(u.id)) { hooks.kick(u.id); db.run('DELETE FROM users WHERE id=?', u.id); } }
route('POST', '/api/auth/login', {}, async (ctx) => {
  const name = text(ctx.body.username, 'Der Spielername', { min: 1, max: 40 });
  if (typeof ctx.body.password !== 'string' || ctx.body.password.length > 200) fail(400, 'Das Passwort fehlt.');
  limit('login:' + ctx.ip, 30, 9e5); limit('login:' + name.toLowerCase() + ctx.ip, 8, 9e5);
  const u = db.get('SELECT * FROM users WHERE username=? AND guest=0', name);
  // Auch ohne Treffer rechnen, damit die Antwortzeit keine Namen verrät.
  if (!(await checkPassword(ctx.body.password, u ? u.pass_hash : await dummy)) || !u) fail(401, 'Spielername oder Passwort stimmt nicht.');
  if (u.ban_reason !== null) fail(403, `Dieses Konto ist gesperrt. Grund: ${u.ban_reason || 'keine Angabe'}. Du kannst uns über den Support schreiben.`);
  startSession(ctx, u.id);
  return { user: me(u) };
});
route('POST', '/api/auth/recover', {}, async (ctx) => {
  limit('rec:' + ctx.ip, 6, 36e5);
  const u = db.get('SELECT * FROM users WHERE username=? AND guest=0', String(ctx.body.username || '').trim());
  password(ctx.body.password);
  if (!u || sha(cleanCode(ctx.body.code)) !== u.recovery_hash) fail(401, 'Spielername oder Wiederherstellungscode stimmt nicht.');
  const recovery = longCode(), ph = await hashPassword(ctx.body.password);
  db.run('UPDATE users SET pass_hash=?, recovery_hash=? WHERE id=?', ph, sha(cleanCode(recovery)), u.id);
  endSessions(u.id);
  if (u.ban_reason !== null) fail(403, 'Das Passwort ist geändert, aber das Konto ist gesperrt.');
  startSession(ctx, u.id);
  return { user: me(u), recovery };
});
function endSessions(userId, except = '') {
  db.run('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', userId, except);
  online.get(userId)?.forEach((ws) => { if (ws.session !== except) ws.close(4001, 'abgemeldet'); });
}
route('POST', '/api/auth/logout', { auth: true }, (ctx) => {
  db.run('DELETE FROM sessions WHERE token_hash=?', ctx.user.token_hash);
  online.get(ctx.user.id)?.forEach((ws) => { if (ws.session === ctx.user.token_hash) ws.close(4001, 'abgemeldet'); });
  if (ctx.user.guest) { hooks.kick(ctx.user.id); db.run(`DELETE FROM users WHERE id=? AND ${GONE}`, ctx.user.id); }
  cookie(ctx.res, '', 0); return { ok: true };
});
route('GET', '/api/me', {}, (ctx) => ({ user: ctx.user ? me(ctx.user) : null }));

route('PATCH', '/api/me', { auth: true, member: true }, (ctx) => {
  const b = ctx.body, u = ctx.user;
  if (b.bio !== undefined) db.run('UPDATE users SET bio=? WHERE id=?', text(b.bio, 'Die Beschreibung', { max: 200 }), u.id);
  if (b.avatar !== undefined) db.run('UPDATE users SET avatar=? WHERE id=?', avatar(b.avatar), u.id);
  if (b.settings !== undefined) {
    const s = settingsOf(u);
    for (const k of ['showOnline', 'inRanking', 'friendRequests', 'invites']) if (typeof b.settings?.[k] === 'boolean') s[k] = b.settings[k];
    if (b.settings?.visibility !== undefined) s.visibility = oneOf(b.settings.visibility, ['all', 'friends', 'none'], 'Die Sichtbarkeit');
    db.run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(s), u.id);
  }
  const fresh = db.get('SELECT * FROM users WHERE id=?', u.id);
  hooks.refreshUser(fresh);
  return { user: me(fresh) };
});
const confirm = async (ctx) => { limit('pw:' + ctx.user.id, 10, 9e5); if (typeof ctx.body.current !== 'string' || !(await checkPassword(ctx.body.current, ctx.user.pass_hash))) fail(403, 'Das aktuelle Passwort stimmt nicht.'); };
route('POST', '/api/me/password', { auth: true, member: true }, async (ctx) => {
  password(ctx.body.password); await confirm(ctx);
  db.run('UPDATE users SET pass_hash=? WHERE id=?', await hashPassword(ctx.body.password), ctx.user.id);
  endSessions(ctx.user.id, ctx.user.token_hash); return { ok: true };
});
route('POST', '/api/me/recovery', { auth: true, member: true }, async (ctx) => {
  await confirm(ctx); const recovery = longCode();
  db.run('UPDATE users SET recovery_hash=? WHERE id=?', sha(cleanCode(recovery)), ctx.user.id); return { recovery };
});
route('GET', '/api/me/sessions', { auth: true }, (ctx) => ({ sessions: db.all('SELECT token_hash, created_at, last_used, agent FROM sessions WHERE user_id=? ORDER BY last_used DESC', ctx.user.id).map((s) => ({ id: s.token_hash.slice(0, 16), created_at: s.created_at, last_used: s.last_used, agent: s.agent, current: s.token_hash === ctx.user.token_hash })) }));
route('DELETE', '/api/me/sessions', { auth: true }, (ctx) => { endSessions(ctx.user.id, ctx.user.token_hash); return { ok: true }; });

route('GET', '/api/me/export', { auth: true }, (ctx) => {
  const id = ctx.user.id;
  ctx.res.setHeader('Content-Disposition', 'attachment; filename="hugogames-meine-daten.json"');
  return {
    erstellt: new Date().toISOString(), konto: me(ctx.user), zuletzt_aktiv: ctx.user.last_seen,
    sitzungen: db.all('SELECT created_at,last_used,expires_at,agent FROM sessions WHERE user_id=?', id),
    statistik: db.all('SELECT * FROM stats WHERE user_id=?', id),
    spiele: db.all('SELECT m.game,m.ranked,m.started_at,m.ended_at,p.outcome,p.rating_delta FROM match_players p JOIN matches m ON m.id=p.match_id WHERE p.user_id=?', id),
    freunde: db.all('SELECT u.username, f.accepted, f.created_at FROM friendships f JOIN users u ON u.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=?', id, id, id),
    blockiert: db.all('SELECT u.username FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=?', id),
    erfolge: db.all('SELECT key,earned_at FROM achievements WHERE user_id=?', id),
    benachrichtigungen: db.all('SELECT type,data,created_at FROM notifications WHERE user_id=?', id),
    support: db.all('SELECT t.category,t.subject,t.status,m.staff,m.body,m.created_at FROM tickets t JOIN ticket_messages m ON m.ticket_id=t.id WHERE t.user_id=?', id),
    schematics: db.all('SELECT kind,title,description,category,mc_version,price,state,downloads,created_at FROM schematics WHERE user_id=?', id),
    kaeufe: db.all('SELECT s.title,p.price,p.created_at FROM purchases p JOIN schematics s ON s.id=p.schematic_id WHERE p.buyer_id=?', id),
    taler_buchungen: db.all('SELECT delta,reason,label,created_at FROM coin_log WHERE user_id=?', id),
    bewertungen: db.all('SELECT schematic_id,stars FROM schematic_ratings WHERE user_id=?', id),
    downloads: db.all('SELECT schematic_id FROM schematic_downloads WHERE user_id=?', id),
  };
});
route('POST', '/api/me/delete', { auth: true, member: true }, async (ctx) => {
  await confirm(ctx); const id = ctx.user.id;
  hooks.kick(id);
  const files = [...db.all('SELECT file_key FROM schematics WHERE user_id=?', id).map((f) => join('schematics', f.file_key)), ...db.all('SELECT i.key FROM schematic_images i JOIN schematics s ON s.id=i.schematic_id WHERE s.user_id=?', id).map((i) => join('images', i.key))];
  db.run('DELETE FROM users WHERE id=?', id);
  online.get(id)?.forEach((ws) => ws.close(4001, 'gelöscht'));
  await Promise.all(files.map((f) => rm(join(config.dataDir, f), { force: true })));
  cookie(ctx.res, '', 0); return { ok: true };
});

// Profile und Statistik
export function record(userId) {
  const per = db.all('SELECT game,wins,losses,draws,streak,best_streak,rating,ranked FROM stats WHERE user_id=?', userId).filter((r) => games[r.game]);
  const t = per.reduce((a, r) => ({ wins: a.wins + r.wins, losses: a.losses + r.losses, draws: a.draws + r.draws }), { wins: 0, losses: 0, draws: 0 });
  const played = t.wins + t.losses + t.draws;
  return { ...t, played, rate: played ? t.wins / played : null, games: per.sort((a, b) => b.wins + b.losses + b.draws - a.wins - a.losses - a.draws) };
}
route('GET', '/api/users/:name', {}, (ctx) => {
  const u = byName(ctx.params.name), v = ctx.user, mine = v?.id === u.id, s = settingsOf(u);
  const friend = v && !mine ? areFriends(v.id, u.id) : false;
  const rel = !v || mine ? null : friend ? 'friend' : db.get('SELECT requested_by FROM friendships WHERE a=? AND b=?', Math.min(v.id, u.id), Math.max(v.id, u.id));
  const out = {
    user: { ...brief(u), created_at: u.created_at, online: seenOnline(u), banned: u.ban_reason !== null, guest: !!u.guest }, mine,
    relation: rel === null || rel === 'friend' ? rel : rel ? (rel.requested_by === v.id ? 'sent' : 'received') : 'none',
    blocked: v ? !!db.get('SELECT 1 FROM blocks WHERE user_id=? AND blocked_id=?', v.id, u.id) : false,
  };
  if (!mine && (s.visibility === 'none' || (s.visibility === 'friends' && !friend) || (v && blocked(v.id, u.id)))) return { ...out, hidden: true };
  out.user.bio = u.bio; out.stats = record(u.id); out.achievements = achievementList(u.id);
  out.matches = db.all(`SELECT m.id,m.game,m.ranked,m.ended_at,p.outcome,p.rating_delta,
    (SELECT json_group_array(COALESCE(x.username,'Gelöschtes Konto')) FROM match_players q LEFT JOIN users x ON x.id=q.user_id WHERE q.match_id=m.id AND q.seat<>p.seat) others
    FROM match_players p JOIN matches m ON m.id=p.match_id WHERE p.user_id=? ORDER BY m.id DESC LIMIT 15`, u.id).map((m) => ({ ...m, others: JSON.parse(m.others) }));
  out.schematics = db.all("SELECT id,kind,title,price,downloads FROM schematics WHERE user_id=? AND hidden=0 AND state='active' ORDER BY id DESC LIMIT 12", u.id);
  return out;
});
route('GET', '/api/ranking', {}, (ctx) => {
  const game = ctx.query.get('game') || '', by = oneOf(ctx.query.get('by') || 'wins', ['wins', 'rate', 'rating'], 'Die Sortierung');
  if (game && !games[game]) fail(400, 'Dieses Spiel gibt es nicht.');
  if (by === 'rating' && !game) fail(400, 'Wertungspunkte gibt es nur je Spiel.');
  const rows = db.all(`SELECT u.id,u.username,u.avatar,u.settings,SUM(s.wins) wins,SUM(s.losses) losses,SUM(s.draws) draws,MAX(s.rating) rating,SUM(s.ranked) ranked
    FROM stats s JOIN users u ON u.id=s.user_id WHERE u.ban_reason IS NULL AND u.guest=0 AND COALESCE(json_extract(u.settings,'$.inRanking'),1)=1 AND (?='' OR s.game=?) GROUP BY u.id
    HAVING ${by === 'rating' ? 'SUM(s.ranked)>0' : by === 'rate' ? 'SUM(s.wins+s.losses+s.draws)>=10' : 'SUM(s.wins)>0'}
    ORDER BY ${{ wins: 'wins DESC, losses ASC', rate: '1.0*SUM(s.wins)/SUM(s.wins+s.losses+s.draws) DESC, wins DESC', rating: 'rating DESC, wins DESC' }[by]} LIMIT 100`, game, game);
  return { rows: rows.map((r, i) => ({ rank: i + 1, ...brief(r), wins: r.wins, losses: r.losses, draws: r.draws, rate: r.wins / (r.wins + r.losses + r.draws), rating: game ? r.rating : null, online: seenOnline(r) })) };
});
route('GET', '/api/notifications', { auth: true }, (ctx) => ({ items: db.all('SELECT id,type,data,read,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 40', ctx.user.id).map((n) => ({ ...n, data: JSON.parse(n.data) })) }));
route('POST', '/api/notifications/read', { auth: true }, (ctx) => { db.run('UPDATE notifications SET read=1 WHERE user_id=?', ctx.user.id); return { ok: true }; });

// Verwaltung
route('GET', '/api/admin/users', { role: 'admin' }, (ctx) => ({ users: db.all("SELECT id,username,avatar,role,ban_reason,created_at,last_seen FROM users WHERE username LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 50", '%' + (ctx.query.get('q') || '').replace(/[%_\\]/g, '\\$&') + '%').map((u) => ({ ...u, name: u.username, avatar: JSON.parse(u.avatar) })) }));
route('POST', '/api/admin/users/:id/ban', { role: 'admin' }, (ctx) => {
  const u = db.get('SELECT * FROM users WHERE id=?', int(ctx.params.id, 'Das Konto')) ?? fail(404, 'Dieses Konto gibt es nicht.');
  if (u.role === 'admin') fail(400, 'Admins lassen sich nicht sperren.');
  if (ctx.body.banned) { db.run('UPDATE users SET ban_reason=? WHERE id=?', text(ctx.body.reason, 'Der Grund', { min: 3, max: 200 }), u.id); hooks.kick(u.id); endSessions(u.id); }
  else db.run('UPDATE users SET ban_reason=NULL WHERE id=?', u.id);
  return { ok: true };
});
export { award };
