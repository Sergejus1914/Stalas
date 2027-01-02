# Sukuria data/cities.json, data/places/<miestas>.json ir data/where.json iš OpenStreetMap (Overpass) atsisiuntimo visai Lietuvai.
# Naudojimas: python3 tools/build_lt.py <serveris> <lt1.json>
# Užklausa: [out:json][timeout:240];area["ISO3166-1"="LT"]["admin_level"="2"]->.a;nwr["amenity"~"^(restaurant|cafe|fast_food|pub|food_court|biergarten|ice_cream)$"]["name"](area.a);out center tags meta;
import json, re, time, math, statistics, collections, unicodedata, os, sys
import pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent
SRC=sys.argv[2] if len(sys.argv)>2 else 'lt1.json'; OUT=str(ROOT/'data')
TG=['name','amenity','cuisine','addr:street','addr:housenumber','addr:city','website','contact:website','phone','contact:phone',
    'opening_hours','diet:vegetarian','diet:vegan','diet:gluten_free','website:menu','menu:url','outdoor_seating','wheelchair',
    'takeaway','contact:facebook','contact:instagram','brand','email','contact:email','reservation','facebook']
ep=sys.argv[1] if len(sys.argv)>1 else 'overpass.private.coffee'
d=json.load(open(SRC,encoding='utf-8'))
base=d['osm3s'].get('timestamp_osm_base','')
def slug(s):
    s=unicodedata.normalize('NFD',s).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
els=[]; seen=set()
for el in d['elements']:
    k=el['type'][0]+str(el['id'])
    if k in seen: continue
    seen.add(k)
    y,x=(el.get('lat'),el.get('lon')) if el['type']=='node' else ((el.get('center') or {}).get('lat'),(el.get('center') or {}).get('lon'))
    if y is None or x is None: continue
    t=el.get('tags',{})
    g={a:t[a].strip() for a in TG if a in t and t[a].strip()}
    if not g.get('name'): continue
    els.append({'i':k,'y':round(y,7),'x':round(x,7),'g':g,'ts':(el.get('timestamp') or '')[:10]})
cnt=collections.Counter(e['g'].get('addr:city') for e in els if e['g'].get('addr:city'))
MIN=10
cities={c for c,n in cnt.items() if n>=MIN}
cen={c:(statistics.median([e['y'] for e in els if e['g'].get('addr:city')==c]),statistics.median([e['x'] for e in els if e['g'].get('addr:city')==c])) for c in cities}
km=lambda a,b:math.hypot((a[1]-b[1])*111.32*math.cos(math.radians((a[0]+b[0])/2)),(a[0]-b[0])*110.57)
BIG={'Vilnius':19,'Kaunas':14,'Klaipėda':12,'Šiauliai':9,'Panevėžys':9}
groups=collections.defaultdict(list)
for e in els:
    c=e['g'].get('addr:city')
    if c in cities: groups[c].append(e); continue
    best=None;bd=1e9
    for cc,ce in cen.items():
        dd=km((e['y'],e['x']),ce)
        if dd<bd: bd=dd;best=cc
    if best and bd<=BIG.get(best,5): groups[best].append(e)
    else: groups['Kitos vietovės'].append(e)
now=int(time.time()*1000)
os.makedirs(OUT+'/places',exist_ok=True)
idx=[]
for c,L in sorted(groups.items(),key=lambda kv:(kv[0]=='Kitos vietovės',-len(kv[1]))):
    s='kitos' if c=='Kitos vietovės' else slug(c)
    L.sort(key=lambda e:e['i'])
    ys=[e['y'] for e in L]; xs=[e['x'] for e in L]
    if c in cen: cy,cx=cen[c]
    else: cy,cx=statistics.median(ys),statistics.median(xs)
    # bounds: 2nd-98th percentile so one far outlier does not zoom the map out
    q=lambda v,p: sorted(v)[min(len(v)-1,max(0,int(p*len(v))))]
    b=[[round(q(ys,.02),4),round(q(xs,.02),4)],[round(q(ys,.98),4),round(q(xs,.98),4)]] if c!='Kitos vietovės' else [[53.9,20.95],[56.45,26.85]]
    data={'t':now,'ep':ep,'base':base,'city':c,'n':len(L),'e':L}
    js=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    open(f'{OUT}/places/{s}.json','w',encoding='utf-8').write(js)
    idx.append({'s':s,'n':c,'c':[round(cy,5),round(cx,5)],'b':b,'k':len(L)})
json.dump({'t':now,'base':base,'ep':ep,'total':len(els),'cities':idx},open(f'{OUT}/cities.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
json.dump({i['s']:[e['i'] for e in groups[i['n'] if i['s']!='kitos' else 'Kitos vietovės']] for i in idx},open(f'{OUT}/where.json','w',encoding='utf-8'),separators=(',',':'))
print('total',len(els),'groups',len(idx))
for i in idx: print(f"{i['s']:16} {i['n']:18} {i['k']:5}  {os.path.getsize(OUT+'/places/'+i['s']+'.json')//1024} KB")
