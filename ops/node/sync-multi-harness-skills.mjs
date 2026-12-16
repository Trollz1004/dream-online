import fs from 'node:fs';
import path from 'node:path';

const HOUSE_RULES_POINTER =
  'docs/house/HOUSE-MOTION-RULE.md, docs/house/THE-HOUSE.md and docs/house/PAYMENT-ACCOUNTS-RULE.md. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.';
const CURRENT_BEATS_EXISTING_POINTER =
  'Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (ops/handoffs/FABLE-HANDOFFS-2026-11-06.md section 0).';

const SKILLS = [
  {
    name: 'caveman',
    description: 'Ultra-terse, outcome-first communication and organic anti-slop hook drafting. Cuts filler while keeping technical accuracy 100% intact.',
    body: `# Caveman & Zero-Fluff Communication Skill

## When to Use
- Session skill across all harnesses in this repository.
- Default to outcome-first, linear sentences with zero filler for Founder Joshua Coleman.
- For session-end notes (see \`docs/house/MEMORY.md\`), write short factual lines (DID / BROKE / NEXT / BLOCKED / FILES) with zero filler.

## Rules
1. Lead with the outcome in the first sentence.
2. No dense tables, no ASCII art, no arrow chains, no corporate filler.
3. Keep code, paths, commands, and commit hashes exact. Never hardcode a Windows user folder name in portable specs; use \`%USERPROFILE%\` or \`%LOCALAPPDATA%\`.
`
  },
  {
    name: 'i-have-adhd',
    description: 'Mandatory accessibility and cognitive-clarity skill for Founder Joshua Coleman (gradually losing vision + fast context switching). Outcome first, linear prose, pick-up-cold ready.',
    body: `# I-Have-ADHD & Low-Vision Accessibility Skill

## Who This Is For
Founder Joshua Coleman (electrician founder, gradually losing his vision, fast context switching across the house nodes in \`docs/house/NODES.md\` and multiple business streams).

## Non-Negotiable Formatting Rules
1. **Outcome First**: State the result in the very first sentence before any background.
2. **Short Parallel Lists & Plain Complete Sentences**: Never use markdown tables for prose, never use ASCII art diagrams, and never write telegraphic fragments in user-facing replies.
3. **High-Contrast WCAG AAA UI**: Front-facing HTML/UI must use clean high-contrast dark surfaces, large readable typography, plain labels, screen-reader support, and zero visual clutter.
4. **Pick-Up-Cold Ready**: Every session note (see \`docs/house/MEMORY.md\`) must state what changed, where it lives, and how it was verified so any session can resume cold in 10 seconds.
`
  },
  {
    name: 'find-skills',
    description: 'Automatic skill discovery across .agents/skills, .claude/skills, agent/skills, ops/node/skills, and the Agent Marketplace before improvising workarounds.',
    body: `# Find-Skills Discovery Protocol

## Mandatory Session Rule
Before improvising a manual workaround or claiming a capability is missing:
1. Check local synchronized skill roots in this repository:
   - \`.agents/skills/<name>/SKILL.md\`
   - \`.claude/skills/<name>/SKILL.md\`
   - \`agent/skills/<name>/SKILL.md\`
   - \`ops/node/skills/<name>/SKILL.md\`
2. Check \`docs/house/TOOLS.md\` and \`docs/house/HARNESS-FILES.md\` for where each harness reads skills.
3. Load the matching skill and follow its verification gates (\`reverse-engineer-anything\` and \`remake\` are trusted three only, see \`docs/house/TRUSTED-MODELS.md\`).
`
  },
  {
    name: 'create-skills',
    description: 'Author and synchronize new skills across all harness formats (SKILL.md, agents/openai.yaml, agents/gemini.toml, skill.json) inside the repo so zero drift occurs.',
    body: `# Create-Skills Multi-Harness Synchronizer

## Multi-Harness Rule (Zero Drift)
Different harnesses read different paths and config formats (see \`docs/house/HARNESS-FILES.md\`: Claude Code reads \`.claude/skills/*/SKILL.md\`, Codex, Gemini CLI, and Antigravity read \`.agents/skills/*/SKILL.md\`, and node tools read \`ops/node/skills/*/SKILL.md\`).
Whenever you create or update a shared repo skill:
1. Write \`SKILL.md\` with clean YAML frontmatter (\`name\`, \`description\`, \`version\`, \`platforms\`) — never put unescaped Windows backslashes inside double-quoted YAML strings.
2. Write \`agents/openai.yaml\` (\`name\`, \`description\`, \`model\`, \`instructions_file: ../SKILL.md\`).
3. Write \`agents/gemini.toml\` (\`name\`, \`description\`, \`instructions = "../SKILL.md"\`).
4. Write \`skill.json\` (\`name\`, \`description\`, \`version\`, \`entry: "SKILL.md"\`).
5. Run \`node ops/node/sync-multi-harness-skills.mjs\` to mirror the skill across \`.agents/skills/\`, \`.claude/skills/\`, \`agent/skills/\`, and \`ops/node/skills/\` inside this repository without dirtying unchanged files.
`
  },
  {
    name: 'brainstorming',
    description: 'Structured multi-angle design exploration before implementation. Compares clean-room approaches, zero-TOS-risk compliance, and accessibility before writing code.',
    body: `# Brainstorming & Clean-Room Architecture Skill

## Protocol
1. **Restate Goal & Lens Check**: Frame who the real human viewer is (Rule One), and evaluate person, technical, WCAG AAA accessibility, and zero-vendor-lock-in lenses.
2. **Compare 2-3 Clean-Room Approaches**:
   - Author 100% in-house clean-room implementations with zero third-party runtime lock-in.
   - Study tools \`reverse-engineer-anything\` (REA) and \`remake\` are trusted three only, see \`docs/house/TRUSTED-MODELS.md\`.
3. **Select & Plan**: Pick the simplest deterministic design that requires zero marginal spend and passes TDD.
`
  },
  {
    name: 'superpowers',
    description: 'Full-stack autonomous execution loop: Spec -> Plan -> TDD (Red/Green/Refactor) -> Implement -> Verify (Rule One) -> Commit -> Session Note.',
    body: `# Superpowers Autonomous Execution Skill

## Execution Loop
1. **SPEC**: Read \`AGENTS.md\`, \`docs/house/INDEX.md\`, \`docs/standards/AGENT-STANDARD.md\`, and session memory per \`docs/house/MEMORY.md\`.
2. **PLAN**: Brainstorm 2-3 clean-room approaches and break the work into small, deterministic modules (\`reverse-engineer-anything\` and \`remake\` are trusted three only, see \`docs/house/TRUSTED-MODELS.md\`).
3. **TDD (Mandatory)**: Write the failing test first (\`node --test\` / \`npm test\` / \`npm run lint\`), then implement until 100% green.
4. **IMPLEMENT**: Author complete production code with zero placeholders or TODO stubs.
5. **VERIFY (Rule One)**: Prove on the real artifact with real HTTP/process checks and screenshots for any UI (\`AGENTS.md\` law 9). Anything started or scheduled on a PC runs with no window (\`AGENTS.md\` law 4).
6. **COMMIT**: Commit to the pull request branch. Never push to \`main\`; who merges is laws 1 and 2 in \`AGENTS.md\`.
7. **MEMORY**: Record the session note per \`docs/house/MEMORY.md\`.
`
  },
  {
    name: 'tdd',
    description: 'Mandatory Test-Driven Development (RED -> GREEN -> REFACTOR). Every feature or bugfix requires automated tests written and verified before completion.',
    body: `# Mandatory TDD (Test-Driven Development) Skill

## Non-Negotiable Gate
1. **RED**: Write or extend an automated test (\`node --test\`, \`npm test\`, \`npm run lint\`, or \`pytest\`) that reproduces the bug or specifies the new capability, and see it fail first.
2. **GREEN**: Write the minimal clean-room implementation to pass the test suite (100% pass required).
3. **REFACTOR**: Clean up duplication while keeping all tests green, then commit to the pull request branch (who merges is laws 1 and 2 in \`AGENTS.md\`).
`
  },
  {
    name: 'test-driven-development',
    description: 'Alias for mandatory TDD skill (RED -> GREEN -> REFACTOR) ensuring compatibility with harnesses expecting test-driven-development.',
    body: `# Test-Driven Development (TDD Mandatory) Skill

Follow the \`tdd\` skill: RED (write failing test first) -> GREEN (implement and pass 100% of suite) -> REFACTOR -> COMMIT to the pull request branch (who merges is laws 1 and 2 in \`AGENTS.md\`). Never push or present untested code.
`
  },
  {
    name: 'verification-before-completion',
    description: 'Rule One verification: done means the real human user would accept it after checking the real file, endpoint, or screen. Requires full test pass, live verification, and real screenshots for any UI.',
    body: `# Verification Before Completion — Rule One

## Before Calling Anything Done, Working, Fixed, or Verified
1. **State the Human Viewer**: Say who the person is (for example, Founder Joshua Coleman reading on his screen, or a customer on \`onlinerecycle.net\` or \`youandinotai.com\`).
2. **Run Real Test Suites & Live Probes**: Run \`npm run lint\` and \`npm test\`, and check the real file, process, or HTTP endpoint using LAN addresses from \`ops/fleet/fleet-map.json\` (\`AGENTS.md\` law 9).
3. **Clean-Room Ownership**: Verify all code, copy, and assets are our own work with zero source-site residue (\`reverse-engineer-anything\` and \`remake\` are trusted three only, see \`docs/house/TRUSTED-MODELS.md\`).
4. **Capture & Check Real Screenshots**: For any screen or UI, capture the picture beside its reference and run the Eyes gate (\`docs/house/HOUSE-MOTION-RULE.md\`), then commit to the pull request branch (who merges is laws 1 and 2 in \`AGENTS.md\`).
`
  },
  {
    name: 'obsidian-save',
    description: 'Session-start read and session-end caveman note in your own place on your PC, following docs/house/MEMORY.md.',
    body: `# Obsidian Session Note Skill

## Protocol
1. **Memory Pointer**: Follow \`docs/house/MEMORY.md\` for every memory store, who can reach it, and the one place you write.
2. **Session Start**: Read \`docs/house/INDEX.md\` and your own previous note as listed in \`docs/house/MEMORY.md\`. Never edit, move, or delete another agent's memory, notes, or logs (\`AGENTS.md\` law 8).
3. **Session End**: Write a terse caveman session note (\`DID / BROKE / NEXT / BLOCKED / FILES\`) in your own place per \`docs/house/MEMORY.md\`, using \`%USERPROFILE%\` and \`%LOCALAPPDATA%\` portable paths only and never writing secrets or environment values (\`AGENTS.md\` laws 3 and 4).
`
  },
  {
    name: 'openviking',
    description: 'Hierarchical L0/L1/L2 context indexing format (viking://dream/...); see docs/house/MEMORY.md for active memory stores.',
    body: `# OpenViking L0/L1/L2 Context Indexing Skill

## Protocol
- Format structured checkpoints with \`vikingUri\` (\`viking://dream/<scope>/<slug>\`), \`l0Abstract\` (one-sentence summary), \`l1Overview\` (metadata and verification), and \`l2Markdown\` (full Markdown note).
- Memory stores, reachability, and where to write are defined in \`docs/house/MEMORY.md\`.
`
  },
  {
    name: 'supabase',
    description: 'Supabase pgvector and SQL checkpoint layer for CRM telemetry; see docs/house/MEMORY.md for session memory.',
    body: `# Supabase pgvector & SQL Checkpoint Skill

## Protocol
- Session memory rules and active stores live in \`docs/house/MEMORY.md\`.
- For application and CRM SQL or pgvector queries, keep secrets named only in environment variables (\`AGENTS.md\` law 3) and verify against real responses (\`AGENTS.md\` law 9).
`
  }
];

function resolveRepoRoot(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--repo-only') continue;
    if (arg === '--root') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --root');
      }
      return path.resolve(next);
    }
  }
  return path.resolve(import.meta.dirname, '..', '..');
}

const REPO_ROOT = resolveRepoRoot(process.argv.slice(2));

const ROOTS = [
  path.join(REPO_ROOT, '.agents/skills'),
  path.join(REPO_ROOT, '.claude/skills'),
  path.join(REPO_ROOT, 'agent/skills'),
  path.join(REPO_ROOT, 'ops/node/skills'),
];

// Recursive mkdir follows junctions, so inspect existing parents before creating anything.
function checkSkillPath(target) {
  let current = REPO_ROOT;
  for (const part of path.relative(REPO_ROOT, target).split(path.sep)) {
    current = path.join(current, part);
    const entry = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!entry) return;
    if (entry.isSymbolicLink() || (entry.isFile() && entry.nlink > 1)) {
      throw new Error('Refusing linked skill path: ' + path.relative(REPO_ROOT, current));
    }
  }
}

function writeFileIfChanged(filePath, newContent) {
  checkSkillPath(filePath);
  const normalizedNew = newContent.replace(/\r\n/g, '\n');
  if (fs.existsSync(filePath)) {
    const existingRaw = fs.readFileSync(filePath, 'utf8');
    const normalizedExisting = existingRaw.replace(/\r\n/g, '\n');
    if (normalizedExisting === normalizedNew) {
      return false;
    }
    const usesCrlf = existingRaw.includes('\r\n');
    const outContent = usesCrlf ? normalizedNew.replace(/\n/g, '\r\n') : normalizedNew;
    fs.writeFileSync(filePath, outContent, 'utf8');
    return true;
  }
  const outContent = process.platform === 'win32' ? normalizedNew.replace(/\n/g, '\r\n') : normalizedNew;
  fs.writeFileSync(filePath, outContent, 'utf8');
  return true;
}

let updatedCount = 0;

for (const root of ROOTS) {
  for (const skill of SKILLS) {
    if (skill.description.includes('\\')) {
      throw new Error(`Backslash found in description for ${skill.name}`);
    }
    const skillDir = path.join(root, skill.name);
    const agentsDir = path.join(skillDir, 'agents');
    checkSkillPath(agentsDir);
    fs.mkdirSync(agentsDir, { recursive: true });

    const skillMd = `---
name: ${skill.name}
description: "${skill.description}"
version: 2.1.0
platforms: [windows, linux, macos]
---

${skill.body.trimEnd()}
- House rules: \`docs/house/HOUSE-MOTION-RULE.md\`, \`docs/house/THE-HOUSE.md\` and \`docs/house/PAYMENT-ACCOUNTS-RULE.md\`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (\`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md\` section 0).
`;

    const openaiYaml = `name: ${skill.name}
description: "${skill.description}"
version: 2.1.0
model: gpt-6-astra
instructions_file: ../SKILL.md
house_rules: "${HOUSE_RULES_POINTER}"
current_beats_existing: "${CURRENT_BEATS_EXISTING_POINTER}"
`;

    const geminiToml = `name = "${skill.name}"
description = "${skill.description}"
version = "2.1.0"
model = "gemini-4-carbon-high"
instructions = "../SKILL.md"
house_rules = "${HOUSE_RULES_POINTER}"
current_beats_existing = "${CURRENT_BEATS_EXISTING_POINTER}"
`;

    const skillJson = JSON.stringify(
      {
        house_rules: HOUSE_RULES_POINTER,
        current_beats_existing: CURRENT_BEATS_EXISTING_POINTER,
        name: skill.name,
        description: skill.description,
        version: '2.1.0',
        entry: 'SKILL.md',
        harnesses: ['claude', 'gemini', 'codex', 'hermes', 'opencode', 'agy'],
      },
      null,
      2,
    ) + '\n';

    if (writeFileIfChanged(path.join(skillDir, 'SKILL.md'), skillMd)) updatedCount++;
    if (writeFileIfChanged(path.join(agentsDir, 'openai.yaml'), openaiYaml)) updatedCount++;
    if (writeFileIfChanged(path.join(agentsDir, 'gemini.toml'), geminiToml)) updatedCount++;
    if (writeFileIfChanged(path.join(skillDir, 'skill.json'), skillJson)) updatedCount++;
  }
}

console.log(`Synchronized ${SKILLS.length} repo skills across ${ROOTS.length} repo roots (${updatedCount} files updated).`);
