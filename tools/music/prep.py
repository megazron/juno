"""Turn the VSCO 2 CE WAVs (CC0) into the game's small sample set: mono, trimmed, level-matched, sustains given a
crossfaded loop, encoded to OGG Vorbis, plus public/audio/score/samples.json (pitch, loop points, gain).
Usage: python3 -I prep.py SRC_DIR OUT_DIR [inst ...]   (SRC_DIR = the vsco_fetch.py output; with names, only those sets are
rebuilt and merged into the existing samples.json)"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
SRC, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
SR = 44100
NAMES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
# kind: sus = looped sustain; one = one-shot. max = seconds kept. oct = VSCO octave offset (their C3 = MIDI 60, so +12 vs C4=60)
INST = {
  # string sustains keep 7 s and loop over 5 s of it with a long crossfade: a 1.8 s loop repeated its bow noise audibly (a shimmer)
  'cello_sus': ('sus', 7.2), 'bass_sus': ('sus', 7.2), 'vln_sus': ('sus', 7.2), 'horn': ('sus', 3.0), 'tbn': ('sus', 3.0),
  'tuba': ('sus', 3.0), 'tpt': ('sus', 3.0), 'cello_trem': ('sus', 6.0), 'vln_trem': ('sus', 6.0), 'organ': ('sus', 3.0),
  'cello_spic_b': ('one', 0.7), 'cello_spic_p': ('one', 0.7), 'cello_spic_pb': ('one', 0.7), 'bass_spic_b': ('one', 0.7),
  'vln_spic_b': ('one', 0.5), 'vln_spic_p': ('one', 0.5), 'vln_spic_pb': ('one', 0.5),
  'vla_spic_b': ('one', 0.55), 'vla_spic_p': ('one', 0.55), 'vla_spic_pb': ('one', 0.55), 'cello_pizz_b': ('one', 1.4),
  'cello_spic': ('one', 0.7), 'bass_spic': ('one', 0.7), 'vln_spic': ('one', 0.5), 'vla_spic': ('one', 0.55),
  'cello_pizz': ('one', 1.4), 'harp': ('one', 3.5), 'piano': ('one', 4.0), 'glock': ('one', 2.5), 'timp': ('one', 3.0),
  'timp_roll': ('one', 5.0), 'perc': ('one', 4.0),
}
LONG = {'gong_hit_ff': 7.0, 'gong_hit_mp': 6.0, 'susp_hit_softmall_roll4_fff_long': 6.0, 'susp_hit_softmall_roll2_cresc': 4.5, 'bdrum_roll_long1': 6.0, 'crash_hit_fff_loose': 4.5}

def load(p):
  sr, a = wavfile.read(p)
  if a.dtype == np.int16: a = a / 32768.0
  elif a.dtype == np.int32: a = a / 2147483648.0
  elif a.dtype == np.uint8: a = (a - 128) / 128.0
  a = a.astype(np.float64)
  if a.ndim > 1: a = a.mean(axis=1)
  if sr != SR: a = resample_poly(a, SR, sr)
  return a

def spec(a):
  i0 = int(0.06 * SR); seg = a[i0:i0 + SR]
  if len(seg) < SR // 4: seg = a[:SR]
  seg = seg * np.hanning(len(seg)); N = 8 * SR
  sp = np.abs(np.fft.rfft(seg, N)); return np.log1p(sp / (np.median(sp) + 1e-12)), SR / N

def score(sp, df, m):
  """harmonic sum: the fundamental and seven overtones, a little less weight on each"""
  f = 440 * 2 ** ((m - 69) / 12); t = 0.0
  for h in range(1, 9):
    k = h * f / df
    if k >= len(sp) - 2: break
    lo, hi = int(k * 0.985), int(k * 1.015) + 1
    t += sp[lo:hi].max() / h ** 0.35
  return t

def f0(a, cands=None):
  sp, df = spec(a)
  if cands is None: cands = list(np.arange(21, 110, 0.25))
  return max(cands, key=lambda m: score(sp, df, m))

def fixed_midi(inst, base):
  """pitches the harmonic estimate gets wrong: the piano and organ files are numbered, the glockenspiel sounds an octave above its name"""
  if inst == 'piano': return 21 + 2 * int(base.rsplit('_', 1)[1])          # Player_dyn2_rr1_NNN: one file every 4 semitones from A0
  if inst == 'organ':
    n = int(base.rsplit('_', 1)[1]); return (35 if 'Man3' in base else 23) + n  # manual 01 = C2, pedal 01 = C1
  if inst == 'glock': return name_midi(base + '.') + 12
  return None

def midi_of(hz): return 69 + 12 * np.log2(hz / 440)

def name_midi(n):
  m = re.search(r'_([A-G]#?)(-?\d)(_|\.)', n)
  return None if not m else NAMES[m.group(1)] + 12 * (int(m.group(2)) + 1)

def trim(a, kind, mx):
  pk = np.max(np.abs(a)) + 1e-12
  on = np.argmax(np.abs(a) > pk * 10 ** (-40 / 20)); on = max(0, on - int(0.004 * SR))
  a = a[on:on + int(mx * SR)]
  if kind == 'one':  # cut at -60 dB tail, short fade
    env = np.abs(a); idx = np.where(env > pk * 1e-3)[0]
    end = min(len(a), (idx[-1] if len(idx) else len(a)) + int(0.05 * SR)); a = a[:end]
    f = min(len(a) // 4, int(0.12 * SR)); a[-f:] *= np.linspace(1, 0, f) ** 2
  return a

def loopify(a):
  """loop between 40% and 95% of the kept sample (long samples: from 1.5 s), the end crossfaded into the material before
  loopStart; the crossfade is 0.12 s on a short sample and 0.7 s on a long one, and the two ends are level-matched"""
  L = len(a); long = L > 5 * SR
  ls = int(1.5 * SR) if long else int(L * 0.4); le = int(L * 0.95); x = int((0.7 if long else 0.12) * SR); x = min(x, ls)
  if long:
    r0 = np.sqrt(np.mean(a[ls - x:ls + x] ** 2)) + 1e-9; r1 = np.sqrt(np.mean(a[le - 2 * x:le] ** 2)) + 1e-9
    k = np.clip(r0 / r1, 0.5, 2.0); ramp = np.ones(L); ramp[ls:le] = np.linspace(1, k, le - ls); ramp[le:] = k; a = a * ramp
  w = np.linspace(0, 1, x) ** 0.5; w2 = np.sqrt(1 - w ** 2)
  a = a[:le].copy()
  a[le - x:le] = a[le - x:le] * w2 + a[ls - x:ls] * w
  # level the loop region to the attack's sustain level a little, so long notes do not swell or sag
  return a, ls / SR, le / SR

man = json.load(open(os.path.join(OUT, 'samples.json'))) if ONLY else {}
for inst, (kind, mx) in INST.items():
  d = os.path.join(SRC, inst)
  if not os.path.isdir(d) or (ONLY and inst not in ONLY): continue
  os.makedirs(os.path.join(OUT, inst), exist_ok=True)
  notes = []
  for fn in sorted(os.listdir(d)):
    if not fn.endswith('.wav'): continue
    base = fn[:-4]; a = load(os.path.join(d, fn))
    mxx = LONG.get(base, mx); a = trim(a, kind, mxx)
    pitched = inst not in ('perc', 'timp_roll')
    nm = name_midi(fn) if pitched else None
    est = None
    if pitched:
      if nm is not None:
        # VSCO names are not all on one octave convention: pick the octave of the named note whose harmonics fit best
        m = int(f0(a, [nm + 12 * k for k in (-2, -1, 0, 1, 2)])); est = f0(a, list(np.arange(m - 1.5, m + 1.6, 0.1)))
        if abs(m - est) > 0.6: print('  check', inst, fn, 'name', nm, 'got', m, 'fine %.2f' % est)
      else:
        est = f0(a); m = int(round(est))
      fm = fixed_midi(inst, base)
      if fm is not None: m = fm
    rec = {'f': f'{inst}/{base}.ogg'}
    if pitched: rec['m'] = int(m); rec['est'] = round(float(est), 2)
    else: rec['id'] = base
    if kind == 'sus':
      a, ls, le = loopify(a); rec['ls'] = round(ls, 4); rec['le'] = round(le, 4)
      lvl = np.sqrt(np.mean(a[int(0.3 * SR):] ** 2))
    else:
      lvl = np.max(np.abs(a))
    g = (0.25 if kind == 'sus' else 0.89) / (lvl + 1e-9)
    a = a * g; pk = np.max(np.abs(a))
    if pk > 0.97: a *= 0.97 / pk; g *= 0.97 / pk
    rec['dur'] = round(len(a) / SR, 3)
    tmp = os.path.join(OUT, inst, base + '.wav')
    wavfile.write(tmp, SR, (a * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '2', os.path.join(OUT, inst, base + '.ogg')], check=True)
    os.remove(tmp); notes.append(rec)
  if inst not in ('perc',): notes.sort(key=lambda r: r.get('m', 0))
  man[inst] = {'kind': kind, 'notes': notes}
  print(inst, len(notes), [r.get('m', r.get('id')) for r in notes])
json.dump(man, open(os.path.join(OUT, 'samples.json'), 'w'), indent=0)
