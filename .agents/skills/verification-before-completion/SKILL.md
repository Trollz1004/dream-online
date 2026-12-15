---
name: verification-before-completion
description: "Rule One verification: done means the real human user would accept it after checking the real file, endpoint, or screen. Requires full test pass, live verification, and real screenshots for any UI."
version: 2.1.0
platforms: [windows, linux, macos]
---

# Verification Before Completion — Rule One

## Before Calling Anything Done, Working, Fixed, or Verified
1. **State the Human Viewer**: Say who the person is (for example, Founder Joshua Coleman reading on his screen, or a customer on `onlinerecycle.net` or `youandinotai.com`).
2. **Run Real Test Suites & Live Probes**: Run `npm run lint` and `npm test`, and check the real file, process, or HTTP endpoint using LAN addresses from `ops/fleet/fleet-map.json` (`AGENTS.md` law 9).
3. **Clean-Room Ownership**: Verify all code, copy, and assets are our own work with zero source-site residue (`reverse-engineer-anything` and `remake` are trusted three only, see `docs/house/TRUSTED-MODELS.md`).
4. **Capture & Check Real Screenshots**: For any screen or UI, capture the picture beside its reference and run the Eyes gate (`docs/house/HOUSE-MOTION-RULE.md`), then commit to the pull request branch (who merges is laws 1 and 2 in `AGENTS.md`).
- House rules: `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/THE-HOUSE.md` and `docs/house/PAYMENT-ACCOUNTS-RULE.md`. Read before any design, site, dashboard or header job. Pointers only; do not restate rules here.
- Current beats existing: fetch and pull main first; origin main wins over clone, cache, journal and definition file; a clone that cannot fast-forward stops and reports (`ops/handoffs/FABLE-HANDOFFS-2026-11-06.md` section 0).
