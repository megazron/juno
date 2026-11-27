# (step 4) The six slice forms as PEOPLE of sapient civilisations (owner, 2026-11-25: "the transformations shouldn't be
# wild creatures, they should be intelligent species"; "it should be" a dark, serious manhwa style, style only).
# Every form here has a face that thinks (eyes, brow, a mouth or its equivalent), hands, the posture of a person and
# the marks of its culture; hard angular armour or carapace, detailed surfaces (shader patterns 16-21), green energy
# on black. All shapes are mine, made from code. Rig space: X = the character's left, Y up, Z forward.
import math, random
from mathutils import Vector as V
from blib import Model
from anat import hand, eye, brow, spike, blade, plate, ring, rot_to, scale_parts


def both(fn):
    for side, sx in (('L', 1), ('R', -1)): fn(side, sx)


def chisel(m, c, size, seed=0, jit=0.06, cham=0.18, rot=(0, 0, 0), taper=(1.0, 1.0)):
    """a chiselled block: a box with chamfered corners and a little jitter on every corner, as one flat-faced hull.
    taper = (top scale, bottom scale) across X/Z"""
    rnd = random.Random(seed); P = []
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    for ix in (-1, 1):
        for iy in (-1, 1):
            for iz in (-1, 1):
                k = taper[0] if iy > 0 else taper[1]
                base = V((ix * hx * k, iy * hy, iz * hz * k))
                for ax in range(3):
                    p = base.copy(); p[ax] -= (ix, iy, iz)[ax] * size[ax] * cham * 0.5
                    p += V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * jit * min(size)
                    P.append(p)
    return m.hull(P, at=c, rot=rot)


# ====================================================================== BRAWNSTONE: a Ttek, a living fortress-mason
# The Ttek are people of living basalt. A Ttek grows its body the way it builds a wall: course by course, each block
# set by family hands, the mortar lines lit green by the mineral heart. Their masons wear a bronze circlet, a collar
# torc and bracers engraved with the names of the houses they built; a mason's tabard hangs from the belt.
def brawn():
    m = Model('brawn'); J = m.J
    BAS, BAS2, BAS3, BRONZE, IRON, CLOTH, INK, GLOW = '#3a3835', '#2b2a28', '#4a4641', '#5c4a30', '#24272a', '#1a1d1b', '#050605', '#0c2a18'
    ST = dict(pat='stone', pv=1.0, ch=1, gs=1.0)      # basalt; its seams glow with Spark (channel 1 'window')
    SM = dict(pat='stone', pv=0.6, ch=4, gs=1.0)      # basalt whose cracks glow while it rebuilds (channel 4 'seam')
    EN = dict(pat='engrave', pv=1.0, ch=1, gs=0.8)    # engraved bronze: the glyphs glow with Spark
    ch, hp, sp, hd = J['chest'], J['hips'], J['spine'], J['head']
    # ---- the torso: a heavy V of stacked courses: chest slabs over a thick waist, all chiselled
    m.add(chisel(m, ch + V((0, 0.56, -0.04)), (1.56, 0.86, 0.84), seed=1, taper=(1.0, 0.82)), BAS2, ['spine', 'chest'], **ST)
    for sx in (1, -1):  # pectoral slabs: two great blocks, angled
        m.add(chisel(m, ch + V((sx * 0.36, 0.72, 0.3)), (0.66, 0.46, 0.3), seed=3 + sx, rot=(-8, sx * 10, sx * -4)), BAS, 'chest', **ST)
    for i, y in enumerate((0.3, 0.12)):  # abdominal courses, a mortar gap between each
        for sx in (1, -1):
            m.add(chisel(m, ch + V((sx * 0.2, y, 0.28 - i * 0.02)), (0.36, 0.17, 0.26), seed=7 + i * 3 + sx, jit=0.1), BAS3, ['spine', 'chest'], **ST)
    m.add(chisel(m, sp + V((0, 0.12, 0.0)), (1.0, 0.5, 0.72), seed=12, taper=(1.05, 0.95)), BAS2, ['hips', 'spine', 'chest'], **SM)
    m.add(chisel(m, hp + V((0, 0.0, 0.0)), (1.06, 0.4, 0.74), seed=13), BAS2, ['hips', 'spine'], **SM)
    # back: a spine ridge of set stones, and a row of narrow window slits (the windows read from behind too)
    for i in range(6):
        m.add(chisel(m, ch + V((0, 0.95 - i * 0.17, -0.46 + i * 0.012)), (0.2 - i * 0.012, 0.14, 0.14), seed=20 + i, jit=0.12), BAS3, 'chest', **ST)
    for sx in (1, -1):
        for y in (0.78, 0.48):
            m.add(m.box(ch + V((sx * 0.4, y, -0.47)), (0.07, 0.24, 0.05), bevel=0.01), GLOW, 'chest', ch=1, gs=1.0)
    # ---- the bastion shoulders: tower tops with merlons and arrow-slit windows; vents in the merlons breathe heat (ch 3)
    def bastion(s, sx):
        c = ch + V((sx * 0.86, 0.96, -0.02))
        m.add(chisel(m, c, (0.74, 0.5, 0.78), seed=30 + sx, taper=(1.08, 0.9)), BAS, ['chest', 'arm' + s], **ST)
        for k, (dx, dz) in enumerate(((-0.24, 0.26), (0.24, 0.26), (0.24, -0.26), (-0.24, -0.26))):
            m.add(chisel(m, c + V((sx * dx, 0.34, dz)), (0.22, 0.2, 0.22), seed=40 + k + sx * 7, jit=0.1), BAS3, ['chest', 'arm' + s], **ST)
        m.add(m.box(c + V((0, 0.27, 0)), (0.46, 0.03, 0.46)), '#0a1a10', ['chest', 'arm' + s], ch=3, gs=1.0)
        for dz in (0.39,):
            m.add(m.box(c + V((sx * 0.06, 0.0, dz)), (0.06, 0.26, 0.03)), GLOW, ['chest', 'arm' + s], ch=1, gs=1.0)
            m.add(m.box(c + V((sx * 0.06, 0.0, dz)), (0.16, 0.05, 0.03)), GLOW, ['chest', 'arm' + s], ch=1, gs=1.0)
    both(bastion)
    # ---- the collar torc: a heavy engraved bronze band over the neck socket
    m.add(m.lathe([(0.34, -0.06), (0.4, -0.02), (0.41, 0.06), (0.33, 0.1)], 24), BRONZE, ['chest', 'neck'], **EN)
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((0, -0.06, J['neck'].y - 0.06)))
    # ---- the head: low-set between the bastions, a heavy skull of three stones; deep brow, lit eyes, a set jaw
    hc = hd + V((0, 0.2, 0.12))
    m.add(chisel(m, hc + V((0, 0.06, -0.04)), (0.5, 0.42, 0.48), seed=50, taper=(0.92, 1.0)), BAS, 'head', pat='stone', pv=0.0)
    m.add(chisel(m, hc + V((0, -0.17, 0.06)), (0.44, 0.2, 0.4), seed=51, taper=(1.0, 0.8)), BAS2, 'head', pat='stone', pv=0.0)   # jaw
    m.add(chisel(m, hc + V((0, -0.02, 0.2)), (0.16, 0.2, 0.12), seed=52, jit=0.04), BAS3, 'head', pat='stone', pv=0.0)          # nose ridge
    FZ = 0.25
    both(lambda s, sx: eye(m, hc + V((sx * 0.12, 0.04, FZ)), sx, 0.075, 0.03, '#0d3a20', '#d8ffe6', 2, 'head', tilt=10, gs=1.0, depth=0.02))
    both(lambda s, sx: brow(m, hc + V((sx * 0.12, 0.1, FZ + 0.02)), sx, 0.1, BAS3, 'head', drop=0.5, thick=0.05, depth=0.07, pat='stone'))
    # the mouth: a hard line with a faint inner glow (it speaks; it is not a grille)
    m.add(m.extrude([(-0.11, 0.0), (0.11, 0.0), (0.09, -0.018), (-0.09, -0.018)], 0.02, at=hc + V((0, -0.13, 0.25)), rot=(-6, 0, 0)), '#06140c', 'head', ch=2, gs=0.45)
    # the mason's circlet: an engraved bronze band round the skull with a set-square mark on the brow
    m.add(m.lathe([(0.27, -0.03), (0.285, 0.0), (0.27, 0.03)], 22), BRONZE, 'head', **EN)
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((hc.x, -(hc.z - 0.03), hc.y + 0.2)) @ __import__('mathutils').Matrix.Diagonal((1.0, 1.0, 1, 1)))
    plate(m, [(-0.05, 0.0), (0.05, 0.0), (0.05, 0.02), (-0.03, 0.02), (-0.03, 0.08), (-0.05, 0.08)], 0.02, hc + V((0, 0.2, 0.27)), (0, 0, 0), '#9dffc8', 'head', ch=1, gs=1.2)
    # ---- arms: a deltoid stone, a thick upper arm, an engraved bronze bracer over the forearm, and a stone hand
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(chisel(m, a + V((sx * 0.04, -0.06, 0)), (0.5, 0.5, 0.5), seed=60 + sx), BAS2, ['chest', 'arm' + s], **ST)
        m.add(chisel(m, (a + f) / 2 + V((0, -0.04, 0)), (0.44, 0.62, 0.46), seed=62 + sx, taper=(1.0, 0.86)), BAS, ['arm' + s, 'fore' + s], **ST)
        m.add(chisel(m, f + V((0, 0.0, -0.02)), (0.42, 0.24, 0.42), seed=64 + sx), BAS3, ['arm' + s, 'fore' + s], **SM)  # elbow
        br = m.lathe([(0.25, -0.26), (0.29, -0.22), (0.3, 0.16), (0.26, 0.2)], 10)
        br.data.transform(__import__('mathutils').Matrix.Translation(((f.x + hn.x) / 2, 0, (f.y + hn.y) / 2 + 0.02)))
        m.add(br, BRONZE, ['fore' + s, 'hand' + s], hard=True, **EN)
        for k in range(3):  # iron rivet ridges on the bracer
            m.add(m.box(hn + V((sx * 0.3, 0.32 - k * 0.14, 0)), (0.04, 0.05, 0.2), bevel=0.01), IRON, 'fore' + s, pat='metal')
        # the hand: a mason's hand of stone, half-closed (the fist volume of the probe)
        hand(m, J, s, sx, 0.27, BAS, curl=0.85, thick=1.45, spread=1.1, pat='stone', pv=0.0, knuckle=BAS3)
    both(arm)
    # ---- the tabard: two heavy cloth panels from the belt, front and back, with the house mark stitched in green
    m.add(m.lathe([(0.0, -0.08), (0.56, -0.08), (0.58, 0.0), (0.56, 0.08), (0.0, 0.08)], 24), IRON, ['hips', 'spine'], pat='metal')
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((0, 0, hp.y + 0.2)) @ __import__('mathutils').Matrix.Diagonal((1.0, 0.74, 1, 1)))
    for zf in (1, -1):
        p = plate(m, [(-0.24, 0.0), (0.24, 0.0), (0.2, -0.62), (0.0, -0.72), (-0.2, -0.62)], 0.03, hp + V((0, 0.14, zf * 0.4)), (zf * 6, 0, 0), CLOTH, ['hips', 'thighL', 'thighR'], pat='cloth', bevel=0.008)
        for (x0, y0, x1, y1) in ((-0.1, -0.2, 0.1, -0.2), (-0.1, -0.2, -0.1, -0.38), (-0.1, -0.38, 0.1, -0.38), (0.0, -0.38, 0.0, -0.5)):
            mid = V(((x0 + x1) / 2, (y0 + y1) / 2, 0)); L_ = max(abs(x1 - x0), abs(y1 - y0)) + 0.02
            m.add(m.box(hp + V((mid.x, 0.14 + mid.y, zf * (0.42 + 0.02))) , (L_ if y0 == y1 else 0.022, 0.022 if y0 == y1 else L_, 0.01), rot=(zf * 6, 0, 0)), '#39ff88', ['hips', 'thighL', 'thighR'], ch=1, gs=0.7)
    # ---- legs: pillar thighs, a knee stone, heavy shins, broad feet with three blunt toes
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(chisel(m, (t + k) / 2 + V((sx * 0.02, 0.02, 0)), (0.56, 0.66, 0.56), seed=70 + sx, taper=(1.0, 0.85)), BAS2, ['hips', 'thigh' + s, 'shin' + s], **SM)
        m.add(chisel(m, k + V((0, 0.02, 0.12)), (0.38, 0.3, 0.3), seed=72 + sx), BAS3, ['thigh' + s, 'shin' + s], **ST)
        m.add(chisel(m, (k + f) / 2 + V((0, 0.06, 0)), (0.52, 0.64, 0.54), seed=74 + sx, taper=(1.0, 1.1)), BAS, ['shin' + s, 'foot' + s], **SM)
        m.add(chisel(m, f + V((0, 0.11, 0.06)), (0.6, 0.22, 0.66), seed=76 + sx), BAS2, 'foot' + s, **SM)
        for i, dx in enumerate((-0.18, 0.0, 0.18)):
            m.add(chisel(m, f + V((dx, 0.08, 0.44)), (0.16, 0.15, 0.24), seed=80 + i + sx * 5, jit=0.1), BAS3, 'foot' + s, pat='stone', pv=0.0)
    both(leg)
    return m


# ====================================================================== 1-2: a Stomat'ri duellist
# The Stomat'ri of the tidal world Vell are a lean, armoured people who settle every dispute in a ring. A champion's
# rank is cut into the shoulder plate as tally marks, the hands are bound in duelling wraps, and the crest of blade
# plates on the back opens when a bout is won. Their striking knuckles are a living bone plate that heats as they focus.
def onetwo():
    m = Model('onetwo'); J = m.J
    CH1, CH2, CH3, SKIN, BONE, WRAP, INK = '#16242a', '#1f3036', '#2a3e44', '#0e1314', '#3e3b33', '#2c2820', '#040606'
    C = dict(pat='chitin', pv=0.0)
    hp, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    # ---- the body under the armour: lean, deep-chested, dark skin with veins that glow with its mood (channel 2)
    body = m.metaballs([(hp + V((0, 0.02, 0)), 0.15, (1.15, 0.8, 0.85)), (sp + V((0, 0.08, 0.0)), 0.14, (1.0, 1.0, 0.85)),
                        (ch + V((0, 0.17, 0.02)), 0.2, (1.25, 0.95, 0.85)), (ch + V((0, 0.28, -0.02)), 0.17, (1.55, 0.6, 0.8)),
                        (nk + V((0, 0.0, -0.01)), 0.07, (1.0, 1.3, 1.0))], res=0.016)
    m.add(body, SKIN, ['hips', 'spine', 'chest', 'neck'], pat='vein', pv=1.0, ch=2, gs=1.0)
    # ---- carapace: two hard pectoral plates, three rows of abdominal plates, a back shell in courses
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((0.0, 0.0, 0.0), (sx * 0.2, 0.02, -0.02), (sx * 0.22, 0.16, -0.05), (sx * 0.02, 0.2, 0.0), (0.0, 0.08, 0.04),
                                                      (sx * 0.12, 0.1, 0.06), (sx * 0.17, -0.02, -0.04))], at=ch + V((sx * 0.01, 0.13, 0.17))), CH2, ['spine', 'chest'], hard=True, **C))
    for i in range(3):
        y = 0.03 - i * 0.075
        both(lambda s, sx, y=y, i=i: m.add(m.hull([V(p) for p in ((0, 0, 0), (sx * (0.13 - i * 0.01), 0.0, -0.03), (sx * (0.12 - i * 0.01), 0.06, -0.03), (0.0, 0.065, 0.0), (sx * 0.06, 0.03, 0.03))],
                                                  at=ch + V((sx * 0.012, y, 0.15 - i * 0.01))), CH1, ['spine', 'chest'] if i < 2 else ['hips', 'spine'], hard=True, **C))
    m.add(m.hull([V(p) for p in ((-0.26, 0.32, 0), (0.26, 0.32, 0), (-0.2, -0.02, 0.02), (0.2, -0.02, 0.02), (0, 0.36, -0.1), (0, 0.0, -0.08), (-0.24, 0.2, -0.07), (0.24, 0.2, -0.07))], at=ch + V((0, 0.0, -0.14))), CH1, 'chest', pat='chitin', pv=0.0, hard=True)
    # ---- the crest: five blade plates on their own bones; their inner edges glow and they flare on a knockout (channel 4)
    for i in range(5):
        a = (i - 2) * 20
        base = ch + V((math.sin(a * math.pi / 180) * 0.12, 0.3, -0.19))
        tip = base + V((math.sin(a * math.pi / 180) * 0.24, 0.26 - abs(i - 2) * 0.04, -0.24))
        m.bone('fan%d' % i, 'chest', base, tip)
        blade(m, base, tip, 0.09, 0.022, CH3, 'fan%d' % i, side=V((math.cos(a * math.pi / 180), 0, 0)), curve=-0.15, pat='chitin', pv=0.0)
        blade(m, base + (tip - base) * 0.3 + V((0, 0, 0.006)), tip + V((0, 0.02, 0.0)), 0.025, 0.026, '#0a2a20', 'fan%d' % i, side=V((math.cos(a * math.pi / 180), 0, 0)), curve=-0.15, ch=4, gs=1.0)
    # ---- the head: a long crested skull pushed forward, a heavy brow over mint eyes, split jaw plates either side of the mouth
    hc = hd + V((0, 0.07, 0.07))
    m.add(m.metaballs([(hc + V((0, 0.0, -0.01)), 0.1, (0.95, 1.0, 1.1)), (hc + V((0, -0.06, 0.05)), 0.07, (0.95, 0.75, 0.9))], res=0.01), SKIN, 'head', pat='skin')
    m.add(m.hull([V(p) for p in ((0, 0.11, 0.08), (0.08, 0.07, 0.06), (-0.08, 0.07, 0.06), (0.09, 0.08, -0.06), (-0.09, 0.08, -0.06), (0, 0.17, -0.12), (0, 0.24, -0.32), (0.04, 0.12, -0.22), (-0.04, 0.12, -0.22), (0, 0.02, -0.14))], at=hc), CH2, 'head', pat='chitin', pv=0.0, hard=True)
    both(lambda s, sx: eye(m, hc + V((sx * 0.042, 0.022, 0.098)), sx, 0.028, 0.012, '#0b3a2c', '#d8ffe6', 3, 'head', tilt=14, depth=0.008, face_rot=(0, sx * 18, 0)))
    both(lambda s, sx: brow(m, hc + V((sx * 0.045, 0.045, 0.1)), sx, 0.038, CH3, 'head', drop=0.6, thick=0.018, depth=0.03))
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((sx * 0.02, -0.03, 0.1), (sx * 0.085, 0.0, 0.05), (sx * 0.08, -0.07, 0.04), (sx * 0.03, -0.11, 0.09), (sx * 0.06, -0.1, 0.0), (sx * 0.018, -0.07, 0.11))], at=hc), CH2, 'head', pat='chitin', hard=True))  # jaw plates
    m.add(m.box(hc + V((0, -0.065, 0.11)), (0.03, 0.006, 0.01)), INK, 'head')                          # a closed, set mouth between the plates
    both(lambda s, sx: spike(m, hc + V((sx * 0.07, 0.07, -0.08)), hc + V((sx * 0.15, 0.12, -0.24)), 0.018, CH3, 'head'))  # swept horns of the crest
    # ---- shoulders: hard pauldrons swept back into spines, the rank tallies cut into them
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.hull([V(p) for p in ((0, 0.1, 0.06), (sx * 0.12, 0.06, 0.07), (sx * 0.14, -0.08, 0.05), (sx * 0.06, -0.1, 0.07), (0, 0.11, -0.08), (sx * 0.13, 0.05, -0.1), (sx * 0.12, -0.09, -0.08), (sx * 0.02, 0.0, -0.11))], at=a), CH2, ['chest', 'arm' + s], hard=True, pat='engrave', pv=0.0)
        spike(m, a + V((sx * 0.1, 0.06, -0.06)), a + V((sx * 0.2, 0.14, -0.26)), 0.03, CH3, ['chest', 'arm' + s])
        spike(m, a + V((sx * 0.12, -0.02, -0.07)), a + V((sx * 0.22, 0.0, -0.22)), 0.022, CH3, ['chest', 'arm' + s])
        m.add(m.capsule(a + V((0, -0.04, 0)), f, 0.068, r2=0.058), SKIN, ['chest', 'arm' + s, 'fore' + s], pat='vein', pv=1.0, ch=2, gs=1.0)
        m.add(m.hull([V(p) for p in ((0.0, 0.0, 0.07), (sx * 0.065, -0.02, 0.04), (sx * 0.07, -0.2, 0.03), (0.0, -0.21, 0.06), (sx * 0.02, -0.1, 0.085))], at=a + V((0, -0.04, 0))), CH1, ['arm' + s], hard=True, **C)
        # the duelling gauntlet: a heavy forearm shell flaring to the fist
        m.add(m.lathe([(0.06, 0.0), (0.075, 0.04), (0.09, 0.2), (0.1, 0.25), (0.08, 0.27)], 8), CH2, ['fore' + s, 'hand' + s], hard=True, **C)
        m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((hn.x, 0, hn.y + 0.25)) @ __import__('mathutils').Matrix.Diagonal((1, 1, -1, 1)))
        m.parts[-1].obj.data.flip_normals()
        for k in range(4):  # the wraps: cloth bound round the wrist
            ring(m, hn + V((0, 0.02 - k * 0.025, 0)), (0, 1, 0.25 * (-1) ** k), 0.075 + 0.003 * k, 0.012, WRAP, ['fore' + s, 'hand' + s], n=14, pat='cloth')
        hand(m, J, s, sx, 0.11, SKIN, curl=1.0, thick=1.5, spread=1.15, pat='skin')
        # the striking plate across the knuckles: living bone that heats white as it focuses (channel 1)
        kp = hn + V((sx * 0.03, -0.12, 0.0))
        m.add(m.hull([V(p) for p in ((-0.04, 0.03, 0.07), (0.04, 0.03, 0.07), (-0.04, 0.03, -0.07), (0.04, 0.03, -0.07), (sx * 0.06, -0.05, 0.07), (sx * 0.06, -0.05, -0.07), (sx * -0.01, -0.08, 0.06), (sx * -0.01, -0.08, -0.06))], at=kp), BONE, 'hand' + s, hard=True, ch=1, gs=0.3)
    both(arm)
    # ---- the duelling sash: a band at the waist, two long tails at one hip
    m.add(m.lathe([(0.0, -0.05), (0.19, -0.05), (0.205, 0.0), (0.19, 0.05), (0.0, 0.05)], 22), WRAP, ['hips', 'spine'], pat='cloth')
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((0, 0, hp.y + 0.08)) @ __import__('mathutils').Matrix.Diagonal((1, 0.75, 1, 1)))
    for k, dz in enumerate((0.03, -0.04)):
        plate(m, [(-0.035, 0), (0.035, 0), (0.03, -0.42 + k * 0.08), (0.0, -0.46 + k * 0.08), (-0.03, -0.42 + k * 0.08)], 0.012, hp + V((0.19, 0.06, dz)), (0, 80, 6 + k * 6), WRAP, ['hips', 'thighL'], pat='cloth')
    # ---- legs: lean, a thigh plate, a knee spur, a shin greave, armoured feet with three toes
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t + V((0, 0.02, 0)), k, 0.085, r2=0.06), SKIN, ['hips', 'thigh' + s, 'shin' + s], pat='vein', pv=1.0, ch=2, gs=1.0)
        m.add(m.hull([V(p) for p in ((0, 0, 0.08), (sx * 0.08, -0.02, 0.04), (sx * 0.08, -0.3, 0.03), (0, -0.32, 0.07), (-sx * 0.05, -0.1, 0.06), (sx * 0.06, -0.15, -0.06))], at=t + V((0, -0.02, 0))), CH1, 'thigh' + s, hard=True, **C)
        spike(m, k + V((0, 0.02, 0.05)), k + V((0, 0.08, 0.14)), 0.03, CH3, 'shin' + s)
        m.add(m.capsule(k, f + V((0, 0.06, 0)), 0.06, r2=0.045), SKIN, ['shin' + s, 'foot' + s], pat='vein', pv=1.0, ch=2, gs=1.0)
        m.add(m.hull([V(p) for p in ((0, 0.0, 0.08), (sx * 0.06, 0.0, 0.05), (-sx * 0.05, 0.0, 0.05), (0, -0.3, 0.07), (sx * 0.05, -0.3, 0.04), (-sx * 0.04, -0.3, 0.04), (0, -0.15, 0.1))], at=k + V((0, -0.03, 0))), CH2, ['shin' + s, 'foot' + s], hard=True, **C)
        m.add(m.hull([V(p) for p in ((-0.055, 0.1, -0.05), (0.055, 0.1, -0.05), (-0.06, 0.0, -0.06), (0.06, 0.0, -0.06), (-0.06, 0.0, 0.1), (0.06, 0.0, 0.1), (0, 0.07, 0.08))], at=f), CH1, 'foot' + s, hard=True, **C)
        for i, dx in enumerate((-0.04, 0.0, 0.04)):
            spike(m, f + V((dx, 0.025, 0.08)), f + V((dx * 1.3, 0.01, 0.2 - abs(dx))), 0.022, CH3, 'foot' + s)
    both(leg)
    return m


# ====================================================================== RUSH HOUR: a Rheolite relay runner
# Rheolites are people of living, shear-thickening fluid from a world of churning mud seas: still, they slump; moving,
# they set hard. Their society is a relay: messages, goods and stories are carried hand to hand round the planet and
# never stop. Every runner wears a bandolier of knotted relay tokens, one for each leg it has run, runner's wraps on the
# forearms, and a long relay sash that streams behind. Their armour is smoked glass they grow from their own surface.
def rush():
    m = Model('rush'); J = m.J
    GOO, GOO2, GL, GL2, BRZ, WRAP, TOK, INK = '#0b0d0c', '#141a16', '#3b2c16', '#2a1f10', '#5a4424', '#22201a', '#8c8470', '#030404'
    G = dict(pat='goo', pv=0.0)
    K = dict(pat='crackle', pv=1.0)
    h, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    core = m.metaballs([(h + V((0, 0.0, -0.01)), 0.15, (1.05, 0.8, 0.85)), (sp + V((0, 0.06, 0.0)), 0.16, (0.92, 1, 0.78)),
                        (ch + V((0, 0.14, 0.01)), 0.22, (1.2, 0.95, 0.82)), (ch + V((0, 0.26, -0.02)), 0.19, (1.5, 0.6, 0.78))], res=0.018)
    m.add(core, GOO, ['hips', 'spine', 'chest'], **G)
    # glass yoke: hard faceted plates over the chest and shoulders, split down the middle so the core shows
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((sx * 0.03, 0.3, 0.12), (sx * 0.2, 0.32, 0.08), (sx * 0.28, 0.26, -0.02), (sx * 0.2, 0.08, 0.1), (sx * 0.04, 0.12, 0.17),
                                                     (sx * 0.24, 0.28, -0.14), (sx * 0.06, 0.32, -0.12), (sx * 0.12, 0.02, 0.07))], at=ch), GL, ['spine', 'chest'], hard=True, **K))
    # the core: an upright shard of light in the goo between the plates; brighter the faster it runs (channel 1)
    m.add(m.hull([V(p) for p in ((0, 0.12, 0.0), (0.025, 0.0, 0.0), (-0.025, 0.0, 0.0), (0, -0.1, 0.0), (0, 0.0, 0.03), (0, 0.0, -0.03))], at=ch + V((0, 0.17, 0.18))), '#b6ff3a', 'chest', ch=1, gs=1.0)
    # bandolier: a strap from the left shoulder to the right hip, five relay tokens knotted on it (channel 2 = speed)
    a0, a1 = ch + V((0.17, 0.3, 0.12)), h + V((-0.16, 0.06, 0.13))
    strap = [a0 + (a1 - a0) * (i / 8) + V((0, 0, 0.035 + 0.04 * math.sin(i / 8 * math.pi))) for i in range(9)]
    m.add(m.tube(strap, [0.016] * 9, 6), WRAP, ['hips', 'spine', 'chest'], pat='leather')
    for i in (2, 3, 4, 5, 6):
        p = strap[i] + V((0, 0, 0.018))
        m.add(m.hull([V(q) for q in ((0, 0.03, 0), (0.018, 0, 0), (-0.018, 0, 0), (0, -0.03, 0), (0, 0, 0.015))], at=p), TOK, ['spine', 'chest'], hard=True, ch=2, gs=0.5)
    # hip girdle of glass, the belt of the sash
    m.add(m.hull([V(p) for p in ((-0.17, 0.06, 0.1), (0.17, 0.06, 0.1), (-0.19, 0.06, -0.08), (0.19, 0.06, -0.08), (-0.13, -0.08, 0.12), (0.13, -0.08, 0.12), (0, -0.12, 0.13), (-0.15, -0.06, -0.1), (0.15, -0.06, -0.1))], at=h), GL2, 'hips', hard=True, **K)
    # ---- the head: a narrow goo face with a glass crest swept back, a hard glass brow, sharp eyes (channel 3), a mouth line
    hc = hd + V((0, 0.08, 0.04))
    m.add(m.metaballs([(hc, 0.1, (0.82, 1.0, 1.0)), (hc + V((0, -0.06, 0.04)), 0.07, (0.75, 0.8, 0.9))], res=0.01), GOO2, 'head', **G)
    m.add(m.hull([V(p) for p in ((0, 0.11, 0.06), (0.07, 0.07, 0.05), (-0.07, 0.07, 0.05), (0.08, 0.06, -0.08), (-0.08, 0.06, -0.08), (0, 0.14, -0.06), (0, 0.16, -0.36), (0.03, 0.06, -0.3), (-0.03, 0.06, -0.3), (0, 0.0, -0.12))], at=hc), GL, 'head', hard=True, **K)
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((sx * 0.02, 0.04, 0.1), (sx * 0.09, 0.03, 0.05), (sx * 0.1, 0.05, -0.06), (sx * 0.12, 0.1, -0.2), (sx * 0.05, 0.06, 0.09))], at=hc), GL2, 'head', hard=True, **K))
    both(lambda s, sx: eye(m, hc + V((sx * 0.038, 0.01, 0.094)), sx, 0.028, 0.011, '#1a3a0a', '#efffd0', 3, 'head', tilt=16, depth=0.008, face_rot=(0, sx * 16, 0)))
    both(lambda s, sx: brow(m, hc + V((sx * 0.04, 0.035, 0.098)), sx, 0.034, GL, 'head', drop=0.7, thick=0.014, depth=0.028, pat='crackle', pv=1.0))
    m.add(m.box(hc + V((0, -0.062, 0.098)), (0.034, 0.005, 0.008), rot=(0, 0, -4)), INK, 'head')
    m.add(m.capsule(nk + V((0, -0.06, -0.01)), nk + V((0, 0.08, 0.02)), 0.06), GOO2, ['chest', 'neck', 'head'], **G)
    def limb(side, sx):
        a, f, hn = J['arm' + side], J['fore' + side], J['hand' + side]
        m.add(m.hull([V(p) for p in ((0, 0.08, 0.06), (sx * 0.1, 0.05, 0.06), (sx * 0.11, -0.07, 0.04), (0, 0.08, -0.07), (sx * 0.1, 0.04, -0.08), (sx * 0.04, -0.06, -0.05))], at=a), GL, ['chest', 'arm' + side], hard=True, **K)
        blade(m, a + V((sx * 0.08, 0.06, -0.04)), a + V((sx * 0.2, 0.02, -0.38)), 0.07, 0.016, GL2, ['chest', 'arm' + side], side=V((0, 1, 0)), curve=-0.1, **K)
        m.add(m.capsule(a, f, 0.062, r2=0.052), GOO, ['chest', 'arm' + side, 'fore' + side], **G)
        m.add(m.capsule(f, hn + V((0, 0.03, 0)), 0.056, r2=0.046), GOO2, ['fore' + side, 'hand' + side], **G)
        for k in range(5):  # runner's wraps up the forearm
            ring(m, f + V((0, -0.06 - k * 0.035, 0)), (0, 1, 0.3 * (-1) ** k), 0.058 - k * 0.002, 0.009, WRAP, ['fore' + side], n=12, pat='cloth')
        blade(m, f + V((sx * 0.03, -0.02, -0.04)), f + V((sx * 0.05, 0.08, -0.3)), 0.05, 0.014, GL2, 'fore' + side, side=V((0, 1, 0)), **K)
        hand(m, J, side, sx, 0.09, GOO2, curl=0.5, thick=1.1, claw=0.25, claw_col='#2a1f10', **G)
        t, s_, ft = J['thigh' + side], J['shin' + side], J['foot' + side]
        m.add(m.metaballs([(t + V((0, -0.12, 0.01)), 0.12, (0.82, 1.4, 0.95)), (t + V((0, -0.3, 0.0)), 0.09, (0.8, 1.2, 0.85))], res=0.018), GOO, ['hips', 'thigh' + side, 'shin' + side], **G)
        m.add(m.hull([V(p) for p in ((0, 0.0, 0.1), (sx * 0.09, -0.04, 0.06), (sx * 0.08, -0.32, 0.05), (0, -0.36, 0.09), (-sx * 0.06, -0.12, 0.08))], at=t + V((0, -0.04, 0))), GL, 'thigh' + side, hard=True, **K)
        m.add(m.capsule(s_, ft + V((0, 0.06, 0)), 0.062, r2=0.042), GOO2, ['shin' + side, 'foot' + side], **G)
        # engraved greaves: the relay route cut into the glass; the glyphs light up with speed (channel 2)
        m.add(m.lathe([(0.065, 0.0), (0.075, 0.05), (0.072, 0.3), (0.06, 0.34)], 9), BRZ, ['shin' + side, 'foot' + side], hard=True, pat='engrave', pv=1.0, ch=2, gs=1.0)
        m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((s_.x, -0.012, ft.y + 0.07)))
        blade(m, ft + V((0, 0.12, -0.05)), ft + V((0, 0.2, -0.3)), 0.08, 0.016, GL2, ['shin' + side, 'foot' + side], side=V((0, 1, 0)), **K)
        m.add(m.hull([V(p) for p in ((-0.045, 0.09, -0.05), (0.045, 0.09, -0.05), (-0.05, 0.0, -0.06), (0.05, 0.0, -0.06), (-0.04, 0.0, 0.14), (0.04, 0.0, 0.14), (0, 0.03, 0.24), (0, 0.06, 0.08))], at=ft), GL, 'foot' + side, hard=True, **K)
    both(limb)
    # the relay sash: a long cloth tail from the belt that streams behind (tail chain), a token at its end
    tl = J['tail']
    m.bone('tail2', 'tail', tl + V((0, 0.0, -0.2)), tl + V((0, -0.05, -0.42)))
    m.bone('tail3', 'tail2', tl + V((0, -0.05, -0.42)), tl + V((0, -0.1, -0.66)))
    sash = [tl + V((0, 0.06, 0.0)), tl + V((0, 0.03, -0.2)), tl + V((0, -0.02, -0.42)), tl + V((0, -0.08, -0.66)), tl + V((0, -0.12, -0.8))]
    for k, dx in enumerate((-0.03, 0.03)):
        pts = [p + V((dx * (1 + i * 0.6), 0, 0)) for i, p in enumerate(sash)]
        m.add(m.tube(pts, [0.03, 0.03, 0.028, 0.024, 0.006], 4), WRAP, ['tail', 'tail2', 'tail3'], pat='cloth', hard=True)
    m.add(m.hull([V(q) for q in ((0, 0.035, 0), (0.02, 0, 0), (-0.02, 0, 0), (0, -0.035, 0), (0, 0, 0.016), (0, 0, -0.016))], at=sash[-1] + V((0, -0.01, 0))), TOK, 'tail3', hard=True, ch=2, gs=0.8)
    return m


# ====================================================================== U-TURN: a Brachin alchemist-gunner
# The Brachin of Kettle, a hot-spring world, are alchemists. Facing someone in a duel is an insult, so they fight back
# to back, and their gunners carry a twin boiler that fires over the shoulders. Every gunner mixes their own reagents;
# the vials on the bandolier are their craft, the goggles on the brow their trade mark, the cowl their guild.
def uturn():
    m = Model('uturn'); J = m.J
    COP, COP2, VERD, LEA, LEA2, SKIN, CLOTH, GLASS, INK = '#4c2f1e', '#3a2416', '#2b4a3c', '#1d1915', '#2a241d', '#4b4942', '#191b19', '#0c2a1c', '#040404'
    hp, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    EN = dict(pat='engrave', pv=0.8, ch=1, gs=0.6)
    body = m.metaballs([(hp + V((0, 0.02, 0)), 0.18, (1.15, 0.8, 0.9)), (sp + V((0, 0.08, 0)), 0.18, (1.1, 1.0, 0.92)),
                        (ch + V((0, 0.14, 0.0)), 0.22, (1.3, 0.95, 0.9)), (ch + V((0, 0.24, -0.02)), 0.18, (1.6, 0.6, 0.85))], res=0.018)
    m.add(body, LEA, ['hips', 'spine', 'chest'], pat='leather')
    # the cuirass: blackened copper over the chest and belly, engraved; verdigris at the edges
    m.add(m.hull([V(p) for p in ((-0.2, 0.3, 0.14), (0.2, 0.3, 0.14), (-0.27, 0.22, 0.04), (0.27, 0.22, 0.04), (-0.22, -0.04, 0.14), (0.22, -0.04, 0.14), (0, 0.12, 0.23), (0, -0.12, 0.2), (-0.17, -0.12, 0.1), (0.17, -0.12, 0.1))], at=ch), COP, ['spine', 'chest'], hard=True, pat='engrave', pv=0.0)
    m.add(m.hull([V(p) for p in ((-0.2, 0.0, 0.12), (0.2, 0.0, 0.12), (-0.21, -0.18, 0.08), (0.21, -0.18, 0.08), (0, -0.2, 0.15), (0, 0.0, 0.17))], at=sp + V((0, 0.0, 0.0))), COP2, ['hips', 'spine'], hard=True, pat='metal')
    m.add(m.tube([ch + V((x, 0.3 - abs(x) * 0.4, 0.15 - abs(x) * 0.35)) for x in (-0.22, -0.11, 0.0, 0.11, 0.22)], [0.012] * 5, 5), VERD, 'chest', pat='metal')
    # bandolier of reagent vials across the belly (they glow with the loaded reagent, channel 1)
    for i in range(6):
        p = sp + V((-0.18 + i * 0.072, 0.02 - abs(i - 2.5) * 0.008, 0.19))
        m.add(m.cyl(p, 0.016, 0.07, seg=8), GLASS, ['spine'], ch=1, gs=0.6, pat='glass')
        m.add(m.cyl(p + V((0, 0.042, 0)), 0.012, 0.016, seg=8), COP, ['spine'], pat='metal')
    m.add(m.tube([sp + V((-0.22, 0.0, 0.17)), sp + V((0, -0.01, 0.2)), sp + V((0.22, 0.0, 0.17))], [0.014] * 3, 6), LEA2, 'spine', pat='leather')
    # ---- the twin boiler on the back: a copper frame, two glass tanks, and the U: barrels up past the shoulders,
    # over, and down-back to two bell mouths (heat on the barrels channel 2, the jet in the bells channel 4)
    m.add(m.hull([V(p) for p in ((-0.2, 0.34, -0.14), (0.2, 0.34, -0.14), (-0.2, -0.12, -0.14), (0.2, -0.12, -0.14), (-0.17, 0.3, -0.3), (0.17, 0.3, -0.3), (-0.17, -0.1, -0.3), (0.17, -0.1, -0.3))], at=ch), COP2, 'chest', hard=True, pat='metal')
    for sx in (1, -1):
        tc = ch + V((sx * 0.1, 0.1, -0.34))
        m.add(m.cyl(tc, 0.075, 0.36, seg=10), GLASS, 'chest', ch=1, gs=0.55, pat='glass')
        for dy in (-0.17, 0.0, 0.17): m.add(m.cyl(tc + V((0, dy, 0)), 0.085, 0.03, seg=10), COP, 'chest', pat='metal')
        P0 = tc + V((0, 0.2, 0.0))
        pts = [P0, P0 + V((sx * 0.06, 0.1, 0.0)), P0 + V((sx * 0.13, 0.18, -0.07)), P0 + V((sx * 0.16, 0.18, -0.19)), P0 + V((sx * 0.16, 0.09, -0.28)), P0 + V((sx * 0.16, -0.03, -0.33)), P0 + V((sx * 0.16, -0.14, -0.36))]  # (the U stays at shoulder height: higher, it read as ears)
        m.add(m.tube(pts, [0.04, 0.042, 0.044, 0.046, 0.046, 0.046, 0.046], 10), COP, 'chest', ch=2, gs=0.5, pat='engrave', pv=0.0)
        for i in (1, 3, 5): ring(m, pts[i], pts[i + 1] - pts[i - 1], 0.052, 0.01, VERD, 'chest', n=12, pat='metal')
        d = (pts[-1] - pts[-2]).normalized()
        m.add(m.cyl(pts[-1] + d * 0.05, 0.05, 0.12, rot=rot_to(d), seg=10, r2=0.085, cap=False), COP2, 'chest', pat='metal')
        m.add(m.cyl(pts[-1] + d * 0.03, 0.045, 0.08, rot=rot_to(d), seg=10), '#0a2014', 'chest', ch=4, gs=1.0)
    # ---- the head: a broad, heavy-jawed face; goggles pushed up on the brow; a cowl of the guild over the head
    hc = hd + V((0, 0.1, 0.03))
    m.add(m.metaballs([(hc, 0.115, (1.0, 1.0, 1.0)), (hc + V((0, -0.07, 0.03)), 0.09, (1.1, 0.75, 0.95))], res=0.01), SKIN, 'head', pat='skin')
    m.add(m.hull([V(p) for p in ((-0.07, -0.06, 0.08), (0.07, -0.06, 0.08), (-0.09, -0.12, 0.02), (0.09, -0.12, 0.02), (0, -0.15, 0.08), (0, -0.09, 0.11))], at=hc), SKIN, 'head', pat='skin', hard=True)  # the jaw
    both(lambda s, sx: eye(m, hc + V((sx * 0.045, 0.0, 0.106)), sx, 0.03, 0.012, '#0b3a24', '#d8ffe6', 3, 'head', tilt=6, depth=0.008, face_rot=(0, sx * 14, 0)))
    both(lambda s, sx: brow(m, hc + V((sx * 0.047, 0.028, 0.108)), sx, 0.038, '#2e2d29', 'head', drop=0.4, thick=0.02, depth=0.03, pat='skin'))
    m.add(m.box(hc + V((0, -0.075, 0.115)), (0.05, 0.007, 0.01), rot=(0, 0, 3)), INK, 'head')
    m.add(m.hull([V(p) for p in ((0, 0.02, 0.12), (0.012, -0.04, 0.13), (-0.012, -0.04, 0.13), (0, -0.04, 0.1))], at=hc), SKIN, 'head', pat='skin', hard=True)  # nose ridge
    for sx in (1, -1):  # the goggles: angular lens frames resting on the brow
        c = hc + V((sx * 0.045, 0.075, 0.095))
        m.add(m.hull([V(p) for p in ((-0.028, -0.016, 0), (0.028, -0.016, 0), (0.032, 0.016, 0), (-0.022, 0.02, 0), (-0.028, -0.016, -0.02), (0.028, -0.016, -0.02), (0.032, 0.016, -0.02), (-0.022, 0.02, -0.02))], at=c, rot=(-25, sx * 14, 0)), COP, 'head', hard=True, pat='metal')
        m.add(m.hull([V(p) for p in ((-0.02, -0.01, 0.004), (0.02, -0.01, 0.004), (0.024, 0.011, 0.004), (-0.016, 0.014, 0.004), (0, 0, 0.0))], at=c, rot=(-25, sx * 14, 0)), '#0e3a26', 'head', ch=3, gs=0.35, pat='glass')
    m.add(m.tube([hc + V((math.sin(a) * 0.118, 0.07, math.cos(a) * 0.118)) for a in [i / 14 * 2 * math.pi - math.pi for i in range(15)]], [0.008] * 15, 5, close=False), LEA2, 'head', pat='leather')
    m.add(m.hull([V(p) for p in ((-0.15, 0.06, -0.02), (0.15, 0.06, -0.02), (0, 0.17, -0.02), (-0.12, 0.13, -0.1), (0.12, 0.13, -0.1), (0, 0.15, -0.18), (-0.17, -0.12, -0.06), (0.17, -0.12, -0.06), (-0.12, -0.16, -0.16), (0.12, -0.16, -0.16), (0, 0.0, -0.2), (-0.14, -0.05, 0.05), (0.14, -0.05, 0.05))], at=hc), CLOTH, 'head', pat='cloth', hard=True)
    m.add(m.hull([V(p) for p in ((-0.2, 0.0, 0.1), (0.2, 0.0, 0.1), (-0.27, -0.08, -0.08), (0.27, -0.08, -0.08), (-0.14, 0.12, -0.12), (0.14, 0.12, -0.12), (0, 0.04, 0.15), (0, -0.06, -0.2))], at=nk + V((0, -0.02, 0))), CLOTH, ['chest', 'neck'], pat='cloth', hard=True)  # the cowl's shoulder cape
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.hull([V(p) for p in ((0, 0.1, 0.08), (sx * 0.13, 0.06, 0.08), (sx * 0.15, -0.08, 0.06), (sx * 0.04, -0.1, 0.08), (0, 0.1, -0.09), (sx * 0.14, 0.05, -0.1), (sx * 0.12, -0.1, -0.08))], at=a), COP, ['chest', 'arm' + s], hard=True, **EN)
        m.add(m.capsule(a + V((0, -0.04, 0)), f, 0.075, r2=0.068), LEA, ['chest', 'arm' + s, 'fore' + s], pat='leather')
        m.add(m.lathe([(0.07, 0.0), (0.085, 0.03), (0.09, 0.2), (0.08, 0.24)], 9), COP2, ['fore' + s, 'hand' + s], hard=True, pat='metal')
        m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((hn.x, 0, hn.y + 0.01)))
        hand(m, J, s, sx, 0.1, COP2, curl=0.55, thick=1.35, spread=1.05, pat='metal', knuckle=COP)
    both(arm)
    # ---- the apron: leather plates from the belt to the knee, front and back; a copper belt
    m.add(m.lathe([(0.0, -0.04), (0.2, -0.04), (0.215, 0.0), (0.2, 0.04), (0.0, 0.04)], 20), COP2, ['hips', 'spine'], pat='metal')
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((0, 0, hp.y + 0.04)) @ __import__('mathutils').Matrix.Diagonal((1, 0.8, 1, 1)))
    for zf in (1, -1):
        plate(m, [(-0.15, 0), (0.15, 0), (0.12, -0.42), (0.0, -0.48), (-0.12, -0.42)], 0.02, hp + V((0, 0.02, zf * 0.15)), (zf * 8, 0, 0), LEA2, ['hips', 'thighL', 'thighR'], pat='leather')
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t + V((0, 0.02, 0)), k, 0.1, r2=0.075), LEA, ['hips', 'thigh' + s, 'shin' + s], pat='leather')
        m.add(m.hull([V(p) for p in ((0, 0.05, 0.08), (sx * 0.08, 0.03, 0.05), (-sx * 0.06, 0.03, 0.05), (0, -0.06, 0.1), (0, 0.0, -0.06))], at=k), COP, 'shin' + s, hard=True, pat='metal')
        m.add(m.capsule(k, f + V((0, 0.1, 0)), 0.075, r2=0.065), LEA, ['shin' + s, 'foot' + s], pat='leather')
        m.add(m.lathe([(0.075, 0.0), (0.085, 0.03), (0.08, 0.26), (0.07, 0.3)], 9), COP2, ['shin' + s, 'foot' + s], hard=True, **EN)
        m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((k.x, -0.01, f.y + 0.08)))
        m.add(m.hull([V(p) for p in ((-0.06, 0.12, -0.07), (0.06, 0.12, -0.07), (-0.065, 0.0, -0.08), (0.065, 0.0, -0.08), (-0.065, 0.0, 0.15), (0.065, 0.0, 0.15), (-0.05, 0.07, 0.13), (0.05, 0.07, 0.13), (0, 0.04, 0.19))], at=f), LEA2, 'foot' + s, hard=True, pat='leather')
    both(leg)
    return m


# ====================================================================== HANGTIME: a Peripatan line-dancer
# Peripatans live in the canopy cities of the rainforest world Moss-Ka, hundreds of metres up, joined by glue lines
# they spin from glands at their wrists. Their children learn to swing before they walk; their elders are patient,
# soft-spoken and never fall. A dancer braids glass beads into the two head-tendrils and down the spine harness, one
# for every line they have crossed, and the beads light in a run when they fire. Long hooked fingers, a gripping tail.
def hangtime():
    m = Model('hangtime'); J = m.J
    VEL, VEL2, BONE, BRZ, LEA, CLOTH, INK = '#3a2e46', '#4a3a55', '#4e493f', '#4e4026', '#1a1512', '#141217', '#040305'
    hp, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    V_ = dict(pat='velvet')
    body = m.metaballs([(hp + V((0, 0.02, 0)), 0.13, (1.1, 0.85, 0.85)), (sp + V((0, 0.1, 0.0)), 0.12, (0.95, 1.1, 0.8)),
                        (ch + V((0, 0.14, 0.01)), 0.17, (1.25, 0.95, 0.8)), (ch + V((0, 0.25, -0.02)), 0.14, (1.6, 0.6, 0.78)), (nk + V((0, 0.02, 0)), 0.06, (1, 1.4, 1))], res=0.016)
    m.add(body, VEL, ['hips', 'spine', 'chest', 'neck'], **V_)
    # bone plates on the chest (a dancer's guard) and the harness: straps crossing chest and back
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((sx * 0.02, 0.24, 0.12), (sx * 0.16, 0.24, 0.08), (sx * 0.19, 0.16, 0.04), (sx * 0.1, 0.06, 0.12), (sx * 0.02, 0.1, 0.13), (sx * 0.12, 0.18, 0.13))], at=ch), BONE, 'chest', hard=True, pat='chitin', pv=0.0))
    for sx in (1, -1):
        for zf in (1, -1):
            pts = [ch + V((sx * 0.16, 0.3, zf * 0.06)), ch + V((sx * 0.06, 0.14, zf * 0.15)), ch + V((-sx * 0.06, 0.0, zf * 0.14)), sp + V((-sx * 0.14, 0.04, zf * 0.1))]
            m.add(m.tube(pts, [0.013] * 4, 5), LEA, ['spine', 'chest'], pat='leather')
    # the bead strings down the spine and the tail: the runway lights (channel 1, pattern bead: they fire in a run)
    tl = J['tail']
    m.bone('tail2', 'tail', tl + V((0, -0.2, -0.3)), tl + V((0, -0.42, -0.5)))
    m.bone('tail3', 'tail2', tl + V((0, -0.42, -0.5)), tl + V((0, -0.56, -0.72)))
    spine_pts = [nk + V((0, 0.0, -0.07)), ch + V((0, 0.24, -0.14)), ch + V((0, 0.08, -0.15)), sp + V((0, 0.06, -0.13)), hp + V((0, 0.06, -0.14)), tl + V((0, -0.06, -0.12)),
                 tl + V((0, -0.2, -0.3)), tl + V((0, -0.42, -0.5)), tl + V((0, -0.56, -0.72)), tl + V((0, -0.5, -0.9))]
    tail_r = [0.07, 0.06, 0.05, 0.034, 0.012]
    m.add(m.tube(spine_pts[5:], tail_r, 10), VEL2, ['hips', 'tail', 'tail2', 'tail3'], **V_)
    for i in range(6, 9): ring(m, spine_pts[i], spine_pts[i + 1] - spine_pts[i - 1], tail_r[i - 5] + 0.006, 0.01, BRZ, ['tail', 'tail2', 'tail3'], n=12, pat='metal')
    sk = ['chest', 'spine', 'hips', 'tail', 'tail2', 'tail3']
    n = 0
    for i in range(len(spine_pts) - 1):
        a, b = spine_pts[i], spine_pts[i + 1]
        for u in (0.25, 0.75):
            p = a + (b - a) * u; d = (b - a).normalized(); side = d.cross(V((0, 1, 0)))
            side = side.normalized() if side.length > 1e-3 else V((1, 0, 0))
            for sx in (1, -1):
                q = p + side * sx * 0.03 + V((0, 0, -0.012))
                m.add(m.hull([V(x) for x in ((0, 0.016, 0), (0.012, 0, 0), (-0.012, 0, 0), (0, -0.016, 0), (0, 0, -0.012), (0, 0, 0.004))], at=q), '#1c3a2a', sk, hard=True, ch=1, gs=1.0, pat='bead', pv=n / 18)
            n += 1
    # ---- the head: a long skull swept back, large slanted eyes (channel 3), long brow ridges, high bone cheeks, a small mouth
    hc = hd + V((0, 0.1, 0.03))
    m.add(m.metaballs([(hc, 0.095, (0.85, 1.1, 1.0)), (hc + V((0, 0.05, -0.09)), 0.08, (0.8, 0.85, 1.3)), (hc + V((0, -0.07, 0.04)), 0.06, (0.75, 0.9, 0.85))], res=0.009), VEL, 'head', pat='skin')
    both(lambda s, sx: eye(m, hc + V((sx * 0.036, 0.012, 0.085)), sx, 0.03, 0.013, '#0a3a1e', '#e4ffe9', 3, 'head', tilt=18, depth=0.008, face_rot=(0, sx * 20, 0)))
    both(lambda s, sx: brow(m, hc + V((sx * 0.038, 0.036, 0.086)), sx, 0.04, VEL2, 'head', drop=0.5, thick=0.012, depth=0.028, pat='skin'))
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((sx * 0.03, -0.02, 0.085), (sx * 0.07, -0.005, 0.05), (sx * 0.06, -0.05, 0.05), (sx * 0.035, -0.045, 0.08))], at=hc), BONE, 'head', hard=True))
    m.add(m.box(hc + V((0, -0.078, 0.085)), (0.026, 0.005, 0.008)), INK, 'head')
    # the two braided head-tendrils (bones antL0-2 / antR0-2), glass beads braided in
    def braid(s, sx):
        b0 = hc + V((sx * 0.05, 0.04, -0.1)); seg = [b0, b0 + V((sx * 0.06, -0.1, -0.12)), b0 + V((sx * 0.1, -0.3, -0.16)), b0 + V((sx * 0.12, -0.52, -0.14))]
        for k in range(3): m.bone('ant%s%d' % (s, k), 'head' if k == 0 else 'ant%s%d' % (s, k - 1), seg[k], seg[k + 1])
        for k in range(3):
            a, b = seg[k], seg[k + 1]; d = (b - a)
            for ph in (0, 2.1, 4.2):  # three strands twisted round each other
                pts = [a + d * (i / 6) + V((math.cos(ph + i * 1.3) * 0.012, 0, math.sin(ph + i * 1.3) * 0.012)) for i in range(7)]
                m.add(m.tube(pts, [0.012 - 0.002 * k] * 7, 5), VEL2, ['ant%s%d' % (s, k)], **V_)
            m.add(m.sphere(a + d * 0.8, 0.018 - 0.003 * k, 8, 6), '#1c3a2a', 'ant%s%d' % (s, k), ch=1, gs=0.8, pat='glass')
    both(braid)
    # a short cloth mantle over the left shoulder, a hood fold behind the neck
    m.add(m.hull([V(p) for p in ((0.0, 0.34, 0.1), (0.26, 0.3, 0.08), (0.3, 0.14, 0.04), (0.26, 0.0, 0.06), (0.0, 0.32, -0.12), (0.27, 0.26, -0.1), (0.3, 0.08, -0.08), (-0.1, 0.33, -0.1), (-0.12, 0.3, 0.06), (0.1, 0.04, 0.12))], at=ch), CLOTH, ['chest', 'armL'], pat='cloth', hard=True)
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.capsule(a, f, 0.055, r2=0.045), VEL, ['chest', 'arm' + s, 'fore' + s], **V_)
        m.add(m.capsule(f, hn + V((0, 0.03, 0)), 0.047, r2=0.038), VEL, ['fore' + s, 'hand' + s], **V_)
        # the glue bracer: bronze along the forearm, a glass gland and a nozzle at the wrist (channel 2)
        m.add(m.hull([V(p) for p in ((sx * 0.03, 0.0, 0.05), (sx * 0.06, 0.0, 0.0), (sx * 0.03, 0.0, -0.05), (sx * 0.04, -0.28, 0.04), (sx * 0.06, -0.28, 0.0), (sx * 0.04, -0.28, -0.04), (sx * -0.03, -0.14, 0.05), (sx * -0.03, -0.14, -0.05))], at=f + V((0, -0.02, 0))), BRZ, 'fore' + s, hard=True, pat='engrave', pv=0.0)
        m.add(m.cyl(f + V((sx * -0.02, -0.18, 0.045)), 0.022, 0.12, seg=8), '#1c3a20', 'fore' + s, ch=2, gs=1.0, pat='glass')
        spike(m, hn + V((sx * -0.01, 0.05, 0.05)), hn + V((sx * -0.01, -0.02, 0.07)), 0.014, BRZ, 'fore' + s, seg=6)
        hand(m, J, s, sx, 0.1, VEL2, curl=0.35, thick=0.95, flen=1.35, claw=0.3, claw_col=BONE, pat='skin')
    both(arm)
    m.add(m.lathe([(0.0, -0.03), (0.16, -0.03), (0.17, 0.0), (0.16, 0.03), (0.0, 0.03)], 20), LEA, ['hips', 'spine'], pat='leather')
    m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((0, 0, hp.y + 0.05)) @ __import__('mathutils').Matrix.Diagonal((1, 0.75, 1, 1)))
    plate(m, [(-0.09, 0), (0.09, 0), (0.06, -0.34), (0.0, -0.4), (-0.06, -0.34)], 0.012, hp + V((0, 0.03, 0.12)), (6, 0, 0), CLOTH, ['hips', 'thighL', 'thighR'], pat='cloth')
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t + V((0, 0.02, 0)), k, 0.072, r2=0.052), VEL, ['hips', 'thigh' + s, 'shin' + s], **V_)
        m.add(m.capsule(k, f + V((0, 0.06, 0)), 0.052, r2=0.04), VEL, ['shin' + s, 'foot' + s], **V_)
        for q in range(6): ring(m, k + V((0, -0.08 - q * 0.05, 0)), (0, 1, 0.3 * (-1) ** q), 0.054 - q * 0.002, 0.008, CLOTH, 'shin' + s, n=12, pat='cloth')
        m.add(m.hull([V(p) for p in ((-0.04, 0.07, -0.05), (0.04, 0.07, -0.05), (-0.045, 0.0, -0.06), (0.045, 0.0, -0.06), (-0.045, 0.0, 0.12), (0.045, 0.0, 0.12), (0, 0.04, 0.1))], at=f), VEL2, 'foot' + s, hard=True, **V_)
        for dx in (-0.03, 0.0, 0.03): spike(m, f + V((dx, 0.02, 0.11)), f + V((dx * 1.4, 0.0, 0.2)), 0.014, BONE, 'foot' + s)
    both(leg)
    return m


# ====================================================================== AIRMAIL: a Velai sky courier
# The Velai drift in the wind belts of a gas giant on rafts of living sail. Every Velai is a courier and a delivered
# message is sacred: the courier's seal (a folded-letter mark) is cut into the chest plate, message tubes ride on the
# bandolier, and the crest-helm carries the route. They fly in a sail-mantle rigged from wrist to hip and steer by a
# tall pair of mast sails grown from the shoulders. Calm faces, long hands, never touching the ground.
def airmail():
    m = Model('airmail'); J = m.J
    SKIN, COAT, COAT2, MET, MET2, SAIL, INK = '#55606e', '#18233a', '#22304e', '#6a727c', '#4a515a', '#1e3048', '#030407'
    hp, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    body = m.metaballs([(hp + V((0, 0.02, 0)), 0.13, (1.1, 0.85, 0.85)), (sp + V((0, 0.1, 0.0)), 0.12, (0.95, 1.1, 0.8)),
                        (ch + V((0, 0.14, 0.01)), 0.16, (1.25, 0.95, 0.8)), (ch + V((0, 0.24, -0.02)), 0.13, (1.6, 0.6, 0.78)), (nk + V((0, 0.02, 0)), 0.055, (1, 1.4, 1))], res=0.016)
    m.add(body, COAT, ['hips', 'spine', 'chest', 'neck'], pat='cloth')
    # the long courier coat: fitted, flaring to below the knee, split at the front
    coat = m.lathe([(0.0, 0.25), (0.15, 0.27), (0.2, 0.45), (0.17, 0.7), (0.15, 0.85), (0.14, 0.92), (0.0, 0.93)], 18)
    coat.data.transform(__import__('mathutils').Matrix.Translation((0, 0, hp.y - 0.92 + 0.0)) @ __import__('mathutils').Matrix.Diagonal((1, 0.8, 1, 1)))
    m.add(coat, COAT2, ['hips', 'thighL', 'thighR', 'shinL', 'shinR'], pat='cloth')
    # the chest plate with the courier's seal: a folded letter, cut and lit (channel 1, it brightens with the sail edge)
    m.add(m.hull([V(p) for p in ((-0.15, 0.28, 0.1), (0.15, 0.28, 0.1), (-0.18, 0.18, 0.04), (0.18, 0.18, 0.04), (-0.12, 0.02, 0.12), (0.12, 0.02, 0.12), (0, 0.16, 0.16), (0, 0.0, 0.14))], at=ch), MET, ['spine', 'chest'], hard=True, pat='metal')
    seal = ch + V((0, 0.15, 0.162))
    # the seal: a folded corner over a bar, cut into the plate (not an envelope icon)
    for (a, b) in (((-0.055, 0.035), (0.0, -0.01)), ((0.0, -0.01), (0.055, 0.035)), ((-0.035, 0.035), (0.0, 0.005)), ((0.0, 0.005), (0.035, 0.035)), ((-0.055, -0.035), (0.055, -0.035))):
        A, Bp = V((a[0], a[1], 0)), V((b[0], b[1], 0)); d = Bp - A
        m.add(m.box(seal + (A + Bp) / 2, (d.length + 0.008, 0.007, 0.008), rot=(0, 0, math.degrees(math.atan2(d.y, d.x)))), '#b8ffd8', 'chest', ch=1, gs=0.8)
    # bandolier of message tubes, right shoulder to left hip
    a0, a1 = ch + V((-0.15, 0.3, 0.1)), hp + V((0.15, 0.08, 0.12))
    strap = [a0 + (a1 - a0) * (i / 6) + V((0, 0, 0.04 * math.sin(i / 6 * math.pi))) for i in range(7)]
    m.add(m.tube(strap, [0.014] * 7, 5), '#1a1612', ['hips', 'spine', 'chest'], pat='leather')
    for i in (2, 3, 4):
        d = (strap[i + 1] - strap[i - 1]).normalized()
        m.add(m.cyl(strap[i] + V((0, 0, 0.03)), 0.018, 0.09, rot=rot_to(d), seg=8), MET2, ['spine', 'chest'], pat='engrave', pv=0.0)
    # ---- the head: a long calm face under a swept crest-helm; narrow eyes, a fine brow, high cheekbones, a thin mouth
    hc = hd + V((0, 0.1, 0.02))
    m.add(m.metaballs([(hc, 0.092, (0.85, 1.12, 1.0)), (hc + V((0, -0.07, 0.035)), 0.06, (0.8, 0.9, 0.85))], res=0.009), SKIN, 'head', pat='skin')
    m.add(m.hull([V(p) for p in ((0, 0.11, 0.07), (0.075, 0.07, 0.06), (-0.075, 0.07, 0.06), (0.085, 0.05, -0.07), (-0.085, 0.05, -0.07), (0, 0.15, -0.04), (0, 0.24, -0.34), (0.03, 0.17, -0.3), (-0.03, 0.17, -0.3), (0, 0.04, -0.12), (0.07, -0.02, -0.02), (-0.07, -0.02, -0.02))], at=hc), MET2, 'head', hard=True, pat='engrave', pv=0.8, ch=1, gs=0.7)
    both(lambda s, sx: eye(m, hc + V((sx * 0.035, 0.01, 0.087)), sx, 0.027, 0.01, '#0e3a2a', '#eafff2', 3, 'head', tilt=8, depth=0.007, face_rot=(0, sx * 18, 0)))
    both(lambda s, sx: brow(m, hc + V((sx * 0.036, 0.03, 0.088)), sx, 0.034, '#2a313c', 'head', drop=0.25, thick=0.01, depth=0.024, pat='skin'))
    both(lambda s, sx: m.add(m.hull([V(p) for p in ((sx * 0.03, -0.02, 0.085), (sx * 0.068, -0.01, 0.05), (sx * 0.055, -0.055, 0.05), (sx * 0.032, -0.05, 0.08))], at=hc), SKIN, 'head', hard=True, pat='skin'))
    m.add(m.box(hc + V((0, -0.075, 0.087)), (0.028, 0.004, 0.008)), INK, 'head')
    # ---- the mast sails: two tall curved sails grown from the shoulder blades, in a V behind the head (the kite);
    # their leading edges glow (channel 1) and they billow (pattern sail)
    import bmesh
    from blib import B
    def mast(sx):
        root = ch + V((sx * 0.08, 0.26, -0.16)); rows, cols = 12, 6
        bm = bmesh.new(); vs = []
        def pt(u, w):  # u across the sail 0..1 (front edge..back edge), w up 0..1
            hgt = 0.95 * w; back = -0.1 - 0.45 * u * (1 - 0.5 * w) - 0.25 * w * w
            out = sx * (0.05 + 0.32 * w + 0.05 * u)
            return root + V((out, hgt * (1 - 0.35 * u * u), back * (1 - 0.6 * w * u)))
        for i in range(rows + 1):
            row = []
            for k in range(cols + 1):
                w = i / rows; u = k / cols * (1 - 0.92 * w)
                row.append(bm.verts.new(B(pt(u, w))))
            vs.append(row)
        for i in range(rows):
            for k in range(cols): bm.faces.new((vs[i][k], vs[i][k + 1], vs[i + 1][k + 1], vs[i + 1][k]))
        o = m._obj(bm, 'mast'); m.mod(o, 'SOLIDIFY', thickness=0.014, offset=0)
        m.add(o, SAIL, 'chest', pat='sail', pvf=lambda p: max(0.0, min(1.0, (p.y - root.y) * 1.2)))
        lead = [pt(0, i / 10) for i in range(11)]
        m.add(m.tube(lead, [0.016 - 0.0012 * i for i in range(11)], 6), '#0e3a2a', 'chest', ch=1, gs=1.0)
        for kk in (0.4, 0.75):
            m.add(m.tube([pt(kk * (1 - 0.92 * (i / 8)), i / 8) for i in range(9)], [0.008] * 9, 5), MET2, 'chest', pat='metal')
    mast(1); mast(-1)
    # ---- the sail-mantle: a membrane from the arm to the body side, folded at rest, a wing when the arms spread
    def mantle(s, sx):
        rows, cols = 14, 6; bm = bmesh.new(); vs = []
        def pt(u, v):
            y = J['arm' + s].y + 0.02 - v * 1.0
            x = sx * (0.04 + 0.17 * u) * (1 + 0.15 * v)
            z = -0.15 + 0.12 * u * u - 0.03 * v
            return V((x, y, z))
        for i in range(rows + 1):
            row = []
            for k in range(cols + 1): row.append(bm.verts.new(B(pt(k / cols, i / rows))))
            vs.append(row)
        for i in range(rows):
            for k in range(cols): bm.faces.new((vs[i][k], vs[i][k + 1], vs[i + 1][k + 1], vs[i + 1][k]))
        o = m._obj(bm, 'mantle'); m.mod(o, 'SOLIDIFY', thickness=0.01, offset=0)
        m.add(o, SAIL, ['chest', 'spine', 'hips', 'arm' + s, 'fore' + s, 'hand' + s], pat='cloth')
        m.add(m.tube([pt(1, i / rows) + V((0, 0, 0.004)) for i in range(rows + 1)], [0.007] * (rows + 1), 5), '#0e3a2a', ['chest', 'arm' + s, 'fore' + s, 'hand' + s, 'hips'], ch=1, gs=0.6)
        # streamers off the mantle's hem: they sway (pattern tendril) and spark at the tips (channel 2)
        for k in range(4):
            top = pt((k + 0.5) / 4, 1.0); L_ = 0.3 + 0.08 * (k % 2)
            pts = [top + V((0, -L_ * i / 5, -0.05 * (i / 5) ** 2)) for i in range(6)]
            m.add(m.tube(pts, [0.012 - 0.0018 * i for i in range(6)], 4), SAIL, ['hips', 'thigh' + s], pat='tendril', pvf=lambda p, t=top, L=L_: min(1.0, (t.y - p.y) / L))
            m.add(m.sphere(pts[-1], 0.012, 6, 4), '#1c3a2a', ['hips', 'thigh' + s], ch=2, gs=1.0, pat='tendril', pv=1.0)
    both(mantle)
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.hull([V(p) for p in ((0, 0.07, 0.06), (sx * 0.1, 0.04, 0.06), (sx * 0.11, -0.06, 0.04), (0, 0.07, -0.07), (sx * 0.1, 0.03, -0.07), (sx * 0.05, -0.07, 0.0))], at=a), MET, ['chest', 'arm' + s], hard=True, pat='engrave', pv=0.0)
        m.add(m.capsule(a, f, 0.05, r2=0.043), COAT2, ['chest', 'arm' + s, 'fore' + s], pat='cloth')
        m.add(m.capsule(f, hn + V((0, 0.03, 0)), 0.044, r2=0.036), COAT2, ['fore' + s, 'hand' + s], pat='cloth')
        m.add(m.lathe([(0.046, 0.0), (0.052, 0.03), (0.05, 0.16), (0.044, 0.19)], 9), MET2, ['fore' + s, 'hand' + s], hard=True, pat='engrave', pv=0.6, ch=1, gs=0.5)
        m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((hn.x, 0, hn.y + 0.02)))
        hand(m, J, s, sx, 0.095, SKIN, curl=0.3, thick=0.9, flen=1.2, pat='skin')
    both(arm)
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t + V((0, 0.02, 0)), k, 0.068, r2=0.05), COAT, ['hips', 'thigh' + s, 'shin' + s], pat='cloth')
        m.add(m.capsule(k, f + V((0, 0.05, 0)), 0.05, r2=0.036), COAT, ['shin' + s, 'foot' + s], pat='cloth')
        m.add(m.lathe([(0.05, 0.0), (0.056, 0.04), (0.054, 0.3), (0.046, 0.34)], 9), MET2, ['shin' + s, 'foot' + s], hard=True, pat='metal')
        m.parts[-1].obj.data.transform(__import__('mathutils').Matrix.Translation((k.x, -0.01, f.y + 0.06)))
        m.add(m.hull([V(p) for p in ((-0.035, 0.07, -0.04), (0.035, 0.07, -0.04), (-0.04, 0.0, -0.05), (0.04, 0.0, -0.05), (-0.03, 0.0, 0.12), (0.03, 0.0, 0.12), (0, 0.02, 0.22), (0, 0.05, 0.08))], at=f), MET, 'foot' + s, hard=True, pat='metal')
    both(leg)
    return m
