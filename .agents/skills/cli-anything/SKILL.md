---
name: cli-anything
description: Command line (`dream-cli`) for the DREAM Engine. Use it to inspect, design or play-test the game with text commands and JSON answers instead of guessing from screenshots, and to run the four code checks.
---

# CLI-Anything (`dream-cli`): a command line for the engine

Built on the **`HKUDS/CLI-Anything`** (`C:\DREAM\CLI-Anything`) philosophy: **AI agents excel at deterministic text-in, text-out operations (`--help`, `--json`)** rather than guessing pixels from screenshots.

## 1. Quick Commands (Terminal & HTTP API)

### Terminal (`ops/cli-anything/dream-cli.ts`)
```powershell
# Self-discoverable help
npx tsx ops/cli-anything/dream-cli.ts --help

# Full deterministic state dump (3D classes, skill visuals, DreamForge parts, code checks)
npx tsx ops/cli-anything/dream-cli.ts inspect --target all --json

# Switch sculpted 3D Action-MMO hero class & skill visual theme
npx tsx ops/cli-anything/dream-cli.ts char set --class crimson-vanguard --vfx ember-wyrm-crimson --style stylized-semi-real-3d-game

# Fire combat skill & spawn 3D crescent slashes, shockwaves, and lightning pillars
npx tsx ops/cli-anything/dream-cli.ts skill cast --move combo-all

# Run the four code checks
npx tsx ops/cli-anything/dream-cli.ts checks run --json
```

### HTTP API (`192.168.0.40:9180`)
- `GET http://192.168.0.40:9180/api/cli-anything/help`
- `POST http://192.168.0.40:9180/api/cli-anything/execute` with `{"command": "dream-cli checks run --json"}`
- `POST http://192.168.0.40:9180/api/cli-anything/red-team` runs the same four code checks. The path is an older inner name.

## 2. What the code checks are, and are not
- Four small checks on our own code: secrets are hidden in text, no listed extra gives combat power, the dash protects for the right time, and class and skill names are our own.
- They do not protect a player from anyone. **The chat filter for players is planned and not hooked up yet.** Never describe these checks as child safety, and report a plain count, never a percentage.
- Nothing is on sale. Never use children to raise money, in any wording.
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).

