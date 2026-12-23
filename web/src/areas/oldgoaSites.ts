// Old Goa's four great sights as Blender models, each standing on its own OpenStreetMap outline: the Basilica of Bom
// Jesus, the Sé Cathedral, St Cajetan and the ruins of St Augustine (tools/blender_{bomjesus,secathedral,stcajetan,
// staugustine}.py). Small on purpose: main.ts needs the outlines to keep the map's plain blocks off them before the
// models load. Metres east and north of each model's origin; world z runs south.
import { T, type PanjimData } from '../world/data';

export type SiteId = 'bomjesus' | 'secathedral' | 'stcajetan' | 'staugustine';
interface Def { at: [number, number]; front: [number, number]; rings: number[][] }   // latitude and longitude; a point before the front door, whose ground the model stands on
const DEFS: Record<SiteId, Def> = {
  bomjesus: { at: [15.50091, 73.91165], front: [-37, 6], rings: [   // relation 3569663, with the Professed House
    [-29.9, 15.8, -33.3, 4, -36.2, -5.9, -55.1, -0.4, -57.5, -8.7, -91.8, 1.3, -103.7, -39.1, -92.7, -42.3, -90.4, -34.4, -87.9, -26, -83.6, -27.2, -82.3, -22.8, -86.6, -21.5, -85.7, -18.3, -79.6, -20.1, -78.1, -15, -66.8, -18.2, -52.5, -22.4, -53.1, -24.4, -42.8, -27.4, -44.7, -33.8, -47.1, -42, -8.8, -53.1, -5.7, -42.8, -1, -44.2, -4.9, -57.3, -2, -58.1, -2.8, -60.6, 5.4, -63, 6.2, -60.5, 9.6, -61.5, 20.4, -24.9, 17.6, -24.1, 19.5, -17.9, 26.1, -19.8, 30.2, -6, 15.3, -1.7, 18.6, 9.8, 9.3, 12.4, 8.2, 8.8, 7.2, 5.1],
  ] },
  secathedral: { at: [15.50385, 73.91243], front: [21, 2], rings: [   // way 201243945
    [-42.1, 13.6, -40.3, 14.2, -40, 13.6, -4.6, 25.1, -3.9, 22.9, -3.3, 23.1, -1.8, 17, -0.4, 17.4, -2.1, 23.5, 6.3, 26.2, 8, 20.6, 10.2, 21.2, 11.1, 18.3, 10.4, 18.2, 12, 12.6, 13, 12.9, 13.4, 11.3, 12.6, 11.1, 14.9, 3.6, 15.7, 3.8, 16.1, 2.2, 15.6, 1.9, 16.1, 0.1, 16.9, 0.3, 17.3, -1.2, 16.5, -1.6, 18.1, -6.9, 19.1, -6.8, 19.4, -7.9, 19.9, -9.3, 18.5, -9.7, 18.2, -9, 17.6, -9.1, 19.4, -15.7, 2.4, -21.5, 2.8, -23.1, -4.6, -25.6, 0.1, -39.9, -19.3, -45.9, -22.7, -35.4, -13.2, -32.5, -14.1, -29.8, -17.5, -30.9, -17.2, -31.9, -19.5, -32.6, -19.9, -31.5, -22.1, -32.2, -22.4, -31.5, -27.1, -33, -26.8, -33.7, -28.5, -34.2, -28.6, -33.5, -32.5, -34.8, -37.2, -36.3, -42.3, -21.8, -63.9, -29.3, -70.3, -9.6, -65.5, -7.6, -64.9, -9.5, -60.8, -8, -70.1, 14.8, -60.6, 19.1, -52.3, -5.6, -37.9, -0.7],
  ] },
  stcajetan: { at: [15.505639, 73.915244], front: [-31, -9], rings: [   // ways 1467001285, 477447701 and 1349252642
    [15.7, 10.5, 21.9, -12.9, 15.7, -14.8, 13.3, -16.2, -20.4, -25.2, -28, 3.3, -29.9, 9.9, -17.1, 13.5, 12.7, 21.6],
    [-17.1, 13.5, -29.9, 9.9, -31.3, 14.9, -35.3, 29.8, 42.8, 50.6, 45.1, 42.1, 20.5, 35.6, 24.2, 22.1, 57.3, 30.6, 60.3, 17.9, 52.4, 15.6, 51.7, 17.8, 24.8, 10.1, 23.9, 13.1, 15.7, 10.5, 12.7, 21.6, 9.3, 35.3, -20.4, 27.3],
    [-28, 3.3, -40.2, -0.1, -48.3, -2.4, -76.8, -9.5, -87.6, 31.8, -78.3, 34.1, -70.7, 4.6, -59.7, 7.2, -60.9, 14.1, -53, 16.2, -51.4, 9.8, -31.3, 14.9, -29.9, 9.9],
  ] },
  staugustine: { at: [15.500509, 73.906358], front: [11, -1], rings: [   // way 1349501088 (the tower) and the ruined walls
    [6.5, 5.7, 6.9, 4.2, 6.2, 4, 7.7, -2.5, 8.4, -2.3, 8.9, -4.7, -11.3, -9.3, -13.1, -1.7, -13.4, -0.3, -13.7, 1],
    [12.6, -100, -14.3, -105.4, -19.8, -78.4, 7.1, -73],
    [-6.7, -70.3, 1.7, -68.6, 0.2, -61.2, -8.6, -62.9, -8.8, -61.6, 3, -59.2, 4.6, -67.2, 6.1, -66.8, 6.6, -69, -6.4, -71.6],
    [-21.8, -73.3, -9.7, -70.9, -9.5, -72.2, -21.6, -74.6],
    [10.5, -71.6, 11.8, -71.3, 14.4, -84.2, 13.2, -84.5],
    [-13.2, -118.6, -12.5, -118.5, -12.9, -116.6, -11.6, -116.4, -11.2, -118.2, -6.7, -117.3, -8.2, -109.5, -13.1, -110.5, -12.3, -114.4, -13.4, -114.6, -14.2, -110.7, -14.7, -110.8, -15, -109.7, 13.5, -104, 13.7, -105.1, -6.7, -109.2, -5.3, -117, -4.6, -116.9, -4.3, -118, -12.9, -119.7],
    [-4.2, -123.7, -14.8, -125.8, -16.1, -120.3, -19, -120.9, -18.5, -123.7, -22.4, -124.5, -23, -121.7, -25.4, -122.2, -42.7, -37.1, -41.1, -36.8, -33.1, -75.8, -25.6, -74.3, -27, -67.4, -33.7, -68.7, -34, -67.1, -28.1, -65.9, -32.4, -44.6, -30.9, -44.3, -26.6, -65.6, -25.7, -65.4, -23.6, -76, -24.5, -76.2, -21, -93.3, -22.6, -93.6, -26.1, -76.5, -32.7, -77.8, -24, -120.7, -22.4, -120.4, -21.8, -123.4, -19.4, -122.9, -20, -120, -17.2, -119.4, -17.6, -117.6, -16.4, -117.4, -16.1, -119.2, -15.5, -119.1, -14.1, -124.9, -4.3, -123],
    [9.8, -23.7, 2.3, -25.2, 3.7, -32, -29, -38.6, -29.4, -36.9, 1.1, -30.8, -0.3, -23.9, 12.5, -21.3, 12.9, -23, 11.5, -23.3, 29.4, -111.2, 4.6, -116.2, 7.3, -129.3, 9.1, -128.9, 11.6, -141.1, -24.7, -148.4, -20.2, -170.7, -23.3, -171.4, -23.5, -170.1, -21.8, -169.8, -26.3, -147.7, -7.6, -143.9, -8.2, -141.1, -11.5, -141.7, -11.8, -140.3, -8.4, -139.6, -10.8, -127.9, -10.1, -127.7, -6.8, -143.7, 10.2, -140.3, 8.2, -130.1, 5.9, -130.5, 3, -116.5, -2.7, -117.6, -2.9, -116.5, 18.6, -112.2, 13.4, -86.9, 14.8, -86.6, 20, -111.9, 27.5, -110.4],
    [-22, -95.8, -20.4, -95.5, -16.4, -115, -18, -115.3],
    [-30.9, -39, -31.9, -39.2, -31.3, -42, -32.9, -42.3, -33.5, -39.5, -37.7, -40.4, -40.3, -27.8, -38.8, -27.5, -36.6, -38.4, -31.4, -37.3],
    [-43, -29.3, -42.6, -31.4, -55.3, -33.9, -55.7, -31.9],
    [-13.4, -0.3, -13.1, -1.7, -42.7, -7.8, -40.5, -18.4, -55.8, -21.6, -55.3, -24.1, -56.9, -24.5, -57.9, -19.5, -42.6, -16.3, -44.6, -6.8],
    [-27.3, -42.2, -1.7, -37.1, 2.1, -55.4, -23.5, -60.6],
  ] },
};

export interface Site { id: SiteId; x: number; z: number; front: { x: number; z: number }; rings: [number, number][][] }   // world metres
const caches = new WeakMap<PanjimData, Site[]>();
/** The sights that stand on this map. */
export function oldGoaSites(d: PanjimData): Site[] {
  const had = caches.get(d); if (had) return had;
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), ky = 110540;
  const cache: Site[] = []; caches.set(d, cache);
  for (const [id, q] of Object.entries(DEFS) as [SiteId, Def][]) {
    const x = (q.at[1] - lon) * kx + d.W * T / 2, z = (lat - q.at[0]) * ky + d.H * T / 2;
    if (!(x > 0 && z > 0 && x < d.W * T && z < d.H * T)) continue;
    cache.push({ id, x, z, front: { x: x + q.front[0], z: z - q.front[1] }, rings: q.rings.map(r => { const p: [number, number][] = []; for (let i = 0; i < r.length; i += 2) p.push([x + r[i], z - r[i + 1]]); return p; }) });
  }
  return cache;
}

const mean = (p: [number, number][]) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
const within = (p: [number, number][], x: number, z: number) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
/** Is this building of the map (its outline in tiles) one the models stand in for? */
export function underSite(sites: Site[], f: readonly number[]): boolean {
  if (!sites.length) return false;
  let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; } x *= 2 * T / f.length; z *= 2 * T / f.length;
  return sites.some(s => Math.hypot(s.x - x, s.z - z) < 200 && s.rings.some(r => { const m = mean(r); return Math.hypot(m[0] - x, m[1] - z) < 3 || within(r, x, z); }));
}
/** The map's plain data round the models, put right once: the map gives the Archbishop's palace the Sé's north transept
 *  (the user's photo 3 shows it is the cathedral's), and draws a path through the foot of St Augustine's tower. */
export function fitOldGoa(d: PanjimData): void {
  const S = oldGoaSites(d), se = S.find(s => s.id === 'secathedral'), au = S.find(s => s.id === 'staugustine');
  if (se) { const c = Math.cos(17.5 * Math.PI / 180), n = Math.sin(17.5 * Math.PI / 180), P = (a: number, b: number): [number, number] => [(se.x + a * c - b * n) / T, (se.z - a * n - b * c) / T];
    const A = P(-36.4, 10.7), B = P(-51.5, 10.4), is = (f: number[], i: number, q: [number, number]) => Math.hypot(f[i] - q[0], f[i + 1] - q[1]) < 0.04;
    for (const b of d.b) { const f = b[0]; for (let i = 0; i + 3 < f.length; i += 2) if (is(f, i, A) && is(f, i + 2, B)) { f.splice(i, 2, ...P(-36.1, 26.6), ...P(-47.4, 26.4), ...P(-47.3, 10.5)); break; } } }
  if (au) for (const [f] of d.p) for (let i = 0; i + 3 < f.length; i += 2) {
    const e = (k: number, x: number, y: number) => Math.hypot(f[k] * T - au.x - x, au.z - f[k + 1] * T - y) < 0.8;
    if (e(i, 15.1, -4.9) && e(i + 2, -6.7, -9.1)) { f.splice(i + 2, 2, (au.x + 10.3) / T, (au.z + 8.6) / T, (au.x - 7.2) / T, (au.z + 12.4) / T); break; }
  }
}
/** The open ground before each sight's front, and among St Augustine's ruins: lawns, no trees (the user's photographs). */
export function openGround(d: PanjimData): ((X: number, Z: number) => boolean) | null {
  const S = oldGoaSites(d); if (!S.length) return null;
  const F = S.map(s => { const x = s.front.x - s.x, z = s.front.z - s.z, l = Math.hypot(x, z) || 1; return { s, l, ux: x / l, uz: z / l }; });
  return (X, Z) => F.some(({ s, l, ux, uz }) => {
    const x = X - s.x, z = Z - s.z; if (Math.abs(x) > 180 || Math.abs(z) > 180) return false;
    if (s.id === 'staugustine') return x > -46 && x < 34 && z > -14 && z < 128;
    const a = x * ux + z * uz, b = Math.abs(x * uz - z * ux); return a > l - 14 && a < l + 62 && b < 30;
  });
}
