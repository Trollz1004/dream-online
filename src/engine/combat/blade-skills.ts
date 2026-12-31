import { Combo } from './combo.ts';

/**
 * The Knight's sword skills, from the combo grammar in docs/gdd/02-action-combat.md: a skill is a direction, an
 * optional Shift and an action key, and it starts the moment the action key goes down. No target is ever locked and
 * nothing attacks by itself: a blow lands only where the player aims it.
 *
 * Plain numbers and rules, no drawing, so a server can run the same file later.
 * Every number is [PLACEHOLDER] until playtested.
 */
export interface BladeSkill {
  id: string;
  /** Key sets that fire it, as Combo.resolve writes them. */
  sets: readonly string[];
  name: string;
  /** What it does, in plain words, for the skill list. */
  tells: string;
  icon: string;
  damage: number;
  /** Seconds: wind-up, the part that can hit, and the open part after it. */
  startup: number;
  active: number;
  recovery: number;
  stamina: number;
  /** Seconds from its start until it can be used again. */
  cooldown: number;
  /** Metres from the hero, and radians to either side of the aim. */
  reach: number;
  halfArc: number;
  /** Metres carried along the aim (forward) and to its right, between `from` and `to` seconds. */
  move?: { forward: number; right: number; from: number; to: number };
  /** Seconds, from its start, in which nothing can touch the hero. */
  safe?: readonly [number, number];
  /** Seconds in which a blow hurts but does not stop the skill. */
  armour?: readonly [number, number];
  /** How much it shakes the enemy's stance. */
  shock: number;
  /** Skills it flows into the moment its hitting part is over. Any other has to wait for half the recovery. */
  into: readonly string[];
}

const PI = Math.PI;
export const BLADE_SKILLS: readonly BladeSkill[] = [
  { id: 'light1', sets: ['LMB'], name: 'First Light', tells: 'Quick cut. Press again for the second and third.', icon: 'fang', damage: 190, startup: 0.09, active: 0.11, recovery: 0.3, stamina: 5, cooldown: 0, reach: 3.1, halfArc: 0.95, move: { forward: 0.5, right: 0, from: 0.03, to: 0.18 }, shock: 4, into: ['light2', 'heavy', 'rising', 'lunge', 'parting', 'slipLeft', 'slipRight', 'finisher'] },
  { id: 'light2', sets: [], name: 'Second Light', tells: 'The cut back.', icon: 'fang', damage: 220, startup: 0.08, active: 0.11, recovery: 0.32, stamina: 5, cooldown: 0, reach: 3.1, halfArc: 0.95, move: { forward: 0.5, right: 0, from: 0.02, to: 0.17 }, shock: 4, into: ['light3', 'heavy', 'rising', 'lunge', 'parting', 'slipLeft', 'slipRight', 'finisher'] },
  { id: 'light3', sets: [], name: 'Third Light', tells: 'The thrust that ends the chain.', icon: 'fang', damage: 330, startup: 0.13, active: 0.12, recovery: 0.4, stamina: 7, cooldown: 0, reach: 3.7, halfArc: 0.45, move: { forward: 1.1, right: 0, from: 0.08, to: 0.24 }, shock: 8, into: ['heavy', 'rising', 'wake', 'finisher', 'gate'] },
  { id: 'heavy', sets: ['RMB'], name: 'Sundown', tells: 'Slow, hard cut from above.', icon: 'viper', damage: 470, startup: 0.26, active: 0.12, recovery: 0.42, stamina: 14, cooldown: 0.9, reach: 3.3, halfArc: 0.6, move: { forward: 0.6, right: 0, from: 0.14, to: 0.34 }, shock: 16, into: ['light1', 'rising', 'wake', 'lunge', 'finisher'] },
  { id: 'opener', sets: ['W+RMB'], name: 'Long Sundown', tells: 'Leap in with the hard cut.', icon: 'viper', damage: 520, startup: 0.3, active: 0.13, recovery: 0.44, stamina: 18, cooldown: 3, reach: 3.3, halfArc: 0.6, move: { forward: 3, right: 0, from: 0.08, to: 0.36 }, armour: [0.1, 0.43], shock: 18, into: ['light1', 'rising', 'wake', 'finisher'] },
  { id: 'gate', sets: ['S+SHIFT+RMB'], name: 'Gatebreaker', tells: 'Hop back, then break his stance.', icon: 'viper', damage: 420, startup: 0.34, active: 0.12, recovery: 0.46, stamina: 20, cooldown: 5, reach: 4.4, halfArc: 0.55, move: { forward: -1.6, right: 0, from: 0.02, to: 0.24 }, safe: [0.03, 0.2], shock: 38, into: ['lunge', 'rush', 'finisher'] },
  { id: 'lunge', sets: ['W+F'], name: 'Dream Lunge', tells: 'Thrust that carries you to him.', icon: 'lunge', damage: 340, startup: 0.08, active: 0.24, recovery: 0.24, stamina: 14, cooldown: 3, reach: 3.4, halfArc: 0.4, move: { forward: 4.5, right: 0, from: 0.05, to: 0.3 }, shock: 8, into: ['light1', 'light2', 'heavy', 'rising', 'wake', 'finisher'] },
  { id: 'rush', sets: ['W+SHIFT+F'], name: 'Daybreak Rush', tells: 'The long rush. Blows cannot stop it.', icon: 'lunge', damage: 480, startup: 0.14, active: 0.3, recovery: 0.36, stamina: 24, cooldown: 7, reach: 3.4, halfArc: 0.55, move: { forward: 7.5, right: 0, from: 0.08, to: 0.42 }, armour: [0.05, 0.44], shock: 20, into: ['light1', 'rising', 'wake', 'finisher'] },
  { id: 'rising', sets: ['F'], name: 'Rising Cut', tells: 'From the ground up, close in.', icon: 'rise', damage: 360, startup: 0.12, active: 0.12, recovery: 0.34, stamina: 11, cooldown: 2.5, reach: 3, halfArc: 0.65, shock: 14, into: ['light1', 'heavy', 'wake', 'finisher', 'slipLeft', 'slipRight'] },
  { id: 'wake', sets: ['S+F'], name: 'Wake Cut', tells: 'Low spin. Hits all around you.', icon: 'whirl', damage: 390, startup: 0.12, active: 0.24, recovery: 0.34, stamina: 15, cooldown: 4, reach: 3.2, halfArc: PI, shock: 10, into: ['light1', 'heavy', 'lunge', 'finisher'] },
  { id: 'parting', sets: ['S+LMB'], name: 'Parting Cut', tells: 'Cut him as you step away.', icon: 'fang', damage: 260, startup: 0.07, active: 0.12, recovery: 0.28, stamina: 9, cooldown: 1.2, reach: 3.5, halfArc: 0.8, move: { forward: -2.4, right: 0, from: 0.08, to: 0.3 }, shock: 5, into: ['lunge', 'rush', 'opener', 'finisher'] },
  { id: 'slipLeft', sets: ['A+SHIFT+LMB'], name: 'Slip Cut', tells: 'Slide left through a blow and cut.', icon: 'viper', damage: 300, startup: 0.16, active: 0.14, recovery: 0.3, stamina: 18, cooldown: 1.6, reach: 3.5, halfArc: 1, move: { forward: 0.3, right: -2.7, from: 0.02, to: 0.24 }, safe: [0.04, 0.24], shock: 6, into: ['light1', 'light2', 'heavy', 'lunge', 'rising', 'finisher'] },
  { id: 'slipRight', sets: ['D+SHIFT+LMB'], name: 'Slip Cut', tells: 'Slide right through a blow and cut.', icon: 'viper', damage: 300, startup: 0.16, active: 0.14, recovery: 0.3, stamina: 18, cooldown: 1.6, reach: 3.5, halfArc: 1, move: { forward: 0.3, right: 2.7, from: 0.02, to: 0.24 }, safe: [0.04, 0.24], shock: 6, into: ['light1', 'light2', 'heavy', 'lunge', 'rising', 'finisher'] },
  { id: 'dashLeft', sets: ['A+SHIFT+Q'], name: 'Dash', tells: 'Dash left. Nothing can touch you midway.', icon: 'roll', damage: 0, startup: 0.05, active: 0.27, recovery: 0.2, stamina: 22, cooldown: 0.9, reach: 0, halfArc: 0, move: { forward: 0, right: -4, from: 0.02, to: 0.32 }, safe: [0.05, 0.32], shock: 0, into: ['light1', 'lunge', 'rush', 'opener', 'heavy', 'rising'] },
  { id: 'dashRight', sets: ['D+SHIFT+Q'], name: 'Dash', tells: 'Dash right. Nothing can touch you midway.', icon: 'roll', damage: 0, startup: 0.05, active: 0.27, recovery: 0.2, stamina: 22, cooldown: 0.9, reach: 0, halfArc: 0, move: { forward: 0, right: 4, from: 0.02, to: 0.32 }, safe: [0.05, 0.32], shock: 0, into: ['light1', 'lunge', 'rush', 'opener', 'heavy', 'rising'] },
  { id: 'dashBack', sets: ['S+SHIFT+Q'], name: 'Dash', tells: 'Dash back. Nothing can touch you midway.', icon: 'roll', damage: 0, startup: 0.05, active: 0.27, recovery: 0.2, stamina: 22, cooldown: 0.9, reach: 0, halfArc: 0, move: { forward: -4, right: 0, from: 0.02, to: 0.32 }, safe: [0.05, 0.32], shock: 0, into: ['light1', 'lunge', 'rush', 'opener', 'heavy', 'rising'] },
  { id: 'guard', sets: ['Q'], name: 'Guard', tells: 'Hold to block. Raise it at the last moment to throw his blow back.', icon: 'guard', damage: 0, startup: 0.05, active: 0.4, recovery: 0.16, stamina: 6, cooldown: 0.5, reach: 0, halfArc: 0, shock: 0, into: ['light1', 'rising', 'heavy', 'finisher', 'dashLeft', 'dashRight', 'dashBack'] },
  { id: 'shoulder', sets: ['E'], name: 'Shoulder', tells: 'Ram him. Shakes his stance.', icon: 'ram', damage: 150, startup: 0.1, active: 0.12, recovery: 0.28, stamina: 12, cooldown: 4, reach: 2.6, halfArc: 0.6, move: { forward: 1.4, right: 0, from: 0.04, to: 0.22 }, armour: [0, 0.22], shock: 26, into: ['light1', 'rising', 'heavy', 'finisher'] },
  { id: 'finisher', sets: ['R'], name: 'Half Awake', tells: 'The great turning cut. Best at the end of a chain.', icon: 'flame', damage: 760, startup: 0.3, active: 0.2, recovery: 0.55, stamina: 28, cooldown: 9, reach: 4, halfArc: 1.5, move: { forward: 1.2, right: 0, from: 0.2, to: 0.45 }, armour: [0.1, 0.5], shock: 24, into: [] },
];

const byId = new Map(BLADE_SKILLS.map((s) => [s.id, s]));
const bySet = new Map(BLADE_SKILLS.flatMap((s) => s.sets.map((set) => [set, s] as const)));
export const bladeSkill = (id: string): BladeSkill => byId.get(id)!;
export const lengthOf = (s: BladeSkill): number => s.startup + s.active + s.recovery;

/**
 * The skill these keys fire. A set that has no skill of its own yet fires the nearest plainer one (first without Shift,
 * then without the direction), so an action key always does something. When it gets its own skill, that one wins.
 */
export function skillFor(direction: string, shift: boolean, action: string): BladeSkill | null {
  return bySet.get(Combo.resolve(direction, shift, action))
    ?? bySet.get(Combo.resolve(direction, false, action))
    ?? bySet.get(Combo.resolve('', false, action))
    ?? null;
}

export const STAMINA = { max: 100, back: 26, waits: 0.45 } as const;
/** A press this many seconds early is remembered and fires as soon as it can. */
const REMEMBERED = 0.22;
/** A guard raised this shortly before the blow throws it back. */
const PARRY = 0.2;
/** Each new blow of one unbroken chain adds this much damage, up to the most. */
const CHAIN = { step: 0.08, most: 0.56, breaks: 0.7 } as const;

export type Defence = 'open' | 'armour' | 'block' | 'parry' | 'safe';

export class BladeFight {
  stamina: number = STAMINA.max;
  skill: BladeSkill | null = null;
  /** Seconds since the skill began. */
  time = 0;
  /** Counts every skill begun, so the drawing knows a new one from the last. */
  count = 0;
  /** Blows landed in one unbroken chain. */
  chain = 0;
  private hasHit = false;
  private isHolding = false;
  private pending: { skill: BladeSkill; left: number } | null = null;
  private readonly ready = new Map<string, number>();
  private sinceSpent: number = STAMINA.waits;
  private sinceHit = 0;

  /** Seconds until the skill can be used again. */
  cooldownLeft(s: BladeSkill): number {
    return this.ready.get(s.name) ?? 0;
  }

  isReady(s: BladeSkill): boolean {
    return this.cooldownLeft(s) <= 0 && this.stamina >= s.stamina;
  }

  /** The action key went down. True when the skill began at once. */
  press(direction: string, shift: boolean, action: string): boolean {
    const asked = skillFor(direction, shift, action);
    if (!asked) return false;
    if (asked.id === 'guard') this.isHolding = true; // any other skill leaves a held guard key held
    if (this.begin(asked)) return true;
    this.pending = { skill: asked, left: REMEMBERED };
    return false;
  }

  /** The guard key went down while the hero could not act. It counts as soon as he can. */
  hold(): void {
    this.isHolding = true;
  }

  /** The guard key came up. */
  release(): void {
    this.isHolding = false;
  }

  /** Something outside stopped the hero: a blow, a roll or a fall. A guard key still held stays held. */
  stop(): void {
    this.skill = null;
    this.pending = null;
  }

  /** Spends stamina on something that is not a skill, such as the plain roll. */
  spend(amount: number): boolean {
    if (this.stamina < amount) return false;
    this.stamina -= amount;
    this.sinceSpent = 0;
    return true;
  }

  /** True once the skill can be left for the roll. Only its hitting part cannot be broken off. */
  get canRoll(): boolean {
    return !this.skill || this.skill.id === 'guard' || this.time < this.skill.startup || this.time >= this.skill.startup + this.skill.active;
  }

  get defence(): Defence {
    const s = this.skill;
    if (!s) return 'open';
    if (s.id === 'guard') return this.time < s.startup || this.time >= s.startup + s.active ? 'open' : this.time < s.startup + PARRY ? 'parry' : 'block';
    const within = (span?: readonly [number, number]) => span !== undefined && this.time >= span[0] && this.time <= span[1];
    return within(s.safe) ? 'safe' : within(s.armour) ? 'armour' : 'open';
  }

  /** Lets time pass; `canAct` is false while a blow or a roll has him. Gives how far the skill carries the hero, along the aim and to its right. */
  step(dt: number, canAct = true): { forward: number; right: number } {
    for (const [name, left] of this.ready) this.ready.set(name, left - dt);
    this.sinceSpent += dt;
    if (this.sinceSpent > STAMINA.waits) this.stamina = Math.min(STAMINA.max, this.stamina + STAMINA.back * dt);
    // a chain waits behind the guard on purpose: holding against a blow should not cost what he built up
    if ((this.sinceHit += dt) > CHAIN.breaks && !this.skill) this.chain = 0;
    const carried = { forward: 0, right: 0 };
    const s = this.skill;
    if (s) {
      const before = this.time;
      this.time += dt;
      // a held guard stays up
      if (s.id === 'guard' && this.isHolding) this.time = Math.min(this.time, s.startup + s.active - 0.001);
      if (s.move) {
        const { from, to, forward, right } = s.move;
        const part = (t: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
        const share = part(this.time) - part(before);
        carried.forward = forward * share;
        carried.right = right * share;
      }
      if (this.time >= lengthOf(s)) this.skill = null;
    }
    if (this.pending) {
      if (this.begin(this.pending.skill)) this.pending = null;
      else if ((this.pending.left -= dt) <= 0) this.pending = null;
    }
    // held through the end of a swing or a blow, the guard rises the moment it can
    if (canAct && this.isHolding && !this.pending && this.skill?.id !== 'guard') this.begin(bladeSkill('guard')!);
    return carried;
  }

  /**
   * True once for each skill, in its hitting part, when the enemy stands where it is aimed.
   * `ahead` and `aside` are metres from the hero along the aim and across it; `size` is how wide the enemy is.
   */
  lands(ahead: number, aside: number, size: number): boolean {
    const s = this.skill;
    if (!s || !s.damage || this.hasHit || this.time < s.startup || this.time >= s.startup + s.active) return false;
    const distance = Math.hypot(ahead, aside);
    if (distance - size > s.reach) return false;
    // his body, not only his middle, can be hit
    const width = Math.asin(Math.min(1, size / Math.max(distance, size)));
    if (Math.abs(Math.atan2(aside, ahead)) - width > s.halfArc) return false;
    this.hasHit = true;
    this.chain += 1;
    this.sinceHit = 0;
    return true;
  }

  /** What the blow that just landed is worth. */
  get damage(): number {
    return Math.round((this.skill?.damage ?? 0) * (1 + Math.min(CHAIN.most, CHAIN.step * (this.chain - 1))));
  }

  private begin(asked: BladeSkill): boolean {
    const now = this.skill;
    let next = asked;
    if (now && asked.id === 'light1') next = now.id === 'light1' ? bladeSkill('light2') : now.id === 'light2' ? bladeSkill('light3') : asked;
    if (!this.isReady(next)) return false;
    if (now) {
      const free = now.startup + now.active;
      const from = now.id === 'guard' ? now.startup : now.into.includes(next.id) ? free : free + now.recovery / 2;
      if (this.time < from) return false;
    }
    this.spend(next.stamina);
    if (next.cooldown) this.ready.set(next.name, next.cooldown);
    this.skill = next;
    this.time = 0;
    this.count += 1;
    this.hasHit = false;
    this.pending = null;
    return true;
  }
}
