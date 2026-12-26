# blender -b --factory-startup --python scripts/studio/sprites.py -- [--only a,b*] [--samples 64] [--px 160]
# Two pictures of every piece from straight above: itself, and its shadow alone on the table. Then: node scripts/studio/cut.mjs
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *
KEYS = [f'pearl-{c}' for c in ('white', 'white-b', 'white-c', 'white-d', 'blush', 'wine')] + [f'small-pearl-{c}' for c in ('white', 'blush', 'wine')] + [f'glass-{c}' for c in ('cherry', 'blush', 'clear')] + [f'spacer-{c}' for c in ('gold', 'silver')]
KEYS += [f'cherry-{c}' for c in ('cherry', 'blush')] + [f'bow-{c}' for c in ('gold', 'silver')] + [f'heart-{c}' for c in ('cherry', 'blush', 'clear')] + [f'flower-{c}' for c in ('white', 'blush')] + [f'star-{c}' for c in ('gold', 'silver')]
KEYS += [f'letter-{c}' for c in 'ceilabdfghjkmnopqrstuvwxyz'] + [f'letter-blush-{c}' for c in 'ceilabdfghjkmnopqrstuvwxyz']
only = opt('--only', '*').split(','); PX = int(opt('--px', 160)); os.makedirs(OUT + '/sprites', exist_ok=True)
fits = lambda k: any(k == o or (o.endswith('*') and k.startswith(o[:-1])) for o in only)
T = table(); cam = camera(); n = C.samples
for key in filter(fits, KEYS):
    e = piece(key); parts = [o for o in tree(e) if o.type != 'EMPTY']; lo, hi = bounds(parts); id = key.rsplit('-', 1)[0]; m = .04
    r = [lo[0] - m, lo[1] - m, hi[0] + m, hi[1] + m]; meta = {'px': PX, 'cx': -r[0] * PX, 'cy': r[3] * PX}
    base = 'letter' if key.startswith('letter') else 'pearl' if key.startswith('pearl') else id
    T.visible_camera = False; ortho(cam, *r, PX, f'{OUT}/sprites/{key}.png')
    if not key.startswith('letter-') or key == 'letter-c':
        h = hi[2]; s = [lo[0] - .5, lo[1] - .5 - h * 1.1, hi[0] + .5 + h * 1.2, hi[1] + .5]; T.visible_camera = True
        for o in parts: o.visible_camera = False
        ortho(cam, *s, PX / 2, f'{OUT}/sprites/{key}.shadow.png', n * 3 if 'glass' in key or 'cherry' in key or 'heart' in key else n); meta['shadow'] = {'dx': s[0] * PX, 'dy': -s[3] * PX}
    meta['len'] = LEN.get('-'.join(key.split('-')[:-1]) if not key.startswith('pearl') else 'pearl', 0) or (LEN['letter'] if base == 'letter' else 0)
    if base == 'letter': g = GLYPHS[key[-1]]; meta['glyph'] = {'x': meta['cx'] - g['w'] / 2 * PX, 'y': meta['cy'] - g['h'] / 2 * PX, 'w': g['w'] * PX, 'h': g['h'] * PX}
    json.dump(meta, open(f'{OUT}/sprites/{key}.json', 'w'))
    for o in list(tree(e)): bpy.data.objects.remove(o, do_unlink=True)
    print('SHOT', key, flush=True)
