## This repo
Swarm Command is the control page and the wheel's request box on the Alienware. Its address and every node come from `ops/fleet/fleet-map.json`, read by `ops/fleet/fleet_map.py`. That file is a copy made in dream-online and never edited here.
- Guarded `/api/wheel/*` and state-changing `/api/*` routes require `FLEET_SHARED_TOKEN`, sent as `X-Fleet-Token` or `Authorization: Bearer`.
- The PCs it trusts with no token are the Alienware and the T5500, and no other. Every other PC in the fleet map, the studio PC included, uses the token. Adding a trusted PC is a security change that only Josh rules on.
- When `FLEET_SHARED_TOKEN` is unset, `backend/server.py` serves those two PCs and the PC itself with no token and never returns 503. `/api/wheel/*` must come from the dashboard's own page (Origin, Referer or same-origin fetch). Any other device on the house network may view the dashboard but is refused every change and every wheel request. `backend/static_server.py` keeps its local-only mode.
- Paid direct execution routes are disabled. A request becomes a free ticket in the wheel's inbox for ANTIGRAVITY or dream-online.
- Check a change with `pytest` in `backend` and `npm test -- --watchAll=false` in `frontend`. `backend/tests/fixtures/house-sync.sha256` records the hash of every agent file: a hand edit to one fails the backend tests.
