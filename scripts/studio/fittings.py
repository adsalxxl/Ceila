# The metal and cord a strand is held by: clip, cord, chain. Same light and measures as the pieces.
#   blender -b --factory-startup --python scripts/studio/fittings.py -- [--samples 64]     then: node scripts/studio/fittings.mjs
import os, sys, json, inspect; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import products as P
from products import *
def silver(fn):
    ns = dict(vars(P)); exec(inspect.getsource(fn).replace("'gold", "'silver"), ns); return ns[fn.__name__]
def cord(e, metal):
    obj('knot', ball(.30, 40), metal + ':polish', e, (0, .15, .34))
    obj('cord', tube([(0, .3, .3), (-.18, 1.0, .2), (-.62, 2.2, .12), (-.5, 3.4, .12), (0, 3.85, .12), (.5, 3.4, .12), (.62, 2.2, .12), (.18, 1.0, .2), (0, .3, .3)], .07, res=8), 'thread:#c0566e', e)
def links(e, metal):
    # exactly two links, to be laid end to end
    d = torus(.30 / 2 * .72, .032, 1.0, 24)
    for i in range(2): o = obj('link', d, metal, e, ((i - .5) * .21, 0, .12), (.75 if i % 2 else -.75, 0, 0)); o.scale = (1.45, 1, 1)
MAKE = {'clip-gold': lambda e: clip(e, 0, .15, 1.0), 'clip-silver': lambda e: silver(clip)(e, 0, .15, 1.0), 'cord-gold': lambda e: cord(e, 'gold'), 'cord-silver': lambda e: cord(e, 'silver'), 'chain-gold': lambda e: links(e, 'gold'), 'chain-silver': lambda e: links(e, 'silver')}
if __name__ == '__main__':
    PX = 160; os.makedirs(OUT + '/fittings', exist_ok=True); T = table(); cam = camera(); n = C.samples
    for t in [t for t in bpy.data.objects if t.name.startswith('table') and t is not T]: bpy.data.objects.remove(t)
    for key, make in MAKE.items():
        e = empty(key); make(e); parts = [o for o in tree(e) if o.type != 'EMPTY']; lo, hi = bounds(parts); m = .04; h = hi[2]
        r = [lo[0] - m, lo[1] - m, hi[0] + m, hi[1] + m]; s = [lo[0] - .5, lo[1] - .5 - h * 1.1, hi[0] + .5 + h * 1.2, hi[1] + .5]
        T.visible_camera = False; ortho(cam, *r, PX, f'{OUT}/fittings/{key}.png')
        T.visible_camera = True
        for o in parts: o.visible_camera = False
        ortho(cam, *s, PX / 2, f'{OUT}/fittings/{key}.shadow.png')
        json.dump({'px': PX, 'cx': -r[0] * PX, 'cy': r[3] * PX, 'len': 0, 'shadow': {'dx': s[0] * PX, 'dy': -s[3] * PX}}, open(f'{OUT}/fittings/{key}.json', 'w'))
        for o in list(tree(e)): bpy.data.objects.remove(o, do_unlink=True)
        print('SHOT', key, flush=True)
