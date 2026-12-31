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

/** Each sign-in remembers which username and password it was made with. */
const sessions = new Map<string, { until: number; print: string }>();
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

const printOf = (s: { user: string; password: string }) => createHash('sha256').update(JSON.stringify([s.user, s.password])).digest('hex');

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
export function isAdminHere(req: any) {
  const session = sessions.get(cookieToken(req));
  if (!session || !onThisPc(req) || session.until <= Date.now()) return false;
  const now = readSettings();
  return Boolean(now.password) && session.print === printOf(now); // a changed or emptied password ends it
}

/** False when another website, or a page on another port, is trying to act for the person. */
export function fromOwnPage(req: any) {
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  return (!origin || origin === `http://${req.headers.host}`) && (!site || site === 'same-origin' || site === 'none');
}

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
  if (req.method !== 'GET' && !fromOwnPage(req)) return send(403, { ok: false, error: 'Open DreamForge itself to do that' });
  const route = `${req.method} ${url.slice(BASE.length)}`;
  const now = Date.now();
  const token = cookieToken(req);

  if (route === 'GET /session') return send(200, { ok: true, admin: isAdminHere(req) });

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
    for (const [t, s] of sessions) if (s.until <= now) sessions.delete(t);
    const fresh = randomBytes(32).toString('hex');
    sessions.set(fresh, { until: now + SESSION_MS, print: printOf(want) });
    return send(200, { ok: true, admin: true }, `${fresh}; Max-Age=${SESSION_MS / 1000}`);
  }

  return send(404, { ok: false, error: 'Not found' });
}
