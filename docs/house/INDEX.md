# House Index

The one front door. Any Claude, any lane, any session: read this page first, then open only what the job needs. This page holds pointers, never rule text.

Checked 2026-12-01 by Gemini 4 Carbon. The lines for nodes, tools, skills, agent files and memory were rechecked 2026-12-14 by Claude. Backticks mark a path in this repository and nothing else, so a check can prove every one exists.

## How to use this page

1. The founder's preferences box is loaded by claude.ai and lives in no repository. It carries the laws and it wins over everything here.
2. This page says where things live.
3. Read the current state (next section), then only what your task needs: the files the task names and the code files the code map points you to. Do not read older state or ruling files to be safe.

One fact has one home. If the same fact sits in two places, keep the home, replace the copy with a link, and send that by pull request the same day.

## What is going on right now

- claude.ai project Ai-Dream-Team: the newest doc named SESSION-STATE with a date and time, then every RULING, CORRECTION, FINDING or RECORD doc dated after it. A dated ruling outranks any repository doc, and the newest wins.
- OneDrive folder claude-to-claude: LOG.md (one line per session, append only), the newest STATUS file, and the newest file in its session-logs folder.
- `ops/router/enable-console-lane.ps1` previews Console settings for Josh. `ops/router/enable-console-lane.Tests.ps1` tests temporary files.
- The wheel's queue on the Alienware: the folder .fable-kitchen under the user's antigravity folder. Tickets are in inbox (queued, running, done, failed). Lane rules are in orders, file RULES.md. The runner is `ops/router/inbox-runner.ts`; how the inbox works is in `ops/router/INBOX.md`.

## Rules

- `docs/house/SPINE.md`: pointers to every rule file (the House, addresses, nodes, pipeline, trusted models, motion, payment accounts).
- `docs/house/MOTION-GRAMMAR.md`: how the reference page moves, in numbers; read with the motion rule before any site or dashboard build.
- `docs/house/PAGE-METHOD.md`: the order of work for a page, step by step, with what went wrong on the way; read before building any site, landing page or dashboard.
- `docs/house/HEART-MARK.md`: the house brand mark and the one accent colour each product uses. Its files and the reference build are in `assets/brand/heart-mark`.
- `docs/standards/AGENT-STANDARD.md`: the standard every agent follows.
- `docs/standards/ALIENWARE-SOUL.md` and `ops/t5500/AGENTS.t5500.md`: the older per-node agent pages. `docs/house/NODES.md` is newer where they disagree.
- `src/ui/UnifiedAntigravityWorkspaceShell.tsx`: the one shell every dashboard uses.
- `AGENTS.md`: the one short router every agent program loads. `CLAUDE.md` and `GEMINI.md` import it and add a few lines of their own.
- Payments are settled and are not re-audited. The record is docs/PAYMENTS-TRUTH.md in the repository Trollz1004/ANTIGRAVITY.

## Nodes, addresses, ports, repositories

- `ops/fleet/fleet-map.json`: the only source for nodes, services and ports. Never copy an address out of it into another doc.
- `docs/house/NODES.md` and `docs/house/ADDRESS-DOCTRINE.md`: what each of the three PCs (Alienware, T5500, and the studio PC, fleet id i9) is for, how each is reached, where each agent keeps its files, and how addresses are written.
- `docs/house/STUDIO-PC.md`: the one page for Copilot or any helper on the studio PC: what it may do, how it takes a ticket and how it hands work back (current plan, 2026-12-29).
- `ops/router/repos.json`: the repositories the wheel may work in.
- Platform code (the date app and OnlineRecycle) is in Trollz1004/ANTIGRAVITY. Lane reports are in Trollz1004/dream-intake. Private lanes are not indexed here on purpose.

## Which model and which lane

- `docs/house/TRUSTED-MODELS.md`: the trusted three, the tool gates, the official browsers.
- `docs/house/PIPELINE.md`: brainstorm, route, build, judge, merge.
- `ops/router/lanes.json`: the lanes and their fallback ladders.
- `ops/router/rankings`: dated model rankings. A ranking older than a week is not trusted.
- `ops/router/roster`: builds the roster of roles and skills.
- `ops/router/INBOX.md` section 7: the Console credit lane (ships switched off), its settings, and the pre-judge command `ops/router/console-prejudge.ts`.

## Finding code without reading all of it

- The house and starter kit connection, named kit: `ops/kit/server.mjs`, with its method card `ops/kit/METHOD.md` (stdio by default, or LAN streamable HTTP on the Alienware house address when HOUSE_MCP_HTTP is on and HOUSE_MCP_KEY is set). Ask it first: house_index and house_search read house rules and standards, map_search and map_section find code, skills_list and skills_get read repo and OneDrive AGENCY SKILLS, memory_search and memory_add keep notes, role_get and method_get load one role and one method, and wheel_status and wheel_queue check or queue wheel inbox tickets.
- `.mcp.json`: starts the house connection for Claude Code. It runs read-only for now.
- `docs/house/TOOLS.md`: skills, MCP servers and tools, which harness loads what, and who may use which.
- `ops/codemap`: the code map the kit searches, with its tests.
- Open a file only after the map has named it.

## Skills by job

- `.agents/skills`: one folder per skill, loaded by Codex, the Gemini command line, Antigravity, Copilot and Freebuff. Pick the role first, then at most two skills.
- `.claude/skills`: the skills Claude Code loads in this project. A skill every harness needs is in both folders.
- `.agents/skills/house` and `.claude/skills/house`: the house skill, rendered from `ops/agents/house`.
- Every job: superpowers (brainstorming, tdd, verification-before-completion).
- Session note: caveman and obsidian-save.
- Design: impeccable and hallmark, with the founder's design skills from his AGENCY SKILLS folder in OneDrive.
- Search and posts: seo.
- Study tools, trusted three only: remake and reverse-engineer-anything.
- On the founder's claude.ai account: funding-first is read at the start of every session. The skills antigravity-fleet and marketing-fleet-prompts are stale and are not used until rewritten.

## Connections the head-of-kitchen session uses

The live list is the session's own tool list. Used so far: the link to the Alienware (shell and files), Claude in Chrome, GitHub, Square and PayPal (read only), Gmail and Google Drive (search), Supabase, Neon and Resend (lists only), project docs and memory. Any other connection attached to the account is unused by this work.

## What runs on a schedule

- claude.ai scheduled task, Pickup booking watch: 08:37, 12:37, 16:37 and 20:37 Eastern. It reads new pickup requests from the T5500.
- T5500 Windows task, ANTIGRAVITY T5500 Keepalive, and the hourly pull that puts merged work live. Both are defined in Trollz1004/ANTIGRAVITY under ops/t5500.
- The support agent on the T5500: a bookings watch every hour and a support audit every day. Both are defined in that agent's own profile on the T5500, and their reports land in the loop-reports folder under the platform's logs there.
- The wheel runner on the Alienware, always on.
- Grok on X: a weekly routine on Mondays about 08:00 Eastern from 2026-11-30, drafts only. It is defined as a saved task inside the founder's Grok account.
- Routines: recurring tickets kept in the kitchen's orders folder under routines, run by the lanes and read by `ops/router/inbox-runner.ts`. The head of kitchen's scheduled time only checks that work.

## What was done, where, when and why

- [Platform AI scout, 2026-12-16](../../ops/handoffs/SCOUT-PLATFORM-LANES-2026-12-16.md) checks Muse, Grok and Gemini prompt access and publishing permissions.
- Pull requests and their verdict comments are the record of what changed and why.
- LOG.md and the session-logs folder in claude-to-claude are the record of each session.
- The router's decisions log: written at run time into ops/router on the Alienware as decisions.log. It is not tracked in this repository.
- `ops/node/JOURNAL.md`: the Alienware node's journal.
- The marketing team log: marketing/team/README.md in Trollz1004/ANTIGRAVITY.
- [Ponytail pre-install scout](../../ops/handoffs/SCOUT-PONYTAIL-2026-12-16.md) covers hook access, context cost, pinning and removal (2026-12-16).
- `ops/handoffs/SCOUT-MCP-TASKS-2026-11-25.md`: read-only scout of whether the kitchen can hand results back through the MCP Tasks extension instead of a timer (2026-11-25).
- `ops/handoffs/SCOUT-SHARED-3D-2026-12-11.md`: read-only scout of shared DREAM Engine and Mission OS 3D work (2026-12-11).
- `ops/handoffs/SHARED-3D-PLAN-2026-12-11.md`: the head chef's plan for one shared 3D package in dream-online that Mission OS pins, and who builds which part (2026-12-11).
- [One dashboard for Mission OS](../../ops/handoffs/ONE-DASHBOARD-FOLD-IN-2026-12-16.md) maps Swarm Command and Mission Control to the 3D studio and orders the work (2026-12-16).
- `ops/handoffs/SCOUT-SWARM-COMMAND-INTO-MISSION-OS-2026-12-11.md` maps Swarm Command screens and routes to Mission OS and the Alienware wheel (2026-12-11).
- `ops/handoffs/SCOUT-T5500-MISSION-CONTROL-2026-12-14.md`: read-only scout of why Mission Control on the T5500 does not answer from another PC (2026-12-14).

## Products

- `docs/house/SITE-INVENTORY-2026-11.md`, `docs/house/SITE-BRIEF-youandinotai-com.md` and `docs/house/SITE-BRIEF-dream-online-net.md`.
- Game design, paused while funding comes first: `docs/gdd` and `docs/DREAM-MASTER-DIRECTIVE.md`.

## Background and history

- `docs/house/THE-HOUSE.md`, `docs/house/LESSONS.md` and `README.md`.
- A fuller history page is not written yet.

## Agent files and memory

- `ops/agents/house`: the one source of every agent file. Edit it, then render; never edit a rendered file.
- `ops/agents/house-sync.mjs`: renders the root agent files and the house skill from that source, for this repository and the others, and checks them for drift with the argument check. The test suite runs that check.
- Run `ops/agents/house-sync.mjs` with Node and check-all to compare all five repos with their main branches.
- `ops/agents/house/routine/house-sync-check.md` describes the daily inbox check.
- A repo with checks of its own gets a hash file from the same render, named in `ops/agents/house/repos.json`. That repo's tests compare each agent file with its recorded hash, so a hand edit there fails its checks.
- A repo may add lines of its own under one harness's file: a file named for the repo and the harness in `ops/agents/house/repo`.
- `ops/agents/render-agent-files.ps1` and `ops/agents/check-agent-drift.ps1` cover only agent files on the PCs.
- `ops/agents/strip-older-block.mjs` previews older stamps in tracked files. Use --apply to remove them.
- `docs/house/HARNESS-FILES.md`: where Claude Code, Codex, the Gemini command line and Antigravity each read instructions, skills, MCP servers and subagents, with the vendor page for every fact. Checked 2026-12-14.
- `docs/house/MEMORY.md`: every memory store, who can reach it, the one place to write, and the rule that no agent touches another AI's memory.

## Known stale, do not follow

- The studio PC's address: `ops/fleet/fleet-map.json` holds one address, while `docs/house/ADDRESS-DOCTRINE.md`, `docs/house/THE-HOUSE.md` and `ops/fleet/firewall-allowlist.ps1` hold another. The PC has two network adapters. On 2026-12-29 the network cable was not plugged in, the address in `docs/house/ADDRESS-DOCTRINE.md` answered and the one in the fleet map did not. Keep both until each adapter's address has been read on that PC, and reach it by its name, STUDIO-4070TI.
- `docs/house/THE-HOUSE.md` and `docs/house/ADDRESS-DOCTRINE.md` place Mission OS on the T5500. It runs there today, and the ruling of 2026-12-11 moves it to the studio PC.
- `docs/house/PIPELINE.md` names model versions and says nothing about the wheel or the merging ruling of 2026-11-16. `AGENTS.md` carries both.
- `ops/router/lanes.json` still sends two lanes to a retired node, and `ops/router/repos.json` has no entry for the sandbox repository.
- `archive/2026-12-14-skills/house-boot` and `archive/2026-12-14-skills/alienware-node` are archived session-start skills that name retired paths. Use `docs/house/NODES.md` and `.agents/skills/house`.
- `archive/2026-12-14-skills/agent-workflow` was replaced by the house block in `AGENTS.md`. The repo-only sync is tested in `ops/node/sync-multi-harness-skills.test.mjs`.
- `ops/fleet/house-probe.ps1` pings nodes that block ping. A failed ping there proves nothing.
- Mission Control's ribbon in ANTIGRAVITY lists the headings of that repo's CLAUDE.md that name a ruling or a date. The rulings now live in the Laws in AGENTS.md, so one heading is kept in that CLAUDE.md for the ribbon. It goes when the ribbon reads the Laws.

## Secrets

- Names only: `env.required.json`, checked by `ops/agents/env-names-check.ps1`.
- Values live in the founder's vault and in each node's own env file, set by his hand. No value appears in any repository, log, ticket, doc or chat. Cloud sessions hold none; connections sign in on their own.

## Keeping this page true

- Whoever moves, adds or retires a file changes its line here in the same pull request.
- Whoever finds a stale doc fixes it or adds it to the Known stale list above that day. Nobody works around it.
- Whoever verifies every line updates the checked date at the top.
- A scheduled item is listed here only with where it is defined, so the definition stays the source.
