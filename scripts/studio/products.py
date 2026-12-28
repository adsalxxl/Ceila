# Product photographs on the table: blender -b --factory-startup --python scripts/studio/products.py -- [--only name-bracelet-1,...] [--samples 64] [--scale 1]
# Writes out/products/<slug>-<view>.png and .mask.png (what is not table). Then: node scripts/studio/develop.mjs products
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
rnd = random.Random(11)

def along(line, s):
    """point and angle at arc length s of a dense polyline (list of Vectors)"""
    for a, b in zip(line, line[1:]):
        d = (b - a).length
        if s <= d: return a.lerp(b, s / d if d else 0), math.atan2((b - a).y, (b - a).x)
        s -= d
    a, b = line[-2], line[-1]; return b + (b - a).normalized() * s, math.atan2((b - a).y, (b - a).x)
length = lambda line: sum((b - a).length for a, b in zip(line, line[1:]))
def size(k):
    if k.startswith('pearl'): return LEN['pearl']
    return LEN.get(k.rsplit('-', 1)[0], 0)
def strand(e, keys, line, start=0, thread='#e2c3b2', cord=.03):
    """threads the pieces along the line; charms (length 0) hang where they stand; returns where each one lies"""
    s = start; at = {}
    for i, k in enumerate(keys):
        L = size(k); p, a = along(line, s + L / 2); o = piece(k); z = o.location.z; o.parent = e; o.location = (p.x, p.y, z + (.06 if L == 0 else 0)); o.rotation_euler = (0, 0, a if L else 0)
        if 'pearl' in k:
            for q in tree(o):
                if q.type == 'MESH': c = rnd.random(); q.color = (c, c, c, 1); q.rotation_euler.x = rnd.random() * 6
        at[i] = (p.x, p.y); s += L
    if thread: twist_ = [along(line, start + (s - start) * i / 160)[0] + Vector((0, 0, .46)) for i in range(161)]; obj('string', tube(twist_, cord, res=2), 'thread:' + thread, e)
    return at, s
def ring(R, turn=-pi / 2, sy=1.0, n=400, wob=0): return [Vector(((R + wob * sin(3 * a)) * cos(a + turn), (R + wob * sin(3 * a)) * sy * sin(a + turn), 0)) for a in (2 * pi * i / n for i in range(n + 1))]
def loop_for(keys, shape, slack=0):
    """scales a closed shape(k) so that the pieces just fill it, and centres the marked piece at the start"""
    L = sum(map(size, keys)) + slack; k = L / length(shape(1.0)); return shape(k)
def drop(k, w=1.0, h=1.45, n=400):
    """a teardrop hanging from the origin; starts at the top, goes down on the left, back up on the right"""
    out = []
    for i in range(n + 1): t = i / n * 2 * pi; out.append(Vector((-k * w * sin(t) * sin(t / 2) ** 1.15, -k * h * (1 - cos(t)) / 2 * 1.9, 0)))
    return out
def chain(e, line, metal='gold', link=.30, r=.032):
    n = int(length(line) / (link * .70)); d = torus(link / 2 * .72, r, 1.0, 24)
    for i in range(n): p, a = along(line, i * link * .70); o = obj('link', d, metal, e, (p.x, p.y, .12), (0.75 if i % 2 else -.75, 0, a)); o.scale = (1.45, 1, 1)
def clip(e, x, y, k=1.0, turn=0):
    """a swivel hook of polished metal; its lower ring is at the origin"""
    g = empty('clip'); g.parent = e; g.location = (x, y, .34); g.scale = (k,) * 3; g.rotation_euler = (0, 0, turn)
    obj('dring', torus(.40, .075, .80), 'gold:polish', g, (0, .10, 0)); obj('swivel', cached('swivel', lambda: grid(24, 48, lambda u, v: (lambda q: (q[1] * cos(v * 2 * pi), q[0], q[1] * sin(v * 2 * pi)))([(0, .0), (0, .15), (.05, .20), (.12, .20), (.16, .15), (.20, .13), (.24, .20), (.42, .24), (.52, .22), (.60, .15), (.66, .0)][min(10, round(u * 10))]), False, True)), 'gold:polish', g, (0, .42, 0))
    P = [(0, 1.0, 0), (.30, 1.16, 0), (.62, 1.50, 0), (.70, 2.05, 0), (.58, 2.60, 0), (.10, 2.95, 0), (-.42, 2.78, 0), (-.64, 2.38, 0), (-.62, 2.18, 0)]
    obj('hook', tube(P, .125, lambda u: 1.12 - .30 * u, res=8), 'gold:polish', g); obj('gate', tube([(-.10, 1.06, 0), (-.42, 1.26, 0), (-.60, 1.62, 0), (-.63, 2.26, 0)], .080, res=6), 'gold:polish', g); obj('stop', ball(.13, 32), 'gold:polish', g, (-.40, 1.22, .06))
def hang(e, key, x, y, k=1.0, turn=0, z=None):
    o = piece(key); o.parent = e; o.location = (x, y, (z if z is not None else o.location.z) * 1.0 + (k - 1) * .30); o.scale = (k,) * 3; o.rotation_euler = (0, 0, turn); return o
def rings(e, x, y0, y1, r=.17):
    n = max(1, round((y0 - y1) / (r * 1.45)))
    for i in range(n): obj('jr', torus(r, .038), 'gold', e, (x, y0 - (i + .5) * (y0 - y1) / n, .30), (0, .85 if i % 2 else -.85, 0), (1, 1.25, 1))
def hook(e, x, y, flip=1):
    """an ear wire; hangs its drop at (x, y)"""
    P = [(0, 0, .3), (0, .35, .3), (.05 * flip, 1.0, .3), (.30 * flip, 1.72, .3), (.80 * flip, 1.95, .3), (1.22 * flip, 1.55, .28), (1.30 * flip, .75, .22), (1.22 * flip, .0, .16), (1.36 * flip, -.35, .12)]
    obj('wire', tube([(x + a, y + b, c) for a, b, c in P], .045, res=6), 'gold:polish', e); obj('coil', ball(.10, 24), 'gold', e, (x + .01 * flip, y + .42, .3), scale=(1, 1.5, 1)); obj('eye', torus(.12, .036), 'gold', e, (x, y - .06, .3), (0, .8, 0))

W = lambda s: [f'letter-{c}' for c in s]
P_, sp, sm = 'pearl-white', 'spacer-gold', 'small-pearl-white'
def mirrored(half, name, charms=()):
    """half strand from the clasp down to the name, the name, and the half back up"""
    return half + [sm] + W(name) + [sm] + half[::-1]
def closed(e, keys, shape, thread=True):
    line = loop_for(keys, shape); at, end = strand(e, keys, line); return at, line
def top_ring(R):      # starts at the top, runs down on the left: letters in the lower middle read from left to right
    return lambda k: ring(R * k, pi / 2)
def name_loop(e, keys, shape): return closed(e, keys, shape)
def corner(e, what, x, y, turn=0, k=1.0):
    h = empty('corner'); h.parent = e; h.location = (x, y, 0); h.rotation_euler = (0, 0, turn); h.scale = (k,) * 3; b = build(what); b.parent = h; return h

# name: (turn in degrees, air round the piece, shift to the side in half widths, zoom of view 2, props as (what, x, y, turn, size), x and y from -1 to 1)
LAYOUT = {
    'cherry-bag-charm': (38, 1.16, .06, 1, [('cherries-2', -.86, -.62, -.5, .8), ('beads-2', .78, .72, .3, 1)]),
    'bow-bag-charm': (52, 1.16, 0, 1.14, [('ribbon-2', -.62, -.72, .3, .85), ('beads-1', .72, .74, 1.2, 1)]),
    'name-bag-charm': (32, 1.14, .04, 1, [('ribbon-1', .78, .72, .3, .8), ('beads-2', -.8, -.68, 1, 1)]),
    'kind-bag-charm': (32, 1.14, .04, 1, [('dish', -.98, -.98, 0, .75), ('beads-1', .72, .74, 1, 1)]),
    'pearl-cherry-necklace': (0, 1.12, 0, 1, [('cherries-1', .98, -.6, .3, .9), ('ribbon-2', -.94, -.9, .5, .9)]),
    'heart-necklace': (0, 1.12, 0, 1, [('dish', -.98, -.98, 0, .95), ('beads-1', .82, -.78, .4, 1)]),
    'kind-necklace': (0, 1.12, 0, 1, [('spool-tidy', -.95, .9, 0, .9), ('cherries-1', .98, -.7, .2, .9)]),
    'name-bracelet': (0, 1.16, .14, 1, [('dish', 1.12, 1.14, 0, .7), ('beads-2', -.8, -.72, .3, 1)]),
    'glass-bead-bracelet': (0, 1.16, 0, 1, [('ribbon-1', -.8, .8, 2.2, .8), ('beads-1', .8, -.74, -.9, 1)]),
    'kind-bracelet': (0, 1.16, 0, 1, [('spool-tidy', .92, .88, 1.1, .8), ('cherries-2', -1.02, -.35, 2.6, .7)]),
    'cherry-earrings': (0, 1.3, 0, 1, [('ribbon-1', -1.0, -1.8, .9, .8), ('beads-1', .84, .7, 0, 1)]),
    'pearl-bow-earrings': (0, 1.35, 0, 1, [('ribbon-2', 1.0, 1.5, 0, .8), ('beads-1', -1.08, -.8, 0, 1)]),
    'pearl-phone-strap': (42, 1.12, 0, 1, [('spool-tidy', -.9, -.86, .4, .85), ('beads-2', .8, .74, 1, 1)]),
    'kind-phone-strap': (38, 1.12, 0, 1, [('dish', .98, .98, 0, .85), ('beads-1', -.8, -.72, 1, 1)]),
}
def scene(name):
    """returns the empty, the half width of view 1, its centre, and the point view 2 looks at with its width"""
    root = empty(name); e = empty('piece'); e.parent = root; look = (0, 0, .4); near = 6.4; az = -18
    if name == 'cherry-bag-charm':
        clip(e, -.35, 3.0, 1.15, .06); rings(e, -.33, 2.98, 2.0); hang(e, 'cherry-cherry', -.33, 2.0, 1.55); look = (-.2, -1.9, .7); near = 6.8
    elif name == 'bow-bag-charm':
        clip(e, 0, 3.7, 1.15, -.05); rings(e, 0, 3.68, 2.9); hang(e, 'bow-gold', 0, 2.9, 1.55)
        for x, n, sw in ((-.42, 4, -.5), (.34, 6, .45)):
            keys = [sm] + [P_, sp] * n; L = spline([(x * .5, .95, 0), (x * .9, -.5, 0), (x + sw * .35, -2.4, 0), (x + sw * .5, -4.4, 0), (x + sw * 1.2, -7.5, 0)]); strand(e, keys[:-1] + [sm], L)
        look = (0, .6, .6); near = 6.4
    elif name in ('name-bag-charm', 'kind-bag-charm'):
        word = 'sofia' if name[0] == 'n' else 'mia'; half = [P_, P_, 'glass-cherry', P_, sp] if name[0] == 'n' else [P_, 'glass-blush', P_, sp, 'pearl-blush', sp]
        g = empty('g'); g.parent = e; g.location = (0, 2.3, 0); keys = mirrored(half, word); line = loop_for(keys, lambda k: drop(k, 1.02, .92)); at, _ = strand(g, keys, line); clip(e, 0, 2.45, 1.15, .05)
        low = min(p[1] for p in at.values()); hang(e, 'heart-cherry' if name[0] == 'n' else 'star-gold', 0 if len(word) % 2 else .62, 2.3 + low - (.72 if len(word) % 2 else .30), 1.1); look = (0, 2.0 + low, .5); near = 6.6
    elif name in ('pearl-cherry-necklace', 'heart-necklace', 'kind-necklace'):
        if name == 'heart-necklace':
            L = spline([(x * (1.35 if abs(x) > 1 else 1.1), 8 - (8 - y) * .82, 0) for x, y, _ in [(-.9, 8.0, 0), (-3.6, 6.9, 0), (-5.6, 3.6, 0), (-5.1, .2, 0), (-2.6, -2.7, 0), (0, -4.0, 0), (2.6, -2.7, 0), (5.1, .2, 0), (5.6, 3.6, 0), (3.6, 6.9, 0), (.9, 8.0, 0)]], 400); chain(e, L); hang(e, 'heart-cherry', 0, -1.79, 1.55); obj('clasp', torus(.34, .07), 'gold:polish', e, (0, 8.0, .2)); obj('clasp2', tube([(-1.0, 7.98, .15), (-.7, 8.05, .2), (-.5, 8.0, .2), (-.3, 7.95, .2)], .10), 'gold:polish', e); chain(e, spline([(.33, 8.02, 0), (.7, 8.02, 0), (1.15, 7.95, 0)], 20))
            look = (0, -2.9, .5); near = 6.2
        else:
            sh = lambda k: [Vector((7.6 * k * sin(-t) * (1 + .05 * cos(t)), 5.4 * k * cos(t), 0)) for t in (2 * pi * i / 500 for i in range(501))]
            if name[0] == 'p': keys = [P_] * 20 + [sm, sp, sm] + [P_] * 20; i0 = 21
            else: h = [P_, P_, P_, P_, 'glass-cherry', 'glass-blush', sp] + [P_] * 5 + ['glass-cherry', P_, P_, sp, 'glass-blush', sp, P_, P_]; keys = mirrored(h, 'ceila'); i0 = len(keys) // 2
            at, line = closed(e, keys, sh); x, y = at[i0]; hang(e, 'cherry-cherry', x, y - (.72 if name[0] == 'k' else .1), 1.12 if name[0] == 'k' else 1.35, z=.42 if name[0] == 'k' else None); obj('clasp', torus(.34, .075), 'gold:polish', e, (0, line[0].y + .05, .4), (.3, 0, 0))
            if name[0] == 'k': q = at[i0 + 4]; hang(e, 'bow-gold', q[0] + .22, q[1] - .20, 1.05, .16, z=.42)
            look = (0, y - .9, .6); near = 8.4
    elif name in ('name-bracelet', 'glass-bead-bracelet', 'kind-bracelet'):
        if name[0] == 'n': keys = mirrored([P_] * 8, 'layla')
        elif name[0] == 'g': keys = [k for i in range(21) for k in (('glass-clear', 'glass-blush', 'glass-cherry')[i % 3], sp)]
        else: keys = mirrored([P_, P_, 'glass-blush', sp, P_, P_, 'glass-cherry', sp, P_], 'mia')
        at, line = closed(e, keys, top_ring(1.0)); y = min(p[1] for p in at.values()); look = (0, y + .5, .5); near = 7.4
        if name[0] == 'g': az = 16
    elif name in ('cherry-earrings', 'pearl-bow-earrings'):
        for sx, a in ((-1, .05), (1, -.07)):
            g = empty('ear'); g.parent = e; g.location = (sx * 1.95 - (.2 if sx < 0 else -.05), .9 if sx < 0 else .55, 0); g.rotation_euler = (0, 0, a)
            if name[0] == 'c': hook(g, 0, 1.0, -sx); hang(g, 'cherry-cherry', 0, 1.05, .92)
            else: b = hang(g, 'bow-gold', 0, 1.6, 1.15); rings(g, 0, -.05, -.75, .14); o = piece('pearl-white'); o.parent = g; o.location = (0, -1.55, .72); o.scale = (1.45,) * 3; o.rotation_euler = (0, 0, pi / 2); obj('cap', ball(.17, 32), 'gold', g, (0, -.84, .72), scale=(1.2, .6, 1.2)); [bpy.data.objects.remove(c, do_unlink=True) for c in list(b.children) if c.name.startswith('ring')]
        look = (-1.2, -.3, .6); near = 6.8
    elif name in ('pearl-phone-strap', 'kind-phone-strap'):
        g = empty('g'); g.parent = e; g.location = (0, 4.4, 0)
        keys = [k for i in range(9) for k in (P_, P_, ('glass-cherry', 'glass-blush')[i % 2])] if name[0] == 'p' else mirrored([P_, P_, 'glass-cherry', P_, P_, 'glass-blush', sp, P_, P_], 'luna')
        line = loop_for([sm] + keys + [sm], lambda k: drop(k, 1.0, .98)); at, _ = strand(g, [sm] + keys + [sm], line); clipy = 4.4
        obj('knot', ball(.30, 40), 'gold:polish', e, (0, 4.55, .34))
        for sx in (-1, 1): obj('cord', tube([(0, 4.7, .3), (sx * .18, 5.4, .2), (sx * .62, 6.6, .12), (sx * .5, 7.8, .12), (0, 8.25, .12)], .07), 'thread:#c0566e', e)
        y = min(p[1] for p in at.values()) + 4.4; look = (0, y + .5, .5); near = 7.4
    # Laid out for a landscape window: long pieces lie across it, the piece fills it, the props stand in what is left.
    turn, air, shift, zoom, props = LAYOUT[name]; e.rotation_euler = (0, 0, math.radians(turn))
    lo, hi = (v.tolist() for v in bounds(tree(e))); tall = max((hi[1] - lo[1]) / 2, (hi[0] - lo[0]) / 2 * .75) * air; wide = tall / .75
    mid = ((lo[0] + hi[0]) / 2 - shift * wide, (lo[1] + hi[1]) / 2)
    for what, u, v, a, k in props: corner(root, what, mid[0] + u * wide, mid[1] + v * tall, a, k)
    # View 2 looks from the front, 43 degrees up, and has the whole piece in it too: its depth is foreshortened.
    look = (mid[0] + shift * wide * .5, mid[1] - (hi[1] - lo[1]) * .02, .4); near = max(hi[0] - lo[0], (hi[1] - lo[1]) * .74 / .75) * 1.2 * zoom; return root, wide, mid, look, near, az
SLUGS = ['pearl-cherry-necklace', 'name-bracelet', 'cherry-bag-charm', 'heart-necklace', 'bow-bag-charm', 'name-bag-charm', 'glass-bead-bracelet', 'cherry-earrings', 'pearl-bow-earrings', 'pearl-phone-strap']
SHOTS = [f'kind-{k}' for k in ('necklace', 'bracelet', 'bag-charm', 'phone-strap')] + [f'{s}-1' for s in SLUGS] + [f'{s}-2' for s in SLUGS]
if __name__ == '__main__':
    only = opt('--only', '*').split(','); k = float(opt('--scale', 1)); os.makedirs(OUT + '/products', exist_ok=True); T = table(); cam = camera(); n = C.samples
    for shot in [s for s in SHOTS if any(s == o or o.endswith('*') and s.startswith(o[:-1]) for o in only)]:
        view = 1 if shot.startswith('kind') else int(shot[-1]); name = shot if shot.startswith('kind') else shot[:-2]; rnd.seed(5); e, wide, mid, look, near, az = scene(name)
        for t in [t for t in bpy.data.objects if t.name.startswith('table') and t is not T]: bpy.data.objects.remove(t)
        c = cam.data; w, h = round(1600 * k), round(1200 * k); c.sensor_fit = 'HORIZONTAL'
        if view == 1: c.type = 'ORTHO'; c.ortho_scale = 2 * wide; c.dof.use_dof = False; cam.location = (mid[0], mid[1], 40); cam.rotation_euler = (0, 0, 0)
        else:
            c.type = 'PERSP'; c.lens = 80; c.sensor_width = 36; d = near * c.lens / 36; el = math.radians(43); a = math.radians(az); D = Vector((sin(a) * cos(el), -cos(a) * cos(el), sin(el))); t = Vector(look); cam.location = t + D * d; cam.rotation_euler = D.to_track_quat('Z', 'Y').to_euler(); c.dof.use_dof = True; c.dof.focus_distance = d - .3; c.dof.aperture_fstop = c.lens / 1000 / (2 * d * .016)
        S.view_layers[0].cycles.use_denoising = True; T.visible_camera = True; render(f'{OUT}/products/{shot}.png', w, h, n)
        S.view_layers[0].cycles.use_denoising = False; T.visible_camera = False; b0 = C.max_bounces; C.max_bounces = 0; render(f'{OUT}/products/{shot}.mask.png', w, h, 24); C.max_bounces = b0
        for o in list(tree(e)): bpy.data.objects.remove(o, do_unlink=True)
        print('SHOT', shot, flush=True)
