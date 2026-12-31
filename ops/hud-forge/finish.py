"""Turns the renders into the game's pictures: python finish.py RENDER_DIR OUT_DIR (needs Pillow and numpy)."""
import sys
import numpy as np
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1:3]
ICONS = {'fang': (24, 58, 120), 'viper': (8, 84, 84), 'whirl': (14, 92, 48), 'lunge': (130, 74, 14), 'flame': (140, 40, 8), 'oath': (120, 22, 16), 'roll': (84, 70, 58), 'guard': (20, 62, 84), 'rise': (134, 62, 12), 'ram': (96, 44, 18)}

def smoke(n, seed):
    rng = np.random.default_rng(seed); a = np.zeros((n, n))
    for k in (4, 8, 16, 32): a += np.asarray(Image.fromarray(rng.random((k, k)).astype('f4')).resize((n, n), 3)) / k ** .7
    return (a - a.min()) / np.ptp(a)

for i, (name, tint) in enumerate(ICONS.items()):
    im = Image.open(f'{SRC}/{name}-day.png').convert('RGBA'); n = im.width; y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r = np.hypot(x * .9, y * .9 + .1); fall = np.clip(1.15 - r, 0, 1) ** 1.3 * (.45 + .75 * smoke(n, i))
    bg = np.array(tint)[None, None] * fall[..., None] * 1.1 + 5
    flat = Image.new('RGBA', im.size, (0, 0, 0, 255)); flat.alpha_composite(im)
    glow = sum(np.asarray(flat.convert('RGB').filter(ImageFilter.GaussianBlur(b)), 'f4') * w for b, w in ((5, .5), (22, .9)))
    back = 255 - (255 - np.clip(bg, 0, 255)) * (255 - np.clip(glow, 0, 255)) / 255
    a = np.asarray(im, 'f4'); al = a[..., 3:] / 255; shade = np.asarray(im.getchannel('A').filter(ImageFilter.GaussianBlur(7)), 'f4')[..., None] / 255
    front = back * (1 - .45 * shade * (1 - al)) * (1 - al) + a[..., :3] * al
    front = 255 - (255 - np.clip(front, 0, 255)) * (255 - np.clip(glow * .16, 0, 255)) / 255
    edge = np.clip(np.minimum(1 - abs(x), 1 - abs(y)) / .16, 0, 1)[..., None] ** .6
    Image.fromarray(np.clip(front * (.25 + .75 * edge), 0, 255).astype('u1')).resize((192, 192), 1).save(f'{OUT}/skill-{name}.webp', quality=90)
for piece in ('bar', 'boss', 'panel'):
    for world in ('day', 'night'):
        try: im = Image.open(f'{SRC}/{piece}-{world}.png')
        except FileNotFoundError: continue
        im.save(f'{OUT}/{piece}-{world}.webp', quality=88, alpha_quality=95, method=6)
