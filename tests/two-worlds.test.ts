import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { CITY_EDGE, DAY, NIGHT, TOWER_COUNT, buildTowers } from '../src/engine/world/two-worlds.ts';

test('every stone and ground picture is a real picture, not a placeholder that draws black', () => {
  const root = path.resolve('public/assets/third_party/textures');
  const pictures = fs.readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.jpg'));
  assert.ok(pictures.length >= 24);
  for (const file of pictures) {
    const bytes = fs.readFileSync(path.join(root, file));
    assert.ok(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.length > 50_000, `${file} is not a picture (${bytes.length} bytes)`);
  }
});

test('the shadow-casting light is much stronger than the fill in both worlds, so shadows read', () => {
  for (const [name, look] of Object.entries({ DAY, NIGHT })) {
    const onFloor = look.sunPower * (look.sun.y / look.sun.length());
    assert.ok(onFloor > look.fillPower * 2.5, `${name}: the fill drowns the shadows`);
  }
  assert.ok(DAY.sun.y / DAY.sun.length() < NIGHT.sun.y / NIGHT.sun.length(), 'the day sun is the lower one, for long shadows');
});

test('no light, fog or ground colour is purple', () => {
  const hsl = { h: 0, s: 0, l: 0 };
  for (const look of [DAY, NIGHT]) {
    for (const hex of [look.sunColor, look.fillSky, look.fillGround, look.rimColor, look.fog, look.floor, look.land]) {
      new THREE.Color(hex).getHSL(hsl);
      const degrees = hsl.h * 360;
      assert.ok(hsl.s < 0.08 || degrees < 235 || degrees > 345, `#${hex.toString(16)} is purple`);
    }
  }
});

test('the city stands outside the ring where the camera and the fight are, and is the same every time', () => {
  const towers = buildTowers({});
  const again = buildTowers({});
  const at = new THREE.Matrix4();
  const box = new THREE.Box3();
  assert.equal(towers.count, TOWER_COUNT);
  assert.deepEqual([...towers.instanceMatrix.array], [...again.instanceMatrix.array]);
  for (let i = 0; i < towers.count; i++) {
    towers.getMatrixAt(i, at);
    box.setFromCenterAndSize(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(1, 1, 1)).applyMatrix4(at);
    const nearest = box.clampPoint(new THREE.Vector3(0, 0, 0), new THREE.Vector3()).setY(0).length();
    assert.ok(nearest > CITY_EDGE - 3, `tower ${i} stands ${nearest.toFixed(1)} from the middle`);
  }
});
