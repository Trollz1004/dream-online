import * as THREE from 'three';

/**
 * Cloth for long coats. Every `coat_*_0..2` bone chain is a short rope: it hangs from the hips,
 * trails in the wind of movement and is pushed aside by the legs. Ropes never stretch.
 */
export interface CoatSimOptions {
  /** Pull back to the tailored shape per 1/120 s, 0 to 1. */
  stiffness?: number;
  damping?: number;
  gravity?: number;
}

interface Chain {
  bones: THREE.Bone[];
  rest: { p: THREE.Vector3; q: THREE.Quaternion }[];
  tip: THREE.Vector3;
  points: THREE.Vector3[];
  previous: THREE.Vector3[];
  /** The tailored shape in the world, one frame ago. */
  restBefore: THREE.Vector3[];
}

interface Leg {
  from: THREE.Object3D;
  to: THREE.Object3D;
  radius: number;
}

/** One cloth step. Always the same length, so a coat hangs the same at 30, 60 or 144 frames per second. */
const STEP = 1 / 120;
/** After a long stall the cloth catches up this much, in seconds, and skips the rest. */
const LONGEST_CATCH_UP = 0.06;
const CLOTH_GAP = 0.03;
const TELEPORT_DISTANCE = 0.8;
const ONE = new THREE.Vector3(1, 1, 1);

/** GLTFLoader strips dots from node names, so look for both spellings. */
export function findBone(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return root.getObjectByName(name) ?? root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
}

export class CoatSim {
  /** World-space push on the cloth, in metres per second squared. */
  readonly wind = new THREE.Vector3();
  private readonly root: THREE.Object3D;
  private readonly hips: THREE.Object3D | undefined;
  private readonly chains: Chain[] = [];
  private readonly legs: Leg[] = [];
  private readonly restNow = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private owed = 0;
  private readonly stiffness: number;
  private readonly damping: number;
  private readonly gravity: number;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly parentTurn = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly swing = new THREE.Quaternion();

  constructor(root: THREE.Object3D, options: CoatSimOptions = {}) {
    this.root = root;
    this.stiffness = options.stiffness ?? 0.03;
    this.damping = options.damping ?? 0.93;
    this.gravity = options.gravity ?? 9.5;
    this.hips = findBone(root, 'DEF-hips');

    for (const side of ['L', 'R']) {
      const thigh = findBone(root, `DEF-thigh.${side}`);
      const shin = findBone(root, `DEF-shin.${side}`);
      const foot = findBone(root, `DEF-foot.${side}`);
      if (thigh && shin) this.legs.push({ from: thigh, to: shin, radius: 0.105 });
      if (shin && foot) this.legs.push({ from: shin, to: foot, radius: 0.085 });
    }

    const names: string[] = [];
    root.traverse((o) => {
      if (/^coat_.*_0$/.test(o.name)) names.push(o.name);
    });
    for (const name of names) {
      const bones = [0, 1, 2].map((i) => root.getObjectByName(name.replace(/0$/, String(i)))) as THREE.Bone[];
      if (bones.some((x) => !x)) continue;
      this.chains.push({
        bones,
        rest: bones.map((x) => ({ p: x.position.clone(), q: x.quaternion.clone() })),
        tip: bones[2].position.clone(),
        points: [],
        previous: [],
        restBefore: [],
      });
    }
  }

  get chainCount(): number {
    return this.chains.length;
  }

  /** World positions of every rope, for tests and debugging. */
  ropePoints(): THREE.Vector3[][] {
    return this.chains.map((c) => c.points.map((p) => p.clone()));
  }

  step(dt: number): void {
    if (!this.hips || dt <= 0) return;
    this.root.updateWorldMatrix(true, true);
    // The rope always moves in equal steps of time, so it flies the same at 30 frames a second as at 240.
    // What is left over waits for the next frame.
    this.owed = Math.min(this.owed + dt, LONGEST_CATCH_UP);
    const steps = Math.floor(this.owed / STEP + 1e-6);
    this.owed = Math.max(0, this.owed - steps * STEP);
    const floor = this.root.getWorldPosition(this.a).y + 0.03;
    for (const chain of this.chains) {
      const rest = this.restPoints(chain);
      if (!chain.points.length || chain.points[0].distanceTo(rest[0]) > TELEPORT_DISTANCE) {
        chain.points = rest.map((p) => p.clone());
        chain.previous = rest.map((p) => p.clone());
        chain.restBefore = rest;
      }
      const lengths = [0, 1, 2].map((i) => rest[i].distanceTo(rest[i + 1]));
      for (let s = 0; s < steps; s++) {
        // where the body was at this step's own moment, between the last frame and this one
        const ago = this.owed + (steps - 1 - s) * STEP;
        const along = THREE.MathUtils.clamp(1 - ago / dt, 0, 1);
        for (let i = 0; i < 4; i++) this.restNow[i].lerpVectors(chain.restBefore[i], rest[i], along);
        this.moveRope(chain, this.restNow, lengths, floor);
      }
      chain.restBefore = rest;
      this.turnBones(chain);
    }
  }

  private restPoints(chain: Chain): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    this.m.copy(this.hips!.matrixWorld);
    for (const r of chain.rest) {
      this.m.multiply(this.local.compose(r.p, r.q, ONE));
      out.push(new THREE.Vector3().setFromMatrixPosition(this.m));
    }
    out.push(chain.tip.clone().applyMatrix4(this.m));
    return out;
  }

  private moveRope(chain: Chain, rest: THREE.Vector3[], lengths: number[], floor: number): void {
    const { points, previous } = chain;
    points[0].copy(rest[0]);
    previous[0].copy(rest[0]);
    for (let i = 1; i < 4; i++) {
      const p = points[i];
      this.a.copy(p).sub(previous[i]).multiplyScalar(this.damping);
      previous[i].copy(p);
      p.add(this.a).addScaledVector(this.wind, STEP * STEP * (i / 3));
      p.y -= this.gravity * STEP * STEP;
      p.lerp(rest[i], this.stiffness * (1.25 - i * 0.3));
    }
    for (let k = 0; k < 4; k++) {
      for (let i = 1; i < 4; i++) {
        const p = points[i];
        for (const leg of this.legs) this.pushOut(p, leg);
        if (p.y < floor) p.y = floor;
        this.c.copy(p).sub(points[i - 1]);
        const length = this.c.length() || 1;
        p.copy(points[i - 1]).addScaledVector(this.c, lengths[i - 1] / length);
      }
    }
  }

  private pushOut(p: THREE.Vector3, leg: Leg): void {
    this.a.setFromMatrixPosition(leg.from.matrixWorld);
    this.d.setFromMatrixPosition(leg.to.matrixWorld).sub(this.a);
    const t = THREE.MathUtils.clamp(this.c.copy(p).sub(this.a).dot(this.d) / this.d.lengthSq(), 0, 1);
    this.a.addScaledVector(this.d, t);
    this.c.copy(p).sub(this.a);
    const distance = this.c.length();
    const wanted = leg.radius + CLOTH_GAP;
    if (distance < wanted && distance > 1e-6) p.addScaledVector(this.c, (wanted - distance) / distance);
  }

  private turnBones(chain: Chain): void {
    this.hips!.matrixWorld.decompose(this.a, this.parentTurn, this.b);
    for (let i = 0; i < 3; i++) {
      this.turn.copy(this.parentTurn).multiply(chain.rest[i].q);
      this.c.copy(i < 2 ? chain.rest[i + 1].p : chain.tip).applyQuaternion(this.turn).normalize();
      this.d.copy(chain.points[i + 1]).sub(chain.points[i]).normalize();
      this.swing.setFromUnitVectors(this.c, this.d).multiply(this.turn);
      chain.bones[i].quaternion.copy(this.parentTurn.invert().multiply(this.swing));
      this.parentTurn.copy(this.swing);
    }
  }
}
