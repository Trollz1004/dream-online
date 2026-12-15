---
name: openviking
description: "Hierarchical L0/L1/L2 context indexing format (viking://dream/...); see docs/house/MEMORY.md for active memory stores."
version: 2.1.0
platforms: [windows, linux, macos]
---

# OpenViking L0/L1/L2 Context Indexing Skill

## Protocol
- Format structured checkpoints with `vikingUri` (`viking://dream/<scope>/<slug>`), `l0Abstract` (one-sentence summary), `l1Overview` (metadata and verification), and `l2Markdown` (full Markdown note).
- Memory stores, reachability, and where to write are defined in `docs/house/MEMORY.md`.
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).
