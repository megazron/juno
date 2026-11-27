// (puzzles) Region 1's puzzles hinge on a form's strength AND a form's weakness (docs/CAMPAIGN.md "Puzzles"). Headless:
// each puzzle is set up from its level's own stage and checked to be solvable with the intended forms and NOT with the
// others (a heavy form through a rotten hatch, a tall form under the shutter, a light form on the plate, punches at a gong
// across a pit, and so on). Input goes through the normal sim input path; aim is set like the demos do.
//   node --experimental-strip-types tools/puzzle_test.ts
import { Sim, B, NO_INPUT } from '../src/sim/sim.ts';
import type { InputFrame } from '../src/sim/sim.ts';
import { Runner, LEVELS as L0, TRIALS } from '../src/sim/campaign.ts';
const LEVELS = [...L0, ...TRIALS];
import type { FormId } from '../src/sim/moves.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, what: string, got: unknown = '') => { if (c) pass++; else fail++; console.log(`${c ? 'ok  ' : 'FAIL'}  ${what}${got !== '' ? '  -> ' + JSON.stringify(got) : ''}`); };

/** a runner standing at beat i of a level: the stage before it laid out, every region form allowed, no foes */
function at(level: string, pred: (b: any, i: number) => boolean) {
  const s = new Sim(3); const r = new Runner(s, level); r.out = [];
  const lv = LEVELS.find((l) => l.id === level)!; const i = lv.beats.findIndex(pred);
  let si = i; while (si >= 0 && lv.beats[si].k !== 'stage') si--;
  r.i = si - 1; r.stage = lv.beats.slice(0, si).filter((b) => b.k === 'stage').length - 1; r.cut = null; r.next();
  r.i = i - 1; r.cut = null; r.next(); r.cut = null;
  s.allowed = new Set<FormId>(['brawn', 'onetwo', 'uturn']); s.enemies = []; s.settings.infiniteSpark = true; s.settings.warmthDrain = false;
  return { s, r };
}
function form(s: Sim, f: FormId) { if (s.p.form !== f) s.formChange(f); s.p.state = 'free'; s.p.move = null; }
function put(s: Sim, x: number, z: number, yaw: number) { const b = s.p.b; b.x = x; b.z = z; b.y = 0; b.vx = b.vz = b.vy = 0; b.yaw = yaw; b.ground = true; }
const events: string[] = [];
function run(s: Sim, r: Runner, n: number, inp: (f: number) => InputFrame, until?: () => boolean) { for (let f = 0; f < n; f++) { if (until?.()) return; s.step(inp(f)); r.step(); for (const e of [...s.events, ...r.out]) events.push(e.t); r.out = []; } }
const walk = (s: Sim, x: number, z: number, sprint = false) => (): InputFrame => { const dx = x - s.p.b.x, dz = z - s.p.b.z, l = Math.hypot(dx, dz) || 1; if (l < 0.3) return NO_INPUT; s.p.b.yaw = Math.atan2(dx, dz); return { held: sprint ? B.D : 0, mx: dx / l, mz: dz / l }; };
const tapEvery = (bit: number, every = 40) => (f: number): InputFrame => ({ held: f % every === 0 ? bit : 0, mx: 0, mz: 0 });
const hold = (bit: number) => (): InputFrame => ({ held: bit, mx: 0, mz: 0 });
const propOn = (s: Sim, k: string) => !!s.props.find((q) => q.kind === k)?.on;
const fell = () => events.includes('fellthrough');

// ---------------------------------------------------------------- 1-1: the rotten hatch and the jammed cargo door
{
  const isP = (b: any) => b.k === 'puzzle' && b.props.includes('lever');
  let { s, r } = at('1-1', isP); events.length = 0;
  form(s, 'brawn'); put(s, 0, -8, Math.PI); run(s, r, 200, walk(s, 0, -15));
  ok(fell() && s.p.b.z > -11.5, '1-1 hatch: BRAWNSTONE is too heavy, it breaks through and is put back', { z: s.p.b.z.toFixed(1) });
  ({ s, r } = at('1-1', isP)); events.length = 0;
  form(s, 'human'); put(s, 0, -8, Math.PI); run(s, r, 200, walk(s, 0, -14.8));
  ok(!fell() && s.p.b.z < -14, '1-1 hatch: Juno is light enough to cross it', { z: s.p.b.z.toFixed(1) });
  ({ s, r } = at('1-1', isP)); form(s, 'human'); put(s, 0, -14.6, Math.PI); run(s, r, 400, (f) => ({ held: [B.L, B.H, B.S, B.P2, B.P3, B.P4][Math.floor(f / 40) % 6] * (f % 40 === 0 ? 1 : 0), mx: 0, mz: 0 }));
  ok(!propOn(s, 'gate'), '1-1 door: Juno cannot break the jammed cargo door');
  ({ s, r } = at('1-1', isP)); form(s, 'brawn'); put(s, 7.5, -8, Math.PI); run(s, r, 300, (f) => ({ held: [B.S, B.P2, B.P4, B.H][Math.floor(f / 60) % 4] * (f % 60 === 0 ? 1 : 0), mx: 0, mz: 0 }));
  ok(!propOn(s, 'lever'), '1-1 lever: BRAWNSTONE has no thread to pull the winch lever');
  ({ s, r } = at('1-1', isP)); form(s, 'human'); put(s, 6, -8.2, 0); s.p.b.yaw = Math.atan2(7.5 - 6, -15.2 + 8.2); run(s, r, 60, (f) => ({ held: f === 2 ? B.S : 0, mx: 0, mz: 0 }));
  ok(propOn(s, 'lever'), '1-1 lever: Juno strings it with Thread Pull (E)');
  events.length = 0; form(s, 'brawn'); put(s, 0, -12, Math.PI); run(s, r, 150, (f) => ({ held: f === 2 ? B.P4 : 0, mx: 0, mz: 0 }));
  ok(!fell() && events.includes('smash') && events.includes('solved'), '1-1 door: with the cover down, BRAWNSTONE Gate Charge breaks the door', [...new Set(events)].join(' ') + ' z=' + s.p.b.z.toFixed(1));
}
// ---------------------------------------------------------------- 1-2: the gong across the pit, the kiln shutter
{
  const isG = (b: any) => b.k === 'puzzle' && b.props.includes('gong');
  for (const f of ['brawn', 'uturn'] as FormId[]) {
    const { s, r } = at('1-2', isG); form(s, f); put(s, 0, 4.5, Math.PI); run(s, r, 480, (n) => ({ held: [B.S, B.P2, B.P3, B.P4, B.H, B.L][Math.floor(n / 80) % 6] * (n % 80 === 0 ? 1 : 0), mx: 0, mz: 0 }));
    ok(!propOn(s, 'gong'), `1-2 gong: ${f} cannot ring it from across the pit`);
  }
  { const { s, r } = at('1-2', isG); form(s, 'onetwo'); put(s, 0, 4.5, Math.PI); run(s, r, 120, tapEvery(B.P2, 50)); ok(propOn(s, 'gong'), '1-2 gong: a 1-2 Bubble Shot rings it'); }
  const isS = (b: any) => b.k === 'puzzle' && b.props.length === 1 && b.props[0] === 'plate';
  const shut = (s: Sim) => s.boxes.find((x) => x.name === 'shutter')!;
  { const { s, r } = at('1-2', isS); form(s, 'onetwo'); put(s, 9, 8, 0); run(s, r, 150, hold(B.P3)); ok(shut(s).bottom === undefined, '1-2 shutter: 1-2 is too light to hold the plate'); }
  { const { s, r } = at('1-2', isS); form(s, 'brawn'); put(s, 9, 8, 0); run(s, r, 90, hold(B.P3)); ok(shut(s).bottom === 1.9, '1-2 shutter: BRAWNSTONE in Fortress holds the plate, the shutter lifts');
    s.p.move = null; s.p.state = 'free'; put(s, 0, 12.5, 0); run(s, r, 160, walk(s, 0, 16.6)); ok(s.p.b.z < 15, '1-2 shutter: BRAWNSTONE is too tall to fit under it', { z: s.p.b.z.toFixed(2) }); }
  { const { s, r } = at('1-2', isS); form(s, 'brawn'); put(s, 9, 8, 0); run(s, r, 90, hold(B.P3)); s.p.move = null; s.p.state = 'free';
    form(s, 'onetwo'); run(s, r, 24, () => NO_INPUT); run(s, r, 200, walk(s, 0, 13.4, true), () => Math.hypot(s.p.b.x, s.p.b.z - 13.4) < 0.5); run(s, r, 140, walk(s, 0, 16.6, true));
    ok(s.p.b.z > 16, '1-2 shutter: hold as BRAWNSTONE, Rethread to 1-2 and sprint, it gets through in time', { z: s.p.b.z.toFixed(2) }); }
  { const { s, r } = at('1-2', isS); form(s, 'brawn'); put(s, 9, 8, 0); run(s, r, 90, hold(B.P3)); s.p.move = null; s.p.state = 'free';
    form(s, 'onetwo'); run(s, r, 240, () => NO_INPUT); run(s, r, 300, walk(s, 0, 13.4, true)); run(s, r, 140, walk(s, 0, 16.6, true));
    ok(s.p.b.z < 15, '1-2 shutter: dawdle after the weight leaves and it is down again', { z: s.p.b.z.toFixed(2) }); }
}
// ---------------------------------------------------------------- 1-3: the steam valve, the foam raft, the pressure plate
{
  const isV = (b: any) => b.k === 'puzzle' && b.props.includes('valve');
  for (const f of ['brawn', 'onetwo'] as FormId[]) {
    const { s, r } = at('1-3', isV); const v = s.props.find((q) => q.kind === 'valve')!; form(s, f); put(s, v.x + 4, v.z, -Math.PI / 2);
    run(s, r, 480, (n) => ({ held: [B.S, B.P2, B.P3, B.P4, B.H, B.L][Math.floor(n / 80) % 6] * (n % 80 === 0 ? 1 : 0), mx: 0, mz: 0 }));
    ok(!propOn(s, 'valve'), `1-3 valve: ${f} cannot drive the steam valve`);
  }
  { const { s, r } = at('1-3', isV); const v = s.props.find((q) => q.kind === 'valve')!; form(s, 'uturn'); s.p.pw.ammo = 'steam'; put(s, v.x + 4, v.z, -Math.PI / 2); run(s, r, 120, tapEvery(B.S, 60)); ok(propOn(s, 'valve'), '1-3 valve: U-TURN steam drives it'); }
  const isR = (b: any) => b.k === 'puzzle' && b.props.includes('plate');
  const raft = (s: Sim) => { s.boxes.push({ x0: -1.5, x1: 1.5, z0: -3.5, z1: -0.5, top: 0.3, kind: 'foam', life: 900, dyn: true, born: s.frame, id: s.nextId++ } as any); };
  { const { s, r } = at('1-3', isR); raft(s); events.length = 0; form(s, 'uturn'); put(s, 0, -2, 0); s.p.b.y = 0.3; run(s, r, 60, () => NO_INPUT); ok(!events.includes('sink') && s.boxes.some((x) => x.kind === 'foam'), '1-3 raft: a foam raft carries U-TURN'); }
  { const { s, r } = at('1-3', isR); raft(s); events.length = 0; form(s, 'brawn'); put(s, 0, -2, 0); s.p.b.y = 0.3; run(s, r, 60, () => NO_INPUT); ok(events.includes('sink'), '1-3 raft: BRAWNSTONE sinks it'); }
  { const { s, r } = at('1-3', isR); const pl = s.props.find((q) => q.kind === 'plate')!; form(s, 'uturn'); put(s, pl.x, pl.z, 0); run(s, r, 150, hold(B.P3)); ok(!propOn(s, 'plate'), '1-3 plate: U-TURN is too light for the pressure plate'); }
  { const { s, r } = at('1-3', isR); const pl = s.props.find((q) => q.kind === 'plate')!; form(s, 'brawn'); put(s, pl.x, pl.z, 0); run(s, r, 150, hold(B.P3)); ok(propOn(s, 'plate'), '1-3 plate: BRAWNSTONE Fortress holds it'); }
}
// ---------------------------------------------------------------- the Mott's trial: the keyhole, the trough, the plate
{
  const isK = (b: any) => b.k === 'puzzle' && b.props.includes('keyhole'), isT = (b: any) => b.k === 'puzzle' && b.props.includes('trough');
  const door = (s: Sim) => s.boxes.some((x) => x.name === 'store door');
  for (const f of ['brawn', 'onetwo', 'human'] as FormId[]) {
    const { s, r } = at('T-8', isK); const k = s.props.find((q) => q.kind === 'keyhole')!; form(s, f); put(s, k.x, k.z + 1.6, Math.PI);
    run(s, r, 150, walk(s, k.x, k.z)); ok(!propOn(s, 'keyhole') && door(s), `trial keyhole: ${f} cannot use it, the store stays shut`);
  }
  { const { s, r } = at('T-8', isK); const k = s.props.find((q) => q.kind === 'keyhole')!; s.allowed!.add('pintsize'); form(s, 'pintsize'); put(s, k.x, k.z + 1.2, Math.PI);
    run(s, r, 240, walk(s, k.x, k.z - 0.2), () => propOn(s, 'keyhole')); run(s, r, 30, () => NO_INPUT);
    ok(propOn(s, 'keyhole') && !door(s) && s.p.b.z < k.z - 1, 'trial keyhole: PINTSIZE crawls through, comes out inside, the door opens', { z: s.p.b.z.toFixed(2) }); }
  { const { s, r } = at('T-8', isT); const t = s.props.find((q) => q.kind === 'trough')!; form(s, 'brawn'); put(s, t.x, t.z + 1.4, Math.PI); run(s, r, 200, tapEvery(B.P2, 50)); ok(!propOn(s, 'trough'), 'trial trough: BRAWNSTONE has no water to pour'); }
  { const { s, r } = at('T-8', isT); const t = s.props.find((q) => q.kind === 'trough')!; s.allowed!.add('pintsize'); s.settings.infiniteSpark = false; form(s, 'pintsize'); s.p.pw.orb = 3; put(s, t.x, t.z + 1.2, Math.PI);
    run(s, r, 90, tapEvery(B.P2, 200)); ok(!propOn(s, 'trough') && t.fill === 3 && s.p.pw.orb === 0, 'trial trough: three charges fill it half way', { fill: t.fill, orb: s.p.pw.orb });
    put(s, t.x, t.z + 2.5, Math.PI); run(s, r, 30, () => NO_INPUT); run(s, r, 200, hold(B.P2)); run(s, r, 20, () => NO_INPUT); ok(s.p.pw.orb >= 3, 'trial trough: Harvest refills the orb', { orb: s.p.pw.orb });
    put(s, t.x, t.z + 1.2, Math.PI); run(s, r, 90, tapEvery(B.P2, 200)); ok(propOn(s, 'trough'), 'trial trough: the second pour fills it', { fill: t.fill }); }
  { const { s, r } = at('T-8', isT); const pl = s.props.find((q) => q.kind === 'plate')!; s.allowed!.add('pintsize'); form(s, 'pintsize'); put(s, pl.x, pl.z, 0); run(s, r, 150, hold(B.P3)); ok(!propOn(s, 'plate'), 'trial plate: PINTSIZE is too light for it'); }
  { const { s, r } = at('T-8', isT); const pl = s.props.find((q) => q.kind === 'plate')!; form(s, 'brawn'); put(s, pl.x, pl.z, 0); run(s, r, 150, hold(B.P3)); ok(propOn(s, 'plate'), 'trial plate: BRAWNSTONE Fortress holds it'); }
}
console.log(`\npuzzle test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
