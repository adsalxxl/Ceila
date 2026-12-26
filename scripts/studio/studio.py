# The studio: one light, one table, all materials and all pieces. Imported by sprites.py, props.py and products.py.
# Units: 1 = one pearl. The table is z = 0, the camera looks down, y is up in the picture, the thread runs along x.
# The light comes only from the sky and a sun, so it is the same at every place on the table: pieces can be cut out and mixed.
import bpy, bmesh, json, math, os, sys, random
import numpy as np
from mathutils import Matrix, Vector, Euler, noise
pi, sin, cos = math.pi, math.sin, math.cos
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..')); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k, d: args[args.index(k) + 1] if k in args else d
GLYPHS = json.load(open(os.path.join(HERE, 'glyphs.json')))

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; C = S.cycles
S.render.engine = 'CYCLES'; C.device = 'CPU'; C.samples = int(opt('--samples', 64)); C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'
C.use_adaptive_sampling = True; C.adaptive_threshold = 0.02
C.max_bounces = 12; C.transmission_bounces = 10; C.glossy_bounces = 5; C.diffuse_bounces = 3; C.transparent_max_bounces = 12
C.caustics_refractive = True; C.caustics_reflective = False; C.blur_glossy = 0.3; C.sample_clamp_indirect = 12
S.render.film_transparent = True; C.film_transparent_glass = False
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'; S.render.image_settings.compression = 5
S.view_settings.view_transform = 'Standard'; S.view_settings.exposure = float(opt('--ev', -1.09))
S.render.threads_mode = 'FIXED'; S.render.threads = int(opt('--threads', 4)); S.render.use_persistent_data = True

def lin(h, a=1): return tuple(((v / 12.92) if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (a,)

# ---------- light ----------
SUN = Vector((-.80, .74, .92)).normalized()
def lights():
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.5; l.angle = math.radians(7); l.color = (.96, 1, .925)
    o = bpy.data.objects.new('sun', l); o.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); S.collection.objects.link(o)
    w = bpy.data.worlds.new('room'); S.world = w; w.use_nodes = True; t = w.node_tree; N, L = t.nodes.new, t.links.new; bg = t.nodes['Background']
    tc = N('ShaderNodeTexCoord')
    def dot(v):
        d = N('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; L(tc.outputs['Generated'], d.inputs[0]); d.inputs[1].default_value = v; return d.outputs['Value']
    def m(op, a, b=0, c=0):
        q = N('ShaderNodeMath'); q.operation = op
        for i, v in enumerate((a, b, c)):
            if hasattr(v, 'links'): L(v, q.inputs[i])
            else: q.inputs[i].default_value = v
        return q.outputs[0]
    def step(v, a, b):
        r = N('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; L(v, r.inputs[0]); r.inputs[1].default_value = a; r.inputs[2].default_value = b; return r.outputs[0]
    def panel(at, up, hw, hh, soft, bars=False):
        W = Vector(at).normalized(); u = Vector(up).cross(W).normalized(); v = W.cross(u)
        z = m('MAXIMUM', dot(W), .02); x = m('ABSOLUTE', m('DIVIDE', dot(u), z)); y = m('ABSOLUTE', m('DIVIDE', dot(v), z))
        p = m('MULTIPLY', step(x, hw + soft, hw - soft), step(y, hh + soft, hh - soft)); p = m('MULTIPLY', p, step(dot(W), .05, .2))
        if bars: p = m('MULTIPLY', p, m('MULTIPLY', m('MULTIPLY_ADD', step(x, .015, .05), .45, .55), m('MULTIPLY_ADD', step(y, .015, .05), .45, .55)))
        return p
    def tint(f, col, k):
        q = N('ShaderNodeVectorMath'); q.operation = 'SCALE'; q.inputs[0].default_value = col; L(m('MULTIPLY', f, k), q.inputs['Scale']); return q.outputs[0]
    def add(a, b):
        q = N('ShaderNodeVectorMath'); L(a, q.inputs[0]); L(b, q.inputs[1]); return q.outputs[0]
    side = dot(Vector((-.62, .58, .53)).normalized())                       # 1 towards the window, -1 to the dark end of the room
    room = N('ShaderNodeValToRGB'); L(m('MULTIPLY_ADD', side, .5, .5), room.inputs[0]); e = room.color_ramp.elements
    e[0].position, e[0].color = .12, (.20, .062, .058, 1); e[1].position, e[1].color = .95, (1.0, .87, .83, 1); q = e.new(.5); q.color = (.60, .42, .39, 1)
    sm = N('ShaderNodeVectorMath'); sm.operation = 'SCALE'; L(room.outputs[0], sm.inputs[0]); sm.inputs['Scale'].default_value = .50
    s = add(sm.outputs[0], tint(panel((-.60, .62, .92), (.1, .2, 1), .50, .62, .10, True), (1, .985, .95), 6.5))
    s = add(s, tint(panel((.85, -.55, .62), (0, 0, 1), .30, .50, .16), (1, .86, .83), 1.7))       # a pale wall opposite: soft rim in the shade
    wb = N('ShaderNodeVectorMath'); wb.operation = 'MULTIPLY'; L(s, wb.inputs[0]); wb.inputs[1].default_value = (.97, 1.03, 1.025); L(wb.outputs[0], bg.inputs[0])       # white balance: ivory stays ivory on a pink table; bg.inputs[1].default_value = float(opt('--sky', 1)); w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 1024
lights()

# ---------- materials ----------
def new(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial'); b = t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(b.outputs[0], o.inputs[0]); return m, t, b, o
def ramp(t, fac, stops):
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position, e[0].color = stops[0][0], lin(stops[0][1]); e[1].position, e[1].color = stops[-1][0], lin(stops[-1][1])
    for p, c in stops[1:-1]: k = e.new(p); k.color = lin(c)
    t.links.new(fac, r.inputs[0]); return r.outputs[0]
def bump(t, b, height, strength, dist=.02):
    q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = strength; q.inputs['Distance'].default_value = dist; t.links.new(height, q.inputs['Height']); t.links.new(q.outputs[0], b.inputs['Normal'])
def tex(t, scale, detail=3, coord='Object', stretch=None):
    c = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; src = c.outputs[coord]
    if stretch: g = t.nodes.new('ShaderNodeMapping'); g.inputs['Scale'].default_value = stretch; t.links.new(src, g.inputs[0]); src = g.outputs[0]
    t.links.new(src, n.inputs['Vector']); return n.outputs[0]
PEARL = {'dish': ('#fff6ec', '#fbeade', '#dda99c', '#ffe9df'), 'white': ('#ebd9c8', '#dfc3b4', '#b47a70', '#f2cbbe'), 'blush': ('#e4a5a6', '#d78c93', '#a04a5f', '#eaa6a8'), 'wine': ('#a83a5c', '#7a1a3c', '#4a0a24', '#8a2a4c')}
def mat(key):
    if key in bpy.data.materials: return bpy.data.materials[key]
    kind, _, tone = key.partition(':'); m, t, b, o = new(key); I = b.inputs; N, L = t.nodes.new, t.links.new
    if kind == 'pearl':
        w = N('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = .42; a, c, d, f = PEARL[tone]
        # nacre is lit from within: ivory towards the window, rose where it turns away
        g = N('ShaderNodeNewGeometry'); q = N('ShaderNodeVectorMath'); q.operation = 'DOT_PRODUCT'; L(g.outputs['Normal'], q.inputs[0]); q.inputs[1].default_value = Vector((-.50, .50, .70)).normalized()
        k = N('ShaderNodeMapRange'); k.inputs[1].default_value = .98; k.inputs[2].default_value = -.72; L(q.outputs['Value'], k.inputs[0])
        L(ramp(t, k.outputs[0], [(0, a), (.36, c), (.74, d), (1, f)]), I['Base Color'])
        wine = tone == 'wine'
        I['Roughness'].default_value = .30 if wine else .44; I['IOR'].default_value = 1.4 if wine else 2.0; I['Metallic'].default_value = .82 if wine else 0
        I['Coat Weight'].default_value = .2 if wine else 1; I['Coat Roughness'].default_value = .10 if wine else .145; I['Coat IOR'].default_value = 1.4 if wine else 1.95
        I['Subsurface Weight'].default_value = 0 if wine else .10; I['Subsurface Radius'].default_value = (.3, .16, .12); I['Subsurface Scale'].default_value = .3
        # no two pearls of a strand are quite the same tone
        oi = N('ShaderNodeObjectInfo'); hsv = N('ShaderNodeHueSaturation'); base = I['Base Color'].links[0].from_socket
        a1 = N('ShaderNodeMapRange'); a1.inputs[3].default_value, a1.inputs[4].default_value = .8, 1.18; L(oi.outputs['Color'], a1.inputs[0]); L(a1.outputs[0], hsv.inputs['Saturation'])
        a2 = N('ShaderNodeMapRange'); a2.inputs[3].default_value, a2.inputs[4].default_value = 1.02, .965; L(oi.outputs['Color'], a2.inputs[0]); L(a2.outputs[0], hsv.inputs['Value']); L(base, hsv.inputs['Color']); L(hsv.outputs[0], I['Base Color'])
        bump(t, b, tex(t, 4, 2), .06, .03)
    elif kind in ('gold', 'silver'):
        I['Base Color'].default_value = lin('#e6c288' if kind == 'gold' else '#e4e2e2'); I['Metallic'].default_value = 1; I['Specular Tint'].default_value = lin('#fff0cf' if kind == 'gold' else '#ffffff')
        q = N('ShaderNodeMapRange'); q.inputs[3].default_value, q.inputs[4].default_value = (.14, .30) if tone != 'polish' else (.08, .16); L(tex(t, 6), q.inputs[0]); L(q.outputs[0], I['Roughness'])
        if tone == 'satin': bump(t, b, tex(t, 14, 4), .12, .02)
    elif kind == 'glass':
        I['Transmission Weight'].default_value = 1; I['Roughness'].default_value = 0; I['IOR'].default_value = 1.43; I['Base Color'].default_value = (1, 1, 1, 1)
        v = N('ShaderNodeVolumeAbsorption'); L(v.outputs[0], o.inputs['Volume'])
        v.inputs['Color'].default_value, v.inputs['Density'].default_value = {'cherry': ((.88, .006, .05, 1), 3.3), 'cherry2': ((.88, .006, .05, 1), 2.3), 'blush': ((.995, .47, .52, 1), 1.15), 'blush2': ((.995, .47, .52, 1), .75), 'clear': ((.99, .93, .93, 1), .25)}[tone]
    elif kind == 'enamel':
        I['Base Color'].default_value = lin({'white': '#fbf3e6', 'blush': '#f5c5c6', 'letter': '#74092f'}[tone]); I['Roughness'].default_value = .32; I['Coat Weight'].default_value = .8; I['Coat Roughness'].default_value = .06; I['Coat IOR'].default_value = 1.45
        if tone != 'letter': I['Subsurface Weight'].default_value = .1; I['Subsurface Radius'].default_value = (.2, .12, .09); I['Subsurface Scale'].default_value = .2
    elif kind == 'thread':
        I['Base Color'].default_value = lin(tone or '#e9cdb8'); I['Roughness'].default_value = .5; I['Sheen Weight'].default_value = .4
    elif kind == 'table':
        I['Base Color'].default_value = (0.86, 0.7322, 0.7658, 1); I['Roughness'].default_value = .62; I['Specular IOR Level'].default_value = .0
    return m

# ---------- geometry ----------
def obj(name, data, material, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    if not data.materials: data.materials.append(None)
    o = bpy.data.objects.new(name, data); S.collection.objects.link(o); o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = mat(material) if isinstance(material, str) else material
    o.location = loc; o.rotation_euler = rot; o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3; o.parent = parent; return o
_cache = {}
def cached(key, fn):
    if key not in _cache: _cache[key] = fn()
    return _cache[key]
def grid(rows, cols, f, wrap_u=False, wrap_v=False, name='grid'):
    """mesh from f(u, v) with u, v in 0..1"""
    V = [f(i / (rows if wrap_u else rows - 1), j / (cols if wrap_v else cols - 1)) for i in range(rows) for j in range(cols)]
    F = [(i * cols + j, i * cols + (j + 1) % cols, ((i + 1) % rows) * cols + (j + 1) % cols, ((i + 1) % rows) * cols + j) for i in range(rows if wrap_u else rows - 1) for j in range(cols if wrap_v else cols - 1)]
    d = bpy.data.meshes.new(name); d.from_pydata(V, [], F); b = bmesh.new(); b.from_mesh(d); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(d); b.free()
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); return d
def bead(r, hole=.055, rx=None, wob=0, seed=0):
    """a drilled ball: hole along x with a soft lip"""
    def make():
        lip = .03; rr = rx or r; pr = []; a0 = math.asin(min(1, (hole + lip) / r))
        for k in range(9): a = pi / 2 + pi / 2 * k / 8; pr.append((rr * cos(a0) - lip * .6 + lip * .6 * sin(a - pi / 2 + pi / 2) - .0, hole + lip + lip * cos(a))) if False else None
        pr = [(rr * cos(a0) - .32 * r, hole), (rr * cos(a0) - lip, hole)] + [(rr * cos(a0) - lip * (1 - sin(q)), hole + lip * (1 - cos(q))) for q in np.linspace(.2, pi / 2, 6)] + [(rr * cos(a), r * sin(a)) for a in np.linspace(a0 + .02, pi - a0 - .02, 72)]
        pr += [(-rr * cos(a0) + lip * (1 - sin(q)), hole + lip * (1 - cos(q))) for q in np.linspace(pi / 2, .2, 6)] + [(-rr * cos(a0) + lip, hole), (-rr * cos(a0) + .32 * r, hole)]
        def f(u, v):
            x, q = pr[round(u * (len(pr) - 1))]; p = Vector((x, q * cos(v * 2 * pi), q * sin(v * 2 * pi)))
            if wob: p *= 1 + wob * noise.noise(p * 2.2 + Vector((seed * 7.3, 0, 0)))
            return p
        # through the hole, so that the glass is one closed body
        return grid(len(pr), 72, f, True, True, 'bead')
    return cached(('bead', r, hole, rx, wob, seed), make)
def ball(r, n=48): return cached(('ball', r, n), lambda: grid(n // 2 + 1, n, lambda u, v: (r * sin(u * pi) * cos(v * 2 * pi), r * sin(u * pi) * sin(v * 2 * pi), r * cos(u * pi)), False, True, 'ball'))
def torus(R, r, sy=1, n=64): return cached(('torus', R, r, sy, n), lambda: grid(n, 20, lambda u, v: ((R + r * cos(v * 2 * pi)) * cos(u * 2 * pi), (R * sy + r * cos(v * 2 * pi)) * sin(u * 2 * pi), r * sin(v * 2 * pi)), True, True, 'torus'))
def tube(pts, r, taper=None, res=6, cyclic=False):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.use_fill_caps = True; c.resolution_u = 12
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.order_u = 4; s.use_endpoint_u = not cyclic; s.use_cyclic_u = cyclic
    for i, q in enumerate(pts): s.points[i].co = (*q, 1); s.points[i].radius = taper(i / (len(pts) - 1)) if taper else 1
    return c
def rod(x0, x1, r): return tube([(x0, 0, 0), (x0 * .66 + x1 * .34, 0, 0), (x0 * .34 + x1 * .66, 0, 0), (x1, 0, 0)], r)
def glyph_flat(ch, z):
    """for an outline that crosses itself (w): the area with a winding number other than nought"""
    from mathutils.geometry import delaunay_2d_cdt
    polys = []
    for q in GLYPHS[ch]['contours']:
        P = []
        for o, *p in q:
            if o == 'C': a = Vector(P[-1]); b, c, d = Vector(p[:2]), Vector(p[2:4]), Vector(p[4:]); P += [tuple(a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3) for t in (k / 12 for k in range(1, 13))]
            else: P.append(tuple(p))
        if math.dist(P[0], P[-1]) < 1e-4: P.pop()
        polys.append(P)
    V = [Vector(p) for P in polys for p in P]; E = []; n = 0
    for P in polys: E += [(n + i, n + (i + 1) % len(P)) for i in range(len(P))]; n += len(P)
    v, _, f, *_ = delaunay_2d_cdt(V, E, [], 0, 1e-6)
    def wind(x, y):
        w = 0
        for P in polys:
            for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]):
                if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0: w += 1 if y1 > y0 else -1
        return w
    keep = [t for t in f if wind(sum(v[i].x for i in t) / len(t), sum(v[i].y for i in t) / len(t))]
    d = bpy.data.meshes.new('flat'); d.from_pydata([(p.x, p.y, z) for p in v], [], keep); return d
def glyph(ch, depth):
    def make():
        c = bpy.data.curves.new('glyph', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = depth; c.bevel_depth = .006; c.bevel_resolution = 2; c.offset = -.004; c.resolution_u = 16
        for q in GLYPHS[ch]['contours']:
            P = []  # knots: [handle in, point, handle out]
            for o, *p in q:
                if o == 'M': P.append([p, p, None])
                elif o == 'L': x, y = P[-1][1]; P[-1][2] = [x + (p[0] - x) / 3, y + (p[1] - y) / 3]; P.append([[p[0] - (p[0] - x) / 3, p[1] - (p[1] - y) / 3], p, None])
                else: P[-1][2] = p[:2]; P.append([p[2:4], p[4:], None])
            if math.dist(P[0][1], P[-1][1]) < 1e-3: P[0][0] = P.pop()[0]
            else: a, z = P[0][1], P[-1][1]; P[-1][2] = [z[0] + (a[0] - z[0]) / 3, z[1] + (a[1] - z[1]) / 3]; P[0][0] = [a[0] - (a[0] - z[0]) / 3, a[1] - (a[1] - z[1]) / 3]
            s = c.splines.new('BEZIER'); s.bezier_points.add(len(P) - 1); s.use_cyclic_u = True
            for b, (h1, p, h2) in zip(s.bezier_points, P): b.handle_left_type = b.handle_right_type = 'FREE'; b.co = (*p, 0); b.handle_left = (*h1, 0); b.handle_right = (*h2, 0)
        return c
    return cached(('glyph', ch, depth), make)

# ---------- pieces: each returns an empty whose origin is the pivot; lying on the table when z of the empty is REST ----------
def empty(name): o = bpy.data.objects.new(name, None); S.collection.objects.link(o); return o
def outline_body(outline, prof, rings=28, n=160, name='body', film=None):
    """a pillow over a closed outline; prof(s) = half thickness at s = 0 centre .. 1 edge"""
    P = [outline(j / n) for j in range(n)]
    V, F = [], []
    for sgn in (1, -1):
        base = len(V)
        for i in range(rings + 1):
            s = sin(i / rings * pi / 2)
            for x, y in P: V.append((x * s, y * s, sgn * (prof(s) if not film else (film(x * s, y * s) if i < rings else 0))))
        for i in range(rings):
            for j in range(n): F.append((base + i * n + j, base + i * n + (j + 1) % n, base + (i + 1) * n + (j + 1) % n, base + (i + 1) * n + j)[::sgn])
    d = bpy.data.meshes.new(name); d.from_pydata(V, [], F); b = bmesh.new(); b.from_mesh(d); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-4); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(d); b.free()
    d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); return d
def jump(e, metal):
    """the ring that holds a charm on the thread; the thread passes at the origin"""
    obj('ring', torus(.21, .036, 1.25), metal, e, (0, -.17, 0), (0, math.radians(52), 0))
    obj('eye', torus(.115, .036), metal, e, (0, -.50, 0))
def heart(t, w=1):
    a = t * 2 * pi; x = 16 * sin(a) ** 3; y = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a); y = (y + 2.4) / 17; y = y if y > -.68 else -.68 - .14 * math.tanh((-.68 - y) / .14); return (x / 17 * w, y * w)
def star(t, R=.95, r=.50):
    P = [Vector((q * cos(pi / 2 + k * pi / 5), q * sin(pi / 2 + k * pi / 5))) for k, q in enumerate((R, r) * 5)]; a = (t % 1) * 10; i = int(a); f = a - i
    A, B = P[i], P[(i + 1) % 10]; cut = .13 if i % 2 == 0 else 0; g = f if i % 2 == 0 else 1 - f; tip, val = (A, B) if i % 2 == 0 else (B, A)
    if g < .16:      # round the tip
        w = g / .16; e = tip.lerp(val, .16); top = tip * .955; m = tip.lerp(val, .035) * .985; return tuple(top * (1 - w) ** 2 + m * 2 * w * (1 - w) + e * w * w)
    return tuple(tip.lerp(val, g))
def inflate(outline, thick, n=150, lim=1.15):
    """smooth pillow height over an outline: the shape a soap film takes, so there is no crease anywhere"""
    P = np.array([outline(k / 400) for k in range(400)]); xs = np.linspace(-lim, lim, n); X, Y = np.meshgrid(xs, xs, indexing='ij'); inside = np.zeros_like(X, bool)
    for (x0, y0), (x1, y1) in zip(P, np.roll(P, -1, 0)):
        c = (y0 > Y) != (y1 > Y); inside ^= c & (X < (x1 - x0) * (Y - y0) / ((y1 - y0) or 1e-9) + x0)
    u = np.zeros_like(X)
    for _ in range(9000): u[1:-1, 1:-1] = np.where(inside[1:-1, 1:-1], .25 * (u[2:, 1:-1] + u[:-2, 1:-1] + u[1:-1, 2:] + u[1:-1, :-2]) + 1e-4, 0)
    u /= u.max()
    def z(x, y):
        a = (x + lim) / (2 * lim) * (n - 1); b = (y + lim) / (2 * lim) * (n - 1); i = min(n - 2, int(a)); j = min(n - 2, int(b)); a -= i; b -= j
        return thick * max(0, u[i, j] * (1 - a) * (1 - b) + u[i + 1, j] * a * (1 - b) + u[i, j + 1] * (1 - a) * b + u[i + 1, j + 1] * a * b) ** .5
    return z
def strip(path, width, wdir, name='strip', n=64, m=9, th=.05, crease=.05):
    """satin or metal band along path(u) with half width width(u) in direction wdir(u); slightly cupped"""
    def f(u, v):
        s = v * 2 - 1; p = Vector(path(u)); d = Vector(wdir(u)).normalized(); t = (Vector(path(min(1, u + .01))) - Vector(path(max(0, u - .01)))).normalized(); q = d.cross(t).normalized()
        return p + d * width(u) * s + q * (crease * (s * s) - .35 * crease * cos(s * pi * 2.0))
    d = grid(n, m, f, name=name); return d
def solid(o, th, seg=2):
    k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = th; k.offset = 0; b = o.modifiers.new('b', 'BEVEL'); b.width = th * .42; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; q = o.modifiers.new('d', 'SUBSURF'); q.levels = q.render_levels = 1; return o
def bow(e, metal, k=1.0, y0=-1.0):
    g = empty('bow'); g.parent = e; g.location = (0, y0, 0); g.scale = (k,) * 3
    for sx in (-1, 1):
        # a loop: out below, round, and back above; the band leans so that its inside shows
        def path(u, sx=sx):
            a = (u - .5) * 2 * pi * .985; r = (cos(a) + 1) / 2
            return (sx * (.06 + 1.06 * r ** .80), .16 * r + .40 * sin(a) * (1 - .35 * (1 - r)) * r ** .35 + .04, .10 + .24 * sin(-a) * r ** .5)
        o = obj('loop', strip(path, lambda u: .085 + .155 * ((1 - cos(u * 2 * pi)) / 2) ** .7, lambda u: (0, .62, .78), n=96, crease=.05), metal, g); solid(o, .05)
        def tail(u, sx=sx): return (sx * (.05 + .60 * u + .14 * sin(u * pi)), -.10 - 1.12 * u + .06 * sin(u * 2 * pi), .06 + .10 * sin(u * pi * 1.5) - .10 * u)
        d = strip(tail, lambda u: .07 + .15 * u, lambda u, sx=sx: (1, sx * .42, .25 * sin(u * 5)), n=40, crease=.06)
        for v in d.vertices:       # swallow tail
            i = v.index // 9; j = v.index % 9
            if i > 30: q = Vector(tail(1)) - Vector(tail(.9)); v.co += q * ((i - 30) / 9) * (abs(j - 4) / 4 - .35) * 1.5
        solid(obj('tail', d, metal, g), .045)
    kn = obj('knot', grid(20, 28, lambda u, v: ((.135 + .012 * cos(v * 2 * pi * 6)) * cos(v * 2 * pi) * sin(u * pi) ** .55, .19 * cos(u * pi), .15 * sin(v * 2 * pi) * sin(u * pi) ** .55), False, True), metal, g, (0, .03, .12)); kn.scale = (1.15, 1.1, 1.1)
    obj('eye2', torus(.10, .034), metal, g, (0, .30, .10))
def leaf(metal, L=1.35, W=.36):
    def f(u, v):
        s = v * 2 - 1; w = W * sin(pi * min(1, u ** .82)) ** .85 + .012; vein = .5 + .5 * cos((u * 9 - abs(s) * 1.5) * 2 * pi)
        return (w * s, -L * u, .13 * sin(u * pi) - .10 * abs(s) ** 1.0 * w / W + .05 * (1 - abs(s)) + .020 * vein * (1 - s * s) * sin(u * pi) - .035 * math.exp(-(s / .07) ** 2) * (1 - u))
    return cached(('leaf', L, W), lambda: grid(120, 41, f))
def cherries(e, tone, metal, leafy=True, k=1.0):
    g = empty('cherries'); g.parent = e; g.scale = (k,) * 3; r = .80; big = {'cherry': 'cherry2', 'blush': 'blush2'}[tone]
    for (x, y, z, tilt), via in (((-.74, -2.95, r - .5, .16), ((-.02, -.66, .06), (-.10, -1.05, .30), (-.42, -1.55, .40))), ((.86, -2.34, r - .5, -.30), ((.06, -.62, .06), (.10, -.90, .22), (.62, -1.10, .36)))):
        h = empty('ch'); h.parent = g; h.location = (x, y, z); h.rotation_euler = (0, 0, -tilt)
        obj('fruit', cached('fruit', lambda: grid(64, 96, lambda u, v: (lambda a, q: (q * cos(v * 2 * pi) * 1.03, r * cos(a) * .97 - .16 * math.exp(-(sin(a) / .30) ** 2) * (1 if cos(a) > 0 else .10), q * sin(v * 2 * pi)))(u * pi, r * sin(u * pi)), False, True)), 'glass:' + big, h)
        obj('pin', tube([(0, r * .83, 0), (0, .3, 0), (0, -.3, 0), (0, -r * .72, 0)], .030), metal, h)
        obj('cap', cached('cap', lambda: grid(12, 32, lambda u, v: ((.02 + .15 * u) * cos(v * 2 * pi), .06 - .09 * u * u, (.02 + .15 * u) * sin(v * 2 * pi)), False, True)), metal, h, (0, r * .80, 0))
        top = Matrix.Translation((x, y, z)) @ Euler((0, 0, -tilt)).to_matrix().to_4x4() @ Vector((0, r * .80, 0)); a = Matrix.Translation((x, y, z)) @ Euler((0, 0, -tilt)).to_matrix().to_4x4() @ Vector((0, r * 1.25, .05))
        obj('stem', tube([*via, a, top], .050, lambda u: 1 - .25 * sin(u * pi)), metal, g)
    obj('join', ball(.105), metal, g, (.02, -.68, .05), scale=(1, 1.1, 1))
    if leafy: obj('leaf', leaf(metal, 1.75, .47), metal, g, (-.06, -.72, .12), (0, .12, -.86)); solid(g.children[-1], .03)
def piece(key, z=None):
    """key as in sprites.json: pearl-white, glass-cherry, letter-a, cherry-cherry ..."""
    id, _, tone = key.rpartition('-'); var = 0
    if tone in 'bcd' and id.startswith('pearl-'): var = 'abcd'.index(tone); id, _, tone = id.rpartition('-')
    e = empty(key); rest = .5; dark = {'white': '#ead2bd', 'blush': '#ead2bd'}
    if id == 'pearl': o = obj('pearl', bead(.5, .05, wob=.022 if tone != 'wine' else .012, seed=var + 1), f'pearl:{tone}', e); o.color = ((.35, .95, .0, .65)[var],) * 3 + (1,); o.rotation_euler = (var * 1.7 + .3, 0, 0); o.rotation_euler.z = pi * (var % 2)
    elif id == 'small-pearl': obj('pearl', bead(.33, .045, wob=.02, seed=9), f'pearl:{tone}', e); rest = .36
    elif id == 'glass': obj('glass', bead(.5, .055), f'glass:{tone}', e); obj('thread', rod(-.5, .5, .017), 'thread', e)
    elif id == 'spacer':
        n = 11; obj('core', torus(.20, .05), tone, e, (0, 0, 0), (0, pi / 2, 0), (1, 1, 1))
        for i in range(n): a = 2 * pi * (i + .25) / n; obj('grain', ball(.088, 32), tone, e, (0, .27 * cos(a), .27 * sin(a)))
        rest = .44
    elif id in ('letter', 'letter-blush'):
        A, B = .60, .775; b = lambda s: max(0, 1 - s ** 2.6)
        el = lambda R: (lambda t: ((A + R) * cos(t * 2 * pi), (B + R) * sin(t * 2 * pi)))
        # body of polished metal: a barrel with a rounded rim standing a hair above the enamel
        pr = [(-.13, .235), (-.112, .262), (-.075, .278), (-.035, .268), (-.006, .225), (.0, .13), (0, -.13), (-.006, -.225), (-.05, -.27), (-.16, -.28), (-.5, -.28)]
        smooth = []
        for i in range(len(pr) - 1):
            for q in range(4): p0, p1, p2, p3 = (Vector(pr[max(0, min(len(pr) - 1, i + d))]) for d in (-1, 0, 1, 2)); f = q / 4; smooth.append(tuple(.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)))
        smooth.append(pr[-1])
        obj('rim', cached('rim', lambda: grid(len(smooth), 128, lambda u, v: (lambda q: (*el(q[0])(v), q[1]))(smooth[round(u * (len(smooth) - 1))]), False, True)), 'gold:polish', e)
        dome = lambda x, y: .235 + .052 * (1 - (x / (A - .1)) ** 2 - (y / (B - .1)) ** 2)
        obj('face', cached('face', lambda: grid(24, 96, lambda u, v: (lambda x, y: (x, y, dome(x, y)))(*[u * q for q in el(-.105)(v)]), False, True)), 'enamel:blush' if id == 'letter-blush' else 'enamel:white', e)
        if tone in GLYPHS:
            def g():
                q = bpy.data.objects.new('tmp', glyph_flat(tone, .024) if tone == 'w' else glyph(tone, .02)); S.collection.objects.link(q); bpy.context.view_layer.update(); d = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(q)
                bm = bmesh.new(); bm.from_mesh(d); bmesh.ops.triangulate(bm, faces=bm.faces)
                for _ in range(3):
                    ed = [k for k in bm.edges if k.calc_length() > .07]
                    if ed: bmesh.ops.subdivide_edges(bm, edges=ed, cuts=1, use_grid_fill=False); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
                for v in bm.verts: v.co.z += dome(v.co.x, v.co.y) - .012
                bm.to_mesh(d); bm.free(); return d
            obj('sign', cached(('sign', tone), g), 'enamel:letter', e)
        rest = .30
    elif id == 'cherry': jump(e, 'gold'); cherries(e, tone, 'gold')
    elif id == 'bow': jump(e, tone); bow(e, tone, 1.12, -.98)
    elif id == 'heart':
        jump(e, 'gold'); o = obj('heart', cached('heart', lambda: outline_body(heart, None, 40, 220, film=inflate(heart, .46))), f'glass:{tone}', e, (0, -1.50, -.02)); o.scale = (1.02, 1.02, 1)
        obj('peg', tube([(0, -.60, 0), (0, -.72, 0), (0, -.95, 0), (0, -1.12, 0)], .045), 'gold', e); obj('collar', ball(.10, 32), 'gold', e, (0, -.80, 0), scale=(1.2, .6, 1.2))
    elif id == 'star': jump(e, tone); obj('star', cached('star', lambda: outline_body(star, lambda s: .05 + .25 * (1 - s) if s < .999 else 0, 24, 400)), tone, e, (0, -1.48, -.12), (0, 0, .10)); obj('eye3', torus(.10, .034), tone, e, (-.09, -.60, -.05))
    elif id == 'flower':
        jump(e, 'gold')
        for i in range(5): a = pi / 2 + pi / 5 + i * 2 * pi / 5; o = obj('petal', cached(('petal', i), lambda: bead(.36, .03, rx=.42, wob=.03, seed=20 + i)), f'pearl:{tone}', e, (.50 * cos(a), -1.42 + .50 * sin(a), -.10), (0, 0, a))
        obj('mid', ball(.17), 'gold', e, (0, -1.42, .16))
        for i in range(9): a = i * 2 * pi / 9; obj('grain', ball(.055, 24), 'gold', e, (.20 * cos(a), -1.42 + .20 * sin(a), .13))
        obj('pin', tube([(0, -.60, 0), (0, -.8, -.05), (0, -1, -.05), (0, -1.3, 0)], .04), 'gold', e)
    e.location.z = rest if z is None else z
    return e
LEN = {'pearl': .985, 'small-pearl': .64, 'glass': .985, 'spacer': .19, 'letter': 1.21, 'letter-blush': 1.21}

def table():
    d = bpy.data.meshes.new('table'); k = 300; d.from_pydata([(-k, -k, 0), (k, -k, 0), (k, k, 0), (-k, k, 0)], [], [(0, 1, 2, 3)]); return obj('table', d, 'table')
def tree(o): return [o] + [q for c in o.children for q in tree(c)]
def bounds(objs):
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); lo = np.full(3, 1e9); hi = -lo
    for o in objs:
        if o.type not in ('MESH', 'CURVE') or o.name.startswith('table'): continue
        q = o.evaluated_get(dg); m = q.to_mesh(); a = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', a); M = np.array(o.matrix_world); a = a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; q.to_mesh_clear()
        lo = np.minimum(lo, a.min(0)); hi = np.maximum(hi, a.max(0))
    return lo, hi
def camera():
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); S.collection.objects.link(o); S.camera = o; c.clip_end = 500; return o
def render(path, w, h, samples=None):
    if samples: C.samples = samples
    S.render.resolution_x = int(w); S.render.resolution_y = int(h); S.render.resolution_percentage = 100; S.render.filepath = path; bpy.ops.render.render(write_still=True)
def ortho(cam, x0, y0, x1, y1, px, path, samples=None):
    """straight from above; the rectangle in units, px per unit"""
    w, h = round((x1 - x0) * px), round((y1 - y0) * px); cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = w / px; cam.location = (x0 + w / px / 2, y1 - h / px / 2, 40); cam.rotation_euler = (0, 0, 0); render(path, w, h, samples)
