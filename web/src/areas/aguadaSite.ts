// Fort Aguada's lower fort at Sinquerim: the round bastion in the surf, its causeway and the long sea walls
// (OpenStreetMap way 156595303), metres east and north of the bastion's middle; world z runs south. Small on purpose:
// the sea needs it (world/terrain.ts), to break its waves on the walls.
import { T, type PanjimData } from '../world/data';

export const AGUADA_LOWER: [number, number] = [15.4985139, 73.7663641];
const RING = [18.7, -62, -1.7, -87.3, -13.5, -98.9, -20.3, -100.8, -25.9, -100.7, -107.5, -77.6, -116.7, -72.5, -150, -96.4, -156.3, -91.2, -159.8, -92.8, -163.9, -95.6, -167.5, -102.7, -164.9, -106.4, -161.4, -110.7, -155.9, -112.2, -144.4, -104.2, -146.9, -100, -138.3, -93.8, -116.8, -78.2, -26, -105.6, -18.3, -106.8, -10, -103.2, -1.5, -95.3, 9.5, -82.3, 29.4, -58.7, 36.7, -49.3, 44.3, -45.7, 101, -29.3, 147.1, -18, 192.1, -6.9, 182.8, 1.6, 121.3, -16, 50.8, -36.2, 39.4, -39.7, 34.9, -36.5, 24.4, -25.3, 13.4, -12.8, 8.9, -7.3, 9.7, -4, 10.4, -0.3, 7.1, 7, 2.3, 10.3, -3.1, 10.6, -9.2, 7.9, -11.9, 5.1, -13.7, 0.4, -13.2, -4.2, -10.9, -8.9, -7.8, -11.9, -1, -13.7, 3.2, -12.5, 16.9, -26.2, 30.3, -40.4, 31.5, -44.7];
/** The walls as world points, or null where this map does not reach them. */
export function aguadaWalls(d: PanjimData): { x: number; z: number; ring: [number, number][] } | null {
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), ky = 110540;
  const x = (AGUADA_LOWER[1] - lon) * kx + d.W * T / 2, z = (lat - AGUADA_LOWER[0]) * ky + d.H * T / 2;
  if (!(x > -300 && z > -300 && x < d.W * T + 300 && z < d.H * T + 300)) return null;
  const ring: [number, number][] = []; for (let i = 0; i < RING.length; i += 2) ring.push([x + RING[i], z - RING[i + 1]]);
  return { x, z, ring };
}
