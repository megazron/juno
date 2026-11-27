import sys, os
sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault('MH_ROOT', os.path.expanduser('~/bs-mh'))
import numpy as np, bpy, bl, juno
bl.reset()
objs, names = juno.build()
for o in objs:
    V = bl.verts(o)
    print('[obj]', o.name, len(V), 'y %.2f..%.2f z %.2f..%.2f x %.2f..%.2f' % (V[:, 1].min(), V[:, 1].max(), V[:, 2].min(), V[:, 2].max(), V[:, 0].min(), V[:, 0].max()))
