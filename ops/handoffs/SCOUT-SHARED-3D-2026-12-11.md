# Shared 3D scout — 2026-12-11

Scope: read-only source scout. DREAM Online main was fetched at `b21ecde`; Mission OS sandbox main was cloned at `15480950610b7ad748ba84acaaa590ba46493a42`. The latter is a separate read-only checkout. Findings below concern those snapshots, not deployed behavior.

## DREAM Online

- Renderer and scene: `src/engine/renderer/engine-renderer.ts`, `webgpu-renderer.ts`, `webgl2-renderer.ts`, `pbr-energy.ts`, `types.ts`, `src/engine/scene/{camera,mesh,node}.ts`, and `src/engine/engine.ts` implement the engine's own render paths, scene and camera. `src/engine/island/` contains a separate procedural island renderer and fallback. `tests/glb-skinning-pbr.test.ts`, `tests/render-profile.test.ts`, `tests/island-scene.test.ts`, `tests/scene-format.test.ts` and `tests/math.test.ts` cover portions; renderer parity assertions are not a visual GPU test. These core paths use browser WebGPU/WebGL APIs and in-house code; `src/engine/characters/hero-and-boss-builder.ts` uses Three.js (MIT) for procedural figures.
- Models and movement: `src/engine/assets/glb-loader.ts` parses GLB 2.0 meshes, materials, skins and clips; `src/engine/animation/skeleton-mixer.ts` supplies joint palettes, four-weight skinning and clip blending. `tests/glb-skinning-pbr.test.ts` exercises a real generated fixture, mixer and PBR math. These files do not import an outside model-loading library. This is not evidence of complete glTF extension support.
- Character creator and faces: `src/ui/CharacterCreatorModal.tsx` and `src/ui/characterCreatorConfig.ts` hold controls, appearance settings and a VRM 0.x/1.0 metadata and licence check; `tests/character-creator.test.ts` tests the configuration. Accepting metadata is not evidence that the creator renders an imported VRM. React is MIT. Face presets exist, but a driven morph-target or lip-sync pipeline was not found in the scoped source search.
- Asset pipeline: `ops/blender/generate-test-rigged-humanoid-not-game-art.py` generates a rigged walk fixture. `tests/glb-skinning-pbr.test.ts` checks its contents. Blender's `bpy` and bundled glTF exporter are Blender components (GPL-2.0-or-later); no comparable three-LOD/size gate was found in this scope.
- Stream stage: no dedicated 3D broadcast stage or capture/encoding path was found in the searched `src` and `tests` tree. `src/ui/AaaVisualWorldCanvas.tsx` hosts the engine canvas; it is not evidence of a streaming pipeline. No dedicated stream-stage test found.

## Mission OS sandbox

- Renderer, scene and camera: `services/mission-control/src/studio/StudioStage.vue` creates a Three.js WebGL renderer, scene and perspective camera and mounts a character; `services/mission-control/src/tabs/StudioTab.vue` hosts the studio. `services/mission-control/src/components/ClaudiaAvatar.vue` separately builds a procedural avatar and stage. Three.js 0.187.0 and Vue 3.5.46 are MIT. No dedicated renderer or camera test was found; the repository includes visual proof under `docs/proof/2026-12-09-character-sheets/`, which is historical rather than a fresh runtime test.
- Loading and rig: `services/mission-control/src/studio/load-character.ts` uses Three.js GLTFLoader and `@pixiv/three-vrm` 3.6.1 (MIT), audits bones, weights, materials, morphs and geometry, and `resource-policy.ts` limits external resources. `scripts/studio-resource-policy.test.mjs` checks that policy. `StudioStage.vue` mounts the result; inspecting code did not establish animation clip playback or VRM expression driving there.
- Faces and character file: `services/mission-control/src/characters/claudia.character.json`, `character-sheet.v1.schema.json`, `vrm-humanoid-bones.json` and `sheet.ts` define a versioned character, outfit, bones and named expressions, including mouth shapes. `sheet.test.ts` and `scripts/verify-character-sheets.test.mjs` check sheet and asset rules. The procedural avatar blinks by scaling eyes; declared mouth shapes and talk animation are not proof of working lip sync. The generated mannequin has `blink`, `happy` and `aa` morphs. No character-creator UI was identified in this scope.
- Asset pipeline: `tools/blender/{build_mannequin,check_rig,render_mannequin}.py` build, check and render three mannequin LODs; `assets/studio/mannequin/manifest.json` records asset facts. `scripts/lib/studio-glb.mjs`, `verify-studio-glb.mjs` and `round-trip-glb.mjs` check source/licence, hashes, geometry, skins and validator results. LOD ceilings are 20,000/8,000/2,000 triangles and each asset is limited to 5 MiB. `scripts/studio-glb.test.mjs` tests gates and round-trip summaries. Blender is GPL-2.0-or-later; `@gltf-transform/core` and `@gltf-transform/functions` 4.5.1 are MIT; `gltf-validator` 2.0.0-dev.3.10 is Apache-2.0. The scripts import core and validator directly; functions is a declared pipeline dependency. Licence identifiers come from local lockfiles; Blender licence should be verified against the installed distribution before redistribution.
- Stream stage: `ClaudiaAvatar.vue` presents a procedural stage and `claudia.character.json` labels the role stream operator. The inspected studio is a preview/mount stage; no capture, broadcast encoding, speech-driven mouth or dedicated stream-stage test was established by this scout.

## Overlap and direction

- Rendering and camera: DREAM is further along as an in-house engine because it has both WebGPU and WebGL2 implementations; Mission's Three.js preview is the more direct studio integration. Neither claim establishes production visual parity.
- GLB and skeletal animation: DREAM is further along in its own runtime for clip blending and skinning; Mission is further along for VRM-specific loading and resource auditing through outside libraries. The two paths are not drop-in compatible.
- Faces and character description: Mission is further along in named expression contracts and validated mannequin morphs; neither inspected path proves live speech-driven mouth animation. DREAM is further along in interactive appearance controls.
- Asset pipeline: Mission is further along: its reproducible LODs, checksums, licence/source gate, size and triangle limits and round-trip checks go beyond DREAM's test-fixture generator.
- Stage: Mission has a dedicated preview and procedural stage. Neither inspected codebase establishes a complete broadcast stage.

Put the shared in-house runtime and format contracts in a versioned package inside `dream-online`, with a framework-neutral API and adapters for React and Vue. Mission OS consumes a pinned Git commit/package revision and keeps its studio UI. First port the asset gates and character-sheet contract, then bring over features only with fixture-based compatibility tests; replace any Three.js-specific runtime dependency with in-house equivalents before claiming one engine. This is a proposal, not a completed integration. Keep Blender and validator tooling as development tools; no hosted scene service or outside engine is the shared runtime.

- Package in DREAM: one authoritative implementation and explicit version updates; costs package build/versioning, API ownership, cross-repo CI and deliberate upgrades in Mission.
- Git subtree: source is present and builds offline; costs manual subtree pulls, conflict resolution, provenance and a check that both copies match a chosen upstream revision.
- Copied folder plus check: easiest initial setup; costs duplicated ownership and a required CI hash/revision check in both repositories, plus coordinated fixes and conflict handling. It risks silent drift when the check is bypassed. The package is preferred because its pinned interface makes updates explicit without making two source copies authoritative.

## Alienware development checkout

The specified checkout reports branch `ai/smoke/2026-11-04-codex` and commit `aeeee134b2bf35374b9eedab85e8797044013419` (`smoke: lane check 2026-11-04 codex`). This is Git state, not a process inspection; the server was not touched. The following names are from `git status --short --untracked-files=all`. For each, the working-file bytes do not equal the corresponding file on fetched DREAM main, or main has no file at that path. This byte comparison does not prove whether an equivalent change was independently incorporated on main, especially where line endings or other edits differ. No environment-file contents were read.
- `Sabretooth/gemini-to-gemini.md` — not byte-identical to main or absent there; equivalent change not determined.
- `Sabretooth/hermes-to-hermes.md` — not byte-identical to main or absent there; equivalent change not determined.
- `apps/hermes-leadgen/data/circular-hooks-loop.json` — not byte-identical to main or absent there; equivalent change not determined.
- `apps/hermes-leadgen/data/harvey-leads.json` — not byte-identical to main or absent there; equivalent change not determined.
- `memory/obsidian-vault/Alienware/claude-to-claude.md` — not byte-identical to main or absent there; equivalent change not determined.
- `memory/obsidian-vault/Alienware/gemini-to-gemini.md` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/node/alienware-health.Tests.ps1` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/node/alienware-health.ps1` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/node/boot-sabretooth-services.ps1` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/t5500/Bootstrap-T5500.Tests.ps1` — not byte-identical to main or absent there; equivalent change not determined.
- `src/ui/AaaVisualWorldCanvas.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/ui/UnifiedAntigravityWorkspaceShell.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `tests/gemini-lane-off.test.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/node/.fable-host-bridge/requests-stale-judge/req_1793701388521_c7n7q1.json` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/node/.fable-host-bridge/status.json` — not byte-identical to main or absent there; equivalent change not determined.
- `ops/node/security/founder-vault-hashes.json` — not byte-identical to main or absent there; equivalent change not determined.
- `scripts/founder-vault-hash.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/engine/safety/founder-vault-guard.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/DashboardShell.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/Dock.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/ModelSwitcher.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/ShellDemo.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/Sidebar.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/icons.tsx` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/index.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/keyboard.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/styles.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/tokens.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/types.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `src/shell/workspaceConfig.ts` — not byte-identical to main or absent there; equivalent change not determined.
- `tests/founder-vault-leak-guard.test.ts` — not byte-identical to main or absent there; equivalent change not determined.

`git diff --stat` named these tracked files: `Sabretooth/gemini-to-gemini.md`, `Sabretooth/hermes-to-hermes.md`, `apps/hermes-leadgen/data/circular-hooks-loop.json`, `apps/hermes-leadgen/data/harvey-leads.json`, `memory/obsidian-vault/Alienware/claude-to-claude.md`, `memory/obsidian-vault/Alienware/gemini-to-gemini.md`, `src/ui/AaaVisualWorldCanvas.tsx`, and `src/ui/UnifiedAntigravityWorkspaceShell.tsx`. Status also reported other modifications; status and diff can differ with index and worktree state. This scout does not inspect vault contents or infer that differing bytes prove a different semantic change.

## Verification and limits

The focused DREAM test command could not start because `tsx` was not installed in this checkout. The sandbox `node --test scripts/studio-glb.test.mjs scripts/studio-resource-policy.test.mjs` run passed five resource-policy cases but the GLB suite could not start because `@gltf-transform/core` was absent. No dependency installation or live-server test was performed. The inventory and library list cover the identified direct 3D paths and declared pipeline tools, not an exhaustive transitive dependency licence audit. Library versions/licences are from the checked-in lockfiles. The full semantic comparison of every dirty server file against main and a fresh visual/runtime validation remain open.
