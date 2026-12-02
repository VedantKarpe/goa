"""Build the Goa trail's themes for Discover: beaches, forts, churches and temples, markets (the waterfalls and lakes
are tools/build_water.py). Where each place is comes from OpenStreetMap (all of Goa, data/goa/*.osm.json.gz from
tools/fetch_goa.py, and the home map's data/goa3.osm.json); what is said about it is written here.

    python tools/build_trail.py      # -> web/public/data/themes/{beaches,forts,faith,markets}.json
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
    'Shri Manguesh Temple': ('Mangueshi: the temple with the tall white lamp tower. Shiva\'s home in Goa.', ['The deity was moved here from Cortalim in the 1500s.', 'Its seven-storey deepstambha (lamp tower) is lit on festival nights.']),
    'Shri Shantadurga Temple': ('Shantadurga at Kavlem: the goddess of peace, in a temple painted pink and gold.', ['The present temple was built in the 1700s.', 'Shantadurga is said to have made peace between Shiva and Vishnu.']),
    'Shri Nageshi Temple': ('Nagueshi: Shiva\'s temple with a big water tank in front.', ['Its wooden friezes show stories from the Ramayana and Mahabharata.']),
    'Shree Ramnathi Temple': ('Ramnathi: one of the old temples of Ponda\'s temple country.', ['Ponda taluka has more old temples than anywhere else in Goa.']),
    'Shri Damodar Temple': ('Damodar at Zambaulim: the river, the temple and the big Shigmo festival.', ['Its Shigmo celebration is one of the best known in South Goa.']),
    'Partagali Maha Sansthan': ('Partagal math, by the river in Canacona: quiet, old and full of learning.', ['It is a monastery (math) of the Gaud Saraswat community.']),
    'Mahadev Temple': ('The Kurdi Mahadev temple: it moved house, stone by stone!', ['When the Salaulim dam flooded the village of Kurdi in the 1980s, the old temple was taken apart and rebuilt here.', 'Its stone carvings date from the 11th–12th century.']),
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

themes = {
    'beaches': ('Beaches', '🏖️', pick('beaches', lambda t, n: t.get('natural') == 'beach', BEACH, 80)),
    'forts': ('Forts', '🏰', pick('forts', lambda t, n: t.get('historic') in ('fort', 'castle') or (t.get('historic') and 'fort' in n.lower()), FORT, 70, keep_all=False)),
    'faith': ('Churches & temples', '⛪', pick('faith', lambda t, n: t.get('amenity') == 'place_of_worship', FAITH, 50, keep_all=False)),
    'markets': ('Markets', '🧺', pick('markets', lambda t, n: t.get('amenity') == 'marketplace', MARKET, 60, keep_all=False)),
}
dst = ROOT / 'web' / 'public' / 'data' / 'themes'
for key, (title, icon, places) in themes.items():
    (dst / f'{key}.json').write_text(json.dumps({'theme': key, 'title': title, 'icon': icon, 'credit': 'Places © OpenStreetMap contributors', 'places': places}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n')
    print(f'{key}: {len(places)} places ({sum(1 for p in places if p["facts"])} with facts)')
