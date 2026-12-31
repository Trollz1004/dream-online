import assert from 'node:assert/strict';
import test from 'node:test';
import { BLADE_SKILLS, BladeFight, STAMINA, bladeSkill, lengthOf, skillFor } from '../src/engine/combat/blade-skills.ts';
import { BossDuel } from '../src/engine/combat/boss-duel.ts';

const run = (fight: BladeFight, seconds: number, dt = 0.01) => {
  let forward = 0;
  let right = 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const moved = fight.step(dt);
    forward += moved.forward;
    right += moved.right;
  }
  return { forward, right };
};

test('W+F, Shift+W+F, S+F and F are four different skills', () => {
  const names = [['W', false], ['W', true], ['S', false], ['', false]].map(([d, s]) => skillFor(d as string, s as boolean, 'F')?.id);
  assert.equal(new Set(names).size, 4);
});

test('no key set is used twice, and none is a bare direction', () => {
  const sets = BLADE_SKILLS.flatMap((s) => s.sets);
  assert.equal(new Set(sets).size, sets.length);
  for (const set of sets) assert.match(set, /(^|\+)(Q|E|R|F|LMB|RMB)$/);
  assert.equal(skillFor('W', true, ''), null);
});

test('a set with no skill of its own fires the plainer one, never nothing', () => {
  assert.equal(skillFor('D', false, 'LMB')?.id, 'light1');
  assert.equal(skillFor('S', true, 'F')?.id, 'wake');
  assert.equal(skillFor('W', true, 'Q')?.id, 'guard');
});

test('a skill starts on the press itself', () => {
  const fight = new BladeFight();
  assert.equal(fight.press('W', false, 'F'), true);
  assert.equal(fight.skill?.id, 'lunge');
});

test('three presses flow through the light chain, and a skill it leads into cuts the recovery short', () => {
  const fight = new BladeFight();
  fight.press('', false, 'LMB');
  run(fight, 0.21);
  fight.press('', false, 'LMB');
  assert.equal(fight.skill?.id, 'light2');
  run(fight, 0.2);
  fight.press('', false, 'LMB');
  assert.equal(fight.skill?.id, 'light3');
  run(fight, 0.26);
  assert.equal(fight.press('', false, 'R'), true);
  assert.equal(fight.skill?.id, 'finisher');
});

test('a press a little early is remembered, and one much too early is not', () => {
  const fight = new BladeFight();
  fight.press('', false, 'LMB');
  run(fight, 0.1);
  assert.equal(fight.press('', false, 'RMB'), false);
  run(fight, 0.12);
  assert.equal(fight.skill?.id, 'heavy');
  fight.press('', false, 'LMB');
  run(fight, 0.3);
  assert.equal(fight.skill?.id, 'heavy');
});

test('a blow lands only where it is aimed, only in reach, and only once', () => {
  const aimed = (ahead: number, aside: number) => {
    const fight = new BladeFight();
    fight.press('', false, 'LMB');
    run(fight, 0.12);
    return [fight.lands(ahead, aside, 0.7), fight.lands(ahead, aside, 0.7)];
  };
  assert.deepEqual(aimed(2.5, 0), [true, false]);
  assert.deepEqual(aimed(-2.5, 0), [false, false]);
  assert.deepEqual(aimed(6, 0), [false, false]);
});

test('the low spin hits behind him too', () => {
  const fight = new BladeFight();
  fight.press('S', false, 'F');
  run(fight, 0.2);
  assert.equal(fight.lands(-2.5, 0, 0.7), true);
});

test('a chain is worth more with every blow, and breaks when he stops', () => {
  const fight = new BladeFight();
  fight.press('', false, 'LMB');
  run(fight, 0.12);
  fight.lands(2, 0, 0.7);
  const first = fight.damage;
  run(fight, 0.1);
  fight.press('', false, 'LMB');
  run(fight, 0.12);
  fight.lands(2, 0, 0.7);
  assert.ok(fight.damage / bladeSkill('light2').damage > first / bladeSkill('light1').damage);
  run(fight, 2);
  assert.equal(fight.chain, 0);
});

test('the dash is open at first, then safe, then wide open, and stamina limits it', () => {
  const fight = new BladeFight();
  fight.press('A', true, 'Q');
  assert.equal(fight.defence, 'open');
  run(fight, 0.15);
  assert.equal(fight.defence, 'safe');
  run(fight, 0.25);
  assert.equal(fight.defence, 'open');
  assert.ok(fight.stamina < STAMINA.max);
  let dashes = 1;
  for (; dashes < 20; dashes++) {
    fight.stop();
    run(fight, 0.9);
    if (!fight.press('D', true, 'Q')) break;
  }
  assert.ok(dashes < 20 || fight.stamina < STAMINA.max);
});

test('a dash carries him to the side, whatever the frame rate', () => {
  for (const dt of [0.005, 0.016, 0.05]) {
    const fight = new BladeFight();
    fight.press('A', true, 'Q');
    const { right, forward } = run(fight, 0.6, dt);
    assert.ok(Math.abs(right + 4) < 1e-6 && Math.abs(forward) < 1e-6);
  }
});

test('a guard raised just in time throws the blow back; held, it only blocks', () => {
  const fight = new BladeFight();
  fight.press('', false, 'Q');
  run(fight, 0.1);
  assert.equal(fight.defence, 'parry');
  run(fight, 1);
  assert.equal(fight.defence, 'block');
  fight.release();
  run(fight, 0.3);
  assert.equal(fight.skill, null);
});

test('a guard key held through a swing raises the guard as soon as the swing can be left', () => {
  const fight = new BladeFight();
  fight.press('', false, 'RMB');
  run(fight, 0.05);
  fight.press('', false, 'Q');
  run(fight, 1);
  assert.equal(fight.defence, 'block');
  fight.stop(); // a blow breaks it, and he is still holding
  fight.step(0.05, false);
  assert.equal(fight.defence, 'open');
  run(fight, 0.5);
  assert.equal(fight.defence, 'block');
  fight.release();
  run(fight, 1);
  assert.equal(fight.skill, null);
});

test('every skill leads only into skills that exist, and never carries him while it is over', () => {
  for (const s of BLADE_SKILLS) {
    for (const id of s.into) assert.ok(bladeSkill(id), `${s.id} leads into ${id}`);
    if (s.move) assert.ok(s.move.to <= lengthOf(s));
  }
});

test('with no stamina left the skill does not start', () => {
  const fight = new BladeFight();
  fight.spend(95);
  assert.equal(fight.press('', false, 'R'), false);
  assert.equal(fight.skill, null);
});

test('another skill used while the guard key is down does not make the guard forget', () => {
  const fight = new BladeFight();
  fight.press('', false, 'Q');
  for (let t = 0; t < 0.6; t += 0.02) fight.step(0.02);
  assert.equal(fight.press('', false, 'F'), true);
  for (let t = 0; t < 1; t += 0.02) fight.step(0.02);
  assert.equal(fight.defence, 'block');
  fight.release();
  for (let t = 0; t < 0.6; t += 0.02) fight.step(0.02);
  assert.equal(fight.skill, null);
});

test('a chain waits behind the guard, and is over after a pause without one', () => {
  const fight = new BladeFight();
  fight.press('', false, 'LMB');
  for (let t = 0; t < 0.6; t += 0.02) {
    fight.step(0.02);
    fight.lands(1.6, 0, 0.75);
  }
  assert.equal(fight.chain, 1);
  fight.press('', false, 'Q');
  for (let t = 0; t < 2; t += 0.02) fight.step(0.02);
  assert.equal(fight.chain, 1);
  fight.release();
  for (let t = 0; t < 1.5; t += 0.02) fight.step(0.02);
  assert.equal(fight.chain, 0);
});

/** The real rules at 60 steps a second: he stands in reach, swings his chain, and may guard while the ring fills. */
function playWhole(guards: boolean): { outcome: BossDuel['outcome']; seconds: number; reels: number } {
  const duel = new BossDuel();
  const fight = new BladeFight();
  const keys = ['R', 'LMB', 'LMB', 'LMB', 'E', 'RMB', 'F'];
  let at = 0;
  let reels = 0;
  let isGuarding = false;
  duel.hitBoss(1);
  for (let t = 0; t < 600; t += 1 / 60) {
    const ringNearlyFull = duel.mark !== null && duel.mark.left < 0.7;
    if (guards && ringNearlyFull && !isGuarding) fight.press('', false, 'Q');
    else if (!ringNearlyFull && isGuarding) fight.release();
    isGuarding = guards && ringNearlyFull;
    if (!isGuarding && !fight.skill && fight.stamina > 30) fight.press('', false, keys[at++ % keys.length]);
    fight.step(1 / 60);
    if (fight.lands(1.6, 0, 0.75)) {
      const { shock } = fight.skill!;
      duel.hitBoss(duel.worth(fight.damage, false));
      if (duel.shake(shock)) reels += 1;
    }
    duel.step(1 / 60, { x: 0, z: 0 }, fight.defence);
    if (duel.outcome) return { outcome: duel.outcome, seconds: t, reels };
  }
  return { outcome: null, seconds: 600, reels };
}

test('guarding in time wins the whole fight; only swinging loses it', () => {
  const careful = playWhole(true);
  assert.equal(careful.outcome, 'won', JSON.stringify(careful));
  assert.ok(careful.reels > 0, 'he reels along the way');
  const careless = playWhole(false);
  assert.equal(careless.outcome, 'lost', JSON.stringify(careless));
  console.log(`# careful ${careful.seconds.toFixed(0)} s, ${careful.reels} reels; careless ${careless.seconds.toFixed(0)} s`);
});
