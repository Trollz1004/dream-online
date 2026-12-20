// The heartbeat loop: an infinity line wrapped around a heart, carrying a monitor trace that never stops.
// One object, one accent colour. The page owns a plain state object and this file only reads it:
//   { k, step, theme, narrow, reduce, snap, mx, my, kick }
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const C = { ink: 0x0a0b0d, porc: 0xf4f1ea, dead: 0x5b626a };
// one accent per product: sig is for outlines and anything a person can act on, hot is the pulse and its glow
export const THEMES = {
  date: { sig: 0xff6b8a, hot: 0xff2d55 },
  os: { sig: 0xffd21e, hot: 0xffb300 },
  recycle: { sig: 0x4ade80, hot: 0x22c55e }
};
const HY = 3.1, LYC = 2.55, A = 3.2, B = 1.05, CZ = 1.2;   // heart centre height; loop centre height, half-width, lobe half-height, reach in front and behind
const RX = 3.0, RZ = 2.1, RY = HY - 0.8, RT = 0.25;         // the loop opened into a guard ring: radii, height and tilt
const NP = 900, NH = 120, NC = 4, BEAT = 0.9, AMP = 0.7, WCX = 1.25;

// Camera stops. p position, t target, s side shift (+ puts the mark right of centre), l lift, n distance factor in the phone's scene window.
const KEYS = [
  { p: [0, 11, 24], t: [0, 2.5, 0], s: 1.2, l: 0, n: 0.56 },                    // 0 before the page settles
  { p: [-1.8, 6.0, 11.6], t: [0, 2.8, 0], s: 1.5, l: -0.05, n: 0.66 },          // 1 overview: the whole mark
  { p: [-7.0, 4.6, 7.4], t: [-0.8, 2.6, 0], s: -1.4, l: 0, n: 0.74 },           // 2 platform: beats travelling between the two sides
  { p: [5.2, 9.0, 9.6], t: [0.2, 2.5, 0], s: 1.4, l: 0, n: 0.67 },              // 3 bot or not: from above, the heart under the trace
  { p: [-4.6, 3.9, 8.4], t: [-1.2, 2.5, 0.4], s: -1.72, l: 0, n: 0.84 },         // 4 verification: the first check on the line
  { p: [-1.8, 4.3, 9.4], t: [0.2, 3.0, 0.3], s: -1.72, l: 0, n: 0.72 },          // 5 verification: the badge on the heart
  { p: [2.2, 8.6, 9.8], t: [0, 2.8, 0], s: 1.78, l: 0, n: 0.7 },               // 6 trust: the loop opens into a ring around the heart
  { p: [-2.6, 5.0, 13.6], t: [0, 2.7, 0], s: -1.52, l: 0, n: 0.6 },             // 7 tiers: pulled back wide
  { p: [6.8, 4.4, 7.0], t: [0.9, 2.7, 0], s: 1.4, l: 0, n: 0.8 },               // 8 support: the far side of the loop
  { p: [0.7, 4.6, 10.8], t: [0, 2.9, 0], s: -1.4, l: 0.13, n: 0.7 }                // 9 start: close on the heart
];

const VS = 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const FS = `
precision highp float;
varying vec3 vW;
uniform float uTime, uBeat; uniform vec3 uCam, uAcc;
void main(){
  vec2 p = vW.xz * 3.4 + vec2(uTime * 0.05, uTime * 0.03);
  vec2 c = floor(p), f = fract(p);
  float warp = step(mod(c.x + c.y, 4.0), 1.5);
  float across = mix(f.y, f.x, warp);
  float tow = 0.5 + 0.5 * sin(across * 3.14159);
  float strand = 0.86 + 0.14 * sin(across * 37.7);
  float weave = mix(0.034, 0.074, warp) * (0.45 + 0.75 * tow) * strand;
  float fw = max(fwidth(p.x), fwidth(p.y));
  float k = 1.0 - smoothstep(0.3, 1.0, fw);
  float v = mix(0.044, weave, k);
  float sh = 0.5 + 0.5 * sin(vW.x * 0.33 + vW.z * 0.21 - uTime * 0.35);
  v += pow(sh, 8.0) * 0.02 * (0.35 + 0.65 * warp) * (0.3 + 0.7 * k);
  vec3 col = vec3(v) * vec3(0.95, 0.98, 1.05);
  float e = (vW.x * vW.x) / 21.0 + (vW.z * vW.z) / 6.5;
  col += vec3(0.957, 0.945, 0.918) * 0.085 * exp(-e * 1.5) * (0.55 + 0.45 * tow);
  float dh = length(vW.xz * vec2(0.75, 1.0));
  col += uAcc * (0.075 + 0.11 * min(uBeat, 1.5)) / (1.0 + dh * dh * 0.5) * (0.6 + 0.4 * tow);
  col = mix(col, vec3(0.039, 0.043, 0.051), smoothstep(20.0, 110.0, distance(vW.xz, uCam.xz)));
  gl_FragColor = vec4(col, 1.0);
}`;
const HVS = 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const HFS = `
precision highp float;
varying vec3 vN; varying vec3 vW;
uniform vec3 uCam, uAcc; uniform float uBeat, uOn;
void main(){
  vec3 n = normalize(vN), v = normalize(uCam - vW);
  float fr = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.2);
  vec3 col = vec3(0.036, 0.038, 0.046) + vec3(0.03) * max(n.y, 0.0);
  col += uAcc * fr * (0.3 + 0.75 * uBeat + 0.5 * uOn);
  col += uAcc * (0.035 + 0.1 * uBeat + 0.1 * uOn) * (0.4 + 0.6 * max(n.z, 0.0));
  gl_FragColor = vec4(col, 1.0);
}`;
// glow shells: a soft tube around a curve, brightest where it faces the viewer. One surface, so nothing piles up or beads.
const GVS = 'attribute float aI; varying float vI; varying vec3 vN; varying vec3 vW; void main(){ vI = aI; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const GFS = 'precision highp float; varying float vI; varying vec3 vN; varying vec3 vW; uniform vec3 uCam, uCol; uniform float uGain; void main(){ float f = max(dot(normalize(vN), normalize(uCam - vW)), 0.0); gl_FragColor = vec4(uCol * pow(f, 2.2) * vI * uGain, 1.0); }';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const circle = (r, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push([Math.cos(a) * r, Math.sin(a) * r, 0]); } return p; };
// The classic heart curve, 3.2 wide. Its notch and its point are cusps, where the two sides run into each other, and a bevel
// cannot turn a cusp. So the notch is closed with one point, and the point is cut where the sides meet at a right angle.
// round = true gives the body's outline: the same heart with its point rounded just enough for the bevel to turn it. n must be even.
export const heartPts = (n, round) => {
  const p = [], cutLow = round ? 0.17 : 0.1;
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2, s = Math.sin(t), x = 1.6 * s * s * s, low = Math.cos(t) < 0;
    if (Math.abs(x) < (low ? cutLow : 0.05)) {
      if (i === 0) p.push([0, 0.8]);
      else if (i === n / 2) { if (round) for (let a = -45; a >= -135; a -= 15) p.push([0.24 * Math.cos(a * Math.PI / 180), -0.971 + 0.24 * Math.sin(a * Math.PI / 180)]); else p.push([0, -1.31]); }
      continue;
    }
    p.push([x, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 10 + 0.25]);
  }
  return p;
};
// one beat as a monitor draws it: P, Q, R, S, T
const ecg = x => 0.13 * Math.exp(-((x + 0.58) * (x + 0.58)) / 0.016) - 0.11 * Math.exp(-((x + 0.13) * (x + 0.13)) / 0.0026) + Math.exp(-(x * x) / 0.006) - 0.24 * Math.exp(-((x - 0.13) * (x - 0.13)) / 0.0032) + 0.27 * Math.exp(-((x - 0.55) * (x - 0.55)) / 0.03);
// a beat stands tall only while it crosses in front of the heart; everywhere else the loop stays a clean infinity and only light travels
const env = f => { const d = Math.min(f, 1 - f) / 0.085; return 0.03 + 0.97 * Math.exp(-d * d); };

export function start(canvas, state, opts = {}) {
  const K = opts.keys || KEYS;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(C.ink, 1);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
  const fat = [];
  const lm = (color, w, o = {}) => {
    const m = new LineMaterial({ color, linewidth: w, worldUnits: true, vertexColors: !!o.vc, transparent: o.op !== undefined, opacity: o.op === undefined ? 1 : o.op, depthWrite: o.op === undefined });
    fat.push(m); return m;
  };
  const ln = (pts, mat, parent = scene) => { const g = new LineGeometry(); g.setPositions(pts.flat()); const l = new Line2(g, mat); l.computeLineDistances(); parent.add(l); return l; };
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(0.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const sprite = (color, s, op, parent = scene) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op })); sp.scale.setScalar(s); parent.add(sp); return sp; };

  let theme = THEMES[state.theme] || THEMES.date;
  const cSig = new THREE.Color(theme.sig), cHot = new THREE.Color(theme.hot), cPorc = new THREE.Color(C.porc), cDead = new THREE.Color(C.dead);
  const U = { uTime: { value: 0 }, uBeat: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAcc: { value: cHot.clone() } };
  const glow = (pts, radius, parent, gain) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), true), pts.length, radius, 8, true);
    g.setAttribute('aI', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    const u = { uCam: U.uCam, uCol: { value: cHot.clone() }, uGain: { value: gain } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: GVS, fragmentShader: GFS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    m.frustumCulled = false; parent.add(m); return { m, u, aI: g.attributes.aI };
  };

  // the ground: woven carbon, with the light the mark throws on it
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  // the heart: a dark body with a lit rim, an outline, and the words on its face
  const heart = new THREE.Group(); heart.position.set(0, HY, 0); scene.add(heart);
  const hp = heartPts(200, true), ho = heartPts(64, true);
  const hgeo = new THREE.ExtrudeGeometry(new THREE.Shape(hp.map(p => new THREE.Vector2(p[0], p[1]))), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.22, bevelOffset: -0.22, bevelSegments: 12, steps: 1 });
  hgeo.translate(0, 0, -0.08);
  const HU = { uCam: U.uCam, uAcc: { value: cHot.clone() }, uBeat: U.uBeat, uOn: { value: 0 } };
  heart.add(new THREE.Mesh(hgeo, new THREE.ShaderMaterial({ uniforms: HU, vertexShader: HVS, fragmentShader: HFS })));
  const oM = lm(theme.sig, 0.06); ln(hp.map(p => [p[0], p[1], 0]).concat([[hp[0][0], hp[0][1], 0]]), oM, heart);
  const rim = glow(ho.map(p => [p[0], p[1], 0]), 0.3, heart, 0.6);
  const core = sprite(theme.hot, 5.2, 0.22, heart); core.position.set(0, 0.1, -0.7);

  // the words always read: they are drawn last, over anything that passes in front of the heart
  const tcv = document.createElement('canvas'); tcv.width = 1024; tcv.height = 384;
  const ttex = new THREE.CanvasTexture(tcv); ttex.colorSpace = THREE.SRGBColorSpace; ttex.anisotropy = 4;
  const drawWords = () => {
    const x = tcv.getContext('2d'); x.clearRect(0, 0, 1024, 384); x.textBaseline = 'alphabetic';
    const fd = '700 250px "Space Grotesk", "Segoe UI", system-ui, sans-serif', fa = '600 232px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
    const parts = [['you', '#F4F1EA', fd], ['&', '#' + cSig.getHexString(), fa], ['i', '#F4F1EA', fd]];
    let w = 0; parts.forEach(p => { x.font = p[2]; p[3] = x.measureText(p[0]).width; w += p[3]; });
    let px = (1024 - w - 20) / 2;
    parts.forEach(p => { x.font = p[2]; x.fillStyle = p[1]; x.fillText(p[0], px, 268); px += p[3] + 10; });
    ttex.needsUpdate = true;
  };
  drawWords();
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('700 250px "Space Grotesk"'), document.fonts.load('600 232px "IBM Plex Sans"')]).then(drawWords, () => {});
  const words = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 0.855), new THREE.MeshBasicMaterial({ map: ttex, transparent: true, depthWrite: false, depthTest: false }));
  words.position.set(0, 0.36, 0.5); words.renderOrder = 10; heart.add(words);

  // the verified mark beside the heart: a ring and a tick
  const badge = new THREE.Group(); badge.position.set(1.62, 1.18, 0.35); heart.add(badge);
  const bM = lm(C.porc, 0.07, { op: 0 }), bG = sprite(theme.hot, 1.7, 0, badge); bG.position.z = -0.05;
  ln(circle(0.34, 48), bM, badge); ln([[-0.15, 0.0, 0], [-0.04, -0.12, 0], [0.17, 0.13, 0]], bM, badge);

  // the loop, resampled so its points sit evenly along it; each point also knows its place on the guard ring
  const raw = [], RM = 6000, cum = [0];
  const tAt = i => Math.PI / 2 - i / RM * Math.PI * 2;
  for (let i = 0; i <= RM; i++) { const t = tAt(i); raw.push([A * Math.cos(t), LYC + B * Math.sin(2 * t), CZ * Math.sin(t)]); if (i) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2])); }
  const LEN = cum[RM], DS = LEN / NP, base = new Float32Array(NP * 3), ring = new Float32Array(NP * 3), nrm = new Float32Array(NP * 2);
  for (let j = 0, i = 1; j < NP; j++) {
    const s = j * DS; while (i < RM && cum[i] < s) i++;
    const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = raw[i - 1], b = raw[i], t = tAt(i - 1 + f), k = j * 3;
    base[k] = a[0] + (b[0] - a[0]) * f; base[k + 1] = a[1] + (b[1] - a[1]) * f; base[k + 2] = a[2] + (b[2] - a[2]) * f;
    ring[k] = RX * Math.cos(t); ring[k + 1] = RY - RT * Math.sin(t); ring[k + 2] = RZ * Math.sin(t);
  }
  // spikes stand on the left of the travel direction: up over the heart's face
  for (let j = 0; j < NP; j++) { const a = ((j + NP - 1) % NP) * 3, b = ((j + 1) % NP) * 3, tx = base[b] - base[a], ty = base[b + 1] - base[a + 1], l = Math.hypot(tx, ty) || 1; nrm[j * 2] = -ty / l; nrm[j * 2 + 1] = tx / l; }
  const init = []; for (let j = 0; j <= NP; j++) { const k = (j % NP) * 3; init.push(base[k], base[k + 1], base[k + 2]); }
  // The trace is a thin line that carries the exact beat. Its glow is a separate, coarse shell on the plain loop:
  // a fine line cannot carry a wide additive glow, because hundreds of short pieces pile up and burn out to white.
  const lg = new LineGeometry(); lg.setPositions(init); lg.setColors(init.map(() => 0.5));
  const ib = lg.attributes.instanceStart.data, cb = lg.attributes.instanceColorStart.data;
  const loop = new Line2(lg, lm(0xffffff, 0.06, { vc: true })); loop.frustumCulled = false; scene.add(loop);
  const hA = [], hB = [], hS = [];
  for (let j = 0; j < NH; j++) { const q = Math.round(j / NH * NP) % NP, k = q * 3; hA.push([base[k], base[k + 1], base[k + 2]]); hB.push([ring[k], ring[k + 1], ring[k + 2]]); hS.push(q * DS); }
  const halo = glow(hA, 0.2, scene, 0.55), halo2 = glow(hB, 0.2, scene, 0);
  const pts = new Float32Array(NP * 3), cols = new Float32Array(NP * 3);
  const peaks = []; for (let j = 0; j < NC; j++) peaks.push(sprite(theme.hot, 1.0, 0.8));

  // named points on the mark, for labels and for the two checks of the verification stop
  const nodeAt = f => { const k = Math.round(f * NP) % NP * 3; return [base[k], base[k + 1], base[k + 2]]; };
  const NODE_AT = [0.82, 0.915];
  const named = { n0: nodeAt(NODE_AT[0]), n1: nodeAt(NODE_AT[1]), badge: [1.62, HY + 1.18, 0.35], left: [-A, LYC + 0.1, 0], right: [A, LYC + 0.1, 0], cross: [1.0, LYC - 1.3, CZ * 0.8], top: [0, HY + 1.2, 0] };
  const nodes = NODE_AT.map(f => { const p = nodeAt(f), g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); scene.add(g); const m = lm(C.dead, 0.04); ln(circle(0.17, 36), m, g); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshBasicMaterial({ color: C.dead })); g.add(dot); const gl = sprite(theme.hot, 1.1, 0, g); return { g, m, dot, gl, v: 0 }; });

  let W = 1, H = 1, win = !!state.narrow, dpr = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
  const P = K.map(() => new THREE.Vector3()), T = K.map(() => new THREE.Vector3());
  const resize = () => {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.fov = win ? 42 : (W / H < 1.25 ? 48 : 42);
    // in the phone's scene window every stop frames the whole mark, a little closer or further
    K.forEach((k, i) => { T[i].set(k.t[0], k.t[1], k.t[2]); P[i].set(k.p[0], k.p[1], k.p[2]).sub(T[i]).multiplyScalar(win ? k.n : 1); if (win) T[i].set(k.t[0] * 0.35, 2.95, k.t[2] * 0.35); P[i].add(T[i]); });
    fat.forEach(m => m.resolution.set(W, H));
  };

  const setTheme = name => {
    theme = THEMES[name] || THEMES.date; cSig.set(theme.sig); cHot.set(theme.hot);
    U.uAcc.value.copy(cHot); HU.uAcc.value.copy(cHot); oM.color.copy(cSig); rim.u.uCol.value.copy(cHot); halo.u.uCol.value.copy(cHot); halo2.u.uCol.value.copy(cHot); bG.material.color.copy(cHot); core.material.color.copy(cHot);
    peaks.forEach(p => p.material.color.copy(cHot)); nodes.forEach(n => n.gl.material.color.copy(cHot)); drawWords();
  };

  let kick = 0, kS = state.k || 0, last = performance.now(), mx = 0, my = 0, slow = 0, raf = 0, pins = [], tick = 0, topSafe = 0, on = 0, themeNow = state.theme || 'date';
  const t0 = last, pos = new THREE.Vector3(), tgt = new THREE.Vector3(), tmp = new THREE.Vector3(), cT = new THREE.Color();

  const frame = now => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    // the first frame can carry a timestamp older than the clock read at start: never let time run backwards
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    const still = !!state.reduce, snap = still || !!state.snap, t = still ? 0.62 : (now - t0) / 1000;
    if (!still) { slow = dt > 0.04 ? slow + 1 : Math.max(0, slow - 2); if (slow > 150 && dpr > 1) { dpr = 1; slow = 0; resize(); } }
    if ((state.theme || 'date') !== themeNow) { themeNow = state.theme || 'date'; setTheme(themeNow); }
    if (!!state.narrow !== win) { win = !!state.narrow; resize(); }
    const kT = Math.max(0, Math.min(K.length - 1, still ? Math.min(state.k, 1) : state.k));
    kS += (kT - kS) * (snap ? 1 : 1 - Math.exp(-dt * 5));
    const i0 = Math.max(0, Math.min(K.length - 2, Math.floor(kS))), e = i0 === 4 ? kS - i0 : sm(0, 1, kS - i0), KA = K[i0], KB = K[i0 + 1];
    pos.lerpVectors(P[i0], P[i0 + 1], e); tgt.lerpVectors(T[i0], T[i0 + 1], e);
    mx += ((state.mx || 0) - mx) * 0.05; my += ((state.my || 0) - my) * 0.05;
    if (!still) { pos.x += Math.sin(t * 0.31) * 0.14 + mx * 0.55; pos.y += Math.sin(t * 0.23) * 0.07 - my * 0.28; pos.z += Math.cos(t * 0.27) * 0.14; }
    cam.position.copy(pos); cam.lookAt(tgt);
    const side = KA.s + (KB.s - KA.s) * e, lift = KA.l + (KB.l - KA.l) * e;
    cam.setViewOffset(W, H, win ? 0 : -side * 0.16 * W, win ? -0.11 * H : lift * H, W, H);

    // the beat: one strong push, then the softer second sound; a right call in the game adds one hard beat
    if (state.kick) { kick = still ? 0 : 1; state.kick = 0; } kick *= Math.exp(-dt * 3.2);
    const tau = t % BEAT, beat = Math.exp(-tau / 0.12) + 0.5 * Math.exp(-((tau - 0.3) * (tau - 0.3)) / 0.004) + 1.4 * kick;
    const step = typeof state.step === 'number' ? state.step : -1;
    on += ((step >= 2 ? 1 : 0) - on) * (snap ? 1 : 1 - Math.exp(-dt * 4));
    const open = sm(5.5, 5.95, kS) * (1 - sm(6.3, 6.75, kS));   // 0 the infinity, 1 the guard ring
    U.uTime.value = t; U.uCam.value.copy(pos); U.uBeat.value = beat; HU.uOn.value = on;
    heart.scale.setScalar(1 + 0.05 * Math.min(beat, 2.2));
    rim.u.uGain.value = 0.5 + 0.45 * Math.min(beat, 1.6) + 0.3 * on; core.material.opacity = 0.16 + 0.16 * Math.min(beat, 1.6) + 0.14 * on;
    halo.u.uGain.value = 0.55 * (1 - open); halo2.u.uGain.value = 0.55 * open; halo.m.visible = open < 0.99; halo2.m.visible = open > 0.01;
    bM.opacity = on; bG.material.opacity = 0.55 * on * (0.6 + 0.4 * Math.min(beat, 1)); badge.visible = on > 0.01;
    const nodeVis = sm(3.3, 3.85, kS) * (1 - sm(5.15, 5.55, kS));
    nodes.forEach((n, i) => { n.v += ((step >= i ? 1 : 0) - n.v) * (snap ? 1 : 1 - Math.exp(-dt * 6)); n.m.color.lerpColors(cDead, cSig, n.v); n.dot.material.color.copy(n.m.color); n.gl.material.opacity = 0.55 * n.v; n.g.scale.setScalar((1 + 0.25 * n.v) * nodeVis); n.g.visible = nodeVis > 0.01; n.g.quaternion.copy(cam.quaternion); });

    // the line: where each beat is now, how tall it stands, how bright its tail is
    const head = (t * (LEN / NC) / BEAT) % LEN, keep = 1 - open;
    for (let j = 0; j < NP; j++) {
      const s = j * DS; let d = 0, g = 0, tr = 0;
      for (let c = 0; c < NC; c++) {
        const sc = (head + c * LEN / NC) % LEN, en = env(sc / LEN); let D = s - sc; if (D > LEN / 2) D -= LEN; else if (D < -LEN / 2) D += LEN;
        if (D > -1.6 && D < 1.6) { d += en * ecg(D / WCX); g = Math.max(g, Math.max(en, 0.5) * Math.exp(-(D * D) / 0.5)); }
        if (D < 0 && D > -7) tr = Math.max(tr, 0.6 * Math.exp(D / 2.2));
      }
      const k = j * 3, a = AMP * d * (1 - 0.55 * open), br = 0.58 + 0.42 * Math.min(1, Math.max(g, tr));
      let bx = base[k], by = base[k + 1], bz = base[k + 2], nx = nrm[j * 2], ny = nrm[j * 2 + 1];
      if (open > 0) { bx += (ring[k] - bx) * open; by += (ring[k + 1] - by) * open; bz += (ring[k + 2] - bz) * open; nx *= keep; ny = ny * keep + open; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; }
      pts[k] = bx + nx * a; pts[k + 1] = by + ny * a; pts[k + 2] = bz;
      cT.copy(cPorc).lerp(cHot, Math.min(1, g * 0.9)).multiplyScalar(br); cols[k] = cT.r; cols[k + 1] = cT.g; cols[k + 2] = cT.b;
    }
    const ia = ib.array, ca = cb.array;
    for (let j = 0; j < NP; j++) { const a = j * 3, b = ((j + 1) % NP) * 3, o = j * 6; ia[o] = pts[a]; ia[o + 1] = pts[a + 1]; ia[o + 2] = pts[a + 2]; ia[o + 3] = pts[b]; ia[o + 4] = pts[b + 1]; ia[o + 5] = pts[b + 2]; ca[o] = cols[a]; ca[o + 1] = cols[a + 1]; ca[o + 2] = cols[a + 2]; ca[o + 3] = cols[b]; ca[o + 4] = cols[b + 1]; ca[o + 5] = cols[b + 2]; }
    ib.needsUpdate = true; cb.needsUpdate = true;
    const ha = halo.aI.array, hr = halo2.aI.array;
    for (let j = 0; j <= NH; j++) {
      const q = j % NH; let h = 0;
      for (let c = 0; c < NC; c++) { const sc = (head + c * LEN / NC) % LEN, en = env(sc / LEN); let Dq = hS[q] - sc; if (Dq > LEN / 2) Dq -= LEN; else if (Dq < -LEN / 2) Dq += LEN; h = Math.max(h, Math.max(en, 0.5) * (Dq > 0 ? Math.exp(-(Dq * Dq) / 0.3) : Math.exp(Dq / 2.6))); }
      const v = 0.12 + 0.88 * h; for (let r = 0; r < 9; r++) { ha[j * 9 + r] = v; hr[j * 9 + r] = v; }
    }
    halo.aI.needsUpdate = true; halo2.aI.needsUpdate = true;
    for (let c = 0; c < NC; c++) { const sc = (head + c * LEN / NC) % LEN, en = env(sc / LEN), j = Math.round(sc / DS) % NP, k = j * 3; peaks[c].position.set(pts[k], pts[k + 1], pts[k + 2]); peaks[c].material.opacity = 0.35 + 0.5 * en; peaks[c].scale.setScalar(0.45 + 0.75 * en); }

    renderer.render(scene, cam);

    // labels pinned to points on the mark: hidden under the header, behind a card, or outside the scene window
    if ((tick++ & 31) === 0) { const bar = document.getElementById('bar'); topSafe = bar ? bar.getBoundingClientRect().bottom + 32 : 0; }
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      let o = sm(p.a - 0.5, p.a - 0.08, kS) * (1 - sm(p.b + 0.08, p.b + 0.5, kS));
      if (win && !p.m) o = 0;
      if (o > 0.01) { tmp.copy(p.v).project(cam); const py = (-tmp.y * 0.5 + 0.5) * H; if (tmp.z > 1 || Math.abs(tmp.x) > 0.9 || py > H - 10) o = 0; else { const px = (tmp.x * 0.5 + 0.5) * W; o *= sm(topSafe - 4, topSafe + 6, py); p.el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) translate(-50%,-100%)'; if (((tick + i) & 7) === 0) { const u = document.elementFromPoint(px, py - 15); p.cov = !!(u && u.closest && u.closest('.panel,.h,.kick,.note,.foot,.tier,.meter')); } if (p.cov) o = 0; } }
      o = o > 0.01 ? +o.toFixed(2) : 0;
      if (o !== p.o) { p.el.style.opacity = o; p.o = o; }
    }
  };

  addEventListener('resize', resize); resize(); raf = requestAnimationFrame(frame);
  return {
    refresh() { pins = Array.from(document.querySelectorAll('[data-pin]')).map(el => { const key = el.dataset.pin, n = named[key], v = n ? [n[0], n[1] + 0.46, n[2]] : key.split(',').map(Number), r = (el.dataset.k || '0,99').split(',').map(Number); return { el, v: new THREE.Vector3(v[0], v[1], v[2]), a: r[0], b: r[1], m: el.dataset.m === '1', o: -1 }; }); },
    setTheme(name) { state.theme = name; },
    stop() { cancelAnimationFrame(raf); removeEventListener('resize', resize); }
  };
}
