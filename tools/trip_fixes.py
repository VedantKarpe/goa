"""Hand fixes for day-trip maps, where the map data is coarse (run by tools/build_trip.sh after building NAME).
Selaulim: open the lake up to the round spillway (it stands in the water, measured on satellite imagery)."""
import json, math, sys
name = sys.argv[1]; f = f'web/public/data/maps/{name}.json'
d = json.load(open(f, encoding='utf-8'))
if name == 'selaulim':
    T = d['tile']; clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(clat)); ky = 110540
    w = lambda la, lo: ((lo - clon) * kx + d['W'] * T / 2, (clat - la) * ky + d['H'] * T / 2)
    jx, jz = w(15.212669, 74.178743); ex, ez = w(15.212576, 74.179119); L = math.hypot(ex - jx, ez - jz); ux, uz = (ex - jx) / L, (ez - jz) / L
    rows = [list(r) for r in d['rows']]
    for y in range(int(ez / T) - 8, int(ez / T) + 9):
        for x in range(int(ex / T) - 8, int(ex / T) + 9):
            cx, cz = (x + .5) * T, (y + .5) * T
            if math.hypot(cx - ex, cz - ez) < 130 and (cx - jx) * ux + (cz - jz) * uz > 8: rows[y][x] = 'W'
    d['rows'] = [''.join(r) for r in rows]
json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
