import * as THREE from 'three';
import { bladeSkill, lengthOf, type BladeSkill } from '../combat/blade-skills.ts';
import { findBone } from './coat-sim.ts';

/**
 * How a hero swings a sword. Each skill is a short path for the blade, written as a few poses; the arms, the back and
 * the legs of the shared skeleton follow it. So one path works on every hero, and its timing always matches the rules
 * in blade-skills.ts, because both read the same numbers.
 *
 * Every pose is in the hero's own space: x to the hero's left, y up, z ahead, in metres on a hero of normal size.
 */
interface Pose {
  /** Where the sword hand is, and where the blade points. */
  hand: V3;
  blade: V3;
  /** Degrees: the chest turned to the left, bent forward, and bent to the left. */
  turn: number;
  lean: number;
  side: number;
  /** Metres the hips sink and move ahead. */
  drop: number;
  ahead: number;
  /** Where the feet stand: x and z. */
  left: V2;
  right: V2;
  /** From 0 to 1: the other hand is on the grip too. */
  both: number;
  /** Degrees the whole body has spun to the left. */
  spin: number;
}
type V2 = readonly [number, number];
type V3 = readonly [number, number, number];

const STAND: Pose = { hand: [-0.3, 1.05, 0.28], blade: [0.1, 0.55, 0.83], turn: -12, lean: 4, side: 0, drop: 0.05, ahead: 0, left: [0.12, 0.2], right: [-0.16, -0.18], both: 0, spin: 0 };
const pose = (hand: V3, blade: V3, rest: Partial<Pose> = {}): Pose => ({ ...STAND, hand, blade, ...rest });

/** `at` counts in the skill's own parts: 0 to 1 is the wind-up, 1 to 2 the part that hits, 2 to 3 the recovery. */
interface Path {
  /** The way the blade turns, as an axis: it keeps the edge in front. */
  axis: V3;
  keys: readonly (readonly [at: number, pose: Pose])[];
}
const LUNGE = { left: [0.1, 0.62], right: [-0.16, -0.5] } as const;
const WIDE = { left: [0.26, 0.34], right: [-0.28, -0.3] } as const;

const PATHS: Record<string, Path> = {
  light1: { axis: [0.55, 0.83, 0], keys: [
    [0.7, pose([-0.42, 1.52, 0.02], [-0.35, 0.72, -0.6], { turn: -42, lean: -2, right: [-0.18, -0.3] })],
    [1.45, pose([-0.12, 1.36, 0.56], [-0.25, 0.12, 0.96], { turn: 6, lean: 10, drop: 0.09, ahead: 0.08, ...WIDE })],
    [2, pose([0.3, 1.02, 0.4], [0.86, -0.38, 0.34], { turn: 44, lean: 15, drop: 0.11, ahead: 0.1, ...WIDE })],
    [2.35, pose([0.34, 1.0, 0.24], [0.86, -0.3, -0.4], { turn: 52, lean: 13, drop: 0.1, ahead: 0.08, ...WIDE })],
  ] },
  light2: { axis: [0.12, -0.99, 0], keys: [
    [0.6, pose([0.32, 1.2, 0.22], [0.75, 0.12, -0.64], { turn: 56, lean: 8, drop: 0.1, ahead: 0.05, ...WIDE })],
    [1.45, pose([-0.02, 1.24, 0.58], [0.3, 0.04, 0.95], { turn: 10, lean: 9, drop: 0.12, ahead: 0.1, left: [0.2, 0.2], right: [-0.22, 0.24] })],
    [2, pose([-0.52, 1.22, 0.3], [-0.95, 0.06, 0.3], { turn: -36, lean: 6, drop: 0.12, ahead: 0.08, left: [0.24, -0.22], right: [-0.2, 0.38] })],
    [2.35, pose([-0.56, 1.24, 0.12], [-0.86, 0.14, -0.48], { turn: -46, lean: 5, drop: 0.1, ahead: 0.06, left: [0.24, -0.22], right: [-0.2, 0.38] })],
  ] },
  light3: { axis: [1, 0, 0], keys: [
    [0.75, pose([-0.42, 1.16, -0.08], [0.16, 0.06, 0.98], { turn: -56, lean: 0, drop: 0.12, ahead: -0.1, left: [0.12, 0.25], right: [-0.2, -0.35] })],
    [1.35, pose([-0.1, 1.02, 0.8], [0.04, 0.05, 1], { turn: 18, lean: 18, drop: 0.22, ahead: 0.24, ...LUNGE })],
    [2.2, pose([-0.1, 1.0, 0.82], [0.04, 0.03, 1], { turn: 20, lean: 19, drop: 0.23, ahead: 0.25, ...LUNGE })],
  ] },
  heavy: { axis: [1, 0.12, 0], keys: [
    [0.8, pose([-0.12, 1.86, 0.06], [-0.12, 0.42, -0.9], { turn: -16, lean: -14, drop: 0.02, ahead: -0.04, both: 1, right: [-0.2, -0.34] })],
    [1.4, pose([-0.06, 1.52, 0.52], [-0.04, 0.55, 0.83], { turn: 0, lean: 12, drop: 0.12, ahead: 0.1, both: 1, ...WIDE })],
    [2, pose([0.02, 0.86, 0.52], [0.06, -0.42, 0.9], { turn: 10, lean: 34, drop: 0.24, ahead: 0.16, both: 1, left: [0.2, 0.5], right: [-0.2, -0.36] })],
    [2.4, pose([0.04, 0.8, 0.5], [0.08, -0.52, 0.85], { turn: 10, lean: 36, drop: 0.25, ahead: 0.16, both: 1, left: [0.2, 0.5], right: [-0.2, -0.36] })],
  ] },
  rising: { axis: [-0.93, 0.36, 0], keys: [
    [0.75, pose([-0.42, 0.84, 0], [-0.4, -0.5, -0.76], { turn: -52, lean: 26, drop: 0.24, ahead: 0, ...WIDE })],
    [1.4, pose([-0.08, 1.08, 0.58], [-0.08, -0.05, 1], { turn: 0, lean: 12, drop: 0.16, ahead: 0.1, ...WIDE })],
    [2, pose([0.16, 1.8, 0.34], [0.28, 0.94, 0.18], { turn: 30, lean: -10, drop: 0, ahead: 0.08, left: [0.16, 0.3], right: [-0.16, -0.12] })],
    [2.4, pose([0.18, 1.86, 0.2], [0.34, 0.86, -0.38], { turn: 34, lean: -14, drop: 0, ahead: 0.06, left: [0.16, 0.3], right: [-0.16, -0.12] })],
  ] },
  wake: { axis: [0, 1, 0], keys: [
    [0.8, pose([-0.5, 0.95, -0.02], [-0.72, -0.18, -0.67], { turn: -46, lean: 20, drop: 0.22, ...WIDE })],
    [1.1, pose([-0.56, 0.92, 0.3], [-0.9, -0.2, 0.3], { turn: -16, lean: 22, drop: 0.26, spin: 30, ...WIDE })],
    [2, pose([-0.5, 0.95, 0.34], [-0.86, -0.12, 0.46], { turn: -6, lean: 18, drop: 0.24, spin: 340, ...WIDE })],
    [2.4, pose([-0.4, 1.0, 0.38], [-0.6, 0.02, 0.8], { turn: 6, lean: 12, drop: 0.16, spin: 360, ...WIDE })],
  ] },
  parting: { axis: [0.2, -0.98, 0], keys: [
    [0.7, pose([0.28, 1.16, 0.26], [0.86, 0.02, -0.4], { turn: 46, lean: 12, drop: 0.1, ...WIDE })],
    [1.45, pose([-0.04, 1.16, 0.6], [0.24, 0, 0.97], { turn: 6, lean: 6, drop: 0.12, ahead: -0.05, left: [0.18, 0.4], right: [-0.18, -0.3] })],
    [2, pose([-0.5, 1.12, 0.34], [-0.9, -0.06, 0.42], { turn: -30, lean: -4, drop: 0.12, ahead: -0.12, left: [0.18, 0.42], right: [-0.2, -0.42] })],
    [2.4, pose([-0.5, 1.1, 0.24], [-0.94, 0.02, 0.1], { turn: -36, lean: -4, drop: 0.12, ahead: -0.12, left: [0.18, 0.42], right: [-0.2, -0.42] })],
  ] },
  shoulder: { axis: [1, 0, 0], keys: [
    [0.7, pose([-0.42, 0.95, -0.12], [-0.3, -0.3, -0.9], { turn: -62, lean: 14, drop: 0.16, ahead: -0.04 })],
    [1.3, pose([-0.4, 0.95, -0.2], [-0.3, -0.25, -0.92], { turn: -74, lean: 26, drop: 0.22, ahead: 0.26, ...LUNGE })],
    [2.3, pose([-0.4, 0.96, -0.16], [-0.3, -0.2, -0.92], { turn: -66, lean: 20, drop: 0.2, ahead: 0.22, ...LUNGE })],
  ] },
  guard: { axis: [-0.3, 0.3, -1], keys: [
    [1, pose([-0.24, 1.02, 0.44], [0.62, 0.74, 0.26], { turn: -14, lean: 8, drop: 0.12, both: 1, ...WIDE })],
    [2, pose([-0.24, 1.02, 0.44], [0.62, 0.74, 0.26], { turn: -14, lean: 8, drop: 0.12, both: 1, ...WIDE })],
  ] },
  finisher: { axis: [0.1, 0.99, 0], keys: [
    [0.45, pose([-0.4, 1.08, 0.04], [-0.5, 0.2, -0.84], { turn: -58, lean: 8, drop: 0.14, both: 1, ...WIDE })],
    [0.85, pose([-0.34, 1.08, 0.24], [-0.8, 0.16, -0.58], { turn: -50, lean: 10, drop: 0.18, both: 1, spin: 120, ...WIDE })],
    [1.5, pose([-0.06, 1.06, 0.56], [-0.2, 0.05, 0.98], { turn: 0, lean: 14, drop: 0.18, ahead: 0.1, both: 1, spin: 360, ...WIDE })],
    [2, pose([0.32, 1.0, 0.36], [0.94, -0.1, 0.32], { turn: 46, lean: 16, drop: 0.2, ahead: 0.12, both: 1, spin: 380, ...WIDE })],
    [2.4, pose([0.32, 1.0, 0.24], [0.86, 0, -0.5], { turn: 56, lean: 13, drop: 0.18, ahead: 0.1, both: 1, spin: 380, ...WIDE })],
    [3, pose([0.3, 1.1, 0.26], [0.7, 0.2, 0.5], { turn: 30, lean: 8, drop: 0.1, both: 0.4, spin: 360, ...WIDE })],
  ] },
  dash: { axis: [1, 0, 0], keys: [
    [1, pose([-0.44, 0.92, -0.1], [-0.3, -0.35, -0.88], { turn: -24, lean: 28, drop: 0.24, ...WIDE })],
    [2, pose([-0.42, 0.95, -0.04], [-0.3, -0.25, -0.9], { turn: -20, lean: 22, drop: 0.18, ...WIDE })],
  ] },
};
const leaning = (path: Path, change: Partial<Pose>): Path => ({ axis: path.axis, keys: path.keys.map(([at, p]) => [at, { ...p, ...change }]) });
/** Moves that share a swing, some with the body bent another way. */
const SAME: Record<string, Path> = {
  opener: PATHS.heavy,
  gate: PATHS.heavy,
  lunge: PATHS.light3,
  rush: PATHS.light1,
  slipLeft: leaning(PATHS.light1, { side: 20, drop: 0.2 }),
  slipRight: leaning(PATHS.light2, { side: -20, drop: 0.2 }),
  dashLeft: leaning(PATHS.dash, { side: 24, lean: 12 }),
  dashRight: leaning(PATHS.dash, { side: -24, lean: 12 }),
  dashBack: leaning(PATHS.dash, { lean: -4, left: [0.18, 0.46], right: [-0.2, -0.36] }),
};
export const bladePath = (id: string): Path => PATHS[id] ?? SAME[id];

/** Seconds since the skill began, for a place on its path. */
function secondsAt(skill: BladeSkill, at: number): number {
  const { startup, active, recovery } = skill;
  return at <= 1 ? at * startup : at <= 2 ? startup + (at - 1) * active : startup + active + (at - 2) * recovery;
}

const lerp = THREE.MathUtils.lerp;
const NUMBERS = ['turn', 'lean', 'side', 'drop', 'ahead', 'both', 'spin'] as const;

/** One moment of a swing, ready to be put on the bones. */
export class Moment {
  readonly hand = new THREE.Vector3();
  /** The sword's own turn: its blade along y, its edge along z. */
  readonly sword = new THREE.Quaternion();
  readonly left = new THREE.Vector2();
  readonly right = new THREE.Vector2();
  turn = 0;
  lean = 0;
  side = 0;
  drop = 0;
  ahead = 0;
  both = 0;
  spin = 0;

  copy(o: Moment): this {
    return this.mix(o, o, 0);
  }

  mix(a: Moment, b: Moment, t: number): this {
    this.hand.lerpVectors(a.hand, b.hand, t);
    this.sword.slerpQuaternions(a.sword, b.sword, t);
    this.left.lerpVectors(a.left, b.left, t);
    this.right.lerpVectors(a.right, b.right, t);
    for (const n of NUMBERS) this[n] = lerp(a[n], b[n], t);
    return this;
  }

  static of(p: Pose, axis: V3): Moment {
    const m = new Moment();
    m.hand.fromArray(p.hand);
    m.left.fromArray(p.left);
    m.right.fromArray(p.right);
    for (const n of NUMBERS) m[n] = p[n];
    const y = new THREE.Vector3().fromArray(p.blade).normalize();
    const z = new THREE.Vector3().fromArray(axis).cross(y).normalize();
    m.sword.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
    return m;
  }
}

/** A skill's whole swing, from wherever the sword was when it began. */
export class Swing {
  private readonly keys: { time: number; moment: Moment }[];
  readonly skill: BladeSkill;

  constructor(skill: BladeSkill, from: Moment) {
    this.skill = skill;
    const path = bladePath(skill.id);
    const start = new Moment().copy(from);
    start.spin = 0;
    this.keys = [{ time: 0, moment: start }, ...path.keys.map(([at, p]) => ({ time: secondsAt(skill, at), moment: Moment.of(p, path.axis) }))];
  }

  at(time: number, out: Moment): Moment {
    let i = 0;
    while (i < this.keys.length - 2 && time > this.keys[i + 1].time) i++;
    const a = this.keys[i];
    const b = this.keys[i + 1];
    let t = THREE.MathUtils.clamp((time - a.time) / Math.max(1e-4, b.time - a.time), 0, 1);
    // settle into the wind-up and out of the cut; run straight through the cut itself
    if (i === 0 || a.time >= this.skill.startup + this.skill.active - 1e-4) t = 1 - (1 - t) ** 2;
    return out.mix(a.moment, b.moment, t);
  }
}

export const BLADE_LENGTH = 1.06;
const GRIP = 0.27;

/** The sword: a long tapered blade with a bright channel, made here. It wears the hero's own metal and leather. */
export function buildSword(metal: THREE.Material, trim: THREE.Material, leather: THREE.Material): { root: THREE.Group; channel: THREE.MeshStandardMaterial } {
  const root = new THREE.Group();
  const ring = (rows: readonly (readonly [y: number, w: number, t: number])[], sides: readonly V2[], material: THREE.Material) => {
    const points: number[] = [];
    const uv: number[] = [];
    // each side has its own corners, so the ridges stay sharp
    for (let r = 0; r < rows.length - 1; r++) for (let s = 0; s < sides.length; s++) {
      const e = (s + 1) % sides.length;
      const at = (row: number, side: number) => {
        points.push(sides[side][0] * rows[row][2], rows[row][0], sides[side][1] * rows[row][1]);
        uv.push(side / sides.length, rows[row][0]);
      };
      at(r, s); at(r + 1, s); at(r, e);
      at(r, e); at(r + 1, s); at(r + 1, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    root.add(mesh);
  };
  const round = (n: number): V2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 2 * Math.PI), Math.sin((i / n) * 2 * Math.PI)]);
  const L = BLADE_LENGTH;
  // edge, ridge, channel wall, ridge: a hollow-ground blade
  const blade: V2[] = [[0, 1], [-0.75, 0.4], [-1, 0.24], [-0.55, 0.12], [-0.55, -0.12], [-1, -0.24], [-0.75, -0.4], [0, -1], [0.75, -0.4], [1, -0.24], [0.55, -0.12], [0.55, 0.12], [1, 0.24], [0.75, 0.4]];
  ring([[0.02, 0.026, 0.008], [0.06, 0.034, 0.008], [0.12, 0.03, 0.0075], [L * 0.6, 0.025, 0.006], [L * 0.86, 0.021, 0.0048], [L * 0.95, 0.012, 0.0035], [L, 0.0005, 0.0005]], blade, metal);
  const channel = new THREE.MeshStandardMaterial({ name: 'channel', color: 0xd9a441, metalness: 1, roughness: 0.3 });
  ring([[0.05, 0.0045, 0.0052], [L * 0.62, 0.0035, 0.0039], [L * 0.72, 0.0002, 0.002]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], channel);
  // the guard: two horns that sweep up toward the blade, a crescent for the moon
  for (const way of [1, -1]) {
    const horn = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0], [0.05, -0.004], [0.1, 0.012], [0.128, 0.05]].map(([z, y]) => new THREE.Vector3(0, y, z * way))), 14, 0.0095, 8);
    const p = horn.attributes.position;
    for (let i = 0; i < p.count; i++) { // thinner to the tip
      const k = 1 - 0.75 * Math.min(1, Math.abs(p.getZ(i)) / 0.13);
      p.setX(i, p.getX(i) * (0.45 + k));
    }
    horn.computeVertexNormals();
    const mesh = new THREE.Mesh(horn, trim);
    mesh.castShadow = true;
    root.add(mesh);
  }
  const turned = Array.from({ length: 25 }, (_, i) => [-0.012 - (GRIP - 0.012) * (i / 24), 0.0135 + (i % 2 ? 0.0014 : 0) + 0.002 * Math.sin((i / 24) * Math.PI), 0.0115 + (i % 2 ? 0.0014 : 0)] as const).reverse();
  ring(turned, round(10), leather);
  ring([[-GRIP - 0.05, 0.001, 0.001], [-GRIP - 0.044, 0.014, 0.012], [-GRIP - 0.026, 0.023, 0.017], [-GRIP - 0.008, 0.017, 0.014], [-GRIP + 0.004, 0.012, 0.011]], round(12), trim);
  ring([[-0.02, 0.018, 0.014], [0, 0.026, 0.017], [0.022, 0.03, 0.012]], round(12), trim);
  return { root, channel };
}

/** Where a grip sits in a closed hand, in the hand's own space, and the way that hand points. */
interface Grip {
  turn: THREE.Quaternion;
  at: THREE.Vector3;
  knuckles: THREE.Vector3;
}

interface Limb {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  end: THREE.Object3D;
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const d = new THREE.Vector3();
const q = new THREE.Quaternion();
const p = new THREE.Quaternion();
const r = new THREE.Quaternion();

/** Turns a bone, in world space, on top of how it stands. */
function turnBone(bone: THREE.Object3D, by: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(p);
  bone.quaternion.premultiply(q.copy(p).invert().multiply(by).multiply(p));
  bone.updateMatrixWorld(true);
}

const swingFrom = new THREE.Vector3();
const swingTo = new THREE.Vector3();
const swingBy = new THREE.Quaternion();
/** Turns `bone` so that its child `tip` lies in the direction of `target`. */
function pointBone(bone: THREE.Object3D, tip: THREE.Object3D, target: THREE.Vector3, weight: number): void {
  bone.getWorldPosition(a);
  swingFrom.copy(tip.getWorldPosition(b)).sub(a).normalize();
  swingTo.copy(target).sub(a).normalize();
  swingBy.setFromUnitVectors(swingFrom, swingTo);
  if (weight < 1) swingBy.slerp(r.identity(), 1 - weight);
  turnBone(bone, swingBy);
}

const elbow = new THREE.Vector3();
/** Bends a two-bone limb so its end reaches `target`, with the joint toward `pole`. */
function reach({ upper, lower, end }: Limb, target: THREE.Vector3, pole: THREE.Vector3, weight: number): void {
  if (weight <= 0) return;
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  const long = a.distanceTo(b);
  const short = b.distanceTo(c);
  d.copy(target).sub(a);
  const far = THREE.MathUtils.clamp(d.length(), Math.abs(long - short) + 0.01, (long + short) * 0.995);
  d.normalize();
  const along = (long * long + far * far - short * short) / (2 * far);
  const out = Math.sqrt(Math.max(0, long * long - along * along));
  const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const wrist = a.clone().addScaledVector(d, far);
  elbow.copy(a).addScaledVector(d, along).addScaledVector(side, out);
  pointBone(upper, lower, elbow.clone(), weight);
  pointBone(lower, end, wrist, weight);
}

const FINGERS = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb'];

/** Puts the sword in a hero's hand and moves the hero with it. Call `apply` after the clips have moved the bones. */
export class BladeArms {
  readonly sword: THREE.Group;
  readonly channel: THREE.MeshStandardMaterial;
  readonly trail: BladeTrail;
  private readonly root: THREE.Object3D;
  private readonly hips: THREE.Object3D;
  private readonly back: THREE.Object3D[];
  private readonly head: THREE.Object3D;
  private readonly arms: { left: Limb; right: Limb };
  private readonly legs: { left: Limb; right: Limb };
  /** Finger turns that close around a grip. */
  private readonly fist: { left: [THREE.Object3D, THREE.Quaternion][]; right: [THREE.Object3D, THREE.Quaternion][] };
  private readonly grips: { left: Grip; right: Grip };
  private readonly now = Moment.of(STAND, [1, 0, 0]);
  private swing: Swing | null = null;
  private swingCount = -1;
  private weight = 0;
  /** How the clip left each bone, before the sword moved it. */
  private readonly clip: { bone: THREE.Object3D; turn: THREE.Quaternion; at: THREE.Vector3 }[];

  /** `fist` is a clip whose first frame has both hands closed. */
  constructor(root: THREE.Object3D, fist: THREE.AnimationClip) {
    this.root = root;
    const bone = (name: string) => {
      const found = findBone(root, name);
      if (!found) throw new Error(`no bone ${name}`);
      return found;
    };
    const limb = (names: [string, string, string], side: string): Limb => ({ upper: bone(names[0] + side), lower: bone(names[1] + side), end: bone(names[2] + side) });
    this.hips = bone('DEF-hips');
    this.back = ['DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003'].map(bone);
    this.head = bone('DEF-neck');
    const arm: [string, string, string] = ['DEF-upper_arm', 'DEF-forearm', 'DEF-hand'];
    const leg: [string, string, string] = ['DEF-thigh', 'DEF-shin', 'DEF-foot'];
    this.arms = { left: limb(arm, '.L'), right: limb(arm, '.R') };
    this.legs = { left: limb(leg, '.L'), right: limb(leg, '.R') };
    const closed = (side: string) => {
      const out: [THREE.Object3D, THREE.Quaternion][] = [];
      for (const finger of FINGERS) for (const n of ['.01', '.02', '.03']) {
        const joint = findBone(root, `DEF-${finger}${n}${side}`);
        const track = joint && fist.tracks.find((t) => t.name === `${joint.name}.quaternion`);
        if (joint && track) out.push([joint, new THREE.Quaternion().fromArray(track.values)]);
      }
      return out;
    };
    this.fist = { left: closed('.L'), right: closed('.R') };

    this.clip = [this.hips, ...this.back, this.head, ...[this.arms.left, this.arms.right, this.legs.left, this.legs.right].flatMap(({ upper, lower, end }) => [upper, lower, end]), ...this.fist.left.map(([joint]) => joint), ...this.fist.right.map(([joint]) => joint)]
      .map((b) => ({ bone: b, turn: b.quaternion.clone(), at: b.position.clone() }));

    const material = (name: string) => {
      let found: THREE.Material | null = null;
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m?.name === name) found = m;
      });
      return found ?? new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 1, roughness: 0.35 });
    };
    const steel = new THREE.MeshStandardMaterial({ name: 'steel', color: 0xc3cad3, metalness: 1, roughness: 0.24 });
    const { root: sword, channel } = buildSword(steel, material('trim'), material('leather'));
    this.sword = sword;
    this.channel = channel;
    this.grips = { left: this.findGrip('left'), right: this.findGrip('right') };
    const { turn, at } = this.grips.right;
    sword.quaternion.copy(turn);
    // this hand sits high on the grip, just under the guard
    sword.position.copy(at).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(turn), HIGH);
    this.arms.right.end.add(sword);
    this.trail = new BladeTrail();
    root.add(this.trail.mesh);
  }

  /** Finds the grip from the closed hand itself: across the palm, from the little finger to the first. */
  private findGrip(side: 'left' | 'right'): Grip {
    const hand = this.arms[side].end;
    const letter = side === 'left' ? '.L' : '.R';
    const open = this.fist[side].map(([joint]) => joint.quaternion.clone());
    for (const [joint, turn] of this.fist[side]) joint.quaternion.copy(turn);
    hand.updateWorldMatrix(true, true);
    const place = (name: string) => hand.worldToLocal(findBone(this.root, name + letter)!.getWorldPosition(new THREE.Vector3()));
    const first = place('DEF-f_index.01');
    const last = place('DEF-f_pinky.01');
    const knuckles = first.clone().add(last).normalize();
    const y = first.sub(last).normalize();
    // the grip lies slantwise across the palm, as in a handshake, so the blade can line up with the arm
    y.addScaledVector(knuckles, SLANT - y.dot(knuckles)).normalize();
    const z = knuckles.clone().addScaledVector(y, -knuckles.dot(y)).normalize();
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
    const at = place('DEF-f_middle.03').add(place('DEF-f_middle.01')).multiplyScalar(0.5);
    this.fist[side].forEach(([joint], i) => joint.quaternion.copy(open[i]));
    return { turn, at, knuckles };
  }

  /** Call before the clips move on. They only write bones that change, so whatever the sword turned must be put back. */
  release(): void {
    for (const { bone, turn, at } of this.clip) {
      bone.quaternion.copy(turn);
      bone.position.copy(at);
    }
  }

  /**
   * `skill` is the one under way and `time` the seconds since it began; `count` tells a new one from the last.
   */
  apply(dt: number, skill: BladeSkill | null, time: number, count: number): void {
    if (skill && count !== this.swingCount) {
      this.swing = new Swing(skill, this.now);
      this.swingCount = count;
    }
    for (const { bone, turn, at } of this.clip) {
      turn.copy(bone.quaternion);
      at.copy(bone.position);
    }
    for (const [joint, turn] of this.fist.right) joint.quaternion.copy(turn);
    if (skill && this.swing) {
      const total = lengthOf(skill);
      const ending = skill.startup + skill.active + skill.recovery * 0.35;
      const goal = skill.id === 'guard' || time < ending ? 1 : 1 - THREE.MathUtils.smoothstep(time, ending, total);
      // a new swing takes hold within a few hundredths of a second
      this.weight = goal < 1 ? Math.min(this.weight, goal) : Math.min(1, this.weight + dt * 16);
      this.swing.at(time, this.now);
    } else {
      this.weight = Math.max(0, this.weight - dt * 9);
      if (this.weight === 0) this.now.copy(REST);
    }
    this.root.updateWorldMatrix(true, true);
    if (this.weight > 0) this.pose(this.now, this.weight);
    this.trail.show(this.swing, skill ? time : null, this.root, this.sword);
  }

  private pose(m: Moment, w: number): void {
    const { root } = this;
    const size = root.getWorldScale(c).x;
    const facing = root.getWorldQuaternion(new THREE.Quaternion());
    // the spin fades with the rest of the pose, so a blow that breaks it off does not snap him round
    const spun = new THREE.Quaternion().slerp(r.setFromAxisAngle(UP, (m.spin * Math.PI) / 180), w);
    facing.multiply(spun);
    const origin = root.getWorldPosition(new THREE.Vector3());
    const place = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(size).applyQuaternion(facing).add(origin);
    const way = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(facing);

    // the hips first: everything hangs from them
    turnBone(this.hips, spun.multiply(r.setFromAxisAngle(way(0, 1, 0), ((m.turn * Math.PI) / 180) * 0.35 * w)));
    const seat = this.hips.getWorldPosition(new THREE.Vector3());
    seat.addScaledVector(way(0, 0, 1), m.ahead * size * w).addScaledVector(way(0, -1, 0), m.drop * size * w);
    this.hips.position.copy(this.hips.parent!.worldToLocal(seat));
    this.hips.updateMatrixWorld(true);

    const share = (w * Math.PI) / 180 / this.back.length;
    for (const bone of this.back) {
      turnBone(bone, new THREE.Quaternion().setFromAxisAngle(way(0, 1, 0), m.turn * 0.65 * share)
        .multiply(new THREE.Quaternion().setFromAxisAngle(way(1, 0, 0), m.lean * share))
        .multiply(new THREE.Quaternion().setFromAxisAngle(way(0, 0, 1), -m.side * share)));
    }
    // the eyes stay on the enemy while the chest turns
    turnBone(this.head, new THREE.Quaternion().setFromAxisAngle(way(0, 1, 0), (-m.turn * 0.75 * w * Math.PI) / 180)
      .multiply(new THREE.Quaternion().setFromAxisAngle(way(1, 0, 0), (-m.lean * 0.6 * w * Math.PI) / 180)));

    for (const side of ['left', 'right'] as const) {
      const limb = this.legs[side];
      const sole = limb.end.getWorldQuaternion(new THREE.Quaternion());
      const spot = place(m[side].x, 0, m[side].y).setY(limb.end.getWorldPosition(c).y);
      spot.y = Math.max(origin.y + ANKLE * size, Math.min(spot.y, origin.y + ANKLE * size + 0.02));
      reach(limb, spot, way(side === 'left' ? 0.25 : -0.25, 0.1, 1), w);
      // the sole stays flat
      limb.end.parent!.getWorldQuaternion(p);
      limb.end.quaternion.slerp(q.copy(p).invert().multiply(sole), w);
      limb.end.updateMatrixWorld(true);
    }

    const sword = facing.clone().multiply(m.sword);
    const hand = place(m.hand.x, m.hand.y, m.hand.z);
    reach(this.arms.right, hand, way(-0.55, -0.8, -0.35), w);
    this.close('right', sword, w);

    if (m.both > 0) {
      const low = this.sword.getWorldPosition(new THREE.Vector3()).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(sword), -LOW * size);
      const { turn, at } = this.grips.left;
      // twice, because the wrist's bend moves the palm
      for (let i = 0; i < 2; i++) {
        const palm = i === 0 ? at.clone().applyQuaternion(sword.clone().multiply(q.copy(turn).invert())).multiplyScalar(size) : this.arms.left.end.localToWorld(at.clone()).sub(this.arms.left.end.getWorldPosition(a));
        reach(this.arms.left, low.clone().sub(palm), way(0.6, -0.8, -0.2), w * m.both);
        this.close('left', sword, w * m.both);
      }
      for (const [joint, closed] of this.fist.left) joint.quaternion.slerp(closed, w * m.both);
    }
    this.hips.updateMatrixWorld(true);
  }

  /** Turns a hand around the grip. A wrist only bends so far: past that it rolls around the grip instead. */
  private close(side: 'left' | 'right', sword: THREE.Quaternion, w: number): void {
    const { lower, end } = this.arms[side];
    const { turn, knuckles } = this.grips[side];
    const straight = sword.clone().multiply(q.copy(turn).invert());
    const hand = straight.clone();
    const arm = end.getWorldPosition(new THREE.Vector3()).sub(lower.getWorldPosition(a)).normalize();
    const along = new THREE.Vector3(0, 1, 0).applyQuaternion(sword);
    const points = knuckles.clone().applyQuaternion(hand);
    const from = points.clone().addScaledVector(along, -points.dot(along));
    const to = arm.clone().addScaledVector(along, -arm.dot(along));
    const roll = Math.atan2(from.clone().cross(to).dot(along), from.dot(to));
    for (let part = 0.1; points.angleTo(arm) > WRIST && part < 1.05; part += 0.1) {
      hand.copy(straight).premultiply(q.setFromAxisAngle(along, roll * part));
      points.copy(knuckles).applyQuaternion(hand);
    }
    end.parent!.getWorldQuaternion(p);
    end.quaternion.slerp(q.copy(p).invert().multiply(hand), w);
    end.updateMatrixWorld(true);
  }

  dispose(): void {
    this.trail.dispose();
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const ANKLE = 0.1;
const SLANT = 0.55;
const WRIST = 0.9;
/** Metres below the guard where each hand holds. */
const HIGH = 0.07;
const LOW = 0.19;
const REST = Moment.of(STAND, [1, 0, 0]);

/**
 * The cut in the air. For a moment the blade opens a slit onto the other world: a sunrise at night, a sky of stars by
 * day. It is worked out from the swing itself, not from the frames drawn, so it is one smooth arc at any speed.
 */
export class BladeTrail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rows = 28;
  private readonly moment = new Moment();
  private readonly seconds = 0.15;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.rows * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const at = new Float32Array(this.rows * 2 * 2);
    const index: number[] = [];
    for (let i = 0; i < this.rows; i++) {
      at.set([i / (this.rows - 1), 0, i / (this.rows - 1), 1], i * 4);
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    g.setAttribute('at', new THREE.BufferAttribute(at, 2));
    g.setIndex(index);
    const material = new THREE.ShaderMaterial({
      uniforms: { uNight: { value: 0 }, uStrength: { value: 0 } },
      vertexShader: `attribute vec2 at; varying vec2 vAt; varying vec3 vSpot;
        void main() { vAt = at; vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uNight, uStrength; varying vec2 vAt; varying vec3 vSpot;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main() {
          float age = vAt.x, out_ = vAt.y;
          float edge = smoothstep(0.82, 0.99, out_);
          float body = smoothstep(0.05, 0.85, out_);
          vec3 dawn = mix(vec3(0.42, 0.06, 0.03), vec3(0.95, 0.30, 0.06), body);
          vec3 cell = floor(vSpot * 26.0);
          float star = step(0.93, hash(cell)) * (1.0 - smoothstep(0.0, 0.45, length(fract(vSpot * 26.0) - 0.5)));
          vec3 stars = mix(vec3(0.01, 0.05, 0.14), vec3(0.04, 0.24, 0.46), body) + star * 2.2;
          vec3 colour = mix(stars, dawn, uNight) + edge * mix(vec3(0.75, 1.1, 1.3), vec3(1.1, 0.62, 0.22), uNight);
          float alpha = pow(1.0 - age, 1.5) * (0.62 * body + 0.5 * edge) * uStrength;
          gl_FragColor = vec4(colour, clamp(alpha, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  set night(value: number) {
    this.mesh.material.uniforms.uNight.value = value;
  }

  /** Seconds the slit stays open around the hitting part. */
  show(swing: Swing | null, time: number | null, root: THREE.Object3D, sword: THREE.Object3D): void {
    const s = swing?.skill;
    const from = s ? s.startup * 0.75 : 0;
    const to = s ? s.startup + s.active : 0;
    this.mesh.visible = s !== undefined && s.damage > 0 && time !== null && time > from && time < to + this.seconds;
    if (!this.mesh.visible || !swing || time === null) return;
    // the hand may not quite reach the written path, so shift the arc onto the real sword
    const real = root.worldToLocal(sword.getWorldPosition(a));
    swing.at(time, this.moment);
    const shift = b.copy(real).sub(this.spun(this.moment.hand, this.moment.spin, c)).clone();
    const points = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.rows; i++) {
      const then = THREE.MathUtils.clamp(time - (i / (this.rows - 1)) * this.seconds, from, to + 0.03);
      swing.at(then, this.moment);
      const hilt = this.spun(this.moment.hand, this.moment.spin, new THREE.Vector3()).add(shift);
      const way = this.spun(new THREE.Vector3(0, 1, 0).applyQuaternion(this.moment.sword), this.moment.spin, new THREE.Vector3());
      const base = hilt.clone().addScaledVector(way, BLADE_LENGTH * 0.3);
      const tip = hilt.addScaledVector(way, BLADE_LENGTH);
      points.setXYZ(i * 2, base.x, base.y, base.z);
      points.setXYZ(i * 2 + 1, tip.x, tip.y, tip.z);
    }
    points.needsUpdate = true;
    this.mesh.material.uniforms.uStrength.value = 1 - THREE.MathUtils.smoothstep(time, to, to + this.seconds);
  }

  private spun(v: THREE.Vector3, degrees: number, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(v).applyAxisAngle(UP, (degrees * Math.PI) / 180);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Every skill has a swing. Used by the tests. */
export const hasSwing = (id: string): boolean => bladePath(id) !== undefined && bladeSkill(id) !== undefined;
