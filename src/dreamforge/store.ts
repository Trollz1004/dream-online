/** Where DreamForge keeps places and jobs: <home>/DreamForge, outside the repo. Nothing is ever overwritten. */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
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
  writeFileSync(tmp, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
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
export const loadJob = (id: string): Job | null => (ID.test(id) && existsSync(jobFile(id)) ? readJson<Job>(jobFile(id)) : null);
export const updateJob = (job: Job, change: Partial<Job>) => { Object.assign(job, change, { updatedAt: new Date().toISOString() }); writeJson(jobFile(job.id), job); };
export const openJobs = (): Job[] => (existsSync(JOBS)
  ? readdirSync(JOBS).filter((f) => f.endsWith('.json')).sort().map((f) => readJson<Job>(path.join(JOBS, f))).filter((j) => j.state === 'waiting' || j.state === 'working')
  : []);
export const lockFile = () => { mkdirSync(HOME, { recursive: true }); return path.join(HOME, 'picker.lock'); };
