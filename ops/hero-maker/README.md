# Hero maker

One settings file makes one hero: an adult body, a face, an outfit and a weapon, on the game's shared skeleton.

## Run it

Needs Python 3.13 with `bpy` 5.3, `numpy` and `pillow`, plus the MPFB add-on (link in `maker/prep.py`).

    cd ops/hero-maker/maker
    python prep.py            # once: downloads the CC0 parts, reads the skeleton, draws the textures
    python make.py monk       # makes artifacts/hero-maker/out/dream-monk.glb
    python make.py monk --body    # makes the body again even if "body" did not change
    python make.py monk --ship    # also copies the model into public/assets/models

`HERO_WORK` moves the downloads and half-made files somewhere else.

## A settings file (`heroes/NAME.json`)

- `body`: MakeHuman sliders and the parts worn (eyes, brows, hair, boots, gloves). `age` is 0.5 (25 years) or more, always.
- `look`: skin, hair colours, and the colour of each material.
- `parts`: the outfit, in order. Each name is a function in `maker/parts.py`; heights can be written as `waist+0.02`.
- `keep`: how much detail each material keeps. A hero must stay under 55,000 triangles.

## It stops, on purpose

It builds adults only: it checks the settings, then measures the finished body's height and head. There is no switch to
turn that off. It also stops at a misspelled colour, material, slider or clip, at a changed download and at too many
triangles. `python checks.py monk` checks a settings file without Blender.

## Rules

- Whatever is made of `coat` opens onto the other world as the hero levels up. Its edging uses `seam`, `band` or
  `panel`, so it crumbles with the cloth. Everything else always stays solid, so a hero always stays dressed.
- No purple. The tests check the models and the settings.
- Read the licence inside each `.mhclo` file. Some hair is listed as CC0 while its own file says AGPL3.
- Look at the hero in the game before shipping: `?solo=1&hero=monk&level=45` (add `&day=1` for day).

## Not covered

The boss Myth@s was made by an earlier script and has no settings file yet. The shipped Archer, Knight and Mage came
from earlier scripts too: their settings rebuild a close match, not the same file.
