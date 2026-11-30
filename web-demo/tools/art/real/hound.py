"""(step 5) The Gloss Hound (enemy), rebuilt as a realistic creature: a Lacquer construct hound (DESIGN.md section 5:
fast, lacquer-coated, light hits slide off). There is no quadruped in MakeHuman, so I model the body myself: a field of
metaball bones and muscles (ribcage, scapulae, loin, croup, haunches, a long skull with a stop and a wedge muzzle, dog
legs with the elbow behind the shoulder and the hock behind the stifle), voxel-remeshed, then sculpted in numpy (ribs
showing through the flank, a crease behind the scapula, fine noise). The skin weights come from the same field: every
metaball carries the bone it belongs to, so a vertex follows the bones of the shapes it grew from.
Look: a lean, menacing hound coated in glossy cracked oxblood-black lacquer; the coat is plated over the back, shoulders,
haunches, neck and skull, the plates edged in gold, the cracks of the bare lacquer filled with gold that glows while the
coat holds (channel 1 'edge'); amber eyes deep under a heavy brow (channel 2 'eye'); gold fangs and claws, a row of
raked lacquer blades down the spine, swept-back ears and a whip tail with a gold barb.
Fits the HOUND rig of src/view/enemies.ts exactly (the joints come from tools/art/rigs.json)."""
import os, math, json
import numpy as np
import bpy
from mathutils import Vector, Quaternion
import bl, parts, mats
from brawn import seeds_on

R_ = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'rigs.json')))['hound']
NAMES = list(R_['joints'].keys())
J = {k: np.array(v, float) for k, v in R_['joints'].items()}
K = 0.57  # an isolated Blender metaball (stiffness 2, threshold 0.6) has its surface at 0.57 x its radius


class Field:
    """metaball elements in rig space, each tagged with the bones it moves with ({bone: share})"""
    def __init__(s): s.el = []

    def ball(s, c, r, tags, neg=False):
        s.el.append(dict(k='ball', c=np.asarray(c, float), r=r / K, tags=tags, neg=neg))

    def cap(s, a, b, r, tags, neg=False):
        s.el.append(dict(k='cap', a=np.asarray(a, float), b=np.asarray(b, float), r=r / K, tags=tags, neg=neg))

    def ell(s, c, semi, tags, pitch=0.0, yaw=0.0, neg=False):
        semi = np.asarray(semi, float); m = semi.max()
        s.el.append(dict(k='ell', c=np.asarray(c, float), r=m / K, size=semi / m, pitch=pitch, yaw=yaw, tags=tags, neg=neg))

    def taper(s, a, b, r0, r1, tags, n=4):
        """a tapering limb as a chain of balls"""
        a = np.asarray(a, float); b = np.asarray(b, float)
        for i in range(n + 1):
            t = i / n; s.ball(a + (b - a) * t, r0 + (r1 - r0) * t, tags)

    def mesh(s, name, res=0.012):
        mb = bpy.data.metaballs.new(name); mb.resolution = res; mb.render_resolution = res; mb.threshold = 0.6
        ob = bpy.data.objects.new(name, mb); bl.link(ob)
        for e in s.el:
            m = mb.elements.new()
            m.radius = e['r']; m.stiffness = 2.0; m.use_negative = e['neg']
            if e['k'] == 'ball': m.type = 'BALL'; m.co = bl.B(e['c'])
            elif e['k'] == 'cap':
                m.type = 'CAPSULE'; a, b = e['a'], e['b']; m.co = bl.B((a + b) / 2)
                m.size_x = max(1e-4, np.linalg.norm(b - a) / 2)
                m.rotation = Vector((1, 0, 0)).rotation_difference(Vector(bl.B(b - a)))
            else:
                m.type = 'ELLIPSOID'; m.co = bl.B(e['c'])
                sz = e['size']; m.size_x, m.size_y, m.size_z = sz[0], sz[2], sz[1]  # rig (x, y, z) -> blender (x, z, y)
                m.rotation = Quaternion((0, 0, 1), e['yaw']) @ Quaternion((1, 0, 0), e['pitch'])
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        bpy.ops.object.convert(target='MESH')
        return bpy.context.view_layer.objects.active

    def weights(s, V):
        """per-vertex bone weights from the same field: each positive element's falloff times its bone shares"""
        W = np.zeros((len(V), len(NAMES)))
        best = np.full(len(V), 1e9); bi = np.zeros(len(V), int)
        for i, e in enumerate(s.el):
            if e['neg']: continue
            if e['k'] == 'ball': d = np.linalg.norm(V - e['c'], axis=1)
            elif e['k'] == 'cap':
                a, b = e['a'], e['b']; ab = b - a; t = np.clip(((V - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
                d = np.linalg.norm(V - (a + t[:, None] * ab), axis=1)
            else:
                P = V - e['c']
                cp, sp = math.cos(-e['pitch']), math.sin(-e['pitch'])
                y = P[:, 1] * cp - P[:, 2] * sp; z = P[:, 1] * sp + P[:, 2] * cp
                cy, sy = math.cos(-e['yaw']), math.sin(-e['yaw'])
                x = P[:, 0] * cy + z * sy; z = -P[:, 0] * sy + z * cy
                d = np.linalg.norm(np.stack([x, y, z], 1) / e['size'], axis=1)
            q = d / e['r']
            f = np.clip(1 - q * q, 0, 1) ** 2 * e['r']  # bigger shapes pull harder
            for bn, sh in e['tags'].items(): W[:, NAMES.index(bn)] += f * sh
            closer = q < best; best[closer] = q[closer]; bi[closer] = i
        lost = W.sum(1) < 1e-6
        for v in np.nonzero(lost)[0]:
            for bn, sh in s.el[bi[v]]['tags'].items(): W[v, NAMES.index(bn)] += sh
        # sharpen, keep the 4 strongest, normalise
        W = W ** 1.5
        if W.shape[1] > 4:
            cut = np.sort(W, 1)[:, -4][:, None]; W[W < cut] = 0
        return W / W.sum(1, keepdims=True)


def lacquer_coat(name, crack=22.0, gold_k=1.0, rough=0.07, base=('#0b0203', '#2b060c'), plate=False, edge=False):
    """glossy oxblood-black lacquer crazed into cells; the cracks are filled with gold that glows on channel 1.
    plate=True: the plates' own coat (fewer, finer cracks; the gold sits on the rims instead)"""
    n = mats.N(name)
    o = n.vec('Object')
    nz = n.noise(o, 5.0, 4.0, 0.55)
    dist = n.noise(o, 1.5, 2.0, 0.5, out='Color')
    w = n.node('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); n.link(dist, w.inputs[0]); w.inputs[1].default_value = (0.04, 0.04, 0.04); n.link(o, w.inputs[2])
    cr = n.voronoi(w.outputs[0], crack, feature='DISTANCE_TO_EDGE')
    cr2 = n.voronoi(w.outputs[0], crack * 3.3, feature='DISTANCE_TO_EDGE')
    gold = n.m('SUBTRACT', 1.0, n.ramp(cr, 0.002, 0.006 if not plate else 0.004))
    gate = n.ramp(n.noise(o, 3.0, 2.0, 0.5), 0.5, 0.6) if not plate else n.ramp(n.noise(o, 3.0, 2.0, 0.5), 0.62, 0.7)
    gold = n.m('MULTIPLY', gold, gate)
    if edge: gold = n.m('MAXIMUM', gold, n.ramp(n.geo.outputs['Pointiness'], 0.6, 0.66))  # gilded sharp edges
    craze = n.m('SUBTRACT', 1.0, n.ramp(cr2, 0.0, 0.006))
    col = n.mix(n.m('MULTIPLY', nz, 0.7), base[0], base[1])
    col = n.mix(n.m('MULTIPLY', craze, 0.5), col, '#030001')
    col = n.mix(gold, col, '#c28d30')
    rg = n.mixf(gold, n.m('ADD', rough, n.m('MULTIPLY', craze, 0.25)), 0.28)
    met = n.mixf(gold, 0.0, 1.0)
    h = n.m('SUBTRACT', n.m('MULTIPLY', nz, 0.15), n.m('ADD', n.m('MULTIPLY', gold, 0.5), n.m('MULTIPLY', craze, 0.3)))
    cc = n.node('ShaderNodeCombineColor'); cc.inputs[1].default_value = 0.0; cc.inputs[2].default_value = 0.0
    n.link(n.m('MULTIPLY', gold, gold_k), cc.inputs[0])
    return n.finish(col, rg, met, h, bump=0.25, bdist=0.0012, glow=cc.outputs[0])


def gold_mat(name, k=0.7, rough=0.25):
    """the plates' rims and the claws: worn gold leaf over lacquer, glowing faintly on channel 1"""
    n = mats.N(name)
    o = n.vec('Object')
    nz = n.noise(o, 30.0, 5.0, 0.6)
    col = n.mix(n.m('MULTIPLY', nz, 0.8), '#7a5418', '#d6a443')
    cc = n.node('ShaderNodeCombineColor'); cc.inputs[1].default_value = 0.0; cc.inputs[2].default_value = 0.0
    n.link(n.m('MULTIPLY', nz, k * 1.4), cc.inputs[0])
    return n.finish(col, n.m('ADD', rough, n.m('MULTIPLY', nz, 0.2)), 1.0, nz, bump=0.15, bdist=0.0006, glow=cc.outputs[0])


def build():
    rng = np.random.default_rng(31)
    names = NAMES
    fl = Field()
    # ---- torso: a deep ribcage slung low between the front legs, scapulae standing at the withers, a tucked waist,
    # a strong loin and a sloping croup (a wolf's line, not a horse's barrel)
    fl.ell([0, 0.64, 0.12], [0.135, 0.19, 0.23], {'chest': 1.0}, pitch=-0.25)
    fl.ell([0, 0.56, 0.27], [0.11, 0.13, 0.1], {'chest': 1.0})                    # brisket / prosternum
    fl.ell([0, 0.73, -0.06], [0.115, 0.105, 0.17], {'spine': 0.8, 'chest': 0.2})   # back ribs and waist
    fl.ell([0, 0.70, -0.22], [0.11, 0.09, 0.12], {'spine': 0.6, 'hips': 0.4})      # loin
    fl.ell([0, 0.70, -0.37], [0.125, 0.11, 0.13], {'hips': 1.0}, pitch=0.25)        # croup / pelvis
    for sx, s in ((1, 'L'), (-1, 'R')):
        # scapula (a blade on the side of the withers) and the shoulder joint
        fl.cap([sx * 0.10, 0.85, 0.15], [sx * 0.155, 0.62, 0.29], 0.06, {'chest': 0.6, 'arm' + s: 0.4})
        fl.ball([sx * 0.155, 0.60, 0.30], 0.075, {'arm' + s: 0.6, 'chest': 0.4})
        # front leg: upper arm back to an elbow behind the shoulder, a straight forearm, pastern, paw
        fl.cap([sx * 0.16, 0.58, 0.29], [sx * 0.15, 0.41, 0.20], 0.062, {'arm' + s: 1.0})
        fl.ell([sx * 0.165, 0.47, 0.21], [0.045, 0.08, 0.055], {'arm' + s: 1.0})   # triceps
        fl.ball([sx * 0.15, 0.39, 0.20], 0.045, {'arm' + s: 0.4, 'fore' + s: 0.6})  # elbow point
        fl.taper([sx * 0.155, 0.38, 0.235], [sx * 0.16, 0.10, 0.26], 0.045, 0.028, {'fore' + s: 1.0}, 5)
        fl.cap([sx * 0.16, 0.10, 0.26], [sx * 0.16, 0.04, 0.285], 0.027, {'fore' + s: 0.5, 'hand' + s: 0.5})
        fl.ell([sx * 0.16, 0.032, 0.31], [0.042, 0.03, 0.058], {'hand' + s: 1.0})
        # hind leg: haunch, a long thigh down to a stifle forward of the hip, a lean gaskin back to a high hock,
        # a near-vertical metatarsus, paw
        fl.ell([sx * 0.13, 0.62, -0.38], [0.085, 0.13, 0.12], {'hips': 0.6, 'thigh' + s: 0.4}, pitch=-0.3)
        fl.ell([sx * 0.155, 0.50, -0.35], [0.06, 0.14, 0.1], {'thigh' + s: 1.0}, pitch=0.35)
        fl.cap([sx * 0.155, 0.56, -0.40], [sx * 0.16, 0.34, -0.28], 0.06, {'thigh' + s: 1.0})
        fl.ball([sx * 0.16, 0.33, -0.28], 0.04, {'thigh' + s: 0.4, 'shin' + s: 0.6})   # stifle
        fl.ell([sx * 0.16, 0.30, -0.36], [0.035, 0.07, 0.05], {'shin' + s: 1.0}, pitch=0.6)  # gastrocnemius
        fl.taper([sx * 0.16, 0.31, -0.30], [sx * 0.16, 0.15, -0.43], 0.036, 0.024, {'shin' + s: 1.0}, 4)
        fl.ball([sx * 0.16, 0.15, -0.44], 0.026, {'shin' + s: 1.0})                    # hock point
        fl.taper([sx * 0.16, 0.15, -0.43], [sx * 0.16, 0.04, -0.385], 0.023, 0.024, {'shin' + s: 0.5, 'foot' + s: 0.5}, 3)
        fl.ell([sx * 0.16, 0.032, -0.35], [0.04, 0.03, 0.055], {'foot' + s: 1.0})
    # ---- neck: thick and muscular, carried forward and up, a heavy scruff over it
    fl.cap([0, 0.72, 0.26], [0, 0.82, 0.47], 0.095, {'neck': 0.7, 'chest': 0.3})
    fl.cap([0, 0.85, 0.22], [0, 0.89, 0.44], 0.06, {'neck': 0.6, 'chest': 0.4})
    fl.cap([0, 0.69, 0.32], [0, 0.77, 0.50], 0.065, {'neck': 0.8, 'head': 0.2})      # throat
    # ---- head: a long skull, broad behind the eyes, a stop, a narrowing wedge muzzle, a heavy lower jaw
    H = {'head': 1.0}
    fl.ell([0, 0.89, 0.56], [0.085, 0.075, 0.105], H)                                  # cranium
    fl.ell([0, 0.94, 0.53], [0.03, 0.02, 0.09], H)                                     # sagittal crest
    for sx in (1, -1):
        fl.ell([sx * 0.07, 0.86, 0.60], [0.04, 0.04, 0.06], H)                         # zygomatic arch / masseter
        fl.cap([sx * 0.055, 0.905, 0.615], [sx * 0.045, 0.905, 0.66], 0.022, H)        # brow ridge
    fl.taper([0, 0.878, 0.645], [0, 0.858, 0.815], 0.048, 0.022, H, 6)                 # muzzle top, a wedge to the nose
    fl.taper([0, 0.845, 0.635], [0, 0.84, 0.81], 0.05, 0.025, H, 6)                    # upper jaw
    fl.taper([0, 0.80, 0.58], [0, 0.808, 0.77], 0.036, 0.02, H, 5)                     # lower jaw
    fl.ball([0, 0.855, 0.828], 0.02, H)                                                # nose pad
    # carve: eye sockets, nostrils, the mouth line
    for sx in (1, -1):
        fl.ball([sx * 0.062, 0.895, 0.665], 0.016, H, neg=True)
        fl.ball([sx * 0.013, 0.86, 0.857], 0.006, H, neg=True)
        fl.cap([sx * 0.05, 0.818, 0.62], [sx * 0.03, 0.816, 0.80], 0.009, H, neg=True)
    # ---- tail: set on the croup, arcing up and back
    tl = J['tail']
    tp = [tl + np.array([0, -0.01, 0.04]), tl + np.array([0, 0.05, -0.1]), tl + np.array([0, 0.1, -0.22]), tl + np.array([0, 0.11, -0.34]), tl + np.array([0, 0.08, -0.44])]
    for i in range(len(tp) - 1):
        fl.cap(tp[i], tp[i + 1], 0.04 - i * 0.008, {'tail': 1.0} if i else {'tail': 0.6, 'hips': 0.4})

    ob = fl.mesh('hound_body', res=0.01)
    bl.mod(ob, 'REMESH', mode='VOXEL', voxel_size=0.014, adaptivity=0.0); bl.apply_mods(ob)
    bl.mod(ob, 'SMOOTH', factor=0.5, iterations=4); bl.apply_mods(ob)
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool))  # the voxel remesh comes out flat shaded
    # ---- sculpt in numpy: ribs through the flank, a crease behind the scapula, tendons on the lower legs, fine noise
    V = bl.verts(ob); N = bl.normals(ob)
    side = np.clip((np.abs(V[:, 0]) - 0.06) / 0.08, 0, 1) * np.clip((V[:, 1] - 0.47) / 0.08, 0, 1) * np.clip((0.78 - V[:, 1]) / 0.08, 0, 1)
    ribz = np.clip((V[:, 2] + 0.12) / 0.06, 0, 1) * np.clip((0.2 - V[:, 2]) / 0.08, 0, 1)
    rib = (0.5 + 0.5 * np.cos((V[:, 2] - 0.02 * (V[:, 1] - 0.6) * 8) * 2 * math.pi / 0.052)) ** 2
    d = rib * side * ribz * 0.0055
    scap = np.exp(-((V[:, 2] - 0.06 - (0.85 - V[:, 1]) * 0.55) / 0.02) ** 2) * side * (V[:, 1] > 0.6)
    d -= scap * 0.006
    legm = (V[:, 1] < 0.36) & (np.abs(V[:, 0]) > 0.1)
    tend = np.exp(-((np.abs(V[:, 0]) - 0.16) / 0.012) ** 2) * legm * (N[:, 2] < -0.3)
    d += tend * 0.004
    # fine organic noise (a sum of skewed sines; no external textures)
    ph = rng.uniform(0, 6.28, (6, 3)); fr = rng.uniform(25, 60, (6, 3))
    nz = sum(np.sin(V[:, 0] * fr[i, 0] + ph[i, 0]) * np.sin(V[:, 1] * fr[i, 1] + ph[i, 1]) * np.sin(V[:, 2] * fr[i, 2] + ph[i, 2]) for i in range(6)) / 6
    d += nz * 0.0025
    V = V + N * d[:, None]
    bl.set_verts(ob, V)
    W = fl.weights(V)
    bl.set_weights(ob, W, names)
    print(f'[hound] body {len(ob.data.polygons)} faces')
    m_hide = lacquer_coat('hide_h', rough=0.16, base=('#120207', '#420a13'))
    ob.data.materials.append(m_hide)
    objs = [ob]
    F = [list(p.vertices) for p in ob.data.polygons]
    S = parts.Surf(V, F, W, names)
    w = S.w; C = S.C
    def add(V_, F_, wts, mat, nm):
        Wv = np.zeros((len(V_), len(names)))
        if isinstance(wts, np.ndarray): Wv = wts
        else:
            for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V_, F_, Wv, names); o.data.materials.append(mat); objs.append(o); return o
    near = lambda P: fl.weights(np.asarray(P, float))  # weights of any extra part from the body field
    # ---- lacquer plates over the back, shoulders, haunches, the top of the neck and the skull (gold rims)
    m_plate = lacquer_coat('plate_h', crack=60.0, gold_k=0.6, rough=0.11, base=('#0a0104', '#2e050c'), plate=True)
    m_rim = gold_mat('rim_h', k=0.8)
    m_under = mats.plain('under_h', '#030001', 0.5)
    top = S.FN[:, 1] > -0.15
    torso = (w('hips', 'spine', 'chest', 'neck') > 0.45) & (C[:, 1] > 0.6)
    shoulder = (w('armL', 'armR') > 0.3) & (C[:, 1] > 0.45) & (np.abs(S.FN[:, 0]) > 0.5)
    haunch = (w('thighL', 'thighR') > 0.3) & (C[:, 1] > 0.45) & (np.abs(S.FN[:, 0]) > 0.4)
    skull = (w('head') > 0.6) & (C[:, 1] > 0.9) & (C[:, 2] < 0.64) & (S.FN[:, 1] > 0.3)
    muzzle = (w('head') > 0.6) & (C[:, 2] > 0.68) & (C[:, 2] < 0.82) & (S.FN[:, 1] > 0.55)
    plate = (top & torso) | shoulder | haunch | skull | muzzle
    plate &= C[:, 2] > -0.5  # not the tail
    Sh = S.sub(plate, 0.009)
    sp = lambda p: 0.055 if p[2] > 0.5 else 0.095 if abs(p[0]) > 0.1 else 0.085
    seeds = seeds_on(Sh, np.ones(len(Sh.F), bool), sp, rng)
    so = Sh.obj('plates', uv=False)
    bl.mod(so, 'DECIMATE', ratio=0.33); bl.apply_mods(so)
    parts.cells(so, seeds, gap=0.0035)
    # no bevel on the rims: it doubled the plates' triangles; the baked normal and the gold rim carry the edge
    bl.mod(so, 'SOLIDIFY', thickness=0.009, offset=-1.0, use_rim=True, use_even_offset=False, use_quality_normals=False, material_offset_rim=1, material_offset=2)
    bl.apply_mods(so)
    for m in (m_plate, m_rim, m_under): so.data.materials.append(m)
    parts.drop_faces(so, 2); objs.append(so)
    # ---- a row of raked lacquer blades down the spine, longest over the withers, each with a gold leading edge
    m_blade = lacquer_coat('blade_h', crack=70.0, gold_k=0.7, rough=0.1, base=('#060102', '#1c0308'), plate=True, edge=True)
    for i, z in enumerate(np.linspace(0.30, -0.40, 9)):
        y0 = 0.9 - 0.05 * abs(z - 0.12) ** 1.2 - (0.05 if z < -0.15 else 0)
        # the surface height under it
        col_ = S.V[(np.abs(S.V[:, 2] - z) < 0.012) & (np.abs(S.V[:, 0]) < 0.02)]
        y0 = col_[:, 1].max() - 0.004 if len(col_) else y0
        L = 0.15 - abs(i - 2.5) * 0.012
        base_ = np.array([0, y0, z]); tip = base_ + np.array([0, L * 0.75, -L * 0.75])
        pts = [base_ + (tip - base_) * t + np.array([0, 0.03 * math.sin(math.pi * t), 0.01 * t]) for t in np.linspace(0, 1, 7)]
        # thickness profile; the tube's flat axis lies in the YZ plane, so flat > 1 makes it wide fore-aft, thin side to side
        rr = [0.0055 * (1 - t) ** 0.8 + 0.0006 for t in np.linspace(0, 1, 7)]
        Vb, Fb = parts.tube('blade', pts, rr, 8, True, flat=5.5)
        add(Vb, Fb, near(Vb), m_blade, 'blade')
    # ---- ears: tall, swept back, plated, set high behind the brow
    for sx, s in ((1, 'L'), (-1, 'R')):
        b0 = np.array([sx * 0.06, 0.935, 0.535]); tipe = b0 + np.array([sx * 0.045, 0.09, -0.11])
        pts = [b0 + (tipe - b0) * t for t in np.linspace(0, 1, 6)]
        Ve, Fe = parts.tube('ear', pts, [0.035 * (1 - t) ** 0.9 + 0.001 for t in np.linspace(0, 1, 6)], 10, True, flat=0.35)
        add(Ve, Fe, {'head': 1.0}, m_plate, 'ear')
    # ---- eyes: amber, almond, deep in the sockets (channel 2)
    m_eye = mats.emissive('eye_h', '#5a2e05', ch=2, k=1.6, rough=0.05)
    for sx in (1, -1):
        Ve, Fe = parts.lathe([(0.0005, -1), (0.6, -0.8), (0.95, -0.35), (1.0, 0.0), (0.95, 0.35), (0.6, 0.8), (0.0005, 1)], 12)
        Ve = np.stack([Ve[:, 1] * 0.015, Ve[:, 0] * 0.0075, Ve[:, 2] * 0.008], 1)  # an almond, long side to side
        a, b = sx * 0.3, sx * 0.55  # outer corner up; turned out to the side of the face
        Ve = Ve @ np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]).T
        Ve = Ve @ np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]).T
        add(Ve + np.array([sx * 0.062, 0.894, 0.664]), Fe, {'head': 1.0}, m_eye, 'eye')
    # ---- teeth: gold fangs and a row of shorter teeth along the lip line
    m_tooth = gold_mat('tooth_h', k=0.3, rough=0.2)
    for sx in (1, -1):
        for j_, z in enumerate(np.linspace(0.79, 0.64, 6)):
            Lt = 0.04 if j_ == 0 else 0.012 + 0.002 * j_
            Vt, Ft = parts.lathe([(0.008 if j_ == 0 else 0.005, 0.0), (0.0005, -Lt)], 6)
            x = sx * (0.016 + (0.79 - z) * 0.3)
            add(Vt + np.array([x, 0.827, z]), Ft, {'head': 1.0}, m_tooth, 'tooth')
        Vt, Ft = parts.lathe([(0.0065, 0.0), (0.0005, 0.03)], 6)
        add(Vt + np.array([sx * 0.02, 0.808, 0.765]), Ft, {'head': 1.0}, m_tooth, 'tooth')
    # ---- claws: four hooked gold claws per paw
    for s, sx in (('L', 1), ('R', -1)):
        for pj, zc in (('hand' + s, 0.31), ('foot' + s, -0.35)):
            for k in range(4):
                xo = sx * 0.16 + (k - 1.5) * 0.019
                p0 = np.array([xo, 0.03, zc + 0.045 - abs(k - 1.5) * 0.008])
                pts = [p0, p0 + np.array([0, -0.004, 0.018]), p0 + np.array([0, -0.022, 0.03])]
                Vc_, Fc_ = parts.tube('claw', pts, [0.0065, 0.004, 0.0008], 6, True)
                add(Vc_, Fc_, {pj: 1.0}, m_tooth, 'claw')
    # ---- the tail's gold barb
    tip = tp[-1]; d_ = (tp[-1] - tp[-2]); d_ /= np.linalg.norm(d_)
    Vt, Ft = parts.lathe([(0.0005, -0.01), (0.022, 0.02), (0.012, 0.07), (0.0005, 0.11)], 8)
    add(Vt @ parts.look_R(d_).T + tip, Ft, {'tail': 1.0}, m_rim, 'tail_barb')
    # ---- a dark glossy nose
    Vn, Fn = parts.lathe([(0.0005, -0.016), (0.016, -0.01), (0.02, 0.0), (0.016, 0.012), (0.0005, 0.016)], 12)
    add(Vn * np.array([1.2, 0.9, 1.0]) + np.array([0, 0.858, 0.832]), Fn, {'head': 1.0}, mats.plain('nose_h', '#050102', 0.15), 'nose')
    return objs, names
