// Checks the score's data: every piece makes bars with valid events, every level piece has its own tempo/metre/key/
// instrument mix, and the leitmotif (the website hook's B-E-F#-G, as intervals +5 +2 +1, or its mode/inversion forms)
// is present in every level, boss and the title. Run: node --experimental-strip-types tools/music/score_test.ts
import { PIECES, SPECS, LEVELS, STING_NAMES, sting } from '../../src/audio/score/pieces.ts';
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const KNOWN = new Set(['cello_sus', 'bass_sus', 'vln_sus', 'cello_trem', 'vln_trem', 'organ', 'horn', 'tbn', 'tuba', 'tpt', 'cello_spic', 'bass_spic', 'vln_spic', 'vla_spic', 'cello_pizz', 'harp', 'piano', 'glock', 'timp', 'timp_roll', 'perc', 'dbass', 'sub', 'braam', 'pulse', 'choir', 'riser', 'gtr', 'drone', 'wind', 'tick', 'lead']);
const motif = (seq: number[]) => { for (let i = 0; i + 3 < seq.length; i++) { const a = seq[i + 1] - seq[i], b = seq[i + 2] - seq[i + 1], c = seq[i + 3] - seq[i + 2]; if ((a === 5 && (b === 2 || b === 1) && (c === 1 || c === 2)) || (a === -5 && (b === -2 || b === -1) && (c === -1 || c === -2))) return true; } return false; };
for (const [id, p] of Object.entries(PIECES)) {
  let secs = 0; const mels: Record<string, number[]> = {};
  for (let n = 0; n < p.loop; n++) {
    const b = p.bar(n); secs += b.dur;
    ok(b.dur > 0.5 && b.dur < 6, `${id} bar ${n} length ${b.dur}`);
    for (const e of b.ev) {
      ok(KNOWN.has(e.i), `${id} unknown instrument ${e.i}`); ok(e.s >= 0 && e.s <= 3, `${id} stem ${e.s}`);
      ok(Number.isFinite(e.t) && e.t >= 0 && e.t <= b.dur + 0.06, `${id} time ${e.t}`); ok(Number.isFinite(e.d) && e.d !== 0, `${id} length ${e.d}`);
      if (e.i !== 'perc') ok(Number.isFinite(e.m), `${id} note ${e.m}`);
      if (['horn', 'vln_sus', 'lead', 'glock', 'piano', 'tbn'].includes(e.i) && e.s === 0 && e.d < b.dur * 0.9) (mels[e.i] ??= []).push(e.m);
    }
  }
  if (id !== 'credits' && !id.startsWith('cue-dread')) ok(Object.values(mels).some(motif) || id.startsWith('cue'), `${id}: leitmotif not found in the exploration melody`);
  console.log(`${id.padEnd(14)} ${p.loop} bars, ${secs.toFixed(1)} s loop`);
}
const sig = new Set(SPECS.filter(s => LEVELS.includes(s.id)).map(s => `${s.bpm}/${s.steps ?? 16}/${s.key ?? 0}/${s.mode ?? 'aeolian'}/${s.kit}`));
ok(sig.size === 18, `18 levels need 18 different tempo/metre/key/mode/kit settings, got ${sig.size}`);
ok(LEVELS.every(l => PIECES[l]), 'every level has a piece');
for (const n of STING_NAMES) ok(sting(n).bar(0).ev.length > 3, `sting ${n}`);
console.log(fail ? `${fail} failures` : 'score_test: all checks pass');
process.exit(fail ? 1 : 0);
