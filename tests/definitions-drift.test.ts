import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const HOUSE_MOTION_RULE_PATH = 'docs/house/HOUSE-MOTION-RULE.md';
export const HOUSE_MOTION_RULE_HEADER =
  'Canonical copy. The drop box copy is the draft; this file is what lanes read.';
export const HOUSE_MOTION_RULE_SHA256 =
  'a97f82e5eab300b97ebc1717ff7bea81bb29715d63d6ef7c9c97616cde32170a';

export const PAYMENT_ACCOUNTS_RULE_PATH = 'docs/house/PAYMENT-ACCOUNTS-RULE.md';
export const PAYMENT_ACCOUNTS_RULE_HEADER =
  'Canonical copy. The drop box copy is the draft; this file is what lanes read.';
export const PAYMENT_ACCOUNTS_RULE_SHA256 =
  '0c9e3899424e3a28e68043328aa5f8879bcb728d0a4162b451f62d2b0537b09f';

export const VENDORED_SKILL_FOLDERS: readonly string[] = [
  '.agents/skills/hallmark',
  '.agents/skills/impeccable',
  '.agents/skills/security-audit',
];

export const VENDORED_UPSTREAM_FILES: readonly string[] = [
  '.agents/skills/hallmark/SKILL.md',
  '.agents/skills/hallmark/agents/openai.yaml',
  '.agents/skills/impeccable/SKILL.md',
  '.agents/skills/impeccable/agents/openai.yaml',
  '.agents/skills/security-audit/SKILL.md',
];

export const VENDORED_SKILLS_FIXTURE_PATH = 'tests/fixtures/vendored-skills.sha256';

// Files made by ops/agents/house-sync.mjs. Its own test checks them byte for byte against ops/agents/house,
// so they carry no stamped block. CLAUDE.md and GEMINI.md import AGENTS.md, which holds the pointers.
export const HOUSE_SYNC_FILES: readonly string[] = [
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  '.agents/skills/house/SKILL.md',
];
export const HOUSE_SKILL_PATH = '.agents/skills/house/SKILL.md';

// A definition file that imports AGENTS.md on a line of its own is read together with it.
export function withAgentsImport(content: string, agentsText: string): string {
  return /^@AGENTS\.md\r?$/m.test(content) ? `${content}\n${agentsText}` : content;
}

export function loadVendoredSkillsFixture(fixtureFullPath: string): Map<string, string> {
  const fileContent = fs.readFileSync(fixtureFullPath, 'utf8');
  const expected = new Map<string, string>();
  for (const rawLine of fileContent.split('\n')) {
    const line = rawLine.replace('\r', '').trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/[ \t]+/);
    if (parts.length >= 2) {
      expected.set(parts[1], parts[0]);
    }
  }
  return expected;
}

export const DEFINITION_GLOBS: readonly string[] = [
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  'CODEX.md',
  'OPENCODE.md',
  'GROK.md',
  'GEMINI_SOUL.md',
  'hermes/AGENTS.md',
  'hermes/CLAUDE.md',
  'hermes/GEMINI.md',
  'nodes/9020/AGENTS.md',
  'ops/t5500/AGENTS.t5500.md',
  'ops/paperclip-ceo/CEO-AGENTS.md',
  'ops/paperclip-ceo/JUDGE-AGENTS.md',
  'ops/paperclip-ceo/X-MARKETING-AGENTS.md',
  '.opencode/agent/*.md',
  '.agents/skills/*/AGENTS.md',
  '.agents/subagents/*/SOUL.md',
  'docs/standards/*.md',
  'ops/**/*SOUL*.md',
  'apps/hermes-leadgen/souls/*.md',
  '.agents/skills/*/SKILL.md',
  '.agents/skills/*/skill.json',
  'agent/skills/*/SKILL.md',
  'agent/skills/*/skill.json',
  'ops/node/skills/*/SKILL.md',
  'ops/node/skills/*/skill.json',
  'ops/skills/*/SKILL.md',
  'hermes/skills/*/SKILL.md',
  'ops/skills/SKILLS-HUB.md',
  'ops/skills/skills-hub-reference.md',
  'agent-contracts/*.md',
  'agent-contracts/*.json',
  '**/gemini.toml',
  '**/openai.yaml',
  '**/agents.yaml',
  '**/lanes.json',
  '**/skills-lock.json',
];

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.claude',
  'archive',
  'dist',
  'build',
  '.next',
  '.turbo',
  'coverage',
]);

function globToRegExp(glob: string): RegExp {
  let re = '^';
  for (let i = 0; i < glob.length; i++) {
    if (glob.slice(i, i + 3) === '**/') {
      re += '(?:.+/)?';
      i += 2;
    } else if (glob.slice(i, i + 2) === '**') {
      re += '.*';
      i += 1;
    } else if (glob[i] === '*') {
      re += '[^/]*';
    } else if ('.+?^${}()|[]\\'.includes(glob[i])) {
      re += '\\' + glob[i];
    } else {
      re += glob[i];
    }
  }
  re += '$';
  return new RegExp(re);
}

export function walkDefinitionFiles(
  rootDir: string = REPO_ROOT,
  globs: readonly string[] = DEFINITION_GLOBS,
): string[] {
  const regexes = globs.map(globToRegExp);
  const matched = new Set<string>();

  function visit(dir: string, relPrefix: string) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        visit(path.join(dir, entry.name), relPrefix ? `${relPrefix}/${entry.name}` : entry.name);
      } else if (entry.isFile()) {
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        const inVF = VENDORED_SKILL_FOLDERS.some((vf) => rel.startsWith(vf + '/'));
        if (inVF) {
          if (rel.endsWith('/HOUSE-NOTE.md')) matched.add(rel);
          continue;
        }
        if (regexes.some((rx) => rx.test(rel))) {
          matched.add(rel);
        }
      }
    }
  }

  visit(rootDir, '');
  for (const vf of VENDORED_SKILL_FOLDERS) {
    const nr = vf + '/HOUSE-NOTE.md';
    if (fs.existsSync(path.join(rootDir, nr))) matched.add(nr);
  }
  return Array.from(matched).sort();
}

export function computeNormalizedSha256(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function checkDefinitionContent(relPath: string, content: string): string | null {
  const ext = path.extname(relPath).toLowerCase();
  const requiredSubstrings = [
    'docs/house/HOUSE-MOTION-RULE.md',
    'docs/house/THE-HOUSE.md',
    'docs/house/PAYMENT-ACCOUNTS-RULE.md',
    'Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.',
    'Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports',
  ];

  for (const needle of requiredSubstrings) {
    if (!content.includes(needle)) {
      return `${relPath}: missing required pointer text "${needle}"`;
    }
  }

  if (content.includes('The page is a journey, not a document.')) {
    return `${relPath}: must not paste rule text into a definition file`;
  }

  if (ext === '.md') {
    if (!/^- House rules:/m.test(content)) {
      return `${relPath}: missing markdown bullet "- House rules:"`;
    }
    if (!/^- Current beats existing:/m.test(content)) {
      return `${relPath}: missing markdown bullet "- Current beats existing:"`;
    }
  } else if (ext === '.json') {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(content) as Record<string, unknown>;
    } catch (err) {
      return `${relPath}: invalid JSON (${(err as Error).message})`;
    }
    if (
      typeof parsed.house_rules !== 'string' ||
      !parsed.house_rules.includes('docs/house/HOUSE-MOTION-RULE.md') ||
      !parsed.house_rules.includes('docs/house/PAYMENT-ACCOUNTS-RULE.md')
    ) {
      return `${relPath}: missing JSON field "house_rules"`;
    }
  } else if (ext === '.toml') {
    if (!/^house_rules\s*=\s*"/m.test(content)) {
      return `${relPath}: missing TOML key "house_rules"`;
    }
  } else if (ext === '.yaml' || ext === '.yml') {
    if (!/^house_rules:\s*"/m.test(content)) {
      return `${relPath}: missing YAML key "house_rules"`;
    }
  }

  return null;
}

test('docs/house/HOUSE-MOTION-RULE.md exists, carries canonical header, and matches recorded SHA-256 fixture', () => {
  const fullPath = path.join(REPO_ROOT, HOUSE_MOTION_RULE_PATH);
  assert.ok(fs.existsSync(fullPath), `Missing ${HOUSE_MOTION_RULE_PATH}`);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const firstLine = raw.split(/\r?\n/)[0];
  assert.equal(firstLine, HOUSE_MOTION_RULE_HEADER);
  const actualSha = computeNormalizedSha256(raw);
  assert.equal(
    actualSha,
    HOUSE_MOTION_RULE_SHA256,
    `${HOUSE_MOTION_RULE_PATH} SHA-256 drifted from fixture (got ${actualSha}, expected ${HOUSE_MOTION_RULE_SHA256})`,
  );
});

test('docs/house/PAYMENT-ACCOUNTS-RULE.md exists, carries canonical header, and matches recorded SHA-256 fixture', () => {
  const fullPath = path.join(REPO_ROOT, PAYMENT_ACCOUNTS_RULE_PATH);
  assert.ok(fs.existsSync(fullPath), `Missing ${PAYMENT_ACCOUNTS_RULE_PATH}`);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const firstLine = raw.split(/\r?\n/)[0];
  assert.equal(firstLine, PAYMENT_ACCOUNTS_RULE_HEADER);
  const actualSha = computeNormalizedSha256(raw);
  assert.equal(
    actualSha,
    PAYMENT_ACCOUNTS_RULE_SHA256,
    `${PAYMENT_ACCOUNTS_RULE_PATH} SHA-256 drifted from fixture (got ${actualSha}, expected ${PAYMENT_ACCOUNTS_RULE_SHA256})`,
  );
});

test('docs/house/PAYMENT-ACCOUNTS-RULE.md carries no email address (the sign-ins live in the founder vault, never in a repo)', () => {
  const raw = fs.readFileSync(path.join(REPO_ROOT, PAYMENT_ACCOUNTS_RULE_PATH), 'utf8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(raw), false);
});

test('ops/node/skills/house-boot/SKILL.md line 8 carries no Windows user folder path and enforces Address Doctrine', () => {
  const raw = fs.readFileSync(path.join(REPO_ROOT, 'ops/node/skills/house-boot/SKILL.md'), 'utf8');
  const line8 = raw.split(/\r?\n/)[7] ?? '';
  assert.equal(/[A-Za-z]:[\\/]+Users[\\/]+/i.test(raw), false);
  assert.ok(line8.includes('%USERPROFILE%'));
  assert.ok(line8.includes('the newest CLAUDE-USER-PREFERENCES file in the drop box'));
  assert.equal(line8.includes('CLAUDE-USER-PREFERENCES-v2026-10-26.md'), false);

  assert.ok(raw.includes('192.168.0.40'));
  assert.ok(raw.includes('192.168.0.15'));
  assert.ok(raw.includes('ops/fleet/fleet-map.json'));

  const retiredIpRe = new RegExp('\\b' + ['192', '168', '0', '8'].join('\\.') + '\\b');
  assert.equal(retiredIpRe.test(raw), false);

  const loopbackReachRe = new RegExp(
    '(?:https?|wss?):\\/\\/(?:local' + 'host|127\\.0\\.0\\.1)\\b|\\b(?:local' + 'host|127\\.0\\.0\\.1):\\d{2,5}\\b',
    'i',
  );
  assert.equal(loopbackReachRe.test(raw), false);

  const privateIpMatches =
    raw.match(/\b(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g) ?? [];
  const disallowedIps = privateIpMatches.filter((ip) => ip !== '192.168.0.40' && ip !== '192.168.0.15');
  assert.deepEqual(disallowedIps, []);
});

test('silent edit to PAYMENT-ACCOUNTS-RULE.md or a definition file missing its pointer fails with the file name', () => {
  const fullPath = path.join(REPO_ROOT, PAYMENT_ACCOUNTS_RULE_PATH);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const edited = raw + ' ';
  const editedSha = computeNormalizedSha256(edited);
  assert.notEqual(editedSha, PAYMENT_ACCOUNTS_RULE_SHA256);
  const message = `${PAYMENT_ACCOUNTS_RULE_PATH} SHA-256 drifted from fixture (got ${editedSha}, expected ${PAYMENT_ACCOUNTS_RULE_SHA256})`;
  assert.ok(message.includes('PAYMENT-ACCOUNTS-RULE.md'));

  const houseOnly =
    '- House rules: `docs/house/HOUSE-MOTION-RULE.md` and `docs/house/THE-HOUSE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.\n' +
    '- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).\n';
  const errMd = checkDefinitionContent('AGENTS.md', houseOnly);
  assert.ok(errMd && errMd.includes('AGENTS.md') && errMd.includes('PAYMENT-ACCOUNTS-RULE.md'));

  const errJson = checkDefinitionContent(
    'skills-lock.json',
    JSON.stringify({ house_rules: 'docs/house/HOUSE-MOTION-RULE.md' }),
  );
  assert.ok(errJson && errJson.includes('skills-lock.json'));
});

test('silent edit to HOUSE-MOTION-RULE.md or missing pointer in a definition file fails with the file name', () => {
  const fullPath = path.join(REPO_ROOT, HOUSE_MOTION_RULE_PATH);
  const raw = fs.readFileSync(fullPath, 'utf8');
  assert.notEqual(computeNormalizedSha256(raw + ' '), HOUSE_MOTION_RULE_SHA256);

  const errMd = checkDefinitionContent('AGENTS.md', '# AGENTS.md\n');
  assert.ok(errMd && errMd.includes('AGENTS.md'));

  const errJson = checkDefinitionContent('skills-lock.json', '{"version": 1}');
  assert.ok(errJson && errJson.includes('skills-lock.json'));
  const errNote = checkDefinitionContent('.agents/skills/hallmark/HOUSE-NOTE.md', '# Note\n');
  assert.ok(errNote && errNote.includes('.agents/skills/hallmark/HOUSE-NOTE.md'));
});

function isRenderedRepoDefinition(relPath: string): boolean {
  const base = path.posix.basename(relPath);
  if (
    relPath === 'AGENTS.md' ||
    relPath === 'AGENT.md' ||
    relPath === 'CLAUDE.md' ||
    relPath === 'GEMINI.md' ||
    relPath === 'CODEX.md' ||
    relPath === 'OPENCODE.md' ||
    relPath === 'GROK.md' ||
    relPath === 'GEMINI_SOUL.md' ||
    relPath === 'ops/t5500/AGENTS.t5500.md'
  ) {
    return true;
  }
  return (
    /SOUL.*\.md$/i.test(base) ||
    base === 'SKILL.md' ||
    base === 'HOUSE-NOTE.md' ||
    base === 'skill.json' ||
    base === 'gemini.toml' ||
    base === 'openai.yaml' ||
    base === 'agents.yaml'
  );
}

test('every agent definition file matched by glob carries the house rule and pull-first pointers in its own format', () => {
  const files = walkDefinitionFiles();
  assert.ok(files.length >= 150, `Expected at least 150 definition files, found ${files.length}`);

  const agentsText = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
  const failures: string[] = [];
  for (const rel of files) {
    // The house skill is one page that points at AGENTS.md; house-sync's own test checks it.
    if (rel === HOUSE_SKILL_PATH) continue;
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    // Only the two root files import AGENTS.md. Any other file must carry its own pointers.
    const followsImport = rel === 'CLAUDE.md' || rel === 'GEMINI.md';
    const err = checkDefinitionContent(rel, followsImport ? withAgentsImport(content, agentsText) : content);
    if (err) failures.push(err);
  }

  assert.deepEqual(failures, [], `Definition drift detected:\n${failures.join('\n')}`);
});

test('a file that imports AGENTS.md carries its pointers through the import, and fails without it', () => {
  const agentsText = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
  assert.equal(checkDefinitionContent('AGENTS.md', agentsText), null);
  assert.equal(checkDefinitionContent('CLAUDE.md', withAgentsImport('@AGENTS.md\n\n## Claude Code only\n', agentsText)), null);
  const noImport = checkDefinitionContent('CLAUDE.md', withAgentsImport('See AGENTS.md.\n', agentsText));
  assert.ok(noImport && noImport.includes('CLAUDE.md'));
  const inline = checkDefinitionContent('CLAUDE.md', withAgentsImport('Read @AGENTS.md first.\n', agentsText));
  assert.ok(inline && inline.includes('CLAUDE.md'), 'an import counts only on a line of its own');
});

test('definition files stamped by the older renderer carry the TROLLZ1004-SPINE managed block; house-sync files carry none', () => {
  for (const rel of HOUSE_SYNC_FILES) {
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.equal(content.includes('TROLLZ1004-SPINE'), false, `${rel} is made by house-sync and must not carry the older block`);
    assert.ok(content.includes('Made by ops/agents/house-sync.mjs'), `${rel} must carry the house-sync notice`);
  }
  const files = walkDefinitionFiles()
    .filter(isRenderedRepoDefinition)
    .filter((rel) => !HOUSE_SYNC_FILES.includes(rel));
  assert.ok(files.length >= 150, `Expected at least 150 rendered definition files, found ${files.length}`);

  const failures: string[] = [];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    const ext = path.extname(rel).toLowerCase();
    if (ext === '.md') {
      if (!content.includes('<!-- TROLLZ1004-SPINE:START -->') || !content.includes('<!-- TROLLZ1004-SPINE:END -->')) {
        failures.push(`${rel}: missing TROLLZ1004-SPINE markdown markers`);
      }
    } else if (ext === '.toml' || ext === '.yaml' || ext === '.yml') {
      if (!content.includes('# --- TROLLZ1004-SPINE:START ---') || !content.includes('# --- TROLLZ1004-SPINE:END ---')) {
        failures.push(`${rel}: missing TROLLZ1004-SPINE comment markers`);
      }
    } else if (ext === '.json') {
      const parsed = JSON.parse(content) as Record<string, unknown>;
      if (
        parsed._trollz1004_spine_start !== 'managed-by-render-agent-files' ||
        !parsed.trollz1004_spine ||
        typeof parsed.trollz1004_spine !== 'object' ||
        parsed._trollz1004_spine_end !== 'managed-by-render-agent-files'
      ) {
        failures.push(`${rel}: missing TROLLZ1004-SPINE JSON managed block`);
      }
    }
  }

  assert.deepEqual(failures, [], `Missing TROLLZ1004-SPINE managed block:\n${failures.join('\n')}`);
});

test('five vendored files are byte-identical to SOURCE-MANIFEST recorded upstream tree on origin/main', () => {
  const fixtureFullPath = path.join(REPO_ROOT, VENDORED_SKILLS_FIXTURE_PATH);
  assert.ok(fs.existsSync(fixtureFullPath), 'Missing fixture: ' + VENDORED_SKILLS_FIXTURE_PATH);
  const expectedHashes = loadVendoredSkillsFixture(fixtureFullPath);

  for (const rel of VENDORED_UPSTREAM_FILES) {
    const fullPath = path.join(REPO_ROOT, rel);
    assert.ok(fs.existsSync(fullPath), 'Missing vendored file: ' + rel);
    const expectedSha = expectedHashes.get(rel);
    assert.ok(
      expectedSha,
      `Missing recorded SHA-256 for ${rel} in ${VENDORED_SKILLS_FIXTURE_PATH}. The fixture is updated on purpose only when the manifest's upstream commit changes.`,
    );
    const actualSha = computeNormalizedSha256(fs.readFileSync(fullPath, 'utf8'));
    assert.equal(
      actualSha,
      expectedSha,
      `Vendored file ${rel} SHA-256 (${actualSha}) drifted from recorded fixture (${expectedSha}). The fixture is updated on purpose only when the manifest's upstream commit changes.`,
    );
  }
});
