**Verdict — Do not install Ponytail as shipped for every session.**<br>
The Claude band saves prompt-derived titles by default, and the Codex catalog fetches moving `main`. Startup also spends context before any savings.

# Ponytail pre-install scout · 2026-12-16 · Codex / GPT-6

Application Security Engineer (lead). [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail/tree/c01848810e995f356b91dfcf5d1d24fa8c5dda67) 5.4.0 at `c01848810e995f356b91dfcf5d1d24fa8c5dda67`, committed 2026-12-14 18:44:57 +01:00. [MIT](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/LICENSE). Bare clone, static inspection only. No installation, plugin code, hooks or benchmarks run.

**Decision for the Claude cap.** Keep the existing house rules. If a trial is approved, start with only the pinned core skill on demand. Measure total input, output and repeated work on comparable tickets before making it permanent. No net saving is established here.

## What crosses a boundary

- The [startup hook](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/hooks/ponytail-activate.js#L59-L73) adds project directories and symbol names to model context by default. The host may send that text to its model provider. No direct model endpoint appears in these hooks. Disable mapping with the documented switch `PONYTAIL_MAP` set to zero. The Claude band still searches untracked source independently.
- The [band](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/hooks/band/register.tsx) takes up to 60 characters of the first prompt line until a sidebar title is available. With usage it saves project, title, time, cost, tokens, model and code/test metrics locally and rebuilds a cross-project HTML board. Keep the board private. Band off hides the UI only. Ledger off stops normal row saves. Avoid historical import separately.
- [Webhook construction](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/hooks/band/metrics.ts#L310-L324) and [dispatch](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/hooks/band/register.tsx#L209-L223) are independent of ledger enablement. Blank URL by default. A configured URL gets JSON including session ID, project, time, level, model, cost, token and quality metrics. Only the name is blanked unless sendNames is enabled. Optional bearer credential. Any HTTPS host is accepted, plus HTTP for localhost, IPv4 and IPv6 loopback only. The code can attach the credential there too. Leave URL and token empty.
- **Host inventory.** github.com serves Git and install sources. [api.github.com](https://docs.github.com/en/rest/using-the-rest-api/getting-started-with-the-rest-api) is the usual GitHub CLI API for the optional PR workflow, which can also push to the configured Git remote. The publisher delegates to ClawHub (normally [clawhub.ai](https://github.com/openclaw/clawhub/blob/main/docs/http-api.md), registry configurable). Neither external CLI destination is fixed by these files. The only direct runtime request found is the configurable webhook. Other literal hosts are anthropic.com and opencode.ai (schema references), docs.qoder.com and platform.claude.com (comments), www.w3.org (SVG namespace). These references and GitHub metadata do not themselves make requests.

## Session cost

Static Unicode character counts from [skills](https://github.com/DietrichGebert/ponytail/tree/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills), excluding front matter. Rough tokens use four characters per token. Host formatting, tokenizer, tool results, responses and caching vary. Discovery can expose names and descriptions before invocation (about 2,457 characters of raw metadata across seven files). Command names below are short forms. Claude can namespace them as `/ponytail:ponytail-review`, Codex as `$ponytail:ponytail-review`. The TOML commands are separate adapters.

- `/ponytail` selects lite, full (default), ultra or off. Core skill 3,028 characters (~757 tokens) if loaded whole.
- `/ponytail-review` checks a diff, 4,887 (~1,222).
- `/ponytail-audit` ranks repository findings, 5,015 (~1,254).
- `/ponytail-debt` lists shortcuts, saves on request, 1,517 (~379).
- `/ponytail-gain` measures impact, 1,775 (~444).
- `/ponytail-help` displays the reference, 3,171 (~793).
- `/ponytail-task-to-pr` directs changes, pushes, PR creation and review replies, 7,764 (~1,941) plus potentially many rounds. Requires separate authority.

[Three event declarations](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/hooks/claude-codex-hooks.json) despite the install guide saying two. Actual coverage depends on host support and trust.

- SessionStart on startup, resume, clear or compact adds filtered rules (header included, other mode rows removed). Lite 2,914, full 2,859, ultra 2,928 characters (~715–732 tokens). Add up to 2,000 characters of map rows plus heading and omission count, and an occasional Claude setup prompt with local paths. Compact preserves live mode. Off skips activation.
- SubagentStart repeats active rules per matching worker, all by default, no map. UserPromptSubmit reads each prompt, normally adds zero on Claude/Codex. Switches add a short notice and Codex can repeat the rules. Default and band commands add confirmations.
- Claude-only band and optional status badge add zero direct model text when rendering. Band shows usage, cost, reuse, callers and tests. Details, copy and board are local UI actions. Mode, review and audit buttons invoke commands at their usual cost.

## File inventory

Each line names inputs and outputs. Unless explicitly listed, no persistent write, child program or off-PC transfer. Manifest paths are host instructions, with execution delegated to the named handlers. C means `%USERPROFILE%/.claude` or Claude's configured directory. S means host state (C for Claude, plugin data for Codex). B means `%USERPROFILE%/.config/ponytail/band` or its XDG equivalent. Config means `ponytail/config.json` under XDG config, otherwise Windows roaming app data or the home .config directory.

### [Hooks](https://github.com/DietrichGebert/ponytail/tree/c01848810e995f356b91dfcf5d1d24fa8c5dda67/hooks)

- `hooks/claude-codex-hooks.json` routes start, worker and prompt payloads to Node activation, subagent and tracker respectively, 15 seconds each.
- `hooks/claude-band.json` loads the Claude band module in process.
- `hooks/copilot-hooks.json` routes session and prompt via Bash or PowerShell to Node activation and tracker.
- `hooks/cursor-hooks.json` uses substituted checkout path to run Node activation and tracker at start and before prompts.
- `hooks/qoder-hooks.json` runs Node tracker on prompt and subagent handler before Task.
- `hooks/ponytail-activate.js` reads event, settings, config, flags and skill. Writes S mode flags, copies or refreshes C status script and C/.ponytail-statusline-nudged when applicable. Runs Node map, emits rules/map/setup to host. Suggests Windows policy bypass for the badge. Decline that setup. No direct settings edit.
- `hooks/ponytail-map.js` runs git ls-files or walks disk, scans up to 4,000 source candidates for names, prints map to parent.
- `hooks/ponytail-config.js` reads defaults, config and flags. Stages and replaces mode files and requested config edits. Can launch PowerShell or cp to preserve existing permissions.
- `hooks/ponytail-instructions.js` filters core skill by mode or uses fallback text in memory.
- `hooks/ponytail-runtime.js` reads host/project identifiers, flags and Cursor rule presence. Writes or clears S/.ponytail-active and S/ponytail-modes/<project hash>, emits host text or JSON.
- `hooks/ponytail-mode-tracker.js` reads prompt and mode. Updates S flags, Config via helper or C/.ponytail-band, emits notices. Explicit band import starts detached Node importer.
- `hooks/ponytail-subagent.js` reads mode, optional matcher and worker type, returns rules to host. No worker launch.
- `hooks/ponytail-statusline.ps1` reads C shared flag and prints colored mode.
- `hooks/ponytail-statusline.sh` reads same flag with head and tr, prints colored mode.
- `hooks/ponytail-band-import.js` scans Claude projects and worker JSONL, prior rows and receipts. Runs git rev-parse, merges historical usage into B CSVs, B/import-usage JSON and thread index via helpers. Prints counts.
- `hooks/band/register.tsx` reads prompts, edits, transcripts, usage, flags and B. Writes UI state, details store, clipboard on request, B/board.html and ledger via Node. Runs git grep including untracked files, grep, Node, uname and cmd/start, open or xdg-open for browser. Dispatches host commands and optional webhook POST described above.
- `hooks/band/ledger.js` takes stdin and B files, restores or updates task CSV, locks, stages, cleans stale files and invokes receipt/index helpers. Runs PowerShell or ps for lock ownership. Returns rows or diagnostics.
- `hooks/band/threads.js` correlates Claude Desktop claude-code-sessions JSON, project logs, worker metadata and CSVs. Updates B/board-threads.json via ledger helper.
- `hooks/band/board.ts` turns rows and thread metadata into self-contained HTML. Browser stores theme locally and exports SVG/PNG to downloads on click.
- `hooks/band/definition-search.mjs` returns source globs and definition patterns for filenames.
- `hooks/band/logo.ts` supplies embedded SVG geometry to the renderer.
- `hooks/band/metrics.ts` parses edits, tests, usage and rows into UI, CSV, Markdown and optional webhook request data. Caller sends.
- `hooks/band/navigation.mjs` groups supplied tasks and workers into board navigation in memory.
- `hooks/band/rows.mjs` parses CSV strings and matches saved sessions and worker totals in memory.
- `hooks/band/types.d.ts` declares band and test state types, no runtime I/O.

### [Scripts](https://github.com/DietrichGebert/ponytail/tree/c01848810e995f356b91dfcf5d1d24fa8c5dda67/scripts)

- `scripts/build-openclaw-skills.js` reads skill Markdown, renders adapted files under .openclaw/skills.
- `scripts/check-rule-copies.js` compares AGENTS.md, skill and adapter rules, prints drift or agreement.
- `scripts/check-versions.js` compares seven JSON versions and optional release tag, prints consistency errors or result.
- `scripts/cursor-hooks.js` reads template and user/project .cursor/hooks.json, merges or removes entries and can unlink empty file. Writes command strings only.
- `scripts/publish-openclaw-skills.js` reads package version, generated skills and arguments. Launches shell and clawhub CLI to upload skills and tag latest at configured registry. Maintainer action only.
- `scripts/uninstall.js` reads host state and settings, removes flags, mode directories, Config and badge copies across hosts, edits C/settings.json and user Cursor hooks via helper. Leaves B behind.

### [Manifests and catalogs](https://github.com/DietrichGebert/ponytail/tree/c01848810e995f356b91dfcf5d1d24fa8c5dda67)

- `.agents/plugins/marketplace.json` directs Codex to download GitHub source at main on installation.
- `.claude-plugin/marketplace.json` resolves Claude plugin from local catalog root.
- `.claude-plugin/plugin.json` loads shared hooks and Claude band, types and ledger/webhook options. Enables ledger by default.
- `.codex-plugin/plugin.json` loads skills, icons and shared event hooks without band.
- `.devin-plugin/plugin.json` supplies identity, version and repository metadata.
- `.github/plugin/marketplace.json` indexes local Copilot commands, skills and hooks.
- `.github/plugin/plugin.json` binds Copilot commands and skills to its Node hook configuration.
- `.grok-plugin/marketplace.json` resolves local skills subdirectory.
- `.kimi-plugin/plugin.json` points Kimi to skills and AGENTS.md system text.
- `.qoder-plugin/plugin.json` binds skills, Qoder rules and Node hook configuration.
- `plugin.json` declares root plugin name only.
- `skills/plugin.json` exposes current directory as skills.
- `plugin.yaml` declares Hermes pre-model and gateway callbacks, seven commands and skills.
- `gemini-extension.json` selects AGENTS.md as Gemini context.
- `opencode.json` supplies schema reference only.
- `package.json` maps OpenCode module and Pi extension/skills, names packaged files and public publish setting. Explicit test runs Node then npm in Pi. No install script.
- `pi-extension/package.json` marks private ES module development package, explicit test starts Node tests.

## Install and rollback reference only

[Upstream instructions](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/INSTALL.md). Node must be on the hook PATH. No commands below were used to install or remove anything.

1. **Freeze the source first.** In an isolated folder create a fresh checkout of https://github.com/DietrichGebert/ponytail using `git clone --no-checkout https://github.com/DietrichGebert/ponytail ponytail`, then use `git -C ponytail checkout --detach c01848810e995f356b91dfcf5d1d24fa8c5dda67`. Require `git -C ponytail rev-parse HEAD` to equal the full hash above and `git -C ponytail status --porcelain` to be empty. Keep the snapshot unchanged and disable catalog updates. Recheck before enabling. A version string alone cannot pin these files.
2. **Claude Code.** Upstream starts with `/plugin marketplace add DietrichGebert/ponytail`. For the pin use [local marketplace](https://code.claude.com/docs/en/discover-plugins) `/plugin marketplace add ./ponytail` from its parent instead. The catalog uses the same local root. Separately enter `/plugin install ponytail@ponytail`. Set ledger false and leave webhook fields empty before use. Restart and inspect loaded hooks.
3. **Codex.** Upstream uses `codex plugin marketplace add DietrichGebert/ponytail` then `codex plugin add ponytail@ponytail`. Pinning only the catalog still follows [main](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/.agents/plugins/marketplace.json). For the pin place the clean detached checkout at `catalog/plugins/ponytail`. Copy the upstream catalog to `catalog/.agents/plugins/marketplace.json`, replacing only the plugin source object in that copy with `{"source":"local","path":"./plugins/ponytail"}` per [local catalog format](https://developers.openai.com/plugins/build/plugins). Use `codex plugin marketplace add ./catalog` then the same plugin add command. Compare installed files with the snapshot before trusting anything in `/hooks`. Start a new thread. Restart desktop if used.
4. **Remove.** Archive plugin-owned state first. [Claude](https://code.claude.com/docs/en/plugins-reference) uses `/plugin uninstall ponytail@ponytail` then `/plugin marketplace remove ponytail`. Codex uses `codex plugin remove ponytail@ponytail` then `codex plugin marketplace remove ponytail`. Remove only a dedicated catalog. Restart and verify the hook list. Restore any prior statusLine configuration, check S flags, C badge copies, nudge/band flags, Config, B, any saved webhook credential and browser exports separately. Upstream suggests its cleanup script before host removal. Skip it here because it deletes shared state across adapters and misses board data. Off is a mode switch only.
