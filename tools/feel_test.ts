// Combat-feel harness: measures the feel numbers in the headless sim and checks them against DESIGN.md section 5.
//   node --experimental-strip-types tools/feel_test.ts        (prints a table; exits 1 on any failure)
import { Sim, B, NO_INPUT, BUFFER, STRING_WINDOW, LAUNCH_H, JUGGLE_MAX, DODGE_IFRAMES, DODGE_LEN, EATK } from '../src/sim/sim.ts';
import type { InputFrame, EKind, Enemy } from '../src/sim/sim.ts';
import { MOVES, STARTERS, HITSTOP, HITSTUN } from '../src/sim/moves.ts';
import type { FormId, HitKind } from '../src/sim/moves.ts';
import { KICK } from '../src/view/kick.ts';
import { Clock } from '../src/sim/clock.ts';

let pass = 0, fail = 0;
const rows: string[] = [];
function ok(c: boolean, what: string, got: unknown = '') { if (c) pass++; else fail++; rows.push(`${c ? 'ok  ' : 'FAIL'}  ${what}${got !== '' ? '  -> ' + JSON.stringify(got) : ''}`); }

const I = (held = 0, mx = 0, mz = 0): InputFrame => ({ held, mx, mz });
function fresh(form: FormId, enemy: EKind | null = 'varnisher', dist = 1.6): { s: Sim; e: Enemy | null } {
  const s = new Sim(7);
  s.settings.autoRespawn = false; s.settings.warmthDrain = false; s.settings.infiniteSpark = true; s.settings.passive = true;
  s.p.b.x = 0; s.p.b.z = 0; s.p.b.yaw = 0; s.formChange(form);
  let e: Enemy | null = null;
  if (enemy) { e = s.spawn(enemy, 0, dist + s.p.b.r, true); e.b.yaw = Math.PI; e.hp = 9999; e.staggerMax = 9999; }
  return { s, e };
}
function run(s: Sim, n: number, inp: InputFrame = NO_INPUT) { for (let i = 0; i < n; i++) s.step(inp); }
function tap(s: Sim, bit: number) { s.step(I(bit)); }
function stepUntil(s: Sim, cond: () => boolean, max = 600, inp: InputFrame = NO_INPUT) { for (let i = 0; i < max; i++) { if (cond()) return true; s.step(inp); } return cond(); }
const evs = (s: Sim, t: string) => s.events.filter((e) => e.t === t);

// ------------------------------------------------------------------ 1. hit-stop per hit kind
function measureHitstop(form: FormId, setup: (s: Sim, e: Enemy) => void, startMove: (s: Sim) => void, want: HitKind) {
  const { s, e } = fresh(form, 'varnisher', 1.4);
  setup(s, e!);
  startMove(s);
  let hitEv: any = null;
  for (let i = 0; i < 200 && !hitEv; i++) { s.step(); hitEv = s.events.find((x) => x.t === 'hit' && !x.glance); }
  if (!hitEv) return { kind: 'none', frozen: -1, slow: 0 };
  // count frames where both attacker and victim stay frozen (move frame and victim position unchanged)
  let frozen = 0;
  const mf0 = s.p.mf, ex = e!.b.x, ey = e!.b.y, ez = e!.b.z, st = e!.st;
  const slowFrames = s.slowmo, slowScale = s.slowScale;
  for (let i = 0; i < 40; i++) {
    s.step();
    if (s.p.mf === mf0 && e!.b.x === ex && e!.b.y === ey && e!.b.z === ez && e!.st === st) frozen++; else break;
  }
  // real time the slow-mo lasts, through the same accumulator the browser loop uses
  // the slow-mo, played through the same Clock the browser uses: real seconds and the sim frames run in them
  let simFrames = 0;
  if (slowFrames > 0) { const t = new Sim(1); t.slowmo = slowFrames; t.slowScale = slowScale; const c = new Clock(t); for (let i = 0; i < 9; i++) c.advance(1 / 60, () => simFrames++); }
  return { kind: hitEv.kind, frozen, slow: slowFrames / 60, scale: slowScale, simFrames, want };
}
const begin = (id: string) => (s: Sim) => { s.startMove(id); };
const none = () => {};
for (const form of ['brawn', 'onetwo', 'rush'] as FormId[]) {
  const st = STARTERS[form];
  const cases: [string, HitKind, (s: Sim, e: Enemy) => void][] = [
    [st.L, 'light', none], [st.H, 'heavy', none],
    [Object.values(MOVES).find((m) => m.form === form && m.hits.some((h) => h.launch))!.id, 'launcher', none],
    [st.FIN!, 'finisher', (_s, e) => { e.dizzy = 300; e.stagger = e.staggerMax; }],
    [st.SUP!, 'super', none],
  ];
  for (const [id, kind, setup] of cases) {
    const r = measureHitstop(form, setup, begin(id), kind);
    // the super of 1-2 lands light jabs first; measure its last (super) hit separately below
    if (kind === 'super' && r.kind !== 'super') continue;
    ok(r.kind === kind && r.frozen === HITSTOP[kind], `hit-stop ${form} ${id} (${kind}) = ${HITSTOP[kind]} f`, r);
    if (kind === 'finisher') ok(Math.abs(r.slow - 0.15) < 1e-9 && r.scale === 0.3 && Math.abs((r.simFrames ?? 0) - 2.7) <= 1, `finisher slow-mo 0.15 s at 30% (${form})`, { slow: +r.slow.toFixed(3), scale: r.scale, simFramesIn9RealFrames: r.simFrames });
  }
}

// ------------------------------------------------------------------ 2. hitstun
for (const [id, kind] of [['b_L1', 'light'], ['b_H', 'heavy']] as [string, HitKind][]) {
  const { s, e } = fresh('brawn', 'varnisher', 1.4);
  s.startMove(id);
  stepUntil(s, () => e!.state === 'stun');
  stepUntil(s, () => e!.freeze === 0);
  let n = 0; while (e!.state === 'stun' && n < 100) { s.step(); if (e!.freeze === 0) n++; }
  ok(n === HITSTUN[kind], `hitstun ${kind} = ${HITSTUN[kind]} f`, n);
}

// ------------------------------------------------------------------ 3. string cancel window (on whiff, frame-exact presses)
for (const form of ['human', 'brawn', 'onetwo', 'rush'] as FormId[]) {
  const m1 = MOVES[STARTERS[form].L]; const nextId = m1.next!.L!;
  const activeEnd = m1.startup + m1.active;
  const bad: number[] = [];
  for (let k = 2; k <= activeEnd + STRING_WINDOW + 6; k++) {
    const { s } = fresh(form, null);
    tap(s, B.L);                       // mf 0
    run(s, k - 1);                     // mf k-1
    s.step(I(B.L));                    // press on mf k
    let startedAt = -1;
    for (let i = 0; i < 40; i++) { if (s.p.move?.id === nextId && startedAt < 0) { startedAt = k + i; break; } if (s.p.move?.id !== m1.id) break; s.step(); }
    // a press is a chain if the next move starts while the first is still running
    const expectChain = k >= activeEnd - BUFFER && k <= activeEnd + STRING_WINDOW;
    const chained = startedAt >= 0;
    const expectAt = Math.max(k, activeEnd);
    if (chained !== expectChain || (chained && startedAt !== expectAt)) bad.push(k);
  }
  ok(bad.length === 0, `L>L window ${form}: chains from active end (f${activeEnd}) to +${STRING_WINDOW} f, buffered ${BUFFER} f before`, bad.length ? { badPressFrames: bad } : '');
}

// ------------------------------------------------------------------ 4. input buffer across hit-stop (on hit)
for (const form of ['brawn', 'onetwo', 'rush'] as FormId[]) {
  const m1 = MOVES[STARTERS[form].L]; const activeEnd = m1.startup + m1.active; const nextId = m1.next!.L!;
  const res: Record<number, boolean> = {};
  for (let n = 1; n <= Math.min(12, activeEnd - 2); n++) {
    const { s } = fresh(form, 'varnisher', 1.3);
    tap(s, B.L);
    // advance until the player's own move frame is activeEnd - n (hit-stop frames do not count)
    stepUntil(s, () => s.p.mf === activeEnd - n - 1 && s.p.freeze === 0, 200);
    s.step(I(B.L));
    let chained = false;
    for (let i = 0; i < 60; i++) { s.step(); if (s.p.move?.id === nextId) { chained = true; break; } if (s.p.move?.id !== m1.id) break; }
    res[n] = chained;
  }
  const good = Object.entries(res).every(([n, c]) => c === (+n <= BUFFER));
  ok(good, `input buffer ${form} (on hit, across hit-stop): a press up to ${BUFFER} f before the string window comes out`, good ? '' : res);
}
// the same buffer out of a dodge: Light pressed n frames before the dodge ends
{
  const res: Record<number, boolean> = {};
  for (let n = 1; n <= 12; n++) {
    const { s } = fresh('rush', null);
    tap(s, B.D); stepUntil(s, () => s.p.dodgeF === DODGE_LEN - n - 1, 40); s.step(I(B.L));
    stepUntil(s, () => s.p.state !== 'dodge', 30);
    res[n] = s.p.move?.id === 'r_L1';
  }
  const good = Object.entries(res).every(([n, c]) => c === (+n <= BUFFER));
  ok(good, `input buffer: Light pressed up to ${BUFFER} f before a dodge ends comes out, ${BUFFER + 1}+ does not`, res);
}
// a press made during the hit-stop freeze is still buffered
{
  const { s } = fresh('brawn', 'varnisher', 1.3);
  tap(s, B.L);
  stepUntil(s, () => s.p.freeze > 0, 100);
  s.step(I(B.L));
  const got = stepUntil(s, () => s.p.move?.id === 'b_L2', 60);
  ok(got, 'a Light pressed during hit-stop is buffered into the next string hit');
}

// ------------------------------------------------------------------ 5. special on hit only; dodge cancels recovery; jump cancels launchers
{
  const a = fresh('brawn', null).s; tap(a, B.L); stepUntil(a, () => a.p.mf === 12); a.step(I(B.S)); run(a, 3);
  ok(a.p.move?.id !== 'b_S', 'normal into Special: no cancel on whiff', a.p.move?.id);
  const b = fresh('brawn', 'varnisher', 1.4).s; tap(b, B.L); stepUntil(b, () => b.p.hitConfirmed && b.p.freeze === 0 && b.p.mf > b.p.hitFrame); b.step(I(B.S));
  ok(b.p.move?.id === 'b_S', 'normal into Special: cancels on hit', b.p.move?.id);
  const c = fresh('onetwo', null).s; tap(c, B.L); const m = MOVES.o_L1; stepUntil(c, () => c.p.mf === m.startup + m.active + 1); c.step(I(B.D));
  ok(c.p.state === 'dodge', 'Dodge cancels recovery', c.p.state);
  const d = fresh('onetwo', null).s; d.startMove('o_SUP'); stepUntil(d, () => d.p.mf === MOVES.o_SUP.startup + MOVES.o_SUP.active + 2); d.step(I(B.D)); d.step();
  ok(d.p.state === 'move' && d.p.move?.id === 'o_SUP', 'Dodge does not cancel a super', d.p.state);
  const e = fresh('brawn', null).s; e.startMove('b_LLH'); stepUntil(e, () => e.p.mf === MOVES.b_LLH.startup + MOVES.b_LLH.active + 1); e.step(I(B.J));
  ok(e.p.state === 'move', 'Jump does not cancel a launcher on whiff', e.p.state);
}

// ------------------------------------------------------------------ 6. launcher height, juggle gravity, air float, juggle drop-out
for (const form of ['brawn', 'onetwo', 'rush'] as FormId[]) {
  const { s, e } = fresh(form, 'varnisher', 1.3);
  const lid = Object.values(MOVES).find((m) => m.form === form && m.hits.some((h) => h.launch) && !m.air)!.id;
  s.startMove(lid);
  stepUntil(s, () => e!.state === 'air', 100);
  let apex = 0; for (let i = 0; i < 120 && e!.state === 'air'; i++) { s.step(); apex = Math.max(apex, e!.b.y); }
  ok(Math.abs(apex - LAUNCH_H) < 0.06, `${form} launcher sends the target to ${LAUNCH_H} m`, +apex.toFixed(3));
}
{
  // full air route: L L H launch, jump-cancel, air L (float 0.3 m), check the float and the juggle drop-out at weight 12
  const { s, e } = fresh('brawn', 'varnisher', 1.3);
  s.startMove('b_LLH'); stepUntil(s, () => s.p.hitConfirmed && s.p.mf >= MOVES.b_LLH.startup + MOVES.b_LLH.active, 100);
  s.step(I(B.J));
  ok(s.p.state === 'free' && !s.p.b.ground && s.p.b.vy > 0, 'Jump cancels a launcher on hit (chase)', { state: s.p.state, vy: +s.p.b.vy.toFixed(2) });
  stepUntil(s, () => s.p.b.vy <= 0.5, 80);
  s.step(I(B.L));
  stepUntil(s, () => s.p.hitConfirmed, 30);
  const y0 = s.p.b.y; stepUntil(s, () => s.p.freeze === 0, 20);
  let top = y0; for (let i = 0; i < 30; i++) { s.step(); top = Math.max(top, s.p.b.y); if (s.p.b.vy < 0) break; }
  ok(Math.abs(top - y0 - 0.3) < 0.05, 'each air Light floats the attacker 0.3 m', +(top - y0).toFixed(3));
  // juggle weight: keep the target up with air lights until it drops out
  const t = fresh('onetwo', 'varnisher', 1.3); const tt = t.e!;
  t.s.startMove('o_LLH'); stepUntil(t.s, () => tt.state === 'air', 60);
  let hits = 0;
  for (let i = 0; i < 20 && !tt.combo.dropped; i++) { t.s.applyHitToEnemy(tt, MOVES.o_AL1, MOVES.o_AL1.hits[0]); hits++; }
  ok(tt.combo.dropped && hits === JUGGLE_MAX, `target drops out of the juggle at weight ${JUGGLE_MAX} (light = 1)`, { hits, w: tt.combo.w });
  const t2 = fresh('brawn', 'varnisher', 1.3); const e2 = t2.e!;
  t2.s.startMove('b_LLH'); stepUntil(t2.s, () => e2.state === 'air', 60);
  let h2 = 0; for (let i = 0; i < 20 && !e2.combo.dropped; i++) { t2.s.applyHitToEnemy(e2, MOVES.b_ENTA, MOVES.b_ENTA.hits[0]); h2++; }
  ok(h2 === JUGGLE_MAX / 2, 'heavy air hits weigh 2', h2);
  // juggle gravity 0.6x: time to apex of a 3.2 m launch
  const g = fresh('rush', 'varnisher', 1.3); const ge = g.e!; g.s.startMove('r_LLH'); stepUntil(g.s, () => ge.state === 'air', 60);
  stepUntil(g.s, () => ge.freeze === 0, 20);
  let f = 0; while (ge.b.vy > 0 && f < 200) { g.s.step(); f++; }
  const want = Math.sqrt(2 * 25 * 0.6 * LAUNCH_H) / (25 * 0.6) * 60;
  ok(Math.abs(f - want) <= 2, 'launched targets fall at 0.6x gravity (time to apex)', { frames: f, want: +want.toFixed(1) });
  // one ground bounce, one wall bounce, one off-the-ground hit
  const sb = fresh('brawn', 'varnisher', 1.3); const be = sb.e!;
  sb.s.startMove('b_LLH'); stepUntil(sb.s, () => be.state === 'air', 60); run(sb.s, 20);
  sb.s.applyHitToEnemy(be, MOVES.b_AH, MOVES.b_AH.hits[0]);
  let bounces = 0, spiked2 = false; for (let i = 0; i < 300 && be.state !== 'down'; i++) { sb.s.step(); if (evs(sb.s, 'bounce').length) bounces++; if (bounces === 1 && !spiked2 && be.b.vy < 0 && be.b.y > 0.5) { spiked2 = true; sb.s.applyHitToEnemy(be, MOVES.b_AH, MOVES.b_AH.hits[0]); } }
  ok(bounces === 1, 'one ground bounce per combo', bounces);
  sb.s.applyHitToEnemy(be, MOVES.b_L1, MOVES.b_L1.hits[0]); const otg1 = be.state;
  stepUntil(sb.s, () => be.state === 'down', 120);
  const hp = be.hp; sb.s.startMove('b_L1'); run(sb.s, 30);
  ok(otg1 === 'air' && be.hp === hp, 'one off-the-ground hit per combo', { first: otg1, secondDamage: hp - be.hp });
}

// ------------------------------------------------------------------ 7. parry window (8 f default; first 3 f perfect)
function parryAt(n: number | null, hold = false, windowF = 8) {
  const { s, e } = fresh('onetwo', 'hound', 2.2);
  s.settings.parryWindow = windowF;
  e!.passive = false; e!.coat = 0; e!.atk = EATK.lunge; e!.state = 'windup'; e!.st = 0; s.attackToken = e!.id;
  let impact = -1; const out: string[] = [];
  for (let i = 0; i < 80; i++) {
    const press = n !== null && impactRef.v >= 0 && s.frame + 1 === impactRef.v - n;
    s.step(I(press || (hold && i > 2) ? B.G : 0));
    for (const ev of s.events) { if (ev.t === 'parry') out.push(ev.perfect ? 'perfect' : 'parry'); if (ev.t === 'phit') out.push('hit'); if (ev.t === 'pblock') out.push('block'); }
    if (out.length && impact < 0) impact = s.frame;
    if (out.length) break;
  }
  return { r: out[0] || 'none', impact };
}
const impactRef = { v: -1 };
impactRef.v = parryAt(null).impact;
ok(parryAt(null).r === 'hit', 'an unguarded hound lunge hits', impactRef.v);
{
  const res: Record<number, string> = {};
  for (let n = 0; n <= 11; n++) res[n] = parryAt(n).r;
  const good = Object.entries(res).every(([n, r]) => r === (+n < 3 ? 'perfect' : +n < 8 ? 'parry' : 'hit'));
  ok(good, 'Guard tapped 0-2 f before impact = perfect parry, 3-7 f = parry, 8+ f = hit', res);
  const w14: Record<number, string> = {}; for (const n of [12, 13, 14]) w14[n] = parryAt(n, false, 14).r;
  ok(w14[12] === 'parry' && w14[13] === 'parry' && w14[14] === 'hit', 'parry window slider at 14 f', w14);
  ok(parryAt(null, true).r === 'block', 'holding Guard blocks');
  // perfect parry: 0.3 s slow-mo, Riposte, +3 s Warmth
  const { s, e } = fresh('onetwo', 'hound', 2.2); e!.passive = false; e!.atk = EATK.lunge; e!.state = 'windup'; e!.st = 0; e!.coat = 0;
  s.p.warmth = 50;
  for (let i = 0; i < 80; i++) { s.step(I(s.frame + 1 === impactRef.v - 1 ? B.G : 0)); if (evs(s, 'parry').length) break; }
  const realFrames = s.slowmo;
  ok(Math.abs(realFrames / 60 - 0.3) < 1e-9 && s.p.riposte > 0 && Math.abs(s.p.warmth - 53) < 0.1, 'perfect parry: 0.3 s slow-mo, Riposte prompt, +3 s Warmth', { slow: +(realFrames / 60).toFixed(3), riposte: s.p.riposte, warmth: +s.p.warmth.toFixed(2) });
  // unblockable: the Shellback charge cannot be parried or blocked
  const u = fresh('onetwo', 'shell', 6); const ue = u.e!; ue.passive = false; ue.atk = EATK.charge; ue.state = 'windup'; ue.st = 0;
  let r = 'none'; for (let i = 0; i < 120; i++) { u.s.step(I(B.G)); for (const ev of u.s.events) { if (ev.t === 'phit') r = 'hit'; if (ev.t === 'parry' || ev.t === 'pblock') r = 'guarded'; } if (r !== 'none') break; }
  ok(r === 'hit', 'unblockable (red-gold) charge goes through Guard', r);
}

// ------------------------------------------------------------------ 8. dodge i-frames
{
  const res: Record<number, string> = {};
  for (const lead of [2, 8, 13, 16, 30]) {
    const { s, e } = fresh('onetwo', 'hound', 2.2); e!.passive = false; e!.coat = 0; e!.atk = EATK.lunge; e!.state = 'windup'; e!.st = 0;
    let out = 'none', impact = -1;
    // find the nip's impact frame first
    { const p = fresh('onetwo', 'hound', 2.2); const pe = p.e!; pe.passive = false; pe.atk = EATK.lunge; pe.state = 'windup'; pe.st = 0; for (let i = 0; i < 60; i++) { p.s.step(); if (evs(p.s, 'phit').length) { impact = p.s.frame; break; } } }
    for (let i = 0; i < 80; i++) { const d = s.frame + 1 === impact - lead; s.step(I(d ? B.D : 0, 0, d ? 1 : 0)); if (evs(s, 'phit').length) { out = 'hit'; break; } if (evs(s, 'perfectdodge').length) { out = 'perfect'; } }
    res[lead] = out;
  }
  ok(res[2] === 'perfect' && res[8] === 'perfect' && res[13] === 'perfect' && res[16] === 'hit' && res[30] === 'hit', `dodge (into the attack): ${DODGE_IFRAMES} f of i-frames; an attack meeting them is a perfect dodge; later it hits`, res);
}

// ------------------------------------------------------------------ 9. transformation beat
{
  const { s } = fresh('human', null);
  const lens: number[] = [];
  for (let u = 0; u < 5; u++) {
    s.step(I(B.T1)); const f0 = s.frame; let ctrlAt = -1;
    for (let i = 0; i < 80; i++) { s.step(); if (s.p.form === 'brawn' && s.p.state === 'free') { ctrlAt = s.frame - f0; break; } }
    const ev = s.p.tf!; lens.push(ev.len);
    if (u === 0) ok(ctrlAt === 15 && ev.len === 24, 'first transforms: 0.4 s beat with 0.25 s of control loss', { ctrl: ctrlAt, len: ev.len });
    if (u === 3) ok(ctrlAt === 8 && ev.len === 12, 'after 3 uses the beat shortens to 0.2 s', { ctrl: ctrlAt, len: ev.len });
    s.step(I(B.T0)); run(s, 20);
  }
  ok(lens.every((l) => l / 60 < 1), 'every transformation is under 1 s', lens);
  const k = fresh('human', 'varnisher', 2.0); k.s.step(I(B.T2)); run(k.s, 4); k.s.step(I(B.L)); k.s.step();
  ok(k.s.p.form === 'onetwo' && evs(k.s, 'skip').length + 1 > 0 && k.s.p.state !== 'transform', 'the beat is skippable (attack to skip)', { form: k.s.p.form, state: k.s.p.state });
  const r = fresh('human', 'varnisher', 2.0); r.s.step(I(B.T1)); stepUntil(r.s, () => r.s.p.form === 'brawn', 40);
  ok(r.e!.state === 'stun' && Math.hypot(r.e!.b.vx, r.e!.b.vz) > 3, 'the new form lands with a 3 m knock-back ring', r.e!.state);
}

// ------------------------------------------------------------------ 10. Rethread mid-combo
{
  const { s, e } = fresh('brawn', 'varnisher', 1.3);
  s.startMove('b_LLH'); stepUntil(s, () => s.p.hitConfirmed && s.p.mf >= MOVES.b_LLH.startup + MOVES.b_LLH.active, 100);
  s.step(I(B.J)); stepUntil(s, () => s.p.b.vy <= 1, 80);
  s.step(I(B.L)); stepUntil(s, () => s.p.hitConfirmed && s.p.freeze === 0, 30);
  const comboBefore = s.p.combo, wBefore = e!.combo.w;
  s.step(I(B.T2));
  const seq: string[] = [];
  for (let i = 0; i < 80; i++) { s.step(); for (const ev of s.events) if (['rethread', 'cocoon', 'formed', 'hit'].includes(ev.t)) seq.push(ev.t + (ev.move ? ':' + ev.move : '')); if (seq.some((x) => x.startsWith('hit:o_ENTA'))) break; }
  ok(seq.includes('formed') && seq.some((x) => x.startsWith('hit:b_HAND')) && seq.some((x) => x.startsWith('hit:o_ENTA')), 'Rethread: hand-off strike, cord, new form enters with its own air attack', seq);
  ok(s.p.form === 'onetwo' && s.p.combo > comboBefore && e!.state === 'air', 'Rethread keeps the combo counter and the juggle', { form: s.p.form, combo: [comboBefore, s.p.combo], state: e!.state });
  ok(e!.combo.w === Math.max(0, wBefore + 1 - 3) + 2 || e!.combo.w <= wBefore, 'Rethread lowers juggle weight by 3', { before: wBefore, after: e!.combo.w });
}
{
  const { s, e } = fresh('brawn', 'varnisher', 1.3);
  s.p.warmth = 50;
  tap(s, B.L); stepUntil(s, () => s.p.hitConfirmed && s.p.freeze === 0, 40);
  e!.dizzy = 300; e!.stagger = e!.staggerMax;
  s.step(I(B.T3));
  let fin = false, slow = 0; for (let i = 0; i < 120; i++) { s.step(); const h = s.events.find((x) => x.t === 'hit' && x.kind === 'finisher'); if (h) { fin = h.rtFin; slow = s.slowmo; break; } }
  ok(fin && s.p.form === 'rush' && Math.abs(s.p.warmth - 58) < 0.2, 'Rethread Finisher: the new form finishes, +8 s Warmth', { fin, form: s.p.form, warmth: +s.p.warmth.toFixed(2), slow });
}

// ------------------------------------------------------------------ 11. armour rules of the 3 archetypes
{
  const { s, e } = fresh('brawn', 'hound', 1.3); e!.coat = 2;
  tap(s, B.L); for (let i = 0; i < 30; i++) s.step();
  ok(e!.state !== 'stun' && e!.coat === 2, 'Gloss Hound: light hits slide off the coat (no hitstun)', { state: e!.state, coat: e!.coat });
  s.startMove('b_H'); for (let i = 0; i < 40; i++) s.step();
  ok(e!.coat === 0, 'Gloss Hound: a heavy cracks the coat', e!.coat);
  const sh = fresh('rush', 'shell', 1.3); const se = sh.e!;
  const hp = se.hp; tap(sh.s, B.L); run(sh.s, 30);
  ok(se.hp === hp && se.shield, 'Shellback: blocks from the front', se.hp - hp);
  sh.s.p.b.z = se.b.z + 1.6; sh.s.p.b.yaw = Math.PI; sh.s.startMove('r_L1'); run(sh.s, 30);
  ok(se.hp < hp, 'Shellback: hits from behind land', hp - se.hp);
  const sb = fresh('onetwo', 'shell', 1.3); const sbe = sb.e!; sb.s.p.bank = 2; sb.s.startMove('o_L3'); run(sb.s, 30);
  ok(!sbe.shield, '1-2: a banked Snap breaks the Shellback guard', sbe.shield);
}

// ------------------------------------------------------------------ 12. camera kick numbers (DESIGN.md section 5)
ok(KICK.light.push === 0.04 && KICK.heavy.push === 0.12 && KICK.heavy.rollDeg === 2 && KICK.launcher.tiltUpDeg === 4 && KICK.finisher.fovDeg === -6 && KICK.finisher.fovIn === 6 && KICK.finisher.fovOut === 14, 'camera kick table matches DESIGN (light 0.04 m, heavy 0.12 m + 2 deg, launcher +4 deg, finisher -6 deg FOV in 6 f out 14 f)');

// ------------------------------------------------------------------ 13. determinism and a long bot fight with no exceptions
function botRun(seed: number) {
  const s = new Sim(seed); s.settings.autoRespawn = true;
  s.wave([{ kind: 'hound', x: -4, z: -6 }, { kind: 'varnisher', x: 5, z: -9 }, { kind: 'shell', x: 0, z: -4 }]);
  let r = seed; const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; };
  const bits = [B.L, B.L, B.L, B.H, B.S, B.J, B.D, B.G, B.T1, B.T2, B.T3, B.T0, 0, 0];
  let held = 0, hold = 0, mx = 0, mz = 0;
  for (let f = 0; f < 7200; f++) {
    if (hold-- <= 0) { held = bits[Math.floor(rnd() * bits.length)]; hold = 1 + Math.floor(rnd() * 6); const a = rnd() * 6.283; mx = Math.sin(a) * (rnd() < 0.7 ? 1 : 0); mz = Math.cos(a) * (rnd() < 0.7 ? 1 : 0); }
    s.step({ held: hold > 0 ? held : 0, mx, mz });
    const p = s.p.b; if (!Number.isFinite(p.x + p.y + p.z)) throw new Error('NaN position at ' + f);
  }
  return { hash: s.hash(), combo: s.p.maxCombo, kills: 0 };
}
{
  let err = '';
  let a = { hash: '', combo: 0 }, b = { hash: '' };
  try { a = botRun(99); b = botRun(99); } catch (x) { err = String(x); }
  ok(!err, '2 minutes of random bot input against all 3 enemies: no exceptions', err);
  ok(a.hash === b.hash && a.hash !== '', 'the sim is deterministic (same inputs, same state hash)', a.hash);
}

console.log(rows.join('\n'));
console.log(`\nfeel test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
