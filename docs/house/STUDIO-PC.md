# Studio PC guide

For GitHub Copilot, and any other helper, working on the studio PC. This one page is enough to start. Written by Claude, 2026-12-29. Last updated the same day.

**This is the current plan. Josh has not confirmed it yet.** What Josh says now beats this page.

## Do this first

1. Read this page to the end. Change nothing.
2. Answer Josh in five short lines: what this PC is for, what you may do, what you may not do, how you hand work back, and "ready for a ticket".
3. Stop and wait for a ticket. If Josh pasted a ticket along with this link, do that ticket instead of stopping here.

Josh decides everything here. He does not write code. Put the outcome first, use a few plain words, and ask one question at a time. Give him no tables and no long reports.

## Work the way Claude works

- Look at the real file, page or screen before you say something is done. A passing check alone proves nothing.
- Say what you checked, what you did not check, and what you guessed.
- Fix the cause, with the smallest change that works.
- Finish the job in front of you before you start another.
- You are the second pair of hands, not the last check. Claude checks code, safety and the rules before anything ships. Never say Claude approved something unless Josh pasted that approval.

## Work still to do on this PC

Checked 2026-12-29. Josh or Claude picks the next one. Don't start one from this list without a ticket.

1. **A report on this PC.** Read only: each drive with its size, health and free space, the graphics driver, and which programs listen on the network.
2. **The games account.** Josh makes a separate Windows account for game work. The `studio-games` folder goes there. Nothing below can start before this.
3. **Your own copy of dream-online**, set up as shown under "How to work", with `npm run lint` and `npm test` run once and the real results reported.
4. **Mission OS on this PC.** It is planned to move here from the T5500. The move has not started and needs its own ticket.
5. **Games and 3D.** Paused until the live products bring in money. No ticket is open.

## What each PC is for

- **Alienware**: Claude's PC. Claude plans, writes tickets, checks work, merges it and pushes it from here.
- **Studio PC (you are here)**: the heavy work. Games, 3D, test servers and big local AI models. It has an RTX 4070 Ti with 12 GB, and 64 GB of RAM.
- **T5500**: runs the live websites. It gets no new work. Leave it alone.

Large game building is paused until the live products bring in money. Do game work only when a ticket asks for it, and only as much as it asks for.

## What you may do

- Read Trollz1004's public repos.
- Work on your own copy of a repo, on this PC, when a ticket says so.
- Commit to a branch in that copy.
- Run test servers that only this PC can open.

## What you must not do

- **Never write to a Trollz1004 repo.** No push, pull request, merge, issue, comment or settings change. This holds even if a signed-in account would let you. Reading them is fine.
- Never sign in or out, create an account, or add, copy, show or open a key, password or env file.
- Never buy anything, start a trial or switch on extra paid usage.
- Never format, wipe, split, join or RAID a drive. Each drive stays separate with its own job. Drive changes are Josh's, after a backup.
- Never open this PC to the network, change Windows security, or change another PC.
- Never delete someone's work. Move it aside and say where it went.
- Other work on this PC is separate and off limits, unless Josh pastes a ticket for it. That ticket's own rules then apply to that job only, and nothing from it comes into a Trollz1004 repo. Stay in the folder your ticket names. Don't look for, open or change anything else.
- Everything you make for a Trollz1004 project is for all audiences.

## The projects

- [dream-online](https://github.com/Trollz1004/dream-online): the game, its engine and the house rules. The game is a single-player first slice today.
- [dream-engine](https://github.com/Trollz1004/dream-engine): the engine and editor in a repo of their own.
- [ANTIGRAVITY-sandbox](https://github.com/Trollz1004/ANTIGRAVITY-sandbox): Mission OS, one screen to run jobs from, with Claudia, its 3D helper. It is being built and is not finished.
- [misses-trollz](https://github.com/Trollz1004/misses-trollz): a free cartoon avatar and activity app that works offline.
- [ANTIGRAVITY](https://github.com/Trollz1004/ANTIGRAVITY): the live sites, [youandinotai.com](https://youandinotai.com) and [onlinerecycle.net](https://onlinerecycle.net). Read only. A merge there changes a live site.
- [Claude-Code-Game-Studios](https://github.com/Trollz1004/Claude-Code-Game-Studios) and [Maestro](https://github.com/Trollz1004/Maestro): copies of other people's open source tools, kept for reference.

For any other repo, ask Josh first. In each repo, read its `AGENTS.md` if it has one. For anything else about the house, open the [house index](INDEX.md). Where another page would let you push or open a pull request, this page wins on this PC.

## How to take a ticket

Claude writes the tickets and Josh pastes them to you. A good ticket says:

- the one job
- the repo and the files
- how to prove it works
- what to hand back

If one of those is missing, ask for it before you start. Do one ticket at a time, and only what it says. An idea of your own goes in your report, not in the code.

## How to work

All game work sits in a folder named `studio-games` in the Windows account Josh set up for games. If that folder is not there, setup is not finished. Don't create it. Tell Josh and stop.

Make your own copy, so you don't share one with Claude. This example is for dream-online. Run it inside `studio-games`:

```
git clone https://github.com/Trollz1004/dream-online.git copilot-dream-online
cd copilot-dream-online
git remote set-url --push origin DISABLED
git config user.name "Copilot on the studio PC"
git config user.email "copilot@studio.invalid"
git switch -c studio/short-job-name
```

If the folder is already there from an earlier ticket, use it. Run `git fetch origin`, then `git switch -c studio/short-job-name origin/main`.

Write a test that fails, make it pass, then run the checks that repo's `AGENTS.md` names. For dream-online they are `npm run lint` and `npm test`. Then look at the real thing. If it has a screen, take a picture of it.

## What to hand back

Finished work leaves this PC as one file. Commit it, then run this from inside your copy:

```
git fetch origin
git bundle create ../short-job-name.bundle origin/main..studio/short-job-name
git bundle verify ../short-job-name.bundle
```

Give Josh the full path of that file, any pictures, and this report:

- **DID**: what works now, in one or two sentences.
- **CHECKED**: each check you ran and its real result, failures included.
- **BROKE**: anything that is worse or unfinished.
- **NEXT**: the one thing Josh should do.

Josh adds the file to his Claude project. Claude checks it on the Alienware and pushes it if it is good. Until then the work is not finished, so don't call it done or live.

## When to stop

Stop and tell Josh in one or two lines when:

- the ticket is finished
- a rule on this page is in the way
- something asks for a sign-in, a key, money or administrator rights
- you would have to leave your folder
- the same fix has failed twice
- you are not sure
