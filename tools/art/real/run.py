"""(step 5) build realistic characters: blender -b --factory-startup -P tools/art/real/run.py -- OUT name [name ...]
env: RES (atlas px, default 2048), PREVIEW=1 (Cycles stills of the raw build before baking), NOBAKE=1"""
import sys, os, json, time
sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault('MH_ROOT', os.path.expanduser('~/bs-mh'))
import numpy as np
import bpy
import bl, bake
import juno
BUILDERS = {'human': juno.build}
import brawn, onetwo, rush, uturn, hangtime, airmail, varnisher
import brawn_strata  # (quality reset) BRAWNSTONE as layered stone, not a fortress
BUILDERS['brawn'] = brawn_strata.build; BUILDERS['brawn_keep'] = brawn.build; BUILDERS['onetwo'] = onetwo.build; BUILDERS['rush'] = rush.build; BUILDERS['uturn'] = uturn.build
for _m in (hangtime, airmail, varnisher): BUILDERS[_m.__name__] = _m.build
import hound, shell  # (enemies) my own modelled bodies, no MakeHuman
for _m in (hound, shell): BUILDERS[_m.__name__] = _m.build
import people  # (campaign) the story's people and the region-1 bosses, each their own person
BUILDERS.update(people.BUILDERS)
import pintsize  # (the nine new forms)
BUILDERS['pintsize'] = pintsize.build
argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; WANT = argv[1:]
RES = int(os.environ.get('RES', 2048))
SRCS = {'human': 0.62}
import traceback
def one(name):
    t0 = time.time()
    bl.reset()
    objs, names = BUILDERS[name]()
    if os.environ.get('PREVIEW'):
        H = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'rigs.json')))[people.RIG_OF.get(name, name)]['height']
        dark = os.environ.get('PREVIEW') == 'dark'
        bl.preview(f'{OUT}/pv_{name}', yaws=(20, 160), height=H, samples=16, dark=dark)
        bl.preview(f'{OUT}/pvface_{name}', yaws=tuple(int(x) for x in os.environ.get('PVYAWS', '15').split(',')), height=H, samples=16, zoom=4.0, center_y=H * 0.9, res=(480, 480), dark=dark)
        if name == 'human': bl.preview(f'{OUT}/pvhair_{name}', yaws=(15, 100, 200), height=H, samples=24, zoom=8.0, center_y=H * 0.93, res=(480, 480), dark=dark)
    # texel budget: small, numerous parts (hair clumps, cords, tubes, beads) are shrunk for the UV projection only,
    # so the big surfaces (body, garments, armour) get the texels; the real positions are kept in 'orig'
    import re
    SMALL = re.compile(r'hair|cord|thread|pipe|wrap|strap|band|braid|bead|tube|token|vial|tally|slit|vent|mark|knot|seal|flap|streamer|crest|horn|eye|brow|lash')
    for o in objs:
        V = bl.verts(o)
        a = o.data.attributes.new('orig', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', bl.Bn(V).ravel())
        if SMALL.search(o.name.lower()) and not o.name.startswith('eyes'):
            c = V.mean(0); bl.set_verts(o, c + (V - c) * 0.45)
    if os.environ.get('TRIS'):
        from collections import Counter
        cnt = Counter()
        for o in objs: cnt[re.sub(r'[LR0-9]+$', '', o.name.split('.')[0])] += sum(len(p.vertices) - 2 for p in o.data.polygons)
        print('[tris]', sorted(cnt.items(), key=lambda x: -x[1])[:14])
    ob = bl.join(objs, name)
    W = bl.get_weights(ob, names)
    head = W[:, names.index('head')] > 0.5
    hands = (W[:, names.index('handL')] + W[:, names.index('handR')]) > 0.5
    bake.atlas_uv(ob, boost=[(head, 1.8), (hands, 1.3)], src_scale=float(os.environ.get('SRC_SCALE', SRCS.get(name, 0.0))))
    a = ob.data.attributes['orig']; Vo = np.zeros(len(ob.data.vertices) * 3); a.data.foreach_get('vector', Vo)
    ob.data.vertices.foreach_set('co', Vo); ob.data.update(); ob.data.attributes.remove(ob.data.attributes['orig'])
    if not os.environ.get('NOBAKE'):
        bake.bake_all(ob, RES, f'{OUT}/{name}_tex')
    # a per-vertex 'vis_ch' attribute (e.g. the Shellback's shield) becomes the channel the game can hide
    vc = None
    if 'vis_ch' in ob.data.attributes:
        vc = np.zeros(len(ob.data.vertices)); ob.data.attributes['vis_ch'].data.foreach_get('value', vc)
    bake.export(ob, name, OUT, people.RIG_OF.get(name, name), vis_channel=vc, extra_bones=getattr(BUILDERS[name], 'extra', None), face=head)
    print(f'[done] {name} in {time.time() - t0:.0f}s')

for name in WANT:
    try: one(name)
    except Exception:
        traceback.print_exc(); print(f'[fail] {name}')
