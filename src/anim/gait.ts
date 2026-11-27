// Motion-captured idles and locomotion (CMU data, retargeted offline by tools/mocap/build.py into mocap.gen.ts).
// I decode the clips once, sample them with a looping Catmull-Rom spline, blend them by ground speed and give back a
// pose description (PD) that poses.ts resolves with its own leg IK, so the feet plant on every rig's leg length.
// Everything here is a pure function of its inputs (speed, gait phase, time): the probes replay it exactly.
//
// Gait phase: 2 pi per gait cycle (two steps), 0 = left foot furthest forward. The phase advances by
// 2 pi * distance / gaitCycle(form, speed), so a planted foot moves back exactly as fast as the body moves forward.
import { CLIPS, CHANNELS } from './mocap.gen.ts';
import type { ClipData } from './mocap.gen.ts';
import type { FormId } from '../sim/moves.ts';
import type { V3 } from './rigs.ts';
import { RIGS, legGeom } from './rigs.ts';

const NC = CHANNELS.length;
const CI = Object.fromEntries(CHANNELS.map((c, i) => [c, i])) as Record<(typeof CHANNELS)[number], number>;
const ROT_N = 11 * 3; // the rotation channels come first (hips .. handR, x y z)

interface Clip extends ClipData { n: number; v: Float32Array; /** mean of every channel over the loop */ mean: Float64Array }
const decoded: Record<string, Clip> = {};
function clip(name: string): Clip {
  const c = decoded[name];
  if (c) return c;
  const src = CLIPS[name];
  const bin = atob(src.data), n = bin.length / 2 / NC;
  const v = new Float32Array(n * NC);
  for (let i = 0; i < n * NC; i++) {
    let x = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (x >= 32768) x -= 65536;
    v[i] = (i % NC) < ROT_N || (i % NC) >= NC - 2 ? x / 100 : x / 10000;
  }
  const mean = new Float64Array(NC);
  for (let i = 0; i < n * NC; i++) mean[i % NC] += v[i] / n;
  return (decoded[name] = { ...src, n, v, mean });
}

/** sample a looping clip at u in [0, 1) of its length, adding w times the channels into out */
function sampleInto(c: Clip, u: number, w: number, out: Float64Array) {
  const n = c.n, x = ((u % 1) + 1) % 1 * n, i1 = Math.floor(x) % n, t = x - Math.floor(x);
  const i0 = (i1 - 1 + n) % n, i2 = (i1 + 1) % n, i3 = (i1 + 2) % n, a = c.v;
  const t2 = t * t, t3 = t2 * t;
  const k0 = -0.5 * t3 + t2 - 0.5 * t, k1 = 1.5 * t3 - 2.5 * t2 + 1, k2 = -1.5 * t3 + 2 * t2 + 0.5 * t, k3 = 0.5 * t3 - 0.5 * t2;
  for (let ch = 0; ch < NC; ch++) out[ch] += w * (k0 * a[i0 * NC + ch] + k1 * a[i1 * NC + ch] + k2 * a[i2 * NC + ch] + k3 * a[i3 * NC + ch]);
}

// ------------------------------------------------------------------ per-form gait tables
/** a key of the speed blend: the clip and the game speed (m/s) where it plays alone */
interface Key { clip: string; v: number }
export interface Gait {
  idle: string; keys: Key[];
  /** foot width from the centre line (m) when walking and when idle */
  walkX: number; idleX: number;
  /** period multiplier against Froude scaling (> 1: slower, heavier cadence) */
  cadence: number;
  /** below this speed the idle blends in */
  idleOut: number;
}
// Speeds: the sim's run / sprint per form are human 6.5 / 9, BRAWNSTONE 5 / 6.5, 1-2 6.2 / 8.5, RUSH HOUR 8.5 / 13
// (moves.ts STATS). Analogue sticks give everything in between.
const TABLE: Record<FormId, Gait> = {
  human: { idle: 'idle_teen', keys: [{ clip: 'walk_teen', v: 1.0 }, { clip: 'jog', v: 3.2 }, { clip: 'sprint', v: 6.5 }], walkX: 0.085, idleX: 0.11, cadence: 1, idleOut: 0.6 },
  brawn: { idle: 'idle_strong', keys: [{ clip: 'walk_strong', v: 1.0 }, { clip: 'run', v: 5.0 }], walkX: 0.4, idleX: 0.42, cadence: 1.18, idleOut: 0.6 },
  onetwo: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.4 }, { clip: 'jog', v: 3.4 }, { clip: 'sprint', v: 6.2 }], walkX: 0.13, idleX: 0.15, cadence: 1, idleOut: 0.6 },
  rush: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.5 }, { clip: 'jog', v: 3.6 }, { clip: 'sprint', v: 8.5 }], walkX: 0.11, idleX: 0.12, cadence: 0.95, idleOut: 0.6 },
  uturn: { idle: 'idle_strong', keys: [{ clip: 'walk_strong', v: 1.2 }, { clip: 'jog', v: 3.2 }, { clip: 'run', v: 5.6 }], walkX: 0.14, idleX: 0.16, cadence: 1.08, idleOut: 0.6 },
  hangtime: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.4 }, { clip: 'jog', v: 3.6 }, { clip: 'sprint', v: 7.0 }], walkX: 0.11, idleX: 0.13, cadence: 1, idleOut: 0.6 },
  airmail: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.4 }, { clip: 'jog', v: 3.6 }, { clip: 'sprint', v: 6.8 }], walkX: 0.11, idleX: 0.12, cadence: 1, idleOut: 0.6 },
  // 8 cm: its 2.6 m/s is a flat-out scurry, legs a blur (the cadence is what sells the size)
  pintsize: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 0.5 }, { clip: 'jog', v: 1.3 }, { clip: 'sprint', v: 2.6 }], walkX: 0.11, idleX: 0.13, cadence: 2.6, idleOut: 0.6 },
};
/** the tables with each rig's leg (thigh + shin, m) from rigs.ts */
export const GAITS = Object.fromEntries((Object.keys(TABLE) as FormId[]).map((f) => { const { T, S } = legGeom(RIGS[f]); return [f, { ...TABLE[f], leg: T + S }]; })) as Record<FormId, Gait & { leg: number }>;

/** natural speed (m/s) of a clip played on a rig with leg length L: lengths scale with L, times with sqrt(L) (Froude) */
function natural(c: ClipData, L: number, cadence: number) { return (c.cycle * L) / (c.dur * Math.sqrt(L / c.leg) * cadence); }
/** stride stretch at speed v: half of a speed change comes from a longer stride, half from a quicker cadence */
function stretch(c: ClipData, L: number, cadence: number, v: number) { return Math.min(1.42, Math.max(0.5, Math.sqrt(Math.max(0.05, v) / natural(c, L, cadence)))); }

/** blend weights of the speed keys at speed v (piecewise linear, the last key holds beyond its speed) */
function weights(g: Gait, v: number): number[] {
  const k = g.keys, w = k.map(() => 0);
  if (v <= k[0].v) { w[0] = 1; return w; }
  for (let i = 1; i < k.length; i++) if (v <= k[i].v) { const t = (v - k[i - 1].v) / (k[i].v - k[i - 1].v), s = t * t * (3 - 2 * t); w[i - 1] = 1 - s; w[i] = s; return w; }
  w[k.length - 1] = 1; return w;
}

/** metres per gait cycle (two steps) at ground speed v: the phase advances 2 pi per this distance */
export function gaitCycle(form: FormId, v: number): number {
  const g = GAITS[form], w = weights(g, v);
  let C = 0;
  g.keys.forEach((k, i) => { if (w[i] > 0) { const c = CLIPS[k.clip]; C += w[i] * c.cycle * g.leg * stretch(c, g.leg, g.cadence, v); } });
  return C;
}

// ------------------------------------------------------------------ evaluation
export interface GaitPD {
  /** joint angles in degrees (PD convention) */
  rot: Record<string, V3>;
  /** hips offset (m): x side, y drop, z forward */
  hx: number; hy: number; hz: number;
  fL: V3; fR: V3; fpL: number; fpR: number;
  /** 0 standing still .. 1 fully in the locomotion cycle */
  move: number;
  /** stride stretch of the blend (1 = as captured) */
  stretch: number;
  /** the blended clips' mean joint angles (deg): styling adds the captured motion (rot - mean) to an authored pose */
  mean: Record<string, V3>;
}
const buf = new Float64Array(NC), ibuf = new Float64Array(NC), tmp = new Float64Array(NC), mbuf = new Float64Array(NC);
const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'];

/** the captured pose at ground speed v, gait phase ph (rad) and time t (s, drives the idle loop) */
export function gaitPose(form: FormId, v: number, ph: number, t: number): GaitPD {
  const g = GAITS[form], L = g.leg;
  buf.fill(0); ibuf.fill(0); mbuf.fill(0);
  // locomotion blend (skipped when standing)
  const mv = v <= 0.02 ? 0 : Math.min(1, v / g.idleOut);
  const wm = mv * mv * (3 - 2 * mv);
  let sAvg = 1;
  if (wm > 0) {
    const w = weights(g, v); sAvg = 0;
    const u = ph / (Math.PI * 2);
    g.keys.forEach((k, i) => {
      if (w[i] <= 0) return;
      const c = clip(k.clip), s = stretch(c, L, g.cadence, v);
      tmp.fill(0); sampleInto(c, u, 1, tmp);
      // the stride stretch scales the forward travel of the feet and pelvis; the foot lift grows a little with it
      tmp[CI.fLz] *= s; tmp[CI.fRz] *= s; tmp[CI.hz] *= s; tmp[CI.fLy] *= Math.sqrt(s); tmp[CI.fRy] *= Math.sqrt(s);
      for (let ch = 0; ch < NC; ch++) { buf[ch] += tmp[ch] * w[i]; mbuf[ch] += c.mean[ch] * w[i]; }
      sAvg += w[i] * s;
    });
  }
  if (wm < 1) {
    const c = clip(g.idle);
    sampleInto(c, t / c.dur, 1, ibuf);
    for (let ch = 0; ch < NC; ch++) { buf[ch] = buf[ch] * wm + ibuf[ch] * (1 - wm); mbuf[ch] = mbuf[ch] * wm + c.mean[ch] * (1 - wm); }
  }
  const rot: Record<string, V3> = {}, mean: Record<string, V3> = {};
  JN.forEach((j, i) => { rot[j] = [buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]]; mean[j] = [mbuf[i * 3], mbuf[i * 3 + 1], mbuf[i * 3 + 2]]; });
  const wx = g.walkX * wm + g.idleX * (1 - wm);
  return {
    rot, hx: buf[CI.hx] * L, hy: buf[CI.hy] * L, hz: buf[CI.hz] * L,
    fL: [wx + buf[CI.fLx] * L, buf[CI.fLy] * L, buf[CI.fLz] * L],
    fR: [-wx + buf[CI.fRx] * L, buf[CI.fRy] * L, buf[CI.fRz] * L],
    fpL: buf[CI.fpL], fpR: buf[CI.fpR], move: wm, stretch: sAvg, mean,
  };
}
