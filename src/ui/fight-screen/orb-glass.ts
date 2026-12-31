/**
 * The two living orbs. Vitality is molten light. Resolve is a window into the other world: a sunrise
 * while the arena is dreamed by night, a field of stars while it is dreamed by day.
 * One small off-screen canvas paints both, so the page needs a single extra graphics context.
 */
export interface OrbState {
  /** From 0 to 1. */
  vitality: number;
  resolve: number;
  isNight: boolean;
}

const SIZE = 288;
const FRAME = 1 / 30;

const FRAGMENT = `precision highp float;
uniform vec4 uLevel; // vitality, resolve, and how far each surface is stirred
uniform float uTime, uNight;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0.0, w = 0.5; for (int i = 0; i < 5; i++) { a += w * noise(p); p = p * 2.03 + 7.1; w *= 0.5; } return a; }
vec3 molten(vec2 q) {
  vec2 drift = vec2(fbm(q * 2.0 + uTime * 0.11), fbm(q * 2.0 - uTime * 0.09 + 4.0));
  float heat = fbm(q * 2.6 + drift * 2.2 + vec2(0.0, -uTime * 0.16));
  vec3 c = mix(vec3(0.16, 0.006, 0.004), vec3(0.72, 0.045, 0.02), smoothstep(0.25, 0.55, heat));
  c = mix(c, vec3(1.0, 0.30, 0.10), smoothstep(0.52, 0.72, heat));
  return c + vec3(1.0, 0.62, 0.30) * pow(max(0.0, heat - 0.60) * 3.0, 2.0);
}
vec3 sunrise(vec2 q) {
  float h = q.y + 0.18;
  vec3 c = mix(vec3(0.98, 0.52, 0.14), vec3(0.42, 0.13, 0.05), smoothstep(0.0, 1.1, h));
  float cloud = fbm(vec2(q.x * 1.6 + uTime * 0.05, h * 6.0));
  c = mix(c, vec3(1.0, 0.74, 0.34), smoothstep(0.48, 0.75, cloud) * smoothstep(-0.05, 0.2, h) * 0.8);
  float d = length(q - vec2(0.0, -0.10));
  c += vec3(1.0, 0.80, 0.45) * ((1.0 - smoothstep(0.17, 0.22, d)) + 0.35 * exp(-d * 3.2));
  float land = 0.05 * noise(vec2(q.x * 5.0, 2.0)) + 0.03 * noise(vec2(q.x * 13.0, 5.0));
  return mix(c, vec3(0.20, 0.075, 0.02) + vec3(0.5, 0.2, 0.05) * exp(-abs(q.x) * 4.0) * step(-0.9, h), 1.0 - smoothstep(-0.01, 0.01, h - land));
}
vec3 stars(vec2 q) {
  float milk = fbm(q * 2.2 + vec2(uTime * 0.03, 0.0)) * exp(-pow(dot(q, vec2(0.7, -0.7)) * 2.4, 2.0));
  vec3 c = mix(vec3(0.006, 0.030, 0.075), vec3(0.03, 0.17, 0.27), fbm(q * 1.7 + 3.0)) + vec3(0.10, 0.36, 0.46) * milk;
  for (int i = 0; i < 3; i++) {
    float s = 6.0 + 5.0 * float(i); vec2 g = q * s + vec2(uTime * 0.06, 9.0 * float(i)), k = floor(g);
    float r = hash(k + 3.0); vec2 at = vec2(hash(k), hash(k + 8.0)) * 0.6 + 0.2;
    c += vec3(0.85, 0.95, 1.0) * step(0.62, r) * (1.0 - smoothstep(0.02, 0.13, length(fract(g) - at))) * (0.65 + 0.35 * sin(uTime * 1.3 + r * 40.0));
  }
  return c;
}
void main() {
  bool isRight = gl_FragCoord.x > ${SIZE}.0;
  vec2 p = (vec2(mod(gl_FragCoord.x, ${SIZE}.0), gl_FragCoord.y) / ${SIZE}.0) * 2.0 - 1.0;
  float r = length(p);
  float z = sqrt(max(0.0, 1.0 - r * r));
  vec2 q = p * (0.62 + 0.38 * r * r) ; // the glass bends what is behind it
  float level = (isRight ? uLevel.y : uLevel.x) * 1.9 - 0.95;
  float stir = 0.012 + (isRight ? uLevel.w : uLevel.z) * 0.11;
  float wave = sin(p.x * 5.0 + uTime * 2.1) * stir + sin(p.x * 9.0 - uTime * 2.9) * stir * 0.5;
  float under = level + wave - p.y;
  float wet = smoothstep(-0.012, 0.012, under);
  vec3 full = isRight ? mix(stars(q), sunrise(q), uNight) : molten(q);
  vec3 lip = isRight ? mix(vec3(0.55, 0.90, 1.0), vec3(1.0, 0.86, 0.50), uNight) : vec3(1.0, 0.50, 0.24);
  vec3 c = mix(vec3(0.020, 0.017, 0.016) + 0.025 * fbm(q * 3.0), full * (0.55 + 0.6 * z), wet);
  c += lip * exp(-abs(under) * 26.0) * 0.75 * step(-0.94, level) * step(level, 0.94);
  c *= 0.30 + 0.70 * smoothstep(0.0, 0.55, z);
  float shine = 1.0 - smoothstep(0.0, 0.30, length((p - vec2(-0.34, 0.50)) * vec2(0.75, 1.35)));
  float bow = smoothstep(0.80, 0.90, r) * (1.0 - smoothstep(0.92, 0.985, r));
  c += vec3(1.0, 0.94, 0.86) * (shine * 0.42 + bow * smoothstep(0.1, 0.9, dot(p, vec2(-0.6, 0.8))) * 0.55);
  c += vec3(1.0, 0.34, 0.16) * bow * smoothstep(0.35, 0.95, dot(p, vec2(0.5, -0.85))) * 0.35;
  float a = 1.0 - smoothstep(0.975, 1.0, r);
  gl_FragColor = vec4(c * a, a);
}`;

export class OrbGlass {
  private readonly canvas = document.createElement('canvas');
  private readonly gl: WebGLRenderingContext | null;
  private readonly at: Record<string, WebGLUniformLocation | null> = {};
  private readonly shown = { vitality: 1, resolve: 0.85, night: 0 };
  private readonly stir = [0, 0];
  private time = 3;
  private wait = 0;
  private isStale = true;
  private readonly views: (CanvasRenderingContext2D | null)[];
  target: OrbState;
  /** Calm: the liquid moves only when an amount changes. */
  isCalm = false;

  constructor(left: HTMLCanvasElement, right: HTMLCanvasElement, state: OrbState) {
    this.target = state;
    this.shown = { vitality: state.vitality, resolve: state.resolve, night: state.isNight ? 1 : 0 };
    this.canvas.width = SIZE * 2;
    this.canvas.height = SIZE;
    this.views = [left, right].map((view) => {
      view.width = view.height = SIZE;
      return view.getContext('2d');
    });
    this.gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (this.gl) this.isReady = this.build(this.gl);
  }

  /** False where the browser gives no graphics context: the page then shows its plain filled orbs. */
  isReady = false;

  private build(gl: WebGLRenderingContext): boolean {
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const name of ['uLevel', 'uTime', 'uNight']) this.at[name] = gl.getUniformLocation(program, name);
    return true;
  }

  step(dt: number): void {
    if ((this.wait += dt) < FRAME) return;
    const gone = Math.min(0.1, this.wait);
    this.wait = 0;
    const { target, shown, stir } = this;
    const ease = Math.min(1, gone * 7);
    const night = target.isNight ? 1 : 0;
    const moves = [target.vitality - shown.vitality, target.resolve - shown.resolve, night - shown.night];
    const isMoving = moves.some((m) => Math.abs(m) > 0.002);
    shown.vitality += moves[0] * ease;
    shown.resolve += moves[1] * ease;
    shown.night += moves[2] * Math.min(1, gone * 2.5);
    for (const i of [0, 1]) stir[i] = this.isCalm ? 0 : Math.min(1, stir[i] * (1 - gone * 1.6) + Math.abs(moves[i]) * ease * 4);
    if (this.isCalm && !isMoving && !this.isStale) return;
    if (!this.isCalm) this.time += gone;
    this.isStale = false;
    this.paint();
  }

  /** Paint once more at the next step, for a setting that just changed. */
  refresh(): void {
    this.isStale = true;
  }

  private paint(): void {
    const { gl, at, shown, stir } = this;
    if (!gl || !this.isReady) return;
    gl.viewport(0, 0, SIZE * 2, SIZE);
    gl.uniform4f(at.uLevel, shown.vitality, shown.resolve, stir[0], stir[1]);
    gl.uniform1f(at.uTime, this.time);
    gl.uniform1f(at.uNight, shown.night);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.views.forEach((view, i) => {
      view?.clearRect(0, 0, SIZE, SIZE);
      view?.drawImage(this.canvas, i * SIZE, 0, SIZE, SIZE, 0, 0, SIZE, SIZE);
    });
  }

  dispose(): void {
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
