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

## Later: the stream look and hand control (added Dec 11, 9:30 pm, plan only)

Josh asked on Dec 11 for three things on Mission OS's stream screen. They come after the order of work above, and nothing here is built until the head chef tickets it. The stream stays off air until AI-brought sales are proven (ruled Dec 9), so none of this is urgent.

1. **A moving background.** One full-screen WebGL2 fragment shader (domain-warped noise on a full-screen triangle, pixel ratio capped at 2) over the carbon-fibre ground. Its glow means something, as the house motion rule asks: cyan streaks brighten with the number of jobs the wheel is running, a red flare marks a failed job, and it rests calm when the kitchen is idle. Nothing purple. With reduced motion it holds one still frame. Owner: Codex, with a frame-time budget that the screenshot gate checks.
2. **A HUD in the spirit of an open-world MMO.** An avatar frame for Claudia, a hotbar, a job tracker and a small map of the PCs, built from the in-house shell's own parts in the calm, dark, see-through style of docs/gdd/09-interface-style.md. No art, icons or layout taken from any real game. Owner: Freebuff.
3. **Hand control.** MediaPipe hand tracking (Apache-2.0, its model file kept in the repo) runs inside the Mission OS page in Chrome, from a webcam on the studio PC. Pinch to grab and move a pane, swipe to cycle Claudia's outfits, push toward the camera to open a job's details. No camera picture leaves the page, nothing goes to a cloud service, and Josh grants Chrome the camera himself. The 21 hand points map into the scene through the shared package: Gemini owns that mapping, the raycasts against panes and the hand outline; Freebuff wires the gestures to the panes and outfits.

There is no separate Node bridge: tracking and Mission OS run in the same page, so gestures never cross the network. If the webcam ever sits on a different PC from Mission OS, a bridge comes back as its own ticket, behind the house token.
