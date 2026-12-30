import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(resolve(ROOT, '.env'))) process.loadEnvFile(resolve(ROOT, '.env'));

const env = process.env;
const origin = (env.PUBLIC_ORIGIN || env.RENDER_EXTERNAL_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, '');

export const config = {
  port: Number(env.PORT || 3000),
  host: env.HOST || '0.0.0.0',
  origin,
  secureCookies: origin.startsWith('https://'),
  dataDir: resolve(ROOT, env.DATA_DIR || './data'),
  trustProxy: env.TRUST_PROXY === '1',
  // Nur für automatische Tests: schaltet Ratenbegrenzungen ab.
  disableRateLimits: env.NODE_ENV === 'test',
  sessionDays: 30,
  maxSchematicBytes: 4 * 1024 * 1024,
  operator: {
    name: env.OPERATOR_NAME || '',
    street: env.OPERATOR_STREET || '',
    city: env.OPERATOR_CITY || '',
    country: env.OPERATOR_COUNTRY || '',
    email: env.OPERATOR_EMAIL || '',
    phone: env.OPERATOR_PHONE || '',
    hosting: env.HOSTING_PROVIDER || '',
  },
};
