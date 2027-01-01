import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { unlessStalled } from '../assets/stall-watch.ts';
import type { BladeSkill } from '../combat/blade-skills.ts';
import { BladeArms } from './blade-moves.ts';
import { CoatSim, findBone } from './coat-sim.ts';
import { DreamOrb, HalfAwake, awakeningForLevel } from './half-awake.ts';

/**
 * A grown-up hero on the game's shared 53-bone skeleton (plus coat bones).
 * "Dreamed twice": the same outfit is stitched in gold by day and in light by night.
 */
export const DREAM_ARCHER_URL = '/assets/models/dream-archer.glb';
export const DREAM_KNIGHT_URL = '/assets/models/dream-knight.glb';
export const DREAM_MAGE_URL = '/assets/models/dream-mage.glb';
export const DREAM_HEALER_URL = '/assets/models/dream-healer.glb';
export const DREAM_DRAGONCLAW_URL = '/assets/models/dream-dragonclaw.glb';
export const DREAM_MONK_URL = '/assets/models/dream-monk.glb';
export const DREAM_MYTHOS_URL = '/assets/models/dream-mythos.glb';

/** Parts whose gold thread turns to light at night, and how strongly. */
const THREAD_GLOW: Record<string, number> = { seam: 0.9, band: 0.7, panel: 0.45 };
/** Eyes and blade edges of the boss: lit by day and by night. */
const VISOR_GLOW = 2.6;
const RUN_SPEED = 5.8;
/** The boots reach this far below the skeleton's floor, so the body is lifted to stand on the ground. */
const SOLE = 0.028;

export type HeroMove = 'idle' | 'walk' | 'run' | 'sprint' | 'attack' | 'strike' | 'hurt' | 'roll' | 'fall';
const CLIP: Record<HeroMove, string> = {
  idle: 'Idle_Loop',
  walk: 'Walk_Loop',
  run: 'Jog_Fwd_Loop',
  sprint: 'Sprint_Loop',
  attack: 'Spell_Simple_Shoot',
  strike: 'Sword_Attack',
  hurt: 'Hit_Chest',
  roll: 'Roll',
  fall: 'Death01',
};

/** A move the fight itself plays, at the exact moment in the clip it wants. It wins over everything else. */
export interface TimedMove {
  move: HeroMove;
  /** Seconds into the clip. Past the end it holds the last pose. */
  time: number;
}

export interface DreamHeroOptions {
  /** Colour of the thread at night. */
  glow?: THREE.ColorRepresentation;
  /** Other clips for some moves. */
  clips?: Partial<Record<HeroMove, string>>;
  /** Carries a sword, and moves with it. */
  sword?: boolean;
  /** Fire and smoke in the cloth instead of the other world's sky. */
  wrath?: boolean;
  /** His glow is a living fire: it beats and drifts between red and orange, by day and at rest. */
  embers?: boolean;
}

/** Seconds from one heartbeat of the boss's fire to the next. */
export const EMBER_BEAT = 1.7;

/** Seconds for his fire to drift from red to orange and back. */
const EMBER_TIDE = 11.5;
/** What the top of a beat adds to his heat. Between beats it is 1: the steady glow of a hero without this fire. */
const EMBER_SURGE = 0.8;
/** How orange the slow drift makes him and what the top of a beat adds: together they reach full orange. */
const TIDE_ORANGE = 0.55;
const BEAT_ORANGE = 0.45;
/** The orange his red fire moves toward, and how far it goes: the visor stays more red than orange. */
const EMBER_ORANGE = new THREE.Color(0xff7a1a);
const EMBER_REACH = 0.6;
/** How much of its night glow his thread keeps by day, so he is never unlit. */
const DAY_SMOULDER = 0.3;
/** Seconds for the last beat to die away when he falls, and to come back if he rises. */
const EMBER_FADE = 0.6;

/**
 * The boss's fire at a moment: how hot it burns and how far it is from red (0) toward orange (1).
 * Two beats and a rest, like a heart. Each beat is hotter in colour as well as light, over a slow drift of its own.
 */
export function emberAt(seconds: number): { heat: number; orange: number } {
  const beat = seconds / EMBER_BEAT;
  // each pulse is measured the short way round the beat, so the loop has no seam
  const pulseAt = (centre: number, width: number) => Math.exp(-(((beat - centre - Math.round(beat - centre)) / width) ** 2));
  const pulse = Math.min(1, pulseAt(0.1, 0.055) + 0.7 * pulseAt(0.34, 0.065));
  const tide = 0.5 - 0.5 * Math.cos((seconds / EMBER_TIDE) * Math.PI * 2);
  return { heat: 1 + EMBER_SURGE * pulse, orange: TIDE_ORANGE * tide + BEAT_ORANGE * pulse };
}

/** How much light a colour gives, weighed the way the arena's bloom weighs it. */
const lightOf = (c: THREE.Color) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;

/** The setting a person turns on to ask for less motion. */
const LESS_MOTION = '(prefers-reduced-motion: reduce)';

/** Myth@s stands with his axe upright. His "attack" slot is the flinch; his own blow is "strike". */
export const MYTHOS_OPTIONS: DreamHeroOptions = {
  glow: 0xff1408,
  wrath: true,
  embers: true,
  clips: { idle: 'Idle_Torch_Loop', walk: 'Walk_Formal_Loop', run: 'Walk_Formal_Loop', attack: 'Hit_Chest' },
};

/** The Knight stands ready, sword in hand. */
export const KNIGHT_OPTIONS: DreamHeroOptions = { sword: true, clips: { idle: 'Sword_Idle' } };

/** The sword skill under way. `count` tells a new one from the last. */
export interface BladeMove {
  skill: BladeSkill | null;
  time: number;
  count: number;
}

/** Which clip fits this moment. An attack always wins over walking. */
export function chooseMove(speed: number, attacking: boolean): HeroMove {
  if (attacking) return 'attack';
  if (speed > 7) return 'sprint';
  if (speed > 2.5) return 'run';
  return speed > 0.15 ? 'walk' : 'idle';
}

/** The big shapes that make up a hero's outline. */
const OUTLINED = new Set(['skin', 'hair', 'suit', 'coat', 'leather', 'plate']);

export class DreamHero {
  readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<HeroMove, THREE.AnimationAction>();
  private readonly coat: CoatSim;
  private readonly waking: HalfAwake;
  private orb: DreamOrb | null = null;
  private readonly arms: BladeArms | null = null;
  /** Where a strike leaves from. */
  readonly hand: THREE.Object3D;
  private readonly feet = new THREE.Vector3();
  private readonly threads: { material: THREE.MeshStandardMaterial; gold: THREE.Color; strength: number }[] = [];
  private readonly visors: THREE.MeshStandardMaterial[] = [];
  private readonly glow: THREE.Color;
  private readonly fire = new THREE.Color();
  private readonly embers: boolean;
  private emberClock = 0;
  /** How much of the beat shows: 1 while he stands, easing to 0 when he falls. */
  private alive = 1;
  private move: HeroMove = 'idle';
  private strike: number | null = null;
  private night = 0;
  private nightTarget = 0;
  /** The person's own setting for less motion, which stays live: it can change while the arena is open. */
  private readonly lessMotion: { readonly matches: boolean } | null;

  constructor(gltf: GLTF, { glow = 0xbcd6ff, clips = {}, wrath = false, sword = false, embers = false }: DreamHeroOptions = {}) {
    this.embers = embers;
    this.lessMotion = embers && typeof matchMedia === 'function' ? matchMedia(LESS_MOTION) : null;
    this.root = new THREE.Group();
    gltf.scene.position.y = SOLE;
    this.root.add(gltf.scene);
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const [move, name] of Object.entries({ ...CLIP, ...clips }) as [HeroMove, string][]) {
      const clip = gltf.animations.find((c) => c.name === name);
      if (clip) this.actions.set(move, this.mixer.clipAction(clip));
    }
    this.actions.get('idle')?.play();

    const light = new THREE.Color(glow);
    this.glow = light;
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
      if (material.name === 'visor') {
        material.emissive.copy(light);
        material.emissiveIntensity = VISOR_GLOW;
        mesh.castShadow = false;
        this.visors.push(material);
      }
      const strength = THREAD_GLOW[material.name];
      if (strength === undefined) return;
      material.emissive.copy(light);
      material.emissiveIntensity = 0;
      this.threads.push({ material, gold: material.color.clone(), strength });
    });
    const fist = gltf.animations.find((c) => c.name === 'Sword_Idle');
    if (sword && fist) {
      this.arms = new BladeArms(this.root, fist);
      const { channel } = this.arms;
      channel.emissive.copy(light);
      this.threads.push({ material: channel, gold: channel.color.clone(), strength: 1.5 });
    }
    this.coat = new CoatSim(this.root);
    this.waking = new HalfAwake(this.root);
    this.waking.uniforms.uWrath.value = wrath ? 1 : 0;
    this.hand = findBone(this.root, 'DEF-hand.R') ?? this.root;
  }

  /**
   * Whoever stands in front of this hero, a woven outline of them still shows through. It is drawn after the world
   * and before the hero, only where something nearer than 0.4 m in front hides them.
   */
  showThrough(color: number): void {
    const outline = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false });
    outline.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.4, 0.0));
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `void main() {
        if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard;`);
    };
    const meshes: THREE.SkinnedMesh[] = [];
    this.root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    for (const mesh of meshes) {
      mesh.renderOrder = 2;
      if (!OUTLINED.has((mesh.material as THREE.Material).name)) continue;
      const ghost = new THREE.SkinnedMesh(mesh.geometry, outline);
      ghost.bind(mesh.skeleton, mesh.bindMatrix);
      ghost.frustumCulled = false;
      ghost.renderOrder = 1;
      mesh.parent?.add(ghost);
    }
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
    this.arms?.dispose();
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

  /** `speed` is metres per second across the ground. `strike` is the number of the strike under way, or null. */
  update(dt: number, speed: number, strike: number | null, timed: TimedMove | null = null, blade: BladeMove | null = null): void {
    const next = timed && this.actions.has(timed.move) ? timed.move : chooseMove(speed, strike !== null);
    const again = strike !== null && strike !== this.strike && this.move === 'attack';
    this.strike = strike;
    if (again) this.actions.get('attack')?.reset().play();
    if (next !== this.move) {
      const to = this.actions.get(next);
      if (to) {
        to.reset().play();
        const from = this.actions.get(this.move);
        if (from) to.crossFadeFrom(from, 0.18, false);
        this.move = next;
      }
    }
    const playing = this.actions.get(this.move);
    if (playing) {
      playing.timeScale = timed ? 0 : 1;
      if (timed) playing.time = Math.min(timed.time, playing.getClip().duration);
    }
    if (this.night !== this.nightTarget) {
      this.night = THREE.MathUtils.clamp(this.night + Math.sign(this.nightTarget - this.night) * dt * 1.4, 0, 1);
      this.paintThreads();
    }
    if (this.embers) {
      this.emberClock += dt;
      this.alive = THREE.MathUtils.clamp(this.alive + (timed?.move === 'fall' ? -dt : dt) / EMBER_FADE, 0, 1);
      this.paintEmbers();
    }
    this.arms?.release();
    this.mixer.update(dt);
    this.arms?.apply(dt, blade?.skill ?? null, blade?.time ?? 0, blade?.count ?? -1);
    // running makes its own wind, straight behind the hero
    const strength = 26 * Math.min(1, speed / RUN_SPEED);
    this.coat.wind.set(0, 0.25, -1).transformDirection(this.root.matrixWorld).multiplyScalar(strength);
    this.coat.step(dt);
    this.root.updateMatrixWorld(true); // the dust reads the coat's points, so they must be where the coat is now
    this.orb?.step(dt);
    this.waking.step(dt, this.night, this.root.getWorldPosition(this.feet).y, this.coat.wind);
  }

  /** The boss's fire, every frame: one colour and one heat for his visor, his blade edges and his thread. */
  private paintEmbers(): void {
    const beat = emberAt(this.emberClock);
    // for someone who asks for less motion the fire holds steady, at the glow and colour he has without it
    const shown = this.lessMotion?.matches ? 0 : this.alive;
    const heat = 1 + (beat.heat - 1) * shown;
    this.fire.copy(this.glow).lerp(EMBER_ORANGE, beat.orange * shown * EMBER_REACH);
    // orange gives more light than red, so dim it to match: the colour may drift, and only the beat makes him brighter
    const light = lightOf(this.fire);
    if (light > 0) this.fire.multiplyScalar(lightOf(this.glow) / light);
    for (const visor of this.visors) {
      visor.emissive.copy(this.fire);
      visor.emissiveIntensity = VISOR_GLOW * heat;
    }
    for (const t of this.threads) {
      t.material.emissive.copy(this.fire);
      t.material.emissiveIntensity = t.strength * Math.max(this.night, DAY_SMOULDER) * heat;
    }
  }

  private paintThreads(): void {
    if (this.arms) this.arms.trail.night = this.night;
    for (const t of this.threads) {
      t.material.emissiveIntensity = t.strength * this.night;
      t.material.color.copy(t.gold).multiplyScalar(1 - 0.9 * this.night);
    }
  }
}

export async function loadDreamHero(url = DREAM_ARCHER_URL, options?: DreamHeroOptions): Promise<DreamHero> {
  // Only the download is watched. Reading the file afterwards can take a slow PC a while, and that is no stall.
  const file = await unlessStalled(
    (onProgress) => new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(url, onProgress) as Promise<ArrayBuffer>,
    url
  );
  const hero = new DreamHero(await new GLTFLoader().parseAsync(file, THREE.LoaderUtils.extractUrlBase(url)), options);
  if (url === DREAM_MAGE_URL) hero.giveOrb();
  return hero;
}
