// Scripted play for recordings and smoke tests: a list of steps that press buttons the way a player would (through the
// same InputFrame path as the keyboard), reading the sim only to time its presses. Pure: runs in node too.
import { B } from './sim/sim.ts';
import { perForm } from './sim/moves.ts';
import { POWER_DEMOS } from './demo_powers.ts';
import type { Sim, InputFrame, EKind, Enemy } from './sim/sim.ts';

export interface Step {
  tap?: number; hold?: number; f?: number; move?: 'to' | 'away' | 'left' | 'right' | [number, number]; sprint?: boolean;
  target?: EKind; range?: number; until?: (s: Sim) => boolean; max?: number; do?: (s: Sim) => void; say?: string;
}
export interface Demo { setup?: (s: Sim) => void; steps: Step[]; cam?: number; /** (powers) events the demo must produce (tools/demo_check.ts): 'power:ID' for a power, 'prop:KIND', or an event name */ expect?: string[] }

const near = (s: Sim, k?: EKind): Enemy | null => {
  let best: Enemy | null = null, bd = 1e9;
  for (const e of s.enemies) { if (e.state === 'dead' || (k && e.kind !== k)) continue; const d = Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z); if (d < bd) { bd = d; best = e; } }
  return best;
};
const dist = (s: Sim, e: Enemy | null) => (e ? Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z) : 99);
const doneMove = (s: Sim) => s.p.state === 'free' || s.p.state === 'guard';
const hitRec = (s: Sim) => !!s.p.move && s.p.hitConfirmed && s.p.mf >= s.p.move.startup + s.p.move.active;
const tap = (b: number, f = 12): Step => ({ tap: b, f });
const wait = (until: (s: Sim) => boolean, max = 120): Step => ({ until, max });
const string = (bs: number[], f = 11) => bs.map((b) => tap(b, f));

export function stepper(sim: Sim, demo: Demo) {
  demo.setup?.(sim);
  let i = 0, k = 0;
  return (): InputFrame | null => {
    while (i < demo.steps.length) {
      const st = demo.steps[i];
      if (k === 0 && st.do) st.do(sim);
      let held = 0, mx = 0, mz = 0;
      const tgt = near(sim, st.target);
      if (st.move) {
        let dx = 0, dz = 0;
        if (Array.isArray(st.move)) { dx = st.move[0] - sim.p.b.x; dz = st.move[1] - sim.p.b.z; }
        else if (tgt) { dx = tgt.b.x - sim.p.b.x; dz = tgt.b.z - sim.p.b.z; if (st.move === 'away') { dx = -dx; dz = -dz; } if (st.move === 'left') { const t = dx; dx = -dz; dz = t; } if (st.move === 'right') { const t = dx; dx = dz; dz = -t; } }
        const l = Math.hypot(dx, dz) || 1; mx = dx / l; mz = dz / l;
        if (st.sprint) held |= B.D;
      }
      let done = false;
      if (st.tap !== undefined) { held |= k === 0 ? st.tap : 0; done = k + 1 >= (st.f ?? 2); }
      else if (st.hold !== undefined) { held |= st.hold; done = k + 1 >= (st.f ?? 1); }
      else if (st.until) { done = st.until(sim) || k >= (st.max ?? 120); }
      else if (st.move && st.range !== undefined) { done = dist(sim, tgt) <= st.range || Array.isArray(st.move) && Math.hypot(st.move[0] - sim.p.b.x, st.move[1] - sim.p.b.z) < st.range || k >= (st.max ?? 300); }
      else done = k + 1 >= (st.f ?? 1);
      k++;
      if (done) { i++; k = 0; }
      return { held, mx, mz };
    }
    return null;
  };
}

export function runDemo(sim: Sim, input: { script: ((f: number) => InputFrame | null) | null }, demo: Demo, getYaw: () => number, setYaw: (y: number) => void) {
  const next = stepper(sim, demo);
  input.script = () => {
    const r = next();
    // keep the camera behind the player, looking past it at the fight, a little to the side
    // (powers) with no foe within 9 m (traversal, puzzles) look where the player is going
    const t0 = near(sim), t = t0 && Math.hypot(t0.b.x - sim.p.b.x, t0.b.z - sim.p.b.z) < 9 ? t0 : null; { const want = t ? Math.atan2(t.b.x - sim.p.b.x, t.b.z - sim.p.b.z) + (demo.cam ?? (sim.p.form === 'brawn' ? 0.95 : 0.35)) : sim.p.b.yaw + (demo.cam ?? 0.35); let d = want - getYaw(); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; setYaw(getYaw() + d * 0.05); }
    if (!r) { input.script = null; return { held: 0, mx: 0, mz: 0 }; }
    return r;
  };
}

const passive = (s: Sim) => { s.settings.passive = true; s.settings.autoRespawn = false; for (const e of s.enemies) e.passive = true; };
const only = (kinds: { kind: EKind; x: number; z: number }[], live = false) => (s: Sim) => {
  s.enemies = []; s.respawnQ = []; s.lastWave = [];
  s.settings.passive = !live; s.settings.autoRespawn = false; s.settings.warmthDrain = false;
  s.p.b.x = 0; s.p.b.z = 6; s.p.b.yaw = Math.PI;
  s.wave(kinds); for (const e of s.enemies) { e.passive = !live; e.b.yaw = Math.atan2(s.p.b.x - e.b.x, s.p.b.z - e.b.z); }
};
void passive;

const airString = (bs: number[]) => [wait((s) => s.p.b.vy < 2 && !s.p.b.ground, 40), ...bs.map((b) => tap(b, 10))];
const chase = (): Step[] => [wait(hitRec, 60), tap(B.J, 2)];

export const DEMOS: Record<string, Demo> = {
  // BRAWNSTONE on a coated Gloss Hound: transform, crack the coat, launcher, air string, spike, ground bounce, finisher
  brawn: {
    setup: (s) => { only([{ kind: 'hound', x: 0, z: 0 }])(s); s.enemies[0].hp = 150; },
    steps: [
      { move: 'to', range: 4.2, max: 120 }, tap(B.T1, 30),
      { move: 'to', range: 2.6, max: 60 },
      tap(B.H, 34), ...string([B.L, B.L, B.L], 12), wait(doneMove, 50),
      { move: 'to', range: 2.4, max: 30 },
      tap(B.L, 11), tap(B.L, 11), tap(B.H, 2), ...chase(), ...airString([B.L, B.L, B.H]),
      wait((s) => s.p.b.ground && doneMove(s), 90), { move: 'to', range: 2.6, max: 40 },
      wait((s) => (near(s)?.dizzy ?? 0) > 0, 5), tap(B.H, 80), { f: 50 },
    ],
  },
  // Rethread: BRAWNSTONE launches, 1-2 takes the juggle in the air, RUSH HOUR finishes it, then a Rethread Finisher
  rethread: {
    setup: (s) => { only([{ kind: 'varnisher', x: 0, z: 0 }])(s); s.enemies[0].staggerMax = 140; s.enemies[0].hp = 160; s.p.uses = perForm(() => 3); s.formChange('brawn'); },
    steps: [
      { move: 'to', range: 2.3, max: 120 },
      tap(B.L, 11), tap(B.L, 11), tap(B.H, 2), ...chase(), ...airString([B.L]), wait((s) => s.p.hitConfirmed, 20), tap(B.T2, 2),
      wait((s) => s.p.form === 'onetwo' && s.p.hitConfirmed, 40), tap(B.L, 9), tap(B.L, 9), tap(B.L, 9), wait((s) => s.p.hitConfirmed, 20), tap(B.T3, 2),
      wait((s) => s.p.form === 'rush' && s.p.hitConfirmed, 40), tap(B.L, 8), tap(B.L, 8), tap(B.H, 30),
      wait((s) => s.p.b.ground && doneMove(s), 90), { move: 'to', range: 1.9, max: 60 },
      ...string([B.L, B.L, B.L, B.L, B.L], 9), wait(doneMove, 40), { move: 'to', range: 1.9, max: 60 },
      ...string([B.L, B.L, B.L], 9), wait((s) => (near(s)?.dizzy ?? 0) > 0 && doneMove(s), 200), { move: 'to', range: 2.0, max: 40 }, tap(B.T1, 80), { f: 40 },
    ],
  },
  // defence against live enemies with 1-2: perfect parry a Shellback bash, Shell Bank a hit, banked Snap breaks the guard
  defend: {
    setup: (s) => { only([{ kind: 'shell', x: 0, z: 2 }], true)(s); s.p.uses = perForm(() => 3); s.formChange('onetwo'); s.settings.infiniteSpark = true; },
    steps: [
      { move: 'to', range: 2.3, max: 120 },
      wait((s) => { const e = near(s); return !!e && e.state === 'windup' && e.atk?.id === 'bash' && e.st >= e.atk.windup - 2; }, 400), tap(B.G, 3),
      wait((s) => s.p.riposte > 0 || s.p.state === 'hitstun', 20), ...string([B.L, B.L, B.L], 10), wait(doneMove, 60),
      { move: 'to', range: 2.3, max: 60 },
      wait((s) => { const e = near(s); return !!e && e.state === 'windup' && e.atk?.id === 'bash' && e.st >= e.atk.windup - 6; }, 400), { hold: B.S, f: 24 },
      { move: 'to', range: 2.0, max: 20 }, ...string([B.L, B.L, B.L], 11), wait(doneMove, 50),
      { move: 'to', range: 2.0, max: 30 }, tap(B.L, 11), tap(B.L, 11), tap(B.H, 2), ...chase(), ...airString([B.L, B.L, B.L, B.H]),
      wait((s) => s.p.b.ground, 80), { f: 60 },
    ],
  },
  // RUSH HOUR: an accelerating flurry, Seep through a Shellback to its back, splash-slam trap, and a Varnisher glob parried
  rush: {
    setup: (s) => { only([{ kind: 'shell', x: 0, z: 1 }, { kind: 'varnisher', x: 5, z: -6 }])(s); s.p.uses = perForm(() => 3); s.formChange('rush'); s.settings.infiniteSpark = true; },
    steps: [
      { move: 'to', target: 'shell', range: 3.2, max: 120, sprint: true }, { move: 'to', target: 'shell', until: (s) => s.p.state === 'free', max: 30 }, tap(B.S, 34),
      { do: (s) => { const e = near(s, 'shell')!; s.p.b.yaw = Math.atan2(e.b.x - s.p.b.x, e.b.z - s.p.b.z); } },
      { move: 'to', target: 'shell', range: 1.8, max: 30 }, ...string([B.L, B.L, B.L, B.L, B.L], 8), wait(doneMove, 50),
      { move: 'to', target: 'varnisher', range: 2.0, max: 120, sprint: true }, ...string([B.L, B.L, B.H], 11), ...chase(), ...airString([B.L, B.L, B.L, B.H]),
      wait((s) => s.p.b.ground && doneMove(s), 80), { move: 'to', target: 'varnisher', range: 1.8, max: 40 }, tap(B.H, 40),
      { do: (s) => { for (const e of s.enemies) if (e.kind === 'varnisher') { e.passive = false; e.state = 'windup'; e.atk = { id: 'glob', windup: 30, active: 1, recover: 24, dmg: 4, kind: 'light', reach: 0, up: 1.1, radius: 0.35, dash: 0, proj: true, push: 0 }; e.st = 0; } } },
      { move: 'away', target: 'varnisher', f: 26 },
      wait((s) => s.projs.some((q) => Math.hypot(q.x - s.p.b.x, q.z - s.p.b.z) < 1.4), 90), tap(B.G, 30), { f: 40 },
    ],
  },
  // get-ups: BRAWNSTONE launches a Gloss Hound and a Varnisher and lets them fall and get up; then a live Shellback's
  // charge knocks BRAWNSTONE down and it gets up
  getup: {
    setup: (s) => { only([{ kind: 'hound', x: -1.5, z: 1 }, { kind: 'varnisher', x: 2.5, z: 0 }])(s); s.p.uses = perForm(() => 3); s.formChange('brawn'); for (const e of s.enemies) { e.hp = 400; e.coat = 0; } },
    steps: [
      { move: 'to', target: 'hound', range: 2.3, max: 120 }, tap(B.L, 11), tap(B.L, 11), tap(B.H, 40),
      wait((s) => s.enemies.some((e) => e.kind === 'hound' && e.state === 'getup'), 160), wait((s) => s.enemies.every((e) => e.state !== 'getup'), 40), { f: 20 },
      { move: 'to', target: 'varnisher', range: 2.3, max: 120 }, tap(B.L, 11), tap(B.L, 11), tap(B.H, 40),
      wait((s) => s.enemies.some((e) => e.kind === 'varnisher' && e.state === 'getup'), 160), wait((s) => s.enemies.every((e) => e.state !== 'getup'), 40), { f: 20 },
      { do: (s) => { s.spawn('shell', s.p.b.x + Math.sin(s.p.b.yaw) * 6, s.p.b.z + Math.cos(s.p.b.yaw) * 6, false); const e = s.enemies[s.enemies.length - 1]; e.shield = true; } },
      { f: 10 },
      { do: (s) => { const e = near(s, 'shell')!; e.state = 'windup'; e.st = 0; e.atk = { id: 'charge', windup: 36, active: 34, recover: 40, dmg: 16, kind: 'heavy', reach: 0.9, up: 1.0, radius: 0.9, dash: 9, unblockable: true, push: 8 }; } },
      wait((s) => s.p.state === 'down', 120), wait((s) => s.p.state !== 'down', 90),
      { do: (s) => { for (const e of s.enemies) e.passive = true; } }, { f: 50 },
    ],
  },
  // human Juno: sprint, slide under the bar, mantle the crates, wall-run along the run wall
  parkour: {
    setup: (s) => { s.enemies = []; s.lastWave = []; s.respawnQ = []; s.settings.autoRespawn = false; s.formChange('human'); s.p.state = 'free'; s.p.b.x = 0; s.p.b.z = -9; s.p.b.yaw = Math.PI; },
    cam: -0.6,
    steps: [
      { move: [0, -12.6], range: 0.4, sprint: true, max: 90 }, { move: [0, -18], f: 1 }, { move: [0, -18], tap: B.D, f: 34 }, { move: [0, -18], f: 10 },
      { move: [-6, -4], range: 0.5, sprint: true, max: 140 }, { move: [-9, -1], range: 0.3, sprint: true, max: 60 }, { move: [-9, 1], f: 30 }, { move: [-9, 4], f: 30 },
      { move: [7.9, 6], range: 0.4, sprint: true, max: 200 },
      { move: [8.72, -8], sprint: true, until: (s) => s.p.b.z < 2.0, max: 60 }, { move: [8.72, -8], sprint: true, tap: B.J, f: 2 },
      { move: [8.72, -8], sprint: true, until: (s) => s.p.state === 'wallrun', max: 30 }, { move: [8.72, -8], f: 18 },
      { move: [4, -9], tap: B.J, f: 40 }, { f: 30 },
    ],
  },
  // (powers) one showcase per form and a mixed fight (src/demo_powers.ts)
  ...POWER_DEMOS,
};
