import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { AXE, axeTime, BossDuel, DUEL, isBehind } from '../engine/combat/boss-duel.ts';
import { BLADE_SKILLS, BladeFight, STAMINA, skillFor, type Defence } from '../engine/combat/blade-skills.ts';
import { Combo } from '../engine/combat/combo.ts';
import { GroundMarkView } from '../engine/combat/ground-mark.ts';
import { TwoWorlds } from '../engine/world/two-worlds.ts';
import type { TimedMove } from '../engine/characters/dream-hero.ts';
import { watchForStall } from '../engine/assets/stall-watch.ts';
import { dimNearOthers, type Standing } from '../engine/characters/hero-lights.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DREAM_ARCHER_URL, DREAM_DRAGONCLAW_URL, DREAM_HEALER_URL, DREAM_KNIGHT_URL, DREAM_MAGE_URL, DREAM_MONK_URL, DREAM_MYTHOS_URL, KNIGHT_OPTIONS, MYTHOS_OPTIONS, loadDreamHero, type DreamHero } from '../engine/characters/dream-hero.ts';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  buildHeroCharacterRig,
  buildMythosBossRig,
  updateCharacterRigAnimation,
  type BuiltCharacterRig,
} from '../engine/characters/hero-and-boss-builder.ts';
import { loadGlbFromUrl } from '../engine/assets/glb-loader.ts';
import { SkeletonAnimationMixer } from '../engine/animation/skeleton-mixer.ts';
import { FightScreen, readCalm } from './fight-screen/FightScreen.tsx';
import { PbrTextureData } from '../engine/scene/mesh.ts';
import {
  UnifiedAntigravityWorkspaceShell,
  type WorkspaceCenterView,
} from './UnifiedAntigravityWorkspaceShell.tsx';

interface RealHitNumber {
  id: number;
  /** 0 shows the words alone. */
  damage: number;
  label: string;
  isCrit: boolean;
  screenX: number;
  screenY: number;
  /** -1, 0 or 1: the three newest hits stand side by side, wide enough apart for the longest name. */
  lane: number;
}

/** Drawn all but unseen while the game loads: the browser is slow the first time it paints numbers this large. */
const FIRST_NUMBERS: RealHitNumber[] = [true, false].map((isCrit, i) => (
  { id: -1 - i, damage: 1234567890, label: 'Loading', isCrit, screenX: 50, screenY: 60, lane: i }
));

const SHADOW_KEY = 'dream-shadows';

/** What the hero can do. The buttons, the keys and the mouse all read this one list. Damage is [PLACEHOLDER]. */
const SKILLS = [
  { key: 'LMB', name: 'Shadow Fang', dmg: 220, heavy: false, icon: 'fang' },
  { key: 'RMB', name: 'Twin Viper', dmg: 380, heavy: true, icon: 'viper' },
  { key: 'Q', name: 'Whirlwind', dmg: 310, heavy: false, icon: 'whirl' },
  { key: 'E', name: 'Dream Lunge', dmg: 310, heavy: false, icon: 'lunge' },
  { key: 'R', name: 'Mythos Flame', dmg: 540, heavy: true, icon: 'flame' },
  { key: 'F', name: 'Oathcall', dmg: 440, heavy: true, icon: 'oath' },
] as const;
type Skill = (typeof SKILLS)[number];
const skillOn = (key: Skill['key']): Skill => SKILLS.find((s) => s.key === key)!;

/** The Knight's bar, in the same order. What each key does depends on the direction and Shift held with it. */
const BLADE_KEYS = ['LMB', 'RMB', 'Q', 'E', 'R', 'F'] as const;
type BladeKey = (typeof BLADE_KEYS)[number];
const KEY_WORDS: Record<string, string> = { SHIFT: 'Shift', LMB: 'Left click', RMB: 'Right click' };
/** Every move for the list: one line for each name, with all the keys that fire it. */
const BLADE_MOVES = [...new Set(BLADE_SKILLS.filter((s) => s.sets.length).map((s) => s.name))].map((name) => {
  const all = BLADE_SKILLS.filter((s) => s.name === name && s.sets.length);
  return {
    name,
    defends: all[0].id === 'guard' ? 'Blocks' : all[0].safe ? 'Untouchable' : all[0].armour ? 'Unstoppable' : null,
    tells: all[0].tells.replace(/ (left|right|back)(?=[ .])/, all.length > 1 ? ' that way' : ' $1'),
    // the same move in several directions is told once: A or D + Shift + Q
    keys: [all.map((s) => s.sets[0].split('+')[0]).join(' or '), ...all[0].sets[0].split('+').slice(1)].map((k) => KEY_WORDS[k] ?? k).join(' + '),
  };
});

/** What the bar shows of the sword fight. It changes only when something on the bar changes. */
interface BladeView {
  stamina: number;
  slots: { name: string; icon: string; isSpecial: boolean; isUsed: boolean; cooldown: number; isTired: boolean }[];
}
/** Metres: how wide the boss is, and how close anyone can stand to his middle. */
const BOSS_WIDTH = 0.75;
const BOSS_ROOM = 1.35;
/** Seconds into his fall at which he is on one knee. */
const REEL_POSE = 0.62;

export interface AaaVisualWorldCanvasProps {
  onOpenStudioDrawer?: () => void;
}

/**
 * Generates a soft radial-gradient canvas texture for embers, sparks, and smoke sprites
 * so particles are soft-textured sprites — never hard squares or wire-rings.
 */
function createSoftParticleTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba = 'rgba(0,0,0,0)'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, innerRgba);
  grad.addColorStop(0.42, midRgba);
  grad.addColorStop(1.0, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Myth@s towers: close to three metres to the crown. */
const BOSS_SCALE = 1.58;

export const AaaVisualWorldCanvas: React.FC<AaaVisualWorldCanvasProps> = ({
  onOpenStudioDrawer,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const isCaptureMode = params.get('capture') === '1';
  const isSoloMode = params.get('solo') === '1';
  const isCrowd30Mode = params.get('crowd') === '30';
  const initialWorkspaceMode = params.get('workspace') === '1';
  const initialWorkspaceView = (params.get('view') as WorkspaceCenterView) || 'repos-models';
  const [isUnifiedWorkspaceOpen, setIsUnifiedWorkspaceOpen] = useState<boolean>(initialWorkspaceMode);
  const [skinnedCopyCount, setSkinnedCopyCount] = useState<number>(isCrowd30Mode ? 30 : 1);
  const [measuredFps, setMeasuredFps] = useState<number>(60);
  const skinnedCopyCountRef = useRef<number>(isCrowd30Mode ? 30 : 1);
  skinnedCopyCountRef.current = skinnedCopyCount;
  const pinnedTimeParam = params.get('t') ? parseFloat(params.get('t')!) : null;
  const initialYawParam = params.get('yaw') ? parseFloat(params.get('yaw')!) : null;
  const initialPitchParam = params.get('pitch') ? parseFloat(params.get('pitch')!) : null;
  const initialDistParam = params.get('dist') ? parseFloat(params.get('dist')!) : null;

  const [bossHp, setBossHp] = useState<number>(DUEL.bossHp);
  const [isNightWorld, setIsNightWorld] = useState<boolean>(params.get('day') !== '1');
  const [heroHp, setHeroHp] = useState<number>(DUEL.heroHp);
  const [duelOutcome, setDuelOutcome] = useState<BossDuel['outcome']>(null);
  const [isArenaLoading, setIsArenaLoading] = useState<boolean>(true);
  const [showDodgeHint, setShowDodgeHint] = useState<boolean>(false);
  const [bossStance, setBossStance] = useState<number>(0);
  const [bladeView, setBladeView] = useState<BladeView | null>(null);
  const [aim, setAim] = useState<'free' | 'aiming' | 'refused'>('free');
  const [isMovesOpen, setIsMovesOpen] = useState<boolean>(false);
  const [heroResolve, setHeroResolve] = useState<number>(85);
  const [hitNumbers, setHitNumbers] = useState<RealHitNumber[]>([]);
  const [activeMoveLabel, setActiveMoveLabel] = useState<string>('READY');
  const [mirethMemories, setMirethMemories] = useState<string[]>([
    'Mireth will remember: Vanguard entered the Sunken Bastion',
  ]);

  // While the dashboard covers the arena, the fight stands still and hears no keys.
  const isCoveredRef = useRef(isUnifiedWorkspaceOpen);
  isCoveredRef.current = isUnifiedWorkspaceOpen || isMovesOpen;
  const triggerRollRef = useRef<(() => void) | null>(null);
  const [hasLightShadows, setHasLightShadows] = useState(() => {
    try {
      return localStorage.getItem(SHADOW_KEY) === 'light';
    } catch {
      return false; // storage can be switched off
    }
  });
  const hasLightShadowsRef = useRef(hasLightShadows);
  hasLightShadowsRef.current = hasLightShadows;
  const toggleShadows = () => {
    setHasLightShadows(!hasLightShadows);
    try {
      localStorage.setItem(SHADOW_KEY, hasLightShadows ? 'full' : 'light');
    } catch {
      // it still holds until the page closes
    }
  };
  const triggerAttackRef = useRef<((skill: Skill) => void) | null>(null);
  const triggerBladeRef = useRef<((key: BladeKey) => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 220);
    /** The skill bar sits on the lower part of the picture, so the whole view moves up a little. */
    const liftView = (w: number, h: number) => {
      if (!isSoloMode && !isCaptureMode) camera.setViewOffset(w, h, 0, h * 0.075, w, h);
    };
    liftView(width, height);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.32, // controlled bloom strength
      0.28, // tight radius
      0.88  // high threshold
    );
    composer.addPass(bloomPass);

    // ---------------------------------------------------------------------------
    // 1. REAL TILED CC0 PBR TEXTURES (Verified filenames in public/assets/third_party/textures/)
    // ---------------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();
    const loadPbrTex = (url: string, rx: number, ry: number, isColor = true) => {
      const t = texLoader.load(url);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const flagstoneDiff = loadPbrTex('/assets/third_party/textures/facade/concrete_wall_003_diff_1k.jpg', 7, 7, true);
    const flagstoneNor = loadPbrTex('/assets/third_party/textures/facade/concrete_wall_003_nor_gl_1k.jpg', 7, 7, false);
    const flagstoneArm = loadPbrTex('/assets/third_party/textures/facade/concrete_wall_003_arm_1k.jpg', 7, 7, false);

    const earthDiff = loadPbrTex('/assets/third_party/textures/ground/aerial_grass_rock_diff_1k.jpg', 14, 14, true);
    const earthNor = loadPbrTex('/assets/third_party/textures/ground/aerial_grass_rock_nor_gl_1k.jpg', 14, 14, false);
    const earthRough = loadPbrTex('/assets/third_party/textures/ground/aerial_grass_rock_rough_1k.jpg', 14, 14, false);

    const cragDiff = loadPbrTex('/assets/third_party/textures/rock/rock_face_03_diff_1k.jpg', 1.5, 1.5, true);
    const cragNor = loadPbrTex('/assets/third_party/textures/rock/rock_face_03_nor_gl_1k.jpg', 1.5, 1.5, false);
    const cragArm = loadPbrTex('/assets/third_party/textures/rock/rock_face_03_arm_1k.jpg', 1.5, 1.5, false);

    const dirtDiff = loadPbrTex('/assets/third_party/textures/dirt/dirt_diff_1k.jpg', 6, 6, true);
    const dirtNor = loadPbrTex('/assets/third_party/textures/dirt/dirt_nor_gl_1k.jpg', 6, 6, false);
    const dirtArm = loadPbrTex('/assets/third_party/textures/dirt/dirt_arm_1k.jpg', 6, 6, false);

    const armorMetalDiff = loadPbrTex('/assets/third_party/textures/armor/metal_plate_02_diff_1k.jpg', 3, 3, true);
    const armorMetalNor = loadPbrTex('/assets/third_party/textures/armor/metal_plate_02_nor_gl_1k.jpg', 3, 3, false);

    // ---------------------------------------------------------------------------
    // 3. ONE FILM-SET ARENA: "THE SUNKEN BASTION OF ASHFALL"
    // ---------------------------------------------------------------------------
    const cameraColliders: THREE.Object3D[] = [];

    const outerGroundGeo = new THREE.PlaneGeometry(160, 160, 96, 96);
    outerGroundGeo.rotateX(-Math.PI / 2);
    const gPos = outerGroundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const vx = gPos.getX(i);
      const vz = gPos.getZ(i);
      const r = Math.hypot(vx, vz + 1.5);
      const wave =
        Math.sin(vx * 0.18) * Math.cos(vz * 0.16) * 0.18 +
        Math.sin(vx * 0.45 + vz * 0.38) * 0.06;
      const rimLift = r > 13.5 ? Math.min(1.1, (r - 13.5) * 0.06) : 0;
      gPos.setY(i, rimLift + (r > 10.5 ? wave : wave * 0.15));
    }
    outerGroundGeo.computeVertexNormals();
    const outerGroundMat = new THREE.MeshStandardMaterial({
      map: earthDiff,
      normalMap: earthNor,
      roughnessMap: earthRough,
      roughness: 0.85,
      metalness: 0.06,
      color: new THREE.Color(0x968b7c),
    });
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.receiveShadow = true;
    scene.add(outerGround);
    cameraColliders.push(outerGround);

    // Sunken Bastion Inner Flagstone Courtyard
    const bastionFloorMat = new THREE.MeshStandardMaterial({
      map: flagstoneDiff,
      normalMap: flagstoneNor,
      aoMap: flagstoneArm,
      roughness: 0.64,
      metalness: 0.18,
      color: new THREE.Color(0x988e86),
    });
    const bastionCourtyard = new THREE.Mesh(
      new THREE.CylinderGeometry(11.2, 11.8, 0.36, 48),
      bastionFloorMat
    );
    bastionCourtyard.position.set(0, 0.08, -1.5);
    bastionCourtyard.receiveShadow = true;
    scene.add(bastionCourtyard);

    // Weathered Stone Flagstone Slabs & Rubble Clusters Across the Courtyard (Zero flat circles!)
    const slabMat = new THREE.MeshStandardMaterial({
      map: loadPbrTex('/assets/third_party/textures/facade/concrete_wall_003_diff_1k.jpg', 0.5, 0.4, true),
      normalMap: loadPbrTex('/assets/third_party/textures/facade/concrete_wall_003_nor_gl_1k.jpg', 0.5, 0.4, false),
      roughness: 0.8,
      metalness: 0.02,
      color: new THREE.Color(0x8f8577),
    });
    const weatheredSlabs = [
      [-3.4, -0.5, 2.2, 1.6, 0.4],
      [3.8, -2.4, 2.5, 1.8, 1.1],
      [-1.8, -4.8, 2.1, 1.5, 2.2],
      [2.4, 2.6, 1.9, 1.4, 0.8],
      [-4.4, 2.9, 2.3, 1.7, 1.7],
    ];
    for (const [sx, sz, sw, sd, rot] of weatheredSlabs) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.09, sd), slabMat);
      slab.rotation.y = rot;
      slab.position.set(sx, 0.228, sz);
      slab.castShadow = true;
      slab.receiveShadow = true;
      scene.add(slab);
    }

    // Scattered Crag Boulders & Rubble Rocks around the Bastion
    const cragRockMat = new THREE.MeshStandardMaterial({
      map: cragDiff,
      normalMap: cragNor,
      aoMap: cragArm,
      roughness: 0.72,
      metalness: 0.12,
      color: new THREE.Color(0x887f76),
    });
    const rockClusters = [
      [-9.8, 0.4, -7.2, 1.8, 1.2, 1.5, 0.4],
      [10.2, 0.4, -6.8, 2.1, 1.4, 1.6, -0.6],
      [-10.5, 0.35, 1.5, 1.5, 1.0, 1.3, 1.1],
      [10.4, 0.35, 2.0, 1.7, 1.1, 1.4, 0.2],
      [-6.5, 0.3, -10.8, 2.4, 1.6, 1.8, 0.8],
      [6.8, 0.3, -10.5, 2.2, 1.5, 1.7, -0.5],
      [-4.2, 0.26, 0.8, 0.55, 0.32, 0.48, 0.9],
      [4.5, 0.26, -0.6, 0.62, 0.35, 0.52, -0.4],
      [-2.4, 0.26, 4.2, 0.48, 0.28, 0.42, 0.3],
      [2.8, 0.26, 3.8, 0.52, 0.30, 0.45, -0.7],
    ];
    for (const [bx, by, bz, sx, sy, sz, ry] of rockClusters) {
      const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
      const rAttr = rockGeo.attributes.position;
      for (let i = 0; i < rAttr.count; i++) {
        const vx = rAttr.getX(i);
        const vy = rAttr.getY(i);
        const vz = rAttr.getZ(i);
        const n = 1.0 + 0.16 * Math.sin(vx * 3.7 + vy * 2.3) * Math.cos(vz * 3.1);
        rAttr.setXYZ(i, vx * sx * n, vy * sy * n, vz * sz * n);
      }
      rockGeo.computeVertexNormals();
      const rock = new THREE.Mesh(rockGeo, cragRockMat);
      rock.position.set(bx, by, bz);
      rock.rotation.y = ry;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
      if (sx > 1.2) cameraColliders.push(rock);
    }

    // Torch Point Lights & Soft Flame Sprites on the Bastion Pillars
    const flameSpriteTex = createSoftParticleTexture(
      'rgba(255, 250, 210, 1.0)',
      'rgba(255, 125, 25, 0.78)',
      'rgba(255, 40, 0, 0.0)'
    );
    const torchSpriteMat = new THREE.SpriteMaterial({
      map: flameSpriteTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const torchPositions = [
      [-7.4, 3.85, -7.8],
      [7.4, 3.85, -7.8],
      [-8.8, 3.85, -1.8],
      [8.8, 3.85, -1.8],
    ];
    const torchSprites: THREE.Sprite[] = [];
    const torchLights: THREE.PointLight[] = [];
    for (const [tx, ty, tz] of torchPositions) {
      const tLight = new THREE.PointLight(0xff8429, 3.4, 14, 1.5);
      tLight.position.set(tx, ty + 0.25, tz);
      scene.add(tLight);
      torchLights.push(tLight);

      const sprite = new THREE.Sprite(torchSpriteMat);
      sprite.position.set(tx, ty, tz);
      sprite.scale.set(1.25, 1.65, 1.0);
      scene.add(sprite);
      torchSprites.push(sprite);
    }

    // The sky, the sun or floodlight, the mist and the city: one place, dreamed twice. N turns the world.
    let heroNight = params.get('day') !== '1';
    const worlds = new TwoWorlds(
      { scene, renderer, floors: [bastionFloorMat, slabMat], land: outerGroundMat, torches: torchLights },
      heroNight
    );

    // ---------------------------------------------------------------------------
    // 4. LOAD MODULAR RUINS ARCHITECTURE & TREES
    // ---------------------------------------------------------------------------
    // Ruins and trees that arrive in the middle of a fight stutter it, so the fight waits for them too.
    let isSceneryIn = false;
    const openWithoutScenery = () => {
      if (isSceneryIn) return;
      isSceneryIn = true;
      sceneryWatch.stop();
      arrived();
    };
    // A ruin or tree that stops arriving must not keep the fight shut. It takes its place later, if it ever comes.
    const sceneryWatch = watchForStall(openWithoutScenery);
    const scenery = new THREE.LoadingManager(openWithoutScenery, sceneryWatch.touch);
    const gltfLoader = new GLTFLoader(scenery);

    gltfLoader.load('/assets/third_party/quaternius/ModularRuinsPack.glb', (gltf) => {
      const findMeshObj = (exactOrPartial: string): THREE.Object3D | null => {
        let exact: THREE.Object3D | null = null;
        let partial: THREE.Object3D | null = null;
        gltf.scene.traverse((child) => {
          if (child.name === exactOrPartial) exact = child;
          else if (!partial && child.name.toLowerCase().includes(exactOrPartial.toLowerCase())) {
            partial = child;
          }
        });
        return exact || partial;
      };

      const placePiece = (
        nodeName: string,
        x: number,
        y: number,
        z: number,
        targetHeight: number,
        yawRad = 0,
        applyStonePbr = true
      ) => {
        const src = findMeshObj(nodeName);
        if (!src) return;
        const clone = src.clone(true);
        clone.position.set(0, 0, 0);
        clone.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const scaleFactor = targetHeight / Math.max(size.y, 0.01);
        const holder = new THREE.Group();
        const inner = new THREE.Group();
        inner.add(clone);
        inner.scale.setScalar(scaleFactor);
        inner.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);

        clone.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            const m = c as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            if (applyStonePbr) {
              m.material = new THREE.MeshStandardMaterial({
                map: cragDiff,
                normalMap: cragNor,
                roughness: 0.62,
                metalness: 0.2,
                color: new THREE.Color(0x9a8f86),
              });
            }
          }
        });

        holder.add(inner);
        holder.position.set(x, y, z);
        holder.rotation.y = yawRad;
        scene.add(holder);
        if (targetHeight >= 2.5) cameraColliders.push(holder);
      };

      placePiece('Arch_Gothic_RoundColumn', 0, 0.24, -10.2, 6.8, 0, true);
      placePiece('Arch_Gothic_RoundColumn', -5.6, 0.24, -8.8, 5.8, 0.48, true);
      placePiece('Arch_Gothic_RoundColumn', 5.6, 0.24, -8.8, 5.8, -0.48, true);
      placePiece('Wall_ArchRound_Broken', -9.2, 0.24, -4.8, 4.8, 1.05, true);
      placePiece('Wall_ArchRound_Broken', 9.2, 0.24, -4.8, 4.8, -1.05, true);
      placePiece('Column_Round', -7.4, 0.24, -7.8, 3.2, 0, true);
      placePiece('Column_Round', 7.4, 0.24, -7.8, 3.2, 0, true);
      placePiece('Column_Round', -8.8, 0.24, -1.8, 3.2, 0, true);
      placePiece('Column_Round', 8.8, 0.24, -1.8, 3.2, 0, true);
      placePiece('Column_Round_Short', -6.8, 0.24, 2.8, 1.9, 0.2, true);
      placePiece('Column_Round_Short', 6.8, 0.24, 2.8, 1.9, -0.3, true);
      placePiece('Bricks', -4.8, 0.24, -6.2, 0.9, 0.5, true);
      placePiece('Bricks', 5.1, 0.24, -5.8, 0.9, -0.7, true);
      placePiece('Barrel', -6.2, 0.26, -3.2, 1.05, 0.3, false);
      placePiece('Crate', -5.4, 0.26, -3.6, 0.85, 0.8, false);
      placePiece('Barrel', 6.4, 0.26, -2.8, 1.05, -0.4, false);
      placePiece('Chest_Gold_Base', 0, 0.26, -9.6, 0.8, 0, false);
    }, sceneryWatch.touch);

    for (const treeUrl of [
      '/assets/third_party/quaternius/CommonTree.glb',
      '/assets/third_party/quaternius/TwistedTree.glb',
    ]) {
      gltfLoader.load(treeUrl, (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        const s = 7.2 / Math.max(size.y, 0.01);
        const coords = treeUrl.includes('Twisted')
          ? [
              [-13.5, 0.4, -12.5],
              [13.8, 0.4, -12.0],
              [-15.2, 0.5, -5.5],
              [15.4, 0.5, -5.0],
            ]
          : [
              [-9.5, 0.5, -14.5],
              [9.8, 0.5, -14.2],
              [-4.2, 0.6, -15.8],
              [4.5, 0.6, -15.5],
            ];
        for (const [tx, ty, tz] of coords) {
          const tClone = gltf.scene.clone(true);
          tClone.scale.setScalar(s);
          tClone.position.set(tx, ty, tz);
          tClone.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          scene.add(tClone);
        }
      }, sceneryWatch.touch);
    }

    // ---------------------------------------------------------------------------
    // 5. FOUR IN-HOUSE SCULPTED HEROES (Knight, Elf Archer, Mage, Dark Knight)
    //    AND TOWERING BOSS ("Myth@s, the Crimson Sovereign") — Look Pass 1
    // ---------------------------------------------------------------------------
    const heroRoot = new THREE.Group();
    heroRoot.position.set(0, 0.26, 1.35);
    scene.add(heroRoot);

    const bossRoot = new THREE.Group();
    bossRoot.position.set(0, 0.22, -1.62);
    bossRoot.rotation.y = 0.04; // Faces +Z directly toward the party & camera
    scene.add(bossRoot);

    const bossRig: BuiltCharacterRig = buildMythosBossRig();
    bossRoot.add(bossRig.root);

    // Build all 4 Hero Classes with distinct silhouettes, layered armor/cloth, capes & weapons
    const knightRig = buildHeroCharacterRig('knight');
    knightRig.root.position.set(-2.72, 0.26, 0.42);
    knightRig.root.rotation.y = 0.56; // 3/4 inward angle showing winged helm, lion shield, sword & blue cape
    scene.add(knightRig.root);

    const archerRig = buildHeroCharacterRig('elf-archer');
    archerRig.root.position.set(-1.55, 0.26, -0.58);
    archerRig.root.rotation.y = 0.52; // 3/4 inward angle showing drawn longbow, glowing string/arrow, elf face & green cloak
    scene.add(archerRig.root);

    const mageRig = buildHeroCharacterRig('mage');
    mageRig.root.position.set(1.55, 0.26, -0.58);
    mageRig.root.rotation.y = -0.52; // 3/4 inward angle showing dusk-blue robes, glowing runes, orb staff & blue spell rings
    scene.add(mageRig.root);

    const darkKnightRig = buildHeroCharacterRig('dark-knight');
    darkKnightRig.root.position.set(2.72, 0.26, 0.42);
    darkKnightRig.root.rotation.y = -0.58; // 3/4 inward angle showing horned helm, spiked crimson/black plate, torn red cape & halberd
    scene.add(darkKnightRig.root);

    const partyHeroRigs: BuiltCharacterRig[] = [
      knightRig,
      archerRig,
      mageRig,
      darkKnightRig,
    ];
    // The player: a grown-up hero on the shared skeleton. ?day=1 starts in gold thread, N switches.
    // ?level=1..50 sets how awake she looks; V steps through 1, 20, 35 and 45.
    // The Knight is first to fight with key combinations, so he is who you play. ?hero=archer, mage, healer, dragonclaw or
    // monk plays another hero. ?solo=1 clears the arena and the panels, to look at her alone.
    let dreamHero: DreamHero | null = null;
    let heroSceneClosed = false;
    let heroFailed = false;
    let heroLevel = Number(params.get('level')) || 1;
    const heroLastPos = new THREE.Vector3();
    // each new hero takes the place of the old code-built one
    const party = [
      { name: 'archer', url: DREAM_ARCHER_URL, old: archerRig },
      { name: 'knight', url: DREAM_KNIGHT_URL, old: knightRig },
      { name: 'mage', url: DREAM_MAGE_URL, old: mageRig },
    ];
    // these three have no place in the party yet: whoever plays one takes the Archer's place
    const others = [
      { name: 'healer', url: DREAM_HEALER_URL, old: archerRig },
      { name: 'dragonclaw', url: DREAM_DRAGONCLAW_URL, old: archerRig },
      { name: 'monk', url: DREAM_MONK_URL, old: archerRig },
    ];
    const played = [...party, ...others].find((p) => p.name === (params.get('hero') ?? 'knight')) ?? party[1];
    // ?solo=1&hero=mythos shows the boss alone, standing where the player would.
    const bossAlone = isSoloMode && params.get('hero') === 'mythos';
    if (bossAlone) bossRoot.position.copy(heroRoot.position);
    // The code-built figures only step in when a model fails, so nobody sees them flash past while the real ones load.
    for (const { old } of party) old.root.visible = false;
    bossRig.root.visible = false;
    darkKnightRig.root.visible = false;
    /** The sword fight of the Knight. The other heroes still have one move for each key. */
    const blade = played.name === 'knight' && !isCaptureMode ? new BladeFight() : null;
    const optionsFor = (url: string) => (url === DREAM_KNIGHT_URL ? KNIGHT_OPTIONS : undefined);
    const friends = isSoloMode ? [] : party.filter((p) => p.old !== played.old);
    // The sword fight needs room: the friends watch from the sides, out of the way of a dash.
    if (blade) for (const { old } of friends) old.root.position.x = Math.sign(old.root.position.x) * 3.9;
    // Nobody can fight until the scenery, the player's hero, the friends and the boss are here, or their stand-ins.
    let awaited = 2 + friends.length + (isSoloMode && !bossAlone ? 0 : 1);
    function arrived() {
      awaited -= 1;
    }
    // A soft light travels with the player, so the face reads in a dark arena, and one behind lifts the legs and coat off
    // the dark floor. Both exist from the start, unlit: a light added later makes every material rebuild, which stutters.
    const heroLight = new THREE.PointLight(0xffe8d6, 0, 3.4, 1.8);
    heroLight.position.set(0.9, 2.5, 1.9);
    const heroRim = new THREE.PointLight(0xffc48a, 0, 4, 1.6);
    heroRim.position.set(-1.1, 1.5, -1.5);
    heroRoot.add(heroLight, heroRim);
    if (blade) heroRoot.rotation.y = Math.PI; // he starts with his eyes on the boss
    let heroLit = false;
    const lightSpot = new THREE.Vector3();
    const shineHeroLights = () => {
      const others: Standing[] = [...companions.map(({ root }) => root), ...friends.map(({ old }) => old.root).filter((root) => root.visible)].map((root) => ({ x: root.position.x, y: root.position.y, z: root.position.z, height: 2 }));
      if (mythos && !bossAlone) others.push({ x: bossRoot.position.x, y: bossRoot.position.y, z: bossRoot.position.z, height: 2 * BOSS_SCALE });
      for (const [light, full] of [[heroLight, 5], [heroRim, 9]] as const) {
        light.getWorldPosition(lightSpot);
        light.intensity = heroLit ? full * dimNearOthers(lightSpot, others, 1.9, light.decay) : 0;
      }
    };
    loadDreamHero(played.url, optionsFor(played.url))
      .then((hero) => {
        if (heroSceneClosed) return;
        dreamHero = hero;
        hero.setNight(heroNight, true);
        hero.setLevel(heroLevel, true);
        scene.add(hero.dust);
        hero.root.scale.setScalar(1.12); // the arena and its other fighters are built a little over life size
        heroRoot.add(hero.root);
        if (!isSoloMode) hero.showThrough(0xfff0d0);
        hero.root.visible = hero.dust.visible = !bossAlone;
        heroLit = true;
        heroLastPos.copy(heroRoot.position);
      })
      .catch((err) => {
        heroFailed = true;
        heroRoot.add(played.old.root); // the stand-in goes where the player goes
        played.old.root.position.set(0, 0, 0);
        played.old.root.rotation.set(0, 0, 0);
        played.old.root.visible = !bossAlone;
        console.warn('[DREAM] Hero model did not load, keeping the code-built archer:', err);
      })
      .finally(arrived);

    // The other grown-up heroes stand with the party where the code-built ones stood.
    const companions: DreamHero[] = [];
    for (const { url, old } of friends) {
      loadDreamHero(url, optionsFor(url))
        .then((hero) => {
          if (heroSceneClosed) return;
          companions.push(hero);
          hero.setNight(heroNight, true);
          hero.setLevel(heroLevel, true);
          hero.root.scale.setScalar(1.12);
          hero.root.position.copy(old.root.position);
          hero.root.rotation.copy(old.root.rotation);
          scene.add(hero.root, hero.dust);
        })
        .catch((err) => {
          old.root.visible = true;
          console.warn('[DREAM] Companion model did not load, keeping the code-built one:', err);
        })
        .finally(arrived);
    }

    // Myth@s, the Crimson Sovereign, in the same grown-up build. If he can't load, the code-built one stands in.
    let mythos: DreamHero | null = null;
    let bossFlinch: { id: number; left: number } | null = null;
    if (!isSoloMode || bossAlone) {
      loadDreamHero(DREAM_MYTHOS_URL, MYTHOS_OPTIONS)
        .then((boss) => {
          if (heroSceneClosed) return;
          mythos = boss;
          boss.setNight(true, true);
          boss.setLevel(35, true); // his cape burns, but it is never eaten away
          boss.root.scale.setScalar(BOSS_SCALE);
          bossRoot.add(boss.root);
          scene.add(boss.dust);
        })
        .catch((err) => {
          bossRig.root.visible = true;
          console.warn('[DREAM] Boss model did not load, keeping the code-built one:', err);
        })
        .finally(arrived);
    }

    // ---------------------------------------------------------------------------
    // 5B. IN-HOUSE GLB SKINNED HUMANOID TEST MODEL (test-rigged-humanoid-walk-not-game-art.glb)
    //     Loaded via src/engine/assets/glb-loader.ts, animated via SkeletonAnimationMixer,
    //     deformed with 4-bone Linear Blend Skinning (JOINTS_0 + WEIGHTS_0), tangent-space
    //     normal mapping, and packed ORM PBR textures (1 copy default, 30 copies with ?crowd=30).
    // ---------------------------------------------------------------------------
    interface SkinnedHumanoidInstance {
      mesh: THREE.Mesh;
      mixer: SkeletonAnimationMixer;
      skinUniform: { value: THREE.Matrix4[] };
      baseX: number;
      baseZ: number;
    }
    const skinnedHumanoidInstances: SkinnedHumanoidInstance[] = [];

    const pbrDataToThreeTexture = (texData: PbrTextureData | undefined, isSrgb: boolean): THREE.DataTexture | null => {
      if (!texData) return null;
      const dt = new THREE.DataTexture(
        texData.data,
        texData.width,
        texData.height,
        THREE.RGBAFormat,
        THREE.UnsignedByteType
      );
      dt.flipY = false;
      dt.wrapS = THREE.RepeatWrapping;
      dt.wrapT = THREE.RepeatWrapping;
      dt.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
      dt.needsUpdate = true;
      return dt;
    };

    loadGlbFromUrl('/assets/models/test-rigged-humanoid-walk-not-game-art.glb')
      .then((asset) => {
        if (!asset.meshes.length) return;
        const prim = asset.meshes[0];
        const g = prim.geometry;

        const glbGeo = new THREE.BufferGeometry();
        glbGeo.setAttribute('position', new THREE.BufferAttribute(g.positions, 3));
        glbGeo.setAttribute('normal', new THREE.BufferAttribute(g.normals, 3));
        glbGeo.setAttribute('uv', new THREE.BufferAttribute(g.uvs, 2));
        glbGeo.setAttribute('uv2', new THREE.BufferAttribute(g.uvs, 2));
        glbGeo.setAttribute('tangent', new THREE.BufferAttribute(g.tangents, 4));

        const jointsFloat = new Float32Array(g.joints0.length);
        for (let i = 0; i < g.joints0.length; i++) {
          jointsFloat[i] = g.joints0[i];
        }
        glbGeo.setAttribute('aJoints0', new THREE.BufferAttribute(jointsFloat, 4));
        glbGeo.setAttribute('aWeights0', new THREE.BufferAttribute(g.weights0, 4));
        glbGeo.setIndex(new THREE.BufferAttribute(g.indices, 1));

        const baseMap = pbrDataToThreeTexture(prim.material.baseColorTexture, true);
        const normMap = pbrDataToThreeTexture(prim.material.normalTexture, false);
        const ormMap = pbrDataToThreeTexture(prim.material.ormTexture, false);

        for (let idx = 0; idx < 30; idx++) {
          const mixer = new SkeletonAnimationMixer(asset, 0);
          const skinUniform = {
            value: Array.from({ length: 16 }, () => new THREE.Matrix4()),
          };

          const mat = new THREE.MeshStandardMaterial({
            map: baseMap,
            normalMap: normMap,
            normalScale: new THREE.Vector2(1.15, 1.15),
            aoMap: ormMap,
            aoMapIntensity: 0.9,
            roughnessMap: ormMap,
            metalnessMap: ormMap,
            roughness: 0.42,
            metalness: 0.72,
            color: new THREE.Color(0xdce3ed),
          });
          mat.customProgramCacheKey = () => `dream-inhouse-4bone-lbs-${idx}`;
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uSkinJoints = skinUniform;
            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                `#include <common>
                attribute vec4 aJoints0;
                attribute vec4 aWeights0;
                uniform mat4 uSkinJoints[16];
                mat4 getDreamLbsMatrix() {
                  int j0 = min(15, int(aJoints0.x + 0.5));
                  int j1 = min(15, int(aJoints0.y + 0.5));
                  int j2 = min(15, int(aJoints0.z + 0.5));
                  int j3 = min(15, int(aJoints0.w + 0.5));
                  return aWeights0.x * uSkinJoints[j0]
                       + aWeights0.y * uSkinJoints[j1]
                       + aWeights0.z * uSkinJoints[j2]
                       + aWeights0.w * uSkinJoints[j3];
                }`
              )
              .replace(
                '#include <beginnormal_vertex>',
                `#include <beginnormal_vertex>
                mat3 dreamSkinRot = mat3(getDreamLbsMatrix());
                objectNormal = normalize(dreamSkinRot * objectNormal);
                #ifdef USE_TANGENT
                objectTangent = normalize(dreamSkinRot * objectTangent);
                #endif`
              )
              .replace(
                '#include <begin_vertex>',
                `vec3 transformed = (getDreamLbsMatrix() * vec4(position, 1.0)).xyz;`
              );
          };

          const mesh = new THREE.Mesh(glbGeo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          const col = idx % 6;
          const row = Math.floor(idx / 6);
          const baseX = idx === 0 ? 0.0 : (col - 2.5) * 1.45;
          const baseZ = idx === 0 ? 0.38 : 2.15 - row * 1.15;

          mesh.position.set(baseX, 0.26, baseZ);
          mesh.visible = idx < skinnedCopyCountRef.current;
          scene.add(mesh);

          skinnedHumanoidInstances.push({
            mesh,
            mixer,
            skinUniform,
            baseX,
            baseZ,
          });
        }
      })
      .catch((err) => {
        console.warn('[DREAM] Failed to load test-rigged-humanoid-walk-not-game-art.glb:', err);
      });

    // ---------------------------------------------------------------------------
    // 6. SOFT-TEXTURED PARTICLE SPRITES, RIBBON SLASH TRAILS & IMPACT FLASHES
    // ---------------------------------------------------------------------------
    const emberTex = createSoftParticleTexture(
      'rgba(255, 245, 200, 1.0)',
      'rgba(255, 110, 20, 0.72)',
      'rgba(255, 30, 0, 0.0)'
    );
    const smokeTex = createSoftParticleTexture(
      'rgba(110, 100, 95, 0.32)',
      'rgba(55, 50, 52, 0.14)',
      'rgba(20, 18, 20, 0.0)'
    );

    const emberCount = 180;
    const emberPositions = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      // Deterministic ring distribution outside the central character viewing corridor so embers never photobomb faces/shields
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 5.4 + ((i * 7) % 15) * 0.55;
      emberPositions[i * 3] = Math.cos(ang) * rad;
      emberPositions[i * 3 + 1] = 0.6 + ((i * 13) % 75) * 0.1;
      emberPositions[i * 3 + 2] = Math.sin(ang) * rad - 2.2;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
    const emberParticles = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        map: emberTex,
        size: 0.32,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(emberParticles);

    for (let i = 0; i < 12; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: smokeTex,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      const ang = (i / 12) * Math.PI * 2;
      const rad = 5.2 + (i % 3) * 2.0;
      sp.position.set(Math.cos(ang) * rad, 0.85 + (i % 2) * 0.4, Math.sin(ang) * rad - 1.5);
      sp.scale.set(3.6, 2.0, 1.0);
      scene.add(sp);
    }

    // Tapered Ribbon Slash Trail
    const trailSegments = 16;
    const trailPositions = new Float32Array(trailSegments * 2 * 3);
    const trailColors = new Float32Array(trailSegments * 2 * 4);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 4));
    const trailIndices: number[] = [];
    for (let i = 0; i < trailSegments - 1; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      trailIndices.push(a, b, c, b, d, c);
    }
    trailGeo.setIndex(trailIndices);
    const slashTrailMesh = new THREE.Mesh(
      trailGeo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    slashTrailMesh.frustumCulled = false;
    scene.add(slashTrailMesh);
    const trailHistory: Array<{ tip: THREE.Vector3; base: THREE.Vector3 }> = [];

    const impactLight = new THREE.PointLight(0xffaa33, 0, 9, 1.8);
    scene.add(impactLight);

    const impactFlashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: emberTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    impactFlashSprite.scale.set(2.2, 2.2, 1.0);
    scene.add(impactFlashSprite);

    interface BurstSpark {
      sprite: THREE.Sprite;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
    }
    const burstSparks: BurstSpark[] = [];
    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: emberTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      sp.scale.set(0.32, 0.32, 1);
      scene.add(sp);
      burstSparks.push({
        sprite: sp,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.42,
      });
    }

    // ---------------------------------------------------------------------------
    // 7. REAL HIT DETECTION & DAMAGE POPUPS (Numbers Come From Real Hits Only!)
    // ---------------------------------------------------------------------------
    let strikeCount = 0;
    let activeStrike: {
      id: number;
      moveName: string;
      baseDmg: number;
      isHeavy: boolean;
      elapsed: number;
      duration: number;
      hasConnected: boolean;
    } | null = null;
    let hitIdCounter = 1;

    const projectWorldToScreenPct = (worldPos: THREE.Vector3) => {
      const projected = worldPos.clone().project(camera);
      const sx = Math.min(82, Math.max(18, (projected.x * 0.5 + 0.5) * 100));
      const sy = Math.min(78, Math.max(18, (-projected.y * 0.5 + 0.5) * 100));
      return { sx, sy };
    };

    // The fight itself: he marks the ground and strikes it, and either of them can fall.
    const isFightOn = !isCaptureMode && !isSoloMode;
    const duel = new BossDuel();
    const markView = new GroundMarkView(DUEL.radius, blade !== null);
    if (isFightOn) scene.add(markView.root);
    let bossRecovery: number | null = null; // seconds since his axe hit the ground
    let heroHurt: number | null = null;
    let fallen = 0; // seconds since one of them fell
    let hasDodged = false;
    const rollDir = new THREE.Vector2(0, -1);
    let rollWanted = 0; // seconds an early Space is still remembered

    const startRoll = () => {
      if (!isFightOn || !duel.canAct || awaited > 0 || isCoveredRef.current) return;
      if (blade && !blade.canRoll) {
        rollWanted = 0.22; // pressed while the blow lands: he rolls the moment he can
        return;
      }
      rollWanted = 0;
      if (blade && !blade.spend(DUEL.roll.stamina)) return;
      blade?.stop();
      duel.roll();
      activeStrike = null;
      heroHurt = null;
      const move = readMoveKeys();
      const angle = move ?? heroRoot.rotation.y;
      rollDir.set(Math.sin(angle), Math.cos(angle));
      setActiveMoveLabel('ROLL');
    };
    triggerRollRef.current = startRoll;

    /** The way the held keys point across the ground, seen from the camera. Null when none is held. */
    const readMoveKeys = (): number | null => {
      let x = 0;
      let z = 0;
      if (keys['KeyW'] || keys['ArrowUp']) z -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) z += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) x -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) x += 1;
      return x === 0 && z === 0 ? null : Math.atan2(x, z) + camYaw;
    };

    // -- the sword --
    /** Direction keys held, the newest last: that one picks the skill. */
    const directions: string[] = [];
    /** Which way the sword points: where the camera looks, until the blow itself begins. */
    let aimYaw = 0;
    let hitStop = 0;
    let shake = 0;
    let bladeShown = '';
    let stanceShown = 0;
    const heldShift = () => Boolean(keys['ShiftLeft'] || keys['ShiftRight']);
    const heldDirection = () => directions[directions.length - 1] ?? '';

    const pressBlade = (key: BladeKey) => {
      if (!blade || awaited > 0 || isCoveredRef.current) return;
      if (!duel.canAct || heroHurt !== null) {
        if (key === 'Q') blade.hold();
        return;
      }
      blade.press(heldDirection(), heldShift(), key);
    };
    triggerBladeRef.current = (key) => {
      pressBlade(key);
      if (!keys['KeyQ']) blade?.release(); // a button on the screen is never held, but the key may be
    };

    /** Where he stands from the hero, along the aim and to its right. */
    const bossFromAim = () => {
      const x = bossRoot.position.x - heroRoot.position.x;
      const z = bossRoot.position.z - heroRoot.position.z;
      return { ahead: x * Math.sin(aimYaw) + z * Math.cos(aimYaw), aside: -x * Math.cos(aimYaw) + z * Math.sin(aimYaw) };
    };

    const heroDefence = (): Defence => {
      const defence = blade?.defence ?? 'open';
      if (defence !== 'block' && defence !== 'parry') return defence;
      const { ahead, aside } = bossFromAim();
      return Math.abs(Math.atan2(aside, ahead)) < 1.2 ? defence : 'open'; // a guard covers only the front
    };

    const jolt = (seconds: number, metres: number) => {
      hitStop = Math.max(hitStop, seconds);
      if (!readCalm()) shake = Math.max(shake, metres);
    };

    /** Carries the hero with the skill under way and lets its blow land. */
    const stepBlade = (dt: number) => {
      if (!blade) return;
      if (!blade.skill || blade.skill.id === 'guard' || blade.time < blade.skill.startup) aimYaw = camYaw + Math.PI;
      const { forward, right } = blade.step(dt, duel.canAct && heroHurt === null);
      if (rollWanted > 0) {
        rollWanted -= dt;
        if (blade.canRoll) startRoll();
      }
      moveHero(forward * Math.sin(aimYaw) - right * Math.cos(aimYaw), forward * Math.cos(aimYaw) + right * Math.sin(aimYaw));
      const { ahead, aside } = bossFromAim();
      if (isFightOn && duel.outcome === null && blade.lands(ahead, aside, BOSS_WIDTH)) {
        const s = blade.skill!;
        const x = heroRoot.position.x - bossRoot.position.x;
        const z = heroRoot.position.z - bossRoot.position.z;
        const fromBehind = isBehind(bossRoot.rotation.y, x, z);
        const isHeavy = s.shock >= 14;
        const away = Math.max(0.01, Math.hypot(x, z));
        if (!duel.mark && bossRecovery === null && !duel.isReeling) bossFlinch = { id: blade.count, left: 0.35 };
        spawnRealHitImpact(
          new THREE.Vector3(bossRoot.position.x + (x / away) * 0.5, 1.55, bossRoot.position.z + (z / away) * 0.5),
          fromBehind ? `${s.name}, from behind` : s.name,
          duel.worth(blade.damage, fromBehind),
          isHeavy,
        );
        jolt(isHeavy ? 0.1 : 0.05, isHeavy ? 0.07 : 0.025);
        if (duel.shake(s.shock)) reels();
      }
      const now: BladeView = {
        stamina: Math.round((blade.stamina / STAMINA.max) * 50) * 2,
        slots: BLADE_KEYS.map((key) => {
          const s = skillFor(heldDirection(), heldShift(), key)!;
          return {
            name: s.name,
            icon: s.icon,
            isSpecial: s.sets[0] !== key,
            isUsed: blade.skill !== null && (blade.skill.name === s.name || (s.id === 'light1' && blade.skill.id.startsWith('light'))),
            cooldown: s.cooldown ? Math.ceil(Math.max(0, blade.cooldownLeft(s) / s.cooldown) * 20) / 20 : 0,
            isTired: blade.stamina < s.stamina,
          };
        }),
      };
      const key = JSON.stringify(now);
      if (key !== bladeShown) {
        bladeShown = key;
        setBladeView(now);
      }
    };

    /** His stance is broken: he reels, and the hero has a moment to give him everything. */
    const reels = () => {
      markView.hide();
      bossFlinch = null;
      bossRecovery = null;
      setShowDodgeHint(false);
      sayAt(bossRoot.position, 'He reels!');
      jolt(0.14, 0.1);
    };

    /** Moves the hero on the ground, inside the arena and never through the boss. */
    const moveHero = (dx: number, dz: number) => {
      const at = heroRoot.position;
      at.x += dx;
      at.z += dz;
      const x = at.x - bossRoot.position.x;
      const z = at.z - bossRoot.position.z;
      const away = Math.hypot(x, z);
      if (isFightOn && duel.outcome !== 'won' && away < BOSS_ROOM) {
        at.x = bossRoot.position.x + (away > 0.01 ? x / away : 0) * BOSS_ROOM;
        at.z = bossRoot.position.z + (away > 0.01 ? z / away : 1) * BOSS_ROOM;
      }
      at.x = Math.max(-9.5, Math.min(9.5, at.x));
      at.z = Math.max(-8.5, Math.min(8.5, at.z));
    };

    const stepDuel = (dt: number) => {
      const wasRolling = duel.isRolling;
      const target = duel.mark;
      for (const event of duel.step(dt, heroRoot.position, heroDefence())) {
        if (event === 'mark') {
          bossRecovery = null;
          bossFlinch = null;
          if (!hasDodged) setShowDodgeHint(true);
        } else if (event === 'strike' && target) {
          bossRecovery = 0;
          markView.show(target.x, 0.31, target.z, 1);
          markView.blast();
          impactLight.position.set(target.x, 1.2, target.z);
          impactLight.intensity = 9;
          hasDodged = true; // unless the next event says the blow landed
          setShowDodgeHint(false);
        } else if (event === 'hero-hit') {
          hasDodged = false;
          heroHurt = 0;
          activeStrike = null;
          blade?.stop();
          setHeroHp(duel.heroHp);
          jolt(0.08, 0.12);
        } else if (event === 'blocked' || event === 'braced') {
          setHeroHp(duel.heroHp);
          sayAt(heroRoot.position, event === 'blocked' ? 'Blocked' : 'Held');
          jolt(0.06, 0.05);
        } else if (event === 'thrown-back') {
          sparkAt(heroRoot.position.clone().lerp(bossRoot.position, 0.35).setY(1.7), true);
          sayAt(heroRoot.position, 'Thrown back!');
          jolt(0.14, 0.06);
        } else if (event === 'reels') {
          reels();
        } else if (event === 'lost') {
          fallen = 0;
          blade?.stop();
          setHeroHp(duel.heroHp);
          setDuelOutcome('lost');
        } else if (event === 'restart') {
          setDuelOutcome(null);
          if (blade) blade.stamina = STAMINA.max;
          setHeroHp(duel.heroHp);
          setBossHp(duel.bossHp);
        }
      }
      if (wasRolling && !duel.isRolling) setActiveMoveLabel('READY');
      if (duel.mark) markView.show(duel.mark.x, 0.31, duel.mark.z, 1 - duel.mark.left / duel.mark.total);
      markView.step(dt);
      const stance = duel.isReeling ? 1 : Math.round((duel.stance / DUEL.stance.full) * 50) / 50;
      if (stance !== stanceShown) setBossStance((stanceShown = stance));
      if (bossRecovery !== null && (bossRecovery += dt) > AXE.end - AXE.down) bossRecovery = null;
      if (heroHurt !== null && (heroHurt += dt) > 0.33) heroHurt = null;
      if (duel.outcome) fallen += dt;

      // he turns to the hero, and to his mark once it is set
      if (duel.outcome !== 'won' && bossRecovery === null && !duel.isReeling) {
        const at = duel.mark ?? heroRoot.position;
        const turn = Math.atan2(at.x - bossRoot.position.x, at.z - bossRoot.position.z) - bossRoot.rotation.y;
        bossRoot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 5);
      }
    };

    const heroTimedMove = (): TimedMove | null => {
      if (duel.outcome === 'lost') return { move: 'fall', time: fallen };
      if (duel.isRolling) return { move: 'roll', time: 0.1 + duel.rollProgress * 1.3 };
      return heroHurt !== null ? { move: 'hurt', time: heroHurt } : null;
    };

    const bossTimedMove = (): TimedMove | null => {
      if (duel.outcome === 'won') return { move: 'fall', time: fallen };
      if (duel.isReeling) {
        // he sinks to a knee, sways there, and comes up again
        const t = duel.reelTime;
        const down = Math.min(1, t / 0.4) * Math.min(1, Math.max(0, (DUEL.stance.reels - t) / 0.45));
        return { move: 'fall', time: REEL_POSE * THREE.MathUtils.smoothstep(down, 0, 1) + Math.sin(t * 5) * 0.015 * down };
      }
      if (duel.mark) return { move: 'strike', time: axeTime(duel.mark) };
      return bossRecovery !== null ? { move: 'strike', time: AXE.down + bossRecovery } : null;
    };

    /** Light and sparks where two things met. */
    const sparkAt = (impactPos: THREE.Vector3, isHeavy: boolean) => {
      impactLight.position.copy(impactPos);
      impactLight.intensity = isHeavy ? 6.5 : 4.2;
      impactFlashSprite.position.copy(impactPos);
      impactFlashSprite.material.opacity = 0.82;
      impactFlashSprite.scale.setScalar((isHeavy ? 2.4 : 1.7) * (blade ? 0.5 : 1)); // the sword's camera stands much closer

      burstSparks.forEach((bs, i) => {
        bs.sprite.position.copy(impactPos);
        const angle = (i / burstSparks.length) * Math.PI * 2 + Math.random() * 0.4;
        const speed = (isHeavy ? 5.2 : 3.4) + Math.random() * 3.2;
        bs.vel.set(Math.cos(angle) * speed, 2.0 + Math.random() * 3.5, Math.sin(angle) * speed);
        bs.life = 0.001;
        bs.maxLife = 0.32 + Math.random() * 0.22;
        bs.sprite.material.opacity = 1.0;
      });
    };

    const showNumber = (at: THREE.Vector3, label: string, damage: number, isCrit: boolean) => {
      const { sx, sy } = projectWorldToScreenPct(at);
      const id = hitIdCounter++;
      setHitNumbers((prev) => [
        ...prev.slice(-2),
        // below the boss bar and the warning
        { id, damage, label, isCrit, screenX: sx, screenY: Math.max(36, sy - 4), lane: (id % 3) - 1 },
      ]);
    };
    /** Words over someone's head, without a number. */
    const sayAt = (at: THREE.Vector3, words: string) => showNumber(at.clone().setY(2.6), words, 0, true);

    const spawnRealHitImpact = (impactPos: THREE.Vector3, moveName: string, baseDmg: number, isHeavy: boolean) => {
      sparkAt(impactPos, isHeavy);
      const variance = Math.floor((Math.sin(hitIdCounter * 19.7) * 0.5 + 0.5) * 42);
      const finalDamage = baseDmg + variance;

      if (isFightOn) {
        if (duel.hitBoss(finalDamage) === 'won') {
          fallen = 0;
          bossRecovery = null;
          markView.hide();
          setShowDodgeHint(false);
          setDuelOutcome('won');
        }
        setBossHp(duel.bossHp);
      }
      setHeroResolve((prev) => Math.min(100, prev + (isHeavy ? 12 : 6)));
      setMirethMemories((prev) => [
        `Mireth will remember: ${moveName} struck Myth@s (${finalDamage})`,
        ...prev.slice(0, 2),
      ]);
      showNumber(impactPos.clone().add(new THREE.Vector3(0, 1.1, 0)), moveName, finalDamage, isHeavy);
    };

    const startHeroAttack = ({ name, dmg: baseDmg, heavy: isHeavy }: Skill) => {
      const moveName = name.toUpperCase();
      if (awaited > 0 || (isFightOn && !duel.canAct)) return;
      // a new blow waits until the last one has had its chance to land
      if (activeStrike && activeStrike.elapsed < activeStrike.duration * 0.8) return;
      setActiveMoveLabel(moveName);
      activeStrike = {
        id: ++strikeCount,
        moveName,
        baseDmg,
        isHeavy,
        elapsed: 0,
        duration: isHeavy ? 0.65 : 0.48,
        hasConnected: false,
      };
    };
    triggerAttackRef.current = startHeroAttack;

    // ---------------------------------------------------------------------------
    // 8. MOUSE ORBIT + SCROLL WHEEL ZOOM + SMOOTH FOLLOW + RAYCAST WALL COLLISION
    // ---------------------------------------------------------------------------
    let camYaw = initialYawParam !== null ? initialYawParam : 0.0;
    let camPitch = initialPitchParam !== null ? initialPitchParam : blade ? 0.03 : 0.24;
    /** With the sword the camera sits close behind the shoulder and may look up at him. */
    const lowest = blade ? -0.12 : 0.14;
    let stepBack = 0;
    let camDist = initialDistParam !== null ? initialDistParam : blade && !isSoloMode ? 5.5 : 7.6;
    const smoothFocus = new THREE.Vector3(0, 1.65, 1.5);
    const raycaster = new THREE.Raycaster();

    let isDraggingCamera = false;
    let dragButton = -1;
    let dragStartX = 0;
    let dragStartY = 0;
    let totalDragPixels = 0;

    const canvasEl = renderer.domElement;
    canvasEl.style.touchAction = 'none';
    canvasEl.style.cursor = 'grab';

    // The first click takes the mouse for aiming; from then on it turns the camera and both buttons strike.
    // Esc gives it back. Where the browser refuses, holding a button and dragging turns the camera instead.
    let isAiming = false;
    let wasAiming = false;
    let isRefused = false;
    const onAimChange = () => {
      isAiming = document.pointerLockElement === canvasEl;
      wasAiming ||= isAiming;
      if (!isAiming) blade?.release();
      setAim(isAiming ? 'aiming' : isRefused ? 'refused' : 'free');
    };
    const onAimRefused = () => {
      if (wasAiming) return; // a second click too soon after Esc is refused too, but only for a moment
      isRefused = true;
      setAim('refused');
    };
    if (blade) {
      document.addEventListener('pointerlockchange', onAimChange);
      document.addEventListener('pointerlockerror', onAimRefused);
    }

    const onPointerDown = (e: PointerEvent) => {
      if (blade && !isSoloMode) {
        if (!isAiming && !isRefused) {
          try {
            // newer browsers answer with a promise, older ones only with the event
            void Promise.resolve(canvasEl.requestPointerLock() as unknown).catch(onAimRefused);
            return;
          } catch {
            onAimRefused(); // phones have no pointer capture at all: drag to look, tap to strike
          }
        }
        if (isAiming) return;
      }
      isDraggingCamera = true;
      dragButton = e.button;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      totalDragPixels = 0;
      canvasEl.style.cursor = 'grabbing';
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event pointer capture errors
      }
    };

    // Blows come from mousedown: pointerdown is sent only for the first button, so a second one held with it would be lost.
    const onMouseDown = (e: MouseEvent) => {
      if (!blade || isSoloMode || (!isAiming && !isRefused)) return;
      if (e.button === 0) pressBlade('LMB');
      if (e.button === 2) pressBlade('RMB');
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isAiming && !isCoveredRef.current) {
        camYaw -= e.movementX * 0.0026;
        camPitch = Math.max(lowest, Math.min(1.25, camPitch + e.movementY * 0.0022));
        return;
      }
      if (!isDraggingCamera) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      totalDragPixels += Math.hypot(dx, dy);

      camYaw -= dx * 0.0075;
      camPitch = Math.max(lowest, Math.min(1.25, camPitch + dy * 0.0065));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDraggingCamera) return;
      isDraggingCamera = false;
      canvasEl.style.cursor = 'grab';
      try {
        canvasEl.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event pointer capture errors
      }
      if (totalDragPixels < 5 && !isCaptureMode && !blade) {
        if (dragButton === 2) {
          startHeroAttack(skillOn('RMB'));
        } else if (dragButton === 0) {
          startHeroAttack(skillOn('LMB'));
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camDist = Math.max(3.2, Math.min(16.5, camDist + e.deltaY * 0.005));
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('wheel', onWheel, { passive: false });
    canvasEl.addEventListener('contextmenu', onContextMenu);

    (window as unknown as Record<string, unknown>).__dreamCamera = {
      getState: () => ({
        yaw: camYaw,
        pitch: camPitch,
        dist: camDist,
        pos: camera.position.toArray(),
      }),
      setOrbit: (yaw: number, pitch: number, dist: number) => {
        camYaw = yaw;
        camPitch = Math.max(lowest, Math.min(1.25, pitch));
        camDist = Math.max(3.2, Math.min(16.5, dist));
      },
    };

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCoveredRef.current) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return; // someone is typing
      keys[e.code] = true;
      const pressedOn = e.target instanceof HTMLElement ? e.target.closest('button, a') : null;
      if (e.code === 'Space' && isFightOn && (!pressedOn || pressedOn.hasAttribute('data-skill'))) {
        e.preventDefault(); // no page scroll, and no second press of the last skill button
        if (!e.repeat) startRoll();
      }
      if (e.code === 'KeyN' && !e.repeat) {
        heroNight = !heroNight;
        worlds.setNight(heroNight);
        setIsNightWorld(heroNight);
        dreamHero?.setNight(heroNight);
        for (const c of companions) c.setNight(heroNight);
      }
      if (e.code === 'KeyV' && !e.repeat) {
        heroLevel = heroLevel < 20 ? 20 : heroLevel < 35 ? 35 : heroLevel < 45 ? 45 : 1;
        dreamHero?.setLevel(heroLevel);
        for (const c of companions) c.setLevel(heroLevel);
      }
      if (e.repeat) return; // a held key is one blow, not many
      const letter = e.code.replace(/^Key/, '');
      if (blade) {
        if (Combo.DIRECTIONS.includes(letter)) directions.push(letter);
        const pressed = BLADE_KEYS.find((k) => k === letter);
        if (pressed) pressBlade(pressed);
        return;
      }
      const skill = SKILLS.find((k) => e.code === `Key${k.key}`);
      if (skill) startHeroAttack(skill);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
      const at = directions.indexOf(e.code.replace(/^Key/, ''));
      if (at >= 0) directions.splice(at, 1);
      if (e.code === 'KeyQ') blade?.release();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    // a key let go in another window never reports back, so let go of all of them on the way out
    const letGoOfKeys = () => {
      for (const code of Object.keys(keys)) keys[code] = false;
      directions.length = 0;
      blade?.release();
    };
    window.addEventListener('blur', letGoOfKeys);

    // ---------------------------------------------------------------------------
    // 9. MAIN ANIMATION LOOP & IN-HOUSE ARTICULATED RIG POSE DRIVER
    // ---------------------------------------------------------------------------
    const clock = new THREE.Clock();
    let animId = 0;
    let fpsFrames = 0;
    let fpsAccumSec = 0;
    let currentRollingFps = 60.0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const frameSec = clock.getDelta(); // the true time, for the frame rate shown
      const rawDt = Math.min(frameSec, 0.05);
      if (isCoveredRef.current) {
        letGoOfKeys();
        if (isAiming) document.exitPointerLock();
        return;
      }
      if (frameSec > 0.0001) {
        fpsFrames++;
        fpsAccumSec += frameSec;
        if (fpsAccumSec >= 0.4) {
          currentRollingFps = Number((fpsFrames / fpsAccumSec).toFixed(1));
          setMeasuredFps(currentRollingFps);
          fpsFrames = 0;
          fpsAccumSec = 0;
        }
      }
      (window as unknown as Record<string, unknown>).__dreamRealModelMetrics = {
        fps: currentRollingFps,
        frameTimeMs: Number((frameSec * 1000).toFixed(2)),
        skinnedCopies: skinnedCopyCountRef.current,
        loadedInstances: skinnedHumanoidInstances.length,
        trianglesPerCopy: 2688,
        bonesPerCopy: 16,
      };
      const simTime = pinnedTimeParam !== null ? pinnedTimeParam : clock.getElapsedTime();
      // a blow that lands holds the moment for a few hundredths of a second, so it is felt
      const dt = pinnedTimeParam !== null ? 0.016 : hitStop > 0 ? rawDt * 0.06 : rawDt;
      hitStop = Math.max(0, hitStop - rawDt);

      if (isCaptureMode || pinnedTimeParam !== null) {
        const cycleT = pinnedTimeParam !== null ? pinnedTimeParam : simTime % 7.0;
        if (cycleT < 1.8) {
          const alpha = Math.min(1, cycleT / 1.8);
          heroRoot.position.set(0, 0.26, 4.2 - alpha * 5.2);
        } else if (cycleT < 4.2) {
          heroRoot.position.set(Math.sin((cycleT - 1.8) * 1.6) * 0.55, 0.26, -1.25);
        } else {
          heroRoot.position.set(0, 0.26, -1.15);
        }
      } else {
        const held = readMoveKeys();
        const rolling = duel.isRolling;
        // a skill carries the hero itself; its last part can be walked out of
        const skill = blade?.skill;
        const isBusy = Boolean(blade && skill && (skill.id === 'guard' || blade.time < skill.startup + skill.active + skill.recovery * 0.5));
        const canWalk = !rolling && !isBusy && duel.outcome !== 'lost' && !(blade && heroHurt !== null);
        const speed = rolling ? duel.rollSpeed : held !== null && canWalk ? (blade && heldShift() ? 8 : 5.8) : 0;
        if (speed > 0) {
          const dirX = rolling ? rollDir.x : Math.sin(held ?? 0);
          const dirZ = rolling ? rollDir.y : Math.cos(held ?? 0);
          moveHero(dirX * speed * dt, dirZ * speed * dt);
        }
        stepBlade(dt);
      }
      if (isFightOn) stepDuel(dt);

      const swingProgress = activeStrike ? activeStrike.elapsed / activeStrike.duration : 0;
      const swingAngleRad = activeStrike ? Math.sin(swingProgress * Math.PI) * 1.15 : 0;

      for (const c of companions) c.update(dt, 0, null);
      const stepX = heroRoot.position.x - heroLastPos.x;
      const stepZ = heroRoot.position.z - heroLastPos.z;
      const heroSpeed = dt > 0 ? Math.hypot(stepX, stepZ) / dt : 0;
      const isSwinging = Boolean(blade?.skill && !duel.isRolling);
      if (isSwinging) {
        const turn = aimYaw - heroRoot.rotation.y;
        heroRoot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 26);
      } else if (heroSpeed > 0.15) {
        const turn = Math.atan2(stepX, stepZ) - heroRoot.rotation.y;
        heroRoot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12);
      }
      heroLastPos.copy(heroRoot.position);
      dreamHero?.update(dt, isSwinging ? 0 : heroSpeed, activeStrike?.id ?? null, heroTimedMove(), blade);
      shineHeroLights();

      // Drive procedural breathing, cape billowing, spell rings, bow draw & halberd poise on all 4 Heroes + Myth@s
      for (const rig of partyHeroRigs) {
        updateCharacterRigAnimation(rig, simTime, dt, swingAngleRad);
      }
      if (bossFlinch && (bossFlinch.left -= dt) <= 0) bossFlinch = null;
      if (mythos) mythos.update(dt, 0, bossFlinch?.id ?? null, bossTimedMove());
      else updateCharacterRigAnimation(bossRig, simTime, dt, swingAngleRad * 0.4);

      // Drive In-House GLB Skinned Humanoid (Walk + Idle clip blend & 4-bone Linear Blend Skinning)
      const activeCopies = skinnedCopyCountRef.current;
      for (let idx = 0; idx < skinnedHumanoidInstances.length; idx++) {
        const inst = skinnedHumanoidInstances[idx];
        const isVisible = idx < activeCopies && !(activeCopies === 1 && !heroFailed);
        inst.mesh.visible = isVisible;
        if (!isVisible) continue;

        const blendWeight = 0.16 * (0.5 + 0.5 * Math.sin(simTime * 1.35 + idx * 0.42));
        inst.mixer.setBlendClips('Walk', 'Idle', blendWeight);
        const flatJoints = inst.mixer.evaluateAtTime(simTime * 1.35 + idx * 0.19);
        for (let b = 0; b < 16; b++) {
          inst.skinUniform.value[b].fromArray(flatJoints, b * 16);
        }

        if (activeCopies === 1 && idx === 0) {
          // Walk patrol stride in the Sunken Bastion courtyard right next to the 4 code-built heroes
          const stridePhase = simTime * 1.05;
          const walkZ = 0.35 + Math.sin(stridePhase) * 0.65;
          const walkX = Math.cos(stridePhase * 0.5) * 0.32;
          inst.mesh.position.set(walkX, 0.26, walkZ);
          inst.mesh.rotation.y = Math.sin(stridePhase * 0.5) * 0.35;
        } else {
          // 30-character crowd walking formation across the Sunken Bastion courtyard
          const walkZ = inst.baseZ + Math.sin(simTime * 1.2 + idx * 0.35) * 0.32;
          inst.mesh.position.set(inst.baseX, 0.26, walkZ);
          inst.mesh.rotation.y = Math.sin(simTime * 0.7 + idx * 0.25) * 0.22;
        }
      }

      // Resolve Real Hit Detection on Active Swing Frame
      if (activeStrike) {
        activeStrike.elapsed += dt;
        const progress = activeStrike.elapsed / activeStrike.duration;
        if (!activeStrike.hasConnected && progress >= 0.35 && progress <= 0.78) {
          const tipWorld = new THREE.Vector3();
          (dreamHero?.hand ?? knightRig.parts.weaponTip).getWorldPosition(tipWorld);
          const distBoss = tipWorld.distanceTo(
            bossRoot.position.clone().add(new THREE.Vector3(0, 1.6, 0))
          );
          if (distBoss <= 5.6) {
            activeStrike.hasConnected = true;
            // he shrugs blows off while his axe is moving
            if (!duel.mark && bossRecovery === null) bossFlinch = { id: activeStrike.id, left: 0.45 };
            const hitPos = bossRoot.position
              .clone()
              .add(new THREE.Vector3(0, 1.75, 0));
            spawnRealHitImpact(
              hitPos,
              activeStrike.moveName,
              activeStrike.baseDmg,
              activeStrike.isHeavy
            );
          }
        }
        if (activeStrike.elapsed >= activeStrike.duration) {
          activeStrike = null;
          setActiveMoveLabel('READY');
        }
      }

      // Update Tapered Weapon Slash Ribbon Trail
      const tipPos = new THREE.Vector3();
      knightRig.parts.weaponTip.getWorldPosition(tipPos);
      const basePos = knightRig.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
      const ribbonBase = basePos.clone().lerp(tipPos, 0.45);

      trailHistory.unshift({ tip: tipPos.clone(), base: ribbonBase });
      if (trailHistory.length > trailSegments) trailHistory.pop();

      const tPosAttr = trailGeo.attributes.position as THREE.BufferAttribute;
      const tColAttr = trailGeo.attributes.color as THREE.BufferAttribute;
      const trailAlphaScale = activeStrike && !dreamHero ? 0.78 : 0.0; // the ribbon belongs to the old knight's sword
      for (let i = 0; i < trailSegments; i++) {
        const sample = trailHistory[Math.min(i, trailHistory.length - 1)] || {
          tip: basePos,
          base: basePos,
        };
        const fade = Math.pow(1.0 - i / (trailSegments - 1), 1.7) * trailAlphaScale;
        tPosAttr.setXYZ(i * 2, sample.base.x, sample.base.y, sample.base.z);
        tPosAttr.setXYZ(i * 2 + 1, sample.tip.x, sample.tip.y, sample.tip.z);
        tColAttr.setXYZW(i * 2, 1.0, 0.58, 0.16, fade * 0.3);
        tColAttr.setXYZW(i * 2 + 1, 1.0, 0.86, 0.48, fade);
      }
      tPosAttr.needsUpdate = true;
      tColAttr.needsUpdate = true;

      if (impactLight.intensity > 0.05) {
        impactLight.intensity *= Math.pow(0.04, dt);
      } else {
        impactLight.intensity = 0;
      }
      if (impactFlashSprite.material.opacity > 0.02) {
        impactFlashSprite.material.opacity *= Math.pow(0.03, dt);
      } else {
        impactFlashSprite.material.opacity = 0;
      }

      for (const bs of burstSparks) {
        if (bs.life > 0) {
          bs.life += dt;
          if (bs.life >= bs.maxLife) {
            bs.life = 0;
            bs.sprite.material.opacity = 0;
          } else {
            bs.sprite.position.addScaledVector(bs.vel, dt);
            bs.vel.y -= 9.8 * dt;
            bs.sprite.material.opacity = 1.0 - bs.life / bs.maxLife;
          }
        }
      }

      const eAttr = emberGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < emberCount; i++) {
        let ey = eAttr.getY(i) + dt * (1.1 + (i % 4) * 0.35);
        const ex = eAttr.getX(i) + Math.sin(simTime * 1.5 + i) * 0.36 * dt;
        if (ey > 8.5) ey = 0.25;
        eAttr.setXY(i, ex, ey);
      }
      eAttr.needsUpdate = true;

      worlds.update(dt);
      torchSprites.forEach((sp, idx) => {
        const flicker = 1.2 + Math.sin(simTime * 11 + idx * 2.3) * 0.14;
        sp.scale.set(flicker, flicker * 1.32, 1);
      });

      // Update Camera Position with Smooth Follow & Raycast Wall/Ground Collision
      const desiredFocus = new THREE.Vector3(
        heroRoot.position.x * 0.65,
        // look a little higher where the boss bar hangs lower, so it never covers his face
        heroRoot.position.y + (window.innerWidth < 1280 && !isCaptureMode ? 2.3 : 1.75),
        heroRoot.position.z * 0.55 - 0.8
      );
      if (blade && !isSoloMode) {
        // a little to the right of him, so he never stands in front of what he aims at
        desiredFocus.set(heroRoot.position.x + Math.cos(camYaw) * 0.6, heroRoot.position.y + 1.85, heroRoot.position.z - Math.sin(camYaw) * 0.6);
      }
      if (isSoloMode) desiredFocus.copy(heroRoot.position).setY(heroRoot.position.y + 1.0);
      // While the ring is on the ground the camera eases back, so all of it shows above the skill bar.
      // close behind the sword the falling boss would fill the view, so step well back and watch him go down
      const wantedBack = blade && duel.outcome === 'won' ? 3 : markView.root.visible && !isSoloMode ? 1 : 0;
      stepBack += (wantedBack - stepBack) * Math.min(1, dt * 5);
      desiredFocus.y -= stepBack * 0.1;
      smoothFocus.lerp(desiredFocus, Math.min(1, rawDt * (blade ? 14 : 8)));

      let effectiveYaw = camYaw;
      let effectivePitch = camPitch + (blade ? stepBack * 0.12 : 0); // a little from above, so the ring reads as a ring
      let effectiveDist = camDist + stepBack * (blade ? 0.8 : 3.8);

      if ((isCaptureMode || pinnedTimeParam !== null) && initialYawParam === null) {
        effectiveYaw = 0.0;
        effectivePitch = 0.36;
        effectiveDist = 7.4;
      }

      const offset = new THREE.Vector3(
        Math.sin(effectiveYaw) * Math.cos(effectivePitch) * effectiveDist,
        Math.sin(effectivePitch) * effectiveDist,
        Math.cos(effectiveYaw) * Math.cos(effectivePitch) * effectiveDist
      );
      const desiredCamPos = smoothFocus.clone().add(offset);

      const rayDir = desiredCamPos.clone().sub(smoothFocus);
      const maxRayDist = rayDir.length();
      if (maxRayDist > 0.01 && cameraColliders.length > 0) {
        raycaster.set(smoothFocus, rayDir.normalize());
        raycaster.far = maxRayDist;
        const hits = raycaster.intersectObjects(cameraColliders, true);
        if (hits.length > 0 && hits[0].distance < maxRayDist) {
          const safeDist = Math.max(2.2, hits[0].distance - 0.35);
          desiredCamPos.copy(smoothFocus).addScaledVector(rayDir, safeDist);
        }
      }
      desiredCamPos.y = Math.max(0.85, desiredCamPos.y);

      camera.position.copy(desiredCamPos);
      camera.lookAt(smoothFocus);
      if (shake > 0.001) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake;
        shake *= Math.pow(0.0008, rawDt);
      }

      renderer.shadowMap.autoUpdate = !hasLightShadowsRef.current;
      if (hasLightShadowsRef.current && ++shadowTurn % 2 === 0) renderer.shadowMap.needsUpdate = true;
      if (hadLightShadows !== hasLightShadowsRef.current) {
        hadLightShadows = hasLightShadowsRef.current;
        worlds.setShadowDetail(hadLightShadows);
        renderer.shadowMap.needsUpdate = true;
      }
      if (!hasRehearsed && awaited === 0) {
        // Everything the fight will need is drawn once, under the loading line. The true picture follows at once, so
        // this one is never seen.
        hasRehearsed = true;
        if (isFightOn) markView.rehearse();
        worlds.rehearse(() => composer.render());
        markView.hide();
        setIsArenaLoading(false);
      }
      composer.render();
    };
    let hasRehearsed = false;
    let hadLightShadows = false;
    let shadowTurn = 0;
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      liftView(w, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGoOfKeys);
      triggerAttackRef.current = null;
      triggerRollRef.current = null;
      triggerBladeRef.current = null;
      document.removeEventListener('pointerlockchange', onAimChange);
      document.removeEventListener('pointerlockerror', onAimRefused);
      if (document.pointerLockElement === canvasEl) document.exitPointerLock();
      delete (window as unknown as Record<string, unknown>).__dreamCamera;
      heroSceneClosed = true;
      sceneryWatch.stop();
      dreamHero?.dispose();
      mythos?.dispose();
      markView.dispose();
      for (const c of companions) c.dispose();
      // hand the graphics memory back: shapes, materials and every picture they use
      scene.traverse((o) => {
        const { geometry, material } = o as THREE.Mesh;
        geometry?.dispose();
        for (const m of Array.isArray(material) ? material : material ? [material] : []) {
          for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
          m.dispose();
        }
      });
      worlds.dispose();
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black select-none font-sans">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* REAL COMBAT HIT DAMAGE NUMBERS */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {(isArenaLoading ? FIRST_NUMBERS : hitNumbers).map((h) => (
          <div
            key={h.id}
            style={{ left: `calc(${h.screenX}% + ${h.lane * 10}rem)`, top: `${h.screenY}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center ${isArenaLoading ? 'opacity-[0.01]' : ''}`}
          >
            <span
              className={`whitespace-nowrap font-black tracking-[0.06em] uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                h.damage ? 'text-base text-amber-200' : 'text-2xl text-white' // a word with no number is news: he reels, blocked
              }`}
            >
              {h.label}
            </span>
            <span
              className={`font-black italic tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.98)] ${
                h.isCrit
                  ? 'text-3xl md:text-4xl bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-transparent'
                  : 'text-2xl md:text-3xl text-amber-200'
              }`}
            >
              {h.damage || ''}
            </span>
          </div>
        ))}
      </div>

      {isUnifiedWorkspaceOpen && (
        <div className="fixed inset-0 z-50">
          <UnifiedAntigravityWorkspaceShell
            initialView={initialWorkspaceView}
            initialModelPickerOpen={params.get('picker') === '1'}
            onReturnToFull3dViewport={() => setIsUnifiedWorkspaceOpen(false)}
          />
        </div>
      )}

      {!isSoloMode && (
        <FightScreen
          isNight={isNightWorld}
          heroHp={heroHp}
          heroMaxHp={DUEL.heroHp}
          power={bladeView ? bladeView.stamina : heroResolve}
          powerName={bladeView ? 'Stamina' : 'Resolve'}
          bossStance={bossStance}
          aim={bladeView ? aim : null}
          moves={bladeView ? BLADE_MOVES : null}
          isMovesOpen={isMovesOpen}
          onMoves={setIsMovesOpen}
          bossName="MYTH@S · THE CRIMSON SOVEREIGN"
          bossHp={bossHp}
          bossMaxHp={DUEL.bossHp}
          skills={[
            ...(bladeView
              ? bladeView.slots.map((slot, i) => ({ ...slot, key: BLADE_KEYS[i], use: () => triggerBladeRef.current?.(BLADE_KEYS[i]) }))
              : SKILLS.map((s) => ({ ...s, isUsed: activeMoveLabel === s.name.toUpperCase(), use: () => triggerAttackRef.current?.(s) }))),
            { key: 'SPACE', name: 'Roll', icon: 'roll', isUsed: activeMoveLabel === 'ROLL', use: () => triggerRollRef.current?.() },
          ]}
          isLoading={isArenaLoading && !isCaptureMode}
          showWarning={showDodgeHint}
          outcome={duelOutcome}
          memories={mirethMemories}
          isBare={isCaptureMode}
          menu={[
            { label: `Shadows: ${hasLightShadows ? 'light (for slower PCs)' : 'full'}`, use: toggleShadows },
            { label: 'Studio dashboard', use: () => setIsUnifiedWorkspaceOpen(true) },
            ...(onOpenStudioDrawer ? [{ label: 'Studio tools', use: onOpenStudioDrawer }] : []),
            { label: `Crowd test: ${skinnedCopyCount === 30 ? 'on' : 'off'} (${measuredFps} frames a second)`, use: () => setSkinnedCopyCount((prev) => (prev === 30 ? 1 : 30)) },
          ]}
        />
      )}
    </div>
  );
};
