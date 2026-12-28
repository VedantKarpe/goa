// Where a ride can begin: real places of Tiswadi by latitude and longitude (from OpenStreetMap), and which way to face.
import type { Area } from './areas';
export interface Place { id: string; name: string; x: number; z: number; h?: number }
const CLAT = 15.504804, CLON = 73.833079, KX = 111320 * Math.cos(CLAT * Math.PI / 180);
export const onMap = (la: number, lo: number): [number, number] => [(lo - CLON) * KX + 9480, (CLAT - la) * 110540 + 6400];
const at = (id: string, name: string, x: number, z: number, h?: number): Place => ({ id, name, x, z, h });
/** The bigger places of another part of Goa, from the map's own names. */
export async function placesIn(a: Area): Promise<Place[]> {
  const all = await fetch('/data/placenames.json').then(r => r.json()) as [string, number, number, number][], [x0, z0, x1, z1] = a.own;
  return all.map(([name, rank, la, lo]) => { const [x, z] = onMap(la, lo); return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, ''), name, x, z, rank }; }).filter(p => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1).sort((p, q) => p.rank - q.rank).slice(0, 24);
}
/** (Positions are the map's own for each name.) */
export const PLACES: Place[] = [
  at('june', '18th June Road', 8905, 7064, 2.6), at('church', 'Church Square', 8990, 7075, 0.1), at('fontainhas', 'Fontainhas', 9240, 7500, -1.5), at('patto', 'Patto', 9731, 7467), at('altinho', 'Altinho', 8749, 8270), at('atal', 'Atal Setu', 9962, 7420, -1.6),
  at('miramar', 'Miramar', 6880, 8860), at('caranzalem', 'Caranzalem', 6843, 10048), at('donapaula', 'Dona Paula', 6468, 11795), at('university', 'Goa University', 9708, 11430), at('taleigao', 'Taleigao', 8774, 10413), at('santacruz', 'Santa Cruz', 10540, 9030), at('bambolim', 'Bambolim', 11940, 10910),
  at('ribandar', 'Ribandar', 13220, 6820), at('oldgoa', 'Old Goa', 17975, 6660), at('corlim', 'Corlim', 21657, 7504), at('karmali', 'Karmali', 20101, 8637), at('kumbharjua', 'Kumbharjua', 21712, 5228), at('divar', 'Divar island', 17300, 3950), at('chorao', 'Chorao island', 13980, 2290),
  at('goavelha', 'Goa Velha', 14577, 13341), at('pilar', 'Pilar', 16128, 13280), at('neura', 'Neura', 19033, 13002), at('agassaim', 'Agassaim', 16510, 15079),
];
