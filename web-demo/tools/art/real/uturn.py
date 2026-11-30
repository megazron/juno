"""(step 5) U-TURN, rebuilt on a real body: a Brachin alchemist-gunner (DESIGN.md section 4). A stocky, heavy-jawed grey
person in a guild cowl, goggles pushed up on the brow, a blackened copper cuirass with engraved recipes, a leather
under-suit, a bandolier of glowing reagent vials (channel 1 tank), a leather apron, heavy fingered gauntlets, and the twin
boiler on the back whose U of copper barrels rises over the shoulders and bends down to bell mouths pointing back
(channel 2 pipe heat, channel 4 jet at the mouths). Green eyes (channel 3). The boiler hangs on the rig's tail joint."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
from brawn import seeds_on, box, bronze_mat

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='uturn', years=45,
              macro=dict(gender=1.0, muscle=0.85, weight=0.8, proportions=0.25, height=0.2, race=(0.3, 0.3, 0.4)),
              targets=[('head/head-square.target', 0.8), ('head/head-scale-horiz-incr.target', 0.4),
                       ('chin/chin-width-incr.target', 0.9), ('chin/chin-prominent-incr.target', 0.5), ('chin/chin-jaw-drop-incr.target', 0.5),
                       ('forehead/forehead-nubian-incr.target', 0.9), ('eyebrows/eyebrows-angle-down.target', 0.6), ('eyebrows/eyebrows-trans-down.target', 0.5),
                       ('nose/nose-scale-horiz-incr.target', 0.6), ('nose/nose-flaring-incr.target', 0.5),
                       ('neck/neck-scale-horiz-incr.target', 0.8), ('neck/neck-scale-vert-decr.target', 0.5)],
              head=1.05, curl=0.55, chest_w=(1.2, 1.1), waist_w=(1.15, 1.1), hand=1.2)


def copper_mat(name='copper', glow_ch=0):
    """blackened copper: dark oxide with verdigris in the recesses, worn bright edges, engraved recipe lines"""
    n = mats.N(name)
    o = n.vec('Object')
    nz = n.noise(o, 18.0, 6.0, 0.6)
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.5, 0.58)
    cav = n.ramp(n.geo.outputs['Pointiness'], 0.44, 0.49)
    eng = n.voronoi(n.mapping(o, (1, 4, 1)), 30.0, metric='CHEBYCHEV', feature='DISTANCE_TO_EDGE')
    line = n.m('SUBTRACT', 1.0, n.ramp(eng, 0.0, 0.03))
    col = n.mix(n.m('MULTIPLY', nz, 0.6), '#4a2e1e', '#6a4028')
    col = n.mix(n.m('MULTIPLY', n.m('SUBTRACT', 1.0, cav), 0.35), col, '#3a5a4c')
    col = n.mix(n.m('MULTIPLY', pt, 0.6), col, '#b07848')
    col = n.mix(n.m('MULTIPLY', line, 0.6), col, '#24160c')
    rg = n.m('ADD', 0.42, n.m('MULTIPLY', n.m('SUBTRACT', nz, 0.5), 0.3))
    return n.finish(col, rg, 0.85, n.m('SUBTRACT', n.m('MULTIPLY', nz, 0.2), n.m('MULTIPLY', line, 0.4)), bump=0.35, bdist=0.003)


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0); eye_y = (eyeL[1] + eyeR[1]) / 2
    w = S.w; C = S.C
    objs = []
    def add(V, F, wts, mat, nm, nms=None):
        nms = nms or names
        Wv = np.zeros((len(V), len(nms)))
        for k, x in wts.items(): Wv[:, nms.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, nms); o.data.materials.append(mat); objs.append(o); return o
    head = w('head') > 0.6
    m_skin = mats.alien_skin('skin_u', '#5e5248', '#7e7064', vein_ch=0, rough=0.5, scale=1.4)
    m_suit = mats.leather('suit_u', '#2e3438', rough=0.58, hi='#485058')
    ob = S.obj('uturn_body', mhuv=True)
    for m in (m_skin, m_suit): ob.data.materials.append(m)
    skin = head | (w('neck') > 0.5)
    for s in 'LR': skin |= w('hand' + s) > 0.5
    ob.data.polygons.foreach_set('material_index', np.where(skin, 0, 1).astype(np.int32))
    objs.append(ob)
    # cuirass: a copper shell over the torso, plated in horizontal lames, engraved
    m_cu = copper_mat()
    cui = (w('chest', 'spine') > 0.5) & (C[:, 1] > J['spine'][1] + 0.02) & ~(w('neck') > 0.3)
    P = S.sub(cui, 0.03)
    co = P.obj('cuirass', uv=False)
    seeds = np.array([[sx * 0.09, y, z] for y in np.arange(J['spine'][1] + 0.05, J['neck'][1], 0.075) for sx in (1, -1) for z in (0.2, -0.2)])
    parts.cells(co, seeds, gap=0.004)
    co = parts.solidify(co, 0.012, offset=1.0, bevel=0.003, even=False)
    co.data.materials.append(m_cu); objs.append(co)
    # pauldrons: copper caps
    for s in 'LR':
        a = J['arm' + s]
        msk = (np.linalg.norm(C - (a + np.array([0, 0.04, 0])), axis=1) < 0.11) & (S.FN[:, 1] > -0.2)
        P = S.sub(msk, 0.04); po = P.obj('paul', uv=False)
        po = parts.solidify(po, 0.012, offset=1.0, bevel=0.003, even=False); po.data.materials.append(m_cu); objs.append(po)
    # the guild cowl: a hood over the back of the head and the shoulders
    m_cowl = mats.cloth('cowl_u', '#4a4038', weave=260.0, rough=0.88, worn='#625a50')
    hc = np.array([0, eye_y, (eyeL[2] + eyeR[2]) / 2 - 0.09])
    cowl = ((head & (C[:, 2] < hc[2] + 0.02) & (C[:, 1] > eye_y - 0.08)) | ((w('neck') > 0.4) & (C[:, 2] < 0.04)) |
            ((w('chest') > 0.5) & (C[:, 1] > J['neck'][1] - 0.12) & (np.abs(C[:, 0]) < 0.24)))
    P = S.sub(cowl, 0.035); cw = P.obj('cowl', uv=False)
    cw = parts.solidify(cw, 0.008, offset=1.0, even=False); cw.data.materials.append(m_cowl); objs.append(cw)
    # goggles pushed up on the brow (brass rims, dark green lenses that catch the eye channel)
    m_brass = bronze_mat()
    m_lens = mats.emissive('lens_u', '#06140c', ch=3, k=0.25, rough=0.05)
    for sx in (1, -1):
        p = np.array([sx * 0.04, eye_y + 0.07, hc[2] + 0.12])
        V, F = parts.lathe([(0.0005, -0.012), (0.026, -0.012), (0.028, 0.0), (0.026, 0.012), (0.0005, 0.012)], 18)
        V = V @ parts.look_R([sx * 0.25, 0.4, 1.0]).T + p
        add(V, F, {'head': 1}, m_brass, 'gog')
        V, F = parts.lathe([(0.0005, -0.002), (0.02, -0.002), (0.02, 0.002), (0.0005, 0.002)], 18)
        V = V @ parts.look_R([sx * 0.25, 0.4, 1.0]).T + p + np.array([0, 0.005, 0.012])
        add(V, F, {'head': 1}, m_lens, 'lens')
    pts = [np.array([math.sin(q) * 0.1, eye_y + 0.065 + 0.01 * math.cos(q), hc[2] + math.cos(q) * 0.115]) for q in np.linspace(-2.2, 2.2, 30)]
    V, F = parts.tube('gstrap', pts, [0.008] * 30, 4, True, flat=0.4)
    add(V, F, {'head': 1}, m_suit, 'gstrap')
    # eyes
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, EW, names)
    ne = mats.N('eyes_u')
    etex = ne.image(f'{SYS}/eyes/materials/green_eye.png'); ea = ne.image(f'{SYS}/eyes/materials/green_eye.png', out='Alpha')
    hsv = ne.node('ShaderNodeSeparateColor', mode='HSV'); ne.link(etex, hsv.inputs[0]); iris = ne.ramp(hsv.outputs[1], 0.18, 0.4)
    cc = ne.node('ShaderNodeCombineColor')
    for i in range(3): cc.inputs[i].default_value = 0.0
    ne.link(iris, cc.inputs[2])
    eo.data.materials.append(ne.finish(ne.mix(iris, '#2a2a22', '#3dffa0'), 0.08, 0.0, None, glow=cc.outputs[0], alpha=ea)); objs.append(eo)
    # apron: a leather panel from the belt to the knees
    hy = J['hips'][1] + 0.04
    hr = S.V[np.abs(S.V[:, 1] - hy) < 0.02]
    zf = hr[:, 2].max() + 0.03
    knee = J['shinL'][1] + 0.02
    V, F = [], []
    for i in range(9):
        t = i / 8; y = hy - (hy - knee) * t
        for k in range(6):
            x = -0.2 + 0.4 * k / 5
            V.append((x * (1 + 0.15 * t), y, zf + 0.02 * t - 0.05 * (x / 0.2) ** 2))
    for i in range(8):
        for k in range(5): a = i * 6 + k; F.append([a, a + 6, a + 7, a + 1])
    V = np.array(V); tt = np.clip((hy - V[:, 1]) / (hy - knee), 0, 1)
    Wv = np.zeros((len(V), len(names))); Wv[:, names.index('hips')] = 1 - 0.5 * tt; Wv[:, names.index('thighL')] = 0.25 * tt; Wv[:, names.index('thighR')] = 0.25 * tt
    o = parts.mesh_np('apron', V, F, Wv, names); o = parts.solidify(o, 0.006, offset=0.0, even=False); o.data.materials.append(m_suit); objs.append(o)
    # belt + bandolier of vials (channel 1)
    m_vial = mats.emissive('vial_u', '#0b3a22', ch=1, k=1.0, rough=0.05)
    rx = np.abs(hr[:, 0]).max() + 0.03; zc = hr[:, 2].mean(); rz = (hr[:, 2].max() - hr[:, 2].min()) / 2 + 0.03
    pts = [np.array([math.sin(q) * rx, hy + 0.06, zc + math.cos(q) * rz]) for q in np.linspace(0, 2 * math.pi, 41)]
    V, F = parts.tube('belt', pts, [0.03] * 41, 4, False, flat=0.3)
    add(V, F, {'hips': 1}, m_suit, 'belt')
    p0 = J['armR'] + np.array([0.05, 0.05, 0.08]); p1 = J['hips'] + np.array([0.19, 0.12, 0.1])
    bp = []
    for i in range(16):
        t = i / 15; p = p0 + (p1 - p0) * t
        ring = S.V[(np.abs(S.V[:, 1] - p[1]) < 0.025) & (np.abs(S.V[:, 0] - p[0]) < 0.04)]
        bp.append(np.array([p[0], p[1], (ring[:, 2].max() if len(ring) else 0.15) + 0.045]))
    V, F = parts.tube('band', bp, [0.024] * 16, 4, True, flat=0.3)
    add(V, F, {'chest': 1}, m_suit, 'band')
    for k in range(6):
        p = bp[2 + k * 2] + np.array([0, 0, 0.012])
        V, F = parts.lathe([(0.0005, -0.035), (0.011, -0.03), (0.012, 0.02), (0.006, 0.03), (0.0005, 0.035)], 10)
        add(V + p, F, {'chest': 1}, m_vial, 'vial')
    # gauntlets: copper over the hand backs and forearms
    for s in 'LR':
        f, h = J['fore' + s], J['hand' + s]
        tq = ((C - f) @ (h - f)) / ((h - f) @ (h - f))
        gm = ((w('fore' + s) > 0.5) & (tq > 0.5)) | ((w('hand' + s) > 0.5) & (np.linalg.norm(C - h, axis=1) < 0.09))
        P = S.sub(gm, 0.012); go = P.obj('gaunt', uv=False)
        go = parts.solidify(go, 0.008, offset=1.0, bevel=0.002, even=False); go.data.materials.append(m_cu); objs.append(go)
    # the boiler: two tanks on the back, the U of barrels over the shoulders bending down to bells that point back
    m_pipe = copper_mat('pipe_u')
    m_glass = mats.emissive('tankglass', '#0b2e1c', ch=1, k=0.3, rough=0.08)
    m_bell = mats.emissive('bell_u', '#3a2a1c', ch=4, k=0.0)
    tl = J['tail']
    for sx in (1, -1):
        c = tl + np.array([sx * 0.09, -0.12, -0.06])
        V, F = parts.lathe([(0.0005, -0.24), (0.06, -0.23), (0.075, -0.2), (0.075, 0.18), (0.06, 0.22), (0.02, 0.25), (0.0005, 0.25)], 20)
        add(V + c, F, {'tail': 1}, m_cu, 'tank')
        V, F = parts.lathe([(0.0765, -0.1), (0.0765, 0.1)], 20)
        add(V + c, F[:-2], {'tail': 1}, m_glass, 'tankwin')
        # barrel: up from the tank top, over the shoulder, down in front of it, then a bell pointing back
        pts = [c + np.array([0, 0.24, 0]), c + np.array([sx * 0.02, 0.32, -0.02]), c + np.array([sx * 0.08, 0.37, -0.07]),
               c + np.array([sx * 0.14, 0.36, -0.16]), c + np.array([sx * 0.18, 0.29, -0.24]), c + np.array([sx * 0.2, 0.2, -0.28]),
               c + np.array([sx * 0.21, 0.12, -0.32])]
        # smooth the path
        P_ = np.array(pts); sm = []
        for i in range(len(P_) - 1):
            for u in np.linspace(0, 1, 5, endpoint=False): sm.append(P_[i] * (1 - u) + P_[i + 1] * u)
        sm.append(P_[-1])
        V, F = parts.tube('barrel', sm, [0.034] * len(sm), 14, False)
        add(V, F, {'tail': 1}, m_pipe, 'barrel')
        d = P_[-1] - P_[-2]; d /= np.linalg.norm(d)
        V, F = parts.lathe([(0.034, 0.0), (0.04, 0.03), (0.06, 0.07), (0.075, 0.09), (0.07, 0.095), (0.0005, 0.095)], 18)
        V = V @ parts.look_R(d).T + P_[-1]
        add(V, F, {'tail': 1}, m_bell, 'bell')
        # bands
        for i in (6, 14, 22):
            q = sm[i]; dd = sm[i + 1] - sm[i - 1]
            V, F = parts.lathe([(0.0375, -0.01), (0.04, -0.008), (0.04, 0.008), (0.0375, 0.01)], 14)
            V = V @ parts.look_R(dd).T + q
            add(V, F, {'tail': 1}, m_brass, 'pband')
    return objs, names
