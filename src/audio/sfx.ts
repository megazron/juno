const N2 = (s: Sfx, ty: BiquadFilterType, f0: number, f1: number, q: number, d: number, v: number) => s.noise(ty, f0, f1, q, d, v);
// All sound is synthesized here with the Web Audio API: no samples, no third-party audio.
// A hit is three layers (body thump, material crack, sweetener click) plus a sub-bass on heavies and finishers.
import type { FormId, HitKind } from '../sim/moves.ts';
import { Score } from './score/conductor.ts';
import { Samples } from './samples.ts';
import { CALM } from '../ui/look.ts';

/** the music bus level (the score is mixed to about -16 LUFS on its own; this sits it under the effects) */
const MUSIC = 0.5;
type Mat = 'brick' | 'club' | 'goo' | 'kick' | 'lacquer' | 'metal' | 'shell';
export class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode; bus!: DynamicsCompressorNode; tap!: MediaStreamAudioDestinationNode; musicG!: GainNode;
  noiseBuf!: AudioBuffer; lastSuper = -9;
  muted = false; started = false; rec: Samples | null = null;
  /** the surface under the player's feet, set by the level (steel deck, grating, wood, stone) */
  surface = 'steel';
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
    this.ctx = new C();
    this.bus = this.ctx.createDynamicsCompressor(); this.bus.threshold.value = -14; this.bus.ratio.value = 4; this.bus.attack.value = 0.002; this.bus.release.value = 0.12;
    this.master = this.ctx.createGain(); this.master.gain.value = 0.7;
    // a brick-wall limiter last, so stacked hit layers never clip
    const lim = this.ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.bus.connect(this.master); this.master.connect(lim); lim.connect(this.ctx.destination);
    this.tap = this.ctx.createMediaStreamDestination(); lim.connect(this.tap);
    // music has its own path past the effects compressor (the hits used to pump it down), and a gentle, deliberate duck
    this.musicG = this.ctx.createGain(); this.musicG.gain.value = MUSIC; this.musicG.connect(this.master);
    const n = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, n, n);
    const d = this.noiseBuf.getChannelData(0); let s = 1; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    this.rec = new Samples(this.ctx, this.bus);
    this.started = true;
    this.music();
  }
  get t() { return this.ctx!.currentTime; }
  ok() { return !!this.ctx && !this.muted; }

  private env(g: GainNode, t: number, a: number, peak: number, dec: number) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  osc(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0, dest: AudioNode = this.bus, attack = 0.002) {
    // (quality reset) no bleeps: in the calm mix a pitched tone above the body range becomes a short band of noise at
    // that pitch (the transient stays, the beep goes); low sines stay, they are the weight of a hit or a step
    if (CALM && dest === this.bus && (f0 > 260 || (type !== 'sine' && f0 > 140))) { this.noise('bandpass', f0, f1, 2.2, Math.min(dur, 0.12), vol * 0.45, at, attack); return; }
    const c = this.ctx!, t = this.t + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this.env(g, t, attack, vol, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + attack + dur + 0.05);
  }
  noise(type: BiquadFilterType, f0: number, f1: number, q: number, dur: number, vol: number, at = 0, attack = 0.001) {
    const c = this.ctx!, t = this.t + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    this.env(g, t, attack, vol, dur); s.connect(f); f.connect(g); g.connect(this.bus);
    s.start(t, Math.random() * 0.5); s.stop(t + attack + dur + 0.05);
  }

  matFor(form: FormId, enemy?: string, glance?: boolean): Mat {
    if (glance) return 'lacquer';
    if (enemy === 'shell') return 'shell';
    return form === 'brawn' ? 'brick' : form === 'onetwo' ? 'club' : form === 'rush' ? 'goo' : form === 'uturn' ? 'metal' : form === 'pintsize' ? 'club' : 'kick';
  }
  /** dip the music a little under a big moment (dB, seconds back up) */
  duck(db: number, back: number) {
    if (!this.ctx) return;
    const g = this.musicG.gain, t = this.ctx.currentTime, k = Math.pow(10, -db / 20) * MUSIC;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(k, t + 0.015); g.setTargetAtTime(MUSIC, t + 0.05, back / 3);
  }
  hit(kind: HitKind, mat: Mat, glance = false) {
    if (!this.ok()) return;
    { const big0 = kind === 'finisher' || kind === 'super', hv = big0 || kind === 'heavy' || kind === 'launcher' || kind === 'spike';
      if (this.rec?.play(`hit.${hv ? 'heavy' : 'light'}.${mat}`, hv ? 1 : 0.8) ) { if (big0) this.duck(6, 0.6); else if (hv) this.duck(2.5, 0.25); this.score?.activity(big0 ? 0.5 : hv ? 0.25 : 0.08); if (hv) this.rec.play('hit.tail', 0.6); return; } }
    const big = kind === 'finisher' || kind === 'super', heavy = big || kind === 'heavy' || kind === 'launcher' || kind === 'spike';
    if (big) this.duck(6, 0.6); else if (heavy) this.duck(2.5, 0.25);
    this.score?.activity(big ? 0.5 : heavy ? 0.25 : 0.08);
    if (kind === 'super' && this.t - this.lastSuper > 3) { this.lastSuper = this.t; this.score?.sting('super', 4); }
    if (glance) { this.osc('sine', 3200, 2600, 0.09, 0.18); this.osc('triangle', 4800, 4200, 0.06, 0.08, 0.004); this.noise('highpass', 6000, 5000, 1, 0.04, 0.12); return; }
    // body
    this.osc('sine', heavy ? 150 : 210, heavy ? 42 : 70, heavy ? 0.28 : 0.13, heavy ? 0.9 : 0.6);
    // material
    if (mat === 'brick') { this.noise('lowpass', 2200, 300, 0.8, heavy ? 0.3 : 0.14, heavy ? 0.9 : 0.6); this.noise('bandpass', 900, 500, 2, 0.08, 0.4, 0.01); }
    if (mat === 'club') { this.noise('bandpass', 2600, 1200, 1.5, 0.08, 0.6); this.osc('triangle', 900, 300, 0.07, 0.25); }
    if (mat === 'goo') { this.noise('bandpass', 700, 2400, 3, 0.1, 0.5); this.osc('sine', 300, 900, 0.08, 0.25, 0.005); if (heavy) this.osc('triangle', 1800, 1400, 0.12, 0.12, 0.03); }
    if (mat === 'kick') { this.noise('bandpass', 1600, 700, 1.2, 0.07, 0.45); }
    if (mat === 'shell') { this.osc('square', 520, 480, 0.18, 0.12); this.osc('square', 780, 700, 0.15, 0.08); this.noise('bandpass', 3000, 2000, 4, 0.1, 0.3); }
    if (mat === 'metal') { this.osc('square', 420, 300, 0.08, 0.1); this.noise('bandpass', 2200, 1200, 2, 0.1, 0.5); }
    if (mat === 'lacquer') { this.osc('sine', 2400, 2000, 0.2, 0.2); this.noise('highpass', 4000, 3000, 1, 0.12, 0.3); }
    // sweetener
    this.noise('highpass', 7000, 6000, 0.7, 0.025, heavy ? 0.5 : 0.35);
    if (heavy) this.osc('sine', 60, 38, big ? 0.7 : 0.35, big ? 1.0 : 0.6);
    if (kind === 'launcher') this.noise('bandpass', 400, 2600, 2, 0.25, 0.35, 0.02);
    if (big) { this.noise('lowpass', 1200, 80, 0.7, 0.9, 0.8, 0.02); this.osc('sawtooth', 110, 55, 0.5, 0.15, 0.0); }
  }
  whoosh(kind: string, form: FormId) {
    if (!this.ok()) return;
    const big = kind === 'heavy' || kind === 'launcher' || kind === 'finisher' || kind === 'super' || kind === 'spike';
    const f = form === 'brawn' ? 0.6 : form === 'rush' ? 1.5 : 1;
    this.noise('bandpass', 500 * f, (big ? 2200 : 1600) * f, 1.4, big ? 0.22 : 0.12, big ? 0.3 : 0.18);
  }
  pop(big = false) { if (!this.ok()) return; this.osc('sine', big ? 300 : 600, big ? 1200 : 1800, big ? 0.14 : 0.07, big ? 0.5 : 0.3); this.noise('bandpass', 2500, 4000, 2, 0.04, big ? 0.3 : 0.18); if (big) this.osc('sine', 80, 40, 0.4, 0.6); }
  parry(perfect: boolean) {
    if (!this.ok()) return;
    this.osc('sine', 1760, 1700, perfect ? 0.9 : 0.4, 0.4); this.osc('sine', 2640, 2600, perfect ? 0.7 : 0.3, 0.2); this.noise('highpass', 5000, 4000, 1, 0.06, 0.4);
    if (perfect) { this.osc('triangle', 440, 220, 0.8, 0.25, 0.02); this.noise('lowpass', 300, 2000, 1, 0.6, 0.2, 0.0, 0.2); }
  }
  /** (campaign 1-1) the storm bed: rain hiss on the deck and a gusting wind, looped under everything */
  rainBed() {
    if (!this.ctx) return; const c = this.ctx;
    // recorded beds when present: rain on steel, the sea against the hull, wind in the rigging
    if (this.rec && !this.rec.ready) { setTimeout(() => this.rainBed(), 250); return; }
    if (this.rec?.ready && this.rec.has('bed.rain')) { this.rec.loop('bed.rain', 0.5); this.rec.loop('bed.sea', 0.4); this.rec.loop('bed.wind', 0.35); return; }
    const mk = (type: BiquadFilterType, f: number, q: number, v: number) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = v; s.connect(fl); fl.connect(g); g.connect(this.bus); s.start(0, Math.random()); return g; };
    mk('highpass', 2400, 0.5, 0.05); mk('bandpass', 900, 0.6, 0.035);
    const wind = mk('bandpass', 320, 1.4, 0.0), lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.045; lfo.connect(lg); lg.connect(wind.gain); wind.gain.value = 0.05; lfo.start();
  }
  /** (campaign 1-1) thunder after a lightning strike d metres away: a crack (near) and a long low roll, late with distance */
  thunder(d: number, k: number) {
    if (!this.ok()) return;
    if (this.rec?.play(d < 160 ? 'thunder.near' : 'thunder.far', 0.9 * k, { at: Math.min(2.6, d / 340 * 1.4), jitter: 0.05 })) return;
    const at = Math.min(2.6, d / 340 * 1.4), near = d < 160;
    if (near) { this.noise('highpass', 2500, 900, 0.7, 0.35, 0.35 * k, at, 0.002); this.noise('lowpass', 1800, 200, 0.8, 0.5, 0.55 * k, at + 0.02); }
    this.noise('lowpass', 260, 50, 0.9, 3.8, 0.85 * k, at + 0.1, 0.25);
    this.noise('lowpass', 160, 40, 1.2, 4.6, 0.6 * k, at + 0.6, 0.6);
    this.osc('sine', 48, 32, 3.2, 0.25 * k, at + 0.2, this.bus, 0.3);
  }
  block() { if (!this.ok()) return; this.osc('square', 300, 260, 0.12, 0.12); this.noise('bandpass', 1800, 1200, 3, 0.08, 0.4); }
  shieldClang() { if (!this.ok()) return; this.osc('square', 640, 600, 0.25, 0.14); this.osc('square', 960, 900, 0.2, 0.08); this.osc('sine', 120, 80, 0.15, 0.4); this.noise('bandpass', 3500, 2500, 5, 0.12, 0.3); }
  crack() { if (!this.ok()) return; for (let i = 0; i < 5; i++) this.osc('sine', 2000 + Math.random() * 3000, 1500, 0.15, 0.15, i * 0.018); this.noise('highpass', 3000, 2000, 1, 0.3, 0.5); }
  guardBreak() { if (!this.ok()) return; this.shieldClang(); this.noise('lowpass', 1500, 100, 1, 0.5, 0.7, 0.03); this.osc('sawtooth', 200, 60, 0.5, 0.25, 0.03); }
  telegraph(unblockable: boolean) {
    if (!this.ok()) return;
    if (this.rec?.play(unblockable ? 'voice.foe.roar' : 'voice.foe.snarl', 0.9, { jitter: 0.08 })) return;
    if (unblockable) { this.osc('sawtooth', 380, 300, 0.25, 0.22); this.osc('sawtooth', 570, 450, 0.25, 0.16); this.osc('sawtooth', 380, 300, 0.25, 0.22, 0.28); this.osc('sawtooth', 570, 450, 0.25, 0.16, 0.28); }
    else this.osc('sine', 2900, 3100, 0.12, 0.12);
  }
  fire() { if (!this.ok()) return; this.noise('lowpass', 900, 300, 2, 0.15, 0.5); this.osc('sine', 200, 120, 0.12, 0.3); }
  splat() { if (!this.ok()) return; this.noise('lowpass', 1200, 200, 1, 0.15, 0.4); }
  dodge(perfect: boolean) { if (!this.ok()) return; this.noise('bandpass', 1200, 400, 1, 0.16, 0.22); if (perfect) { this.osc('sine', 880, 1320, 0.3, 0.25); this.osc('sine', 1320, 1760, 0.3, 0.15, 0.05); } }
  step(form: FormId) {
    if (!this.ok()) return;
    if (this.rec?.play(`step.${form === 'brawn' ? 'brawn' : 'foot'}.${this.surface}`, form === 'brawn' ? 1 : 0.6, { jitter: 0.06 })) return;
    if (form === 'brawn') { this.osc('sine', 90, 40, 0.18, 0.5); this.noise('lowpass', 500, 120, 1, 0.12, 0.3); }
    else if (form === 'rush') this.noise('bandpass', 900, 1600, 2, 0.05, 0.08);
    else this.noise('bandpass', 1800, 900, 1.5, 0.03, 0.05);
  }
  land(form: FormId, v: number) { if (!this.ok()) return; const k = Math.min(1, Math.abs(v) / 15); this.osc('sine', form === 'brawn' ? 80 : 150, 40, 0.2, (form === 'brawn' ? 0.8 : 0.3) * k); this.noise('lowpass', 900, 150, 1, 0.12, 0.3 * k); }
  jump() { if (!this.ok()) return; this.noise('bandpass', 600, 1400, 1, 0.1, 0.12); }
  /** the pull-thread beat: whorl whirr, cord snap, knitting clatter, then the form's first breath */
  transform(form: FormId, full: boolean) {
    if (!this.ok()) return;
    if (full && !window.__juno?.story?.()) this.score?.sting('transform', 4);   // in story mode the story's cue plays it
    const L = full ? 1 : 0.5;
    this.osc('triangle', 220, 1100, 0.3 * L, 0.18); this.osc('triangle', 228, 1150, 0.3 * L, 0.12);
    this.noise('highpass', 3000, 2500, 1, 0.03, 0.5, 0.0);
    for (let i = 0; i < 7; i++) this.noise('bandpass', 3500 + i * 150, 3000, 6, 0.02, 0.22, 0.05 + i * 0.03 * L);
    this.breath(form, 0.25 * L);
  }
  breath(form: FormId, at: number) {
    if (form === 'brawn') { this.osc('sawtooth', 55, 52, 0.6, 0.22, at); this.osc('sawtooth', 82, 80, 0.6, 0.16, at); this.noise('lowpass', 400, 100, 1, 0.5, 0.5, at); }
    if (form === 'onetwo') { this.osc('triangle', 660, 640, 0.25, 0.25, at); this.osc('triangle', 990, 980, 0.2, 0.15, at + 0.06); this.pop(); }
    if (form === 'rush') { this.noise('bandpass', 300, 2500, 3, 0.3, 0.4, at); this.osc('sine', 1500, 1800, 0.2, 0.15, at + 0.2); }
    if (form === 'human') { this.osc('sine', 600, 300, 0.2, 0.2, at); }
    if (form === 'uturn') { this.noise('highpass', 3000, 5000, 0.7, 0.5, 0.4, at); this.osc('sine', 110, 70, 0.4, 0.3, at); }
    if (form === 'hangtime') { this.osc('sine', 400, 1300, 0.25, 0.2, at); this.osc('sine', 420, 1350, 0.25, 0.12, at + 0.08); }
    if (form === 'airmail') { this.noise('bandpass', 300, 1800, 1, 0.6, 0.35, at, 0.1); this.osc('triangle', 880, 1320, 0.3, 0.12, at + 0.2); }
  }
  // ------------------------------------------------------------------ (powers) every power has its own synthesized sound
  /** one call per power event; the names match the sim's events */
  power(t: string, o: Record<string, any> = {}) {
    if (!this.ok()) return;
    const N = (ty: BiquadFilterType, f0: number, f1: number, q: number, d: number, v: number, at = 0, atk = 0.001) => this.noise(ty, f0, f1, q, d, v, at, atk);
    const O = (ty: OscillatorType, f0: number, f1: number, d: number, v: number, at = 0, atk = 0.002) => this.osc(ty, f0, f1, d, v, at, this.bus, atk);
    switch (t) {
      // stone: rumbles, grinding rises, crunching rock
      case 'slam': this.duck(4, 0.4); O('sine', 70, 30, 0.6, 1.0); N('lowpass', 900, 60, 0.8, 0.7, 0.9); for (let i = 0; i < 6; i++) N('bandpass', 1400 + i * 300, 500, 3, 0.06, 0.25, 0.03 + i * 0.04); break;
      // (PINTSIZE) water under pressure: a spit and a falling whistle; glassy pings on weak points; rain
      case 'lance': N('highpass', 6000, 1800, 1.2, o.full ? 0.3 : 0.1, o.full ? 0.5 : 0.3); O('sine', o.full ? 1400 : 2100, o.full ? 220 : 700, o.full ? 0.4 : 0.14, o.full ? 0.4 : 0.22); if (o.full) { this.duck(3, 0.3); O('sine', 90, 45, 0.35, 0.6); } break;
      case 'weak': O('triangle', 1568, 1568, 0.22, 0.3); O('triangle', 2349, 2349, 0.3, 0.25, 0.05); O('sine', 3136, 3136, 0.4, 0.16, 0.1); N('highpass', 7000, 3000, 1, 0.12, 0.25); break;
      case 'harvest': O('sine', 500 + o.n * 110, 700 + o.n * 130, 0.16, 0.16); N('bandpass', 3000, 5200, 6, 0.18, 0.1); break;
      case 'noorb': O('square', 180, 140, 0.1, 0.1); break;
      case 'mist': N('bandpass', 900, 2600, 0.7, 1.4, 0.3, 0, 0.3); O('sine', 320, 200, 0.9, 0.1, 0, 0.2); break;
      case 'downpour': this.duck(4, 0.4); N('lowpass', 5000, 500, 0.7, 0.7, 0.8); O('sine', 80, 38, 0.5, 0.8, 0.12); for (let i = 0; i < 6; i++) N('highpass', 5000, 2500, 2, 0.05, 0.2, 0.2 + i * 0.05); break;
      case 'cloudburst': this.duck(6, 1.2); O('sine', 300, 1900, 0.5, 0.3); N('bandpass', 800, 6000, 0.8, 0.5, 0.4); O('sine', 60, 32, 1.0, 0.9, 0.5); N('highpass', 3500, 2500, 0.5, 1.4, 0.45, 0.5, 0.2); break;
      case 'rideleap': O('sine', 900, 1700, 0.12, 0.2); break;
      case 'bankshot': O('triangle', 2600, 1500, 0.09, 0.22); N('highpass', 5000, 2500, 2, 0.08, 0.25); O('sine', 3900, 3900, 0.18, 0.08, 0.03); break;
      case 'decoy': N('bandpass', 2400, 900, 1.2, 0.5, 0.22); O('sine', 1250, 1880, 0.3, 0.1, 0.05); break;
      case 'fill': N('lowpass', 1800, 900, 1.5, 0.3, 0.3); O('sine', 300 + o.n * 60, 380 + o.n * 70, 0.25, 0.14); break;
      case 'flood': this.duck(6, 1.0); N('lowpass', 300, 4200, 0.6, 0.6, 0.9); N('bandpass', 1500, 500, 0.5, 1.5, 0.6, 0.3, 0.2); O('sine', 70, 34, 1.2, 0.9); break;
      case 'washed': N('lowpass', 2600, 600, 0.8, 0.45, 0.4); break;
      case 'quench': N('highpass', 3000, 7000, 0.6, 0.9, 0.3); break;
      case 'deepride': O('sawtooth', 180, 60, 0.5, 0.2); N('bandpass', 900, 300, 3, 0.4, 0.2); break;
      case 'deepspark': N('highpass', 6500, 3000, 1.5, 0.06, 0.3); O('square', 120, 90, 0.08, 0.12); break;
      case 'deepfall': this.duck(3, 0.4); O('sawtooth', 220, 30, 0.7, 0.4); N('lowpass', 900, 120, 0.8, 0.6, 0.7, 0.15); O('sine', 60, 30, 0.5, 0.8, 0.2); break;
      case 'bubblefloat': if (o.on) { O('sine', 420, 880, 0.3, 0.16); } else { O('sine', 1500, 500, 0.06, 0.22); N('highpass', 4000, 2000, 1, 0.05, 0.2); } break;
      case 'keyhole': if (o.phase === 'click') { O('square', 1900, 1900, 0.03, 0.2); O('square', 1300, 1300, 0.04, 0.22, 0.09); } else N('bandpass', 1800, 700, 2, 0.2, 0.12); break;
      case 'pin': O('triangle', 3136, 3136, 0.35, 0.16); break;
      case 'ridejab': O('triangle', 1900, 1500, 0.04, 0.12); N('highpass', 5000, 4000, 2, 0.03, 0.12); break;
      case 'ridecrash': O('sine', 120, 50, 0.3, 0.8); N('bandpass', 1800, 500, 1.5, 0.25, 0.6); break;
      case 'toosmall': O('sine', 1200, 2400, 0.1, 0.25); break;
      case 'quaketrail': N('lowpass', 500, 120, 1, 0.12, 0.25); break;
      case 'wall': case 'ramp': N('lowpass', 300, 1200, 2, 0.4, 0.5, 0, 0.08); O('sawtooth', 50, 90, 0.4, 0.15, 0, 0.1); N('bandpass', 2400, 800, 4, 0.25, 0.2, 0.25); break;
      case 'rip': N('lowpass', 1500, 200, 1, 0.5, 0.6); O('sine', 90, 40, 0.4, 0.6); break;
      case 'hurl': N('bandpass', 300, 1000, 1.2, 0.35, 0.45); break;
      case 'shotend': if (o.kind === 'boulder') { O('sine', 110, 35, 0.5, 0.9); N('lowpass', 2500, 150, 0.8, 0.5, 0.8); for (let i = 0; i < 5; i++) N('bandpass', 2000 + i * 500, 900, 4, 0.05, 0.2, 0.05 + i * 0.05); }
        else if (o.kind === 'steam') this.ammoHit(o.ammo, !!o.big); break;
      case 'smash': case 'crumble': O('sine', 80, 35, 0.5, t === 'smash' ? 0.9 : 0.4); N('lowpass', 3000, 120, 0.7, 0.8, t === 'smash' ? 0.9 : 0.4); for (let i = 0; i < 8; i++) N('bandpass', 1500 + i * 400, 600, 4, 0.06, 0.2, 0.04 * i); break;
      case 'fortressblock': O('square', 180, 160, 0.2, 0.15); N('lowpass', 1200, 200, 1, 0.25, 0.7); O('sine', 70, 50, 0.3, 0.6); break;
      case 'rampart': O('sine', 60, 30, 0.6, 1.0); N('lowpass', 1500, 80, 0.7, 0.6, 0.8); break;
      case 'tower': O('sine', 1800, 300, o.land ?? 0.5, 0.18); N('bandpass', 600, 2400, 2, o.land ?? 0.5, 0.2); break;
      case 'towerland': this.duck(8, 1.0); O('sine', 55, 22, 1.4, 1.2); O('sawtooth', 70, 30, 0.9, 0.3); N('lowpass', 4000, 60, 0.6, 1.6, 1.0); for (let i = 0; i < 12; i++) N('bandpass', 1200 + (i % 4) * 700, 500, 4, 0.08, 0.25, 0.1 + i * 0.07); break;
      case 'wallstop': O('sine', 90, 40, 0.3, 0.8); N('lowpass', 1500, 150, 1, 0.3, 0.6); break;
      // bubbles: bloops, pops, the clap
      case 'bubbleshot': O('sine', 300, 900, 0.1, 0.35); N('bandpass', 1800, 3500, 3, 0.05, 0.2); break;
      case 'stick': O('sine', 900, 600, 0.06, 0.2); break;
      case 'clap': N('highpass', 3000, 2000, 0.8, 0.08, 0.7); O('sine', 200, 90, 0.15, 0.5); break;
      case 'counter': O('triangle', 1200, 1800, 0.12, 0.3); N('highpass', 5000, 4000, 1, 0.05, 0.3); break;
      case 'bubblestep': O('sine', 400, 1200, 0.12, 0.3); break;
      // speed: zips, the twister, time slowing, glass
      case 'dash': N('bandpass', 2500, 600, 1.5, 0.22, 0.5); O('sawtooth', 1600, 400, 0.18, 0.08); break;
      case 'echo': N('bandpass', 3000, 1200, 2, 0.1, 0.35); O('triangle', 1500, 2200, 0.08, 0.15); break;
      case 'cyclone': N('bandpass', 300 + (o.k ?? 0) * 40, 900, 2, 0.12, 0.22); break;
      case 'overclock': O('sine', 880, 110, 0.9, 0.35); O('sine', 660, 82, 0.9, 0.25); N('lowpass', 3000, 200, 1, 0.9, 0.3); break;
      case 'glass': if (o.on) { for (const f of [2093, 2637, 3136]) O('sine', f, f, 0.5, 0.12); N('highpass', 6000, 5000, 1, 0.2, 0.2); } else { N('bandpass', 400, 200, 3, 0.25, 0.4); O('sine', 300, 120, 0.25, 0.3); } break;
      case 'wallclimb': N('bandpass', 1200, 3000, 2, 0.3, 0.25); break;
      case 'waterrun': N('bandpass', 1500, 600, 1.5, 0.06, 0.18); break;
      // steam, foam and tar
      case 'cannon': this.duck(3, 0.3); O('sine', o.big ? 80 : 120, 35, o.big ? 0.5 : 0.3, 0.9); N('lowpass', 5000, 400, 0.7, o.big ? 0.5 : 0.3, 0.8); N('highpass', 3000, 6000, 1, 0.4, 0.35, 0.05); break;
      case 'jet': N('bandpass', 800, 3000, 1, 0.35, 0.5); O('sawtooth', 120, 260, 0.3, 0.12); break;
      case 'jetwash': N('highpass', 2500, 4000, 0.7, 0.05, 0.12); break;
      case 'lob': O('triangle', 1400, 1500, 0.05, 0.2); N('bandpass', 800, 1500, 2, 0.15, 0.2); break;
      case 'splash': this.ammoHit(o.ammo, true); break;
      case 'raft': N('bandpass', 2000, 600, 1, 0.5, 0.4); for (let i = 0; i < 8; i++) O('sine', 700 + i * 90, 1200, 0.05, 0.08, i * 0.04); break;
      case 'mix': O('square', 600, 600, 0.03, 0.12); O('square', 900, 900, 0.03, 0.1, 0.06); N('bandpass', 1500, 900, 3, 0.15, 0.2, 0.08); break;
      case 'vent': N('highpass', 4000, 2500, 0.8, 0.8, 0.45); O('sine', 1100, 900, 0.4, 0.12); break;
      case 'sprinkler': N('highpass', 3000, 5000, 0.7, 0.1, 0.25); break;
      case 'rocket': N('bandpass', 400, 4000, 1, 0.6, 0.6); O('sawtooth', 90, 300, 0.6, 0.2); break;
      case 'boilslam': this.duck(6, 0.6); O('sine', 70, 28, 0.8, 1.1); N('lowpass', 6000, 300, 0.7, 0.9, 0.9); break;
      case 'freeze': for (let i = 0; i < 6; i++) O('sine', 3000 + i * 400, 2600, 0.05, 0.08, i * 0.025); N('highpass', 5000, 4000, 1, 0.25, 0.25); break;
      case 'shatter': for (let i = 0; i < 9; i++) O('sine', 2400 + i * 330, 1800, 0.08, 0.1, i * 0.015); N('highpass', 4000, 2500, 1, 0.3, 0.5); break;
      case 'burn': N('highpass', 5000, 7000, 0.6, 0.12, 0.08); break;
      case 'ignite': N('lowpass', 400, 3000, 1, 0.4, 0.5, 0, 0.05); O('sawtooth', 80, 160, 0.4, 0.15); break;
      case 'tarred': N('lowpass', 500, 150, 3, 0.2, 0.35); O('sine', 200, 90, 0.15, 0.25); break;
      // glue: stretchy zips, snaps, the swing
      case 'glueshot': O('sine', 300, 1400, 0.14, 0.25); O('triangle', 310, 1450, 0.14, 0.12); N('bandpass', 1200, 3000, 4, 0.1, 0.15); break;
      case 'yank': case 'yanktie': O('sine', 1400, 250, 0.18, 0.3); N('bandpass', 2500, 700, 3, 0.12, 0.3); break;
      case 'tie': O('sine', 500, 1100, 0.2, 0.2); O('sine', 520, 1150, 0.2, 0.15, 0.05); break;
      case 'crash': this.duck(4, 0.4); O('sine', 130, 40, 0.4, 0.9); N('lowpass', 2500, 200, 0.8, 0.4, 0.8); N('bandpass', 900, 400, 2, 0.15, 0.5); break;
      case 'weblob': N('bandpass', 600, 1200, 2, 0.15, 0.2); break;
      case 'web': N('lowpass', 1200, 200, 2, 0.25, 0.4); O('sine', 260, 120, 0.2, 0.25); break;
      case 'caught': case 'gluestick': N('lowpass', 900, 150, 3, 0.25, 0.45); O('sine', 300, 140, 0.2, 0.3); break;
      case 'gluearmour': for (let i = 0; i < 10; i++) N('bandpass', 1500 + i * 200, 900, 5, 0.04, 0.12, i * 0.03); O('sine', 200, 400, 0.4, 0.2); break;
      case 'lineswing': case 'grapple': O('sine', 400, 1600, 0.18, 0.22); N('bandpass', 700, 1800, 1.5, 0.3, 0.25, 0.05); break;
      case 'swingrelease': N('bandpass', 1000, 400, 1.2, 0.25, 0.25); break;
      case 'trip': O('sine', 2000, 600, 0.08, 0.2); N('bandpass', 900, 300, 2, 0.2, 0.4, 0.05); break;
      case 'shieldblock': for (const f of [1320, 1760, 2640]) O('sine', f, f * 0.98, 0.35, 0.14); N('highpass', 5000, 3000, 1, 0.1, 0.3); break;
      case 'lever': O('square', 300, 200, 0.12, 0.12); N('bandpass', 1500, 800, 3, 0.2, 0.3, 0.1); break;
      // wind: gusts, dives, the tornado
      case 'gust': N('bandpass', 400, 2400, 0.8, 0.55, 0.55, 0, 0.05); N('highpass', 2000, 5000, 0.7, 0.4, 0.2, 0.05); break;
      case 'flywind': N('bandpass', o.fast ? 900 : 500, o.fast ? 1400 : 800, 1.2, 0.12, o.fast ? 0.12 : 0.06); break;
      case 'dive': O('sine', 1800, 500, 0.5, 0.2); N('bandpass', 900, 3000, 1.5, 0.5, 0.3); break;
      case 'divebomb': this.duck(5, 0.5); O('sine', 90, 30, 0.6, 1.0); N('lowpass', 4000, 150, 0.7, 0.6, 0.8); break;
      case 'grab': N('bandpass', 800, 400, 2, 0.12, 0.35); O('sine', 300, 600, 0.15, 0.2); break;
      case 'drop': N('bandpass', 2400, 400, 1.5, 0.4, 0.2); break;
      case 'updraft': N('bandpass', 200, 1600, 1, 0.9, 0.45, 0, 0.1); break;
      case 'ride': N('bandpass', 600, 1000, 2, 0.12, 0.08); break;
      case 'tornado': N('bandpass', 150, 900, 1, 2.0, 0.5, 0, 0.4); O('sawtooth', 45, 70, 2.0, 0.12, 0, 0.4); break;
      case 'twister': N('bandpass', 300 + Math.sin((o.k ?? 0) * 0.2) * 150, 700, 1.2, 0.2, 0.18); break;
      case 'blowback': O('sine', 800, 1400, 0.12, 0.15); break;
      // the world
      case 'dunk': N('lowpass', 2500, 300, 1, 0.5, 0.6); for (let i = 0; i < 6; i++) O('sine', 500 + i * 120, 900, 0.06, 0.08, 0.05 + i * 0.04); break;
      case 'falldmg': O('sine', 100, 30, 0.5, 1.0); N('lowpass', 3000, 100, 0.7, 0.5, 0.8); break;
      case 'prop': for (const [i, f] of [523, 659, 784].entries()) O('triangle', f, f, 0.4, 0.2, i * 0.08); break;
      case 'trial': for (const [i, f] of [523, 659, 784, 1047, 784, 1047, 1319].entries()) O('triangle', f, f, 0.5, 0.22, i * 0.11); N('highpass', 6000, 5000, 1, 0.8, 0.15, 0.6); break;
      case 'cooldown': O('sine', 300, 280, 0.06, 0.08); break;
      case 'power': break;
    }
  }
  /** a reagent splashing on: steam hisses, foam fizzes, tar gloops */
  ammoHit(a: string, big: boolean) {
    if (a === 'foam') { N2(this, 'bandpass', 3000, 900, 1, big ? 0.5 : 0.3, 0.45); for (let i = 0; i < 6; i++) this.osc('sine', 900 + i * 200, 1400, 0.04, 0.07, i * 0.03); }
    else if (a === 'tar') { this.noise('lowpass', 600, 120, 4, big ? 0.5 : 0.3, 0.6); this.osc('sine', 180, 70, 0.25, 0.4); }
    else { this.noise('highpass', 2500, 6000, 0.6, big ? 0.7 : 0.4, 0.55); this.osc('sine', 140, 50, 0.25, 0.6); }
  }
  ring() { if (!this.ok()) return; this.osc('sine', 120, 50, 0.4, 0.7); this.noise('lowpass', 2000, 100, 1, 0.4, 0.5); }
  denied() { if (!this.ok()) return; this.osc('square', 200, 180, 0.12, 0.1); this.osc('square', 150, 140, 0.15, 0.1, 0.1); }
  ko() { if (!this.ok()) return; this.osc('sawtooth', 300, 60, 0.6, 0.2); this.noise('lowpass', 2000, 200, 1, 0.5, 0.4); for (let i = 0; i < 4; i++) this.osc('sine', 1400 - i * 200, 900, 0.12, 0.1, 0.05 + i * 0.06); }
  phit() { this.score?.activity(0.15); if (!this.ok()) return; this.osc('sine', 180, 60, 0.18, 0.7); this.noise('bandpass', 1200, 400, 1, 0.12, 0.5); }
  ui() { if (!this.ok()) return; this.osc('sine', 1200, 1250, 0.06, 0.12); }

  // the score (src/audio/score): the website theme arranged for orchestra and synths, adaptive per level and fight
  score: Score | null = null;
  private _musicOn = true;
  get musicOn() { return this._musicOn; }
  set musicOn(v: boolean) { this._musicOn = v; this.score?.setOn(v && !this.muted); }
  music() {
    if (!this.ctx || this.score) return;
    this.score = new Score(this.ctx, this.musicG);
    const Q = new URLSearchParams(location.search);
    if (!Q.get('story')) this.score.level(Q.get('level') || 'kilnworks');
    if (!this._musicOn) this.score.setOn(false);
  }
}
