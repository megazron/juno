"""(step 5) RUSH HOUR, rebuilt on a real body: a Rheolite relay runner (DESIGN.md section 4). A long-legged sprinter of
living black fluid (glossy, near-black, lit lime from a heart shard deep inside: channel 1 core) under hard plates of
smoked bronze glass whose crackle lines light at speed (channel 2 stripe): a swept glass brow and crest, swept shoulder
blades, forearm and heel fins, engraved greaves. A bandolier of relay tokens, runner's wraps, and a long relay sash
streaming from the hips (bones tail2, tail3). Lime eyes (channel 3)."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
from brawn import seeds_on, box
from onetwo import blade

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='rush', years=24,
              macro=dict(gender=0.85, muscle=0.8, weight=0.12, proportions=1.0, height=1.0, race=(0.3, 0.4, 0.3)),
              targets=[('head/head-scale-horiz-decr.target', 0.6), ('head/head-oval.target', 0.6), ('head/head-scale-vert-incr.target', 0.4),
                       ('cheek/l-cheek-volume-decr.target', 0.8), ('cheek/r-cheek-volume-decr.target', 0.8),
                       ('cheek/l-cheek-bones-incr.target', 0.6), ('cheek/r-cheek-bones-incr.target', 0.6),
                       ('eyes/l-eye-eyefold-angle-up.target', 1.0), ('eyes/r-eye-eyefold-angle-up.target', 1.0),
                       ('nose/nose-scale-horiz-decr.target', 0.6), ('chin/chin-triangle.target', 0.6),
                       ('torso/torso-vshape-incr.target', 0.5)],
              head=0.95, curl=0.35, chest_w=(1.05, 0.95), thigh_w=1.1)


def glass_mat(name, ch=2, k=0.15):
    """smoked bronze glass: glossy, a little metallic, dark amber, crackle lines that glow on a channel at speed"""
    n = mats.N(name)
    o = n.vec('Object')
    cr = n.voronoi(o, 9.0, feature='DISTANCE_TO_EDGE')
    line = n.m('SUBTRACT', 1.0, n.ramp(cr, 0.0, 0.02))
    nz = n.noise(o, 8.0, 4.0, 0.5)
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.5, 0.58)
    col = n.mix(n.m('MULTIPLY', nz, 0.5), '#3a2a16', '#55402a')
    col = n.mix(n.m('MULTIPLY', pt, 0.4), col, '#8a6a40')
    col = n.mix(n.m('MULTIPLY', line, 0.25), col, '#1a1208')
    cc = n.node('ShaderNodeCombineColor')
    for i in range(3): cc.inputs[i].default_value = 0.0
    n.link(n.m('MULTIPLY', line, k), cc.inputs[ch - 1])
    return n.finish(col, n.m('ADD', 0.12, n.m('MULTIPLY', nz, 0.1)), 0.35, n.m('MULTIPLY', line, -0.4), bump=0.3, bdist=0.002, glow=cc.outputs[0])


def fluid_mat(name):
    """the living fluid: near-black, wet (very low roughness), slow ripples, a faint lime light from deep inside"""
    n = mats.N(name)
    o = n.vec('Object')
    rip = n.noise(o, 22.0, 3.0, 0.5, dist=1.5)
    deep = n.ramp(n.noise(o, 4.0, 2.0, 0.5), 0.55, 0.8)
    col = n.mix(n.m('MULTIPLY', rip, 0.3), '#262b31', '#363d45')
    cc = n.node('ShaderNodeCombineColor')
    cc.inputs[1].default_value = 0.0; cc.inputs[2].default_value = 0.0
    n.link(n.m('MULTIPLY', deep, 0.06), cc.inputs[0])  # channel 1 core light, faint
    return n.finish(col, 0.06, 0.0, rip, bump=0.15, bdist=0.003, glow=cc.outputs[0])


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    rng = np.random.default_rng(19)
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0); eye_y = (eyeL[1] + eyeR[1]) / 2
    w = S.w; C = S.C
    objs = []
    m_fl = fluid_mat('fluid'); m_gl = glass_mat('glass'); m_dk = mats.plain('glassunder', '#20180e', 0.45)
    ob = S.obj('rush_body', mhuv=True); ob.data.materials.append(m_fl); objs.append(ob)
    head = w('head') > 0.6
    face = head & (C[:, 2] > eyeL[2] - 0.05) & (C[:, 1] < eye_y + 0.03)
    def seg_t(V, a, b2): d = b2 - a; return ((V - a) @ d) / (d @ d)
    # (step 5b) torso and head: a few big plates (cells); limbs: continuous greaves, vambraces and thigh plates, each split
    # lengthwise into two long streamlined panels (scattered cells read as spots on the legs)
    plate = np.zeros(len(S.F), bool)
    plate |= (w('chest') > 0.5) & (C[:, 1] > J['chest'][1] + 0.12) & (C[:, 2] > 0.0)                              # chest plate
    plate |= (w('chest') > 0.5) & (C[:, 1] > J['chest'][1] + 0.1) & (C[:, 2] < -0.02)                             # shoulder blades
    plate |= (w('armL', 'armR') > 0.5) & (C[:, 1] > J['armL'][1] - 0.12)                                          # pauldrons
    plate |= head & ~face & (C[:, 1] > eye_y + 0.01)                                                                  # glass helm-brow
    plate &= ~(w('neck') > 0.4)
    Sh = S.sub(plate, 0.012)
    seeds = seeds_on(Sh, np.ones(len(Sh.F), bool), lambda p: 0.1 if p[1] > J['neck'][1] else 0.24, rng)
    so = Sh.obj('glassplates', uv=False)
    parts.cells(so, seeds, gap=0.004)
    bl.mod(so, 'SOLIDIFY', thickness=0.01, offset=-1.0, use_rim=True, use_even_offset=False, use_quality_normals=False, material_offset_rim=1, material_offset=2)
    bl.apply_mods(so)
    for m in (m_gl, m_dk, m_dk): so.data.materials.append(m)
    parts.drop_faces(so, 2); objs.append(so)
    from brawn import _bisect, _shrink
    import bmesh as _bm
    for s_ in 'LR':
        for nm_, msk, a_, b_ in (
                ('greave', (w('shin' + s_) > 0.5) & (C[:, 2] > -0.035) & (C[:, 1] > 0.1), J['shin' + s_], J['foot' + s_]),
                ('thighplate', (w('thigh' + s_) > 0.5) & (C[:, 2] > 0.0) & (C[:, 1] < J['thigh' + s_][1] - 0.08) & (C[:, 1] > J['shin' + s_][1] + 0.06), J['thigh' + s_], J['shin' + s_]),
                ('vambrace', (w('fore' + s_) > 0.5) & (seg_t(C, J['fore' + s_], J['hand' + s_]) > 0.12) & (seg_t(C, J['fore' + s_], J['hand' + s_]) < 0.85), J['fore' + s_], J['hand' + s_])):
            if msk.sum() < 6: continue
            P_ = S.sub(msk, 0.012); po = P_.obj(nm_, uv=False)
            # one lengthwise seam down the middle of the plate (a plane through the limb axis, facing sideways)
            ax = (b_ - a_) / np.linalg.norm(b_ - a_); sd = np.cross(ax, [0, 0, 1.0]); sd /= np.linalg.norm(sd)
            if nm_ == 'vambrace': sd = np.cross(ax, [1.0, 0, 0]); sd /= np.linalg.norm(sd)
            bm = _bm.new(); bm.from_mesh(po.data); bm.faces.ensure_lookup_table()
            _bisect(bm, list(bm.faces), P_.V.mean(0), sd); _shrink(bm, 0.004)
            bm.to_mesh(po.data); bm.free(); po.data.update()
            bl.mod(po, 'SOLIDIFY', thickness=0.012, offset=-1.0, use_rim=True, use_even_offset=False, use_quality_normals=False, material_offset_rim=1, material_offset=2)
            bl.apply_mods(po)
            for m in (m_gl, m_dk, m_dk): po.data.materials.append(m)
            parts.drop_faces(po, 2); objs.append(po)
    hc = np.array([0, eye_y, (eyeL[2] + eyeR[2]) / 2 - 0.08])
    def add(V, F, wts, mat, nm):
        Wv = np.zeros((len(V), len(names)))
        for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, names); o.data.materials.append(mat); objs.append(o)
    # swept crest: three glass blades from the brow back over the skull
    for i, (dx, L) in enumerate(((0, 0.32), (0.035, 0.24), (-0.035, 0.24))):
        p = np.array([dx, eye_y + 0.08, hc[2] + 0.08])
        V, F = blade(p, np.array([dx * 2, 0.25, -1.0]), L, 0.05, 0.008)
        add(V, F, {'head': 1}, m_gl, 'crest')
    # shoulder blades swept back, forearm fins, heel fins
    for s, sx in (('L', 1), ('R', -1)):
        a = J['arm' + s]
        V, F = blade(a + np.array([sx * 0.02, 0.07, -0.02]), np.array([sx * 0.35, 0.3, -1.0]), 0.3, 0.07, 0.01)
        add(V, F, {'arm' + s: 0.5, 'chest': 0.5}, m_gl, 'sblade')
        f, h = J['fore' + s], J['hand' + s]
        V, F = blade(f + (h - f) * 0.3 + np.array([sx * 0.035, 0, -0.02]), (f - h) + np.array([sx * 0.05, 0, -0.12]), 0.2, 0.05, 0.008)
        add(V, F, {'fore' + s: 1}, m_gl, 'ffin')
        ft = J['foot' + s]
        V, F = blade(ft + np.array([0, 0.09, -0.06]), np.array([0, 0.45, -1.0]), 0.16, 0.05, 0.008)
        add(V, F, {'foot' + s: 0.6, 'shin' + s: 0.4}, m_gl, 'hfin')
    # the heart shard on the chest (channel 1): a long glass crystal set in the fluid
    m_core = mats.emissive('core', '#2a3a06', ch=1, k=1.4)
    c = J['chest'] + np.array([0, 0.17, 0])
    zf = S.V[(np.abs(S.V[:, 1] - c[1]) < 0.02) & (np.abs(S.V[:, 0]) < 0.03)][:, 2].max()
    V, F = blade(c + np.array([0, -0.06, zf + 0.006]), np.array([0, 1.0, 0.15]), 0.13, 0.03, 0.02)
    add(V, F, {'chest': 1}, m_core, 'core')
    # eyes: lime (channel 3), dark sclera
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, EW, names)
    ne = mats.N('eyesr')
    etex = ne.image(f'{SYS}/eyes/materials/green_eye.png'); ea = ne.image(f'{SYS}/eyes/materials/green_eye.png', out='Alpha')
    hsv = ne.node('ShaderNodeSeparateColor', mode='HSV'); ne.link(etex, hsv.inputs[0])
    iris = ne.ramp(hsv.outputs[1], 0.18, 0.4)
    cc = ne.node('ShaderNodeCombineColor')
    for i in range(3): cc.inputs[i].default_value = 0.0
    ne.link(ne.m('ADD', iris, 0.1), cc.inputs[2])
    eo.data.materials.append(ne.finish(ne.mix(iris, '#1a1c1a', '#b6ff3a'), 0.06, 0.0, None, glow=cc.outputs[0], alpha=ea)); objs.append(eo)
    # bandolier of relay tokens across the chest (left shoulder to right hip)
    m_strap = mats.leather('strap_r', '#3e3024', rough=0.55, hi='#5a4634')
    m_tok = mats.metal('token', '#8a6a3a', rough=0.4, edge='#c8a060')
    p0 = J['armL'] + np.array([-0.06, 0.06, 0.0]); p1 = J['hips'] + np.array([-0.17, 0.06, 0.0])
    pts = []
    for i in range(24):
        t = i / 23; p = p0 + (p1 - p0) * t
        ring = S.V[(np.abs(S.V[:, 1] - p[1]) < 0.02) & (np.abs(S.V[:, 0] - p[0]) < 0.03)]
        zf = ring[:, 2].max() if len(ring) else 0.1
        pts.append(np.array([p[0], p[1], zf + 0.012]))
    V, F = parts.tube('band', pts, [0.022] * 24, 4, True, flat=0.25)
    tt = np.linspace(0, 1, len(V))
    add(V, F, {'chest': 1}, m_strap, 'band')
    for k in range(5):
        p = pts[4 + k * 3] + np.array([0, 0, 0.008])
        TV, TF = parts.lathe([(0.0005, -0.004), (0.016, -0.004), (0.017, 0), (0.016, 0.004), (0.0005, 0.004)], 14)
        TV = TV[:, [0, 2, 1]]; TV = TV + p
        add(TV, TF, {'chest': 1}, m_tok, 'token')
    # the relay sash: from the right hip, streaming back (bones tail2, tail3 swing it at speed)
    m_sash = mats.cloth('sash_r', '#343c50', weave=500.0, rough=0.8, worn='#4e5872')
    tl = J['tail']
    extra = {'tail2': ('tail', (tl + np.array([0, 0.0, -0.18])).tolist(), (tl + np.array([0, -0.05, -0.4])).tolist()),
             'tail3': ('tail2', (tl + np.array([0, -0.05, -0.4])).tolist(), (tl + np.array([0, -0.12, -0.65])).tolist())}
    V, F = [], []
    nseg = 14
    for i in range(nseg):
        t = i / (nseg - 1)
        p = tl + np.array([-0.05 * (1 - t), -0.01 - 0.14 * t * t, -0.05 - 0.6 * t])
        for k in (-1, 1): V.append(p + np.array([k * 0.05, 0, 0]))
    for i in range(nseg - 1): a = 2 * i; F.append([a, a + 1, a + 3, a + 2])
    V = np.array(V)
    nm2 = names + ['tail2', 'tail3']
    Wv = np.zeros((len(V), len(nm2)))
    for i in range(len(V)):
        t = (i // 2) / (nseg - 1)
        if t < 0.25: Wv[i, nm2.index('hips')] = 1 - t * 4; Wv[i, nm2.index('tail')] = t * 4
        elif t < 0.6: Wv[i, nm2.index('tail2')] = 1
        else: Wv[i, nm2.index('tail3')] = 1
    o = parts.mesh_np('sash', V, F, Wv, nm2); o = parts.solidify(o, 0.004, offset=0.0, even=False); o.data.materials.append(m_sash); objs.append(o)
    build.extra = extra
    return objs, nm2
