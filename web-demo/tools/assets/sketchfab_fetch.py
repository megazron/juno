# Download Sketchfab models that are CC-BY or CC0 (refuses anything else), with the attribution record.
# Sketchfab only serves downloads to a logged-in account: make a free account, copy the API token from
# https://sketchfab.com/settings/password (API token), then:
#   SKETCHFAB_TOKEN=... python3 -I tools/assets/sketchfab_fetch.py OUT_DIR UID [UID ...]
# Each model lands in OUT_DIR/UID/ (the glTF zip unpacked) with meta.json (name, author, URL, licence, faces).
# Check the model page by eye before using it: the licence can be wrong when someone re-uploads another person's
# work or an AI-generated mesh (docs/ASSET_SOURCES.md, "red flags").
import json, os, sys, time, urllib.request, zipfile, io, pathlib

TOKEN = os.environ.get('SKETCHFAB_TOKEN')
OK = {'CC Attribution', 'CC0 Public Domain'}

def get(url, auth=False):
    h = {'User-Agent': 'asset-fetch/1.0'}
    if auth: h['Authorization'] = 'Token ' + TOKEN
    return urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=300).read()

def main():
    if not TOKEN: sys.exit('set SKETCHFAB_TOKEN (a free Sketchfab account; Settings > Password & API)')
    out = pathlib.Path(sys.argv[1])
    for uid in sys.argv[2:]:
        m = json.loads(get(f'https://api.sketchfab.com/v3/models/{uid}'))
        lic = (m.get('license') or {}).get('label', '')
        if lic not in OK: print('SKIP', uid, m.get('name'), 'licence:', lic); continue
        d = json.loads(get(f'https://api.sketchfab.com/v3/models/{uid}/download', auth=True))
        z = zipfile.ZipFile(io.BytesIO(get(d['gltf']['url'])))
        dst = out / uid; dst.mkdir(parents=True, exist_ok=True)
        for n in z.namelist():
            p = (dst / n).resolve()
            if not str(p).startswith(str(dst.resolve())): continue  # no paths outside the folder
            if n.endswith('/'): p.mkdir(parents=True, exist_ok=True); continue
            p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(z.read(n))
        meta = dict(uid=uid, name=m['name'], author=m['user'].get('displayName'), username=m['user']['username'],
                    url=m['viewerUrl'], licence=lic, licence_url=(m.get('license') or {}).get('url'),
                    faces=m.get('faceCount'), fetched=time.strftime('%Y-%m-%d'),
                    attribution=f"\"{m['name']}\" by {m['user'].get('displayName')} ({m['viewerUrl']}), licensed under {lic}")
        (dst / 'meta.json').write_text(json.dumps(meta, indent=1))
        print('ok', uid, m['name'], lic)
        time.sleep(1)

main()
