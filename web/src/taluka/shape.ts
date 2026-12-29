// Shapes for the builders: bags of faces with shared corners, roads laid over the hills, and houses seen from further off.
import * as THREE from 'three';
import { roofRects, TILES, type RoofRect } from '../world/roofs';
import { hex, type C3, type V3 } from '../june/kit';
import { churchFace, farChurch } from './church';
import { Land, TILE, X0, Z0, type Made, type V2 } from './land';

/** Colours go over as bytes, up to 1.3 bright. */
export const BRIGHT = 1.3;
export class Sack {
  P: number[] = []; N: number[] = []; C: number[] = []; U: number[] = []; I: number[] = []; X: number[] = []; A: number[] = [];
  /** What the shader wants to know of this piece (see mats.ts), and which 40 m square its house belongs to. */ ex: number[] | null = null; at: V2 | null = null;
  constructor(readonly wide = 0) {}
  get n() { return this.P.length / 3; }
  private put(p: V3, nx: number, ny: number, nz: number, c: C3, m: number, u: number, v: number) { this.P.push(p[0], p[1], p[2]); this.N.push(nx, ny, nz); this.C.push(c[0] * m, c[1] * m, c[2] * m); this.U.push(u, v); if (this.ex) for (const e of this.ex) this.X.push(e); if (this.at) this.A.push(this.at[0], this.at[1]); }
  quad(a: V3, b: V3, c: V3, d: V3, col: C3, uv?: number[], k?: number[]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz), U = uv ?? [0, 0, w, 0, w, h, 0, h], n = this.n; this.put(a, nx, ny, nz, col, k ? k[0] : 1, U[0], U[1]); this.put(b, nx, ny, nz, col, k ? k[1] : 1, U[2], U[3]); this.put(c, nx, ny, nz, col, k ? k[2] : 1, U[4], U[5]); this.put(d, nx, ny, nz, col, k ? k[3] : 1, U[6], U[7]); this.I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** The last quad is rounded: how its four corners face. */
  soft(...n: V3[]) { const o = this.N.length - 12; n.forEach((v, i) => { const l = Math.hypot(...v) || 1; for (let j = 0; j < 3; j++) this.N[o + i * 3 + j] = v[j] / l; }); }
  tri(a: V3, b: V3, c: V3, col: C3, uv: number[]) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const n = this.n; this.put(a, nx, ny, nz, col, 1, uv[0], uv[1]); this.put(b, nx, ny, nz, col, 1, uv[2], uv[3]); this.put(c, nx, ny, nz, col, 1, uv[4], uv[5]); this.I.push(n, n + 1, n + 2); }
  /** A flat many-sided face, corners in order, all with one normal. */
  fan(p: V3[], nx: number, ny: number, nz: number, col: C3, uv: (p: V3) => V2) { const n = this.n; for (const a of p) { const [u, v] = uv(a); this.put(a, nx, ny, nz, col, 1, u, v); } for (let i = 2; i < p.length; i++) this.I.push(n, n + i - 1, n + i); }
  geo(g: THREE.BufferGeometry, col: C3, m?: THREE.Matrix4) { if (m) g = g.clone().applyMatrix4(m); const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, n = this.n; for (let i = 0; i < p.count; i++) this.put([p.getX(i), p.getY(i), p.getZ(i)], q.getX(i), q.getY(i), q.getZ(i), c ? [col[0] * c.getX(i), col[1] * c.getY(i), col[2] * c.getZ(i)] : col, 1, u ? u.getX(i) : 0, u ? u.getY(i) : 0); if (g.index) for (let i = 0; i < g.index.count; i++) this.I.push(n + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.I.push(n + i); }
  /** Lift everything from corner `from` on by y. */
  lift(from: number, y: number) { for (let i = from * 3 + 1; i < this.P.length; i += 3) this.P[i] += y; }
  done(mat: string): Made | null {
    const n = this.n; if (!n) return null; const nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), f = 255 / BRIGHT; for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { nor[i * 4 + j] = Math.round(Math.max(-1, Math.min(1, this.N[i * 3 + j])) * 127); col[i * 4 + j] = Math.max(0, Math.min(255, Math.round(this.C[i * 3 + j] * f))); } col[i * 4 + 3] = 255; }
    return { mat, pos: new Float32Array(this.P), nor, col, uv: new Float32Array(this.U), idx: new Uint32Array(this.I), ...(this.X.length ? { ex: new Float32Array(this.X) } : {}), ...(this.A.length ? { at: new Uint16Array(this.A) } : {}) };
  }
}
export const moved = (m: (Made | null)[]) => m.flatMap(q => q ? [q.pos.buffer, q.nor.buffer, q.col.buffer, q.uv.buffer, q.idx.buffer, ...(q.ex ? [q.ex.buffer] : []), ...(q.at ? [q.at.buffer] : [])] : []) as ArrayBuffer[];

const cut = (p: V2[], a: number, b: number, c: number) => { const o: V2[] = []; for (let i = 0; i < p.length; i++) { const s = p[i], e = p[(i + 1) % p.length], ds = a * s[0] + b * s[1] - c, de = a * e[0] + b * e[1] - c; if (ds >= 0) o.push(s); if ((ds > 0 && de < 0) || (ds < 0 && de > 0)) { const t = ds / (ds - de); o.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]); } } return o; };
/** A flat shape (with holes) laid over the hills, `up` metres above them: cut along the land's own faces, so it never sinks in.
 *  Corners are metres from (ox, oz). */
export function drape(s: Sack, land: Land, ox: number, oz: number, rings: V2[][], up: number, col: C3, uv: (x: number, z: number) => V2) {
  const v = rings.map(r => r.map(([x, z]) => new THREE.Vector2(x, z))), flat = v.flat(), faces = THREE.ShapeUtils.triangulateShape(v[0], v.slice(1));
  for (const f of faces) { const t = f.map(i => [flat[i].x, flat[i].y] as V2); if ((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0) t.reverse();
    const x0 = Math.min(t[0][0], t[1][0], t[2][0]), x1 = Math.max(t[0][0], t[1][0], t[2][0]), z0 = Math.min(t[0][1], t[1][1], t[2][1]), z1 = Math.max(t[0][1], t[1][1], t[2][1]);
    for (let i = Math.floor((x0 + ox - X0) / TILE); i <= Math.floor((x1 + ox - X0 - 1e-6) / TILE); i++) { const a = X0 + i * TILE - ox, col1 = cut(cut(t, 1, 0, a), -1, 0, -a - TILE); if (col1.length < 3) continue;
      for (let j = Math.floor((z0 + oz - Z0) / TILE); j <= Math.floor((z1 + oz - Z0 - 1e-6) / TILE); j++) { const b = Z0 + j * TILE - oz, sq = cut(cut(col1, 0, 1, b), 0, -1, -b - TILE); if (sq.length < 3) continue; const E = (p: number, q: number) => land.corner(i + p, j + q), e0 = E(0, 0), e1 = E(1, 0), e2 = E(0, 1), e3 = E(1, 1);
        for (const k of [0, 1]) { const q = k ? cut(sq, -1, 1, b - a) : cut(sq, 1, -1, a - b); if (q.length < 3) continue; const gx = (k ? e3 - e2 : e1 - e0) / TILE, gz = (k ? e2 - e0 : e3 - e1) / TILE, l = Math.hypot(gx, 1, gz); s.fan(q.map(([x, z]) => [x, e0 + (x - a) * gx + (z - b) * gz + up, z] as V3), -gx / l, 1 / l, -gz / l, col, p => uv(p[0], p[2])); } } } }
}
/** Lime-wash and paint as Goan towns wear it. */
export const WASH = [0xf0dfae, 0xe9c46a, 0xc4d8d4, 0xf2e8d2, 0xe8b48c, 0xa9c6d8, 0xf0ead8, 0xdd8f5c, 0xc9d8b4, 0xe8d3a0, 0xf4f0e6, 0xd9a0a0, 0xb8c9a0, 0xd8c8a8, 0xefe6d6, 0xc97a5a].map(h => { const c = hex(h), g = (c[0] + c[1] + c[2]) / 3; return c.map(v => (g + (v - g) * 0.86) * 0.88) as C3; });
const TILE_C = TILES.map(h => { const c = hex(h), l = c[0] * 0.5 + c[1] * 0.35 + c[2] * 0.15, k = 0.62 + l * 2.6; return [k * 0.92, k, k * 1.04] as C3; });   // (over the tiles' own picture, which is terracotta already)
const TILE_FAR = TILES.map(h => { const c = hex(h); return [c[0] * 1.15, c[1] * 0.92, c[2] * 0.85] as C3; });
/** A hipped, tiled roof over a rectangle, eaves out over the walls. (Corners in metres from the square's own corner.) */
function hip(s: Sack, r: RoofRect, y: number, c: C3, far: boolean) {
  const o = Math.min(0.75, r.b * 0.3), A = r.a + o, B = r.b + o, rise = Math.min(4, r.b * 0.62), e = y - 0.22, R = Math.max(0, A - B), at = (u: number, v: number, h: number): V3 => [r.cx + r.ux * u + r.vx * v, h, r.cz + r.uz * u + r.vz * v], sl = Math.hypot(B, rise + 0.22), top = y + rise;
  const p = [at(-A, -B, e), at(A, -B, e), at(A, B, e), at(-A, B, e)], q = [at(-R, 0, top), at(R, 0, top)], face = (a: V3, b: V3, d: V3, f: V3 | null, L: number, R2: number) => { const m = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0; if (f) m ? s.quad(a, b, d, f, c, [0, 0, L, 0, L / 2 + R2, sl, L / 2 - R2, sl]) : s.quad(b, a, f, d, c, [0, 0, L, 0, L / 2 + R2, sl, L / 2 - R2, sl]); else m ? s.tri(a, b, d, c, [0, 0, L, 0, L / 2, sl]) : s.tri(b, a, d, c, [0, 0, L, 0, L / 2, sl]); };
  face(p[1], p[0], q[0], q[1], 2 * A, R); face(p[3], p[2], q[1], q[0], 2 * A, R); face(p[0], p[3], q[0], null, 2 * B, 0); face(p[2], p[1], q[1], null, 2 * B, 0); void far;
}
/** The roof of a tiled house; false: its outline is no set of rectangles, so it gets a flat one. */
export function tiled(s: Sack, p: V2[], y: number, seed: number, far = false): boolean { const R = roofRects(p, far ? 2 : 5); if (!R || !R.length) return false; const c = (s.ex ? TILE_FAR : TILE_C)[seed % TILE_C.length]; for (const r of R) hip(s, r, y, c, far); return true; }
export function flatRoof(s: Sack, p: V2[], y: number, c: C3) { const v = p.map(([x, z]) => new THREE.Vector2(x, z)); for (const f of THREE.ShapeUtils.triangulateShape(v, [])) { const t = f.map(i => [p[i][0], y, p[i][1]] as V3); s.fan((t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) > 0 ? t.reverse() : t, 0, 1, 0, c, q => [q[0], q[2]]); } }
export interface Home { /** a church's front, degrees */ face: number; p: V2[]; storeys: number; kind: number; flag: number; gap: number[]; seed: number; old: boolean; col: C3; floor: number; low: number; cx: number; cz: number; top: number }
/** A house from further off: its real outline, walls whose windows and shops the shader paints (mats.ts), its roof. */
export function plainHouse(s: Sack, h: Home, ox: number, oz: number, far: boolean) {
  const n = h.p.length, T = h.top; s.at = [Math.floor((h.cx + ox - X0) / 40), Math.floor((h.cz + oz - Z0) / 40)];
  for (let i = 0; i < n; i++) { const a = h.p[(i + 1) % n], b = h.p[i], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (L < 0.15) continue; const shop = (h.flag & 1) && h.gap[i] >= 0 && h.gap[i] < 120; s.ex = [h.old ? (shop ? 2 : 1) : shop ? 4 : 3, L, h.seed % 997, T - h.floor]; const y0 = Math.min(h.low - 0.4, h.floor) ; s.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], T, b[1]], [a[0], T, a[1]], h.col, [0, y0 - h.floor, L, y0 - h.floor, L, T - h.floor, 0, T - h.floor]); }
  const F = h.kind === 1 && T - h.floor > 3 ? churchFace(h.p, h.face, T - h.floor, h.gap) : null; if (F) { s.ex = [1, 1, h.seed % 997, T - h.floor]; const f = F.f, at = (u: number, y: number, o: number): V3 => [f.ax + f.rx * u + f.nx * o, y + h.floor, f.az + f.rz * u + f.nz * o]; farChurch(F, T - h.floor, (a, b, c, d, e, g) => { const slab = !b, W = slab ? f.L : 1; b = b || h.low - 0.4 - h.floor; s.ex![1] = W; s.quad(at(a, b, g), at(c, b, g), at(c, d, g), at(a, d, g), h.col, [0, b, W, b, W, d, 0, d]); s.ex![1] = 1; s.quad(at(c, b, e), at(a, b, e), at(a, d, e), at(c, d, e), h.col, [0, b, 1, b, 1, d, 0, d]); s.quad(at(a, b, e), at(a, b, g), at(a, d, g), at(a, d, e), h.col, [0, b, 1, b, 1, d, 0, d]); s.quad(at(c, b, g), at(c, b, e), at(c, d, e), at(c, d, g), h.col, [0, b, 1, b, 1, d, 0, d]); s.quad(at(a, d, g), at(c, d, g), at(c, d, e), at(a, d, e), h.col, [0, d, 1, d, 1, d, 0, d]); }); }
  s.ex = [6, 0, h.seed % 997, 0]; if ((h.old || h.flag & 8 && !(h.flag & 64) && T - h.floor > 3) && tiled(s, h.p, T, h.seed, far)) return; s.ex = [5, 0, h.seed % 997, 0]; flatRoof(s, h.p, h.old ? T : T - 0.9, [0.6, 0.58, 0.55]);
}
