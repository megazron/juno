# Character builders, part B: the three enemies and U-TURN, HANGTIME, AIRMAIL. Rig space: X left, Y up, Z forward.
import math
from mathutils import Vector as V
from blib import Model
from anat import eye, brow, blade, spike

def both(fn):
    for side, sx in (('L', 1), ('R', -1)): fn(side, sx)

LAC, LAC2, GOLD, GOLD2 = '#1a0f10', '#2a1517', '#c9a14a', '#8a6a2a'


# ====================================================================== Gloss Hound: a lacquered construct hound
def hound():
    m = Model('hound'); J = m.J
    hp, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    # deep chest, tucked waist, haunches: one fused glossy body
    # (step 3) one fused body with a deep dog chest and the shoulders and haunches inside it (separate balls read as a balloon horse)
    body = m.metaballs([(ch + V((0, -0.06, 0.04)), 0.29, (0.9, 1.1, 1.15)), (sp + V((0, 0.0, 0.0)), 0.22, (0.85, 0.85, 1.3)), (hp + V((0, 0.02, -0.02)), 0.24, (0.95, 0.95, 1.05)),
                        (J['armL'] + V((0, 0.02, 0)), 0.14, (0.75, 1.3, 1.0)), (J['armR'] + V((0, 0.02, 0)), 0.14, (0.75, 1.3, 1.0)),
                        (J['thighL'] + V((0, -0.04, 0.02)), 0.16, (0.75, 1.3, 1.15)), (J['thighR'] + V((0, -0.04, 0.02)), 0.16, (0.75, 1.3, 1.15))], res=0.02)
    # (step 4) cracked lacquer: the coat is a glossy shell crazed all over, its cracks seamed in gold that glows while the
    # coat holds (channel 1); blade spines raked back along the back, armour plates on the shoulders and haunches
    m.add(body, LAC, ['hips', 'spine', 'chest'], pat='stone', pv=1.0, ch=1, gs=1.0)
    for i, z in enumerate([0.26, 0.12, -0.03, -0.18, -0.34, -0.5]):
        y = {0: 0.9, 1: 0.9, 2: 0.84, 3: 0.8, 4: 0.82, 5: 0.8}[i] - 0.06
        bn = 'chest' if z > 0.05 else 'spine' if z > -0.25 else 'hips'
        blade(m, V((0, y, z)), V((0, y + 0.2 - i * 0.015, z - 0.16)), 0.1, 0.03, LAC2, bn, side=V((0, 0, 1)), curve=0.08, pat='lacquer')
        blade(m, V((0, y + 0.05, z - 0.03)), V((0, y + 0.2 - i * 0.015, z - 0.165)), 0.02, 0.034, GOLD, bn, side=V((0, 0, 1)), curve=0.08, ch=1, gs=1.0)
    for sx in (1, -1):
        m.add(m.hull([V(p) for p in ((sx * 0.1, 0.12, 0.12), (sx * 0.24, 0.06, 0.1), (sx * 0.26, -0.12, 0.06), (sx * 0.2, 0.1, -0.12), (sx * 0.25, -0.1, -0.1), (sx * 0.12, 0.14, -0.06))], at=J['arm' + ('L' if sx > 0 else 'R')] + V((-sx * 0.16, 0.12, -0.06))), LAC2, ['chest', 'arm' + ('L' if sx > 0 else 'R')], hard=True, pat='lacquer')
        m.add(m.hull([V(p) for p in ((sx * 0.1, 0.12, 0.1), (sx * 0.25, 0.04, 0.08), (sx * 0.24, -0.14, 0.04), (sx * 0.18, 0.1, -0.16), (sx * 0.24, -0.1, -0.14), (sx * 0.1, 0.14, -0.1))], at=J['thigh' + ('L' if sx > 0 else 'R')] + V((-sx * 0.16, 0.1, 0.0))), LAC2, ['hips', 'thigh' + ('L' if sx > 0 else 'R')], hard=True, pat='lacquer')
    # gold seam lines along the flanks
    both(lambda s, sx: m.add(m.tube([ch + V((sx * 0.21, 0.05, 0.12)), ch + V((sx * 0.22, -0.02, -0.12)), sp + V((sx * 0.15, -0.05, -0.05)), hp + V((sx * 0.19, 0.0, 0.05))], [0.008] * 4, 5), GOLD, ['hips', 'spine', 'chest'], ch=1, gs=1.0))
    # neck and the long wedge head with gold slit eyes (channel 2)
    m.add(m.capsule(nk + V((0, -0.08, -0.12)), nk + V((0, 0.06, 0.08)), 0.11, r2=0.085), LAC, ['chest', 'neck', 'head'], pat='lacquer')
    hc = hd + V((0, 0.02, 0.12))
    # (step 3) a bigger, broader, wolfish head (a small head on long legs read as a horse): wide skull, heavy jaw, short muzzle
    m.add(m.metaballs([(hc + V((0, 0.0, -0.02)), 0.17, (1.15, 0.9, 1.0)), (hc + V((0, -0.04, 0.13)), 0.1, (1.0, 0.75, 1.0))], res=0.014), LAC, 'head', pat='lacquer')
    m.add(m.box(hc + V((0, -0.1, 0.08)), (0.17, 0.06, 0.17), rot=(8, 0, 0), bevel=0.02), LAC2, 'head', pat='lacquer')  # jaw
    for sx_ in (1, -1):  # gold fangs
        m.add(m.cyl(hc + V((sx_ * 0.055, -0.1, 0.16)), 0.014, 0.05, r2=0.002, rot=(180, 0, 0), seg=6), GOLD, 'head', pat='metal')
    # a lacquer ruff of plates round the neck: a heavy front end
    for k in range(7):
        a_ = (k - 3) / 3 * 1.25
        m.add(m.extrude([(-0.05, 0), (0.05, 0), (0.0, 0.2)], 0.03, at=nk + V((math.sin(a_) * 0.15, -0.02 + math.cos(a_) * 0.08, -0.06)), rot=(-60, 0, -math.degrees(a_) * 0.8), bevel=0.006), LAC2, ['chest', 'neck'], pat='lacquer', hard=True)
    def eye_(s, sx):
        eye(m, hc + V((sx * 0.07, 0.05, 0.135)), sx, 0.04, 0.014, '#3a1a06', '#fff0c0', 2, 'head', tilt=20, depth=0.012, face_rot=(0, sx * 30, 0))
        brow(m, hc + V((sx * 0.07, 0.075, 0.14)), sx, 0.05, LAC2, 'head', drop=0.7, thick=0.025, depth=0.04, pat='lacquer')
        m.add(m.extrude([(-0.03, 0), (0.05, 0.0), (0.0, 0.18)], 0.035, at=hc + V((sx * 0.1, 0.09, -0.06)), rot=(-10, 0, sx * -18), bevel=0.005), LAC2, 'head', pat='lacquer', hard=True)  # tall ears
    both(eye_)
    m.add(m.tube([hc + V((0, 0.085, 0.16)), hc + V((0, 0.12, 0.0)), hc + V((0, 0.1, -0.12))], [0.006, 0.01, 0.006], 5), GOLD, 'head', ch=1, gs=1.0)
    def leg(s, sx):
        for (a, b, c, tag) in (('arm', 'fore', 'hand', 'f'), ('thigh', 'shin', 'foot', 'b')):
            ja, jb, jc = J[a + s], J[b + s], J[c + s]
            m.add(m.capsule(ja, jb, 0.085, r2=0.06), LAC, [a + s, b + s], pat='lacquer')
            m.add(m.capsule(jb, jc + V((0, 0.04, 0)), 0.048, r2=0.04), LAC2, [b + s, c + s], pat='lacquer')
            m.add(m.sphere(jb, 0.055, 8, 6), GOLD, b + s, pat='metal')
            m.add(m.metaballs([(jc + V((0, 0.035, 0.05)), 0.07, (1.05, 0.6, 1.3))], res=0.012), LAC2, c + s, pat='lacquer')  # big paw
            for dx in (-0.035, 0, 0.035): m.add(m.cyl(jc + V((dx, 0.02, 0.13)), 0.011, 0.05, r2=0.002, rot=(80, 0, 0), seg=6), GOLD, c + s, pat='metal')  # claws
    both(leg)
    tl = J['tail']
    m.add(m.tube([tl, tl + V((0, 0.08, -0.12)), tl + V((0, 0.14, -0.26)), tl + V((0, 0.12, -0.36))], [0.04, 0.03, 0.02, 0.008], 8), LAC, 'tail', pat='lacquer')
    m.add(m.sphere(tl + V((0, 0.12, -0.37)), 0.025, 8, 6, scale=(1, 1, 1.6)), GOLD, 'tail', ch=1, gs=1.0)
    return m


# ====================================================================== Varnisher: a lean lacquer sprayer with a glowing tank
def varnisher():
    m = Model('varnisher'); J = m.J
    hp, sp, ch, nk, hd = J['hips'], J['spine'], J['chest'], J['neck'], J['head']
    TANK = '#5a1d22'
    # a long lacquer coat of plates over a thin body
    m.add(m.lathe([(0.0, 0.6), (0.17, 0.62), (0.15, 0.8), (0.13, 1.0), (0.16, 1.22), (0.19, 1.42), (0.12, 1.5), (0.0, 1.52)], 18), LAC, ['hips', 'spine', 'chest'], pat='lacquer')
    m.add(m.box(ch + V((0, 0.12, 0.13)), (0.03, 0.34, 0.02)), GOLD, ['spine', 'chest'], ch=1, gs=1.0)
    for y in (0.65, 0.85):
        m.add(m.tube([V((math.cos(t) * 0.16, y, math.sin(t) * 0.16)) for t in [i / 16 * 2 * math.pi for i in range(17)]], [0.008] * 17, 5), GOLD, ['hips', 'spine'], ch=1, gs=1.0)
    # shoulder plates
    both(lambda s, sx: m.add(m.sphere(ch + V((sx * 0.2, 0.27, 0)), 0.09, 14, 10, scale=(1.3, 0.7, 1.1)), LAC2, ['chest', 'arm' + s], pat='lacquer'))
    # the pot head: a lidded jar with a single gold visor slit (channel 2)
    hc = hd + V((0, 0.1, 0.02))
    pot = m.lathe([(0.0, -0.1), (0.1, -0.1), (0.125, -0.02), (0.12, 0.08), (0.09, 0.12), (0.0, 0.125)], 18)
    pot.data.transform(__import__('mathutils').Matrix.Translation((hc.x, -hc.z, hc.y)))
    m.add(pot, LAC, 'head', pat='lacquer')
    m.add(m.cyl(hc + V((0, 0.12, 0)), 0.1, 0.03, seg=18, bevel=0.006), GOLD, 'head', pat='metal')
    m.add(m.box(hc + V((0, 0.02, 0.118)), (0.15, 0.024, 0.02), bevel=0.004), '#3a2a08', 'head', ch=2, gs=1.0)
    m.add(m.capsule(nk + V((0, -0.04, 0)), nk + V((0, 0.06, 0)), 0.05), LAC2, ['chest', 'neck', 'head'])
    # the varnish tank on its back: glass, glowing red (channel 3), gold bands, a hose to the spray-arm
    tc = ch + V((0, 0.14, -0.21))
    m.add(m.cyl(tc, 0.12, 0.38, seg=18, bevel=0.02), TANK, 'chest', ch=3, gs=0.8, pat='glass')
    for dy in (-0.17, 0.17): m.add(m.cyl(tc + V((0, dy, 0)), 0.13, 0.04, seg=18), GOLD, 'chest', pat='metal')
    m.add(m.tube([tc + V((-0.08, -0.18, 0.02)), ch + V((-0.24, -0.05, -0.08)), J['armR'] + V((-0.05, -0.12, -0.04)), J['foreR'] + V((-0.04, 0.0, -0.03))], [0.022] * 4, 8), LAC2, ['chest', 'armR', 'foreR'])
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.capsule(a, f, 0.05, r2=0.045), LAC2, ['chest', 'arm' + s, 'fore' + s], pat='lacquer')
        if s == 'L':
            m.add(m.capsule(f, hn, 0.045, r2=0.04), LAC, ['fore' + s, 'hand' + s], pat='lacquer')
            for k in range(3): m.add(m.capsule(hn + V((0.02 * (k - 1), -0.02, 0.02)), hn + V((0.03 * (k - 1), -0.12, 0.05)), 0.014, r2=0.006), GOLD, 'hand' + s, pat='metal')
        else:
            m.add(m.capsule(f, hn, 0.07, r2=0.06), LAC, ['fore' + s, 'hand' + s], pat='lacquer')
            m.add(m.cyl(hn + V((0, -0.1, 0)), 0.05, 0.3, seg=14, r2=0.035, bevel=0.01), GOLD, 'hand' + s, pat='metal')
            m.add(m.cyl(hn + V((0, -0.26, 0)), 0.04, 0.03, seg=12), '#3a0a0a', 'hand' + s, ch=4, gs=1.0)
    both(arm)
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t, k, 0.06, r2=0.05), LAC2, ['hips', 'thigh' + s, 'shin' + s], pat='lacquer')
        m.add(m.capsule(k, f + V((0, 0.05, 0)), 0.05, r2=0.04), LAC, ['shin' + s, 'foot' + s], pat='lacquer')
        m.add(m.sphere(k, 0.055, 10, 8), GOLD, 'shin' + s, pat='metal')
        m.add(m.metaballs([(f + V((0, 0.03, 0.05)), 0.06, (0.8, 0.55, 1.6))], res=0.012), GOLD, 'foot' + s, pat='metal')
    both(leg)
    for (x, y, z) in [(0.12, 0.62, 0.05), (-0.1, 0.6, -0.06), (0.04, 0.6, 0.13)]:
        m.add(m.sphere(V((x, y, z)), 0.022, 8, 6, scale=(1, 2, 1)), LAC2, 'hips', pat='lacquer')
    return m


# ====================================================================== Shellback Keeper: a Halcyon guard robot with a tower shield
def shell():
    m = Model('shell'); J = m.J
    SHELL, SHELL2, SLATE, VISOR = '#3b4046', '#2c3036', '#15181b', '#9fc9c2'  # (step 4) gunmetal, not salt-bone
    hp, sp, ch, hd = J['hips'], J['spine'], J['chest'], J['head']
    # a heavy rounded carapace with panel lines
    m.add(m.sphere(ch + V((0, 0.2, -0.04)), 1, 24, 16, scale=(0.4, 0.3, 0.3)), SHELL, ['spine', 'chest'], pat='metal')
    m.add(m.sphere(ch + V((0, 0.22, -0.12)), 1, 20, 14, scale=(0.36, 0.3, 0.24)), SHELL2, 'chest', pat='metal')
    m.add(m.box(sp + V((0, 0.06, 0)), (0.46, 0.22, 0.32), bevel=0.06), SLATE, ['hips', 'spine'], pat='metal')
    m.add(m.box(hp, (0.42, 0.2, 0.3), bevel=0.06), SHELL2, 'hips', pat='metal')
    # glowing seams on the chest (channel 3)
    for x in (-0.12, 0.12): m.add(m.box(ch + V((x, 0.22, 0.27)), (0.015, 0.22, 0.02), rot=(-15, 0, 0)), '#0d3a3a', 'chest', ch=3, gs=1.0)
    # the helmet head with a teal visor (channel 1)
    hc = hd + V((0, 0.1, 0.02))
    m.add(m.sphere(hc, 0.16, 18, 12, scale=(1.0, 0.8, 1.0)), SHELL, 'head', pat='metal')
    m.add(m.box(hc + V((0, 0.0, 0.135)), (0.24, 0.06, 0.04), bevel=0.012), '#0d3a3a', 'head', ch=1, gs=1.0)
    m.add(m.box(hc + V((0, 0.12, 0)), (0.04, 0.08, 0.26), bevel=0.01), VISOR, 'head', pat='metal')
    def arm(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.sphere(a + V((sx * 0.02, 0.02, 0)), 0.13, 16, 10), SHELL, ['chest', 'arm' + s], pat='metal')
        m.add(m.capsule(a, f, 0.075), SLATE, ['arm' + s, 'fore' + s], pat='metal')
        m.add(m.sphere(f, 0.08, 10, 8), SLATE, 'fore' + s, pat='metal')
        m.add(m.capsule(f + V((0, -0.02, 0)), hn, 0.11, r2=0.1), SHELL, ['fore' + s, 'hand' + s], pat='metal')
        m.add(m.box(hn + V((0, -0.07, 0)), (0.18, 0.17, 0.18), bevel=0.04), SLATE, 'hand' + s, pat='metal')
    both(arm)
    # the tower shield on the left forearm: hidden when broken (channel 2 visibility + its glow)
    sc = J['foreL'] + V((-0.02, -0.16, 0.17))
    m.add(m.box(sc, (0.1, 0.95, 0.62), bevel=0.05, seg=2), '#30353b', 'foreL', ch=2, gs=0.0, pat='engrave', pv=0.0)
    m.add(m.box(sc + V((0, 0, 0.0)), (0.105, 0.8, 0.08)), VISOR, 'foreL', ch=2, gs=1.0)
    m.add(m.box(sc + V((0, 0.2, 0.0)), (0.105, 0.08, 0.48)), VISOR, 'foreL', ch=2, gs=1.0)
    def leg(s, sx):
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t, k, 0.1, r2=0.09), SLATE, ['hips', 'thigh' + s, 'shin' + s], pat='metal')
        m.add(m.sphere(k, 0.1, 10, 8), SLATE, 'shin' + s, pat='metal')
        m.add(m.capsule(k, f + V((0, 0.08, 0)), 0.12, r2=0.11), SHELL, ['shin' + s, 'foot' + s], pat='metal')
        m.add(m.box(f + V((0, 0.05, 0.06)), (0.22, 0.1, 0.32), bevel=0.04), SLATE, 'foot' + s, pat='metal')
    both(leg)
    return m


# ====================================================================== U-TURN: an armoured beetle with a U-shaped steam pipe
def uturn():
    m = Model('uturn'); J = m.J
    COP, COP2, GLASS, DARK, BRASS = '#b8653a', '#8a4526', '#cfe8f0', '#3a1d10', '#d9a441'
    hp, sp, ch, hd = J['hips'], J['spine'], J['chest'], J['head']
    # the domed shell (elytra) over the abdomen, a thorax plate, a seam down the middle
    m.add(m.sphere(hp + V((0, 0.06, 0.02)), 1, 26, 16, scale=(0.4, 0.3, 0.46)), COP, ['hips', 'spine'], pat='metal')
    m.add(m.box(hp + V((0, 0.36, 0.02)), (0.02, 0.02, 0.8)), DARK, ['hips', 'spine'])
    m.add(m.sphere(ch + V((0, 0.02, 0.0)), 1, 20, 12, scale=(0.3, 0.2, 0.22)), COP2, ['spine', 'chest'], pat='metal')
    m.add(m.sphere(hp + V((0, -0.08, 0.0)), 1, 18, 10, scale=(0.34, 0.12, 0.4)), DARK, ['hips', 'spine'], pat='metal')  # belly
    # two glass reactor tanks set in the shell: the liquid shows the reagent (channel 1)
    for sx in (1, -1):
        tc = hp + V((sx * 0.2, 0.25, -0.04))
        m.add(m.sphere(tc, 0.11, 16, 12, scale=(1, 0.9, 1.3)), '#2a3a44', 'hips', ch=1, gs=1.0, pat='glass')
        m.add(m.tube([tc + V((math.cos(t) * 0.115, -0.04, math.sin(t) * 0.15)) for t in [i / 16 * 2 * math.pi for i in range(17)]], [0.016] * 17, 6), BRASS, 'hips', pat='metal')
    # the U-pipe: twin barrels up out of the shell, over in a U, bell mouths facing back (channel 2 heat, 4 jet)
    tl = J['tail']
    def pipe(sx):
        pts = [tl + V((sx * 0.08, -0.08, 0.32)), tl + V((sx * 0.08, 0.25, 0.32)), tl + V((sx * 0.08, 0.55, 0.22)), tl + V((sx * 0.08, 0.66, 0.0)), tl + V((sx * 0.08, 0.6, -0.2)), tl + V((sx * 0.08, 0.44, -0.3)), tl + V((sx * 0.08, 0.32, -0.36))]
        m.add(m.tube(pts, [0.055, 0.06, 0.06, 0.06, 0.06, 0.06, 0.06], 12), COP, 'tail', ch=2, gs=0.6, pat='metal')
        for i in (1, 3, 5): m.add(m.tube([pts[i] + V((math.cos(t) * 0.0, 0, 0)) + V((math.cos(t) * 0.068, math.sin(t) * 0.068, 0)) for t in [k / 12 * 2 * math.pi for k in range(13)]], [0.012] * 13, 5), BRASS, 'tail', pat='metal')
        bell = m.cyl(pts[-1] + V((0, -0.06, -0.05)), 0.065, 0.12, rot=(-140, 0, 0), seg=14, r2=0.1, cap=False)
        m.add(bell, BRASS, 'tail', pat='metal')
        m.add(m.cyl(pts[-1] + V((0, -0.06, -0.05)), 0.06, 0.1, rot=(-140, 0, 0), seg=12), '#3a0a04', 'tail', ch=4, gs=1.0)
    pipe(1); pipe(-1)
    # head: small, two eyes (channel 3), mandibles
    hc = hd + V((0, 0.0, 0.06))
    m.add(m.sphere(hc, 0.13, 16, 12, scale=(1.0, 0.75, 0.9)), COP2, 'head', pat='metal')
    both(lambda s, sx: m.add(m.sphere(hc + V((sx * 0.08, 0.04, 0.08)), 0.03, 10, 8), '#3a2a08', 'head', ch=3, gs=1.0))
    both(lambda s, sx: m.add(m.capsule(hc + V((sx * 0.05, -0.05, 0.1)), hc + V((sx * 0.02, -0.07, 0.2)), 0.018, r2=0.008), DARK, 'head'))
    # the front claws on the arms: an upper arm, a pincer with a moving jaw (extra bone clawXa)
    def claw(s, sx):
        a, f, hn = J['arm' + s], J['fore' + s], J['hand' + s]
        m.add(m.capsule(a, f, 0.045, r2=0.04), DARK, ['chest', 'arm' + s, 'fore' + s], pat='metal')
        m.add(m.capsule(f, hn + V((0, 0.04, 0)), 0.06, r2=0.075), COP, ['fore' + s, 'hand' + s], pat='metal')
        m.add(m.metaballs([(hn + V((0, -0.03, 0)), 0.07, (0.8, 1.2, 0.9)), (hn + V((0, -0.12, 0.02)), 0.04, (0.7, 1.4, 0.8))], res=0.012), COP, 'hand' + s, pat='metal')
        m.bone('claw%sa' % s, 'hand' + s, hn + V((sx * 0.03, -0.02, 0)), hn + V((sx * 0.06, -0.14, 0)))
        m.add(m.capsule(hn + V((sx * 0.04, -0.03, 0)), hn + V((sx * 0.07, -0.15, 0.02)), 0.025, r2=0.01), BRASS, 'claw%sa' % s, pat='metal')
    both(claw)
    # six legs: front and middle legs on extra bones, the back pair on the rig's thighs
    def leg6(s, sx):
        for name, par, root in (('front' + s, 'chest', ch + V((sx * 0.2, -0.08, -0.04))), ('mid' + s, 'spine', sp + V((sx * 0.24, -0.12, 0.0)))):
            knee = root + V((sx * 0.08, -0.18, 0.02)); foot = V((root.x + sx * 0.1, 0.0, root.z + 0.03))
            m.bone(name, par, root, knee)
            m.add(m.capsule(root, knee, 0.035, r2=0.03), DARK, name, pat='metal')
            m.add(m.capsule(knee, foot, 0.03, r2=0.016), COP2, name, pat='metal')
        t, k, f = J['thigh' + s], J['shin' + s], J['foot' + s]
        m.add(m.capsule(t, k + V((sx * 0.06, 0, 0)), 0.04, r2=0.034), DARK, ['thigh' + s, 'shin' + s], pat='metal')
        m.add(m.capsule(k + V((sx * 0.06, 0, 0)), f + V((sx * 0.08, 0.02, -0.02)), 0.032, r2=0.016), COP2, ['shin' + s, 'foot' + s], pat='metal')
    both(leg6)
    return m


# ====================================================================== HANGTIME: a rearing velvet worm
def hangtime():
    m = Model('hangtime'); J = m.J
    PLUM, PLUM2, BELLY, AMBER, INK = '#5b2a5e', '#4a2150', '#8a5a7a', '#ffb020', '#1a0a1c'
    tl = J['tail']
    m.bone('tail2', 'tail', tl + V((0, 0.0, -0.36)), tl + V((0, 0.0, -0.66)))
    m.bone('tail3', 'tail2', tl + V((0, 0.0, -0.66)), tl + V((0, 0.0, -0.9)))
    chain = ['head', 'neck', 'chest', 'spine', 'hips', 'tail', 'tail2', 'tail3']
    # the spine of the body: head tip, the rearing S-curve, down to the floor and back to the tail tip
    hd = J['head']
    pts = [hd + V((0, 0.16, 0.12)), hd + V((0, 0.06, 0.06)), J['neck'] + V((0, 0.08, 0.0)), J['chest'] + V((0, 0.12, 0.04)), J['chest'] + V((0, -0.08, -0.04)),
           J['spine'] + V((0, 0.0, 0.0)), J['hips'] + V((0, 0.0, 0.2)), J['hips'], tl, tl + V((0, 0, -0.36)), tl + V((0, 0, -0.66)), tl + V((0, 0.01, -0.9))]
    radii = [0.07, 0.13, 0.14, 0.15, 0.16, 0.17, 0.17, 0.165, 0.155, 0.13, 0.09, 0.03]
    body = m.tube(pts, radii, 18)
    m.smooth(body, 1)
    s_of = lambda p: max(0.0, min(1.0, (p.y * 0.6 - p.z + 0.9) / 2.6))  # 0 at the head, 1 at the tail tip
    m.add(body, PLUM, chain, pat='velvet')
    # the runway lights: pale-blue bead spots down the back in two rows, glowing in sequence (channel 1, pattern 7)
    for i in range(2, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i + 1], pts[i]
        d = (b - a).normalized(); side = d.cross(V((0, 1, 0))); side = side.normalized() if side.length > 1e-3 else V((1, 0, 0))
        up = side.cross(d).normalized()
        if up.y < 0: up = -up
        for sx in (1, -1):
            p = c + up * radii[i] * 0.92 + side * sx * radii[i] * 0.38
            m.add(m.sphere(p, 0.026, 8, 6), '#3a5a7a', chain, ch=1, gs=1.0, pat='bead', pv=s_of(p))
    # 22 stubby leglets along the floor part, waving in a wave (pattern 6, pv = position along the body)
    for i in range(11):
        z = 0.02 - i * 0.15
        for sx in (1, -1):
            p0 = V((sx * 0.13, 0.12, z)); p1 = V((sx * 0.2, 0.0, z + 0.02))
            m.add(m.capsule(p0, p1, 0.04, r2=0.025), BELLY, chain, pat='leglet', pv=i / 10)
    # head: two beaded whip antennae (extra bones), amber glue nozzles beside the mouth (channel 2), small eyes (channel 3)
    hc = hd + V((0, 0.08, 0.08))
    def ant(s, sx):
        base = hc + V((sx * 0.06, 0.06, 0.04))
        seg = [base, base + V((sx * 0.1, 0.18, 0.12)), base + V((sx * 0.18, 0.3, 0.3)), base + V((sx * 0.22, 0.3, 0.55))]
        for k in range(3): m.bone('ant%s%d' % (s, k), 'head' if k == 0 else 'ant%s%d' % (s, k - 1), seg[k], seg[k + 1])
        for k in range(3):
            a, b = seg[k], seg[k + 1]
            m.add(m.capsule(a, b, 0.018 - k * 0.004, r2=0.014 - k * 0.004), PLUM2, 'ant%s%d' % (s, k), pat='velvet')
            for u in (0.25, 0.6, 0.95):
                m.add(m.sphere(a + (b - a) * u, 0.026 - k * 0.005, 8, 6), PLUM, 'ant%s%d' % (s, k), pat='velvet')
        m.add(m.capsule(hc + V((sx * 0.07, -0.06, 0.1)), hc + V((sx * 0.08, -0.08, 0.2)), 0.03, r2=0.022), '#5a3a10', 'head', ch=2, gs=1.0)
        m.add(m.sphere(hc + V((sx * 0.06, 0.03, 0.12)), 0.02, 8, 6), INK, 'head', ch=3, gs=0.6, pat='glass')
    both(ant)
    return m


# ====================================================================== AIRMAIL: a kite (disc, sail, streamers)
def airmail():
    m = Model('airmail'); J = m.J
    DEEP, DEEP2, RIM, SAIL, SAIL2 = '#1f3f8f', '#173070', '#3f6fd0', '#a9cdf5', '#6f9ad6'
    hp = J['hips']
    # the disc: a flat lens with float-chamber rings; the rim blends to the arm bones so it can flick
    disc = m.lathe([(0.0, -0.08), (0.5, -0.07), (0.95, -0.03), (1.1, 0.0), (0.95, 0.04), (0.5, 0.07), (0.0, 0.085)], 40)
    disc.data.transform(__import__('mathutils').Matrix.Translation((0, 0, hp.y)))
    m.add(disc, DEEP, ['hips', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'], pat='metal')
    for r in (0.35, 0.6, 0.85):
        ring = m.tube([V((math.cos(t) * r, hp.y + 0.075 - r * 0.045, math.sin(t) * r)) for t in [i / 32 * 2 * math.pi for i in range(33)]], [0.016] * 33, 5)
        m.add(ring, RIM, ['hips', 'armL', 'foreL', 'armR', 'foreR'])
    rim = m.tube([V((math.cos(t) * 1.1, hp.y, math.sin(t) * 1.1)) for t in [i / 48 * 2 * math.pi for i in range(49)]], [0.028] * 49, 6)
    m.add(rim, RIM, ['hips', 'foreL', 'handL', 'foreR', 'handR'])
    m.add(m.cyl(hp + V((0, -0.14, 0)), 0.22, 0.16, seg=20, r2=0.12), DEEP2, 'hips', pat='metal')  # the mouth stalk under the disc
    # two marigold eye spots on the front of the disc (channel 3)
    both(lambda s, sx: m.add(m.sphere(hp + V((sx * 0.22, 0.07, 0.72)), 0.06, 12, 8, scale=(1, 0.4, 1.2)), '#5a3a08', 'hips', ch=3, gs=1.0))
    # the sail: a tall crescent set across the disc, billowing (pattern 8, pv = distance from its edges); glowing leading edge
    import bmesh
    from blib import B
    bm = bmesh.new(); rows, cols = 14, 10; vs = []
    def sailpt(u, w):
        # u along the base 0..1 (back to front), w up 0..1: a fin that narrows and leans forward at the top
        z = (-0.75 + 1.5 * u) * (1 - 0.6 * w) + 0.22 * w * w
        y = J['chest'].y + w * 1.25 * (1 - 0.8 * (u - 0.5) ** 2)
        return V((0.06 * math.sin(u * math.pi) * (1 - w), y, z))
    for i in range(rows + 1):
        row = []
        for k in range(cols + 1):
            u, w = k / cols, i / rows
            row.append(bm.verts.new(B(sailpt(u, w))))
        vs.append(row)
    for i in range(rows):
        for k in range(cols):
            bm.faces.new((vs[i][k], vs[i][k + 1], vs[i + 1][k + 1], vs[i + 1][k]))
    sail = m._obj(bm, 'sail')
    m.mod(sail, 'SOLIDIFY', thickness=0.025, offset=0)
    m.add(sail, SAIL, ['chest', 'neck', 'head'], pat='sail', pvf=lambda p: max(0.0, min(1.0, 4 * (p.y - J['chest'].y) / 1.25 * (1 - (p.y - J['chest'].y) / 1.25) * 1.6)))
    # sail ribs and the glowing leading edge (channel 1)
    for k in (0.25, 0.5, 0.75):
        m.add(m.tube([sailpt(k, i / 6) + V((0.02, 0, 0)) for i in range(7)], [0.012] * 7, 5), SAIL2, ['chest', 'neck', 'head'])
    lead = [sailpt(1.0 - 0.0 * i, i / 10) for i in range(11)] + [sailpt(1 - i / 10, 1.0) for i in range(1, 11)]
    m.add(m.tube(lead, [0.03] * len(lead), 8), '#6a4a10', ['chest', 'neck', 'head'], ch=1, gs=1.0)
    # streamer tendrils: a fringe under the rim that trails back and curls (pattern 5 sway; channel 2 sparks at the tips)
    for i in range(28):
        a = i / 28 * 2 * math.pi + 0.05; r = 1.02 if i % 2 else 0.82
        top = V((math.cos(a) * r, hp.y - 0.04, math.sin(a) * r)); L = 0.32 + 0.16 * ((i * 7) % 3) / 2
        pts = [top + V((math.sin(k * 0.9 + i) * 0.03 * k, -L * k / 6 * 0.75, -L * (k / 6) ** 1.5 * 0.7)) for k in range(7)]
        m.add(m.tube(pts, [0.02 - 0.0026 * k for k in range(7)], 6), '#2f5fb0', 'hips', pat='tendril', pvf=lambda p, t=top, L=L: min(1.0, (t.y - p.y) / (L * 0.75)))
        m.add(m.sphere(pts[-1], 0.018, 6, 4), '#2a4a7a', 'hips', ch=2, gs=1.0, pat='tendril', pv=1.0)
    return m
