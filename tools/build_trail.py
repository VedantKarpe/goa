"""Build the Goa trail's themes for Discover: beaches, forts, churches & mosques, temples, markets (the waterfalls and lakes
are tools/build_water.py). Where each place is comes from OpenStreetMap (all of Goa, data/goa/*.osm.json.gz from
tools/fetch_goa.py, and the home map's data/goa3.osm.json); what is said about it is written here.

    python tools/build_trail.py      # -> web/public/data/themes/{beaches,forts,faith,temples,markets}.json
"""
import gzip, json, math, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
els = []
for f in sorted((DATA / 'goa').glob('r*.osm.json.gz')): els += json.loads(gzip.decompress(f.read_bytes()))['elements']
els += json.loads((DATA / 'goa3.osm.json').read_text(encoding='utf-8'))['elements']

# which map each place is on: '' home, else the piece (same as build_water.py)
MAPS = {'': ROOT / 'web' / 'public' / 'data' / 'panjim.json'}
BOX = {}
for key, f in MAPS.items():
    m = json.loads(f.read_text(encoding='utf-8')); cla, clo = m['centre']; hw = m['W'] * m['tile'] / 2 - 100; hh = m['H'] * m['tile'] / 2 - 100
    BOX[key] = (cla - hh / 110540, cla + hh / 110540, clo - hw / (111320 * math.cos(math.radians(cla))), clo + hw / (111320 * math.cos(math.radians(cla))))
pieces = json.loads((DATA / 'goa' / 'pieces.json').read_text(encoding='utf-8'))
for pc in pieces: BOX[pc['name']] = (pc['bbox'][0], pc['bbox'][2], pc['bbox'][1], pc['bbox'][3])
NAMES = {p['key']: p['name'] for p in json.loads((ROOT / 'web' / 'public' / 'data' / 'goa' / 'index.json').read_text(encoding='utf-8'))}
NAMES[''] = 'Panjim'
def on_map(la, lo): return next((k for k, (s, n, w, e) in BOX.items() if s < la < n and w < lo < e), None)

def centre(e):
    if 'lat' in e: return e['lat'], e['lon']
    if 'center' in e: return e['center']['lat'], e['center']['lon']
    g = [q for q in e.get('geometry') or [] if q]
    if g: return sum(q['lat'] for q in g) / len(g), sum(q['lon'] for q in g) / len(g)
    b = e.get('bounds'); return ((b['minlat'] + b['maxlat']) / 2, (b['minlon'] + b['maxlon']) / 2) if b else None
def size(e):
    g = [q for q in e.get('geometry') or [] if q]
    if not g: return 0
    la = [q['lat'] for q in g]; lo = [q['lon'] for q in g]
    return math.hypot((max(la) - min(la)) * 110540, (max(lo) - min(lo)) * 107000)
slug = lambda s: re.sub(r'[^a-z0-9]+', '', s.lower())[:24]

# --- what is said: famous places get their own words; the rest a fitting line for their kind -----------------------
BEACH = {
    'Calangute Beach': ('The queen of beaches, men! Busy, noisy, and everybody\'s first Goa beach.', ['Calangute became famous with the hippies of the 1960s; now it is the busiest beach in Goa.', 'Its sand runs unbroken north to Baga and south to Candolim.']),
    'Baga Beach': ('Baga: the beach that never sleeps. Shacks by day, music by night.', ['The Baga creek meets the sea at its northern end.', 'Tito\'s Lane, Goa\'s most famous party street, runs down to this beach.']),
    'Anjuna Beach': ('Anjuna: red rocks, the Wednesday flea market and sunsets to clap for.', ['Its flea market began in the 1970s, started by the travellers who came to Goa then.', 'Black laterite rocks break up the sand into little coves.']),
    'Vagator Beach': ('Vagator, under Chapora Fort. Red cliffs, and the sea crashing on the rocks.', ['Big Vagator and Little Vagator are split by a headland.', 'The fort on the hill above is the one from a famous Bollywood film.']),
    'Big Vagator Beach': ('Vagator, under Chapora Fort. Red cliffs, and the sea crashing on the rocks.', ['Big Vagator and Little Vagator are split by a headland.']),
    'Morjim Beach': ('Morjim: the turtle beach. Walk softly, baba.', ['Olive ridley sea turtles come here at night to lay their eggs, from November to February.', 'Parts of the beach are protected so the eggs can hatch.']),
    'Arambol Beach': ('Arambol, way up north. Drum circles at sunset and a sweet-water lake behind.', ['A freshwater lake sits just behind the beach, fed by springs.', 'Paragliders take off from the cliffs at its northern end.']),
    'Mandrem Beach': ('Mandrem: quiet, wide and clean. The beach for doing nothing at all.', ['A creek runs alongside the beach, crossed by little bamboo bridges.']),
    'Candolim Beach': ('Candolim, long and calm, with Fort Aguada at its southern end.', ['An old ship, the River Princess, lay stranded off this beach for years until it was removed in 2012.']),
    'Miramar Beach': ('Miramar: Panjim\'s own beach. Evening walk, bhel puri and the sun going down.', ['It sits where the Mandovi river meets the Arabian Sea.', 'Fort Aguada is right across the water.']),
    'Colva Beach': ('Colva: South Goa\'s big one. Miles of white sand and fishing boats on the shore.', ['Colva\'s sand stretches about 25 km along the south coast.', 'The church of Our Lady of Mercy in Colva village has the famous Menino Jesus statue.']),
    'Benaulim Beach': ('Benaulim: fishermen\'s beach. Boats, nets and a quiet sunset.', ['Benaulim is one of the fishing villages along the long Salcete coast.']),
    'Palolem Beach': ('Palolem: the curved bay with the palms. Every postcard of Goa, baba.', ['Its beach curves round a calm bay with rocky headlands at both ends.', 'Kayaks paddle out to the small Canacona Island at its north end.']),
    'Agonda Beach': ('Agonda: long, empty, and the turtles\' other beach in the south.', ['Olive ridley turtles nest here too, in the winter months.']),
    'Cabo de Rama Beach': ('Below the old fort of Cabo de Rama: a beach you climb down to.', ['The fort above is said to be named after Lord Rama, who stayed here in exile.']),
    'Bogmalo Beach': ('Bogmalo, near the airport. Small, calm, and good for a quick swim.', ['It is close to Dabolim airport and the Navy\'s base.']),
    'Cavelossim Beach': ('Cavelossim, where the Sal river meets the sea. Sand on one side, river on the other.', ['The Sal river runs right behind the beach before it reaches the sea at Mobor.']),
    'Galgibaga Beach': ('Galgibaga: so quiet that turtles prefer it. Casuarina trees all along.', ['It is one of Goa\'s protected turtle nesting beaches.']),
    'Butterfly Beach': ('Butterfly Beach: hidden, you reach it by boat or a forest walk.', ['A small cove near Palolem, closed in by rocks and forest.']),
    'Querim beach': ('Querim, the last beach in the north. Pine-like casuarinas and the Tiracol fort across.', ['Across the Tiracol river is Maharashtra, and the little Tiracol fort.']),
    'Odxel Beach': ('A small beach near Panjim, almost a secret.', ['It lies on the coast between Dona Paula and Bambolim.']),
}
FORT = {
    'Fort Aguada': ('Fort Aguada and its lighthouse, guarding the Mandovi since 1612.', ['The Portuguese built it in 1612 against the Dutch and the Marathas.', 'Ships stopped here for fresh water from its springs: "aguada" means watering place.', 'Its lighthouse, from 1864, was one of the oldest in Asia.']),
    'Chapora Fort': ('Chapora Fort: the film fort, on the red hill above Vagator.', ['The Portuguese rebuilt it in 1717 on the site of an older fort.', 'Little is left inside but the walls, and the view along the coast is the reason to climb.']),
    'Reis Magos Fort': ('Reis Magos, across the river from Panjim. Old walls, now a heritage centre.', ['It was built in 1551 to guard the narrow mouth of the Mandovi.', 'It has been restored and is open to visitors.']),
    'Cabo de Rama': ('Cabo de Rama: the fort at the end of a cape, cliffs and sea on three sides.', ['It is said to be named after Lord Rama, who stayed here during his exile.', 'A small chapel still stands inside the walls.']),
    'Terekhol Fort': ('Tiracol: the tiny fort right at the top of Goa, across the river.', ['It stands on the north bank of the Tiracol river, the last bit of Goa.', 'You reach it by a short ferry ride, or now by the bridge.']),
    'Corjuem Fort': ('Corjuem: a little fort on a river island, small and perfect.', ['It sits on the island of Corjuem in the Mapusa river.', 'It is one of the few inland forts left in Goa.']),
    'Rachol Fort': ('Rachol: only the old gate is left, by the famous seminary.', ['Next to it is the Rachol Seminary, a centre of learning since the 1600s.']),
    'Mormugão Fort': ('Mormugao: what is left of the fort that guarded the harbour.', ['The Portuguese built it in the 1620s on the headland above Vasco\'s harbour.']),
    'Alorna Fort': ('Alorna, on the Chapora river. Quiet ruins in the green.', ['A fort on the banks of the Chapora river in Pernem taluka.']),
    'Colvale Fort': ('Colvale: old walls by the river, near the bridge.', ['A small fort on the bank of the Chapora river at Colvale.']),
    'Fort Sant Estavam': ('Sant Estevam: a hilltop fort on a river island near Old Goa.', ['Shivaji\'s forces took it briefly in the 1680s.']),
    'Gandaulim Fort Ruins': ('Gandaulim: ruins near the river, where history hides in the bushes.', ['A ruined fort near the Cumbarjua canal.']),
    'Farmagudi Shivaji Fort': ('Farmagudi, near Ponda: the hill with Shivaji\'s statue.', ['A memorial to Shivaji Maharaj stands at Farmagudi.']),
    'Yashwantgad Redi Fort': ('Redi fort, just past the border in Maharashtra, above the sea.', ['It stands above Redi beach in Sindhudurg district.']),
}
FAITH = {
    'Basilica of Bom Jesus': ('Bom Jesus: where St Francis Xavier rests. The whole world comes here.', ['It was completed in 1605 and is a UNESCO World Heritage Site with the churches of Old Goa.', 'The remains of St Francis Xavier lie in a silver casket inside.']),
    'Se Cathedral': ('The Sé Cathedral in Old Goa: one of the biggest churches in Asia.', ['It was built over the 1500s and 1600s and dedicated to St Catherine.', 'Its tower holds the Golden Bell, one of the largest in Goa.']),
    'Convent of Saint Francis of Assisi': ('The church of St Francis of Assisi, next to the Sé, with a museum behind.', ['Its interior is covered in carved and gilded woodwork.']),
    'Our Lady of the Immaculate Conception': ('Panjim\'s white church with the zig-zag steps. Every Goa photo has it.', ['It was rebuilt in 1619; the stairs were added in the 1870s.', 'Its big bell came from the ruined Augustinian monastery in Old Goa.']),
    'Rachol Church': ('Rachol church and seminary: centuries of learning by the river.', ['The Rachol Seminary has trained priests since the early 1600s.']),
    'Santana Church': ('St Anne\'s at Talaulim: a huge church in the middle of the fields.', ['Its baroque front is one of the finest in Goa.']),
    'Three Kings Chapel': ('The Three Kings Chapel on the hill at Cansaulim: famous for its ghost stories!', ['Its feast of the Three Kings is on 6 January.']),
    'Safa Masjid': ('Safa Masjid in Ponda: Goa\'s old mosque with the big stone tank.', ['It was built in 1560 by Ibrahim Adil Shah of Bijapur.']),
    "St. Michael's Church": ('St Michael\'s: a village church with a big feast day.', ['Goa\'s village feasts bring a fair, a band and khaje sweets.']),
    "St. Jerome's Church": ('St Jerome\'s at Mapusa: Our Lady of Miracles, and a feast both faiths celebrate.', ['The feast of Our Lady of Miracles is honoured by Catholics and Hindus alike.']),
    "St Bartholomew's Church": ('St Bartholomew\'s, a village church with a white front and red roof.', []),
}
MARKET = {
    'Mapusa Municipal Market': ('Mapusa Friday market: the biggest in North Goa. Everything is here, men!', ['Every Friday farmers and traders come from all over Bardez and beyond.', 'Look for Goan sausages, spices, kokum, cashews and pottery.']),
    'Margao Market': ('Margao market: covered lanes, spices, fish and the smell of everything.', ['The old covered market sits in the middle of Margao.']),
    'Panjim Market': ('Panjim market: fish at one end, flowers and vegetables at the other.', ['Go early in the morning for the freshest fish.']),
    'Anjuna Flea Market': ('Anjuna flea market, every Wednesday. Clothes, beads, music and haggling.', ['It began in the 1970s with travellers selling their things.']),
    'Arpora Saturday Night Market': ('Arpora\'s Saturday night market: lights, food stalls and live music.', ['It runs on Saturday evenings in the tourist season.']),
    'Municipal Market Vasco Da Gama': ('Vasco market: the port town\'s market, busy from morning.', []),
    'Sanquelim Municipal Market': ('Sanquelim market: the hill town\'s market, with fruit from the villages.', []),
    'Siolim Fish Market': ('Siolim fish market, by the river. Bargain hard, baba.', []),
    'Chapora Fish Market': ('Chapora jetty fish market: straight from the boats to the basket.', []),
    'Calangute Market': ('Calangute market: beachwear, cashews and bargaining.', []),
}
DEFAULT = {
    'beaches': ('{name}: sand, sea and a shack or two. Your toes will thank you, baba.', ['Goa has more than a hundred kilometres of coastline.']),
    'forts': ('{name}: old walls from the days when ships came with cannons.', ['The Portuguese and the kingdoms around them built forts all along Goa\'s rivers and coast.']),
    'faith': ('{name}: take off your shoes, look up, and listen to the quiet.', []),
    'markets': ('{name}: haggle a little, taste a lot.', []),
}

def pick(theme, test, curated, r0, keep_all=True):
    seen, out = set(), []
    for e in els:
        t = e.get('tags', {}); nm = t.get('name:en') or t.get('name')
        if not nm or not test(t, nm): continue
        if not re.search(r'[A-Za-z]', nm): continue                                    # names in other scripts (a duplicate)
        if re.search(r'tulum|ckf|club|resort|hotel|shack', nm, re.I): continue          # a business's name tagged as the place (no business names)
        k = slug(nm)
        if k in seen or any(slug(o) == k for o in seen): continue
        if not keep_all and nm not in curated: continue
        c = centre(e)
        if not c: continue
        if any(x in k for x in ('reception', 'entry', 'gate')) and 'rachol' not in k: continue
        seen.add(nm)
        line, facts = curated.get(nm, DEFAULT[theme])
        la, lo = c
        mp = on_map(la, lo)
        out.append({'id': f'{theme[:2]}{slug(nm)}', 'name': nm, 'kind': theme, 'where': NAMES.get(mp, 'Goa') if mp is not None else 'Goa', 'map': mp,
                    'at': [round(la, 6), round(lo, 6)], 'r': max(r0, min(350, round(size(e) / 2 + 30))), 'line': line.replace('{name}', nm), 'facts': facts})
    # merge spellings of one place (Aguada Fort / Fort Aguada; Cansaulim beach / Cansaulim Beach)
    final = []
    for p in out:
        if any(math.hypot((p['at'][0] - q['at'][0]) * 110540, (p['at'][1] - q['at'][1]) * 107000) < 400 and (slug(p['name']).replace('fort', '') == slug(q['name']).replace('fort', '') or p['name'].lower() == q['name'].lower()) for q in final): continue
        final.append(p)
    final.sort(key=lambda p: (p['name'] not in curated, p['name']))
    return final

# --- temples: ~124 of Goa's Hindu temples from OSM, the well-known ones first -------------------------------------
# Which map a place is on, by the shared projection: every piece is 948 x 640 tiles of 20 m on one grid, drawn at the
# home map's east-west scale (kxLat); '' is the home piece (r0c0). None: no piece there.
PIECES = json.loads((ROOT / 'web' / 'public' / 'data' / 'goa' / 'index.json').read_text(encoding='utf-8'))
_home = next(p for p in PIECES if p['key'] == 'r0c0'); KXLAT, (HLA, HLO) = _home['centre'][0], _home['centre']
PH = _home['H'] * 20 / 110540; PW = _home['W'] * 20 / (111320 * math.cos(math.radians(KXLAT)))
def map_key(la, lo):
    k = f'r{round((la - HLA) / PH)}c{round((lo - HLO) / PW)}'
    return '' if k == 'r0c0' else k if any(p['key'] == k for p in PIECES) else None

# the talukas (OSM admin_level 6, tools/goa_talukas.json) and the villages (OSM place nodes): where each temple is
TALUKAS = json.loads((ROOT / 'tools' / 'goa_talukas.json').read_text(encoding='utf-8'))
TALUKA_NAME = {'Satari': 'Sattari'}
def _inside(x, y, ring):
    c, j = False, len(ring) - 1
    for i in range(len(ring)):
        (xi, yi), (xj, yj) = ring[i], ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
        j = i
    return c
def taluka(la, lo): return next((TALUKA_NAME.get(n, n) for n, rings in TALUKAS.items() if any(_inside(lo, la, r) for r in rings)), None)
VILLAGES = [(e['lat'], e['lon'], e['tags'].get('name:en') or e['tags']['name']) for e in els
            if e.get('tags', {}).get('place') in ('village', 'town', 'city', 'suburb', 'hamlet') and e['tags'].get('name') and 'lat' in e]
def metres(a, b, c, d): return math.hypot((a - c) * 110540, (b - d) * 107000)
def village(la, lo):
    v = min(VILLAGES, key=lambda q: metres(la, lo, q[0], q[1])); return v[2], metres(la, lo, v[0], v[1])

# The well-known ones, by OSM element: (name shown or None, village, line, facts, the id it had in 'faith' or None).
# Only facts we are sure of; a fact we could not check is left out.
TEMPLE = {
    'w614843591': (None, 'Mangeshi', 'Mangueshi: the temple with the tall white lamp tower. Shiva\'s home in Goa, men!', ['Shri Manguesh is Shiva, the family god of many Goan families.', 'The deity was brought here from Cortalim, across the Zuari, in the 1500s.', 'Its seven-storey deepstambha (lamp tower) is lit up on festival nights.', 'The singing Mangeshkar family took their name from this village.'], 'fashrimangueshtemple'),
    'w1185058830': ('Shantadurga Temple, Kavlem', 'Kavlem', 'Shantadurga at Kavlem: the goddess of peace, in a temple of pink and gold. Ekdum grand!', ['Shantadurga is the peaceful form of Durga; she is said to have made peace between Shiva and Vishnu.', 'The goddess was brought here from Quelossim, near Cortalim, in the 1500s.', 'The present temple was built in the 1700s.'], None),
    'w615283031': (None, 'Mardol', 'Mahalasa at Mardol: ring the big bell and look up at the lamps, men!', ['Mahalasa is worshipped as Mohini, a form of Vishnu.', 'The deity was brought here from Verna in the 1500s.'], None),
    'n4263083222': ('Mahalaxmi Temple, Bandora', 'Bandora', 'Mahalaxmi at Bandora: a calm old temple in Ponda\'s temple country.', ['Mahalaxmi is the goddess of wealth and good fortune.', 'Ponda taluka has more old temples than anywhere else in Goa.'], None),
    'w598544797': (None, 'Bandora', 'Nagueshi: Shiva\'s temple with a big water tank in front. Sit by the water a bit, baba.', ['Shri Nagesh is Shiva as lord of the serpents.', 'Its wooden friezes show stories from the Ramayana and Mahabharata.', 'Ponda was not under Portuguese rule in the 1500s, so this temple never had to move.'], 'fashrinageshitemple'),
    'w1185058814': (None, 'Ramnathi', 'Ramnathi: one of the old temples of Ponda\'s temple country.', ['Shri Ramnath is Shiva, as worshipped by Lord Rama.', 'The deity was brought here from Loutolim in Salcete in the 1500s.', 'Ponda taluka has more old temples than anywhere else in Goa.'], 'fashreeramnathitemple'),
    'w1209242187': ('Mahadev Temple, Tambdi Surla', 'Tambdi Surla', 'Tambdi Surla: Goa\'s oldest temple, hiding in the jungle at the foot of the Ghats. Wah!', ['It was built in the 12th–13th century, in the time of the Kadamba kings.', 'It is carved from basalt, a hard black stone, unlike Goa\'s laterite.', 'Hidden deep in the forest, it survived when most of Goa\'s old temples were destroyed.', 'It is a protected monument of the Archaeological Survey of India.'], None),
    'w791267630': ('Mahadev Temple, Kurdi', 'Kurdi', 'The Kurdi Mahadev temple: it moved house, stone by stone!', ['When the Salaulim dam flooded the village of Kurdi in the 1980s, the old temple was taken apart and rebuilt here.', 'Its stone carvings date from the 11th–12th century.'], 'famahadevtemple'),
    'r10854176': (None, 'Zambaulim', 'Damodar at Zambaulim: the river, the temple and the big Shigmo festival.', ['The deity was brought here from Margao in the 1560s.', 'It stands by the Kushavati river.', 'Its Shigmo celebration is one of the best known in South Goa.'], 'fashridamodartemple'),
    'w169709738': (None, 'Partagal', 'Partagal math, by the river in Canacona: quiet, old and full of learning.', ['It is a monastery (math) of the Gaud Saraswat community.', 'In 2025 the math marked 550 years, and a 77-foot bronze statue of Lord Rama was unveiled here.'], 'fapartagalimahasansthan'),
    'w169716280': (None, 'Veling', 'Lakshmi Narasimha at Veling: the man-lion god in his quiet temple.', ['Narasimha is the man-lion avatar of Vishnu.', 'The deity was brought here from Sancoale in the 1500s.'], None),
    'w438251810': ('Kamakshi Temple, Shiroda', 'Shiroda', 'Kamakshi at Shiroda: a big temple at the edge of Ponda taluka.', ['Kamakshi is a form of the Goddess.', 'The deity was brought here from Raia in Salcete in the 1500s.'], None),
    'w620932969': ('Navadurga Temple, Borim', 'Borim', 'Navadurga at Borim, near the Zuari. Sit a while in the quiet, baba.', ['Navadurga is the Goddess in her nine forms.'], None),
    'w1259742396': ('Chandreshwar Bhootnath Temple', 'Paroda', 'Chandreshwar on the hilltop: climb up, men, the whole of Salcete is below you!', ['It sits on top of Chandranath hill, about 350 m up, above Paroda.', 'Chandreshwar was the god of the Bhoja kings, whose capital Chandrapur is today\'s Chandor.', 'The Shiva linga is said to ooze water when the full moon shines on it.'], None),
    'w805981223': ('Mahalasa Temple, Verna', 'Verna', 'Verna: where Mahalasa lived before she went to Mardol. Now she has a temple here again.', ['Mahalasa\'s old temple at Verna was destroyed in the 1560s and the deity was taken to Mardol.', 'A new temple to Mahalasa now stands at Verna.'], None),
    'n4395615793': ('Damodar Temple, Margao', 'Margao', 'Damodar in Margao: the god\'s old home, in the middle of town.', ['Damodar was worshipped in Margao before he was taken to Zambaulim in the 1560s.'], None),
    'w1185079378': ('Shantadurga Temple Site, Quelossim', 'Quelossim', 'Quelossim: Shantadurga\'s first home. Only the place is left, but people still come.', ['The goddess was taken from here to Kavlem in the 1500s.'], None),
    'w1021331705': (None, 'Talsai', 'Someshwar: the temple that waits for summer. Come in May, baba.', ['It can only be reached in summer.', 'Its yearly festival is in May.'], None),
    'w1491543858': ('Mallikarjun Temple, Shristhal', 'Shristhal', 'Mallikarjun at Shristhal: Canacona\'s grand old temple in the green.', ['Mallikarjun is a form of Shiva.', 'It is believed to date from the 1500s, one of the oldest temples in Canacona.'], None),
    'w1219803083': ('Brahma Temple', 'Brahma Karmali', 'A temple to Brahma himself, men! Hardly anywhere in India has one.', ['Temples to Brahma, the creator, are very rare in India.', 'The image is said to have come from Carambolim (Karmali) in Tiswadi, which gave the village its name.'], None),
    'w1411213480': ('Mahalaxmi Temple, Panjim', 'Panjim', 'Mahalaxmi in Panjim: the town\'s goddess, right in the middle of the city.', ['Mahalaxmi is the goddess of wealth and good fortune.'], None),
    'w1155891473': ('Maruti Temple, Panjim', 'Altinho', 'The Maruti temple on Altinho: the saffron tower you can see from far.', ['Maruti is Hanuman, the strong and loyal friend of Lord Rama.', 'Its yearly zatra fills the lanes of Mala below with stalls and lights.'], None),
    'w179758915': (None, 'Mapusa', 'Bodgeshwar: Mapusa\'s guardian god. Ask him for something, but say thank you after, haan.', ['People come to Bodgeshwar with vows, and come back with thanks.', 'Its zatra in January is one of Mapusa\'s biggest days.'], None),
    'w1157976368': ('Bhagavati Temple, Pernem', 'Pernem', 'Bhagavati at Pernem: two stone elephants keep guard at the door!', ['Two life-size stone elephants stand at its entrance.', 'Bhagavati is a name of the Goddess.'], None),
    'w1349180212': (None, 'Old Goa', 'Gomanteshwar: Shiva as lord of Gomantak, the old name of Goa.', ['Gomantak is an old name for Goa.', 'It stands at Brahmapuri, near Old Goa.'], None),
}

# a line and a fact for the rest, by the god in the name
GODS = [
    (r'shanta ?durga', 'Shantadurga is the peaceful form of Durga, one of Goa\'s most loved goddesses.', '{name}: Shantadurga\'s house. Ring the bell and say a small prayer, baba.'),
    (r'sateri|satteri|santeri', 'Sateri is a village earth goddess, worshipped in many places as an anthill.', '{name}: the earth goddess of the village. Old, old worship, men.'),
    (r'ravalnath|rawalnath', 'Ravalnath is a guardian god, a form of Shiva, worshipped all over Goa and the Konkan.', '{name}: Ravalnath keeps watch over the village.'),
    (r'rashtroli|rastroli', 'Rashtroli is a guardian god of the village.', '{name}: the village\'s guardian. Pass by with respect, haan.'),
    (r'bhumika', 'Bhumika is a goddess of the earth, worshipped in many Goan villages.', '{name}: the earth goddess\'s house, under the trees.'),
    (r'vetal|betal', 'Vetal (Betal) is a fierce guardian god of the village.', '{name}: Vetal keeps the night safe. Don\'t make noise, baba!'),
    (r'datt', 'Dattatreya is the god who joins Brahma, Vishnu and Shiva in one.', '{name}: Datta\'s temple, quiet and calm.'),
    (r'vitthal|vithoba|pandurang', 'Vitthal (Vithoba) is a form of Vishnu, the god of Pandharpur.', '{name}: Vitthal stands with his hands on his hips, waiting for you.'),
    (r'maruti|maruthi|hanuman', 'Maruti is Hanuman, the strong and loyal friend of Lord Rama.', '{name}: Maruti\'s temple. Jai Bajrangbali, men!'),
    (r'gan[ae]p|ganesh|vinayak|vanayak|gajanan', 'Ganapati is the elephant-headed god, prayed to first before anything new. His Chovoth is Goa\'s biggest Hindu festival.', '{name}: Ganpati bappa\'s house. Modak, anyone?'),
    (r'\bsai\b|saibaba', 'Sai Baba of Shirdi was a saint loved by Hindus and Muslims alike.', '{name}: Sai Baba\'s temple. Everybody is welcome here.'),
    (r'lakshmi ?narayan|laxmi ?narayan|lakshminarayan|laxminarayan', 'Lakshmi Narayan is Vishnu with his wife Lakshmi.', '{name}: Vishnu and Lakshmi, side by side.'),
    (r'maha ?la[kx]', 'Mahalaxmi is the goddess of wealth and good fortune.', '{name}: Mahalaxmi\'s house. Maybe she\'ll bless your wallet, baba!'),
    (r'krishna|gopal', 'Krishna is the playful, flute-playing avatar of Vishnu.', '{name}: Krishna\'s temple. Listen for the flute!'),
    (r'kalika|mahakali|kalimata|\bkali', 'Kali is the fierce form of the Goddess.', '{name}: Kali\'s temple. Fierce goddess, soft heart.'),
    (r'mahamaya', 'Mahamaya is a form of the Goddess.', '{name}: Mahamaya\'s temple.'),
    (r'bhagwati|bhagavati|bhagvati|bhagwathi', 'Bhagavati is a name of the Goddess.', '{name}: the Goddess\'s temple. Light a lamp, baba.'),
    (r'navadurga', 'Navadurga is the Goddess in her nine forms.', '{name}: Durga in nine forms.'),
    (r'purush|purish', 'Purush gods are ancestral spirits, honoured as protectors of the village.', '{name}: the village\'s old protector.'),
    (r'\bram\b|\bsri ram|\bshri ram', 'Rama is the hero of the Ramayana, an avatar of Vishnu.', '{name}: Lord Rama\'s temple.'),
    (r'mahadev|\bshiv|shankar|rudreshwar|gopaleshwar|somnath|mallikarjun|neelkanth|nagnath|maharudra|sangameshwar', 'Shiva is worshipped all over Goa, often as a linga.', '{name}: Shiva\'s temple. Om namah Shivaya, men.'),
    (r'saraswati', 'Saraswati is the goddess of learning and music.', '{name}: Saraswati\'s temple. Pray before your exams, baba!'),
    (r'balaji|venkatesh', 'Venkateshwara (Balaji) is a form of Vishnu, the god of Tirupati.', '{name}: Balaji\'s temple, far from Tirupati.'),
    (r'narasimha', 'Narasimha is the man-lion avatar of Vishnu.', '{name}: the man-lion god\'s temple.'),
    (r'kamaxi|kamakshi', 'Kamakshi is a form of the Goddess.', '{name}: Kamakshi\'s temple.'),
]
TEMPLE_LINE = '{name}: a village temple. Leave your chappals at the door, baba.'
SKIP = re.compile(r'^(baba|temple|stone temple|tree bodhi|banyan tree temple|ravada goa|shivling|shivalinga|bhootkhamb)$|brahma kumari|nirankari|iskcon|birla|chitra shala|arch$', re.I)

def temples(n=124):
    cand = []
    for e in els:
        t = e.get('tags', {}); nm = t.get('name:en') or t.get('name')
        if t.get('amenity') != 'place_of_worship' or t.get('religion') != 'hindu' or not nm or not re.search('[A-Za-z]', nm) or SKIP.search(nm.strip()): continue
        c = centre(e); key = f"{e['type'][0]}{e['id']}"
        if not c or any(q['key'] == key for q in cand): continue
        tk = taluka(*c)
        if not tk: continue                                                            # outside Goa
        nm = ' '.join(w[0].upper() + w[1:] if w.islower() else w for w in nm.split())   # "Hanuman temple valpoi" -> "Hanuman Temple Valpoi"
        cand.append({'key': key, 'nm': nm, 'at': c, 'tk': tk})
    god = lambda nm: next((g for g in GODS if re.search(g[0], nm, re.I)), None)
    # the well-known first, then the rest a taluka at a time so all of Goa gets some; named gods before the unknown
    known = [q for q in cand if q['key'] in TEMPLE]; known.sort(key=lambda q: list(TEMPLE).index(q['key']))
    plain = lambda nm: re.fullmatch(r'((shri|shree|sri|sti|jai) )?(ganesha?|ganapath?[iy]|hanuman|maruth?i|sai ?baba|saibaba|sai|shiva?|mahadev|datta|ram|krishna|kalika|sateri|damodar)( temple| mandh?ir| devasthan| matt)?', nm.strip(), re.I)
    rest = sorted((q for q in cand if q['key'] not in TEMPLE), key=lambda q: (bool(plain(q['nm'])), god(q['nm']) is None, q['nm'].lower()))
    by = {}
    for q in rest: by.setdefault(q['tk'], []).append(q)
    order = list(known)
    while any(by.values()):
        for tk in sorted(by):
            if by[tk]: order.append(by[tk].pop(0))
    out, ids = [], set()
    for q in order:
        if len(out) >= n: break
        la, lo = q['at']
        if any(metres(la, lo, *p['at']) < 60 for p in out): continue                  # one shrine of a temple complex
        vname, vd = village(la, lo)
        if q['key'] in TEMPLE:
            shown, vname, line, facts, old = TEMPLE[q['key']]; name = shown or q['nm']
            facts = facts + [f'In {vname}, {q["tk"]} taluka.']
        else:
            g = god(q['nm']); name = q['nm']; old = None
            line = (g[2] if g else TEMPLE_LINE).replace('{name}', name)
            facts = ([g[1]] if g else []) + ([f'In {vname}, {q["tk"]} taluka.'] if vd < 1500 else [f'In {q["tk"]} taluka.'])
        tid = old or f'te{slug(name)}'
        if tid in ids or any(p['name'] == name for p in out):                          # two temples of one name: say where
            name = f'{name}, {vname}' if vd < 1500 else f'{name}, {q["tk"]}'; tid = f'te{slug(name)}'
            if tid in ids: continue
        ids.add(tid)
        mp = map_key(la, lo)
        out.append({'id': tid, 'name': name, 'kind': 'temples', 'where': NAMES.get(mp, 'Goa') if mp is not None else 'Goa', 'map': mp,
                    'at': [round(la, 6), round(lo, 6)], 'r': 50, 'line': line.replace('{name}', name), 'facts': facts})
    return out

themes = {
    'beaches': ('Beaches', '🏖️', pick('beaches', lambda t, n: t.get('natural') == 'beach', BEACH, 80)),
    'forts': ('Forts', '🏰', pick('forts', lambda t, n: t.get('historic') in ('fort', 'castle') or (t.get('historic') and 'fort' in n.lower()), FORT, 70, keep_all=False)),
    'faith': ('Churches & mosques', '⛪', pick('faith', lambda t, n: t.get('amenity') == 'place_of_worship' and t.get('religion') != 'hindu', FAITH, 50, keep_all=False)),
    'temples': ('Temples', '🛕', temples()),
    'markets': ('Markets', '🧺', pick('markets', lambda t, n: t.get('amenity') == 'marketplace', MARKET, 60, keep_all=False)),
}
dst = ROOT / 'web' / 'public' / 'data' / 'themes'
for key, (title, icon, places) in themes.items():
    (dst / f'{key}.json').write_text(json.dumps({'theme': key, 'title': title, 'icon': icon, 'credit': 'Places © OpenStreetMap contributors', 'places': places}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n')
    print(f'{key}: {len(places)} places ({sum(1 for p in places if p["facts"])} with facts)')
