// (campaign) acted cutscenes: a performance layer over the motion-captured idle (CMU takes through gait.ts). Each actor
// in a shot has a gesture (an authored key pose for the upper body, sometimes the legs: a kneel, a brace against the
// wind), an eye line (neck and head turn to a point, the chest follows past 40 degrees), and a talk layer while their
// line is spoken (small head beats, a hand that moves with the words). Gestures blend over 0.45 s from the last one, so
// a shot reads as one performance and not a cut between poses. Pure: the story view keeps the state, this makes the PD.
import type { PD } from './poses.ts';
import type { FormId } from '../sim/moves.ts';
import type { V3 } from './rigs.ts';
import { RIGS } from './rigs.ts';

export type Gesture = 'none' | 'point' | 'reach' | 'kneel' | 'kneel_over' | 'brace' | 'fists' | 'flinch' | 'shout' | 'wrist' | 'slump' | 'lecture' | 'bow'
  | 'kneel_wrist' | 'stance' | 'lie_reach' | 'look_up' | 'hand_chest' | 'arms_wide' | 'offer' | 'guard_up' | 'hold_wrist_up' | 'turn_back' | 'cross' | 'stagger' | 'lie' | 'kneel_hurt';
export interface Actor { g: Gesture; prev: Gesture; t: number; look: { x: number; y: number; z: number } | null; talk: number; seed: number; /** the pose it was in when the gesture changed (so a change mid-move starts from where the body is, not from the old key pose) */ from?: PD | null; cur?: PD | null }
export const actor0 = (seed = 0): Actor => ({ g: 'none', prev: 'none', t: 9, look: null, talk: 0, seed });
export function setGesture(a: Actor, g: Gesture) { if (a.g === g) return; a.prev = a.g; a.g = g; a.t = 0; a.from = a.cur ? { ...a.cur } : null; }

const legLen = (f: FormId) => { const o = RIGS[f].offsets; return -(o.shinL?.[1] ?? -0.4) - (o.footL?.[1] ?? -0.4); };
/** the key poses, degrees (the rig's conventions: x < 0 raises a limb forward, z > 0 swings a left limb out; chest x > 0 leans forward; head x < 0 looks up) */
function G(g: Gesture, f: FormId, t: number, s: number): PD {
  const L = legLen(f), w = Math.sin(t * 1.7 + s) ;
  switch (g) {
    case 'point': return { chest: [4, -12, 0], armR: [-88, 0, -14], foreR: [-6, 0, 0], handR: [0, 0, 0], armL: [-12, 0, 16], foreL: [-30, 0, 0], head: [-4, 0, 0] };
    case 'reach': return { chest: [14, 0, 0], armL: [-74, 0, 12], foreL: [-22, 0, 0], armR: [-74, 0, -12], foreR: [-22, 0, 0], head: [-6, 0, 0] };
    case 'offer': return { chest: [8, 0, 0], armL: [-46, 0, 18], foreL: [-62, 30, 0], armR: [-46, 0, -18], foreR: [-62, -30, 0], head: [6, 0, 0] };
    case 'kneel': return { spine: [6, 0, 0], chest: [10, 0, 0], thighL: [-88, 0, 6], shinL: [88, 0, 0], footL: [0, 0, 0], thighR: [8, 0, -4], shinR: [104, 0, 0], footR: [-30, 0, 0], _y: -L * 0.5, armL: [-30, 0, 14], foreL: [-60, 0, 0], armR: [-20, 0, -12], foreR: [-40, 0, 0] };
    case 'kneel_over': return { ...G('kneel', f, t, s), spine: [20, 0, 0], chest: [32, 0, 0], head: [24, 0, 0], armL: [-62, 0, 10], foreL: [-30, 0, 0], armR: [-58, 0, -8], foreR: [-34, 0, 0] };
    case 'kneel_wrist': return { ...G('kneel', f, t, s), spine: [10, 0, 0], chest: [14, 0, 0], neck: [10, 0, 0], head: [22, 0, 0], armL: [-58, 30, 6], foreL: [-104, 0, 0], armR: [-44, 0, -8], foreR: [-80, 0, 0] };
    case 'kneel_hurt': return { ...G('kneel', f, t, s), spine: [16, 0, 0], chest: [26, 0, 6], head: [14, 0, 0], armL: [-20, 0, 30], foreL: [-90, 0, 0], armR: [-6, 0, -10], foreR: [-20, 0, 0] };
    case 'brace': return { chest: [12, 0, 0], head: [10, 0, 0], armL: [-104, 0, 38], foreL: [-112, 0, 0], armR: [-60, 0, -22], foreR: [-80, 0, 0], fL: [0.22, 0, 0.1], fR: [-0.2, 0, -0.16], _y: -0.07 };
    case 'fists': return { chest: [8, 0, 0], head: [10, 0, 0], neck: [6, 0, 0], armL: [-14, 0, 20], foreL: [-84, 0, 0], armR: [-14, 0, -20], foreR: [-84, 0, 0], _y: -0.03 };
    case 'guard_up': return { chest: [10, 14, 0], head: [6, -10, 0], armL: [-74, 0, 8], foreL: [-118, 0, 0], armR: [-60, 0, -6], foreR: [-124, 0, 0], fL: [0.18, 0, 0.16], fR: [-0.18, 0, -0.14], _y: -0.08 };
    case 'flinch': return { spine: [-6, 0, 0], chest: [-16, 10, 0], head: [-10, 14, 0], armL: [-88, 0, 36], foreL: [-104, 0, 0], armR: [-50, 0, -30], foreR: [-96, 0, 0], _y: -0.05 };
    case 'stagger': return { spine: [-10, 0, 8], chest: [-12, 0, 10], head: [-8, 0, -6], armL: [-30, 0, 50], foreL: [-30, 0, 0], armR: [-20, 0, -46], foreR: [-30, 0, 0], _y: -0.04 };
    case 'shout': return { chest: [18, 0, 0], head: [-14, 0, 0], armL: [14, 0, 26], foreL: [-36, 0, 0], armR: [14, 0, -26], foreR: [-36, 0, 0], _y: -0.03 };
    case 'wrist': return { chest: [6, 0, 0], neck: [12, 0, 0], head: [26, 0, 0], armL: [-58, 30, 6], foreL: [-104, 0, 0], armR: [-40, 0, -6], foreR: [-76, 0, 0] };
    case 'hold_wrist_up': return { chest: [-4, 0, 0], head: [-6, 0, 0], armL: [-120, 20, 10], foreL: [-70, 0, 0], armR: [-16, 0, -16], foreR: [-40, 0, 0] };
    case 'slump': return { spine: [10, 0, 0], chest: [22, 0, 0], neck: [10, 0, 0], head: [18, 0, 0], armL: [4, 0, 10], foreL: [-14, 0, 0], armR: [4, 0, -10], foreR: [-14, 0, 0], _y: -0.04 };
    case 'lecture': return { chest: [-4, 0, 0], head: [-6, 0, 0], armR: [-132, 0, -10], foreR: [-36 + w * 6, 0, 0], armL: [-10, 0, 14], foreL: [-30, 0, 0] };
    case 'bow': return { spine: [16, 0, 0], chest: [26, 0, 0], head: [16, 0, 0], armL: [-6, 0, 8], foreL: [-20, 0, 0], armR: [-6, 0, -8], foreR: [-20, 0, 0] };
    case 'stance': return { chest: [10, 16, 0], head: [-4, -14, 0], armL: [-48, 0, 12], foreL: [-104, 0, 0], armR: [-30, 0, -14], foreR: [-96, 0, 0], fL: [0.2, 0, 0.18], fR: [-0.18, 0, -0.14], _y: -0.07 };
    case 'look_up': return { chest: [-10, 0, 0], neck: [-14, 0, 0], head: [-26, 0, 0], armL: [-8, 0, 18], foreL: [-24, 0, 0], armR: [-8, 0, -18], foreR: [-24, 0, 0] };
    case 'hand_chest': return { chest: [4, 0, 0], head: [8, 0, 0], armR: [-44, -30, -4], foreR: [-122, 0, 0], armL: [-6, 0, 10], foreL: [-24, 0, 0] };
    case 'arms_wide': return { chest: [-6, 0, 0], head: [-8, 0, 0], armL: [-40, 0, 70], foreL: [-14, 0, 0], armR: [-40, 0, -70], foreR: [-14, 0, 0] };
    case 'cross': return { chest: [-2, 0, 0], head: [-4, 0, 0], armL: [-58, -40, 20], foreL: [-118, 0, 0], armR: [-58, 40, -20], foreR: [-118, 0, 0] };
    case 'turn_back': return { chest: [2, 0, 0], head: [-2, 0, 0], _ry: 180 };
    // lying on the back (the actor's root is laid flat by the view): the right arm reaches up, the head lifts
    case 'lie': return { head: [10, 10, 0], neck: [6, 0, 0], armL: [10, 0, 40], foreL: [-30, 0, 0], armR: [10, 0, -40], foreR: [-20, 0, 0], thighL: [-14, 0, 4], shinL: [30, 0, 0], thighR: [-30, 0, -4], shinR: [54, 0, 0] };
    case 'lie_reach': return { ...G('lie', f, t, s), chest: [8, 0, 0], neck: [12, 0, 0], head: [20, 16, 0], armR: [-150, 0, -10], foreR: [-20, 0, 0], armL: [-60, 0, 30], foreL: [-60, 0, 0] };
  }
  return {};
}

// (owner: "stiff poses ... weight and follow-through") a gesture is not a cross-fade. Each joint moves on its own clock:
// the body leads and the limbs break in turn (chest, then the upper arm, the forearm 0.1 s later, the hand last), every
// joint dips a little the other way before it goes (anticipation), runs past its key and settles back (a damped spring).
const LAG: [string, number][] = [['hand', 0.17], ['fore', 0.1], ['arm', 0.04], ['head', 0.08], ['neck', 0.04], ['shin', 0.05], ['foot', 0.08]];
const lagOf = (k: string) => { for (const [p, d] of LAG) if (k.startsWith(p)) return d; return 0; };
/** 0 -> 1 with a small wind-up, an overshoot of about 9% and a settle; t in seconds since the gesture began */
function swing(t: number): number {
  if (t <= 0) return 0;
  if (t < 0.07) return -0.05 * Math.sin((t / 0.07) * Math.PI);
  const u = t - 0.07;
  return 1 - Math.exp(-u * 7) * Math.cos(u * 8);
}
const NUM = ['_y', '_p', '_ry', '_hx', '_hz'] as const;
function blend(base: PD, a: PD, b: PD, t: number): PD {
  const o: PD = { ...base };
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const wBody = Math.min(1, Math.max(0, swing(t)));
  for (const k of keys) {
    // the root (height, pitch, turn) moves once, without a bounce: a kneel that overshoots goes through the floor
    if ((NUM as readonly string[]).includes(k)) { const e = Math.min(1, t / 0.5), w = e * e * (3 - 2 * e); const x = (a as any)[k] ?? (base as any)[k] ?? 0, y = (b as any)[k] ?? (base as any)[k] ?? 0; (o as any)[k] = x + (y - x) * w; continue; }
    const leg = k.startsWith('thigh') || k.startsWith('shin') || k.startsWith('foot');
    const w = leg ? Math.min(1, Math.max(0, (() => { const e = Math.min(1, Math.max(0, (t - lagOf(k)) / 0.5)); return e * e * (3 - 2 * e); })())) : swing(t - lagOf(k));
    const z: V3 = ((base as any)[k] as V3) ?? [0, 0, 0];
    const x: V3 = ((a as any)[k] as V3) ?? z, y: V3 = ((b as any)[k] as V3) ?? z;
    (o as any)[k] = [x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w, x[2] + (y[2] - x[2]) * w];
  }
  // a gesture that sets both leg joints drives the legs itself (no foot IK); a half-blended one keeps the IK until it lands
  for (const sd of ['L', 'R'] as const) if ((b as any)['thigh' + sd] && wBody < 0.5 && !(a as any)['thigh' + sd]) { delete (o as any)['thigh' + sd]; delete (o as any)['shin' + sd]; delete (o as any)['foot' + sd]; }
  return o;
}
/** a held pose is alive: breath in the chest and shoulders, a slow shift of weight, the hands never quite still */
function alive(pd: PD, now: number, s: number, ground: boolean) {
  const add = (j: string, v: [number, number, number]) => { const o = (pd as any)[j] as V3 | undefined; if (o) (pd as any)[j] = [o[0] + v[0], o[1] + v[1], o[2] + v[2]]; else (pd as any)[j] = v; };
  const br = Math.sin(now * 1.75 + s), sw = Math.sin(now * 0.55 + s * 2.1), dr = Math.sin(now * 0.9 + s * 1.3);
  add('chest', [-1.3 * br, 0.8 * sw, 0.7 * sw]); add('spine', [0, 0, ground ? 0 : -0.9 * sw]); add('neck', [0.5 * br, -0.5 * sw, 0]);
  add('armL', [0.9 * br + 0.8 * dr, 0, 0.9 * br]); add('armR', [0.9 * br - 0.7 * dr, 0, -0.9 * br]);
  add('foreL', [1.4 * dr, 0, 0]); add('foreR', [-1.2 * Math.sin(now * 1.1 + s), 0, 0]);
}

/** the actor's PD: the captured idle `base`, the gesture blend, the eye line (yaw/pitch to the target in the body's frame, radians) and the talk layer */
export function actPD(form: FormId, base: PD, a: Actor, now: number, eye: [number, number] | null): PD {
  const target = G(a.g, form, now, a.seed);
  const pd = blend(base, a.from ?? G(a.prev, form, now, a.seed), target, a.t);
  // what the gesture layer holds now (the next gesture starts from here); only the joints a gesture owns
  { const c: PD = {}; for (const k of new Set([...Object.keys(target), ...Object.keys(a.from ?? {})])) if ((pd as any)[k] !== undefined) (c as any)[k] = Array.isArray((pd as any)[k]) ? [...(pd as any)[k]] : (pd as any)[k]; a.cur = c; }
  if (a.g !== 'none') alive(pd, now, a.seed, a.g.startsWith('kneel') || a.g.startsWith('lie'));
  if (eye) {
    const D = 180 / Math.PI, y = Math.max(-75, Math.min(75, eye[0] * D)), p = Math.max(-35, Math.min(35, eye[1] * D));
    const add = (j: string, k: [number, number, number]) => { const v: V3 = ((pd as any)[j] as V3) ?? [0, 0, 0]; (pd as any)[j] = [v[0] + k[0], v[1] + k[1], v[2] + k[2]]; };
    // the head carries the most, then the neck; past 40 degrees the chest turns too
    const chestY = Math.sign(y) * Math.max(0, Math.abs(y) - 40) * 0.6;
    // the gesture's own head turn is replaced by the eye line (so a point or a glare lands on the target)
    const hd: V3 = ((pd as any).head as V3) ?? [0, 0, 0]; (pd as any).head = [hd[0], 0, hd[2]];
    add('chest', [0, chestY, 0]); add('neck', [p * 0.35, (y - chestY) * 0.4, 0]); add('head', [p * 0.65, (y - chestY) * 0.6, 0]);
  }
  if (a.talk > 0) {
    const k = a.talk, s = a.seed;
    const add = (j: string, v: [number, number, number]) => { const o: V3 = ((pd as any)[j] as V3) ?? [0, 0, 0]; (pd as any)[j] = [o[0] + v[0] * k, o[1] + v[1] * k, o[2] + v[2] * k]; };
    // beats on the words: a nod, a small turn, and the free hand lifts and falls with the phrase
    const beat = Math.sin(now * 6.3 + s) * 0.6 + Math.sin(now * 2.9 + s * 2) * 0.4;
    add('head', [beat * 4, Math.sin(now * 1.7 + s) * 4, 0]); add('chest', [Math.sin(now * 2.2 + s) * 2, 0, 0]);
    const free = a.g === 'point' || a.g === 'lecture' || a.g === 'hand_chest' ? 'L' : 'R';
    if (!['kneel_over', 'kneel_wrist', 'lie', 'lie_reach', 'reach', 'brace', 'guard_up', 'cross', 'wrist'].includes(a.g)) {
      add('arm' + free, [-(14 + 10 * Math.max(0, beat)), 0, 0]); add('fore' + free, [-(22 + 16 * Math.max(0, beat)), (free === 'R' ? -1 : 1) * 12, 0]);
    }
  }
  return pd;
}
