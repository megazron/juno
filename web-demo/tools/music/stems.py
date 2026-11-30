"""Phone stems: turn the offline renders of a piece's four stems (render.mjs plans with "loops": 2, "solo": k, named
st_<id>_<k>) into four seamless loops. The second pass of the loop is kept (so the first pass's reverb tails are already under
its start), made mono, resampled to 24 kHz and encoded to OGG in public/audio/score/stems, and stems.json gets the piece.
Prints the level of the stems summed as the game sums them at full intensity. Usage: python3 -I stems.py RENDER_DIR OUT_DIR ID [ID...]"""
import json, os, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
SRC, OUT, IDS = sys.argv[1], sys.argv[2], sys.argv[3:]; SR = 24000
os.makedirs(OUT, exist_ok=True); mf = os.path.join(OUT, 'stems.json'); man = json.load(open(mf)) if os.path.exists(mf) else {}
for pid in IDS:
  mix = None; L = json.load(open(os.path.join(SRC, 'st_%s_0.json' % pid)))['loop']
  for k in range(4):
    sr, a = wavfile.read(os.path.join(SRC, 'st_%s_%d.wav' % (pid, k))); a = a.astype(np.float64) / 32768
    n = int(round(L * sr)); b = a[n:2 * n].mean(axis=1); b = resample_poly(b, SR, sr)[:int(round(L * SR))]
    g = [0.65, 1, 1, 1][k]; mix = b * g if mix is None else mix + b * g
    tmp = os.path.join(OUT, '%s_%d.wav' % (pid, k)); wavfile.write(tmp, SR, np.clip(b * 32767, -32767, 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '2', tmp[:-4] + '.ogg'], check=True); os.remove(tmp)
  man[pid] = round(L, 4)
  seam = 20 * np.log10((np.sqrt(np.mean(mix[:SR // 5] ** 2)) + 1e-9) / (np.sqrt(np.mean(mix[-SR // 5:] ** 2)) + 1e-9)); jump = abs(mix[0] - mix[-1])
  print('%-12s loop %.2f s, summed stems: peak %.3f, rms %.1f dBFS, seam step %.1f dB, sample jump at the seam %.4f, %d kB' % (pid, L, np.max(np.abs(mix)), 20 * np.log10(np.sqrt(np.mean(mix ** 2)) + 1e-9), seam, jump, sum(os.path.getsize(os.path.join(OUT, '%s_%d.ogg' % (pid, k))) for k in range(4)) // 1024))
json.dump(man, open(mf, 'w'))
