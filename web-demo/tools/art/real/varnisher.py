"""(step 5) The Varnisher (enemy), rebuilt on a real body: a Lacquer conservator-soldier (DESIGN.md section 1 and the
enemy table). A tall, gaunt person in sealed armour of glossy oxblood-black lacquer edged in gold (channel 1 edge), a
grey, severe face behind a half-mask of lacquer whose eye slits burn gold (channel 2), a long conservator's coat, a
lacquer tank on the back (channel 3, a red-gold glow through its window) and a sprayer lance on the right forearm, fed by
a hose (channel 4 nozzle). Enemies may be creatures; this one is a person, and a menacing one."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
from brawn import box, seeds_on

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='varnisher', years=50,
              macro=dict(gender=0.8, muscle=0.55, weight=0.05, proportions=1.0, height=0.8, race=(0.6, 0.1, 0.3)),
              targets=[('head/head-scale-vert-incr.target', 0.6), ('head/head-scale-horiz-decr.target', 0.5),
                       ('cheek/l-cheek-volume-decr.target', 1.0), ('cheek/r-cheek-volume-decr.target', 1.0),
                       ('cheek/l-cheek-bones-incr.target', 0.8), ('cheek/r-cheek-bones-incr.target', 0.8),
                       ('chin/chin-prominent-incr.target', 0.6), ('eyebrows/eyebrows-angle-down.target', 0.7),
                       ('nose/nose-scale-horiz-decr.target', 0.4), ('mouth/mouth-scale-horiz-decr.target', 0.3)],
              head=1.0, curl=0.5)


def lacquer_mat(name, ch=1, k=1.0, gold=False):
    """glossy oxblood-black lacquer: a deep clear-coat (very low roughness), faint cracking, gold edging (convex edges)"""
    n = mats.N(name)
    o = n.vec('Object')
    nz = n.noise(o, 6.0, 4.0, 0.5)
    cr = n.voronoi(o, 40.0, feature='DISTANCE_TO_EDGE')
    craq = n.m('SUBTRACT', 1.0, n.ramp(cr, 0.0, 0.01))
    edge = n.ramp(n.geo.outputs['Pointiness'], 0.55, 0.6)
    if gold: edge = n.m('ADD', 0.0, 1.0)
    else: edge = n.m('MULTIPLY', edge, 0.0)
    col = n.mix(n.m('MULTIPLY', nz, 0.6), '#3f1418', '#58222a')
    col = n.mix(edge, col, '#b8862e')
    col = n.mix(n.m('MULTIPLY', craq, 0.4), col, '#1e0608')
    cc = n.node('ShaderNodeCombineColor')
    cc.inputs[1].default_value = 0.0; cc.inputs[2].default_value = 0.0
    n.link(n.m('MULTIPLY', edge, k), cc.inputs[0])
    rg = n.mixf(edge, 0.14, 0.3)
    return n.finish(col, rg, n.mixf(edge, 0.0, 1.0), n.m('MULTIPLY', craq, -0.2), bump=0.2, bdist=0.001, glow=cc.outputs[0])


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    rng = np.random.default_rng(23)
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0); eye_y = (eyeL[1] + eyeR[1]) / 2
    hc = np.array([0, eye_y, (eyeL[2] + eyeR[2]) / 2 - 0.08])
    w = S.w; C = S.C
    objs = []
    def add(V, F, wts, mat, nm):
        Wv = np.zeros((len(V), len(names)))
        for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, names); o.data.materials.append(mat); objs.append(o); return o
    m_skin = mats.skin('skin_v', f'{SYS}/skins/young_caucasian_male/young_lightskinned_male_diffuse.png', None, 0, '#8f9a9c', 0.55)
    m_under = mats.cloth('under_v', '#3a2a2a', weave=500.0, rough=0.75, worn='#4e3a38')
    ob = S.obj('var_body', mhuv=True)
    for m in (m_skin, m_under): ob.data.materials.append(m)
    skin = (w('head') > 0.5) | (w('neck') > 0.6)
    ob.data.polygons.foreach_set('material_index', np.where(skin, 0, 1).astype(np.int32)); objs.append(ob)
    # sealed lacquer armour: plates over the torso, arms, hands and legs
    m_lac = lacquer_mat('lacquer_v')
    m_dark = mats.plain('lacq_under', '#22080a', 0.5)
    m_gold = lacquer_mat('gold_v', gold=True, k=0.6)
    plate = ~((w('head') > 0.4) | (w('neck') > 0.4))
    Sh = S.sub(plate, 0.018)
    seeds = seeds_on(Sh, np.ones(len(Sh.F), bool), lambda p: 0.09 if abs(p[0]) > 0.15 or p[1] < 0.5 else 0.12, rng)
    so = Sh.obj('armour', uv=False)
    bl.mod(so, 'DECIMATE', ratio=0.45); bl.apply_mods(so)
    parts.cells(so, seeds, gap=0.004)
    bl.mod(so, 'SOLIDIFY', thickness=0.012, offset=-1.0, use_rim=True, use_even_offset=False, use_quality_normals=False, material_offset_rim=1, material_offset=2)
    bl.mod(so, 'BEVEL', width=0.004, segments=1, limit_method='ANGLE', angle_limit=math.radians(40))
    bl.apply_mods(so)
    for m in (m_lac, m_gold, m_dark): so.data.materials.append(m)
    parts.drop_faces(so, 2); objs.append(so)
    # the half-mask: lacquer over the brow, eyes and nose, with gold eye slits (channel 2)
    mm = (w('head') > 0.6) & (C[:, 2] > hc[2] + 0.02) & (C[:, 1] > eye_y - 0.04) & (C[:, 1] < eye_y + 0.07)
    P = S.sub(mm, 0.01); mo = P.obj('mask', uv=False)
    mo = parts.solidify(mo, 0.006, offset=1.0, bevel=0.002, even=False); mo.data.materials.append(m_lac); objs.append(mo)
    m_eye = mats.emissive('slit_v', '#3a2a08', ch=2, k=1.4)
    for e, sx in ((eyeL, 1), (eyeR, -1)):
        V, F = box(e + np.array([sx * 0.002, 0.002, 0.03]), (0.032, 0.006, 0.006), np.array([sx * 0.25, 0, 1.0]))
        add(V, F, {'head': 1}, m_eye, 'slit')
    # a high lacquer collar and a hood-crest
    nv = S.V[S.W[:, names.index('neck')] > 0.4]
    ny = nv[:, 1].mean(); rx = np.abs(nv[:, 0]).max() + 0.03; zc = nv[:, 2].mean(); rz = (nv[:, 2].max() - nv[:, 2].min()) / 2 + 0.03
    Vc, Fc = [], []
    for i in range(5):
        t = i / 4
        for k in range(24):
            q = -math.pi * 0.85 + 1.7 * math.pi * k / 23
            Vc.append((math.sin(q) * rx * (1 + 0.25 * t), ny - 0.06 + 0.14 * t, zc - math.cos(q) * rz * (1 + 0.25 * t)))
    for i in range(4):
        for k in range(23): a = i * 24 + k; Fc.append([a, a + 24, a + 25, a + 1])
    Vc = np.array(Vc); tt = np.clip((Vc[:, 1] - ny + 0.06) / 0.14, 0, 1)
    Wv = np.zeros((len(Vc), len(names))); Wv[:, names.index('chest')] = 1 - 0.5 * tt; Wv[:, names.index('neck')] = 0.5 * tt
    o = parts.mesh_np('collar', Vc, Fc, Wv, names); o = parts.solidify(o, 0.006, offset=1.0, even=False); o.data.materials.append(m_lac); objs.append(o)
    # the long coat skirt (oxblood cloth) from the belt to the shins, open at the front
    m_coat = mats.cloth('coat_v', '#3c1a1e', weave=300.0, rough=0.62, worn='#56292e')
    # (step 5b) eight hanging panels, open at the front, each on a swinging bone chain (src/view/skin.ts)
    from airmail import drape_skirt
    sk, extra, nm2 = drape_skirt(S, names, J, J['hips'][1] + 0.04, J['shinL'][1] - 0.18, (-math.pi * 0.8, math.pi * 0.8), 8, m_coat,
                                 nr=14, per=10, flare=0.12, clear=0.03, fold=0.035, nfold=15.0, seed=8)
    objs += sk
    build.extra = extra
    # the tank on the back (channel 3 through its window) and the hose to the lance on the right forearm (channel 4)
    m_tank = lacquer_mat('tank_v')
    m_win = mats.emissive('tankwin_v', '#3a0a06', ch=3, k=1.0, rough=0.05)
    m_hose = mats.leather('hose_v', '#3a2224', rough=0.45, hi='#58383a')
    back = S.V[(np.abs(S.V[:, 1] - (J['chest'][1] + 0.12)) < 0.03)][:, 2].min()
    tc = np.array([0, J['chest'][1] + 0.1, back - 0.1])
    V, F = parts.lathe([(0.0005, -0.2), (0.06, -0.19), (0.085, -0.15), (0.085, 0.15), (0.06, 0.19), (0.0005, 0.2)], 20)
    add(V + tc, F, {'chest': 0.7, 'spine': 0.3}, m_tank, 'tank')
    V, F = parts.lathe([(0.0865, -0.08), (0.0865, 0.08)], 20)
    add(V + tc, F[:-2], {'chest': 0.7, 'spine': 0.3}, m_win, 'tankwin')
    f, h = J['foreR'], J['handR']
    d = (h - f) / np.linalg.norm(h - f)
    lance0 = f + (h - f) * 0.4 + np.array([-0.05, 0, 0.0])
    V, F = parts.lathe([(0.02, 0.0), (0.024, 0.05), (0.022, 0.25), (0.012, 0.32), (0.016, 0.34), (0.0005, 0.345)], 14)
    add(V @ parts.look_R(d).T + lance0, F, {'foreR': 0.8, 'handR': 0.2}, m_tank, 'lance')
    V, F = parts.lathe([(0.0005, 0.334), (0.009, 0.336), (0.009, 0.346), (0.0005, 0.347)], 10)
    add(V @ parts.look_R(d).T + lance0, F, {'foreR': 0.8, 'handR': 0.2}, mats.emissive('nozzle_v', '#2a0a04', ch=4, k=1.0), 'nozzle')
    hose = [tc + np.array([-0.06, -0.12, -0.04]), tc + np.array([-0.2, -0.2, 0.0]), J['armR'] + np.array([-0.08, -0.25, -0.02]), J['foreR'] + np.array([-0.06, 0.0, -0.02]), lance0]
    hp = []
    for i in range(len(hose) - 1):
        for u in np.linspace(0, 1, 6, endpoint=False): hp.append(hose[i] * (1 - u) + hose[i + 1] * u)
    hp.append(hose[-1])
    V, F = parts.tube('hose', hp, [0.014] * len(hp), 8, True)
    tt = np.repeat(np.linspace(0, 1, len(hp)), 8)
    Wv = np.zeros((len(V), len(names)))
    for i in range(len(hp)):
        t = i / (len(hp) - 1); rows = slice(i * 8, (i + 1) * 8)
        if t < 0.4: Wv[rows, names.index('chest')] = 1
        elif t < 0.7: Wv[rows, names.index('armR')] = 1
        else: Wv[rows, names.index('foreR')] = 1
    Wv[len(hp) * 8:, names.index('foreR')] = 1; Wv[len(hp) * 8:len(hp) * 8 + 1, :] = 0; Wv[len(hp) * 8:len(hp) * 8 + 1, names.index('chest')] = 1
    o = parts.mesh_np('hose', V, F, Wv, names); o.data.materials.append(m_hose); objs.append(o)
    # eyes (behind the mask's slits) kept for close-ups
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, EW, names)
    ne = mats.N('eyes_v'); ea = ne.image(f'{SYS}/eyes/materials/brown_eye.png', out='Alpha')
    eo.data.materials.append(ne.finish('#3a2a10', 0.1, 0.0, None, alpha=ea)); objs.append(eo)
    return objs, nm2
