# DreamForge: a studio for making worlds

Describe a place, see it in 3D by day and by night, save it, open it again and change it. That part works today. Characters, people, stories, cut scenes, regions and rooms are being built, and the page says so on each one.

## What the page shows

| People read | Inner name in the code | State |
| --- | --- | --- |
| Places | `world-seed` | Works. A visitor's line is built by plain rules; the admin's goes to Claude |
| Characters | `ip-jump` | Not hooked up yet |
| People | `roleplay` | Not hooked up yet |
| Stories | `scroll-world` | Not hooked up yet |
| Cut Scenes | `pov-video` | Not hooked up yet |
| Regions | `world-map` | Not hooked up yet |
| Rooms | `pixel-room` | Not hooked up yet |

The inner names are older and stay because other code uses them. Never show them to a visitor. The page and the studio panel inside the game both read the names and the honest labels from `DREAMFORGE_MODES` in `src/engine/combat/skill-vfx.ts`.

No prices, plans or visitor accounts exist. Do not add any to the page until Josh sets them.

## The front page: the forge

You type one line and strike. The place rises hot out of the ground, cools into a village by day, and a burning ring turns it into the same place after dark: old-world night or neon city.

- `index.html`, `forge.css`, `src/dreamforge/forge.ts`: the page.
- `src/dreamforge/view.ts`: the anvil, the heat, the ring and the 3D places. All of it is drawn in code.
- `src/dreamforge/rules-maker.ts`: turns a visitor's line into a place by plain rules. No AI, no sign-in, no network, no cost. It reads the country, the town plan and the things named. The page lists only the words that are really there in the finished place. When it knows none, it makes one of its showpieces and says so.
- `src/dreamforge/lands.ts`: the eight countries (heath, meadow, forest, snow, desert, shore, marsh, ash): colours, weather, trees and what people build. A place saved before these existed is heath.
- `src/dreamforge/figures.ts`: the people. The name decides face and build; the country decides clothes and tools.
- A place can have one `river`. It crosses the whole map, and a bridge is built wherever the road meets it. It is ice in snow and lava in ash.
- `src/dreamforge/shapes.ts`: our own buildings, boats, tents and neon city blocks, drawn from simple solids.
- `examples/keel-hollow`: a finished example that Claude wrote. Anyone can forge it.
- Calm motion stops the camera drift and shortens the show. It follows the computer's own reduced-motion setting until the visitor chooses.
- No purple. The one accent is coral, `#ff8a65`.

## Place Studio: the part that really builds

`place.html` turns a description into a place: one layout, dressed by day and by night, drawn in 3D with the game's CC0 props.

- `src/dreamforge/place.ts`: the place format, its checks, and the export to the game's scene format.
- `src/dreamforge/store.ts`: saved places and job files in `%USERPROFILE%\DreamForge`. Every change is a new version; nothing is overwritten.
- `src/dreamforge/picker.ts`: takes a job file and hands it to the Claude Code program installed on the PC. DreamForge holds no sign-in and no key. This is for the house only: a product for sale needs its own choice of AI here.
- `src/dreamforge/house-settings.ts`: whose world it is, its rules and which AI answers. A product for sale replaces this file.
- `src/dreamforge/view.ts`, `studio.ts`: the 3D view and the page.
- `dreamforge-studio.ts`: the local routes, admin only, wired in `vite.config.ts` (dev server only).
- Not hooked up yet: the game does not load these scene files, and hills are only in the place file. The other six parts say they are not hooked up yet.
- Example data: `tests/fixtures/dreamforge-place.json`.

## Notes for running it

- The lettering, Grenze Gotisch and IBM Plex Sans, comes from Google Fonts. Both use the open SIL licence, so a product for sale can carry its own copies. Without a connection the page falls back to fonts on the computer.
- Admin sign-in is checked by `dreamforge-admin.ts` against `%USERPROFILE%\.dreamforge\admin.env`, on this PC only.
- Calm motion is remembered in the browser.

## Where it came from

DreamForge's front page began in October 2026 as a rebuild of another company's site, neta.art, made with a page-copying tool. On 2026-12-31 that page was replaced: the layout, styling, words and drawings are now our own.

**What is left from then:** the older inner names in the code (`world-seed`, `ip-jump` and so on, and the look names in `skill-vfx.ts`). A visitor to this page never sees them. Rename them before DreamForge is sold.

**Taken out:** the seven pictures captured from that site, a share picture with no record of how it was made, and three small unused ones. They stay in the git history. Do not bring them back.

**Not ours, but free to use:** the 3D props and ground pictures in the Place Studio. Their licences are in `public/assets/third_party/LICENSES.md`.
