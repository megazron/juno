// Penetration probe: plays every move and state pose of every form frame by frame (half-frame steps) through the same
// pose functions and rigs the game draws, and checks:
//  - no forearm or hand inside the torso or head; no elbow inside the torso; no arm inside the head
//  - no shin or foot inside the other leg or the torso; arms not through the legs
//  - no joint popping (more than 60 degrees in one frame outside a strike's snap)
//  - elbows and knees bend the right way
// node --experimental-strip-types tools/pose_test.ts [--sheet out.json]   (the sheet feeds tools/pose_sheet.py)
import * as THREE from 'three';
import { RIGS } from '../src/anim/rigs.ts';
import type { Rig } from '../src/anim/rigs.ts';
import { evalPose, ctx0, MOVE_POSES } from '../src/anim/poses.ts';
import type { AnimCtx, Pose } from '../src/anim/poses.ts';
import { fk, capsules, segDist } from '../src/anim/fk.ts';
import type { Capsule } from '../src/anim/fk.ts';
import { MOVES, FORMS } from '../src/sim/moves.ts';
import type { FormId } from '../src/sim/moves.ts';

let pass = 0, fail = 0;
const fails: string[] = [];
const sheet: any[] = [];
const wantSheet = process.argv.includes('--sheet');

function check(rig: Rig, pose: Pose, label: string) {
  const W = fk(rig, pose);
  const caps = capsules(rig, W).filter((c) => c.part.group !== 'deco');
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
      else { // upper arm: its elbow end against the torso, and all of it against the head
        const elbow = { ...c, a: c.b.clone(), b: c.b.clone() };
        for (const b of torso) pen(elbow, b, 'elbow in torso');
        for (const b of head) pen(c, b, 'arm in head');
      }
      if (distal) for (const l of [...leg('L'), ...leg('R')]) pen(c, l, 'arm in leg');
    }
    const o = s === 'L' ? 'R' : 'L';
    for (const c of leg(s)) {
      const distal = !c.part.joint.startsWith('thigh');
      for (const l of leg(o)) if (distal || !l.part.joint.startsWith('thigh')) pen(c, l, 'leg in leg');
      if (distal) for (const b of torso.filter((b) => b.part.joint !== 'hips')) pen(c, b, 'leg in body');
    }
  }
  // feet under the floor (standing poses only)
  let floor = 0;
  if (Math.abs(pose.p) < 0.01 && !label.startsWith('air') && !/_A|ENTA/.test(label)) for (const s of ['L', 'R'] as const) { const f = caps.find((c) => c.part.joint === 'foot' + s)!; const low = Math.min(f.a.y, f.b.y) - f.r; floor = Math.min(floor, low); }
  // bend directions
  const bad: string[] = [];
  for (const s of ['L', 'R']) { const fx = pose.j[('fore' + s) as 'foreL'][0] / (Math.PI / 180); if (fx > 2 || fx < -156) bad.push(`elbow ${s} ${fx.toFixed(0)}`); const kx = pose.j[('shin' + s) as 'shinL'][0] / (Math.PI / 180); if (kx < -1 || kx > 150) bad.push(`knee ${s} ${kx.toFixed(0)}`); }
  const okPen = worst <= tol, okFloor = floor > -0.04 * (rig.height / 1.5), okBend = bad.length === 0;
  if (okPen && okFloor && okBend) pass++; else { fail++; fails.push(`${rig.form} ${label}: ${!okPen ? what : ''}${!okFloor ? ` foot ${(-floor * 100).toFixed(1)} cm under the floor` : ''}${!okBend ? ' ' + bad.join(', ') : ''}`); }
  return { W, worst, caps };
}

function snap(rig: Rig, pose: Pose, label: string) {
  if (!wantSheet) return;
  const W = fk(rig, pose);
  const caps = capsules(rig, W);
  sheet.push({ form: rig.form, label, h: rig.height, caps: caps.map((c) => ({ a: c.a.toArray().map((v) => +v.toFixed(4)), b: c.b.toArray().map((v) => +v.toFixed(4)), r: +c.r.toFixed(4), g: c.part.group, col: c.part.color })) });
}

// angular pops between consecutive frames of one timeline
function popCheck(form: FormId, label: string, poses: Pose[], snapFrames: Set<number>) {
  let worst = 0, where = '';
  for (let i = 1; i < poses.length; i++) {
    if (snapFrames.has(i)) continue;
    for (const k of Object.keys(poses[i].j) as (keyof Pose['j'])[]) {
      const a = poses[i - 1].j[k], b = poses[i].j[k];
      const d = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) * 2 / (Math.PI / 180); // per frame (half-frame steps)
      if (d > worst) { worst = d; where = `${k} at step ${i}`; }
    }
  }
  if (worst <= 60) pass++; else { fail++; fails.push(`${form} ${label}: joint pop ${worst.toFixed(0)} deg/frame (${where})`); }
}

for (const form of FORMS) {
  const rig = RIGS[form];
  const base = (over: Partial<AnimCtx> = {}): AnimCtx => ({ ...ctx0(form), ...over });
  // moves
  for (const m of Object.values(MOVES).filter((m) => m.form === form)) {
    const total = m.startup + m.active + m.recovery;
    const seq: Pose[] = []; const snaps = new Set<number>();
    for (let h = 0; h <= total * 2; h++) {
      const mf = h / 2;
      // the snap into the strike is allowed to be fast (2-3 frames)
      if ((mf > m.startup - 0.5 || m.startup <= 4) && mf <= m.startup + 3.5) snaps.add(h);
      // a flurry snaps into every jab (every 6 f)
      if (MOVE_POSES[m.id]?.flurry && mf >= m.startup && ((mf - m.startup) % 6) <= 2.5) snaps.add(h);
      const p = evalPose(base({ state: 'move', move: m, mf, air: !!m.air, t: h / 120 }));
      check(rig, p, `${m.id} f${mf}`);
      seq.push(p);
    }
    popCheck(form, m.id, seq, snaps);
    if (MOVE_POSES[m.id]) { snap(rig, evalPose(base({ state: 'move', move: m, mf: m.startup - 1 })), m.id + ' wind'); snap(rig, evalPose(base({ state: 'move', move: m, mf: m.startup + 1 })), m.id + ' hit'); }
  }
  // charge hold
  const ch = Object.values(MOVES).find((m) => m.form === form && m.charge);
  if (ch) for (let c = 0; c <= 30; c++) check(rig, evalPose(base({ state: 'move', move: ch, mf: ch.startup - 1, charge: c, t: c / 60 })), `${ch.id} charge ${c}`);
  // states
  const states: [string, Partial<AnimCtx>][] = [['stance', {}], ['guard', { state: 'guard' }], ['hitstun', { state: 'hitstun', stateT: 6 }], ['down', { state: 'down' }], ['cocoon', { state: 'cocoon' }], ['rooted', { state: 'rooted' }],
    ['dodge fwd', { state: 'dodge' }], ['dodge back', { state: 'dodge', dodgeBack: 1 }], ['dodge side', { state: 'dodge', dodgeSide: 1 }]];
  for (let v = -10; v <= 10; v += 2) states.push([`air vy${v}`, { air: true, vy: v }]);
  if (form === 'human') { states.push(['slide', { state: 'slide' }]); for (let t = 0; t <= 1.001; t += 0.1) states.push([`mantle ${t.toFixed(1)}`, { state: 'mantle', mantleT: t }]); for (let t = 0; t <= 12; t++) states.push([`pull-thread ${t}`, { state: 'transform', tfT: t }]); }
  for (const [label, o] of states) { const p = evalPose(base(o)); check(rig, p, label); snap(rig, p, label); }
  // knock-down and get-up, frame by frame (half frames): thrown back, lying, then up again
  { const seq: Pose[] = [];
    for (let h = 0; h <= 60; h++) { const t = h / 2; const p = evalPose(base({ state: 'down', stateT: t, downLeft: 99 })); check(rig, p, `knockdown f${t}`); seq.push(p); }
    popCheck(form, 'knockdown fall', seq, new Set());
    const up: Pose[] = [];
    for (let h = 0; h <= 34; h++) { const left = 17 - h / 2; const p = evalPose(base({ state: 'down', stateT: 30, downLeft: Math.max(0.01, left) })); check(rig, p, `getup ${left}`); up.push(p); if (h % 6 === 0) snap(rig, p, `getup ${left}`); }
    popCheck(form, 'getup', up, new Set()); }
  // locomotion: every speed and phase
  for (const sp of [1, 3, 5, 6.5, 9, 13]) {
    const seq: Pose[] = [];
    for (let i = 0; i <= 48; i++) { const ph = (i / 48) * Math.PI * 2; const p = evalPose(base({ speed: sp, phase: ph, rush: form === 'rush' ? Math.min(1, sp / 13) : 0, t: i / 60 })); check(rig, p, `run ${sp} m/s phase ${i}/48`); seq.push(p); if (i % 12 === 0 && (sp === 6.5 || sp === 13)) snap(rig, p, `run ${sp} ph${i}`); }
  }
}

// enemies: the get-up timelines (down, through the get-up, into idle) play without pops and stay out of the floor
import { ENEMY_RIGS, enemyPose } from '../src/view/enemies.ts';
for (const [kind, rig] of Object.entries(ENEMY_RIGS)) {
  if (kind === 'kite') continue; // (campaign 1-3) the Kite Drone flies: its root is its body centre, not its feet; it has no get-up on legs
  const mk = (state: string, st: number): any => ({ kind, state, st, atk: null, b: { vx: 0, vz: 0 }, dizzy: 0, shield: kind === 'shell' });
  const seq: Pose[] = [enemyPose(mk('down', 40), 0, 0, 40)];
  for (let h = 0; h <= 44; h++) seq.push(enemyPose(mk('getup', h / 2), 0, 0, h / 2));
  seq.push(enemyPose(mk('idle', 0), 0, 0, 0));
  popCheck(kind as FormId, 'getup', seq, new Set());
  seq.forEach((p, i) => {
    const low = Math.min(...capsules(rig, fk(rig, p)).map((c) => Math.min(c.a.y, c.b.y) - c.r));
    if (low > -0.05 * rig.height) pass++; else { fail++; fails.push(`${kind} getup step ${i}: ${(-low * 100).toFixed(1)} cm under the floor`); }
    if (wantSheet && i % 6 === 0) snap(rig, p, `getup ${i / 2}`);
  });
}

const grp = new Map<string, string>(); for (const f of fails) { const k = f.replace(/ f[0-9.]+:/, ":").replace(/ phase [0-9\/]+/, "").replace(/ (charge|pull-thread|mantle|vy)[-0-9. ]*/, " $1").split(" by ")[0].split(" deg")[0]; if (!grp.has(k)) grp.set(k, f); }
console.log([...grp.values()].join("\n"));
void 0;
console.log(`\npose test: ${pass} passed, ${fail} failed`);
if (wantSheet) { const out = process.argv[process.argv.indexOf('--sheet') + 1]; (await import('node:fs')).writeFileSync(out, JSON.stringify(sheet)); console.log('sheet', out, sheet.length, 'poses'); }
process.exit(fail ? 1 : 0);
