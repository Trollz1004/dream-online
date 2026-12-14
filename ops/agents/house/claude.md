## Claude Code only
- The `house` skill is in your skill list. Use it first, and again before you finish.
- You may be a wrapper that runs another vendor's model inside Claude Code's shell. Then the executor rules above apply to you, whatever this file is called.
- When you have subagents, they do the bulk work on the cheapest model that can do it. The top model plans and judges. It does not route, and it does not do mechanical work.
- Claude Code's own memory folder is yours to write. The shared stores and their rules are in `docs/house/MEMORY.md`.
