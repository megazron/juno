#!/usr/bin/env python3
"""Retarget CMU motion capture onto the JUNO rigs and write src/anim/mocap.gen.ts.

Run:  ~/.venvs/ehd/bin/python -I tools/mocap/build.py [--report]
Data: ~/bs-mh/mocap/*.asf + *.amc (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu; see docs/LEGAL.md).

What I do per clip:
- parse the ASF/AMC (cmu.py), 120 fps source
- cut a clean loop: a locomotion clip gives one gait cycle from a left foot strike to the next; an idle gives the stillest
  window of a few seconds whose ends match best. The end-start mismatch of every channel is spread over the loop as a
  linear ramp, so the loop closes exactly.
- express everything in a ground frame that moves at constant velocity along the travel line (locomotion) or stays put
  (idle), so a planted foot stays still in that frame (no foot slide when the game root moves at the same speed)
- retarget rotations by world-space alignment: a game joint's world rotation is the CMU bone's rotation from its rest pose
  times a fixed alignment B (game rest axes onto the CMU rest bone); the local rotation is parent^-1 * child, decomposed
  to three.js Euler XYZ in degrees (the PD convention in src/anim/poses.ts)
- legs are not retargeted as angles: I keep the ankle path (in leg lengths) and the foot pitch relative to flat, and the
  game solves its own two-bone leg IK for each rig, so the feet plant on any leg length
- lengths are stored in units of the CMU actor's leg length (thigh + shin); the runtime multiplies by each rig's leg
- resample to 30 fps, quantize to int16 (0.01 deg, 0.0001 leg), base64
"""
import base64
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cmu  # noqa: E402

M = os.path.expanduser(cmu.MOCAP)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'anim', 'mocap.gen.ts')
FPS_OUT = {'loco': 60, 'idle': 30}  # a sprint stance lasts 4 frames: gait cycles keep 60 fps

# name: (take, kind, notes). kind 'loco' = one gait cycle, 'idle' = a still loop of idle_len seconds
CLIPS = {
    'idle_teen': ('137_19', 'idle', 'Gangly Teen Wait'),
    'idle_strong': ('137_41', 'idle', 'Strong Man Wait'),
    'idle_calm': ('140_07', 'idle', 'Idle'),
    'walk_teen': ('137_20', 'loco', 'Gangly Teen Walk'),
    'walk_strong': ('137_42', 'loco', 'Strong Man Walk'),
    'walk': ('07_01', 'loco', 'walk'),
    'jog': ('35_17', 'loco', 'run/jog'),
    'run': ('09_01', 'loco', 'run'),
    'sprint': ('143_01', 'loco', 'Run'),
}
IDLE_LEN = {'idle_teen': (4.0, 7.0), 'idle_strong': (5.0, 8.0), 'idle_calm': (4.0, 7.0)}

# channel layout (the runtime in src/anim/gait.ts reads the same order)
ROT = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR']
POS = ['hx', 'hy', 'hz', 'fLx', 'fLy', 'fLz', 'fRx', 'fRy', 'fRz']
EXTRA = ['fpL', 'fpR']  # foot pitch relative to flat (deg, + = toes down)
CHANNELS = [f'{j}{a}' for j in ROT for a in 'xyz'] + POS + EXTRA


def euler_xyz(R):
    """three.js Euler 'XYZ' from rotation matrices (...,3,3): R = Rx(a) Ry(b) Rz(c)"""
    m13 = np.clip(R[..., 0, 2], -1, 1)
    b = np.arcsin(m13)
    a = np.arctan2(-R[..., 1, 2], R[..., 2, 2])
    c = np.arctan2(-R[..., 0, 1], R[..., 0, 0])
    return np.stack([a, b, c], -1)


def frame_from(y_dir, x_dir):
    """rotation whose columns are the game X, Y, Z axes in CMU world: game -Y onto y_dir... built from Y = -bone, X = hinge"""
    Y = -np.asarray(y_dir, float); Y /= np.linalg.norm(Y)
    X = np.asarray(x_dir, float); X = X - Y * (X @ Y); X /= np.linalg.norm(X)
    Z = np.cross(X, Y)
    return np.stack([X, Y, Z], 1)


def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi


def yaw_of(R):
    f = R[..., :, 2]
    return np.arctan2(f[..., 0], f[..., 2])


def load(take):
    asf = cmu.Asf(f"{M}/{take.split('_')[0]}.asf")
    G, root, fps = cmu.load_amc(f'{M}/{take}.amc', asf, fps=120)
    P = cmu.fk_positions(asf, G, root)
    return asf, G, root, P, fps


def strikes(ank, v_root, fps):
    """left foot strike frames: the ankle's horizontal speed falls under a third of the body speed after a swing"""
    sp = np.linalg.norm(np.gradient(ank[:, [0, 2]], axis=0), axis=1) * fps
    k = int(fps * 0.03) | 1
    sp = np.convolve(sp, np.ones(k) / k, mode='same')
    stance = sp < 0.33 * v_root
    out = [i for i in range(1, len(sp)) if stance[i] and not stance[i - 1]]
    return out, stance


def analyse(name, take, kind, report):
    asf, G, root, P, fps = load(take)
    F = len(root)
    L = asf.length('lfemur') + asf.length('ltibia')
    aL, aR = P['ltibia'], P['rtibia']
    yaw = yaw_of(G['root'])
    if kind == 'loco':
        v = np.linalg.norm(np.gradient(root[:, [0, 2]], axis=0), axis=1) * fps
        vmed = np.median(v[F // 4: 3 * F // 4])
        # one gait cycle: the start frame and period whose ends match best (pose, ankles relative to the pelvis, ankle
        # heights), on a straight steady stretch. Phase 0 is set later (left foot furthest forward).
        feat = np.concatenate([np.stack([G[bn][:, :, 1] for bn in ('root', 'thorax', 'lhumerus', 'rhumerus', 'lfemur', 'rfemur', 'ltibia', 'rtibia')], 1).reshape(F, -1),
                               (aL - root) * 4, (aR - root) * 4], 1)
        best = None
        uy = np.unwrap(yaw)
        for a in range(0, F - int(0.55 * fps), 2):
            bs = np.arange(a + int(0.55 * fps), min(F, a + int(2.4 * fps)))
            if len(bs) == 0:
                continue
            d = root[bs] - root[a]; hd = np.arctan2(d[:, 0], d[:, 2])
            sp = np.hypot(d[:, 0], d[:, 2]) / ((bs - a) / fps)
            cy = np.cumsum(np.sin(yaw[a:])), np.cumsum(np.cos(yaw[a:]))
            k = bs - a
            mean_yaw = np.arctan2(cy[0][k - 1] / k, cy[1][k - 1] / k)
            turn = np.abs(uy[bs] - uy[a]) + np.abs(wrap(mean_yaw - hd))
            c = np.linalg.norm(feat[bs] - feat[a], axis=1) + np.abs(sp - vmed) / vmed + 3 * turn + 0.15 * k / fps + 100 * (sp < 0.5 * vmed) + 2 * np.abs(v[bs] - vmed) / vmed + 2 * abs(v[a] - vmed) / vmed
            i = int(np.argmin(c))
            if best is None or c[i] < best[0]:
                best = (c[i], a, int(bs[i]))
        _, a, b = best
        o0, o1 = root[a].copy(), root[b].copy()
        d = o1 - o0; d[1] = 0
        clen = np.linalg.norm(d)
        hd = np.arctan2(d[0], d[2])
        idx = np.arange(a, b + 1)
        # the ground frame follows the pelvis along the travel line (its progress s), and I resample the cycle evenly in s
        # below: the game advances the phase by distance, so a foot planted in the capture stays planted in the game
        dh = d / clen
        sprog = (root[idx] - o0) @ dh
        org = o0[None, :] + sprog[:, None] * dh[None, :]
        heading = np.full(len(idx), hd)
    else:
        lo, hi = IDLE_LEN[name]
        best = None
        mv = np.linalg.norm(np.gradient(aL[:, [0, 2]], axis=0), axis=1) + np.linalg.norm(np.gradient(aR[:, [0, 2]], axis=0), axis=1)
        cm = np.concatenate([[0], np.cumsum(mv)])
        feat = np.concatenate([np.stack([G[bn][:, :, 1] for bn in ('root', 'thorax', 'head', 'lhumerus', 'rhumerus', 'lradius', 'rradius')], 1).reshape(F, -1),
                               (aL - root)[:, [0, 2]] * 4, (aR - root)[:, [0, 2]] * 4], 1)
        step = int(fps * 0.1)
        for a in range(int(fps * 0.5), F - int(lo * fps) - int(fps * 0.5), step):
            for W in np.arange(lo, hi + 0.01, 0.25):
                b = a + int(W * fps)
                if b >= F - int(fps * 0.3):
                    continue
                yw = np.unwrap(yaw[a:b])
                c = (cm[b] - cm[a]) * 3 + np.linalg.norm(feat[a] - feat[b]) * 2 + 0.2 * np.linalg.norm(feat[a - 6] - feat[b - 6]) + 4 * (yw.max() - yw.min())
                if best is None or c < best[0]:
                    best = (c, a, b)
        _, a, b = best
        idx = np.arange(a, b + 1)
        org = np.tile(np.array([root[idx, 0].mean(), 0, root[idx, 2].mean()]), (len(idx), 1))
        hd = np.arctan2(np.sin(yaw[idx]).mean(), np.cos(yaw[idx]).mean())
        heading = np.full(len(idx), hd)
        clen = 0.0
        stance = np.ones(F, bool)
    T = (b - a) / fps
    Hd = np.stack([cmu.ry(h) for h in heading])          # heading frame
    HdT = np.transpose(Hd, (0, 2, 1))
    W = lambda bn: HdT @ G[bn][idx]
    # ground: the planted ankle height
    a0 = np.percentile(np.minimum(aL[idx, 1], aR[idx, 1]), 10)  # the floor under this loop
    # alignments: torso joints map 1:1; arms: game -Y down the CMU humerus, game X (elbow hinge) on the CMU radius hinge
    Bt = np.eye(3)
    BL = frame_from(asf.bones['lhumerus']['dir'], asf.bones['lradius']['C'][:, 0])
    BR = frame_from(asf.bones['rhumerus']['dir'], asf.bones['rradius']['C'][:, 0])
    Wd = {
        'hips': W('root') @ Bt, 'spine': W('lowerback') @ Bt, 'chest': W('thorax') @ Bt, 'neck': W('lowerneck') @ Bt, 'head': W('head') @ Bt,
        'armL': W('lhumerus') @ BL, 'foreL': W('lradius') @ BL, 'handL': W('lwrist') @ BL,
        'armR': W('rhumerus') @ BR, 'foreR': W('rradius') @ BR, 'handR': W('rwrist') @ BR,
    }
    par = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck', 'armL': 'chest', 'foreL': 'armL', 'handL': 'foreL', 'armR': 'chest', 'foreR': 'armR', 'handR': 'foreR'}
    eul = {}
    for j in ROT:
        Rl = Wd[j] if par[j] is None else np.transpose(Wd[par[j]], (0, 2, 1)) @ Wd[j]
        eul[j] = np.degrees(np.unwrap(euler_xyz(Rl), axis=0))
    # elbow hinge sign: a bent elbow is negative X in the game. Flip the hinge if the take says otherwise
    for s, B in (('L', BL), ('R', BR)):
        if np.median(eul['fore' + s][:, 0]) > 0:
            B2 = B @ np.diag([-1, 1, -1])
            for j in ('arm', 'fore', 'hand'):
                Wd[j + s] = Wd[j + s] @ np.diag([-1, 1, -1])
            for j in ('arm', 'fore', 'hand'):
                jj = j + s
                Rl = np.transpose(Wd[par[jj]], (0, 2, 1)) @ Wd[jj]
                eul[jj] = np.degrees(np.unwrap(euler_xyz(Rl), axis=0))
    # positions (heading frame, relative to the moving ground origin), in leg lengths
    rel = lambda p: np.einsum('fij,fj->fi', HdT, p[idx] - org)
    hipj = {s: asf.bones[s + 'hipjoint']['dir'] * asf.length(s + 'hipjoint') for s in 'lr'}
    pel = rel(root)
    # pelvis offset: horizontal relative to the ground origin, vertical as the drop of the hip joints below a straight leg
    hjy = 0.5 * (hipj['l'][1] + hipj['r'][1])
    hx, hz = pel[:, 0], pel[:, 2]
    hy = (root[idx, 1] + hjy - a0) / L - 1.0
    fl, fr = rel(aL), rel(aR)
    fl[:, 0] -= hipj['l'][0]; fr[:, 0] -= hipj['r'][0]    # lateral: relative to the hip joint (each rig adds its own width)
    fl[:, 2] -= hipj['l'][2]; fr[:, 2] -= hipj['r'][2]    # the CMU hip joints sit a little forward of the pelvis
    fl[:, 1] = aL[idx, 1] - a0; fr[:, 1] = aR[idx, 1] - a0
    # stance width is each rig's own (BRAWNSTONE's legs need room): keep only the sideways motion of each foot
    fl[:, 0] -= fl[:, 0].mean(); fr[:, 0] -= fr[:, 0].mean()
    if kind == 'idle':  # the feet centred under the pelvis, ankles a little behind it (the midfoot under the hips)
        mz = 0.5 * (fl[:, 2].mean() + fr[:, 2].mean()) - hz.mean() + 0.05 * L
        fl[:, 2] -= mz; fr[:, 2] -= mz
    # foot pitch relative to the foot when planted flat
    def pitch(bn):
        dvec = np.einsum('fij,j->fi', W(bn), asf.bones[bn]['dir'])
        return np.degrees(np.arctan2(-dvec[:, 1], np.hypot(dvec[:, 0], dvec[:, 2])))
    pL, pR = pitch('lfoot'), pitch('rfoot')
    flat = np.median(np.concatenate([pL[fl[:, 1] < 0.02], pR[fr[:, 1] < 0.02]])) if kind == 'loco' else np.median(np.concatenate([pL, pR]))
    pL -= flat; pR -= flat
    cols = []
    for j in ROT:
        for k in range(3):
            cols.append(eul[j][:, k])
    # an idle has no travel: centre the pelvis (and the feet with it) on its mean, so the game root sits under it
    cx, cz = (hx.mean(), hz.mean()) if kind == 'idle' else (0.0, 0.0)
    cols += [(hx - cx) / L, hy, (hz - cz) / L]
    for f in (fl, fr):
        cols += [(f[:, 0] - cx) / L, f[:, 1] / L, (f[:, 2] - cz) / L]
    cols += [pL, pR]
    X = np.stack(cols, 1)  # (n+1, C), last row == the frame that closes the loop
    # close the loop: spread the mismatch as a linear ramp
    n = len(idx) - 1
    ramp = np.arange(n + 1)[:, None] / n
    X = X - ramp * (X[-1] - X[0])[None, :]
    # resample to FPS_OUT over [0, T)
    m = max(8, int(round(T * FPS_OUT[kind])))
    ts = np.arange(m) / m * n
    if kind == 'loco':  # evenly in distance travelled (monotonic: the pelvis never steps back in a gait cycle)
        sp = np.maximum.accumulate(sprog)
        ts = np.interp(np.arange(m) / m * sp[-1], sp + np.arange(n + 1) * 1e-9, np.arange(n + 1))
    Y = np.stack([np.interp(ts, np.arange(n + 1), X[:, c]) for c in range(X.shape[1])], 1)
    if kind == 'loco':  # phase 0: the left foot furthest forward (about its heel strike), the same for every gait
        Y = np.roll(Y, -int(np.argmax(Y[:, CHANNELS.index('fLz')])), axis=0)
    info = dict(take=take, kind=kind, fps=FPS_OUT[kind], frames=m, dur=T, cycle=clen / L, speed=clen / L / T if T else 0.0, leg=L, a=a, b=b,
                stance=float(np.mean(fl[:, 1] < 0.03)) if kind == 'loco' else 1.0)
    if report:
        rng = {CHANNELS[c]: (Y[:, c].min(), Y[:, c].max()) for c in range(Y.shape[1])}
        print(f"{name:12s} {take:7s} {kind} {T:.2f}s frames {m} leg {L:.3f} cycle {clen:.2f} m ({clen / L:.2f} legs) "
              f"speed {clen / T if T else 0:.2f} m/s window {a / fps:.2f}-{b / fps:.2f}s")
        print('   ' + ' '.join(f'{k}[{lo:.0f},{hi:.0f}]' for k, (lo, hi) in rng.items() if k[-1] in 'xyz' and k[:-1] in ROT))
        print('   ' + ' '.join(f'{k}[{lo:.2f},{hi:.2f}]' for k, (lo, hi) in rng.items() if k in POS) + ' ' + ' '.join(f'{k}[{rng[k][0]:.0f},{rng[k][1]:.0f}]' for k in EXTRA))
    return info, Y


def q(Y):
    S = np.array([100.0] * (len(ROT) * 3) + [10000.0] * len(POS) + [100.0] * len(EXTRA))
    Qi = np.clip(np.round(Y * S[None, :]), -32767, 32767).astype('<i2')
    return base64.b64encode(Qi.tobytes()).decode()


def main():
    report = '--report' in sys.argv
    clips = {}
    for name, (take, kind, note) in CLIPS.items():
        info, Y = analyse(name, take, kind, report)
        clips[name] = (info, note, q(Y))
    lines = [
        '// GENERATED by tools/mocap/build.py from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, see',
        '// docs/LEGAL.md). Do not edit by hand. Per clip: a closed loop (fps frames per second), frame-major int16 (little',
        '// endian, base64), channels in CHANNELS order: rotations in 0.01 deg (three.js Euler XYZ, the PD convention), lengths',
        '// in 0.0001 of the CMU actor\'s leg length (thigh + shin), foot pitch in 0.01 deg.',
        'export const CHANNELS = ' + repr(CHANNELS).replace("'", "'") + ' as const;',
        'export interface ClipData { take: string; note: string; kind: \'loco\' | \'idle\'; fps: number; frames: number; dur: number; /** gait cycle (two steps) in leg lengths */ cycle: number; /** leg lengths per second */ speed: number; /** the actor\'s leg (m) */ leg: number; data: string }',
        'export const CLIPS: Record<string, ClipData> = {',
    ]
    for name, (info, note, b64) in clips.items():
        lines.append(f"  {name}: {{ take: '{info['take']}', note: '{note}', kind: '{info['kind']}', fps: {info['fps']}, frames: {info['frames']}, dur: {info['dur']:.4f}, cycle: {info['cycle']:.4f}, speed: {info['speed']:.4f}, leg: {info['leg']:.4f},")
        lines.append(f"    data: '{b64}' }},")
    lines.append('};')
    open(OUT, 'w').write('\n'.join(lines) + '\n')
    print('wrote', os.path.relpath(OUT), sum(len(c[2]) for c in clips.values()) // 1024, 'KB of motion')


if __name__ == '__main__':
    main()
