// The adaptive score in the game. One piece plays at a time (the level's, a boss's or a cutscene cue), crossfaded on
// change; its four stems follow the fight (0 explore, 1 tension, 2 combat, 3 peak); stingers play over it and duck it.
// Hooks (no game code needs to change): window.__junoMusic.cue(name, data) from the story view (HANDOFF "Story hooks"),
// window.__junoScore for anything else (level, intensity, sting, cutscene, narrator), and the 'juno:narrator' event
// ({ detail: { on: boolean } }) so the MegaZroN narrator can duck the music while he talks.
import { Bank, Mixer, Player, StemPlayer, type Piece } from './engine.ts';
import { PIECES, BOSS_OF, sting as stingPiece } from './pieces.ts';

/** a story cut's music key -> the cue piece (or a sting) */
const CUT_MUSIC: Record<string, string> = {
  cold_open: 'cue-dread', boss_intro: 'cue-dread', boss_defeat: 'cue-resolve', brand: 'cue-revelation', memory: 'cue-grief',
  transform: 'cue-revelation', setpiece: '', dread: 'cue-dread', revelation: 'cue-revelation', grief: 'cue-grief', resolve: 'cue-resolve',
};
/** non-story worlds (?level=) to a level piece */
const WORLD_PIECE: Record<string, string> = { ferry: 'l1-1', kilnworks: 'l1-2', lantern: 'l2-1', saltflats: 'l5-2' };

export class Score {
  ctx: AudioContext; mx: Mixer; bank: Bank; cur: Player | StemPlayer | null = null; curId = ''; home = ''; stings: Player[] = [];
  want = 0; shown = 0; heat = 0; boss = -1; setpiece = false; inCut = false; narr = false; timer = 0; on = true; loaded: Promise<void>;
  duckG: GainNode; narrG: GainNode; muteG: GainNode;
  constructor(ctx: AudioContext, dest: AudioNode, base = 'audio/score/') {
    this.ctx = ctx;
    const Q = new URLSearchParams(location.search), qa = Q.get('quality'); Player.lite = qa === 'mobile' || qa === 'low' || /Android|iPhone|iPad/.test(navigator.userAgent);
    // phones play pre-rendered stems where a piece has them (music=stems / music=live force either, for testing)
    this.useStems = Q.get('music') === 'stems' || (Player.lite && Q.get('music') !== 'live');
    // the audio thread's load (Chrome): what share of each render quantum the whole game's audio takes, and any underruns
    const rc = (ctx as any).renderCapacity;
    if (rc) { try { rc.addEventListener('update', (e: any) => { this.cpu.n++; this.cpu.avg += (e.averageLoad - this.cpu.avg) / this.cpu.n; this.cpu.peak = Math.max(this.cpu.peak, e.peakLoad); this.cpu.under = Math.max(this.cpu.under, e.underrunRatio); this.cpu.last = e.averageLoad; }); rc.start({ updateInterval: 1 }); } catch { /* not supported */ } }
    this.muteG = ctx.createGain(); this.narrG = ctx.createGain(); this.duckG = ctx.createGain();
    this.duckG.connect(this.narrG); this.narrG.connect(this.muteG); this.muteG.connect(dest);
    this.mx = new Mixer(ctx, this.duckG); this.mx.out.gain.value = OUT_GAIN;
    this.bank = new Bank(base); this.loaded = this.bank.load(ctx);
    this.timer = window.setInterval(() => this.tick(), 60);
    window.__junoMusic = { cue: (n: string, d: Record<string, unknown>) => this.cue(n, d as Record<string, any>) };
    window.__junoScore = this;
    addEventListener('juno:narrator', (e: Event) => this.narrator(!!(e as CustomEvent).detail?.on));
  }
  /** start a piece (crossfade from the current one); intensity 0..3 */
  play(id: string, intensity = 0, fade = 2.5) {
    const p: Piece | undefined = PIECES[id]; if (!p || id === this.curId) { this.intensity(intensity, true); return; }
    this.curId = id;
    this.loaded.then(async () => {
      if (this.curId !== id) return;              // superseded while the samples loaded
      let bufs: AudioBuffer[] | null = null;
      if (this.useStems && this.bank.stems[id]) { try { bufs = await this.bank.loadStems(id); } catch { bufs = null; } if (this.curId !== id) return; }
      const t = this.ctx.currentTime;
      if (this.cur) this.cur.fadeOut(t, fade);
      const pl = bufs ? new StemPlayer(this.mx, p, bufs, t + 0.12, this.mx.direct) : new Player(this.mx, this.bank, p, t + 0.12, this.mx.sum);
      pl.out.gain.setValueAtTime(0, t); pl.out.gain.linearRampToValueAtTime(1, t + Math.min(fade, 1.2));
      this.cur = pl; this.shown = -1; this.note('play ' + id + (bufs ? ' (stems)' : '')); this.intensity(this.want, true);
    });
  }
  level(id: string) { const k = id.startsWith('l') || PIECES[id] ? id : 'l' + id; this.home = PIECES[k] ? k : WORLD_PIECE[id] ?? 'l1-2'; if (!this.inCut) this.play(this.home, 0); }
  intensity(x: number, now = false) { this.want = Math.max(0, Math.min(3, x)); if (now) this.apply(); }
  private apply() {
    const pl = this.cur; if (!pl || pl.piece.auto) return;
    const x = this.boss >= 0 ? Math.min(3, 2 + this.boss * 0.5) : this.setpiece ? 3 : this.want;
    if (Math.abs(x - this.shown) > 0.05) { this.shown = x; pl.setIntensity(x, this.ctx.currentTime); this.note('intensity ' + x); }
  }
  useStems = false; cpu = { n: 0, avg: 0, peak: 0, under: 0, last: 0 };
  /** what the music did and when (seconds on the audio clock), for checking captures */
  log: [number, string][] = [];
  private note(s: string) { this.log.push([Math.round(this.ctx.currentTime * 10) / 10, s]); if (this.log.length > 400) this.log.shift(); }
  private lastSting: Record<string, number> = {};
  sting(name: string, duck = 5) {
    if (name === 'transform' && (this.cine || this.ctx.currentTime < this.cineEnd + 3)) return;
    const now = this.ctx.currentTime; if (now - (this.lastSting[name] ?? -9) < 2.5) return; this.lastSting[name] = now; this.note('sting ' + name);
    this.loaded.then(() => {
      const t = this.ctx.currentTime, p = stingPiece(name), pl = new Player(this.mx, this.bank, p, t + 0.03, this.mx.sum);
      pl.gated = false; pl.stems.forEach(g => { g.gain.value = 1; });
      this.stings.push(pl); pl.pump(t + 10, t + 10);
      if (this.cur) { const g = this.cur.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(Math.pow(10, -duck / 20), t + 0.08); g.setTargetAtTime(1, t + p.bar(0).dur * 0.7, 0.8); }
    });
  }
  /** a cutscene: its cue plays (or the level music sits under the dialogue); null ends it */
  cutscene(cue: string | null) {
    if (cue && PIECES[cue]) { this.inCut = true; this.play(cue, 0, 1.5); }
    else if (cue === '') { this.inCut = true; this.dip(8); }
    else { this.inCut = false; this.dip(0); if (this.home && this.curId !== this.home) this.play(this.home, this.want, 2); }
  }
  private dip(db: number) { const g = this.muteG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(Math.pow(10, -db / 20), t, 0.4); }
  /** the narrator talking: music sits 12 dB down */
  narrator(on: boolean) { if (on !== this.narr) this.note('narrator ' + (on ? 'on' : 'off')); this.narr = on; const g = this.narrG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(on ? 0.25 : 1, t, on ? 0.15 : 0.8); }
  /** a quick dip under a big hit (dB, seconds back) */
  duck(db: number, back: number) { const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(Math.pow(10, -db / 20), t + 0.015); g.setTargetAtTime(1, t + 0.05, back / 3); }
  /** combat activity from the hit sounds: each hit warms the music, it cools over a few seconds */
  activity(k: number) { this.heat = Math.min(1.5, this.heat + k); }
  setOn(on: boolean) { this.on = on; const g = this.mx.out.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(on ? OUT_GAIN : 0, t, 0.3); }

  /** the story view's cues (campaign.ts emits them) */
  cue(name: string, d: Record<string, any>) {
    switch (name) {
      case 'cut_start': this.cutscene(d.music ? CUT_MUSIC[d.music] ?? 'cue-dread' : ''); if (d.music === 'transform') this.sting('transform'); break;
      case 'cut_end': this.cutscene(null); break;
      case 'intensity': this.intensity(1 + (d.level ?? 0.5)); break;
      case 'setpiece_start': this.setpiece = true; this.sting('phase', 3); this.apply(); break;
      case 'setpiece_end': this.setpiece = false; this.apply(); break;
      case 'trial_start': this.intensity(1); break;
      case 'trial_end': this.sting('victory', 3); break;
      case 'boss_phase': {
        const lv = this.home, bp = BOSS_OF[lv];
        if (d.phase === 0) { this.boss = 0; if (bp && bossIsRegion(d.id)) { this.inCut = false; this.play(bp, 2, 1.2); } else { this.inCut = false; if (this.curId !== lv) this.play(lv, 2, 1.2); } }
        else { this.boss = d.phase; this.sting('phase'); }
        this.apply(); break;
      }
      case 'boss_defeat': this.boss = -1; this.sting('victory', 8); this.intensity(0); break;
      case 'transform': if (!this.cine && this.ctx.currentTime > this.cineEnd + 3) this.sting('transform', 4); break;
      // the transformation cinematic (transform agent) carries its own bed with the leitmotif: hold the score under it
      case 'cine_start': this.cine = true; this.note('cine start'); this.dip(30); break;
      case 'cine_end': this.cine = false; this.cineEnd = this.ctx.currentTime; this.note('cine end'); this.dip(this.inCut ? 8 : 0); break;
      case 'level_end': this.sting('victory', 6); this.intensity(0); break;
      case 'defeat': this.sting('defeat', 10); break;
    }
  }
  private lastLevel = '';
  private tick() {
    const t = this.ctx.currentTime;
    // follow the story level if the game has one
    const st = window.__juno?.story?.();
    if (st && st.level && st.level !== this.lastLevel) { this.lastLevel = st.level; this.level(st.level); }
    // combat from the live enemies near the player plus recent hits
    const sim = window.__juno?.sim;
    if (sim && !this.inCut) {
      const p = sim.p.b; let alive = 0, near = 0;
      for (const e of sim.enemies) { if (e.state === 'dead' || e.kind === 'statue') continue; alive++; if (Math.hypot(e.b.x - p.x, e.b.z - p.z) < 14) near++; }
      this.heat = Math.max(0, this.heat - 0.06 * 0.18);
      const x = alive === 0 ? (this.heat > 0.3 ? 1 : 0) : near === 0 ? 1 : 2 + (this.heat > 0.7 || near >= 3 ? 1 : 0);
      if (x !== this.want) this.intensity(x);
      if (sim.p.hp <= 0 && !this.dead) { this.dead = true; this.sting('defeat', 10); } else if (sim.p.hp > 0) this.dead = false;
    }
    this.apply();
    if (this.cur) this.cur.pump(t + 1.0, t + 0.3);
    this.stings = this.stings.filter(s => { s.pump(t + 1, t + 0.3); return s.queue.length > 0; });
  }
  private dead = false;
  cine = false; cineEnd = -99;
}
/** the region bosses get their own theme; the mini-bosses fight to their level's music at full intensity */
const REGION_BOSSES = new Set(['corr', 'drink', 'bloom', 'sable', 'lance', 'sevh']);
const bossIsRegion = (id: string) => REGION_BOSSES.has(id);
/** music output level, set from the offline loudness measurement (tools/music/analyze.py) */
export const OUT_GAIN = 1.0;

declare global { interface Window { __junoScore?: Score; __juno: any; __junoMusic?: { cue: (name: string, data: Record<string, unknown>) => void } } }
