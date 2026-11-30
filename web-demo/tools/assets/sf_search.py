# Sketchfab public search (no login): CC-BY / CC0 downloadable models per query, with AI/rip red flags.
import json,sys,time,urllib.request,urllib.parse
UA={"User-Agent":"asset-survey/1.0"}
def get(u):
    for i in range(4):
        try: return json.loads(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read())
        except Exception as e: time.sleep(3*(i+1)); err=e
    raise err
FLAG=('meshy','tripo','luma','rodin','hunyuan','ai generated','ai-generated','generated with ai','csm.ai','kaedim','text to 3d','text-to-3d','image to 3d','ripped','extracted from','game rip','from the game','fortnite','gta','pubg','free fire','bgmi')
out=[]
for q in sys.argv[2:]:
    u="https://api.sketchfab.com/v3/search?"+urllib.parse.urlencode(dict(type='models',q=q,downloadable='true',count=24,sort_by='-likeCount'))
    d=get(u)
    for m in d.get('results',[]):
        lic=(m.get('license') or {}).get('label','')
        if lic not in ('CC Attribution','CC0 Public Domain'): continue
        tags=' '.join(t['name'] for t in m.get('tags',[]))
        desc=(m.get('description') or '')
        txt=(m['name']+' '+tags+' '+desc).lower()
        flags=[f for f in FLAG if f in txt]
        out.append(dict(q=q,uid=m['uid'],name=m['name'],lic=lic,user=m['user']['username'],author=m['user'].get('displayName'),faces=m.get('faceCount'),
          likes=m.get('likeCount'),anim=m.get('animationCount'),url=m['viewerUrl'],flags=flags,created=m.get('publishedAt','')[:10]))
    time.sleep(1)
json.dump(out,open(sys.argv[1],'w'),indent=1)
import collections
seen=collections.Counter()
for r in out:
    seen[r['q']]+=1
    if seen[r['q']]>int(__import__('os').environ.get('TOP','7')): continue
    print(f"{r['q'][:14]:14}|{r['name'][:40]:40}|{r['lic'][:6]}|{r['author'][:18]:18}|{r['faces']}|L{r['likes']}|A{r['anim']}|{','.join(r['flags'])}|{r['uid']}")
