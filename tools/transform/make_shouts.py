#!/usr/bin/env python3
"""The form's shout at the end of each transformation cinematic: Juno's own synthetic voice (the same Kokoro blend as
tools/vo/make_vo.py, no real person cloned), pushed through the body he has just become (ffmpeg: BRAWNSTONE low and
stony, 1-2 doubled, RUSH HOUR glassy, U-TURN through copper pipes, HANGTIME breathy and long, AIRMAIL on the wind).
Original lines: the form's name. Writes public/audio/transform/shout_<voice>.mp3.
Run through heavy:  ~/bin/heavy ~/beyond-sagittarius/.venv-tts/bin/python tools/transform/make_shouts.py
"""
import json, subprocess
from pathlib import Path
import numpy as np, soundfile as sf, torch
from huggingface_hub import hf_hub_download
from kokoro import KModel, KPipeline

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/audio/transform'; OUT.mkdir(parents=True, exist_ok=True)
REPO = 'hexgrad/Kokoro-82M'
JUNO = {'am_puck': 0.7, 'am_echo': 0.3}
# voice key: (what the TTS reads; all-caps words would be spelled out as letters), speed, ffmpeg colour
VOICE = {
  'brawn':    ('Brawnstone!', 0.92, 'asetrate=24000*0.76,aresample=24000,atempo=1.25,bass=g=7:f=120,aecho=0.8:0.7:40|85:0.35|0.25'),
  'onetwo':   ('One, two!', 1.05, 'asetrate=24000*0.95,aresample=24000,atempo=1.05,aecho=0.8:0.7:28:0.55'),
  'rush':     ('Rush hour!', 1.12, 'asetrate=24000*1.03,aresample=24000,atempo=0.97,flanger=delay=1.5:depth=2.5:speed=0.6,highpass=f=140'),
  'uturn':    ('You turn!', 1.0, 'asetrate=24000*0.9,aresample=24000,atempo=1.11,aecho=0.9:0.85:7|11:0.55|0.45,highpass=f=180'),
  'hangtime': ('Hang time!', 0.9, 'asetrate=24000*0.97,aresample=24000,atempo=0.94,aecho=0.8:0.6:140:0.3'),
  'airmail':  ('Air mail!', 0.98, 'highpass=f=220,aecho=0.8:0.55:190|330:0.35|0.22'),
}
def pack(blend):
  acc = None
  for vid, w in blend.items():
    t = torch.load(hf_hub_download(REPO, f'voices/{vid}.pt'), weights_only=True)
    acc = t * w if acc is None else acc + t * w
  return acc
def main():
  specs = json.loads(subprocess.check_output(['node', '--experimental-strip-types', str(ROOT / 'tools/transform/specs_json.ts')], cwd=ROOT, stderr=subprocess.DEVNULL))
  model = KModel(repo_id=REPO).eval(); pipe = KPipeline(lang_code='a', repo_id=REPO, model=model); vp = pack(JUNO)
  for key, sp in specs.items():
    if key.startswith('__'): continue
    v = sp['voice']
    say, speed, filt = VOICE.get(v, (sp['name'].title() + '!', 1.0, 'anull'))
    audio = [a for _, _, a in pipe(say, voice=vp, speed=speed)]
    wav = np.concatenate([a.numpy() if hasattr(a, 'numpy') else a for a in audio])
    tmp = OUT / f'shout_{v}.wav'; sf.write(tmp, wav, 24000)
    dst = OUT / f'shout_{v}.mp3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-af', f'{filt},acompressor=threshold=-20dB:ratio=5:attack=3:release=120,loudnorm=I=-13:TP=-1.0', '-ar', '44100', '-ac', '1', '-b:a', '128k', str(dst)], check=True)
    tmp.unlink(); print(v, say, f'{len(wav) / 24000:.2f}s', flush=True)
if __name__ == '__main__': main()
