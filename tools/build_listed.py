"""The grey pins: places we have only listed (no page of their own and no 3D yet), for the map home.

    python tools/build_listed.py places-round-1.csv        -> web/public/data/listed.json

The list has: Type, Name, Village, Taluka, Latitude, Longitude, Checked against, Details, OpenStreetMap link.
A hotel's category is left out on purpose (the register is only our check), and so are the fire stations' phone
numbers: none goes on the site until it has been confirmed. Names keep their spelling: just capitals and
stray spaces are put right, or the official list's name is used where the map's is cut short.
"""
import csv, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KIND = {'Hotel': 'hotel', 'School': 'school', 'College': 'college', 'Church': 'church', 'Bus stand': 'bus', 'Fire station': 'fire'}
NAMES = {'sharanam Green Resort': 'Sharanam Green Resort', 'the HQ': 'The HQ', 'airway public school': 'Airway Public School', 'Soul vacation': 'Soul Vacation',
         'Hidden paradise': 'Hidden Paradise', 'Varanda do mar': 'Varanda do Mar', 'St . Rita’s High School': 'St. Rita’s High School',
         'Mapusa interstate Bus Stand': 'Mapusa Interstate Bus Stand', 'Smt. Chandrabhaga Tukoba Naik (CTN)': 'Chandrabhaga Tukoba Naik High School'}


def inside(lon, lat, ring):
    c, j = False, len(ring) - 1
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i], ring[j]
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1: c = not c
        j = i
    return c


def main(src):
    talukas = json.loads((ROOT / 'tools/goa_talukas.json').read_text('utf-8'))
    sources, places, ids = [], [], set()
    for r in csv.DictReader(open(src, encoding='utf-8-sig')):
        lat, lon, d = float(r['Latitude']), float(r['Longitude']), r['Details'].strip()
        osm = re.fullmatch(r'https://www\.openstreetmap\.org/(node|way|relation)/(\d+)', r['OpenStreetMap link'].strip())
        assert osm, r
        p = {'id': f'osm-{osm[1][0]}{osm[2]}', 'kind': KIND[r['Type']], 'name': NAMES.get(r['Name'], r['Name'].strip()), 'where': ', '.join(x for x in (r['Village'].strip(), r['Taluka'].strip()) if x),
             'at': [round(lat, 6), round(lon, 6)]}
        if p['where'].split(', ')[0] == r['Taluka'].strip(): p['where'] = r['Taluka'].strip()   # (Bicholim, Bicholim)
        if r['Checked against'] not in sources: sources.append(r['Checked against'])
        p['src'] = sources.index(r['Checked against'])
        if m := re.fullmatch(r'Listed as: (.+?),?', d):
            if re.sub(r'\W', '', m[1]).lower() != re.sub(r'\W', '', p['name']).lower(): p['as'] = re.sub(r'\s+', ' ', m[1])
        elif m := re.fullmatch(r'Founded (\d{4})', d): p['year'] = int(m[1])
        elif re.fullmatch(r'Emergency 101 or 112\. Office \d{4}-\d+(?: / \d+)?', d): pass   # (phone numbers: not confirmed)
        elif d and p['kind'] != 'hotel': raise SystemExit(f'new kind of detail: {r}')
        assert p['id'] not in ids, p; ids.add(p['id'])
        t = [k for k, rings in talukas.items() if any(inside(lon, lat, g) for g in rings)]
        if t != [r['Taluka']]: print(f"look: {p['name']}, listed in {r['Taluka']}, stands in {t or 'none'}")
        places.append(p)
    out = ROOT / 'web/public/data/listed.json'
    out.write_text('{"credit":"Positions © OpenStreetMap contributors","sources":' + json.dumps(sources, ensure_ascii=False) + ',"places":[\n'
                   + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in places) + '\n]}\n', encoding='utf-8', newline='\n')
    print(len(places), 'places,', out.stat().st_size, 'bytes')


main(sys.argv[1])
