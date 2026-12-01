import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The backend folder (this service is self-contained: its .env, data and tools live here). */
const SERVICE_DIR = resolve(import.meta.dirname, '..');
const envPath = resolve(SERVICE_DIR, '.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);

/** Local data: the SQLite database and the generated secret. Git-ignored. */
export const DATA_DIR = process.env.DATA_DIR || resolve(import.meta.dirname, '../.data');
mkdirSync(DATA_DIR, { recursive: true });

const read = (name: string) => process.env[name]?.trim() || undefined;

/**
 * 32-byte key that encrypts users' API keys at rest. From APP_SECRET, or generated once
 * and stored in .data/app-secret. Losing it makes saved API keys unreadable (users re-enter them).
 */
function loadSecret(): Buffer {
  const fromEnv = read('APP_SECRET');
  if (fromEnv) {
    const buf = Buffer.from(fromEnv, 'base64');
    if (buf.length < 32) throw new Error('APP_SECRET must be at least 32 bytes, base64-encoded.');
    return buf.subarray(0, 32);
  }
  const file = resolve(DATA_DIR, 'app-secret');
  if (existsSync(file)) return Buffer.from(readFileSync(file, 'utf8').trim(), 'base64');
  const secret = randomBytes(32);
  writeFileSync(file, secret.toString('base64'), { mode: 0o600 });
  console.warn(`[config] No APP_SECRET set; generated one in ${file}. Keep this file.`);
  return secret;
}

/** Same default as the ai-service, so both work out of the box in development. */
const DEV_TOKEN = 'postulo-dev-token';

/**
 * Shared secret with the ai-service (sent as X-Internal-Token): set the SAME AI_SERVICE_TOKEN in
 * backend/.env and ai-service/.env. In development a default is used; in production it is required.
 */
function loadInternalToken(): string {
  const fromEnv = read('AI_SERVICE_TOKEN');
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AI_SERVICE_TOKEN must be set in production (same value in the ai-service).');
  }
  return DEV_TOKEN;
}

export const config = {
  port: Number(read('BACKEND_PORT') ?? read('PORT') ?? read('API_PORT') ?? 4000),
  /** 127.0.0.1 locally; '::' on a host like Railway (all interfaces, IPv4 + IPv6). */
  host: read('HOST') ?? '127.0.0.1',
  isProduction: process.env.NODE_ENV === 'production',
  dbPath: resolve(DATA_DIR, 'postulo.db'),
  secret: loadSecret(),
  sessionDays: 30,
  version: '0.4.0',
  aiServiceUrl: (read('AI_SERVICE_URL') ?? `http://127.0.0.1:${read('AI_SERVICE_PORT') ?? 8000}`).replace(/\/$/, ''),
  internalToken: loadInternalToken(),
  /** Explicit LaTeX engine path; otherwise backend/tools/tectonic or PATH is searched (see modules/latex). */
  latexEngine: read('LATEX_ENGINE'),
  toolsDir: resolve(SERVICE_DIR, 'tools'),
  /** Public address of the web app, used in the calendar feed link. */
  appUrl: (read('APP_URL') ?? `http://localhost:${read('FRONTEND_PORT') ?? 5173}`).replace(/\/$/, ''),
} as const;
