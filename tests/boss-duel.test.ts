import test from 'node:test';
import assert from 'node:assert/strict';
import { AXE, axeTime, BossDuel, DUEL, isBehind, type DuelEvent } from '../src/engine/combat/boss-duel.ts';

type Spot = { x: number; z: number };
const HERE: Spot = { x: 0, z: 1.3 };
/** Runs the fight for some seconds at 60 frames a second and collects what happened. */
function run(duel: BossDuel, seconds: number, where: (d: BossDuel) => Spot = () => HERE, fps = 60): DuelEvent[] {
  const seen: DuelEvent[] = [];
  for (let i = 0; i < seconds * fps; i++) seen.push(...duel.step(1 / fps, where(duel)));
  return seen;
}

test('he leaves a visitor alone until the first blow lands', () => {
  const duel = new BossDuel();
  assert.deepEqual(run(duel, 30), []);
  assert.equal(duel.heroHp, DUEL.heroHp);
});

test('every strike is marked on the ground first, long enough to walk out of', () => {
  const duel = new BossDuel();
  duel.hitBoss(100);
  let left = 0;
  const events = run(duel, 12, (d) => {
    // walk straight out of the circle once it shows, at the arena's running speed
    left = d.mark ? left + 5.8 / 60 : 0;
    return { x: left, z: 1.3 };
  });
  assert.ok(events.filter((e) => e === 'strike').length >= 2);
  assert.ok(!events.includes('hero-hit'));
  const slowest = DUEL.radius / 5.8;
  assert.ok(DUEL.angry.windup > slowest * 2, 'even when angry he leaves twice the time it takes');
});

test('standing still loses, whatever the frame rate, and then the fight starts over', () => {
  for (const fps of [20, 60, 144]) {
    const duel = new BossDuel();
    duel.hitBoss(1);
    const events = run(duel, 14, undefined, fps);
    assert.equal(events.filter((e) => e === 'hero-hit').length, Math.ceil(DUEL.heroHp / DUEL.damage), `${fps} fps`);
    assert.equal(events.filter((e) => e === 'lost').length, 1);
    assert.equal(events.at(-1), 'restart');
    assert.deepEqual([duel.heroHp, duel.bossHp, duel.outcome], [DUEL.heroHp, DUEL.bossHp, null]);
  }
});

test('a foot on the edge of the mark is forgiven', () => {
  assert.ok(DUEL.reach < DUEL.radius);
  const duel = new BossDuel();
  duel.hitBoss(1);
  const events = run(duel, 4, (d) => (d.mark ? { x: d.mark.x + DUEL.radius - 0.1, z: d.mark.z } : HERE));
  assert.ok(events.includes('strike') && !events.includes('hero-hit'));
});

test('a roll carries the hero through a blow, but only through its first moment', () => {
  for (const [lead, hurt] of [[0.15, false], [0.6, true]] as const) {
    const duel = new BossDuel();
    duel.hitBoss(1);
    let rolled = false;
    run(duel, 3, (d) => {
      if (d.mark && d.mark.left < lead && !rolled) rolled = d.roll();
      return HERE;
    });
    assert.ok(rolled);
    assert.equal(duel.heroHp < DUEL.heroHp, hurt, `rolled ${lead}s before`);
  }
});

test('he can be beaten: he falls once, nothing hits him while he is down, and he gets up again', () => {
  const duel = new BossDuel();
  assert.equal(duel.hitBoss(DUEL.bossHp + 500), 'won');
  assert.equal(duel.bossHp, 0);
  assert.equal(duel.hitBoss(500), null);
  const events = run(duel, DUEL.rest + 0.1);
  assert.deepEqual(events, ['restart']);
  assert.equal(duel.bossHp, DUEL.bossHp);
});

test('a fallen hero can neither strike nor roll', () => {
  const duel = new BossDuel();
  duel.hitBoss(1);
  while (duel.outcome !== 'lost') duel.step(1 / 60, HERE);
  assert.equal(duel.canAct, false);
  assert.equal(duel.roll(), false);
  assert.equal(duel.hitBoss(500), null);
});

test('the axe rises, and is on the ground at the very moment the blow lands', () => {
  const at = (left: number) => axeTime({ x: 0, z: 0, left, total: 1.4 });
  assert.equal(at(1.4), 0);
  assert.ok(Math.abs(at(0) - AXE.down) < 1e-9);
  for (let left = 1.4; left > 0.05; left -= 0.05) assert.ok(at(left - 0.05) > at(left));
});

/** Starts the fight and lets the first blow fall on a hero who stands still in this defence. */
function firstBlow(defence: 'safe' | 'parry' | 'block' | 'armour'): { duel: BossDuel; events: DuelEvent[] } {
  const duel = new BossDuel();
  duel.hitBoss(1);
  const events: DuelEvent[] = [];
  while (!events.includes('strike')) events.push(...duel.step(1 / 60, HERE, defence));
  return { duel, events };
}

test('what the hero is doing decides what a blow costs', () => {
  assert.equal(firstBlow('safe').duel.heroHp, DUEL.heroHp);
  const parry = firstBlow('parry');
  assert.equal(parry.duel.heroHp, DUEL.heroHp);
  assert.ok(parry.events.includes('thrown-back') && parry.duel.stance > 0);
  const block = firstBlow('block');
  assert.ok(block.events.includes('blocked'));
  assert.equal(DUEL.heroHp - block.duel.heroHp, Math.round(DUEL.damage * DUEL.blocked));
  const braced = firstBlow('armour');
  assert.ok(braced.events.includes('braced') && !braced.events.includes('hero-hit'));
  assert.equal(DUEL.heroHp - braced.duel.heroHp, DUEL.damage);
});

test('hard blows make him reel once, then nothing shakes him for a while', () => {
  const duel = new BossDuel();
  duel.hitBoss(1);
  assert.equal(duel.shake(DUEL.stance.full - 1), false);
  assert.equal(duel.worth(100, false), 100);
  assert.equal(duel.shake(5), true);
  assert.equal(duel.worth(100, false), Math.round(100 * DUEL.stance.worth));
  assert.equal(duel.mark, null);
  assert.ok(!run(duel, DUEL.stance.reels - 0.1).includes('mark'), 'he cannot strike while he reels');
  run(duel, 0.2);
  assert.equal(duel.isReeling, false);
  assert.equal(duel.shake(500), false);
  assert.equal(duel.stance, 0);
  run(duel, DUEL.stance.steady, (d) => ({ x: d.mark ? 9 : 0, z: 0 }));
  assert.equal(duel.shake(500), true);
});

test('a shaken stance settles when he is left alone', () => {
  const duel = new BossDuel();
  duel.hitBoss(1);
  duel.shake(20);
  run(duel, DUEL.stance.waits + 20 / DUEL.stance.fades + 0.2, (d) => ({ x: d.mark ? 9 : 0, z: 0 }));
  assert.equal(duel.stance, 0);
});

test('a blow to the back is worth more', () => {
  assert.equal(isBehind(0, 0, 2), false);
  assert.equal(isBehind(0, 2, 0), false);
  assert.equal(isBehind(0, 0, -2), true);
  assert.ok(new BossDuel().worth(100, true) > 100);
});
