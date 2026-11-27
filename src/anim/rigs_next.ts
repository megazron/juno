// Rigs for the three slice forms that are modelled but not playable yet (their frame data is the next step):
// U-TURN, HANGTIME, AIRMAIL. Same joint set as the playable forms, so the same view code poses them. The parts are
// the rough body volumes (the sizes the meshes are built around), used as the probe body once the forms join the sim.
// Rest pose faces +Z, its left is +X (as rigs.ts).
// (step 4) Owner rule: every form is a PERSON of a sapient species. The step-2 beetle, worm and kite bodies are gone;
// all three are now upright people with faces and hands, so their joints follow the playable bipeds.
import type { Rig, Part, JointName, V3 } from './rigs.ts';

const cap = (joint: JointName, group: Part['group'], a: V3, b: V3, r: number, color: string): Part => ({ joint, group, shape: 'cap', a, b, r, color });
const sph = (joint: JointName, group: Part['group'], a: V3, r: number, color: string): Part => ({ joint, group, shape: 'sph', a, r, color });
function biped(o: { hips: number; spine: number; chest: number; neck: number; head: number; arm: V3; fore: number; hand: number; thigh: V3; shin: number; foot: number; tail: V3 }): Partial<Record<JointName, V3>> {
  return {
    hips: [0, o.hips, 0], spine: [0, o.spine, 0], chest: [0, o.chest, 0], neck: [0, o.neck, 0], head: [0, o.head, 0], tail: o.tail,
    armL: o.arm, foreL: [0, -o.fore, 0], handL: [0, -o.hand, 0], armR: [-o.arm[0], o.arm[1], o.arm[2]], foreR: [0, -o.fore, 0], handR: [0, -o.hand, 0],
    thighL: o.thigh, shinL: [0, -o.shin, 0], footL: [0, -o.foot, 0], thighR: [-o.thigh[0], o.thigh[1], o.thigh[2]], shinR: [0, -o.shin, 0], footR: [0, -o.foot, 0],
  };
}
function body(c: string, w: number): Part[] {
  return [cap('hips', 'body', [0, 0, 0], [0, 0.12, 0], w * 0.8, c), cap('spine', 'body', [0, 0, 0], [0, 0.14, 0], w * 0.85, c), cap('chest', 'body', [0, 0.02, 0], [0, 0.24, 0], w, c), sph('head', 'body', [0, 0.12, 0.02], w * 0.62, c)];
}
/** (powers) arms and legs for the probes, now the three forms are in the sim: capsules down each bone, a ball hand
 *  and a box foot (the foot box gives poses.ts the foot length) */
function limbsOf(o: Partial<Record<JointName, V3>>, c: string, k: { arm: number; leg: number; foot: [number, number, number] }): Part[] {
  const out: Part[] = [];
  for (const s of ['L', 'R'] as const) {
    const g = ('arm' + s) as Part['group'], l = ('leg' + s) as Part['group'];
    const fore = -o[('fore' + s) as JointName]![1], hand = -o[('hand' + s) as JointName]![1], shin = -o[('shin' + s) as JointName]![1], foot = -o[('foot' + s) as JointName]![1];
    out.push(cap(('arm' + s) as JointName, g, [0, 0, 0], [0, -fore * 0.92, 0], k.arm, c), cap(('fore' + s) as JointName, g, [0, 0, 0], [0, -hand * 0.9, 0], k.arm * 0.85, c), sph(('hand' + s) as JointName, g, [0, -0.04, 0], k.arm * 0.95, c));
    out.push(cap(('thigh' + s) as JointName, l, [0, 0, 0], [0, -shin * 0.92, 0], k.leg, c), cap(('shin' + s) as JointName, l, [0, 0, 0], [0, -foot * 0.92, 0], k.leg * 0.78, c));
    out.push({ joint: ('foot' + s) as JointName, group: l, shape: 'box', a: [0, k.foot[1] / 2, k.foot[2] * 0.3], size: k.foot, color: c });
  }
  return out;
}

// U-TURN: a Brachin alchemist-gunner, 1.8 m to the top of the boiler. A stocky, armoured person; tail = the root of the
// U-shaped twin boiler on its back (cultural tech, a duelling still), so the pipe follows the torso.
export const UTURN: Rig = {
  form: 'uturn', height: 1.8, outline: '#0a0705',
  offsets: biped({ hips: 0.92, spine: 0.1, chest: 0.19, neck: 0.27, head: 0.07, arm: [0.25, 0.2, 0], fore: 0.29, hand: 0.25, thigh: [0.12, -0.05, 0], shin: 0.44, foot: 0.43, tail: [0, 0.5, -0.24] }),
  parts: [] as Part[],
};
UTURN.parts = [...body('#3a2418', 0.2), ...limbsOf(UTURN.offsets, '#3a2418', { arm: 0.07, leg: 0.085, foot: [0.12, 0.08, 0.26] })];

// HANGTIME: a Peripatan line-dancer, 2.05 m. Tall, long arms with glue glands at the wrists, a prehensile tail
// (tail + tail2/tail3 in the model) and two braided head-tendrils (extra bones antL0-2, antR0-2).
export const HANGTIME: Rig = {
  form: 'hangtime', height: 2.05, outline: '#07040a',
  offsets: biped({ hips: 1.0, spine: 0.12, chest: 0.22, neck: 0.3, head: 0.08, arm: [0.21, 0.22, 0], fore: 0.36, hand: 0.31, thigh: [0.1, -0.04, 0], shin: 0.48, foot: 0.48, tail: [0, -0.02, -0.14] }),
  parts: [] as Part[],
};
HANGTIME.parts = [...body('#1c1420', 0.17), ...limbsOf(HANGTIME.offsets, '#1c1420', { arm: 0.055, leg: 0.07, foot: [0.1, 0.07, 0.26] })];

// AIRMAIL: a Velai courier, 2.3 m to the top of the sail mast. Slender, hovers (the clips lift it), a sail-mantle
// rigged to the arms (it opens when they spread), a mast sail rising behind the head; tail = the mast's foot.
export const AIRMAIL: Rig = {
  form: 'airmail', height: 2.3, outline: '#04070c',
  offsets: biped({ hips: 1.02, spine: 0.11, chest: 0.21, neck: 0.29, head: 0.07, arm: [0.2, 0.22, 0], fore: 0.33, hand: 0.27, thigh: [0.095, -0.04, 0], shin: 0.5, foot: 0.47, tail: [0, 0.44, -0.16] }),
  parts: [] as Part[],
};
AIRMAIL.parts = [...body('#0e1626', 0.16), ...limbsOf(AIRMAIL.offsets, '#0e1626', { arm: 0.055, leg: 0.068, foot: [0.1, 0.07, 0.25] })];

// PINTSIZE: a Mott marksman of the garden world Dew, 8 cm tall. A stocky little person in dew-armour (beaded plates), a
// long dew lance in the hands, and the water orb, bigger than the body, riding on a yoke behind the shoulders (tail =
// the yoke: the orb follows the torso). Authored 20 times life size (1.6 m) and drawn at 1/20 (Rig.scale): see rigs.ts.
export const PINTSIZE: Rig = {
  form: 'pintsize', height: 0.08, outline: '#04090c', scale: 0.05,
  offsets: biped({ hips: 0.74, spine: 0.1, chest: 0.17, neck: 0.25, head: 0.07, arm: [0.26, 0.19, 0], fore: 0.25, hand: 0.22, thigh: [0.11, -0.04, 0], shin: 0.36, foot: 0.34, tail: [0, 0.62, -0.36] }),
  parts: [] as Part[],
};
PINTSIZE.parts = [...body('#16303a', 0.19), ...limbsOf(PINTSIZE.offsets, '#16303a', { arm: 0.065, leg: 0.08, foot: [0.12, 0.08, 0.24] }),
  { ...sph('tail', 'deco', [0, 0.1, 0], 0.4, '#7fe8d8'), tag: 'orb' } as Part];

export const NEXT_RIGS = { uturn: UTURN, hangtime: HANGTIME, airmail: AIRMAIL, pintsize: PINTSIZE };
