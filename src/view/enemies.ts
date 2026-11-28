// The three Phase 0 enemy archetypes, built with the same rig system as the forms.
// Gloss Hound and Varnisher are Lacquer constructs (glossy oxblood-black with gold edging);
// the Shellback Keeper is a Halcyon robot (salt-bone shell, slate joints, a front shield).
import type { Rig, V3, JointName } from '../anim/rigs.ts';
import type { Pose } from '../anim/poses.ts';
import { groundPose } from '../anim/poses.ts';
import type { Enemy, EKind } from '../sim/sim.ts';
import { RIGS } from '../anim/rigs.ts';

const LAC = '#1a0f10', GOLD = '#c9a14a', LAC2 = '#2a1517';
const cap = (joint: JointName, a: V3, b: V3, r: number, color: string, ex: object = {}) => ({ joint, group: 'body' as const, shape: 'cap' as const, a, b, r, color, ...ex });
const box = (joint: JointName, a: V3, size: V3, color: string, ex: object = {}) => ({ joint, group: 'body' as const, shape: 'box' as const, a, size, color, ...ex });
const sph = (joint: JointName, a: V3, r: number, color: string, ex: object = {}) => ({ joint, group: 'body' as const, shape: 'sph' as const, a, r, color, ...ex });

// quadruped: hips = rear body, chest = front body (ahead along +Z), arms = front legs, thighs = back legs
export const HOUND: Rig = {
  form: 'hound', height: 1.1, outline: '#000000',
  offsets: { hips: [0, 0.62, -0.32], spine: [0, 0, 0.2], chest: [0, 0.04, 0.3], neck: [0, 0.12, 0.22], head: [0, 0.06, 0.12],
    armL: [0.16, -0.1, 0.08], foreL: [0, -0.28, 0], handL: [0, -0.26, 0], armR: [-0.16, -0.1, 0.08], foreR: [0, -0.28, 0], handR: [0, -0.26, 0],
    thighL: [0.16, -0.02, -0.04], shinL: [0, -0.3, 0], footL: [0, -0.3, 0], thighR: [-0.16, -0.02, -0.04], shinR: [0, -0.3, 0], footR: [0, -0.3, 0], tail: [0, 0.06, -0.16] },
  parts: [
    cap('hips', [0, 0, -0.08], [0, 0.02, 0.18], 0.2, LAC, { gloss: true }), cap('chest', [0, 0, -0.08], [0, 0.04, 0.16], 0.24, LAC, { gloss: true }),
    box('chest', [0, 0.24, 0], [0.04, 0.04, 0.42], GOLD, { emissive: GOLD, glow: 0.3, tag: 'edge' }),
    cap('neck', [0, 0, 0], [0, 0.08, 0.1], 0.1, LAC, { gloss: true }), box('head', [0, 0.02, 0.12], [0.22, 0.18, 0.34], LAC, { gloss: true }),
    box('head', [0, -0.04, 0.3], [0.16, 0.08, 0.06], LAC2), box('head', [0.075, 0.07, 0.17], [0.04, 0.03, 0.1], GOLD, { emissive: '#ffd27a', glow: 1, tag: 'eye' }), box('head', [-0.075, 0.07, 0.17], [0.04, 0.03, 0.1], GOLD, { emissive: '#ffd27a', glow: 1, tag: 'eye' }),
    ...(['L', 'R'] as const).flatMap((s) => [cap(('arm' + s) as JointName, [0, 0, 0], [0, -0.26, 0], 0.07, LAC, { gloss: true }), cap(('fore' + s) as JointName, [0, 0, 0], [0, -0.24, 0], 0.055, LAC2), box(('hand' + s) as JointName, [0, 0.02, 0.04], [0.1, 0.05, 0.14], GOLD),
      cap(('thigh' + s) as JointName, [0, 0, 0], [0, -0.28, 0], 0.08, LAC, { gloss: true }), cap(('shin' + s) as JointName, [0, 0, 0], [0, -0.28, 0], 0.055, LAC2), box(('foot' + s) as JointName, [0, 0.02, 0.04], [0.1, 0.05, 0.14], GOLD)]),
    cap('tail', [0, 0, 0], [0, 0.12, -0.3], 0.04, LAC, { gloss: true }),
  ],
};
export const VARNISHER: Rig = {
  form: 'varnisher', height: 1.7, outline: '#000000',
  offsets: { hips: [0, 0.9, 0], spine: [0, 0.1, 0], chest: [0, 0.2, 0], neck: [0, 0.3, 0], head: [0, 0.06, 0], armL: [0.2, 0.26, 0], foreL: [0, -0.28, 0], handL: [0, -0.26, 0], armR: [-0.2, 0.26, 0], foreR: [0, -0.28, 0], handR: [0, -0.26, 0],
    thighL: [0.09, -0.04, 0], shinL: [0, -0.43, 0], footL: [0, -0.43, 0], thighR: [-0.09, -0.04, 0], shinR: [0, -0.43, 0], footR: [0, -0.43, 0], tail: [0, 0, 0] },
  parts: [
    box('hips', [0, 0, 0], [0.26, 0.16, 0.18], LAC2), cap('spine', [0, 0, 0], [0, 0.14, 0], 0.09, LAC, { gloss: true }), box('chest', [0, 0.14, 0], [0.32, 0.3, 0.2], LAC, { gloss: true }),
    box('chest', [0, 0.14, 0.105], [0.04, 0.26, 0.01], GOLD, { emissive: GOLD, glow: 0.3, tag: 'edge' }),
    { joint: 'chest' as JointName, group: 'deco' as const, shape: 'cyl' as const, a: [0, 0.14, -0.2] as V3, r: 0.12, size: [0, 0.4, 0] as V3, color: '#5a1d22', emissive: '#c0303a', glow: 0.3, tag: 'tank' },
    { joint: 'head' as JointName, group: 'body' as const, shape: 'sph' as const, a: [0, 0.1, 0.02] as V3, r: 0.12, color: LAC, gloss: true },
    box('head', [0, 0.11, 0.12], [0.16, 0.025, 0.02], GOLD, { emissive: '#ffd27a', glow: 1, tag: 'eye' }),
    cap('armL', [0, 0, 0], [0, -0.26, 0], 0.05, LAC2), cap('foreL', [0, 0, 0], [0, -0.24, 0], 0.045, LAC), sph('handL', [0, -0.03, 0], 0.05, GOLD),
    cap('armR', [0, 0, 0], [0, -0.26, 0], 0.06, LAC2), cap('foreR', [0, 0, 0], [0, -0.22, 0], 0.07, LAC, { gloss: true }),
    { joint: 'handR' as JointName, group: 'body' as const, shape: 'cyl' as const, a: [0, -0.1, 0] as V3, r: 0.05, size: [0, 0.3, 0] as V3, color: GOLD, emissive: '#c0303a', glow: 0.2, tag: 'nozzle' },
    ...(['L', 'R'] as const).flatMap((s) => [cap(('thigh' + s) as JointName, [0, 0, 0], [0, -0.4, 0], 0.06, LAC2), cap(('shin' + s) as JointName, [0, 0, 0], [0, -0.4, 0], 0.05, LAC, { gloss: true }), box(('foot' + s) as JointName, [0, 0.03, 0.05], [0.09, 0.06, 0.2], GOLD)]),
  ],
};
const SHELL = '#7f8c9a', SLATE = '#2c313a', VISOR = '#2fb8b0';
export const SHELLBACK: Rig = {
  form: 'shell', height: 1.9, outline: '#151820',
  offsets: { hips: [0, 0.9, 0], spine: [0, 0.12, 0], chest: [0, 0.22, 0], neck: [0, 0.4, 0], head: [0, 0.04, 0], armL: [0.36, 0.32, 0], foreL: [0, -0.3, 0], handL: [0, -0.28, 0], armR: [-0.36, 0.32, 0], foreR: [0, -0.3, 0], handR: [0, -0.28, 0],
    thighL: [0.15, -0.05, 0], shinL: [0, -0.42, 0], footL: [0, -0.43, 0], thighR: [-0.15, -0.05, 0], shinR: [0, -0.42, 0], footR: [0, -0.43, 0], tail: [0, 0, 0] },
  parts: [
    box('hips', [0, 0, 0], [0.42, 0.22, 0.3], SLATE), box('spine', [0, 0.1, 0], [0.5, 0.24, 0.36], SHELL), box('chest', [0, 0.22, -0.02], [0.66, 0.42, 0.46], SHELL),
    box('head', [0, 0.1, 0.02], [0.3, 0.22, 0.28], SHELL), box('head', [0, 0.11, 0.155], [0.24, 0.06, 0.02], VISOR, { emissive: VISOR, glow: 0.8, tag: 'eye' }),
    cap('armL', [0, 0, 0], [0, -0.28, 0], 0.09, SLATE), cap('foreL', [0, 0, 0], [0, -0.26, 0], 0.1, SHELL), box('handL', [0, -0.06, 0], [0.16, 0.16, 0.16], SLATE),
    { joint: 'foreL' as JointName, group: 'deco' as const, shape: 'box' as const, a: [-0.02, -0.16, 0.16] as V3, size: [0.12, 0.95, 0.62] as V3, rot: [0, 0, 0] as V3, color: '#cfc4b0', emissive: VISOR, glow: 0.0, tag: 'shield' },
    cap('armR', [0, 0, 0], [0, -0.28, 0], 0.09, SLATE), cap('foreR', [0, 0, 0], [0, -0.26, 0], 0.1, SHELL), box('handR', [0, -0.06, 0], [0.18, 0.18, 0.18], SLATE),
    ...(['L', 'R'] as const).flatMap((s) => [cap(('thigh' + s) as JointName, [0, 0, 0], [0, -0.4, 0], 0.1, SLATE), cap(('shin' + s) as JointName, [0, 0, 0], [0, -0.4, 0], 0.11, SHELL), box(('foot' + s) as JointName, [0, 0.05, 0.06], [0.2, 0.1, 0.3], SLATE)]),
  ],
};

const D = Math.PI / 180;
/** a keyframe track of enemy pose descriptions (degrees), smooth between keys; joints missing from a key read as 0 */
function track(keys: [number, PD][], f: number, base: PD = {}): PD {
  const ease = (u: number) => u * u * (3 - 2 * u);
  let i = 1; while (i < keys.length - 1 && f > keys[i][0]) i++;
  const [f0, a] = keys[i - 1], [f1, b] = keys[i], u = ease(Math.min(1, Math.max(0, (f - f0) / (f1 - f0))));
  const o: PD = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof PD>) {
    if (k === 'y' || k === 'p' || k === 'r') { (o as any)[k] = ((a[k] as number) ?? 0) + (((b[k] as number) ?? 0) - ((a[k] as number) ?? 0)) * u; continue; }
    const va = (a[k] as V3) ?? (base[k] as V3) ?? [0, 0, 0], vb = (b[k] as V3) ?? (base[k] as V3) ?? [0, 0, 0];
    (o as any)[k] = [va[0] + (vb[0] - va[0]) * u, va[1] + (vb[1] - va[1]) * u, va[2] + (vb[2] - va[2]) * u];
  }
  return o;
}
type PD = Partial<Record<JointName, V3>> & { y?: number; p?: number; r?: number };
function toPose(pd: PD): Pose {
  const j = {} as Record<JointName, V3>;
  for (const k of ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tail'] as JointName[]) { const v = pd[k] || [0, 0, 0]; j[k] = [v[0] * D, v[1] * D, v[2] * D]; }
  return { j, y: pd.y ?? 0, p: (pd.p ?? 0) * D, ry: (pd.r ?? 0) * D };
}

/** a pose for an enemy from its sim state; phase drives the walk cycle */
export function enemyPose(e: Enemy, phase: number, t: number, stF: number): Pose {
  const p = toPose(enemyPD(e, phase, t, stF));
  // lying, getting up and dying bodies rest on the floor (their lowest point touches it)
  // (the Kite Drone's root is its body centre: on the floor it rests 0.12 m up, wings flat)
  if (e.kind === 'kite') { if (e.state === 'down' || e.state === 'getup' || e.state === 'dead') p.lift = 0.12; return p; }
  return e.state === 'down' || e.state === 'getup' || e.state === 'dead' ? groundPose(ENEMY_RIGS[e.kind], p) : p;
}
// (quality reset, LOOK.md section 5) the hounds' gait: a working dog's footfalls instead of a sine on every leg. The
// phase runs 2 pi per gait cycle (main.ts advances it by distance / houndCycle), each leg has its own offset in the
// cycle (a lateral walk, a diagonal trot, a rotary gallop, blended by speed), a stance part where the paw sweeps back
// in step with the ground and a swing part where the leg folds and reaches forward. The back flexes in the gallop.
const HL = 0.58; // a hound's leg length (m)
const GAITS = [ // speed (m/s), cycle (m), duty, offsets LH, LF, RH, RF (fractions of the cycle)
  { v: 0.6, cyc: 0.9, duty: 0.66, o: [0, 0.25, 0.5, 0.75] },
  { v: 3.0, cyc: 1.3, duty: 0.5, o: [0, 0.5, 0.5, 1] },
  { v: 6.5, cyc: 2.3, duty: 0.38, o: [0, 0.55, 0.12, 0.65] },
];
function gaitAt(v: number) {
  const i = v <= GAITS[1].v ? 0 : 1, a = GAITS[i], b = GAITS[i + 1], k = Math.max(0, Math.min(1, (v - a.v) / (b.v - a.v)));
  return { cyc: a.cyc + (b.cyc - a.cyc) * k, duty: a.duty + (b.duty - a.duty) * k, o: a.o.map((x, j) => x + (b.o[j] - x) * k), gal: i === 1 ? k : 0 };
}
/** metres per gait cycle at this speed (main.ts advances the hound's phase by 2 pi per cycle) */
export function houndCycle(v: number) { return gaitAt(Math.max(0.3, v)).cyc; }
function houndGait(v: number, phase: number, t: number, id: number): PD {
  const g = gaitAt(v), k = Math.min(1, v / 0.6), cyc = phase / (Math.PI * 2);
  const A = Math.atan2(g.cyc * g.duty / 2, HL) * 180 / Math.PI;
  const leg = (o: number, front: boolean): [V3, V3] => {
    const u = ((cyc + o) % 1 + 1) % 1;
    let swing: number, fold: number;
    if (u < g.duty) { swing = -A + 2 * A * (u / g.duty); fold = 8 * Math.sin(Math.PI * u / g.duty); } // stance: the paw stays put
    else { const w = (u - g.duty) / (1 - g.duty), e = w * w * (3 - 2 * w); swing = A - 2 * A * e; fold = (front ? 75 : 65) * Math.sin(Math.PI * Math.min(1, w * 1.15)); }
    return [[swing * k, 0, 0], [(front ? -fold : fold) * k, 0, 0]];
  };
  const [lh, lhs] = leg(g.o[0], false), [lf, lfs] = leg(g.o[1], true), [rh, rhs] = leg(g.o[2], false), [rf, rfs] = leg(g.o[3], true);
  const flex = g.gal * 9 * Math.sin(phase), bob = k * (0.018 + 0.03 * g.gal) * Math.cos(2 * phase);
  // standing: the weight drifts between the legs, the head looks about, breathing
  const still = 1 - k, look = still * 18 * Math.sin(t * 0.7 + id), drift = still * 2.5 * Math.sin(t * 0.9 + id * 2);
  return { armL: lf, foreL: lfs, armR: rf, foreR: rfs, thighL: lh, shinL: lhs, thighR: rh, shinR: rhs,
    hips: [-flex, 0, drift], spine: [flex * 0.5, 0, 0], chest: [flex * 0.6 + 2 * still * Math.sin(t * 2.4), 0, -drift], neck: [-flex * 0.8 - 6 * g.gal, look * 0.5, 0], head: [Math.cos(2 * phase) * 3 * k, look * 0.6, 0],
    y: -bob - 0.02 * g.gal };
}
/** (quality reset) a hit lands in the body over time: a snap past the pose in 3 frames, a settle, then a slow return */
function hurtCurve(f: number) { return f < 3 ? 1.15 * (1 - (1 - f / 3) ** 2) : f < 9 ? 1.15 - 0.15 * (f - 3) / 6 : Math.max(0.45, 1 - 0.55 * Math.min(1, (f - 9) / 24)); }
function mixPD(a: PD, b: PD, t: number): PD {
  const out: PD = { ...a };
  for (const k of Object.keys(b) as (keyof PD)[]) {
    const x = a[k] as any, y = b[k] as any;
    if (Array.isArray(y)) { const xx = (Array.isArray(x) ? x : [0, 0, 0]) as V3; (out as any)[k] = [xx[0] + (y[0] - xx[0]) * t, xx[1] + (y[1] - xx[1]) * t, xx[2] + (y[2] - xx[2]) * t]; }
    else if (typeof y === 'number') (out as any)[k] = (typeof x === 'number' ? x : 0) + (y - (typeof x === 'number' ? x : 0)) * t;
  }
  return out;
}
function enemyPD(e: Enemy, phase: number, t: number, stF: number): PD {
  // (campaign 1-3) the Kite Drone: wings beat a little and bank into the turn; it tucks them back to dive, spreads them to climb
  if (e.kind === 'kite') {
    const bank = Math.max(-25, Math.min(25, (e.b.vx * Math.cos(e.b.yaw) - e.b.vz * Math.sin(e.b.yaw)) * -4));
    const beat = Math.sin(t * 9 + e.id) * 6;
    if (e.state === 'down' || e.state === 'dead' || e.state === 'getup') return { armL: [0, 0, -8], armR: [0, 0, 8], foreL: [0, 0, -10], foreR: [0, 0, 10], hips: [0, 0, 18] };
    if (e.state === 'windup') { const k = Math.min(1, stF / 24); return { hips: [-20 * k, 0, bank], armL: [0, -30 * k, 14 + beat], armR: [0, 30 * k, -14 - beat], foreL: [0, -20 * k, 10], foreR: [0, 20 * k, -10], tail: [0, 0, t * 900 % 360] }; }
    if (e.state === 'attack') return { hips: [32, 0, 0], armL: [0, -48, 4], armR: [0, 48, -4], foreL: [0, -30, 0], foreR: [0, 30, 0], tail: [0, 0, t * 1400 % 360] };
    if (e.state === 'recover') return { hips: [-28, 0, bank], armL: [0, 10, 22 + beat * 2], armR: [0, -10, -22 - beat * 2], foreL: [0, 0, 16], foreR: [0, 0, -16], tail: [0, 0, t * 1200 % 360] };
    if (e.state === 'stun' || e.state === 'air' || e.state === 'recoil') return { hips: [40, 0, Math.sin(t * 20) * 30], armL: [0, 0, 30], armR: [0, 0, -30] };
    return { hips: [4, 0, bank], armL: [0, 0, beat], armR: [0, 0, -beat], foreL: [0, 0, beat * 0.6], foreR: [0, 0, -beat * 0.6], tail: [0, 0, t * 800 % 360] };
  }
  // (campaign) a lacquered person: frozen mid-flinch, an arm up against the spray
  if (e.kind === 'statue') return { spine: [8, 0, 0], chest: [10, 12, 0], head: [-8, 20, 0], armL: [-110, 0, 30], foreL: [-70, 0, 0], armR: [-20, 0, -18], foreR: [-40, 0, 0], thighL: [-14, 0, 0], shinL: [20, 0, 0], thighR: [10, 0, 0], shinR: [6, 0, 0] };
  const sp = Math.hypot(e.b.vx, e.b.vz);
  const k = Math.min(1, sp / 5), s = Math.sin(phase), c = Math.cos(phase);
  const windT = e.atk ? Math.min(1, stF / e.atk.windup) : 0;
  if (e.kind === 'hound') {
    const legs: PD = houndGait(sp || 0, phase || 0, t || 0, e.id || 0);
    let pd: PD = { ...legs, head: [Math.sin(t * 3) * 4, 0, 0], tail: [20 + Math.sin(t * 6) * 10, Math.sin(t * 4) * 20, 0] };
    if (e.state === 'windup') pd = { ...pd, hips: [-10 * windT, 0, 0], armL: [-30 * windT, 0, 0], armR: [-30 * windT, 0, 0], thighL: [-35 * windT, 0, 0], shinL: [70 * windT, 0, 0], thighR: [-35 * windT, 0, 0], shinR: [70 * windT, 0, 0], neck: [20 * windT, 0, 0], y: -0.18 * windT };
    if (e.state === 'attack') pd = { ...pd, hips: [8, 0, 0], armL: [-70, 0, 0], foreL: [0, 0, 0], armR: [-70, 0, 0], foreR: [0, 0, 0], thighL: [50, 0, 0], shinL: [0, 0, 0], thighR: [50, 0, 0], shinR: [0, 0, 0], neck: [-10, 0, 0], head: [-15, 0, 0] };
    if (e.state === 'stun' || e.state === 'recoil') pd = mixPD(pd, { ...pd, hips: [12, 0, 10], neck: [-30, 0, 0], head: [-20, 15, 0], y: -0.08 }, hurtCurve(stF));
    if (e.state === 'air') pd = { ...pd, hips: [0, 0, Math.min(95, e.st * 5)], y: -0.3 * Math.min(1, e.st / 18), armL: [-40, 0, 20], armR: [-40, 0, -20], thighL: [40, 0, 20], thighR: [40, 0, -20] };
    if (e.state === 'down' || e.state === 'dead') pd = { ...pd, r: 0, p: 0, hips: [0, 0, 85], y: -0.3, armL: [-20, 0, 0], armR: [-30, 0, 0], thighL: [20, 0, 0], thighR: [30, 0, 0] };
    if (e.state === 'getup') {
      // authored get-up: paddle and tuck the legs, roll onto the belly, push up on the front legs, stand and shake it off
      const DOWN: PD = { hips: [0, 0, 85], y: -0.3, armL: [-20, 0, 0], armR: [-30, 0, 0], thighL: [20, 0, 0], thighR: [30, 0, 0], tail: [10, 0, 0] };
      const TUCK: PD = { hips: [0, 0, 70], y: -0.3, armL: [-60, 0, 0], foreL: [-50, 0, 0], armR: [-50, 0, 0], foreR: [-60, 0, 0], thighL: [-50, 0, 0], shinL: [90, 0, 0], thighR: [-40, 0, 0], shinR: [80, 0, 0], neck: [-20, 0, 0], tail: [20, 0, 0] };
      const BELLY: PD = { hips: [0, 0, 0], y: -0.34, armL: [-82, 0, 0], foreL: [0, 0, 0], armR: [-82, 0, 0], foreR: [0, 0, 0], thighL: [-62, 0, 0], shinL: [110, 0, 0], thighR: [-62, 0, 0], shinR: [110, 0, 0], neck: [-10, 0, 0], head: [6, 0, 0], tail: [10, 0, 0] };
      const PUSH: PD = { hips: [-14, 0, 0], y: -0.16, armL: [-6, 0, 0], foreL: [0, 0, 0], armR: [-6, 0, 0], foreR: [0, 0, 0], thighL: [-46, 0, 0], shinL: [86, 0, 0], thighR: [-46, 0, 0], shinR: [86, 0, 0], neck: [-24, 0, 0], head: [10, 0, 0], tail: [30, 0, 0] };
      const UP: PD = { ...legs, head: [0, 0, 0], tail: [20, 0, 0], neck: [6, 0, 0] };
      pd = { ...pd, ...track([[0, DOWN], [5, TUCK], [10, BELLY], [16, PUSH], [22, UP]], e.st, pd) };
      if (e.st > 16) pd.neck = [(pd.neck as V3)[0], Math.sin((e.st - 16) * 1.3) * 22 * (1 - (e.st - 16) / 8), 0]; // the shake
    }
    if (e.state === 'stuck') pd = { ...pd, y: -0.15, neck: [-20, Math.sin(t * 20) * 20, 0] };
    if (e.dizzy > 0 && e.state !== 'air') pd = { ...pd, neck: [10, Math.sin(t * 5) * 25, Math.cos(t * 5) * 10], y: -0.06 };
    return pd;
  }
  // bipeds
  const legs: PD = { thighL: [-s * 30 * k, 0, 0], shinL: [Math.max(0, -c) * 50 * k + 4, 0, 0], thighR: [s * 30 * k, 0, 0], shinR: [Math.max(0, c) * 50 * k + 4, 0, 0] };
  let pd: PD = { ...legs, chest: [4 + Math.sin(t * 2) * 2, 0, 0] };
  if (e.kind === 'varnisher') {
    pd = { ...pd, armL: [s * 20 * k - 10, 0, 12], foreL: [-30, 0, 0], armR: [-40, 0, -8], foreR: [-50, 0, 0] };
    if (e.state === 'windup' && e.atk?.id === 'glob') pd = { ...pd, armR: [-88, 0, -4], foreR: [-4, 0, 0], chest: [-6, -10 * windT, 0], armL: [-30, 0, 30] };
    if (e.state === 'attack' && e.atk?.id === 'glob') pd = { ...pd, armR: [-96, 0, -4], foreR: [0, 0, 0], chest: [-14, 0, 0] };
    if (e.state === 'windup' && e.atk?.id === 'swipe') pd = { ...pd, armR: [-40, 0, -70], foreR: [-60, 0, 0], chest: [0, -30, 0] };
    if (e.state === 'attack' && e.atk?.id === 'swipe') pd = { ...pd, armR: [-80, 0, 10], foreR: [-10, 0, 0], chest: [10, 30, 0] };
  } else {
    // shield arm (left) held in front unless broken
    const up = e.shield ? 1 : 0;
    pd = { ...pd, armL: [-70 * up - 10, 0, -10 * up], foreL: [-70 * up, 0, 0], armR: [-20 + s * 15 * k, 0, -10], foreR: [-40, 0, 0], chest: [8, 0, 0] };
    if (e.state === 'windup' && e.atk?.id === 'bash') pd = { ...pd, chest: [0, 30 * windT, 0], armL: [-60, 0, 10], foreL: [-80, 0, 0], y: -0.1 * windT };
    if (e.state === 'attack' && e.atk?.id === 'bash') pd = { ...pd, chest: [16, -24, 0], armL: [-90, 0, -10], foreL: [-30, 0, 0] };
    if (e.state === 'windup' && e.atk?.id === 'charge') pd = { ...pd, chest: [30 * windT, 0, 0], y: -0.2 * windT, thighL: [-40 * windT, 0, 0], shinL: [80 * windT, 0, 0], thighR: [20 * windT, 0, 0], shinR: [40 * windT, 0, 0] };
    if (e.state === 'attack' && e.atk?.id === 'charge') pd = { ...pd, chest: [36, 0, 0], y: -0.1 };
    if (e.state === 'broken') pd = { ...pd, chest: [-20, Math.sin(t * 6) * 15, 0], armL: [-10, 0, 40], foreL: [-20, 0, 0], armR: [-10, 0, -40], head: [-20, 0, 0] };
  }
  if (e.state === 'stun' || e.state === 'recoil') pd = mixPD(pd, { ...pd, chest: [-24, 10, 0], head: [-20, 0, 0], armL: [-30, 0, 40], armR: [-30, 0, -40], y: -0.05 }, hurtCurve(stF));
  // (review of the 1-3 clip: a launched knight flew and lay like a plank) a body in the air is thrown, not posed: the back
  // arches, the head goes back, arms and legs trail and flail out of step, each foe twisted its own way; on the ground it
  // sprawls unevenly (one knee up, one arm across, the head rolled aside) and its limbs bounce once as it lands
  const eid = Number.isFinite(e.id) ? e.id : 0, side = (eid * 37) % 2 ? 1 : -1; // (the footprint generator poses a foe with no id)
  if (e.state === 'air') { const fl = Math.sin((t || 0) * 11 + eid), f2 = Math.cos((t || 0) * 9 + eid * 2);
    pd = { ...pd, p: -20 - Math.min(65, e.st * 3), spine: [-14, 0, 9 * side], chest: [-18, 22 * side, 0], head: [-24, -18 * side, 0], armL: [-118 + 30 * fl, 0, 34 + 26 * (side > 0 ? 1 : 0)], foreL: [-30 - 20 * f2, 0, 0], armR: [-74 - 38 * f2, 0, -48 + 18 * fl], foreR: [-50 + 20 * fl, 0, 0],
      thighL: [-50 + 25 * fl, 0, 8], shinL: [62 + 28 * f2, 0, 0], thighR: [-12 - 25 * fl, 0, -8], shinR: [42 - 25 * f2, 0, 0] }; }
  if (e.state === 'down' || e.state === 'dead') pd = { ...pd, ...sprawl(side, Math.exp(-e.st / 7)) };
  if (e.state === 'getup') {
    // authored get-up: sit up pushing on the hands, roll forward onto one knee, kneel, stand into the idle stance
    const idle = enemyPD({ ...e, state: 'idle', dizzy: 0, b: { ...e.b, vx: 0, vz: 0 } }, phase, t, 0);
    const DOWN: PD = sprawl(side, 0);
    const SIT: PD = { p: -90, spine: [26, 0, 0], chest: [48, 0, 0], head: [10, 0, 0], armL: [40, 0, 28], foreL: [-10, 0, 0], armR: [40, 0, -28], foreR: [-10, 0, 0], thighL: [-62, 0, 6], shinL: [112, 0, 0], thighR: [-52, 0, -6], shinR: [100, 0, 0] };
    const ROLL: PD = { p: -34, spine: [16, 0, 0], chest: [40, 0, 0], head: [6, 0, 0], armL: [-46, 0, 20], foreL: [-30, 0, 0], armR: [-40, 0, -20], foreR: [-30, 0, 0], thighL: [-100, 0, 4], shinL: [130, 0, 0], thighR: [-74, 0, -4], shinR: [122, 0, 0] };
    const KNEEL: PD = { p: 0, y: -0.4, spine: [8, 0, 0], chest: [18, 0, 0], armL: [-50, 0, 10], foreL: [-40, 0, 0], armR: [-24, 0, -16], foreR: [-30, 0, 0], thighL: [-88, 0, 4], shinL: [92, 0, 0], footL: [-4, 0, 0], thighR: [8, 0, -4], shinR: [100, 0, 0], footR: [-30, 0, 0] };
    pd = { ...pd, ...track([[0, DOWN], [6, SIT], [12, ROLL], [17, KNEEL], [22, idle]], e.st, pd) };
  }
  if (e.state === 'stuck') pd = { ...pd, chest: [20, Math.sin(t * 18) * 15, 0], y: -0.2 };
  if (e.dizzy > 0 && e.state !== 'air' && e.state !== 'down') pd = { ...pd, chest: [6, Math.sin(t * 4) * 12, Math.cos(t * 4) * 8], head: [10, Math.sin(t * 5) * 20, 0] };
  return pd;
}
/** (campaign 1-3) the Kite Drone: a Halcyon flyer. Root at the body's centre (it flies; the sim's b.y is its altitude);
 *  chest = the nose, head = the lamp under it, arms = the kite wings (arm root, a mid spar, the tip), tail = the fan */
export const KITE: Rig = {
  form: 'kite', height: 0.6, outline: '#151820',
  offsets: { hips: [0, 0, 0], spine: [0, 0, 0.1], chest: [0, 0, 0.12], neck: [0, 0, 0.1], head: [0, -0.08, 0.06], armL: [0.12, 0.05, -0.02], foreL: [0.42, 0, -0.06], handL: [0.4, 0, -0.04], armR: [-0.12, 0.05, -0.02], foreR: [-0.42, 0, -0.06], handR: [-0.4, 0, -0.04],
    thighL: [0.05, -0.05, -0.1], shinL: [0, -0.05, 0], footL: [0, -0.05, 0], thighR: [-0.05, -0.05, -0.1], shinR: [0, -0.05, 0], footR: [0, -0.05, 0], tail: [0, 0.02, -0.32] },
  parts: [
    cap('hips', [0, 0, -0.25], [0, 0, 0.32], 0.11, SHELL), sph('head', [0, 0, 0.02], 0.05, VISOR, { emissive: VISOR, glow: 1, tag: 'eye' }),
    ...(['L', 'R'] as const).flatMap((s) => { const x = s === 'L' ? 1 : -1; return [box(('arm' + s) as JointName, [x * 0.22, 0, -0.02], [0.44, 0.02, 0.3], '#cfc4b0'), box(('fore' + s) as JointName, [x * 0.2, 0, -0.02], [0.4, 0.02, 0.24], '#cfc4b0')]; }),
    cap('tail', [0, 0, 0], [0, 0, -0.1], 0.09, SLATE),
  ],
};
export const ENEMY_RIGS: Record<EKind, Rig> = { hound: HOUND, varnisher: VARNISHER, shell: SHELLBACK, statue: RIGS.human, kite: KITE };

/** a biped foe on its back: uneven (side = which way it fell), `bounce` 1 -> 0 over the first frames after it lands */
function sprawl(side: number, bounce: number): PD {
  return { p: -90, spine: [-4 - 10 * bounce, 0, 6 * side], chest: [-6 - 14 * bounce, 10 * side, 0], head: [-8 + 18 * bounce, 34 * side, 0], armL: [-10 - 40 * bounce, 0, 62 + 14 * side], foreL: [-36, 0, 0], armR: [-24 - 40 * bounce, 0, -34 + 14 * side], foreR: [-70, 0, 0],
    thighL: [-34 - 30 * bounce, 0, 10], shinL: [58 + 30 * bounce, 0, 0], thighR: [-6, 0, -12], shinR: [14, 0, 0] };
}
