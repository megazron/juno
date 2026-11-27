// Fixed-step clock: turns real time into 60 Hz sim steps, slowed while the sim asks for slow-mo.
// The browser loop and the feel test both use it, so slow-mo durations are measured the way the player sees them.
import type { Sim } from './sim.ts';
export class Clock {
  acc = 0;
  sim: Sim;
  constructor(sim: Sim) { this.sim = sim; }
  /** advance by realDt seconds; calls step() once per sim frame (at most maxSteps); returns the interpolation alpha */
  advance(realDt: number, step: () => void, maxSteps = 5): number {
    let frames = Math.min(realDt, 0.1) * 60, n = 0;
    while (frames > 1e-9) {
      const slow = this.sim.slowmo > 0;
      const chunk = slow ? Math.min(frames, this.sim.slowmo) : frames;
      if (slow) this.sim.slowmo = Math.max(0, this.sim.slowmo - chunk);
      this.acc += chunk * (slow ? this.sim.slowScale : 1);
      frames -= chunk;
      while (this.acc >= 1 && n < maxSteps) { this.acc -= 1; step(); n++; }
      if (n >= maxSteps) { this.acc = Math.min(this.acc, 1); break; }
    }
    return this.acc;
  }
}
