# What picks the listen address, service by service

Read on 2026-12-11 by the Free Claude Code lane. It covers the 12 services that pull request #181 lists: the fleet map wants them on the house network, and on that day each listened on 127.0.0.1 only.

Code read: dream-online `main` at `aba3252` and ANTIGRAVITY `main` at `41eb6d44`, each in this lane's clone. The setting names were checked a second time on the T5500, over ssh and read only, in the files that run there.

Nothing was changed on any PC. No env file was opened. For `FLEET_SHARED_TOKEN` only "set" or "not set" was read, never a value.

## What was found

1. **Seven services listen where the map says as soon as a token is in the environment of the process that starts them.** The token is the service's own or `FLEET_SHARED_TOKEN`. With no token the same code binds 127.0.0.1, or refuses to start on a LAN address that was set by hand. Each repo has tests for this. They are named below.
2. **`FLEET_SHARED_TOKEN` is not set where these services start.** On 2026-12-11 it was not set on the Alienware in this lane's session, the User scope or the Machine scope. On the T5500, over ssh, it was not set in the User scope or the Machine scope. So these services bind 127.0.0.1.
3. **Three services do not run code from either repo where they listen:** `free-claude-code`, `panda-router` and `t5500-live-npc-lab`. See below.
4. **Two services were not read:** `hermes-api` and `t5500-hermes-dashboard`. Their programs are in folders named `hermes`, which the kitchen rules keep this lane out of.

This lane made no code change in either repo. The code already does what the map asks once the token is present, and a token never goes into a repository. What is left is listed at the end.

## Alienware

The task `DREAM-Alienware-BootAll` starts the first three services. The code named here is dream-online `main`. The Alienware runs these services from a checkout outside this lane, so the copy that runs there was not compared with `main`.

- **`opsis-studio`, port 8390.** `ops/opsis-cut-and-reach-studio/server.mjs`, lines 43 to 52: `OPSIS_STUDIO_BIND` picks the address. Lines 64 to 66 refuse a LAN address without `OPSIS_STUDIO_TOKEN` or `FLEET_SHARED_TOKEN`. Test: `ops/opsis-cut-and-reach-studio/test/opsis-cut-and-reach.test.mjs`, the test at line 55.
- **`live-npc-lab`, port 9127.** `game/server/live-npc-lab/src/server.js`, lines 28 to 38: `DREAM_LIVE_NPC_HOST` picks the address. Lines 50 to 53 refuse a LAN address without `DREAM_LIVE_NPC_TOKEN` or `FLEET_SHARED_TOKEN`. Test: `game/server/live-npc-lab/test/bind-auth.mjs`.
- **`dreamops-bridge`, port 9133.** `game/server/dreamops-bridge/src/server.js`, lines 14 to 24: `DREAMOPS_HOST` picks the address. Lines 40 to 43 refuse a LAN address without `DREAMOPS_TOKEN` or `FLEET_SHARED_TOKEN`. Test: `game/server/dreamops-bridge/test/rollback.test.js`, the test at line 89.
- **`free-claude-code`, port 8082.** This is not code in either repo. It is the installed package under `%APPDATA%\uv\tools\free-claude-code`.
  - The address comes from `HOST` (`config/settings.py`, line 743; the default is 0.0.0.0). The start step passes no host (`ops/node/boot-alienware-services.ps1`, line 252), and the program's `serve` takes no host argument (`cli/commands.py`, line 71). `HOST` is not set in this lane's session, the User scope or the Machine scope. So it is set to a loopback address elsewhere in the service's own environment or in its env file, which was not opened.
  - No Python file of the installed package names `FLEET_SHARED_TOKEN`. So no setting of this program puts it behind the shared token.
  - Its admin page is for this machine only by its own rule. `api/admin_security.py`, lines 58 to 67, answers 403 to a request from another PC. The map's check for this service asks for that page, so that check cannot pass from another PC while this rule stands.
  - `ops/fleet/configure-lan-binds.ps1` (lines 49 and 50) plans to set `FCC_HOST`. A search of the installed package's Python, JSON, TOML and text files found no `FCC_HOST`, so that name would not change where it listens.
- **`panda-router`, port 8765.** This is not code in either repo. The program is under `%USERPROFILE%\antigravity\tools\panda-router`. Its address is its `--host` argument. The task `DreamPandaRouter` passes a loopback address (fleet map, `start.runs`). Its `--help` output, read on 2026-12-11, lists `--host`, `--port` and `PANDA_ROUTER`, and no token setting.

## T5500

`C:\ANTIGRAVITY` on the T5500 is at `41eb6d44`, on `main`, the same commit as `origin/main`. The setting names stand at the same lines in the files that run there.

- **`mission-os`, port 3130.** `mission-os/server.mjs`, lines 107 to 123: `MISSION_OS_HOST` picks the address. Without `MISSION_OS_TOKEN` or `FLEET_SHARED_TOKEN` it refuses a LAN address that was set by hand (lines 111 to 114) and binds 127.0.0.1 (lines 118 to 120). Test: `mission-os/backend.test.mjs`, the test at line 60.
- **`date-app-api`, port 8000.** `scripts/fables-house/tab-dateapp-api.ps1`, lines 58 to 73: `DATEAPP_API_HOST` picks the address. With no setting and no token it binds 127.0.0.1 (lines 67 to 70). A LAN address in the setting is used with only a warning (lines 63 to 66). With `FLEET_SHARED_TOKEN` it uses the map's bind (line 72). The keepalive starts this script at `ops/t5500/keepalive.ps1`, line 1025. `ops/t5500/keepalive.bind.test.mjs` runs it with no token and no `DATEAPP_API_HOST`.
- **`t5500-live-npc-lab`, port 9127.** The task `DREAM-Live-NPC-Lab` starts `src\server.js` from `C:\ANTIGRAVITY\Antigravity\dream\game\server\live-npc-lab` (fleet map, `start.runs`). That folder is not a checkout: it has no `.git`, and ANTIGRAVITY tracks no file under it. Its `src\server.js` has 225 lines and was last written on 2026-09-19. Line 6 reads `DREAM_LIVE_NPC_HOST` and falls back to 127.0.0.1. The copy has no token setting, so a LAN address in that setting would put it on the house network with no token. The map does not mark this service as guarded. No pull request can change this copy, because it is in neither repo.
- **`domains-server`, port 9160.** `ops/domains-server/server.mjs`, lines 39 to 56: `DOMAINS_SERVER_HOST` (one address, or a comma list) is used as it is, with or without a token. With no setting and no token it binds 127.0.0.1. With `FLEET_SHARED_TOKEN` or `DOMAINS_SERVER_TOKEN` it uses the map's bind. Test: `ops/domains-server/tests/bind.test.mjs`, the tests at lines 51 and 141.
- **`t5500-ollama`, port 11434.** `ops/t5500/keepalive.ps1`, lines 925 to 931: `OLLAMA_HOST` is `0.0.0.0:11434` when `FLEET_SHARED_TOKEN` is in the keepalive's own environment, and a loopback address when it is not. It is set only when the keepalive itself starts Ollama, which it does when port 11434 is closed (line 928). Test: `ops/t5500/keepalive.bind.test.mjs`, the test at line 97.
- **`hermes-api`, port 8643, and `t5500-hermes-dashboard`, port 9119.** Not read. Their programs are in folders named `hermes`.

## Tests run for this report

Run on 2026-12-11 on the commits named above. No file was changed by them.

| Repository | Command | Result |
| --- | --- | --- |
| dream-online | `node --test ops/opsis-cut-and-reach-studio/test/opsis-cut-and-reach.test.mjs` | 11 passed, 0 failed |
| dream-online | `node test/bind-auth.mjs`, from `game/server/live-npc-lab` | passed |
| dream-online | `node --test game/server/dreamops-bridge/test/rollback.test.js` | 7 passed, 0 failed |
| ANTIGRAVITY | `node --test mission-os/backend.test.mjs` | 8 passed, 0 failed |
| ANTIGRAVITY | `node --test ops/domains-server/tests/bind.test.mjs` | 5 passed, 0 failed |
| ANTIGRAVITY | `node --test ops/t5500/keepalive.bind.test.mjs` | 9 passed, 0 failed |

## What is left

- **The token in the start environment, on both PCs.** It is a secret, so it belongs in an env file or in the environment of the account that runs the start tasks. This lane opens and changes neither. After it is set, the seven services must be started again to pick it up. That was not done.
- **`free-claude-code`.** No setting of the program reads the shared token, and its admin page is for this machine only. This is for Josh and the head chef to decide.
- **`panda-router`.** Its task passes a loopback address, and a task is a Windows setting, so only Josh changes it.
- **`t5500-live-npc-lab`.** The copy on the T5500 is not repository code.
- **`hermes-api` and `t5500-hermes-dashboard`.** Not read, because their folders are off limits to this lane.

## Not checked

- Whether a firewall rule lets other PCs reach these ports once the services listen on the house network. No firewall script was written, because no service listens there yet.
- The environment of the tasks that start the services. Only the session, User and Machine scopes named above were read, for the account this lane runs under on the Alienware and the account it reaches over ssh on the T5500.
- The copy of the code of `opsis-studio`, `live-npc-lab` and `dreamops-bridge` that runs on the Alienware.
