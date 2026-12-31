import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const home = mkdtempSync(path.join(tmpdir(), 'dreamforge-test-'));
const envFile = path.join(home, 'admin-settings.txt');
process.env.DREAMFORGE_HOME = home;
process.env.DREAMFORGE_ADMIN_ENV = envFile;
const setPass = (v: string) => writeFileSync(envFile, `DREAMFORGE_ADMIN_USER=admin\r\nDREAMFORGE_ADMIN_PASSWORD=${v}\r\n`);
setPass('for-this-test');
const { dreamforgeAdmin, isAdminHere } = await import('../dreamforge-admin.ts');
const { dreamforgeStudio } = await import('../dreamforge-studio.ts');
const store = await import('../src/dreamforge/store.ts');
const { cleanPlace } = await import('../src/dreamforge/place.ts');

// The requests below are made up in memory. Nothing listens or connects.
const THIS_PC = '127.0.0.1';
const hostAt = (port: number) => `${THIS_PC}:${port}`;
const pageAt = (port: number) => `http://${hostAt(port)}`;
const OWN = hostAt(9180);

function ask(handler: Function, method: string, url: string, body: object = {}, headers: Record<string, string> = {}) {
  const res: any = { headers: {}, setHeader(k: string, v: string) { this.headers[k] = v; }, end(t: string) { this.body = JSON.parse(t); } };
  handler({ method, url, body, headers: { host: OWN, ...headers }, socket: { remoteAddress: THIS_PC } }, res, () => { res.statusCode = 0; });
  return res;
}
const login = (password: string, headers = {}) => ask(dreamforgeAdmin, 'POST', '/api/dreamforge/admin/login', { user: 'admin', password }, headers);
const withCookie = (cookie: string) => ({ headers: { host: OWN, cookie }, socket: { remoteAddress: THIS_PC } });

test('DreamForge admin: other pages are refused and cannot use up the tries', () => {
  for (const headers of [{ origin: 'https://elsewhere.example' }, { origin: pageAt(3060) }, { 'sec-fetch-site': 'cross-site' }]) {
    for (let i = 0; i < 10; i++) assert.equal(login('', headers).statusCode, 403);
  }
  assert.equal(login('for-this-test', { origin: pageAt(9180), 'sec-fetch-site': 'same-origin' }).statusCode, 200);
});

test('DreamForge admin: changing or emptying the password ends old sign-ins', () => {
  const cookie = login('for-this-test').headers['Set-Cookie'].split(';')[0];
  assert.equal(isAdminHere(withCookie(cookie)), true);
  setPass('changed'); assert.equal(isAdminHere(withCookie(cookie)), false);
  setPass(''); assert.equal(isAdminHere(withCookie(cookie)), false);
  setPass('for-this-test');
});

test('DreamForge studio: a signed-in browser cannot be used by another page', () => {
  const cookie = login('for-this-test').headers['Set-Cookie'].split(';')[0];
  assert.equal(ask(dreamforgeStudio, 'POST', '/api/dreamforge/studio/jobs', { idea: 'a mill' }, { cookie, origin: pageAt(3060) }).statusCode, 403);
  assert.equal(ask(dreamforgeStudio, 'GET', '/api/dreamforge/studio/places').statusCode, 401);
});

test('DreamForge store: damaged job files do not stop the good ones', () => {
  const job = store.createJob('a mill by a stream', '', 0);
  for (const [name, text] of [['aaa', ''], ['bbb', '{"id":'], ['ccc', 'null']]) writeFileSync(path.join(home, 'jobs', `${name}.json`), text);
  assert.deepEqual(store.openJobs().map((j) => j.id), [job.id]);
  assert.equal(store.loadJob('aaa'), null);
});

test('DreamForge store: one picker at a time, and a quiet lock is taken over', async () => {
  const first = await store.takeLock();
  assert.ok(first?.held());
  assert.equal(await store.takeLock(), null);
  const file = path.join(home, 'picker.lock');
  const old = new Date(Date.now() - 60_000);
  utimesSync(file, old, old);
  const [a, b] = await Promise.all([store.takeLock(), store.takeLock()]);
  assert.equal([a, b].filter(Boolean).length, 1);
  assert.equal(first!.held(), false);
  first!.release();
  assert.ok(existsSync(file), 'the old picker must not remove the new lock');
  (a ?? b)!.release();
  assert.equal(existsSync(file), false);
});

test('DreamForge place: far too much for the space is refused', () => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/dreamforge-place.json', import.meta.url), 'utf8')).place;
  const many = Array.from({ length: 40 }, (_, i) => ({ ...raw.landmarks[0], id: `t${i}`, name: `Tower ${i}`, kind: 'arena', size: 'large', x: (i % 7) * 10 - 30, z: Math.floor(i / 7) * 10 - 30 }));
  assert.throws(() => cleanPlace({ ...raw, landmarks: many }), /Too much for the space/);
  assert.doesNotThrow(() => cleanPlace(raw));
});
