"""Forges the game screen's metalwork: python forge.py OUT_DIR PIECE day|night [samples]
Pieces: bar, boss, panel. One unit is 100 screen pixels. All shapes are made here in code; nothing is imported."""
import bpy, math, sys, random
OUT, PIECE, WORLD = sys.argv[1:4]
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 96
DAY = WORLD == 'day'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
random.seed(7)

# ---------- materials ----------
def mat(name, base, metal, rough, bump=0.0, scale=9.0, dirt=0.8, edge=None, glow=None, glow_power=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = (*glow, 1); b.inputs['Emission Strength'].default_value = glow_power
    co = n.new('ShaderNodeTexCoord')
    big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = scale * .35; big.inputs['Detail'].default_value = 8
    fine = n.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = scale * 3; fine.inputs['Detail'].default_value = 10
    l.new(co.outputs['Object'], big.inputs['Vector']); l.new(co.outputs['Object'], fine.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB'); l.new(big.outputs['Fac'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].position = .32; ramp.color_ramp.elements[1].position = .7
    ramp.color_ramp.elements[0].color = (*[c * .5 for c in base], 1); ramp.color_ramp.elements[1].color = (*base, 1)
    colour = ramp.outputs['Color']
    if dirt:
        ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .16; ao.samples = 8
        p = n.new('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = 1.6; l.new(ao.outputs['AO'], p.inputs[0])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (.008, .006, .005, 1)
        l.new(p.outputs[0], mx.inputs['Factor']); l.new(colour, mx.inputs['B']); colour = mx.outputs['Result']
    if edge:  # worn bright where hands and blades have rubbed it
        bv = n.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = .035; bv.samples = 6
        g = n.new('ShaderNodeNewGeometry'); d = n.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'
        l.new(bv.outputs[0], d.inputs[0]); l.new(g.outputs['Normal'], d.inputs[1])
        r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .995; r.inputs['From Max'].default_value = .86
        l.new(d.outputs['Value'], r.inputs['Value'])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['B'].default_value = (*edge, 1)
        l.new(r.outputs[0], mx.inputs['Factor']); l.new(colour, mx.inputs['A']); colour = mx.outputs['Result']
    l.new(colour, b.inputs['Base Color'])
    rr = n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough - .12; rr.inputs['To Max'].default_value = rough + .2
    l.new(fine.outputs['Fac'], rr.inputs['Value']); l.new(rr.outputs[0], b.inputs['Roughness'])
    if bump:
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .03
        ad = n.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 1.6
        l.new(big.outputs['Fac'], ad.inputs[0]); l.new(fine.outputs['Fac'], ad.inputs[2]); l.new(ad.outputs[0], bp.inputs['Height'])
        l.new(bp.outputs[0], b.inputs['Normal'])
    return m

IRON = mat('iron', (.075, .068, .064) if DAY else (.05, .062, .072), 1, .38, .22, 16, .8, edge=(.42, .33, .25) if DAY else (.30, .42, .48))
TRIM = mat('trim', (.86, .50, .16) if DAY else (.50, .66, .72), 1, .27, .22, 12, .9)
STONE = mat('stone', (.105, .085, .066) if DAY else (.055, .072, .082), 0, .82, 1.0, 6, .7, edge=(.27, .21, .15) if DAY else (.15, .21, .24))
PIT = mat('pit', (.012, .010, .009), 0, .7, .4, 10, .5)
CORAL = mat('coral', (.75, .16, .07), 0, .08, 0, 5, 0, glow=(1.0, .13, .04), glow_power=.22 if DAY else .55)
BONE = mat('horn', (.020, .016, .015), .2, .26, .25, 14, .6, edge=(.32, .06, .03))

# ---------- shapes ----------
def add(name, verts, faces, m, bevel=0.0, seg=3):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); me.materials.append(m)
    if bevel:
        k = o.modifiers.new('b', 'BEVEL'); k.width = bevel; k.segments = seg; k.limit_method = 'ANGLE'
        for p in me.polygons: p.use_smooth = True
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    return o

def plate(pts, z0, z1, m, bevel=.03):
    """A flat shape cut from pts (counter-clockwise), standing from z0 to z1."""
    n = len(pts); v = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
    f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add('plate', v, f, m, bevel)

def box(cx, cy, w, h, z0, z1, m, bevel=.03, cut=0.0):
    a, b, c = w / 2, h / 2, cut
    p = [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)] if c else [(-a, -b), (a, -b), (a, b), (-a, b)]
    return plate([(cx + x, cy + y) for x, y in p], z0, z1, m, bevel)

def frame(cx, cy, w, h, t, z0, z1, m, bevel=.02, cut=0.0):
    def ring(w, h, c):
        a, b = w / 2, h / 2
        p = [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)] if cut else [(-a, -b), (a, -b), (a, b), (-a, b)]
        return [(cx + x, cy + y) for x, y in p]
    o, i = ring(w, h, cut), ring(w - 2 * t, h - 2 * t, max(.001, cut - t * .5)); n = len(o)
    v = [(x, y, z) for z in (z0, z1) for r in (o, i) for x, y in r]; f = []
    for k in range(n):
        j = (k + 1) % n
        f += [(k, j, 2 * n + j, 2 * n + k), (n + j, n + k, 3 * n + k, 3 * n + j), (2 * n + k, 2 * n + j, 3 * n + j, 3 * n + k), (j, k, n + k, n + j)]
    return add('frame', v, f, m, bevel)

def rod(pts, m, z=.2, closed=False):
    """A bent bar: pts are (x, y, thickness) or (x, y, thickness, lift)."""
    c = bpy.data.curves.new('rod', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 5; c.resolution_u = 10; c.use_fill_caps = True
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.order_u = 4; s.use_endpoint_u = not closed; s.use_cyclic_u = closed
    for p, q in zip(s.points, pts):
        p.co = (q[0], q[1], z + (q[3] if len(q) > 3 else 0), 1); p.radius = q[2]
    o = bpy.data.objects.new('rod', c); S.collection.objects.link(o); c.materials.append(m)
    return o

def scroll(x, y, size, a0, turn, m, z=.2, thick=.045, coils=1.35, stem=1.0):
    """A leaf scroll: a stem that sweeps out from (x, y) at angle a0 and coils to a bud."""
    pts = []; ex, ey = x + math.cos(a0) * size * stem, y + math.sin(a0) * size * stem
    for k in range(5):
        t = k / 4; b = math.sin(t * math.pi) * size * .16 * -turn
        pts.append((x + (ex - x) * t - math.sin(a0) * b, y + (ey - y) * t + math.cos(a0) * b, thick * (.25 + .75 * t)))
    R = size * .36; cx, cy = ex - math.sin(a0) * R * turn, ey + math.cos(a0) * R * turn
    for k in range(1, 23):
        t = k / 22; a = a0 - turn * math.pi / 2 + turn * coils * 2 * math.pi * t; r = R * (1 - .82 * t)
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r, thick * (1 - .45 * t)))
    rod(pts, m, z)
    ball(pts[-1][0], pts[-1][1], z, thick * 1.35, m)

def ball(x, y, z, r, m, sz=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=r, location=(x, y, z)); o = bpy.context.object
    o.scale.z = sz; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o

def ring(x, y, R, r, m, z=.2, flat=1.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=160, minor_segments=24, location=(x, y, z)); o = bpy.context.object
    o.scale.z = flat; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o

def blade(x, y, a, length, width, bend, m, z=.12, h=.13):
    """A tapering ridge-backed point, like a ray of light beaten out of metal."""
    n = 14; v = []; f = []
    for k in range(n + 1):
        t = k / n; c = bend * t * t; w = width * (1 - t) ** .8 * (1 + .35 * math.sin(t * math.pi)); 
        px = x + math.cos(a) * length * t - math.sin(a) * c; py = y + math.sin(a) * length * t + math.cos(a) * c
        nx, ny = -math.sin(a), math.cos(a)
        v += [(px + nx * w, py + ny * w, z), (px, py, z + h * (1 - t * .75)), (px - nx * w, py - ny * w, z)]
    for k in range(n):
        i = 3 * k; f += [(i + 1, i, i + 3, i + 4), (i + 2, i + 1, i + 4, i + 5)]
    return add('blade', v, f, m)

def eye(x, y, s, z=.3):
    """The waking eye: two lids of trim around a coral iris."""
    up = [(x + s * (t * 2 - 1), y + s * .52 * math.sin(math.pi * t), s * (.05 + .07 * math.sin(math.pi * t))) for t in [i / 8 for i in range(9)]]
    rod(up, TRIM, z); rod([(px, 2 * y - py, r * .8) for px, py, r in up], TRIM, z)
    ball(x, y, z - .02, s * .38, CORAL, .55); ball(x, y, z + s * .17, s * .15, PIT, .5); ring(x, y, s * .40, s * .06, IRON, z + .02)
    for k in range(-2, 3): blade(x + k * s * .33, y + s * (.60 - .07 * k * k), math.pi / 2 - k * .33, s * (.95 - .15 * abs(k)), s * .10, 0, TRIM, z - .06, .07)

a0 = lambda d: 0 if d > 0 else math.pi

def bar():
    W, H = 10.8, 2.3; oy = -.07
    # the slab
    box(0, -.37, 6.5, .98, -.25, .06, STONE, .05, .16); frame(0, -.37, 6.62, 1.10, .10, -.2, .20, IRON, .025, .20); frame(0, -.37, 6.36, .84, .025, 0, .13, TRIM, .008, .10)
    for i in range(7):
        x = (i - 3) * .86
        box(x, -.37, .76, .76, .02, .07, PIT, .01); frame(x, -.37, .84, .84, .075, .02, .24, IRON, .022, .07); frame(x, -.37, .71, .71, .022, .05, .235, TRIM, .008, .02)
        for sx in (-1, 1):
            for sy in (-1, 1): ball(x + sx * .375, -.37 + sy * .375, .22, .036, TRIM, .7)
    # the crest
    plate([(-.95, .14), (.95, .14), (.62, .27), (.34, .47), (0, .54), (-.34, .47), (-.62, .27)], -.1, .16, IRON, .03); eye(0, .30, .27, .30)
    for d in (-1, 1):
        a = 0 if d > 0 else math.pi
        scroll(d * .42, .24, .62, a + d * .10, d, TRIM, .2, .036); scroll(d * 1.0, .20, .55, a + d * .05, d, TRIM, .17, .030); scroll(d * 1.55, .19, .42, a, d, TRIM, .15, .024)
    # the cradles
    for d in (-1, 1):
        x = d * 4.15
        ring(x, oy, .75, .085, IRON, .15, 1.2); ring(x, oy, .845, .03, TRIM, .17); ring(x, oy, .665, .022, TRIM, .2)
        for k in range(24):
            a = k * math.pi / 12; ball(x + math.cos(a) * .75, oy + math.sin(a) * .75, .255, .021, TRIM)
        # the arm that ties cradle and slab together
        for s, t in ((1, .10), (-1, .085)):
            rod([(d * 3.22, -.37 + s * .36, t), (d * 3.38, -.37 + s * .40, t * 1.05), (d * 3.5, -.30 + s * .30, t), (d * 3.62, oy + s * .42, t * .7)], IRON, .1)
        scroll(d * 2.35, .19, .50, a0(d), d, TRIM, .16, .030)
        if d < 0:  # dawn: rays
            for k in range(15):
                a = math.radians(55 + k * 15); L = (.38, .22)[k % 2]
                blade(x + math.cos(a) * .80, oy + math.sin(a) * .80, a, L * (1 if a < math.pi * 1.35 else .7), .085, .07, TRIM if k % 2 == 0 else IRON, .06, .15)
        else:  # night: a crescent
            for m, R0, R1, off, z in ((IRON, 1.13, .98, .20, .0), (TRIM, 1.075, .985, .135, .09)):
                o1 = [(x + math.cos(t) * R0, oy + math.sin(t) * R0) for t in [math.radians(k) for k in range(-104, 105, 4)]]
                e = o1[-1]; i1 = []
                for k in range(1, 40):  # the inner edge bends less than the outer one, so both horns run to a point
                    t = math.radians(104 - k * 208 / 40); f = math.cos((k / 40 - .5) * math.pi)
                    i1.append((x + math.cos(t) * (R0 - (R0 - .80) * f), oy + math.sin(t) * (R0 - (R0 - .80) * f)))
                plate(o1 + i1, z - .1, z + .10, m, .015)
            for k in range(5):
                t = math.radians(-44 + k * 22); ball(x + math.cos(t) * .965, oy + math.sin(t) * .965, .20, .034 + .014 * (2 - abs(k - 2)), CORAL if k == 2 else TRIM, .8)
        for a in (-118, -62): # two claws hold the glass from below
            r = math.radians(a); blade(x + math.cos(r) * .80, oy + math.sin(r) * .80, r + math.pi, .30, .085, .05 * d, IRON, .2, .16)
    return W, H

def boss():
    W, H = 6.4, 1.7
    box(0, -.02, 4.7, .74, -.25, .02, STONE, .05, .14); frame(0, -.02, 4.84, .88, .085, -.2, .16, IRON, .025, .18)
    box(0, -.20, 4.42, .24, 0, .05, PIT, .01); frame(0, -.20, 4.54, .36, .055, 0, .2, IRON, .02, .05); frame(0, -.20, 4.45, .27, .018, .03, .2, TRIM, .006, .02)
    for d in (-1, 1):
        a = 0 if d > 0 else math.pi
        # his horns, one at each end
        n = 9; rod([(d * (2.38 + .42 * math.sin(t * 2.2)), -.12 + .74 * t ** 1.05, .13 * (1 - t) ** .75 + .004) for t in [i / n for i in range(n + 1)]], BONE, .16)
        rod([(d * (2.42 + .52 * math.sin(t * 1.9)), -.2 - .06 * t + .26 * t * t, .10 * (1 - t) ** .75 + .004) for t in [i / n for i in range(n + 1)]], BONE, .13)
        ball(d * 2.40, -.16, .24, .10, CORAL, .7); ring(d * 2.40, -.16, .125, .035, TRIM, .22)
        scroll(d * .30, -.46, .46, a, -d, TRIM, .14, .026); scroll(d * .75, -.46, .36, a, -d, TRIM, .12, .020)
    plate([(-.34, -.44), (0, -.60), (.34, -.44), (0, -.36)], 0, .16, IRON, .02); ball(0, -.47, .17, .055, CORAL, .7)
    return W, H

def panel():
    W = H = 3.0
    box(0, 0, 2.72, 2.72, -.25, -.08, STONE, .04, .16); frame(0, 0, 2.80, 2.80, .07, -.2, .12, IRON, .02, .2); frame(0, 0, 2.60, 2.60, .018, -.1, .05, TRIM, .006, .14)
    for sx in (-1, 1):
        for sy in (-1, 1):
            a = math.atan2(sy, sx); cx, cy = sx * 1.27, sy * 1.27
            plate([(cx + math.cos(a + k * math.pi / 2) * .17, cy + math.sin(a + k * math.pi / 2) * .17) for k in range(4)], 0, .18, IRON, .02)
            ball(cx, cy, .18, .062, CORAL if sy > 0 and sx < 0 else TRIM, .7)
            for ang, t in ((math.pi if sx > 0 else 0, sx * sy), (-math.pi / 2 if sy > 0 else math.pi / 2, -sx * sy)):
                scroll(cx + math.cos(ang) * .14, cy + math.sin(ang) * .14, .30, ang, t, TRIM, .12, .024)
    return W, H

# ---------- skill icons ----------
def ink(name, c, power=.35, metal=.85): return mat(name, tuple(x * .8 for x in c), metal, .24, .10, 14, .8, edge=tuple(min(1, x * 1.3 + .25) for x in c), glow=c, glow_power=power)
def fang():
    a = ink('a', (.16, .40, .85), .10); b = ink('b', (.02, .16, .80), .8)
    blade(-.34, -.36, math.radians(30), .86, .16, .36, a, .1, .30); blade(-.36, -.16, math.radians(42), .66, .06, .28, b, 0, .1); blade(-.16, -.42, math.radians(17), .66, .06, .30, b, 0, .1)
    ring(-.31, -.34, .13, .035, TRIM, .16, .8); ball(-.31, -.34, .26, .07, CORAL, .7)
def viper():
    for d in (-1, 1):
        m = ink('v%d' % d, (.02, .42, .44) if d < 0 else (.10, .62, .40), .10)
        rod([(d * .36, -.44, .015), (d * .33, -.30, .05), (-d * .08, -.20, .072), (-d * .22, -.06, .078), (d * .02, .05, .074), (d * .20, .11, .066), (d * .22, .22, .06)], m, .1 + .07 * d)
        hx, hy, z = d * .22, .21, .12 + .07 * d; q = [(-.05, -.04), (.05, -.04), (.12, .06), (.09, .15), (.03, .24), (-.03, .24), (-.09, .15), (-.12, .06)]
        c, k = math.cos(-d * .75), math.sin(-d * .75); at = lambda p: (hx + p[0] * c - p[1] * k, hy + p[0] * k + p[1] * c)
        plate([at(p) for p in q], z, z + .12, m, .035)
        for e in (-1, 1): ball(*at((e * .055, .10)), z + .12, .026, CORAL, .8)
        for e in (-1, 1): x, y = at((e * .025, .22)); blade(x, y, math.pi / 2 - d * .75, .13, .018, 0, TRIM, z + .03, .04)
def whirl():
    m = ink('w', (.10, .60, .26), .10); k2 = ink('w2', (.01, .30, .14), .6)
    for k in range(5):
        a = k * math.tau / 5; blade(math.cos(a) * .07, math.sin(a) * .07, a, .37, .12, .24, m, .08, .22); blade(math.cos(a + .5) * .10, math.sin(a + .5) * .10, a + .5, .33, .05, .24, k2, 0, .06)
    ring(0, 0, .12, .035, TRIM, .2); ball(0, 0, .22, .075, CORAL, .8)
def lunge():
    g = ink('g', (.95, .55, .12), .08); s2 = ink('s', (.80, .22, .02), .8)
    a = math.radians(45)
    pts = [(math.cos(t) * .40, math.sin(t) * .40) for t in [math.radians(k) for k in range(95, 356, 9)]]; pts += [(.07 + math.cos(t) * .33, .07 + math.sin(t) * .33) for t in [math.radians(k) for k in range(340, 109, -9)]]
    plate(pts, 0, .06, s2, .015)
    rod([(-.42, -.42, .024), (0, 0, .030), (.12, .12, .034)], TRIM, .2); blade(.08, .08, a, .50, .15, 0, g, .16, .30)
    for d in (-1, 1): blade(.10, .10, a + d * 1.75, .24, .06, -d * .08, g, .16, .16)
def flame():
    for sz, c, p, z in ((1, (.62, .03, .01), .5, 0), (.74, (.95, .20, .01), .9, .10), (.46, (1.0, .58, .10), 1.3, .2)):
        m = ink('f%d' % (sz * 10), c, p, .1)
        key = [(0, 0), (.17, .02), (.30, .12), (.35, .28), (.30, .44), (.19, .60), (.22, .44), (.15, .40), (.13, .54), (.06, .74), (-.08, .90), (-.03, .70), (-.10, .56), (-.18, .50), (-.21, .64), (-.24, .48), (-.33, .34), (-.34, .20), (-.26, .07), (-.13, .01)]
        pts = []
        for i in range(len(key)):  # round the licks of flame, keep their tips
            p0, p1, p2, p3 = (key[(i + o) % len(key)] for o in (-1, 0, 1, 2))
            for u in (0, .25, .5, .75): pts.append(tuple(.5 * (2 * p1[q] + (p2[q] - p0[q]) * u + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u * u + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * u ** 3) for q in (0, 1)))
        plate([(x * sz, -.44 + (1 - sz) * .06 + y * sz) for x, y in pts], z, z + .09, m, .025)
def oath():
    m = ink('o', (.62, .40, .24), .02, .1); r2 = ink('o2', (.90, .05, .03), .9)
    rod([(-.42, .12, .018), (-.38, -.10, .045), (-.24, -.27, .075), (-.02, -.30, .11), (.13, -.16, .15), (.17, -.04, .19)], m, .12)
    ring(.17, -.03, .165, .036, TRIM, .30); ball(.17, -.03, .22, .15, PIT, .3); ring(-.25, -.27, .075, .03, TRIM, .2)
    for k in range(3):
        R = .24 + k * .10; rod([(.17 + math.cos(t) * R, -.03 + math.sin(t) * R, .030 - .005 * k) for t in [math.radians(48 + j * 12) for j in range(7)]], r2, .1)
def roll():
    m = ink('r', (.78, .80, .82), .22, .4); d2 = ink('r2', (.85, .30, .10), .7)
    rod([(math.cos(t) * .27 + .04, math.sin(t) * .27, .03 + .055 * k / 11) for k, t in enumerate([math.radians(-140 - k * 20) for k in range(12)])], m, .12)
    x, y = .31, -.02; plate([(x - .19, y + .02), (x, y - .30), (x + .19, y + .02), (x, y - .04)], .06, .24, m, .05)
    for k in range(3): rod([(math.cos(u) * (.36 + k * .055) + .04, math.sin(u) * (.36 + k * .055), .018) for u in [math.radians(158 + j * 10 + k * 10) for j in range(6)]], d2, 0)
def guard():
    m = ink('g', (.30, .42, .50), .05); d = ink('g2', (.04, .20, .30), .5)
    half = [(0, .44), (.16, .36), (.36, .34), (.37, .06), (.28, -.18), (.14, -.36), (0, -.47)]
    full = lambda k: [(x * k, y * k) for x, y in half] + [(-x * k, y * k) for x, y in half[-2:0:-1]]
    plate(full(1), 0, .14, TRIM, .04); plate(full(.84), .06, .20, m, .05); plate(full(.52), .16, .26, d, .03)
    for k in range(4): blade(0, 0, k * math.pi / 2, (.30, .24, .34, .24)[k], .045, 0, TRIM, .24, .10)
    ball(0, 0, .32, .085, CORAL, .8); ring(0, 0, .10, .026, TRIM, .32)
def rise():
    m = ink('u', (.95, .62, .22), .12); t = ink('u2', (.85, .16, .02), .9)
    for k, w in ((0, .12), (1, .07), (2, .04)):
        R = .62 + k * .09; pts = [(-.40 + math.cos(a) * R, .30 + math.sin(a) * R, .012 + w * .42 * math.sin(math.pi * j / 15)) for j, a in enumerate([math.radians(-78 + j * 6.2) for j in range(16)])]; rod(pts, t, .04 * (2 - k))
    a = math.radians(68); blade(.02, -.12, a, .60, .10, 0, m, .2, .26)
    rod([(-.13, -.06, .03), (.17, -.18, .03)], TRIM, .26); rod([(.02, -.12, .036), (-.10, -.42, .036)], TRIM, .22); ball(-.11, -.44, .24, .06, CORAL, .8)
def ram():
    m = ink('p', (.46, .44, .42), .03); h = ink('p2', (.95, .32, .06), .9)
    for k in range(3):
        R = .30 - k * .075; y = .16 - k * .17
        pts = [(math.cos(a) * R * 1.15 - .10, y + math.sin(a) * R) for a in [math.radians(200 - j * 20) for j in range(12)]]; plate(pts, .20 - k * .07, .34 - k * .07, m if k != 1 else TRIM, .05)
    blade(-.12, .36, math.radians(75), .16, .05, 0, TRIM, .22, .12)
    for k in range(3): blade(.27, .20 - k * .20, math.radians(24 - k * 24), .22, .07, 0, h, .1, .16)
    ball(-.10, .16, .36, .06, CORAL, .7)

W, H = (globals()[PIECE]() or (1, 1))
# ---------- light: the world this screen is dreamed in ----------
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links
bg = next(x for x in n if x.type == 'BACKGROUND'); co = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); rp = n.new('ShaderNodeValToRGB'); ad = n.new('ShaderNodeMapRange')
ad.inputs['From Min'].default_value = -1; l.new(co.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['Y'], ad.inputs['Value']); l.new(ad.outputs[0], rp.inputs['Fac']); l.new(rp.outputs[0], bg.inputs['Color'])
e = rp.color_ramp.elements; e[0].position = .15; e[1].position = .95
if DAY: e[0].color = (.05, .016, .008, 1); e[1].color = (1.0, .74, .45, 1); m = e.new(.55); m.color = (.10, .075, .06, 1)
else: e[0].color = (.09, .022, .010, 1); e[1].color = (.40, .78, .92, 1); m = e.new(.55); m.color = (.030, .055, .070, 1)
bg.inputs['Strength'].default_value = .9
def area(x, y, z, size, power, colour):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = power; d.color = colour; o = bpy.data.objects.new('a', d); S.collection.objects.link(o); o.location = (x, y, z)
    c = o.constraints.new('TRACK_TO'); t = bpy.data.objects.new('t', None); S.collection.objects.link(t); t.location = (x * .5, 0, 0); c.target = t; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
key = (1, .80, .55) if DAY else (.62, .88, 1)
for x in ((-3.5, 1.5) if W > 5 else (-1.5,)): area(x, 3.4, 3.2, 1.6, 330 if W > 5 else 170 if W > 1 else 60, key)
area(W * .4, -2.6, 1.6, 1.4, 90 if W > 1 else 40, (1, .36, .16))
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(W, H) if W > 1 else 1.12; co = bpy.data.objects.new('c', c); S.collection.objects.link(co); co.location = (0, 0, 10); S.camera = co
r = S.render; r.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMPLES; S.cycles.use_denoising = True; r.film_transparent = True
r.resolution_x = round(W * 200 if W > 1 else 256); r.resolution_y = round(H * 200 if W > 1 else 256); r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = f'{OUT}/{PIECE}-{WORLD}.png'
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'
bpy.ops.render.render(write_still=True)
