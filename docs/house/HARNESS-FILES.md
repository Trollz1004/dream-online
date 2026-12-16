# HARNESS-FILES: where each coding agent reads its instructions, skills, MCP servers and subagents

Checked 2026-12-14 against each vendor's own documentation. Every fact names the page it came from. A research helper read the pages, and the head chef opened six of them again and corrected one fact. "Not found" means the fact was looked for on those pages and is not there: never fill it in from memory. Open the linked page before you build on a line, and treat any line as stale after March 2027.

The docs write the user folder as `~`. On Windows that is `%USERPROFILE%`.

## What this means for the house

- One `AGENTS.md` serves all four programs. Codex and Antigravity read it by themselves. Claude Code reads it through the line `@AGENTS.md` in `CLAUDE.md`, and the Gemini command line through the same line in `GEMINI.md`. That is why `ops/agents/house-sync.mjs` renders those three files.
- Antigravity loads `AGENTS.md` and `GEMINI.md` together, and a bare `@file` line does not pull a file in there. So `GEMINI.md` stays short and never repeats the house block.
- A skill every program needs is rendered into two folders: `.agents/skills` for Codex, the Gemini command line and Antigravity, and `.claude/skills` for Claude Code.
- The tightest size limits: Claude Code asks for under 200 lines in `CLAUDE.md`, Antigravity cuts a rule file at 24,000 bytes, and Codex stops adding instruction files at 32 KiB in total. The rendered `AGENTS.md` stays under 70 lines, inside all three.
- MCP server entries and subagent definitions use a different file and format in every program. Only instructions and skills can be shared as they are.
- Claude Code loads every file in `%USERPROFILE%\.claude\rules` for every project. A note for one PC can live there without touching any existing file.

## Claude Code

- Project instructions: `CLAUDE.md` or `.claude/CLAUDE.md`, in the working folder and the folders above it. It reads `AGENTS.md` by itself only when no `CLAUDE.md` or `CLAUDE.local.md` exists there, from version 2.1.277. (https://code.claude.com/docs/en/memory)
- Import: a line `@path` loads that file with the file that names it. `@AGENTS.md` in `CLAUDE.md` is the documented way to share one file. (https://code.claude.com/docs/en/memory)
- User level: `%USERPROFILE%\.claude\CLAUDE.md`, and every file in `%USERPROFILE%\.claude\rules`. (https://code.claude.com/docs/en/memory)
- Rules folder: `.claude/rules/*.md`. A `paths:` field in the front matter limits a rule to matching files. (https://code.claude.com/docs/en/memory)
- Skills: `.claude/skills/<name>/SKILL.md` in the project and `%USERPROFILE%\.claude\skills` for the user. Whether it reads `.agents/skills`: not found. (https://code.claude.com/docs/en/skills)
- MCP: project servers in `.mcp.json` at the repo root, under `mcpServers`. User servers in `%USERPROFILE%\.claude.json`. The command is `claude mcp add --scope project <name> -- <command>`. (https://code.claude.com/docs/en/mcp)
- Subagents: markdown files in `.claude/agents`, with `name` and `description` in the front matter. The body is the prompt. (https://code.claude.com/docs/en/sub-agents)
- Size: under 200 lines for each `CLAUDE.md`. An import does not make the context smaller. (https://code.claude.com/docs/en/memory)

## Codex

- Project instructions: in each folder from the repo root down to the working folder it takes `AGENTS.override.md`, else `AGENTS.md`, one file per folder. Closer files come later and win. (https://learn.chatgpt.com/docs/agent-configuration/agents-md.md)
- User level: `%USERPROFILE%\.codex\AGENTS.md`, or the folder `CODEX_HOME` names. (https://learn.chatgpt.com/docs/agent-configuration/agents-md.md)
- Import syntax: not found. Rules folder: not found.
- Skills: `.agents/skills` in the working folder, its parents and the repo root, and `%USERPROFILE%\.agents\skills`. `SKILL.md` needs `name` and `description`. (https://learn.chatgpt.com/docs/build-skills.md)
- MCP: a table `[mcp_servers.<name>]` with `command` and `args`, in `%USERPROFILE%\.codex\config.toml`, or in `.codex/config.toml` for a trusted project only. The command is `codex mcp add <name> -- <command>`. Whether variables are expanded in `command` or `args`: not found. (https://learn.chatgpt.com/docs/extend/mcp.md)
- Agents: one TOML file for each agent in `.codex/agents`, with `name`, `description` and `developer_instructions`. (https://learn.chatgpt.com/docs/agent-configuration/subagents.md)
- Size: it stops adding instruction files when they reach 32 KiB together (`project_doc_max_bytes`). (https://learn.chatgpt.com/docs/agent-configuration/agents-md.md)

## Gemini command line

- Project instructions: every `GEMINI.md` in the workspace folders and the folders above them, joined together. (https://geminicli.com/docs/cli/gemini-md/)
- Import: a line `@file.md`, with a relative or absolute path. (https://geminicli.com/docs/cli/gemini-md/)
- It can read `AGENTS.md` directly: set `context.fileName` in `settings.json` to a list that includes it. (https://geminicli.com/docs/cli/gemini-md/)
- User level: `%USERPROFILE%\.gemini\GEMINI.md`. (https://geminicli.com/docs/cli/gemini-md/)
- Rules folder: not found. Size limit: not found.
- Skills: `.gemini/skills` or `.agents/skills` in the workspace, and the same two under `%USERPROFILE%`. `.agents/skills` wins inside one level. (https://geminicli.com/docs/cli/skills/)
- MCP: `mcpServers` in `.gemini/settings.json` for the project, or in `%USERPROFILE%\.gemini\settings.json` for the user. The command is `gemini mcp add <name> <command>`. (https://geminicli.com/docs/tools/mcp-server/)
- Subagents: markdown files in `.gemini/agents`, with `name` and `description` in the front matter. (https://geminicli.com/docs/core/subagents/)

## Antigravity

- Project instructions: `AGENTS.md`, `GEMINI.md`, `.agents/AGENTS.md`, `.agents/GEMINI.md` and `.agents/rules/*.md`, in the workspace folder and each folder above it up to the repo root. It joins everything it finds. (https://antigravity.google/docs/rules/)
- Import: `@[label](path)` pulls the named file in. A bare `@file` does not. (https://antigravity.google/docs/rules/)
- User level: `%USERPROFILE%\.gemini\AGENTS.md` or `GEMINI.md`, the same two under `.gemini\config`, and `.gemini\config\rules\*.md`. The Gemini command line reads the same `%USERPROFILE%\.gemini\GEMINI.md`. (https://antigravity.google/docs/rules/)
- Rules folder: a file inside `rules` must start with front matter that names a valid `trigger`, or it is dropped without a word. `AGENTS.md` and `GEMINI.md` need none. (https://antigravity.google/docs/rules/)
- Skills: `.agents/skills/<name>/SKILL.md` in the workspace, and `%USERPROFILE%\.gemini\config\skills` or `%USERPROFILE%\.agents\skills`. `SKILL.md` needs a `description`. (https://antigravity.google/docs/skills/)
- MCP: `mcpServers` in `.agents/mcp_config.json` for the workspace, or in `%USERPROFILE%\.gemini\config\mcp_config.json` for the user. An entry needs `command`, and may have `args`, `env` and `cwd`. The command `agy mcp add <name> <command>` writes the user file. Whether variables are expanded in `command` or `args`: not found. (https://antigravity.google/docs/mcp/)
- Subagents: `.agents/agents/<name>.md` in the workspace. Their front matter: not found. (https://antigravity.google/docs/customization-discovery/)
- Size: a rule file is cut at 24,000 bytes. All always-on rules share 20,000 tokens, and the largest are reduced to pointers when that is passed. (https://antigravity.google/docs/rules/)
