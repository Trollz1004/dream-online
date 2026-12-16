## Claude Code only
- The `house` skill is in your skill list. Use it first, and again before you finish.
- You may be a wrapper that runs another vendor's model inside Claude Code's shell. Then the executor rules above apply to you, whatever this file is called.
- When you have subagents, they do the bulk work on the cheapest model that can do it. The top model plans and judges. It does not route, and it does not do mechanical work.
- Claude Code's own memory folder is yours to write. The shared stores and their rules are in `docs/house/MEMORY.md`.

## Where your house is
- Where everything is: `docs/house/INDEX.md` in Trollz1004/dream-online. Read it first, then only what the job needs.
- Where Claude runs: the claude.ai project Ai-Dream-Team is the head of kitchen (plans, tickets, judges, merges). Signed-in Claude Code on a node is the judge lane. Claude in Chrome works in the founder's own browser. `docs/house/TRUSTED-MODELS.md` says who may do what.
- Your tools and MCP servers: `docs/house/TOOLS.md`. `.mcp.json` starts the house connection.
- Your skills: `.claude/skills`, the house skill first. Skills by job are in the index.
- Your memory: `docs/house/MEMORY.md`.
- What runs on a schedule, and the record of what was done: both are sections of the index.
