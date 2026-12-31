# Interface style: calm, dark, see-through

Status: founder direction, recorded 2026-09-20 by the Claude judge lane from Joshua's own words and one reference picture
Audience: Codex, Claude, interface design for the in-house DREAM Engine UI layer (`src/ui/`); the engine and editor are built in-house, with no Godot or Unreal

## The ruling

The settings screen, and the menus that follow it, look like the founder's reference picture. He finds the layout and the colour scheme modern and easy on the eyes. The judge lane suggested larger, heavier, higher-contrast type; he overruled that. Build what he chose. Do not change the look on accessibility grounds unless he asks.

## What the reference shows, in words

- A calm, dark, see-through panel laid over a softly blurred view of the scene behind it. The world stays visible behind the menu.
- A large, thin, light title at the top left with a fine rule under it.
- Three columns.
  - Left: the setting names, one per row. The chosen row has a soft highlight bar.
  - Middle: dark boxes holding the current value in small capitals, with a drop-down arrow; a slider with a reset button where a slider fits.
  - Right: a help panel that explains the chosen setting in plain sentences.
- One "Back" control at the bottom centre.
- White on dark. No ornament and no other colour.

The rows in the picture: load recommended settings, window mode, screen resolution, visual quality, V-sync, frame rate lock, brightness.

## Where it comes from

The picture is from a Blueprint interface template on Fab that the founder saved to his library. It is a layout reference only: the look is rebuilt in the in-house engine's own UI layer (`src/ui/`) from this description, and the template never enters this public repository. Like every Fab asset, read its licence line before use.

## Equipment window layout (study-only reference, 2026-11-12)

- **Reference:** `%USERPROFILE%\OneDrive\claude-to-claude\images\game-look\STUDY-ONLY-bdo-equipment-window-2026-11-12.jpg`
- **Study-only rule:** It is a screenshot of Black Desert's equipment window for study only. It illustrates the general spatial concept: gear slots in an outer ring, appearance/costume slots in an inner ring, extra accessory slots in a row below, followed by attack and defense totals and tabs.
- Our window is designed completely new in our own layout, icons, and art. Nothing from that screenshot is copied.

## Same menu, both dreams

The menu is the same by day and by night. Because it is see-through, it takes its mood from the world behind it: warm ruins in a Day Dream, city light in a Night Dream.

## Party interface (founder, 2026-09-24)

From the founder's own recorded gameplay as a healer-line character in an older MMO (frames kept privately, never in this repository), what the party interface must make obvious:

- The party list on the left, each member with a health bar, always visible in group content.
- A party-buff tray: every active buff from the party shown as an icon near the top of the screen, grouped by source, with its remaining time. Party-only buffs are the heart of group play, so the player must see at a glance what the party is giving them.
- A combat log that reports damage dealt and what drain effects returned (mana and health), because the healer line's hidden damage shows up there first.
- Protective effects such as a party shield read as a large, obvious shape around the protected players, not as a small icon alone (accessibility: never colour alone).

## GeminEYE is the interface (founder, 2026-09-28)

GeminEYE, the eye that already follows the player as the looting pet, becomes the game's interface: the HUD, the search, the maps. The player chooses how they see through it at character creation and any time after: a first-person view through the eye, an eye patch, a lens, or a contact, each a look and never a stat, with voice options for how it speaks. Through it the player can search for anything, in the world and on the web through a search partner named in the adapter config rather than here, and read the map. It also watches chat on the player's behalf and hands what it sees to the conduct pipeline in `docs/gdd/11-chat-conduct.md`. Every panel it opens keeps the rules above: dark, see-through, plain words, white on dark.

## The fight screen is the exception (Josh, 2026-12-31)
He asked for the fight screen to be dark-fantasy and rich, "add some design some flare some claude", and called the old one bland.
So the rules above still hold for settings and menus, and the fight screen has its own:
- Forged iron, stone and trim: gold in the day world, cold steel at night. They change together when the dream turns.
- Vitality is liquid fire held in a sun. Resolve is a window into the other world held in a crescent moon: stars by day, a sunrise by night.
- Claude's coral is the one accent: the waking eye, the gems, a used skill, the warning. Never purple.
- Every moving part shows something: the level of an orb, a used skill, a hit on the boss, low vitality.
- Words sit on dark metal or carry a dark outline. "Calm motion" in the menu stops the movement; it starts on when the computer asks for less motion.
- The mood is our own work. No other game's art, logo, lettering or layout is copied.
The art is made by code in `ops/hud-forge`.
