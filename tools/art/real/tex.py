"""(step 5) baked PNGs -> public/models/<name>_tex/{col,nrm,orm,glow}.webp (+ _1k for the mobile preset)
  ~/.venvs/ehd/bin/python tools/art/real/tex.py RAWDIR name [name ...]"""
import sys, os
from PIL import Image
raw, names = sys.argv[1], sys.argv[2:]
out_root = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'public', 'models')
for n in names:
    src = os.path.join(raw, n + '_tex'); dst = os.path.join(out_root, n + '_tex'); os.makedirs(dst, exist_ok=True)
    tot = 0
    for k in ('col', 'nrm', 'orm', 'glow'):
        im = Image.open(os.path.join(src, k + '.png'))
        im = im.convert('RGBA') if k in ('col', 'glow') else im.convert('RGB')
        for suf, size in (('', None), ('_1k', 1024)):
            j = im if size is None else im.resize((size, size), Image.LANCZOS)
            p = os.path.join(dst, f'{k}{suf}.webp')
            j.save(p, 'WEBP', quality=90 if k == 'nrm' else 86, method=6, exact=True)
            tot += os.path.getsize(p)
    print(f'[tex] {n}: {tot / 1024:.0f} KB')
