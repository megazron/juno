// An autopilot that plays the story levels through the same input path as a player (for the end-to-end test and the
// GPU recordings). It reads the runner's current beat and the sim to decide what to press. It turns the body to face
// its target directly (like the showcase demos), so it aims better than a thumb would; everything else is buttons.
import { B, NO_INPUT, FORM_KEY } from './sim/sim.ts';
import type { InputFrame, Enemy } from './sim/sim.ts';
import type { FormId } from './sim/moves.ts';
import { BOSSES } from './sim/campaign.ts';
import type { Runner } from './sim/campaign.ts';

const KEY: Partial<Record<FormId, number>> = Object.fromEntries(FORM_KEY.map(([b, f]) => [f, b]));

export function campaignBot(r: Runner, o: { skipCuts?: boolean } = {}) {
  let q: { bit: number; f: number }[] = [];
  const ridden = new Map<number, number>(); let lastMist = -999, lastSuper = -999;
  let tick = 0, lastPower = -999, lastForm = -999, holdBit = 0, holdF = 0, keep = false;
  const s = r.sim;
  const press = (bit: number, f = 10) => { if (q.length < 3) q.push({ bit, f }); };
  const faceTo = (x: number, z: number) => { s.p.b.yaw = Math.atan2(x - s.p.b.x, z - s.p.b.z); };
  const dirTo = (x: number, z: number) => { const dx = x - s.p.b.x, dz = z - s.p.b.z, l = Math.hypot(dx, dz) || 1; return { mx: dx / l, mz: dz / l, d: l }; };
  const free = () => s.p.state === 'free' || s.p.state === 'guard';
  const want = (f: FormId) => {
    if (s.p.form === f || !free() || tick - lastForm < 50) return false;
    if (f !== 'human' && !s.canTransformTo(f)) return false;
    const k = KEY[f]; if (!k) return false; lastForm = tick; press(k, 4); return true;
  };
  const nearest = (statues: boolean): Enemy | null => {
    let best: Enemy | null = null, bd = 1e9;
    for (const e of s.enemies) { if (e.state === 'dead' || (e.kind === 'statue') !== statues) continue; const d = Math.hypot(e.b.x - s.p.b.x, e.b.z - s.p.b.z); if (d < bd) { bd = d; best = e; } }
    return best;
  };
  function fight(e: Enemy, style: 'any' | 'counter' | 'steam' | 'walls' | 'pull' | 'mott'): InputFrame {
    const p = s.p, { mx, mz, d } = dirTo(e.b.x, e.b.z);
    const reach = e.b.r + p.b.r + (style === 'steam' ? 5 : style === 'walls' ? 4.5 : style === 'mott' ? (e.kind === 'kite' ? 8 : 2.6) : 1.3); // (a Kite Drone circles 6.5 m out: it is shot from where PINTSIZE stands)
    // PINTSIZE on board a foe (Ride Along): steer it into the nearest other foe; a machine is seized from inside (hold V)
    if (style === 'mott' && p.pw.ride >= 0) {
      const host = s.enemyById(p.pw.ride);
      if (host && (host.kind === 'shell' || host.kind === 'kite')) return { held: B.P4, mx: 0, mz: 0 };
      let o: Enemy | null = null, od = 1e9; for (const x of s.enemies) { if (x.state === 'dead' || x.kind === 'statue' || x.id === p.pw.ride) continue; const q2 = Math.hypot(x.b.x - p.b.x, x.b.z - p.b.z); if (q2 < od) { od = q2; o = x; } }
      if (o) { const t = dirTo(o.b.x, o.b.z); return { held: 0, mx: t.mx, mz: t.mz }; }
      return NO_INPUT;
    }
    // dodge a close windup (not in a counter trial: there the stance takes the hit)
    if (e.state === 'windup' && d < 3.5 && style !== 'counter' && e.atk && e.atk.windup - e.st < 8 && free() && tick % 3 === 0) { press(B.D, 2); return { held: 0, mx: -mx, mz: -mz }; }
    // an unblockable (a boss's slam, a charge, a pounce) is never taken in a stance: dodge out of it
    if (e.state === 'windup' && e.atk?.unblockable && d < (e.atk.radius + e.atk.reach + 2.5) && e.atk.windup - e.st < 10 && e.atk.windup - e.st > 2 && free()) { press(B.D, 2); return { held: 0, mx: -mz, mz: mx }; }
    // (a flooded pit between them: go round by a side lane, do not dodge into the water)
    if (d > reach) { if (s.water.some((w) => segHits(p.b.x, p.b.z, e.b.x, e.b.z, w.x0 - 0.6, w.x1 + 0.6, w.z0 - 0.6, w.z1 + 0.6))) return path(e.b.x, e.b.z); return { held: d > 7 ? B.D : 0, mx, mz }; }
    faceTo(e.b.x, e.b.z);
    if (!free() && q.length === 0) return { held: 0, mx: 0, mz: 0 };
    if (q.length) return { held: 0, mx: 0, mz: 0 };
    if (e.kind === 'shell' && e.shield && style === 'any') { if (p.form === 'onetwo') style = 'counter'; else if (p.form === 'brawn') { if (tick - lastPower > 100 && p.spark >= 1) { lastPower = tick; press(B.P4, 34); press(B.H, 40); } else { const { mx: ax, mz: az } = dirTo(e.b.x - Math.sin(e.b.yaw) * 3, e.b.z - Math.cos(e.b.yaw) * 3); return { held: 0, mx: ax, mz: az }; } return NO_INPUT; } }
    // Counter Stance: only for a hit the stance can take (never a slam), entered late in the wind-up so the 50 f stance covers
    // the impact, and only with the Spark to pay for it; without Spark it jabs (and parries, see defend) to earn some
    if (style === 'counter') {
      const rem = e.atk ? e.atk.windup - e.st : 99;
      if (e.state === 'windup' && e.atk && !e.atk.unblockable && !e.atk.proj && d < reach + 0.8 + e.atk.dash && rem <= 26 && (p.spark >= 1 || s.settings.infiniteSpark) && p.pw.cd[0] <= 0) { holdBit = B.S; holdF = rem + 10; keep = true; return { held: B.S, mx: 0, mz: 0 }; } // the stance lasts while the button is held
      if (e.state !== 'windup' && tick % 90 < 30) press(B.L, 11);
      return NO_INPUT;
    }
    // the Mott's way: wait at the edge of its reach, and put the lance in when it commits (winding up, with time to spare
    // before the hit), reels or is stuck; a parry answers by itself (Too Small). A Shellback is ridden instead
    if (style === 'mott') {
      const rem = e.atk ? e.atk.windup - e.st : 0;
      const open = e.state === 'windup' ? rem > 13 : e.state === 'stun' || e.state === 'stuck' || e.state === 'broken' || e.dizzy > 0;
      const lesson = r.beat?.k === 'trial';
      // a Shellback is ridden (then it lies seized: every lance into it is a weak-point hit), not twice in ten seconds
      if (e.kind === 'shell' && e.state !== 'broken' && tick - (ridden.get(e.id) ?? -999) > 600 && p.pw.cd[3] <= 0 && !lesson && d < 4.5 && free() && !open) { ridden.set(e.id, tick); press(B.P4, 6); return NO_INPUT; }
      if (open && free() && tick - lastPower > 26) { lastPower = tick; press(B.S, 14); return NO_INPUT; }
      // hurt: a Mist Screen to break off (inside it they lose track of PINTSIZE)
      if (!lesson && p.hp < 45 && d < 4 && p.pw.cd[2] <= 0 && p.pw.orb >= 2 && p.pw.hidden <= 0 && free() && tick - lastMist > 420) { lastMist = tick; press(B.P3, 22); return NO_INPUT; }
      // dry: Harvest (hold) when nothing is about to hit
      if (!lesson && p.pw.orb < 1 && e.state !== 'windup' && d > 2.2 && free()) { holdBit = B.P2; holdF = 50; keep = true; return { held: B.P2, mx: 0, mz: 0 }; }
      if (!lesson && p.spark >= p.sparkMax && tick - lastSuper > 300) { lastSuper = tick; press(B.SUP, 40); return NO_INPUT; }
      // a shield it cannot shoot through: a Mist Decoy (back + C). The Shellback walks to the puff and swings at it: that wind-up is the opening
      const shielded = e.kind === 'shell' && e.shield && e.state !== 'broken';
      if (!lesson && shielded && !s.zones.some((z) => z.kind === 'decoy') && p.pw.cd[2] <= 0 && p.pw.orb >= 1 && free() && !(lastHeld & B.P3)) return { held: B.P3, mx: -Math.sin(p.b.yaw), mz: -Math.cos(p.b.yaw) };
      // between openings: the hip shot (no orb charge) keeps the pressure on and builds Spark
      if (!lesson && !shielded && e.state !== 'windup' && free() && tick - lastPower > 34) { lastPower = tick; press(B.H, 26); return NO_INPUT; }
      if (d < reach - 1.2) return { held: 0, mx: -mx, mz: -mz };
      return NO_INPUT;
    }
    if (style === 'steam') { if (tick - lastPower > 50) { lastPower = tick; press(B.S, 16); } return NO_INPUT; }
    if (style === 'walls') { if (tick - lastPower > 130) { lastPower = tick; press(B.S, 30); } return NO_INPUT; }
    if (style === 'pull') { if (tick - lastPower > 40) { lastPower = tick; press(B.S, 20); } return { held: 0, mx: -mx, mz: -mz }; }
    // a string with a power in it now and then
    if (tick - lastPower > 200 && p.spark >= 1) {
      lastPower = tick;
      const pw = p.form === 'brawn' ? (e.kind === 'shell' && e.shield ? B.P4 : tick % 2 ? B.S : B.P4) : p.form === 'onetwo' ? (e.kind === 'shell' && e.shield ? B.S : B.P2) : p.form === 'uturn' ? B.S : B.S;
      press(pw, 30); return NO_INPUT;
    }
    if (p.spark >= p.sparkMax && tick % 60 === 0) { press(B.SUP, 40); return NO_INPUT; }
    press(B.L, 11); press(B.L, 11); press(B.H, 22);
    return NO_INPUT;
  }
  /** (region-1 polish) the bot defends like a player who knows the game: it parries what can be parried (Guard tapped just
   *  before the hit lands, globs and rivets too) and side-steps what cannot (slams, charges, pounces). This runs before its
   *  queued string, so a combo in progress is dropped for the defence. Not in a Counter Stance lesson: there the stance takes the hit. */
  let lastGuard = -999, lastDodge = -999, lastHeld = 0;
  function defend(): InputFrame | null {
    const p = s.p, b = r.beat; if (p.ko > 0 || !b) return null;
    // in a Counter Stance lesson the stance takes the hit, unless there is no Spark to pay for one: then a parry earns it
    const stanceOk = p.form === 'onetwo' && p.spark >= 1 && p.pw.cd[0] <= 0;
    const lesson = (b.k === 'trial' && b.id === 'ixa') || (b.k === 'boss' && r.boss?.boss === 'brack' && r.boss.shield && p.form === 'onetwo');
    if (p.state === 'move' && p.move?.bank) return null;
    const canAct = p.state === 'free' || p.state === 'guard';
    const tap = (bit: number, mx = 0, mz = 0): InputFrame => { q = []; holdF = 0; if (lastHeld & bit) return { held: 0, mx, mz }; if (bit === B.G) lastGuard = tick; else lastDodge = tick; return { held: bit, mx, mz }; };
    for (const g of s.projs) {
      if (g.reflected) continue;
      const dx = p.b.x - g.x, dz = p.b.z - g.z, d = Math.hypot(dx, dz) || 1, v = Math.hypot(g.vx, g.vz) || 1;
      if ((dx * g.vx + dz * g.vz) / (d * v) > 0.8 && d < v * (4 / 60) + p.b.r + 0.5 && canAct && tick - lastGuard > 10) return tap(B.G);
    }
    for (const e of s.enemies) {
      if (e.state !== 'windup' || !e.atk || e.atk.proj || e.atk.fan) continue;
      const a = e.atk, rem = a.windup - e.st, dx = e.b.x - p.b.x, dz = e.b.z - p.b.z, d = Math.hypot(dx, dz) || 1;
      if (d > a.reach + a.radius + a.dash + e.b.r + p.b.r + 0.8) continue;
      if (a.unblockable || a.leap) { if (rem <= 9 && rem > 1 && tick - lastDodge > 24 && (canAct || p.state === 'move')) return tap(B.D, -dz / d, dx / d); }
      else if (lesson && stanceOk) continue;
      else if (rem <= 2 && canAct && tick - lastGuard > 10) return tap(B.G);
      // it sees the swing coming: no new string in the last 12 f (a player stops mashing), a dodge out of a recovery
      else if (rem <= 12 && canAct && q.length && q[0].bit !== B.S) { q = []; return { held: 0, mx: 0, mz: 0 }; }
      else if (rem <= 12 && rem > 2 && canAct) return { held: 0, mx: 0, mz: 0 };
      else if (rem <= 5 && p.state === 'move' && tick - lastDodge > 24) return tap(B.D, -dz / d, dx / d);
    }
    return null;
  }
  const brain = (): InputFrame => {
    tick++;
    if (r.done) return NO_INPUT;
    if (r.cut) { if (o.skipCuts && r.shotF === 2) r.skipCut(); return NO_INPUT; }
    const df = defend(); if (df) return df;
    // run the queued taps: hold each bit 1 frame, then wait out its frames
    if (holdF > 0) { holdF--; return { held: keep ? holdBit : 0, mx: 0, mz: 0 }; }
    if (q.length) { const t = q.shift()!; holdBit = t.bit; holdF = t.f - 1; keep = false; return { held: holdBit, mx: 0, mz: 0 }; }
    const b = r.beat; if (!b) return NO_INPUT;
    const p = s.p;
    if (p.ko > 0) return NO_INPUT;
    switch (b.k) {
      case 'form': want(b.form); return NO_INPUT;
      case 'wave': case 'free': {
        if (b.k === 'wave' && b.all === false) { const e = nearest(false); if (e) { const { mx, mz } = dirTo(e.b.x, e.b.z); if (e.state === 'windup' && free() && tick % 2 === 0) press(B.D, 2); return { held: 0, mx: -mx, mz: -mz }; } return NO_INPUT; }
        // (the Mott's trial) where PINTSIZE is allowed the fight is PINTSIZE's
        const mott = !!s.allowed?.has('pintsize');
        if (mott && p.form !== 'pintsize' && p.pw.ride < 0) { want('pintsize'); }
        else if (p.form === 'human' && s.allowed?.has('brawn')) want('brawn');
        const foe = nearest(false), st = nearest(true);
        const e = b.k === 'free' && st && !foe ? st : foe ?? (b.k === 'free' ? st : null);
        return e ? fight(e, mott && p.form === 'pintsize' ? 'mott' : 'any') : NO_INPUT;
      }
      case 'trial': {
        if (p.form !== b.form) { want(b.form); return NO_INPUT; }
        if (b.id === 'hakka') { faceTo(p.b.x + (tick % 400 < 200 ? 1 : -1), p.b.z - 1); if (free() && tick - lastPower > 140) { lastPower = tick; press(B.S, 40); } return NO_INPUT; }
        const e = nearest(false); if (!e) return NO_INPUT;
        return fight(e, b.id === 'ixa' ? 'counter' : b.id === 'oreth' ? 'steam' : b.id === 'pim' ? 'mott' : 'any');
      }
      case 'boss': {
        const d = BOSSES[r.boss!.boss!], ph = d.phases[r.bossPhase];
        const f = d.id === 'brack' ? (r.boss!.shield ? 'onetwo' : 'brawn') : ph.forms.find((x) => x === 'human' || s.allowed!.has(x));
        // THE CREW: BRAWNSTONE clears the two Shellbacks first (Gate Charge breaks their guard), then 1-2 goes back to countering him
        if (d.id === 'brack') {
          const adds = s.enemies.filter((x) => x !== r.boss && x.state !== 'dead' && x.kind !== 'statue');
          if (adds.length) {
            if (p.form !== 'brawn' && want('brawn')) return NO_INPUT;
            adds.sort((x, y) => Math.hypot(x.b.x - p.b.x, x.b.z - p.b.z) - Math.hypot(y.b.x - p.b.x, y.b.z - p.b.z));
            return fight(adds[0], 'any');
          }
        }
        if (f && p.form !== f && !(d.id === 'alpha' && r.bossPhase === 1)) { if (want(f)) return NO_INPUT; }
        return fight(r.boss!, d.id === 'alpha' && r.bossPhase === 1 ? 'pull' : d.id === 'brack' && r.boss!.shield ? 'counter' : 'any');
      }
      case 'puzzle': {
        const open = b.props.filter((x) => !s.props.some((q2) => q2.kind === x && q2.on));
        // (the Mott's trial) the trough before the plate: PINTSIZE is already inside the store, BRAWNSTONE would not get out of it
        const k = open.includes('trough') ? 'trough' : open[0];
        const pr = s.props.find((q2) => q2.kind === k)!;
        // the store (the walls round the trough) has one door: in and out go through the point in front of it
        const door = s.props.find((q2) => q2.kind === 'keyhole'), inStore = (x: number, z: number) => !!door && Math.abs(x - door.x) < 3.7 && z < door.z - 0.4 && z > door.z - 6;
        // (lined up with the door, it walks THROUGH the keyhole to a point beyond it: aiming at the near side left it pacing in front of the door for good with the game's own seed)
        const via = (x: number, z: number): InputFrame => { if (door && inStore(p.b.x, p.b.z) !== inStore(x, z)) { const side = inStore(p.b.x, p.b.z) ? 1 : -1; if (Math.abs(p.b.x - door.x) > 0.25) return { held: 0, ...pick(dirTo(door.x, p.b.z)) }; return { held: B.D, ...pick(dirTo(door.x, door.z + side * 1.6)) }; } return { held: B.D, ...pick(dirTo(x, z)) }; };
        if (k === 'keyhole') { if (p.form !== 'pintsize') { want('pintsize'); return NO_INPUT; } const { d } = dirTo(pr.x, pr.z + 1.0); if (Math.abs(p.b.x - pr.x) > 0.2 || p.b.z > pr.z + 1.3 || p.b.z < pr.z) { if (d > 0.25) return { held: B.D, ...pick(dirTo(pr.x, pr.z + 1.0)) }; } return { held: 0, ...pick(dirTo(pr.x, pr.z - 0.3)) }; }
        if (k === 'trough') {
          if (p.form !== 'pintsize') { want('pintsize'); return NO_INPUT; }
          const { d } = dirTo(pr.x, pr.z + 1.2); if (d > 0.5) return via(pr.x, pr.z + 1.2);
          faceTo(pr.x, pr.z); if (!free()) return NO_INPUT;
          if (p.pw.orb > 0) { if (tick - lastPower > 50) { lastPower = tick; press(B.P2, 40); } return NO_INPUT; }
          holdBit = B.P2; holdF = 190; keep = true; return { held: B.P2, mx: 0, mz: 0 }; // Harvest: the orb is dry
        }
        if (k === 'plate' && door && (inStore(p.b.x, p.b.z) || (p.form === 'pintsize' && Math.hypot(pr.x - p.b.x, pr.z - p.b.z) > 2.5))) { if (p.form !== 'pintsize') { want('pintsize'); return NO_INPUT; } return via(pr.x, pr.z); }
        // (puzzles) the rotten hatch: Juno strings the winch lever from the near side (BRAWNSTONE would go through the hatch)
        if (k === 'lever') { if (want('human')) return NO_INPUT; const { mx, mz, d } = dirTo(pr.x - 1.5, pr.z + 7); if (d > 0.6) return { held: B.D, mx, mz }; faceTo(pr.x, pr.z); if (free() && tick - lastPower > 60) { lastPower = tick; press(B.S, 30); } return NO_INPUT; }
        if (k === 'gate') { if (want('brawn')) return NO_INPUT; const { mx, mz, d } = dirTo(pr.x, pr.z + 4); if (d > 0.6) return { held: B.D, mx, mz }; faceTo(pr.x, pr.z); if (free() && tick - lastPower > 90) { lastPower = tick; press(B.P4, 40); } return NO_INPUT; }
        if (k === 'gong') { if (want('onetwo')) return NO_INPUT; const { d } = dirTo(pr.x, pr.z + 14.5); if (d > 0.8) return path(pr.x, pr.z + 14.5); faceTo(pr.x, pr.z); if (free() && tick - lastPower > 40) { lastPower = tick; press(B.P2, 20); } return NO_INPUT; }
        if (k === 'valve') { if (want('uturn')) return NO_INPUT; if (p.pw.ammo !== 'steam' && free() && tick % 20 === 0) { press(B.P4, 8); return NO_INPUT; } const { mx, mz, d } = dirTo(pr.x + 5, pr.z); if (d > 0.6) return { held: B.D, mx, mz }; faceTo(pr.x, pr.z); if (free() && tick - lastPower > 60) { lastPower = tick; press(B.S, 20); } return NO_INPUT; }
        if (k === 'plate') { if (want('brawn')) return NO_INPUT; const { mx, mz, d } = dirTo(pr.x, pr.z); if (d > 0.5) return path(pr.x, pr.z); if (free()) { holdBit = B.P3; holdF = 80; keep = true; return { held: B.P3, mx: 0, mz: 0 }; } return NO_INPUT; }
        return NO_INPUT;
      }
      case 'reach': {
        // (puzzles) the kiln shutter: BRAWNSTONE holds the plate, Rethread to 1-2 and sprint under it before it drops
        const sh = s.boxes.find((x) => x.name === 'shutter');
        if (sh) {
          const pl = s.props.find((q) => q.kind === 'plate')!;
          if (sh.bottom === undefined) { if (p.form !== 'brawn') { want('brawn'); return NO_INPUT; } const { d } = dirTo(pl.x, pl.z); if (d > 0.5) return path(pl.x, pl.z); if (free()) { holdBit = B.P3; holdF = 70; keep = true; return { held: B.P3, mx: 0, mz: 0 }; } return NO_INPUT; }
          if (p.form === 'brawn') { want('onetwo'); return NO_INPUT; }
          if (p.b.z < 13.2 && Math.abs(p.b.x) > 0.6) return { held: B.D, ...pick(dirTo(0, 13.5)) };
          return { held: B.D, ...pick(dirTo(b.x, b.z)) };
        }
        return path(b.x, b.z);
      }
      case 'set': {
        if (b.id === 'bigwave') { if (p.form === 'brawn' && free()) { holdBit = B.P3; holdF = 60; keep = true; return { held: B.P3, mx: 0, mz: 0 }; } return NO_INPUT; }
        if (b.id === 'chimney') { if (r.chimF < 100) return NO_INPUT; if (p.b.z > 9.5) return { held: 0, ...pick(dirTo(0, 9)) }; return { held: B.D, ...pick(dirTo(0, -13)) }; }
        return NO_INPUT;
      }
    }
    return NO_INPUT;
  };
  return (): InputFrame => { const f = brain(); lastHeld = f.held; return f; };
  function pick(o: { mx: number; mz: number }) { return { mx: o.mx, mz: o.mz }; }
  /** walk round water and tall boxes: straight if clear, else via a side lane at x = +-15 */
  function path(x: number, z: number): InputFrame {
    const p = s.p.b;
    const blocked = s.water.some((w) => segHits(p.x, p.z, x, z, w.x0 - 0.6, w.x1 + 0.6, w.z0 - 0.6, w.z1 + 0.6));
    if (blocked) { const lane = (Math.abs(p.x - 15) < Math.abs(p.x + 15) ? 15 : -15); if (Math.abs(p.x - lane) > 0.8) return { held: B.D, ...pick(dirTo(lane, p.z)) }; return { held: B.D, ...pick(dirTo(lane, z)) }; }
    return { held: B.D, ...pick(dirTo(x, z)) };
  }
}
function segHits(ax: number, az: number, bx: number, bz: number, x0: number, x1: number, z0: number, z1: number) {
  for (let k = 0; k <= 20; k++) { const t = k / 20, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (x > x0 && x < x1 && z > z0 && z < z1) return true; }
  return false;
}
