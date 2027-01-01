import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DreamHero, EMBER_BEAT, MYTHOS_OPTIONS, emberAt } from '../src/engine/characters/dream-hero.ts';

/** A small stand-in for the boss: a hip bone, and one mesh for each material the fire touches or must leave alone. */
function bossRig() {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'DEF-hips';
  root.add(hips);
  const part = (name: string, colour: number) => {
    const material = new THREE.MeshStandardMaterial({ color: colour });
    material.name = name;
    root.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), material));
    return material;
  };
  return { root, visor: part('visor', 0x200000), seam: part('seam', 0xa01010), plate: part('plate', 0x101012) };
}
const idle = () => new THREE.AnimationClip('Idle_Torch_Loop', 1, [new THREE.NumberKeyframeTrack('DEF-hips.position[x]', [0, 1], [0, 0])]);
const boss = () => {
  const rig = bossRig();
  return { ...rig, hero: new DreamHero({ scene: rig.root, animations: [idle()] } as any, MYTHOS_OPTIONS) };
};
/** The same boss without the fire: the steady glow he had before it. */
const steady = () => {
  const rig = bossRig();
  new DreamHero({ scene: rig.root, animations: [idle()] } as any, { ...MYTHOS_OPTIONS, embers: false }).update(1 / 60, 0, null);
  return rig;
};
/** Stand still for `seconds`, reading one number every frame. */
function watch(hero: DreamHero, seconds: number, read: () => number): number[] {
  const seen: number[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    hero.update(1 / 60, 0, null);
    seen.push(read());
  }
  return seen;
}
const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
/** The light a material gives off, weighed the way the arena's bloom weighs it. */
const lightOf = (m: THREE.MeshStandardMaterial) => (0.299 * m.emissive.r + 0.587 * m.emissive.g + 0.114 * m.emissive.b) * m.emissiveIntensity;

test('the fire beats like a heart: it rises, rests, and comes round again on the beat', () => {
  const heats = Array.from({ length: 6000 }, (_, i) => emberAt(i / 100).heat);
  const rest = Math.min(...heats);
  const peak = Math.max(...heats);
  assert.ok(rest > 0.5 && peak < 2.5, `heat runs ${rest} to ${peak}`);
  assert.ok(peak / rest > 1.4, `the peak is only ${peak / rest} times the rest: too little to read as a beat`);
  for (const t of [0.1, 0.5, 1.3, 7.7]) assert.ok(Math.abs(emberAt(t).heat - emberAt(t + EMBER_BEAT).heat) < 1e-9, `beat repeats at ${t}`);
});

test('the beat loops without a seam: a thousandth of a second apart the fire is almost the same', () => {
  let worst = 0;
  for (let i = 0; i < 6000; i++) worst = Math.max(worst, Math.abs(emberAt((i + 1) / 1000).heat - emberAt(i / 1000).heat));
  assert.ok(worst < 0.02, `the biggest step in a millisecond is ${worst}`);
});

test('the fire runs hotter in colour on the beat: at its top it is more orange than half a beat before and after', () => {
  for (let beat = 0; beat < 7; beat++) {
    let top = beat * EMBER_BEAT;
    for (let t = top; t < (beat + 1) * EMBER_BEAT; t += 0.01) if (emberAt(t).heat > emberAt(top).heat) top = t;
    for (const away of [-0.5, 0.5]) {
      const lift = emberAt(top).orange - emberAt(top + away * EMBER_BEAT).orange;
      assert.ok(lift > 0.2, `beat ${beat}: the top is only ${lift} more orange than ${away} of a beat away`);
    }
  }
});

test('the fire drifts all the way between red and orange', () => {
  const oranges = Array.from({ length: 3000 }, (_, i) => emberAt(i / 100).orange);
  assert.ok(Math.min(...oranges) >= 0 && Math.max(...oranges) <= 1);
  assert.ok(Math.min(...oranges) < 0.15 && Math.max(...oranges) > 0.85, `orange runs ${Math.min(...oranges)} to ${Math.max(...oranges)}`);
});

test('Myth@s is alive at rest: untouched, his visor and blade edges swell on every beat', () => {
  const { hero, visor } = boss();
  watch(hero, 3, () => 0);
  for (let beat = 0; beat < 5; beat++) {
    const swell = spread(watch(hero, EMBER_BEAT, () => visor.emissiveIntensity));
    assert.ok(swell > 0.8, `beat ${beat} swells his visor by only ${swell}`);
  }
});

test('between beats he burns as bright as he does without the fire: the beat only adds', () => {
  const plain = steady();
  const { hero, visor } = boss();
  const lights = watch(hero, 12, () => lightOf(visor));
  assert.ok(Math.abs(Math.min(...lights) / lightOf(plain.visor) - 1) < 0.01, `his dimmest is ${Math.min(...lights) / lightOf(plain.visor)} of his steady light`);
});

test('the slow drift changes his colour, not his light: a rest in the red and a rest in the orange are as bright', () => {
  const { hero, visor } = boss();
  const rests: { light: number; green: number }[] = [];
  for (let beat = 0; beat < 7; beat++) {
    const seen = watch(hero, EMBER_BEAT, () => lightOf(visor));
    const green = visor.emissive.g / visor.emissive.r;
    rests.push({ light: Math.min(...seen), green });
  }
  const lights = rests.map((r) => r.light);
  assert.ok(spread(rests.map((r) => r.green)) > 0.03, 'the drift should show between these rests');
  assert.ok(spread(lights) / Math.max(...lights) < 0.01, `rests differ in light by ${spread(lights) / Math.max(...lights)}`);
});

test('his fire moves between red and orange, and never toward purple', () => {
  const { hero, visor } = boss();
  const greens: number[] = [];
  watch(hero, 14, () => {
    const { r, g, b } = visor.emissive;
    assert.ok(r >= g && g >= b, `warm fire only: ${r} ${g} ${b}`);
    greens.push(g);
    return g;
  });
  assert.ok(spread(greens) > 0.05, `red to orange moves the green by ${spread(greens)}`);
});

test('by day his red thread still smoulders, and burns brighter at night', () => {
  const day = boss();
  const byDay = watch(day.hero, 4, () => day.seam.emissiveIntensity);
  assert.ok(Math.min(...byDay) > 0.1, `thread by day falls to ${Math.min(...byDay)}`);
  const night = boss();
  night.hero.setNight(true, true);
  const byNight = watch(night.hero, 4, () => night.seam.emissiveIntensity);
  assert.ok(Math.min(...byNight) > Math.max(...byDay), 'night is brighter than day at every moment');
});

test('when he falls his heart stops, and it beats again if he rises', () => {
  const plain = steady();
  const { hero, visor } = boss();
  watch(hero, 3, () => 0);
  const fallen = (seconds: number) => {
    const seen: number[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      hero.update(1 / 60, 0, null, { move: 'fall', time: i / 60 });
      seen.push(lightOf(visor) / lightOf(plain.visor));
    }
    return seen;
  };
  fallen(2); // the last beat dies away
  const still = fallen(4);
  assert.ok(spread(still) < 0.01, `a fallen boss still beats by ${spread(still)}`);
  assert.ok(Math.abs(still[0] - 1) < 0.01, `he settles to ${still[0]} of his steady glow`);
  watch(hero, 2, () => 0);
  assert.ok(spread(watch(hero, EMBER_BEAT, () => visor.emissiveIntensity)) > 0.8, 'risen, his fire should beat again');
});

test('his plate takes no fire of its own', () => {
  const { hero, plate } = boss();
  assert.equal(spread(watch(hero, 3, () => plate.emissiveIntensity * plate.emissive.r)), 0);
});

test('the other heroes keep their steady light', () => {
  const rig = bossRig();
  const hero = new DreamHero({ scene: rig.root, animations: [idle()] } as any, { clips: { idle: 'Idle_Torch_Loop' } });
  assert.equal(spread(watch(hero, 3, () => rig.visor.emissiveIntensity)), 0);
  assert.equal(Math.max(...watch(hero, 3, () => rig.seam.emissiveIntensity)), 0, 'thread is dark by day');
});

test('with reduced motion his fire holds steady at the glow and colour he has without it, and follows the setting live', () => {
  const plain = steady();
  // the browser's own answer to "does this person ask for less motion?", which stays live after it is handed out
  const setting = { matches: true };
  const browser = globalThis as { matchMedia?: unknown };
  const had = browser.matchMedia;
  browser.matchMedia = (query: string) => {
    assert.equal(query, '(prefers-reduced-motion: reduce)');
    return setting;
  };
  try {
    const { hero, visor, seam } = boss();
    const held = watch(hero, 4, () => visor.emissiveIntensity);
    assert.equal(spread(held), 0);
    assert.equal(held[0], plain.visor.emissiveIntensity);
    assert.deepEqual(visor.emissive.toArray(), plain.visor.emissive.toArray());
    assert.ok(seam.emissiveIntensity > 0.1, 'steady does not mean dark');
    setting.matches = false; // the setting is turned off while the arena is open
    assert.ok(spread(watch(hero, EMBER_BEAT, () => visor.emissiveIntensity)) > 0.8, 'with the setting off his fire should beat');
    setting.matches = true; // and on again
    watch(hero, 0.1, () => 0);
    assert.equal(spread(watch(hero, 2, () => visor.emissiveIntensity)), 0, 'with the setting back on it should hold steady again');
  } finally {
    if (had === undefined) delete browser.matchMedia;
    else browser.matchMedia = had;
  }
});
