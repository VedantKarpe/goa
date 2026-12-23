// Fort Aguada's ground, for the two models of tools/blender_aguada{lower,upper}.py: the court on the hill (level, 70 m),
// its dry moat, the bridge and the way in under the gate; below at Sinquerim the walk along the sea walls, the causeway
// and the round bastion's sunken floor, with the beach low before the walls and the land level behind them (the map's
// 40 m heights had the hill lying over them). The Ground reads it (world/data.ts), so people and trees stand right.
// All points are metres east and north of each model's origin, heights metres above the sea.
import type { PanjimData } from '../world/data';

type P2 = [number, number];
const LOWER: P2 = [15.4985139, 73.7663641], UPPER: P2 = [15.4921234, 73.7740001];   // the bastion; the old lighthouse
const ss = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };
const inside = (p: readonly (readonly number[])[], x: number, y: number) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
/** The nearest point of the line a-b: how far along (0..1) and how far off. */
const off = (a: readonly number[], b: readonly number[], x: number, y: number): P2 => { const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1e-9))); return [t, Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t)]; };
const edge = (p: readonly (readonly number[])[], x: number, y: number, open = false) => { let m = 1e9; for (let i = open ? 1 : 0; i < p.length; i++) m = Math.min(m, off(p[(i + p.length - 1) % p.length], p[i], x, y)[1]); return m; };

// ---- the upper fort ----
const COURT = 70, DECK = 67.6, MOAT = 61.6;
const R: P2[] = [[-93, -21.5], [-76.6, -20.7], [-75.9, -24.4], [-59.2, -25.8], [-37.3, -29.5], [-15.6, -51], [2.2, -53.5], [2.2, -58.8], [6.7, -59.7], [7, -58.4], [10.4, -58.4], [10.4, -32.1], [13.6, -30.8], [17.3, -39.7], [30.2, -34.6], [23.9, -18.5], [27.4, -17.3]];
const B: P2[] = [[35.9, -14.2], [35.1, -12.5], [34.7, -11.7], [24.9, 6.2], [19, 3.9], [-7.3, 69.9], [0.4, 72.7], [-7.5, 101.2], [-32.6, 86.3], [-28.7, 77.6], [-79.2, 60.9], [-89.1, 57], [-90.8, 61.6], [-82.1, 66], [-82.2, 70.6], [-115.9, 65.3], [-101.5, 39.2], [-92.7, 41.3], [-84.9, 2], [-93.3, 2], [-93, -21.5]];
const I: P2[] = [[10.9, -23.8], [7.3, -13.8], [15.6, -10.1], [14.6, -8], [17.6, -5.4], [-7.4, 56.5], [-10.6, 55.2], [-18.2, 74.6], [-83.7, 53.2], [-86.2, 42.9], [-72, -20.4], [-56.8, -22.1], [-34.7, -26.7], [-13.6, -48.7], [4.4, -50.7], [4.5, -56.7], [8.6, -57], [8, -25.2]];
const WALLS: P2[] = [...B, ...R];
const DITCH: P2[] = [[48.1, -11.3], [47, -9.2], [18.1, 42.6], [3.7, 124.3], [-62.6, 85.2], [-137.9, 79.9], [-105.1, 15.6], [-105.8, -22.6], [-93, -20], [8, -22], [28, -16.2]];
const BANK: P2[] = [[48.1, -11.3], [47, -9.2], [18.1, 42.6], [3.7, 124.3], [-62.6, 85.2], [-137.9, 79.9], [-105.1, 15.6], [-105.8, -22.6]];   // its outer edge
const GATE: P2 = [29.3, -14], BRIDGE: P2 = [48.3, -9.7], WAY: P2[] = [GATE, [22.5, -11], [15, -5.9], [12, -2]];   // the bridge, and the way in under the terrace
const PATH: P2[] = [[48.3, -9.7], [46.5, 1.6], [41.5, 10.5], [28.1, 31.7], [20.6, 50.3], [19.5, 72]], STEPS: [P2, P2] = [[51.3, -7.7], [65.6, -1.9]];
const LAMP: P2[] = Array.from({ length: 10 }, (_, k) => [6.2 * Math.cos(k * Math.PI / 5), 6.2 * Math.sin(k * Math.PI / 5)]);
const CA = 0.324, TANK: P2[] = ([[-17, -17.5], [17, -17.5], [17, 17.5], [-17, 17.5]] as P2[]).map(([u, v]) => [-28.4 + Math.cos(CA) * u - Math.sin(CA) * v, 18.4 + Math.sin(CA) * u + Math.cos(CA) * v]);   // the cistern's flat roof

function band(line: P2[], w: number): P2[][] {   // a wall along a line, w thick: its pieces
  return line.slice(1).map((b, k) => { const a = line[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * w / 2, ny = (b[0] - a[0]) / l * w / 2; return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]; });
}
const shift = (line: P2[], d: number): P2[] => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });
const UP_SOLID: P2[][] = [
  [...B.slice(5), R[1], I[10], I[9], I[8], I[7], I[6], I[5]], [B[4], B[5], I[5], I[4]],                                             // the ramparts, west to north, and the east wall
  [[30, -11.7], [35, -10.4], B[3], B[4], [17.2, -5.2], [23.1, -9.2]],                                                        // the terrace over the gate, either side of the way in
  [[28.6, -15.5], [21.8, -12.5], [14.7, -8.1], I[2], I[1], I[0], R[12], R[13], R[14], R[15], R[16]],
  [[1.5, -8.4], [4.1, -14.1], [8.4, -12.2], [5.8, -6.5]], LAMP, [R[0], R[1], R[2], I[10]],                                           // the tiled house, the lighthouse, the west end
  ...[2, 3, 4, 5].map(k => [R[k], R[k + 1], I[k + 9], I[k + 8]] as P2[]), R.slice(6, 11), [[10.4, -53.6], R[11], [8, -25.2], [8.55, -53.6]],
  ...band([[26.6, -16.2], [45.6, -23.7], [70.8, -33.8], [95, -43.5], [112.8, -50.8]], 2), [[112, -52.7], [119.5, -55.8], [123.2, -54.7], [122.6, -51.9], [114.4, -47.3]], ...band([[8.4, -58.3], [16, -74], [24.5, -92], [33, -112]], 1.8),
  ...band(shift([GATE, BRIDGE], 1.95), 0.3), ...band(shift([GATE, [46.9, -10]], -1.95), 0.3),                                        // the bridge's rails, the low walls of the path along the moat
  ...band([[47.1, -8], [44.4, -4.7], [38.7, 5.6], [24.2, 31.7], [18, 43.2], [14.8, 72]], 0.4), ...band([[50.6, 3.2], [45.4, 12.8], [32, 33.8], [24.6, 51.4], [23.4, 72]], 0.4),
];

// ---- the lower fort ----
const WALK: [number, number, number][] = [   // its outline from the bastion round with the land behind, and the height of the walk
  [7.45, -5.55, 5.5], [13.4, -12.8, 5.7], [24.4, -25.3, 6], [34.9, -36.5, 6.4], [39.4, -39.7, 6.4], [50.8, -36.2, 6.4], [86, -26.1, 6.5], [121.3, -16, 6.7], [152, -7.2, 7.4], [182.8, 1.6, 9],
  [192.1, -6.9, 9], [147.1, -18, 7.4], [101, -29.3, 6.5], [72, -37.7, 6.4], [44.3, -45.7, 6.4], [36.7, -49.3, 6.4], [29.4, -58.7, 6.3], [9.5, -82.3, 6.2], [-1.5, -95.3, 6.1], [-10, -103.2, 6.1], [-18.3, -106.8, 6.1], [-26, -105.6, 6.1], [-71, -92, 6.6],
  [-116.8, -78.2, 7.3], [-138.3, -93.8, 8.4], [-146.9, -100, 9.3], [-144.4, -104.2, 9.6], [-155.9, -112.2, 9.7], [-161.4, -110.7, 9.7], [-164.9, -106.4, 9.7], [-167.5, -102.7, 9.7],
  [-163.9, -95.6, 9.7], [-159.8, -92.8, 9.7], [-156.3, -91.2, 9.6], [-150, -96.4, 9.3], [-133, -84.2, 8.3], [-116.7, -72.5, 7.3], [-107.5, -77.6, 7.2], [-66, -89.3, 6.6], [-25.9, -100.7, 6.1],
  [-20.3, -100.8, 6.1], [-13.5, -98.9, 6.1], [-1.7, -87.3, 6.15], [18.7, -62, 6.3], [31.5, -44.7, 6.4], [30.3, -40.4, 6.35], [16.9, -26.2, 6], [1.75, -11.05, 5.5]];
const EAST_IN = 10, LAND_IN = 10, LAND_OUT = 26;   // WALK[10..26]: the edge towards the land; the rest looks on the sea
const landEdge = WALK.slice(LAND_IN, LAND_OUT + 1);
const CX = -1.7, CY = -1.5, GAP0 = -58 * Math.PI / 180, GAP1 = -32 * Math.PI / 180;   // the round bastion's middle; its way in from the causeway
const LOW_SOLID: P2[][] = [
  // the parapet on the sea's side all along (towards the land it is knee high and open: that is how you get up)
  ...band(WALK.slice(0, EAST_IN).map(p => [p[0], p[1]] as P2), 1.4), ...band(WALK.slice(LAND_OUT).map(p => [p[0], p[1]] as P2), 1.4), ...band(WALK.slice(15, 25).map(p => [p[0], p[1]] as P2), 1.2),
  ...Array.from({ length: 30 }, (_, k) => { const a = GAP1 + (2 * Math.PI + GAP0 - GAP1) * k / 30, b = GAP1 + (2 * Math.PI + GAP0 - GAP1) * (k + 1) / 30, q = (r: number, t: number): P2 => [CX + r * Math.cos(t), CY + r * Math.sin(t)]; return [q(10.2, a), q(10.2, b), q(11.6, b), q(11.6, a)]; }),
];

export class FortGround {
  constructor(readonly lx: number, readonly lz: number, readonly ux: number, readonly uz: number) {}
  /** The ground where people stand: h is the map's own height at (X, Z). */
  height(X: number, Z: number, h: number): number {
    const e = X - this.ux, n = this.uz - Z; if (e > -150 && e < 130 && n > -115 && n < 135) return this.upper(e, n, h, false);
    const a = X - this.lx, b = this.lz - Z; if (a > -260 && a < 200 && b > -170 && b < 60) return this.lower(a, b, h, false);
    return h;
  }
  /** The ground as it is drawn: under the models' own floors it keeps out of the way. */
  drawn(X: number, Z: number, h: number): number {
    const e = X - this.ux, n = this.uz - Z; if (e > -150 && e < 130 && n > -115 && n < 135) return this.upper(e, n, h, true);
    const a = X - this.lx, b = this.lz - Z; if (a > -260 && a < 200 && b > -170 && b < 60) return this.lower(a, b, h, true);
    return h;
  }
  private upper(e: number, n: number, h: number, drawn: boolean): number {
    if (!drawn) {
      let l = 0; const len = WAY.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - WAY[i][0], p[1] - WAY[i][1]), 0);
      if (e > 10 && e < 31 && n < 2 && n > -17) for (let i = 1; i < WAY.length; i++) { const [t, d] = off(WAY[i - 1], WAY[i], e, n), w = Math.hypot(WAY[i][0] - WAY[i - 1][0], WAY[i][1] - WAY[i - 1][1]); if (d < 1.9 && !(i === 3 && inside(I, e, n))) return DECK + (COURT - DECK) * (l + t * w) / len; l += w; }
      if (inside(TANK, e, n)) return COURT + 0.65;
      if (inside(I, e, n)) return COURT + 0.02;
      if (off(GATE, BRIDGE, e, n)[1] < 1.9) return DECK;
      const [s, sd] = off(STEPS[0], STEPS[1], e, n); if (sd < 2.3 && s > 0 && s < 1) return DECK + (h - DECK) * s;
      if (edge(PATH, e, n, true) < 3.1 && n < 72) return Math.max(h, DECK + 0.45 * ss(20, 72, n));
      if (Math.hypot(e - 49.5, n + 9) < 3.2) return DECK;
    }
    if (inside(WALLS, e, n)) return Math.min(h, MOAT);
    if (inside(DITCH, e, n)) return h > MOAT ? h + (MOAT - h) * ss(0, 8, edge(BANK, e, n, true)) : h;
    return h;
  }
  private lower(e: number, n: number, h: number, drawn: boolean): number {
    const r = Math.hypot(e - CX, n - CY);
    if (!drawn && r < 11) {   // the round bastion: the ring walk, the ramp and the steps down to its floor
      const a = Math.atan2(n - CY, e - CX), t = (a - GAP1 + 4 * Math.PI) % (2 * Math.PI) + GAP1, s0 = (252 * Math.PI) / 180, s1 = GAP0 + 2 * Math.PI - 0.1;
      const c = a + 40 * Math.PI / 180, along = r * Math.cos(c), side = Math.abs(r * Math.sin(c));
      if (r > 8.2) return t > s0 && t < s1 ? 5.5 - 2.7 * (t - s0) / (s1 - s0) : 5.5;
      return side < 1.4 && along > 4.9 ? 2.8 + 2.7 * Math.min(1, (along - 4.9) / 3.3) : 2.8;
    }
    // the nearest place on the outline: its walk's height, and whether it looks to the land or to the sea
    let best = 1e9, walk = 6, i0 = 0;
    for (let i = 0; i < WALK.length; i++) { const p = WALK[i], q = WALK[(i + 1) % WALK.length], [t, d] = off(p, q, e, n); if (d < best) { best = d; walk = p[2] + (q[2] - p[2]) * t; i0 = i; } }
    const k = 1 - ss(125, 178, e), inn = inside(WALK, e, n), beach = Math.min(h, 1.5 + 4 * ss(60, 118, e));   // (past the walls' east end the map's own ground again)
    if (inn) return drawn ? h + (Math.min(beach, walk - 1) - h) * k : h + (walk - h) * k;
    if (r < 13) return h;
    const land = i0 >= LAND_IN && i0 < LAND_OUT;
    if (land) { const base = walk - 0.3; return h + (base - h) * k * (1 - ss(7, 8 + Math.abs(h - base) / 0.4, best)); }
    return h > beach ? h + (beach - h) * k * (1 - ss(6, 8 + (h - beach) / 0.3, best)) : h;
  }
  /** Nothing grows here: the court, the ramparts, the bridge, the walls and their walks. */
  bare(X: number, Z: number): boolean {
    const e = X - this.ux, n = this.uz - Z; if (e > -150 && e < 130 && n > -115 && n < 135) return inside(WALLS, e, n) || inside(DITCH, e, n) || edge(WALLS, e, n) < 3.5 || off(GATE, BRIDGE, e, n)[1] < 5 || edge(PATH, e, n, true) < 5 || off(STEPS[0], STEPS[1], e, n)[1] < 4;
    const a = X - this.lx, b = this.lz - Z; if (a > -200 && a < 200 && b > -130 && b < 30) return Math.hypot(a - CX, b - CY) < 34 || inside(WALK, a, b) || edge(WALK, a, b) < 5;
    return false;
  }
  /** On the bastion or the sea walls: dry, though the map has the sea there. */
  dry(X: number, Z: number): boolean { const a = X - this.lx, b = this.lz - Z; return a > -170 && a < 195 && b > -115 && b < 12 && (Math.hypot(a - CX, b - CY) < 12 || inside(WALK, a, b)); }
  /** Is (X, Z) on one of the models' own floors? */
  floor(X: number, Z: number): boolean { const e = X - this.ux, n = this.uz - Z, a = X - this.lx, b = this.lz - Z; return inside(WALLS, e, n) || (n < 74 && edge(PATH, e, n, true) < 3.5) || off(GATE, BRIDGE, e, n)[1] < 2 || off(STEPS[0], STEPS[1], e, n)[1] < 2.5 || Math.hypot(a - CX, b - CY) < 12 || inside(WALK, a, b) || edge(WALK, a, b) < 3; }
  /** Is this the middle of one of the map's plain outlines that the models stand in for? */
  owns(X: number, Z: number): boolean {
    const e = X - this.ux, n = this.uz - Z, a = X - this.lx, b = this.lz - Z;
    return Math.hypot(e, n) < 3 || (e > -100 && e < 20 && n > -40 && n < 60) || Math.hypot(a + 48, b + 8) < 14 || Math.hypot(a + 20, b + 52) < 14 || Math.hypot(a + 137, b + 99) < 4;
  }
  /** The walls you cannot walk through, as world outlines with their foot and top. */
  solids(): { p: P2[]; base: number; top: number }[] {
    return [...UP_SOLID.map(p => ({ p: p.map(q => [this.ux + q[0], this.uz - q[1]] as P2), base: 62, top: 74 })), ...LOW_SOLID.map(p => ({ p: p.map(q => [this.lx + q[0], this.lz - q[1]] as P2), base: 0, top: 7 }))];
  }
  /** The edge of the sea walls towards the land (world points and the walk's height), east to west. */
  landEdge(): [number, number, number][] { return landEdge.map(p => [this.lx + p[0], this.lz - p[1], p[2]]); }
}
const made = new WeakMap<PanjimData, FortGround | 0>();
export function fortOf(d: PanjimData): FortGround | null {
  let f = made.get(d);
  if (f === undefined) {
    f = 0;
    if (d.wl === undefined && !(d as { away?: string }).away) {
      const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), at = (q: P2): P2 => [(q[1] - lon) * kx + d.W * 10, (lat - q[0]) * 110540 + d.H * 10];
      const [lx, lz] = at(LOWER), [ux, uz] = at(UPPER); if (ux > -200 && uz > -200 && lx < d.W * 20 + 300 && lz < d.H * 20 + 300) f = new FortGround(lx, lz, ux, uz);
    }
    made.set(d, f);
  }
  return f || null;
}
