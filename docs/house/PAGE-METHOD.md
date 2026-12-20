# How a house page is made

Ruled by Joshua on 2026-12-20: "make sure the exact flow of how you achieved the perfection is well documented". This page is that flow. It is the order of work behind two pages he passed on a screen: a private invitation page (2026-12-19) and the date app front door built on the heart mark (2026-12-20). The reference build is in `assets/brand/heart-mark/example`.

Rule text stays in its home: `docs/house/DESIGN-SYSTEM.md` for colour and type, `docs/house/HOUSE-MOTION-RULE.md` for the journey and the Eyes gate, `docs/house/MOTION-GRAMMAR.md` for how the reference moves, `docs/house/HEART-MARK.md` for the mark. This page says what to do, in which order, and what went wrong on the way.

## The order of work

1. **Story first.** Write the stops as a list before any design. One idea per stop: one headline of three lines at most, one block of words, one action. The words come from the live product or from a page that was checked; a claim that cannot be checked is left out. Nothing is invented.
2. **One object.** Pick the one thing the page is about. For every stop, write down what that object does there, so the picture says what the words say. On the date app page the object is the heart mark: at the verification stop two checks light on the line and a badge lights on the heart; at the trust stop the loop opens into a ring around the heart; a right call in the game gives one hard beat. If a stop's picture would fit any other headline, it is decoration: change it.
3. **Page first, scene second.** Build the whole page as plain HTML and CSS and make it complete: every word readable, every button and link working, with no scene at all. The scene loads from its own file a moment later and never blocks anything. If it fails, the page keeps a slow moving weave as its ground.
4. **One dial.** The page owns one plain state object and the scene only reads it. Scrolling turns one number in it, `k`: each stop carries its number, a tall stop carries a start and an end, and the page sets `k` from the scroll position on every frame. Everything else the scene needs is in the same object: the step inside a tall stop, the accent, whether the layout is narrow, reduced motion.
5. **A camera row for every stop.** One table: position, target, side shift, lift, and a distance factor for the phone. The words sit in one column, 600 pixels at most, that changes sides from stop to stop; the side shift moves the object to the other side with a view offset, so the camera never has to aim off-centre. Ease between stops. Inside a tall stop move the camera in step with the card that is on screen, not with an ease, or the card and its object drift apart.
6. **Light on objects.** A thin bright line carries the exact shape. A soft glow shell around it gives the light. The floor is woven carbon with light pooled under the object. One accent colour, from `docs/house/HEART-MARK.md`.
7. **Labels are real text.** A label is an HTML element placed each frame at a point on the object, with a dark backing. It hides under the header, behind any card, and outside the scene window. Labels name what the stop's words name, and nothing else.
8. **The phone gets its own layout.** The scene lives in a window at the top of the screen and the words scroll under it, never over it. The progress bar becomes a column of dots on the right edge. Each stop frames the whole object in the window.
9. **Reduced motion holds the best frame.** The scene stops on one good picture, every block of words is visible, and nothing depends on a sticky or scroll-timed trick.
10. **Proof before anyone sees it.** Render every stop at 1440 by 900 and at 390 by 844. Look at every picture. Hand the pictures to a separate judge with a written list of named qualities, and take its notes as work to do. Fix and render again until nothing blocking is left. Then measure: the picture at rest, one wheel click at a time, the accessibility check, console errors, sideways scroll, smallest text, and the public-words guard.

## What went wrong, so it does not go wrong again

- **Glow that burns to white.** A wide see-through line made of hundreds of short pieces piles up on itself and turns solid white, or beads like a string of sequins. A fine line cannot carry its own glow. Draw the glow as a separate soft tube around the plain curve, one surface, brightest where it faces the viewer.
- **Time running backwards.** The first animation frame can carry a time stamp older than the clock read at start. Without a floor of zero on the frame time the camera jumps the wrong way and the scene throws an error on load.
- **A heart's point is a cusp.** The classic heart curve runs its two sides into each other at the point and at the notch. A bevel cannot turn a cusp and leaves a dark shard hanging under the heart. Round the point just enough for the bevel to turn it, and use the same outline for the body, the line and the glow.
- **Words covered by their own mark.** From the side, the loop crossed in front of the words on the heart. The mark's words are now drawn last, over everything.
- **Text on the busy part of the scene.** A headline or a number that sits where the object passes needs a dark backing, or the object has to move. Check every stop for it; the judge found three.
- **Text scrolling over a fixed scene on a phone.** It cannot be read. That is why the phone has a scene window.
- **A headline one word too wide.** In the display face, 18 wide capitals at 62 pixels is the limit of a 600 pixel column. Measure the widest line before fixing a size.
- **A capital I that reads as an l.** A sans face draws them the same. Set the name in lowercase.
- **An ampersand nobody recognises.** The display face's ampersand reads as a figure 8. The mark takes its ampersand from the text face.
- **Fonts inside a texture.** Text painted into a 3D texture is painted once. Wait for the fonts to load, then paint it again.
- **Fonts in the render box.** A machine that cannot reach the font service renders fallback faces and every measurement is off. Serve local copies to the renderer.
- **Random numbers that scanners flag.** three.js names its objects with ids from the page's random number call, and code scanning reports each one. The build swaps those four lines for the browser's own random source and stops if it does not find exactly four.
- **A dead-looking loop in a still.** Small blips left the loop looking lumpy in pictures. The beat now stands tall only where it crosses the heart.

## What the date app page measured on 2026-12-20

- Eight stops, 33 links out, no console errors, no sideways scroll, smallest text 16 pixels, at both sizes.
- The accessibility check found no violations. Contrast over glass cannot be checked by machine and was checked by eye.
- Left untouched for a second and a half, between 2.0 and 7.2 percent of the picture changed at each of six stops.
- Forty single wheel clicks each changed between 17.6 and 43.7 percent of the picture. None was dead.
- A separate judge looked three times. Each look ended in pass with fixes; the notes of all three were fixed, and the builder checked the last round of fixes by eye.

## Where things are

- `assets/brand/heart-mark`: the mark in 3D, the flat mark, and the reference build with its check scripts.
- `docs/house/HEART-MARK.md`: the rules of the mark and the accent for each product.
- `ops/eyes`: the Eyes gate tool.
