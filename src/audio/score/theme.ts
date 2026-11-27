// JUNO's leitmotif and harmony, taken from the owner's own website music (portfolio hud-music.js: E minor, 156 BPM).
// The hook, its answer and the high line are the website's notes; every JUNO piece is built from them.
// A phrase is a list of bars; a bar is a list of [step, note, length] on a 16-step grid, notes as MIDI (E5 = 76).

export type Note = [number, number, number];
export type Phrase = Note[][];

/** the website's lead hook (8 bars). Bars 1-2 (B E F# G F# | E D B) are the core leitmotif. */
export const HOOK: Phrase = [
  [[0, 71, 2], [2, 76, 4], [6, 78, 2], [8, 79, 6], [14, 78, 2]],
  [[0, 76, 6], [6, 74, 2], [8, 71, 8]],
  [[0, 72, 2], [2, 76, 4], [6, 79, 2], [8, 81, 6], [14, 79, 2]],
  [[0, 78, 6], [6, 81, 2], [8, 83, 8]],
  [[0, 71, 2], [2, 76, 4], [6, 78, 2], [8, 79, 4], [12, 83, 4]],
  [[0, 81, 3], [3, 79, 3], [6, 78, 2], [8, 76, 8]],
  [[0, 74, 2], [2, 79, 4], [6, 83, 2], [8, 86, 8]],
  [[0, 81, 4], [4, 78, 4], [8, 74, 4], [12, 78, 4]],
];
/** the website's answer phrase (4 bars) */
export const ANSWER: Phrase = [
  [[0, 76, 2], [2, 79, 2], [4, 83, 4], [8, 81, 2], [10, 79, 2], [12, 78, 4]],
  [[0, 79, 4], [4, 76, 4], [8, 71, 8]],
  [[0, 83, 6], [6, 81, 2], [8, 79, 4], [12, 74, 4]],
  [[0, 78, 4], [4, 81, 4], [8, 86, 8]],
];
/** the website's high line over the B section (8 bars) */
export const HIGH: Phrase = [
  [[0, 76, 8], [8, 79, 8]], [[0, 78, 8], [8, 81, 8]], [[0, 79, 12], [12, 83, 4]], [[0, 83, 14]],
  [[0, 84, 8], [8, 79, 8]], [[0, 81, 8], [8, 86, 8]], [[0, 87, 14]], [[0, 78, 6], [6, 83, 6]],
];
/** the website's chord roots per 8-bar section, as semitones above E: A = E E C D E E G D, B = C D E E C D B B, K = E E C C A A B B */
export const WEB_PROG = {
  A: ['i', 'i', 'bVI', 'bVII', 'i', 'i', 'bIII', 'bVII'],
  B: ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'V', 'V'],
  K: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'V', 'V'],
};
/** the website's guitar riffs (x = hit, m = palm-muted, - = rest), used as string and synth ostinatos */
export const RIFFS = ['x-mmx-mmx-mmx-x-', 'x-mxm-x-mmx-mxm-', 'xmmmxmmmxmmmx-x-', 'x-mmxmm-x-mmx-xm'];
export const OPEN = ['x-----x-----x-x-', 'x---x---x---x-x-', 'x-----x---x-x---'];

export const MODES: Record<string, number[]> = {
  aeolian: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10], ionian: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11],
};
const ROM: Record<string, number> = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };

export interface Chord { root: number; tones: number[]; name: string }
/** 'i' minor, 'V' major, 'bVI' flat-six major, 'iio' diminished, 'i5' power chord, 'Vs4' sus4; root in semitones above the key */
export function chord(sym: string): Chord {
  const m = /^([b#]?)([ivIV]+)(o|\+|5|s4|s2)?$/.exec(sym);
  if (!m) throw new Error('chord ' + sym);
  const acc = m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0, rn = m[2], maj = rn === rn.toUpperCase(), q = m[3] || '';
  const root = (ROM[rn.toLowerCase()] + acc + 12) % 12;
  const third = q === 's4' ? 5 : q === 's2' ? 2 : maj ? 4 : 3, fifth = q === 'o' ? 6 : q === '+' ? 8 : 7;
  return { root, tones: q === '5' ? [0, 7] : [0, third, fifth], name: sym };
}

/** move a melody note (MIDI, written in E aeolian) into another mode of E: F# becomes F in phrygian, D becomes D# in harmonic */
export function remode(m: number, mode: string): number {
  if (mode === 'aeolian') return m;
  const pc = ((m - 64) % 12 + 12) % 12, deg = MODES.aeolian.indexOf(pc);
  if (deg < 0) return m;
  return m + (MODES[mode][deg] - pc);
}
/** snap a MIDI note to the nearest tone of the mode (tonic E) */
export function snap(m: number, mode: string): number {
  const sc = MODES[mode];
  for (let d = 0; d < 6; d++) for (const s of [m - d, m + d]) if (sc.includes((((s - 64) % 12) + 12) % 12)) return s;
  return m;
}

export type Treat = 'orig' | 'aug' | 'dim' | 'inv' | 'retro' | 'frag' | 'canon';
/**
 * A phrase changed for a piece: augmented (twice as slow, so each bar spans two), diminished (two bars in one), inverted
 * round E, played backwards, or cut to its first three notes (B E F#) as a repeating cell. Returns bars on a 16-step grid.
 */
export function treat(ph: Phrase, how: Treat, mode = 'aeolian'): Phrase {
  const bars = ph.map(b => b.map(n => [n[0], remode(n[1], mode), n[2]] as Note));
  if (how === 'aug') {
    const out: Phrase = [];
    for (const b of bars) { const a: Note[] = [], c: Note[] = []; for (const n of b) { const s = n[0] * 2, l = n[2] * 2; if (s < 16) a.push([s, n[1], Math.min(l, 32 - s)]); else c.push([s - 16, n[1], l]); } out.push(a, c); }
    return out;
  }
  if (how === 'dim') {
    const out: Phrase = [];
    for (let i = 0; i < bars.length; i += 2) out.push([...bars[i].map(n => [n[0] / 2, n[1], n[2] / 2] as Note), ...(bars[i + 1] || []).map(n => [8 + n[0] / 2, n[1], n[2] / 2] as Note)]);
    return out;
  }
  if (how === 'inv') return bars.map(b => b.map(n => [n[0], snap(2 * 76 - n[1], mode), n[2]] as Note));
  if (how === 'retro') {
    const flat: Note[] = []; bars.forEach((b, i) => b.forEach(n => flat.push([i * 16 + n[0], n[1], n[2]])));
    const L = bars.length * 16, out: Phrase = bars.map(() => []);
    for (const n of flat) { const s = L - n[0] - n[2]; out[Math.floor(s / 16)].push([s % 16, n[1], n[2]]); }
    out.forEach(b => b.sort((a, c) => a[0] - c[0])); return out;
  }
  if (how === 'frag') { const cell = bars[0].slice(0, 3); return bars.map((_, i) => i % 2 ? [] : cell.map(n => [n[0], n[1], n[2]] as Note)); }
  return bars;
}
/** fit a 16-step bar onto another grid (12 for 3/4 and 6/8, 14 for 7/8) */
export function regrid(b: Note[], steps: number): Note[] {
  if (steps === 16) return b;
  return b.map(n => [Math.round(n[0] * steps / 16), n[1], Math.max(1, Math.round(n[2] * steps / 16))] as Note);
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
