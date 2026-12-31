/** Draws a DreamForge place with the game's own props (public/assets/third_party, licences in LICENSES.md there). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { type Glow, HALF, type Landmark, type Place, SCALE, groundAt } from './place.ts';

const PACK = '/assets/third_party/quaternius/';
const TEX = '/assets/third_party/textures/';
const GLOW: Record<Glow, number> = { amber: 0xffb03a, teal: 0x2fe0d0, red: 0xff4a3d, green: 0x4be08a, white: 0xf4f1ea, blue: 0x3aa0ff };
type Mode = 'day' | 'night';

function seeded(textIn: string) {
  let h = 2166136261;
  for (const c of textIn) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
}

export class PlaceView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
  private loader = new GLTFLoader();
  private parts = new Map<string, THREE.Object3D>();
  private tex = new Map<string, THREE.Texture>();
  private labels: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  private yaw = 0; private pitch = 0.42; private dist = 62; private target = new THREE.Vector3(0, 2, 0);
  private dirty = true; private ready: Promise<void>; private turn = 0;
  private kept = new Set<unknown>();
  private solid: { o: THREE.Object3D; box: THREE.Box3 }[] = [];
  private skyline: THREE.Object3D[] = [];

  constructor(private canvas: HTMLCanvasElement, private labelBox: HTMLElement, private trouble: (text: string) => void = () => {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.ready = this.loadParts();
    this.controls();
    new ResizeObserver(() => { this.dirty = true; }).observe(canvas);
    const loop = () => { requestAnimationFrame(loop); if (this.dirty && !document.hidden) this.draw(); };
    loop();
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
      street: 'street/asphalt_02_diff_1k.jpg', facade: 'facade/concrete_wall_003_diff_1k.jpg',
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

  private build(l: Landmark, mode: Mode, glow: number): THREE.Group {
    const g = new THREE.Group(), night = mode === 'night', rnd = seeded(l.id), wood = 0x6b4a30;
    switch (l.kind) {
      case 'cottage': {
        if (night) {
          const h = 6 + Math.floor(rnd() * 3) * 2.4;
          g.add(this.box(7, h, 6, this.windows(7, h, rnd, glow)));
          g.add(this.box(6.2, 2, 0.15, this.lit(0xffdca0, 1.3), 0, 1.4, 3.05), this.box(6.6, 0.6, 0.3, this.lit(glow, 2.6), 0, 3, 3.15));
          this.glowLight(g, glow, 26, 13, 2.6, 5);
          break;
        }
        const wall = this.stone(0xd2bd9c), slate = this.flat(0x4d5358);
        g.add(this.box(7, 3, 5.4, wall));
        const gable = new THREE.Shape([new THREE.Vector2(-2.7, 0), new THREE.Vector2(2.7, 0), new THREE.Vector2(0, 2.3)]);
        const end = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 6.9, bevelEnabled: false }), wall);
        end.rotation.y = Math.PI / 2; end.position.set(-3.45, 3, 0); g.add(end);
        for (const s of [-1, 1]) {
          const roof = this.box(7.8, 0.22, 3.9, slate, 0, 4.12, s * 1.45); roof.rotation.x = s * 0.705; g.add(roof);
        }
        g.add(this.box(0.9, 2.2, 0.9, wall, 2.3, 5, 0), this.box(1.2, 2.1, 0.12, this.flat(wood), -0.8, 1.05, 2.74), this.box(0.9, 0.8, 0.12, this.flat(0x23282c), 1.7, 1.7, 2.74));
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
          for (const y of [5, 8.6]) g.add(this.box(0.5, 1.3, 0.4, this.flat(0x1c2023), 0, y, 3.2));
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
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 9), this.lit(0xff8a2a, 2.6)); f.position.y = 0.6; g.add(f); this.glowLight(g, 0xff9a3a, 14, 9, 1.1);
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

  private clear() {
    const free = (x: { dispose(): void } | null | undefined) => { if (x && !this.kept.has(x)) x.dispose(); };
    this.scene.traverse((o) => {
      if ((o as THREE.Light).isLight) { (o as THREE.PointLight).dispose(); return; }
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      free(m.geometry);
      for (const one of [m.material].flat() as THREE.MeshStandardMaterial[]) if (!this.kept.has(one)) { free(one.map); free(one.emissiveMap); one.dispose(); }
    });
    this.solid = []; this.skyline = [];
    this.scene.clear(); this.labelBox.replaceChildren(); this.labels = [];
  }

  async show(place: Place, mode: Mode, keepCamera = false) {
    const mine = ++this.turn;
    await this.ready;
    if (mine !== this.turn) return;
    this.clear();
    const night = mode === 'night', glow = GLOW[place.glow] ?? GLOW.amber, s = this.scene;
    const at = (x: number, z: number) => groundAt(place, x, z);
    const sky = night ? 0x111c26 : 0xe0c8a0;
    s.background = new THREE.Color(sky); s.fog = new THREE.Fog(sky, night ? 70 : 80, night ? 230 : 250);
    this.renderer.toneMappingExposure = night ? 1.5 : 1.25;
    s.add(new THREE.HemisphereLight(night ? 0x9db4c4 : 0xe4ecf2, night ? 0x39444c : 0x9a8a74, night ? 2.4 : 2.1));
    const sun = new THREE.DirectionalLight(night ? 0xb4cbd8 : 0xffd9a0, night ? 1.5 : 3.6);
    sun.position.set(-52, night ? 60 : 34, 30); sun.castShadow = true;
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
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: gt, color: night ? 0xb4c0c8 : 0xe6dcc6, roughness: night ? 0.5 : 0.95, metalness: 0 }));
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

    // Far off: a mountain and its ridge by day, the city by night.
    const far = seeded(place.name);
    if (night) for (let i = 0; i < 46; i++) {
      const a = (i / 46) * 6.28 + far() * 0.1, r = 74 + far() * 62, h = 16 + far() * 58, w = 9 + far() * 9;
      const b = this.box(w, h, w, this.windows(w, h, far, glow)); b.position.x = Math.cos(a) * r; b.position.z = Math.sin(a) * r;
      if (b.position.z < 40) { s.add(b); this.skyline.push(b); }
    } else for (let i = 0; i < 9; i++) {
      const big = i === 4, m = new THREE.Mesh(new THREE.ConeGeometry(big ? 74 : 34 + far() * 26, big ? 62 : 14 + far() * 16, 7, 3), new THREE.MeshStandardMaterial({ color: 0x8b8076, roughness: 1, flatShading: true }));
      m.position.set((i - 4) * 42, big ? 24 : 4, big ? -178 : -150 + far() * 20); m.rotation.y = far() * 6; s.add(m);
    }
    // Dry brush by day, off the road and out of the buildings.
    if (!night) for (let i = 0; i < 90; i++) {
      const x = (far() - 0.5) * 100, z = (far() - 0.5) * 100;
      if (place.landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < 8) || place.road.some((p) => Math.hypot(p.x - x, p.z - z) < 5)) continue;
      const b = this.part(far() < 0.6 ? 'Bush_1x1' : 'Grass', 0.5 + far() * 0.6, 0x8a5a38); b.position.set(x, at(x, z), z); b.rotation.y = far() * 6; s.add(b);
    }

    for (const l of place.landmarks) {
      const g = this.build(l, mode, glow);
      g.position.set(l.x, at(l.x, l.z), l.z); g.rotation.y = THREE.MathUtils.degToRad(l.turn); g.scale.setScalar(SCALE[l.size]);
      g.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      s.add(g);
      const box = new THREE.Box3().setFromObject(g), top = box.max.y;
      if (l.kind !== 'pond' && l.kind !== 'arena') this.solid.push({ o: g, box: box.expandByScalar(0.6) });
      if (['tower', 'cottage', 'arena', 'pond', 'arch', 'stall', 'statue'].includes(l.kind)) this.label(l.name, 'spot', new THREE.Vector3(l.x, Math.min(top + 1.2, 18), l.z));
    }
    for (const p of place.people) this.label(p.name, 'person', new THREE.Vector3(p.x, at(p.x, p.z) + 2, p.z));
    this.label('You arrive here', 'start', new THREE.Vector3(place.spawn.x, at(place.spawn.x, place.spawn.z) + 1.5, place.spawn.z));
    if (!keepCamera) { this.yaw = 0.32; this.pitch = 0.36; this.dist = 66; this.target.set(0, 2, 0); }
    this.dirty = true;
  }

  private label(textIn: string, kind: string, at: THREE.Vector3) {
    const el = document.createElement('span'); el.className = `tag ${kind}`; el.textContent = textIn;
    this.labelBox.append(el); this.labels.push({ el, at });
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
    this.yaw += yaw; this.pitch = Math.max(0.08, Math.min(1.45, this.pitch + pitch)); this.dist = Math.max(14, Math.min(110, this.dist * zoom)); this.dirty = true;
  }

  private draw() {
    this.dirty = false;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const f = Math.cos(this.pitch) * this.dist;
    this.camera.position.set(this.target.x + Math.sin(this.yaw) * f, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + Math.cos(this.yaw) * f);
    this.camera.lookAt(this.target);
    // Never look out from inside a building: hide what the camera is in, and the far city on its own side.
    for (const { o, box } of this.solid) o.visible = !box.containsPoint(this.camera.position);
    for (const t of this.skyline) t.visible = (t.position.x * Math.sin(this.yaw) + t.position.z * Math.cos(this.yaw)) / Math.hypot(t.position.x, t.position.z) < 0.35;
    this.renderer.render(this.scene, this.camera);
    // Labels: nearest first, and never on top of each other.
    const boxes: number[][] = [], v = new THREE.Vector3();
    for (const l of [...this.labels].sort((a, b) => a.at.distanceTo(this.camera.position) - b.at.distanceTo(this.camera.position))) {
      v.copy(l.at).project(this.camera);
      const x = (v.x + 1) * w / 2, y = (1 - v.y) * h / 2, lw = l.el.offsetWidth || 120, lh = l.el.offsetHeight || 30;
      const box = [x - lw / 2, y - lh, x + lw / 2, y];
      const hide = v.z > 1 || box[0] < 4 || box[2] > w - 4 || y < lh || y > h || boxes.some((b) => box[0] < b[2] + 4 && box[2] > b[0] - 4 && box[1] < b[3] + 4 && box[3] > b[1] - 4);
      l.el.style.visibility = hide ? 'hidden' : 'visible';
      if (!hide) { boxes.push(box); l.el.style.transform = `translate(${box[0]}px, ${box[1]}px)`; }
    }
  }
}
