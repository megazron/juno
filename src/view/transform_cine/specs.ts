// The transformation cinematics: one spec per form. This file is the ONE source of their timing: the view plays it and
// tools/transform/render_sfx.py renders each form's sound bed against the same beats (tools/transform/specs_json.ts prints
// it as JSON). Change a beat here, then re-render the sound: `~/bin/heavy ~/beyond-sagittarius/.venv-tts/bin/python tools/transform/render_sfx.py`.
//
// The grammar every cinematic follows (docs/TRANSFORM_STUDY.md):
//   pull    the device beat: a macro on the clay Spindle bead, Juno pinches a green thread and draws it like a bowstring
//   fall    the room falls away: the game frame comes apart in strips that unravel into threads, leaving the loom-space
//   weave   threads stream out of the loom and weave over Juno part by part into the form's material (close-ups: hands,
//           skin/material, face, eyes), Juno's body unweaving where the new one sets
//   glimpse a memory of the person who shared the thread, in their own culture
//   hit     a hard cut on the impact
//   reveal  the new body in its pose, a low push-in, the form shouts its name
//   out     a white flash back into the game
import type { FormId } from '../../sim/moves.ts';
import type { Gesture } from '../../anim/perform.ts';
import type { JointName } from '../../anim/rigs.ts';

/** how the material sets on the body (the shader's mask, transform_cine/weave.ts) */
export type WeaveMode = 'stone' | 'glass' | 'chitin' | 'copper' | 'glue' | 'sail' | 'plain';
/** a camera shot, held until the next one starts (hard cut). Angles are degrees round the subject from its front, distances in
 *  metres for a 1.8 m subject (scaled by the subject's height; macros by its square root). */
export interface Shot {
  t: number; who: 'juno' | 'form' | 'person' | 'both'; at: JointName | 'root';
  d: [number, number]; yaw: [number, number]; h?: [number, number]; fov?: [number, number];
  /** extra look-at offset above the joint (m, unscaled) */ up?: number;
  /** roll in degrees (a canted frame) */ roll?: number;
  /** the weave's animation clock runs at this rate during the shot (slow motion of threads and particles; the beats stay fixed) */ slow?: number;
}
/** a point the weave grows from: joint, delay (0..1 of the weave), spread rate */
export interface Origin { j: JointName; delay: number }
export interface CineSpec {
  form: FormId | string;
  name: string;
  /** the people the thread came from, the person who gave it and the props of their memory (transform_cine/glimpse.ts) */
  people: string; person: string; personModel?: string; culture: Culture;
  /** seconds from the start */
  beats: { pull: number; fall: number; weave: number; glimpse: number; hit: number; out: number; end: number };
  shout: number;
  weave: { mode: WeaveMode; origins: Origin[]; edge: string; core: string; /** grain of the material (m) */ cell: number };
  /** what flies in during the weave (transform_cine/particles.ts) */
  bits: 'blocks' | 'shards' | 'bubbles' | 'steam' | 'strands' | 'wind' | 'motes';
  juno: { pull: Gesture; weave: Gesture };
  formPose: { weave: Gesture; reveal: Gesture; /** the reveal hold after the shout */ hold: Gesture };
  shots: Shot[];
  /** the loom-space tint (threads in black) */ loom: string;
  /** the sound recipe in render_sfx.py (a template form falls back to 'generic') */ sound: string;
  /** the voice shout: the text (original) and the speaker processing key in tools/transform/make_shouts.py */
  line: string; voice: string;
}
export type Culture = 'wall' | 'ring' | 'relay' | 'workshop' | 'canopy' | 'raft' | 'none';

const B = (pull: number, fall: number, weave: number, glimpse: number, hit: number, out: number, end: number) => ({ pull, fall, weave, glimpse, hit, out, end });

export const CINES: Record<string, CineSpec> = {
  // BRAWNSTONE: built course by course from the feet, like a Ttek mason sets a wall. Stone grinding, block thuds, a resonant boom.
  brawn: {
    form: 'brawn', name: 'BRAWNSTONE', people: 'the Ttek of Obb-Rhu', person: 'Hakka-Ru', personModel: 'hakka', culture: 'wall',
    beats: B(0, 1.35, 2.15, 5.6, 6.45, 8.7, 9.1), shout: 6.6,
    weave: { mode: 'stone', origins: [{ j: 'footL', delay: 0 }, { j: 'footR', delay: 0.02 }], edge: '#7dff4a', core: '#d8ffe6', cell: 0.3 },
    bits: 'blocks', juno: { pull: 'hold_wrist_up', weave: 'arms_wide' }, formPose: { weave: 'arms_wide', reveal: 'shout', hold: 'fists' },
    shots: [
      { t: 0, who: 'juno', at: 'handL', d: [0.62, 0.5], yaw: [36, 48], fov: [32, 30], up: -0.05 },
      { t: 0.72, who: 'juno', at: 'chest', d: [1.5, 1.25], yaw: [24, 14], up: 0.1 },
      { t: 1.35, who: 'juno', at: 'root', d: [4.2, 5.4], yaw: [-12, -26], h: [0.9, 1.3], up: 0.9 },
      { t: 2.15, who: 'both', at: 'footL', d: [0.7, 0.55], yaw: [40, 56], h: [0.1, 0.12], fov: [34, 34], slow: 0.6 },
      { t: 2.95, who: 'both', at: 'root', d: [3.4, 3.1], yaw: [-30, 70], h: [0.4, 1.1], up: 1.0, roll: -4 },
      { t: 3.85, who: 'form', at: 'handR', d: [0.6, 0.48], yaw: [100, 120], fov: [34, 32], slow: 0.5 },
      { t: 4.55, who: 'form', at: 'head', d: [0.62, 0.42], yaw: [8, 2], fov: [30, 26], slow: 0.35 },
      { t: 5.6, who: 'person', at: 'chest', d: [3.2, 2.7], yaw: [20, 8], up: 0.2 },
      { t: 6.45, who: 'form', at: 'root', d: [2.1, 1.75], yaw: [18, 6], h: [-0.15, -0.05], up: 1.0, fov: [40, 36] },
      { t: 7.7, who: 'form', at: 'head', d: [1.25, 1.1], yaw: [10, 4], up: 0.05, fov: [34, 32] },
    ],
    loom: '#39ff88', sound: 'brawn', line: 'BRAWNSTONE!', voice: 'brawn',
  },
  // 1-2: the striking fists first (two heats, two hits), then the chitin plates snap on cell by cell. Double punch impacts.
  onetwo: {
    form: 'onetwo', name: '1-2', people: "the Stomat'ri of Vell", person: 'Ixa Varr', personModel: 'ixa', culture: 'ring',
    beats: B(0, 1.2, 2.0, 5.3, 6.15, 8.3, 8.7), shout: 6.3,
    weave: { mode: 'chitin', origins: [{ j: 'handL', delay: 0 }, { j: 'handR', delay: 0.08 }, { j: 'chest', delay: 0.4 }, { j: 'head', delay: 0.62 }], edge: '#2dffb0', core: '#d8ffe6', cell: 0.11 },
    bits: 'bubbles', juno: { pull: 'hold_wrist_up', weave: 'fists' }, formPose: { weave: 'fists', reveal: 'guard_up', hold: 'stance' },
    shots: [
      { t: 0, who: 'juno', at: 'handL', d: [0.62, 0.5], yaw: [36, 48], fov: [30, 28] },
      { t: 0.6, who: 'juno', at: 'head', d: [0.9, 0.75], yaw: [-24, -18], up: -0.08, roll: 6 },
      { t: 1.2, who: 'juno', at: 'root', d: [3.6, 4.8], yaw: [20, 34], h: [0.6, 1.0], up: 0.8 },
      { t: 2.0, who: 'both', at: 'handL', d: [0.5, 0.42], yaw: [-40, -20], fov: [32, 30], slow: 0.5 },
      { t: 2.6, who: 'both', at: 'handR', d: [0.5, 0.42], yaw: [40, 20], fov: [32, 30], slow: 0.5, roll: -8 },
      { t: 3.2, who: 'both', at: 'chest', d: [2.4, 2.0], yaw: [150, 60], h: [0.2, 0.5], up: 0.1 },
      { t: 4.2, who: 'form', at: 'chest', d: [0.55, 0.45], yaw: [-60, -50], slow: 0.4 },
      { t: 4.7, who: 'form', at: 'head', d: [0.5, 0.36], yaw: [-6, 0], fov: [28, 24], slow: 0.3 },
      { t: 5.3, who: 'person', at: 'chest', d: [3.0, 2.6], yaw: [-24, -12], up: 0.1, roll: 4 },
      { t: 6.15, who: 'form', at: 'root', d: [1.7, 1.45], yaw: [-22, -8], h: [-0.1, 0], up: 1.0, fov: [42, 36], roll: 5 },
      { t: 7.4, who: 'form', at: 'handR', d: [0.9, 0.75], yaw: [14, 6], up: 0.05, fov: [34, 32] },
    ],
    loom: '#2dffb0', sound: 'onetwo', line: 'One, TWO!', voice: 'onetwo',
  },
  // RUSH HOUR: from the heart shard outward as fluid that sets into smoked glass. Glass ringing and a whoosh.
  rush: {
    form: 'rush', name: 'RUSH HOUR', people: 'the Rheolites of Churn', person: 'Runner Kesh', culture: 'relay',
    beats: B(0, 1.1, 1.85, 5.1, 5.95, 8.0, 8.4), shout: 6.05,
    weave: { mode: 'glass', origins: [{ j: 'chest', delay: 0 }], edge: '#b6ff3a', core: '#e4ffb0', cell: 0.2 },
    bits: 'shards', juno: { pull: 'hold_wrist_up', weave: 'look_up' }, formPose: { weave: 'look_up', reveal: 'stance', hold: 'stance' },
    shots: [
      { t: 0, who: 'juno', at: 'handL', d: [0.62, 0.5], yaw: [58, 42], fov: [30, 28] },
      { t: 0.55, who: 'juno', at: 'handR', d: [0.9, 1.4], yaw: [60, 40], up: 0.1, roll: -6 },
      { t: 1.1, who: 'juno', at: 'root', d: [5.0, 3.6], yaw: [180, 150], h: [0.4, 0.6], up: 0.8 },
      { t: 1.85, who: 'both', at: 'chest', d: [0.55, 0.42], yaw: [0, 10], fov: [30, 28], slow: 0.4 },
      { t: 2.6, who: 'both', at: 'chest', d: [2.6, 2.3], yaw: [-80, 100], h: [0.1, 0.5], up: 0.1, roll: 6 },
      { t: 3.7, who: 'form', at: 'foreR', d: [0.6, 0.5], yaw: [80, 96], slow: 0.35 },
      { t: 4.4, who: 'form', at: 'head', d: [0.5, 0.36], yaw: [12, 4], fov: [28, 24], slow: 0.3 },
      { t: 5.1, who: 'person', at: 'chest', d: [3.4, 2.6], yaw: [40, 20], up: 0.1 },
      { t: 5.95, who: 'form', at: 'root', d: [1.9, 1.5], yaw: [-30, -10], h: [-0.1, 0], up: 1.0, fov: [44, 36], roll: -6 },
      { t: 7.2, who: 'form', at: 'head', d: [0.8, 0.7], yaw: [-10, -4], fov: [32, 30] },
    ],
    loom: '#b6ff3a', sound: 'rush', line: 'RUSH HOUR!', voice: 'rush',
  },
  // U-TURN: the boiler first, on the back (it fights facing away), copper banding round the body. Steam pressure, a valve shriek.
  uturn: {
    form: 'uturn', name: 'U-TURN', people: 'the Brachin of Kettle', person: 'Guildmaster Oreth', personModel: 'oreth', culture: 'workshop',
    beats: B(0, 1.25, 2.05, 5.45, 6.3, 8.5, 8.9), shout: 6.45,
    weave: { mode: 'copper', origins: [{ j: 'chest', delay: 0 }, { j: 'handL', delay: 0.35 }, { j: 'handR', delay: 0.38 }, { j: 'head', delay: 0.6 }], edge: '#3dffa0', core: '#d8ffe6', cell: 0.09 },
    bits: 'steam', juno: { pull: 'hold_wrist_up', weave: 'cross' }, formPose: { weave: 'cross', reveal: 'turn_back', hold: 'fists' },
    shots: [
      { t: 0, who: 'juno', at: 'handL', d: [0.62, 0.5], yaw: [36, 48], fov: [32, 30] },
      { t: 0.65, who: 'juno', at: 'chest', d: [1.4, 1.2], yaw: [-20, -8], up: 0.15 },
      { t: 1.25, who: 'juno', at: 'root', d: [4.0, 5.0], yaw: [200, 180], h: [1.4, 1.6], up: 0.8 },
      { t: 2.05, who: 'both', at: 'chest', d: [0.8, 0.65], yaw: [170, 190], up: 0.3, slow: 0.5 },
      { t: 2.9, who: 'both', at: 'root', d: [3.2, 2.9], yaw: [200, 330], h: [0.3, 0.8], up: 1.0 },
      { t: 3.9, who: 'form', at: 'handR', d: [0.55, 0.45], yaw: [70, 90], slow: 0.45 },
      { t: 4.6, who: 'form', at: 'head', d: [0.5, 0.38], yaw: [-14, -4], fov: [28, 25], slow: 0.3 },
      { t: 5.45, who: 'person', at: 'chest', d: [3.0, 2.6], yaw: [160, 175], up: 0.2 },
      { t: 6.3, who: 'form', at: 'root', d: [1.9, 1.6], yaw: [-12, 6], h: [-0.1, 0], up: 1.0, fov: [42, 36] },
      { t: 7.5, who: 'form', at: 'head', d: [1.0, 0.85], yaw: [-150, -160], up: 0.1, fov: [34, 32] },
    ],
    loom: '#3dffa0', sound: 'uturn', line: 'U-TURN!', voice: 'uturn',
  },
  // HANGTIME: glue strands from the wrists, stretched along the limbs and snapping taut. Glue strands snapping taut.
  hangtime: {
    form: 'hangtime', name: 'HANGTIME', people: 'the Peripatans of Moss-Ka', person: 'Line-elder Siss', culture: 'canopy',
    beats: B(0, 1.25, 2.05, 5.4, 6.25, 8.4, 8.8), shout: 6.4,
    weave: { mode: 'glue', origins: [{ j: 'handL', delay: 0 }, { j: 'handR', delay: 0.05 }, { j: 'tail', delay: 0.3 }, { j: 'head', delay: 0.55 }], edge: '#b6ff3a', core: '#e9ffd0', cell: 0.06 },
    bits: 'strands', juno: { pull: 'hold_wrist_up', weave: 'arms_wide' }, formPose: { weave: 'arms_wide', reveal: 'hold_wrist_up', hold: 'stance' },
    shots: [
      { t: 0, who: 'juno', at: 'handL', d: [0.62, 0.5], yaw: [36, 48], fov: [30, 28], roll: 8 },
      { t: 0.65, who: 'juno', at: 'head', d: [1.0, 0.85], yaw: [30, 20] },
      { t: 1.25, who: 'juno', at: 'root', d: [3.0, 4.6], yaw: [0, 10], h: [2.6, 3.4], up: 0.6 },
      { t: 2.05, who: 'both', at: 'handL', d: [0.7, 0.55], yaw: [-70, -86], slow: 0.5 },
      { t: 2.8, who: 'both', at: 'chest', d: [2.8, 2.4], yaw: [-60, 60], h: [-0.4, 0.2], up: 0.2, roll: -6 },
      { t: 3.8, who: 'form', at: 'tail', d: [0.8, 0.6], yaw: [150, 130], slow: 0.4 },
      { t: 4.5, who: 'form', at: 'head', d: [0.55, 0.4], yaw: [16, 6], fov: [28, 25], slow: 0.3 },
      { t: 5.4, who: 'person', at: 'chest', d: [3.2, 2.8], yaw: [30, 14], h: [-0.6, -0.4], up: 0.2 },
      { t: 6.25, who: 'form', at: 'root', d: [2.0, 1.7], yaw: [26, 12], h: [-0.2, -0.1], up: 1.0, fov: [42, 36] },
      { t: 7.5, who: 'form', at: 'handL', d: [1.1, 0.95], yaw: [-20, -10], up: 0.1 },
    ],
    loom: '#22e07a', sound: 'hangtime', line: 'HANGTIME!', voice: 'hangtime',
  },
  // AIRMAIL: the mast sails unfurl from the shoulders and the mantle sweeps down to the hips. Wind and sail cracks.
  airmail: {
    form: 'airmail', name: 'AIRMAIL', people: 'the Velai of Aerie', person: 'Saro, Ennis\'s route-partner', personModel: 'ennis', culture: 'raft',
    beats: B(0, 1.3, 2.1, 5.5, 6.35, 8.6, 9.0), shout: 6.5,
    weave: { mode: 'sail', origins: [{ j: 'chest', delay: 0 }, { j: 'armL', delay: 0.12 }, { j: 'armR', delay: 0.14 }, { j: 'head', delay: 0.5 }], edge: '#a8ffcf', core: '#e8fff2', cell: 0.14 },
    bits: 'wind', juno: { pull: 'hold_wrist_up', weave: 'arms_wide' }, formPose: { weave: 'arms_wide', reveal: 'arms_wide', hold: 'look_up' },
    shots: [
      { t: 0, who: 'juno', at: 'handL', d: [0.62, 0.5], yaw: [58, 42], fov: [32, 30] },
      { t: 0.7, who: 'juno', at: 'head', d: [1.2, 0.95], yaw: [-10, 0], h: [-0.3, -0.2] },
      { t: 1.3, who: 'juno', at: 'root', d: [4.6, 6.0], yaw: [40, 60], h: [0.2, -0.2], up: 1.0 },
      { t: 2.1, who: 'both', at: 'chest', d: [1.0, 0.8], yaw: [160, 190], up: 0.4, slow: 0.5 },
      { t: 2.9, who: 'both', at: 'root', d: [3.6, 3.2], yaw: [100, 260], h: [-0.4, 0.6], up: 1.0, roll: 5 },
      { t: 4.0, who: 'form', at: 'handL', d: [0.7, 0.55], yaw: [-80, -64], slow: 0.4 },
      { t: 4.7, who: 'form', at: 'head', d: [0.55, 0.4], yaw: [4, 0], fov: [28, 25], slow: 0.3 },
      { t: 5.5, who: 'person', at: 'chest', d: [3.8, 3.2], yaw: [-30, -14], h: [0.4, 0.3], up: 0.3 },
      { t: 6.35, who: 'form', at: 'root', d: [2.2, 1.8], yaw: [0, 8], h: [-0.3, -0.2], up: 1.0, fov: [46, 38] },
      { t: 7.6, who: 'form', at: 'head', d: [1.0, 0.85], yaw: [16, 8], up: 0.1 },
    ],
    loom: '#a8ffcf', sound: 'airmail', line: 'AIRMAIL!', voice: 'airmail',
  },
};

/** the template for a form that has no spec yet (the nine new forms): the shared beats, a plain weave from the chest out,
 *  motes, the generic sound bed and the name. Copy it into CINES[form] and give it its own material, bits, shots and sound
 *  (docs/TRANSFORM_STUDY.md "Adding a form"). */
export function templateSpec(form: string, name: string): CineSpec {
  const s = CINES.rush;
  return {
    ...s, form, name, people: '', person: '', personModel: undefined, culture: 'none',
    weave: { mode: 'plain', origins: [{ j: 'chest', delay: 0 }, { j: 'handL', delay: 0.2 }, { j: 'handR', delay: 0.22 }, { j: 'head', delay: 0.5 }], edge: '#39ff88', core: '#d8ffe6', cell: 0.15 },
    bits: 'motes', juno: { pull: 'hold_wrist_up', weave: 'arms_wide' }, formPose: { weave: 'arms_wide', reveal: 'shout', hold: 'fists' },
    shots: s.shots.map((x) => ({ ...x })), loom: '#39ff88', sound: 'generic', line: name + '!', voice: 'generic',
  };
}
export function cineFor(form: string, name: string): CineSpec { return CINES[form] ?? templateSpec(form, name); }
export const CINE_FORMS = Object.keys(CINES);
