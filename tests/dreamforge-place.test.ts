import test from 'node:test';
import assert from 'node:assert/strict';
import { CatmullRomCurve3, Group, MeshStandardMaterial, Vector3 } from 'three';
import { person } from '../src/dreamforge/figures.ts';
import { readFileSync } from 'node:fs';
import { cleanPlace, groundAt, hasPurple, hasBridge, nearRiver, restAt, roadLine, roadOverWater, sceneObjects, standing, BANK, HALF, LANDS, RADIUS, SCALE, SEA } from '../src/dreamforge/place.ts';
import { builtFrom, insteadOf, placeFromLine, wordsDrawn } from '../src/dreamforge/rules-maker.ts';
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

test('DreamForge: different lines give different countries, plans and buildings', () => {
  const [castle, harbour, bazaar, farm] = ['A frozen castle', 'A harbour with boats', 'A desert bazaar', 'A farm with a windmill'].map((l) => placeFromLine(l));
  assert.deepEqual([castle, harbour, bazaar, farm].map((p) => p.land), ['snow', 'shore', 'desert', 'meadow']);
  const count = (p: typeof castle, kind: string) => p.landmarks.filter((l) => l.kind === kind).length;
  assert.ok(count(castle, 'tower') >= 3 && count(harbour, 'boat') >= 3 && count(bazaar, 'stall') >= 5 && count(farm, 'windmill') === 1);
});

test('DreamForge: the page only claims words that are really in the place', () => {
  const says = (line: string) => builtFrom(line, placeFromLine(line));
  assert.match(says('A castle by a frozen river'), /from: castle, frozen, river$/);
  assert.match(says('A harbour where a dragon used to land'), /^((?!dragon).)*$/, 'no dragon is drawn');
  assert.match(says('a haunted pirate king'), /nearest guess/);
  assert.match(says('a frozen desert'), /from: frozen$/, 'one country only');
  // Whatever was claimed is there to be seen.
  const kinds: Record<string, string> = { boats: 'boat', market: 'stall', temple: 'temple', windmill: 'windmill', lake: 'pond', ruins: 'ruin_wall', gate: 'arch', camp: 'tent', statue: 'statue', arena: 'arena', rocks: 'rocks' };
  for (const land of ['snow', 'harbour', 'volcano', 'marsh', '']) for (const a of Object.keys(kinds)) for (const b of Object.keys(kinds)) {
    const line = `${land} ${a} ${b}`, p = placeFromLine(line);
    for (const w of wordsDrawn(line, p)) if (kinds[w]) assert.ok(p.landmarks.some((l) => l.kind === kinds[w]), `${line}: ${w}`);
  }
});

test('DreamForge: a line with no known word gets a showpiece and is told so', () => {
  for (const line of ['a space station', 'zorp', 'my grandmother’s kitchen', 'x'.repeat(300)]) {
    const p = placeFromLine(line);
    assert.ok(insteadOf(line) && p.land !== 'heath', line);
    assert.match(builtFrom(line, p), /^I can’t draw those words yet, so here is /);
    assert.ok(!hasPurple({ ...p, story: '' }));
  }
  assert.equal(insteadOf('a castle'), null);
  // One after another, never the same stand-in, and the same stand-in still differs from line to line.
  let last: string | null = null; const seen = new Map<string, string>();
  for (let i = 0; i < 200; i++) {
    const line = `zorp ${i}`, now: string = insteadOf(line, last)!, p = placeFromLine(line, now);
    assert.notEqual(now, last); last = now;
    assert.ok(wordsDrawn(now, p).length >= 2, `${now}: ${wordsDrawn(now, p)}`);
    const layout = JSON.stringify(p.landmarks.map((l) => [l.kind, l.x, l.z]));
    assert.notEqual(seen.get(now), layout, now); seen.set(now, layout);
  }
});

test('DreamForge: on a shore, boats float and nothing else gets wet', () => {
  for (const line of ['harbour', 'a fishing village with a castle and ruins', 'pirates on an island with a market']) {
    const p = placeFromLine(line);
    for (const l of p.landmarks) assert.ok(l.kind === 'boat' ? restAt(p, l) === SEA : groundAt(p, l.x, l.z) > SEA, `${line}: ${l.name}`);
    for (const m of p.people) assert.ok(groundAt(p, m.x, m.z) > SEA, m.name);
  }
});

test('DreamForge: a river crosses the road, floats its boats and keeps everything else dry', () => {
  for (const line of ['a mill town on a river', 'a castle by a frozen river with boats', 'a bridge over lava', 'bandits by a stream with ruins and a market', 'a river city with a temple and an orchard', 'a bridge by an arena', 'an arena on a river in the snow', 'a harbour with an arena and a bridge']) {
    const p = placeFromLine(line), off = (o: { x: number; z: number }) => nearRiver(p.river, o.x, o.z).d;
    assert.ok(p.river && p.river.path.length > 1, line);
    const sides = new Set(p.road.map((o) => { const n = nearRiver(p.river, o.x, o.z); return Math.sign((o.x - n.x) * -n.dz + (o.z - n.z) * n.dx); }));
    assert.ok(sides.size === 2 && hasBridge(p), `${line}: the road must reach both banks`);
    for (const l of p.landmarks) assert.ok(l.kind === 'boat' ? restAt(p, l) === SEA : off(l) >= BANK - 1 + RADIUS[l.kind] * SCALE[l.size] * 0.9, `${line}: ${l.name}`);
    for (const m of [...p.people, ...p.road, p.spawn]) assert.ok(off(m) >= BANK, line);
    assert.deepEqual(cleanPlace(JSON.parse(JSON.stringify(p))), p, line);
  }
  assert.equal(placeFromLine('a desert').river, undefined);
  assert.equal(cleanPlace({ ...sample(), river: { name: 'x', bridge: 'y', path: [] } }).river, undefined);
});

test('DreamForge: every line that asks for a bridge gets one, and only a real one is claimed', () => {
  const words = ['', 'arena', 'castle', 'temple', 'camp', 'market', 'farm', 'city', 'harbour', 'snow', 'volcano', 'boats', 'ruins', 'lake'];
  for (const a of words) for (const b of words) {
    const line = `${a} ${b} bridge`, p = placeFromLine(line);
    assert.ok(hasBridge(p) && wordsDrawn(line, p).includes('bridge'), line);
  }
  const p = placeFromLine('a bridge by an arena');
  assert.ok(!wordsDrawn('a bridge', { ...p, road: p.road.slice(0, 2) }).includes('bridge'), 'a road that stops short has no bridge');
});

test('DreamForge: the road is measured along the very curve that is drawn', () => {
  for (const road of [placeFromLine('a river town').road, [{ x: 18, z: -15 }, { x: -8, z: 6 }, { x: 26, z: 34 }, { x: 9, z: -28 }, { x: -35, z: -22 }]]) {
    const drawn = new CatmullRomCurve3(road.map((p) => new Vector3(p.x, 0, p.z)), false, 'centripetal');
    roadLine(road, 50).forEach((p, i) => { const q = drawn.getPoint(i / 50); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-6); });
  }
});

/** A bare place for trying one awkward thing at a time, the way a design from Claude could arrive. */
const bare = (more: object) => cleanPlace({ name: 'Try', story: '', dayMood: '', nightMood: '', glow: 'teal', land: 'heath', hills: [], spawn: { x: 0, z: 35 }, road: [{ x: 0, z: 39 }, { x: 0, z: -30 }],
  landmarks: [[-30, 30], [30, 30], [30, -30]].map(([x, z], i) => ({ id: `w${i}`, name: `Well ${i}`, kind: 'well', size: 'small', x, z, turn: 0, day: '', night: '' })), people: [], ...more });
const river = (z: number) => ({ name: 'R', bridge: 'B', path: [{ x: -40, z }, { x: 40, z }] });
const mark = (kind: string, size: string, x: number, z: number) => ({ id: kind, name: kind, kind, size, x, z, turn: 0, day: '', night: '' });

test('DreamForge: a river along the edge of the map leaves nobody standing in it', () => {
  const p = bare({ river: river(35), people: [{ id: 'a', name: 'A', x: 0, z: 36, dayJob: '', nightJob: '', line: '' }] });
  for (const o of [p.spawn, ...p.people, ...p.road, ...p.landmarks, ...p.people.map((m) => standing(p, m))]) assert.ok(groundAt(p, o.x, o.z) > SEA && nearRiver(p.river, o.x, o.z).d >= BANK, JSON.stringify(o));
});

test('DreamForge: leaving a river near the coast does not mean walking into the sea', () => {
  const p = bare({ land: 'shore', river: river(-20), people: [{ id: 'a', name: 'A', x: 0, z: -21, dayJob: '', nightJob: '', line: '' }], landmarks: [mark('cottage', 'medium', 0, -22), mark('tower', 'large', 12, -21), mark('well', 'small', -20, 20)] });
  for (const o of [p.spawn, ...p.people, ...p.road, ...p.landmarks, ...p.people.map((m) => standing(p, m))]) assert.ok(groundAt(p, o.x, o.z) > SEA, JSON.stringify(o));
});

test('DreamForge: a big landmark keeps its whole floor out of the river', () => {
  const p = bare({ river: river(0), landmarks: [mark('arena', 'large', 0, 0), mark('temple', 'large', 25, 2), mark('well', 'small', -30, 30)] });
  for (const l of p.landmarks) assert.ok(nearRiver(p.river, l.x, l.z).d - RADIUS[l.kind] * SCALE[l.size] >= BANK - 1.5, l.name);
});

test('DreamForge: a boat never lies under the bridge, however the road bends', () => {
  const p = bare({ river: river(0), road: [{ x: 18, z: -15 }, { x: -8, z: 6 }, { x: 26, z: 34 }, { x: 9, z: -28 }, { x: -35, z: -22 }], landmarks: [mark('boat', 'large', 26, 0), mark('well', 'small', -30, 30), mark('well', 'small', 30, -30)] });
  const boat = p.landmarks.find((l) => l.kind === 'boat')!, over = roadOverWater(p);
  assert.ok(over.length > 0 && over.every((b) => Math.hypot(b.x - boat.x, b.z - boat.z) >= 8.8));
});

test('DreamForge: no part of a person is turned inside out', () => {
  // Joining shapes keeps a negative scale but not the side it faces, so none may be used.
  const kit = { flat: () => new MeshStandardMaterial(), lit: () => new MeshStandardMaterial(), stone: () => new MeshStandardMaterial(), roof: () => new MeshStandardMaterial(), windows: () => [], lamp: () => {}, part: () => new Group() };
  for (const land of LANDS) for (let i = 0; i < 40; i++) { let s = i * 7 + 1; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; person(kit, r, i, land, 'day', 0xffffff).traverse((o) => assert.ok(o.matrix.compose(o.position, o.quaternion, o.scale).determinant() > 0)); }
});

test('DreamForge: a place saved before lands existed is still heath', () => {
  const old = sample(); delete old.land;
  assert.equal(cleanPlace(old).land, 'heath');
  assert.equal(cleanPlace({ ...old, land: 'moon' }).land, 'heath');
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
  // Every pair of known words must still fit on the map.
  const words = ['snow', 'desert', 'harbour', 'forest', 'castle', 'temple', 'camp', 'market', 'farm', 'marsh', 'volcano', 'lake', 'tower', 'ruins', 'gate', 'boats', 'arena', 'city', 'rocks'];
  for (const a of words) for (const b of words) for (const c of ['', 'windmill', 'haunted orchard']) assert.ok(placeFromLine(`${a} ${b} ${c}`).landmarks.length >= 3, `${a} ${b} ${c}`);
  assert.ok(placeFromLine(lines[0]).landmarks.some((l) => /light/i.test(l.name) || l.kind === 'tower'));
});
