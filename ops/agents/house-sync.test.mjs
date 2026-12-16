import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadHouse, renderRepo, lintText, checkRepo, repoPaths, checkAll, planDriftTickets, queueDriftTickets } from './house-sync.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(here, 'house-sync.mjs');
const WORKTREE = path.resolve(here, '..', '..');
const house = loadHouse(path.join(here, 'house'));
const REPOS = ['dream-online', 'ANTIGRAVITY', 'ANTIGRAVITY-sandbox', 'swarm-command', 'dream-intake'];
const SKILLS = ['.agents/skills/house/SKILL.md', '.claude/skills/house/SKILL.md'];

function tmp(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `house-sync-${label}-`));
}
function cli(...args) {
  return execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}
function writeAll(root, files) {
  for (const [rel, text] of files) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
}
function stubMissingPaths(root, files) {
  for (const [rel, text] of files) {
    for (const p of repoPaths(text)) {
      const full = path.join(root, p.replace(/\/$/, ''));
      if (fs.existsSync(full)) continue;
      if (path.basename(full).includes('.')) {
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, 'stub\n');
      } else {
        fs.mkdirSync(full, { recursive: true });
      }
    }
  }
}

test('each repo gets AGENTS, CLAUDE, GEMINI and both skills; only dream-online gets copilot; a repo with a hash file gets it', () => {
  for (const name of REPOS) {
    const keys = [...renderRepo(name, house).keys()].sort();
    const expected = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', ...SKILLS];
    if (name === 'dream-online') expected.push('.github/copilot-instructions.md');
    if (house.config.repos[name].hashFile) expected.push(house.config.repos[name].hashFile);
    assert.deepEqual(keys, expected.sort(), name);
  }
  assert.throws(() => renderRepo('nope', house), /unknown repo/i);
});

test('AGENTS.md holds the block once between markers, ends with the repo section, block identical everywhere', () => {
  const { start, end } = house.config.markers;
  const blocks = new Set();
  for (const name of REPOS) {
    const text = renderRepo(name, house).get('AGENTS.md');
    assert.equal(text.split(start).length, 2);
    assert.equal(text.split(end).length, 2);
    const inner = text.slice(text.indexOf(start) + start.length, text.indexOf(end));
    assert.equal(inner.trim(), house.block.trim());
    assert.equal(text.split(house.block.trim()).length, 2);
    assert.ok(text.endsWith(house.repo[name].trim() + '\n'), name);
    assert.ok(text.includes(`# AGENTS.md: the house router (${name})`));
    blocks.add(inner);
  }
  assert.equal(blocks.size, 1);
});

test('CLAUDE.md and GEMINI.md import AGENTS.md on line two; skills start with front matter', () => {
  const out = renderRepo('ANTIGRAVITY', house);
  for (const f of ['CLAUDE.md', 'GEMINI.md']) {
    const lines = out.get(f).split('\n');
    assert.match(lines[0], /^<!-- Made by ops\/agents\/house-sync\.mjs/);
    assert.equal(lines[1], '@AGENTS.md');
  }
  for (const f of SKILLS) {
    const lines = out.get(f).split('\n');
    assert.equal(lines[0], '---');
    const close = lines.indexOf('---', 1);
    assert.ok(close > 1, 'front matter closes');
    assert.match(lines[close + 1], /^<!-- Made by ops\/agents\/house-sync\.mjs/);
    lines.splice(close + 1, 1);
    assert.equal(lines.join('\n'), house.skill.trimEnd() + '\n');
  }
  assert.match(renderRepo('dream-online', house).get('.github/copilot-instructions.md'), /^<!-- Made by .*-->\n\n/);
});

test('a repo may add its own lines under one harness file, and no other repo or harness gets them', () => {
  const dir = tmp('extra');
  try {
    fs.cpSync(path.join(here, 'house'), dir, { recursive: true });
    for (const f of fs.readdirSync(path.join(dir, 'repo'))) if (/\.(claude|gemini)\.md$/.test(f)) fs.rmSync(path.join(dir, 'repo', f));
    const plain = loadHouse(dir);
    fs.writeFileSync(path.join(dir, 'repo', 'swarm-command.gemini.md'), '## Only here\n- One line for Gemini in this repo.\n');
    const withOwn = loadHouse(dir);
    const own = renderRepo('swarm-command', withOwn).get('GEMINI.md');
    assert.ok(own.startsWith(renderRepo('swarm-command', plain).get('GEMINI.md')), 'the shared file comes first, unchanged');
    assert.ok(own.endsWith('\n\n## Only here\n- One line for Gemini in this repo.\n'));
    assert.equal(renderRepo('swarm-command', withOwn).get('CLAUDE.md'), renderRepo('swarm-command', plain).get('CLAUDE.md'));
    assert.equal(renderRepo('swarm-command', withOwn).get('AGENTS.md'), renderRepo('swarm-command', plain).get('AGENTS.md'));
    assert.equal(renderRepo('dream-intake', withOwn).get('GEMINI.md'), renderRepo('dream-intake', plain).get('GEMINI.md'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a hash file lists every other rendered file with its SHA-256, sorted, and check catches a stale or missing one', () => {
  const named = REPOS.filter((r) => house.config.repos[r].hashFile);
  assert.ok(named.length >= 2, 'ANTIGRAVITY and swarm-command name a hash file');
  for (const name of named) {
    const out = renderRepo(name, house);
    const hashFile = house.config.repos[name].hashFile;
    const lines = out.get(hashFile).trimEnd().split('\n');
    assert.match(lines[0], /^# Made by ops\/agents\/house-sync\.mjs /);
    const listed = lines.slice(1).map((l) => l.split('  '));
    const others = [...out.keys()].filter((k) => k !== hashFile).sort();
    assert.deepEqual(listed.map(([, rel]) => rel), others, name);
    for (const [sum, rel] of listed) {
      assert.equal(sum, crypto.createHash('sha256').update(out.get(rel), 'utf8').digest('hex'), rel);
    }
    const root = tmp('hash');
    try {
      writeAll(root, out);
      stubMissingPaths(root, out);
      assert.deepEqual(checkRepo(root, name, house), []);
      fs.writeFileSync(path.join(root, hashFile), out.get(hashFile).replace(/^[0-9a-f]{4}/m, 'zzzz'));
      assert.ok(checkRepo(root, name, house).includes(`${hashFile}: differs from source; run render --apply`));
      fs.rmSync(path.join(root, hashFile));
      assert.ok(checkRepo(root, name, house).includes(`${hashFile}: missing`));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test('a hash file path that is absolute, climbs out, or names another rendered file is refused', () => {
  for (const bad of ['/etc/hashes', 'C:/hashes', '../hashes', 'tests/../../hashes', 'tests\\hashes', './hashes', 'AGENTS.md', 'CLAUDE.md', 42]) {
    const broken = { ...house, config: { ...house.config, repos: { ...house.config.repos, 'dream-intake': { copilot: false, hashFile: bad } } } };
    assert.throws(() => renderRepo('dream-intake', broken), /bad hashFile/, String(bad));
  }
  const dir = tmp('badhash');
  try {
    fs.cpSync(path.join(here, 'house'), dir, { recursive: true });
    const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'repos.json'), 'utf8'));
    cfg.repos['dream-intake'].hashFile = '../outside.sha256';
    fs.writeFileSync(path.join(dir, 'repos.json'), JSON.stringify(cfg));
    assert.throws(() => checkRepo(tmp('badhash-root'), 'dream-intake', loadHouse(dir)), /bad hashFile/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ANTIGRAVITY keeps one heading in CLAUDE.md that Mission Control\'s ribbon can list', () => {
  // The ribbon reads the lines of CLAUDE.md that start a section and name a ruling or carry a date.
  const headings = renderRepo('ANTIGRAVITY', house).get('CLAUDE.md').split('\n').filter((l) => /^##\s+/.test(l));
  assert.ok(headings.some((h) => /ruling/i.test(h) || /\d{4}-\d{2}-\d{2}/.test(h)), headings.join(' | '));
});

test('check names a file under repo/ that belongs to no repo, and an empty harness file', () => {
  const dir = tmp('stray');
  const root = tmp('stray-root');
  try {
    fs.cpSync(path.join(here, 'house'), dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'repo', 'nowhere.claude.md'), '## Stray\n');
    fs.writeFileSync(path.join(dir, 'repo', 'dream-intake.gemini.md'), '\n');
    const stray = loadHouse(dir);
    const files = renderRepo('dream-online', stray);
    writeAll(root, files);
    stubMissingPaths(root, files);
    const problems = checkRepo(root, 'dream-online', stray);
    assert.ok(problems.includes('ops/agents/house/repo/nowhere.claude.md: names no repo in repos.json'), problems.join('\n'));
    assert.ok(problems.includes('ops/agents/house/repo/dream-intake.gemini.md: empty'), problems.join('\n'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('every output is LF, no BOM, one final newline, no trailing spaces', () => {
  for (const name of REPOS) {
    for (const [rel, text] of renderRepo(name, house)) {
      assert.ok(!text.includes('\r'), rel);
      assert.ok(!text.startsWith('\uFEFF'), rel);
      assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'), rel);
      assert.ok(!/[ \t]+$/m.test(text), rel);
    }
  }
});

test('render is a dry run by default, writes with --apply, and a second apply changes nothing', () => {
  const root = tmp('render');
  try {
    const dry = cli('render', '--repo', 'ANTIGRAVITY', '--root', root);
    assert.match(dry, /\[DRY RUN\] would write AGENTS\.md \(\d+ lines\)/);
    assert.deepEqual(fs.readdirSync(root), []);
    const first = cli('render', '--repo', 'ANTIGRAVITY', '--root', root, '--apply');
    assert.match(first, /\[WRITE\] AGENTS\.md/);
    for (const rel of renderRepo('ANTIGRAVITY', house).keys()) assert.ok(fs.existsSync(path.join(root, rel)), rel);
    const before = new Map([...renderRepo('ANTIGRAVITY', house).keys()].map((r) => [r, fs.statSync(path.join(root, r)).mtimeMs]));
    const second = cli('render', '--repo', 'ANTIGRAVITY', '--root', root, '--apply');
    const lines = second.trim().split('\n');
    assert.ok(lines.length > 0 && lines.every((l) => l.startsWith('[OK] ')), second);
    for (const [r, m] of before) assert.equal(fs.statSync(path.join(root, r)).mtimeMs, m);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('render exits 2 for an unknown repo or when the repo name cannot be found', () => {
  const root = tmp('exit');
  try {
    for (const args of [['render', '--repo', 'nope', '--root', root], ['render', '--root', root]]) {
      assert.throws(() => execFileSync(process.execPath, [SCRIPT, ...args], { stdio: 'pipe' }), (e) => e.status === 2);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('check passes after render, and reports a changed or a missing file', () => {
  const root = tmp('check');
  try {
    const files = renderRepo('dream-online', house);
    writeAll(root, files);
    stubMissingPaths(root, files);
    assert.deepEqual(checkRepo(root, 'dream-online', house), []);

    const agents = path.join(root, 'AGENTS.md');
    fs.writeFileSync(agents, fs.readFileSync(agents, 'utf8').replace('Laws', 'Lawz'));
    assert.ok(checkRepo(root, 'dream-online', house).some((p) => p.startsWith('AGENTS.md: differs from source; run render --apply')));

    fs.rmSync(path.join(root, 'CLAUDE.md'));
    assert.ok(checkRepo(root, 'dream-online', house).includes('CLAUDE.md: missing'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('check reads a CRLF checkout the same as an LF one, but still catches a real change', () => {
  const root = tmp('crlf');
  try {
    const files = renderRepo('ANTIGRAVITY', house);
    writeAll(root, [...files].map(([rel, text]) => [rel, text.replace(/\n/g, '\r\n')]));
    stubMissingPaths(root, files);
    assert.deepEqual(checkRepo(root, 'ANTIGRAVITY', house), []);
    const out = cli('render', '--repo', 'ANTIGRAVITY', '--root', root);
    assert.ok(out.trim().split('\n').every((l) => l.startsWith('[OK] ')), out);

    const agents = path.join(root, 'AGENTS.md');
    fs.writeFileSync(agents, fs.readFileSync(agents, 'utf8').replace('Laws', 'Lawz'));
    assert.ok(checkRepo(root, 'ANTIGRAVITY', house).some((p) => p.startsWith('AGENTS.md: differs from source')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a repo that is not the home repo passes with only its own files: house paths are not asked of it', () => {
  const root = tmp('other');
  try {
    writeAll(root, renderRepo('dream-intake', house));
    // No stubs on purpose: dream-intake names no path of its own, so every path the files name is a house path.
    assert.deepEqual(checkRepo(root, 'dream-intake', house), []);
    writeAll(root, renderRepo('ANTIGRAVITY', house));
    const problems = checkRepo(root, 'ANTIGRAVITY', house);
    assert.ok(problems.length > 0 && problems.every((p) => /names (domains\/|docs\/PAYMENTS-TRUTH|docs\/standards\/|scripts\/)/.test(p)), problems.join('\n'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('check does not forgive a byte-order mark or a folder where a file belongs', () => {
  const root = tmp('bom');
  try {
    const files = renderRepo('dream-intake', house);
    writeAll(root, files);
    const claude = path.join(root, 'CLAUDE.md');
    fs.writeFileSync(claude, '\uFEFF' + fs.readFileSync(claude, 'utf8'));
    assert.ok(checkRepo(root, 'dream-intake', house).some((p) => p.startsWith('CLAUDE.md: differs from source')));
    fs.rmSync(claude);
    fs.mkdirSync(claude);
    assert.ok(checkRepo(root, 'dream-intake', house).includes('CLAUDE.md: missing'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('render refuses to write through a link, and an option with no value is an error', () => {
  const root = tmp('link');
  const outside = tmp('outside');
  try {
    fs.symlinkSync(outside, path.join(root, '.claude'), process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(
      () => execFileSync(process.execPath, [SCRIPT, 'render', '--repo', 'dream-intake', '--root', root, '--apply'], { stdio: 'pipe' }),
      (e) => e.status === 1 && /refusing to write through a link/.test(String(e.stderr)),
    );
    assert.deepEqual(fs.readdirSync(outside), []);
    for (const args of [['render', '--root'], ['render', '--repo'], ['render', '--root', '--apply']]) {
      assert.throws(() => execFileSync(process.execPath, [SCRIPT, ...args], { stdio: 'pipe' }), (e) => e.status === 2);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('check enforces line budgets', () => {
  const root = tmp('budget');
  try {
    const small = { ...house, config: { ...house.config, budgets: { 'CLAUDE.md': 3 } } };
    const files = renderRepo('ANTIGRAVITY', small);
    writeAll(root, files);
    stubMissingPaths(root, files);
    assert.ok(checkRepo(root, 'ANTIGRAVITY', small).some((p) => /^CLAUDE\.md: .*budget/.test(p)));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('lintText flags each of the ten ids and leaves the allowed samples alone', () => {
  // Samples are joined from fragments so this file holds no banned term either.
  const user = 'x' + 'yz';
  const loop = '127' + '.0.0.1';
  const samples = {
    'retired-node': ['Sabre' + 'tooth is down', 'old_saber' + 'tooth box', 'host ' + ['192', '168', '0', '8'].join('.') + ' here', 'it was ' + ['192', '168', '0', '8'].join('.') + '.'],
    'deleted-profile': ['NSFW' + '_BOTS', 'nsfw' + ' bots', 'NSFW' + '-BOTS'],
    'old-drive': ['C:\\' + 'DREAM\\old', 'C:/' + 'DREAM/old'],
    'stale-clone': ['clone DREAM-' + 'Engine now'],
    'retired-tool': ['use Paper' + 'clip', 'Mem' + 'my lives'],
    'old-name': ['call it JAR' + 'VIS'],
    'lapsed-domain': ['visit onlinerecycle' + '.org'],
    'typed-user-folder': [['C:', 'Users', user].join('\\'), 'D:/Us' + 'ers/' + user, '/Us' + 'ers/' + user, '/ho' + 'me/' + user],
    'loopback-url': ['http://local' + 'host:3000/x', 'curl ' + loop + ':8080', 'see https://local' + 'host/x', 'ws://[::' + '1]:9/x'],
    'model-version': ['Opus' + ' 4', 'Opus' + '-5', 'Sonnet' + '5', 'Haiku' + ' 3', 'Mythos' + ' 2', 'Gemini' + ' 3', 'GPT' + '-5'],
  };
  assert.deepEqual(Object.keys(samples).sort(), house.terms.map((t) => t.id).sort());
  for (const [id, lines] of Object.entries(samples)) {
    for (const line of lines) {
      const hits = lintText(`ok\n${line}\n`, house.terms);
      const hit = hits.find((h) => h.id === id);
      assert.ok(hit, `${id} should flag: ${line}`);
      assert.equal(hit.line, 2);
      assert.ok(hit.why && hit.excerpt.includes(line.trim().slice(0, 4)));
    }
  }
  const clean = [
    '%USERPROFILE%\\antigravity\\DREAM-Engine-runner',
    'DREAM-Engine-wt-inbox-',
    '192.168.0.80',
    ['192', '168', '0', '81'].join('.') + '.',
    'Postgres on port 5432',
    'Gemini command line',
    'the Codex app',
    'C:\\Users\\%USERNAME%\\x',
  ];
  for (const line of clean) assert.deepEqual(lintText(line, house.terms), [], line);
});

test('the terms list holds no banned term itself, so the whole source folder can be linted', () => {
  const src = fs.readFileSync(path.join(here, 'house', 'retired-terms.mjs'), 'utf8');
  assert.deepEqual(lintText(src, house.terms), []);
});

test('repoPaths picks real path tokens and ignores commands, flags, variables and routes', () => {
  const text = [
    '`made/up/path.md` `%USERPROFILE%` `-Apply` `/api/wheel/*` `@AGENTS.md` `house_index` `npm test`',
    '`.mcp.json` `docs/house/` `a:b/c` `x/<y>` `.agents/skills/house`',
  ].join('\n');
  assert.deepEqual(repoPaths(text), ['made/up/path.md', '.mcp.json', 'docs/house/', '.agents/skills/house']);
});

test('path check: a made-up path fails, and external prefixes are skipped except for the home repo', () => {
  const probe = { ...house, block: house.block + '\nSee `docs/house/ZZ-NOT-HERE.md` and `bogus/nowhere.md`.\n' };
  for (const [name, expectExternal] of [['ANTIGRAVITY', false], ['dream-online', true]]) {
    const root = tmp('paths');
    try {
      writeAll(root, renderRepo(name, probe));
      const problems = checkRepo(root, name, probe);
      assert.ok(problems.some((p) => p.includes('names bogus/nowhere.md, which is not in this repo')), name);
      assert.equal(problems.some((p) => p.includes('docs/house/ZZ-NOT-HERE.md')), expectExternal, name);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test('the real dream-online files are in sync, within budget, clean and name real paths', () => {
  assert.deepEqual(checkRepo(WORKTREE, 'dream-online', house), []);
});

test('Claude points to local house files only in the home repo', () => {
  for (const repo of REPOS) {
    const text = renderRepo(repo, house).get('CLAUDE.md');
    assert.equal(text.split('## Where your house is').length, 2, repo);
    assert.ok(text.includes('`.claude/skills`'));
    if (repo === house.config.home) {
      assert.ok(text.includes('`docs/house/INDEX.md`'));
      assert.ok(text.includes('`.mcp.json`'));
    } else {
      assert.match(text, /index in Trollz1004\/dream-online/i);
      assert.doesNotMatch(text, /docs\/house\/|\.mcp\.json/);
    }
  }
});

function makeBareRepo(baseDir, name, files) {
  const work = path.join(baseDir, `${name}-work`);
  const bare = path.join(baseDir, `${name}.git`);
  fs.mkdirSync(work, { recursive: true });
  execFileSync('git', ['init', '-b', 'main', work], { stdio: 'ignore' });
  execFileSync('git', ['-C', work, 'config', 'user.email', 'test@example.com'], { stdio: 'ignore' });
  execFileSync('git', ['-C', work, 'config', 'user.name', 'Test'], { stdio: 'ignore' });
  for (const [rel, text] of files) {
    const file = path.join(work, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, 'utf8');
  }
  for (const [rel, text] of files) {
    if (rel === 'AGENTS.md' || rel === 'CLAUDE.md' || rel === 'GEMINI.md' || SKILLS.includes(rel)) {
      for (const p of repoPaths(text)) {
        const target = path.join(work, p.endsWith('/') ? path.join(p, 'README.md') : p);
        if (!fs.existsSync(target)) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, 'ok\n', 'utf8');
        }
      }
    }
  }
  execFileSync('git', ['-C', work, 'add', '.'], { stdio: 'ignore' });
  execFileSync('git', ['-C', work, 'commit', '-m', 'init'], { stdio: 'ignore' });
  execFileSync('git', ['clone', '--bare', work, bare], { stdio: 'ignore' });
  return bare;
}

test('checkAll: all clean made-up repos pass and write UTF-8 no-BOM JSON status', () => {
  const base = tmp('check-all-clean');
  try {
    const remotes = {};
    for (const name of REPOS) {
      remotes[name] = makeBareRepo(base, name, renderRepo(name, house));
    }
    const cacheDir = path.join(base, 'cache');
    const jsonFile = path.join(base, 'status.json');
    const status = checkAll(path.join(here, 'house'), { cacheDir, jsonFile, remotes, houseRoot: WORKTREE });
    assert.ok(status.ranAt);
    assert.ok(status.houseCommit);
    for (const name of REPOS) {
      assert.equal(status.repos[name].ok, true, `${name}: ${JSON.stringify(status.repos[name].problems)}`);
      assert.deepEqual(status.repos[name].problems, [], name);
      assert.ok(status.repos[name].commit, name);
    }
    assert.equal(status.ok, true);
    const raw = fs.readFileSync(jsonFile);
    assert.notEqual(raw[0], 0xef, 'JSON must not have UTF-8 BOM');
    const parsed = JSON.parse(raw.toString('utf8'));
    assert.equal(parsed.ok, true);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('checkAll: one repo with a hand-edited file fails', () => {
  const base = tmp('check-all-drift');
  try {
    const remotes = {};
    for (const name of REPOS) {
      const files = new Map(renderRepo(name, house));
      if (name === 'ANTIGRAVITY') files.set('AGENTS.md', files.get('AGENTS.md') + '\n# hand edit\n');
      remotes[name] = makeBareRepo(base, name, files);
    }
    const status = checkAll(path.join(here, 'house'), {
      cacheDir: path.join(base, 'cache'),
      jsonFile: path.join(base, 'status.json'),
      remotes,
      houseRoot: WORKTREE,
    });
    assert.equal(status.ok, false);
    assert.equal(status.repos.ANTIGRAVITY.ok, false);
    assert.ok(status.repos.ANTIGRAVITY.problems.length > 0);
    assert.equal(status.repos['dream-online'].ok, true);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('checkAll: one repo whose main cannot be fetched fails and says which', () => {
  const base = tmp('check-all-fetch-fail');
  try {
    const remotes = {};
    for (const name of REPOS) {
      remotes[name] = name === 'dream-intake' ? path.join(base, 'missing-repo.git') : makeBareRepo(base, name, renderRepo(name, house));
    }
    const status = checkAll(path.join(here, 'house'), {
      cacheDir: path.join(base, 'cache'),
      jsonFile: path.join(base, 'status.json'),
      remotes,
      houseRoot: WORKTREE,
    });
    assert.equal(status.ok, false);
    assert.equal(status.repos['dream-intake'].ok, false);
    assert.ok(status.repos['dream-intake'].problems.some((p) => /fetch/i.test(p)));
    assert.equal(status.repos['dream-online'].ok, true);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('planDriftTickets: never queues a second ticket while a ticket or open PR exists', () => {
  const status = {
    ok: false,
    repos: {
      'dream-online': { ok: true, problems: [] },
      ANTIGRAVITY: { ok: false, problems: ['AGENTS.md: drifted'] },
      'ANTIGRAVITY-sandbox': { ok: false, problems: ['CLAUDE.md: missing'] },
      'swarm-command': { ok: false, problems: ['GEMINI.md: drifted'] },
      'dream-intake': { ok: true, problems: [] },
    },
  };
  const existingTickets = ['house-sync-ANTIGRAVITY-20261214.md'];
  const openPrs = [{ repo: 'ANTIGRAVITY-sandbox', title: 'house-sync: render agent files for ANTIGRAVITY-sandbox' }];
  const toQueue = planDriftTickets(status, existingTickets, openPrs);
  assert.deepEqual(toQueue.map((t) => t.repo), ['swarm-command']);
});

test('inbox checks queued, running and same-repo PRs before writing once', () => {
  const inbox = tmp('inbox');
  const queued = path.join(inbox, 'queued');
  const running = path.join(inbox, 'running');
  fs.mkdirSync(queued);
  fs.mkdirSync(running);
  fs.writeFileSync(path.join(queued, 'house-sync-ANTIGRAVITY-sandbox.md'), '');
  fs.writeFileSync(path.join(running, 'fix_swarm-command_01.md'), '');
  const status = { repos: Object.fromEntries(REPOS.map(repo => [repo, { ok: false, problems: ['drift'] }])) };
  const prs = [{ title: 'agent files' }, { repo: 'dream-online', title: 'agent files' }];
  const lookup = repo => {
    if (repo === 'dream-intake') throw new Error('offline');
    return prs;
  };
  try {
    assert.deepEqual(queueDriftTickets(status, inbox, false, lookup), ['ANTIGRAVITY']);
    assert.equal(fs.readdirSync(queued).length, 1);
    assert.deepEqual(queueDriftTickets(status, inbox, true, lookup), ['ANTIGRAVITY']);
    assert.match(fs.readFileSync(path.join(queued, 'house-sync-ANTIGRAVITY.md'), 'utf8'), /^repo: ANTIGRAVITY$/m);
    assert.deepEqual(queueDriftTickets(status, inbox, true, lookup), []);
    assert.equal(fs.readdirSync(queued).length, 2);
    const late = { repos: { 'dream-intake': { ok: false } } };
    assert.deepEqual(queueDriftTickets(late, inbox, true, () => {
      fs.writeFileSync(path.join(running, 'house-sync-dream-intake.md'), '');
      return [];
    }), []);
    assert.equal(fs.readdirSync(queued).length, 2);
  } finally {
    fs.rmSync(inbox, { recursive: true, force: true });
  }
});
