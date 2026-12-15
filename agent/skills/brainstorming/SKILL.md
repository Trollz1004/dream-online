---
name: brainstorming
description: "Structured multi-angle design exploration before implementation. Compares clean-room approaches, zero-TOS-risk compliance, and accessibility before writing code."
version: 2.1.0
platforms: [windows, linux, macos]
---

# Brainstorming & Clean-Room Architecture Skill

## Protocol
1. **Restate Goal & Lens Check**: Frame who the real human viewer is (Rule One), and evaluate person, technical, WCAG AAA accessibility, and zero-vendor-lock-in lenses.
2. **Compare 2-3 Clean-Room Approaches**:
   - Author 100% in-house clean-room implementations with zero third-party runtime lock-in.
   - Study tools `reverse-engineer-anything` (REA) and `remake` are trusted three only, see `docs/house/TRUSTED-MODELS.md`.
3. **Select & Plan**: Pick the simplest deterministic design that requires zero marginal spend and passes TDD.
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).
