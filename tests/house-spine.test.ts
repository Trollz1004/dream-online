import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as fleetMjs from '../ops/fleet/fleet-map.mjs';

const require = createRequire(import.meta.url);
const fleetCjs = require('../ops/fleet/fleet-map.cjs') as Record<string, unknown>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const HOUSE_DOC_PATHS = [
  'docs/house/SPINE.md',
  'docs/house/ADDRESS-DOCTRINE.md',
  'docs/house/NODES.md',
  'docs/house/PIPELINE.md',
  'docs/house/TRUSTED-MODELS.md',
  'docs/house/THE-HOUSE.md',
] as const;

// The six pages above plus the two written on 2026-12-14. None may hold a banned name, a loopback
// reach URL, a typed user folder or the barred public wording.
const HOUSE_GUARDED_DOC_PATHS = [...HOUSE_DOC_PATHS, 'docs/house/MEMORY.md', 'docs/house/TOOLS.md'] as const;

const SPINE_POINTER_TARGETS = [
  'docs/house/ADDRESS-DOCTRINE.md',
  'docs/house/NODES.md',
  'docs/house/PIPELINE.md',
  'docs/house/TRUSTED-MODELS.md',
  'docs/house/THE-HOUSE.md',
  'docs/house/HOUSE-MOTION-RULE.md',
  'docs/house/PAYMENT-ACCOUNTS-RULE.md',
  'ops/fleet/fleet-map.json',
] as const;

const STAGE_E2_E4_TOOL_PATHS = [
  'ops/agents/house-sync.mjs',
  'ops/agents/render-agent-files.ps1',
  'ops/agents/check-agent-drift.ps1',
  'ops/agents/env-names-check.ps1',
  'env.required.json',
] as const;

const DOCTRINE_FILES_NO_COPY = [
  'docs/house/ADDRESS-DOCTRINE.md',
  'docs/house/NODES.md',
  'docs/house/PIPELINE.md',
  'docs/house/TRUSTED-MODELS.md',
  'docs/house/THE-HOUSE.md',
  'docs/house/HOUSE-MOTION-RULE.md',
  'docs/house/PAYMENT-ACCOUNTS-RULE.md',
] as const;

// Build forbidden patterns dynamically so this test file itself never contains literal triggers.
const RETIRED_THIRD_NODE_RE = new RegExp(
  [
    'sabre' + 'tooth',
    'saber' + 'tooth',
    '\\b90' + '20\\b',
    ['192', '168', '0', '8'].join('\\.'),
    '\\bjar' + 'vis\\b',
  ].join('|'),
  'i',
);

const LOOPBACK_REACH_RE = new RegExp(
  [
    '(?:https?|wss?):\\/\\/(?:local' + 'host|127\\.0\\.0\\.1)\\b',
    '\\b(?:local' + 'host|127\\.0\\.0\\.1):\\d{2,5}\\b',
  ].join('|'),
  'i',
);

const LITERAL_USER_PATH_RE = new RegExp(
  [
    '(?<![A-Za-z0-9])[cC]:[\\/]+(?:[uU]sers)[\\/]+[a-zA-Z0-9_.-]+',
    '(?:\\/Users\\/' + 'joshl)',
    'NSFW_' + 'BOTS',
  ].join('|'),
);

const MISSION_CHARITY_RE = new RegExp(
  [
    '\\bchar' + 'ity\\b',
    '\\bshri' + 'ners\\b',
    'for' + 'thekids',
    '\\bnon-?prof' + 'it\\b',
    'our\\s+miss' + 'ion\\s+is',
    'miss' + 'ion\\s+statement',
    'until\\s+no\\s+kid\\s+in\\s+need',
  ].join('|'),
  'i',
);

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function extractProseClauses(markdown: string): string[] {
  const clauses: string[] = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('```')) continue;
    const stripped = line.replace(/^[-*\d.)\s]+/, '').trim();
    if (stripped.length >= 45) {
      clauses.push(stripped);
    }
    for (const sentence of stripped.split(/(?<=[.!?])\s+/)) {
      const cleanSentence = sentence.trim();
      const words = cleanSentence.split(/\s+/).filter(Boolean);
      if (words.length >= 8 && cleanSentence.length >= 40) {
        clauses.push(cleanSentence);
      }
    }
  }
  return clauses;
}

test('Stage E1: all six docs/house doctrine and spine files exist', () => {
  for (const relPath of HOUSE_DOC_PATHS) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, relPath)), `Missing ${relPath}`);
  }
});

test('Stage E1: docs/house/SPINE.md is concise (<= 40 non-empty lines), pointers-only, and copies no doctrine prose', () => {
  const spineText = readRepoFile('docs/house/SPINE.md');
  const nonEmptyLines = spineText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  assert.ok(
    nonEmptyLines.length > 0 && nonEmptyLines.length <= 40,
    `SPINE.md must have <= 40 non-empty lines (got ${nonEmptyLines.length})`,
  );

  for (const target of SPINE_POINTER_TARGETS) {
    assert.ok(
      spineText.includes(target),
      `SPINE.md must link/point to ${target}`,
    );
  }

  for (const toolPath of STAGE_E2_E4_TOOL_PATHS) {
    assert.ok(
      spineText.includes(toolPath),
      `SPINE.md must note Stage E2-E4 tooling path ${toolPath}`,
    );
  }

  for (const docPath of DOCTRINE_FILES_NO_COPY) {
    const docText = readRepoFile(docPath);
    const proseClauses = extractProseClauses(docText);
    for (const clause of proseClauses) {
      assert.equal(
        spineText.includes(clause),
        false,
        `SPINE.md must not copy prose from ${docPath}: "${clause.slice(0, 60)}..."`,
      );
    }
  }
});

test('Stage E1: none of the guarded docs/house/*.md files contain retired node names, jarvis, loopback reach URLs, literal user paths, or mission/charity wording', () => {
  for (const relPath of HOUSE_GUARDED_DOC_PATHS) {
    const content = readRepoFile(relPath);
    assert.equal(
      RETIRED_THIRD_NODE_RE.test(content),
      false,
      `${relPath} must not contain retired third-node names/IPs or jarvis`,
    );
    assert.equal(
      LOOPBACK_REACH_RE.test(content),
      false,
      `${relPath} must not contain loopback reach URLs`,
    );
    assert.equal(
      LITERAL_USER_PATH_RE.test(content),
      false,
      `${relPath} must not contain literal Windows/macOS user paths or private project path names`,
    );
    assert.equal(
      MISSION_CHARITY_RE.test(content),
      false,
      `${relPath} must not contain mission or charity wording`,
    );
  }
});

test('Stage E1: docs/house/NODES.md names every fleet node, keeps the boundary rules, and copies no address or port out of the fleet map', () => {
  const text = readRepoFile('docs/house/NODES.md');
  const map = fleetMjs.loadFleetMap() as { nodes: Record<string, { id: string; name: string }> };
  const nodes = Object.values(map.nodes);
  assert.equal(nodes.length, 3);
  for (const node of nodes) {
    assert.ok(text.includes(node.name), `NODES.md must name the node ${node.name}`);
    assert.ok(new RegExp(`\\bid ${node.id}\\b`).test(text), `NODES.md must give the fleet id ${node.id}`);
  }
  assert.doesNotMatch(text, /Two `Trollz1004` nodes/i);
  assert.match(text, /Three `Trollz1004` nodes/i);

  // One fact, one home: addresses and ports live in the fleet map and are never copied here.
  assert.doesNotMatch(
    text,
    /\b(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/,
    'NODES.md must not copy an address out of the fleet map',
  );
  assert.doesNotMatch(text, /:\d{4,5}\b/, 'NODES.md must not copy a port out of the fleet map');
  assert.match(text, /ops\/fleet\/fleet-map\.json/);

  assert.match(text, /Heavy builds go to the wheel/i);
  assert.match(text, /inbox/i);
  assert.match(text, /never built on the T5500/i);
  assert.doesNotMatch(
    text,
    /the third machine is a separate test node under a separate GitHub account/i,
  );
  assert.match(text, /never named or reached from `Trollz1004` code/i);
  assert.match(text, /separate private project/i);
  assert.match(text, /drop box/i);
});

test('docs/house/ADDRESS-DOCTRINE.md, SPINE.md, and INDEX.md agree on the three-node fleet with i9 (192.168.0.74)', () => {
  const doctrineText = readRepoFile('docs/house/ADDRESS-DOCTRINE.md');
  assert.doesNotMatch(doctrineText, /Only two nodes exist/i);
  assert.match(doctrineText, /192\.168\.0\.40/);
  assert.match(doctrineText, /192\.168\.0\.15/);
  assert.match(doctrineText, /192\.168\.0\.74/);
  assert.match(doctrineText, /STUDIO-4070TI/);

  const spineText = readRepoFile('docs/house/SPINE.md');
  assert.match(spineText, /\[Nodes\]\(docs\/house\/NODES\.md\).*STUDIO-4070TI/);

  const indexText = readRepoFile('docs/house/INDEX.md');
  assert.equal(LOOPBACK_REACH_RE.test(indexText), false);
  assert.equal(RETIRED_THIRD_NODE_RE.test(indexText), false);
  assert.equal(LITERAL_USER_PATH_RE.test(indexText), false);
  assert.match(
    indexText,
    /`docs\/house\/NODES\.md` and `docs\/house\/ADDRESS-DOCTRINE\.md`:.*three.*i9/i,
  );
});

test('Stage E1: docs/house/PIPELINE.md covers brainstorm, Panda routing, [A]/[B] TDD, expediter 5 upgrades, judges, and PR/commit format', () => {
  const text = readRepoFile('docs/house/PIPELINE.md');
  assert.match(text, /superpowers/i);
  assert.match(text, /192\.168\.0\.40:8765/);
  assert.match(text, /gemini-3\.8-flash/);
  assert.match(text, /gemini-4-hydrogen/);
  assert.match(text, /\[A\]/);
  assert.match(text, /\[B\]/);
  assert.match(text, /TDD/i);
  assert.match(text, /task goal/i);
  assert.match(text, /funding goal/i);
  assert.match(text, /five/i);
  assert.match(text, /Gemini 4 Carbon/);
  assert.match(text, /Codex/);
  assert.match(text, /Fable/);
  assert.match(text, /\[YYYY-MM-DD #NNNN\] title, by NAME/);
  assert.match(text, /Authored-by: NAME/);
  for (const name of ['Josh', 'Gemini Carbon', 'GPT-6 Astra', 'GPT-6.1 Sol', 'Codex', 'Opus', 'Fable']) {
    assert.ok(text.includes(name), `PIPELINE.md must list author name ${name}`);
  }
});

test('Stage E1: docs/house/TRUSTED-MODELS.md covers trusted three families, Builder vs Trusted-three tool gate, and official browsers', () => {
  const text = readRepoFile('docs/house/TRUSTED-MODELS.md');
  assert.match(text, /Opus 5\.5/);
  assert.match(text, /Fable/);
  assert.match(text, /Gemini 4 Carbon/);
  assert.match(text, /GPT-6 Astra/);
  assert.match(text, /GPT-6\.1 Sol/);
  assert.match(text, /Codex/);
  assert.match(text, /No raw provider API keys/i);
  assert.match(text, /Builder/);
  assert.match(text, /Trusted-three/);
  assert.match(text, /morluto\/rea/);
  assert.match(text, /remake/i);
  assert.match(text, /Agent-Reach/);
  assert.match(text, /last30days/);
  assert.match(text, /YouTube/i);
  assert.match(text, /Gemini in Chrome/);
  assert.match(text, /Claude in Chrome/);
  assert.match(text, /Codex for Chrome/);
});

test('Stage E1: docs/house/THE-HOUSE.md preserves the 10 House rules and tribute while updating nodes and monitoring', () => {
  const text = readRepoFile('docs/house/THE-HOUSE.md');
  assert.match(text, /## The nodes/);
  assert.match(text, /192\.168\.0\.40/);
  assert.match(text, /192\.168\.0\.15/);
  assert.match(text, /192\.168\.0\.74/);
  assert.match(text, /STUDIO-4070TI/);
  assert.doesNotMatch(text, /the third machine is a separate test node/i);
  assert.doesNotMatch(text, /both nodes' services/i);
  assert.match(text, /Mission OS/);
  assert.match(text, /192\.168\.0\.15:3130/);
  assert.match(text, /docs\/ops\/MISSION-OS-API\.md/);
  assert.match(text, /## The rules that stand above everything/);
  for (let i = 1; i <= 10; i += 1) {
    assert.match(text, new RegExp(`^${i}\\.\\s+\\*\\*`, 'm'), `THE-HOUSE.md missing rule ${i}`);
  }
  assert.match(text, /## The tribute/);
  assert.match(text, /tribute to Claude/i);
});

test('Stage E1: ops/fleet/fleet-map.json, .mjs, and .cjs expose spine, repos, harnesses, and helper functions', () => {
  const map = fleetMjs.loadFleetMap() as Record<string, unknown>;
  assert.equal(map.spine, 'docs/house/SPINE.md');

  const getSpinePathMjs = (fleetMjs as Record<string, unknown>).getSpinePath as ((m?: unknown) => string) | undefined;
  const getNodeReposMjs = (fleetMjs as Record<string, unknown>).getNodeRepos as ((id: string, m?: unknown) => string[]) | undefined;
  const getNodeHarnessesMjs = (fleetMjs as Record<string, unknown>).getNodeHarnesses as ((id: string, m?: unknown) => string[]) | undefined;
  const getSpinePathCjs = fleetCjs.getSpinePath as ((m?: unknown) => string) | undefined;
  const getNodeReposCjs = fleetCjs.getNodeRepos as ((id: string, m?: unknown) => string[]) | undefined;
  const getNodeHarnessesCjs = fleetCjs.getNodeHarnesses as ((id: string, m?: unknown) => string[]) | undefined;

  assert.equal(typeof getSpinePathMjs, 'function');
  assert.equal(typeof getNodeReposMjs, 'function');
  assert.equal(typeof getNodeHarnessesMjs, 'function');
  assert.equal(typeof getSpinePathCjs, 'function');
  assert.equal(typeof getNodeReposCjs, 'function');
  assert.equal(typeof getNodeHarnessesCjs, 'function');

  assert.equal(getSpinePathMjs!(), 'docs/house/SPINE.md');
  assert.equal(getSpinePathCjs!(), 'docs/house/SPINE.md');

  const aw = fleetMjs.getNode('alienware') as Record<string, unknown>;
  const t5 = fleetMjs.getNode('t5500') as Record<string, unknown>;
  const i9 = fleetMjs.getNode('i9') as Record<string, unknown>;
  assert.equal(aw.githubAccount, 'Trollz1004');
  assert.equal(t5.githubAccount, 'Trollz1004');
  assert.equal(i9.githubAccount, 'Trollz1004');
  assert.equal(i9.name, 'STUDIO-4070TI');
  assert.equal(i9.host, '192.168.0.78');
  assert.equal(i9.ip, '192.168.0.78');
  assert.equal(i9.role, 'mission-os-and-streaming');

  assert.deepEqual(getNodeReposMjs!('alienware'), [
    'Trollz1004/dream-online',
    'Trollz1004/swarm-command',
    'Trollz1004/ANTIGRAVITY',
  ]);
  assert.deepEqual(getNodeReposCjs!('t5500'), [
    'Trollz1004/ANTIGRAVITY',
    'Trollz1004/dream-online',
  ]);
  assert.deepEqual(getNodeReposMjs!('i9'), [
    'Trollz1004/ANTIGRAVITY',
  ]);
  assert.deepEqual(getNodeReposCjs!('i9'), [
    'Trollz1004/ANTIGRAVITY',
  ]);

  assert.deepEqual(getNodeHarnessesMjs!('alienware'), [
    'agy',
    'claude-code',
    'codex',
    'gemini',
    'hermes',
    'openclaw',
    'freebuff',
    'free-claude-code',
  ]);
  assert.deepEqual(getNodeHarnessesCjs!('t5500'), [
    'agy',
    'claude-code',
    'codex',
    'gemini',
    'hermes',
    'openclaw',
    'omniroute',
  ]);
  assert.deepEqual(getNodeHarnessesMjs!('i9'), [
    'claude-code',
    'hermes',
    'freebuff',
    'codex',
    'ollama',
    'pinokio',
  ]);
  assert.deepEqual(getNodeHarnessesCjs!('i9'), [
    'claude-code',
    'hermes',
    'freebuff',
    'codex',
    'ollama',
    'pinokio',
  ]);
});

const HOUSE_BLOCK_START = '<!-- HOUSE:START -->';
const HOUSE_BLOCK_END = '<!-- HOUSE:END -->';

// Standing pointers and rulings every agent must always have loaded. Wording is pinned on purpose:
// a silent edit to a ruling fails here. Change ops/agents/house/block.md and this list together.
const REQUIRED_HOUSE_BLOCK_TEXT = [
  '`docs/house/INDEX.md`: where everything is. Start here.',
  'Newest rulings: the claude.ai project "Ai-Dream-Team".',
  'Money first, proven first (ruled 2026-12-25): nothing new is built until a cheap test shows someone will pay. Game work is not paused (the 2026-11-13 pause is retired): do it when Josh or a ticket asks.',
  'The wheel: tickets in the .fable-kitchen inbox on the Alienware; runner `ops/router/inbox-runner.ts` in dream-online; lane rules in orders/RULES.md in the kitchen.',
  'Merging (ruled 2026-11-16): nothing merges with a failing required check; platform and marketing changes need the checks plus one trusted review; game and engine work keeps two offerings and two judges; whoever merges looks at the files and leaves a one-line verdict.',
  'Public text passes the go gate: the product does what the text says, stop-slop plus a humanizer pass, only what is true, every outside fact links the exact page.',
  'Marketing team log: https://github.com/Trollz1004/ANTIGRAVITY/tree/main/marketing/team (public; nothing private goes in).',
  'A separate private project, with its account, repos, folders and files, is never named, opened or reached from here.',
  'Memory belongs to whoever wrote it.',
] as const;

test('AGENTS.md carries the house block once with the standing pointers, and CLAUDE.md and GEMINI.md import it instead of copying it', () => {
  const agents = readRepoFile('AGENTS.md');
  assert.equal(agents.split(HOUSE_BLOCK_START).length, 2, 'AGENTS.md must hold exactly one house block start marker');
  assert.equal(agents.split(HOUSE_BLOCK_END).length, 2, 'AGENTS.md must hold exactly one house block end marker');
  const startIdx = agents.indexOf(HOUSE_BLOCK_START);
  const endIdx = agents.indexOf(HOUSE_BLOCK_END);
  assert.ok(endIdx > startIdx, 'the house block must close after it opens');
  const block = agents.slice(startIdx, endIdx);
  for (const needle of REQUIRED_HOUSE_BLOCK_TEXT) {
    assert.ok(block.includes(needle), `AGENTS.md house block missing: ${needle}`);
  }

  for (const relPath of ['CLAUDE.md', 'GEMINI.md'] as const) {
    const content = readRepoFile(relPath);
    assert.ok(content.split(/\r?\n/).includes('@AGENTS.md'), `${relPath} must import AGENTS.md on a line of its own`);
    assert.equal(content.includes(HOUSE_BLOCK_START), false, `${relPath} must import the house block, not copy it`);
  }

  for (const relPath of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'] as const) {
    const content = readRepoFile(relPath);
    assert.equal(content.includes('TROLLZ1004-SPINE'), false, `${relPath} must not carry the older managed block`);
    assert.equal(/^- Address doctrine:/m.test(content), false, `${relPath} must not copy the Address doctrine line`);
    assert.equal(
      content.includes('ops/handoffs/FABLE-HANDOFFS-2026-11-06.md'),
      false,
      `${relPath} must not point to removed file ops/handoffs/FABLE-HANDOFFS-2026-11-06.md`,
    );
    assert.equal(
      content.includes('graphify-out/graph.json') || content.includes('Agent Universal/agent-workflow-graphy.json'),
      false,
      `${relPath} must not point to removed Graphy files`,
    );
  }
});
