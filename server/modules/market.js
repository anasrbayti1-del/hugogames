import { createReadStream } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { notify } from '../bus.js';
import { config } from '../config.js';
import { db } from '../db.js';
import { token } from '../lib/crypto.js';
import { fail, int, limit, oneOf, route, text } from '../lib/http.js';
import { jpegSize } from '../lib/jpeg.js';
import { readSchematic } from '../lib/schematic.js';
import { award } from './achievements.js';
import { earn } from './coins.js';
import { brief } from './users.js';

export const CATS = {
  schematic: ['haus', 'burg', 'modern', 'mittelalter', 'natur', 'redstone', 'farm', 'spawn', 'deko', 'sonstiges'],
  mapart: ['gaming', 'anime', 'logo', 'portrait', 'natur', 'muster', 'sonstiges'],
};
const KINDS = Object.keys(CATS), ALL_CATS = [...new Set(Object.values(CATS).flat())];
const MAX_PRICE = 100_000, MAX_IMAGES = 4, MAX_IMAGE_BYTES = 1024 * 1024, MAP = 128;
const file = (k) => join(config.dataDir, 'schematics', k), picture = (k) => join(config.dataDir, 'images', k);

const bought = (s, u) => (u ? !!db.get('SELECT 1 FROM purchases WHERE schematic_id=? AND buyer_id=?', s.id, u.id) : false);
const loaded = (s, u) => (u ? !!db.get('SELECT 1 FROM schematic_downloads WHERE schematic_id=? AND user_id=?', s.id, u.id) : false);
/** Ausgeblendet (Team): nur Eigentümer und Admins. Pausiert: zusätzlich Käufer. Entfernt: nur noch Käufer. */
function visible(s, u) {
  if (u?.role === 'admin') return true;
  const mine = u?.id === s.user_id;
  if (s.hidden) return mine && s.state !== 'removed';
  return s.state === 'active' || (s.state === 'paused' && mine) || bought(s, u);
}
const one = (ctx) => { const s = db.get('SELECT s.*,u.username,u.avatar,u.id uid FROM schematics s JOIN users u ON u.id=s.user_id WHERE s.id=?', int(ctx.params.id, 'Das Angebot')); return s && visible(s, ctx.user) ? s : fail(404, 'Dieses Angebot gibt es nicht (mehr).'); };
const own = (ctx) => { const s = one(ctx); if (s.user_id !== ctx.user.id) fail(403, 'Das ist nicht dein Angebot.'); if (s.state === 'removed') fail(404, 'Dieses Angebot gibt es nicht (mehr).'); return s; };

const RATE = '(SELECT AVG(stars) FROM schematic_ratings r WHERE r.schematic_id=s.id) stars,(SELECT COUNT(*) FROM schematic_ratings r WHERE r.schematic_id=s.id) votes';
const LIVE = "s.hidden=0 AND s.state='active'";
/** Einheitliche Kartendaten für alle Listen */
const cards = (rest, ...p) => db.all(`SELECT s.id,s.kind,s.title,s.category,s.mc_version,s.format,s.w,s.h,s.l,s.blocks,s.price,s.downloads,s.created_at,s.preview,u.id uid,u.username,u.avatar,${RATE},
  (SELECT key FROM schematic_images i WHERE i.schematic_id=s.id ORDER BY pos LIMIT 1) image FROM schematics s JOIN users u ON u.id=s.user_id ${rest}`, ...p)
  .map(({ uid, username, avatar, preview, ...s }) => ({ ...s, preview: s.image ? null : slim(s.kind, preview), author: brief({ id: uid, username, avatar }) }));
// Mit eigenem Bild braucht die Karte keine Blockdaten, Map Arts brauchen nur die Draufsicht.
const slim = (kind, raw) => { const v = JSON.parse(raw); return kind === 'mapart' && v.top ? { names: v.names, top: v.top } : v; };

/* ---------- Eingaben ---------- */
const info = (b, kind) => ({
  title: text(b.title, 'Der Titel', { min: 3, max: 60 }), description: text(b.description, 'Die Beschreibung', { min: 10, max: 1500, multiline: true }),
  category: oneOf(b.category, CATS[kind], 'Die Kategorie'), version: version(b.version), price: price(b.price ?? 0),
});
function version(v) { v = text(v ?? '', 'Die Version', { max: 12 }); if (v && !/^[0-9]+(\.[0-9]+){0,2}$/.test(v)) fail(400, 'Die Minecraft-Version sieht so aus: 1.21.4'); return v; }
const price = (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_PRICE ? v : fail(400, `Der Preis ist eine ganze Zahl von 0 bis ${MAX_PRICE.toLocaleString('de-DE')} Taler.`));
/** Bilder kommen als base64-JPEG. Der Browser verkleinert sie vorher, dabei verschwinden auch Aufnahmeort und Kameradaten. */
function pictures(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > MAX_IMAGES) fail(400, `Es gehen höchstens ${MAX_IMAGES} Bilder.`);
  return list.map((x) => {
    const b = typeof x === 'string' ? Buffer.from(x, 'base64') : Buffer.alloc(0), s = jpegSize(b);
    if (!s || !s.w || !s.h) fail(400, 'Ein Vorschaubild lässt sich nicht lesen.');
    if (b.length > MAX_IMAGE_BYTES || s.w > 2048 || s.h > 2048) fail(413, 'Ein Vorschaubild ist zu groß.');
    return b;
  });
}
async function store(dir, bufs) {
  const keys = [];
  try { for (const b of bufs) { const k = token(18); keys.push(k); await writeFile(dir(k), b, { flag: 'wx' }); } return keys; }
  catch (e) { await drop(dir, keys); throw e; }
}
const drop = (dir, keys) => Promise.all(keys.map((k) => rm(dir(k), { force: true })));

/* ---------- Stöbern ---------- */
route('GET', '/api/schematics', {}, (ctx) => {
  const q = ctx.query, get = (k) => q.get(k) || '', kind = get('kind'), cat = get('cat'), ver = version(get('version')), cost = get('price');
  const sort = oneOf(get('sort') || 'new', ['new', 'downloads', 'stars', 'cheap', 'pricey'], 'Die Sortierung'), page = Math.min(500, Math.max(0, Number(q.get('page')) | 0));
  if (kind) oneOf(kind, KINDS, 'Die Art'); if (cat) oneOf(cat, ALL_CATS, 'Die Kategorie'); if (cost) oneOf(cost, ['free', 'paid'], 'Der Preisfilter');
  const like = '%' + get('q').slice(0, 60).replace(/[%_\\]/g, '\\$&') + '%';
  const rows = cards(`WHERE ${LIVE} AND (?='' OR s.kind=?) AND (?='' OR s.category=?) AND (?='' OR s.mc_version=?) ${cost ? `AND s.price${cost === 'free' ? '=' : '>'}0` : ''}
    AND (s.title LIKE ? ESCAPE '\\' OR s.description LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')
    ORDER BY ${{ new: 's.id DESC', downloads: 's.downloads DESC, s.id DESC', stars: 'stars DESC NULLS LAST, votes DESC, s.id DESC', cheap: 's.price ASC, s.id DESC', pricey: 's.price DESC, s.id DESC' }[sort]} LIMIT 25 OFFSET ?`,
    kind, kind, cat, cat, ver, ver, like, like, like, page * 24);
  return { more: rows.length > 24, items: rows.slice(0, 24), versions: db.all(`SELECT DISTINCT mc_version v FROM schematics s WHERE ${LIVE} AND mc_version<>'' AND (?='' OR kind=?)`, kind, kind).map((r) => r.v).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })) };
});
/** Alles für die Startseite in einer Anfrage. Vorschauen stehen einmal in previews, weil ein Angebot in mehreren Abschnitten vorkommen kann. */
route('GET', '/api/home', {}, () => {
  const previews = {}, thin = (l) => l.map(({ preview, ...s }) => { if (preview) previews[s.id] = preview; return s; });
  return {
    popular: thin(cards(`WHERE ${LIVE} AND s.downloads>0 ORDER BY s.downloads DESC, stars DESC NULLS LAST, s.id DESC LIMIT 4`)),
    latest: thin(cards(`WHERE ${LIVE} AND s.kind='schematic' ORDER BY s.id DESC LIMIT 4`)),
    maps: thin(cards(`WHERE ${LIVE} AND s.kind='mapart' ORDER BY s.id DESC LIMIT 5`)),
    recent: thin(cards(`WHERE ${LIVE} ORDER BY s.id DESC LIMIT 8`)),
    creators: db.all(`SELECT u.id,u.username,u.avatar,COUNT(*) items,SUM(s.downloads) downloads FROM schematics s JOIN users u ON u.id=s.user_id WHERE ${LIVE} AND u.ban_reason IS NULL GROUP BY u.id ORDER BY downloads DESC, items DESC, u.id LIMIT 6`).map((u) => ({ ...brief(u), items: u.items, downloads: u.downloads })),
    categories: db.all(`SELECT kind,category,COUNT(*) n FROM schematics s WHERE ${LIVE} GROUP BY kind,category ORDER BY n DESC`),
    previews,
  };
});
route('GET', '/api/images/:key', {}, (ctx) => {
  const s = db.get('SELECT s.* FROM schematic_images i JOIN schematics s ON s.id=i.schematic_id WHERE i.key=?', ctx.params.key); if (!s || !visible(s, ctx.user)) fail(404, 'Dieses Bild gibt es nicht (mehr).');
  const st = createReadStream(picture(ctx.params.key)); st.on('error', () => { if (ctx.res.headersSent) ctx.res.destroy(); else ctx.res.writeHead(404).end(); });
  st.once('open', () => { ctx.res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' }); st.pipe(ctx.res); }); return undefined;
});

/* ---------- Eigene Angebote und Käufe ---------- */
route('GET', '/api/market/listings', { auth: true, member: true }, (ctx) => {
  const sales = new Map(db.all('SELECT schematic_id id,COUNT(*) n,SUM(price) sum FROM purchases WHERE schematic_id IN (SELECT id FROM schematics WHERE user_id=?) GROUP BY schematic_id', ctx.user.id).map((r) => [r.id, r]));
  const state = new Map(db.all('SELECT id,state,hidden FROM schematics WHERE user_id=?', ctx.user.id).map((r) => [r.id, r]));
  return {
    items: cards("WHERE s.user_id=? AND s.state<>'removed' ORDER BY s.id DESC", ctx.user.id).map((s) => ({ ...s, state: state.get(s.id).state, hidden: !!state.get(s.id).hidden, sales: sales.get(s.id)?.n ?? 0, revenue: sales.get(s.id)?.sum ?? 0 })),
    // Umsatz auch von inzwischen entfernten Angeboten
    totals: { sales: [...sales.values()].reduce((a, r) => a + r.n, 0), revenue: [...sales.values()].reduce((a, r) => a + r.sum, 0) },
  };
});
route('GET', '/api/market/purchases', { auth: true, member: true }, (ctx) => {
  const paid = new Map(db.all('SELECT schematic_id id,price,created_at FROM purchases WHERE buyer_id=?', ctx.user.id).map((r) => [r.id, r]));
  return {
    coins: ctx.user.coins,
    items: cards('JOIN purchases p ON p.schematic_id=s.id WHERE p.buyer_id=? AND s.hidden=0 ORDER BY p.id DESC LIMIT 200', ctx.user.id).map((s) => ({ ...s, paid: paid.get(s.id).price, bought_at: paid.get(s.id).created_at })),
    log: db.all('SELECT delta,reason,label,created_at FROM coin_log WHERE user_id=? ORDER BY id DESC LIMIT 30', ctx.user.id),
  };
});

route('POST', '/api/schematics', { auth: true, member: true, maxBody: (config.maxSchematicBytes + MAX_IMAGES * MAX_IMAGE_BYTES) * 1.4 + 2e4 }, async (ctx) => {
  limit('upload:' + ctx.user.id, 12, 36e5);
  const b = ctx.body, kind = oneOf(b.kind ?? 'schematic', KINDS, 'Die Art'), d = info(b, kind);
  if (b.own !== true) fail(400, 'Bitte bestätige, dass du den Bau veröffentlichen darfst.');
  if (typeof b.file !== 'string') fail(400, 'Die Datei fehlt.');
  if (db.get("SELECT COUNT(*) n FROM schematics WHERE user_id=? AND state<>'removed'", ctx.user.id).n >= 100) fail(400, 'Du hast schon 100 Angebote veröffentlicht. Lösche zuerst ein altes.');
  const buf = Buffer.from(b.file, 'base64'); if (!buf.length || buf.length > config.maxSchematicBytes) fail(413, 'Die Datei darf höchstens 4 MB groß sein.');
  const pics = pictures(b.images);
  let s; try { s = await readSchematic(buf, { top: kind === 'mapart' }); } catch (e) { fail(400, e.user ? e.message : 'Die Datei lässt sich nicht lesen.'); }
  if (kind === 'mapart' && (s.w < MAP || s.l < MAP)) fail(400, `Ein Map Art füllt mindestens eine ganze Karte, also ${MAP} × ${MAP} Blöcke. Diese Datei hat ${s.w} × ${s.l}.`);
  const [key] = await store(file, [buf]); let imgs = [];
  try {
    imgs = await store(picture, pics);
    const id = db.tx(() => {
      const n = Number(db.run('INSERT INTO schematics(user_id,kind,title,description,category,mc_version,price,format,file_key,file_size,w,h,l,blocks,materials,preview,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        ctx.user.id, kind, d.title, d.description, d.category, d.version, d.price, s.format, key, buf.length, s.w, s.h, s.l, s.blocks, JSON.stringify({ list: s.materials, kinds: s.kinds, commands: s.commands }), JSON.stringify(s.preview), Date.now()).lastInsertRowid);
      imgs.forEach((k, i) => db.run('INSERT INTO schematic_images VALUES(?,?,?)', k, n, i)); return n;
    });
    award(ctx.user.id); return { id, kind };
  } catch (e) { await drop(file, [key]); await drop(picture, imgs); throw e; }
});
/** Bearbeiten. images ist die neue Reihenfolge: { key } behält ein Bild, ein base64-Text fügt eins hinzu, alles andere wird gelöscht. */
route('PATCH', '/api/schematics/:id', { auth: true, member: true, maxBody: MAX_IMAGES * MAX_IMAGE_BYTES * 1.4 + 2e4 }, async (ctx) => {
  const s = own(ctx), b = ctx.body; limit('edit:' + ctx.user.id, 60, 36e5);
  const d = info({ title: s.title, description: s.description, category: s.category, version: s.mc_version, price: s.price, ...b }, s.kind), state = b.state === undefined ? s.state : oneOf(b.state, ['active', 'paused'], 'Der Status');
  const old = db.all('SELECT key FROM schematic_images WHERE schematic_id=? ORDER BY pos', s.id).map((r) => r.key); let order = old, fresh = [];
  if (b.images !== undefined) {
    if (!Array.isArray(b.images) || b.images.length > MAX_IMAGES) fail(400, `Es gehen höchstens ${MAX_IMAGES} Bilder.`);
    const keep = b.images.map((x) => (x && typeof x === 'object' ? (old.includes(x.key) ? x.key : fail(400, 'Dieses Bild gehört nicht zum Angebot.')) : null));
    fresh = await store(picture, pictures(b.images.filter((x) => typeof x === 'string'))); const next = [...fresh];
    order = [...new Set(keep.map((k) => k ?? next.shift()).filter(Boolean))];
  }
  try {
    db.tx(() => {
      db.run('UPDATE schematics SET title=?,description=?,category=?,mc_version=?,price=?,state=? WHERE id=?', d.title, d.description, d.category, d.version, d.price, state, s.id);
      if (b.images !== undefined) { db.run('DELETE FROM schematic_images WHERE schematic_id=?', s.id); order.forEach((k, i) => db.run('INSERT INTO schematic_images VALUES(?,?,?)', k, s.id, i)); }
    });
  } catch (e) { await drop(picture, fresh); throw e; }
  await drop(picture, old.filter((k) => !order.includes(k))); return { ok: true };
});

/* ---------- Einzelnes Angebot ---------- */
route('GET', '/api/schematics/:id', {}, (ctx) => {
  const s = one(ctx), r = db.get(`SELECT ${RATE} FROM schematics s WHERE s.id=?`, s.id), u = ctx.user, mine = u?.id === s.user_id, has = loaded(s, u), paid = bought(s, u);
  return {
    item: { id: s.id, kind: s.kind, title: s.title, description: s.description, category: s.category, mc_version: s.mc_version, price: s.price, state: s.state, format: s.format, file_size: s.file_size, w: s.w, h: s.h, l: s.l, blocks: s.blocks, downloads: s.downloads, hidden: !!s.hidden, created_at: s.created_at, ...r, materials: JSON.parse(s.materials), preview: JSON.parse(s.preview), images: db.all('SELECT key FROM schematic_images WHERE schematic_id=? ORDER BY pos', s.id).map((i) => i.key), author: brief({ id: s.uid, username: s.username, avatar: s.avatar }) },
    mine, loaded: has, bought: paid, access: mine || !s.price || has || paid || u?.role === 'admin', rating: u ? (db.get('SELECT stars FROM schematic_ratings WHERE schematic_id=? AND user_id=?', s.id, u.id)?.stars ?? 0) : 0,
  };
});
route('POST', '/api/schematics/:id/buy', { auth: true, member: true }, (ctx) => {
  limit('buy:' + ctx.user.id, 60, 36e5); const s = one(ctx), id = ctx.user.id;
  if (s.user_id === id) fail(400, 'Das ist dein eigenes Angebot.'); if (s.state !== 'active' || s.hidden) fail(400, 'Dieses Angebot ist gerade nicht zu haben.');
  if (!s.price) fail(400, 'Das ist kostenlos. Du kannst es direkt herunterladen.');
  // Der Browser schickt den gesehenen Preis mit, damit niemand unbemerkt mehr bezahlt.
  if (ctx.body.price !== s.price) fail(409, `Der Preis hat sich geändert. Jetzt kostet es ${s.price.toLocaleString('de-DE')} Taler.`);
  const coins = db.tx(() => {
    if (bought(s, ctx.user)) fail(400, 'Das gehört dir schon.');
    const have = db.get('SELECT coins FROM users WHERE id=?', id).coins; if (have < s.price) fail(400, `Dafür fehlen dir ${(s.price - have).toLocaleString('de-DE')} Taler.`);
    db.run('INSERT INTO purchases(schematic_id,buyer_id,price,created_at) VALUES(?,?,?,?)', s.id, id, s.price, Date.now());
    earn(id, -s.price, 'buy', s.title); earn(s.user_id, s.price, 'sale', s.title); return have - s.price;
  });
  notify(s.user_id, 'sale', { id: s.id, kind: s.kind, title: s.title, price: s.price, name: ctx.user.username }); return { ok: true, coins };
});
route('GET', '/api/schematics/:id/file', { auth: true, member: true }, (ctx) => {
  limit('dl:' + ctx.user.id, 120, 36e5); const s = one(ctx), u = ctx.user;
  // Wer etwas geladen hat, als es noch kostenlos war, behält den Zugriff.
  if (s.price && s.user_id !== u.id && u.role !== 'admin' && !bought(s, u) && !loaded(s, u)) fail(402, 'Kauf dieses Angebot zuerst, dann kannst du es herunterladen.');
  const slug = s.title.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bau';
  if (s.user_id !== u.id && db.run('INSERT OR IGNORE INTO schematic_downloads VALUES(?,?)', s.id, u.id).changes) { db.run('UPDATE schematics SET downloads=downloads+1 WHERE id=?', s.id); award(s.user_id); }
  ctx.res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': s.file_size, 'Content-Disposition': `attachment; filename="${slug}.${s.format}"`, 'Cache-Control': 'private, no-store' });
  const st = createReadStream(file(s.file_key)); st.on('error', () => ctx.res.destroy()); st.pipe(ctx.res); return undefined;
});
route('POST', '/api/schematics/:id/rating', { auth: true, member: true }, (ctx) => {
  const s = one(ctx), n = int(ctx.body.stars, 'Die Bewertung'); if (n < 1 || n > 5) fail(400, 'Vergib einen bis fünf Sterne.');
  if (s.user_id === ctx.user.id) fail(400, 'Eigene Angebote kannst du nicht bewerten.');
  if (!loaded(s, ctx.user)) fail(400, 'Lade die Datei zuerst herunter.');
  db.run('INSERT INTO schematic_ratings VALUES(?,?,?) ON CONFLICT DO UPDATE SET stars=excluded.stars', s.id, ctx.user.id, n); return { ok: true };
});
route('DELETE', '/api/schematics/:id', { auth: true, member: true }, async (ctx) => {
  const s = one(ctx), admin = ctx.user.role === 'admin'; if (s.user_id !== ctx.user.id && !admin) fail(403, 'Das ist nicht dein Angebot.');
  // Verkauftes verschwindet nur aus dem Marktplatz. Wer bezahlt hat, kann es weiter herunterladen.
  if (s.user_id === ctx.user.id && db.get('SELECT 1 FROM purchases WHERE schematic_id=?', s.id)) { db.run("UPDATE schematics SET state='removed' WHERE id=?", s.id); return { ok: true, kept: true }; }
  const imgs = db.all('SELECT key FROM schematic_images WHERE schematic_id=?', s.id).map((r) => r.key);
  db.run('DELETE FROM schematics WHERE id=?', s.id); await drop(file, [s.file_key]); await drop(picture, imgs); return { ok: true };
});
route('POST', '/api/admin/schematics/:id', { role: 'admin' }, (ctx) => { const s = one(ctx); db.run('UPDATE schematics SET hidden=? WHERE id=?', ctx.body.hidden ? 1 : 0, s.id); return { ok: true }; });
