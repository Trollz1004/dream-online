# Dreamforge — AI World Builder

A studio that turns one idea into a living world. 100% AI-built, built with Google Gemini.
100% ToS-compliant rebuild of a world-builder site (neta.art -> Dreamforge), all 131 content
slots de-branded and re-authored. SFW.

## The functions — 7 ways to start a world

1. **World Seed** — one sentence -> a map, characters, lore, factions, and a magic system with rules.
2. **IP Jump** — start from a world you already love (fandom-safe).
3. **World Map** — name a place -> a map that grows rivers, mountains, borders, and trade routes.
4. **POV Video** — a single shot -> the rest of the scene unfolds.
5. **Roleplay** — pick a character, chat, and the conversation becomes a story.
6. **Pixel Room** — build a pixel home.
7. **Scroll World** — describe a place -> one continuously scrolling journey.

## Skills — 13, per-mode preloaded, admin unlocks all

Map & Geography, Character Creation, Dialogue Engine, Combat System, Magic System,
Factions & Politics, Lore & History, Weather & Ecology, Music & Ambience,
Camera & Cinematics, Economy & Trade, Lighting & Atmosphere, World Events.

Each mode pre-selects its own skill subset (World Seed = 6, Roleplay = 3, POV Video = 4, etc.).
Admin login (checked by `dreamforge-admin.ts` against `%USERPROFILE%\.dreamforge\admin.env`, this PC only) unlocks all 13 with no limits. Non-admin sees only
the mode's skills with a paid-plan lock note — the paywall structure is ready for a shipped build.

## Place Studio: the part that really builds

`place.html` turns a description into a place: one layout, dressed by day and by night, drawn in 3D with the game's CC0 props.

- `src/dreamforge/place.ts`: the place format, its checks, and the export to the game's scene format.
- `src/dreamforge/store.ts`: saved places and job files in `%USERPROFILE%\DreamForge`. Every change is a new version; nothing is overwritten.
- `src/dreamforge/picker.ts`: takes a job file and hands it to the Claude Code program installed on the PC. DreamForge holds no sign-in and no key. This is for the house only: a product for sale needs its own choice of AI here.
- `src/dreamforge/house-settings.ts`: whose world it is, its rules and which AI answers. A product for sale replaces this file.
- `src/dreamforge/view.ts`, `studio.ts`: the 3D view and the page.
- `dreamforge-studio.ts`: the local routes, admin only, wired in `vite.config.ts` (dev server only).
- Not hooked up yet: the game does not load these scene files, and hills are only in the place file. The other six modes say they are not hooked up yet.
- The page draws its own simple line art in code and loads no picture files, so a fresh copy looks the same as ours.
- Not for sale as it stands: the layout, wording and mode names of `index.html` follow another site and have to be replaced.
- Never use the seven pictures in `assets/`: they were captured from that site. The page no longer loads them. `brand/og.png` has no record of how it was made, so leave it out too. `brand/logo.svg` and `brand/favicon.svg` are plain shapes written as code.
- Example data: `tests/fixtures/dreamforge-place.json`.

## Art styles — 43

Same world, 43 looks (aged-paper-painting, american-comics, pixel-art, watercolor-sketch, ...).
See `index.html` `STYLES` array for the full list.

## UX

- Dark mode toggle (localStorage-persisted).
- Genie-style scroll-zoom hero (scales 1x -> 1.7x while fading as you scroll) + shrinking header.
- 7-mode carousel, 43-style grid, generate flow, dismissible banner.

## Where it plugs into game dev

- **World Seed** -> procedural worldgen seed (terrain + lore + faction generator).
- **Skills: Magic System / Combat System / Economy** -> rule & mechanic definitions to feed the
  DREAM-Engine (zero Unreal, Godot is retired) and its three visual states
  (MODERN_3D_DAYDREAM / NIGHTMARE_CRISIS / RETRO_16BIT_CIRCLES).
- **Roleplay / Dialogue Engine** -> NPC dialogue systems for the Live NPC Lab.
- **World Map** -> overworld + trade-route generation.
- **43 styles** -> art-direction presets for textures, skyboxes, and thumbnails (ComfyUI offload).

## Where it plugs into YouTube automation

- World-art generation for Shorts thumbnails / B-roll.
- World Seed -> one-line hook material for a <=59s Short (one sentence -> a story).
- Style presets -> consistent channel art across the DREAM Online channels.

## Notes for running it

- `index.html` is the self-contained app (all logic: MODES, ALL_SKILLS, MODE_SKILLS, STYLES,
  generate flow, dark mode, admin, scroll-zoom).
- Mode art is drawn in code (`ART` in `index.html`).
- The 43 styles are listed by name. They have no thumbnails.

## Original source

Rebuilt with the remake engine from: `%USERPROFILE%\remakes\neta-art-world-new`
(desktop visual score 81.69% before de-branding; de-branding intentionally diverged from the
original for ToS compliance). Content swap board: `remake/content.json` (131 slots, 100% re-authored).
