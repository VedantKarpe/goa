"""Build the Goa trail's Museums theme for Discover: Goa's private museums, each with its marker, its card ("what's
inside") and its passport stamp. Where each is comes from OpenStreetMap (the same points as web/src/areas/museumsSpot.ts);
what is said about it is written here.

They go unnamed for now ("Museum of ..., Torda"): each museum's own name goes in once it has agreed to be in the game.
The government museums (the State Museum, the Archaeological Museum, Dharohar, the Aguada jail) come later.

    python tools/build_museums.py      # -> web/public/data/themes/museums.json
"""
import json, math, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'

# which map each place is on: '' home, else the piece (as tools/build_trail.py)
m = json.loads((ROOT / 'web' / 'public' / 'data' / 'panjim.json').read_text(encoding='utf-8'))
cla, clo = m['centre']; hw = m['W'] * m['tile'] / 2 - 100; hh = m['H'] * m['tile'] / 2 - 100
BOX = {'': (cla - hh / 110540, cla + hh / 110540, clo - hw / (111320 * math.cos(math.radians(cla))), clo + hw / (111320 * math.cos(math.radians(cla))))}
for pc in json.loads((DATA / 'goa' / 'pieces.json').read_text(encoding='utf-8')): BOX[pc['name']] = (pc['bbox'][0], pc['bbox'][2], pc['bbox'][1], pc['bbox'][3])
def on_map(la, lo): return next((k for k, (s, n, w, e) in BOX.items() if s < la < n and w < lo < e), None)

# id (as museumsSpot.ts), the card's name, taluka, (lat, lon), its line, what's inside
MUSEUMS = [
    ('torda', 'Museum of Goan houses, Torda', 'Bardez', (15.53034, 73.840649),
     'A brick ship on a traffic island, full of the secrets of Goan houses. Ekdum unique, men!',
     ['Inside: how Goan houses were built, room by room: the balcão, the sala, the oratory, the kitchen.',
      'Models and drawings of old village houses, their doors, windows and railings.',
      'Windows of oyster shell, the Goan glass before glass came.',
      'The building leans out like a ship\'s prow, with round porthole windows.']),
    ('pilerne', 'Contemporary art museum, Pilerne', 'Bardez', (15.525664, 73.795284),
     'Sharp white walls, new art inside, and a sculpture garden. The museum that keeps changing.',
     ['Inside: shows of Goan and Indian artists that change every few months.',
      'Workshops, talks, plays and film screenings, open to everybody.',
      'A sculpture garden round the building, and a café.',
      'Three storeys, in an industrial estate near Calangute.']),
    ('saopedro', 'Manor house museum, São Pedro', 'Tiswadi', (15.499793, 73.894123),
     'A Portuguese-era manor on the river road, kept by the same family for centuries.',
     ['Inside: the rooms of an old Goan noble house, with its own chapel.',
      'Old furniture, portraits and family things handed down over the generations.',
      'One of the oldest family houses in Goa, from the 1500s.',
      'Between Panjim and Old Goa, on the road along the Mandovi.']),
    ('oldgoa-art', 'Museum of Christian art, Old Goa', 'Tiswadi', (15.501247, 73.906953),
     'Silver, ivory and gold from Goa\'s churches, in an old convent on the Holy Hill.',
     ['Inside: church silver, ivory and wooden statues, vestments and paintings, made in Goa over four centuries.',
      'It is housed in the convent of Santa Monica, once one of the biggest nunneries in Asia.',
      'Goan craftsmen made most of the pieces, mixing Indian and European art.',
      'A short walk up from the Bom Jesus basilica.']),
    ('oldgoa-wax', 'Wax museum, Old Goa', 'Tiswadi', (15.500269, 73.913796),
     'Famous people in wax, from saints to cricketers. Don\'t pinch them, patrao!',
     ['Inside: life-size wax figures of saints, leaders, film stars and sportspeople.',
      'A wax Last Supper, and figures from Goa\'s own history.',
      'In a white old house with a curved gable over the gate.',
      'A few minutes from the churches of Old Goa.']),
    ('candolim-wax', 'Wax museum, Candolim', 'Bardez', (15.560875, 73.763433),
     'A big red hall of wax stars near the beach. Selfies guaranteed, men!',
     ['Inside: wax figures of film stars, sportspeople and world leaders, ready for photos.',
      'Lit up with bulbs in the evening, and open late.',
      'Close to the beaches of Candolim and Calangute.']),
    ('loutolim', 'Open-air village museum, Loutolim', 'Salcete', (15.339748, 73.98668),
     'A whole old Goan village on a hillside: potter, fisherman, toddy tapper, all there.',
     ['Outside: life-size scenes of Goan village life, the trades and the people of long ago.',
      'A huge footprint carved in the laterite rock, with a story of a kind man behind it.',
      'A small museum of crosses, and the longest laterite sculpture of a saint, carved lying down.',
      'Loutolim is a village of grand old Goan mansions.']),
    ('chandor-mansion', 'The mansion museum, Chandor', 'Salcete', (15.261278, 74.043565),
     'The grandest house in Goa: two wings, two families, one great long front.',
     ['Inside: a ballroom with a marble floor and glass chandeliers, rosewood furniture, a library of old books.',
      'Two families each keep one wing, and each wing is shown on its own.',
      'Its long front faces the village square of Chandor, the old capital of the Kadambas.',
      'More than 250 years old.']),
    ('chandor-house', 'Old family house museum, Chandor', 'Salcete', (15.255674, 74.051853),
     'An old family house with a secret: a hiding place and holes for guns.',
     ['Inside: a secret basement where the family hid in times of raids, and gun holes in the walls.',
      'The oldest part of the house is centuries older than its front.',
      'Old furniture, family things, and a long hall for parties.']),
    ('benaulim', 'Museum of the old ways, Benaulim', 'Salcete', (15.264821, 73.941344),
     'Thousands of old Goan tools, pots and carts. How Goa lived before machines.',
     ['Inside: farm tools, kitchen things, toddy tappers\' knives and fishing gear from old Goa.',
      'A collection of old carriages and palanquins.',
      'An organic farm behind, growing the old crops.',
      'In terracotta-red houses with tiled roofs, near Benaulim beach.']),
    ('nuvem', 'Vintage car museum, Nuvem', 'Salcete', (15.320844, 73.941655),
     'Rows of shining old cars, every one still running. Vroom, patrao!',
     ['Inside: vintage cars and scooters, many still in their first paint.',
      'Beetles, old Fiats and Morrises, and cars that drove Goa\'s roads long ago.',
      'On the road between Margao and Verna.']),
    ('colvale', 'Museum of Goan dress, Colvale', 'Bardez', (15.644953, 73.833597),
     'The story of what Goans wore, in an old Portuguese house by the river.',
     ['Inside: the kunbi sari, the pano bhaju, Christian wedding dresses and Hindu saris, from long ago to today.',
      'The old house was carefully restored to hold the museum.',
      'Colvale is a quiet village in North Goa, on the Chapora river.']),
]

out = {'theme': 'museums', 'title': 'Museums', 'icon': '🏛️', 'credit': 'Places © OpenStreetMap contributors', 'places': []}
for mid, name, where, (la, lo), line, facts in MUSEUMS:
    mp = on_map(la, lo)
    out['places'].append({'id': 'mu' + mid.replace('-', ''), 'name': name, 'kind': 'museums', 'where': where, 'map': mp,
                          'at': [la, lo], 'r': 40, 'line': line, 'facts': facts})
    print(mid, mp)
dst = ROOT / 'web' / 'public' / 'data' / 'themes' / 'museums.json'
dst.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
print(dst, len(out['places']))
