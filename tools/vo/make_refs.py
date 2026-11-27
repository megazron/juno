#!/usr/bin/env python3
"""Reference clips for the JUNO cast (tools/vo/cast.json). Each clip is a Kokoro-82M voicepack blend (synthetic,
Apache-2.0) reading a short paragraph, then reshaped with ffmpeg rubberband: pitch in semitones and the formants
(the size of the throat) by a factor, so the clip is a new synthetic identity. Chatterbox conditions on these clips.
Never put a recording of a real person in tools/vo/refs/.
Run through heavy:  ~/bin/heavy ~/beyond-sagittarius/.venv-tts/bin/python tools/vo/make_refs.py [--force] [names...]
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf, torch
from huggingface_hub import hf_hub_download
from kokoro import KModel, KPipeline

HERE = Path(__file__).resolve().parent
REPO = 'hexgrad/Kokoro-82M'; SR = 24000


def pack(blend):
  tot = sum(blend.values()); acc = None
  for vid, w in blend.items():
    t = torch.load(hf_hub_download(REPO, f'voices/{vid}.pt'), weights_only=True) * (w / tot)
    acc = t if acc is None else acc + t
  return acc


def reshape(src, dst, pitch, formant):
  """formant factor F and pitch P semitones: asetrate moves both by F, atempo puts the length back,
  rubberband with formants preserved moves the pitch to P."""
  p = 2 ** (pitch / 12)
  af = f'asetrate={SR}*{formant:.4f},aresample={SR},atempo={1 / formant:.4f},rubberband=pitch={p / formant:.4f}:formant=preserved'
  subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-af', af + ',loudnorm=I=-20:TP=-2', '-ar', str(SR), '-ac', '1', str(dst)], check=True)


def main():
  force = '--force' in sys.argv; only = [a for a in sys.argv[1:] if not a.startswith('--')]
  cast = json.loads((HERE / 'cast.json').read_text())
  out = HERE / 'refs'; out.mkdir(exist_ok=True)
  model = KModel(repo_id=REPO).eval(); pipes = {}
  for name, sp in cast['speakers'].items():
    if only and name not in only: continue
    dst = out / f'{name}.wav'
    if dst.exists() and not force: continue
    r = sp['ref']
    if r['g2p'] not in pipes: pipes[r['g2p']] = KPipeline(lang_code=r['g2p'], repo_id=REPO, model=model)
    parts = [res.audio.cpu().numpy() for res in pipes[r['g2p']](cast['ref_text'][r['text']], voice=pack(r['voice']), speed=r['speed'])]
    raw = out / f'_{name}_raw.wav'; sf.write(raw, np.concatenate(parts).astype(np.float32), SR, subtype='PCM_16')
    reshape(raw, dst, r['pitch'], r['formant']); raw.unlink()
    print(name, f"{sf.info(dst).duration:.1f}s", flush=True)


if __name__ == '__main__': main()
