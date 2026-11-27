"""The JUNO choir, synthesized (no choir recordings exist in the CC0 libraries I use, so nobody's voice is in it).
Each note is twelve singers. A singer is a glottal pulse train (band-limited, about -12 dB per octave) through five vowel
formants for their voice type, with their own tuning, vibrato rate and depth, slow drift, a scooped onset, breath noise and
slightly different formants. The sum is looped (0.8 s crossfade) and written as OGG next to the orchestra samples, as the
sets choir_ah and choir_oo in samples.json. Usage: python3 -I choir_synth.py OUT_DIR  (OUT_DIR = public/audio/score)"""
import json, os, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, butter, sosfilt
OUT = sys.argv[1]; SR = 44100; SECS = 6.6; N = int(SR * SECS)
# formant frequency (Hz), level (dB), bandwidth (Hz) per voice type and vowel (the classic sung-vowel tables)
F = {
  ('bass', 'ah'): ([600, 1040, 2250, 2450, 2750], [0, -7, -9, -9, -20], [60, 70, 110, 120, 130]),
  ('bass', 'oo'): ([400, 750, 2400, 2600, 2900], [0, -11, -21, -20, -40], [40, 80, 100, 120, 120]),
  ('tenor', 'ah'): ([650, 1080, 2650, 2900, 3250], [0, -6, -7, -8, -22], [80, 90, 120, 130, 140]),
  ('tenor', 'oo'): ([400, 800, 2600, 2800, 3000], [0, -10, -12, -12, -26], [40, 80, 100, 120, 120]),
  ('alto', 'ah'): ([800, 1150, 2800, 3500, 4950], [0, -4, -20, -36, -60], [80, 90, 120, 130, 140]),
  ('alto', 'oo'): ([450, 800, 2830, 3500, 4950], [0, -9, -16, -28, -55], [70, 80, 100, 130, 135]),
  ('sop', 'ah'): ([800, 1150, 2900, 3900, 4950], [0, -6, -32, -20, -50], [80, 90, 120, 130, 140]),
  ('sop', 'oo'): ([450, 800, 2830, 3800, 4950], [0, -11, -22, -22, -50], [70, 80, 100, 130, 135]),
}
def slow(rs, hz, n=N):
  """smooth random curve in -1..1 moving at about hz"""
  k = max(2, int(SECS * hz) + 3); pts = rs.uniform(-1, 1, k); x = np.linspace(0, k - 1, n)
  i = np.floor(x).astype(int).clip(0, k - 2); f = x - i; f = f * f * (3 - 2 * f); return pts[i] * (1 - f) + pts[i + 1] * f
def reson(x, fc, bw):
  r = np.exp(-np.pi * bw / SR); th = 2 * np.pi * fc / SR
  return lfilter([1 - r * r], [1, -2 * r * np.cos(th), r * r], x) * (1 - r)
def singer(m, typ, vowel, rs):
  f0 = 440 * 2 ** ((m - 69) / 12); t = np.arange(N) / SR
  on = rs.uniform(0, 0.07)                                             # nobody starts together
  vr = rs.uniform(4.9, 6.1) * (1 + 0.04 * slow(rs, 0.4)); vd = rs.uniform(9, 22) * (0.6 + 0.4 * slow(rs, 0.3)) * np.clip((t - on - 0.25) / 0.6, 0, 1)
  cents = rs.uniform(-7, 7) + vd * np.sin(2 * np.pi * np.cumsum(vr) / SR + rs.uniform(0, 6.28)) + 5 * slow(rs, 0.7) + 2.5 * slow(rs, 9) - 35 * np.exp(-np.clip(t - on, 0, None) / 0.07)
  ph = np.cumsum(f0 * 2 ** (cents / 1200)) / SR
  # band-limited glottal pulse: harmonics falling about 12 dB per octave, a little different for each singer
  H = int(min(15000, SR / 2.3) / (f0 * 1.03)); tilt = rs.uniform(1.75, 2.15); tab = np.zeros(4096); x = np.arange(4096) / 4096
  for h in range(1, H + 1): tab += np.sin(2 * np.pi * h * x + rs.uniform(-0.3, 0.3) * h ** 0.5) / h ** tilt * (1 + rs.uniform(-0.15, 0.15))
  src = np.interp((ph % 1) * 4096, np.arange(4097), np.append(tab, tab[0]))
  src = np.diff(src, prepend=0) * (SR / f0) / (2 * np.pi)              # the flow derivative (what the lips radiate)
  noise = sosfilt(butter(2, [900, 5000], 'bp', fs=SR, output='sos'), rs.standard_normal(N)) * 0.012 * (1 + 0.5 * np.sin(2 * np.pi * ph))
  src = src + noise
  fr, db, bw = F[(typ, vowel)]; sc = rs.uniform(0.95, 1.05); out = np.zeros(N)
  for k in range(5):
    fc = fr[k] * sc * (1 + 0.02 * slow(rs, 0.5))
    if k == 0: fc = np.maximum(fc, f0 * 1.02)                          # a soprano opens the vowel as she goes up
    fc = float(np.mean(fc))
    out += reson(src, fc, bw[k] * 1.25) * 10 ** (db[k] / 20) * (-1) ** k
  amp = np.clip((t - on) / rs.uniform(0.25, 0.5), 0, 1) ** 1.5 * (1 + 0.1 * slow(rs, 0.5))
  return out * amp
def types(m): return ['bass'] * 7 + ['tenor'] * 5 if m < 53 else ['tenor'] * 8 + ['bass'] * 4 if m < 60 else ['alto'] * 8 + ['tenor'] * 4 if m < 67 else ['alto'] * 6 + ['sop'] * 6 if m < 72 else ['sop'] * 12
def note(m, vowel):
  rs = np.random.RandomState(m * 7 + (11 if vowel == 'ah' else 3)); a = np.zeros(N)
  for typ in types(m): s = singer(m, typ, vowel, rs); a += s / (np.sqrt(np.mean(s[SR:] ** 2)) + 1e-9) * rs.uniform(0.8, 1.2)
  a = sosfilt(butter(2, 70, 'hp', fs=SR, output='sos'), a)
  ls, le, x = int(1.5 * SR), int(6.4 * SR), int(0.8 * SR)
  w = np.linspace(0, 1, x) ** 0.5; w2 = np.sqrt(1 - w ** 2); a = a[:le].copy(); a[le - x:le] = a[le - x:le] * w2 + a[ls - x:ls] * w
  a *= 0.25 / (np.sqrt(np.mean(a[int(0.5 * SR):] ** 2)) + 1e-9); pk = np.max(np.abs(a))
  if pk > 0.97: a *= 0.97 / pk
  return a, ls / SR, le / SR
man = json.load(open(os.path.join(OUT, 'samples.json')))
for vowel in ('ah', 'oo'):
  inst = 'choir_' + vowel; os.makedirs(os.path.join(OUT, inst), exist_ok=True); notes = []
  for m in range(50, 80, 3):
    a, ls, le = note(m, vowel); tmp = os.path.join(OUT, inst, 'n%d.wav' % m)
    wavfile.write(tmp, SR, (a * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '2', tmp[:-4] + '.ogg'], check=True); os.remove(tmp)
    notes.append({'f': '%s/n%d.ogg' % (inst, m), 'm': m, 'ls': round(ls, 4), 'le': round(le, 4), 'dur': round(len(a) / SR, 3)})
  man[inst] = {'kind': 'sus', 'notes': notes}; print(inst, [n['m'] for n in notes])
json.dump(man, open(os.path.join(OUT, 'samples.json'), 'w'), indent=0)
