# Blender model-building helpers for JUNO (run inside Blender 4.5, background mode).
# Coordinates: every builder works in RIG space (X = the character's left, Y = up, Z = forward, metres, feet at the
# origin), exactly like src/anim/rigs.ts. B() maps rig space to Blender space; the glTF exporter (+Y up) maps it back.
# Each part carries: an albedo colour, a glow channel + strength (UV0: the view drives each channel from game state),
# a shader pattern + parameter (UV1), and its skin (a rigid bone, or a blend over a list of bones by distance).
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix, Euler

D2R = math.pi / 180
RIGS = json.load(open(os.path.join(os.path.dirname(__file__), 'rigs.json')))

def B(v):
    return Vector((v[0], -v[2], v[1]))

def hexcol(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]  # sRGB -> linear

# glow channels and patterns shared with src/view/skin.ts
# (step 4) ids are stored as (id + 0.5) / 32 so there is room for the detail patterns 16+:
# stone = cracked basalt with glowing seams, chitin = layered plates, scale = fine scales, vein = energy veins on dark
# skin, engrave = metal or stone with engraved glyph bands (a part's glow channel lights only the lines)
PAT = {'none': 0, 'brick': 1, 'crackle': 2, 'plate': 3, 'velvet': 4, 'tendril': 5, 'leglet': 6, 'bead': 7, 'sail': 8,
       'goo': 9, 'cloth': 10, 'skin': 11, 'lacquer': 12, 'metal': 13, 'glass': 14, 'hair': 15,
       'stone': 16, 'chitin': 17, 'scale': 18, 'vein': 19, 'engrave': 20, 'leather': 21}
PATN = 32

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

class Part:
    def __init__(s, obj, col, skin, ch=0, gs=0.0, pat='none', pv=0.0, hard=False, pvf=None):
        s.obj, s.col, s.skin, s.ch, s.gs, s.pat, s.pv, s.hard, s.pvf = obj, col, skin, ch, gs, pat, pv, hard, pvf

class Model:
    """collects parts, then skins, joins and exports one character"""
    def __init__(s, name):
        s.name = name; s.rig = RIGS.get(name) or RIGS.get(name.split('_')[0])
        s.J = {k: Vector(v) for k, v in s.rig['joints'].items()} if s.rig else {}
        s.parts = []; s.extra = {}  # extra bones: name -> (parent, head(rig), tail(rig))

    # ------------------------------------------------------------------ primitives (rig-space inputs)
    def _obj(s, bm, name):
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob

    def place(s, ob, at, rot=(0, 0, 0), scale=(1, 1, 1)):
        """rot: rig-space Euler degrees XYZ (as rigs.ts); scale in rig axes"""
        R = Euler((rot[0] * D2R, rot[1] * D2R, rot[2] * D2R), 'XYZ').to_matrix().to_4x4()
        S = Matrix.Diagonal((scale[0], scale[1], scale[2], 1))
        C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # rig -> blender
        M = Matrix.Translation(B(at)) @ C @ R @ S @ C.inverted()
        ob.data.transform(M); return ob

    def sphere(s, at, r, seg=16, ring=10, scale=(1, 1, 1), rot=(0, 0, 0)):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1)
        ob = s._obj(bm, 'sph'); return s.place(ob, at, rot, (r * scale[0], r * scale[1], r * scale[2]))

    def box(s, at, size, rot=(0, 0, 0), bevel=0.0, seg=2):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        ob = s._obj(bm, 'box'); s.place(ob, at, rot, size)
        if bevel > 0: s.mod(ob, 'BEVEL', width=bevel, segments=seg, limit_method='NONE')
        return ob

    def cyl(s, at, r, h, rot=(0, 0, 0), seg=16, r2=None, bevel=0.0, cap=True):
        """a cylinder (or cone with r2) along rig +Y, centred at `at`"""
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
        ob = s._obj(bm, 'cyl')
        # the bmesh cone runs along blender Z, which is rig Y
        s.place(ob, at, rot)
        if bevel > 0: s.mod(ob, 'BEVEL', width=bevel, segments=2, limit_method='ANGLE')
        return ob

    def capsule(s, a, b, r, seg=14, r2=None):
        """a capsule from rig point a to b (radius r at a, r2 at b): a lathe of two hemispheres and a cone"""
        a, b = Vector(a), Vector(b); r2 = r if r2 is None else r2
        L = (b - a).length; pts = []
        n = 5
        for i in range(n + 1):  # bottom hemisphere (at a), going up
            t = -math.pi / 2 + (math.pi / 2) * i / n; pts.append((r * math.cos(t), r * math.sin(t)))
        for i in range(n + 1):
            t = (math.pi / 2) * i / n; pts.append((r2 * math.cos(t), L + r2 * math.sin(t)))
        ob = s.lathe(pts, seg)
        d = (b - a); d = d.normalized() if d.length > 1e-6 else Vector((0, 1, 0))
        q = Vector((0, 1, 0)).rotation_difference(d)
        Mr = q.to_matrix().to_4x4()
        C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        ob.data.transform(Matrix.Translation(B(a)) @ C @ Mr @ C.inverted())
        return ob

    def lathe(s, pts, seg=16, closed=True):
        """revolve a profile [(radius, y), ...] about rig +Y; returns the object at the origin (rig space)"""
        bm = bmesh.new(); rings = []
        for (r, y) in pts:
            ring = []
            for k in range(seg):
                t = 2 * math.pi * k / seg
                ring.append(bm.verts.new(B((r * math.cos(t), y, r * math.sin(t)))))
            rings.append(ring)
        for i in range(len(rings) - 1):
            for k in range(seg):
                a, b2, c, d = rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]
                bm.faces.new((a, d, c, b2))
        if closed:
            for ring, rr in ((rings[0], pts[0][0]), (rings[-1], pts[-1][0])):
                if rr > 1e-5: bm.faces.new(ring if ring is rings[-1] else list(reversed(ring)))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s._obj(bm, 'lathe')

    def tube(s, pts, radii, seg=10, close=True):
        """a tube through rig points with a radius per point"""
        bm = bmesh.new(); rings = []
        P = [Vector(p) for p in pts]
        prev_n = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            n = prev_n if prev_n is not None else (t.cross(Vector((0, 0, 1))) if abs(t.z) < 0.9 else t.cross(Vector((1, 0, 0))))
            n = (n - t * n.dot(t)).normalized(); prev_n = n; bnorm = t.cross(n)
            ring = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                ring.append(bm.verts.new(B(p + (n * math.cos(a) + bnorm * math.sin(a)) * radii[i])))
            rings.append(ring)
        for i in range(len(rings) - 1):
            for k in range(seg):
                bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
        if close:
            if radii[0] > 1e-4: bm.faces.new(list(reversed(rings[0])))
            if radii[-1] > 1e-4: bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s._obj(bm, 'tube')

    def extrude(s, outline, depth, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
        """a flat 2D outline [(x, y), ...] in the rig XY plane extruded along rig Z by depth (centred)"""
        bm = bmesh.new()
        vf = [bm.verts.new(B((x, y, -depth / 2))) for (x, y) in outline]
        vb = [bm.verts.new(B((x, y, depth / 2))) for (x, y) in outline]
        bm.faces.new(vf); bm.faces.new(list(reversed(vb)))
        n = len(outline)
        for i in range(n): bm.faces.new((vf[i], vf[(i + 1) % n], vb[(i + 1) % n], vb[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = s._obj(bm, 'ext')
        # place: rotate/translate in rig space
        C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        R = Euler((rot[0] * D2R, rot[1] * D2R, rot[2] * D2R), 'XYZ').to_matrix().to_4x4()
        ob.data.transform(Matrix.Translation(B(at)) @ C @ R @ C.inverted())
        if bevel > 0: s.mod(ob, 'BEVEL', width=bevel, segments=2, limit_method='ANGLE')
        return ob

    def hull(s, pts, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
        """(step 4) a hard faceted solid: the convex hull of rig-space points (offset by at, turned by rot about at).
        Angular armour plates, chiselled stone, blades: every face stays flat, so the cel shading cuts hard facets."""
        bm = bmesh.new()
        R = Euler((rot[0] * D2R, rot[1] * D2R, rot[2] * D2R), 'XYZ').to_matrix()
        for p in pts: bm.verts.new(B(Vector(at) + R @ Vector(p)))
        bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = s._obj(bm, 'hull')
        if bevel > 0: s.mod(ob, 'BEVEL', width=bevel, segments=1, limit_method='ANGLE')
        return ob

    def metaballs(s, balls, res=0.03, thresh=0.6):
        """organic fused body: balls = [(rig centre, radius, (sx, sy, sz))]; returns a mesh object"""
        mb = bpy.data.metaballs.new('mb'); mb.resolution = res; mb.render_resolution = res; mb.threshold = thresh
        ob = bpy.data.objects.new('mb', mb); bpy.context.scene.collection.objects.link(ob)
        for (c, r, sc) in balls:
            e = mb.elements.new(); e.type = 'ELLIPSOID' if sc != (1, 1, 1) else 'BALL'; e.co = B(c); e.radius = r
            if e.type == 'ELLIPSOID': e.size_x, e.size_y, e.size_z = sc[0], sc[2], sc[1]
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); out = bpy.data.objects.new('mbmesh', me); bpy.context.scene.collection.objects.link(out)
        return out

    # ------------------------------------------------------------------ modifiers
    def mod(s, ob, kind, **kw):
        m = ob.modifiers.new(kind.lower(), kind)
        for k, v in kw.items(): setattr(m, k, v)
        return m

    def bake(s, ob):
        """apply all modifiers"""
        if not ob.modifiers: return ob
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        old = ob.data; ob.modifiers.clear(); ob.data = me; bpy.data.meshes.remove(old)
        return ob

    def smooth(s, ob, level=1):
        s.mod(ob, 'SUBSURF', levels=level, render_levels=level); return ob

    def fuse(s, objs, voxel=0.02, smooth_iter=6, decimate=None):
        """join objects, voxel-remesh them into one surface, relax it, optionally decimate (0..1)"""
        for o in objs: s.bake(o)
        ob = s.join_objs(objs)
        s.mod(ob, 'REMESH', mode='VOXEL', voxel_size=voxel, adaptivity=0.0)
        s.mod(ob, 'SMOOTH', factor=0.6, iterations=smooth_iter)
        if decimate: s.mod(ob, 'DECIMATE', ratio=decimate)
        return s.bake(ob)

    def join_objs(s, objs):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        return objs[0]

    # ------------------------------------------------------------------ parts
    def add(s, ob, col, skin, ch=0, gs=0.0, pat='none', pv=0.0, hard=False, pvf=None):
        """skin: a bone name (rigid), or a list of bone names to blend over by distance"""
        s.parts.append(Part(ob, col, skin, ch, gs, pat, pv, hard, pvf)); return ob

    def mirror_x(s, ob):
        """a mirrored copy (rig X -> -X) of an object"""
        me = ob.data.copy(); o2 = bpy.data.objects.new(ob.name + '_m', me); bpy.context.scene.collection.objects.link(o2)
        for m in ob.modifiers:
            m2 = o2.modifiers.new(m.name, m.type)
            for k in ('width', 'segments', 'limit_method', 'levels', 'render_levels', 'thickness', 'offset'):
                if hasattr(m, k):
                    try: setattr(m2, k, getattr(m, k))
                    except Exception: pass
        me.transform(Matrix.Scale(-1, 4, (1, 0, 0))); me.flip_normals()
        return o2

    def bone(s, name, parent, head, tail):
        s.extra[name] = (parent, Vector(head), Vector(tail))

    # ------------------------------------------------------------------ skin weights
    def segs(s):
        """bone segments in rig space: joint -> its first child (or a short stub along the parent direction)"""
        par = s.rig['parent']; kids = {}
        for j, p in par.items():
            if p: kids.setdefault(p, []).append(j)
        out = {}
        pref = {'chest': 'neck', 'hips': 'spine'}
        for j, h in s.J.items():
            cs = kids.get(j, [])
            c = pref.get(j) if pref.get(j) in cs else (cs[0] if cs else None)
            t = s.J[c] if c else None
            if t is None or (t - h).length < 0.03:
                p = par.get(j); d = (h - s.J[p]) if p else Vector((0, 0.1, 0))
                if d.length < 0.03: d = Vector((0, 0.1, 0))
                t = h + d.normalized() * max(0.08, d.length * 0.6)
            out[j] = (h, t)
        for n, (p, h, t) in s.extra.items(): out[n] = (h, t)
        return out

    def weights(s, ob, skin, segs):
        me = ob.data
        names = [skin] if isinstance(skin, str) else list(skin)
        groups = {n: ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n) for n in names}
        M = ob.matrix_world
        for v in me.vertices:
            if isinstance(skin, str): groups[skin].add([v.index], 1.0, 'REPLACE'); continue
            bp = M @ v.co; p = Vector((bp.x, bp.z, -bp.y))  # blender -> rig
            ds = []
            for n in names:
                h, t = segs[n]; d = t - h; L2 = d.length_squared
                u = max(0.0, min(1.0, (p - h).dot(d) / L2)) if L2 > 1e-9 else 0
                ds.append((max((p - (h + d * u)).length, 1e-3), n))
            ds.sort(); ds = ds[:3]
            w = [1 / (d ** 6) for d, _ in ds]; sw = sum(w)
            for (d, n), wi in zip(ds, w):
                if wi / sw > 0.01: groups[n].add([v.index], wi / sw, 'REPLACE')

    # ------------------------------------------------------------------ build + export
    def build(s, outdir, report=None):
        segs = s.segs()
        objs = []
        for pt in s.parts:
            ob = s.bake(pt.obj)
            me = ob.data
            if pt.hard:
                for f in me.polygons: f.use_smooth = True
                me.set_sharp_from_angle(angle=40 * D2R)
            else:
                for f in me.polygons: f.use_smooth = True
            col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER') if 'Col' not in me.color_attributes else me.color_attributes['Col']
            c = hexcol(pt.col) if isinstance(pt.col, str) else pt.col
            ga = me.attributes.new('_glow', 'FLOAT2', 'POINT'); pa = me.attributes.new('_pat', 'FLOAT2', 'POINT')
            for li, loop in enumerate(me.loops):
                vco = me.vertices[loop.vertex_index].co
                cc = c(Vector((vco.x, vco.z, -vco.y))) if callable(c) else c
                col.data[li].color = (cc[0], cc[1], cc[2], 1.0)
            for v in me.vertices:
                rp = Vector((v.co.x, v.co.z, -v.co.y))
                pv = pt.pvf(rp) if pt.pvf else pt.pv
                ga.data[v.index].vector = ((pt.ch + 0.5) / 16, pt.gs)
                pa.data[v.index].vector = ((PAT[pt.pat] + 0.5) / PATN, max(0.0, min(1.0, pv)))
            s.weights(ob, pt.skin, segs)
            objs.append(ob)
        body = s.join_objs(objs); body.name = s.name
        me = body.data
        s.bake_ao(body)
        me.color_attributes.active_color = me.color_attributes['Col']
        # one material that reads the vertex colour (so the exporter writes COLOR_0)
        mat = bpy.data.materials.new('toon'); mat.use_nodes = True
        nt = mat.node_tree; bsdf = nt.nodes.get('Principled BSDF')
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
        me.materials.clear(); me.materials.append(mat)
        # armature
        arm = bpy.data.armatures.new(s.name + '_rig'); ao = bpy.data.objects.new(s.name + '_rig', arm)
        bpy.context.scene.collection.objects.link(ao)
        bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
        eb = {}
        par = dict(s.rig['parent'])
        for n, (p, h, t) in s.extra.items(): par[n] = p
        order = list(s.J.keys()) + list(s.extra.keys())
        for n in order:
            h, t = segs[n]; b = arm.edit_bones.new(n); b.head = B(h); b.tail = B(t)
            if (b.tail - b.head).length < 0.02: b.tail = b.head + Vector((0, 0, 0.05))
            eb[n] = b
        for n in order:
            if par.get(n): eb[n].parent = eb[par[n]]; eb[n].use_connect = False
        bpy.ops.object.mode_set(mode='OBJECT')
        body.parent = ao
        m = body.modifiers.new('arm', 'ARMATURE'); m.object = ao
        # drop empty vertex groups' noise and limit to 4 influences
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.select_all(action='DESELECT'); body.select_set(True)
        bpy.ops.object.vertex_group_limit_total(limit=4)
        bpy.ops.object.vertex_group_normalize_all(lock_active=False)
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); ao.select_set(True)
        path = os.path.join(outdir, s.name + '.raw.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                                  export_apply=False, export_animations=False, export_skins=True, export_texcoords=True,
                                  export_normals=True, export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                                  export_materials='EXPORT', export_image_format='NONE', export_def_bones=False)
        print(f'[model] {s.name}: {tris} tris, {len(me.vertices)} verts, bones {len(order)} -> {path}')
        if report is not None: report[s.name] = {'tris': tris, 'verts': len(me.vertices), 'bones': len(order)}
        # how far the drawn surface sits outside the probe's body capsules (rest pose), per group
        s.fit_report(body)
        return path

    def bake_ao(s, body, rays=14):
        """(step 4) ambient occlusion baked into the vertex colours: rays over the hemisphere of each vertex normal
        against the whole joined body; creases, armpits, under plates and between fingers go dark (glowing parts keep
        their emission, the shader adds it on top)"""
        from mathutils.bvhtree import BVHTree
        me = body.data; me.calc_loop_triangles() if hasattr(me, 'calc_loop_triangles') else None
        bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
        H = s.rig['height'] if s.rig else 1.5
        dist = max(0.05, 0.075 * H)
        import random; rnd = random.Random(3)
        dirs = []
        for i in range(rays):  # cosine-ish spread, fixed for every vertex
            u, v = (i + 0.5) / rays, rnd.random()
            r = math.sqrt(u); a = 2 * math.pi * v
            dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u))))
        ao = [1.0] * len(me.vertices)
        for vt in me.vertices:
            n = vt.normal
            if n.length < 0.5: continue
            t = n.orthogonal().normalized(); b2 = n.cross(t)
            o = vt.co + n * 0.004
            hit = 0.0
            for (x, y, z) in dirs:
                d = t * x + b2 * y + n * z
                loc, nn, idx, dd = bvh.ray_cast(o, d, dist)
                if loc is not None: hit += 1.0 - 0.6 * (dd / dist)
            ao[vt.index] = 1.0 - hit / rays
        col = me.color_attributes['Col']
        for li, loop in enumerate(me.loops):
            k = 0.28 + 0.72 * ao[loop.vertex_index] ** 1.3
            c = col.data[li].color
            col.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)

    def fit_report(s, body):
        caps = []
        for p in s.rig['parts']:
            if p.get('group') == 'deco': continue
            j = s.J[p['joint']]
            if p['shape'] == 'cap': a, b, r = j + Vector(p['a']), j + Vector(p['b']), p['r']
            elif p['shape'] == 'sph': a = b = j + Vector(p['a']); r = p['r']
            elif p['shape'] == 'box':
                sz = p['size']; ax = max(range(3), key=lambda i: sz[i]); half = sz[ax] / 2; r = min(sz[i] / 2 for i in range(3) if i != ax)
                d = Vector([1 if i == ax else 0 for i in range(3)]) * max(0, half - r)
                if p.get('rot'): d = Euler([x * D2R for x in p['rot']], 'XYZ').to_matrix() @ d
                a, b = j + Vector(p['a']) - d, j + Vector(p['a']) + d
            else:
                h = p.get('size', [0, 0.1, 0])[1] / 2; r = p['r']; a, b = j + Vector(p['a']) - Vector((0, h, 0)), j + Vector(p['a']) + Vector((0, h, 0))
            caps.append((a, b, r))
        if not caps: return
        out = []
        for v in list(body.data.vertices)[::7]:
            bp = v.co; p = Vector((bp.x, bp.z, -bp.y)); best = 9
            for a, b, r in caps:
                d = b - a; L2 = d.length_squared; u = max(0, min(1, (p - a).dot(d) / L2)) if L2 > 1e-9 else 0
                best = min(best, (p - (a + d * u)).length - r)
            out.append(best)
        out.sort()
        n = len(out)
        print(f'[fit] {s.name}: surface outside probe body: median {out[n // 2] * 100:.1f} cm, 90% {out[int(n * 0.9)] * 100:.1f} cm, max {out[-1] * 100:.1f} cm (decoration included)')
