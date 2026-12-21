# Heart mark review · 2026-12-20

Codex · GPT-6 · Code Reviewer · PR #213 at f1bb4f5e9

Hold the live port until the motion and font issues are fixed. Paths below start at assets/brand/heart-mark/ unless marked docs/. HTML and check scripts live in example/. This was a source and build review. Phone speed and memory growth were not measured.

## Visitor impact

1. **High — Reduced motion still costs a full render every frame.** scene.js:214–223, 237–274 freezes time but still calculates 900 points against four pulses, uploads buffers and draws on every frame. The slow-device resolution fallback is disabled in this mode. The badge still changes with scroll. page.html:309–310 and method.html:69–70 sample the preference once, so turning it on mid-visit leaves the scene moving. Listen for changes, update the page reveals and SVGs too, and draw a fixed pose only on entry, resize, font readiness or theme change. Check idle draw counts on a phone.

2. **High — The standalone mark keeps moving.** mark.mjs:22–24 disables the CSS heartbeat but leaves the dot travelling and fading indefinitely. The HTML wrappers pause SVG motion at startup (page.html:336 and method.html:87). A standalone SVG lacks that help. Hide the animated dot under reduced motion and keep the static trace. Scope the heart animation to animated instances so the header style and page.html:30 cannot animate the supposedly static footer from build.mjs:33.

3. **Medium — Repeated mounts can keep old scenes alive.** scene.js:288–292 registers a window listener and a recurring frame. method.html:75 discards the handle and page.html:316 never calls stop. Even stop leaves GPU resources undisposed. On route exit cancel both scene and page callbacks (page.html:380–381), detach listeners and observers, and dispose geometries, materials, textures and renderer. Test repeated entry and exit. I found no unbounded collection growing per frame on a single visit.

4. **Medium — The first pulse can read outside the array.** scene.js:218–219 clamps elapsed frame time but uses raw time for the pulse. At 8 ms before startup the first peak index at lines 248 and 272 is -2. Missing coordinates reach the sprite for that frame. Clamp animation age at zero too, as intended by docs/house/PAGE-METHOD.md:23. I found no guaranteed load exception. The page initializes independently of the async scene and catches startup failure (page.html:313–320, 441). Hidden frames skip drawing at scene.js:216, though line 215 still requests another callback. Suspend scheduling while hidden and resume once on return.

5. **Medium ? Page Down can send readers backwards.** page.html:433?438 cancels native scrolling and clamps the next stop to the last one. With focus on the page body, Page Down or Down inside a long final section returns to its top (line 366). On short screens this can keep the footer at lines 278?291 below view. Other long sections can be skipped. Allow native scrolling within a section and at either end. Test with a short viewport and keyboard alone.

6. **Low ? Accent changes affect the whole document.** method.html:80?82 sets data-accent on the root and then treats every element with that attribute as a switch. Choosing a non-default colour adds aria-pressed and the alt class to html. A later click outside the controls can match the root and clear the selected button. Limit both selectors to button[data-accent]. Run a11y.cjs:12?16 again after each switch.

## Live-site dependencies and data

7. **High — Both pages contact Google on load.** page.html:1–3 opens connections and requests a font stylesheet. build.mjs:42,55 copies those tags into the method page. This exposes visitor network metadata to another host and a slow stylesheet can delay page startup. Serve both families and CSS locally and remove both preconnects. The test-only font routes do not change the shipped HTML.

8. **Medium — Keep SVG options trusted.** mark.mjs:24 escapes only ampersands in the label and inserts the class verbatim. Quotes can break attribute boundaries if future callers supply user text. Escape both attributes or build them with DOM setters. Current build inputs are constants.

9. **Low — Keep the method page separate.** method.html:60 links to GitHub three times. Omit that block from the live port. All 33 external date-page anchors target youandinotai.com. No third-party runtime script, tracking, stored visitor record or application data upload found. Pointer position, scroll, display preferences and guesses stay local (page.html:338, 380–391, 411–423, method.html:86). The copy button writes the support address only on click (page.html:270, 430).

## Checks that can miss a broken page

10. **High — Missing comparisons look like zero dead clicks.** motion.cjs:6,21,28–32 reads stdout on success even when the metric is on stderr, and accepts every thrown error as a measurement. Simulating a missing comparator produced a null sample and zero dead clicks. Check process status, accept only valid comparison outcomes, parse a finite metric from the correct stream and fail on missing samples or dead clicks. Verify scene startup separately since scrolling text alone changes pixels. build.mjs:39–41,55–57 and method.html:52–55 should label dated results or omit claims when fresh evidence is missing.

11. **Medium — Reports have no pass criteria.** shoot.cjs:35–49 logs errors, fallback, overflow, font size and game text without rejecting bad results. a11y.cjs:12–17 prints violations in reduced motion alone. Fail on violations and unexpected results, require eight stops and a changed score, review incomplete checks and exercise both motion settings. Test the intentional fallback separately. build.mjs:31–34 also accepts a template missing both placeholders. Require each expected marker once before replacing it.

## Documentation and reference differences

12. **Medium — Beat timing and still pose differ.** docs/house/HEART-MARK.md:24–25 specifies 0.9 seconds and a beat at the crossing. mark.mjs:22–23 and page.html:30 use 1.8 seconds per cycle. At the frozen 0.62 seconds in scene.js:219,248 the nearest pulse is about 7.8% of a lap before the crossing. Use a shared 0.9-second cycle and freeze at phase zero.

13. **Low — The scene writes page state.** docs/house/PAGE-METHOD.md:12 promises read-only access. scene.js:234 clears kick and line 291 writes theme. Let the page own theme and send an increasing hit count that the scene remembers locally. Update method.html:38 to describe all inputs.

14. **Low — Column widths exceed the stated limit.** docs/house/PAGE-METHOD.md:13 caps the column at 600 px. page.html:76,103 permits 780 px for trust and 680 px for tiers. Document those exceptions or cap both. The three accent pairs, SVG filenames, eight date stops and 33 external links match. No other filename or colour discrepancy found.

## Review limits

The final images in example/proof are stills. JUDGE-2026-12-20.md:3 says the builder alone checked the final fixes. A seven-second cold load and independent review of those fixes remain unverified. Before porting, capture the header, motion and progress through the footer against docs/house/HOUSE-MOTION-RULE.md:12.

## Build evidence

Ran once with the locked three and esbuild versions from the adjacent checkout.

    node assets/brand/heart-mark/example/build.mjs
    built: site/index.html 57 KB | site/scene.js 596 KB | mark svg 14 KB

All three generated SVGs matched the committed files after trimming outer whitespace. Removed the generated out folder and temporary dependency copies from the worktree by archiving them outside the repository. No browser checks or live-site changes.
