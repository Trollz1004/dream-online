"""One-time set-up: downloads the CC0 parts, reads the game's skeleton and draws the shared textures."""
import hashlib, json, os, shutil, sys, urllib.request, zipfile
import numpy as np
from PIL import Image, ImageFilter
import paths, orn
from gl import G, loc

MPFB = 'https://github.com/makehumancommunity/mpfb2'  # install the add-on from its releases page
PACK_URL = 'https://files.makehumancommunity.org/asset_packs/{0}/{0}_cc0.zip'
PACKS = {  # each pack and the sha256 of the file read on 2026-12-31
    'makehuman_system_assets': 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107',
    'hair01': '49445d69848a313ec41a9970f6a0fe4bcf925c9f1c6ef40a76f119c2e07940c9',
    'shoes01': 'ded3f70428505eabbf1f6d7b5f61196a7366ef20757103d276ad0ed336c35ada',
    'gloves01': 'ecdaee1d02749d17352791d415cb622a883350cc8a4b90eda3725aef35d9afb2',
    'suits02': '437f4d7ab92b698c1fb1047e7d62b22c11f195b2473e936118661dc8e6b7eb7a',
    'skins01': '7495ab99287053bd19ff1636114e64b608994d9f7437fea6cc75ea387f96dba9',
    'skins02': '1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae',
}
HAVEN = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{0}/{0}_{1}_1k.jpg'

def fetch(url, to):
    if os.path.exists(to): return to
    q = urllib.request.Request(url, headers={'User-Agent': 'hero-maker'})
    with urllib.request.urlopen(q) as r, open(to + '.part', 'wb') as f: f.write(r.read())
    os.replace(to + '.part', to); return to

def packs():
    for p, right in PACKS.items():
        d = os.path.join(paths.PACKS, p); half = d + '.part'
        if os.path.isdir(d): continue
        z = fetch(PACK_URL.format(p), os.path.join(paths.WORK, p + '.zip'))
        with open(z, 'rb') as f: got = hashlib.file_digest(f, 'sha256').hexdigest()
        if got != right: sys.exit(f'{z} is not the file this was built with (sha256 {got}). If it was cut off, move it away and run again. If the pack changed, read its licences before trusting it.')
        shutil.rmtree(half, ignore_errors=True)  # only ever our own half-unpacked copy
        with zipfile.ZipFile(z) as f: f.extractall(half)
        os.replace(half, d)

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
