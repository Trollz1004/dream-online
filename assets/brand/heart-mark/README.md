# The heart mark: files

The rules of the mark are in `docs/house/HEART-MARK.md`. The way a page is built around it is in `docs/house/PAGE-METHOD.md`. This folder holds the files.

- `scene.js`: the mark in 3D (three.js). `start(canvas, state, { keys })` draws it and returns `{ refresh, setTheme, stop }`. The page owns `state` and the scene only reads it: `k` (which stop the page is on, as a number that moves with the scroll), `step`, `theme` (`date`, `os` or `recycle`), `narrow`, `reduce`, `snap`, `mx`, `my`, `kick`.
- `mark.mjs`: the flat mark. `markSvg({ accent, height, text, weight, animate, vars })` returns an SVG string. `vars: true` draws with the page's own `--sig` and `--hot` colours.
- `heart-mark-date.svg`, `heart-mark-os.svg`, `heart-mark-recycle.svg`: the flat mark in each accent. The words are live text in Space Grotesk and IBM Plex Sans; turn them into outlines before using a file where those fonts cannot load.
- `example/`: the reference build. `page.html` is the date app front door laid over the scene, with the live site's own words, prices and links. `method.html` is the mark in its three accents with the method beside it.

## Build and check the example

Run from the repository root.

1. `node assets/brand/heart-mark/example/build.mjs` writes `example/out/site` (the front door) and `example/out/site2` (the mark and method page).
2. Serve `example/out/site` with any static file server and pass its address to the checks.
3. `node assets/brand/heart-mark/example/shoot.cjs <address> <folder> d` and again with `m` save one picture per stop at 1440 by 900 and at 390 by 844, and print a report: console errors, sideways scroll, smallest text.
4. `node assets/brand/heart-mark/example/motion.cjs <address> assets/brand/heart-mark/example/out/mot` measures the page at rest and one wheel click at a time. It needs ImageMagick's `compare`.
5. `node assets/brand/heart-mark/example/a11y.cjs <address>` runs axe. axe-core is not a dependency of this repository; install it without saving.

The checks take an optional last argument: a folder holding local copies of the two font families, for a machine that cannot reach Google Fonts.

## Using the scene in a product

Bundle `scene.js` with the product's own three.js. Keep the page complete without it: load the scene after the page, and fall back to the still page if it fails. Give the page one camera row per stop (`keys`), and set the accent with `theme`. The date app keeps `date`. Nothing else in a product should import from `example/`.
