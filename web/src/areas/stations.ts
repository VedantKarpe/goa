// Goa's railway stations (the tracks, platforms and trains are world/railways.ts): each station's own people, on its
// platform: the station master, the chai man and a porter or vendor, with their own talk about their own station.
import * as THREE from 'three';
import { T, type PanjimData } from '../world/data';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';

type P3 = [Cast, Cast, Cast];
const p = (name: string, job: string, outfit: Cast['outfit'], top: number, bottom: number, hair: Cast['hair'], skin: Cast['skin'], prop: Cast['prop'], hint: Cast['hint'], lines: string[], old = false): Cast =>
  ({ name, job, outfit, top, bottom, hair, skin, prop, hint, lines, old });

/** The stations with people: name, latitude, longitude (OpenStreetMap), and who works there. */
export const STATIONS: [string, number, number, P3][] = [
  ['Madgaon Junction', 15.267483, 73.968113, [
    p('Mr. Rodrigues', 'station master, Madgaon', 'uniform', 0xf2f0e8, 0x1c2a44, 'grey', 1, 'paper', 'precise', ['Madgaon is the big one, patrao. Konkan Railway and the old line both meet here.', 'Vande Bharat to Mumbai leaves on time. Every day. Ask anyone, they will say "Madgaon is never late". Almost.', 'Platform one for the Mumbai side, platform three for Karwar. Do not make me announce it twice.'], true),
    p('Shabbir', 'chai and samosa stall, Madgaon', 'kurta', 0xe8e2d0, 0x3a3a3a, 'topi', 2, 'basket', 'chatty', ['Chai, chai, garam chai! Ten rupees, patrao. Samosa also, fresh fried.', 'Twenty years on this platform. I know which train comes by the smell of the brakes.', 'The Mandovi Express people buy the most. Long journey, empty stomachs.']),
    p('Ramesh', 'porter, Madgaon', 'shirt', 0xc8302a, 0x2b2b33, 'black', 2, 'none', 'grumpy', ['Coolie, sir? Two bags, one hundred. Fixed rate, it is written on my badge.', 'Everybody has wheels on their suitcase now. Wheels are taking my job.', 'Coach S7? That is at the far end, men. Walk fast.'])]],
  ['Vasco da Gama', 15.395274, 73.811286, [
    p('Mrs. D\'Souza', 'station master, Vasco', 'uniform', 0xf2f0e8, 0x1c2a44, 'bun', 1, 'paper', 'precise', ['Vasco is where the line starts, patrao. From here the trains go all the way to Howrah.', 'The port trains carry the ore down here. Big wagons, very slow, very loud.', 'Amaravati Express, Vasco to Howrah. Two days and two nights. Pack food.']),
    p('Anil', 'chai seller, Vasco', 'tee', 0x2f7fc0, 0x3a3a3a, 'black', 2, 'basket', 'chatty', ['Cutting chai, patrao? Sailors and dockers, all drink my tea.', 'From here you can hear the ships blowing their horns at night.', 'Vasco people are port people. We know everyone who comes and goes.']),
    p('Gopal', 'newspaper vendor, Vasco', 'shirt', 0xe8d8b0, 0x6a5a3a, 'grey', 2, 'paper', 'vague', ['Navhind Times, Herald, Lokmat? Take one, read on the train.', 'I sold papers here when the trains still had steam. Now everyone reads the phone.', 'Which train? Ask the madam in the office, I only know the news.'], true)]],
  ['Karmali', 15.490454, 73.924552, [
    p('Mr. Naik', 'station master, Karmali', 'uniform', 0xf2f0e8, 0x1c2a44, 'black', 2, 'paper', 'precise', ['Karmali is the station for Old Goa and Panjim, patrao. The churches are just across the hill.', 'Konkan Railway, opened in 1998. Before that, from here to Mumbai you went by bus or by boat.', 'Look at the lake behind, Carambolim. The birds come every winter.']),
    p('Sunita', 'chai and pav stall, Karmali', 'sari', 0xe07a30, 0xe07a30, 'bun', 2, 'basket', 'kind', ['Chai and pav-bhaji, patrao. My bhaji is the best on the Konkan line.', 'Pilgrims for Old Goa come in big groups in December. That is my best month.', 'Sit, sit, the train is late. Always late when you are hungry.']),
    p('Francis', 'taxi driver, Karmali', 'shirt', 0x3a9a5a, 0xf6f2e8, 'black', 1, 'phone', 'chatty', ['Panjim? Old Goa? Calangute? I take you anywhere, fixed rate, no meter nonsense.', 'The train people all come out at once, then nothing for two hours.', 'My father drove a black-and-yellow taxi from this same spot. Now I have the app also.'])]],
  ['Thivim', 15.629878, 73.877045, [
    p('Mr. Parab', 'station master, Thivim', 'uniform', 0xf2f0e8, 0x1c2a44, 'grey', 2, 'paper', 'precise', ['Thivim is the station for North Goa, patrao. Mapusa, Calangute, Anjuna, all get down here.', 'December, the whole platform is backpacks and surfboards.', 'Mapusa market is on Friday. Go early, before the heat.'], true),
    p('Kamlesh', 'chai seller, Thivim', 'tee', 0xf2c230, 0x3a3a3a, 'black', 2, 'basket', 'chatty', ['Chai, coffee, cold drink! Patrao, you look tired. Chai only will fix it.', 'Foreigners ask for "masala chai". I just call it chai.', 'From here the bus to Mapusa is just outside. Ten minutes.']),
    p('Ravi', 'auto-rickshaw driver, Thivim', 'shirt', 0x2b2b33, 0x6a5a3a, 'cap', 2, 'phone', 'grumpy', ['Calangute, six hundred. Do not bargain, petrol is costly.', 'Everybody wants to go to the beach. Nobody wants to go to the village.', 'Fine, fine, five fifty. Final.'])]],
  ['Pernem', 15.708996, 73.81676, [
    p('Mr. Shetgaonkar', 'station master, Pernem', 'uniform', 0xf2f0e8, 0x1c2a44, 'black', 2, 'paper', 'precise', ['Pernem is the first station in Goa from the Mumbai side, patrao.', 'The longest tunnel on this stretch is just here, the Pernem tunnel. One and a half kilometres in the hill.', 'Arambol, Mandrem, Morjim: get down here, take an auto.']),
    p('Laxmi', 'cashew and kokum seller, Pernem', 'sari', 0x6a3a8a, 0x6a3a8a, 'bun', 2, 'basket', 'kind', ['Cashew, kokum, mango pickle! From our own village, patrao.', 'The cashew season is March-April. The whole of Pernem smells of feni then.', 'Take one packet for your mother, no? Very good quality.'], true),
    p('Sagar', 'trackman, Pernem', 'uniform', 0xf26a1a, 0x2b2b33, 'cap', 2, 'none', 'vague', ['Keep away from the line, patrao. The Rajdhani comes through fast.', 'I walk eight kilometres of track every day, checking every bolt.', 'In the monsoon the hill comes down on the tracks. Then we all work day and night.'])]],
  ['Canacona', 15.006842, 74.039489, [
    p('Mrs. Pagi', 'station master, Canacona', 'uniform', 0xf2f0e8, 0x1c2a44, 'bun', 2, 'paper', 'precise', ['Canacona is the last big station in South Goa, patrao. Palolem is just down the road.', 'After here the line goes into Karnataka. Karwar is the next big one.', 'Tourists come with surfboards and leave with sunburn.']),
    p('Uday', 'auto driver, Canacona', 'shirt', 0x2f7fc0, 0xf6f2e8, 'black', 2, 'phone', 'chatty', ['Palolem, Patnem, Agonda, all near. I take you, patrao.', 'Palolem in the evening, the sun goes down right in the middle of the bay. Must see.', 'Off-season I go fishing. In season I drive. Both are good.']),
    p('Sharada', 'fruit seller, Canacona', 'sari', 0x3a9a5a, 0x3a9a5a, 'bun', 2, 'basket', 'kind', ['Bananas, pineapple, jackfruit! All from Canacona.', 'Our village is just behind the hill. Very quiet, not like the beach.', 'Take the small bananas, they are the sweetest.'], true)]],
  ['Kulem', 15.33416, 74.244595, [
    p('Mr. Gawas', 'station master, Kulem', 'uniform', 0xf2f0e8, 0x1c2a44, 'grey', 2, 'paper', 'precise', ['Kulem is the foot of the ghat, patrao. From here the line climbs to Dudhsagar and Castle Rock.', 'The goods trains take an extra engine at the back to push them up the ghat.', 'Dudhsagar falls? From here by jeep, through the forest. Only when the forest is open.'], true),
    p('Prakash', 'jeep driver, Kulem', 'tee', 0x6a8a3a, 0x3a3a3a, 'cap', 2, 'phone', 'chatty', ['Dudhsagar jeep, patrao! Forty-five minutes through the jungle, crossing the river three times.', 'In the monsoon the jeeps stop. Too much water. Then people walk the railway line, which is not allowed!', 'Hold on tight in my jeep. The road is not a road, it is rocks.']),
    p('Bhagyashree', 'snack stall, Kulem', 'sari', 0xc2267a, 0xc2267a, 'bun', 2, 'basket', 'kind', ['Vada pav, bhajji, chai! Eat before the jeep, the road shakes everything out.', 'Every weekend Bengaluru people come for the waterfall. Full crowd.', 'Have you seen the monkeys at the falls? They steal your biscuits, be careful.'])]],
  ['Sanvordem Curchorem', 15.264103, 74.108541, [
    p('Mr. Dessai', 'station master, Sanvordem', 'uniform', 0xf2f0e8, 0x1c2a44, 'black', 2, 'paper', 'precise', ['Sanvordem-Curchorem, the mining country, patrao. The ore came down this line for years.', 'From here the ore trains went to Vasco and the ships took it to Japan and China.', 'The Zuari river is just behind. In the old days the barges carried ore down it too.']),
    p('Rafiq', 'chai seller, Sanvordem', 'kurta', 0xf6f2e8, 0x3a3a3a, 'topi', 2, 'basket', 'chatty', ['Chai, patrao! The miners used to drink ten cups a day.', 'When the mines closed, the town went quiet. Now slowly business is coming back.', 'Curchorem market is good for fish. Ask for the market fish, not the ice fish.']),
    p('Vithal', 'retired miner, Sanvordem', 'shirt', 0x8a6a4a, 0x3a3a3a, 'grey', 2, 'cane', 'vague', ['Thirty years I drove the ore trucks. Red dust everywhere, red houses, red trees.', 'The hills you see, half of them we cut away. Now the forest is growing back.', 'Waiting for the passenger to Kulem. My daughter lives there.'], true)]],
  ['Dudhsagar', 15.31653, 74.306362, [
    p('Mr. Velip', 'station master, Dudhsagar', 'uniform', 0xf2f0e8, 0x1c2a44, 'black', 2, 'paper', 'precise', ['Dudhsagar station: no road, no village, only the forest and the falls, patrao.', 'Trains stop here only for the railway staff. Tourists, please do not walk the track!', 'From the bridge in front of the falls, the passengers all shout. Every single train.']),
    p('Santosh', 'gangman, Dudhsagar', 'uniform', 0xf26a1a, 0x2b2b33, 'cap', 2, 'none', 'grumpy', ['This ghat is the steepest line in this part of India. One in forty, all the way up.', 'In the monsoon the rocks fall. We clear them at night with lamps.', 'Stand back from the edge of the bridge. The wind from the falls is very strong.']),
    p('Rosa', 'cook for the railway staff, Dudhsagar', 'frock', 0x2f7fc0, 0x2f7fc0, 'bun', 1, 'basket', 'kind', ['Fish curry and rice for the staff, patrao. Here we have no hotel, only my kitchen.', 'At night you hear the falls like the sea. You get used to it.', 'Monkeys! Close the door, they will take the rice.'], true)]],
  ['Majorda Junction', 15.313792, 73.921935, [
    p('Mr. Fernandes', 'station master, Majorda', 'uniform', 0xf2f0e8, 0x1c2a44, 'grey', 1, 'paper', 'precise', ['Majorda Junction: here the Konkan line meets the line to Vasco, patrao.', 'Majorda beach is close, the quiet one. Colva is a bit further.', 'Majorda is famous for bread. The poders here bake the best pão in Goa.'], true),
    p('Agnelo', 'poder (baker) on a bicycle, Majorda', 'shirt', 0xf6f2e8, 0x2b2b33, 'black', 1, 'basket', 'chatty', ['Pão, poi, katre! Hot from the oven, patrao. Hear my horn every morning?', 'My grandfather baked for the Portuguese. Same oven, same recipe.', 'Take two poi, eat with chorizo. Then you know Goa.']),
    p('Melvina', 'ticket clerk, Majorda', 'uniform', 0xf2f0e8, 0x1c2a44, 'long', 1, 'phone', 'precise', ['Ticket to Madgaon, ten rupees. Next train in twenty minutes.', 'Most people buy on the app now. I still like the paper tickets.', 'Unreserved is coach at the back, patrao. General.'])]],
  ['Verna', 15.353851, 73.912494, [
    p('Mr. Colaco', 'station master, Verna', 'uniform', 0xf2f0e8, 0x1c2a44, 'black', 1, 'paper', 'precise', ['Verna, the factories station, patrao. The industrial estate is just up the plateau.', 'The Verna tunnel is right next to us. Trains come out of the hill like magic.', 'Office people in the morning, office people in the evening. In between, very quiet.']),
    p('Joseph', 'security guard, Verna', 'uniform', 0x3a4a6a, 0x3a4a6a, 'cap', 1, 'none', 'grumpy', ['Do not park the bike there, patrao. Only staff.', 'I watch the station at night. Only frogs and the goods trains.', 'Verna plateau in the monsoon is all green and full of fog. Beautiful, but cold for us.'], true),
    p('Asha', 'chai and vada stall, Verna', 'sari', 0xf2c230, 0xf2c230, 'bun', 2, 'basket', 'kind', ['Chai and batata vada, patrao. The factory boys finish everything by nine.', 'My stall is my office. Better view than theirs.', 'Have one more vada, you are too thin.'])]],
  ['Dabolim', 15.387177, 73.851524, [
    p('Mr. Pai', 'station master, Dabolim', 'uniform', 0xf2f0e8, 0x1c2a44, 'grey', 2, 'paper', 'precise', ['Dabolim station is for the airport, patrao. The planes land right over the line.', 'When the jets take off, the windows shake. Twenty years, I still look up.', 'Airport is five minutes by taxi. Do not walk with the luggage, it is uphill.'], true),
    p('Nitin', 'taxi driver, Dabolim', 'shirt', 0xf6f2e8, 0x2b2b33, 'black', 2, 'phone', 'chatty', ['Airport, patrao? Or Vasco, or Bogmalo beach? All close.', 'Bogmalo is small but very nice, near the naval base. Fresh fish at the shacks.', 'The Navy planes practise on Thursdays. Very loud, very fast.']),
    p('Meena', 'flower seller, Dabolim', 'sari', 0xe07a30, 0xe07a30, 'bun', 2, 'basket', 'kind', ['Mogra, abolim, marigold! For the temple or for your hair, patrao?', 'Abolim is the Goan flower. Orange like the sunset.', 'Every morning I make the garlands before the first train.'])]],
];

export function stationsOn(d: PanjimData) {
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), ky = 110540;
  return STATIONS.map(([name, la, lo, cast]) => ({ name, cast, x: (lo - lon) * kx + d.W * T / 2, z: (lat - la) * ky + d.H * T / 2 }))
    .filter(s => s.x > 0 && s.z > 0 && s.x < d.W * T && s.z < d.H * T);
}

export function build(ctx: AreaContext, which: string): AreaInstance {
  const group = new THREE.Group(); group.name = 'station ' + which;
  const st = stationsOn(ctx.d).find(s => s.name === which);
  if (!st) return { group };
  // each at their own spot along the platform (a few metres apart, either side of the line)
  const spots: [number, number][] = [[6, -14], [-6, 10], [7, 26]];
  const cast = st.cast.map((c, i) => ({ ...c, lines: [...c.lines], workAt: { x: st.x + spots[i][0], z: st.z + spots[i][1] } }));
  return { group, cast };
}
