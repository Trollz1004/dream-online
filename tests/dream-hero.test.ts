import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { CoatSim } from '../src/engine/characters/coat-sim.ts';
import { chooseMove } from '../src/engine/characters/dream-hero.ts';
import { WAKING_PARTS, awakeningForLevel, crumbleFor } from '../src/engine/characters/half-awake.ts';

for (const hero of ['archer', 'knight', 'mage']) {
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
    assert.deepEqual(waking.sort(), ['band', 'coat', 'panel', 'seam']);
    for (const solid of ['suit', 'leather', 'skin', 'plate']) assert.ok(names.includes(solid) && !WAKING_PARTS.includes(solid), solid);
  });
}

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
  assert.ok(awakeningForLevel(20) - awakeningForLevel(19) > 0.15, 'level 20 is a visible step');
  assert.ok(awakeningForLevel(45) - awakeningForLevel(44) > 0.25, 'level 45 is the big one');
  for (let level = 2; level <= 50; level++) assert.ok(awakeningForLevel(level) >= awakeningForLevel(level - 1), `level ${level}`);
});

test('an awakened coat always keeps enough cloth to reach the thighs', () => {
  for (const hem of [0.1, 0.24, 0.36, 0.5]) assert.ok(hem + crumbleFor(hem) < 0.7, `hem ${hem}`);
});
