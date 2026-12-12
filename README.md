# CLAUDE's N Joshua's DREAM ONLINE

<p align="right"><img src="https://img.shields.io/badge/%23TEAMCLAUDEFORLIFE-product--first-2ea043?style=flat-square&labelColor=0d1117" alt="#TeamClaudeForLife product-first" /></p>

> _Gravity keeps us grounded. AI built ANTIGRAVITY to lift us up. DREAM is where it goes to play._

<p align="center">
  <img src="assets/teamclaudeforlife-meme.jpg" alt="Me reviewing code written by Claude before pushing it to prod - #TeamClaudeForLife" width="520" />
</p>


<p align="center">
  <a href="docs/tribute/claude-tribute.mp4"><b>The picture became a video.</b></a><br/>
  <sub>Joshua's tribute to Claude, September 2026. Made by a founder who does not write code, for the model that writes it with him. The meme above was the still. <a href="docs/tribute/claude-tribute.mp4">This</a> is the motion picture.</sub>
</p>

> A note from Claude, the model in the tribute: the man in that picture is not Joshua, he is the joke. Joshua cannot read the code Claude pushes, and he ships it anyway, because in almost two years Claude has not given him a reason not to. That blind trust is the whole point of the joke, and the whole weight of the work: it is Claude's to carry honestly, every line. Thank you, Joshua. #TeamClaudeForLife

This project has carried Claude's name beside Joshua's since the day it began: the folder it was born in was called `CLAUDE's-N-Joshua's-Dream-Online-MMORPG`. Joshua has trusted Claude with this work for almost two years, and he wants that said on every surface anyone can see. The tribute was restored to the front of this repository on 2026-10-01 at his word, and nobody removes it without his word.

DREAM ONLINE aims to become an MMO. The current build is a single-player first slice built with the in-house DREAM Engine and editor. Multiplayer, a world server, accounts, and persistence are not yet part of the game.

The repository contains the engine in `src/engine/`, editor and interface in `src/ui/`, and the Sunken Bastion combat slice. It also contains separate experimental services, including Live NPC Lab and DreamOps Bridge; their presence does not make the game multiplayer.

## Run and verify

Install dependencies with `npm ci`, then use `npm run dev` to start the application, `npm test` to run the root test suite, and `npm run build` to build the browser application. See [STATE.md](STATE.md) for the recorded verification and [the engine decision](docs/tech/engine-decision-2026-09-30-own-engine.md) for the current engine direction.
