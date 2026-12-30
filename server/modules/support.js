import { notify } from '../bus.js';
import { db } from '../db.js';
import { cleanCode, longCode, sha } from '../lib/crypto.js';
import { fail, int, limit, oneOf, route, text } from '../lib/http.js';

export const CATEGORIES = ['konto', 'spiel', 'marktplatz', 'meldung', 'datenschutz', 'idee', 'sonstiges'];
const messages = (id) => db.all('SELECT m.id,m.staff,m.body,m.created_at,u.username author FROM ticket_messages m LEFT JOIN users u ON u.id=m.author_id WHERE ticket_id=? ORDER BY m.id', id).map((m) => ({ ...m, author: m.staff ? 'HugoGames-Team' : m.author }));
const add = (id, author, staff, body) => { const n = Date.now(); db.run('INSERT INTO ticket_messages(ticket_id,author_id,staff,body,created_at) VALUES(?,?,?,?,?)', id, author, staff ? 1 : 0, body, n); db.run('UPDATE tickets SET updated_at=?, status=? WHERE id=?', n, staff ? 'answered' : 'open', id); };
const view = (t) => ({ id: t.id, category: t.category, subject: t.subject, status: t.status, created_at: t.created_at, updated_at: t.updated_at });
const body = (v) => text(v, 'Die Nachricht', { min: 1, max: 4000, multiline: true });

route('POST', '/api/tickets', {}, (ctx) => {
  limit('ticket:' + (ctx.user?.id ?? ctx.ip), 6, 36e5);
  const cat = oneOf(ctx.body.category, CATEGORIES, 'Das Thema'), subject = text(ctx.body.subject, 'Der Betreff', { min: 3, max: 120 }), msg = body(ctx.body.body), now = Date.now();
  const code = ctx.user ? null : longCode(), guest = ctx.user ? null : text(ctx.body.name || 'Gast', 'Der Name', { max: 40 });
  const id = db.tx(() => {
    const r = Number(db.run('INSERT INTO tickets(user_id,guest_name,guest_hash,category,subject,created_at,updated_at) VALUES(?,?,?,?,?,?,?)', ctx.user?.id ?? null, guest, code && sha(cleanCode(code)), cat, subject, now, now).lastInsertRowid);
    add(r, ctx.user?.id ?? null, false, msg); return r;
  });
  return { id, code };
});
route('GET', '/api/tickets', { auth: true }, (ctx) => ({ tickets: db.all('SELECT * FROM tickets WHERE user_id=? ORDER BY updated_at DESC LIMIT 50', ctx.user.id).map(view) }));
const mine = (ctx) => { const t = db.get('SELECT * FROM tickets WHERE id=?', int(ctx.params.id, 'Die Anfrage')); return t && (t.user_id === ctx.user.id || ctx.user.role === 'admin') ? t : fail(404, 'Diese Anfrage gibt es nicht.'); };
route('GET', '/api/tickets/:id', { auth: true }, (ctx) => { const t = mine(ctx); return { ticket: view(t), messages: messages(t.id) }; });
route('POST', '/api/tickets/:id', { auth: true }, (ctx) => { limit('tmsg:' + ctx.user.id, 30, 36e5); const t = mine(ctx); if (t.user_id !== ctx.user.id) fail(403, 'Antworte über die Verwaltung.'); add(t.id, ctx.user.id, false, body(ctx.body.body)); return { ok: true }; });

// Anfragen ohne Konto: Der Code ist der Schlüssel und steht deshalb im Inhalt der Anfrage, nicht in der Adresse.
const guest = (ctx) => { limit('guest:' + ctx.ip, 30, 9e5); return db.get('SELECT * FROM tickets WHERE guest_hash=?', sha(cleanCode(ctx.body.code))) ?? fail(404, 'Zu diesem Code gibt es keine Anfrage.'); };
route('POST', '/api/guest-ticket', {}, (ctx) => { const t = guest(ctx); if (ctx.body.body !== undefined) add(t.id, null, false, body(ctx.body.body)); return { ticket: view(db.get('SELECT * FROM tickets WHERE id=?', t.id)), messages: messages(t.id) }; });

route('GET', '/api/admin/tickets', { role: 'admin' }, (ctx) => {
  const st = oneOf(ctx.query.get('status') || 'open', ['open', 'answered', 'closed'], 'Der Status');
  return { tickets: db.all('SELECT t.*,u.username FROM tickets t LEFT JOIN users u ON u.id=t.user_id WHERE status=? ORDER BY updated_at ASC LIMIT 100', st).map((t) => ({ ...view(t), from: t.username ?? `${t.guest_name} (Gast)` })) };
});
route('POST', '/api/admin/tickets/:id', { role: 'admin' }, (ctx) => {
  const t = db.get('SELECT * FROM tickets WHERE id=?', int(ctx.params.id, 'Die Anfrage')) ?? fail(404, 'Diese Anfrage gibt es nicht.');
  if (ctx.body.body) { add(t.id, ctx.user.id, true, body(ctx.body.body)); if (t.user_id) notify(t.user_id, 'ticket', { id: t.id, subject: t.subject }); }
  if (ctx.body.status) db.run('UPDATE tickets SET status=? WHERE id=?', oneOf(ctx.body.status, ['open', 'answered', 'closed'], 'Der Status'), t.id);
  return { ok: true };
});
