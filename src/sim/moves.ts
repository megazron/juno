// Frame data for every move in Phase 0. All timings are 60 Hz frames (DESIGN.md section 5).
// A move runs: startup frames 0..startup-1, active startup..startup+active-1, then recovery.
// Each hit fires inside the active frames, once per target.

// (forms as data) ids, names and the simple per-form facts live in formdefs.ts; these are built from it
import { FORM_DEFS, FORMS, perForm } from './formdefs.ts';
import type { FormId } from './formdefs.ts';
export { FORMS, perForm };
export type { FormId };
export const FORM_NAME: Record<FormId, string> = perForm((f) => FORM_DEFS[f].name);

/** light 3 f, heavy 6 f, launcher 8 f, finisher 12 f (+0.15 s at 30% speed), super 18 f; spike counts as heavy. */
export type HitKind = 'light' | 'heavy' | 'launcher' | 'finisher' | 'super' | 'spike';
export const HITSTOP: Record<HitKind, number> = { light: 3, heavy: 6, launcher: 8, finisher: 12, super: 18, spike: 6 };
export const HITSTUN: Record<HitKind, number> = { light: 18, heavy: 28, launcher: 0, finisher: 40, super: 40, spike: 28 };

export interface Hit {
  /** frame offset from the first active frame where this hit can start connecting */
  at: number;
  /** how many frames this hit stays live (default: rest of the active frames) */
  len?: number;
  dmg: number;
  stagger: number;
  kind: HitKind;
  /** hit sphere centre distance in front of the attacker, its height above the feet, and radius (m) */
  reach: number; up: number; radius: number;
  /** horizontal knock-back speed (m/s) */
  push: number;
  /** launch to this feet height (m) */
  launch?: boolean;
  /** air spike: drives a juggled target into the floor */
  spike?: boolean;
  /** juggle weight added in the air (default light 1, heavy 2) */
  juggle?: number;
  /** cracks lacquer coats */
  armor?: boolean;
  /** breaks a Shellback's front guard */
  guardBreak?: boolean;
  /** hits all around the attacker instead of in front */
  aoe?: boolean;
  /** pulls the target to this distance in front of the attacker */
  pull?: number;
  /** pops the target up this much while juggling (m); default 0.3 */
  pop?: number;
  /** (powers) a status the hit leaves: foam freezes, tar slows, steam burns, glue sticks, trip knocks down; 'ammo' = U-TURN's loaded reagent */
  fx?: StatusFx;
  /** (powers) strikes from behind the target (an afterimage), so a Shellback's front guard does not stop it */
  back?: boolean;
}
export type StatusFx = 'foam' | 'tar' | 'steam' | 'glue' | 'trip' | 'set' | 'ammo';

export type MoveKind = 'normal' | 'special' | 'finisher' | 'super' | 'handoff' | 'entrance' | 'parkour';

export interface Move {
  id: string;
  form: FormId;
  name: string;
  kind: MoveKind;
  startup: number; active: number; recovery: number;
  hits: Hit[];
  /** metres travelled forward over startup + active */
  lunge: number;
  air?: boolean;
  /** string follow-ups inside the light/heavy cancel window */
  next?: { L?: string; H?: string };
  /** jump-cancel on hit (launchers): chase the enemy into the air */
  jumpCancel?: boolean;
  /** air hits float the attacker this much (m) */
  float?: number;
  /** holding Heavy through startup charges up to this many extra frames, then fires `charged` */
  charge?: { max: number; min: number; to: string };
  /** spark pips this costs */
  cost?: number;
  /** a ONE-TWO Snap: leaves a bubble that pops 10 f later for a second hit */
  snap?: boolean;
  /** RUSH HOUR: leaves a set-mud trap at the hit point */
  trap?: boolean;
  /** RUSH HOUR Seep: intangible slide that passes through enemies */
  seep?: boolean;
  /** ONE-TWO Shell Bank stance */
  bank?: boolean;
  pose: string;
  /** (powers) frames before this power can be used again */
  cd?: number;
  /** (powers) Warmth it costs (seconds) */
  warm?: number;
  /** (powers) holding the button keeps the active frames going up to this many (stances, flight) */
  hold?: number;
  /** (powers) the sim's power code moves the body (powers.ts), not the lunge */
  drive?: boolean;
  /** (powers) can be started in the air too (on the ground otherwise) */
  airOk?: boolean;
  /** (powers) string variants into powers: P1..P4 pressed in the string window start these instead */
  pnext?: (string | undefined)[];
  /** (powers) one line on what it does, for the move list and the HUD */
  info?: string;
}

const M: Record<string, Move> = {};
function def(m: Partial<Move> & Pick<Move, 'id' | 'form' | 'name' | 'startup' | 'active' | 'recovery'>) {
  const full: Move = { kind: 'normal', hits: [], lunge: 0, pose: m.id, ...m } as Move;
  M[full.id] = full;
}
const L = (o: Partial<Hit>): Hit => ({ at: 0, dmg: 4, stagger: 6, kind: 'light', reach: 1.0, up: 1.0, radius: 0.7, push: 1.5, ...o });

// ---------------- human Juno (weak in a fight; the tide-hook is a tool, not a Spindle special) ----------------
def({ id: 'h_L1', form: 'human', name: 'Snap kick', startup: 6, active: 3, recovery: 14, lunge: 0.35, hits: [L({ dmg: 3, reach: 0.8, up: 0.7, radius: 0.55 })], next: { L: 'h_L2', H: 'h_H' } });
def({ id: 'h_L2', form: 'human', name: 'Back kick', startup: 6, active: 3, recovery: 14, lunge: 0.35, hits: [L({ dmg: 3, reach: 0.85, up: 0.8, radius: 0.55 })], next: { L: 'h_L3', H: 'h_H' }, pnext: [undefined, undefined, 'h_P3', 'h_P4'] });
def({ id: 'h_L3', form: 'human', name: 'Spin kick', startup: 9, active: 3, recovery: 20, lunge: 0.5, hits: [L({ dmg: 5, stagger: 9, reach: 0.95, up: 0.85, radius: 0.65, push: 3 })] });
def({ id: 'h_H', form: 'human', name: 'Shoulder barge', startup: 12, active: 4, recovery: 20, lunge: 1.4, hits: [L({ dmg: 6, stagger: 12, kind: 'heavy', reach: 0.7, up: 0.8, radius: 0.7, push: 4 })] });
def({ id: 'h_S', form: 'human', name: 'Thread Pull', kind: 'special', cd: 30, startup: 9, active: 5, recovery: 18, lunge: 0, hits: [L({ dmg: 2, stagger: 10, kind: 'heavy', reach: 4.5, up: 0.9, radius: 3.6, push: 0, pull: 1.4 })], info: 'the Spindle cord yanks a foe in; with no foe in reach it grapples to a hook' });
def({ id: 'h_P2', form: 'human', name: 'Spindle Shield', kind: 'special', cd: 150, startup: 2, active: 40, hold: 40, recovery: 10, lunge: 0, hits: [], airOk: true, info: 'a woven disc of thread: stops any hit from the front; the first 8 f send a glob back' });
def({ id: 'h_P3', form: 'human', name: 'Trip Line', kind: 'special', cd: 240, startup: 8, active: 3, recovery: 16, lunge: 0, hits: [L({ dmg: 3, stagger: 14, kind: 'heavy', reach: 3.0, up: 0.3, radius: 1.5, push: 0, fx: 'trip' })], info: 'a thread across the ankles: the foe goes down' });
def({ id: 'h_P4', form: 'human', name: 'Thread Whip', kind: 'special', cd: 120, startup: 7, active: 4, recovery: 16, lunge: 0.2, jumpCancel: true, hits: [L({ dmg: 6, stagger: 10, kind: 'launcher', reach: 2.4, up: 1.0, radius: 1.0, push: 0.4, launch: true })], info: 'a 2.5 m lash that pops the foe up' });
def({ id: 'h_SUP', form: 'human', name: 'Loose Thread', kind: 'super', startup: 24, active: 30, recovery: 30, lunge: 0, drive: true, hits: [L({ at: 24, len: 4, dmg: 30, stagger: 40, kind: 'super', reach: 2.4, up: 0.8, radius: 2.8, push: 6, armor: true, guardBreak: true })], info: 'the cord whirls out, knots every foe near into one bundle and slams it' });
def({ id: 'h_AL1', form: 'human', name: 'Air kick', air: true, startup: 5, active: 3, recovery: 12, lunge: 0.2, float: 0.3, hits: [L({ dmg: 3, reach: 0.85, up: 0.6, radius: 0.6 })], next: { L: 'h_AL1' } });

// ---------------- BRAWNSTONE: the brute (slow, huge, armour-breaking) ----------------
def({ id: 'b_L1', form: 'brawn', name: 'Jab', startup: 7, active: 3, recovery: 16, lunge: 0.4, hits: [L({ dmg: 6, stagger: 8, reach: 1.5, up: 1.6, radius: 0.8, push: 1.5 })], next: { L: 'b_L2' } });
def({ id: 'b_L2', form: 'brawn', name: 'Jab', startup: 6, active: 3, recovery: 18, lunge: 0.4, hits: [L({ dmg: 6, stagger: 8, reach: 1.5, up: 1.6, radius: 0.8, push: 1.5 })], next: { L: 'b_L3', H: 'b_LLH' }, pnext: ['b_LLP'] });
def({ id: 'b_L3', form: 'brawn', name: 'Overhead clap', startup: 12, active: 4, recovery: 24, lunge: 0.6, hits: [L({ dmg: 13, stagger: 18, kind: 'heavy', reach: 1.6, up: 1.4, radius: 1.0, push: 4, armor: true })] });
def({ id: 'b_LLH', form: 'brawn', name: 'Clap into ground-scoop', startup: 14, active: 4, recovery: 22, lunge: 0.5, jumpCancel: true, hits: [L({ dmg: 10, stagger: 14, kind: 'launcher', reach: 1.5, up: 0.8, radius: 1.0, push: 0.5, launch: true, armor: true })] });
def({ id: 'b_H', form: 'brawn', name: 'Haymaker', startup: 16, active: 4, recovery: 26, lunge: 0.8, charge: { max: 30, min: 18, to: 'b_H2' }, hits: [L({ dmg: 14, stagger: 20, kind: 'heavy', reach: 1.7, up: 1.6, radius: 0.9, push: 6, armor: true })] });
def({ id: 'b_H2', form: 'brawn', name: 'Fresh-brick haymaker', startup: 4, active: 4, recovery: 28, lunge: 1.0, hits: [L({ dmg: 24, stagger: 34, kind: 'heavy', reach: 1.8, up: 1.6, radius: 1.0, push: 11, armor: true, guardBreak: true })] });
def({ id: 'b_S', form: 'brawn', name: 'Fault Slam', kind: 'special', cost: 1, cd: 120, startup: 16, active: 4, recovery: 24, lunge: 0, hits: [L({ dmg: 8, stagger: 14, kind: 'heavy', reach: 1.3, up: 0.4, radius: 1.7, push: 3, armor: true })], info: 'both fists into the ground: a fault line runs 8 m, launching what it passes, and a stone wall rises at its end (aimed at a ledge: a ramp)' });
def({ id: 'b_LLP', form: 'brawn', name: 'Fault Fan', kind: 'special', cost: 1, cd: 120, startup: 14, active: 4, recovery: 26, lunge: 0, hits: [L({ dmg: 8, stagger: 14, kind: 'heavy', reach: 1.3, up: 0.4, radius: 1.7, push: 3, armor: true })], info: 'L-L then Fault Slam: three fault lines in a fan, three walls' });
def({ id: 'b_P2', form: 'brawn', name: 'Masonry Hurl', kind: 'special', cd: 150, airOk: true, startup: 20, active: 2, recovery: 18, lunge: 0, hits: [], info: 'tears a block out of the ground (or rips up its own wall: bigger) and throws it; it bursts into rubble' });
def({ id: 'b_P3', form: 'brawn', name: 'Fortress', kind: 'special', cd: 60, startup: 8, active: 30, hold: 300, recovery: 14, lunge: 0, hits: [], info: 'plants itself as a wall: nothing from the front gets through, globs bounce back; held 1 s, release bursts the rampart' });
def({ id: 'b_P4', form: 'brawn', name: 'Gate Charge', kind: 'special', cost: 1, cd: 150, drive: true, startup: 10, active: 22, recovery: 18, lunge: 0, next: { H: 'b_H2' },
  hits: [L({ dmg: 12, stagger: 18, kind: 'heavy', reach: 1.3, up: 1.2, radius: 1.3, push: 13, armor: true, guardBreak: true })], info: 'a shoulder-first charge: breaks rubble and walls, ploughs foes into the nearest wall; Heavy after it: fresh-brick haymaker' });
def({ id: 'b_AL1', form: 'brawn', name: 'Air clap', air: true, startup: 6, active: 3, recovery: 14, lunge: 0.2, float: 0.3, hits: [L({ dmg: 7, stagger: 8, reach: 1.4, up: 1.3, radius: 0.95 })], next: { L: 'b_AL2', H: 'b_AH' } });
def({ id: 'b_AL2', form: 'brawn', name: 'Air clap', air: true, startup: 6, active: 3, recovery: 14, lunge: 0.2, float: 0.3, hits: [L({ dmg: 7, stagger: 8, reach: 1.4, up: 1.3, radius: 0.95 })], next: { H: 'b_AH' } });
def({ id: 'b_AH', form: 'brawn', name: 'Body-slam spike', air: true, startup: 10, active: 4, recovery: 20, lunge: 0.3, hits: [L({ dmg: 14, stagger: 16, kind: 'spike', reach: 1.2, up: 0.9, radius: 1.1, push: 0.5, spike: true, armor: true })] });
def({ id: 'b_FIN', form: 'brawn', name: 'Topple', kind: 'finisher', startup: 18, active: 6, recovery: 34, lunge: 0.6, hits: [L({ dmg: 40, stagger: 0, kind: 'finisher', reach: 3.0, up: 1.0, radius: 1.6, push: 9, armor: true, guardBreak: true })] }); // reach: where the falling top lands (the drawn pose)
def({ id: 'b_SUP', form: 'brawn', name: 'Demolition Day', kind: 'super', startup: 34, active: 8, recovery: 40, lunge: 0, hits: [L({ dmg: 55, stagger: 60, kind: 'super', reach: 4.5, up: 0.8, radius: 3.6, push: 10, armor: true, guardBreak: true })], info: 'calls a tower down out of the sky onto the foes ahead, then the Ttek set four walls round the wreck' });
def({ id: 'b_HAND', form: 'brawn', name: 'Hand-off shove', kind: 'handoff', startup: 5, active: 3, recovery: 6, lunge: 0.2, hits: [L({ dmg: 5, stagger: 6, reach: 1.5, up: 1.4, radius: 1.0, push: 1, pop: 0.3 })] });
def({ id: 'b_ENT', form: 'brawn', name: 'Brick drop', kind: 'entrance', startup: 6, active: 4, recovery: 16, lunge: 0.3, hits: [L({ dmg: 12, stagger: 14, kind: 'heavy', reach: 1.3, up: 1.2, radius: 1.3, push: 3, armor: true })] });
def({ id: 'b_ENTA', form: 'brawn', name: 'Brick drop (air)', kind: 'entrance', air: true, startup: 5, active: 4, recovery: 14, lunge: 0.2, float: 0.3, hits: [L({ dmg: 11, stagger: 12, kind: 'heavy', reach: 1.4, up: 1.2, radius: 1.3, push: 0.5, armor: true })], next: { L: 'b_AL1', H: 'b_AH' } });

// ---------------- 1-2: the boxer (fast; every hit lands twice) ----------------
def({ id: 'o_L1', form: 'onetwo', name: 'Jab', startup: 5, active: 2, recovery: 14, lunge: 0.3, snap: true, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.2, radius: 0.6 })], next: { L: 'o_L2' } });
def({ id: 'o_L2', form: 'onetwo', name: 'Jab', startup: 5, active: 2, recovery: 15, lunge: 0.3, snap: true, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.2, radius: 0.6 })], next: { L: 'o_L3', H: 'o_LLH' }, pnext: [undefined, 'o_P2', 'o_P3'] });
def({ id: 'o_L3', form: 'onetwo', name: 'Snap', startup: 9, active: 3, recovery: 20, lunge: 0.5, snap: true, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.1, up: 1.2, radius: 0.7, push: 4 })] });
def({ id: 'o_LLH', form: 'onetwo', name: 'Rising snap', startup: 11, active: 3, recovery: 22, lunge: 0.4, jumpCancel: true, snap: true, hits: [L({ dmg: 8, stagger: 12, kind: 'launcher', reach: 1.0, up: 1.0, radius: 0.75, push: 0.4, launch: true })] });
def({ id: 'o_H1', form: 'onetwo', name: 'Charged snap', startup: 12, active: 3, recovery: 18, lunge: 0.4, snap: true, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.1, up: 1.2, radius: 0.7, push: 2.5 })], next: { H: 'o_H2' } });
def({ id: 'o_H2', form: 'onetwo', name: 'Charged snap', startup: 11, active: 3, recovery: 18, lunge: 0.4, snap: true, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.1, up: 1.2, radius: 0.7, push: 2.5 })], next: { H: 'o_H3' } });
def({ id: 'o_H3', form: 'onetwo', name: 'Staggering snap', startup: 14, active: 4, recovery: 26, lunge: 0.5, snap: true, hits: [L({ dmg: 11, stagger: 36, kind: 'heavy', reach: 1.15, up: 1.2, radius: 0.75, push: 5, armor: true })] });
def({ id: 'o_S', form: 'onetwo', name: 'Counter Stance', kind: 'special', cost: 1, cd: 30, bank: true, startup: 3, active: 50, recovery: 10, lunge: 0, hits: [], info: 'a hit taken in the stance is banked and answered at once with a guard-breaking counter snap' });
def({ id: 'o_CTR', form: 'onetwo', name: 'Counter snap', kind: 'special', snap: true, startup: 2, active: 3, recovery: 16, lunge: 0.3, hits: [L({ dmg: 10, stagger: 16, kind: 'heavy', reach: 1.2, up: 1.2, radius: 0.9, push: 6, armor: true, guardBreak: true })] });
def({ id: 'o_P2', form: 'onetwo', name: 'Bubble Shot', kind: 'special', cd: 30, airOk: true, startup: 6, active: 2, recovery: 12, lunge: 0, hits: [], info: 'punches its cavitation bubble across the room; it sticks to a foe and waits (in the air it also kicks off it: a second jump)' });
def({ id: 'o_P3', form: 'onetwo', name: 'Chain Pop', kind: 'special', cost: 1, cd: 120, airOk: true, startup: 8, active: 3, recovery: 18, lunge: 0, hits: [], info: 'one clap: every waiting bubble bursts, and each burst sets off the bubbles near it' });
def({ id: 'o_P4', form: 'onetwo', name: 'Bubble Barrage', kind: 'special', cost: 1, cd: 240, startup: 8, active: 36, recovery: 20, lunge: 0, hits: [], info: '12 punches in a second, a bubble from every one, sprayed in a cone' });
def({ id: 'o_AL1', form: 'onetwo', name: 'Air flurry', air: true, startup: 4, active: 2, recovery: 11, lunge: 0.15, float: 0.3, snap: true, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 1.0, radius: 0.7 })], next: { L: 'o_AL2', H: 'o_AH' } });
def({ id: 'o_AL2', form: 'onetwo', name: 'Air flurry', air: true, startup: 4, active: 2, recovery: 11, lunge: 0.15, float: 0.3, snap: true, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 1.0, radius: 0.7 })], next: { L: 'o_AL3', H: 'o_AH' } });
def({ id: 'o_AL3', form: 'onetwo', name: 'Air flurry', air: true, startup: 4, active: 2, recovery: 11, lunge: 0.15, float: 0.3, snap: true, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 1.0, radius: 0.7 })], next: { H: 'o_AH' } });
def({ id: 'o_AH', form: 'onetwo', name: 'Spike snap', air: true, startup: 8, active: 3, recovery: 18, lunge: 0.2, snap: true, hits: [L({ dmg: 9, stagger: 12, kind: 'spike', reach: 0.95, up: 0.8, radius: 0.85, push: 0.5, spike: true })] });
def({ id: 'o_FIN', form: 'onetwo', name: 'Pop', kind: 'finisher', startup: 16, active: 4, recovery: 30, lunge: 0.6, snap: true, hits: [L({ dmg: 30, stagger: 0, kind: 'finisher', reach: 1.2, up: 1.2, radius: 0.9, push: 10, armor: true, guardBreak: true })] });
def({ id: 'o_SUP', form: 'onetwo', name: 'Cavitation Storm', kind: 'super', startup: 12, active: 48, recovery: 30, lunge: 0, snap: true, info: 'a flurry that drags every foe near into a cloud of bubbles, then one clap pops them all',
  hits: [0, 6, 12, 18, 24, 30, 36].map((at) => L({ at, len: 3, dmg: 3, stagger: 4, reach: 1.2, up: 1.2, radius: 1.3, push: 0.2 })).concat([L({ at: 44, len: 4, dmg: 30, stagger: 40, kind: 'super', reach: 0, up: 1.0, radius: 3.4, push: 9, aoe: true, armor: true, guardBreak: true })]) });
def({ id: 'o_HAND', form: 'onetwo', name: 'Hand-off jab', kind: 'handoff', startup: 4, active: 2, recovery: 6, lunge: 0.2, snap: true, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.1, radius: 0.8, push: 0.5, pop: 0.3 })] });
def({ id: 'o_ENT', form: 'onetwo', name: 'Entrance snap', kind: 'entrance', startup: 5, active: 3, recovery: 14, lunge: 0.4, snap: true, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.1, up: 1.2, radius: 1.0, push: 3 })] });
def({ id: 'o_ENTA', form: 'onetwo', name: 'Entrance snap (air)', kind: 'entrance', air: true, startup: 4, active: 3, recovery: 11, lunge: 0.2, float: 0.3, snap: true, hits: [L({ dmg: 7, stagger: 10, kind: 'heavy', reach: 1.0, up: 1.0, radius: 1.0, push: 0.4 })], next: { L: 'o_AL1', H: 'o_AH' } });

// ---------------- RUSH HOUR: the speedster (every hit faster than the last; damage scales with speed) ----------------
def({ id: 'r_L1', form: 'rush', name: 'Flurry 1', startup: 7, active: 2, recovery: 12, lunge: 0.5, hits: [L({ dmg: 3, stagger: 5, reach: 1.0, up: 1.1, radius: 0.6 })], next: { L: 'r_L2' } });
def({ id: 'r_L2', form: 'rush', name: 'Flurry 2', startup: 6, active: 2, recovery: 11, lunge: 0.5, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.1, radius: 0.6 })], next: { L: 'r_L3', H: 'r_LLH' }, pnext: ['r_S'] });
def({ id: 'r_L3', form: 'rush', name: 'Flurry 3', startup: 5, active: 2, recovery: 10, lunge: 0.5, hits: [L({ dmg: 5, stagger: 7, reach: 1.0, up: 1.1, radius: 0.6 })], next: { L: 'r_L4' } });
def({ id: 'r_L4', form: 'rush', name: 'Flurry 4', startup: 4, active: 2, recovery: 9, lunge: 0.5, hits: [L({ dmg: 6, stagger: 8, reach: 1.0, up: 1.1, radius: 0.6 })], next: { L: 'r_L5' } });
def({ id: 'r_L5', form: 'rush', name: 'Flurry 5', startup: 3, active: 3, recovery: 18, lunge: 0.9, hits: [L({ dmg: 9, stagger: 12, kind: 'heavy', reach: 1.1, up: 1.1, radius: 0.7, push: 6, armor: true })] });
def({ id: 'r_LLH', form: 'rush', name: 'Hardened uppercut', startup: 9, active: 3, recovery: 20, lunge: 0.4, jumpCancel: true, hits: [L({ dmg: 8, stagger: 12, kind: 'launcher', reach: 1.0, up: 1.0, radius: 0.75, push: 0.4, launch: true, armor: true })] });
def({ id: 'r_H', form: 'rush', name: 'Splash slam', startup: 14, active: 4, recovery: 22, lunge: 0.6, trap: true, hits: [L({ dmg: 10, stagger: 14, kind: 'heavy', reach: 1.2, up: 0.6, radius: 1.1, push: 3 })] });
def({ id: 'r_S', form: 'rush', name: 'Blitz Dash', kind: 'special', cd: 45, seep: true, startup: 3, active: 14, recovery: 8, lunge: 8.5, hits: [], next: { L: 'r_L3' }, info: 'a dash straight through the foes; an afterimage stays behind each one and strikes it from behind' });
def({ id: 'r_P2', form: 'rush', name: 'Cyclone', kind: 'special', cost: 1, cd: 240, drive: true, startup: 6, active: 50, recovery: 16, lunge: 0,
  hits: [L({ at: 46, len: 4, dmg: 10, stagger: 18, kind: 'launcher', reach: 0, up: 1.0, radius: 4.2, push: 7, aoe: true, launch: true })], info: 'runs a ring so fast it becomes a twister: foes are dragged in and lifted, then thrown out' });
def({ id: 'r_P3', form: 'rush', name: 'Overclock', kind: 'special', cost: 1, warm: 6, cd: 600, startup: 4, active: 2, recovery: 10, lunge: 0, hits: [], info: 'for 4 s the world runs at 30% and RUSH HOUR does not' });
def({ id: 'r_P4', form: 'rush', name: 'Goo / Glass', kind: 'special', cd: 30, startup: 2, active: 4, recovery: 8, lunge: 0, hits: [], info: 'sets its body to glass (half damage, no flinch, armour-cracking hits, a little slower) or back to goo (dodges pour through foes)' });
def({ id: 'r_AL1', form: 'rush', name: 'Air flurry', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 0.9, radius: 0.7 })], next: { L: 'r_AL2', H: 'r_AH' } });
def({ id: 'r_AL2', form: 'rush', name: 'Air flurry', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 0.9, radius: 0.7 })], next: { L: 'r_AL3', H: 'r_AH' } });
def({ id: 'r_AL3', form: 'rush', name: 'Air flurry', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.15, float: 0.3, hits: [L({ dmg: 5, stagger: 6, reach: 0.95, up: 0.9, radius: 0.7 })], next: { H: 'r_AH' } });
def({ id: 'r_AH', form: 'rush', name: 'Drop kick spike', air: true, startup: 7, active: 3, recovery: 16, lunge: 0.3, hits: [L({ dmg: 9, stagger: 12, kind: 'spike', reach: 0.95, up: 0.6, radius: 0.85, push: 0.5, spike: true })] });
def({ id: 'r_FIN', form: 'rush', name: 'Set Stone', kind: 'finisher', startup: 14, active: 6, recovery: 28, lunge: 0.8, hits: [L({ dmg: 32, stagger: 0, kind: 'finisher', reach: 1.2, up: 1.0, radius: 1.0, push: 7, armor: true, guardBreak: true })] });
def({ id: 'r_SUP', form: 'rush', name: 'Gridlock', kind: 'super', drive: true, startup: 50, active: 6, recovery: 30, lunge: 0, hits: [L({ dmg: 45, stagger: 60, kind: 'super', reach: 0, up: 0.6, radius: 6, push: 2, aoe: true, armor: true, guardBreak: true, fx: 'set' })], info: 'rings round the arena until the floor is its own fluid, stops dead, and everything sets' });
def({ id: 'r_HAND', form: 'rush', name: 'Hand-off flick', kind: 'handoff', startup: 3, active: 2, recovery: 6, lunge: 0.3, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.0, radius: 0.8, push: 0.5, pop: 0.3 })] });
def({ id: 'r_ENT', form: 'rush', name: 'Entrance dash strike', kind: 'entrance', startup: 4, active: 4, recovery: 12, lunge: 1.4, hits: [L({ dmg: 8, stagger: 10, kind: 'heavy', reach: 1.1, up: 1.0, radius: 1.0, push: 3 })] });
def({ id: 'r_ENTA', form: 'rush', name: 'Entrance dash strike (air)', kind: 'entrance', air: true, startup: 3, active: 3, recovery: 10, lunge: 0.4, float: 0.3, hits: [L({ dmg: 7, stagger: 9, kind: 'heavy', reach: 1.0, up: 0.9, radius: 1.0, push: 0.4 })], next: { L: 'r_AL1', H: 'r_AH' } });


// ---------------- U-TURN: the backwards steam cannon (fights facing away; every blast carries the loaded reagent) ----------------
def({ id: 'u_L1', form: 'uturn', name: 'Gauntlet jab', startup: 6, active: 2, recovery: 14, lunge: 0.3, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.2, radius: 0.6 })], next: { L: 'u_L2' } });
def({ id: 'u_L2', form: 'uturn', name: 'Gauntlet jab', startup: 6, active: 2, recovery: 15, lunge: 0.3, hits: [L({ dmg: 4, stagger: 6, reach: 1.0, up: 1.2, radius: 0.6 })], next: { L: 'u_L3', H: 'u_LLH' }, pnext: ['u_S'] });
def({ id: 'u_L3', form: 'uturn', name: 'Turnabout pulse', startup: 10, active: 4, recovery: 20, lunge: 0.2, hits: [L({ dmg: 9, stagger: 14, kind: 'heavy', reach: 1.7, up: 1.3, radius: 1.0, push: 6, fx: 'ammo' })] });
def({ id: 'u_LLH', form: 'uturn', name: 'Jet lift', startup: 12, active: 3, recovery: 22, lunge: 0.3, jumpCancel: true, hits: [L({ dmg: 8, stagger: 12, kind: 'launcher', reach: 1.2, up: 0.8, radius: 0.9, push: 0.4, launch: true, fx: 'ammo' })] });
def({ id: 'u_H', form: 'uturn', name: 'Full jet blast', startup: 16, active: 5, recovery: 24, lunge: 0, hits: [L({ dmg: 12, stagger: 18, kind: 'heavy', reach: 2.3, up: 1.3, radius: 1.2, push: 10, armor: true, fx: 'ammo' })] });
def({ id: 'u_AL1', form: 'uturn', name: 'Air jab', air: true, startup: 5, active: 2, recovery: 12, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 1.0, radius: 0.7 })], next: { L: 'u_AL2', H: 'u_AH' } });
def({ id: 'u_AL2', form: 'uturn', name: 'Air jab', air: true, startup: 5, active: 2, recovery: 12, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 0.95, up: 1.0, radius: 0.7 })], next: { H: 'u_AH' } });
def({ id: 'u_AH', form: 'uturn', name: 'Down-jet spike', air: true, startup: 8, active: 4, recovery: 18, lunge: 0.2, hits: [L({ dmg: 10, stagger: 12, kind: 'spike', reach: 0.8, up: 0.3, radius: 1.1, push: 0.5, spike: true, fx: 'ammo' })] });
def({ id: 'u_FIN', form: 'uturn', name: 'Overboil', kind: 'finisher', startup: 16, active: 6, recovery: 30, lunge: 0.2, hits: [L({ dmg: 34, stagger: 0, kind: 'finisher', reach: 1.2, up: 1.0, radius: 2.4, push: 9, armor: true, guardBreak: true, fx: 'ammo' })] });
def({ id: 'u_SUP', form: 'uturn', name: 'Full Boil', kind: 'super', drive: true, startup: 10, active: 70, recovery: 30, lunge: 0, info: 'spins like a steam sprinkler, then rockets straight up and comes down tail first',
  hits: [0, 8, 16, 24, 32, 40].map((at) => L({ at, len: 3, dmg: 4, stagger: 6, reach: 0, up: 1.0, radius: 3.4, push: 3, aoe: true, fx: 'ammo' })).concat([L({ at: 64, len: 5, dmg: 40, stagger: 50, kind: 'super', reach: 0, up: 0.5, radius: 4.2, push: 10, aoe: true, armor: true, guardBreak: true, fx: 'ammo' })]) });
def({ id: 'u_HAND', form: 'uturn', name: 'Hand-off pulse', kind: 'handoff', startup: 4, active: 2, recovery: 6, lunge: 0.2, hits: [L({ dmg: 4, stagger: 6, reach: 1.1, up: 1.1, radius: 0.9, push: 0.5, pop: 0.3 })] });
def({ id: 'u_ENT', form: 'uturn', name: 'Entrance blast', kind: 'entrance', startup: 5, active: 3, recovery: 14, lunge: 0.2, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.4, up: 1.1, radius: 1.1, push: 3, fx: 'ammo' })] });
def({ id: 'u_ENTA', form: 'uturn', name: 'Entrance blast (air)', kind: 'entrance', air: true, startup: 4, active: 3, recovery: 11, lunge: 0.2, float: 0.3, hits: [L({ dmg: 7, stagger: 10, kind: 'heavy', reach: 1.1, up: 1.0, radius: 1.1, push: 0.4 })], next: { L: 'u_AL1', H: 'u_AH' } });
def({ id: 'u_S', form: 'uturn', name: 'Steam Cannon', kind: 'special', cd: 40, startup: 10, active: 2, recovery: 16, lunge: 0, charge: { max: 36, min: 24, to: 'u_SC' }, hits: [], info: 'turns its back and fires the boiler: a heavy shot of the loaded reagent (hold: Overpressure, a bursting shot)' });
def({ id: 'u_SC', form: 'uturn', name: 'Overpressure', kind: 'special', startup: 3, active: 2, recovery: 22, lunge: 0, hits: [] });
def({ id: 'u_P2', form: 'uturn', name: 'Flask Lob', kind: 'special', cost: 1, cd: 180, airOk: true, startup: 12, active: 1, recovery: 14, lunge: 0, hits: [], info: 'lobs a flask that bursts into a pool: foam freezes, tar slows, steam burns whoever stands in it' });
def({ id: 'u_P3', form: 'uturn', name: 'Back-Jet Dash', kind: 'special', cd: 50, airOk: true, drive: true, startup: 3, active: 12, recovery: 10, lunge: 0, hits: [], info: 'both barrels fire backwards: it shoots forward and scalds whatever is behind; in the air a jet hop (3 per jump)' });
def({ id: 'u_P4', form: 'uturn', name: 'Mix', kind: 'special', cd: 12, airOk: true, startup: 2, active: 3, recovery: 6, lunge: 0, hits: [], info: 'cycles the reagent: steam (burns), foam (freezes; on water it floats as a raft), tar (slows)' });

// ---------------- HANGTIME: the swinger (glue lines: whip, tether, yank, net) ----------------
def({ id: 'g_L1', form: 'hangtime', name: 'Lash', startup: 6, active: 3, recovery: 14, lunge: 0.2, hits: [L({ dmg: 4, stagger: 6, reach: 1.6, up: 1.2, radius: 0.6 })], next: { L: 'g_L2' } });
def({ id: 'g_L2', form: 'hangtime', name: 'Lash', startup: 6, active: 3, recovery: 15, lunge: 0.2, hits: [L({ dmg: 4, stagger: 6, reach: 1.6, up: 1.2, radius: 0.6 })], next: { L: 'g_L3', H: 'g_LLH' }, pnext: ['g_S', 'g_P2'] });
def({ id: 'g_L3', form: 'hangtime', name: 'Snap lash', startup: 9, active: 3, recovery: 20, lunge: 0.3, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.8, up: 1.2, radius: 0.7, push: 5, fx: 'glue' })] });
def({ id: 'g_LLH', form: 'hangtime', name: 'Line and yank', startup: 10, active: 5, recovery: 22, lunge: 0, jumpCancel: true, hits: [L({ at: 0, len: 2, dmg: 3, stagger: 6, kind: 'heavy', reach: 3.4, up: 1.0, radius: 1.2, push: 0, pull: 0.8 }), L({ at: 3, len: 2, dmg: 7, stagger: 12, kind: 'launcher', reach: 1.2, up: 1.0, radius: 0.9, push: 0.4, launch: true })] });
def({ id: 'g_H', form: 'hangtime', name: 'Wide lash', startup: 14, active: 4, recovery: 22, lunge: 0, hits: [L({ dmg: 9, stagger: 14, kind: 'heavy', reach: 1.9, up: 1.0, radius: 1.8, push: 2, fx: 'glue' })] });
def({ id: 'g_AL1', form: 'hangtime', name: 'Air lash', air: true, startup: 4, active: 2, recovery: 11, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 1.3, up: 1.0, radius: 0.7 })], next: { L: 'g_AL2', H: 'g_AH' } });
def({ id: 'g_AL2', form: 'hangtime', name: 'Air lash', air: true, startup: 4, active: 2, recovery: 11, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 1.3, up: 1.0, radius: 0.7 })], next: { H: 'g_AH' } });
def({ id: 'g_AH', form: 'hangtime', name: 'Swing kick', air: true, startup: 7, active: 3, recovery: 16, lunge: 0.4, hits: [L({ dmg: 9, stagger: 12, kind: 'spike', reach: 1.0, up: 0.6, radius: 0.9, push: 0.5, spike: true })] });
def({ id: 'g_FIN', form: 'hangtime', name: 'Wrap', kind: 'finisher', startup: 16, active: 6, recovery: 30, lunge: 0.3, hits: [L({ dmg: 32, stagger: 0, kind: 'finisher', reach: 1.4, up: 1.0, radius: 1.1, push: 10, armor: true, guardBreak: true, fx: 'glue' })] });
def({ id: 'g_SUP', form: 'hangtime', name: 'Hammock', kind: 'super', drive: true, startup: 14, active: 60, recovery: 30, lunge: 0, info: 'glue lines criss-cross the arena, catch every foe and reel them all into one sticky ball',
  hits: [L({ at: 50, len: 5, dmg: 42, stagger: 50, kind: 'super', reach: 3.0, up: 1.0, radius: 3.0, push: 8, armor: true, guardBreak: true, fx: 'glue' })] });
def({ id: 'g_HAND', form: 'hangtime', name: 'Hand-off lash', kind: 'handoff', startup: 4, active: 2, recovery: 6, lunge: 0.2, hits: [L({ dmg: 4, stagger: 6, reach: 1.3, up: 1.1, radius: 0.8, push: 0.5, pop: 0.3 })] });
def({ id: 'g_ENT', form: 'hangtime', name: 'Entrance lash', kind: 'entrance', startup: 5, active: 3, recovery: 14, lunge: 0.3, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.6, up: 1.1, radius: 1.0, push: 3, fx: 'glue' })] });
def({ id: 'g_ENTA', form: 'hangtime', name: 'Entrance lash (air)', kind: 'entrance', air: true, startup: 4, active: 3, recovery: 11, lunge: 0.2, float: 0.3, hits: [L({ dmg: 7, stagger: 10, kind: 'heavy', reach: 1.3, up: 1.0, radius: 1.0, push: 0.4 })], next: { L: 'g_AL1', H: 'g_AH' } });
def({ id: 'g_S', form: 'hangtime', name: 'Glue Line', kind: 'special', cd: 50, airOk: true, startup: 7, active: 2, recovery: 14, lunge: 0, hits: [], info: 'a glue line to a foe 13 m away and a yank: it flies in and up, ready to juggle (on a lever: pulls it)' });
def({ id: 'g_P2', form: 'hangtime', name: 'Tie Together', kind: 'special', cost: 1, cd: 180, startup: 10, active: 2, recovery: 16, lunge: 0, hits: [], info: 'glues the two nearest foes to each other and yanks: they crash together (one foe: into the nearest wall)' });
def({ id: 'g_P3', form: 'hangtime', name: 'Web Trap', kind: 'special', cd: 200, airOk: true, startup: 9, active: 1, recovery: 14, lunge: 0, hits: [], info: 'lobs a net of glue on the floor: the next three foes to step in stick fast' });
def({ id: 'g_P4', form: 'hangtime', name: 'Glue Armour', kind: 'special', cost: 1, cd: 720, startup: 6, active: 2, recovery: 10, lunge: 0, hits: [], info: 'a hardened glue coat for 5 s: half damage, and whoever hits it sticks' });

// ---------------- AIRMAIL: the flyer (real flight; wind is the weapon) ----------------
def({ id: 'a_L1', form: 'airmail', name: 'Sail sweep', startup: 6, active: 3, recovery: 14, lunge: 0.3, hits: [L({ dmg: 4, stagger: 6, reach: 1.3, up: 1.2, radius: 0.8 })], next: { L: 'a_L2', H: 'a_LH' } });
def({ id: 'a_L2', form: 'airmail', name: 'Sail sweep', startup: 6, active: 3, recovery: 15, lunge: 0.3, hits: [L({ dmg: 4, stagger: 6, reach: 1.3, up: 1.2, radius: 0.8 })], next: { L: 'a_L3', H: 'a_LH' }, pnext: ['a_S'] });
def({ id: 'a_L3', form: 'airmail', name: 'Mantle whirl', startup: 9, active: 4, recovery: 20, lunge: 0.3, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.2, up: 1.2, radius: 1.3, push: 5 })] });
def({ id: 'a_LH', form: 'airmail', name: 'Updraft flip', startup: 10, active: 3, recovery: 20, lunge: 0.3, jumpCancel: true, hits: [L({ dmg: 8, stagger: 12, kind: 'launcher', reach: 1.1, up: 1.0, radius: 0.9, push: 0.4, launch: true })] });
def({ id: 'a_H', form: 'airmail', name: 'Dive-ram', startup: 14, active: 5, recovery: 22, lunge: 3.0, hits: [L({ dmg: 10, stagger: 14, kind: 'heavy', reach: 1.0, up: 1.2, radius: 0.9, push: 7 })] });
def({ id: 'a_AL1', form: 'airmail', name: 'Air sweep', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 1.2, up: 1.0, radius: 0.8 })], next: { L: 'a_AL2', H: 'a_AH' } });
def({ id: 'a_AL2', form: 'airmail', name: 'Air sweep', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.15, float: 0.3, hits: [L({ dmg: 4, stagger: 5, reach: 1.2, up: 1.0, radius: 0.8 })], next: { L: 'a_AL3', H: 'a_AH' } });
def({ id: 'a_AL3', form: 'airmail', name: 'Air sweep', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.15, float: 0.3, hits: [L({ dmg: 5, stagger: 6, reach: 1.2, up: 1.0, radius: 0.8 })], next: { H: 'a_AH' } });
def({ id: 'a_AH', form: 'airmail', name: 'Downburst', air: true, startup: 7, active: 3, recovery: 16, lunge: 0.2, hits: [L({ dmg: 9, stagger: 12, kind: 'spike', reach: 1.0, up: 0.5, radius: 1.0, push: 0.5, spike: true })] });
def({ id: 'a_FIN', form: 'airmail', name: 'Becalm', kind: 'finisher', startup: 14, active: 6, recovery: 30, lunge: 0.4, hits: [L({ dmg: 32, stagger: 0, kind: 'finisher', reach: 1.3, up: 1.1, radius: 1.1, push: 9, armor: true, guardBreak: true })] });
def({ id: 'a_SUP', form: 'airmail', name: 'Tornado', kind: 'super', drive: true, startup: 16, active: 150, recovery: 30, lunge: 0, info: 'spins up a tornado that walks forward, swallows every foe near, and flings them out',
  hits: [L({ at: 144, len: 5, dmg: 36, stagger: 50, kind: 'super', reach: 0, up: 1.0, radius: 8, push: 12, aoe: true, armor: true, guardBreak: true })] });
def({ id: 'a_HAND', form: 'airmail', name: 'Hand-off sweep', kind: 'handoff', startup: 4, active: 2, recovery: 6, lunge: 0.2, hits: [L({ dmg: 4, stagger: 6, reach: 1.2, up: 1.1, radius: 0.9, push: 0.5, pop: 0.3 })] });
def({ id: 'a_ENT', form: 'airmail', name: 'Entrance gust', kind: 'entrance', startup: 5, active: 3, recovery: 14, lunge: 0.4, hits: [L({ dmg: 8, stagger: 12, kind: 'heavy', reach: 1.3, up: 1.1, radius: 1.1, push: 4 })] });
def({ id: 'a_ENTA', form: 'airmail', name: 'Entrance gust (air)', kind: 'entrance', air: true, startup: 4, active: 3, recovery: 11, lunge: 0.2, float: 0.3, hits: [L({ dmg: 7, stagger: 10, kind: 'heavy', reach: 1.2, up: 1.0, radius: 1.0, push: 0.4 })], next: { L: 'a_AL1', H: 'a_AH' } });
def({ id: 'a_S', form: 'airmail', name: 'Gust', kind: 'special', cd: 40, airOk: true, startup: 8, active: 6, recovery: 14, lunge: 0, hits: [], info: 'a blast of wind in a cone: foes fly back into walls, globs blow back, a wind vane spins' });
def({ id: 'a_P2', form: 'airmail', name: 'Dive Bomb', kind: 'special', cd: 150, airOk: true, drive: true, startup: 12, active: 30, recovery: 16, lunge: 0, hits: [], info: 'climbs (from the ground) and dives onto the target: the impact launches everything near' });
def({ id: 'a_P3', form: 'airmail', name: 'Sky Carry', kind: 'special', cd: 180, airOk: true, startup: 6, active: 4, recovery: 10, lunge: 0, hits: [], info: 'grabs a foe and flies off with it; press again to drop it from the height' });
def({ id: 'a_P4', form: 'airmail', name: 'Updraft', kind: 'special', cost: 1, cd: 300, airOk: true, startup: 10, active: 2, recovery: 12, lunge: 0, hits: [], info: 'a column of rising wind: foes inside float helpless for 3 s; AIRMAIL rides it up' });

// ---------------- PINTSIZE (a Mott marksman, 8 cm: the tiny one. Its melee is leg jabs at ankle height; its real weapon is the
// water orb on its back: Dew Lance shots that hit three times as hard on a foe caught winding up or from behind, a mist bank
// that hides it, and riding a foe from inside its armour. Frames of P1-P4, the launcher, the counter and the super follow
// powerbook.ts: Dew Lance 14/1/16, Harvest 4/hold/6, Mist Screen 8/2/12, Ride Along 6/180/12, Orb Pop 8/3/16, Cloudburst 20/60/30)
const PJ = { reach: 0.16, up: 0.06, radius: 0.2 };
def({ id: 'p_L1', form: 'pintsize', name: 'Leg jab', startup: 4, active: 2, recovery: 10, lunge: 0.12, hits: [L({ dmg: 2, stagger: 4, push: 0.3, ...PJ })], next: { L: 'p_L2', H: 'p_LH' } });
def({ id: 'p_L2', form: 'pintsize', name: 'Leg jab', startup: 4, active: 2, recovery: 10, lunge: 0.12, hits: [L({ dmg: 2, stagger: 4, push: 0.3, ...PJ })], next: { L: 'p_L3', H: 'p_LH' }, pnext: ['p_E2'] });
def({ id: 'p_L3', form: 'pintsize', name: 'Ankle spike', startup: 7, active: 3, recovery: 16, lunge: 0.18, hits: [L({ dmg: 5, stagger: 12, kind: 'heavy', push: 0.6, fx: 'trip', ...PJ, radius: 0.26 })] });
def({ id: 'p_LH', form: 'pintsize', name: 'Orb Pop', startup: 8, active: 3, recovery: 16, lunge: 0.05, jumpCancel: true, hits: [L({ dmg: 6, stagger: 12, kind: 'launcher', reach: 0.2, up: 0.3, radius: 0.75, push: 0.3, launch: true })], info: 'bursts the orb upward: a launcher (1 orb charge)' });
def({ id: 'p_H', form: 'pintsize', name: 'Hip shot', startup: 11, active: 1, recovery: 17, lunge: 0, hits: [], info: 'a quick water shot from the hip, 14 m, no orb charge' });
def({ id: 'p_AL1', form: 'pintsize', name: 'Air jab', air: true, startup: 4, active: 2, recovery: 10, lunge: 0.08, float: 0.12, hits: [L({ dmg: 2, stagger: 4, reach: 0.16, up: 0.04, radius: 0.24, push: 0.3 })], next: { L: 'p_AL1', H: 'p_AH' } });
def({ id: 'p_AH', form: 'pintsize', name: 'Drop Shot', air: true, startup: 8, active: 1, recovery: 14, lunge: 0, float: 0.2, hits: [], info: 'a shot straight down that splashes 1 m' });
def({ id: 'p_FIN', form: 'pintsize', name: 'Downpour', kind: 'finisher', startup: 12, active: 4, recovery: 24, lunge: 0, hits: [L({ dmg: 30, stagger: 0, kind: 'finisher', reach: 0.3, up: 0.4, radius: 1.3, push: 7, armor: true, guardBreak: true })], info: 'the whole orb rises and falls on one target as a column' });
def({ id: 'p_E2', form: 'pintsize', name: 'Downpour', kind: 'special', startup: 12, active: 4, recovery: 24, lunge: 0, hits: [], info: 'L L then P1: drops every charge in the orb on one target' });
def({ id: 'p_SUP', form: 'pintsize', name: 'Cloudburst', kind: 'super', drive: true, startup: 20, active: 60, recovery: 30, lunge: 0, charge: { max: 30, min: 16, to: 'p_S2' }, hits: [], info: 'bursts the orb into the sky: needle-drops rain on every foe' });
def({ id: 'p_HAND', form: 'pintsize', name: 'Hand-off jab', kind: 'handoff', startup: 4, active: 2, recovery: 6, lunge: 0.1, hits: [L({ dmg: 3, stagger: 6, reach: 0.2, up: 0.3, radius: 0.6, push: 0.4, pop: 0.3 })] });
def({ id: 'p_ENT', form: 'pintsize', name: 'Entrance splash', kind: 'entrance', startup: 5, active: 3, recovery: 12, lunge: 0.1, hits: [L({ dmg: 7, stagger: 12, kind: 'heavy', reach: 0.2, up: 0.3, radius: 0.9, push: 2.5 })] });
def({ id: 'p_ENTA', form: 'pintsize', name: 'Entrance splash (air)', kind: 'entrance', air: true, startup: 4, active: 3, recovery: 10, lunge: 0.1, float: 0.2, hits: [L({ dmg: 6, stagger: 10, kind: 'heavy', reach: 0.2, up: 0.2, radius: 0.9, push: 0.4 })], next: { L: 'p_AL1', H: 'p_AH' } });
def({ id: 'p_S', form: 'pintsize', name: 'Dew Lance', kind: 'special', cd: 48, airOk: false, startup: 14, active: 1, recovery: 16, lunge: 0, charge: { max: 90, min: 60, to: 'p_SC' }, hits: [], info: 'a pressurised water shot to 30 m (1 orb charge): triple damage on a foe winding up or hit from behind; hold: Full Lance' });
def({ id: 'p_SC', form: 'pintsize', name: 'Full Lance', kind: 'special', startup: 2, active: 1, recovery: 20, lunge: 0, hits: [], info: 'a beam that pierces everything in a line (3 orb charges)' });
def({ id: 'p_P2', form: 'pintsize', name: 'Harvest', kind: 'special', cd: 10, startup: 4, active: 2, recovery: 6, hold: 180, lunge: 0, hits: [], info: 'hold: pulls moisture into the orb, a charge every half second (max 6); twice as fast in rain or by water' });
def({ id: 'p_P3', form: 'pintsize', name: 'Mist Screen', kind: 'special', cd: 360, airOk: true, startup: 8, active: 2, recovery: 12, lunge: 0, hits: [], info: 'a 6 m fog bank for 6 s (2 orb charges): foes lose track of PINTSIZE' });
def({ id: 'p_P4', form: 'pintsize', name: 'Ride Along', kind: 'special', cd: 240, drive: true, startup: 6, active: 180, recovery: 12, lunge: 0, hits: [], info: 'leaps onto a foe and crawls under its armour: jabs it from inside and steers it into the others; press again to hop off' });
def({ id: 'p_V2', form: 'pintsize', name: 'Bank Shot', kind: 'special', cd: 60, startup: 14, active: 1, recovery: 16, lunge: 0, hits: [], info: 'forward + P1: a Dew Lance that bounces off up to two walls and turns towards a foe after each (1 orb charge); a bank into a back is a weak-point hit' });
def({ id: 'p_V3', form: 'pintsize', name: 'Mist Decoy', kind: 'special', cd: 360, airOk: true, startup: 8, active: 2, recovery: 12, lunge: 0, hits: [], info: 'back + P3: a PINTSIZE-shaped puff of mist that foes attack for 4 s (1 orb charge)' });
def({ id: 'p_V4', form: 'pintsize', name: 'Deep Ride', kind: 'special', drive: true, startup: 10, active: 180, recovery: 12, lunge: 0, hits: [], info: 'hold P4 on board: crawls deep into the joints. A machine freezes for 3 s and then falls; a living foe is stunned' });
def({ id: 'p_A2', form: 'pintsize', name: 'Bubble Float', kind: 'special', air: true, airOk: true, drive: true, cd: 60, startup: 4, active: 2, recovery: 8, hold: 240, lunge: 0, hits: [], info: 'air P2 (hold): blows the orb into a bubble and floats in it; the stick steers, the wind carries' });
def({ id: 'p_N1', form: 'pintsize', name: 'Keyhole', kind: 'special', drive: true, startup: 6, active: 30, recovery: 6, lunge: 0, hits: [], info: 'walk into a keyhole or a vent: crawls through and picks the lock from inside' });
def({ id: 'p_N2', form: 'pintsize', name: 'Fill Trough', kind: 'special', cd: 20, startup: 10, active: 30, recovery: 10, lunge: 0, hits: [], info: 'P2 at a trough: empties the orb into it (six charges fill it)' });
def({ id: 'p_S2', form: 'pintsize', name: 'Flash Flood', kind: 'super', startup: 16, active: 30, recovery: 30, lunge: 0, hits: [], info: 'hold Super: the orb bursts into a 10 m wave that washes foes away and steams the burning ones' });
def({ id: 'p_K', form: 'pintsize', name: 'Too Small', kind: 'special', startup: 1, active: 10, recovery: 12, lunge: 0, hits: [], info: 'after a parry: hops onto the swinging limb and lances the weak point at point-blank' });

export const MOVES = M;

/** the move each button starts from neutral, per form; P = the four powers (P1 is the old Special button) */
export interface Starter { L: string; H: string; S: string; P: string[]; AL: string; AH?: string; FIN?: string; SUP?: string; HAND?: string; ENT?: string; ENTA?: string }
export const STARTERS: Record<FormId, Starter> = {
  human: { L: 'h_L1', H: 'h_H', S: 'h_S', P: ['h_S', 'h_P2', 'h_P3', 'h_P4'], AL: 'h_AL1', SUP: 'h_SUP' },
  brawn: { L: 'b_L1', H: 'b_H', S: 'b_S', P: ['b_S', 'b_P2', 'b_P3', 'b_P4'], AL: 'b_AL1', AH: 'b_AH', FIN: 'b_FIN', SUP: 'b_SUP', HAND: 'b_HAND', ENT: 'b_ENT', ENTA: 'b_ENTA' },
  onetwo: { L: 'o_L1', H: 'o_H1', S: 'o_S', P: ['o_S', 'o_P2', 'o_P3', 'o_P4'], AL: 'o_AL1', AH: 'o_AH', FIN: 'o_FIN', SUP: 'o_SUP', HAND: 'o_HAND', ENT: 'o_ENT', ENTA: 'o_ENTA' },
  rush: { L: 'r_L1', H: 'r_H', S: 'r_S', P: ['r_S', 'r_P2', 'r_P3', 'r_P4'], AL: 'r_AL1', AH: 'r_AH', FIN: 'r_FIN', SUP: 'r_SUP', HAND: 'r_HAND', ENT: 'r_ENT', ENTA: 'r_ENTA' },
  uturn: { L: 'u_L1', H: 'u_H', S: 'u_S', P: ['u_S', 'u_P2', 'u_P3', 'u_P4'], AL: 'u_AL1', AH: 'u_AH', FIN: 'u_FIN', SUP: 'u_SUP', HAND: 'u_HAND', ENT: 'u_ENT', ENTA: 'u_ENTA' },
  hangtime: { L: 'g_L1', H: 'g_H', S: 'g_S', P: ['g_S', 'g_P2', 'g_P3', 'g_P4'], AL: 'g_AL1', AH: 'g_AH', FIN: 'g_FIN', SUP: 'g_SUP', HAND: 'g_HAND', ENT: 'g_ENT', ENTA: 'g_ENTA' },
  airmail: { L: 'a_L1', H: 'a_H', S: 'a_S', P: ['a_S', 'a_P2', 'a_P3', 'a_P4'], AL: 'a_AL1', AH: 'a_AH', FIN: 'a_FIN', SUP: 'a_SUP', HAND: 'a_HAND', ENT: 'a_ENT', ENTA: 'a_ENTA' },
  pintsize: { L: 'p_L1', H: 'p_H', S: 'p_S', P: ['p_S', 'p_P2', 'p_P3', 'p_P4'], AL: 'p_AL1', AH: 'p_AH', FIN: 'p_FIN', SUP: 'p_SUP', HAND: 'p_HAND', ENT: 'p_ENT', ENTA: 'p_ENTA' },
};

export interface FormStats { run: number; sprint: number; jump: number; radius: number; height: number; armor: number; drain: number; airControl: number }
/** drain: Warmth multiplier (heavy 1.2x, light 0.8x); armor: damage taken multiplier */
export const STATS: Record<FormId, FormStats> = {
  human: { run: 6.5, sprint: 9.0, jump: 1.45, radius: 0.32, height: 1.45, armor: 1.2, drain: 0, airControl: 1 },
  brawn: { run: 5.0, sprint: 6.5, jump: 1.0, radius: 0.85, height: 3.4, armor: 0.6, drain: 1.2, airControl: 0.5 },
  onetwo: { run: 6.2, sprint: 8.5, jump: 1.6, radius: 0.5, height: 1.8, armor: 0.9, drain: 1.0, airControl: 0.9 },
  rush: { run: 8.5, sprint: 13.0, jump: 1.3, radius: 0.45, height: 1.8, armor: 1.0, drain: 0.8, airControl: 1 },
  uturn: { run: 5.6, sprint: 8.0, jump: 1.2, radius: 0.5, height: 1.8, armor: 0.85, drain: 1.0, airControl: 0.8 },
  hangtime: { run: 7.0, sprint: 10.0, jump: 1.7, radius: 0.4, height: 2.05, armor: 1.0, drain: 0.9, airControl: 1 },
  airmail: { run: 6.8, sprint: 9.5, jump: 1.8, radius: 0.42, height: 2.3, armor: 1.0, drain: 1.0, airControl: 1.4 },
  // 8 cm: it scurries at a third of Juno's pace and hops 45 cm (five times its height); fragile when something does land
  pintsize: { run: 2.6, sprint: 3.8, jump: 0.45, radius: 0.05, height: 0.08, armor: 1.3, drain: 0.7, airControl: 1.2 },
};

export function moveTotal(m: Move) { return m.startup + m.active + m.recovery; }
