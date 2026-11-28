"""(quality reset, docs/LOOK.md) BRAWNSTONE as a person made of layered stone, not a fortress.
The giant's body (the same MakeHuman recipe as before, but no longer squared into walls) is clad in strata: horizontal
beds of sandstone, slate and basalt that run round the torso and round each limb, as the beds of a sea cliff follow
the land. Beds alternate proud and recessed (a weathered cliff face), the joints between them are dark and damp, edges
are worn round. Head, neck, hands and feet are rougher broken rock. He keeps a bronze collar torc and bracers, an iron
belt and a mason's tabard (his house mark stitched in dark thread, no glow). No windows, slits, battlements, gate or
portcullis. The thread light shows in one place only: a thin vein at the right wrist (channel 1).
Channels: thread vein 1, (unused) 2, (unused) 3, eyes 4 (a dim glint)."""
import math
import numpy as np
import bpy
import bl, body, parts, mats
import brawn as B

SYS = B.SYS
# a big man's body, not a fortress: broad and heavy but with a neck, a waist and a head that stands clear of the shoulders
RECIPE = dict(B.RECIPE)
RECIPE.update(macro=dict(gender=1.0, muscle=1.0, weight=0.6, proportions=0.4, race=(0.3, 0.4, 0.3)),
              targets=[t for t in B.RECIPE['targets'] if not t[0].startswith('neck/') and 'vshape' not in t[0]] + [('torso/torso-vshape-incr.target', 0.5)],
              head=1.22, chest_w=(1.55, 1.22), waist_w=(1.32, 1.12), hip_w=(1.3, 1.14), neck_w=1.45, fore_w=1.4, thigh_w=1.3, calf_w=1.35, hand=1.6, foot=1.2)


def strata_mat(name, a, b_, c, scale=3.2):
    """bedded rock: wave bands along the height (distorted so the beds wander), each band's colour picked between three
    rock tones, fine grain, wind-rounded pits, darker and damper low in the creases"""
    n = mats.N(name)
    o = n.vec('Object')
    bands = n.wave(o, scale * 0.6, 'BANDS', 'Z', distortion=6.0, profile='SAW', detail=4.0)
    fine = n.wave(o, scale * 9.0, 'BANDS', 'Z', distortion=4.0, detail=4.0)
    grain = n.noise(o, 120.0, 6.0, 0.7)
    blot = n.noise(o, 4.0, 4.0, 0.6)
    pit = n.voronoi(o, 40.0, out='Distance')
    crack = n.voronoi(n.mapping(o, (1, 1, 3)), 6.0, feature='DISTANCE_TO_EDGE')
    cr = n.m('SUBTRACT', 1.0, n.ramp(crack, 0.0, 0.01))
    col = n.mix(n.m('MULTIPLY', n.ramp(bands, 0.3, 0.55), 0.6), a, b_)
    col = n.mix(n.m('MULTIPLY', n.ramp(blot, 0.45, 0.7), 0.6), col, c)
    col = n.mix(n.m('MULTIPLY', n.ramp(fine, 0.7, 0.95), 0.22), col, '#2a2622')
    pt = n.ramp(n.geo.outputs['Pointiness'], 0.47, 0.53)
    col = n.mix(n.m('MULTIPLY', n.m('SUBTRACT', 1.0, pt), 0.55), col, '#1f1d1a')   # damp dark creases
    col = n.mix(n.m('MULTIPLY', pt, 0.35), col, '#9b9286')                         # worn pale edges
    col = n.mix(n.m('MULTIPLY', cr, 0.5), col, '#1a1816')
    h = n.m('ADD', n.m('MULTIPLY', fine, 0.25), n.m('MULTIPLY', grain, 0.2))
    h = n.m('SUBTRACT', h, n.m('MULTIPLY', n.ramp(pit, 0.0, 0.12), 0.15))
    h = n.m('SUBTRACT', h, n.m('MULTIPLY', cr, 0.35))
    rg = n.m('ADD', 0.78, n.m('MULTIPLY', n.m('SUBTRACT', grain, 0.5), 0.2))
    return n.finish(col, rg, 0.0, h, bump=0.8, bdist=0.012)


def crevice_mat():
    """the rock between the beds: near black, damp (no glow)"""
    n = mats.N('crevice')
    o = n.vec('Object')
    nz = n.noise(o, 14.0, 4.0, 0.6)
    return n.finish(n.mix(nz, '#141312', '#24211e'), 0.6, 0.0, nz, bump=0.2, bdist=0.004)


def beds(y0, y1, rng, lo=0.07, hi=0.2):
    """irregular bed boundaries from y0 to y1: thick and thin beds, as in a real cliff"""
    out, y = [], y0
    while y < y1:
        y += rng.uniform(lo, hi) * (1.6 if rng.random() < 0.18 else 1.0); out.append(y)
    return np.array(out)


def proud(ob, axis_fn, rows, amount, rng):
    """push alternate beds out along their normals so the face steps like weathered strata (every bed its own depth)"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bm.normal_update()
    off = rng.uniform(0.0, 1.0, len(rows) + 2)
    for v in bm.verts:
        k = int(np.searchsorted(rows, axis_fn(B._rig(v.co))))
        v.co += v.normal * (amount * (0.25 + 0.75 * off[k]) * (1.0 if k % 2 else 0.35))
    bm.to_mesh(ob.data); bm.free(); ob.data.update()


def build():
    b = body.Body(RECIPE)
    names = b.gj; J = b.J
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    rng = np.random.default_rng(23)
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0)
    eye_y = (eyeL[1] + eyeR[1]) / 2
    C = S.C
    dom = np.array(names)[np.argmax(S.FW, 1)]
    w = lambda *j: S.w(*j)
    face = (w('head') > 0.5) & (S.FN[:, 2] > 0.25) & (C[:, 1] < eye_y + 0.15) & (C[:, 1] > eye_y - 0.24)
    sockets = (np.linalg.norm(C - eyeL, axis=1) < 0.034) | (np.linalg.norm(C - eyeR, axis=1) < 0.034)  # (reset 2) deeper, wider sockets: the brow's shadow has to read from the game camera
    m_crev = crevice_mat()
    core = S.obj('brawn_core', uv=False); core.data.materials.append(m_crev)
    bl.mod(core, 'DECIMATE', ratio=0.25); bl.apply_mods(core)
    objs = [core]
    m_sand = strata_mat('strata', '#6b5e4e', '#4a4640', '#7c6e5a')     # sandstone and slate beds
    m_dark = strata_mat('strata_dark', '#3e3c3a', '#55504a', '#2e2c2a', 4.0)  # basalt-dark beds on the limbs
    OFF = 0.06
    # ---- torso: beds round the body by height, no vertical joints except a rare fracture
    torso = np.isin(dom, ['hips', 'spine', 'chest']) & ~face
    walls = B.shell_piece(S, torso, OFF, 'strata_torso', 0.35)
    rows = beds(0.95, 3.1, rng)
    B.ashlar_box(walls, rows, 4.4, gap=0.007)
    proud(walls, lambda p: p[1], rows, 0.1, rng)  # (reset 2) the beds step out further: real ledges, not painted bands
    objs.append(B.block_finish(walls, m_sand, m_crev, depth=0.05))
    # ---- limbs: beds across each limb, thinner, a fracture or two round it
    for s in 'LR':
        for j0, j1, n_ in (('thigh' + s, 'shin' + s, 2), ('shin' + s, 'foot' + s, 2), ('arm' + s, 'fore' + s, 2), ('fore' + s, 'hand' + s, 2)):
            m = (dom == j0) & ~face
            if j0.startswith('fore'):
                f0, h0 = J['fore' + s], J['hand' + s]
                m &= ((C - f0) @ (h0 - f0)) / ((h0 - f0) @ (h0 - f0)) < 0.4
            pc = B.shell_piece(S, m, OFF, 'strata_limb', 0.35)
            a = np.asarray(J[j0], float); ax = np.asarray(J[j1], float) - a; L = np.linalg.norm(ax); ax /= L
            B.ashlar_limb(pc, J[j0], J[j1], rng.uniform(0.09, 0.14), n_, gap=0.007)
            lrows = np.arange(-0.4, L + 0.4, 0.11)
            proud(pc, lambda p, a=a, ax=ax: (p - a) @ ax, lrows, 0.06, rng)
            objs.append(B.block_finish(pc, m_dark if j0.startswith(('shin', 'fore')) else m_sand, m_crev, depth=0.04))
    # ---- head, neck, hands, feet: broken rock (cells), the face in one weathered piece
    rough = np.isin(dom, ['head', 'neck', 'handL', 'handR', 'footL', 'footR']) & ~face
    Sh = S.sub(rough, OFF * 0.8)
    seeds = B.seeds_on(Sh, np.ones(len(Sh.F), bool), 0.11, rng)
    so = Sh.obj('blocks', uv=False)
    bl.mod(so, 'DECIMATE', ratio=0.3); bl.apply_mods(so)
    parts.cells(so, seeds, gap=0.008)
    objs.append(B.block_finish(so, m_dark, m_crev, bevel=True, depth=0.035))
    Fc = S.sub(face & ~sockets, 0.03)
    fo = Fc.obj('face', uv=False)
    bl.mod(fo, 'DECIMATE', ratio=0.6); bl.apply_mods(fo)
    fo = parts.solidify(fo, 0.032, offset=1.0, even=False)
    m_face = strata_mat('strata_face', '#8a7c68', '#6e6456', '#9a8c76', 5.0)  # (reset 2) the face a paler, fresher sandstone than the body
    fo.data.materials.append(m_face); objs.append(fo)
    # (quality reset 2) a face carved in the stone, big enough to read from eight metres: a heavy brow ledge over deep
    # sockets, a broad nose wedge, cheek ledges, a hard mouth line and a jaw ledge. Each is solid rock on the head bone.
    fm = (w('head') > 0.5) & (S.FN[:, 2] > 0.2)
    FC = C[fm]
    def zat(x, y):
        d = (FC[:, 0] - x) ** 2 + (FC[:, 1] - y) ** 2
        return FC[np.argsort(d)[:6], 2].mean()
    u = abs(eyeL[0] - eyeR[0])  # the eyes' spacing: every feature is sized from it
    def ledge(nm, xs, y_of, out, r, flat, mat):
        pts = [np.array([x, y_of(x), zat(x, y_of(x)) + OFF + out]) for x in xs]  # (out from the stone shell, not the skin under it)
        V, F = parts.tube(nm, pts, [r * (0.55 + 0.45 * math.sin(math.pi * (i + 0.5) / len(xs))) for i in range(len(xs))], 8, True, flat)
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
        o = parts.mesh_np(nm, V, F, Wv, names); o.data.materials.append(mat); objs.append(o)
    bx = np.linspace(-1.05 * u, 1.05 * u, 13)
    ledge('brow', bx, lambda x: eye_y + 0.32 * u - 0.10 * u * (x / u) ** 2, 0.24 * u, 0.3 * u, 0.55, m_face)
    for sx in (1, -1):
        cx = np.linspace(sx * 0.35 * u, sx * 1.0 * u, 6)
        ledge('cheek', cx, lambda x: eye_y - 0.5 * u + 0.08 * u * abs(x) / u, 0.12 * u, 0.2 * u, 0.55, m_face)
    jx = np.linspace(-1.0 * u, 1.0 * u, 13)
    ledge('jaw', jx, lambda x: eye_y - 1.62 * u + 0.45 * u * (x / u) ** 2, 0.14 * u, 0.26 * u, 0.7, m_face)
    # the nose: a wedge from the brow to a broad tip
    top = np.array([0, eye_y + 0.05 * u, zat(0, eye_y + 0.05 * u) + 0.05 * u]); tip_y = eye_y - 0.72 * u
    tip = np.array([0, tip_y, zat(0, tip_y) + 0.5 * u]); base = np.array([0, tip_y - 0.12 * u, zat(0, tip_y - 0.12 * u) + 0.02 * u])
    hw = 0.16 * u; tw = 0.3 * u
    V = np.array([top + [-hw, 0, -0.06 * u], top + [hw, 0, -0.06 * u], top + [0, 0, 0.04 * u],
                  tip + [-tw, 0, -0.14 * u], tip + [tw, 0, -0.14 * u], tip, base + [-tw * 0.9, 0, -0.04 * u], base + [tw * 0.9, 0, -0.04 * u], base + [0, 0, 0.06 * u]])
    F = [[0, 2, 5, 3], [2, 1, 4, 5], [3, 5, 8, 6], [5, 4, 7, 8], [0, 3, 6], [1, 7, 4], [0, 1, 2]]
    V[:, 2] += OFF
    print('[brawn face] face faces', int(face.sum()), 'mean', C[face].mean(0).round(3) if face.any() else None, 'eyeL', np.round(eyeL, 3), 'zat0', round(float(zat(0, eye_y)), 3), 'FC', len(FC))
    print('[brawn face] eye spacing u =', round(float(u), 4), 'shell', OFF)
    Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
    o = parts.mesh_np('nose', V, F, Wv, names, smooth=False); o.data.materials.append(m_face); objs.append(o)
    # dark hollows under the brow: each eye sits in a pit of damp rock (the glint sits in front of it)
    for e in (eyeL, eyeR):
        V, F = parts.lathe([(0.0005, -0.3 * u), (0.42 * u, -0.08 * u), (0.42 * u, 0.0), (0.0005, 0.02 * u)], 14)
        V = V[:, [0, 2, 1]]; V[:, 1] *= 0.7
        V = parts.place(V, e + np.array([0, 0.02 * u, OFF * 0.6]))
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
        o = parts.mesh_np('socket', V, F, Wv, names); o.data.materials.append(m_crev); objs.append(o)
    # the mouth: a dark wet crack between two lip ledges
    mx = np.linspace(-0.55 * u, 0.55 * u, 9); my = eye_y - 1.12 * u
    ledge('mouth', mx, lambda x: my - 0.04 * u * (x / u) ** 2, 0.06 * u, 0.08 * u, 0.45, m_crev)
    ledge('lip', mx, lambda x: my - 0.16 * u - 0.03 * u * (x / u) ** 2, 0.1 * u, 0.12 * u, 0.6, m_face)
    # deep-set eyes: wet dark stone with a faint warm glint (no glowing slits)
    m_eye = mats.emissive('eyeglow', '#2a2014', ch=4, k=0.35, rough=0.15)
    for e, sx in ((eyeL, 1), (eyeR, -1)):
        V, F = parts.lathe([(0.0005, -0.012), (0.022, -0.006), (0.026, 0), (0.022, 0.006), (0.0005, 0.012)], 16)
        V = V[:, [0, 2, 1]]; V[:, 1] *= 0.55
        V = parts.place(V, e + np.array([sx * 0.004, -0.004, OFF * 0.75]))
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
        o = parts.mesh_np('eye', V, F, Wv, names); o.data.materials.append(m_eye); objs.append(o)
    def add(V, F, wts, mat, nm):
        Wv = np.zeros((len(V), len(names)))
        for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, names); o.data.materials.append(mat); objs.append(o); return o
    # ---- bronze collar torc and bracers, an iron belt, the tabard
    m_bronze = B.bronze_mat()
    nv_ = S.V[S.W[:, names.index('neck')] > 0.4]
    ny = nv_[:, 1].min() + 0.05
    nr = nv_[np.abs(nv_[:, 1] - ny) < 0.05]
    rx2 = np.abs(nr[:, 0]).max() + 0.1; zc2 = nr[:, 2].mean(); rz2 = (nr[:, 2].max() - nr[:, 2].min()) / 2 + 0.1
    pts = [np.array([math.sin(q) * rx2, ny, zc2 + math.cos(q) * rz2]) for q in np.linspace(0.35, 2 * math.pi - 0.35, 41)]
    V, F = parts.tube('torc', pts, [0.04] * 41, 10, False)
    add(V, F, {'chest': 0.6, 'neck': 0.4}, m_bronze, 'torc')
    for s in 'LR':
        f0, h0 = J['fore' + s], J['hand' + s]
        def t(V, f0=f0, h0=h0): d = h0 - f0; return ((V - f0) @ d) / (d @ d)
        msk = (S.w('fore' + s) > 0.5) & (t(S.C) > 0.4) & (t(S.C) < 0.82)
        P = S.sub(msk, 0.075)
        po = P.obj('bracer' + s, uv=False)
        parts.snap_boundary(po, lambda p, t=t: t(p[None])[0] < 0.6, f0 + (h0 - f0) * 0.4, h0 - f0)
        parts.snap_boundary(po, lambda p, t=t: t(p[None])[0] > 0.6, f0 + (h0 - f0) * 0.82, h0 - f0)
        po = parts.solidify(po, 0.025, offset=1.0, bevel=0.006)
        po.data.materials.append(m_bronze); objs.append(po)
    # the thread vein: where the Spindle pulled him through, a thin line of the thread light just above the right
    # bracer, running a little way up the forearm between two beds (the only green on him)
    m_thread = mats.emissive('thread', '#7dffb0', ch=1, k=1.0)
    f0, h0 = J['foreR'], J['handR']; d = h0 - f0; L = np.linalg.norm(d); d = d / L
    e1 = np.cross(d, [0, 1.0, 0]); e1 /= np.linalg.norm(e1)
    msk = (S.w('foreR') > 0.5); fv = S.V[S.W[:, names.index('foreR')] > 0.5]
    rr = np.median(np.linalg.norm((fv - f0) - np.outer((fv - f0) @ d, d), axis=1)) + OFF + 0.012
    pts = [f0 + d * (L * (0.84 - 0.3 * u)) + (e1 * math.cos(1.2 * u - 0.6) + np.cross(d, e1) * math.sin(1.2 * u - 0.6)) * rr for u in np.linspace(0, 1, 24)]
    V, F = parts.tube('thread', pts, [0.006 + 0.004 * math.sin(math.pi * u) for u in np.linspace(0, 1, 24)], 6, False)
    add(V, F, {'foreR': 1}, m_thread, 'thread')
    m_iron = mats.metal('iron', '#4a4e52', rough=0.55, edge='#8a9094')
    hy = J['hips'][1] + 0.14
    sec = S.V[(np.abs(S.V[:, 1] - hy) < 0.04) & (np.abs(S.V[:, 0]) < 0.9)]
    hxb = np.abs(sec[:, 0]).max() + OFF + 0.04; zfb = sec[:, 2].max() + OFF + 0.04; zbb = sec[:, 2].min() - OFF - 0.04
    V, F = [], []
    nq = 48
    for i in range(nq):
        q = 2 * math.pi * i / nq
        x = math.sin(q) * hxb; z = (zfb + zbb) / 2 + math.cos(q) * (zfb - zbb) / 2
        for dy in (-0.07, 0.07): V.append((x, hy + dy, z))
    for i in range(nq): a_, b2 = 2 * i, 2 * ((i + 1) % nq); F.append([a_, b2, b2 + 1, a_ + 1])
    # (GPU look: the iron belt stood off the stepped beds like a hoop round his waist) no belt: the tabard hangs from the beds
    m_tab = mats.cloth('tabard', '#3a3632', weave=120.0, rough=0.92, worn='#56504a')
    knee = J['shinL'][1] + 0.05
    for side in (1, -1):
        V, F = [], []
        nu, nv2 = 8, 10
        zt = (zfb if side > 0 else zbb) + side * 0.03
        for i in range(nv2):
            tt = i / (nv2 - 1); y = hy - 0.05 - (hy - 0.05 - knee) * tt
            wdt = 0.34 + 0.05 * tt
            for k in range(nu):
                x = -wdt + 2 * wdt * k / (nu - 1)
                z = zt + side * 0.05 * tt - side * 0.02 * (x / wdt) ** 2
                V.append((x, y, z))
        for i in range(nv2 - 1):
            for k in range(nu - 1):
                a_ = i * nu + k; f = [a_, a_ + 1, a_ + nu + 1, a_ + nu]; F.append(f if side < 0 else f[::-1])
        V = np.array(V)
        tt = np.clip((hy - V[:, 1]) / (hy - knee), 0, 1)
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('hips')] = 1 - tt * 0.5
        Wv[:, names.index('thighL')] = tt * 0.25; Wv[:, names.index('thighR')] = tt * 0.25
        o = parts.mesh_np('tabard', V, F, Wv, names)
        o = parts.solidify(o, 0.012, offset=0.0)
        o.data.materials.append(m_tab); objs.append(o)
    return objs, names
