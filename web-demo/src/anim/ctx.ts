// The player's animation context from the sim state. Shared by the renderer (main.ts) and the body-vs-body probe
// (tools/body_test.ts), so the probe checks the same pose the game draws.
import type { Sim } from '../sim/sim.ts';
import type { FormId } from '../sim/moves.ts';
import type { AnimCtx } from './poses.ts';
import { STATS } from '../sim/moves.ts';
import { gaitCycle } from './gait.ts';

/** the gait phase the poses read: 2 pi per gait cycle (0 = left foot strike, pi = right). The callers pass their
 *  running `runPhase` (height-scaled distance, main.ts and tools/body_test.ts); I turn its growth back into metres and
 *  advance the gait by distance / cycle length, so planted feet keep pace with the ground. Stored on the context. */
function gaitPhase(anim: AnimCtx & { runIn?: number; gait?: number }, form: FormId, runPhase: number, speed: number): number {
  let d = runPhase - (anim.runIn ?? runPhase);
  if (!(d > 0) || d > 20) d = 0; // first call, a reset or a jump
  anim.runIn = runPhase;
  const metres = d * Math.max(0.6, STATS[form].height * 0.62) / 1.6;
  anim.gait = ((anim.gait ?? 0) + (Math.PI * 2 * metres) / gaitCycle(form, speed)) % (Math.PI * 2);
  return anim.gait;
}

export function playerCtx(sim: Sim, anim: AnimCtx, form: FormId, runPhase: number, alpha: number, t: number): AnimCtx {
  const p = sim.p, b = p.b;
  const hs = Math.hypot(b.vx, b.vz);
  const phase = gaitPhase(anim, form, runPhase, b.ground ? hs : 0);
  Object.assign(anim, {
    form, state: p.state === 'free' ? 'free' : p.state, move: p.move, mf: p.mf + (p.freeze > 0 || p.state !== 'move' ? 0 : alpha), stateT: p.st,
    speed: b.ground ? hs : 0, phase, air: !b.ground, vy: b.vy, t, charge: p.chargeF, rush: p.speed,
    dodgeBack: p.state === 'dodge' ? Math.max(0, -(p.dodgeDir.x * Math.sin(b.yaw) + p.dodgeDir.z * Math.cos(b.yaw))) : 0,
    dodgeSide: p.state === 'dodge' ? p.dodgeDir.x * Math.cos(b.yaw) - p.dodgeDir.z * Math.sin(b.yaw) : 0,
    mantleT: p.mantle ? p.mantle.f / p.mantle.len : 0, fly: p.pw.flying ? hs : 0, tfT: p.tf ? p.tf.f : 0, wallSide: p.wall ? 1 : 0,
  });
  if (p.state === 'free' && !b.ground) anim.state = 'air';
  anim.downLeft = p.ko > 0 ? p.ko : p.state === 'down' ? p.stun : 0;
  if (p.ko > 0) { anim.state = 'down'; anim.stateT = 90 - p.ko; }
  return anim;
}
