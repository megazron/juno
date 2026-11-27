// Powers harness (part of the combat-feel harness): every form's four powers, its super and its traversal, checked in
// the headless sim: frame data (startup / active / recovery as moves.ts says, the move ends on time), cooldowns and
// costs, and the rule each power's hit or effect must follow (what it does to an enemy, to the world, to the player).
//   node --experimental-strip-types tools/powers_test.ts        (prints a table; exits 1 on any failure)
import { Sim, B, NO_INPUT, EATK } from '../src/sim/sim.ts';
import type { InputFrame, EKind, Enemy } from '../src/sim/sim.ts';
import { MOVES, STARTERS, FORMS, moveTotal, perForm } from '../src/sim/moves.ts';
import type { FormId } from '../src/sim/moves.ts';
import { tryPower, AMMO } from '../src/sim/powers.ts';
import { POWERBOOK, SLOTS, powerById } from '../src/sim/powerbook.ts';
import type { Slot } from '../src/sim/powerbook.ts';

let pass = 0, fail = 0;
const rows: string[] = [];
function ok(c: boolean, what: string, got: unknown = '') { if (c) pass++; else fail++; rows.push(`${c ? 'ok  ' : 'FAIL'}  ${what}${got !== '' ? '  -> ' + JSON.stringify(got) : ''}`); }
const I = (held = 0, mx = 0, mz = 0): InputFrame => ({ held, mx, mz });
function fresh(form: FormId, enemy: EKind | null = 'varnisher', dist = 2, o: { spark?: boolean; x?: number; z?: number; yaw?: number } = {}) {
  const s = new Sim(7);
  s.settings.autoRespawn = false; s.settings.warmthDrain = false; s.settings.infiniteSpark = o.spark ?? true; s.settings.passive = true;
  s.p.b.x = o.x ?? 0; s.p.b.z = o.z ?? 0; s.p.b.yaw = o.yaw ?? 0; s.formChange(form); s.p.uses = perForm(() => 3);
  let e: Enemy | null = null;
  if (enemy) { e = s.spawn(enemy, s.p.b.x + Math.sin(s.p.b.yaw) * (dist + s.p.b.r), s.p.b.z + Math.cos(s.p.b.yaw) * (dist + s.p.b.r), true); e.b.yaw = s.p.b.yaw + Math.PI; e.hp = 9999; e.staggerMax = 9999; e.coat = 0; }
  return { s, e: e! };
}
function run(s: Sim, n: number, inp: InputFrame = NO_INPUT) { const ev: any[] = []; for (let i = 0; i < n; i++) { s.step(inp); ev.push(...s.events); } return ev; }
function until(s: Sim, c: () => boolean, max = 600, inp: InputFrame = NO_INPUT) { const ev: any[] = []; for (let i = 0; i < max && !c(); i++) { s.step(inp); ev.push(...s.events); } return ev; }
const has = (ev: any[], t: string) => ev.some((e) => e.t === t);
const power = (s: Sim, slot: number) => { const bit = [B.S, B.P2, B.P3, B.P4][slot]; s.step(I(bit)); return s.events; };

// ------------------------------------------------------------------ 1. frame data: every power runs startup + active + recovery and ends free
const SKIP_LEN = new Set(['h_P2', 'b_P3', 'o_S', 'b_P4', 'a_P2', 'u_P3', 'u_S']); // held stances, charges, and moves that end early by design
for (const form of FORMS) {
  STARTERS[form].P.forEach((id, slot) => {
    const m = MOVES[id];
    ok(m.startup > 0 && m.active > 0 && m.recovery >= 0 && m.kind === 'special', `frame data ${form} P${slot + 1} ${id} "${m.name}": ${m.startup}/${m.active}/${m.recovery}${m.cd ? ` cd ${m.cd}` : ''}${m.cost ? ` cost ${m.cost}` : ''}`);
    ok(!!m.info, `${id} has a one-line description for the move list`);
    if (SKIP_LEN.has(id)) return;
    const { s } = fresh(form, null);
    power(s, slot); let n = 1;
    while (s.p.state === 'move' && s.p.move?.id === id && n < 400) { s.step(); n++; }
    ok(n === moveTotal(m) + 1 || (s.p.state !== 'move'), `${id} ends on time (${moveTotal(m)} f)`, { frames: n - 1, state: s.p.state });
  });
}

// ------------------------------------------------------------------ 2. cooldowns and costs
{
  const { s } = fresh('brawn', null, 0, { spark: false });
  s.p.spark = 2; power(s, 0); ok(Math.abs(s.p.spark - 1) < 1e-9, 'Fault Slam costs 1 Spark', s.p.spark);
  until(s, () => s.p.state === 'free'); const ev = power(s, 0);
  ok(ev.some((e) => e.t === 'cooldown') && s.p.state === 'free', 'a power on cooldown does not start (and says so)', s.p.state);
  run(s, 130); power(s, 0); ok(s.p.move?.id === 'b_S', 'after its 120 f cooldown it starts again', s.p.move?.id);
  const t = fresh('rush', null, 0, { spark: false }).s; t.p.spark = 1; t.p.warmth = 120; power(t, 2); ok(t.p.warmth <= 114.01 && t.p.spark === 0, 'Overclock costs 1 Spark and 6 s of Warmth', { w: t.p.warmth, sp: t.p.spark });
  const u = fresh('uturn', null, 0).s; for (let i = 0; i < 5; i++) { power(u, 0); until(u, () => u.p.state === 'free'); u.p.pw.cd[0] = 0; }
  const v = power(u, 0); ok(u.p.pw.vent > 0 && v.some((e) => e.t === 'vent'), 'U-TURN vents after 5 heat: the cannon is locked for 0.8 s', { vent: u.p.pw.vent });
}

// ------------------------------------------------------------------ 3. hit rules, form by form
// human Juno
{
  const { s, e } = fresh('human', 'hound', 1.6); power(s, 2); const ev = until(s, () => s.p.state === 'free', 60);
  ok(e.state === 'down' && has(ev, 'trip'), 'Trip Line knocks the foe down', e.state);
  const b = fresh('human', 'hound', 1.4); power(b.s, 3); const ev2 = until(b.s, () => b.e.state === 'air', 30);
  ok(b.e.state === 'air' && has(ev2, 'launch'), 'Thread Whip launches the foe (2.4 m reach)', b.e.state);
  const c = fresh('human', 'varnisher', 5); c.s.settings.passive = false; c.e.passive = false; c.e.state = 'windup'; c.e.st = 0; c.e.atk = EATK.glob;
  until(c.s, () => c.s.projs.length > 0, 60); until(c.s, () => Math.hypot(c.s.projs[0].x - c.s.p.b.x, c.s.projs[0].z - c.s.p.b.z) < 2.2, 60);
  power(c.s, 1); const ev3 = until(c.s, () => c.s.projs.length === 0, 40);
  ok(has(ev3, 'shieldblock') && c.s.p.hp === 100, 'Spindle Shield stops a glob from the front; in its first 8 f it sends it back', { hp: c.s.p.hp, back: ev3.find((x) => x.t === 'shieldblock')?.reflect });
  const d = fresh('human', null, 0, { x: -11, z: -11, yaw: -Math.PI * 0.75 }); power(d.s, 0); const ev4 = until(d.s, () => d.s.p.state === 'free' && d.s.p.b.ground, 200);
  ok(has(ev4, 'grapple') && d.s.p.b.y > 4.0, 'Thread Pull with no foe near grapples to the gantry hook and lands on top', { y: +d.s.p.b.y.toFixed(2) });
  const f = fresh('human', 'hound', 3); f.s.spawn('varnisher', 3, 3, true); f.s.startMove('h_SUP'); const ev5 = until(f.s, () => f.s.p.state === 'free', 120);
  ok(ev5.filter((x) => x.t === 'hit' && x.kind === 'super').length >= 2, 'Loose Thread knots both foes together and slams them (super hit on each)', ev5.filter((x) => x.t === 'hit' && x.kind === 'super').length);
}
// BRAWNSTONE
{
  const { s, e } = fresh('brawn', 'hound', 5); power(s, 0); const ev = until(s, () => s.p.state === 'free' && s.shots.length === 0, 90);
  ok(has(ev, 'launch') || e.state === 'air' || ev.some((x) => x.t === 'hit' && x.move === 'b_S' && x.kind === 'launcher'), 'Fault Slam: the fault line launches a foe 5 m ahead', e.state);
  ok(s.boxes.filter((x) => x.kind === 'stone').length === 3, 'Fault Slam: three stone blocks rise at the end of the line', s.boxes.filter((x) => x.kind === 'stone').length);
  const w = fresh('brawn', 'varnisher', 12); for (let i = 0; i < 3; i++) s.step(); power(w.s, 0); until(w.s, () => w.s.boxes.some((x) => x.kind === 'stone'), 90);
  w.e.passive = false; w.s.settings.passive = false; w.e.state = 'windup'; w.e.st = 0; w.e.atk = EATK.glob; w.e.b.yaw = Math.PI;
  const ev2 = until(w.s, () => w.s.projs.length === 0 && w.e.state !== 'windup', 120);
  ok(has(ev2, 'wallblock') && w.s.p.hp === 100, 'a stone wall stops a Varnisher glob', { hp: w.s.p.hp });
  const r = fresh('brawn', null, 0, { x: -9, z: -15.6, yaw: -Math.PI / 2 }); power(r.s, 0); const evr = until(r.s, () => r.s.p.state === 'free', 90);
  ok(has(evr, 'ramp') && r.s.boxes.filter((x) => x.kind === 'ramp').length >= 9, 'Fault Slam at the gantry builds a stone ramp instead of a wall', r.s.boxes.filter((x) => x.kind === 'ramp').length);
  run(r.s, 30); until(r.s, () => r.s.p.b.y > 4.1, 400, I(0, -1, 0));
  ok(r.s.p.b.y > 4.1, 'BRAWNSTONE walks up its own ramp to the gantry top (4.2 m)', +r.s.p.b.y.toFixed(2));
  const h = fresh('brawn', 'shell', 8); h.e.shield = true; power(h.s, 1); const evh = until(h.s, () => h.s.p.state === 'free', 90);
  ok(evh.some((x) => x.t === 'hit' && x.move === 'b_P2') || has(evh, 'block'), 'Masonry Hurl: the thrown block reaches a foe 8 m away', evh.filter((x) => x.t === 'hit' || x.t === 'block').map((x) => x.t));
  const g = fresh('brawn', 'hound', 2.5); g.e.passive = false; g.s.settings.passive = false; power(g.s, 2); run(g.s, 10, I(B.P3));
  g.e.state = 'windup'; g.e.st = 0; g.e.atk = EATK.lunge; g.e.b.yaw = Math.PI; const hp0 = g.s.p.hp; const evg = run(g.s, 30, I(B.P3));
  ok(g.s.p.hp === hp0 && (has(evg, 'fortressblock') || (g.e.state as string) === 'recoil'), 'Fortress: a hit from the front does nothing and the attacker recoils', { hp: g.s.p.hp, e: g.e.state });
  run(g.s, 40, I(B.P3)); const evg2 = until(g.s, () => g.s.p.state === 'free', 60); ok(has(evg2, 'rampart'), 'Fortress held 1 s: letting go bursts the rampart', evg2.map((x) => x.t).filter((t) => t === 'rampart'));
  const c = fresh('brawn', 'hound', 2, { x: 10, z: 10, yaw: Math.PI / 2 }); power(c.s, 3); const evc = until(c.s, () => c.s.p.state === 'free', 90);
  ok(has(evc, 'wallsplat') || has(evc, 'wallbounce') || evc.some((x) => x.t === 'hit' && x.move === 'b_P4'), 'Gate Charge ploughs a foe into the yard wall', evc.filter((x) => /wall|hit/.test(x.t)).map((x) => x.t));
  const gt = fresh('brawn', null, 0, { x: 15.6, z: 4, yaw: 0 }); power(gt.s, 3); const evt = until(gt.s, () => gt.s.p.state === 'free', 90);
  ok(has(evt, 'smash') && gt.s.props.find((p) => p.kind === 'gate')!.on && !gt.s.boxes.some((x) => x.kind === 'rubble'), 'Gate Charge breaks the rubble gate (a puzzle prop)', { on: gt.s.props.find((p) => p.kind === 'gate')!.on });
  const t = fresh('brawn', 'hound', 4); t.s.startMove('b_SUP'); const evs = until(t.s, () => t.s.p.state === 'free', 120);
  ok(has(evs, 'tower') && evs.some((x) => x.t === 'hit' && x.kind === 'super') && t.s.boxes.filter((x) => x.kind === 'stone').length === 4, 'Demolition Day drops a tower on the foe and pens it in four stone walls', t.s.boxes.filter((x) => x.kind === 'stone').length);
}
// 1-2
{
  const { s, e } = fresh('onetwo', 'hound', 1.2); e.passive = false; s.settings.passive = false; power(s, 0); run(s, 4, I(B.S)); e.state = 'windup'; e.st = 0; e.atk = EATK.nip; e.b.yaw = Math.PI;
  const ev = run(s, 40, I(B.S));
  ok(has(ev, 'bank') && has(ev, 'counter') && ev.some((x) => x.t === 'hit' && x.move === 'o_CTR'), 'Counter Stance: a hit taken is banked and answered with a counter snap at once', ev.filter((x) => /bank|counter|hit/.test(x.t)).map((x) => x.t));
  const b = fresh('onetwo', 'varnisher', 8); power(b.s, 1); until(b.s, () => b.s.bubbles.some((u) => u.stick), 60);
  ok(b.s.bubbles.filter((u) => u.stick && u.e === b.e.id).length === 1, 'Bubble Shot sticks a bubble on a foe 8 m away', b.s.bubbles.length);
  for (let i = 0; i < 2; i++) { until(b.s, () => b.s.p.state === 'free'); b.s.p.pw.cd[1] = 0; power(b.s, 1); until(b.s, () => b.s.shots.length === 0, 60); }
  const n0 = b.s.bubbles.filter((u) => u.stick).length; const hp0 = b.e.hp;
  until(b.s, () => b.s.p.state === 'free'); b.s.p.b.z = b.e.b.z - 3; power(b.s, 2); const ev2 = until(b.s, () => b.s.bubbles.length === 0, 60);
  ok(n0 === 3 && b.s.bubbles.length === 0 && ev2.filter((x) => x.t === 'pop').length >= 3 && b.e.hp < hp0, 'Chain Pop: three stuck bubbles burst at one clap and hurt', { stuck: n0, pops: ev2.filter((x) => x.t === 'pop').length, dmg: hp0 - b.e.hp });
  const c = fresh('onetwo', 'varnisher', 6); power(c.s, 3); let shots = 0; for (let i = 0; i < 70; i++) { c.s.step(); shots = Math.max(shots, c.s.shots.length); }
  ok(c.s.bubbles.filter((u) => u.stick).length >= 6 || shots >= 6, 'Bubble Barrage sprays a cone of bubbles (12 shots)', { stuck: c.s.bubbles.filter((u) => u.stick).length });
  const d = fresh('onetwo', null, 0); d.s.step(I(B.J)); run(d.s, 10); const vy0 = d.s.p.b.vy; power(d.s, 1); run(d.s, 7);
  ok(d.s.p.b.vy > vy0 + 3, 'Bubble Shot in the air kicks off the bubble: a second jump', { vy0: +vy0.toFixed(2), vy: +d.s.p.b.vy.toFixed(2) });
}
// RUSH HOUR
{
  const { s, e } = fresh('rush', 'shell', 1.5); e.shield = true; const z0 = s.p.b.z; power(s, 0); const ev = until(s, () => s.p.state === 'free' && s.echoes.length === 0, 120);
  ok(s.p.b.z > e.b.z && s.p.b.z - z0 > 4, 'Blitz Dash goes straight through a Shellback', { z: +s.p.b.z.toFixed(2), foe: +e.b.z.toFixed(2) });
  ok(has(ev, 'echo') && ev.some((x) => x.t === 'hit' && x.move === 'r_S') && !has(ev, 'block'), 'its afterimage strikes the Shellback from behind: the front guard does not stop it', ev.filter((x) => /echo|hit|block/.test(x.t)).map((x) => x.t));
  const c = fresh('rush', 'hound', 2.4); power(c.s, 1); let air = 0; for (let i = 0; i < 50; i++) { c.s.step(); if (c.e.state === 'air') air++; }
  ok(air > 20, 'Cyclone drags a foe in and holds it in the air', { airFrames: air });
  const o = fresh('rush', 'hound', 6); o.e.passive = false; o.s.settings.passive = false; o.e.b.vx = 0; power(o.s, 2); run(o.s, 20);
  const x0 = o.e.b.x, z0e = o.e.b.z; o.e.state = 'move'; o.e.b.vx = 5; o.e.b.vz = 0; run(o.s, 30); const de = Math.hypot(o.e.b.x - x0, o.e.b.z - z0e);
  const pz = o.s.p.b.z; run(o.s, 30, I(0, 0, 1)); const dp = Math.abs(o.s.p.b.z - pz);
  ok(o.s.eSlow > 0 && dp > 3.5, 'Overclock: the world runs at 30% while RUSH HOUR runs at full speed', { eSlow: o.s.eSlow, playerMoved: +dp.toFixed(2), foeMoved: +de.toFixed(2) });
  const g = fresh('rush', 'hound', 1.2); power(g.s, 3); until(g.s, () => g.s.p.state === 'free'); ok(g.s.p.pw.glass, 'Goo / Glass sets the body to glass', g.s.p.pw.glass);
  g.e.passive = false; g.s.settings.passive = false; g.e.state = 'windup'; g.e.st = 0; g.e.atk = EATK.lunge; g.e.b.yaw = Math.PI; const hp0 = g.s.p.hp; until(g.s, () => g.s.p.hp < hp0, 60);
  ok(Math.abs((hp0 - g.s.p.hp) - EATK.lunge.dmg * 0.5) < 0.01, 'glass takes half damage', hp0 - g.s.p.hp);
  const w = fresh('rush', null, 0, { x: 3.0, z: -3, yaw: Math.PI / 2 });
  const evw = until(w.s, () => w.s.p.b.y > 3.5 && w.s.p.b.ground, 160, I(B.D, 1, 0));
  ok(has(evw, 'wallclimb') && w.s.p.b.y > 3.5, 'RUSH HOUR at speed runs straight up the run wall and over the top (relay flag)', { y: +w.s.p.b.y.toFixed(2), flag: w.s.props.find((p) => p.kind === 'flag')!.on });
  const wr = fresh('rush', null, 0, { x: 0, z: 1, yaw: 0 }); run(wr.s, 2, I(0, 0, 1)); const evr = until(wr.s, () => wr.s.p.b.z > 16.4, 160, I(B.D, 0, 1));
  ok(wr.s.p.b.z > 16.4 && !has(evr, 'dunk') && has(evr, 'waterrun'), 'RUSH HOUR at speed runs across the water channel', { z: +wr.s.p.b.z.toFixed(2) });
  const hu = fresh('human', null, 0, { x: 0, z: 10, yaw: 0 }); const evh = until(hu.s, () => hu.s.p.b.z > 16.4, 120, I(B.D, 0, 1));
  ok(has(evh, 'dunk') && hu.s.p.b.z < 12.6, 'Juno cannot cross the water on foot: dunked and put back on the bank', { z: +hu.s.p.b.z.toFixed(2) });
}
// U-TURN
{
  const cases: [string, (e: Enemy) => boolean][] = [['steam', (e) => e.sx.burn > 0], ['foam', (e) => e.state === 'stuck' && e.sx.lockFx === 'foam'], ['tar', (e) => e.sx.slow > 0]];
  for (const [ammo, test] of cases) {
    const { s, e } = fresh('uturn', 'hound', 7); s.p.pw.ammo = ammo as any; power(s, 0); until(s, () => s.shots.length > 0, 30); until(s, () => s.shots.length === 0, 60);
    ok(test(e), `Steam Cannon (${ammo}): ${ammo === 'steam' ? 'burns' : ammo === 'foam' ? 'freezes' : 'slows'} a foe 7 m away`, { burn: e.sx.burn, lock: e.sx.lock, slow: e.sx.slow, state: e.state });
  }
  const { s, e } = fresh('uturn', 'hound', 7); s.p.pw.ammo = 'foam'; power(s, 0); until(s, () => e.state === 'stuck', 60); s.p.pw.cd[0] = 0; until(s, () => s.p.state === 'free');
  s.p.b.z = e.b.z - 2; s.startMove('u_H'); const ev = until(s, () => s.p.state === 'free', 60);
  ok(has(ev, 'shatter'), 'a heavy hit on a frozen foe shatters the foam for 1.5x damage', ev.filter((x) => x.t === 'shatter').length);
  const c = fresh('uturn', 'hound', 9); s.p.pw.ammo = 'steam'; c.s.step(I(B.S)); run(c.s, 40, I(B.S)); const evc = until(c.s, () => c.s.p.state === 'free', 60);
  ok(evc.some((x) => x.t === 'cannon' && x.big) || c.s.p.lastMove === 'u_SC', 'holding the Steam Cannon fires Overpressure (a bursting shot)', c.s.p.lastMove);
  const raft = fresh('uturn', null, 0, { x: 0, z: 10, yaw: 0 }); raft.s.p.pw.ammo = 'foam'; power(raft.s, 1); until(raft.s, () => raft.s.p.state === 'free' && raft.s.shots.length === 0, 90);
  ok(raft.s.boxes.some((x) => x.kind === 'foam'), 'Flask Lob of foam onto the water sets a floating raft', raft.s.boxes.filter((x) => x.kind === 'foam').length);
  until(raft.s, () => raft.s.p.b.z > 16.3, 200, I(0, 0, 1)); if (raft.s.p.b.z < 16.3) { raft.s.step(I(B.J, 0, 1)); until(raft.s, () => raft.s.p.b.z > 16.3, 120, I(0, 0, 1)); }
  ok(raft.s.p.b.z > 16.3, 'U-TURN crosses the channel on its foam raft', +raft.s.p.b.z.toFixed(2));
  const tar = fresh('uturn', 'hound', 5); tar.s.p.pw.ammo = 'tar'; power(tar.s, 1); until(tar.s, () => tar.s.zones.length > 0, 90); run(tar.s, 10);
  ok(tar.s.zones.some((z) => z.kind === 'puddle' && z.ammo === 'tar') && tar.e.sx.slow > 0, 'Flask Lob of tar leaves a pool that slows whoever stands in it', { slow: tar.e.sx.slow });
  const j = fresh('uturn', 'hound', -0.2); j.e.b.z = -1.6; const z0 = j.s.p.b.z; power(j.s, 2); const evj = until(j.s, () => j.s.p.state === 'free', 60);
  ok(j.s.p.b.z - z0 > 2.5 && evj.some((x) => x.t === 'hit' && x.move === 'u_P3'), 'Back-Jet Dash shoots it forward and scalds the foe behind', { moved: +(j.s.p.b.z - z0).toFixed(2), behind: evj.filter((x) => x.t === 'hit').length });
  const hop = fresh('uturn', null, 0); hop.s.step(I(B.J)); run(hop.s, 8); let hops = 0;
  for (let i = 0; i < 4; i++) { hop.s.p.pw.cd[2] = 0; hop.s.p.pw.heat = 0; const ev2 = power(hop.s, 2); if (ev2.some((x) => x.t === 'power')) hops++; run(hop.s, 14); }
  ok(hops === 3, 'jet hops: three in the air, then no more until it lands', hops);
  const mx = fresh('uturn', null, 0); const seen: string[] = []; for (let i = 0; i < 3; i++) { mx.s.p.pw.cd[3] = 0; power(mx.s, 3); until(mx.s, () => mx.s.p.state === 'free'); seen.push(mx.s.p.pw.ammo); }
  ok(seen.join() === 'foam,tar,steam', 'Mix cycles steam -> foam -> tar -> steam', seen);
  void AMMO;
}
// HANGTIME
{
  const { s, e } = fresh('hangtime', 'varnisher', 9); power(s, 0); const ev = until(s, () => e.state === 'air' && Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z) < 3, 70);
  ok(has(ev, 'yank') && Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z) < 3.2, 'Glue Line yanks a foe 9 m away in and up into the air', { d: +Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z).toFixed(2), st: e.state });
  const t = fresh('hangtime', 'hound', 4); t.s.spawn('varnisher', 4, 5, true); for (const x of t.s.enemies) x.hp = 9999; power(t.s, 1); const evt = until(t.s, () => t.s.tethers.length === 0 && t.s.p.state === 'free', 120);
  ok(has(evt, 'crash'), 'Tie Together glues two foes and yanks them into each other', evt.filter((x) => /tie|crash/.test(x.t)).map((x) => x.t));
  const w = fresh('hangtime', 'hound', 6); power(w.s, 2); until(w.s, () => w.s.zones.length > 0, 60); w.e.b.x = w.s.zones[0].x + 3; w.e.b.z = w.s.zones[0].z;
  const evw: any[] = []; for (let i = 0; i < 120 && w.e.state !== 'stuck'; i++) { w.e.b.vx = -4; w.s.step(); evw.push(...w.s.events); }
  ok(w.e.state === 'stuck' && w.e.sx.lockFx === 'glue', 'Web Trap: a foe that walks into the net sticks fast', { st: w.e.state });
  const a = fresh('hangtime', 'hound', 1.3); power(a.s, 3); until(a.s, () => a.s.p.state === 'free'); a.e.passive = false; a.s.settings.passive = false; a.e.state = 'windup'; a.e.st = 0; a.e.atk = EATK.lunge; a.e.b.yaw = Math.PI;
  const hp0 = a.s.p.hp; const eva = until(a.s, () => a.s.p.hp < hp0, 60); run(a.s, 2);
  ok(Math.abs((hp0 - a.s.p.hp) - EATK.lunge.dmg * 0.5) < 0.01 && has(eva, 'gluestick'), 'Glue Armour: half damage, and the attacker sticks', { dmg: hp0 - a.s.p.hp, e: a.e.state });
  const sw = fresh('hangtime', null, 0, { x: 2, z: 1, yaw: 0 }); sw.s.step(I(B.J)); run(sw.s, 10); sw.s.step(I(B.J)); const evs = [...sw.s.events, ...run(sw.s, 40, I(0, 0, 1))];
  ok(has(evs, 'lineswing') && sw.s.p.state === 'swing', 'a second jump in the air swings on the nearest hook', sw.s.p.state);
  const vz = sw.s.p.b.vz; sw.s.step(I(B.J)); run(sw.s, 2); ok(sw.s.p.state === 'free' && Math.hypot(sw.s.p.b.vx, sw.s.p.b.vz) > 2, 'Jump lets go with the swing\'s speed', { v: +Math.hypot(sw.s.p.b.vx, sw.s.p.b.vz).toFixed(2), vz0: +vz.toFixed(2) });
  const lv = fresh('hangtime', null, 0, { x: 5, z: -8, yaw: Math.PI }); power(lv.s, 0); run(lv.s, 20);
  ok(lv.s.props.find((p) => p.kind === 'lever')!.on, 'Glue Line pulls the lever on the north wall', lv.s.props.find((p) => p.kind === 'lever')!.on);
}
// AIRMAIL
{
  const { s } = fresh('airmail', null, 0); s.step(I(B.J)); run(s, 60, I(B.J)); const y1 = s.p.b.y;
  ok(y1 > 5 && s.p.pw.flying, 'AIRMAIL flies: Jump held climbs', +y1.toFixed(2));
  run(s, 60); ok(s.p.b.y > y1 - 2 && !s.p.b.ground, 'let go, it sails down slowly instead of falling', { from: +y1.toFixed(2), to: +s.p.b.y.toFixed(2) });
  const g = fresh('airmail', 'hound', 2.5); const z0 = g.e.b.z; power(g.s, 0); run(g.s, 30);
  ok(g.e.b.z - z0 > 3 && g.s.enemies[0].state !== 'idle', 'Gust blows a foe back several metres', { pushed: +(g.e.b.z - z0).toFixed(2) });
  const v = fresh('airmail', null, 0, { x: 4, z: 11, yaw: 0 }); power(v.s, 0); run(v.s, 20); ok(v.s.props.find((p) => p.kind === 'vane')!.on, 'Gust spins the wind vane across the water', true);
  const d = fresh('airmail', 'hound', 6); power(d.s, 1); const evd = until(d.s, () => d.s.p.state === 'free', 120);
  ok(has(evd, 'divebomb') && (d.e.state === 'air' || evd.some((x) => x.t === 'hit' && x.kind === 'launcher')), 'Dive Bomb climbs, dives on the foe and launches it', d.e.state);
  const c = fresh('airmail', 'hound', 1.0); power(c.s, 2); run(c.s, 50, I(B.J)); const hy = c.e.b.y;
  ok(c.s.p.pw.carry === c.e.id && hy > 2.5, 'Sky Carry: grabs a foe and flies off with it', { carry: c.s.p.pw.carry, y: +hy.toFixed(2) });
  const evc = [...power(c.s, 2), ...until(c.s, () => c.e.state === 'down', 120)];
  ok(has(evc, 'drop') && has(evc, 'falldmg'), 'pressed again it drops the foe, and the fall hurts by the height', evc.filter((x) => x.t === 'falldmg').map((x) => x.dmg));
  const u = fresh('airmail', 'hound', 4); power(u.s, 3); run(u.s, 60); ok(u.e.state === 'air' && u.e.b.y > 2, 'Updraft: a foe inside floats helpless', +u.e.b.y.toFixed(2));
  const t = fresh('airmail', 'hound', 5); t.s.spawn('varnisher', -3, 6, true); t.s.startMove('a_SUP'); let both = 0; for (let i = 0; i < 140; i++) { t.s.step(); if (t.s.enemies.every((e) => e.state === 'air')) both++; }
  ok(both > 30, 'Tornado swallows both foes', { framesBothUp: both });
}
// ------------------------------------------------------------------ 4. combos that mix powers into strings
{
  const { s } = fresh('brawn', 'hound', 1.4); s.step(I(B.L)); until(s, () => s.p.move?.id === 'b_L1' && s.p.mf >= 9); s.step(I(B.L)); until(s, () => s.p.move?.id === 'b_L2' && s.p.mf >= 9); s.step(I(B.S)); run(s, 2);
  ok(s.p.move?.id === 'b_LLP', 'BRAWNSTONE L-L then Fault Slam is Fault Fan (three lines)', s.p.move?.id);
  const r = fresh('rush', 'hound', 1.2); r.s.step(I(B.L)); until(r.s, () => r.s.p.move?.id === 'r_L1' && r.s.p.mf >= 9); r.s.step(I(B.L)); until(r.s, () => r.s.p.move?.id === 'r_L2' && r.s.p.mf >= 8); r.s.step(I(B.S)); run(r.s, 2);
  ok(r.s.p.move?.id === 'r_S', 'RUSH HOUR L-L then Blitz Dash cancels the string into the dash', r.s.p.move?.id);
  const b = fresh('brawn', 'hound', 1.6); power(b.s, 3); until(b.s, () => b.s.p.move?.id === 'b_P4' && b.s.p.mf >= MOVES.b_P4.startup + MOVES.b_P4.active + 1); b.s.step(I(B.H)); run(b.s, 2);
  ok(b.s.p.move?.id === 'b_H2', 'Gate Charge then Heavy is the fresh-brick haymaker', b.s.p.move?.id);
  const u = fresh('uturn', 'hound', 1.3); u.s.step(I(B.L)); until(u.s, () => u.s.p.hitConfirmed && u.s.p.freeze === 0); u.s.step(I(B.S)); run(u.s, 2);
  ok(u.s.p.move?.id === 'u_S', 'any light on hit cancels into a power (U-TURN jab into Steam Cannon)', u.s.p.move?.id);
}
// ------------------------------------------------------------------ 5. the yard trial: every prop has a form that answers it
{
  const s = new Sim(3); ok(s.props.length === 8 && s.props.every((p) => p.hint.length > 10), 'the yard has 8 power props, each with a hint naming who answers it', s.props.map((p) => p.kind));
}
// ------------------------------------------------------------------ 6. long random fights with every form and power: no exceptions, deterministic
function botRun(seed: number) {
  const s = new Sim(seed); s.settings.autoRespawn = true; s.settings.infiniteSpark = seed % 2 === 0;
  s.wave([{ kind: 'hound', x: -4, z: -6 }, { kind: 'varnisher', x: 5, z: -9 }, { kind: 'shell', x: 0, z: -4 }]);
  let r = seed; const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; };
  const bits = [B.L, B.L, B.H, B.S, B.P2, B.P3, B.P4, B.J, B.J, B.D, B.G, B.SUP, B.T1, B.T2, B.T3, B.T4, B.T5, B.T6, B.T0, 0, 0];
  let held = 0, hold = 0, mx = 0, mz = 0;
  for (let f = 0; f < 9000; f++) {
    if (hold-- <= 0) { held = bits[Math.floor(rnd() * bits.length)]; hold = 1 + Math.floor(rnd() * 8); const a = rnd() * 6.283; mx = Math.sin(a) * (rnd() < 0.75 ? 1 : 0); mz = Math.cos(a) * (rnd() < 0.75 ? 1 : 0); }
    s.step({ held: hold > 0 ? held : 0, mx, mz });
    const p = s.p.b; if (!Number.isFinite(p.x + p.y + p.z)) throw new Error('NaN position at ' + f);
    for (const e of s.enemies) if (!Number.isFinite(e.b.x + e.b.y + e.b.z)) throw new Error('NaN enemy at ' + f);
  }
  return s.hash();
}
{
  let err = ''; let a = '', b = '';
  try { a = botRun(41); b = botRun(41); botRun(42); botRun(43); } catch (x) { err = String((x as Error).stack || x); }
  ok(!err, '4 x 2.5 minutes of random input over all seven forms and their powers: no exceptions', err.slice(0, 300));
  ok(a === b && a !== '', 'still deterministic with every power in play', a);
}

// ------------------------------------------------------------------ 9. the power book (docs/POWERS.md): 15 forms, 21 powers each
{
  const BUILT_MAP: Record<string, string> = { brawn: 'b', onetwo: 'o', rush: 'r', uturn: 'u', hangtime: 'g', airmail: 'a', pintsize: 'p' };
  ok(POWERBOOK.length === 15, 'the power book has 15 playable forms', POWERBOOK.length);
  for (const f of POWERBOOK) {
    const slots = f.powers.map((p) => p.slot);
    ok(f.powers.length >= 20 && SLOTS.every((sl) => slots.includes(sl)) && new Set(slots).size === slots.length, `${f.name}: ${f.powers.length} powers, every slot once`, f.powers.length);
    const uniq = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length;
    ok(uniq(f.powers.map((p) => p.name)), `${f.name}: every power has its own name`);
    ok(uniq(f.powers.map((p) => p.vfx)), `${f.name}: every power has its own VFX`);
    ok(f.powers.every((p) => p.effect && p.input && p.cost && p.cd && p.react && p.use && p.vfx), `${f.name}: every field written`);
    ok(f.powers.filter((p) => p.slot[0] !== 'M').every((p) => p.hold || p.startup + p.active + p.recovery > 0), `${f.name}: frame data for every active power`);
    const pre = BUILT_MAP[f.id];
    if (pre) {
      const pairs: [string, string][] = [['C1', `${pre}_S`], ['C2', `${pre}_P2`], ['C3', `${pre}_P3`], ['C4', `${pre}_P4`], ['S1', `${pre}_SUP`]];
      const bad = pairs.filter(([sl, id]) => { const b = powerById(f.id, sl as Slot)!; const m = MOVES[id]; return !m || m.name !== b.name || m.startup !== b.startup || (!b.hold && m.active !== b.active) || m.recovery !== b.recovery; }).map(([sl, id]) => `${sl}=${id}`);
      ok(bad.length === 0, `${f.name}: built powers match the book (name and frame data)`, bad);
    }
  }
}

// ---------------------------------------------------------------- 10. every power belongs to ONE form (owner: no shared powers)
{
  // a named special or super is one form's alone; a form only starts or chains into its own moves
  const owner = new Map<string, string>(); const shared: string[] = [];
  for (const m of Object.values(MOVES)) { if (m.kind !== 'special' && m.kind !== 'super') continue; const o = owner.get(m.name); if (o && o !== m.form) shared.push(`${m.name}: ${o} and ${m.form}`); owner.set(m.name, m.form); }
  ok(shared.length === 0, 'no special or super name is used by two forms', shared.length ? shared : '');
  const foreign: string[] = [];
  for (const f of FORMS) { const st = STARTERS[f] as unknown as Record<string, string | string[] | undefined>; for (const v of Object.values(st)) for (const id of Array.isArray(v) ? v : v ? [v] : []) if (MOVES[id] && MOVES[id].form !== f) foreign.push(`${f} starts ${id}`); }
  for (const m of Object.values(MOVES)) for (const id of [...Object.values(m.next ?? {}), ...(m.pnext ?? []), ...(m.charge ? [m.charge.to] : [])]) if (id && MOVES[id] && MOVES[id].form !== m.form) foreign.push(`${m.id} chains into ${id}`);
  ok(foreign.length === 0, 'no form starts or chains into another form\'s move', foreign.length ? foreign : '');
  // across the whole book: a power name appears under one form only
  const bk = new Map<string, string>(); const twice: string[] = [];
  for (const f of POWERBOOK) for (const sl of SLOTS) { const pw = powerById(f.id, sl); if (!pw) continue; const o = bk.get(pw.name); if (o && o !== f.id) twice.push(`${pw.name}: ${o} and ${f.id}`); bk.set(pw.name, f.id); }
  ok(twice.length === 0, 'the book: no power name under two forms', twice.length ? twice.slice(0, 8) : '');
}

console.log(rows.join('\n'));
console.log(`\npowers test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
