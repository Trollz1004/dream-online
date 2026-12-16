---
name: supabase
description: "Supabase pgvector and SQL checkpoint layer for CRM telemetry; see docs/house/MEMORY.md for session memory."
version: 2.1.0
platforms: [windows, linux, macos]
---

# Supabase pgvector & SQL Checkpoint Skill

## Protocol
- Session memory rules and active stores live in `docs/house/MEMORY.md`.
- For application and CRM SQL or pgvector queries, keep secrets named only in environment variables (`AGENTS.md` law 3) and verify against real responses (`AGENTS.md` law 9).
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).
