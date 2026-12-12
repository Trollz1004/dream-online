# DREAM ONLINE Local Prototype State

Last verified: 2026-12-02.

DREAM ONLINE aims to become an MMO. The current game is a single-player first slice built on the in-house DREAM Engine and editor. Multiplayer, a world server, accounts, and persistence are not yet part of the game.

The engine is in `src/engine/`, the editor and interface are in `src/ui/`, and the Sunken Bastion slice is in the repository. Live NPC Lab and DreamOps Bridge are separate experimental services, not a world server for the game. The earlier Godot reference slice is not in the current tree. See [the engine decision](docs/tech/engine-decision-2026-09-30-own-engine.md).

On 2026-12-02, after `npm ci --ignore-scripts`, the root `npm test` run reported 298 tests passed, 0 failed and 0 skipped. `npm run build` succeeded, transforming 1,759 modules; Vite warned that a minified chunk exceeded 500 kB. Counts describe that run, not a permanent test floor.

Use `npm run dev` to start the application, `npm test` for the root suite, and `npm run build` for the browser build.
