import * as THREE from 'three';

/**
 * Where the blow will land: a thick burning ring that fills from the middle. When it is full, he strikes.
 * The shape alone tells the story, so it never depends on telling two colours apart, and the bright edge runs
 * between two dark lines, so it reads on pale sand by day as well as on wet stone by night.
 */
export class GroundMarkView {
  readonly root = new THREE.Group();
  private readonly uniforms = { uFill: { value: 0 }, uBlast: { value: 1 }, uTime: { value: 0 } };
  private readonly parts: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];

  /** `isClose`: the camera stands close behind the hero, so the fire stays low and burns only behind the fighters. */
  constructor(radius: number, isClose = false) {
    const material = (vertexShader: string, fragmentShader: string) =>
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    const noise = `
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }`;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 72),
      material(
        `varying vec2 vP; void main() { vP = position.xy / ${radius.toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        `varying vec2 vP; uniform float uFill, uBlast, uTime; ${noise}
        void main() {
          float r = length(vP);
          float n = noise(vP * 6.0 + vec2(0.0, uTime * 1.4));
          float soft = fwidth(r);
          float edge = smoothstep(0.80 - soft, 0.80 + soft, r) * (1.0 - smoothstep(1.0 - 2.0 * soft, 1.0, r));
          float ring = smoothstep(0.855 - soft, 0.855 + soft, r) * (1.0 - smoothstep(0.945 - soft, 0.945 + soft, r));
          float inside = 1.0 - smoothstep(uFill * 0.9 - 0.03, uFill * 0.9 + 0.01, r + (n - 0.5) * 0.06);
          vec3 ember = mix(vec3(0.62, 0.05, 0.0), vec3(1.0, 0.36, 0.03), n);
          vec3 color = mix(mix(ember, vec3(0.012, 0.008, 0.006), edge), vec3(1.0, 0.66, 0.18), ring);
          float marked = max(edge * 0.97, max(inside * 0.62, 0.2 * (1.0 - step(1.0, r))));
          float scorched = (1.0 - smoothstep(0.55, 1.0, r + (n - 0.5) * 0.3)) * (1.0 - uBlast);
          gl_FragColor = uBlast < 1.0 ? vec4(ember * (1.0 - uBlast), scorched) : vec4(color, marked);
        }`
      )
    );
    disc.rotation.x = -Math.PI / 2;
    const height = isClose ? 1.5 : 3.4;
    const fire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.02, radius * 0.86, height, 56, 1, true),
      material(
        `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        `varying vec2 vUv; uniform float uBlast, uTime; ${noise}
        void main() {
          float a = vUv.x * 6.28318;
          float n = noise(vec2(cos(a), sin(a)) * 4.0 + vec2(0.0, vUv.y * 3.0 - uTime * 7.0)) * 0.6
                  + noise(vec2(cos(a), sin(a)) * 9.0 + vec2(3.0, vUv.y * 6.0 - uTime * 11.0)) * 0.4;
          float top = (1.0 - uBlast) * 1.15;
          float flame = smoothstep(vUv.y, vUv.y + 0.22, top * (0.35 + n));
          vec3 color = mix(vec3(1.0, 0.72, 0.26), vec3(0.85, 0.10, 0.0), smoothstep(0.0, 0.7, vUv.y + (1.0 - n) * 0.3));
          gl_FragColor = vec4(color, flame * (1.0 - uBlast) * 0.85);
        }`
      )
    );
    if (isClose) fire.material.side = THREE.BackSide;
    fire.position.y = height / 2;
    this.parts = [disc, fire];
    this.root.add(disc, fire);
    this.root.visible = false;
  }

  /** The ring shows at this spot. `fill` runs from 0 to 1 as the blow comes closer. */
  show(x: number, y: number, z: number, fill: number): void {
    this.root.position.set(x, y, z);
    this.root.visible = true;
    this.parts[1].visible = false;
    this.uniforms.uFill.value = fill;
    this.uniforms.uBlast.value = 1;
  }

  /** The blow lands: fire stands up in the ring and dies down. */
  blast(): void {
    this.parts[1].visible = true;
    this.uniforms.uBlast.value = 0;
  }

  /** Ring and fire both drawn once while the game still loads, so the first real blow has nothing left to build. */
  rehearse(): void {
    this.show(0, 0.31, 0, 0.5);
    this.parts[1].visible = true;
  }

  hide(): void {
    this.root.visible = false;
    this.uniforms.uBlast.value = 1;
  }

  step(dt: number): void {
    this.uniforms.uTime.value += dt;
    if (!this.parts[1].visible || !this.root.visible) return;
    this.uniforms.uBlast.value = Math.min(0.999, this.uniforms.uBlast.value + dt / 0.75);
    if (this.uniforms.uBlast.value >= 0.999) this.hide();
  }

  dispose(): void {
    for (const part of this.parts) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}
