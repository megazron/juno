// Pose library. Every move has an anticipation pose (wind) and a strike pose (hit), authored in degrees on the rig's
// joints; the timeline holds the strike through the hit-stop so each hit reads as a clean picture. Legs use a small
// two-bone IK so feet stay on the floor unless a pose kicks with them. Pure functions: the probe runs them in node.
import { fk, capsules } from './fk.ts';
import { FORM_DEFS, perForm } from '../sim/formdefs.ts';
import { RIGS, legGeom } from './rigs.ts';
import type { JointName, V3, Rig } from './rigs.ts';
import { MOVES } from '../sim/moves.ts';
import { gaitPose } from './gait.ts';
import type { FormId, Move } from '../sim/moves.ts';

const D = Math.PI / 180;
/** a pose description: joint angles in degrees; _y hips drop (m); _p whole-body pitch about the feet (deg); fL/fR foot targets;
 *  _hx/_hz hips shift (m, side / forward; the captured weight shifts); _fpL/_fpR foot pitch on top of a flat IK foot (deg, + toes down) */
export type PD = Partial<Record<JointName, V3>> & { _y?: number; _p?: number; _ry?: number; _hx?: number; _hz?: number; _fpL?: number; _fpR?: number; fL?: V3; fR?: V3 };
export interface Pose {
  j: Record<JointName, V3>; y: number; p: number; ry: number; form?: FormId; ik?: { L?: V3; R?: V3 }; /** root lift (m); set by groundPose so a lying body rests on the floor */ lift?: number;
  /** hips shift (m) in root space, side and forward (the view adds it to the hips joint position, as fk.ts does) */ hx?: number; hz?: number;
  /** foot pitch offsets (rad) on top of the flat IK foot, kept through blends */ fp?: [number, number];
}
/** the numeric (non-joint) keys of a PD */
const NUM_KEYS = new Set(['_y', '_p', '_ry', '_hx', '_hz', '_fpL', '_fpR']);

const S = (s: number) => s; // readability marker for metres

// ------------------------------------------------------------------ stances
export const STANCE: Record<FormId, PD> = {
  // (step 3) a confident stance: chest open and turned, chin up, the Spindle hand raised and ready, the other loose and low
  human: { spine: [2, 0, 0], chest: [-2, 20, 0], neck: [0, 0, 0], head: [-7, -18, 0], armL: [-34, 0, 18], foreL: [-96, 0, 0], armR: [-10, 0, -14], foreR: [-38, 0, 0], _y: -0.025, fL: [0.13, 0, 0.13], fR: [-0.13, 0, -0.12] },
  brawn: { spine: [3, 0, 0], chest: [6, 0, 0], head: [-4, 0, 0], armL: [-28, 0, 14], foreL: [-55, 0, 0], armR: [-28, 0, -14], foreR: [-55, 0, 0], _y: -0.06, fL: [0.42, 0, 0.12], fR: [-0.42, 0, -0.12] },
  onetwo: { spine: [14, 0, 0], chest: [18, 10, 0], head: [-26, -10, 0], armL: [-58, 0, 6], foreL: [-118, 0, 0], armR: [-48, 0, -6], foreR: [-122, 0, 0], _y: -0.06, fL: [0.15, 0, 0.12], fR: [-0.16, 0, -0.14] },
  rush: { spine: [10, 0, 0], chest: [18, 0, 0], head: [-22, 0, 0], armL: [-22, 0, 14], foreL: [-70, 0, 0], armR: [-22, 0, -14], foreR: [-70, 0, 0], _y: -0.04, fL: [0.12, 0, 0.12], fR: [-0.12, 0, -0.12] },
  // (powers) the three forms that joined the sim: a braced gunner, a loose long-armed line-dancer, an upright courier
  uturn: { spine: [8, 0, 0], chest: [10, 0, 0], head: [-10, 0, 0], armL: [-40, 0, 18], foreL: [-80, 0, 0], armR: [-40, 0, -18], foreR: [-80, 0, 0], _y: -0.05, fL: [0.17, 0, 0.12], fR: [-0.17, 0, -0.12] },
  // (PINTSIZE) a marksman's ready: side-on, the lance held low across the body, chin up at the giants
  pintsize: { spine: [4, 0, 0], chest: [4, 24, 0], head: [-16, -22, 0], armR: [-36, 0, -8], foreR: [-78, 0, 0], armL: [-44, -20, 10], foreL: [-70, 0, 0], _y: -0.04, fL: [0.13, 0, 0.14], fR: [-0.13, 0, -0.12] },
  hangtime: { spine: [6, 0, 0], chest: [8, 10, 0], head: [-8, -10, 0], armL: [-30, 0, 22], foreL: [-60, 0, 0], armR: [-16, 0, -20], foreR: [-40, 0, 0], _y: -0.04, fL: [0.14, 0, 0.14], fR: [-0.13, 0, -0.12] },
  airmail: { spine: [2, 0, 0], chest: [0, 0, 0], head: [-4, 0, 0], armL: [-14, 0, 26], foreL: [-30, 0, 0], armR: [-14, 0, -26], foreR: [-30, 0, 0], _y: -0.02, fL: [0.12, 0, 0.08], fR: [-0.12, 0, -0.08] },
};

// mirror a pose description left to right
function mir(p: PD): PD {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === '_y' || k === '_p' || k === '_hz') { o[k] = v; continue; }
    if (k === '_ry' || k === '_hx') { o[k] = -(v as number); continue; }
    if (k === '_fpL' || k === '_fpR') { o[k === '_fpL' ? '_fpR' : '_fpL'] = v; continue; }
    const w = v as V3;
    if (k === 'fL' || k === 'fR') { o[k === 'fL' ? 'fR' : 'fL'] = [-w[0], w[1], w[2]]; continue; }
    const other = /L$/.test(k) ? k.slice(0, -1) + 'R' : /R$/.test(k) ? k.slice(0, -1) + 'L' : k;
    o[other] = [w[0], -w[1], -w[2]];
  }
  return o as PD;
}

// ------------------------------------------------------------------ move key poses
export interface MovePose { wind: PD; hit: PD; rec?: PD; flurry?: boolean; /** the strike starts this many frames before the active frame (a fall that lands on it) */ lead?: number }
const MP: Record<string, MovePose> = {};
const add = (id: string, wind: PD, hit: PD, rec?: PD) => { MP[id] = { wind, hit, rec }; };

// human Juno
add('h_L1', { thighR: [-55, 0, 0], shinR: [95, 0, 0], footR: [20, 0, 0], chest: [-4, 10, 0], armL: [-50, 0, 30], foreL: [-80, 0, 0], armR: [-20, 0, -30], foreR: [-90, 0, 0] },
  { thighR: [-86, 0, 0], shinR: [8, 0, 0], footR: [-10, 0, 0], chest: [-14, 6, 0], armL: [-55, 0, 35], foreL: [-75, 0, 0], armR: [-5, 0, -40], foreR: [-60, 0, 0], _y: -0.02 });
add('h_L2', { thighL: [-50, 0, 0], shinL: [100, 0, 0], footL: [20, 0, 0], chest: [-4, -12, 0], armL: [-20, 0, 30], foreL: [-90, 0, 0], armR: [-50, 0, -30], foreR: [-80, 0, 0] },
  { thighL: [-84, 0, 0], shinL: [6, 0, 0], footL: [-10, 0, 0], chest: [-13, -16, 0], armL: [-5, 0, 40], foreL: [-60, 0, 0], armR: [-55, 0, -35], foreR: [-75, 0, 0], _y: -0.02 });
add('h_L3', { _ry: 25, chest: [-6, 30, 0], thighR: [-35, 0, -15], shinR: [110, 0, 0], armL: [-40, 0, 40], foreL: [-60, 0, 0], armR: [-30, 0, -40], foreR: [-60, 0, 0] },
  { _ry: -45, chest: [-12, -30, 10], thighR: [-72, 0, -40], shinR: [12, 0, 0], footR: [-10, 0, 0], armL: [-20, 0, 60], foreL: [-30, 0, 0], armR: [-10, 0, -60], foreR: [-30, 0, 0], _y: -0.02 });
add('h_H', { chest: [18, 35, 0], armL: [-15, 0, 10], foreL: [-120, 0, 0], armR: [-50, 0, -14], foreR: [-110, 0, 0], _y: -0.08, fL: [0.12, 0, 0.18], fR: [-0.12, 0, -0.2] },
  { chest: [28, -12, 0], armL: [-62, 0, 34], foreL: [-110, 0, 0], armR: [-20, 0, -30], foreR: [-100, 0, 0], _y: -0.12, fL: [0.12, 0, 0.3], fR: [-0.12, 0, -0.24] });
add('h_S', { chest: [-8, 26, 0], armR: [-150, 0, -15], foreR: [-70, 0, 0], armL: [-40, 0, 30], foreL: [-90, 0, 0] },
  { chest: [10, -16, 0], armR: [-90, 0, -4], foreR: [-8, 0, 0], armL: [-20, 0, 30], foreL: [-90, 0, 0], _y: -0.04 },
  { chest: [-4, 6, 0], armR: [-55, 0, -12], foreR: [-110, 0, 0] });
add('h_AL1', { thighR: [-50, 0, 0], shinR: [100, 0, 0], thighL: [-30, 0, 0], shinL: [90, 0, 0], chest: [-6, 0, 0], armL: [-60, 0, 40], foreL: [-60, 0, 0], armR: [-60, 0, -40], foreR: [-60, 0, 0] },
  { thighR: [-82, 0, 0], shinR: [8, 0, 0], thighL: [-30, 0, 0], shinL: [100, 0, 0], chest: [-12, 0, 0], armL: [-40, 0, 50], foreL: [-50, 0, 0], armR: [-40, 0, -50], foreR: [-50, 0, 0] });

// BRAWNSTONE
add('b_L1', { chest: [5, 16, 0], armL: [-42, 0, 18], foreL: [-108, 0, 0] }, { chest: [10, -20, 0], armL: [-86, 0, 6], foreL: [-8, 0, 0], _y: -0.1, fL: [0.42, 0, 0.3] });
add('b_L2', mir(MP.b_L1.wind), mir(MP.b_L1.hit));
add('b_L3', { chest: [-12, 0, 0], armL: [-165, 0, 22], foreL: [-30, 0, 0], armR: [-165, 0, -22], foreR: [-30, 0, 0], _y: 0.0 },
  { chest: [26, 0, 0], armL: [-74, 0, -24], foreL: [-10, 0, 0], armR: [-74, 0, 24], foreR: [-10, 0, 0], _y: -0.22 });
add('b_LLH', { chest: [18, 0, 0], armL: [-50, 0, -4], foreL: [-22, 0, 0], armR: [-50, 0, 4], foreR: [-22, 0, 0], _y: -0.32, fL: [0.5, 0, 0.2], fR: [-0.5, 0, -0.2] },
  { chest: [-14, 0, 0], armL: [-150, 0, -12], foreL: [-20, 0, 0], armR: [-150, 0, 12], foreR: [-20, 0, 0], _y: 0.04 });
add('b_H', { chest: [0, -42, 0], armR: [-22, 0, -55], foreR: [-118, 0, 0], armL: [-40, 0, 20], foreL: [-80, 0, 0], _y: -0.12, fL: [0.42, 0, 0.25], fR: [-0.42, 0, -0.25] },
  { chest: [16, 34, 0], armR: [-90, 0, -4], foreR: [-5, 0, 0], armL: [-20, 0, 26], foreL: [-90, 0, 0], _y: -0.16, fL: [0.42, 0, 0.4] });
add('b_H2', MP.b_H.wind, { ...MP.b_H.hit, chest: [22, 40, 0], _y: -0.22 });
add('b_S', { chest: [14, 0, 0], armL: [-82, 0, 10], foreL: [-30, 0, 0], armR: [-82, 0, -10], foreR: [-30, 0, 0] },
  { chest: [-4, 0, 0], armL: [-52, 0, 20], foreL: [-100, 0, 0], armR: [-52, 0, -20], foreR: [-100, 0, 0], _y: -0.08 });
add('b_AL1', { chest: [-6, 0, 0], armL: [-150, 0, 22], foreL: [-30, 0, 0], armR: [-150, 0, -22], foreR: [-30, 0, 0], thighL: [-40, 0, 0], shinL: [70, 0, 0], thighR: [-30, 0, 0], shinR: [80, 0, 0] },
  { chest: [20, 0, 0], armL: [-80, 0, -24], foreL: [-10, 0, 0], armR: [-80, 0, 24], foreR: [-10, 0, 0], thighL: [-40, 0, 0], shinL: [70, 0, 0], thighR: [-30, 0, 0], shinR: [80, 0, 0] });
add('b_AL2', MP.b_AL1.wind, MP.b_AL1.hit);
add('b_AH', { chest: [-14, 0, 0], armL: [-168, 0, 26], foreL: [-30, 0, 0], armR: [-168, 0, -26], foreR: [-30, 0, 0], thighL: [-50, 0, 0], shinL: [90, 0, 0], thighR: [-50, 0, 0], shinR: [90, 0, 0] },
  { chest: [40, 0, 0], armL: [-62, 0, 30], foreL: [-20, 0, 0], armR: [-62, 0, -30], foreR: [-20, 0, 0], thighL: [10, 0, 0], shinL: [30, 0, 0], thighR: [10, 0, 0], shinR: [30, 0, 0] });
add('b_FIN', { chest: [-20, 0, 0], armL: [-160, 0, 22], foreL: [-20, 0, 0], armR: [-160, 0, -22], foreR: [-20, 0, 0], _y: -0.04 },
  { _p: 62, chest: [8, 0, 0], armL: [-168, 0, 10], foreL: [0, 0, 0], armR: [-168, 0, -10], foreR: [0, 0, 0], _y: 0 },
  { _p: 30, chest: [10, 0, 0], armL: [-120, 0, 14], foreL: [-30, 0, 0], armR: [-120, 0, -14], foreR: [-30, 0, 0], _y: -0.1 });
MP.b_FIN.lead = 6; // the building tips over for 6 f and lands on the active frame
add('b_SUP', { chest: [-10, 0, 0], armL: [-172, 0, 6], foreL: [-62, 0, 0], armR: [-172, 0, -6], foreR: [-62, 0, 0], _y: 0.05 },
  { chest: [36, 0, 0], armL: [-82, 0, 12], foreL: [-10, 0, 0], armR: [-82, 0, -12], foreR: [-10, 0, 0], _y: -0.34 });
add('b_HAND', { armL: [-58, 0, 12], foreL: [-100, 0, 0], chest: [4, 12, 0] }, { armL: [-86, 0, 4], foreL: [-6, 0, 0], chest: [8, -14, 0], _y: -0.06 });
add('b_ENT', { chest: [-10, 0, 0], armL: [-158, 0, 20], foreL: [-30, 0, 0], armR: [-158, 0, -20], foreR: [-30, 0, 0], _y: 0.05 },
  { chest: [28, 0, 0], armL: [-72, 0, 18], foreL: [-20, 0, 0], armR: [-72, 0, -18], foreR: [-20, 0, 0], _y: -0.26 });
add('b_ENTA', MP.b_AL1.wind, MP.b_AL1.hit);

// 1-2
add('o_L1', { armL: [-50, 0, 6], foreL: [-128, 0, 0], chest: [18, 12, 0] }, { armL: [-88, 0, 2], foreL: [-10, 0, 0], chest: [22, -16, 0], _y: -0.07, fL: [0.15, 0, 0.2] });
add('o_L2', mir(MP.o_L1.wind), mir(MP.o_L1.hit));
add('o_L3', { armR: [-30, 0, -20], foreR: [-130, 0, 0], chest: [14, -30, 0], _y: -0.08 }, { armR: [-92, 0, -2], foreR: [-5, 0, 0], chest: [26, 26, 0], _y: -0.1, fL: [0.15, 0, 0.26] });
add('o_LLH', { armL: [-22, 0, 10], foreL: [-128, 0, 0], chest: [32, 10, 0], _y: -0.18, fL: [0.17, 0, 0.18], fR: [-0.17, 0, -0.18] },
  { armL: [-160, 0, 5], foreL: [-15, 0, 0], chest: [-10, -10, 0], _y: 0.04 });
add('o_H1', { armL: [-26, 0, 24], foreL: [-134, 0, 0], chest: [16, 34, 0], _y: -0.08 }, { armL: [-90, 0, 2], foreL: [-5, 0, 0], chest: [24, -28, 0], _y: -0.1 });
add('o_H2', mir(MP.o_H1.wind), mir(MP.o_H1.hit));
add('o_H3', { ...MP.o_H1.wind, chest: [12, 44, 0], _y: -0.14 }, { ...MP.o_H1.hit, chest: [30, -34, 0], _y: -0.16, fL: [0.15, 0, 0.3] });
add('o_S', { armL: [-78, 0, -18], foreL: [-112, 0, 0], armR: [-78, 0, 18], foreR: [-112, 0, 0], chest: [24, 0, 0], head: [-10, 0, 0], _y: -0.12 },
  { armL: [-78, 0, -18], foreL: [-112, 0, 0], armR: [-78, 0, 18], foreR: [-112, 0, 0], chest: [26, 0, 0], head: [-10, 0, 0], _y: -0.14 });
const tuck: PD = { thighL: [-50, 0, 0], shinL: [90, 0, 0], thighR: [-40, 0, 0], shinR: [100, 0, 0] };
add('o_AL1', { ...MP.o_L1.wind, ...tuck }, { ...MP.o_L1.hit, ...tuck });
add('o_AL2', { ...MP.o_L2.wind, ...tuck }, { ...MP.o_L2.hit, ...tuck });
add('o_AL3', { ...MP.o_L1.wind, ...tuck }, { ...MP.o_L1.hit, ...tuck });
add('o_AH', { armL: [-165, 0, 14], foreL: [-40, 0, 0], armR: [-165, 0, -14], foreR: [-40, 0, 0], chest: [-6, 0, 0], ...tuck },
  { armL: [-62, 0, 10], foreL: [-10, 0, 0], armR: [-62, 0, -10], foreR: [-10, 0, 0], chest: [38, 0, 0], thighL: [-20, 0, 0], shinL: [40, 0, 0], thighR: [-20, 0, 0], shinR: [40, 0, 0] });
add('o_FIN', { armR: [-12, 0, -30], foreR: [-138, 0, 0], chest: [10, -48, 0], _y: -0.16, fL: [0.17, 0, 0.2], fR: [-0.17, 0, -0.22] },
  { armR: [-94, 0, 0], foreR: [-2, 0, 0], chest: [24, 40, 0], _y: -0.2, fL: [0.17, 0, 0.32] });
MP.o_SUP = { wind: MP.o_L1.wind, hit: MP.o_L1.hit, flurry: true };
add('o_HAND', MP.o_L1.wind, MP.o_L1.hit);
add('o_ENT', MP.o_L3.wind, MP.o_L3.hit);
add('o_ENTA', { ...MP.o_L3.wind, ...tuck }, { ...MP.o_L3.hit, ...tuck });

// RUSH HOUR
add('r_L1', { armL: [-42, 0, 10], foreL: [-110, 0, 0], chest: [20, 14, 0] }, { armL: [-90, 0, 3], foreL: [-5, 0, 0], chest: [24, -18, 0], _y: -0.06, fL: [0.12, 0, 0.24] });
add('r_L2', mir(MP.r_L1.wind), mir(MP.r_L1.hit));
add('r_L3', MP.r_L1.wind, MP.r_L1.hit);
add('r_L4', MP.r_L2.wind, MP.r_L2.hit);
add('r_L5', { armR: [-30, 0, -20], foreR: [-120, 0, 0], chest: [24, -34, 0], _y: -0.12 }, { armR: [-94, 0, 0], foreR: [0, 0, 0], chest: [34, 30, 0], _y: -0.16, fL: [0.12, 0, 0.36], fR: [-0.12, 0, -0.3] });
add('r_LLH', { armL: [-22, 0, 10], foreL: [-126, 0, 0], chest: [32, 10, 0], _y: -0.2, fL: [0.14, 0, 0.18], fR: [-0.14, 0, -0.2] }, { armL: [-162, 0, 5], foreL: [-12, 0, 0], chest: [-10, -10, 0], _y: 0.04 });
add('r_H', { armL: [-168, 0, 18], foreL: [-40, 0, 0], armR: [-168, 0, -18], foreR: [-40, 0, 0], chest: [-10, 0, 0], _y: 0.04 },
  { armL: [-58, 0, 16], foreL: [-12, 0, 0], armR: [-58, 0, -16], foreR: [-12, 0, 0], chest: [44, 0, 0], head: [-20, 0, 0], _y: -0.42, fL: [0.18, 0, 0.2], fR: [-0.18, 0, -0.22] });
add('r_S', { chest: [36, 0, 0], spine: [14, 0, 0], armL: [16, 0, 28], foreL: [-30, 0, 0], armR: [16, 0, -28], foreR: [-30, 0, 0], _y: -0.34, fL: [0.16, 0, 0.2], fR: [-0.16, 0, -0.26] },
  { chest: [46, 0, 0], spine: [18, 0, 0], head: [-30, 0, 0], armL: [24, 0, 30], foreL: [-24, 0, 0], armR: [24, 0, -30], foreR: [-24, 0, 0], _y: -0.44, fL: [0.18, 0, 0.26], fR: [-0.18, 0, -0.3] });
const rtuck: PD = { thighL: [-55, 0, 0], shinL: [95, 0, 0], thighR: [-35, 0, 0], shinR: [105, 0, 0] };
add('r_AL1', { ...MP.r_L1.wind, ...rtuck }, { ...MP.r_L1.hit, ...rtuck });
add('r_AL2', { ...MP.r_L2.wind, ...rtuck }, { ...MP.r_L2.hit, ...rtuck });
add('r_AL3', { ...MP.r_L1.wind, ...rtuck }, { ...MP.r_L1.hit, ...rtuck });
add('r_AH', { chest: [-6, 0, 0], thighL: [-70, 0, 0], shinL: [110, 0, 0], thighR: [-70, 0, 0], shinR: [110, 0, 0], armL: [-60, 0, 40], foreL: [-60, 0, 0], armR: [-60, 0, -40], foreR: [-60, 0, 0] },
  { chest: [-24, 0, 0], thighL: [-38, 0, 0], shinL: [8, 0, 0], thighR: [-30, 0, 0], shinR: [8, 0, 0], armL: [-20, 0, 50], foreL: [-40, 0, 0], armR: [-20, 0, -50], foreR: [-40, 0, 0] });
add('r_FIN', { armL: [-60, 0, 70], foreL: [-40, 0, 0], armR: [-60, 0, -70], foreR: [-40, 0, 0], chest: [6, 0, 0], _y: -0.1 },
  { armL: [-84, 0, -22], foreL: [-62, 0, 0], armR: [-84, 0, 22], foreR: [-62, 0, 0], chest: [22, 0, 0], _y: -0.14, fL: [0.13, 0, 0.26] });
add('r_SUP', { chest: [30, 0, 0], armL: [20, 0, 30], foreL: [-40, 0, 0], armR: [20, 0, -30], foreR: [-40, 0, 0], _y: -0.2 },
  { chest: [10, 0, 0], armL: [-40, 0, 60], foreL: [-20, 0, 0], armR: [-40, 0, -60], foreR: [-20, 0, 0], _y: -0.3, fL: [0.3, 0, 0], fR: [-0.3, 0, 0] });
add('r_HAND', MP.r_L1.wind, MP.r_L1.hit);
add('r_ENT', MP.r_L5.wind, MP.r_L5.hit);
add('r_ENTA', { ...MP.r_L5.wind, ...rtuck }, { ...MP.r_L5.hit, ...rtuck });

// ------------------------------------------------------------------ (powers) the new powers and the three new forms
const jabL: MovePose = { wind: { chest: [6, 14, 0], armL: [-50, 0, 12], foreL: [-110, 0, 0] }, hit: { chest: [10, -18, 0], armL: [-88, 0, 4], foreL: [-6, 0, 0], _y: -0.04 } };
const jabR: MovePose = { wind: mir(jabL.wind), hit: mir(jabL.hit) };
const gtuck: PD = { thighL: [-50, 0, 0], shinL: [90, 0, 0], thighR: [-38, 0, 0], shinR: [100, 0, 0] };
const airOf = (m: MovePose): [PD, PD] => [{ ...m.wind, ...gtuck }, { ...m.hit, ...gtuck }];
// human Juno's Spindle tricks
add('h_P2', { chest: [4, 18, 0], armL: [-70, 0, 0], foreL: [-70, 0, 0] }, { chest: [8, 24, 0], armL: [-92, 0, -4], foreL: [-30, 0, 0], armR: [-30, 0, -20], foreR: [-70, 0, 0], _y: -0.06 });
add('h_P3', { chest: [-6, 30, 0], armR: [-120, 0, -30], foreR: [-50, 0, 0] }, { chest: [30, -10, 0], armR: [-60, 0, -12], foreR: [-8, 0, 0], _y: -0.2, fL: [0.13, 0, 0.26], fR: [-0.13, 0, -0.2] });
add('h_P4', { chest: [-8, 34, 0], armR: [-150, 0, -30], foreR: [-80, 0, 0], armL: [-40, 0, 30], foreL: [-90, 0, 0] }, { chest: [12, -24, 0], armR: [-84, 0, -8], foreR: [-4, 0, 0], armL: [-20, 0, 30], foreL: [-90, 0, 0], _y: -0.05 });
add('h_SUP', { chest: [-10, 0, 0], armL: [-150, 0, 40], foreL: [-30, 0, 0], armR: [-150, 0, -40], foreR: [-30, 0, 0], _y: -0.02 },
  { chest: [26, 0, 0], armL: [-60, 0, 30], foreL: [-90, 0, 0], armR: [-60, 0, -30], foreR: [-90, 0, 0], _y: -0.16 });
// BRAWNSTONE
add('b_S', { chest: [-12, 0, 0], armL: [-165, 0, 22], foreL: [-30, 0, 0], armR: [-165, 0, -22], foreR: [-30, 0, 0], _y: 0.0 },
  { chest: [36, 0, 0], armL: [-82, 0, 12], foreL: [-10, 0, 0], armR: [-82, 0, -12], foreR: [-10, 0, 0], _y: -0.34 });
add('b_LLP', MP.b_S.wind, MP.b_S.hit);
add('b_P2', { chest: [30, 0, 0], armL: [-62, 0, 8], foreL: [-30, 0, 0], armR: [-62, 0, -8], foreR: [-30, 0, 0], _y: -0.36 },
  { chest: [-8, 0, 0], armL: [-160, 0, 10], foreL: [-30, 0, 0], armR: [-160, 0, -10], foreR: [-30, 0, 0], _y: 0.02 });
add('b_P3', { chest: [10, 0, 0], armL: [-66, 0, -8], foreL: [-108, 0, 0], armR: [-66, 0, 8], foreR: [-108, 0, 0], _y: -0.12, fL: [0.48, 0, 0.18], fR: [-0.48, 0, -0.18] },
  { chest: [14, 0, 0], head: [-6, 0, 0], armL: [-70, 0, -6], foreL: [-104, 0, 0], armR: [-70, 0, 6], foreR: [-104, 0, 0], _y: -0.24, fL: [0.56, 0, 0.22], fR: [-0.56, 0, -0.22] });
add('b_P4', { chest: [18, -26, 0], armL: [-40, 0, 14], foreL: [-80, 0, 0], armR: [-30, 0, -20], foreR: [-70, 0, 0], _y: -0.16, fL: [0.42, 0, 0.3], fR: [-0.42, 0, -0.3] },
  { chest: [30, -34, 0], armL: [-56, 0, 10], foreL: [-90, 0, 0], armR: [-20, 0, -30], foreR: [-60, 0, 0], _y: -0.2, fL: [0.42, 0, 0.36], fR: [-0.42, 0, -0.3] });
// 1-2
add('o_CTR', MP.o_L3.wind, MP.o_L3.hit);
add('o_P2', MP.o_L1.wind, MP.o_L1.hit);
add('o_P3', { armL: [-60, 0, 50], foreL: [-30, 0, 0], armR: [-60, 0, -50], foreR: [-30, 0, 0], chest: [-6, 0, 0] },
  { armL: [-84, 0, -22], foreL: [-12, 0, 0], armR: [-84, 0, 22], foreR: [-12, 0, 0], chest: [24, 0, 0], _y: -0.12 });
MP.o_P4 = { wind: MP.o_L1.wind, hit: MP.o_L1.hit, flurry: true };
// RUSH HOUR
add('r_P2', MP.r_S.wind, MP.r_S.hit);
add('r_P3', { chest: [4, 0, 0], head: [-30, 0, 0], armL: [-30, 0, 30], foreL: [-90, 0, 0], armR: [-30, 0, -30], foreR: [-90, 0, 0] },
  { chest: [-10, 0, 0], head: [-36, 0, 0], armL: [-60, 0, 46], foreL: [-60, 0, 0], armR: [-60, 0, -46], foreR: [-60, 0, 0], _y: -0.08 });
add('r_P4', { chest: [20, 0, 0], armL: [-40, 0, 20], foreL: [-110, 0, 0], armR: [-40, 0, -20], foreR: [-110, 0, 0], _y: -0.1 },
  { chest: [26, 0, 0], armL: [-20, 0, 40], foreL: [-30, 0, 0], armR: [-20, 0, -40], foreR: [-30, 0, 0], _y: -0.16 });
// U-TURN: its blasts come from the boiler, so it turns its back to fire (the U-turn), head looking back over the shoulder
const back = (pd: PD, ry = 180): PD => ({ _ry: ry, head: [8, 0, 0], ...pd });
add('u_L1', jabL.wind, jabL.hit); add('u_L2', jabR.wind, jabR.hit);
add('u_L3', back({ chest: [8, 0, 0], _y: -0.08 }, 90), back({ chest: [-12, 0, 0], armL: [-34, 0, 34], foreL: [-60, 0, 0], armR: [-34, 0, -34], foreR: [-60, 0, 0], _y: -0.14 }));
add('u_LLH', back({ chest: [24, 0, 0], _y: -0.26 }, 150), back({ chest: [-20, 0, 0], armL: [-50, 0, 40], foreL: [-40, 0, 0], armR: [-50, 0, -40], foreR: [-40, 0, 0], _y: -0.06 }));
add('u_H', back({ chest: [16, 0, 0], armL: [-40, 0, 30], foreL: [-70, 0, 0], armR: [-40, 0, -30], foreR: [-70, 0, 0], _y: -0.16 }, 120),
  back({ chest: [-24, 0, 0], armL: [-22, 0, 42], foreL: [-30, 0, 0], armR: [-22, 0, -42], foreR: [-30, 0, 0], _y: -0.22, fL: [0.22, 0, -0.18], fR: [-0.22, 0, 0.24] }));
{ const [w, h] = airOf(jabL); add('u_AL1', w, h); const [w2, h2] = airOf(jabR); add('u_AL2', w2, h2); }
add('u_AH', { chest: [-10, 0, 0], armL: [-130, 0, 30], foreL: [-40, 0, 0], armR: [-130, 0, -30], foreR: [-40, 0, 0], ...gtuck }, { chest: [34, 0, 0], armL: [-40, 0, 40], foreL: [-20, 0, 0], armR: [-40, 0, -40], foreR: [-20, 0, 0], ...gtuck });
add('u_FIN', back({ chest: [20, 0, 0], _y: -0.24 }, 150), back({ chest: [-30, 0, 0], armL: [-90, 0, 56], foreL: [-10, 0, 0], armR: [-90, 0, -56], foreR: [-10, 0, 0], _y: -0.2 }));
add('u_SUP', { chest: [20, 0, 0], _y: -0.2, armL: [-60, 0, 60], foreL: [-30, 0, 0], armR: [-60, 0, -60], foreR: [-30, 0, 0] }, { chest: [-14, 0, 0], armL: [-88, 0, 70], foreL: [-6, 0, 0], armR: [-88, 0, -70], foreR: [-6, 0, 0], _y: -0.1 });
add('u_HAND', jabL.wind, jabL.hit); add('u_ENT', MP.u_L3.wind, MP.u_L3.hit);
{ const [w, h] = airOf(jabL); add('u_ENTA', w, h); }
add('u_S', back({ chest: [12, 0, 0], armL: [-50, 0, 40], foreL: [-60, 0, 0], armR: [-50, 0, -40], foreR: [-60, 0, 0], _y: -0.1 }, 150),
  back({ chest: [-18, 0, 0], head: [16, 0, 0], armL: [-40, 0, 48], foreL: [-30, 0, 0], armR: [-40, 0, -48], foreR: [-30, 0, 0], _y: -0.2, fL: [0.2, 0, -0.16], fR: [-0.2, 0, 0.24] }));
add('u_SC', MP.u_S.wind, { ...MP.u_S.hit, chest: [-26, 0, 0], _y: -0.26 });
add('u_P2', { chest: [-10, 24, 0], armR: [-160, 0, -20], foreR: [-60, 0, 0] }, { chest: [12, -20, 0], armR: [-116, 0, -10], foreR: [-10, 0, 0], _y: -0.04 });
add('u_P3', { chest: [24, 0, 0], armL: [-10, 0, 30], foreL: [-60, 0, 0], armR: [-10, 0, -30], foreR: [-60, 0, 0], _y: -0.16 },
  { chest: [36, 0, 0], spine: [12, 0, 0], head: [-28, 0, 0], armL: [30, 0, 30], foreL: [-30, 0, 0], armR: [30, 0, -30], foreR: [-30, 0, 0], _y: -0.2, fL: [0.16, 0, 0.2], fR: [-0.16, 0, -0.26] });
add('u_P4', { chest: [6, 0, 0], armL: [-60, 0, 10], foreL: [-100, 0, 0], armR: [-60, 0, -10], foreR: [-100, 0, 0] }, { chest: [10, 0, 0], armL: [-72, 0, 6], foreL: [-90, 0, 0], armR: [-48, 0, -16], foreR: [-110, 0, 0] });
// HANGTIME: whips and lines from the wrist glands
add('g_L1', { chest: [0, 30, 0], armR: [-120, 0, -46], foreR: [-80, 0, 0] }, { chest: [8, -26, 0], armR: [-84, 0, -10], foreR: [-6, 0, 0], _y: -0.04 });
add('g_L2', mir(MP.g_L1.wind), mir(MP.g_L1.hit));
add('g_L3', { chest: [-8, 0, 0], armL: [-150, 0, 30], foreL: [-60, 0, 0], armR: [-150, 0, -30], foreR: [-60, 0, 0] }, { chest: [16, 0, 0], armL: [-90, 0, 10], foreL: [-4, 0, 0], armR: [-90, 0, -10], foreR: [-4, 0, 0], _y: -0.08 });
add('g_LLH', MP.g_L1.wind, MP.g_L1.hit, { chest: [-14, -20, 0], armR: [-40, 0, -24], foreR: [-110, 0, 0], _y: -0.06 });
add('g_H', { chest: [0, 46, 0], armR: [-90, 0, -76], foreR: [-20, 0, 0] }, { chest: [6, -46, 0], armR: [-90, 0, -50], foreR: [-8, 0, 0], _y: -0.08 });
{ const [w, h] = airOf({ wind: MP.g_L1.wind, hit: MP.g_L1.hit }); add('g_AL1', w, h); const [w2, h2] = airOf({ wind: MP.g_L2.wind, hit: MP.g_L2.hit }); add('g_AL2', w2, h2); }
add('g_AH', { chest: [-10, 0, 0], thighR: [-40, 0, 0], shinR: [110, 0, 0], thighL: [-30, 0, 0], shinL: [90, 0, 0], armL: [-60, 0, 40], foreL: [-60, 0, 0], armR: [-60, 0, -40], foreR: [-60, 0, 0] },
  { chest: [-16, 0, 0], thighR: [-92, 0, 0], shinR: [8, 0, 0], footR: [-10, 0, 0], thighL: [-30, 0, 0], shinL: [100, 0, 0], armL: [-40, 0, 50], foreL: [-50, 0, 0], armR: [-40, 0, -50], foreR: [-50, 0, 0] });
add('g_FIN', { chest: [-6, 40, 0], armL: [-130, 0, 40], foreL: [-60, 0, 0], armR: [-130, 0, -40], foreR: [-60, 0, 0] }, { chest: [20, -40, 0], armL: [-86, 0, 6], foreL: [-8, 0, 0], armR: [-86, 0, -6], foreR: [-8, 0, 0], _y: -0.1 });
add('g_SUP', { chest: [-10, 0, 0], armL: [-150, 0, 40], foreL: [-30, 0, 0], armR: [-150, 0, -40], foreR: [-30, 0, 0] }, { chest: [22, 0, 0], armL: [-70, 0, 20], foreL: [-100, 0, 0], armR: [-70, 0, -20], foreR: [-100, 0, 0], _y: -0.14 });
add('g_HAND', MP.g_L1.wind, MP.g_L1.hit); add('g_ENT', { ...MP.g_L3.wind, armL: [-110, 0, 30], armR: [-110, 0, -30] }, MP.g_L3.hit);
{ const [w, h] = airOf({ wind: MP.g_L1.wind, hit: MP.g_L1.hit }); add('g_ENTA', w, h); }
add('g_S', { chest: [0, 10, 0], armR: [-60, 0, -12], foreR: [-60, 0, 0] }, { chest: [4, -10, 0], armR: [-92, 0, -4], foreR: [-2, 0, 0], _y: -0.03 });
add('g_P2', { chest: [-6, 0, 0], armL: [-60, 0, 30], foreL: [-80, 0, 0], armR: [-60, 0, -30], foreR: [-80, 0, 0] }, { chest: [6, 0, 0], armL: [-90, 0, 40], foreL: [-2, 0, 0], armR: [-90, 0, -40], foreR: [-2, 0, 0], _y: -0.05 });
add('g_P3', { chest: [16, 20, 0], armR: [-20, 0, -20], foreR: [-30, 0, 0], _y: -0.12 }, { chest: [-6, -10, 0], armR: [-120, 0, -10], foreR: [-20, 0, 0] });
add('g_P4', { chest: [16, 0, 0], armL: [-40, 0, 30], foreL: [-110, 0, 0], armR: [-40, 0, -30], foreR: [-110, 0, 0], _y: -0.12 }, { chest: [-10, 0, 0], armL: [-80, 0, 60], foreL: [-110, 0, 0], armR: [-80, 0, -60], foreR: [-110, 0, 0], _y: -0.06 });
// AIRMAIL: the sail-mantle opens when the arms spread
add('a_L1', { chest: [0, 40, 0], armR: [-60, 0, -80], foreR: [-10, 0, 0] }, { chest: [4, -40, 0], armR: [-84, 0, -30], foreR: [-10, 0, 0], _y: -0.04 });
add('a_L2', mir(MP.a_L1.wind), mir(MP.a_L1.hit));
add('a_L3', { chest: [0, -30, 0], armL: [-60, 0, 70], foreL: [-10, 0, 0], armR: [-60, 0, -70], foreR: [-10, 0, 0] }, { _ry: 70, chest: [6, 30, 0], armL: [-84, 0, 76], foreL: [-6, 0, 0], armR: [-84, 0, -76], foreR: [-6, 0, 0], _y: -0.06 });
add('a_LH', { chest: [20, 0, 0], armL: [-40, 0, 30], foreL: [-30, 0, 0], armR: [-40, 0, -30], foreR: [-30, 0, 0], _y: -0.2 }, { chest: [-16, 0, 0], armL: [-168, 0, 22], foreL: [-12, 0, 0], armR: [-168, 0, -22], foreR: [-12, 0, 0], _y: 0.02 });
add('a_H', { chest: [10, 0, 0], armL: [-20, 0, 60], foreL: [-20, 0, 0], armR: [-20, 0, -60], foreR: [-20, 0, 0], _y: -0.14 }, { chest: [40, 0, 0], spine: [10, 0, 0], head: [-30, 0, 0], armL: [16, 0, 40], foreL: [-20, 0, 0], armR: [16, 0, -40], foreR: [-20, 0, 0], _y: -0.22, fL: [0.13, 0, 0.24], fR: [-0.13, 0, -0.26] });
{ const [w, h] = airOf({ wind: MP.a_L1.wind, hit: MP.a_L1.hit }); add('a_AL1', w, h); const [w2, h2] = airOf({ wind: MP.a_L2.wind, hit: MP.a_L2.hit }); add('a_AL2', w2, h2); add('a_AL3', w, h); }
add('a_AH', { chest: [-12, 0, 0], armL: [-150, 0, 30], foreL: [-30, 0, 0], armR: [-150, 0, -30], foreR: [-30, 0, 0], ...gtuck }, { chest: [34, 0, 0], armL: [-40, 0, 40], foreL: [-10, 0, 0], armR: [-40, 0, -40], foreR: [-10, 0, 0], ...gtuck });
add('a_FIN', { chest: [-10, 0, 0], armL: [-60, 0, 70], foreL: [-30, 0, 0], armR: [-60, 0, -70], foreR: [-30, 0, 0] }, { chest: [18, 0, 0], armL: [-88, 0, 8], foreL: [-4, 0, 0], armR: [-88, 0, -8], foreR: [-4, 0, 0], _y: -0.08 });
add('a_SUP', { chest: [-6, 0, 0], armL: [-120, 0, 60], foreL: [-20, 0, 0], armR: [-120, 0, -60], foreR: [-20, 0, 0] }, { chest: [-14, 0, 0], armL: [-150, 0, 50], foreL: [-10, 0, 0], armR: [-150, 0, -50], foreR: [-10, 0, 0] });
add('a_HAND', MP.a_L1.wind, MP.a_L1.hit); add('a_ENT', MP.a_L3.wind, MP.a_L3.hit);
{ const [w, h] = airOf({ wind: MP.a_L1.wind, hit: MP.a_L1.hit }); add('a_ENTA', w, h); }
add('a_S', { chest: [-10, 0, 0], armL: [-60, 0, 40], foreL: [-90, 0, 0], armR: [-60, 0, -40], foreR: [-90, 0, 0] }, { chest: [12, 0, 0], armL: [-88, 0, 10], foreL: [-4, 0, 0], armR: [-88, 0, -10], foreR: [-4, 0, 0], _y: -0.05 });
add('a_P2', { chest: [-14, 0, 0], armL: [-150, 0, 40], foreL: [-20, 0, 0], armR: [-150, 0, -40], foreR: [-20, 0, 0], ...gtuck }, { chest: [50, 0, 0], spine: [10, 0, 0], head: [-40, 0, 0], armL: [14, 0, 22], foreL: [-10, 0, 0], armR: [14, 0, -22], foreR: [-10, 0, 0], thighL: [10, 0, 4], shinL: [10, 0, 0], thighR: [10, 0, -4], shinR: [10, 0, 0] });
add('a_P3', { chest: [10, 0, 0], armL: [-60, 0, 40], foreL: [-40, 0, 0], armR: [-60, 0, -40], foreR: [-40, 0, 0] }, { chest: [22, 0, 0], armL: [-80, 0, -6], foreL: [-30, 0, 0], armR: [-80, 0, 6], foreR: [-30, 0, 0], _y: -0.06 });
add('a_P4', { chest: [16, 0, 0], armL: [-30, 0, 30], foreL: [-30, 0, 0], armR: [-30, 0, -30], foreR: [-30, 0, 0], _y: -0.14 }, { chest: [-14, 0, 0], armL: [-160, 0, 30], foreL: [-10, 0, 0], armR: [-160, 0, -30], foreR: [-10, 0, 0], _y: 0.02 });

export const MOVE_POSES = MP;

// ---------------- PINTSIZE: kicks at ankle height (Juno's kicks, it is built like a small person), every shot a marksman's
// aim down the lance, the orb work with both arms up
add('p_L1', MP.h_L1.wind, MP.h_L1.hit); add('p_L2', MP.h_L2.wind, MP.h_L2.hit); add('p_L3', MP.h_L3.wind, MP.h_L3.hit);
add('p_LH', { chest: [22, 0, 0], armL: [-30, 0, 30], foreL: [-60, 0, 0], armR: [-30, 0, -30], foreR: [-60, 0, 0], _y: -0.2 }, { chest: [-14, 0, 0], head: [-20, 0, 0], armL: [-165, 0, 24], foreL: [-10, 0, 0], armR: [-165, 0, -24], foreR: [-10, 0, 0], _y: 0.03 });
add('p_H', { chest: [4, 34, 0], head: [0, -30, 0], armR: [-70, 0, -10], foreR: [-70, 0, 0], armL: [-60, -30, 10], foreL: [-80, 0, 0], _y: -0.05 }, { chest: [8, 44, 0], head: [2, -40, 0], armR: [-86, 0, -4], foreR: [-8, 0, 0], armL: [-78, -40, 6], foreL: [-44, 0, 0], _y: -0.08, fL: [0.12, 0, 0.2], fR: [-0.14, 0, -0.18] });
{ const [w, h] = airOf({ wind: MP.h_L1.wind, hit: MP.h_L1.hit }); add('p_AL1', w, h); add('p_ENTA', w, h); }
add('p_AH', { chest: [10, 0, 0], armR: [-40, 0, -20], foreR: [-90, 0, 0], armL: [-40, 0, 20], foreL: [-90, 0, 0], ...gtuck }, { chest: [40, 0, 0], head: [30, 0, 0], armR: [-20, 0, -8], foreR: [-10, 0, 0], armL: [-20, 0, 8], foreL: [-10, 0, 0], ...gtuck });
add('p_FIN', { chest: [-12, 0, 0], head: [-24, 0, 0], armL: [-170, 0, 20], foreL: [-8, 0, 0], armR: [-170, 0, -20], foreR: [-8, 0, 0], _y: 0.02 }, { chest: [30, 0, 0], head: [10, 0, 0], armL: [-40, 0, 16], foreL: [-10, 0, 0], armR: [-40, 0, -16], foreR: [-10, 0, 0], _y: -0.22 });
add('p_E2', MP.p_FIN.wind, MP.p_FIN.hit);
add('p_SUP', { chest: [24, 0, 0], armL: [-40, 0, 30], foreL: [-80, 0, 0], armR: [-40, 0, -30], foreR: [-80, 0, 0], _y: -0.26 }, { chest: [-18, 0, 0], head: [-30, 0, 0], armL: [-172, 0, 34], foreL: [-6, 0, 0], armR: [-172, 0, -34], foreR: [-6, 0, 0], _y: 0.04 });
add('p_HAND', MP.h_L1.wind, MP.h_L1.hit); add('p_ENT', MP.p_LH.wind, MP.p_LH.hit);
add('p_S', { chest: [4, 34, 0], head: [0, -30, 0], armR: [-70, 0, -10], foreR: [-70, 0, 0], armL: [-60, -30, 10], foreL: [-80, 0, 0], _y: -0.05 }, { ...{ chest: [8, 44, 0], head: [2, -40, 0], armR: [-86, 0, -4], foreR: [-8, 0, 0], armL: [-78, -40, 6], foreL: [-44, 0, 0], _y: -0.08, fL: [0.12, 0, 0.2], fR: [-0.14, 0, -0.18] }, _y: -0.16 });
add('p_SC', MP.p_S.hit, { ...MP.p_S.hit, chest: [-6, 44, 0], _y: -0.2 });
add('p_P2', { chest: [0, 0, 0], armL: [-112, 0, 46], foreL: [-44, 0, 0], armR: [-112, 0, -46], foreR: [-44, 0, 0] }, { chest: [-8, 0, 0], head: [-18, 0, 0], armL: [-150, 0, 50], foreL: [-30, 0, 0], armR: [-150, 0, -50], foreR: [-30, 0, 0], _y: -0.03 }, { armL: [-96, 0, 36], foreL: [-50, 0, 0], armR: [-96, 0, -30], foreR: [-56, 0, 0] });
add('p_P3', { chest: [16, 30, 0], armR: [-30, 0, -40], foreR: [-100, 0, 0], _y: -0.1 }, { chest: [6, -40, 0], armR: [-84, 0, -60], foreR: [-8, 0, 0], armL: [-30, 0, 40], foreL: [-40, 0, 0], _y: -0.06 });
add('p_P4', { chest: [26, 0, 0], armL: [-20, 0, 20], foreL: [-80, 0, 0], armR: [-20, 0, -20], foreR: [-80, 0, 0], _y: -0.28 }, { chest: [30, 0, 0], head: [-20, 0, 0], armL: [-100, 0, 30], foreL: [-70, 0, 0], armR: [-100, 0, -30], foreR: [-70, 0, 0], thighL: [-70, 0, 14], shinL: [100, 0, 0], thighR: [-70, 0, -14], shinR: [100, 0, 0], _y: -0.1 });
add('p_K', MP.p_P4.hit, { ...MP.p_P4.hit, chest: [10, 40, 0], armR: [-86, 0, -4], foreR: [-8, 0, 0] });

// ------------------------------------------------------------------ state poses
const GUARD: Record<FormId, PD> = {
  human: { chest: [12, 0, 0], head: [6, 0, 0], armL: [-72, 0, -16], foreL: [-118, 0, 0], armR: [-72, 0, 16], foreR: [-118, 0, 0], _y: -0.07 },
  brawn: { chest: [10, 0, 0], armL: [-66, 0, -8], foreL: [-108, 0, 0], armR: [-66, 0, 8], foreR: [-108, 0, 0], _y: -0.12 },
  onetwo: MP.o_S.wind,
  rush: { chest: [24, 0, 0], head: [-6, 0, 0], armL: [-74, 0, -16], foreL: [-116, 0, 0], armR: [-74, 0, 16], foreR: [-116, 0, 0], _y: -0.1 },
  uturn: { chest: [14, 0, 0], armL: [-72, 0, -10], foreL: [-112, 0, 0], armR: [-72, 0, 10], foreR: [-112, 0, 0], _y: -0.1 },
  pintsize: { chest: [20, 0, 0], head: [8, 0, 0], armL: [-80, 0, -14], foreL: [-110, 0, 0], armR: [-80, 0, 14], foreR: [-110, 0, 0], _y: -0.16 },
  hangtime: { chest: [12, 0, 0], head: [4, 0, 0], armL: [-70, 0, -14], foreL: [-116, 0, 0], armR: [-70, 0, 14], foreR: [-116, 0, 0], _y: -0.07 },
  airmail: { chest: [10, 0, 0], head: [4, 0, 0], armL: [-70, 0, -14], foreL: [-116, 0, 0], armR: [-70, 0, 14], foreR: [-116, 0, 0], _y: -0.06 },
};
const HURT: PD = { chest: [-22, 12, 0], head: [-18, 0, 0], armL: [-30, 0, 38], foreL: [-40, 0, 0], armR: [-24, 0, -42], foreR: [-50, 0, 0], _y: -0.06 };
const DOWN: PD = { _p: -90, chest: [-6, 0, 0], head: [-10, 0, 0], armL: [-12, 0, 44], foreL: [-24, 0, 0], armR: [-12, 0, -44], foreR: [-24, 0, 0], thighL: [-24, 0, 6], shinL: [36, 0, 0], footL: [-12, 0, 0], thighR: [-8, 0, -6], shinR: [12, 0, 0], footR: [0, 0, 0] };
const AIR_UP: PD = { chest: [-4, 0, 0], armL: [-70, 0, 40], foreL: [-60, 0, 0], armR: [-70, 0, -40], foreR: [-60, 0, 0], thighL: [-55, 0, 0], shinL: [90, 0, 0], thighR: [-25, 0, 0], shinR: [70, 0, 0] };
const AIR_DOWN: PD = { chest: [6, 0, 0], armL: [-40, 0, 50], foreL: [-40, 0, 0], armR: [-40, 0, -50], foreR: [-40, 0, 0], thighL: [-30, 0, 0], shinL: [40, 0, 0], thighR: [-12, 0, 0], shinR: [30, 0, 0] };
const COCOON: PD = { chest: [34, 0, 0], head: [10, 0, 0], armL: [-84, 0, -26], foreL: [-118, 0, 0], armR: [-84, 0, 26], foreR: [-118, 0, 0], _y: -0.2 };
// the pull-thread beat: left arm held out with the Spindle, right hand draws the thread back like a bowstring
const PULL0: PD = { chest: [2, 30, 0], head: [-6, 20, 0], armL: [-84, 0, 24], foreL: [-6, 0, 0], armR: [-80, 0, 26], foreR: [-30, 0, 0], _y: -0.03 };
const PULL1: PD = { chest: [-4, 40, 0], head: [-10, 30, 0], armL: [-86, 0, 30], foreL: [-4, 0, 0], armR: [-86, 0, -62], foreR: [-96, 0, 0], _y: -0.05 };
const SLIDE: PD = { _p: -24, chest: [-6, 0, 0], head: [18, 0, 0], armL: [-10, 0, 40], foreL: [-30, 0, 0], armR: [20, 0, -40], foreR: [-30, 0, 0], thighL: [-78, 0, 0], shinL: [12, 0, 0], footL: [-10, 0, 0], thighR: [-30, 0, 0], shinR: [110, 0, 0], _y: -0.4 };
const ROOT_STRUGGLE: PD = { chest: [26, 0, 0], head: [-14, 0, 0], armL: [-120, 0, 30], foreL: [-60, 0, 0], armR: [-40, 0, -40], foreR: [-80, 0, 0], _y: -0.12 };

// knock-down: thrown back (0-9 f), lie, then a get-up over the last 16 f: sit up pushing on the hands, rock forward over
// the feet into a crouch, stand
const DOWN_FALL: PD = { _p: -52, chest: [-16, 0, 0], head: [-24, 0, 0], armL: [-118, 0, 40], foreL: [-30, 0, 0], armR: [-110, 0, -44], foreR: [-40, 0, 0], thighL: [-50, 0, 6], shinL: [60, 0, 0], footL: [-10, 0, 0], thighR: [-30, 0, -6], shinR: [40, 0, 0], footR: [0, 0, 0] };
const DOWN_SIT: PD = { _p: -90, spine: [24, 0, 0], chest: [44, 0, 0], head: [16, 0, 0], armL: [44, 0, 26], foreL: [-12, 0, 0], armR: [44, 0, -26], foreR: [-12, 0, 0], thighL: [-62, 0, 8], shinL: [118, 0, 0], footL: [10, 0, 0], thighR: [-54, 0, -8], shinR: [104, 0, 0], footR: [6, 0, 0] };
const DOWN_ROCK: PD = { _p: -40, spine: [20, 0, 0], chest: [40, 0, 0], head: [10, 0, 0], armL: [-40, 0, 20], foreL: [-30, 0, 0], armR: [-40, 0, -20], foreR: [-30, 0, 0], thighL: [-96, 0, 8], shinL: [132, 0, 0], footL: [20, 0, 0], thighR: [-88, 0, -8], shinR: [124, 0, 0], footR: [16, 0, 0] };
const DOWN_CROUCH: PD = { spine: [10, 0, 0], chest: [26, 0, 0], head: [-8, 0, 0], armL: [-34, 0, 26], foreL: [-46, 0, 0], armR: [-30, 0, -26], foreR: [-46, 0, 0], _y: -0.32 };
/** a keyframe track over resolved poses: [frame, pose] pairs, smooth between keys (angles blend, so a leg going from
 *  FK to IK never jumps) */
export function trackPose(keys: [number, Pose][], f: number): Pose {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (f <= keys[i][0]) { const [f0, a] = keys[i - 1], [f1, b] = keys[i]; return lerpPose(a, b, easeInOut((f - f0) / Math.max(1e-6, f1 - f0))); }
  return keys[keys.length - 1][1];
}
function downPose(st: PD, form: FormId, stateT: number, left: number): Pose {
  const R = (pd: PD) => resolve(form, over(st, pd));
  if (left <= 16) return trackPose([[0, R(DOWN)], [5, R(DOWN_SIT)], [10, R(DOWN_ROCK)], [13, R({ ...DOWN_CROUCH, _y: (DOWN_CROUCH._y as number) * STANCE_H[form] })], [16, R({})]], 16 - left);
  return trackPose([[0, R(HURT)], [5, R(DOWN_FALL)], [9, R(DOWN)], [12, R({ ...DOWN, chest: [-2, 0, 0], head: [-4, 0, 0] })], [15, R(DOWN)]], stateT);
}
const STANCE_H: Record<FormId, number> = perForm((f) => FORM_DEFS[f].stanceH);

// ------------------------------------------------------------------ evaluation
export interface AnimCtx {
  form: FormId; state: string; move: Move | null; mf: number; stateT: number;
  speed: number; phase: number; air: boolean; vy: number; t: number;
  charge: number; rush: number; dodgeBack: number; dodgeSide: number; hurtHeavy: boolean; mantleT: number;
  tfT: number; wallSide: number; overheat: boolean;
  /** frames left lying down (knock-down stun or KO), for the get-up */
  downLeft: number;
  /** (powers) horizontal flying speed (AIRMAIL), m/s */
  fly: number;
}
export function ctx0(form: FormId): AnimCtx {
  return { form, state: 'free', move: null, mf: 0, stateT: 0, speed: 0, phase: 0, air: false, vy: 0, t: 0, charge: 0, rush: 0, dodgeBack: 0, dodgeSide: 0, hurtHeavy: false, mantleT: 0, tfT: 0, wallSide: 0, overheat: false, downLeft: 0, fly: 0 };
}

const ZERO: V3 = [0, 0, 0];
function over(base: PD, o: PD): PD { return { ...base, ...o }; }
function lerpPD(a: PD, b: PD, t: number): PD {
  const o: PD = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof PD>;
  for (const k of keys) {
    if (NUM_KEYS.has(k)) { (o as any)[k] = ((a[k] as number) ?? 0) + (((b[k] as number) ?? 0) - ((a[k] as number) ?? 0)) * t; continue; }
    const va = (a[k] as V3) ?? null, vb = (b[k] as V3) ?? null;
    if (!va || !vb) {
      // a joint set in only one pose: a leg driven by FK on one side and IK on the other; resolve after IK
      (o as any)[k] = t < 0.5 ? (va ?? undefined) : (vb ?? undefined);
      if ((o as any)[k] === undefined) delete (o as any)[k];
      continue;
    }
    (o as any)[k] = [va[0] + (vb[0] - va[0]) * t, va[1] + (vb[1] - va[1]) * t, va[2] + (vb[2] - va[2]) * t];
  }
  return o;
}
function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const j = {} as Record<JointName, V3>;
  for (const k of Object.keys(a.j) as JointName[]) { const x = a.j[k], y = b.j[k]; j[k] = [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]; }
  const out: Pose = { j, y: a.y + (b.y - a.y) * t, p: a.p + (b.p - a.p) * t, ry: a.ry + (b.ry - a.ry) * t, form: a.form, ik: {} };
  if (a.lift !== undefined || b.lift !== undefined) out.lift = (a.lift ?? 0) + ((b.lift ?? 0) - (a.lift ?? 0)) * t;
  if (a.hx || b.hx || a.hz || b.hz) { out.hx = (a.hx ?? 0) + ((b.hx ?? 0) - (a.hx ?? 0)) * t; out.hz = (a.hz ?? 0) + ((b.hz ?? 0) - (a.hz ?? 0)) * t; }
  const fa = a.fp ?? [0, 0], fb = b.fp ?? [0, 0];
  if (a.fp || b.fp) out.fp = [fa[0] + (fb[0] - fa[0]) * t, fa[1] + (fb[1] - fa[1]) * t];
  // legs on IK in both poses: blend the foot targets and solve again, so feet stay on the floor through the blend
  if (a.form) for (const side of ['L', 'R'] as const) {
    const ta = a.ik?.[side], tb = b.ik?.[side];
    if (!ta || !tb) continue;
    const tg: V3 = [ta[0] + (tb[0] - ta[0]) * t, ta[1] + (tb[1] - ta[1]) * t, ta[2] + (tb[2] - ta[2]) * t];
    const sol = legIK(RIGS[a.form], side, tg, out.y, j.hips, out.hx ?? 0, out.hz ?? 0);
    j[('thigh' + side) as JointName] = [sol.thigh, 0, sol.side]; j[('shin' + side) as JointName] = [sol.knee, 0, 0]; j[('foot' + side) as JointName] = [sol.foot + (out.fp?.[side === 'L' ? 0 : 1] ?? 0), 0, 0];
    out.ik![side] = tg;
  }
  return out;
}
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const easeInOut = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** the pose for a move at (fractional) move frame mf; key poses are resolved (IK included) before blending */
export function movePose(form: FormId, m: Move, mf: number, stancePD: PD, charge = 0, t = 0): Pose {
  const mp = MP[m.id];
  const R = (pd: PD) => resolve(form, pd);
  const stance = R(stancePD);
  if (!mp) return stance;
  const wind = R(over(stancePD, mp.wind)), hit = R(over(stancePD, mp.hit)), rec = mp.rec ? R(over(stancePD, mp.rec)) : null;
  const total = m.startup + m.active + m.recovery;
  if (mp.flurry) {
    // 1-2's Bubble Barrage: alternate jabs every 6 f, then the clap
    const a = m.startup, last = m.id === 'o_SUP' ? m.startup + 42 : m.startup + m.active - 4;
    const jab = (x: number) => { const k = Math.floor((x - a) / 6), u = ((x - a) % 6) / 6; const L = k % 2 === 0; const h = R(over(stancePD, L ? MP.o_L1.hit : MP.o_L2.hit)); return u < 0.35 ? lerpPose(stance, h, easeOut(u / 0.35)) : lerpPose(h, stance, easeInOut((u - 0.35) / 0.65)); };
    if (mf < a) return lerpPose(stance, wind, easeOut(clamp01(mf / a)));
    if (mf < last) return jab(mf);
    const clap = R(over(stancePD, { armL: [-84, 0, -22], foreL: [-12, 0, 0], armR: [-84, 0, 22], foreR: [-12, 0, 0], chest: [24, 0, 0], _y: -0.12 }));
    if (mf < last + 3) return lerpPose(jab(last - 0.01), clap, easeOut((mf - last) / 3));
    if (mf < last + 10) return clap;
    return lerpPose(clap, stance, easeInOut(clamp01((mf - last - 10) / (total - last - 10))));
  }
  const st = m.startup, actEnd = m.startup + m.active;
  const snapF = Math.min(3, Math.max(1, m.active));
  if (form === 'brawn' && HEAVY_MOVES.has(m.id) && !mp.lead && charge <= 0 && st >= 5) return heavyMove(m, mf, stance, wind, hit, rec, total, snapF);
  if (mf < st) {
    // anticipation: get to the wind pose fast, then settle into it (a charge sinks and trembles)
    if (charge > 0) return R(over(over(stancePD, mp.wind), { _y: ((over(stancePD, mp.wind)._y as number) ?? 0) - 0.04 * Math.min(1, charge / 18) + Math.sin(t * 90) * 0.006 }));
    if (mp.lead && mf >= st - mp.lead) return lerpPose(wind, hit, ((u) => u * u)(clamp01((mf - (st - mp.lead)) / mp.lead)));
    return lerpPose(stance, wind, easeOut(clamp01(mf / Math.max(1, st - (mp.lead ?? 0) - 1))));
  }
  if (mp.lead) { if (mf < st + snapF) return hit; }
  else if (mf < st + snapF) return lerpPose(wind, hit, easeOut(clamp01((mf - st) / snapF)));
  // hold the strike through the active frames and the start of recovery, then settle back
  const hold = actEnd + Math.round(m.recovery * 0.35);
  if (mf < hold) return hit;
  const u = clamp01((mf - hold) / Math.max(1, total - hold));
  if (rec) return u < 0.5 ? lerpPose(hit, rec, easeInOut(u / 0.5)) : lerpPose(rec, stance, easeInOut((u - 0.5) / 0.5));
  return lerpPose(hit, stance, easeInOut(u));
}

// (quality reset, LOOK.md section 5) a stone person's blow: a readable wind-up that keeps loading (the upper body goes
// past the wind pose, the weight sinks into the knees), a fast strike that carries past the hit pose, then a slow,
// committed recovery: the body stays down in the blow for a beat and rises with the weight settling. Only the upper
// body is pushed past the key poses; the legs and feet keep the key poses' IK, so nothing slides.
/** the ground blows that get the weighted timing (the specials and air moves keep their authored curves) */
const HEAVY_MOVES = new Set(['b_L1', 'b_L2', 'b_H', 'b_H2', 'b_LLH', 'b_FIN', 'b_HAND']);
const TORSO_B: JointName[] = ['spine', 'chest', 'neck', 'head'], SHOULDER_B: JointName[] = ['armL', 'armR'];
/** the base pose with its torso taken from one pose and its upper arms from another (elbows, hands, legs stay the base's) */
function upperFrom(base: Pose, torso: Pose, arms: Pose, dy = 0): Pose {
  const out: Pose = { ...base, j: { ...base.j }, y: base.y + dy };
  for (const k of TORSO_B) if (torso.j[k]) out.j[k] = torso.j[k];
  for (const k of SHOULDER_B) if (arms.j[k]) out.j[k] = arms.j[k];
  return out;
}
function heavyMove(m: Move, mf: number, stance: Pose, wind: Pose, hit: Pose, rec: Pose | null, total: number, snapF: number): Pose {
  const st = m.startup, actEnd = st + m.active;
  // (the sim's footprints come from these poses, tools/gen_reach.ts: the weight is in the timing and the sink, never past the key poses)
  const loaded = upperFrom(wind, wind, wind, -0.06), over = upperFrom(hit, hit, hit, -0.03);
  if (mf < st) {
    const t = mf / st;
    if (t < 0.5) return lerpPose(stance, wind, easeOut(t / 0.5));
    return lerpPose(wind, loaded, easeInOut((t - 0.5) / 0.5));
  }
  if (mf < st + snapF) return lerpPose(loaded, over, easeOut(clamp01((mf - st) / snapF)));
  if (mf < actEnd + 2) return over;
  const hold = actEnd + Math.round(m.recovery * 0.3);
  if (mf < hold) return lerpPose(over, hit, easeInOut(clamp01((mf - actEnd - 2) / Math.max(1, hold - actEnd - 2))));
  const u = clamp01((mf - hold) / Math.max(1, total - hold)), dip = -0.045 * Math.sin(Math.PI * Math.min(1, u * 1.4));
  const w = easeInOut(u);
  const base = rec ? (w < 0.5 ? lerpPose(hit, rec, easeInOut(w / 0.5)) : lerpPose(rec, stance, easeInOut((w - 0.5) / 0.5))) : lerpPose(hit, stance, w);
  base.y += dip; return base;
}

/** the old procedural cycle (feet circle under the hips, arms counter-swing); only the wall-run still uses it */
function locoPD(form: FormId, stance: PD, speed: number, phase: number, rush: number): PD {
  const rig = RIGS[form], { T, S: Sh } = legGeom(rig), L = T + Sh;
  const k = Math.min(1, speed / (form === 'rush' ? 9 : form === 'brawn' ? 5 : 6.5));
  if (k < 0.02) return stance;
  const stride = L * (0.42 + 0.5 * k) * (form === 'brawn' ? 0.55 : 1), lift = L * (0.1 + 0.18 * k) * (form === 'brawn' ? 0.6 : 1);
  const sx = Math.abs((stance.fL as V3)[0]);
  const foot = (ph: number, side: number): V3 => [side * sx, Math.max(0, Math.sin(ph)) * lift, Math.cos(ph) * stride * 0.5];
  const sw = Math.sin(phase) * (form === 'brawn' ? 22 : 40) * k;
  const lean = form === 'rush' ? 14 + 26 * Math.max(k, rush) : form === 'brawn' ? 6 : 10 * k;
  const bob = -Math.abs(Math.cos(phase)) * L * 0.05 * k - (form === 'rush' ? 0.06 * k : 0);
  const p: PD = {
    ...stance,
    fL: foot(phase, 1), fR: foot(phase + Math.PI, -1),
    chest: [lean, -sw * 0.25, 0], spine: [lean * 0.4, 0, 0], head: [-lean * 0.8, sw * 0.2, 0],
    _y: ((stance._y as number) ?? 0) * (1 - k) + bob,
  };
  if (form === 'rush' && rush > 0.6) {
    // at speed RUSH HOUR sweeps its arms back into the wedge
    const b = (rush - 0.6) / 0.4;
    p.armL = [20 * b - (1 - b) * sw, 0, 16]; p.foreL = [-30 - 30 * (1 - b), 0, 0];
    p.armR = [20 * b + (1 - b) * sw, 0, -16]; p.foreR = [-30 - 30 * (1 - b), 0, 0];
  } else if (form !== 'onetwo') {
    p.armL = [sw - 8, 0, (stance.armL as V3)[2]]; p.foreL = [-(form === 'brawn' ? 40 : 70) - 20 * k, 0, 0];
    p.armR = [-sw - 8, 0, (stance.armR as V3)[2]]; p.foreR = [-(form === 'brawn' ? 40 : 70) - 20 * k, 0, 0];
  } else {
    p.armL = [(stance.armL as V3)[0] + sw * 0.3, 0, 6]; p.armR = [(stance.armR as V3)[0] - sw * 0.3, 0, -6];
  }
  return p;
}

export function evalPD(c: AnimCtx): PD {
  const f = c.form;
  let st = STANCE[f];
  // breathing
  const br = Math.sin(c.t * 2.2) * (f === 'brawn' ? 1.5 : 2);
  st = { ...st, chest: [(st.chest as V3)[0] + br, (st.chest as V3)[1], (st.chest as V3)[2]] };
  switch (c.state) {
    case 'guard': return over(st, GUARD[f]);
    case 'hitstun': {
      // (quality reset, LOOK.md section 5) a hit moves the body: the head and chest snap back first and carry a little past,
      // the back foot steps back to catch the weight (it lifts, travels and plants), then the body comes back up slowly
      const T = c.stateT, heavy = c.hurtHeavy ? 1.4 : 1;
      const a = T < 3 ? easeOut(T / 3) : T < 9 ? 1 : 1 - 0.5 * easeInOut(clamp01((T - 9) / 22));
      const pd = lerpPD(st, over(st, HURT), a);
      const sw = clamp01((T - 2) / 7), back = 0.1 * heavy * easeInOut(sw), lift = 0.05 * Math.sin(Math.PI * sw);
      const L = RIGS[c.form] ? legGeom(RIGS[c.form]).T + legGeom(RIGS[c.form]).S : 0.9;
      const fR = (pd.fR ?? st.fR) as V3 | undefined;
      if (fR) pd.fR = [fR[0], fR[1] + lift * L, fR[2] - back * L];
      pd._y = ((pd._y as number) ?? 0) - 0.03 * heavy * L * Math.sin(Math.PI * clamp01(T / 14));
      return pd;
    }
    case 'rooted': return over(st, { ...ROOT_STRUGGLE, chest: [26, Math.sin(c.t * 20) * 14, 0] });
    case 'cocoon': return over(st, f === 'brawn' ? GUARD.brawn : COCOON);
    case 'transform': return f === 'human' ? lerpPD(over(st, PULL0), over(st, PULL1), easeInOut(clamp01(c.tfT / 10))) : over(st, f === 'brawn' ? GUARD.brawn : COCOON);
    case 'slide': return over(st, SLIDE);
    case 'mantle': return lerpPD(over(st, { armL: [-170, 0, 16], foreL: [-20, 0, 0], armR: [-170, 0, -16], foreR: [-20, 0, 0], thighL: [-70, 0, 0], shinL: [110, 0, 0], thighR: [-40, 0, 0], shinR: [100, 0, 0] }),
      over(st, { chest: [30, 0, 0], armL: [-40, 0, 20], foreL: [-100, 0, 0], armR: [-40, 0, -20], foreR: [-100, 0, 0], thighL: [-90, 0, 0], shinL: [120, 0, 0], thighR: [-20, 0, 0], shinR: [80, 0, 0] }), easeInOut(c.mantleT));
    case 'dodge': {
      const back = c.dodgeBack, side = c.dodgeSide;
      const fwd: PD = { chest: [32, 0, side * 14], spine: [10, 0, 0], armL: [22, 0, 26], foreL: [-30, 0, 0], armR: [22, 0, -26], foreR: [-30, 0, 0], _y: -0.16 };
      const bk: PD = { ...GUARD[f], chest: [-10, 0, side * 14], _y: -0.12 };
      return over(st, back > 0.3 ? bk : fwd);
    }
    case 'wallrun': return over(locoPD(f, st, 8, c.phase, 0), { chest: [12, 0, c.wallSide * 22], _p: 0 });
    // (powers) hanging on a glue line (HANGTIME) or the Spindle cord (Juno): the line hand up, legs tucked, swinging
    case 'swing': return over(st, { chest: [-6, 0, 0], head: [-10, 0, 0], armR: [-168, 0, -8], foreR: [-8, 0, 0], armL: [-110, 0, 34], foreL: [-50, 0, 0], thighL: [-46, 0, 0], shinL: [70, 0, 0], thighR: [-24, 0, 0], shinR: [50, 0, 0] });
  }
  return freePD(c, st);
}

/** the free-state pose: in the air the authored jump poses, on the ground the motion-captured idle and locomotion */
function freePD(c: AnimCtx, st: PD): PD {
  // (powers) AIRMAIL flying: arms spread so the sail-mantle opens like a wing, legs trailing, leaning into the speed
  if (c.air && c.form === 'airmail') { const k = clamp01(c.fly / 12); const lean = 10 + 30 * k; return over(st, { chest: [lean - Math.max(-10, Math.min(10, c.vy * 1.5)), 0, 0], head: [-lean * 0.7, 0, 0], armL: [-56, 0, 78], foreL: [-12, 0, 0], armR: [-56, 0, -78], foreR: [-12, 0, 0], thighL: [8, 0, 5], shinL: [14, 0, 0], thighR: [16, 0, -5], shinR: [22, 0, 0], footL: [30, 0, 0], footR: [30, 0, 0] }); }
  if (c.air) return lerpPD(over(st, AIR_UP), over(st, AIR_DOWN), clamp01(0.5 - c.vy / 12));
  return mocapPD(c.form, c.speed, c.phase, c.rush, c.t);
}

// ------------------------------------------------------------------ motion capture + per-form styling
const mixJ = (p: PD, st: PD, j: JointName, a: number) => { const x = (p[j] as V3) ?? ZERO, y = (st[j] as V3) ?? ZERO; p[j] = [x[0] + (y[0] - x[0]) * a, x[1] + (y[1] - x[1]) * a, x[2] + (y[2] - x[2]) * a]; };
/** an authored joint plus the captured motion about its mean, scaled by gain, blended in by a (0 = keep the capture) */
const layerJ = (p: PD, st: PD, mean: Record<string, V3>, j: JointName, gain: number, a = 1) => {
  const x = (p[j] as V3) ?? ZERO, y = (st[j] as V3) ?? ZERO, m = mean[j] ?? ZERO;
  const l: V3 = [y[0] + (x[0] - m[0]) * gain, y[1] + (x[1] - m[1]) * gain, y[2] + (x[2] - m[2]) * gain];
  p[j] = [x[0] + (l[0] - x[0]) * a, x[1] + (l[1] - x[1]) * a, x[2] + (l[2] - x[2]) * a];
};
const TORSO: JointName[] = ['hips', 'spine', 'chest', 'neck', 'head'];
const addJ = (p: PD, j: JointName, d: V3) => { const x = (p[j] as V3) ?? ZERO; p[j] = [x[0] + d[0], x[1] + d[1], x[2] + d[2]]; };
const ARMS: JointName[] = ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'];
/** a smooth lower limit (softplus, width w): x well above m is untouched */
const softMin = (x: number, m: number, w = 4) => m + w * Math.log1p(Math.exp((x - m) / w));
/** keep the arms swung out from the body by at least z degrees (the rig's hands hang wide of its thighs) */
function armsOut(p: PD, z: number) {
  const aL = p.armL as V3, aR = p.armR as V3;
  p.armL = [aL[0], aL[1], softMin(aL[2], z)]; p.armR = [aR[0], aR[1], -softMin(-aR[2], z)];
}
/** the run speed per form (moves.ts STATS.run), for speed-scaled styling */
const RUN: Record<FormId, number> = perForm((f) => FORM_DEFS[f].runAnim);

/** captured idle / walk / jog / run / sprint (gait.ts) with each form's styling layered on top as offsets */
function mocapPD(form: FormId, speed: number, phase: number, rush: number, t: number): PD {
  const g = gaitPose(form, speed, phase, t), rig = RIGS[form], { T, S: Sh } = legGeom(rig), L = T + Sh;
  const p: PD = {};
  for (const [j, r] of Object.entries(g.rot)) p[j as JointName] = r;
  p._y = g.hy; p._hx = g.hx; p._hz = g.hz; p.fL = [...g.fL]; p.fR = [...g.fR]; p._fpL = g.fpL; p._fpR = g.fpR;
  const m = g.move, still = 1 - m, st = STANCE[form], k = Math.min(1, speed / RUN[form]);
  // a foot strike pulse (phase 0 and pi are the left and right foot strikes)
  const strike = m * Math.pow(0.5 + 0.5 * Math.cos(2 * phase), 3);
  switch (form) {
    case 'human': // a 15-year-old: the captured teen idle and walk as they are, a little more drive when running
      addJ(p, 'chest', [4 * k, 0, 0]);
      armsOut(p, 8);
      { const aL = p.armL as V3, aR = p.armR as V3; p.armL = [aL[0], aL[1], -softMin(-aL[2], -17)]; p.armR = [aR[0], aR[1], softMin(aR[2], -17)]; } // and not wider than the stance's footprint
      break;
    case 'brawn': { // heavy: arms held out from the block body, less swing, a forward lean and a dip on every footfall
      // walking, the block fists hang low and close (they reach far ahead when the forearms come up); still, the stance
      const base: PD = { armL: [-8, 0, 16], foreL: [-42, 0, 0], handL: ZERO, armR: [-8, 0, -16], foreR: [-42, 0, 0], handR: ZERO };
      for (const j of ARMS) { mixJ(base, st, j, still); layerJ(p, base, g.mean, j, 0.5); }
      armsOut(p, 15);
      // the shoulders are two metres apart: a captured torso twist would swing a fist a third of a metre, so it is damped
      for (const j of TORSO) { const r = p[j] as V3, mn = g.mean[j]; p[j] = [r[0], mn[1] + (r[1] - mn[1]) * 0.35, mn[2] + (r[2] - mn[2]) * 0.5]; }
      addJ(p, 'chest', [5 * m + 3 * strike, 0, 0]); addJ(p, 'head', [-4 * m - 2 * strike, 0, 0]);
      p._y = (p._y ?? 0) - 0.035 * L * strike;
      break;
    }
    case 'onetwo': { // a boxer: guard held up, chin tucked; standing still the weight bounces on the balls of the feet
      for (const j of ARMS) layerJ(p, st, g.mean, j, 0.25);
      for (const j of TORSO) layerJ(p, st, g.mean, j, 1, 0.4 + 0.6 * still);
      // the guard is as far forward as the fists go (a running lean pulls them back in): the 1-2 footprint stays the guard's
      for (const j of ['armL', 'armR'] as JointName[]) { const r = p[j] as V3; p[j] = [softMin(r[0], (st[j] as V3)[0] + 6 * m, 3), r[1], r[2]]; }
      if (still > 0) {
        const hz = 2.1, b = 0.5 + 0.5 * Math.sin(Math.PI * 2 * hz * t), sway = Math.sin(Math.PI * hz * t);
        p._y = (p._y ?? 0) - still * 0.035 * L * (1 - b);
        const lift = still * 0.022 * L * b;
        (p.fL as V3)[1] += lift; (p.fR as V3)[1] += lift;
        p._fpL = (p._fpL ?? 0) + still * 40; p._fpR = (p._fpR ?? 0) + still * 40; // toes stay down (resolve limits the pitch to the floor)
        p._hx = (p._hx ?? 0) + still * 0.018 * L * sway;
        addJ(p, 'chest', [0, still * 3 * sway, -still * 2 * sway]); addJ(p, 'hips', [0, 0, still * 3 * sway]);
      }
      break;
    }
    case 'rush': { // leans into its speed and, fast, sweeps its arms back into the wedge
      for (const j of TORSO) layerJ(p, st, g.mean, j, 1, still);
      const lean = 16 * Math.max(k, rush) * m; // on top of the sprinter's own lean
      addJ(p, 'chest', [lean, 0, 0]); addJ(p, 'spine', [lean * 0.4, 0, 0]); addJ(p, 'head', [-lean * 0.8, 0, 0]);
      if (rush > 0.6) {
        const b = (rush - 0.6) / 0.4;
        mixJ(p, { armL: [20, 0, 16], foreL: [-30, 0, 0], armR: [20, 0, -16], foreR: [-30, 0, 0] }, 'armL', b * m);
        mixJ(p, { armL: [20, 0, 16], foreL: [-30, 0, 0], armR: [20, 0, -16], foreR: [-30, 0, 0] }, 'armR', b * m);
        mixJ(p, { foreL: [-30, 0, 0] }, 'foreL', b * m); mixJ(p, { foreR: [-30, 0, 0] }, 'foreR', b * m);
      }
      break;
    }
  }
  // a stretched stride can put a planted foot out of the leg's reach: lower the hips just enough (feet in the air may stay short)
  const o = rig.offsets, hipY = o.hips![1] + o.thighL![1], reach = L * 0.985;
  for (const [f, sx] of [[p.fL as V3, o.thighL![0]], [p.fR as V3, o.thighR![0]]] as [V3, number][]) {
    const contact = clamp01(1 - f[1] / (0.05 * L));
    if (contact <= 0) continue;
    const hd2 = (f[0] - sx - (p._hx ?? 0)) ** 2 + (f[2] - (p._hz ?? 0)) ** 2;
    const bound = f[1] + Math.sqrt(Math.max(0, reach * reach - hd2)) - hipY;
    if ((p._y ?? 0) > bound) p._y = (p._y ?? 0) - contact * ((p._y ?? 0) - bound);
  }
  return fitReach(form, p);
}

// The sim keeps foes out of the player's drawn footprint (src/sim/reach.gen.ts, free state), so captured arms and torso
// must not reach further ahead or wider than the authored stance and run did (the parry and spacing tests hang on it).
// Ahead and sideways (m from the feet) per form, the old free-state footprint; when a captured pose goes past it, the
// upper body blends toward the authored stance just enough (bisection). Strides behind are longer than before: real.
const FIT: Partial<Record<FormId, [number, number]>> = { human: [0.474, 0.374], brawn: [1.384, 1.624], onetwo: [0.714, 0.504], rush: [0.654, 0.464] };
const UPPER: JointName[] = [...TORSO, ...ARMS];
export function reachOf(form: FormId, pd: PD): [number, number] {
  const rig = RIGS[form];
  let f = 0, s = 0;
  for (const c of capsules(rig, fk(rig, resolve(form, pd)))) {
    if (c.part.group === 'deco') continue;
    f = Math.max(f, c.a.z + c.r, c.b.z + c.r); s = Math.max(s, Math.abs(c.a.x) + c.r, Math.abs(c.b.x) + c.r);
  }
  return [f, s];
}
function fitReach(form: FormId, p: PD): PD {
  if (!FIT[form]) return p;
  const [F, Sd] = FIT[form]!, ok = (q: PD) => { const r = reachOf(form, q); return r[0] <= F && r[1] <= Sd; };
  if (ok(p)) return p;
  const st = STANCE[form];
  // first take the captured weight shift out (a up to 0.5), then blend the upper body toward the stance
  const toward = (a: number): PD => {
    const h = Math.max(0, 1 - 2 * a), u = Math.max(0, 2 * a - 1);
    const q: PD = { ...p, _hx: (p._hx ?? 0) * h, _hz: (p._hz ?? 0) * h };
    if (u > 0) for (const j of UPPER) mixJ(q, st, j, u);
    return q;
  };
  // the first quarter step that fits, then halve inside it (the path to the stance need not shrink the reach evenly)
  let hi = 1;
  for (const a of [0.25, 0.5, 0.75]) if (ok(toward(a))) { hi = a; break; }
  let lo = hi - 0.25;
  for (let i = 0; i < 4; i++) { const mid = (lo + hi) / 2; if (ok(toward(mid))) hi = mid; else lo = mid; }
  return toward(hi);
}

/** resolve a pose description to joint angles (radians): fills missing joints and solves leg IK for unset legs */
export function resolve(form: FormId, pd: PD): Pose {
  const rig = RIGS[form];
  const j = {} as Record<JointName, V3>;
  for (const k of ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'tail'] as JointName[]) { const v = (pd[k] as V3) || ZERO; j[k] = [v[0] * D, v[1] * D, v[2] * D]; }
  const y = (pd._y as number) ?? 0, hx = pd._hx ?? 0, hz = pd._hz ?? 0;
  const ik: { L?: V3; R?: V3 } = {};
  let fp: [number, number] | undefined;
  for (const side of ['L', 'R'] as const) {
    const th = pd[('thigh' + side) as JointName] as V3 | undefined, sh = pd[('shin' + side) as JointName] as V3 | undefined;
    if (th && sh) {
      j[('thigh' + side) as JointName] = [th[0] * D, th[1] * D, th[2] * D];
      j[('shin' + side) as JointName] = [Math.max(0, sh[0]) * D, 0, 0];
      const ft = pd[('foot' + side) as JointName] as V3 | undefined;
      j[('foot' + side) as JointName] = ft ? [ft[0] * D, ft[1] * D, ft[2] * D] : [-(th[0] + sh[0]) * D * 0.5, 0, 0];
      continue;
    }
    const target = (pd[side === 'L' ? 'fL' : 'fR'] as V3) || (STANCE[form][side === 'L' ? 'fL' : 'fR'] as V3);
    const sol = legIK(rig, side, target, y, j.hips, hx, hz); ik[side] = target;
    j[('thigh' + side) as JointName] = [sol.thigh, 0, sol.side];
    j[('shin' + side) as JointName] = [sol.knee, 0, 0];
    const pitch = side === 'L' ? pd._fpL : pd._fpR;
    let extra = 0;
    if (pitch) {
      // a captured heel lift or toe lift on top of the flat foot, limited so the toe and heel stay over the floor
      const g = FOOT[form], up = Math.max(0, target[1]) + 0.004;
      extra = Math.max(-Math.asin(Math.min(1, up / g.heel)), Math.min(Math.asin(Math.min(1, up / g.toe)), pitch * D));
      if (!fp) fp = [0, 0];
      fp[side === 'L' ? 0 : 1] = extra;
    }
    j[('foot' + side) as JointName] = [sol.foot + extra, 0, 0];
  }
  const out: Pose = { j, y, p: ((pd._p as number) ?? 0) * D, ry: ((pd._ry as number) ?? 0) * D, form, ik };
  if (hx || hz) { out.hx = hx; out.hz = hz; }
  if (fp) out.fp = fp;
  return out;
}

/** foot length ahead of and behind the ankle (m), from the rig's foot box: limits a captured foot pitch */
const FOOT = Object.fromEntries((Object.keys(RIGS) as FormId[]).map((f) => {
  const b = RIGS[f].parts.find((p) => p.joint === 'footL' && p.group === 'legL' && p.shape === 'box');
  return [f, b ? { toe: b.a[2] + b.size![2] / 2, heel: Math.max(0.03, -(b.a[2] - b.size![2] / 2)) } : { toe: 0.15, heel: 0.05 }];
})) as Record<FormId, { toe: number; heel: number }>;

/** two-bone leg IK in the hips frame; knee bends forward, foot stays flat (against the hips pitch). hips: the hips
 *  joint's Euler XYZ (rad) or just its pitch; hx/hz: the hips shift in root space */
export function legIK(rig: Rig, side: 'L' | 'R', target: V3, hipsDrop: number, hips: number | V3, hx = 0, hz = 0) {
  const o = rig.offsets, T = -o.shinL![1], Sh = -o.footL![1];
  const th = o[side === 'L' ? 'thighL' : 'thighR']!;
  const hy = o.hips![1] + hipsDrop;
  const hr: V3 = typeof hips === 'number' ? [hips, 0, 0] : hips;
  const hipsPitch = hr[0];
  let dx: number, dy: number, dz: number;
  if (hr[1] === 0 && hr[2] === 0) {
    // pitch only (every authored pose): thigh root in root space (hips pitched about X), then into the hips frame
    const c = Math.cos(hipsPitch), s = Math.sin(hipsPitch);
    const ry = hy + th[1] * c - th[2] * s, rz = th[1] * s + th[2] * c, rx = th[0];
    dx = target[0] - rx - hx; dy = target[1] - ry; dz = target[2] - rz - hz;
    const dy2 = dy * c + dz * s, dz2 = -dy * s + dz * c; dy = dy2; dz = dz2;
  } else {
    // full hips rotation (captured motion): R = Rx Ry Rz
    const [ca, sa] = [Math.cos(hr[0]), Math.sin(hr[0])], [cb, sb] = [Math.cos(hr[1]), Math.sin(hr[1])], [cc, sc] = [Math.cos(hr[2]), Math.sin(hr[2])];
    const R = [
      [cb * cc, -cb * sc, sb],
      [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb],
      [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb],
    ];
    const rx = hx + R[0][0] * th[0] + R[0][1] * th[1] + R[0][2] * th[2];
    const ry = hy + R[1][0] * th[0] + R[1][1] * th[1] + R[1][2] * th[2];
    const rz = hz + R[2][0] * th[0] + R[2][1] * th[1] + R[2][2] * th[2];
    const wx = target[0] - rx, wy = target[1] - ry, wz = target[2] - rz;
    dx = R[0][0] * wx + R[1][0] * wy + R[2][0] * wz; dy = R[0][1] * wx + R[1][1] * wy + R[2][1] * wz; dz = R[0][2] * wx + R[1][2] * wy + R[2][2] * wz;
  }
  let L = Math.hypot(dy, dz);
  const sideA = Math.asin(Math.max(-0.6, Math.min(0.6, dx / Math.max(0.05, Math.hypot(dx, L)))));
  L = Math.min(L, T + Sh - 0.002); L = Math.max(L, Math.abs(T - Sh) + 0.01);
  const kneeIn = Math.acos(Math.max(-1, Math.min(1, (T * T + Sh * Sh - L * L) / (2 * T * Sh))));
  const knee = Math.PI - kneeIn;
  const aT = Math.atan2(-dz, -dy);
  const beta = Math.acos(Math.max(-1, Math.min(1, (T * T + L * L - Sh * Sh) / (2 * T * L))));
  const thigh = aT - beta;
  const foot = -(thigh + knee) - hipsPitch;
  return { thigh, knee, foot, side: sideA };
}

export function evalPose(c: AnimCtx): Pose {
  if (c.state === 'move' && c.move) {
    const f = c.form, st0 = STANCE[f], br = Math.sin(c.t * 2.2) * (f === 'brawn' ? 1.5 : 2);
    const st: PD = { ...st0, chest: [(st0.chest as V3)[0] + br, (st0.chest as V3)[1], (st0.chest as V3)[2]] };
    const mp = movePose(f, c.move, c.mf, st, c.charge, c.t);
    // ease in from the idle / locomotion pose over the first frames of the wind-up and back into it over the last frames
    // of recovery. The key poses, the strike frames and the hold are untouched (the strike is pure from the startup frame).
    const m = c.move, total = m.startup + m.active + m.recovery;
    const inN = c.charge > 0 ? 0 : Math.min(4, m.startup - 1 - (MP[m.id]?.lead ?? 0)), outN = Math.min(8, Math.round(m.recovery * 0.5));
    let w = 0;
    if (inN > 0 && c.mf < inN) w = 1 - easeInOut(c.mf / inN);
    else if (outN > 0 && c.mf > total - outN) w = easeInOut(clamp01((c.mf - (total - outN)) / outN));
    return w > 0 ? lerpPose(mp, resolve(f, freePD(c, st)), w) : mp;
  }
  if (c.state === 'down') { const f = c.form; return groundPose(RIGS[f], downPose(STANCE[f], f, c.stateT, c.downLeft > 0 ? c.downLeft : 99)); }
  return resolve(c.form, evalPD(c));
}
export { S };

/** a body on the floor (lying, sitting, kneeling, getting up): lift or lower the root so its lowest point touches the floor */
export function groundPose(rig: Rig, pose: Pose): Pose {
  pose.lift = 0;
  let low = Infinity;
  for (const c of capsules(rig, fk(rig, pose))) { low = Math.min(low, c.a.y - c.r, c.b.y - c.r); }
  pose.lift = -low;
  return pose;
}
