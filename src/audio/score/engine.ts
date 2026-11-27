// The score engine: a sampler over the VSCO 2 Community Edition orchestra (CC0; public/audio/score), the electronic
// voices built from oscillators (distorted bass, braams, pulses, risers, sub drops), a choir synthesized offline into samples
// (tools/music/choir_synth.py), four stems per piece
// (0 ambient, 1 tension, 2 combat, 3 peak) and a hall reverb. The same code renders offline (tools/music/render.mjs).
import { hz, rng } from './theme.ts';

/** sh: the dynamic shape of a held note (1 a swell and fall, 2 a crescendo, 3 a diminuendo); lg: the note it is slurred from (legato) */
export interface Ev { i: string; t: number; m: number; d: number; v: number; s: number; p?: number; sh?: number; lg?: number }
export interface Bar { dur: number; ev: Ev[] }
export interface Piece { id: string; title: string; loop: number; intro: number; bar(n: number): Bar; auto?: (n: number) => number; stinger?: boolean }

interface SNote { m: number; f: string; ls?: number; le?: number; dur: number; id?: string }
type Manifest = Record<string, { kind: 'sus' | 'one'; notes: SNote[] }>;

/** per instrument: pan, level, reverb send, release (s), attack (s) */
const INS: Record<string, [number, number, number, number, number]> = {
  cello_sus: [0.25, 0.9, 0.35, 0.6, 0.06], bass_sus: [0.3, 0.9, 0.3, 0.6, 0.06], vln_sus: [-0.35, 0.7, 0.45, 0.7, 0.09],
  cello_trem: [0.25, 0.7, 0.4, 0.4, 0.05], vln_trem: [-0.35, 0.55, 0.5, 0.4, 0.05], organ: [0, 0.5, 0.5, 0.5, 0.03],
  horn: [-0.15, 0.85, 0.5, 0.45, 0.05], tbn: [0.15, 0.8, 0.4, 0.35, 0.03], tuba: [0.1, 0.85, 0.3, 0.35, 0.03], tpt: [-0.05, 0.6, 0.45, 0.3, 0.02],
  cello_spic: [0.25, 0.8, 0.22, 0.12, 0.002], bass_spic: [0.3, 0.8, 0.2, 0.12, 0.002], vln_spic: [-0.35, 0.6, 0.3, 0.1, 0.002], vla_spic: [0, 0.65, 0.25, 0.1, 0.002],
  cello_pizz: [0.2, 0.75, 0.35, 0.3, 0.002], harp: [-0.25, 0.7, 0.45, 1.2, 0.002], piano: [0.05, 0.6, 0.4, 1.0, 0.002], glock: [-0.2, 0.35, 0.5, 0.8, 0.002],
  timp: [0, 0.9, 0.35, 0.8, 0.002], timp_roll: [0, 0.75, 0.35, 0.8, 0.002], perc: [0, 0.9, 0.28, 0.5, 0.001],
  // electronic voices
  dbass: [0, 0.38, 0.05, 0.08, 0.004], sub: [0, 0.55, 0, 0.2, 0.002], braam: [0, 0.4, 0.4, 0.8, 0.02], pulse: [0, 0.16, 0.35, 0.1, 0.002],
  choir: [0, 0.3, 0.6, 1.2, 0.5], riser: [0, 0.22, 0.4, 0.05, 0.01], gtr: [0.1, 0.22, 0.15, 0.08, 0.003], drone: [0, 0.25, 0.5, 2, 1.5],
  wind: [0, 0.18, 0.4, 1.5, 1.0], tick: [0.3, 0.3, 0.2, 0.04, 0.001], lead: [-0.05, 0.18, 0.4, 0.15, 0.01],
};
/** pitched percussion names map to sample ids in the 'perc' set */
const PERC: Record<string, string> = {
  taiko: 'EthnicLargeMallet_hit_ff_1', taiko2: 'EthnicLargeMallet_hit_f_1', hand: 'EthnicLargeHand_hit_ff_1', ghost: 'EthnicLargeHand_hit_mp_1',
  sticks: 'EthnicLargeSticks_hit_fff_1', sticks2: 'EthnicLargeSticks_hit_f_1', bd: 'bdrum_fff_1', bd2: 'bdrum_f_1', bdroll: 'bdrum_roll_long1',
  tenor: 'tenor_fff_1', tenor2: 'tenor_mf_1', snare: 'snare3_fff_1', snare2: 'snare3_f_1', snareg: 'snare3_p_1', rim: 'snare3_rimshot_ff_1',
  crash: 'crash_hit_fff_loose', crash2: 'crash_hit_ff_tight', swell: 'susp_hit_softmall_roll2_cresc', swellL: 'susp_hit_softmall_roll4_fff_long',
  scrape: 'susp_FX_scrape_1', gong: 'gong_hit_ff', gong2: 'gong_hit_mp', gscrape: 'gong_scrape_1', log: 'slitdrum0_ff_1',
};

export class Bank {
  man: Manifest = {}; buf = new Map<string, AudioBuffer>(); rev = new Map<string, AudioBuffer>(); ready = false;
  base: string;
  constructor(base: string) { this.base = base; }
  /** pieces that have pre-rendered stems for phones (public/audio/score/stems, tools/music/stems.py): id -> loop seconds */
  stems: Record<string, number> = {}; private stemBuf = new Map<string, AudioBuffer[]>();
  /** a piece's four stems, decoded at their own low sample rate (a quarter of the memory of the context's rate); the last two pieces stay cached */
  async loadStems(id: string): Promise<AudioBuffer[]> {
    const have = this.stemBuf.get(id); if (have) return have;
    const dec = new OfflineAudioContext(1, 1, STEM_SR);
    const bufs = await Promise.all([0, 1, 2, 3].map(k => fetch(`${this.base}stems/${id}_${k}.ogg`).then(r => { if (!r.ok) throw new Error('stem'); return r.arrayBuffer(); }).then(a => dec.decodeAudioData(a))));
    this.stemBuf.set(id, bufs); for (const k of [...this.stemBuf.keys()].slice(0, -2)) this.stemBuf.delete(k);
    return bufs;
  }
  async load(ctx: BaseAudioContext, only?: string[]) {
    this.man = await (await fetch(this.base + 'samples.json')).json();
    this.stems = await fetch(this.base + 'stems/stems.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
    const jobs: Promise<void>[] = [];
    for (const [k, v] of Object.entries(this.man)) {
      if (only && !only.includes(k)) continue;
      for (const n of v.notes) jobs.push(fetch(this.base + n.f).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { this.buf.set(n.f, b); }).catch(() => {}));
    }
    await Promise.all(jobs);
    // reversed cymbals for swells into a downbeat
    for (const id of ['crash_hit_fff_loose', 'gong_hit_mp']) {
      const n = this.man.perc?.notes.find(x => x.id === id), b = n && this.buf.get(n.f);
      if (!b) continue;
      const r = ctx.createBuffer(1, b.length, b.sampleRate), s = b.getChannelData(0), d = r.getChannelData(0);
      for (let i = 0; i < b.length; i++) d[i] = s[b.length - 1 - i];
      this.rev.set(id, r);
    }
    this.ready = true;
  }
  private rr: Record<string, number> = {};
  /** the short strings have two recordings of each note (round robin) at two dynamics: alternate them, soft notes take the soft layer */
  variant(inst: string, v: number): string {
    if (!this.man[inst + '_b']) return inst;
    const k = this.rr[inst] = (this.rr[inst] ?? 0) + 1, odd = k % 2 === 1;
    if (v < 0.55 && this.man[inst + '_p']) return odd && this.man[inst + '_pb'] ? inst + '_pb' : inst + '_p';
    return odd ? inst + '_b' : inst;
  }
  /** nearest sample to a note (skip = 1: the second nearest, a different recording of nearly the same pitch); for drums, the named hit */
  pick(inst: string, m: number, skip = 0): { n: SNote; b: AudioBuffer; rate: number } | null {
    const set = this.man[inst]; if (!set || !set.notes.length) return null;
    // fold a note into the instrument's sampled range by octaves (a horn never plays two octaves below its lowest sample)
    const lo = set.notes[0].m, hi = set.notes[set.notes.length - 1].m;
    if (inst !== 'timp') { while (m > hi + 2) m -= 12; while (m < lo - 2) m += 12; }
    let best = set.notes[0], bd = 1e9, second = set.notes[0], sd = 1e9;
    for (const n of set.notes) { const d = Math.abs(n.m - m) + (n.m > m ? 0.1 : 0); if (d < bd) { sd = bd; second = best; bd = d; best = n; } else if (d < sd) { sd = d; second = n; } }
    if (skip) { if (sd > 5 || second === best) return null; best = second; }
    const b = this.buf.get(best.f); if (!b) return null;
    return { n: best, b, rate: Math.pow(2, (m - best.m) / 12) };
  }
  hit(id: string) { const n = this.man.perc?.notes.find(x => x.id === id); const b = n && this.buf.get(n.f); return b ? { n: n!, b } : null; }
}

/** headroom into the mix bus: many voices sum here, so the glue compressor and the limiter should only touch peaks */
export const PRE = 0.18;
/** sample rate of the pre-rendered phone stems */
export const STEM_SR = 24000;
function makeIR(ctx: BaseAudioContext, sec: number, seed: number) {
  const sr = ctx.sampleRate, L = Math.floor(sr * sec), ir = ctx.createBuffer(2, L, sr), r = rng(seed);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < L; i++) {
      const t = i / sr, k = Math.min(0.95, 0.25 + t * 0.35);          // darker as it decays, like a hall
      lp = lp * k + (r() * 2 - 1) * (1 - k);
      d[i] = (t < 0.018 ? 0 : 1) * lp * Math.exp(-t * 6.9 / sec) * (1.6 + (i < sr * 0.08 ? (r() < 0.004 ? 6 : 0) : 0));
    }
  }
  return ir;
}
function curve(k: number): Float32Array<ArrayBuffer> { const c = new Float32Array(2049); for (let j = 0; j < 2049; j++) { const x = j / 1024 - 1; c[j] = Math.tanh(k * x) / Math.tanh(k); } return c; }

/** the mix: stems sum into a bus, a hall reverb, glue compression and a limiter, then out */
export class Mixer {
  /** pre-rendered stems (already mixed and mastered offline) join after the mix chain */
  direct: GainNode;
  sum: GainNode; verb: ConvolverNode; verbIn: GainNode; out: GainNode; noise: AudioBuffer; shapers = new Map<number, Float32Array<ArrayBuffer>>(); ctx: BaseAudioContext;
  constructor(ctx: BaseAudioContext, dest: AudioNode) {
    const c = ctx; this.ctx = ctx;
    this.sum = c.createGain(); this.sum.gain.value = PRE;
    this.verbIn = c.createGain(); this.verb = c.createConvolver(); this.verb.buffer = makeIR(c, 3.4, 77);
    const vhp = c.createBiquadFilter(); vhp.type = 'highpass'; vhp.frequency.value = 180;
    const vret = c.createGain(); vret.gain.value = 0.55;
    this.verbIn.connect(vhp); vhp.connect(this.verb); this.verb.connect(vret); vret.connect(this.sum);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 32; hp.Q.value = 0.6;
    const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 110; low.gain.value = -2.5;
    const mud = c.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 280; mud.Q.value = 0.9; mud.gain.value = -2.5;
    const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 7000; air.gain.value = 1.5;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.25;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
    this.out = c.createGain(); this.out.gain.value = 1;
    this.sum.connect(hp); hp.connect(low); low.connect(mud); mud.connect(air); air.connect(comp); comp.connect(lim); lim.connect(this.out); this.out.connect(dest);
    this.direct = c.createGain(); this.direct.gain.value = STEM_TRIM; this.direct.connect(this.out);
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0), r = rng(9); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  }
  shaper(k: number) { let s = this.shapers.get(k); if (!s) { s = curve(k); this.shapers.set(k, s); } return s; }
}

/** level of the summed pre-rendered stems against the live mix (set from the offline measurement, tools/music/stems.py) */
export const STEM_TRIM = 1.0;
/** plays one event: a sample or an electronic voice, into a stem bus and the reverb */
/** an instrument's bus inside a stem: its pan and reverb send are shared by all its notes (fewer nodes per note) */
export function instBus(mx: Mixer, inst: string, stem: AudioNode) {
  const c = mx.ctx, cfg = INS[inst] || INS.perc, g = c.createGain(), pan = c.createStereoPanner(), send = c.createGain();
  pan.pan.value = cfg[0]; send.gain.value = cfg[2]; g.connect(pan); pan.connect(stem); g.connect(send); send.connect(mx.verbIn);
  return g;
}
export function voice(mx: Mixer, bank: Bank, e: Ev, t: number, dest: AudioNode) {
  const c = mx.ctx, cfg = INS[e.i] || INS.perc, v = Math.max(0, Math.min(1.5, e.v)) * cfg[1];
  if (v <= 0.001) return;
  const g = c.createGain(); g.connect(dest);
  const rel = cfg[3], att = cfg[4], end = t + e.d;
  // a held note is never flat: it swells and falls (sh 1), grows (2) or dies away (3), like a bow or a breath
  const sh = e.sh ?? 0, lvl = sh === 1 ? [0.78, 1, 0.7] : sh === 2 ? [0.55, 0.8, 1.1] : sh === 3 ? [1, 0.8, 0.5] : [1, 1, 1];
  const envSus = (peak: number, a = att) => {
    const e1 = Math.max(t + a, end), mid = t + a + (e1 - t - a) * 0.55;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * lvl[0], t + a);
    if (sh && e1 - t - a > 0.3) { g.gain.linearRampToValueAtTime(peak * lvl[1], mid); g.gain.linearRampToValueAtTime(peak * lvl[2], e1); } else g.gain.setValueAtTime(peak * lvl[0], e1);
    g.gain.setTargetAtTime(0, e1, rel / 3);
  };
  const stopAt = end + rel * 2 + 0.05;
  const sampler = (inst0: string, m: number, loop: boolean, legato = false) => {
    const inst = loop ? inst0 : bank.variant(inst0, e.v), p = bank.pick(inst, m); if (!p) return;
    // no two notes are in tune to the cent or start on the same bow hair
    const rate = p.rate * Math.pow(2, (jr() - 0.5) * (loop ? 6 : 9) / 1200);
    let dest: AudioNode = g;
    if (loop && !Player.lite && BRIGHT.has(inst0)) {
      // one recorded dynamic: a quiet note is made darker and a loud one brighter, and the tone follows a crescendo
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; const fc = (k: number) => 2200 + 10500 * Math.pow(Math.min(1.1, e.v * k), 1.3);
      f.frequency.setValueAtTime(fc(lvl[0]), t); if (sh) { f.frequency.linearRampToValueAtTime(fc(lvl[1]), t + e.d * 0.55); f.frequency.linearRampToValueAtTime(fc(lvl[2]), end); }
      f.connect(g); dest = f;
    }
    const s = c.createBufferSource(); s.buffer = p.b;
    if (legato && e.lg != null && Math.abs(e.lg - m) <= 7) { s.playbackRate.setValueAtTime(rate * Math.pow(2, (e.lg - m) / 12 * 0.5), t); s.playbackRate.exponentialRampToValueAtTime(rate, t + 0.055); }
    else s.playbackRate.value = rate;
    if (loop && p.n.ls != null) { s.loop = true; s.loopStart = p.n.ls; s.loopEnd = p.n.le!; }
    // a slurred note starts past the recorded attack, so it joins the note before it instead of being bowed again
    s.connect(dest); s.start(t, legato && p.n.ls != null ? Math.min(0.12, p.n.ls * 0.5) : 0); s.stop(loop ? stopAt : Math.min(stopAt + 3, t + p.b.duration / rate + 0.02));
    if (loop && !Player.lite && e.d > 2.4 && DOUBLE.has(inst0)) {
      // a long string note is two desks: a second recording (the neighbouring sample, retuned) starts elsewhere in its loop, so no loop period is heard
      const q = bank.pick(inst, m, 1); if (!q || q.n.ls == null) return;
      const s2 = c.createBufferSource(), g2 = c.createGain(); s2.buffer = q.b; s2.playbackRate.value = q.rate * Math.pow(2, (jr() - 0.5) * 8 / 1200);
      s2.loop = true; s2.loopStart = q.n.ls; s2.loopEnd = q.n.le!; g2.gain.value = 0.75; s2.connect(g2); g2.connect(dest);
      s2.start(t, q.n.ls + jr() * (q.n.le! - q.n.ls) * 0.6); s2.stop(stopAt);
    }
  };
  switch (e.i) {
    case 'cello_sus': case 'bass_sus': case 'vln_sus': case 'cello_trem': case 'vln_trem': case 'organ': case 'horn': case 'tbn': case 'tuba': case 'tpt':
      { const leg = e.lg != null, dbl = !Player.lite && e.d > 2.4 && DOUBLE.has(e.i) ? 0.8 : 1;
        envSus(v * dbl, leg ? 0.035 : e.i === 'horn' || e.i === 'vln_sus' ? Math.min(0.5, Math.max(att, e.d * 0.12)) : att); sampler(e.i, e.m, true, leg); break; }
    case 'cello_spic': case 'bass_spic': case 'vln_spic': case 'vla_spic': case 'cello_pizz': case 'harp': case 'piano': case 'glock': case 'timp':
      g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, end); g.gain.setTargetAtTime(0, end, rel / 3); sampler(e.i, e.m, false); break;
    case 'timp_roll': {
      const ns = bank.man.timp_roll?.notes ?? [], nn = ns[e.m % Math.max(1, ns.length)], b = nn && bank.buf.get(nn.f);
      if (!b) break; const s = c.createBufferSource(); s.buffer = b;
      g.gain.setValueAtTime(v * 0.3, t); g.gain.linearRampToValueAtTime(v, end); g.gain.setTargetAtTime(0, end, 0.08);
      s.connect(g); s.start(t); s.stop(end + 0.4); break;
    }
    case 'perc': case 'hit': {
      const id = PERC[String(e.m)] ?? String(e.m);
      const rev = e.d < 0, h = rev ? null : bank.hit(id), rb = rev ? bank.rev.get(id) : null;
      const b = h ? h.b : rb; if (!b) break;
      const s = c.createBufferSource(); s.buffer = b;
      if (rev) { const len = -e.d, st = Math.max(0, b.duration - len); g.gain.setValueAtTime(v, t); s.connect(g); s.start(t, st); s.stop(t + len); }
      else { s.playbackRate.value = 1 + (jr() - 0.5) * 0.045; g.gain.setValueAtTime(v, t); s.connect(g); s.start(t); s.stop(t + b.duration * 1.05); }   // a drum is never hit in the same spot twice
      break;
    }
    case 'dbass': {                 // distorted synth bass: saw + square an octave down, filter pluck, saturation
      const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), sh = c.createWaveShaper(), lp = c.createBiquadFilter();
      o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = hz(e.m); o2.frequency.value = hz(e.m - 12); o1.detune.value = 6;
      f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(1400, t); f.frequency.setTargetAtTime(260, t, 0.06 + e.d * 0.2);
      sh.curve = mx.shaper(3); lp.type = 'lowpass'; lp.frequency.value = 2400;
      const og = c.createGain(); og.gain.value = 0.5; o1.connect(f); o2.connect(og); og.connect(f); f.connect(sh); sh.connect(lp); lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setTargetAtTime(v * 0.6, t + 0.03, 0.08); g.gain.setTargetAtTime(0, end, rel / 3);
      for (const o of [o1, o2]) { o.start(t); o.stop(stopAt); } break;
    }
    case 'gtr': {                   // the website's guitar: stacked saws (root, fifth, octave) into a hard clipper and a cabinet filter
      const sum = c.createGain(); sum.gain.value = 0.28; const sh = c.createWaveShaper(); sh.curve = mx.shaper(5);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160; const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1700; pk.gain.value = 4;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = e.p === 9 ? 1500 : 3800; const pre = c.createGain(); pre.gain.value = 7;
      const os: OscillatorNode[] = [];
      for (const [semi, det] of [[0, -7], [7, 6], [12, -5]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(e.m + semi); o.detune.value = det; o.connect(sum); os.push(o); }
      sum.connect(pre); pre.connect(sh); sh.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.setTargetAtTime(0, end, rel / 3);
      os.forEach(o => { o.start(t); o.stop(stopAt); }); break;
    }
    case 'sub': {                   // a sub-bass drop under impacts
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(hz(e.m) * 2, t); o.frequency.exponentialRampToValueAtTime(hz(e.m), t + 0.12);
      o.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.setTargetAtTime(0, t + 0.05, Math.max(0.15, e.d / 3));
      o.start(t); o.stop(t + e.d + 1); break;
    }
    case 'braam': {                 // low detuned saws opening up: the big brass-synth swell
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(2600, t + Math.min(0.5, e.d * 0.4)); f.frequency.setTargetAtTime(500, t + e.d * 0.5, e.d * 0.3);
      const sh = c.createWaveShaper(); sh.curve = mx.shaper(1.6); f.connect(sh); sh.connect(g);
      const os: OscillatorNode[] = [];
      for (const [semi, det] of [[0, -12], [0, 9], [-12, 0], [7, -5], [12, 4]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(e.m + semi); o.detune.value = det; o.connect(f); os.push(o); }
      envSus(v, 0.04); os.forEach(o => { o.start(t); o.stop(stopAt); }); break;
    }
    case 'pulse': case 'lead': {    // the website's arpeggio / lead: filtered saw pair, short (pulse) or held with vibrato (lead)
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1; f.frequency.value = e.i === 'pulse' ? 1800 : 3200; f.connect(g);
      const os: OscillatorNode[] = [];
      for (const det of [-8, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(e.m); o.detune.value = det; o.connect(f); os.push(o); }
      if (e.i === 'lead') { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.4; lg.gain.value = 9; lfo.connect(lg); os.forEach(o => lg.connect(o.detune)); lfo.start(t); lfo.stop(stopAt); }
      envSus(v); os.forEach(o => { o.start(t); o.stop(stopAt); }); break;
    }
    case 'choir':                   // twelve synthesized singers per note, rendered offline into looped samples ('ah' or, with p = 1, 'oo')
      if (bank.man.choir_ah) { envSus(v * 1.5, Math.min(1.2, Math.max(0.3, e.d * 0.25))); sampler(e.p === 1 ? 'choir_oo' : 'choir_ah', e.m, true); break; }
      // fallthrough: until the choir samples are built (tools/music/choir_synth.py), the old live formant choir
    case 'choir_live': {
      const oo = e.p === 1, F = oo ? [[320, 1], [800, 0.5], [2300, 0.12]] : [[760, 1], [1150, 0.55], [2850, 0.18]];
      const src = c.createGain(); src.gain.value = 0.22; const out = c.createGain(); out.gain.value = 1; out.connect(g);
      for (const [fr, a] of F) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = 7; const bg = c.createGain(); bg.gain.value = a * 3; src.connect(b); b.connect(bg); bg.connect(out); }
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 4.8; lg.gain.value = 14; lfo.connect(lg);
      const os: OscillatorNode[] = [];
      for (const det of [-11, -4, 3, 10]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(e.m); o.detune.value = det; lg.connect(o.detune); o.connect(src); os.push(o); }
      const br = c.createBufferSource(); br.buffer = mx.noise; br.loop = true; const bb = c.createBiquadFilter(); bb.type = 'bandpass'; bb.frequency.value = oo ? 900 : 1400; bb.Q.value = 1.2; const bgn = c.createGain(); bgn.gain.value = 0.05; br.connect(bb); bb.connect(bgn); bgn.connect(out);
      envSus(v, Math.min(1.2, Math.max(0.35, e.d * 0.3))); os.forEach(o => { o.start(t); o.stop(stopAt); }); lfo.start(t); lfo.stop(stopAt); br.start(t, 0.37 * (e.m % 5)); br.stop(stopAt); break;
    }
    case 'riser': case 'wind': {    // filtered noise sweeping up into a downbeat (riser), or a storm wind bed
      const s = c.createBufferSource(); s.buffer = mx.noise; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = e.i === 'wind' ? 1.6 : 2.5;
      if (e.i === 'riser') { f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(6000, end); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, end); g.gain.setTargetAtTime(0, end, 0.02); }
      else { f.frequency.setValueAtTime(400 + (e.m % 7) * 60, t); f.frequency.linearRampToValueAtTime(900 + (e.m % 5) * 200, t + e.d / 2); f.frequency.linearRampToValueAtTime(500, end); envSus(v, e.d * 0.4); }
      s.connect(f); f.connect(g); s.start(t, (e.m % 13) * 0.1); s.stop(stopAt); break;
    }
    case 'drone': {                 // a dark sustained drone: two sines and a filtered saw
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.connect(g);
      const os: OscillatorNode[] = [];
      for (const [semi, ty, det] of [[0, 'sine', 0], [-12, 'sine', 3], [0, 'sawtooth', -6], [7, 'sawtooth', 5]] as const) { const o = c.createOscillator(); o.type = ty as OscillatorType; o.frequency.value = hz(e.m + semi); o.detune.value = det; o.connect(f); os.push(o); }
      envSus(v, Math.min(e.d * 0.4, 1.5)); os.forEach(o => { o.start(t); o.stop(stopAt); }); break;
    }
    case 'tick': {                  // a clock tick / metal anvil (m = pitch)
      const o = c.createOscillator(), o2 = c.createOscillator(); o.type = 'square'; o2.type = 'square'; o.frequency.value = hz(e.m); o2.frequency.value = hz(e.m) * 1.48;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz(e.m) * 2; f.Q.value = 6; o.connect(f); o2.connect(f); f.connect(g);
      g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + 0.002, 0.03 + e.d * 0.1); o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.5); break;
    }
  }
}

/** sustained instruments whose tone follows their dynamic, and the string sections that play long notes as two desks */
const BRIGHT = new Set(['cello_sus', 'bass_sus', 'vln_sus', 'horn', 'tbn', 'tuba', 'tpt']);
const DOUBLE = new Set(['cello_sus', 'vln_sus', 'cello_trem', 'vln_trem']);
/** the players' small differences (tuning, drum spots); seeded, so an offline render repeats */
const jr = rng(4242);
/** voices dropped in lite mode: each is several oscillators and filters per note */
const LITE_SKIP = new Set(['gtr', 'tick', 'pulse', 'wind']);

/** one piece playing: generates bars ahead, sends events just in time, so a stem that comes in starts on the next notes */
export class Player {
  stems: GainNode[] = []; out: GainNode; bar = 0; nextT = 0; queue: { t: number; e: Ev }[] = []; target = [1, 0, 0, 0]; level = 0; live = true; gated = true;
  mx: Mixer; bank: Bank; piece: Piece;
  constructor(mx: Mixer, bank: Bank, piece: Piece, t0: number, dest: AudioNode) {
    this.mx = mx; this.bank = bank; this.piece = piece; const c = mx.ctx; this.out = c.createGain(); this.out.connect(dest);
    for (let i = 0; i < 4; i++) { const g = c.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.out); this.stems.push(g); }
    this.nextT = t0;
  }
  /** stem levels for an intensity 0..3 (fractions blend) */
  static mixFor(x: number): number[] {
    const k = (a: number) => Math.max(0, Math.min(1, x - a));
    return [1 - 0.35 * k(2), k(0), k(1), k(2)];
  }
  setIntensity(x: number, t: number, up = 0.6, down = 2.2) {
    const prev = this.target; this.target = Player.mixFor(x); this.level = x;
    this.stems.forEach((g, i) => { const v = this.target[i]; if (Math.abs(v - prev[i]) < 1e-4) return; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, v > prev[i] ? up / 3 : down / 3); });
  }
  /** make bars until `until`, dispatch events up to `send` */
  pump(until: number, send: number) {
    while (this.live && this.nextT < until) {
      const n = this.bar, b = this.piece.bar(n);
      if (this.piece.auto && !this.gatedAuto) { /* auto-intensity pieces (title, cues) drive their own stems */ this.setIntensity(this.piece.auto(n), this.nextT, 0.8, 1.6); }
      for (const e of b.ev) this.queue.push({ t: this.nextT + e.t, e });
      this.nextT += b.dur; this.bar++;
      if (this.piece.stinger && this.bar >= this.piece.loop) this.live = false;
    }
    this.queue.sort((a, b) => a.t - b.t);
    let k = 0;
    for (; k < this.queue.length && this.queue[k].t < send; k++) {
      const q = this.queue[k];
      if (this.gated && this.target[q.e.s] < 0.01 && this.stems[q.e.s].gain.value < 0.01) continue;
      if (Player.lite && LITE_SKIP.has(q.e.i)) continue;
      if (this.solo >= 0 && q.e.s !== this.solo) continue;
      voice(this.mx, this.bank, q.e, Math.max(q.t, this.mx.ctx.currentTime), this.bus(q.e.s, q.e.i));
    }
    this.queue.splice(0, k);
  }
  gatedAuto = false;
  /** offline stem renders: only this stem's events are played */
  solo = -1;
  /** phones: skip the costliest synth voices (the offline render of the busiest pieces ran slower than real time on a loaded box) */
  static lite = false;
  private buses = new Map<string, GainNode>();
  bus(s: number, inst: string) { const k = s + inst; let b = this.buses.get(k); if (!b) { b = instBus(this.mx, inst, this.stems[s]); this.buses.set(k, b); } return b; }
  fadeOut(t: number, sec: number) { this.live = false; this.queue = []; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0, t + sec); const o = this.out; setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, (sec + 6) * 1000); }
}

/** a piece played from its four pre-rendered stems (phones): four looping buffers, the same intensity mix as the live Player, no synthesis */
export class StemPlayer {
  stems: GainNode[] = []; out: GainNode; target = [1, 0, 0, 0]; level = 0; live = true; gated = false; queue: unknown[] = []; piece: Piece; private srcs: AudioBufferSourceNode[] = [];
  constructor(mx: Mixer, piece: Piece, bufs: AudioBuffer[], t0: number, dest: AudioNode) {
    const c = mx.ctx; this.piece = piece; this.out = c.createGain(); this.out.connect(dest);
    bufs.forEach((b, i) => { const g = c.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.out); const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(t0); this.stems.push(g); this.srcs.push(s); });
  }
  setIntensity(x: number, t: number, up = 0.6, down = 2.2) {
    const prev = this.target; this.target = Player.mixFor(x); this.level = x;
    this.stems.forEach((g, i) => { const v = this.target[i]; if (Math.abs(v - prev[i]) < 1e-4) return; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, v > prev[i] ? up / 3 : down / 3); });
  }
  pump(_until: number, _send: number) { /* nothing to schedule */ }
  fadeOut(t: number, sec: number) { this.live = false; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0, t + sec); const o = this.out, ss = this.srcs; setTimeout(() => { try { ss.forEach(s => s.stop()); o.disconnect(); } catch { /* gone */ } }, (sec + 0.5) * 1000); }
}
