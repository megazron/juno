// Mouth shapes from the recorded line itself (towards visemes, no phoneme data): 60 times a second the line is split into
// four bands (under 420 Hz, round 740 Hz, round 2.1 kHz, over 4.2 kHz) and the mouth takes three numbers from them.
//   jaw   0..1   how far the jaw drops: loudness, more on an open vowel (energy round 450-1100 Hz, a high first formant:
//                "ah"), less on a closed one ("ee", "oo") and least on a hiss
//   wide  -1..1  the corners: spread on "ee"/"eh" and on hisses (energy round 1.1-3 kHz, little under it), rounded and
//                pushed forward on "oo"/"oh" (nearly everything under 450 Hz)
//   lip   0..1   the lips part over closed teeth with no jaw: "s", "sh", "f" (most of the energy above 3 kHz)
// Silence between words closes the mouth (the old driver only followed loudness: one flapping hinge).
export interface Visemes { n: number; jaw: Float32Array; wide: Float32Array; lip: Float32Array }

export function visemes(d: Float32Array, sampleRate: number, fps = 60): Visemes {
  const w = sampleRate / fps, n = Math.ceil(d.length / w);
  const jaw = new Float32Array(n), wide = new Float32Array(n), lip = new Float32Array(n), rms = new Float32Array(n), open = new Float32Array(n);
  // four bands, each two biquads in series (the one-pole splits of the first version leaked a 300 Hz voice into the 450-1100 band)
  const f1 = [bq('lp', 420, 0.707, sampleRate), bq('lp', 420, 0.707, sampleRate)], f2 = [bq('bp', 740, 1.3, sampleRate), bq('bp', 740, 1.3, sampleRate)];
  const f3 = [bq('bp', 2100, 1.2, sampleRate), bq('bp', 2100, 1.2, sampleRate)], f4 = [bq('hp', 4200, 0.707, sampleRate), bq('hp', 4200, 0.707, sampleRate)];
  for (let i = 0; i < n; i++) {
    let e1 = 0, e2 = 0, e3 = 0, e4 = 0;
    const s0 = Math.floor(i * w), s1 = Math.min(d.length, Math.floor((i + 1) * w));
    for (let k = s0; k < s1; k++) {
      const x = d[k], b1 = f1[1](f1[0](x)), b2 = f2[1](f2[0](x)), b3 = f3[1](f3[0](x)), b4 = f4[1](f4[0](x));
      e1 += b1 * b1; e2 += b2 * b2; e3 += b3 * b3; e4 += b4 * b4;
    }
    const tot = e1 + e2 + e3 + e4 + 1e-12;
    rms[i] = Math.sqrt(tot / Math.max(1, s1 - s0));
    const sib = Math.min(1, Math.max(0, (e4 / tot - 0.3) / 0.35));
    open[i] = Math.min(1, e2 / (e1 + e2 + 1e-12) * 1.6);
    // spread: the second formant is up round 2 kHz and there is little between 500 and 1000 Hz ("ee", "eh");
    // round: next to nothing above 450 Hz at all ("oo", "oh", "m")
    // (the numbers are from five of the game's recorded lines: the middle of `spread` sits near 0.3, a tenth of the
    // voiced frames have less than 2% of their energy above 420 Hz)
    const spread = (e3 / (e2 + e3 + 1e-12) - 0.3) / 0.35, round = Math.max(0, 1 - (e2 + e3) / (0.035 * e1 + 1e-12));
    wide[i] = Math.max(-1, Math.min(1, (spread > 0 ? spread : spread * 0.3) - round)) * (1 - sib) + sib * 0.6;
    lip[i] = sib;
  }
  // loudness against the line's own loud level; under a tenth of it the mouth is shut
  const top = Float32Array.from(rms).sort()[Math.floor(n * 0.92)] || 1e-3;
  for (let i = 0; i < n; i++) {
    const lv = Math.min(1, rms[i] / top), on = Math.min(1, Math.max(0, (lv - 0.08) / 0.2));
    jaw[i] = Math.min(1, Math.pow(lv, 0.8) * (0.35 + 0.95 * open[i]) * (1 - 0.75 * lip[i])) * on;
    wide[i] *= on; lip[i] *= on;
  }
  // a mouth has mass: smooth each track over three frames (the jaw a little more than the lips)
  const sm = (a: Float32Array, k: number) => { let p = a[0] || 0; for (let i = 0; i < n; i++) { p += (a[i] - p) * k; a[i] = p; } p = a[n - 1] || 0; for (let i = n - 1; i >= 0; i--) { p += (a[i] - p) * Math.min(1, k * 1.6); a[i] = p; } };
  sm(jaw, 0.55); sm(wide, 0.4); sm(lip, 0.6);
  return { n, jaw, wide, lip };
}

/** one biquad (the audio cookbook's low-pass, high-pass or band-pass), as a function of one sample */
function bq(kind: 'lp' | 'hp' | 'bp', fc: number, q: number, sr: number): (x: number) => number {
  const w0 = 2 * Math.PI * Math.min(fc, sr * 0.45) / sr, c = Math.cos(w0), al = Math.sin(w0) / (2 * q), a0 = 1 + al;
  const [b0, b1, b2] = kind === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'hp' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [al, 0, -al];
  const B0 = b0 / a0, B1 = b1 / a0, B2 = b2 / a0, A1 = -2 * c / a0, A2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = B0 * x + B1 * x1 + B2 * x2 - A1 * y1 - A2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
