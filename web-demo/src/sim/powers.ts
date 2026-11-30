// The powers: what each form's four special abilities, its super and its traversal actually do in the world (DESIGN.md
// section 4). The frame data lives in moves.ts like every other move; this file runs the effects on the frames the
// moves name: shots (thrown masonry, steam, bubbles, glue), ground zones (pools, webs, updrafts, a tornado), stone
// walls and ramps, tethers, enemy statuses (frozen, slowed, burning, glued, carried), flight, swinging, the water
// channel and the puzzle props of the yard. Deterministic like the rest of the sim: no Math.random, fixed 60 Hz.
import type { Sim, Enemy, Box, Body } from './sim.ts';
import { MOVES, STARTERS } from './moves.ts';
import type { Move, Hit, HitKind, StatusFx, FormId } from './moves.ts';

const DT = 1 / 60, G = 25;
const B_P4 = 16384; // sim.ts B.P4 (not imported: powers.ts only takes types from sim.ts)
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const launchV = (g: number, h: number) => { const a = g * DT / 2; return a + Math.sqrt(a * a + 2 * g * Math.max(0, h)); };

export type Ammo = 'steam' | 'foam' | 'tar';
export const AMMO: Ammo[] = ['steam', 'foam', 'tar'];
export type ShotKind = 'quake' | 'boulder' | 'bubble' | 'steam' | 'flask' | 'glue' | 'web' | 'lance' | 'drop';
export interface Shot {
  id: number; kind: ShotKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; r: number; life: number; age: number;
  dmg: number; stagger: number; hk: HitKind; push: number; fx?: StatusFx; ammo?: Ammo; pierce?: boolean; launch?: boolean; armor?: boolean;
  boom?: number; big?: boolean; hit: number[]; move: string; /** (Bank Shot) walls it may still bounce off */ bounce?: number; /** quake: the end raises a wall (or a ramp to this ledge) */ ramp?: Box | null;
}
export type ZoneKind = 'puddle' | 'web' | 'updraft' | 'tornado' | 'mist' | 'decoy';
export interface Zone { id: number; kind: ZoneKind; x: number; z: number; r: number; life: number; max: number; ammo?: Ammo; catches: number; vx: number; vz: number; seen: number[] }
export type TetherKind = 'yank' | 'tie' | 'wall' | 'hammock' | 'thread' | 'swing' | 'lever';
/** a line the view draws: from enemy a (or the player: -1) to enemy b, or to a fixed point (b = -2) */
export interface Tether { kind: TetherKind; a: number; b: number; x: number; y: number; z: number; t: number; max: number; yanked: boolean }
export type PropKind = 'gate' | 'plate' | 'valve' | 'vane' | 'lever' | 'gong' | 'beacon' | 'flag' | 'keyhole' | 'trough';
export interface Prop { id: number; kind: PropKind; x: number; y: number; z: number; on: boolean; t: number; hint: string; /** keyhole: where the crawl comes out */ tx?: number; tz?: number; /** trough: orb charges poured in (6 fill it) */ fill?: number }
/** the mutations the game plays (the Knots screen marks them IN GAME) */
export const BUILT_MUTS = ['Pin Point', 'Fog Sense', 'Morning Dew'];
export interface Anchor { x: number; y: number; z: number; land?: { x: number; y: number; z: number } }
export interface Water { x0: number; x1: number; z0: number; z1: number }
export interface Echo { e: number; f: number; dx: number; dz: number }
/** what a power has done to an enemy; timers in frames */
export interface EStatus { slow: number; burn: number; burnT: number; lock: number; lockFx: StatusFx | ''; carry: boolean; dropH: number; tie: number; float: number; wet: number }
export const status0 = (): EStatus => ({ slow: 0, burn: 0, burnT: 0, lock: 0, lockFx: '', carry: false, dropH: 0, tie: 0, float: 0, wet: 0 });

export interface PowerState {
  cd: number[]; ammo: Ammo; heat: number; vent: number; glass: boolean; hops: number; airHop: boolean; armourT: number;
  holdF: number; heatT: number; carry: number; carryT: number; counterQ: number; marks: number[]; fortressF: number;
  swing: { ax: number; ay: number; az: number; len: number; f: number; zip: boolean; land?: { x: number; y: number; z: number } } | null;
  cx: number; cz: number; ang: number; safe: { x: number; z: number }; flying: boolean; flyF: number;
  /** PINTSIZE: the orb's charges (0..6), the frames it has been harvesting, the foe it rides (-1 none), frames left hidden in its mist, the foe a Too Small counter is owed to */
  orb: number; harvT: number; ride: number; hidden: number; kT: number;
  /** PINTSIZE: frames P4 has been held on board (Deep Ride), the Morning Dew timer, the keyhole it is in (-1 none), frames a pinned weak point stays marked per foe id */
  deep: number; dewT: number; hole: number; pins: Record<number, number>;
}
export const power0 = (): PowerState => ({ cd: [0, 0, 0, 0], ammo: 'steam', heat: 0, vent: 0, glass: false, hops: 0, airHop: true, armourT: 0, holdF: 0, heatT: 0, carry: -1, carryT: 0, counterQ: 0, marks: [], fortressF: 0, swing: null, cx: 0, cz: 0, ang: 0, safe: { x: 0, z: 6 }, flying: false, flyF: 0, deep: 0, dewT: 0, hole: -1, pins: {}, orb: 3, harvT: 0, ride: -1, hidden: 0, kT: -1 });

/** which form answers which prop (shown when the player is near) */
const PROP_HINT: Record<PropKind, string> = {
  gate: 'RUBBLE GATE: BRAWNSTONE charges or throws masonry through it', plate: 'PRESSURE PLATE: needs the weight of a Fortress',
  valve: 'STEAM VALVE: U-TURN fires steam into it', vane: 'WIND VANE: AIRMAIL gusts it round', lever: 'LEVER: a glue line or the Spindle cord pulls it',
  gong: 'GONG: hit it from range (a bubble, a block, a blast)', keyhole: 'KEYHOLE: only PINTSIZE fits. Walk into it', trough: 'TROUGH: PINTSIZE pours its orb in (P2), six charges', beacon: 'GANTRY BEACON: get up there (fly, swing, grapple, or a stone ramp)', flag: 'RELAY FLAG: on top of the run wall (RUSH HOUR runs up it)',
};

// ------------------------------------------------------------------ the yard's power furniture
export function buildYard(sim: Sim) {
  const S = sim;
  S.boxes.push(
    { x0: -18, x1: -13.5, z0: -18, z1: -13.5, top: 4.2, name: 'gantry' },
    // the pocket in the east corner, closed by a rubble gate
    { x0: 12.6, x1: 13.2, z0: 8.4, z1: 18, top: 2.6, name: 'pocket wall' },
    { x0: 13.2, x1: 14.2, z0: 8.4, z1: 9.0, top: 2.6, name: 'pocket wall' },
    { x0: 17.0, x1: 18, z0: 8.4, z1: 9.0, top: 2.6, name: 'pocket wall' },
    { x0: 14.2, x1: 17.0, z0: 8.4, z1: 9.0, top: 2.6, name: 'rubble gate', kind: 'rubble', dyn: true },
  );
  S.water = [{ x0: -7, x1: 7, z0: 12.5, z1: 16 }];
  S.anchors = [
    { x: -14.4, y: 7.8, z: -14.4, land: { x: -15.4, y: 4.2, z: -15.4 } },
    { x: 9.4, y: 7.2, z: -5, land: { x: 9.4, y: 3.6, z: -5 } },
    { x: 12, y: 8, z: -12 }, { x: -12, y: 8, z: 4 }, { x: 0, y: 8.5, z: 14.2 }, { x: 6, y: 8, z: 4 }, { x: -6, y: 8, z: -8 },
  ];
  const P = (kind: PropKind, x: number, y: number, z: number) => S.props.push({ id: S.nextId++, kind, x, y, z, on: false, t: 0, hint: PROP_HINT[kind] });
  P('gate', 15.6, 1.3, 8.7); P('plate', 15.6, 0, 13.5); P('valve', -3, 1.0, 17.2); P('vane', 4, 3.0, 17.2); P('lever', 5, 1.6, -17.6); P('gong', -17.6, 2.0, 2.0);
  P('beacon', -15.6, 4.2, -15.6); P('flag', 9.4, 3.6, -8);
}
export function resetYard(sim: Sim) {
  for (const p of sim.props) { p.on = false; p.t = 0; }
  sim.boxes = sim.boxes.filter((b) => !b.life);
  if (!sim.boxes.some((b) => b.kind === 'rubble')) sim.boxes.push({ x0: 14.2, x1: 17.0, z0: 8.4, z1: 9.0, top: 2.6, name: 'rubble gate', kind: 'rubble', dyn: true });
  sim.trialDone = false;
}
function propOn(sim: Sim, p: Prop, by: string) {
  if (p.on) return;
  p.on = true; p.t = 0;
  sim.emit('prop', { kind: p.kind, x: p.x, y: p.y, z: p.z, by, n: sim.props.filter((q) => q.on).length, of: sim.props.length });
  if (!sim.trialDone && sim.props.every((q) => q.on)) { sim.trialDone = true; sim.emit('trial'); }
}
const prop = (sim: Sim, kind: PropKind) => sim.props.find((p) => p.kind === kind);

export function inWater(sim: Sim, x: number, z: number) { return sim.water.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1); }
/** the nearest dry bank point to (x, z) */
function bank(sim: Sim, x: number, z: number) {
  const w = sim.water.find((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
  if (!w) return { x, z };
  const c = [[w.x0 - 0.8, z, x - w.x0], [w.x1 + 0.8, z, w.x1 - x], [x, w.z0 - 0.8, z - w.z0], [x, w.z1 + 0.8, w.z1 - z]].sort((a, b) => a[2] - b[2])[0];
  return { x: c[0], z: c[1] };
}

// ------------------------------------------------------------------ starting a power
export function slotOf(form: FormId, id: string): number {
  const i = STARTERS[form].P.indexOf(id); if (i >= 0) return i;
  for (const m of Object.values(MOVES)) if (m.form === form && m.pnext) { const k = m.pnext.indexOf(id); if (k >= 0) return k; }
  return -1;
}
/** a power button: checks the cooldown, venting and costs, then starts the move (or does an instant action) */
export function tryPower(sim: Sim, slot: number, id?: string, btn = 0): boolean {
  const p = sim.p, ps = p.pw, b = p.b;
  let mid = id ?? STARTERS[p.form].P[slot];
  // (PINTSIZE) the variants ride on the stick and on where it stands: forward + P1 banks the shot, back + P3 leaves a decoy,
  // P2 in the air floats in the orb, P2 at a trough pours the orb in
  if (p.form === 'pintsize' && !id) {
    const d = sim.moveDir, along = d ? d.x * Math.sin(b.yaw) + d.z * Math.cos(b.yaw) : 0;
    // (a straight shot if a foe stands in the open within 20 degrees of where the stick points; otherwise it is a bank off the wall ahead)
    if (slot === 0 && b.ground && along > 0.6 && !sim.enemies.some((e) => e.state !== 'dead' && e.kind !== 'statue' && Math.hypot(e.b.x - b.x, e.b.z - b.z) < 30 && ((e.b.x - b.x) * d!.x + (e.b.z - b.z) * d!.z) / (Math.hypot(e.b.x - b.x, e.b.z - b.z) || 1) > 0.94 && lineClear(sim, e))) { mid = 'p_V2'; b.yaw = Math.atan2(d!.x, d!.z); }
    else if (slot === 2 && along < -0.5) mid = 'p_V3';
    else if (slot === 1 && !b.ground) mid = 'p_A2';
    else if (slot === 1 && ps.orb > 0 && sim.props.some((q) => q.kind === 'trough' && !q.on && Math.hypot(q.x - b.x, q.z - b.z) < 1.8)) mid = 'p_N2';
  }
  const m = MOVES[mid];
  if (!m) return false;
  // instant actions that are not moves
  if (p.form === 'airmail' && slot === 2 && ps.carry >= 0) { dropCarry(sim, 'drop'); return true; }
  if (!b.ground && !m.airOk) return false;
  if (ps.cd[slot] > 0 && !sim.settings.infiniteSpark) { sim.emit('cooldown', { slot, f: ps.cd[slot] }); return false; }
  if (p.form === 'uturn' && (slot === 0 || slot === 2) && ps.vent > 0) { sim.emit('vent', { f: ps.vent }); return false; }
  if (p.form === 'uturn' && slot === 2 && !b.ground && ps.hops >= 3) { sim.emit('cooldown', { slot, f: 0 }); return false; }
  if (p.form === 'pintsize' && ((slot === 0 && ps.orb < 1) || (slot === 2 && ps.orb < (mid === 'p_V3' ? 1 : 2))) && !sim.settings.infiniteSpark) { sim.emit('noorb', { need: slot === 0 || mid === 'p_V3' ? 1 : 2 }); return false; }
  if (m.warm && p.warmth < m.warm + 1) { sim.emit('nowarmth'); return false; }
  if (!sim.startMove(mid, null, btn)) return false;
  if (m.warm) p.warmth -= m.warm;
  ps.cd[slot] = m.cd ?? 0;
  ps.holdF = 0;
  sim.emit('power', { form: p.form, slot, move: mid, name: m.name });
  return true;
}

// ------------------------------------------------------------------ per-frame power code for the move that is running
/** called from Sim.updateMove every frame of a power move (fresh: the move frame advanced this step) */
export function powerFrame(sim: Sim, m: Move, mf: number, fresh: boolean) {
  const p = sim.p, b = p.b, ps = p.pw;
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  const act = m.startup, actEnd = m.startup + m.active;
  const first = fresh && mf === act;
  const aim = (range: number) => { const t = sim.aimTarget(range); return t ? { x: t.b.x, y: t.b.y, z: t.b.z, e: t } : { x: b.x + fx * range * 0.6, y: 0, z: b.z + fz * range * 0.6, e: null as Enemy | null }; };
  switch (m.id) {
    // ---------------- human Juno
    case 'h_S': {
      if (!first) break;
      const lever = prop(sim, 'lever');
      if (lever && !lever.on && Math.hypot(lever.x - b.x, lever.z - b.z) < 10 && facing(b, lever.x, lever.z, 0.6)) { tetherFx(sim, 'lever', -1, -2, lever.x, lever.y, lever.z, 16); propOn(sim, lever, 'human'); break; }
      if (!sim.aimTarget(5.5)) { const a = bestAnchor(sim, 16, true); if (a) { startSwing(sim, a, true); sim.emit('grapple', { x: a.x, y: a.y, z: a.z }); } }
      break;
    }
    case 'h_SUP': {
      const k = mf - act;
      if (mf >= act && k < 24 && fresh) {
        const cx = b.x + fx * 2.4, cz = b.z + fz * 2.4;
        for (const e of sim.enemies) {
          if (e.state === 'dead' || Math.hypot(e.b.x - b.x, e.b.z - b.z) > 9.5) continue;
          if (k === 0) tetherFx(sim, 'thread', -1, e.id, 0, 0, 0, 30);
          pullTo(e, cx, cz, 0.16); if (e.state !== 'air') { e.state = 'stun'; e.st = 0; e.stun = 40; e.atk = null; }
        }
      }
      break;
    }
    // ---------------- BRAWNSTONE
    case 'b_S': case 'b_LLP': {
      if (!first) break;
      const angs = m.id === 'b_LLP' ? [-0.45, 0, 0.45] : [0];
      for (const a of angs) {
        const dx = Math.sin(b.yaw + a), dz = Math.cos(b.yaw + a);
        const ramp = a === 0 ? ledgeAhead(sim, b.x, b.z, dx, dz) : null;
        shot(sim, { kind: 'quake', x: b.x + dx * 1.4, y: 0.3, z: b.z + dz * 1.4, vx: dx * 15, vy: 0, vz: dz * 15, g: 0, r: 1.05, life: ramp ? Math.ceil((ramp.d - 1.4) / 15 * 60) : 30, dmg: 10, stagger: 14, hk: 'launcher', push: 0.4, launch: true, armor: true, pierce: true, move: m.id, ramp: ramp?.box ?? null });
      }
      sim.emit('slam', { x: b.x + fx * 1.4, z: b.z + fz * 1.4, big: m.id === 'b_LLP' });
      break;
    }
    case 'b_P2': {
      if (!first) break;
      // rip up its own wall if one is close: a bigger block
      const wi = sim.boxes.findIndex((x) => x.kind === 'stone' && Math.hypot((x.x0 + x.x1) / 2 - b.x, (x.z0 + x.z1) / 2 - b.z) < 3.4);
      const big = wi >= 0;
      if (big) { const w = sim.boxes[wi]; sim.emit('rip', { x: (w.x0 + w.x1) / 2, y: w.top / 2, z: (w.z0 + w.z1) / 2 }); sim.boxes.splice(wi, 1); }
      const t = aim(14), hx = b.x + fx * 1.0, hy = b.y + 3.1, hz = b.z + fz * 1.0;
      const tx = t.x, tz = t.z, ty = (t.e ? t.e.b.y + t.e.b.h * 0.5 : 0.4);
      const d = Math.max(1.5, Math.hypot(tx - hx, tz - hz)), sp = 19, T = d / sp, g = 14;
      const vy = (ty - hy + 0.5 * g * T * T) / T;
      shot(sim, { kind: 'boulder', x: hx, y: hy, z: hz, vx: (tx - hx) / d * sp, vy, vz: (tz - hz) / d * sp, g, r: big ? 0.85 : 0.55, life: 120, dmg: big ? 26 : 18, stagger: big ? 30 : 22, hk: 'heavy', push: big ? 12 : 9, armor: true, boom: big ? 2.6 : 1.8, big, move: m.id });
      sim.emit('hurl', { big });
      break;
    }
    case 'b_P3': {
      if (mf >= act && mf < actEnd) {
        ps.fortressF++;
        if (fresh || mf === actEnd - 1) p.warmth -= DT * 2 * (sim.settings.warmthDrain ? 1 : 0);
        const plate = prop(sim, 'plate');
        if (plate && !plate.on && ps.fortressF > 40 && Math.hypot(plate.x - b.x, plate.z - b.z) < 1.3) propOn(sim, plate, 'brawn');
      }
      if (fresh && mf === actEnd && ps.fortressF >= 60) {
        // the rampart burst on release
        aoe(sim, b.x, b.z, 2.9, { dmg: 6, stagger: 14, kind: 'heavy', push: 8 }, m, false);
        sim.emit('rampart', { x: b.x, z: b.z });
      }
      if (mf >= actEnd) ps.fortressF = 0;
      break;
    }
    case 'b_P4': {
      if (mf >= act && mf < actEnd) {
        // the plough: foes caught ahead are carried along, and anything breakable in the way breaks
        for (const e of sim.enemies) {
          if (e.state === 'dead' || !p.hitDone.has('0:' + e.id)) continue;
          const ax = e.b.x - b.x, az = e.b.z - b.z, along = ax * fx + az * fz;
          if (along > 0 && along < 3) { e.b.vx = fx * 15; e.b.vz = fz * 15; e.wallArmed = 30; }
        }
        const hx = b.x + fx * 1.4, hz = b.z + fz * 1.4;
        for (let i = sim.boxes.length - 1; i >= 0; i--) {
          const x = sim.boxes[i]; if (!x.kind) continue;
          if (hx > x.x0 - 0.7 && hx < x.x1 + 0.7 && hz > x.z0 - 0.7 && hz < x.z1 + 0.7 && b.y < x.top) smashBox(sim, i, 'brawn');
        }
      }
      break;
    }
    case 'b_SUP': {
      if (fresh && mf === 1) { const t = sim.aimTarget(8); if (t) b.yaw = Math.atan2(t.b.x - b.x, t.b.z - b.z); }
      const px = b.x + Math.sin(b.yaw) * 4.5, pz = b.z + Math.cos(b.yaw) * 4.5;
      if (fresh && mf === 2) sim.emit('tower', { x: px, z: pz, land: (act - 2) / 60 });
      if (first) {
        for (const [ox, oz] of [[3.8, 0], [-3.8, 0], [0, 3.8], [0, -3.8]]) stoneBlock(sim, px + ox, pz + oz, 0.75, 2.7, 420);
        sim.emit('towerland', { x: px, z: pz });
        const gate = sim.boxes.findIndex((x) => x.kind === 'rubble' && Math.hypot((x.x0 + x.x1) / 2 - px, (x.z0 + x.z1) / 2 - pz) < 4.5); if (gate >= 0) smashBox(sim, gate, 'brawn');
      }
      break;
    }
    // ---------------- 1-2
    case 'o_S': if (ps.counterQ > 0) { ps.counterQ = 0; sim.startMove('o_CTR'); sim.emit('counter'); } break;
    case 'o_P2': {
      if (!first) break;
      if (!b.ground && ps.airHop) { ps.airHop = false; b.vy = launchV(G, 1.3); b.ground = false; sim.emit('bubblestep', { x: b.x, y: b.y, z: b.z }); }
      bubbleShot(sim, b.yaw, m.id);
      break;
    }
    case 'o_P3': if (first) { chainPop(sim); sim.emit('clap', { x: b.x + fx * 0.6, y: b.y + 1.2, z: b.z + fz * 0.6 }); } break;
    case 'o_P4': {
      const k = mf - act;
      if (fresh && mf >= act && mf < actEnd && k % 3 === 0) bubbleShot(sim, b.yaw + Math.sin(k * 0.9) * 0.36, m.id);
      break;
    }
    case 'o_SUP': {
      const k = mf - act;
      if (fresh && mf >= act && k < 42 && k % 4 === 0) {
        const cx = b.x + fx * 2.2, cz = b.z + fz * 2.2;
        for (const e of sim.enemies) {
          if (e.state === 'dead' || Math.hypot(e.b.x - b.x, e.b.z - b.z) > 9) continue;
          pullTo(e, cx, cz, 0.12);
          if (sim.bubbles.filter((u) => u.e === e.id && u.stick).length < 4) stickBubble(sim, e, 5);
        }
      }
      if (fresh && k === 46) chainPop(sim, true);
      break;
    }
    // ---------------- RUSH HOUR
    case 'r_S': {
      if (mf === 1 && fresh) ps.marks = [];
      if (mf >= m.startup && mf <= actEnd) {
        for (const e of sim.enemies) if (e.state !== 'dead' && !ps.marks.includes(e.id) && Math.hypot(e.b.x - b.x, e.b.z - b.z) < e.b.r + 1.1) { ps.marks.push(e.id); sim.echoes.push({ e: e.id, f: sim.frame + (actEnd - mf) + 6 + ps.marks.length * 3, dx: fx, dz: fz }); }
        if (fresh && mf % 2 === 0) sim.emit('afterimage', { x: b.x, y: b.y, z: b.z, yaw: b.yaw, mf });
        p.speed = 1; p.pace = 1;
      }
      break;
    }
    case 'r_P3': if (first) { sim.eSlow = 240; sim.emit('overclock', { f: 240 }); } break;
    case 'r_P4': if (first) { ps.glass = !ps.glass; sim.emit('glass', { on: ps.glass }); } break;
    // ---------------- U-TURN
    // ---------------- PINTSIZE
    case 'p_H': if (first) lance(sim, m, 14, 7, false); break;
    case 'p_S': if (first) { if (!sim.settings.infiniteSpark) ps.orb = Math.max(0, ps.orb - 1); lance(sim, m, 30, 8, false); } break;
    case 'p_SC': if (first) { const full = ps.orb >= 3 || sim.settings.infiniteSpark; if (!sim.settings.infiniteSpark) ps.orb = Math.max(0, ps.orb - (full ? 3 : 1)); lance(sim, m, 30, full ? 30 : 8, full); } break;
    case 'p_AH': {
      if (!first) break;
      shot(sim, { kind: 'lance', x: b.x, y: b.y, z: b.z, vx: fx * 2, vy: -30, vz: fz * 2, g: 0, r: 0.2, life: 40, dmg: 10, stagger: 10, hk: 'heavy', push: 2, boom: 1.0, move: m.id });
      b.vy = Math.max(b.vy, 3); sim.emit('lance', { x: b.x, y: b.y, z: b.z, dx: 0, dy: -1, dz: 0, full: false, drop: true });
      break;
    }
    case 'p_P2': { // Harvest: a charge every 30 f held (15 f next to water or a soaked foe), up to 6
      if (mf < act) break;
      if (first) ps.harvT = 0;
      ps.harvT++;
      const wetNear = sim.water.some((w) => b.x > w.x0 - 4 && b.x < w.x1 + 4 && b.z > w.z0 - 4 && b.z < w.z1 + 4) || sim.enemies.some((e) => e.state !== 'dead' && e.sx.wet > 0 && Math.hypot(e.b.x - b.x, e.b.z - b.z) < 6) || sim.rain;
      if (ps.harvT % (wetNear ? 15 : 30) === 0 && ps.orb < 6) { ps.orb++; sim.emit('harvest', { n: ps.orb, x: b.x, y: b.y, z: b.z, wet: wetNear }); }
      if (ps.orb >= 6 && mf < actEnd - 1 && ps.harvT > 12) p.mf = actEnd - 1;
      break;
    }
    case 'p_P3': {
      if (!first) break;
      if (!sim.settings.infiniteSpark) ps.orb = Math.max(0, ps.orb - 2);
      sim.zones.push({ id: sim.nextId++, kind: 'mist', x: b.x, z: b.z, r: 6, life: 360, max: 360, catches: 0, vx: 0, vz: 0, seen: [] });
      sim.emit('mist', { x: b.x, z: b.z, r: 6 });
      break;
    }
    case 'p_V2': if (first) { if (!sim.settings.infiniteSpark) ps.orb = Math.max(0, ps.orb - 1); lance(sim, m, 30, 8, false, 2); } break;
    case 'p_V3': { // Mist Decoy: a puff in its shape where it stood; it hops back out of the way
      if (!first) break;
      if (!sim.settings.infiniteSpark) ps.orb = Math.max(0, ps.orb - 1);
      sim.zones = sim.zones.filter((z) => z.kind !== 'decoy');
      sim.zones.push({ id: sim.nextId++, kind: 'decoy', x: b.x, z: b.z, r: 0.6, life: 240, max: 240, catches: 0, vx: 0, vz: 0, seen: [] });
      b.vx = -fx * 6; b.vz = -fz * 6; if (b.ground) { b.vy = launchV(G, 0.12); b.ground = false; }
      sim.emit('decoy', { x: b.x, y: b.y, z: b.z, yaw: b.yaw });
      break;
    }
    case 'p_N2': { // Fill Trough: the orb pours into the trough over the active frames; six charges fill it
      const tr = sim.props.find((q) => q.kind === 'trough' && !q.on && Math.hypot(q.x - b.x, q.z - b.z) < 2.2);
      if (first) { if (tr) { b.yaw = Math.atan2(tr.x - b.x, tr.z - b.z); sim.emit('pour', { x: tr.x, y: tr.y, z: tr.z, n: ps.orb }); } else sim.emit('whiff', {}); }
      if (tr && fresh && mf >= act && mf < actEnd && (mf - act) % 5 === 4 && ps.orb > 0) {
        ps.orb--; tr.fill = (tr.fill ?? 0) + 1; sim.emit('fill', { x: tr.x, y: tr.y, z: tr.z, n: tr.fill });
        if (tr.fill >= 6) propOn(sim, tr, 'pintsize');
      }
      break;
    }
    case 'p_S2': { // Flash Flood: a wave front runs 10 m out from it over the active frames and carries off what it reaches
      if (first) { ps.orb = sim.settings.infiniteSpark ? ps.orb : 0; ps.cx = b.x; ps.cz = b.z; ps.ang = b.yaw; sim.emit('flood', { x: b.x, z: b.z, yaw: b.yaw }); sim.setSlowmo(0.3, 0.35); }
      if (mf >= act && mf < actEnd) {
        const front = (mf - act + 1) / m.active * 10, wx = Math.sin(ps.ang), wz = Math.cos(ps.ang);
        for (const e of sim.enemies) {
          if (e.state === 'dead' || e.kind === 'statue' || p.hitDone.has('flood:' + e.id)) continue;
          const ex = e.b.x - ps.cx, ez = e.b.z - ps.cz, al = ex * wx + ez * wz, side = Math.abs(ex * wz - ez * wx);
          if (al < -0.5 || al > front || side > 3.2 + al * 0.25 || e.b.y > 2.2) continue;
          p.hitDone.add('flood:' + e.id);
          const hot = e.sx.burn > 0;
          sim.applyHitToEnemy(e, m, H({ dmg: 24 + (hot ? 8 : 0), stagger: 40, kind: 'heavy', push: 12, armor: true, guardBreak: true }), { x: ps.cx, z: ps.cz, remote: true });
          e.sx.wet = 420; if (hot) { e.sx.burn = 0; sim.emit('quench', { id: e.id, x: e.b.x, y: e.b.y + e.b.h * 0.6, z: e.b.z }); }
          sim.emit('washed', { id: e.id, x: e.b.x, y: e.b.y + 0.3, z: e.b.z });
        }
      }
      break;
    }
    case 'p_E2': {
      if (!first) break;
      const t = aim(12), n = sim.settings.infiniteSpark ? 6 : Math.max(1, ps.orb); ps.orb = sim.settings.infiniteSpark ? ps.orb : 0;
      aoe(sim, t.x, t.z, 1.0, { dmg: 5 * n, stagger: 6 * n, kind: 'heavy', push: 3, armor: true, guardBreak: n >= 4 }, m, false);
      for (const e of sim.enemies) if (e.state !== 'dead' && Math.hypot(e.b.x - t.x, e.b.z - t.z) < 1.4) e.sx.wet = 360;
      sim.emit('downpour', { x: t.x, z: t.z, n });
      break;
    }
    case 'p_SUP': { // Cloudburst: six volleys of needle-drops, one on every foe, the last one the heaviest
      const k = mf - act;
      if (first) sim.emit('cloudburst', { x: b.x, y: b.y, z: b.z });
      if (!fresh || k < 6 || k >= 60 || k % 9 !== 6) break;
      const last = k >= 51;
      for (const e of sim.enemies) {
        if (e.state === 'dead' || e.kind === 'statue') continue;
        const jx = (sim.rand() - 0.5) * 0.5, jz = (sim.rand() - 0.5) * 0.5;
        shot(sim, { kind: 'drop', x: e.b.x + jx + e.b.vx * 0.25, y: 9, z: e.b.z + jz + e.b.vz * 0.25, vx: 0, vy: -34, vz: 0, g: 0, r: 0.35, life: 30, dmg: last ? 9 : 5, stagger: last ? 30 : 6, hk: last ? 'super' : 'light', push: last ? 4 : 0.3, armor: true, move: m.id });
      }
      if (last) ps.orb = 6; // the rain fills the orb again
      break;
    }
    case 'p_K': { // Too Small: on the limb that swung at it, a point-blank lance into the weak point
      if (!first) break;
      const e = sim.enemyById(ps.kT); ps.kT = -1;
      if (e && e.state !== 'dead') { sim.applyHitToEnemy(e, m, H({ dmg: 12, stagger: 30, kind: 'heavy', push: 2, armor: true }), { x: b.x, z: b.z, remote: true }); e.sx.wet = 240; sim.emit('weak', { id: e.id, x: e.b.x, y: e.b.y + e.b.h * 0.7, z: e.b.z, k: true }); }
      break;
    }
    case 'u_S': case 'u_SC': {
      if (!first) break;
      const big = m.id === 'u_SC', t = aim(18);
      const ox = b.x - fx * 0.1, oy = b.y + 1.75, oz = b.z - fz * 0.1;
      const ty = t.e ? t.e.b.y + Math.min(1.0, t.e.b.h * 0.5) : 1.0, d = Math.max(0.5, Math.hypot(t.x - ox, t.z - oz)), sp = big ? 20 : 24;
      shot(sim, { kind: 'steam', x: ox, y: oy, z: oz, vx: (t.x - ox) / d * sp, vy: (ty - oy) / d * sp, vz: (t.z - oz) / d * sp, g: 0, r: big ? 0.6 : 0.38, life: big ? 50 : 42, dmg: big ? 20 : 12, stagger: big ? 28 : 18, hk: 'heavy', push: big ? 11 : 8, armor: big, fx: 'ammo', ammo: ps.ammo, boom: big ? 2.4 : 0, big, move: m.id });
      heat(sim, big ? 2 : 1);
      b.vx -= fx * (big ? 5 : 2.5); b.vz -= fz * (big ? 5 : 2.5); // the recoil pushes it towards the target: it fires backwards
      sim.emit('cannon', { big, ammo: ps.ammo, x: ox, y: oy, z: oz });
      break;
    }
    case 'u_P2': {
      if (!first) break;
      const t = aim(10), ox = b.x, oy = b.y + 1.6, oz = b.z, T = 0.7, g = 18;
      shot(sim, { kind: 'flask', x: ox, y: oy, z: oz, vx: (t.x - ox) / T, vy: (0 - oy + 0.5 * g * T * T) / T, vz: (t.z - oz) / T, g, r: 0.2, life: 90, dmg: 3, stagger: 6, hk: 'light', push: 1, ammo: ps.ammo, move: m.id });
      sim.emit('lob', { ammo: ps.ammo });
      break;
    }
    case 'u_P4': if (first) { ps.ammo = AMMO[(AMMO.indexOf(ps.ammo) + 1) % 3]; sim.emit('mix', { ammo: ps.ammo }); } break;
    // ---------------- HANGTIME
    case 'g_S': {
      if (!first) break;
      const lv = prop(sim, 'lever');
      if (lv && !lv.on && Math.hypot(lv.x - b.x, lv.z - b.z) < 14 && facing(b, lv.x, lv.z, 0.85)) { tetherFx(sim, 'lever', -1, -2, lv.x, lv.y, lv.z, 16); propOn(sim, lv, 'hangtime'); sim.emit('glueshot'); break; }
      const t = sim.aimTarget(13);
      if (t) { const ox = b.x + fx * 0.4, oy = b.y + 1.5, oz = b.z + fz * 0.4, d = Math.max(0.5, Math.hypot(t.b.x - ox, t.b.z - oz)); shot(sim, { kind: 'glue', x: ox, y: oy, z: oz, vx: (t.b.x - ox) / d * 42, vy: (t.b.y + 1 - oy) / d * 42, vz: (t.b.z - oz) / d * 42, g: 0, r: 0.35, life: 24, dmg: 3, stagger: 8, hk: 'heavy', push: 0, move: m.id }); sim.emit('glueshot'); break; }
      const lever = prop(sim, 'lever');
      if (lever && !lever.on && Math.hypot(lever.x - b.x, lever.z - b.z) < 14) { tetherFx(sim, 'lever', -1, -2, lever.x, lever.y, lever.z, 16); propOn(sim, lever, 'hangtime'); sim.emit('glueshot'); break; }
      const a = bestAnchor(sim, 15, false); if (a) { startSwing(sim, a, false); sim.emit('glueshot'); }
      break;
    }
    case 'g_P2': {
      if (!first) break;
      const near = sim.enemies.filter((e) => e.state !== 'dead' && Math.hypot(e.b.x - b.x, e.b.z - b.z) < 10).sort((a, c) => Math.hypot(a.b.x - b.x, a.b.z - b.z) - Math.hypot(c.b.x - b.x, c.b.z - b.z));
      if (near.length >= 2) { sim.tethers.push({ kind: 'tie', a: near[0].id, b: near[1].id, x: 0, y: 0, z: 0, t: 0, max: 70, yanked: false }); near[0].sx.tie = near[1].sx.tie = 70; for (const e of [near[0], near[1]]) lockE(sim, e, 30, 'glue'); sim.emit('tie', { n: 2 }); }
      else if (near.length === 1) { const e = near[0], w = nearestWall(sim, e.b); sim.tethers.push({ kind: 'wall', a: e.id, b: -2, x: w.x, y: 1.2, z: w.z, t: 0, max: 60, yanked: false }); e.sx.tie = 60; lockE(sim, e, 30, 'glue'); sim.emit('tie', { n: 1 }); }
      break;
    }
    case 'g_P3': {
      if (!first) break;
      const t = aim(9), ox = b.x, oy = b.y + 1.5, oz = b.z, T = 0.55, g = 18;
      shot(sim, { kind: 'web', x: ox, y: oy, z: oz, vx: (t.x - ox) / T, vy: (0 - oy + 0.5 * g * T * T) / T, vz: (t.z - oz) / T, g, r: 0.3, life: 80, dmg: 0, stagger: 0, hk: 'light', push: 0, move: m.id });
      sim.emit('weblob');
      break;
    }
    case 'g_P4': if (first) { ps.armourT = 300; sim.emit('gluearmour'); } break;
    case 'g_SUP': {
      const k = mf - act;
      if (fresh && mf >= act && k < 44) {
        const cx = b.x + fx * 3, cz = b.z + fz * 3;
        for (const e of sim.enemies) {
          if (e.state === 'dead' || Math.hypot(e.b.x - b.x, e.b.z - b.z) > 13) continue;
          if (k === 0) tetherFx(sim, 'hammock', -2, e.id, cx, 1.6, cz, 60);
          pullTo(e, cx, cz, k < 20 ? 0.06 : 0.18); if (e.state !== 'air') { e.state = 'stun'; e.st = 0; e.stun = 30; e.atk = null; }
          if (k === 40) lockE(sim, e, 50, 'glue');
        }
      }
      break;
    }
    // ---------------- AIRMAIL
    case 'a_S': {
      if (!first) break;
      gust(sim, b.x, b.z, b.yaw, 7.5, 0.62, m);
      break;
    }
    case 'a_P3': {
      if (!first) break;
      let best: Enemy | null = null, bd = 2.6;
      for (const e of sim.enemies) { if (e.state === 'dead') continue; const d = Math.hypot(e.b.x - b.x, e.b.z - b.z); if (d < bd && Math.abs(e.b.y - b.y) < 2.2) { bd = d; best = e; } }
      if (best) { ps.carry = best.id; ps.carryT = 0; best.sx.carry = true; best.state = 'air'; best.st = 0; best.atk = null; best.b.ground = false; best.combo.dropped = false; if (sim.attackToken === best.id) sim.attackToken = -1; b.vy = Math.max(b.vy, 8); b.ground = false; ps.flying = true; sim.emit('grab', { id: best.id }); }
      else sim.emit('whiff');
      break;
    }
    case 'a_P4': {
      if (!first) break;
      const t = aim(9);
      sim.zones.push({ id: sim.nextId++, kind: 'updraft', x: t.x, z: t.z, r: 2.1, life: 180, max: 180, catches: 0, vx: 0, vz: 0, seen: [] });
      sim.emit('updraft', { x: t.x, z: t.z });
      break;
    }
  }
}

/** the powers that move the body themselves (drive): called instead of the lunge and the default physics */
export function powerDrive(sim: Sim, m: Move, mf: number, fresh: boolean) {
  const p = sim.p, b = p.b, ps = p.pw;
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  const act = m.startup, actEnd = m.startup + m.active;
  switch (m.id) {
    case 'b_P4': { // Gate Charge: 14 m/s straight, stops dead on a wall it cannot break
      const v = mf >= act && mf < actEnd ? 14 : mf < act ? 0 : 3 * Math.max(0, 1 - (mf - actEnd) / 8);
      const x0 = b.x, z0 = b.z;
      sim.physics(fx * v, fz * v, false, 900);
      if (mf >= act && mf < actEnd && Math.hypot(b.x - x0, b.z - z0) < v * DT * 0.3 && fresh) { p.mf = actEnd; sim.emit('wallstop', { x: b.x + fx, y: 1.6, z: b.z + fz }); }
      return;
    }
    case 'r_P2': { // Cyclone: a ring round the start point, then out from the middle
      if (mf === 1 && fresh) { ps.cx = b.x + fx * 2.4; ps.cz = b.z + fz * 2.4; ps.ang = Math.atan2(b.x - ps.cx, b.z - ps.cz); }
      if (mf >= act && mf < actEnd - 6) {
        if (fresh) ps.ang += (17 / 2.4) * DT;
        const nx = ps.cx + Math.sin(ps.ang) * 2.4, nz = ps.cz + Math.cos(ps.ang) * 2.4;
        b.vx = (nx - b.x) / DT; b.vz = (nz - b.z) / DT; b.yaw = ps.ang + Math.PI / 2;
        sim.integrate(); p.speed = 1;
        if (fresh) for (const e of sim.enemies) {
          if (e.state === 'dead') continue;
          const d = Math.hypot(e.b.x - ps.cx, e.b.z - ps.cz); if (d > 5.5) continue;
          pullTo(e, ps.cx, ps.cz, 0.08);
          if (e.state !== 'air') { e.state = 'air'; e.st = 0; e.atk = null; e.b.ground = false; e.combo.dropped = false; e.combo.w = 0; }
          e.b.vy = (1.9 - e.b.y) * 5; e.sx.float = 4;
          if ((mf - act) % 10 === 0) sim.applyHitToEnemy(e, m, H({ dmg: 3, stagger: 6, kind: 'light', push: 0.2, juggle: 0 }), { x: ps.cx, z: ps.cz, remote: true });
        }
        if (fresh && (mf - act) % 3 === 0) sim.emit('cyclone', { x: ps.cx, z: ps.cz });
      } else if (mf >= actEnd - 6 && mf < actEnd) { b.x += (ps.cx - b.x) * 0.5; b.z += (ps.cz - b.z) * 0.5; b.vx = b.vz = 0; sim.integrate(); }
      else sim.physics(0, 0, false, 400);
      return;
    }
    case 'r_SUP': { // Gridlock: rings round the arena at full speed, then back to the middle
      if (mf === 1 && fresh) { ps.cx = b.x; ps.cz = b.z; ps.ang = b.yaw + Math.PI; }
      if (mf < act - 4) {
        if (fresh) ps.ang += (21 / 5) * DT;
        const r = Math.min(5, 1 + mf * 0.4), nx = ps.cx + Math.sin(ps.ang) * r, nz = ps.cz + Math.cos(ps.ang) * r;
        b.vx = (nx - b.x) / DT; b.vz = (nz - b.z) / DT; b.yaw = ps.ang + Math.PI / 2; sim.integrate(); p.speed = 1;
        if (fresh && mf % 2 === 0) sim.emit('afterimage', { x: b.x, y: b.y, z: b.z, yaw: b.yaw, mf, ring: true });
      } else if (mf < act) { b.x += (ps.cx - b.x) * 0.45; b.z += (ps.cz - b.z) * 0.45; b.vx = b.vz = 0; sim.integrate(); }
      else sim.physics(0, 0, false, 400);
      return;
    }
    case 'p_P4': { // Ride Along: leap onto a foe, ride it from inside its armour, steer it into the others
      if (mf === 1 && fresh) { const t = sim.aimTarget(5); ps.ride = t && t.kind !== 'statue' ? t.id : -1; if (ps.ride < 0) { p.mf = actEnd; sim.emit('whiff', {}); } else sim.emit('rideleap', { id: ps.ride }); }
      const e = sim.enemyById(ps.ride);
      if (!e || e.state === 'dead' || mf >= actEnd) {
        if (ps.ride >= 0) { if (e && e.state !== 'dead') sim.applyHitToEnemy(e, m, H({ dmg: 8, stagger: 24, kind: 'heavy', push: 3, armor: true }), { x: b.x, z: b.z, remote: true }); ps.ride = -1; b.vy = launchV(G, 0.4); b.vx = -fx * 2.5; b.vz = -fz * 2.5; b.ground = false; sim.emit('rideoff', { x: b.x, y: b.y, z: b.z }); if (mf < actEnd) p.mf = actEnd; }
        sim.integrate(); return;
      }
      const ty = e.b.y + e.b.h * 0.72;
      if (mf < act) { const k = (mf + 1) / act; b.x += (e.b.x - b.x) * k; b.z += (e.b.z - b.z) * k; b.y += (ty - b.y) * k + Math.sin(k * Math.PI) * 0.12; b.ground = false; b.vx = b.vy = b.vz = 0; return; }
      // on board: the foe cannot act; a small one goes where the stick points, a boss only staggers under the jabs
      if (sim.attackToken === e.id) sim.attackToken = -1;
      if (!e.boss) {
        e.state = 'stun'; e.st = 0; e.stun = 30; e.atk = null;
        for (const o of sim.enemies) {
          if (o === e || o.state === 'dead' || o.kind === 'statue') continue;
          const key = 'ride:' + o.id + ':' + Math.floor(mf / 36);
          if (p.hitDone.has(key) || Math.hypot(o.b.x - e.b.x, o.b.z - e.b.z) > o.b.r + e.b.r + 0.7 || Math.hypot(e.b.vx, e.b.vz) < 2) continue;
          p.hitDone.add(key);
          sim.applyHitToEnemy(o, m, H({ dmg: 6, stagger: 14, kind: 'heavy', push: 6 }), { x: e.b.x, z: e.b.z, remote: true });
          sim.applyHitToEnemy(e, m, H({ dmg: 4, stagger: 6, kind: 'light', push: 0 }), { x: o.b.x, z: o.b.z, remote: true });
          sim.setSlowmo(0.15, 0.4); sim.emit('ridecrash', { a: e.id, b: o.id, x: (e.b.x + o.b.x) / 2, y: 1, z: (e.b.z + o.b.z) / 2 });
        }
      }
      if (fresh && (mf - act) % 12 === 6) { sim.applyHitToEnemy(e, m, H({ dmg: 2, stagger: e.boss ? 3 : 0, kind: 'light', push: 0, armor: true }), { x: b.x, z: b.z, remote: true }); sim.emit('ridejab', { id: e.id, x: e.b.x, y: ty, z: e.b.z }); }
      // (after the jabs, so their knock-back does not steer it) the stick drives the foe; no stick, it stands and shakes
      if (!e.boss) { const d = sim.moveDir; e.b.vx = d ? d.x * 5 : 0; e.b.vz = d ? d.z * 5 : 0; if (d) { e.b.yaw = Math.atan2(d.x, d.z); b.yaw = e.b.yaw; } }
      b.x = e.b.x; b.z = e.b.z; b.y = ty; b.vx = b.vy = b.vz = 0; b.ground = false;
      // P4 again hops off; P4 HELD crawls deeper (Deep Ride)
      if (mf > act + 12 && (p.held & B_P4)) { if (++ps.deep >= 24) { ps.deep = 0; sim.take(B_P4); const keep = ps.ride; if (sim.startMove('p_V4')) { ps.ride = keep; sim.emit('power', { form: 'pintsize', slot: 3, move: 'p_V4', name: 'Deep Ride' }); return; } } }
      else { if (ps.deep > 0 && ps.deep < 24 && mf > act + 12) p.mf = actEnd - 1; ps.deep = 0; }
      if (mf > act + 12 && sim.peek(B_P4) && !(p.held & B_P4)) { sim.take(B_P4); p.mf = actEnd - 1; }
      return;
    }
    case 'p_V4': { // Deep Ride: inside the joints. A machine locks up for 3 s and then falls; a living foe is stunned 1.5 s
      const e = sim.enemyById(ps.ride), machine = !!e && (e.kind === 'shell' || e.kind === 'kite');
      const end = machine ? actEnd : act + 90;
      if (!e || e.state === 'dead' || mf >= end) {
        if (ps.ride >= 0) {
          if (e && e.state !== 'dead') { if (machine) { e.shield = false; e.brokenT = 240; e.state = 'broken'; e.st = 0; e.atk = null; } sim.applyHitToEnemy(e, m, H({ dmg: machine ? 18 : 8, stagger: 40, kind: 'heavy', push: 2, armor: true, guardBreak: machine }), { x: b.x, z: b.z, remote: true }); sim.emit('deepfall', { id: e.id, x: e.b.x, y: e.b.y + e.b.h * 0.5, z: e.b.z, machine }); }
          ps.ride = -1; b.vy = launchV(G, 0.4); b.vx = -fx * 2.5; b.vz = -fz * 2.5; b.ground = false; sim.emit('rideoff', { x: b.x, y: b.y, z: b.z }); if (mf < actEnd) p.mf = actEnd;
        }
        sim.integrate(); return;
      }
      if (sim.attackToken === e.id) sim.attackToken = -1;
      if (!e.boss) { e.state = 'stun'; e.st = 0; e.stun = 30; e.atk = null; e.b.vx = e.b.vz = 0; }
      if (fresh && mf === act) sim.emit('deepride', { id: e.id, machine });
      if (fresh && mf > act && (mf - act) % 15 === 0) { sim.applyHitToEnemy(e, m, H({ dmg: 1, stagger: e.boss ? 4 : 0, kind: 'light', push: 0, armor: true }), { x: b.x, z: b.z, remote: true }); sim.emit('deepspark', { id: e.id, x: e.b.x, y: e.b.y + e.b.h * (0.3 + 0.4 * ((mf * 7) % 10) / 10), z: e.b.z }); }
      b.x = e.b.x; b.z = e.b.z; b.y = e.b.y + e.b.h * 0.5; b.vx = b.vy = b.vz = 0; b.ground = false;
      return;
    }
    case 'p_A2': { // Bubble Float: sinks at under a metre a second, the stick steers at 3.2 m/s, an updraft lifts it
      if (mf === 1 && fresh) sim.emit('bubblefloat', { on: true });
      const d = sim.moveDir, up = sim.zones.some((z) => (z.kind === 'updraft' || z.kind === 'tornado') && Math.hypot(b.x - z.x, b.z - z.z) < z.r);
      b.vx += ((d ? d.x * 3.2 : 0) - b.vx) * 0.12; b.vz += ((d ? d.z * 3.2 : 0) - b.vz) * 0.12; if (d) b.yaw = Math.atan2(d.x, d.z);
      if (mf < actEnd) b.vy = up ? Math.min(3, b.vy + 0.4) : Math.max(-0.9, Math.min(b.vy, 1.5) - 0.05) + G * DT; // (integrate takes gravity off again)
      sim.integrate();
      if (b.ground && mf < actEnd) p.mf = actEnd;
      if (mf === actEnd && fresh) sim.emit('bubblefloat', { on: false, x: b.x, y: b.y, z: b.z });
      return;
    }
    case 'p_N1': { // Keyhole: in at the hole, 30 f in the dark (nothing can hit it), out at the other side; the lock opens
      const kh = sim.props.find((q) => q.id === ps.hole);
      if (!kh) { sim.integrate(); return; }
      b.vx = b.vy = b.vz = 0;
      if (mf < act) { b.x += (kh.x - b.x) * 0.4; b.z += (kh.z - b.z) * 0.4; if (mf === 1 && fresh) sim.emit('keyhole', { phase: 'in', x: kh.x, y: kh.y, z: kh.z }); return; }
      if (mf < actEnd) { b.x = kh.x; b.z = kh.z; if (fresh && mf === act + 20) sim.emit('keyhole', { phase: 'click', x: kh.x, y: kh.y, z: kh.z }); return; }
      if (mf === actEnd && fresh) { b.x = kh.tx ?? kh.x; b.z = kh.tz ?? kh.z; b.yaw = Math.atan2(b.x - kh.x, b.z - kh.z); kh.t = 0; ps.hole = -1; propOn(sim, kh, 'pintsize'); sim.emit('keyhole', { phase: 'out', x: b.x, y: b.y, z: b.z }); }
      sim.integrate(); return;
    }
    case 'p_K': { // Too Small: it is on the foe's limb for the counter, then drops off
      const e = sim.enemyById(ps.kT);
      if (e && mf <= act) { const k = Math.min(1, (mf + 1) / 3); b.x += (e.b.x - b.x) * k * 0.8; b.z += (e.b.z - b.z) * k * 0.8; b.y += (e.b.y + e.b.h * 0.6 - b.y) * k; b.vx = b.vy = b.vz = 0; b.ground = false; return; }
      sim.integrate(); return;
    }
    case 'u_P3': { // Back-Jet Dash / jet hop
      if (mf === 1 && fresh) { ps.cx = b.ground ? 1 : 0; if (!b.ground) { ps.hops++; b.vy = launchV(G, 1.7); } heat(sim, 1); sim.emit('jet', { air: !b.ground, x: b.x, y: b.y, z: b.z, yaw: b.yaw }); }
      const air = ps.cx === 0;
      if (air) { if (mf < actEnd) { b.vx = fx * 7.5; b.vz = fz * 7.5; } sim.integrate(); if (b.ground && mf > act) { p.mf = actEnd; } }
      else {
        const v = mf >= act && mf < actEnd ? 15 : mf < act ? 2 : 4 * Math.max(0, 1 - (mf - actEnd) / 6);
        sim.physics(fx * v, fz * v, false, 1200);
      }
      // the jet wash behind it scalds
      if (fresh && mf >= act && mf < actEnd) for (const e of sim.enemies) {
        if (e.state === 'dead' || p.hitDone.has('jet:' + e.id)) continue;
        const ax = e.b.x - b.x, az = e.b.z - b.z, along = ax * fx + az * fz, side = Math.abs(ax * fz - az * fx);
        if (along < -0.2 && along > -3.2 && side < 1.2 && Math.abs(e.b.y - b.y) < 2) { p.hitDone.add('jet:' + e.id); sim.applyHitToEnemy(e, m, H({ dmg: 6, stagger: 10, kind: 'heavy', push: 6, fx: 'ammo' }), { x: b.x, z: b.z, remote: true }); }
      }
      if (fresh && mf >= act && mf < actEnd && mf % 2 === 0) sim.emit('jetwash', { x: b.x - fx * 0.6, y: b.y + 1.5, z: b.z - fz * 0.6, dx: -fx, dz: -fz, air });
      return;
    }
    case 'u_SUP': { // Full Boil: spin, rocket up, come down tail first
      const k = mf - act;
      if (mf < act || k < 46) { if (mf >= act) b.yaw += 0.42; sim.physics(0, 0, false, 400); if (fresh && mf >= act && k % 4 === 0) sim.emit('sprinkler', { x: b.x, y: b.y + 1.6, z: b.z, yaw: b.yaw, ammo: ps.ammo }); }
      else if (k < 56) { b.vx = b.vz = 0; b.vy = 15; b.ground = false; b.y += b.vy * DT; if (fresh && k === 46) sim.emit('rocket', { x: b.x, z: b.z }); }
      else if (k < 64) { b.vy = -34; sim.integrate(0); if (b.ground && fresh) sim.emit('boilslam', { x: b.x, z: b.z }); }
      else { b.vy = Math.min(b.vy, 0); sim.integrate(); }
      return;
    }
    case 'a_P2': { // Dive Bomb: up (from the ground), then a straight dive onto the target
      if (mf === 1 && fresh) { ps.cx = b.ground ? 1 : 0; if (b.ground) { b.vy = launchV(G * 0.5, 4.2); b.ground = false; } }
      if (mf < act) { b.vx *= 0.9; b.vz *= 0.9; sim.integrate(0.5); return; }
      if (mf < actEnd) {
        if (fresh && mf === act) { const t = sim.aimTarget(16); const tx = t ? t.b.x : b.x + fx * 7, tz = t ? t.b.z : b.z + fz * 7; const d = Math.hypot(tx - b.x, tz - b.z, b.y) || 1; ps.ang = Math.atan2(tx - b.x, tz - b.z); b.yaw = ps.ang; b.vx = (tx - b.x) / d * 24; b.vz = (tz - b.z) / d * 24; b.vy = -b.y / d * 24; sim.emit('dive', { x: b.x, y: b.y, z: b.z }); }
        b.vy = Math.min(b.vy, -6); sim.integrate(0);
        if (b.ground) {
          aoe(sim, b.x, b.z, 2.5, { dmg: 16, stagger: 20, kind: 'launcher', push: 4, launch: true, armor: true }, m, true);
          sim.emit('divebomb', { x: b.x, z: b.z }); p.mf = actEnd; b.vx *= 0.2; b.vz *= 0.2;
        }
        return;
      }
      sim.physics(0, 0, false, 300);
      return;
    }
    case 'a_SUP': { // Tornado: AIRMAIL rides the top of the twister it walks forward
      if (fresh && mf === act) { sim.zones.push({ id: sim.nextId++, kind: 'tornado', x: b.x + fx * 2.5, z: b.z + fz * 2.5, r: 7, life: m.active, max: m.active, catches: 0, vx: fx * 2.4, vz: fz * 2.4, seen: [] }); sim.emit('tornado'); }
      const tz = sim.zones.find((z) => z.kind === 'tornado');
      if (tz && mf >= act && mf < actEnd) { const ty = 3.6; b.vx = (tz.x - b.x) * 3; b.vz = (tz.z - b.z) * 3; b.vy = (ty - b.y) * 4; b.ground = false; b.x += b.vx * DT; b.z += b.vz * DT; b.y += b.vy * DT; }
      else sim.integrate(0.6);
      return;
    }
    case 'h_SUP': case 'g_SUP': default: sim.physics(0, 0, false, 400); return;
  }
}

// ------------------------------------------------------------------ helpers
const H = (o: Partial<Hit>): Hit => ({ at: 0, dmg: 4, stagger: 6, kind: 'light', reach: 0, up: 1.0, radius: 0.6, push: 1.5, ...o });
function facing(b: Body, x: number, z: number, cos: number) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1; return (dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) / d > cos; }
function pullTo(e: Enemy, x: number, z: number, k: number) {
  const dx = x - e.b.x, dz = z - e.b.z, d = Math.hypot(dx, dz);
  if (d < 0.6) { e.b.vx *= 0.5; e.b.vz *= 0.5; return; }
  e.b.vx = dx * k * 60 * 0.5 + e.b.vx * 0.3; e.b.vz = dz * k * 60 * 0.5 + e.b.vz * 0.3;
}
function heat(sim: Sim, n: number) { const ps = sim.p.pw; ps.heat += n; ps.heatT = 0; if (ps.heat >= 5) { ps.heat = 0; ps.vent = 48; sim.emit('vent', { f: 48 }); } }
export function tetherFx(sim: Sim, kind: TetherKind, a: number, b: number, x: number, y: number, z: number, max: number) { sim.tethers.push({ kind, a, b, x, y, z, t: 0, max, yanked: false }); }
export function lockE(sim: Sim, e: Enemy, f: number, fx: StatusFx) {
  if (e.state === 'dead') return;
  if (e.state !== 'air') { e.state = 'stuck'; e.st = 0; e.atk = null; e.b.vx *= 0.2; e.b.vz *= 0.2; }
  e.sx.lock = Math.max(e.sx.lock, f); e.sx.lockFx = fx; if (sim.attackToken === e.id) sim.attackToken = -1;
}

/** is there a straight line from PINTSIZE to this foe that no box blocks (false with no foe: nothing to aim a straight shot at) */
function lineClear(sim: Sim, e: Enemy | null): boolean {
  if (!e) return false;
  const b = sim.p.b, dx = e.b.x - b.x, dz = e.b.z - b.z;
  for (const x of sim.boxes) {
    if (x.bottom !== undefined || x.top < 0.3) continue;
    let t0 = 0, t1 = 1, ok = true;
    for (const [o, d, lo, hi] of [[b.x, dx, x.x0, x.x1], [b.z, dz, x.z0, x.z1]] as number[][]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) ok = false; continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (ok && t0 <= t1 && t0 > 0.02) return false;
  }
  return true;
}
function shot(sim: Sim, o: Omit<Shot, 'id' | 'hit' | 'age'>) { sim.shots.push({ id: sim.nextId++, hit: [], age: 0, ...o }); }
/** PINTSIZE's water shot: straight at the aimed foe's body (or level ahead), fast; `full` pierces everything in the line */
function lance(sim: Sim, m: Move, range: number, dmg: number, full: boolean, bounce = 0) {
  const b = sim.p.b, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), t = sim.aimTarget(range);
  const ox = b.x + fx * 0.06, oy = b.y + (bounce ? 0.16 : 0.07), oz = b.z + fz * 0.06;
  let dx = fx, dy = 0.02, dz = fz;
  if (bounce) dy = 0.004;
  if (t && !bounce) { dx = t.b.x - ox; dy = t.b.y + Math.min(1.1, t.b.h * 0.55) - oy; dz = t.b.z - oz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; b.yaw = Math.atan2(dx, dz); }
  const sp = 34;
  shot(sim, { kind: 'lance', x: ox, y: oy, z: oz, vx: dx * sp, vy: dy * sp, vz: dz * sp, g: 0, r: full ? 0.3 : 0.2, life: Math.ceil(range / sp * 60) + 2, dmg, stagger: full ? 30 : 6, hk: full ? 'heavy' : 'light', push: full ? 6 : 1, armor: full, pierce: full, big: full, move: m.id, bounce });
  sim.emit('lance', { x: ox, y: oy, z: oz, dx, dy, dz, full });
}
function bubbleShot(sim: Sim, yaw: number, move: string) {
  const b = sim.p.b, dx = Math.sin(yaw), dz = Math.cos(yaw);
  const t = sim.aimTarget(16), ty = t ? t.b.y + Math.min(1.1, t.b.h * 0.6) : b.y + 1.2, oy = b.y + 1.25, d = t ? Math.max(1, Math.hypot(t.b.x - b.x, t.b.z - b.z)) : 10;
  shot(sim, { kind: 'bubble', x: b.x + dx * 0.6, y: oy, z: b.z + dz * 0.6, vx: dx * 17, vy: (ty - oy) / d * 17, vz: dz * 17, g: 0, r: 0.28, life: 50, dmg: 3, stagger: 5, hk: 'light', push: 0.4, move });
}
export function stickBubble(sim: Sim, e: Enemy, dmg: number) {
  sim.bubbles.push({ e: e.id, f: sim.frame + 360, dmg, x: e.b.x, y: e.b.y + e.b.h * 0.6, z: e.b.z, big: false, stick: true, chain: true, ox: (((e.id * 7 + sim.bubbles.length * 13) % 9) - 4) * 0.09, oy: (((sim.bubbles.length * 5) % 7) - 3) * 0.12 });
}
/** set every waiting bubble off: a ripple outwards from the clap (2 f per 1.5 m), and each burst sets off its neighbours */
export function chainPop(sim: Sim, all = false) {
  const b = sim.p.b;
  for (const u of sim.bubbles) { u.chain = true; u.armed = true; u.f = Math.min(u.f, sim.frame + 1 + (all ? 0 : Math.round(Math.hypot(u.x - b.x, u.z - b.z) / 1.5) * 2)); }
}
function stoneBlock(sim: Sim, x: number, z: number, half: number, h: number, life: number) {
  sim.boxes.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, top: h, kind: 'stone', life, dyn: true, born: sim.frame, id: sim.nextId++ });
}
function smashBox(sim: Sim, i: number, by: string) {
  const x = sim.boxes[i];
  sim.emit('smash', { x: (x.x0 + x.x1) / 2, y: x.top / 2, z: (x.z0 + x.z1) / 2, kind: x.kind, w: x.x1 - x.x0, h: x.top, d: x.z1 - x.z0 });
  sim.boxes.splice(i, 1);
  if (x.kind === 'rubble') { const g = prop(sim, 'gate'); if (g) propOn(sim, g, by); }
}
/** (startMove) a Fault Slam aimed at a ledge keeps its aim (no turning to a foe): it is building a ramp */
export function keepAim(sim: Sim, id: string) {
  const b = sim.p.b;
  if (id === 'u_P3' || id === 'p_V2' || id === 'p_V3' || id === 'p_A2' || id === 'p_N2') return true;
  if (id === 'b_S') { const d = sim.moveDir ?? { x: Math.sin(b.yaw), z: Math.cos(b.yaw) }; if (ledgeAhead(sim, b.x, b.z, d.x, d.z)) return true; }
  return false;
}
/** a ledge (a box 2.2 to 4.6 m high) the fault line runs into within 10 m: the face and where the ramp goes */
function ledgeAhead(sim: Sim, x: number, z: number, dx: number, dz: number): { box: Box; d: number } | null {
  for (let d = 1.5; d < 10; d += 0.25) {
    const px = x + dx * d, pz = z + dz * d;
    for (const bx of sim.boxes) if (!bx.kind && bx.bottom === undefined && bx.top > 2.2 && bx.top < 4.7 && px > bx.x0 - 0.3 && px < bx.x1 + 0.3 && pz > bx.z0 - 0.3 && pz < bx.z1 + 0.3) return { box: bx, d };
  }
  return null;
}
/** a stone ramp of 0.42 m steps from (x, z) up to the face of the ledge box, along the face's outward axis */
function buildRamp(sim: Sim, x: number, z: number, ledge: Box) {
  const cx = clamp(x, ledge.x0, ledge.x1), cz = clamp(z, ledge.z0, ledge.z1);
  const ox = x - cx, oz = z - cz, alongX = Math.abs(ox) > Math.abs(oz);
  const n = Math.ceil(ledge.top / 0.42), depth = 0.55, half = 0.85;
  for (let i = 0; i < n; i++) {
    const top = Math.min(ledge.top, (n - i) * 0.42), off = i * depth;
    if (alongX) { const s = Math.sign(ox) || 1, fx0 = s > 0 ? ledge.x1 : ledge.x0; const a = fx0 + s * off, c = fx0 + s * (off + depth); sim.boxes.push({ x0: Math.min(a, c), x1: Math.max(a, c), z0: clamp(z, ledge.z0 + half, ledge.z1 - half) - half, z1: clamp(z, ledge.z0 + half, ledge.z1 - half) + half, top, kind: 'ramp', life: 900, dyn: true, born: sim.frame + i * 2, id: sim.nextId++ }); }
    else { const s = Math.sign(oz) || 1, fz0 = s > 0 ? ledge.z1 : ledge.z0; const a = fz0 + s * off, c = fz0 + s * (off + depth); sim.boxes.push({ x0: clamp(x, ledge.x0 + half, ledge.x1 - half) - half, x1: clamp(x, ledge.x0 + half, ledge.x1 - half) + half, z0: Math.min(a, c), z1: Math.max(a, c), top, kind: 'ramp', life: 900, dyn: true, born: sim.frame + i * 2, id: sim.nextId++ }); }
  }
  sim.emit('ramp', { x: cx, z: cz, n });
}
function nearestWall(sim: Sim, b: Body) {
  const A = 18; let best = { x: b.x, z: A, d: A - b.z };
  for (const c of [{ x: b.x, z: -A, d: b.z + A }, { x: A, z: b.z, d: A - b.x }, { x: -A, z: b.z, d: b.x + A }]) if (c.d < best.d) best = c;
  for (const x of sim.boxes) { if (x.bottom !== undefined) continue; const px = clamp(b.x, x.x0, x.x1), pz = clamp(b.z, x.z0, x.z1), d = Math.hypot(px - b.x, pz - b.z); if (d < best.d && d > 0.3) best = { x: px, z: pz, d }; }
  return best;
}
/** an area hit centred on (x, z): every foe inside takes it once (remote: the player does not freeze) */
function aoe(sim: Sim, x: number, z: number, r: number, h: Partial<Hit>, m: Move, self: boolean) {
  for (const e of sim.enemies) { if (e.state === 'dead' || Math.hypot(e.b.x - x, e.b.z - z) > r + e.b.r || e.b.y > 3.5) continue; sim.applyHitToEnemy(e, m, H(h), { x, z, remote: !self }); }
}
function gust(sim: Sim, x: number, z: number, yaw: number, range: number, cosHalf: number, m: Move) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const inCone = (px: number, pz: number, extra = 0) => { const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz); return d < range + extra && d > 0.01 && (dx * fx + dz * fz) / d > cosHalf; };
  for (const e of sim.enemies) {
    if (e.state === 'dead' || !inCone(e.b.x, e.b.z, e.b.r) || e.b.y > 5) continue;
    sim.applyHitToEnemy(e, m, H({ dmg: 3, stagger: 9, kind: 'heavy', push: 12 }), { x, z, remote: true });
    if (e.state !== 'stuck') { e.state = 'air'; e.st = 0; e.atk = null; e.b.ground = false; e.b.vy = Math.max(e.b.vy, 4.5); e.wallArmed = 34; const dx = e.b.x - x, dz = e.b.z - z, d = Math.hypot(dx, dz) || 1; e.b.vx = dx / d * 13; e.b.vz = dz / d * 13; }
  }
  for (const q of sim.projs) if (!q.reflected && inCone(q.x, q.z)) { q.reflected = true; q.vx = fx * 16; q.vz = fz * 16; q.life = 60; sim.emit('blowback', { x: q.x, y: q.y, z: q.z }); }
  const v = prop(sim, 'vane'); if (v && !v.on && inCone(v.x, v.z, 2.5)) propOn(sim, v, 'airmail');
  sim.emit('gust', { x, z, yaw, range });
}
function bestAnchor(sim: Sim, range: number, needLand: boolean): Anchor | null {
  const b = sim.p.b; let best: Anchor | null = null, bs = 1e9;
  for (const a of sim.anchors) {
    if (needLand && !a.land) continue;
    const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > range || a.y < b.y + 2) continue;
    const s = d * (facing(b, a.x, a.z, 0.2) ? 1 : 2.5) - (a.land ? 2 : 0);
    if (s < bs) { bs = s; best = a; }
  }
  return best;
}
export function startSwing(sim: Sim, a: Anchor, zip: boolean) {
  const p = sim.p, b = p.b;
  p.pw.swing = { ax: a.x, ay: a.y, az: a.z, len: Math.max(2.5, Math.hypot(a.x - b.x, a.y - b.y - 1.2, a.z - b.z)), f: 0, zip, land: a.land };
  if (b.ground) { b.vy = 6; b.ground = false; b.y += 0.05; }
  p.state = 'swing'; p.st = 0; p.move = null;
  sim.emit('lineswing', { x: a.x, y: a.y, z: a.z, zip });
}

// ------------------------------------------------------------------ per-step updates (called from Sim.step)
export function updatePowers(sim: Sim) {
  const p = sim.p, ps = p.pw;
  for (let i = 0; i < 4; i++) if (ps.cd[i] > 0 && p.freeze <= 0) ps.cd[i]--;
  // U-TURN's boiler cools 1 heat every 0.5 s once it has not fired for 1.5 s
  ps.heatT++; if (ps.vent > 0) ps.vent--; else if (ps.heatT > 90 && ps.heatT % 30 === 0 && ps.heat > 0) ps.heat--;
  if (ps.armourT > 0) ps.armourT--;
  if (ps.counterQ > 0 && !(p.move?.bank)) ps.counterQ--;
  if (sim.eSlow > 0) sim.eSlow--;
  if (p.b.ground) { ps.hops = 0; ps.airHop = true; }
  // PINTSIZE: hidden while it stands in its own mist; the counter it is owed after a parry; the wall crawl
  if (ps.hidden > 0) ps.hidden--;
  for (const k of Object.keys(ps.pins)) { const id = Number(k); if (--ps.pins[id] <= 0) delete ps.pins[id]; }
  if (p.form === 'pintsize') {
    // (mutation) Morning Dew: the orb fills by itself, a charge every 2 s
    if (sim.muts.has('pintsize:M3') && ps.orb < 6 && ++ps.dewT >= 120) { ps.dewT = 0; ps.orb++; sim.emit('harvest', { n: ps.orb, x: p.b.x, y: p.b.y, z: p.b.z, wet: false, dew: true }); }
    // Keyhole: walking into one starts the crawl (only PINTSIZE fits)
    if (p.state === 'free' && p.b.ground && sim.moveDir && ps.ride < 0) {
      const kh = sim.props.find((q) => q.kind === 'keyhole' && Math.hypot(q.x - p.b.x, q.z - p.b.z) < 0.55 && q.t > 60 && (q.x - p.b.x) * sim.moveDir!.x + (q.z - p.b.z) * sim.moveDir!.z > 0);
      if (kh && sim.startMove('p_N1')) { ps.hole = kh.id; sim.emit('power', { form: 'pintsize', slot: -1, move: 'p_N1', name: 'Keyhole' }); }
    }
    if (sim.zones.some((z) => z.kind === 'mist' && Math.hypot(p.b.x - z.x, p.b.z - z.z) < z.r)) ps.hidden = 12;
    if (ps.kT >= 0 && (p.state === 'guard' || p.state === 'free') && p.freeze <= 0) { if (sim.enemyById(ps.kT)) { sim.startMove('p_K'); sim.emit('toosmall', { id: ps.kT }); } else ps.kT = -1; }
    if (p.state === 'free' && sim.moveDir && ps.ride < 0) {
      const bb = p.b, d = sim.moveDir;
      for (const x of sim.boxes) {
        if (x.bottom !== undefined || x.top <= bb.y + 0.02 || bb.x < x.x0 - 0.16 || bb.x > x.x1 + 0.16 || bb.z < x.z0 - 0.16 || bb.z > x.z1 + 0.16) continue;
        const cx = clamp(bb.x, x.x0, x.x1), cz = clamp(bb.z, x.z0, x.z1), nx = bb.x - cx, nz = bb.z - cz, nl = Math.hypot(nx, nz);
        if (nl > 0.001 && (d.x * nx + d.z * nz) / nl > -0.4) continue; // not pushing into this face
        bb.vy = 0; bb.y = Math.min(x.top + 0.01, bb.y + 1.9 * DT + (bb.ground ? 0.03 : 0) + 25 * DT * DT); bb.ground = false;
        if (bb.y >= x.top) { bb.x = clamp(bb.x + d.x * 0.2, x.x0 + 0.06, x.x1 - 0.06); bb.z = clamp(bb.z + d.z * 0.2, x.z0 + 0.06, x.z1 - 0.06); bb.y = x.top; sim.emit('crawltop', { x: bb.x, y: bb.y, z: bb.z }); }
        else if (sim.frame % 8 === 0) sim.emit('crawl', { x: bb.x, y: bb.y, z: bb.z });
        break;
      }
    }
  } else if (ps.ride >= 0) ps.ride = -1;
  // AIRMAIL's catch: the foe hangs under it; dropped when it lands, is hit, or after 3 s
  if (ps.carry >= 0) {
    const e = sim.enemyById(ps.carry); ps.carryT++;
    if (!e || p.form !== 'airmail' || p.state === 'hitstun' || p.state === 'down' || ps.carryT > 180 || (p.b.ground && ps.carryT > 20)) dropCarry(sim, 'drop');
    else { const fx = Math.sin(p.b.yaw), fz = Math.cos(p.b.yaw); e.b.x = p.b.x + fx * 0.75; e.b.z = p.b.z + fz * 0.75; e.b.y = Math.max(0.05, p.b.y - e.b.h - 0.12); e.b.vx = p.b.vx; e.b.vz = p.b.vz; e.b.vy = 0; e.state = 'air'; e.st = 0; e.b.ground = false; }
  }
  // safe ground (for the water): the last dry place the player stood
  const b = p.b;
  if (b.ground && !inWater(sim, b.x, b.z)) ps.safe = { x: b.x, z: b.z };
  if (b.ground && b.y < 0.08 && inWater(sim, b.x, b.z) && p.state !== 'swing') {
    if (p.form === 'rush' && p.speed > 0.5 && Math.hypot(b.vx, b.vz) > 6) { if (sim.frame % 4 === 0) sim.emit('waterrun', { x: b.x, z: b.z }); }
    else {
      sim.emit('dunk', { x: b.x, z: b.z, who: 'player' });
      const k = bank(sim, b.x, b.z); b.x = k.x; b.z = k.z; b.vx = b.vz = 0; p.hp = Math.max(1, p.hp - 4); p.state = 'free'; p.move = null;
    }
  }
  updateShots(sim); updateZones(sim); updateTethers(sim); updateEchoes(sim); updateBoxes(sim);
  for (const pr of sim.props) pr.t++;
  // the relay flag and the beacon: be there
  for (const pr of sim.props) if (!pr.on && (pr.kind === 'beacon' || pr.kind === 'flag') && Math.hypot(pr.x - b.x, pr.z - b.z) < 1.6 && Math.abs(b.y - pr.y) < 0.6) propOn(sim, pr, p.form);
}

export function dropCarry(sim: Sim, why: string) {
  const ps = sim.p.pw, e = sim.enemyById(ps.carry);
  if (e) { e.sx.carry = false; e.sx.dropH = e.b.y; e.state = 'air'; e.st = 0; e.b.vy = -4; e.lastHitKind = 'spike'; e.combo.dropped = false; e.combo.gb = false; sim.emit('drop', { id: e.id, h: e.b.y, why }); }
  ps.carry = -1; ps.carryT = 0;
}

function updateShots(sim: Sim) {
  const p = sim.p;
  for (const s of sim.shots) {
    s.age++; s.life--;
    if (s.kind === 'quake') {
      s.x += s.vx * DT; s.z += s.vz * DT;
      if (s.age % 2 === 0) sim.emit('quaketrail', { x: s.x, z: s.z, dx: s.vx / 15, dz: s.vz / 15 });
      if (Math.abs(s.x) > 17.5 || Math.abs(s.z) > 17.5 || sim.boxes.some((x) => !x.kind && s.x > x.x0 && s.x < x.x1 && s.z > x.z0 && s.z < x.z1)) s.life = Math.min(s.life, 0);
    } else {
      s.vy -= s.g * DT; s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT;
    }
    // enemies
    for (const e of sim.enemies) {
      if (s.life <= 0 && s.kind !== 'quake') break;
      if (e.state === 'dead' || s.hit.includes(e.id) || s.kind === 'flask' || s.kind === 'web') continue;
      const inR = s.kind === 'quake' ? Math.hypot(e.b.x - s.x, e.b.z - s.z) < s.r + e.b.r && e.b.y < 1.2 : sphereBody(s.x, s.y, s.z, s.r, e.b);
      if (!inR) continue;
      s.hit.push(e.id);
      shotHit(sim, s, e);
      if (!s.pierce) { s.life = 0; break; }
    }
    if (s.life <= 0 && s.kind !== 'quake') continue;
    // props hit by a shot
    if (s.kind !== 'quake' && s.kind !== 'web' && s.kind !== 'flask') {
      const gong = prop(sim, 'gong'); if (gong && !gong.on && Math.hypot(s.x - gong.x, s.y - gong.y, s.z - gong.z) < 1.0 + s.r) { propOn(sim, gong, p.form); if (s.kind !== 'boulder') s.life = 0; }
      const valve = prop(sim, 'valve'); if (valve && !valve.on && s.kind === 'steam' && s.ammo === 'steam' && Math.hypot(s.x - valve.x, s.y - valve.y, s.z - valve.z) < 1.1 + s.r) { propOn(sim, valve, 'uturn'); s.life = 0; }
    }
    // the world: boxes, walls, the floor
    if (s.kind !== 'quake') {
      let hitBox = -1;
      for (let i = 0; i < sim.boxes.length; i++) { const x = sim.boxes[i]; if (s.x > x.x0 - s.r && s.x < x.x1 + s.r && s.z > x.z0 - s.r && s.z < x.z1 + s.r && s.y < x.top + s.r && s.y > (x.bottom ?? -1) - s.r) { hitBox = i; break; } }
      const wall = Math.abs(s.x) > 17.8 || Math.abs(s.z) > 17.8;
      if ((hitBox >= 0 || wall) && (s.bounce ?? 0) > 0 && s.y > s.r * 0.5) {
        // (Bank Shot) off the wall: back to where it was, the axis it ran into flips, then it leans to the nearest foe ahead
        const px = s.x - s.vx * DT, pz = s.z - s.vz * DT, bx = hitBox >= 0 ? sim.boxes[hitBox] : null;
        const flipX = bx ? (px <= bx.x0 - s.r || px >= bx.x1 + s.r) : Math.abs(s.x) > 17.8;
        if (flipX) s.vx = -s.vx; else s.vz = -s.vz;
        s.x = px; s.y -= s.vy * DT; s.z = pz; s.bounce!--; s.life += 24; s.hit = [];
        const sp = Math.hypot(s.vx, s.vy, s.vz) || 1; let best: Enemy | null = null, bc = 0.5;
        for (const e of sim.enemies) { if (e.state === 'dead' || e.kind === 'statue') continue; const ex = e.b.x - s.x, ez = e.b.z - s.z, el = Math.hypot(ex, ez) || 1; const c = (ex * s.vx + ez * s.vz) / (el * (Math.hypot(s.vx, s.vz) || 1)); if (c > bc && el < 26) { bc = c; best = e; } }
        if (best) { const ex = best.b.x - s.x, ey = best.b.y + Math.min(1.1, best.b.h * 0.55) - s.y, ez = best.b.z - s.z, el = Math.hypot(ex, ey, ez) || 1; s.vx = ex / el * sp; s.vy = ey / el * sp; s.vz = ez / el * sp; }
        sim.emit('bankshot', { x: s.x, y: s.y, z: s.z, dx: s.vx / sp, dy: s.vy / sp, dz: s.vz / sp, left: s.bounce });
        continue;
      }
      if (hitBox >= 0 || wall || s.y <= s.r * 0.5) {
        if (s.kind === 'boulder' && hitBox >= 0 && sim.boxes[hitBox].kind === 'rubble') smashBox(sim, hitBox, 'brawn');
        s.life = 0;
        landShot(sim, s, s.y <= s.r * 0.5 && hitBox < 0);
      }
    }
    if (s.life <= 0 && s.kind === 'quake') {
      // the end of a fault line: a ramp to the ledge it ran into, or a stone wall across its path
      if (s.ramp) buildRamp(sim, s.x - s.vx / 15 * 0.6, s.z - s.vz / 15 * 0.6, s.ramp);
      else if (Math.abs(s.x) < 17 && Math.abs(s.z) < 17) {
        const dx = s.vx / 15, dz = s.vz / 15, rx = dz, rz = -dx;
        // (GPU look at the reels: walls piled up into a yard of black blocks) the walls of at most two raisings stand (the
        // walls one move raises in the same frame are one raising): a third crumbles the oldest. A shorter life for every
        // wall changed where foes fall in the fight tests; this only clears a crowded yard.
        const walls = sim.boxes.filter((x) => x.kind === 'stone' && x.life !== undefined && x.life > 1 && x.x1 - x.x0 < 1.2 && x.born !== sim.frame);
        const raised = [...new Set(walls.map((x) => x.born ?? 0))].sort((p, q) => p - q);
        for (const x of walls) if (raised.length >= 2 && (x.born ?? 0) < raised[raised.length - 1]) x.life = 1;
        for (const [k, h] of [[-1, 2.2], [0, 2.5], [1, 2.1]] as [number, number][]) stoneBlock(sim, s.x + rx * k * 0.95, s.z + rz * k * 0.95, 0.5, h, 600);
        sim.emit('wall', { x: s.x, z: s.z });
      }
    }
    if (s.life <= 0 && s.kind !== 'quake' && s.age < 2) continue;
  }
  sim.shots = sim.shots.filter((s) => s.life > 0);
}
function landShot(sim: Sim, s: Shot, floor: boolean) {
  const p = sim.p;
  if (s.kind === 'flask') {
    if (inWater(sim, s.x, s.z) && s.ammo === 'foam') { sim.boxes.push({ x0: s.x - 1.5, x1: s.x + 1.5, z0: s.z - 1.5, z1: s.z + 1.5, top: 0.3, kind: 'foam', life: 900, dyn: true, born: sim.frame, id: sim.nextId++ }); sim.emit('raft', { x: s.x, z: s.z }); return; }
    sim.zones.push({ id: sim.nextId++, kind: 'puddle', x: s.x, z: s.z, r: 2.3, life: 300, max: 300, ammo: s.ammo, catches: 0, vx: 0, vz: 0, seen: [] });
    sim.emit('splash', { x: s.x, z: s.z, ammo: s.ammo });
    return;
  }
  if (s.kind === 'web') { sim.zones.push({ id: sim.nextId++, kind: 'web', x: s.x, z: s.z, r: 2.2, life: 480, max: 480, catches: 0, vx: 0, vz: 0, seen: [] }); sim.emit('web', { x: s.x, z: s.z }); return; }
  if (s.boom) { aoe(sim, s.x, s.z, s.boom, { dmg: 8, stagger: 12, kind: 'heavy', push: 7, armor: true, fx: s.ammo ? 'ammo' : undefined }, MOVES[s.move], false); }
  sim.emit('shotend', { kind: s.kind, x: s.x, y: Math.max(0.1, s.y), z: s.z, big: !!s.big, ammo: s.ammo, floor, boom: s.boom ?? 0 });
  void p;
}
function shotHit(sim: Sim, s: Shot, e: Enemy) {
  const m = MOVES[s.move];
  const src = { x: s.x - s.vx * 0.04, z: s.z - s.vz * 0.04, remote: true };
  if (s.kind === 'glue') {
    // the yank: in and up, ready to juggle
    tetherFx(sim, 'yank', -1, e.id, 0, 0, 0, 14);
    sim.applyHitToEnemy(e, m, H({ dmg: s.dmg, stagger: s.stagger, kind: 'heavy', push: 0 }), src);
    const b = sim.p.b, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const tx = b.x + fx * 1.5, tz = b.z + fz * 1.5, gA = G * 0.6, vy = launchV(gA, Math.max(0.6, 2.0 - e.b.y)), T = 2 * vy / gA;
    if (!(e.kind === 'shell' && e.shield && Math.cos(e.b.yaw - Math.atan2(b.x - e.b.x, b.z - e.b.z)) > 0.3) || true) {
      e.state = 'air'; e.st = 0; e.atk = null; e.b.ground = false; e.combo.dropped = false; e.combo.w = 0;
      e.b.vy = vy; e.b.vx = (tx - e.b.x) / (T * 0.55); e.b.vz = (tz - e.b.z) / (T * 0.55); e.sx.float = 8;
      sim.emit('yank', { id: e.id });
    }
    return;
  }
  if (s.kind === 'bubble') {
    sim.applyHitToEnemy(e, m, H({ dmg: s.dmg, stagger: s.stagger, kind: 'light', push: s.push }), src);
    if (sim.bubbles.filter((u) => u.e === e.id && u.stick).length < 5) stickBubble(sim, e, 6);
    sim.emit('stick', { id: e.id, x: s.x, y: s.y, z: s.z });
    return;
  }
  if (s.kind === 'lance' || s.kind === 'drop') {
    // the Mott rule: patience scores. A foe caught winding up, already reeling, or shot in the back takes three times the lance
    const v = Math.hypot(s.vx, s.vz) || 1, back = (s.vx * Math.sin(e.b.yaw) + s.vz * Math.cos(e.b.yaw)) / v > 0.35;
    // (mutations) Pin Point: x4, and the weak point stays marked 5 s (every lance on a marked foe is a weak-point hit);
    // Fog Sense: inside PINTSIZE's fog every foe's weak point shows
    const pw = sim.p.pw, m1 = sim.muts.has('pintsize:M1'), fog = sim.muts.has('pintsize:M2') && sim.zones.some((z) => z.kind === 'mist' && Math.hypot(e.b.x - z.x, e.b.z - z.z) < z.r);
    const weak = s.kind === 'lance' && s.vy > -20 && (e.state === 'windup' || e.state === 'stun' || e.state === 'stuck' || e.state === 'broken' || e.dizzy > 0 || back || fog || (pw.pins[e.id] ?? 0) > 0);
    if (weak && m1) { pw.pins[e.id] = 300; sim.emit('pin', { id: e.id }); }
    e.sx.wet = Math.max(e.sx.wet, 300);
    if (weak) { sim.emit('weak', { id: e.id, x: s.x, y: s.y, z: s.z, back }); sim.setSlowmo(0.22, 0.3); } // the shot that was waited for: the world slows on it
    else if (s.big && s.hit.length === 1) sim.setSlowmo(0.18, 0.35);
    sim.applyHitToEnemy(e, m, H({ dmg: s.dmg * (weak ? (m1 ? 4 : 3) : 1), stagger: weak ? Math.max(24, s.stagger * 3) : s.stagger, kind: weak && s.hk === 'light' ? 'heavy' : s.hk, push: weak ? Math.max(4, s.push) : s.push, armor: s.armor || weak, guardBreak: weak && back }), src);
    if (!s.pierce) sim.emit('shotend', { kind: s.kind, x: s.x, y: s.y, z: s.z, big: !!s.big, floor: false, boom: 0, weak });
    return;
  }
  sim.applyHitToEnemy(e, m, H({ dmg: s.dmg, stagger: s.stagger, kind: s.hk, push: s.push, launch: s.launch, armor: s.armor, fx: s.fx, juggle: s.kind === 'quake' ? 1 : undefined }), src);
  if (s.kind === 'quake' && e.state === 'air') { e.b.vy = Math.max(e.b.vy, launchV(G * 0.6, 2.2)); }
  if (s.kind === 'boulder' || s.kind === 'steam') { s.life = 0; landShot(sim, s, false); }
}
function sphereBody(x: number, y: number, z: number, r: number, b: Body) {
  const cy = clamp(y, b.y + b.r * 0.5, b.y + b.h - b.r * 0.5);
  return (x - b.x) ** 2 + (y - cy) ** 2 + (z - b.z) ** 2 < (r + b.r) ** 2;
}

function updateZones(sim: Sim) {
  const p = sim.p, b = p.b;
  for (const z of sim.zones) {
    z.life--; z.x += z.vx * DT; z.z += z.vz * DT;
    const k = z.max - z.life;
    for (const e of sim.enemies) {
      if (e.state === 'dead' || e.sx.carry) continue;
      const d = Math.hypot(e.b.x - z.x, e.b.z - z.z);
      if (z.kind === 'puddle') {
        if (d > z.r || !e.b.ground) continue;
        if (z.ammo === 'foam' && !z.seen.includes(e.id)) { z.seen.push(e.id); lockE(sim, e, 150, 'foam'); sim.emit('freeze', { id: e.id }); }
        if (z.ammo === 'tar') e.sx.slow = Math.max(e.sx.slow, 120);
        if (z.ammo === 'steam') { e.sx.burn = Math.max(e.sx.burn, 90); }
      } else if (z.kind === 'mist') {
        continue; // the fog hides PINTSIZE (updatePowers); it does nothing to a foe's body
      } else if (z.kind === 'web') {
        if (d > z.r || z.catches >= 3 || z.seen.includes(e.id) || e.b.y > 0.6) continue;
        z.seen.push(e.id); z.catches++; lockE(sim, e, 150, 'glue'); sim.emit('caught', { id: e.id, x: e.b.x, z: e.b.z });
        if (z.catches >= 3) z.life = Math.min(z.life, 40);
      } else if (z.kind === 'updraft') {
        if (d > z.r + e.b.r) continue;
        if (e.state !== 'air') { e.state = 'air'; e.st = 0; e.atk = null; e.b.ground = false; e.combo.dropped = false; e.combo.w = Math.max(0, e.combo.w - 2); if (sim.attackToken === e.id) sim.attackToken = -1; }
        e.b.vy = (3.0 + Math.sin(k * 0.1 + e.id) * 0.2 - e.b.y) * 4; e.b.vx *= 0.85; e.b.vz *= 0.85; e.sx.float = 3;
      } else if (z.kind === 'tornado') {
        if (d > z.r) continue;
        if (e.state !== 'air') { e.state = 'air'; e.st = 0; e.atk = null; e.b.ground = false; if (sim.attackToken === e.id) sim.attackToken = -1; }
        e.combo.dropped = false;
        // swallowed: spiral in to a ring round the funnel, rising
        const a = Math.atan2(e.b.x - z.x, e.b.z - z.z) + 0.16, rr = Math.max(1.1, d - 0.12), hy = 1.2 + Math.min(2.6, k * 0.03) + Math.sin(a * 2) * 0.3;
        e.b.vx = (z.x + Math.sin(a) * rr - e.b.x) / DT * 0.35; e.b.vz = (z.z + Math.cos(a) * rr - e.b.z) / DT * 0.35; e.b.vy = (hy - e.b.y) * 6; e.sx.float = 3;
        if (k % 15 === 0) sim.applyHitToEnemy(e, MOVES.a_SUP, H({ dmg: 3, stagger: 4, kind: 'light', push: 0, juggle: 0 }), { x: z.x, z: z.z, remote: true });
      }
    }
    // zones that move the player: an updraft lifts whoever stands in it
    if (z.kind === 'updraft' && Math.hypot(b.x - z.x, b.z - z.z) < z.r && p.state !== 'swing') { b.vy = Math.max(b.vy, 6.5); b.ground = false; if (k % 6 === 0) sim.emit('ride', {}); }
    if (z.kind === 'tornado' && k % 4 === 0) sim.emit('twister', { x: z.x, z: z.z, k });
  }
  sim.zones = sim.zones.filter((z) => z.life > 0);
}

function updateTethers(sim: Sim) {
  for (const t of sim.tethers) {
    t.t++;
    if (t.kind === 'tie') {
      const a = sim.enemyById(t.a), c = sim.enemyById(t.b);
      if (!a || !c) { t.t = t.max; continue; }
      if (t.t === 26 && !t.yanked) {
        t.yanked = true; const mx = (a.b.x + c.b.x) / 2, mz = (a.b.z + c.b.z) / 2;
        for (const e of [a, c]) { const dx = mx - e.b.x, dz = mz - e.b.z, d = Math.hypot(dx, dz) || 1; e.state = 'air'; e.st = 0; e.atk = null; e.sx.lock = 0; e.b.ground = false; e.combo.dropped = false; e.b.vy = launchV(G * 0.6, 0.5); e.b.vx = dx / d * 17; e.b.vz = dz / d * 17; }
        sim.emit('yanktie', {});
      }
      if (t.yanked && Math.hypot(a.b.x - c.b.x, a.b.z - c.b.z) < a.b.r + c.b.r + 0.35) {
        for (const e of [a, c]) { sim.applyHitToEnemy(e, MOVES.g_P2, H({ dmg: 14, stagger: 24, kind: 'heavy', push: 2, armor: true }), { x: (a.b.x + c.b.x) / 2, z: (a.b.z + c.b.z) / 2, remote: true }); e.state = 'stun'; e.stun = 60; e.st = 0; }
        sim.emit('crash', { x: (a.b.x + c.b.x) / 2, y: 1, z: (a.b.z + c.b.z) / 2 }); t.t = t.max;
      }
    } else if (t.kind === 'wall') {
      const a = sim.enemyById(t.a); if (!a) { t.t = t.max; continue; }
      if (t.t === 24) { const dx = t.x - a.b.x, dz = t.z - a.b.z, d = Math.hypot(dx, dz) || 1; a.state = 'air'; a.st = 0; a.atk = null; a.sx.lock = 0; a.b.ground = false; a.combo.dropped = false; a.b.vy = launchV(G * 0.6, 0.5); a.b.vx = dx / d * 18; a.b.vz = dz / d * 18; a.wallArmed = 40; a.combo.wb = true; sim.emit('yanktie', {}); }
    }
  }
  for (const e of sim.enemies) if (e.sx.tie > 0) e.sx.tie--;
  sim.tethers = sim.tethers.filter((t) => t.t < t.max);
}
function updateEchoes(sim: Sim) {
  for (const k of sim.echoes) {
    if (k.f !== sim.frame) continue;
    const e = sim.enemyById(k.e); if (!e) continue;
    sim.applyHitToEnemy(e, MOVES.r_S, H({ dmg: 8, stagger: 14, kind: 'heavy', push: 3, back: true }), { x: e.b.x - k.dx * 1.2, z: e.b.z - k.dz * 1.2, remote: true });
    sim.emit('echo', { id: e.id, x: e.b.x - k.dx * 0.9, y: e.b.y, z: e.b.z - k.dz * 0.9, yaw: Math.atan2(k.dx, k.dz) });
  }
  sim.echoes = sim.echoes.filter((k) => k.f > sim.frame);
}
function updateBoxes(sim: Sim) {
  for (const x of sim.boxes) if (x.life !== undefined) { x.life--; if (x.life === 0) sim.emit('crumble', { x: (x.x0 + x.x1) / 2, y: x.top / 2, z: (x.z0 + x.z1) / 2, kind: x.kind, w: x.x1 - x.x0, h: x.top, d: x.z1 - x.z0 }); }
  sim.boxes = sim.boxes.filter((x) => x.life === undefined || x.life > 0);
}

/** statuses ticking on an enemy each step; returns the enemy's time scale this step (slow and Overclock) */
export function enemyStatus(sim: Sim, e: Enemy): number {
  const s = e.sx;
  if (s.slow > 0) s.slow--;
  if (s.float > 0) s.float--;
  if (s.burn > 0) {
    s.burn--; s.burnT++;
    if (s.burnT % 30 === 0) { e.hp -= s.slow > 0 ? 4 : 2; e.hitFlash = 3; e.stagger = Math.min(e.staggerMax - 1, e.stagger + 2); sim.emit('burn', { id: e.id, x: e.b.x, y: e.b.y + e.b.h * 0.6, z: e.b.z }); if (e.hp <= 0 && e.state !== 'air') sim.kill(e); }
  }
  if (e.state === 'stuck' && s.lock > 0) { s.lock--; if (s.lock === 0) { e.state = 'idle'; e.st = 0; s.lockFx = ''; sim.emit('unlock', { id: e.id }); } }
  // knocked into the channel: dunked, hurt, hauled out on the bank
  if (e.b.ground && e.state !== 'dead' && !s.carry && inWater(sim, e.b.x, e.b.z) && e.b.y < 0.1) {
    const k = bank(sim, e.b.x, e.b.z); sim.emit('dunk', { x: e.b.x, z: e.b.z, who: 'enemy', id: e.id });
    e.hp -= 10; e.b.x = k.x; e.b.z = k.z; e.b.vx = e.b.vz = 0; e.state = 'stun'; e.st = 0; e.stun = 60; e.atk = null; s.burn = 0; s.wet = 300;
    if (e.hp <= 0) sim.kill(e);
  }
  if (s.wet > 0) s.wet--;
  let k = 1;
  if (s.slow > 0) k *= 0.5;
  if (sim.eSlow > 0) k *= 0.3;
  return k;
}

/** a status the hit leaves on the enemy */
export function applyStatus(sim: Sim, e: Enemy, fx: StatusFx, heavy: boolean) {
  const f: StatusFx = fx === 'ammo' ? sim.p.pw.ammo : fx;
  const s = e.sx;
  switch (f) {
    case 'foam': lockE(sim, e, heavy ? 150 : 90, 'foam'); sim.emit('freeze', { id: e.id }); break;
    case 'set': lockE(sim, e, 180, 'set'); break;
    case 'glue': lockE(sim, e, heavy ? 70 : 40, 'glue'); break;
    case 'tar': s.slow = Math.max(s.slow, 240); if (s.burn > 0) { s.burn = 180; sim.emit('ignite', { id: e.id }); } sim.emit('tarred', { id: e.id }); break;
    case 'steam': s.burn = Math.max(s.burn, s.slow > 0 ? 240 : 150); if (s.slow > 0) sim.emit('ignite', { id: e.id }); break;
    case 'trip': if (e.state !== 'air' && e.state !== 'dead') { e.state = 'down'; e.st = 0; e.atk = null; e.b.vx *= 0.2; e.b.vz *= 0.2; if (sim.attackToken === e.id) sim.attackToken = -1; sim.emit('trip', { id: e.id }); } break;
  }
}

/** a foe in foam or stone takes a heavy hit: the shell shatters for 1.5x */
export function shatterBonus(sim: Sim, e: Enemy, heavy: boolean): number {
  if (e.state === 'stuck' && (e.sx.lockFx === 'foam' || e.sx.lockFx === 'set') && heavy) { e.sx.lock = 0; e.state = 'stun'; e.st = 0; sim.emit('shatter', { id: e.id, x: e.b.x, y: e.b.y + e.b.h * 0.5, z: e.b.z, fx: e.sx.lockFx }); e.sx.lockFx = ''; return 1.5; }
  return 1;
}

/** the player's swing (HANGTIME) and grapple (Juno): a pendulum on a glue line, or a straight zip to the hook */
export function updateSwing(sim: Sim) {
  const p = sim.p, b = p.b, w = p.pw.swing!;
  w.f++;
  if (w.zip) {
    const tx = w.land ? w.land.x : w.ax, ty = w.land ? w.land.y + 0.05 : w.ay - 1.6, tz = w.land ? w.land.z : w.az;
    const dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, d = Math.hypot(dx, dy, dz);
    const v = Math.min(18, 6 + w.f * 1.2);
    if (d < v * DT * 1.5 || w.f > 120) { b.x = tx; b.y = ty; b.z = tz; b.vx = dx / (d || 1) * 3; b.vz = dz / (d || 1) * 3; b.vy = 2; p.state = 'free'; p.pw.swing = null; b.ground = false; sim.emit('zipdone'); return; }
    b.vx = dx / d * v; b.vy = dy / d * v; b.vz = dz / d * v; b.yaw = Math.atan2(dx, dz);
    b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; b.ground = false;
    return;
  }
  // pendulum: gravity, a push from the stick, then the line keeps it at its length
  b.vy -= G * DT;
  if (sim.moveDir) { b.vx += sim.moveDir.x * 9 * DT; b.vz += sim.moveDir.z * 9 * DT; }
  // reel in a little at the start, so the arc swings up
  if (w.f < 20) w.len = Math.max(3, w.len - 0.04);
  let nx = b.x + b.vx * DT, ny = b.y + b.vy * DT, nz = b.z + b.vz * DT;
  const hx = w.ax, hy = w.ay - 1.2, hz = w.az;
  let dx = nx - hx, dy = ny - hy, dz = nz - hz; const d = Math.hypot(dx, dy, dz);
  if (d > w.len) { dx /= d; dy /= d; dz /= d; nx = hx + dx * w.len; ny = hy + dy * w.len; nz = hz + dz * w.len; const rv = b.vx * dx + b.vy * dy + b.vz * dz; if (rv > 0) { b.vx -= dx * rv; b.vy -= dy * rv; b.vz -= dz * rv; } }
  b.x = nx; b.y = Math.max(0, ny); b.z = nz; b.ground = false;
  const hs = Math.hypot(b.vx, b.vz); if (hs > 0.5) b.yaw = Math.atan2(b.vx, b.vz);
  if (sim.take(1 /* B.L */)) { p.state = 'free'; p.pw.swing = null; b.vy += 2; sim.startMove('g_AH'); sim.emit('swingrelease', { attack: true }); return; }
  if (sim.take(8 /* B.J */) || w.f > 180 || b.y <= 0.02 || Math.abs(b.x) > 17.6 || Math.abs(b.z) > 17.6) {
    p.state = 'free'; p.pw.swing = null; b.vx *= 1.15; b.vz *= 1.15; b.vy = Math.max(b.vy, 0) + 5; p.airDodge = true; sim.emit('swingrelease', { attack: false });
  }
}

/** AIRMAIL in the air: real flight. Jump held climbs, otherwise it sails and sinks slowly; Dodge held is a fast tack */
export function flyAir(sim: Sim, tvx: number, tvz: number): boolean {
  const p = sim.p, b = p.b, ps = p.pw;
  if (p.form !== 'airmail' || b.ground) { ps.flying = false; return false; }
  ps.flying = true; ps.flyF++;
  const climb = (p.held & 8) !== 0, fast = (p.held & 16) !== 0;
  const top = 10.5;
  const vyT = climb ? (b.y < top ? 6.5 : 0) : ps.carry >= 0 ? 0.5 : -1.4;
  b.vy += (vyT - b.vy) * 0.12;
  const sp = fast ? 15 : 9.5;
  const k = Math.min(1, 26 * DT / Math.max(0.001, Math.hypot(tvx * sp - b.vx, tvz * sp - b.vz)));
  b.vx += (tvx * sp - b.vx) * k; b.vz += (tvz * sp - b.vz) * k;
  if (!sim.moveDir) { b.vx *= 0.97; b.vz *= 0.97; }
  sim.integrate(0);
  if (ps.flyF % 5 === 0) sim.emit('flywind', { x: b.x, y: b.y, z: b.z, fast });
  return true;
}

void STARTERS;
