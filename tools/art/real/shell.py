"""(step 5) The Shellback Keeper (enemy), rebuilt as a realistic hard-surface robot: Halcyon Preserves' guard unit
(DESIGN.md section 5: blocks from the front, a Halcyon robot; section 1: Halcyon is the human-facing front of the Lacquer).
A 1.9 m walking strongbox: a heavy gunmetal chest carapace with a domed, ribbed back shell (the name), a small sunken
helm with one horizontal visor slit (channel 1 'eye'), segmented abdominal rings over a dark core, pauldrons in layers,
hydraulic rams at the elbows and calves, mechanical fists, and broad stamping feet. Glowing service seams run down the
chest and the shell (channel 3 'seam'). On the left forearm a curved tower shield with a raised boss and lit edge strips
(channel 2 'shield'); every shield vertex is tagged so the game can hide it when the shield breaks.
All parts are rigid (one bone each, like a machine), so nothing deforms; the rig is the SHELLBACK rig in enemies.ts."""
import os, math, json
import numpy as np
import bpy
import bl, parts, mats

R_ = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'rigs.json')))['shell']
NAMES = list(R_['joints'].keys())
J = {k: np.array(v, float) for k, v in R_['joints'].items()}
D = math.pi / 180


def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def block(size, top=(1.0, 1.0), bot=(1.0, 1.0), skew=0.0):
    """a box (w, h, d) centred on the origin; top/bot scale the x/z of the top and bottom faces (tapers); skew moves
    the top face forward (z)"""
    w, h, d = np.asarray(size, float) / 2
    V = []
    for y, (sx, sz), zo in ((-h, bot, 0.0), (h, top, skew)):
        for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)): V.append((x * w * sx, y, z * d * sz + zo))
    F = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    return np.array(V), F


def dome(semi, nu=20, nv=8):
    """the upper half of an ellipsoid, open at the bottom"""
    V, F = [], []
    for i in range(nv + 1):
        ph = (math.pi / 2) * min(i / nv, 0.999)
        for k in range(nu):
            q = 2 * math.pi * k / nu
            V.append((math.cos(ph) * math.cos(q) * semi[0], math.sin(ph) * semi[1], math.cos(ph) * math.sin(q) * semi[2]))
    for i in range(nv):
        for k in range(nu):
            F.append([i * nu + k, (i + 1) * nu + k, (i + 1) * nu + (k + 1) % nu, i * nu + (k + 1) % nu])
    return np.array(V), F


def fk_held():
    """the left forearm's world matrix in the Shellback's guard pose (enemies.ts: chest 8, armL -80/0/-10, foreL -70;
    euler XYZ like three.js), and in the rest pose"""
    def M(off, R=np.eye(3)):
        m = np.eye(4); m[:3, :3] = R; m[:3, 3] = off; return m
    E = lambda x, y, z: rx(x * D) @ ry(y * D) @ rz(z * D)
    held = M([0, 0.9, 0]) @ M([0, 0.12, 0]) @ M([0, 0.22, 0], E(8, 0, 0)) @ M([0.36, 0.32, 0], E(-80, 0, -10)) @ M([0, -0.3, 0], E(-70, 0, 0))
    rest = M(J['foreL'])
    return held, rest


def build():
    names = NAMES
    objs = []
    def put(V, F, wts, mat, nm, bevel=0.012, seg=2, vis=0, R=None, at=None):
        V = np.asarray(V, float)
        if R is not None: V = V @ np.asarray(R).T
        if at is not None: V = V + np.asarray(at, float)
        Wv = np.zeros((len(V), len(names)))
        for k, x in wts.items(): Wv[:, names.index(k)] = x
        o = parts.mesh_np(nm, V, F, Wv, names)
        if bevel > 0:
            bl.mod(o, 'BEVEL', width=bevel, segments=seg, limit_method='ANGLE', angle_limit=math.radians(30), harden_normals=True)
            bl.apply_mods(o)
        a = o.data.attributes.new('vis_ch', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.full(len(o.data.vertices), float(vis)))
        o.data.materials.append(mat); objs.append(o); return o
    # materials: worn gunmetal plate, dark slate joints and frame, black rubber, chrome rams, the lit parts
    m_gun = mats.metal('gun_s', '#3b4148', rough=0.36, scratch=0.15, edge='#a4acb3')
    m_gun2 = mats.metal('gun2_s', '#2a2f35', rough=0.44, scratch=0.12, edge='#7c858d')
    m_slate = mats.metal('slate_s', '#15181b', rough=0.5, scratch=0.25, edge='#4a5157')
    m_rub = mats.plain('rubber_s', '#0a0b0c', 0.75)
    m_chrome = mats.metal('ram_s', '#b9c0c6', rough=0.12, scratch=0.15, edge='#e2e6ea')
    m_visor = mats.emissive('visor_s', '#0c3532', ch=1, k=1.5, rough=0.05)
    m_seam = mats.emissive('seam_s', '#0b2624', ch=3, k=1.0, rough=0.2)
    m_shield = mats.metal('shield_s', '#30363c', rough=0.38, scratch=0.15, edge='#b0b8bf')
    m_strip = mats.emissive('strip_s', '#0c302d', ch=2, k=1.0, rough=0.15)
    hp, ch, hd = J['hips'], J['chest'], J['head']
    # ---- pelvis: a tapered block with hip sockets, a codpiece plate and side tassets
    put(*block((0.40, 0.18, 0.28), bot=(0.8, 0.85)), {'hips': 1}, m_gun2, 'pelvis', at=hp + [0, -0.01, 0])
    put(*block((0.2, 0.16, 0.05), bot=(0.6, 1.0)), {'hips': 1}, m_gun, 'codplate', R=rx(-8 * D), at=hp + [0, -0.04, 0.15])
    for sx in (1, -1):
        V, F = parts.lathe([(0.0005, -0.07), (0.07, -0.06), (0.08, 0.0), (0.07, 0.06), (0.0005, 0.07)], 16)
        put(V, F, {'hips': 1}, m_slate, 'hipjoint', bevel=0, R=rz(math.pi / 2), at=[sx * 0.18, 0.86, 0])
        put(*block((0.05, 0.2, 0.24), bot=(1.0, 0.7)), {'hips': 1}, m_gun, 'tasset', R=rz(sx * 10 * D), at=[sx * 0.235, 0.84, 0.0])
    # ---- abdomen: a dark core in segmented rings
    V, F = parts.lathe([(0.13, 0.0), (0.14, 0.05), (0.12, 0.3), (0.0005, 0.31)], 16)
    put(V * [1.25, 1, 1], F, {'spine': 1}, m_rub, 'core', bevel=0, at=[0, 0.95, -0.01])
    for i, (y, b) in enumerate(((1.0, {'hips': 0.3, 'spine': 0.7}), (1.08, {'spine': 1}), (1.16, {'spine': 0.5, 'chest': 0.5}))):
        put(*block((0.34 - i * 0.01, 0.07, 0.26), top=(0.94, 0.92)), b, m_gun, 'abring', bevel=0.01, at=[0, y, 0.0])
    # ---- the chest carapace: a heavy tapered box, a sloped breastplate, the domed back shell, a high gorget
    put(*block((0.62, 0.36, 0.38), bot=(0.72, 0.8)), {'chest': 1}, m_gun2, 'torso', bevel=0.03, seg=3, at=ch + [0, 0.18, -0.02])
    put(*block((0.52, 0.3, 0.08), top=(1.06, 1.0), bot=(0.7, 1.0), skew=0.03), {'chest': 1}, m_gun, 'breast', bevel=0.02, seg=3, R=rx(-10 * D), at=ch + [0, 0.22, 0.19])
    put(*block((0.44, 0.1, 0.07), bot=(0.8, 1.0)), {'chest': 1}, m_gun, 'breastlow', bevel=0.015, R=rx(8 * D), at=ch + [0, 0.02, 0.15])
    for sx in (1, -1):  # service seams down the breastplate (channel 3)
        put(*block((0.012, 0.24, 0.012)), {'chest': 1}, m_seam, 'seam', bevel=0, R=rx(-10 * D) @ rz(sx * 6 * D), at=ch + [sx * 0.1, 0.22, 0.236])
    put(*block((0.3, 0.012, 0.012)), {'chest': 1}, m_seam, 'seam', bevel=0, at=ch + [0, 0.07, 0.205])
    # the back shell: a dome in three courses tipped to bulge backwards, lit seams between them, slate ridges
    V, F = dome((0.37, 0.17, 0.3), 28, 8)
    put(V @ rx(-90 * D).T, F, {'chest': 1}, m_gun, 'backshell', bevel=0, at=ch + [0, 0.2, -0.19])
    for k in range(5):
        x = (k - 2) * 0.12
        prof = math.sqrt(max(0.0, 1 - (x / 0.37) ** 2))
        pts = [ch + [x, 0.2 + 0.28 * math.cos(math.pi * (0.08 + 0.84 * t)), -0.19 - 0.17 * prof * math.sin(math.pi * (0.08 + 0.84 * t)) - 0.004] for t in np.linspace(0, 1, 9)]
        Vr, Fr = parts.tube('ridge', pts, [0.014] * 9, 6, True, flat=0.6)
        put(Vr, Fr, {'chest': 1}, m_slate, 'ridge', bevel=0)
        if k in (1, 3):
            pts = [p + np.array([0.035 * (1 if k == 3 else -1), 0, 0.004]) for p in pts]
            Vs, Fs = parts.tube('seamline', pts, [0.006] * 9, 5, True)
            put(Vs, Fs, {'chest': 1}, m_seam, 'seam', bevel=0)
    V, F = parts.lathe([(0.17, 0.0), (0.19, 0.05), (0.2, 0.12), (0.13, 0.12), (0.12, 0.0)], 20)
    put(V * [1.15, 1, 1], F, {'chest': 0.8, 'neck': 0.2}, m_gun, 'gorget', bevel=0, at=[0, 1.58, -0.02])
    # ---- the helm: small, sunk into the gorget; one visor slit (channel 1), a brow ridge, a chin grille, a crest
    hc = hd + [0, 0.1, 0.02]
    put(*block((0.24, 0.2, 0.26), top=(0.8, 0.8), bot=(0.9, 0.85)), {'head': 1}, m_gun, 'helm', bevel=0.035, seg=3, at=hc)
    put(*block((0.25, 0.035, 0.06)), {'head': 1}, m_gun2, 'brow', bevel=0.01, R=rx(12 * D), at=hc + [0, 0.035, 0.11])
    put(*block((0.2, 0.026, 0.02)), {'head': 1}, m_visor, 'visor', bevel=0.004, seg=1, at=hc + [0, 0.005, 0.13])
    put(*block((0.15, 0.06, 0.04), bot=(0.7, 1.0)), {'head': 1}, m_slate, 'grille', bevel=0.008, at=hc + [0, -0.06, 0.12])
    for k in range(4):
        put(*block((0.11, 0.006, 0.01)), {'head': 1}, m_gun2, 'grillebar', bevel=0, at=hc + [0, -0.045 - k * 0.012, 0.142])
    put(*block((0.03, 0.035, 0.2)), {'head': 1}, m_slate, 'crest', bevel=0.01, at=hc + [0, 0.105, -0.01])
    # ---- arms: layered pauldrons, an upper-arm frame with a ram, the elbow ball, armoured forearms, mechanical fists
    for sx, s in ((1, 'L'), (-1, 'R')):
        a, f, h = J['arm' + s], J['fore' + s], J['hand' + s]
        for i, (yo, sc_) in enumerate(((0.06, 1.0), (-0.02, 0.92), (-0.09, 0.84))):
            # angular layered plates (round domes read as pillows)
            V, F = block((0.24 * sc_, 0.05, 0.28 * sc_), top=(0.72, 0.78), skew=0.0)
            put(V, F, {'arm' + s: 1}, m_gun if i == 0 else m_gun2, 'pauldron', bevel=0.012, R=rz(-sx * (24 + i * 8) * D), at=a + [sx * (0.03 + i * 0.045), yo + 0.02, 0])
        V, F = parts.lathe([(0.0005, -0.09), (0.08, -0.07), (0.09, 0.0), (0.08, 0.07), (0.0005, 0.09)], 16)
        put(V, F, {'arm' + s: 1}, m_slate, 'shoulderball', bevel=0, at=a)
        put(*block((0.12, 0.22, 0.12), top=(1.1, 1.1), bot=(0.85, 0.85)), {'arm' + s: 1}, m_gun2, 'upperarm', bevel=0.02, at=(a + f) / 2 + [0, 0.02, 0])
        Vr, Fr = parts.lathe([(0.018, 0.0), (0.018, 0.22)], 10)
        put(Vr, Fr, {'arm' + s: 1}, m_chrome, 'ram', bevel=0, at=a + [0, -0.26, -0.085])
        V, F = parts.lathe([(0.0005, -0.075), (0.07, -0.06), (0.078, 0.0), (0.07, 0.06), (0.0005, 0.075)], 14)
        put(V, F, {'fore' + s: 1}, m_slate, 'elbow', bevel=0, at=f)
        put(*block((0.17, 0.26, 0.18), bot=(0.82, 0.86)), {'fore' + s: 1}, m_gun, 'forearm', bevel=0.025, seg=3, at=(f + h) / 2 + [0, 0.01, 0])
        put(*block((0.03, 0.2, 0.12), bot=(1.0, 0.8)), {'fore' + s: 1}, m_gun2, 'forefin', bevel=0.01, at=(f + h) / 2 + [sx * 0.095, 0.01, 0])
        put(*block((0.12, 0.1, 0.14), bot=(0.9, 0.9)), {'hand' + s: 1}, m_slate, 'palm', bevel=0.015, at=h + [0, -0.04, 0])
        for k in range(4):
            z = -0.045 + 0.03 * k
            put(*block((0.03, 0.06, 0.026)), {'hand' + s: 1}, m_gun2, 'finger', bevel=0.007, R=rz(sx * 25 * D), at=h + [0, -0.115, z])
            put(*block((0.028, 0.045, 0.024)), {'hand' + s: 1}, m_gun2, 'finger', bevel=0.007, R=rz(sx * 80 * D), at=h + [-sx * 0.035, -0.15, z])
        put(*block((0.03, 0.06, 0.03)), {'hand' + s: 1}, m_gun2, 'thumb', bevel=0.007, R=rx(-30 * D), at=h + [-sx * 0.03, -0.08, 0.075])
    # ---- legs: armoured thighs, knee caps, heavy shins with calf rams, wide stamping feet
    for sx, s in ((1, 'L'), (-1, 'R')):
        t, k_, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        put(*block((0.17, 0.36, 0.19), top=(1.1, 1.1), bot=(0.85, 0.85)), {'thigh' + s: 1}, m_gun2, 'thigh', bevel=0.025, seg=3, at=(t + k_) / 2 + [0, 0.02, 0])
        put(*block((0.15, 0.28, 0.04), bot=(0.8, 1.0)), {'thigh' + s: 1}, m_gun, 'thighplate', bevel=0.012, R=rx(-4 * D), at=(t + k_) / 2 + [0, 0.04, 0.11])
        V, F = parts.lathe([(0.0005, -0.08), (0.075, -0.065), (0.085, 0.0), (0.075, 0.065), (0.0005, 0.08)], 14)
        put(V, F, {'shin' + s: 1}, m_slate, 'knee', bevel=0, R=rz(math.pi / 2), at=k_)
        put(*block((0.14, 0.13, 0.05), bot=(0.8, 1.0)), {'shin' + s: 1}, m_gun, 'kneecap', bevel=0.015, R=rx(-12 * D), at=k_ + [0, 0.02, 0.09])
        put(*block((0.2, 0.34, 0.22), bot=(0.8, 0.75)), {'shin' + s: 1}, m_gun, 'shin', bevel=0.025, seg=3, at=(k_ + f) / 2 + [0, 0.06, 0.01])
        Vr, Fr = parts.lathe([(0.02, 0.0), (0.02, 0.24)], 10)
        put(Vr, Fr, {'shin' + s: 1}, m_chrome, 'ram', bevel=0, at=k_ + [0, -0.33, -0.12])
        V, F = parts.lathe([(0.0005, -0.065), (0.06, -0.05), (0.065, 0.0), (0.06, 0.05), (0.0005, 0.065)], 12)
        put(V, F, {'foot' + s: 1}, m_slate, 'ankle', bevel=0, R=rz(math.pi / 2), at=f + [0, 0.09, 0])
        put(*block((0.21, 0.08, 0.3), top=(0.85, 0.8)), {'foot' + s: 1}, m_gun2, 'foot', bevel=0.02, at=f + [0, 0.045, 0.05])
        put(*block((0.19, 0.05, 0.1), top=(0.8, 0.6)), {'foot' + s: 1}, m_gun, 'toe', bevel=0.012, R=rx(12 * D), at=f + [0, 0.05, 0.21])
        put(*block((0.22, 0.02, 0.32)), {'foot' + s: 1}, m_rub, 'sole', bevel=0.005, seg=1, at=f + [0, 0.008, 0.06])
    # ---- the tower shield, designed where it is held (in front of the body in the guard pose) and carried back onto
    # the left forearm's rest frame, so it faces the player when raised. All of it is visibility channel 2.
    held, rest = fk_held()
    to_rest = rest @ np.linalg.inv(held)
    fw = held[:3, 3]; hand_w = (held @ np.array([0, -0.28, 0, 1]))[:3]
    zc = max(fw[2], hand_w[2]) + 0.12
    c_w = np.array([0.12, 1.2, zc])
    print(f'[shell] held forearm {fw.round(3)} hand {hand_w.round(3)} shield centre {c_w.round(3)}')
    def back(V):
        return (np.c_[V, np.ones(len(V))] @ to_rest.T)[:, :3]
    sh = {'foreL': 1}
    tilt = rx(-6 * D)  # leaning back a little
    # a curved face (a slice of a cylinder about the vertical), 0.64 wide, 0.96 tall, 0.05 thick, narrower at the foot
    nu, nv, Rc = 12, 6, 0.9
    Vf, Ff = [], []
    for off in (0.0, -0.05):
        for i in range(nv + 1):
            for k in range(nu + 1):
                yy = (i / nv - 0.5) * 0.96; tp = 1.0 - 0.12 * max(0.0, -yy / 0.48)
                q = (k / nu - 0.5) * 0.64 * tp / Rc
                Vf.append(((Rc + off) * math.sin(q), yy, (Rc + off) * math.cos(q) - Rc))
    n1 = (nu + 1) * (nv + 1)
    ix = lambda s_, i, k: s_ * n1 + i * (nu + 1) + k
    for i in range(nv):
        for k in range(nu):
            Ff.append([ix(0, i, k), ix(0, i, k + 1), ix(0, i + 1, k + 1), ix(0, i + 1, k)])
            Ff.append([ix(1, i, k), ix(1, i + 1, k), ix(1, i + 1, k + 1), ix(1, i, k + 1)])
        Ff.append([ix(0, i, 0), ix(0, i + 1, 0), ix(1, i + 1, 0), ix(1, i, 0)])
        Ff.append([ix(0, i, nu), ix(1, i, nu), ix(1, i + 1, nu), ix(0, i + 1, nu)])
    for k in range(nu):
        Ff.append([ix(0, 0, k), ix(1, 0, k), ix(1, 0, k + 1), ix(0, 0, k + 1)])
        Ff.append([ix(0, nv, k), ix(0, nv, k + 1), ix(1, nv, k + 1), ix(1, nv, k)])
    Vf = np.array(Vf) @ tilt.T + c_w
    put(back(Vf), Ff, sh, m_shield, 'shield', bevel=0.01, seg=2, vis=2)
    # the boss, a vertical rib, lit strips along the edges and the top (channel 2), a brace to the forearm
    Vb, Fb = parts.lathe([(0.11, 0.0), (0.1, 0.03), (0.06, 0.06), (0.0005, 0.065)], 20)
    Vb = Vb @ rx(90 * D).T @ tilt.T + c_w + [0, 0.05, 0.005]
    put(back(Vb), Fb, sh, m_shield, 'shieldboss', bevel=0, vis=2)
    Vr, Fr = block((0.05, 0.9, 0.03), top=(0.6, 1.0))
    put(back(Vr @ tilt.T + c_w + [0, 0, 0.012]), Fr, sh, m_slate, 'shieldrib', bevel=0.008, vis=2)
    for sx in (1, -1):
        pts = []
        for yy in np.linspace(-0.44, 0.44, 7):
            tp = 1.0 - 0.12 * max(0.0, -yy / 0.48); q = sx * 0.3 * tp / Rc
            pts.append(c_w + tilt @ np.array([Rc * math.sin(q), yy, Rc * math.cos(q) - Rc + 0.008]))
        Vs, Fs = parts.tube('strip', pts, [0.009] * 7, 5, True)
        put(back(Vs), Fs, sh, m_strip, 'shieldstrip', bevel=0, vis=2)
    pts = [c_w + tilt @ np.array([Rc * math.sin(q), 0.45, Rc * math.cos(q) - Rc + 0.008]) for q in np.linspace(-0.29 / Rc, 0.29 / Rc, 9)]
    Vs, Fs = parts.tube('strip', pts, [0.009] * 9, 5, True)
    put(back(Vs), Fs, sh, m_strip, 'shieldstrip', bevel=0, vis=2)
    Vbr, Fbr = parts.tube('brace', [c_w + [0.0, -0.05, -0.06], (fw + hand_w) / 2], [0.03, 0.03], 8, True)
    put(back(Vbr), Fbr, sh, m_slate, 'shieldbrace', bevel=0, vis=2)
    return objs, names
