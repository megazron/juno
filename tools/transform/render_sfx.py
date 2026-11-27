#!/usr/bin/env python3
"""The transformation cinematics' sound beds, synthesized offline from nothing but oscillators, noise, filters and a
synthetic reverb (no samples, no third-party audio). One bed per form, rendered against the beats in
src/view/transform_cine/specs.ts (read through tools/transform/specs_json.ts), so every hit lands on its cut.

Shared signature (every form): the clay bead's tock, the THREAD MOTIF (B4 E5 F#5 G5, the first four notes of JUNO's
leitmotif in E minor, the score's key) on a glassy thread tone over a bowed string as the thread is drawn, the room
dropping away, the loom drone on E, a riser, a held breath before the hit, an E-minor impact, a ringing tail.
Each form adds its own material: stone grinding, course thuds and a resonant boom (BRAWNSTONE); knuckle charge, plate
snaps and a double punch (1-2); liquid, glass ringing and a whoosh (RUSH HOUR); steam pressure, pipe clanks and a valve
shriek (U-TURN); glue strands snapping taut (HANGTIME); wind and sail cracks (AIRMAIL); a plain shimmer (template).

Run through heavy:  ~/bin/heavy ~/beyond-sagittarius/.venv-tts/bin/python tools/transform/render_sfx.py [forms...]
Writes public/audio/transform/<sound>.mp3 (+ a .wav in ~/juno-cap/transform_wav for analysis).
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/audio/transform'; OUT.mkdir(parents=True, exist_ok=True)
WAV = Path.home() / 'juno-cap/transform_wav'; WAV.mkdir(parents=True, exist_ok=True)
SR = 48000
rng = np.random.default_rng(2026)

def midi(m): return 440.0 * 2 ** ((m - 69) / 12)

class Mix:
    def __init__(s, secs):
        s.n = int(secs * SR) + SR; s.L = np.zeros(s.n); s.R = np.zeros(s.n); s.wet = np.zeros((2, s.n))
    def add(s, x, at, vol=1.0, pan=0.0, rev=0.25):
        i = int(at * SR)
        if i >= s.n or len(x) == 0: return
        x = x[: s.n - i] * vol
        gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        s.L[i:i + len(x)] += x * gl; s.R[i:i + len(x)] += x * gr
        if rev > 0: s.wet[0, i:i + len(x)] += x * gl * rev; s.wet[1, i:i + len(x)] += x * gr * rev
    def add2(s, lr, at, vol=1.0, rev=0.2):
        i = int(at * SR); l, r = lr
        m = min(len(l), s.n - i)
        if m <= 0: return
        s.L[i:i + m] += l[:m] * vol; s.R[i:i + m] += r[:m] * vol
        s.wet[0, i:i + m] += l[:m] * vol * rev; s.wet[1, i:i + m] += r[:m] * vol * rev

def T(d): return np.arange(int(d * SR)) / SR
def over(*xs):
    """sum layers of different lengths (each from sample 0)"""
    n = max(len(x) for x in xs); y = np.zeros(n)
    for x in xs: y[:len(x)] += x
    return y
def noise(d): return rng.standard_normal(int(d * SR))
def env_ad(d, a, dec=None, curve=4.0):
    t = T(d); a = max(a, 1e-4); e = np.minimum(1, t / a)
    if dec is None: dec = d - a
    e *= np.where(t < a, 1, np.exp(-curve * np.maximum(0, t - a) / max(dec, 1e-3)))
    return e
def fade(x, a=0.005, r=0.02):
    n = len(x); ia, ir = int(a * SR), int(r * SR)
    if ia: x[:ia] *= np.linspace(0, 1, ia)
    if ir and ir < n: x[-ir:] *= np.linspace(1, 0, ir)
    return x
def osc(freq, d, kind='sine'):
    f = np.broadcast_to(np.asarray(freq, dtype=float), (int(d * SR),)) if np.ndim(freq) == 0 else np.asarray(freq)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == 'sine': return np.sin(ph)
    if kind == 'saw': return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == 'tri': return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    if kind == 'sq': return np.sign(np.sin(ph))
def sweep(f0, f1, d, k='exp'):
    t = np.linspace(0, 1, int(d * SR))
    return f0 * (f1 / f0) ** t if k == 'exp' else f0 + (f1 - f0) * t
def filt(x, kind, f, q=0.7, order=2):
    f = np.clip(f, 20, SR * 0.45)
    if kind == 'band': lo, hi = f / (1 + 0.5 / q), f * (1 + 0.5 / q); sos = signal.butter(order, [lo, min(hi, SR * 0.45)], 'bandpass', fs=SR, output='sos')
    else: sos = signal.butter(order, f, {'low': 'lowpass', 'high': 'highpass'}[kind], fs=SR, output='sos')
    return signal.sosfilt(sos, x)
def vfilt(x, kind, fcurve, q=0.7, block=256):
    """a filter whose cutoff follows fcurve (per sample), block by block"""
    out = np.zeros_like(x); zi = None; prev = None
    for i in range(0, len(x), block):
        f = float(np.clip(fcurve[min(i, len(fcurve) - 1)], 30, SR * 0.44))
        if kind == 'band': lo, hi = f / (1 + 0.5 / q), min(f * (1 + 0.5 / q), SR * 0.45); sos = signal.butter(2, [lo, hi], 'bandpass', fs=SR, output='sos')
        else: sos = signal.butter(2, f, {'low': 'lowpass', 'high': 'highpass'}[kind], fs=SR, output='sos')
        if zi is None: zi = np.zeros((sos.shape[0], 2))
        out[i:i + block], zi = signal.sosfilt(sos, x[i:i + block], zi=zi)
    return out
def reverb_ir(secs=2.6, damp=3.2, seed=1):
    r = np.random.default_rng(seed); t = T(secs)
    irs = []
    for ch in range(2):
        n = r.standard_normal(len(t)) * np.exp(-damp * t)
        n = filt(n, 'low', 6000); n[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
        irs.append(n / np.sqrt(np.sum(n ** 2)))
    return irs

# ------------------------------------------------------------------ instruments
def tock(d=0.25):
    """the clay bead: a dull ceramic knock"""
    x = filt(noise(d), 'band', 1300, 2) * env_ad(d, 0.0008, 0.05, 6) * 0.8
    x += osc(sweep(980, 760, d), d) * env_ad(d, 0.001, 0.12, 5) * 0.6
    x += osc(2210, d) * env_ad(d, 0.001, 0.06, 6) * 0.2
    return fade(x)
def thread_tone(m, d=1.6, vol=1.0):
    """a glassy thread note: near-harmonic partials, soft attack, a shimmer of beating"""
    f = midi(m); t = T(d); x = np.zeros(len(t))
    for h, a, det in [(1, 1, 0), (2, 0.42, 0.7), (3, 0.16, -1.1), (4.17, 0.08, 0), (5.03, 0.04, 0)]:
        x += a * np.sin(2 * np.pi * (f * h + det) * t + rng.random() * 6)
    x *= env_ad(d, 0.018, d, 3.2) * (1 + 0.12 * np.sin(2 * np.pi * 5.5 * t))
    return fade(x * vol)
def bowed(m, d, vib=5.2):
    f = midi(m); t = T(d); fr = f * (1 + 0.006 * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.4))
    x = osc(fr, d, 'saw') + 0.5 * osc(fr * 2.003, d, 'saw')
    x = filt(x, 'low', f * 5) * np.minimum(1, t / 0.25)
    return fade(x * 0.3, 0.01, 0.3)
def impact(d=1.6, f0=58, f1=30, body=1.0, crack=1.0):
    t = T(d)
    sub = osc(sweep(f0, f1, d), d) * env_ad(d, 0.002, d, 3.5) * 1.1
    pun = osc(sweep(160, 45, 0.3), 0.3) * env_ad(0.3, 0.001, 0.25, 5) * body
    nb = vfilt(noise(0.9), 'low', sweep(5000, 160, 0.9)) * env_ad(0.9, 0.001, 0.8, 4) * 1.3 * crack
    clk = filt(noise(0.02), 'high', 3000) * env_ad(0.02, 0.0003, 0.02, 5) * 0.9
    x = over(sub, pun, nb, clk)
    return np.tanh(x * 1.4) * 0.8
def stab(notes, d=2.2, cut=2400):
    t = T(d); x = np.zeros(len(t))
    for m in notes:
        f = midi(m); x += osc(f * (1 + 0.003 * rng.standard_normal()), d, 'saw') * 0.4 + osc(f, d) * 0.3
    x = vfilt(x, 'low', sweep(cut, 300, d)) * env_ad(d, 0.004, d, 3.0)
    return fade(x / max(1, len(notes) ** 0.5) * 0.9)
def drone(d, root=40):
    t = T(d); x = np.zeros(len(t))
    for m, a in [(root, 0.9), (root + 7, 0.45), (root + 12, 0.4), (root + 24, 0.08), (root + 31, 0.05)]:
        f = midi(m); x += a * (np.sin(2 * np.pi * f * t) + 0.6 * np.sin(2 * np.pi * (f + 0.35) * t))
    return fade(x * 0.35, 0.4, 0.4)
def riser(d, f0=180, f1=1600):
    t = T(d); x = osc(sweep(f0, f1, d), d, 'saw') * 0.25
    x = vfilt(x, 'low', sweep(f0 * 3, 9000, d)) + vfilt(noise(d), 'high', sweep(400, 7000, d)) * 0.45
    return fade(x * (t / d) ** 2.2, 0.01, 0.01)
def whoosh(d, f0=300, f1=4000, f2=600):
    k = np.linspace(0, 1, int(d * SR)); fc = np.where(k < 0.5, f0 * (f1 / f0) ** (k * 2), f1 * (f2 / f1) ** ((k - 0.5) * 2))
    return fade(vfilt(noise(d), 'band', fc, 1.4) * np.sin(np.pi * k) ** 1.5 * 1.6)
def grains(d, dens, f, q, glen=(0.008, 0.04), vol=1.0):
    x = np.zeros(int(d * SR))
    for _ in range(int(d * dens)):
        g = rng.uniform(*glen); s = filt(noise(g), 'band', f * rng.uniform(0.7, 1.4), q) * np.hanning(int(g * SR))
        i = rng.integers(0, max(1, len(x) - len(s))); x[i:i + len(s)] += s * rng.uniform(0.3, 1)
    return x * vol
def glass(f0, d=1.4):
    t = T(d); x = np.zeros(len(t))
    for h, a, dec in [(1, 1, 1.0), (2.32, 0.6, 1.6), (4.25, 0.35, 2.4), (6.63, 0.2, 3.5)]:
        x += a * np.sin(2 * np.pi * f0 * h * t) * np.exp(-dec * 2.2 * t / d)
    x[: int(0.003 * SR)] *= np.linspace(0, 1, int(0.003 * SR))
    return x * 0.3
def metal(f0, d=0.7):
    t = T(d); x = np.zeros(len(t))
    for h, a in [(1, 1), (2.76, 0.6), (5.4, 0.4), (8.93, 0.25), (13.3, 0.12)]: x += a * np.sin(2 * np.pi * f0 * h * t) * np.exp(-t * (4 + h))
    return fade(x * 0.25)
def pluck(f, d=0.9, bright=0.6, drop=0.0):
    """Karplus-Strong: a taut strand"""
    n = int(d * SR); p = int(SR / f); buf = rng.uniform(-1, 1, p) * bright; out = np.zeros(n); j = 0
    for i in range(n):
        v = buf[j]; nj = (j + 1) % p; buf[j] = 0.996 * 0.5 * (v + buf[nj]); out[i] = v; j = nj
        if drop and i % 400 == 0 and p < int(SR / (f * 0.6)): pass
    return fade(out * 0.6)
def bubble(f0=600, d=0.05):
    return fade(osc(sweep(f0, f0 * 2.6, d), d) * env_ad(d, 0.002, d, 3) * 0.5)
def flap(d=0.22):
    x = vfilt(noise(d), 'low', sweep(3500, 400, d)) * env_ad(d, 0.0008, d, 7)
    return fade(np.tanh(x * 2.5) * 0.7)

# ------------------------------------------------------------------ the bed
def render(sp):
    b = sp['beats']; L = b['end'] + 1.2; mx = Mix(L)
    pull, fall, wv, gl, hit, out = b['pull'], b['fall'], b['weave'], b['glimpse'], b['hit'], b['out']
    span = gl - 0.3 - wv
    def tp(p): return wv + p / 1.12 * span   # when the weave front reaches progress p
    # 1. the bead and the pull: tock, the thread motif on glass over a bowed string, the drawing whine
    mx.add(tock(), pull + 0.02, 0.9, -0.2, 0.3)
    notes = [71, 76, 78, 79]; step = (fall - 0.25) / 4.4
    for i, m in enumerate(notes):
        mx.add(thread_tone(m, 1.8 if i == 3 else 1.2, 0.5), pull + 0.25 + i * step, 1.0, -0.3 + i * 0.2, 0.45)
    mx.add(bowed(59, fall - 0.1 + 0.6), pull + 0.2, 0.5, 0.0, 0.3)
    d = fall - pull
    wh = osc(sweep(320, 1900, d), d) * np.linspace(0, 1, int(d * SR)) ** 1.5 * 0.1 + vfilt(noise(d), 'band', sweep(800, 5000, d), 3) * np.linspace(0, 1, int(d * SR)) * 0.25
    mx.add(fade(wh, 0.05, 0.05), pull + 0.2, 1.0, 0.4, 0.2)
    # 2. the room falls away: a reversed swell into a deep drop, tiles ticking as they come apart
    sw = vfilt(noise(0.7), 'low', sweep(600, 7000, 0.7)) * np.linspace(0, 1, int(0.7 * SR)) ** 3 * 0.7
    mx.add(sw, fall - 0.62, 1.0, 0, 0.4)
    drop = osc(sweep(110, 28, 1.6), 1.6) * env_ad(1.6, 0.005, 1.6, 2.5) * 0.9 + vfilt(noise(1.6), 'low', sweep(2400, 90, 1.6)) * env_ad(1.6, 0.01, 1.6, 3) * 0.7
    mx.add(drop, fall, 1.0, 0, 0.5)
    mx.add(grains(wv - fall + 0.3, 70, 3200, 3, (0.003, 0.01), 0.35), fall, 1.0, 0.0, 0.3)
    # 3. the loom: a drone on E that swells, the motif echoing far off, a riser into a held breath
    dd = hit - fall + 0.1; dr = drone(dd) * np.minimum(1, np.linspace(0, dd, int(dd * SR)) / 0.8)
    k = np.linspace(0, dd, len(dr)); dr *= np.where(k > gl - fall, 0.45, 1) * (0.7 + 0.5 * (k / dd))
    mx.add(dr, fall, 0.5, 0, 0.35)
    mx.add(riser(1.4), hit - 1.52, 0.8, 0, 0.3)
    # 4. the memory: a warm minor chord and the motif slow and far away
    pad = sum(filt(osc(midi(m) * (1 + 0.002 * i), hit - gl + 0.4, 'saw'), 'low', 900) for i, m in enumerate([52, 55, 59, 64]))
    mx.add(fade(pad * 0.18, 0.3, 0.3), gl - 0.05, 1.0, 0, 0.6)
    for i, m in enumerate(notes): mx.add(thread_tone(m + 12, 1.4, 0.18), gl + 0.1 + i * 0.18, 1.0, 0.5 - i * 0.3, 0.9)
    # 5. the hit: an E-minor impact, the motif's last note ringing on
    mx.add(impact(), hit, 1.8, 0, 0.35)
    mx.add(stab([28, 35, 40, 43, 47, 52]), hit, 0.85, 0, 0.4)
    mx.add(thread_tone(83, 2.6, 0.35), hit + 0.02, 1.0, 0.15, 0.6)
    mx.add(bowed(40, out - hit + 0.4, 4.5) * 0.9, hit + 0.05, 0.6, 0, 0.3)
    # 6. back to the game: a reversed breath into the flash
    sw2 = vfilt(noise(0.4), 'high', sweep(300, 6000, 0.4)) * np.linspace(0, 1, int(0.4 * SR)) ** 2 * 0.35
    mx.add(sw2, out - 0.38, 1.0, 0, 0.3)
    form = FORMS.get(sp['sound'], FORMS['generic'])
    form(mx, sp, tp)
    # mix: reverb, a held breath (everything ducks for 90 ms before the hit), soft limit, normalize
    irL, irR = reverb_ir()
    wl = signal.fftconvolve(mx.wet[0], irL)[: mx.n]; wr = signal.fftconvolve(mx.wet[1], irR)[: mx.n]
    Lc, Rc = mx.L + wl * 0.9, mx.R + wr * 0.9
    t = np.arange(mx.n) / SR
    breath = 1 - 0.85 * np.clip(1 - np.abs(t - (hit - 0.05)) / 0.06, 0, 1) * (t < hit)
    Lc *= breath; Rc *= breath
    y = np.stack([Lc, Rc]); y = filt(y, 'high', 28)
    # (less squash than the first render: the hit stood only 6 dB over the weave)
    pk = np.max(np.abs(y)); y = np.tanh(y / pk * 1.15) / np.tanh(1.15) * 0.92
    n = int((b['end'] + 0.6) * SR); y = y[:, :n]; y[:, -int(0.3 * SR):] *= np.linspace(1, 0, int(0.3 * SR))
    return y

# ------------------------------------------------------------------ the forms' own layers
def f_brawn(mx, sp, tp):
    b = sp['beats']; wv, gl, hit = b['weave'], b['glimpse'], b['hit']
    d = gl - wv; t = T(d)
    # stone grinding: brown rumble with a slow crunch, grains of grit
    br = np.cumsum(noise(d)); br = filt(br - np.convolve(br, np.ones(4800) / 4800, 'same'), 'band', 260, 0.8)
    br = br / (np.max(np.abs(br)) + 1e-9) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 1.7 * t)))
    mx.add(fade(br * 0.55, 0.2, 0.3), wv, 1.0, -0.2, 0.25)
    mx.add(grains(d, 90, 1400, 2, (0.006, 0.03), 0.6), wv, 1.0, 0.2, 0.2)
    # a block thuds home as each course sets (the view's rows)
    for row in range(8):
        p = (row + 0.5) * sp['weave']['cell'] / 1.8 * 0.92
        if p > 1.1: break
        at = tp(p)
        if at >= gl: break
        th = over(osc(sweep(90, 48, 0.4), 0.4) * env_ad(0.4, 0.001, 0.3, 5), filt(noise(0.15), 'band', 600, 1.2) * env_ad(0.15, 0.001, 0.1, 6) * 0.8)
        mx.add(th, at, 0.9, (row % 2) * 0.4 - 0.2, 0.3)
    # the resonant boom: a stone body ringing low under the hit, the rubble settling
    t2 = T(4.0); body = sum(a * np.sin(2 * np.pi * f * t2) * np.exp(-t2 * dk) for f, a, dk in [(41.2, 1, 0.9), (82.6, 0.5, 1.4), (123.0, 0.35, 2.0), (171.0, 0.25, 2.6), (262.0, 0.15, 3.4)])
    mx.add(fade(body * 0.75, 0.002, 0.5), hit, 1.0, 0, 0.5)
    mx.add(grains(1.6, 60, 900, 1.5, (0.01, 0.05), 0.5) * np.linspace(1, 0, int(1.6 * SR)), hit + 0.15, 1.0, 0, 0.3)
def f_onetwo(mx, sp, tp):
    b = sp['beats']; wv, gl, hit = b['weave'], b['glimpse'], b['hit']
    # knuckle heat: a charge whine on each fist as it forms
    for o, pan in zip(sp['weave']['origins'][:2], (-0.5, 0.5)):
        at = tp(o['delay']); d = 0.9
        w = osc(sweep(700, 2800, d), d) * np.linspace(0, 1, int(d * SR)) ** 2 * 0.12
        mx.add(fade(w, 0.02, 0.05), at, 1.0, pan, 0.2)
        mx.add(impact(0.5, 120, 60, 0.6, 0.4) * 0.5, at + d, 0.6, pan, 0.3)
    # chitin plates snap on, bubbles pop
    for i in range(46):
        at = wv + rng.uniform(0.2, gl - wv - 0.2)
        c = filt(noise(0.012), 'band', rng.uniform(2500, 4200), 3) * env_ad(0.012, 0.0003, 0.012, 6)
        mx.add(c, at, 0.5, rng.uniform(-0.7, 0.7), 0.2)
    for i in range(22): mx.add(bubble(rng.uniform(400, 900)), wv + rng.uniform(0.1, gl - wv), 0.5, rng.uniform(-0.8, 0.8), 0.4)
    # the double punch: the second impact 90 ms after the first, with its cavitation pop
    mx.add(impact(1.0, 90, 40, 1.2, 0.8), hit + 0.09, 1.0, 0.1, 0.35)
    cav = osc(sweep(1400, 180, 0.25), 0.25) * env_ad(0.25, 0.001, 0.2, 4) * 0.5
    mx.add(cav, hit + 0.09, 1.0, 0.1, 0.6); mx.add(cav * 0.6, hit, 1.0, -0.1, 0.6)
def f_rush(mx, sp, tp):
    b = sp['beats']; wv, gl, hit = b['weave'], b['glimpse'], b['hit']
    # liquid: gloops rising as the fluid pours out of the heart
    for i in range(30):
        at = wv + rng.uniform(0, gl - wv - 0.2); d = rng.uniform(0.05, 0.14)
        g = filt(osc(sweep(rng.uniform(180, 380), rng.uniform(600, 1100), d), d), 'band', 700, 1) * env_ad(d, 0.003, d, 3)
        mx.add(fade(g * 0.6), at, 0.6, rng.uniform(-0.6, 0.6), 0.35)
    # glass ringing as it sets, more and higher towards the end
    for i in range(24):
        k = i / 24; at = wv + 0.3 + k * (gl - wv - 0.5)
        mx.add(glass(rng.uniform(900, 1400) * (1 + k)), at, 0.45 + 0.4 * k, rng.uniform(-0.8, 0.8), 0.5)
    mx.add(grains(gl - wv, 50, 5000, 4, (0.002, 0.006), 0.3), wv, 1.0, 0, 0.3)
    # the whoosh across the cut, panned past, and a glass chord on the hit
    w = whoosh(0.9, 250, 5000, 700); pan = np.linspace(-1, 1, len(w))
    mx.add2((w * np.cos((pan + 1) * np.pi / 4), w * np.sin((pan + 1) * np.pi / 4)), hit - 0.55, 1.1, 0.3)
    for f in (midi(76), midi(83), midi(88)): mx.add(glass(f, 2.2), hit + 0.02, 0.7, rng.uniform(-0.3, 0.3), 0.6)
def f_uturn(mx, sp, tp):
    b = sp['beats']; wv, gl, hit = b['weave'], b['glimpse'], b['hit']
    d = gl - wv; t = T(d)
    # steam pressure building in the boiler: a hiss that rises and narrows, a low boil
    hs = vfilt(noise(d), 'band', sweep(1800, 6500, d), 1.6) * (0.15 + 0.85 * (t / d) ** 1.6) * 0.55
    mx.add(fade(hs, 0.3, 0.1), wv, 1.0, 0.2, 0.25)
    boil = filt(noise(d), 'low', 140) * (0.6 + 0.4 * np.sin(2 * np.pi * 7 * t)) * 1.4
    mx.add(fade(boil, 0.3, 0.2), wv, 1.0, -0.2, 0.2)
    # copper pipes clank as the bands set
    for i in range(10): mx.add(metal(rng.uniform(180, 420)), wv + 0.3 + i * (d - 0.5) / 10, 0.8, rng.uniform(-0.6, 0.6), 0.4)
    # the valve shriek just before the hit, cut by the breath
    sd = 0.62; ts = T(sd); sh = osc(sweep(1900, 3300, sd) * (1 + 0.01 * np.sin(2 * np.pi * 11 * ts)), sd) * np.minimum(1, ts / 0.1) * 0.22
    sh += vfilt(noise(sd), 'band', sweep(3000, 5500, sd), 6) * 0.25
    mx.add(fade(sh, 0.02, 0.01), hit - 0.68, 1.0, 0.3, 0.3)
    # the blast of steam on the hit
    bl = vfilt(noise(1.6), 'low', sweep(9000, 500, 1.6)) * env_ad(1.6, 0.003, 1.6, 2.6) * 0.8
    mx.add(bl, hit, 1.0, 0, 0.3); mx.add(metal(140, 1.2) * 1.6, hit, 1.0, 0, 0.5)
def f_hangtime(mx, sp, tp):
    b = sp['beats']; wv, gl, hit = b['weave'], b['glimpse'], b['hit']
    span = gl - wv
    # glue strands stretch (a sticky creak) and snap taut (a plucked strand dropping in pitch)
    for k in range(14):
        ts = wv + 0.2 + k * (span * 0.7 / 14); snap = ts + 0.9 * 0.7
        if snap > gl: break
        cd = snap - ts; cr = vfilt(noise(cd), 'band', sweep(300, 1500, cd), 6) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * T(cd))) * np.linspace(0.1, 1, int(cd * SR)) * 0.12
        mx.add(fade(cr, 0.02, 0.01), ts, 1.0, rng.uniform(-0.7, 0.7), 0.2)
        mx.add(pluck(rng.uniform(140, 330), 0.9), snap, 0.75, rng.uniform(-0.6, 0.6), 0.35)
        mx.add(filt(noise(0.01), 'high', 3000) * 0.6, snap, 1.0, 0, 0.2)
    # glass beads chiming in a run down the spine
    for i in range(9): mx.add(glass(midi(83 + [0, 2, 4, 7, 9, 12, 14, 16, 19][i]) * 0.5, 0.7) * 0.8, tp(0.62) + i * 0.06, 0.6, -0.6 + i * 0.15, 0.5)
    # the hit: every strand at once, taut
    for f in (82.4, 110, 164.8, 220): mx.add(pluck(f, 1.6, 0.9), hit, 0.7, rng.uniform(-0.4, 0.4), 0.4)
def f_airmail(mx, sp, tp):
    b = sp['beats']; wv, gl, hit = b['weave'], b['glimpse'], b['hit']
    d = b['out'] - b['fall']; t = T(d)
    # wind: two bands of air gusting, panned round
    for f0, pan in ((420, -0.6), (900, 0.6)):
        fc = f0 * (1 + 0.6 * np.sin(2 * np.pi * 0.37 * t + pan) + 0.3 * np.sin(2 * np.pi * 1.1 * t))
        w = vfilt(noise(d), 'band', fc, 1.2) * (0.4 + 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.6 * t + pan * 2)))
        mx.add(fade(w * 0.45, 0.4, 0.4), b['fall'], 1.0, pan, 0.2)
    # the sails crack as they fill
    for i in range(9):
        at = wv + 0.25 + i * (gl - wv - 0.4) / 9
        for j in range(rng.integers(2, 4)): mx.add(flap(0.18 - j * 0.04), at + j * 0.07, 0.7 - j * 0.2, rng.uniform(-0.6, 0.6), 0.3)
    # a high courier's whistle on the wind
    wd = 1.4; wt = T(wd); wh = osc(midi(88) * (1 + 0.01 * np.sin(2 * np.pi * 6 * wt)), wd) * env_ad(wd, 0.2, wd, 2) * 0.06
    mx.add(fade(wh, 0.2, 0.3), tp(0.7), 1.0, 0.4, 0.8)
    # the hit: a great sail cracks full, a gust
    mx.add(flap(0.35) * 1.4, hit, 1.0, 0, 0.4); mx.add(whoosh(1.2, 200, 2500, 300), hit - 0.1, 0.9, 0, 0.3)
def f_generic(mx, sp, tp):
    b = sp['beats']; wv, gl = b['weave'], b['glimpse']
    for i in range(30): mx.add(thread_tone(rng.choice([76, 78, 79, 83, 88]), 0.6, 0.12), wv + rng.uniform(0, gl - wv), 1.0, rng.uniform(-0.8, 0.8), 0.6)
FORMS = {'brawn': f_brawn, 'onetwo': f_onetwo, 'rush': f_rush, 'uturn': f_uturn, 'hangtime': f_hangtime, 'airmail': f_airmail, 'generic': f_generic}

def main():
    specs = json.loads(subprocess.check_output(['node', '--experimental-strip-types', str(ROOT / 'tools/transform/specs_json.ts')], cwd=ROOT, stderr=subprocess.DEVNULL))
    want = sys.argv[1:]
    done = set()
    for key, sp in specs.items():
        snd = sp['sound']
        if snd in done or (want and snd not in want): continue
        done.add(snd)
        y = render(sp)
        import soundfile as sf
        wav = WAV / f'{snd}.wav'; sf.write(wav, y.T, SR)
        dst = OUT / f'{snd}.mp3'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-af', 'volume=0dB', '-ar', '44100', '-b:a', '160k', str(dst)], check=True)
        print(snd, f'{y.shape[1] / SR:.2f}s', dst.stat().st_size // 1024, 'KB', flush=True)

if __name__ == '__main__': main()
