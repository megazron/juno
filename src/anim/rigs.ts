// Character rigs built from primitives. The renderer and the penetration probe (tools/pose_test.ts) read the same data,
// so what the probe checks is what is drawn. Rest pose: arms hang down, the character faces +Z, its left is +X.
import type { FormId } from '../sim/moves.ts';
import { UTURN, HANGTIME, AIRMAIL, PINTSIZE } from './rigs_next.ts';

export type JointName = 'hips' | 'spine' | 'chest' | 'neck' | 'head' | 'armL' | 'foreL' | 'handL' | 'armR' | 'foreR' | 'handR' |
  'thighL' | 'shinL' | 'footL' | 'thighR' | 'shinR' | 'footR' | 'tail';
export const JOINTS: JointName[] = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tail'];
export const PARENT: Record<JointName, JointName | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', tail: 'hips',
};
export type V3 = [number, number, number];
/** body: torso and head; the probe keeps limbs out of it */
export type Group = 'body' | 'armL' | 'armR' | 'legL' | 'legR' | 'deco';
export interface Part {
  joint: JointName; group: Group;
  shape: 'cap' | 'box' | 'sph' | 'cyl' | 'cone';
  a: V3; b?: V3; r?: number; size?: V3; rot?: V3;
  color: string; emissive?: string; glow?: number; gloss?: boolean;
  /** a named glow the view drives (windows, knuckles, core) */
  tag?: string;
}
export interface Rig { form: FormId | string; height: number; offsets: Partial<Record<JointName, V3>>; parts: Part[]; outline: string;
  /** (PINTSIZE) the rig is authored at this many times its real size and drawn and probed scaled down: the pose library's
   *  metres (crouch depths, foot plants, the mocap) are for person-sized bodies, so a tiny form is posed big and shown small */
  scale?: number }

const cap = (joint: JointName, group: Group, a: V3, b: V3, r: number, color: string, extra: Partial<Part> = {}): Part => ({ joint, group, shape: 'cap', a, b, r, color, ...extra });
const box = (joint: JointName, group: Group, a: V3, size: V3, color: string, extra: Partial<Part> = {}): Part => ({ joint, group, shape: 'box', a, size, color, ...extra });
const sph = (joint: JointName, group: Group, a: V3, r: number, color: string, extra: Partial<Part> = {}): Part => ({ joint, group, shape: 'sph', a, r, color, ...extra });

function mirror(parts: Part[]): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    out.push(p);
    if (!p.joint.endsWith('L')) continue;
    const j = (p.joint.slice(0, -1) + 'R') as JointName;
    const g: Group = p.group === 'armL' ? 'armR' : p.group === 'legL' ? 'legR' : p.group;
    const m = (v?: V3): V3 | undefined => (v ? [-v[0], v[1], v[2]] : undefined);
    out.push({ ...p, joint: j, group: g, a: m(p.a)!, b: m(p.b), rot: p.rot ? [p.rot[0], -p.rot[1], -p.rot[2]] : undefined, tag: p.tag ? p.tag.replace(/L$/, 'R') : undefined });
  }
  return out;
}
function limbs(o: { arm: V3; fore: number; hand: number; thigh: V3; shin: number; foot: number }): Partial<Record<JointName, V3>> {
  return {
    armL: o.arm, foreL: [0, -o.fore, 0], handL: [0, -o.hand, 0], armR: [-o.arm[0], o.arm[1], o.arm[2]], foreR: [0, -o.fore, 0], handR: [0, -o.hand, 0],
    thighL: o.thigh, shinL: [0, -o.shin, 0], footL: [0, -o.foot, 0], thighR: [-o.thigh[0], o.thigh[1], o.thigh[2]], shinR: [0, -o.shin, 0], footR: [0, -o.foot, 0],
  };
}

// ------------------------------------------------------------- human Juno: a 15-year-old boy (owner: Juno is 15)
const SKIN = '#8a5a3c', HOOD = '#f2b134', JACKET = '#2e3a87', SHORTS = '#3b4048', SHOE = '#f1e9da', HAIR = '#22160f';
export const HUMAN: Rig = {
  form: 'human', height: 1.46, outline: '#141826',
  offsets: { hips: [0, 0.74, 0], spine: [0, 0.07, 0], chest: [0, 0.16, 0], neck: [0, 0.23, 0], head: [0, 0.06, 0], tail: [0, 0, -0.1],
    ...limbs({ arm: [0.175, 0.19, 0], fore: 0.22, hand: 0.2, thigh: [0.085, -0.03, 0], shin: 0.36, foot: 0.35 }) },
  parts: mirror([
    box('hips', 'body', [0, -0.01, 0], [0.27, 0.17, 0.17], SHORTS),
    cap('spine', 'body', [0, 0.0, 0], [0, 0.12, 0], 0.115, JACKET),
    box('chest', 'body', [0, 0.1, 0], [0.31, 0.25, 0.19], JACKET),
    box('chest', 'deco', [0, 0.1, 0.098], [0.04, 0.22, 0.01], HOOD), // zip
    cap('neck', 'body', [0, 0.0, 0], [0, 0.06, 0], 0.05, SKIN),
    sph('head', 'body', [0, 0.11, 0.012], 0.118, SKIN),
    sph('head', 'deco', [0, 0.16, -0.005], 0.112, HAIR),
    // the hood is down: a rolled collar round the back of the neck and the hood lying flat on the back (from behind it used
    // to read as a big yellow ball)
    cap('chest', 'deco', [-0.1, 0.235, -0.07], [0.1, 0.235, -0.07], 0.045, HOOD),
    box('chest', 'deco', [0, 0.16, -0.112], [0.2, 0.13, 0.035], HOOD, { rot: [-12, 0, 0] }),
    sph('head', 'deco', [0.042, 0.125, 0.112], 0.016, '#f1e9da'), sph('head', 'deco', [-0.042, 0.125, 0.112], 0.016, '#f1e9da'),
    sph('head', 'deco', [0.042, 0.125, 0.124], 0.009, '#141826'), sph('head', 'deco', [-0.042, 0.125, 0.124], 0.009, '#141826'),
    cap('armL', 'armL', [0, 0, 0], [0, -0.2, 0], 0.052, JACKET),
    cap('foreL', 'armL', [0, 0, 0], [0, -0.18, 0], 0.044, SKIN),
    sph('handL', 'armL', [0, -0.035, 0], 0.048, SKIN),
    cap('thighL', 'legL', [0, 0, 0], [0, -0.32, 0], 0.068, SHORTS),
    cap('shinL', 'legL', [0, 0, 0], [0, -0.32, 0], 0.05, SKIN),
    box('footL', 'legL', [0, 0.045, 0.05], [0.1, 0.09, 0.23], SHOE),
    box('footL', 'deco', [0, 0.012, 0.05], [0.104, 0.026, 0.234], HOOD),
  ]).concat([
    // the Spindle: a clay whorl on a braided cord, left wrist only
    { joint: 'foreL', group: 'deco', shape: 'cyl', a: [0, -0.16, 0], r: 0.055, size: [0, 0.022, 0], rot: [0, 0, 90], color: '#c8643b', emissive: '#f2b134', glow: 0.25, tag: 'spindle' },
  ]),
};

// ------------------------------------------------------------- BRAWNSTONE: a walking brick arch with glowing windows and block fists
const BRICK = '#a8432b', BRICK2 = '#8e3522', MORTAR = '#d8b48a', WIN = '#ffb347';
const windows: Part[] = [];
for (const [x, y] of [[-0.5, 0.75], [0, 0.75], [0.5, 0.75], [-0.5, 0.35], [0.5, 0.35]] as [number, number][]) {
  windows.push(box('chest', 'deco', [x, y, 0.48], [0.24, 0.22, 0.03], '#3a1408', { emissive: WIN, glow: 0.9, tag: 'window' }));
  windows.push(box('chest', 'deco', [x, y, -0.48], [0.24, 0.22, 0.03], '#3a1408', { emissive: WIN, glow: 0.9, tag: 'window' }));
}
export const BRAWN: Rig = {
  form: 'brawn', height: 3.4, outline: '#2a0e08',
  offsets: { hips: [0, 1.25, 0], spine: [0, 0.16, 0], chest: [0, 0.42, 0], neck: [0, 1.04, 0], head: [0, 0.0, 0.08], tail: [0, 0, -0.3],
    ...limbs({ arm: [1.0, 0.86, 0], fore: 0.66, hand: 0.56, thigh: [0.38, -0.1, 0], shin: 0.55, foot: 0.6 }) },
  parts: mirror([
    box('hips', 'body', [0, 0, 0], [1.0, 0.36, 0.7], BRICK2),
    box('spine', 'body', [0, 0.14, 0], [1.05, 0.42, 0.74], BRICK),
    box('chest', 'body', [0, 0.5, 0], [1.66, 1.08, 0.94], BRICK),
    box('chest', 'deco', [0, 1.06, 0], [1.2, 0.1, 0.8], MORTAR),
    sph('chest', 'body', [0.7, 0.94, -0.05], 0.36, BRICK),
    { joint: 'chest', group: 'deco', shape: 'cyl', a: [0.7, 1.32, -0.18], r: 0.12, size: [0, 0.38, 0], color: BRICK2, tag: 'chimneyL' },
    box('head', 'body', [0, 0.24, 0], [0.44, 0.5, 0.42], BRICK2),
    box('head', 'deco', [0, 0.2, 0.215], [0.2, 0.32, 0.02], '#3a1408', { emissive: WIN, glow: 1.2, tag: 'door' }),
    cap('armL', 'armL', [0, 0, 0], [0, -0.6, 0], 0.23, BRICK),
    cap('foreL', 'armL', [0, 0, 0], [0, -0.5, 0], 0.26, BRICK2),
    box('handL', 'armL', [0, -0.2, 0.02], [0.56, 0.56, 0.56], BRICK),
    box('handL', 'deco', [0, -0.2, 0.3], [0.4, 0.4, 0.04], MORTAR),
    cap('thighL', 'legL', [0, 0, 0], [0, -0.5, 0], 0.27, BRICK2),
    cap('shinL', 'legL', [0, 0, 0], [0, -0.5, 0], 0.29, BRICK),
    box('footL', 'legL', [0, 0.12, 0.1], [0.6, 0.24, 0.82], BRICK2),
  ]).concat(windows),
};

// ------------------------------------------------------------- 1-2: a hunched boxer with white-hot club fists and a fan-tail
const MAG = '#c2307a', TEAL = '#2f8f8a', PLATE = '#7d2a8c';
const fan: Part[] = [];
for (let i = 0; i < 5; i++) { const a = (i - 2) * 22; fan.push(box('chest', 'deco', [Math.sin(a * Math.PI / 180) * 0.2, 0.38 + Math.cos(a * Math.PI / 180) * 0.16, -0.2], [0.07, 0.34, 0.03], i % 2 ? TEAL : MAG, { rot: [-25, 0, -a], tag: 'fan' })); }
export const ONETWO: Rig = {
  form: 'onetwo', height: 1.8, outline: '#1b0b1e',
  offsets: { hips: [0, 0.85, 0], spine: [0, 0.11, 0], chest: [0, 0.2, 0], neck: [0, 0.33, 0.03], head: [0, 0.05, 0], tail: [0, 0, -0.15],
    ...limbs({ arm: [0.29, 0.29, 0], fore: 0.29, hand: 0.26, thigh: [0.13, -0.05, 0], shin: 0.42, foot: 0.38 }) },
  parts: mirror([
    box('hips', 'body', [0, 0, 0], [0.38, 0.2, 0.26], TEAL),
    cap('spine', 'body', [0, 0, 0], [0, 0.14, 0], 0.16, PLATE),
    box('chest', 'body', [0, 0.15, 0], [0.5, 0.36, 0.34], MAG),
    box('chest', 'deco', [0, 0.07, 0.172], [0.46, 0.06, 0.01], TEAL, { tag: 'mood' }),
    box('chest', 'deco', [0, 0.2, 0.172], [0.46, 0.06, 0.01], '#f2b134', { tag: 'mood' }),
    sph('head', 'body', [0, 0.07, 0.07], 0.13, PLATE),
    cap('head', 'deco', [0.05, 0.12, 0.12], [0.08, 0.27, 0.15], 0.018, TEAL),
    sph('head', 'deco', [0.08, 0.28, 0.15], 0.04, '#f1e9da', { emissive: '#7ff3e8', glow: 0.6 }),
    cap('armL', 'armL', [0, 0, 0], [0, -0.27, 0], 0.075, PLATE),
    cap('foreL', 'armL', [0, 0, 0], [0, -0.24, 0], 0.08, MAG),
    sph('handL', 'armL', [0, -0.09, 0.0], 0.15, '#f1e9da', { emissive: '#fff1c4', glow: 0.5, tag: 'knuckleL' }),
    cap('thighL', 'legL', [0, 0, 0], [0, -0.38, 0], 0.09, PLATE),
    cap('shinL', 'legL', [0, 0, 0], [0, -0.36, 0], 0.075, TEAL),
    box('footL', 'legL', [0, 0.04, 0.06], [0.13, 0.08, 0.26], PLATE),
  ]).concat(fan),
};

// ------------------------------------------------------------- RUSH HOUR: a cream goo sprinter with a wedge head and an orange core
const GOO = '#e2b86e', GOO2 = '#c98f45', CORE = '#ff6a10';
export const RUSH: Rig = {
  form: 'rush', height: 1.8, outline: '#3a2410',
  offsets: { hips: [0, 0.95, 0], spine: [0, 0.11, 0], chest: [0, 0.2, 0], neck: [0, 0.3, 0.02], head: [0, 0.05, 0], tail: [0, 0, -0.14],
    ...limbs({ arm: [0.24, 0.27, 0], fore: 0.28, hand: 0.26, thigh: [0.11, -0.04, 0], shin: 0.46, foot: 0.45 }) },
  parts: mirror([
    box('hips', 'body', [0, 0, 0], [0.3, 0.18, 0.22], GOO2, { gloss: true }),
    cap('spine', 'body', [0, 0, 0], [0, 0.14, 0], 0.13, GOO, { gloss: true }),
    box('chest', 'body', [0, 0.14, 0], [0.4, 0.32, 0.26], GOO, { gloss: true }),
    sph('chest', 'deco', [0, 0.13, 0.13], 0.065, '#5a2a0a', { emissive: CORE, glow: 1.0, tag: 'core' }),
    box('chest', 'deco', [0.12, 0.2, 0.132], [0.04, 0.2, 0.01], CORE, { emissive: CORE, glow: 0.4, rot: [0, 0, -25] }),
    { joint: 'head', group: 'body', shape: 'cone', a: [0, 0.08, 0.07], r: 0.12, size: [0, 0.36, 0], rot: [90, 0, 0], color: GOO, gloss: true },
    box('head', 'deco', [0, 0.11, 0.12], [0.2, 0.025, 0.06], '#141826', { emissive: CORE, glow: 0.5 }),
    cap('armL', 'armL', [0, 0, 0], [0, -0.26, 0], 0.062, GOO, { gloss: true }),
    cap('foreL', 'armL', [0, 0, 0], [0, -0.24, 0], 0.058, GOO2, { gloss: true }),
    sph('handL', 'armL', [0, -0.05, 0], 0.07, GOO, { gloss: true }),
    cap('thighL', 'legL', [0, 0, 0], [0, -0.42, 0], 0.08, GOO, { gloss: true }),
    cap('shinL', 'legL', [0, 0, 0], [0, -0.42, 0], 0.066, GOO2, { gloss: true }),
    box('footL', 'legL', [0, 0.035, 0.07], [0.11, 0.07, 0.25], GOO, { gloss: true }),
  ]).concat([
    sph('tail', 'deco', [0, 0.02, -0.06], 0.07, GOO, { gloss: true, tag: 'tail' }),
    sph('tail', 'deco', [0, 0.06, -0.2], 0.05, GOO, { gloss: true, tag: 'tail' }),
    sph('tail', 'deco', [0, 0.1, -0.31], 0.035, GOO, { gloss: true, tag: 'tail' }),
  ]),
};

export const RIGS: Record<FormId, Rig> = { human: HUMAN, brawn: BRAWN, onetwo: ONETWO, rush: RUSH, uturn: UTURN, hangtime: HANGTIME, airmail: AIRMAIL, pintsize: PINTSIZE };

/** limb segment lengths, for the crouch helper (thigh + shin, hips height) */
export function legGeom(r: Rig) { const o = r.offsets; return { T: -o.shinL![1], S: -o.footL![1], H: o.hips![1] + o.thighL![1] }; }
