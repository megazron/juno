"""(step 5) BRAWNSTONE, rebuilt on a real body: Hakka-Ru's thread, a Ttek master mason of living basalt (DESIGN.md
section 4). A giant's anatomy (3.4 m, a heavy man's body pushed to a fortress: huge trapezius and shoulders, a deep
chest, long arms, big stone hands) covered in chiselled basalt blocks; the mortar between the blocks glows green (Spark).
Culture: layered stone pauldrons with arrow-slit windows (channel 1, Spark), heat vents on the pauldron tops (channel 3,
after heavy hits), a bronze circlet and a collar torc, engraved bronze bracers, an iron belt and a mason's tabard with
its house mark (three courses and a plumb line) stitched in green (channel 2). Glowing slit eyes under a heavy brow.
Channels: window 1, door 2 (house mark), chimney 3, seam 4."""
import os, math
import numpy as np
import bpy, bmesh
import bl, body, parts, mats

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='brawn', years=42,
              macro=dict(gender=1.0, muscle=1.0, weight=0.85, proportions=0.2, race=(0.3, 0.4, 0.3)),
              targets=[('torso/torso-vshape-incr.target', 1.0), ('torso/torso-muscle-dorsi-incr.target', 1.0),
                       ('torso/torso-muscle-pectoral-incr.target', 0.8), ('neck/neck-scale-horiz-incr.target', 1.0),
                       ('neck/neck-scale-depth-incr.target', 0.8),
                       ('chin/chin-width-incr.target', 0.8), ('chin/chin-prominent-incr.target', 0.6), ('chin/chin-jaw-drop-incr.target', 0.4),
                       ('forehead/forehead-nubian-incr.target', 0.6), ('forehead/forehead-scale-vert-decr.target', 0.5),
                       ('eyebrows/eyebrows-trans-down.target', 0.6), ('eyebrows/eyebrows-angle-down.target', 0.6),
                       ('nose/nose-scale-horiz-incr.target', 0.5), ('nose/nose-flaring-incr.target', 0.4),
                       ('head/head-square.target', 0.8)],
              head=1.25, curl=0.65, chest_w=(2.05, 1.3), waist_w=(1.7, 1.2), hip_w=(1.55, 1.25), neck_w=2.1, fore_w=1.55, thigh_w=1.45, calf_w=1.5,
              hand=1.75, foot=1.25)


def seeds_on(S, mask, spacing, rng, extra_fn=None):
    """well-spread points on the masked faces (dart throwing over face centroids)"""
    fi = np.nonzero(mask)[0]
    rng.shuffle(fi)
    pts = []
    for i in fi:
        p = S.C[i]; sp = spacing(p) if callable(spacing) else spacing
        if not pts or np.min(np.linalg.norm(np.array(pts) - p, axis=1)) > sp: pts.append(p)
    return np.array(pts)


def build():
    b = body.Body(RECIPE)
    names = b.gj
    J = b.J
    # (step 5b) the keep: the torso is squared into straight stone walls (a slight batter: wider at the base), the legs
    # into squared pillars, before anything is cut from it, so the core and every shell share the fortress shape
    b.BV = keep_shape(b.BV, b.BW, names, J)
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    rng = np.random.default_rng(11)
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0)
    eye_y = (eyeL[1] + eyeR[1]) / 2
    w = lambda *j: S.w(*j)
    C = S.C
    dom = np.array(names)[np.argmax(S.FW, 1)]
    face = (w('head') > 0.5) & (C[:, 2] > eyeL[2] - 0.06) & (C[:, 1] < eye_y + 0.06)
    # ---- the core: the body itself, dark rock lit from inside (shows in every seam and behind the gate)
    core = S.obj('brawn_core', uv=False)
    m_core = mortar_mat()
    core.data.materials.append(m_core)
    bl.mod(core, 'DECIMATE', ratio=0.25); bl.apply_mods(core)
    objs = [core]
    m_stone = basalt_mat()
    m_dressed = basalt_mat('dressed', '#6c6e6e', big=True)
    OFF = 0.075
    # ---- the gate on the chest: where it stands, the wall has an opening (the gate parts fill it)
    gx, gy0, gy1 = 0.25, 1.5, 2.28            # opening half width, sill, crown of the arch
    gate_hole = (np.abs(C[:, 0]) < gx + 0.1) & (C[:, 1] > gy0 - 0.06) & (C[:, 1] < gy1 + 0.1) & (S.FN[:, 2] > 0.45)
    # ---- the walls: torso shell in ashlar courses (clean horizontal beds, staggered joints, quoins at the corners)
    torso = np.isin(dom, ['hips', 'spine', 'chest']) & ~gate_hole & ~face
    walls = shell_piece(S, torso, OFF, 'walls', 0.3)
    ashlar_box(walls, np.arange(1.05, 2.95, 0.2), 0.36, gap=0.011)
    objs.append(block_finish(walls, m_stone, m_core))
    # ---- pillar legs and arms: courses round each limb
    for s in 'LR':
        for j0, j1, rh, n in (('thigh' + s, 'shin' + s, 0.2, 6), ('shin' + s, 'foot' + s, 0.2, 6), ('arm' + s, 'fore' + s, 0.2, 6), ('fore' + s, 'hand' + s, 0.18, 6)):
            m = (dom == j0) & ~face
            if j0.startswith('fore'):
                f0, h0 = J['fore' + s], J['hand' + s]
                m &= ((C - f0) @ (h0 - f0)) / ((h0 - f0) @ (h0 - f0)) < 0.4   # the bracer covers the rest
            pc = shell_piece(S, m, OFF, 'limb', 0.3)
            ashlar_limb(pc, J[j0], J[j1], rh, n, gap=0.011)
            objs.append(block_finish(pc, m_stone, m_core))
    # ---- head, neck, hands and feet: rough-cut blocks (voronoi cells, like before)
    rough = np.isin(dom, ['head', 'neck', 'handL', 'handR', 'footL', 'footR']) & ~face
    Sh = S.sub(rough, OFF)
    def spacing(p):
        if p[1] > J['neck'][1] - 0.2: return 0.12
        return 0.13
    seeds = seeds_on(Sh, np.ones(len(Sh.F), bool), spacing, rng)
    so = Sh.obj('blocks', uv=False)
    bl.mod(so, 'DECIMATE', ratio=0.3); bl.apply_mods(so)
    parts.cells(so, seeds, gap=0.012)
    objs.append(block_finish(so, m_stone, m_core, bevel=False))
    # the face: chiselled stone in one piece, with the brow and slit eyes
    Fc = S.sub(face, 0.018)
    fo = Fc.obj('face', uv=False)
    bl.mod(fo, 'DECIMATE', ratio=0.5); bl.apply_mods(fo)
    fo = parts.solidify(fo, 0.03, offset=1.0, even=False)
    fo.data.materials.append(m_stone); objs.append(fo)
    m_eye = mats.emissive('eyeglow', '#1b5a34', ch=4, k=1.6)
    for e, sx in ((eyeL, 1), (eyeR, -1)):
        V, F = parts.lathe([(0.0005, -0.006), (0.03, -0.002), (0.032, 0), (0.03, 0.002), (0.0005, 0.006)], 16)
        V[:, 1] *= 0.35; V = V[:, [0, 2, 1]]
        V[:, 1] *= 0.32
        V = parts.place(V, e + np.array([sx * 0.004, -0.004, 0.035]))
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
        o = parts.mesh_np('eye', V, F, Wv, names); o.data.materials.append(m_eye); objs.append(o)
    def add(V, F, wts, mat, nm):
        Wv = np.zeros((len(V), len(names)))
        if callable(wts): Wv = wts(V)
        else:
            for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, names); o.data.materials.append(mat); objs.append(o); return o
    def torso_w(V):
        """weights for parts on the torso wall: hips, spine, chest by height (like the body under them)"""
        Wv = np.zeros((len(V), len(names))); y = V[:, 1]
        t1 = np.clip((y - J['hips'][1] - 0.05) / (J['spine'][1] - J['hips'][1] + 0.1), 0, 1)
        t2 = np.clip((y - J['spine'][1]) / (J['chest'][1] - J['spine'][1]), 0, 1)
        Wv[:, names.index('hips')] = 1 - t1; Wv[:, names.index('spine')] = t1 * (1 - t2); Wv[:, names.index('chest')] = t1 * t2
        return Wv
    # ---- the gate: dressed-stone jambs and arch (voussoirs), a recess lit by the mortar glow, an iron portcullis
    zf = walls_front(S, OFF)
    m_iron = mats.metal('iron', '#5a5e62', rough=0.5, edge='#9aa0a4')
    m_glow = gate_glow_mat()
    zg = zf + 0.03
    def slab(poly, z0, z1):
        """an extruded 2D outline (x, y) between z0 and z1"""
        P = np.asarray(poly, float); n = len(P)
        V = np.concatenate([np.c_[P, np.full(n, z0)], np.c_[P, np.full(n, z1)]])
        F = [list(range(n))[::-1], [n + i for i in range(n)]] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        return V, F
    ya = gy1 - gx                               # springing line of the arch
    # recess back (glowing)
    poly = [(-gx, gy0), (gx, gy0)] + [(gx * math.cos(q), ya + gx * math.sin(q)) for q in np.linspace(0, math.pi, 13)]
    V, F = slab(poly, zf - 0.09, zf - 0.06); add(V, F, torso_w, m_glow, 'gateglow')
    # jambs and voussoirs (each its own block, small gaps), standing proud of the wall
    gw = 0.11; gp = 0.008
    for sx in (1, -1):
        for k, (y0, y1) in enumerate(((gy0 - 0.02, gy0 + 0.2), (gy0 + 0.2 + gp, ya))):
            x0, x1 = sx * (gx + gp), sx * (gx + gw)
            V, F = slab([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], zf - 0.07, zg + 0.02 * k)
            add(V, F, torso_w, m_dressed, 'jamb')
    nv = 7
    for k in range(nv):
        q0 = math.pi * k / nv + 0.012; q1 = math.pi * (k + 1) / nv - 0.012
        r0, r1 = gx + gp, gx + gw + (0.03 if k == nv // 2 else 0.0)    # a proud keystone
        pts = [(r0 * math.cos(q), ya + r0 * math.sin(q)) for q in np.linspace(q0, q1, 4)] + [(r1 * math.cos(q), ya + r1 * math.sin(q)) for q in np.linspace(q1, q0, 4)]
        V, F = slab(pts[::-1], zf - 0.07, zg + (0.025 if k == nv // 2 else 0.01))
        add(V, F, torso_w, m_dressed, 'vous')
    # portcullis: four uprights with spiked feet, three cross bars, clipped to the arch
    zb = zf - 0.035
    for x in (-0.18, -0.06, 0.06, 0.18):
        top = ya + math.sqrt(max(gx * gx - x * x, 0)) - 0.01
        V, F = box(np.array([x, (gy0 + 0.05 + top) / 2, zb]), (0.028, top - gy0 - 0.05, 0.028), np.array([0, 0, 1.0]))
        add(V, F, torso_w, m_iron, 'bar')
        V, F = parts.lathe([(0.016, 0.0), (0.0005, 0.06)], 4)
        add(V * np.array([1, -1, 1]) + np.array([x, gy0 + 0.06, zb]), F, torso_w, m_iron, 'spike')
    for y in (gy0 + 0.2, gy0 + 0.42, ya + 0.04):
        hw = gx - 0.01 if y <= ya else math.sqrt(max(gx * gx - (y - ya) ** 2, 0)) - 0.01
        V, F = box(np.array([0, y, zb + 0.022]), (2 * hw, 0.026, 0.02), np.array([0, 0, 1.0]))
        add(V, F, torso_w, m_iron, 'bar')
    # ---- bastions: a squared stone tower on each shoulder, battlements on top, arrow loops (ch1), heat vents (ch3)
    m_slab = basalt_mat('slab', '#5f6265', big=True)
    m_win = mats.emissive('window', '#1a5a34', ch=1, k=1.2)
    m_vent = mats.emissive('vent', '#5a2a10', ch=3, k=1.0)
    for s, sx in (('L', 1), ('R', -1)):
        a = J['arm' + s]
        cx, cy = a[0] - sx * 0.02, a[1] + 0.02
        hx, hy_, hz = 0.38, 0.36, 0.36           # half sizes: about 0.76 x 0.72 x 0.72 m
        def bw(V, s=s):
            Wv = np.zeros((len(V), len(names))); Wv[:, names.index('arm' + s)] = 0.55; Wv[:, names.index('chest')] = 0.45; return Wv
        bo = stone_box(np.array([cx, cy, 0.0]), (hx, hy_, hz), 5, bw(np.zeros((1, 3))), names, 'bastion' + s, batter=0.06)
        ashlar_box(bo, np.arange(cy - hy_ - 0.001, cy + hy_, 0.18)[1:], 0.3, gap=0.01, centre=(cx, 0.0))
        objs.append(block_finish(bo, m_slab, m_core, depth=0.06))
        top = cy + hy_
        # merlons: three per side round the top, with crenels between
        tb = 0.94                                     # the top's half size after the batter
        for (px, pz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            # a big square merlon on each corner, a wide crenel between them on every side (reads at game distance)
            V, F = box(np.array([cx + px * (hx * tb - 0.12), top + 0.15, pz * (hz * tb - 0.12)]), (0.24, 0.32, 0.24), np.array([0, 0, 1.0]))
            add(V, F, bw, m_slab, 'merlon')
        # arrow loops: a tall slit with a short cross slot, on the outer face (two) and the front face (one)
        for (p, n_) in (((cx + sx * (hx + 0.004), cy - 0.02, -0.14), (sx, 0, 0)), ((cx + sx * (hx + 0.004), cy - 0.02, 0.14), (sx, 0, 0)), ((cx, cy - 0.02, hz + 0.004), (0, 0, 1))):
            n_ = np.array(n_, float)
            V, F = box(np.array(p), (0.07, 0.4, 0.03), n_); add(V, F, bw, m_win, 'slit')
        # heat vents: grilles in the floor of the tower top
        for i in range(3):
            V, F = box(np.array([cx + (i - 1) * 0.16, top + 0.004, 0.0]), (0.08, 0.02, 0.36), np.array([0, 1.0, 0]))
            add(V, F, bw, m_vent, 'vent')
    # ---- bronze: circlet, collar torc, bracers (engraved)
    m_bronze = bronze_mat()
    hv = S.V[S.W[:, names.index('head')] > 0.7]
    cy = eye_y + 0.13
    ring = hv[np.abs(hv[:, 1] - cy) < 0.02]
    rx = np.abs(ring[:, 0]).max() + 0.08; zc = ring[:, 2].mean(); rz = (ring[:, 2].max() - ring[:, 2].min()) / 2 + 0.08
    pts = [np.array([math.sin(q) * rx, cy + 0.02 * math.cos(q), zc + math.cos(q) * rz]) for q in np.linspace(0, 2 * math.pi, 49)]
    V, F = parts.tube('circlet', pts, [0.024] * 49, 8, False, flat=0.45)
    add(V, F, {'head': 1}, m_bronze, 'circlet')
    # the crown: a squared ring of stone with merlons standing on the circlet (the keep's battlements)
    top_y = hv[:, 1].max() + OFF
    cr0 = cy + 0.03
    for i in range(10):
        q = 2 * math.pi * i / 10
        p = np.array([math.sin(q) * (rx + 0.01), cr0 + 0.1, zc + math.cos(q) * (rz + 0.01)])
        V, F = box(p, (0.09, 0.2, 0.08), np.array([math.sin(q), 0, math.cos(q)]))
        add(V, F, {'head': 1}, m_slab, 'merlon')
    nv_ = S.V[S.W[:, names.index('neck')] > 0.4]
    ny = nv_[:, 1].min() + 0.05
    nr = nv_[np.abs(nv_[:, 1] - ny) < 0.05]
    rx2 = np.abs(nr[:, 0]).max() + 0.12; zc2 = nr[:, 2].mean(); rz2 = (nr[:, 2].max() - nr[:, 2].min()) / 2 + 0.12
    pts = [np.array([math.sin(q) * rx2, ny, zc2 + math.cos(q) * rz2]) for q in np.linspace(0.35, 2 * math.pi - 0.35, 41)]
    V, F = parts.tube('torc', pts, [0.055] * 41, 10, True)
    add(V, F, {'chest': 0.6, 'neck': 0.4}, m_bronze, 'torc')
    for s in 'LR':
        f0, h0 = J['fore' + s], J['hand' + s]
        def t(V): d = h0 - f0; return ((V - f0) @ d) / (d @ d)
        msk = (S.w('fore' + s) > 0.5) & (t(S.C) > 0.35) & (t(S.C) < 0.92)
        P = S.sub(msk, 0.08)
        po = P.obj('bracer' + s, uv=False)
        parts.snap_boundary(po, lambda p: t(p[None])[0] < 0.5, f0 + (h0 - f0) * 0.35, h0 - f0)
        parts.snap_boundary(po, lambda p: t(p[None])[0] > 0.7, f0 + (h0 - f0) * 0.92, h0 - f0)
        po = parts.solidify(po, 0.03, offset=1.0, bevel=0.008)
        po.data.materials.append(m_bronze); objs.append(po)
    # ---- iron belt (squared like the walls) and the mason's tabard (front and back) with the house mark
    hy = J['hips'][1] + 0.14
    sec = S.V[(np.abs(S.V[:, 1] - hy) < 0.04) & (np.abs(S.V[:, 0]) < 0.9)]
    hxb = np.abs(sec[:, 0]).max() + OFF + 0.03; zfb = sec[:, 2].max() + OFF + 0.03; zbb = sec[:, 2].min() - OFF - 0.03
    V, F = [], []
    nq = 48
    for i in range(nq):
        q = 2 * math.pi * i / nq; c_, s_ = math.cos(q), math.sin(q)
        r = 1 / (abs(s_) ** 6 + abs(c_) ** 6) ** (1 / 6)
        x = s_ * r * hxb; z = (zfb + zbb) / 2 + c_ * r * (zfb - zbb) / 2
        for dy in (-0.08, 0.08): V.append((x, hy + dy, z))
    for i in range(nq): a_, b2 = 2 * i, 2 * ((i + 1) % nq); F.append([a_, b2, b2 + 1, a_ + 1])
    V = np.array(V)
    o = add(V, F, {'hips': 0.7, 'spine': 0.3}, m_iron, 'belt')
    objs.remove(o); o = parts.solidify(o, 0.025, offset=1.0, bevel=0.006); objs.append(o)
    m_tab = mats.cloth('tabard', '#4a4440', weave=120.0, rough=0.9, worn='#625a54')
    knee = J['shinL'][1] + 0.05
    for side in (1, -1):
        V, F = [], []
        nu, nv_ = 8, 10
        zt = (zfb if side > 0 else zbb) + side * 0.03
        for i in range(nv_):
            tt = i / (nv_ - 1); y = hy - 0.05 - (hy - 0.05 - knee) * tt
            wdt = 0.36 + 0.04 * tt
            for k in range(nu):
                x = -wdt + 2 * wdt * k / (nu - 1)
                z = zt + side * 0.05 * tt - side * 0.02 * (x / wdt) ** 2
                V.append((x, y, z))
        for i in range(nv_ - 1):
            for k in range(nu - 1):
                a_ = i * nu + k; f = [a_, a_ + 1, a_ + nu + 1, a_ + nu]; F.append(f if side < 0 else f[::-1])
        V = np.array(V)
        tt = np.clip((hy - V[:, 1]) / (hy - knee), 0, 1)
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('hips')] = 1 - tt * 0.5
        Wv[:, names.index('thighL')] = tt * 0.25; Wv[:, names.index('thighR')] = tt * 0.25
        o = parts.mesh_np('tabard', V, F, Wv, names)
        o = parts.solidify(o, 0.012, offset=0.0)
        o.data.materials.append(m_tab); objs.append(o)
        if side == 1:
            zm = zt + 0.05 * 0.35 + 0.015
            ym = hy - 0.05 - (hy - 0.05 - knee) * 0.35
            m_mark = mats.emissive('mark', '#1a5a34', ch=2, k=1.0)
            for (x0, y0, ww, hh) in ((0, ym + 0.1, 0.26, 0.024), (0, ym + 0.03, 0.2, 0.024), (0, ym - 0.04, 0.14, 0.024), (0, ym - 0.02, 0.018, 0.26)):
                V2, F2 = box(np.array([x0, y0, zm]), (ww, hh, 0.006), np.array([0, 0, 1.0]))
                W2 = np.zeros((len(V2), len(names))); W2[:, names.index('hips')] = 0.85; W2[:, names.index('thighL')] = 0.075; W2[:, names.index('thighR')] = 0.075
                o = parts.mesh_np('mark', V2, F2, W2, names); o.data.materials.append(m_mark); objs.append(o)
    return objs, names


# ------------------------------------------------------------------------------------------- (step 5b) keep helpers
def keep_shape(V, W, names, J):
    """square the torso into a keep (superellipse walls, a straight front and back, sides battered: wider at the base) and
    the legs into squared pillars. Moves body vertices outward only where the shape needs it, blended by joint weight."""
    V = V.copy()
    wt = sum(W[:, names.index(j)] for j in ('hips', 'spine', 'chest'))
    y0, y1 = J['hips'][1] - 0.15, J['armL'][1] - 0.1
    yv = V[:, 1]
    fade = np.clip((yv - y0) / 0.25, 0, 1) * np.clip((y1 + 0.08 - yv) / 0.3, 0, 1)
    A = 0.74 - 0.08 * np.clip((yv - y0) / (y1 - y0), 0, 1)          # half width: battered walls
    zf, zb = 0.5, -0.22
    zc, B = (zf + zb) / 2, (zf - zb) / 2
    dx, dz = V[:, 0], V[:, 2] - zc
    q = np.arctan2(dz, dx); r = np.hypot(dx, dz)
    n = 6.0
    rse = 1 / ((np.abs(np.cos(q)) / A) ** n + (np.abs(np.sin(q)) / B) ** n) ** (1 / n)
    k = np.clip(wt, 0, 1) * fade
    nr = r + (rse - r) * k
    V[:, 0] = np.cos(q) * nr; V[:, 2] = zc + np.sin(q) * nr
    # pillar legs: square each thigh and shin about its own axis (slice extents)
    for s in 'LR':
        for j0, j1 in (('thigh' + s, 'shin' + s), ('shin' + s, 'foot' + s)):
            a, b_ = J[j0], J[j1]
            wj = np.clip(W[:, names.index(j0)], 0, 1)
            sel = wj > 0.05
            if not sel.any(): continue
            P = V[sel] - a
            ax = (b_ - a) / np.linalg.norm(b_ - a)
            e1 = np.array([1.0, 0, 0]) - ax * ax[0]; e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
            u, v = P @ e1, P @ e2
            cu, cv = np.median(u[wj[sel] > 0.6]), np.median(v[wj[sel] > 0.6])
            du, dv = u - cu, v - cv
            hu = np.percentile(np.abs(du[wj[sel] > 0.6]), 96); hv_ = np.percentile(np.abs(dv[wj[sel] > 0.6]), 96)
            qq = np.arctan2(dv, du); rr = np.hypot(du, dv)
            rs = 1 / ((np.abs(np.cos(qq)) / hu) ** 5 + (np.abs(np.sin(qq)) / hv_) ** 5) ** 0.2
            kk = np.clip(wj[sel] * 1.4 - 0.2, 0, 1)
            nrr = rr + (np.maximum(rs, rr * 0.92) - rr) * kk
            V[sel] = a + np.outer(P @ ax, ax) + np.outer(cu + np.cos(qq) * nrr, e1) + np.outer(cv + np.sin(qq) * nrr, e2)
    return V


def walls_front(S, off):
    """z of the torso's front wall at the gate (after keep_shape) plus the shell offset"""
    sel = S.V[(np.abs(S.V[:, 0]) < 0.2) & (S.V[:, 1] > 1.5) & (S.V[:, 1] < 2.2)]
    return float(np.median(sel[:, 2][sel[:, 2] > np.percentile(sel[:, 2], 70)])) + off


def shell_piece(S, mask, off, name, dec=0.45):
    o = S.sub(mask, off).obj(name, uv=False)
    if dec < 1: bl.mod(o, 'DECIMATE', ratio=dec); bl.apply_mods(o)
    return o


def stone_box(c, h, n, Wrow, names, name, batter=0.0):
    """a subdivided box (n quads a side) centred at c with half sizes h, the sides leaning in by batter toward the top"""
    V, F = [], []
    idx = {}
    def vid(p):
        k = tuple(np.round(p, 6))
        if k not in idx: idx[k] = len(V); V.append(p)
        return idx[k]
    g = np.linspace(-1, 1, n + 1)
    for ax in range(3):
        for sgn in (-1, 1):
            for i in range(n):
                for j in range(n):
                    quad = []
                    for (a_, b_) in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                        p = np.zeros(3); p[ax] = sgn; o1, o2 = [d for d in range(3) if d != ax]; p[o1] = g[a_]; p[o2] = g[b_]
                        quad.append(vid(p))
                    nrm = np.zeros(3); nrm[ax] = sgn
                    pa = np.array(V[quad[0]]); pb = np.array(V[quad[1]]); pc = np.array(V[quad[2]])
                    if np.cross(pb - pa, pc - pa) @ nrm < 0: quad = quad[::-1]
                    F.append(quad)
    V = np.array(V) * np.asarray(h)
    tnorm = (V[:, 1] / h[1] + 1) / 2
    V[:, 0] *= 1 - batter * tnorm; V[:, 2] *= 1 - batter * tnorm
    V = V + c
    return parts.mesh_np(name, V, F, np.repeat(Wrow, len(V), 0), names)


def _bisect(bm, faces, co, no):
    geom = list(faces) + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
    r = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=bl.B(co), plane_no=bl.B(no), clear_inner=False, clear_outer=False)
    cut = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
    if cut: bmesh.ops.split_edges(bm, edges=cut)


def _rig(v): return np.array([v.x, v.z, -v.y])


def ashlar_box(ob, rows, bw, gap=0.01, centre=(0.0, 0.0)):
    """cut a box-like shell into coursed blocks: horizontal beds at rows (y), then per course vertical joints, staggered
    half a block on alternate courses: x planes on the front and back faces, z planes on the sides (the blocks wrap the
    corners as quoins)."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for y in rows:
        bm.faces.ensure_lookup_table(); _bisect(bm, list(bm.faces), (0, y, 0), (0, 1, 0))
    rows = list(rows)
    def course(f):
        y = _rig(f.calc_center_median())[1]
        return int(np.searchsorted(rows, y))
    cx, cz = centre
    def faces_of(k, side):
        out = []
        for f in bm.faces:
            n_ = _rig(f.normal)
            if abs(n_[1]) >= 0.75 or course(f) != k: continue
            if (abs(n_[0]) > abs(n_[2])) == side: out.append(f)
        return out
    for k in range(len(rows) + 1):
        st = 0.5 * bw * (k % 2)
        for x in np.arange(-3.0 + st, 3.0, bw):          # joints on the front and back faces
            bm.faces.ensure_lookup_table(); fs = faces_of(k, False)
            if fs: _bisect(bm, fs, (cx + x, 0, 0), (1, 0, 0))
        for z in np.arange(-3.0 + st + bw * 0.25, 3.0, bw):  # joints on the side faces
            bm.faces.ensure_lookup_table(); fs = faces_of(k, True)
            if fs: _bisect(bm, fs, (0, 0, cz + z), (0, 0, 1))
    _shrink(bm, gap)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()


def ashlar_limb(ob, a, b_, rh, n, gap=0.01):
    """cut a limb shell into rings of blocks: beds across the limb every rh metres, n joints round it, staggered"""
    a = np.asarray(a, float); ax = (np.asarray(b_) - a); L = np.linalg.norm(ax); ax /= L
    e1 = np.array([1.0, 0, 0]) - ax * ax[0]; e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    rows = list(np.arange(-0.4, L + 0.4, rh))
    for s in rows:
        bm.faces.ensure_lookup_table(); _bisect(bm, list(bm.faces), a + ax * s, ax)
    def course(f): return int(np.searchsorted(rows, (_rig(f.calc_center_median()) - a) @ ax))
    for k in range(len(rows) + 1):
        for j in range(n // 2):
            th = math.pi * 2 * j / n + (math.pi / n) * (k % 2)
            nrm = e1 * math.cos(th) + e2 * math.sin(th)
            bm.faces.ensure_lookup_table()
            fs = [f for f in bm.faces if course(f) == k]
            if fs: _bisect(bm, fs, a, nrm)
    _shrink(bm, gap)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()


def _shrink(bm, gap):
    """each island (block) shrinks toward its own centre by gap: a dark joint opens between blocks"""
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    seen = set()
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; isl = []
        while st:
            g = st.pop()
            if g.index in seen: continue
            seen.add(g.index); isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: st.append(h)
        vs = list({v for g in isl for v in g.verts})
        c = sum((v.co for v in vs), vs[0].co * 0) / len(vs)
        for v in vs:
            d = c - v.co; L = d.length
            if L > 1e-6: v.co += d * min(gap / L, 0.45)


def block_finish(so, m_face, m_rim, depth=0.045, bevel=True):
    """give cut blocks their depth (inward), a bevel, the lit mortar on their sides, and drop the hidden undersides"""
    bl.mod(so, 'SOLIDIFY', thickness=depth, offset=-1.0, use_rim=True, use_even_offset=False, use_quality_normals=False, material_offset_rim=1, material_offset=2)
    if bevel: bl.mod(so, 'BEVEL', width=0.01, segments=1, limit_method='ANGLE', angle_limit=math.radians(40))
    bl.apply_mods(so)
    so.data.materials.clear()
    so.data.materials.append(m_face); so.data.materials.append(m_rim); so.data.materials.append(m_rim)
    parts.drop_faces(so, 2)
    return so


def gate_glow_mat():
    """the gate's recess: rough dark stone lit from inside by the mortar glow (seam channel 4), brightest low down"""
    n = mats.N('gateglow')
    o = n.vec('Object')
    nz = n.noise(o, 8.0, 4.0, 0.6)
    g = n.m('ADD', 0.55, n.m('MULTIPLY', nz, 0.35))
    return n.finish('#1c2a22', 0.8, 0.0, nz, bump=0.3, bdist=0.004, g4=g)


def box(c, size, fwd):
    """a box centred at c, size (w, h, d) with its depth along fwd"""
    f = np.asarray(fwd, float); f /= np.linalg.norm(f)
    up = np.array([0, 1.0, 0]) if abs(f[1]) < 0.9 else np.array([1.0, 0, 0])
    x = np.cross(up, f); x /= np.linalg.norm(x); y = np.cross(f, x)
    V = []
    for dx in (-1, 1):
        for dy in (-1, 1):
            for dz in (-1, 1):
                V.append(c + x * dx * size[0] / 2 + y * dy * size[1] / 2 + f * dz * size[2] / 2)
    F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    return np.array(V), F


def belt_ring(rx, rz, zc, y, h, n):
    V, F = [], []
    for i in range(n):
        q = 2 * math.pi * i / n
        for dy in (-h / 2, h / 2): V.append((math.sin(q) * rx, y + dy, zc + math.cos(q) * rz))
    for i in range(n):
        a, b = 2 * i, 2 * ((i + 1) % n); F.append([a, b, b + 1, a + 1])
    return np.array(V), F


def mortar_mat():
    """the living rock under the blocks: near black, lit green from inside (seam channel 4)"""
    n = mats.N('mortar')
    o = n.vec('Object')
    nz = n.noise(o, 6.0, 4.0, 0.6)
    g = n.m('ADD', 0.3, n.m('MULTIPLY', nz, 0.3))
    return n.finish('#18261e', 0.7, 0.0, nz, bump=0.2, bdist=0.004, g4=g)


def basalt_mat(name='basalt', base='#585b5e', big=False):
    """chiselled basalt: tool facets (flat voronoi cells), fine grain, hairline cracks, lighter worn edges"""
    n = mats.N(name)
    o = n.vec('Object')
    fac = n.voronoi(o, 9.0 if not big else 6.0, out='Distance')
    facc = n.voronoi(o, 9.0 if not big else 6.0, out='Color')
    sep = n.node('ShaderNodeSeparateColor'); n.link(facc, sep.inputs[0])
    grain = n.noise(o, 140.0, 6.0, 0.7)
    crack = n.voronoi(n.mapping(o, (1, 1, 1)), 7.0, feature='DISTANCE_TO_EDGE')
    cr = n.m('SUBTRACT', 1.0, n.ramp(crack, 0.0, 0.012))
    pit = n.voronoi(o, 60.0, out='Distance')
    h = n.m('ADD', n.m('MULTIPLY', sep.outputs[0], 0.6), n.m('MULTIPLY', grain, 0.25))
    h = n.m('SUBTRACT', h, n.m('MULTIPLY', cr, 0.3))
    h = n.m('ADD', h, n.m('MULTIPLY', n.ramp(pit, 0.0, 0.15), 0.1))
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.5, 0.58)
    col = n.mix(n.m('MULTIPLY', sep.outputs[1], 0.5), base, '#646769')
    col = n.mix(n.m('MULTIPLY', pt, 0.6), col, '#7a7e80')
    col = n.mix(n.m('MULTIPLY', cr, 0.45), col, '#3a3c3e')
    rg = n.m('ADD', 0.72, n.m('MULTIPLY', n.m('SUBTRACT', grain, 0.5), 0.3))
    return n.finish(col, rg, 0.0, h, bump=0.6, bdist=0.01)


def bronze_mat():
    """dark bronze with engraved glyph bands and worn bright edges"""
    n = mats.N('bronze')
    o = n.vec('Object')
    band = n.wave(n.mapping(o, (1, 1, 1)), 6.0, 'BANDS', 'Z')
    glyph = n.voronoi(n.mapping(o, (1, 3, 1)), 25.0, metric='CHEBYCHEV', feature='DISTANCE_TO_EDGE')
    eng = n.m('MULTIPLY', n.m('SUBTRACT', 1.0, n.ramp(glyph, 0.0, 0.04)), n.ramp(band, 0.35, 0.45))
    nz = n.noise(o, 20.0, 5.0, 0.6)
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.52, 0.6)
    col = n.mix(n.m('MULTIPLY', nz, 0.5), '#6e4a24', '#8c6232')
    col = n.mix(pt, col, '#c09050')
    col = n.mix(n.m('MULTIPLY', eng, 0.8), col, '#3a2614')
    h = n.m('SUBTRACT', n.m('MULTIPLY', nz, 0.2), n.m('MULTIPLY', eng, 0.6))
    rg = n.m('ADD', 0.42, n.m('MULTIPLY', n.m('SUBTRACT', nz, 0.5), 0.25))
    return n.finish(col, rg, 1.0, h, bump=0.4, bdist=0.004)
