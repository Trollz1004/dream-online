/**
 * DreamForge job picker. Takes waiting job files one at a time, hands each to the
 * Claude Code program installed on this PC, checks the answer and saves the place.
 *
 * Claude Code runs unmodified and uses its own sign-in. This file never reads,
 * holds or passes a key: the child gets a short list of plain Windows settings only.
 * Claude gets no tools here, so it can only answer with a design.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { serializeScene, parseScene } from '../engine/contracts/scene-format.ts';
import { DESIGNER } from './house-settings.ts';
import { ANSWER_SCHEMA, cleanPlace, hasPurple, sceneObjects } from './place.ts';
import { HOME, type Job, loadPlace, newPlaceId, openJobs, savePlace, takeLock, updateJob, versions } from './store.ts';

const TIME_LIMIT_MS = 5 * 60 * 1000;

/** Only what a Windows program needs to start. No keys, no settings from whoever started us. */
const PLAIN = /^(systemroot|systemdrive|windir|comspec|path|pathext|temp|tmp|userprofile|homedrive|homepath|appdata|localappdata|username|programdata|programfiles|number_of_processors|os|home|user|lang|shell)$/i;

function askClaude(prompt: string): Promise<any> {
  const cwd = path.join(HOME, 'work');
  mkdirSync(cwd, { recursive: true });
  return new Promise((resolve, reject) => {
    const child = spawn(DESIGNER.program(), [
      '-p', '--model', DESIGNER.model, '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '',
      '--no-session-persistence', '--system-prompt', DESIGNER.rules, '--json-schema', JSON.stringify(ANSWER_SCHEMA),
    ], { cwd, windowsHide: true, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => PLAIN.test(k))) as NodeJS.ProcessEnv });
    let out = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('Claude took longer than five minutes')); }, TIME_LIMIT_MS);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.resume();
    child.on('error', () => { clearTimeout(timer); reject(new Error('Claude Code could not be started on this PC')); });
    child.on('close', () => {
      clearTimeout(timer);
      let answer: any;
      try { answer = JSON.parse(out); } catch { return reject(new Error('Claude Code gave no readable answer')); }
      if (answer.is_error || !answer.structured_output) {
        const why = String(answer.result || '');
        return reject(new Error(/limit/i.test(why) ? 'Your Claude limit is used up for now' : /log ?in|auth|401/i.test(why) ? 'Claude Code needs you to sign in again' : 'Claude could not finish this design'));
      }
      resolve(answer.structured_output);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
  });
}

async function runJob(job: Job) {
  updateJob(job, { state: 'working' });
  const base = job.placeId ? loadPlace(job.placeId, job.baseVersion) : null;
  if (job.placeId && !base) throw new Error('The saved place could not be opened');
  let prompt = base
    ? `Here is the place as it stands:\n${JSON.stringify(base.place)}\n\nWhat we said so far:\n${base.talk.slice(-6).map((t) => `${DESIGNER.person}: ${t.asked}\nYou: ${t.said}`).join('\n')}\nYour last question: ${base.question}\n\n${DESIGNER.person} now says:\n${job.idea}`
    : `Design a new place. ${DESIGNER.person} describes it like this:\n${job.idea}`;

  let answer: any, place: ReturnType<typeof cleanPlace> | undefined, wrong = '';
  for (let attempt = 0; attempt < 2 && !place; attempt++) {
    answer = await askClaude(wrong ? `${prompt}\n\nYour last try was refused: ${wrong}. Fix that.` : prompt);
    try {
      const tidy = cleanPlace(answer.place);
      if (hasPurple(answer)) throw new Error('it used purple or a shade of it');
      place = tidy;
    } catch (e) { wrong = (e as Error).message; }
  }
  if (!place) throw new Error(`The design was refused twice: ${wrong}`);

  const id = base ? base.id : newPlaceId(place.name);
  const all = versions(id);
  const version = (all[all.length - 1] || 0) + 1;
  const scene = (mode: 'day' | 'night') => {
    const json = serializeScene(`${id}-v${version}-${mode}`, place!.name, mode, sceneObjects(place!, mode));
    parseScene(json); // the game's own reader must accept it
    return json;
  };
  const say = String(answer.say || '').trim().slice(0, 500);
  savePlace({
    id, version, savedAt: new Date().toISOString(), place, talk: [...(base?.talk || []), { asked: job.idea, said: say }],
    question: String(answer.question || '').trim().slice(0, 200),
    choices: (Array.isArray(answer.choices) ? answer.choices : []).map((c: unknown) => String(c).trim().slice(0, 80)).filter(Boolean).slice(0, 3),
  }, { day: scene('day'), night: scene('night') });
  updateJob(job, { state: 'done', placeId: id, version });
}

const lock = await takeLock();
if (lock) {
  try {
    for (let job = openJobs()[0]; job && lock.held(); job = openJobs()[0]) {
      try { await runJob(job); } catch (e) { updateJob(job, { state: 'failed', error: (e as Error).message }); }
    }
  } finally { lock.release(); }
}
