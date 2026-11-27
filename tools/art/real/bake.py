"""(step 5) Atlas UVs, Cycles texture bakes and the skinned GLB export for the realistic characters.

Passes (all into one atlas per character): col (base colour, sRGB, alpha = cut-out mask), nrm (tangent-space normal with
the procedural bump), orm (R = baked ambient occlusion, G = roughness, B = metal), glow (RGBA = game glow channels 1..4).
The game drives each glow channel's colour and strength from state (src/view/skin.ts)."""
import bpy, bmesh, math, os, json, time
import numpy as np
from mathutils import Vector
import bl, mats

RIGS = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'rigs.json')))


def atlas_uv(ob, boost=None, margin=0.0015, src_scale=0.0, angle=66):
    """one non-overlapping UV map 'atlas' over the whole joined character.
    src_scale > 0: faces flagged 'mhuv' (the MakeHuman body) keep MakeHuman's own unwrap, scaled into the top-left
    square of that size and locked; everything else is smart-projected and packed round it.
    boost: (vertex mask, factor) list: those regions are scaled up in 3D for the projection only (more texels)."""
    me = ob.data
    lay = me.uv_layers.get('atlas') or me.uv_layers.new(name='atlas')
    me.uv_layers.active = lay
    nf = len(me.polygons)
    flag = np.zeros(nf, bool)
    if src_scale > 0 and 'mhuv' in me.attributes:
        a = np.zeros(nf, np.int32); me.attributes['mhuv'].data.foreach_get('value', a); flag = a > 0
    V0 = bl.verts(ob)
    if boost:
        V = V0.copy()
        for mask, k in boost:
            idx = np.nonzero(mask)[0]
            if len(idx): c = V0[idx].mean(0); V[idx] = c + (V0[idx] - c) * k
        bl.set_verts(ob, V)
    me.polygons.foreach_set('select', (~flag).astype(bool))
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    if boost: bl.set_verts(ob, V0)
    if flag.any():
        src = me.uv_layers['src']
        nl = len(me.loops)
        su = np.zeros(nl * 2); src.data.foreach_get('uv', su); su = su.reshape(-1, 2)
        au = np.zeros(nl * 2); lay.data.foreach_get('uv', au); au = au.reshape(-1, 2)
        ls = np.zeros(nf, np.int64); me.polygons.foreach_get('loop_start', ls)
        lt = np.zeros(nf, np.int64); me.polygons.foreach_get('loop_total', lt)
        lf = np.repeat(flag, lt)
        au[lf] = su[lf] * src_scale + np.array([0.0, 1.0 - src_scale])
        lay.data.foreach_set('uv', au.ravel())
        pin = np.zeros(nl, bool); pin[lf] = True
        lay.pin.foreach_set('value', pin)
    me.polygons.foreach_set('select', np.ones(nf, bool))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    if flag.any():
        bpy.ops.uv.pack_islands(rotate=True, margin=margin, pin=True, pin_method='LOCKED', shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
        lay.pin.foreach_set('value', np.zeros(len(me.loops), bool))
        a_ = me.attributes.get('.pn.atlas')
        if a_ is not None:
            try: me.attributes.remove(a_)
            except Exception as e: print('[atlas] pin layer kept:', e)
        bpy.ops.object.mode_set(mode='EDIT')
    else:
        bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def _img(name, res, alpha=False):
    im = bpy.data.images.get(name)
    if im: bpy.data.images.remove(im)
    im = bpy.data.images.new(name, res, res, alpha=alpha, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    return im


def _target(ob, im):
    for slot in ob.material_slots:
        m = slot.material; nt = m.node_tree
        n = nt.nodes.get('bake_tgt') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'bake_tgt'; n.image = im; n.interpolation = 'Closest'
        for x in nt.nodes: x.select = False
        n.select = True; nt.nodes.active = n


def _pix(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def _save(arr, path):
    """arr (h, w, 4) float 0..1 stored as-is (Non-Color) 8-bit PNG"""
    h, w = arr.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    im.filepath_raw = path; im.file_format = 'PNG'; im.save()
    bpy.data.images.remove(im)


def lin2srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)


def bake_all(ob, res, out, ao_samples=48, margin=12):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.render.bake.margin = margin; sc.render.bake.margin_type = 'EXTEND'
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    ob.data.uv_layers.active = ob.data.uv_layers['atlas']
    res_px = {}
    t0 = time.time()
    def setp(p):
        for s in ob.material_slots: mats.set_pass(s.material, p)
    for p in ('col', 'rgh', 'met', 'glow', 'g4', 'alpha'):
        setp(p); im = _img('bk_' + p, res); _target(ob, im)
        sc.cycles.samples = 1
        bpy.ops.object.bake(type='EMIT', margin=margin)
        res_px[p] = _pix(im)
    setp('nrm'); im = _img('bk_nrm', res); _target(ob, im); sc.cycles.samples = 4
    bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=margin)
    res_px['nrm'] = _pix(im)
    im = _img('bk_ao', res); _target(ob, im); sc.cycles.samples = ao_samples
    sc.world = sc.world or bpy.data.worlds.new('w')
    bpy.ops.object.bake(type='AO', margin=margin)
    res_px['ao'] = _pix(im)
    setp('pv')
    print(f'[bake] {ob.name} {res}px in {time.time() - t0:.0f}s')
    P = res_px
    col = np.concatenate([lin2srgb(P['col'][..., :3]), P['alpha'][..., :1]], -1)
    orm = np.stack([P['ao'][..., 0], P['rgh'][..., 0], P['met'][..., 0], np.ones_like(P['ao'][..., 0])], -1)
    glow = np.concatenate([P['glow'][..., :3], P['g4'][..., :1]], -1)
    nrm = P['nrm'].copy(); nrm[..., 3] = 1
    os.makedirs(out, exist_ok=True)
    for k, a in (('col', col), ('nrm', nrm), ('orm', orm), ('glow', glow)):
        _save(a, os.path.join(out, k + '.png'))
    return out


def export(ob, name, out, rig, vis_channel=None, extra_bones=None, face=None):
    """skinned GLB: one mesh, one material, the rig's joints as bones (like tools/art/blib.py), UV 'atlas' only,
    tangents, and the _glow/_pat attributes the game's shader code reads (channel visibility)"""
    R = RIGS[rig]
    J = {k: Vector(v) for k, v in R['joints'].items()}
    par = dict(R['parent'])
    # tangents need triangles (lathe and tube caps are n-gons)
    bl.mod(ob, 'TRIANGULATE', quad_method='BEAUTY', ngon_method='BEAUTY', keep_custom_normals=True); bl.apply_mods(ob)
    me = ob.data
    # TEXCOORD_0 must be the atlas: copy it into the first UV map (removing UV maps after edit mode is unreliable)
    au = np.zeros(len(me.loops) * 2); me.uv_layers['atlas'].data.foreach_get('uv', au)
    first = me.uv_layers[0]
    if first.name != 'atlas': first.data.foreach_set('uv', au)
    for l in list(me.uv_layers)[1:]:
        try: me.uv_layers.remove(l)
        except Exception as e: print('[export] extra UV map kept:', l.name)
    # glow-channel ids per vertex (only used for visibility switches)
    n = len(me.vertices)
    for an in ('_glow', '_pat'):
        if an not in me.attributes: me.attributes.new(an, 'FLOAT2', 'POINT')
    ga = me.attributes['_glow']; pa = me.attributes['_pat']
    ch = np.zeros(n) if vis_channel is None else vis_channel
    g = np.stack([(ch + 0.5) / 16, np.zeros(n)], 1).astype(np.float32); ga.data.foreach_set('vector', g.ravel())
    # (step 5b) _pat.y = 1 on the head (the shader's camera-side face fill), 0 elsewhere
    fy = np.zeros(n, np.float32) if face is None else np.asarray(face, np.float32)[:n]
    pa = me.attributes['_pat']; pa.data.foreach_set('vector', np.stack([np.full(n, 0.5 / 32, np.float32), fy], 1).ravel())
    mat = bpy.data.materials.new('pbr'); mat.use_nodes = True
    me.materials.clear(); me.materials.append(mat)
    for p in me.polygons: p.material_index = 0
    # armature (the rig's joints; a bone runs from its joint to its first child)
    kids = {}
    for j, p in par.items():
        if p: kids.setdefault(p, []).append(j)
    pref = {'chest': 'neck', 'hips': 'spine'}
    segs = {}
    for j, h in J.items():
        cs = kids.get(j, []); c = pref.get(j) if pref.get(j) in cs else (cs[0] if cs else None)
        t = J[c] if c else None
        if t is None or (t - h).length < 0.03:
            pp = par.get(j); d = (h - J[pp]) if pp else Vector((0, 0.1, 0))
            if d.length < 0.03: d = Vector((0, 0.1, 0))
            t = h + d.normalized() * max(0.08, d.length * 0.6)
        segs[j] = (h, t)
    if extra_bones:
        for nm, (p, h, t) in extra_bones.items(): segs[nm] = (Vector(h), Vector(t)); par[nm] = p
    arm = bpy.data.armatures.new(name + '_rig'); ao = bpy.data.objects.new(name + '_rig', arm); bl.link(ao)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for nm, (h, t) in segs.items():
        b = arm.edit_bones.new(nm); b.head = bl.B(h); b.tail = bl.B(t)
        if (b.tail - b.head).length < 0.02: b.tail = b.head + Vector((0, 0, 0.05))
        eb[nm] = b
    for nm in segs:
        if par.get(nm): eb[nm].parent = eb[par[nm]]; eb[nm].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.parent = ao
    m = ob.modifiers.new('arm', 'ARMATURE'); m.object = ao
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True)
    path = os.path.join(out, name + '.raw.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_animations=False, export_skins=True, export_texcoords=True, export_normals=True,
                              export_tangents=True, export_attributes=True, export_vertex_color='NONE',
                              export_materials='PLACEHOLDER', export_image_format='NONE', export_def_bones=False)
    print(f'[model] {name}: {tris} tris, {len(me.vertices)} verts -> {path}')
    return path, tris
