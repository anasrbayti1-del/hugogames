import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { db } from './db.js';
import { catalog } from './games/index.js';
import { ApiError, clientIp, limit, matchRoute, readBody, route, sameOrigin } from './lib/http.js';
import { serveStatic } from './lib/static.js';
import { dropIdleGuests, sessionFrom } from './modules/users.js';
import './modules/friends.js';
import './modules/market.js';
import './modules/support.js';
import { connect, flush, restore, step } from './modules/rooms.js';

route('GET', '/api/config', {}, () => ({ games: catalog, operator: config.operator }));
route('GET', '/api/health', {}, () => ({ ok: true }));

const ws = config.origin.replace(/^http/, 'ws');
const headers = {
  'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self' ${ws}; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  ...(config.secureCookies ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
};

const server = createServer(async (req, res) => {
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  let url; try { url = new URL(req.url, 'http://x'); } catch { return res.writeHead(400).end(); }
  if (!url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
    return serveStatic(req, res, url.pathname === '/' ? '/index.html' : url.pathname).catch((e) => { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); });
  }
  const json = (status, data) => { if (res.headersSent || res.destroyed) return; const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' }; let b = Buffer.from(JSON.stringify(data)); if (b.length > 4096 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { b = gzipSync(b, { level: 4 }); h['Content-Encoding'] = 'gzip'; } res.writeHead(status, h).end(b); };
  try {
    const ip = clientIp(req); limit('api:' + ip, 600, 6e4);
    const r = matchRoute(req.method, url.pathname), user = sessionFrom(req);
    if (req.method !== 'GET' && !sameOrigin(req)) throw new ApiError(403, 'Diese Anfrage kommt nicht von HugoGames.');
    if ((r.opts.auth || r.opts.role) && !user) throw new ApiError(401, 'Bitte melde dich zuerst an.');
    if (r.opts.member && user.guest) throw new ApiError(403, 'Dafür brauchst du ein Konto. Als Gast kannst du spielen, chatten und dich umsehen.');
    if (r.opts.role && user.role !== r.opts.role) throw new ApiError(403, 'Dafür fehlt dir die Berechtigung.');
    let body = {};
    if (req.method !== 'GET') { const raw = await readBody(req, r.opts.maxBody ?? 32_000); if (raw.length) { try { body = JSON.parse(raw); } catch { throw new ApiError(400, 'Die Anfrage ist ungültig.'); } } if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Die Anfrage ist ungültig.'); }
    const out = await r.handler({ req, res, params: r.params, query: url.searchParams, body, user, ip });
    if (out !== undefined) json(200, out);
  } catch (e) {
    if (e instanceof ApiError) return json(e.status, { error: e.message });
    console.error(req.method, url.pathname, e); json(500, { error: 'Auf dem Server ist etwas schiefgegangen. Bitte versuche es noch einmal.' });
  }
});
server.requestTimeout = 60_000; server.headersTimeout = 15_000;

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => {});
  const user = req.url === '/live' && sameOrigin(req) ? sessionFrom(req) : null;
  if (!user) { socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, (c) => { c.alive = true; c.on('pong', () => (c.alive = true)); c.on('error', () => {}); connect(c, user); });
});
setInterval(() => wss.clients.forEach((c) => { if (!c.alive) return c.terminate(); c.alive = false; c.ping(); }), 25_000).unref();

restore();
const loop = setInterval(step, 250);
const clean = () => { const now = Date.now(); db.run('DELETE FROM sessions WHERE expires_at<?', now); db.run("DELETE FROM tickets WHERE status='closed' AND updated_at<?", now - 180 * 864e5); db.run('DELETE FROM notifications WHERE created_at<?', now - 90 * 864e5); };
const tidy = () => { clean(); dropIdleGuests(); };
tidy(); setInterval(tidy, 36e5).unref();

function stop() { clearInterval(loop); flush(); wss.clients.forEach((c) => c.close(1012, 'Neustart')); server.close(); setTimeout(() => { db.close(); process.exit(0); }, 300); }
process.on('SIGTERM', stop); process.on('SIGINT', stop);
server.listen(config.port, config.host, () => {
  console.log(`HugoGames läuft auf ${config.origin}`);
  if (!config.operator.name || !config.operator.street) console.warn('Hinweis: Die Betreiberangaben für das Impressum fehlen noch (.env).');
});
