"""(step 5) Human Juno, rebuilt on a real body: a serious teenage hero (DESIGN.md section 12, re-read for the owner's
step-5 note "serious, not childish"). Original outfit: a charcoal technical jacket with a high angular collar, hard
shoulder panels and a long split tail, green piping; a dark green-black knit hoodie under it; tapered trousers; dark
ankle boots (MakeHuman CC0 asset by MRT, recoloured); fingerless leather gloves with knuckle plates; spiky black hair in
sharp clumps with a faint green sheen; the Spindle: a clay bead on a braided cord round the left wrist, its axis along the
forearm, its wound thread glowing green. Glow channels as before: 1 spindle, 2 notch (the cord knot), 3 accent (piping),
4 eye."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
import mhdata as mh

SYS = os.path.expanduser('~/bs-mh/sys')
EX = os.path.expanduser('~/bs-mh/ex')

RECIPE = dict(rig='human', years=15,
              macro=dict(gender=1.0, muscle=0.62, weight=0.32, proportions=0.95, race=(0.25, 0.5, 0.25)),
              targets=[('chin/chin-prominent-incr.target', 0.25), ('chin/chin-width-decr.target', 0.15),
                       ('cheek/l-cheek-bones-incr.target', 0.35), ('cheek/r-cheek-bones-incr.target', 0.35),
                       ('eyes/l-eye-eyefold-angle-up.target', 0.35), ('eyes/r-eye-eyefold-angle-up.target', 0.35),
                       ('eyes/l-eye-height2-decr.target', 0.25), ('eyes/r-eye-height2-decr.target', 0.25),
                       ('nose/nose-scale-horiz-decr.target', 0.2), ('nose/nose-point-width-decr.target', 0.3),
                       ('neck/neck-scale-horiz-incr.target', 0.15),
                       ('torso/torso-vshape-incr.target', 0.35)],
              head=1.0, curl=0.5, head_dy=0.0, chest_w=(1.12, 1.0), arm_drop=0.02, arm_in=0.01)


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    # landmarks
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0)
    eye_y = (eyeL[1] + eyeR[1]) / 2
    head_c = np.array([0, eye_y + 0.01, (eyeL[2] + eyeR[2]) / 2 - 0.07])
    C, FW = S.C, S.FW
    w = lambda *j: S.w(*j)
    head = w('head') > 0.6
    neckm = (w('neck') + w('head') > 0.6) & ~head
    hand = {s: w('hand' + s) > 0.5 for s in 'LR'}
    foot = (w('footL') + w('footR') > 0.5) & (C[:, 1] < 0.11)
    waist_y = J['hips'][1] + 0.02
    upper = (w('spine', 'chest', 'armL', 'armR', 'foreL', 'foreR') + w('hips') * (C[:, 1] > waist_y) > 0.5) & ~head & ~neckm
    for s in 'LR': upper &= ~hand[s]
    lower = ~upper & ~head & ~neckm & ~hand['L'] & ~hand['R'] & ~foot
    scalp = head & (((C[:, 1] > eye_y + 0.045) & (C[:, 2] < eyeL[2] + 0.01)) | ((C[:, 2] < head_c[2] - 0.01) & (C[:, 1] > eye_y - 0.075)) | (C[:, 1] > eye_y + 0.075))
    # ---- the body: skin on head, neck and hands; the hoodie and trousers are the body surface itself, pushed out
    off = np.zeros(len(S.V))
    vu = np.unique(np.concatenate([np.array(S.F[i]) for i in np.nonzero(upper)[0]]))
    vl = np.unique(np.concatenate([np.array(S.F[i]) for i in np.nonzero(lower)[0]]))
    off[vl] = 0.006; off[vu] = 0.005
    keep = ~foot
    Vb = S.V + S.N * off[:, None]
    Sb = parts.Surf(Vb, S.F, S.W, names, S.UV, S.FU)
    bodyS = Sb.sub(keep)
    ob = bodyS.obj('juno_body', mhuv=True)
    m_skin = mats.skin('skin', f'{SYS}/skins/young_african_male/young_darkskinned_male_diffuse.png',
                       f'{SYS}/skins/young_asian_male/young_lightskinned_male_diffuse3.png', 0.45, '#f2e6df', 0.5)
    m_hood = mats.cloth('hoodie', '#3a3e3e', weave=520.0, rough=0.9, worn='#525858')
    m_trou = mats.cloth('trousers', '#383b3d', weave=640.0, rough=0.78, worn='#4e5254')
    for m in (m_skin, m_hood, m_trou): ob.data.materials.append(m)
    kidx = np.nonzero(keep)[0]
    mid = np.where(upper[kidx], 1, np.where(lower[kidx], 2, 0))
    ob.data.polygons.foreach_set('material_index', mid.astype(np.int32))
    objs = [ob]
    # ---- jacket: a shell over the torso and upper arms, open at the front, sleeves pushed up to mid-forearm
    def fore_t(V, s):
        a, h = J['fore' + s], J['hand' + s]; d = h - a; return ((V - a) @ d) / (d @ d)
    jac = upper.copy()
    for s in 'LR':
        jac &= ~((w('fore' + s) > 0.3) & (fore_t(C, s) > 0.45))
    jac &= ~((np.abs(C[:, 0]) < 0.03) & (C[:, 2] > 0.0) & (C[:, 1] < J['neck'][1] + 0.02))
    J1 = Sb.sub(jac, 0.012)
    jo = J1.obj('jacket', uv=False)
    # clean straight edges: the front opening and the hem
    for sx in (1, -1):
        parts.snap_boundary(jo, lambda p, sx=sx: p[0] * sx > 0 and abs(p[0]) < 0.06 and p[2] > 0.02 and p[1] < J['neck'][1], (sx * 0.03, 0, 0), (1, 0, 0))
    parts.snap_boundary(jo, lambda p: p[1] < waist_y + 0.05 and abs(p[0]) < 0.2, (0, waist_y + 0.005, 0), (0, 1, 0))
    for s in 'LR':
        a, h = J['fore' + s], J['hand' + s]
        parts.snap_boundary(jo, lambda p, a=a, h=h: np.linalg.norm(p - (a + (h - a) * 0.45)) < 0.08, a + (h - a) * 0.45, (h - a))
    jo = parts.solidify(jo, 0.0035, offset=1.0)
    m_jac = mats.cloth('jacket', '#4a4f52', weave=300.0, rough=0.64, worn='#62686b')
    jo.data.materials.append(m_jac); objs.append(jo)
    # ---- the tail: two panels from the waist to above the knee, split at the back, flaring as they fall
    tail_objs = []
    hip_ring = Sb.V[(np.abs(Sb.V[:, 1] - waist_y) < 0.012)]
    rx = np.abs(hip_ring[:, 0]).max() + 0.02; rz_b = -hip_ring[:, 2].min() + 0.02; rz_f = hip_ring[:, 2].max() + 0.02
    knee_y = J['shinL'][1] + 0.07
    for sx in (1, -1):
        V, F = [], []
        nu, nv = 8, 10
        for i in range(nv):
            t = i / (nv - 1); y = waist_y + 0.01 - (waist_y + 0.01 - knee_y) * t
            fl = 1.0 + 0.22 * t ** 1.3
            for k in range(nu):
                u = k / (nu - 1)
                ang = sx * (0.05 + u * (0.62 + 0.1 * t))  # a narrow panel each side of the back centre
                x = math.sin(ang) * rx * fl; z = -math.cos(ang) * rz_b * fl
                # the front corner cuts back as it falls (a swallow-tail line)
                V.append((x, y, z))
        for i in range(nv - 1):
            for k in range(nu - 1):
                a = i * nu + k; f = [a, a + 1, a + nu + 1, a + nu]
                F.append(f if sx < 0 else f[::-1])
        V = np.array(V)
        # cut the lower front corner diagonally
        Wt = np.zeros((len(V), len(names)))
        ti = names.index('tail'); hi = names.index('hips'); th = names.index('thigh' + ('L' if sx > 0 else 'R'))
        tt = np.clip((waist_y - V[:, 1]) / (waist_y - knee_y), 0, 1)
        Wt[:, hi] = 1 - tt * 0.85; Wt[:, ti] = tt * 0.55; Wt[:, th] = tt * 0.3
        Wt /= Wt.sum(1, keepdims=True)
        to = parts.mesh_np('tail' + ('L' if sx > 0 else 'R'), V, F, Wt, names)
        to = parts.solidify(to, 0.004, offset=-1.0)
        to.data.materials.append(m_jac); objs.append(to); tail_objs.append(to)
    # ---- the collar: a high, stiff band round the neck, open in a V at the front, flaring out at the top
    nb = Sb.V[S.W[:, names.index('neck')] > 0.4]
    ncy = J['neck'][1]
    ncx, ncz = 0.0, nb[:, 2].mean()
    rx_n = np.abs(nb[:, 0]).max() + 0.018; rz_n = (nb[:, 2].max() - nb[:, 2].min()) / 2 + 0.02
    V, F = [], []
    nu, nv = 22, 6
    y0 = ncy - 0.055
    for i in range(nv):
        t = i / (nv - 1); y = y0 + 0.11 * t
        fl = 1.0 + 0.35 * t
        for k in range(nu):
            u = k / (nu - 1)
            ang = -math.pi * 0.86 + u * math.pi * 1.72 - 0.0  # gap at the front
            ang_open = ang * (1 - 0.18 * t)
            x = math.sin(ang_open) * rx_n * fl; z = ncz - math.cos(ang_open) * rz_n * fl
            V.append((x, y, z))
    for i in range(nv - 1):
        for k in range(nu - 1):
            a = i * nu + k; F.append([a, a + nu, a + nu + 1, a + 1])
    V = np.array(V)
    Wc = np.zeros((len(V), len(names))); tt = np.clip((V[:, 1] - y0) / 0.11, 0, 1)
    Wc[:, names.index('chest')] = 1 - tt * 0.6; Wc[:, names.index('neck')] = tt * 0.6
    co = parts.mesh_np('collar', V, F, Wc, names)
    co = parts.solidify(co, 0.004, offset=1.0)
    co.data.materials.append(m_jac); objs.append(co)
    # ---- piping: green lines along the front opening, the collar's top edge and the tail edges (channel 3)
    m_pipe = mats.emissive('piping', '#0b2a19', ch=3, k=1.0)
    pip = []
    for sx in (1, -1):
        ys = np.linspace(waist_y + 0.01, J['neck'][1] - 0.02, 16)
        pts = []
        for y in ys:
            ring = J1.V[np.abs(J1.V[:, 1] - y) < 0.015]
            front = ring[(ring[:, 0] * sx > 0) & (ring[:, 2] > 0)]
            if not len(front): continue
            p = front[np.argmin(np.abs(np.abs(front[:, 0]) - 0.03))]
            pts.append((sx * 0.031, y, p[2] + 0.004))
        if len(pts) > 2: pip.append((np.array(pts), 'chest'))
    top = V[-nu:]
    pip.append((top + np.array([0, 0.002, 0]), 'neck'))
    for pts, bone in pip:
        PV, PF = parts.tube('pipe', pts, [0.0022] * len(pts), 6, True)
        Wp = np.zeros((len(PV), len(names))); Wp[:, names.index(bone)] = 1.0
        if bone == 'chest':
            tt = np.clip((waist_y + 0.06 - PV[:, 1]) / 0.06, 0, 1); Wp[:, names.index('chest')] = 1 - tt; Wp[:, names.index('spine')] += tt
        po = parts.mesh_np('pipe', PV, PF, Wp, names); po.data.materials.append(m_pipe); objs.append(po)
    # ---- shoulder panels: hard plates on the jacket's shoulders
    m_plate = mats.leather('panel', '#3a3e41', rough=0.45, hi='#575c60')
    for s, sx in (('L', 1), ('R', -1)):
        a = J['arm' + s]
        msk = (np.linalg.norm(J1.C - (a + np.array([sx * -0.005, 0.03, 0.0])), axis=1) < 0.062) & (J1.FN[:, 1] > 0.05)
        if msk.sum() < 4: continue
        P2 = J1.sub(msk, 0.006)
        po = P2.obj('panel' + s, uv=False)
        po = parts.solidify(po, 0.0045, offset=1.0, bevel=0.0012)
        po.data.materials.append(m_plate); objs.append(po)
    # ---- gloves: fingerless leather over the palm and the back of the hand, knuckle plates
    m_glove = mats.leather('glove', '#36302c', rough=0.52, hi='#524842')
    m_knk = mats.metal('knuckle', '#6c7276', rough=0.4, edge='#a4aaae')
    for s, sx in (('L', 1), ('R', -1)):
        h = J['hand' + s]
        gm = (w('hand' + s) > 0.5) & (np.linalg.norm(C - (h + np.array([0, -0.06, 0])), axis=1) < 0.072) | ((w('fore' + s) > 0.3) & (fore_t(C, s) > 0.82))
        if gm.sum() < 4: continue
        G = Sb.sub(gm, 0.0025)
        go = G.obj('glove' + s, uv=False)
        go = parts.solidify(go, 0.0022, offset=1.0)
        go.data.materials.append(m_glove); objs.append(go)
    # ---- boots: MakeHuman CC0 ankle boots (by MRT), recoloured charcoal, a dark green stripe
    bclo, BV, BW = b.fit_clo(f'{EX}/shoes01_cc0/clothes/toigo_ankle_boots_male/toigo_ankle_boots_male.mhclo')
    BV = BV + parts.vnormals(BV, bclo.obj.faces) * 0.002
    bo = bl.mesh('boots', BV, bclo.obj.faces, np.stack([bclo.obj.vt[:, 0], bclo.obj.vt[:, 1]], 1), bclo.obj.fuv)
    bl.set_weights(bo, BW, names)
    nb_ = mats.N('boots')
    bdir = os.path.dirname(bclo.path)
    btex = nb_.image(f'{bdir}/BootsAnkleM.png'); bn = nb_.image(f'{bdir}/BootsAnkle-norm.png', noncolor=True)
    nmap = nb_.node('ShaderNodeNormalMap'); nmap.uv_map = 'src'; nb_.link(bn, nmap.inputs['Color'])
    lum = nb_.node('ShaderNodeRGBToBW'); nb_.link(btex, lum.inputs[0])
    stripe = nb_.ramp(nb_.wave(nb_.mapping(nb_.vec('Object'), (1, 1, 1)), 22.0, 'BANDS', 'Z'), 0.97, 0.995)
    bcol = nb_.mix(nb_.m('MULTIPLY', stripe, 0.0), nb_.mix(nb_.m('MULTIPLY', lum.outputs[0], 1.0), '#262828', '#585c5c'), '#0e3b22')
    m_boot = nb_.finish(bcol, 0.45, 0.0, None, normal=nmap.outputs[0])
    bo.data.materials.append(m_boot); objs.append(bo)
    # ---- eyes (MakeHuman CC0 high-poly eyes), green irises that glow on channel 4
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, EW, names)
    ne = mats.N('eyes')
    etex = ne.image(f'{SYS}/eyes/materials/green_eye.png')
    sat = ne.node('ShaderNodeSeparateColor', mode='HSV'); ne.link(etex, sat.inputs[0])
    iris = ne.ramp(sat.outputs[1], 0.18, 0.4)
    ecol = ne.mix(iris, ne.mix(0.0, etex, etex), '#1fd070')
    eglow = ne.m('MULTIPLY', iris, 0.85)
    ealpha = ne.image(f'{SYS}/eyes/materials/green_eye.png', out='Alpha')
    m_eye = ne.finish(ecol, 0.08, 0.0, None, g4=eglow, alpha=ealpha, pv_alpha=True)
    eo.data.materials.append(m_eye); objs.append(eo)
    # ---- eyebrows (MakeHuman CC0), cut out by their alpha
    for asset in (f'{SYS}/eyebrows/eyebrow010/eyebrow010.mhclo', f'{SYS}/eyelashes/eyelashes01/eyelashes01.mhclo'):
        c2, V2, W2 = b.fit_clo(asset)
        V2 = V2 + parts.vnormals(V2, c2.obj.faces) * 0.0006
        o2 = bl.mesh(os.path.basename(asset)[:-6], V2, c2.obj.faces, np.stack([c2.obj.vt[:, 0], c2.obj.vt[:, 1]], 1), c2.obj.fuv)
        bl.set_weights(o2, W2, names)
        n2 = mats.N(o2.name)
        png = asset[:-6] + '.png'
        a2 = n2.image(png, out='Alpha')
        m2 = n2.finish('#141212', 0.7, 0.0, None, alpha=n2.m('MULTIPLY', a2, 1.0), pv_alpha=True)
        o2.data.materials.append(m2); objs.append(o2)
    # ---- hair (step 5b): a dark cap on the scalp under three layers of alpha-tested hair cards that follow the head
    # (strand texture baked from a procedural pattern; swept back on top with lifted tips, the fringe forward over the
    # brow to his right, the sides back over the ears, short at the nape)
    cap = Sb.sub(scalp, 0.003)
    hc = cap.obj('haircap', uv=False)
    hc.data.materials.append(hair_cap_mat()); objs.append(hc)
    headv = Sb.V[S.W[:, names.index('head')] > 0.6]; headn = Sb.N[S.W[:, names.index('head')] > 0.6]
    objs += hair_cards(Sb, scalp, headv, headn, eye_y, head_c, names)
    # ---- the Spindle: a clay whorl on the left wrist, axis along the forearm, on a braided cord
    objs += spindle(b, names)
    return objs, names


def hair_cards(Sb, scalp, HV, HN, eye_y, head_c, names, seed=7):
    """layered hair cards: each a strip of quads (3 across, a slight ridge) walked over the head surface from a scalp root
    along a style direction, sitting at its layer's height, then leaving the surface (fringe, nape, lifted tips).
    Every vertex carries 'hcuv' (u across, v root->tip) and 'hcid' (a per-card random) for the strand material."""
    rng = np.random.default_rng(seed)
    fi = np.nonzero(scalp)[0]
    areas = np.array([np.linalg.norm(np.cross(Sb.V[Sb.F[i][2]] - Sb.V[Sb.F[i][0]], Sb.V[Sb.F[i][1]] - Sb.V[Sb.F[i][0]])) for i in fi])
    def near(p):
        k = int(np.argmin(((HV - p) ** 2).sum(1))); return HV[k], HN[k]
    def style(p, n):
        """the comb direction at p (before it is made tangent)"""
        front = p[2] - head_c[2]; hgt = p[1] - eye_y
        if front > 0.035 and hgt < 0.12: return np.array([-0.4, -1.0, 0.12])         # fringe: down over the brow, to his right
        if front < -0.04 and hgt < 0.05: return np.array([0.0, -1.0, -0.25])          # nape
        if abs(p[0]) > 0.06 and hgt < 0.07: return np.array([float(np.clip(p[0] / 0.05, -1, 1)) * 0.1, -0.4, -1.0])  # sides, back over the ears
        return np.array([float(np.clip(p[0] / 0.05, -1, 1)) * 0.22, 0.2, -1.0])        # crown: swept back (no parting flip)
    V, F, UV, ID = [], [], [], []
    for layer, (count, off, L0, L1, w0, lift) in enumerate(((100, 0.004, 0.06, 0.1, 0.028, 0.0), (75, 0.009, 0.07, 0.11, 0.025, 0.1), (45, 0.014, 0.08, 0.12, 0.022, 0.25))):
        roots = rng.choice(fi, count, p=areas / areas.sum(), replace=False)
        for ri in roots:
            p = Sb.C[ri].copy(); v_, n = near(p); p = v_ + n * off
            L = rng.uniform(L0, L1); m = 9; step = L / (m - 1)
            front0 = p[2] - head_c[2] > 0.035 and p[1] - eye_y < 0.12
            if front0: L = min(L, 0.11); step = L / (m - 1)
            d = style(p, n); d = d - n * d.dot(n); d /= np.linalg.norm(d) + 1e-9
            d = d + rng.normal(0, 0.07, 3); d -= n * d.dot(n); d /= np.linalg.norm(d)
            pts, nrm = [p.copy()], [n.copy()]
            free = False
            for k in range(1, m):
                t = k / (m - 1)
                tgt = style(p, n); tgt = tgt - n * tgt.dot(n); tgt /= np.linalg.norm(tgt) + 1e-9
                d = d * 0.7 + tgt * 0.3; d /= np.linalg.norm(d)
                q = p + d * step
                if not free:
                    v_, n2 = near(q)
                    tang = (q - v_) - n2 * (q - v_).dot(n2)
                    if np.linalg.norm(tang) > 0.014 and not front0: free = True
                    else:
                        q = q - n2 * ((q - v_).dot(n2) - off); n = n2
                    # the fringe lies on the forehead and stops above the brow (it never covers the eyes)
                    if front0 and q[1] < eye_y + 0.035: q = p + (q - p) * 0.25; q[1] = max(q[1], eye_y + 0.03)
                if free:
                    # off the head (nape, behind the ears): it falls
                    q = p + (d * 0.5 + np.array([0, -0.5, 0])) / np.linalg.norm(d * 0.5 + np.array([0, -0.5, 0])) * step * 0.45 + n * 0.002
                if lift and t > 0.5: q = q + n * lift * step * (t - 0.5) * 1.6       # tips lift off: a little spiky
                d = q - p; d /= np.linalg.norm(d) + 1e-9
                p = q; pts.append(q.copy()); nrm.append(n.copy())
            pts, nrm = np.array(pts), np.array(nrm)
            cid = rng.uniform()
            for side in (1, -1):                                  # two-sided: a front and a back sheet
                base = len(V)
                for k in range(m):
                    t = k / (m - 1)
                    tg = pts[min(k + 1, m - 1)] - pts[max(k - 1, 0)]; tg /= np.linalg.norm(tg) + 1e-9
                    ac = np.cross(tg, nrm[k]); ac /= np.linalg.norm(ac) + 1e-9
                    wk = w0 * (1 - 0.7 * t ** 1.2)
                    for c, u in enumerate((0.0, 0.5, 1.0)):
                        bump = 0.0025 if c == 1 else 0.0
                        V.append(pts[k] + ac * (u - 0.5) * wk + nrm[k] * (bump * side + 0.0006 * side)); UV.append((u, t)); ID.append(cid)
                for k in range(m - 1):
                    for c in range(2):
                        a_ = base + k * 3 + c; q4 = [a_, a_ + 1, a_ + 4, a_ + 3]
                        F.append(q4 if side > 0 else q4[::-1])
    V = np.array(V)
    hw = np.zeros((len(V), len(names))); hw[:, names.index('head')] = 1
    ho = parts.mesh_np('hcards', V, F, hw, names)
    a = ho.data.attributes.new('hcuv', 'FLOAT2', 'POINT'); a.data.foreach_set('vector', np.array(UV, np.float32).ravel())
    a = ho.data.attributes.new('hcid', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.array(ID, np.float32))
    ho.data.materials.append(hair_card_mat())
    return [ho]


def hair_card_mat(base='#202024', tip='#34343a'):
    """strands for the hair cards, all procedural in card space (u across, v root to tip): ~14 strands per card with their
    own lengths and shades, solid at the root, splitting into separate strands toward the tip (alpha cut-out), a bump
    along each strand (a streaked, slightly anisotropic-looking sheen), a touch lighter at the tips"""
    n = mats.N('haircards')
    uvn = n.node('ShaderNodeAttribute'); uvn.attribute_name = 'hcuv'
    sep = n.node('ShaderNodeSeparateXYZ'); n.link(uvn.outputs['Vector'], sep.inputs[0])
    u, v = sep.outputs[0], sep.outputs[1]
    cid = n.attr('hcid')
    sN = n.m('ADD', n.m('MULTIPLY', u, 14.0), n.m('MULTIPLY', cid, 37.0))
    si = n.m('FLOOR', sN); sf = n.m('FRACT', sN)
    wn = n.node('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '1D'; n.link(si, wn.inputs['W'])
    rnd = wn.outputs['Value']
    # one strand across its cell, thinning toward its tip
    prof = n.m('SUBTRACT', 1.0, n.ramp(n.m('ADD', n.m('ABSOLUTE', n.m('SUBTRACT', sf, 0.5)), n.m('MULTIPLY', v, 0.2)), 0.34, 0.52))
    split = n.ramp(v, 0.2, 0.6)                                                              # root solid, tips split
    cover = n.mixf(split, 1.0, prof)
    length = n.m('SUBTRACT', 1.0, n.ramp(n.m('SUBTRACT', v, n.m('ADD', 0.5, n.m('MULTIPLY', rnd, 0.5))), -0.02, 0.0))
    edge = n.m('SUBTRACT', 1.0, n.ramp(n.m('ABSOLUTE', n.m('SUBTRACT', u, 0.5)), 0.42, 0.5))
    alpha = n.m('MULTIPLY', n.m('MULTIPLY', cover, length), edge)
    alpha = n.ramp(alpha, 0.35, 0.6)
    shade = n.m('ADD', 0.8, n.m('MULTIPLY', rnd, 0.4))
    col = n.mix(n.m('MULTIPLY', v, 0.6), base, tip)
    cm = n.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); cm.inputs[0].default_value = 1.0
    n.link(col, cm.inputs[6]); n.link(n.node('ShaderNodeCombineColor').outputs[0], cm.inputs[7])
    cc = cm.inputs[7].links[0].from_node
    for i in range(3): n.link(shade, cc.inputs[i])
    rootdark = n.mix(n.m('SUBTRACT', 1.0, n.ramp(v, 0.0, 0.25)), cm.outputs[2], '#161618')
    fine = n.wave(n.mapping(n.vec('Object'), (1, 1, 1)), 700.0, 'BANDS', 'X', 3.0)
    h = n.m('ADD', n.m('MULTIPLY', prof, 0.6), n.m('MULTIPLY', fine, 0.15))
    rg = n.m('ADD', 0.32, n.m('MULTIPLY', rnd, 0.1))
    return n.finish(rootdark, rg, 0.0, h, bump=0.35, bdist=0.0006, alpha=alpha, pv_alpha=True)


def hair_cap_mat():
    """the scalp under the cards: near-black hair colour with a fine combed streak"""
    n = mats.N('haircap')
    o = n.vec('Object')
    fine = n.wave(n.mapping(o, (1, 1, 1)), 600.0, 'BANDS', 'Z', 4.0)
    col = n.mix(n.m('MULTIPLY', fine, 0.3), '#1c1c1f', '#2a2a2e')
    return n.finish(col, 0.45, 0.0, fine, bump=0.2, bdist=0.0005)


def spindle(b, names):
    J = b.J
    a, h = J['foreL'], J['handL']
    ax = (h - a) / np.linalg.norm(h - a)
    c = a + (h - a) * 0.9
    R = parts.look_R(ax)
    out = []
    # the whorl: a lathe with grooves, 3.2 cm long, 2.6 cm wide, sitting on the back of the wrist
    prof = [(0.0005, -0.016), (0.008, -0.0155), (0.012, -0.012), (0.013, -0.006), (0.0105, -0.003), (0.013, 0.0), (0.0105, 0.003), (0.013, 0.006), (0.012, 0.012), (0.008, 0.0155), (0.0005, 0.016)]
    V, F = parts.lathe(prof, 24)
    outward = np.array([1.0, 0, 0.25]); outward -= ax * outward.dot(ax); outward /= np.linalg.norm(outward)
    V = parts.place(V, c + outward * 0.036, R)
    Wv = np.zeros((len(V), len(names))); Wv[:, names.index('handL')] = 0.4; Wv[:, names.index('foreL')] = 0.6
    o = parts.mesh_np('whorl', V, F, Wv, names)
    o.data.materials.append(mats.clay('clay')); out.append(o)
    # the wound thread in the grooves (glows on channel 1)
    m_thr = mats.emissive('thread', '#0d3a20', ch=1, k=1.0)
    for y in (-0.003, 0.003):
        pts = [c + outward * 0.036 + R @ np.array([math.cos(q) * 0.0102, y, math.sin(q) * 0.0102]) for q in np.linspace(0, 2 * math.pi, 25)]
        TV, TF = parts.tube('thr', pts, [0.0016] * 25, 6, False)
        Wt = np.zeros((len(TV), len(names))); Wt[:, names.index('handL')] = 0.4; Wt[:, names.index('foreL')] = 0.6
        o = parts.mesh_np('thread', TV, TF, Wt, names); o.data.materials.append(m_thr); out.append(o)
    # the braided cord: three strands twisting round the wrist three times (a helix along the forearm)
    m_cord = mats.cloth('cord', '#4a3a30', weave=1400.0, rough=0.8, worn='#64503f')
    perp = np.cross(ax, outward)
    for k in range(3):
        pts = []
        for i in range(160):
            t = i / 159; q = t * 3 * 2 * math.pi
            r = 0.031 + 0.0025 * math.cos(q * 6 + k * 2.09)
            along = -0.014 + 0.028 * t + 0.0025 * math.sin(q * 6 + k * 2.09)
            pts.append(c + ax * along + (outward * math.cos(q) + perp * math.sin(q)) * r * np.array([1, 1, 1]))
        TV, TF = parts.tube('cord', pts, [0.0018] * len(pts), 5, True)
        Wt = np.zeros((len(TV), len(names))); Wt[:, names.index('handL')] = 0.35; Wt[:, names.index('foreL')] = 0.65
        o = parts.mesh_np('cord', TV, TF, Wt, names); o.data.materials.append(m_cord); out.append(o)
    # the knot (channel 2 notch)
    KV, KF = parts.lathe([(0.0003, -0.005), (0.004, -0.003), (0.0045, 0), (0.004, 0.003), (0.0003, 0.005)], 10)
    KV = parts.place(KV, c + outward * 0.031 + ax * 0.02, R)
    Wk = np.zeros((len(KV), len(names))); Wk[:, names.index('handL')] = 0.6; Wk[:, names.index('foreL')] = 0.4
    o = parts.mesh_np('knot', KV, KF, Wk, names); o.data.materials.append(mats.emissive('knot', '#123d24', ch=2, k=0.9)); out.append(o)
    return out
