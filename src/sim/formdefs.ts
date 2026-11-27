// (forms as data) The one place a form's simple facts live: its id, its name, its colour, how the camera sits behind it,
// how tall its fighting stance is, the run speed its gait is authored at, how high it rests when it lies down. The tables
// the rest of the game reads (FORM_NAME, HERO, DIST, SHOULDER, STANCE_H, RUN, LIE ...) are built from this list, so a new
// form starts as ONE entry here; its stats, number key, buttons and gait are here too; the typechecker then lists what it still needs (a rig,
// a stance and a guard pose, a model in view/models.ts) and the moves themselves are in moves.ts. No imports: everything may import this.
export interface FormDef {
  name: string;
  /** the hero colour: HUD, sparks, aura */ colour: string;
  /** camera: distance behind and shoulder offset (m) */ cam: [number, number];
  /** stance height factor (poses.ts), the run speed the gait animation is authored at (m/s), the root lift lying flat (m) */
  stanceH: number; runAnim: number; lie: number;
  /** the number key that calls it (0 = Juno himself) */ key: number;
  /** the prefix of its move ids in moves.ts (`<p>_L1`, `<p>_H`, `<p>_S`, `<p>_P2` ...): the buttons start those moves; `starter` replaces the list for a form that differs */
  moves: string; starter?: Starter;
  /** how it moves: speeds (m/s), jump height (m), body radius and height (m), damage taken (armor), Warmth drain, air control */
  stats: FormStats;
  /** its walk: idle clip, the clips of the speed blend, foot width walking and idle (m), cadence, the speed the idle blends out at */
  gait: Gait;
}
/** the move each button starts from neutral; P = the four powers (P1 is the old Special button) */
export interface Starter { L: string; H: string; S: string; P: string[]; AL: string; AH?: string; FIN?: string; SUP?: string; HAND?: string; ENT?: string; ENTA?: string }
/** drain: Warmth multiplier (heavy 1.2x, light 0.8x); armor: damage taken multiplier */
export interface FormStats { run: number; sprint: number; jump: number; radius: number; height: number; armor: number; drain: number; airControl: number }
export interface Gait {
  idle: string; keys: { clip: string; v: number }[];
  /** foot width from the centre line (m) when walking and when idle */
  walkX: number; idleX: number;
  /** period multiplier against Froude scaling (> 1: slower, heavier cadence) */
  cadence: number;
  /** below this speed the idle blends in */
  idleOut: number;
}
export const FORM_DEFS = {
  human: { name: 'JUNO', colour: '#39ff88', cam: [3.3, 0.8], stanceH: 0.5, runAnim: 6.5, lie: 0.1, key: 0, moves: 'h', starter: { L: 'h_L1', H: 'h_H', S: 'h_S', P: ['h_S', 'h_P2', 'h_P3', 'h_P4'], AL: 'h_AL1', SUP: 'h_SUP' },
    stats: { run: 6.5, sprint: 9.0, jump: 1.45, radius: 0.32, height: 1.45, armor: 1.2, drain: 0, airControl: 1 },
    gait: { idle: 'idle_teen', keys: [{ clip: 'walk_teen', v: 1.0 }, { clip: 'jog', v: 3.2 }, { clip: 'sprint', v: 6.5 }], walkX: 0.085, idleX: 0.11, cadence: 1, idleOut: 0.6 } },
  brawn: { name: 'BRAWNSTONE', colour: '#7dff4a', cam: [6.6, 2.0], stanceH: 1.0, runAnim: 5, lie: 0.42, key: 1, moves: 'b',
    stats: { run: 5.0, sprint: 6.5, jump: 1.0, radius: 0.85, height: 3.4, armor: 0.6, drain: 1.2, airControl: 0.5 },
    gait: { idle: 'idle_strong', keys: [{ clip: 'walk_strong', v: 1.0 }, { clip: 'run', v: 5.0 }], walkX: 0.4, idleX: 0.42, cadence: 1.18, idleOut: 0.6 } },
  onetwo: { name: '1-2', colour: '#2dffb0', cam: [3.9, 1.0], stanceH: 0.6, runAnim: 6.2, lie: 0.17, key: 2, moves: 'o', starter: { L: 'o_L1', H: 'o_H1', S: 'o_S', P: ['o_S', 'o_P2', 'o_P3', 'o_P4'], AL: 'o_AL1', AH: 'o_AH', FIN: 'o_FIN', SUP: 'o_SUP', HAND: 'o_HAND', ENT: 'o_ENT', ENTA: 'o_ENTA' },
    stats: { run: 6.2, sprint: 8.5, jump: 1.6, radius: 0.5, height: 1.8, armor: 0.9, drain: 1.0, airControl: 0.9 },
    gait: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.4 }, { clip: 'jog', v: 3.4 }, { clip: 'sprint', v: 6.2 }], walkX: 0.13, idleX: 0.15, cadence: 1, idleOut: 0.6 } },
  rush: { name: 'RUSH HOUR', colour: '#b6ff3a', cam: [4.1, 1.0], stanceH: 0.6, runAnim: 8.5, lie: 0.14, key: 3, moves: 'r',
    stats: { run: 8.5, sprint: 13.0, jump: 1.3, radius: 0.45, height: 1.8, armor: 1.0, drain: 0.8, airControl: 1 },
    gait: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.5 }, { clip: 'jog', v: 3.6 }, { clip: 'sprint', v: 8.5 }], walkX: 0.11, idleX: 0.12, cadence: 0.95, idleOut: 0.6 } },
  uturn: { name: 'U-TURN', colour: '#3dffa0', cam: [4.2, 1.1], stanceH: 0.6, runAnim: 5.6, lie: 0.18, key: 4, moves: 'u',
    stats: { run: 5.6, sprint: 8.0, jump: 1.2, radius: 0.5, height: 1.8, armor: 0.85, drain: 1.0, airControl: 0.8 },
    gait: { idle: 'idle_strong', keys: [{ clip: 'walk_strong', v: 1.2 }, { clip: 'jog', v: 3.2 }, { clip: 'run', v: 5.6 }], walkX: 0.14, idleX: 0.16, cadence: 1.08, idleOut: 0.6 } },
  hangtime: { name: 'HANGTIME', colour: '#22e07a', cam: [4.4, 1.1], stanceH: 0.6, runAnim: 7, lie: 0.14, key: 5, moves: 'g',
    stats: { run: 7.0, sprint: 10.0, jump: 1.7, radius: 0.4, height: 2.05, armor: 1.0, drain: 0.9, airControl: 1 },
    gait: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.4 }, { clip: 'jog', v: 3.6 }, { clip: 'sprint', v: 7.0 }], walkX: 0.11, idleX: 0.13, cadence: 1, idleOut: 0.6 } },
  airmail: { name: 'AIRMAIL', colour: '#a8ffcf', cam: [4.8, 1.2], stanceH: 0.6, runAnim: 6.8, lie: 0.14, key: 6, moves: 'a',
    stats: { run: 6.8, sprint: 9.5, jump: 1.8, radius: 0.42, height: 2.3, armor: 1.0, drain: 1.0, airControl: 1.4 },
    gait: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 1.4 }, { clip: 'jog', v: 3.6 }, { clip: 'sprint', v: 6.8 }], walkX: 0.11, idleX: 0.12, cadence: 1, idleOut: 0.6 } },
  // 8 cm: it scurries at a third of Juno's pace and hops 45 cm (five times its height); fragile when something does land
  // 8 cm: its 2.6 m/s is a flat-out scurry, legs a blur (the cadence is what sells the size)
  pintsize: { name: 'PINTSIZE', colour: '#7fe8d8', cam: [0.62, 0.09], stanceH: 0.5, runAnim: 2.6, lie: 0.14, key: 7, moves: 'p',
    stats: { run: 2.6, sprint: 3.8, jump: 0.45, radius: 0.05, height: 0.08, armor: 1.3, drain: 0.7, airControl: 1.2 },
    gait: { idle: 'idle_calm', keys: [{ clip: 'walk', v: 0.5 }, { clip: 'jog', v: 1.3 }, { clip: 'sprint', v: 2.6 }], walkX: 0.11, idleX: 0.13, cadence: 2.6, idleOut: 0.6 } },
} satisfies Record<string, FormDef>;
/** the buttons' moves of a form: the standard list from its prefix, or its own */
export const starterOf = (d: FormDef): Starter => d.starter ?? { L: `${d.moves}_L1`, H: `${d.moves}_H`, S: `${d.moves}_S`, P: [`${d.moves}_S`, `${d.moves}_P2`, `${d.moves}_P3`, `${d.moves}_P4`], AL: `${d.moves}_AL1`, AH: `${d.moves}_AH`, FIN: `${d.moves}_FIN`, SUP: `${d.moves}_SUP`, HAND: `${d.moves}_HAND`, ENT: `${d.moves}_ENT`, ENTA: `${d.moves}_ENTA` };
export type FormId = keyof typeof FORM_DEFS;
export const FORMS = Object.keys(FORM_DEFS) as FormId[];
/** a record with one entry per form */
export const perForm = <T,>(f: (k: FormId) => T): Record<FormId, T> => Object.fromEntries(FORMS.map((k) => [k, f(k)])) as Record<FormId, T>;
