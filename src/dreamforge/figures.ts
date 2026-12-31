/** The people. Simple figures of our own: the name decides face and build, the country decides what they wear and carry. */
import * as THREE from 'three';
import type { Land } from './place.ts';
import type { Kit } from './shapes.ts';

type Hat = 'straw' | 'fur' | 'wrap' | 'oilskin' | 'hood' | 'cap' | 'brim' | 'goggles' | 'none';
type Tool = 'fork' | 'axe' | 'rod' | 'net' | 'hammer' | 'staff' | 'pole' | 'lantern' | 'basket' | 'shovel' | 'broom' | 'jar';
type Extra = 'apron' | 'collar' | 'cape' | 'stripes' | 'sash' | 'scarf' | '';
interface Dress { coats: number[]; second: number[]; legs: number; boots: number; long: number; hats: Hat[]; tools: Tool[]; extras: Extra[] }

/** Each list is walked in turn, so neighbours never match. No blue cloth: under red neon it would look purple. */
const DRESS: Record<Land, Dress> = {
  heath: { coats: [0x9c3f2a, 0x55683a, 0xb5842f, 0x2f6468, 0x6e5a48], second: [0xe8dcc6, 0x3a2a20], legs: 0x3a3028, boots: 0x2a201b, long: 0.4, hats: ['cap', 'none', 'brim', 'hood', 'none'], tools: ['staff', 'basket', 'shovel', 'lantern', 'broom'], extras: ['cape', 'apron', 'scarf', ''] },
  meadow: { coats: [0xf0e6d2, 0xc4573a, 0x6f8f3f, 0xe0b04a, 0x2f7f86], second: [0xf6efe0, 0x8a5a34], legs: 0x6b5238, boots: 0x3a2a20, long: 0.5, hats: ['straw', 'none', 'straw', 'wrap', 'cap'], tools: ['fork', 'basket', 'shovel', 'jar', 'broom'], extras: ['apron', 'sash', '', 'apron'] },
  forest: { coats: [0x4f6b38, 0x7a4a2c, 0x9c3f2a, 0x3f5a48, 0xa8843f], second: [0x2f3a26, 0xd9c49a], legs: 0x3a3226, boots: 0x2a201b, long: 0.3, hats: ['hood', 'cap', 'none', 'hood', 'brim'], tools: ['axe', 'staff', 'basket', 'lantern', 'axe'], extras: ['cape', 'scarf', 'cape', ''] },
  snow: { coats: [0xa8432c, 0x2f6468, 0xc98a3a, 0x6b4a34, 0x5a6b4a], second: [0xf4efe6, 0xe6d8c4], legs: 0x4a3a30, boots: 0x33261f, long: 0.75, hats: ['fur', 'hood', 'fur', 'cap', 'fur'], tools: ['shovel', 'axe', 'lantern', 'staff', 'basket'], extras: ['collar', 'scarf', 'collar', 'collar'] },
  desert: { coats: [0xf5ead2, 0xd98a4a, 0x2f8f90, 0xe8c98a, 0xb4532f], second: [0xc4573a, 0xf6efe0, 0x2a7f86], legs: 0xd8c4a0, boots: 0x8a6240, long: 1, hats: ['wrap', 'wrap', 'hood', 'straw', 'wrap'], tools: ['jar', 'staff', 'basket', 'jar', 'lantern'], extras: ['sash', 'cape', 'sash', 'scarf'] },
  shore: { coats: [0xe0b030, 0xf3eee2, 0xc0492e, 0x2f7f86, 0xf3eee2], second: [0xf6efe0, 0x24505a], legs: 0x35505a, boots: 0x2a2a2a, long: 0.15, hats: ['oilskin', 'none', 'cap', 'oilskin', 'wrap'], tools: ['rod', 'net', 'basket', 'lantern', 'rod'], extras: ['', 'stripes', 'scarf', 'stripes'] },
  marsh: { coats: [0x5f6b3c, 0x7a5a3c, 0xa89a5c, 0x3f5f56, 0x9c5a34], second: [0xd9c9a0, 0x2f3626], legs: 0x33382a, boots: 0x23211b, long: 0.3, hats: ['brim', 'hood', 'straw', 'none', 'brim'], tools: ['pole', 'lantern', 'net', 'basket', 'rod'], extras: ['cape', '', 'apron', 'scarf'] },
  ash: { coats: [0x6b5348, 0x9c3f2a, 0xb98a3a, 0x7f7468, 0xc4573a], second: [0x3a2a22, 0xd9b48a], legs: 0x2f2622, boots: 0x1f1814, long: 0.2, hats: ['goggles', 'cap', 'none', 'goggles', 'wrap'], tools: ['hammer', 'shovel', 'lantern', 'hammer', 'staff'], extras: ['apron', 'apron', 'scarf', 'apron'] },
};

export function person(k: Kit, r: () => number, order: number, land: Land, look: 'day' | 'dusk' | 'night', glow: number) {
  const g = new THREE.Group(), body = new THREE.Group(), night = look === 'night', d = DRESS[land], any = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)], turn = <T>(l: readonly T[], by = 0) => l[(order + by) % l.length];
  const dim = (c: number) => (night ? new THREE.Color(c).multiplyScalar(0.62).getHex() : c), flat = (c: number) => k.flat(dim(c));
  const put = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); to.add(o); return o; };
  const cyl = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n), ball = (rad: number) => new THREE.SphereGeometry(rad, 14, 10);
  const skin = k.flat(any([0xf0c8a4, 0xd9a57c, 0xb07a50, 0x7d5236, 0x5a3a28])), hair = k.flat(any([0x1d1714, 0x4a2d1b, 0x8a5a2c, 0xc4beb4, 0x9a3f22])), eye = k.flat(0x1d1714), wood = k.flat(0x6b4a30), iron = k.flat(0x8a8f94, 0.5), lamp = k.lit(look === 'day' ? 0xffc46a : night ? glow : 0xffb65c, look === 'day' ? 1.1 : 3);
  const coat = flat(turn(d.coats)), second = flat(turn(d.second)), trim = night ? k.lit(glow, 1.8) : second, leg = flat(d.legs), boot = k.flat(d.boots);

  // Four builds: slight, middling, broad and round. Some stoop.
  const build = Math.floor(r() * 4), w = [0.82, 1, 1.26, 1.18][build], tall = [1.04, 0.98, 1.05, 0.88][build] + (r() - 0.5) * 0.08, belly = build === 3 ? 0.12 : 0, stoop = r() < 0.22 ? 0.2 : 0, long = r() < d.long, hem = long ? 0.13 : 0.66;
  const shape = [[0.38 + belly * 0.4, hem], [0.35 + belly, 0.86], [0.27 + belly, 1.12], [build === 2 ? 0.37 : 0.32, 1.47], [0.23, 1.66], [0.1, 1.74]].map(([a, b]) => new THREE.Vector2(a, b));
  coat.side = THREE.DoubleSide; put(body, new THREE.LatheGeometry(shape, 16), coat, 0, 0, 0, w, 1, w * 0.8);
  put(body, cyl(0.29 + belly, 0.29 + belly, 0.09, 16), trim, 0, 1.1, 0, w, 1, w * 0.82);
  for (const s of [-1, 1]) {
    put(g, cyl(0.1, 0.1, 0.8, 8), leg, s * 0.15 * w, 0.44, 0); put(g, cyl(0.12, 0.12, 0.36, 8), boot, s * 0.15 * w, 0.18, 0); put(g, new THREE.BoxGeometry(0.19, 0.12, 0.34), boot, s * 0.15 * w, 0.06, 0.07);
    const holds = s > 0, arm = put(body, new THREE.CapsuleGeometry(0.088, 0.5, 3, 8), coat, s * 0.38 * w, 1.29, holds ? 0.12 : 0.03); arm.rotation.set(holds ? -0.55 : -0.12, 0, s * 0.2);
    put(body, ball(0.09), skin, s * 0.46 * w, holds ? 1.02 : 0.95, holds ? 0.27 : 0.08);
  }

  // Head, hair and beard.
  put(body, ball(0.23), skin, 0, 1.94, 0, 0.92, 1.08, 0.95); put(body, ball(0.04), skin, 0, 1.92, 0.225);
  for (const s of [-1, 1]) put(body, ball(0.028), eye, s * 0.085, 1.97, 0.205);
  const hat = turn(d.hats), style = Math.floor(r() * 4);
  if (hat !== 'hood' && !(style === 3 && hat === 'none')) { const c = put(body, new THREE.SphereGeometry(0.255, 14, 10, 0, 6.283, 0, 1.75), hair, 0, 1.98, -0.035); c.rotation.x = -0.3; }
  if (hat !== 'hood' && style === 1) put(body, new THREE.CapsuleGeometry(0.17, 0.3, 3, 10), hair, 0, 1.74, -0.17, 1.1, 1, 0.6);
  if (hat === 'none' && style === 2) put(body, ball(0.15), hair, 0, 2.2, -0.14);
  if (r() < 0.34) put(body, new THREE.ConeGeometry(0.16, 0.36, 10), hair, 0, 1.72, 0.17, 1.05, 1, 0.6).rotation.x = Math.PI; // turned over, not flipped: a flip shows its inside once parts are joined

  if (hat === 'straw') { const m = k.flat(dim(0xe4c069)); put(body, cyl(0.5, 0.52, 0.035, 20), m, 0, 2.12, 0); put(body, cyl(0.17, 0.24, 0.2, 14), m, 0, 2.22, 0); put(body, cyl(0.235, 0.245, 0.05, 14), second, 0, 2.15, 0); }
  if (hat === 'brim') { put(body, cyl(0.42, 0.42, 0.035, 18), boot, 0, 2.12, 0); put(body, cyl(0.17, 0.23, 0.25, 12), boot, 0, 2.24, 0); }
  if (hat === 'cap') { put(body, new THREE.SphereGeometry(0.27, 14, 8, 0, 6.283, 0, 1.4), leg, 0, 2, -0.02); put(body, new THREE.BoxGeometry(0.3, 0.03, 0.2), leg, 0, 2.06, 0.26); }
  if (hat === 'fur') { const m = k.flat(dim(0x8a6a4a), 1); put(body, cyl(0.29, 0.3, 0.2, 14), k.flat(dim(0xe6d8c4), 1), 0, 2.14, -0.03); put(body, new THREE.SphereGeometry(0.27, 14, 8, 0, 6.283, 0, 1.57), m, 0, 2.22, -0.01); for (const s of [-1, 1]) put(body, new THREE.CapsuleGeometry(0.08, 0.16, 3, 8), m, s * 0.235, 1.9, -0.02); }
  if (hat === 'wrap') { const m = second; for (const [y, rad] of [[2.07, 0.27], [2.16, 0.24], [2.23, 0.17]]) put(body, new THREE.TorusGeometry(rad * 0.72, 0.085, 8, 18), m, 0, y, -0.02).rotation.x = Math.PI / 2 - 0.15; put(body, ball(0.18), m, 0, 2.18, -0.02); put(body, new THREE.BoxGeometry(0.16, 0.5, 0.05), m, 0.1, 1.82, -0.24); }
  if (hat === 'oilskin') { const m = k.flat(dim(0xe0b030)); put(body, new THREE.SphereGeometry(0.28, 14, 8, 0, 6.283, 0, 1.5), m, 0, 2.03, -0.01); const b = put(body, cyl(0.36, 0.4, 0.04, 18), m, 0, 2.05, -0.06, 1, 1, 1.12); b.rotation.x = -0.16; }
  if (hat === 'hood') { const m = k.flat(dim(any([0x4a3a30, 0x3a4a3c, 0x5a3324]))); m.side = THREE.DoubleSide; put(body, new THREE.SphereGeometry(0.3, 18, 12, 2.6, 4.22), m, 0, 1.94, -0.04, 1, 1.05, 1); put(body, cyl(0.26, 0.4, 0.24, 14), m, 0, 1.64, 0, w, 1, 0.8); }
  if (hat === 'goggles') { for (const s of [-1, 1]) { const e = put(body, cyl(0.075, 0.075, 0.07, 10), k.lit(0xffb65c, look === 'day' ? 0.5 : 1.6), s * 0.09, 2.11, 0.2); e.rotation.x = Math.PI / 2 - 0.3; } put(body, new THREE.TorusGeometry(0.235, 0.022, 6, 18), boot, 0, 2.1, -0.01).rotation.x = Math.PI / 2 - 0.12; }

  const extra = turn(d.extras);
  if (extra === 'apron') { put(body, new THREE.BoxGeometry(0.42 * w, 0.62, 0.05), second, 0, 0.86, 0.265 * w + belly * 0.9); put(body, new THREE.BoxGeometry(0.3 * w, 0.32, 0.05), second, 0, 1.32, 0.235 * w + belly * 0.5); }
  if (extra === 'collar') { const m = k.flat(dim(0xf1ead8), 1); put(body, new THREE.TorusGeometry(0.23, 0.1, 8, 18), m, 0, 1.68, 0, w, 0.9, 1).rotation.x = Math.PI / 2; put(body, new THREE.TorusGeometry(0.37 + belly * 0.4, 0.06, 7, 18), m, 0, hem + 0.05, 0, w, w * 0.8, 1).rotation.x = Math.PI / 2; }
  if (extra === 'cape') { const m = flat(turn(d.coats, 2)); m.side = THREE.DoubleSide; put(body, new THREE.CylinderGeometry(0.27, 0.5, 1.15, 16, 1, true, 1.9, 2.5), m, 0, 1.12, -0.04, w, 1, 0.85); }
  if (extra === 'stripes') for (let i = 0; i < 4; i++) { const y = 1.2 + i * 0.12; put(body, cyl(0.3, 0.3, 0.045, 16), flat(0x24505a), 0, y, 0, w * (1 + i * 0.025), 1, w * 0.83 * (1 + i * 0.025)); }
  if (extra === 'sash') { put(body, cyl(0.3 + belly, 0.32 + belly, 0.2, 16), second, 0, 1.08, 0, w, 1, w * 0.84); put(body, new THREE.BoxGeometry(0.13, 0.55, 0.05), second, -0.16 * w, 0.8, 0.31 * w + belly); }
  if (extra === 'scarf') { put(body, new THREE.TorusGeometry(0.17, 0.075, 8, 16), second, 0, 1.71, 0.02).rotation.x = Math.PI / 2; put(body, new THREE.BoxGeometry(0.13, 0.42, 0.05), second, 0.1, 1.48, 0.27 * w); }

  // What they carry, in the hand that is held out.
  const hx = 0.46 * w, hy = 1.02, hz = 0.29, shaft = (h: number, y: number, rad = 0.028) => put(body, cyl(rad, rad * 1.15, h, 7), wood, hx, y, hz);
  switch (turn(d.tools)) {
    case 'fork': shaft(1.7, 1.05); put(body, new THREE.BoxGeometry(0.26, 0.03, 0.03), iron, hx, 1.9, hz); for (const x of [-0.12, 0, 0.12]) put(body, cyl(0.012, 0.015, 0.34, 5), iron, hx + x, 2.07, hz); break;
    case 'axe': shaft(1.05, 1.15, 0.032); put(body, new THREE.BoxGeometry(0.3, 0.2, 0.05), iron, hx + 0.13, 1.6, hz); put(body, new THREE.BoxGeometry(0.05, 0.3, 0.035), iron, hx + 0.28, 1.6, hz); break;
    case 'rod': { const p = shaft(2.7, 1.9, 0.018); p.rotation.x = 0.35; p.position.z = hz + 0.38; put(body, cyl(0.005, 0.005, 1.9, 4), k.flat(0xe8e4da), hx, 2.2, hz + 0.86); put(body, ball(0.05), k.flat(0xc0492e), hx, 1.25, hz + 0.86); break; }
    case 'net': { shaft(1.5, 1.15); put(body, new THREE.TorusGeometry(0.24, 0.02, 6, 18), wood, hx, 2.12, hz); const n = k.flat(0xcfd2c0); n.side = THREE.DoubleSide; const c = put(body, new THREE.ConeGeometry(0.23, 0.45, 12, 1, true), n, hx, 2.12, hz - 0.2); c.rotation.x = -Math.PI / 2; break; }
    case 'hammer': shaft(0.8, 1.15, 0.035); put(body, new THREE.BoxGeometry(0.4, 0.2, 0.2), iron, hx, 1.55, hz); break;
    case 'staff': shaft(2, 1); put(body, ball(0.06), wood, hx, 2.02, hz); break;
    case 'pole': shaft(3, 1.5, 0.03); break;
    case 'shovel': shaft(1.25, 1.02); put(body, new THREE.BoxGeometry(0.26, 0.34, 0.035), iron, hx, 0.28, hz); put(body, new THREE.BoxGeometry(0.17, 0.035, 0.035), wood, hx, 1.65, hz); break;
    case 'broom': shaft(1.5, 1.05); put(body, new THREE.ConeGeometry(0.17, 0.42, 9), k.flat(dim(0xd9b45c)), hx, 0.24, hz); break;
    case 'lantern': put(body, cyl(0.012, 0.012, 0.2, 5), iron, hx, 0.9, hz); put(body, cyl(0.09, 0.1, 0.22, 8), lamp, hx, 0.7, hz); for (const y of [0.57, 0.83]) put(body, cyl(0.12, 0.12, 0.035, 8), iron, hx, y, hz); break;
    case 'basket': { const m = k.flat(dim(0xb98a4e)); put(body, cyl(0.24, 0.17, 0.24, 12), m, hx * 0.6, 0.92, 0.42 + belly); for (const [x, z, c] of [[-0.09, 0.02, 0xc4573a], [0.08, 0.05, 0xe0b04a], [0, -0.08, 0x8fae4a]] as const) put(body, ball(0.09), k.flat(dim(c)), hx * 0.6 + x, 1.06, 0.42 + belly + z); break; }
    case 'jar': { const m = k.flat(dim(0xb8643c)); put(body, ball(0.2), m, hx, 0.98, hz + 0.1, 1, 1.15, 1); put(body, cyl(0.1, 0.08, 0.14, 10), m, hx, 1.23, hz + 0.1); put(body, new THREE.TorusGeometry(0.1, 0.02, 6, 14), second, hx, 1.3, hz + 0.1).rotation.x = Math.PI / 2; break; }
  }
  if (stoop) { body.rotation.x = stoop; body.position.set(0, 0.02, -0.12); }
  g.add(body); g.scale.setScalar(1.36 * tall);
  return g;
}
