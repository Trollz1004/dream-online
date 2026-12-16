# TOOLS: skills, MCP servers and tools, and who may use which

Last checked 2026-12-14. This page replaces the older game-era list. Trusted model names and tool gates live in `docs/house/TRUSTED-MODELS.md`; lanes live in `ops/router/lanes.json`. A line marked "(not verified 2026-12-14)" was not seen that day.

## Skills

- Verified 2026-12-14: Claude Code loads skills only from `.claude/skills` in the project, plus its user and plugin folders. Codex, the Gemini command line, Antigravity, Copilot and Freebuff all load the shared `.agents/skills` folder.
- So a skill every harness needs is rendered into both folders by `ops/agents/house-sync.mjs`. The one source for the house skill and every agent file is `ops/agents/house`.
- Paths, formats, size limits and the vendor page for each fact are in `docs/house/HARNESS-FILES.md`.
- Method skills in `.agents/skills`: superpowers (spec, plan, test first, verify), brainstorming (compare designs before code), tdd and its alias test-driven-development (red, green, refactor), verification-before-completion (done means the real artifact was checked), agent-workflow (how the lanes hand work to each other), create-skills (author a skill for every harness), find-skills (find a skill before improvising).
- Design skills: impeccable (design and polish interfaces), hallmark (new sites that look designed), openui (generative interfaces with OpenUI).
- Locked skills, trusted three only per `docs/house/TRUSTED-MODELS.md`: reverse-engineer-anything and remake are in `.agents/skills`; so are the REA helper skills rea-analysis-optimization, rea-changelog-update, rea-ci-tests-audit and rea-tool-design. The research tools Agent-Reach and last30days are locked the same way and are not skills in this folder.
- The rest: caveman (terse replies and session notes), i-have-adhd (outcome first, short, pick-up-cold), obsidian-save (session note in the vault), openviking (layered context index), seo (site audits), security-audit (code and service review), supabase (checkpoint backup layer), cli-anything and cli-anything-blender (text control of the engine and Blender).
- The descriptions of obsidian-save and openviking still name Graphy, which is in no repo. Treat that part as stale.
- Skills also exist under `ops/node/skills` and on each PC's user folder. The Alienware user folder holds about 35, some stale. Prefer the repo copy.
- `ops/node/sync-multi-harness-skills.mjs` writes its 12 shared skills inside this repository only (`.agents/skills`, `.claude/skills`, `agent/skills` and `ops/node/skills`), touches no user folder or fixed drive path, and mirrors no locked skills.

## The house MCP server

- It is `ops/kit/server.mjs`, called kit. The repo's `.mcp.json` at the root starts it for Claude Code over standard input and output. That file sets KIT_READ_ONLY, so the two write tools are hidden and refused, and sets KIT_AI_MEMORY_URL to off until the bridge to ai-memory is fixed.
- Its HTTP mode needs HOUSE_MCP_HTTP switched on and a key in HOUSE_MCP_KEY. It is off. The key is never written in any file.
- Tools: house_index returns the house index. house_search searches house docs and standards. map_search finds code in a repo's code map. map_section returns one named section of a code map. skills_list lists skills in the repo and in the founder's OneDrive agency folder. skills_get reads one of them. memory_search searches memory (the local file only, until the bridge to the shared server is fixed). memory_add saves a non-secret note and is blocked while read-only. role_get loads one role from the roster. method_get returns the method card `ops/kit/METHOD.md`. wheel_status counts tickets in the wheel's inbox. wheel_queue writes one ticket to the inbox and is blocked while read-only.

## Other MCP servers in the house

By name, with what each is for. Which PC has which is in `docs/house/NODES.md`.

- ai-memory: the shared memory server on the T5500.
- supermemory: a third-party cloud memory store. Write nothing new to it.
- obsidian_antigravity: reaches an Obsidian vault.
- rea: the reverse-engineering tool. Trusted three only.
- playwright: drives a browser for page checks.
- supabase, vercel: reach those services.
- omniroute: reaches the model gateway on the T5500.
- comfyui: image workflow generation.
- blender, hyper3d: 3D work.
- node_repl: a Node scratch session.
- serena: code search. Installed, wired nowhere.
- autonoma, brain-mcp, mission-mcp, antigravity-files, panel, MCP_DOCKER, browse, fable-orchestrator: purpose not verified 2026-12-14.

## Where each harness keeps its project MCP list

- Claude Code: `.mcp.json` at the repo root.
- Codex: `.codex/config.toml` under `[mcp_servers.NAME]`, for trusted projects only.
- Gemini command line: `.gemini/settings.json` under `mcpServers`.
- Antigravity: `.agents/mcp_config.json`.
- Freebuff: `.agents/mcp.json`.
- Only Claude Code's list is wired in this repo today.

## Token savers

- Terse replies between agents: use the caveman skill.
- The least-code ladder in the house skill comes from an open-source skill called Ponytail (MIT licence, github.com/DietrichGebert/ponytail). It is not installed here. An independent JetBrains test on 80 tasks measured about 15 percent less code and about 10 percent lower cost, well under its advertised figures, and found that its skill file did not switch itself on without a session-start hook.
- Keep always-loaded files short and enable few plugins. Every enabled plugin, skill and MCP tool is paid for in every session. The T5500's Claude Code has 66 plugins enabled; that is the cost to avoid.

## Checks an agent can run

- `node ops/agents/house-sync.mjs check-all`: checks all five house repos against `origin/main` and writes `%USERPROFILE%\antigravity\.fable-kitchen\house-sync-status.json`.
- `node ops/agents/house-sync.mjs check`: shows whether any rendered agent file has drifted from `ops/agents/house`. `npm test` runs the same check. For another repository, run `node ops/agents/house-sync.mjs check --repo NAME --root PATH` with its name and the path of its clone. ANTIGRAVITY and swarm-command also check themselves: their own tests compare each agent file with a hash file the render writes. The hash is of the file with Windows line endings folded to plain ones, so a test folds them before it hashes.
- The Alienware boot script runs `ops/agents/check-agent-drift.ps1` to check PC agent files. Its companion `ops/agents/render-agent-files.ps1` renders those files. Both tools limit node and all scopes to PC files. Repo scope prints a house-sync notice and exits.
- `ops/hooks/index-paths.test.mjs`: proves every backticked path in the house index is tracked. Run it with `node --test`.
- `ops/hooks/secret-scan.mjs`: the secret scan the pre-push hook runs. Turn the hook on with `npm run hooks:install`.
- The Eyes gate, `ops/eyes/README.md`: screenshots a page and scores it against a reference. Run it with `npm run eyes`.
- `ops/fleet/house-probe.ps1`: read-only status of the PCs and services from the fleet map. Run it on the Alienware.
- The code map, `ops/codemap/build-codemap.mjs`: writes a map of one repo.

## Retired or absent

- Paperclip: retired. Memmy: never installed. Graphy: named in old files, in no repo.
- stop-slop and humanizer: the go gate names both as passes for public text. No skill file with either name was found in this repo or on the Alienware on 2026-12-14. Until one exists, a lane follows the least-words rule in the house skill, and the judge reads the text before it merges.
- The Godot engine: not used. The engine is in-house, in `src/engine`, as `docs/tech/engine-decision-2026-09-30-own-engine.md` records.
