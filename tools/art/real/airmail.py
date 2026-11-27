"""(step 5) AIRMAIL, rebuilt on a real body: a Velai sky courier (DESIGN.md section 4). Slender, long-coated, always
hovering: a midnight-blue courier's coat, a steel chest plate with the courier's seal (a folded letter: a rectangle with
a flap line, never a diamond), a bandolier of message tubes, an engraved crest-helm, a sail-mantle from wrist to hip that
spreads like a wing, two tall curved mast sails rising behind the head (on the rig's tail joint), streamers from the hem.
A long calm face, narrow pale-green eyes (channel 3), sail edges (channel 1), the seal (channel 2 spark)."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
from brawn import box, bronze_mat
from onetwo import blade

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='airmail', years=35,
              macro=dict(gender=0.7, muscle=0.5, weight=0.05, proportions=1.0, height=1.0, race=(0.4, 0.2, 0.4)),
              targets=[('head/head-scale-vert-incr.target', 0.8), ('head/head-scale-horiz-decr.target', 0.6), ('head/head-oval.target', 0.6),
                       ('cheek/l-cheek-bones-incr.target', 1.0), ('cheek/r-cheek-bones-incr.target', 1.0),
                       ('cheek/l-cheek-volume-decr.target', 0.8), ('cheek/r-cheek-volume-decr.target', 0.8),
                       ('eyes/l-eye-eyefold-angle-up.target', 0.8), ('eyes/r-eye-eyefold-angle-up.target', 0.8),
                       ('eyes/l-eye-height2-decr.target', 0.6), ('eyes/r-eye-height2-decr.target', 0.6),
                       ('nose/nose-scale-horiz-decr.target', 0.6), ('mouth/mouth-lowerlip-volume-decr.target', 0.6), ('mouth/mouth-upperlip-volume-decr.target', 0.6)],
              head=0.95, curl=0.35, chest_w=(1.0, 0.95))


def sail_mat(name):
    """a thin sail membrane: dark blue, ribbed, its edge lit on channel 1 (set by the 'edge' vertex attribute)"""
    n = mats.N(name)
    o = n.vec('Object')
    rib = n.wave(n.mapping(o, (1, 1, 1)), 30.0, 'BANDS', 'Y', 1.0)
    nz = n.noise(o, 10.0, 4.0, 0.5)
    e = n.attr('edge', 'Fac')
    col = n.mix(n.m('MULTIPLY', rib, 0.25), '#242c40', '#384460')
    col = n.mix(e, col, '#4a7a68')
    cc = n.node('ShaderNodeCombineColor')
    cc.inputs[1].default_value = 0.0; cc.inputs[2].default_value = 0.0
    n.link(n.m('MULTIPLY', e, 1.0), cc.inputs[0])
    return n.finish(col, 0.55, 0.0, n.m('ADD', n.m('MULTIPLY', rib, 0.3), n.m('MULTIPLY', nz, 0.2)), bump=0.2, bdist=0.002, glow=cc.outputs[0])


def sheet(name, grid, W, nms, mat, edge_fn=None, thick=0.004):
    """a quad sheet from a grid of points (rows x cols x 3) with weights (rows x cols x n), solidified"""
    R_, C_ = grid.shape[:2]
    V = grid.reshape(-1, 3); F = []
    for i in range(R_ - 1):
        for k in range(C_ - 1):
            a = i * C_ + k; F.append([a, a + 1, a + C_ + 1, a + C_])
    o = parts.mesh_np(name, V, F, W.reshape(len(V), -1), nms)
    if edge_fn is not None:
        e = np.array([edge_fn(i // C_, i % C_) for i in range(len(V))], np.float32)
        at = o.data.color_attributes.new('edge', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.repeat(e[:, None], 4, 1).ravel())
    o = parts.solidify(o, thick, offset=0.0, even=False)
    o.data.materials.append(mat)
    return o


def drape_skirt(S, names, J, top_y, hem_y, span, P, mat, nm='skirt', nr=14, per=10, flare=0.12, clear=0.03, fold=0.045,
                nfold=13.0, seed=0, thick=0.004, back=True):
    """(step 5b) a long coat skirt that hangs like cloth: P panels round the body from the waist (top_y) to the hem, each a
    sheet that falls straight down from the widest part of the hips and buttocks above it (a drape: per angle, the radius
    is the largest body section above, plus clearance), flaring a little, with folds that deepen toward the hem and a
    slightly uneven hem. Panels overlap at the waist and are free below, so they part like coat tails when the legs move.
    Each panel gets a view-only bone chain skirt<k>a (hips) -> skirt<k>b -> skirt<k>c at its centre line; the game rig's
    18 joints are untouched and src/view/skin.ts swings the chains at runtime (spring, inertia, legs as capsules).
    span: angles covered, measured from the back centre (0) round to the front (+-pi); the gap at the front stays open.
    Returns (objects, extra bones {name: (parent, head, tail)}, names + bone names)."""
    rng = np.random.default_rng(seed)
    legish = sum(S.W[:, names.index(j)] for j in ('hips', 'spine', 'thighL', 'thighR', 'shinL', 'shinR'))
    BV = S.V[legish > 0.6]
    zc = BV[np.abs(BV[:, 1] - top_y) < 0.03][:, 2].mean()
    NB = 72
    def section(y):
        """per angle bin: the body's largest radius in a slab at y (0 where empty)"""
        sl = BV[np.abs(BV[:, 1] - y) < 0.025]
        r = np.zeros(NB)
        if not len(sl): return r
        q = np.arctan2(sl[:, 0], -(sl[:, 2] - zc))  # 0 = back centre, +pi/2 = the character's left
        b = ((q + math.pi) / (2 * math.pi) * NB).astype(int) % NB
        np.maximum.at(r, b, np.hypot(sl[:, 0], sl[:, 2] - zc))
        return r
    ys = np.linspace(top_y, hem_y, nr)
    drape = np.zeros((nr, NB)); run = np.zeros(NB)
    for i, y in enumerate(ys):
        run = np.maximum(run, section(y))
        # smooth round the ring so the cloth bridges the gap between the legs
        sm = run.copy()
        for _ in range(6): sm = np.maximum(sm, (np.roll(sm, 1) + np.roll(sm, -1)) / 2 * 0.985)
        drape[i] = sm
    def rad(q, i):
        f = ((q + math.pi) / (2 * math.pi) * NB) % NB; k0 = int(f) % NB; k1 = (k0 + 1) % NB; u = f - int(f)
        return drape[i, k0] * (1 - u) + drape[i, k1] * u
    ph1, ph2 = rng.uniform(0, 6.3, 2)
    def surf(q, i, folds=True, lift=0.0):
        t = i / (nr - 1)
        r = rad(q, i) + clear + lift
        r *= 1 + flare * t ** 1.2
        if folds:
            fo = fold * t ** 0.9 * (0.6 * math.sin(q * nfold + ph1) + 0.4 * math.sin(q * nfold * 1.9 + ph2 + t * 1.5))
            r += max(fo, -0.5 * clear)
        y = ys[i] - (0.012 * math.sin(q * 5.0 + ph2) * t ** 2 if folds else 0.0)
        return np.array([math.sin(q) * r, y, zc - math.cos(q) * r])
    q0, q1 = span
    edges = np.linspace(q0, q1, P + 1)
    ov = (q1 - q0) / P * 0.12
    extra = {}
    bn = [f'{nm}{k}{c}' for k in range(P) for c in 'abc']
    nm2 = names + bn
    objs = []
    for k in range(P):
        qa, qb = edges[k] - (ov if k > 0 else 0), edges[k + 1] + (ov if k < P - 1 else 0)
        lift = 0.005 * (k % 2)
        qc = (edges[k] + edges[k + 1]) / 2
        # the chain at the panel's centre line (no folds), at the waist, half way and the hem
        pa, pb, pc = surf(qc, 0, False, lift), surf(qc, (nr - 1) // 2, False, lift), surf(qc, nr - 1, False, lift)
        extra[f'{nm}{k}a'] = ('hips', pa.tolist(), pb.tolist())
        extra[f'{nm}{k}b'] = (f'{nm}{k}a', pb.tolist(), pc.tolist())
        extra[f'{nm}{k}c'] = (f'{nm}{k}b', pc.tolist(), (pc + np.array([0, -0.06, 0])).tolist())
        tb = ((nr - 1) // 2) / (nr - 1)
        grid = np.zeros((nr, per, 3)); Wg = np.zeros((nr, per, len(nm2)))
        for i in range(nr):
            t = i / (nr - 1)
            # the side edges taper in a little toward the hem (tails part)
            sh = 0.18 * t * (qb - qa) / 2
            for c in range(per):
                u = c / (per - 1)
                q = qa + sh + (qb - qa - 2 * sh) * u
                grid[i, c] = surf(q, i, True, lift)
                # weights: hips at the waist band, then bone a, then b (a smooth hand-over)
                ia, ib, ih = nm2.index(f'{nm}{k}a'), nm2.index(f'{nm}{k}b'), nm2.index('hips')
                if t < 0.12: Wg[i, c, ih] = 1 - t / 0.12; Wg[i, c, ia] = t / 0.12
                elif t < tb - 0.12: Wg[i, c, ia] = 1
                elif t < tb + 0.18: v = (t - tb + 0.12) / 0.3; Wg[i, c, ia] = 1 - v; Wg[i, c, ib] = v
                else: Wg[i, c, ib] = 1
        objs.append(sheet(f'{nm}{k}', grid, Wg, nm2, mat, thick=thick))
    return objs, extra, nm2


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0); eye_y = (eyeL[1] + eyeR[1]) / 2
    w = S.w; C = S.C
    hc = np.array([0, eye_y, (eyeL[2] + eyeR[2]) / 2 - 0.08])
    objs = []
    def add(V, F, wts, mat, nm):
        Wv = np.zeros((len(V), len(names)))
        for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, names); o.data.materials.append(mat); objs.append(o); return o
    m_skin = mats.alien_skin('skin_a', '#66717c', '#97a3ae', vein_ch=0, rough=0.45, scale=1.3)
    m_coat = mats.cloth('coat_a', '#2c3752', weave=380.0, rough=0.78, worn='#46526e')
    ob = S.obj('air_body', mhuv=True)
    for m in (m_skin, m_coat): ob.data.materials.append(m)
    skin = (w('head') > 0.5) | (w('neck') > 0.5)
    for s in 'LR': skin |= w('hand' + s) > 0.5
    ob.data.polygons.foreach_set('material_index', np.where(skin, 0, 1).astype(np.int32)); objs.append(ob)
    # the long coat: a shell from the shoulders, its skirt hanging to the shins in panels (hovering: legs mostly hidden)
    coat = (w('chest', 'spine', 'armL', 'armR', 'hips') > 0.5) & ~(w('neck') > 0.3)
    for s in 'LR':
        coat |= (w('fore' + s) > 0.5) & (((C - J['fore' + s]) @ (J['hand' + s] - J['fore' + s])) / np.sum((J['hand' + s] - J['fore' + s]) ** 2) < 0.8)
    coat &= ~((np.abs(C[:, 0]) < 0.02) & (C[:, 2] > 0) & (C[:, 1] < J['chest'][1]))
    P = S.sub(coat, 0.016); co = P.obj('coat', uv=False)
    co = parts.solidify(co, 0.004, offset=1.0); co.data.materials.append(m_coat); objs.append(co)
    # (step 5b) the long coat skirt: eight hanging panels with folds, each on its own swinging bone chain (skin.ts)
    hy = J['hips'][1]
    shin = J['shinL'][1] - 0.15
    sk, extra, nm2 = drape_skirt(S, names, J, hy + 0.03, shin, (-math.pi * 0.93, math.pi * 0.93), 8, m_coat, nr=14, per=10,
                                 flare=0.1, clear=0.028, fold=0.04, nfold=14.0, seed=3)
    objs += sk
    build.extra = extra
    # the steel chest plate with the courier's seal
    m_steel = mats.metal('steel_a', '#7a828b', rough=0.62, scratch=0.25, edge='#b4bcc4')
    pm = (w('chest') > 0.5) & (C[:, 2] > 0.03) & (C[:, 1] > J['chest'][1] + 0.06) & (C[:, 1] < J['neck'][1] - 0.02) & (np.abs(C[:, 0]) < 0.14)
    P = S.sub(pm, 0.03)
    # flatten the pectoral bulges into two planes meeting at a centre ridge (a round chest catches one bright blob)
    wedge = P.V[:, 2].max() - 0.012 - np.abs(P.V[:, 0]) * 0.3
    P.V[:, 2] = np.maximum(P.V[:, 2], wedge * 0.75 + P.V[:, 2] * 0.25)
    po = P.obj('plate', uv=False)
    po = parts.solidify(po, 0.01, offset=1.0, bevel=0.003, even=False); po.data.materials.append(m_steel); objs.append(po)
    # (the courier's seal is left to a later pass: as geometry it read as an e-mail icon)
    # the crest-helm: a steel cap over the skull swept into a crest at the back
    hm = (w('head') > 0.6) & (C[:, 1] > eye_y + 0.035) & ~((C[:, 2] > hc[2] + 0.06) & (C[:, 1] < eye_y + 0.06))
    P = S.sub(hm, 0.012); ho = P.obj('helm', uv=False)
    ho = parts.solidify(ho, 0.008, offset=1.0, bevel=0.002, even=False); ho.data.materials.append(bronze_mat()); objs.append(ho)
    V, F = blade(np.array([0, eye_y + 0.1, hc[2] + 0.06]), np.array([0, 0.45, -1.0]), 0.26, 0.06, 0.008)
    add(V, F, {'head': 1}, m_steel, 'crest')
    # message tubes on a bandolier
    m_lea = mats.leather('lea_a', '#3d3028', rough=0.55, hi='#5c4a3c')
    m_tube = mats.metal('tube_a', '#8a6c40', rough=0.45, edge='#c8a868')
    p0 = J['armR'] + np.array([0.04, 0.05, 0.0]); p1 = J['hips'] + np.array([0.15, 0.05, 0.0])
    bp = []
    for i in range(16):
        t = i / 15; p = p0 + (p1 - p0) * t
        ring = S.V[(np.abs(S.V[:, 1] - p[1]) < 0.025) & (np.abs(S.V[:, 0] - p[0]) < 0.04)]
        bp.append(np.array([p[0], p[1], (ring[:, 2].max() if len(ring) else 0.12) + 0.03]))
    V, F = parts.tube('band', bp, [0.02] * 16, 4, True, flat=0.3); add(V, F, {'chest': 1}, m_lea, 'band')
    for k in range(4):
        p = bp[3 + k * 3] + np.array([0, 0, 0.018])
        V, F = parts.lathe([(0.0005, -0.06), (0.014, -0.058), (0.015, 0.05), (0.017, 0.055), (0.017, 0.062), (0.0005, 0.062)], 10)
        add(V @ parts.look_R([0.35, 1, 0]).T + p, F, {'chest': 1}, m_tube, 'mtube')
    # eyes: narrow, pale green (channel 3)
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, EW, names)
    ne = mats.N('eyes_a')
    etex = ne.image(f'{SYS}/eyes/materials/green_eye.png'); ea = ne.image(f'{SYS}/eyes/materials/green_eye.png', out='Alpha')
    hsv = ne.node('ShaderNodeSeparateColor', mode='HSV'); ne.link(etex, hsv.inputs[0]); iris = ne.ramp(hsv.outputs[1], 0.18, 0.4)
    cc = ne.node('ShaderNodeCombineColor')
    for i in range(3): cc.inputs[i].default_value = 0.0
    ne.link(ne.m('ADD', iris, 0.1), cc.inputs[2])
    eo.data.materials.append(ne.finish(ne.mix(iris, '#c8cfd4', '#a8ffcf'), 0.08, 0.0, None, glow=cc.outputs[0], alpha=ea)); objs.append(eo)
    # the sail-mantle: from each wrist to the hip, along the arm (spreads when the arm opens)
    m_sail = sail_mat('sail_a')
    for s, sx in (('L', 1), ('R', -1)):
        a, f, h = J['arm' + s], J['fore' + s], J['hand' + s]
        nr, nc = 8, 6
        grid = np.zeros((nr, nc, 3)); Wg = np.zeros((nr, nc, len(names)))
        for i in range(nr):
            t = i / (nr - 1)
            pa = a + (h - a) * t + np.array([0, 0, -0.04])           # along the arm, behind it
            ph = J['hips'] + np.array([sx * 0.2, -0.05 + 0.25 * t, -0.05])  # down the body side
            for k in range(nc):
                u = k / (nc - 1)
                grid[i, k] = pa * (1 - u) + ph * u + np.array([0, 0, -0.03 * math.sin(u * math.pi)])
                arm_w = (1 - u)
                if t < 0.5: Wg[i, k, names.index('arm' + s)] = arm_w * (1 - t * 2) ; Wg[i, k, names.index('fore' + s)] = arm_w * t * 2
                else: Wg[i, k, names.index('fore' + s)] = arm_w * (2 - t * 2); Wg[i, k, names.index('hand' + s)] = arm_w * (t * 2 - 1)
                Wg[i, k, names.index('spine')] = u * 0.6; Wg[i, k, names.index('hips')] = u * 0.4
        objs.append(sheet('mantle' + s, grid, Wg, names, m_sail, edge_fn=lambda i, k: 1.0 if k == 0 or i == nr - 1 else 0.0, thick=0.003))
    # two tall curved mast sails rising behind the head (the kite), on the tail joint
    tl = J['tail']
    for sx in (1, -1):
        nr, nc = 12, 5
        grid = np.zeros((nr, nc, 3)); Wg = np.zeros((nr, nc, len(names)))
        for i in range(nr):
            t = i / (nr - 1)
            spine_p = tl + np.array([sx * (0.06 + 0.22 * t), 0.05 + 0.75 * t - 0.15 * t * t, -0.05 - 0.12 * t])
            wd = 0.2 * math.sin(math.pi * min(1, t * 1.15)) + 0.01
            for k in range(nc):
                u = k / (nc - 1)
                grid[i, k] = spine_p + np.array([sx * wd * u * 0.6, -wd * u * 0.3, -wd * u])
                Wg[i, k, names.index('tail')] = 1
        objs.append(sheet('mast' + ('L' if sx > 0 else 'R'), grid, Wg, names, m_sail, edge_fn=lambda i, k: 1.0 if k == nc - 1 else 0.0, thick=0.004))
        pts = [tl + np.array([sx * (0.06 + 0.22 * t), 0.05 + 0.75 * t - 0.15 * t * t, -0.05 - 0.12 * t]) for t in np.linspace(0, 1, 12)]
        V, F = parts.tube('mast', pts, list(np.linspace(0.014, 0.004, 12)), 6, True)
        add(V, F, {'tail': 1}, m_steel, 'mast')
    # streamers from the hem: one at the centre of every other panel, carried by that panel's lower bone
    m_str = mats.cloth('streamer_a', '#36425e', weave=700.0, rough=0.7, worn='#55648a')
    for k in range(0, 8, 2):
        top = np.array(extra[f'skirt{k}c'][1]); mid = np.array(extra[f'skirt{k}b'][1])
        sd = np.array([top[2], 0, -top[0]]); sd /= np.linalg.norm(sd) + 1e-9
        nr_, nc_ = 8, 2
        grid = np.zeros((nr_, nc_, 3)); Wg = np.zeros((nr_, nc_, len(nm2)))
        for i in range(nr_):
            t = i / (nr_ - 1)
            for c_ in range(nc_):
                grid[i, c_] = top + np.array([0.0, -0.01 - 0.3 * t, 0.0]) + sd * (c_ - 0.5) * 0.035
                Wg[i, c_, nm2.index(f'skirt{k}b')] = 1
        objs.append(sheet('streamer', grid, Wg, nm2, m_str, thick=0.002))
    return objs, nm2
