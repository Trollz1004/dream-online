import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { GroundMarkView } from '../src/engine/combat/ground-mark.ts';

const arena = fs.readFileSync('src/ui/AaaVisualWorldCanvas.tsx', 'utf8');

test('the ring and its fire both show while the game rehearses, and are gone afterwards', () => {
  const mark = new GroundMarkView(2);
  const parts = mark.root.children as THREE.Mesh[];
  mark.rehearse();
  assert.ok(mark.root.visible && parts.every((p) => p.visible));
  mark.hide();
  assert.equal(mark.root.visible, false);
  mark.show(0, 0, 0, 0.2);
  assert.equal(parts[1].visible, false, 'the fire waits for the blow');
  mark.dispose();
});

test('the fight opens only after everybody is here and the rehearsal is drawn', () => {
  assert.equal(arena.match(/setIsArenaLoading\(false\)/g)?.length, 1);
  assert.match(arena, /!hasRehearsed && awaited === 0[\s\S]*?worlds\.rehearse\([\s\S]*?setIsArenaLoading\(false\)/);
  assert.equal(arena.match(/\.finally\(arrived\)/g)?.length, 3, 'player, friends and boss, whether they load or fail');
  assert.match(arena, /new GLTFLoader\(scenery\)/);
});
