import type { Defence } from './blade-skills.ts';

/**
 * The arena fight with Myth@s: he marks the ground, he strikes the mark, and someone falls.
 * All numbers are [PLACEHOLDER] until playtested. This is the plain single fight only.
 */
export const DUEL = {
  bossHp: 14_400,
  heroHp: 1250,
  damage: 430,
  /** Metres. How wide the mark is drawn. */
  radius: 2.1,
  /** Metres. Who stands closer than this to its middle is hit: a foot on the edge is forgiven. */
  reach: 1.85,
  /** Seconds from the mark showing to the blow, and from the blow to the next mark. */
  calm: { windup: 1.4, pause: 2.2 },
  /** Below half health he is quicker. */
  angry: { windup: 1.1, pause: 1.5 },
  /** Seconds the fallen stay down before the fight starts over. */
  rest: 4.5,
  /** The plain roll: a short safe moment, then a recovery. */
  roll: { total: 0.75, safeFrom: 0.04, safeTo: 0.3, speed: 7.5, travel: 0.45, stamina: 20 },
  /** A blow taken on the raised blade still hurts this much of its worth. */
  blocked: 0.25,
  /** Hard blows shake his stance. Full, he reels and takes more; then nothing can shake him for a while. */
  stance: { full: 100, reels: 2.2, steady: 5, thrownBack: 55, worth: 1.35, waits: 3, fades: 12 },
  /** What a blow to his back is worth. */
  behind: 1.25,
} as const;

/**
 * 'hero-hit' stops the hero. A 'blocked' blow hurts a little, a 'braced' one hurts in full but stops nothing, and a
 * 'thrown-back' one costs the hero nothing and shakes the boss.
 */
export type DuelEvent = 'mark' | 'strike' | 'hero-hit' | 'blocked' | 'braced' | 'thrown-back' | 'reels' | 'lost' | 'restart';
export interface GroundMark {
  x: number;
  z: number;
  /** Seconds until the blow lands. */
  left: number;
  total: number;
}

/** The axe clip: up at 0.25 seconds, on the ground at 0.5, back in guard at 1.5. */
export const AXE = { up: 0.25, down: 0.5, end: 1.5 } as const;

/** He lifts the axe slowly while the ring fills, holds it, and brings it down exactly when the blow lands. */
export function axeTime(mark: GroundMark): number {
  const done = 1 - mark.left / mark.total;
  if (done < 0.72) return (done / 0.72) * AXE.up;
  return AXE.up + ((done - 0.72) / 0.28) * (AXE.down - AXE.up);
}

/** True when (x, z), measured from him, is at his back. `facing` is his turn around the upright axis. */
export function isBehind(facing: number, x: number, z: number): boolean {
  return Math.cos(Math.atan2(x, z) - facing) < -0.35;
}

export class BossDuel {
  bossHp: number = DUEL.bossHp;
  heroHp: number = DUEL.heroHp;
  outcome: 'won' | 'lost' | null = null;
  mark: GroundMark | null = null;
  /** How shaken he is, up to DUEL.stance.full. */
  stance = 0;
  private reeling = 0;
  private steady = 0;
  private sinceShaken = 0;
  private started = false;
  private pause = 0.8;
  private rest = 0;
  private rolling: number | null = null;

  get angry(): boolean {
    return this.bossHp < DUEL.bossHp / 2;
  }

  get isReeling(): boolean {
    return this.reeling > 0;
  }

  /** Seconds since he began to reel. */
  get reelTime(): number {
    return DUEL.stance.reels - this.reeling;
  }

  /** True for the while after reeling in which nothing shakes him. */
  get isSteady(): boolean {
    return this.steady > 0;
  }

  /** What a blow is worth against him right now. */
  worth(damage: number, fromBehind: boolean): number {
    return Math.round(damage * (fromBehind ? DUEL.behind : 1) * (this.isReeling ? DUEL.stance.worth : 1));
  }

  /** Shakes his stance. True when this is what makes him reel. */
  shake(shock: number): boolean {
    if (this.outcome || this.isReeling || this.isSteady || shock <= 0) return false;
    this.sinceShaken = 0;
    this.stance = Math.min(DUEL.stance.full, this.stance + shock);
    if (this.stance < DUEL.stance.full) return false;
    this.reeling = DUEL.stance.reels;
    this.mark = null;
    this.pause = 0.6;
    return true;
  }

  get isRolling(): boolean {
    return this.rolling !== null;
  }

  /** How far through the roll the hero is, from 0 to 1. */
  get rollProgress(): number {
    return (this.rolling ?? 0) / DUEL.roll.total;
  }

  /** How fast the roll carries the hero right now, in metres a second. */
  get rollSpeed(): number {
    return this.rolling !== null && this.rolling < DUEL.roll.travel ? DUEL.roll.speed : 0;
  }

  /** False while fallen or rolling, and once the fight is decided. */
  get canAct(): boolean {
    return this.outcome === null && this.rolling === null;
  }

  roll(): boolean {
    if (!this.canAct) return false;
    this.rolling = 0;
    return true;
  }

  /** A blow landed on him. The first one starts the fight. */
  hitBoss(damage: number): 'won' | null {
    if (this.outcome) return null;
    this.started = true;
    this.bossHp = Math.max(0, this.bossHp - damage);
    if (this.bossHp > 0) return null;
    this.end('won');
    return 'won';
  }

  /** `defence` is what the hero is doing against a blow at this moment. */
  step(dt: number, hero: { x: number; z: number }, defence: Defence = 'open'): DuelEvent[] {
    if (this.outcome) {
      if ((this.rest -= dt) > 0) return [];
      this.restart();
      return ['restart'];
    }
    if (this.rolling !== null && (this.rolling += dt) >= DUEL.roll.total) this.rolling = null;
    if (!this.started) return [];
    if (this.isReeling) {
      if ((this.reeling -= dt) > 0) return [];
      this.reeling = 0;
      this.stance = 0;
      this.steady = DUEL.stance.steady;
    }
    this.steady = Math.max(0, this.steady - dt);
    if ((this.sinceShaken += dt) > DUEL.stance.waits) this.stance = Math.max(0, this.stance - DUEL.stance.fades * dt);
    const pace = this.angry ? DUEL.angry : DUEL.calm;
    if (!this.mark) {
      if ((this.pause -= dt) > 0) return [];
      this.mark = { x: hero.x, z: hero.z, left: pace.windup, total: pace.windup };
      return ['mark'];
    }
    if ((this.mark.left -= dt) > 0) return [];
    const caught = Math.hypot(hero.x - this.mark.x, hero.z - this.mark.z) < DUEL.reach && !this.isSafe;
    this.mark = null;
    this.pause = pace.pause;
    if (!caught || defence === 'safe') return ['strike'];
    if (defence === 'parry') return this.shake(DUEL.stance.thrownBack) ? ['strike', 'thrown-back', 'reels'] : ['strike', 'thrown-back'];
    this.heroHp = Math.max(0, this.heroHp - Math.round(DUEL.damage * (defence === 'block' ? DUEL.blocked : 1)));
    if (this.heroHp > 0) return ['strike', defence === 'block' ? 'blocked' : defence === 'armour' ? 'braced' : 'hero-hit'];
    this.end('lost');
    return ['strike', 'hero-hit', 'lost'];
  }

  private get isSafe(): boolean {
    return this.rolling !== null && this.rolling >= DUEL.roll.safeFrom && this.rolling <= DUEL.roll.safeTo;
  }

  private end(outcome: 'won' | 'lost'): void {
    this.outcome = outcome;
    this.rest = DUEL.rest;
    this.mark = null;
    this.rolling = null;
    this.stance = this.reeling = this.steady = 0;
  }

  private restart(): void {
    this.bossHp = DUEL.bossHp;
    this.heroHp = DUEL.heroHp;
    this.outcome = null;
    this.started = false;
    this.pause = 0.8;
  }
}
