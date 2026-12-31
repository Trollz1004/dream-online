/** Where DreamForge keeps places and jobs: <home>/DreamForge, outside the repo. Nothing is ever overwritten. */
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import type { SavedPlace } from './place.ts';

export const HOME = process.env.DREAMFORGE_HOME || path.join(homedir(), 'DreamForge');
const PLACES = path.join(HOME, 'places');
const JOBS = path.join(HOME, 'jobs');
const ID = /^[a-z0-9][a-z0-9-]{0,70}$/;

export interface Job {
  id: string; state: 'waiting' | 'working' | 'done' | 'failed'; idea: string; placeId: string; baseVersion: number;
  createdAt: string; updatedAt: string; version?: number; error?: string;
}

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
function writeJson(file: string, value: unknown) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  const fd = openSync(tmp, 'w');
  try { writeFileSync(fd, typeof value === 'string' ? value : JSON.stringify(value, null, 2)); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, file);
}

export function versions(id: string): number[] {
  if (!ID.test(id) || !existsSync(path.join(PLACES, id))) return [];
  return readdirSync(path.join(PLACES, id)).map((f) => Number(/^v(\d+)\.json$/.exec(f)?.[1] || 0)).filter(Boolean).sort((a, b) => a - b);
}
export function loadPlace(id: string, version = 0): SavedPlace | null {
  const all = versions(id);
  const v = version || all[all.length - 1];
  return v && all.includes(v) ? readJson<SavedPlace>(path.join(PLACES, id, `v${v}.json`)) : null;
}
export function listPlaces() {
  if (!existsSync(PLACES)) return [];
  return readdirSync(PLACES).flatMap((id) => {
    try { const p = loadPlace(id); return p ? [{ id, name: p.place.name, version: p.version, savedAt: p.savedAt }] : []; } catch { return []; }
  }).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
export function newPlaceId(name: string) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'place';
  return `${base}-${randomBytes(3).toString('hex')}`;
}
export function savePlace(saved: SavedPlace, scenes: { day: string; night: string }) {
  if (!ID.test(saved.id)) throw new Error('Bad place id');
  const base = path.join(PLACES, saved.id, `v${saved.version}`);
  if (existsSync(`${base}.json`)) throw new Error('That version is already saved');
  writeJson(`${base}.day.scene.json`, scenes.day);
  writeJson(`${base}.night.scene.json`, scenes.night);
  writeJson(`${base}.json`, saved);
}

const jobFile = (id: string) => path.join(JOBS, `${id}.json`);
export function createJob(idea: string, placeId: string, baseVersion: number): Job {
  const now = new Date().toISOString();
  const job: Job = { id: `${now.replace(/\D/g, '').slice(0, 17)}-${randomBytes(3).toString('hex')}`, state: 'waiting', idea, placeId, baseVersion, createdAt: now, updatedAt: now };
  writeJson(jobFile(job.id), job);
  return job;
}
/** A damaged or empty job file counts as no job, so one bad file cannot stop the rest. */
export function loadJob(id: string): Job | null {
  if (!ID.test(id) || !existsSync(jobFile(id))) return null;
  try { const job = readJson<Job>(jobFile(id)); return job?.id === id && typeof job.idea === 'string' ? job : null; } catch { return null; }
}
export const updateJob = (job: Job, change: Partial<Job>) => { Object.assign(job, change, { updatedAt: new Date().toISOString() }); writeJson(jobFile(job.id), job); };
export const openJobs = (): Job[] => (existsSync(JOBS)
  ? readdirSync(JOBS).filter((f) => f.endsWith('.json')).sort().map((f) => loadJob(f.slice(0, -5))).filter((j): j is Job => j?.state === 'waiting' || j?.state === 'working')
  : []);

/**
 * One picker at a time. The lock holds a private word and is touched every few seconds;
 * one that has gone quiet was left behind. Process numbers are not used: Windows gives them out again.
 */
const QUIET_MS = 30_000;
const LOCK = path.join(HOME, 'picker.lock');
export async function takeLock(quietMs = QUIET_MS): Promise<{ held: () => boolean; release: () => void } | null> {
  mkdirSync(HOME, { recursive: true });
  const word = randomBytes(12).toString('hex');
  const claim = () => { try { writeFileSync(LOCK, word, { flag: 'wx' }); return true; } catch { return false; } };
  if (!claim()) {
    try {
      if (Date.now() - statSync(LOCK).mtimeMs < quietMs) return null;
      unlinkSync(LOCK);
    } catch { /* it went away by itself */ }
    if (!claim()) return null;
  }
  const held = () => { try { return readFileSync(LOCK, 'utf8') === word; } catch { return false; } };
  await new Promise((r) => setTimeout(r, 250)); // two that arrive together: the later claim wins
  if (!held()) return null;
  const beat = setInterval(() => { if (held()) { const now = new Date(); utimesSync(LOCK, now, now); } }, 5000);
  return { held, release: () => { clearInterval(beat); if (held()) unlinkSync(LOCK); } };
}
