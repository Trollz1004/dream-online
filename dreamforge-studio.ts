/**
 * DreamForge Place Studio, local side: saves job files, starts the picker and hands out saved places.
 * Admin only, this PC only. It holds no sign-in of any kind; see src/dreamforge/picker.ts.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fromOwnPage, isAdminHere } from './dreamforge-admin.ts';
import { createJob, listPlaces, loadJob, loadPlace, openJobs, versions } from './src/dreamforge/store.ts';

const BASE = '/api/dreamforge/studio';

function startPicker() {
  const root = process.cwd();
  const child = spawn(process.execPath, ['--import', 'tsx', path.join(root, 'src', 'dreamforge', 'picker.ts')], { cwd: root, detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => {});
  child.unref();
}

export function dreamforgeStudio(req: any, res: any, next: () => void) {
  const url = new URL(String(req.originalUrl || req.url || ''), 'http://local');
  if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) return next();
  const send = (code: number, body: object) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  if (!isAdminHere(req)) return send(401, { error: 'Sign in as admin first' });
  if (req.method !== 'GET' && !fromOwnPage(req)) return send(403, { error: 'Open DreamForge itself to do that' });
  const [what, id] = url.pathname.slice(BASE.length + 1).split('/');
  try {
    if (req.method === 'GET' && what === 'places' && !id) {
      const open = openJobs();
      if (open.length) startPicker(); // picks up anything left waiting; does nothing if one is running
      return send(200, { places: listPlaces(), job: open[0] || null });
    }
    if (req.method === 'GET' && what === 'places') {
      const saved = loadPlace(id, Number(url.searchParams.get('v')) || 0);
      return saved ? send(200, { saved, versions: versions(id) }) : send(404, { error: 'That place is not saved here' });
    }
    if (req.method === 'GET' && what === 'jobs' && id) {
      const job = loadJob(id);
      if (job?.state === 'waiting' && Date.now() - Date.parse(job.createdAt) > 5000) startPicker(); // nobody picked it up yet
      return job ? send(200, { job }) : send(404, { error: 'No such job' });
    }
    if (req.method === 'POST' && what === 'jobs') {
      const idea = String(req.body?.idea || '').trim().slice(0, 2000);
      const placeId = String(req.body?.placeId || '');
      const version = Number(req.body?.version) || 0;
      if (idea.length < 3) return send(400, { error: 'Describe the place first' });
      if (placeId && !loadPlace(placeId, version)) return send(404, { error: 'That place is not saved here' });
      if (openJobs().length) return send(409, { error: 'Claude is still on the last one' });
      const job = createJob(idea, placeId, version);
      startPicker();
      return send(202, { job });
    }
  } catch {
    return send(500, { error: 'A saved file could not be read' });
  }
  return send(404, { error: 'Not found' });
}
