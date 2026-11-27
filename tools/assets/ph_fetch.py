# Poly Haven (CC0) glTF fetcher: name list -> OUT/name/{name.gltf,bin,textures}, plus info json (authors, polycount).
import json,sys,urllib.request,pathlib,concurrent.futures as cf
UA={"User-Agent":"asset-fetch/1.0"}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=300).read()
root=pathlib.Path(sys.argv[1]); res=sys.argv[2]
def fetch(a):
    info=json.loads(get('https://api.polyhaven.com/info/'+a))
    d=json.loads(get('https://api.polyhaven.com/files/'+a))
    r=res if res in d['gltf'] else sorted(d['gltf'])[0]
    g=d['gltf'][r]['gltf']; out=root/a; out.mkdir(parents=True,exist_ok=True)
    (out/'info.json').write_text(json.dumps(dict(name=info.get('name'),authors=info.get('authors'),polycount=info.get('polycount'),dimensions=info.get('dimensions'),res=r)))
    (out/f'{a}.gltf').write_bytes(get(g['url']))
    for rel,v in g['include'].items():
        p=out/rel
        if not p.exists() or p.stat().st_size!=v['size']:
            p.parent.mkdir(parents=True,exist_ok=True); p.write_bytes(get(v['url']))
    return a
with cf.ThreadPoolExecutor(4) as ex:
    for r in ex.map(fetch,sys.argv[3:]): print('ok',r,flush=True)
