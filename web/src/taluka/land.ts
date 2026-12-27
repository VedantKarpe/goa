// The lie of the land, all of Tiswadi in one (made by tools/taluka): its height every 20 metres, what grows there, and the
// squares it is cut into. Shared by the page and its builders (build.worker.ts).
export const X0 = 3200, Z0 = -1280, BLOCK = 1280, CELL = 160, CHUNK = 40, TILE = 20, NX = 17, NZ = 15;
export const CW = NX * 8, CH = NZ * 8, KW = NX * 32, KH = NZ * 32;          // cells and chunks across and down
export type V2 = [number, number];
/** What a map tile is. */
export const enum K { Water, Green, Forest, Mangrove, Road, Town, Paddy, Rock, Beach, Pond }
export class Land {
  readonly W = NX * 64; readonly H = NZ * 64; private E: Int16Array; private K: Uint8Array;
  constructor(buf: ArrayBuffer) { const n = (this.W + 1) * (this.H + 1); this.E = new Int16Array(buf, 0, n); this.K = new Uint8Array(buf, n * 2); }
  corner(i: number, j: number) { return this.E[Math.max(0, Math.min(this.H, j)) * (this.W + 1) + Math.max(0, Math.min(this.W, i))] / 100; }
  /** The walls along the river: pieces of 4 m (from, to, the way to the water, the walk's height), by the 20 m square they matter in. */
  readonly walks: number[][] = []; private by = new Map<number, number[]>();
  river(list: number[][] | undefined) { for (const q of list ?? []) for (let i = 0; i + 9 < q.length; i += 5) { const s = [q[i], q[i + 1], q[i + 5], q[i + 6], q[i + 2], q[i + 3], this.raw(q[i], q[i + 1]), this.raw(q[i + 5], q[i + 6]), i === 0 ? 1 : 0, i + 14 >= q.length ? 1 : 0], n = this.walks.push(s) - 1, x = (s[0] + s[2]) / 2, z = (s[1] + s[3]) / 2; for (let b = Math.floor((z - 74 - Z0) / TILE); b <= (z + 74 - Z0) / TILE; b++) for (let a = Math.floor((x - 74 - X0) / TILE); a <= (x + 74 - X0) / TILE; a++) { const k = b * 4096 + a, l = this.by.get(k); if (l) l.push(n); else this.by.set(k, [n]); } } }
  /** Is this square of the ground cut by a river wall? */
  cut(x: number, z: number) { return this.by.has(Math.floor((z - Z0) / TILE) * 4096 + Math.floor((x - X0) / TILE)); }
  /** How far out over the river wall (x, z) is (below 0: on the walk, or behind it) and how far past the end of the walk; null away from it. */
  out(x: number, z: number): [number, number] | null { const l = this.by.get(Math.floor((z - Z0) / TILE) * 4096 + Math.floor((x - X0) / TILE)); if (!l) return null; let b = 1e9, o: [number, number] | null = null; for (const n of l) { const s = this.walks[n], vx = s[2] - s[0], vz = s[3] - s[1], q = vx * vx + vz * vz || 1, t0 = ((x - s[0]) * vx + (z - s[1]) * vz) / q, t = Math.max(0, Math.min(1, t0)), px = x - s[0] - vx * t, pz = z - s[1] - vz * t, d = px * px + pz * pz; if (d < b) { b = d; const past = (s[8] && t0 < 0) || (s[9] && t0 > 1) ? Math.abs(t0 - t) * Math.sqrt(q) : 0; o = [px * s[4] + pz * s[5] > 0 ? Math.sqrt(d - past * past) : -Math.sqrt(d - past * past), past]; } } return o; }
  /** The ground's height: the lie of the land, and the river's bed beyond the wall of a walk; past the walk's end the bank comes back. */
  h(x: number, z: number) { const r = this.raw(x, z), o = this.out(x, z); return !o || o[0] < 0.3 || o[0] > 72 || o[1] > 18 ? r : Math.min(r, -2.2 + (r + 2.2) * o[1] / 18); }
  /** The same, for drawing the ground alone: it drops away under the walk, which covers it. */
  under(x: number, z: number) { const o = this.out(x, z); return o && !o[1] && o[0] > -3 && o[0] < 72 ? Math.min(this.raw(x, z), -2.2) : this.h(x, z); }
  /** The land as it was measured: each 20 m square is two flat faces. */
  raw(x: number, z: number) {
    const u = Math.max(0, Math.min(this.W - 0.001, (x - X0) / TILE)), v = Math.max(0, Math.min(this.H - 0.001, (z - Z0) / TILE)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = this.W + 1, o = j * w + i, E = this.E;
    return (a > b ? E[o] + (E[o + 1] - E[o]) * a + (E[o + w + 1] - E[o + 1]) * b : E[o] + (E[o + w] - E[o]) * b + (E[o + w + 1] - E[o + w]) * a) / 100;
  }
  kind(x: number, z: number): K { const i = Math.floor((x - X0) / TILE), j = Math.floor((z - Z0) / TILE); return i < 0 || j < 0 || i >= this.W || j >= this.H ? K.Water : this.K[j * this.W + i]; }
}
export interface Index { names: string[]; edge: number[]; /** `o`: where its side walls are open, `s`: where its pillars stand (metres along it). */ bridges: { p: [number, number, number][]; w: number; f: number; c: number; o: [number, number][]; s: number[] }[]; landmarks: [string, number, number][]; /** Panjim's walks by the river: x, z, the way to the water (x, z) and height, point by point. */ quay?: number[][] }
/** One 160 m square of the bake (r roads, v pavements, k kerbs, w plot walls, c centre lines, l roads as lines, b houses, s landmarks' feet): numbers are 2 cm steps from its corner. */
export interface Baked { /** benches on the squares */ n?: [number, number, number][]; s?: number[][][]; r?: number[][][]; v?: number[][][]; k?: number[][]; w?: number[][]; c?: [number[], number, number, number][]; l?: [number[], number, number, number, number][]; /** houses: outline, floors, kind, what is known (1 shop, 2 and 4 town, 8 tiled roof, 16 flat, 32 an old public building, 64 a modern block), how far each wall is from a road, its colour (a church: which way it faces, in degrees) */ b?: [number[], number, number, number, number[], number?][]; e?: number[][]; /** footpaths */ f?: number[][]; z?: [number, number, number, number, number, number][] }
/** A made mesh on its way from a builder. */
export interface Made { mat: string; pos: Float32Array; nor: Int8Array; col: Uint8Array; uv: Float32Array; idx: Uint32Array; ex?: Float32Array; at?: Uint16Array }
export const hash = (a: number, b: number, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483629); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Tree makes, in the order of the pictures used for them far off. */
export const TREES = ['oak', 'rain', 'mango', 'palm', 'palm2', 'bush', 'mangrove'] as const;
