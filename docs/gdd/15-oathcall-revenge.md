# Oathcall: Revenge on Your Killer

Status: founder ruling 2026-12-31, plus Claude's choices. Each choice is marked and easy to change.
Audience: combat, server, UI, tests
Code today: `src/engine/combat/oathcall-system.ts`

The player-facing name is **Oathcall**. "Vengeance" in older docs means this system.

## 1. Founder ruling, 2026-12-31

1. A stronger player kills you outside a safe area. You get one revenge on that killer.
2. You can party up with friends first.
3. While the killer is outside a safe area, you and your party go straight to them.
4. If the killer dies, that revenge is used up. It cannot be repeated.
5. If you fail, you can try again.
6. Many players ganging up on one solo player is unfair. Revenge has to help the outnumbered player.
7. When a gang kills you, you get one revenge on each player who took real part, not only the last hitter. This is the feature that sets our game apart. Working name: **Everyone Answers** (the name is Claude's pick).
8. Ideas from other games are fine. Copies are not: our own names, screens and art.

**What this changes.** Section 13 of `docs/DREAM-MASTER-DIRECTIVE.md` said never to jump to the target and to track them by old clues. For Oathcall, rule 3 replaces that. There is still no fast travel for anything else, and the group is still six at most.

## 2. Claude's choices (change any of them)

**Getting a revenge**
- Any player who kills you outside a safe area owes you one, not only a stronger one. Two cases count as a bully kill: the killer is 10 or more levels above you or 150 or more gear above you, or two or more players killed you together.
- After a bully kill, your group hits 18 percent harder during the hunt. After an even one-on-one fight there is no bonus.
- For Everyone Answers, "real part" means at least 10 percent of the damage done to you in that whole fight, early or late. The last hitter always counts. A fight starts with the first hit from a player and is over once 30 seconds pass with no player hitting you.
- A second kill by the same player while you hold an unused revenge does not add another. A new kill after you have used it does.
- A revenge lasts 7 days.
- You lose no experience, gold or items when a bully kills you.

**The hunt**
- Go alone or bring up to five friends from your party, guild or friends list. A friend is moved only after saying yes.
- You land beside the killer with your friends. Each of you has a 2 second shield, and the shield ends early if you attack.
- The killer sees a warning with the number of people coming.
- A hunt lasts up to 5 minutes.
- One killer faces one hunt at a time. Anyone else with a revenge on them waits.

**Success**
- The killer dies to you or any friend in the hunt. A friend's killing blow counts.

**Failure, so you keep the revenge**
- Everyone in your group is down, the killer reaches a safe area, time runs out, or something outside your group kills them.
- An outside kill does not use up your revenge. Otherwise a killer's friend could cancel it with one hit. Rule 4 is read as: the killer dies to your group.
- Disconnecting is no escape. The killer's character stays in the field and can be beaten until the hunt ends, and beating it counts.
- You wait 3 minutes, then you can try again.
- If the killer is in a safe area or offline when you press Go, nothing starts, nothing is used and there is no wait.

**Stopping endless feuds and farming**
- A revenge kill never gives the killer a revenge back.
- Hunters who die in a hunt they chose to join get no new revenge from it.
- Kills made inside a hunt, by either side, do not count toward a red name.
- A hunt pays no experience, gold, items or rank points to either side. A very strong player gains nothing by wiping group after group.
- The same two players can create at most 3 new revenges in 30 minutes.
- Revenge, extra tries and shorter waits are never sold.

**For later, not in this build:** online play, a guild master or tax angle, titles for revenge, and tracking clues.

## 3. States

`ready` is the only state a player can start from.

- `ready` to `hunting`: Go is pressed and every check passes.
- `hunting` to `used`: the killer dies to the group.
- `hunting` to `waiting`: any failure listed above.
- `waiting` to `ready`: the 3 minute wait ends.
- `ready` or `waiting` to `expired`: 7 days pass. A hunt already running is allowed to finish.

`used` and `expired` are final.

## 4. What the code does today, checked 2026-12-31

- The game is single player. There is no online play, accounts or saved progress.
- `OathcallTownshipServer` holds revenge rules in memory with passing tests. Nothing in normal play calls it. `?oathcallDemo=1` with `legacyWebgpu=1` is a scripted scene, not something you play.
- It marks a revenge used when friends arrive, not when the killer dies. That breaks rule 5.
- It moves the friends but not the victim. That breaks rule 3.
- It refuses to start without a friend.
- It records one killer only, so a gang kill gives one revenge.
- Marks last 10 or 17.5 minutes.

## 5. First playable version

One practice scene at `?revenge=1`, against a computer-controlled bully, with computer-controlled friends who always say yes.

1. You stand in an open field. The bully kills you.
2. You wake in a marked safe area. A card says who killed you and shows **Go**.
3. You pick zero to three friends and press **Go**.
4. You all land beside the bully and fight.
5. Win: the card says the revenge is used, and **Go** is gone.
6. A second setup, **Gang**: three bullies kill you together. The card lists all three with their own **Go**, and each one is crossed off when you beat them.
7. Lose: the card counts down, then **Go** comes back. The practice wait is 10 seconds, not 3 minutes.
8. If the bully is inside the safe area, **Go** is off and the card says why.

Fight numbers are placeholders. Aim: alone is hard but possible, and with three friends you usually win.

## 6. Acceptance tests

- A failed hunt leaves the revenge unused, and it can start again after the wait.
- A successful hunt uses it, and a second start is refused.
- The victim arrives with the friends, and the victim can go alone.
- A sixth friend, a stranger, or a friend who has not said yes is refused.
- A killer in a safe area cannot be reached, and that attempt costs nothing.
- Each failure cause returns the revenge.
- A killer who disconnects during a hunt can still be beaten, and that uses the revenge.
- A friend's killing blow counts. A monster's or an outsider's does not.
- A three-player gang gives three separate revenges. Using one leaves the other two. A player under 10 percent gives none unless they landed the last hit. One who did 80 percent early, then nothing for the last 40 seconds of the same fight, still gives one.
- A revenge kill gives the killer nothing back, and hunters who die in the hunt gain nothing.
- A second hunt on the same killer is refused while one is running.
- Every number in section 2 comes from the tuning settings.
