"""Fetch Poly Haven (CC0) textures as 2k JPGs: OUT/NAME/{col,nrm,arm}.jpg + info.json, ready for ph_tex.py.
Run: python3 -I tools/env/ph_tex_fetch.py OUT_DIR NAME [NAME ...]"""
import json, sys, urllib.request, pathlib
UA = {'User-Agent': 'asset-fetch/1.0'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=300).read()
root = pathlib.Path(sys.argv[1])
for a in sys.argv[2:]:
    out = root / a; out.mkdir(parents=True, exist_ok=True)
    info = json.loads(get('https://api.polyhaven.com/info/' + a)); f = json.loads(get('https://api.polyhaven.com/files/' + a))
    (out / 'info.json').write_text(json.dumps(dict(name=info.get('name'), authors=info.get('authors'), dims=info.get('dimensions'))))
    for k, n in (('Diffuse', 'col'), ('nor_gl', 'nrm'), ('arm', 'arm')):
        (out / f'{n}.jpg').write_bytes(get(f[k]['2k']['jpg']['url']))
    print('ok', a, flush=True)
