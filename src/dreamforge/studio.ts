/** DreamForge Place Studio page: describe a place, wait for Claude's design, look at it, shape it. */
import { type SavedPlace, OLD_NIGHT } from './place.ts';
import { type Look, PlaceView } from './view.ts';

const API = '/api/dreamforge/studio';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const trouble = (text: string) => { $('trouble').textContent = text; $('trouble').hidden = !text; };
let view: PlaceView | null = null;
try { view = new PlaceView($('view') as HTMLCanvasElement, $('tags'), trouble); } catch { trouble('This browser cannot show 3D. The place is still saved, and its words are on the right.'); }
let current: SavedPlace | null = null;
let mode: Look = 'day';
let busy = false;

async function call(path: string, body?: object) {
  const r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { signedOut(); throw new Error('Sign in as admin on the DreamForge page first'); }
  if (!r.ok) throw new Error(j.error || 'DreamForge did not answer');
  return j;
}
function status(text: string, bad = false) { $('status').textContent = text; $('status').className = bad ? 'bad' : ''; }
function setBusy(on: boolean) {
  busy = on;
  document.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('#go,#choices button,#saved,#version').forEach((b) => { b.disabled = on; });
}
function signedOut() {
  $('empty').hidden = false;
  $('empty-title').textContent = 'Sign in first.';
  $('empty-text').textContent = 'Go back to DreamForge, press Admin and sign in, then open this page again.';
  ($('go') as HTMLButtonElement).disabled = true;
}

function setMode(next: Look) {
  mode = next;
  for (const b of ['day', 'dusk', 'night'] as const) $(b).setAttribute('aria-pressed', String(mode === b));
  if (current) { $('mood').textContent = mode === 'day' ? current.place.dayMood : mode === 'dusk' ? OLD_NIGHT : current.place.nightMood; people(); void view?.sweep(mode); }
}
function people() {
  $('people').replaceChildren(...current!.place.people.map((p) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = p.name;
    li.append(b, `${mode === 'day' ? p.dayJob : p.nightJob} “${p.line}”`);
    return li;
  }));
}

async function open(id: string, version = 0) {
  if (!id) {
    current = null;
    $('empty').hidden = false; $('result').hidden = true; $('more').hidden = true; $('mood').textContent = '';
    $('idea-label').textContent = 'What is this place like?'; $('go').textContent = 'Design it';
    history.replaceState(null, '', location.pathname);
    return;
  }
  const { saved, versions } = await call(`/places/${encodeURIComponent(id)}${version ? `?v=${version}` : ''}`) as { saved: SavedPlace; versions: number[] };
  const samePlace = current?.id === saved.id;
  current = saved;
  $('empty').hidden = true; $('result').hidden = false; $('more').hidden = false;
  $('name').textContent = saved.place.name;
  $('say').textContent = saved.talk[saved.talk.length - 1]?.said || '';
  $('question').textContent = saved.question;
  $('choices').replaceChildren(...saved.choices.map((c) => {
    const b = document.createElement('button'); b.textContent = c;
    b.onclick = () => void send(`${saved.question} ${c}`);
    return b;
  }));
  $('story').textContent = saved.place.story;
  $('mood').textContent = mode === 'day' ? saved.place.dayMood : mode === 'dusk' ? OLD_NIGHT : saved.place.nightMood;
  people();
  $('version').replaceChildren(...[...versions].reverse().map((v) => new Option(`Version ${v}`, String(v), false, v === saved.version)));
  $('idea-label').textContent = 'Or tell Claude what to change'; $('go').textContent = 'Change it';
  ($('saved') as HTMLSelectElement).value = saved.id;
  history.replaceState(null, '', `${location.pathname}?place=${encodeURIComponent(saved.id)}`);
  await view?.show(saved.place, mode, samePlace);
}
async function refreshList() {
  const { places, job } = await call('/places');
  $('saved').replaceChildren(new Option('New place', ''), ...places.map((p: { id: string; name: string }) => new Option(p.name, p.id)));
  if (current) ($('saved') as HTMLSelectElement).value = current.id;
  return job;
}

async function follow(jobId: string, startedAt: string) {
  setBusy(true);
  const start = Date.parse(startedAt);
  let misses = 0;
  try {
    for (;;) {
      let job;
      try { ({ job } = await call(`/jobs/${jobId}`)); misses = 0; } catch (e) { if (++misses > 5) throw e; }
      if (job?.state === 'done') {
        await refreshList(); await open(job.placeId);
        // Keep anything typed while Claude was working.
        const box = $('idea') as HTMLTextAreaElement;
        if (box.value.trim() === String(job.idea).trim()) box.value = '';
        status('Saved on this PC.');
        return;
      }
      if (job?.state === 'failed') throw new Error(`${job.error}. Nothing was changed.`);
      const s = Math.max(0, Math.round((Date.now() - start) / 1000));
      status(s > 330 ? 'This is taking too long. Refresh the page to try again.' : `Claude is designing. ${s} seconds.`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  } catch (e) { status((e as Error).message, true); } finally { setBusy(false); }
}
async function send(idea: string) {
  if (busy) return;
  if (idea.trim().length < 3) { status('Type a few words about the place first.', true); $('idea').focus(); return; }
  setBusy(true);
  try {
    const { job } = await call('/jobs', { idea, placeId: current?.id || '', version: current?.version || 0 });
    await follow(job.id, job.createdAt);
  } catch (e) { status((e as Error).message, true); setBusy(false); }
}

$('go').onclick = () => void send(($('idea') as HTMLTextAreaElement).value);
for (const b of ['day', 'dusk', 'night'] as const) $(b).onclick = () => setMode(b);
$('in').onclick = () => view?.move(0, 0, 0.85);
$('out').onclick = () => view?.move(0, 0, 1.18);
$('saved').onchange = () => open(($('saved') as HTMLSelectElement).value).then(() => status(''), (e) => status(e.message, true));
$('version').onchange = () => open(current!.id, Number(($('version') as HTMLSelectElement).value)).catch((e) => status(e.message, true));

(async () => {
  try {
    const job = await refreshList();
    const wanted = new URLSearchParams(location.search).get('place') || '';
    if (wanted) await open(wanted);
    let idea: string | null = null;
    try { idea = sessionStorage.getItem('df-idea'); sessionStorage.removeItem('df-idea'); } catch { /* storage blocked */ }
    if (job) await follow(job.id, job.createdAt);
    else if (idea) { ($('idea') as HTMLTextAreaElement).value = idea; await send(idea); }
  } catch (e) { status((e as Error).message, true); }
})();
