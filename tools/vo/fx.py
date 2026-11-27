#!/usr/bin/env python3
"""The JUNO voice treatments: an offline effects chain per character and per form (what the species' body does to
Juno's voice), then the room the line is heard in, then loudness. Pure numpy/scipy plus ffmpeg's rubberband for
pitch and formant moves. Profiles and the reasoning: docs/VOICE_CAST.md.

  python tools/vo/fx.py IN.wav OUT.wav FX [SPACE]     (one file, for trying a chain)
make_vo.py imports treat() for every chosen take.
"""
import subprocess, sys, tempfile, os
from pathlib import Path
import numpy as np
from scipy import signal

SR = 48000
RNG = np.random.default_rng(7)


# ------------------------------------------------------------------ primitives
def _biquad(kind, f, q=0.707, g=0.0):
  A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q)
  if kind == 'lp': b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]
  elif kind == 'hp': b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
  elif kind == 'bp': b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]
  elif kind == 'peak': b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
  elif kind == 'ls':
    sq = 2 * np.sqrt(A) * al
    b = [A * ((A + 1) - (A - 1) * c + sq), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sq)]
    a = [(A + 1) + (A - 1) * c + sq, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sq]
  elif kind == 'hs':
    sq = 2 * np.sqrt(A) * al
    b = [A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq)]
    a = [(A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq]
  return np.array(b) / a[0], np.array(a) / a[0]


def eq(x, *bands):
  """bands: (kind, f, q, gain)"""
  for kind, f, q, g in bands:
    b, a = _biquad(kind, f, q, g); x = signal.lfilter(b, a, x)
  return x


def hp(x, f): return eq(x, ('hp', f, 0.707, 0), ('hp', f, 0.707, 0))
def lp(x, f): return eq(x, ('lp', f, 0.707, 0), ('lp', f, 0.707, 0))
def bp(x, lo, hi): return lp(hp(x, lo), hi)
def db(g): return 10 ** (g / 20)
def fit(y, n): return y[:n] if len(y) >= n else np.pad(y, (0, n - len(y)))
def pad(x, sec): return np.pad(x, (0, int(sec * SR)))


def env(x, ms=12):
  a = np.exp(-1 / (SR * ms / 1000))
  return signal.lfilter([1 - a], [1, -a], np.abs(x))


def ff(x, af):
  """run an ffmpeg audio filter over x (mono float, SR)"""
  with tempfile.TemporaryDirectory() as d:
    i, o = os.path.join(d, 'i.f32'), os.path.join(d, 'o.f32')
    x.astype(np.float32).tofile(i)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', i, '-af', af,
                    '-f', 'f32le', '-ar', str(SR), '-ac', '1', o], check=True)
    return np.fromfile(o, dtype=np.float32).astype(np.float64)


def shift(x, st=0.0, formant=1.0, tempo=1.0):
  """pitch by st semitones, formants by a factor (>1 = a smaller throat), length by 1/tempo"""
  p = 2 ** (st / 12); af = []
  if formant != 1.0: af += [f'asetrate={SR}*{formant:.4f}', f'aresample={SR}']
  t = tempo / (formant if formant != 1.0 else 1.0)
  af += [f'rubberband=pitch={p / formant:.5f}:tempo={t:.5f}:formant=preserved:transients=smooth']
  return ff(x, ','.join(af))


def conv(x, ir, wet=1.0):
  y = signal.fftconvolve(x, ir)[:len(x)]
  return y * wet


def reverb_ir(rt60, pre=0.01, damp=6000, size=1.0, er=0.4, bright=0.0):
  n = int((rt60 * 1.2 + pre) * SR); t = np.arange(n) / SR
  noise = RNG.standard_normal(n) * np.exp(-6.91 * t / rt60)
  # the tail darkens as it decays: blend a low-passed copy in over time
  dark = lp(noise, damp * 0.5); mix = np.clip(t / max(rt60, 0.05), 0, 1)
  tail = (1 - mix) * lp(noise, damp) + mix * dark + bright * hp(noise, 4000) * (1 - mix)
  ir = np.zeros(n); k = int(pre * SR); ir[k:] = tail[:n - k]
  for i, d in enumerate([0.011, 0.017, 0.023, 0.031, 0.041, 0.053]):  # early reflections scaled by the room size
    j = k + int(d * size * SR)
    if j < n: ir[j] += er * (0.8 ** i) * (1 if i % 2 else -1)
  return ir / (np.sqrt(np.sum(ir ** 2)) + 1e-9)


def room(x, rt60, wet, pre=0.01, damp=6000, size=1.0, er=0.4, bright=0.0):
  x = pad(x, rt60 * 0.8)
  return x + conv(x, reverb_ir(rt60, pre, damp, size, er, bright), wet)


def resonator(x, modes, decay=0.05, wet=0.5):
  """a bank of damped sines: the hollow of a body (stone, crystal, chitin, a helm)"""
  n = int(decay * 6 * SR); t = np.arange(n) / SR; ir = np.zeros(n)
  for f, g in modes: ir += g * np.sin(2 * np.pi * f * t) * np.exp(-t / decay)
  ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
  return x + conv(x, ir, wet)


def comb(x, ms, fb, wet=0.5):
  d = max(1, int(ms * SR / 1000)); a = np.zeros(d + 1); a[0] = 1; a[d] = -fb
  return x + signal.lfilter([1.0], a, x) * wet * (1 - fb)


def delay(x, sec, g):
  d = int(sec * SR); y = np.zeros(len(x) + d); y[d:] = x * g; return y


def mix(*parts):
  n = max(len(p) for p in parts); return sum(fit(p, n) for p in parts)


def sat(x, drive=2.0): return np.tanh(x * drive) / np.tanh(drive)


def whisper(x, n_fft=1024):
  """the voice's spectrum on noise (no pitch): a breath copy of the same words"""
  f, t, Z = signal.stft(x, SR, nperseg=n_fft)
  ph = np.exp(2j * np.pi * RNG.random(Z.shape))
  _, y = signal.istft(np.abs(Z) * ph, SR, nperseg=n_fft)
  return fit(y, len(x))


def hiss(x, lo=3500, hi=9500, gain=1.0, sens=2.0):
  """noise that follows the voice's own fricatives: hot consonants (steam), crackle (lightning)"""
  e = env(hp(x, 4000), 6); e = (e / (e.max() + 1e-9)) ** sens
  return bp(RNG.standard_normal(len(x)), lo, hi) * e * gain * np.abs(x).max()


def sub(x, wet=0.5, f=180):
  """an octave below, low-passed: chest and ground"""
  return lp(shift(x, -12), f) * wet


def octave_up_air(x, wet=0.15):
  return hp(shift(x, 12), 3000) * wet


def detune_double(x, cents=(-9, 8), delays=(0.013, 0.021), wet=0.45):
  out = [x]
  for c, d in zip(cents, delays): out.append(delay(shift(x, c / 100), d, wet))
  return mix(*out)


def reverse_swell(x, rt60=1.6, wet=0.5, lead=0.35):
  """a reverb played backwards so each phrase is breathed in before it is said (a ghost)"""
  xp = np.pad(x, (int(rt60 * SR), 0))
  r = conv(xp[::-1], reverb_ir(rt60, 0.0, 5000, 1.5, 0.0), 1.0)[::-1]
  y = mix(np.pad(x, (int(rt60 * SR), 0)), r * wet)
  return y[int((rt60 - lead) * SR):]


def lfo(n, hz, depth, phase=0.0):
  return 1 - depth * 0.5 * (1 + np.sin(2 * np.pi * hz * np.arange(n) / SR + phase))


def glitch(x, every=0.55, grain=0.045, reps=2, seed=3):
  """repeat a short grain at a few word onsets (a signal stutter)"""
  r = np.random.default_rng(seed); e = env(x, 20); on = np.where((e[1:] > 0.25 * e.max()) & (e[:-1] <= 0.25 * e.max()))[0]
  y = list(); last = 0; cut = 0
  for o in on:
    if o / SR - cut < every or r.random() < 0.4: continue
    g = x[o:o + int(grain * SR)]
    y.append(x[last:o]); y += [g * 0.85] * reps; last = o; cut = o / SR
  y.append(x[last:])
  return np.concatenate(y)


def crackle(x, rate=45, gain=0.5, seed=5):
  r = np.random.default_rng(seed); n = len(x); imp = np.zeros(n)
  idx = r.integers(0, n, int(rate * n / SR)); imp[idx] = r.uniform(-1, 1, len(idx))
  imp = hp(signal.lfilter([1], [1, -0.6], imp), 2500)
  e = env(x, 15); e /= e.max() + 1e-9
  return imp * e * gain * np.abs(x).max() * 3


def ring(x, hz, wet=0.3):
  return x * (1 - wet) + x * np.sin(2 * np.pi * hz * np.arange(len(x)) / SR) * wet


def sweep(x, hz=0.35, lo=900, hi=3800, depth=0.6):
  """a slow turning band, like a lamp sweeping past: three bands crossfaded by an LFO"""
  n = len(x); ph = 2 * np.pi * hz * np.arange(n) / SR
  bands = [eq(x, ('peak', f, 1.2, 7)) - x for f in np.geomspace(lo, hi, 3)]
  w = [0.5 * (1 + np.cos(ph - k * 2 * np.pi / 3)) for k in range(3)]
  return x + depth * sum(b * wi for b, wi in zip(bands, w))


def norm(x): return x / (np.abs(x).max() + 1e-9) * 0.7


# ------------------------------------------------------------------ chains (one per character and per form)
def clean(x):  # human voices stay clean: rumble out, a touch of presence
  return eq(x, ('hp', 70, 0.707, 0), ('peak', 280, 1.0, -1.5), ('peak', 3200, 1.0, 1.2))


def brawnstone(x):
  # basalt chest: stone cavity modes, an octave of ground under every word, a little grit, a short stone chamber
  y = resonator(x, [(110, 1.0), (240, 0.8), (520, 0.5), (1150, 0.25)], decay=0.045, wet=0.45)
  y = mix(y, sub(x, 0.55, 160))
  y = sat(eq(y, ('ls', 150, 0.7, 4), ('peak', 2500, 1.0, -2), ('hs', 7000, 0.7, -4)) * 1.4, 1.6)
  return room(y, 0.35, 0.18, pre=0.004, damp=3000, size=0.4, er=0.7)


def onetwo(x):
  # chitin boxer: a hard bone-plate click on the attacks, tight and punchy, and every phrase lands twice
  # (a quiet bubble echo 90 ms later through a hollow band), the ring's slap from the crowd stands
  y = resonator(x, [(2400, 1.0), (3700, 0.6)], decay=0.006, wet=0.35)
  y = eq(y, ('hp', 110, 0.707, 0), ('peak', 1800, 1.2, 2.5), ('ls', 200, 0.7, -1))
  y = sat(y * 1.3, 1.3)
  echo = delay(bp(y, 500, 2600), 0.09, 0.28)
  return room(mix(y, echo), 0.5, 0.1, pre=0.03, damp=5000, size=1.6, er=0.5)


def rushhour(x):
  # smoked glass at speed: a detuned double, a glass shimmer an octave up and a bright, hard surface
  y = detune_double(x, (-11, 10), (0.009, 0.016), 0.5)
  y = mix(y, octave_up_air(x, 0.12))
  y = eq(y, ('hp', 130, 0.707, 0), ('peak', 5200, 1.5, 3), ('hs', 9000, 0.7, 2))
  return mix(y, delay(hp(y, 2500), 0.004, 0.25))


def uturn(x):
  # a boiler body: steam hissing on every consonant, a copper tank ringing at its seams
  y = comb(x, 7.5, 0.55, 0.35)
  y = resonator(y, [(330, 0.6), (870, 0.5), (1960, 0.3)], decay=0.02, wet=0.3)
  y = eq(y, ('hp', 90, 0.707, 0), ('peak', 1200, 1.0, 1.5))
  y = mix(y, hiss(x, 3000, 9000, 0.9, 1.6))
  return room(y, 0.6, 0.12, pre=0.008, damp=4000, size=0.6, er=0.6)


def hangtime(x):
  # a canopy dancer: light and airy, a line that twangs with each word (a tuned comb), the open forest
  y = eq(x, ('hp', 120, 0.707, 0), ('peak', 2600, 1.0, 2), ('hs', 8000, 0.7, 2))
  y = comb(y, 4.1, 0.45, 0.25)
  return room(y, 1.4, 0.14, pre=0.03, damp=7000, size=2.5, er=0.15)


def airmail(x):
  # a courier of the wind belts: a whispering wind layer under the words, a sail of air round the voice, open sky
  w = bp(whisper(x), 900, 9000)
  y = mix(eq(x, ('hp', 110, 0.707, 0), ('hs', 6000, 0.7, 3)), delay(w, 0.025, 0.55))
  gust = bp(RNG.standard_normal(len(y)), 300, 2500) * lfo(len(y), 0.25, 0.8) * 0.02
  return room(mix(y, gust), 1.0, 0.1, pre=0.02, damp=9000, size=3.0, er=0.05)


def fortify(x):
  # a crystal mantle: inharmonic bell-like modes ringing after each word, a small crystal cave
  y = resonator(x, [(1870, 1.0), (2960, 0.7), (4630, 0.5), (6710, 0.3)], decay=0.08, wet=0.35)
  y = eq(y, ('hp', 100, 0.707, 0), ('peak', 4600, 2, 2))
  return room(y, 0.9, 0.16, pre=0.006, damp=9000, size=0.7, er=0.5, bright=0.3)


def loophole(x):
  # living lightning: a buzzing ring-mod edge, crackle on the consonants, a voice that sits a little inside a coil
  y = mix(x, ring(bp(x, 400, 5000), 85, 1.0) * 0.18)
  y = mix(y, crackle(x, 50, 0.18), hiss(x, 5000, 12000, 0.25, 2.5))
  y = eq(y, ('hp', 120, 0.707, 0), ('peak', 3200, 1.2, 2))
  return mix(y, delay(y, 0.006, 0.2))


def hallpass(x):
  # a ghost: the words breathed in before they are said (reverse swell), a phase-shifted shadow, a pale, thin top
  y = eq(x, ('hp', 160, 0.707, 0), ('peak', 300, 1.0, -3), ('hs', 6000, 0.7, 2))
  ghost = ff(y, 'aphaser=type=t:speed=0.4:decay=0.6:delay=3,afreqshift=shift=7') * 0.45
  y = mix(y, ghost, bp(whisper(x), 1200, 8000) * 0.18)
  y = reverse_swell(y, 1.4, 0.55, 0.3)
  return room(y, 2.2, 0.15, pre=0.04, damp=5000, size=2.0, er=0.1)


def grounded(x):
  # a heavy astronomer under a chambered mantle: the low end weighed down, chamber combs in a spiral ratio
  y = eq(x, ('ls', 180, 0.7, 4), ('peak', 2500, 1.0, -1.5))
  for ms, fb in [(3.1, 0.35), (5.0, 0.3), (8.1, 0.25)]: y = comb(y, ms, fb, 0.22)
  y = mix(y, sub(x, 0.3, 140))
  return room(y, 0.8, 0.12, pre=0.01, damp=3500, size=1.0, er=0.5)


def timelapse(x):
  # a time-keeper: the voice heard young and old at once (an aged copy trails a beat behind), a little smear forward
  old = shift(x, -3.5, 0.88) * 0.32
  y = mix(x, delay(lp(old, 5000), 0.07, 1.0), delay(hp(x, 1500), 0.18, 0.12), delay(hp(x, 1500), 0.33, 0.06))
  y = eq(y, ('hp', 90, 0.707, 0), ('peak', 900, 1.0, 1))
  return room(y, 1.1, 0.12, pre=0.02, damp=6000, size=1.4, er=0.2)


def pintsize(x):
  # 8 cm tall: a tiny high-formant voice, no chest at all, a droplet-bright little room
  y = shift(x, 3.0, 1.32)
  y = eq(y, ('hp', 320, 0.707, 0), ('peak', 4800, 1.5, 2), ('hs', 10000, 0.7, 2))
  return room(y, 0.18, 0.12, pre=0.001, damp=12000, size=0.1, er=0.6, bright=0.5)


def landmark(x):
  # 12 m tall: a huge slow voice, the throat of a tree, sub-bass ground under it, a cathedral of air
  y = shift(x, -4.0, 0.74, tempo=0.86)
  y = mix(y, sub(y, 0.4, 120))
  y = eq(y, ('ls', 120, 0.7, 3), ('peak', 3000, 1.0, -2), ('hs', 6000, 0.7, -5))
  return room(y, 4.5, 0.3, pre=0.08, damp=2500, size=6.0, er=0.25)


def hotfix(x):
  # a tech-shaman who talks to machines: a band-limited signal, a light sample-crush, a stutter on some onsets
  y = glitch(x, 0.6, 0.04, 2)
  crushed = np.round(y * 48) / 48
  y = mix(y * 0.75, bp(crushed, 300, 6500) * 0.35)
  y = eq(y, ('hp', 180, 0.707, 0), ('peak', 1600, 1.2, 3), ('lp', 9000, 0.707, 0))
  return mix(y, delay(bp(y, 1000, 4000), 0.032, 0.15))


def spotlight(x):
  # a walking lighthouse: bright and broad, a band that turns slowly like the lamp, the sea-wall reverb
  y = sweep(eq(x, ('hp', 90, 0.707, 0), ('hs', 5000, 0.7, 3)), 0.3, 900, 3800, 0.45)
  y = mix(y, octave_up_air(x, 0.06))
  return room(y, 1.6, 0.14, pre=0.05, damp=6000, size=3.0, er=0.3)


# people (story cast)
def ennis(x):  # a dying Velai courier: the same wind as AIRMAIL, thinner
  w = bp(whisper(x), 1000, 9000)
  return mix(eq(x, ('hp', 120, 0.707, 0), ('hs', 6000, 0.7, 2)), delay(w, 0.02, 0.4))


def sevh(x):  # the Lacquer archivist: polished, glossy early reflections, very still
  y = eq(x, ('hp', 90, 0.707, 0), ('peak', 4200, 1.2, 1.5))
  y = mix(y, delay(hp(y, 2000), 0.003, 0.18))
  return room(y, 1.8, 0.12, pre=0.02, damp=9000, size=2.0, er=0.6, bright=0.4)


def pa(x):  # Halcyon public address horn
  y = sat(bp(x, 450, 3400) * 1.6, 2.2)
  return eq(y, ('peak', 1800, 1.5, 4))


def radio(x):  # Marlo's mission-control phone link
  y = sat(bp(x, 320, 3800) * 1.3, 1.8)
  return eq(y, ('peak', 1500, 1.2, 2))


def corr(x):  # a Lacquer knight inside a shell helm: a close hollow, metal-lacquer resonance
  y = comb(x, 2.2, 0.5, 0.4)
  y = resonator(y, [(620, 1.0), (1730, 0.6), (2900, 0.3)], decay=0.012, wet=0.35)
  return eq(y, ('hp', 80, 0.707, 0), ('ls', 160, 0.7, 2), ('hs', 7000, 0.7, -3))


def hakka(x):  # a Ttek elder mason: BRAWNSTONE's stone, without Juno's sub, warmer
  y = resonator(x, [(130, 1.0), (280, 0.7), (610, 0.4)], decay=0.04, wet=0.35)
  return eq(y, ('ls', 160, 0.7, 2.5), ('hs', 7000, 0.7, -2))


def ixa(x):  # a Stomat'ri champion: chitin click, tight
  y = resonator(x, [(2600, 1.0), (3900, 0.5)], decay=0.005, wet=0.3)
  return eq(y, ('hp', 120, 0.707, 0), ('peak', 2000, 1.2, 2))


def oreth(x):  # a Brachin guildmaster: steam on his consonants, a little copper
  y = comb(x, 7.5, 0.4, 0.2)
  return mix(eq(y, ('hp', 80, 0.707, 0)), hiss(x, 3000, 9000, 0.5, 1.8))


def drink(x):  # a showman with a stall microphone: a bit of PA warmth, not a horn
  y = sat(eq(x, ('hp', 100, 0.707, 0), ('peak', 2500, 1.0, 3), ('ls', 200, 0.7, 1.5)) * 1.2, 1.4)
  return mix(y, delay(bp(y, 400, 5000), 0.12, 0.1))


def sable(x):  # a curator in a silent museum: close, soft, a marble hall behind her
  return room(eq(x, ('hp', 100, 0.707, 0), ('hs', 7000, 0.7, 1.5)), 2.4, 0.12, pre=0.03, damp=7000, size=2.5, er=0.3)


def lance(x):  # the flagship's announcer: a huge hull speaker
  y = sat(bp(x, 200, 4200) * 1.4, 1.6)
  return room(y, 2.5, 0.2, pre=0.06, damp=3000, size=5.0, er=0.4)


# trial people get their people's treatment, lighter (they live in that body; Juno only borrows it)
def _lite(f, w):
  return lambda x: mix(x * (1 - w), f(x) * w)


CHAINS = {
  'clean': clean, 'pa': pa, 'radio': radio, 'ennis': ennis, 'sevh': sevh, 'corr': corr, 'hakka': hakka, 'ixa': ixa,
  'oreth': oreth, 'drink': drink, 'sable': sable, 'lance': lance,
  'brawnstone': brawnstone, 'onetwo': onetwo, 'rushhour': rushhour, 'uturn': uturn, 'hangtime': hangtime,
  'airmail': airmail, 'fortify': fortify, 'loophole': loophole, 'hallpass': hallpass, 'grounded': grounded,
  'timelapse': timelapse, 'pintsize': pintsize, 'landmark': landmark, 'hotfix': hotfix, 'spotlight': spotlight,
  'airmail_p': _lite(airmail, 0.6), 'rush_p': _lite(rushhour, 0.6), 'hang_p': _lite(hangtime, 0.7),
  'fortify_p': _lite(fortify, 0.6), 'loop_p': _lite(loophole, 0.7), 'hall_p': _lite(hallpass, 0.7),
  'ground_p': _lite(grounded, 0.7), 'time_p': _lite(timelapse, 0.6), 'pint_p': _lite(pintsize, 1.0),
  'land_p': _lite(landmark, 1.0), 'hot_p': _lite(hotfix, 0.5), 'spot_p': _lite(spotlight, 0.7),
}


# ------------------------------------------------------------------ spaces (where the line is heard)
def _pa_slap(x):  # a P.A. across a deck: horn plus slap echoes off the superstructure
  y = pa(x); return mix(y, delay(y, 0.17, 0.3), delay(y, 0.31, 0.15))


SPACES = {
  'dry': lambda x: x,
  'deck': lambda x: room(x, 0.3, 0.05, pre=0.02, damp=5000, size=1.5, er=0.5),       # outside in a storm: little tail
  'wheelhouse': lambda x: room(x, 0.35, 0.1, pre=0.004, damp=6000, size=0.4, er=0.6),
  'deck_pa': _pa_slap,
  'ferry_pa': lambda x: room(mix(pa(x), delay(pa(x), 0.14, 0.2)), 0.4, 0.08),
  'storm_memory': lambda x: room(lp(x, 9000), 1.3, 0.16, pre=0.03, damp=6000, size=3.0, er=0.2),
  'kiln': lambda x: room(x, 0.9, 0.1, pre=0.015, damp=4500, size=1.2, er=0.5),
  'kiln_pa': lambda x: room(mix(pa(x), delay(pa(x), 0.22, 0.25)), 1.1, 0.2),
  'ring': lambda x: room(x, 1.0, 0.1, pre=0.025, damp=5000, size=2.0, er=0.4),
  'workshop': lambda x: room(x, 0.7, 0.11, pre=0.01, damp=5500, size=0.9, er=0.6),
  'open_high': lambda x: room(x, 0.4, 0.05, pre=0.03, damp=6000, size=3.0, er=0.1),
  'chimney_top': lambda x: room(x, 0.5, 0.07, pre=0.03, damp=6000, size=2.5, er=0.2),
  'screen': lambda x: room(eq(bp(x, 140, 9000), ('peak', 2500, 1.0, 2)), 0.9, 0.12, pre=0.02, size=2.0),
}


# ------------------------------------------------------------------ loudness
def loud(x, target=-16.0, tp=-1.5):
  import pyloudnorm as pyln
  m = pyln.Meter(SR); xx = np.pad(x, (0, max(0, int(0.5 * SR) - len(x))))
  l = m.integrated_loudness(xx)
  y = x * db(target - l) if np.isfinite(l) else x
  # a simple look-ahead peak limiter to the true-peak ceiling (4x oversampled check)
  ceil = db(tp); over = np.abs(signal.resample_poly(y, 4, 1)).reshape(-1, 4).max(axis=1)[:len(y)]
  from scipy.ndimage import minimum_filter1d
  g = minimum_filter1d(np.minimum(1.0, ceil / np.maximum(over, 1e-9)), 97)  # 2 ms look-ahead either side
  g = np.minimum(g, signal.lfilter([0.004], [1, -0.996], g - 1) + 1)          # slow release
  return y * g, l


def treat(x24, fx, space='dry', target=-16.0, sr=24000):
  """x24: a take (Chatterbox gives 24 kHz; an actor's take is 48 kHz). Returns (48 kHz treated, loudness before normalising)."""
  if x24.ndim > 1: x24 = x24.mean(axis=1)
  x = (signal.resample_poly(x24, SR, sr) if sr != SR else x24).astype(np.float64); x = norm(x)
  y = CHAINS[fx](x); y = SPACES.get(space, SPACES['dry'])(y)
  # trim the reverb tails back to silence
  e = env(y, 30); idx = np.where(e > 0.003 * e.max())[0]
  if len(idx): y = y[:min(len(y), idx[-1] + int(0.05 * SR))]
  fade = int(0.02 * SR); y[-fade:] *= np.linspace(1, 0, fade)
  return loud(norm(y), target)


if __name__ == '__main__':
  import soundfile as sf
  x, sr = sf.read(sys.argv[1])
  y, l = treat(x, sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else 'dry', sr=sr)
  sf.write(sys.argv[2], y.astype(np.float32), SR); print(sys.argv[3], f'{len(y) / SR:.2f}s')
