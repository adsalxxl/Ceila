# Finds a table colour and exposure in the family of the ground colour, a little lighter (cut.mjs and develop.mjs then set the exact ground): blender -b --factory-startup --python scripts/studio/calibrate.py -- --samples 64
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *
T = table(); cam = camera(); C.use_denoising = False; goal = lin(opt('--ground', '#f6d3d1')); a = [.86, .6, .58, 1]; p = OUT + '/cal.png'; ev = S.view_settings.exposure
for k in range(12):
    mat('table').node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = a; ortho(cam, 0, 0, 1, 1, 16, p)
    im = bpy.data.images.load(p); q = np.array(im.pixels[:]).reshape(-1, 4)[:, :3].mean(0); bpy.data.images.remove(im); m = [(v / 12.92) if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in q]
    if k > 0: ev += .8 * math.log2(max(.3, goal[0] / m[0]) ) * 1.0; S.view_settings.exposure = ev
    for c in (1, 2): a[c] *= ((goal[c] / goal[0]) / (m[c] / m[0])) ** .6
    a[0] = .86; print('CAL', [round(v * 255, 1) for v in q], 'ev', round(ev, 3), 'table', [round(v, 4) for v in a[:3]], flush=True)
