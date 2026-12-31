/**
 * A DreamForge place: one layout, dressed twice (docs/gdd/08: same spot, same people, day and night).
 * Shared by the page, the local server and the job picker. Plain data, no imports.
 */
export const HALF = 40; // a place is 80 x 80 metres, centred on 0,0. North is -z.

export const KINDS = [
  'cottage', 'ruin_wall', 'arch', 'tower', 'tree', 'stall', 'well', 'pond',
  'fire', 'statue', 'cart', 'rocks', 'arena', 'tent', 'boat', 'temple', 'windmill',
] as const;
export type Kind = (typeof KINDS)[number];
export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];
export const GLOWS = ['amber', 'teal', 'red', 'green', 'white', 'blue'] as const;
export type Glow = (typeof GLOWS)[number];
/** The country a place sits in. Heath is the old default, so places saved before lands existed look as they did. */
export const LANDS = ['heath', 'meadow', 'forest', 'snow', 'desert', 'shore', 'marsh', 'ash'] as const;
export type Land = (typeof LANDS)[number];

/** Rough footprint radius in metres, used to keep things from sitting inside each other. */
export const RADIUS: Record<Kind, number> = {
  cottage: 5, ruin_wall: 3, arch: 3, tower: 5, tree: 2.5, stall: 2.5, well: 2, pond: 7,
  fire: 1.5, statue: 1.5, cart: 2, rocks: 2, arena: 11,
  tent: 3, boat: 4, temple: 7, windmill: 4,
};
export const SCALE: Record<Size, number> = { small: 0.75, medium: 1, large: 1.35 };

/** Water that crosses the whole place. Where the road meets it there is a bridge. An empty path means no river. */
export interface River { name: string; bridge: string; path: { x: number; z: number }[] }
export interface Landmark { id: string; name: string; kind: Kind; size: Size; x: number; z: number; turn: number; day: string; night: string }
export interface Person { id: string; name: string; x: number; z: number; dayJob: string; nightJob: string; line: string }
export interface Place {
  name: string; story: string; dayMood: string; nightMood: string; glow: Glow; land?: Land; river?: River;
  hills: { x: number; z: number; radius: number; height: number }[];
  spawn: { x: number; z: number }; road: { x: number; z: number }[];
  landmarks: Landmark[]; people: Person[];
}
export interface SavedPlace {
  id: string; version: number; savedAt: string; place: Place;
  /** What was asked and what the designer answered, oldest first. */
  talk: { asked: string; said: string }[];
  question: string; choices: string[];
}

const str = { type: 'string' }, num = { type: 'number' };
const obj = (properties: Record<string, unknown>) =>
  ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const point = obj({ x: num, z: num });
export const ANSWER_SCHEMA = obj({
  say: str, question: str, choices: { type: 'array', items: str },
  place: obj({
    name: str, story: str, dayMood: str, nightMood: str, glow: { type: 'string', enum: [...GLOWS] }, land: { type: 'string', enum: [...LANDS] },
    hills: { type: 'array', items: obj({ x: num, z: num, radius: num, height: num }) },
    river: obj({ name: str, bridge: str, path: { type: 'array', items: point } }),
    spawn: point, road: { type: 'array', items: point },
    landmarks: { type: 'array', items: obj({
      id: str, name: str, kind: { type: 'string', enum: [...KINDS] }, size: { type: 'string', enum: [...SIZES] },
      x: num, z: num, turn: num, day: str, night: str,
    }) },
    people: { type: 'array', items: obj({ id: str, name: str, x: num, z: num, dayJob: str, nightJob: str, line: str }) },
  }),
});

/** On a shore the sea lies to the north. This is how far past the waterline a point is, in metres; below 0 is land. */
export const SEA = -0.9;
export const seaward = (x: number, z: number) => x * -0.35 + z * -0.937 - 24;
/** Keeps boats afloat and everything else dry. */
function dry<T extends { x: number; z: number }>(land: Land, o: T, boat = false): T {
  if (land !== 'shore') return o;
  const d = seaward(o.x, o.z), want = boat ? 7.3 : -4.3;
  if (boat ? d < 7 : d > -4) { o.x = coord(o.x - 0.35 * (want - d)); o.z = coord(o.z - 0.937 * (want - d)); }
  // At the map's edge there may be no room left to go north, so go west into deeper water.
  if (boat && seaward(o.x, o.z) < 7) o.x = coord(o.x - (7.3 - seaward(o.x, o.z)) / 0.35);
  return o;
}
type Point = { x: number; z: number };
/** The river as it is drawn: corners rounded off, and both ends carried on beyond the map. */
const lines = new WeakMap<River, Point[]>();
export function riverLine(river: River | undefined): Point[] {
  if (!river || river.path.length < 2) return [];
  let line = lines.get(river);
  if (!line) {
    const p = river.path, out = (a: Point, b: Point) => { const d = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: b.x + ((b.x - a.x) / d) * 170, z: b.z + ((b.z - a.z) / d) * 170 }; };
    line = [...p];
    for (let n = 0; n < 2; n++) line = line.flatMap((a, i) => { const b = line![i + 1]; return b ? [...(i ? [] : [a]), { x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }] : [a]; });
    line = [out(line[1], line[0]), ...line, out(line[line.length - 2], line[line.length - 1])];
    lines.set(river, line);
  }
  return line;
}
/** The nearest point on the river, how far off it is, and which way the water runs there. */
export function nearRiver(river: River | undefined, x: number, z: number) {
  const best = { d: Infinity, x: 0, z: 0, dx: 1, dz: 0 };
  const line = riverLine(river);
  for (let i = 0; i + 1 < line.length; i++) {
    // Skip a stretch whose box is already further off than the best so far: this runs for every corner of the ground.
    const a = line[i], b = line[i + 1];
    if (x < Math.min(a.x, b.x) - best.d || x > Math.max(a.x, b.x) + best.d || z < Math.min(a.z, b.z) - best.d || z > Math.max(a.z, b.z) + best.d) continue;
    const vx = b.x - a.x, vz = b.z - a.z, len = vx * vx + vz * vz || 1, u = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / len));
    const px = a.x + vx * u, pz = a.z + vz * u, d = Math.hypot(x - px, z - pz);
    if (d < best.d) { best.d = d; best.x = px; best.z = pz; best.dx = vx / Math.sqrt(len); best.dz = vz / Math.sqrt(len); }
  }
  return best;
}
/** From the middle of the river to the top of its bank, in metres. */
export const BANK = 5;
/** The road as it is drawn: a smooth curve through its points, the same one three.js draws (centripetal Catmull-Rom). */
export function roadLine(road: Point[], steps = 400): Point[] {
  if (road.length < 2) return [...road];
  const n = road.length, beyond = (a: Point, b: Point) => ({ x: 2 * a.x - b.x, z: 2 * a.z - b.z }), out: Point[] = [];
  for (let s = 0; s <= steps; s++) {
    const at = (s / steps) * (n - 1), i = Math.min(n - 2, Math.floor(at)), u = at - i;
    const p1 = road[i], p2 = road[i + 1], p0 = i > 0 ? road[i - 1] : beyond(p1, p2), p3 = i + 2 < n ? road[i + 2] : beyond(p2, p1);
    const gap = (a: Point, b: Point) => Math.sqrt(Math.hypot(a.x - b.x, a.z - b.z));
    let d0 = gap(p0, p1), d1 = gap(p1, p2), d2 = gap(p2, p3);
    if (d1 < 1e-4) d1 = 1; if (d0 < 1e-4) d0 = d1; if (d2 < 1e-4) d2 = d1;
    const axis = (k: 'x' | 'z') => {
      const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
      const t1 = ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1) * d1, t2 = ((c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2) * d1;
      return b + t1 * u + (-3 * b + 3 * c - 2 * t1 - t2) * u * u + (2 * b - 2 * c + t1 + t2) * u * u * u;
    };
    out.push({ x: axis('x'), z: axis('z') });
  }
  return out;
}
/** The parts of the road that are over the river, so the parts that need a bridge. */
export const roadOverWater = (place: Pick<Place, 'road' | 'river'>) => (place.river ? roadLine(place.road).filter((p) => nearRiver(place.river, p.x, p.z).d < BANK - 0.3) : []);
/** True when the road really gets from one bank to the other. */
export function hasBridge(place: Pick<Place, 'road' | 'river'>): boolean {
  if (!place.river) return false;
  const sides = new Set(roadLine(place.road).map((p) => { const n = nearRiver(place.river, p.x, p.z); return n.d < BANK - 0.3 ? 0 : Math.sign((p.x - n.x) * -n.dz + (p.z - n.z) * n.dx); }));
  return sides.has(1) && sides.has(-1);
}
/** Moves something to the nearest spot on the map that `fits`. True if it had to move. */
function settle(o: Point, fits: (x: number, z: number) => boolean): boolean {
  if (fits(o.x, o.z)) return false;
  for (let far = 0.5; far < HALF * 3; far += 0.5) for (let i = 0; i < 32; i++) {
    const x = coord(o.x + Math.cos((i / 32) * 6.2832) * far), z = coord(o.z + Math.sin((i / 32) * 6.2832) * far);
    if (fits(x, z)) { o.x = x; o.z = z; return true; }
  }
  return false;
}
/** Dry land: this far from the middle of the river, and back from the sea on a shore. */
const onLand = (land: Land, river: River | undefined, need: number) => (x: number, z: number) => (land !== 'shore' || seaward(x, z) <= -4) && nearRiver(river, x, z).d >= need;
/** Where a person really stands: beside a building or the water, never inside either. */
export function standing(place: Place, p: Point): Point {
  const o = { x: p.x, z: p.z }, dryHere = onLand(place.land ?? 'heath', place.river, BANK);
  settle(o, (x, z) => dryHere(x, z) && place.landmarks.every((l) => l.kind === 'arena' || Math.hypot(x - l.x, z - l.z) >= RADIUS[l.kind] * SCALE[l.size] + 0.5));
  return o;
}
/** Boats lie along the river, clear of each other and of the bridge. */
function moor(river: River, road: Point[], boats: Landmark[]) {
  const line = riverLine(river), spots: (Point & { turn: number })[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5);
    for (let k = 0; k < n; k++) spots.push({ x: Math.round((a.x + ((b.x - a.x) * k) / n) * 10) / 10, z: Math.round((a.z + ((b.z - a.z) * k) / n) * 10) / 10, turn: (Math.round((Math.atan2(-(b.z - a.z), b.x - a.x) * 180) / Math.PI) + 360) % 360 });
  }
  const bridge = roadOverWater({ road, river }), crossed = (p: Point) => bridge.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 9);
  const taken: Point[] = [];
  for (const l of boats) {
    const free = spots.filter((p) => Math.abs(p.x) <= HALF - 2 && Math.abs(p.z) <= HALF - 2 && !crossed(p) && taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 10));
    const best = free.sort((a, b) => Math.hypot(a.x - l.x, a.z - l.z) - Math.hypot(b.x - l.x, b.z - l.z))[0];
    if (!best) throw new Error(`Too much for the space: there is no room on the river for ${l.name}`);
    Object.assign(l, best); taken.push(best);
  }
}
/** Where a landmark rests: boats float where there is water, everything else stands on the ground. */
export const restAt = (place: Pick<Place, 'hills' | 'land' | 'river'>, l: Pick<Landmark, 'kind' | 'x' | 'z'>) =>
  (l.kind === 'boat' && (place.land === 'shore' || riverLine(place.river).length) ? Math.max(SEA, groundAt(place, l.x, l.z)) : groundAt(place, l.x, l.z));

/** Ground height in metres at a point: the tallest hill there, with smooth sides, falling away under the sea or a river. */
export function groundAt(place: Pick<Place, 'hills' | 'land' | 'river'>, x: number, z: number): number {
  let h = 0;
  for (const hill of place.hills || []) {
    const t = Math.max(0, 1 - Math.hypot(x - hill.x, z - hill.z) / hill.radius);
    // Flat top for the inner third, so a building can stand on it.
    const s = Math.min(1, t / 0.67);
    h = Math.max(h, hill.height * s * s * (3 - 2 * s));
  }
  if (place.land === 'shore') { const t = Math.max(0, Math.min(1, (seaward(x, z) + 3) / 9)); h -= (h + 4) * t * t * (3 - 2 * t); }
  if (place.river) { const t = Math.max(0, Math.min(1, (BANK - nearRiver(place.river, x, z).d) / 3)); h -= Math.max(0, h + 2.4) * t * t * (3 - 2 * t); }
  return Math.round(h * 100) / 100;
}

const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const coord = (v: unknown, pad = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error('A position is not a number');
  return Math.round(Math.max(-HALF + pad, Math.min(HALF - pad, n)) * 10) / 10 || 0; // never -0, which a saved file cannot hold
};
const slug = (v: unknown) => text(v, 40).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Checks what the designer sent, trims it, keeps it on the map and moves overlapping things apart. */
export function cleanPlace(raw: any): Place {
  if (!raw || !Array.isArray(raw.landmarks) || !Array.isArray(raw.people) || !Array.isArray(raw.road)) throw new Error('The design came back incomplete');
  const used = new Set<string>();
  const id = (v: unknown, fallback: string) => {
    const base = slug(v) || fallback;
    let out = base;
    for (let n = 2; used.has(out); n++) out = `${base}-${n}`;
    used.add(out);
    return out;
  };
  const land: Land = LANDS.includes(raw.land) ? raw.land : 'heath';
  const path = (Array.isArray(raw.river?.path) ? raw.river.path : []).slice(0, 8).map((p: any) => ({ x: coord(p.x, 0), z: coord(p.z, 0) }));
  const river: River | undefined = path.length > 1 ? { name: text(raw.river.name, 40) || 'The River', bridge: text(raw.river.bridge, 40) || 'The Bridge', path } : undefined;
  const spawn = dry(land, { x: coord(raw.spawn?.x), z: coord(raw.spawn?.z) }); settle(spawn, onLand(land, river, BANK + 2));
  const road: Point[] = raw.road.slice(0, 10).map((p: any) => dry(land, { x: coord(p.x, 0), z: coord(p.z, 0) }));
  for (const p of road) settle(p, onLand(land, river, BANK + 1));
  const hills = (Array.isArray(raw.hills) ? raw.hills : []).slice(0, 4).map((h: any) => ({
    x: coord(h.x, 0), z: coord(h.z, 0),
    radius: Math.max(8, Math.min(30, Number(h.radius) || 14)), height: Math.max(1, Math.min(12, Number(h.height) || 5)),
  }));
  const landmarks: Landmark[] = raw.landmarks.slice(0, 40).map((l: any, i: number) => {
    if (!KINDS.includes(l.kind)) throw new Error(`Unknown kind of landmark: ${text(l.kind, 30)}`);
    return dry(land, {
      id: id(l.id || l.name, `landmark-${i + 1}`), name: text(l.name, 60), kind: l.kind,
      size: SIZES.includes(l.size) ? l.size : 'medium', x: coord(l.x), z: coord(l.z),
      turn: Math.round((((Number(l.turn) || 0) % 360) + 360) % 360) % 360, day: text(l.day, 240), night: text(l.night, 240),
    }, l.kind === 'boat');
  });
  if (landmarks.length < 3) throw new Error('The design needs at least three landmarks');
  const people: Person[] = raw.people.slice(0, 8).map((p: any, i: number) => dry(land, {
    id: id(p.id || p.name, `person-${i + 1}`), name: text(p.name, 40), x: coord(p.x), z: coord(p.z),
    dayJob: text(p.dayJob, 80), nightJob: text(p.nightJob, 80), line: text(p.line, 200),
  }));
  for (const p of people) settle(p, onLand(land, river, BANK + 0.6));
  const r = (l: Landmark) => RADIUS[l.kind] * SCALE[l.size], afloat = (l: Landmark) => l.kind === 'boat' && !!river && land !== 'shore';
  if (river) moor(river, road, landmarks.filter(afloat));
  for (let pass = 0; pass < 240; pass++) {
    let moved = false;
    for (let i = 0; i < landmarks.length; i++) {
      const a = landmarks[i];
      if (afloat(a)) continue;
      if (river && a.kind !== 'boat' && settle(a, onLand(land, river, BANK + r(a)))) moved = true;
      const others = [...landmarks.slice(i + 1).filter((b) => !afloat(b)).map((b) => ({ b, need: (r(a) + r(b)) * 0.9 })), { b: null, need: r(a) + 2 }];
      for (const { b, need } of others) {
        const to = b ?? spawn;
        let dx = a.x - to.x, dz = a.z - to.z, d = Math.hypot(dx, dz);
        if (d >= need) continue;
        if (d < 0.01) { dx = Math.cos(i * 2.4); dz = Math.sin(i * 2.4); d = 1; }
        const push = (need - Math.min(d, need)) / (b ? 2 : 1) + 0.1;
        a.x = coord(a.x + (dx / d) * push); a.z = coord(a.z + (dz / d) * push);
        if (b) { b.x = coord(b.x - (dx / d) * push); b.z = coord(b.z - (dz / d) * push); dry(land, b, b.kind === 'boat'); }
        dry(land, a, a.kind === 'boat');
        moved = true;
      }
    }
    if (!moved) break;
  }
  for (let i = 0; i < landmarks.length; i++) for (let j = i + 1; j < landmarks.length; j++) {
    const a = landmarks[i], b = landmarks[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) < (r(a) + r(b)) * 0.6) throw new Error(`Too much for the space: ${a.name} and ${b.name} sit inside each other`);
  }
  for (const l of landmarks) if (river && l.kind !== 'boat' && nearRiver(river, l.x, l.z).d < BANK - 1 + r(l) * 0.9) throw new Error(`Too much for the space: ${l.name} stands in the river`);
  const place: Place = {
    name: text(raw.name, 60), story: text(raw.story, 700), dayMood: text(raw.dayMood, 240), nightMood: text(raw.nightMood, 240),
    glow: GLOWS.includes(raw.glow) ? raw.glow : 'amber', land, ...(river ? { river } : {}), hills, spawn,
    road, landmarks, people,
  };
  if (!place.name) throw new Error('The place has no name');
  return place;
}

/** Night words are written for the neon city, so old-world night gets its own line. */
export const OLD_NIGHT = 'The same place by moonlight, with the lamps lit.';

/** House rule, 2026-12-31: no purple anywhere. */
export const hasPurple = (v: unknown) =>
  /\b(purpl\w*|violet\w*|lavender|lilac|magenta|mauve|amethyst|indigo|plum-colou?red|fuchsia)\b/i.test(JSON.stringify(v));

const quat = (deg: number): [number, number, number, number] => {
  const half = (deg * Math.PI) / 360;
  return [0, Math.sin(half), 0, Math.cos(half)];
};

/** The objects of the game's own scene format (src/engine/contracts/scene-format.ts), one list per world. */
export function sceneObjects(place: Place, mode: 'day' | 'night') {
  return [
    { id: 'ground', name: 'Ground', type: 'ground' as const, position: [0, 0, 0] as [number, number, number], rotation: quat(0), scale: [HALF * 2, 1, HALF * 2] as [number, number, number] },
    // Hills are not a type the scene format has yet; the full shape is in the place file beside this one.
    { id: 'spawn', name: 'Spawn', type: 'spawn_point' as const, position: [place.spawn.x, groundAt(place, place.spawn.x, place.spawn.z), place.spawn.z] as [number, number, number], rotation: quat(0), scale: [1, 1, 1] as [number, number, number] },
    ...place.landmarks.map((l) => ({
      id: l.id, name: l.name, type: 'custom' as const, position: [l.x, restAt(place, l), l.z] as [number, number, number], rotation: quat(l.turn),
      scale: [SCALE[l.size], SCALE[l.size], SCALE[l.size]] as [number, number, number], properties: { profileId: `${l.kind}-${mode}`, tag: 'landmark' },
    })),
    ...place.people.map((p) => ({
      id: p.id, name: p.name, type: 'custom' as const, position: [p.x, groundAt(place, p.x, p.z), p.z] as [number, number, number], rotation: quat(0),
      scale: [1, 1, 1] as [number, number, number], properties: { profileId: `npc-${mode}`, tag: 'npc' },
    })),
  ];
}
