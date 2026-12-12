# Where Swarm Command belongs in Mission OS, 2026-12-11

This scout compares three choices. Keeping both dashboards duplicates work. Moving the whole server would put machine controls on the wrong host. I recommend moving only the missing views into Mission OS and keeping the wheel on the Alienware.

## Where the work belongs

Move seven of the nine tab experiences into existing Mission OS views. Retire Nodes after checking coverage and leave YouTube inactive. “Move” means a panel in the shared shell. “Stay” keeps the handler or local screen on its current host. “Retire” removes a duplicate after checking callers and preserving any unique records.

I compared Git snapshots, without probing running services. Swarm Command main at `3455bf7` owns the inbox on the Alienware at `192.168.0.40:8000`. Its `CLAUDE.md`, `backend/server.py`, `dashboard.py`, `lanes.py`, `shell.py` and React components define the inventory below.

ANTIGRAVITY-sandbox main at `1548095` supplies the Vue panel names in `services/mission-control/src/App.vue`. They are proposed destinations. ANTIGRAVITY main at `41eb6d4` has a separate JARVIS dashboard in `mission-control`. Its README places it on the Alienware at port 9150. Its server exposes configuration and service proxies. Keep those out of the new wheel panel.

The T5500 runs Mission OS at `192.168.0.15:3130` per `ops/fleet/fleet-map.json`. In ANTIGRAVITY, `mission-os/server.mjs` routes `/api/wheel` to the Board in `live-tabs-backend.mjs`. That board reads a perpetual task list backed by `wheel-state.json` and counts from Mission Control’s inbox. Its task action edits local state. Label the Alienware inbox separately. Never mirror its tickets into that list or send enqueue requests to the Board action.

Use the sidebar, center view, five-hour model switcher and permanent Review, Open File, Terminal and Browser dock from the House shell. PR #185 at `852a7776` saves the React parts in `src/shell/`. Follow `src/ui/UnifiedAntigravityWorkspaceShell.tsx` for the layout and adapt the slots to Vue once. Keep rendering in the pinned dream-3d package planned in `ops/handoffs/SHARED-3D-PLAN-2026-12-11.md`.

## Screen inventory

The nine tabs come from `frontend/src/App.js`. Freelance is only a reserved name. Appliance mode hides Consoles, Leads, Funding, Media and YouTube and disables wheel requests. The last two components below have no active navigation.

- **Overview** Summarizes wheel jobs and lanes, lead counts and funding cards from the same feeds as their tabs. Move the job summary to Executive Proof and link the other panels.
- **Agents** Shows lane counts from wheel status and Panda health from the router probe. Move these beside Roster 1+2.
- **Agents / Swarm** Queues a single job or A/B pair from the request box and follows inbox buckets from wheel status. Move to Handoff & PR.
- **Agents / Judge** Shows contenders, PR links and recorded decisions from wheel status and judge packets. Move the verdict form to Review.
- **Agents / Agent library** Searches roles and categories from the kitchen roster and fills the request selection. Move the picker into Roster 1+2.
- **Consoles** Lists configured console links and reachability from console probes. Move links to Browser and defer service lights to fleet status on 9165.
- **Leads** Charts CSV row totals, stages and file dates from the lead scan. Move counts to Executive Proof.
- **Funding** Shows platform health and available counts from the funding feed, with missing connections marked. Move to Executive Proof.
- **Media** Shows GPU memory, rendering processes and tool readiness from local media checks. Move to LightX2V Stage.
- **YouTube** Shows a fixed connection prompt from the YouTube route without channel metrics. Stay on the Alienware as an inactive placeholder until a feed exists.
- **Nodes** Shows service lights and reasons from fleet map probes. Retire the duplicate grid in favor of fleet status on 9165.
- **Nodes / health banner** Polls service health for node lights and drift details. Retire duplicate lights in favor of the House status board once drift details are covered.
- **3D** Draws nodes, jobs and pairs from the nodes and wheel snapshots with a text view. Move to Studio as an optional view of those same records.
- **3D demo** Hides other tabs and masks labels in the scene derived from dashboard data. Move only the redacted presentation mode to Studio.
- **Task list** Groups wheel status tickets by state in the sidebar. Move to the Mission OS sidebar.
- **Ticket detail** Shows the selected status record’s lane, model, dates and PR link. Move to the center view.
- **Model switcher** Derives lane options and observed models from tickets and sets the request lane. Move that selection into the shared switcher without treating history as remaining quota.
- **Fleet token bar** Takes tab-scoped credentials for protected requests from operator input. Stay on the Alienware page for local use only.
- **Dock / Files** Lists kitchen pictures and reports from the shell file index. Move to Open File.
- **Dock / Git** Lists PRs and check summaries from the shell Git feed. Retire the copy and link Review to GitHub.
- **Dock / Terminal** Reads the newest wheel log tail from the shell log feed. Move to Terminal as read-only output.
- **Dock / Preview** Displays the chosen picture or report returned by the shell. Move to Browser or Open File by type.
- **Age gate** Checks birth date and terms through compliance verification and caches the result locally. Stay with the original access boundary.
- **First-run setup** Reads setup status and saves the appliance name to local configuration. Stay on the appliance.
- **Hermes Kanban (unmounted)** Uses the legacy tasks collection for a separate board. Retire in favor of the T5500 Mission Control board for task tracking.
- **Game Hooks (unmounted)** Reads game hook declarations and sends a simulated memory ping. Stay dormant on the Alienware while game work is paused.

## API inventory

The FastAPI app mounts server routes and the dashboard, lanes and shell routers. Legacy tasks and compliance use MongoDB or an in-memory fallback. The wheel uses files.

- `GET /api/` Reports service identity, bind and agent count from runtime settings and seed agents or appliance roster. Stay for service discovery.
- `GET /api/health` Reports database mode and node health from the client and node snapshot. Stay as the fleet map probe behind the House status board.
- `GET /api/setup/status` Reads machine identity and completion from local appliance config and network detection. Stay local.
- `POST /api/setup/complete` Writes the submitted machine name and completion state to appliance config. Stay local.
- `POST /api/wheel/enqueue` Validates the request and writes one Markdown ticket or two paired files to the queued inbox. Stay as the only request writer.
- `GET /api/wheel/status` Combines inbox Markdown, logs, pair decisions, node health and chef lane counts. Stay as the ticket feed.
- `GET /api/wheel/judge` Builds waiting pairs, packets and past verdicts from inbox buckets and judge files. Stay as the Review feed.
- `POST /api/wheel/judge/{pair}/verdict` Checks the pair and records the submitted decision in for-judge/verdicts.jsonl. Stay as the decision writer.
- `GET /api/agents` Filters kitchen roster.json or seed agents by category and search text. Stay as the picker feed.
- `GET /api/agents/categories` Groups the same roster by category. Stay with the roster.
- `GET /api/agents/{agent_id:path}` Looks up one role by ID in the same roster. Stay with the roster.
- `POST /api/tasks` Stores the submitted legacy Kanban task in the tasks collection. Retire in favor of T5500 Mission Control’s board.
- `GET /api/tasks` Reads up to 500 tasks from that collection by status, newest first. Retire in favor of T5500 Mission Control’s board.
- `PATCH /api/tasks/{task_id}/status` Updates one task’s state in that collection. Retire in favor of T5500 Mission Control’s board.
- `DELETE /api/tasks/{task_id}` Removes one record from that collection by ID. Retire with the duplicate board in favor of T5500 Mission Control.
- `POST /api/swarm/execute/{task_id}` Returns a fixed 403 without running the task. Stay disabled on the Alienware.
- `POST /api/compliance/verify` Checks submitted birth date and terms and saves a compliance record. Stay local to the gate.
- `GET /api/compliance/status` Reads the count and latest record from compliance storage. Stay local and exclude personal records from Mission OS.
- `POST /api/game/memory/ping` Echoes NPC and provider input with a timestamp and a simulated result. Stay dormant.
- `GET /api/game/status` Returns fixed hook names and mode-dependent readiness. Stay dormant.
- `GET /api/stream/config` Returns built-in redaction defaults, viewer topics and router port. Stay with the source service.
- `GET /api/dash/nodes` Probes fleet map HTTP targets and checks identity or returns appliance self-status. Retire fleet polling in favor of fleet status on 9165 once 3D reads it. Preserve appliance self-status.
- `GET /api/dash/panda` Checks Panda Router health from the fleet map and explains model card availability. Stay as the router feed.
- `GET /api/dash/media` Checks NVIDIA tools, processes, ComfyUI installation and ffmpeg on this host. Stay as the media feed.
- `GET /api/dash/leads` Scans local CSV folders for file dates, row counts and stage totals. Stay as the aggregate feed.
- `GET /api/dash/funding` Reads public date app health, optional OnlineRecycle health and built-in app descriptions. Stay as the platform feed.
- `GET /api/dash/youtube` Returns static connection instructions without calling YouTube. Stay inactive.
- `GET /api/dash/consoles` Loads consoles.json and probes the listed consoles for availability. Stay for console-specific links and checks.
- `GET /api/dash/lanes` Matches chef run logs to order files and derives lane states and counts. Stay on the Alienware and reuse status for shared counts.
- `GET /api/shell/files` Lists pictures in for-josh and recent reports in reports. Stay as the file index.
- `GET /api/shell/files/picture/{name}` Serves a checked picture name from for-josh. Stay as the image reader.
- `GET /api/shell/files/report/{name}` Returns bounded, cleaned text from a checked report file. Stay as the report reader.
- `GET /api/shell/log` Tails the newest running inbox log or falls back to done. Stay as the log reader.
- `GET /api/shell/git` Uses gh to collect open PRs and check states from GitHub. Retire in favor of GitHub PR and Checks pages.

## Guards for every move

Keep the request box, every `/api/wheel/*` call including reads, and every POST, PUT, PATCH or DELETE under `/api` behind the Swarm rules. With `FLEET_SHARED_TOKEN` set, Swarm requires it in `X-Fleet-Token` or an Authorization Bearer header. Reject missing or invalid credentials. Keep the token on the server. Authenticate and authorize the Mission OS caller before forwarding any allowed operation.

Without the token, keep protected actions on Swarm’s own page. Allow only the PC or fleet nodes with the permitted Origin or Referer, or a same-origin fetch with a valid Host when both headers are absent. Other LAN viewers get no wheel access and no changes. Preserve host and forwarded-address checks. Never forge page headers for a cross-origin call from port 3130.

The current tokenless middleware explicitly checks page evidence only for wheel paths. It can pass other fleet writes after the general network and header checks. Require page evidence for every tokenless change before exposing it through a panel. Leave the Mission OS controls disabled when that guarantee is missing. Keep appliance wheel access off.

Keep paid direct execution off, including the legacy streaming client. The execute handler must still refuse with 403. Only the free inbox accepts requests for ANTIGRAVITY or dream-online. Never retry a refused request through a paid provider. Preserve file name checks, output limits and redaction. A verdict records a decision and grants no merge authority.

## Proposed pull requests in order

Each estimate covers one lane. Split repeated items into separate PRs as indicated. Keep the old page available until the replacement passes its checks.

1. In Swarm, test the access matrix and close the tokenless write gap. Check denied viewers, valid fleet calls, appliance isolation and the paid 403. Allow four hours.
2. In the sandbox, map one Vue workspace to the shared shell slots. Verify keyboard access, the switcher and all four dock tabs. Allow five hours.
3. On the T5500, add an authenticated read adapter for wheel status only. Verify denial and offline states against recorded fixtures. Allow four hours.
4. In the sandbox, show the Alienware task list and ticket detail from that snapshot. Check counts against the source and keep Board unchanged. Allow four hours.
5. Connect the roster picker and observed lanes. Verify one lead and up to two companions. Allow three hours.
6. Add the guarded request box and enqueue forwarding. Verify one file for a single request and two for a pair in a temporary inbox. Allow five hours.
7. Show judge packets in Review, then add verdict submission in a second PR. Check rejected decisions and recorded history. Allow three hours each.
8. Add the file index, safe previews and read-only log in separate PRs. Test denied paths and empty output. Link PRs to GitHub. Allow three hours each.
9. Add one feed per PR for leads, funding, media, Panda and console links. Check stale, unavailable and empty states separately. Allow three hours each.
10. Compare fleet status and the House status board against the Nodes fields. Keep any missing drift detail until covered. Allow three hours.
11. Once the shared package is pinned, map the same status records to Studio, then test demo redaction in a separate PR. Allow four hours each.
12. Retire one duplicate at a time after checking consumers and preserving legacy tasks. Verify links, appliance behavior and rollback to the prior page. Allow two hours per PR.
