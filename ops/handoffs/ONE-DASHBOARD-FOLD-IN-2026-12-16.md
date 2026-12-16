# One dashboard for Mission OS

Josh ruled on 16 December 2026 that the 3D Mission OS will take over Swarm Command and Mission Control.
Keep the screens in the sandbox. Follow the [shared 3D plan](SHARED-3D-PLAN-2026-12-11.md) for the pinned renderer.

## Rules for every slice

- Keep the existing token check on every guarded route. See the [fleet token rules](https://github.com/Trollz1004/swarm-command/blob/e315e6953c06c9221d78d9a7621d10b01c7d98cd/backend/server.py#L530) and the [address doctrine](../../docs/house/ADDRESS-DOCTRINE.md).
- A fix request files a ticket through [wheel enqueue](https://github.com/Trollz1004/swarm-command/blob/e315e6953c06c9221d78d9a7621d10b01c7d98cd/backend/server.py#L1631). The page never restarts a service.
- Keep both running dashboards intact until each replacement passes [Eyes](../../docs/house/HOUSE-MOTION-RULE.md) and Josh has seen it.
- Resolve every address from the [fleet map](../fleet/fleet-map.json). Flag missing entries before wiring a service.

## How to read the inventory

Codex / GPT-6 reviewed [Swarm Command](https://github.com/Trollz1004/swarm-command/tree/e315e6953c06c9221d78d9a7621d10b01c7d98cd), [Mission Control](https://github.com/Trollz1004/ANTIGRAVITY/tree/b981aa5fb57bf72633cd5dd07abf4cb65d0be5e1/mission-control) and [Mission OS](https://github.com/Trollz1004/ANTIGRAVITY-sandbox/tree/ed23761a0169bc2913348aa2a1ba40bfa8371e3f/services/mission-control/src/tabs).
This is a source comparison. It does not certify deployments.
**Already** means already in the 3D Mission OS. **Fold in** means add once at the named destination. **Drop** means omit from the new page only.
A view reads the stated data and writes nothing. Selection, navigation and playback affect only the viewer unless a write is named.

## Swarm Command on Alienware

Start at frontend/src/App.js. Work, Health and Review are proposed Mission OS panes. Component names below mean frontend/src/components/*.jsx.
Routes start at /api in backend/server.py. Dashboard reads use backend/dashboard.py under /dash.
Preserve enforce_local_only and _requires_fleet_token, including origin, fleet and appliance restrictions. Never forward credentials to the scene or stream.

### Request and review

- **Fold in** SwarmEngine title and request text into Work. The draft stays local until the operator submits a job.
- **Fold in** SwarmEngine repo selector. Use the server allowlist because the wheel rejects unknown repos, including the sandbox at review time.
- **Fold in** shell/ModelSwitcher single lane choice. Match /wheel/status models to SwarmEngine allowed lanes so both controls set one preference.
- **Fold in** SwarmEngine paired mode. Pick A and B in the draft because comparison needs two distinct runs.
- **Fold in** AgentLibrary search and category filters. Query /agents and /agents/categories because operators need to find a role by skill.
- **Fold in** SwarmEngine Open library from draft state because picking roles should preserve the request.
- **Already** AgentLibrary toggle skill and SwarmEngine remove chip. RosterTab.vue supports two companions, so send its selection with the draft.
- **Drop** server.py /agents/{id} as a separate page because the directory can show one selected record.
- **Already** AgentLibrary use role and SwarmEngine clear chip. RosterTab.vue selects roles from the roster index, so bind its primary selection to the draft.
- **Fold in** SwarmEngine submit. POST /wheel/enqueue writes inbox files, so show returned filenames or validation errors and retain rejected text.
- **Fold in** SwarmEngine status buckets and older runs from /wheel/status into Work because queue position and failure matter after submission.
- **Fold in** SwarmEngine pair cards from ticket pair IDs because A and B need one progress view.
- **Fold in** SwarmEngine Judge Gate from /wheel/judge and backend/judge.py because reviewers need both contenders, diff sizes and prior reasons.
- **Fold in** SwarmEngine verdict. POST /wheel/judge/{pair}/verdict records judge, reason and A, B or neither because verdicts.jsonl keeps a permanent record.
- **Fold in** shell/TaskList ticket selection and back into Work because a status row needs a readable detail view.
- **Drop** the second shell/TaskList sidebar list because the same wheel buckets already order Work.

### Overview and tools

- **Drop** App.js rail, scroll-to-top and reserved Freelance entry because the sandbox App.vue owns navigation and the reserved tab has no screen.
- **Fold in** App.js save and clear fleet access via frontend/src/lib/api.js in private settings because guarded calls need a local credential control.
- **Fold in** AgeGate and App.js compliance indicator only on protected entry. Verification writes /compliance/verify and a browser record because access checks must survive.
- **Drop** dash/FirstRunSetup name, LAN instructions and /setup/status because /setup/complete writes appliance config outside the operator console.
- **Fold in** dash/Overview counts for queued, running, done and failed from /wheel/status into Work because totals expose a backlog.
- **Fold in** dash/Overview lane cards, elapsed time and silent lanes from /wheel/status including backend/lanes.py order logs because a quiet lane can hide stalled work.
- **Drop** backend/lanes.py /dash/lanes as a standalone feed because wheel status includes those logs.
- **Fold in** dash/Overview earlier runs, expand and PR links into ticket history because operators need the original evidence.
- **Drop** dash/Overview Agents, Leads and Funding shortcut cards because they repeat destination summaries.
- **Drop** dash/Overview local machine and hosted app summaries because Health will show the same nodes and consoles.
- **Fold in** dash/AgentsTab Panda probe from /dash/panda into Health because reachability and model listing can disagree.
- **Fold in** dash/NodesTab local and expandable peer panels from /dash/nodes because probes must distinguish down, local-only and unconfirmed services.
- **Fold in** dash/ConsolesTab checked times, lights and open links from /dash/consoles because default and local console records need one checked launcher.
- **Fold in** dash/ui details and refresh timestamps from probe responses because operators need a reason and age alongside each light.
- **Fold in** App.js dock toggle and shell/Dock tabs and close into one Work drawer because evidence should stay next to the ticket.
- **Fold in** shell/Dock files from backend/shell.py /shell/files because picture and report lists expose recent output.
- **Fold in** shell/Dock picture preview from /shell/files/picture/{name} because builders compare images.
- **Fold in** shell/Dock text preview from /shell/files/report/{name} because reviewers need bounded report excerpts.
- **Fold in** shell/Dock terminal from /shell/log because the running or completed log tail explains failures.
- **Fold in** shell/Dock Git links from /shell/git because open PRs from gh complement local branch status.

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
- **Fold in** NodeLightBanner from server.py /health into Health because API and database readiness differ.
- **Drop** server.py /tasks creation because a separate task record competes with wheel files.
- **Drop** unmounted HermesKanban list from /tasks because Work shows wheel jobs.
- **Drop** HermesKanban drag between columns because it patches task status independently of real runs.
- **Drop** HermesKanban remove because deleting a task record loses history.
- **Drop** unused Header navigation and redaction toggle because App.js and demo mode already control visibility.
- **Drop** server.py /swarm/execute because the handler refuses execution and points to enqueue.
- **Drop** server.py /compliance/status as a new panel because aggregate records do not grant entry.
- **Drop** GameHooks character and provider selection for server.py /game/status and /game/memory/ping because these integration responses cannot run jobs.
- **Drop** server.py /stream/config as a separate screen because the studio owns stream presentation.

## Mission Control on T5500

Start at mission-control/index.html. App means js/app.js. Other bare script names mean js/jarvis/*.js.
Routes below start at /api in server.mjs. See lib/bridge-routes.mjs for chats, launches, wakes and votes.
Keep the separate founder and lane checks in lib/inbox.mjs and lib/judge.mjs. A wheel decision never grants either permission.

### Dashboard and Mission Control

- **Drop** App tab rail and js/header-fx.js hero because index.html navigation and decoration would duplicate the studio shell.
- **Fold in** App quick links from /config into the console launcher because operators need the right node.
- **Fold in** App House at a glance from /house into Health because the Sentry snapshot groups target outages.
- **Fold in** App Audit. A forced /house read refreshes the probe cache because an old result cannot confirm recovery.
- **Drop** App Agents count from /agents because the directory already counts skills.
- **Fold in** App Vault notes count from /vault/graph into private search because it shows index coverage.
- **Fold in** App Obsidian REST light from /vault/status into Health because a populated graph can outlast the connection.
- **Drop** App Avatar renders total from /avatars because the gallery can count its results.
- **Fold in** App Recent Activity from browser events into the drawer because failed requests need a visible explanation.
- **Fold in** App Mission Control board and refresh from /nodes into Health because DNS, latency and inactive nodes add evidence to Swarm probes.
- **Fold in** ops heartbeat from /heartbeat into Health because lib/heartbeat.mjs reads the half-hour snapshot and log tail between live checks.
- **Fold in** fleet service rows from /fleet into Health because Hermes, OpenClaw and OpenCode need individual status.
- **Drop** js/screensaver.js idle news and trends from /news and /trends because they obscure incidents.

### Agents, graph and avatar

- **Fold in** App Agents category selection and search from /agents into the role finder because local skills extend the wheel catalog.
- **Fold in** App agent detail from the selected skill record because operators need its description and source.
- **Drop** App Launch FreeBuff from /launch/freebuff because a console process on the server is outside ticket intake.
- **Drop** App Create wake from /freebuff/wakes because it writes a second queue of prompt files. Offer the prompt in Work instead.
- **Fold in** App Knowledge Graph and refresh from /vault/graph into a private pane because MemoryTab.vue shows a memory model without live note links.
- **Fold in** App graph filter and Fit View from loaded nodes because a large graph needs navigation.
- **Fold in** App note preview from /vault/note and Open in Obsidian from the selected ID because reading and opening the original are distinct.
- **Already** App Avatar VRM picker and viewer. StudioTab.vue loads a local VRM into the stage, so reuse it.
- **Fold in** App Reset View from the camera defaults because the operator needs to recover framing.
- **Fold in** App render gallery from /avatars into Studio because saved renders differ from the loaded model.

### Widgets, Scenes and Image Gen

- **Drop** App Widgets Chat from OmniRoute completions because the common chat can send the same conversation.
- **Fold in** App Vault search and result clicks from cached graph nodes into graph search because results should open the same note.
- **Fold in** App Summarize from supplied text and OmniRoute replies as a chat action because it saves a repeated prompt.
- **Fold in** App Speak from text and OmniRoute speech audio into voice preview because operators need to hear a sample.
- **Drop** App Generate Scene as a separate form because its prompt and model use the same image call.
- **Fold in** App Generate Image from prompt, model and style into one preview because the OmniRoute response supplies the image.

### Claude CLI, Hermes AI and JARVIS

- **Fold in** App Claude CLI availability from /claude/status into Health because a chat can lack its backend.
- **Drop** App launch from /launch/claude because opening a host window bypasses the Work flow.
- **Fold in** App Claudian model and effort selection into chat because the streamed /claude/chat session needs per-request settings.
- **Fold in** App Add model from typed names because local browser preferences can extend the picker.
- **Fold in** App Claudian Send and session log from streamed events into chat because the bridge can run tools and return progress.
- **Drop** js/hermes-voice.js standalone typed Send because claude-bridge already streams /hermes/chat for JARVIS.
- **Fold in** js/hermes-voice.js Talk and Stop Voice into shared speech controls because recognition and playback need an immediate stop.
- **Fold in** voice-picker selection and refresh from browser voices because available output devices differ.
- **Fold in** js/hermes-voice.js Use local and local-only preference from /voices/local-pack because the user can restrict playback.
- **Drop** globe and avatar overlays from the JARVIS HUD because ClaudiaTab.vue and the stage already supply the operator.
- **Drop** jarvis HUD service, agent, model, graph and node counters from loaded state and /nodes because Health and source panes own the totals.
- **Fold in** jarvis brain picker and availability from bridge status into chat because Hermes, OmniRoute, Claude and Ollama have different capabilities.
- **Fold in** jarvis typed send from input via claude-bridge or OmniRoute because one conversation should retain the selected backend.
- **Fold in** voice push-to-talk, interim text and conversation state from recognition events because hands-free turns need visible listening feedback.
- **Fold in** jarvis Stop and end conversation from active speech and /claude/stop because cancelling a running reply differs from muting it.
- **Fold in** jarvis New session from the Claude session ID because the next request needs a fresh context.
- **Fold in** shortcuts brain keys, escape and help from keyboard events because chat must work without a pointer.
- **Fold in** dock open, close and contextual Ask buttons from tab prompts because the current panel supplies useful context.
- **Fold in** dock model picker from /ask/models because only capable models should receive tool requests.
- **Fold in** dock Send and mic input via /ask or /claude/chat because these calls can invoke tools and create proposals.
- **Fold in** dock tool trace and proposal chip from streamed results because users must see actions and open pending approvals.
- **Fold in** dock and tts-client mute, voice choice and test from saved settings and /tts because audio needs independent control.

### Crosslisting, Spec Kit and ClawX Board

- **Fold in** js/crosslisting.js status and refresh from /crosslisting/status because listing work depends on a separate app.
- **Fold in** js/crosslisting.js Open app from /config because the existing listing app owns its records and actions.
- **Drop** js/crosslisting.js embedded proxy frame because the same app opens from the launcher.
- **Fold in** speckit feature list and refresh from /speckit into Work because tickets need the underlying feature.
- **Fold in** speckit Constitution from repository text because it governs spec review.
- **Fold in** speckit Spec, Plan and Tasks selection from feature documents because reviewers need all three beside the ticket.
- **Already** App ClawX question, founder choice and tally. BoardroomTab.vue has the proposal and human tie-breaker for demo ballots.
- **Fold in** App Call the vote via /board/vote and lib/board.mjs because independent live replies and abstentions differ from demo ballots.

### Ops

- **Fold in** ops ribbon from /mission-ribbon into Work because CLAUDE.md and STATE.md describe the current handoff.
- **Fold in** ops Task Commander from /task-commander into Spec Kit because task completion comes from feature files.
- **Fold in** ops Git from /git-panel into the PR drawer because local changes can precede a PR.
- **Fold in** ops Hermes router from /hermes-status into its fleet row because the router has its own probe.
- **Fold in** ops OpenClaw support from /openclaw-status into its fleet row because support availability matters separately.
- **Fold in** ops Ledger tail from /ledger into history because recorded actions outlive browser activity.
- **Fold in** ops Runbooks list and selection from /runbooks and the named document into Health because failures need instructions.
- **Fold in** ops refresh on tab entry because operators need fresh results. The optional refresh button has no matching element in index.html.

### Social, Approval Inbox and Judge Lanes

- **Fold in** social brand, platform, title, body and schedule from /social/platforms and form state because a draft needs a destination.
- **Fold in** social Draft with Hermes via /social/draft because suggested copy should fill the editable draft.
- **Fold in** social Check and propose via /social/proposals because checks return feedback and eligible drafts create proposals.
- **Fold in** social recent proposals from /social/proposals as an Inbox filter because their status belongs with other proposals.
- **Fold in** inbox bell, alert strip and checks from /inbox because pending decisions must be visible from any pane.
- **Fold in** inbox notification opt-in from browser permission because alerts need consent.
- **Fold in** inbox Save for this tab from founder input because actions require a separate session credential.
- **Fold in** inbox Approve via /inbox/{id}/approve because it updates state and can execute a social or bridge action. Show the effect before confirmation.
- **Fold in** inbox Reject via the reject action because it records a refusal.
- **Fold in** inbox Snooze via the snooze action because it records deferral.
- **Fold in** judge Compute diff and propose from repo, range and title via /judge/reviews because code review creates a proposal.
- **Fold in** judge lane selection and save into tab storage because each judge can sign only its own verdict.
- **Fold in** judge feed and refresh from /judge/feed into Review because two lane verdicts differ from choosing a wheel winner.
- **Fold in** judge approve or reject via /judge/{id}/verdict because each submission records a lane decision.
- **Drop** judge Founder EXECUTE as a duplicate control because it calls the same founder approval action. Preserve its execution warning in Inbox.

### Architecture, Bridges, Board Room and Skills

- **Fold in** architecture frame and refresh from /architecture into Health because the server diagram explains dependencies.
- **Fold in** bridges status from /bridges into Health because a configured bridge can be unavailable.
- **Fold in** bridges Propose run from bridge and prompt via /bridges/{id}/run because it writes a proposal for founder review.
- **Fold in** boardroom tracks from /boardroom into Work because journals and PR links explain ownership.
- **Fold in** boardroom lanes from the same snapshot into lane detail because trust and branch information complement runtime state.
- **Fold in** boardroom drift from repository comparisons into Git because stale branches need attention.
- **Fold in** boardroom Affiliate cards from /boardroom into product status because they track a separate workstream.
- **Fold in** boardroom links from /boardroom into the launcher because operators need one directory.
- **Fold in** skills enabled plugins from /skills into the directory because installed extensions vary by host.
- **Fold in** skills MCP servers from lib/skills-panel.mjs into the directory because roster names cannot show tool availability.
- **Fold in** skills user and project lists from /skills into role search because scope determines which skills load.
- **Fold in** skills Obsidian commands from /skills because operators need to see available commands without running them.
- **Fold in** skills restart drift from /skills into Health because pending changes need a label without a restart button.

## Build order in ANTIGRAVITY-sandbox

Each number is one visible PR. Its last step is a picture of the stated result beside the matching reference.
Attach the seven-second cold-load capture and the judge's Eyes report to that PR. Record the tested commit and Josh's viewing date before retiring the old control.
For Work, compare the same draft in SwarmEngine and Mission OS. For Health, match the same service and probe time across both old dashboards and the new row.
Use the [stream Eyes brief](https://github.com/Trollz1004/ANTIGRAVITY-sandbox/blob/ed23761a0169bc2913348aa2a1ba40bfa8371e3f/docs/handoffs/STREAM-LOOK-SWARM-BRIEF-2026-12-11.md) and its fleet-map desktop and phone images.
Capture both sizes and reduced motion. Use safe fixtures for proof. Never photograph credentials, private notes or live prompts.
Keep the source handler in charge of authorization. Test denied calls and confirm they leave no record.
For each write, check the resulting record in an isolated fixture. A success banner alone proves nothing.

1. Work request box. Show one allowed repo, one lane and the queued filename beside a rejected draft with its text intact.
2. Health list. Show one row per node and service with source and last check. Show fresh, failed and stale results together. Keep conflicting probes visible.
3. Request a fix. Show the failed row prefilled in Work and one ticket receipt after confirmation. Check that no process action ran.
4. Work history. Show all four bucket totals and a selected failed ticket with older runs expanded.
5. Roles. Show one primary and two companions on the draft with a third refused.
6. Compare. Show two lanes and the resulting pair under a single request.
7. Wheel review. Show the two diff summaries and the recorded reason.
8. Evidence drawer. Show the log beside a report or picture preview.
9. Git drawer. Show the local branch, drift and matching PR link.
10. Health detail. Show heartbeat age, audit result and the selected runbook.
11. Launcher. Show checked consoles and Crosslisting availability with an open link.
12. Product health. Show a reporting platform beside a missing feed.
13. Leads. Show stage counts above a stale file warning.
14. Studio readiness. Show graphics memory and tool availability during an idle render queue.
15. Stage services. Show the selected service and matching text row with motion paused.
16. Stage work. Show a pair opening Review in private mode. Show the same pair redacted with navigation hidden in demo mode.
17. Studio gallery. Show a saved render next to the reset camera view.
18. Handoff. Show the current mission, owner and lane history for one track.
19. Specs. Show a selected task with its plan and completion count.
20. Tools. Show project skills alongside plugins, MCP availability and pending changes.
21. Architecture. Show the refreshed diagram from a Health row.
22. Inbox. Show an alert opening checks and history for one pending proposal.
23. Founder controls. Show a snoozed fixture and a separate confirmation that names the effect of approval.
24. Judge review. Show a proposed diff and two independent verdict slots.
25. Bridge request. Show a proposed prompt awaiting a decision.
26. Social draft. Show one failed check and a corrected proposal in Inbox.
27. Live board. Show an abstention and a human tie-break beside a clearly labelled demo.
28. Private graph. Show search opening a fixture note and its neighbors.
29. Shared chat. Show a context question, selected backend and session reset.
30. Tool trace. Show a tool result linking to a pending proposal.
31. Voice. Show listening, stopped and muted states with keyboard controls.
32. Image preview. Show one scene prompt and its generated result in the same form.

## Questions for the head chef

- Which repo should receive a fix when the service owner is outside the wheel allowlist?
- How old may a probe be before Health marks it stale?
- Which panes may appear on stream beyond the sanitized stage?
- Should appliance setup stay entirely with Swarm Command?
- Who records Josh's viewing date beside each Eyes result?
