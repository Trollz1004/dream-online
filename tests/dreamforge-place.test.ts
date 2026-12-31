import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanPlace, groundAt, hasPurple, sceneObjects, HALF } from '../src/dreamforge/place.ts';
import { placeFromLine } from '../src/dreamforge/rules-maker.ts';
import { parseScene, serializeScene } from '../src/engine/contracts/scene-format.ts';
import { DREAMFORGE_MODES } from '../src/engine/combat/skill-vfx.ts';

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

test('DreamForge: the page takes its names and honest labels from the same list as the game panel', () => {
  const page = readFileSync(new URL('../dreamforge/index.html', import.meta.url), 'utf8');
  const script = readFileSync(new URL('../src/dreamforge/forge.ts', import.meta.url), 'utf8');
  assert.match(script, /DREAMFORGE_MODES/);
  assert.match(script, /dreamforgeState/);
  // A name typed into the page by hand could drift from the list, so none may be.
  const parts = page.slice(page.indexOf('id="parts"'), page.indexOf('<footer'));
  for (const m of DREAMFORGE_MODES) assert.ok(!parts.includes(`<h3>${m.label}`), m.label);
  assert.deepEqual(DREAMFORGE_MODES.filter((m) => m.ready).map((m) => m.label), ['Places']);
  assert.match(page, /#TeamClaudeForLife/);
});

test('DreamForge: any line a visitor types becomes a sound place, with no AI', () => {
  const lines = ['A fishing village under a cliff, with a lighthouse', 'x', '', '   ', '!!! ???', '<b>town</b>', 'purple castle', 'a '.repeat(200), 'Ünïcode pueblo 村'];
  for (const line of lines) {
    const place = placeFromLine(line);
    assert.deepEqual(cleanPlace(JSON.parse(JSON.stringify(place))), place, line);
    assert.ok(place.landmarks.length >= 3 && place.people.length >= 1, line);
    assert.ok(!hasPurple({ ...place, story: '' }), line); // the story repeats the visitor's own words
    const names = [...place.landmarks, ...place.people].map((x) => x.name);
    assert.equal(new Set(names).size, names.length, line);
  }
  assert.deepEqual(placeFromLine(lines[0]), placeFromLine(lines[0]));
  assert.ok(placeFromLine(lines[0]).landmarks.some((l) => /light/i.test(l.name) || l.kind === 'tower'));
});
