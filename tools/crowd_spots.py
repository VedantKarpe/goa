"""Where Goa's people gather, from OpenStreetMap: bus stops, markets, places to eat and drink, churches, temples,
mosques, schools, clinics, banks, taxi stands, shops, and parks and town squares. The game's crowds (web/src/world/crowd.ts) are spread by these,
so the streets are busy where there really is something and empty fields stay empty.

Reads every piece's OSM download (data/goa/*.osm.json.gz) and the home map's (data/goa3.osm.json), and writes
web/public/data/crowd.json: {"k": [kind names], "p": [one list per kind]}, each list the spots of that kind as
latitude, longitude pairs in 1e-5 degrees (about a metre), sorted, each pair the difference from the one before (small
numbers: the file is a quarter the size).
Re-runnable: python tools/crowd_spots.py
"""
import gzip
import math
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KINDS = ['bus', 'market', 'eat', 'church', 'temple', 'mosque', 'school', 'clinic', 'bank', 'taxi', 'shop', 'park']
EAT = {'restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream', 'food_court', 'biergarten'}
CLINIC = {'hospital', 'clinic', 'pharmacy', 'doctors', 'dentist'}
BANK = {'bank', 'atm', 'post_office'}
SCHOOL = {'school', 'college', 'university', 'kindergarten'}


def kind(t):
    a = t.get('amenity')
    if t.get('highway') == 'bus_stop' or t.get('public_transport') == 'platform' or a == 'bus_station':
        return 'bus'
    if a == 'marketplace':
        return 'market'
    if a in EAT:
        return 'eat'
    if a == 'place_of_worship':
        r = t.get('religion')
        return 'church' if r == 'christian' else 'mosque' if r == 'muslim' else 'temple'
    if a in SCHOOL:
        return 'school'
    if a in CLINIC:
        return 'clinic'
    if a in BANK:
        return 'bank'
    if a == 'taxi':
        return 'taxi'
    if 'shop' in t and t['shop'] not in ('vacant', 'no'):
        return 'shop'
    if t.get('leisure') == 'park' or t.get('place') == 'square' or (t.get('highway') == 'pedestrian' and t.get('area') == 'yes'):
        return 'park'
    return None


def where(e):
    if e['type'] == 'node':
        return e['lat'], e['lon']
    if 'center' in e:
        return e['center']['lat'], e['center']['lon']
    g = e.get('geometry')
    if g:
        pts = [p for p in g if p]
        return sum(p['lat'] for p in pts) / len(pts), sum(p['lon'] for p in pts) / len(pts)
    b = e.get('bounds')
    if b:
        return (b['minlat'] + b['maxlat']) / 2, (b['minlon'] + b['maxlon']) / 2
    return None


def inside(e, step=35):
    """A big park or square: a point every `step` metres inside its outline (at most 40), so all of it has people."""
    g = [p for p in e.get('geometry') or [] if p]
    if len(g) < 4 or (g[0]['lat'], g[0]['lon']) != (g[-1]['lat'], g[-1]['lon']):
        return []
    ring = [(p['lat'], p['lon']) for p in g]
    la0, la1 = min(p[0] for p in ring), max(p[0] for p in ring)
    lo0, lo1 = min(p[1] for p in ring), max(p[1] for p in ring)
    dla, dlo = step / 110540, step / (111320 * math.cos(math.radians(la0)))

    def within(la, lo):
        c = False
        for (a, b), (c2, d2) in zip(ring, ring[1:]):
            if (a > la) != (c2 > la) and lo < b + (d2 - b) * (la - a) / (c2 - a):
                c = not c
        return c
    pts, la = [], la0 + dla / 2
    while la < la1:
        lo = lo0 + dlo / 2
        while lo < lo1:
            if within(la, lo):
                pts.append((la, lo))
            lo += dlo
        la += dla
    return pts[::max(1, len(pts) // 40)][:40]


def main():
    files = sorted(glob.glob(os.path.join(ROOT, 'data', 'goa', '*.osm.json.gz'))) + [os.path.join(ROOT, 'data', 'goa3.osm.json')]
    seen, out = set(), []
    for f in files:
        if not os.path.exists(f):
            continue
        d = json.load(gzip.open(f, 'rt', encoding='utf8') if f.endswith('.gz') else open(f, encoding='utf8'))
        for e in d.get('elements', []):
            t = e.get('tags') or {}
            k = kind(t)
            if not k or (e['type'], e['id']) in seen:
                continue
            at = where(e)
            if not at:
                continue
            seen.add((e['type'], e['id']))
            pts = inside(e) if k == 'park' else []
            for la, lo in pts or [at]:
                out.append([KINDS.index(k), round(la, 6), round(lo, 6)])
    out.sort()
    lists = []
    for i in range(len(KINDS)):
        flat, la0, lo0 = [], 0, 0
        for la, lo in sorted((round(p[1] * 1e5), round(p[2] * 1e5)) for p in out if p[0] == i):
            flat += [la - la0, lo - lo0]
            la0, lo0 = la, lo
        lists.append(flat)
    dst = os.path.join(ROOT, 'web', 'public', 'data', 'crowd.json')
    with open(dst, 'w', encoding='utf8', newline='\n') as fh:
        json.dump({'k': KINDS, 'p': lists}, fh, separators=(',', ':'))
    counts = {k: sum(1 for p in out if p[0] == i) for i, k in enumerate(KINDS)}
    print(f'{len(out)} spots -> {os.path.relpath(dst, ROOT)}', counts)


if __name__ == '__main__':
    main()
