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

export interface Landmark { id: string; name: string; kind: Kind; size: Size; x: number; z: number; turn: number; day: string; night: string }
export interface Person { id: string; name: string; x: number; z: number; dayJob: string; nightJob: string; line: string }
export interface Place {
  name: string; story: string; dayMood: string; nightMood: string; glow: Glow; land?: Land;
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
/** Where a landmark rests: boats on a shore float, everything else stands on the ground. */
export const restAt = (place: Pick<Place, 'hills' | 'land'>, l: Pick<Landmark, 'kind' | 'x' | 'z'>) =>
  (l.kind === 'boat' && place.land === 'shore' ? Math.max(SEA, groundAt(place, l.x, l.z)) : groundAt(place, l.x, l.z));

/** Ground height in metres at a point: the tallest hill there, with smooth sides, falling away under the sea on a shore. */
export function groundAt(place: Pick<Place, 'hills' | 'land'>, x: number, z: number): number {
  let h = 0;
  for (const hill of place.hills || []) {
    const t = Math.max(0, 1 - Math.hypot(x - hill.x, z - hill.z) / hill.radius);
    // Flat top for the inner third, so a building can stand on it.
    const s = Math.min(1, t / 0.67);
    h = Math.max(h, hill.height * s * s * (3 - 2 * s));
  }
  if (place.land === 'shore') { const t = Math.max(0, Math.min(1, (seaward(x, z) + 3) / 9)); h -= (h + 4) * t * t * (3 - 2 * t); }
  return Math.round(h * 100) / 100;
}

const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const coord = (v: unknown, pad = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error('A position is not a number');
  return Math.round(Math.max(-HALF + pad, Math.min(HALF - pad, n)) * 10) / 10;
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
  const spawn = dry(land, { x: coord(raw.spawn?.x), z: coord(raw.spawn?.z) });
  const hills = (Array.isArray(raw.hills) ? raw.hills : []).slice(0, 4).map((h: any) => ({
    x: coord(h.x, 0), z: coord(h.z, 0),
    radius: Math.max(8, Math.min(30, Number(h.radius) || 14)), height: Math.max(1, Math.min(12, Number(h.height) || 5)),
  }));
  const landmarks: Landmark[] = raw.landmarks.slice(0, 40).map((l: any, i: number) => {
    if (!KINDS.includes(l.kind)) throw new Error(`Unknown kind of landmark: ${text(l.kind, 30)}`);
    return dry(land, {
      id: id(l.id || l.name, `landmark-${i + 1}`), name: text(l.name, 60), kind: l.kind,
      size: SIZES.includes(l.size) ? l.size : 'medium', x: coord(l.x), z: coord(l.z),
      turn: Math.round((((Number(l.turn) || 0) % 360) + 360) % 360), day: text(l.day, 240), night: text(l.night, 240),
    }, l.kind === 'boat');
  });
  if (landmarks.length < 3) throw new Error('The design needs at least three landmarks');
  const people: Person[] = raw.people.slice(0, 8).map((p: any, i: number) => dry(land, {
    id: id(p.id || p.name, `person-${i + 1}`), name: text(p.name, 40), x: coord(p.x), z: coord(p.z),
    dayJob: text(p.dayJob, 80), nightJob: text(p.nightJob, 80), line: text(p.line, 200),
  }));
  const r = (l: Landmark) => RADIUS[l.kind] * SCALE[l.size];
  for (let pass = 0; pass < 240; pass++) {
    let moved = false;
    for (let i = 0; i < landmarks.length; i++) {
      const a = landmarks[i];
      const others = [...landmarks.slice(i + 1).map((b) => ({ b, need: (r(a) + r(b)) * 0.9 })), { b: null, need: r(a) + 2 }];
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
  const place: Place = {
    name: text(raw.name, 60), story: text(raw.story, 700), dayMood: text(raw.dayMood, 240), nightMood: text(raw.nightMood, 240),
    glow: GLOWS.includes(raw.glow) ? raw.glow : 'amber', land, hills, spawn,
    road: raw.road.slice(0, 10).map((p: any) => dry(land, { x: coord(p.x, 0), z: coord(p.z, 0) })), landmarks, people,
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
