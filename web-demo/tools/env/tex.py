"""Convert an ambientCG 1K-JPG material folder into what the game ships (I wrote this for JUNO's environments):
  public/env/tex/NAME/{col,nrm,orm}.webp (1024) and {col,nrm,orm}_512.webp (mobile and low presets)
  orm = R ambient occlusion, G roughness, B metalness (three reads aoMap.r, roughnessMap.g, metalnessMap.b).
Run: ~/.venvs/ehd/bin/python -I tools/env/tex.py SRC_DIR ASSET_ID OUT_NAME [tint r,g,b]
SRC_DIR is the unzipped download (untrusted data: I only open its JPGs with Pillow)."""
import sys, os, glob
from PIL import Image, ImageChops

src, aid, name = sys.argv[1], sys.argv[2], sys.argv[3]
out = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'env', 'tex', name)
os.makedirs(out, exist_ok=True)

def find(kind):
    f = glob.glob(os.path.join(src, f'{aid}_1K-JPG_{kind}.jpg'))
    return Image.open(f[0]) if f else None

col = find('Color').convert('RGB')
nrm = find('NormalGL').convert('RGB')
rough = find('Roughness'); ao = find('AmbientOcclusion'); met = find('Metalness')
S = col.size
L = lambda im, v: (im.convert('L').resize(S) if im else Image.new('L', S, v))
orm = Image.merge('RGB', (L(ao, 255), L(rough, 200), L(met, 0)))
for size, suf in ((1024, ''), (512, '_512')):
    col.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'col{suf}.webp'), quality=80, method=6)
    nrm.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'nrm{suf}.webp'), quality=88, method=6)
    orm.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'orm{suf}.webp'), quality=80, method=6)
print(name, sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)))
