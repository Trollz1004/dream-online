## This repo
Swarm Command is the control page and the wheel's request box on the Alienware. Its address and every node come from `ops/fleet/fleet-map.json`, a copy made in dream-online and never edited here.
- Guarded `/api/wheel/*` and state-changing `/api/*` routes require `FLEET_SHARED_TOKEN`, sent as `X-Fleet-Token` or `Authorization: Bearer`.
- When `FLEET_SHARED_TOKEN` is unset, `backend/server.py` serves the fleet nodes and the PC itself with no token and never returns 503. `/api/wheel/*` must come from the dashboard's own page (Origin, Referer or same-origin fetch). Any other device on the house network may view the dashboard but is refused every change and every wheel request. `backend/static_server.py` keeps its local-only mode.
- Paid direct execution routes are disabled. A request becomes a free ticket in the wheel's inbox for ANTIGRAVITY or dream-online.
- Check a change with `pytest` in `backend` and `npm test -- --watchAll=false` in `frontend`.
