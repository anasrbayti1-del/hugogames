// Startet einen echten Server mit leerer Datenbank und spielt alles über HTTP und WebSocket durch.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

const PORT = 3457, O = `http://localhost:${PORT}`, dir = mkdtempSync(join(tmpdir(), 'hugo-'));
const env = { ...process.env, PORT, HOST: '127.0.0.1', PUBLIC_ORIGIN: O, DATA_DIR: dir, NODE_ENV: 'test' };
let proc;
async function boot() {
  proc = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(O + '/api/health')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('Server startet nicht');
}
const halt = () => new Promise((r) => { proc.on('exit', r); proc.kill('SIGTERM'); });
before(boot); after(async () => { await halt(); rmSync(dir, { recursive: true, force: true }); });

class Player {
  cookie = ''; msgs = [];
  constructor(name) { this.name = name; }
  async api(method, path, body, headers = {}) {
    const r = await fetch(O + path, { method, headers: { Origin: O, Cookie: this.cookie, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) });
    const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0];
    const t = await r.text(); let data; try { data = JSON.parse(t); } catch { data = t; } return { status: r.status, data };
  }
  async join() { const r = await this.api('POST', '/api/auth/register', { username: this.name, password: 'ein gutes Geheimnis 7', age: true, terms: true }); assert.equal(r.status, 200, JSON.stringify(r.data)); this.id = r.data.user.id; this.recovery = r.data.recovery; await this.live(); return this; }
  live() { return new Promise((ok, no) => { this.ws = new WebSocket(`ws://localhost:${PORT}/live`, { headers: { Cookie: this.cookie, Origin: O } }); this.ws.on('error', no); this.ws.on('message', (m) => { const d = JSON.parse(m); if (d.t === 'room' || d.t === 'hello') this.room = d.room; if (d.t === 'hello') ok(); this.msgs.push(d); this.wait?.(); }); }); }
  async cmd(t, data = {}) { const id = Math.random(); this.ws.send(JSON.stringify({ t, id, ...data })); await this.until(() => this.msgs.some((m) => m.id === id)); const m = this.msgs.find((k) => k.id === id); if (m.t === 'error') throw new Error(m.error); return m.data; }
  async until(f, ms = 15000) { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('Zeit abgelaufen'); await new Promise((r) => { this.wait = r; setTimeout(r, 50); }); } }
}
let a, b, c;
test('Registrierung prüft Eingaben', async () => {
  const x = new Player('x'), reg = (o) => x.api('POST', '/api/auth/register', { username: 'Testname', password: 'ein gutes Geheimnis 7', age: true, terms: true, ...o });
  assert.equal((await reg({ username: 'a' })).status, 400); assert.equal((await reg({ password: 'kurz' })).status, 400); assert.equal((await reg({ age: false })).status, 400);
  assert.equal((await reg({ username: '<b>x</b>' })).status, 400); assert.equal((await reg({ username: 'Admin' })).status, 400);
  a = await new Player('Anna').join(); b = await new Player('Ben').join(); c = await new Player('Cem').join();
  assert.equal((await reg({ username: 'aNNa' })).status, 409);
});
test('Schutz: fremde Herkunft, falsches Passwort, fremde Konten', async () => {
  assert.equal((await a.api('PATCH', '/api/me', { bio: 'x' }, { Origin: 'https://boese.example' })).status, 403);
  assert.equal((await new Player('q').api('POST', '/api/auth/login', { username: 'Anna', password: 'falsch' })).status, 401);
  assert.equal((await new Player('q').api('GET', '/api/friends')).status, 401);
  assert.equal((await a.api('GET', '/api/admin/users')).status, 403);
  for (const p of ['/../package.json', '/..%2f..%2fpackage.json', '/%2e%2e/server/config.js']) assert.ok(!String((await a.api('GET', p)).data).includes('hugogames"'));
  await assert.rejects(new Promise((ok, no) => { const w = new WebSocket(`ws://localhost:${PORT}/live`, { headers: { Cookie: a.cookie, Origin: 'https://boese.example' } }); w.on('open', ok); w.on('error', no); }));
});
test('Privater Raum mit Code, Bereitschaft, Spiel, Statistik ohne Wertung', async () => {
  const { code } = await a.cmd('create', { game: 'vier-gewinnt', visibility: 'private' }); await b.cmd('join', { code: code.toLowerCase() });
  await assert.rejects(c.cmd('join', { code }), /voll/); await assert.rejects(a.cmd('start'), /bereit/); await assert.rejects(b.cmd('start'), /leitet/);
  await b.cmd('ready', { ready: true }); await a.cmd('start'); await a.until(() => a.room.status === 'playing');
  const [p, q] = a.room.players[0].id === a.id ? [a, b] : [b, a];
  await assert.rejects(q.cmd('move', { move: { col: 0 } }), /nicht am Zug/); await assert.rejects(p.cmd('move', { move: { col: 99 } })); await assert.rejects(p.cmd('move', { move: null }));
  for (let i = 0; i < 3; i++) { await p.cmd('move', { move: { col: 0 } }); await q.cmd('move', { move: { col: 1 } }); } await p.cmd('move', { move: { col: 0 } });
  await q.until(() => q.room.status === 'finished'); assert.deepEqual(q.room.over.outcome, ['win', 'loss']); assert.equal(q.room.result.ranked, false);
  const s = (await c.api('GET', '/api/users/' + p.name)).data; assert.equal(s.stats.wins, 1); assert.equal(s.stats.rate, 1); assert.equal(s.matches[0].others[0], q.name); assert.ok(s.achievements.find((x) => x.key === 'erster-sieg').earned_at);
  await a.cmd('ready', { ready: true }); await b.cmd('ready', { ready: true }); await a.until(() => a.room.round === 2 && a.room.status === 'playing');
  await a.cmd('resign'); await b.until(() => b.room.status === 'finished'); assert.equal(b.room.result.counted, false, 'Abbruch vor dem ersten Zug zählt nicht'); await a.cmd('leave'); await b.cmd('leave');
});
test('Matchmaking verbindet echte Spieler, Wertung ändert sich', async () => {
  await a.cmd('queue', { game: 'tic-tac-toe' }); await new Promise((r) => setTimeout(r, 1500)); assert.equal(a.room, null, 'Allein startet kein Spiel');
  await b.cmd('queue', { game: 'tic-tac-toe' }); await a.until(() => a.room?.status === 'playing'); await b.until(() => b.room?.status === 'playing'); assert.equal(a.room.ranked, true);
  const [p, q] = a.room.you === 0 ? [a, b] : [b, a]; for (const [w, cell] of [[p, 0], [q, 3], [p, 1], [q, 4], [p, 2]]) await w.cmd('move', { move: { cell } });
  await a.until(() => a.room.status === 'finished'); assert.deepEqual(a.room.result.delta, [16, -16]);
  const r = (await a.api('GET', '/api/ranking?game=tic-tac-toe&by=rating')).data.rows; assert.equal(r[0].name, p.name); assert.equal(r[0].rating, 1016); assert.deepEqual([(await p.api('GET', '/api/me')).data.user.coins, (await q.api('GET', '/api/me')).data.user.coins], [520, 500]); await a.cmd('leave'); await b.cmd('leave');
});
test('Laufendes Spiel übersteht Neustart des Servers', async () => {
  const { code } = await a.cmd('create', { game: 'schach' }); await b.cmd('join', { code }); await b.cmd('ready', { ready: true }); await a.cmd('start'); await a.until(() => a.room.view); await b.until(() => b.room.view);
  const w = a.room.you === 0 ? a : b; await w.cmd('move', { move: { from: 52, to: 36 } }); if (process.platform === 'win32') await new Promise((r) => setTimeout(r, 1600)); /* Windows kennt kein SIGTERM: auf das regelmäßige Speichern warten */ await halt(); await boot(); await a.live(); await b.live();
  assert.equal(a.room.view.log[0], 'e4'); assert.equal(a.room.status, 'playing'); const s = w === a ? b : a; await s.cmd('move', { move: { from: 12, to: 28 } }); await a.cmd('resign'); await a.cmd('leave'); await b.cmd('leave'); await c.live();
});
test('Freunde, Einladung, Blockieren, Privatsphäre', async () => {
  assert.equal((await a.api('POST', '/api/friends', { name: 'ben' })).data.state, 'sent'); assert.equal((await b.api('POST', '/api/friends', { name: 'Anna' })).data.state, 'friend');
  const { code } = await a.cmd('create', { game: 'uno' }); await a.cmd('invite', { user: b.id }); await b.until(() => b.msgs.some((m) => m.item?.type === 'invite' && m.item.data.code === code)); await assert.rejects(a.cmd('invite', { user: c.id }), /Freunde/); await a.cmd('leave');
  await a.api('PATCH', '/api/me', { settings: { visibility: 'friends' } }); assert.equal((await c.api('GET', '/api/users/Anna')).data.hidden, true); assert.ok((await b.api('GET', '/api/users/Anna')).data.stats);
  await a.api('POST', '/api/blocks', { name: 'Cem' }); assert.equal((await c.api('POST', '/api/friends', { name: 'Anna' })).status, 403); const r = await a.cmd('create', { game: 'uno' }); await assert.rejects(c.cmd('join', r), /nicht beitreten/); await a.cmd('leave');
});
// kleiner NBT-Schreiber für Testdateien
const S = (s) => { const x = Buffer.from(s), l = Buffer.alloc(2); l.writeUInt16BE(x.length); return Buffer.concat([l, x]); }, I = (n) => { const x = Buffer.alloc(4); x.writeInt32BE(n); return x; }, H = (n) => { const x = Buffer.alloc(2); x.writeInt16BE(n); return x; };
const T = (t, n, v) => Buffer.concat([Buffer.from([t]), S(n), v]), C = (...x) => Buffer.concat([...x, Buffer.from([0])]);
export const schem = (w, h, l, pal, data) => gzipSync(T(10, 'Schematic', C(T(2, 'Width', H(w)), T(2, 'Height', H(h)), T(2, 'Length', H(l)), T(10, 'Palette', C(...pal.map((p, i) => T(3, p, I(i))))), T(7, 'BlockData', Buffer.concat([I(data.length), Buffer.from(data)])))));
test('Marktplatz: Hochladen, Prüfen, Herunterladen, Bewerten, Löschen', async () => {
  const file = schem(2, 2, 2, ['minecraft:air', 'minecraft:stone', 'minecraft:oak_stairs[facing=north]'], [1, 1, 1, 2, 0, 0, 0, 2]), up = (o) => b.api('POST', '/api/schematics', { title: 'Kleine Hütte', description: 'Eine sehr kleine Hütte.', category: 'haus', version: '1.21.4', own: true, file: file.toString('base64'), ...o });
  assert.equal((await up({ file: Buffer.from('kein nbt').toString('base64') })).status, 400); assert.equal((await up({ file: gzipSync(Buffer.alloc(120e6)).toString('base64') })).status, 400); assert.equal((await up({ own: false })).status, 400);
  const id = (await up({})).data.id, d = (await c.api('GET', '/api/schematics/' + id)).data; assert.equal(d.item.blocks, 5); assert.deepEqual(d.item.materials.list, [['stone', 3], ['oak_stairs', 2]]);
  assert.equal((await c.api('POST', `/api/schematics/${id}/rating`, { stars: 5 })).status, 400);
  const f = await fetch(`${O}/api/schematics/${id}/file`, { headers: { Cookie: c.cookie } }); assert.deepEqual(Buffer.from(await f.arrayBuffer()), file); assert.match(f.headers.get('content-disposition'), /kleine-huette\.schem/);
  assert.equal((await c.api('POST', `/api/schematics/${id}/rating`, { stars: 5 })).status, 200); assert.equal((await b.api('POST', `/api/schematics/${id}/rating`, { stars: 5 })).status, 400);
  const l = (await c.api('GET', '/api/schematics?q=hütte&sort=stars')).data.items; assert.equal(l[0].stars, 5); assert.equal(l[0].downloads, 1); assert.equal((await c.api('DELETE', '/api/schematics/' + id)).status, 403); assert.equal((await b.api('DELETE', '/api/schematics/' + id)).status, 200);
});
const jpg = (w = 4, h = 3) => { const x = Buffer.alloc(40); x.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8]); x.writeUInt16BE(h, 7); x.writeUInt16BE(w, 9); return x; };
const hut = () => schem(2, 2, 2, ['minecraft:air', 'minecraft:stone'], [1, 1, 1, 1, 0, 0, 0, 1]).toString('base64');
const coins = async (p) => (await p.api('GET', '/api/me')).data.user.coins;
test('Marktplatz: Preis, Kauf, Guthaben, Bilder, Verwalten', async () => {
  const base = { title: 'Burg am See', description: 'Eine Burg mit Graben und Tor.', category: 'burg', version: '1.21.4', own: true, file: hut() }, up = (o) => b.api('POST', '/api/schematics', { ...base, ...o });
  for (const price of [-1, 1.5, '20', 1e9]) assert.equal((await up({ price })).status, 400);
  assert.equal((await up({ images: [Buffer.from('<svg onload=alert(1)>').toString('base64')] })).status, 400); assert.equal((await up({ images: [jpg(9000, 9000).toString('base64')] })).status, 413); assert.equal((await up({ images: Array(5).fill(jpg().toString('base64')) })).status, 400);
  const id = (await up({ price: 300, images: [jpg(1).toString('base64'), jpg(2).toString('base64')] })).data.id, at = '/api/schematics/' + id, before = [await coins(b), await coins(c)];
  let d = (await c.api('GET', at)).data; assert.equal(d.access, false); assert.equal(d.item.images.length, 2); assert.equal((await c.api('GET', at + '/file')).status, 402); assert.equal((await new Player('q').api('GET', at + '/file')).status, 401);
  const img = await fetch(`${O}/api/images/${d.item.images[0]}`); assert.equal(img.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(Buffer.from(await img.arrayBuffer()), jpg(1)); assert.equal((await fetch(`${O}/api/images/..%2f..%2fhugogames.db`)).status, 404);
  assert.equal((await b.api('POST', at + '/buy', { price: 300 })).status, 400, 'eigenes Angebot'); assert.equal((await c.api('POST', at + '/buy', { price: 1 })).status, 409, 'anderer Preis');
  const two = await Promise.all([c.api('POST', at + '/buy', { price: 300 }), c.api('POST', at + '/buy', { price: 300 })]); assert.deepEqual(two.map((r) => r.status).sort(), [200, 400], 'Doppelklick kostet nur einmal');
  assert.deepEqual([await coins(b), await coins(c)], [before[0] + 300, before[1] - 300]); await b.until(() => b.msgs.some((m) => m.item?.type === 'sale' && m.item.data.id === id)); await c.until(() => c.msgs.some((m) => m.t === 'coins' && m.coins === before[1] - 300));
  assert.equal((await c.api('GET', at + '/file')).status, 200); const teuer = (await up({ title: 'Zu teuer', price: 100000 })).data.id; assert.match((await c.api('POST', `/api/schematics/${teuer}/buy`, { price: 100000 })).data.error, /fehlen dir/);
  assert.equal((await c.api('PATCH', at, { price: 1 })).status, 403); assert.equal((await b.api('PATCH', at, { images: [{ key: 'fremd' }] })).status, 400);
  assert.equal((await b.api('PATCH', at, { title: 'Burg am Meer', price: 50, images: [jpg(3).toString('base64'), { key: d.item.images[1] }] })).status, 200); const old = d.item.images; d = (await b.api('GET', at)).data;
  assert.equal(d.item.title, 'Burg am Meer'); assert.equal(d.item.description, base.description); assert.equal(d.item.images[1], old[1]); assert.equal((await fetch(`${O}/api/images/${old[0]}`)).status, 404);
  const l = (await b.api('GET', '/api/market/listings')).data; assert.equal(l.totals.revenue, 300); assert.equal(l.items.find((x) => x.id === id).sales, 1);
  const list = async (q) => (await a.api('GET', '/api/schematics?' + q)).data.items.map((x) => x.id); assert.ok((await list('price=paid&cat=burg&version=1.21.4')).includes(id)); assert.ok(!(await list('price=free')).includes(id)); assert.equal((await list('sort=cheap'))[0], id);
  await b.api('PATCH', at, { state: 'paused' }); assert.ok(!(await list('')).includes(id)); assert.equal((await a.api('GET', at)).status, 404); assert.equal((await c.api('GET', at + '/file')).status, 200, 'Käufer behalten Zugriff'); await b.api('PATCH', at, { state: 'active' });
  assert.equal((await b.api('DELETE', at)).data.kept, true); assert.equal((await b.api('GET', at)).status, 404); assert.equal((await c.api('GET', at + '/file')).status, 200); const p = (await c.api('GET', '/api/market/purchases')).data; assert.equal(p.items[0].paid, 300); assert.equal(p.log[0].delta, -300);
});
test('Map Arts: eigene Kategorie, Mindestgröße, Draufsicht, Startseite', async () => {
  const up = (file, o) => a.api('POST', '/api/schematics', { kind: 'mapart', title: 'Kachelmuster', description: 'Zwei Farben im Wechsel.', category: 'muster', own: true, file, ...o }), px = Array.from({ length: 128 * 128 }, (_, i) => ((i % 128) + Math.floor(i / 128)) % 2);
  assert.match((await up(hut())).data.error, /128 × 128/); const flat = schem(128, 1, 128, ['minecraft:white_carpet', 'minecraft:black_carpet'], px).toString('base64'); assert.equal((await up(flat, { category: 'burg' })).status, 400);
  const id = (await up(flat)).data.id, i = (await c.api('GET', '/api/schematics/' + id)).data.item; assert.equal(i.kind, 'mapart'); const top = i.preview.top, cells = Buffer.from(top.cells, 'base64'); assert.equal(top.w, 128); assert.equal(top.shade, null); assert.equal(i.preview.names[cells[0] - 1], 'white_carpet'); assert.equal(i.preview.names[cells[1] - 1], 'black_carpet');
  const h = (await new Player('q').api('GET', '/api/home')).data; assert.equal(h.maps[0].id, id); assert.ok(h.previews[id].top); assert.ok(!h.latest.some((x) => x.id === id)); assert.ok(h.creators.some((x) => x.name === 'Anna')); assert.deepEqual((await c.api('GET', '/api/schematics?kind=mapart')).data.items.map((x) => x.id), [id]);
});
test('Gast: spielen ohne Konto, ohne Wertung, später Konto daraus machen', async () => {
  const guest = async () => { const p = new Player('?'), r = await p.api('POST', '/api/auth/guest'); assert.equal(r.status, 200); p.name = r.data.user.name; p.id = r.data.user.id; assert.match(p.name, /^Gast_\d+$/); assert.equal(r.data.user.guest, true); await p.live(); return p; }, g = await guest(), k = await guest();
  assert.equal((await g.api('POST', '/api/auth/guest')).data.user.id, g.id, 'kein zweiter Gast im selben Browser');
  for (const [m, p, b] of [['POST', '/api/schematics', {}], ['POST', '/api/friends', { name: 'Ben' }], ['GET', '/api/market/purchases'], ['PATCH', '/api/me', { bio: 'x' }], ['POST', '/api/me/delete', {}]]) assert.equal((await g.api(m, p, b)).status, 403, p);
  assert.equal((await b.api('POST', '/api/friends', { name: g.name })).status, 400); assert.equal((await new Player('q').api('POST', '/api/auth/login', { username: g.name, password: '' })).status, 401); assert.equal((await new Player('q').api('POST', '/api/auth/register', { username: 'Gast_123', password: 'ein gutes Geheimnis 7', age: true, terms: true })).status, 400);
  const before = await coins(b); await g.cmd('queue', { game: 'tic-tac-toe' }); await b.cmd('queue', { game: 'tic-tac-toe' }); await g.until(() => g.room?.status === 'playing'); await b.until(() => b.room?.status === 'playing'); assert.equal(g.room.ranked, false);
  const [p, q] = g.room.you === 0 ? [g, b] : [b, g]; for (const [w, cell] of [[p, 0], [q, 3], [p, 1], [q, 4], [p, 2]]) await w.cmd('move', { move: { cell } }); await g.until(() => g.room.status === 'finished'); assert.deepEqual(g.room.result.delta, [0, 0]); assert.equal(await coins(b), before);
  assert.ok(!(await b.api('GET', '/api/ranking?by=wins')).data.rows.some((r) => r.name.startsWith('Gast_')));
  const r = await g.api('POST', '/api/auth/register', { username: 'Gerda', password: 'ein gutes Geheimnis 7', age: true, terms: true }); assert.equal(r.data.user.id, g.id); assert.equal(r.data.user.guest, false); assert.equal((await b.api('GET', '/api/users/Gerda')).data.stats.played, 1); assert.equal((await g.api('GET', '/api/market/purchases')).status, 200); assert.equal((await new Player('q').api('POST', '/api/auth/login', { username: 'Gerda', password: 'ein gutes Geheimnis 7' })).status, 200);
  await g.cmd('leave'); await b.cmd('leave'); await k.api('POST', '/api/auth/logout'); assert.equal((await b.api('GET', '/api/users/' + k.name)).status, 404, 'beendeter Gast ist gelöscht');
});
test('Support mit und ohne Konto, Verwaltung', async () => {
  const { DatabaseSync } = await import('node:sqlite'); const d = new DatabaseSync(join(dir, 'hugogames.db')); d.prepare("UPDATE users SET role='admin' WHERE username='Cem'").run(); d.close();
  const g = new Player('Gast'), t = (await g.api('POST', '/api/tickets', { category: 'konto', subject: 'Hilfe bitte', body: 'Ich komme nicht rein.' })).data; assert.ok(t.code);
  const u = (await a.api('POST', '/api/tickets', { category: 'idee', subject: 'Neues Spiel', body: 'Backgammon?' })).data; assert.equal((await b.api('GET', '/api/tickets/' + u.id)).status, 404);
  assert.equal((await c.api('GET', '/api/admin/tickets')).data.tickets.length, 2); await c.api('POST', '/api/admin/tickets/' + t.id, { body: 'Wir schauen nach.' });
  const v = (await g.api('POST', '/api/guest-ticket', { code: t.code.toLowerCase() })).data; assert.equal(v.messages[1].author, 'HugoGames-Team'); assert.equal(v.ticket.status, 'answered'); assert.equal((await g.api('POST', '/api/guest-ticket', { code: 'AAAAA' })).status, 404);
});
test('Wiederherstellung, Export, Sperre, Löschen', async () => {
  const n = new Player('Anna'); assert.equal((await n.api('POST', '/api/auth/recover', { username: 'Anna', code: 'X', password: 'ein neues Geheimnis 8' })).status, 401);
  assert.equal((await n.api('POST', '/api/auth/recover', { username: 'Anna', code: a.recovery, password: 'ein neues Geheimnis 8' })).status, 200); assert.equal((await a.api('GET', '/api/friends')).status, 401, 'alte Sitzung ist beendet');
  const e = (await n.api('GET', '/api/me/export')).data; assert.equal(e.konto.name, 'Anna'); assert.equal(e.freunde.length, 1); assert.ok(!JSON.stringify(e).includes('hash'));
  assert.equal((await c.api('POST', `/api/admin/users/${b.id}/ban`, { banned: true, reason: 'Beleidigungen' })).status, 200); assert.equal((await b.api('GET', '/api/friends')).status, 401); assert.equal((await b.api('POST', '/api/auth/login', { username: 'Ben', password: 'ein gutes Geheimnis 7' })).status, 403);
  assert.equal((await n.api('POST', '/api/me/delete', { current: 'falsch' })).status, 403); assert.equal((await n.api('POST', '/api/me/delete', { current: 'ein neues Geheimnis 8' })).status, 200); assert.equal((await c.api('GET', '/api/users/Anna')).status, 404);
});
