// Räume, Einladungen, Matchmaking und laufende Spiele. Gegner sind immer angemeldete Menschen, Computergegner gibt es nicht.
import { hooks, notify, online, push, send } from '../bus.js';
import { db } from '../db.js';
import { games } from '../games/index.js';
import { GameError, rng } from '../games/util.js';
import { code } from '../lib/crypto.js';
import { limit, route, text } from '../lib/http.js';
import { award } from './achievements.js';
import { areFriends, blocked, brief, settingsOf } from './users.js';
import { WIN_REWARD, earn } from './coins.js';

const AWAY_LOBBY = 30_000, AWAY_GAME = 90_000;
const rooms = new Map(), whereIs = new Map(); // code -> Raum, userId -> code
const queues = new Map(); // game -> [{ user, rating, since }]
const watchers = new Set(), dirty = new Set();
const no = (m) => { throw new GameError(m); };
const user = (id) => db.get('SELECT * FROM users WHERE id=?', id);

/* ---------- Senden und Speichern ---------- */
// Gewertet wird nur offen und nur, wenn alle ein Konto haben. Sonst ließen sich mit Wegwerf-Gästen Punkte und Taler sammeln.
const counts = (room) => room.visibility === 'public' && room.players.every((p) => p.gone || !p.guest);
function viewFor(room, uid) {
  const seat = room.players.findIndex((p) => p.id === uid), g = games[room.game], s = room.state, now = Date.now();
  return {
    code: room.code, game: room.game, visibility: room.visibility, ranked: room.status === 'lobby' ? counts(room) : room.ranked, host: room.host, max: room.max, status: room.status, round: room.round,
    players: room.players.map((p, i) => ({ id: p.id, name: p.name, avatar: p.avatar, ready: p.ready, online: !p.away && !p.gone, out: !!p.gone || (s ? s.out[i] : false), gone: !!p.gone })),
    you: seat, chat: room.chat.filter((c) => !c.by || !blocked(uid, c.by)), result: room.result ?? null,
    active: s && !s.over ? g.active(s) : [], over: s?.over ?? null, left: room.deadline ? Math.max(0, room.deadline - now) : null, limit: g.turnSeconds ? g.turnSeconds * 1000 : null,
    view: s && seat >= 0 ? g.view(s, seat) : null,
  };
}
const emit = (room) => { dirty.add(room.code); for (const p of room.players) if (!p.gone) push(p.id, { t: 'room', room: viewFor(room, p.id) }); };
const publicList = () => [...rooms.values()].filter((r) => r.visibility === 'public' && r.status === 'lobby' && r.players.length < r.max).map((r) => ({ code: r.code, game: r.game, players: r.players.map((p) => ({ name: p.name, avatar: p.avatar })), max: r.max })).slice(0, 60);
export const live = () => ({ online: online.size, playing: [...rooms.values()].filter((r) => r.status === 'playing').reduce((n, r) => n + r.players.length, 0), waiting: Object.fromEntries([...queues].map(([k, q]) => [k, q.length]).filter((e) => e[1])), rooms: publicList() });
let lobbyDue = false;
const lobby = () => { lobbyDue = true; };
const queueState = (id) => { for (const [game, q] of queues) { const e = q.find((x) => x.user === id); if (e) return { game, since: e.since, count: q.length }; } return null; };
const say = (room, text) => { room.chat.push({ text, at: Date.now() }); room.chat = room.chat.slice(-60); };

export function flush() {
  for (const c of dirty) {
    const r = rooms.get(c);
    if (r) db.run('INSERT INTO rooms VALUES(?,?,?) ON CONFLICT DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at', c, JSON.stringify(r), Date.now());
    else db.run('DELETE FROM rooms WHERE code=?', c);
  }
  dirty.clear();
}
export function restore() {
  for (const row of db.all('SELECT * FROM rooms')) {
    const r = JSON.parse(row.data), now = Date.now();
    if (!games[r.game] || now - row.updated_at > 864e5 || r.status === 'finished') { db.run('DELETE FROM rooms WHERE code=?', row.code); continue; }
    r.players.forEach((p) => { p.away = p.away || now; if (!p.gone) { p.away = now; whereIs.set(p.id, r.code); } });
    rooms.set(r.code, r); if (r.status === 'playing') arm(r);
  }
}

/* ---------- Räume ---------- */
function makeRoom({ game, visibility, max, ids, ranked }) {
  let c; do c = code(5); while (rooms.has(c));
  const room = { code: c, game, visibility, ranked, max, host: ids[0], status: 'lobby', round: 0, players: [], chat: [], state: null, result: null, deadline: null, moves: 0 };
  rooms.set(c, room); ids.forEach((id) => seatIn(room, id)); lobby(); return room;
}
function seatIn(room, id) {
  const u = user(id); room.players.push({ ...brief(u), guest: !!u.guest, ready: false, away: online.has(id) ? 0 : Date.now() }); whereIs.set(id, room.code); unqueue(id);
}
const roomOf = (id) => rooms.get(whereIs.get(id));
function close(room) { for (const p of room.players) if (whereIs.get(p.id) === room.code) { whereIs.delete(p.id); push(p.id, { t: 'room', room: null }); } rooms.delete(room.code); dirty.add(room.code); lobby(); }

function leave(id, note = 'hat den Raum verlassen.') {
  const room = roomOf(id); if (!room) return;
  const seat = room.players.findIndex((p) => p.id === id), p = room.players[seat];
  whereIs.delete(id); push(id, { t: 'room', room: null });
  if (room.status === 'playing') {
    p.gone = true; p.away = p.away || Date.now(); say(room, `${p.name} ${note}`);
    if (!room.state.over && !room.state.out[seat]) { games[room.game].leave(room.state, seat); after(room); }
  } else if (room.status === 'finished') { p.gone = true; p.ready = false; say(room, `${p.name} ${note}`); // Sitz behalten, damit das Ergebnis lesbar bleibt
  } else { room.players.splice(seat, 1); say(room, `${p.name} ${note}`); }
  const here = room.players.filter((q) => !q.gone);
  if (!here.length) return close(room);
  if (room.host === id) { room.host = here[0].id; }
  emit(room); lobby();
}
function start(room) {
  const g = games[room.game];
  room.players = room.players.filter((p) => !p.gone);
  if (room.players.length < g.min) no(`${g.name} braucht mindestens ${g.min} Leute.`);
  // Sitzreihenfolge jede Runde neu mischen, damit nicht immer dieselbe Person anfängt
  if (room.round === 0) rng.shuffle(room.players); else room.players.push(room.players.shift());
  room.round++; room.status = 'playing'; room.result = null; room.moves = 0; room.started = Date.now();
  room.players.forEach((p) => (p.ready = false)); room.ranked = counts(room);
  room.state = g.create(room.players.length, rng); arm(room); say(room, `Runde ${room.round} beginnt.`); emit(room); lobby();
}
function arm(room) {
  const g = games[room.game], s = room.state;
  if (s.over) { room.deadline = null; return; }
  room.deadline = Date.now() + (g.tickMs ?? (g.seconds?.(s) ?? g.turnSeconds) * 1000);
}
function after(room, resetClock = true) {
  if (room.state.over) return end(room);
  if (resetClock) arm(room);
}
function move(id, m) {
  const room = roomOf(id); if (!room || room.status !== 'playing') no('Es läuft gerade kein Spiel.');
  const seat = room.players.findIndex((p) => p.id === id), g = games[room.game], s = room.state;
  if (s.over) no('Das Spiel ist schon vorbei.'); if (s.out[seat]) no('Du bist nicht mehr dabei.');
  // Erst auf einer Kopie ausführen: Schlägt ein Zug mittendrin fehl, bleibt der alte Stand unberührt.
  const copy = structuredClone(s), before = JSON.stringify(g.active(s));
  g.move(copy, seat, m && typeof m === 'object' ? m : {}, rng); room.state = copy; room.moves++; (room.movers ??= {})[id] = room.round;
  // Zurufe wie UNO oder ein Remisangebot verlängern die Bedenkzeit nicht.
  const shout = ['uno', 'catch', 'offer', 'decline'].includes(m.type);
  after(room, !g.tickMs && !shout && (before !== JSON.stringify(g.active(copy)) || g.active(copy).includes(seat)));
  emit(room);
}

/* ---------- Spielende, Statistik, Wertung ---------- */
function end(room) {
  const s = room.state, { over } = s, g = games[room.game], now = Date.now();
  room.status = 'finished'; room.deadline = null; room.players.forEach((p) => (p.ready = false));
  // Bricht jemand ab, bevor alle einmal am Zug waren, zählt die Partie nicht.
  const everyone = g.tickMs ? s.called.length >= 5 : room.players.every((p) => room.movers?.[p.id] === room.round);
  const counted = over.reason !== 'forfeit' || everyone;
  room.result = { counted, delta: room.players.map(() => 0), ranked: room.ranked && counted };
  if (counted) {
    const per = room.players.map((p) => db.get('SELECT * FROM stats WHERE user_id=? AND game=?', p.id, room.game) ?? { wins: 0, losses: 0, draws: 0, streak: 0, best_streak: 0, rating: 1000 }), n = per.length;
    if (room.ranked) {
      const val = { win: 2, draw: 1, loss: 0 }, k = 32 / (n - 1);
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const x = val[over.outcome[a]], y = val[over.outcome[b]]; if (x === 0 && y === 0) continue;
        const exp = 1 / (1 + 10 ** ((per[b].rating - per[a].rating) / 400)), d = k * ((x > y ? 1 : x < y ? 0 : 0.5) - exp);
        room.result.delta[a] += d; room.result.delta[b] -= d;
      }
      room.result.delta = room.result.delta.map((d, i) => Math.max(100 - per[i].rating, Math.round(d)));
    }
    const alive = room.players.map((p) => !!user(p.id));
    db.tx(() => {
      const id = db.run('INSERT INTO matches(game,ranked,reason,started_at,ended_at) VALUES(?,?,?,?,?)', room.game, room.ranked ? 1 : 0, over.reason, room.started, now).lastInsertRowid;
      room.players.forEach((p, i) => {
        db.run('INSERT INTO match_players VALUES(?,?,?,?,?)', id, i, alive[i] ? p.id : null, over.outcome[i], room.result.delta[i]); if (!alive[i]) return;
        const o = over.outcome[i], streak = o === 'win' ? per[i].streak + 1 : o === 'draw' ? per[i].streak : 0;
        db.run(`INSERT INTO stats(user_id,game,wins,losses,draws,streak,best_streak,rating,ranked) VALUES(?,?,?,?,?,?,?,?,?)
          ON CONFLICT DO UPDATE SET wins=wins+excluded.wins,losses=losses+excluded.losses,draws=draws+excluded.draws,streak=excluded.streak,best_streak=MAX(best_streak,excluded.best_streak),rating=excluded.rating,ranked=ranked+excluded.ranked`,
          p.id, room.game, +(o === 'win'), +(o === 'loss'), +(o === 'draw'), streak, streak, per[i].rating + room.result.delta[i], +room.ranked);
        if (room.ranked && o === 'win') earn(p.id, WIN_REWARD, 'win', g.name);
      });
    });
    room.players.forEach((p, i) => { if (alive[i]) award(p.id, { game: room.game, seat: i, won: over.outcome[i] === 'win', reason: over.reason, state: s }); });
  }
  dirty.add(room.code);
}

/* ---------- Matchmaking ---------- */
function unqueue(id) { for (const [k, q] of queues) { const i = q.findIndex((e) => e.user === id); if (i >= 0) { q.splice(i, 1); push(id, { t: 'queue', queue: null }); queueNews(k); lobby(); } } }
const queueNews = (game) => queues.get(game)?.forEach((e) => push(e.user, { t: 'queue', queue: { game, since: e.since, count: queues.get(game).length } }));
function pairUp(now) {
  for (const [game, q] of queues) {
    const g = games[game]; let again = true;
    while (again && q.length >= g.min) {
      again = false;
      for (const first of q) {
        // Die erlaubte Wertungsdifferenz wächst mit der Wartezeit, damit niemand ewig wartet.
        const span = 150 + ((now - first.since) / 1000) * 25, group = [first];
        for (const e of q.filter((e) => e !== first).sort((a, b) => Math.abs(a.rating - first.rating) - Math.abs(b.rating - first.rating)))
          if (group.length < Math.min(g.max, 6) && Math.abs(e.rating - first.rating) <= span && group.every((x) => !blocked(x.user, e.user))) group.push(e);
        const full = group.length === Math.min(g.max, 6), waited = now - Math.max(...group.slice(0, g.min).map((e) => e.since)) > 12_000;
        if (group.length >= g.min && (full || waited)) {
          const room = makeRoom({ game, visibility: 'public', ranked: true, max: group.length, ids: group.map((e) => e.user) });
          start(room); again = true; break;
        }
      }
    }
  }
}

/* ---------- Befehle über die Live-Verbindung ---------- */
const inRoom = (id) => roomOf(id) ?? no('Du bist in keinem Raum.');
const free = (id) => { const r = roomOf(id); if (r?.status === 'playing') no('Du bist noch in einem laufenden Spiel.'); if (r) leave(id); };
const gameOf = (k) => (Object.hasOwn(games, k) ? games[k] : no('Dieses Spiel gibt es nicht.'));
const commands = {
  watch(id, m, ws) { if (m.on) { watchers.add(ws); send(ws, { t: 'live', live: live() }); } else watchers.delete(ws); },
  create(id, m) {
    const g = gameOf(m.game), vis = m.visibility === 'public' ? 'public' : 'private', max = Number.isInteger(m.max) ? Math.min(g.max, Math.max(g.min, m.max)) : g.max;
    limit('room:' + id, 30, 6e5); free(id); unqueue(id); const r = makeRoom({ game: g.id, visibility: vis, ranked: vis === 'public', max, ids: [id] }); emit(r); return { code: r.code };
  },
  join(id, m) {
    limit('join:' + id, 40, 6e4);
    const r = rooms.get(String(m.code || '').toUpperCase()) ?? no('Diesen Raum gibt es nicht (mehr).');
    if (whereIs.get(id) === r.code) return { code: r.code };
    if (r.status === 'playing') no('Dort läuft schon ein Spiel.');
    r.players = r.players.filter((p) => !p.gone);
    if (r.players.length >= r.max) no('Dieser Raum ist voll.'); if (r.players.some((p) => blocked(p.id, id))) no('Du kannst diesem Raum nicht beitreten.');
    free(id); if (r.status === 'finished') { r.status = 'lobby'; r.state = null; r.result = null; }
    seatIn(r, id); say(r, `${r.players.at(-1).name} ist da.`); emit(r); lobby(); return { code: r.code };
  },
  leave(id) { leave(id); },
  ready(id, m) { const r = inRoom(id); if (r.status === 'playing') no('Das Spiel läuft schon.'); r.players.find((p) => p.id === id).ready = !!m.ready; const here = r.players.filter((p) => !p.gone); if (r.status === 'finished' && here.length >= games[r.game].min && here.every((p) => p.ready)) start(r); else emit(r); },
  start(id) { const r = inRoom(id); if (r.host !== id) no('Nur wer den Raum leitet, kann starten.'); if (r.status !== 'lobby') no('Das Spiel läuft schon.'); if (r.players.some((p) => p.id !== id && !p.ready)) no('Es sind noch nicht alle bereit.'); if (r.players.some((p) => p.away)) no('Jemand ist gerade nicht verbunden.'); start(r); },
  lobby(id) { const r = inRoom(id); if (r.status !== 'finished') no('Das geht erst nach dem Spiel.'); r.players = r.players.filter((p) => !p.gone); r.status = 'lobby'; r.state = null; r.result = null; emit(r); lobby(); },
  kick(id, m) { const r = inRoom(id); if (r.host !== id || r.status === 'playing' || m.user === id) no('Das geht gerade nicht.'); if (!r.players.some((p) => p.id === m.user && !p.gone)) no('Diese Person ist nicht im Raum.'); leave(m.user, 'wurde aus dem Raum entfernt.'); push(m.user, { t: 'toast', text: 'Du wurdest aus dem Raum entfernt.' }); },
  resign(id) { const r = inRoom(id); if (r.status !== 'playing') no('Es läuft gerade kein Spiel.'); const seat = r.players.findIndex((p) => p.id === id); if (r.state.out[seat]) return; say(r, `${r.players[seat].name} gibt auf.`); games[r.game].leave(r.state, seat); after(r); emit(r); },
  move(id, m) { move(id, m.move); },
  chat(id, m) { const r = inRoom(id); limit('chat:' + id, 12, 1e4); const p = r.players.find((q) => q.id === id); r.chat.push({ by: id, name: p.name, text: text(m.text, 'Die Nachricht', { min: 1, max: 300 }), at: Date.now() }); r.chat = r.chat.slice(-60); emit(r); },
  invite(id, m) {
    const r = inRoom(id), u = Number.isInteger(m.user) ? user(m.user) : null; limit('invite:' + id, 20, 6e4);
    if (!u || !areFriends(id, u.id)) no('Einladen kannst du nur Freunde.'); if (!settingsOf(u).invites) no(`${u.username} nimmt gerade keine Einladungen an.`);
    notify(u.id, 'invite', { from: r.players.find((p) => p.id === id).name, code: r.code, game: r.game });
  },
  queue(id, m) { const g = gameOf(m.game); limit('queue:' + id, 40, 6e5); free(id); unqueue(id); const q = queues.get(g.id) ?? (queues.set(g.id, []), queues.get(g.id)); q.push({ user: id, since: Date.now(), rating: db.get('SELECT rating FROM stats WHERE user_id=? AND game=?', id, g.id)?.rating ?? 1000 }); queueNews(g.id); lobby(); },
  unqueue(id) { unqueue(id); },
};

export function connect(ws, u) {
  ws.userId = u.id; ws.session = u.token_hash;
  const set = online.get(u.id) ?? (online.set(u.id, new Set()), online.get(u.id));
  if (set.size >= 8) return ws.close(4002, 'zu viele Verbindungen');
  set.add(ws); const id = u.id, room = roomOf(id);
  if (room) { const p = room.players.find((q) => q.id === id); if (p.away) { p.away = 0; emit(room); } }
  send(ws, { t: 'hello', room: room ? viewFor(room, id) : null, queue: queueState(id) }); lobby();
  let tokens = 40, stamp = Date.now();
  ws.on('message', (raw, binary) => {
    const now = Date.now(); tokens = Math.min(40, tokens + (now - stamp) / 50); stamp = now; if (--tokens < 0) return ws.close(4008, 'zu viele Nachrichten');
    let m; try { if (binary) throw 0; m = JSON.parse(raw); } catch { return ws.close(1003, 'ungültig'); }
    if (!m || typeof m !== 'object') return ws.close(1003, 'ungültig');
    try { if (typeof m.t !== 'string' || !Object.hasOwn(commands, m.t)) no('Unbekannter Befehl.'); const data = commands[m.t](id, m, ws); send(ws, { t: 'ok', id: m.id, data }); }
    catch (e) { if (!(e instanceof GameError) && !e.status) console.error('Fehler bei', m.t, e); send(ws, { t: 'error', id: m.id, error: e instanceof GameError || e.status ? e.message : 'Das hat nicht geklappt. Bitte versuche es noch einmal.' }); }
  });
  ws.on('close', () => {
    watchers.delete(ws); set.delete(ws); if (set.size) return; online.delete(id);
    db.run('UPDATE users SET last_seen=? WHERE id=?', Date.now(), id);
    unqueue(id); const r = roomOf(id); if (r) { r.players.find((q) => q.id === id).away = Date.now(); emit(r); } lobby();
  });
}
hooks.kick = (id) => { unqueue(id); leave(id); };
hooks.refreshUser = (u) => { const r = roomOf(u.id); if (r) { Object.assign(r.players.find((p) => p.id === u.id), brief(u), { guest: !!u.guest }); emit(r); } };

let n = 0;
export function step(now = Date.now()) {
  for (const r of [...rooms.values()]) {
    try {
      if (r.status === 'playing' && r.deadline && now >= r.deadline) {
        const g = games[r.game], s = r.state;
        if (g.tickMs) { g.tick(s, rng); after(r); emit(r); }
        else { for (const seat of g.active(s)) if (!s.over && !s.out[seat]) { say(r, `Die Zeit von ${r.players[seat].name} ist abgelaufen.`); g.leave(s, seat); if (s.over) s.over.reason = r.movers ? 'timeout' : 'forfeit'; } after(r); emit(r); }
      }
      for (const p of [...r.players]) if (p.away && !p.gone && now - p.away > (r.status === 'playing' ? AWAY_GAME : AWAY_LOBBY)) leave(p.id, 'ist nicht mehr verbunden.');
    } catch (e) { console.error('Raum', r.code, e); }
  }
  if (++n % 4 === 0) { pairUp(now); flush(); }
  if (lobbyDue) { lobbyDue = false; const msg = { t: 'live', live: live() }; for (const ws of watchers) send(ws, msg); }
}
route('GET', '/api/live', {}, () => live());
