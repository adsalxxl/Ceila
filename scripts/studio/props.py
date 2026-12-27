# The things around the necklace, each on the empty table: blender -b --factory-startup --python scripts/studio/props.py -- [--only dish,spool] [--samples 96] [--px 80]
# Writes out/props/<name>.png (picture), <name>.table.png (its shade on the table) and <name>.json. Then: node scripts/studio/develop.mjs props
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *

def mats():
    m, t, b, o = new('ceramic'); I = b.inputs; I['Base Color'].default_value = lin('#e6dbd1'); I['Roughness'].default_value = .38; I['Coat Weight'].default_value = .8; I['Coat Roughness'].default_value = .09; I['Subsurface Weight'].default_value = .08; I['Subsurface Radius'].default_value = (.5, .3, .2)
    m, t, b, o = new('satin'); I = b.inputs; I['Base Color'].default_value = lin('#e8adb3'); I['Roughness'].default_value = .34; I['Specular IOR Level'].default_value = 1.0; I['Specular Tint'].default_value = lin('#ffd9da'); I['Sheen Weight'].default_value = .35; I['Sheen Roughness'].default_value = .4; I['Sheen Tint'].default_value = lin('#ffc9cd')
    w = t.nodes.new('ShaderNodeTexWave'); uv = t.nodes.new('ShaderNodeUVMap'); w.inputs['Scale'].default_value = 260; w.wave_type = 'BANDS'; t.links.new(uv.outputs[0], w.inputs['Vector']); bump(t, b, w.outputs[0], .06, .01)
    m, t, b, o = new('fruit'); I = b.inputs; L = t.links.new; n = tex(t, 1.1, 5); L(ramp(t, n, [(.25, '#520716'), (.52, '#6a0a1a'), (.80, '#86101f')]), I['Base Color']); I['Specular IOR Level'].default_value = 0; gl = t.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .2; gl.inputs['Color'].default_value = (1, .30, .34, 1); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .065; L(b.outputs[0], mx.inputs[1]); L(gl.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); I['Subsurface Weight'].default_value = .12; I['Subsurface Radius'].default_value = (.5, .06, .04); I['Subsurface Scale'].default_value = .4; bump(t, b, tex(t, 9, 3), .04, .03)
    m, t, b, o = new('stalk'); I = b.inputs; c = t.nodes.new('ShaderNodeTexCoord'); L = t.links.new; L(ramp(t, tex(t, 2.2, 4), [(.3, '#6f7a2c'), (.6, '#8f9a3e'), (.8, '#a08a45')]), I['Base Color']); I['Roughness'].default_value = .45; bump(t, b, tex(t, 12, 3), .3, .02)
    m, t, b, o = new('bark'); I = b.inputs; I['Base Color'].default_value = lin('#7d5630'); I['Roughness'].default_value = .7; bump(t, b, tex(t, 14, 4), .8, .05)
    m, t, b, o = new('card'); I = b.inputs; I['Base Color'].default_value = lin('#e2dbd3'); I['Roughness'].default_value = .5; I['Coat Weight'].default_value = .25; I['Coat Roughness'].default_value = .2
    m, t, b, o = new('goldthread'); I = b.inputs; I['Base Color'].default_value = lin('#c79a55'); I['Metallic'].default_value = .55; I['Roughness'].default_value = .42; I['Sheen Weight'].default_value = .2
mats(); rnd = random.Random(7)

def dish(e, x=0, y=0, k=1.0, pearls=46, seed=3):
    n = 18; R = 5.6; th = .20
    # profile of the ceramic: flat well, then flutes that rise to a scalloped edge
    def surf(q, a, side):
        w = max(0, min(1, (q - 3.1) / (R - 3.1))); f = abs(cos(a * n / 2)); scal = 1 - .055 * w ** 2.5 * (1 - (1 - (1 - f) ** 2.0) ) - .0
        rad = q * (1 + w ** 3 * (.045 * (1 - 2 * (1 - (1 - abs(sin(a * n / 2))) ** .0 if False else 0)) ) ); lobe = abs(sin(a * n / 2)) ** .62      # 1 in the middle of a petal, 0 at the fold
        rad = q * (1 - .075 * w ** 2 * (1 - lobe)); z = .16 + 1.35 * w ** 1.55 - .30 * w ** 1.3 * lobe * (1 - .45 * w)
        if side < 0: z -= th * (1 - .25 * w) + (.0 if w > 0 else 0); z = max(.0, z)
        return rad * cos(a), rad * sin(a), z
    qs = list(np.linspace(0, 3.0, 8)) + list(np.linspace(3.1, R, 34)); pr = [(q, 1) for q in qs] + [(R + .055, .5), (R + .055, 0)] + [(q, -1) for q in qs[::-1]]
    def f(u, v):
        q, sd = pr[round(u * (len(pr) - 1))]; a = v * 2 * pi
        if sd == 1 or sd == -1: return surf(q, a, sd)
        A = surf(R, a, 1); B = surf(R, a, -1); g = 1.010; return (A[0] * g, A[1] * g, A[2] * (.35 + .3 * (sd * 2)) + B[2] * (.65 - .3 * (sd * 2)))
    g = empty('dish'); g.parent = e; g.location = (x, y, 0); g.scale = (k,) * 3
    o = obj('dish', cached('dish', lambda: grid(len(pr), 432, f, False, True)), 'ceramic', g); 
    # pearls roll into the well and come to rest by themselves
    rn = random.Random(seed); rest = cached(('settle', pearls, seed), lambda: settle(o, pearls, rn))
    for i, (p, rot, r) in enumerate(rest): q = obj('pearl', bead(r, .05, wob=.022, seed=i % 5), 'pearl:dish', g, p, (rot[0], (rot[1] - 3) * .22, rot[2])); c = rn.random(); q.color = (c, c, c, 1)
    return g
def settle(dishobj, count, rn):
    """a small, exact enough ball physics: gravity, contact with each other and with the bowl"""
    r = np.array([rn.choice((.50, .50, .47, .44)) for _ in range(count)]); a = np.array([rn.random() * 2 * pi for _ in range(count)]); q = np.array([3.6 * rn.random() ** .5 for _ in range(count)])
    P = np.stack([q * np.cos(a), q * np.sin(a), 1.2 + np.arange(count) * .05], 1)
    floor = lambda d: .16 + 1.2 * np.clip((d - 3.1) / 2.5, 0, 1) ** 1.55
    for it in range(1500):
        P[:, 2] -= .03 * (1 - it / 1700); d = np.hypot(P[:, 0], P[:, 1]); P[:, :2] *= (1 - .0012 * (d > .5))[:, None]
        for _ in range(3):
            D = P[:, None] - P[None]; L = np.linalg.norm(D, axis=2) + np.eye(count) * 99; ov = np.clip(r[:, None] + r[None] - L, 0, None); P += (D / L[..., None] * ov[..., None] * .5).sum(1) * .8
            d = np.hypot(P[:, 0], P[:, 1]); slope = np.where(d > 3.1, .9 * ((d - 3.1) / 2.5).clip(0) ** .55, 0); nz = 1 / np.sqrt(1 + slope ** 2); gap = P[:, 2] - floor(d) - r / nz; h = np.clip(-gap, 0, None) * nz; P[:, 2] += h * nz; P[:, :2] -= (h * nz * slope)[:, None] * P[:, :2] / np.maximum(d, .01)[:, None]
    return [(tuple(p), (rn.random() * 6, rn.random() * 6, rn.random() * 6), float(q)) for p, q in zip(P, r)]

def twisted(pts, r, parent, name='yarn', turns=2.4, material='goldthread'):
    """three strands wound round one another along pts (dense polyline)"""
    P = [Vector(p) for p in pts]; acc = [0]
    for a, b in zip(P, P[1:]): acc.append(acc[-1] + (b - a).length)
    N = int(acc[-1] / (r * .55)); line = []; j = 0
    for i in range(N):
        s = acc[-1] * i / (N - 1)
        while j < len(P) - 2 and acc[j + 1] < s: j += 1
        f = (s - acc[j]) / max(1e-9, acc[j + 1] - acc[j]); line.append((P[j].lerp(P[j + 1], f), (P[j + 1] - P[j]).normalized(), s))
    for k in range(3):
        q = []
        for p, t, s in line: u = t.cross(Vector((0, 0, 1))); u = u.normalized() if u.length > .01 else Vector((1, 0, 0)); v = t.cross(u); a = s / (r * 7.5) * 2 * pi / 1.0 + k * 2 * pi / 3; q.append(p + (u * cos(a) + v * sin(a)) * r * .52)
        obj(name, tube(q, r * .56, res=2), material, parent)
def spline(ctrl, n=200):
    P = [Vector(p) for p in ctrl]; out = []; m = len(P) - 1
    for i in range(n + 1):
        t = i / n * m; k = min(m - 1, int(t)); f = t - k; p = [P[max(0, min(m, k + d))] for d in (-1, 0, 1, 2)]
        out.append(.5 * (2 * p[1] + (p[2] - p[0]) * f + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * f ** 3))
    return out
def spool(e, x=0, y=0, turn=.5, loose=True):
    """lying on its side, its axis in the picture plane; the loose end wanders over the table"""
    g = empty('spool'); g.parent = e; g.location = (x, y, 0); R, H, core = 2.35, 3.5, 1.05; b = empty('body'); b.parent = g; b.rotation_euler = (0, 0, turn); b.location = (0, 0, R)
    def flange(u, v):
        pr = [(.62, .10), (.68, .0), (R - .12, .0), (R - .03, .04), (R, .14), (R - .03, .25), (R - .12, .29), (.9, .29), (.8, .29)]; q = pr[round(u * 8)]; return (q[1], q[0] * cos(v * 2 * pi), q[0] * sin(v * 2 * pi))
    for sx in (-1, 1): o = obj('flange', cached('flange', lambda: grid(9, 128, flange, False, True)), 'card', b, (sx * H / 2, 0, 0)); o.scale = (-sx, 1, 1); q = o.modifiers.new('b', 'BEVEL'); q.width = .03; q.segments = 2
    obj('tube', cached('hub', lambda: grid(2, 96, lambda u, v: ((u - .5) * H, .66 * cos(v * 2 * pi), .66 * sin(v * 2 * pi)), False, True)), 'card', b)
    r = .085; Rw = 1.82; n = int((H - .62) / (r * 1.95)); pts = []; w = H - .66
    for i in range(n * 40 + 1): a = i / 40 * 2 * pi; s = i / (n * 40); pts.append(((s - .5) * w, (Rw + .035 * sin(a * .31) + .03 * sin(s * 23)) * cos(a), (Rw + .035 * sin(a * .31)) * sin(a)))
    twisted(pts, r, b); obj('under', cached('under', lambda: grid(2, 96, lambda u, v: ((u - .5) * (H - .6), (Rw - .06) * cos(v * 2 * pi), (Rw - .06) * sin(v * 2 * pi)), False, True)), 'goldthread', b)
    if loose:
        M = Matrix.Translation((x * 0, 0, R)) @ Euler((0, 0, turn)).to_matrix().to_4x4(); s0 = M @ Vector((w * .30, -Rw * .72, Rw * .69)); s1 = M @ Vector((w * .30, -Rw - .16, .1))
        twisted(spline([s0, s1, (s1.x + .25, s1.y - .35, .35), (s1.x + .9, s1.y - 1.4, r), (s1.x + 1.0, s1.y - 2.9, r), (s1.x + .1, s1.y - 4.2, r), (s1.x - .2, s1.y - 5.5, r), (s1.x + .7, s1.y - 6.6, r), (s1.x + 1.9, s1.y - 7.0, r)], 260), r, g)
    return g
def ribbon(e, ctrl, W=1.25, twist=lambda u: 0, lift=None):
    """satin: a band along ctrl (x, y) whose cross direction turns by twist(u) from standing on its edge to lying flat"""
    L = spline([(x, y, 0) for x, y in ctrl], 260); n = len(L); V = []
    for i, p in enumerate(L):
        u = i / (n - 1); t = (L[min(n - 1, i + 2)] - L[max(0, i - 2)]).normalized(); side = Vector((-t.y, t.x, 0)); a = twist(u); d = side * cos(a) + Vector((0, 0, 1)) * sin(a); up = -side * sin(a) + Vector((0, 0, 1)) * cos(a); c = p + Vector((0, 0, abs(sin(a)) * W + (lift(u) if lift else 0) + .11))
        for j in range(17): s = j / 8 - 1; V.append(tuple(c + d * W * s + up * (.05 * (1 - s * s) + (.045 if abs(s) > .93 else 0)))) 
    F = [(i * 17 + j, i * 17 + j + 1, (i + 1) * 17 + j + 1, (i + 1) * 17 + j) for i in range(n - 1) for j in range(16)]; d = bpy.data.meshes.new('ribbon'); d.from_pydata(V, [], F); uv = d.uv_layers.new(); 
    for l in d.loops: uv.data[l.index].uv = ((l.vertex_index % 17) / 16, (l.vertex_index // 17) / 40)
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); o = obj('ribbon', d, 'satin', e); return o
def roll(turns):
    """lies nearly flat, and rolls over by an angle around each (place, half width, angle)"""
    st = lambda x: x * x * x * (x * (6 * x - 15) + 10)
    return lambda u: .10 + .10 * sin(u * 9) + sum(a * st(max(0, min(1, (u - c + w) / (2 * w)))) for c, w, a in turns)
def cherry(e, x, y, r=1.45, tilt=(.5, .2, 0), seed=1):
    """a real cherry; returns the point where the stalk begins"""
    h = empty('real'); h.parent = e; h.location = (x, y, r * .93); h.rotation_euler = tilt
    def f(u, v):
        a = u * pi; b = v * 2 * pi; q = sin(a); heart_ = 1 + .05 * cos(2 * b) - .035 * math.exp(-((b - pi) / .35) ** 2) * q; z = cos(a) * .93 - .34 * math.exp(-(q / .30) ** 2) * (cos(a) > 0) + .06 * q * q * (cos(a) > 0)
        return (r * q * heart_ * 1.04, 0, 0) if False else (r * q * heart_ * 1.05 * cos(b), r * q * heart_ * sin(b), r * z)
    obj('fruit', cached(('cherry', r), lambda: grid(80, 128, f, False, True)), 'fruit', h)
    M = Matrix.Translation(h.location) @ Euler(tilt).to_matrix().to_4x4(); return M @ Vector((0, 0, r * .56)), M @ Vector((0, 0, r * 1.45))
def stalk(e, ends, join):
    j = Vector(join)
    for (a, b) in ends: m = b.lerp(j, .5) + Vector((.25, .1, .35)); obj('stalk', tube([a, b, m, j], .085, lambda u: 1 + .25 * (1 - u) ** 6 + .5 * u ** 9), 'stalk', e)
    obj('bark', grid(14, 20, lambda u, v: tuple(j + Vector(((.17 + .06 * sin(v * 12 + u * 5)) * sin(u * pi) ** .6 * cos(v * 2 * pi), .30 * (u - .35), .16 * sin(u * pi) ** .6 * sin(v * 2 * pi)))), False, True), 'bark', e)
def scatter(e, items):
    for key, x, y, a, tip in items: o = piece(key); o.parent = e; o.location.x, o.location.y = x, y; o.rotation_euler = (0, tip, a)

def build(name):
    e = empty(name)
    if name == 'dish': dish(e)
    elif name == 'spool': spool(e)
    elif name == 'spool-tidy': spool(e, loose=False)
    elif name == 'ribbon-1': ribbon(e, [(-3.6, 8.6), (-3.3, 5.2), (-1.2, 2.9), (1.9, 2.4), (4.0, .8), (4.4, -2.2), (5.6, -4.6), (8.2, -5.8)], .92, roll([(.10, .2, .9), (.46, .13, pi), (.80, .13, pi)]))
    elif name == 'ribbon-2': ribbon(e, [(-8.2, -2.6), (-6.2, .2), (-3.0, 1.7), (.2, .9), (1.8, -1.6), (4.0, -3.2), (7.4, -2.4)], .95, roll([(.30, .14, pi), (.66, .14, pi)]))
    elif name == 'cherries-1': a = cherry(e, -1.75, 0, 1.5, (-.62, .40, 0)); b = cherry(e, 1.45, -1.05, 1.42, (-.66, .0, 0)); stalk(e, [a, b], (1.5, 5.0, .55))
    elif name == 'cherries-2': a = cherry(e, 0, 0, 1.55, (-.55, .60, 0)); stalk(e, [a], (3.5, 3.6, .35))
    elif name == 'beads-1': scatter(e, [('glass-cherry', 0, 0, .7, .5), ('glass-blush', 1.95, 1.15, 2.1, .3), ('pearl-white-b', 2.75, -1.15, .4, 1.1)])
    elif name == 'beads-2': scatter(e, [('glass-cherry', 0, 0, 2.4, .7), ('small-pearl-white', 1.75, -.7, .3, .4), ('glass-blush', 1.0, -2.0, 1.0, .8)])
    return e
PROPS = {'dish': 84, 'spool': 88, 'ribbon-1': 74, 'ribbon-2': 74, 'cherries-1': 92, 'cherries-2': 92, 'beads-1': 110, 'beads-2': 110}
if __name__ == '__main__':
    only = opt('--only', ','.join(PROPS)).split(','); k = float(opt('--scale', 1)); os.makedirs(OUT + '/props', exist_ok=True); T = table(); cam = camera(); n = C.samples
    for name in only:
        PX = PROPS[name] * k; e = build(name); parts = [o for o in tree(e) if o.type != 'EMPTY']; lo, hi = bounds(parts); h = hi[2]; r = [lo[0] - .4, lo[1] - .6 - h * .85, hi[0] + .6 + h * .92, hi[1] + .4]
        T.visible_camera = False; ortho(cam, *r, PX, f'{OUT}/props/{name}.png', n); T.visible_camera = True
        for o in parts: o.visible_camera = False
        ortho(cam, *r, PX / 2, f'{OUT}/props/{name}.table.png', n); json.dump({'w': (r[2] - r[0]) * PX, 'h': (r[3] - r[1]) * PX, 'unit': PX}, open(f'{OUT}/props/{name}.json', 'w'))
        for o in list(tree(e)): bpy.data.objects.remove(o, do_unlink=True)
        print('SHOT', name, flush=True)
