import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CoatSim } from './coat-sim.ts';
import { DreamOrb, HalfAwake, awakeningForLevel } from './half-awake.ts';

/**
 * A grown-up hero on the game's shared 53-bone skeleton (plus coat bones).
 * "Dreamed twice": the same outfit is stitched in gold by day and in light by night.
 */
export const DREAM_ARCHER_URL = '/assets/models/dream-archer.glb';
export const DREAM_KNIGHT_URL = '/assets/models/dream-knight.glb';
export const DREAM_MAGE_URL = '/assets/models/dream-mage.glb';

/** Parts whose gold thread turns to light at night, and how strongly. */
const THREAD_GLOW: Record<string, number> = { seam: 0.9, band: 0.7, panel: 0.45 };
const RUN_SPEED = 5.8;

export type HeroMove = 'idle' | 'walk' | 'run' | 'attack';
const CLIP: Record<HeroMove, string> = {
  idle: 'Idle_Loop',
  walk: 'Walk_Loop',
  run: 'Jog_Fwd_Loop',
  attack: 'Spell_Simple_Shoot',
};

/** Which clip fits this moment. An attack always wins over walking. */
export function chooseMove(speed: number, attacking: boolean): HeroMove {
  if (attacking) return 'attack';
  if (speed > 2.5) return 'run';
  return speed > 0.15 ? 'walk' : 'idle';
}

export class DreamHero {
  readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<HeroMove, THREE.AnimationAction>();
  private readonly coat: CoatSim;
  private readonly waking: HalfAwake;
  private orb: DreamOrb | null = null;
  private readonly feet = new THREE.Vector3();
  private readonly threads: { material: THREE.MeshStandardMaterial; gold: THREE.Color; strength: number }[] = [];
  private move: HeroMove = 'idle';
  private night = 0;
  private nightTarget = 0;

  constructor(gltf: GLTF, glow: THREE.ColorRepresentation = 0xbcd6ff) {
    this.root = gltf.scene;
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const [move, name] of Object.entries(CLIP) as [HeroMove, string][]) {
      const clip = gltf.animations.find((c) => c.name === name);
      if (clip) this.actions.set(move, this.mixer.clipAction(clip));
    }
    this.actions.get('idle')?.play();

    const light = new THREE.Color(glow);
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // skinned bounds stay at the bind pose
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (material.name === 'brows' || material.name === 'lashes') {
        material.depthWrite = false;
        mesh.castShadow = false;
      }
      if (material.name === 'band' || material.name === 'panel') {
        // blend the fine thread instead of cutting it, so it stays smooth from far away
        material.alphaTest = 0;
        material.transparent = true;
        material.depthWrite = false;
        material.polygonOffset = true;
        material.polygonOffsetFactor = -1;
        mesh.castShadow = false;
      }
      const strength = THREAD_GLOW[material.name];
      if (strength === undefined) return;
      material.emissive.copy(light);
      material.emissiveIntensity = 0;
      this.threads.push({ material, gold: material.color.clone(), strength });
    });
    this.coat = new CoatSim(this.root);
    this.waking = new HalfAwake(this.root);
  }

  /** Dust from the coat. Add it to the scene, not to the hero, so it stays behind when she runs. */
  get dust(): THREE.Points {
    return this.waking.dust;
  }

  /** The look grows with the player: solid at level 1, half awake from 20, awakened at 45. */
  setLevel(level: number, instantly = false): void {
    this.waking.set(awakeningForLevel(level), instantly);
  }

  /** The Mage's orb, by the right shoulder. */
  giveOrb(): void {
    if (this.orb) return;
    this.orb = new DreamOrb(this.waking.uniforms);
    this.orb.step(0);
    this.root.add(this.orb.root);
  }

  dispose(): void {
    this.orb?.dispose();
    this.waking.dispose();
  }

  get isNight(): boolean {
    return this.nightTarget === 1;
  }

  setNight(on: boolean, instantly = false): void {
    this.nightTarget = on ? 1 : 0;
    if (instantly) this.night = this.nightTarget;
    this.paintThreads();
  }

  /** `speed` is metres per second across the ground. */
  update(dt: number, speed: number, attacking: boolean): void {
    const next = chooseMove(speed, attacking);
    if (next !== this.move) {
      const to = this.actions.get(next);
      if (to) {
        to.reset().play();
        const from = this.actions.get(this.move);
        if (from) to.crossFadeFrom(from, 0.18, false);
        this.move = next;
      }
    }
    if (this.night !== this.nightTarget) {
      this.night = THREE.MathUtils.clamp(this.night + Math.sign(this.nightTarget - this.night) * dt * 1.4, 0, 1);
      this.paintThreads();
    }
    this.mixer.update(dt);
    // running makes its own wind, straight behind the hero
    const strength = 26 * Math.min(1, speed / RUN_SPEED);
    this.coat.wind.set(0, 0.25, -1).transformDirection(this.root.matrixWorld).multiplyScalar(strength);
    this.coat.step(dt);
    this.orb?.step(dt);
    this.waking.step(dt, this.night, this.root.getWorldPosition(this.feet).y, this.coat.wind);
  }

  private paintThreads(): void {
    for (const t of this.threads) {
      t.material.emissiveIntensity = t.strength * this.night;
      t.material.color.copy(t.gold).multiplyScalar(1 - 0.9 * this.night);
    }
  }
}

export async function loadDreamHero(url = DREAM_ARCHER_URL): Promise<DreamHero> {
  const hero = new DreamHero(await new GLTFLoader().loadAsync(url));
  if (url === DREAM_MAGE_URL) hero.giveOrb();
  return hero;
}
