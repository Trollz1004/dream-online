# HUD forge

Makes the metalwork and skill icons of the fight screen (`public/assets/ui`). Everything is built by code in Blender; no outside art goes in.

1. Render one piece: `python forge.py OUT_DIR PIECE day|night [samples]` with a Python that has `bpy` 5.x.
   Pieces: `bar`, `boss`, `panel` (both worlds) and the icons `fang viper whirl lunge flame oath roll guard rise ram` (day only).
2. Turn the renders into web pictures: `python3 finish.py OUT_DIR ../../public/assets/ui` (needs Pillow and numpy).

Use `.webp` for the results: this repo keeps `.png` and `.jpg` in Git LFS, which arrives empty in fresh copies.
The places of the orbs, slots and bars in the art are written in `src/ui/fight-screen/fight-screen.css`. Move both together.
