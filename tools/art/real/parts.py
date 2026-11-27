"""(step 5) Geometry builders on top of a fitted body: shells (garments and armour lifted off the body surface, so they
share its skin weights and never come apart from it), boundary snapping (clean straight hems and openings), plates cut
into cells (stone blocks, armour segments), tubes (piping, cords), lathes, and procedural hair clumps.
All inputs and outputs are rig space (metres, X left, Y up, Z forward)."""
import math
import numpy as np
import bpy, bmesh
import bl


def vnormals(V, F):
    n = np.zeros_like(V)
    for f in F:
        f = list(f)
        for k in range(1, len(f) - 1):
            a, b, c = V[f[0]], V[f[k]], V[f[k + 1]]
            fn = np.cross(b - a, c - a)
            for i in (f[0], f[k], f[k + 1]): n[i] += fn
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


class Surf:
    """a surface (V, F, game weights W over names) with per-face centroids/normals/weights for region masks"""
    def __init__(s, V, F, W, names, UV=None, FU=None):
        s.V = np.asarray(V, float); s.F = [list(f) for f in F]; s.W = np.asarray(W, float); s.names = list(names)
        s.UV, s.FU = UV, FU
        s.N = vnormals(s.V, s.F)
        s.C = np.array([s.V[f].mean(0) for f in s.F])
        s.FN = np.array([s.N[f].mean(0) for f in s.F])
        s.FW = np.array([s.W[f].mean(0) for f in s.F])

    def w(s, *joints, faces=True):
        A = s.FW if faces else s.W
        return sum(A[:, s.names.index(j)] for j in joints)

    def sub(s, mask, offset=0.0, offset_fn=None):
        """the faces in mask as a new surface (vertices pushed out along the body normal by offset metres)"""
        idx = np.nonzero(mask)[0]
        used = np.unique(np.concatenate([np.array(s.F[i]) for i in idx]))
        remap = -np.ones(len(s.V), np.int64); remap[used] = np.arange(len(used))
        F = [[int(remap[v]) for v in s.F[i]] for i in idx]
        off = offset if offset_fn is None else offset_fn(s.V[used], s.N[used])
        off = np.asarray(off, float)
        V = s.V[used] + s.N[used] * (off[:, None] if off.ndim else off)
        UV = s.UV; FU = [s.FU[i] for i in idx] if s.FU is not None else None
        o = Surf(V, F, s.W[used], s.names, UV, FU)
        o.src = used
        return o

    def obj(s, name, smooth=True, uv=True, mhuv=False):
        ob = bl.mesh(name, s.V, s.F, s.UV if uv and s.FU is not None else None, s.FU if uv else None, smooth)
        bl.set_weights(ob, s.W, s.names)
        if mhuv:
            a = ob.data.attributes.new('mhuv', 'INT', 'FACE'); a.data.foreach_set('value', np.ones(len(ob.data.polygons), np.int32))
        return ob


def boundary_verts(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    b = set()
    for e in bm.edges:
        if e.is_boundary: b.update(v.index for v in e.verts)
    bm.free()
    return np.array(sorted(b), np.int64)


def snap_boundary(ob, region, p, n, smooth=0):
    """move the open boundary vertices for which region(rig point) is true onto the plane (p, n), along n"""
    V = bl.verts(ob); bv = boundary_verts(ob)
    if not len(bv): return
    sel = bv[[bool(region(V[i])) for i in bv]]
    n = np.asarray(n, float); n = n / np.linalg.norm(n); p = np.asarray(p, float)
    d = (V[sel] - p) @ n
    V[sel] -= d[:, None] * n
    bl.set_verts(ob, V)


def solidify(ob, t, offset=1.0, rim=True, bevel=0.0, seg=2, even=False):
    bl.mod(ob, 'SOLIDIFY', thickness=t, offset=offset, use_rim=rim, use_even_offset=even, use_quality_normals=even)
    if bevel > 0: bl.mod(ob, 'BEVEL', width=bevel, segments=seg, limit_method='ANGLE', angle_limit=math.radians(50))
    return bl.apply_mods(ob)


def mesh_np(name, V, F, W=None, names=None, smooth=True):
    ob = bl.mesh(name, V, F, None, None, smooth)
    if W is not None: bl.set_weights(ob, np.asarray(W), names)
    return ob


def tube(name, pts, radii, seg=8, close=True, flat=1.0):
    """a tube through rig points (radius per point); flat < 1 squashes the section"""
    P = np.asarray(pts, float); n = len(P)
    V, F = [], []
    prev = None
    for i in range(n):
        t = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t) + 1e-12
        a = prev if prev is not None else (np.cross(t, [0, 0, 1]) if abs(t[2]) < 0.9 else np.cross(t, [1, 0, 0]))
        a = a - t * a.dot(t); a /= np.linalg.norm(a) + 1e-12; prev = a
        b = np.cross(t, a)
        for k in range(seg):
            q = 2 * math.pi * k / seg
            V.append(P[i] + (a * math.cos(q) + b * math.sin(q) * flat) * radii[i])
    for i in range(n - 1):
        for k in range(seg):
            F.append([i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k])
    if close:
        F.append(list(reversed(range(seg)))); F.append([(n - 1) * seg + k for k in range(seg)])
    return np.array(V), F


def lathe(prof, seg=24, axis_pts=None):
    """revolve [(r, y)] about +Y; returns V, F"""
    V, F = [], []
    for (r, y) in prof:
        for k in range(seg):
            q = 2 * math.pi * k / seg; V.append((r * math.cos(q), y, r * math.sin(q)))
    m = len(prof)
    for i in range(m - 1):
        for k in range(seg):
            F.append([i * seg + k, (i + 1) * seg + k, (i + 1) * seg + (k + 1) % seg, i * seg + (k + 1) % seg])
    F.append([k for k in range(seg)][::-1]); F.append([(m - 1) * seg + k for k in range(seg)])
    return np.array(V, float), F


def place(V, at, R=None, scale=1.0):
    V = np.asarray(V, float) * scale
    if R is not None: V = V @ np.asarray(R).T
    return V + np.asarray(at, float)


def look_R(axis):
    """rotation taking +Y to axis"""
    a = np.array([0, 1.0, 0]); b = np.asarray(axis, float); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = a.dot(b)
    if np.linalg.norm(v) < 1e-9: return np.eye(3) if c > 0 else np.diag([1, -1, -1.0])
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def cells(ob, seeds, gap=0.006, depth=0.0):
    """cut a shell into plates: each face goes to its nearest seed, the edges between cells are split, each plate shrinks
    toward its own centre by gap (a dark seam opens between plates)"""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    S = np.asarray(seeds, float)
    lab = {}
    for f in bm.faces:
        c = f.calc_center_median(); p = np.array([c.x, c.z, -c.y])
        lab[f.index] = int(np.argmin(((S - p) ** 2).sum(1)))
    cut = [e for e in bm.edges if len(e.link_faces) == 2 and lab[e.link_faces[0].index] != lab[e.link_faces[1].index]]
    bmesh.ops.split_edges(bm, edges=cut)
    # islands
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    seen = set(); islands = []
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
        islands.append(isl)
    for isl in islands:
        vs = {v for f in isl for v in f.verts}
        c = sum((v.co for v in vs), vs.__iter__().__next__().co * 0) / len(vs)
        for v in vs:
            d = c - v.co; L = d.length
            if L > 1e-6: v.co += d * min(gap / L, 0.45)
    bm.to_mesh(me); bm.free(); me.update()
    return len(islands)


def hair_clumps(rng, roots, dirs, lengths, widths, bend, curl=0.0, rings=7, flat=0.45):
    """tapered, slightly bent clumps (a flattened 6-sided section) from root points along dirs; bend = a vector added
    along the length (gravity, sweep). Returns V, F, and t (0 at the root, 1 at the tip) per vertex."""
    V, F, T = [], [], []
    seg = 6
    for i in range(len(roots)):
        r0, d, L, w = np.asarray(roots[i]), np.asarray(dirs[i], float), lengths[i], widths[i]
        d = d / np.linalg.norm(d)
        pts = []
        p = r0.copy(); dd = d.copy()
        for k in range(rings):
            t = k / (rings - 1)
            pts.append(p.copy())
            dd = dd + np.asarray(bend[i]) * (1.0 / (rings - 1)); dd /= np.linalg.norm(dd)
            p = p + dd * L / (rings - 1)
        pts = np.array(pts)
        base = len(V)
        prev = None
        for k in range(rings):
            t = k / (rings - 1)
            tg = pts[min(k + 1, rings - 1)] - pts[max(k - 1, 0)]; tg /= np.linalg.norm(tg)
            a = prev if prev is not None else np.cross(tg, [0, 1.0, 0.0])
            if np.linalg.norm(a) < 1e-6: a = np.cross(tg, [1.0, 0, 0])
            a = a - tg * a.dot(tg); a /= np.linalg.norm(a); prev = a
            b = np.cross(tg, a)
            rad = w * (1 - t) ** 0.85 + 0.0006
            tw = curl * t
            for s_ in range(seg):
                q = 2 * math.pi * s_ / seg + tw
                V.append(pts[k] + (a * math.cos(q) + b * math.sin(q) * flat) * rad); T.append(t)
        for k in range(rings - 1):
            for s_ in range(seg):
                F.append([base + k * seg + s_, base + k * seg + (s_ + 1) % seg, base + (k + 1) * seg + (s_ + 1) % seg, base + (k + 1) * seg + s_])
        F.append([base + s_ for s_ in range(seg)][::-1])
    return np.array(V), F, np.array(T)


def drop_faces(ob, mat_index):
    """delete the faces with this material index (e.g. the hidden undersides of plates)"""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == mat_index], context='FACES')
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
