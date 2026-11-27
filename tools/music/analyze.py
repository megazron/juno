"""Measure rendered score WAVs (I cannot listen, so these numbers stand in): integrated loudness (EBU R128 via ffmpeg),
true peak, spectrum balance in five bands, clicks (sample jumps far above the local level) and, for loop renders, the level
step at the loop seam. Usage: python3 -I analyze.py WAV [WAV...] [--seam SECONDS_PER_LOOP_JSON]"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
args = [a for a in sys.argv[1:] if not a.startswith('--')]
seams = {}
if '--seam' in sys.argv: seams = json.load(open(sys.argv[sys.argv.index('--seam') + 1])); args = [a for a in args if a != sys.argv[sys.argv.index('--seam') + 1]]
def lufs(p):
  o = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
  I = re.findall(r'I:\s+(-?[\d.]+) LUFS', o); TP = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', o); LRA = re.findall(r'LRA:\s+([\d.]+) LU', o)
  return float(I[-1]), float(TP[-1]) if TP else None, float(LRA[-1]) if LRA else None
print('%-28s %7s %6s %5s | %5s %5s %5s %5s %5s | %s' % ('file', 'LUFS', 'TP', 'LRA', 'sub', 'low', 'mid', 'high', 'air', 'clicks / seam'))
for p in args:
  sr, a = wavfile.read(p); a = a.astype(np.float64) / 32768; m = a.mean(axis=1)
  I, TP, LRA = lufs(p)
  sp = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2; f = np.fft.rfftfreq(len(m), 1 / sr); tot = sp.sum() + 1e-20
  bands = [(20, 60), (60, 250), (250, 2000), (2000, 8000), (8000, 20000)]
  bd = [10 * np.log10(sp[(f >= lo) & (f < hi)].sum() / tot + 1e-12) for lo, hi in bands]
  # clicks: high-passed sample-to-sample jumps more than 12x the local 20 ms rms of the high-passed signal
  hp = sosfilt(butter(4, 6000, 'hp', fs=sr, output='sos'), m); w = int(0.02 * sr)
  rms = np.sqrt(np.convolve(hp ** 2, np.ones(w) / w, 'same')) + 1e-5
  spikes = np.where(np.abs(hp) > 12 * rms + 0.02)[0]
  clicks = len(set((spikes // int(0.05 * sr)).tolist()))
  extra = 'clicks %d' % clicks
  name = p.rsplit('/', 1)[-1][:-4]
  side = p[:-4] + '.json'                       # render.mjs writes the loop length next to a whole-loops render
  if name not in seams and os.path.exists(side): seams[name] = json.load(open(side))['loop']
  if name in seams:
    L = seams[name]; win = int(0.05 * sr); w2 = int(2 * sr)
    def r(i, w=win): return 20 * np.log10(np.sqrt(np.mean(m[i:i + w] ** 2)) + 1e-9)
    steps = [abs(r(i) - r(i - win)) for i in range(win, len(m) - win, win)]
    for q in range(1, int(len(m) / sr / L + 0.01) + 1):
      k = int(q * L * sr)
      if k + w2 > len(m): break                 # the last seam needs audio after it
      extra += ', seam %d: step %.1f dB (2 s before to 2 s after %+.1f dB)' % (q, abs(r(k) - r(k - win)), r(k, w2) - r(k - w2, w2))
    extra += ' (median step %.1f, 95th pct %.1f)' % (np.median(steps), np.percentile(steps, 95))
  print('%-28s %7.1f %6.1f %5.1f | %5.1f %5.1f %5.1f %5.1f %5.1f | %s' % (name, I, TP if TP is not None else 0, LRA or 0, *bd, extra))
