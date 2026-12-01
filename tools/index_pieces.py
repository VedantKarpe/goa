"""List the pieces of Goa the game can load (web/public/data/goa/index.json): the home one (Panjim) and every piece
built by tools/build_piece.sh, with where it is and what to call it.

    python tools/index_pieces.py
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'web' / 'public' / 'data'
NICE = {'r0c0': 'Panjim', 'r-1c2': 'Mollem', 'r-2c3': 'Dudhsagar', 'r-3c2': 'Sanguem', 'r-4c2': 'Netravali', 'r-1c3': 'Castle Rock', 'r2c1': 'Dodamarg', 'r-4c3': 'Anshi', 'r0c3': 'Chorla Ghat', 'r-5c2': 'Karwar side'}   # what to call a piece when its biggest place is not the best name
out = []
home = json.loads((D / 'panjim.json').read_text(encoding='utf-8'))
out.append({'key': 'r0c0', 'r': 0, 'c': 0, 'name': 'Panjim', 'centre': home['centre'], 'W': home['W'], 'H': home['H']})
for f in sorted((D / 'goa').glob('r*c*.json')):
    d = json.loads(f.read_text(encoding='utf-8'))
    p = d['piece']
    out.append({'key': f.stem, 'r': p['r'], 'c': p['c'], 'name': NICE.get(f.stem) or (d['places'][0][0] if d['places'] else 'Goa'), 'centre': d['centre'], 'W': d['W'], 'H': d['H']})
(D / 'goa' / 'index.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
print(len(out), 'pieces:', ', '.join(f"{p['key']} {p['name']}" for p in out))
