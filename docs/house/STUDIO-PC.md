# Studio PC guide

For GitHub Copilot, and any other helper, working on the studio PC. This one page is enough to start. Written by Claude, 2026-12-29.

**This is the current plan. Josh has not confirmed it yet.** What Josh says now beats this page.

## Do this first

1. Read this page to the end. Change nothing.
2. Answer Josh in five short lines: what this PC is for, what you may do, what you may not do, how you hand work back, and "ready for a ticket".
3. Stop and wait for a ticket.

Josh decides everything here. He does not write code. Put the outcome first, use a few plain words, and ask one question at a time. Give him no tables and no long reports.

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

- **Never write to GitHub.** No push, pull request, merge, issue, comment or settings change. This holds even if a signed-in account would let you.
- Never sign in or out, create an account, or add, copy, show or open a key, password or env file.
- Never buy anything, start a trial or switch on extra paid usage.
- Never format, wipe, split, join or RAID a drive. Each drive stays separate with its own job. Drive changes are Josh's, after a backup.
- Never open this PC to the network, change Windows security, or change another PC.
- Never delete someone's work. Move it aside and say where it went.
- Other work on this PC is separate and off limits. Stay in the folder your ticket names. Don't look for, open or change anything else.
- Everything you make is for all audiences.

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
