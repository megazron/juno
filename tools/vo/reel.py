#!/usr/bin/env python3
"""Listening files for the owner (not game assets):
  ab    : OLD (the first Kokoro pass) then NEW (the cast) for region-1 lines, each with a title card -> MP4
  reel  : the voice cast reel: every character and every form saying a line, with a card naming it -> MP4
  ~/bin/heavy ~/bs-voice/.venv-tts2/bin/python tools/vo/reel.py ab|reel OUT.mp4
Cards are drawn with Pillow (this ffmpeg has no drawtext). Audio is the shipped MP3s (or the reel WAVs) as they are.
"""
import json, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]; VO = ROOT / 'public/audio/vo'; WORK = Path.home() / 'juno-vo'
sys.path.insert(0, str(HERE)); import make_vo as mv
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FONT2 = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
NAMES = {'juno': 'JUNO', 'mum': 'ADA (MUM)', 'dad': 'TEO (DAD)', 'pip': 'PIP', 'marlo': 'MARLO', 'sefa': 'SEFA', 'ennis': 'ENNIS',
         'sevh': 'PRIME CONSERVATOR SEVH', 'halcyon': 'HALCYON P.A.', 'corr': 'VARNISH KNIGHT CORR', 'brack': 'FOREMAN BRACK',
         'hakka': 'HAKKA-RU (Ttek mason)', 'ixa': "IXA VARR (Stomat'ri champion)", 'oreth': 'GUILDMASTER ORETH (Brachin)',
         'drink': 'DR. DRINK', 'sable': 'CURATOR SABLE', 'lance': 'FLAGSHIP LANCE', 'saro': 'SARO (Velai courier)',
         'kesh': 'KESH (Rheolite runner)', 'siss': 'SISS (Peripatan line-elder)', 'tiv': 'TIV (Lumm builder)',
         'vae': 'VAE (Ohmn storm-singer)', 'pale': 'PALE (Veilen warden)', 'quill': 'QUILL (Nautari astronomer)',
         'alder': 'ALDER (Rennish time-keeper)', 'pim': 'PIM (Mott marksman)', 'hollen': 'HOLLEN (Tall Folk elder)',
         'ode': 'ODE (Ventari tech-shaman)', 'morrow': 'MORROW (Pharo keeper)'}
FORMS = {'brawn': 'BRAWNSTONE', 'onetwo': '1-2', 'rush': 'RUSH HOUR', 'uturn': 'U-TURN', 'hangtime': 'HANGTIME', 'airmail': 'AIRMAIL',
         'fortify': '4TIFY', 'loophole': 'LOOPHOLE', 'hallpass': 'HALLPASS', 'grounded': 'GROUNDED', 'timelapse': 'TIMELAPSE',
         'pintsize': 'PINTSIZE', 'landmark': 'LANDMARK', 'hotfix': 'HOTFIX', 'spotlight': 'SPOTLIGHT'}


def card(path, title, sub, text, tag=None, col=(57, 255, 136)):
  im = Image.new('RGB', (1280, 720), (8, 12, 10)); d = ImageDraw.Draw(im)
  d.text((80, 90), 'JUNO VOICES (synthetic TTS, not signed off)', font=ImageFont.truetype(FONT2, 26), fill=(120, 140, 130))
  if tag: d.text((80, 160), tag, font=ImageFont.truetype(FONT, 64), fill=(255, 200, 80) if tag.startswith('OLD') else col)
  d.text((80, 270), title, font=ImageFont.truetype(FONT, 56), fill=col)
  d.text((80, 350), sub, font=ImageFont.truetype(FONT2, 28), fill=(170, 190, 180))
  y = 430; words = text.split(); line = ''
  for w in words:
    if len(line + w) > 52: d.text((80, y), line, font=ImageFont.truetype(FONT2, 34), fill=(230, 235, 232)); y += 46; line = ''
    line += w + ' '
  d.text((80, y), line, font=ImageFont.truetype(FONT2, 34), fill=(230, 235, 232)); im.save(path)


def seg(tmp, i, png, audio, pad=0.6):
  out = tmp / f'seg{i:03d}.mp4'
  subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-framerate', '10', '-i', str(png), '-i', str(audio),
                  '-filter_complex', f'[1:a]aresample=48000,aformat=channel_layouts=stereo,apad=pad_dur={pad}[a]', '-map', '0:v', '-map', '[a]',
                  '-shortest', '-c:v', 'libx264', '-tune', 'stillimage', '-crf', '30', '-pix_fmt', 'yuv420p', '-r', '10',
                  '-c:a', 'aac', '-b:a', '128k', str(out)], check=True)
  return out


def join(segs, dst, tmp):
  lst = tmp / 'list.txt'; lst.write_text(''.join(f"file '{s}'\n" for s in segs))
  subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', '-movflags', '+faststart', str(dst)], check=True)


def main():
  what, dst = sys.argv[1], Path(sys.argv[2]); tmp = Path(tempfile.mkdtemp(prefix='jvo_')); segs = []
  lines = {l['id']: l for l in mv.story_lines()}; who = {j['key']: j['who'] for j in mv.jobs()}
  if what == 'ab':
    for k in ['c1', 'c2', 'c3', 'c4', 'c5', 't3', 'a1', 'h1', 'h2', 'i1', 'b1', 'o1', 'o3', 'ch1', 'v1', 'v3', 's2', 's3']:
      l = lines[k]; name = NAMES.get(l['who'], l['who'])
      for tag, src in (('OLD  (first pass: Kokoro)', WORK / 'old' / f'{k}.mp3'), ('NEW  (the cast: Chatterbox + treatment)', VO / f'{k}.mp3')):
        png = tmp / f'{k}_{tag[:3]}.png'; card(png, name + (' as BRAWNSTONE' if k == 't3' else ''), f'line {k}', l['text'], tag)
        segs.append(seg(tmp, len(segs), png, src, 0.7))
  else:
    order = ['juno', 'mum', 'dad', 'pip', 'marlo', 'sefa', 'ennis', 'sevh', 'halcyon', 'brack', 'corr', 'hakka', 'ixa', 'oreth', 'drink', 'sable', 'lance',
             'kesh', 'siss', 'saro', 'tiv', 'vae', 'pale', 'quill', 'alder', 'pim', 'hollen', 'ode', 'morrow']
    first = {}
    for k, l in lines.items():
      if who[k] == l['who']: first.setdefault(l['who'], k)
    for c in order:
      if c in first: src, text = VO / f'{first[c]}.mp3', lines[first[c]]['text']
      else: src, text = WORK / 'reel' / f'{c}.wav', mv.DIR['reel'][c][0].replace('||', '')
      if not Path(src).exists(): continue
      png = tmp / f'p_{c}.png'; card(png, NAMES[c], 'treatment: ' + mv.CAST['speakers'][c]['fx'], text)
      segs.append(seg(tmp, len(segs), png, src))
    man = json.loads((VO / 'forms' / 'index.json').read_text())
    for f, nm in FORMS.items():
      for kind in ('name', 'atk', 'quip', 'hurt'):
        if kind not in man.get(f, {}): continue
        e = man[f][kind][0]; png = tmp / f'f_{f}_{kind}.png'
        card(png, nm, f"Juno as {nm}: {kind}  (treatment: {mv.FORM_FX[f]})", e['text'], col=(45, 255, 176))
        segs.append(seg(tmp, len(segs), png, VO / 'forms' / e['file'], 0.35))
  join(segs, dst, tmp); print(dst, len(segs), 'segments')


if __name__ == '__main__': main()
