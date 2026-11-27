// Mouth shapes from audio (src/view/visemes.ts), on made-up sounds: silence shuts the mouth, an open vowel drops the jaw
// more than a closed one, a rounded vowel rounds the lips, a bright one spreads them, a hiss parts the lips with no jaw.
//   node --experimental-strip-types tools/viseme_test.ts
import { visemes } from '../src/view/visemes.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, what: string, got: unknown = '') => { if (c) pass++; else fail++; console.log(`${c ? 'ok  ' : 'FAIL'}  ${what}${got !== '' ? '  -> ' + JSON.stringify(got) : ''}`); };
const SR = 24000, N = SR; // one second of each sound, one after another in ONE line (levels are judged against the line)
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
const tone = (fs: [number, number][]) => (i: number) => fs.reduce((a, [f, k]) => a + k * Math.sin(2 * Math.PI * f * i / SR), 0);
let hp = 0, prev = 0;
const parts: ((i: number) => number)[] = [
  () => 0,                                             // 0 silence
  tone([[140, 0.5], [750, 0.6], [1150, 0.3]]),         // 1 "ah": a high first formant
  tone([[140, 0.6], [300, 0.5], [2400, 0.25]]),        // 2 "ee": a low first formant, a high second
  tone([[140, 0.6], [330, 0.5], [800, 0.1]]),          // 3 "oo": everything low
  () => { const x = rnd(); hp = 0.9 * (hp + x - prev); prev = x; return hp * 0.5; }, // 4 "ss": high-passed noise
];
const d = new Float32Array(N * parts.length); for (let p = 0; p < parts.length; p++) for (let i = 0; i < N; i++) d[p * N + i] = parts[p](i);
const v = visemes(d, SR);
const mid = (a: Float32Array, p: number) => { let s = 0; for (let i = p * 60 + 20; i < p * 60 + 40; i++) s += a[i]; return +(s / 20).toFixed(2); };
const jaw = parts.map((_, p) => mid(v.jaw, p)), wide = parts.map((_, p) => mid(v.wide, p)), lip = parts.map((_, p) => mid(v.lip, p));
ok(v.n === 60 * parts.length, 'sixty mouth frames a second', v.n);
ok(jaw[0] < 0.02 && Math.abs(wide[0]) < 0.02 && lip[0] < 0.02, 'silence: the mouth is shut', [jaw[0], wide[0], lip[0]]);
ok(jaw[1] > 0.5 && jaw[1] > jaw[2] + 0.15 && jaw[1] > jaw[3] + 0.15, 'an open vowel drops the jaw further than a closed one', jaw);
ok(wide[2] > 0.3, 'a bright vowel spreads the corners', wide[2]);
ok(wide[3] < -0.3, 'a rounded vowel rounds the lips', wide[3]);
ok(lip[4] > 0.6 && jaw[4] < jaw[1] * 0.5, 'a hiss parts the lips over the teeth with little jaw', [lip[4], jaw[4]]);
ok([...v.jaw, ...v.wide, ...v.lip].every((x) => Number.isFinite(x) && x >= -1 && x <= 1), 'every value is finite and in range');
console.log(`\nviseme test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
