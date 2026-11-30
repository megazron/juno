// My check of the motion-captured poses (the repo's pose test samples the idle at t = 0 only):
//  - the idle loop of every form through its whole length, every locomotion speed from a creep to past the sprint, with
//    the same penetration / floor / bend rules as tools/pose_test.ts, plus joint pops along time and phase
//  - foot slide: the root runs at a constant speed, the phase advances by gaitCycle(); a foot on the floor (lowest point
//    under 1.5 cm) should not move in the world. Prints the worst slide speed per form and speed.
// node --experimental-strip-types tools/mocap/check.ts [--slide]
import * as THREE from 'three';
import { RIGS } from '../../src/anim/rigs.ts';
import type { Rig } from '../../src/anim/rigs.ts';
import { evalPose, ctx0 } from '../../src/anim/poses.ts';
import type { AnimCtx, Pose } from '../../src/anim/poses.ts';
import { fk, capsules, segDist } from '../../src/anim/fk.ts';
import type { Capsule } from '../../src/anim/fk.ts';
import { FORMS, STATS } from '../../src/sim/moves.ts';
import { gaitCycle, GAITS } from '../../src/anim/gait.ts';
import { CLIPS } from '../../src/anim/mocap.gen.ts';

let pass = 0, fail = 0;
const fails = new Map<string, string>();
function check(rig: Rig, pose: Pose, label: string) {
  const caps = capsules(rig, fk(rig, pose)).filter((c) => c.part.group !== 'deco');
  const tol = 0.012 * rig.height;
  const body = caps.filter((c) => c.part.group === 'body');
  const head = body.filter((c) => c.part.joint === 'head' || c.part.joint === 'neck');
  const torso = body.filter((c) => c.part.joint !== 'head' && c.part.joint !== 'neck');
  const arm = (s: 'L' | 'R') => caps.filter((c) => c.part.group === ('arm' + s));
  const leg = (s: 'L' | 'R') => caps.filter((c) => c.part.group === ('leg' + s));
  let worst = 0, what = '';
  const pen = (a: Capsule, b: Capsule, why: string) => { const d = a.r + b.r - segDist(a.a, a.b, b.a, b.b); if (d > worst) { worst = d; what = `${why}: ${a.name} in ${b.name} by ${(d * 100).toFixed(1)} cm`; } };
  for (const s of ['L', 'R'] as const) {
    for (const c of arm(s)) {
      const distal = c.part.joint.startsWith('fore') || c.part.joint.startsWith('hand');
      if (distal) for (const b of body) pen(c, b, 'arm in body');
      else { const elbow = { ...c, a: c.b.clone(), b: c.b.clone() }; for (const b of torso) pen(elbow, b, 'elbow in torso'); for (const b of head) pen(c, b, 'arm in head'); }
      if (distal) for (const l of [...leg('L'), ...leg('R')]) pen(c, l, 'arm in leg');
    }
    const o = s === 'L' ? 'R' : 'L';
    for (const c of leg(s)) {
      const distal = !c.part.joint.startsWith('thigh');
      for (const l of leg(o)) if (distal || !l.part.joint.startsWith('thigh')) pen(c, l, 'leg in leg');
      if (distal) for (const b of torso.filter((b) => b.part.joint !== 'hips')) pen(c, b, 'leg in body');
    }
  }
  let floor = 0;
  for (const s of ['L', 'R'] as const) { const f = caps.find((c) => c.part.joint === 'foot' + s)!; floor = Math.min(floor, Math.min(f.a.y, f.b.y) - f.r); }
  const bad: string[] = [];
  for (const s of ['L', 'R']) { const fx = pose.j[('fore' + s) as 'foreL'][0] / (Math.PI / 180); if (fx > 2 || fx < -156) bad.push(`elbow ${s} ${fx.toFixed(0)}`); const kx = pose.j[('shin' + s) as 'shinL'][0] / (Math.PI / 180); if (kx < -1 || kx > 150) bad.push(`knee ${s} ${kx.toFixed(0)}`); }
  const ok = worst <= tol && floor > -0.04 * (rig.height / 1.5) && bad.length === 0;
  if (ok) pass++; else { fail++; const k = `${rig.form} ${label.split(' @')[0]}`; if (!fails.has(k)) fails.set(k, `${rig.form} ${label}: ${worst > tol ? what : ''}${floor <= -0.04 * (rig.height / 1.5) ? ` foot ${(-floor * 100).toFixed(1)} cm under the floor` : ''} ${bad.join(', ')}`); }
}
function pops(form: string, label: string, seq: Pose[], limit = 60) {
  let worst = 0, where = '';
  for (let i = 1; i < seq.length; i++) for (const k of Object.keys(seq[i].j) as (keyof Pose['j'])[]) {
    const a = seq[i - 1].j[k], b = seq[i].j[k];
    const d = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) / (Math.PI / 180);
    if (d > worst) { worst = d; where = `${k} at ${i}`; }
  }
  if (worst <= limit) pass++; else { fail++; fails.set(`${form} ${label} pop`, `${form} ${label}: pop ${worst.toFixed(0)} deg/frame (${where})`); }
}

for (const form of FORMS) {
  const rig = RIGS[form];
  const base = (o: Partial<AnimCtx>): AnimCtx => ({ ...ctx0(form), ...o });
  // the idle loop at 60 fps
  const idle = CLIPS[GAITS[form].idle], idleSeq: Pose[] = [];
  for (let f = 0; f <= Math.ceil(idle.dur * 60) + 2; f++) { const p = evalPose(base({ t: f / 60 })); check(rig, p, `idle @${f}`); idleSeq.push(p); }
  pops(form, 'idle', idleSeq, 8);
  // locomotion: a fine speed sweep, 60 fps along the phase at each speed
  const top = STATS[form].sprint + 0.01;
  for (let v = 0.1; v <= top; v += 0.15) {
    const dph = (Math.PI * 2 * v / 60) / gaitCycle(form, v), seq: Pose[] = [];
    for (let ph = 0; ph < Math.PI * 4; ph += dph) { const p = evalPose(base({ speed: v, phase: ph % (Math.PI * 2), rush: form === 'rush' ? Math.min(1, v / 13) : 0, t: ph })); check(rig, p, `run ${v.toFixed(2)} m/s @${ph.toFixed(2)}`); seq.push(p); }
    pops(form, `run ${v.toFixed(2)}`, seq, 60);
  }
}

if (process.argv.includes('--slide')) {
  // foot slide at constant speed: world position of each foot's sole centre while it is on the floor
  for (const form of FORMS) {
    const rig = RIGS[form], out: string[] = [];
    for (const v of [0.5, 1, 2, 3, 4, 5, 6.5, 8.5, 9, 13].filter((v) => v <= STATS[form].sprint * 1.01)) {
      let ph = 0, z = 0, worst = 0, sum = 0, n = 0;
      const last: Record<string, THREE.Vector3 | null> = { L: null, R: null };
      for (let f = 0; f < 240; f++) {
        const p = evalPose({ ...ctx0(form), speed: v, phase: ph, rush: form === 'rush' ? Math.min(1, v / 13) : 0, t: f / 60 });
        const W = fk(rig, p);
        for (const s of ['L', 'R']) {
          // the ankle (foot joint) while it is down on the floor: it should not move in the world
          const e = W[('foot' + s) as 'footL'].elements, ank = new THREE.Vector3(e[12], e[13], e[14] + z);
          const down = e[13] < 0.008 * rig.height;
          if (down && last[s]) { const d = Math.hypot(ank.x - last[s]!.x, ank.z - last[s]!.z) * 60; if (f > 60) { worst = Math.max(worst, d); sum += d; n++; } }
          last[s] = down ? ank : null;
        }
        z += v / 60; ph = (ph + (Math.PI * 2 * v / 60) / gaitCycle(form, v)) % (Math.PI * 2);
      }
      out.push(`${v}: ${n ? (sum / n).toFixed(2) : '-'} avg / ${worst.toFixed(2)} max m/s`);
    }
    console.log(`slide ${form}: ${out.join(' | ')}`);
  }
}
console.log([...fails.values()].slice(0, 40).join('\n'));
console.log(`\nmocap check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
