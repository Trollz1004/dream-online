"""One-time set-up: downloads the CC0 parts, reads the game's skeleton and draws the shared textures."""
import json, os, urllib.request, zipfile
import numpy as np
from PIL import Image, ImageFilter
import paths, orn
from gl import G, loc

MPFB = 'https://github.com/makehumancommunity/mpfb2'  # install the add-on from its releases page
PACK_URL = 'https://files.makehumancommunity.org/asset_packs/{0}/{0}_cc0.zip'
PACKS = ('makehuman_system_assets', 'hair01', 'shoes01', 'gloves01', 'suits02', 'skins01', 'skins02')
HAVEN = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{0}/{0}_{1}_1k.jpg'

def fetch(url, to):
    if os.path.exists(to): return to
    q = urllib.request.Request(url, headers={'User-Agent': 'hero-maker'})
    with urllib.request.urlopen(q) as r, open(to + '.part', 'wb') as f: f.write(r.read())
    os.replace(to + '.part', to); return to

def packs():
    for p in PACKS:
        d = os.path.join(paths.PACKS, p)
        if os.path.isdir(d): continue
        with zipfile.ZipFile(fetch(PACK_URL.format(p), os.path.join(paths.WORK, p + '.zip'))) as z: z.extractall(d)

def skeleton():
    g = G(paths.BASE); N = g.j['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
    W = lambda i: W(par[i]) @ loc(N[i]) if i in par else loc(N[i])
    sk = g.j['skins'][0]; ibm = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    json.dump({N[i]['name']: dict(bind=np.linalg.inv(ibm[k]).tolist(), node=W(i).tolist(), parent=N[par[i]]['name']) for k, i in enumerate(sk['joints'])}, open(paths.RIG, 'w'))

def surfaces():
    T = lambda n: os.path.join(paths.TEX, n)
    for name, src, metal in (('leather', 'brown_leather', 0), ('metal', 'metal_plate_02', 255)):
        if os.path.exists(T(name + '_mr.jpg')): continue
        nor, rough = (Image.open(fetch(HAVEN.format(src, m), T(f'{src}_{m}.jpg'))).resize((512, 512), Image.LANCZOS) for m in ('nor_gl', 'rough'))
        nor.convert('RGB').save(T(name + '_n.jpg'), quality=88)
        full = lambda v: Image.new('L', (512, 512), v)
        Image.merge('RGB', (full(255), rough.convert('L'), full(metal))).save(T(name + '_mr.jpg'), quality=88)
    if not os.path.exists(T('weave_n.png')):  # a plain cloth weave: threads over and under, drawn by maths
        n = 256; y, x = np.mgrid[0:n, 0:n] / 16.0; over = (np.floor(x) + np.floor(y)) % 2
        hgt = np.where(over > 0, np.sin(np.pi * (x % 1)) * (.6 + .4 * np.sin(np.pi * (y % 1))), np.sin(np.pi * (y % 1)) * (.6 + .4 * np.sin(np.pi * (x % 1))))
        gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)); gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0))
        v = np.stack([-gx * 1.2, gy * 1.2, np.ones_like(gx)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
        Image.fromarray(((v * .5 + .5) * 255).astype(np.uint8)).save(T('weave_n.png'))
    if not os.path.exists(T('mail_n.png')):  # small woven rings, drawn by maths
        n = 256; y, x = np.mgrid[0:n, 0:n] / 16.0; h = np.zeros((n, n))
        for ox, oy in ((0, 0), (.5, .5)):
            r = np.hypot((x + ox) % 1 - .5, (y + oy) % 1 - .5); h = np.maximum(h, np.exp(-((r - .33) / .11) ** 2))
        gx, gy = (np.roll(h, -1, a) - np.roll(h, 1, a) for a in (1, 0))
        v = np.stack([-gx * .9, gy * .9, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
        Image.fromarray(((v * .5 + .5) * 255).astype(np.uint8)).save(T('mail_n.png'))
    for n, draw in (('band', orn.band), ('panel', orn.panel)):
        if os.path.exists(T(n + '_s.png')): continue
        draw(T(n + '.png')); Image.open(T(n + '.png')).quantize(32, method=Image.Quantize.FASTOCTREE).save(T(n + '_s.png'))

if __name__ == '__main__':
    packs(); skeleton(); surfaces(); print('ready in', paths.WORK)
