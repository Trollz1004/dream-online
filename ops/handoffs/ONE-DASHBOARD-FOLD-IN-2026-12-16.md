# One dashboard for Mission OS

Josh ruled on 16 December 2026 that the 3D Mission OS will take over Swarm Command and Mission Control.
Keep the screens in the sandbox. Follow the [shared 3D plan](SHARED-3D-PLAN-2026-12-11.md) for the pinned renderer.

## Rules for every slice

- Keep the existing token check on every guarded route. See the route handlers below and the [address doctrine](../../docs/house/ADDRESS-DOCTRINE.md).
- A fix request files a wheel ticket. The page never restarts a service.
- Keep both running dashboards intact until each replacement passes [Eyes](../../docs/house/HOUSE-MOTION-RULE.md) and Josh has seen it.
- Resolve every address from the [fleet map](../fleet/fleet-map.json). Flag missing entries before wiring a service.

## How to read the inventory

Codex / GPT-6 reviewed [Swarm Command](https://github.com/Trollz1004/swarm-command/tree/e315e69), [Mission Control](https://github.com/Trollz1004/ANTIGRAVITY/tree/b981aa5/mission-control) and [Mission OS](https://github.com/Trollz1004/ANTIGRAVITY-sandbox/tree/ed23761/services/mission-control/src/tabs).
This is a source comparison. It does not certify deployments.
**Already** means already in the 3D Mission OS. **Fold in** means add once at the named destination. **Drop** means omit from the new page only.
A view reads the stated data and writes nothing. Selection, navigation and playback affect only the viewer unless a write is named.

## Swarm Command on Alienware

Start at frontend/src/App.js. Component names below mean frontend/src/components/*.jsx.
Routes start at /api in backend/server.py. Dashboard reads use backend/dashboard.py under /dash.
Preserve enforce_local_only and _requires_fleet_token, including origin, fleet and appliance restrictions. Never forward credentials to the scene or stream.

### Request and review

- **Fold in** SwarmEngine title and request text into Work. The draft stays local until the operator submits a job.
- **Fold in** SwarmEngine repo selector. Use the server allowlist because the wheel rejects unknown repos, including the sandbox at review time.
- **Fold in** shell/ModelSwitcher and SwarmEngine single lane selection. Read /lanes from backend/lanes.py and set one draft preference so both selectors agree.
- **Fold in** SwarmEngine paired mode. Pick A and B in the draft because comparison needs two distinct runs.
- **Fold in** AgentLibrary search and category filters. Query /agents and /agents/categories because operators need to find a role by skill.
- **Fold in** AgentLibrary skill disclosure. Read /agents/{id} because a name alone cannot explain the assignment.
- **Already** AgentLibrary use role and SwarmEngine clear chip. RosterTab.vue selects roles from the roster index, so bind its primary selection to the draft.
- **Fold in** SwarmEngine submit. POST /wheel/enqueue writes inbox files, so show returned filenames or validation errors and retain rejected text.
- **Fold in** SwarmEngine status buckets and older runs from /wheel/status into Work because queue position and failure matter after submission.
- **Fold in** SwarmEngine pair cards from ticket pair IDs because A and B need one progress view.
- **Fold in** SwarmEngine Judge Gate from /wheel/judge and backend/judge.py because reviewers need both contenders, diff sizes and prior reasons.
- **Fold in** SwarmEngine verdict. POST /wheel/judge/{pair}/verdict records judge, reason and A, B or neither because a decision needs a record.
- **Fold in** shell/TaskList ticket selection and back into Work because a status row needs a readable detail view.
- **Drop** the second shell/TaskList sidebar list because the same wheel buckets already order Work.

### Overview and tools

- **Drop** App.js rail, scroll-to-top and reserved Freelance entry because the sandbox App.vue owns navigation and the reserved tab has no screen.
- **Fold in** App.js save and clear fleet access via lib/api.js in private settings because guarded calls need a local credential control.
- **Fold in** AgeGate and App.js compliance indicator only on protected entry. Verification writes /compliance/verify and a browser record because access checks must survive.
- **Drop** dash/FirstRunSetup name, LAN instructions and /setup/status because /setup/complete writes appliance config outside the operator console.
- **Fold in** dash/Overview counts for queued, running, done and failed from /wheel/status into Work because totals expose a backlog.
- **Fold in** dash/Overview lane cards, elapsed time and silent lanes from job timestamps because a quiet lane can hide stalled work.
- **Fold in** dash/Overview earlier runs, expand and PR links into ticket history because operators need the original evidence.
- **Drop** dash/Overview Agents, Leads and Funding shortcut cards because they repeat destination summaries.
- **Drop** dash/Overview local machine and hosted app summaries because Health will show the same nodes and consoles.
- **Fold in** dash/AgentsTab Panda probe from /dash/panda into Health because reachability and model listing can disagree.
- **Fold in** dash/NodesTab local and expandable peer panels from /dash/nodes because probes must distinguish down, local-only and unconfirmed services.
- **Fold in** dash/ConsolesTab checked times, lights and open links from /dash/consoles because default and local console records need one checked launcher.
- **Fold in** dash/ui details and refresh timestamps from probe responses because operators need a reason and age alongside each light.
- **Fold in** App.js dock toggle and shell/Dock tabs and close into one Work drawer because evidence should stay next to the ticket.
- **Fold in** shell/Dock files from backend/shell.py /files because picture and report lists expose recent output.
- **Fold in** shell/Dock picture preview from /files/picture/{name} because builders compare images.
- **Fold in** shell/Dock text preview from /files/report/{name} because reviewers need bounded report excerpts.
- **Fold in** shell/Dock terminal from /log because the running or completed log tail explains failures.
- **Fold in** shell/Dock Git links from /git because open PRs from gh complement local branch status.

### Live products and media

- **Fold in** dash/LeadsTab stage bars from /dash/leads CSV counts because staff need pipeline totals.
- **Fold in** dash/LeadsTab file dates, stale flags and missing paths from the same scan because missing input differs from zero leads.
- **Fold in** dash/SimpleTabs Funding platform cards from /dash/funding into Health because product probes expose availability and reported activity.
- **Drop** dash/SimpleTabs YouTube channel and setup hint because /dash/youtube returns disconnected placeholders.
- **Fold in** dash/SimpleTabs Media graphics memory from /dash/media into Health because capacity limits rendering.
- **Fold in** dash/SimpleTabs rendering activity from process names because installed tools may be idle.
- **Fold in** dash/SimpleTabs ComfyUI discovery from configured directories because the studio needs readiness evidence.
- **Fold in** dash/SimpleTabs ffmpeg availability from executable lookup because export needs the tool.

### Stage and old APIs

- **Already** dash/Swarm3DTab canvas host. StudioTab.vue and studio/StudioStage.vue load a local character, so extend that stage.
- **Fold in** dash/Swarm3DTab service blocks, light counts and select or close details from node probes because Health needs a spatial view.
- **Fold in** dash/Swarm3DTab active jobs, inbox counts and completions today from wheel timestamps because the stage needs real activity.
- **Fold in** dash/Swarm3DTab pair selection, close and Judge Gate shortcut from pair states because the stage should open the same review.
- **Fold in** dash/Swarm3DTab demo switch from the query and sanitized facts because public previews must hide operational details.
- **Fold in** dash/Swarm3DTab pause and plain text facts from scene state because motion and WebGL must be optional.
- **Drop** server.py root and SPA fallback from the migration because Mission OS serves its own shell.
- **Fold in** server.py /health into Health because API and database readiness differ.
- **Drop** server.py /tasks list, create, status patch and removal from the new UI because separate task records would compete with wheel files.
- **Drop** server.py /swarm/execute because the handler refuses execution and points to enqueue.
- **Drop** server.py /compliance/status as a new panel because aggregate records do not grant entry.
- **Drop** server.py /game/status and /game/memory/ping because these integration responses cannot run jobs.
- **Drop** server.py /stream/config as a separate screen because the studio owns stream presentation.
