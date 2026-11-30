// (quality reset, docs/LOOK.md section 6) recorded sound. public/audio/sfx/manifest.json lists game-ready clips by
// event key (e.g. "hit.heavy.brick", "step.brawn.steel", "bed.rain"), each key a list of files to pick from at random.
// The clips are cut, layered and loudness-matched from licence-clean recordings by tools/audio/make_sfx.py and logged in
// docs/LEGAL.md. A key that is missing falls back to the synthesized sound in sfx.ts.
export class Samples {
  ctx: AudioContext; out: AudioNode; map: Record<string, AudioBuffer[]> = {}; ready = false;
  constructor(ctx: AudioContext, out: AudioNode, base = 'audio/sfx/') {
    this.ctx = ctx; this.out = out;
    fetch(base + 'manifest.json').then((r) => (r.ok ? r.json() : {})).then(async (m: Record<string, string[]>) => {
      await Promise.all(Object.entries(m).map(async ([k, files]) => {
        const bufs = await Promise.all(files.map((f) => fetch(base + f).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).catch(() => null)));
        const ok = bufs.filter((b): b is AudioBuffer => !!b); if (ok.length) this.map[k] = ok;
      }));
      this.ready = true;
    }).catch(() => { this.ready = true; });
  }
  has(k: string) { return !!this.map[k]; }
  /** play one of key's clips; rate jitter keeps repeats from sounding identical. Returns false if the key is missing */
  play(k: string, vol = 1, o: { at?: number; rate?: number; jitter?: number; pan?: number } = {}): boolean {
    const l = this.map[k]; if (!l) return false;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = l[(Math.random() * l.length) | 0];
    s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (o.jitter ?? 0.04));
    g.gain.value = vol; s.connect(g);
    if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(this.out); } else g.connect(this.out);
    s.start(c.currentTime + (o.at ?? 0)); return true;
  }
  /** a looping bed (rain, sea, wind); returns its gain so the level can ride it */
  loop(k: string, vol = 1): GainNode | null {
    const l = this.map[k]; if (!l) return null;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = l[0]; s.loop = true; g.gain.value = vol; s.connect(g); g.connect(this.out); s.start(c.currentTime, Math.random() * l[0].duration);
    return g;
  }
}
