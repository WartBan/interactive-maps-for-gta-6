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
    for fname, fixes in FIXES.items():
        p = os.path.join(ROOT, 'data', 'markers', fname)
        if not os.path.exists(p):
            continue
        d = json.load(open(p, encoding='utf-8'))
        n = 0
        for it in d['items']:
            if it['id'] in fixes:
                apply(it, fixes[it['id']]); n += 1
        json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(fname, 'fixed', n)

if __name__ == '__main__':
    main()
