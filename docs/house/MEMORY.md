# MEMORY: every memory store, who can reach it, and the one place you write

Last checked 2026-12-14. A line marked "(not verified 2026-12-14)" was not seen in that day's inventory.

## The rule

Memory belongs to whoever wrote it (ruled by Josh, 2026-12-14). No agent edits, moves, archives or deletes any AI's memory, notes or logs, good or bad, anywhere. Each agent adds its own notes in its own place. Instruction files are not memory: a stale one may be replaced, and the old copy is archived with a record.

## The stores

- Josh's preferences box and the claude.ai project Ai-Dream-Team. Holds the laws, rulings, corrections, findings and session states. Only the claude.ai head chef reads and writes these. A session on a PC sees them only when Josh pastes them or its ticket carries them. State: live.
- The drop box folder claude-to-claude on OneDrive, at %USERPROFILE%\OneDrive\claude-to-claude. Holds LOG.md (one line per session, append only), session-logs, STATUS files and images. Readable on the Alienware and the studio PC, which share one OneDrive account. The T5500's OneDrive is a different account, so its folder with the same name is not this one. Every agent on a PC may append; nobody rewrites. State: current on the Alienware and studio PC.
- Each PC's Obsidian vault. The Alienware vault is named Alienware and holds about 1,000 notes. Its REST API answers on its own PC only. Agents write notes under their own agent's folder in their node's vault. The vaults are not read by other PCs. State: Alienware verified; the other two not verified 2026-12-14.
- The shared ai-memory server on the T5500. Holds notes pushed by agents that are wired to it. It speaks MCP at its /mcp path and does not answer plain web requests. State: wired only into Antigravity on the Alienware.
- The house MCP's local memory file, %USERPROFILE%\antigravity\.fable-kitchen\memory\kit-memory.jsonl on the Alienware. Holds the notes that `memory_add` saves, and `memory_search` reads it. The kit asks ai-memory with a plain web request, which that server does not answer, so the repo's `.mcp.json` switches that call off. Shared memory through the kit does not work yet.
- Claude Code's own per-project memory, under %USERPROFILE%\.claude\projects on each PC. It belongs to the Claude Code session that writes it, and that session may write there. No other agent reads it to copy from it, and nobody else edits it.
- Hermes's memories, under %LOCALAPPDATA%\hermes on the T5500, beside its SOUL.md. They are Hermes's own space.
- Supermemory on the T5500. A third-party cloud store wired as a Claude Code MCP server there. Its status waits for Josh's word, so write nothing new to it.
- The judge lane's local recall store, described in `ops/judge-memory/README.md`: a SQLite file under %LOCALAPPDATA%\dream-judge-memory on the node where the signed-in Claude Code judge lane runs. Never in git and never in the drop box. State: not verified 2026-12-14.
- The wheel's records in the kitchen, %USERPROFILE%\antigravity\.fable-kitchen on the Alienware: inbox tickets and results, orders, logs, the code map and the roster. Written by the wheel and its lanes. The head chef reads them.
- Git history and pull request verdicts. The permanent record of what changed and why. Public, so nothing private goes in.

## Where to write what

- A ruling Josh gives: put his words in the pull request or the ticket report, so the head chef can record it in the project. Do not record it anywhere else as a ruling.
- What your session did: write it in your own agent's note on your PC, and add one line to LOG.md in the drop box. A session that can reach neither, such as a cloud session, puts it in its pull request or ticket report.
- A reusable fact about the code or the house that holds no secret: its home will be the house MCP's `memory_add`. That tool is off for now, because the repo's `.mcp.json` runs the house MCP read-only. Until it is switched on, put such a fact in your session note.
- A lesson for the lanes: `docs/house/LESSONS.md` is its home. Change it by pull request, one numbered item, in the file's plain style.
- A fact that already lives in a house doc or in `ops/fleet/fleet-map.json`: do not write it again. Link to it.

## Never write

- Secrets, tokens, keys or env values. Name the variable, never its value.
- Real user folder names. Write %USERPROFILE% or %LOCALAPPDATA%.
- Anything from the founder-only vault.
- Anything from the adult-content lane.
- Customers' personal data.

## Session start

1. Read `docs/house/INDEX.md`.
2. Read the newest STATUS file and the last lines of LOG.md in the drop box, and the newest file in its session-logs folder, when you can reach them.
3. Read your own previous note on your PC, if you keep one.
4. Fetch and pull main before you trust any clone.

## Session end

1. Write your session note in your own place: what was done, what was verified, what was blocked, what comes next, which files.
2. Append one line to LOG.md in the drop box, in this form:
   `- YYYY-MM-DD HH:MM ET | node | lane (model) | what happened`
3. Put any ruling Josh gave in the pull request or ticket report.
4. Touch no one else's note.

## Known gaps, 2026-12-14

- Shared memory through the kit does not work: the kit calls ai-memory in a way that server does not answer, so `.mcp.json` switches the call off.
- ai-memory is wired into one harness only.
- The T5500's claude-to-claude folder is not the shared drop box, and older files may assume it is.
- Supermemory holds an unknown set of notes and waits for Josh's word.
- The kit's `memory_add` is off in this repo until the house MCP is switched on.
- The Alienware's session-end hook for Claude Code runs a note script from a stale clone.
- Older files in `docs/standards/backups-full-context` describe memory tiers that no longer match this page; the old copies stay as history.
- The agent files replaced on 2026-12-14 told Claude and Gemini to keep a note per PC in the Obsidian vault, named for the agent. Any such note stays where it is and belongs to the agent that wrote it.
