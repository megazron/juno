"""(the nine new forms) PINTSIZE: Marksman Pim's thread, a Mott of the garden world Dew (DESIGN.md section 4, form 24).
An 8 cm person, built here 20 times life size on the pintsize rig (the game draws it at 1/20, Rig.scale). A stocky
marksman in dew-armour: pearl-white plates over black skin (the people's black-and-white), a domed helmet with a dark
sight band, aqua dew beads on the shoulders and helmet that brighten when it harvests (channel 2), eyes (channel 3),
the dew lance in the right hand (a long needle barrel in line with the forearm, its tip on channel 4), and the water
orb, about a third of its height, on a brass yoke behind the shoulders (tail bone; channel 1: its glow is the ammo count).

Built on the Stomat'ri duellist's plated body (onetwo.build with another recipe and the pintsize rig), without its
horns, crest, blade fan, sash and tallies; recoloured, then the Mott's own parts are added."""
import os, math
import numpy as np
import bpy
import bl, parts, mats
import people
from people import recolor, toward, scale_v, drop, wmesh, with_recipe


def sphere(c, r, seg=20, rings=12, squash=1.0):
    prof = [(max(0.0005, r * math.sin(math.pi * i / rings)), -r * math.cos(math.pi * i / rings) * squash) for i in range(rings + 1)]
    V, F = parts.lathe(prof, seg)
    return V + np.asarray(c, float), F


def build():
    import onetwo
    old = with_recipe(onetwo, rig='pintsize', years=38, macro=dict(gender=0.7, muscle=0.85, weight=0.75, proportions=0.6), head=1.18, neck_len=0.8, hand=1.2)
    try: objs, names = onetwo.build()
    finally: onetwo.RECIPE = old
    names = [n for n in names if not n.startswith('fan')]
    objs = drop(objs, r'^(fan|horn|crest|sash|sashtail|tally)')
    build.extra = None
    J = {k: np.array(v) for k, v in people.RIGJ['pintsize']['joints'].items()}
    recolor(objs, [(r'chitin12', toward('#e6efe9', 0.9, keep_v=False)), (r'chitin12', scale_v(1.0)), (r'knuckle', toward('#2a8a84', 0.8)),
                   (r'wrap12', toward('#101a1c', 0.9, keep_v=False)), (r'skin12', toward('#0c1416', 0.8, keep_v=False)), (r'under12', toward('#0c1416', 0.8, keep_v=False))])
    pearl = mats.metal('pearl_p', '#e2ece8', rough=0.32, met=0.0, scratch=0.25, edge='#ffffff')
    dark = mats.plain('band_p', '#0a1012', 0.35)
    brass = mats.metal('brass_p', '#8a6a34', rough=0.4, scratch=0.5, edge='#d8b060')
    orbm = mats.emissive('orb_p', '#2a8f88', ch=1, k=0.9, rough=0.05)
    bead = mats.emissive('bead_p', '#1c5a56', ch=2, k=1.2, rough=0.08)
    tipm = mats.emissive('tip_p', '#1c5a56', ch=4, k=1.4, rough=0.1)
    hd = J['head']
    # the helmet: a pearl dome over the skull with a dark sight band and a short neck guard
    V, F = sphere(hd + np.array([0, 0.115, -0.005]), 0.132, 22, 12)
    keep = V[:, 1] > hd[1] + 0.085
    idx = -np.ones(len(V), int); idx[keep] = np.arange(keep.sum())
    F2 = [[idx[i] for i in f] for f in F if all(keep[i] for i in f)]
    o = wmesh('helmet', V[keep], F2, {'head': 1}, names, pearl); objs.append(parts.solidify(o, 0.012, offset=1.0))
    Vb, Fb = people.ring(hd + np.array([0, 0, -0.005]), 0.136, 0.14, hd[1] + 0.075, hd[1] + 0.1, 26)
    o = wmesh('band', Vb, Fb, {'head': 1}, names, dark); objs.append(parts.solidify(o, 0.008, offset=1.0))
    Vb, Fb = people.ring(hd + np.array([0, 0, -0.01]), 0.13, 0.135, hd[1] + 0.0, hd[1] + 0.08, 22, gap=math.pi * 1.1, flare=-0.08)
    o = wmesh('guard', Vb, Fb, {'head': 1}, names, pearl); objs.append(parts.solidify(o, 0.008, offset=1.0))
    # dew beads: a row along the helmet's comb and three on each shoulder
    for i in range(5):
        q = -0.5 + i * 0.42
        c = hd + np.array([0, 0.115 + 0.137 * math.cos(q), -0.005 + 0.137 * math.sin(q)])
        V, F = sphere(c, 0.017, 10, 6); objs.append(wmesh('bead', V, F, {'head': 1}, names, bead))
    for sd, x in (('L', 1), ('R', -1)):
        a = J['arm' + sd]
        for k in range(3):
            c = a + np.array([x * (0.035 + 0.03 * k), 0.085 - 0.018 * k, 0.03 - 0.045 * k])
            V, F = sphere(c, 0.02 - 0.002 * k, 10, 6); objs.append(wmesh('bead', V, F, {'arm' + sd: 0.6, 'chest': 0.4}, names, bead))
    # the orb on its yoke: two brass arms from the shoulder blades up and back to a ring that cups the water
    tl = J['tail'] + np.array([0, 0.1, 0]); R = 0.26  # (was 0.4: on the GPU the orb read as a second body, as big as the first)
    V, F = sphere(tl, R, 32, 20); objs.append(wmesh('orb', V, F, {'tail': 1}, names, orbm))
    Vr, Fr = parts.lathe([(R * 0.72, -0.03), (R * 0.76, -0.03), (R * 0.76, 0.03), (R * 0.72, 0.03)], 28)
    Vr = Vr + tl + np.array([0, -R * 0.68, 0]); objs.append(wmesh('cup', Vr, Fr, {'tail': 1}, names, brass))
    for x in (1, -1):
        p0 = J['chest'] + np.array([x * 0.1, 0.1, -0.13]); p3 = tl + np.array([x * R * 0.7, -R * 0.68, R * 0.25])
        pts = [p0, p0 + np.array([x * 0.05, 0.0, -0.12]), (p0 + p3) / 2 + np.array([x * 0.06, -0.08, -0.02]), p3]
        Vt, Ft = parts.tube('yoke', pts, [0.022, 0.02, 0.018, 0.016], 8, True)
        t = np.repeat(np.linspace(0, 1, len(pts)), 8)
        Wm = np.zeros((len(Vt), len(names))); Wm[:, names.index('chest')] = 1 - t * 0.5; Wm[:, names.index('tail')] = t * 0.5
        o = parts.mesh_np('yoke', Vt, Ft, Wm, names); o.data.materials.append(brass); objs.append(o)
    # the dew lance: in line with the right forearm, the barrel past the fist, a short stock behind it, a feed tube to the yoke end
    h = J['handR']; d = np.array([0, -1.0, 0])
    pts = [h - d * 0.2, h - d * 0.05, h + d * 0.12, h + d * 0.2, h + d * 0.62, h + d * 0.7]
    Vt, Ft = parts.tube('lance', pts, [0.022, 0.03, 0.03, 0.016, 0.011, 0.004], 10, True)
    objs.append(wmesh('lance', Vt + np.array([0, 0, 0.035]), Ft, {'handR': 1}, names, pearl))
    Vt, Ft = parts.tube('lancering', [h + d * 0.19, h + d * 0.22], [0.024, 0.024], 10, True)
    objs.append(wmesh('lancering', Vt + np.array([0, 0, 0.035]), Ft, {'handR': 1}, names, brass))
    V, F = sphere(h + d * 0.7 + np.array([0, 0, 0.035]), 0.016, 10, 6); objs.append(wmesh('lancetip', V, F, {'handR': 1}, names, tipm))
    return objs, names
