# Where Swarm Command belongs in Mission OS, 2026-12-11

This scout compares three choices. Keeping both dashboards duplicates work. Moving the whole server would put machine controls on the wrong host. I recommend moving only the missing views into Mission OS and keeping the wheel on the Alienware.

## Screen inventory

The nine tabs come from `frontend/src/App.js`. Freelance is only a reserved name. Appliance mode hides Consoles, Leads, Funding, Media and YouTube and disables wheel requests. The last two components below have no active navigation.

- **Overview** Summarizes wheel jobs and lanes, lead counts and funding cards from the same feeds as their tabs.
- **Agents** Shows lane counts from wheel status and Panda health from the router probe.
- **Agents / Swarm** Queues a single job or A/B pair from the request box and follows inbox buckets from wheel status.
- **Agents / Judge** Shows contenders, PR links and recorded decisions from wheel status and judge packets.
- **Agents / Agent library** Searches roles and categories from the kitchen roster and fills the request selection.
- **Consoles** Lists configured console links and reachability from console probes.
- **Leads** Charts CSV row totals, stages and file dates from the lead scan.
- **Funding** Shows platform health and available counts from the funding feed, with missing connections marked.
- **Media** Shows GPU memory, rendering processes and tool readiness from local media checks.
- **YouTube** Shows a fixed connection prompt from the YouTube route without channel metrics.
- **Nodes** Shows service lights and reasons from fleet map probes.
- **Nodes / health banner** Polls service health for node lights and drift details.
- **3D** Draws nodes, jobs and pairs from the nodes and wheel snapshots with a text view.
- **3D demo** Hides other tabs and masks labels in the scene derived from dashboard data.
- **Task list** Groups wheel status tickets by state in the sidebar.
- **Ticket detail** Shows the selected status record’s lane, model, dates and PR link.
- **Model switcher** Derives lane options and observed models from tickets and sets the request lane.
- **Fleet token bar** Takes tab-scoped credentials for protected requests from operator input.
- **Dock / Files** Lists kitchen pictures and reports from the shell file index.
- **Dock / Git** Lists PRs and check summaries from the shell Git feed.
- **Dock / Terminal** Reads the newest wheel log tail from the shell log feed.
- **Dock / Preview** Displays the chosen picture or report returned by the shell.
- **Age gate** Checks birth date and terms through compliance verification and caches the result locally.
- **First-run setup** Reads setup status and saves the appliance name to local configuration.
- **Hermes Kanban (unmounted)** Uses the legacy tasks collection for a separate board.
- **Game Hooks (unmounted)** Reads game hook declarations and sends a simulated memory ping.

## API inventory

The FastAPI app mounts server routes and the dashboard, lanes and shell routers. Legacy tasks and compliance use MongoDB or an in-memory fallback. The wheel uses files.

- `GET /api/` Reports service identity, bind and agent count from runtime settings and seed agents or appliance roster.
- `GET /api/health` Reports database mode and node health from the client and node snapshot.
- `GET /api/setup/status` Reads machine identity and completion from local appliance config and network detection.
- `POST /api/setup/complete` Writes the submitted machine name and completion state to appliance config.
- `POST /api/wheel/enqueue` Validates the request and writes one Markdown ticket or two paired files to the queued inbox.
- `GET /api/wheel/status` Combines inbox Markdown, logs, pair decisions, node health and chef lane counts.
- `GET /api/wheel/judge` Builds waiting pairs, packets and past verdicts from inbox buckets and judge files.
- `POST /api/wheel/judge/{pair}/verdict` Checks the pair and records the submitted decision in for-judge/verdicts.jsonl.
- `GET /api/agents` Filters kitchen roster.json or seed agents by category and search text.
- `GET /api/agents/categories` Groups the same roster by category.
- `GET /api/agents/{agent_id:path}` Looks up one role by ID in the same roster.
- `POST /api/tasks` Stores the submitted legacy Kanban task in the tasks collection.
- `GET /api/tasks` Reads up to 500 tasks from that collection by status, newest first.
- `PATCH /api/tasks/{task_id}/status` Updates one task’s state in that collection.
- `DELETE /api/tasks/{task_id}` Removes one record from that collection by ID.
- `POST /api/swarm/execute/{task_id}` Returns a fixed 403 without running the task.
- `POST /api/compliance/verify` Checks submitted birth date and terms and saves a compliance record.
- `GET /api/compliance/status` Reads the count and latest record from compliance storage.
- `POST /api/game/memory/ping` Echoes NPC and provider input with a timestamp and a simulated result.
- `GET /api/game/status` Returns fixed hook names and mode-dependent readiness.
- `GET /api/stream/config` Returns built-in redaction defaults, viewer topics and router port.
- `GET /api/dash/nodes` Probes fleet map HTTP targets and checks identity or returns appliance self-status.
- `GET /api/dash/panda` Checks Panda Router health from the fleet map and explains model card availability.
- `GET /api/dash/media` Checks NVIDIA tools, processes, ComfyUI installation and ffmpeg on this host.
- `GET /api/dash/leads` Scans local CSV folders for file dates, row counts and stage totals.
- `GET /api/dash/funding` Reads public date app health, optional OnlineRecycle health and built-in app descriptions.
- `GET /api/dash/youtube` Returns static connection instructions without calling YouTube.
- `GET /api/dash/consoles` Loads consoles.json and probes the listed consoles for availability.
- `GET /api/dash/lanes` Matches chef run logs to order files and derives lane states and counts.
- `GET /api/shell/files` Lists pictures in for-josh and recent reports in reports.
- `GET /api/shell/files/picture/{name}` Serves a checked picture name from for-josh.
- `GET /api/shell/files/report/{name}` Returns bounded, cleaned text from a checked report file.
- `GET /api/shell/log` Tails the newest running inbox log or falls back to done.
- `GET /api/shell/git` Uses gh to collect open PRs and check states from GitHub.
