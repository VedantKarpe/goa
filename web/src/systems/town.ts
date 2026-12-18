// Towns of their own: every piece of Goa beyond Panjim gets its own people, made from its own map. A profile of the
// place (coast or hills, beach, river, fields, market, its churches and temples, its towns and villages, how Catholic
// or Hindu the area mostly is) picks the trades that belong there and names to match; each person works at a real
// spot (the market, the church, the beach, the river bank) and talks about their own town, villages and landmarks.
// The same piece always makes the same people (seeded by its key). Panjim keeps its hand-written cast (cast.ts).
import { T, type PanjimData } from '../world/data';
import type { Cast, Outfit, Prop, Hair } from '../entities/cast';
import { slicer } from '../world/slice';

export interface Spot { x: number; z: number }
export interface TownProfile {
  key: string; town: string; villages: string[];
  coast: boolean; beach: string | null; river: boolean; fields: boolean; hills: boolean; forest: boolean; market: boolean;
  church: { name: string; at: Spot } | null; temple: { name: string; at: Spot } | null;
  centre: Spot; marketAt: Spot; shoreAt: Spot | null; beachAt: Spot | null; fieldAt: Spot | null; catholic: number;
  /** The four everyday tasks' people: who wants the street cleaned, who bakes, who carries the post, whose hen ran off. */
  givers: { sweeper: string; baker: string; postman: string; hen: string; henName: string };
}

// how Catholic the area mostly is (Salcete, Bardez, Tiswadi, Mormugao more; the hill talukas and Pernem less)
const CATHOLIC: Record<string, number> = { 'r-2c1': 0.65, 'r-2c0': 0.65, 'r-1c0': 0.45, 'r-1c1': 0.25, 'r1c0': 0.45, 'r1c-1': 0.35, 'r2c0': 0.2, 'r2c-1': 0.2, 'r-3c1': 0.3, 'r-4c1': 0.3 };

const M_CATH = ['Agnelo', 'Anthony', 'Bosco', 'Caetano', 'Domingos', 'Francis', 'Joaquim', 'Peter', 'Sebastian', 'Xavier', 'Menino', 'Rosario', 'Valentine', 'Cajetan', 'Savio', 'Felix'];
const F_CATH = ['Philomena', 'Lourdes', 'Rosa', 'Socorro', 'Conceição', 'Maria', 'Fatima', 'Sabina', 'Ezilda', 'Benedita', 'Joanita', 'Carmina', 'Inacia', 'Lily'];
const S_CATH = ['Fernandes', "D'Souza", 'Pereira', 'Rodrigues', 'Gomes', 'Colaco', 'Pinto', 'Dias', 'Mascarenhas', 'Menezes', 'Cardozo', 'Costa', 'Furtado', 'Noronha', 'Vaz', 'Coutinho'];
const M_HIND = ['Datta', 'Gopal', 'Prakash', 'Shantaram', 'Ratnakar', 'Vinayak', 'Suresh', 'Mahesh', 'Narayan', 'Ganesh', 'Sanjay', 'Uday', 'Raghu', 'Vishnu', 'Prasad', 'Anant'];
const F_HIND = ['Sunita', 'Kamala', 'Vasanti', 'Shobha', 'Laxmi', 'Rekha', 'Sangeeta', 'Sushma', 'Anjali', 'Pooja', 'Savita', 'Usha', 'Geeta', 'Meera'];
const S_HIND = ['Naik', 'Gaonkar', 'Kamat', 'Prabhu', 'Sawant', 'Parab', 'Shirodkar', 'Kerkar', 'Desai', 'Velip', 'Gawas', 'Harmalkar', 'Chodankar', 'Phadte', 'Malik', 'Kakodkar'];
const KIDS_M = ['Rohan', 'Aaron', 'Siddhesh', 'Joel', 'Omkar', 'Ryan', 'Pranav', 'Neil'];
const KIDS_F = ['Riya', 'Shania', 'Sneha', 'Alisha', 'Tanvi', 'Precious', 'Gauri', 'Melissa'];

// a trade: who does it, where (market, church, temple, shore, fields, centre), what they wear and say. {town},
// {village}, {beach}, {church}, {temple} are filled in from the place.
interface Trade {
  job: string; where: 'market' | 'church' | 'temple' | 'shore' | 'beach' | 'fields' | 'centre'; when?: (p: TownProfile) => boolean;
  sex: 'm' | 'f' | 'any'; age?: 'kid' | 'old'; faith?: 'cath' | 'hind'; outfit: Outfit; prop: Prop; hair?: Hair; top: number; bottom: number;
  hint: Cast['hint']; shift?: Cast['shift']; title?: string; lines: string[];
}
const TRADES: Trade[] = [
  { job: 'poder (the baker)', where: 'centre', sex: 'm', outfit: 'shirt', prop: 'basket', top: 0xf2ece0, bottom: 0x3a3a46, hint: 'chatty',
    lines: ['Pom pom! That horn is me, patrao. Poee, pão, kankonn: every morning in {town} since my father\'s time.', 'The oven is lit at four. By six the whole of {village} smells of bread.', 'You want a poee? Hot hot. Eat it with chorizo, then you will know you are in Goa.'] },
  { job: 'vegetable seller', where: 'market', sex: 'f', outfit: 'sari', prop: 'basket', top: 0x2e8b57, bottom: 0x2e8b57, hint: 'chatty',
    lines: ['Fresh bhindi, tambdi bhaji, from my own field in {village}. Take, take!', '{town} market is the best in Goa, patrao. Don\'t tell the others I said so.', 'Monsoon time the vegetables come cheap. Summer, aay, everything costs double.'] },
  { job: 'fish seller', where: 'market', when: p => p.coast || p.river, sex: 'f', outfit: 'sari', prop: 'basket', top: 0x1f8a8a, bottom: 0x1f8a8a, hint: 'chatty',
    lines: ['Bangdo, sungtam, xet! All caught this morning, still looking at you.', 'You know what is Goan lunch? Xit-codi: rice and fish curry. Every day, no complaining.', 'Don\'t bargain like a tourist, patrao. Fifty rupees for these mackerel, final.'] },
  { job: 'fisherman', where: 'shore', when: p => p.coast || p.river, sex: 'm', outfit: 'tee', prop: 'none', top: 0x3a6ea5, bottom: 0x6a5030, hint: 'kind', shift: 'night',
    lines: ['We go out when the stars are still up and come back with the sun.', 'From June to August no fishing, the monsoon is for the fish to have babies.', 'See that canoe? My grandfather built it. Still floats better than the new ones.'] },
  { job: 'lifeguard', where: 'beach', when: p => !!p.beach, sex: 'm', outfit: 'uniform', prop: 'none', hair: 'cap', top: 0xe03a2a, bottom: 0xf2c230, hint: 'precise', shift: 'evening',
    lines: ['Red flag means no swimming, green means okay, patrao. At {beach} the current pulls hard.', 'Every evening some tourist thinks he can swim to Arabia. Every evening I pull him back.', 'Swim between the flags, and never after a big lunch, no?'] },
  { job: 'shack waiter', where: 'beach', when: p => !!p.beach, sex: 'm', outfit: 'tee', prop: 'none', top: 0xf6f2e8, bottom: 0x2b3a6a, hint: 'chatty', shift: 'evening',
    lines: ['Sit, sit! The sunset at {beach} is free, only the lime soda you pay for.', 'December the shacks are full, by May we pack everything and go home.', 'You want fish thali? Prawn curry rice? Chef is my cousin, best in {town}.'] },
  { job: 'beach vendor', where: 'beach', when: p => !!p.beach, sex: 'f', outfit: 'frock', prop: 'basket', top: 0xe05a9a, bottom: 0xe05a9a, hint: 'chatty', shift: 'evening',
    lines: ['Pineapple, mango, coconut! Cut fresh for you, patrao, only fifty.', 'Every day I walk the whole of {beach}, end to end. My legs know the sand.', 'You want a bracelet? For your mother, no? Very nice, very cheap.'] },
  { job: 'boatman', where: 'shore', when: p => p.river, sex: 'm', outfit: 'shirt', prop: 'none', hair: 'grey', age: 'old', top: 0x9a7a4a, bottom: 0x4a4a3a, hint: 'kind',
    lines: ['Before the bridges, the whole of Goa went by boat. My boat, my father\'s boat.', 'At high tide the river comes right up to the fields, at low tide you see the crabs.', 'Mangroves are the river\'s lungs, patrao. Never cut them.'] },
  { job: 'paddy farmer', where: 'fields', when: p => p.fields, sex: 'any', outfit: 'shirt', prop: 'none', hair: 'straw', top: 0xc8b070, bottom: 0x6a5a3a, hint: 'kind',
    lines: ['In June we plant, in October we cut. The rain does the rest.', 'These fields in {village} are older than the church, older than anything.', 'Red rice, patrao. That is what you eat with your fish curry, from fields like this.'] },
  { job: 'toddy tapper (render)', where: 'fields', when: p => p.coast || p.fields, sex: 'm', outfit: 'shirt', prop: 'none', hair: 'black', top: 0x8a6a3a, bottom: 0x3a3a2a, hint: 'chatty',
    lines: ['Up the palm in the morning, up the palm in the evening. Forty trees a day, men!', 'The sap becomes vinegar for the sorpotel, and the bakers use it for the bread.', 'Don\'t try climbing, patrao. It looks easy only. Took me ten years to learn.'] },
  { job: 'cashew farmer', where: 'fields', when: p => p.hills, sex: 'any', outfit: 'shirt', prop: 'basket', top: 0xd8a040, bottom: 0x5a4a2a, hint: 'kind',
    lines: ['March to May, the cashew time. Red and yellow fruit, the nut hanging below like a hook.', 'The fruit we crush for urrak; the nut we roast. Smoke everywhere, nice smell.', 'Up in these hills above {village}, every family has some cashew trees.'] },
  { job: 'cowherd', where: 'fields', when: p => p.fields || p.hills, sex: 'm', age: 'kid', outfit: 'tee', prop: 'none', top: 0xe0e0d0, bottom: 0x4a5a6a, hint: 'chatty',
    lines: ['Our cows know the way home better than me. They stop for the bus also!', 'That one is Kali, that one is Gauri. Gauri is naughty, she eats the neighbour\'s flowers.', 'After school I take them to the field near {village}. Easy job, only boring.'] },
  { job: 'parish priest', where: 'church', when: p => !!p.church, sex: 'm', faith: 'cath', title: 'Fr.', outfit: 'cassock', prop: 'none', hair: 'grey', top: 0xf2f0ea, bottom: 0xf2f0ea, hint: 'kind',
    lines: ['Welcome to {church}, my child. Mass is at seven, and the feast is the best day of the year.', 'For the feast, the whole of {town} comes: the band, the fair, the khaje and the chonya.', 'The bells? They ring for the Angelus, at noon and at six. Old habit, nice habit.'] },
  { job: 'sacristan', where: 'church', when: p => !!p.church, sex: 'm', faith: 'cath', outfit: 'shirt', prop: 'none', hair: 'bald', age: 'old', top: 0xf2f2f2, bottom: 0x2a2a2a, hint: 'precise',
    lines: ['Forty years I have rung the bells at {church}. Never late. Once, maybe twice.', 'The altar was painted in Portuguese times. Don\'t touch, only look.', 'Candles, flowers, keys: everything here is my job. The priest only does the talking.'] },
  { job: 'temple priest', where: 'temple', when: p => !!p.temple, sex: 'm', faith: 'hind', outfit: 'kurta', prop: 'none', hair: 'bald', top: 0xf6e8c8, bottom: 0xf6e8c8, hint: 'kind',
    lines: ['Come, take prasad. {temple} has been here for many hundred years.', 'At the jatra the whole village comes: the palkhi goes round the temple with drums.', 'Shigmo time you should come, patrao. Colour, music, the big floats. Whole Goa dances.'] },
  { job: 'flower seller', where: 'temple', when: p => !!p.temple, sex: 'f', faith: 'hind', outfit: 'sari', prop: 'basket', hair: 'bun', top: 0xf28a1a, bottom: 0xf28a1a, hint: 'chatty',
    lines: ['Abolim, mogra, zendu! Fresh garlands for the temple, for your hair also.', 'Every girl in {village} wears abolim in her hair for the festival. Orange, like the sun.', 'I tie two hundred garlands a day. My fingers are faster than a machine.'] },
  { job: 'bus conductor', where: 'centre', sex: 'm', outfit: 'shirt', prop: 'bag', top: 0x5a7ab0, bottom: 0x3a3a3a, hint: 'chatty',
    lines: ['{town}, {town}, {town}! Margao-Panjim-Mapusa, all buses here. Jump in, move inside!', 'There is always space in a Goa bus, patrao. Always. Even when there isn\'t.', 'Ticket fifteen rupees. Change you get tomorrow. Joking, joking!'] },
  { job: 'motorcycle pilot', where: 'centre', sex: 'm', outfit: 'shirt', prop: 'none', top: 0xf2c230, bottom: 0x3a3a3a, hint: 'chatty',
    lines: ['Yellow bike, yellow mudguard: that is the pilot, Goa\'s own taxi. Only in Goa, men.', 'From here to {village}? Thirty rupees. Hold tight, the road has potholes like moon.', 'Forty years ago my father started this. Now Uber is coming. Let them try our roads!'] },
  { job: 'school teacher', where: 'centre', sex: 'f', outfit: 'sari', prop: 'bag', top: 0x7a5ab0, bottom: 0x7a5ab0, hint: 'precise',
    lines: ['Konkani is our mother tongue, Marathi and English and Hindi we learn also. Four languages, patrao!', 'Monsoon holidays are when the rain is so heavy that no one can reach school.', 'Do you know why {town} is called {town}? Go and ask the oldest person you meet.'] },
  { job: 'schoolgirl', where: 'centre', sex: 'f', age: 'kid', outfit: 'frock', prop: 'schoolbag', top: 0xf2f2f8, bottom: 0x2b3a6a, hint: 'chatty',
    lines: ['Our school bus is never on time, so we walk. And buy chikki on the way.', 'You are from where? Panjim? Big city! Here in {town} everybody knows my mother.', 'Holidays I go to my grandmother in {village}. She has mangoes and a well.'] },
  { job: 'schoolboy', where: 'centre', sex: 'm', age: 'kid', outfit: 'tee', prop: 'schoolbag', top: 0xf6f2e8, bottom: 0x2b3a6a, hint: 'chatty',
    lines: ['Football after school! Goa plays football, not cricket. Okay, cricket also.', 'In the monsoon we catch fish in the fields with a towel. Very easy, try.', 'My uncle is in the Gulf. Every December he comes with chocolates.'] },
  { job: 'retired uncle on the balcão', where: 'centre', sex: 'm', age: 'old', outfit: 'shirt', prop: 'cane', hair: 'grey', top: 0xe8e0d0, bottom: 0x6a6a5a, hint: 'vague',
    lines: ['In my time {town} had only one car, the doctor\'s. Now see, traffic like Bombay.', 'Sit, sit on the balcão. Nothing to do, all day to do it. Susegad, patrao.', 'I worked in Kuwait thirty years. Came back for this: the rain, the fish, the quiet.'] },
  { job: 'aunty with all the news', where: 'centre', sex: 'f', age: 'old', outfit: 'frock', prop: 'umbrella', hair: 'grey', top: 0x6aa0d0, bottom: 0x6aa0d0, hint: 'chatty',
    lines: ['You heard? The {village} wedding is next Saturday. Whole village invited, even the dogs.', 'Don\'t tell anyone I told you, but the baker\'s son is going to Canada.', 'I know everyone in {town}. Everyone. Ask me anything. Anything.'] },
  { job: 'tailor', where: 'market', sex: 'm', outfit: 'kurta', prop: 'none', top: 0xd8d0c0, bottom: 0xd8d0c0, hint: 'precise',
    lines: ['Feast is coming, everybody wants new clothes. I sleep after the feast.', 'Measure twice, cut once. My father said it, his father said it.', 'That shirt is from China? Come, I will make you a proper one. Two days.'] },
  { job: 'scooter mechanic', where: 'centre', sex: 'm', outfit: 'tee', prop: 'none', top: 0x5a5a5a, bottom: 0x3a3a3a, hint: 'grumpy',
    lines: ['Puncture, puncture, puncture. These roads give me business, thank God.', 'Every family in {town} has two scooters and one is always here with me.', 'Kick-start, patrao. Never trust the button.'] },
  { job: 'chai and bhaji stall', where: 'market', sex: 'f', outfit: 'sari', prop: 'none', hair: 'bun', top: 0xd85a2a, bottom: 0xd85a2a, hint: 'chatty',
    lines: ['Bhaji-pav and chai, best breakfast in Goa. Mirchi bhaji also, if you are brave.', 'The bus drivers, the police, the teachers: everybody stops here before work.', 'Patal bhaji, tomato onion, hot hot. Ten rupees, patrao.'] },
  { job: 'forest guard', where: 'fields', when: p => p.forest, sex: 'm', outfit: 'uniform', prop: 'none', hair: 'cap', top: 0x5a6a3a, bottom: 0x5a6a3a, hint: 'precise',
    lines: ['These forests go all the way up the Ghats. Tigers also, once in a while.', 'Hornbills, gaur, black panther: more animals here than people in {town}.', 'Stay on the path, patrao, and don\'t feed the monkeys. They remember.'] },
  { job: 'ore truck driver', where: 'centre', when: p => p.hills && !p.coast, sex: 'm', outfit: 'shirt', prop: 'none', top: 0x8a4a2a, bottom: 0x3a3a2a, hint: 'grumpy',
    lines: ['Iron ore, red dust everywhere. My truck is red, my shirt is red, even my lunch tastes red.', 'The mines gave work to everybody in {village}. Now half are closed.', 'The barges took the ore down the river to Marmagao. Whole day, up and down.'] },
];

/** The profile of a piece of Goa, read from its map. */
export function townProfile(d: PanjimData, key: string): TownProfile {
  const it = townProfileSteps(d, key); for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** The same, yielding whenever its few milliseconds are up (it reads the whole piece's map: tens of milliseconds for a
 *  big one, made while you play). */
export function* townProfileSteps(d: PanjimData, key: string): Generator<void, TownProfile> {
  const due = slicer();
  let seed = 7; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W = d.W, H = d.H, at = (x: number, y: number) => d.rows[y]?.[x];
  let water = 0, sand = 0, field = 0, forest = 0, n = 0;
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { if (x === 0 && due()) yield; const c = at(x, y); n++; if (c === 'W') water++; else if (c === 'S' || c === 'B') sand++; else if (c === 'P' || c === 'G') field++; else if (c === 'F' || c === 'M') forest++; }
  let hi = 0; for (const e of d.elev) hi = Math.max(hi, e);
  const town = d.places[0]?.[0] ?? 'Goa';
  const tile = (p: [string, number, number] | undefined) => (p ? { x: p[1] * T, z: p[2] * T } : { x: W * T / 2, z: H * T / 2 });
  const centre = tile(d.places[0]);
  const near = <X extends { x: number; z: number }>(list: X[]): X | null => list.sort((a, b) => Math.hypot(a.x - centre.x, a.z - centre.z) - Math.hypot(b.x - centre.x, b.z - centre.z))[0] ?? null;
  const named = (style: string) => { const l = (d.named ?? []).filter(q => q[0] === style).map(q => ({ name: q[1], x: q[2] * T, z: q[3] * T })); const b = near(l); return b ? { name: b.name, at: { x: b.x, z: b.z } } : null; };
  const shops = (d.shops ?? []).map(s => ({ x: s[2] * T, z: s[3] * T }));
  const marketAt = shops.length ? { x: shops.reduce((a, s) => a + s.x, 0) / shops.length, z: shops.reduce((a, s) => a + s.z, 0) / shops.length } : centre;
  // the shore: the land tile next to water nearest the town; a field: the nearest field tile
  let shoreAt: Spot | null = null, fieldAt: Spot | null = null, sd = Infinity, fd = Infinity;
  for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
    if (x === 1 && due()) yield;
    const c = at(x, y); if (!c || c === 'W') continue;
    const X = (x + 0.5) * T, Z = (y + 0.5) * T, dd = Math.hypot(X - centre.x, Z - centre.z);
    if ((at(x + 1, y) === 'W' || at(x - 1, y) === 'W' || at(x, y + 1) === 'W' || at(x, y - 1) === 'W') && dd < sd) { sd = dd; shoreAt = { x: X, z: Z }; }
    if ((c === 'P' || c === 'G') && dd > 300 && dd < fd) { fd = dd; fieldAt = { x: X, z: Z }; }
  }
  const bp = d.places.find(p => /beach/i.test(p[0])), beach = bp?.[0] ?? (sand > n * 0.004 ? `${town} beach` : null);
  // the beach: its named place, else the sand nearest the town
  let beachAt: Spot | null = bp ? tile(bp) : null;
  if (!beachAt && beach) { let bd = Infinity; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { if (x === 0 && due()) yield; const c = at(x, y); if (c !== 'S' && c !== 'B') continue; const X = (x + 0.5) * T, Z = (y + 0.5) * T, dd = Math.hypot(X - centre.x, Z - centre.z); if (dd < bd) { bd = dd; beachAt = { x: X, z: Z }; } } }
  const catholic = CATHOLIC[key] ?? 0.2;
  const name = (sex: 'm' | 'f', cath: boolean) => {
    const first = (sex === 'm' ? (cath ? M_CATH : M_HIND) : (cath ? F_CATH : F_HIND)), last = cath ? S_CATH : S_HIND;
    return `${first[Math.floor(rnd() * first.length)]} ${last[Math.floor(rnd() * last.length)]}`;
  };
  const p: TownProfile = {
    key, town, villages: d.places.slice(1, 12).map(q => q[0]), coast: water > n * 0.05, beach, river: water > n * 0.01, fields: field > n * 0.08, hills: hi > 120, forest: forest > n * 0.15,
    market: shops.length > 10, church: named('church'), temple: named('temple'), centre, marketAt, shoreAt, beachAt, fieldAt, catholic,
    givers: { sweeper: '', baker: '', postman: '', hen: '', henName: ['Pinky', 'Bindu', 'Rani', 'Chikoo', 'Goldie'][Math.floor(rnd() * 5)] },
  };
  const c1 = rnd() < catholic, c2 = rnd() < catholic;
  p.givers = { ...p.givers, sweeper: `${c1 ? 'Tia' : ''} ${name('f', c1).split(' ')[0]}`.trim(), baker: `${name('m', rnd() < catholic).split(' ')[0]} the poder`, postman: `Mr. ${name('m', c2).split(' ')[1]}`, hen: `${c2 ? 'Tia' : 'Mai'} ${name('f', c2).split(' ')[0]}` };
  return p;
}

/** The people of a piece of Goa: the trades that belong there, with names, clothes and lines of their own. */
export function townCast(p: TownProfile): Cast[] {
  let seed = 11; for (const ch of p.key) seed = (seed * 37 + ch.charCodeAt(0)) % 2147483647; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <X,>(a: X[]) => a[Math.floor(rnd() * a.length)];
  const used = new Set<string>();
  const out: Cast[] = [];
  const fill = (s: string) => s.replace(/\{town\}/g, p.town).replace(/\{village\}/g, () => pick(p.villages.length ? p.villages : [p.town])).replace(/\{beach\}/g, p.beach ?? `the beach`)
    .replace(/\{church\}/g, p.church?.name ?? 'the church').replace(/\{temple\}/g, p.temple?.name ?? 'the temple');
  const where = (w: Trade['where']): Spot => {
    const base = w === 'market' ? p.marketAt : w === 'church' ? p.church?.at : w === 'temple' ? p.temple?.at : w === 'shore' ? p.shoreAt : w === 'beach' ? p.beachAt ?? p.shoreAt : w === 'fields' ? p.fieldAt : p.centre;
    const b = base ?? p.centre; return { x: b.x + (rnd() - 0.5) * 60, z: b.z + (rnd() - 0.5) * 60 };
  };
  for (const t of TRADES) {
    if (t.when && !t.when(p)) continue;
    const copies = /seller|farmer|fisherman/.test(t.job) && rnd() < 0.5 ? 2 : 1;
    for (let k = 0; k < copies; k++) {
      const sex: 'm' | 'f' = t.sex === 'any' ? (rnd() < 0.5 ? 'm' : 'f') : t.sex;
      const cath = t.faith ? t.faith === 'cath' : rnd() < p.catholic;
      let nm = '';
      for (let tries = 0; tries < 10 && (!nm || used.has(nm)); tries++) {
        if (t.age === 'kid') nm = pick(sex === 'm' ? KIDS_M : KIDS_F);
        else {
          const first = pick(sex === 'm' ? (cath ? M_CATH : M_HIND) : (cath ? F_CATH : F_HIND)), last = pick(cath ? S_CATH : S_HIND);
          const title = t.title ?? (t.age === 'old' ? (sex === 'm' ? (cath ? 'Uncle' : 'Kaka') : (cath ? 'Tia' : 'Mai')) : '');
          nm = title ? `${title} ${first}` : rnd() < 0.5 ? `${first} ${last}` : first;
        }
      }
      used.add(nm);
      out.push({
        name: nm, job: t.job, outfit: sex === 'f' && t.outfit === 'shirt' ? 'frock' : t.outfit, top: t.top, bottom: t.bottom,
        hair: t.hair ?? (sex === 'f' ? (rnd() < 0.5 ? 'bun' : 'long') : t.age === 'old' ? 'grey' : 'black'), skin: (rnd() < 0.5 ? 1 : 2) as 1 | 2, prop: t.prop,
        kid: t.age === 'kid', old: t.age === 'old', hint: t.hint, shift: t.shift, workAt: where(t.where), lines: t.lines.map(fill),
      });
    }
  }
  // the poee comes from the town's own poder
  const poder = out.find(c => /poder/.test(c.job)); if (poder) p.givers.baker = `${poder.name.split(' ')[0]} the poder`;
  return out;
}
