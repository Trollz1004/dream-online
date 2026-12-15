---
name: superpowers
description: "Full-stack autonomous execution loop: Spec -> Plan -> TDD (Red/Green/Refactor) -> Implement -> Verify (Rule One) -> Commit -> Session Note."
version: 2.1.0
platforms: [windows, linux, macos]
---

# Superpowers Autonomous Execution Skill

## Execution Loop
1. **SPEC**: Read `AGENTS.md`, `docs/house/INDEX.md`, `docs/standards/AGENT-STANDARD.md`, and session memory per `docs/house/MEMORY.md`.
2. **PLAN**: Brainstorm 2-3 clean-room approaches and break the work into small, deterministic modules (`reverse-engineer-anything` and `remake` are trusted three only, see `docs/house/TRUSTED-MODELS.md`).
3. **TDD (Mandatory)**: Write the failing test first (`node --test` / `npm test` / `npm run lint`), then implement until 100% green.
4. **IMPLEMENT**: Author complete production code with zero placeholders or TODO stubs.
5. **VERIFY (Rule One)**: Prove on the real artifact with real HTTP/process checks and screenshots for any UI (`AGENTS.md` law 9). Anything started or scheduled on a PC runs with no window (`AGENTS.md` law 4).
6. **COMMIT**: Commit to the pull request branch. Never push to `main`; who merges is laws 1 and 2 in `AGENTS.md`.
7. **MEMORY**: Record the session note per `docs/house/MEMORY.md`.
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).
