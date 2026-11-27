"""(campaign, region 1 polish) the people of the story and the region-1 bosses, each their own person on the realistic
pipeline (tools/art/real, MakeHuman bodies or my own modelled creatures), not a recoloured form or a scaled enemy:

- hakka   Hakka-Ru, the Ttek master mason whose thread is BRAWNSTONE: an elder woman of red Obb-Rhu stone (not the
          form's grey basalt), lichen in the joints, an amber mortar-heart (her own, not the Spindle's green), a mason's
          shawl knotted at the chest, a plumb bob on a cord. The form's body plan (the brawn rig), older and leaner.
- ixa     Champion Ixa Varr of the Stomat'ri: a reigning champion in bronze-red plates with white-gold tallies, a
          crimson champion's sash and a crest of blade plates that stands open (a won bout). The onetwo rig.
- oreth   Guildmaster Oreth of the Brachin: an old, heavy master alchemist, a deep violet guild cowl, a long scorched
          leather apron, brass goggles pushed up, grey-blue skin. The uturn rig.
- ennis   Ennis, the Velai courier who crashed on the ferry: a scorched rust-red courier coat, a dented plate, a torn
          sail-mantle, the courier's seal dark. The airmail rig.
- sevh    Prime Conservator Ilo Sevh of the Lacquer: tall, gaunt, an old woman's severe face, ivory-gold lacquer (not
          the soldiers' oxblood), a floor-length archivist's robe, a tall gold halo-crown behind the head; no mask, tank
          or lance. The varnisher rig.
- corr    Varnish Knight Corr: a heavy knight in black-and-gold lacquer, a 2.4 m lance, domed pauldrons, a crest, a
          long cape; no tank. The varnisher rig (the boss is drawn 1.55x).
- alpha   Gloss Alpha: a lacquer hound grown into a pack leader: crimson-black coat, a mane of lacquer shards round the
          neck, a ridge of spines down the back, a bladed tail. The hound rig (drawn 1.7x).
- brack   Foreman Brack: a Halcyon Shellback captain: hazard-orange foreman's tabard and stripes on the shell, a
          helmet crest, a shoulder work-lamp (channel 1 with the visor), a heavier tower shield rim. The shell rig.

Each builder runs the people's own builder with a different recipe (age, build), recolours its materials by rules and
adds the person's own parts, weighted to the same 18 joints."""
import os, re, math, json, colorsys
import numpy as np
import bpy
import bl, parts, mats

RIGJ = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'rigs.json')))
RIG_OF = {'kite': 'kite', 'hakka': 'brawn', 'ixa': 'onetwo', 'oreth': 'uturn', 'ennis': 'airmail', 'sevh': 'varnisher', 'corr': 'varnisher', 'alpha': 'hound', 'brack': 'shell'}


# ------------------------------------------------------------------ colour rules over every material's node tree
def _hex(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
def lin(c): return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
def srgb(c): return tuple(12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055 for x in c)
def toward(target, k=1.0, keep_v=True):
    """recolour: the hue and saturation of `target`, the value of the source (so the material's light and dark stay)"""
    th, ts, tv = colorsys.rgb_to_hsv(*_hex(target))
    def f(c):
        h, s, v = colorsys.rgb_to_hsv(*srgb(c))
        nh = th; ns = s + (ts - s) * k; nv = v if keep_v else v + (tv - v) * k
        r = colorsys.hsv_to_rgb(nh, ns, nv)  # the target's hue always (a grey source has no hue to blend from)
        return lin(r)
    return f
def scale_v(m):
    def f(c):
        h, s, v = colorsys.rgb_to_hsv(*srgb(c)); return lin(colorsys.hsv_to_rgb(h, s, min(1, v * m)))
    return f
def recolor(objs, rules):
    seen = set()
    for o in objs:
        for m in o.data.materials:
            if m is None or m.name in seen or not m.use_nodes: continue
            seen.add(m.name)
            fs = [f for pat, f in rules if re.search(pat, m.name)]
            if not fs: continue
            for nd in m.node_tree.nodes:
                cols = []
                for s in nd.inputs:
                    if s.type == 'RGBA' and not s.is_linked: cols.append(s)
                if nd.type == 'RGB': cols.append(nd.outputs[0])
                for s in cols:
                    c = tuple(s.default_value)[:3]
                    for f in fs: c = f(c)
                    s.default_value = (*c, 1.0)
                if nd.type == 'VALTORGB':
                    for e in nd.color_ramp.elements:
                        c = tuple(e.color)[:3]
                        for f in fs: c = f(c)
                        e.color = (*c, 1.0)


def drop(objs, pat):
    keep = []
    for o in objs:
        if re.search(pat, o.name): bpy.data.objects.remove(o, do_unlink=True)
        else: keep.append(o)
    return keep


def wmesh(name, V, F, wts, names, mat):
    W = np.zeros((len(V), len(names)))
    for k, x in wts.items(): W[:, names.index(k)] = x
    o = parts.mesh_np(name, np.asarray(V, float), F, W, names); o.data.materials.append(mat); return o


def with_recipe(mod, **kw):
    old = mod.RECIPE; mod.RECIPE = dict(old, **kw)
    if 'macro' in kw: mod.RECIPE['macro'] = dict(old['macro'], **kw['macro'])
    return old


def ring(c, rx, rz, y0, y1, n=24, gap=0.0, flare=0.0):
    """a band round a body section (open at the front by `gap` radians)"""
    V, F = [], []
    for i, y in enumerate((y0, y1)):
        for k in range(n):
            q = -math.pi + gap / 2 + (2 * math.pi - gap) * k / (n - 1)
            fl = 1 + flare * i
            V.append((c[0] + math.sin(q) * rx * fl, y, c[2] - math.cos(q) * rz * fl))
    for k in range(n - 1): F.append([k, k + 1, n + k + 1, n + k])
    return np.array(V), F


# ------------------------------------------------------------------ the people
def hakka():
    import brawn
    old = with_recipe(brawn, years=70, macro=dict(gender=0.15, muscle=0.75, weight=0.6, proportions=0.4), head=1.15, chest_w=(1.85, 1.2), waist_w=(1.6, 1.2), neck_w=1.8)
    try: objs, names = brawn.build()
    finally: brawn.RECIPE = old
    hakka.extra = getattr(brawn.build, 'extra', None)
    J = {k: np.array(v) for k, v in RIGJ['brawn']['joints'].items()}
    # red Obb-Rhu stone, the mortar-heart amber, the tabard ochre, the bronze darker with age
    recolor(objs, [(r'basalt|dressed|slab', toward('#7a4434', 0.6)), (r'mortar|window|mark|eyeglow|seam', toward('#ffae3a', 1.0)),
                   (r'tabard', toward('#7a5a2a', 0.9)), (r'bronze', scale_v(0.8)), (r'iron', toward('#4a3a30', 0.4))])
    # a mason's shawl: a heavy wool band round the shoulders, knotted at the chest, the ends falling to the belt
    shawl = mats.cloth('shawl_h', '#5a3a26', weave=160.0, rough=0.92, worn='#7a5638')
    c = J['chest'] + np.array([0, 0.55, 0])
    for sx in (1, -1):
        p0 = c + np.array([sx * 0.14, -0.02, 0.58]); pts = [p0 + np.array([sx * 0.02 * i, -0.17 * i, 0.04 * i]) for i in range(6)]
        V, F = parts.tube('shawlend', pts, [0.07, 0.075, 0.075, 0.07, 0.065, 0.06], 8, True, flat=0.35)
        objs.append(wmesh('shawlend', V, F, {'chest': 0.7, 'spine': 0.3}, names, shawl))
    # a plumb bob on a cord at the belt (the mason's tool)
    hip = J['hips'] + np.array([0.48, -0.05, 0.3])
    V, F = parts.tube('cord_h', [hip, hip + np.array([0.02, -0.35, 0.02])], [0.008, 0.008], 6, True)
    objs.append(wmesh('cord_h', V, F, {'hips': 1}, names, mats.leather('cordm_h', '#3a2a1a')))
    V, F = parts.lathe([(0.001, 0.0), (0.05, -0.04), (0.055, -0.1), (0.001, -0.2)], 14)
    objs.append(wmesh('bob_h', V + hip + np.array([0.02, -0.35, 0.02]), F, {'hips': 1}, names, brawn.bronze_mat()))
    return objs, names


def ixa():
    import onetwo
    old = with_recipe(onetwo, years=34, macro=dict(gender=0.0, muscle=0.75, weight=0.25))
    try: objs, names = onetwo.build()
    finally: onetwo.RECIPE = old
    ixa.extra = getattr(onetwo.build, 'extra', None)
    J = {k: np.array(v) for k, v in RIGJ['onetwo']['joints'].items()}
    recolor(objs, [(r'chitin12|fan12', toward('#6a4030', 0.45)), (r'knuckle', toward('#e0c080', 0.7)), (r'sash12', toward('#a01c2a', 0.8)),
                   (r'wrap12', toward('#e8e0cc', 0.6)), (r'tally', toward('#ffe08a', 1.0)), (r'skin12', toward('#4a3a3a', 0.5))])
    # the champion's half-cape from the left shoulder (a won belt), crimson with a gold hem
    cape = mats.cloth('cape_i', '#7a101a', weave=520.0, rough=0.7, worn='#a0202c')
    sh = J['armL'] + np.array([0.04, 0.06, 0])
    grid = []
    for i in range(9):
        t = i / 8
        row = []
        for k in range(7):
            u = k / 6
            row.append(sh + np.array([-0.05 - 0.28 * u * (1 - 0.2 * t), -0.95 * t, -0.12 - 0.1 * t - 0.06 * math.sin(u * math.pi)]))
        grid.append(row)
    V = np.array([p for r in grid for p in r]); F = [[i * 7 + k, i * 7 + k + 1, (i + 1) * 7 + k + 1, (i + 1) * 7 + k] for i in range(8) for k in range(6)]
    tt = np.repeat(np.linspace(0, 1, 9), 7)
    W = {'chest': None}
    Wm = np.zeros((len(V), len(names))); Wm[:, names.index('chest')] = 1 - tt * 0.6; Wm[:, names.index('spine')] = tt * 0.4; Wm[:, names.index('armL')] = 0.0
    o = parts.mesh_np('cape_i', V, F, Wm, names); o.data.materials.append(cape); objs.append(parts.solidify(o, 0.006, offset=1.0))
    return objs, names


def oreth():
    import uturn
    old = with_recipe(uturn, years=68, macro=dict(gender=1.0, muscle=0.4, weight=0.9))
    try: objs, names = uturn.build()
    finally: uturn.RECIPE = old
    oreth.extra = getattr(uturn.build, 'extra', None)
    J = {k: np.array(v) for k, v in RIGJ['uturn']['joints'].items()}
    recolor(objs, [(r'cowl', toward('#3a1e4a', 1.0)), (r'suit', toward('#3a2a20', 0.7)), (r'skin', toward('#5a6a78', 0.7)), (r'vial|tankglass', toward('#7aff3a', 0.4))])
    # the long scorched leather apron from chest to shin
    apron = mats.leather('apron_o', '#4a3020', rough=0.7, hi='#6a4830')
    top = J['chest'][1] + 0.12; bot = J['shinL'][1] - 0.15; zf = 0.2
    V, F = [], []
    for i in range(10):
        t = i / 9; y = top + (bot - top) * t; w = 0.17 + 0.12 * t
        for k in range(6):
            u = k / 5 * 2 - 1; V.append((u * w, y, zf + 0.04 * (1 - u * u) + 0.06 * t))
    F = [[i * 6 + k, (i + 1) * 6 + k, (i + 1) * 6 + k + 1, i * 6 + k + 1] for i in range(9) for k in range(5)]
    V = np.array(V); tt = np.repeat(np.linspace(0, 1, 10), 6)
    Wm = np.zeros((len(V), len(names))); Wm[:, names.index('chest')] = np.clip(1 - tt * 3, 0, 1); Wm[:, names.index('hips')] = np.clip(tt * 3, 0, 1) * (1 - tt * 0.5)
    Wm[:, names.index('thighL')] = tt * 0.25; Wm[:, names.index('thighR')] = tt * 0.25
    Wm /= Wm.sum(1, keepdims=True)
    o = parts.mesh_np('apron_o', V, F, Wm, names); o.data.materials.append(apron); objs.append(parts.solidify(o, 0.006, offset=1.0))
    return objs, names


def ennis():
    import airmail
    old = with_recipe(airmail, years=28, macro=dict(gender=0.4))
    try: objs, names = airmail.build()
    finally: airmail.RECIPE = old
    ennis.extra = getattr(airmail.build, 'extra', None)
    recolor(objs, [(r'coat_a|streamer', toward('#6a2a1a', 0.9)), (r'sail', toward('#c8a080', 0.6)), (r'sail', scale_v(0.7)), (r'steel_a', scale_v(0.7)), (r'skin_a', toward('#7a8a96', 0.4))])
    # scorch: a dark burn over the coat's lower half is in the recolour; the torn sail is cut short (the outer third dropped)
    for o in objs:
        if 'sail' in o.name.lower():
            V = bl.verts(o); far = np.abs(V[:, 0]) > np.percentile(np.abs(V[:, 0]), 75)
            if far.any(): V[far, 1] -= 0.0; V[far] = V[far] * np.array([0.7, 1, 1]) + np.array([0, 0, -0.04]); bl.set_verts(o, V)
    return objs, names


def sevh():
    import varnisher
    old = with_recipe(varnisher, years=64, macro=dict(gender=0.05, muscle=0.3, weight=0.0, height=1.0))
    try: objs, names = varnisher.build()
    finally: varnisher.RECIPE = old
    sevh.extra = getattr(varnisher.build, 'extra', None)
    objs = drop(objs, r'^(tank|tankwin|lance|nozzle|hose|mask|slit)')
    J = {k: np.array(v) for k, v in RIGJ['varnisher']['joints'].items()}
    recolor(objs, [(r'lacquer_v|lacq_under', toward('#b08a4a', 0.8)), (r'lacquer_v', scale_v(1.7)), (r'gold_v', toward('#f0c060', 0.6)), (r'coat_v', toward('#5a4a3a', 0.6)), (r'under_v', toward('#3a2a1a', 0.6))])
    import hound
    gold = hound.gold_mat('halo_s', k=0.9, rough=0.18)
    # the halo-crown: a tall gold ring standing behind the head, with spokes (her office)
    hc = J['head'] + np.array([0, 0.16, -0.11])
    V, F = [], []
    n = 40
    for k in range(n):
        q = 2 * math.pi * k / n
        for (r, z) in ((0.2, 0.0), (0.24, 0.0), (0.24, -0.015), (0.2, -0.015)):
            V.append(hc + np.array([math.cos(q) * r, math.sin(q) * r * 1.25, z]))
    for k in range(n):
        a, b = k * 4, ((k + 1) % n) * 4
        for j in range(4): F.append([a + j, b + j, b + (j + 1) % 4, a + (j + 1) % 4])
    objs.append(wmesh('halo', V, F, {'head': 1.0}, names, gold))
    for k in range(8):
        q = math.pi * (0.1 + 0.8 * k / 7)
        p0 = hc + np.array([math.cos(q) * 0.08, math.sin(q) * 0.1, -0.008]); p1 = hc + np.array([math.cos(q) * 0.21, math.sin(q) * 0.26, -0.008])
        V, F = parts.tube('spoke', [p0, p1], [0.004, 0.006], 6, True)
        objs.append(wmesh('spoke', V, F, {'head': 1.0}, names, gold))
    # the archivist's robe: a long fall from the chest to the floor over the coat skirt
    robe = mats.cloth('robe_s', '#cfc4ae', weave=700.0, rough=0.6, worn='#e8e0cc')
    c = J['chest'] + np.array([0, 0.1, 0])
    V, F = [], []
    nr, nu = 12, 26
    for i in range(nr):
        t = i / (nr - 1); y = c[1] - (c[1] - 0.03) * t; rx = 0.2 + 0.2 * t ** 0.8; rz = 0.15 + 0.17 * t ** 0.8
        for k in range(nu):
            q = -math.pi * 0.985 + 1.97 * math.pi * k / (nu - 1)
            V.append((math.sin(q) * rx * (1 + 0.04 * math.sin(k * 1.7) * t), y, -math.cos(q) * rz))
    for i in range(nr - 1):
        for k in range(nu - 1): F.append([i * nu + k, i * nu + k + 1, (i + 1) * nu + k + 1, (i + 1) * nu + k])
    V = np.array(V); tt = np.repeat(np.linspace(0, 1, nr), nu)
    Wm = np.zeros((len(V), len(names))); Wm[:, names.index('chest')] = np.clip(1 - tt * 2.5, 0, 1); Wm[:, names.index('hips')] = 1 - np.clip(1 - tt * 2.5, 0, 1)
    o = parts.mesh_np('robe_s', V, F, Wm, names); o.data.materials.append(robe); objs.append(parts.solidify(o, 0.006, offset=1.0))
    return objs, names


def corr():
    import varnisher
    old = with_recipe(varnisher, years=40, macro=dict(gender=1.0, muscle=1.0, weight=0.5, height=1.0))
    try: objs, names = varnisher.build()
    finally: varnisher.RECIPE = old
    corr.extra = getattr(varnisher.build, 'extra', None)
    objs = drop(objs, r'^(tank|tankwin|hose|lance|nozzle)')
    J = {k: np.array(v) for k, v in RIGJ['varnisher']['joints'].items()}
    recolor(objs, [(r'lacquer_v|lacq_under', toward('#101012', 0.9)), (r'coat_v', toward('#4a0c12', 1.0))])
    import hound
    gold = hound.gold_mat('gold_c', k=0.8, rough=0.2)
    lac = varnisher.lacquer_mat('lacq_c', gold=False)
    # domed pauldrons with a gold rim
    for s, sx in (('L', 1), ('R', -1)):
        V, F = parts.lathe([(0.001, 0.12), (0.1, 0.1), (0.15, 0.04), (0.16, -0.03), (0.155, -0.05)], 22)
        objs.append(wmesh('pauldron' + s, V * np.array([1, 0.9, 1.1]) + J['arm' + s] + np.array([sx * 0.04, 0.02, 0]), F, {'arm' + s: 0.6, 'chest': 0.4}, names, lac))
        V, F = parts.lathe([(0.158, -0.035), (0.166, -0.035), (0.166, -0.06), (0.158, -0.06)], 22)
        objs.append(wmesh('rim' + s, V * np.array([1, 0.9, 1.1]) + J['arm' + s] + np.array([sx * 0.04, 0.02, 0]), F, {'arm' + s: 0.6, 'chest': 0.4}, names, gold))
    # the crest: a gold blade fin over the helm, front to back
    hc = J['head'] + np.array([0, 0.2, 0])
    V = [hc + np.array([0, 0, 0.12]), hc + np.array([0, 0.14, 0.02]), hc + np.array([0, 0.1, -0.2]), hc + np.array([0, -0.02, -0.18])]
    V = np.array([v + np.array([dx, 0, 0]) for dx in (-0.008, 0.008) for v in V]); F = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
    objs.append(wmesh('crest', V, F, {'head': 1}, names, gold))
    # the lance: 2.4 m, held in the right hand along the forearm line, a vamplate (hand guard) and a long gold point
    hR = J['handR']; d = np.array([0, -0.15, 1.0]); d /= np.linalg.norm(d)
    base = hR - d * 0.7
    V, F = parts.lathe([(0.025, 0.0), (0.03, 0.6), (0.11, 0.66), (0.12, 0.72), (0.05, 0.78), (0.04, 1.6), (0.03, 2.2), (0.001, 2.45)], 16)
    objs.append(wmesh('lance_c', V @ parts.look_R(d).T + base, F, {'handR': 1.0}, names, lac))
    V, F = parts.lathe([(0.032, 1.9), (0.036, 2.0), (0.001, 2.46)], 16)
    objs.append(wmesh('lancetip', V @ parts.look_R(d).T + base, F, {'handR': 1.0}, names, gold))
    # the cape: from the shoulders to the calves
    cape = mats.cloth('cape_c', '#3a080e', weave=420.0, rough=0.7, worn='#5a1018')
    top = J['neck'][1] - 0.06; bot = J['shinL'][1] - 0.1
    V = []
    for i in range(10):
        t = i / 9; y = top + (bot - top) * t; w = 0.22 + 0.2 * t
        for k in range(8):
            u = k / 7 * 2 - 1; V.append((u * w, y, -0.16 - 0.05 * t - 0.04 * (1 - u * u)))
    F = [[i * 8 + k, i * 8 + k + 1, (i + 1) * 8 + k + 1, (i + 1) * 8 + k] for i in range(9) for k in range(7)]
    V = np.array(V); tt = np.repeat(np.linspace(0, 1, 10), 8)
    Wm = np.zeros((len(V), len(names))); Wm[:, names.index('chest')] = 1 - tt * 0.7; Wm[:, names.index('hips')] = tt * 0.7
    o = parts.mesh_np('cape_c', V, F, Wm, names); o.data.materials.append(cape); objs.append(parts.solidify(o, 0.006, offset=1.0))
    return objs, names


def alpha():
    import hound
    objs, names = hound.build()
    alpha.extra = getattr(hound.build, 'extra', None)
    J = {k: np.array(v) for k, v in RIGJ['hound']['joints'].items()}
    recolor(objs, [(r'coat|plate|lacq', toward('#5a0a10', 0.7)), (r'rim_h|tooth', toward('#ffcf60', 0.5)), (r'eye_h', toward('#ff4a1a', 1.0))])
    gold = hound.gold_mat('gold_a', k=0.9, rough=0.2)
    shard = hound.lacquer_coat('shard_a', crack=30.0, gold_k=1.2, rough=0.05, base=('#1a0204', '#5a0a12'), edge=True)
    rng = np.random.default_rng(7)
    # a mane of lacquer shards round the neck, raked back
    nc = J['neck'] + np.array([0, 0.06, 0.02])
    for k in range(22):
        q = math.pi * (-0.95 + 1.9 * k / 21); L = 0.16 + 0.1 * rng.random()
        root = nc + np.array([math.sin(q) * 0.15, math.cos(q) * 0.13 + 0.02, -0.02])
        dirv = np.array([math.sin(q) * 0.5, math.cos(q) * 0.6 + 0.3, -1.0]); dirv /= np.linalg.norm(dirv)
        V, F = parts.lathe([(0.03, 0.0), (0.02, L * 0.5), (0.001, L)], 6)
        objs.append(wmesh('mane', V @ parts.look_R(dirv).T + root, F, {'neck': 0.7, 'chest': 0.3}, names, shard))
    # spines down the back, tallest over the shoulders
    for k in range(9):
        t = k / 8; p = J['chest'] * (1 - t) + J['hips'] * t + np.array([0, 0.24 - 0.04 * t, 0])
        L = 0.24 * (1 - 0.6 * t) + 0.05
        dirv = np.array([0, 1.0, -0.6]); dirv /= np.linalg.norm(dirv)
        V, F = parts.lathe([(0.035, 0.0), (0.02, L * 0.6), (0.001, L)], 6)
        objs.append(wmesh('spine', V @ parts.look_R(dirv).T + p, F, {'chest': 1 - t, 'hips': t}, names, gold if k % 3 == 0 else shard))
    # the bladed tail tip
    tl = J['tail'] + np.array([0, 0.1, -0.32])
    V = np.array([tl + np.array([0, 0.0, 0]), tl + np.array([0, 0.09, -0.08]), tl + np.array([0, 0.02, -0.28]), tl + np.array([0, -0.06, -0.06])])
    V = np.array([v + np.array([dx, 0, 0]) for dx in (-0.01, 0.01) for v in V]); F = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
    objs.append(wmesh('tailblade', V, F, {'tail': 1}, names, gold))
    return objs, names


def brack():
    import shell
    objs, names = shell.build()
    brack.extra = getattr(shell.build, 'extra', None)
    J = {k: np.array(v) for k, v in RIGJ['shell']['joints'].items()}
    recolor(objs, [(r'gun_s', toward('#d8741a', 0.9)), (r'gun_s', scale_v(1.6)), (r'strip_s|seam_s', toward('#ffb02a', 0.9))])
    # a foreman's helmet crest and a shoulder work-lamp (glows with the visor, channel 1)
    hz = mats.metal('crest_b', '#2a2c30', rough=0.4, edge='#d0a040')
    hc = J['head'] + np.array([0, 0.3, 0])
    V, F = parts.lathe([(0.001, 0.0), (0.05, 0.0), (0.045, 0.12), (0.001, 0.14)], 10)
    objs.append(wmesh('crest_b', V * np.array([0.6, 1, 2.4]) + hc, F, {'head': 1}, names, hz))
    lp = J['armR'] + np.array([-0.06, 0.2, 0.12])
    V, F = parts.lathe([(0.001, 0.0), (0.07, 0.0), (0.08, 0.1), (0.001, 0.11)], 14)
    objs.append(wmesh('lamp_b', V @ parts.look_R(np.array([0, -0.2, 1.0]) / np.linalg.norm([0, -0.2, 1.0])).T + lp, F, {'chest': 1}, names, hz))
    V, F = parts.lathe([(0.001, 0.105), (0.07, 0.105), (0.07, 0.112), (0.001, 0.112)], 14)
    objs.append(wmesh('lamplens', V @ parts.look_R(np.array([0, -0.2, 1.0]) / np.linalg.norm([0, -0.2, 1.0])).T + lp, F, {'chest': 1}, names, mats.emissive('lamp_b_e', '#fff0c0', ch=1, k=2.0, rough=0.05)))
    return objs, names


def kite():
    """(campaign 1-3) the Kite Drone: a Halcyon flyer. A tapered gloss-white fuselage with slate seams and a hazard
    stripe, a lamp eye under the nose (channel 1), two kite wings of taut cream sailcloth on slate spars (on the arm
    bones, so they bank and tuck), and a ducted fan at the tail."""
    R = RIGJ['kite']; names = list(R['joints'].keys()); J = {k: np.array(v) for k, v in R['joints'].items()}
    objs = []
    white = mats.metal('kite_w', '#d8d4cc', rough=0.3, met=0.0, scratch=0.2, edge='#f0ece4')
    slate = mats.metal('kite_s', '#2a2e34', rough=0.45, scratch=0.2, edge='#6a7078')
    sail = mats.cloth('kite_sail', '#d8ccb0', weave=900.0, rough=0.75, worn='#e8dcc0')
    stripe = mats.plain('kite_o', '#d86a1a', 0.45)
    eye = mats.emissive('kite_eye', '#0c3532', ch=1, k=1.6, rough=0.05)
    fwd = np.array([0, 0, 1.0])
    V, F = parts.lathe([(0.001, -0.3), (0.06, -0.26), (0.1, -0.12), (0.11, 0.05), (0.09, 0.2), (0.05, 0.3), (0.001, 0.34)], 20)
    V = V[:, [0, 2, 1]] * np.array([1, 0.8, 1]); F = [f[::-1] for f in F]
    objs.append(wmesh('fuselage', V, F, {'hips': 1}, names, white))
    V, F = parts.lathe([(0.112, -0.02), (0.116, -0.02), (0.116, 0.03), (0.112, 0.03)], 20)
    V = V[:, [0, 2, 1]] * np.array([1, 0.8, 1]); objs.append(wmesh('stripe', V, F, {'hips': 1}, names, stripe))
    V, F = parts.lathe([(0.001, 0.0), (0.04, 0.0), (0.045, 0.03), (0.001, 0.04)], 14)
    V = V[:, [0, 2, 1]] + np.array([0, -0.07, 0.2]); objs.append(wmesh('eye', V, F, {'head': 1}, names, eye))
    for sd, x in (('L', 1), ('R', -1)):
        # a kite wing: a quad of sailcloth from the root spar to the tip, swept back, with spars along its edges
        a = J['arm' + sd]; b = J['fore' + sd]; c = J['hand' + sd]
        pts = [a + np.array([0, 0, 0.12]), c + np.array([x * 0.02, 0, 0.05]), c + np.array([-x * 0.05, 0, -0.18]), a + np.array([0, 0, -0.22])]
        mid = (pts[0] + pts[1] + pts[2] + pts[3]) / 4 + np.array([0, 0.03, 0])
        V = np.array(pts + [mid]); F = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]]
        if x < 0: F = [f[::-1] for f in F]
        Wm = np.zeros((len(V), len(names))); Wm[[0, 3], names.index('arm' + sd)] = 1; Wm[[1, 2], names.index('fore' + sd)] = 1; Wm[4, names.index('arm' + sd)] = 0.5; Wm[4, names.index('fore' + sd)] = 0.5
        o = parts.mesh_np('wing' + sd, V, F, Wm, names); o.data.materials.append(sail); objs.append(parts.solidify(o, 0.004, offset=0.0))
        for p0, p1, j0, j1 in ((pts[0], pts[1], 'arm', 'fore'), (pts[1], pts[2], 'fore', 'fore'), (pts[3], pts[2], 'arm', 'fore'), (a, b, 'arm', 'fore')):
            Vt, Ft = parts.tube('spar', [p0, (p0 + p1) / 2, p1], [0.008, 0.008, 0.007], 6, True)
            Wt = np.zeros((len(Vt), len(names))); n6 = len(Vt)
            Wt[:, names.index(j0 + sd)] = np.linspace(1, 0, n6) if j0 != j1 else 1; Wt[:, names.index(j1 + sd)] += np.linspace(0, 1, n6) if j0 != j1 else 0
            o = parts.mesh_np('spar', Vt, Ft, Wt, names); o.data.materials.append(slate); objs.append(o)
    # the ducted fan at the tail: a ring and four blades on the tail bone (it spins in the game)
    tl = J['tail']
    V, F = parts.lathe([(0.11, -0.04), (0.13, -0.04), (0.13, 0.04), (0.11, 0.04)], 24); V = V[:, [0, 2, 1]] + tl
    objs.append(wmesh('duct', V, F, {'hips': 1}, names, slate))
    for k in range(4):
        q = k * math.pi / 2
        V = np.array([tl + np.array([0, 0, 0]), tl + np.array([math.cos(q) * 0.105, math.sin(q) * 0.105, 0.01]), tl + np.array([math.cos(q + 0.4) * 0.105, math.sin(q + 0.4) * 0.105, -0.01])])
        o = wmesh('blade', V, [[0, 1, 2]], {'tail': 1}, names, white); objs.append(parts.solidify(o, 0.004, offset=0.0))
    return objs, names


BUILDERS = dict(kite=kite, hakka=hakka, ixa=ixa, oreth=oreth, ennis=ennis, sevh=sevh, corr=corr, alpha=alpha, brack=brack)
