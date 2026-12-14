# House Spine

Canonical pointer index for the House. Read the linked file before acting; do not copy rule text here.

## Doctrine
- [The House](docs/house/THE-HOUSE.md) — seats, node overview, standing rules, and tribute
- [Address Doctrine](docs/house/ADDRESS-DOCTRINE.md) — LAN IPv4 rule, guarded ports, and local binds
- [Nodes](docs/house/NODES.md) — Alienware workshop, T5500 production, STUDIO-4070TI Mission OS, and boundaries
- [Pipeline](docs/house/PIPELINE.md) — brainstorm, routing, dual build, upgrades, and merge
- [Trusted Models](docs/house/TRUSTED-MODELS.md) — model families, tool gates, and official browsers

## Locked Rules & Fleet Facts
- [House Motion Rule](docs/house/HOUSE-MOTION-RULE.md) — public surface motion and Eyes standard
- [Payment Accounts Rule](docs/house/PAYMENT-ACCOUNTS-RULE.md) — merchant accounts and pricing
- [Fleet Map](ops/fleet/fleet-map.json) — single source of nodes, repos, harnesses, and ports

## Stage E2–E4 Tooling
- `ops/agents/house-sync.mjs` — render and check the root agent files and the house skill from `ops/agents/house`
- `ops/agents/render-agent-files.ps1` — stamp the older pointer block into skill files and node agent files; skips house-sync files
- `ops/agents/check-agent-drift.ps1` — detect drift of that older block
- `ops/agents/env-names-check.ps1` — check required env variable names only
- `env.required.json` — required environment variable name manifest
