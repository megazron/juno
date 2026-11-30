// Authored animation for U-TURN, HANGTIME and AIRMAIL (modelled, not playable yet). Clips are key-pose tracks in
// degrees on the shared joints plus the models' extra bones (head braids, tail chain). When these forms get frame
// data, the strike frames here line up with their startup frames.
// (step 4) All three are upright people now (my rule: only sapient species), so every clip is a biped performance:
// X- swings a limb forward, a shin's X+ bends the knee, chest X+ leans forward, armL Z+ lifts the left arm out.
import type { JointName, V3 } from './rigs.ts';
import type { Pose } from './poses.ts';
import { JOINTS } from './rigs.ts';

const D = Math.PI / 180;
export type NPD = { [k: string]: V3 | number | undefined; y?: number; p?: number; ry?: number; rz?: number };
export interface NextPose { pose: Pose; extra: Record<string, V3>; wave: number; billow: number; glow: Record<string, number> }
const ease = (u: number) => u * u * (3 - 2 * u);
function track(keys: [number, NPD][], f: number): NPD {
  if (f <= keys[0][0]) return keys[0][1];
  let i = 1; while (i < keys.length - 1 && f > keys[i][0]) i++;
  const [f0, a] = keys[i - 1], [f1, b] = keys[i], u = ease(Math.min(1, Math.max(0, (f - f0) / Math.max(1e-6, f1 - f0))));
  const o: NPD = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = (a as any)[k], vb = (b as any)[k];
    if (typeof va === 'number' || typeof vb === 'number') { (o as any)[k] = (va ?? 0) + ((vb ?? 0) - (va ?? 0)) * u; continue; }
    const x: V3 = va ?? [0, 0, 0], y: V3 = vb ?? [0, 0, 0];
    (o as any)[k] = [x[0] + (y[0] - x[0]) * u, x[1] + (y[1] - x[1]) * u, x[2] + (y[2] - x[2]) * u];
  }
  return o;
}
function add(a: NPD, b: NPD): NPD {
  const o: NPD = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (typeof v === 'number') (o as any)[k] = ((o as any)[k] ?? 0) + v;
    else { const w = ((o as any)[k] as V3) ?? [0, 0, 0]; (o as any)[k] = [w[0] + v![0], w[1] + v![1], w[2] + v![2]]; }
  }
  return o;
}
function toNext(pd: NPD, wave = 0, billow = 0, glow: Record<string, number> = {}): NextPose {
  const j = {} as Record<JointName, V3>; const extra: Record<string, V3> = {};
  for (const n of JOINTS) { const v = (pd as any)[n] as V3 | undefined; j[n] = v ? [v[0] * D, v[1] * D, v[2] * D] : [0, 0, 0]; }
  if (pd.rz) j.hips = [j.hips[0], j.hips[1], j.hips[2] + pd.rz * D];
  for (const [k, v] of Object.entries(pd)) if (!(JOINTS as string[]).includes(k) && Array.isArray(v)) extra[k] = [v[0] * D, v[1] * D, v[2] * D];
  return { pose: { j, y: pd.y ?? 0, p: (pd.p ?? 0) * D, ry: (pd.ry ?? 0) * D }, extra, wave, billow, glow };
}

export const NEXT_CLIPS: Record<string, { name: string; len: number }[]> = {
  uturn: [{ name: 'idle', len: 150 }, { name: 'run', len: 120 }, { name: 'L-L-L: gauntlet jabs, turn to back-face', len: 70 }, { name: 'back-facing L-L-L: pulse bursts', len: 60 },
    { name: 'H: full jet blast', len: 60 }, { name: 'Super: Full Boil', len: 100 }, { name: 'hit', len: 30 }, { name: 'knock-down, get-up', len: 80 }],
  hangtime: [{ name: 'idle', len: 150 }, { name: 'run', len: 120 }, { name: 'L-L-L: glue-lash whips', len: 66 }, { name: 'L-L-H: glue line, yank', len: 60 },
    { name: 'H: wide glue lash', len: 56 }, { name: 'Super: Hammock', len: 100 }, { name: 'hit', len: 30 }, { name: 'knock-down, get-up', len: 80 }],
  airmail: [{ name: 'idle', len: 150 }, { name: 'run', len: 120 }, { name: 'L-L-L: sail-mantle sweeps', len: 66 }, { name: 'L-H: updraft launcher', len: 50 },
    { name: 'H: dive-ram', len: 50 }, { name: 'Super: Gale Lane', len: 100 }, { name: 'hit', len: 30 }, { name: 'knock-down, get-up', len: 80 }],
};

/** the pose of a clip at frame f (60 Hz); t = seconds (for idle motion) */
export function nextPose(form: string, clip: string, f: number, t: number): NextPose {
  if (form === 'uturn') return uturn(clip, f, t);
  if (form === 'hangtime') return hangtime(clip, f, t);
  return airmail(clip, f, t);
}

/** bend both legs by a (deg) with the feet flat: thigh forward, knee back, ankle forward; y drops the hips to keep the feet down */
function crouch(a: number, legLen: number, splay = 0): NPD {
  const y = -legLen * (1 - Math.cos(a * D));
  return { thighL: [-a, 0, splay], shinL: [a * 2, 0, 0], footL: [-a, 0, 0], thighR: [-a, 0, -splay], shinR: [a * 2, 0, 0], footR: [-a, 0, 0], y };
}
/** a run cycle: legs and arms swing in opposition at phase ph (radians) */
function stride(ph: number, legK: number, armK: number, lean: number): NPD {
  const s = Math.sin(ph), c = Math.cos(ph);
  return {
    thighL: [-s * 40 * legK - 6, 0, 2], shinL: [Math.max(0, -c) * 70 * legK + 10, 0, 0], footL: [s * 12 * legK, 0, 0],
    thighR: [s * 40 * legK - 6, 0, -2], shinR: [Math.max(0, c) * 70 * legK + 10, 0, 0], footR: [-s * 12 * legK, 0, 0],
    armL: [s * 40 * armK, 0, 8], foreL: [-60, 0, 0], armR: [-s * 40 * armK, 0, -8], foreR: [-60, 0, 0],
    spine: [lean * 0.4, -s * 6, 0], chest: [lean * 0.6, -s * 10, 0], head: [-lean * 0.7, s * 4, 0], y: -Math.abs(c) * 0.04 * legK,
  };
}
const knock = (f: number, legLen: number): NPD => track([[0, {}], [6, { p: -40, chest: [-20, 0, 0], head: [-20, 0, 0], armL: [-60, 0, 40], armR: [-60, 0, -40], y: 0.15 }],
  [16, { p: -88, y: -legLen * 0.95, head: [15, 0, 0], armL: [-20, 0, 50], armR: [-20, 0, -50], thighL: [-20, 0, 6], thighR: [-10, 0, -6] }],
  [48, { p: -88, y: -legLen * 0.95, head: [10, 0, 0], armL: [-10, 0, 55], armR: [-30, 0, -45], thighL: [-30, 0, 6], shinL: [40, 0, 0] }],
  [60, { p: -40, y: -legLen * 0.55, chest: [30, 0, 0], armL: [-40, 0, 20], armR: [10, 0, -30], ...crouch(60, legLen * 0.5) }],
  [72, { ...crouch(30, legLen), chest: [12, 0, 0] }], [80, {}]], f);

// ------------------------------------------------------------------ U-TURN: a stocky alchemist-gunner, twin boiler on its back
function uturn(clip: string, f: number, t: number): NextPose {
  const br = Math.sin(t * 2.4);
  // a grounded, wide stance; shoulders forward under the boiler's weight; the gauntlets half-raised, one hand on a valve
  const idle: NPD = { ...crouch(14, 0.87, 4), spine: [8 + br * 1.5, 0, 0], chest: [10 - br * 1.5, -8, 0], neck: [-8, 0, 0], head: [-10 + Math.sin(t * 1.3) * 3, 10 + Math.sin(t * 0.7) * 6, 0],
    armL: [-30, 0, 22], foreL: [-75 + Math.sin(t * 3) * 3, 0, 0], handL: [0, 0, -10], armR: [-10, 0, -30], foreR: [-95, 0, 0], handR: [0, 0, 20], tail: [br * 2, 0, 0] };
  const heat: Record<string, number> = { tank: 0.7 + 0.2 * Math.sin(t * 6), pipe: 0.2, eye: 1 };
  if (clip === 'idle') return toNext(idle, 0, 0, heat);
  if (clip === 'run') { const ph = t * 11; return toNext({ ...idle, ...stride(ph, 0.8, 0.6, 18), foreL: [-80, 0, 0], foreR: [-80, 0, 0] }, 0, 0, heat); }
  if (clip.startsWith('L-L-L')) {
    const jab = (sd: 'L' | 'R'): NPD => ({ ['arm' + sd]: [-88, 0, sd === 'L' ? 4 : -4], ['fore' + sd]: [-6, 0, 0], chest: [12, sd === 'L' ? -22 : 22, 0], spine: [6, sd === 'L' ? -8 : 8, 0] });
    const k = track([[0, {}], [5, jab('L')], [14, {}], [20, jab('R')], [29, {}], [38, { ry: 70, chest: [0, 30, 0] }], [50, { ry: 180, chest: [24, 0, 0], head: [-30, 150, 0] }], [70, { ry: 180, chest: [20, 0, 0], head: [-26, 150, 0] }]], f);
    return toNext(add(idle, k), 0, 0, { ...heat, pipe: f > 40 ? 0.7 : 0.2 });
  }
  // back to the foe: it bows forward so the twin bells aim over its shoulders, and braces for the recoil
  const bow: NPD = { ry: 180, chest: [34, 0, 0], spine: [14, 0, 0], head: [-40, 160, 0], armL: [-20, 0, 30], foreL: [-60, 0, 0], armR: [-20, 0, -30], foreR: [-60, 0, 0], ...crouch(26, 0.87, 6) };
  if (clip.startsWith('back-facing')) {
    const pulse = (f % 20) < 5 ? 1 : 0;
    return toNext({ ...idle, ...bow, y: (bow.y as number) - 0.03 * pulse, chest: [34 + pulse * 6, 0, 0] }, 0, 0, { ...heat, pipe: 0.5 + pulse * 2.2, jet: pulse });
  }
  if (clip.startsWith('H:')) {
    const k = track([[0, bow], [18, { ...bow, chest: [46, 0, 0], ...crouch(40, 0.87, 8) }], [22, { ...bow, chest: [22, 0, 0], ...crouch(10, 0.87, 8) }], [42, bow], [60, bow]], f);
    return toNext({ ...idle, ...k }, 0, 0, { ...heat, pipe: f < 18 ? 0.4 + f / 18 * 2 : f < 34 ? 3 : 0.5, jet: f >= 18 && f < 34 ? 1 : 0 });
  }
  if (clip.startsWith('Super')) {
    const spin = f < 50 ? f * 18 : 900;
    const up = f < 50 ? 0 : f < 70 ? (f - 50) / 20 * 1.6 : Math.max(0, 1.6 - (f - 70) / 12 * 1.6);
    return toNext({ ...idle, ...bow, ry: 180 + spin, y: up + (f >= 70 ? 0 : -0.08), chest: [f >= 70 ? 50 : 30, 0, 0], armL: [-10, 0, 70], armR: [-10, 0, -70] }, 0, 0, { tank: 1.6, pipe: 3, jet: f < 50 || f > 68 ? 1 : 0, eye: 1.5 });
  }
  if (clip === 'hit') return toNext(add(idle, track([[0, {}], [4, { chest: [-22, 12, 0], head: [-22, 0, 0], armL: [20, 0, 20], armR: [20, 0, -20] }], [30, {}]], f)), 0, 0, heat);
  return toNext({ ...idle, ...knock(f, 0.87) }, 0, 0, heat);
}

// ------------------------------------------------------------------ HANGTIME: a tall line-dancer, braids and a prehensile tail
function hangtime(clip: string, f: number, t: number): NextPose {
  const sw = Math.sin(t * 1.6), sw2 = Math.sin(t * 1.6 + 1.2);
  const braid = (a: number, b: number): NPD => ({ antL0: [10 + a, 0, 8], antL1: [6 + b, 0, 4], antL2: [6 + b, 0, 0], antR0: [10 + a, 0, -8], antR1: [6 - b * 0.6, 0, -4], antR2: [6 + b * 0.4, 0, 0] });
  const tailw = (a: number, ph: number): NPD => ({ tail: [-30 + Math.sin(ph) * 6 * a, Math.sin(ph) * 14 * a, 0], tail2: [-20, Math.sin(ph - 0.8) * 20 * a, 0], tail3: [-25, Math.sin(ph - 1.6) * 26 * a, 0] });
  // poised and patient: weight on one leg, the lash hand low and ready, the other hand open at the chest
  const idle: NPD = { thighL: [-8, 0, 4], shinL: [16, 0, 0], footL: [-8, 0, 0], thighR: [4, 0, -6], shinR: [4, 0, 0], y: -0.02, hips: [0, 8, 3], spine: [-2, -4, 0], chest: [4 + sw2 * 1.5, -6, -3], neck: [-4, 0, 0], head: [-4 + sw * 2, 10, 2],
    armL: [-24, 0, 14], foreL: [-90, -30, 0], handL: [0, 0, -20], armR: [-14, 0, -22 + sw * 2], foreR: [-34, 0, 0], handR: [-10, 0, 10],
    ...tailw(1, t * 1.4), ...braid(Math.sin(t * 2.2) * 5, Math.sin(t * 3.1) * 6) };
  const glow: Record<string, number> = { spots: 0.55 + 0.15 * Math.sin(t * 3), glue: 0.35, eye: 1, run: -1 };
  if (clip === 'idle') return toNext(idle, 0.2, 0, glow);
  if (clip === 'run') { const ph = t * 9; return toNext({ ...idle, ...stride(ph, 1, 0.8, 22), hips: [0, Math.sin(ph) * 6, 0], ...tailw(1.6, ph), ...braid(-30, -20 + Math.sin(ph * 2) * 10) }, 1, 0, glow); }
  if (clip.startsWith('L-L-L')) {
    const back = (sd: number): NPD => ({ armR: [-110, 0, -50 * sd], foreR: [-50, 0, 0], chest: [0, 30 * sd, 0], ...braid(-20, 20 * sd) });
    const whip = (sd: number): NPD => ({ armR: [-80, 0, 30 * sd], foreR: [-4, 0, 0], handR: [0, 0, 30 * sd], chest: [10, -30 * sd, 0], spine: [4, -10 * sd, 0], ...braid(30, -40 * sd) });
    const k = track([[0, {}], [5, back(1)], [10, whip(1)], [20, {}], [26, back(-1)], [31, whip(-1)], [40, {}], [46, { armL: [-150, 0, 20], armR: [-150, 0, -20], foreL: [-30, 0, 0], foreR: [-30, 0, 0], chest: [-10, 0, 0] }],
      [52, { armL: [-60, 0, 30], armR: [-60, 0, -30], foreL: [0, 0, 0], foreR: [0, 0, 0], chest: [24, 0, 0], ...crouch(20, 0.96) }], [66, {}]], f);
    return toNext(add(idle, k), 0.4, 0, { ...glow, glue: f % 21 > 6 && f % 21 < 14 ? 2.2 : 0.4, run: (f % 30) / 30 });
  }
  if (clip.startsWith('L-L-H')) {
    const k = track([[0, {}], [10, { armR: [-90, 0, -10], foreR: [-10, 0, 0], chest: [6, 14, 0] }], [14, { armR: [-96, 0, -6], foreR: [0, 0, 0], chest: [12, 4, 0], ...crouch(16, 0.96) }], [30, { armR: [-96, 0, -6], chest: [12, 4, 0], ...crouch(16, 0.96) }],
      [38, { armR: [-160, 0, -10], foreR: [-40, 0, 0], armL: [-150, 0, 10], foreL: [-40, 0, 0], chest: [-18, 0, 0], head: [-16, 0, 0], y: 0.05 }], [60, {}]], f);
    return toNext(add(idle, k), 0.4, 0, { ...glow, glue: f >= 12 && f < 30 ? 2.4 : 0.35, run: Math.min(1, f / 14) });
  }
  if (clip.startsWith('H:')) {
    const a = f < 12 ? -50 * (f / 12) : f < 40 ? -50 + 110 * ((f - 12) / 28) : 60 * (1 - (f - 40) / 16);
    return toNext({ ...idle, ...crouch(18, 0.96, 8), armL: [-80, a * 0.6, 40], armR: [-80, a * 0.6, -40], foreL: [-10, 0, 0], foreR: [-10, 0, 0], chest: [10, a * 0.7, 0], spine: [4, a * 0.3, 0] }, 0.5, 0, { ...glow, glue: f >= 12 && f < 40 ? 2.6 : 0.35, run: ((f * 2) % 30) / 30 });
  }
  if (clip.startsWith('Super')) {
    const rise = Math.min(1, f / 20);
    return toNext({ ...idle, ry: f > 20 ? (f - 20) * 9 : 0, armL: [-20, 0, 100 * rise], armR: [-20, 0, -100 * rise], foreL: [0, 0, 0], foreR: [0, 0, 0], chest: [-12 * rise, 0, 0], head: [-14 * rise, 0, 0], ...tailw(2, t * 6), y: 0.12 * rise }, 1, 0, { spots: 2, glue: f > 20 ? 2.6 : 0.5, eye: 1.6, run: (f % 15) / 15 });
  }
  if (clip === 'hit') return toNext(add(idle, track([[0, {}], [4, { chest: [-26, 12, 0], head: [-20, 0, 0], armR: [30, 0, -20] }], [30, {}]], f)), 0.3, 0, glow);
  return toNext({ ...idle, ...knock(f, 0.96) }, f > 14 && f < 50 ? 1 : 0.2, 0, glow);
}

// ------------------------------------------------------------------ AIRMAIL: a hovering courier under a sail-mantle and a mast sail
function airmail(clip: string, f: number, t: number): NextPose {
  const bob = Math.sin(t * 1.8);
  // it never stands: it hangs in the air, toes pointed, the mantle half open on its arms
  const idle: NPD = { y: 0.32 + bob * 0.05, hips: [bob * 2, 0, 0], spine: [-4, 0, 0], chest: [-2, Math.sin(t * 0.9) * 6, 0], neck: [2, 0, 0], head: [4 + Math.sin(t * 1.9) * 3, Math.sin(t * 0.7) * 8, 0],
    armL: [-14, 0, 38 + bob * 4], foreL: [-30, 0, 10], handL: [0, 0, -10], armR: [-14, 0, -38 - bob * 4], foreR: [-30, 0, -10], handR: [0, 0, 10],
    thighL: [-6, 0, 3], shinL: [22, 0, 0], footL: [40, 0, 0], thighR: [4, 0, -3], shinR: [30, 0, 0], footR: [44, 0, 0], tail: [Math.sin(t * 1.3) * 3, 0, 0] };
  const glow: Record<string, number> = { edge: 0.9 + 0.2 * Math.sin(t * 2.5), spark: 0.3, eye: 1 };
  if (clip === 'idle') return toNext(idle, 0.3, 0.4 + 0.2 * Math.sin(t * 1.4), glow);
  if (clip === 'run') return toNext({ ...idle, p: 50, y: 0.5, armL: [-10, 0, 75], armR: [-10, 0, -75], foreL: [-6, 0, 0], foreR: [-6, 0, 0], head: [-40, 0, 0], neck: [-14, 0, 0], thighL: [6, 0, 4], thighR: [10, 0, -4], shinL: [10, 0, 0], shinR: [14, 0, 0] }, 1, 1, { ...glow, edge: 1.6 });
  if (clip.startsWith('L-L-L')) {
    const sweep = (s: number): NPD => ({ ry: 40 * s, chest: [6, -60 * s, 0], ['arm' + (s > 0 ? 'R' : 'L')]: [-80, 0, (s > 0 ? -1 : 1) * 70], ['fore' + (s > 0 ? 'R' : 'L')]: [-4, 0, 0] });
    const k = track([[0, {}], [5, sweep(-0.4)], [10, sweep(1)], [20, {}], [26, sweep(0.4)], [31, sweep(-1)], [40, {}], [46, { ry: -80, chest: [0, 50, 0] }], [54, { ry: 220, chest: [0, -80, 0], armL: [-60, 0, 90], armR: [-60, 0, -90] }], [66, {}]], f);
    return toNext({ ...idle, ...k }, 0.5, 0.7, { ...glow, spark: f % 21 > 8 && f % 21 < 14 ? 2 : 0.4, edge: 1.4 });
  }
  if (clip.startsWith('L-H')) {
    const k = track([[0, {}], [10, { chest: [24, 0, 0], armL: [-20, 0, 20], armR: [-20, 0, -20], y: 0.15 }], [16, { chest: [-26, 0, 0], head: [-20, 0, 0], armL: [-170, 0, 30], armR: [-170, 0, -30], foreL: [0, 0, 0], foreR: [0, 0, 0], y: 0.9 }], [34, { chest: [-16, 0, 0], armL: [-150, 0, 50], armR: [-150, 0, -50], y: 0.95 }], [50, {}]], f);
    return toNext({ ...idle, ...k }, 0.6, f < 16 ? 0.2 : 1.2, { ...glow, edge: f >= 14 && f < 30 ? 2.6 : 1 });
  }
  if (clip.startsWith('H:')) {
    const k = track([[0, {}], [14, { p: -20, y: 1.0, armL: [-10, 0, 90], armR: [-10, 0, -90] }], [22, { p: 60, y: 0.25, armL: [-30, 0, 20], armR: [-30, 0, -20], head: [-40, 0, 0] }], [34, { p: 50, y: 0.2, head: [-36, 0, 0] }], [50, {}]], f);
    return toNext({ ...idle, ...k }, 1, 1.2, { ...glow, edge: f >= 18 && f < 34 ? 2.6 : 1, spark: f >= 20 && f < 34 ? 2 : 0.3 });
  }
  if (clip.startsWith('Super')) return toNext({ ...idle, ry: f * 10, armL: [-10, 0, 95], armR: [-10, 0, -95], foreL: [0, 0, 0], foreR: [0, 0, 0], y: 0.32 + Math.min(1, f / 25) * 0.6 }, 1, 1.4, { edge: 3, spark: 1.5, eye: 1.6 });
  if (clip === 'hit') return toNext(add(idle, track([[0, {}], [4, { chest: [-30, 0, 10], head: [-26, 0, 0], y: 0.1 }], [30, {}]], f)), 0.5, -0.5, glow);
  const k = track([[0, { y: 0.32 }], [10, { p: -50, y: 0.1, armL: [-40, 0, 70], armR: [-40, 0, -70] }], [18, { p: -88, y: -0.9, head: [20, 0, 0], armL: [-10, 0, 80], armR: [-10, 0, -80] }], [52, { p: -88, y: -0.9, armL: [-10, 0, 80], armR: [-10, 0, -80] }], [70, { p: -10, y: 0.3 }], [80, { y: 0.32 }]], f);
  return toNext({ ...idle, ...k }, 0.4, f > 18 && f < 52 ? -0.6 : 0.4, { ...glow, edge: f > 18 && f < 52 ? 0.3 : 1 });
}
