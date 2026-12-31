/** The DreamForge front page: one line, one blow, one place. Honest about what is AI, what is rules and what is not built. */
import { DREAMFORGE_MODES, dreamforgeState } from '../engine/combat/skill-vfx.ts';
import { type Place, cleanPlace, OLD_NIGHT } from './place.ts';
import { placeFromLine, wordsKnown } from './rules-maker.ts';
import { type Look, PlaceView } from './view.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const LINES = ['A quarry town under a ruined tower, with a night market', 'A frozen castle in the mountains', 'A harbour with a lighthouse and too many boats', 'A desert bazaar beside an oasis', 'A forest temple nobody visits', 'A dragon’s forge under a volcano', 'A mill town on a river, with an old bridge', 'A farm with a windmill and an orchard', 'A bandit camp in the marsh'];
let view: PlaceView | null = null;
let place: Place | null = null;
let admin = false, busy = false;

const status = (t: string) => { $('status').textContent = t; };
try {
  view = new PlaceView($('stage') as HTMLCanvasElement, $('tags'), status);
  view.drift = true;
  const fit = () => { const wide = innerWidth > 900; view!.aside = wide ? { x: 0.17, y: 0.05 } : { x: 0, y: -0.2 }; view!.maxLabels = wide ? 9 : 5; view!.topBar = 90; };
  fit(); addEventListener('resize', fit);
  view.clearOf = () => ($('made').hidden ? null : $('made').getBoundingClientRect());
  void view.wait();
} catch { status('This browser cannot show 3D, so the forge stays cold here.'); }

function setCalm(on: boolean) {
  $('calm').setAttribute('aria-pressed', String(on));
  if (view) view.calm = on;
  try { localStorage.setItem('df-calm', on ? '1' : '0'); } catch { /* private window */ }
}
let saved: string | null = null;
try { saved = localStorage.getItem('df-calm'); } catch { /* storage blocked: follow the computer's setting */ }
setCalm(saved ? saved === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches);
$('calm').onclick = () => setCalm($('calm').getAttribute('aria-pressed') !== 'true');

let oldPlace = false; // its night words were written for an old world, not a neon one
function showMode(mode: Look) {
  for (const b of ['day', 'dusk', 'night'] as const) $(b).setAttribute('aria-pressed', String(mode === b));
  if (place) $('mood').textContent = mode === 'day' ? place.dayMood : mode === 'dusk' && !oldPlace ? OLD_NIGHT : place.nightMood;
}
for (const b of ['day', 'dusk', 'night'] as const) $(b).onclick = () => { showMode(b); void view?.sweep(b); };

async function raise(next: Place, by: string, id = '', oldWorld = false) {
  if (!view) return;
  busy = true; place = next; oldPlace = oldWorld; status('');
  $('ask').hidden = true; $('made').hidden = true; document.body.classList.add('made');
  try { await view.forge(next, oldWorld ? 'dusk' : 'night'); } catch (e) {
    console.error(e);
    busy = false; home();
    status(id ? 'The forge slipped and could not draw it. Your place is saved: open it from the Build a place page.' : 'The forge slipped and nothing was made. Strike again, or try another line.');
    return;
  }
  $('night').hidden = oldWorld;
  $('by').textContent = by; $('name').textContent = next.name; showMode('day');
  const shape = $<HTMLAnchorElement>('shape'); shape.hidden = !id; if (id) shape.href = `./place.html?place=${encodeURIComponent(id)}`;
  $('made').hidden = false; busy = false;
  $('name').focus({ preventScroll: true });
}
function home() {
  document.body.classList.remove('made'); $('made').hidden = true; $('ask').hidden = false;
  place = null; view?.wait().catch(() => {}); $('line').focus();
}
$('again').onclick = () => { if (!busy) home(); };

const API = '/api/dreamforge';
async function call(path: string, body?: object) {
  const r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'DreamForge did not answer');
  return j;
}
async function withClaude(line: string) {
  busy = true; $<HTMLButtonElement>('strike').disabled = true;
  try {
    let { job } = await call('/studio/jobs', { idea: line });
    const start = Date.now();
    while (job.state === 'waiting' || job.state === 'working') {
      const s = Math.round((Date.now() - start) / 1000);
      status(`Claude is designing it. ${s} seconds.`);
      if (s > 330) throw new Error('This is taking too long. Open your saved places to check on it');
      await new Promise((r) => setTimeout(r, 1500));
      ({ job } = await call(`/studio/jobs/${job.id}`));
    }
    if (job.state === 'failed') throw new Error(job.error);
    const { saved: done } = await call(`/studio/places/${job.placeId}`);
    await raise(done.place, 'Designed by Claude, and saved on this PC', done.id);
  } catch (e) { status(`${(e as Error).message}.`); } finally { busy = false; $<HTMLButtonElement>('strike').disabled = false; }
}
$('anvil').onsubmit = (e) => {
  e.preventDefault();
  const line = $<HTMLInputElement>('line').value.trim();
  if (busy) return;
  if (line.length < 3) { status('Type a few words first.'); $('line').focus(); return; }
  if (admin) void withClaude(line); else {
    const knew = wordsKnown(line);
    void raise(placeFromLine(line), knew.length ? `Built by rules, not AI, from: ${knew.slice(0, 6).join(', ')}` : 'I don’t know any of those words yet, so this is an ordinary village. Try snow, desert, castle, river or harbour');
  }
};
$('dice').onclick = () => { const i = $<HTMLInputElement>('line'); i.value = LINES[(LINES.indexOf(i.value) + 1) % LINES.length]; i.focus(); };
$('keel').onclick = async () => {
  if (busy) return;
  try {
    const r = await fetch('./examples/keel-hollow/place-town.json');
    await raise(cleanPlace((await r.json()).place), 'A finished example, written by Claude. Its ships are drawn as houses for now', '', true);
  } catch { status('The example did not load.'); }
};

$('part-list').replaceChildren(...DREAMFORGE_MODES.map((m) => {
  const li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p'), s = document.createElement('p');
  li.className = m.ready ? 'on' : ''; h.textContent = m.label; p.textContent = m.sub; s.className = 'state';
  const state = dreamforgeState(m); s.textContent = state[0].toUpperCase() + state.slice(1);
  li.append(h, p, s); return li;
}));

function setAdmin(on: boolean) {
  admin = on; $('admin-in').hidden = on; $('admin-on').hidden = !on;
  $('admin-btn').textContent = on ? 'Signed in' : 'Admin';
  $('how').textContent = on ? 'Signed in. Claude designs this one, usually in under a minute.' : 'Free to try. This page builds it with its own rules, not AI.';
}
$('admin-btn').onclick = () => $<HTMLDialogElement>('admin').showModal();
$('admin-form').onsubmit = async (e) => {
  e.preventDefault();
  const pass = $<HTMLInputElement>('admin-pass');
  try { await call('/admin/login', { user: $<HTMLInputElement>('admin-user').value, password: pass.value }); pass.value = ''; $('admin-status').textContent = ''; setAdmin(true); } catch (err) { $('admin-status').textContent = (err as Error).message; }
};
$('admin-out').onclick = async () => { try { await call('/admin/logout', {}); setAdmin(false); } catch { $('admin-out').textContent = 'Could not sign out. Try again'; } };
fetch(`${API}/admin/session`).then((r) => r.json()).then((j) => { if (j.admin) setAdmin(true); }).catch(() => {});
