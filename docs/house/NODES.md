# NODES: the three PCs and where each agent keeps its files

Read this page to learn which PC does what, how to reach it, and where each agent program keeps its own files there. Last checked 2026-12-14 by a read-only inventory of the three PCs. A line marked "(not verified 2026-12-14)" was not seen in that inventory.

## How to use this page

- `ops/fleet/fleet-map.json` is the machine truth for nodes, services, addresses, ports, start steps and health checks. This page never copies an address or a port out of it. Read `docs/house/ADDRESS-DOCTRINE.md` for how addresses are written.
- Paths below use %USERPROFILE% and %LOCALAPPDATA%. Never type a real user folder name into a house file.
- Three `Trollz1004` nodes exist. Their fleet ids are alienware, t5500 and i9. The i9 node is the studio PC, device name STUDIO-4070TI. Any other node name in an older file is retired: treat that file as stale.
- Rulings from Josh on 2026-12-11: no project is walled off; every service on the fleet map is meant to run; the Alienware is the head chef's node for agents and media; Mission OS belongs on the studio PC; the T5500's Claude session is prompted only by Josh.

## Build and boundary rules

- **Heavy builds go to the wheel**: the Alienware stays the kitchen and the wheel, and the T5500 stays production. Heavy builds requested from Mission OS route to the Alienware wheel through the inbox and are never built on the T5500.
- **Non-`Trollz1004` lane boundary**: only the safe-for-work `Trollz1004` lane is listed in `ops/fleet/fleet-map.json`. Any separate account, repository, folder or retired test node is never named or reached from `Trollz1004` code.
- **Separate private project boundary**: never open, edit or attach the files or profiles of any separate private project. Coordinate only through a handoff note in the drop box.
- **Machine-local services**: the databases and the Obsidian REST API answer only on their own PC. Do not try to reach them from another PC.

## How each PC is reached

- The head chef is the claude.ai session. It reaches the Alienware through the Claude desktop app link, and from there reaches the T5500 with `ssh t5500`.
- The studio PC is reached with `ssh studio`, and only from the T5500. The Alienware reaches it only through the T5500.
- ICMP ping is blocked on the T5500 and the studio PC and proves nothing. Test a port instead.
- A cloud agent session cannot reach any of this. See the cloud section below.

## Alienware (id alienware): the workshop, the head chef's node, the wheel

- Role: agents, media, the kitchen and the wheel. Claude Code, Codex, the Gemini command line and Antigravity are installed and signed in here.
- Hardware: Intel Core i7-11700F, 40 GB RAM, RTX 3070 with 8 GB.
- The clone the wheel uses is %USERPROFILE%\antigravity\DREAM-Engine-runner. It is always on main and the wheel pulls it. Work from it or from a task worktree, never from an older copy.
- The clone %USERPROFILE%\antigravity\DREAM-Engine is stale and not on main. Do not use it.
- ANTIGRAVITY worktrees sit under %USERPROFILE%\antigravity, and the wheel's default root is named in `ops/router/repos.json`. About 90 old worktrees remain; leave them alone unless a ticket says to prune.
- Other clones: dream-intake at %USERPROFILE%\antigravity\dream-intake, swarm-command at %USERPROFILE%\antigravity\tools\swarm-command, and lane clones of the sandbox under %USERPROFILE%\antigravity\lanes.
- The kitchen is %USERPROFILE%\antigravity\.fable-kitchen. It holds the inbox, orders, logs, memory, codemap and roster. It is not a git repository.
- Claude Code keeps user config in %USERPROFILE%\.claude and %USERPROFILE%\.claude.json. Its user MCP servers are obsidian_antigravity (not running) and fable-orchestrator. Its user instruction file is dated 2026-10-27 and is stale. About 35 user skills are there, and some are stale (the repo copies of house-boot and alienware-node were archived to archive/2026-12-14-skills, replaced by docs/house/NODES.md and .agents/skills/house).
- Codex keeps user config in %USERPROFILE%\.codex. MCP wired: node_repl.
- Antigravity keeps its MCP list in %USERPROFILE%\.gemini\antigravity\mcp_config.json. MCP wired: ai-memory, comfyui, obsidian_antigravity, panel, rea.
- The Gemini command line and Hermes: config paths not seen here (not verified 2026-12-14).
- Serena (a code search server) is installed under %USERPROFILE%\.serena and is wired into no harness that was read.
- Scheduled tasks: DREAM-Alienware-BootAll, DreamRouterInbox (the wheel's loop), DreamPandaRouter, Hermes_Gateway.
- Command line tools on PATH: claude, codex, gemini, agy, gh, node and Windows PowerShell 5.1. There is no pwsh, so scripts must run on 5.1.
- Do not touch: the kitchen's inbox by hand while the wheel runs, the wheel's runner clone (no edits, no branch switches), and any AI's memory or notes (see `docs/house/MEMORY.md`).

## T5500 (id t5500): front-of-house and production

- Role: the live sites deploy from ANTIGRAVITY main every hour. Leave it alone unless Josh says. Josh alone prompts the Claude session there.
- Hardware, from Josh's notes: two Xeon processors, 72 GB ECC RAM, GTX 1050 Ti (not verified 2026-12-14).
- The repo is C:\ANTIGRAVITY, on main.
- Mission OS runs here today, as the fleet map says. The ruling of 2026-12-11 moves it to the studio PC, and that move is not done.
- Claude Code user MCP servers (11): autonoma, brain-mcp, mission-mcp, antigravity-files, playwright, supabase, omniroute, vercel, supermemory, rea, obsidian_antigravity. 66 plugins are enabled, and there is no user instruction file.
- Codex user config lists 12 MCP servers. Their names were not recorded.
- Hermes (the operator called OPSis) lives under %LOCALAPPDATA%\hermes, with its own SOUL.md and memories.
- Shared services here include OmniRoute and the shared ai-memory server. The ai-memory server speaks MCP at its /mcp path and does not answer plain web requests.
- Its OneDrive is a different account. Its claude-to-claude folder is not the shared drop box.
- Scheduled tasks: ANTIGRAVITY T5500 Keepalive and the hourly pull (defined under `ops/t5500`). The fleet map lists more; read it.
- Do not touch: production files, the hourly pull, the Hermes folders, or the Supermemory connection (a third-party cloud store; see `docs/house/MEMORY.md`).

## Studio PC (id i9, device STUDIO-4070TI): Mission OS, streaming and 3D

- Role: Mission OS, streaming and 3D work.
- Current plan, 2026-12-29, not yet confirmed by Josh: games, 3D, test servers and big local models. Helpers here read `Trollz1004` repos and never write to them. `docs/house/STUDIO-PC.md` has the rules.
- Hardware: Intel Core i9-11900K, 64 GB RAM, RTX 4070 Ti with 12 GB, 2 TB M.2.
- Claude Code user MCP servers: MCP_DOCKER, browse. Codex MCP servers: MCP_DOCKER, hyper3d, browse, blender, node_repl.
- A scheduled task named STUDIO Mission Control exists. Whether Mission OS answers here was not verified 2026-12-14.
- The shared drop box is present and current here, on the same OneDrive account as the Alienware.
- Clones and user instruction files: not seen (not verified 2026-12-14). The older page also placed the daily news video pipeline, a clean Freebuff lane and Ollama here (not verified 2026-12-14).
- The PC has two network adapters, so it can have two addresses. Josh said on 2026-12-29 that its network cable is not plugged in. That day it answered from the Alienware by its name, STUDIO-4070TI, and the address in the fleet map did not answer. That address is probably the cable one (not verified). Reach this PC by its name, because an address can change. `docs/house/INDEX.md` lists the disagreement.
- Do not touch: anything on this PC without a ticket from the head chef; until then, read only.

## Cloud sessions

Claude on the web and claude.ai sessions see only what is in the repo: `CLAUDE.md`, `AGENTS.md`, `.claude/skills` and `.mcp.json`. They cannot reach the house network, the PCs, the kitchen or the drop box. Anything a cloud session learns that the house must keep goes in its pull request or ticket report.

## Known gaps, 2026-12-14

- The house MCP server (kit) is wired into no harness on any PC. `.mcp.json` in this repo is the first wiring.
- ai-memory is wired only into Antigravity on the Alienware. The kit's shared memory search does not work yet (see `docs/house/MEMORY.md`).
- Only Claude Code's project MCP list is wired in this repo. Codex, Gemini, Antigravity and Freebuff project lists do not exist yet (see `docs/house/TOOLS.md`).
- The Alienware Claude Code user config has a stale instruction file, two stale user skills, an unreachable obsidian_antigravity server, and a session-end hook that runs a script from a stale clone.
- Serena is installed and wired nowhere.
- No clone list exists for the studio PC.
