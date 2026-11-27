# (step 4) Anatomy and hard-surface helpers for the sapient redesign: hands with fingers and a thumb, glowing slit
# eyes in dark sockets, brow plates, blades and spines, plates from outlines. Rig space: X = the character's left,
# Y up, Z forward. Every helper takes the Model and adds parts; nothing here is copied from any existing design.
import math
from mathutils import Vector as V, Matrix, Euler


def rot_to(d):
    """Euler degrees (rig XYZ) that turn +Y onto the direction d"""
    q = V((0, 1, 0)).rotation_difference(V((d.x, d.y, d.z)).normalized())
    e = q.to_euler('XYZ')
    return (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))


def spike(m, base, tip, r, col, skin, seg=4, **kw):
    """a faceted spine or horn from base to tip (a seg-sided pyramid)"""
    base, tip = V(base), V(tip); d = tip - base
    return m.add(m.cyl((base + tip) / 2, r, d.length, r2=0.0015, seg=seg, rot=rot_to(d)), col, skin, hard=True, **kw)


def blade(m, base, tip, w, t, col, skin, side=V((1, 0, 0)), curve=0.0, **kw):
    """a flat blade/fin from base to tip: width w across `side`, thickness t, a hard faceted hull; curve bends the tip"""
    base, tip = V(base), V(tip); d = tip - base; L = d.length; f = d.normalized()
    s = (side - f * side.dot(f)).normalized(); n = f.cross(s)
    pts = []
    for (u, ww) in ((0.0, 1.0), (0.35, 0.9), (0.75, 0.45), (1.0, 0.02)):
        c = base + f * (L * u) + n * (curve * L * u * u)
        for k in (-1, 1):
            pts.append(c + s * (k * w * 0.5 * ww))
            pts.append(c + n * (t * 0.5 * ww * k))
    return m.add(m.hull([p for p in pts]), col, skin, hard=True, **kw)


def plate(m, outline, depth, at, rot, col, skin, bevel=0.004, **kw):
    """a hard armour plate from a 2D outline (rig XY), extruded along Z"""
    return m.add(m.extrude(outline, depth, at=at, rot=rot, bevel=bevel), col, skin, hard=True, **kw)


def hand(m, J, s, sx, L, col, skin=None, curl=0.6, thick=1.0, spread=1.0, claw=None, claw_col='#0a0a0a', pat='none',
         pv=0.0, knuckle=None, nfing=4, thumb=True, flen=1.0):
    """A hand at the wrist joint J['hand'+s]: a palm, nfing fingers of three segments and a thumb, curled by `curl`
    (0 open, 1 a closed fist). At rest the arm hangs: fingers point down (-Y), the palm faces the body (-sx X),
    the thumb is forward (+Z). L = palm length (a human adult is about 0.1 m)."""
    w = J['hand' + s]; bone = skin or ('hand' + s)
    pw, pd, pl = 0.36 * L * thick, 0.86 * L * spread, 0.92 * L
    P = []
    for (y, k) in ((-0.02 * L, 0.78), (-pl * 0.55, 1.0), (-pl, 0.94)):
        for zx in (-1, 1):
            for xx in (-1, 1): P.append(V((xx * pw * 0.5 * (0.85 if y < -pl * 0.9 else 1.0), y, zx * pd * 0.5 * k)))
    m.add(m.hull(P, at=w), col, bone, pat=pat, pv=pv)
    zs = [0.36, 0.12, -0.12, -0.36] if nfing == 4 else [0.3, 0.0, -0.3]
    lens = [0.96, 1.04, 0.95, 0.76] if nfing == 4 else [1.0, 1.05, 0.9]
    for i, zf in enumerate(zs):
        Lf = lens[i] * L * 1.02 * flen
        p = w + V((0, -pl + 0.04 * L, zf * pd)); pts = [p]; rad = [0.115 * L * thick]
        th = 0.0
        for j, (seg, bend) in enumerate(((0.46, 22), (0.32, 72), (0.24, 62))):
            th += curl * bend * math.pi / 180
            d = V((-sx * math.sin(th), -math.cos(th), 0.0))
            p = p + d * (seg * Lf); pts.append(p); rad.append((0.105 - 0.018 * j) * L * thick)
        m.add(m.tube(pts, rad, 7), col, bone, pat=pat, pv=pv)
        if knuckle: m.add(m.sphere(pts[1] + V((sx * 0.02 * L, 0.0, 0)), 0.12 * L * thick, 8, 6, scale=(0.9, 0.8, 1.0)), knuckle, bone, pat=pat)
        if claw:
            dl = (pts[-1] - pts[-2]).normalized()
            spike(m, pts[-1] - dl * 0.03 * L, pts[-1] + dl * claw * L, 0.07 * L * thick, claw_col, bone, seg=4)
    if thumb:
        b0 = w + V((-sx * 0.12 * L, -0.28 * L, pd * 0.5))
        dth = V((-sx * (0.3 + 0.5 * curl), -0.55, 0.75 - 0.55 * curl)).normalized()
        b1 = b0 + dth * 0.42 * L
        d2 = V((-sx * (0.5 + 0.4 * curl), -0.7, 0.3 - 0.7 * curl)).normalized()
        b2 = b1 + d2 * 0.34 * L
        m.add(m.tube([b0, b1, b2], [0.13 * L * thick, 0.11 * L * thick, 0.085 * L * thick], 7), col, bone, pat=pat, pv=pv)
        if claw: spike(m, b2 - d2 * 0.03 * L, b2 + d2 * claw * L * 0.8, 0.065 * L * thick, claw_col, bone, seg=4)


def eye(m, c, sx, w, h, col, glow_col, ch, skin, tilt=12, gs=1.0, socket='#020303', depth=0.012, slant=0.55, face_rot=(0, 0, 0)):
    """A sharp glowing eye: a dark socket, a lit almond whose upper lid slants up to the outer corner, and a hotter core.
    c = the eye centre on the face surface, w/h = half width / height, tilt = degrees the outer corner rises."""
    c = V(c)
    out = [(-0.95, -0.05), (-0.45, 0.42), (0.25, 0.62), (1.0, 0.5 * slant + 0.2), (0.55, -0.32), (-0.35, -0.4)]
    pts = [(sx * x * w, y * h) for (x, y) in out]
    if sx < 0: pts = list(reversed(pts))
    r = (face_rot[0], face_rot[1], face_rot[2] + sx * tilt)
    m.add(m.extrude([(x * 1.35, y * 1.7 - 0.15 * h) for (x, y) in pts], depth * 0.8, at=c + V((0, 0, -depth * 0.2)), rot=r), socket, skin)
    m.add(m.extrude(pts, depth, at=c + V((0, 0, depth * 0.45)), rot=r), col, skin, ch=ch, gs=gs)
    core = [(x * 0.5 + sx * 0.08 * w, y * 0.42) for (x, y) in pts]
    m.add(m.extrude(core, depth, at=c + V((0, 0, depth * 0.75)), rot=r), glow_col, skin, ch=ch, gs=gs * 1.4)


def brow(m, c, sx, w, col, skin, drop=0.35, thick=0.03, depth=0.05, **kw):
    """an overhanging brow plate over an eye: low at the inner end (a hard, focused look), high at the outer end"""
    c = V(c)
    inner, outer = c + V((-sx * w * 0.95, -drop * w * 0.35, 0.0)), c + V((sx * w * 1.15, drop * w * 0.25, -depth * 0.6))
    P = []
    for p, k in ((inner, 1.0), (c + V((0, 0.0, 0.0)), 1.1), (outer, 0.6)):
        for dy in (0, thick * k):
            for dz in (-depth * k, depth * 0.35 * k):
                P.append(p + V((0, dy, dz)))
    return m.add(m.hull(P), col, skin, hard=True, **kw)


def ring(m, centre, axis, r, tube, col, skin, n=20, **kw):
    """a torus-like band (bracelet, collar, ring) around `axis` through `centre`"""
    a = V(axis).normalized(); t = a.orthogonal().normalized(); b = a.cross(t)
    pts = [V(centre) + (t * math.cos(i / n * 2 * math.pi) + b * math.sin(i / n * 2 * math.pi)) * r for i in range(n + 1)]
    return m.add(m.tube(pts, [tube] * (n + 1), 6, close=False), col, skin, **kw)


def scale_parts(m, i0, pivot, k):
    """scale the parts added since index i0 about a rig-space pivot (bigger head, bigger hands)"""
    from blib import B
    P = B(V(pivot)); M = Matrix.Translation(P) @ Matrix.Scale(k, 4) @ Matrix.Translation(-P)
    for pt in m.parts[i0:]: pt.obj.data.transform(M)
