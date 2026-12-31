import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (path: string) => fs.readFileSync(path, 'utf8');
const screen = read('src/ui/fight-screen/FightScreen.tsx');
const css = read('src/ui/fight-screen/fight-screen.css');
const shader = read('src/ui/fight-screen/orb-glass.ts');
const arena = read('src/ui/AaaVisualWorldCanvas.tsx');

test('every picture the fight screen asks for is in the repo, as a real webp', () => {
  const icons = [...(arena + read('src/engine/combat/blade-skills.ts')).matchAll(/icon: '(\w+)'/g)].map((m) => `skill-${m[1]}`);
  assert.equal(new Set(icons).size, 10, icons.join());
  const frames = ['bar', 'boss', 'panel'].flatMap((piece) => [`${piece}-day`, `${piece}-night`]);
  for (const name of [...icons, ...frames]) {
    const bytes = fs.readFileSync(`public/assets/ui/${name}.webp`);
    assert.equal(bytes.toString('latin1', 8, 12), 'WEBP', name);
  }
  assert.equal(fs.readFileSync('public/assets/ui/cinzel.woff2').toString('latin1', 0, 4), 'wOF2');
  assert.match(read('public/assets/ui/cinzel-OFL.txt'), /SIL OPEN FONT LICENSE/i);
});

test('an orb keeps its canvas when its word changes, because the glass is painted on that very canvas', () => {
  assert.match(screen, /key=\{at\} className="fs-orb"/);
});

test('no purple in the colours of the fight screen', () => {
  for (const [, hex] of (screen + css).matchAll(/#([0-9a-f]{6})\b/gi)) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(!(b > g * 1.25 && r > g * 1.1 && b > 40), `#${hex}`);
  }
});

test('calm motion can be chosen, is remembered, and follows the computer until then', () => {
  assert.match(screen, /prefers-reduced-motion: reduce/);
  assert.match(screen, /localStorage\.setItem\(CALM_KEY/);
  assert.match(css, /\.is-calm \* \{ animation: none/);
});

test('shader steps run from low to high, because the other way round is undefined', () => {
  for (const path of ['src/engine/world/two-worlds.ts', 'src/engine/characters/half-awake.ts', 'src/engine/characters/blade-moves.ts', 'src/ui/fight-screen/orb-glass.ts']) {
    for (const [call, low, high] of read(path).matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) assert.ok(Number(low) < Number(high), `${path} ${call}`);
  }
  assert.ok(shader.includes('smoothstep('));
});

test('the keys go back to the arena after the menu or a click, so Space rolls', () => {
  assert.match(screen, /onMouseDown=\{\(event\) => event\.preventDefault\(\)\}/);
  assert.match(screen, /const closeMenu = \(\) => \{\s+setIsMenuOpen\(false\);[^}]*\.blur\(\);/);
  assert.match(screen, /event\.key === 'Escape'\) closeMenu\(\)/);
  assert.equal(screen.match(/setIsMenuOpen\(false\)/g)?.length, 1, 'every way of closing goes through closeMenu');
});

test('words in the corners are 16 pixels or more', () => {
  for (const [, size] of screen.matchAll(/text-\[(\d+)px\]/g)) assert.ok(Number(size) >= 16, `${size}px`);
});

test('the words on the orbs stay 16 pixels or more however small the bar gets', () => {
  assert.match(screen, /orbLabelSize = \(scale: number\) => Math\.max\(19, 16 \/ scale\)/);
  assert.match(screen, /fontSize: orbLabelSize\(scale\)/);
  assert.doesNotMatch(css, /\.fs-orb-words span \{[^}]*font-size/);
});

test('the three newest hits each have a lane of their own', () => {
  assert.match(arena, /lane: \(id % 3\) - 1/);
  assert.match(arena, /prev\.slice\(-2\)/);
});
