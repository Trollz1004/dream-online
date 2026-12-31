/**
 * DREAM Engine — Oathcall Revenge acceptance tests.
 * Every bullet of docs/gdd/15-oathcall-revenge.md section 6 (founder ruling 2026-12-31),
 * plus the section 2 rules assigned to this lane:
 *   - second kill while an unused revenge is held adds nothing
 *   - the killer sees a warning with the number of people coming
 *   - a bully kill costs the victim no experience, gold or items
 *   - a hunt already running is allowed to finish after the 7 days pass
 *   - the 18% bonus applies only after a bully kill (even one-on-one gives none)
 * The clock is always passed in (nowSec). The computer clock is never read.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OathcallTownshipServer,
  DEFAULT_OATHCALL_TUNING,
} from '../src/engine/combat/oathcall-system.ts';

const DAY_SEC = 7 * 24 * 60 * 60; // 604800

/** Registers the standard cast: a bully, the victim, trusted friends, a stranger. */
function setupCast(
  server: OathcallTownshipServer,
  victimLevel = 20,
  victimGear = 95,
  friendsSayYes = true
) {
  server.registerPlayer({
    id: 'bully',
    name: 'Dread',
    level: 90,
    gearScore: 500,
    position: { x: 25, y: 0, z: -18 },
    zoneId: 'zone_emerald_shoals',
  });
  server.registerPlayer({
    id: 'victim',
    name: 'Nova',
    level: victimLevel,
    gearScore: victimGear,
    position: { x: -40, y: 0, z: 30 },
    zoneId: 'zone_emerald_shoals',
    social: {
      partyIds: ['ally_1', 'ally_2'],
      guildId: 'guild_guardians',
      guildMemberIds: ['ally_3', 'ally_4', 'ally_5', 'ally_6'],
      friendIds: ['ally_1'],
    },
  });
  for (let i = 1; i <= 6; i++) {
    server.registerPlayer({ id: `ally_${i}`, name: `Guardian_${i}`, level: 88, gearScore: 490 });
    if (friendsSayYes) server.grantOathcallConsent(`ally_${i}`, 'victim');
  }
  server.registerPlayer({ id: 'stranger_99', name: 'RandomStranger', level: 90, gearScore: 500 });
}

/** The bully knocks the victim out in the open field (solo, whole-fight damage tracked). */
function bullyKill(server: OathcallTownshipServer, nowSec = 100): void {
  server.recordPlayerHitOnVictim('bully', 'victim', 999, nowSec - 2);
  const ko = server.recordPvpKnockout('bully', 'victim', nowSec);
  assert.equal(ko.ok, true, `expected bully mark, got: ${!ko.ok ? ko.reason : ''}`);
}

test('Rule: a failed hunt leaves the revenge unused, and it can start again after the wait', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  const start = server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
  assert.equal(start.ok, true);

  const fail = server.failOathcallHunt('bully', 'group_wiped', 130);
  assert.equal(fail.ok, true);

  // The revenge is still there: not used, just waiting.
  assert.equal(server.getRevengeState('victim', 'bully', 140), 'waiting');
  assert.equal(server.getActiveHunt('bully'), undefined);

  // Pressing Go during the 3 minute wait is refused.
  const duringWait = server.startOathcallHunt('victim', 'bully', ['ally_1'], 200);
  assert.equal(duringWait.ok, false);

  // After the full retry wait it works again (the hunt failed at t=130).
  const afterWait = server.startOathcallHunt('victim', 'bully', ['ally_1'], 130 + DEFAULT_OATHCALL_TUNING.retryWaitSec + 5);
  assert.equal(afterWait.ok, true, `expected retry after wait, got: ${!afterWait.ok ? afterWait.reason : ''}`);
});

test('Rule: a successful hunt uses the revenge, and a second start is refused', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  const start = server.startOathcallHunt('victim', 'bully', [], 120); // go alone
  assert.equal(start.ok, true);

  const kill = server.resolveOathcallHunt('bully', 'victim', 150); // the victim lands the killing blow
  assert.equal(kill.ok, true);
  if (kill.ok) assert.equal(kill.outcome, 'used');

  assert.equal(server.getRevengeState('victim', 'bully', 160), 'used');
  const second = server.startOathcallHunt('victim', 'bully', ['ally_1'], 170);
  assert.equal(second.ok, false, 'a used revenge cannot start again');
});

test('Rule: the victim arrives with the friends, and the victim can go alone', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  // With friends: the victim is moved too, not left behind.
  const withFriends = server.startOathcallHunt('victim', 'bully', ['ally_1', 'ally_2'], 120);
  assert.equal(withFriends.ok, true);
  if (withFriends.ok) {
    const victim = server.getPlayer('victim')!;
    assert.equal(victim.zoneId, 'zone_emerald_shoals'); // the killer's zone
    assert.ok(Math.abs(victim.position.x - 27.5) < 0.01, 'landed beside the killer, not at the old respawn');
    assert.equal(victim.position.z, -18);
    assert.ok(victim.activeArrivalShieldUntilSec > 120, 'victim gets the arrival shield');
    assert.ok(withFriends.hunt.groupIds.includes('victim'));
    assert.deepEqual(
      withFriends.hunt.groupIds.slice().sort(),
      ['ally_1', 'ally_2', 'victim'],
      'the whole group lands beside the killer'
    );
  }

  // Alone: zero friends is allowed.
  const server2 = new OathcallTownshipServer();
  setupCast(server2);
  bullyKill(server2, 100);
  const alone = server2.startOathcallHunt('victim', 'bully', [], 120);
  assert.equal(alone.ok, true, `going alone must be allowed, got: ${!alone.ok ? alone.reason : ''}`);
  if (alone.ok) assert.deepEqual(alone.hunt.groupIds, ['victim']);
});

test('Rule: a sixth friend, a stranger, or a friend who has not said yes is refused', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  const sixth = server.startOathcallHunt(
    'victim', 'bully',
    ['ally_1', 'ally_2', 'ally_3', 'ally_4', 'ally_5', 'ally_6'],
    120
  );
  assert.equal(sixth.ok, false, 'six friends exceed the cap of five');

  const stranger = server.startOathcallHunt('victim', 'bully', ['stranger_99'], 121);
  assert.equal(stranger.ok, false, 'strangers cannot answer an Oathcall');
  assert.equal(server.getActiveHunt('bully'), undefined, 'refused starts leave nothing running');

  // Trusted but silent: the yes must live in the rules code, not only on the screen.
  const silent = new OathcallTownshipServer();
  setupCast(silent, 20, 95, false); // friends registered but nobody said yes
  bullyKill(silent, 100);
  const noConsent = silent.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
  assert.equal(noConsent.ok, false, 'a friend who has not said yes to this victim is refused');
  silent.grantOathcallConsent('ally_1', 'victim');
  const afterYes = silent.startOathcallHunt('victim', 'bully', ['ally_1'], 125);
  assert.equal(afterYes.ok, true, 'the same friend is movable once they have said yes');
});

test('Rule: a killer in a safe area (or offline) cannot be reached, and that attempt costs nothing', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  server.getPlayer('bully')!.zoneId = 'zone_sanctuary_harbor';
  const safeStart = server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
  assert.equal(safeStart.ok, false);
  assert.equal(server.getRevengeState('victim', 'bully', 121), 'ready', 'nothing is used');
  const victim = server.getPlayer('victim')!;
  assert.equal(victim.retryNotBeforeSec, null, 'and there is no wait');
  assert.equal(victim.zoneId, 'zone_emerald_shoals', 'the victim was not moved');
  assert.equal(server.getActiveHunt('bully'), undefined);

  // Offline before Go: same refusal, no wait.
  server.getPlayer('bully')!.zoneId = 'zone_emerald_shoals';
  server.setPlayerOnline('bully', false);
  const offlineStart = server.startOathcallHunt('victim', 'bully', ['ally_1'], 122);
  assert.equal(offlineStart.ok, false);
  assert.equal(server.getPlayer('victim')!.retryNotBeforeSec, null, 'offline refusal sets no wait');
  assert.equal(server.getRevengeState('victim', 'bully', 123), 'ready');
});

test('Rule: each failure cause returns the revenge', () => {
  const causes = ['group_wiped', 'killer_reached_safe_area', 'time_out'] as const;
  for (const cause of causes) {
    const server = new OathcallTownshipServer();
    setupCast(server);
    bullyKill(server, 100);
    const start = server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
    assert.equal(start.ok, true, `setup for cause ${cause}`);
    const fail = server.failOathcallHunt('bully', cause, 130);
    assert.equal(fail.ok, true, `cause ${cause} must end the hunt`);
    if (fail.ok) assert.equal(fail.outcome, 'returned');
    assert.equal(server.getRevengeState('victim', 'bully', 140), 'waiting', `cause ${cause} keeps the revenge`);
    const retry = server.startOathcallHunt('victim', 'bully', ['ally_1'], 130 + DEFAULT_OATHCALL_TUNING.retryWaitSec + 10);
    assert.equal(retry.ok, true, `cause ${cause} allows a try again after the wait`);
  }

  // Outside kill: something outside the group kills the killer.
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);
  server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
  const outside = server.resolveOathcallHunt('bully', 'wild_monster_9', 140);
  assert.equal(outside.ok, true);
  if (outside.ok) assert.equal(outside.outcome, 'returned', 'an outsider kill returns the revenge');
  assert.equal(server.getRevengeState('victim', 'bully', 150), 'waiting');
});

test('Rule: a killer who disconnects during a hunt can still be beaten, and that uses the revenge', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
  server.setPlayerOnline('bully', false); // disconnects mid-hunt: no escape

  const beaten = server.resolveOathcallHunt('bully', 'ally_1', 200); // the character stays; a friend beats it
  assert.equal(beaten.ok, true, `beating the offline character must count, got: ${!beaten.ok ? beaten.reason : ''}`);
  if (beaten.ok) assert.equal(beaten.outcome, 'used');
  assert.equal(server.getRevengeState('victim', 'bully', 210), 'used');
});

test('Rule: a friend\'s killing blow counts; a monster\'s or an outsider\'s does not', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);
  server.startOathcallHunt('victim', 'bully', ['ally_2'], 120);
  const friendBlow = server.resolveOathcallHunt('bully', 'ally_2', 150);
  assert.equal(friendBlow.ok, true);
  if (friendBlow.ok) assert.equal(friendBlow.outcome, 'used', "a friend's killing blow counts");

  const server2 = new OathcallTownshipServer();
  setupCast(server2);
  bullyKill(server2, 100);
  server2.startOathcallHunt('victim', 'bully', ['ally_2'], 120);
  const monsterBlow = server2.resolveOathcallHunt('bully', 'crater_beast', 150);
  if (monsterBlow.ok) assert.equal(monsterBlow.outcome, 'returned', "a monster's killing blow does not use the revenge");
  assert.equal(server2.getRevengeState('victim', 'bully', 160), 'waiting', 'the revenge is kept');

  const server3 = new OathcallTownshipServer();
  setupCast(server3);
  bullyKill(server3, 100);
  server3.startOathcallHunt('victim', 'bully', ['ally_2'], 120);
  const outsiderBlow = server3.resolveOathcallHunt('bully', 'passerby_z', 150);
  if (outsiderBlow.ok) assert.equal(outsiderBlow.outcome, 'returned', "an outsider's killing blow does not use the revenge");
});

test('Rule: a three-player gang gives three separate revenges; using one leaves the other two', () => {
  const server = new OathcallTownshipServer();
  server.registerPlayer({ id: 'victim', name: 'Nova', level: 20, gearScore: 95, zoneId: 'zone_emerald_shoals' });
  server.registerPlayer({ id: 'gang_a', name: 'Ash', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server.registerPlayer({ id: 'gang_b', name: 'Briar', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server.registerPlayer({ id: 'gang_c', name: 'Cinder', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });

  // Whole-fight damage: A 60, B 30, C 5 (C lands the last hit).
  server.recordPlayerHitOnVictim('gang_a', 'victim', 60, 10);
  server.recordPlayerHitOnVictim('gang_b', 'victim', 30, 20);
  server.recordPlayerHitOnVictim('gang_c', 'victim', 5, 30);
  server.recordPlayerHitOnVictim('gang_a', 'victim', 0, 31); // keep the fight open with a touch
  const ko = server.recordPvpKnockout('gang_c', 'victim', 40);
  assert.equal(ko.ok, true);

  // Everyone Answers: one revenge per real participant; the last hitter counts even under 10%.
  assert.equal(server.getRevengeState('victim', 'gang_a', 45), 'ready');
  assert.equal(server.getRevengeState('victim', 'gang_b', 45), 'ready');
  assert.equal(server.getRevengeState('victim', 'gang_c', 45), 'ready', 'the last hitter always counts');

  // Using one leaves the other two.
  const huntA = server.startOathcallHunt('victim', 'gang_a', [], 60);
  assert.equal(huntA.ok, true);
  server.resolveOathcallHunt('gang_a', 'victim', 80);
  assert.equal(server.getRevengeState('victim', 'gang_a', 90), 'used');
  assert.equal(server.getRevengeState('victim', 'gang_b', 90), 'ready', 'gang_b still owes one');
  assert.equal(server.getRevengeState('victim', 'gang_c', 90), 'ready', 'gang_c still owes one');

  // A player under 10 percent who is not the last hitter gives none.
  const server2 = new OathcallTownshipServer();
  server2.registerPlayer({ id: 'victim', name: 'Nova', level: 20, gearScore: 95, zoneId: 'zone_emerald_shoals' });
  server2.registerPlayer({ id: 'big', name: 'Big', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server2.registerPlayer({ id: 'bit', name: 'Bit', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server2.recordPlayerHitOnVictim('big', 'victim', 95, 10);
  server2.recordPlayerHitOnVictim('bit', 'victim', 5, 20);
  const ko2 = server2.recordPvpKnockout('big', 'victim', 30);
  assert.equal(ko2.ok, true);
  assert.equal(server2.getRevengeState('victim', 'bit', 40), 'none', 'under 10 percent and not last hitter: no revenge');
  assert.equal(server2.getRevengeState('victim', 'big', 40), 'ready');
});

test('Rule: 80 percent early, then nothing for the last 40 seconds, still gives a revenge', () => {
  const server = new OathcallTownshipServer();
  server.registerPlayer({ id: 'victim', name: 'Nova', level: 20, gearScore: 95, zoneId: 'zone_emerald_shoals' });
  server.registerPlayer({ id: 'early', name: 'Early', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server.registerPlayer({ id: 'late', name: 'Late', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });

  // Early hits for 80 of 100 in the first seconds, then stops hitting forever.
  server.recordPlayerHitOnVictim('early', 'victim', 30, 1);
  server.recordPlayerHitOnVictim('early', 'victim', 50, 5);
  // Late keeps hitting for the last 40 seconds, so the fight never goes idle.
  server.recordPlayerHitOnVictim('late', 'victim', 10, 25);
  server.recordPlayerHitOnVictim('late', 'victim', 10, 55);
  const ko = server.recordPvpKnockout('late', 'victim', 65);
  assert.equal(ko.ok, true);

  // Whole-fight share: early did 80 of 100 -> one revenge, even though idle for the last 40 seconds.
  assert.equal(server.getRevengeState('victim', 'early', 70), 'ready', 'damage is counted over the whole fight');
  assert.equal(server.getRevengeState('victim', 'late', 70), 'ready', 'the last hitter always counts');
});

test('Rule: a second kill by the same player while one revenge is unused adds nothing; after use, a new kill does', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  const second = server.recordPvpKnockout('bully', 'victim', 140);
  assert.equal(second.ok, false, 'an unused revenge is not doubled by another kill');

  // Use it, then a new kill opens a new revenge.
  server.startOathcallHunt('victim', 'bully', [], 160);
  server.resolveOathcallHunt('bully', 'victim', 180);
  const third = server.recordPvpKnockout('bully', 'victim', 300);
  assert.equal(third.ok, true, `a kill after the revenge was used gives a fresh one, got: ${!third.ok ? third.reason : ''}`);
});

test('Rule: the killer sees a warning with the number of people coming', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  const alone = server.startOathcallHunt('victim', 'bully', [], 120);
  assert.equal(alone.ok, true);
  if (alone.ok) assert.equal(alone.hunt.warningBanner, 'Oathcall answered: 1 incoming');

  const server2 = new OathcallTownshipServer();
  setupCast(server2);
  bullyKill(server2, 100);
  const trio = server2.startOathcallHunt('victim', 'bully', ['ally_1', 'ally_2'], 120);
  assert.equal(trio.ok, true);
  if (trio.ok) assert.equal(trio.hunt.warningBanner, 'Oathcall answered: 3 incoming');
});

test('Rule: a bully kill costs the victim no experience, gold or items', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);

  const state = server.getRevengeRecord('victim', 'bully');
  assert.ok(state);
  assert.deepEqual(state!.victimPenaltyApplied, {
    xpLost: 0,
    goldLost: 0,
    itemsLost: 0,
    visualEffect: 'LIGHT_FLASH_RESPAWN',
  });
  assert.equal(state!.isBullyMark, true, '10 levels and 405 gear above is a bully');
});

test('Rule: the 18 percent bonus applies only after a bully kill; an even one-on-one gives none', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100); // level delta 70, gear delta 405 -> bully

  const bullyHunt = server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);
  assert.equal(bullyHunt.ok, true);
  if (bullyHunt.ok) assert.equal(bullyHunt.hunt.valorBuffPct, DEFAULT_OATHCALL_TUNING.bullyAllyValorBuffPct);

  // Even one-on-one: same levels, same gear.
  const server2 = new OathcallTownshipServer();
  server2.registerPlayer({ id: 'rival', name: 'Even', level: 50, gearScore: 300, zoneId: 'zone_emerald_shoals' });
  server2.registerPlayer({ id: 'victim', name: 'Nova', level: 50, gearScore: 300, zoneId: 'zone_emerald_shoals' });
  server2.recordPlayerHitOnVictim('rival', 'victim', 999, 98);
  const evenKo = server2.recordPvpKnockout('rival', 'victim', 100);
  assert.equal(evenKo.ok, true);
  if (evenKo.ok) {
    assert.equal(evenKo.mark.isBullyMark, false);
    assert.equal(evenKo.mark.allyValorBuffPct, 0, 'an even one-on-one gives no bonus');
    assert.equal(evenKo.mark.expiresAtSec - evenKo.mark.createdAtSec, DAY_SEC, 'and the revenge still lasts 7 days');
  }
  const evenHunt = server2.startOathcallHunt('victim', 'rival', [], 120);
  assert.equal(evenHunt.ok, true);
  if (evenHunt.ok) assert.equal(evenHunt.hunt.valorBuffPct, 0);
});

test('Rule: a hunt already running is allowed to finish after the 7 days pass', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100); // mark expires at 100 + 604800

  // Start just before expiry, resolve after expiry: the hunt finishes and the revenge is used.
  const start = server.startOathcallHunt('victim', 'bully', ['ally_1'], 100 + DAY_SEC - 10);
  assert.equal(start.ok, true);
  const done = server.resolveOathcallHunt('bully', 'ally_1', 100 + DAY_SEC + 120);
  assert.equal(done.ok, true);
  if (done.ok) assert.equal(done.outcome, 'used', 'a running hunt is allowed to finish');

  // But a revenge that expired while only ready cannot start.
  const server2 = new OathcallTownshipServer();
  setupCast(server2);
  bullyKill(server2, 100);
  const lateStart = server2.startOathcallHunt('victim', 'bully', ['ally_1'], 100 + DAY_SEC + 10);
  assert.equal(lateStart.ok, false, 'an expired revenge cannot start a hunt');
  assert.equal(server2.getRevengeState('victim', 'bully', 100 + DAY_SEC + 20), 'expired');
});

test('Rule: a revenge kill gives the killer nothing back, and hunters who die in the hunt gain nothing', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  bullyKill(server, 100);
  server.startOathcallHunt('victim', 'bully', ['ally_1'], 120);

  // The killer kills a hunter during the hunt: the hunter gains no revenge from it.
  const hunterKilled = server.recordPvpKnockout('bully', 'ally_1', 140);
  assert.equal(hunterKilled.ok, false, 'hunters who die in the hunt they joined gain nothing');

  // An outsider kills the killer during the hunt: the killer gains no revenge back.
  server.registerPlayer({ id: 'passerby_z', name: 'Passerby', level: 90, gearScore: 500 });
  const revengeBack = server.recordPvpKnockout('passerby_z', 'bully', 150);
  assert.equal(revengeBack.ok, false, 'a revenge kill never gives the killer a revenge back');

  // The hunt is still running and can still be won properly.
  const still = server.resolveOathcallHunt('bully', 'ally_1', 170);
  assert.equal(still.ok, true);
  if (still.ok) assert.equal(still.outcome, 'used');
});

test('Rule: a second hunt on the same killer is refused while one is running', () => {
  const server = new OathcallTownshipServer();
  setupCast(server);
  server.registerPlayer({ id: 'victim2', name: 'Rex', level: 30, gearScore: 120 });
  server.grantOathcallConsent('ally_1', 'victim2');

  bullyKill(server, 100);
  // victim2 also gets knocked out by the same bully.
  server.recordPlayerHitOnVictim('bully', 'victim2', 999, 198);
  server.recordPvpKnockout('bully', 'victim2', 200);
  assert.equal(server.getRevengeState('victim2', 'bully', 205), 'ready');

  const first = server.startOathcallHunt('victim', 'bully', ['ally_1'], 210);
  assert.equal(first.ok, true);

  const secondWhileRunning = server.startOathcallHunt('victim2', 'bully', ['ally_1'], 215);
  assert.equal(secondWhileRunning.ok, false, 'one killer faces one hunt at a time; the other waits');

  // After the first hunt ends, the next victim can go.
  server.resolveOathcallHunt('bully', 'victim', 240);
  const next = server.startOathcallHunt('victim2', 'bully', [], 300);
  assert.equal(next.ok, true, `after the hunt ends the waiting hunter may go, got: ${!next.ok ? next.reason : ''}`);
});

test('Rule: every number in section 2 comes from the tuning settings', () => {
  const tuning = {
    baseMarkDurationSec: 3600, // 1 hour revenge for this world
    gangDamageSharePct: 25, // "real part" raised to 25 percent
    gangFightIdleCutoffSec: 10, // a fight dies after 10 quiet seconds
    huntDurationSec: 60, // hunts last 60 seconds
    retryWaitSec: 5, // retry wait of 5 seconds
    maxAlliesPerCall: 2,
    arrivalShieldDurationSec: 1.0,
    bullyAllyValorBuffPct: 30,
  };
  const server = new OathcallTownshipServer(tuning);
  server.registerPlayer({ id: 'bully', name: 'Dread', level: 90, gearScore: 500, zoneId: 'zone_emerald_shoals' });
  server.registerPlayer({
    id: 'victim',
    name: 'Nova',
    level: 20,
    gearScore: 95,
    zoneId: 'zone_emerald_shoals',
    social: { partyIds: ['ally_1', 'ally_2'], guildId: null, guildMemberIds: [], friendIds: ['ally_3'] },
  });
  server.registerPlayer({ id: 'ally_1', name: 'One', level: 88, gearScore: 490 });
  server.registerPlayer({ id: 'ally_2', name: 'Two', level: 88, gearScore: 490 });
  server.registerPlayer({ id: 'ally_3', name: 'Three', level: 88, gearScore: 490 });
  server.grantOathcallConsent('ally_1', 'victim');

  // Duration and expiry follow the tuning.
  bullyKill(server, 100);
  const mark = server.getRevengeRecord('victim', 'bully')!;
  assert.equal(mark.expiresAtSec - mark.createdAtSec, tuning.baseMarkDurationSec);

  // Ally cap follows the tuning (3 friends chosen, cap 2).
  const overCap = server.startOathcallHunt('victim', 'bully', ['ally_1', 'ally_2', 'ally_3'], 110);
  assert.equal(overCap.ok, false);

  // Hunt length and valor buff follow the tuning.
  const hunt = server.startOathcallHunt('victim', 'bully', ['ally_1'], 115);
  assert.equal(hunt.ok, true);
  if (hunt.ok) {
    assert.equal(hunt.hunt.endsAtSec - hunt.hunt.startedAtSec, tuning.huntDurationSec);
    assert.equal(hunt.hunt.arrivalShieldSec, tuning.arrivalShieldDurationSec);
    assert.equal(hunt.hunt.valorBuffPct, tuning.bullyAllyValorBuffPct);
  }

  // Retry wait follows the tuning.
  server.failOathcallHunt('bully', 'group_wiped', 130);
  assert.equal(server.getRevengeState('victim', 'bully', 133), 'waiting');
  assert.equal(server.getRevengeState('victim', 'bully', 135 + 1), 'ready', 'wait ends after retryWaitSec');

  // Damage share follows the tuning (20 percent is under the 25 percent bar).
  const server2 = new OathcallTownshipServer(tuning);
  server2.registerPlayer({ id: 'victim', name: 'Nova', level: 20, gearScore: 95, zoneId: 'zone_emerald_shoals' });
  server2.registerPlayer({ id: 'main', name: 'Main', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server2.registerPlayer({ id: 'helper', name: 'Helper', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server2.recordPlayerHitOnVictim('main', 'victim', 80, 10);
  server2.recordPlayerHitOnVictim('helper', 'victim', 20, 15);
  server2.recordPvpKnockout('main', 'victim', 20);
  assert.equal(server2.getRevengeState('victim', 'helper', 25), 'none', '20 percent is under the 25 percent bar');

  // Idle cutoff follows the tuning: 10 quiet seconds close the fight, so old damage is not counted.
  const server3 = new OathcallTownshipServer(tuning);
  server3.registerPlayer({ id: 'victim', name: 'Nova', level: 20, gearScore: 95, zoneId: 'zone_emerald_shoals' });
  server3.registerPlayer({ id: 'gone', name: 'Gone', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server3.registerPlayer({ id: 'back', name: 'Back', level: 60, gearScore: 400, zoneId: 'zone_emerald_shoals' });
  server3.recordPlayerHitOnVictim('gone', 'victim', 90, 10);
  server3.recordPlayerHitOnVictim('back', 'victim', 10, 40); // 30s after the last hit: new fight
  server3.recordPvpKnockout('back', 'victim', 45);
  assert.equal(server3.getRevengeState('victim', 'gone', 50), 'none', 'the first fight was closed by the idle cutoff');
  assert.equal(server3.getRevengeState('victim', 'back', 50), 'ready');
});
