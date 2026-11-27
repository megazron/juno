# Character builders, part A: Juno, BRAWNSTONE, 1-2 (RUSH HOUR is in build.py). Rig space: X left, Y up, Z forward.
import math
from mathutils import Vector as V
from blib import Model

def both(fn):
    for side, sx in (('L', 1), ('R', -1)): fn(side, sx)


# ====================================================================== JUNO: an 11-year-old boy (step 3 redesign)
# Owner: "the main character looks basic". The step-3 look is a dark, high-contrast manhwa style (my own design):
# a sharp silhouette from spiky ink hair, a high angular collar and a long split jacket tail; layered dark clothes;
# one signature colour, the Spindle's acid green (owner: green and black theme), in the jacket piping and his eyes (glow channels 3, 4).
def human():
    m = Model('human'); J = m.J
    SKIN, SKIN2, HAIR, HAIR2 = '#8a5a3c', '#6e432b', '#0b0d0c', '#17382a'
    COAT, COAT2, INNER, PANTS, SHOE, SOLE, INK, CYAN = '#2d3431', '#1c221f', '#1a4430', '#232826', '#2a2f2d', '#4f5652', '#050706', '#39ff88'
    # (step 4) owner: the shoes and piping glowed too much (he read as green outlines on a black shape): the piping
    # glows at a third of its old strength, the soles are dark, and only a thin side flash on each shoe glows at all
    PIPE = dict(ch=3, gs=0.32)
    hd = J['head'] + V((0, 0.115, 0.012))
    from anat import scale_parts
    i_head = len(m.parts)
    # head: a kid's head, a touch narrower at the jaw
    m.add(m.metaballs([(hd, 0.118, (0.95, 1.05, 0.98)), (hd + V((0, -0.06, 0.03)), 0.08, (0.95, 0.8, 0.9))], res=0.012), SKIN, 'head', pat='skin')
    both(lambda s, sx: m.add(m.sphere(hd + V((sx * 0.116, -0.005, -0.005)), 0.026, 10, 8, scale=(0.6, 1, 0.9)), SKIN2, 'head', pat='skin'))
    m.add(m.sphere(hd + V((0, -0.028, 0.12)), 0.015, 10, 8, scale=(0.9, 0.9, 1.1)), SKIN2, 'head', pat='skin')
    # eyes: sharp almond shapes, a cyan iris that glows (channel 4), a dark pupil, a white catch light; angled brows
    def eye(s, sx):
        c = hd + V((sx * 0.045, 0.01, 0.106))
        m.add(m.sphere(c, 0.027, 16, 10, scale=(1.1, 0.5, 0.32), rot=(0, 0, sx * -8)), '#f4f1ea', 'head')
        m.add(m.sphere(c + V((sx * -0.004, -0.001, 0.007)), 0.0155, 12, 8, scale=(0.95, 1.0, 0.4)), '#1a8a4a', 'head', ch=4, gs=0.9)
        m.add(m.sphere(c + V((sx * -0.004, -0.001, 0.011)), 0.0065, 8, 6, scale=(1, 1.2, 0.5)), INK, 'head')
        m.add(m.sphere(c + V((sx * 0.003, 0.005, 0.013)), 0.0035, 6, 4), '#ffffff', 'head', ch=2, gs=0.5)
        m.add(m.box(c + V((0, 0.018, 0.004)), (0.068, 0.008, 0.012), rot=(0, 0, sx * -8)), INK, 'head')                  # upper lid line
        m.add(m.box(c + V((sx * 0.002, 0.042, 0.0)), (0.062, 0.012, 0.014), rot=(0, 0, sx * 16)), HAIR, 'head')          # brow, angled down in
    both(eye)
    m.add(m.box(hd + V((0.004, -0.062, 0.104)), (0.04, 0.006, 0.01), rot=(0, 0, 6)), '#3a1a12', 'head')                    # a set mouth, a half smirk
    # hair: spiky ink clumps swept back and up, a fringe of points over the brow, a cool sheen (HAIR2) on the top clumps
    m.add(m.metaballs([(hd + V((0, 0.035, -0.012)), 0.128, (1.0, 0.9, 1.05))], res=0.014), HAIR, 'head', pat='hair')
    import random; rnd = random.Random(11)
    spikes = []
    for i in range(9):  # crown, swept back
        a_ = (i - 4) / 4 * 1.1
        spikes.append((hd + V((math.sin(a_) * 0.09, 0.1 - abs(a_) * 0.03, -0.03 - math.cos(a_) * 0.02)), V((math.sin(a_) * 0.5, 0.75, -0.9)), 0.05, 0.2 + rnd.uniform(-0.03, 0.04)))
    for i in range(6):  # back of the head, down and out
        a_ = (i - 2.5) / 2.5 * 1.2
        spikes.append((hd + V((math.sin(a_) * 0.1, 0.0, -0.08)), V((math.sin(a_) * 0.7, -0.15, -1.0)), 0.045, 0.15))
    for x, l, tilt in ((-0.07, 0.11, -0.4), (-0.025, 0.14, -0.1), (0.03, 0.13, 0.25), (0.075, 0.09, 0.5)):  # fringe points
        spikes.append((hd + V((x, 0.085, 0.07)), V((tilt * 0.4, -0.55, 0.6)), 0.032, l))
    for sx in (1, -1):  # side locks over the ears
        spikes.append((hd + V((sx * 0.11, 0.04, 0.0)), V((sx * 0.5, -1.0, 0.1)), 0.03, 0.11))
    for k, (base, d, r, l) in enumerate(spikes):
        d = d.normalized(); tip = base + d * l
        l *= 1.3; r *= 1.15; tip = base + d * l
        m.add(m.cyl((base + tip) / 2, r, l, r2=0.002, seg=6, rot=_rot_to(d)), HAIR2 if k < 9 and k % 2 == 0 else HAIR, 'head', pat='hair', hard=True)
    # (step 4) a bigger head and face so it reads at game distance (the shader also gives skin a camera-side fill)
    scale_parts(m, i_head, J['head'] + V((0, 0.02, 0.0)), 1.17)
    m.add(m.capsule(J['neck'] + V((0, -0.04, -0.005)), J['neck'] + V((0, 0.08, 0.005)), 0.044), SKIN, ['chest', 'neck', 'head'], pat='skin')
    # inner layer: a dark hoodie, its hood folded flat at the back of the collar
    m.add(m.lathe([(0.0, 0.66), (0.15, 0.665), (0.152, 0.8), (0.15, 0.95), (0.158, 1.08), (0.14, 1.17), (0.06, 1.2), (0.0, 1.205)], 20), INNER, ['hips', 'spine', 'chest'], pat='cloth')
    # the open jacket: two angular front panels, a back panel, and a long split tail that flares behind (silhouette)
    jk = m.lathe([(0.0, 0.72), (0.172, 0.72), (0.178, 0.8), (0.168, 0.92), (0.172, 1.04), (0.185, 1.12), (0.16, 1.18), (0.07, 1.215), (0.0, 1.22)], 22)
    jk.data.transform(__import__('mathutils').Matrix.Diagonal((1, 0.76, 1, 1)))
    m.add(jk, COAT, ['hips', 'spine', 'chest'], pat='cloth')
    for sx in (1, -1):
        # lapel: a sharp triangle folded open over the chest, cyan piping on its edge
        m.add(m.extrude([(0, 0), (sx * 0.075, 0.2), (sx * 0.02, 0.24)], 0.012, at=J['chest'] + V((sx * 0.02, -0.02, 0.13)), rot=(-6, 0, 0), bevel=0.003), COAT2, 'chest', hard=True)
        m.add(m.tube([J['chest'] + V((sx * 0.02, -0.02, 0.138)), J['chest'] + V((sx * 0.095, 0.18, 0.13)), J['chest'] + V((sx * 0.12, 0.2, 0.11))], [0.006] * 3, 5), CYAN, ['spine', 'chest'], **PIPE)
        # jacket tail: two long angular panels from the waist to the knee, splaying out and back
        tail = m.extrude([(-0.08, 0.0), (0.08, 0.0), (0.11, -0.36), (0.0, -0.5), (-0.06, -0.4)], 0.016, at=J['hips'] + V((sx * 0.07, 0.04, -0.15)), rot=(24, sx * 28, sx * 8), bevel=0.004)
        m.add(tail, COAT, ['hips'], pat='cloth', hard=True)
        m.add(m.tube([J['hips'] + V((sx * 0.07, 0.04, -0.15)) + V((sx * 0.06, -0.03, -0.02)), J['hips'] + V((sx * 0.13, -0.26, -0.26)), J['hips'] + V((sx * 0.08, -0.36, -0.29))], [0.005] * 3, 5), CYAN, ['hips'], **PIPE)
    # the high collar: an angular stand-up ring, open at the front, taller at the back
    col = m.extrude([(-0.12, 0.0), (0.12, 0.0), (0.135, 0.1), (0.0, 0.13), (-0.135, 0.1)], 0.022, at=J['chest'] + V((0, 0.2, -0.075)), rot=(-12, 0, 0), bevel=0.005)
    m.add(col, COAT2, ['chest', 'neck'], pat='cloth', hard=True)
    for sx in (1, -1):
        m.add(m.extrude([(0, 0), (0.09, 0.0), (0.1, 0.1), (0.02, 0.12)], 0.02, at=J['chest'] + V((sx * 0.07, 0.2, 0.0)), rot=(-6, sx * -70, 0), bevel=0.004), COAT2, ['chest', 'neck'], pat='cloth', hard=True)
    m.add(m.tube([J['chest'] + V((x, 0.33 - abs(x) * 0.25, -0.1 + abs(x) * 0.1)) for x in (-0.13, -0.065, 0, 0.065, 0.13)], [0.006] * 5, 5), CYAN, 'chest', **PIPE)
    # a hood folded flat on the back, in the inner colour
    m.add(m.extrude([(-0.1, 0.17), (0.1, 0.17), (0.08, 0.06), (0.0, 0.0), (-0.08, 0.06)], 0.025, at=J['chest'] + V((0, 0.0, -0.118)), rot=(-8, 0, 0), bevel=0.01), INNER, 'chest', pat='cloth')
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        # a hard shoulder panel: a strong shape on the silhouette
        m.add(m.extrude([(-0.06, 0.0), (0.07, 0.0), (0.06, 0.05), (-0.04, 0.06)], 0.13, at=a + V((sx * 0.02, 0.045, 0)), rot=(0, 0, sx * -14), bevel=0.01), COAT2, ['chest', 'arm' + s], pat='cloth', hard=True)
        m.add(m.capsule(a, f + V((0, 0.02, 0)), 0.058, r2=0.054), COAT, ['chest', 'arm' + s, 'fore' + s], pat='cloth')
        m.add(m.capsule(f + V((0, 0.0, 0)), f + V((0, -0.075, 0)), 0.06, r2=0.064), COAT2, ['arm' + s, 'fore' + s], pat='cloth')  # pushed-up sleeve
        m.add(m.tube([f + V((math.cos(t) * 0.064, -0.075, math.sin(t) * 0.064)) for t in [i / 12 * 2 * math.pi for i in range(13)]], [0.005] * 13, 5), CYAN, 'fore' + s, **PIPE)
        m.add(m.capsule(f + V((0, -0.05, 0)), hn + V((0, 0.02, 0)), 0.038, r2=0.033), SKIN, ['fore' + s, 'hand' + s], pat='skin')
        # fingerless glove
        m.add(m.sphere(hn + V((0, -0.045, 0.006)), 0.045, 12, 10, scale=(0.8, 1.15, 1.0)), INNER, 'hand' + s, pat='cloth')
        m.add(m.sphere(hn + V((0, -0.085, 0.012)), 0.032, 10, 8, scale=(0.9, 0.7, 1.0)), SKIN, 'hand' + s, pat='skin')
        m.add(m.sphere(hn + V((sx * -0.01, -0.03, 0.04)), 0.017, 8, 6, scale=(1, 1.4, 1)), SKIN2, 'hand' + s, pat='skin')
    both(arm)
    # the Spindle: a clay whorl threaded on a braided cord round the left wrist, its axis ALONG the forearm like a bead on a
    # thread (not a flat disc facing out: owner, no dial or watch-face shapes); thread wound in grooves round its waist glows
    # green (channel 2), the cord's knot glows (channel 1)
    w = J['foreL'] + V((0.05, -0.15, 0.0))
    m.add(m.lathe([(0.0, -0.045), (0.022, -0.045), (0.045, -0.012), (0.05, 0.0), (0.045, 0.012), (0.022, 0.045), (0.0, 0.045)], 16), '#7a3a2a', 'foreL', pat='crackle', pv=1.0)
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((w.x, -w.z, w.y)))
    for dy in (-0.012, 0.0, 0.012):
        m.add(m.tube([w + V((math.cos(t) * 0.051, dy, math.sin(t) * 0.051)) for t in [i / 14 * 2 * math.pi for i in range(15)]], [0.0045] * 15, 5), '#d8ffe6', 'foreL', ch=2, gs=1.0)
    for dy in (-0.06, 0.06):  # the braided cord: two twisted strands round the wrist above and below the whorl
        for ph in (0.0, math.pi):
            m.add(m.tube([J['foreL'] + V((math.cos(t) * 0.043, -0.15 + dy * 0.5 + math.sin(t * 3 + ph) * 0.004, math.sin(t) * 0.043)) for t in [i / 16 * 2 * math.pi for i in range(17)]], [0.0055] * 17, 5), INK if ph else '#2a5a3a', 'foreL')
    m.add(m.sphere(w + V((-0.012, 0.06, 0.0)), 0.012, 8, 6), '#d8ffe6', 'foreL', ch=1, gs=1.0)  # the knot
    # tapered dark trousers to mid-shin, a knee panel, high-top shoes
    m.add(m.lathe([(0.0, 0.62), (0.15, 0.62), (0.158, 0.7), (0.15, 0.76), (0.0, 0.77)], 18), PANTS, ['hips'], pat='cloth')
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t + V((0, -0.02, 0)), k + V((0, 0.03, 0)), 0.074, r2=0.062), PANTS, ['hips', 'thigh' + s, 'shin' + s], pat='cloth')
        m.add(m.capsule(k + V((0, 0.03, 0)), f + V((0, 0.17, 0)), 0.06, r2=0.048), PANTS, ['thigh' + s, 'shin' + s, 'foot' + s], pat='cloth')
        m.add(m.box(k + V((0, 0.02, 0.055)), (0.1, 0.09, 0.02), rot=(-6, 0, 0), bevel=0.006), INNER, ['shin' + s], hard=True)
        UP = SHOE
        m.add(m.box(f + V((0, 0.062, 0.045)), (0.1, 0.075, 0.24), bevel=0.03, seg=3), UP, 'foot' + s, pat='cloth')
        m.add(m.box(f + V((0, 0.115, -0.02)), (0.098, 0.11, 0.13), bevel=0.03, seg=3), UP, ['shin' + s, 'foot' + s], pat='cloth')
        m.add(m.box(f + V((0, 0.012, 0.05)), (0.108, 0.026, 0.275), bevel=0.01), SOLE, 'foot' + s)
        m.add(m.box(f + V((0, 0.03, 0.05)), (0.11, 0.008, 0.278)), '#16231c', 'foot' + s)
        m.add(m.box(f + V((sx * 0.051, 0.075, 0.02)), (0.004, 0.03, 0.1), rot=(-18, 0, 0)), CYAN, 'foot' + s, ch=3, gs=0.25)
        for i in range(3): m.add(m.box(f + V((0, 0.1 + i * 0.016, 0.105 - i * 0.03)), (0.062, 0.008, 0.014), rot=(-30, 0, 0)), SOLE, 'foot' + s)
    both(leg)
    return m


def _rot_to(d):
    """Euler degrees (rig XYZ) that turn +Y onto the direction d"""
    from mathutils import Vector
    q = Vector((0, 1, 0)).rotation_difference(Vector((d.x, d.y, d.z)))
    e = q.to_euler('XYZ')
    return (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))


# ====================================================================== BRAWNSTONE: a walking brick arch
def brawn():
    m = Model('brawn'); J = m.J
    BRICK, BRICK2, STONE, STONE2, FRAME, IRON = '#a8432b', '#8e3522', '#d8b48a', '#bf9a72', '#3a1408', '#3b4048'
    ch, hp, hd = J['chest'], J['hips'], J['head']
    # the body: a broad brick block with bridge shoulders; brick pattern (pv = mortar strength)
    body = m.box(ch + V((0, 0.5, 0)), (1.62, 1.08, 0.92), bevel=0.14, seg=3)
    m.add(body, BRICK, ['spine', 'chest'], pat='brick', pv=1.0)
    both(lambda s, sx: m.add(m.sphere(ch + V((sx * 0.72, 0.98, -0.04)), 0.42, 22, 14, scale=(1.0, 0.86, 1.0)), BRICK, 'chest', pat='brick', pv=1.0))
    # a stone cornice under the shoulders and a coping slab on top, a keystone over the doorway head
    m.add(m.box(ch + V((0, 1.07, 0)), (1.3, 0.1, 0.84), bevel=0.03), STONE, 'chest', hard=True)
    m.add(m.box(ch + V((0, 0.0, 0)), (1.7, 0.1, 0.98), bevel=0.03), STONE, ['spine', 'chest'], hard=True)
    m.add(m.extrude([(-0.16, 0), (0.16, 0), (0.11, 0.22), (-0.11, 0.22)], 0.2, at=hd + V((0, 0.5, 0.12)), bevel=0.015), STONE, 'head', hard=True)
    # windows: rows front and back, deep frames, glowing panes (channel 1 = Spark), stone sills
    for zf in (1, -1):
        for (x, y) in [(-0.5, 0.78), (0, 0.78), (0.5, 0.78), (-0.5, 0.36), (0.5, 0.36)]:
            c = ch + V((x, y, zf * 0.462))
            m.add(m.box(c, (0.28, 0.26, 0.05), bevel=0.012), FRAME, 'chest', hard=True)
            m.add(m.box(c + V((0, 0, zf * 0.022)), (0.22, 0.2, 0.012)), '#5a2a10', 'chest', ch=1, gs=1.0)
            m.add(m.box(c + V((0, 0, zf * 0.03)), (0.02, 0.2, 0.012)), FRAME, 'chest')
            m.add(m.box(c + V((0, 0, zf * 0.03)), (0.22, 0.02, 0.012)), FRAME, 'chest')
            m.add(m.box(c + V((0, -0.15, zf * 0.035)), (0.32, 0.04, 0.08), bevel=0.008), STONE, 'chest', hard=True)
    # the shoulder chimneys: brick stacks with stone caps; the inside glows with heat (channel 3)
    def chim(s, sx):
        c = ch + V((sx * 0.7, 1.42, -0.2))
        m.add(m.box(c, (0.26, 0.42, 0.26), bevel=0.02), BRICK2, 'chest', pat='brick', pv=1.0)
        m.add(m.box(c + V((0, 0.23, 0)), (0.33, 0.06, 0.33), bevel=0.012), STONE, 'chest', hard=True)
        m.add(m.box(c + V((0, 0.255, 0)), (0.17, 0.02, 0.17)), '#2a0a04', 'chest', ch=3, gs=1.0)
    both(chim)
    # the head is a lit doorway: an arched door in a small brick block
    hb = hd + V((0, 0.24, 0))
    m.add(m.box(hb, (0.46, 0.5, 0.42), bevel=0.05), BRICK2, 'head', pat='brick', pv=1.0)
    arc = lambda r: [(math.cos(a) * r, 0.06 + math.sin(a) * r) for a in [i / 10 * math.pi for i in range(11)]]
    door = m.extrude([(-0.1, -0.17), (0.1, -0.17)] + arc(0.1), 0.03, at=hb + V((0, 0.0, 0.205)))
    m.add(door, '#5a2a10', 'head', ch=2, gs=1.0)
    m.add(m.extrude([(-0.13, -0.2), (0.13, -0.2)] + arc(0.13), 0.02, at=hb + V((0, 0.0, 0.196))), FRAME, 'head')
    m.add(m.box(hb + V((0, -0.215, 0.22)), (0.3, 0.04, 0.08), bevel=0.01), STONE, 'head', hard=True)  # step
    # hips: dark brick with a stone belt course
    m.add(m.box(hp + V((0, 0.02, 0)), (1.18, 0.44, 0.8), bevel=0.08), BRICK2, ['hips', 'spine'], pat='brick', pv=1.0)
    # (step 3) the waist: a tapering brick drum from the hip block up into the body, so no gap shows from any side
    m.add(m.cyl(J['spine'] + V((0, 0.2, 0)), 0.5, 0.56, seg=20, r2=0.62, bevel=0.03), BRICK2, ['hips', 'spine', 'chest'], pat='brick', pv=1.0)
    m.add(m.box(J['spine'] + V((0, 0.2, 0)), (1.08, 0.5, 0.74), bevel=0.1), BRICK, ['hips', 'spine', 'chest'], pat='brick', pv=1.0)
    m.add(m.box(hp + V((0, 0.2, 0)), (1.08, 0.08, 0.78), bevel=0.02), STONE2, ['hips', 'spine'], hard=True)
    # rebuild seams: thin cracks that glow while the crew re-lays bricks (channel 4)
    for (x, y, r) in [(-0.3, 0.6, 30), (0.35, 0.15, -20), (0.1, 0.95, 70)]:
        m.add(m.box(ch + V((x, y, 0.47)), (0.18, 0.012, 0.01), rot=(0, 0, r)), '#2a0a04', 'chest', ch=4, gs=1.0)
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.capsule(a + V((0, 0.05, 0)), f + V((0, 0.05, 0)), 0.25, r2=0.24), BRICK, ['chest', 'arm' + s, 'fore' + s], pat='brick', pv=1.0)
        m.add(m.cyl(f + V((0, 0.02, 0)), 0.29, 0.12, seg=20, bevel=0.02), STONE, ['arm' + s, 'fore' + s], hard=True)  # elbow band
        m.add(m.capsule(f, hn + V((0, 0.12, 0)), 0.26, r2=0.29), BRICK2, ['fore' + s, 'hand' + s], pat='brick', pv=1.0)
        m.add(m.cyl(hn + V((0, 0.1, 0)), 0.31, 0.1, seg=20, bevel=0.02), IRON, ['fore' + s, 'hand' + s], hard=True, pat='metal')  # iron cuff
        # the wrecking-block fist: a bevelled brick block with a stone striking face and studs
        fc = hn + V((0, -0.2, 0.02))
        m.add(m.box(fc, (0.58, 0.58, 0.58), bevel=0.07, seg=2), BRICK, 'hand' + s, pat='brick', pv=1.0)
        m.add(m.box(fc + V((0, 0, 0.3)), (0.46, 0.46, 0.05), bevel=0.02), STONE, 'hand' + s, hard=True)
        for (x, y) in [(-0.15, -0.15), (0.15, -0.15), (-0.15, 0.15), (0.15, 0.15)]:
            m.add(m.sphere(fc + V((x, y, 0.33)), 0.035, 8, 6), IRON, 'hand' + s, pat='metal')
    both(arm)
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t + V((0, 0.12, 0)), k, 0.3, r2=0.27), BRICK2, ['hips', 'thigh' + s, 'shin' + s], pat='brick', pv=1.0)
        m.add(m.cyl(k + V((0, 0.02, 0)), 0.32, 0.12, seg=20, bevel=0.02), STONE, ['thigh' + s, 'shin' + s], hard=True)  # capital
        m.add(m.capsule(k, f + V((0, 0.24, 0)), 0.29, r2=0.31), BRICK, ['shin' + s, 'foot' + s], pat='brick', pv=1.0)
        # a pillar base: stepped stone plinth
        m.add(m.box(f + V((0, 0.12, 0.1)), (0.62, 0.24, 0.84), bevel=0.05), STONE2, 'foot' + s, hard=True)
        m.add(m.box(f + V((0, 0.27, 0.04)), (0.5, 0.08, 0.6), bevel=0.02), STONE, 'foot' + s, hard=True)
    both(leg)
    return m


# ====================================================================== 1-2: a hunched boxer with club fists
def onetwo():
    m = Model('onetwo'); J = m.J
    MAG, TEAL, GOLD, VIOLET, BONE, INK, DARK = '#c2307a', '#2f8f8a', '#e3a93a', '#7d2a8c', '#f1e9da', '#1b0b1e', '#3a1640'
    ch, hp, hd, nk = J['chest'], J['hips'], J['head'], J['neck']
    # jewel armour bands stacked up the torso, each a different colour; a glowing mood strip on each (channel 2)
    bands = [(hp + V((0, 0.0, 0)), 0.2, 0.15, 0.36, TEAL), (J['spine'] + V((0, 0.06, 0.0)), 0.21, 0.14, 0.38, VIOLET), (ch + V((0, 0.06, 0.01)), 0.25, 0.15, 0.4, MAG),
             (ch + V((0, 0.19, 0.0)), 0.27, 0.15, 0.42, GOLD), (ch + V((0, 0.31, -0.02)), 0.24, 0.13, 0.4, TEAL)]
    for i, (c, w, h, d, col) in enumerate(bands):
        # (step 3) shingled armour rings, not spheres (they read as stacked balloons from behind): each band tucks in at the
        # top under the one above and flares to a hard lip at the bottom; a dark keel plate runs down the back of each
        y0, y1 = c.y - h * 0.62, c.y + h * 0.55
        b = m.lathe([(0.0, y0 + 0.02), (w * 0.9, y0), (w * 1.02, y0 + 0.022), (w * 0.98, y0 + h * 0.45), (w * 0.8, y1), (0.0, y1)], 26)
        b.data.transform(__import__('mathutils').Matrix.Translation((c.x, -c.z, 0)) @ __import__('mathutils').Matrix.Diagonal((1, d * 0.5 / w, 1, 1)))
        sk = ['hips'] if i == 0 else ['hips', 'spine'] if i == 1 else ['spine', 'chest']
        m.add(b, col, sk, pat='plate', hard=True)
        m.add(m.extrude([(-0.035, 0), (0.035, 0), (0.02, h * 1.05), (-0.02, h * 1.05)], 0.05, at=V((c.x, y0 + 0.01, c.z - d * 0.5 + 0.015)), rot=(-8, 0, 0), bevel=0.008), DARK, sk, pat='plate', hard=True)
        m.add(m.box(c + V((0, -h * 0.25, d * 0.48)), (w * 1.1, 0.02, 0.02), rot=(-10, 0, 0)), '#2a1030', sk, ch=2, gs=1.0)
    # the fan-tail of plates behind, like a mohawk; each plate on its own bone so it can flare open (channel 4 edges)
    for i in range(5):
        a = (i - 2) * 20
        base = ch + V((math.sin(a * math.pi / 180) * 0.12, 0.34, -0.17))
        m.bone('fan%d' % i, 'chest', base, base + V((math.sin(a * math.pi / 180) * 0.2, 0.3, -0.12)))
        leaf = m.extrude([(0, 0), (0.06, 0.12), (0.045, 0.36), (0, 0.44), (-0.045, 0.36), (-0.06, 0.12)], 0.025, at=base, rot=(-28, 0, -a), bevel=0.006)
        m.add(leaf, MAG if i % 2 else TEAL, 'fan%d' % i, pat='plate', hard=True)
        m.add(m.extrude([(0, 0.3), (0.03, 0.36), (0, 0.45), (-0.03, 0.36)], 0.03, at=base, rot=(-28, 0, -a)), '#3a1030', 'fan%d' % i, ch=4, gs=1.0)
    # head: low and forward, a jaw plate, two stalk eyes (channel 3)
    hc = hd + V((0, 0.06, 0.08))
    m.add(m.sphere(hc, 0.13, 18, 12, scale=(1.0, 0.85, 1.05)), VIOLET, 'head', pat='plate')
    m.add(m.sphere(hc + V((0, -0.06, 0.06)), 0.1, 14, 10, scale=(1.05, 0.6, 0.9)), DARK, 'head', pat='plate')
    m.add(m.extrude([(-0.1, 0), (0.1, 0), (0.07, 0.05), (-0.07, 0.05)], 0.03, at=hc + V((0, -0.12, 0.1)), rot=(70, 0, 0), bevel=0.008), GOLD, 'head', hard=True)
    def stalk(s, sx):
        b0 = hc + V((sx * 0.05, 0.08, 0.04)); b1 = hc + V((sx * 0.1, 0.24, 0.08))
        m.add(m.capsule(b0, b1, 0.02, r2=0.016), TEAL, 'head')
        m.add(m.sphere(b1 + V((sx * 0.01, 0.03, 0.01)), 0.045, 14, 10, scale=(1, 0.8, 1)), BONE, 'head', pat='glass')
        m.add(m.sphere(b1 + V((sx * 0.012, 0.03, 0.044)), 0.022, 10, 8, scale=(1.4, 0.5, 0.4)), '#0d3a3a', 'head', ch=3, gs=1.0)
    both(stalk)
    m.add(m.capsule(nk + V((0, -0.06, -0.02)), nk + V((0, 0.08, 0.04)), 0.08), DARK, ['chest', 'neck', 'head'], pat='plate')
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.sphere(a + V((sx * 0.02, 0.02, 0)), 0.11, 16, 10, scale=(1.1, 0.9, 1)), GOLD, ['chest', 'arm' + s], pat='plate')
        m.add(m.capsule(a, f, 0.075, r2=0.07), VIOLET, ['chest', 'arm' + s, 'fore' + s], pat='plate')
        m.add(m.capsule(f, hn + V((0, 0.04, 0)), 0.085, r2=0.1), MAG, ['fore' + s, 'hand' + s], pat='plate')
        # the club: a big rounded dactyl club; the striking face burns white-hot as Snap charges (channel 1)
        cc = hn + V((0, -0.09, 0.0))
        m.add(m.sphere(cc, 0.155, 20, 14, scale=(0.95, 0.95, 1.12)), BONE, 'hand' + s, pat='plate')
        m.add(m.sphere(cc + V((0, -0.06, 0.03)), 0.11, 16, 10, scale=(1.0, 0.7, 1.05)), '#ffe8b0', 'hand' + s, ch=1, gs=1.0)
        for k in range(3):  # ridges
            m.add(m.tube([cc + V((math.cos(t) * 0.157, 0.03 - k * 0.045, math.sin(t) * 0.17)) for t in [i / 12 * math.pi for i in range(13)]], [0.012] * 13, 6, close=True), GOLD, 'hand' + s)
    both(arm)
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t, k, 0.1, r2=0.08), VIOLET, ['hips', 'thigh' + s, 'shin' + s], pat='plate')
        m.add(m.sphere(k + V((0, 0.0, 0.04)), 0.085, 12, 8), GOLD, 'shin' + s, pat='plate')
        m.add(m.capsule(k, f + V((0, 0.06, 0)), 0.08, r2=0.06), TEAL, ['shin' + s, 'foot' + s], pat='plate')
        for dx in (-0.035, 0.035):
            m.add(m.capsule(f + V((dx, 0.04, 0.02)), f + V((dx * 1.4, 0.03, 0.17)), 0.04, r2=0.03), VIOLET, 'foot' + s, pat='plate')
        m.add(m.sphere(f + V((0, 0.05, -0.04)), 0.045, 10, 8), VIOLET, 'foot' + s, pat='plate')
    both(leg)
    return m
