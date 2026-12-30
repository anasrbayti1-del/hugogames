import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const kdf = promisify(scrypt), P = { N: 2 ** 15, r: 8, p: 2, maxmem: 96 * 1024 * 1024 };

export const token = (n = 32) => randomBytes(n).toString('base64url');
export const sha = (s) => createHash('sha256').update(s).digest('base64url');
export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return salt.toString('base64') + '.' + (await kdf(pw.normalize('NFKC'), salt, 32, P)).toString('base64');
}
export async function checkPassword(pw, stored) {
  const [s, h] = stored.split('.'), want = Buffer.from(h, 'base64');
  return timingSafeEqual(await kdf(pw.normalize('NFKC'), Buffer.from(s, 'base64'), 32, P), want);
}
// Ohne leicht verwechselbare Zeichen
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const code = (n) => Array.from({ length: n }, () => ABC[randomInt(ABC.length)]).join('');
export const longCode = () => [code(5), code(5), code(5), code(5)].join('-');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
