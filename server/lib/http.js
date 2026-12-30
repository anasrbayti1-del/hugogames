// Kleiner Router mit JSON, Fehlerbehandlung, Ratenbegrenzung und Schutz vor fremden Formularen (CSRF).
import { config } from '../config.js';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new ApiError(status, message); };

const routes = [];
export function route(method, path, opts, handler) {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, opts, handler });
}
export function matchRoute(method, pathname) {
  let known = false;
  for (const r of routes) {
    const m = r.re.exec(pathname);
    if (!m) continue;
    known = true;
    if (r.method !== method) continue;
    try { return { ...r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }; }
    catch { fail(400, 'Ungültige Adresse.'); }
  }
  fail(known ? 405 : 404, known ? 'Diese Methode ist hier nicht erlaubt.' : 'Diese Schnittstelle gibt es nicht.');
}

// Zählfenster je Schlüssel
const hits = new Map();
export function limit(key, max, windowMs) {
  if (config.disableRateLimits) return;
  const now = Date.now();
  let e = hits.get(key);
  if (!e || e.until < now) hits.set(key, (e = { n: 0, until: now + windowMs }));
  if (++e.n > max) fail(429, `Zu viele Versuche. Bitte warte ${Math.ceil((e.until - now) / 1000)} Sekunden.`);
}
setInterval(() => { const n = Date.now(); for (const [k, e] of hits) if (e.until < n) hits.delete(k); }, 60_000).unref();

export function clientIp(req) {
  if (config.trustProxy) {
    // Bei Render steht Cloudflare davor und setzt diese Kopfzeile selbst.
    if (process.env.RENDER && req.headers['cf-connecting-ip']) return String(req.headers['cf-connecting-ip']);
    // Der letzte Eintrag stammt vom eigenen Proxy, frühere kann der Client fälschen.
    const f = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    if (f) return f;
  }
  return req.socket.remoteAddress || '?';
}

export function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return false;
  if (o === config.origin) return true;
  try { return new URL(o).host === req.headers.host && !config.secureCookies; } catch { return false; }
}

export function readBody(req, max) {
  return new Promise((ok, no) => {
    const chunks = []; let n = 0;
    if (Number(req.headers['content-length'] || 0) > max) { req.resume(); return no(new ApiError(413, 'Die Datei ist zu groß.')); }
    req.on('data', (c) => { n += c.length; if (n > max) { req.pause(); no(new ApiError(413, 'Die Datei ist zu groß.')); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', no);
  });
}

// Eingaben prüfen
export function text(v, name, { min = 0, max = 200, multiline = false } = {}) {
  if (typeof v !== 'string') fail(400, `${name} fehlt.`);
  // Steuerzeichen und Zeichen zur Umkehr der Leserichtung entfernen
  v = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  if (!multiline) v = v.replace(/\s+/g, ' ');
  v = v.trim();
  if (v.length < min) fail(400, min === 1 ? `${name} fehlt.` : `${name} braucht mindestens ${min} Zeichen.`);
  if (v.length > max) fail(400, `${name} darf höchstens ${max} Zeichen haben.`);
  return v;
}
export const oneOf = (v, list, name) => (list.includes(v) ? v : fail(400, `${name} ist ungültig.`));
export const int = (v, name) => (Number.isSafeInteger(Number(v)) && v !== '' && v !== null ? Number(v) : fail(400, `${name} ist ungültig.`));
