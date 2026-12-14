# NODES: the three PCs and where each agent keeps its files

Read this page to learn which PC does what, how to reach it, and where each agent program keeps its own files there. Last checked 2026-12-14 by a read-only inventory of the three PCs. A line marked "(not verified 2026-12-14)" was not seen in that inventory.

## How to use this page

- `ops/fleet/fleet-map.json` is the machine truth for nodes, services, addresses, ports, start steps and health checks. This page never repeats them. Look them up there, and read `docs/house/ADDRESS-DOCTRINE.md` for how addresses are written.
- Paths below use %USERPROFILE% and %LOCALAPPDATA%. Never type a real user folder name into a house file.
- The three fleet ids are alienware, t5500 and i9. The i9 node is the studio PC, device name STUDIO-4070TI. The node once called Sabretooth is retired (ruled 2026-12-04).
- Rulings from Josh on 2026-12-11: no project is walled off; every service on the fleet map is meant to run; the Alienware is the head chef's node for agents and media; Mission OS belongs on the studio PC; the T5500's Claude session is prompted only by Josh.

## How each PC is reached

- The head chef is the claude.ai session. It reaches the Alienware through the Claude desktop app link, and from there reaches the T5500 with `ssh t5500`.
- The studio PC is reached with `ssh studio`, and only from the T5500. The Alienware reaches it only through the T5500.
- ICMP ping is blocked on the T5500 and the studio PC and proves nothing. Test a port instead, with the house probe in `ops/fleet/house-probe.ps1`.
- A machine-local service (the databases and the Obsidian REST API) answers only on its own PC. Do not try to reach it from another PC.
- A cloud agent session cannot reach any of this. See the cloud section below.

## Alienware (id alienware): the workshop, the head chef's node, the wheel

- Role: agents, media, the kitchen and the wheel. Claude Code, Codex, the Gemini command line and Antigravity are installed and signed in here.
- The clone the wheel uses is %USERPROFILE%\antigravity\DREAM-Engine-runner. It is always on main and the wheel pulls it. Work from it or from a task worktree, never from an older copy.
- The clone %USERPROFILE%\antigravity\DREAM-Engine is stale and not on main. Do not use it.
- ANTIGRAVITY worktrees sit under %USERPROFILE%\antigravity, and the wheel's default root is named in `ops/router/repos.json`. About 90 old worktrees remain; leave them alone unless a ticket says to prune.
- Other clones: dream-intake at %USERPROFILE%\antigravity\dream-intake, swarm-command at %USERPROFILE%\antigravity\tools\swarm-command, and lane clones of the sandbox under %USERPROFILE%\antigravity\lanes.
- The kitchen is %USERPROFILE%\antigravity\.fable-kitchen. It holds the inbox, orders, logs, memory, codemap and roster. It is not a git repository.
- Claude Code keeps user config in %USERPROFILE%\.claude and %USERPROFILE%\.claude.json. Its user MCP servers are obsidian_antigravity (not running) and fable-orchestrator. A stale user instruction file dated 2026-10-27 is being archived and replaced by a short node card. About 35 user skills are there, and some are stale (house-boot, alienware-node).
- Codex keeps user config in %USERPROFILE%\.codex. MCP wired: node_repl.
- Antigravity keeps its MCP list in %USERPROFILE%\.gemini\antigravity\mcp_config.json. MCP wired: ai-memory, comfyui, obsidian_antigravity, panel, rea.
- Gemini command line and Hermes: config paths not seen here. Hermes lives under %LOCALAPPDATA%\hermes on the T5500 (not verified on this PC 2026-12-14).
- Serena (a code search server) is installed under %USERPROFILE%\.serena and is wired into no harness that was read.
- Scheduled tasks: DREAM-Alienware-BootAll, DreamRouterInbox (the wheel's loop), DreamPandaRouter, Hermes_Gateway.
- Command line tools are present on PATH: claude, codex, gemini, agy, gh, node and Windows PowerShell 5.1. There is no pwsh, so scripts must run on 5.1.
- Do not touch: the kitchen's inbox by hand while the wheel runs, the wheel's runner clone (no edits, no branch switches), and any AI's memory or notes (see `docs/house/MEMORY.md`).

## T5500 (id t5500): front-of-house and production

- Role: the live sites deploy from ANTIGRAVITY main every hour. Leave it alone unless Josh says. Josh alone prompts the Claude session there.
- The repo is C:\ANTIGRAVITY, on main.
- Claude Code user MCP servers (11): autonoma, brain-mcp, mission-mcp, antigravity-files, playwright, supabase, omniroute, vercel, supermemory, rea, obsidian_antigravity. Default permission mode is auto, 66 plugins are enabled, and there is no user instruction file.
- Codex user config lists 12 MCP servers. Their names were not recorded.
- Hermes (the operator called OPSis) lives under %LOCALAPPDATA%\hermes, with its own SOUL.md and memories.
- Shared services here include OmniRoute and the shared ai-memory server. The ai-memory server speaks MCP at its /mcp path and does not answer plain web requests.
- Its OneDrive is a different account. Its claude-to-claude folder is not the shared drop box.
- Scheduled tasks: ANTIGRAVITY T5500 Keepalive and the hourly pull (defined under `ops/t5500`). The fleet map lists more; read it.
- Do not touch: production files, the hourly pull, the Hermes folders, or the Supermemory connection (a third-party cloud store; see `docs/house/MEMORY.md`).

## Studio PC (id i9, device STUDIO-4070TI): Mission OS, streaming and 3D

- Role: Mission OS, streaming and 3D work.
- Claude Code user MCP servers: MCP_DOCKER, browse. Codex MCP servers: MCP_DOCKER, hyper3d, browse, blender, node_repl.
- Scheduled task: STUDIO Mission Control.
- The shared drop box is present and current here, on the same OneDrive account as the Alienware.
- Clones and user instruction files: not seen (not verified 2026-12-14).
- The PC has two network adapters, so it answers on two addresses. The fleet map holds the one the house uses.
- Do not touch: anything on this PC without a ticket from the head chef; until then, read only.

## Cloud sessions

Claude on the web and claude.ai sessions see only what is in the repo: `CLAUDE.md`, `.claude/skills` and `.mcp.json`. They cannot reach the house network, the PCs, the kitchen or the drop box. Anything a cloud session learns that the house must keep goes in its pull request or ticket report.

## Known gaps, 2026-12-14

- The house MCP server (kit) is wired into no harness on any PC. `.mcp.json` in this repo is the first wiring.
- ai-memory is wired only into Antigravity on the Alienware. The kit's shared memory search does not work yet (see `docs/house/MEMORY.md`).
- Only Claude Code's project MCP list is wired in this repo. Codex, Gemini, Antigravity and Freebuff project lists do not exist yet (see `docs/house/TOOLS.md`).
- The Alienware Claude Code user config has a stale instruction file, two stale user skills, an unreachable obsidian_antigravity server, and a session-end hook that runs a script from a stale clone.
- Serena is installed and wired nowhere.
- The fleet map still lists Mission OS under the T5500 and gives the studio PC one address of two. Both disagree with the 2026-12-11 ruling and the inventory.
- No clone list exists for the studio PC.
