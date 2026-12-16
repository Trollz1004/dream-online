---
name: create-skills
description: "Author and synchronize new skills across all harness formats (SKILL.md, agents/openai.yaml, agents/gemini.toml, skill.json) inside the repo so zero drift occurs."
version: 2.1.0
platforms: [windows, linux, macos]
---

# Create-Skills Multi-Harness Synchronizer

## Multi-Harness Rule (Zero Drift)
Different harnesses read different paths and config formats (see `docs/house/HARNESS-FILES.md`: Claude Code reads `.claude/skills/*/SKILL.md`, Codex, Gemini CLI, and Antigravity read `.agents/skills/*/SKILL.md`, and node tools read `ops/node/skills/*/SKILL.md`).
Whenever you create or update a shared repo skill:
1. Write `SKILL.md` with clean YAML frontmatter (`name`, `description`, `version`, `platforms`) — never put unescaped Windows backslashes inside double-quoted YAML strings.
2. Write `agents/openai.yaml` (`name`, `description`, `model`, `instructions_file: ../SKILL.md`).
3. Write `agents/gemini.toml` (`name`, `description`, `instructions = "../SKILL.md"`).
4. Write `skill.json` (`name`, `description`, `version`, `entry: "SKILL.md"`).
5. Run `node ops/node/sync-multi-harness-skills.mjs` to mirror the skill across `.agents/skills/`, `.claude/skills/`, `agent/skills/`, and `ops/node/skills/` inside this repository without dirtying unchanged files.
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).
