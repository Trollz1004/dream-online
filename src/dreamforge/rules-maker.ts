/**
 * Makes a place from one line of text with plain rules. No AI, no network, no cost.
 * It reads the words it knows: the country (snow, desert, coast...), the plan (camp, castle, market...) and the things in it.
 * builtFrom() claims only the words that are really there in the finished place.
 * The same line always gives the same place.
 */
import { type Glow, type Kind, type Land, type Landmark, type Person, type Place, type Size, BANK, RADIUS, SCALE, cleanPlace, hasBridge, nearRiver } from './place.ts';

type Rnd = () => number;
function seeded(text: string): Rnd {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5) | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
}
const pick = <T>(r: Rnd, a: readonly T[]) => a[Math.floor(r() * a.length)];

/** Words that say what country it is. The first that matches wins. */
const COUNTRY: [RegExp, Land][] = [
  [/\b(volcan(o|oes|ic)|lava|ash(es|en)?|cinders?|burnt|burning|scorched|magma)\b/i, 'ash'],
  [/\b(snow\w*|ice|icy|frozen|frost\w*|winter|glaciers?|arctic|tundra|blizzard)\b/i, 'snow'],
  [/\b(deserts?|dunes?|sand\w*|oasis|canyons?|mesas?|sun-?baked|arid)\b/i, 'desert'],
  [/\b(marsh\w*|swamps?|bogs?|fens?|mire|bayou|reeds?)\b/i, 'marsh'],
  [/\b(harbou?rs?|sea|seaside|ocean|coast\w*|shores?|bay|docks?|beach\w*|island|lighthouses?|ports?|fishing|sail\w*|pirates?|ships?)\b/i, 'shore'],
  [/\b(forests?|woods?|woodland|jungle|grove|pines?|timber|logging)\b/i, 'forest'],
  [/\b(farm\w*|meadows?|orchards?|garden\w*|fields?|spring|summer|green|pasture|vineyards?|windmills?|mills?)\b/i, 'meadow'],
  [/\b(moors?|heath|highlands?|autumn|hills?|quarry|mountains?|cliffs?)\b/i, 'heath'],
  [/\b(dragons?|infernal)\b/i, 'ash'], // only when nothing else says where it is
];
type Plan = 'road' | 'ring' | 'street' | 'scatter' | 'camp' | 'keep' | 'temple' | 'quay';
const PLAN: [RegExp, Plan][] = [
  [/\b(camps?|bandits?|nomads?|tents?|caravans?|expedition)\b/i, 'camp'],
  [/\b(castles?|keeps?|forts?|fortress|citadels?|walled|kingdom)\b/i, 'keep'],
  [/\b(temples?|shrines?|sacred|holy|monastery|pilgrim\w*|gods?|crypt|graveyard)\b/i, 'temple'],
  [/\b(harbou?rs?|docks?|ports?|quay|fishing|pirates?|ships?|boats?)\b/i, 'quay'],
  [/\b(city|town|street|quarter|capital)\b/i, 'street'],
  [/\b(farm\w*|hamlet|ranch|orchards?|vineyards?|homestead)\b/i, 'scatter'],
  [/\b(markets?|bazaar|square|fair|festival|arenas?|duels?|circle|ring)\b/i, 'ring'],
  [/\b(village|road|crossroads|inn)\b/i, 'road'],
];
/** Things people name, and what each one adds. */
export const WORDS: { re: RegExp; kind: Kind; n: number; size?: Size; names: string[]; day: string; night: string }[] = [
  { re: /\b(temples?|shrines?|monastery|sanctuary|crypt)\b/i, kind: 'temple', n: 1, size: 'large', names: ['The House of Steps', 'The Listening Hall', 'Old Mercy'], day: 'Tall columns and a door that is never shut.', night: 'White columns with light on every step.' },
  { re: /\b(towers?|castles?|keeps?|forts?|fortress|lighthouses?|spires?|citadels?|watchtowers?)\b/i, kind: 'tower', n: 1, size: 'large', names: ['The Long Watch', 'Old Stonehand', 'The Last Lamp', 'The Tall Excuse'], day: 'Weathered stone, taller than anything near it.', night: 'A lit tower that can be seen for miles.' },
  { re: /\b(windmills?|mills?|farm\w*|grain|wheat)\b/i, kind: 'windmill', n: 1, size: 'large', names: ['Grindwell', 'The Slow Sails', 'Four Arms'], day: 'Wide sails, turning when they feel like it.', night: 'A white turbine with a line of light on each blade.' },
  { re: /\b(lakes?|ponds?|mere|water\w*|marsh|swamps?|oasis|well-?springs?)\b/i, kind: 'pond', n: 1, size: 'large', names: ['The Still Water', 'Glass Mere', 'The Cold Pool', 'Heron Water'], day: 'Flat water with the sky in it.', night: 'Black water holding every light upside down.' },
  { re: /\b(boats?|ships?|harbou?rs?|docks?|ports?|fishing|sail\w*|pirates?|fleet)\b/i, kind: 'boat', n: 3, names: ['The Patient Oar', 'Second Tide', 'Little Thunder', 'The Dry Joke'], day: 'Paint worn thin where the ropes run.', night: 'A dark hull with one warm lamp.' },
  { re: /\b(markets?|bazaar|traders?|shops?|merchants?|fair|stalls?|festival)\b/i, kind: 'stall', n: 6, names: ['The Early Table', 'Salt and Rope', 'The Copper Scale', 'Second Bell', 'The Loud Corner', 'Last Price'], day: 'Goods laid out under patched cloth.', night: 'A bright counter with steam rising.' },
  { re: /\b(arenas?|battles?|battlefield|boss|duels?|fight|stadium|training)\b/i, kind: 'arena', n: 1, size: 'medium', names: ['The Ring', 'Oathground', 'The Bent Circle'], day: 'Packed earth inside a ring of old columns.', night: 'The same ring under floodlights.' },
  { re: /\b(ruins?|ruined|abandoned|ancient|lost|fallen|forgotten|haunted|graveyard)\b/i, kind: 'ruin_wall', n: 6, names: ['The Half Wall', 'Nobody’s Door', 'The Leaning Stones', 'Old Boundary', 'The Quiet Corner', 'What Stayed Up'], day: 'Walls with the roof long gone.', night: 'Low walls with a thin line of light.' },
  { re: /\b(gates?|arch|archway|walls?|walled|kingdom|entrance)\b/i, kind: 'arch', n: 1, size: 'large', names: ['The Open Gate', 'Traveller’s Arch', 'The First Door'], day: 'A stone arch with nothing left to guard.', night: 'A gateway edged in light.' },
  { re: /\b(trees?|orchards?|grove|garden|oaks?|pines?)\b/i, kind: 'tree', n: 8, names: ['The Crooked Tree', 'Windward', 'The Old Tall One', 'Three Crows', 'Bent Back'], day: 'Roots in the path and birds overhead.', night: 'Branches lit from below.' },
  { re: /\b(statues?|gods?|heroes|hero|king|queen|monument|sacred|holy)\b/i, kind: 'statue', n: 2, size: 'large', names: ['The One Who Stayed', 'The Patient Beast'], day: 'Worn smooth where hands have touched it.', night: 'Stone with light at its feet.' },
  { re: /\b(tents?|camps?|bandits?|nomads?|caravans?|circus|expedition)\b/i, kind: 'tent', n: 5, names: ['The Patched One', 'Red Flap', 'Quiet Canvas', 'The Leaking Tent', 'Captain’s Corner'], day: 'Canvas, rope and somebody’s boots outside.', night: 'A pop-up shelter glowing from within.' },
  { re: /\b(camps?|camp-?fires?|fires?|forge|smith\w*|bandits?|dragons?)\b/i, kind: 'fire', n: 2, names: ['The Shared Fire', 'Ember Post', 'The Warm Stones'], day: 'A fire someone never lets go out.', night: 'A pool of warm light.' },
  { re: /\b(mountains?|cliffs?|rocky|rocks?|quarry|mines?|mining|canyons?|stones?)\b/i, kind: 'rocks', n: 6, size: 'large', names: ['The Shoulder', 'Split Rock', 'The Heap', 'Grey Teeth', 'Old Knuckle', 'The Sitting Stone'], day: 'Boulders warm from the sun.', night: 'Hard shapes at the edge of the light.' },
];
const RIVER = /\b(rivers?|riverside|streams?|brooks?|creeks?|bridges?|fords?|canals?|rapids|ferry|crossing|lava flow)\b/i;
export const RIVERS = ['The Long Cold', 'Eelwater', 'The Hurry', 'Slow Annie', 'The Silver Mile'];
export const BRIDGES = ['Nobody’s Toll', 'The Old Crossing', 'Wet Boots Bridge', 'The Humped One'];
const HILL = /\b(hills?|hilltop|cliffs?|mountains?|ridge|high|highlands?|peak|above|top)\b/i;
const EMPTY = /\b(abandoned|empty|nobody (lives|visits|comes|left)|deserted|haunted|lonely|silent|forgotten)\b/i;
const GLOW: [RegExp, Glow][] = [[/\b(blood|war|battle|dragons?|lava|volcan\w+|boss|bandits?)\b/i, 'red'], [/\b(snow\w*|holy|moon|ghosts?|haunted|sacred)\b/i, 'white'], [/\b(ice|frozen|winter|night|storm)\b/i, 'blue'], [/\b(sea|lake|harbou?r|water|fish\w*|river|marsh|port|coast)\b/i, 'teal'], [/\b(forest|swamp|garden|poison|jungle|orchard|farm)\b/i, 'green']];
/** Every name here is our own. The tests hold a list of famous names from other worlds and check each one against it. */
export const PEOPLE = ['Bram Ostler', 'Ilse Marrow', 'Teck Varley', 'Oda Finch', 'Corley Hask', 'Mab Thistle', 'Joss Pellow', 'Wyn Sedge', 'Pim Ashlar', 'Nell Cobb', 'Dov Harrow', 'Sanna Reeve'];
const JOBS: [string, string, string][] = [
  ['Mends what other people break.', 'Runs the late repair shop.', 'It was fine until you leaned on it.'],
  ['Sells whatever came in this morning.', 'Works the bright counter.', 'Fresh. Mostly.'],
  ['Keeps count of who arrives.', 'Watches the door.', 'You’re the third today. The other two were lost.'],
  ['Remembers the old names of things.', 'Tells them to anyone awake.', 'That stone had a name once. So did the hole.'],
  ['Feeds everyone, asked or not.', 'Runs the all-night kitchen.', 'Sit. You look like weather.'],
];
export const HOUSES = ['Low House', 'The Blue Door', 'Widow’s Step', 'The Lean', 'Two Chimneys', 'Baker’s End', 'The Narrow One', 'Halfway', 'The Good Roof', 'Cobbler’s', 'Aunt’s', 'The Late Lamp'];
/** Plain odd country words, not the grand ones every fantasy world has used. */
export const FIRST: Record<Land, string[]> = {
  heath: ['Dunnock', 'Burrel', 'Tarrow', 'Cobble', 'Wether', 'Haggle'], meadow: ['Dilly', 'Haycock', 'Tansy', 'Butter', 'Bumble', 'Oatmeal'], forest: ['Burdock', 'Owlet', 'Toadsel', 'Mossop', 'Acorn', 'Fernie'],
  snow: ['Mitten', 'Rime', 'Flurry', 'Icicle', 'Shiver', 'Woolly'], desert: ['Parch', 'Saffron', 'Tamarisk', 'Squint', 'Dusty', 'Melon'], shore: ['Gannet', 'Cockle', 'Brine', 'Winkle', 'Bollard', 'Barnacle'],
  marsh: ['Midge', 'Bogbean', 'Puddle', 'Sedgy', 'Newt', 'Squelch'], ash: ['Clinker', 'Smoulder', 'Grate', 'Singe', 'Tongs', 'Kettle'],
};
export const LAST: Record<Land, string[]> = {
  heath: ['rigg', 'garth', 'stile', 'wick'], meadow: ['croft', 'ham', 'acre', 'churn'], forest: ['shaw', 'holt', 'nook', 'copse'], snow: ['garth', 'stoop', 'lee', 'thaw'],
  desert: ['jar', 'shade', 'stair', 'awning'], shore: ['staithe', 'wharf', 'hythe', 'strand'], marsh: ['walk', 'landing', 'plank', 'hythe'], ash: ['kiln', 'hob', 'vent', 'shelf'],
};
const NEON: Record<Land, Glow> = { heath: 'amber', meadow: 'green', forest: 'teal', snow: 'blue', desert: 'amber', shore: 'teal', marsh: 'green', ash: 'red' };
const MOOD: Record<Land, string> = {
  heath: 'Low sun on stone and slate, and someone already at work.', meadow: 'Warm thatch, tall grass, and a gate nobody shuts.', forest: 'Green light under tall pines, and smoke above the roofs.', snow: 'Deep snow, bright windows, and your breath in the air.',
  desert: 'White heat on clay walls, and shade worth paying for.', shore: 'Salt wind, bright paint, and gulls arguing over nothing.', marsh: 'Houses on legs, and mist that never quite leaves.', ash: 'Black ground, red cracks, and a mountain that is still awake.',
};

const has = (kind: Kind) => (p: Place) => p.landmarks.some((l) => l.kind === kind);
const on = (...lands: Land[]) => (p: Place) => lands.includes(p.land ?? 'heath');
/**
 * Words the page may claim, each with a check on the finished place. Other words only steer the result
 * (a dragon means a volcano, but no dragon is drawn), so they are never listed as built from.
 */
const DRAWN: [RegExp, (p: Place) => boolean][] = [
  [/\b(volcan(?:o|oes|ic)|lava|ash|burnt|scorched)\b/gi, on('ash')],
  [/\b(snowy?|ice|icy|frozen|frost\w*|winter|arctic|tundra)\b/gi, on('snow')],
  [/\b(deserts?|dunes?|sand\w*)\b/gi, on('desert')],
  [/\b(marsh\w*|swamps?|bogs?|fens?|reeds?)\b/gi, on('marsh')],
  [/\b(sea|seaside|ocean|coast\w*|shores?|bay|beach\w*|harbou?rs?|ports?)\b/gi, on('shore')],
  [/\b(lighthouses?)\b/gi, (p) => on('shore')(p) && has('tower')(p)],
  [/\b(forests?|woods?|woodland|pines?)\b/gi, on('forest')],
  [/\b(farm\w*|meadows?|fields?|pasture)\b/gi, on('meadow')],
  [/\b(moors?|heath)\b/gi, on('heath')],
  [/\b(mountains?)\b/gi, (p) => !on('shore', 'marsh', 'meadow')(p)],
  [/\b(hills?|hilltop|highlands?)\b/gi, (p) => p.hills.length > 0],
  [/\b(rivers?|riverside|streams?|brooks?|creeks?)\b/gi, (p) => !!p.river],
  [/\b(bridges?)\b/gi, hasBridge],
  [/\b(villages?|towns?|city|hamlet|street)\b/gi, (p) => p.landmarks.filter((l) => l.kind === 'cottage').length > 2],
  [/\b(castles?|keeps?|forts?|fortress|citadels?|walled)\b/gi, (p) => has('tower')(p) && has('ruin_wall')(p) && has('arch')(p)],
  [/\b(towers?|watchtowers?|spires?)\b/gi, has('tower')],
  [/\b(temples?|shrines?|monastery)\b/gi, has('temple')],
  [/\b(windmills?|mills?)\b/gi, has('windmill')],
  [/\b(lakes?|ponds?|mere|oasis)\b/gi, has('pond')],
  [/\b(boats?|ships?)\b/gi, has('boat')],
  [/\b(markets?|bazaar|stalls?)\b/gi, has('stall')],
  [/\b(arenas?)\b/gi, has('arena')],
  [/\b(ruins?|ruined|abandoned)\b/gi, has('ruin_wall')],
  [/\b(gates?|arch|archway)\b/gi, has('arch')],
  [/\b(trees?|orchards?|grove)\b/gi, has('tree')],
  [/\b(statues?|monument)\b/gi, has('statue')],
  [/\b(camps?|tents?)\b/gi, has('tent')],
  [/\b(camp-?fires?|fires?)\b/gi, has('fire')],
  [/\b(rocky|rocks?|stones?|boulders?)\b/gi, has('rocks')],
];
/** The words in a line that are really there in the place, in the order they were typed. */
export function wordsDrawn(line: string, place: Place): string[] {
  const hits = new Map<string, number>();
  for (const [re, there] of DRAWN) if (there(place)) for (const m of line.slice(0, 400).matchAll(re)) hits.set(m[0].toLowerCase(), Math.min(hits.get(m[0].toLowerCase()) ?? 999, m.index));
  return [...hits].sort((a, b) => a[1] - b[1]).map(([w]) => w);
}

/** What to make when not one word means anything here: the best-looking places, never a dull one. */
const SHOWPIECES = ['a harbour with a lighthouse and boats', 'a frozen castle by a river', 'a desert market around an oasis', 'a forest temple by a stream', 'a farm with a windmill by a river', 'a fishing port with a market', 'a village under a volcano with a bridge', 'a temple in the snow', 'a camp by a lake in the forest'];
const steers = (text: string) => [...COUNTRY, ...PLAN].some(([re]) => re.test(text)) || [...WORDS.map((w) => w.re), RIVER, HILL, EMPTY].some((re) => re.test(text));
/** The showpiece this line gets because none of its words are known, or null. `last` is the one shown before, which is never repeated. */
export const insteadOf = (line: string, last: string | null = null) => { const text = line.trim().slice(0, 400); return steers(text) ? null : pick(seeded(text.toLowerCase()), SHOWPIECES.filter((s) => s !== last)); };

/** One honest sentence for the page: what the place was built from. */
export function builtFrom(line: string, place: Place, instead = insteadOf(line)): string {
  const drawn = wordsDrawn(line, place);
  if (instead) return `I can’t draw those words yet, so here is ${instead} instead. Built by rules, not AI`;
  return drawn.length ? `Built by rules, not AI, from: ${drawn.slice(0, 7).join(', ')}` : 'I can’t draw those words themselves yet, so this is my nearest guess. Built by rules, not AI';
}

export function placeFromLine(line: string, instead = insteadOf(line)): Place {
  const typed = line.trim().slice(0, 400);
  // A crowded line can ask for more than fits. Then the least important things are left out.
  for (let fewer = 0; ; fewer++) try {
    // What was typed is in the seed, so the same showpiece still comes out different for a different line.
    const place = design(instead ?? line, fewer, instead ? `${instead}|${typed}` : typed);
    if (instead) place.story = `None of the words “${typed}” were known, so this is ${instead}.`;
    // Words asked for water: a layout where the road does not get across is not good enough.
    if (place.river && !hasBridge(place)) throw new Error('The road does not reach the far bank');
    return place;
  } catch (e) { if (fewer > 20) throw e; }
}

function design(line: string, fewer: number, seed: string): Place {
  const text = line.trim().slice(0, 400), r = seeded(seed.toLowerCase());
  const land: Land = COUNTRY.find(([re]) => re.test(text))?.[1] ?? pick(r, ['meadow', 'forest', 'shore', 'heath'] as const);
  const plan: Plan = PLAN.find(([re]) => re.test(text))?.[1] ?? pick(r, ['road', 'ring', 'street', 'scatter'] as const);
  const found = WORDS.filter((w) => w.re.test(text) && !(w.kind === 'pond' && land === 'shore'));
  const empty = EMPTY.test(text), high = HILL.test(text), side = r() < 0.5 ? -1 : 1;
  const landmarks: Omit<Landmark, 'id'>[] = [];
  const add = (kind: Kind, size: Size, x: number, z: number, name: string, day: string, night: string, turn = Math.round((r() - 0.5) * 70)) => landmarks.push({ name, kind, size, x, z, turn, day, night });

  // The centrepiece. What was asked for comes first; otherwise something that suits the plan.
  const order: Kind[] = plan === 'temple' ? ['temple', 'tower', 'statue', 'arch'] : ['tower', 'temple', 'arena', 'windmill', 'arch', 'statue', 'pond'];
  const fallback: Record<Plan, Kind> = { road: 'tower', ring: 'statue', street: 'arch', scatter: 'windmill', camp: 'fire', keep: 'tower', temple: 'temple', quay: 'tower' };
  const word = (k: Kind) => WORDS.find((w) => w.kind === k)!;
  const hero = order.map((k) => found.find((w) => w.kind === k)).find(Boolean) ?? word(fallback[plan]);
  const at: Record<Plan, [number, number]> = { road: [side * (6 + r() * 8), -22], ring: [0, -2], street: [0, -27], scatter: [side * 15, -20], camp: [0, 0], keep: [0, -10], temple: [0, -18], quay: [side * 17, -9] };
  let [hx, hz] = at[plan]; if (land === 'shore') hz = Math.max(hz, -15); if (plan === 'camp' && hero.kind !== 'fire') [hx, hz] = [side * 8, -26];
  // A river runs from one side to the other, between the way in and the centrepiece, so the road always has to cross it.
  const wet = RIVER.test(text), size = RADIUS[hero.kind] * (hero.kind === 'fire' ? 1 : SCALE.large), cross = land !== 'shore' && (plan === 'road' || plan === 'street' || plan === 'scatter') ? 3 : 11, sway = (r() - 0.5) * 12;
  const river = wet ? { name: pick(r, RIVERS), bridge: pick(r, BRIDGES), path: [{ x: -40, z: cross - 6 + sway }, { x: -20, z: cross + 4 + sway * 0.5 }, { x: 0, z: cross }, { x: 20, z: cross - 3 - sway * 0.5 }, { x: 40, z: cross + 4 - sway }] } : undefined;
  if (wet) hz = Math.min(hz, nearRiver(river, hx, cross).z - BANK - 4 - size);
  const hills: Place['hills'] = [];
  if ((high || plan === 'keep') && hero.kind !== 'pond' && hero.kind !== 'arena') hills.push({ x: hx, z: hz, radius: plan === 'keep' ? 29 : 22, height: plan === 'keep' ? 4 : 6 + r() * 4 });
  add(hero.kind, hero.kind === 'fire' ? 'medium' : 'large', hx, hz, pick(r, hero.names), hero.day, hero.night, 0);

  // Homes, set out the way the plan says.
  const homes: [number, number, number][] = []; // x, z, turn
  const facing = (x: number, z: number, tx: number, tz: number) => (Math.atan2(tx - x, tz - z) * 180) / Math.PI;
  const ringed = (n: number, rad: number, cx: number, cz: number, from = 0.5, sweep = 5.4) => { for (let i = 0; i < n; i++) { const a = from + (i / Math.max(1, n - 1)) * sweep, x = cx + Math.sin(a) * rad, z = cz + Math.cos(a) * rad; homes.push([x, z, facing(x, z, cx, cz)]); } };
  if (plan === 'road') for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, x = s * (11 + r() * 4); homes.push([x, 24 - i * 8, s < 0 ? 62 + r() * 30 : 268 + r() * 30]); }
  if (plan === 'ring') ringed(7, hero.kind === 'arena' ? 25 : 20, hx, hz);
  if (plan === 'street') for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1; homes.push([s * (9.5 + (i > 7 ? 11 : 0)), 22 - Math.floor(i / 2) * 11 + (i > 7 ? 22 : 0), s < 0 ? 90 : 270]); }
  if (plan === 'scatter') for (const [x, z] of [[-side * 14, 12], [side * 24, 10], [-side * 26, -14]]) homes.push([x, z, facing(x, z, 0, 14)]);
  if (plan === 'keep') { for (const [x, z] of [[-26, 16], [27, 14], [-14, 23], [30, -4], [-29, -4]]) homes.push([x, z, facing(x, z, 0, 14)]); }
  if (plan === 'temple') for (const s of [-1, 1]) homes.push([s * 27, 8, s < 0 ? 90 : 270], [s * 24, 23, s < 0 ? 110 : 250]);
  if (plan === 'quay') for (let i = 0; i < 6; i++) { const x = -27 + i * 11, z = (land === 'shore' ? -9 : -4) - x * 0.36 + (i % 2) * 3; if (Math.hypot(x - hx, z - hz) > 12) homes.push([x, z, 200 + r() * 20 - (land === 'shore' ? 180 : 0)]); }
  const firstHouse = Math.floor(r() * HOUSES.length);
  // With a river, nothing tall may stand between the way in and the bridge.
  homes.filter(([x, z]) => !wet || x < 5 || z < 6).slice(0, empty ? 3 : 12).forEach(([x, z, turn], i) => {
    const name = HOUSES[(firstHouse + i) % HOUSES.length];
    if (empty) add('ruin_wall', 'large', x, z, name, 'One wall and an empty doorway.', 'A dark gap between two lights.', turn);
    else add('cottage', plan === 'street' ? 'medium' : pick(r, ['small', 'medium', 'medium', 'large'] as const), x, z, name, 'A lived-in place, with its door left open.', 'A lit front with someone still inside.', turn);
  });
  // What gives the plan its shape.
  if (plan === 'camp') { const t = word('tent'); for (let i = 0; i < 7; i++) { const a = 0.45 + i * 0.9, x = Math.sin(a) * 13, z = Math.cos(a) * 13; add('tent', pick(r, ['medium', 'medium', 'large'] as const), x, z, t.names[i % t.names.length], t.day, t.night, facing(x, z, 0, 0)); } }
  if (plan === 'keep') { const w = word('ruin_wall'); for (const [x, z, turn] of [[-15, -4, 90], [15, -4, 90], [-15, -16, 90], [15, -16, 90], [-8, 4, 0], [8, 4, 0]]) add('ruin_wall', 'large', x, z, 'The Outer Wall', w.day, w.night, turn); if (hero.kind !== 'arch') add('arch', 'large', 0, 6, 'The Open Gate', word('arch').day, word('arch').night, 0); for (const s of [-1, 1]) add('tower', 'small', s * 17, 5, s < 0 ? 'The West Stair' : 'The East Stair', word('tower').day, word('tower').night, 0); }
  if (plan === 'temple') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add('statue', 'medium', s * 6.5, 4 + i * 9, ['The One Who Stayed', 'The Patient Beast', 'Old Listener'][i], word('statue').day, word('statue').night, s < 0 ? 90 : 270);
  if (plan === 'quay' && land === 'shore') { const b = word('boat'); for (let i = 0; i < 4; i++) add('boat', pick(r, ['medium', 'large'] as const), -31 + i * 12.5, -35, b.names[i], b.day, b.night, 60 + r() * 60); }

  // Anything else the words asked for, each kind kept together in its own part of the map.
  const spots = land === 'shore' ? [[side * 24, 14], [-side * 22, 24], [-side * 27, 5], [side * 13, 30], [side * 30, 1], [side * 8, 8]] : [[-side * 24, -14], [side * 24, 14], [-side * 22, 26], [side * 29, -8], [-side * 8, -31], [side * 13, 30]];
  let s = 0;
  for (const w of found) {
    if (w === hero || (w.kind === 'tent' && plan === 'camp') || (w.kind === 'boat' && plan === 'quay' && land === 'shore') || (w.kind === 'arch' && plan === 'keep') || (w.kind === 'statue' && plan === 'temple')) continue;
    const middle = w.kind === 'stall' && plan === 'ring', [cx, cz] = middle ? [hx, hz + 2] : spots[s++ % spots.length], names = [...w.names];
    for (let i = 0; i < w.n; i++) {
      const spread = middle ? 10 : w.kind === 'tree' ? 11 : w.kind === 'stall' ? 7 : 8, a = (i / w.n) * 6.28 + r() * 0.6, d = w.n === 1 ? 0 : spread * (0.65 + r() * 0.45), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      add(w.kind, w.size ?? pick(r, ['small', 'medium', 'medium'] as const), x, z, names.splice(Math.floor(r() * names.length), 1)[0] ?? w.names[i % w.names.length], w.day, w.night, middle ? facing(x, z, cx, cz) : undefined);
    }
  }
  // Small things that make it lived in.
  const small: [Kind, string, string, string][] = [['well', 'The Deep Well', 'Cold water and a worn rope.', 'Water moving in the light.'], ['cart', 'Somebody’s Cart', 'Half unloaded.', 'Parked, with the lamps on.'], ['fire', 'The Corner Fire', 'Low flames, three stones.', 'A lamp on a post.'], ['tree', 'The Meeting Tree', 'Everyone knows it.', 'Lit from below.'], ['rocks', 'The Old Pile', 'Nobody moved them.', 'A dark edge.']];
  small.forEach(([k, n, d, t]) => { if (landmarks.length < 27 && !landmarks.some((l) => l.kind === k)) add(k, 'medium', (r() < 0.5 ? -1 : 1) * (5 + r() * 16), (r() - 0.3) * 40, n, d, t); });
  if (fewer) landmarks.splice(Math.max(4, landmarks.length - fewer));

  // The road goes in from the south, and nothing may stand on it.
  const bend = plan === 'road' || plan === 'scatter' ? -side * (3 + r() * 5) : 0, stop = hz + size + 2;
  const road = [{ x: 0, z: 39 }, { x: 0, z: 27 }, { x: bend, z: 27 - (27 - stop) * 0.4 }, { x: bend * 0.4 + hx * 0.3, z: 27 - (27 - stop) * 0.75 }, { x: hx, z: stop }];

  // More trees or rocks than names: a repeat gets a word in front, so no two labels match.
  const taken = new Set<string>();
  for (const l of landmarks) {
    const base = l.name.replace(/^The /, '');
    for (const w of ['Far', 'Little', 'Old', 'Lost', 'Last', 'Low', 'High']) if (taken.has(l.name)) l.name = `${w} ${base}`;
    taken.add(l.name);
  }

  // People stand by the road near the way in, where you meet them first; the rest are at work further on.
  const people: Omit<Person, 'id'>[] = [], firstPerson = Math.floor(r() * PEOPLE.length), firstJob = Math.floor(r() * JOBS.length), crowd = empty ? 1 : plan === 'street' || plan === 'ring' ? 6 : 5;
  const near = landmarks.filter((l) => ['stall', 'cottage', 'tower', 'tent', 'temple', 'well', 'fire', 'windmill'].includes(l.kind));
  for (let i = 0; i < crowd; i++) {
    const [dayJob, nightJob, say] = JOBS[(i + firstJob) % JOBS.length], l = near.splice(Math.floor(r() * near.length), 1)[0];
    const [x, z] = i < 2 || !l ? [[3.6, 21], [-3.4, 17.5]][i % 2] : [l.x * 0.78, l.z + (l.z < 0 ? 5 : -4)];
    people.push({ name: PEOPLE[(firstPerson + i * 5) % PEOPLE.length], x, z, dayJob, nightJob, line: say });
  }
  return cleanPlace({
    name: pick(r, FIRST[land]) + pick(r, LAST[land]),
    story: `Made from your words: “${text}”.`,
    dayMood: empty ? `${MOOD[land].split(',')[0]}, and nobody to ask.` : MOOD[land],
    nightMood: 'The same place after dark, lit and awake.',
    glow: GLOW.find(([re]) => re.test(text))?.[1] ?? NEON[land],
    land, river, hills, spawn: { x: 0, z: 35 }, road, landmarks, people,
  });
}
