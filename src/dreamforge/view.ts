/**
 * Draws a DreamForge place with the game's own props (public/assets/third_party, licences in LICENSES.md there).
 * Two worlds, day and night, stand on the same spot. forge() raises a place out of hot metal from the anvil
 * outwards, and sweep() turns one world into the other behind a burning ring. Both are drawn, not filmed.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { type Glow, HALF, type Landmark, type Place, RADIUS, SCALE, groundAt } from './place.ts';

const PACK = '/assets/third_party/quaternius/';
const TEX = '/assets/third_party/textures/';
const GLOW: Record<Glow, number> = { amber: 0xffb03a, teal: 0x2fe0d0, red: 0xff4a3d, green: 0x4be08a, white: 0xf4f1ea, blue: 0x3aa0ff };
/** What a place can be: the old world by day, the same old world after dark, or the neon city. */
export type Look = 'day' | 'dusk' | 'night';

function seeded(textIn: string) {
  let h = 2166136261;
  for (const c of textIn) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
}

/** Shared by every material, so one number moves the whole world. */
const TIME = { uForge: { value: 400 }, uCool: { value: 0 }, uSweep: { value: 0 }, uFlip: { value: 0 } };
const FORGED = 400, SWEPT = 260;
/** Teaches an ordinary material to rise hot from the ground, and to give way at the burning ring. */
function forged(m: THREE.Material, side: 0 | 1, ground = false) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, TIME);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 fP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nfP = instanceMatrix * fP;\n#endif\nvFw = (modelMatrix * fP).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFw; uniform float uForge, uCool, uSweep, uFlip;
float fHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float fNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(fHash(i), fHash(i+vec2(1,0)), f.x), mix(fHash(i+vec2(0,1)), fHash(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float fD = length(vFw.xz); float fWob = (fNoise(vFw.xz * 0.5) - 0.5) * 3.0;
float fRing = fD + fWob - uSweep;
if (uFlip ${side === 0 ? '<' : '>'} 0.5 ? (uSweep > 0.5 && fRing < 0.0) : fRing > 0.0) discard;
float fFront = (uForge - fD) * 0.5 + fWob * 0.25;
${ground ? '' : 'if (vFw.y > fFront) discard;'}`)
      .replace('#include <opaque_fragment>', `
vec3 fHot = vec3(1.0, 0.17, 0.035), fWhite = vec3(1.0, 0.55, 0.2);
${ground ? `float fIn = smoothstep(-0.6, 0.6, fFront);
float fCrack = pow(1.0 - abs(fNoise(vFw.xz * 0.55) * 2.0 - 1.0), 14.0) * smoothstep(44.0, 3.0, fD);
outgoingLight *= 0.62 + 0.75 * fNoise(vFw.xz * 0.075) * (0.7 + 0.5 * fNoise(vFw.xz * 0.6 + 9.0));
outgoingLight = mix(outgoingLight * 0.10 + fHot * fCrack * 2.2, outgoingLight, fIn);
float fEdge = exp(-abs(fFront) * 1.1) * step(uForge, 399.0);` : 'float fEdge = exp(-(fFront - vFw.y) * 0.45) * step(uForge, 399.0);'}
outgoingLight = mix(outgoingLight, mix(fHot * 0.9, fWhite * 2.4, fEdge * fEdge), clamp(fEdge * 1.2, 0.0, 1.0));
${ground ? 'outgoingLight += fHot * uCool * 0.02;' : `float fKeep = uCool * (0.45 + 0.55 * fNoise(vFw.xy * 0.8 + vFw.z * 0.7)) * smoothstep(-6.0, 26.0, 40.0 - fFront);
outgoingLight = mix(outgoingLight, fHot * (0.35 + dot(outgoingLight, vec3(0.5))), clamp(fKeep * 1.3, 0.0, 0.92));`}
float fBurn = exp(-abs(fRing) * 0.85) * step(0.5, uSweep) * step(uSweep, ${SWEPT - 1}.0);
outgoingLight = mix(outgoingLight, mix(fHot * 1.2, fWhite * 2.6, fBurn * fBurn), clamp(fBurn * 1.3, 0.0, 1.0));
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `forged-${side}-${ground}`;
  return m;
}
const FOG: Record<Look, number> = { day: 0xd6ad7a, dusk: 0x22303d, night: 0x131d27 };
const SKY: Record<Look, [number, number]> = { day: [0, 0], dusk: [1, 1], night: [1, 0] };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class PlaceView {
  private renderer: THREE.WebGLRenderer;
  private worlds = [new THREE.Scene(), new THREE.Scene()] as const; // day, night
  private sky = new THREE.Scene();
  private skyMat!: THREE.ShaderMaterial;
  private smithy = new THREE.Group();
  private hammer = new THREE.Group();
  private ingot!: THREE.Mesh;
  private forgeLight = new THREE.PointLight(0xff7a45, 0, 60, 1.6);
  private sparks!: THREE.Points;
  private embers!: THREE.Points;
  private twins = new Map<THREE.Material, [THREE.Material, THREE.Material]>();
  private tweens = new Set<{ from: number; ms: number; step: (t: number) => void; done: () => void; fail: (e: unknown) => void }>();
  private looks: [Look, Look] = ['day', 'night']; private front: 0 | 1 = 0;
  private lastLight = 0; private mistMat!: THREE.SpriteMaterial;
  /** At most this many labels at once. People and the main landmark come first. */
  maxLabels = 99;
  topBar = 0;
  private clock = 0; private slow = 0; private ratio = 1;
  private place: Place | null = null;
  /** Calm motion: nothing moves by itself, and big moments are quick fades. */
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Turns slowly by itself when nobody is touching it. */
  drift = false;
  private touched = 0;
  /** How far to move the picture aside for words: part of the width and height. */
  aside = { x: 0, y: 0 };
  /** Part of the screen where labels must not go. */
  clearOf: () => DOMRect | null = () => null;
  private camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
  private loader = new GLTFLoader();
  private parts = new Map<string, THREE.Object3D>();
  private tex = new Map<string, THREE.Texture>();
  private labels: { el: HTMLElement; at: THREE.Vector3; first: number }[] = [];
  private yaw = 0; private pitch = 0.42; private dist = 62; private target = new THREE.Vector3(0, 2, 0);
  private dirty = true; private ready: Promise<void>; private turn = 0;
  private kept = new Set<unknown>();
  private solid: { o: THREE.Object3D; box: THREE.Box3; side: 0 | 1 }[] = [];
  private skyline: THREE.Object3D[] = [];

  constructor(private canvas: HTMLCanvasElement, private labelBox: HTMLElement, private trouble: (text: string) => void = () => {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.ratio = Math.min(devicePixelRatio, 1.75);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.makeSky(); this.makeFire();
    this.ready = this.loadParts();
    this.controls();
    new ResizeObserver(() => { this.dirty = true; }).observe(canvas);
    const loop = (now: number) => { requestAnimationFrame(loop); this.tick(now); };
    requestAnimationFrame(loop);
  }

  private async loadParts() {
    let missing = 0;
    const model = (file: string, use: (scene: THREE.Group) => void) => this.loader.loadAsync(PACK + file).then((g) => use(g.scene), () => { missing++; });
    await Promise.all([
      model('ModularRuinsPack.glb', (s) => { for (const child of [...(s.children[0]?.children || [])]) this.parts.set(child.name, child); }),
      model('DeadTree.glb', (s) => this.parts.set('BareTree', s)), model('TwistedTree.glb', (s) => this.parts.set('LeafTree', s)),
    ]);
    const load = new THREE.TextureLoader();
    await Promise.all(Object.entries({
      ground: 'ground/aerial_grass_rock_diff_1k.jpg', rock: 'rock/rock_face_03_diff_1k.jpg', dirt: 'dirt/dirt_diff_1k.jpg',
      street: 'street/asphalt_02_diff_1k.jpg', facade: 'facade/concrete_wall_003_diff_1k.jpg', metal: 'armor/metal_plate_02_diff_1k.jpg',
    }).map(async ([k, f]) => {
      const t = await load.loadAsync(TEX + f).catch(() => null);
      if (!t) { missing++; return; }
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      this.tex.set(k, t);
    }));
    // Shared by every view of every place, so never thrown away.
    for (const t of this.tex.values()) this.kept.add(t);
    for (const p of this.parts.values()) p.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { this.kept.add(m.geometry); for (const one of [m.material].flat()) this.kept.add(one); }
    });
    this.makeSmithy();
    if (missing) this.trouble('Some 3D parts did not load, so this view is incomplete. Your place is safe. Refresh the page to try again.');
  }

  /** One prop from the game's pack, stood on the ground at the height asked for. */
  private part(name: string, height: number, tint?: number) {
    const src = this.parts.get(name);
    const holder = new THREE.Group();
    if (!src) return holder;
    const copy = src.clone(true);
    copy.position.set(0, 0, 0);
    copy.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const s = height / Math.max(size.y, 0.001);
    const inner = new THREE.Group();
    inner.add(copy); inner.scale.setScalar(s); inner.position.set(-mid.x * s, -box.min.y * s, -mid.z * s);
    if (tint !== undefined) copy.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = this.stone(tint); });
    holder.add(inner);
    return holder;
  }
  private stone(color = 0xb7a58c, map = 'rock') { return new THREE.MeshStandardMaterial({ map: this.tex.get(map), color, roughness: 0.9 }); }
  private slateTex?: THREE.CanvasTexture;
  /** Rows of slate, drawn once. */
  private slate() {
    if (!this.slateTex) {
      const c = document.createElement('canvas'), r = seeded('slate'); c.width = 512; c.height = 256; const g = c.getContext('2d')!;
      for (let y = 0; y < 8; y++) for (let x = -1; x < 13; x++) { const k = 62 + r() * 48; g.fillStyle = `rgb(${k},${k + 5},${k + 9})`; g.fillRect(x * 42 + (y % 2) * 21, y * 32, 41, 31); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x * 42 + (y % 2) * 21, y * 32 + 26, 42, 6); }
      this.slateTex = new THREE.CanvasTexture(c); this.slateTex.colorSpace = THREE.SRGBColorSpace; this.kept.add(this.slateTex);
    }
    return new THREE.MeshStandardMaterial({ map: this.slateTex, color: 0xc4ccd2, roughness: 0.75 });
  }
  private flat(color: number, roughness = 0.85) { return new THREE.MeshStandardMaterial({ color, roughness }); }
  private lit(color: number, power = 2.2) { return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: power }); }
  private box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x = 0, y = h / 2, z = 0) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b;
  }
  private tube(r1: number, r2: number, h: number, m: THREE.Material, y = h / 2, sides = 20) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, sides), m); c.position.y = y; return c;
  }
  private glowLight(g: THREE.Group, color: number, power: number, range: number, y: number, z = 0) {
    const l = new THREE.PointLight(color, power, range, 1.8); l.position.set(0, y, z); g.add(l);
  }
  /** Building sides with a grid of windows, some lit; plain roof. */
  private windows(w: number, h: number, rnd: () => number, glow: number) {
    const side = this.windowFace(w, h, rnd, glow), roof = this.flat(0x343b41);
    return [side, side, roof, roof, side, side];
  }
  private windowFace(w: number, h: number, rnd: () => number, glow: number) {
    const cols = Math.max(3, Math.round(w / 1.1)), rows = Math.max(2, Math.round(h / 1.5));
    const c = document.createElement('canvas'); c.width = cols * 16; c.height = rows * 24;
    const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    const accent = `#${glow.toString(16).padStart(6, '0')}`;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (rnd() > 0.55) continue;
      g.fillStyle = rnd() < 0.18 ? accent : rnd() < 0.6 ? '#ffd99a' : '#bcd3da';
      g.globalAlpha = 0.45 + rnd() * 0.55; g.fillRect(x * 16 + 3, y * 24 + 5, 10, 13);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: this.tex.get('facade'), color: 0x4b525a, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.1 });
  }

  private build(l: Landmark, mode: Look, glow: number): THREE.Group {
    const g = new THREE.Group(), night = mode === 'night', dusk = mode === 'dusk', rnd = seeded(l.id), wood = 0x6b4a30;
    const pane = dusk ? this.lit(0xffb65c, 2.4) : this.lit(0xff9d4a, 0.55);
    switch (l.kind) {
      case 'cottage': {
        if (night) {
          const h = 6 + Math.floor(rnd() * 3) * 2.4;
          g.add(this.box(7, h, 6, this.windows(7, h, rnd, glow)));
          g.add(this.box(6.2, 2, 0.15, this.lit(0xffdca0, 1.3), 0, 1.4, 3.05), this.box(6.6, 0.6, 0.3, this.lit(glow, 2.6), 0, 3, 3.15));
          this.glowLight(g, glow, 26, 13, 2.6, 5);
          break;
        }
        const wall = this.stone([0xe0cba8, 0xcdb594, 0xd8c4b0][Math.floor(rnd() * 3)]), slate = this.slate(), beam = this.flat(0x4a3020);
        g.add(this.box(7, 3, 5.4, wall), this.box(7.3, 0.5, 5.7, this.stone(0x9a8c7e), 0, 0.25));
        const gable = new THREE.Shape([new THREE.Vector2(-2.7, 0), new THREE.Vector2(2.7, 0), new THREE.Vector2(0, 2.3)]);
        const end = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 6.9, bevelEnabled: false }), wall);
        const uv = end.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.2, uv.getY(i) * 0.2);
        end.rotation.y = Math.PI / 2; end.position.set(-3.45, 3, 0); g.add(end);
        for (const s of [-1, 1]) {
          const roof = this.box(8, 0.26, 4, slate, 0, 4.12, s * 1.5); roof.rotation.x = s * 0.705; g.add(roof);
          for (const x of [-3.5, 3.5]) g.add(this.box(0.24, 3, 0.24, beam, x, 1.5, s * 2.7));
          for (const x of [-3.98, 3.98]) { const rake = this.box(0.14, 0.34, 4.1, beam, x, 4.2, s * 1.5); rake.rotation.x = s * 0.705; g.add(rake); }
        }
        g.add(this.box(7.1, 0.24, 0.16, beam, 0, 3, 2.75), this.box(8.1, 0.24, 0.4, beam, 0, 5.52, 0), this.box(1, 2.6, 1, this.stone(0xa89a8a), 2.3, 5, -0.4), this.box(1.2, 0.2, 1.2, this.flat(0x3b3230), 2.3, 6.35, -0.4));
        g.add(this.box(1.5, 2.35, 0.1, beam, -0.8, 1.17, 2.74), this.box(1.15, 2.05, 0.14, this.flat([0x7a2f22, 0x2f5a5c, 0x5a4a2a][Math.floor(rnd() * 3)]), -0.8, 1.05, 2.78));
        for (const [x, z, turn] of [[1.7, 2.72, 0], [3.52, 0.2, 1], [-3.52, -0.4, 1]] as const) { const f = this.box(1.25, 1.15, 0.12, beam, x, 1.7, z), p = this.box(0.95, 0.85, 0.16, pane, x, 1.7, z), c = this.box(0.07, 0.85, 0.19, beam, x, 1.7, z); for (const q of [f, p, c]) { if (turn) q.rotation.y = Math.PI / 2; g.add(q); } }
        if (dusk) this.glowLight(g, 0xffa64d, 16, 11, 2, 4.4);
        break;
      }
      case 'ruin_wall':
        if (night) g.add(this.box(6, 1.3, 0.6, this.stone(0x7b838a, 'facade')), this.box(6, 0.12, 0.1, this.lit(glow), 0, 1.1, 0.34));
        else {
          const a = this.part('Wall_Broken', 3, 0xc4b092), b = this.part('Bricks', 0.8, 0xb29f84), c = this.part('Wall_Half', 1.7, 0xc4b092);
          b.position.set(2.6, 0, 1.2); c.position.set(-2.7, 0, 0); g.add(a, b, c);
        }
        break;
      case 'arch':
        if (night) {
          for (const s of [-1, 1]) g.add(this.box(0.6, 6, 0.6, this.flat(0x2a3036), s * 2.6), this.box(0.14, 5.6, 0.1, this.lit(glow), s * 2.6, 3, 0.34));
          g.add(this.box(6.4, 1.1, 0.5, this.lit(glow, 1.8), 0, 6.2)); this.glowLight(g, glow, 40, 16, 5, 1);
        } else g.add(this.part('Arch_Gothic_RoundColumn', 6.4, 0xc4b092));
        break;
      case 'tower':
        if (night) {
          g.add(this.box(9, 30, 9, this.windows(9, 30, rnd, glow)), this.box(7, 5, 7, this.windows(7, 5, rnd, glow), 0, 32.5));
          for (const s of [-1, 1]) g.add(this.box(0.18, 28, 0.18, this.lit(glow, 2.4), s * 4.55, 15, 4.55));
          g.add(this.box(5, 2.6, 0.3, this.lit(0xffdca0, 1.4), 0, 1.6, 4.6)); this.glowLight(g, glow, 60, 22, 4, 8);
        } else {
          const m = this.stone(0xc9b594);
          g.add(this.tube(2.9, 3.7, 12, m), this.tube(3.5, 3.1, 1, m, 12.4));
          for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const b = this.box(1.1, 1.1, 0.7, m, Math.cos(a) * 3.1, 13.4, Math.sin(a) * 3.1); b.rotation.y = -a + Math.PI / 2; g.add(b); }
          g.add(this.box(1.5, 2.5, 0.5, this.flat(wood), 0, 1.25, 3.55));
          for (const y of [5, 8.6]) g.add(this.box(0.5, 1.3, 0.4, dusk ? pane : this.flat(0x1c2023), 0, y, 3.2));
          if (dusk) { g.add(this.box(1.4, 1.4, 1.4, this.lit(0xffc46a, 4), 0, 14, 0)); this.glowLight(g, 0xffb65c, 120, 40, 15); }
        }
        break;
      case 'tree': {
        const t = this.part(rnd() < 0.72 ? 'BareTree' : 'LeafTree', 6 + rnd() * 2.5);
        g.add(t);
        if (night) { g.add(this.tube(1.5, 1.6, 0.4, this.stone(0x7b838a, 'facade'))); this.glowLight(g, glow, 9, 8, 0.9, 1.4); }
        break;
      }
      case 'stall': {
        const counter = night ? this.flat(0x2f353b) : this.flat(wood), cloth = night ? this.lit(glow, 1.7) : this.flat(rnd() < 0.5 ? 0xa8573a : 0xb98a3a);
        g.add(this.box(3.6, 1, 1.2, counter, 0, 0.5, 0.6));
        for (const x of [-1.7, 1.7]) for (const z of [-1, 1.1]) g.add(this.box(0.13, 2.6, 0.13, counter, x, 1.3, z));
        const top = this.box(4.2, 0.12, 2.9, cloth, 0, 2.7, 0.1); top.rotation.x = 0.16; g.add(top);
        if (night) { g.add(this.box(3.4, 1.4, 0.1, this.lit(0xffdca0, 1.2), 0, 1.6, -1)); this.glowLight(g, 0xffdca0, 16, 9, 2.2, 1.5); }
        else {
          if (dusk) { const lamp = this.box(0.3, 0.4, 0.3, this.lit(glow, 3), 0, 2.2, 1.2); g.add(lamp); this.glowLight(g, glow, 14, 9, 2.1, 1.7); }
          const items: [string, number, number, number][] = [['Barrel', 1, -2.4, 0.9], ['Crate', 0.8, 2.4, 0.4], ['Pot1', 0.5, 0.9, 0.6], ['Pot2', 0.55, -0.7, 0.6]];
          items.forEach(([n, h, x, z], i) => { const p = this.part(n, h); p.position.set(x, i > 1 ? 1 : 0, z); g.add(p); });
        }
        break;
      }
      case 'well': {
        const m = night ? this.stone(0x8a9299, 'facade') : this.stone(0xc4b092);
        g.add(this.tube(1.3, 1.4, 0.95, m), this.tube(1.05, 1.05, 0.05, night ? this.lit(glow, 0.8) : this.flat(0x1f3338, 0.15), 0.96));
        if (night) { g.add(this.tube(0.25, 0.4, 1.8, m), this.tube(0.8, 0.3, 0.3, m, 1.9)); this.glowLight(g, glow, 12, 8, 1.6); }
        else { for (const x of [-1.2, 1.2]) g.add(this.box(0.16, 2.5, 0.16, this.flat(wood), x)); const r = this.box(3.2, 0.12, 1.9, this.flat(0x4d5358), 0, 2.6); g.add(r); }
        break;
      }
      case 'pond': {
        const water = new THREE.MeshStandardMaterial({ color: night ? 0x1d3a44 : 0x6fa3ae, roughness: 0.12, metalness: 0.35 });
        const shape = new THREE.Shape();
        const n = 26, wob = Array.from({ length: n }, () => 0.86 + rnd() * 0.24);
        const pts = wob.map((w, i) => { const s = (w + wob[(i + 1) % n] + wob[(i + n - 1) % n]) / 3, a = (i / n) * Math.PI * 2; return new THREE.Vector2(Math.cos(a) * 7.4 * s, Math.sin(a) * 6 * s); });
        shape.setFromPoints(new THREE.SplineCurve([...pts, pts[0]]).getPoints(90));
        const bank = new THREE.Mesh(new THREE.ShapeGeometry(shape), night ? this.stone(0x6b737a, 'street') : this.stone(0xa58a62, 'dirt')); bank.scale.setScalar(1.12); bank.rotation.x = -Math.PI / 2; bank.position.y = 0.07;
        const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), water); w.rotation.x = -Math.PI / 2; w.position.y = 0.12; g.add(bank, w);
        if (night) this.glowLight(g, glow, 22, 13, 2.4); 
        for (let i = 0; i < 7; i++) { const a = rnd() * 6.28, r = this.part(night ? 'Brick' : 'Bush_1x1', night ? 0.5 : 0.8); r.position.set(Math.cos(a) * 8, 0, Math.sin(a) * 6.6); g.add(r); }
        break;
      }
      case 'fire':
        if (night) { g.add(this.tube(0.08, 0.12, 4.6, this.flat(0x2a3036)), this.box(0.9, 0.18, 0.4, this.lit(0xffc873, 3.2), 0, 4.6)); this.glowLight(g, 0xffc873, 42, 15, 4.3); }
        else {
          for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26), this.stone(0x9a8f86)); s.position.set(Math.cos(a) * 0.8, 0.15, Math.sin(a) * 0.8); g.add(s); }
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 9), this.lit(0xff8a2a, 2.6)); f.position.y = 0.6; g.add(f); this.glowLight(g, 0xff9a3a, dusk ? 40 : 14, dusk ? 16 : 9, 1.1);
        }
        break;
      case 'statue': {
        g.add(this.box(1.7, 0.9, 1.7, this.stone(night ? 0x8a9299 : 0xc4b092)));
        const s = this.part(rnd() < 0.5 ? 'Statue_Stag' : 'Statue_Fox', 2.5, night ? 0xaab0b4 : 0xc9b594); s.position.y = 0.9; g.add(s);
        if (night) this.glowLight(g, 0xf4f1ea, 12, 8, 1.4, 1.8);
        break;
      }
      case 'cart':
        if (night) {
          g.add(this.box(2, 1.7, 4.4, this.flat(0x8d959b, 0.4), 0, 1.35), this.box(1.85, 0.7, 0.1, this.flat(0x11161a, 0.1), 0, 1.6, 2.22));
          for (const x of [-0.7, 0.7]) g.add(this.box(0.35, 0.2, 0.08, this.lit(0xfff0cc, 2.4), x, 0.85, 2.23), this.box(0.3, 0.2, 0.08, this.lit(0xff3a2d, 2), x, 0.85, -2.23));
          for (const x of [-0.95, 0.95]) for (const z of [-1.4, 1.4]) { const w = this.tube(0.38, 0.38, 0.25, this.flat(0x0d0f11), 0); w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, z); g.add(w); }
        } else { const c = this.part('Cart', 1.7), b = this.part('Barrel', 0.9); b.position.set(1.8, 0, 0.6); g.add(c, b); }
        break;
      case 'rocks':
        for (let i = 0; i < 5; i++) {
          if (night) { const b = this.box(1.7, 0.95, 0.5, this.stone(0x8a9299, 'facade'), (i - 2) * 1.05, 0.48, (rnd() - 0.5) * 0.9); b.rotation.y = (rnd() - 0.5) * 0.5; if (i % 2) g.add(this.box(0.22, 0.22, 0.22, this.lit(0xffb03a, 2.6), (i - 2) * 1.05, 1.06, 0)); g.add(b); }
          else { const s = 0.6 + rnd() * 1.1, r = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), this.stone(0xb3a189)); r.position.set((rnd() - 0.5) * 3, s * 0.45, (rnd() - 0.5) * 3); r.rotation.set(rnd() * 3, rnd() * 3, 0); r.scale.y = 0.75; g.add(r); }
        }
        break;
      case 'arena': {
        const floor = this.tube(10.5, 10.5, 0.12, night ? this.stone(0x59616a, 'street') : this.stone(0xb99b6b, 'dirt'), 0.08, 40); g.add(floor);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.12, 6, 60), night ? this.lit(glow, 2) : this.stone(0x9a8f86)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.28 + 0.39, x = Math.cos(a) * 10.8, z = Math.sin(a) * 10.8;
          if (night) { if (i % 2) continue; g.add(this.box(0.3, 9, 0.3, this.flat(0x2a3036), x, 4.5, z), this.box(1.8, 0.9, 0.4, this.lit(0xf4f1ea, 2.6), x, 9, z)); }
          else { const c = this.part(rnd() < 0.5 ? 'Column_Round' : 'Column_Round_Short', rnd() < 0.5 ? 3.4 : 1.9, 0xc4b092); c.position.set(x, 0, z); g.add(c); }
        }
        if (night) this.glowLight(g, 0xf4f1ea, 170, 26, 9);
        break;
      }
    }
    return g;
  }

  /** Where someone really stands: beside a building or a pond, never inside it. */
  private standing(place: Place, p: { x: number; z: number }) {
    let { x, z } = p;
    for (let pass = 0; pass < 6; pass++) for (const l of place.landmarks) {
      if (l.kind === 'arena') continue;
      const need = RADIUS[l.kind] * SCALE[l.size] + 0.6, dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz);
      if (d < need) { x = l.x + (d > 0.01 ? dx / d : 0) * need; z = l.z + (d > 0.01 ? dz / d : 1) * need; }
    }
    return { x, z };
  }
  /** One simple person of our own. The name decides face, build and dress, so it is the same person in every look. */
  private figure(name: string, look: Look, glow: number) {
    const g = new THREE.Group(), r = seeded(name), any = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)], night = look === 'night';
    const skin = this.flat(any([0xf0c8a4, 0xd9a57c, 0xb07a50, 0x7d5236, 0x5a3a28])), hair = this.flat(any([0x1d1714, 0x4a2d1b, 0x8a5a2c, 0xb9b2a8, 0x9a3f22]));
    const coatC = any([0x9c3f2a, 0x2f6468, 0xb5842f, 0x55683a, 0x3f5c80, 0xc9b594]), trimC = any([0xe8dcc6, 0x3a2a20, 0xc98a3a]);
    const wide = 0.85 + r() * 0.35, tall = 0.92 + r() * 0.18, wear = Math.floor(r() * 4), long = r() < 0.5;
    const coat = this.flat(night ? new THREE.Color(coatC).multiplyScalar(0.6).getHex() : coatC), trim = night ? this.lit(glow, 1.8) : this.flat(trimC), dark = this.flat(0x2a201b);
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
    const hem = long ? 0.12 : 0.62;
    const robe = new THREE.LatheGeometry([[0.4, hem], [0.36, 0.8], [0.27, 1.12], [0.33, 1.48], [0.24, 1.66], [0.1, 1.74]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
    put(robe, coat, 0, 0, 0, wide, 1, wide * 0.8); (coat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    put(new THREE.CylinderGeometry(0.29, 0.29, 0.09, 14), trim, 0, 1.1, 0, wide, 1, wide * 0.8);
    for (const s of [-1, 1]) {
      put(new THREE.CylinderGeometry(0.1, 0.09, 0.8, 8), dark, s * 0.15, 0.4, 0);
      put(new THREE.BoxGeometry(0.17, 0.12, 0.32), dark, s * 0.15, 0.06, 0.06);
      const arm = put(new THREE.CapsuleGeometry(0.085, 0.52, 3, 8), coat, s * 0.39 * wide, 1.28, 0.05); arm.rotation.set(-0.25, 0, s * 0.2);
      put(new THREE.SphereGeometry(0.09, 8, 6), skin, s * 0.46 * wide, 0.94, 0.14);
      put(new THREE.SphereGeometry(0.028, 6, 5), dark, s * 0.085, 1.97, 0.205);
    }
    put(new THREE.SphereGeometry(0.23, 16, 12), skin, 0, 1.94, 0, 0.92, 1.08, 0.95);
    put(new THREE.SphereGeometry(0.04, 6, 5), skin, 0, 1.92, 0.225);
    if (wear === 0) { const hood = this.flat(any([0x4a3a30, 0x3a4a3c, 0x5a3324])); hood.side = THREE.DoubleSide; put(new THREE.SphereGeometry(0.3, 18, 12, 2.6, 4.22), hood, 0, 1.94, -0.04, 1, 1.05, 1); put(new THREE.CylinderGeometry(0.26, 0.4, 0.24, 14), hood, 0, 1.64, 0, wide, 1, 0.8); }
    else { const cap = put(new THREE.SphereGeometry(0.255, 14, 10, 0, 6.283, 0, 1.75), hair, 0, 1.98, -0.035); cap.rotation.x = -0.3; }
    if (wear === 1) { put(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 16), dark, 0, 2.12, 0); put(new THREE.CylinderGeometry(0.17, 0.23, 0.24, 12), dark, 0, 2.24, 0); }
    if (wear === 2) put(new THREE.SphereGeometry(0.15, 10, 8), hair, 0, 2.2, -0.14);
    if (r() < 0.45) { put(new THREE.CylinderGeometry(0.03, 0.035, 2, 7), this.flat(0x5b3a26), 0.55 * wide, 1, 0.22); if (look !== 'day') put(new THREE.SphereGeometry(0.1, 8, 6), this.lit(night ? glow : 0xffb65c, 3), 0.55 * wide, 2.05, 0.22); }
    g.scale.setScalar(1.18 * tall);
    return g;
  }

  private empty(w: THREE.Scene) {
    const free = (x: { dispose(): void } | null | undefined) => { if (x && !this.kept.has(x)) x.dispose(); };
    w.remove(this.smithy);
    w.traverse((o) => {
      if ((o as THREE.Light).isLight) { (o as THREE.PointLight).dispose(); return; }
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      free(m.geometry);
      for (const one of [m.material].flat() as THREE.MeshStandardMaterial[]) if (!this.kept.has(one)) { free(one.map); free(one.emissiveMap); one.dispose(); }
    });
    w.clear();
  }
  private clear() {
    this.worlds.forEach((w) => this.empty(w));
    this.solid = []; this.skyline = []; this.front = 0; TIME.uFlip.value = 0;
    this.labelBox.replaceChildren(); this.labels = [];
  }
  private stands(place: Place, first: Look, second: Look) {
    this.clear(); this.place = place;
    this.raise(place, 0, first); this.raise(place, 1, second);
    if (first !== 'day') this.raiseLabels(place);
    for (const p of place.people) { const { x, z } = this.standing(place, p); this.label(p.name, 'person', new THREE.Vector3(x, groundAt(place, x, z) + 2.9, z), 1); }
    this.label('You arrive here', 'start', new THREE.Vector3(place.spawn.x, groundAt(place, place.spawn.x, place.spawn.z) + 1.5, place.spawn.z), 4);
    this.renderer.shadowMap.needsUpdate = true;
  }
  private raiseLabels(place: Place) {
    for (const l of place.landmarks) if (['tower', 'cottage', 'arena', 'pond', 'arch', 'stall', 'statue'].includes(l.kind)) this.label(l.name, 'spot', new THREE.Vector3(l.x, groundAt(place, l.x, l.z) + (l.kind === 'tower' ? 15 : 6.5), l.z), l === place.landmarks[0] ? 0 : 2);
  }

  /** Every mesh gets a material that knows how to be forged. Shared ones keep one twin per world. */
  private teach(root: THREE.Object3D, side: 0 | 1) {
    const one = (m: THREE.Material) => {
      if (!this.kept.has(m)) return m.userData.taught ? m : (m.userData.taught = true, forged(m, side, m.userData.ground));
      let two = this.twins.get(m);
      if (!two) { two = [forged(m.clone(), 0), forged(m.clone(), 1)]; two.forEach((x) => this.kept.add(x)); this.twins.set(m, two); }
      return two[side];
    };
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
  }

  private raise(place: Place, side: 0 | 1, look: Look) {
    const night = look === 'night', dusk = look === 'dusk', s = this.worlds[side], glow = GLOW[place.glow] ?? GLOW.amber;
    this.empty(s); this.looks[side] = look; this.solid = this.solid.filter((x) => x.side !== side); this.skyline = night ? [] : this.skyline;
    const at = (x: number, z: number) => groundAt(place, x, z);
    s.fog = new THREE.Fog(FOG[look], night ? 70 : 60, night ? 230 : 290);
    s.add(new THREE.HemisphereLight(night ? 0x9db4c4 : dusk ? 0x7b9ab4 : 0xcfe0ec, night ? 0x39444c : dusk ? 0x2a2a30 : 0x8a7050, night ? 2.4 : dusk ? 1.5 : 1.55));
    const sun = new THREE.DirectionalLight(night ? 0xb4cbd8 : dusk ? 0xa9c8e6 : 0xffc283, night ? 1.5 : dusk ? 1.7 : 5.0);
    sun.position.set(dusk ? 40 : -56, night ? 60 : dusk ? 46 : 27, dusk ? -30 : 26); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 170 });
    s.add(sun);

    // Ground: the place itself, then the land around it.
    const geo = new THREE.PlaneGeometry(320, 320, 128, 128); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, at(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const gt = this.tex.get(night ? 'street' : 'ground')?.clone() ?? null;
    if (gt) { gt.repeat.set(36, 36); gt.needsUpdate = true; }
    const gm = new THREE.MeshStandardMaterial({ map: gt, color: night ? 0xb4c0c8 : dusk ? 0x9aa6ac : 0xf0dcb4, roughness: night ? 0.42 : 0.95 });
    gm.userData.ground = true;
    const ground = new THREE.Mesh(geo, gm);
    ground.receiveShadow = true; s.add(ground);

    // Road, laid on the ground as it is drawn: flat between points 2.5 metres apart.
    const drawn = (x: number, z: number) => {
      const g = 2.5, gx = Math.floor(x / g) * g, gz = Math.floor(z / g) * g, u = (x - gx) / g, v = (z - gz) / g;
      return u + v <= 1
        ? at(gx, gz) + (at(gx + g, gz) - at(gx, gz)) * u + (at(gx, gz + g) - at(gx, gz)) * v
        : at(gx + g, gz + g) + (at(gx, gz + g) - at(gx + g, gz + g)) * (1 - u) + (at(gx + g, gz) - at(gx + g, gz + g)) * (1 - v);
    };
    if (place.road.length > 1) {
      const curve = new THREE.CatmullRomCurve3(place.road.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal');
      const n = 160, across = 4, verts: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= n; i++) {
        const p = curve.getPoint(i / n), t = curve.getTangent(i / n), w = night ? 2.6 : 1.7;
        for (let k = 0; k <= across; k++) { const side = (k / across) * 2 - 1, x = p.x - t.z * w * side, z = p.z + t.x * w * side; verts.push(x, drawn(x, z) + 0.12, z); uv.push(k / across, i / 8); }
        if (i < n) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k, b = a + across + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
      const road = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: this.tex.get(night ? 'street' : 'dirt'), color: night ? 0x7e8a92 : 0xf0dcb8, roughness: night ? 0.28 : 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      road.receiveShadow = true; s.add(road);
    }

    // Far off: ridges all the way round, tallest in the north, or the city at night.
    const far = seeded(place.name);
    if (night) for (let i = 0; i < 46; i++) {
      const a = (i / 46) * 6.28 + far() * 0.1, r = 74 + far() * 62, h = 16 + far() * 58, w = 9 + far() * 9;
      const b = this.box(w, h, w, this.windows(w, h, far, glow)); b.position.x = Math.cos(a) * r; b.position.z = Math.sin(a) * r;
      if (b.position.z < 40) { s.add(b); this.skyline.push(b); }
    } else {
      const wave = Array.from({ length: 12 }, () => far() * 6.28);
      ([[136, 13, 0x7d6a58, 0x26333f], [172, 26, 0x9a8570, 0x2e3d4a], [214, 50, 0xb49d83, 0x374856]] as const).forEach(([rad, high, dayC, duskC], k) => {
        const n = 220, v: number[] = [], idx: number[] = [];
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2, north = Math.max(0, -Math.sin(a)) ** 6;
          let h = 0; for (let o = 0; o < 4; o++) h += Math.abs(Math.sin(a * (3 + o * 5 + k) + wave[o + k * 4])) / (1.4 + o * 1.5);
          const top = high * (0.25 + h * 0.55 + north * (k === 2 ? 1.35 : 0.5));
          v.push(Math.cos(a) * rad, -6, Math.sin(a) * rad, Math.cos(a) * rad, top, Math.sin(a) * rad);
          if (i < n) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
        s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: dusk ? duskC : dayC, side: THREE.DoubleSide, fog: false })));
      });
    }
    // Dry grass and loose stone, thick at the edges, off the road and out of the buildings.
    if (!night) {
      const blade = new THREE.ConeGeometry(0.07, 0.75, 3, 1, true); blade.translate(0, 0.32, 0);
      const spots: THREE.Matrix4[] = [], stones: THREE.Matrix4[] = [], o = new THREE.Object3D();
      for (let i = 0; i < 1500; i++) {
        const x = (far() - 0.5) * 118, z = (far() - 0.5) * 118;
        if (place.landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < RADIUS[l.kind] * SCALE[l.size] * 0.95) || place.road.some((p, k) => { const q = place.road[k + 1]; if (!q) return false; const dx = q.x - p.x, dz = q.z - p.z, u = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x + dx * u - x, p.z + dz * u - z) < 2.6; })) continue;
        o.position.set(x, at(x, z), z); o.rotation.set((far() - 0.5) * 0.7, far() * 6, (far() - 0.5) * 0.7);
        if (far() < 0.06) { o.scale.setScalar(0.25 + far() * 0.6); o.updateMatrix(); stones.push(o.matrix.clone()); continue; }
        for (let k = 0; k < 4; k++) { o.position.set(x + (far() - 0.5) * 0.7, at(x, z), z + (far() - 0.5) * 0.7); o.rotation.set((far() - 0.5) * 0.9, far() * 6, (far() - 0.5) * 0.9); o.scale.setScalar(0.6 + far()); o.updateMatrix(); spots.push(o.matrix.clone()); }
      }
      const many = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], vary: number[]) => {
        const mesh = new THREE.InstancedMesh(g, m, list.length); list.forEach((x, i) => { mesh.setMatrixAt(i, x); mesh.setColorAt(i, new THREE.Color(vary[i % vary.length])); }); mesh.receiveShadow = true; s.add(mesh);
      };
      many(blade, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), spots, dusk ? [0x55606a, 0x444f58, 0x66706f] : [0xb8893f, 0x9a6a34, 0xc9a35a, 0x7d5a30]);
      many(new THREE.IcosahedronGeometry(0.8, 0), new THREE.MeshStandardMaterial({ map: this.tex.get('rock') ?? null, roughness: 1, flatShading: true }), stones, [0xc9b9a4, 0xa8998a]);
      // Mist lying in the low ground.
      for (let i = 0; i < 16; i++) { const a = far() * 6.28, d = 24 + far() * 50, m = new THREE.Sprite(this.mistMat); m.position.set(Math.cos(a) * d, 1.6 + far() * 1.6, Math.sin(a) * d); m.scale.set(34 + far() * 26, 7 + far() * 4, 1); s.add(m); }
    }
    for (const l of place.landmarks) {
      const g = this.build(l, look, glow);
      g.position.set(l.x, at(l.x, l.z), l.z); g.rotation.y = THREE.MathUtils.degToRad(l.turn); g.scale.setScalar(SCALE[l.size]);
      g.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      s.add(g);
      const box = new THREE.Box3().setFromObject(g), top = box.max.y;
      if (l.kind !== 'pond' && l.kind !== 'arena') this.solid.push({ o: g, box: box.expandByScalar(0.6), side });
      if (look === 'day' && ['tower', 'cottage', 'arena', 'pond', 'arch', 'stall', 'statue'].includes(l.kind)) this.label(l.name, 'spot', new THREE.Vector3(l.x, Math.min(top + 1.2, 18), l.z), l === place.landmarks[0] || ['tower', 'arena'].includes(l.kind) ? 0 : l.kind === 'cottage' ? 3 : 2);
    }
    for (const p of place.people) {
      const { x, z } = this.standing(place, p), g = this.figure(p.name, look, glow);
      g.position.set(x, at(x, z), z); g.rotation.y = 0.32 + (seeded(p.name)() - 0.5) * 1.3; // turned towards whoever is looking
      g.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      s.add(g);
    }
    // An ordinary PC can carry six small lights at once. Keep the strongest; the rest still shine by themselves.
    // Always exactly six, so turning the world never makes the graphics card start over.
    const lamps: THREE.PointLight[] = [];
    s.traverse((o) => { if ((o as THREE.PointLight).isPointLight) lamps.push(o as THREE.PointLight); });
    lamps.sort((a, b) => b.intensity - a.intensity).slice(6).forEach((l) => l.removeFromParent());
    for (let i = lamps.length; i < 6; i++) s.add(new THREE.PointLight(0, 0, 1));
    this.teach(s, side);
  }

  /** Puts a place on the ground, finished and still. */
  async show(place: Place, mode: Look, keepCamera = false) {
    const mine = ++this.turn;
    await this.ready;
    if (mine !== this.turn) return false;
    this.tweens.clear();
    if (this.place !== place || this.looks[this.front] !== mode) this.stands(place, mode, mode === 'day' ? 'night' : 'day');
    this.smithy.visible = false; this.forgeLight.intensity = 0;
    TIME.uForge.value = FORGED; TIME.uCool.value = 0; TIME.uSweep.value = 0; TIME.uFlip.value = this.front;
    if (!keepCamera) this.stand();
    this.labelBox.style.opacity = '1';
    this.dirty = true;
    return true;
  }
  private stand() { this.yaw = 0.32; this.pitch = 0.31; this.dist = 64; this.target.set(0, 2, 0); }

  /** The cold anvil, waiting. */
  async wait() {
    const mine = ++this.turn;
    await this.ready;
    if (mine !== this.turn) return;
    this.tweens.clear(); this.clear(); this.place = null;
    const s = this.worlds[0];
    const g = new THREE.Mesh(new THREE.CircleGeometry(150, 48), new THREE.MeshStandardMaterial({ map: this.tex.get('rock') ?? null, color: 0x9a8f86, roughness: 0.9 }));
    g.rotation.x = -Math.PI / 2; g.material.userData.ground = true;
    if (g.material.map) { g.material.map = g.material.map.clone(); g.material.map.repeat.set(40, 40); g.material.map.needsUpdate = true; }
    s.fog = new THREE.Fog(0x0a0807, 12, 60);
    s.add(g, new THREE.HemisphereLight(0x51606b, 0x2a1a12, 1.1));
    const rim = new THREE.DirectionalLight(0xa9cde2, 4.2); rim.position.set(-6, 7, -8); s.add(rim);
    const key = new THREE.DirectionalLight(0xffeadc, 3.0); key.position.set(5, 6, 7); s.add(key);
    this.teach(s, 0);
    this.lightForge(s);
    TIME.uForge.value = -2; TIME.uCool.value = 0; TIME.uSweep.value = 0;
    this.dirty = true;
  }
  private lightForge(s: THREE.Scene) {
    s.add(this.smithy); this.smithy.visible = true; this.smithy.position.y = 0; this.smithy.scale.setScalar(1);
    this.forgeLight.intensity = 26; this.hammer.rotation.z = 0.15; (this.ingot.material as THREE.MeshBasicMaterial).color.setRGB(3.4, 1.15, 0.42);
    this.yaw = 0.42; this.pitch = 0.2; this.dist = 9.5; this.target.set(0, 1.7, 0);
  }

  private tween(ms: number, step: (t: number) => void) {
    return new Promise<void>((done, fail) => { this.tweens.add({ from: performance.now(), ms: Math.max(1, ms), step, done, fail }); });
  }

  /** Strike the anvil and raise a new place out of it. Resolves true when it stands. */
  async forge(place: Place, after: Look = 'night'): Promise<boolean> {
    await this.ready;
    if (this.calm) return this.show(place, 'day');
    if (this.place || !this.smithy.parent) await this.wait();
    const mine = ++this.turn, going = () => mine === this.turn;
    // The blow.
    await this.tween(420, (t) => { this.hammer.rotation.z = 0.15 - Math.sin(t * Math.PI * 0.5) * 0.75; });
    if (!going()) return false;
    await this.tween(130, (t) => { this.hammer.rotation.z = -0.6 + t * t * 1.02; });
    if (!going()) return false;
    this.burst();
    // Swap the ground while the flash hides it, then let the heat run outwards.
    this.stands(place, 'day', after);
    this.lightForge(this.worlds[0]); this.smithy.position.y = groundAt(place, 0, 0); this.hammer.rotation.z = 0.42;
    this.labelBox.style.opacity = '0';
    this.renderer.shadowMap.needsUpdate = true;
    TIME.uSweep.value = 0; TIME.uForge.value = -2; TIME.uCool.value = 1;
    this.renderer.compile(this.worlds[0], this.camera);
    const from = { yaw: this.yaw, pitch: this.pitch, dist: this.dist, y: this.target.y };
    await this.tween(5200, (t) => {
      const c = ease(Math.min(1, t * 1.15));
      this.yaw = from.yaw + (0.32 - 0.9 - from.yaw) * c + 0.9 * t; this.pitch = from.pitch + (0.31 - from.pitch) * c;
      this.dist = from.dist + (64 - from.dist) * c; this.target.y = from.y + (2 - from.y) * c;
      TIME.uForge.value = -2 + 112 * Math.pow(t, 1.35);
      this.forgeLight.intensity = 42 + 260 * Math.max(0, 1 - Math.abs(t - 0.2) * 5); this.forgeLight.distance = 60;
      this.smithy.scale.setScalar(Math.max(0.001, 1 - Math.max(0, t - 0.35) * 2.2)); if (t > 0.8) this.smithy.visible = false;
    });
    if (!going()) return false;
    this.smithy.visible = false; this.forgeLight.intensity = 0; this.labelBox.style.opacity = '1';
    await this.tween(1500, (t) => { TIME.uForge.value = 110 + t * 289; TIME.uCool.value = (1 - t) ** 2; });
    TIME.uForge.value = FORGED; TIME.uCool.value = 0;
    return going();
  }

  /** Turns the place into another look of itself, behind a ring of fire. */
  async sweep(mode: Look) {
    if (!this.place || this.looks[this.front] === mode) return;
    const mine = ++this.turn, back = (1 - this.front) as 0 | 1;
    this.tweens.clear();
    if (this.looks[back] !== mode) this.raise(this.place, back, mode);
    this.smithy.visible = false; this.forgeLight.intensity = 0; this.labelBox.style.opacity = '1';
    TIME.uForge.value = FORGED; TIME.uCool.value = 0; TIME.uFlip.value = this.front; TIME.uSweep.value = 0;
    this.from = this.looks[this.front]; this.front = back;
    this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
    if (!this.calm) await this.tween(3000, (t) => { if (mine === this.turn) TIME.uSweep.value = SWEPT * Math.pow(t, 1.9); });
    if (mine !== this.turn) return;
    TIME.uSweep.value = 0; TIME.uFlip.value = this.front; this.from = mode; this.dirty = true;
  }
  private from: Look = 'day';

  private makeSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uNight: { value: 0 }, uMoon: { value: 0 }, uLit: { value: 1 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform float uNight, uMoon, uLit;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.54); }
void main(){ float y = clamp(vP.y, -0.1, 1.0);
vec3 day = mix(vec3(0.93, 0.68, 0.42), vec3(0.42, 0.55, 0.62), smoothstep(0.0, 0.6, y));
day += vec3(1.0, 0.5, 0.2) * pow(max(0.0, dot(vP, normalize(vec3(-0.8, 0.22, 0.45)))), 14.0) * 0.6;
vec3 night = mix(vec3(0.12, 0.17, 0.2), vec3(0.015, 0.025, 0.04), smoothstep(0.0, 0.5, y)) + vec3(step(0.9985, h(floor(vP * 190.0)))) * smoothstep(0.1, 0.4, y) * 0.8;
vec3 old = mix(vec3(0.16, 0.22, 0.28), vec3(0.02, 0.035, 0.065), smoothstep(0.0, 0.55, y)) + vec3(step(0.9975, h(floor(vP * 170.0)))) * smoothstep(0.05, 0.3, y);
float moon = dot(vP, normalize(vec3(-0.35, 0.34, -0.87))); old += vec3(0.9, 0.95, 1.0) * smoothstep(0.9982, 0.9986, moon) + vec3(0.25, 0.33, 0.4) * pow(max(0.0, moon), 60.0);
night = mix(night, old, uMoon);
vec3 smith = mix(vec3(0.03, 0.009, 0.005), vec3(0.004, 0.0035, 0.004), smoothstep(-0.02, 0.3, y));
gl_FragColor = vec4(mix(smith, mix(day, night, uNight), uLit), 1.0);
#include <colorspace_fragment>
}`,
    });
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!, f = g.createRadialGradient(64, 64, 4, 64, 64, 64); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.5, 'rgba(255,255,255,.4)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    this.mistMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.sky.add(new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), this.skyMat));
  }

  /** Sparks fly once per blow; embers drift while the forge is open. Both move in the shader. */
  private makeFire() {
    const cloud = (n: number, vertex: string, size: number) => {
      const seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
      const p = new THREE.Points(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 99 }, px: { value: 1 } },
        vertexShader: `attribute vec4 seed; uniform float t, px; varying float vA; varying float vH; void main(){ vec3 p; float s; ${vertex} vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = s * ${size.toFixed(1)} * px / max(1.0, -m.z); }`,
        fragmentShader: 'varying float vA; varying float vH; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.32, 0.1), vec3(1.0, 0.86, 0.55), vH) * 1.6, vA * smoothstep(0.5, 0.05, d)); }',
      }));
      p.frustumCulled = false; return p;
    };
    this.sparks = cloud(900, `float a = seed.x * 6.283, up = 2.0 + seed.y * 11.0, out_ = (0.6 + seed.z * 0.9) * 8.0, life = 0.7 + seed.w * 1.9;
      p = vec3(cos(a) * out_ * t, 2.35 + up * t - 9.0 * t * t, sin(a) * out_ * t); p.y = abs(p.y - 0.05) * (p.y < 0.05 ? 0.35 : 1.0) + 0.05;
      vA = max(0.0, 1.0 - t / life) * smoothstep(0.0, 0.05, t); vH = vA * vA; s = 0.3 + seed.z * 0.7;`, 62);
    this.embers = cloud(150, `float k = fract(seed.w + t * (0.03 + seed.x * 0.05)); p = vec3((seed.x - 0.5) * 16.0 + sin(t * 0.6 + seed.y * 20.0) * 0.6, k * 9.0, (seed.z - 0.5) * 14.0);
      vA = sin(k * 3.14) * 0.85; vH = seed.y * 0.5; s = 0.4 + seed.y * 0.7;`, 60);
  }
  private burst() { (this.sparks.material as THREE.ShaderMaterial).uniforms.t.value = 0; }

  /** Anvil, stone, coals and a hammer: simple solid shapes in worn metal. */
  private makeSmithy() {
    const metal = (c: number, rough = 0.42) => new THREE.MeshStandardMaterial({ map: this.tex.get('metal') ?? null, color: c, metalness: 0.75, roughness: rough });
    const iron = metal(0x8a8f96), g = this.smithy;
    const side = new THREE.Shape();
    side.moveTo(-1.05, 0); side.lineTo(1.05, 0); side.quadraticCurveTo(0.95, 0.24, 0.5, 0.34); side.quadraticCurveTo(0.34, 0.62, 0.56, 0.84);
    side.lineTo(1.02, 0.92); side.lineTo(1.02, 1.28); side.lineTo(-0.95, 1.28); side.quadraticCurveTo(-1.75, 1.24, -2.25, 1.06); side.quadraticCurveTo(-1.5, 0.92, -0.62, 0.84); side.quadraticCurveTo(-0.36, 0.6, -0.5, 0.34); side.quadraticCurveTo(-0.95, 0.24, -1.05, 0);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(side, { depth: 0.78, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 18 }), iron);
    const uv = body.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.35, uv.getY(i) * 0.35);
    body.position.set(0, 1.02, -0.39); g.add(body);
    const rock = new THREE.MeshStandardMaterial({ map: this.tex.get('rock') ?? null, color: 0x8f857c, roughness: 0.95 });
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.7, 1.05, 9), rock); stump.position.y = 0.5; g.add(stump);
    const coal = new THREE.MeshStandardMaterial({ color: 0x2a1712, emissive: 0xff4e10, emissiveIntensity: 0.8, roughness: 1, flatShading: true }), ash = new THREE.MeshStandardMaterial({ color: 0x3a312d, roughness: 1, flatShading: true });
    const r = seeded('coals'), lump = new THREE.IcosahedronGeometry(0.24, 0);
    for (let i = 0; i < 74; i++) { const a = r() * 6.283, d = 1.9 + r() * r() * 2.4, m = new THREE.Mesh(lump, r() < 0.5 ? coal : ash); m.position.set(Math.cos(a) * d, 0.08 + r() * 0.1, Math.sin(a) * d); m.scale.setScalar(0.6 + r() * 1.1); m.rotation.set(r() * 6, r() * 6, 0); g.add(m); }
    this.ingot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.17, 0.36), new THREE.MeshBasicMaterial({ color: 0xffffff })); this.ingot.position.set(-0.05, 2.45, 0); g.add(this.ingot);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.5), metal(0xa9adb3, 0.35)); head.position.set(-2.55, 0.05, 0);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.56), metal(0xd07a52, 0.35)); band.position.set(-2.55, 0.05, 0);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.9, 12), new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.8 })); grip.rotation.z = Math.PI / 2; grip.position.x = -1.25;
    this.hammer.add(head, band, grip); this.hammer.position.set(2.45, 4.1, 0); g.add(this.hammer);
    this.forgeLight.position.set(0.3, 3.3, 1.6); g.add(this.forgeLight, this.sparks, this.embers);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { this.kept.add(m.geometry); for (const x of [m.material].flat()) this.kept.add(x); } });
  }

  private tick(now: number) {
    if (document.hidden) { this.clock = now; return; }
    const dt = Math.min(0.05, (now - this.clock) / 1000), gap = now - this.clock; this.clock = now;
    for (const w of [...this.tweens]) { const t = Math.min(1, (now - w.from) / w.ms); try { w.step(t); } catch (e) { this.tweens.delete(w); w.fail(e); continue; } this.dirty = true; if (t >= 1) { this.tweens.delete(w); w.done(); } }
    if (!this.calm && this.smithy.visible && this.smithy.parent) {
      (this.sparks.material as THREE.ShaderMaterial).uniforms.t.value += dt; (this.embers.material as THREE.ShaderMaterial).uniforms.t.value = now / 1000;
      if (!this.tweens.size) { this.forgeLight.intensity = 25 + Math.sin(now / 130) * 3 + Math.sin(now / 47) * 3; this.yaw = 0.42 + Math.sin(now / 5200) * 0.16; }
      this.dirty = true;
    }
    if (this.drift && !this.calm && this.place && !this.tweens.size && now - this.touched > 4000) { this.yaw += dt * 0.055; this.dirty = true; }
    if (!this.dirty) return;
    this.draw();
    // Keep it smooth on a plain PC: if frames run long, draw fewer dots.
    this.slow = this.slow * 0.94 + (gap < 200 ? gap : 16) * 0.06;
    if (this.slow > 34 && this.ratio > 0.7) { this.ratio = Math.max(0.7, this.ratio * 0.8); this.slow = 16; this.renderer.setPixelRatio(this.ratio); }
  }

  private label(textIn: string, kind: string, at: THREE.Vector3, first = 2) {
    const el = document.createElement('span'); el.className = `tag ${kind}`; el.textContent = textIn;
    this.labelBox.append(el); this.labels.push({ el, at, first });
  }

  private controls() {
    let last: { x: number; y: number } | null = null;
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!last) return; this.move((last.x - e.clientX) * 0.006, (e.clientY - last.y) * 0.005, 1); last = { x: e.clientX, y: e.clientY }; });
    c.addEventListener('pointerup', () => { last = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.move(0, 0, e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const k: Record<string, [number, number, number]> = { ArrowLeft: [-0.12, 0, 1], ArrowRight: [0.12, 0, 1], ArrowUp: [0, 0.08, 1], ArrowDown: [0, -0.08, 1], '+': [0, 0, 0.9], '=': [0, 0, 0.9], '-': [0, 0, 1.1] };
      if (k[e.key]) { e.preventDefault(); this.move(...k[e.key]); }
    });
  }
  move(yaw: number, pitch: number, zoom: number) {
    this.touched = performance.now();
    this.yaw += yaw; this.pitch = Math.max(0.08, Math.min(1.45, this.pitch + pitch)); this.dist = Math.max(14, Math.min(110, this.dist * zoom)); this.dirty = true;
  }

  private draw() {
    this.dirty = false;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.setViewOffset(w, h, -this.aside.x * w, -this.aside.y * h, w, h); this.camera.updateProjectionMatrix();
    const f = Math.cos(this.pitch) * this.dist;
    this.camera.position.set(this.target.x + Math.sin(this.yaw) * f, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + Math.cos(this.yaw) * f);
    this.camera.lookAt(this.target);
    // Never look out from inside a building: hide what the camera is in, and the far city on its own side.
    for (const { o, box } of this.solid) o.visible = !box.containsPoint(this.camera.position);
    for (const x of this.skyline) x.visible = (x.position.x * Math.sin(this.yaw) + x.position.z * Math.cos(this.yaw)) / Math.hypot(x.position.x, x.position.z) < 0.35;
    const sweep = TIME.uSweep.value, open = Math.max(0, Math.min(1, TIME.uForge.value / 70)), turn = sweep > 0 ? Math.min(1, sweep / 150) : 1;
    const was = SKY[this.place ? (sweep > 0 ? this.from : this.looks[this.front]) : 'day'], is = SKY[this.place ? this.looks[this.front] : 'day'], blend = (k: 0 | 1) => was[k] + (is[k] - was[k]) * turn;
    this.skyMat.uniforms.uNight.value = blend(0); this.skyMat.uniforms.uMoon.value = is[0] ? is[1] : was[1]; this.skyMat.uniforms.uLit.value = open;
    this.renderer.toneMappingExposure = 1.05 + open * 0.15 + blend(0) * 0.3;
    for (const [i, w] of this.worlds.entries()) if (w.fog) (w.fog as THREE.Fog).color.setHex(this.place ? FOG[this.looks[i]] : 0x0a0807).lerp(new THREE.Color(0x0a0807), 1 - open);
    this.mistMat.opacity = TIME.uForge.value >= FORGED && !sweep ? 0.2 : 0; this.mistMat.color.setHex(this.looks[this.front] === 'day' ? 0xffe2b8 : 0x8fa9bd);
    for (const p of [this.sparks, this.embers]) (p.material as THREE.ShaderMaterial).uniforms.px.value = h / 700 * this.ratio;
    this.renderer.clear();
    this.sky.position.copy(this.camera.position); this.sky.updateMatrixWorld();
    this.renderer.render(this.sky, this.camera); this.renderer.clearDepth();
    // While the ring burns both worlds are drawn, each on its own side of it.
    const other = (1 - this.front) as 0 | 1;
    if (sweep > 0) this.renderer.render(this.worlds[other], this.camera);
    this.renderer.render(this.worlds[this.front], this.camera);
    // Labels: nearest first, and never on top of each other.
    let shown = 0;
    const off = this.clearOf(), boxes: number[][] = off ? [[off.left, off.top, off.right, off.bottom]] : [], v = new THREE.Vector3();
    for (const l of [...this.labels].sort((a, b) => a.first - b.first || a.at.distanceTo(this.camera.position) - b.at.distanceTo(this.camera.position))) {
      v.copy(l.at).project(this.camera);
      const x = (v.x + 1) * w / 2, y = (1 - v.y) * h / 2, lw = l.el.offsetWidth || 120, lh = l.el.offsetHeight || 30;
      const box = [x - lw / 2, y - lh, x + lw / 2, y];
      const hide = shown >= this.maxLabels || v.z > 1 || box[0] < 4 || box[2] > w - 4 || y < lh + this.topBar || y > h || boxes.some((b) => box[0] < b[2] + 4 && box[2] > b[0] - 4 && box[1] < b[3] + 4 && box[3] > b[1] - 4);
      l.el.style.visibility = hide ? 'hidden' : 'visible';
      if (!hide) { shown++; boxes.push(box); l.el.style.transform = `translate(${box[0]}px, ${box[1]}px)`; }
    }
  }
}
