import test from 'node:test';
import assert from 'node:assert/strict';
import { dimNearOthers } from '../src/engine/characters/hero-lights.ts';

const CLEAR = 1.9;
const DECAY = 1.6;
const received = (d: number) => 9 / d ** DECAY;
const friend = { x: 0, y: 0, z: 0, height: 2 };

test("the player's light never burns a friend it passes close to", () => {
  for (const d of [0.1, 0.3, 0.6, 1, 1.5, 1.9]) {
    const got = received(d) * dimNearOthers({ x: d, y: 1.7, z: 0 }, [friend], CLEAR, DECAY);
    assert.ok(got <= received(CLEAR) + 1e-9, `${d} m away: ${got}`);
  }
});

test('the light is untouched when nobody else is near, and fades without a jump', () => {
  assert.equal(dimNearOthers({ x: 5, y: 1, z: 0 }, [friend], CLEAR, DECAY), 1);
  assert.equal(dimNearOthers({ x: 0, y: 1, z: 0 }, [], CLEAR, DECAY), 1);
  const just = dimNearOthers({ x: CLEAR - 0.001, y: 1, z: 0 }, [friend], CLEAR, DECAY);
  assert.ok(just > 0.99 && just < 1);
});

test('the nearest person decides, and height counts', () => {
  const far = { x: 1.5, y: 0, z: 0, height: 2 };
  const light = { x: 0.5, y: 1, z: 0 };
  assert.equal(dimNearOthers(light, [far, friend], CLEAR, DECAY), dimNearOthers(light, [friend], CLEAR, DECAY));
  assert.ok(dimNearOthers({ x: 0, y: 3, z: 0 }, [friend], CLEAR, DECAY) > dimNearOthers({ x: 0, y: 1, z: 0 }, [friend], CLEAR, DECAY));
});
