import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanPlace, groundAt, hasPurple, sceneObjects, HALF } from '../src/dreamforge/place.ts';
import { parseScene, serializeScene } from '../src/engine/contracts/scene-format.ts';
import { DREAMFORGE_MODES, DREAMFORGE_STYLE_LABELS } from '../src/engine/combat/skill-vfx.ts';

const sample = () => JSON.parse(readFileSync(new URL('./fixtures/dreamforge-place.json', import.meta.url), 'utf8')).place;

test('DreamForge: a place is kept on the map with unique ids', () => {
  const raw = sample();
  raw.landmarks[0].x = 900;
  raw.landmarks[1].id = raw.landmarks[0].id;
  const place = cleanPlace(raw);
  assert.ok(place.landmarks.every((l) => Math.abs(l.x) <= HALF && Math.abs(l.z) <= HALF));
  const ids = [...place.landmarks, ...place.people].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('DreamForge: a broken design is refused', () => {
  assert.throws(() => cleanPlace({ name: 'x' }));
  const raw = sample();
  raw.landmarks[0].kind = 'spaceport';
  assert.throws(() => cleanPlace(raw), /Unknown kind/);
  raw.landmarks[0].kind = 'tower';
  raw.spawn.x = 'east';
  assert.throws(() => cleanPlace(raw), /not a number/);
});

test('DreamForge: two things dropped on one spot are moved apart', () => {
  const raw = sample();
  raw.landmarks = raw.landmarks.slice(0, 3).map((l: object) => ({ ...l, kind: 'cottage', size: 'medium', x: 0, z: 0 }));
  const [a, b] = cleanPlace(raw).landmarks;
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 5);
});

test('DreamForge: day and night share every id and position, and the game reads both', () => {
  const place = cleanPlace(sample());
  const [day, night] = (['day', 'night'] as const).map((m) => parseScene(serializeScene(`s-${m}`, place.name, m, sceneObjects(place, m))));
  assert.deepEqual(day.objects.map((o) => [o.id, o.position]), night.objects.map((o) => [o.id, o.position]));
  const tower = place.landmarks.find((l) => l.kind === 'tower')!;
  assert.equal(day.objects.find((o) => o.id === tower.id)!.position[1], groundAt(place, tower.x, tower.z));
  assert.ok(groundAt(place, 19, -27) === 6 && groundAt(place, -30, 30) === 0);
});

test('DreamForge: purple is caught in any wording', () => {
  assert.ok(hasPurple({ sky: 'a violet haze' }) && hasPurple('Purplish light'));
  assert.ok(!hasPurple(sample()));
});

test('DreamForge: the page and the game panel use the same names and the same honest labels', () => {
  const page = readFileSync(new URL('../dreamforge/index.html', import.meta.url), 'utf8');
  const modes = [...page.matchAll(/\{ id: '([^']+)', label: '([^']+)', emoji: '([^']+)',(.*?) sub: '([^']+)'/g)]
    .map(([, id, label, emoji, flags, sub]) => ({ id, label, emoji, sub, ready: flags.includes('ready: true') }));
  assert.deepEqual(modes, DREAMFORGE_MODES);
  const looks = page.slice(page.indexOf('const STYLE_LABELS = {'), page.indexOf('const STYLES ='));
  assert.deepEqual(Object.fromEntries([...looks.matchAll(/'([a-z0-9-]+)': '([^']+)'/g)].map((m) => [m[1], m[2]])), DREAMFORGE_STYLE_LABELS);
  assert.match(page, /#TeamClaudeForLife/);
});
