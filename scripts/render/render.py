# Photographs the scenes written by scenes.mjs with Blender's path tracer (CPU is enough).
#   blender -b --factory-startup --python scripts/render/render.py -- [--only name,name] [--samples 96] [--scale 1] [--threads 0]
# Writes .render/out/<name>.png; scripts/render/webp.mjs turns them into the webp files under public/.
import bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector, Euler

root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
tmp = os.path.join(root, '.render')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k, d: args[args.index(k) + 1] if k in args else d
only = opt('--only', '').split(',') if '--only' in args else None
samples, scale, threads = int(opt('--samples', 96)), float(opt('--scale', 1)), int(opt('--threads', 0))

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
S.cycles.device = 'CPU'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'
S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = 0.05
S.cycles.max_bounces = 10; S.cycles.transmission_bounces = 8; S.cycles.glossy_bounces = 5; S.cycles.diffuse_bounces = 3; S.cycles.transparent_max_bounces = 16
S.cycles.caustics_refractive = True; S.cycles.caustics_reflective = False; S.cycles.blur_glossy = 0.6; S.cycles.sample_clamp_indirect = 6
S.render.film_transparent = True; S.cycles.film_transparent_glass = False
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'; S.render.image_settings.compression = 10
S.view_settings.view_transform = 'Khronos PBR Neutral'; S.view_settings.look = 'None'
if threads: S.render.threads_mode = 'FIXED'; S.render.threads = threads
S.render.use_persistent_data = True

def lin(h): return [(int(h[i:i + 2], 16) / 255 / 12.92 if int(h[i:i + 2], 16) / 255 <= .04045 else ((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4) for i in (1, 3, 5)] + [1]

# ---------- materials ----------
def new(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial'); b = t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(b.outputs[0], o.inputs['Surface'])
    return m, t, b, o

def edge_ramp(t, stops):
    w = t.nodes.new('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = 0.5
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].position, e[0].color = stops[0][0], lin(stops[0][1]); e[1].position, e[1].color = stops[-1][0], lin(stops[-1][1])
    for p, c in stops[1:-1]: k = e.new(p); k.color = lin(c)
    t.links.new(w.outputs['Facing'], r.inputs[0]); return r

PEARL = { 'white': ('#f3e8e0', '#e6d2c8', '#b98784'), 'blush': ('#f7cac8', '#e29aa2', '#a9546b'), 'wine': ('#7d1c3a', '#560d26', '#2a0316'),
          'face': ('#f9efe6', '#f3e5da', '#e3c4ba'), 'faceblush': ('#ffe2de', '#f3c2c4', '#dd949e') }

def material(key, dens=1.0):
    kind, _, tone = key.partition(':')
    if kind == 'glass' and tone != 'clear': key = f'{key}:{dens:.2f}'
    if key in bpy.data.materials: return bpy.data.materials[key]
    m, t, b, o = new(key); I = b.inputs
    if kind == 'pearl':
        a, c, e = PEARL[tone]; r = edge_ramp(t, [(0.0, a), (0.45, c), (0.95, e)]); t.links.new(r.outputs[0], I['Base Color'])
        flat = tone.startswith('face')
        I['Roughness'].default_value = 0.36 if flat else 0.27; I['IOR'].default_value = 1.75 if flat else 2.1
        I['Coat Weight'].default_value = 1; I['Coat Roughness'].default_value = 0.08 if flat else 0.085; I['Coat IOR'].default_value = 1.6 if flat else 1.75
        if tone != 'wine': I['Subsurface Weight'].default_value = 0.12; I['Subsurface Radius'].default_value = (0.2, 0.12, 0.1); I['Subsurface Scale'].default_value = 0.35
        I['Thin Film Thickness'].default_value = 0 if flat or tone == 'wine' else 330; I['Thin Film IOR'].default_value = 1.33
    elif kind == 'metal':
        I['Base Color'].default_value = lin('#e3c083' if tone == 'gold' else '#e9e9ec'); I['Metallic'].default_value = 1
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 9; n.inputs['Detail'].default_value = 3
        q = t.nodes.new('ShaderNodeMapRange'); q.inputs['To Min'].default_value = 0.1; q.inputs['To Max'].default_value = 0.24
        g = t.nodes.new('ShaderNodeTexCoord'); t.links.new(g.outputs['Object'], n.inputs['Vector']); t.links.new(n.outputs[0], q.inputs[0]); t.links.new(q.outputs[0], I['Roughness'])
    elif kind == 'enamel':
        I['Base Color'].default_value = lin('#86082c'); I['Roughness'].default_value = 0.3; I['Coat Weight'].default_value = 1; I['Coat Roughness'].default_value = 0.03
    elif kind == 'thread':
        I['Base Color'].default_value = lin('#a33a55'); I['Roughness'].default_value = 0.55; I['Sheen Weight'].default_value = 0.6
    elif kind == 'glass':
        I['Transmission Weight'].default_value = 1; I['Roughness'].default_value = 0.0; I['IOR'].default_value = 1.5; I['Base Color'].default_value = (1, 1, 1, 1)
        if tone == 'cherry':
            v = t.nodes.new('ShaderNodeVolumeAbsorption'); t.links.new(v.outputs[0], o.inputs['Volume'])
            v.inputs['Color'].default_value = (0.88, 0.006, 0.12, 1); v.inputs['Density'].default_value = 2.25 * dens
        else:
            # Pale glass on a transparent picture: the page itself shows through the middle. A tint cannot be stored as a
            # filter in an alpha channel (it would come out as grey), so the colour is given as light coming out of the glass.
            pink = tone == 'blush'
            I['Base Color'].default_value = (1, .60, .66, 1) if pink else (1, .97, .97, 1)
            node = t.nodes.new; link = t.links.new
            tr = node('ShaderNodeBsdfTransparent'); em = node('ShaderNodeEmission'); em.inputs[0].default_value = (1, .30, .40, 1) if pink else (1, .93, .93, 1); em.inputs[1].default_value = 0.92
            inner = node('ShaderNodeMixShader'); inner.inputs[0].default_value = 0.3 if pink else 0.04; link(tr.outputs[0], inner.inputs[1]); link(em.outputs[0], inner.inputs[2])
            w = node('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = 0.4; r = node('ShaderNodeMapRange')
            r.inputs['From Min'].default_value = 0.05; r.inputs['From Max'].default_value = 0.85; r.inputs['To Min'].default_value = 0.86; r.inputs['To Max'].default_value = 0.55
            x = node('ShaderNodeMixShader'); link(w.outputs['Facing'], r.inputs[0]); link(r.outputs[0], x.inputs[0]); link(b.outputs[0], x.inputs[1]); link(inner.outputs[0], x.inputs[2])
            fr = node('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.62; gl = node('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.02; top = node('ShaderNodeMixShader')  # the lamps, at full strength
            ge = node('ShaderNodeNewGeometry'); front = node('ShaderNodeMath'); front.operation = 'MULTIPLY_ADD'  # only where light comes in: fr * (1 - back)
            nb = node('ShaderNodeMath'); nb.operation = 'SUBTRACT'; nb.inputs[0].default_value = 1; link(ge.outputs['Backfacing'], nb.inputs[1])
            link(fr.outputs[0], front.inputs[0]); link(nb.outputs[0], front.inputs[1]); front.inputs[2].default_value = 0; link(front.outputs[0], top.inputs[0]); link(x.outputs[0], top.inputs[1]); link(gl.outputs[0], top.inputs[2]); link(top.outputs[0], o.inputs['Surface'])
    m.name = key; return m

# ---------- geometry ----------
meshes = {}
def mesh(name):
    if name in meshes: return meshes[name]
    p = np.fromfile(f'{tmp}/geo/{name}.pos', np.float32); n = np.fromfile(f'{tmp}/geo/{name}.nor', np.float32).reshape(-1, 3); ix = np.fromfile(f'{tmp}/geo/{name}.idx', np.uint32).astype(np.int32)
    tri = ix.reshape(-1, 3); v = p.reshape(-1, 3)
    ok = np.linalg.norm(np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]), axis=1) > 1e-12; tri = tri[ok]
    d = bpy.data.meshes.new(name); d.vertices.add(len(v)); d.vertices.foreach_set('co', p)
    d.loops.add(tri.size); d.loops.foreach_set('vertex_index', tri.ravel()); d.polygons.add(len(tri)); d.polygons.foreach_set('loop_start', np.arange(0, tri.size, 3, dtype=np.int32))
    d.update(); d.validate(); d.polygons.foreach_set('use_smooth', np.ones(len(d.polygons), bool)); d.normals_split_custom_set_from_vertices(n.tolist())
    meshes[name] = d; return d

def tube(points, r=0.032):
    c = bpy.data.curves.new('thread', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4
    s = c.splines.new('POLY'); s.points.add(len(points) - 1)
    for i, q in enumerate(points): s.points[i].co = (*q, 1)
    return c

# ---------- the photo table ----------
# y is up in the picture and z looks at the camera, exactly as in the live strand.
def light(name, loc, w, h, power, color=(1, .985, .96)):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = h; l.energy = power; l.color = color
    o = bpy.data.objects.new(name, l); return o

def rig(coll, R, cam_rot, things, paper):
    k = R * R
    for n, d, w, h, p, c in [
        ('key', (-1.25, 1.5, 2.1), 1.9, 1.6, 92, (1, .985, .96)), ('strip', (2.1, .25, .8), .3, 2.6, 34, (1, .97, .95)),
        ('top', (.2, 2.4, -.2), 2.4, 1.0, 44, (1, .99, .98)), ('low', (.3, -1.9, 1.3), 1.5, .6, 9, (1, .86, .84)), ('back', (-1.9, -.2, -.35), .5, 1.6, 8, (1, .88, .86)),
        ('shade', (-.42, .72, 2.5), 1.9, 1.9, 80, (1, 1, 1))]:
        o = light(n, d, w * R, h * R, p * k, c); v = Vector(d) * R; o.location = cam_rot @ v; o.rotation_euler = (cam_rot @ v).to_track_quat('Z', 'Y').to_euler(); coll.objects.link(o)
        # the paper sees one lamp only, soft and nearly overhead; the pieces see all the others
        o.light_linking.receiver_collection = paper if n == 'shade' else things

world = bpy.data.worlds.new('tent'); S.world = world; world.use_nodes = True; wt = world.node_tree
bg = wt.nodes['Background']; geo = wt.nodes.new('ShaderNodeTexCoord'); sep = wt.nodes.new('ShaderNodeSeparateXYZ'); ramp = wt.nodes.new('ShaderNodeValToRGB'); rng = wt.nodes.new('ShaderNodeMapRange')
rng.inputs['From Min'].default_value = -1; wt.links.new(geo.outputs['Generated'], sep.inputs[0]); wt.links.new(sep.outputs['Y'], rng.inputs[0]); wt.links.new(rng.outputs[0], ramp.inputs[0]); wt.links.new(ramp.outputs[0], bg.inputs[0])
e = ramp.color_ramp.elements; e[0].position, e[0].color = 0.1, (.20, .10, .09, 1); e[1].position, e[1].color = 0.9, (1, .93, .9, 1); k = e.new(0.46); k.color = (.42, .30, .28, 1)
bg.inputs[1].default_value = 0.5

def shoot(name, sc):
    v = sc['view']; coll = bpy.data.collections.new(name); S.collection.children.link(coll); obs = []; things = bpy.data.collections.new(name + ' things'); paper = bpy.data.collections.new(name + ' paper')
    for it in sc['items']:
        d = mesh(it['geo']); k = (sum(q * q for q in it['m'][:3])) ** .5; mt = material(it['mat'], {'heart': 1.9, 'glass': 1.35}.get(it['geo'].split('_')[0].split('-')[0], 1.0) / k); o = bpy.data.objects.new(it['geo'], d)
        if not d.materials: d.materials.append(None)
        o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = mt
        m = it['m']; o.matrix_world = Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)]); coll.objects.link(o); obs.append(o)
    for pts in sc['threads']:
        c = tube(pts); c.materials.append(material('thread')); o = bpy.data.objects.new('thread', c); coll.objects.link(o)
    for o in coll.objects: things.objects.link(o)
    bpy.context.view_layer.update()
    # every tenth vertex is enough to frame the picture
    pts = []
    for o in obs:
        n = len(o.data.vertices); a = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3)[::7]
        M = np.array(o.matrix_world); pts.append(a @ M[:3, :3].T + M[:3, 3])
    for t in sc['threads']: pts.append(np.array(t, np.float32))
    pts = np.concatenate(pts); mid = (pts.min(0) + pts.max(0)) / 2
    rot = (Euler((0, math.radians(v['turn']), 0)).to_matrix() @ Euler((-math.radians(v['tilt']) * -1, 0, 0)).to_matrix() @ Euler((0, 0, math.radians(v['spin']))).to_matrix())
    wall = bpy.data.objects.new('wall', mesh_plane()); wall.location = (mid[0], mid[1], -v['wall']); wall.is_shadow_catcher = True; 
    if v.get('kind') != 'piece': coll.objects.link(wall); paper.objects.link(wall)  # loose pieces lie on any ground: no shadow
    cam = bpy.data.cameras.new(name); cam.lens = v['lens']; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; co = bpy.data.objects.new('cam', cam); coll.objects.link(co)
    W, H = v['w'], v['h']; asp = W / H; R3 = np.array(rot); q = (pts - mid) @ R3  # in camera axes
    half = 12 / v['lens']; dist = 30.0; sx = sy = 0.0
    for _ in range(30):
        z = dist - q[:, 2]; x = (q[:, 0] - sx) / z / half; y = (q[:, 1] - sy) / z / half
        sx += (x.max() + x.min()) / 2 * dist * half; sy += (y.max() + y.min()) / 2 * dist * half
        need = max((x.max() - x.min()) / 2 / asp, (y.max() - y.min()) / 2); dist *= 1 + (need / v['fill'] - 1) * 0.8
    # a little room below and to the right for the shadow
    pad = (0.024 if v['wall'] >= 0.8 else 0.012) * dist * half * 2
    loc = Vector(mid) + rot @ Vector((sx + pad, sy - pad, dist)); co.location = loc; co.rotation_euler = rot.to_euler(); cam.clip_end = 1000; cam.clip_start = 0.1
    if v.get('dof'): cam.dof.use_dof = True; cam.dof.focus_distance = dist - float(np.percentile(q[:, 2], 72)); cam.dof.aperture_fstop = 2.8 * 24 / 1000 * 0 + dist / 260
    S.camera = co
    R = float(np.abs(pts - mid).max()); rig(coll, max(R, 0.6) * 1.35, rot, things, paper) 
    for o in coll.objects:
        if o.type == 'LIGHT': o.location += Vector(mid)
    S.render.resolution_x = int(W * scale); S.render.resolution_y = int(H * scale); S.render.resolution_percentage = 100
    S.render.filepath = f'{tmp}/out/{name}.png'; os.makedirs(os.path.dirname(S.render.filepath), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    for o in list(coll.objects): bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(coll); bpy.data.collections.remove(things); bpy.data.collections.remove(paper)

_plane = None
def mesh_plane():
    global _plane
    if _plane is None:
        _plane = bpy.data.meshes.new('plane'); _plane.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)])
        m, t, b, o = new('paper'); b.inputs['Base Color'].default_value = (.9, .62, .64, 1); b.inputs['Roughness'].default_value = 1; _plane.materials.append(m)
    return _plane

scenes = json.load(open(f'{tmp}/scenes.json'))
import time
for name, sc in scenes.items():
    if only and not any(name == n or (n.endswith('*') and name.startswith(n[:-1])) for n in only): continue
    t0 = time.time(); shoot(name, sc); print('SHOT', name, round(time.time() - t0, 1), 's', flush=True)
