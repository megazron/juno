#!/usr/bin/env python3
"""JUNO voices: the cast (tools/vo/cast.json) speaks the direction (tools/vo/direction.json) with Chatterbox (MIT) on the
GPU, conditioned on synthetic Kokoro reference clips (tools/vo/refs, make_refs.py). Several takes per line; each take is
scored (Whisper word accuracy, pitch movement so flat robotic reads lose, speaking rate, clipping, noise bursts, stray
gaps) and the best is kept. Then the character's or form's treatment and the room (tools/vo/fx.py), loudness to
-16 LUFS (barks -15) with a -1.5 dBTP ceiling, MP3 into public/audio/vo/.

Stages (each one heavy step):
  ~/bin/heavy ~/bs-voice/.venv-tts2/bin/python tools/vo/make_vo.py render [--only a,b] [--kind lines,variants,barks,reel] [--force]
  ~/bin/heavy ~/bs-voice/.venv-tts2/bin/python tools/vo/make_vo.py treat  [same filters]
Changed a line in src/sim/campaign.ts? Add its direction in direction.json (or it is read as written), then both stages.
Takes and scores: ~/juno-vo/takes/<job>/ (outside the repo); the summary is tools/vo/report.json.
"""
import json, hashlib, re, subprocess, sys, time
from pathlib import Path
import numpy as np, soundfile as sf

HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
OUT = ROOT / 'public/audio/vo'; WORK = Path.home() / 'juno-vo'
CAST = json.loads((HERE / 'cast.json').read_text()); DIR = json.loads((HERE / 'direction.json').read_text())
EMO = DIR['emotions']
LOW = {'calm', 'cold', 'corporate', 'dry', 'tired', 'ominous', 'firm', 'sad', 'warm'}
# how a name is spelled for the model (all caps can be read letter by letter)
SAYS = {'BRAWNSTONE': ['Brawnstone', 'Brawn stone', 'Brawn-stone'], 'RUSH HOUR': ['Rush hour'], 'U-TURN': ['U-turn', 'You turn'],
        'HANGTIME': ['Hang time', 'Hangtime'], 'AIRMAIL': ['Airmail', 'Air mail'], '4TIFY': ['Fortify'], 'LOOPHOLE': ['Loophole'],
        'HALLPASS': ['Hall pass', 'Hallpass'], 'GROUNDED': ['Grounded'], 'TIMELAPSE': ['Time lapse', 'Timelapse'],
        'PINTSIZE': ['Pint size', 'Pintsize', 'Pint-size'], 'LANDMARK': ['Landmark'], 'HOTFIX': ['Hotfix', 'Hot fix'],
        'SPOTLIGHT': ['Spotlight'], 'One, TWO': ['One, two']}
RENDER_VERSION = 3  # bump when the take settings change, so every take renders again
FORM_FX = {k[2:]: v['fx'] for k, v in CAST['speakers'].items() if k.startswith('f_')}


def spoken(t, take=0):
  """the text as the model should read it; a name gets a different spelling per take (the scorer keeps what works)"""
  for k, v in SAYS.items(): t = t.replace(k, v[take % len(v)])
  return t


def story_lines():
  return json.loads(subprocess.check_output(['node', '--experimental-strip-types', str(HERE / 'lines.ts')], cwd=ROOT, stderr=subprocess.DEVNULL))


def jobs():
  """every thing to voice: (key, speaker, say, emo, int, space, gap, out path or None, takes)"""
  out = []
  for l in story_lines():
    d = DIR['lines'].get(l['id'], {})
    sp = d.get('voice', l['who']); say = d.get('say', l['text'])
    out.append(dict(key=l['id'], kind='lines', who=sp, say=say, emo=d.get('emo', 'warm'), int=d.get('int', 0.6),
                    space=d.get('space', 'dry'), gap=d.get('gap', 0.32), fx=CAST['speakers'][sp]['fx'], dst=OUT / f"{l['id']}.mp3", n=4))
    for form in DIR['variants'].get(l['id'], []):
      out.append(dict(out[-1], key=f"{l['id']}.{form}", kind='variants', who=f'f_{form}', fx=FORM_FX[form], dst=OUT / f"{l['id']}.{form}.mp3", n=3))
  for form, bl in DIR['barks'].items():
    if form.startswith('_'): continue
    seen = {}
    for kind, say, emo in bl:
      seen[kind] = seen.get(kind, 0) + 1; name = f'{form}_{kind}' + (f'_{seen[kind]}' if kind in ('atk', 'move', 'heavy') else '')
      out.append(dict(key=f'forms/{name}', kind='barks', bark=kind, form=form, who=f'f_{form}', say=say, emo=emo, int=0.85 if kind in ('name', 'super') else 0.7,
                      space='dry', gap=0.25, fx=FORM_FX[form], dst=OUT / 'forms' / f'{name}.mp3', n=4 if kind in ('name', 'super') else 3, target=-15.0))
  for who, (say, emo) in ((k, v) for k, v in DIR['reel'].items() if not k.startswith('_')):
    out.append(dict(key=f'reel/{who}', kind='reel', who=who, say=say, emo=emo, int=0.65, space='dry', gap=0.35,
                    fx=CAST['speakers'][who]['fx'], dst=WORK / 'reel' / f'{who}.wav', n=3))
  return out


def pick(js):
  only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
  kinds = sys.argv[sys.argv.index('--kind') + 1].split(',') if '--kind' in sys.argv else None
  return [j for j in js if (not kinds or j['kind'] in kinds) and (not only or any(j['key'] == o or j['key'].startswith(o) or j['who'] == o for o in only))]


def jkey(j):
  ref = (HERE / 'refs' / f"{j['who']}.wav").read_bytes()
  return hashlib.sha1(json.dumps([RENDER_VERSION, j['say'], j['emo'], j['int'], j['n'], CAST['speakers'][j['who']]['cb'], EMO[j['emo']]]).encode() + ref).hexdigest()[:12]


# ------------------------------------------------------------------ scoring
def norm_text(t):
  t = t.lower().replace('-', ' ')
  return re.sub(r'\s+', ' ', re.sub(r"[^a-z0-9' ]", ' ', t)).strip()


def cer(a, b):
  a, b = norm_text(a).replace(' ', ''), norm_text(b).replace(' ', '')
  if not a: return 1.0
  prev = list(range(len(b) + 1))
  for i, ca in enumerate(a, 1):
    cur = [i] + [0] * len(b)
    for k, cb in enumerate(b, 1): cur[k] = min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (ca != cb))
    prev = cur
  return prev[-1] / len(a)


def name_miss(name, heard):
  """how badly a made-up name was heard: 0 = right. The whole-line error lets "Dawn Stone" pass for "Brawnstone"
  (2 letters in 10), so the name is checked by itself: the closest stretch of what Whisper heard must be within 12% of
  the letters and start on the same letter."""
  a = norm_text(name).replace(' ', ''); h = norm_text(heard).replace(' ', '')
  if not a: return 0.0
  best = (1.0, '')
  for n in range(max(1, len(a) - 2), len(a) + 3):
    for i in range(0, max(1, len(h) - n + 1)):
      w = h[i:i + n]; prev = list(range(len(w) + 1))
      for x, ca in enumerate(a, 1):
        cur = [x] + [0] * len(w)
        for k, cb in enumerate(w, 1): cur[k] = min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (ca != cb))
        prev = cur
      d = prev[-1] / len(a)
      if d < best[0]: best = (d, w)
  d, w = best
  return 1.0 if (d > 0.12 or not w or w[0] != a[0]) else d


def syllables(t):
  return max(1, sum(len(re.findall(r'[aeiouy]+', w)) or 1 for w in norm_text(t).split()))


def measure(wav, sr, text, emo, asr, names=()):
  import librosa
  segs, _ = asr.transcribe(wav.astype(np.float32) if sr == 16000 else librosa.resample(wav, orig_sr=sr, target_sr=16000).astype(np.float32), language='en', beam_size=3)
  heard = ' '.join(s.text for s in segs).strip()
  c = cer(text, heard); nm = max([name_miss(n, heard) for n in names] or [0.0])
  f0, vflag, _ = librosa.pyin(wav, fmin=55, fmax=700, sr=sr, frame_length=1024, hop_length=256)
  v = f0[vflag & np.isfinite(f0)] if f0 is not None else np.array([])
  st = 12 * np.log2(v / np.median(v)) if len(v) > 8 else np.zeros(1)
  f0std = float(np.std(st)); f0range = float(np.percentile(st, 95) - np.percentile(st, 5)) if len(v) > 8 else 0.0
  rms = librosa.feature.rms(y=wav, frame_length=1024, hop_length=256)[0]; act = rms > 0.1 * rms.max()
  speech_s = act.sum() * 256 / sr; rate = syllables(text) / max(speech_s, 0.2)
  flat = librosa.feature.spectral_flatness(y=wav, n_fft=1024, hop_length=256)[0]
  noisy = float(np.mean(flat[act] > 0.35)) if act.any() else 1.0
  # stray gaps inside a take (directed pauses are added between takes, so a long hole here is the model stalling)
  holes = 0; run = 0
  for a in act:
    run = 0 if a else run + 1
    if run == int(0.75 * sr / 256): holes += 1
  clip = float(np.mean(np.abs(wav) > 0.985))
  lo, hi = (1.2, 4.5) if emo in LOW else (2.0, 7.5)
  pen = dict(words=4 * c, name=3 * nm, flat=max(0, lo - f0std) * 1.5, wobble=max(0, f0std - hi) * 0.4,
             rate=max(0, 2.6 - rate) * 0.5 + max(0, rate - 7.0) * 0.5, noise=noisy * 4, holes=holes * 0.6, clip=clip * 50)
  return dict(heard=heard, cer=round(c, 3), f0std=round(f0std, 2), f0range=round(f0range, 1), rate=round(rate, 2),
              noisy=round(noisy, 3), holes=holes, clip=round(clip, 4), pen={k: round(v, 3) for k, v in pen.items()},
              score=round(-sum(pen.values()), 3), name_miss=round(nm, 3), ok=c <= 0.25 and nm < 1.0)


def trim(w, sr):
  e = np.convolve(np.abs(w), np.ones(240) / 240, 'same'); idx = np.where(e > 0.02 * e.max())[0]
  if not len(idx): return w
  return w[max(0, idx[0] - int(0.04 * sr)):min(len(w), idx[-1] + int(0.09 * sr))]


# ------------------------------------------------------------------ render
def render(js):
  import torch
  from chatterbox.tts import ChatterboxTTS
  from faster_whisper import WhisperModel
  dev = 'cuda' if torch.cuda.is_available() else 'cpu'
  # the GPU has 4 GB and other agents render voices too: wait (up to 20 min) for room for Chatterbox (~3 GB)
  for i in range(120):
    free = int((subprocess.run(['nvidia-smi', '--query-gpu=memory.free', '--format=csv,noheader,nounits'], capture_output=True, text=True).stdout.split() or ['0'])[0])
    if free >= 3200: break
    if i == 0: print(f'[vo] waiting for GPU memory ({free} MiB free)', flush=True)
    time.sleep(10)
  else: print('[vo] GPU still busy, rendering on the CPU (slow)', flush=True); dev = 'cpu'
  model = ChatterboxTTS.from_pretrained(dev); sr = model.sr
  asr = WhisperModel('small', device='cpu', compute_type='int8')
  force = '--force' in sys.argv; cur = None; t0 = time.time(); done = 0
  for j in sorted(js, key=lambda j: j['who']):
    d = WORK / 'takes' / j['key']; d.mkdir(parents=True, exist_ok=True); k = jkey(j)
    sj = d / 'scores.json'
    if not force and sj.exists() and json.loads(sj.read_text()).get('key') == k: continue
    if cur != j['who']:
      model.prepare_conditionals(str(HERE / 'refs' / f"{j['who']}.wav")); cur = j['who']
    ex0, cfg0, temp0 = EMO[j['emo']]; scale, cfgs, temps = CAST['speakers'][j['who']]['cb']
    takes = []
    for t in range(j['n'] + 2):
      say = spoken(j['say'], t); parts = [p.strip() for p in say.split('||') if p.strip()]
      if t >= j['n'] and any(x['ok'] for x in takes): break  # two extra takes only if none passed
      jit = [1.0, 0.85, 1.15, 0.95, 1.05, 0.9][t]
      # Chatterbox goes unstable above about 1.0 (made-up words, squeals), worse on very short lines
      short = len(norm_text(say).split()) <= 3
      ex = float(np.clip(ex0 * scale * (0.7 + 0.5 * j['int']) * jit, 0.25, 0.8 if short else 1.0))
      cfg = float(np.clip((cfg0 + cfgs) / 2 - (0.05 if ex > 0.9 else 0), 0.2, 0.7))
      temp = float(np.clip((temp0 + temps) / 2 + [0, 0.05, -0.05, 0.08, 0.02, -0.03][t], 0.5, 1.0))
      seed = int(hashlib.sha1(f"{j['key']}|{t}".encode()).hexdigest()[:8], 16)
      torch.manual_seed(seed); np.random.seed(seed % 2 ** 31)
      pieces = []
      for p in parts:
        w = model.generate(p, exaggeration=ex, cfg_weight=cfg, temperature=temp)[0].cpu().numpy()
        pieces += [trim(w, sr), np.zeros(int(j['gap'] * sr))]
      wav = np.concatenate(pieces[:-1]).astype(np.float32)
      m = measure(wav, sr, say.replace('||', ' '), j['emo'], asr, [v[t % len(v)] for k, v in SAYS.items() if k in j['say']])
      m.update(said=say, take=t, exaggeration=round(ex, 3), cfg=round(cfg, 3), temperature=round(temp, 3), seed=seed, secs=round(len(wav) / sr, 2))
      sf.write(d / f'take{t}.wav', wav, sr); takes.append(m)
    ok = [x for x in takes if x['ok']] or takes
    best = max(ok, key=lambda x: x['score'])
    (WORK / 'best').mkdir(exist_ok=True)
    src = d / f"take{best['take']}.wav"; dst = WORK / 'best' / (j['key'].replace('/', '__') + '.wav')
    dst.write_bytes(src.read_bytes())
    sj.write_text(json.dumps(dict(key=k, job={x: j[x] for x in ('key', 'who', 'say', 'emo', 'int', 'space', 'fx')}, best=best['take'], takes=takes), indent=1))
    done += 1
    print(f"{j['key']:<22} {j['who']:<12} take {best['take']} of {len(takes)} cer {best['cer']} f0sd {best['f0std']} rate {best['rate']} score {best['score']}  [{time.time() - t0:.0f}s]", flush=True)
  print('rendered', done, 'jobs')


# ------------------------------------------------------------------ treat
def treat(js):
  sys.path.insert(0, str(HERE)); import fx
  import pyloudnorm as pyln
  meter = pyln.Meter(fx.SR); rep_p = HERE / 'report.json'
  rep = json.loads(rep_p.read_text()) if rep_p.exists() else {}
  manifest = {}
  for j in js:
    name = j['key'].replace('/', '__') + '.wav'
    human = HERE / 'human' / name  # an actor's select (48 kHz WAV, dry) wins over the synthetic take
    src = human if human.exists() else WORK / 'best' / name
    if not src.exists(): print('no take yet:', j['key']); continue
    x, sr = sf.read(src)
    y, raw_l = fx.treat(x, j['fx'], j['space'], j.get('target', -16.0), sr=sr)
    j['dst'].parent.mkdir(parents=True, exist_ok=True)
    tmp = j['dst'].with_suffix('.tmp.wav'); sf.write(tmp, y.astype(np.float32), fx.SR, subtype='PCM_24')
    if j['dst'].suffix == '.mp3':
      subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-ar', '44100', '-ac', '1', '-b:a', '112k', str(j['dst'])], check=True); tmp.unlink()
    else: tmp.replace(j['dst'])
    yy = np.pad(y, (0, max(0, int(0.5 * fx.SR) - len(y))))
    from scipy import signal as ss
    tp = 20 * np.log10(np.abs(ss.resample_poly(y, 4, 1)).max() + 1e-9)
    if human.exists(): sc = dict(best='human', takes=[dict(take='human', cer=None, heard='', f0std=None, rate=None, score=None)])
    else: sc = json.loads((WORK / 'takes' / j['key'] / 'scores.json').read_text())
    b = sc['takes'][[t['take'] for t in sc['takes']].index(sc['best'])]
    rep[j['key']] = dict(who=j['who'], fx=j['fx'], space=j['space'], secs=round(len(y) / fx.SR, 2), lufs=round(meter.integrated_loudness(yy), 1),
                         true_peak_db=round(float(tp), 1), take=sc['best'], takes=len(sc['takes']), cer=b['cer'], heard=b['heard'],
                         f0std=b['f0std'], rate=b['rate'], score=b['score'])
    print(f"{j['key']:<22} {j['fx']:<11} {rep[j['key']]['secs']}s {rep[j['key']]['lufs']} LUFS TP {rep[j['key']]['true_peak_db']}", flush=True)
  for j in jobs():  # the bark manifest lists every bark on disk, whatever this run filtered
    if j['kind'] == 'barks' and j['dst'].exists():
      manifest.setdefault(j['form'], {}).setdefault(j['bark'], []).append(dict(file=j['dst'].name, text=j['say']))
  if manifest: (OUT / 'forms' / 'index.json').write_text(json.dumps(manifest, indent=1))
  rep_p.write_text(json.dumps(dict(sorted(rep.items())), indent=1))


if __name__ == '__main__':
  js = pick(jobs())
  {'render': render, 'treat': treat}[sys.argv[1]](js)
