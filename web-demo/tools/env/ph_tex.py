"""Convert a Poly Haven texture download (2k JPGs: col, nrm (GL), arm) into what the game ships, like tex.py does for
ambientCG: public/env/tex/NAME/{col,nrm,orm}.webp (1024) and _512. Poly Haven's ARM map is already AO/rough/metal in
R/G/B, which is the game's ORM layout. (quality reset, 2026-11-28)
Run: python3 -I tools/env/ph_tex.py (with Pillow) SRC_DIR OUT_NAME
SRC_DIR is the download (untrusted data: I only open its JPGs with Pillow)."""
import sys, os
from PIL import Image

src, name = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'env', 'tex', name)
os.makedirs(out, exist_ok=True)
col = Image.open(os.path.join(src, 'col.jpg')).convert('RGB')
nrm = Image.open(os.path.join(src, 'nrm.jpg')).convert('RGB')
orm = Image.open(os.path.join(src, 'arm.jpg')).convert('RGB')
for size, suf in ((1024, ''), (512, '_512')):
    col.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'col{suf}.webp'), quality=82, method=6)
    nrm.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'nrm{suf}.webp'), quality=88, method=6)
    orm.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'orm{suf}.webp'), quality=82, method=6)
print(name, sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)))
