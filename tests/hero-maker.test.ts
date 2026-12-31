import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import test from 'node:test';

const python = ['python3', 'python'].find((p) => spawnSync(p, ['--version']).status === 0);
const HEROES = 'ops/hero-maker/heroes';
const monk = () => JSON.parse(fs.readFileSync(`${HEROES}/monk.json`, 'utf8'));

/** Runs one of the hero maker's checks and gives back why it stopped, or '' if it did not. */
function stops(call: string, input: unknown = null): string {
  const code = `import sys,json; sys.dont_write_bytecode=True; sys.path.insert(0,'ops/hero-maker/maker'); import checks; S=json.load(sys.stdin); checks.${call}`;
  const run = spawnSync(python!, ['-c', code], { input: JSON.stringify(input), encoding: 'utf8' });
  assert.ok(!run.stderr.includes('Traceback'), run.stderr);
  return run.status === 0 ? '' : run.stderr;
}

test('the hero maker accepts every hero in the game', { skip: !python }, () => {
  for (const file of fs.readdirSync(HEROES)) {
    const name = file.replace('.json', '');
    assert.equal(stops(`settings('${name}', S)`, JSON.parse(fs.readFileSync(`${HEROES}/${file}`, 'utf8'))), '');
  }
});

test('the hero maker refuses any body that is not clearly an adult', { skip: !python }, () => {
  for (const age of [0, 0.3, 0.49, undefined, null, '0.6', true]) {
    const s = monk();
    s.body.macro.age = age;
    assert.match(stops("settings('monk', S)", s), /body age/, `age ${age}`);
  }
  for (const slider of ['head/head-age-decr', 'macrodetails/universal-male-young-averagemuscle-averageweight']) {
    const s = monk();
    s.body.targets[slider] = 1;
    assert.match(stops("settings('monk', S)", s), /would change the age/, slider);
  }
  assert.equal(stops('adult_measures(1.78, 1.6)'), '');
  assert.match(stops('adult_measures(1.45, 1.3)'), /m tall/);
  assert.match(stops('adult_measures(1.7, 1.45)'), /heads tall/);
});

test('the hero maker stops at a misspelled setting instead of ignoring it', { skip: !python }, () => {
  const cases: [(s: any) => void, RegExp][] = [
    [(s) => (s.file = 'dream-knight.glb'), /"file" must be dream-monk\.glb/],
    [(s) => (s.look.colours.leathr = '101010'), /unknown colour: leathr/],
    [(s) => (s.look.colours.coat = 'red'), /six hex digits/],
    [(s) => (s.look.colors = {}), /unknown look: colors/],
    [(s) => (s.keep = { cloths: 0.5 }), /unknown keep: cloths/],
    [(s) => (s.clips = ['Idle_Lop']), /unknown clip: Idle_Lop/],
  ];
  for (const [spoil, reason] of cases) {
    const s = monk();
    spoil(s);
    assert.match(stops("settings('monk', S)", s), reason);
  }
  const older = monk();
  older.body.macro.age = 0.9;
  const same = "fingerprint(S[0]) == checks.fingerprint(S[1]) or sys.exit('differs')";
  assert.equal(stops(same, [monk(), monk()]), '');
  assert.match(stops(same, [monk(), older]), /differs/);
});
