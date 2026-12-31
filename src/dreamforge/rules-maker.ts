/**
 * Makes a place from one line of text with plain rules. No AI, no network, no cost.
 * It reads the words it knows (lake, tower, market, ruins...), lays the place out, and fills in the rest.
 * The same line always gives the same place.
 */
import { type Glow, type Kind, type Landmark, type Person, type Place, type Size, cleanPlace } from './place.ts';

type Rnd = () => number;
function seeded(text: string): Rnd {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5) | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
}
const pick = <T>(r: Rnd, a: readonly T[]) => a[Math.floor(r() * a.length)];

/** Words people type, and what each one adds. The first match of each kind sets its count. */
const WORDS: { re: RegExp; kind: Kind; n: number; size?: Size; names: string[]; day: string; night: string }[] = [
  { re: /\b(towers?|castles?|keeps?|forts?|fortress|lighthouses?|spires?|citadels?|watchtowers?)\b/i, kind: 'tower', n: 1, size: 'large', names: ['The Long Watch', 'Old Stonehand', 'The Last Lamp', 'Highkeep'], day: 'Weathered stone, taller than anything near it.', night: 'A lit tower that can be seen for miles.' },
  { re: /\b(lakes?|ponds?|mere|harbou?rs?|sea|rivers?|bay|docks?|shores?|fishing|water|island|marsh|swamp|ferry|boats?)\b/i, kind: 'pond', n: 1, size: 'large', names: ['The Still Water', 'Glass Mere', 'The Cold Pool', 'Heron Water'], day: 'Flat water with the sky in it.', night: 'Black water holding every light upside down.' },
  { re: /\b(markets?|bazaar|traders?|shops?|merchants?|fair|stalls?|festival)\b/i, kind: 'stall', n: 5, names: ['The Early Table', 'Salt and Rope', 'The Copper Scale', 'Second Bell', 'The Loud Corner'], day: 'Goods laid out under patched cloth.', night: 'A bright counter with steam rising.' },
  { re: /\b(arenas?|battles?|battlefield|boss|duels?|fight|stadium|training)\b/i, kind: 'arena', n: 1, size: 'medium', names: ['The Ring', 'Oathground', 'The Broken Circle'], day: 'Packed earth inside a ring of old columns.', night: 'The same ring under floodlights.' },
  { re: /\b(ruins?|ruined|temples?|abandoned|ancient|lost|fallen|forgotten|haunted|graveyard|crypt)\b/i, kind: 'ruin_wall', n: 5, names: ['The Half Wall', 'Nobody’s Door', 'The Leaning Stones', 'Old Boundary', 'The Quiet Corner'], day: 'Walls with the roof long gone.', night: 'Low walls with a thin line of light.' },
  { re: /\b(gates?|bridge|arch|archway|walls?|walled|city|kingdom|entrance)\b/i, kind: 'arch', n: 1, size: 'large', names: ['The Open Gate', 'Traveller’s Arch', 'The First Door'], day: 'A stone arch with nothing left to guard.', night: 'A gateway edged in light.' },
  { re: /\b(forests?|woods?|woodland|trees?|orchards?|grove|jungle|garden|farms?)\b/i, kind: 'tree', n: 9, names: ['The Crooked Tree', 'Windward', 'The Old Tall One', 'Three Crows', 'Bent Back'], day: 'Bare branches and long shadows.', night: 'Branches lit from below.' },
  { re: /\b(statues?|shrines?|gods?|heroes|hero|king|queen|monument|sacred|holy)\b/i, kind: 'statue', n: 2, size: 'large', names: ['The One Who Stayed', 'The Patient Beast'], day: 'Worn smooth where hands have touched it.', night: 'Stone with light at its feet.' },
  { re: /\b(camps?|fires?|forge|smith|bandits?|volcano|dragons?|lava)\b/i, kind: 'fire', n: 3, names: ['The Shared Fire', 'Ember Post', 'The Warm Stones'], day: 'A fire someone never lets go out.', night: 'A pool of warm light.' },
  { re: /\b(mountains?|cliffs?|rocky|rocks?|quarry|mines?|canyon|desert|stone)\b/i, kind: 'rocks', n: 6, size: 'large', names: ['The Shoulder', 'Split Rock', 'The Heap', 'Grey Teeth'], day: 'Boulders warm from the sun.', night: 'Hard shapes at the edge of the light.' },
];
const HILL = /\b(hills?|cliffs?|mountains?|ridge|high|peak|valley|above|top)\b/i;
const EMPTY = /\b(abandoned|empty|nobody|deserted|haunted|lonely|silent)\b/i;
const GLOWS: [RegExp, Glow][] = [[/\b(sea|lake|harbou?r|water|fish\w*|river|ice|frozen|marsh)\b/i, 'teal'], [/\b(blood|war|battle|dragons?|lava|volcano|boss)\b/i, 'red'], [/\b(forest|swamp|garden|poison|jungle|orchard)\b/i, 'green'], [/\b(snow|holy|moon|ghosts?|haunted)\b/i, 'white']];
const PEOPLE = ['Bram Ostler', 'Ilse Marrow', 'Teck Varley', 'Oda Finch', 'Corrin Hale', 'Mab Thistle', 'Joss Penhallow', 'Wyn Sedge'];
const JOBS: [string, string, string][] = [
  ['Mends what other people break.', 'Runs the late repair shop.', 'It was fine until you leaned on it.'],
  ['Sells whatever came in this morning.', 'Works the bright counter.', 'Fresh. Mostly.'],
  ['Keeps count of who arrives.', 'Watches the door.', 'You’re the third today. The other two were lost.'],
  ['Remembers the old names of things.', 'Tells them to anyone awake.', 'That stone had a name once. So did the hole.'],
];
const HOUSES = ['Low House', 'The Blue Door', 'Widow’s Step', 'The Lean', 'Two Chimneys', 'Baker’s End', 'The Narrow One'];

export function placeFromLine(line: string): Place {
  const text = line.trim().slice(0, 400), r = seeded(text.toLowerCase());
  const found = WORDS.filter((w) => w.re.test(text));
  const landmarks: Omit<Landmark, 'id'>[] = [];
  const add = (kind: Kind, size: Size, x: number, z: number, name: string, day: string, night: string, turn = Math.round((r() - 0.5) * 70)) => landmarks.push({ name, kind, size, x, z, turn, day, night });

  // One centrepiece to the north, in sight of the arriving traveller.
  const order: Kind[] = ['tower', 'arena', 'arch', 'statue', 'pond'];
  const hero = order.map((k) => found.find((w) => w.kind === k)).find(Boolean) ?? WORDS[r() < 0.6 ? 0 : 5];
  const side = r() < 0.5 ? -1 : 1, hx = side * (6 + r() * 8), hz = -20 - r() * 7;
  const hills: Place['hills'] = [];
  if (HILL.test(text) && hero.kind !== 'pond' && hero.kind !== 'arena') hills.push({ x: hx, z: hz, radius: 20, height: 5 + r() * 4 });
  add(hero.kind, 'large', hx, hz, pick(r, hero.names), hero.day, hero.night, 0);

  // What the words asked for, each kind kept together in its own part of the map.
  const spots = [[-side * 23, -10], [side * 21, 8], [-side * 20, 20], [side * 27, -4], [-side * 6, -31], [side * 16, 26]];
  let s = 0;
  for (const w of found) {
    if (w === hero) continue;
    const [cx, cz] = spots[s++ % spots.length], names = [...w.names];
    for (let i = 0; i < w.n; i++) {
      const spread = w.kind === 'tree' ? 11 : w.kind === 'stall' ? 7 : 8, a = (i / w.n) * 6.28 + r(), d = w.n === 1 ? 0 : spread * (0.55 + r() * 0.6);
      add(w.kind, w.size ?? pick(r, ['small', 'medium', 'medium'] as const), cx + Math.cos(a) * d, cz + Math.sin(a) * d, names.splice(Math.floor(r() * names.length), 1)[0] ?? w.names[i % w.names.length], w.day, w.night);
    }
  }
  // Houses along the road, unless the line says nobody lives there.
  const empty = EMPTY.test(text), houses = empty ? 2 : 5, firstHouse = Math.floor(r() * HOUSES.length);
  for (let i = 0; i < houses; i++) {
    const z = 24 - i * 9.5, x = (i % 2 ? 1 : -1) * (10.5 + r() * 4);
    if (empty) add('ruin_wall', 'large', x, z, HOUSES[i], 'One wall and an empty doorway.', 'A dark gap between two lights.');
    else add('cottage', pick(r, ['small', 'medium', 'medium', 'large'] as const), x, z, HOUSES[(firstHouse + i) % HOUSES.length], 'Slate roof, thick walls, a door left open.', 'A lit front with someone still inside.', x < 0 ? 60 + r() * 30 : 270 + r() * 30);
  }
  // Small things that make it lived in.
  const small: [Kind, string, string, string][] = [['well', 'The Deep Well', 'Cold water and a worn rope.', 'Water moving in the light.'], ['cart', 'Somebody’s Cart', 'Half unloaded.', 'Parked, with the lamps on.'], ['fire', 'The Corner Fire', 'Low flames, three stones.', 'A lamp on a post.'], ['tree', 'The Meeting Tree', 'Everyone knows it.', 'Lit from below.'], ['rocks', 'The Old Pile', 'Nobody moved them.', 'A dark edge.']];
  small.forEach(([k, n, d, t]) => { if (landmarks.length < 26 && !(found.some((w) => w.kind === k))) add(k, 'medium', (r() - 0.5) * 44, (r() - 0.35) * 44, n, d, t); });

  // More trees or rocks than names: a repeat gets a word in front, so no two labels match.
  const taken = new Set<string>();
  for (const l of landmarks) {
    const base = l.name.replace(/^The /, '');
    for (const word of ['Far', 'Little', 'Old', 'Lost', 'Last', 'Low', 'High']) if (taken.has(l.name)) l.name = `${word} ${base}`;
    taken.add(l.name);
  }

  const people: Omit<Person, 'id'>[] = [], firstPerson = Math.floor(r() * PEOPLE.length);
  const near = landmarks.filter((l) => ['stall', 'cottage', 'tower', 'arch', 'well'].includes(l.kind));
  for (let i = 0; i < (empty ? 1 : 3) && near.length; i++) {
    const l = near.splice(Math.floor(r() * near.length), 1)[0], [dayJob, nightJob, say] = JOBS[(i + Math.floor(r() * 4)) % JOBS.length];
    people.push({ name: PEOPLE[(firstPerson + i * 3) % PEOPLE.length], x: l.x * 0.8, z: l.z + 5, dayJob, nightJob, line: say });
  }
  const first = ['Ash', 'Raven', 'Cinder', 'Hollow', 'Stone', 'Winter', 'Lantern', 'Thorn', 'Iron', 'Marrow', 'Ember', 'Grey'];
  const wet = found.some((w) => w.kind === 'pond');
  const last = wet ? ['mere', 'water', 'haven', 'ferry'] : HILL.test(text) ? ['crag', 'fell', 'rise', 'watch'] : ['hold', 'stead', 'wick', 'cross', 'gate'];
  const roadBend = -side * (3 + r() * 5);
  return cleanPlace({
    name: pick(r, first) + pick(r, last),
    story: `Made from your words: “${text}”.`,
    dayMood: empty ? 'Low sun, long shadows, and nobody to ask.' : 'Low sun on stone and slate, and someone already at work.',
    nightMood: 'The same place after dark, lit and awake.',
    glow: GLOWS.find(([re]) => re.test(text))?.[1] ?? 'amber',
    hills, spawn: { x: 0, z: 35 },
    road: [{ x: 0, z: 39 }, { x: 0, z: 26 }, { x: roadBend, z: 12 }, { x: roadBend * 0.4, z: -2 }, { x: hx * 0.5, z: -12 }, { x: hx, z: hz + (hero.kind === 'pond' ? 14 : 7) }],
    landmarks, people,
  });
}
