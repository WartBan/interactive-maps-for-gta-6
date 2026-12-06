"""Documented, source-backed corrections applied on top of the compiled data.
Run after rebuilding any data file:  python -I tools/fix_data.py
Each fix says why. Keep this list short and sourced.
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTPUT_LAG_WEAPONS = {'name': 'Output Lag', 'url': 'https://outputlag.com/guides/gta-6-weapons-keep-guns/'}

FIXES = {
    'unique-weapons.json': {
        # Output Lag: the W-22 is a free gold gun "in Chapter 1" in the Kingfishers' fishing shack.
        'uw-kingfishers-w-22': {'ch1Reachable': True, 'chapter.from': 1, 'add_src': OUTPUT_LAG_WEAPONS},
    },
}

# Items that exist in two layers: keep one copy (the more detailed or better sourced one).
DROP = {
    # Jason's house magazines and the balcony meditation: kept in missables-ch1 (checked deadlines and sources).
    'collectibles.json': ['col-meditation-jasons-house', 'col-magazine-ashes-of-glory-jasons-house', 'col-magazine-lethal-by-design-jasons-house',
                          'col-magazine-orca-jasons-house', 'col-magazine-off-the-hook-jasons-house', 'col-magazine-body-copy-jasons-house'],
    # Kenton's treasure sites: kept in collectibles (one item per dive site).
    'easter-eggs.json': ['sec-kenton-la-noche', 'sec-kenton-etica-laxa', 'sec-kenton-cinco-torres', 'sec-kenton-lujuriosa', 'sec-kenton-santa-sierra',
                     'sec-kenton-belpoint-strait', 'sec-kenton-bobcat-dive-site', 'sec-kenton-ocio-doubloons'],
    # One aggregate entry for the 1010 murals: the five murals are separate items in collectibles.
    'missables.json': ['mis-ch3-1010-murals'],
}
PREFIX_FIXES = {
    # The missables guides put the 1010 murals' deadline at chapter 3 (the Snapmatic post goes away later).
    'collectibles.json': {'col-1010-mural-': {'chapter.to': 3}},
}

def apply(item, fix):
    for k, v in fix.items():
        if k == 'add_src':
            if not any(s.get('url') == v['url'] for s in item.get('src', [])):
                item.setdefault('src', []).insert(0, v)
        elif '.' in k:
            a, b = k.split('.', 1)
            item.setdefault(a, {})[b] = v
        else:
            item[k] = v

def main():
    for fname in sorted(set(FIXES) | set(DROP) | set(PREFIX_FIXES)):
        p = os.path.join(ROOT, 'data', 'markers', fname)
        if not os.path.exists(p):
            continue
        d = json.load(open(p, encoding='utf-8'))
        before = len(d['items'])
        d['items'] = [it for it in d['items'] if it['id'] not in set(DROP.get(fname, []))]
        n = 0
        for it in d['items']:
            if it['id'] in FIXES.get(fname, {}):
                apply(it, FIXES[fname][it['id']]); n += 1
            for pre, fix in PREFIX_FIXES.get(fname, {}).items():
                if it['id'].startswith(pre):
                    apply(it, fix); n += 1
        json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(fname, 'dropped', before - len(d['items']), 'fixed', n)

if __name__ == '__main__':
    main()
