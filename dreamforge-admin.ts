/**
 * DreamForge admin sign-in, checked on this PC and never in the page.
 * The password lives outside the repo, in <home>/.dreamforge/admin.env, and is
 * read again at each sign-in, so changing it needs no restart.
 * Answers only requests made on this PC itself. No file or no password: sign-in stays off.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const ENV_FILE = process.env.DREAMFORGE_ADMIN_ENV || path.join(homedir(), '.dreamforge', 'admin.env');
const BASE = '/api/dreamforge/admin';
const COOKIE = 'df_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_FAILS = 8;
const LOCK_MS = 60 * 1000;

const sessions = new Map<string, number>();
let fails = 0;
let lockedUntil = 0;

function readSettings() {
  try {
    const out: Record<string, string> = {};
    for (const line of readFileSync(ENV_FILE, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
      const m = /^\s*(DREAMFORGE_ADMIN_(?:USER|PASSWORD))\s*=\s*(.*?)\s*$/.exec(line);
      if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
    }
    return { user: out.DREAMFORGE_ADMIN_USER || 'admin', password: out.DREAMFORGE_ADMIN_PASSWORD || '' };
  } catch {
    return { user: 'admin', password: '' };
  }
}

const same = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

function onThisPc(req: any) {
  const from = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  return (from === '127.0.0.1' || from === '::1') && ['127.0.0.1', 'localhost', '[::1]'].includes(host);
}

function cookieToken(req: any) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(String(req.headers.cookie || ''));
  return m ? m[1] : '';
}

/** True when this request comes from this PC and carries a live admin sign-in. */
export const isAdminHere = (req: any) => onThisPc(req) && (sessions.get(cookieToken(req)) || 0) > Date.now();

export function dreamforgeAdmin(req: any, res: any, next: () => void) {
  const url = String(req.originalUrl || req.url || '').split('?')[0];
  if (url !== BASE && !url.startsWith(`${BASE}/`)) return next();

  const send = (code: number, body: object, cookie?: string) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (cookie) res.setHeader('Set-Cookie', `${COOKIE}=${cookie}; Path=/api/dreamforge; HttpOnly; SameSite=Strict`);
    res.end(JSON.stringify(body));
  };

  if (!onThisPc(req)) return send(403, { ok: false, error: 'Admin works only on this PC' });
  const route = `${req.method} ${url.slice(BASE.length)}`;
  const now = Date.now();
  const token = cookieToken(req);

  if (route === 'GET /session') return send(200, { ok: true, admin: (sessions.get(token) || 0) > now });

  if (route === 'POST /logout') {
    sessions.delete(token);
    return send(200, { ok: true }, '; Max-Age=0');
  }

  if (route === 'POST /login') {
    if (now < lockedUntil) return send(429, { ok: false, error: 'Too many tries. Wait a minute.' });
    const want = readSettings();
    if (!want.password) return send(503, { ok: false, error: 'No admin password is set on this PC' });
    const user = String(req.body?.user || '').trim();
    const password = String(req.body?.password || '').trim();
    const good = same(user, want.user) && same(password, want.password);
    if (!good) {
      if (++fails >= MAX_FAILS) { fails = 0; lockedUntil = now + LOCK_MS; }
      return send(401, { ok: false, error: 'Wrong username or password' });
    }
    fails = 0;
    for (const [t, until] of sessions) if (until <= now) sessions.delete(t);
    const fresh = randomBytes(32).toString('hex');
    sessions.set(fresh, now + SESSION_MS);
    return send(200, { ok: true, admin: true }, `${fresh}; Max-Age=${SESSION_MS / 1000}`);
  }

  return send(404, { ok: false, error: 'Not found' });
}
