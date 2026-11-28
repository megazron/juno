// The deterministic combat simulation: fixed 60 Hz steps, no rendering, no Math.random. Runs in the browser and in
// node (tools/feel_test.ts) alike. The view reads state and the `events` list after each step.
import { MOVE_FP, STATE_FP } from './reach.gen.ts';
import { MOVES, STARTERS, STATS, HITSTOP, HITSTUN, FORM_NAME, FORMS, moveTotal, perForm } from './moves.ts';
import { FORM_DEFS } from './formdefs.ts';
import type { FormId, Move, Hit, HitKind } from './moves.ts';
import { power0, status0, keepAim, buildYard, tryPower, powerFrame, powerDrive, updatePowers, enemyStatus, applyStatus, shatterBonus, updateSwing, flyAir, dropCarry, slotOf, startSwing } from './powers.ts';
import type { PowerState, EStatus, Shot, Zone, Tether, Prop, Anchor, Water, Echo } from './powers.ts';

export const DT = 1 / 60;
export const G = 25;            // m/s^2
export const AIR_G_SCALE = 0.6; // launched enemies fall at 0.6x
export const LAUNCH_H = 3.2;    // launcher sends the target's feet to 3.2 m
export const JUGGLE_MAX = 12;
export const BUFFER = 8;        // input buffer (player frames)
export const STRING_WINDOW = 10;// light into light: end of active to +10 f
export const DODGE_IFRAMES = 14, DODGE_PERFECT = 20, DODGE_LEN = 22;
export const ARENA = 18;        // half size of the yard (m)
export const AIR_ATTACK_G = 0.35; // gravity scale while an air attack runs (the hang)

/** S is power 1 (the old Special button); P2..P4 are the other three powers; T4..T6 pull U-TURN, HANGTIME, AIRMAIL */
export const B = { L: 1, H: 2, S: 4, J: 8, D: 16, G: 32, LOCK: 64, T1: 128, T2: 256, T3: 512, T0: 1024, SUP: 2048, P2: 4096, P3: 8192, P4: 16384, T4: 32768, T5: 65536, T6: 131072, T7: 262144 } as const;
export const POWER_BITS = [B.S, B.P2, B.P3, B.P4];
/** the form each number key calls, in key order, Juno (0) last (the keys: formdefs.ts) */
const T_BITS = [B.T0, B.T1, B.T2, B.T3, B.T4, B.T5, B.T6, B.T7];
export const FORM_KEY: [number, FormId][] = FORMS.filter((f) => FORM_DEFS[f].key > 0).sort((a, b) => FORM_DEFS[a].key - FORM_DEFS[b].key).map((f): [number, FormId] => [T_BITS[FORM_DEFS[f].key], f]).concat([[B.T0, 'human']]);

export interface InputFrame { mx: number; mz: number; held: number }
export const NO_INPUT: InputFrame = { mx: 0, mz: 0, held: 0 };

export interface Box { x0: number; x1: number; z0: number; z1: number; top: number; bottom?: number; name?: string;
  /** (powers) made or broken by a power: stone walls and ramps (BRAWNSTONE), foam rafts (U-TURN), the rubble gate; dyn: drawn by the powers view, not the level */
  kind?: 'stone' | 'ramp' | 'foam' | 'rubble'; life?: number; dyn?: boolean; born?: number; id?: number;
  /** (campaign) how the stage view dresses a level box: container, crate, kiln, chimney ... */
  look?: string }

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; r: number; h: number; ground: boolean; vyLanded?: number }

export type PState = 'free' | 'move' | 'dodge' | 'guard' | 'hitstun' | 'down' | 'transform' | 'cocoon' | 'rooted' | 'mantle' | 'wallrun' | 'slide' | 'swing';
export type EKind = 'hound' | 'varnisher' | 'shell' | 'statue' | 'kite';
export type EState = 'idle' | 'move' | 'windup' | 'attack' | 'recover' | 'stun' | 'air' | 'down' | 'getup' | 'recoil' | 'stuck' | 'broken' | 'dead';

export interface EAttack { id: string; windup: number; active: number; recover: number; dmg: number; kind: HitKind; reach: number; up: number; radius: number; dash: number; unblockable?: boolean; proj?: boolean; push: number;
  /** (campaign bosses) fan: projectiles in a spread; spin: a sweep all round the body (it turns a full circle); leap: launch speed up (m/s), the hit is a shock ring on landing; chain: repeats */
  fan?: number; spin?: boolean; leap?: number; chain?: number }
export const EATK: Record<string, EAttack> = {
  lunge: { id: 'lunge', windup: 20, active: 10, recover: 32, dmg: 10, kind: 'heavy', reach: 0.7, up: 0.5, radius: 0.75, dash: 9, push: 5 },
  nip: { id: 'nip', windup: 12, active: 4, recover: 20, dmg: 5, kind: 'light', reach: 0.9, up: 0.5, radius: 0.6, dash: 2, push: 2 },
  glob: { id: 'glob', windup: 30, active: 1, recover: 24, dmg: 4, kind: 'light', reach: 0, up: 1.1, radius: 0.35, dash: 0, proj: true, push: 0 },
  swipe: { id: 'swipe', windup: 14, active: 4, recover: 22, dmg: 5, kind: 'light', reach: 1.0, up: 1.0, radius: 0.6, dash: 1, push: 2 },
  bash: { id: 'bash', windup: 22, active: 4, recover: 28, dmg: 10, kind: 'heavy', reach: 1.2, up: 1.0, radius: 0.8, dash: 2.5, push: 5 },
  charge: { id: 'charge', windup: 36, active: 34, recover: 40, dmg: 16, kind: 'heavy', reach: 0.9, up: 1.0, radius: 0.9, dash: 9, unblockable: true, push: 8 },
  k_dive: { id: 'k_dive', windup: 24, active: 26, recover: 40, dmg: 7, kind: 'light', reach: 0, up: 0, radius: 0.7, dash: 15, push: 4 },
  // (campaign, region 1) the bosses' own attacks (campaign.ts BOSS_AI picks them per phase)
  // Gloss Alpha: the roof pounce (a shock ring where it lands), the lacquer spray (a fan), the tail whip (all round), the frenzy (three lunges)
  a_pounce: { id: 'a_pounce', windup: 30, active: 60, recover: 38, dmg: 14, kind: 'heavy', reach: 0, up: 0.4, radius: 2.6, dash: 0, leap: 8.5, push: 7 },
  a_spray: { id: 'a_spray', windup: 28, active: 1, recover: 30, dmg: 4, kind: 'light', reach: 0, up: 0.9, radius: 0.35, dash: 0, proj: true, fan: 5, push: 0 },
  a_whip: { id: 'a_whip', windup: 18, active: 10, recover: 30, dmg: 9, kind: 'heavy', reach: 0, up: 0.5, radius: 2.7, dash: 0, spin: true, push: 6 },
  a_frenzy: { id: 'a_frenzy', windup: 14, active: 10, recover: 16, dmg: 8, kind: 'heavy', reach: 0.7, up: 0.5, radius: 0.9, dash: 11, chain: 3, push: 4 },
  // Foreman Brack: the shield slam (a ground wave in front, unblockable: jump or dodge it), the rivet volley, the overtime combo
  b_slam: { id: 'b_slam', windup: 28, active: 6, recover: 34, dmg: 11, kind: 'heavy', reach: 1.8, up: 0.3, radius: 2.0, dash: 0, unblockable: true, push: 6 },
  b_rivet: { id: 'b_rivet', windup: 24, active: 1, recover: 26, dmg: 5, kind: 'light', reach: 0, up: 1.3, radius: 0.35, dash: 0, proj: true, fan: 3, push: 0 },
  b_combo: { id: 'b_combo', windup: 16, active: 5, recover: 18, dmg: 9, kind: 'heavy', reach: 1.3, up: 1.0, radius: 0.85, dash: 4, chain: 2, push: 4 },
  // Varnish Knight Corr: the lance thrust (long), the lance sweep (all round), lacquer rain (a wide fan), the knight's charge
  c_lance: { id: 'c_lance', windup: 22, active: 8, recover: 26, dmg: 12, kind: 'heavy', reach: 2.6, up: 1.2, radius: 0.6, dash: 13, push: 6 },
  c_sweep: { id: 'c_sweep', windup: 24, active: 10, recover: 30, dmg: 10, kind: 'heavy', reach: 0, up: 1.0, radius: 3.0, dash: 0, spin: true, push: 6 },
  c_rain: { id: 'c_rain', windup: 36, active: 1, recover: 30, dmg: 4, kind: 'light', reach: 0, up: 1.6, radius: 0.35, dash: 0, proj: true, fan: 7, push: 0 },
  c_charge: { id: 'c_charge', windup: 34, active: 30, recover: 38, dmg: 16, kind: 'heavy', reach: 1.2, up: 1.2, radius: 1.0, dash: 12, unblockable: true, push: 8 },
};

export interface Combo { w: number; gb: boolean; wb: boolean; otg: boolean; hits: number; dropped: boolean }

export interface Enemy {
  id: number; kind: EKind; b: Body; hp: number; hpMax: number; stagger: number; staggerMax: number; dizzy: number;
  state: EState; st: number; freeze: number; coat: number; coatMax: number; cracked: number; shield: boolean;
  atk: EAttack | null; atkHit: boolean; combo: Combo; passive: boolean; think: number; strafe: number;
  wallArmed: number; hitFlash: number; spawn: { x: number; z: number }; lastHitKind: HitKind | null; shake: number;
  stun: number; brokenT: number; hBase: number; freezeAt: number; /** frames it has stood on a ledge above the player */ perch?: number;
  /** (powers) statuses: slow, burn, foam/glue/set lock, carried, tied */
  sx: EStatus;
  /** (campaign) a boss id (campaign.ts runs its phases), body scale, how fast it thinks (1 = normal) */
  boss?: string; scale?: number; aggro?: number;
  /** (campaign bosses) the boss's attack picker (campaign.ts), the chain count left, a leap's ground speed and whether it left the ground */
  pick?: (e: Enemy, dist: number) => EAttack | null; chainN?: number; leapV?: number; airborne?: boolean;
}

export interface Proj { id: number; x: number; y: number; z: number; vx: number; vz: number; life: number; owner: number; reflected: boolean; /** (campaign) the attack that fired it (default the Varnisher's glob) */ atk?: string }
export interface Bubble { e: number; f: number; dmg: number; x: number; y: number; z: number; big: boolean;
  /** (powers) stick: rides on the foe until it pops; chain: its pop is a 1.6 m burst that sets off its neighbours; ox/oy: where on the body */
  stick?: boolean; chain?: boolean; armed?: boolean; ox?: number; oy?: number }
export interface Trap { x: number; z: number; r: number; life: number }

export type SimEvent = { t: string; [k: string]: any };

export interface Settings { parryWindow: number; warmthDrain: boolean; infiniteSpark: boolean; passive: boolean; autoRespawn: boolean; fullBeatUses: number; /** (test cheats) Juno takes no harm */ god?: boolean; /** (test cheats) any hit that lands finishes a foe */ oneHit?: boolean }

function rngNext(s: { v: number }) { // mulberry32
  let t = (s.v = (s.v + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** the take-off speed that peaks at exactly h metres under gravity g with this integrator (v updated before x) */
export function launchV(g: number, h: number) { const a = g * DT / 2; return a + Math.sqrt(a * a + 2 * g * Math.max(0, h)); }
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export class Player {
  b: Body = { x: 0, y: 0, z: 6, vx: 0, vy: 0, vz: 0, yaw: Math.PI, r: STATS.human.radius, h: STATS.human.height, ground: true };
  form: FormId = 'human';
  hp = 100; hpMax = 100;
  state: PState = 'free'; st = 0;
  move: Move | null = null; mf = 0; hitDone = new Set<string>(); hitConfirmed = false; hitFrame = -1; chargeF = 0;
  freeze = 0; clock = 0;
  buf: { b: number; c: number }[] = [];
  prevHeld = 0; held = 0;
  warmth = 120; warmthMax = 120; spark = 5; sparkMax = 5;
  frayed: Record<FormId, number> = perForm(() => 0);
  lockout = 0;
  uses: Record<FormId, number> = perForm(() => 0);
  /** (powers) cooldowns, U-TURN's reagent and heat, RUSH HOUR's glass, carries, swings */
  pw: PowerState = power0();
  /** the button that started the running move (charges and stances hold it) */
  moveBtn = 0;
  tf: { to: FormId; len: number; ctrl: number; f: number; full: boolean; skipped: boolean } | null = null;
  rt: { to: FormId; phase: 'hand' | 'cocoon' | 'enter'; f: number; fin: boolean; target: number } | null = null;
  guardTap = -999; guardF = 0; blockStun = 0;
  dodgeF = 0; dodgeDir = { x: 0, z: 0 }; perfectDodged = false; airDodge = true;
  stun = 0; rootF = 0;
  speed = 0; pace = 0;
  bank = 0; snapStreak = 0; snapGap = 0; overheat = 0;
  riposte = 0;
  combo = 0; comboT = 0; comboTarget = -1; maxCombo = 0;
  target = -1; locked = false;
  sprintF = 0; sprinting = false;
  wall: { nx: number; nz: number; f: number; up?: boolean; top?: number } | null = null;
  mantle: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; f: number; len: number } | null = null;
  slideF = 0;
  ko = 0;
  lastMove = ''; lastHitstop = 0; rtFin = false;
}

export class Sim {
  frame = 0;
  p = new Player();
  enemies: Enemy[] = [];
  projs: Proj[] = [];
  bubbles: Bubble[] = [];
  traps: Trap[] = [];
  boxes: Box[] = [];
  // (powers)
  /** (skill tree) the mutations bought, as 'form:M1' (main.ts fills it from the Knots screen) */
  muts = new Set<string>();
  shots: Shot[] = []; zones: Zone[] = []; tethers: Tether[] = []; props: Prop[] = []; anchors: Anchor[] = []; water: Water[] = []; echoes: Echo[] = [];
  /** RUSH HOUR's Overclock: frames left of the world at 30% */
  eSlow = 0;
  trialDone = false;
  frozenNow = new Set<number>(); pFrozenNow = false;
  events: SimEvent[] = [];
  slowmo = 0; slowScale = 1;
  settings: Settings = { parryWindow: 8, warmthDrain: true, infiniteSpark: false, passive: false, autoRespawn: true, fullBeatUses: 3 };
  rng = { v: 12345 };
  nextId = 1;
  attackToken = -1;
  log: string[] = [];
  /** the time scale of the enemy being updated (statuses, Overclock) */
  ets = 1;
  /** (campaign) forms the story has given Juno so far (null = all, the training yard) */
  allowed: Set<FormId> | null = null;
  /** (campaign) a boss phase can scale the damage a hit does to an enemy (steam-softened shells and the like) */
  dmgHook: ((e: Enemy, dmg: number, o: { kind: HitKind; heavy: boolean; armor: boolean; form: FormId; move: string }) => number) | null = null;

  constructor(seed = 12345) {
    this.rng.v = seed;
    // the training yard: crates to mantle, a tall wall to wall-run, a slide bar, a low step
    this.boxes = [
      { x0: -10, x1: -8, z0: -2, z1: 0, top: 1.0, name: 'crate low' },
      { x0: -10, x1: -8, z0: 0, z1: 2, top: 1.7, name: 'crate high' },
      { x0: 9, x1: 9.8, z0: -9, z1: 3, top: 3.6, name: 'run wall' },
      { x0: -3, x1: 3, z0: -15.2, z1: -14.8, top: 1.35, bottom: 0.85, name: 'slide bar' },
      { x0: -14, x1: -11, z0: 9, z1: 12, top: 0.4, name: 'step' },
    ];
    buildYard(this);
  }

  rand() { return rngNext(this.rng); }
  emit(t: string, o: Record<string, any> = {}) { this.events.push({ t, ...o }); }
  get timeScale() { return this.slowmo > 0 ? this.slowScale : 1; }
  /** slow-mo for realSec seconds of real time at `scale` speed. Stored in real frames; the Clock runs it down, so the
   *  sim itself stays deterministic whatever the frame rate. */
  setSlowmo(realSec: number, scale: number) { if (this.slowmo <= 0 || scale <= this.slowScale) { this.slowmo = Math.max(this.slowmo, realSec * 60); this.slowScale = scale; } }

  spawn(kind: EKind, x: number, z: number, passive = this.settings.passive): Enemy {
    const S = { hound: { hp: 90, st: 60, r: 0.55, h: 1.1, coat: 2 }, varnisher: { hp: 70, st: 45, r: 0.45, h: 1.7, coat: 0 }, shell: { hp: 140, st: 80, r: 0.7, h: 1.9, coat: 0 }, statue: { hp: 36, st: 9999, r: 0.34, h: 1.55, coat: 3 }, kite: { hp: 45, st: 30, r: 0.5, h: 0.6, coat: 0 } }[kind];
    const e: Enemy = {
      id: this.nextId++, kind, b: { x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: Math.atan2(this.p.b.x - x, this.p.b.z - z), r: S.r, h: S.h, ground: true },
      hp: S.hp, hpMax: S.hp, stagger: 0, staggerMax: S.st, dizzy: 0, state: 'idle', st: 0, freeze: 0, coat: S.coat, coatMax: S.coat, cracked: 0,
      shield: kind === 'shell', atk: null, atkHit: false, combo: { w: 0, gb: false, wb: false, otg: false, hits: 0, dropped: false }, passive,
      think: 40 + Math.floor(this.rand() * 40), strafe: this.rand() < 0.5 ? 1 : -1, wallArmed: 0, hitFlash: 0, spawn: { x, z }, lastHitKind: null, shake: 0, stun: 0, brokenT: 0, hBase: S.h, freezeAt: -1,
      sx: status0(),
    };
    this.enemies.push(e);
    return e;
  }

  // ---------------------------------------------------------------- input
  pressed(b: number) { return (this.p.held & b) !== 0 && (this.p.prevHeld & b) === 0; }
  /** a press of b within the last BUFFER player frames, not yet used; consumes it */
  take(b: number): boolean {
    const p = this.p;
    for (let i = p.buf.length - 1; i >= 0; i--) {
      const e = p.buf[i];
      if (e.b === b && p.clock - e.c <= BUFFER) { p.buf.splice(i, 1); return true; }
    }
    return false;
  }
  peek(b: number): boolean { const p = this.p; return p.buf.some((e) => e.b === b && p.clock - e.c <= BUFFER); }

  // ---------------------------------------------------------------- step
  step(inp: InputFrame = NO_INPUT) {
    this.events = [];
    this.frame++;
    const p = this.p;
    p.prevHeld = p.held; p.held = inp.held;
    for (const bit of [B.L, B.H, B.S, B.J, B.D, B.G, B.LOCK, B.T1, B.T2, B.T3, B.T0, B.SUP, B.P2, B.P3, B.P4, B.T4, B.T5, B.T6, B.T7]) if (this.pressed(bit)) p.buf.push({ b: bit, c: p.freeze > 0 ? p.clock : p.clock + 1 });
    if (p.buf.length > 24) p.buf.splice(0, p.buf.length - 24);
    if (this.pressed(B.G)) p.guardTap = this.frame; // parry timing uses world frames: the enemy's swing is on the world clock

    // who is in hit-stop as this frame starts (they do not move this frame, not even by being shoved)
    this.frozenNow = new Set(this.enemies.filter((e) => e.freeze > 0).map((e) => e.id)); this.pFrozenNow = p.freeze > 0;
    this.updatePlayer(inp);
    for (const e of this.enemies) this.updateEnemy(e);
    this.updateProjs();
    this.updateBubbles();
    this.updateTraps();
    updatePowers(this);
    this.separate();
    this.updateMeters();
    this.enemies = this.enemies.filter((e) => !(e.state === 'dead' && e.st > 70));
    if (this.settings.autoRespawn && this.enemies.length === 0 && this.respawnQ.length === 0) this.respawnQ = this.lastWave.map((k) => ({ ...k, f: this.frame + 150 }));
    for (const q of this.respawnQ) if (q.f === this.frame) { this.spawn(q.kind, q.x, q.z); this.emit('spawn', { kind: q.kind }); }
    this.respawnQ = this.respawnQ.filter((q) => q.f > this.frame);
  }
  respawnQ: { kind: EKind; x: number; z: number; f: number }[] = [];
  lastWave: { kind: EKind; x: number; z: number }[] = [];
  wave(list: { kind: EKind; x: number; z: number }[]) { this.lastWave = list; for (const k of list) this.spawn(k.kind, k.x, k.z); }

  // ---------------------------------------------------------------- player
  stats() { return STATS[this.p.form]; }

  enemyById(id: number) { return this.enemies.find((e) => e.id === id && e.state !== 'dead') || null; }

  /** soft lock: the locked target, else the nearest live enemy in front within range */
  aimTarget(range = 5): Enemy | null {
    const p = this.p;
    if (p.locked) { const t = this.enemyById(p.target); if (t) return t; p.locked = false; }
    let best: Enemy | null = null, bs = 1e9;
    const fx = Math.sin(p.b.yaw), fz = Math.cos(p.b.yaw);
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.b.x - p.b.x, dz = e.b.z - p.b.z, d = Math.hypot(dx, dz);
      if (d > range) continue;
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      const s = d * (1.6 - dot) + Math.abs(e.b.y - p.b.y) * 0.5;
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }

  startMove(id: string, target: Enemy | null = null, btn = 0) {
    const p = this.p, m = MOVES[id];
    if (!m) throw new Error('no move ' + id);
    if (m.cost && !this.settings.infiniteSpark) {
      if (p.spark < m.cost) { this.emit('nospark'); return false; }
      p.spark -= m.cost;
    }
    const t = target || (keepAim(this, m.id) ? null : this.aimTarget(m.kind === 'special' ? 7 : 4.5));
    if (t) p.b.yaw = Math.atan2(t.b.x - p.b.x, t.b.z - p.b.z);
    else { const inp = this.moveDir; if (inp) p.b.yaw = Math.atan2(inp.x, inp.z); }
    p.state = 'move'; p.move = m; p.mf = 0; p.hitDone.clear(); p.hitConfirmed = false; p.hitFrame = -1; p.chargeF = 0; p.st = 0; p.moveBtn = btn || (m.charge ? B.H : 0); p.pw.holdF = 0;
    p.lastMove = m.id;
    if (m.air && m.float) { /* float applies on hit */ }
    if (m.snap) {
      p.snapStreak = p.snapGap > 0 ? p.snapStreak + 1 : 1; p.snapGap = moveTotal(m) + 40;
      if (p.snapStreak > 5 && p.overheat <= 0) { p.overheat = 90; p.snapStreak = 0; this.emit('overheat'); }
    }
    this.emit('swing', { move: m.id, form: m.form, kind: m.hits[0]?.kind || m.kind });
    return true;
  }

  moveDir: { x: number; z: number } | null = null;
  /** (PINTSIZE) it is raining on this level: the orb harvests twice as fast (the story sets it) */
  rain = false;

  canAct() { const p = this.p; return p.state === 'free' || p.state === 'guard'; }

  formChange(to: FormId) {
    const p = this.p, b = p.b;
    p.form = to; const s = STATS[to];
    // keep the feet where they are; grow or shrink the capsule
    b.r = s.radius; b.h = s.height;
    if (to !== 'rush') p.speed = 0;
    p.bank = 0; p.overheat = 0; p.snapStreak = 0;
    if (p.pw.carry >= 0) dropCarry(this, 'form');
    p.pw.swing = null; p.pw.fortressF = 0; p.pw.flying = false; p.pw.cd = [0, 0, 0, 0];
  }

  canTransformTo(to: FormId) {
    const p = this.p;
    if (to === p.form) return false;
    if (to === 'human') return true;
    if (this.allowed && !this.allowed.has(to)) return false;
    return p.lockout <= 0 && p.frayed[to] <= 0;
  }

  beginTransform(to: FormId) {
    const p = this.p;
    const full = to !== 'human' && p.uses[to] < this.settings.fullBeatUses;
    const len = full ? 24 : 12, ctrl = full ? 15 : 8;
    p.tf = { to, len, ctrl, f: 0, full, skipped: false };
    p.state = 'transform'; p.st = 0; p.move = null;
    p.b.vx *= 0.3; p.b.vz *= 0.3;
    if (to !== 'human') p.uses[to]++;
    this.emit('transform', { to, from: p.form, full, name: FORM_NAME[to], len, ctrl });
  }

  beginRethread(to: FormId, fin: boolean, target: Enemy | null) {
    const p = this.p;
    p.rt = { to, phase: fin ? 'cocoon' : 'hand', f: 0, fin, target: target ? target.id : -1 };
    if (!fin) {
      const hand = STARTERS[p.form].HAND || 'h_L1';
      const ok = this.startMove(hand, target);
      if (!ok) { p.rt.phase = 'cocoon'; }
      p.state = 'move';
    } else { p.state = 'cocoon'; p.move = null; }
    this.emit('rethread', { to, from: p.form, fin, name: FORM_NAME[to] });
  }

  updatePlayer(inp: InputFrame) {
    const p = this.p, b = p.b;
    // movement intent in world space
    const ml = Math.hypot(inp.mx, inp.mz);
    this.moveDir = ml > 0.15 ? { x: inp.mx / Math.max(1, ml), z: inp.mz / Math.max(1, ml) } : null;
    if (p.freeze > 0) { p.freeze--; return; }
    p.clock++; p.st++;
    if (p.riposte > 0) p.riposte--;
    if (p.overheat > 0) p.overheat--;
    if (p.snapGap > 0) p.snapGap--; else p.snapStreak = 0;
    if (p.ko > 0) { p.ko--; if (p.ko === 0) { p.hp = p.hpMax; this.emit('respawn'); } }

    // lock-on toggle
    if (this.take(B.LOCK)) {
      if (p.locked) p.locked = false;
      else { const t = this.aimTarget(25); if (t) { p.locked = true; p.target = t.id; } }
      this.emit('lock', { on: p.locked, id: p.target });
    }

    switch (p.state) {
      case 'free': case 'guard': return this.updateFree(inp);
      case 'move': return this.updateMove();
      case 'swing': return updateSwing(this);
      case 'dodge': {
        p.dodgeF++;
        const k = p.dodgeF < 12 ? 1 : 0.35;
        const v = (p.form === 'brawn' ? 7 : p.form === 'rush' ? 13 : 10) * k;
        this.physics(p.dodgeDir.x * v, p.dodgeDir.z * v, false, 400);
        if (p.dodgeF >= DODGE_LEN) { p.state = 'free'; if ((p.held & B.D) && this.moveDir) p.sprintF = 11; return this.updateFree(inp); }
        return;
      }
      case 'slide': {
        p.slideF++;
        const v = Math.max(4, 9.5 - p.slideF * 0.2);
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        this.physics(fx * v, fz * v, false, 400);
        if (p.slideF >= 28 && !this.blockedAbove(1.45)) { p.state = 'free'; }
        return;
      }
      case 'transform': {
        const t = p.tf!; t.f++;
        b.vx *= 0.8; b.vz *= 0.8; this.physics(0, 0, false);
        if (t.f > 3 && !t.skipped && (this.peek(B.L) || this.peek(B.H) || this.peek(B.J) || this.peek(B.D))) { t.skipped = true; t.f = Math.max(t.f, t.ctrl); this.emit('skip'); }
        if (t.f >= t.ctrl) {
          this.formChange(t.to);
          p.state = 'free'; p.st = 0;
          if (t.to !== 'human') this.ring(3, 6);
          this.emit('formed', { form: t.to, full: t.full });
          return this.updateFree(inp);
        }
        return;
      }
      case 'cocoon': {
        const r = p.rt!; r.f++;
        b.vx *= 0.7; b.vz *= 0.7;
        if (!b.ground) b.vy = 0; // hang in the air while the cord re-knits
        this.physics(0, 0, false);
        const len = r.fin ? 24 : 8;
        if (r.f >= len) {
          const from = p.form;
          this.formChange(r.to); p.uses[r.to]++;
          const t = this.enemyById(r.target);
          this.emit('formed', { form: r.to, from, rethread: true, fin: r.fin });
          if (r.fin) { p.rt = null; this.startMove(STARTERS[r.to].FIN!, t); p.lastMove = STARTERS[r.to].FIN! + '(rethread)'; p.rtFin = true; return; }
          if (t) t.combo.w = Math.max(0, t.combo.w - 3);
          const air = !b.ground || (t && t.state === 'air');
          p.rt = null;
          if (air && t && t.state === 'air' && b.ground) { // chase: the entrance jumps to meet the juggle
            b.vy = launchV(G, Math.max(0.6, t.b.y - 0.3)); b.ground = false;
          }
          this.startMove(air ? STARTERS[r.to].ENTA! : STARTERS[r.to].ENT!, t);
        }
        return;
      }
      case 'hitstun': {
        p.stun--; this.physics(0, 0, false, 12);
        if (p.stun <= 0) p.state = 'free';
        return;
      }
      case 'down': {
        p.stun--; this.physics(0, 0, false, 12);
        if (p.stun <= 0) { p.state = 'free'; this.emit('getup'); }
        return;
      }
      case 'rooted': {
        p.rootF--;
        if (this.take(B.L) || this.take(B.H) || this.take(B.S) || this.take(B.J)) p.rootF -= 5;
        this.physics(0, 0, false, 30);
        if (p.rootF <= 0) { p.state = 'free'; this.emit('unroot'); }
        return;
      }
      case 'mantle': {
        const m = p.mantle!; m.f++;
        const t = m.f / m.len, e = t * t * (3 - 2 * t);
        b.x = m.x0 + (m.x1 - m.x0) * Math.min(1, t * 1.4 - 0.4 > 0 ? t * 1.4 - 0.4 : 0);
        b.z = m.z0 + (m.z1 - m.z0) * Math.min(1, t * 1.4 - 0.4 > 0 ? t * 1.4 - 0.4 : 0);
        b.y = m.y0 + (m.y1 - m.y0) * Math.min(1, e * 1.5);
        b.vx = b.vy = b.vz = 0;
        if (m.f >= m.len) { b.x = m.x1; b.y = m.y1; b.z = m.z1; b.ground = true; p.state = 'free'; p.mantle = null; }
        return;
      }
      case 'wallrun': {
        const w = p.wall!; w.f++;
        if (w.up) { // RUSH HOUR runs straight up a wall and over the top
          b.vx = -w.nx * 0.6; b.vz = -w.nz * 0.6; b.vy = 9; b.yaw = Math.atan2(-w.nx, -w.nz);
          b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; b.ground = false;
          if (b.y >= (w.top ?? 3) + 0.05) { b.y = (w.top ?? 3) + 0.02; b.x -= w.nx * (b.r + 0.5); b.z -= w.nz * (b.r + 0.5); b.vy = 0; b.vx = -w.nx * 3; b.vz = -w.nz * 3; p.state = 'free'; p.wall = null; this.emit('walltop'); this.integrate(); }
          else if (w.f > 60 || !this.touchWall()) { p.state = 'free'; p.wall = null; }
          return;
        }
        // run along the wall: keep the along-wall speed, lose the into-wall speed
        const ax = -w.nz, az = w.nx; let along = b.vx * ax + b.vz * az; if (Math.abs(along) < 6) along = Math.sign(along || 1) * 6;
        b.vx = ax * along - w.nx * 0.5; b.vz = az * along - w.nz * 0.5;
        b.vy -= G * 0.28 * DT;
        b.yaw = Math.atan2(b.vx, b.vz);
        if (this.take(B.J)) { b.vx = w.nx * 6.5 + ax * along * 0.6; b.vz = w.nz * 6.5 + az * along * 0.6; b.vy = 9; p.state = 'free'; p.wall = null; p.airDodge = true; this.emit('walljump'); this.integrate(); return; }
        this.integrate();
        if (w.f > 45 || b.ground || !this.touchWall()) { p.state = 'free'; p.wall = null; }
        return;
      }
    }
  }

  updateFree(_inp: InputFrame) {
    const p = this.p, b = p.b, s = this.stats();
    const formReq = (): FormId | null => { for (const [bit, f] of FORM_KEY) if (this.peek(bit)) { if (this.allowed && !this.allowed.has(f) && f !== 'human') { this.take(bit); this.emit('locked', { form: f }); continue; } return f; } return null; };
    // guard
    if (p.state === 'guard') {
      p.guardF++;
      if (!(p.held & B.G) && p.guardF > 6 && p.blockStun <= 0) { p.state = 'free'; }
      if (p.blockStun > 0) p.blockStun--;
    }
    const req = formReq();
    if (req) {
      for (const [bit, f] of FORM_KEY) if (f === req) this.take(bit);
      const dz = this.dizzyNear(3.5);
      if (req !== 'human' && p.form !== 'human' && dz && this.canTransformTo(req)) { this.beginRethread(req, true, dz); return; }
      const ct = this.enemyById(p.comboTarget);
      if (req !== 'human' && p.comboT > 30 && ct && (ct.state === 'air' || ct.state === 'stun') && this.canTransformTo(req)) { this.beginRethread(req, false, ct); return; }
      if (this.canTransformTo(req)) { this.beginTransform(req); return; }
      this.emit('denied', { form: req });
    }
    if (p.state === 'free' && this.take(B.G)) { p.state = 'guard'; p.guardF = 0; this.emit('guard'); }
    if (p.state === 'guard' && p.blockStun > 0) { this.physics(0, 0, false); return; }
    if (this.take(B.SUP) && STARTERS[p.form].SUP && (p.spark >= p.sparkMax || this.settings.infiniteSpark) && (b.ground || p.form === 'airmail')) {
      if (!this.settings.infiniteSpark) p.spark = 0;
      // (PINTSIZE) a super with a held version charges on the Super button itself
      this.startMove(STARTERS[p.form].SUP!, null, MOVES[STARTERS[p.form].SUP!]?.charge ? B.SUP : 0); this.emit('super', { form: p.form }); return;
    }
    if (this.take(B.D)) {
      if (p.form === 'human' && b.ground && Math.hypot(b.vx, b.vz) > s.run + 0.8) { p.state = 'slide'; p.slideF = 0; p.st = 0; this.emit('slide'); return; }
      if (b.ground || p.airDodge) { this.startDodge(); return; }
    }
    // the four powers (ground, and the ones that work in the air)
    for (let i = 0; i < 4; i++) if (this.peek(POWER_BITS[i])) { this.take(POWER_BITS[i]); if (tryPower(this, i, undefined, POWER_BITS[i])) return; }
    if (b.ground) {
      if (this.peek(B.H) && STARTERS[p.form].FIN) { const dz = this.dizzyNear(3.5); if (dz) { this.take(B.H); this.startMove(STARTERS[p.form].FIN!, dz); return; } }
      if (this.take(B.L)) { this.startMove(STARTERS[p.form].L); return; }
      if (this.take(B.H)) { this.startMove(STARTERS[p.form].H, null, B.H); return; }
      if (p.form === 'rush' && p.speed > 0.55 && this.moveDir) { const w = this.touchWall(); if (w && w.top > b.y + 0.6 && w.top < 6 && -(this.moveDir.x * w.nx + this.moveDir.z * w.nz) > 0.75) { p.state = 'wallrun'; p.wall = { nx: w.nx, nz: w.nz, f: 0, up: true, top: w.top }; this.emit('wallclimb'); return; } }
      if (this.take(B.J)) { b.vy = launchV(G, s.jump); b.ground = false; p.airDodge = true; this.emit('jump'); }
    } else {
      if (this.take(B.L)) { this.startMove(STARTERS[p.form].AL); return; }
      if (this.take(B.H) && STARTERS[p.form].AH) { this.startMove(STARTERS[p.form].AH!); return; }
      // HANGTIME: a second jump in the air shoots a glue line to the nearest hook and swings on it
      if (p.form === 'hangtime' && this.peek(B.J)) { this.take(B.J); const a = this.anchorFor(15); if (a) { startSwing(this, a, false); return; } this.emit('noanchor'); }
      // AIRMAIL flies: no fall to manage, Jump climbs (flyAir)
      if (p.form === 'airmail') { this.take(B.J); }
      if (p.form === 'rush' && p.speed > 0.55) { const w = this.touchWall(); if (w && this.moveDir && w.top > b.y + 0.6) { const into = -(this.moveDir.x * w.nx + this.moveDir.z * w.nz); if (into > 0.75) { p.state = 'wallrun'; p.wall = { nx: w.nx, nz: w.nz, f: 0, up: true, top: w.top }; b.vy = 9; this.emit('wallclimb'); return; } } }
      if (p.form === 'human' || (p.form === 'rush' && p.speed > 0.55)) { const w = this.touchWall(); if (w && this.moveDir && Math.hypot(b.vx, b.vz) > 3.5 && b.vy > -6) { const along = Math.abs(b.vx * w.nz - b.vz * w.nx) / Math.hypot(b.vx, b.vz); if (along > 0.6) { p.state = 'wallrun'; p.wall = { nx: w.nx, nz: w.nz, f: 0 }; b.vy = Math.max(b.vy, 3.2); this.emit('wallrun'); return; } } }
    }
    // sprint: hold Dodge while moving
    if (b.ground) { if ((p.held & B.D) && this.moveDir) p.sprintF++; else p.sprintF = 0; p.sprinting = p.sprintF > 10; }
    const sp = (p.state === 'guard' ? s.run * 0.3 : p.sprinting ? s.sprint : s.run) * (p.form === 'rush' && p.pw.glass ? 0.8 : 1);
    // mantle (human): moving into a ledge between 0.45 and 1.9 m above the feet
    if (p.form === 'human' && this.moveDir && p.state === 'free') { const m = this.findLedge(1.9); if (m) { p.state = 'mantle'; p.mantle = m; p.st = 0; this.emit('mantle'); return; } }
    if (!b.ground && flyAir(this, this.moveDir ? this.moveDir.x : 0, this.moveDir ? this.moveDir.z : 0)) { if (this.moveDir) { const ty = Math.atan2(this.moveDir.x, this.moveDir.z); b.yaw += clamp(angDiff(b.yaw, ty), -0.2, 0.2); } return; }
    this.physics(this.moveDir ? this.moveDir.x * sp : 0, this.moveDir ? this.moveDir.z * sp : 0, true, b.ground ? 70 : 22 * s.airControl);
    if (this.moveDir && p.state === 'free') { const ty = Math.atan2(this.moveDir.x, this.moveDir.z); b.yaw += clamp(angDiff(b.yaw, ty), -0.35, 0.35); }
    if (p.state === 'guard') { const t = this.aimTarget(8); if (t) b.yaw = Math.atan2(t.b.x - b.x, t.b.z - b.z); }
    return;
  }

  startDodge() {
    const p = this.p;
    const d = this.moveDir || { x: -Math.sin(p.b.yaw), z: -Math.cos(p.b.yaw) };
    p.state = 'dodge'; p.dodgeF = 0; p.dodgeDir = { x: d.x, z: d.z }; p.perfectDodged = false; p.st = 0; p.move = null;
    if (!p.b.ground) { p.airDodge = false; p.b.vy = Math.max(p.b.vy, 2); }
    this.emit('dodge');
  }

  dizzyNear(r: number): Enemy | null {
    const p = this.p; let best: Enemy | null = null, bd = r;
    for (const e of this.enemies) { if (e.dizzy <= 0 || e.state === 'dead') continue; const d = Math.hypot(e.b.x - p.b.x, e.b.z - p.b.z); if (d <= bd) { bd = d; best = e; } }
    return best;
  }

  updateMove() {
    const p = this.p, b = p.b, m = p.move!;
    const activeStart = m.startup, activeEnd = m.startup + m.active; // first recovery frame
    const total = moveTotal(m);
    // charge: hold Heavy through the end of startup to keep charging
    const btn = p.moveBtn || B.H;
    let fresh = true;
    if (m.charge && p.mf === m.startup - 1 && (p.held & btn) && p.chargeF < m.charge.max) { p.chargeF++; fresh = false; if (p.chargeF === m.charge.min) this.emit('charged'); }
    else if (m.charge && p.chargeF >= m.charge.min && p.mf === m.startup - 1) { const c = m.charge.to; this.startMove(c, null, btn); p.lastMove = c; return; }
    // stances and shields: holding the power's button holds the last active frame (up to m.hold frames)
    else if (m.hold && p.moveBtn && p.mf === m.startup + m.active - 1 && (p.held & p.moveBtn) && p.pw.holdF < m.hold) { p.pw.holdF++; fresh = false; }
    else p.mf++;
    const mf = p.mf;
    const inRec = mf >= activeEnd;
    // --- cancels
    // Rethread: at a hit's cancel point (after it has connected)
    if (p.hitConfirmed && mf > p.hitFrame && m.kind !== 'super' && !p.rt) {
      for (const [bit, f] of FORM_KEY) {
        if (f === 'human' || f === p.form || !this.peek(bit)) continue;
        if (!this.canTransformTo(f)) { this.take(bit); this.emit('denied', { form: f }); continue; }
        this.take(bit);
        const t = this.enemyById(p.comboTarget);
        const fin = !!(t && t.dizzy > 0 && Math.hypot(t.b.x - p.b.x, t.b.z - p.b.z) < 3.5);
        this.beginRethread(f, fin, t);
        return;
      }
    }
    // hand-off strike finished: start the cocoon
    if (p.rt && p.rt.phase === 'hand' && mf >= activeEnd) { p.rt.phase = 'cocoon'; p.rt.f = 0; p.state = 'cocoon'; p.move = null; this.emit('cocoon'); return; }
    // dodge cancels recovery (not supers)
    if (inRec && m.kind !== 'super' && this.peek(B.D)) { this.take(B.D); this.startDodge(); return; }
    // normal into special on hit
    if (p.hitConfirmed && mf > p.hitFrame && m.kind === 'normal' && !m.air) for (let i = 0; i < 4; i++) {
      if (!this.peek(POWER_BITS[i])) continue;
      this.take(POWER_BITS[i]);
      if (tryPower(this, i, m.pnext?.[i] ?? undefined, POWER_BITS[i])) return;
    }
    // jump cancel launchers on hit: chase into the air
    if (m.jumpCancel && p.hitConfirmed && inRec && this.peek(B.J)) {
      this.take(B.J);
      const t = this.enemyById(p.comboTarget);
      const apex = t ? Math.max(1.2, LAUNCH_H - 0.25) : STATS[p.form].jump;
      b.vy = launchV(G, apex); b.ground = false; p.airDodge = true;
      if (t) { const dx = t.b.x - b.x, dz = t.b.z - b.z, d = Math.hypot(dx, dz) || 1; const tAp = b.vy / G; const sp = clamp((d - 0.9) / Math.max(0.2, tAp), 0, 8); b.vx = dx / d * sp; b.vz = dz / d * sp; }
      p.state = 'free'; p.move = null; this.emit('chase'); return;
    }
    // finisher from a string when the combo target is dizzy
    if (inRec && mf <= activeEnd + STRING_WINDOW && m.kind === 'normal' && STARTERS[p.form].FIN && this.peek(B.H)) {
      const dz = this.dizzyNear(3.5); if (dz && b.ground) { this.take(B.H); this.startMove(STARTERS[p.form].FIN!, dz); return; }
    }
    // string chains: end of active to +10 f
    if (inRec && mf <= activeEnd + STRING_WINDOW && m.next) {
      if (m.next.L && this.peek(B.L)) { this.take(B.L); this.startMove(m.next.L); return; }
      if (m.next.H && this.peek(B.H)) { this.take(B.H); this.startMove(m.next.H, null, B.H); return; }
    }
    // (powers) a string that ends in a power: P1..P4 in the string window (named variants like L-L-Fault Fan)
    if (inRec && mf <= activeEnd + STRING_WINDOW && m.pnext) for (let i = 0; i < 4; i++) {
      const v = m.pnext[i]; if (!v || !this.peek(POWER_BITS[i])) continue;
      this.take(POWER_BITS[i]); if (tryPower(this, slotOf(p.form, v), v, POWER_BITS[i])) return;
    }
    // Shell Bank: releasing Special ends the stance early
    if (m.bank && mf > activeStart + 4 && mf < activeEnd && !(p.held & B.S)) { p.mf = activeEnd; }
    // (powers) a held stance ends early when its button is let go
    if (m.hold && p.moveBtn && mf >= activeStart + Math.min(14, m.active - 2) && mf < activeEnd - 1 && !(p.held & p.moveBtn)) { p.mf = activeEnd - 1; }
    // U-TURN's jet hops chain: a hop's recovery cancels into the next one
    if (m.id === 'u_P3' && !b.ground && mf >= activeStart + 6 && this.peek(B.P3)) { this.take(B.P3); if (tryPower(this, 2, undefined, B.P3)) return; }

    // --- motion
    const lungeFrames = m.startup + m.active;
    let vx = 0, vz = 0;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    if (mf <= lungeFrames && m.lunge > 0) {
      const t = this.enemyById(p.comboTarget) || this.aimTarget(4);
      let v = m.lunge / (lungeFrames * DT);
      if (t && !m.seep) { const d = Math.hypot(t.b.x - b.x, t.b.z - b.z) - t.b.r - b.r; if (d < 0.25) v = 0; else v = Math.min(v, d / DT); }
      vx = fx * v; vz = fz * v;
    }
    if (m.drive) powerDrive(this, m, mf, fresh);
    else if (m.air) {
      // air moves hang: low gravity while attacking
      b.vx = vx || b.vx * 0.85; b.vz = vz || b.vz * 0.85;
      if (b.vy < -6) b.vy = -6;
      this.integrate(AIR_ATTACK_G);
      if (b.ground && m.hits[0]?.spike !== true) { p.state = 'free'; p.move = null; return; }
    } else this.physics(vx, vz, false, 400);

    // --- hits
    for (let hi = 0; hi < m.hits.length; hi++) {
      const h = m.hits[hi];
      const h0 = activeStart + h.at, h1 = h0 + (h.len ?? (m.active - h.at)) - 1;
      if (mf < h0 || mf > h1) continue;
      this.playerHitCheck(m, h, hi);
    }
    if (m.kind === 'special' || m.kind === 'super' || m.form === 'pintsize') powerFrame(this, m, mf, fresh);
    if (p.state !== 'move' || p.move !== m) return; // the power started another move (a counter) or a swing
    if (m.trap && mf === activeStart) { this.traps.push({ x: b.x + fx * 1.2, z: b.z + fz * 1.2, r: 1.6, life: 240 }); this.emit('trap', { x: b.x + fx * 1.2, z: b.z + fz * 1.2 }); }
    if (m.kind === 'super' && mf === activeStart) this.emit('superhit', { form: p.form });

    if (mf >= total || (m.air && b.ground && mf >= activeEnd)) {
      p.state = 'free'; p.move = null; p.rtFin = false;
      if (m.air && !b.ground) p.state = 'free';
    }
  }

  playerHitCheck(m: Move, h: Hit, hi: number) {
    const p = this.p, b = p.b;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const cx = b.x + fx * h.reach, cz = b.z + fz * h.reach, cy = b.y + h.up;
    let any = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const key = hi + ':' + e.id;
      if (p.hitDone.has(key)) continue;
      let hitIt = false;
      if (h.aoe) hitIt = Math.hypot(e.b.x - b.x, e.b.z - b.z) < h.radius + e.b.r && e.b.y < b.y + 3;
      else hitIt = sphereCapsule(cx, cy, cz, h.radius, e.b) || this.sphereHitsFP(cx, cy, cz, h.radius, e.b, STATE_FP[e.kind === 'statue' ? 'human' : e.kind]?.[e.state]);
      if (!hitIt) continue;
      // downed enemies take one off-the-ground hit per combo
      // finishers and supers always connect with a staggered target, downed or not
      const fin = h.kind === 'finisher' || h.kind === 'super';
      if (!fin && e.state === 'down' && e.combo.otg) continue;
      if (!fin && e.state === 'getup') continue;
      if (!fin && e.combo.dropped && e.state === 'air') continue;
      p.hitDone.add(key);
      this.applyHitToEnemy(e, m, h);
      any = true;
    }
    if (any && !p.hitConfirmed) { p.hitConfirmed = true; p.hitFrame = p.mf; }
  }

  /** src: where a remote hit comes from (a shot, a burst, a tether crash); a remote hit freezes only the victim */
  applyHitToEnemy(e: Enemy, m: Move, h: Hit, src?: { x: number; z: number; remote?: boolean }) {
    const p = this.p, b = p.b;
    const ox = src ? src.x : b.x, oz = src ? src.z : b.z, remote = !!src?.remote;
    let dx = e.b.x - ox, dz = e.b.z - oz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const front = !h.back && Math.cos(angDiff(e.b.yaw, Math.atan2(-dx, -dz))) > Math.cos(75 * Math.PI / 180);
    const glass = p.form === 'rush' && p.pw.glass && !remote;
    const heavyish = h.kind !== 'light' || !!h.armor || glass;
    let kind: HitKind = h.kind;
    let dmg = h.dmg, stg = h.stagger;
    const rtFin = p.rtFin === true;
    if (p.riposte > 0) { dmg *= 1.5; stg += 20; p.riposte = 0; this.emit('riposte'); }
    if (p.form === 'rush') dmg *= 0.75 + 0.6 * p.speed;
    let guardBreak = !!h.guardBreak;
    if (m.snap && p.bank > 0) { dmg += 6 * p.bank; guardBreak = true; this.emit('bankspend', { n: p.bank }); p.bank = 0; }
    // Shellback's front guard
    if (e.kind === 'shell' && e.shield && front && e.state !== 'air' && e.state !== 'down') {
      if (guardBreak) { e.shield = false; e.brokenT = 150; e.state = 'broken'; e.st = 0; e.atk = null; this.emit('guardbreak', { id: e.id, x: e.b.x, y: e.b.y + 1.2, z: e.b.z }); }
      else {
        e.stagger = Math.min(e.staggerMax - 1, e.stagger + stg * 0.25);
        if (!remote) { p.freeze = Math.max(p.freeze, 4); b.vx -= dx * 3; b.vz -= dz * 3; } e.freeze = 4; e.freezeAt = this.frame;
        this.emit('block', { id: e.id, x: b.x + dx * (b.r + 0.3), y: b.y + h.up, z: b.z + dz * (b.r + 0.3), form: p.form, kind });
        p.lastHitstop = 4;
        return;
      }
    }
    // lacquer coat: light hits slide off until it cracks
    let glance = false;
    if (e.coat > 0) {
      if (heavyish) { e.coat -= h.armor || glass ? 2 : 1; if (e.coat <= 0) { e.coat = 0; e.cracked = 600; this.emit('crack', { id: e.id, x: e.b.x, y: e.b.y + 0.7, z: e.b.z }); } }
      else { glance = true; dmg *= 0.3; stg *= 0.3; }
    }
    dmg *= shatterBonus(this, e, heavyish && kind !== 'light');
    if (this.dmgHook) dmg = this.dmgHook(e, dmg, { kind, heavy: heavyish, armor: !!h.armor || glass, form: p.form, move: m.id });
    if (this.settings.oneHit && e.kind !== 'statue') dmg = Math.max(dmg, e.hp + 1);
    e.hp -= dmg; e.hitFlash = 6; e.lastHitKind = kind;
    if (!glance || e.state === 'air') e.combo.hits++;
    if (e.dizzy <= 0 && kind !== 'finisher') { e.stagger += stg; if (e.stagger >= e.staggerMax) { e.stagger = e.staggerMax; e.dizzy = 300; this.emit('dizzy', { id: e.id }); } }
    // reaction
    const air = e.state === 'air';
    const gAir = G * AIR_G_SCALE;
    if (kind === 'finisher' || kind === 'super') {
      e.dizzy = 0; e.stagger = 0;
      e.state = 'air'; e.st = 0; e.atk = null; e.combo.dropped = true;
      e.b.vx = dx * h.push; e.b.vz = dz * h.push; e.b.vy = 7; e.b.ground = false;
      if (kind === 'finisher') {
        p.warmth = Math.min(p.warmthMax, p.warmth + (rtFin ? 8 : 5));
        this.setSlowmo(0.15, 0.3);
        // crowd-clearing knock-back
        for (const o of this.enemies) if (o !== e && o.state !== 'dead' && Math.hypot(o.b.x - e.b.x, o.b.z - e.b.z) < 5) this.knockAway(o, e.b.x, e.b.z, 7);
      }
      p.spark = Math.min(p.sparkMax, p.spark + 0.5);
    } else if (air && !e.combo.dropped) {
      e.combo.w += h.juggle ?? (kind === 'light' ? 1 : 2);
      if (e.combo.w >= JUGGLE_MAX) { e.combo.dropped = true; this.emit('dropout', { id: e.id }); }
      if (h.spike) { e.b.vy = -16; e.b.vx = dx * 1; e.b.vz = dz * 1; }
      else if (h.launch) { e.b.vy = launchV(gAir, Math.max(0.3, LAUNCH_H - e.b.y)); }
      else {
        const pop = h.pop ?? 0.3;
        e.b.vy = Math.max(e.b.vy, launchV(gAir, pop)); e.b.vx = dx * Math.min(h.push, 1.5); e.b.vz = dz * Math.min(h.push, 1.5);
        if (h.push >= 6) { e.b.vx = dx * h.push; e.b.vz = dz * h.push; e.wallArmed = 30; }
      }
      // the attacker floats with its air hits
      if (m.air && m.float) b.vy = Math.max(b.vy, launchV(G * AIR_ATTACK_G, m.float));
    } else if (e.state === 'down') {
      e.combo.otg = true; e.state = 'air'; e.st = 0; e.b.vy = launchV(gAir, 0.7); e.b.ground = false; this.emit('otg', { id: e.id });
    } else if (h.launch && !glance && this.canLaunch(e, front)) {
      e.state = 'air'; e.st = 0; e.atk = null; e.b.ground = false;
      e.b.vy = launchV(gAir, Math.max(0.3, LAUNCH_H - e.b.y)); e.b.vx = dx * 0.4; e.b.vz = dz * 0.4;
      e.combo.w = 0; this.emit('launch', { id: e.id });
    } else if (e.state === 'stuck' && e.sx.lock > 0) {
      // frozen, glued or set: it does not move, it just takes it
    } else if (h.pull) {
      const tx = b.x + Math.sin(b.yaw) * (h.pull + e.b.r), tz = b.z + Math.cos(b.yaw) * (h.pull + e.b.r);
      e.b.vx = (tx - e.b.x) * 9; e.b.vz = (tz - e.b.z) * 9; e.state = 'stun'; e.st = 0; e.atk = null; e.stun = HITSTUN.heavy + 6; e.wallArmed = 0;
      this.emit('pull', { id: e.id });
    } else if (!glance || e.state === 'stun' || e.state === 'recoil') {
      const stun = HITSTUN[kind] + (e.state === 'recoil' ? 10 : 0);
      if (e.state !== 'broken' || kind !== 'light') { e.state = 'stun'; e.st = 0; e.atk = null; e.stun = stun; }
      e.b.vx = dx * h.push; e.b.vz = dz * h.push;
      if (h.push >= 6) e.wallArmed = 24;
    } else {
      // glancing light hit on a coated hound: no hitstun, a small nudge
      e.b.vx += dx * 0.6; e.b.vz += dz * 0.6;
    }
    // hit-stop: attacker and victim both freeze
    const hs = glance ? 1 : remote ? Math.min(HITSTOP[kind], 6) : HITSTOP[kind];
    if (!remote) p.freeze = Math.max(p.freeze, hs);
    e.freeze = Math.max(e.freeze, hs); e.freezeAt = this.frame; e.shake = hs;
    if (!remote) p.lastHitstop = hs;
    if (h.fx && !glance) applyStatus(this, e, h.fx, heavyish);
    // meters
    p.spark = Math.min(p.sparkMax, p.spark + (glance ? 0.02 : 0.1));
    if (p.form === 'rush') p.pace = Math.min(1, p.pace + 0.12);
    p.combo = (p.comboT > 0 ? p.combo : 0) + 1; p.comboT = 100; p.comboTarget = e.id; p.maxCombo = Math.max(p.maxCombo, p.combo);
    // a Snap leaves a bubble that pops a beat later
    if (m.snap && p.overheat <= 0) this.bubbles.push({ e: e.id, f: this.frame + 10 + hs, dmg: Math.max(1, dmg * 0.4), x: e.b.x - dx * 0.2, y: e.b.y + Math.min(h.up, e.b.h * 0.7), z: e.b.z - dz * 0.2, big: kind === 'finisher' || kind === 'super' });
    if (e.hp <= 0 && e.state !== 'air') { this.kill(e); }
    this.emit('hit', { id: e.id, kind, glance, dmg: Math.round(dmg), form: p.form, move: m.id, x: e.b.x - dx * e.b.r * 0.6, y: e.b.y + Math.min(h.up, e.b.h * 0.8), z: e.b.z - dz * e.b.r * 0.6, dx, dz, hs, enemy: e.kind, combo: p.combo, rtFin, remote, fx: h.fx === 'ammo' ? p.pw.ammo : h.fx });
  }

  canLaunch(e: Enemy, front: boolean) { return !(e.kind === 'shell' && e.shield && front); }

  knockAway(o: Enemy, fx: number, fz: number, v: number) {
    let dx = o.b.x - fx, dz = o.b.z - fz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    o.state = 'air'; o.st = 0; o.atk = null; o.combo.dropped = true; o.b.vx = dx * v; o.b.vz = dz * v; o.b.vy = 6; o.b.ground = false;
  }

  /** the transformation's knock-back ring: shoves everyone near away, no damage */
  ring(r: number, v: number) {
    const p = this.p;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      let dx = e.b.x - p.b.x, dz = e.b.z - p.b.z; const d = Math.hypot(dx, dz);
      if (d > r + e.b.r) continue;
      dx /= d || 1; dz /= d || 1;
      e.b.vx = dx * v; e.b.vz = dz * v; if (e.state !== 'air' && e.state !== 'down') { e.state = 'stun'; e.st = 0; e.atk = null; e.stun = 20; }
      if (this.attackToken === e.id) this.attackToken = -1;
    }
    this.emit('ring', { r });
  }

  kill(e: Enemy) {
    if (e.state === 'dead') return;
    e.state = 'dead'; e.st = 0; e.atk = null; e.b.vx = e.b.vz = 0;
    if (this.attackToken === e.id) this.attackToken = -1;
    this.emit('ko', { id: e.id, kind: e.kind, x: e.b.x, y: e.b.y, z: e.b.z });
  }

  // ---------------------------------------------------------------- damage to the player
  playerInvuln(): boolean {
    const p = this.p;
    if (p.state === 'dodge' && (p.dodgeF <= DODGE_IFRAMES || (p.perfectDodged && p.dodgeF <= DODGE_PERFECT))) return true;
    if (p.state === 'transform' || p.state === 'cocoon' || p.state === 'down' || p.ko > 0) return true;
    if (p.pw.ride >= 0 || (p.state === 'move' && (p.move?.id === 'p_K' || p.move?.id === 'p_N1'))) return true; // (PINTSIZE) inside a foe's armour, or on its limb
    if (p.state === 'move' && p.move && (p.move.kind === 'finisher' || p.move.kind === 'super' || (p.move.seep && p.mf < p.move.startup + p.move.active))) return true;
    return false;
  }

  /** an enemy attack reaches the player: parry, perfect parry, block, Set, bank, dodge or a hit */
  hitPlayer(e: Enemy | null, a: EAttack, fromX: number, fromZ: number, proj?: Proj): 'hit' | 'parry' | 'perfect' | 'block' | 'dodged' | 'bank' | 'set' | 'wall' {
    const p = this.p, b = p.b;
    let dx = b.x - fromX, dz = b.z - fromZ; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (p.state === 'dodge' && (p.dodgeF <= DODGE_IFRAMES || (p.perfectDodged && p.dodgeF <= DODGE_PERFECT))) {
      // a perfect dodge: an attack met the i-frames; slow-mo, and the i-frames stretch to 20 f
      if (!p.perfectDodged) { p.perfectDodged = true; this.setSlowmo(0.3, 0.4); p.spark = Math.min(p.sparkMax, p.spark + 0.5); this.emit('perfectdodge'); }
      // the swing went through the i-frames: it is spent (it cannot catch the player later in the same swing)
      if (e && !proj) e.atkHit = true;
      return 'dodged';
    }
    if (this.playerInvuln()) return 'dodged';
    const facing = Math.cos(angDiff(b.yaw, Math.atan2(-dx, -dz))) > 0.2;
    // (powers) Juno's Spindle Shield and BRAWNSTONE's Fortress stop anything from the front; the shield's first 8 f and
    // the Fortress send a glob straight back
    const mv = p.state === 'move' ? p.move : null, act = !!mv && p.mf >= mv.startup && p.mf < mv.startup + mv.active;
    const wide = Math.cos(angDiff(b.yaw, Math.atan2(-dx, -dz))) > -0.2;
    if (mv && act && ((mv.id === 'h_P2' && facing) || (mv.id === 'b_P3' && wide)) && !a.unblockable) {
      const early = mv.id === 'b_P3' || p.mf < mv.startup + 8 + p.pw.holdF * 0;
      if (e && !proj) { e.state = 'recoil'; e.st = 0; e.atk = null; e.stun = 34; e.b.vx = -dx * 4; e.b.vz = -dz * 4; e.freeze = 5; if (this.attackToken === e.id) this.attackToken = -1; }
      if (proj) { if (early) { proj.reflected = true; proj.vx = -proj.vx * 1.3; proj.vz = -proj.vz * 1.3; proj.life = 60; } else proj.life = 0; }
      p.freeze = 3;
      this.emit(mv.id === 'b_P3' ? 'fortressblock' : 'shieldblock', { x: b.x - dx * (b.r + 0.3), y: b.y + Math.min(1.4, b.h * 0.5), z: b.z - dz * (b.r + 0.3), reflect: !!proj && early });
      return 'wall';
    }
    // parry: Guard tapped within the window before impact
    const dt = this.frame - p.guardTap;
    const canParry = (p.state === 'guard' || p.state === 'free') && !a.unblockable;
    if (canParry && dt >= 0 && dt < this.settings.parryWindow) {
      const perfect = dt < 3;
      p.state = 'guard'; p.guardF = 0; p.guardTap = -999; p.blockStun = 0;
      b.yaw = Math.atan2(-dx, -dz);
      if (e) { e.state = 'recoil'; e.st = 0; e.atk = null; e.stun = perfect ? 60 : 40; e.b.vx = -dx * 3; e.b.vz = -dz * 3; e.freeze = 6; if (this.attackToken === e.id) this.attackToken = -1; }
      p.freeze = 6;
      p.spark = Math.min(p.sparkMax, p.spark + (perfect ? 1 : 0.5));
      if (perfect) { this.setSlowmo(0.3, 0.25); p.warmth = Math.min(p.warmthMax, p.warmth + 3); p.riposte = 50; }
      if (proj) { proj.reflected = perfect; if (perfect) { proj.vx = -proj.vx * 1.4; proj.vz = -proj.vz * 1.4; proj.life = 60; } else proj.life = 0; }
      this.emit('parry', { perfect, x: b.x - dx * (b.r + 0.2), y: b.y + Math.min(1.2, b.h * 0.6), z: b.z - dz * (b.r + 0.2), form: p.form });
      if (p.form === 'pintsize' && e && !proj) p.pw.kT = e.id; // (PINTSIZE) Too Small: the counter follows the parry (powers.ts)
      return perfect ? 'perfect' : 'parry';
    }
    // Shell Bank stance: banks the hit
    if (p.state === 'move' && p.move?.bank && p.mf >= p.move.startup && p.mf < p.move.startup + p.move.active && !a.unblockable) {
      p.bank = Math.min(3, p.bank + 1); p.freeze = 6; p.pw.counterQ = 2;
      if (e) { e.state = 'recoil'; e.st = 0; e.atk = null; e.stun = 26; e.freeze = 6; if (this.attackToken === e.id) this.attackToken = -1; }
      if (proj) proj.life = 0;
      this.emit('bank', { n: p.bank, x: b.x - dx * (b.r + 0.2), y: b.y + 1.1, z: b.z - dz * (b.r + 0.2) });
      return 'bank';
    }
    // RUSH HOUR at speed sets solid: an automatic parry on heavy attacks
    if (p.form === 'rush' && p.sprinting && p.speed > 0.7 && a.kind === 'heavy') {
      if (e) { e.state = 'recoil'; e.st = 0; e.atk = null; e.stun = 40; e.freeze = 6; if (this.attackToken === e.id) this.attackToken = -1; }
      p.freeze = 6; this.emit('set', { x: b.x, y: b.y + 1, z: b.z }); return 'set';
    }
    // block: guard held and facing
    if (p.state === 'guard' && facing && !a.unblockable) {
      p.hp -= a.dmg * 0.15 * STATS[p.form].armor; p.blockStun = a.kind === 'heavy' ? 16 : 10; b.vx += dx * 4; b.vz += dz * 4;
      p.freeze = 3; if (e) e.freeze = 3;
      if (proj) proj.life = 0;
      this.emit('pblock', { x: b.x - dx * (b.r + 0.2), y: b.y + 1, z: b.z - dz * (b.r + 0.2) });
      return 'block';
    }
    // hit
    let dmg = a.dmg * STATS[p.form].armor;
    // (powers) armour: glass RUSH HOUR and glue-coated HANGTIME take half; a Gate Charge (super armour) takes half and keeps going
    const glassArm = p.form === 'rush' && p.pw.glass, glueArm = p.form === 'hangtime' && p.pw.armourT > 0;
    const charging = mv && mv.id === 'b_P4' && p.mf < mv.startup + mv.active;
    if (glassArm || glueArm || charging) dmg *= 0.5;
    if (glueArm && e && !proj) { e.state = 'stuck'; e.st = 0; e.atk = null; e.sx.lock = 90; e.sx.lockFx = 'glue'; if (this.attackToken === e.id) this.attackToken = -1; this.emit('gluestick', { id: e.id }); }
    if (charging || (glassArm && a.kind === 'light')) { p.hp -= dmg; if (proj) proj.life = 0; this.emit('phit', { kind: 'light', dmg: Math.round(dmg), x: b.x - dx * b.r, y: b.y + Math.min(1.1, b.h * 0.6), z: b.z - dz * b.r, dx, dz, armour: true }); if (p.hp <= 0) { p.hp = 1; } return 'hit'; }
    p.hp -= dmg; p.move = null; p.rt = null; p.st = 0;
    if (p.state === 'swing') p.pw.swing = null;
    // lacquer roots you (the Varnisher's glob, Corr's lacquer rain; the Alpha's spray only holds you briefly); a rivet does not
    if (a.id === 'glob' || a.id === 'c_rain' || a.id === 'a_spray') { p.state = 'rooted'; p.rootF = a.id === 'a_spray' ? 30 : 50; this.emit('rooted'); }
    else if (a.kind === 'heavy' && a.dmg >= 14) { p.state = 'down'; p.stun = 44; b.vy = 5; b.ground = false; }
    else { p.state = 'hitstun'; p.stun = HITSTUN[a.kind]; }
    b.vx = dx * a.push; b.vz = dz * a.push;
    const hs = HITSTOP[a.kind];
    p.freeze = hs; if (e) e.freeze = hs;
    p.comboT = 0;
    this.emit('phit', { kind: a.kind, dmg: Math.round(dmg), x: b.x - dx * b.r, y: b.y + Math.min(1.1, b.h * 0.6), z: b.z - dz * b.r, dx, dz });
    if (this.settings.god) p.hp = Math.max(p.hp, p.hpMax);
    if (p.hp <= 0) { p.hp = 0; p.ko = 90; this.emit('pko'); if (p.form !== 'human') this.forceHuman(false); }
    return 'hit';
  }

  forceHuman(fray: boolean) {
    const p = this.p;
    const was = p.form;
    if (fray && was !== 'human') { p.frayed[was] = 30 * 60; p.lockout = 10 * 60; this.emit('unravel', { form: was }); }
    this.formChange('human');
    p.state = p.state === 'move' || p.state === 'cocoon' ? 'free' : p.state; p.move = null; p.rt = null;
  }

  // ---------------------------------------------------------------- enemies
  updateEnemy(e: Enemy) {
    const p = this.p, b = e.b;
    if (e.hitFlash > 0) e.hitFlash--;
    if (e.freeze > 0) { if (e.freezeAt !== this.frame) e.freeze--; return; }
    if (e.shake > 0) e.shake--;
    if (e.sx.carry) return; // AIRMAIL holds it (powers.ts places it)
    if (e.kind === 'statue') { b.vx = b.vz = b.vy = 0; b.y = 0; b.ground = true; if (e.state === 'dead') { e.st++; return; } if (e.hp <= 0) { this.kill(e); return; } if (e.state !== 'idle') { e.state = 'idle'; e.st = 0; } return; } // (campaign) a lacquered person: still, until the shell breaks
    const ts = enemyStatus(this, e); this.ets = ts;
    if (e.state === 'dead') { e.st++; b.h = 0.5; b.vx *= 0.9; b.vz *= 0.9; this.integrateBody(b, G); return; }
    e.st += ts;
    if (e.dizzy > 0) { e.dizzy--; if (e.dizzy === 0) { e.stagger = 0; } }
    if (e.cracked > 0) { e.cracked--; if (e.cracked === 0 && e.kind === 'hound') e.coat = e.coatMax; }
    if (e.wallArmed > 0) e.wallArmed--;
    if (e.sx.float > 0 && e.state === 'air') { this.integrateBody(b, 0, true, DT * ts); if (e.wallArmed > 0) this.wallBounce(e); if (b.ground) { e.state = 'down'; e.st = 0; } return; }
    if (e.brokenT > 0) { e.brokenT--; if (e.brokenT === 0) { e.shield = true; this.emit('shieldup', { id: e.id }); } }
    if (this.attackToken === e.id && e.state !== 'windup' && e.state !== 'attack' && e.state !== 'recover') this.attackToken = -1;
    b.h = e.state === 'down' ? 0.5 : e.state === 'getup' ? e.hBase * 0.7 : e.hBase;
    // (PINTSIZE) a Mist Decoy draws every foe but a boss: they walk to it and swing at it
    const decoy = e.boss ? undefined : this.zones.find((z) => z.kind === 'decoy');
    const dx = (decoy ? decoy.x : p.b.x) - b.x, dz = (decoy ? decoy.z : p.b.z) - b.z, dist = Math.hypot(dx, dz);
    const face = (rate: number) => { b.yaw += clamp(angDiff(b.yaw, Math.atan2(dx, dz)), -rate, rate); };
    const gAir = G * AIR_G_SCALE;
    const neutral = () => { e.combo = { w: 0, gb: false, wb: false, otg: false, hits: 0, dropped: false }; };
    switch (e.state) {
      case 'air': {
        // (a boss juggled on the GPU hung about 2 s in the air, light as a doll: a boss falls at full weight)
        this.integrateBody(b, e.combo.dropped || e.boss ? G : gAir, true, DT * ts);
        if (e.wallArmed > 0) this.wallBounce(e);
        if (b.ground) {
          if (b.vyLanded! < -9 && e.lastHitKind === 'spike' && !e.combo.gb && !e.combo.dropped) { // ground bounce after a spike (a dropped juggle just lands)
            e.combo.gb = true; b.vy = launchV(gAir, 1.6); b.ground = false; b.y = 0.01; this.emit('bounce', { id: e.id, x: b.x, y: 0, z: b.z }); return;
          }
          // (powers) dropped from AIRMAIL's carry: the fall hurts by the height
          if (e.sx.dropH > 0) { const dmg = Math.round(5 + e.sx.dropH * 4); e.hp -= dmg; e.hitFlash = 6; this.emit('falldmg', { id: e.id, x: b.x, z: b.z, dmg, h: e.sx.dropH }); e.sx.dropH = 0; e.stagger = Math.min(e.staggerMax, e.stagger + 20); }
          if (e.hp <= 0) { this.kill(e); return; }
          e.state = 'down'; e.st = 0; b.vx *= 0.3; b.vz *= 0.3; this.emit('land', { id: e.id, x: b.x, z: b.z, heavy: true });
        }
        return;
      }
      case 'down': this.integrateBody(b, G); b.vx *= 0.85; b.vz *= 0.85; if (e.st > 50) { e.state = 'getup'; e.st = 0; } return;
      case 'getup': this.integrateBody(b, G); if (e.st > 22) { e.state = 'idle'; e.st = 0; neutral(); e.think = 20; } return;
      case 'stun': case 'recoil': {
        b.vx *= 0.86; b.vz *= 0.86; this.integrateBody(b, G);
        if (e.wallArmed > 0) this.wallBounce(e);
        if (e.st >= (e.stun || 18)) { e.state = 'idle'; e.st = 0; neutral(); e.think = 14 + Math.floor(this.rand() * 20); }
        return;
      }
      case 'broken': {
        b.vx *= 0.85; b.vz *= 0.85; this.integrateBody(b, G);
        if (e.st > 70) { e.state = 'idle'; e.st = 0; neutral(); e.think = 30; }
        return;
      }
      case 'stuck': b.vx = b.vz = 0; this.integrateBody(b, G); if (e.sx.lock <= 0 && e.st > 70) { e.state = 'idle'; e.st = 0; } return;
    }
    if (e.dizzy > 0) { b.vx *= 0.8; b.vz *= 0.8; this.integrateBody(b, G); return; }
    // traps: RUSH HOUR's set mud roots anything that walks in
    for (const t of this.traps) if (Math.hypot(b.x - t.x, b.z - t.z) < t.r && b.ground) { e.state = 'stuck'; e.st = 0; e.atk = null; t.life = Math.min(t.life, 20); if (this.attackToken === e.id) this.attackToken = -1; this.emit('stuck', { id: e.id }); return; }

    // (campaign 1-3) the Kite Drone flies its own pattern: it circles high, dives on you and climbs away (hit and run)
    if (e.kind === 'kite') { this.kiteStep(e, dx, dz, dist, ts); return; }
    if (e.state === 'windup' || e.state === 'attack' || e.state === 'recover') { this.enemyAttack(e, dist); return; }
    // ---- AI: approach, keep distance, strafe, take the attack token
    neutral();
    if (e.passive || p.ko > 0) { b.vx *= 0.8; b.vz *= 0.8; face(0.05); this.integrateBody(b, G); return; }
    // a foe knocked up onto a ledge with water or a drop between it and the player used to stand there for good (the fight
    // could not end): after 3 s up there it jumps back down towards where it came in
    if (b.ground && b.y > 0.6 && !e.boss && p.b.y < b.y - 0.5) {
      e.perch = (e.perch ?? 0) + 1;
      if (e.perch > 180) { const sx = e.spawn.x - b.x, sz = e.spawn.z - b.z, sl = Math.hypot(sx, sz) || 1; b.vy = 7; b.vx = sx / sl * 6; b.vz = sz / sl * 6; b.ground = false; e.perch = 0; this.emit('hopdown', { id: e.id }); this.integrateBody(b, G); return; }
    } else if (b.ground) e.perch = 0;
    if (!b.ground && (e.perch ?? 0) === 0 && b.y > 0.3 && e.state === 'idle') { this.integrateBody(b, G); return; } // (in the hop: no steering)
    e.think -= ts * (e.aggro ?? 1);
    const pref = e.kind === 'varnisher' ? 8.5 : e.kind === 'hound' ? 4.0 : 2.2;
    let tx = 0, tz = 0;
    const ux = dist > 0.01 ? dx / dist : 0, uz = dist > 0.01 ? dz / dist : 0;
    const spd = e.kind === 'hound' ? 5.5 : e.kind === 'varnisher' ? 3.2 : 2.2;
    if (dist > pref + 1) { tx = ux; tz = uz; }
    else if (dist < pref - 1.2) { tx = -ux; tz = -uz; }
    // strafe around the player
    tx += -uz * e.strafe * 0.6; tz += ux * e.strafe * 0.6;
    const tl = Math.hypot(tx, tz) || 1;
    b.vx += ((tx / tl) * spd * ts - b.vx) * 0.12; b.vz += ((tz / tl) * spd * ts - b.vz) * 0.12;
    // (powers) foes do not walk into the water channel
    if (this.water.some((w) => b.x + b.vx * 0.3 > w.x0 - 0.4 && b.x + b.vx * 0.3 < w.x1 + 0.4 && b.z + b.vz * 0.3 > w.z0 - 0.4 && b.z + b.vz * 0.3 < w.z1 + 0.4)) { b.vx *= -0.3; b.vz *= -0.3; }
    face((e.kind === 'shell' ? 0.026 : 0.15) * ts);
    this.integrateBody(b, G);
    if (e.think <= 0) {
      e.think = 30 + Math.floor(this.rand() * 50);
      // (PINTSIZE) it is in its mist: nobody can see an 8 cm marksman in fog. Foes hold their attacks; a boss guesses half the time
      if (p.pw.hidden > 0 && (!e.boss || this.rand() < 0.5)) { if (this.frame % 3 === 0) this.emit('losttrack', { id: e.id }); return; }
      if (this.rand() < 0.3) e.strafe = -e.strafe;
      const tokenFree = this.attackToken === -1 || !this.enemyById(this.attackToken) || this.attackToken === e.id;
      if (!tokenFree) return;
      let atk: EAttack | null = null;
      if (e.kind === 'hound') atk = dist < 1.9 ? EATK.nip : dist < 6.5 ? EATK.lunge : null;
      if (e.kind === 'varnisher') atk = dist < 2.2 ? EATK.swipe : dist < 14 ? EATK.glob : null;
      if (e.kind === 'shell') atk = dist < 2.6 ? EATK.bash : dist > 4.5 && dist < 11 ? EATK.charge : null;
      if (e.pick) atk = e.pick(e, dist);
      if (atk) { e.chainN = atk.chain ? atk.chain - 1 : 0; e.atk = atk; e.atkHit = false; e.state = 'windup'; e.st = 0; this.attackToken = e.id; this.emit('telegraph', { id: e.id, atk: atk.id, unblockable: !!atk.unblockable }); }
    }
  }

  /** the Kite Drone: a Halcyon kite-winged drone. It hovers 3.4 m up circling the player at ~6 m, then dives (a
   *  telegraphed 24 f windup: it rises and its lamp flares), cuts through at 15 m/s and climbs away. Out of reach up
   *  high (jump, launch, shoot or pull it down); a hit knocks it out of the air and the normal hit states take over. */
  kiteStep(e: Enemy, dx: number, dz: number, dist: number, ts: number) {
    const b = e.b, p = this.p, H = 3.4, k = DT * ts;
    b.ground = false;
    const face = () => { b.yaw += clamp(angDiff(b.yaw, Math.atan2(dx, dz)), -0.2 * ts, 0.2 * ts); };
    if (e.state === 'windup') {
      face(); b.vx *= 0.9; b.vz *= 0.9; b.vy = (H + 0.8 - b.y) * 3;
      if (e.st >= EATK.k_dive.windup) { e.state = 'attack'; e.st = 0; const tx = p.b.x - b.x, ty = p.b.y + 0.9 - b.y, tz = p.b.z - b.z, l = Math.hypot(tx, ty, tz) || 1; b.vx = tx / l * 15; b.vy = ty / l * 15; b.vz = tz / l * 15; this.emit('eswing', { id: e.id, atk: 'k_dive' }); }
    } else if (e.state === 'attack') {
      if (!e.atkHit && sphereCapsule(b.x, b.y, b.z, 0.7, p.b)) { const r = this.hitPlayer(e, EATK.k_dive, b.x, b.z); if (r !== 'dodged') e.atkHit = true; if (r !== 'hit' && r !== 'block' && r !== 'dodged') return; }
      if (b.y < 0.8) b.vy = Math.max(b.vy, 0);
      if (e.state === 'attack' && e.st >= EATK.k_dive.active) { e.state = 'recover'; e.st = 0; }
    } else if (e.state === 'recover') {
      b.vy += (6 - b.vy) * 0.1; b.vx *= 0.96; b.vz *= 0.96;
      if (e.st >= EATK.k_dive.recover) { e.state = 'idle'; e.st = 0; e.atk = null; if (this.attackToken === e.id) this.attackToken = -1; e.think = 60 + Math.floor(this.rand() * 60); }
    } else {
      // circle: a point 6 m from the player, swinging round; climb back to height
      e.state = dist > 0 ? e.state : 'idle';
      const a = Math.atan2(-dx, -dz) + 0.6 * e.strafe, tx = p.b.x + Math.sin(a) * 6.5, tz = p.b.z + Math.cos(a) * 6.5;
      const ux = tx - b.x, uz = tz - b.z, ul = Math.hypot(ux, uz) || 1, sp = Math.min(6, ul * 2);
      b.vx += (ux / ul * sp - b.vx) * 0.08; b.vz += (uz / ul * sp - b.vz) * 0.08; b.vy = (H + Math.sin(this.frame * 0.05 + e.id) * 0.3 - b.y) * 2.5;
      face();
      if (!e.passive && p.ko <= 0) {
        e.think -= ts * (e.aggro ?? 1);
        const tokenFree = this.attackToken === -1 || !this.enemyById(this.attackToken) || this.attackToken === e.id;
        if (e.think <= 0 && tokenFree && dist < 12) { e.atk = EATK.k_dive; e.atkHit = false; e.state = 'windup'; e.st = 0; this.attackToken = e.id; this.emit('telegraph', { id: e.id, atk: 'k_dive', unblockable: false }); }
        else if (e.think <= 0) e.think = 20;
      }
    }
    b.x += b.vx * k; b.y += b.vy * k; b.z += b.vz * k; b.y = Math.max(0.3, b.y);
    const m = ARENA - b.r; b.x = clamp(b.x, -m, m); b.z = clamp(b.z, -m, m);
  }

  enemyAttack(e: Enemy, dist: number) {
    const p = this.p, b = e.b, a = e.atk!;
    if (!a) { e.state = 'idle'; e.st = 0; if (this.attackToken === e.id) this.attackToken = -1; return; }
    const decoy = e.boss ? undefined : this.zones.find((z) => z.kind === 'decoy');
    const dx = (decoy ? decoy.x : p.b.x) - b.x, dz = (decoy ? decoy.z : p.b.z) - b.z;
    if (e.state === 'windup') {
      // track during the first 80% of the windup, then commit
      if (e.st < a.windup * 0.8) b.yaw += clamp(angDiff(b.yaw, Math.atan2(dx, dz)), -0.2 * this.ets, 0.2 * this.ets);
      b.vx *= 0.8; b.vz *= 0.8; this.integrateBody(b, G);
      if (e.st >= a.windup) {
        e.state = 'attack'; e.st = 0;
        if (a.proj) {
          const n = a.fan ?? 1;
          for (let i = 0; i < n; i++) {
            const yaw = b.yaw + (n > 1 ? (i / (n - 1) - 0.5) * 0.9 : 0), fx = Math.sin(yaw), fz = Math.cos(yaw);
            this.projs.push({ id: this.nextId++, x: b.x + fx * (0.6 + b.r), y: b.y + a.up, z: b.z + fz * (0.6 + b.r), vx: fx * (a.id === 'b_rivet' ? 20 : 13), vz: fz * (a.id === 'b_rivet' ? 20 : 13), life: 70, owner: e.id, reflected: false, atk: a.id === 'glob' ? undefined : a.id });
          }
          this.emit('fire', { id: e.id, n });
        } else {
          if (a.leap) { const air = 2 * a.leap / G; e.leapV = clamp(dist / air, 3, 15); b.vy = a.leap; b.ground = false; e.airborne = true; }
          this.emit('eswing', { id: e.id, atk: a.id });
        }
      }
      return;
    }
    if (e.state === 'attack') {
      // (campaign bosses) a leap flies to where the player was, and its hit is a shock ring when it lands
      if (a.leap) {
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        if (e.airborne) { b.vx = fx * (e.leapV ?? 6); b.vz = fz * (e.leapV ?? 6); }
        else { b.vx *= 0.7; b.vz *= 0.7; }
        this.integrateBody(b, G, false, DT * this.ets);
        if (e.airborne && b.ground && e.st > 3) {
          e.airborne = false; this.emit('shock', { id: e.id, x: b.x, y: b.y, z: b.z, r: a.radius });
          if (!e.atkHit && Math.hypot(p.b.x - b.x, p.b.z - b.z) < a.radius + p.b.r && p.b.y < b.y + 1.2) { e.atkHit = true; this.hitPlayer(e, a, b.x, b.z); }
          e.state = 'recover'; e.st = 0;
        } else if (e.st >= a.active) { e.airborne = false; e.state = 'recover'; e.st = 0; }
        return;
      }
      if (a.spin) b.yaw += (Math.PI * 2 / a.active) * this.ets;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      b.vx = fx * a.dash; b.vz = fz * a.dash; this.integrateBody(b, G, false, DT * this.ets);
      if (a.spin && !e.atkHit) {
        if (Math.hypot(p.b.x - b.x, p.b.z - b.z) < a.radius + p.b.r && p.b.y < b.y + a.up + 1.0) {
          const r = this.hitPlayer(e, a, b.x, b.z); if (r !== 'dodged') e.atkHit = true;
          if (r !== 'hit' && r !== 'block' && r !== 'dodged') return;
        }
        if (e.state === 'attack' && e.st >= a.active) { e.state = 'recover'; e.st = 0; }
        return;
      }
      if (!e.atkHit && !a.proj) {
        const cx = b.x + fx * (b.r + a.reach * 0.6), cz = b.z + fz * (b.r + a.reach * 0.6), cy = b.y + a.up;
        if (sphereCapsule(cx, cy, cz, a.radius, p.b) || this.sphereHitsFP(cx, cy, cz, a.radius, p.b, this.playerFP())) {
          const r = this.hitPlayer(e, a, b.x, b.z);
          if (r !== 'dodged') e.atkHit = true;
          if ((r === 'hit' || r === 'block') && e.state === 'attack') { e.state = 'recover'; e.st = 0; }
          if (r !== 'hit' && r !== 'block' && r !== 'dodged') return; // parried: state set by hitPlayer
        }
      }
      // a charging Shellback that hits a wall stuns itself
      if (a.id === 'charge' && this.hitsWall(b)) { e.state = 'broken'; e.shield = false; e.brokenT = 150; e.st = 0; e.atk = null; b.vx = -fx * 3; b.vz = -fz * 3; if (this.attackToken === e.id) this.attackToken = -1; this.emit('wallstun', { id: e.id, x: b.x, y: b.y + 1, z: b.z }); return; }
      if (e.state === 'attack' && e.st >= a.active) { e.state = 'recover'; e.st = 0; }
      return;
    }
    if (e.state === 'recover') {
      b.vx *= 0.8; b.vz *= 0.8; this.integrateBody(b, G);
      // (campaign bosses) a chain goes straight into the next swing of the same attack, faster
      if (e.chainN && e.chainN > 0 && e.st >= Math.round(a.recover * 0.4)) { e.chainN--; e.state = 'windup'; e.st = Math.round(a.windup * 0.35); e.atkHit = false; this.emit('telegraph', { id: e.id, atk: a.id, unblockable: !!a.unblockable }); return; }
      if (e.st >= a.recover) { e.state = 'idle'; e.st = 0; e.atk = null; if (this.attackToken === e.id) this.attackToken = -1; e.think = (e.boss ? 18 : 30) + Math.floor(this.rand() * (e.boss ? 24 : 40)); }
    }
  }

  wallBounce(e: Enemy) {
    const b = e.b, sp = Math.hypot(b.vx, b.vz);
    if (sp < 5 || !this.hitsWall(b)) return;
    if (!e.combo.wb && !e.combo.dropped) {
      e.combo.wb = true; e.wallArmed = 0;
      b.vx = -b.vx * 0.35; b.vz = -b.vz * 0.35; b.vy = launchV(G * AIR_G_SCALE, 1.3); b.ground = false; e.state = 'air'; e.st = 0;
      this.emit('wallbounce', { id: e.id, x: b.x, y: b.y + 0.8, z: b.z });
    } else { b.vx *= -0.2; b.vz *= -0.2; e.wallArmed = 0; this.emit('wallsplat', { id: e.id, x: b.x, y: b.y + 0.8, z: b.z }); }
  }

  hitsWall(b: Body) {
    const m = ARENA - b.r - 0.05;
    if (Math.abs(b.x) >= m || Math.abs(b.z) >= m) return true;
    for (const x of this.boxes) if (b.y < x.top - 0.3 && (x.bottom === undefined || b.y + b.h > x.bottom) && b.x > x.x0 - b.r - 0.06 && b.x < x.x1 + b.r + 0.06 && b.z > x.z0 - b.r - 0.06 && b.z < x.z1 + b.r + 0.06) return true;
    return false;
  }

  updateProjs() {
    const p = this.p;
    for (const q of this.projs) {
      const k = q.reflected ? 1 : this.eSlow > 0 ? 0.3 : 1;
      q.x += q.vx * DT * k; q.z += q.vz * DT * k; if (k === 1 || this.frame % 3 === 0) q.life--;
      // (powers) stone walls and rafts stop a glob
      if (this.boxes.some((x) => x.kind && x.kind !== 'foam' && q.x > x.x0 && q.x < x.x1 && q.z > x.z0 && q.z < x.z1 && q.y < x.top)) { q.life = 0; this.emit('wallblock', { x: q.x, y: q.y, z: q.z }); }
      if (q.reflected) {
        for (const e of this.enemies) if (e.state !== 'dead' && sphereCapsule(q.x, q.y, q.z, 0.4, e.b)) {
          q.life = 0; e.hp -= 12; e.state = 'stuck'; e.st = 0; e.atk = null; e.freeze = 6; if (this.attackToken === e.id) this.attackToken = -1;
          this.emit('hit', { id: e.id, kind: 'heavy', dmg: 12, form: p.form, move: 'reflect', x: q.x, y: q.y, z: q.z, dx: 0, dz: 0, hs: 6, enemy: e.kind, combo: p.combo });
          if (e.hp <= 0) this.kill(e);
        }
      } else if (q.life > 0 && sphereCapsule(q.x, q.y, q.z, 0.35, p.b)) {
        const r = this.hitPlayer(this.enemyById(q.owner), q.atk ? EATK[q.atk] : EATK.glob, q.x - q.vx * 0.05, q.z - q.vz * 0.05, q);
        if (r === 'hit') q.life = 0;
      }
      if (Math.abs(q.x) > ARENA || Math.abs(q.z) > ARENA) q.life = 0;
      if (q.life <= 0) this.emit('splat', { x: q.x, y: q.y, z: q.z });
    }
    this.projs = this.projs.filter((q) => q.life > 0);
  }

  updateBubbles() {
    // (powers) stuck bubbles ride on their foe
    for (const u of this.bubbles) if (u.stick) { const e = this.enemyById(u.e); if (e) { const c = Math.cos(e.b.yaw), sn = Math.sin(e.b.yaw); u.x = e.b.x + c * (u.ox ?? 0) + sn * e.b.r * 0.7; u.y = e.b.y + e.b.h * 0.55 + (u.oy ?? 0); u.z = e.b.z - sn * (u.ox ?? 0) + c * e.b.r * 0.7; } }
    for (const u of this.bubbles) {
      if (u.f !== this.frame) continue;
      const e = this.enemyById(u.e);
      if (u.chain) {
        // a chain burst: 1.6 m round it, every foe in it is hurt and bounced up; it sets off the bubbles near it 4 f later
        this.emit('pop', { x: u.x, y: u.y, z: u.z, big: true, chain: true });
        for (const o of this.enemies) {
          if (o.state === 'dead' || Math.hypot(o.b.x - u.x, o.b.z - u.z) > 1.6 + o.b.r) continue;
          const hit: Hit = { at: 0, dmg: u.dmg, stagger: 8, kind: 'light', reach: 0, up: 1, radius: 1, push: 1.2, juggle: 1 };
          this.applyHitToEnemy(o, MOVES.o_P3, hit, { x: u.x, z: u.z, remote: true });
          if (o.state !== 'stuck') { if (o.state !== 'air') { o.state = 'air'; o.st = 0; o.atk = null; o.b.ground = false; o.combo.dropped = false; } o.b.vy = Math.max(o.b.vy, launchV(G * AIR_G_SCALE, 1.1)); }
        }
        for (const v of this.bubbles) if (v !== u && v.f > this.frame && Math.hypot(v.x - u.x, v.y - u.y, v.z - u.z) < 3.2) { v.chain = true; v.f = Math.min(v.f, this.frame + 4); }
        continue;
      }
      this.emit('pop', { x: u.x, y: u.y, z: u.z, big: u.big });
      if (!e) continue;
      if (e.kind === 'shell' && e.shield && e.state !== 'air') { continue; }
      e.hp -= e.coat > 0 ? u.dmg * 0.3 : u.dmg; e.hitFlash = 4; e.shake = 2; e.freeze = Math.max(e.freeze, 2); e.freezeAt = this.frame;
      if (e.state === 'stun') e.stun = Math.max(e.stun || 0, e.st + 8);
      if (e.state === 'air' && !e.combo.dropped) e.b.vy = Math.max(e.b.vy, 1.2);
      if (e.dizzy <= 0) { e.stagger += 3; if (e.stagger >= e.staggerMax) { e.stagger = e.staggerMax; e.dizzy = 300; this.emit('dizzy', { id: e.id }); } }
      this.p.combo++; this.p.comboT = 100;
      if (e.hp <= 0 && e.state !== 'air') this.kill(e);
    }
    this.bubbles = this.bubbles.filter((u) => u.f > this.frame);
  }

  updateTraps() { for (const t of this.traps) t.life--; this.traps = this.traps.filter((t) => t.life > 0); }

  updateMeters() {
    const p = this.p;
    if (p.comboT > 0) { p.comboT--; if (p.comboT === 0) p.combo = 0; }
    if (p.lockout > 0) p.lockout--;
    for (const f of FORMS) if (p.frayed[f] > 0) p.frayed[f]--;
    const inCombat = this.enemies.some((e) => e.state !== 'dead' && Math.hypot(e.b.x - p.b.x, e.b.z - p.b.z) < 30);
    if (p.form !== 'human') {
      if (inCombat && this.settings.warmthDrain) p.warmth -= DT * STATS[p.form].drain * (p.pw.flying ? 1.6 : 1);
      if (p.warmth <= 0) { p.warmth = 0; this.forceHuman(true); }
    } else p.warmth = Math.min(p.warmthMax, p.warmth + p.warmthMax * 0.1 * DT);
    if (this.settings.infiniteSpark) p.spark = p.sparkMax;
    if (this.settings.god) { p.hp = p.hpMax; p.warmth = Math.max(p.warmth, p.warmthMax * 0.5); }
    // RUSH HOUR's speed: from running speed and combo pace
    if (p.form === 'rush') {
      const v = Math.hypot(p.b.vx, p.b.vz) / STATS.rush.sprint;
      p.pace = Math.max(0, p.pace - 0.6 * DT);
      const target = clamp(Math.max(v, p.pace), 0, 1);
      p.speed += (target - p.speed) * (target > p.speed ? 0.12 : 0.04);
    }
  }

  // ---------------------------------------------------------------- physics
  physics(tvx: number, tvz: number, _steer: boolean, accel = 70) {
    const b = this.p.b;
    const k = Math.min(1, accel * DT / Math.max(0.001, Math.hypot(tvx - b.vx, tvz - b.vz)));
    b.vx += (tvx - b.vx) * k; b.vz += (tvz - b.vz) * k;
    if (b.ground && tvx === 0 && tvz === 0 && accel < 100) { b.vx *= 0.82; b.vz *= 0.82; }
    this.integrate();
  }
  integrate(gScale = 1) {
    const p = this.p; const wasGround = p.b.ground;
    const h = p.state === 'slide' ? 0.7 : STATS[p.form].height;
    p.b.h = h;
    this.integrateBody(p.b, G * gScale);
    if (!wasGround && p.b.ground) { p.airDodge = true; this.emit('pland', { v: p.b.vyLanded, form: p.form }); }
  }

  integrateBody(b: Body & { vyLanded?: number }, g: number, _air = false, dt = DT) {
    if (!b.ground) b.vy -= g * dt;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
    // arena walls
    const m = ARENA - b.r;
    if (b.x > m) { b.x = m; } if (b.x < -m) { b.x = -m; } if (b.z > m) { b.z = m; } if (b.z < -m) { b.z = -m; }
    // boxes
    let floor = 0;
    for (const x of this.boxes) {
      const inX = b.x > x.x0 - b.r && b.x < x.x1 + b.r, inZ = b.z > x.z0 - b.r && b.z < x.z1 + b.r;
      if (!inX || !inZ) continue;
      const bottom = x.bottom ?? 0;
      if (b.y + b.h <= bottom + 0.02) continue; // passes under (the slide bar)
      const innerX = b.x > x.x0 && b.x < x.x1, innerZ = b.z > x.z0 && b.z < x.z1;
      // (GPU look at 1-1: BRAWNSTONE stood on his own stacked Fault Slam walls and the camera rode up with him) the hero never
      // stands on a power's stone walls: he slides off their tops like off a foe's shoulders; foes still can
      const own = x.kind === 'stone' && b === this.p.b;
      if (!own && b.y >= x.top - 0.45 && (innerX || innerZ || b.y >= x.top - 0.05) && x.bottom === undefined) { floor = Math.max(floor, x.top); continue; }
      if (own && b.y >= x.top - 0.45) { const cx = (x.x0 + x.x1) / 2, cz = (x.z0 + x.z1) / 2, dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz) || 1; b.x += dx / d * 0.12; b.z += dz / d * 0.12; continue; }
      if (b.y >= x.top - 0.02) continue;
      // push out along the shallowest axis
      const pen = [b.x - (x.x0 - b.r), (x.x1 + b.r) - b.x, b.z - (x.z0 - b.r), (x.z1 + b.r) - b.z];
      const i = pen.indexOf(Math.min(...pen));
      if (i === 0) { b.x = x.x0 - b.r; b.vx = Math.min(b.vx, 0); } else if (i === 1) { b.x = x.x1 + b.r; b.vx = Math.max(b.vx, 0); }
      else if (i === 2) { b.z = x.z0 - b.r; b.vz = Math.min(b.vz, 0); } else { b.z = x.z1 + b.r; b.vz = Math.max(b.vz, 0); }
    }
    if (b.y <= floor) { if (!b.ground) b.vyLanded = b.vy; b.y = floor; if (b.vy < 0) b.vy = 0; b.ground = true; }
    else if (b.ground && b.y > floor + 0.05) { b.ground = false; }
    else if (b.ground) { b.y = floor; }
  }

  /** a body's footprint on the ground: a rounded rectangle (inner corners c, corner radius r) that holds the drawn pose
   *  (src/sim/reach.gen.ts: forward, back and side reach from the feet) */
  footprint(b: Body, fpv: [number, number, number] | undefined) {
    const f = fpv ? fpv[0] : b.r, bk = fpv ? fpv[1] : b.r, sd = fpv ? Math.max(0.2, fpv[2]) : b.r;
    const r = Math.min(0.35, sd, (f + bk) / 2), w = sd - r, z0 = -bk + r, z1 = Math.max(z0, f - r);
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), rx = fz, rz = -fx; // forward and right on the ground
    const pt = (x: number, z: number): [number, number] => [b.x + rx * x + fx * z, b.z + rz * x + fz * z];
    return { c: [pt(-w, z0), pt(w, z0), pt(w, z1), pt(-w, z1)], r, ax: [[fx, fz], [rx, rz]] as [number, number][] };
  }
  /** a hit sphere touching a body's drawn footprint (bodies are kept apart by their footprints, so hits must reach them) */
  sphereHitsFP(cx: number, cy: number, cz: number, r: number, b: Body, fpv: [number, number, number] | undefined) {
    if (!fpv || cy < b.y - r || cy > b.y + b.h + r) return false;
    const f = this.footprint(b, fpv), q = rectSep(f.c, f.ax, [[cx, cz], [cx, cz], [cx, cz], [cx, cz]], [[1, 0], [0, 1]]);
    return q.d < r + f.r;
  }
  playerFP(): [number, number, number] | undefined {
    const p = this.p, t = STATE_FP[p.form];
    if (p.ko > 0) return t.down;
    if (p.state === 'move' && p.move) {
      const m = MOVE_FP[p.move.id];
      if (m) {
        const i = clamp(Math.floor(p.mf), 0, m.length - 1);
        // a finisher or super (always connects) clears room ahead of time: foes back off from where the body will land
        if (p.move.kind !== 'finisher' && p.move.kind !== 'super') return m[i];
        let v = m[i]; for (let k = i + 1; k <= Math.min(m.length - 1, i + 8); k++) v = [Math.max(v[0], m[k][0]), Math.max(v[1], m[k][1]), Math.max(v[2], m[k][2])];
        return v;
      }
    }
    if (p.state === 'free') return p.b.ground ? t.free : t.air;
    return t[p.state] ?? t.free;
  }

  separate() {
    // every body keeps out of every other body's footprint (what is drawn, arms and fallen bodies included), at most
    // 0.45 m a frame so it reads as a shove. A committed player (in a move) holds its ground; a Seep pours around foes.
    const p = this.p;
    const live = this.enemies.filter((e) => e.state !== 'dead');
    const bodies: { b: Body; fp: [number, number, number] | undefined; w: number; fr: boolean }[] = [];
    const seep = (p.state === 'move' && !!p.move?.seep) || (p.state === 'dodge' && p.form === 'rush' && !p.pw.glass) || p.state === 'swing';
    // (PINTSIZE) riding inside a foe's armour, or on its limb for the counter: it is not a body in anyone's way
    if (!(p.pw.ride >= 0 || (p.state === 'move' && p.move?.id === 'p_K'))) bodies.push({ b: p.b, fp: this.playerFP(), w: seep ? 1 : p.state === 'move' ? 0 : 0.5, fr: p.freeze > 0 || this.pFrozenNow });
    for (const e of live) if (!e.sx.carry) bodies.push({ b: e.b, fp: STATE_FP[e.kind === 'statue' ? 'human' : e.kind][e.state] ?? STATE_FP[e.kind === 'statue' ? 'human' : e.kind].idle, w: 0.5, fr: e.freeze > 0 || this.frozenNow.has(e.id) });
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const A = bodies[i], C = bodies[j], a = A.b, c = C.b;
      if (a.y > c.y + c.h || c.y > a.y + a.h) continue;
      const fa = this.footprint(a, A.fp), fc = this.footprint(c, C.fp);
      const q = rectSep(fa.c, fa.ax, fc.c, fc.ax);
      const need = fa.r + fc.r;
      if (q.d >= need) continue;
      let ux = q.ux, uz = q.uz;
      if (Math.hypot(ux, uz) < 1e-6) { ux = c.x - a.x; uz = c.z - a.z; const l = Math.hypot(ux, uz); if (l < 1e-6) { ux = Math.sin(a.yaw); uz = Math.cos(a.yaw); } else { ux /= l; uz /= l; } }
      let k = Math.min(need - q.d, 0.45);
      if (i === 0 && seep && A.w === 1) {
        // a Seep pours round the side of a foe without losing its speed: only the sideways part of the shove applies
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), rx = fz, rz = -fx;
        let side = ux * rx + uz * rz; if (Math.abs(side) < 0.2) side = ((c.x - a.x) * rx + (c.z - a.z) * rz) > 0 ? 0.2 : -0.2;
        ux = rx * Math.sign(side); uz = rz * Math.sign(side); k = Math.min(0.45, k / Math.max(0.2, Math.abs(side)));
      }
      // hit-stop is a true freeze: a frozen body does not get shoved (the other one takes it, or nobody does)
      if (A.fr && C.fr) continue;
      let wa = i === 0 ? A.w : 0.5; if (A.fr) wa = 0; else if (C.fr) wa = 1;
      const wc = 1 - wa;
      a.x -= ux * k * wa; a.z -= uz * k * wa; c.x += ux * k * wc; c.z += uz * k * wc;
    }
  }

  touchWall(): { nx: number; nz: number; top: number } | null {
    const b = this.p.b, m = ARENA - b.r - 0.08;
    if (b.x >= m) return { nx: -1, nz: 0, top: 99 }; if (b.x <= -m) return { nx: 1, nz: 0, top: 99 };
    if (b.z >= m) return { nx: 0, nz: -1, top: 99 }; if (b.z <= -m) return { nx: 0, nz: 1, top: 99 };
    for (const x of this.boxes) {
      if (x.top - b.y < 1.6 || x.bottom !== undefined) continue;
      const e = 0.1, t = x.top;
      if (b.z > x.z0 && b.z < x.z1) { if (Math.abs(b.x - (x.x0 - b.r)) < e) return { nx: -1, nz: 0, top: t }; if (Math.abs(b.x - (x.x1 + b.r)) < e) return { nx: 1, nz: 0, top: t }; }
      if (b.x > x.x0 && b.x < x.x1) { if (Math.abs(b.z - (x.z0 - b.r)) < e) return { nx: 0, nz: -1, top: t }; if (Math.abs(b.z - (x.z1 + b.r)) < e) return { nx: 0, nz: 1, top: t }; }
    }
    return null;
  }
  /** the best swing hook within range, above the player */
  anchorFor(range: number) {
    const b = this.p.b; let best: Anchor | null = null, bs = 1e9;
    for (const a of this.anchors) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > range || a.y < b.y + 2) continue; const dot = (a.x - b.x) * Math.sin(b.yaw) + (a.z - b.z) * Math.cos(b.yaw); const s = d - dot * 0.6; if (s < bs) { bs = s; best = a; } }
    return best;
  }

  findLedge(maxH: number) {
    const p = this.p, b = p.b, d = this.moveDir!;
    for (const x of this.boxes) {
      if (x.bottom !== undefined || x.kind === 'stone') continue; // (no mantling onto a power's stone walls: see integrateBody)
      const rise = x.top - b.y;
      if (rise < 0.45 || rise > maxH) continue;
      const px = b.x + d.x * (b.r + 0.12), pz = b.z + d.z * (b.r + 0.12);
      if (px < x.x0 || px > x.x1 || pz < x.z0 || pz > x.z1) continue;
      if (!b.ground && b.vy > 2) continue;
      const len = Math.round(10 + rise * 8);
      return { x0: b.x, y0: b.y, z0: b.z, x1: clamp(b.x + d.x * (b.r + 0.4), x.x0 + 0.1, x.x1 - 0.1), y1: x.top, z1: clamp(b.z + d.z * (b.r + 0.4), x.z0 + 0.1, x.z1 - 0.1), f: 0, len };
    }
    return null;
  }

  blockedAbove(h: number) { const b = this.p.b; return this.boxes.some((x) => x.bottom !== undefined && b.x > x.x0 - b.r && b.x < x.x1 + b.r && b.z > x.z0 - b.r && b.z < x.z1 + b.r && b.y + h > x.bottom); }

  /** a compact hash of the state, for the determinism test */
  hash(): string {
    const p = this.p; const r = (v: number) => Math.round(v * 1000);
    let s = `${this.frame}|${p.form}|${p.state}|${r(p.b.x)},${r(p.b.y)},${r(p.b.z)}|${r(p.hp)}|${p.combo}`;
    for (const e of this.enemies) s += `|${e.id}:${e.state}:${r(e.b.x)},${r(e.b.y)},${r(e.b.z)}:${r(e.hp)}`;
    let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }
}

/** two convex quads on the ground: their distance d along unit u (from the first towards the second); d < 0 when they
 *  overlap (then u is the shallowest way out) */
function rectSep(A: [number, number][], aAx: [number, number][], C: [number, number][], cAx: [number, number][]) {
  let minO = Infinity, ox = 0, oz = 0, sep = false;
  for (const [nx, nz] of [...aAx, ...cAx]) {
    let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
    for (const [x, z] of A) { const v = x * nx + z * nz; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
    for (const [x, z] of C) { const v = x * nx + z * nz; c0 = Math.min(c0, v); c1 = Math.max(c1, v); }
    if (a1 < c0 || c1 < a0) { sep = true; break; }
    const o1 = a1 - c0, o2 = c1 - a0; // push C along +n by o1, or along -n by o2
    if (o1 < minO) { minO = o1; ox = nx; oz = nz; } if (o2 < minO) { minO = o2; ox = -nx; oz = -nz; }
  }
  if (!sep) return { d: -minO, ux: ox, uz: oz };
  let best = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const p = A[i], p2 = A[(i + 1) % 4], q = C[j], q2 = C[(j + 1) % 4];
    const r = seg2(p[0], p[1], p2[0], p2[1], q[0], q[1], q2[0], q2[1]);
    if (r.d < best) { best = r.d; bx = r.dx; bz = r.dz; }
  }
  return { d: best, ux: best > 1e-9 ? bx / best : 0, uz: best > 1e-9 ? bz / best : 0 };
}

/** closest points of 2D segments p0-p1 and q0-q1: the vector from the first to the second and its length */
function seg2(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, ex: number, ez: number) {
  const ux = bx - ax, uz = bz - az, vx = ex - cx, vz = ez - cz, wx = ax - cx, wz = az - cz;
  const A = ux * ux + uz * uz, Bv = ux * vx + uz * vz, C = vx * vx + vz * vz, D = ux * wx + uz * wz, E = vx * wx + vz * wz;
  let s = 0, t = 0;
  if (A < 1e-9 && C < 1e-9) { s = 0; t = 0; }
  else if (A < 1e-9) t = clamp(E / C, 0, 1);
  else if (C < 1e-9) s = clamp(-D / A, 0, 1);
  else {
    const den = A * C - Bv * Bv;
    s = den > 1e-9 ? clamp((Bv * E - C * D) / den, 0, 1) : 0;
    t = (Bv * s + E) / C;
    if (t < 0) { t = 0; s = clamp(-D / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((Bv - D) / A, 0, 1); }
  }
  const dx = (cx + vx * t) - (ax + ux * s), dz = (cz + vz * t) - (az + uz * s);
  return { dx, dz, d: Math.hypot(dx, dz) };
}

export function sphereCapsule(cx: number, cy: number, cz: number, r: number, b: Body) {
  const y = clamp(cy, b.y + b.r * 0.5, b.y + b.h - b.r * 0.5);
  const dx = cx - b.x, dy = cy - y, dz = cz - b.z;
  return dx * dx + dy * dy + dz * dz < (r + b.r) * (r + b.r);
}
