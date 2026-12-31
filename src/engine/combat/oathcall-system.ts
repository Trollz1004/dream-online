/**
 * DREAM Engine — Server-Authoritative Oathcall, Townships & Champion Regalia System
 * 100% Clean-Room World-Native Design (Founder Joshua Coleman)
 *
 * Rules Enforced (docs/gdd/15-oathcall-revenge.md, founder ruling 2026-12-31):
 * - Part 1 (Oathcall, player revenge):
 *   1. Any player who kills you outside a safe area owes you one revenge on that killer (default 7 days, tunable).
 *   2. Victim goes alone or brings up to 5 allies (tunable) strictly from their own Party, Guild, or Friends list
 *      (never strangers, and only after the friend has said yes — the yes lives here, not on the screen).
 *   3. The victim AND the answering allies travel to the killer's location (blocked if the killer is in a safe
 *      zone/town or offline BEFORE Go is pressed: nothing starts, nothing is used, no wait), each receives a
 *      2-second arrival shield that ends early on attacking, and the killer sees a warning with the number of
 *      people coming ("Oathcall answered: N incoming").
 *   4. A revenge is used up only when the killer dies to the group (a friend's killing blow counts; a monster's
 *      or an outsider's returns it). Disconnecting is no escape: the killer's character stays and can be beaten.
 *   5. Bully Rule: a kill is a bully kill when the killer is >= +10 levels or >= +150 gear above the victim, or
 *      two or more players killed the victim together. After a bully kill the group hits +18% harder during the
 *      hunt; an even one-on-one gives no bonus. The victim loses 0 XP / 0 gold / 0 items to a bully kill.
 *   6. Everyone Answers: a gang kill gives one revenge per real participant — at least the tunable share of the
 *      damage over the WHOLE fight (a fight ends once the tunable idle seconds pass with no player hitting the
 *      victim); the last hitter always counts.
 *   7. Hunt rules: a hunt lasts up to the tunable 5 minutes; one killer faces one hunt at a time; failures
 *      (group wiped, killer reaches a safe area, time out, outside kill) return the revenge after the tunable
 *      3-minute wait; successes consume it; revenges expire after the tunable 7 days but a running hunt may finish.
 *   8. Anti-Abuse: a revenge kill never gives the killer a revenge back; hunters who die in a hunt gain nothing;
 *      kills inside a hunt count for nothing; 1 active revenge per attacker-victim pair; a second kill while one
 *      is unused adds nothing (a new kill after use does); max 3 new revenges per pair per 30-min rolling window;
 *      immutable server-side audit log.
 *   9. Contested World-Boss Return: a wiped team can Oathcall back to a contested boss area once per fight (900s cooldown).
 *   10. Staff Parity: Founder & staff play on normal accounts with zero stat/gear boost, flagged in logs (`isStaffAccount`),
 *      and any attempt to invoke GM/admin powers in PvP is hard-rejected and logged.
 * - Part 2 (Townships):
 *   1. World townships contested via scheduled battles with advance guild sign-ups and fixed start/end windows.
 *   2. Holding guild sets an in-game gold trade tax capped at 33% (tunable), deposited strictly to the guild bank in
 *      in-game gold (never real money, never crypto/tokens).
 *   3. Holders must defend at the next scheduled battle (no permanent holds).
 *   4. Oathcall works inside active township battles so fallen guildmates can be called back in.
 * - Part 3 (Champion Regalia):
 *   1. Earned-only via winning township battles or top seasonal PvP rank. Never sold in mall, never tradeable, never token-gated.
 *   2. Original DREAM Sovereign Aether-Plate armor + slowly rotating Blue-Flame Holographic Floor Sigil.
 *   3. Strictly zero combat stats (`bonusAttack: 0, bonusDefense: 0, bonusHp: 0, bonusSpeed: 0`).
 *   4. Seasonal active regalia while holding title/rank; permanent compact Crest of Past Champions after season rotation.
 */

export interface OathcallTuningConfig {
  baseMarkDurationSec: number; // Default: 604800s (7 days) — how long an unused revenge lasts
  bullyLevelDeltaThreshold: number; // Default: 10 levels higher
  bullyGearDeltaThreshold: number; // Default: 150 gear score higher
  bullyAllyValorBuffPct: number; // Default: 18% (+18% damage/mitigation for the group during a bully hunt only)
  maxAlliesPerCall: number; // Default: 5 allies (0 allowed: go alone)
  arrivalShieldDurationSec: number; // Default: 2.0 seconds (ends early on attacking)
  gangDamageSharePct: number; // Default: 10 — min share of WHOLE-fight damage for a gang member to owe a revenge
  gangFightIdleCutoffSec: number; // Default: 30 — a fight ends once this many quiet seconds pass with no player hitting the victim
  huntDurationSec: number; // Default: 300 seconds (5 minutes) — max hunt length
  retryWaitSec: number; // Default: 180 seconds (3 minutes) — wait after a failed hunt (practice may tune it shorter)
  maxRemarksPerPairWindow: number; // Default: 3 new revenges per pair in rolling window
  pairRemarkWindowSec: number; // Default: 1800 seconds (30 minutes)
  bossFightReturnCooldownSec: number; // Default: 900 seconds (15 minutes, once per boss fight)
  townshipMaxTaxRatePct: number; // Default: 33% hard cap
  townshipBattleDurationSec: number; // Default: 3600 seconds (60 minutes)
  sigilRotationSpeedRadPerSec: number; // Default: 0.85 rad/sec slow ceremonial turn
}

export const DEFAULT_OATHCALL_TUNING: OathcallTuningConfig = {
  baseMarkDurationSec: 604800,
  bullyLevelDeltaThreshold: 10,
  bullyGearDeltaThreshold: 150,
  bullyAllyValorBuffPct: 18,
  maxAlliesPerCall: 5,
  arrivalShieldDurationSec: 2.0,
  gangDamageSharePct: 10,
  gangFightIdleCutoffSec: 30,
  huntDurationSec: 300,
  retryWaitSec: 180,
  maxRemarksPerPairWindow: 3,
  pairRemarkWindowSec: 1800,
  bossFightReturnCooldownSec: 900,
  townshipMaxTaxRatePct: 33,
  townshipBattleDurationSec: 3600,
  sigilRotationSpeedRadPerSec: 0.85,
};

/** Revenge lifecycle states (rules page section 3). `used` and `expired` are final. */
export type OathcallRevengeState = 'ready' | 'hunting' | 'used' | 'waiting' | 'expired';

export type ZoneSafetyType = 'pvp_open' | 'town_safe' | 'contested_boss' | 'township_battlefield';

export interface ZoneDescriptor {
  id: string;
  name: string;
  safety: ZoneSafetyType;
  townshipId?: string;
  bossId?: string;
}

export interface PlayerSocialGraph {
  partyIds: string[];
  guildId: string | null;
  guildMemberIds: string[];
  friendIds: string[];
}

export interface AuthoritativePlayerRecord {
  id: string;
  name: string;
  level: number;
  gearScore: number;
  baseStats: {
    maxHp: number;
    attack: number;
    defense: number;
  };
  position: { x: number; y: number; z: number };
  zoneId: string;
  social: PlayerSocialGraph;
  isStaffAccount: boolean;
  staffRoleLabel?: 'Founder' | 'Staff';
  activeArrivalShieldUntilSec: number;
  activeValorBuffPct: number;
  /** Says yes for a specific victim's Oathcall. Moved only after this. */
  consentedOathcallFrom: string[];
  /** Failure wait: no new hunt may start until this second. */
  retryNotBeforeSec: number | null;
  /** Offline killers cannot be hunted (before Go). Mid-hunt this changes nothing: the character stays. */
  isOnline: boolean;
  seasonPvpRank: number | null;
  pastChampionSeasons: string[];
}

export interface OathcallMark {
  markId: string;
  victimId: string;
  victimName: string;
  attackerId: string;
  attackerName: string;
  createdAtSec: number;
  expiresAtSec: number;
  zoneId: string;
  isTownshipBattle: boolean;
  isBullyMark: boolean;
  levelDelta: number;
  gearDelta: number;
  allyValorBuffPct: number;
  state: OathcallRevengeState;
  victimPenaltyApplied: {
    xpLost: 0;
    goldLost: 0;
    itemsLost: 0;
    visualEffect: 'LIGHT_FLASH_RESPAWN';
  };
  consumed: boolean;
}

/** One hunt running on a killer: the victim, their friends, the deadline and the killer's warning. */
export interface OathcallHuntRecord {
  huntId: string;
  markId: string;
  victimId: string;
  killerId: string;
  /** Everyone who landed beside the killer: the victim plus the friends. */
  groupIds: string[];
  destination: { x: number; y: number; z: number; zoneId: string };
  arrivalShieldSec: number;
  valorBuffPct: number;
  /** e.g. "Oathcall answered: 3 incoming" — the number of people coming. */
  warningBanner: string;
  startedAtSec: number;
  endsAtSec: number;
}

export interface ContestedBossOathcallEvent {
  eventId: string;
  bossId: string;
  fightInstanceId: string;
  callerId: string;
  returnedPartyIds: string[];
  arrivalShieldSec: number;
  destination: { x: number; y: number; z: number; zoneId: string };
  timestampSec: number;
}

export interface TownshipRecord {
  id: string;
  name: string;
  holdingGuildId: string | null;
  holdingGuildName: string | null;
  taxRatePct: number; // 0 .. 33%
  guildBankGold: number; // Strictly in-game gold
  nextBattleStartSec: number;
  nextBattleEndSec: number;
  registeredChallengerGuildIds: string[];
  activeBattleId: string | null;
  mustDefendAtNextBattle: boolean;
}

export interface TownshipTradeReceipt {
  townshipId: string;
  grossGold: number;
  taxRatePct: number;
  taxGoldCollected: number;
  sellerNetGold: number;
  guildBankGoldAfter: number;
  currency: 'IN_GAME_GOLD_ONLY';
}

export interface ChampionRegaliaGrant {
  playerId: string;
  playerName: string;
  seasonId: string;
  source: 'township_holder' | 'township_battle_winner' | 'top_pvp_rank';
  activeTitle: string;
  armorSetId: 'dream_sovereign_aether_plate';
  floorSigilId: 'blue_flame_holographic_sigil';
  isCurrentlyActive: boolean;
  hasPermanentPastChampionBadge: boolean;
  pastChampionSeasons: string[];
  tradeable: false;
  mallPurchasable: false;
  tokenReward: false;
  combatStats: {
    bonusAttack: 0;
    bonusDefense: 0;
    bonusHp: 0;
    bonusSpeed: 0;
  };
}

export interface ServerAuditLogEntry {
  seq: number;
  timestampSec: number;
  category:
    | 'OATHCALL_MARK_CREATED'
    | 'OATHCALL_ANSWERED'
    | 'OATHCALL_HUNT_ENDED'
    | 'OATHCALL_BOSS_RETURN'
    | 'OATHCALL_REJECTED'
    | 'STAFF_PARITY_ENFORCED'
    | 'TOWNSHIP_SIGNUP'
    | 'TOWNSHIP_BATTLE_STARTED'
    | 'TOWNSHIP_BATTLE_WON'
    | 'TOWNSHIP_TAX_UPDATED'
    | 'TOWNSHIP_TRADE_TAXED'
    | 'REGALIA_GRANTED'
    | 'REGALIA_REJECTED';
  actorId: string;
  isStaffActor: boolean;
  summary: string;
  metadata: Record<string, unknown>;
}

export class OathcallTownshipServer {
  tuning: OathcallTuningConfig;
  private players = new Map<string, AuthoritativePlayerRecord>();
  private zones = new Map<string, ZoneDescriptor>();
  private activeMarksByPair = new Map<string, OathcallMark>(); // key: `${victimId}::${attackerId}`
  private lastMarkByPair = new Map<string, OathcallMark>(); // every revenge ever issued, for state lookup
  private pairRemarkHistory = new Map<string, number[]>(); // key: `${victimId}::${attackerId}` -> timestamps
  /** Running hunts, one per killer at a time. */
  private huntsByKiller = new Map<string, OathcallHuntRecord>();
  /** Whole-fight damage tracking per victim (Everyone Answers). Cleared when a fight goes idle. */
  private fightStatsByVictim = new Map<
    string,
    { byAttacker: Map<string, number>; lastPlayerHitAtSec: number }
  >();
  private bossFightReturnUsed = new Set<string>(); // key: `${fightInstanceId}::${partyLeaderId}`
  private bossReturnCooldownByParty = new Map<string, number>(); // key: partyLeaderId -> lastUsedSec
  private townships = new Map<string, TownshipRecord>();
  private regaliaByPlayer = new Map<string, ChampionRegaliaGrant>();
  private auditLog: ServerAuditLogEntry[] = [];
  private seqCounter = 0;

  constructor(customTuning?: Partial<OathcallTuningConfig>) {
    this.tuning = { ...DEFAULT_OATHCALL_TUNING, ...customTuning };
    this.seedDefaultZonesAndTownships();
  }

  private seedDefaultZonesAndTownships(): void {
    const defaultZones: ZoneDescriptor[] = [
      { id: 'zone_emerald_shoals', name: 'Emerald Shoals Open Field', safety: 'pvp_open' },
      { id: 'zone_sanctuary_harbor', name: 'Sanctuary Harbor Haven', safety: 'town_safe' },
      {
        id: 'zone_sentinel_crater',
        name: 'Hollow Sentinel World-Boss Crater',
        safety: 'contested_boss',
        bossId: 'boss_hollow_sentinel',
      },
      {
        id: 'zone_sunspire_stronghold',
        name: 'Sunspire Township Stronghold',
        safety: 'township_battlefield',
        townshipId: 'township_sunspire',
      },
      {
        id: 'zone_ironvale_stronghold',
        name: 'Ironvale Township Stronghold',
        safety: 'township_battlefield',
        townshipId: 'township_ironvale',
      },
    ];
    for (const z of defaultZones) {
      this.zones.set(z.id, z);
    }

    const defaultTownships: TownshipRecord[] = [
      {
        id: 'township_sunspire',
        name: 'Sunspire Stronghold',
        holdingGuildId: null,
        holdingGuildName: null,
        taxRatePct: 10,
        guildBankGold: 0,
        nextBattleStartSec: 3600,
        nextBattleEndSec: 3600 + this.tuning.townshipBattleDurationSec,
        registeredChallengerGuildIds: [],
        activeBattleId: null,
        mustDefendAtNextBattle: false,
      },
      {
        id: 'township_ironvale',
        name: 'Ironvale Stronghold',
        holdingGuildId: null,
        holdingGuildName: null,
        taxRatePct: 8,
        guildBankGold: 0,
        nextBattleStartSec: 7200,
        nextBattleEndSec: 7200 + this.tuning.townshipBattleDurationSec,
        registeredChallengerGuildIds: [],
        activeBattleId: null,
        mustDefendAtNextBattle: false,
      },
    ];
    for (const t of defaultTownships) {
      this.townships.set(t.id, t);
    }
  }

  private logEvent(
    timestampSec: number,
    category: ServerAuditLogEntry['category'],
    actorId: string,
    summary: string,
    metadata: Record<string, unknown> = {}
  ): void {
    const player = this.players.get(actorId);
    const isStaffActor = Boolean(player?.isStaffAccount);
    this.seqCounter += 1;
    this.auditLog.push({
      seq: this.seqCounter,
      timestampSec,
      category,
      actorId,
      isStaffActor,
      summary,
      metadata: {
        ...metadata,
        staffAccountFlag: isStaffActor ? player?.staffRoleLabel || 'Staff' : false,
      },
    });
  }

  getAuditLog(): readonly ServerAuditLogEntry[] {
    return this.auditLog;
  }

  updateTuning(patch: Partial<OathcallTuningConfig>): OathcallTuningConfig {
    this.tuning = { ...this.tuning, ...patch };
    return { ...this.tuning };
  }

  /**
   * Registers a player on the server.
   * Rule 1.7: Staff and Founder accounts use standard stat/gear formulas with zero boost,
   * and are flagged in server logs.
   */
  registerPlayer(input: {
    id: string;
    name: string;
    level: number;
    gearScore: number;
    position?: { x: number; y: number; z: number };
    zoneId?: string;
    social?: Partial<PlayerSocialGraph>;
    isStaffAccount?: boolean;
    staffRoleLabel?: 'Founder' | 'Staff';
    seasonPvpRank?: number | null;
    pastChampionSeasons?: string[];
  }): AuthoritativePlayerRecord {
    // Standard level-based stat curve — identical for normal, staff, and founder accounts
    const standardHp = 100 + input.level * 12;
    const standardAttack = 15 + input.level * 3;
    const standardDefense = 10 + input.level * 2;

    const record: AuthoritativePlayerRecord = {
      id: input.id,
      name: input.name,
      level: input.level,
      gearScore: input.gearScore,
      baseStats: {
        maxHp: standardHp,
        attack: standardAttack,
        defense: standardDefense,
      },
      position: input.position ? { ...input.position } : { x: 0, y: 0, z: 0 },
      zoneId: input.zoneId || 'zone_emerald_shoals',
      social: {
        partyIds: input.social?.partyIds ? [...input.social.partyIds] : [],
        guildId: input.social?.guildId ?? null,
        guildMemberIds: input.social?.guildMemberIds ? [...input.social.guildMemberIds] : [],
        friendIds: input.social?.friendIds ? [...input.social.friendIds] : [],
      },
      isStaffAccount: Boolean(input.isStaffAccount),
      staffRoleLabel: input.staffRoleLabel,
      activeArrivalShieldUntilSec: 0,
      activeValorBuffPct: 0,
      consentedOathcallFrom: [],
      retryNotBeforeSec: null,
      isOnline: true,
      seasonPvpRank: input.seasonPvpRank ?? null,
      pastChampionSeasons: input.pastChampionSeasons ? [...input.pastChampionSeasons] : [],
    };

    this.players.set(record.id, record);
    if (record.isStaffAccount) {
      this.logEvent(
        0,
        'STAFF_PARITY_ENFORCED',
        record.id,
        `Staff account ${record.name} (${record.staffRoleLabel || 'Staff'}) registered with standard stats and zero GM PvP powers.`,
        { level: record.level, gearScore: record.gearScore, baseStats: record.baseStats }
      );
    }
    return record;
  }

  getPlayer(id: string): AuthoritativePlayerRecord | undefined {
    return this.players.get(id);
  }

  /** The killer (or anyone) goes offline. Before Go this blocks a hunt; mid-hunt it changes nothing. */
  setPlayerOnline(playerId: string, isOnline: boolean): void {
    const player = this.players.get(playerId);
    if (player) player.isOnline = isOnline;
  }

  /** A friend says yes to a specific victim's Oathcall. Without this yes they are never moved. */
  grantOathcallConsent(allyId: string, victimId: string): void {
    const ally = this.players.get(allyId);
    if (ally && !ally.consentedOathcallFrom.includes(victimId)) {
      ally.consentedOathcallFrom.push(victimId);
    }
  }

  /**
   * Records one player's hit on a victim for Everyone Answers damage shares.
   * A fight starts with the first player hit and is over once `gangFightIdleCutoffSec`
   * pass with no player hitting the victim: the next hit opens a fresh fight.
   */
  recordPlayerHitOnVictim(attackerId: string, victimId: string, damage: number, nowSec: number): void {
    if (damage <= 0) return;
    let stats = this.fightStatsByVictim.get(victimId);
    if (!stats || nowSec - stats.lastPlayerHitAtSec > this.tuning.gangFightIdleCutoffSec) {
      stats = { byAttacker: new Map(), lastPlayerHitAtSec: nowSec };
      this.fightStatsByVictim.set(victimId, stats);
    }
    stats.byAttacker.set(attackerId, (stats.byAttacker.get(attackerId) || 0) + damage);
    stats.lastPlayerHitAtSec = nowSec;
  }

  /** Reads the latest revenge record held by a victim on a killer (for UI cards and tests). */
  getRevengeRecord(victimId: string, attackerId: string): OathcallMark | undefined {
    return this.lastMarkByPair.get(`${victimId}::${attackerId}`);
  }

  /** The revenge lifecycle state right now (rules page section 3). */
  getRevengeState(victimId: string, attackerId: string, nowSec: number): OathcallRevengeState | 'none' {
    const mark = this.lastMarkByPair.get(`${victimId}::${attackerId}`);
    if (!mark) return 'none';
    if (mark.state === 'used') return 'used';
    if (mark.state === 'hunting') return 'hunting'; // a running hunt is allowed to finish, even past 7 days
    if (mark.expiresAtSec <= nowSec) return 'expired';
    if (mark.state === 'waiting') {
      const victim = this.players.get(victimId);
      if (victim?.retryNotBeforeSec != null && nowSec < victim.retryNotBeforeSec) return 'waiting';
      return 'ready';
    }
    return 'ready';
  }

  /** The hunt currently running on a killer, if any. */
  getActiveHunt(killerId: string): OathcallHuntRecord | undefined {
    return this.huntsByKiller.get(killerId);
  }

  /**
   * Rule 1.7: Hard-blocks any attempt to invoke GM/admin powers or stat overrides in PvP.
   */
  attemptStaffPvpPower(actorId: string, requestedPower: string, nowSec: number): { allowed: false; reason: string } {
    const reason = 'GM powers, stat boosts, and cooldown overrides are permanently disabled in PvP for all staff and founder accounts.';
    this.logEvent(nowSec, 'STAFF_PARITY_ENFORCED', actorId, `Blocked GM PvP action "${requestedPower}": ${reason}`, {
      requestedPower,
    });
    return { allowed: false, reason };
  }

  /**
   * Records a player-vs-player knockout (a clean flash of light and respawn, zero blood/gore).
   * Every real participant of the kill owes the victim a revenge (Everyone Answers): at least
   * `gangDamageSharePct` of the WHOLE-fight damage, and the last hitter always counts. A gang kill
   * (two or more players together) is always a bully kill. A second kill while an unused revenge
   * is held adds nothing. A revenge lasts `baseMarkDurationSec` (default 7 days).
   */
  recordPvpKnockout(
    attackerId: string,
    victimId: string,
    nowSec: number
  ): { ok: true; mark: OathcallMark } | { ok: false; reason: string } {
    const attacker = this.players.get(attackerId);
    const victim = this.players.get(victimId);
    if (!attacker || !victim) {
      return { ok: false, reason: 'Unknown attacker or victim.' };
    }
    if (attackerId === victimId) {
      return { ok: false, reason: 'Self-knockout cannot generate an Oathcall mark.' };
    }

    const zone = this.zones.get(victim.zoneId);
    if (!zone || zone.safety === 'town_safe') {
      this.logEvent(nowSec, 'OATHCALL_REJECTED', victimId, 'Knockout in safe zone cannot create Oathcall mark.', {
        zoneId: victim.zoneId,
      });
      return { ok: false, reason: 'Zone is not PvP-enabled.' };
    }

    // Hunt anti-abuse: kills made inside a hunt, by either side, give nothing.
    // A revenge kill never gives the killer a revenge back, and hunters who die in a hunt
    // they chose to join get no new revenge from it.
    for (const hunt of this.huntsByKiller.values()) {
      const involved =
        hunt.victimId === victimId ||
        hunt.victimId === attackerId ||
        hunt.killerId === victimId ||
        hunt.killerId === attackerId ||
        hunt.groupIds.includes(victimId) ||
        hunt.groupIds.includes(attackerId);
      if (involved) {
        this.logEvent(
          nowSec,
          'OATHCALL_REJECTED',
          victimId,
          'Kills made inside a hunt give nothing to either side: no new revenges, no revenge back.',
          { huntId: hunt.huntId, killerId: hunt.killerId }
        );
        return { ok: false, reason: 'No revenges are created during a hunt, in either direction.' };
      }
    }

    // Everyone Answers: real part means at least gangDamageSharePct of the whole-fight damage.
    // A fight starts with the first player hit and is over once gangFightIdleCutoffSec pass
    // with no player hitting the victim. The last hitter always counts.
    const stats = this.fightStatsByVictim.get(victimId);
    const participants: string[] = [];
    if (stats && nowSec - stats.lastPlayerHitAtSec <= this.tuning.gangFightIdleCutoffSec) {
      let totalDamage = 0;
      const entries: Array<{ id: string; dmg: number }> = [];
      for (const [id, dmg] of stats.byAttacker) {
        if (dmg > 0) {
          entries.push({ id, dmg });
          totalDamage += dmg;
        }
      }
      for (const entry of entries) {
        if ((entry.dmg / totalDamage) * 100 >= this.tuning.gangDamageSharePct) {
          participants.push(entry.id);
        }
      }
    }
    if (!participants.includes(attackerId)) participants.push(attackerId);

    const isGangKill = participants.length >= 2;

    let killerMark: OathcallMark | null = null;
    for (const participantId of participants) {
      const participant = this.players.get(participantId);
      if (!participant) continue;
      const pairKey = `${victimId}::${participantId}`;

      // One active revenge per attacker-victim pair: a second kill while one is unused adds nothing.
      const existing = this.activeMarksByPair.get(pairKey);
      if (existing && !existing.consumed && existing.expiresAtSec > nowSec) {
        this.logEvent(
          nowSec,
          'OATHCALL_REJECTED',
          victimId,
          `An unused revenge already exists on ${participant.name} for ${victim.name}; the second kill adds nothing.`,
          { existingMarkId: existing.markId }
        );
        continue;
      }

      // Max 3 new revenges per pair in the rolling window (stop endless feuds and farming).
      const history = (this.pairRemarkHistory.get(pairKey) || []).filter(
        (t) => nowSec - t <= this.tuning.pairRemarkWindowSec
      );
      if (history.length >= this.tuning.maxRemarksPerPairWindow) {
        this.logEvent(
          nowSec,
          'OATHCALL_REJECTED',
          victimId,
          `Re-mark cap (${this.tuning.maxRemarksPerPairWindow}) reached between ${victim.name} and ${participant.name}.`,
          { windowSec: this.tuning.pairRemarkWindowSec }
        );
        continue;
      }

      const levelDelta = participant.level - victim.level;
      const gearDelta = participant.gearScore - victim.gearScore;
      const isBullyMark =
        isGangKill ||
        levelDelta >= this.tuning.bullyLevelDeltaThreshold ||
        gearDelta >= this.tuning.bullyGearDeltaThreshold;

      const allyValorBuffPct = isBullyMark ? this.tuning.bullyAllyValorBuffPct : 0;

      const mark: OathcallMark = {
        markId: `oath_${victimId}_${participantId}_${Math.round(nowSec * 1000)}`,
        victimId,
        victimName: victim.name,
        attackerId: participantId,
        attackerName: participant.name,
        createdAtSec: nowSec,
        expiresAtSec: nowSec + this.tuning.baseMarkDurationSec,
        zoneId: victim.zoneId,
        isTownshipBattle: zone.safety === 'township_battlefield',
        isBullyMark,
        levelDelta,
        gearDelta,
        allyValorBuffPct,
        state: 'ready',
        victimPenaltyApplied: {
          xpLost: 0,
          goldLost: 0,
          itemsLost: 0,
          visualEffect: 'LIGHT_FLASH_RESPAWN',
        },
        consumed: false,
      };

      history.push(nowSec);
      this.pairRemarkHistory.set(pairKey, history);
      this.activeMarksByPair.set(pairKey, mark);
      this.lastMarkByPair.set(pairKey, mark);

      this.logEvent(
        nowSec,
        'OATHCALL_MARK_CREATED',
        victimId,
        `Revenge owed by ${participant.name} for ${this.tuning.baseMarkDurationSec}s (Bully=${isBullyMark}, ValorBuff=+${allyValorBuffPct}%, Gang=${isGangKill}).`,
        {
          markId: mark.markId,
          attackerId: participantId,
          victimId,
          isBullyMark,
          allyValorBuffPct,
          isGangKill,
          isTownshipBattle: mark.isTownshipBattle,
        }
      );

      if (participantId === attackerId) killerMark = mark;
    }

    // The fight is over: clear the damage ledger.
    this.fightStatsByVictim.delete(victimId);

    if (!killerMark) {
      return {
        ok: false,
        reason: 'No new revenge was owed by the last hitter (an unused one is already held, or the re-mark cap applies).',
      };
    }
    return { ok: true, mark: killerMark };
  }

  /**
   * Rule 3 (rules page): the victim — alone or with up to `maxAlliesPerCall` friends who said yes —
   * goes straight to the killer alongside their friends. Nothing is used yet: the revenge is spent
   * only when the killer dies to the group. A killer in a safe area or offline BEFORE Go is pressed
   * is refused: nothing starts, nothing is used and there is no wait.
   */
  startOathcallHunt(
    victimId: string,
    killerId: string,
    chosenAllyIds: string[],
    nowSec: number
  ): { ok: true; hunt: OathcallHuntRecord } | { ok: false; reason: string } {
    const victim = this.players.get(victimId);
    const killer = this.players.get(killerId);
    if (!victim || !killer) {
      return { ok: false, reason: 'Unknown victim or killer.' };
    }
    if (victimId === killerId) {
      return { ok: false, reason: 'You cannot hunt yourself.' };
    }

    const pairKey = `${victimId}::${killerId}`;
    const mark = this.activeMarksByPair.get(pairKey) ?? this.lastMarkByPair.get(pairKey);
    if (!mark || mark.consumed || mark.state === 'used') {
      return { ok: false, reason: 'No unused revenge is held on this killer.' };
    }
    if (mark.state === 'hunting') {
      return { ok: false, reason: 'A hunt is already running on this killer.' };
    }
    if (mark.expiresAtSec <= nowSec) {
      mark.state = 'expired';
      this.logEvent(nowSec, 'OATHCALL_REJECTED', victimId, 'The revenge expired after 7 days.', {
        markId: mark.markId,
      });
      return { ok: false, reason: 'This revenge has expired.' };
    }
    if (victim.retryNotBeforeSec !== null && nowSec < victim.retryNotBeforeSec) {
      this.logEvent(nowSec, 'OATHCALL_REJECTED', victimId, 'The retry wait after a failed hunt is still running.', {
        retryNotBeforeSec: victim.retryNotBeforeSec,
      });
      return {
        ok: false,
        reason: `You must wait ${Math.ceil(victim.retryNotBeforeSec - nowSec)} seconds before trying again.`,
      };
    }

    // A killer in a safe area cannot be reached. Nothing starts, nothing is used, no wait.
    const killerZone = this.zones.get(killer.zoneId);
    if (!killerZone || killerZone.safety === 'town_safe') {
      this.logEvent(
        nowSec,
        'OATHCALL_REJECTED',
        victimId,
        `Go refused: ${killer.name} is inside safe zone ${killer.zoneId}.`,
        { killerZoneId: killer.zoneId }
      );
      return {
        ok: false,
        reason: 'The killer is inside a safe area. Nothing starts, nothing is used and there is no wait.',
      };
    }

    // A killer who is offline before Go: nothing starts, nothing is used, no wait.
    if (!killer.isOnline) {
      this.logEvent(nowSec, 'OATHCALL_REJECTED', victimId, `Go refused: ${killer.name} is offline.`, {});
      return {
        ok: false,
        reason: 'The killer is offline. Nothing starts, nothing is used and there is no wait.',
      };
    }

    // One killer faces one hunt at a time. Anyone else with a revenge on them waits.
    if (this.huntsByKiller.has(killerId)) {
      return { ok: false, reason: 'This killer already faces a hunt. The other hunters wait.' };
    }

    // Go alone (zero friends) or bring up to `maxAlliesPerCall` trusted friends who said yes.
    const uniqueAllies = Array.from(new Set(chosenAllyIds)).filter((id) => id !== victimId && id !== killerId);
    if (uniqueAllies.length > this.tuning.maxAlliesPerCall) {
      this.logEvent(
        nowSec,
        'OATHCALL_REJECTED',
        victimId,
        `Selected ${uniqueAllies.length} friends, exceeding max cap of ${this.tuning.maxAlliesPerCall}.`,
        { requestedCount: uniqueAllies.length }
      );
      return {
        ok: false,
        reason: `Cannot bring more than ${this.tuning.maxAlliesPerCall} friends on a hunt.`,
      };
    }

    const trustedSet = new Set<string>([
      ...victim.social.partyIds,
      ...victim.social.guildMemberIds,
      ...victim.social.friendIds,
    ]);
    for (const allyId of uniqueAllies) {
      if (!trustedSet.has(allyId)) {
        this.logEvent(
          nowSec,
          'OATHCALL_REJECTED',
          victimId,
          `Rejected stranger ${allyId}: not in victim's party, guild, or friends list.`,
          { strangerId: allyId }
        );
        return {
          ok: false,
          reason: `Ally ${allyId} is not in your party, guild, or friends list. Strangers cannot answer Oathcall.`,
        };
      }
      const ally = this.players.get(allyId);
      if (!ally) {
        return { ok: false, reason: `Ally ${allyId} is not online.` };
      }
      // The yes lives in the rules code, not only on the screen.
      if (!ally.consentedOathcallFrom.includes(victimId)) {
        this.logEvent(
          nowSec,
          'OATHCALL_REJECTED',
          victimId,
          `Rejected ${ally.name}: has not said yes to this Oathcall.`,
          { allyId }
        );
        return { ok: false, reason: `Ally ${ally.name} has not said yes to this hunt.` };
      }
    }

    // The victim AND the friends land beside the killer. Each gets the arrival shield,
    // which ends early if they attack.
    const groupIds = [victimId, ...uniqueAllies];
    for (let i = 0; i < groupIds.length; i++) {
      const member = this.players.get(groupIds[i])!;
      const angle = (i / groupIds.length) * Math.PI * 2;
      member.zoneId = killer.zoneId;
      member.position = {
        x: Number((killer.position.x + Math.cos(angle) * 2.5).toFixed(2)),
        y: killer.position.y,
        z: Number((killer.position.z + Math.sin(angle) * 2.5).toFixed(2)),
      };
      member.activeArrivalShieldUntilSec = nowSec + this.tuning.arrivalShieldDurationSec;
      member.activeValorBuffPct = mark.allyValorBuffPct;
    }

    const hunt: OathcallHuntRecord = {
      huntId: `hunt_${victimId}_${killerId}_${Math.round(nowSec * 1000)}`,
      markId: mark.markId,
      victimId,
      killerId,
      groupIds,
      destination: {
        x: killer.position.x,
        y: killer.position.y,
        z: killer.position.z,
        zoneId: killer.zoneId,
      },
      arrivalShieldSec: this.tuning.arrivalShieldDurationSec,
      valorBuffPct: mark.allyValorBuffPct,
      warningBanner: `Oathcall answered: ${groupIds.length} incoming`,
      startedAtSec: nowSec,
      endsAtSec: nowSec + this.tuning.huntDurationSec,
    };

    this.huntsByKiller.set(killerId, hunt);
    mark.state = 'hunting';
    victim.retryNotBeforeSec = null;

    const arrivingNames = groupIds.map((id) => this.players.get(id)!.name);
    this.logEvent(
      nowSec,
      'OATHCALL_ANSWERED',
      victimId,
      `${victim.name}'s hunt on ${killer.name} started by ${arrivingNames.join(', ')} -> "${hunt.warningBanner}".`,
      {
        huntId: hunt.huntId,
        markId: mark.markId,
        killerId,
        groupIds,
        arrivalShieldSec: hunt.arrivalShieldSec,
        valorBuffPct: hunt.valorBuffPct,
      }
    );

    return { ok: true, hunt };
  }

  /**
   * The killer dies during the hunt. A killing blow from the victim or any friend uses the
   * revenge up. A monster's or an outsider's blow returns the revenge (after the retry wait).
   * Disconnecting is no escape: an offline killer's character stays and can be beaten.
   */
  resolveOathcallHunt(
    killerId: string,
    killedById: string | null,
    nowSec: number
  ): { ok: true; outcome: 'used' | 'returned' } | { ok: false; reason: string } {
    const hunt = this.huntsByKiller.get(killerId);
    if (!hunt) {
      return { ok: false, reason: 'No hunt is running on this killer.' };
    }
    const victim = this.players.get(hunt.victimId);
    if (!victim) {
      return { ok: false, reason: 'Unknown victim.' };
    }
    const pairKey = `${hunt.victimId}::${killerId}`;
    const mark = this.lastMarkByPair.get(pairKey);
    if (!mark) {
      return { ok: false, reason: 'No revenge record found for this hunt.' };
    }

    if (killedById !== null && hunt.groupIds.includes(killedById)) {
      // Success: the killer died to the group. The revenge is used up and cannot repeat.
      mark.state = 'used';
      mark.consumed = true;
      this.activeMarksByPair.delete(pairKey);
      this.huntsByKiller.delete(killerId);
      this.logEvent(
        nowSec,
        'OATHCALL_HUNT_ENDED',
        hunt.victimId,
        `${killerId} died to the group; the revenge is used up and cannot repeat.`,
        { huntId: hunt.huntId, markId: mark.markId, killedById }
      );
      return { ok: true, outcome: 'used' };
    }

    // Something outside the group killed the killer: the revenge is kept, after the retry wait.
    mark.state = 'waiting';
    victim.retryNotBeforeSec = nowSec + this.tuning.retryWaitSec;
    this.huntsByKiller.delete(killerId);
    this.logEvent(
      nowSec,
      'OATHCALL_HUNT_ENDED',
      hunt.victimId,
      `An outside killer (${killedById ?? 'unknown'}) ended the hunt; the revenge is kept after the retry wait.`,
      { huntId: hunt.huntId, markId: mark.markId, killedById }
    );
    return { ok: true, outcome: 'returned' };
  }

  /**
   * A hunt failure: everyone in the group is down, the killer reaches a safe area, or time runs
   * out. The revenge is kept; the victim waits `retryWaitSec` before trying again.
   */
  failOathcallHunt(
    killerId: string,
    cause: 'group_wiped' | 'killer_reached_safe_area' | 'time_out',
    nowSec: number
  ): { ok: true; outcome: 'returned' } | { ok: false; reason: string } {
    const hunt = this.huntsByKiller.get(killerId);
    if (!hunt) {
      return { ok: false, reason: 'No hunt is running on this killer.' };
    }
    const victim = this.players.get(hunt.victimId);
    if (!victim) {
      return { ok: false, reason: 'Unknown victim.' };
    }
    const pairKey = `${hunt.victimId}::${killerId}`;
    const mark = this.lastMarkByPair.get(pairKey);
    if (mark) {
      mark.state = 'waiting';
    }
    victim.retryNotBeforeSec = nowSec + this.tuning.retryWaitSec;
    this.huntsByKiller.delete(killerId);
    this.logEvent(
      nowSec,
      'OATHCALL_HUNT_ENDED',
      hunt.victimId,
      `Hunt failed (${cause}); the revenge is kept after the retry wait.`,
      { huntId: hunt.huntId, cause }
    );
    return { ok: true, outcome: 'returned' };
  }

  /**
   * Rule 1.5: Contested World-Boss Fight Return.
   * A wiped team can Oathcall back to the contested boss area once per fight (with tunable cooldown).
   */
  triggerBossFightPartyOathcall(
    callerId: string,
    bossZoneId: string,
    fightInstanceId: string,
    bossPosition: { x: number; y: number; z: number },
    nowSec: number
  ): { ok: true; event: ContestedBossOathcallEvent } | { ok: false; reason: string } {
    const caller = this.players.get(callerId);
    if (!caller) {
      return { ok: false, reason: 'Unknown caller.' };
    }
    const zone = this.zones.get(bossZoneId);
    if (!zone || zone.safety !== 'contested_boss' || !zone.bossId) {
      return { ok: false, reason: 'Target zone is not a contested world-boss area.' };
    }

    const fightKey = `${fightInstanceId}::${callerId}`;
    if (this.bossFightReturnUsed.has(fightKey)) {
      this.logEvent(
        nowSec,
        'OATHCALL_REJECTED',
        callerId,
        `Team already used their one Oathcall return for boss fight ${fightInstanceId}.`,
        { fightInstanceId }
      );
      return { ok: false, reason: 'Your team has already used its Oathcall return for this boss fight.' };
    }

    const lastUsed = this.bossReturnCooldownByParty.get(callerId);
    if (lastUsed !== undefined && nowSec - lastUsed < this.tuning.bossFightReturnCooldownSec) {
      return { ok: false, reason: 'Contested boss Oathcall return is on cooldown.' };
    }

    const partyIds = Array.from(new Set([callerId, ...caller.social.partyIds])).slice(
      0,
      this.tuning.maxAlliesPerCall + 1
    );
    for (const pid of partyIds) {
      const member = this.players.get(pid);
      if (member) {
        member.zoneId = bossZoneId;
        member.position = { ...bossPosition };
        member.activeArrivalShieldUntilSec = nowSec + this.tuning.arrivalShieldDurationSec;
      }
    }

    this.bossFightReturnUsed.add(fightKey);
    this.bossReturnCooldownByParty.set(callerId, nowSec);

    const event: ContestedBossOathcallEvent = {
      eventId: `boss_return_${Math.round(nowSec * 1000)}`,
      bossId: zone.bossId,
      fightInstanceId,
      callerId,
      returnedPartyIds: partyIds,
      arrivalShieldSec: this.tuning.arrivalShieldDurationSec,
      destination: { ...bossPosition, zoneId: bossZoneId },
      timestampSec: nowSec,
    };

    this.logEvent(
      nowSec,
      'OATHCALL_BOSS_RETURN',
      callerId,
      `Party (${partyIds.length} members) Oathcalled back to contested world boss ${zone.bossId}.`,
      { fightInstanceId, returnedPartyIds: partyIds }
    );

    return { ok: true, event };
  }

  // ===========================================================================
  // PART 2 — TOWNSHIPS (Scheduled Battles, 33% Gold-Only Tax Cap, Mandatory Defense)
  // ===========================================================================

  getTownship(townshipId: string): TownshipRecord | undefined {
    return this.townships.get(townshipId);
  }

  /**
   * Rule 2.1: Guilds sign up in advance before the scheduled battle start time.
   */
  registerGuildForTownshipBattle(
    townshipId: string,
    guildId: string,
    actorId: string,
    nowSec: number
  ): { ok: true; township: TownshipRecord } | { ok: false; reason: string } {
    const t = this.townships.get(townshipId);
    if (!t) return { ok: false, reason: 'Unknown township.' };
    if (nowSec >= t.nextBattleStartSec) {
      return { ok: false, reason: 'Advance sign-up window has closed for this scheduled battle.' };
    }
    if (!t.registeredChallengerGuildIds.includes(guildId)) {
      t.registeredChallengerGuildIds.push(guildId);
    }
    this.logEvent(nowSec, 'TOWNSHIP_SIGNUP', actorId, `Guild ${guildId} signed up for ${t.name} battle.`, {
      townshipId,
      guildId,
      battleStartSec: t.nextBattleStartSec,
    });
    return { ok: true, township: { ...t } };
  }

  /**
   * Rule 2.1: Battles run only at their fixed scheduled time window.
   */
  startScheduledTownshipBattle(
    townshipId: string,
    nowSec: number
  ): { ok: true; battleId: string } | { ok: false; reason: string } {
    const t = this.townships.get(townshipId);
    if (!t) return { ok: false, reason: 'Unknown township.' };
    if (nowSec < t.nextBattleStartSec || nowSec >= t.nextBattleEndSec) {
      return { ok: false, reason: 'Township battle can only start inside its fixed scheduled window.' };
    }
    t.activeBattleId = `battle_${townshipId}_${t.nextBattleStartSec}`;
    this.logEvent(nowSec, 'TOWNSHIP_BATTLE_STARTED', 'system', `Scheduled battle started for ${t.name}.`, {
      townshipId,
      battleId: t.activeBattleId,
    });
    return { ok: true, battleId: t.activeBattleId };
  }

  /**
   * Rule 2.1, 2.3 & Part 3: Winning a scheduled township battle transfers control,
   * schedules the mandatory next defense (no permanent holds), and grants earned-only Champion Regalia.
   */
  concludeTownshipBattle(
    townshipId: string,
    winningGuildId: string,
    winningGuildName: string,
    winningMemberIds: string[],
    seasonId: string,
    nowSec: number
  ): { ok: true; township: TownshipRecord; regaliaGrants: ChampionRegaliaGrant[] } | { ok: false; reason: string } {
    const t = this.townships.get(townshipId);
    if (!t) return { ok: false, reason: 'Unknown township.' };
    if (!t.activeBattleId) {
      return { ok: false, reason: 'No active scheduled battle is running for this township.' };
    }
    const isHolderDefending = t.holdingGuildId === winningGuildId;
    if (!isHolderDefending && !t.registeredChallengerGuildIds.includes(winningGuildId)) {
      return { ok: false, reason: 'Winning guild was not registered in advance for this township battle.' };
    }

    t.holdingGuildId = winningGuildId;
    t.holdingGuildName = winningGuildName;
    t.activeBattleId = null;
    t.registeredChallengerGuildIds = [];
    // Rule 2.3: Holders must defend at the next scheduled battle (no permanent holds)
    t.mustDefendAtNextBattle = true;
    t.nextBattleStartSec = nowSec + 86400; // Next scheduled cycle
    t.nextBattleEndSec = t.nextBattleStartSec + this.tuning.townshipBattleDurationSec;

    const grants: ChampionRegaliaGrant[] = [];
    for (const memberId of winningMemberIds) {
      const grant = this.grantEarnedChampionRegalia(
        memberId,
        seasonId,
        'township_battle_winner',
        `Archon Champion of ${t.name}`,
        nowSec
      );
      if (grant) grants.push(grant);
    }

    this.logEvent(
      nowSec,
      'TOWNSHIP_BATTLE_WON',
      winningMemberIds[0] || 'system',
      `Guild ${winningGuildName} won ${t.name}; mandatory defense scheduled at t=${t.nextBattleStartSec}s.`,
      { townshipId, winningGuildId, nextBattleStartSec: t.nextBattleStartSec }
    );

    return { ok: true, township: { ...t }, regaliaGrants: grants };
  }

  /**
   * Rule 2.2: Holding guild sets an in-game tax on trade in that township, capped at 33% (tunable).
   */
  setTownshipTaxRate(
    townshipId: string,
    guildId: string,
    requestedTaxPct: number,
    actorId: string,
    nowSec: number
  ): { ok: true; taxRatePct: number } | { ok: false; reason: string } {
    const t = this.townships.get(townshipId);
    if (!t) return { ok: false, reason: 'Unknown township.' };
    if (t.holdingGuildId !== guildId) {
      return { ok: false, reason: 'Only the holding guild may set the township tax rate.' };
    }
    if (requestedTaxPct < 0 || requestedTaxPct > this.tuning.townshipMaxTaxRatePct) {
      return {
        ok: false,
        reason: `Township tax rate must be between 0% and ${this.tuning.townshipMaxTaxRatePct}%.`,
      };
    }

    t.taxRatePct = requestedTaxPct;
    this.logEvent(
      nowSec,
      'TOWNSHIP_TAX_UPDATED',
      actorId,
      `Set ${t.name} trade tax to ${requestedTaxPct}% (cap ${this.tuning.townshipMaxTaxRatePct}%).`,
      { townshipId, guildId, taxRatePct: requestedTaxPct }
    );
    return { ok: true, taxRatePct: t.taxRatePct };
  }

  /**
   * Rule 2.2: Settles an in-game township trade and routes tax strictly to the holding guild's bank in in-game gold.
   * Rejects any real-money or token currency.
   */
  settleTownshipTrade(
    townshipId: string,
    grossAmount: number,
    currency: string,
    actorId: string,
    nowSec: number
  ): { ok: true; receipt: TownshipTradeReceipt } | { ok: false; reason: string } {
    if (currency !== 'IN_GAME_GOLD') {
      return {
        ok: false,
        reason: 'Township trade and taxes operate strictly in IN_GAME_GOLD — never real money or tokens.',
      };
    }
    const t = this.townships.get(townshipId);
    if (!t) return { ok: false, reason: 'Unknown township.' };
    if (grossAmount <= 0) return { ok: false, reason: 'Trade amount must be positive.' };

    const effectiveRate = t.holdingGuildId ? Math.min(this.tuning.townshipMaxTaxRatePct, t.taxRatePct) : 0;
    const taxGold = Math.floor((grossAmount * effectiveRate) / 100);
    const sellerNet = grossAmount - taxGold;
    t.guildBankGold += taxGold;

    const receipt: TownshipTradeReceipt = {
      townshipId,
      grossGold: grossAmount,
      taxRatePct: effectiveRate,
      taxGoldCollected: taxGold,
      sellerNetGold: sellerNet,
      guildBankGoldAfter: t.guildBankGold,
      currency: 'IN_GAME_GOLD_ONLY',
    };

    this.logEvent(
      nowSec,
      'TOWNSHIP_TRADE_TAXED',
      actorId,
      `Trade of ${grossAmount} gold in ${t.name}: ${taxGold} gold tax -> guild bank (${t.guildBankGold} total).`,
      { ...receipt }
    );
    return { ok: true, receipt };
  }

  // ===========================================================================
  // PART 3 — CHAMPION REGALIA (Earned-Only, Zero Stats, Seasonal + Past Badge)
  // ===========================================================================

  grantEarnedChampionRegalia(
    playerId: string,
    seasonId: string,
    source: ChampionRegaliaGrant['source'],
    activeTitle: string,
    nowSec: number
  ): ChampionRegaliaGrant | null {
    const player = this.players.get(playerId);
    if (!player) return null;

    if (!player.pastChampionSeasons.includes(seasonId)) {
      player.pastChampionSeasons.push(seasonId);
    }

    const grant: ChampionRegaliaGrant = {
      playerId,
      playerName: player.name,
      seasonId,
      source,
      activeTitle,
      armorSetId: 'dream_sovereign_aether_plate',
      floorSigilId: 'blue_flame_holographic_sigil',
      isCurrentlyActive: true,
      hasPermanentPastChampionBadge: true,
      pastChampionSeasons: [...player.pastChampionSeasons],
      tradeable: false,
      mallPurchasable: false,
      tokenReward: false,
      combatStats: {
        bonusAttack: 0,
        bonusDefense: 0,
        bonusHp: 0,
        bonusSpeed: 0,
      },
    };

    this.regaliaByPlayer.set(playerId, grant);
    this.logEvent(
      nowSec,
      'REGALIA_GRANTED',
      playerId,
      `Granted earned-only Champion Regalia (${activeTitle}) to ${player.name} with 0 combat stats.`,
      { seasonId, source }
    );
    return grant;
  }

  /**
   * Rule 3.1: Blocks any attempt to buy Champion Regalia in the Mall, trade it, or claim it via tokens.
   */
  attemptInvalidRegaliaAcquisition(
    playerId: string,
    method: 'mall_purchase' | 'player_trade' | 'token_claim',
    nowSec: number
  ): { allowed: false; reason: string } {
    const reason =
      'Champion Regalia is earned-only (winning township guild or top seasonal PvP rank) — never sold in the mall, never tradeable, and never a token reward.';
    this.logEvent(nowSec, 'REGALIA_REJECTED', playerId, `Blocked ${method} for Champion Regalia.`, { method });
    return { allowed: false, reason };
  }

  /**
   * Rule 3.4: Rotates the season. Champions who no longer hold a current title lose the active full floor sigil
   * but retain the permanent compact Past Champion badge.
   */
  rotateSeason(newSeasonId: string, newTopPvpPlayerIds: string[], nowSec: number): void {
    const newTopSet = new Set(newTopPvpPlayerIds);
    for (const [playerId, grant] of this.regaliaByPlayer.entries()) {
      if (newTopSet.has(playerId)) {
        grant.seasonId = newSeasonId;
        grant.isCurrentlyActive = true;
        if (!grant.pastChampionSeasons.includes(newSeasonId)) {
          grant.pastChampionSeasons.push(newSeasonId);
        }
      } else {
        grant.isCurrentlyActive = false;
        grant.hasPermanentPastChampionBadge = true;
      }
    }
    for (const pid of newTopPvpPlayerIds) {
      if (!this.regaliaByPlayer.has(pid)) {
        this.grantEarnedChampionRegalia(pid, newSeasonId, 'top_pvp_rank', `Season ${newSeasonId} Vanguard`, nowSec);
      }
    }
  }

  getRegalia(playerId: string): ChampionRegaliaGrant | undefined {
    return this.regaliaByPlayer.get(playerId);
  }
}

export interface OathcallDemoState {
  active: boolean;
  phase: 1 | 2 | 3 | 4;
  phaseTitle: string;
  phaseSubtitle: string;
  elapsedSec: number;
  victimName: string;
  victimLevel: number;
  victimGear: number;
  attackerName: string;
  attackerLevel: number;
  attackerGear: number;
  attackerHpPct: number;
  isBullyMark: boolean;
  markDurationLabel: string;
  valorBuffPct: number;
  warningBannerText: string | null;
  arrivalShieldRemainingSec: number;
  summonedAllies: Array<{
    id: string;
    name: string;
    level: number;
    position: [number, number, number];
    yaw: number;
    hasShield: boolean;
  }>;
  knockoutFlashAlpha: number;
  championRegaliaActive: boolean;
  townshipSummary: {
    name: string;
    holdingGuild: string;
    taxRatePct: number;
    guildBankGold: number;
    nextBattleWindow: string;
  };
}

