// Camera kick per hit kind (DESIGN.md section 5). Pure numbers, no three.js, so the feel test can check them.
import type { HitKind } from '../sim/moves.ts';
export interface Kick { push: number; rollDeg: number; tiltUpDeg: number; fovDeg: number; fovIn: number; fovOut: number; shake: number }
export const KICK: Record<HitKind, Kick> = {
  light: { push: 0.04, rollDeg: 0, tiltUpDeg: 0, fovDeg: 0, fovIn: 0, fovOut: 0, shake: 0.04 },
  heavy: { push: 0.12, rollDeg: 2, tiltUpDeg: 0, fovDeg: 0, fovIn: 0, fovOut: 0, shake: 0.12 },
  spike: { push: 0.12, rollDeg: 2, tiltUpDeg: 0, fovDeg: 0, fovIn: 0, fovOut: 0, shake: 0.14 },
  launcher: { push: 0.08, rollDeg: 0, tiltUpDeg: 4, fovDeg: 0, fovIn: 0, fovOut: 0, shake: 0.08 },
  finisher: { push: 0.12, rollDeg: 2, tiltUpDeg: 0, fovDeg: -6, fovIn: 6, fovOut: 14, shake: 0.22 },
  super: { push: 0.12, rollDeg: 2, tiltUpDeg: 0, fovDeg: -6, fovIn: 6, fovOut: 14, shake: 0.26 },
};
