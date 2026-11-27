// (powers) Scripted showcases: one per form that plays every power, a string that mixes powers in, the super and the
// form's traversal or puzzle use; and a mixed fight against live enemies that switches between all seven forms.
// Same Step format and input path as src/demo.ts (the bot presses buttons; it only reads the sim to time them).
import { B } from './sim/sim.ts';
import type { Sim, EKind, Enemy } from './sim/sim.ts';
import { perForm } from './sim/moves.ts';
import type { FormId } from './sim/moves.ts';
import type { Demo, Step } from './demo.ts';
import { EATK } from './sim/sim.ts';

const P1 = B.S, P2 = B.P2, P3 = B.P3, P4 = B.P4;
const near = (s: Sim, k?: EKind): Enemy | null => { let best: Enemy | null = null, bd = 1e9; for (const e of s.enemies) { if (e.state === 'dead' || (k && e.kind !== k)) continue; const d = Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z); if (d < bd) { bd = d; best = e; } } return best; };
const free = (s: Sim) => s.p.state === 'free' || s.p.state === 'guard';
const tap = (b: number, f = 12): Step => ({ tap: b, f });
const wait = (until: (s: Sim) => boolean, max = 120): Step => ({ until, max });
const idle = (max = 120): Step => wait(free, max);
const go = (x: number, z: number, range = 0.6, sprint = true, max = 300): Step => ({ move: [x, z], range, sprint, max });
const to = (k: EKind | undefined, range: number, sprint = false, max = 200): Step => ({ move: 'to', target: k, range, sprint, max });
const face = (x: number, z: number): Step => ({ do: (s) => { s.p.b.yaw = Math.atan2(x - s.p.b.x, z - s.p.b.z); } });
const faceFoe = (k?: EKind): Step => ({ do: (s) => { const e = near(s, k); if (e) s.p.b.yaw = Math.atan2(e.b.x - s.p.b.x, e.b.z - s.p.b.z); } });
const hold = (b: number, f: number): Step => ({ hold: b, f });
const pause = (f: number): Step => ({ f });
/** an enemy starts a scripted attack (dummies only attack when the script says so) */
const attack = (k: EKind, atk: keyof typeof EATK): Step => ({ do: (s) => { const e = near(s, k); if (!e) return; e.state = 'windup'; e.st = 0; e.atk = EATK[atk]; e.atkHit = false; e.b.yaw = Math.atan2(s.p.b.x - e.b.x, s.p.b.z - e.b.z); } });
const arena = (form: FormId, kinds: { kind: EKind; x: number; z: number }[], at: [number, number, number], live = false) => (s: Sim) => {
  s.enemies = []; s.respawnQ = []; s.lastWave = [];
  s.settings.passive = !live; s.settings.autoRespawn = false; s.settings.warmthDrain = false; s.settings.infiniteSpark = true;
  s.p.uses = perForm(() => 3); s.formChange(form); s.p.state = 'free';
  s.p.b.x = at[0]; s.p.b.z = at[1]; s.p.b.yaw = at[2];
  s.wave(kinds); for (const e of s.enemies) { if (!live) e.coat = 0; e.passive = !live; e.hp = 900; e.hpMax = 900; e.staggerMax = 400; e.b.yaw = Math.atan2(s.p.b.x - e.b.x, s.p.b.z - e.b.z); }
};

export const POWER_DEMOS: Record<string, Demo> = {
  // Juno: whip, trip line, thread pull, Spindle Shield sends a glob back, Loose Thread, then grapple up the gantry and pull the lever
  show_human: {
    setup: arena('human', [{ kind: 'hound', x: 0, z: 1 }, { kind: 'varnisher', x: -4, z: -5 }], [0, 6, Math.PI]),
    steps: [
      to('hound', 2.1), tap(P4, 12), tap(B.J, 2), wait((s) => !s.p.b.ground && s.p.b.vy < 3, 30), tap(B.L, 10), tap(B.L, 10), wait((s) => s.p.b.ground && free(s), 90),
      wait((s) => near(s, 'hound')!.state === 'idle', 120), to('hound', 2.5), tap(P3, 40), idle(),
      { move: 'away', target: 'hound', f: 26 }, faceFoe('hound'), tap(P1, 40), idle(), pause(20),
      faceFoe('varnisher'), attack('varnisher', 'glob'), wait((s) => s.projs.some((q) => Math.hypot(q.x - s.p.b.x, q.z - s.p.b.z) < 3.2), 90), tap(P2, 60), idle(), pause(20),
      to('hound', 2.6), tap(B.SUP, 110), idle(140), pause(20),
      go(-10.5, -10.5, 0.6, true, 300), face(-14.4, -14.4), pause(6), tap(P1, 100), pause(40),
      go(-12, -12, 0.6, false, 60), go(5, -11.5, 0.6, true, 300), face(5, -17.6), pause(6), tap(P1, 50), pause(30),
    ],
  },
  // BRAWNSTONE: Fault Slam (launch + walls), Masonry Hurl, L-L-Fault Fan, Fortress throws a glob back, Gate Charge into
  // Heavy, Demolition Day; then charges the rubble gate, holds the plate in Fortress and builds a ramp up the gantry
  show_brawn: {
    setup: arena('brawn', [{ kind: 'hound', x: 0, z: 0 }, { kind: 'varnisher', x: 4, z: -7 }], [0, 6, Math.PI]),
    cam: 0.9,
    steps: [
      to('hound', 4.6), faceFoe('hound'), tap(P1, 70), idle(), pause(10),
      faceFoe('varnisher'), tap(P2, 60), idle(), pause(20), wait((s) => near(s, 'hound')!.state === 'idle', 140),
      to('hound', 2.5), tap(B.L, 11), tap(B.L, 11), tap(P1, 70), idle(), pause(20),
      faceFoe('varnisher'), attack('varnisher', 'glob'), { hold: P3, f: 80 }, idle(), pause(20),
      wait((s) => near(s, 'hound')!.state === 'idle', 140), to('hound', 3.2), faceFoe('hound'), tap(P4, 34), tap(B.H, 50), idle(), pause(20),
      to('hound', 3.5), tap(B.SUP, 130), idle(160), pause(30),
      go(15.6, 4.5, 0.5, true, 300), face(15.6, 12), pause(8), tap(P4, 60), idle(),
      go(15.6, 13.5, 0.4, false, 200), { hold: P3, f: 100 }, idle(), pause(20),
      go(15.6, 5, 0.6, false, 200), go(0, 5, 0.8, true, 300), go(-6.5, -15.6, 0.5, true, 300), face(-14, -15.6), pause(8), tap(P1, 80), idle(), pause(30),
      go(-15.4, -15.6, 0.6, false, 300), pause(50),
    ],
  },
  // 1-2: Counter Stance answers a bite, three Bubble Shots stick to a Varnisher, Chain Pop, Bubble Barrage, an L-L-Bubble
  // string, the air bubble step, Cavitation Storm, and a bubble across the yard rings the gong
  show_onetwo: {
    setup: arena('onetwo', [{ kind: 'hound', x: 0, z: 1 }, { kind: 'varnisher', x: 3, z: -7 }], [0, 5, Math.PI]),
    steps: [
      to('hound', 1.9), faceFoe('hound'), attack('hound', 'nip'), wait((s) => { const e = near(s, 'hound'); return !!e && e.st >= 5; }, 30), { hold: P1, f: 40 }, idle(), pause(20),
      faceFoe('varnisher'), tap(P2, 31), faceFoe('varnisher'), tap(P2, 31), faceFoe('varnisher'), tap(P2, 40), pause(30), tap(P3, 50), idle(), pause(20),
      to('varnisher', 4.5), faceFoe('varnisher'), tap(P4, 70), idle(), pause(20),
      to('hound', 1.9), tap(B.L, 10), tap(B.L, 10), tap(P2, 24), tap(P3, 46), idle(), pause(20),
      tap(B.J, 12), tap(P2, 40), wait((s) => s.p.b.ground && free(s), 60), pause(10),
      to('hound', 2.5), tap(B.SUP, 110), idle(140), pause(20),
      go(-11.5, 3.5, 0.6, true, 300), face(-17.6, 2), pause(6), tap(P2, 50), pause(30),
    ],
  },
  // RUSH HOUR: Blitz Dash through a Shellback (the afterimage hits its back), L-L-Blitz, Cyclone, glass body, Overclock
  // and a flurry, goo again, a run straight up the run wall to the flag, a sprint across the water, Gridlock
  show_rush: {
    setup: arena('rush', [{ kind: 'shell', x: 0, z: 1 }, { kind: 'hound', x: -3, z: -4 }, { kind: 'varnisher', x: 3, z: -5 }], [0, 6, Math.PI]),
    steps: [
      to('shell', 3.4, true), faceFoe('shell'), tap(P1, 50), idle(), pause(20),
      to('hound', 1.8, false, 160), tap(B.L, 9), tap(B.L, 9), tap(P1, 50), idle(), pause(20),
      go(0, -3.5, 0.6, true, 120), tap(P2, 90), idle(), pause(20),
      tap(P4, 20), wait((s) => near(s, 'hound')!.state === 'idle' || near(s, 'hound')!.state === 'down', 120), tap(P3, 16), to('hound', 1.8, false, 120), tap(B.L, 9), tap(B.L, 9), tap(B.L, 9), tap(B.L, 9), tap(B.L, 30), idle(), pause(30), tap(P4, 20),
      go(2, -3, 0.6, true, 200), face(9, -3), { move: [12, -3], sprint: true, until: (s) => s.p.b.y > 3.4 && s.p.b.ground, max: 120 }, pause(10), go(9.4, -8, 0.4, false, 200), pause(20),
      go(4, -8, 0.6, false, 60), wait((s) => s.p.b.ground, 60), go(0, 8, 0.8, true, 300), face(0, 17), { move: [0, 17.3], range: 0.5, sprint: true, max: 140 }, go(9.5, 17, 0.8, true, 140), go(9.5, 6, 0.8, true, 140),
      to('hound', 3, true), tap(B.SUP, 110), idle(140), pause(30),
    ],
  },
  // U-TURN: steam burns, foam freezes, a jet blast shatters the foam, a tar flask pool slows, Back-Jet Dash, three jet hops,
  // Overpressure, Full Boil; then a foam raft across the water and steam into the valve on the far bank
  show_uturn: {
    setup: arena('uturn', [{ kind: 'hound', x: 0, z: -1 }, { kind: 'varnisher', x: 4, z: -6 }, { kind: 'shell', x: -4, z: -5 }], [0, 6, Math.PI]),
    steps: [
      faceFoe('hound'), tap(P1, 40), pause(20), tap(P4, 14), faceFoe('hound'), tap(P1, 46), pause(20),
      to('hound', 2.6), faceFoe('hound'), tap(B.H, 50), idle(), pause(10), tap(P4, 14), faceFoe('varnisher'), tap(P2, 60), idle(), pause(30),
      face(0, 12), tap(P3, 30), idle(), pause(10), tap(B.J, 8), tap(P3, 12), tap(P3, 12), tap(P3, 30), wait((s) => s.p.b.ground && free(s), 90), pause(10),
      tap(P4, 14), faceFoe('shell'), { hold: P1, f: 60 }, idle(), pause(20),
      to('varnisher', 3.2), tap(B.SUP, 120), idle(150), pause(20),
      go(0, 8.25, 0.3, true, 300), face(0, 14), pause(6), { do: (s) => { s.p.pw.ammo = 'steam'; } }, tap(P4, 14), pause(4), tap(P2, 70), idle(),
      go(0, 17.1, 0.4, false, 240), face(-3, 17.2), pause(6), tap(P4, 14), tap(P4, 14), tap(P1, 50), pause(30),
    ],
  },
  // HANGTIME: Glue Line yanks a Varnisher in and up, an air string, Tie Together crashes two foes, Web Trap, Glue Armour
  // sticks the attacker, the lever, two swings across the yard, Hammock
  show_hangtime: {
    setup: arena('hangtime', [{ kind: 'varnisher', x: 0, z: -4 }, { kind: 'hound', x: 4, z: -2 }, { kind: 'shell', x: -4, z: -3 }], [0, 6, Math.PI]),
    steps: [
      faceFoe('varnisher'), tap(P1, 18), tap(B.J, 4), wait((s) => !s.p.b.ground, 10), tap(B.L, 10), tap(B.L, 10), tap(B.H, 40), wait((s) => s.p.b.ground && free(s), 90), pause(20),
      tap(P2, 100), idle(), pause(10),
      faceFoe('hound'), tap(P3, 50), pause(40),
      tap(P4, 24), to('shell', 2.2, false, 120), faceFoe('shell'), attack('shell', 'bash'), wait((s) => near(s, 'shell')!.state !== 'windup' && near(s, 'shell')!.state !== 'attack', 80), pause(30),
      go(5, -9, 0.6, true, 200), face(5, -17.6), pause(6), tap(P1, 40), pause(20),
      go(1, -6, 0.6, true, 120), face(-6, -8), tap(B.J, 10), tap(B.J, 2), { move: [-10, -10], f: 50 }, tap(B.J, 20), tap(B.J, 2), { move: [-14, 4], f: 50 }, tap(B.J, 2), wait((s) => s.p.b.ground, 120), pause(10),
      to(undefined, 3, true), tap(B.SUP, 110), idle(150), pause(30),
    ],
  },
  // AIRMAIL: takes off, Gust from the air, Dive Bomb, Updraft and an air string on the floating foe, Sky Carry and the
  // drop, Tornado; then flies over the water to spin the vane and on to the gantry top (the beacon)
  show_airmail: {
    setup: arena('airmail', [{ kind: 'hound', x: 0, z: 0 }, { kind: 'varnisher', x: 3, z: -5 }, { kind: 'shell', x: -3, z: -4 }], [0, 7, Math.PI]),
    steps: [
      tap(B.J, 2), hold(B.J, 40), { move: [0, 4.5], f: 24 }, faceFoe('hound'), tap(P1, 30), pause(20),
      faceFoe('hound'), tap(P2, 60), idle(), pause(10),
      faceFoe('varnisher'), tap(P4, 30), tap(B.J, 2), hold(B.J, 14), faceFoe('varnisher'), tap(B.L, 10), tap(B.L, 10), tap(B.L, 10), tap(B.H, 30), wait((s) => s.p.b.ground && free(s), 120), pause(20),
      wait((s) => near(s, 'hound')!.state === 'idle', 120), to('hound', 1.6), faceFoe('hound'), tap(P3, 8), hold(B.J, 50), { move: [-6, 2], f: 30 }, tap(P3, 60), pause(20), wait((s) => s.p.b.ground && free(s), 120),
      to(undefined, 3), tap(B.SUP, 180), idle(200), pause(20),
      go(3, 8.5, 0.6, true, 200), face(4, 17.2), pause(6), tap(P1, 30), tap(B.J, 2), hold(B.J, 30), { move: [0, 17], range: 1.0, max: 120 }, hold(B.J, 50),
      { move: [-15.4, -15.4], range: 1.4, sprint: true, max: 400 }, wait((s) => s.p.b.ground, 200), pause(40),
    ],
  },
  // PINTSIZE: a Dew Lance that glances off the front, the same shot tripled on a foe caught winding up, Harvest, a Full
  // Lance through the line, Mist Screen (they lose it), Ride Along steering the Shellback into the hound, leg jabs into
  // Orb Pop and a Drop Shot, a parry into Too Small, Downpour, then Cloudburst
  show_pintsize: {
    setup: arena('pintsize', [{ kind: 'hound', x: 0, z: 0 }, { kind: 'varnisher', x: 0.6, z: -6 }, { kind: 'shell', x: -4, z: -2 }], [0, 5, Math.PI]),
    steps: [
      pause(30), faceFoe('hound'), tap(P1, 40), idle(), pause(10),
      attack('hound', 'lunge'), wait((s) => (near(s, 'hound')?.st ?? 0) >= 8, 30), faceFoe('hound'), tap(P1, 40), idle(), pause(20),
      hold(P2, 80), idle(), pause(6),
      faceFoe('hound'), hold(P1, 100), idle(), pause(24),
      tap(P3, 30), idle(), pause(50),
      to('shell', 3.2, true), faceFoe('shell'), tap(P4, 30), { move: 'to', target: 'hound', range: 0.4, max: 150 }, wait((s) => s.p.pw.ride < 0 && free(s), 220), pause(10),
      to('hound', 0.7, true), faceFoe('hound'), tap(B.L, 11), tap(B.L, 11), tap(B.H, 26), tap(B.J, 2), wait((s) => !s.p.b.ground && s.p.b.vy < 1.5, 30), tap(B.H, 20), wait((s) => s.p.b.ground && free(s), 90),
      wait((s) => { const e = near(s, 'hound'); return !!e && (e.state === 'idle' || e.state === 'move'); }, 150), to('hound', 1.2), faceFoe('hound'), attack('hound', 'nip'), wait((s) => (near(s, 'hound')?.st ?? 0) >= 9, 20), tap(B.G, 3), wait((s) => s.p.move?.id !== 'p_K' && free(s), 90), pause(10),
      hold(P2, 70), idle(), to('hound', 1.6), faceFoe('hound'), tap(B.L, 11), tap(B.L, 11), tap(P1, 44), idle(), pause(20),
      tap(B.SUP, 120), idle(140), pause(40),
    ],
  },
  // The rest of PINTSIZE's book: a Bank Shot off a wall, Fog Sense and Pin Point (a lance into its own fog marks the foe), a Mist Decoy the hound attacks, Deep Ride seizing the
  // Shellback, a Bubble Float off the wall top, the Keyhole, the Trough filled from the orb, then Flash Flood (Super held)
  show_pintsize2: {
    setup: (s) => {
      arena('pintsize', [{ kind: 'hound', x: -5, z: -3 }, { kind: 'shell', x: 4, z: 1 }, { kind: 'varnisher', x: 0, z: -9 }], [0, 6, Math.PI])(s);
      s.boxes.push({ x0: -3.5, x1: -2.9, z0: -6, z1: 2, top: 1.6, name: 'bankwall' }, { x0: -9, x1: -8.4, z0: -8, z1: 6, top: 3, name: 'bankside' }, { x0: 7.6, x1: 9.6, z0: 5.7, z1: 6, top: 2.2, name: 'door' });
      for (const e of s.enemies) if (e.kind === 'hound') e.b.yaw = Math.PI;
      s.props.push({ id: s.nextId++, kind: 'keyhole', x: 8.6, y: 0, z: 6.2, on: false, t: 100, hint: '', tx: 8.6, tz: 5.2 }, { id: s.nextId++, kind: 'trough', x: 5, y: 0, z: 8, on: false, t: 0, hint: '', fill: 0 });
      for (const sl of ['M1', 'M2', 'M3']) s.muts.add('pintsize:' + sl);
    },
    expect: ['power:p_V2', 'bankshot', 'power:p_V3', 'decoy', 'power:p_V4', 'deepfall', 'power:p_A2', 'power:p_N1', 'prop:keyhole', 'power:p_N2', 'prop:trough', 'flood', 'washed', 'pin'],
    steps: [
      pause(30), go(-6, 4, 0.3), { do: (s) => { s.p.b.yaw = Math.atan2(-8.4 + 6, -1 - 4); } }, { tap: P1, f: 40, move: [-8.4, -1] }, idle(), pause(30),
      go(-6, 1.2, 0.3), tap(P3, 30), idle(), pause(40), faceFoe('hound'), tap(P1, 40), idle(), pause(40),
      go(-1, 2, 0.4), faceFoe('hound'), { tap: P3, f: 30, move: 'away', target: 'hound' }, idle(), { do: (s) => { for (const e of s.enemies) if (e.kind === 'hound') { e.passive = false; e.think = 0; } } }, pause(150), { do: (s) => { for (const e of s.enemies) e.passive = true; } },
      to('shell', 3.2, true), faceFoe('shell'), hold(P4, 70), wait((s) => s.p.pw.ride < 0 && free(s), 260), pause(30),
      go(0, 3, 0.4), tap(B.J, 2), wait((s) => !s.p.b.ground && s.p.b.vy < 0.5, 40), { hold: P2, f: 90, move: [6, 5] }, wait((s) => s.p.b.ground && free(s), 120),
      go(8.6, 7.2, 0.25), { move: [8.6, 6.2], range: 0.05, max: 60 }, wait((s) => s.p.move?.id !== 'p_N1' && free(s), 120), pause(20),
      go(8.6, 4.4, 0.3), go(5.9, 7.2, 0.4), hold(P2, 80), idle(), go(5.6, 7.4, 0.3), tap(P2, 60), idle(), pause(20),
      go(0, 4, 0.5), faceFoe('varnisher'), hold(B.SUP, 44), idle(160), pause(50),
    ],
  },
  // (reels) each form's best attacks: the combat part of its showcase (no traversal), against a cluster of five foes, for
  // the "best attacks" reels (full speed, then the same in slow motion: window.__juno.timeScale)
  ...Object.fromEntries((['human', 'brawn', 'onetwo', 'rush', 'uturn', 'hangtime', 'airmail', 'pintsize'] as FormId[]).map((f) => {
    const cut: Record<string, number> = { human: 15, brawn: 6, onetwo: 6, rush: 3, uturn: 5, hangtime: 4, airmail: 5, pintsize: 0 };
    return ['best_' + f, { setup: arena(f, [{ kind: 'hound', x: 0, z: 0 }, { kind: 'varnisher', x: 3.5, z: -6 }, { kind: 'shell', x: -3.5, z: -4 }, { kind: 'hound', x: 2.5, z: -2.5 }, { kind: 'varnisher', x: -2, z: -8 }], [0, 6, Math.PI]),
      cam: f === 'brawn' ? 0.9 : undefined, steps: [] as Step[], _from: 'show_' + f, _cut: cut[f] } as Demo];
  })),
  // the mix: live foes, and the fight switches through all seven forms, each one doing what it is for
  mix: {
    setup: (s) => { arena('human', [{ kind: 'hound', x: -2, z: -1 }, { kind: 'varnisher', x: 4, z: -7 }, { kind: 'shell', x: 1, z: -4 }], [0, 7, Math.PI], true)(s); for (const e of s.enemies) if (e.kind === 'varnisher') e.passive = true; },
    steps: [
      tap(B.T1, 20), to('hound', 4.4, true), faceFoe('hound'), tap(P1, 60), idle(),
      idle(), tap(B.T5, 20), wait((s) => s.p.form === 'hangtime' && free(s), 60), faceFoe('varnisher'), tap(P1, 30), idle(),
      idle(), tap(B.T2, 20), wait((s) => s.p.form === 'onetwo' && free(s), 60), to('varnisher', 1.8, true), tap(B.L, 10), tap(B.L, 10), tap(P2, 24), tap(P3, 40), idle(),
      idle(), tap(B.T3, 20), wait((s) => s.p.form === 'rush' && free(s), 60), to('shell', 3.4, true), faceFoe('shell'), tap(P1, 40), idle(), tap(B.L, 9), tap(B.L, 9), tap(B.L, 9), idle(),
      idle(), tap(B.T4, 20), wait((s) => s.p.form === 'uturn' && free(s), 60), faceFoe('shell'), tap(P4, 12), tap(P1, 40), idle(), to('shell', 2.4), tap(B.H, 46), idle(),
      idle(), tap(B.T6, 20), wait((s) => s.p.form === 'airmail' && free(s), 60), tap(B.J, 2), hold(B.J, 30), faceFoe(), tap(P1, 30), faceFoe(), tap(P2, 60), idle(),
      idle(), tap(B.T1, 20), wait((s) => s.p.form === 'brawn' && free(s), 60), to(undefined, 3.4, true), tap(B.SUP, 130), idle(160), pause(30),
    ],
  },
};
// (reels) the best-attack demos take their showcase's steps up to where the traversal starts
for (const [k, d] of Object.entries(POWER_DEMOS)) { const x = d as Demo & { _from?: string; _cut?: number }; if (x._from) { const src = POWER_DEMOS[x._from].steps; const i = src.findIndex((st, n) => n > 0 && 'tap' in st && st.tap === B.SUP); d.steps = [...src.slice(0, i + 3), pause(40)]; void k; } }
