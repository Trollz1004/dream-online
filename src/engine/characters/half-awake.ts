import * as THREE from 'three';

/**
 * "Half awake": the higher a dreamer climbs, the more of their coat stops being cloth and becomes
 * a window into the other world. At night dawn shows through it; by day the stars do.
 * The hem breaks into dust. Only the coat changes, so the hero under it always stays dressed.
 */

/** Materials that can open or crumble. Everything else on the hero stays solid. */
export const WAKING_PARTS = ['coat', 'seam', 'band', 'panel'];

/** How awake a dreamer looks, 0 to 1. Level 20 and 45 are the canon's two turning points. */
export function awakeningForLevel(level: number): number {
  if (level >= 45) return 1;
  if (level >= 20) return 0.42 + ((level - 20) / 25) * 0.23;
  return 0;
}

/** How much of its length an awakened coat loses to dust: long coats lose more, short ones keep theirs. */
export function crumbleFor(hem: number): number {
  return THREE.MathUtils.clamp(0.53 - hem, 0.17, 0.29);
}

const VERTEX_HEAD = /* glsl */ `
attribute float aCoat;
varying float vCoat;
varying vec3 vDreamBind;
varying vec3 vDreamWorld;
`;

const FRAGMENT_HEAD = /* glsl */ `
varying float vCoat;
varying vec3 vDreamBind;
varying vec3 vDreamWorld;
uniform float uAwake;
uniform float uNight;
uniform float uTime;
uniform float uGround;
uniform float uHem;
uniform float uCrumble;
uniform float uWrath;
float dreamHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float dreamNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(dreamHash(i), dreamHash(i + vec3(1,0,0)), f.x), mix(dreamHash(i + vec3(0,1,0)), dreamHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(dreamHash(i + vec3(0,0,1)), dreamHash(i + vec3(1,0,1)), f.x), mix(dreamHash(i + vec3(0,1,1)), dreamHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float dreamCloud(vec3 p) {
  return dreamNoise(p) * 0.55 + dreamNoise(p * 2.1 + 7.0) * 0.3 + dreamNoise(p * 4.3 + 3.0) * 0.15;
}
float dreamStars(vec3 d, float cells, float rare) {
  vec3 q = d * cells, i = floor(q);
  float h = dreamHash(i);
  vec3 c = vec3(dreamHash(i + 11.0), dreamHash(i + 23.0), dreamHash(i + 37.0)) * 0.6 + 0.2;
  float r = length(fract(q) - c);
  float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
  return step(rare, h) * (1.0 - smoothstep(0.0, 0.24, r)) * twinkle;
}
// the sky hangs far away, so it slides behind the coat like a view through a window
vec3 dreamSky() {
  vec3 d = normalize(vDreamWorld - cameraPosition);
  float up = clamp((vDreamWorld.y - uGround) / 1.5, 0.0, 1.0);
  float drift = uTime * 0.04;
  float cloud = dreamCloud(vec3(d.x * 7.0 + drift, d.y * 34.0, d.z * 7.0));
  // deep colours on purpose: the arena's exposure and glow lift them a long way
  vec3 dawn = mix(vec3(1.00, 0.20, 0.012), vec3(0.72, 0.10, 0.030), smoothstep(0.12, 0.42, up));
  dawn = mix(dawn, vec3(0.100, 0.050, 0.025), smoothstep(0.34, 0.54, up));
  // red never meets blue directly: that would make purple, so it burns down to brown first
  dawn = mix(dawn, vec3(0.010, 0.046, 0.085), smoothstep(0.52, 0.86, up));
  // Above the belt the sky is always deep dusk with cool cloud. Warm cloud there reads as bare skin.
  float chest = smoothstep(0.88, 1.02, vDreamBind.y);
  dawn = mix(dawn, mix(vec3(0.050, 0.055, 0.050), vec3(0.010, 0.046, 0.085), smoothstep(1.0, 1.3, vDreamBind.y)), chest);
  vec3 cloudColour = mix(vec3(1.15, 0.42, 0.075), vec3(0.040, 0.150, 0.230), chest);
  dawn = mix(dawn, cloudColour, smoothstep(0.50, 0.66, cloud) * 0.85 * (1.0 - 0.45 * up));
  dawn += vec3(1.0, 0.85, 0.6) * dreamStars(d, 110.0, 0.93) * smoothstep(0.62, 0.9, up);
  vec3 stars = mix(vec3(0.004, 0.012, 0.028), vec3(0.03, 0.10, 0.14), smoothstep(0.42, 0.72, cloud));
  stars += vec3(1.0, 0.92, 0.78) * (dreamStars(d, 95.0, 0.86) * 1.6 + dreamStars(d, 190.0, 0.80) * 0.7);
  vec3 sky = mix(stars, dawn, uNight);
  if (uWrath < 0.5) return sky;
  // the boss carries no dawn: black smoke with fire moving inside it
  float smoke = dreamCloud(vec3(d.x * 9.0, d.y * 14.0 - uTime * 0.10, d.z * 9.0));
  float vein = exp(-abs(smoke - 0.52) * 46.0);
  vec3 ember = mix(vec3(0.010, 0.002, 0.001), vec3(0.120, 0.008, 0.002), smoothstep(0.42, 0.74, smoke));
  return ember + vec3(1.0, 0.085, 0.012) * vein * (1.15 - 0.75 * up);
}
// 0 at the hem and fingertips, 1 at the heart: the order in which the coat wakes
float dreamOrder() {
  float arm = smoothstep(0.20, 0.26, abs(vDreamBind.x)) * step(1.15, vDreamBind.y);
  float body = (vDreamBind.y - 0.40) / 1.10;
  float sleeve = 1.05 - (abs(vDreamBind.x) - 0.20) * 1.1;
  return clamp(mix(body, sleeve, arm), 0.0, 1.0);
}
float dreamGrain() {
  return dreamNoise(vDreamBind * 17.0) * 0.65 + dreamNoise(vDreamBind * 46.0 + vec3(0.0, -uTime * 0.25, 0.0)) * 0.35 - 0.5;
}
// how far this point is from having crumbled; below zero it is gone
float dreamLeft() {
  float edge = smoothstep(0.0, 1.0, uAwake) * uCrumble;
  return (vDreamBind.y - uHem) - edge + dreamGrain() * 0.26 * smoothstep(0.0, 0.3, uAwake) + (1.0 - smoothstep(0.2, 0.5, vCoat)) * 9.0;
}
`;

export interface AwakeUniforms {
  uAwake: { value: number };
  uNight: { value: number };
  uTime: { value: number };
  uGround: { value: number };
  /** Bind-pose height of the coat's lowest point, and how much it loses when awake. */
  uHem: { value: number };
  uCrumble: { value: number };
  /** 1 for the boss: fire in smoke instead of the other world's sky. */
  uWrath: { value: number };
}

/** Cloth shows the other world; thread and trim stay, and only crumble at the hem. */
function wake(material: THREE.Material, uniforms: AwakeUniforms, cloth: boolean): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDreamBind = position;\nvCoat = aCoat;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvDreamWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat dreamRest = dreamLeft();\nif (uAwake > 0.01 && dreamRest < 0.0) discard;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        ${cloth ? `
        float dreamFront = uAwake * 1.25 - 0.12 - dreamOrder() + dreamGrain() * 0.16;
        float dreamOpen = smoothstep(0.0, 0.05, dreamFront) * step(0.01, uAwake);
        float dreamFace = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float dreamRim = pow(1.0 - dreamFace, 3.0);
        outgoingLight = mix(outgoingLight, dreamSky() * (0.55 + 0.5 * dreamFace) + mix(vec3(1.0, 0.62, 0.25), vec3(1.0, 0.10, 0.02), uWrath) * dreamRim * 0.12, dreamOpen);
        outgoingLight += mix(vec3(1.0, 0.66, 0.25), vec3(1.0, 0.12, 0.02), uWrath) * 0.8 * exp(-abs(dreamFront) * 60.0) * step(0.01, uAwake);` : ''}
        outgoingLight += mix(vec3(1.0, 0.70, 0.32), vec3(1.0, 0.14, 0.03), uWrath) * 0.9 * exp(-dreamRest * 70.0) * smoothstep(0.02, 0.2, uAwake);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `half-awake-${cloth}`;
  material.needsUpdate = true;
}

/** Marks which points hang from the coat's own bones, so boots and cuffs never crumble. */
function markCoat(mesh: THREE.SkinnedMesh): void {
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const coat = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 4; k++) {
      if (mesh.skeleton.bones[skinIndex.getComponent(i, k)]?.name.startsWith('coat_')) coat[i] += skinWeight.getComponent(i, k);
    }
  }
  mesh.geometry.setAttribute('aCoat', new THREE.BufferAttribute(coat, 1));
}

const MOTES = 420;

/** Dust that leaves the real, moving edge of the coat. */
class Motes {
  readonly points: THREE.Points;
  private readonly sources: { mesh: THREE.SkinnedMesh; index: number; order: number }[] = [];
  private readonly velocity = new Float32Array(MOTES * 3);
  private readonly life = new Float32Array(MOTES);
  private readonly span = new Float32Array(MOTES).fill(1);
  private readonly at = new THREE.Vector3();
  private next = 0;
  private owed = 0;

  constructor(cloth: THREE.SkinnedMesh[]) {
    for (const mesh of cloth) {
      const position = mesh.geometry.attributes.position;
      for (let i = 0; i < position.count; i += 2) {
        const y = position.getY(i);
        if (y < 0.86 && Math.abs(position.getX(i)) < 0.5) this.sources.push({ mesh, index: i, order: y });
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    geometry.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(MOTES), 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aLife; varying float vLife;
        void main() {
          vLife = aLife;
          vec4 p = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = aLife <= 0.0 ? 0.0 : clamp((10.0 + 34.0 * fract(aLife * 91.7 + position.x)) * sqrt(aLife) / -p.z, 1.5, 22.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vLife;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-r * r * 6.0) * smoothstep(0.0, 0.25, vLife);
          gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.92, 0.75), vLife) * 1.5, a);
        }`,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false; // positions are already in the world
  }

  step(dt: number, awake: number, wind: THREE.Vector3, edge: number): void {
    const position = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const life = this.points.geometry.attributes.aLife as THREE.BufferAttribute;
    this.owed = Math.min(40, this.owed + dt * 260 * awake * awake);
    while (this.owed >= 1 && this.sources.length) {
      this.owed--;
      const source = this.sources[(Math.random() * this.sources.length) | 0];
      if (Math.abs(source.order - edge) > 0.14) continue;
      const i = this.next;
      this.next = (i + 1) % MOTES;
      source.mesh.getVertexPosition(source.index, this.at).applyMatrix4(source.mesh.matrixWorld);
      position.setXYZ(i, this.at.x, this.at.y, this.at.z);
      this.velocity.set([(Math.random() - 0.5) * 0.3, 0.05 + Math.random() * 0.35, (Math.random() - 0.5) * 0.3], i * 3);
      this.span[i] = 0.9 + Math.random() * 1.5;
      this.life[i] = 1;
    }
    for (let i = 0; i < MOTES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] = Math.max(0, this.life[i] - dt / this.span[i]);
      this.velocity[i * 3] += wind.x * dt * 0.05;
      this.velocity[i * 3 + 2] += wind.z * dt * 0.05;
      position.setXYZ(
        i,
        position.getX(i) + this.velocity[i * 3] * dt,
        position.getY(i) + this.velocity[i * 3 + 1] * dt,
        position.getZ(i) + this.velocity[i * 3 + 2] * dt,
      );
      life.setX(i, this.life[i]);
    }
    position.needsUpdate = true;
    life.needsUpdate = true;
    this.points.geometry.setDrawRange(0, awake > 0.05 ? MOTES : 0); // `visible` belongs to whoever shows the hero
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

export class HalfAwake {
  readonly uniforms: AwakeUniforms = { uAwake: { value: 0 }, uNight: { value: 0 }, uTime: { value: 0 }, uGround: { value: 0 }, uHem: { value: 0.36 }, uCrumble: { value: 0.17 }, uWrath: { value: 0 } };
  /** Add this to the scene itself, not to the hero: dust stays behind when she runs. */
  readonly dust: THREE.Points;
  private readonly motes: Motes;
  private readonly shadows: THREE.Material[] = [];
  private target = 0;

  constructor(root: THREE.Object3D) {
    const cloth: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (material.name === 'coat') cloth.push(mesh);
      if (!WAKING_PARTS.includes(material.name)) return;
      markCoat(mesh);
      wake(material, this.uniforms, material.name === 'coat');
      // the shadow crumbles with the cloth; each mesh has its own, because the renderer copies the cloth's cut-outs into it
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial();
      mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial();
      for (const shadow of [mesh.customDepthMaterial, mesh.customDistanceMaterial]) {
        wake(shadow, this.uniforms, false);
        this.shadows.push(shadow);
      }
    });
    let hem = Infinity;
    for (const mesh of cloth) {
      const { position, aCoat } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) if (aCoat.getX(i) > 0.5) hem = Math.min(hem, position.getY(i));
    }
    if (Number.isFinite(hem)) {
      this.uniforms.uHem.value = hem;
      this.uniforms.uCrumble.value = crumbleFor(hem);
    }
    this.motes = new Motes(cloth);
    this.dust = this.motes.points;
  }

  get awake(): number {
    return this.target;
  }

  set(awake: number, instantly = false): void {
    this.target = THREE.MathUtils.clamp(awake, 0, 1);
    if (instantly) this.uniforms.uAwake.value = this.target;
  }

  step(dt: number, night: number, ground: number, wind: THREE.Vector3): void {
    const u = this.uniforms;
    u.uTime.value += dt;
    u.uNight.value = night;
    u.uGround.value = ground;
    const gap = this.target - u.uAwake.value;
    u.uAwake.value += Math.sign(gap) * Math.min(Math.abs(gap), dt * 0.35);
    const edge = u.uHem.value + 0.04 + THREE.MathUtils.smoothstep(u.uAwake.value, 0, 1) * u.uCrumble.value;
    this.motes.step(dt, u.uAwake.value, wind, edge);
  }

  dispose(): void {
    this.motes.dispose();
    for (const shadow of this.shadows) shadow.dispose();
  }
}

/**
 * The Mage's orb: a glass ball that holds the other world, small, in two gold rings.
 * It hangs by the right shoulder. (Sup@ keeps the left one.)
 */
export class DreamOrb {
  readonly root = new THREE.Group();
  private readonly rings: THREE.Mesh[] = [];
  private readonly glass: THREE.ShaderMaterial;
  private time = 0;

  constructor(uniforms: AwakeUniforms) {
    this.glass = new THREE.ShaderMaterial({
      uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
      vertexShader: /* glsl */ `
        varying float vCoat; varying vec3 vDreamBind; varying vec3 vDreamWorld; varying vec3 vSide; varying vec3 vEye;
        uniform float uGround;
        void main() {
          vCoat = 1.0;
          vDreamBind = position;
          // the whole sky fits in the ball: its foot is the horizon, its top is the night
          vDreamWorld = (modelMatrix * vec4(position * 5.0, 1.0)).xyz;
          vDreamWorld.y = uGround + 0.75 + position.y * 9.0;
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          vSide = normalize(normalMatrix * normal);
          vEye = -eye.xyz;
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `${FRAGMENT_HEAD}
        varying vec3 vSide; varying vec3 vEye;
        void main() {
          float face = clamp(dot(normalize(vEye), normalize(vSide)), 0.0, 1.0);
          float rim = pow(1.0 - face, 2.5);
          gl_FragColor = vec4(dreamSky() * 1.15 + vec3(1.0, 0.75, 0.42) * rim * 0.55, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.root.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 32, 20), this.glass));
    const gold = new THREE.MeshStandardMaterial({ color: 0xd0a257, metalness: 1, roughness: 0.3 });
    for (const size of [0.115, 0.135]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(size, 0.0035, 8, 64), gold);
      this.rings.push(ring);
      this.root.add(ring);
    }
  }

  step(dt: number): void {
    this.time += dt;
    this.root.position.set(-0.42, 1.62 + Math.sin(this.time * 1.3) * 0.025, 0.1);
    this.rings[0].rotation.set(1.25 + Math.sin(this.time * 0.5) * 0.25, this.time * 0.7, 0);
    this.rings[1].rotation.set(0.5, -this.time * 0.45, 1.1 + Math.cos(this.time * 0.4) * 0.25);
  }

  dispose(): void {
    for (const o of this.root.children as THREE.Mesh[]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  }
}
