// Level ground under a big building whose model stands on one height, where the map's 40 m heights slope through it: the
// Old Secretariat's forecourt (its river side hung 1 m above the ground, on a wall of yellow).
import type { PanjimData } from './data';

type P2 = [number, number];
// metres east and north of the model's middle: its outline with the verandah
const SECRETARIAT: P2[] = [[-44, 13], [-38, 13], [-30, 15], [-4, 20], [16, 24], [29, 17.5], [41, 11], [34, -10], [4, -18], [-30, -24], [-44, -4]];
export interface Pad { x: number; z: number; poly: P2[]; base: number }
export function padsOf(d: PanjimData, at: (X: number, Z: number) => number): Pad[] {
  return d.lm.filter(l => l.name === 'secretariat').flatMap(l => l.at.map(([x, y]) => { const X = x * 20, Z = y * 20; return { x: X, z: Z, poly: SECRETARIAT, base: (at(X, Z - 22) + at(X, Z)) / 2 }; }));
}
export function onPad(p: Pad, X: number, Z: number, h: number): number {
  const e = X - p.x, n = p.z - Z; if (Math.abs(e) > 56 || Math.abs(n) > 36) return h;
  let r = false, m = 1e9;
  for (let i = 0, j = p.poly.length - 1; i < p.poly.length; j = i++) {
    const [ax, ay] = p.poly[j], [bx, by] = p.poly[i], vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((e - ax) * vx + (n - ay) * vy) / (vx * vx + vy * vy)));
    m = Math.min(m, Math.hypot(e - ax - vx * t, n - ay - vy * t)); if ((ay > n) !== (by > n) && e < vx * (n - ay) / vy + ax) r = !r;
  }
  const k = r ? 1 : Math.max(0, 1 - Math.max(0, m - 0.8) / 3.5); return h + (p.base - 0.06 - h) * k * k * (3 - 2 * k);
}
