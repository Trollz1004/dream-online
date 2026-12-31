/** Buildings and other things of our own, drawn from simple solids. The land decides what people build with. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HouseForm, LandLook } from './lands.ts';

/** What the view lends a shape: shared materials and its lamp. */
export interface Kit {
  flat(color: number, roughness?: number): THREE.MeshStandardMaterial;
  lit(color: number, power?: number): THREE.MeshStandardMaterial;
  stone(color?: number, map?: string): THREE.MeshStandardMaterial;
  roof(kind: LandLook['roof']): THREE.MeshStandardMaterial;
  windows(w: number, h: number, rnd: () => number, glow: number): THREE.Material[];
  lamp(g: THREE.Group, color: number, power: number, range: number, y: number, z?: number): void;
  part(name: string, height: number, tint?: number): THREE.Group;
}
export interface Dress { land: LandLook; dusk: boolean; rnd: () => number; glow: number }
const pick = <T>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)];
const BEAM = 0x4a3020;

const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
const box = (g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x = 0, y = h / 2, z = 0) => put(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const tube = (g: THREE.Object3D, top: number, foot: number, h: number, m: THREE.Material, x = 0, y = h / 2, z = 0, sides = 18) => put(g, new THREE.CylinderGeometry(top, foot, h, sides), m, x, y, z);
const wallOf = (k: Kit, d: Dress) => (d.land.wallTex ? k.stone(pick(d.rnd, d.land.walls), d.land.wallTex) : k.flat(pick(d.rnd, d.land.walls), 0.92));
const paneOf = (k: Kit, d: Dress) => (d.dusk ? k.lit(0xffb65c, 2.4) : k.lit(0xff9d4a, 0.5));

function window_(g: THREE.Object3D, k: Kit, d: Dress, x: number, y: number, z: number, turned = false, w = 1) {
  const f = new THREE.Group(); f.position.set(x, y, z); if (turned) f.rotation.y = Math.PI / 2; g.add(f);
  box(f, w + 0.3, 1.2, 0.14, k.flat(BEAM), 0, 0); box(f, w, 0.9, 0.18, paneOf(k, d), 0, 0); box(f, 0.07, 0.9, 0.22, k.flat(BEAM), 0, 0);
}
function door(g: THREE.Object3D, k: Kit, d: Dress, x: number, z: number, y = 0) {
  box(g, 1.5, 2.35, 0.12, k.flat(BEAM), x, y + 1.17, z); box(g, 1.15, 2.05, 0.18, k.flat(pick(d.rnd, d.land.doors)), x, y + 1.02, z);
}
/** Walls with a pitched roof. Length runs along x, and the door side is +z. */
function gabled(g: THREE.Object3D, k: Kit, d: Dress, wall: THREE.Material, w: number, h: number, deep: number, rise: number, y = 0) {
  const roof = k.roof(d.land.roof), beam = k.flat(BEAM), half = deep / 2, out = 0.55, tilt = Math.atan2(rise, half), slope = Math.hypot(half, rise) + out, thick = d.land.roof === 'thatch' ? 0.42 : d.land.roof === 'snow' ? 0.36 : 0.24;
  box(g, w, h, deep, wall, 0, y + h / 2);
  const end = put(g, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: w - 0.1, bevelEnabled: false }), wall, -w / 2 + 0.05, y + h, 0);
  const uv = end.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.2, uv.getY(i) * 0.2);
  end.rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) {
    const mid = slope / 2, r = box(g, w + 1, thick, slope, roof, 0, y + h + rise - Math.sin(tilt) * mid + thick / 2, s * Math.cos(tilt) * mid); r.rotation.x = s * tilt;
    for (const x of [-w / 2 - 0.47, w / 2 + 0.47]) { const rake = box(g, 0.14, 0.32, slope, beam, x, y + h + rise - Math.sin(tilt) * mid, s * Math.cos(tilt) * mid); rake.rotation.x = s * tilt; }
    if (d.land.wallTex !== 'rock' || h > 4) for (const x of [-w / 2, w / 2]) box(g, 0.24, h, 0.24, beam, x, y + h / 2, s * half);
  }
  box(g, w + 1.1, 0.2, 0.36, d.land.roof === 'snow' ? roof : beam, 0, y + h + rise + thick * 0.8, 0);
}
function chimney(g: THREE.Object3D, k: Kit, x: number, y: number, z: number) { box(g, 0.95, 2.6, 0.95, k.stone(0xa89a8a), x, y, z); box(g, 1.15, 0.2, 1.15, k.flat(0x3b3230), x, y + 1.35, z); }

/** The small untidy things around a home. */
function yard(g: THREE.Object3D, k: Kit, d: Dress, w: number, deep: number) {
  const wood = k.flat(0x6b4a30), r = d.rnd;
  if (r() < 0.7) { // a fence behind, open towards the road
    const z = -deep / 2 - 1.7, n = 6, step = (w + 2.4) / n;
    for (let i = 0; i <= n; i++) box(g, 0.14, 1.05, 0.14, wood, -(w + 2.4) / 2 + i * step, 0.5, z);
    for (const y of [0.45, 0.85]) box(g, w + 2.4, 0.08, 0.07, wood, 0, y, z);
  }
  if (r() < 0.65) for (let i = 0; i < 9; i++) { const log = tube(g, 0.15, 0.15, 1.3, k.flat(0x7a5638), w / 2 + 0.7, 0.16 + Math.floor(i / 3) * 0.28, -0.9 + (i % 3) * 0.31, 7); log.rotation.z = Math.PI / 2; }
  if (r() < 0.7) { const b = k.part('Barrel', 0.95); b.position.set(-w / 2 + 0.4, 0, deep / 2 + 0.7); g.add(b); }
  if (r() < 0.5) { const c = k.part('Crate', 0.75); c.position.set(w / 2 - 0.5, 0, deep / 2 + 0.8); c.rotation.y = r(); g.add(c); }
  if (r() < 0.45) { const cloth = [0xc4573a, 0xf0e6d2, 0x3f7f86]; for (const x of [-1.9, 1.9]) box(g, 0.1, 1.9, 0.1, wood, x, 0.95, -deep / 2 - 0.9); box(g, 3.8, 0.04, 0.04, wood, 0, 1.85, -deep / 2 - 0.9); cloth.forEach((c, i) => box(g, 0.8, 0.9, 0.05, k.flat(c), -1.1 + i * 1.1, 1.38, -deep / 2 - 0.9)); }
}

const HOUSE: Record<HouseForm, (g: THREE.Group, k: Kit, d: Dress) => void> = {
  long(g, k, d) {
    const wall = wallOf(k, d); gabled(g, k, d, wall, 7.6, 2.9, 5.2, 2.3); box(g, 7.9, 0.45, 5.5, k.stone(0x9a8c7e), 0, 0.22);
    door(g, k, d, -0.9, 2.64); window_(g, k, d, 1.9, 1.7, 2.6); window_(g, k, d, 3.82, 1.7, 0.2, true); window_(g, k, d, -3.82, 1.7, -0.4, true); chimney(g, k, 2.5, 5, -0.5); yard(g, k, d, 7.6, 5.2);
  },
  tall(g, k, d) {
    const wall = wallOf(k, d), beam = k.flat(BEAM);
    box(g, 4.9, 2.9, 4.6, k.stone(0xb0a290), 0, 1.45);
    gabled(g, k, d, wall, 5.6, 2.8, 5.3, 3.4, 2.9); box(g, 5.8, 0.24, 5.5, beam, 0, 2.95);
    for (const x of [-1.5, 0, 1.5]) box(g, 0.16, 2.7, 0.12, beam, x, 4.3, 2.68);
    door(g, k, d, 0.9, 2.34); window_(g, k, d, -1.2, 1.7, 2.3, false, 0.8); window_(g, k, d, -0.75, 4.4, 2.68, false, 0.85); window_(g, k, d, 0.75, 4.4, 2.68, false, 0.85); window_(g, k, d, 2.82, 4.4, 0, true);
    chimney(g, k, -1.7, 8, -0.7); yard(g, k, d, 5.6, 5);
  },
  wing(g, k, d) {
    const wall = wallOf(k, d); gabled(g, k, d, wall, 7, 2.8, 4.4, 2);
    const side = new THREE.Group(); side.position.set(-1.9, 0, 2.2); side.rotation.y = -Math.PI / 2; gabled(side, k, d, wall, 4.4, 2.4, 3.2, 1.6); g.add(side);
    door(g, k, d, 1, 2.24); window_(g, k, d, 2.7, 1.6, 2.2, false, 0.8); window_(g, k, d, -1.9, 1.4, 4.42, false, 0.9); window_(g, k, d, 3.52, 1.6, 0, true); chimney(g, k, 2.4, 4.6, -0.4); yard(g, k, d, 7, 4.4);
  },
  round(g, k, d) {
    const wall = wallOf(k, d), roof = k.roof(d.land.roof), beam = k.flat(BEAM);
    tube(g, 2.9, 3, 2.5, wall, 0, 1.25, 0, 22); put(g, new THREE.ConeGeometry(4.1, 3.6, 22), roof, 0, 4.1); put(g, new THREE.ConeGeometry(1.1, 1, 14), beam, 0, 5.75); tube(g, 0.06, 0.06, 1.1, beam, 0, 6.5);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.4; box(g, 0.2, 2.5, 0.2, beam, Math.sin(a) * 3, 1.25, Math.cos(a) * 3); }
    door(g, k, d, 0, 2.95); const w = new THREE.Group(); w.rotation.y = 0.95; g.add(w); window_(w, k, d, 0, 1.5, 2.95, false, 0.8); const v = new THREE.Group(); v.rotation.y = -0.95; g.add(v); window_(v, k, d, 0, 1.5, 2.95, false, 0.8);
    yard(g, k, d, 5.6, 5.6);
  },
  flat(g, k, d) {
    const wall = wallOf(k, d), beam = k.flat(0x7a5638), r = d.rnd, high = r() < 0.55;
    const block = (w: number, h: number, dp: number, x: number, y: number, z: number) => { box(g, w, h, dp, wall, x, y + h / 2, z); for (const s of [-1, 1]) { box(g, w, 0.4, 0.28, wall, x, y + h + 0.2, z + s * (dp / 2 - 0.14)); box(g, 0.28, 0.4, dp, wall, x + s * (w / 2 - 0.14), y + h + 0.2, z); } for (let i = 0; i < 5; i++) { const b = tube(g, 0.1, 0.1, 0.8, beam, x - w / 2 + 0.6 + i * (w - 1.2) / 4, y + h - 0.35, z + dp / 2 + 0.15, 7); b.rotation.x = Math.PI / 2; } };
    block(6.6, 3, 5.2, 0, 0, 0); block(3, 2.2, 3.2, 3.4, 0, 1.4);
    if (high) { block(3.6, 2.5, 3.8, -1.3, 3, -0.5); window_(g, k, d, -1.3, 4.3, 1.42, false, 0.7); } else put(g, new THREE.SphereGeometry(1.9, 20, 10, 0, 6.283, 0, 1.57), wall, -0.8, 3, -0.2);
    const cloth = k.flat(pick(r, [0xc4573a, 0x2f7f86, 0xe0a83a])), a = box(g, 2.6, 0.08, 1.9, cloth, -1.2, 2.7, 3.45); a.rotation.x = 0.2; for (const x of [-2.4, 0]) box(g, 0.1, 2.4, 0.1, beam, x, 1.2, 4.3);
    door(g, k, d, -1.2, 2.62); window_(g, k, d, 1.1, 1.7, 2.6, false, 0.7); window_(g, k, d, -3.32, 1.7, 0, true, 0.7);
    for (const [n, x] of [['Pot1', 0.6], ['Pot2', 1.4]] as const) { const p = k.part(n, 0.7); p.position.set(x, 0, 3.3); g.add(p); }
  },
  stilt(g, k, d) {
    const wood = k.flat(0x6f5238), wall = wallOf(k, d), up = 1.5;
    for (const x of [-3, 0, 3]) for (const z of [-2.2, 0, 3.4]) tube(g, 0.14, 0.17, up + 1.4, wood, x, up / 2 - 0.5, z, 7);
    box(g, 7.2, 0.2, 6.8, wood, 0, up, 0.7); const h = new THREE.Group(); h.position.set(0, up + 0.1, -0.5); g.add(h); gabled(h, k, d, wall, 5.8, 2.4, 3.8, 1.9);
    door(h, k, d, -0.9, 1.94); window_(h, k, d, 1.4, 1.4, 1.9, false, 0.9); window_(h, k, d, 2.92, 1.4, 0, true, 0.9);
    for (let i = 0; i < 7; i++) box(g, 0.1, 0.9, 0.1, wood, -3.5 + i * 0.8, up + 0.5, 4); box(g, 4.9, 0.08, 0.08, wood, -1.1, up + 0.95, 4);
    for (let i = 0; i < 5; i++) box(g, 1.3, 0.1, 0.45, wood, 2.6, up - 0.1 - i * 0.32, 4.3 + i * 0.4);
    const net = k.flat(0x8f9a8a); for (let i = 0; i < 5; i++) { const c = box(g, 0.05, 1.5, 0.9, net, -3.55, up + 1.1, -1.6 + i * 0.7); c.rotation.x = i * 0.12; }
  },
};
export function house(g: THREE.Group, k: Kit, d: Dress) {
  HOUSE[pick(d.rnd, d.land.houses)](g, k, d);
  if (d.dusk) k.lamp(g, 0xffa64d, 16, 11, 2, 4.6);
}

/** Old-world towers: a lighthouse by the sea, else a round keep, a square keep or a tall spire. */
export function tower(g: THREE.Group, k: Kit, d: Dress, sea: boolean) {
  const m = k.stone(d.land.stone ?? 0xc9b594), dark = k.flat(0x1c2023), pane = d.dusk ? paneOf(k, d) : dark, roof = k.roof(d.land.roof === 'thatch' ? 'slate' : d.land.roof), form = sea ? 3 : Math.floor(d.rnd() * 3);
  const teeth = (n: number, rad: number, y: number) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = box(g, 1.05, 1.1, 0.7, m, Math.cos(a) * rad, y, Math.sin(a) * rad); b.rotation.y = -a + Math.PI / 2; } };
  if (form === 3) {
    const white = k.flat(0xf3eee2), rust = k.flat(0xc0492e), bands = 6;
    for (let i = 0; i < bands; i++) tube(g, 2.75 - (i + 1) * 0.2, 2.75 - i * 0.2, 2.2, i % 2 ? rust : white, 0, 1.1 + i * 2.2, 0, 24);
    tube(g, 2.3, 2.1, 0.35, dark, 0, 13.35, 0, 24); tube(g, 1.2, 1.2, 1.9, k.lit(0xffd68a, d.dusk ? 5 : 1.3), 0, 14.4, 0, 12); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; box(g, 0.1, 2, 0.1, dark, Math.cos(a) * 1.25, 14.4, Math.sin(a) * 1.25); box(g, 0.08, 0.9, 0.08, dark, Math.cos(a) * 2.2, 13.9, Math.sin(a) * 2.2); }
    put(g, new THREE.TorusGeometry(2.2, 0.06, 6, 28), dark, 0, 14.35).rotation.x = Math.PI / 2; put(g, new THREE.ConeGeometry(1.7, 1.4, 16), rust, 0, 16.1); box(g, 1.4, 2.3, 0.4, dark, 0, 1.15, 2.65);
    for (const y of [5, 9]) box(g, 0.55, 1, 0.4, pane, 0, y, 2.35);
    if (d.dusk) k.lamp(g, 0xffd68a, 190, 60, 14.5, 0);
    return;
  }
  if (form === 0) { tube(g, 2.9, 3.7, 12, m); tube(g, 3.5, 3.1, 1, m, 0, 12.4); teeth(9, 3.1, 13.4); }
  if (form === 1) {
    box(g, 6, 11, 6, m, 0, 5.5); box(g, 6.8, 0.9, 6.8, m, 0, 11.4); for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || z) box(g, 1.25, 1.1, 1.25, m, x * 2.75, 12.4, z * 2.75);
    for (const x of [-3, 3]) for (const z of [-3, 3]) tube(g, 0.85, 1.05, 12, m, x, 6, z, 10);
  }
  if (form === 2) { tube(g, 2.2, 2.9, 13, m); tube(g, 2.75, 2.3, 1.1, m, 0, 13.4); put(g, new THREE.ConeGeometry(3.2, 6, 20), roof, 0, 16.9); const t = new THREE.Group(); t.position.set(2.4, 0, -1); g.add(t); tube(t, 1.1, 1.3, 8, m); put(t, new THREE.ConeGeometry(1.6, 3, 14), roof, 0, 9.5); }
  const face = form === 1 ? 3.02 : form === 2 ? 2.55 : 3.2, foot = form === 1 ? 3.1 : form === 2 ? 2.85 : 3.55;
  box(g, 1.5, 2.5, 0.5, k.flat(0x6b4a30), 0, 1.25, foot); for (const y of [5, 8.6]) box(g, 0.5, 1.3, 0.4, pane, 0, y, face);
  const flag = k.flat(0xc4573a), top = form === 2 ? 19.6 : 13; tube(g, 0.07, 0.07, 3, k.flat(BEAM), 0, top + 1.5, 0, 6); box(g, 1.8, 0.95, 0.06, flag, 0.95, top + 2.4, 0);
  if (d.dusk) { if (form !== 2) { tube(g, 0.7, 0.5, 0.5, dark, 1.4, 13, 0, 10); put(g, new THREE.ConeGeometry(0.55, 1.3, 9), k.lit(0xffa040, 4), 1.4, 13.9); } k.lamp(g, 0xffb65c, 120, 40, 15); }
}

export function temple(g: THREE.Group, k: Kit, d: Dress, night: boolean) {
  const m = night ? k.stone(0x9aa3a8, 'facade') : k.stone(d.land.stone ?? 0xd9c6a4), edge = k.lit(d.glow, 2.2);
  for (let i = 0; i < 3; i++) { box(g, 11 - i * 0.9, 0.4, 8.4 - i * 0.9, m, 0, 0.2 + i * 0.4); if (night) box(g, 11 - i * 0.9, 0.08, 0.06, edge, 0, 0.36 + i * 0.4, 4.22 - i * 0.45); }
  for (const x of [-4, -2.4, -0.8, 0.8, 2.4, 4]) for (const z of [-2.8, 2.8]) { tube(g, 0.38, 0.46, 4.6, night && z > 0 ? k.stone(0xc3cbd0, 'facade') : m, x, 3.5, z, 14); box(g, 1.1, 0.3, 1.1, m, x, 5.95, z); }
  box(g, 5, 4.4, 3.4, m, 0, 3.4, -0.4); box(g, 1.7, 3.2, 0.2, night || d.dusk ? k.lit(night ? d.glow : 0xffb65c, 1.8) : k.flat(0x1c1a18), 0, 2.8, 1.35);
  box(g, 10, 0.7, 7.2, m, 0, 6.4);
  const p = put(g, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-5.2, 0), new THREE.Vector2(5.2, 0), new THREE.Vector2(0, 2.1)]), { depth: 7.4, bevelEnabled: false }), night ? m : k.roof(d.land.roof === 'snow' ? 'snow' : 'tile'), 0, 6.75, -3.7);
  const uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25);
  if (night || d.dusk) k.lamp(g, night ? d.glow : 0xffb65c, 60, 20, 3, 4.5);
}

export function tent(g: THREE.Group, k: Kit, d: Dress, night: boolean) {
  const cloth = night ? k.lit(d.glow, 0.9) : k.flat(pick(d.rnd, [0xd8c4a0, 0xb9563a, 0x3f7f86, 0xd9a441])), stripe = night ? k.flat(0x2a3036) : k.flat(0xf0e6d2), pole = k.flat(BEAM);
  if (d.rnd() < 0.5) {
    put(g, new THREE.ConeGeometry(2.7, 3.3, 10, 1, true), cloth, 0, 1.65).castShadow = true; (cloth as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    for (let i = 0; i < 5; i++) { const p = tube(g, 0.05, 0.06, 1.2, pole, Math.cos(i * 1.257) * 0.2, 3.5, Math.sin(i * 1.257) * 0.2, 5); p.rotation.set(Math.sin(i * 1.257) * 0.35, 0, -Math.cos(i * 1.257) * 0.35); }
  } else {
    const p = put(g, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-2.1, 0), new THREE.Vector2(2.1, 0), new THREE.Vector2(0, 2.7)]), { depth: 4.4, bevelEnabled: false }), cloth, 0, 0, -2.2); p.castShadow = true;
    for (const z of [-0.9, 0.9]) for (const s of [-1, 1]) { const b = box(g, 0.06, 3.4, 0.5, stripe, s * 1.07, 1.37, z); b.rotation.z = s * 0.66; }
    for (const z of [-2.25, 2.25]) tube(g, 0.06, 0.06, 3.1, pole, 0, 1.55, z, 6);
  }
  const mouth = box(g, 1, 1.6, 0.1, night || d.dusk ? k.lit(0xffb65c, 2) : k.flat(0x2a1c14), 0, 0.8, 2.26); mouth.rotation.x = -0.05;
  if (night || d.dusk) k.lamp(g, night ? d.glow : 0xffb65c, 12, 8, 1.4, 3);
}

/** A sailing hull. On land it leans on props, as if hauled up for repair. */
export function boat(g: THREE.Group, k: Kit, d: Dress, night: boolean, afloat: boolean) {
  const hull = k.flat(night ? 0x39434b : pick(d.rnd, [0x8a5636, 0x2f6b6e, 0xa8432c]), 0.7), rim = night ? k.lit(d.glow, 2) : k.flat(0xf0e6d2), wood = k.flat(0x6f5238);
  const b = new THREE.Group(); g.add(b); if (!afloat) { b.position.y = 0.9; b.rotation.x = 0.1; for (const x of [-1.8, 1.8]) for (const s of [-1, 1]) { const p = box(g, 0.16, 2, 0.16, wood, x, 0.8, s * 1.4); p.rotation.x = -s * 0.4; } }
  const plan = new THREE.Shape(); plan.moveTo(-3.4, -0.9); plan.quadraticCurveTo(0, -1.6, 2, -1.1); plan.quadraticCurveTo(3.6, -0.6, 4.2, 0); plan.quadraticCurveTo(3.6, 0.6, 2, 1.1); plan.quadraticCurveTo(0, 1.6, -3.4, 0.9); plan.closePath();
  for (const [y, h, s, m] of [[-0.45, 0.5, 0.62, hull], [0.05, 0.5, 0.84, hull], [0.55, 0.45, 1, hull], [1, 0.12, 1.04, rim]] as const) { const o = put(b, new THREE.ExtrudeGeometry(plan, { depth: h, bevelEnabled: false, curveSegments: 8 }), m, 0, y + h, 0); o.rotation.x = Math.PI / 2; o.scale.set(s, s, 1); }
  tube(b, 0.09, 0.13, 7.4, wood, 0.4, 4.6, 0, 8); const boom = tube(b, 0.06, 0.06, 3.4, wood, -1.2, 1.9, 0, 6); boom.rotation.z = Math.PI / 2;
  const sail = put(b, new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0.25, 2.05), new THREE.Vector2(-2.8, 2.05), new THREE.Vector2(0.25, 7.8)])), (() => { const c = night ? k.lit(d.glow, 0.7) : k.flat(pick(d.rnd, [0xf3ead6, 0xc4573a, 0xe0b04a])); c.side = THREE.DoubleSide; return c; })()); sail.rotation.y = 0.12;
  box(b, 1.5, 0.8, 1.2, wood, -2, 1.45); if (night || d.dusk) { box(b, 0.25, 0.35, 0.25, k.lit(0xffc46a, 4), 3.4, 1.5); k.lamp(b, 0xffc46a, 16, 10, 2); }
}

export function windmill(g: THREE.Group, k: Kit, d: Dress, night: boolean) {
  const body = night ? k.flat(0xc6ced2, 0.5) : wallOf(k, d), wood = k.flat(night ? 0xe6eaec : 0x5b3f28);
  if (night) tube(g, 0.35, 0.8, 15, body, 0, 7.5, 0, 14); else { tube(g, 1.9, 2.9, 8.5, body, 0, 4.25, 0, 12); put(g, new THREE.ConeGeometry(2.4, 2.4, 12), k.roof(d.land.roof), 0, 9.7); door(g, k, d, 0, 2.85); window_(g, k, d, 0, 5.4, 2.32, false, 0.7); }
  const hub = new THREE.Group(); hub.position.set(0, night ? 15 : 8.6, night ? 0.7 : 2.7); hub.rotation.z = 0.45; g.add(hub);
  const axle = tube(hub, 0.28, 0.28, 0.9, wood, 0, 0, -0.2, 10); axle.rotation.x = Math.PI / 2;
  for (let i = 0; i < (night ? 3 : 4); i++) { const a = new THREE.Group(); a.rotation.z = i / (night ? 3 : 4) * 6.283; hub.add(a); if (night) { box(a, 0.55, 6.6, 0.1, wood, 0, 3.4, 0.2); box(a, 0.12, 6.6, 0.12, k.lit(d.glow, 1.8), 0.26, 3.4, 0.2); } else { box(a, 0.16, 5.4, 0.14, wood, 0, 2.7, 0.2); box(a, 1.2, 4, 0.06, k.flat(0xf0e6d2), 0.66, 3.2, 0.2); for (let j = 0; j < 5; j++) box(a, 1.3, 0.07, 0.09, wood, 0.66, 1.3 + j * 0.95, 0.24); } }
  if (night) k.lamp(g, d.glow, 24, 14, 3, 2); else if (d.dusk) k.lamp(g, 0xffa64d, 16, 11, 2, 4);
}

/** A bridge laid along the road, plank by plank, so it bends when the road does. `at` gives the middle of the deck and the way it runs. */
export function bridge(g: THREE.Group, k: Kit, d: Dress, night: boolean, at: (u: number) => { x: number; y: number; z: number; turn: number }, long: number, deep: number) {
  const timber = !night && !d.land.wallTex, wide = night ? 6 : 4.4, plank = night ? k.stone(0x9aa3a8, 'facade') : timber ? k.flat(0x8a6240) : k.stone(d.land.stone ?? 0xc9b594), side = night ? k.flat(0x2a3036) : timber ? k.flat(0x5f4129) : k.stone(d.land.stone ?? 0xc9b594), glow = k.lit(night ? d.glow : 0xffb65c, 2.6);
  const n = Math.ceil(long / 0.6), step = long / n;
  const slab = (u: number, w: number, h: number, dp: number, m: THREE.Material, across: number, up: number) => { const p = at(u), b = new THREE.Group(); b.position.set(p.x, p.y, p.z); b.rotation.y = p.turn; box(b, w, h, dp, m, across, up, 0); g.add(b); };
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n; slab(u, wide, timber ? 0.18 : 0.34, timber ? step * 0.84 : step * 1.12, plank, 0, timber ? -0.02 : -0.1);
    for (const s of [-1, 1]) { const x = s * (wide / 2 - 0.12); if (timber) slab(u, 0.12, 0.13, step * 1.12, side, x, 0.98); else slab(u, 0.34, night ? 0.22 : 0.85, step * 1.12, side, x, night ? 0.12 : 0.42); if (night) slab(u, 0.09, 0.09, step * 1.1, glow, x, 1); }
  }
  const posts = Math.max(2, Math.round(long / 2.2));
  for (let i = 0; i <= posts; i++) for (const s of [-1, 1]) { const u = i / posts, x = s * (wide / 2 - 0.12); slab(u, timber || night ? 0.17 : 0.46, timber || night ? 1.05 : 1.12, timber || night ? 0.17 : 0.46, side, x, 0.5); if ((night || d.dusk) && i % 2 === 0) slab(u, 0.24, 0.3, 0.24, glow, x, timber || night ? 1.2 : 1.3); }
  for (const u of [0.3, 0.7]) for (const s of timber ? [-1, 1] : [0]) slab(u, timber ? 0.34 : wide * 0.86, deep, timber ? 0.34 : 1.1, side, s * (wide / 2 - 0.4), -deep / 2 - 0.1);
}

/** Neon city blocks: four different silhouettes, so a street does not repeat itself. */
export function cityHouse(g: THREE.Group, k: Kit, d: Dress) {
  const r = d.rnd, form = Math.floor(r() * 4), dark = k.flat(0x272d33, 0.5), neon = k.lit(d.glow, 2.6), warm = k.lit(0xffdca0, 1.3), other = k.lit(pick(r, [0xff5a3c, 0x36d6c4, 0xffc24a, 0x5fb8ff]), 2.4), h = 6 + Math.floor(r() * 4) * 2.2;
  const shop = (w: number, z: number) => { box(g, w * 0.86, 2, 0.15, warm, 0, 1.35, z + 0.05); for (let i = 1; i < 4; i++) box(g, 0.1, 2, 0.2, dark, -w * 0.43 + i * w * 0.215, 1.35, z + 0.08); box(g, w * 0.94, 0.22, 1.1, dark, 0, 2.65, z + 0.5); box(g, w * 0.94, 0.14, 0.08, neon, 0, 2.65, z + 1.08); };
  const blade = (x: number, y: number, z: number, tall: number) => { box(g, 0.28, tall, 1.1, dark, x, y, z); box(g, 0.34, tall - 0.4, 0.78, other, x, y, z); for (let i = 0; i < Math.floor(tall / 0.9); i++) box(g, 0.4, 0.5, 0.42, dark, x, y - tall / 2 + 0.75 + i * 0.9, z); };
  if (form === 0) { box(g, 7, h, 6, k.windows(7, h, r, d.glow)); shop(7, 3); blade(3.7, h * 0.62, 2.7, Math.min(5, h * 0.5)); }
  if (form === 1) { box(g, 7.4, h * 0.55, 6, k.windows(7.4, h * 0.55, r, d.glow)); box(g, 5, h * 0.75, 4.4, k.windows(5, h * 0.75, r, d.glow), -0.8, h * 0.92, -0.5); box(g, 7.5, 0.12, 0.1, neon, 0, h * 0.55 + 0.05, 3.02); shop(7.4, 3); }
  if (form === 2) { const q = h * 1.1, face = k.windows(16, q, r, d.glow); put(g, new THREE.CylinderGeometry(3.2, 3.2, q, 32), [face[0], face[2], face[2]], 0, q / 2); for (const y of [q * 0.45, q]) put(g, new THREE.TorusGeometry(3.25, 0.09, 6, 36), neon, 0, y).rotation.x = Math.PI / 2; shop(4.6, 3); blade(3.5, q * 0.6, 0.6, Math.min(5, q * 0.5)); }
  if (form === 3) { for (const s of [-1, 1]) { const q = h * (s < 0 ? 0.8 : 1.15); box(g, 3.3, q, 6, k.windows(3.3, q, r, d.glow), s * 1.85, q / 2); } box(g, 0.4, h * 0.8, 5.6, neon, 0, h * 0.4); shop(7, 3); blade(-3.75, h * 0.5, 2.7, Math.min(4.2, h * 0.45)); }
  const top = form === 1 ? h * 1.295 : form === 2 ? h * 1.1 : form === 3 ? h * 0.8 : h, x = form === 3 ? -1.85 : -0.8;
  if (r() < 0.6) { tube(g, 0.8, 0.8, 1.3, k.flat(0x59636b), x, top + 1.2, -0.6, 12); put(g, new THREE.ConeGeometry(0.95, 0.5, 12), dark, x, top + 2.1, -0.6); for (const a of [0, 2.1, 4.2]) box(g, 0.1, 0.7, 0.1, dark, x + Math.cos(a) * 0.6, top + 0.3, -0.6 + Math.sin(a) * 0.6); }
  else { box(g, 1.4, 0.8, 1.2, k.flat(0x6b757d), x, top + 0.4, -0.5); tube(g, 0.04, 0.05, 3, dark, x + 1.1, top + 1.5, -0.9, 5); box(g, 0.16, 0.16, 0.16, k.lit(0xff4a3d, 4), x + 1.1, top + 3, -0.9); }
  k.lamp(g, d.glow, 26, 13, 2.6, 5);
}

/** Joins everything in a group that shares a material, so a village costs a few draws and not a thousand. */
export function fuse(g: THREE.Group, side: { castShadow: boolean }) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), by = new Map<THREE.Material, THREE.Mesh[]>();
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material) && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !m.material.vertexColors) by.set(m.material, [...(by.get(m.material) ?? []), m]); });
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      const from = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, out = new THREE.BufferGeometry(), n = from.attributes.position.count;
      out.setAttribute('position', from.attributes.position.clone()); if (from.attributes.normal) out.setAttribute('normal', from.attributes.normal.clone()); else out.computeVertexNormals();
      out.setAttribute('uv', from.attributes.uv ? from.attributes.uv.clone() : new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      if (['position', 'normal', 'uv'].some((k) => (out.attributes[k] as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute || !(out.attributes[k].array instanceof Float32Array))) return null;
      return out.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    });
    const one = geos.every(Boolean) ? mergeGeometries(geos as THREE.BufferGeometry[]) : null;
    if (!one) continue;
    list.forEach((m) => m.removeFromParent());
    const mesh = new THREE.Mesh(one, mat); mesh.castShadow = side.castShadow; mesh.receiveShadow = true; g.add(mesh);
  }
}
