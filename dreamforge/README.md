# DreamForge: a studio for making worlds

Describe a place, see it in 3D by day and by night, save it, open it again and change it. That part works today. Characters, people, stories, cut scenes, regions and rooms are being built, and the page says so on each one.

## What the page shows

| People read | Inner name in the code | State |
| --- | --- | --- |
| Places | `world-seed` | Works, for the admin |
| Characters | `ip-jump` | Not hooked up yet |
| People | `roleplay` | Not hooked up yet |
| Stories | `scroll-world` | Not hooked up yet |
| Cut Scenes | `pov-video` | Not hooked up yet |
| Regions | `world-map` | Not hooked up yet |
| Rooms | `pixel-room` | Not hooked up yet |

The inner names are older and stay because other code uses them. Never show them to a visitor. The same goes for the 13 focus choices (`ALL_SKILLS`) and the 43 looks (`STYLE_LABELS`): each has an inner name and the words people read. The builder does not read either of them yet.

The studio panel inside the game reads the same names from `src/engine/combat/skill-vfx.ts`. A test keeps the two the same.

No prices, plans or visitor accounts exist. Do not add any to the page until Josh sets them.

## Place Studio: the part that really builds

`place.html` turns a description into a place: one layout, dressed by day and by night, drawn in 3D with the game's CC0 props.

- `src/dreamforge/place.ts`: the place format, its checks, and the export to the game's scene format.
- `src/dreamforge/store.ts`: saved places and job files in `%USERPROFILE%\DreamForge`. Every change is a new version; nothing is overwritten.
- `src/dreamforge/picker.ts`: takes a job file and hands it to the Claude Code program installed on the PC. DreamForge holds no sign-in and no key. This is for the house only: a product for sale needs its own choice of AI here.
- `src/dreamforge/house-settings.ts`: whose world it is, its rules and which AI answers. A product for sale replaces this file.
- `src/dreamforge/view.ts`, `studio.ts`: the 3D view and the page.
- `dreamforge-studio.ts`: the local routes, admin only, wired in `vite.config.ts` (dev server only).
- Not hooked up yet: the game does not load these scene files, and hills are only in the place file. The other six parts say they are not hooked up yet.
- The page draws its own simple line art in code and loads no picture files, so a fresh copy looks the same as ours.
- **Not for sale as it stands: the layout of `index.html` still follows another site and has to be replaced.** The words and the drawings are our own.
- Example data: `tests/fixtures/dreamforge-place.json`.

## Notes for running it

- `index.html` is one file: words, drawings (`ART`) and behaviour. It loads no pictures and no outside files.
- Admin sign-in is checked by `dreamforge-admin.ts` against `%USERPROFILE%\.dreamforge\admin.env`, on this PC only.
- Dark mode is remembered in the browser.

## What is ours, and what is not yet

DreamForge's front page began in October 2026 as a rebuild of another company's site, neta.art, made with a page-copying tool. Earlier versions of this file called it fully re-authored. That was not true.

**Ours now:** the words, names, examples and drawings on the page, and the whole Place Studio (`place.html`, `src/dreamforge/`, `dreamforge-admin.ts`, `dreamforge-studio.ts`).

**Still follows the other site:** the layout of `index.html`, which means the headline with a coloured tag, the row of sliding cards, the box under them, the grid of parts and the way they move. Some of its styling came with it. The older inner names in the code also began there. The layout has to be replaced before DreamForge is sold.

**Taken out:** the seven pictures captured from that site, a share picture with no record of how it was made, and three small unused ones. They stay in the git history. Do not bring them back.

**Not ours, but free to use:** the 3D props and ground pictures in the Place Studio. Their licences are in `public/assets/third_party/LICENSES.md`.
