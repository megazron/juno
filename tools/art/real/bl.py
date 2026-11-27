"""(step 5) Blender helpers for the realistic character pipeline: meshes from arrays, shells (clothes and armour cut from the
body surface), plates, materials, atlas UVs, Cycles texture bakes, preview renders and skinned GLB export.
Rig space (X left, Y up, Z forward, metres) is mapped to Blender (X, -Z, Y) by B()."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix

def B(v): return (v[0], -v[2], v[1])
def Bn(a): a = np.asarray(a, float); return np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
def R(a): a = np.asarray(a, float); return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)  # blender -> rig

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'


def mesh(name, V, F, uv=None, FU=None, smooth=True):
    """V rig-space (n,3); F list of index lists; uv (m,2) with FU per-face uv index lists (MakeHuman style, v flipped)"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in Bn(V)], [], [list(f) for f in F])
    if uv is not None:
        lay = me.uv_layers.new(name='src')
        lu = []
        for f in FU: lu.extend(f)
        lu = np.array(lu); coords = np.asarray(uv)[lu]
        lay.data.foreach_set('uv', coords.ravel())
    me.validate(); me.update()
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def verts(ob):
    a = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); return R(a.reshape(-1, 3))


def set_verts(ob, V):
    ob.data.vertices.foreach_set('co', Bn(V).ravel()); ob.data.update()


def normals(ob):
    a = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('normal', a); return R(a.reshape(-1, 3))


def set_weights(ob, W, names, thresh=0.003):
    """W (n, len(names)) -> vertex groups"""
    for j, n in enumerate(names):
        g = ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n)
        col = W[:, j]
        idx = np.nonzero(col > thresh)[0]
        for i in idx: g.add([int(i)], float(col[i]), 'REPLACE')


def get_weights(ob, names):
    W = np.zeros((len(ob.data.vertices), len(names)), np.float32)
    gi = {g.index: names.index(g.name) for g in ob.vertex_groups if g.name in names}
    for v in ob.data.vertices:
        for g in v.groups:
            if g.group in gi: W[v.index, gi[g.group]] = g.weight
    return W


def link(ob):
    if ob.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(ob)


def apply_mods(ob):
    if not ob.modifiers: return ob
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data; ob.modifiers.clear(); ob.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return ob


def mod(ob, kind, **kw):
    m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items(): setattr(m, k, v)
    return m


def join(objs, name=None):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    if name: objs[0].name = name
    return objs[0]


def dup(ob, name):
    o2 = ob.copy(); o2.data = ob.data.copy(); o2.name = name; link(o2); return o2


# ------------------------------------------------------------------ preview renders (Cycles CPU, a few samples)
def preview(path, objs=None, yaws=(0, 90, 200), res=(360, 640), height=1.6, samples=24, zoom=1.0, center_y=None, dark=False):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.get('pv') or bpy.data.worlds.new('pv'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.006, 0.008, 0.007, 1) if dark else (0.18, 0.19, 0.2, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    # lights: key, rim
    # (step 5b) neutral light (white key, cool fill, white rim) so the albedo is judged as it is, not through a green tint
    for nm, loc, en, col in (('pvkey', (2.5, -4, 4), 1400, (1, 0.97, 0.92)), ('pvrim', (-3, 4, 3), 900, (0.9, 0.95, 1.0)), ('pvfill', (-3, -3, 1.5), 400, (0.8, 0.85, 1))):
        L = bpy.data.objects.get(nm)
        if not L:
            ld = bpy.data.lights.new(nm, 'AREA'); ld.size = 2.5; L = bpy.data.objects.new(nm, ld); link(L)
        L.data.energy = en * (height / 1.6) ** 2; L.data.color = col
        L.location = Vector(loc) * (height / 1.6)
        L.rotation_euler = (Vector((0, 0, height * 0.55)) - L.location).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.get('pvcam')
    if not cam:
        cam = bpy.data.objects.new('pvcam', bpy.data.cameras.new('pvcam')); link(cam)
    sc.camera = cam; cam.data.lens = 85
    cy = height * 0.5 if center_y is None else center_y
    dist = height * 3.4 / zoom
    frames = []
    for yaw in yaws:
        a = math.radians(yaw)
        cam.location = (math.sin(a) * dist, -math.cos(a) * dist, cy + height * 0.05)
        cam.rotation_euler = (Vector((0, 0, cy)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        p = f'{path}_{yaw}.png'; sc.render.filepath = p
        bpy.ops.render.render(write_still=True); frames.append(p)
    return frames
