#!/usr/bin/env python3
"""Synthesize the Gate A sound set into audio/*.wav (48 kHz, 16-bit). Everything is generated here from noise and sines:
no recordings, no third-party sounds. Run: python3 -I tools/synth_audio.py (from the repo root). Deterministic (seeded).
"""
import os, sys
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'audio')
rng = np.random.default_rng(42)


def t_(sec):
    return np.arange(int(sec * SR)) / SR


def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos')
    return signal.sosfilt(sos, x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)


def env(n, a, d, shape=4.0):
    e = np.ones(n)
    na = max(1, int(a * SR))
    e[:na] = np.linspace(0, 1, na)
    tail = np.arange(n - na) / SR
    e[na:] = np.exp(-tail * shape / max(d, 1e-3))
    return e


def norm(x, peak=0.89):
    m = np.max(np.abs(x)) + 1e-9
    return x / m * peak


def save(name, x):
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    wavfile.write(os.path.join(OUT, name + '.wav'), SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
    print('wrote', name, f'{len(x) / SR:.2f}s')


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def grains(sec, count, f_lo, f_hi, dur=0.015, start=0.0, spread=None, amp=1.0):
    n = int(sec * SR)
    x = np.zeros(n)
    spread = spread or sec - start
    for _ in range(count):
        p = int((start + rng.random() ** 1.6 * spread) * SR)
        d = int(dur * SR * (0.5 + rng.random()))
        if p + d >= n:
            continue
        g = bp(rng.standard_normal(d), f_lo, f_hi) * np.exp(-np.linspace(0, 6, d))
        x[p:p + d] += g * amp * (0.3 + rng.random())
    return x


def rain(sec=22.0):
    l, r = noise(sec), noise(sec)
    l = hp(lp(l, 9000), 500) * 0.5
    r = hp(lp(r, 9000), 500) * 0.5
    drops = grains(sec, 2600, 1500, 7000, 0.006, amp=1.4)
    patter = lp(noise(sec), 400) * 0.25
    swell = 0.8 + 0.2 * np.sin(2 * np.pi * 0.07 * t_(sec))
    L = (l + drops + patter) * swell
    R = (r + np.roll(drops, 1311) + patter) * swell
    return norm(np.stack([L, R], 1), 0.6)


def sea(sec=22.0):
    t = t_(sec)
    b = np.cumsum(noise(sec)) / 300.0
    b = hp(lp(b, 250), 25)
    wash = bp(noise(sec), 300, 1800) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.11 * t - 1.0)) ** 3
    x = b * (0.7 + 0.3 * np.sin(2 * np.pi * 0.09 * t)) + wash * 0.25
    return norm(x, 0.6)


def thunder(sec=5.5):
    n = int(sec * SR)
    crack = hp(noise(0.12), 800) * env(int(0.12 * SR), 0.002, 0.08)
    rumble = lp(noise(sec), 160, 4) * env(n, 0.15, 3.0, 3.0)
    flutter = lp(np.abs(noise(sec)), 6)
    x = rumble * (0.5 + flutter * 2.0)
    x[:len(crack)] += crack * 0.6
    x += lp(grains(sec, 40, 80, 600, 0.08, 0.05, 1.5), 900) * 0.6
    return norm(x, 0.9)


def hum(sec=1.6):
    t = t_(sec)
    x = np.sin(2 * np.pi * 110 * t) * 0.5 + np.sin(2 * np.pi * 165.4 * t) * 0.3 + np.sin(2 * np.pi * 220.7 * t) * 0.15
    x *= 0.7 + 0.3 * np.sin(2 * np.pi * 7 * t)
    x += bp(noise(sec), 2500, 6000) * 0.05 * (0.5 + 0.5 * np.sin(2 * np.pi * 13 * t))
    e = np.minimum(1, t / 0.25) * np.minimum(1, (sec - t) / 0.4)
    return norm(x * e, 0.7)


def whoosh(sec=0.55):
    n = int(sec * SR)
    x = noise(sec)
    out = np.zeros(n)
    blocks = 24
    for i in range(blocks):
        a, b = i * n // blocks, (i + 1) * n // blocks
        f = 250 * (8 ** (i / blocks))
        out[a:b] = bp(x, f, f * 2.2)[a:b]
    e = np.sin(np.linspace(0, np.pi, n)) ** 2
    return norm(out * e, 0.8)


def form(sec=2.0):
    t = t_(sec)
    n = len(t)
    f0 = 50 * (4 ** np.minimum(t / 1.0, 1.0))
    sweep = np.sin(2 * np.pi * np.cumsum(f0) / SR) * np.minimum(1, t / 1.0) * (t < 1.05)
    swell = bp(noise(sec), 200, 3000) * np.minimum(1, t / 1.0) ** 2 * (t < 1.05)
    grind = lp(grains(sec, 500, 150, 2500, 0.02, 0.2, 1.5), 3000)
    boom = np.zeros(n)
    k = int(1.0 * SR)
    tb = np.arange(n - k) / SR
    boom[k:] = np.sin(2 * np.pi * (45 - 15 * np.minimum(tb / 0.6, 1)) * tb) * np.exp(-tb * 3.5)
    crack = np.zeros(n)
    crack[k:k + int(0.1 * SR)] = hp(noise(0.1), 1200) * env(int(0.1 * SR), 0.001, 0.05)
    x = sweep * 0.35 + swell * 0.35 + grind * 0.5 + boom * 1.0 + crack * 0.7
    return norm(x, 0.95)


def snarl(sec=1.3):
    t = t_(sec)
    pulse = (np.sin(2 * np.pi * 34 * t + 2 * np.sin(2 * np.pi * 3 * t)) > 0.6).astype(float)
    src = lp(pulse, 1200) + noise(sec) * 0.3
    x = bp(src, 300, 520) * 1.0 + bp(src, 800, 1150) * 0.6 + bp(src, 2200, 2800) * 0.2
    x *= 0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 2.5 * t))
    e = np.minimum(1, t / 0.12) * np.minimum(1, (sec - t) / 0.4)
    return norm(x * e, 0.75)


def impact(sec=0.9, big=1.0):
    n = int(sec * SR)
    t = t_(sec)
    thump = np.sin(2 * np.pi * (70 - 30 * np.minimum(t / 0.25, 1)) * t) * np.exp(-t * 7 / big)
    crunch = lp(noise(sec), 3500) * env(n, 0.001, 0.12 * big)
    grit = grains(sec, int(120 * big), 400, 4000, 0.01, 0.02, 0.6 * big)
    return norm(thump * 1.0 + crunch * 0.6 + grit * 0.4, 0.95)


def slam(sec=2.8):
    n = int(sec * SR)
    t = t_(sec)
    sub = np.sin(2 * np.pi * (52 - 26 * np.minimum(t / 0.5, 1)) * t) * np.exp(-t * 2.2)
    crack = hp(noise(sec), 900) * env(n, 0.0005, 0.07)
    body = lp(noise(sec), 1800) * env(n, 0.001, 0.5)
    rubble = lp(grains(sec, 400, 200, 3000, 0.025, 0.05, 1.8, 1.2), 4000)
    pings = np.zeros(n)
    for _ in range(14):
        p = int((0.03 + rng.random() * 1.2) * SR)
        f = 2200 + rng.random() * 4500
        d = n - p
        tt = np.arange(d) / SR
        pings[p:] += np.sin(2 * np.pi * f * tt) * np.exp(-tt * (9 + rng.random() * 8)) * (0.2 + rng.random() * 0.3)
    return norm(sub * 1.1 + crack * 0.7 + body * 0.5 + rubble * 0.6 + pings * 0.25, 0.97)


def crack(sec=1.0):
    n = int(sec * SR)
    x = np.zeros(n)
    for i in range(16):
        p = int((0.0 + i * 0.022 + rng.random() * 0.006) * SR)
        d = n - p
        tt = np.arange(d) / SR
        click = hp(rng.standard_normal(d), 1500) * np.exp(-tt * 80)
        ring = sum(np.sin(2 * np.pi * f * tt) * np.exp(-tt * (14 + 6 * k)) for k, f in enumerate([1800 + rng.random() * 900, 3700 + rng.random() * 1500, 6100]))
        x[p:] += (click * 0.6 + ring * 0.12) * (1.0 - i * 0.03)
    x += lp(grains(sec, 200, 150, 2000, 0.02, 0.0, 0.6, 0.8), 2500)
    return norm(x, 0.9)


def swish(sec=0.35):
    n = int(sec * SR)
    x = noise(sec)
    out = np.zeros(n)
    for i in range(12):
        a, b = i * n // 12, (i + 1) * n // 12
        f = 1800 * (2.5 ** (i / 12))
        out[a:b] = bp(x, f, f * 1.8)[a:b]
    e = env(n, 0.03, 0.15, 3.0)
    return norm(out * e, 0.7)


def seamless(x, fade=0.6):
    """a loop with no seam: the last `fade` seconds are crossfaded into the start and cut off, so the end runs
    straight into the first sample (equal-power fade, no click at the wrap)"""
    L = int(fade * SR)
    out = x[:len(x) - L].copy()
    w = np.sin(np.linspace(0.0, np.pi / 2, L)) ** 2
    if out.ndim == 2:
        w = w[:, None]
    out[:L] = x[:L] * np.sqrt(w) + x[len(x) - L:] * np.sqrt(1.0 - w)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, fn in [('rain', rain), ('sea', sea), ('thunder', thunder), ('hum', hum), ('whoosh', whoosh), ('form', form),
                     ('snarl', snarl), ('impact', impact), ('slam', slam), ('crack', crack), ('swish', swish)]:
        x = fn()
        save(name, seamless(x) if name in ('rain', 'sea') else x)


if __name__ == '__main__':
    sys.exit(main())
