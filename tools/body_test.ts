// Body-vs-body probe: plays every scripted demo headless, poses the player and every enemy each frame through the same
// pose functions and rigs the game draws, places them in the world, and measures how far one body sinks into another.
//  - torso/head of either side inside the other's torso/head/limbs: body overlap (the juggled-hound-in-the-hip bug)
//  - a striking limb inside the victim: allowed a little at contact (a fist lands), not a forearm buried in a chest
// node --experimental-strip-types tools/body_test.ts [demo] [--verbose]
import * as THREE from 'three';
import { Sim, B } from '../src/sim/sim.ts';
import type { InputFrame } from '../src/sim/sim.ts';
import { DEMOS, stepper } from '../src/demo.ts';
import { RIGS } from '../src/anim/rigs.ts';
import { evalPose, ctx0 } from '../src/anim/poses.ts';
import { playerCtx } from '../src/anim/ctx.ts';
import { fk, capsules, segDist } from '../src/anim/fk.ts';
import type { Capsule } from '../src/anim/fk.ts';
import { ENEMY_RIGS, enemyPose } from '../src/view/enemies.ts';
import { STATS, perForm } from '../src/sim/moves.ts';

const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('--')), verbose = args.includes('--verbose');
/** body-on-body allowed (m): cloth-soft contact only */
const TOL_BODY = 0.03;
/** a limb in the other body: a fist may sink this far at the moment it lands */
const TOL_LIMB = 0.12;

function world(caps: Capsule[], x: number, y: number, z: number, yaw: number): Capsule[] {
  const M = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(yaw));
  return caps.filter((c) => c.part.group !== 'deco').map((c) => ({ ...c, a: c.a.clone().applyMatrix4(M), b: c.b.clone().applyMatrix4(M) }));
}

// a brawl: a mashing player (seeded) against a live wave, switching forms, so moves meet foes in every state
function brawl(s: Sim, seed: number): () => InputFrame | null {
  let r = seed >>> 0; const rnd = () => ((r = (Math.imul(r ^ (r >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 4294967296);
  s.settings.infiniteSpark = true; s.settings.warmthDrain = false; s.p.uses = perForm(() => 3);
  const buttons = [B.L, B.L, B.L, B.H, B.H, B.S, B.J, B.D, B.G, B.T1, B.T2, B.T3, B.SUP, 0, 0];
  let f = 0, cur = 0, hold = 0;
  return () => {
    if (++f > 2400) return null;
    if (hold-- <= 0) { cur = buttons[Math.floor(rnd() * buttons.length)]; hold = cur === B.H && rnd() < 0.3 ? 30 : 2; if (rnd() < 0.5) hold += 6; }
    const e = s.enemies.find((q) => q.state !== 'dead');
    let mx = 0, mz = 0; if (e && rnd() < 0.8) { const dx = e.b.x - s.p.b.x, dz = e.b.z - s.p.b.z, l = Math.hypot(dx, dz) || 1; if (l > 1.5) { mx = dx / l; mz = dz / l; } }
    if (s.enemies.filter((q) => q.state !== 'dead').length === 0) s.wave([{ kind: 'hound', x: s.p.b.x + 3, z: s.p.b.z - 2 }, { kind: 'shell', x: s.p.b.x - 2, z: s.p.b.z - 3 }, { kind: 'varnisher', x: s.p.b.x, z: s.p.b.z - 6 }]);
    return { held: hold > 0 || f % 2 ? cur : 0, mx, mz };
  };
}
const runs: [string, (s: Sim) => () => InputFrame | null][] = Object.entries(DEMOS).map(([n, d]) => [n, (s: Sim) => stepper(s, d)]);
for (const seed of [1, 2, 3, 4]) runs.push([`brawl${seed}`, (s: Sim) => brawl(s, seed)]);
let bad = 0;
for (const [name, mk] of runs) {
  if (only && name !== only) continue;
  const s = new Sim(2026);
  s.wave([{ kind: 'hound', x: -3, z: -2 }, { kind: 'varnisher', x: 5, z: -8 }, { kind: 'shell', x: 2, z: -4 }]);
  const next = mk(s);
  const anim = ctx0('human'); let runPhase = 0; const ephase = new Map<number, number>();
  const worst = { body: { d: 0, at: '' }, limb: { d: 0, at: '' } };
  let over = 0, f = 0, wasOver = new Set<string>(), nowOver = new Set<string>();
  for (; f < 3600; f++) {
    const inp = next(); if (!inp) break;
    s.step(inp);
    const p = s.p, b = p.b, form = p.form;
    const hs = Math.hypot(b.vx, b.vz);
    runPhase += (hs / Math.max(0.6, STATS[form].height * 0.62)) / 60 * (p.freeze > 0 ? 0 : s.timeScale) * 1.6;
    if (p.state === 'transform' || p.state === 'cocoon') continue; // the cocoon hides both bodies
    if (p.pw.ride >= 0 || (p.state === 'move' && (p.move?.id === 'p_P4' || p.move?.id === 'p_K'))) continue; // (PINTSIZE) riding inside a foe's armour, or on its limb: inside it on purpose
    const pc = world(capsules(RIGS[form], fk(RIGS[form], evalPose(playerCtx(s, anim, form, runPhase, 0, f / 60)))), b.x, b.y, b.z, b.yaw);
    let frameBad = false; wasOver = nowOver; nowOver = new Set();
    for (const e of s.enemies) {
      if (e.state === 'dead') continue;
      const ph = (ephase.get(e.id) ?? 0) + Math.hypot(e.b.vx, e.b.vz) / 60 * 2.2 * (e.freeze > 0 ? 0 : 1); ephase.set(e.id, ph);
      const rig = ENEMY_RIGS[e.kind];
      const ec = world(capsules(rig, fk(rig, enemyPose(e, ph, f / 60, e.st))), e.b.x, e.b.y, e.b.z, e.b.yaw);
      for (const a of pc) for (const c of ec) {
        const pen = a.r + c.r - segDist(a.a, a.b, c.a, c.b);
        if (pen <= 0) continue;
        const core = (j: string) => /^(hips|spine|chest|neck|head)$/.test(j);
        const limb = a.part.group !== 'body' || !core(c.part.joint);
        // a limb against a limb (legs crossing a juggled foe's legs) is limb contact too
        const k = limb ? 'limb' : 'body';
        const tol = limb ? TOL_LIMB : TOL_BODY;
        const at = `f${f} ${form}/${p.state}${p.move ? ':' + p.move.id + '@' + p.mf : ''} ${a.name}(${a.part.group}) in ${e.kind}/${e.state} ${c.name}(${c.part.group}) ${(pen * 100).toFixed(1)} cm`;
        if (pen > worst[k].d) { worst[k].d = pen; worst[k].at = at; }
        // a pair over tolerance for two frames running fails (a one-frame overlap as a move snaps out is shoved apart at once)
        const key = a.name + a.part.group + '|' + e.id + c.name;
        if (pen > tol) { nowOver.add(key); if (wasOver.has(key)) { frameBad = true; if (verbose) console.log('   ' + at); } }
      }
    }
    if (frameBad) over++;
  }
  const ok = over === 0;
  if (!ok) bad++;
  console.log(`== ${name}: ${f} frames, ${over} frames over tolerance (body ${TOL_BODY * 100} cm, limb ${TOL_LIMB * 100} cm) ${ok ? 'OK' : 'FAIL'}`);
  console.log(`   worst body-on-body: ${worst.body.d > 0 ? worst.body.at : 'none'}`);
  console.log(`   worst limb-in-body: ${worst.limb.d > 0 ? worst.limb.at : 'none'}`);
}
process.exit(bad ? 1 : 0);
