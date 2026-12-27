# What the round-2 things of the store are made of: satin ribbons for the corner of a card and across a pendant, a band of satin for the
# news bar, a jeweller's paper tag, the oval frame of the charm strand, a loop of thread.
#   blender -b --factory-startup --python scripts/studio/ribbons.py -- --only corner-sale,frame [--samples 96] [--scale 1]
# Writes out/ribbons/<name>.png (picture) and <name>.table.png (its shade). Then: node scripts/studio/ribbons.mjs
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *

def satin(name, base, shine, sheen, rough=.36, scale=260):
    m, t, b, o = new(name); I = b.inputs; I['Base Color'].default_value = lin(base); I['Roughness'].default_value = rough; I['Specular IOR Level'].default_value = .9; I['Specular Tint'].default_value = lin(shine)
    I['Anisotropic'].default_value = .55; I['Sheen Weight'].default_value = .35; I['Sheen Roughness'].default_value = .4; I['Sheen Tint'].default_value = lin(sheen)
    w = t.nodes.new('ShaderNodeTexWave'); uv = t.nodes.new('ShaderNodeUVMap'); w.inputs['Scale'].default_value = scale; w.wave_type = 'BANDS'; w.bands_direction = 'X'; t.links.new(uv.outputs[0], w.inputs['Vector']); bump(t, b, w.outputs[0], .10, .012)
satin('satin-sale', '#ae1145', '#ee6f95', '#e0507f', .40)
satin('satin-gone', '#4d0a25', '#a85c74', '#8a3553', .40)
satin('satin-blush', '#e6aab0', '#ffe3e2', '#ffd0d2')
satin('satin-bar', '#a90f43', '#d85a80', '#cc4371', .46)
def paper():
    m, t, b, o = new('paper'); I = b.inputs; L = t.links.new; L(ramp(t, tex(t, 9, 6), [(.3, '#ecd6c6'), (.7, '#f4e2d3')]), I['Base Color']); I['Roughness'].default_value = .8; I['Specular IOR Level'].default_value = .15; bump(t, b, tex(t, 26, 5), .16, .02)
    m, t, b, o = new('cherrythread'); I = b.inputs; I['Base Color'].default_value = lin('#b3154a'); I['Roughness'].default_value = .55; I['Sheen Weight'].default_value = .5
    m, t, b, o = new('hole'); I = b.inputs; I['Base Color'].default_value = lin('#b98d86'); I['Roughness'].default_value = 1; I['Specular IOR Level'].default_value = 0
paper()

def sheet(rows, cols, f, uvw, name):
    d = grid(rows, cols, f, name=name); return d
def band(name, P, across, W, material, crease=lambda u, s: 0, n=220, m=33):
    """satin along P(u) with half width W, lying across `across`(u); crease(u, s) lifts it, s from -1 to 1. Rolled selvedges."""
    V = []; F = []
    for i in range(n):
        u = i / (n - 1); p = Vector(P(u)); t = (Vector(P(min(1, u + .004))) - Vector(P(max(0, u - .004)))).normalized(); d = Vector(across(u)).normalized(); up = t.cross(d).normalized(); up = up if up.z > -.2 or True else -up
        for j in range(m): s = j / (m - 1) * 2 - 1; V.append(tuple(p + d * W * s + up * (crease(u, s) + (.030 if abs(s) > .93 else 0))))
    F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
    d = bpy.data.meshes.new(name); d.from_pydata(V, [], F); uv = d.uv_layers.new()
    for l in d.loops: uv.data[l.index].uv = ((l.vertex_index % m) / (m - 1), (l.vertex_index // m) / 40)
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); return d
def wrap(L, over=.16, r=.16, down=.9, lift=.10):
    """a line of length L from edge to edge of a card of thickness 2r, drawn tight round both edges and on underneath: (along, up) at u"""
    arc = pi * r; flat = L + 2 * over; tot = flat + 2 * (arc + down)
    def at(u):
        q = u * tot
        if q < down: return -over + (down - q), -2 * r + .0
        q -= down
        if q < arc: a = q / r; return -over - r * sin(a), -r - r * cos(a)
        q -= arc
        if q < flat: x = -over + q; k = q / flat; return x, lift * sin(pi * k) ** .8
        q -= flat
        if q < arc: a = q / r; return L + over + r * sin(a), -r + r * cos(a)
        q -= arc; return L + over - q, -2 * r
    return at
def corner(e, material, c=4.6, W=1.0):
    """from the left edge (0, -c) up to the top edge (c, 0) of a card whose corner is the origin"""
    L = c * math.sqrt(2); at = wrap(L); k = 1 / math.sqrt(2)
    # it is wound square to its own direction, so the line of the fold is the card's edge: each lane of the band meets the edge at its own place
    n, m = 260, 41; V = []
    for i in range(n):
        for j in range(m):
            s = j / (m - 1) * 2 - 1; d = W * s; Ls = L + 2 * d       # lanes nearer the corner are shorter
            x, z = wrap(max(.5, Ls), r=.21)(i / (n - 1)); off = (L - Ls) / 2; along = off + x
            mid = max(0, sin(pi * min(1, max(0, (along - off) / max(.5, Ls)))))
            z += (.055 * (1 - s * s) + .034 * sin(s * 4.2 + 1.1 + along * .30) + .040 * sin(s * 9.5 - along * .55) * (1 - .82 * mid) + (.03 if abs(s) > .93 else 0)) * (1 if z > -.05 else .3)
            # along runs up to the right, d away from the corner to the lower right
            V.append((along * k + s * W * k, -c + along * k - s * W * k, z + .07))
    F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
    d = bpy.data.meshes.new('corner'); d.from_pydata(V, [], F); uv = d.uv_layers.new()
    for l in d.loops: uv.data[l.index].uv = ((l.vertex_index % m) / (m - 1), (l.vertex_index // m) / 40)
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); o = obj('corner', d, material, e); return o
def sash(e, material, L=9.0, W=.92):
    """across a pendant, its ends drawn round behind it"""
    at = wrap(L, .05, .20, .3, .0); n, m = 260, 41; V = []
    for i in range(n):
        x, z = at(i / (n - 1)); q = max(0, min(1, x / L)); bow = .42 * sin(pi * q)
        for j in range(m):
            s = j / (m - 1) * 2 - 1; g = 1 - .16 * (abs(2 * q - 1)) ** 6
            V.append((x - L / 2, s * W * g - bow, z + .55 + .25 * sin(pi * q) ** .6 + .06 * (1 - s * s) + .034 * sin(s * 4.4 + 1 + x * .3) + .045 * sin(s * 10 - x * .8) * (1 - .85 * sin(pi * q)) + (.03 if abs(s) > .93 else 0)))
    F = [(i * m + j + 1, i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1) for i in range(n - 1) for j in range(m - 1)]
    d = bpy.data.meshes.new('sash'); d.from_pydata(V, [], F); uv = d.uv_layers.new()
    for l in d.loops: uv.data[l.index].uv = ((l.vertex_index % m) / (m - 1), (l.vertex_index // m) / 40)
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); return obj('sash', d, material, e)
def strip_(e, material, L=48.0, W=1.05):
    """a long band that repeats after L: everything in it is a whole number of waves"""
    n, m = 1500, 41; V = []; w = 2 * pi / L
    for i in range(n):
        x = (i / (n - 1) * 3 - 1) * L
        for j in range(m):
            s = j / (m - 1) * 2 - 1
            z = .45 + .12 * sin(3 * w * x + .5) + .10 * sin(7 * w * x + s * 1.1) + .075 * sin(12 * w * x + s * 2.0 + 2) + .012 * sin(5 * w * x + s * 6) + .05 * (1 - s * s) + (.03 if abs(s) > .95 else 0)
            V.append((x, s * W, z))
    F = [(i * m + j + 1, i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1) for i in range(n - 1) for j in range(m - 1)]
    d = bpy.data.meshes.new('strip'); d.from_pydata(V, [], F); uv = d.uv_layers.new()
    for l in d.loops: uv.data[l.index].uv = ((l.vertex_index % m) / (m - 1), (l.vertex_index // m) / 40)
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); return obj('strip', d, material, e)

def tag(e, L=9.0, H=1.5):
    """a jeweller's tag, 2H high, its left corners cut off; it is stretched over whatever stands on it, so it has no eyelet of its own"""
    cut = .62; out = [(cut, H), (L - .22, H), (L - .07, H - .07), (L, H - .22), (L, -H + .22), (L - .07, -H + .07), (L - .22, -H), (cut, -H), (.10, -H + .52), (0, -H + .72), (0, H - .72), (.10, H - .52)]
    c = bpy.data.curves.new('tag', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = .035; c.bevel_depth = .012; c.bevel_resolution = 2
    s = c.splines.new('POLY'); s.points.add(len(out) - 1); s.use_cyclic_u = True
    for q, p in zip(s.points, out): q.co = (*p, 0, 1)
    obj('paper', c, 'paper', e, (0, 0, .16))
def eyelet(e):
    obj('hole', grid(2, 40, lambda u, v: (.33 * u * cos(v * 2 * pi), .33 * u * sin(v * 2 * pi), .0), False, True), 'hole', e, (0, 0, .02)); obj('eyelet', torus(.36, .095, 1), 'gold:polish', e, (0, 0, .08))
def thread(e, pts, r=.075, material='cherrythread'):
    """two strands wound round one another along pts"""
    from props import twisted, spline
    twisted(spline(pts, 260), r, e, turns=2, material=material)

def frame(e, A=5.0, B=6.25):
    """the oval frame of the charm strand: a polished gold rim with a fine row of grains inside and a bail at the top. Origin: where the thread passes."""
    cy = -B - 1.42
    g = empty('oval'); g.parent = e; g.location = (0, cy, 0)
    pr = [(-.52, .30), (-.50, .42), (-.40, .52), (-.24, .60), (-.06, .60), (.10, .52), (.20, .36), (.24, .12), (.22, -.10), (.10, -.2), (-.52, -.2)]
    sm = []
    for i in range(len(pr) - 1):
        for q in range(5): p0, p1, p2, p3 = (Vector(pr[max(0, min(len(pr) - 1, i + d))]) for d in (-1, 0, 1, 2)); f = q / 5; sm.append(tuple(.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)))
    sm.append(pr[-1])
    obj('rim', grid(len(sm), 256, lambda u, v: (lambda q: ((A + q[0]) * cos(v * 2 * pi), (B + q[0]) * sin(v * 2 * pi), q[1]))(sm[round(u * (len(sm) - 1))]), False, True), 'gold:polish', g)
    n = 96; per = [0]; pts = [((A - .60) * cos(t), (B - .60) * sin(t)) for t in np.linspace(0, 2 * pi, 2000)]
    for a, b in zip(pts, pts[1:]): per.append(per[-1] + math.dist(a, b))
    for i in range(n):
        k = int(np.searchsorted(per, per[-1] * (i + .5) / n)); x, y = pts[min(k, 1999)]; obj('grain', ball(.135, 20), 'gold', g, (x, y, .30))
    obj('eye', torus(.42, .12, 1), 'gold:polish', e, (0, -1.02, .16))
    obj('bail', torus(.50, .13, 1.45), 'gold:polish', e, (0, -.18, .22), (0, math.radians(62), 0))
    return g
def glass(e, A=4.45, B=5.7, cy=-6.25 - 1.42):
    m, t, b, o = new('dome'); I = b.inputs; I['Base Color'].default_value = (0, 0, 0, 1); I['Roughness'].default_value = .03; I['Specular IOR Level'].default_value = .5
    return obj('dome', grid(60, 160, lambda u, v: (A * sin(u * pi / 2) * cos(v * 2 * pi), B * sin(u * pi / 2) * sin(v * 2 * pi), .1 + 1.25 * cos(u * pi / 2) ** 1.0), False, True), 'dome', e, (0, cy, 0))

# name: how it is built, rectangle [x0, y0, x1, y1], px per unit
LOOP = [(-.05, 0, .0), (-.45, .06, .34), (-1.1, .45, .24), (-2.2, .95, .12), (-3.5, .75, .10), (-4.05, .05, .10), (-3.45, -.62, .10), (-2.2, -.55, .14), (-1.1, -.18, .26), (-.45, -.07, .34), (-.05, 0, .0)]
TIE = [[(-.05, .02, .0), (-.45, .08, .32), (-1.2, .20, .20), (-2.2, .30, .10), (-2.94, .34, .02), (-3.06, .345, -.18), (-3.0, .35, -.5)], [(-.05, -.02, .0), (-.45, -.06, .32), (-1.2, -.10, .18), (-2.2, .02, .10), (-2.94, .10, .02), (-3.06, .105, -.18), (-3.0, .11, -.5)]]
THINGS = {
    'corner-sale': (lambda e: corner(e, 'satin-sale'), [-.7, -6.9, 6.9, .7], 64), 'corner-gone': (lambda e: corner(e, 'satin-gone'), [-.7, -6.9, 6.9, .7], 64),
    'sash-sale': (lambda e: sash(e, 'satin-sale'), [-5.3, -2.4, 5.6, 1.6], 64), 'sash-gone': (lambda e: sash(e, 'satin-gone'), [-5.3, -2.4, 5.6, 1.6], 64),
    'bar-cherry': (lambda e: strip_(e, 'satin-bar'), [0, -1, 48, 1], 48), 'bar-blush': (lambda e: strip_(e, 'satin-blush'), [0, -1, 48, 1], 48),
    'tag': (lambda e: tag(e), [-.4, -2.1, 9.8, 1.8], 64),
    'eyelet': (eyelet, [-.7, -.7, .7, .7], 96), 'loop': (lambda e: thread(e, LOOP), [-4.4, -1.2, .5, 1.3], 80), 'tie': (lambda e: [thread(e, p) for p in TIE], [-3.2, -.6, .4, .7], 96),
    'frame': (frame, [-6.1, -14.8, 6.9, 1.2], 64), 'dome': (lambda e: glass(e), [-6.1, -14.8, 6.9, 1.2], 64),
}
if __name__ == '__main__':
    only = opt('--only', ','.join(THINGS)).split(','); k = float(opt('--scale', 1)); d = OUT + '/ribbons'; os.makedirs(d, exist_ok=True); T = table(); cam = camera(); n = C.samples
    edge = None
    for name in only:
        build, r, px = THINGS[name]; px *= k; e = empty(name); build(e); parts = [o for o in tree(e) if o.type != 'EMPTY']
        if name.startswith('corner') or name == 'tie':   # the stock of the card, so that the ribbon can go round its edge
            T.hide_render = True; dd = bpy.data.meshes.new('table-card'); q = (-3, 60) if name == 'tie' else (0, 0); dd.from_pydata([(q[0], q[1], 0), (q[0], -60, 0), (60, -60, 0), (60, q[1], 0)], [], [(0, 1, 2, 3)]); edge = obj('table-card', dd, 'table')
        A = edge or T
        A.visible_camera = False; ortho(cam, *r, px, f'{d}/{name}.png', n); A.visible_camera = True
        if not name.startswith('bar') and name != 'dome':
            for o in parts: o.visible_camera = False
            ortho(cam, *r, px / 2, f'{d}/{name}.table.png', n)
        if edge: bpy.data.objects.remove(edge, do_unlink=True); edge = None; T.hide_render = False
        for o in list(tree(e)): bpy.data.objects.remove(o, do_unlink=True)
        print('SHOT', name, flush=True)
