# Surinktus meniu (menus/raw/*.txt) paverčia svetainės failais: data/menus/<key>.json, index.json, dishes.json.
# Žaliavos formatas: antraštės eilutės '# key:', '# name:', '# source: url | pavadinimas' (gali būti kelios),
# '# checked: YYYY-MM-DD', '# places: osmId, osmId', '# note: ...'; skyriai '## Pavadinimas';
# patiekalai 'pavadinimas | kaina | porcija | aprašymas | alergenai' ('-' = nėra).
import re, json, glob, os, statistics, sys, time
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = str(ROOT / 'menus' / 'raw'); OUT = str(ROOT / 'data' / 'menus')
def sent(s):
    s = s.strip()
    if s and s.upper() == s and re.search(r'[A-ZĄČĘĖĮŠŲŪŽ]{3}', s):
        low = s.lower(); i = next((k for k, ch in enumerate(low) if ch.isalpha()), 0)
        s = low[:i] + low[i:i+1].upper() + low[i+1:]
        s = re.sub(r'([„"“])(\w)', lambda m: m.group(1) + m.group(2).upper(), s)  # pavadinimas kabutėse iš didžiosios
    return s
NUM = re.compile(r'(\d{1,4}(?:[.,]\d{1,2})?)')
def price(field):
    f = field.strip()
    if f in ('', '-', '?'): return None, None
    parts = [x.strip() for x in re.split(r'\s+/\s+', f) if x.strip()]
    vals = []
    for p in parts:
        m = NUM.findall(p.replace('€', ' '))
        if not m: continue
        v = float(m[-1].replace(',', '.'))
        label = re.sub(r'[\d.,€]+', '', p).replace('Eur', '').replace('EUR', '').replace('eur', '').strip(' :–-')
        vals.append((label, v))
    if not vals: return None, None
    if len(vals) == 1: return vals[0][1], None
    return None, [{'l': l, 'p': v} for l, v in vals]
MAIN = re.compile(r'karšt|pagrind|kepsn|cepelin|bulvin|žuv|mėsos|pic|pasta|makaron|burger|mėsain|main|wok|ramen|kari|troškin|didžkukul|grill|kebab', re.I)
SKIP = re.compile(r'gėrim|kava|arbat|vyn|alus|alaus|kokteil|sult|vanduo|desert|saldu|padaž|priedai|garnyr', re.I)
def lvl(secs):
    # pagrindinių patiekalų skyrių medianų mediana, kad vienas didelis skyrius (pvz., 14 rūšių cepelinų) neiškreiptų lygio
    meds = [statistics.median(ps) for s in secs if MAIN.search(s['name']) and not re.search(r'užkand|salot|sriub|pusryč', s['name'], re.I) for ps in [[it['p'] for it in s['items'] if it.get('p')]] if ps]
    if not meds: meds = [statistics.median(ps) for s in secs if not SKIP.search(s['name']) for ps in [[it['p'] for it in s['items'] if it.get('p')]] if ps]
    if not meds: return 0
    m = statistics.median(meds)
    return 1 if m < 10 else 2 if m < 18 else 3 if m < 30 else 4
idx = {'t': int(time.time() * 1000), 'menus': {}, 'places': {}}; dishes = []
os.makedirs(OUT, exist_ok=True)
for f in sorted(glob.glob(RAW + '/*.txt')):
    meta = {'sources': []}; secs = []; cur = None; bad = []
    for ln, line in enumerate(open(f, encoding='utf-8'), 1):
        line = line.rstrip('\n').strip()
        if not line: continue
        if line.startswith('## '): cur = {'name': sent(line[3:].strip()), 'items': []}; secs.append(cur); continue
        if line.startswith('# '):
            k, _, v = line[2:].partition(':'); k = k.strip(); v = v.strip()
            if k == 'source': u, _, t = v.partition('|'); meta['sources'].append({'url': u.strip(), 'title': t.strip() or None})
            elif k == 'places': meta['places'] = [x.strip() for x in v.split(',') if x.strip()]
            else: meta[k] = v
            continue
        cols = [c.strip() for c in line.split('|')]
        if len(cols) < 2 or cur is None: bad.append(ln); continue
        cols += ['-'] * (5 - len(cols))
        name, pr, size, desc, alg = cols[:5]
        if meta.get('codes') == 'yes':  # 'A1 - Pavadinimas' -> 'Pavadinimas (A1)'
            m = re.match(r'^([A-Z]{1,2}\d{1,3})\s*[-–]\s*(.+)$', name)
            if m: name = f'{m.group(2).strip()} ({m.group(1)})'
        desc = desc.strip()
        if desc.startswith('(') and desc.endswith(')'): desc = desc[1:-1].strip()
        frm = bool(re.match(r'^\s*nuo\b', pr, re.I)); pr = re.sub(r'^\s*nuo\s*', '', pr, flags=re.I)
        p, pv = price(pr)
        it = {'n': sent(name)}
        if p is not None: it['p'] = round(p, 2)
        if pv: it['pv'] = pv
        if size not in ('', '-'): it['s'] = size
        if desc not in ('', '-') and desc.rstrip('.').lower() != name.lower(): it['d'] = desc
        if alg not in ('', '-'):
            if re.search(r'aštr', alg, re.I): it['hot'] = alg[:1].upper() + alg[1:]
            else: it['a'] = alg
        if frm: it['from'] = True
        if p is None and not pv: it['st'] = 'nc'
        cur['items'].append(it)
    secs = [s for s in secs if s['items']]
    key = meta['key']; items = [it for s in secs for it in s['items']]
    for s in meta['sources']: s['checked'] = meta.get('checked')
    doc = {'id': key, 'name': meta.get('name'), 'sources': meta['sources'], 'checked': meta.get('checked'), 'note': meta.get('note') or None, 'currency': 'EUR', 'sections': secs}
    json.dump(doc, open(f'{OUT}/{key}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    priced = [it for it in items if 'p' in it or 'pv' in it]
    src = meta['sources'][0]['url'] if meta['sources'] else ''
    idx['menus'][key] = {'name': meta.get('name'), 'n': len(items), 'np': len(priced), 'lvl': lvl(secs), 'chk': meta.get('checked'), 'src': re.sub(r'^https?://(www\.)?', '', src).split('/')[0], 'chain': bool(meta.get('chain'))}
    for pid in meta.get('places', []): idx['places'][pid] = key
    for sec in secs:
        for it in sec['items']: dishes.append([key, it['n'], round(it['p'] * 100) if 'p' in it else (round(it['pv'][0]['p'] * 100) if 'pv' in it else None), sec['name']])
    print(f"{key:16} {len(items):4} patiekalų, su kaina {len(priced):4}, lygis {idx['menus'][key]['lvl']}, vietų {len(meta.get('places', []))}" + (f'  NEATPAŽINTOS EILUTĖS: {bad}' if bad else ''))
json.dump(idx, open(f'{OUT}/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(dishes, open(f'{OUT}/dishes.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('meniu:', len(idx['menus']), 'vietų su meniu:', len(idx['places']), 'patiekalų:', len(dishes), 'su kaina:', sum(1 for d in dishes if d[2] is not None))
