"""(step 5) 1-2 (ONE-TWO), rebuilt on a real body: Champion Ixa Varr's thread, a Stomat'ri duellist (DESIGN.md section 4).
A lean, long-limbed striker: blue-black chitin plates over dark skin whose veins glow with its mood (channel 2), a long
crested skull with two horns swept back, split jaw plates either side of a set mouth, mint eyes (channel 3), a fan of
five blade plates on the upper back (bones fan0..fan4, glowing edges on channel 4), a bone striking plate across each
fist (channel 1, heats as Snap charges), duelling wraps on the wrists, a sash, and rank tallies cut into the left
shoulder plate."""
import os, math
import numpy as np
import bpy
import bl, body, parts, mats
from brawn import seeds_on, box

SYS = os.path.expanduser('~/bs-mh/sys')

RECIPE = dict(rig='onetwo', years=30,
              macro=dict(gender=1.0, muscle=0.9, weight=0.15, proportions=1.0, race=(0.4, 0.3, 0.3)),
              targets=[('head/head-scale-vert-incr.target', 0.6), ('head/head-back-scale-depth-incr.target', 0.8),
                       ('head/head-scale-horiz-decr.target', 0.4), ('head/head-invertedtriangular.target', 0.6),
                       ('forehead/forehead-nubian-incr.target', 0.8), ('eyebrows/eyebrows-angle-down.target', 0.8),
                       ('eyebrows/eyebrows-trans-down.target', 0.4),
                       ('cheek/l-cheek-bones-incr.target', 0.8), ('cheek/r-cheek-bones-incr.target', 0.8),
                       ('cheek/l-cheek-volume-decr.target', 0.6), ('cheek/r-cheek-volume-decr.target', 0.6),
                       ('chin/chin-prominent-incr.target', 0.5), ('chin/chin-triangle.target', 0.5),
                       ('nose/nose-scale-horiz-decr.target', 0.5), ('nose/nose-point-width-decr.target', 0.5),
                       ('eyes/l-eye-eyefold-angle-up.target', 0.8), ('eyes/r-eye-eyefold-angle-up.target', 0.8),
                       ('torso/torso-vshape-incr.target', 0.8), ('torso/torso-muscle-dorsi-incr.target', 0.6)],
              head=1.0, curl=0.85, chest_w=(1.15, 1.0), neck_len=1.0, hand=1.1)

FAN = 5


def build():
    b = body.Body(RECIPE)
    names = b.gj
    S = parts.Surf(b.BV, b.F, b.BW, names, b.UV, b.FU)
    J = b.J
    rng = np.random.default_rng(5)
    clo, EV, EW = b.fit_clo(f'{SYS}/eyes/high-poly/high-poly.mhclo')
    eyeL = EV[EV[:, 0] > 0].mean(0); eyeR = EV[EV[:, 0] < 0].mean(0); eye_y = (eyeL[1] + eyeR[1]) / 2
    w = S.w; C = S.C
    objs = []
    m_skin = mats.alien_skin('skin12', '#30343c', '#4a505c', vein_ch=2, vein_k=0.45, rough=0.5)
    ob = S.obj('onetwo_body', mhuv=True)
    ob.data.materials.append(m_skin); objs.append(ob)
    # ---- chitin plates over shoulders, arms, chest, belly bands, back, thighs, shins and the skull
    m_chit = mats.chitin('chitin12', '#2a3242', '#4a5568', rough=0.42, ridges=26.0, edge=0.3)
    m_under = mats.plain('under12', '#1a2030', 0.7)
    head = w('head') > 0.6
    face = head & (C[:, 2] > eyeL[2] - 0.05) & (C[:, 1] < eye_y + 0.045)
    def fore_t(V, s):
        a, h = J['fore' + s], J['hand' + s]; d = h - a; return ((V - a) @ d) / (d @ d)
    plate = np.zeros(len(S.F), bool)
    plate |= (w('chest') > 0.5) & (C[:, 1] > J['chest'][1] + 0.08) & ~((np.abs(C[:, 0]) < 0.05) & (C[:, 2] > 0))  # pecs, upper back, traps
    plate |= (w('armL', 'armR') > 0.5) & (np.abs(C[:, 0]) > 0.0)                                                    # upper arms
    for s in 'LR': plate |= (w('fore' + s) > 0.5) & (fore_t(C, s) < 0.55)                                          # forearm guards
    plate |= (w('spine') > 0.5) & ((C[:, 2] > 0.02) | (C[:, 2] < -0.03))                                           # belly bands, lower back
    plate |= (w('thighL', 'thighR') > 0.5) & (C[:, 1] < J['thighL'][1] - 0.08)
    plate |= (w('shinL', 'shinR') > 0.5) & (C[:, 2] > -0.01)
    plate |= head & ~face & (C[:, 1] > eye_y + 0.02)                                                                 # skull
    plate &= ~(w('neck') > 0.4)
    Sh = S.sub(plate, 0.016)
    def spacing(p):
        if p[1] > J['neck'][1]: return 0.08
        if abs(p[0]) > 0.2 and p[1] > J['chest'][1]: return 0.13
        return 0.16
    seeds = seeds_on(Sh, np.ones(len(Sh.F), bool), spacing, rng)
    # belly: horizontal bands (seeds in a column)
    so = Sh.obj('plates', uv=False)
    parts.cells(so, seeds, gap=0.005)
    bl.mod(so, 'SOLIDIFY', thickness=0.012, offset=-1.0, use_rim=True, use_even_offset=False, use_quality_normals=False, material_offset_rim=1, material_offset=2)
    bl.apply_mods(so)
    for m in (m_chit, m_under, m_under): so.data.materials.append(m)
    parts.drop_faces(so, 2)
    objs.append(so)
    # ---- the head: horns swept back from the temples, a crest ridge, split jaw plates
    hc = np.array([0, eye_y, (eyeL[2] + eyeR[2]) / 2 - 0.08])
    for sx in (1, -1):
        root = np.array([sx * 0.055, eye_y + 0.07, hc[2] + 0.05])
        pts = []; r = []
        for i in range(10):
            t = i / 9
            pts.append(root + np.array([sx * 0.03 * t, 0.06 * t - 0.02 * t * t, -0.26 * t])); r.append(0.022 * (1 - t) ** 0.9 + 0.002)
        V, F = parts.tube('horn', pts, r, 8, True, flat=0.7)
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
        o = parts.mesh_np('horn', V, F, Wv, names); o.data.materials.append(m_chit); objs.append(o)
        # jaw plate: a hard plate along the jawline
        jm = head & (np.abs(C[:, 0] - sx * 0.045) < 0.03) & (C[:, 1] < eye_y - 0.045) & (C[:, 1] > eye_y - 0.11) & (C[:, 2] > hc[2] + 0.03)
        if jm.sum() > 3:
            P = S.sub(jm, 0.006); jo = P.obj('jaw', uv=False)
            jo = parts.solidify(jo, 0.008, offset=1.0, bevel=0.002, even=False); jo.data.materials.append(m_chit); objs.append(jo)
    # crest ridge: a row of short blades along the top of the skull
    # (step 5b) one low crest plate swept back along the skull (a row of short blades read as spikes)
    p = np.array([0, eye_y + 0.1, hc[2] + 0.08])
    d = np.array([0, 0.28, -1.0])
    V, F = blade(p, d, 0.3, 0.05, 0.008, side=up_perp(d))
    Wv = np.zeros((len(V), len(names))); Wv[:, names.index('head')] = 1
    o = parts.mesh_np('crest', V, F, Wv, names); o.data.materials.append(m_chit); objs.append(o)
    # ---- eyes: dark sclera, mint glowing iris (channel 3)
    eo = bl.mesh('eyes', EV, clo.obj.faces, np.stack([clo.obj.vt[:, 0], clo.obj.vt[:, 1]], 1), clo.obj.fuv)
    bl.set_weights(eo, EW, names)
    ne = mats.N('eyes12')
    etex = ne.image(f'{SYS}/eyes/materials/green_eye.png'); ea = ne.image(f'{SYS}/eyes/materials/green_eye.png', out='Alpha')
    hsv = ne.node('ShaderNodeSeparateColor', mode='HSV'); ne.link(etex, hsv.inputs[0])
    iris = ne.ramp(hsv.outputs[1], 0.18, 0.4)
    cc = ne.node('ShaderNodeCombineColor')
    for i in range(3): cc.inputs[i].default_value = 0.0
    ne.link(ne.m('ADD', ne.m('MULTIPLY', iris, 1.0), 0.15), cc.inputs[2])
    m_e = ne.finish(ne.mix(iris, '#1a1e22', '#2dffb0'), 0.08, 0.0, None, glow=cc.outputs[0], alpha=ea)
    eo.data.materials.append(m_e); objs.append(eo)
    # ---- the fan: five blade plates rising behind the shoulders (bones fan0..fan4, glowing edges channel 4)
    m_fan = mats.chitin('fan12', '#2a3242', '#4a5568', rough=0.38, ridges=40.0, glow_ch=4, glow_k=0.9, edge=0.3)
    extra = {}
    # (step 5b) not a radiating crown: three fin plates layered like a folded fan, swept back and up from the spine
    # between the shoulder blades, the middle one longest and highest, the outer two lower, shorter and angled out
    back = S.V[(np.abs(S.V[:, 1] - (J['chest'][1] + 0.2)) < 0.03) & (np.abs(S.V[:, 0]) < 0.03)][:, 2].min()
    base = np.array([0, J['chest'][1] + 0.2, back - 0.01])
    for i, (dx, dy, L, wd, out) in ((1, (0.05, -0.05, 0.36, 0.1, 0.32)), (2, (0.0, 0.0, 0.46, 0.12, 0.0)), (3, (-0.05, -0.05, 0.36, 0.1, -0.32))):
        p0 = base + np.array([dx, dy, -0.01 * abs(dx) / 0.05])
        d = np.array([out * 0.6, 0.62 - abs(out) * 0.4, -1.0]); d /= np.linalg.norm(d)
        sd = up_perp(d); sd = sd + np.array([out, 0, 0]); sd -= d * sd.dot(d); sd /= np.linalg.norm(sd)
        V, F = blade(p0, d, L, wd, 0.014, side=sd)
        nm = f'fan{i}'
        extra[nm] = ('chest', p0.tolist(), (p0 + d * L).tolist())
        Wv = np.zeros((len(V), len(names) + FAN)); Wv[:, len(names) + i] = 1
        o = parts.mesh_np(nm, V, F, Wv, names + [f'fan{k}' for k in range(FAN)]); o.data.materials.append(m_fan); objs.append(o)
    for i in (0, 4): extra[f'fan{i}'] = ('chest', base.tolist(), (base + np.array([0, 0.1, -0.05])).tolist())
    # ---- the striking plates over the knuckles (channel 1) and duelling wraps
    m_knk = mats.chitin('knuckle12', '#6a6c64', '#9a9c90', rough=0.45, ridges=60.0, glow_ch=1, glow_k=1.0, edge=0.3)
    m_wrap = mats.cloth('wrap12', '#4c5054', weave=900.0, rough=0.85, worn='#686c70')
    for s, sx in (('L', 1), ('R', -1)):
        h = J['hand' + s]; f = J['fore' + s]; ax = (h - f) / np.linalg.norm(h - f)
        hv = S.V[S.W[:, names.index('hand' + s)] > 0.8]
        far = hv[np.argsort(-((hv - h) @ ax))[:40]]
        kc = far.mean(0)
        km = (w('hand' + s) > 0.6) & (np.linalg.norm(C - kc, axis=1) < 0.05) & (((C - h) @ ax) > 0.06)
        if km.sum() > 3:
            P = S.sub(km, 0.006); ko = P.obj('knuckle', uv=False)
            ko = parts.solidify(ko, 0.01, offset=1.0, bevel=0.002, even=False); ko.data.materials.append(m_knk); objs.append(ko)
        # wraps: a flat band spiralling up the wrist
        perp = np.cross(ax, [0, 0, 1.0]); perp /= np.linalg.norm(perp); perp2 = np.cross(ax, perp)
        pts = []
        for i in range(120):
            t = i / 119; q = t * 7 * 2 * math.pi
            c = f + (h - f) * (0.55 + 0.47 * t)
            rr = np.linalg.norm(hv[:, [0, 2]] - h[[0, 2]], axis=1).mean() * 0.0 + 0.045 - 0.008 * t
            pts.append(c + (perp * math.cos(q) + perp2 * math.sin(q)) * rr)
        V, F = parts.tube('wrap', pts, [0.006] * len(pts), 4, True, flat=0.35)
        Wv = np.zeros((len(V), len(names))); tt = np.linspace(0, 1, len(V))
        Wv[:, names.index('fore' + s)] = 1 - tt * 0.7; Wv[:, names.index('hand' + s)] = tt * 0.7
        o = parts.mesh_np('wrap', V, F, Wv, names); o.data.materials.append(m_wrap); objs.append(o)
    # ---- the sash: a band round the waist and a long tail on the left hip
    m_sash = mats.cloth('sash12', '#2c3650', weave=500.0, rough=0.8, worn='#46527a')
    hy = J['hips'][1] + 0.05
    hr = S.V[np.abs(S.V[:, 1] - hy) < 0.02]
    rx = np.abs(hr[:, 0]).max() + 0.015; zc = hr[:, 2].mean(); rz = (hr[:, 2].max() - hr[:, 2].min()) / 2 + 0.015
    V, F = [], []
    n = 36
    for i in range(n):
        q = 2 * math.pi * i / n
        for dy in (-0.04, 0.04): V.append((math.sin(q) * rx, hy + dy - 0.015 * math.sin(q), zc + math.cos(q) * rz))
    for i in range(n): a, b2 = 2 * i, 2 * ((i + 1) % n); F.append([a, b2, b2 + 1, a + 1])
    V = np.array(V); Wv = np.zeros((len(V), len(names))); Wv[:, names.index('hips')] = 1
    o = parts.mesh_np('sash', V, F, Wv, names); o = parts.solidify(o, 0.006, offset=1.0, even=False); o.data.materials.append(m_sash); objs.append(o)
    V, F = [], []
    for i in range(8):
        t = i / 7; y = hy - 0.02 - 0.5 * t
        for k in range(3):
            V.append((rx * 0.92 + 0.01 * t, y, zc + 0.02 + (k - 1) * (0.045 + 0.01 * t)))
    for i in range(7):
        for k in range(2): a = i * 3 + k; F.append([a, a + 3, a + 4, a + 1])
    V = np.array(V); Wv = np.zeros((len(V), len(names))); tt = np.clip((hy - V[:, 1]) / 0.5, 0, 1)
    Wv[:, names.index('hips')] = 1 - 0.4 * tt; Wv[:, names.index('thighL')] = 0.4 * tt
    o = parts.mesh_np('sashtail', V, F, Wv, names); o = parts.solidify(o, 0.005, offset=0.0, even=False); o.data.materials.append(m_sash); objs.append(o)
    # ---- rank tallies on the left shoulder plate (channel 2, the mood colour)
    m_tal = mats.emissive('tally12', '#123a2e', ch=2, k=0.8)
    a = J['armL']
    for i in range(4):
        p = a + np.array([0.035, 0.075, 0.03 - i * 0.022])
        V, F = box(p, (0.006, 0.006, 0.05), np.array([0.35, 0.0, 1.0]))
        Wv = np.zeros((len(V), len(names))); Wv[:, names.index('armL')] = 0.6; Wv[:, names.index('chest')] = 0.4
        o = parts.mesh_np('tally', V, F, Wv, names); o.data.materials.append(m_tal); objs.append(o)
    build.extra = extra
    return objs, names + [f'fan{k}' for k in range(FAN)]


def up_perp(d):
    """the up direction made perpendicular to d (a fin's plane stands on it)"""
    d = np.asarray(d, float) / np.linalg.norm(d); u = np.array([0, 1.0, 0]) - d * d[1]; return u / np.linalg.norm(u)


def blade(p, d, L, wdt, th, side=None):
    """a curved, tapering blade plate from p along d (length L, width wdt, thickness th): an extruded leaf outline"""
    d = np.asarray(d, float); d /= np.linalg.norm(d)
    if side is None:
        side = np.cross(d, [0, 0, 1.0])
        if np.linalg.norm(side) < 1e-3: side = np.cross(d, [1.0, 0, 0])
    side = np.asarray(side, float); side /= np.linalg.norm(side); nrm = np.cross(side, d)
    outline = [(0, 0), (0.55, 0.35), (1.0, 0.0), (0.6, -0.12), (0.1, -0.5)]
    V = []
    for z in (-th / 2, th / 2):
        for (u, v) in outline:
            V.append(p + d * u * L + side * v * wdt + nrm * (z + 0.06 * L * u * u))
    n = len(outline)
    F = [list(range(n))[::-1], [n + i for i in range(n)]] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return np.array(V), F
