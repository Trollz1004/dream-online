import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import retiredTerms from '../agents/house/retired-terms.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'sync-multi-harness-skills.mjs');

test('a linked skills directory cannot redirect writes to the user folder', (t) => {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-link-'));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  const repo = path.join(sandbox, 'repo');
  const user = path.join(sandbox, 'user');
  fs.mkdirSync(path.join(repo, '.agents'), { recursive: true });
  fs.mkdirSync(user);
  fs.symlinkSync(user, path.join(repo, '.agents', 'skills'), 'junction');
  assert.throws(() => execFileSync(process.execPath, [SCRIPT, '--root', repo], {
    stdio: 'pipe', env: { ...process.env, HOME: user, USERPROFILE: user },
  }), /Refusing linked skill path/);
  assert.deepEqual(fs.readdirSync(user), []);
});

const GUARD_SOURCE = `
import fs from 'node:fs';
import path from 'node:path';

const repoDir = path.resolve(process.env.TEST_REPO_DIR);
const userDir = path.resolve(process.env.TEST_USER_DIR);
const redirectDir = path.resolve(process.env.TEST_REDIRECT_DIR);
const logFile = path.resolve(process.env.TEST_OUTSIDE_LOG);
const realUser = process.env.TEST_REAL_USERPROFILE || '';

function isInside(target, base) {
  const rel = path.relative(base, path.resolve(target));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function sanitize(raw) {
  let text = String(raw).replace(/\\\\/g, '/');
  if (realUser) {
    const normUser = realUser.replace(/\\\\/g, '/');
    text = text.split(normUser).join('%USERPROFILE%');
  }
  return text;
}

function recordOutside(kind, rawPath) {
  const prev = fs.existsSync(logFile) ? JSON.parse(origReadFileSync(logFile, 'utf8')) : [];
  prev.push({ kind, target: sanitize(rawPath) });
  origWriteFileSync(logFile, JSON.stringify(prev, null, 2), 'utf8');
}

function mapRedirect(rawPath) {
  const clean = String(rawPath)
    .replace(/\\\\/g, '/')
    .replace(/^([A-Za-z]):/, 'drive-$1')
    .replace(/^\\/+/, '');
  return path.join(redirectDir, clean);
}

function isAllowedWrite(rawPath) {
  const str = String(rawPath);
  const hasFixedDrive = /^[A-Za-z]:[\\\\/]/.test(str);
  if (hasFixedDrive && !isInside(str, repoDir) && !isInside(str, userDir)) {
    return false;
  }
  return isInside(str, repoDir) || isInside(str, userDir);
}

const origMkdirSync = fs.mkdirSync.bind(fs);
const origWriteFileSync = fs.writeFileSync.bind(fs);
const origReadFileSync = fs.readFileSync.bind(fs);
const origExistsSync = fs.existsSync.bind(fs);

fs.mkdirSync = function patchedMkdirSync(target, options) {
  if (isAllowedWrite(target)) {
    return origMkdirSync(target, options);
  }
  recordOutside('mkdirSync', target);
  return origMkdirSync(mapRedirect(target), { recursive: true });
};

fs.writeFileSync = function patchedWriteFileSync(target, data, options) {
  if (isAllowedWrite(target)) {
    return origWriteFileSync(target, data, options);
  }
  recordOutside('writeFileSync', target);
  const redirected = mapRedirect(target);
  origMkdirSync(path.dirname(redirected), { recursive: true });
  return origWriteFileSync(redirected, data, options);
};

fs.existsSync = function patchedExistsSync(target) {
  if (!isAllowedWrite(target)) {
    const redirected = mapRedirect(target);
    if (origExistsSync(redirected)) return true;
  }
  return origExistsSync(target);
};
`;

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  function visit(current, prefix) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        visit(full, rel);
      } else if (entry.isFile()) {
        results.push(rel);
      }
    }
  }
  visit(dir, '');
  return results.sort();
}

function runSandboxedSync(extraArgs = []) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-sync-test-'));
  const repoDir = path.join(sandbox, 'repo');
  const userDir = path.join(sandbox, 'user');
  const cwdDir = path.join(sandbox, 'cwd');
  const redirectDir = path.join(sandbox, 'redirect');
  const outsideLog = path.join(sandbox, 'outside.json');
  const guardPath = path.join(sandbox, 'guard.mjs');

  fs.mkdirSync(repoDir, { recursive: true });
  fs.mkdirSync(userDir, { recursive: true });
  fs.mkdirSync(cwdDir, { recursive: true });
  fs.mkdirSync(redirectDir, { recursive: true });
  fs.writeFileSync(guardPath, GUARD_SOURCE, 'utf8');

  // Seed canonical locked skills inside the temp repo root to detect any mirroring.
  for (const locked of ['remake', 'reverse-engineer-anything']) {
    const dir = path.join(repoDir, '.agents', 'skills', locked);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'SKILL.md'),
      `---\nname: ${locked}\ndescription: "Seeded locked skill"\n---\n\nSeeded ${locked}.\n`,
      'utf8',
    );
  }

  const stdout = execFileSync(
    process.execPath,
    ['--import', pathToFileURL(guardPath).href, SCRIPT, '--root', repoDir, ...extraArgs],
    {
      cwd: cwdDir,
      encoding: 'utf8',
      env: {
        ...process.env,
        USERPROFILE: userDir,
        HOME: userDir,
        TEST_REPO_DIR: repoDir,
        TEST_USER_DIR: userDir,
        TEST_REDIRECT_DIR: redirectDir,
        TEST_OUTSIDE_LOG: outsideLog,
        TEST_REAL_USERPROFILE: process.env.USERPROFILE || process.env.HOME || '',
      },
    },
  );

  const outsideWrites = fs.existsSync(outsideLog)
    ? JSON.parse(fs.readFileSync(outsideLog, 'utf8'))
    : [];

  return {
    sandbox,
    repoDir,
    userDir,
    cwdDir,
    redirectDir,
    outsideWrites,
    stdout,
    cleanup() {
      fs.rmSync(sandbox, { recursive: true, force: true });
    },
  };
}

function collectGeneratedSkillFiles(run) {
  const seeded = new Set([
    '.agents/skills/remake/SKILL.md',
    '.agents/skills/reverse-engineer-anything/SKILL.md',
  ]);
  const collected = [];
  for (const [label, dir] of [
    ['repo', run.repoDir],
    ['user', run.userDir],
    ['outside', run.redirectDir],
  ]) {
    for (const rel of walkFiles(dir)) {
      if (label === 'repo' && seeded.has(rel)) continue;
      if (/(?:^|\/)(?:remake|reverse-engineer-anything)(?:\/|$)/.test(rel)) continue;
      collected.push({
        label,
        rel: `${label}:${rel}`,
        text: fs.readFileSync(path.join(dir, rel), 'utf8'),
      });
    }
  }
  return collected;
}

test('1a: writes nothing outside the repo root it is given (nothing under user folder, nothing under fixed drive paths) and accepts --repo-only', () => {
  const normal = runSandboxedSync();
  try {
    const userFiles = walkFiles(normal.userDir);
    const cwdFiles = walkFiles(normal.cwdDir);
    assert.deepEqual(
      userFiles,
      [],
      `Expected zero files written under USERPROFILE temp folder, found ${userFiles.length}: ${userFiles.slice(0, 5).join(', ')}`,
    );
    assert.deepEqual(cwdFiles, [], `Expected zero files written in cwd, found: ${cwdFiles.join(', ')}`);
    assert.deepEqual(
      normal.outsideWrites,
      [],
      `Expected zero writes outside given repo root (such as fixed drive paths), found ${normal.outsideWrites.length}: ${normal.outsideWrites
        .slice(0, 5)
        .map((w) => `${w.kind}:${w.target}`)
        .join(', ')}`,
    );

    const repoFiles = walkFiles(normal.repoDir);
    for (const prefix of ['.agents/skills/', '.claude/skills/', 'agent/skills/', 'ops/node/skills/']) {
      assert.ok(
        repoFiles.some((f) => f.startsWith(prefix)),
        `Expected files written under ${prefix} inside given repo root`,
      );
    }

    const repoOnly = runSandboxedSync(['--repo-only']);
    try {
      assert.deepEqual(walkFiles(repoOnly.userDir), []);
      assert.deepEqual(repoOnly.outsideWrites, []);
      assert.deepEqual(walkFiles(repoOnly.repoDir), repoFiles, '--repo-only stays accepted and changes nothing');
    } finally {
      repoOnly.cleanup();
    }
  } finally {
    normal.cleanup();
  }
});

test('1b: copies remake and reverse-engineer-anything nowhere', () => {
  const run = runSandboxedSync();
  try {
    const seeded = new Set([
      '.agents/skills/remake/SKILL.md',
      '.agents/skills/reverse-engineer-anything/SKILL.md',
    ]);
    const copied = [];
    for (const rel of walkFiles(run.repoDir)) {
      if (seeded.has(rel)) continue;
      if (/(?:^|\/)(?:remake|reverse-engineer-anything)(?:\/|$)/.test(rel)) {
        copied.push(`repo:${rel}`);
      }
    }
    for (const rel of walkFiles(run.userDir)) {
      if (/(?:^|\/)(?:remake|reverse-engineer-anything)(?:\/|$)/.test(rel)) {
        copied.push(`user:${rel}`);
      }
    }
    for (const rel of walkFiles(run.redirectDir)) {
      if (/(?:^|\/)(?:remake|reverse-engineer-anything)(?:\/|$)/.test(rel)) {
        copied.push(`outside:${rel}`);
      }
    }
    assert.deepEqual(
      copied,
      [],
      `Expected remake and reverse-engineer-anything copied nowhere, found ${copied.length}: ${copied.slice(0, 6).join(', ')}`,
    );
  } finally {
    run.cleanup();
  }
});

test('1c: no skill text matches retired-terms.mjs or holds 6-layer/6-tier memory sync, Supermemory, Graphy, merges through Josh, or drive-letter vault paths', () => {
  const run = runSandboxedSync();
  try {
    const files = collectGeneratedSkillFiles(run);
    assert.ok(files.length > 0, 'Expected generated skill files to inspect');

    const compiledTerms = retiredTerms.map((t) => ({
      id: t.id,
      re: new RegExp(t.pattern, t.flags),
    }));

    const extraChecks = [
      { id: 'six-layer-or-tier-memory-sync', re: /\b(?:6|six)[-\s]*(?:layer|tier)\b/i },
      { id: 'supermemory', re: /supermemory/i },
      { id: 'graphy', re: /\bgraph(?:y|ies)\b/i },
      { id: 'merges-through-josh', re: /\bmerges?\b[^.\n]*\bJosh\b/i },
      { id: 'drive-letter-vault-path', re: /[A-Za-z]:[\\/][^\s`'")\]]*(?:vault|Antigravity)/i },
    ];

    const violations = [];
    for (const file of files) {
      const lines = file.text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        // Never print matched text or retired-term patterns.
        for (const rule of compiledTerms) {
          if (rule.re.test(line)) {
            violations.push(`${file.rel}:${i + 1} [retired-term:${rule.id}]`);
          }
        }
        for (const check of extraChecks) {
          if (check.re.test(line)) {
            violations.push(`${file.rel}:${i + 1} [${check.id}]`);
          }
        }
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Skill text violations (${violations.length}):\n${violations.slice(0, 15).join('\n')}`,
    );
  } finally {
    run.cleanup();
  }
});

test('1d: stops writing agent-workflow and no skill makes REA or the remake gate a step for every lane', () => {
  const run = runSandboxedSync();
  try {
    const files = collectGeneratedSkillFiles(run);
    assert.ok(files.length > 0, 'Expected generated skill files to inspect');

    const violations = [];
    const everyLaneGatePatterns = [
      { id: 'agent-workflow-still-written', re: /(?:^|\/)agent-workflow(?:\/|$)/ },
      { id: 'implement-rea-remake-step', re: /Implement\s*\(\s*REA/i },
      { id: 'remake-enforcement-every-lane', re: /Rule\s+One\s*\+\s*Remake|Enforce\s+the\s+\*\*Remake|Pass\s+the\s+Remake/i },
      { id: 'use-rea-every-lane', re: /Use\s+\*\*REA\b|using\s+\*\*REA\b/i },
      { id: 'tdd-rea-remake-every-lane', re: /including\s+REA\s+clean-room\s+and\s+Remake/i },
      { id: 'find-skills-mandates-locked', re: /including\s+`remake`\s+for\s+100%\s+Yours/i },
    ];

    for (const file of files) {
      assert.doesNotMatch(file.text, /FABLE-HANDOFFS-2026-11-06/, file.rel);
      if (everyLaneGatePatterns[0].re.test(file.rel)) {
        violations.push(`${file.rel} [agent-workflow-still-written]`);
        continue;
      }
      for (const pat of everyLaneGatePatterns.slice(1)) {
        if (pat.re.test(file.text)) {
          violations.push(`${file.rel} [${pat.id}]`);
        }
      }
      if (file.rel.endsWith('/SKILL.md') && /\b(?:reverse-engineer-anything|remake|REA)\b/.test(file.text)) {
        if (!/trusted three only,\s*see `docs\/house\/TRUSTED-MODELS\.md`/i.test(file.text)) {
          violations.push(`${file.rel} [missing-trusted-three-only-pointer]`);
        }
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Every-lane REA/remake gate violations (${violations.length}):\n${violations.slice(0, 15).join('\n')}`,
    );
  } finally {
    run.cleanup();
  }
});
