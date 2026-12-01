"""Build the Water theme (Goa's waterfalls, springs and lakes) for the game.

    python tools/fetch_water.py     # once: data/goa.water.osm.json from OpenStreetMap
    python tools/build_water.py     # -> web/public/data/themes/water.json

Where each place is comes from OpenStreetMap (its outline's centre and size); what is said about it is written here.
Only places listed in PICK go in. The game finds a place once the child comes within `r` metres of `at`.
"""
import json, math, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
els = json.loads((ROOT / 'data' / 'goa.water.osm.json').read_text(encoding='utf-8'))['elements']

# name in OSM -> (id, kind, taluka, a line in the game's voice, facts). kind: fall | spring | lake
PICK = {
    # on the home map (Panjim and round it)
    'Boca Da Vaca Spring': ('bocadavaca', 'spring', 'Tiswadi · Panjim',
        'The old spring under Altinho hill. Before taps, half of Panjim filled its pots here, baba.',
        ['Boca da Vaca is Portuguese for "cow\'s mouth": the water ran out of a spout.',
         'Fontainhas, the old quarter next door, takes its name from springs like this one (fontainha means a little fountain).']),
    'Mala Lake': ('malalake', 'lake', 'Tiswadi · Panjim',
        'A quiet lake in Mala, right in the city, under the Maruti temple hill.',
        ['Mala sits between Altinho hill and the Ourém creek, one of Panjim\'s oldest neighbourhoods.',
         'Lakes like this one collect the rain that runs off the laterite hill above.']),
    'Bondvol Lake': ('bondvol', 'lake', 'Tiswadi · Santa Cruz',
        'Santa Cruz\'s lake, in the middle of the fields. Sit quietly and the egrets come back.',
        ['Village lakes like Bondvol once watered the paddy fields round them.',
         'In winter, birds that fly down from the north stop at Goa\'s lakes and wetlands.']),
    'Toyaar Lake': ('toyaar', 'lake', 'Tiswadi · Chimbel',
        'Chimbel\'s lake, a proper wetland. The village guards it like family silver.',
        ['A wetland is land that stays wet most of the year: reeds, frogs, fish and the birds that eat them.',
         'Wetlands soak up the monsoon rain like a sponge and let it out slowly, so the wells stay full.']),
    'Shirent Waterfall': ('shirent', 'fall', 'Tiswadi',
        'A monsoon waterfall over the red laterite rock, close to the city. Come in July, it\'s running full.',
        ['Most of Goa\'s small waterfalls run only in the monsoon (June to September) and are dry by summer.',
         'Laterite, the red stone of Goa\'s hills and old houses, is soft enough to cut but water slowly carves it.']),
    'Pilerne Lake': ('pilerne', 'lake', 'Bardez · Pilerne',
        'Pilerne\'s lake, below the hill. Evening time, the whole sky sits in it.',
        ['Tollem is the Konkani word for a lake or pond: many Goan lakes are called so-and-so tollem.']),
    # on the Selaulim day-trip map
    'Salaulim Reservoir': ('salaulim', 'lake', 'Sanguem',
        'The big lake behind Salaulim Dam. Half of South Goa drinks this water, men!',
        ['The dam on the Salaulim river was built for drinking water and for the fields of South Goa.',
         'The round spillway lets the lake pour over its rim in the monsoon: a ring of white water.']),
    # elsewhere in Goa (not on the map yet)
    'Dudhsagar Falls': ('dudhsagar', 'fall', 'Sanguem · Goa–Karnataka border',
        'The king of them all. In the monsoon it looks like milk pouring down the mountain.',
        ['About 310 m tall, falling in four steps: one of the tallest waterfalls in India.',
         'Dudhsagar means "sea of milk". The railway line crosses right in front of it.',
         'It is on the Mandovi, the same river that flows past Panjim, inside the Bhagwan Mahavir sanctuary.']),
    'Tambdi Surla waterfall': ('tambdisurla', 'fall', 'Dharbandora · Tambdi Surla',
        'A forest waterfall near the oldest temple in Goa. Two sights, one trip.',
        ['The Mahadev temple at Tambdi Surla, of black basalt, was built around the 12th–13th century in the Kadamba time.',
         'It survived because it is hidden deep in the forest at the foot of the ghats.']),
    'Harvalem Waterfall': ('harvalem', 'fall', 'Bicholim · Sanquelim',
        'Arvalem falls, with the Rudreshwar temple right beside. Easy to reach, no trek.',
        ['Close by are the Arvalem caves, rock-cut caves carved out of laterite long ago.',
         'Families come to the Rudreshwar temple here for the last rites of their elders.']),
    'Savari Waterfalls': ('savari', 'fall', 'Sanguem · Netravali',
        'Deep in the Netravali forest, a pool to sit beside. Go with a local guide.',
        ['Netravali Wildlife Sanctuary is on the Western Ghats, one of the richest forests on earth.']),
    'Mainapi Waterfall': ('mainapi', 'fall', 'Sanguem · Netravali',
        'A proper forest trek to reach it, through streams and boulders. Worth every step.',
        ['The Western Ghats are older than the Himalayas, and full of plants and animals found nowhere else.']),
    'Bamanbudo Waterfall': ('bamanbudo', 'fall', 'Sanguem · Netravali',
        'A small waterfall just by the road. Stop the bike, wet your feet, carry on.',
        ['It flows only after the rains: by April it is down to a trickle.']),
    'Surla Waterfalls': ('surla', 'fall', 'Sattari · Surla',
        'Way up in Sattari, near the Karnataka border. Cold water, green everywhere.',
        ['Sattari is Goa\'s most forested taluka, with the Mhadei sanctuary in its hills.']),
    'Kesarvale Spring': ('kesarval', 'spring', 'South Goa · Verna',
        'Kesarval spring. People say the water cures aches. Try it, what\'s to lose?',
        ['Springs come from rain that soaks into the hill and comes out lower down, filtered by the rock.']),
    'Budbudyanche Taley': ('budbudyanche', 'lake', 'Sanguem · Netravali',
        'The bubble lake! Clap your hands and bubbles come up from the bottom. Try, baba!',
        ['The bubbles are gas rising from the bottom of the pond; the clapping story is a favourite with every visitor.',
         'It sits beside the Gopinath temple in Netravali.']),
    'Karmali Lake': ('karmali', 'lake', 'Tiswadi · Carambolim',
        'Carambolim lake, next to the railway station. In winter it is full of birds.',
        ['Birdwatchers come for the ducks, jacanas and herons, many visiting from the north for the winter.',
         'Water lilies grow on the lake, and the jacanas walk across their leaves.']),
    'Mayem lake': ('mayem', 'lake', 'Bicholim · Mayem',
        'Mayem lake: boating, a walk round, and a picnic under the trees. Sunday plan, done.',
        ['Green hills all round, and boats on the water: one of Goa\'s favourite picnic lakes.']),
    'Arambol Sweet Water Lake': ('arambol', 'lake', 'Pernem · Arambol',
        'A sweet-water lake right behind the beach. Sea on one side, fresh water on the other!',
        ['Springs from the hill behind keep it fresh, just a few steps from the salty sea.']),
    'Nanda Lake': ('nanda', 'lake', 'Quepem · Curchorem',
        'Nanda lake, a wetland protected for the whole world. Small, but very special.',
        ['In 2022 it became Goa\'s first Ramsar site: a wetland of international importance.']),
    'Curtorim Lake': ('curtorim', 'lake', 'Salcete · Curtorim',
        'One of the biggest lakes in Goa, among Curtorim\'s fields. Sunset here, ekdum mast.',
        ['Farmers round it use its water for their paddy fields.']),
    'Anjunem Dam Reservoir': ('anjunem', 'lake', 'Sattari · Anjunem',
        'The Anjunem dam lake, in the green hills of Sattari.',
        ['A dam holds back a river to store the monsoon water for the dry months.']),
    'Chapoli Lake': ('chapoli', 'lake', 'Canacona · Chapoli',
        'The Chapoli dam lake, down south in Canacona. Quiet, quiet.',
        ['Canacona is Goa\'s southernmost taluka, with Palolem and the Cotigao sanctuary.']),
}
AT = {'salaulim': (15.212669, 74.178743)}   # Salaulim: found at the dam (the reservoir's middle is far out in the water)

# which of the game's maps each place is on: '' the home map, else a day trip's key (web/public/data/maps/KEY.json)
MAPS = {'': ROOT / 'web' / 'public' / 'data' / 'panjim.json', **{f.stem: f for f in (ROOT / 'web' / 'public' / 'data' / 'maps').glob('*.json')}}
BOX = {}
for key, f in MAPS.items():
    m = json.loads(f.read_text(encoding='utf-8')); cla, clo = m['centre']; hw = m['W'] * m['tile'] / 2 - 100; hh = m['H'] * m['tile'] / 2 - 100
    BOX[key] = (cla - hh / 110540, cla + hh / 110540, clo - hw / (111320 * math.cos(math.radians(cla))), clo + hw / (111320 * math.cos(math.radians(cla))))
# and the pieces of Goa (tools/fetch_goa.py): a place on none of the maps above is on its piece ('r1c0'...)
for pc in json.loads((ROOT / 'data' / 'goa' / 'pieces.json').read_text(encoding='utf-8')):
    BOX[pc['name']] = (pc['bbox'][0], pc['bbox'][2], pc['bbox'][1], pc['bbox'][3])
def on_map(la, lo):
    return next((k for k, (s, n, w, e) in BOX.items() if s < la < n and w < lo < e), None)

out, seen = [], set()
for e in els:
    nm = e.get('tags', {}).get('name')
    if nm not in PICK or nm in seen: continue
    seen.add(nm)
    pid, kind, where, line, facts = PICK[nm]
    b = e.get('bounds')
    c = e.get('center') or ({'lat': e['lat'], 'lon': e['lon']} if 'lat' in e else {'lat': (b['minlat'] + b['maxlat']) / 2, 'lon': (b['minlon'] + b['maxlon']) / 2})
    la, lo = AT.get(pid, (c['lat'], c['lon']))
    r = 250 if pid in AT else 50 if kind != 'lake' else 60
    if 'bounds' in e and pid not in AT:
        b = e['bounds']; dy = (b['maxlat'] - b['minlat']) * 110540; dx = (b['maxlon'] - b['minlon']) * 111320 * math.cos(math.radians(la))
        r = min(400, round(math.hypot(dx, dy) / 2 + 40))
    out.append({'id': pid, 'name': nm.replace('Boca Da Vaca', 'Boca da Vaca').replace('Kesarvale', 'Kesarval').replace('Mayem lake', 'Mayem Lake').replace('Tambdi Surla waterfall', 'Tambdi Surla Waterfall').replace('Karmali Lake', 'Carambolim (Karmali) Lake').replace('Budbudyanche Taley', 'Budbudyanche Tollem (bubble lake)'),
                'kind': kind, 'where': where, 'map': on_map(la, lo), 'at': [round(la, 6), round(lo, 6)], 'r': r, 'line': line, 'facts': facts})
missing = set(PICK) - seen
if missing: print('not in OSM:', missing)
order = list(PICK)
out.sort(key=lambda p: next(i for i, k in enumerate(order) if PICK[k][0] == p['id']))
dst = ROOT / 'web' / 'public' / 'data' / 'themes'; dst.mkdir(parents=True, exist_ok=True)
(dst / 'water.json').write_text(json.dumps({'theme': 'water', 'title': 'Waterfalls & lakes', 'icon': '💧', 'credit': 'Places © OpenStreetMap contributors', 'places': out}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n')
print(len(out), 'places -> web/public/data/themes/water.json')
