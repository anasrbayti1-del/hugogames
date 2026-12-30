import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { ROOT } from '../config.js';

const base = join(ROOT, 'public');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg',
};
const cache = new Map();

async function load(path) {
  const s = await stat(path);
  if (!s.isFile()) throw new Error('keine Datei');
  const hit = cache.get(path);
  if (hit && hit.mtime === s.mtimeMs) return hit;
  const body = await readFile(path);
  const ext = extname(path);
  const zip = /js|css|html|svg|json|txt|webmanifest/.test(ext);
  const f = {
    mtime: s.mtimeMs, body, type: types[ext] || 'application/octet-stream',
    etag: '"' + createHash('sha1').update(body).digest('base64url').slice(0, 16) + '"',
    br: zip ? brotliCompressSync(body) : null, gz: zip ? gzipSync(body) : null,
  };
  cache.set(path, f);
  return f;
}

export async function serveStatic(req, res, pathname) {
  let path;
  try { path = normalize(join(base, decodeURIComponent(pathname))); } catch { res.writeHead(400).end(); return; }
  if (path !== base && !path.startsWith(base + sep)) { res.writeHead(403).end(); return; }
  let f;
  try { f = await load(path); }
  catch {
    // Unbekannte Pfade ohne Dateiendung gehören zur App und bekommen die Startdatei.
    if (extname(path)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Datei nicht gefunden'); return; }
    f = await load(join(base, 'index.html'));
  }
  const h = {
    'Content-Type': f.type, ETag: f.etag, Vary: 'Accept-Encoding',
    'Cache-Control': /woff|glb|png|webp|jpeg/.test(f.type) ? 'public, max-age=604800' : 'no-cache',
  };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h).end(); return; }
  const enc = String(req.headers['accept-encoding'] || '');
  let body = f.body;
  if (f.br && enc.includes('br')) { body = f.br; h['Content-Encoding'] = 'br'; }
  else if (f.gz && enc.includes('gzip')) { body = f.gz; h['Content-Encoding'] = 'gzip'; }
  h['Content-Length'] = body.length;
  res.writeHead(200, h).end(req.method === 'HEAD' ? undefined : body);
}
