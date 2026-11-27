"""(step 5) HANGTIME, rebuilt on a real body: a Peripatan line-dancer (DESIGN.md section 4). Tall (2.05 m), lean,
long-armed, long hooked fingers; velvet-dark plum skin; a bone guard over the chest; a leather harness; a short cloth
mantle on one shoulder; wrapped shins; bronze glue bracers on the forearms (channel 2 glue); glass beads down the spine
harness and the gripping tail (channel 1 spots); a long skull swept back, large slanted green eyes (channel 3), long brow
ridges, high bone cheeks; two braided head-tendrils with beads (bones antL0-2, antR0-2); the tail (tail2, tail3)."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
from brawn import seeds_on, box, bronze_mat

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='hangtime', years=27,
              macro=dict(gender=0.6, muscle=0.7, weight=0.05, proportions=1.0, height=1.0, race=(0.3, 0.5, 0.2)),
              targets=[('head/head-scale-vert-incr.target', 0.9), ('head/head-back-scale-depth-incr.target', 1.0), ('head/head-scale-horiz-decr.target', 0.6),
                       ('head/head-oval.target', 0.5), ('forehead/forehead-nubian-incr.target', 0.6), ('eyebrows/eyebrows-angle-up.target', 0.4),
                       ('cheek/l-cheek-bones-incr.target', 1.0), ('cheek/r-cheek-bones-incr.target', 1.0),
                       ('cheek/l-cheek-volume-decr.target', 1.0), ('cheek/r-cheek-volume-decr.target', 1.0),
                       ('eyes/l-eye-scale-incr.target', 0.8), ('eyes/r-eye-scale-incr.target', 0.8),
                       ('eyes/l-eye-eyefold-angle-up.target', 1.0), ('eyes/r-eye-eyefold-angle-up.target', 1.0),
                       ('mouth/mouth-scale-horiz-decr.target', 0.6), ('nose/nose-scale-horiz-decr.target', 0.7), ('chin/chin-triangle.target', 0.8),
                       ('armslegs/l-hand-fingers-length-incr.target', 1.0), ('armslegs/r-hand-fingers-length-incr.target', 1.0)],
              head=0.95, curl=0.45, hand=1.2, chest_w=(1.0, 0.95))


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0); eye_y = (eyeL[1] + eyeR[1]) / 2
    w = S.w; C = S.C
    tl = J['tail']
    hc = np.array([0, eye_y, (eyeL[2] + eyeR[2]) / 2 - 0.08])
    extra = {'tail2': ('tail', (tl + np.array([0, -0.2, -0.3])).tolist(), (tl + np.array([0, -0.42, -0.5])).tolist()),
             'tail3': ('tail2', (tl + np.array([0, -0.42, -0.5])).tolist(), (tl + np.array([0, -0.56, -0.72])).tolist())}
    braids = {}
    for s, sx in (('L', 1), ('R', -1)):
        b0 = hc + np.array([sx * 0.05, 0.06, -0.09])
        seg = [b0, b0 + np.array([sx * 0.06, -0.1, -0.12]), b0 + np.array([sx * 0.1, -0.3, -0.16]), b0 + np.array([sx * 0.12, -0.52, -0.14])]
        braids[s] = seg
        for k in range(3): extra[f'ant{s}{k}'] = ('head' if k == 0 else f'ant{s}{k - 1}', seg[k].tolist(), seg[k + 1].tolist())
    nm2 = names + list(extra)
    objs = []
    def add(V, F, wts, mat, nm):
        Wv = np.zeros((len(V), len(nm2)))
        for k, x in wts.items(): Wv[:, nm2.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, nm2); o.data.materials.append(mat); objs.append(o); return o
    m_skin = mats.alien_skin('skin_h', '#3c2c3c', '#5c485c', vein_ch=0, rough=0.46, scale=1.2)
    ob = S.obj('hang_body', mhuv=True); ob.data.materials.append(m_skin); objs.append(ob)
    head = w('head') > 0.6
    # bone guard over the chest (two plates) and bone cheek plates
    m_bone = mats.chitin('bone_h', '#8c8274', '#b4aa96', rough=0.5, ridges=14.0, edge=0.4)
    for sx in (1, -1):
        gm = (w('chest') > 0.5) & (C[:, 2] > 0.04) & (C[:, 0] * sx > 0.015) & (C[:, 1] > J['chest'][1] + 0.1) & (C[:, 1] < J['neck'][1] - 0.03)
        P = S.sub(gm, 0.016); go = P.obj('guard', uv=False)
        go = parts.solidify(go, 0.01, offset=1.0, bevel=0.003, even=False); go.data.materials.append(m_bone); objs.append(go)
        cm = head & (np.abs(C[:, 0] - sx * 0.05) < 0.025) & (np.abs(C[:, 1] - (eye_y - 0.035)) < 0.02) & (C[:, 2] > hc[2] + 0.04)
        if cm.sum() > 2:
            P = S.sub(cm, 0.004); co = P.obj('cheek', uv=False)
            co = parts.solidify(co, 0.006, offset=1.0, even=False); co.data.materials.append(m_bone); objs.append(co)
    # harness: straps crossing chest and back
    m_lea = mats.leather('lea_h', '#443428', rough=0.55, hi='#62503e')
    for sx in (1, -1):
        for zf in (1, -1):
            p0 = J['arm' + ('L' if sx > 0 else 'R')] + np.array([-sx * 0.06, 0.04, 0]); p1 = J['spine'] + np.array([-sx * 0.14, 0.0, 0])
            pts = []
            for i in range(14):
                t = i / 13; p = p0 + (p1 - p0) * t
                ring = S.V[(np.abs(S.V[:, 1] - p[1]) < 0.02) & (np.abs(S.V[:, 0] - p[0]) < 0.03)]
                z = (ring[:, 2].max() + 0.008) if zf > 0 else (ring[:, 2].min() - 0.008)
                pts.append(np.array([p[0], p[1], z if len(ring) else 0]))
            V, F = parts.tube('strap', pts, [0.016] * 14, 4, True, flat=0.3)
            add(V, F, {'chest': 0.7, 'spine': 0.3}, m_lea, 'strap')
    # mantle on the left shoulder
    m_cl = mats.cloth('mantle_h', '#3e2c44', weave=300.0, rough=0.85, worn='#5a4462')
    mm = ((w('armL') > 0.4) | ((w('chest') > 0.5) & (C[:, 0] > 0.06) & (C[:, 2] < 0.0))) & (C[:, 1] > J['armL'][1] - 0.16) & (S.FN[:, 1] > -0.3)
    P = S.sub(mm, 0.02); mo = P.obj('mantle', uv=False)
    mo = parts.solidify(mo, 0.006, offset=1.0, even=False); mo.data.materials.append(m_cl); objs.append(mo)
    # bronze glue bracers (channel 2 glue in their slots), wrapped shins
    m_br = bronze_mat()
    m_glue = mats.emissive('glue_h', '#2a3a08', ch=2, k=1.0, rough=0.1)
    m_wrap = mats.cloth('wrap_h', '#4a3e40', weave=900.0, rough=0.85, worn='#62565a')
    for s in 'LR':
        f, h = J['fore' + s], J['hand' + s]
        tq = ((C - f) @ (h - f)) / ((h - f) @ (h - f))
        bm = (w('fore' + s) > 0.5) & (tq > 0.35) & (tq < 0.85)
        P = S.sub(bm, 0.012); bo = P.obj('bracer', uv=False)
        bo = parts.solidify(bo, 0.01, offset=1.0, bevel=0.003, even=False); bo.data.materials.append(m_br); objs.append(bo)
        # a glue gland: a glowing slot on the outside of the bracer
        d = (h - f) / np.linalg.norm(h - f); out = np.array([1.0 if s == 'L' else -1.0, 0, 0])
        V, F = box(f + (h - f) * 0.6 + out * 0.045, (0.012, 0.11, 0.01), out)
        V = (V - (f + (h - f) * 0.6)) @ parts.look_R(d).T * 0 + V
        add(V, F, {'fore' + s: 1}, m_glue, 'glue')
        sh, ft = J['shin' + s], J['foot' + s]
        ax = (ft - sh) / np.linalg.norm(ft - sh); perp = np.array([1.0, 0, 0]); perp2 = np.cross(ax, perp)
        pts = []
        sv = S.V[S.W[:, names.index('shin' + s)] > 0.8]
        for i in range(140):
            t = i / 139; q = t * 9 * 2 * math.pi; c = sh + (ft - sh) * (0.2 + 0.7 * t) + np.array([0, 0, 0.012])
            lay = sv[np.abs(sv[:, 1] - c[1]) < 0.02]
            r = (np.abs(lay[:, 0] - c[0]).max() + 0.006) if len(lay) else 0.05
            pts.append(c + (perp * math.cos(q) + perp2 * math.sin(q)) * r)
        V, F = parts.tube('swrap', pts, [0.007] * 140, 4, True, flat=0.35)
        add(V, F, {'shin' + s: 1}, m_wrap, 'swrap')
    # eyes: large, slanted, green (channel 3)
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, np.concatenate([EW, np.zeros((len(EW), len(extra)))], 1), nm2)
    ne = mats.N('eyes_h')
    etex = ne.image(f'{SYS}/eyes/materials/green_eye.png'); ea = ne.image(f'{SYS}/eyes/materials/green_eye.png', out='Alpha')
    hsv = ne.node('ShaderNodeSeparateColor', mode='HSV'); ne.link(etex, hsv.inputs[0]); iris = ne.ramp(hsv.outputs[1], 0.12, 0.3)
    cc = ne.node('ShaderNodeCombineColor')
    for i in range(3): cc.inputs[i].default_value = 0.0
    ne.link(ne.m('ADD', iris, 0.2), cc.inputs[2])
    eo.data.materials.append(ne.finish(ne.mix(iris, '#221a20', '#39ff88'), 0.06, 0.0, None, glow=cc.outputs[0], alpha=ea)); objs.append(eo)
    # the braids with glass beads (channel 1)
    m_bead = mats.emissive('bead_h', '#0e2a1a', ch=1, k=0.9, rough=0.05)
    m_braid = mats.alien_skin('braid_h', '#34283a', '#544458', vein_ch=0, rough=0.5, scale=2.0)
    for s, seg in braids.items():
        for k in range(3):
            a, b2 = seg[k], seg[k + 1]; d = b2 - a
            for ph in (0, 2.1, 4.2):
                pts = [a + d * (i / 8) + np.array([math.cos(ph + i * 1.3) * 0.012, 0, math.sin(ph + i * 1.3) * 0.012]) for i in range(9)]
                V, F = parts.tube('br', pts, [0.012 - 0.002 * k] * 9, 6, True)
                add(V, F, {f'ant{s}{k}': 1}, m_braid, 'braid')
            V, F = parts.lathe([(0.0005, -0.016), (0.016, -0.008), (0.017, 0), (0.016, 0.008), (0.0005, 0.016)], 10)
            add(V @ parts.look_R(d).T + a + d * 0.8, F, {f'ant{s}{k}': 1}, m_bead, 'bead')
    # the gripping tail with beads down it
    sp = [tl + np.array([0, -0.02, -0.04]), tl + np.array([0, -0.08, -0.14]), tl + np.array([0, -0.2, -0.3]), tl + np.array([0, -0.32, -0.4]),
          tl + np.array([0, -0.42, -0.5]), tl + np.array([0, -0.5, -0.62]), tl + np.array([0, -0.56, -0.72]), tl + np.array([0, -0.5, -0.88]), tl + np.array([0, -0.42, -0.95])]
    r = [0.075, 0.07, 0.06, 0.052, 0.045, 0.036, 0.028, 0.018, 0.006]
    V, F = parts.tube('tail', sp, r, 14, True)
    Wt = np.zeros((len(V), len(nm2)))
    for i in range(len(sp)):
        rows = slice(i * 14, (i + 1) * 14)
        if i < 2: Wt[rows, nm2.index('hips')] = 1 - i * 0.5; Wt[rows, nm2.index('tail')] = i * 0.5
        elif i < 4: Wt[rows, nm2.index('tail')] = 1.0 if i == 2 else 0.5; Wt[rows, nm2.index('tail2')] = 0.0 if i == 2 else 0.5
        elif i < 6: Wt[rows, nm2.index('tail2')] = 1.0
        else: Wt[rows, nm2.index('tail3')] = 1.0
    Wt[len(sp) * 14:, nm2.index('tail3')] = 1
    o = parts.mesh_np('tail', V, F, Wt, nm2); o.data.materials.append(m_skin); objs.append(o)
    bone_of = ['tail', 'tail', 'tail', 'tail2', 'tail2', 'tail3', 'tail3', 'tail3']
    for i in range(len(sp) - 1):
        a, b2 = sp[i], sp[i + 1]
        p = (a + b2) / 2 + np.array([0, (r[i] + r[i + 1]) / 2 * 0.9, 0])
        V, F = parts.lathe([(0.0005, -0.012), (0.012, -0.006), (0.013, 0), (0.012, 0.006), (0.0005, 0.012)], 8)
        add(V + p, F, {bone_of[i]: 1}, m_bead, 'tbead')
    # spine beads (on the harness): down the back
    for i in range(6):
        y = J['neck'][1] - 0.05 - i * 0.1
        ring = S.V[(np.abs(S.V[:, 1] - y) < 0.02) & (np.abs(S.V[:, 0]) < 0.02)]
        if not len(ring): continue
        p = np.array([0, y, ring[:, 2].min() - 0.012])
        V, F = parts.lathe([(0.0005, -0.014), (0.013, -0.007), (0.014, 0), (0.013, 0.007), (0.0005, 0.014)], 10)
        add(V + p, F, {'chest' if y > J['chest'][1] else 'spine': 1}, m_bead, 'sbead')
    build.extra = extra
    return objs, nm2
