"""(step 5) A realistic body for a JUNO character: the MakeHuman CC0 base mesh shaped by its CC0 targets, then bent and
stretched onto the game rig's joints (tools/art/rigs.json), so the game's pose library drives it unchanged.

numpy only (runs in Blender's Python and outside it). Units: MakeHuman works in decimetres; the output is rig space in
metres (X = the character's left, Y = up, Z = forward, feet at y = 0), like src/anim/rigs.ts.

How the fit works: every MakeHuman bone gets a transform (rotate its segment onto the rig's segment, stretch it along
the segment to the rig's length, scale the rest uniformly), and the mesh is linear-blend skinned with MakeHuman's own
weights. Fingers are curled into a relaxed hand on the way. Weights are then summed onto the 18 game joints.
"""
import json, os
import numpy as np
import mhdata as mh

RIGS = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'rigs.json')))

# reduced MakeHuman bone -> game joint
def game_joint(b):
    s = b[-1] if b[-1] in 'LR' and not b.startswith('spine') else ''
    if b in ('hips',): return 'hips'
    if b in ('spine', 'spine1'): return 'spine'
    if b == 'chest' or b.startswith('clavicle'): return 'chest'
    if b == 'neck': return 'neck'
    if b in ('head', 'jaw') or b.startswith('eye'): return 'head'
    if b.startswith('upperarm'): return 'arm' + s
    if b.startswith('lowerarm') or b.startswith('forearmtw'): return 'fore' + s
    if b.startswith('hand') or b.startswith('finger'): return 'hand' + s
    if b.startswith('upperleg'): return 'thigh' + s
    if b.startswith('lowerleg'): return 'shin' + s
    if b.startswith('foot') or b.startswith('toe'): return 'foot' + s
    raise KeyError(b)


def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else -np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K * (1 / (1 + c))


def axis_rot(axis, ang):
    a = axis / np.linalg.norm(axis); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def aff(R, t):
    M = np.eye(4); M[:3, :3] = R; M[:3, 3] = t; return M


_ctx = {}
def ctx():
    if not _ctx:
        _ctx['base'] = mh.Obj(f'{mh.DATA}/3dobjs/base.obj')
        _ctx['rig'] = mh.Rig()
    return _ctx['base'], _ctx['rig']


class Body:
    """r: recipe dict: rig (rigs.json key), macro (MakeHuman macro sliders), years, targets [(path, w)],
    head (head scale), curl (finger curl 0..1), arms_out (deg, extra spread so a bulky body clears its torso)"""
    def __init__(self, r):
        base, rig = ctx()
        self.r = r
        macro = dict(r.get('macro', {}))
        if 'years' in r: macro['age'] = mh.age_slider(r['years'])
        lst = mh.macro_targets(**macro) + list(r.get('targets', []))
        Vdm = mh.apply_targets(base.v, lst)
        self.Vdm = Vdm
        P = rig.pivots(Vdm)
        self.P = P
        I = rig.index
        R = RIGS[r['rig']]; J = {k: np.array(v, float) for k, v in R['joints'].items()}
        self.J = J
        # global scale: MakeHuman body height (dm) -> the rig's height (m)
        body_f = base.group_faces(lambda g: g == 'body')
        bv = np.unique(np.concatenate([np.array(base.faces[i]) for i in body_f]))
        ymin, ymax = Vdm[bv, 1].min(), Vdm[bv, 1].max()
        self.mh_height = ymax - ymin
        H = r.get('height', R['height'])
        s = H / self.mh_height
        self.s = s
        self.ymin = ymin
        ankle_h = (P[I['footL']][1] - ymin) * s
        M = {}
        def seg(b, hb, tb, th, tt, uni=1.0):
            """bone b: MakeHuman segment pivot hb -> pivot tb onto rig point th -> tt (axial stretch, uniform s*uni)"""
            d0 = P[I[tb]] - P[I[hb]]; L0 = np.linalg.norm(d0) * s; d1 = tt - th; L1 = np.linalg.norm(d1)
            Rm = rot_between(d0, d1)
            dn = d0 / np.linalg.norm(d0)
            S = s * uni * (np.eye(3) + (L1 / L0 / uni - 1) * np.outer(dn, dn))
            M[b] = aff(Rm @ S, th - Rm @ S @ P[I[hb]])
            return Rm, S
        # torso: no rotation, stretch each segment vertically onto the rig
        up = lambda y: np.array([0, y, 0.0])
        def vert(b, hb, tb, th, tt, uni=1.0):
            """a torso segment: no rotation; uni = width or (width, depth) factor; stretched vertically onto the rig"""
            ux, uz = (uni, uni) if not isinstance(uni, (tuple, list)) else uni
            L0 = (P[I[tb]][1] - P[I[hb]][1]) * s; L1 = tt[1] - th[1]
            Sm = np.diag([s * ux, L1 / L0 * s, s * uz])
            M[b] = aff(Sm, th - Sm @ P[I[hb]])
        hipc = (J['thighL'] + J['thighR']) / 2
        vert('hips', 'hips', 'spine', J['hips'], J['spine'], r.get('hip_w', 1.0))
        vert('spine', 'spine', 'chest', J['spine'], J['chest'], r.get('waist_w', 1.0))
        M['spine1'] = M['spine']
        # chest: from the rig chest joint to the shoulders' height (the neck joint)
        vert('chest', 'chest', 'neck', J['chest'], J['neck'], r.get('chest_w', 1.0))
        for side in 'LR':
            M['clavicle' + side] = M['chest']
        hs = r.get('head', 1.0)
        seg('neck', 'neck', 'head', J['neck'], J['neck'] + (P[I['head']] - P[I['neck']]) * s * r.get('neck_len', 1.0), r.get('neck_w', 1.0))
        # the head: uniform scale about its pivot, placed on the rig's head joint
        Rh = np.eye(3) * s * hs
        M['head'] = aff(Rh, J['head'] + up(r.get('head_dy', 0.0)) - Rh @ P[I['head']])
        for b in ('jaw', 'eyeL', 'eyeR'): M[b] = M['head']
        self.curl_frames = {}
        for side, sx in (('L', 1), ('R', -1)):
            # arms
            ex = r.get('shoulder_dx', 0.0) * sx
            Ra, Sa = seg('upperarm' + side, 'upperarm' + side, 'lowerarm' + side, J['arm' + side] + np.array([-sx * r.get('arm_in', 0.0), -r.get('arm_drop', 0.0), 0]), J['fore' + side])
            Rf, Sf = seg('lowerarm' + side, 'lowerarm' + side, 'hand' + side, J['fore' + side], J['hand' + side], r.get('fore_w', 1.0))
            M['forearmtw' + side] = M['lowerarm' + side]
            hsc = r.get('hand', 1.0)
            Rhd = Rf @ (np.eye(3) * s * hsc)
            # hand turned so the palm faces the thigh (a rotation about the forearm)
            Mh = aff(Rhd, J['hand' + side] - Rhd @ P[I['hand' + side]])
            M['hand' + side] = Mh
            # legs (the rig's foot joint is on the floor; the mesh's ankle stays at its own height above it)
            Rt, St = seg('upperleg' + side, 'upperleg' + side, 'lowerleg' + side, J['thigh' + side], J['shin' + side], r.get('thigh_w', 1.0))
            ank = J['foot' + side] + up(ankle_h * r.get('foot', 1.0))
            Rs, Ss = seg('lowerleg' + side, 'lowerleg' + side, 'foot' + side, J['shin' + side], ank, r.get('calf_w', 1.0))
            fs = r.get('foot', 1.0)
            Rft = np.eye(3) * s * fs
            M['foot' + side] = aff(Rft, ank - Rft @ P[I['foot' + side]])
            M['toe' + side] = M['foot' + side]
            # fingers: a relaxed curl, each knuckle about its own pivot, palm side found from the thumb
            curl = r.get('curl', 0.55)
            k1, k5 = P[I['finger2_1' + side]], P[I['finger5_1' + side]]
            mid = P[I['finger3_1' + side]]; tip = P[I['finger3_3' + side]]
            fd = tip - mid; fd /= np.linalg.norm(fd)
            n = np.cross(k1 - k5, fd); n /= np.linalg.norm(n)
            if np.dot(P[I['finger1_3' + side]] - mid, n) < 0: n = -n
            for f in range(1, 6):
                C = np.eye(4)
                for j in (1, 2, 3):
                    b = f'finger{f}_{j}{side}'
                    p = P[I[b]]
                    nxt = P[I[f'finger{f}_{j + 1}{side}']] if j < 3 else p + (p - P[I[f'finger{f}_{j - 1}{side}']])
                    dirn = nxt - p; dirn /= np.linalg.norm(dirn)
                    ax = np.cross(dirn, n)
                    if f == 1:
                        ang = curl * (0.25, 0.35, 0.35)[j - 1]
                    else:
                        ang = curl * (0.55, 0.85, 0.6)[j - 1] * (1.0 + 0.12 * (f - 2))
                    # rotate the tip toward the palm normal side
                    Rk = axis_rot(ax, ang)
                    if np.dot(Rk @ dirn, n) < np.dot(dirn, n): Rk = axis_rot(ax, -ang)
                    Ck = aff(Rk, p - Rk @ p)
                    pc = C[:3, :3] @ p + C[:3, 3]
                    Rk2 = C[:3, :3] @ Rk @ C[:3, :3].T
                    C = aff(Rk2, pc - Rk2 @ pc) @ C
                    M[b] = Mh @ C
        self.M = M
        names = rig.names
        A = np.stack([M[n] for n in names])  # (nb, 4, 4)
        self.A = A
        self.W = rig.W
        V = self.skin_points(Vdm, rig.W)
        self.V = V
        # game joint weights
        gj = list(R['joints'].keys())
        self.gj = gj
        Gm = np.zeros((len(names), len(gj)), np.float32)
        for i, n in enumerate(names): Gm[i, gj.index(game_joint(n))] = 1
        self.Gm = Gm
        self.GW = rig.W @ Gm
        # faces of the body only (helpers and joint cubes dropped), compacted
        F = [base.faces[i] for i in body_f]; FU = [base.fuv[i] for i in body_f]
        remap = -np.ones(len(base.v), np.int64); remap[bv] = np.arange(len(bv))
        self.bv = bv
        self.F = [[int(remap[i]) for i in f] for f in F]
        self.FU = FU
        self.UV = base.vt
        self.BV = V[bv]; self.BW = self.GW[bv]
        # where each joint landed (should match the rig)
        self.check = {}
        for gname, (mhname) in (('foreL', 'lowerarmL'), ('handL', 'handL'), ('shinL', 'lowerlegL'), ('armL', 'upperarmL'), ('thighL', 'upperlegL')):
            p = A[rig.index[mhname]] @ np.append(P[rig.index[mhname]], 1)
            self.check[gname] = float(np.linalg.norm(p[:3] - J[gname]))

    def skin_points(self, Pdm, W):
        """linear-blend skin MakeHuman-space points with weights W (n, nbones) into rig space"""
        Ph = np.concatenate([Pdm, np.ones((len(Pdm), 1))], 1)
        X = np.einsum('bij,nj->nbi', self.A[:, :3, :], Ph)  # (n, nb, 3)
        return np.einsum('nb,nbi->ni', W, X)

    def fit_clo(self, path_or_name):
        """a MakeHuman proxy asset (.mhclo: eyes, eyebrows, clothes) fitted and posed with the body"""
        clo = mh.Clo(path_or_name if path_or_name.endswith('.mhclo') else mh.find_clo(path_or_name))
        Pdm = clo.fit(self.Vdm)
        W = clo.transfer(self.W); W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
        V = self.skin_points(Pdm, W)
        return clo, V, W @ self.Gm


if __name__ == '__main__':
    import sys
    b = Body(dict(rig='human', years=15, macro=dict(gender=1.0, muscle=0.6, weight=0.4, proportions=0.9, race=(0.3, 0.5, 0.2))))
    print('mh height dm', b.mh_height, 'scale', b.s, 'verts', len(b.BV))
    print('joint residuals (m)', b.check)
    print('body y range', b.BV[:, 1].min(), b.BV[:, 1].max(), 'x', b.BV[:, 0].min(), b.BV[:, 0].max())
