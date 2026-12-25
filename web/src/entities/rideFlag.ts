// The scooter ride, a test on one street (?ride=1, 24 December 2026): the first 260 m of 18th June Road, from Church
// Square. Without the switch nothing here is loaded or drawn.
export const RIDE = typeof location !== 'undefined' && /[?&]ride=1(&|$)/.test(location.search);
/** On while the view is from the saddle: the camera may then come down to eye height (main.ts keeps it 4 m up otherwise). */
export const eye = { on: false };
/** The street's middle line, in the home map's metres (OpenStreetMap, as in data/panjim.json), from Church Square westward. Its width: 10 m. */
export const LINE: [number, number][] = [[8919.2, 7062.9], [8905, 7064], [8885, 7076], [8818, 7113], [8809, 7118], [8779, 7135], [8755, 7149], [8698, 7183], [8693, 7186]];
export const HALF = 5;
/** The nearest point of the street to (x, z): how far off, how far along, and which way the street runs there. */
export function onLine(x: number, z: number): { d: number; s: number; x: number; z: number; dx: number; dz: number } {
  let o = { d: 1e9, s: 0, x: 0, z: 0, dx: 1, dz: 0 }, run = 0;
  for (let i = 1; i < LINE.length; i++) {
    const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz), t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (L * L))), qx = ax + vx * t, qz = az + vz * t, d = Math.hypot(qx - x, qz - z);
    if (d < o.d) o = { d, s: run + L * t, x: qx, z: qz, dx: vx / L, dz: vz / L }; run += L;
  }
  return o;
}
export interface Front { ax: number; az: number; rx: number; rz: number; nx: number; nz: number; L: number; gap: number; s: number }
/** The walls of an outline that face the street: each from its left end to its right end as seen from the road. */
export function fronts(p: [number, number][]): Front[] {
  const out: Front[] = []; let a2 = 0; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
  for (let k = 0; k < p.length; k++) {
    let a = p[k], b = p[(k + 1) % p.length]; if (a2 < 0) [a, b] = [b, a];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue;
    const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, q = onLine((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if (q.d < 18 && nx * (q.x - (a[0] + b[0]) / 2) + nz * (q.z - (a[1] + b[1]) / 2) > 0.6 * q.d) out.push({ ax: b[0], az: b[1], rx: (a[0] - b[0]) / L, rz: (a[1] - b[1]) / L, nx, nz, L, gap: q.d - HALF, s: q.s });
  }
  return out;
}
/** Is this one of the street's own houses? (its plain porch and balconies are then left to areas/rideStreet.ts) */
export const rideHouse = (p: [number, number][]) => RIDE && onLine(p[0][0], p[0][1]).d < 90 && fronts(p).length > 0;
/** Panjim's lime-wash colours (ours to choose: the map does not say what colour a house is). The same house, the same colour, every time. */
export const WASH = [0xf0b940, 0x5b86b8, 0xd9694a, 0xf3e3bd, 0x8fb39a, 0xe79a8a, 0xf6f0e2, 0xc9d6dc, 0xe8a45c, 0xa9553f];
export const rideColour = (p: [number, number][]) => WASH[Math.round(onLine(p[0][0], p[0][1]).s / 9 + (onLine(p[0][0], p[0][1]).x > p[0][0] ? 3 : 0)) % WASH.length];
