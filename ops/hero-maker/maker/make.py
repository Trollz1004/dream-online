"""python make.py NAME [--body] [--ship]
Builds heroes/NAME.json into one animated .glb. --body makes the body again, --ship copies the result into the game."""
import ast, glob, json, operator, os, shutil, subprocess, sys
import paths

OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def measure(text, marks):
    """'waist+0.02' to a number, from the hero's own body marks. Anything else comes back as it was."""
    def go(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
        if isinstance(n, ast.Name): return marks[n.id]
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub): return -go(n.operand)
        if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](go(n.left), go(n.right))
        raise ValueError
    try: return go(ast.parse(text, mode='eval').body)
    except (SyntaxError, ValueError, KeyError): 
        if any(c in text for c in '+*/') : raise ValueError(f'cannot read the measure "{text}"')
        return text
def settle(v, marks):
    if isinstance(v, str): return measure(v, marks)
    if isinstance(v, list): return [settle(x, marks) for x in v]
    return v

CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Roll', 'Spell_Simple_Shoot', 'Punch_Cross', 'Hit_Chest', 'Death01', 'Dance_Loop', 'Idle_Talking_Loop']
COLOURS = dict(coat='1d2a3a', leather='14161c', plate='59626c', cloth='1b1f27', suit='23272d', wood='6b4a2c', trim='d0a257', thread='d0a257', skin='f0d6c8', brows='20120d')
KEEP = dict(trim=.40, leather=.48, cloth=.6, coat=.55, seam=.5, eyes=.35, skin=.6, plate=.55, hair=.75)

def materials(look, tx):
    C = {**COLOURS, **look.get('colours', {})}; T = paths.TEX + '/'
    def pbr(col, metal, rough):
        h = int(col, 16); return {'baseColorFactor': [(((h >> q) & 255) / 255) ** 2.2 for q in (16, 8, 0)] + [1], 'metallicFactor': metal, 'roughnessFactor': rough}
    M = {'skin': dict(tex=tx['skin'], pbrMetallicRoughness=pbr(C['skin'], 0, .5)),
         'eyes': dict(tex=tx['eye'], pbrMetallicRoughness={'metallicFactor': 0, 'roughnessFactor': .08}),
         'brows': dict(tex=tx['brow'], alphaMode='BLEND', pbrMetallicRoughness=pbr(C['brows'], 0, .8)),
         'lashes': dict(tex=T + 'lash.png', alphaMode='BLEND', doubleSided=True, pbrMetallicRoughness=pbr('20120d', 0, .8))}
    if 'hair' in tx: M['hair'] = dict(tex=tx['hair'], alphaMode='MASK', alphaCutoff=.45, doubleSided=True, pbrMetallicRoughness={'metallicFactor': 0, 'roughnessFactor': .5})
    for n, t, m, r in (('coat', 'leather', 0, .95), ('wood', 'leather', 0, .75), ('leather', 'leather', 0, .8), ('plate', 'metal', 1, 1.)):
        M[n] = dict(nrm=f'{T}{t}_n.jpg', mr=f'{T}{t}_mr.jpg', doubleSided=True, pbrMetallicRoughness=pbr(C[n], m, r))
    M['cloth'] = dict(nrm=T + 'weave_n.png', doubleSided=True, pbrMetallicRoughness=pbr(C['cloth'], 0, .88))
    M['suit'] = dict(nrm=T + 'mail_n.png', pbrMetallicRoughness=pbr(C['suit'], .75, .5))
    M['trim'] = dict(pbrMetallicRoughness=pbr(C['trim'], 1, .34)); M['seam'] = dict(pbrMetallicRoughness=pbr(C['thread'], 1, .35))
    M['feather'] = dict(doubleSided=True, pbrMetallicRoughness=pbr('9fd9e8', 0, .8))
    for n, r in (('band', .5), ('panel', .36)): M[n] = dict(tex=f'{T}{n}_s.png', alphaMode='MASK', alphaCutoff=.3, doubleSided=True, pbrMetallicRoughness=pbr(C['thread'], 1, r))
    return M

def head_textures(name, look, head, brows):
    import tex
    from PIL import Image
    one = lambda p: (sorted(glob.glob(os.path.join(paths.PACKS, p))) or [sys.exit('missing: ' + p)])[0]
    out = {'skin': f'{paths.TEX}/{name}_skin.jpg'}
    tex.head_skin(head, one(look['skin']), out['skin'])
    small = lambda src, to: os.path.exists(to) or Image.open(src).convert('RGBA').resize((512, 512), Image.LANCZOS).save(to)
    out['eye'] = f"{paths.TEX}/eye_{look['eyes']}.png"; small(one(f"makehuman_system_assets/eyes/materials/{look['eyes']}.png"), out['eye'])
    out['brow'] = f'{paths.TEX}/{brows}.png'; small(one(f'makehuman_system_assets/eyebrows/{brows}/*.png'), out['brow']); small(one('makehuman_system_assets/eyelashes/eyelashes02/*.png'), paths.TEX + '/lash.png')
    if look.get('hair'):
        raw = f'{paths.TEX}/{name}_hair.png'; out['hair'] = f'{paths.TEX}/{name}_hair_s.png'
        tex.hair(one(look['hair']), raw, *look['hair_colours']); Image.open(raw).resize((512, 512), Image.LANCZOS).quantize(64, method=Image.Quantize.FASTOCTREE).save(out['hair'])
    return out

def main():
    name = sys.argv[1]; S = json.load(open(f'{paths.HERE}/heroes/{name}.json'))
    if '--body' in sys.argv or not os.path.exists(f'{paths.WORK}/{name}.blend'):
        subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'body.py'), name], check=True)
    import bpy, parts, exp
    k = parts.Kit(name); J = k.J; X = {}
    tx = head_textures(name, S['look'], bpy.data.objects['T_body'], S['body']['assets']['brows'][0].split('/')[2]); parts.person(k, None, None)
    marks = dict(hips=J['DEF-hips'].z, neck=J['DEF-neck'].z, shoulder=J['DEF-upper_arm.L'].z, elbow_x=J['DEF-forearm.L'].x, hand_x=J['DEF-hand.L'].x, knee=J['DEF-shin.L'].z)
    marks['waist'] = marks['hips'] + S.get('waist', .075)
    for part, kw in S['parts']:
        f = getattr(parts, part); kw = {a: parts.V(settle(v, marks)) if a in ('p0', 'p1', 'c') else settle(v, marks) for a, v in kw.items()}
        if part in parts.NEEDS_BONES: kw['extra'] = X
        f(k, **kw)
    parts.base(k, .10)
    keep = {**KEEP, **S.get('keep', {})}
    for o in list(k.out):
        r = keep.get(o['mat'])
        if r and r < 1 and len(o.data.polygons) > 60 and not o.get('whole'): k.mod(o, 'DECIMATE', ratio=r)
    to = os.path.join(paths.OUT, S['file'])
    exp.write(k.out, {n: list(v) for n, v in J.items()}, to, materials(S['look'], tx), X, clips=S.get('clips', CLIPS))
    if '--ship' in sys.argv: shutil.copy(to, os.path.join(paths.MODELS, S['file']))
if __name__ == '__main__': main()
