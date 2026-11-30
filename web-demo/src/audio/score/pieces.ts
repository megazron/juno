// Every JUNO piece, arranged from the website theme (theme.ts). One arranger turns a short spec into four stems:
// 0 ambient (exploration), 1 tension, 2 combat, 3 peak. Each of the 18 levels has its own tempo, metre, key, mode,
// instruments and motif treatment; the bosses, cutscene cues, credits and stingers come from the same material.
import { HOOK, ANSWER, HIGH, RIFFS, OPEN, chord, treat, regrid, rng, remode, type Phrase, type Treat, type Note } from './theme.ts';
import type { Ev, Piece, Bar } from './engine.ts';

type PhName = 'hook' | 'answer' | 'high' | 'core';
interface Mel { ph: PhName; how?: Treat; amb?: string[]; cmb?: string[]; oct?: number; from?: number; twist?: boolean; canon?: { ins: string[]; oct: number; delay: number } }
interface Sec { prog: string[]; mel?: Mel; rise?: boolean; key?: number; thin?: boolean }
interface Spec {
  id: string; title: string; bpm: number; steps?: number; spb?: number; key?: number; mode?: string; form: Sec[];
  pad?: string[]; colour?: { ins: string; fig: 'arp' | 'bell' | 'motif' | 'oompah' | 'rain' | 'anvil' };
  ost?: { ins: string[]; riff: string | number; arp?: boolean; bite?: boolean }; pulse?: boolean; clock?: boolean;
  kit?: string; cbass?: 'dbass' | 'gtr' | 'tuba' | 'both'; brass?: 'stabs' | 'swell' | 'both'; peak?: string[]; wind?: boolean;
  auto?: number[]; intro?: number;
}

const PH: Record<PhName, Phrase> = { hook: HOOK, answer: ANSWER, high: HIGH, core: [HOOK[0], HOOK[1]] };

/** combat kits: one line per drum, X loud, x medium, o ghost */
const KITS: Record<string, Record<string, string>> = {
  taiko: { taiko: 'X-----X---X-----', taiko2: '------------x-x-', ghost: '--o---o---o-o--o', bd: 'X---------X-----', sticks: '--------x-------' },
  hybrid: { bd: 'X-----X---X--x--', snare: '--------X-------', taiko: 'X---------------', ghost: '-o-o-o-o-o-o-o-o', hat: 'o-o-o-o-o-o-o-o-' },
  march: { snare: 'X-oox-ooX-oox-oX', bd: 'X-------X-------', taiko: 'X-------x-------', snareg: '-o-o-o-o-o-o-o-o' },
  chase: { bd: 'X-----X-X-----X-', snare: '----X-------X---', tenor2: 'o-o-o-o-o-o-o-oo', taiko: 'X-------X-------', hat: 'oooooooooooooooo' },
  breaks: { bd: 'X---------X-----', snare: '----X-------X---', snareg: '--o----o-o----o-', hat: 'o-o-o-o-o-o-o-o-', taiko: 'X---------------' },
  industrial: { bd: 'X--x--X---X--x--', tick: '----X-------X---', snare: '--------X-------', sticks: '--x---x---x---x-' },
  sea: { taiko: 'X-----x-----', bd: 'X-----------', ghost: '---o-o---o-o', sticks2: '------x-----' },
  waltz: { bd: 'X-----------', snare2: '----x---x---', taiko: 'X-----------', tenor2: '--o-o---o-o-' },
  hand: { hand: 'X--x--x-X--x-x--', ghost: '-o--o--o-o--o--o', log: '--o-----o-------', taiko: 'X---------------' },
  odd7: { taiko: 'X---x---X-x-x-', bd: 'X-------X-----', ghost: '-o-o-o-o-o-o-o', snare: '--------X-----' },
  sparse: { taiko: 'X---------------', ghost: '--------o-----o-', bd: '----------x-----' },
  giant: { bd: 'X-------X-------', taiko: 'X-------X-----x-', timp: 'X-------x-------', ghost: '----o-------o---' },
  epic: { taiko: 'X-----X---X-----', bd: 'X-----X---X--x--', snare: '----X-------X---', ghost: 'o-o-o-o-o-o-o-oo', sticks: '--------X-------' },
  heart: { timp: 'X--x------------', ghost: '--------o-------' },
};
const VEL: Record<string, number> = { X: 1, x: 0.72, o: 0.32 };

function fit(p: string, steps: number) {
  if (p.length === steps) return p;
  const out = Array(steps).fill('-');
  for (let i = 0; i < p.length; i++) if (p[i] !== '-') out[Math.min(steps - 1, Math.round(i * steps / p.length))] = p[i];
  return out.join('');
}
/** lowest MIDI note >= lo with pitch class pc */
const LOWER = new Set(['tbn', 'tuba', 'cello_sus', 'cello_pizz']);
const at = (pc: number, lo: number) => lo + ((pc - lo) % 12 + 12) % 12;
/** held instruments (they speak a little late, each by its own amount) and the ones that can slur a melody */
const LAG: Record<string, number> = { cello_sus: 0.014, bass_sus: 0.018, vln_sus: 0.012, cello_trem: 0.01, vln_trem: 0.01, horn: 0.012, tbn: 0.01, tuba: 0.014, tpt: 0.006, choir: 0.02, organ: 0.004 };
const LEG = new Set(['horn', 'tbn', 'tpt', 'vln_sus', 'cello_sus', 'tuba']);

export function arrange(S: Spec): Piece {
  const steps = S.steps ?? 16, spb = S.spb ?? 4, st = 60 / S.bpm / spb, key = S.key ?? 0, mode = S.mode ?? 'aeolian';
  const bars: { sec: Sec; j: number; si: number }[] = [];
  S.form.forEach((sec, si) => sec.prog.forEach((_, j) => bars.push({ sec, j, si })));
  const loop = bars.length, intro = S.intro ?? 0;
  const melCache = new Map<Mel, Phrase>();
  const mel = (m: Mel) => { let p = melCache.get(m); if (!p) { p = treat(PH[m.ph], m.how ?? 'orig', mode); melCache.set(m, p); } return p; };
  const kit = S.kit ? KITS[S.kit] : null;
  const riffOf = (r: string | number | undefined) => fit(typeof r === 'number' ? RIFFS[r] : r ?? RIFFS[0], steps);
  // how freely the tempo moves: a slow piece breathes and broadens at its cadences, a fast one barely gives
  const R = Math.max(0.15, Math.min(1, (132 - S.bpm) / 60));

  const bar = (n: number): Bar => {
    const L = n % loop, cyc = Math.floor(n / loop), { sec, j, si } = bars[L], r = rng(cyc * 7919 + L * 131 + 17 + S.id.length * 31);
    const k = key + (sec.key ?? 0), C = chord(sec.prog[j]), pc = (4 + k + C.root) % 12;
    const tone = (i: number) => (pc + C.tones[i % C.tones.length]) % 12;
    const ev: Ev[] = [];
    const prevSame = j > 0 && sec.prog[j - 1] === sec.prog[j];
    let run = 1; while (j + run < sec.prog.length && sec.prog[j + run] === sec.prog[j]) run++;
    const first = j === 0, last = j === sec.prog.length - 1, thin = !!sec.thin;
    // ---------- time: the tempo leans forward through each four-bar phrase and back at its end, drifts a little from bar
    // to bar, and broadens into a cadence (the last bar of a section), with a breath before the next downbeat. The bar's
    // length depends only on its place in the loop, so every pass of the loop is the same length.
    const rt = rng(L * 977 + S.id.length * 13 + 5), drift = (rt() - 0.5) * 0.014, ph4 = j % 4, cad = last && (!!sec.rise || C.name.startsWith('V') || L === loop - 1);
    const T: number[] = [0];
    for (let q = 0; q < steps; q++) { const u = (q + 0.5) / steps; T.push(T[q] + st * (1 + R * (drift - 0.02 * Math.sin(Math.PI * (ph4 + u) / 4) + (cad && u > 0.5 ? 0.1 * ((u - 0.5) * 2) ** 2 : 0)))); }
    const tAt = (x: number) => { if (x >= steps) return T[steps] + (x - steps) * st; const q = Math.max(0, Math.floor(x)); return T[q] + (T[q + 1] - T[q]) * (x - q); };
    const barDur = T[steps] + (cad ? 0.05 * R : 0);
    // ---------- dynamics: each four-bar phrase rises to its middle and falls away; a section marked 'rise' grows through its last two bars
    const dyn = (step: number) => { let a = 0.9 + 0.14 * Math.sin(Math.PI * (ph4 + step / steps) / 4); if (sec.rise && j >= sec.prog.length - 2) a *= 1 + 0.2 * (j - (sec.prog.length - 2) + step / steps) / 2; return a; };
    const gauss = () => (r() + r() + r() - 1.5) / 1.5;
    // one event: placed on the moving tempo, a few milliseconds off the grid (held instruments late, each by its own amount), no two alike in loudness
    const E = (i: string, step: number, m: number, len: number, v: number, s: number, p?: number, x?: { sh?: number; lg?: number }) => {
      const t0 = tAt(step), jit = (i === 'perc' ? 0.004 : LAG[i] != null ? 0.009 : 0.006) * gauss();
      ev.push({ i, t: Math.max(0, t0 + 0.008 + (LAG[i] ?? 0) + jit), m, d: len < 0 ? -(tAt(step - len) - t0) : Math.max(0.03, tAt(step + len) - t0), v: v * dyn(step) * (0.91 + 0.18 * r()), s, p, sh: x?.sh, lg: x?.lg });
    };
    const swell = { sh: cad && sec.rise ? 2 : 1 };

    // ---------- 0 ambient: pads, colour, motif, wind
    if (!prevSame) {
      const len = run * steps - 0.5;
      for (const p of S.pad ?? ['strings']) {
        if (p === 'strings') { E('cello_sus', 0, at(pc, 36), len, 0.42, 0, undefined, swell); E('bass_sus', 0, at(pc, 28), len, 0.32, 0, undefined, swell); E('vln_sus', 0, at(tone(1), 62), len, 0.3, 0, undefined, swell); E('vln_sus', 0, at(tone(2), 64), len, 0.26, 0, undefined, swell); }
        if (p === 'low') { E('cello_sus', 0, at(pc, 36), len, 0.4, 0, undefined, swell); E('cello_sus', 0, at(tone(2), 43), len, 0.28, 0, undefined, swell); E('bass_sus', 0, at(pc, 28), len, 0.36, 0, undefined, swell); }
        if (p === 'trem') { E('vln_trem', 0, at(tone(1), 67), len, 0.22, 0, undefined, swell); E('vln_trem', 0, at(tone(2), 71), len, 0.2, 0, undefined, swell); E('cello_trem', 0, at(pc, 36), len, 0.26, 0, undefined, swell); }
        if (p === 'organ') { E('organ', 0, at(pc, 36), len, 0.32, 0, undefined, swell); E('organ', 0, at(tone(1), 55), len, 0.22, 0, undefined, swell); E('organ', 0, at(tone(2), 55), len, 0.22, 0, undefined, swell); }
        if (p === 'choir') { E('choir', 0, at(tone(0), 52), len, 0.28, 0, 1, swell); E('choir', 0, at(tone(1), 55), len, 0.24, 0, 1, swell); E('choir', 0, at(tone(2), 59), len, 0.22, 0, 1, swell); }
      }
    }
    if ((S.pad ?? []).includes('drone') && j % 4 === 0) E('drone', 0, at((4 + k) % 12, 28), steps * 4 - 1, 0.5, 0);
    if (S.wind && j % 2 === 0) E('wind', 0, 40 + n % 11, steps * 2, 0.6, 0);
    const col = S.colour;
    if (col) {
      if (col.fig === 'arp') { const ins = col.ins, base = ins === 'piano' ? 52 : 55; for (let s = 0, q = 0; s < steps; s += 2, q++) { const o = q % 6, up = o < 3 ? o : 6 - o; if (thin && s % 4) continue; E(ins, s, at(tone(up % 3), base) + (up >= 3 ? 12 : 0) + (q >= 6 ? 12 : 0), 3, 0.3 + (s === 0 ? 0.1 : 0), 0); } }
      if (col.fig === 'rain') for (let s = 0; s < steps; s++) if (r() < 0.16) E(col.ins, s, at(tone(Math.floor(r() * 3)), 76) + (r() < 0.3 ? 12 : 0), 2, 0.12 + r() * 0.12, 0);
      if (col.fig === 'bell') { if (j % 2 === 0) E(col.ins, 0, at(tone(0), 79), 8, 0.32, 0); if (r() < 0.5) E(col.ins, Math.floor(steps * 0.625), at(tone(2), 79), 6, 0.2, 0); }
      if (col.fig === 'anvil') { E('tick', Math.floor(steps / 4), 96, 1, 0.35, 0); E('tick', Math.floor(steps * 3 / 4), 96, 1, 0.3, 0); }
      if (col.fig === 'oompah') { const b = steps / 3; E('tuba', 0, at(pc, 29), b * 0.8, 0.45, 0); E('cello_pizz', b, at(tone(1), 48), 2, 0.4, 0); E('cello_pizz', b, at(tone(2), 52), 2, 0.35, 0); E('cello_pizz', 2 * b, at(tone(1), 48), 2, 0.38, 0); E('cello_pizz', 2 * b, at(tone(2), 52), 2, 0.33, 0); }
      if (col.fig === 'motif' && !sec.mel && j % 2 === 0) { E(col.ins, 0, at(pc, 40), steps, 0.32, 0); E(col.ins, 0, at(tone(1), 52), steps, 0.22, 0); }
    }

    // ---------- melody (exploration voice on 0, combat doubling on 2, trumpets on 3)
    const M = sec.mel;
    if (M) {
      const ph = mel(M), jj = j - (M.from ?? 0);
      const play = (ins: string[], oct: number, v: number, s: number, delay = 0) => {
        const idx = jj - delay; if (idx < 0) return;
        let notes: Note[] = regrid(ph[idx % ph.length], steps);
        if (M.twist) notes = notes.map((x, q) => q % 3 === 2 ? [x[0], x[1] - 1, x[2]] as Note : x);
        const shift = k > 6 ? k - 12 : k;
        // the line is shaped like a sung phrase: higher notes louder, long notes leaned on, the last note of a two-bar phrase let go;
        // notes that touch are slurred (no new attack, a short slide), long notes swell and fall
        const mean = notes.reduce((a, x) => a + x[1], 0) / Math.max(1, notes.length), phraseEnd = idx % 2 === 1;
        notes.forEach((x, q) => {
          const nx = notes[q + 1], pv = notes[q - 1], tied = !!nx && nx[0] <= x[0] + x[2] + 0.5, from = !!pv && pv[0] + pv[2] + 0.5 >= x[0];
          const lastN = !nx, long = x[2] * st >= 0.7;
          const vel = v * (1 + Math.max(-0.12, Math.min(0.15, (x[1] - mean) / 12 * 0.2))) * (x[2] >= 6 ? 1.04 : 0.95) * (lastN && phraseEnd ? 0.88 : 1);
          for (const i of ins) {
            const leg = LEG.has(i), tr = shift + oct + (LOWER.has(i) ? -12 : 0);
            E(i, x[0], x[1] + tr, leg && tied ? x[2] + 0.25 : Math.max(1, x[2] - 0.3), vel, s, undefined, leg ? { sh: long ? (lastN && phraseEnd ? 3 : 1) : 0, lg: from ? pv[1] + tr : undefined } : undefined);
          }
        });
      };
      if (M.amb) play(M.amb, M.oct ?? -12, 0.55, 0);
      if (M.canon) play(M.canon.ins, M.canon.oct, 0.45, 1, M.canon.delay);
      if (M.cmb) play(M.cmb, M.oct ?? -12, 0.85, 2);
      if (S.peak?.includes('tpt')) play(['tpt'], (M.oct ?? -12) + 12 > 0 ? 0 : (M.oct ?? -12) + 12, 0.7, 3);
    }

    // ---------- 1 tension: ostinato, pulse, timpani, clock
    if (S.ost) {
      const rf = riffOf(S.ost.riff);
      for (let s = 0; s < steps; s++) {
        const c = rf[s]; if (c === '-' || (thin && c === 'm')) continue;
        for (const ins of S.ost.ins) {
          const lo = ins === 'bass_spic' ? 28 : ins === 'cello_spic' ? 40 : ins === 'vla_spic' ? 52 : ins === 'cello_pizz' ? 36 : 64;
          let m = at(pc, lo);
          if (S.ost.arp) m = at(tone([0, 1, 2, 1][s % 4]), lo) + (s % 8 >= 4 ? 12 : 0);
          if (S.ost.bite && c === 'x' && s >= steps - 4 && C.root === 0) m += 1;
          E(ins, s, m, c === 'x' ? 2 : 1, (c === 'x' ? 0.85 : 0.42) * (s % spb === 0 ? 1.06 : s % 2 === 0 ? 0.96 : 0.88), 1);
        }
      }
    }
    if (S.pulse) { const tones = [0, C.tones[1], 7, 12], sh = [[0, 1, 2, 3], [0, 2, 1, 3], [3, 2, 1, 0]][Math.floor(r() * 3)]; for (let s = 0, q = 0; s < steps; s += 2, q++) E('pulse', s, at(pc, 52) + tones[sh[q % 4]], 1.5, 0.5, 1); }
    if (S.clock) for (let s = 0; s < steps; s += spb / 2 * 1) E('tick', s, s % spb ? 88 : 95, 1, s % spb ? 0.18 : 0.3, 1);
    if (!prevSame) E('timp', 0, at(pc, 40), 4, 0.6, 1);
    if (last && sec.rise) E('timp_roll', 0, si % 2, steps, 0.6, 1);

    // ---------- 2 combat: drums, bass, brass
    if (kit && !thin) {
      for (const [name, pat0] of Object.entries(kit)) {
        const pat = fit(pat0, steps);
        for (let s = 0; s < steps; s++) {
          const c = pat[s]; if (c === '-') continue; const v = VEL[c] ?? 0.5;
          if (name === 'tick') E('tick', s, 100, 1, v * 0.6, 2);
          else if (name === 'hat') E('tick', s, 116, 1, v * 0.35, 2);
          else if (name === 'timp') E('timp', s, at((4 + k) % 12, 40), 4, v * 0.9, 2);
          else E('perc', s, name as any, 4, v * (name === 'ghost' || name === 'snareg' ? 0.8 : 1), 2);
          if (name === 'taiko' && c === 'X' && s === 0) E('sub', s, at((4 + k) % 12, 28), 3, 0.55, 2);
        }
      }
      if (last && !sec.thin) for (let s = steps - 4; s < steps; s++) E('perc', s, (S.kit === 'march' ? 'snare' : 'tenor') as any, 2, 0.45 + (s - steps + 4) * 0.15, 2);
    }
    if (S.cbass) {
      const rf = riffOf(S.ost?.riff ?? 0);
      for (let s = 0; s < steps; s++) {
        const c = rf[s]; if (c === '-') continue;
        if (S.cbass === 'dbass' || S.cbass === 'both') E('dbass', s, at(pc, 40), c === 'x' ? 1.8 : 0.9, c === 'x' ? 0.9 : 0.55, 2);
        if (S.cbass === 'gtr' || S.cbass === 'both') E('gtr', s, at(pc, 40), c === 'x' ? 1.8 : 0.8, c === 'x' ? 0.8 : 0.5, 2, c === 'x' ? 0 : 9);
        if (S.cbass === 'tuba' && c === 'x') E('tuba', s, at(pc, 29), 1.6, 0.7, 2);
      }
    }
    if (S.brass === 'stabs' || S.brass === 'both') {
      const op = fit(OPEN[(si + cyc) % OPEN.length], steps);
      for (let s = 0; s < steps; s++) if (op[s] === 'x') { E('tbn', s, at(pc, 45), 2.5, 0.75, 2); E('tbn', s, at(tone(2), 50), 2.5, 0.6, 2); E('tuba', s, at(pc, 29), 2.5, 0.7, 2); E('horn', s, at(tone(1), 55), 2.5, 0.5, 2); }
    }
    if ((S.brass === 'swell' || S.brass === 'both') && !prevSame && j % 2 === 0) {
      const len = Math.min(run, 2) * steps - 1; E('horn', 0, at(pc, 52), len, 0.55, 2, undefined, swell); E('horn', 0, at(tone(1), 55), len, 0.5, 2, undefined, swell); E('horn', 0, at(tone(2), 59), len, 0.45, 2, undefined, swell); E('tbn', 0, at(pc, 40), len, 0.5, 2, undefined, swell);
    }
    if (first) { E('perc', 0, 'crash' as any, 8, 0.7, 2); E('sub', 0, at((4 + k) % 12, 28), 8, 0.7, 2); }
    if (last && sec.rise) E('perc', 0, 'crash' as any, -steps, 0.55, 2);   // a reversed crash swelling into the next section

    // ---------- 3 peak: trumpets (above), choir, tremolo, tenor drums, braams, risers
    const P = S.peak ?? [];
    if (!prevSame) {
      const len = run * steps - 0.5;
      if (P.includes('choir')) { E('choir', 0, at(tone(0), 57), len, 0.6, 3, 0, swell); E('choir', 0, at(tone(1), 60), len, 0.55, 3, 0, swell); E('choir', 0, at(tone(2), 64), len, 0.5, 3, 0, swell); }
      if (P.includes('trem')) { E('vln_trem', 0, at(tone(1), 76), len, 0.4, 3, undefined, swell); E('vln_trem', 0, at(tone(2), 79), len, 0.36, 3, undefined, swell); }
    }
    if (P.includes('tenor') && !thin) for (let s = steps - spb; s < steps; s++) E('perc', s, (s % 2 ? 'tenor2' : 'tenor') as any, 2, 0.5 + 0.1 * (s % 2 ? 0 : 1), 3);
    if (P.includes('braam') && first) E('braam', 0, at(pc, 40), steps * 1.5, 0.7, 3);
    if (last && sec.rise) E('riser', 0, 0, steps, 0.6, 3);
    return { dur: barDur, ev };
  };
  // cues build once and then hold their level (a cue that fell back to silence at its loop point sounded like a restart)
  const hold = S.id.startsWith('cue');
  const auto = S.auto ? (n: number) => S.auto![Math.min(S.auto!.length - 1, hold ? n : n % loop)] : undefined;
  return { id: S.id, title: S.title, loop, intro, bar, auto };
}

// ======================================================================================== the pieces
const A = WEBA(), B = ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'V', 'V'], K = ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'V', 'V'];
function WEBA() { return ['i', 'i', 'bVI', 'bVII', 'i', 'i', 'bIII', 'bVII']; }
const MEN = ['i', 'i', 'bVI', 'bVII', 'i', 'i', 'bII', 'V'];      // the website's A section made menacing (Neapolitan, then the major dominant)

export const SPECS: Spec[] = [
  // ---------------------------------------------------------------- title / main menu
  { id: 'title', title: 'JUNO (main title)', bpm: 78, mode: 'aeolian', pad: ['strings', 'choir'],
    ost: { ins: ['cello_spic', 'bass_spic'], riff: 0 }, kit: 'taiko', cbass: 'dbass', brass: 'both', peak: ['tpt', 'choir', 'tenor', 'braam'],
    form: [
      { prog: ['i', 'i', 'bVI', 'bVII'], mel: { ph: 'core', how: 'aug', amb: ['horn'] } },
      { prog: ['i', 'i', 'bII', 'V'], mel: { ph: 'core', how: 'aug', amb: ['horn'], cmb: ['tbn'] }, rise: true },
      { prog: MEN, mel: { ph: 'hook', amb: ['horn', 'vln_sus'], cmb: ['horn', 'tbn'] }, rise: true },
    ], auto: [0, 0, 0.5, 0.8, 1.2, 1.4, 1.7, 1.9, 2.6, 3, 3, 3, 3, 3, 3, 2.2] },

  // ---------------------------------------------------------------- region 1: Storm Night (E minor home key, the website's rock in the combat)
  { id: 'l1-1', title: '1-1 Low Tide (the ferry in the storm, 6/8 swell)', bpm: 66, steps: 12, spb: 6, key: 0, pad: ['strings', 'low'], wind: true,
    colour: { ins: 'harp', fig: 'rain' }, ost: { ins: ['cello_spic', 'vla_spic'], riff: 'x-mx-mx-mx-m' }, kit: 'sea', cbass: 'gtr', brass: 'swell', peak: ['tpt', 'trem', 'tenor', 'braam'],
    form: [
      { prog: ['i', 'i', 'bVI', 'bVII', 'i', 'i', 'bVI', 'V'], thin: true },
      { prog: ['i', 'i', 'bVI', 'bVII', 'i', 'i', 'bVI', 'V'], mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } },
      { prog: B, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true },
      { prog: ['i', 'i', 'bVI', 'bVII', 'iv', 'iv', 'V', 'V'], mel: { ph: 'answer', amb: ['horn'], cmb: ['tbn'], from: 0 }, rise: true },
    ] },
  { id: 'l1-2', title: '1-2 Kiln Row (the kiln conveyor, industrial)', bpm: 144, key: 3, mode: 'phrygian', pad: ['low', 'drone'],
    colour: { ins: 'tick', fig: 'anvil' }, ost: { ins: ['cello_spic', 'bass_spic'], riff: 2, bite: true }, pulse: true, kit: 'industrial', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'braam', 'tenor'],
    form: [
      { prog: A, thin: true }, { prog: A, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } },
      { prog: B, mel: { ph: 'high', amb: ['vln_sus'], oct: -12 }, rise: true }, { prog: K, mel: { ph: 'answer', amb: ['horn'], cmb: ['tbn'] }, rise: true },
    ] },
  { id: 'l1-3', title: '1-3 Twelve Chimneys (the climb, rising keys)', bpm: 160, key: 0, pad: ['strings'],
    ost: { ins: ['vln_spic', 'cello_spic'], riff: 1 }, kit: 'hybrid', cbass: 'both', brass: 'both', peak: ['tpt', 'choir', 'tenor', 'braam'],
    form: [
      { prog: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'bVI', 'V'], thin: true },
      { prog: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'bVI', 'V'], mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } },
      { prog: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'bVI', 'V'], key: 2, mel: { ph: 'hook', amb: ['vln_sus'], cmb: ['horn', 'tbn'] }, rise: true },
      { prog: ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'V', 'V'], key: 3, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true },
    ] },

  // ---------------------------------------------------------------- region 2: Last Orders (the night market; pizzicato, glockenspiel, a showman)
  { id: 'l2-1', title: '2-1 Canal Chase (the barge under six bridges)', bpm: 168, key: 5, pad: ['low'],
    ost: { ins: ['vln_spic', 'vla_spic'], riff: 'xmxmxmxmxmxmxmxm' }, pulse: true, kit: 'chase', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'tenor', 'choir'],
    form: [
      { prog: ['i', 'i', 'bVI', 'bVI', 'bVII', 'bVII', 'V', 'V'], mel: { ph: 'core', amb: ['horn'] } },
      { prog: A, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } },
      { prog: K, mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'] }, rise: true },
      { prog: A, mel: { ph: 'hook', how: 'dim', amb: ['vln_sus'], cmb: ['horn'] }, rise: true },
    ] },
  { id: 'l2-2', title: '2-2 Rooftop Rival (Sefa copies you: canon and inversion)', bpm: 150, key: 7, pad: ['strings'],
    ost: { ins: ['vla_spic'], riff: 3 }, pulse: true, kit: 'hybrid', cbass: 'gtr', brass: 'stabs', peak: ['tpt', 'tenor', 'braam'],
    form: [
      { prog: A, mel: { ph: 'hook', amb: ['vln_sus'], canon: { ins: ['horn'], oct: -24, delay: 1 } } },
      { prog: A, mel: { ph: 'hook', how: 'inv', amb: ['horn'], cmb: ['tbn'], canon: { ins: ['vln_sus'], oct: 0, delay: 1 } } },
      { prog: B, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true },
      { prog: MEN, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] }, rise: true },
    ] },
  { id: 'l2-3', title: '2-3 Last Orders (the tea barge, a twisted waltz)', bpm: 168, steps: 12, spb: 4, key: -4, mode: 'harmonic', pad: ['organ'],
    colour: { ins: 'glock', fig: 'oompah' }, ost: { ins: ['cello_spic'], riff: 'x---m---m---' }, kit: 'waltz', cbass: 'tuba', brass: 'stabs', peak: ['tpt', 'choir', 'tenor'],
    form: [
      { prog: ['i', 'i', 'iv', 'iv', 'V', 'V', 'i', 'i'], mel: { ph: 'hook', amb: ['glock', 'cello_pizz'], oct: 0, twist: true } },
      { prog: ['i', 'i', 'iv', 'iv', 'bII', 'bII', 'V', 'V'], mel: { ph: 'hook', amb: ['glock'], cmb: ['horn'], oct: 0, twist: true } },
      { prog: ['bVI', 'bVI', 'V', 'V', 'iv', 'iv', 'V', 'V'], mel: { ph: 'answer', amb: ['piano'], cmb: ['tbn'], oct: 0, twist: true }, rise: true },
      { prog: ['i', 'i', 'iv', 'iv', 'V', 'V', 'i', 'V'], mel: { ph: 'hook', how: 'inv', amb: ['glock'], cmb: ['horn'], oct: 0 }, rise: true },
    ] },

  // ---------------------------------------------------------------- region 3: The Grey (mist, mangroves, the Hush; dorian and phrygian)
  { id: 'l3-1', title: '3-1 The Heronry (mist, the tide coming in)', bpm: 92, key: -2, mode: 'dorian', pad: ['trem', 'choir'],
    colour: { ins: 'harp', fig: 'arp' }, ost: { ins: ['cello_pizz'], riff: OPEN[0] }, kit: 'hand', cbass: 'dbass', brass: 'swell', peak: ['choir', 'trem', 'tpt'],
    form: [
      { prog: ['i', 'i', 'IV', 'IV', 'i', 'i', 'bVII', 'bVII'], mel: { ph: 'core', how: 'aug', amb: ['horn'] } },
      { prog: ['i', 'i', 'IV', 'IV', 'bVI', 'bVII', 'i', 'i'], mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true },
    ] },
  { id: 'l3-2', title: '3-2 Terrace Steps (the landslide, 7/8)', bpm: 120, steps: 14, spb: 4, key: -3, pad: ['strings'],
    colour: { ins: 'piano', fig: 'arp' }, ost: { ins: ['vla_spic', 'cello_spic'], riff: 'x-mx-mx-mx-x-m' }, kit: 'odd7', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'tenor', 'braam'],
    form: [
      { prog: A, thin: true }, { prog: A, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } },
      { prog: K, mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'] }, rise: true }, { prog: B, mel: { ph: 'high', amb: ['vln_sus'], oct: -12 }, rise: true },
    ] },
  { id: 'l3-3', title: '3-3 Hush Bloom (the giant fraying flower, phrygian)', bpm: 70, key: 0, mode: 'phrygian', pad: ['choir', 'organ', 'drone'],
    colour: { ins: 'glock', fig: 'bell' }, ost: { ins: ['cello_spic', 'bass_spic'], riff: OPEN[1], bite: true }, kit: 'taiko', cbass: 'dbass', brass: 'swell', peak: ['choir', 'braam', 'tpt', 'tenor'],
    form: [
      { prog: ['i', 'bII', 'i', 'bII', 'iv', 'bII', 'i', 'i'], mel: { ph: 'core', amb: ['horn'] } },
      { prog: ['i', 'bII', 'bVII', 'bVI', 'iv', 'bII', 'V', 'V'], mel: { ph: 'hook', how: 'inv', amb: ['vln_sus'], cmb: ['horn', 'tbn'] }, rise: true },
    ] },

  // ---------------------------------------------------------------- region 4: Hold the Tide (water, pressure, machines, a museum)
  { id: 'l4-1', title: '4-1 Pump Halls (the water rising, the key rising)', bpm: 138, key: -2, pad: ['low'],
    ost: { ins: ['cello_spic', 'bass_spic'], riff: 0 }, pulse: true, kit: 'hybrid', cbass: 'dbass', brass: 'both', peak: ['tpt', 'tenor', 'braam', 'choir'],
    form: [
      { prog: ['i', 'i', 'bVI', 'bVII'], mel: { ph: 'core', amb: ['horn'] } },
      { prog: ['i', 'i', 'bVI', 'bVII'], key: 1, mel: { ph: 'core', amb: ['horn'], cmb: ['tbn'] } },
      { prog: ['i', 'i', 'bVI', 'V'], key: 2, mel: { ph: 'core', amb: ['vln_sus'], cmb: ['horn', 'tbn'] } },
      { prog: ['i', 'i', 'bVI', 'V'], key: 3, mel: { ph: 'core', amb: ['vln_sus'], cmb: ['horn', 'tbn'] }, rise: true },
      { prog: MEN, key: 0, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] }, rise: true },
    ] },
  { id: 'l4-2', title: '4-2 The Barrier (hacking the Tidelock, electronic)', bpm: 128, key: 3, pad: ['low', 'drone'],
    ost: { ins: ['vla_spic'], riff: 3 }, pulse: true, kit: 'breaks', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'braam', 'tenor'],
    form: [
      { prog: A, mel: { ph: 'hook', amb: ['lead'], oct: 0 } }, { prog: B, mel: { ph: 'high', amb: ['lead'], cmb: ['horn'], oct: -12 }, rise: true },
      { prog: A, mel: { ph: 'hook', amb: ['lead', 'vln_sus'], cmb: ['horn', 'tbn'], oct: 0 } }, { prog: K, mel: { ph: 'answer', amb: ['lead'], cmb: ['tbn'], oct: 0 }, rise: true },
    ] },
  { id: 'l4-3', title: '4-3 Exhibit A (the drowned museum, stealth)', bpm: 84, key: 1, mode: 'harmonic', pad: ['low'],
    colour: { ins: 'glock', fig: 'bell' }, ost: { ins: ['cello_pizz'], riff: OPEN[2] }, clock: true, kit: 'sparse', cbass: 'dbass', brass: 'swell', peak: ['trem', 'choir', 'tpt'],
    form: [
      { prog: ['i', 'i', 'iv', 'V', 'i', 'i', 'bVI', 'V'], mel: { ph: 'hook', amb: ['piano'], oct: -12 } },
      { prog: ['bVI', 'bVI', 'iv', 'iv', 'bII', 'bII', 'V', 'V'], mel: { ph: 'answer', amb: ['piano'], cmb: ['horn'], oct: -12 }, rise: true },
    ] },

  // ---------------------------------------------------------------- region 5: Signal (the bowl, the saltflats, the ridge; speed and air)
  { id: 'l5-1', title: '5-1 The Bowl (the skatepark chase, closest to the website)', bpm: 174, key: 0, pad: ['low'],
    ost: { ins: ['vln_spic'], riff: 1 }, pulse: true, kit: 'breaks', cbass: 'both', brass: 'stabs', peak: ['tpt', 'tenor', 'braam'],
    form: [
      { prog: A, mel: { ph: 'hook', amb: ['lead'], oct: 0 } }, { prog: A, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } },
      { prog: B, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true }, { prog: K, mel: { ph: 'answer', amb: ['lead'], cmb: ['tbn'], oct: 0 }, rise: true },
    ] },
  { id: 'l5-2', title: '5-2 The Wreck (the saltflats, the wind lanes)', bpm: 100, key: 7, mode: 'dorian', pad: ['strings', 'choir'], wind: true,
    colour: { ins: 'harp', fig: 'arp' }, ost: { ins: ['vla_spic'], riff: OPEN[0] }, kit: 'taiko', cbass: 'dbass', brass: 'swell', peak: ['tpt', 'choir', 'trem'],
    form: [
      { prog: ['i', 'i', 'IV', 'IV', 'bVII', 'bVII', 'i', 'i'], mel: { ph: 'core', how: 'aug', amb: ['horn'] } },
      { prog: ['bVI', 'bVII', 'i', 'i', 'IV', 'IV', 'V', 'V'], mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true },
    ] },
  { id: 'l5-3', title: '5-3 Signal (the long flight up the ridge)', bpm: 150, key: -2, pad: ['strings'],
    ost: { ins: ['vln_spic', 'vla_spic'], riff: 'xmxmxmxmxmxmxmxm' }, pulse: true, kit: 'hybrid', cbass: 'both', brass: 'both', peak: ['tpt', 'choir', 'tenor', 'braam'],
    form: [
      { prog: ['i', 'bVI', 'bIII', 'bVII', 'i', 'bVI', 'bIII', 'bVII'], mel: { ph: 'high', how: 'aug', amb: ['vln_sus'], oct: 0 } },
      { prog: A, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] }, rise: true },
      { prog: ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'V', 'V'], key: 2, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: 0 }, rise: true },
    ] },

  // ---------------------------------------------------------------- region 6: The Kept Universe (giant scale, the archive, the end)
  { id: 'l6-1', title: '6-1 Still Water (LANDMARK wades the bay)', bpm: 66, key: -4, pad: ['strings', 'low', 'drone'],
    ost: { ins: ['bass_spic', 'cello_spic'], riff: OPEN[1] }, kit: 'giant', cbass: 'dbass', brass: 'swell', peak: ['choir', 'tpt', 'braam'],
    form: [
      { prog: ['i', 'i', 'bVI', 'bVI', 'bVII', 'bVII', 'i', 'i'], mel: { ph: 'core', how: 'aug', amb: ['horn'], cmb: ['tbn', 'tuba'], oct: -12 } },
      { prog: ['bVI', 'bVI', 'bIII', 'bIII', 'iv', 'iv', 'V', 'V'], mel: { ph: 'hook', amb: ['horn'], cmb: ['tbn'], oct: -12 }, rise: true },
    ] },
  { id: 'l6-2', title: '6-2 The Archive (halls of kept worlds, minor-third keys)', bpm: 110, key: 5, pad: ['organ'],
    colour: { ins: 'harp', fig: 'arp' }, ost: { ins: ['vla_spic'], riff: 2 }, kit: 'hybrid', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'choir', 'tenor'],
    form: [
      { prog: ['i', 'i', 'bVI', 'bVII'], mel: { ph: 'core', amb: ['glock', 'horn'], oct: -12 } },
      { prog: ['i', 'i', 'bVI', 'bVII'], key: 3, mel: { ph: 'core', how: 'inv', amb: ['vln_sus'], cmb: ['horn'], oct: -12 } },
      { prog: ['i', 'i', 'bVI', 'bVII'], key: 6, mel: { ph: 'core', how: 'retro', amb: ['horn'], cmb: ['tbn'], oct: -12 } },
      { prog: ['i', 'i', 'bVI', 'V'], key: 9, mel: { ph: 'core', how: 'aug', amb: ['vln_sus'], cmb: ['horn', 'tbn'], oct: -12 }, rise: true },
    ] },
  { id: 'l6-3', title: '6-3 Unravel the Still (everything at once)', bpm: 140, key: 0, pad: ['strings', 'choir'],
    ost: { ins: ['cello_spic', 'bass_spic', 'vln_spic'], riff: 0 }, pulse: true, kit: 'epic', cbass: 'both', brass: 'both', peak: ['tpt', 'choir', 'tenor', 'braam', 'trem'],
    form: [
      { prog: MEN, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } }, { prog: K, mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'] }, rise: true },
      { prog: B, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true }, { prog: A, mel: { ph: 'hook', amb: ['vln_sus', 'horn'], cmb: ['horn', 'tbn'] }, rise: true },
    ] },

  // ---------------------------------------------------------------- region bosses
  { id: 'boss-corr', title: 'Boss: Varnish Knight Corr (a lacquer knight, martial)', bpm: 152, key: 0, mode: 'phrygian', pad: ['low'],
    ost: { ins: ['cello_spic', 'bass_spic'], riff: 2, bite: true }, kit: 'march', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'tenor', 'braam'],
    form: [{ prog: K, mel: { ph: 'hook', amb: ['tbn'], cmb: ['horn', 'tbn'] } }, { prog: MEN, mel: { ph: 'answer', amb: ['horn'], cmb: ['tbn'] }, rise: true },
      { prog: B, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true }, { prog: MEN, mel: { ph: 'hook', how: 'inv', amb: ['horn'], cmb: ['horn', 'tbn'] }, rise: true }] },
  { id: 'boss-drink', title: 'Boss: DR. DRINK (the showman, a twisted waltz)', bpm: 176, steps: 12, spb: 4, key: -4, mode: 'harmonic', pad: ['organ'],
    colour: { ins: 'glock', fig: 'oompah' }, ost: { ins: ['cello_spic', 'vla_spic'], riff: 'x-m-x-m-x-m-' }, kit: 'waltz', cbass: 'tuba', brass: 'stabs', peak: ['tpt', 'choir', 'tenor', 'braam'],
    form: [
      { prog: ['i', 'i', 'bII', 'bII', 'V', 'V', 'i', 'i'], mel: { ph: 'hook', amb: ['glock', 'piano'], cmb: ['horn'], oct: 0, twist: true } },
      { prog: ['iv', 'iv', 'i', 'i', 'bII', 'bII', 'V', 'V'], mel: { ph: 'hook', how: 'inv', amb: ['glock'], cmb: ['tbn'], oct: 0, twist: true }, rise: true },
      { prog: ['bVI', 'bVI', 'bII', 'bII', 'iv', 'iv', 'V', 'V'], mel: { ph: 'answer', amb: ['piano'], cmb: ['horn'], oct: 0, twist: true } },
      { prog: ['i', 'i', 'bII', 'bII', 'V', 'V', 'i', 'V'], mel: { ph: 'hook', amb: ['glock', 'piano'], cmb: ['horn', 'tbn'], oct: 0 }, rise: true },
    ] },
  { id: 'boss-bloom', title: 'Boss: Hush Bloom (roots, swarm, heart)', bpm: 76, key: 0, mode: 'phrygian', pad: ['organ', 'choir'],
    ost: { ins: ['cello_spic', 'bass_spic'], riff: OPEN[0], bite: true }, kit: 'taiko', cbass: 'dbass', brass: 'swell', peak: ['choir', 'braam', 'trem', 'tpt'],
    form: [{ prog: ['i', 'bII', 'i', 'bII', 'bVII', 'bII', 'V', 'V'], mel: { ph: 'core', how: 'aug', amb: ['horn'], cmb: ['tbn'] } }, { prog: ['i', 'bII', 'iv', 'bII', 'i', 'bII', 'V', 'V'], mel: { ph: 'hook', how: 'inv', amb: ['vln_sus'], cmb: ['horn', 'tbn'] }, rise: true }] },
  { id: 'boss-sable', title: 'Boss: Curator Sable (the museum, baroque menace)', bpm: 132, key: 1, mode: 'harmonic', pad: ['organ'],
    colour: { ins: 'piano', fig: 'arp' }, ost: { ins: ['vln_spic', 'cello_spic'], riff: 'xmmmxmmmxmmmxmmm', arp: true }, kit: 'hybrid', cbass: 'dbass', brass: 'stabs', peak: ['tpt', 'choir', 'tenor'],
    form: [{ prog: ['i', 'iv', 'V', 'i', 'bVI', 'bII', 'V', 'V'], mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } }, { prog: ['i', 'iv', 'bVII', 'bIII', 'bVI', 'iv', 'V', 'V'], mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['tbn'] }, rise: true },
      { prog: ['bVI', 'bVI', 'iv', 'iv', 'bII', 'bII', 'V', 'V'], mel: { ph: 'hook', how: 'retro', amb: ['horn'], cmb: ['tbn'] }, rise: true }, { prog: ['i', 'iv', 'V', 'i', 'bVI', 'bII', 'V', 'V'], mel: { ph: 'hook', amb: ['vln_sus', 'horn'], cmb: ['horn', 'tbn'] }, rise: true }] },
  { id: 'boss-lance', title: 'Boss: Flagship Lance (the sky battle)', bpm: 160, key: -2, pad: ['strings'],
    ost: { ins: ['vln_spic', 'cello_spic'], riff: 1 }, pulse: true, kit: 'chase', cbass: 'both', brass: 'both', peak: ['tpt', 'choir', 'braam', 'tenor'],
    form: [{ prog: A, mel: { ph: 'high', how: 'aug', amb: ['vln_sus'], cmb: ['horn'], oct: 0 } }, { prog: MEN, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] }, rise: true },
      { prog: K, key: 2, mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'] }, rise: true }, { prog: MEN, mel: { ph: 'hook', how: 'dim', amb: ['vln_sus'], cmb: ['horn', 'tbn'] }, rise: true }] },
  { id: 'boss-sevh', title: 'Final boss: Prime Conservator Ilo Sevh (stillness)', bpm: 100, key: 0, pad: ['organ', 'choir', 'drone'],
    ost: { ins: ['cello_spic', 'bass_spic'], riff: 0, bite: true }, kit: 'giant', cbass: 'both', brass: 'both', peak: ['tpt', 'choir', 'tenor', 'braam', 'trem'],
    form: [{ prog: MEN, mel: { ph: 'hook', amb: ['horn'], cmb: ['horn', 'tbn'] } }, { prog: ['bVI', 'bII', 'i', 'i', 'bVI', 'bII', 'V', 'V'], mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['tbn'] }, rise: true }, { prog: K, mel: { ph: 'high', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true }] },
  { id: 'boss-every1', title: 'Final phase: EVERY1 (the 25th thread, the theme in the light)', bpm: 84, key: 0, mode: 'dorian', pad: ['strings', 'choir'],
    colour: { ins: 'harp', fig: 'arp' }, ost: { ins: ['cello_spic'], riff: OPEN[1] }, kit: 'giant', cbass: 'dbass', brass: 'swell', peak: ['tpt', 'choir', 'trem', 'braam'],
    form: [{ prog: ['i', 'IV', 'bVII', 'bIII', 'bVI', 'IV', 'V', 'V'], mel: { ph: 'hook', amb: ['horn', 'vln_sus'], cmb: ['horn', 'tbn'] } }, { prog: ['bVI', 'bVII', 'I', 'I', 'bVI', 'bVII', 'I', 'I'], mel: { ph: 'answer', amb: ['vln_sus'], cmb: ['horn'], oct: -12 }, rise: true }],
    auto: [2, 2, 2.5, 2.5, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2.5] },

  // ---------------------------------------------------------------- cutscene cues (loop until the scene ends; they build by themselves)
  { id: 'cue-dread', title: 'Cue: dread', bpm: 60, key: 0, mode: 'phrygian', pad: ['trem', 'drone'], ost: { ins: ['bass_spic'], riff: 'x-------x-------' }, kit: 'heart', brass: 'swell', peak: ['braam', 'choir'],
    form: [{ prog: ['i', 'i', 'bII', 'i', 'iv', 'bII', 'i', 'i'], mel: { ph: 'core', how: 'aug', amb: ['horn'], oct: -24 } }], auto: [0, 0, 0.5, 0.8, 1, 1.4, 1.8, 2.2] },
  { id: 'cue-revelation', title: 'Cue: revelation', bpm: 72, key: 0, pad: ['strings', 'choir'], colour: { ins: 'harp', fig: 'arp' }, ost: { ins: ['vla_spic'], riff: OPEN[0] }, kit: 'sparse', brass: 'swell', peak: ['tpt', 'choir', 'trem'],
    form: [{ prog: ['i', 'bVI', 'bIII', 'bVII', 'iv', 'bVI', 'V', 'V'], mel: { ph: 'high', amb: ['vln_sus'], oct: 0 }, rise: true }], auto: [0, 0.4, 0.8, 1.2, 1.8, 2.2, 2.7, 3] },
  { id: 'cue-grief', title: 'Cue: grief', bpm: 58, key: 0, pad: ['strings'], colour: { ins: 'piano', fig: 'motif' },
    form: [{ prog: ['i', 'bVI', 'iv', 'V', 'i', 'bVI', 'bVII', 'i'], mel: { ph: 'hook', amb: ['piano'], oct: -12 } }, { prog: ['bVI', 'bVI', 'iv', 'iv', 'i', 'iv', 'V', 'i'], mel: { ph: 'answer', amb: ['vln_sus', 'piano'], oct: -12 } }], auto: [0, 0, 0, 0, 0.3, 0.5, 0.5, 0.3, 0.6, 0.8, 0.8, 0.6, 0.4, 0.3, 0.2, 0] },
  { id: 'cue-resolve', title: 'Cue: resolve', bpm: 88, key: 0, mode: 'dorian', pad: ['strings'], ost: { ins: ['cello_spic', 'bass_spic'], riff: 0 }, kit: 'march', brass: 'swell', peak: ['tpt', 'choir', 'braam'],
    form: [{ prog: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'IV', 'V'], mel: { ph: 'core', how: 'aug', amb: ['horn'], cmb: ['tbn'] } }, { prog: ['i', 'i', 'bVI', 'bVII', 'IV', 'IV', 'V', 'V'], mel: { ph: 'hook', amb: ['horn', 'vln_sus'], cmb: ['horn', 'tbn'] }, rise: true }], auto: [1, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.7, 3, 3, 3, 3, 3, 3] },
];

// ======================================================================================== stingers (one-shot, in seconds)
type SE = [number, string, number | string, number, number, number?];   // [time s, inst, note/id, length s, velocity, p]
const STINGS: Record<string, { len: number; ev: SE[] }> = {
  // transformation: a tremolo swell and a rising riser, then the hit and the first four notes of the leitmotif on horns
  transform: { len: 3.4, ev: [
    [0, 'vln_trem', 71, 1.1, 0.4], [0, 'vln_trem', 76, 1.1, 0.35], [0, 'cello_trem', 40, 1.1, 0.4], [0, 'riser', 0, 1.1, 0.8], [0, 'choir', 64, 1.1, 0.35, 0],
    [1.1, 'perc', 'taiko', 1, 1], [1.1, 'perc', 'bd', 1, 1], [1.1, 'sub', 28, 1.4, 0.9], [1.1, 'perc', 'crash', 2, 0.8], [1.1, 'braam', 40, 1.6, 0.8],
    [1.1, 'horn', 59, 0.2, 0.8], [1.3, 'horn', 64, 0.36, 0.85], [1.66, 'horn', 66, 0.2, 0.85], [1.86, 'horn', 67, 1.3, 0.95],
    [1.1, 'tbn', 47, 0.2, 0.7], [1.3, 'tbn', 52, 0.36, 0.75], [1.66, 'tbn', 54, 0.2, 0.75], [1.86, 'tbn', 55, 1.3, 0.85], [1.86, 'tpt', 79, 1.2, 0.6], [1.86, 'timp', 40, 1, 0.8]] },
  // super: a braam and an impact
  super: { len: 2.6, ev: [[0, 'perc', 'crash', -0.5, 0.6], [0.5, 'braam', 40, 1.8, 0.9], [0.5, 'perc', 'taiko', 1, 1], [0.5, 'perc', 'gong', 2, 0.7], [0.5, 'sub', 28, 1.6, 1], [0.5, 'tbn', 40, 1.6, 0.8], [0.5, 'tuba', 28, 1.6, 0.8], [0.5, 'horn', 52, 1.6, 0.7]] },
  // boss phase change: timpani roll into a Neapolitan (F major over E) brass hit, a gong
  phase: { len: 4.2, ev: [[0, 'timp_roll', 0, 1.6, 0.8], [0, 'riser', 0, 1.6, 0.6], [0, 'perc', 'crash', -1.6, 0.5], [1.6, 'perc', 'gong', 3, 0.8], [1.6, 'perc', 'taiko', 1, 1], [1.6, 'sub', 29, 2, 0.9],
    [1.6, 'tbn', 41, 2.2, 0.85], [1.6, 'tbn', 45, 2.2, 0.75], [1.6, 'tuba', 29, 2.2, 0.85], [1.6, 'horn', 57, 2.2, 0.75], [1.6, 'horn', 60, 2.2, 0.7], [1.6, 'choir', 65, 2.2, 0.6, 0], [1.6, 'choir', 69, 2.2, 0.55, 0]] },
  // victory: the leitmotif resolved onto E major (a Picardy third), trumpets, a timpani roll and a crash
  victory: { len: 6.5, ev: [[0, 'horn', 59, 0.3, 0.8], [0.3, 'horn', 64, 0.6, 0.85], [0.9, 'horn', 66, 0.3, 0.85], [1.2, 'horn', 68, 2.6, 0.95], [0, 'tbn', 40, 1.2, 0.6], [1.2, 'tbn', 52, 3.8, 0.75],
    [1.2, 'tpt', 76, 3.6, 0.6], [1.2, 'tpt', 80, 3.6, 0.55], [1.2, 'vln_sus', 83, 4, 0.5], [1.2, 'cello_sus', 40, 4.4, 0.6], [1.2, 'bass_sus', 28, 4.4, 0.6], [0.4, 'timp_roll', 0, 0.8, 0.6], [1.2, 'timp', 40, 1, 0.9], [1.2, 'perc', 'crash', 3, 0.8], [1.2, 'choir', 64, 4, 0.5, 0], [1.2, 'choir', 68, 4, 0.45, 0], [1.2, 'sub', 28, 2, 0.6]] },
  // defeat: the leitmotif backwards and low, falling into a bare minor chord
  defeat: { len: 7, ev: [[0, 'perc', 'gong2', 4, 0.5], [0, 'cello_sus', 47, 1.2, 0.5], [1.2, 'cello_sus', 50, 1.2, 0.45], [2.4, 'cello_sus', 52, 3.4, 0.45], [0, 'bass_sus', 28, 6, 0.45],
    [2.4, 'vln_sus', 67, 3.6, 0.25], [2.4, 'vln_sus', 71, 3.6, 0.22], [0.6, 'piano', 71, 1.5, 0.4], [1.8, 'piano', 67, 1.5, 0.35], [3, 'piano', 64, 3, 0.35], [2.4, 'horn', 52, 3.4, 0.35], [0, 'drone', 28, 6, 0.4]] },
};
export const STING_NAMES = Object.keys(STINGS);
export function sting(name: string): Piece {
  const s = STINGS[name];
  return { id: 'sting-' + name, title: 'Sting: ' + name, loop: 1, intro: 0, stinger: true,
    bar: () => ({ dur: s.len, ev: s.ev.map(([t, i, m, d, v, p]) => ({ i, t, m: m as any, d, v, s: 0, p })) }) };
}

// ======================================================================================== the end credits: the whole score in one arrangement
const SEG: [string, number, number][] = [['title', 16, -1], ['l1-1', 16, 1.2], ['l2-3', 16, 2], ['l5-2', 16, 1.5], ['boss-sevh', 16, 3], ['cue-grief', 8, -1], ['boss-every1', 16, 3], ['title', 8, 3]];
export const PIECES: Record<string, Piece> = {};
for (const s of SPECS) PIECES[s.id] = arrange(s);
/** the tonic pitch class of each piece, for the credits' link bars */
const TONIC: Record<string, number> = {}; for (const sp of SPECS) TONIC[sp.id] = (4 + (sp.key ?? 0) + 120) % 12;
const CR = (() => {
  const seg = SEG.map(([id, bars, x]) => ({ p: PIECES[id], bars, x, off: id === 'title' && x === 3 ? 8 : 0 })); const total = seg.reduce((a, s) => a + s.bars, 0);
  const find = (n: number) => { let k = n % total; for (let q = 0; q < seg.length; q++) { const s = seg[q]; if (k < s.bars) return { s, k, nx: seg[(q + 1) % seg.length] }; k -= s.bars; } return { s: seg[0], k: 0, nx: seg[1] }; };
  // The medley used to jump from one tempo and key to the next. Now each section slows through its second-to-last bar, and
  // its last bar is a written link: the orchestra holds the dominant of the NEXT key in a crescendo (strings, horns, a
  // timpani roll, a cymbal swelling in), at a tempo halfway between the two, then a breath, then the new downbeat.
  const link = (s: typeof seg[0], nx: typeof seg[0]): Bar => {
    const dur = Math.max(2.4, (s.p.bar(s.off + s.bars - 1).dur + nx.p.bar(nx.off).dur) / 2 * 1.12), dom = (TONIC[nx.p.id] + 7) % 12, d = dur - 0.28, sw = Math.min(2.4, d);
    const N = (i: string, m: number, v: number, t = 0): Ev => ({ i, t: t + 0.01, m, d: d - t, v, s: 0, sh: 2 });
    return { dur, ev: [N('bass_sus', at(dom, 28), 0.4), N('cello_sus', at(dom, 36), 0.45), N('cello_sus', at((dom + 7) % 12, 43), 0.3, 0.03), N('vln_sus', at((dom + 4) % 12, 62), 0.3, 0.02), N('vln_sus', at(dom, 67), 0.3, 0.035),
      N('horn', at(dom, 52), 0.4, 0.05), N('horn', at((dom + 7) % 12, 55), 0.32, 0.06), { i: 'timp_roll', t: Math.max(0, d - 2.2), m: 0, d: Math.min(2.2, d), v: 0.55, s: 0 },
      { i: 'perc', t: d - sw, m: 'crash' as any, d: -sw, v: 0.5, s: 0 }, { i: 'harp', t: 0.02, m: at(dom, 43), d: 2, v: 0.4, s: 0 }, { i: 'harp', t: 0.14, m: at((dom + 7) % 12, 50), d: 2, v: 0.35, s: 0 }, { i: 'harp', t: 0.26, m: at((dom + 4) % 12, 57), d: 2, v: 0.35, s: 0 }] };
  };
  const slow = (b: Bar, f: number): Bar => ({ dur: b.dur * (1 + f / 2), ev: b.ev.map(e => ({ ...e, t: e.t * (1 + f * e.t / (2 * b.dur)), d: e.d * (1 + f * 0.6) })) });
  return { id: 'credits', title: 'End credits (the whole score)', loop: total, intro: 0,
    bar: (n: number) => { const { s, k, nx } = find(n); return k === s.bars - 1 ? link(s, nx) : k === s.bars - 2 ? slow(s.p.bar(k + s.off), 0.14) : s.p.bar(k + s.off); },
    auto: (n: number) => { const { s, k } = find(n); const x = s.x >= 0 ? s.x : s.p.auto!(k); return k === s.bars - 1 ? Math.min(x, 1) : x; } } as Piece;
})();
PIECES.credits = CR;
void remode;
/** which piece each level and boss uses */
export const LEVELS = ['l1-1', 'l1-2', 'l1-3', 'l2-1', 'l2-2', 'l2-3', 'l3-1', 'l3-2', 'l3-3', 'l4-1', 'l4-2', 'l4-3', 'l5-1', 'l5-2', 'l5-3', 'l6-1', 'l6-2', 'l6-3'];
export const BOSS_OF: Record<string, string> = { 'l1-3': 'boss-corr', 'l2-3': 'boss-drink', 'l3-3': 'boss-bloom', 'l4-3': 'boss-sable', 'l5-3': 'boss-lance', 'l6-3': 'boss-sevh' };
