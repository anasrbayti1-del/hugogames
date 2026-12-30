// Zustand der App, Anfragen an den Server und Live-Verbindung
export const app = { user: null, games: [], operator: {}, room: null, queue: null, live: null, notes: [], connected: false };
const bus = new EventTarget();
export const on = (n, f) => { const g = (e) => f(e.detail); bus.addEventListener(n, g); return () => bus.removeEventListener(n, g); };
export const fire = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));
/** Richtiges Konto, kein Gast */
export const member = () => !!app.user && !app.user.guest;
export const game = (id) => app.games.find((g) => g.id === id);

export async function api(method, path, body) {
  let r; try { r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' }); } catch { throw new Error('Keine Verbindung zum Server. Prüfe dein Internet und versuche es noch einmal.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && app.user && path !== '/api/auth/login') setUser(null); throw Object.assign(new Error(d.error || 'Das hat nicht geklappt.'), { status: r.status }); }
  return d;
}
export const get = (p) => api('GET', p), post = (p, b = {}) => api('POST', p, b);

let ws, tries = 0, seq = 0, timer, watching = 0; const waiting = new Map();
export function setUser(u) {
  const was = app.user?.id; app.user = u;
  if (was !== u?.id) { app.room = app.queue = null; app.notes = []; clearTimeout(timer); ws?.close(); ws = null; if (u) { connect(); loadNotes(); } }
  fire('user');
}
export const loadNotes = () => get('/api/notifications').then((d) => { app.notes = d.items; fire('notes'); }).catch(() => {});
function connect() {
  const s = (ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/live'));
  s.onopen = () => { tries = 0; app.connected = true; fire('connection'); if (watching) cmd('watch', { on: true }).catch(() => {}); };
  s.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'ok' || m.t === 'error') { const w = waiting.get(m.id); waiting.delete(m.id); if (w) m.t === 'ok' ? w[0](m.data) : w[1](new Error(m.error)); return; }
    if (m.t === 'hello') { app.room = m.room; app.queue = m.queue; stamp(); fire('room'); fire('queue'); }
    else if (m.t === 'room') { app.room = m.room; stamp(); fire('room'); }
    else if (m.t === 'queue') { app.queue = m.queue; fire('queue'); }
    else if (m.t === 'live') { app.live = m.live; fire('live'); }
    else if (m.t === 'notification') { app.notes.unshift(m.item); fire('notes'); fire('note', m.item); }
    else fire(m.t, m);
  };
  s.onclose = (e) => {
    for (const [, w] of waiting) w[1](new Error('Die Verbindung wurde unterbrochen.')); waiting.clear(); app.connected = false; fire('connection'); if (s !== ws || !app.user) return;
    if (e.code === 4001) { setUser(null); fire('toast', { text: 'Du wurdest abgemeldet.' }); return; }
    timer = setTimeout(() => app.user && connect(), Math.min(15000, 600 * 2 ** tries++) + Math.random() * 400);
  };
}
const stamp = () => { if (app.room && app.room.left !== null) app.room.until = performance.now() + app.room.left; };
export function cmd(t, data = {}) { return new Promise((ok, no) => { if (ws?.readyState !== 1) return no(new Error('Die Verbindung wird gerade wiederhergestellt.')); const id = ++seq; waiting.set(id, [ok, no]); ws.send(JSON.stringify({ t, id, ...data })); }); }
/** Lobbydaten abonnieren. Ohne Anmeldung wird stattdessen alle zehn Sekunden nachgefragt. */
export function watchLive(f) {
  const off = on('live', f); watching++; let t; const poll = () => get('/api/live').then((d) => { app.live = d; fire('live'); }).catch(() => {});
  if (app.user) { if (app.connected) cmd('watch', { on: true }).catch(() => {}); else poll(); } else { poll(); t = setInterval(poll, 10000); }
  return () => { off(); clearInterval(t); if (!--watching && app.connected) cmd('watch', { on: false }).catch(() => {}); };
}
