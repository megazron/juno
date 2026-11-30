// The story mode (docs/CAMPAIGN.md): levels made of stages (an arena layout in the yard's 36 x 36 m) and beats
// (cutscenes, waves, puzzles, Kinship Trials, set pieces, bosses). Pure and deterministic like the sim: the runner is
// stepped once per sim frame, reads the sim, changes it, and emits events the view turns into cameras, captions,
// voices and music cues. Region 1 is built: 1-1 Low Tide, 1-2 Kiln Row, 1-3 Twelve Chimneys.
import type { Sim, Box, EKind, Enemy, SimEvent, EAttack } from './sim.ts';
import { EATK } from './sim.ts';
import type { FormId } from './moves.ts';
import type { Prop, PropKind } from './powers.ts';
import type { Gesture } from '../anim/perform.ts';

// ------------------------------------------------------------------ data
export interface Line { who: string; text: string; id: string }
/** a cutscene shot: the camera moves from `from` to `to` looking at `look`; a line is spoken over it; `act` runs on its
 *  first frame (sim side, deterministic). Camera modes: world points (default); rel: offsets in the player's frame;
 *  ots: over the shoulder of `who` towards `look` (from/to = [side, up from the head, back] metres, scaled by the actor's
 *  height); cu: a close-up of `who` (from/to = [side, up from the face, distance in front]). look: a point, 'player',
 *  'boss', 'npc', 'face:<who>' (that actor's head), 'wrist' (Juno's Spindle hand), 'light' (the falling courier in the
 *  cold open) or 'screen' (Sevh's broadcast). cast: the acting (view only, src/anim/perform.ts): each actor's gesture
 *  and eye line, from frame `at` of the shot. */
export type Who = 'juno' | 'npc' | 'ennis' | 'boss' | 'sevh';
export type Look = number[] | 'player' | 'boss' | 'npc' | 'wrist' | 'light' | 'screen' | `face:${Who}`;
export interface Cast { who: Who; g?: Gesture; look?: Look | null; at?: number }
export interface Shot { f: number; from: number[]; to: number[]; look: Look; rel?: boolean; mode?: 'ots' | 'cu'; who?: Who; line?: Line; fov?: number; slow?: number; act?: (s: Sim, r: Runner) => void; flash?: boolean; letter?: boolean; cast?: Cast[] }
export interface Cut { id: string; shots: Shot[]; music?: string }

export type Beat =
  | { k: 'cut'; id: string }
  | { k: 'say'; lines: Line[] }
  | { k: 'goal'; text: string }
  | { k: 'allow'; forms: FormId[] }
  | { k: 'form'; form: FormId; hint: string }
  | { k: 'wave'; spawn: Spawn[]; hint?: string; all?: boolean }
  | { k: 'free'; hint: string; n: number }
  | { k: 'puzzle'; props: PropKind[]; hint: string; help?: string; opens?: string; /** per pending prop, its own hint */ steps?: Partial<Record<PropKind, string>>; /** Pip's notebook hints, shown after 15 s and 30 s stuck */ pip?: string[] }
  | { k: 'reach'; x: number; z: number; r: number; hint: string; within?: number; fail?: string; pip?: string[] }
  | { k: 'trial'; id: string; form: FormId; person: string; npc: [number, number, number]; goal: string; count: (ev: SimEvent, s: Sim) => number; need: number; spawn?: Spawn[] }
  | { k: 'set'; id: 'bigwave' | 'chimney'; f: number; hint: string }
  | { k: 'boss'; id: string }
  | { k: 'stage'; layout: (s: Sim) => void; at: [number, number, number] }
  | { k: 'unlock'; form: FormId; person: string };
export interface Spawn { kind: EKind; x: number; z: number; boss?: string; delay?: number }
export interface Pickup { kind: 'page' | 'knot'; x: number; y: number; z: number; need?: string; got?: boolean; stage: number }
export interface Level { id: string; name: string; region: string; world: 'ferry' | 'kilnworks'; goal: string; forms: FormId[]; beats: Beat[]; pages: Omit<Pickup, 'kind'>[]; knots: Omit<Pickup, 'kind'>[]; tilt?: boolean }

// ------------------------------------------------------------------ layout helpers
const box = (x0: number, x1: number, z0: number, z1: number, top: number, look: string, ex: Partial<Box> = {}): Box => ({ x0, x1, z0, z1, top, name: look, look, ...ex } as Box);
function clearStage(s: Sim, boxes: Box[], o: { water?: { x0: number; x1: number; z0: number; z1: number }[]; anchors?: { x: number; y: number; z: number }[]; props?: [PropKind, number, number, number, Partial<Prop>?][] } = {}) {
  s.enemies = []; s.respawnQ = []; s.lastWave = []; s.projs = []; s.shots = []; s.zones = []; s.traps = []; s.bubbles = []; s.tethers = [];
  s.boxes = boxes.map((b) => ({ ...b }));
  s.water = (o.water ?? []).map((w) => ({ ...w }));
  s.anchors = (o.anchors ?? []).map((a) => ({ ...a }));
  s.props = [];
  for (const [kind, x, y, z, ex] of o.props ?? []) {
    s.props.push({ id: s.nextId++, kind, x, y, z, on: false, t: kind === 'keyhole' ? 100 : 0, hint: '', ...(ex ?? {}) });
    if (kind === 'gate') s.boxes.push({ x0: x - 1.4, x1: x + 1.4, z0: z - 0.3, z1: z + 0.3, top: 2.6, name: 'rubble gate', kind: 'rubble', dyn: true });
  }
}
const deckEdge = (): Box[] => [];

// 1-1, stage A: the car deck. Containers and cargo as cover; the cargo door (a rubble gate) leads aft to the wheelhouse stairs.
function deckA(s: Sim) {
  clearStage(s, [
    box(-16, -11, -6, 0, 2.6, 'container'), box(-16, -11, 2, 8, 2.6, 'container'), box(11, 16, -10, -4, 2.6, 'container'),
    box(-4, -1.5, 6, 8, 1.1, 'crate'), box(4, 6, -2, 0, 1.6, 'crate'), box(1.4, 18, -16.6, -15.4, 2.6, 'bulkhead'), box(-18, -1.4, -16.6, -15.4, 2.6, 'bulkhead'),
    box(13.5, 16.5, 4, 7, 4.2, 'lifeboat'),
  ], { props: [['gate', 0, 1.3, -16], ['lever', 7.5, 1.6, -15.2]] });
}
// 1-1, stage B: the wheelhouse deck: open, with the funnel and the wheelhouse (where the Alpha comes down)
function deckB(s: Sim) {
  clearStage(s, [box(-4, 4, -18, -12, 4.2, 'wheelhouse'), box(9, 12, -6, -3, 6, 'funnel'), box(-14, -11, 4, 7, 1.2, 'winch'), box(10, 13, 9, 11, 1.0, 'crate')]);
}
// 1-2, stage A: the brick yard in the storm (Hakka-Ru's memory, then Kiln Row): soil and rubble, a rubble gate north
function kilnA(s: Sim) {
  clearStage(s, [box(-18, -10, -18, -14, 3.2, 'kiln'), box(10, 18, -18, -14, 3.2, 'kiln'), box(-6, -3, 4, 6, 1.0, 'pallet'), box(5, 7, 6, 9, 1.6, 'pallet'), box(-18, -1.4, -14.6, -13.4, 2.6, 'brickwall'), box(1.4, 18, -14.6, -13.4, 2.6, 'brickwall')],
    { props: [['gate', 0, 1.3, -14]] });
}
// 1-2, stage B: the clay pits: a flooded pit across the middle; the gong on the far side stops the conveyor
function kilnB(s: Sim) {
  clearStage(s, [box(-18, -12, -2, 2, 1.2, 'conveyor'), box(12, 18, -2, 2, 1.2, 'conveyor'), box(-3, 3, -18, -15, 2.0, 'kiln'),
    // (puzzles) behind you as you come in: the kiln tunnel to the foreman's yard, closed by a shutter on a counterweight
    box(-9, -1.5, 15, 18, 3.6, 'kiln'), box(1.5, 9, 15, 18, 3.6, 'kiln'), box(-1.5, 1.5, 14.8, 15.2, 3.6, 'shutter', { name: 'shutter' }), box(-1.5, 1.5, 17.4, 18, 3.6, 'kiln')],
    { water: [{ x0: -12, x1: 12, z0: -3, z1: 3 }], props: [['gong', 0, 2.0, -10], ['plate', 9, 0, 8]] });
}
// 1-2, stage C: the foreman's yard: pallets as cover, the kiln wall to plough him into
function kilnC(s: Sim) {
  clearStage(s, [box(-18, 18, -18, -16, 3.6, 'kiln'), box(-8, -6, 0, 3, 1.2, 'pallet'), box(6, 8, -4, -1, 1.2, 'pallet')]);
}
// 1-3, stage A: the boiler house and the flooded clay pit; a steam valve opens the gate; a pressure plate across the water
function chimA(s: Sim) {
  clearStage(s, [box(-18, -12, 10, 18, 3.6, 'boiler'), box(-18, -1.6, -12.6, -11.4, 3.0, 'brickwall'), box(1.6, 18, -12.6, -11.4, 3.0, 'brickwall'), box(-1.6, 1.6, -12.6, -11.4, 3.0, 'steamgate', { name: 'steam gate' })],
    { water: [{ x0: -10, x1: 10, z0: -6, z1: 2 }], props: [['valve', -12.6, 1.0, 6], ['plate', 0, 0, -8.5]] });
}
// 1-3, stage B: the falling chimney: a wide flooded pit; the chimney comes down across it as a bridge
function chimB(s: Sim) {
  clearStage(s, [box(-18, -2, -18, -15, 2.0, 'kiln'), box(2, 18, -18, -15, 2.0, 'kiln')], { water: [{ x0: -18, x1: 18, z0: -10, z1: 6 }] });
}
// 1-3, stage C: the chimney tops: a ring of four chimney stacks round a flat roof (Corr's arena)
function chimC(s: Sim) {
  clearStage(s, [box(-18, -15.5, -18, -15.5, 3.0, 'stack'), box(15.5, 18, -18, -15.5, 3.0, 'stack'), box(-18, -15.5, 15.5, 18, 3.0, 'stack'), box(15.5, 18, 15.5, 18, 3.0, 'stack'), box(-3, 3, -18, -16.5, 1.2, 'parapet')]);
}
// The Mott's trial (PINTSIZE): a locked store with a keyhole at the foot of its door, a stone trough inside (the water scale),
// a pressure plate in the yard that an 8 cm marksman cannot weigh down, a water channel to harvest from
function mottA(s: Sim) {
  clearStage(s, [box(4, 4.4, -10, -4, 3, 'brickwall'), box(11.6, 12, -10, -4, 3, 'brickwall'), box(4, 12, -10, -9.6, 3, 'brickwall'), box(4, 7.4, -4.4, -4, 3, 'brickwall'), box(8.6, 12, -4.4, -4, 3, 'brickwall'),
    box(7.4, 8.6, -4.4, -4, 3, 'shutter', { name: 'store door' }), box(-6, -3, 4, 6, 1.0, 'pallet'), box(-18, -1.4, -14.6, -13.4, 2.6, 'brickwall'), box(1.4, 18, -14.6, -13.4, 2.6, 'brickwall'), box(-1.4, 1.4, -14.6, -13.4, 2.6, 'shutter', { name: 'mott gate' })],
    { water: [{ x0: -13, x1: -10, z0: 1, z1: 8 }], props: [['keyhole', 8, 0, -3.85, { tx: 8, tz: -5.3 }], ['trough', 8, 0, -8, { fill: 0 }], ['plate', -6, 0, -3]] });
}
export const LAYOUTS = { mottA, deckA, deckB, kilnA, kilnB, kilnC, chimA, chimB, chimC };
void deckEdge;

// ------------------------------------------------------------------ the lines (original; voiced by tools/vo/make_vo.py)
const L = (id: string, who: string, text: string): Line => ({ id, who, text });
export const SPEAKERS: Record<string, { name: string; color: string; voice: string }> = {
  juno: { name: 'JUNO', color: '#39ff88', voice: 'juno' }, mum: { name: 'ADA (MUM)', color: '#d8e6f2', voice: 'mum' },
  ennis: { name: 'ENNIS', color: '#9dd8ff', voice: 'ennis' }, sevh: { name: 'PRIME CONSERVATOR SEVH', color: '#e0b25a', voice: 'sevh' },
  hakka: { name: 'HAKKA-RU', color: '#7dff4a', voice: 'hakka' }, ixa: { name: 'IXA VARR', color: '#2dffb0', voice: 'ixa' },
  oreth: { name: 'GUILDMASTER ORETH', color: '#3dffa0', voice: 'oreth' }, brack: { name: 'FOREMAN BRACK', color: '#bfe8e2', voice: 'brack' },
  pim: { name: 'PIM OF THE MOTT', color: '#7fe8d8', voice: 'pim' },
  corr: { name: 'VARNISH KNIGHT CORR', color: '#e0b25a', voice: 'corr' }, halcyon: { name: 'HALCYON P.A.', color: '#c9c9c9', voice: 'halcyon' },
};

// ------------------------------------------------------------------ cutscenes
const P = (x: number, y: number, z: number) => [x, y, z];
// (region-1 polish) every shot is staged: the actors have gestures and eye lines (perform.ts), the cameras frame faces and
// two-shots by the actors' own heads (ots, cu, face:<who>) instead of fixed points, so a big form or a boss that moved is
// still in frame. Juno kneels by Ennis on the car deck at (0, 1.6), facing +x; Ennis lies with the head towards him.
export const CUTS: Record<string, Cut> = {
  // 1-1 cold open: the storm, the light that falls out of the cloud, Ennis, the Spindle
  cold_open: { id: 'cold_open', music: 'cold_open', shots: [
    { f: 220, from: P(36, 15, 46), to: P(22, 9, 30), look: P(0, 1.5, 0), letter: true, fov: 40, line: L('c1', 'mum', 'Juno. Homework. Not the window. The swell is getting up and I need you below.'),
      cast: [{ who: 'juno', g: 'look_up', look: [60, 48, -30] }] },
    { f: 170, from: P(-0.8, 0.15, 2.1), to: P(-0.6, 0.05, 1.7), mode: 'ots', who: 'juno', look: 'light', letter: true, fov: 50, line: L('c2', 'juno', 'Mum. There is something in the cloud. It is falling. It is falling towards us.'),
      cast: [{ who: 'juno', g: 'look_up', look: 'light' }, { who: 'juno', g: 'point', look: 'light', at: 50 }, { who: 'juno', g: 'flinch', look: 'light', at: 140 }] },
    { f: 150, from: P(0.1, 0.95, 4.6), to: P(0.25, 0.8, 3.8), look: P(1.0, 0.45, 1.6), letter: true, flash: true, fov: 40, act: (s, r) => { s.p.b.x = 0; s.p.b.z = 1.6; s.p.b.yaw = Math.PI / 2; r.ennis(s, true); }, line: L('c3', 'ennis', 'Your arm. Give me your arm. There is no time to be afraid.'),
      cast: [{ who: 'juno', g: 'flinch', look: 'face:ennis' }, { who: 'juno', g: 'kneel_over', look: 'face:ennis', at: 40 }, { who: 'ennis', g: 'lie', look: null }, { who: 'ennis', g: 'lie_reach', look: null, at: 30 }] },
    // (review of the f1 clip) both of these showed Juno's back and hood: no face in the two shots the face rig was built for.
    // Now from the other side, low on the deck: both faces in profile here, then Juno's face from where Ennis lay
    { f: 190, from: P(0.55, 0.55, -0.7), to: P(0.75, 0.5, -0.35), look: P(0.75, 0.5, 1.6), letter: true, fov: 40, line: L('c4', 'ennis', 'Do not let them keep us. Whatever they promise you. Do not let them keep us.'),
      cast: [{ who: 'juno', g: 'kneel_over', look: 'face:ennis' }, { who: 'ennis', g: 'lie_reach', look: null }, { who: 'ennis', g: 'lie', look: null, at: 120 }] },
    { f: 120, from: P(1.0, 0.8, 2.7), to: P(0.8, 0.72, 2.4), look: 'wrist', letter: true, fov: 26,
      cast: [{ who: 'juno', g: 'kneel_wrist', look: 'wrist' }] },
    // (review of the g1 clip: from 0.4 m up this showed the crown of his bowed head. The lens is on the deck now and his eyes are on where Ennis's face was)
    // (p1 on the GPU: with his eyes on a point on the deck the head still bowed until only the crown showed. His eye line is now
    // on the deck two metres off at knee height, so the head stays near level, and the lens is in front of him, a little below his eyes)
    // (seen on the GPU twice more: still the crown from any side. It was the pose, not the lens: bent over him, spine, chest, head and the eye line add up to more than a right angle. For this line he kneels upright and looks at where the face was, and the lens is low on that side)
    // (p2 on the GPU: his face read, but from below the frame was half storm sky; at his eye height (q2) the bowed head hid
    // his face again. A little below the eyes and tighter: the face reads and the frame above him is shorter)
    { f: 150, from: P(1.55, 0.64, 1.3), to: P(1.4, 0.66, 1.42), look: 'face:juno', letter: true, fov: 25, act: (s, r) => { r.ennis(s, false); }, line: L('c5', 'juno', 'Hey. Hey, stay with me. Please.'),
      cast: [{ who: 'juno', g: 'kneel', look: [2.6, 0.85, 1.45] }, { who: 'juno', g: 'kneel_hurt', look: [3.0, 0.8, 1.6], at: 110 }] },
  ] },
  first_transform: { id: 'first_transform', music: 'transform', shots: [
    { f: 130, from: P(0.7, 0.2, 2.2), to: P(0.55, 0.15, 1.8), mode: 'ots', who: 'juno', look: 'face:boss', letter: true, fov: 46, line: L('t1', 'juno', 'It turned him into glass. It is coming for the next one.'),
      cast: [{ who: 'juno', g: 'guard_up', look: 'face:boss' }] },
    { f: 160, from: P(0.35, 0.05, 1.3), to: P(0.25, 0.0, 1.0), mode: 'cu', who: 'juno', look: 'face:juno', letter: true, fov: 38, line: L('t2', 'juno', 'Okay. Whatever you are. Show me.'),
      cast: [{ who: 'juno', g: 'hold_wrist_up', look: 'wrist' }, { who: 'juno', g: 'fists', look: 'face:boss', at: 95 }] },
  ] },
  building: { id: 'building', shots: [
    { f: 150, from: P(0.9, -0.2, 2.1), to: P(0.65, -0.28, 1.6), mode: 'cu', who: 'juno', look: 'face:juno', slow: 0.6, fov: 46, line: L('t3', 'juno', 'I am a building. I am a building with fists.'),
      cast: [{ who: 'juno', g: 'wrist', look: 'wrist' }, { who: 'juno', g: 'arms_wide', look: null, at: 45 }, { who: 'juno', g: 'shout', look: 'face:boss', at: 100 }] },
  ] },
  alpha_intro: { id: 'alpha_intro', music: 'boss_intro', shots: [
    { f: 130, from: P(9, 2.5, 3), to: P(6, 4.5, -2), look: P(0, 4.6, -15), letter: true, fov: 44, line: L('a1', 'halcyon', 'Remain still. Preservation is in progress. Remain still.'),
      cast: [{ who: 'juno', g: 'guard_up', look: [0, 5, -15] }] },
    { f: 150, from: P(1.2, 0.5, 2.6), to: P(0.9, 0.35, 2.2), mode: 'ots', who: 'juno', look: 'face:boss', letter: true, slow: 0.5, fov: 40, line: L('a2', 'juno', 'That one is bigger. That one is a lot bigger.'),
      cast: [{ who: 'juno', g: 'guard_up', look: 'face:boss' }] },
  ] },
  alpha_down: { id: 'alpha_down', music: 'boss_defeat', shots: [
    { f: 150, from: P(1.3, 0.6, 2.4), to: P(1.0, 0.5, 2.0), mode: 'ots', who: 'juno', look: 'face:boss', letter: true, slow: 0.35, fov: 40, line: L('a3', 'juno', 'Stay down. Please just stay down.'),
      cast: [{ who: 'juno', g: 'slump', look: 'face:boss' }] },
  ] },
  docked: { id: 'docked', shots: [
    { f: 200, from: P(-10, 8, 20), to: P(-16, 12, 30), look: 'player', letter: true, fov: 44, line: L('d1', 'mum', 'We are alongside. Everyone off. Juno. Juno, where are you? Answer me.'),
      cast: [{ who: 'juno', g: 'look_up', look: [-30, 8, 40] }] },
    // the thread lets go: he answers his mum as himself
    { f: 170, from: P(0.3, 0.05, 1.25), to: P(0.22, 0.0, 1.0), mode: 'cu', who: 'juno', look: 'face:juno', letter: true, fov: 38, act: (s) => { if (s.p.form !== 'human') s.forceHuman(false); }, line: L('d2', 'juno', 'Here. I am here. I am fine. I am not fine.'),
      cast: [{ who: 'juno', g: 'hand_chest', look: [-30, 3, 40] }, { who: 'juno', g: 'slump', look: null, at: 100 }] },
  ] },
  // 1-2
  // the Mott's trial: Pim is 8 cm tall, so the camera goes down to the cobbles for her and Juno kneels to listen
  pim: { id: 'pim', music: 'memory', shots: [
    { f: 190, from: P(1.9, 0.75, 10.9), to: P(1.6, 0.6, 10.5), look: 'face:npc', letter: true, fov: 34, act: (s) => { s.p.b.x = 0.6; s.p.b.z = 9.5; s.p.b.yaw = Math.PI; }, line: L('pm1', 'pim', 'Down here. Lower. You are very loud for someone asking to be small.'),
      cast: [{ who: 'juno', g: 'look_up', look: [0.6, 3, 5] }, { who: 'juno', g: 'kneel', look: 'face:npc', at: 60 }, { who: 'npc', g: 'point', look: 'face:juno' }] },
    { f: 200, from: P(0.98, 0.13, 8.8), to: P(0.92, 0.1, 8.68), look: P(0.6, 0.035, 8.2), letter: true, fov: 18, line: L('pm2', 'pim', 'A Mott does not hit hard. A Mott waits. Three shots, each one where it is weak. Show me you can wait.'),
      cast: [{ who: 'npc', g: 'lecture', look: 'face:juno' }, { who: 'npc', g: 'cross', look: 'face:juno', at: 110 }, { who: 'juno', g: 'kneel', look: 'face:npc' }] },
  ] },
  pim_done: { id: 'pim_done', music: 'memory', shots: [
    { f: 200, from: P(1.0, 0.14, 8.85), to: P(0.93, 0.1, 8.7), look: 'face:npc', letter: true, fov: 18, line: L('pm3', 'pim', 'There. Nobody saw you, and it is done. That is all we ever were. Take the shape, and take the patience with it.'),
      cast: [{ who: 'npc', g: 'hand_chest', look: 'face:juno' }, { who: 'npc', g: 'bow', look: 'face:juno', at: 130 }] },
  ] },
  hakka: { id: 'hakka', music: 'memory', shots: [
    { f: 170, from: P(1.6, 0.6, 3.4), to: P(1.3, 0.5, 2.9), mode: 'ots', who: 'juno', look: 'face:npc', letter: true, fov: 42, line: L('h1', 'hakka', 'You wear my thread, small one. Then you will build with my crew, or you will not wear it.'),
      cast: [{ who: 'npc', g: 'point', look: 'face:juno' }, { who: 'npc', g: 'cross', look: 'face:juno', at: 90 }, { who: 'juno', g: 'none', look: 'face:npc' }] },
    { f: 150, from: P(0.5, 0.1, 2.6), to: P(0.35, 0.05, 2.1), mode: 'cu', who: 'npc', look: 'face:npc', letter: true, fov: 38, line: L('h2', 'hakka', 'The storm is coming. Raise three walls. No one builds alone.'),
      cast: [{ who: 'npc', g: 'lecture', look: 'face:juno' }, { who: 'npc', g: 'arms_wide', look: 'face:juno', at: 80 }] },
  ] },
  hakka_done: { id: 'hakka_done', music: 'memory', shots: [
    { f: 160, from: P(1.4, 0.5, 3.0), to: P(1.1, 0.4, 2.5), mode: 'ots', who: 'juno', look: 'face:npc', letter: true, fov: 40, line: L('h3', 'hakka', 'Good. The wall holds because you held it. Go. The roof is yours to give now.'),
      cast: [{ who: 'npc', g: 'hand_chest', look: 'face:juno' }, { who: 'npc', g: 'bow', look: null, at: 100 }, { who: 'juno', g: 'bow', look: null, at: 115 }] },
  ] },
  kiln_row: { id: 'kiln_row', shots: [
    // (review of the 1-2 clip) this was three seconds of an empty yard wall from a crane height. Now from behind the hero's
    // shoulder, low, looking up the kiln row at the stacks and the storm while the voice comes down from the works
    { f: 170, from: P(1.3, -0.45, 3.4), to: P(1.0, -0.5, 2.9), mode: 'ots', who: 'juno', look: P(0, 9, -17), letter: true, fov: 38, line: L('k1', 'halcyon', 'Halcyon Preserves thanks the Kilnworks for its cooperation. These kilns will be kept, perfectly, forever.'),
      cast: [{ who: 'juno', g: 'none', look: [0, 4, -16] }] },
    { f: 130, from: P(0.5, -0.2, 2.2), to: P(0.35, -0.25, 1.8), mode: 'cu', who: 'juno', look: 'face:juno', letter: true, fov: 40, line: L('k2', 'juno', 'Forever. They keep saying forever. Like it is a gift.'),
      cast: [{ who: 'juno', g: 'fists', look: [0, 4, -16] }] },
  ] },
  ixa: { id: 'ixa', music: 'memory', shots: [
    { f: 160, from: P(1.2, 0.4, 2.8), to: P(0.9, 0.3, 2.3), mode: 'ots', who: 'juno', look: 'face:npc', letter: true, fov: 42, line: L('i1', 'ixa', 'A boy in a borrowed body. In my ring there are rules. Strike the bubble. Never the face.'),
      cast: [{ who: 'npc', g: 'stance', look: 'face:juno' }, { who: 'npc', g: 'lecture', look: 'face:juno', at: 70 }, { who: 'juno', g: 'none', look: 'face:npc' }] },
    { f: 150, from: P(0.4, 0.05, 1.7), to: P(0.3, 0.0, 1.35), mode: 'cu', who: 'npc', look: 'face:npc', letter: true, fov: 36, line: L('i2', 'ixa', 'Take their blow in your stance, and give it back. Three times. Then we will talk.'),
      cast: [{ who: 'npc', g: 'guard_up', look: 'face:juno' }, { who: 'npc', g: 'stance', look: 'face:juno', at: 90 }] },
  ] },
  ixa_done: { id: 'ixa_done', music: 'memory', shots: [
    { f: 150, from: P(0.4, 0.05, 1.7), to: P(0.3, 0.0, 1.4), mode: 'cu', who: 'npc', look: 'face:npc', letter: true, fov: 36, line: L('i3', 'ixa', 'Discipline. You have a little. Carry my thread like a champion, or give it back.'),
      cast: [{ who: 'npc', g: 'cross', look: 'face:juno' }, { who: 'npc', g: 'bow', look: null, at: 100 }] },
  ] },
  brack_intro: { id: 'brack_intro', music: 'boss_intro', shots: [
    { f: 160, from: P(0.6, 0.0, 3.2), to: P(0.4, -0.05, 2.6), mode: 'cu', who: 'boss', look: 'face:boss', letter: true, fov: 40, line: L('b1', 'brack', 'You are trespassing on a preservation site, son. Step away from the kiln and nobody gets varnished.'),
      cast: [{ who: 'juno', g: 'stance', look: 'face:boss' }] },
    { f: 120, from: P(0.4, 0.0, 1.5), to: P(0.3, -0.02, 1.2), mode: 'cu', who: 'juno', look: 'face:juno', letter: true, fov: 38, line: L('b2', 'juno', 'You first.'),
      cast: [{ who: 'juno', g: 'guard_up', look: 'face:boss' }] },
  ] },
  brack_down: { id: 'brack_down', music: 'boss_defeat', shots: [
    { f: 150, from: P(1.3, 0.5, 2.6), to: P(1.0, 0.4, 2.2), mode: 'ots', who: 'juno', look: 'face:boss', letter: true, slow: 0.4, fov: 40, line: L('b3', 'brack', 'They will send someone who is not paid by the hour.'),
      cast: [{ who: 'juno', g: 'slump', look: 'face:boss' }] },
  ] },
  // 1-3
  oreth: { id: 'oreth', music: 'memory', shots: [
    { f: 170, from: P(1.4, 0.5, 3.0), to: P(1.1, 0.4, 2.5), mode: 'ots', who: 'juno', look: 'face:npc', letter: true, fov: 42, line: L('o1', 'oreth', 'Back to back, boy. Facing a man in a duel is an insult where I come from. Trust the one behind you.'),
      cast: [{ who: 'npc', g: 'arms_wide', look: 'face:juno' }, { who: 'npc', g: 'turn_back', look: null, at: 100 }, { who: 'juno', g: 'none', look: 'face:npc' }] },
    { f: 140, from: P(0.4, 0.05, 1.7), to: P(0.3, 0.0, 1.4), mode: 'cu', who: 'npc', look: 'face:npc', letter: true, fov: 36, line: L('o2', 'oreth', 'They will come at our backs. Turn the boiler on them. Four clean shots.'),
      cast: [{ who: 'npc', g: 'point', look: [-6, 1.2, 4] }, { who: 'npc', g: 'lecture', look: 'face:juno', at: 70 }] },
  ] },
  oreth_done: { id: 'oreth_done', music: 'memory', shots: [
    { f: 150, from: P(0.4, 0.05, 1.8), to: P(0.3, 0.0, 1.45), mode: 'cu', who: 'npc', look: 'face:npc', letter: true, fov: 36, line: L('o3', 'oreth', 'Ha. You mix like a first-year and you fire like a guildsman. Take the recipe. Take the thread.'),
      cast: [{ who: 'npc', g: 'arms_wide', look: 'face:juno' }, { who: 'npc', g: 'offer', look: 'face:juno', at: 80 }] },
  ] },
  chimney: { id: 'chimney', music: 'setpiece', shots: [
    { f: 150, from: P(10, 4, 10), to: P(6, 10, 4), look: P(0, 14, -16), letter: true, fov: 46, line: L('ch1', 'juno', 'The chimney. They have cut the chimney. It is coming down.'),
      cast: [{ who: 'juno', g: 'point', look: [0, 14, -16] }, { who: 'juno', g: 'flinch', look: [0, 8, -16], at: 100 }] },
  ] },
  // 1-3: the Kite Drones come down out of the cloud over the flooded pit (no line: the storm and their rotors carry it)
  kites: { id: 'kites', music: 'boss_intro', shots: [
    { f: 110, from: P(0.9, -0.5, 2.6), to: P(0.5, -0.35, 1.7), mode: 'cu', who: 'boss', look: 'face:boss', letter: true, slow: 0.5, fov: 34,
      act: (s) => { for (const [x, z, y] of [[-3.5, 5.5, 2.6], [5.5, 3, 4.2]]) { const e = s.spawn('kite', x, z, false); e.b.y = y; e.b.ground = false; e.b.yaw = Math.atan2(s.p.b.x - x, s.p.b.z - z); } },
      cast: [{ who: 'juno', g: 'look_up', look: 'face:boss' }] },
    { f: 100, from: P(-0.7, 0.2, 2.0), to: P(-0.55, 0.15, 1.7), mode: 'ots', who: 'juno', look: 'face:boss', letter: true, fov: 44,
      cast: [{ who: 'juno', g: 'look_up', look: 'face:boss' }, { who: 'juno', g: 'guard_up', look: 'face:boss', at: 45 }] },
  ] },
  corr_intro: { id: 'corr_intro', music: 'boss_intro', shots: [
    // (review of the 1-3 clip) he was a small dark figure in a wide yard: closer, lower, looking up at the mask
    // (the lens is on his off-hand side: from the other side the staff he carries stood across his mask)
    { f: 170, from: P(-0.7, -0.22, 2.0), to: P(-0.55, -0.25, 1.6), mode: 'cu', who: 'boss', look: 'face:boss', letter: true, slow: 0.6, fov: 36, line: L('v1', 'corr', 'The Conservator sends her regards to the thief who wears the Spindle. I am to keep you, child. Gently, if you allow it.'),
      cast: [{ who: 'juno', g: 'stance', look: 'face:boss' }] },
    { f: 130, from: P(0.4, 0.0, 1.5), to: P(0.3, -0.02, 1.2), mode: 'cu', who: 'juno', look: 'face:juno', letter: true, fov: 38, line: L('v2', 'juno', 'I do not allow it.'),
      cast: [{ who: 'juno', g: 'fists', look: 'face:boss' }] },
  ] },
  corr_down: { id: 'corr_down', music: 'boss_defeat', shots: [
    { f: 170, from: P(1.3, 0.5, 2.6), to: P(1.0, 0.4, 2.2), mode: 'ots', who: 'juno', look: 'face:boss', letter: true, slow: 0.3, fov: 40, line: L('v3', 'corr', 'You do not understand what you are breaking. She will show you.'),
      cast: [{ who: 'juno', g: 'none', look: 'face:boss' }] },
  ] },
  brand: { id: 'brand', music: 'brand', shots: [
    { f: 160, from: P(0, 6, 14), to: P(0, 5.6, 9), look: 'screen', letter: true, fov: 40, line: L('s1', 'sevh', 'Citizens of Saltmarrow. Something has been stolen from all of us. Something that keeps you safe.'),
      cast: [{ who: 'sevh', g: 'hand_chest', look: null }, { who: 'juno', g: 'look_up', look: 'screen' }] },
    { f: 190, from: P(0, 6, 6), to: P(0, 6, 2.5), look: 'screen', letter: true, fov: 34, line: L('s2', 'sevh', 'Our archive knows him by an old name. Juno. Destroyer of the Universe.'),
      cast: [{ who: 'sevh', g: 'offer', look: null }, { who: 'sevh', g: 'point', look: null, at: 110 }] },
    { f: 170, from: P(0.35, 0.05, 1.3), to: P(0.25, 0.0, 1.05), mode: 'cu', who: 'juno', look: 'face:juno', letter: true, fov: 38, line: L('s3', 'juno', 'Destroyer of the Universe. She means it as a threat. It does not sound like one.'),
      cast: [{ who: 'juno', g: 'look_up', look: 'screen' }, { who: 'juno', g: 'wrist', look: 'wrist', at: 90 }] },
  ] },
};
export const cutLength = (id: string) => CUTS[id].shots.reduce((a, s) => a + s.f, 0);

// ------------------------------------------------------------------ bosses
export interface BossDef { id: string; name: string; kind: EKind; scale: number; hp: number; coat?: number; aggro: number; phases: { at: number; name: string; hint: string; forms: FormId[] }[] }
export const BOSSES: Record<string, BossDef> = {
  alpha: { id: 'alpha', name: 'GLOSS ALPHA', kind: 'hound', scale: 1.7, hp: 420, coat: 6, aggro: 1.4, phases: [
    { at: 1, name: 'THE COAT', hint: 'Light hits slide off its coat: heavies, Gate Charge and Fault Slam crack it', forms: ['brawn'] },
    { at: 0.5, name: 'SPENT THREAD', hint: "BRAWNSTONE's thread is spent: survive as Juno, Thread Pull (E) drags it off its feet", forms: ['human'] },
    { at: 0.3, name: 'THE CRACK', hint: 'The thread has cooled: press 1 for BRAWNSTONE and finish it', forms: ['brawn'] },
  ] },
  brack: { id: 'brack', name: 'FOREMAN BRACK', kind: 'shell', scale: 1.35, hp: 400, aggro: 1.35, phases: [
    { at: 1, name: 'THE SHIELD', hint: "His shield stops everything from the front: 1-2's Counter Stance (E) breaks it. Jump his ground slam", forms: ['onetwo'] },
    { at: 0.6, name: 'THE CREW', hint: 'Two Shellbacks join him: BRAWNSTONE Gate Charge (V) ploughs them into the kiln wall', forms: ['brawn', 'onetwo'] },
    { at: 0.3, name: 'OVERTIME', hint: 'He throws the shield down and swings: counter him, then finish it', forms: ['onetwo', 'brawn'] },
  ] },
  corr: { id: 'corr', name: 'VARNISH KNIGHT CORR', kind: 'varnisher', scale: 1.55, hp: 720, aggro: 1.3, phases: [
    { at: 1, name: 'THE SHELL', hint: 'Lacquer turns your hits: U-TURN steam (E, R) softens the shell', forms: ['uturn'] },
    { at: 0.66, name: 'THE BREAK', hint: 'The shell is soft: BRAWNSTONE breaks it (heavies, Gate Charge, Fault Slam)', forms: ['brawn'] },
    { at: 0.33, name: 'THE CORE', hint: 'He is fast without it: 1-2 counters his lance, U-TURN finishes', forms: ['onetwo', 'uturn'] },
  ] },
};

/** (region-1 polish) each boss's own attacks per phase (sim.ts EATK a_*, b_*, c_*), picked by distance and a roll:
 *  Gloss Alpha pounces from range and whips its tail up close, sprays a fan of lacquer, and in THE CRACK goes into a
 *  frenzy of chained lunges; Brack walls up and slams a ground wave, fires rivets while his crew works, and in OVERTIME
 *  drops the shield and swings combos; Corr's lance reaches 2.6 m, his sweep goes all round, lacquer rain fans out, and
 *  without his shell he charges. */
export function bossPick(id: string, ph: number, dist: number, r: number, e: Enemy): EAttack | null {
  const A = EATK;
  if (id === 'alpha') {
    if (ph === 1) return dist > 3 ? (r < 0.55 ? A.a_pounce : A.a_spray) : r < 0.6 ? A.a_whip : A.nip; // Juno is a boy: it leaps and sprays
    if (ph === 2) return dist < 3 ? (r < 0.5 ? A.a_whip : A.a_frenzy) : dist < 8 ? A.a_frenzy : A.a_pounce;
    return dist < 2.8 ? (r < 0.45 ? A.a_whip : A.nip) : dist < 7 ? (r < 0.5 ? A.lunge : A.a_pounce) : r < 0.5 ? A.a_spray : A.a_pounce;
  }
  if (id === 'brack') {
    if (ph === 2) { e.shield = false; return dist < 3 ? A.b_combo : dist < 10 ? (r < 0.5 ? A.charge : A.b_rivet) : A.b_rivet; }
    if (ph === 1) return dist < 3.2 ? (r < 0.5 ? A.b_slam : A.bash) : r < 0.7 ? A.b_rivet : A.charge;
    return dist < 3.4 ? (r < 0.25 ? A.b_slam : A.bash) : dist < 11 ? (r < 0.5 ? A.charge : A.b_rivet) : A.b_rivet;
  }
  if (id === 'corr') {
    if (ph === 1) return dist < 3.4 ? (r < 0.5 ? A.c_sweep : A.c_lance) : dist < 12 ? (r < 0.5 ? A.c_charge : A.c_lance) : A.c_rain;
    if (ph === 2) return dist < 3.4 ? (r < 0.6 ? A.c_lance : A.c_sweep) : r < 0.4 ? A.c_charge : r < 0.75 ? A.c_lance : A.c_rain;
    return dist < 3.4 ? (r < 0.5 ? A.c_sweep : A.c_lance) : dist < 9 ? (r < 0.6 ? A.c_lance : A.c_rain) : A.c_rain;
  }
  return null;
}

// ------------------------------------------------------------------ kinship trials: what counts
const ofKind = (t: string) => (ev: SimEvent) => (ev.t === t ? 1 : 0);
const steamHits = (ev: SimEvent) => (ev.t === 'hit' && ev.form === 'uturn' && (ev.move === 'u_S' || ev.move === 'u_SC') ? 1 : 0);

// ------------------------------------------------------------------ the three levels of region 1
export const LEVELS: Level[] = [
  { id: '1-1', name: 'Low Tide', region: 'Storm Night', world: 'ferry', tilt: true, goal: 'Keep the passengers safe and reach the wheelhouse', forms: [],
    pages: [{ x: 15, y: 4.2, z: 5.5, need: 'HANGTIME or AIRMAIL', stage: 0 }, { x: -13.5, y: 2.6, z: 5, need: '', stage: 0 }, { x: 10.5, y: 6, z: -4.5, need: 'AIRMAIL', stage: 1 }],
    knots: [{ x: 6, y: 0.5, z: 10, stage: 0 }, { x: 8, y: 0.5, z: 6, stage: 0 }, { x: 8, y: 0.5, z: 2, stage: 0 }, { x: 8, y: 0.5, z: -2, stage: 0 }, { x: -8, y: 0.5, z: -12, stage: 0 }, { x: -10, y: 0.5, z: 0, stage: 1 }, { x: 0, y: 0.5, z: 8, stage: 1 }],
    beats: [
      { k: 'stage', layout: deckA, at: [0, 1.6, Math.PI / 2] },
      { k: 'cut', id: 'cold_open' },
      { k: 'goal', text: 'Get the passengers away from the hound' },
      { k: 'wave', spawn: [{ kind: 'statue', x: -6, z: -4 }, { kind: 'hound', x: -5, z: -8 }], hint: 'Dodge (Shift) its lunges. You cannot hurt it as Juno.', all: false },
      { k: 'cut', id: 'first_transform' },
      { k: 'allow', forms: ['brawn'] },
      { k: 'form', form: 'brawn', hint: 'Press 1: pull the thread' },
      { k: 'cut', id: 'building' },
      { k: 'wave', spawn: [{ kind: 'hound', x: -5, z: -8 }, { kind: 'hound', x: 6, z: -10, delay: 120 }, { kind: 'statue', x: 6, z: 3 }], hint: 'Heavy attacks crack the lacquer coat. Free the lacquered passengers with heavies.' },
      { k: 'free', n: 2, hint: 'Free the lacquered passengers: heavy hits break the shell' },
      { k: 'set', id: 'bigwave', f: 420, hint: 'THE BIG WAVE: hold Fortress (C) to plant, or you slide' },
      { k: 'wave', spawn: [{ kind: 'hound', x: -10, z: -12 }, { kind: 'varnisher', x: 8, z: -12 }] },
      { k: 'puzzle', props: ['lever', 'gate'], hint: '', help: 'Gate Charge breaks rubble',
        steps: { lever: 'The hold hatch is rotten: BRAWNSTONE is too heavy for it. As Juno (0), Thread Pull (E) the winch lever to drop the steel cover', gate: 'The cover is down: BRAWNSTONE (1), Gate Charge (V) through the jammed cargo door' },
        pip: ["PIP: the big stone one is SO heavy. The hatch went CRACK. Juno is light. Juno has the string thing (E)!", "PIP: string the lever with E as Juno. Then be the building and SMASH the door (V)."] },
      { k: 'reach', x: 0, z: -17, r: 2.2, hint: 'Through the cargo door, to the wheelhouse stairs' },
      { k: 'stage', layout: deckB, at: [0, 12, Math.PI] },
      { k: 'goal', text: 'Bring down the Gloss Alpha' },
      { k: 'cut', id: 'alpha_intro' },
      { k: 'boss', id: 'alpha' },
      { k: 'cut', id: 'alpha_down' },
      { k: 'cut', id: 'docked' },
    ] },
  { id: '1-2', name: 'Kiln Row', region: 'Storm Night', world: 'kilnworks', goal: 'Follow the Spindle to the first scattered thread', forms: ['brawn'],
    pages: [{ x: -14, y: 3.2, z: -16, need: 'HANGTIME', stage: 0 }, { x: 15, y: 1.2, z: 0, need: '', stage: 1 }, { x: 0, y: 3.6, z: -17, need: 'PINTSIZE', stage: 2 }],
    knots: [{ x: 0, y: 0.5, z: 8, stage: 0 }, { x: 0, y: 0.5, z: 4, stage: 0 }, { x: 0, y: 0.5, z: 0, stage: 0 }, { x: -14, y: 1.7, z: 0, stage: 1 }, { x: 14, y: 1.7, z: 0, stage: 1 }, { x: -7, y: 1.7, z: 1.5, stage: 2 }],
    beats: [
      { k: 'stage', layout: kilnA, at: [0, 10, Math.PI] },
      { k: 'allow', forms: ['brawn'] },
      { k: 'form', form: 'brawn', hint: 'Press 1: BRAWNSTONE' },
      { k: 'cut', id: 'hakka' },
      { k: 'trial', id: 'hakka', form: 'brawn', person: 'Hakka-Ru', npc: [5, 0, 2], goal: 'Raise three walls with Fault Slam (E)', count: ofKind('wall'), need: 3 },
      { k: 'cut', id: 'hakka_done' },
      { k: 'cut', id: 'kiln_row' },
      { k: 'goal', text: 'Break through Kiln Row' },
      { k: 'wave', spawn: [{ kind: 'varnisher', x: -6, z: -8 }, { kind: 'hound', x: 6, z: -6 }], hint: 'A Varnisher roots you in lacquer: mash to break free' },
      { k: 'puzzle', props: ['gate'], hint: 'The rubble gate: Gate Charge (V)' },
      { k: 'stage', layout: kilnB, at: [0, 11, Math.PI] },
      { k: 'wave', spawn: [{ kind: 'shell', x: -4, z: 8 }, { kind: 'shell', x: 5, z: 7 }], hint: 'Shellbacks block from the front: get behind them, or break the guard' },
      { k: 'cut', id: 'ixa' },
      { k: 'trial', id: 'ixa', form: 'onetwo', person: 'Ixa Varr', npc: [6, 0, 10], goal: 'Bank three hits in Counter Stance (E)', count: ofKind('counter'), need: 3, spawn: [{ kind: 'hound', x: -2, z: 6 }, { kind: 'hound', x: 3, z: 6 }] },
      { k: 'unlock', form: 'onetwo', person: 'Ixa Varr' },
      { k: 'cut', id: 'ixa_done' },
      { k: 'puzzle', props: ['gong'], hint: 'Stop the conveyor: ring the gong across the pit with Bubble Shot (R)', help: '1-2 is key 2',
        pip: ['PIP: the gong is too far to punch. 1-2 shoots bubbles (R)! BRAWNSTONE cannot swim, the mud makes him soft.'] },
      { k: 'puzzle', props: ['plate'], hint: 'The kiln shutter lifts while something heavy holds the plate: BRAWNSTONE (1), Fortress (hold C) on the plate',
        pip: ['PIP: the plate needs something HEAVY. The stone one! Hold C on it.'] },
      { k: 'reach', x: 0, z: 16.4, r: 1.0, hint: 'The shutter drops 2.5 s after the weight leaves: Rethread to 1-2 (2) and sprint under it. BRAWNSTONE is too tall to fit',
        pip: ['PIP: BRAWNSTONE is TOO BIG for the hole. Hold the plate, switch to 1-2 (2), then RUN!', 'PIP: if it shuts, go back and be heavy on the plate again.'] },
      { k: 'stage', layout: kilnC, at: [0, 12, Math.PI] },
      { k: 'goal', text: 'Break Foreman Brack' },
      { k: 'cut', id: 'brack_intro' },
      { k: 'boss', id: 'brack' },
      { k: 'cut', id: 'brack_down' },
    ] },
  { id: '1-3', name: 'Twelve Chimneys', region: 'Storm Night', world: 'kilnworks', goal: 'Stop the crane lacquering the twelve chimneys', forms: ['brawn', 'onetwo'],
    pages: [{ x: -15, y: 3.6, z: 14, need: 'HANGTIME', stage: 0 }, { x: 0, y: 0.3, z: -3, need: 'GROUNDED', stage: 1 }, { x: 16.7, y: 3, z: 16.7, need: 'HANGTIME', stage: 2 }],
    knots: [{ x: -8, y: 0.5, z: 8, stage: 0 }, { x: 0, y: 0.5, z: -8.5, stage: 0 }, { x: 0, y: 2.2, z: 0, stage: 1 }, { x: 0, y: 2.2, z: -6, stage: 1 }, { x: -6, y: 0.5, z: 0, stage: 2 }, { x: 6, y: 0.5, z: 0, stage: 2 }],
    beats: [
      { k: 'stage', layout: chimA, at: [-6, 12, Math.PI] },
      { k: 'allow', forms: ['brawn', 'onetwo'] },
      { k: 'cut', id: 'oreth' },
      // (review of the 1-3 clip) he stood against the boiler: two thirds of his close-up was a black drum. Now out in the yard, east of the hero
      { k: 'trial', id: 'oreth', form: 'uturn', person: 'Guildmaster Oreth', npc: [-1.5, 0, 12.5], goal: 'Four Steam Cannon (E) hits on the foes behind you', count: steamHits, need: 4, spawn: [{ kind: 'varnisher', x: -6, z: 4 }, { kind: 'hound', x: 0, z: 6 }] },
      { k: 'unlock', form: 'uturn', person: 'Guildmaster Oreth' },
      { k: 'cut', id: 'oreth_done' },
      { k: 'puzzle', props: ['valve'], hint: 'The steam gate: fire steam into the valve (U-TURN, E, steam loaded)', opens: 'steam gate' },
      { k: 'puzzle', props: ['plate'], hint: 'Hold the pressure plate as BRAWNSTONE (Fortress, hold C). A foam raft (U-TURN: V to foam, R on the water) carries U-TURN; BRAWNSTONE sinks it',
        pip: ['PIP: rafts are for LIGHT people. The stone one sinks! Walk round the edge, then be heavy on the plate.'] },
      { k: 'reach', x: 0, z: -15, r: 2.4, hint: 'Through the steam gate' },
      { k: 'stage', layout: chimB, at: [0, 13, Math.PI] },
      { k: 'cut', id: 'kites' },
      { k: 'wave', spawn: [{ kind: 'varnisher', x: 5, z: 10, delay: 120 }], hint: 'Kite Drones dive and climb away: hit them as they come in, or knock them out of the air' },
      { k: 'goal', text: 'Cross the pit' },
      { k: 'cut', id: 'chimney' },
      { k: 'set', id: 'chimney', f: 720, hint: 'RUN: cross the falling chimney before it breaks' },
      { k: 'reach', x: 0, z: -13, r: 2.6, hint: 'Off the chimney, onto the far kiln' },
      { k: 'stage', layout: chimC, at: [0, 12, Math.PI] },
      { k: 'goal', text: 'Stop Varnish Knight Corr' },
      { k: 'cut', id: 'corr_intro' },
      { k: 'boss', id: 'corr' },
      { k: 'cut', id: 'corr_down' },
      { k: 'cut', id: 'brand' },
    ] },
];

/** Kinship Trials of the forms after region 1, playable by themselves (`?story=T-8`) until their own levels are built */
export const TRIALS: Level[] = [
  { id: 'T-8', name: "The Marksman's Patience", region: 'Kinship Trial', world: 'kilnworks', goal: "Earn the Mott's shape", forms: ['brawn', 'pintsize'], pages: [],
    knots: [{ x: 8, y: 0.3, z: -6.5, stage: 0 }, { x: 10.5, y: 0.3, z: -8.5, stage: 0 }, { x: -11.5, y: 0.3, z: 9, stage: 0 }],
    beats: [
      { k: 'stage', layout: mottA, at: [0, 10, Math.PI] },
      { k: 'allow', forms: ['brawn', 'pintsize'] },
      { k: 'cut', id: 'pim' },
      { k: 'trial', id: 'pim', form: 'pintsize', person: 'Pim', npc: [0.6, 0, 8.2], goal: 'Three weak-point Dew Lances (E): wait for the wind-up, or shoot it in the back', count: ofKind('weak'), need: 3, spawn: [{ kind: 'hound', x: -3, z: 2 }, { kind: 'shell', x: 3, z: 0 }] },
      { k: 'cut', id: 'pim_done' },
      { k: 'goal', text: 'Open the store and fill the water scale' },
      { k: 'puzzle', props: ['keyhole'], hint: 'The store is locked from inside. Something small could use the keyhole', opens: 'store door',
        steps: { keyhole: 'PINTSIZE (8): walk into the keyhole at the foot of the door' }, pip: ['Pip: nobody my size is getting through that door. Somebody a LOT smaller might.', 'Pip: the keyhole. Be PINTSIZE (8) and walk straight into it.'] },
      { k: 'puzzle', props: ['plate', 'trough'], hint: 'The scale needs water in the trough and a weight on the yard plate', opens: 'mott gate',
        steps: { trough: 'PINTSIZE: Harvest (hold R; faster by the water channel) and pour the orb into the trough (R beside it). Six charges', plate: 'PINTSIZE weighs nothing: BRAWNSTONE (1), Fortress (hold C) on the plate' },
        pip: ['Pip: two things. Water in the trough, and something heavy on that plate. You are 8 cm tall right now. Think about which one you are good for.', 'Pip: pour as PINTSIZE (hold R to fill the orb, R at the trough). Then BRAWNSTONE on the plate.'] },
      { k: 'wave', spawn: [{ kind: 'shell', x: 0, z: -10 }, { kind: 'hound', x: -4, z: -9 }, { kind: 'kite', x: 4, z: -9 }], hint: 'Ride Along (V) inside the Shellback; hold V to seize it' },
      { k: 'unlock', form: 'pintsize', person: 'Pim' },
    ] },
];
// ------------------------------------------------------------------ the runner
export interface Result { level: string; frames: number; knots: number; pages: number; pagesOf: number; rank: string; style: number; deaths: number; freed: number }
export const RANKS = ['FRAYED', 'PLAIN', 'WOVEN', 'EMBROIDERED', 'TAPESTRY'];

export class Runner {
  lv: Level; i = -1; bf = 0; stage = -1; done = false;
  cut: Cut | null = null; cutF = 0; shot = 0; shotF = 0;
  goal = ''; hint = ''; count = 0;
  boss: Enemy | null = null; bossPhase = 0; bossT = 0; soft = 0;
  waveQ: { s: Spawn; f: number }[] = []; waveIds: number[] = [];
  pickups: Pickup[] = []; knots = 0; pages = 0; freed = 0; deaths = 0;
  tilt = 0; tiltWave = 0; chimF = -1;
  /** (puzzles) floors that only light forms cross (BRAWNSTONE breaks through and is put back), the kiln shutter's state */
  rot: { x0: number; x1: number; z0: number; z1: number; back: [number, number]; until?: PropKind }[] = []; shutF = -1; shutHeld = false; pipN = 0;
  npc: { x: number; z: number; form: FormId; person: string } | null = null;
  ennisOn = false;
  style = { moves: new Set<string>(), forms: new Set<string>(), parries: 0, rethreads: 0, hits: 0 };
  startF = 0; result: Result | null = null;
  out: SimEvent[] = [];
  sim: Sim;
  constructor(sim: Sim, id: string) {
    this.sim = sim;
    const lv = [...LEVELS, ...TRIALS].find((l) => l.id === id); if (!lv) throw new Error('no level ' + id);
    this.lv = lv;
    sim.settings.autoRespawn = false; sim.settings.passive = false; sim.rain = this.lv.region === 'Storm Night'; // (PINTSIZE harvests fast in rain)
    sim.allowed = new Set(lv.forms);
    sim.p.uses = { human: 9, brawn: 9, onetwo: 9, rush: 9, uturn: 9, hangtime: 9, airmail: 9 } as any; // the full transformation beat only in the story's first one
    if (lv.id === '1-1') sim.p.uses.brawn = 0;
    for (const p of lv.pages) this.pickups.push({ kind: 'page', ...p });
    for (const k of lv.knots) this.pickups.push({ kind: 'knot', ...k });
    this.startF = sim.frame;
    this.next();
  }
  get beat(): Beat | undefined { return this.lv.beats[this.i]; }
  emit(t: string, o: Record<string, any> = {}) { this.out.push({ t, ...o }); }
  ennis(_s: Sim, on: boolean) { this.ennisOn = on; this.emit('ennis', { on }); }

  next() {
    this.i++; this.bf = 0; this.count = 0; this.hint = '';
    const b = this.beat;
    if (!b) { this.finish(); return; }
    const s = this.sim;
    // the trial person leaves once the story moves on from their trial and its closing cut
    if (this.npc && b.k !== 'cut' && b.k !== 'trial' && b.k !== 'unlock') { this.npc = null; this.emit('npc', { on: false }); }
    if (b.k === 'stage' || b.k === 'cut' || b.k === 'trial' || b.k === 'boss') { s.p.hp = s.p.hpMax; s.p.spark = Math.max(s.p.spark, 3); s.p.warmth = s.p.warmthMax; }
    switch (b.k) {
      case 'stage': {
        this.stage++; b.layout(s); s.p.b.x = b.at[0]; s.p.b.z = b.at[1]; s.p.b.y = 0; s.p.b.vx = s.p.b.vz = s.p.b.vy = 0; s.p.b.yaw = b.at[2];
        this.boss = null; this.npc = null; this.shutF = -1; this.shutHeld = false;
        this.rot = b.layout === deckA ? [{ x0: -6, x1: 6, z0: -15.4, z1: -11, back: [0, -8], until: 'lever' }] : [];
        this.emit('stage', { n: this.stage }); this.next(); return;
      }
      case 'cut': {
        // (region-1 polish) a boss's intro cut shows the boss: it is spawned (frozen, like every foe in a cut) before it
        const nb = this.lv.beats[this.i + 1];
        if (nb?.k === 'boss' && (!this.boss || this.boss.boss !== nb.id)) this.spawnBoss(nb.id);
        // a trial's person is there for the cut that introduces them (and stays for the cut after the trial)
        if (nb?.k === 'trial' && !this.npc) { this.npc = { x: nb.npc[0], z: nb.npc[2], form: nb.form, person: nb.person }; this.emit('npc', { form: nb.form, person: nb.person, on: true }); }
      }
        this.cut = CUTS[b.id]; this.cutF = 0; this.shot = -1; this.shotF = 0; this.emit('cue', { name: 'cut_start', id: b.id, music: this.cut.music }); this.advanceShot(); return;
      case 'say': for (const l of b.lines) this.emit('line', { line: l }); this.next(); return;
      case 'goal': this.goal = b.text; this.emit('goal', { text: b.text }); this.next(); return;
      case 'allow': for (const f of b.forms) s.allowed!.add(f); this.next(); return;
      case 'form': this.hint = b.hint; if (s.p.form === b.form) this.next(); return;
      case 'wave': this.waveIds = s.enemies.filter((e) => e.state !== 'dead' && e.kind !== 'statue').map((e) => e.id); this.waveQ = b.spawn.map((sp) => ({ s: sp, f: s.frame + (sp.delay ?? 0) })); this.hint = b.hint ?? ''; this.emit('cue', { name: 'intensity', level: Math.min(1, 0.3 + b.spawn.length * 0.2) }); return;
      case 'free': this.hint = b.hint; return;
      case 'puzzle': this.hint = b.hint; this.pipN = 0; return;
      case 'reach': this.hint = b.hint; this.pipN = 0; return;
      case 'trial': {
        this.hint = b.goal; if (!this.npc) { this.npc = { x: b.npc[0], z: b.npc[2], form: b.form, person: b.person }; this.emit('npc', { form: b.form, person: b.person, on: true }); } s.settings.infiniteSpark = true;
        s.allowed!.add(b.form); s.formChange(b.form); s.p.state = 'free';
        this.waveIds = []; this.waveQ = (b.spawn ?? []).map((sp) => ({ s: sp, f: s.frame + 30 }));
        this.emit('trial', { id: b.id, person: b.person, form: b.form, on: true }); this.emit('cue', { name: 'trial_start', id: b.id }); return;
      }
      case 'unlock': s.allowed!.add(b.form); this.emit('unlockform', { form: b.form, person: b.person }); this.next(); return;
      case 'set': this.hint = b.hint; this.emit('setpiece', { id: b.id, on: true }); this.emit('cue', { name: 'setpiece_start', id: b.id }); if (b.id === 'chimney') this.chimF = 0; return;
      case 'boss': {
        const d = BOSSES[b.id];
        if (!this.boss || this.boss.boss !== d.id) this.spawnBoss(d.id);
        this.bossPhase = 0; this.bossT = 0; this.soft = 0;
        this.emit('boss', { id: d.id, name: d.name, phase: 0, phaseName: d.phases[0].name }); this.emit('cue', { name: 'boss_phase', id: d.id, phase: 0 });
        this.hint = d.phases[0].hint; this.installHook(d.id); return;
      }
    }
  }
  spawnBoss(id: string) {
    const s = this.sim, d = BOSSES[id];
    const e = s.spawn(d.kind, 0, -8, false);
    const k = d.scale; e.boss = d.id; e.scale = k; e.b.r *= k; e.b.h *= k; e.hBase *= k; e.hp = e.hpMax = d.hp; e.staggerMax *= 2.2; e.aggro = d.aggro;
    e.b.yaw = Math.atan2(s.p.b.x - e.b.x, s.p.b.z - e.b.z);
    if (d.coat !== undefined) { e.coat = e.coatMax = d.coat; }
    e.pick = (q, dist) => bossPick(d.id, this.bossPhase, dist, s.rand(), q);
    this.boss = e;
  }
  advanceShot() {
    const c = this.cut!; this.shot++; this.shotF = 0;
    if (this.shot >= c.shots.length) { this.emit('cue', { name: 'cut_end', id: c.id }); this.cut = null; this.next(); return; }
    const sh = c.shots[this.shot]; sh.act?.(this.sim, this); if (sh.line) this.emit('line', { line: sh.line, f: sh.f });
  }
  /** skip the current cutscene (the player pressed a key); the acts of the skipped shots still run */
  skipCut() { if (!this.cut) return; const c = this.cut; for (let k = this.shot + 1; k < c.shots.length; k++) c.shots[k].act?.(this.sim, this); this.shot = c.shots.length - 1; this.advanceShot(); }

  installHook(id: string) {
    const s = this.sim;
    s.dmgHook = (e, dmg, o) => {
      if (e !== this.boss) return dmg;
      if (id === 'corr') {
        if (this.bossPhase === 0) { if (o.form === 'uturn') { this.soft = 240; this.emit('soft', { id: e.id }); return dmg; } return this.soft > 0 ? dmg : dmg * 0.15; }
        if (this.bossPhase === 1) return o.form === 'brawn' && (o.heavy || o.armor) ? dmg * 1.3 : dmg * 0.3;
      }
      if (id === 'alpha' && this.bossPhase === 1) return Math.min(dmg, 3);
      return dmg;
    };
  }

  /** called every sim frame, after sim.step */
  step() {
    const s = this.sim, p = s.p; // out is cleared by whoever reads it (main.ts, the tests)
    if (this.done) return;
    this.bf++;
    for (const ev of s.events) this.observe(ev);
    this.pickupsStep();
    this.tiltStep();
    this.puzzleStep();
    if (this.soft > 0) this.soft--;
    // out of combat the Spindle refills Spark (1 every 2 s), so a puzzle that needs a power never locks you out
    if (this.bf % 120 === 0 && !s.enemies.some((e) => e.state !== 'dead' && e.kind !== 'statue')) p.spark = Math.min(p.sparkMax, p.spark + 1);
    if (p.ko > 0 && p.ko === 89) this.deaths++;
    const b = this.beat; if (!b) return;
    if (this.cut) {
      for (const e of s.enemies) { e.freeze = Math.max(e.freeze, 2); e.freezeAt = s.frame; }
      // a boss looks at Juno through its cutscenes (it was spawned facing where he stood a stage ago: Brack's intro filmed his back)
      if (this.boss && this.boss.state !== 'dead' && this.boss.state !== 'down') this.boss.b.yaw = Math.atan2(p.b.x - this.boss.b.x, p.b.z - this.boss.b.z);
      this.cutF++; this.shotF++;
      if (this.shotF >= this.cut.shots[this.shot].f) this.advanceShot();
      return;
    }
    // spawns waiting on a delay
    for (const q of this.waveQ) if (q.f <= s.frame) { const e = s.spawn(q.s.kind, q.s.x, q.s.z, false); if (b.k === 'trial') { e.aggro = 2.2; e.hp = e.hpMax = 400; } this.waveIds.push(e.id); if (q.s.kind === 'statue') this.emit('lacquered', { x: q.s.x, z: q.s.z }); }
    this.waveQ = this.waveQ.filter((q) => q.f > s.frame);
    const live = (ids: number[]) => s.enemies.filter((e) => ids.includes(e.id) && e.state !== 'dead' && e.kind !== 'statue');
    switch (b.k) {
      case 'form': if (p.form === b.form && p.state === 'free') this.next(); break;
      case 'wave': {
        if (b.all === false) { if (this.bf > 420 || p.hp < p.hpMax * 0.5) this.next(); break; } // Juno cannot win this one: it is a beat, not a fight
        if (this.waveQ.length === 0 && live(this.waveIds).length === 0) this.next();
        break;
      }
      case 'free': { const st = s.enemies.filter((e) => e.kind === 'statue' && e.state !== 'dead'); if (st.length === 0) this.next(); break; }
      case 'puzzle': if (b.props.every((k) => s.props.some((q) => q.kind === k && q.on))) { if (b.opens) { const g = s.boxes.find((x) => x.name === b.opens); if (g) this.emit('opened', { x: (g.x0 + g.x1) / 2, z: (g.z0 + g.z1) / 2, name: b.opens }); s.boxes = s.boxes.filter((x) => x.name !== b.opens); } this.emit('solved', {}); this.next(); } break;
      case 'reach': if (Math.hypot(p.b.x - b.x, p.b.z - b.z) < b.r) this.next(); break;
      case 'trial': {
        if (this.count >= b.need) { for (const e of s.enemies) if (this.waveIds.includes(e.id)) s.kill(e); s.settings.infiniteSpark = false; this.emit('trial', { id: b.id, on: false }); this.emit('cue', { name: 'trial_end', id: b.id }); this.next(); break; }
        // the sparring shades come back while the trial runs
        if (this.waveQ.length === 0 && b.spawn && live(this.waveIds).length === 0) this.waveQ = b.spawn.map((sp) => ({ s: sp, f: s.frame + 40 }));
        break;
      }
      case 'set': if (this.bf >= b.f) { this.emit('setpiece', { id: b.id, on: false }); this.emit('cue', { name: 'setpiece_end', id: b.id }); this.next(); } else this.setStep(b.id); break;
      case 'boss': this.bossStep(); break;
    }
  }
  observe(ev: SimEvent) {
    const s = this.sim, b = this.beat;
    if (b?.k === 'trial') this.count += b.count(ev, s);
    // Kiln Row's rule: a Shellback ploughed into a wall loses its shield (Foreman Brack's crew, and the foreman)
    // (region-1 polish) Brack's guard: a released counter, or any guard break, keeps his shield down for 6 s (it was 2.5 s, and his fight ran two minutes)
    if ((ev.t === 'guardbreak' || ev.t === 'counter') && this.boss?.boss === 'brack' && this.bossPhase < 2) { const e = this.boss; if (ev.t === 'counter' && e.shield && Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z) < 4) { e.shield = false; e.state = 'broken'; e.st = 0; e.atk = null; this.emit('guardbreak', { id: e.id, x: e.b.x, y: e.b.y + 1.2, z: e.b.z }); } e.brokenT = Math.max(e.brokenT, 360); }
    if (ev.t === 'wallsplat' && this.lv.id === '1-2') { const e = s.enemies.find((q) => q.id === ev.id); if (e && e.kind === 'shell' && e.shield) { e.shield = false; e.brokenT = 200; e.state = 'broken'; e.st = 0; e.atk = null; this.emit('guardbreak', { id: e.id, x: e.b.x, y: e.b.y + 1.2, z: e.b.z }); } }
    if (ev.t === 'ko' && ev.kind === 'statue') { this.freed++; this.emit('freed', { x: ev.x, z: ev.z }); }
    if (ev.t === 'hit') { this.style.hits++; if (s.p.move) this.style.moves.add(s.p.move.id); this.style.forms.add(s.p.form); }
    if (ev.t === 'parry') this.style.parries++;
    if (ev.t === 'rethread') this.style.rethreads++;
    if (ev.t === 'formed' || ev.t === 'transform') this.emit('cue', { name: 'transform', form: ev.to ?? s.p.form });
  }
  pickupsStep() {
    const s = this.sim, p = s.p.b;
    for (const k of this.pickups) {
      if (k.got || k.stage !== this.stage) continue;
      const r = k.kind === 'page' ? 1.2 : 1.0 + s.p.b.r;
      if (Math.hypot(p.x - k.x, p.z - k.z) < r && Math.abs(p.y + 0.6 - k.y) < 1.6) {
        k.got = true; if (k.kind === 'page') { this.pages++; this.knots += 5; } else this.knots += 2;
        this.emit('pickup', { kind: k.kind, x: k.x, y: k.y, z: k.z, n: this.pages });
      }
    }
  }
  /** (puzzles: each form's strength and its weakness, docs/CAMPAIGN.md) rotten floors, sinking rafts, the kiln shutter, Pip's hints */
  puzzleStep() {
    const s = this.sim, p = s.p, b = p.b, heavy = p.form === 'brawn';
    // BRAWNSTONE is too heavy for a rotten hatch (until the lever drops the steel cover over it)
    for (const z of this.rot) {
      if (z.until && s.props.some((q) => q.kind === z.until && q.on)) continue;
      if (heavy && b.ground && b.y < 0.3 && b.x > z.x0 && b.x < z.x1 && b.z > z.z0 && b.z < z.z1) {
        this.emit('fellthrough', { x: b.x, z: b.z }); b.x = z.back[0]; b.z = z.back[1]; b.vx = b.vz = b.vy = 0; p.hp = Math.max(1, p.hp - 6);
        if (p.state === 'move') { p.state = 'free'; p.move = null; }
      }
    }
    // a foam raft carries the light forms; BRAWNSTONE sinks it
    if (heavy && b.ground) { const raft = s.boxes.find((x) => x.kind === 'foam' && b.x > x.x0 && b.x < x.x1 && b.z > x.z0 && b.z < x.z1 && Math.abs(b.y - x.top) < 0.4); if (raft) { s.boxes = s.boxes.filter((x) => x !== raft); this.emit('sink', { x: b.x, z: b.z }); } }
    // the kiln shutter (1-2): it is up (a 1.9 m gap) while BRAWNSTONE holds the plate in Fortress, and drops 2.5 s after the weight goes
    const sh = s.boxes.find((x) => x.name === 'shutter');
    if (sh) {
      const pl = s.props.find((q) => q.kind === 'plate');
      const held = !!pl && heavy && Math.hypot(pl.x - b.x, pl.z - b.z) < 1.4 && (p.move?.id === 'b_P3' || p.state === 'guard');
      if (held && pl && !pl.on && (p.move?.id === 'b_P3')) { /* powers.ts turns the plate on after 40 f of Fortress */ }
      if (held) { if (sh.bottom !== 1.9) this.emit('shutter', { open: true }); sh.bottom = 1.9; this.shutF = 150; this.shutHeld = true; }
      else if (this.shutF > 0) { this.shutF--; if (this.shutF === 0) { sh.bottom = undefined; this.shutHeld = false; this.emit('shutter', { open: false }); } }
    }
    // Pip's notebook: a hint after 15 s and 30 s on the same puzzle
    const bt = this.beat;
    if (bt && (bt.k === 'puzzle' || bt.k === 'reach') && bt.pip && !this.cut) {
      if (this.pipN < bt.pip.length && this.bf === 900 * (this.pipN + 1)) { this.emit('pip', { text: bt.pip[this.pipN] }); this.pipN++; }
    }
    if (bt?.k === 'puzzle' && bt.steps) { const k = bt.props.find((x) => !s.props.some((q) => q.kind === x && q.on)); const h = k ? bt.steps[k] : undefined; if (h) this.hint = h; }
  }
  /** the ferry deck rolls with the swell; the big wave tips it far. Grounded bodies slide downhill (+x when tilt > 0). */
  tiltStep() {
    const s = this.sim;
    if (!this.lv.tilt || this.stage > 0) { this.tilt *= 0.95; return; }
    const t = s.frame / 60;
    const big = this.beat?.k === 'set' && this.beat.id === 'bigwave' ? Math.sin(Math.min(1, this.bf / 420) * Math.PI) : 0;
    this.tiltWave = big;
    this.tilt = Math.sin(t * 0.9) * 0.07 + Math.sin(t * 0.37 + 1) * 0.04 + big * 0.36;
    if (this.cut) return;
    const slide = Math.sin(this.tilt) * 9.8 * 0.55 / 60; // m/s gained per frame on a slick deck
    const p = s.p, planted = p.move?.id === 'b_P3' || p.state === 'guard';
    if (p.b.ground && !planted) p.b.x += slide * (p.form === 'brawn' ? 0.8 : 1.2) * (big > 0.2 ? 2.5 : 1);
    for (const e of s.enemies) if (e.b.ground && e.kind !== 'statue' && e.freeze <= 0) e.b.x += slide * 2.5;
  }
  setStep(id: string) {
    const s = this.sim;
    if (id === 'chimney') {
      this.chimF++;
      // the chimney falls over 90 f, lands as a bridge across the pit, then breaks up from the near end after 9 s
      if (this.chimF === 90) { s.boxes.push({ x0: -2.2, x1: 2.2, z0: -11, z1: 7, top: 0.4, name: 'chimney bridge', look: 'chimney' } as Box); this.emit('chimneyland', {}); }
      if (this.chimF > 90 && this.chimF % 40 === 0) this.emit('brickfall', { x: -1.4 + s.rand() * 2.8, z: -12 + s.rand() * 18 });
      if (this.chimF === 90 + 540) { s.boxes = s.boxes.filter((x) => x.name !== 'chimney bridge'); this.emit('chimneybreak', {}); }
      // a fall into the pit sends you back to the near side
      const p = s.p.b;
      if (this.chimF > 120 && p.z > -10 && p.z < 6 && p.y < 0.2 && Math.abs(p.x) > 2.4 && !s.boxes.some((x) => x.name === 'chimney bridge' && false)) { p.x = 0; p.z = 12; p.vx = p.vz = 0; this.emit('fellin', {}); s.p.hp = Math.max(1, s.p.hp - 8); }
    }
    if (id === 'bigwave' && this.bf === 60) this.emit('wavehit', {});
  }
  bossStep() {
    const s = this.sim, e = this.boss!, d = BOSSES[e.boss!];
    this.bossT++;
    // region 1 teaches its bosses: the Spindle feeds a Spark every 3 s, so the phase's power is always there
    if (this.lv.region === 'Storm Night' && this.bossT % 180 === 0) s.p.spark = Math.min(s.p.sparkMax, s.p.spark + 1);
    if (e.state === 'dead') { s.dmgHook = null; this.emit('bossdown', { id: d.id }); this.emit('cue', { name: 'boss_defeat', id: d.id }); if (!s.allowed!.has('brawn')) s.allowed!.add('brawn'); this.next(); return; }
    const k = e.hp / e.hpMax;
    const np = d.phases.findIndex((ph, n) => n > this.bossPhase && k <= ph.at);
    if (np > this.bossPhase) {
      this.bossPhase = np; this.bossT = 0; const ph = d.phases[np]; this.hint = ph.hint;
      this.emit('boss', { id: d.id, name: d.name, phase: np, phaseName: ph.name }); this.emit('cue', { name: 'boss_phase', id: d.id, phase: np });
      if (d.id === 'alpha' && np === 1) { s.allowed!.delete('brawn'); if (s.p.form !== 'human') s.forceHuman(false); e.coat = e.coatMax = 3; }
      if (d.id === 'alpha' && np === 2) { s.allowed!.add('brawn'); e.coat = 0; }
      if (d.id === 'brack' && np === 1) { this.waveIds = []; for (const [x, z] of [[-8, -4], [8, -4]]) { const a = s.spawn('shell', x, z, false); a.hp = a.hpMax = 60; this.waveIds.push(a.id); } }
      if (d.id === 'corr' && np === 2) e.aggro = 2.0;
      if (d.id === 'brack' && np === 2) { e.shield = false; e.aggro = 1.8; for (const q of s.enemies) if (this.waveIds.includes(q.id) && q.state !== 'dead') s.kill(q); this.emit('shieldoff', { id: e.id, x: e.b.x, z: e.b.z }); }
    }
    if (d.id === 'brack' && this.bossPhase === 2) { e.shield = false; e.brokenT = 0; }
    // Gloss Alpha, phase 2: the spent thread cools after 15 s, or after Juno drags it down twice
    if (d.id === 'alpha' && this.bossPhase === 1) {
      if (this.bossT === 900 || this.count >= 2) { this.bossPhase = 2; const ph = d.phases[2]; this.hint = ph.hint; s.allowed!.add('brawn'); e.coat = 0; e.hp = Math.min(e.hp, e.hpMax * 0.3); this.emit('boss', { id: d.id, name: d.name, phase: 2, phaseName: ph.name }); this.emit('cue', { name: 'boss_phase', id: d.id, phase: 2 }); }
      for (const ev of s.events) if (ev.t === 'pull' || ev.t === 'trip') this.count++;
    }
  }
  finish() {
    const s = this.sim; this.done = true; s.dmgHook = null;
    const st = this.style, v = st.moves.size * 1.0 + st.forms.size * 3 + st.parries * 1.5 + st.rethreads * 2;
    const rank = v >= 30 ? 4 : v >= 20 ? 3 : v >= 12 ? 2 : v >= 6 ? 1 : 0;
    this.knots += Math.floor(st.hits / 10) + 15 + rank * 5;
    this.result = { level: this.lv.id, frames: s.frame - this.startF, knots: this.knots, pages: this.pages, pagesOf: this.lv.pages.length, rank: RANKS[rank], style: Math.round(v), deaths: this.deaths, freed: this.freed };
    this.emit('levelclear', { result: this.result }); this.emit('cue', { name: 'level_end', id: this.lv.id });
  }
}
