"""Links every marker to the same item on GTABoss ("Exact spot" button).

Only LINKS are stored (data/exact-links.json: id -> url + whether it is the item
itself or just its category). No coordinates, pins or pictures are taken.
Matching is by name and place words from GTABoss' public collection pages.

    python tools/build_exact_links.py [cached_index.json]
"""
import html, json, os, re, sys, time, unicodedata, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://www.gtaboss.gg'
UA = {'User-Agent': 'Mozilla/5.0 (fan map link index)'}
CATS = ['1010-murals', 'ahol-street-art', 'book-swaps', 'cocaine-flamingos', 'collectible-cards', 'kentons-treasures',
        'magazines-books-comics', 'meditations', 'unique-playlists', 'waink-curiosities', 'waink-landmarks',
        'waink-no-flusher-tags', 'waink-peewees-billboards', 'waink-sculptures', 'wymans-cars']
# which GTABoss categories can hold an item of each of our layers / kinds
LAYER_CATS = {
    'cards': ['collectible-cards'],
    'flamingos': ['cocaine-flamingos'],
    'waink': ['waink-curiosities', 'waink-landmarks', 'waink-no-flusher-tags', 'waink-peewees-billboards', 'waink-sculptures'],
    'street-art': ['ahol-street-art'],
    'kenton': ['kentons-treasures'],
    'collectibles': ['1010-murals', 'book-swaps', 'magazines-books-comics', 'meditations', 'unique-playlists', 'wymans-cars', 'kentons-treasures'],
    'missables': ['magazines-books-comics', 'meditations'],
}
FALLBACK = {'cards': 'collectible-cards', 'flamingos': 'cocaine-flamingos', 'waink': 'waink-curiosities', 'street-art': 'ahol-street-art',
            'kenton': 'kentons-treasures'}

def fetch_index():
    A = re.compile(r'<a[^>]+href="(/gta-6/map/[a-z0-9\-]+)"[^>]*>(.*?)</a>', re.S)
    out = {}
    for c in CATS:
        s = urllib.request.urlopen(urllib.request.Request(BASE + '/gta-6/collectibles/' + c, headers=UA), timeout=40).read().decode('utf-8', 'replace')
        d = {}
        for href, inner in A.findall(s):
            t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', inner))).strip()
            if href != '/gta-6/map/locations' and (href not in d or len(t) > len(d[href])): d[href] = t
        out[c] = d
        time.sleep(1)
    return out

STOP = set('the a an of on in at by to and or near next behind inside outside top under side corner north south east west map view'.split())
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()
ABBR = {'ct': 'court', 'st': 'street', 'ave': 'avenue', 'av': 'avenue', 'dr': 'drive', 'blvd': 'boulevard', 'rd': 'road', 'pkwy': 'parkway',
        'ln': 'lane', 'pl': 'place', 'hwy': 'highway', 'mt': 'mount', 'nw': 'northwest', 'ne': 'northeast', 'sw': 'southwest', 'se': 'southeast'}
def toks(s): return {ABBR.get(w, w) for w in norm(s).split() if w not in STOP and len(w) > 1}

def label_parts(t):
    t = re.sub(r'^(View on map|Map)\s*:\s*', '', t)
    m = re.match(r'(.*?)\s*\(([^)]*)\)\s*$', t)
    return t

def main():
    cache = sys.argv[1] if len(sys.argv) > 1 else None
    idx = json.load(open(cache, encoding='utf-8')) if cache else fetch_index()
    areas = {a['id']: a['name']['en'] for a in json.load(open(os.path.join(ROOT, 'data', 'areas.json'), encoding='utf-8'))['areas']}
    links, stats = {}, {}
    for layer, cats in LAYER_CATS.items():
        files = [f for f in os.listdir(os.path.join(ROOT, 'data', 'markers')) if f.startswith(layer)] if layer != 'missables' else ['missables-ch1.json']
        items = []
        for f in files:
            items += json.load(open(os.path.join(ROOT, 'data', 'markers', f), encoding='utf-8'))['items']
        cand = [(c, h, label_parts(t)) for c in cats for h, t in idx.get(c, {}).items()]
        used = {}
        for it in items:
            en = it.get('text', {}).get('en', {})
            title, where = en.get('title', ''), en.get('where', '')
            best, second, bh = 0, 0, None
            scored = []
            tt, tw = toks(title), toks(where + ' ' + areas.get(it.get('area'), ''))
            for c, h, lab in cand:
                head = re.sub(r'\s*\(\d+\)$', '', lab.split(',')[0])  # "Body Copy (1)": copy number
                lt, lh = toks(lab), toks(head)
                if layer == 'cards':
                    # name + variant must agree; a label without variant matches a card of that name
                    name = re.sub(r'\s*\(.*\)$', '', title); var = (it.get('variant') or '').lower()
                    lname = re.sub(r'\s*\(.*\)$', '', head); lvar = (re.search(r'\(([^)]*)\)', head) or [None, ''])[1].lower()
                    if norm(name) != norm(lname): continue
                    sc = 3 if (lvar and norm(lvar) == norm(var)) else (1.5 if not lvar else 0)
                elif layer == 'kenton':
                    sc = 3 if norm(it.get('set') or '') and norm(it.get('set') or '') in norm(lab) else 0
                elif layer in ('flamingos', 'street-art'):
                    # the head is just a counter ("Cocaine Flamingo (12)", "Ahol Armchair 3"):
                    # compare the place words after it with our description
                    if layer == 'street-art':
                        noun = norm(head).replace('ahol ', '').split(' ')[0].rstrip('s')
                        ours = norm(it.get('set') or title).split(' ')[0]
                        if not noun or not (ours.startswith(noun) or noun.startswith(ours.rstrip('es').rstrip('s'))): continue
                    place = toks(','.join(lab.split(',')[1:]))
                    if not place: continue
                    sc = 2.2 * len(place & (tw | tt)) / len(place)
                else:
                    head_hit = len(lh & tt) / max(1, len(lh)) if lh else 0
                    if layer == 'missables' and head_hit < .99: continue  # the whole name must match
                    place = toks(','.join(lab.split(',')[1:]))
                    sc = 2 * head_hit + (len(place & tw) / len(place) if place else 0)
                    if norm(title) and norm(title) == norm(head): sc += 3
                scored.append((sc, h))
                if sc > best: best, second, bh = sc, best, h
                elif sc > second: second = sc
            need = 1.5 if layer in ('cards', 'kenton') else (.9 if layer in ('flamingos', 'street-art') else 1.6)
            ok = bh and best >= need and best - second >= .35
            if not ok and layer == 'flamingos' and bh and best >= need:
                # several GTABoss points share the landmark: offer them all (max 3)
                close = sorted({h for sc, h in scored if sc >= need and best - sc < .35})
                if 2 <= len(close) <= 3:
                    links[it['id']] = {'u': [BASE + h for h in close], 'q': 'candidates'}
                    continue
            if ok:
                links[it['id']] = {'u': BASE + bh, 'q': 'site' if layer == 'kenton' else 'item'}
                used[bh] = used.get(bh, 0) + 1
            elif layer in FALLBACK:
                links[it['id']] = {'u': BASE + '/gta-6/map?category=' + FALLBACK[layer], 'q': 'category'}
        # a GTABoss point claimed by several of our items is not reliable for flamingos / art
        for i in [i for i in items if links.get(i['id'], {}).get('q') == 'item']:
            h = links[i['id']]['u'][len(BASE):]
            if used.get(h, 0) > 1 and layer in ('flamingos', 'street-art', 'waink'):
                links[i['id']] = {'u': BASE + '/gta-6/map?category=' + FALLBACK.get(layer, LAYER_CATS[layer][0]), 'q': 'category'}
        n_item = sum(1 for i in items if links.get(i['id'], {}).get('q') in ('item', 'site'))
        n_c = sum(1 for i in items if links.get(i['id'], {}).get('q') == 'candidates')
        stats[layer] = (n_item, len(items), n_c)
    # checked by hand: same thing, different wording
    MANUAL = {'mis-ch1-meditation': '/gta-6/map/meditations-jason-s-house-meditation'}
    for k, h in MANUAL.items():
        if any(h in d for d in idx.values()): links[k] = {'u': BASE + h, 'q': 'item'}
    # unique weapons: their own GTABoss weapon page is already a source of each item
    for it in json.load(open(os.path.join(ROOT, 'data', 'markers', 'unique-weapons.json'), encoding='utf-8'))['items']:
        for s in it.get('src', []):
            if 'gtaboss.gg/gta-6/weapons/' in s.get('url', '') and '/unique-weapons' not in s['url']:
                links[it['id']] = {'u': s['url'], 'q': 'item'}; break
    stats['unique-weapons'] = (sum(1 for k in links if k.startswith('uw-')), 130, 0)
    json.dump({'version': 1, 'site': 'GTABoss', 'note': 'Links only. Matched by name and place words.', 'items': links},
              open(os.path.join(ROOT, 'data', 'exact-links.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    for k, (a, b, c) in stats.items(): print(f'{k}: {a}/{b} exact, {c} with 2-3 candidates')

if __name__ == '__main__':
    main()
