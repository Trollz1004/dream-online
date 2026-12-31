import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGES, FIRST, HOUSES, LAST, PEOPLE, RIVERS, WORDS, placeFromLine } from '../src/dreamforge/rules-maker.ts';

/** Well-known places and people from other companies' games, books and films. Add to it whenever one is spotted. */
const PLACES = `winterfell ironforge sunwell stormwind orgrimmar undercity silvermoon dalaran ashenvale stonetalon winterspring moonglade stranglethorn goldshire darkshire westfall redridge duskwood
  thunderbluff darnassus gilneas lordaeron stromgarde menethil booty bay gadgetzan everlook ratchet frosthold honorhold thrallmar shattrath stormheim highmountain ironhold shadowmoon coldarra icecrown dragonblight grizzlyhills
  whiterun winterhold dawnstar solitude riften falkreath markarth windhelm morthal riverwood ravenrock blackreach helgen rorikstead ivarstead balmora vivec morrowind skyrim cyrodiil daggerfall skingrad bruma anvil kvatch coldharbour
  rivendell lothlorien mirkwood isengard edoras rohan gondor mordor hobbiton bywater bree buckland rohirrim helmsdeep minastirith osgiliath erebor dale laketown moria weathertop greyhavens
  kingslanding highgarden dragonstone oldtown riverrun harrenhal greywater greywaterwatch castlerock casterlyrock sunspear stormsend pyke eastwatch westwatch castleblack hardhome barrowton deepwoodmotte whiteharbor lannisport gulltown saltpans oldstones
  neverwinter waterdeep baldursgate candlekeep silverymoon icewinddale greyhawk ravenloft saltmarsh phandalin barovia luskan elturel daggerford highmoon evermeet
  tristram lutgholein kurast harrogath caldeum kyovashad westmarch wortham sanctuary
  hogwarts hogsmeade ravenclaw godricshollow azkaban narnia cairparavel toadhall innsmouth arkham dunwich sleepyhollow
  novigrad oxenfurt kaermorhen vizima toussaint velen skellige ravenholm cityseventeen megaton diamondcity goodsprings
  kakariko hyrule lonlon goron gerudo lurelin hateno midgar kalm nibelheim gongaga junon wutai balamb lindblum zanarkand besaid
  limgrave stormveil caelid leyndell anorlondo firelink majula yharnam lordran drangleic haligtree
  freeport qeynos kelethin felwithe halas rivervale highkeep highhold oggok kaladim kelpfast lumbridge varrock falador ardougne draynor camelot avalon
  queensdale lionsarch divinitysreach rata hoelbrak ascalon ebonhawke redcliffe haven skyhold denerim orzammar ostagar kirkwall lothering honnleath
  emondsfield tarvalon whitecloaks caemlyn cairhien ankhmorpork lancre bespin tatooine anchorhead moseisley brightwall bowerstone albion oakvale bloodstone
  velia heidel calpheon altinova duvencrune grana trent keplan florin olvia tarif valencia epheria`.split(/\s+/);
const PEOPLE_KNOWN = ['frodo baggins', 'samwise gamgee', 'jon snow', 'arya stark', 'ned stark', 'bran stark', 'robb stark', 'tyrion lannister', 'geralt', 'geralt of rivia', 'yennefer', 'ciri', 'perrin aybara', 'rand althor', 'mat cauthon', 'nynaeve', 'harry potter', 'ron weasley', 'luna lovegood', 'neville longbottom', 'link', 'zelda', 'lara croft', 'jaina proudmoore', 'varian wrynn', 'anduin wrynn', 'thrall', 'sylvanas windrunner', 'deckard cain', 'drizzt', 'elminster', 'katniss everdeen', 'peeta mellark', 'bilbo baggins', 'aragorn', 'legolas', 'gimli', 'jace wayland', 'clary fray', 'sebastian penhallow', 'kvothe', 'lyra belacqua', 'cloud strife', 'corrin', 'lydia', 'nell trent', 'tess durbeyfield'];
const plain = (s: string) => s.toLowerCase().replace(/^the /, '').replace(/[^a-z]/g, '');
/** The same word, or one letter away from it. */
function near(a: string, b: string) {
  if (a === b) return true;
  if (b.length < 7 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
const famous = (name: string, list: string[]) => list.find((f) => near(plain(name), plain(f)));

test('DreamForge names: the check itself catches a famous name, spelled right or one letter off', () => {
  for (const bad of ['Winterfell', 'Ironforge', 'The Sunwell', 'Winterfall', 'Highkeep']) assert.ok(famous(bad, PLACES), bad);
  assert.equal(famous('Clinkerhob', PLACES), undefined);
});

test('DreamForge names: no place name we can make belongs to another world', () => {
  let n = 0;
  // Every first half with every last half, whichever country it is from, so moving a word later stays safe.
  for (const a of Object.values(FIRST).flat()) for (const b of Object.values(LAST).flat()) { n++; assert.equal(famous(a + b, PLACES), undefined, a + b); }
  assert.ok(n > 1000);
});

test('DreamForge names: no landmark, river, bridge or person is borrowed', () => {
  const base = [...HOUSES, ...RIVERS, ...BRIDGES, ...WORDS.flatMap((w) => w.names)];
  const made = new Set(base);
  // And the ones that really come out, with the words put in front of repeats.
  for (const line of ['castle', 'temple by a river', 'harbour with boats', 'camp', 'market arena', 'forest trees rocks ruins', 'farm', 'city gate statue']) for (let i = 0; i < 12; i++) placeFromLine(`${line} ${i}`).landmarks.forEach((l) => made.add(l.name));
  for (const name of made) assert.equal(famous(name, PLACES), undefined, name);
  for (const name of PEOPLE) { assert.equal(famous(name, PEOPLE_KNOWN), undefined, name); for (const part of name.split(' ')) assert.ok(!PEOPLE_KNOWN.includes(part.toLowerCase()), name); }
});
