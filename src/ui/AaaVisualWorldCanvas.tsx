import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { AXE, axeTime, BossDuel, DUEL } from '../engine/combat/boss-duel.ts';
import { GroundMarkView } from '../engine/combat/ground-mark.ts';
import type { TimedMove } from '../engine/characters/dream-hero.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DREAM_ARCHER_URL, DREAM_DRAGONCLAW_URL, DREAM_HEALER_URL, DREAM_KNIGHT_URL, DREAM_MAGE_URL, DREAM_MONK_URL, DREAM_MYTHOS_URL, MYTHOS_OPTIONS, loadDreamHero, type DreamHero } from '../engine/characters/dream-hero.ts';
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
import { PbrTextureData } from '../engine/scene/mesh.ts';
import {
  UnifiedAntigravityWorkspaceShell,
  type WorkspaceCenterView,
} from './UnifiedAntigravityWorkspaceShell.tsx';

interface RealHitNumber {
  id: number;
  damage: number;
  label: string;
  isCrit: boolean;
  screenX: number;
  screenY: number;
}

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
  const maxBossHp = DUEL.bossHp;
  const [heroHp, setHeroHp] = useState<number>(DUEL.heroHp);
  const [duelOutcome, setDuelOutcome] = useState<BossDuel['outcome']>(null);
  const [isArenaLoading, setIsArenaLoading] = useState<boolean>(true);
  const [showDodgeHint, setShowDodgeHint] = useState<boolean>(false);
  const [heroResolve, setHeroResolve] = useState<number>(85);
  const [hitNumbers, setHitNumbers] = useState<RealHitNumber[]>([]);
  const [cameraHudReadout, setCameraHudReadout] = useState<{
    yawDeg: number;
    pitchDeg: number;
    dist: number;
  }>({ yawDeg: 0, pitchDeg: 24, dist: 7.6 });
  const [activeMoveLabel, setActiveMoveLabel] = useState<string>('READY');
  const [mirethMemories, setMirethMemories] = useState<string[]>([
    'Mireth will remember: Vanguard entered the Sunken Bastion',
    'Party Aura Active: Knight Empower (+30% Party DMG)',
    'Priest Obli (60% DR) + Chrono Reset armed',
  ]);
  const [activePartyBuff, setActivePartyBuff] = useState<'EMPOWER (+30% DMG)' | 'OBLI (60% DR)' | 'CHRONO (INSTANT CD)'>('EMPOWER (+30% DMG)');

  const triggerRollRef = useRef<(() => void) | null>(null);
  const triggerAttackRef = useRef<((moveName: string, baseDmg: number, isHeavy: boolean) => void) | null>(null);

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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x15171a, 0.016);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 220);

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

    const cragDiff = loadPbrTex('/assets/third_party/textures/rock/rock_face_03_diff_1k.jpg', 6, 6, true);
    const cragNor = loadPbrTex('/assets/third_party/textures/rock/rock_face_03_nor_gl_1k.jpg', 6, 6, false);
    const cragArm = loadPbrTex('/assets/third_party/textures/rock/rock_face_03_arm_1k.jpg', 6, 6, false);

    const dirtDiff = loadPbrTex('/assets/third_party/textures/dirt/dirt_diff_1k.jpg', 6, 6, true);
    const dirtNor = loadPbrTex('/assets/third_party/textures/dirt/dirt_nor_gl_1k.jpg', 6, 6, false);
    const dirtArm = loadPbrTex('/assets/third_party/textures/dirt/dirt_arm_1k.jpg', 6, 6, false);

    const armorMetalDiff = loadPbrTex('/assets/third_party/textures/armor/metal_plate_02_diff_1k.jpg', 3, 3, true);
    const armorMetalNor = loadPbrTex('/assets/third_party/textures/armor/metal_plate_02_nor_gl_1k.jpg', 3, 3, false);

    // ---------------------------------------------------------------------------
    // 2. SKY, HDRI-STYLE IBL ENVIRONMENT, SHADOW KEY LIGHT & RIM LIGHT
    // ---------------------------------------------------------------------------
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          vec3 d = normalize(vPos);
          float h = d.y;
          vec3 zenith = vec3(0.12, 0.20, 0.29);
          vec3 horizon = vec3(0.82, 0.48, 0.24);
          vec3 ground = vec3(0.16, 0.12, 0.10);
          vec3 col = h >= 0.0
            ? mix(horizon, zenith, pow(h, 0.52))
            : mix(horizon, ground, clamp(-h * 3.0, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.45, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), envMat));
    scene.environment = pmremGenerator.fromScene(envScene, 0.04).texture;

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(180, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0.38, 0.26, -0.88).normalize() },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vDir;
          uniform vec3 uSunDir;
          void main() {
            float y = vDir.y;
            vec3 zenith = vec3(0.07, 0.12, 0.19);
            vec3 midSky = vec3(0.20, 0.23, 0.26);
            vec3 horizon = vec3(0.72, 0.39, 0.20);
            vec3 ground = vec3(0.08, 0.075, 0.06);
            vec3 col = y > 0.0
              ? mix(horizon, mix(midSky, zenith, clamp(y * 1.4, 0.0, 1.0)), pow(y, 0.45))
              : mix(horizon, ground, clamp(-y * 3.5, 0.0, 1.0));
            float sun = max(dot(normalize(vDir), uSunDir), 0.0);
            col += vec3(0.95, 0.62, 0.32) * pow(sun, 24.0) * 0.42;
            col += vec3(1.0, 0.84, 0.58) * pow(sun, 320.0) * 0.95;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    scene.add(skyDome);

    const hemiLight = new THREE.HemisphereLight(0xffd6ad, 0x2a2724, 1.25);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe2b8, 2.9);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 85;
    const shadowBounds = 22;
    keyLight.shadow.camera.left = -shadowBounds;
    keyLight.shadow.camera.right = shadowBounds;
    keyLight.shadow.camera.top = shadowBounds;
    keyLight.shadow.camera.bottom = -shadowBounds;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7fc4d6, 1.65);
    rimLight.position.set(-18, 14, -18);
    scene.add(rimLight);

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
      const rimLift = r > 13.5 ? Math.min(6.5, Math.pow((r - 13.5) * 0.18, 1.45)) : 0;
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
      map: cragDiff,
      normalMap: cragNor,
      aoMap: cragArm,
      roughness: 0.82,
      metalness: 0.08,
      color: new THREE.Color(0x887d73),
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
      slab.position.set(sx, 0.25, sz);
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
      [-7.4, 3.4, -7.8],
      [7.4, 3.4, -7.8],
      [-8.8, 3.4, -1.8],
      [8.8, 3.4, -1.8],
    ];
    const torchSprites: THREE.Sprite[] = [];
    for (const [tx, ty, tz] of torchPositions) {
      const tLight = new THREE.PointLight(0xff8429, 3.4, 14, 1.5);
      tLight.position.set(tx, ty + 0.25, tz);
      scene.add(tLight);

      const sprite = new THREE.Sprite(torchSpriteMat);
      sprite.position.set(tx, ty, tz);
      sprite.scale.set(1.25, 1.65, 1.0);
      scene.add(sprite);
      torchSprites.push(sprite);
    }

    // ---------------------------------------------------------------------------
    // 4. LOAD MODULAR RUINS ARCHITECTURE & TREES
    // ---------------------------------------------------------------------------
    const gltfLoader = new GLTFLoader();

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
    });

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
      });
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
    // ?hero=knight, mage, healer, dragonclaw or monk plays another hero. ?solo=1 clears the arena and the panels, to look at her alone.
    let dreamHero: DreamHero | null = null;
    let heroSceneClosed = false;
    let heroFailed = false;
    let heroNight = params.get('day') !== '1';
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
    const played = [...party, ...others].find((p) => p.name === params.get('hero')) ?? party[0];
    // ?solo=1&hero=mythos shows the boss alone, standing where the player would.
    const bossAlone = isSoloMode && params.get('hero') === 'mythos';
    if (bossAlone) bossRoot.position.copy(heroRoot.position);
    // The code-built figures only step in when a model fails, so nobody sees them flash past while the real ones load.
    for (const { old } of party) old.root.visible = false;
    bossRig.root.visible = false;
    darkKnightRig.root.visible = false;
    // Nobody can fight until the player's hero and the boss have both arrived, or their stand-ins have.
    let awaited = isSoloMode && !bossAlone ? 1 : 2;
    const arrived = () => {
      if (--awaited === 0 && !heroSceneClosed) setIsArenaLoading(false);
    };
    loadDreamHero(played.url)
      .then((hero) => {
        if (heroSceneClosed) return;
        dreamHero = hero;
        hero.setNight(heroNight, true);
        hero.setLevel(heroLevel, true);
        scene.add(hero.dust);
        hero.root.scale.setScalar(1.12); // the arena and its other fighters are built a little over life size
        heroRoot.add(hero.root);
        hero.root.visible = hero.dust.visible = !bossAlone;
        // a soft light that travels with the player, so the face reads in a dark arena
        const heroLight = new THREE.PointLight(0xffe8d6, 5, 3.4, 1.8);
        heroLight.position.set(0.9, 2.5, 1.9);
        const heroRim = new THREE.PointLight(0xffc48a, 9, 4, 1.6); // and one behind, to lift the legs and coat off the dark floor
        heroRim.position.set(-1.1, 1.5, -1.5);
        heroRoot.add(heroLight, heroRim);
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
    for (const { url, old } of isSoloMode ? [] : party.filter((p) => p.old !== played.old)) {
      loadDreamHero(url)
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
        });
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
    const markView = new GroundMarkView(DUEL.radius);
    if (isFightOn) scene.add(markView.root);
    let bossRecovery: number | null = null; // seconds since his axe hit the ground
    let heroHurt: number | null = null;
    let fallen = 0; // seconds since one of them fell
    let hasDodged = false;
    const rollDir = new THREE.Vector2(0, -1);

    const startRoll = () => {
      if (!isFightOn || !duel.roll()) return;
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

    const stepDuel = (dt: number) => {
      const wasRolling = duel.isRolling;
      const target = duel.mark;
      for (const event of duel.step(dt, heroRoot.position)) {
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
          setHeroHp(duel.heroHp);
        } else if (event === 'lost') {
          fallen = 0;
          setDuelOutcome('lost');
        } else if (event === 'restart') {
          setDuelOutcome(null);
          setHeroHp(duel.heroHp);
          setBossHp(duel.bossHp);
        }
      }
      if (wasRolling && !duel.isRolling) setActiveMoveLabel('READY');
      if (duel.mark) markView.show(duel.mark.x, 0.31, duel.mark.z, 1 - duel.mark.left / duel.mark.total);
      markView.step(dt);
      if (bossRecovery !== null && (bossRecovery += dt) > AXE.end - AXE.down) bossRecovery = null;
      if (heroHurt !== null && (heroHurt += dt) > 0.33) heroHurt = null;
      if (duel.outcome) fallen += dt;

      // he turns to the hero, and to his mark once it is set
      if (duel.outcome !== 'won' && bossRecovery === null) {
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
      if (duel.mark) return { move: 'strike', time: axeTime(duel.mark) };
      return bossRecovery !== null ? { move: 'strike', time: AXE.down + bossRecovery } : null;
    };

    const spawnRealHitImpact = (
      impactPos: THREE.Vector3,
      moveName: string,
      baseDmg: number,
      isHeavy: boolean
    ) => {
      impactLight.position.copy(impactPos);
      impactLight.intensity = isHeavy ? 6.5 : 4.2;
      impactFlashSprite.position.copy(impactPos);
      impactFlashSprite.material.opacity = 0.82;
      impactFlashSprite.scale.setScalar(isHeavy ? 2.4 : 1.7);

      burstSparks.forEach((bs, i) => {
        bs.sprite.position.copy(impactPos);
        const angle = (i / burstSparks.length) * Math.PI * 2 + Math.random() * 0.4;
        const speed = (isHeavy ? 5.2 : 3.4) + Math.random() * 3.2;
        bs.vel.set(Math.cos(angle) * speed, 2.0 + Math.random() * 3.5, Math.sin(angle) * speed);
        bs.life = 0.001;
        bs.maxLife = 0.32 + Math.random() * 0.22;
        bs.sprite.material.opacity = 1.0;
      });

      const variance = Math.floor((Math.sin(hitIdCounter * 19.7) * 0.5 + 0.5) * 42);
      const finalDamage = baseDmg + variance;
      const { sx, sy } = projectWorldToScreenPct(impactPos.clone().add(new THREE.Vector3(0, 1.1, 0)));
      const newHitId = hitIdCounter++;

      // Spread hit numbers cleanly so they never overlap each other
      const spreadOffsets = [
        [-7, -4],
        [7, -2],
        [0, -9],
      ];
      const [ox, oy] = spreadOffsets[newHitId % spreadOffsets.length];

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
      setHitNumbers((prev) => [
        ...prev.slice(-2),
        {
          id: newHitId,
          damage: finalDamage,
          label: moveName,
          isCrit: isHeavy,
          screenX: sx + ox,
          screenY: sy + oy,
        },
      ]);
    };

    const startHeroAttack = (moveName: string, baseDmg: number, isHeavy: boolean) => {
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
    let camPitch = initialPitchParam !== null ? initialPitchParam : 0.42;
    let camDist = initialDistParam !== null ? initialDistParam : 7.6;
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

    const onPointerDown = (e: PointerEvent) => {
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

    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingCamera) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      totalDragPixels += Math.hypot(dx, dy);

      camYaw -= dx * 0.0075;
      camPitch = Math.max(0.14, Math.min(1.25, camPitch + dy * 0.0065));
      setCameraHudReadout({
        yawDeg: Math.round(((camYaw * 180) / Math.PI) % 360),
        pitchDeg: Math.round((camPitch * 180) / Math.PI),
        dist: Number(camDist.toFixed(1)),
      });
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
      if (totalDragPixels < 5 && !isCaptureMode) {
        if (dragButton === 2) {
          startHeroAttack('SUNBREAKER CLEAVE', 380, true);
        } else if (dragButton === 0) {
          startHeroAttack('RIFT SLASH', 220, false);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camDist = Math.max(3.2, Math.min(16.5, camDist + e.deltaY * 0.005));
      setCameraHudReadout({
        yawDeg: Math.round(((camYaw * 180) / Math.PI) % 360),
        pitchDeg: Math.round((camPitch * 180) / Math.PI),
        dist: Number(camDist.toFixed(1)),
      });
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    canvasEl.addEventListener('pointerdown', onPointerDown);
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
        camPitch = Math.max(0.14, Math.min(1.25, pitch));
        camDist = Math.max(3.2, Math.min(16.5, dist));
      },
    };

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return; // someone is typing
      keys[e.code] = true;
      const pressedOn = e.target instanceof HTMLElement ? e.target.closest('button, a') : null;
      if (e.code === 'Space' && isFightOn && (!pressedOn || pressedOn.hasAttribute('data-skill'))) {
        e.preventDefault(); // no page scroll, and no second press of the last skill button
        if (!e.repeat) startRoll();
      }
      if (e.code === 'KeyN' && !e.repeat) {
        heroNight = !heroNight;
        dreamHero?.setNight(heroNight);
        for (const c of companions) c.setNight(heroNight);
      }
      if (e.code === 'KeyV' && !e.repeat) {
        heroLevel = heroLevel < 20 ? 20 : heroLevel < 35 ? 35 : heroLevel < 45 ? 45 : 1;
        dreamHero?.setLevel(heroLevel);
        for (const c of companions) c.setLevel(heroLevel);
      }
      if (e.repeat) return; // a held key is one blow, not many
      if (e.code === 'KeyQ') startHeroAttack('WHIRLWIND', 310, false);
      if (e.code === 'KeyF') startHeroAttack('OATHCALL', 440, true);
      if (e.code === 'KeyE') startHeroAttack('DREAM LUNGE', 310, false);
      if (e.code === 'KeyR') startHeroAttack('SOVEREIGN RECKONING', 540, true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    // a key let go in another window never reports back, so let go of all of them on the way out
    const onBlur = () => {
      for (const code of Object.keys(keys)) keys[code] = false;
    };
    window.addEventListener('blur', onBlur);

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
      const rawDt = Math.min(clock.getDelta(), 0.05);
      if (rawDt > 0.0001) {
        fpsFrames++;
        fpsAccumSec += rawDt;
        if (fpsAccumSec >= 0.4) {
          currentRollingFps = Number((fpsFrames / fpsAccumSec).toFixed(1));
          setMeasuredFps(currentRollingFps);
          fpsFrames = 0;
          fpsAccumSec = 0;
        }
      }
      (window as unknown as Record<string, unknown>).__dreamRealModelMetrics = {
        fps: currentRollingFps,
        frameTimeMs: Number((rawDt * 1000).toFixed(2)),
        skinnedCopies: skinnedCopyCountRef.current,
        loadedInstances: skinnedHumanoidInstances.length,
        trianglesPerCopy: 2688,
        bonesPerCopy: 16,
      };
      const simTime = pinnedTimeParam !== null ? pinnedTimeParam : clock.getElapsedTime();
      const dt = pinnedTimeParam !== null ? 0.016 : rawDt;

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
        const canWalk = !rolling && duel.outcome !== 'lost';
        const speed = rolling ? duel.rollSpeed : held !== null && canWalk ? 5.8 : 0;
        if (speed > 0) {
          const dirX = rolling ? rollDir.x : Math.sin(held ?? 0);
          const dirZ = rolling ? rollDir.y : Math.cos(held ?? 0);
          heroRoot.position.x = Math.max(-9.5, Math.min(9.5, heroRoot.position.x + dirX * speed * dt));
          heroRoot.position.z = Math.max(-8.5, Math.min(8.5, heroRoot.position.z + dirZ * speed * dt));
        }
      }
      if (isFightOn) stepDuel(dt);

      const swingProgress = activeStrike ? activeStrike.elapsed / activeStrike.duration : 0;
      const swingAngleRad = activeStrike ? Math.sin(swingProgress * Math.PI) * 1.15 : 0;

      for (const c of companions) c.update(dt, 0, null);
      const stepX = heroRoot.position.x - heroLastPos.x;
      const stepZ = heroRoot.position.z - heroLastPos.z;
      const heroSpeed = dt > 0 ? Math.hypot(stepX, stepZ) / dt : 0;
      if (heroSpeed > 0.15) {
        const turn = Math.atan2(stepX, stepZ) - heroRoot.rotation.y;
        heroRoot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12);
      }
      heroLastPos.copy(heroRoot.position);
      dreamHero?.update(dt, heroSpeed, activeStrike?.id ?? null, heroTimedMove());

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
        const ex = eAttr.getX(i) + Math.sin(simTime * 1.5 + i) * 0.006;
        if (ey > 8.5) ey = 0.25;
        eAttr.setXY(i, ex, ey);
      }
      eAttr.needsUpdate = true;

      torchSprites.forEach((sp, idx) => {
        const flicker = 1.2 + Math.sin(simTime * 11 + idx * 2.3) * 0.14;
        sp.scale.set(flicker, flicker * 1.32, 1);
      });

      // Update Camera Position with Smooth Follow & Raycast Wall/Ground Collision
      const desiredFocus = new THREE.Vector3(
        heroRoot.position.x * 0.65,
        heroRoot.position.y + 1.55,
        heroRoot.position.z * 0.55 - 0.8
      );
      if (isSoloMode) desiredFocus.copy(heroRoot.position).setY(heroRoot.position.y + 1.0);
      smoothFocus.lerp(desiredFocus, Math.min(1, dt * 8.0));

      let effectiveYaw = camYaw;
      let effectivePitch = camPitch;
      let effectiveDist = camDist;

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

      composer.render();
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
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
      window.removeEventListener('blur', onBlur);
      triggerAttackRef.current = null;
      triggerRollRef.current = null;
      delete (window as unknown as Record<string, unknown>).__dreamCamera;
      heroSceneClosed = true;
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
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  const bossHpPct = Math.max(0, Math.min(100, (bossHp / maxBossHp) * 100));

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black select-none font-sans">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* REAL COMBAT HIT DAMAGE NUMBERS */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {hitNumbers.map((h) => (
          <div
            key={h.id}
            style={{ left: `${h.screenX}%`, top: `${h.screenY}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
          >
            <span className="text-[10px] font-black tracking-[0.18em] uppercase text-amber-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
              {h.label}
            </span>
            <span
              className={`font-black italic tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.98)] ${
                h.isCrit
                  ? 'text-3xl md:text-4xl bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-transparent'
                  : 'text-2xl md:text-3xl text-amber-200'
              }`}
            >
              {h.damage}
            </span>
          </div>
        ))}
      </div>

      {/* NON-CAPTURE INTERACTIVE HEADER & OBSIDIAN MEMORY-GRAPH WITNESS (Hidden in ?capture=1 per Requirement 8) */}
      {!isCaptureMode && !isSoloMode && (
        <div className="absolute top-3 left-4 right-4 z-30 flex items-start justify-between pointer-events-none">
          <div className="flex flex-col gap-1.5 pointer-events-auto">
            <div className="flex items-center gap-2 bg-neutral-950/88 backdrop-blur-md border border-amber-500/35 rounded-xl px-3.5 py-2 shadow-xl">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <div>
                <div className="text-xs font-black tracking-wider uppercase text-amber-100">
                  DREAM ONLINE · SUNKEN BASTION OF ASHFALL
                </div>
                <div className="text-[10px] text-neutral-400 font-medium">
                  Drag Mouse: Orbit Camera ({cameraHudReadout.yawDeg}°, {cameraHudReadout.pitchDeg}°) · Scroll: Zoom ({cameraHudReadout.dist}m) · WASD: Move · Click: Slash
                </div>
              </div>
            </div>

            {/* Live Obsidian Memory-Graph & Mireth Witness Feed + Party Aura Rules */}
            <div className="bg-neutral-950/85 backdrop-blur-md border border-amber-500/35 rounded-xl px-3 py-1.5 shadow-lg max-w-[390px]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-amber-300">
                  OBSIDIAN MEMORY-GRAPH · MIRETH WITNESS
                </span>
                <button
                  onClick={() =>
                    setActivePartyBuff((prev) =>
                      prev === 'EMPOWER (+30% DMG)'
                        ? 'OBLI (60% DR)'
                        : prev === 'OBLI (60% DR)'
                        ? 'CHRONO (INSTANT CD)'
                        : 'EMPOWER (+30% DMG)'
                    )
                  }
                  className="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-400/40 text-[9px] font-bold text-amber-200 cursor-pointer"
                >
                  Party Call: {activePartyBuff}
                </button>
              </div>
              <div className="space-y-0.5">
                {mirethMemories.map((mem, idx) => (
                  <div key={idx} className="text-[10px] text-neutral-300 truncate">
                    • {mem}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              onClick={() => setSkinnedCopyCount((prev) => (prev === 30 ? 1 : 30))}
              className="px-3 py-1.5 rounded-xl bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-400/60 text-emerald-100 text-xs font-bold cursor-pointer shadow-lg"
            >
              🦴 Skinned GLB: {skinnedCopyCount}x ({measuredFps} FPS)
            </button>
            <button
              onClick={() => setIsUnifiedWorkspaceOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-sky-950/90 hover:bg-sky-900 border border-sky-400/60 text-sky-100 text-xs font-bold cursor-pointer shadow-lg"
            >
              ⊞ Unified 3-Pane Dashboard &amp; 5h Model Switcher
            </button>
            {onOpenStudioDrawer && (
              <button
                onClick={onOpenStudioDrawer}
                className="px-3 py-1.5 rounded-xl bg-neutral-950/85 border border-white/15 text-neutral-300 hover:text-white text-xs font-bold cursor-pointer"
              >
                Studio Tools ▾
              </button>
            )}
          </div>
        </div>
      )}

      {isUnifiedWorkspaceOpen && (
        <div className="fixed inset-0 z-50">
          <UnifiedAntigravityWorkspaceShell
            initialView={initialWorkspaceView}
            initialModelPickerOpen={params.get('picker') === '1'}
            onReturnToFull3dViewport={() => setIsUnifiedWorkspaceOpen(false)}
          />
        </div>
      )}

      {/* TOP-CENTER BOSS HEALTH BAR */}
      <div
        className={`${isSoloMode ? 'hidden' : 'absolute'} ${
          isCaptureMode ? 'top-5' : 'top-16'
        } left-1/2 -translate-x-1/2 z-20 w-[500px] max-w-[90vw] pointer-events-none`}
      >
        <div className="bg-gradient-to-b from-neutral-950/92 to-stone-950/88 border border-amber-600/65 rounded-xl px-4 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.88)]">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs md:text-sm font-black tracking-[0.14em] text-amber-200 uppercase">
              ⚔ MYTH@S · THE CRIMSON SOVEREIGN
            </span>
            <span className="text-xs font-bold text-amber-400 font-mono">
              {bossHp} / {maxBossHp} HP
            </span>
          </div>
          <div className="w-full h-3 bg-neutral-950 rounded-full overflow-hidden border border-amber-900/75 p-0.5">
            <div
              style={{ width: `${bossHpPct}%` }}
              className="h-full rounded-full bg-gradient-to-r from-red-800 via-red-600 to-amber-500 transition-all duration-200"
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase text-neutral-400">
            <span>SUNKEN BASTION SANCTUARY · PARTY AURA: {activePartyBuff}</span>
            <span className="text-amber-300">{activeMoveLabel}</span>
          </div>
        </div>
      </div>

      {/* THE FIGHT SPEAKS: loading, one warning low on the screen where it hides nobody, and who fell */}
      <div role="status" className="absolute inset-0 z-20 pointer-events-none text-center font-black">
        {isArenaLoading && !isCaptureMode && (
          <div className="absolute inset-x-0 top-[44%] text-3xl md:text-4xl text-amber-100">Loading the heroes…</div>
        )}
        {showDodgeHint && !duelOutcome && (
          <div className="absolute inset-x-0 bottom-28 flex justify-center">
            <span className="rounded-xl bg-black/85 border-2 border-amber-400 px-6 py-2 text-2xl md:text-3xl text-white">
              Get out of the ring! Run, or SPACE to roll
            </span>
          </div>
        )}
        {duelOutcome && (
          <div
            className={`absolute inset-x-0 bg-black/75 border-y-2 border-amber-500 py-2 ${
              duelOutcome === 'won' ? 'bottom-32' : 'top-[22%]' /* never over the one who fell */
            }`}
          >
            <div className="text-4xl md:text-6xl text-amber-100">{duelOutcome === 'won' ? 'MYTH@S FALLS' : 'YOU FELL'}</div>
            <div className="mt-1 text-xl md:text-3xl text-white">
              {duelOutcome === 'won' ? 'You won.' : 'Get up and try again.'}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM DIEGETIC DREAMWARDEN ACTION BAR */}
      <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 items-end gap-3 ${isSoloMode ? 'hidden' : 'flex'}`}>
        <div className="relative w-20 h-20 rounded-full bg-neutral-950 border-2 border-amber-600/75 shadow-[0_0_24px_rgba(220,38,38,0.55)] overflow-hidden flex items-center justify-center">
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-red-950 via-red-600 to-rose-400 transition-all duration-300"
            style={{ height: `${(heroHp / DUEL.heroHp) * 100}%` }}
          />
          <div className="relative z-10 text-center">
            <div className="text-xs font-black text-white drop-shadow">{heroHp}</div>
            <div className="text-[8px] font-black uppercase tracking-widest text-rose-200">VITALITY</div>
          </div>
        </div>

        <div className="bg-neutral-950/92 border border-amber-600/65 rounded-2xl px-3.5 py-2 shadow-2xl flex items-center gap-2">
          {[
            { key: 'LMB', name: 'Shadow Fang', dmg: 245, heavy: false, color: 'from-sky-600 to-blue-800' },
            { key: 'RMB', name: 'Twin Viper', dmg: 395, heavy: true, color: 'from-cyan-500 to-sky-800' },
            { key: 'Q', name: 'Whirlwind', dmg: 310, heavy: false, color: 'from-emerald-600 to-teal-800' },
            { key: 'E', name: 'Dream Lunge', dmg: 340, heavy: false, color: 'from-amber-500 to-amber-700' },
            { key: 'R', name: 'Mythos Flame', dmg: 610, heavy: true, color: 'from-orange-500 to-red-900' },
            { key: 'F', name: 'Oathcall', dmg: 440, heavy: true, color: 'from-rose-600 to-red-900' },
          ].map((s) => (
            <button
              key={s.key}
              data-skill
              onClick={() => triggerAttackRef.current?.(s.name.toUpperCase(), s.dmg, s.heavy)}
              className={`w-16 h-14 rounded-xl bg-gradient-to-br ${s.color} border border-amber-300/60 flex flex-col items-center justify-between p-1.5 hover:scale-105 active:scale-95 transition-transform cursor-pointer`}
            >
              <span className="self-start px-1 rounded bg-black/75 text-[8px] font-black text-amber-200">
                {s.key}
              </span>
              <span className="text-[10px] font-black text-white leading-tight text-center drop-shadow">
                {s.name}
              </span>
            </button>
          ))}
          <button
            data-skill
            onClick={() => triggerRollRef.current?.()}
            className="w-16 h-14 rounded-xl bg-gradient-to-br from-stone-500 to-stone-800 border border-amber-300/60 flex flex-col items-center justify-between p-1.5 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            <span className="self-start px-1 rounded bg-black/75 text-[8px] font-black text-amber-200">SPACE</span>
            <span className="text-[10px] font-black text-white leading-tight text-center drop-shadow">Roll</span>
          </button>
        </div>

        <div className="relative w-20 h-20 rounded-full bg-neutral-950 border-2 border-amber-600/75 shadow-[0_0_24px_rgba(245,158,11,0.55)] overflow-hidden flex items-center justify-center">
          <div
            style={{ height: `${heroResolve}%` }}
            className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-amber-950 via-orange-500 to-yellow-300 transition-all duration-300"
          />
          <div className="relative z-10 text-center">
            <div className="text-xs font-black text-white drop-shadow">{heroResolve}%</div>
            <div className="text-[8px] font-black uppercase tracking-widest text-amber-100">RESOLVE</div>
          </div>
        </div>
      </div>
    </div>
  );
};
