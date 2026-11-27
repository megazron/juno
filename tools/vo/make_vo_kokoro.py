#!/usr/bin/env python3
"""Voices for the story lines: Kokoro-82M voicepacks (synthetic voices, Apache-2.0; no real person is cloned),
then ffmpeg for each speaker's colour (pitch, room, the Halcyon P.A. band-pass) and loudness. Writes
public/audio/vo/<id>.mp3. Skips lines whose text has not changed (public/audio/vo/index.json).
(OLD first pass, kept for the A/B and as a CPU fallback; the cast now renders with tools/vo/make_vo.py)
Run through heavy:  ~/bin/heavy ~/beyond-sagittarius/.venv-tts/bin/python tools/vo/make_vo_kokoro.py --force
"""
import json, subprocess, sys, hashlib
from pathlib import Path
import numpy as np, soundfile as sf, torch
from huggingface_hub import hf_hub_download
from kokoro import KModel, KPipeline

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else ROOT / 'public/audio/vo'; OUT.mkdir(parents=True, exist_ok=True)
REPO = 'hexgrad/Kokoro-82M'
# speaker: (voice blend, g2p, speed, ffmpeg filter)
CAST = {
  'juno':    ({'am_puck': 0.7, 'am_echo': 0.3}, 'a', 1.04, 'asetrate=24000*1.06,aresample=24000,atempo=0.943'),
  'mum':     ({'bf_emma': 1.0}, 'b', 0.98, 'anull'),
  'ennis':   ({'bf_isabella': 0.6, 'af_sky': 0.4}, 'b', 0.86, 'aecho=0.8:0.6:60:0.25'),
  'sevh':    ({'af_nicole': 0.6, 'bf_alice': 0.4}, 'b', 0.84, 'asetrate=24000*0.92,aresample=24000,atempo=1.087,aecho=0.8:0.7:90|160:0.3|0.2'),
  'hakka':   ({'af_kore': 0.7, 'bf_emma': 0.3}, 'a', 0.86, 'asetrate=24000*0.88,aresample=24000,atempo=1.136,aecho=0.8:0.5:40:0.2'),
  'ixa':     ({'af_bella': 0.6, 'af_nicole': 0.4}, 'a', 0.92, 'aecho=0.8:0.5:40:0.2'),
  'oreth':   ({'bm_george': 1.0}, 'b', 0.95, 'asetrate=24000*0.94,aresample=24000,atempo=1.064,aecho=0.8:0.5:40:0.2'),
  'brack':   ({'am_michael': 1.0}, 'a', 1.0, 'anull'),
  'corr':    ({'am_onyx': 0.7, 'bm_lewis': 0.3}, 'a', 0.82, 'asetrate=24000*0.86,aresample=24000,atempo=1.163,aecho=0.8:0.6:70:0.3'),
  'halcyon': ({'af_heart': 1.0}, 'a', 0.95, 'highpass=f=500,lowpass=f=3200,aecho=0.8:0.6:120:0.35'),
}
def pack(blend):
  acc = None
  for vid, w in blend.items():
    t = torch.load(hf_hub_download(REPO, f'voices/{vid}.pt'), weights_only=True)
    acc = t * w if acc is None else acc + t * w
  return acc
def main():
  force = '--force' in sys.argv
  lines = json.loads(subprocess.check_output(['node', '--experimental-strip-types', str(ROOT / 'tools/vo/lines.ts')], cwd=ROOT, stderr=subprocess.DEVNULL))
  idx_p = OUT / 'index.json'; idx = json.loads(idx_p.read_text()) if idx_p.exists() else {}
  model = KModel(repo_id=REPO).eval(); pipes = {}; packs = {}
  n = 0
  for l in lines:
    who = l['who']; blend, g2p, speed, filt = CAST[who]
    key = hashlib.sha1(f"{who}|{l['text']}|{json.dumps(CAST[who])}".encode()).hexdigest()[:12]
    dst = OUT / f"{l['id']}.mp3"
    if not force and idx.get(l['id']) == key and dst.exists(): continue
    if g2p not in pipes: pipes[g2p] = KPipeline(lang_code=g2p, repo_id=REPO, model=model)
    if who not in packs: tot = sum(blend.values()); packs[who] = pack({k: v / tot for k, v in blend.items()})
    audio = [a for _, _, a in pipes[g2p](l['text'], voice=packs[who], speed=speed)]
    wav = np.concatenate([a.numpy() if hasattr(a, 'numpy') else a for a in audio])
    tmp = OUT / f"{l['id']}.wav"; sf.write(tmp, wav, 24000)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-af', f'{filt},loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '1', '-b:a', '96k', str(dst)], check=True)
    tmp.unlink(); idx[l['id']] = key; n += 1
    print(l['id'], who, f'{len(wav) / 24000:.1f}s', flush=True)
  idx_p.write_text(json.dumps(idx, indent=1)); print('voiced', n, 'of', len(lines))
if __name__ == '__main__': main()
