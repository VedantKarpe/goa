// Goa's private museums: where each stands, its real outline (OpenStreetMap), and the form its photographs show. Small
// on purpose: main.ts needs it to keep the map's plain block off each museum before the area loads.
//
// They go unnamed for now ("a museum of ..."): each one's own name goes in once that museum has agreed to be in the
// game. A museum the map has no building for (only a point) gets no invented one: its marker, card and people only.
import { T, type PanjimData } from '../world/data';

/** One building of a museum: its outline (metres east and north of `at`), and how it looks. */
export interface MuseumBlock {
  at: [number, number];                 // the outline's middle (lat, lon)
  ring: [number, number][];             // OpenStreetMap way, metres east, north
  osm: number;                          // the way's id
  form: 'house' | 'brickship' | 'whitecube' | 'pavilion';
  h: number;                            // wall height, metres
  storeys: number;
  wall: number; trim?: number; roof?: number;
}
export interface MuseumSpot {
  id: string; at: [number, number]; blocks: MuseumBlock[];
  /** The property, where the map wrongly has it as one big building (metres east, north of `at`): big blocks in it go. */
  grounds?: [number, number][];
}

export const MUSEUMS: MuseumSpot[] = [
  // Torda: a museum of Goan houses in a brick building shaped like a ship's prow, narrow at the foot and leaning out above,
  // with round porthole windows and a white band (photos; 3 storeys)
  { id: 'torda', at: [15.53034, 73.840649], blocks: [{ at: [15.53034, 73.840649], osm: 430464484, form: 'brickship', h: 10.5, storeys: 3, wall: 0x8c4836, trim: 0xf2eee4,
    ring: [[-20.0, -16.2], [15.8, 1.1], [19.4, 5.3], [17.9, 9.8], [12.2, 11.8], [-25.4, 4.3]] }] },
  // Pilerne: a contemporary art museum, three storeys of sharp white walls with tall pointed openings, a sculpture garden
  { id: 'pilerne', at: [15.525664, 73.795284], blocks: [{ at: [15.525664, 73.795284], osm: 1372586500, form: 'whitecube', h: 10.5, storeys: 3, wall: 0xf4f2ec,
    ring: [[-3.9, -19.1], [0.4, -14.0], [4.3, -16.6], [12.8, -5.0], [16.8, -3.7], [8.0, 17.6], [4.4, 14.2], [1.1, 24.6], [-12.8, 19.0], [-7.8, 7.7], [-19.6, -5.6]] }] },
  // São Pedro: a 16th-century manor house, white with blue trim, a red-tiled roof, two storeys (the house, way 1349153515;
  // the museum's mapped outline, way 1349153514, is its garden)
  { id: 'saopedro', at: [15.499793, 73.894123], blocks: [{ at: [15.499728, 73.894148], osm: 1349153515, form: 'house', h: 7.2, storeys: 2, wall: 0xf4f0e6, trim: 0x3a6fb0,
    ring: [[-13.3, 2.0], [-16.1, 14.4], [11.2, 20.6], [14.1, 8.3], [5.5, 6.3], [8.0, -4.5], [13.5, -3.2], [15.6, -12.1], [3.3, -14.9], [1.9, -8.9], [-9.4, -11.5], [-11.6, -2.1], [-4.2, -0.4], [-5.2, 3.9]] }] },
  // Old Goa: the museum of Christian art, inside the old convent (the map has the convent's point only)
  { id: 'oldgoa-art', at: [15.501247, 73.906953], blocks: [] },
  // Old Goa: a wax museum in a white single-storey house with a curved gable over the gate and a tiled roof
  { id: 'oldgoa-wax', at: [15.500269, 73.913796], blocks: [{ at: [15.500269, 73.913796], osm: 430170196, form: 'house', h: 5.4, storeys: 1, wall: 0xf6f3ea, trim: 0xb8302a,
    ring: [[-13.4, 6.9], [-14.3, -9.3], [20.3, -10.3], [20.8, 5.7]] }] },
  // Candolim: a wax museum in a big red hall (photos: red walls and roof, a lit-up board over the front)
  { id: 'candolim-wax', at: [15.560875, 73.763433], blocks: [{ at: [15.560786, 73.76345], osm: 1324962627, form: 'pavilion', h: 6.2, storeys: 1, wall: 0xa8282c, roof: 0x7a2024,
    ring: [[7.6, -21.5], [-23.8, -13.1], [-11.4, 32.3], [20.0, 23.9]] }] },
  // Loutolim: an open-air museum of a Goan village on a hillside (the map has its point only)
  { id: 'loutolim', at: [15.339748, 73.98668], blocks: [] },
  // Chandor: the great two-winged mansion, yellow with white mouldings, two storeys, tiled roofs (its two wings)
  // (OpenStreetMap has the whole property, way 1408882771, as one building: the map's giant block over it goes)
  { id: 'chandor-mansion', at: [15.261278, 74.043565], grounds: [[-60.5, 57.2], [37.4, 36.6], [70.0, 18.3], [58.5, -35.8], [22.5, -36.9], [7.5, -57.8], [-74.9, -38.7]], blocks: [
    { at: [15.261305, 74.043543], osm: 1408882772, form: 'house', h: 8.0, storeys: 2, wall: 0xeac655, trim: 0xf6f2e8,
      ring: [[-7.1, 30.1], [33.5, 22.2], [31.3, 11.2], [4.4, 16.4], [-2.9, -20.9], [-8.2, -19.8], [-11.2, -35.1], [-19.5, -33.5], [-13.0, -0.8]] },
    { at: [15.261434, 74.043218], osm: 1408882770, form: 'house', h: 8.0, storeys: 2, wall: 0xeac655, trim: 0xf6f2e8,
      ring: [[21.9, -15.1], [-9.7, -8.9], [-8.6, -3.5], [-29.1, 0.5], [-24.1, 26.0], [27.7, 15.9]] }] },
  // Chandor: an old family house, deep pink-red with white, two storeys
  { id: 'chandor-house', at: [15.255674, 74.051853], blocks: [{ at: [15.255699, 74.051846], osm: 432985467, form: 'house', h: 7.0, storeys: 2, wall: 0xc4574e, trim: 0xf6f2e8,
    ring: [[-6.2, 4.5], [-3.7, -9.1], [9.5, -6.6], [6.6, 6.7]] }] },
  // Benaulim: a museum of Goa's old tools and ways, in terracotta-red houses with cream pilasters and tiled roofs
  { id: 'benaulim', at: [15.264821, 73.941344], blocks: [{ at: [15.265016, 73.941179], osm: 1451966300, form: 'house', h: 4.6, storeys: 1, wall: 0xb5532f, trim: 0xf0e6c8,
    ring: [[14.2, 7.1], [15.1, 3.0], [16.7, -3.9], [18.4, -11.4], [-21.0, -19.9], [-26.9, 7.4], [-16.5, 9.4], [-14.3, 1.0]] }] },
  // Nuvem: a museum of old cars (the map's own block stands for it: its outside is not in the photos)
  { id: 'nuvem', at: [15.320844, 73.941655], blocks: [] },
  // Colvale: a museum of Goan dress in an old Portuguese house (the map has its point only)
  { id: 'colvale', at: [15.644953, 73.833597], blocks: [] },
];

/** A museum's place on the loaded map (world metres), and each building's outline there. */
export interface MuseumHere { id: string; x: number; z: number; blocks: (MuseumBlock & { p: [number, number][] })[]; grounds: [number, number][] | null }

function world(d: PanjimData, lat: number, lon: number) {
  const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
  return { x: (lon - clon) * kx + d.W * T / 2, z: (clat - lat) * ky + d.H * T / 2 };
}

/** The museums on this map. */
export function museumsOn(d: PanjimData): MuseumHere[] {
  if ((d as { away?: string }).away) return [];
  const out: MuseumHere[] = [];
  for (const m of MUSEUMS) {
    const c = world(d, m.at[0], m.at[1]);
    if (c.x < 50 || c.z < 50 || c.x > d.W * T - 50 || c.z > d.H * T - 50) continue;
    out.push({ id: m.id, ...c, grounds: m.grounds ? m.grounds.map(([e, n]) => [c.x + e, c.z - n] as [number, number]) : null, blocks: m.blocks.map(b => { const o = world(d, b.at[0], b.at[1]); return { ...b, p: b.ring.map(([e, n]) => [o.x + e, o.z - n] as [number, number]) }; }) });   // (world z runs south)
  }
  return out;
}

/** Is a point inside an outline? */
export function inRing(p: [number, number][], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Does a map block (its middle, world metres; its area, m²) stand where a museum building now stands? */
export function underMuseum(ms: MuseumHere[], x: number, z: number, area = 0): boolean {
  for (const m of ms) {
    if (Math.abs(x - m.x) > 200 || Math.abs(z - m.z) > 200) continue;
    for (const b of m.blocks) if (inRing(b.p, x, z)) return true;
    if (m.grounds && area > 3000 && inRing(m.grounds, x, z)) return true;
  }
  return false;
}
