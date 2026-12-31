/**
 * DreamForge job picker. Takes waiting job files one at a time, hands each to the
 * Claude Code program installed on this PC, checks the answer and saves the place.
 *
 * Claude Code runs unmodified and uses its own sign-in. This file never reads,
 * holds or passes a key: the child gets a short list of plain Windows settings only.
 * Claude gets no tools here, so it can only answer with a design.
 */
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import path from 'node:path';
import { serializeScene, parseScene } from '../engine/contracts/scene-format.ts';
import { ANSWER_SCHEMA, HALF, cleanPlace, hasPurple, sceneObjects } from './place.ts';
import { HOME, type Job, loadPlace, lockFile, newPlaceId, openJobs, savePlace, updateJob, versions } from './store.ts';

const TIME_LIMIT_MS = 5 * 60 * 1000;

const RULES = `You are Claude, designing places for the game DREAM Online together with its founder, Josh.
He describes a place in his own words. You design it, say what you did, and ask one good question so you can shape it further with him.

THE WORLD (from docs/gdd in the game's repo; these rules win over any request except a clear new wish from Josh)
- One world, dreamed twice. Every spot exists by day and by night at the same coordinates, with the same people. Only the dressing changes.
- Day Dreams: the old world. Dry open country, ruined stone cottages with slate roofs, half-fallen dry-stone walls, rutted cart tracks, bare trees, red-brown brush, low golden sun, long shadows, blue-grey mist, one far mountain. Nothing modern of any kind by day.
- Nightfall: the same spot is a rain-wet neon city. Lit towers, signs, wet asphalt, street lamps.
- People keep their job across the change: a fruit-stand merchant by day is behind a convenience-store counter at night. A boss field by day is a floodlit arena, park or parking lot at night.
- One seamless world: no portals, teleporters, fast travel or instances.
- Danger rises at night. Haven and the Moon Gate are the safe places.
- Family-safe, 13 and up. No gore, nothing sexual, no gambling, no real-money talk.
- Everything is original: never use a name, character or place from another game, book, film or company. The people of the game never mention real companies, AI or the game itself.
- Never write about the end of the game's story, who the villain is, or Sup@'s past. If asked, leave it out.
- Use new names for people. Do not reuse the game's named characters unless Josh names one.
- No purple, violet or similar colours anywhere, in any words. Use gold, ochre, rust, stone grey, blue-grey, teal, red, green, amber or white.

THE MAP
- ${HALF * 2} by ${HALF * 2} metres. x runs west (-${HALF}) to east (${HALF}). z runs north (-${HALF}) to south (${HALF}). The far mountain is north. Stay 3 metres inside the edge.
- spawn is where the player arrives: usually in the south, on the road, with a clear view of the main landmark to the north.
- road is 3 to 8 points in walking order through the place. Do not run it through landmarks.
- hills: 0 to 3 smooth rises, radius 10 to 28 and height 2 to 10 metres. The top third is flat, so something can stand there. Use one when he asks for a hill, ridge or high ground, and put the landmark at its centre. Keep ponds and the arena off hills.
- landmarks: 10 to 22 of them. One clear centrepiece, a few supporting pieces, and small things that make it lived-in. Group them the way a real place grows, never in a grid or a ring.
- kind is the shape used for it. Footprint radius in metres at medium size: cottage 5, ruin_wall 3, arch 3, tower 5, tree 2.5, stall 2.5, well 2, pond 7, fire 1.5, statue 1.5, cart 2, rocks 2, arena 11. Leave walking room between them.
- By night each kind becomes its city twin: cottage a shop building, ruin_wall a low concrete wall with a light strip, arch a neon gateway, tower a skyscraper, stall a lit kiosk, well a fountain, fire a street lamp, cart a parked van, rocks street barriers, arena a floodlit court. tree, pond and statue stay, lit by the city.
- turn is degrees; 0 faces south, toward the arriving player.
- day and night: one short sentence each on what the player sees there.
- people: 1 to 4. Place each beside the landmark where they work. line is one thing they say, in the game's world, dry or warm, never a speech.
- glow is the main colour of the night lights.

HOW YOU TALK
- say: two short plain sentences to Josh about what you made and why. He is losing his sight, so make every word count. No praise, no filler.
- question: one short question about the place that would really change it.
- choices: exactly three short answers to that question, each under eight words, each a real direction.
- story: three or four sentences a player could hear about this place.
When he asks for a change, keep everything he did not mention, including ids and positions, and change only what his words call for.`;

/** Only what a Windows program needs to start. No keys, no settings from whoever started us. */
const PLAIN = /^(systemroot|systemdrive|windir|comspec|path|pathext|temp|tmp|userprofile|homedrive|homepath|appdata|localappdata|username|programdata|programfiles|number_of_processors|os|home|user|lang|shell)$/i;

function claudeProgram() {
  return process.platform === 'win32'
    ? path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
    : 'claude';
}

function askClaude(prompt: string): Promise<any> {
  const cwd = path.join(HOME, 'work');
  mkdirSync(cwd, { recursive: true });
  return new Promise((resolve, reject) => {
    const child = spawn(claudeProgram(), [
      '-p', '--model', 'sonnet', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '',
      '--no-session-persistence', '--system-prompt', RULES, '--json-schema', JSON.stringify(ANSWER_SCHEMA),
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
    ? `Here is the place as it stands:\n${JSON.stringify(base.place)}\n\nWhat we said so far:\n${base.talk.slice(-6).map((t) => `Josh: ${t.asked}\nYou: ${t.said}`).join('\n')}\nYour last question: ${base.question}\n\nJosh now says:\n${job.idea}`
    : `Design a new place. Josh describes it like this:\n${job.idea}`;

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

/** One picker at a time. A lock left by a picker that is gone is taken over. */
function takeLock(): boolean {
  const file = lockFile();
  for (let i = 0; i < 2; i++) {
    try { const fd = openSync(file, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); return true; } catch { /* held */ }
    try {
      const pid = Number(readFileSync(file, 'utf8'));
      try { if (pid) { process.kill(pid, 0); return false; } } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EPERM') return false; }
      unlinkSync(file);
    } catch { return false; }
  }
  return false;
}

if (takeLock()) {
  try {
    for (let job = openJobs()[0]; job; job = openJobs()[0]) {
      try { await runJob(job); } catch (e) { updateJob(job, { state: 'failed', error: (e as Error).message }); }
    }
  } finally { try { unlinkSync(lockFile()); } catch { /* already gone */ } }
}
