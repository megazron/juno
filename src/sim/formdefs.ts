// (forms as data) The one place a form's simple facts live: its id, its name, its colour, how the camera sits behind it,
// how tall its fighting stance is, the run speed its gait is authored at, how high it rests when it lies down. The tables
// the rest of the game reads (FORM_NAME, HERO, DIST, SHOULDER, STANCE_H, RUN, LIE ...) are built from this list, so a new
// form starts as ONE entry here; the typechecker then lists what it still needs (frame data in moves.ts STATS / STARTERS,
// a rig, a stance and a guard pose, a gait, a model in view/models.ts). No imports: everything may import this.
export interface FormDef {
  name: string;
  /** the hero colour: HUD, sparks, aura */ colour: string;
  /** camera: distance behind and shoulder offset (m) */ cam: [number, number];
  /** stance height factor (poses.ts), the run speed the gait animation is authored at (m/s), the root lift lying flat (m) */
  stanceH: number; runAnim: number; lie: number;
}
export const FORM_DEFS = {
  human: { name: 'JUNO', colour: '#39ff88', cam: [3.3, 0.8], stanceH: 0.5, runAnim: 6.5, lie: 0.1 },
  brawn: { name: 'BRAWNSTONE', colour: '#7dff4a', cam: [6.6, 2.0], stanceH: 1.0, runAnim: 5, lie: 0.42 },
  onetwo: { name: '1-2', colour: '#2dffb0', cam: [3.9, 1.0], stanceH: 0.6, runAnim: 6.2, lie: 0.17 },
  rush: { name: 'RUSH HOUR', colour: '#b6ff3a', cam: [4.1, 1.0], stanceH: 0.6, runAnim: 8.5, lie: 0.14 },
  uturn: { name: 'U-TURN', colour: '#3dffa0', cam: [4.2, 1.1], stanceH: 0.6, runAnim: 5.6, lie: 0.18 },
  hangtime: { name: 'HANGTIME', colour: '#22e07a', cam: [4.4, 1.1], stanceH: 0.6, runAnim: 7, lie: 0.14 },
  airmail: { name: 'AIRMAIL', colour: '#a8ffcf', cam: [4.8, 1.2], stanceH: 0.6, runAnim: 6.8, lie: 0.14 },
  pintsize: { name: 'PINTSIZE', colour: '#7fe8d8', cam: [1.15, 0.16], stanceH: 0.5, runAnim: 2.6, lie: 0.14 },
} satisfies Record<string, FormDef>;
export type FormId = keyof typeof FORM_DEFS;
export const FORMS = Object.keys(FORM_DEFS) as FormId[];
/** a record with one entry per form */
export const perForm = <T,>(f: (k: FormId) => T): Record<FormId, T> => Object.fromEntries(FORMS.map((k) => [k, f(k)])) as Record<FormId, T>;
