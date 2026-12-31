import * as THREE from 'three';

/**
 * One place, dreamed twice (docs/gdd/08): the same ruin under a low golden sun in the old world by day,
 * and in the middle of a lit city by night. `night` runs from 0 to 1, and the towers rise as it does.
 * The number of lights never changes, so nothing is recompiled when the world turns.
 */
export interface WorldLook {
  sun: THREE.Vector3; // where the shadow-casting light comes from
  sunColor: number;
  sunPower: number;
  fillSky: number;
  fillGround: number;
  fillPower: number;
  rimColor: number;
  rimPower: number;
  envPower: number;
  fog: number;
  fogDensity: number;
  floor: number;
  floorRoughness: number;
  land: number;
  torch: number;
}

/** Low gold sun, long cool-grey shadows, mist over dry country. */
export const DAY: WorldLook = {
  sun: new THREE.Vector3(-20, 15, 9),
  sunColor: 0xffd7a3,
  sunPower: 6.4,
  fillSky: 0x86a9c4,
  fillGround: 0x4a3b2a,
  fillPower: 0.95,
  rimColor: 0xffb873,
  rimPower: 0.9,
  envPower: 0.22,
  fog: 0xb99a72,
  fogDensity: 0.011,
  floor: 0xa39d92,
  floorRoughness: 0.86,
  land: 0xa58a62,
  torch: 0.8,
};

/** Floodlight from high on the right, a dark sky, wet stone that holds the city's light. */
export const NIGHT: WorldLook = {
  sun: new THREE.Vector3(15, 21, 11),
  sunColor: 0xcfe4ee,
  sunPower: 5.4,
  fillSky: 0x35505e,
  fillGround: 0x1c1712,
  fillPower: 0.6,
  rimColor: 0x4fc3cf,
  rimPower: 0.55,
  envPower: 0.8,
  fog: 0x0d161b,
  fogDensity: 0.013,
  floor: 0x78828a,
  floorRoughness: 0.42,
  land: 0x3b4144,
  torch: 5.5,
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const SKY = /* glsl */ `
  uniform float uNight;
  uniform vec3 uSun;
  vec3 dreamSky(vec3 d) {
    float up = max(d.y, 0.0);
    float sun = max(dot(d, uSun), 0.0);
    vec3 day = mix(vec3(0.86, 0.58, 0.32), vec3(0.20, 0.33, 0.42), pow(up, 0.5));
    day += vec3(1.0, 0.66, 0.32) * pow(sun, 10.0) * 0.45 + vec3(1.0, 0.86, 0.6) * pow(sun, 420.0) * 4.0;
    vec3 night = mix(vec3(0.085, 0.115, 0.115), vec3(0.008, 0.017, 0.026), pow(up, 0.42));
    night += vec3(0.16, 0.085, 0.03) * exp(-up * 9.0); // the city's glow on the haze
    return mix(day, night, uNight);
  }
`;

const DIRECTION_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** Lit windows and a few signs, drawn from each tower's own size, so no picture has to load. */
const TOWER_VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uNight;
  varying vec3 vCell; flat varying vec3 vN; flat varying vec4 vSeed; varying float vDepth; varying vec3 vSize; varying vec3 vUnit;
  void main() {
    vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vec3 p = position; // the box stands on y = 0
    vUnit = p; vSize = size; vCell = p * size; vN = normal; vSeed = aSeed;
    float rise = smoothstep(aSeed.w * 0.45, aSeed.w * 0.45 + 0.55, uNight);
    p.y *= rise;
    vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const TOWER_FRAGMENT = /* glsl */ `
  uniform float uNight; uniform vec3 uFog; uniform float uFogDensity;
  varying vec3 vCell; flat varying vec3 vN; flat varying vec4 vSeed; varying float vDepth; varying vec3 vSize; varying vec3 vUnit;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
  void main() {
    vec3 col = vec3(0.016, 0.022, 0.026) * (0.8 + 0.5 * step(0.5, abs(vN.x)));
    if (abs(vN.y) < 0.5) {
      float along = abs(vN.x) > 0.5 ? vCell.z : vCell.x;
      float wide = abs(vN.x) > 0.5 ? vSize.z : vSize.x;
      float big = vSize.y > 30.0 ? 1.45 : 1.0; // far towers get larger panes, or they shimmer
      vec2 grid = vec2(along / (0.95 * big) + 0.5, vCell.y / (1.5 * big));
      vec2 cell = floor(grid); vec2 f = fract(grid);
      float px = fwidth(grid.x) + fwidth(grid.y);
      float pane = smoothstep(0.14, 0.14 + px, f.x) * smoothstep(0.14, 0.14 + px, 1.0 - f.x)
                 * smoothstep(0.24, 0.24 + px, f.y) * smoothstep(0.16, 0.16 + px, 1.0 - f.y);
      float who = hash(cell + vSeed.xy * 97.0 + vN.xz * 13.0);
      float floorLit = hash(vec2(cell.y, vSeed.x * 31.0));
      float on = step(floorLit > 0.85 ? 0.3 : 0.74, who);
      vec3 warm = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.82, 0.55), hash(cell + 3.1));
      vec3 cool = vec3(0.42, 0.86, 0.90);
      vec3 light = mix(warm, cool, step(0.74, hash(cell.yy + vSeed.zz * 7.0)));
      col += light * pane * on * (0.25 + 0.75 * hash(cell + 9.7)) * 0.7;
      // one tower in four wears a sign: a tall bar of amber, sea green or red
      if (vSeed.z > 0.72) {
        float at = (vSeed.x - 0.5) * wide * 0.6;
        float bar = (1.0 - smoothstep(0.30, 0.42, abs(along - at))) * step(0.22, vUnit.y) * step(vUnit.y, 0.80);
        vec3 sign = vSeed.y < 0.4 ? vec3(1.0, 0.50, 0.10) : vSeed.y < 0.8 ? vec3(0.10, 0.88, 0.80) : vec3(1.0, 0.13, 0.07);
        col = mix(col, sign * 1.7, bar);
      }
    }
    float haze = 1.0 - exp(-pow(vDepth * uFogDensity, 2.0));
    gl_FragColor = vec4(mix(col, uFog, haze * 0.85), 1.0);
  }
`;

/** The same towers every time, so the place can be learned. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const TOWER_COUNT = 170;
/** No tower stands nearer the middle than this: the camera never goes there. */
export const CITY_EDGE = 25;

export function buildTowers(uniforms: Record<string, THREE.IUniform>): THREE.InstancedMesh {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const seeds = new Float32Array(TOWER_COUNT * 4);
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: TOWER_VERTEX, fragmentShader: TOWER_FRAGMENT });
  const towers = new THREE.InstancedMesh(box, material, TOWER_COUNT);
  const random = seeded(20261112);
  const place = new THREE.Object3D();
  for (let i = 0; i < TOWER_COUNT; i++) {
    const ring = i < 34 ? 0 : i < 90 ? 1 : 2; // low shops close in, then blocks, then the tall wall of the city
    const inRing = ring === 0 ? i / 34 : ring === 1 ? (i - 34) / 56 : (i - 90) / 80;
    const angle = (inRing + (random() - 0.5) * 0.012) * Math.PI * 2;
    const distance = [31, 47, 70][ring] + random() * [4, 9, 20][ring];
    const width = [4.2, 5.5, 8][ring] + random() * [1.6, 3, 5][ring];
    place.position.set(Math.sin(angle) * distance, -0.6, Math.cos(angle) * distance - 1.5);
    place.rotation.y = angle;
    place.scale.set(width, [5, 14, 30][ring] + random() * [6, 16, 38][ring], width * 0.8);
    place.updateMatrix();
    towers.setMatrixAt(i, place.matrix);
    seeds.set([random(), random(), random(), random()], i * 4);
  }
  box.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  towers.frustumCulled = false;
  return towers;
}

/** The single mountain on the day's horizon. It sinks into the dark as the city comes. */
function buildMountain(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const cone = new THREE.ConeGeometry(74, 46, 72, 22, true);
  const at = cone.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const y = at.getY(i);
    const z = at.getZ(i);
    const angle = Math.atan2(z, x);
    const low = 1 - (y + 23) / 46;
    const ridge = 1 + low * (0.16 * Math.sin(angle * 5 + 1.3) + 0.09 * Math.sin(angle * 11 + y * 0.16) + 0.05 * Math.sin(angle * 23));
    at.setXYZ(i, x * ridge, y + Math.sin(angle * 7 + y * 0.3) * 0.9, z * ridge);
  }
  cone.computeVertexNormals();
  const lit = new Float32Array(at.count * 3);
  const sun = DAY.sun.clone().normalize();
  const n = new THREE.Vector3();
  const shade = new THREE.Color(0x9c8d78);
  const gold = new THREE.Color(0xd9ab72);
  for (let i = 0; i < at.count; i++) {
    n.fromBufferAttribute(cone.attributes.normal, i);
    const c = shade.clone().lerp(gold, THREE.MathUtils.clamp(n.dot(sun) * 1.1 + 0.15, 0, 1));
    lit.set([c.r, c.g, c.b], i * 3);
  }
  cone.setAttribute('color', new THREE.BufferAttribute(lit, 3));
  const mountain = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true }));
  mountain.position.set(-34, 14, -128);
  return mountain;
}

export interface WorldParts {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  /** The paving and the loose slabs on it: both get wet. */
  floors: THREE.MeshStandardMaterial[];
  land: THREE.MeshStandardMaterial;
  torches: THREE.PointLight[];
}

export class TwoWorlds {
  /** 0 is day, 1 is night. */
  night: number;
  private target: number;
  private readonly key = new THREE.DirectionalLight();
  private readonly fill = new THREE.HemisphereLight();
  private readonly rim = new THREE.DirectionalLight();
  private readonly fog = new THREE.FogExp2(0, 0.01);
  private readonly uniforms = {
    uNight: { value: 0 },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uFog: { value: this.fog.color },
    uFogDensity: { value: 0.01 },
  };
  private readonly towers = buildTowers(this.uniforms);
  private readonly mountain = buildMountain();
  private readonly skies: THREE.WebGLRenderTarget[] = [];
  private readonly parts: WorldParts;

  constructor(parts: WorldParts, startsAtNight: boolean) {
    this.parts = parts;
    const { scene } = parts;
    this.night = this.target = startsAtNight ? 1 : 0;

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(180, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: DIRECTION_VERTEX,
        fragmentShader: `varying vec3 vDir; ${SKY} void main() { gl_FragColor = vec4(dreamSky(normalize(vDir)), 1.0); }`,
      })
    );
    sky.renderOrder = -1;

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    const box = this.key.shadow.camera;
    box.left = box.bottom = -17;
    box.right = box.top = 17;
    box.near = 1;
    box.far = 60;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 2.2;
    this.rim.position.set(-14, 11, -18);

    scene.fog = this.fog;
    scene.add(sky, this.key, this.fill, this.rim, this.towers, this.mountain);
    this.photographSkies(sky);
    this.apply();
  }

  /** What shiny things reflect: each world's own sky, and at night the city standing under it. */
  private photographSkies(sky: THREE.Mesh) {
    const { scene, renderer } = this.parts;
    const maker = new THREE.PMREMGenerator(renderer);
    const stage = new THREE.Scene();
    stage.add(sky, this.towers);
    for (const night of [0, 1]) {
      this.uniforms.uNight.value = night;
      this.uniforms.uSun.value.copy(night ? NIGHT.sun : DAY.sun).normalize();
      this.uniforms.uFogDensity.value = night ? 0.004 : 1;
      this.fog.color.set(night ? NIGHT.fog : DAY.fog);
      this.towers.visible = night === 1;
      this.skies.push(maker.fromScene(stage, 0.012, 0.1, 200));
    }
    scene.add(sky, this.towers);
    maker.dispose();
  }

  /** Both worlds stand at once for one picture, drawn while the game still loads: turning the dream then builds nothing. */
  rehearse(draw: () => void) {
    this.towers.visible = this.mountain.visible = true;
    draw();
    this.apply();
  }

  /** Light shadows are a quarter of the picture, for weaker graphics cards. */
  setShadowDetail(isLight: boolean) {
    const { shadow } = this.key;
    shadow.mapSize.setScalar(isLight ? 1024 : 2048);
    shadow.map?.dispose();
    shadow.map = null;
  }

  setNight(isNight: boolean) {
    this.target = isNight ? 1 : 0;
  }

  /** Turns the world over about two seconds. */
  update(dt: number) {
    if (this.night === this.target) return;
    const step = dt / 2.2;
    this.night = this.target > this.night ? Math.min(1, this.night + step) : Math.max(0, this.night - step);
    this.apply();
  }

  private apply() {
    const t = this.night * this.night * (3 - 2 * this.night);
    const { scene, floors, land, torches } = this.parts;
    const color = (into: THREE.Color, a: number, b: number) => into.set(a).lerp(new THREE.Color(b), t);

    this.key.position.lerpVectors(DAY.sun, NIGHT.sun, t);
    color(this.key.color, DAY.sunColor, NIGHT.sunColor);
    this.key.intensity = mix(DAY.sunPower, NIGHT.sunPower, t);
    color(this.fill.color, DAY.fillSky, NIGHT.fillSky);
    color(this.fill.groundColor, DAY.fillGround, NIGHT.fillGround);
    this.fill.intensity = mix(DAY.fillPower, NIGHT.fillPower, t);
    color(this.rim.color, DAY.rimColor, NIGHT.rimColor);
    this.rim.intensity = mix(DAY.rimPower, NIGHT.rimPower, t);
    color(this.fog.color, DAY.fog, NIGHT.fog);
    this.fog.density = this.uniforms.uFogDensity.value = mix(DAY.fogDensity, NIGHT.fogDensity, t);
    floors.forEach((floor, i) => {
      color(floor.color, DAY.floor, NIGHT.floor).multiplyScalar(i ? 0.8 : 1);
      floor.roughness = mix(DAY.floorRoughness, NIGHT.floorRoughness, t);
    });
    color(land.color, DAY.land, NIGHT.land);
    for (const torch of torches) torch.intensity = mix(DAY.torch, NIGHT.torch, t);

    // the reflections change over in the middle, where both are dimmed
    scene.environment = this.skies[t < 0.5 ? 0 : 1].texture;
    scene.environmentIntensity = (t < 0.5 ? DAY : NIGHT).envPower * (0.35 + 0.65 * Math.abs(t * 2 - 1));

    this.uniforms.uNight.value = t;
    this.uniforms.uSun.value.copy(this.key.position).normalize();
    this.towers.visible = t > 0;
    this.mountain.visible = t < 1;
    this.mountain.material.opacity = 1 - t;
  }

  dispose() {
    for (const sky of this.skies) sky.dispose();
    this.key.dispose();
  }
}
