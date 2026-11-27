#!/usr/bin/env python3
"""Compare the TTS options on the machine on the same region-1 lines: the OLD Kokoro pass (~/juno-vo/old), Chatterbox
(the takes make_vo.py picked) and Chatterbox-Turbo (rendered here with the same reference clips). Measures are the same
as make_vo.py: Whisper character error, pitch movement (F0 spread in semitones), speaking rate, plus GPU speed for Turbo.
None of these is naturalness; the owner's ears are. Writes tools/vo/bench.json.
  ~/bin/heavy ~/bs-voice/.venv-tts2/bin/python tools/vo/bench.py
"""
import json, sys, time
from pathlib import Path
import numpy as np, soundfile as sf, librosa
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE))
import make_vo as mv

LINES = ['c2', 'c4', 'c5', 't2', 'd2', 'h1', 'i1', 'b1', 'o3', 's2', 's3', 'v1']


def main():
  import torch
  from faster_whisper import WhisperModel
  from chatterbox.tts_turbo import ChatterboxTurboTTS
  asr = WhisperModel('small', device='cpu', compute_type='int8')
  js = {j['key']: j for j in mv.jobs() if j['kind'] == 'lines'}
  turbo = ChatterboxTurboTTS.from_pretrained('cuda'); out = {}
  tdir = mv.WORK / 'bench_turbo'; tdir.mkdir(parents=True, exist_ok=True)
  for k in LINES:
    j = js[k]; say = mv.spoken(j['say']).replace('||', ' '); row = {}
    old, sr = librosa.load(mv.WORK / 'old' / f'{k}.mp3', sr=24000)
    row['kokoro_old'] = mv.measure(old, 24000, say, j['emo'], asr)
    new, sr = sf.read(mv.WORK / 'best' / f'{k}.wav')
    row['chatterbox'] = mv.measure(new.astype(np.float32), sr, say, j['emo'], asr)
    torch.manual_seed(1); t0 = time.time()
    w = turbo.generate(say, audio_prompt_path=str(HERE / 'refs' / f"{j['who']}.wav"), temperature=0.8)[0].cpu().numpy()
    dt = time.time() - t0; sf.write(tdir / f'{k}.wav', w, turbo.sr)
    row['turbo'] = mv.measure(w.astype(np.float32), turbo.sr, say, j['emo'], asr); row['turbo']['rtf'] = round(dt / (len(w) / turbo.sr), 2)
    for v in row.values(): v.pop('pen', None)
    out[k] = row
    print(k, {s: (r['cer'], r['f0std'], r['rate']) for s, r in row.items()}, flush=True)
  summ = {s: {m: round(float(np.mean([out[k][s][m] for k in out])), 3) for m in ('cer', 'f0std', 'f0range', 'rate', 'noisy')} for s in ('kokoro_old', 'chatterbox', 'turbo')}
  (HERE / 'bench.json').write_text(json.dumps(dict(summary=summ, lines=out), indent=1)); print(json.dumps(summ, indent=1))


if __name__ == '__main__': main()
