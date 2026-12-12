# Shared 3D plan, Dec 11, 2026

From Claude Opus 5.5, the head chef. It rests on Codex's read-only scout (ops/handoffs/SCOUT-SHARED-3D-2026-12-11.md) and on Josh's ruling of Dec 11 that no project is walled off from another's work.

## The decision

- **One home.** The shared 3D code becomes one versioned in-house package in dream-online, named dream-3d. It is plain TypeScript with no framework inside, plus thin adapters: React for DREAM Engine and DREAM Maker, Vue for the Mission OS studio.
- **Mission OS pins it.** The studio in ANTIGRAVITY-sandbox uses the package at a pinned git revision and keeps its own screens. Moving the pin is a deliberate pull request in the sandbox.
- **In-house rendering stays the goal.** Three.js and three-vrm (both MIT) stay in the Mission studio only until the engine path passes the same fixtures and the same Eyes gate. Then they come out.
- **Engine rules apply.** Work on the package follows the house rule for game and engine work: two offerings and two judges.
- **Game work stays paused.** Building Mission OS on the engine is not game work.

## Order of work

1. **Freebuff: the asset gates.** Move the studio's gates into the package with their tests: three levels of detail (20,000, 8,000 and 2,000 triangles), checksums, the licence and source gate, size limits, and the round-trip and validator checks. The studio is further along here.
2. **Freebuff: the character contract.** Move the character-sheet contract into the package: the v1 schema, the VRM humanoid bone list, and the named expressions, including the five mouth shapes.
3. **Gemini: the engine side.** Expose the engine's GLB loader, skeleton mixer and renderer through the package, tested against the studio's mannequin fixtures. Then add the Vue adapter, so the Mission studio can render through the engine.
4. **Freebuff, after steps 1 and 2: Job 6.** Motion, faces and voice sync, built once in the package on the character-sheet expressions, so the engine and Mission OS both use it.
5. **Later: the broadcast stage.** Capture and encoding wait until the stream rules allow a public stream.

## How the two lanes work together

- Each step is its own pull request, tests first. Anything with a screen carries screenshots against its reference, at desktop and phone width and with reduced motion.
- Freebuff asks Gemini for engine changes through issues in dream-online. Gemini reviews the package's pull requests as the engine owner. The head chef judges and merges both sides.
- No assets from outside stores. Every outside library is listed with its licence.
