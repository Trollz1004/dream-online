import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { CoatSim } from '../src/engine/characters/coat-sim.ts';
import { DreamHero, MYTHOS_OPTIONS, chooseMove } from '../src/engine/characters/dream-hero.ts';
import { HalfAwake, WAKING_PARTS, awakeningForLevel, crumbleFor } from '../src/engine/characters/half-awake.ts';

const HEROES = ['archer', 'knight', 'mage', 'healer', 'dragonclaw', 'monk'];
for (const hero of HEROES) {
  const file = fs.readFileSync(`public/assets/models/dream-${hero}.glb`);
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8'));
  const jointNames: string[] = gltf.skins[0].joints.map((i: number) => gltf.nodes[i].name);

  /** Bind-pose height of a joint, read from the inverse bind matrices. */
  function jointHeight(name: string): number {
    const accessor = gltf.accessors[gltf.skins[0].inverseBindMatrices];
    const start = 28 + jsonLength + gltf.bufferViews[accessor.bufferView].byteOffset + jointNames.indexOf(name) * 64;
    const m = new THREE.Matrix4().fromArray(Array.from({ length: 16 }, (_, i) => file.readFloatLE(start + i * 4)));
    return new THREE.Vector3().setFromMatrixPosition(m.invert()).y;
  }

  test(`the ${hero} has adult proportions, never the toy-like ones the canon rules out`, () => {
    const primitives = gltf.meshes[0].primitives;
    const skin = primitives.find((p: any) => gltf.materials[p.material].name === 'skin');
    const top = gltf.accessors[skin.attributes.POSITION].max[1];
    assert.ok(top > 1.6 && top < 2, `height ${top}`);
    const headsTall = top / ((top - jointHeight('DEF-head')) * 1.45);
    assert.ok(headsTall > 6.5 && headsTall < 9, `${headsTall} heads tall`);
    assert.ok(jointHeight('DEF-hips') / top > 0.5, 'legs are at least half the height');
  });

  test(`the ${hero} rides the shared skeleton and stays inside the web budget`, () => {
    for (const bone of ['root', 'DEF-hips', 'DEF-head', 'DEF-hand.L', 'DEF-hand.R', 'DEF-foot.L', 'DEF-foot.R']) {
      assert.ok(jointNames.includes(bone), bone);
    }
    assert.equal(jointNames.filter((n) => n.startsWith('coat_')).length, 18);
    const triangles = gltf.meshes[0].primitives.reduce((n: number, p: any) => n + gltf.accessors[p.indices].count / 3, 0);
    assert.ok(triangles < 55_000, `${triangles} triangles`);
    assert.ok(file.length < 5_000_000, `${file.length} bytes`);
    const clips = gltf.animations.map((a: any) => a.name);
    for (const clip of ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Spell_Simple_Shoot']) assert.ok(clips.includes(clip), clip);
  });

  test(`only the coat and its thread can open or crumble, so the ${hero} stays dressed`, () => {
    const names: string[] = gltf.materials.map((m: any) => m.name);
    const waking = names.filter((n) => WAKING_PARTS.includes(n));
    for (const part of ['coat', 'seam']) assert.ok(waking.includes(part), part);
    for (const solid of ['suit', 'leather', 'skin', 'plate']) assert.ok(names.includes(solid) && !WAKING_PARTS.includes(solid), solid);
  });
}

test('the coat hangs the same at any frame rate', () => {
  const hem = [30, 60, 144].map((fps) => {
    const coat = new CoatSim(coatRig());
    coat.wind.set(0, 0, -26);
    for (let i = 0; i < fps * 5; i++) coat.step(1 / fps);
    return coat.ropePoints()[0][3].z;
  });
  assert.ok(Math.max(...hem) - Math.min(...hem) < 0.01, `hems at ${hem}`);
});

test('a moving coat is in the same place at the same moment on slow and fast screens', () => {
  const hem = [30, 60, 144, 240].map((fps) => {
    const root = coatRig();
    const coat = new CoatSim(root);
    coat.step(1 / fps);
    coat.wind.set(0, 0, -26);
    for (let i = 1; i <= fps / 2; i++) {
      root.position.z = (5.8 * i) / fps;
      coat.step(1 / fps);
    }
    const rope = coat.ropePoints()[0];
    return rope[3].sub(rope[0]);
  });
  for (const h of hem) assert.ok(h.distanceTo(hem[1]) < 0.02, `hems at ${hem.map((v) => v.toArray())}`);
});

test('dust that was hidden stays hidden, and the coat has its own shadow that crumbles with it', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.4, 0, 0.1, 0.4, 0, 0, 0.5, 0], 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const material = new THREE.MeshStandardMaterial();
  material.name = 'coat';
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bone = new THREE.Bone();
  bone.name = 'coat_L0_0';
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  const waking = new HalfAwake(mesh);
  waking.set(1, true);
  waking.dust.visible = false;
  waking.step(1 / 60, 1, 0, new THREE.Vector3());
  assert.equal(waking.dust.visible, false);
  assert.ok(mesh.customDepthMaterial && mesh.customDistanceMaterial);
});

test('nothing on a hero, on the boss or in the arena is purple', () => {
  const isPurple = (r: number, g: number, b: number) => {
    const { h, s, l } = new THREE.Color(r, g, b).getHSL({ h: 0, s: 0, l: 0 });
    return h > 0.69 && h < 0.92 && s > 0.12 && l > 0.02;
  };
  assert.ok(isPurple(0.5, 0.1, 0.8) && !isPurple(0.7, 0.1, 0.05) && !isPurple(0.05, 0.1, 0.2));
  for (const name of [...HEROES, 'mythos']) {
    const file = fs.readFileSync(`public/assets/models/dream-${name}.glb`);
    const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
    for (const m of gltf.materials) {
      const [r, g, b] = m.pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1];
      assert.ok(!isPurple(r, g, b), `${name} ${m.name}`);
    }
  }
  for (const path of ['src/engine/characters/half-awake.ts', 'src/engine/characters/dream-hero.ts', 'src/ui/AaaVisualWorldCanvas.tsx']) {
    const code = fs.readFileSync(path, 'utf8');
    for (const [text, hex] of code.matchAll(/0x([0-9a-f]{6})\b/gi)) {
      const c = new THREE.Color().setHex(parseInt(hex, 16), THREE.LinearSRGBColorSpace);
      assert.ok(!isPurple(c.r, c.g, c.b), `${path} ${text}`);
    }
    for (const [text, r, g, b] of code.matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)) assert.ok(!isPurple(+r, +g, +b), `${path} ${text}`);
    assert.doesNotMatch(code, /(purple|violet|fuchsia|indigo)-\d/, path);
  }
});

test('Myth@s rides the same skeleton, fully armoured, with the clips he uses', () => {
  const file = fs.readFileSync('public/assets/models/dream-mythos.glb');
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
  const joints: string[] = gltf.skins[0].joints.map((i: number) => gltf.nodes[i].name);
  for (const bone of ['DEF-hips', 'DEF-head', 'DEF-hand.L', 'DEF-foot.R']) assert.ok(joints.includes(bone), bone);
  assert.equal(joints.filter((n) => n.startsWith('coat_')).length, 18);
  const clips = gltf.animations.map((a: any) => a.name);
  for (const clip of Object.values(MYTHOS_OPTIONS.clips!)) assert.ok(clips.includes(clip), clip);
  const names = gltf.materials.map((m: any) => m.name);
  assert.ok(names.includes('visor') && names.includes('coat') && !names.includes('skin'));
  const triangles = gltf.meshes[0].primitives.reduce((n: number, p: any) => n + gltf.accessors[p.indices].count / 3, 0);
  assert.ok(triangles < 60_000, `${triangles} triangles`);
});

test('movement picks the right clip', () => {
  assert.equal(chooseMove(0, false), 'idle');
  assert.equal(chooseMove(1, false), 'walk');
  assert.equal(chooseMove(5.8, false), 'run');
  assert.equal(chooseMove(5.8, true), 'attack');
});

function coatRig() {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'DEF-hips';
  hips.position.y = 1;
  root.add(hips);
  let parent: THREE.Object3D = hips;
  for (let i = 0; i < 3; i++) {
    const bone = new THREE.Bone();
    bone.name = `coat_L0_${i}`;
    bone.position.set(0, i ? -0.2 : 0, i ? 0 : -0.15);
    parent.add(bone);
    parent = bone;
  }
  return root;
}

test('the coat trails in the wind, never stretches and settles again', () => {
  const root = coatRig();
  const coat = new CoatSim(root);
  assert.equal(coat.chainCount, 1);
  coat.wind.set(0, 0, -26);
  for (let i = 0; i < 120; i++) coat.step(1 / 60);
  const blown = coat.ropePoints()[0];
  assert.ok(blown[3].z < -0.2, `hem at ${blown[3].z}`);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(blown[i].distanceTo(blown[i + 1]) - 0.2) < 1e-6);
  coat.wind.set(0, 0, 0);
  for (let i = 0; i < 240; i++) coat.step(1 / 60);
  assert.ok(Math.abs(coat.ropePoints()[0][3].z + 0.15) < 0.01);
});

test('a jump across the map resets the coat instead of dragging it', () => {
  const root = coatRig();
  const coat = new CoatSim(root);
  coat.step(1 / 60);
  root.position.set(50, 0, 0);
  coat.step(1 / 60);
  for (const p of coat.ropePoints()[0]) assert.ok(Math.abs(p.x - 50) < 0.05);
});

test('the look wakes with the level, with the canon turning points at 20 and 45', () => {
  assert.equal(awakeningForLevel(1), 0);
  assert.equal(awakeningForLevel(45), 1);
  assert.equal(awakeningForLevel(50), 1);
  for (let level = 1; level < 20; level++) assert.equal(awakeningForLevel(level), 0, `solid at ${level}`);
  assert.ok(awakeningForLevel(20) > 0.35, 'level 20 is a visible step');
  assert.ok(awakeningForLevel(45) - awakeningForLevel(44) > 0.25, 'level 45 is the big one');
  for (let level = 2; level <= 50; level++) assert.ok(awakeningForLevel(level) >= awakeningForLevel(level - 1), `level ${level}`);
});

test('an awakened coat always keeps enough cloth to reach the thighs', () => {
  for (const hem of [0.1, 0.24, 0.36, 0.5]) assert.ok(hem + crumbleFor(hem) < 0.7, `hem ${hem}`);
});

test('a second strike starts the attack clip again', () => {
  const clip = (name: string) => new THREE.AnimationClip(name, 1, [new THREE.NumberKeyframeTrack('DEF-hips.position[x]', [0, 1], [0, 1])]);
  const root = coatRig();
  const hero = new DreamHero({ scene: root, animations: [clip('Spell_Simple_Shoot'), clip('Idle_Loop')] } as any);
  const hips = root.getObjectByName('DEF-hips')!;
  for (let i = 0; i < 30; i++) hero.update(1 / 60, 0, 1);
  const before = hips.position.x;
  hero.update(1 / 60, 0, 2);
  assert.ok(before > 0.4 && hips.position.x < 0.1, `${before} then ${hips.position.x}`);
});

test('every hero has a settings file that makes an adult, with no purple, whose coat edging crumbles too', () => {
  const parts = fs.readFileSync('ops/hero-maker/maker/parts.py', 'utf8');
  for (const name of HEROES) {
    const settings = JSON.parse(fs.readFileSync(`ops/hero-maker/heroes/${name}.json`, 'utf8'));
    assert.equal(settings.file, `dream-${name}.glb`);
    assert.ok(settings.body.macro.age >= 0.5, `${name} age ${settings.body.macro.age}`); // MakeHuman: 0.5 is 25 years
    for (const [part] of settings.parts) assert.match(parts, new RegExp(`^def ${part}\\(`, 'm'), `${name} ${part}`);
    for (const [material, hex] of Object.entries(settings.look.colours ?? {}) as [string, string][]) {
      const { h, s, l } = new THREE.Color(`#${hex}`).getHSL({ h: 0, s: 0, l: 0 });
      assert.ok(!(h > 0.69 && h < 0.92 && s > 0.12 && l > 0.02), `${name} ${material} ${hex}`);
    }
  }
});
