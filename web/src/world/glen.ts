// The gorge of the Tambdi Surla waterfall: its steps, its banks and the stream below, every 2 m, laid into the game's
// 20 m ground (tools/build_tambdi_fall.py). The Ground reads it (data.ts), so the boy, the trees and the shrubs stand on
// it; world/tambdiFall.ts draws the rock and the water. Its own frame: s metres down the stream, t to the right looking up.
import type { PanjimData } from './data';
import { inCompound, onWay, tambdiSurlaAt, type TambdiSurla } from '../areas/tambdiSurlaSpot';

export interface GlenFace { t0: number; t1: number; nt: number; nv: number; len: number; s: number[]; sec: number[]; mid: number[]; wide: number[] }
interface Meta { at: [number, number]; up: [number, number]; h0: number; s0: number; t0: number; step: number; ns: number; nt: number; face: GlenFace; boulders: [number, number, number, number, number][]; stand: [number, number, number] }
interface Raw { m: Meta; h: Uint16Array; rock: Uint8Array; wet: Uint8Array }
const AT: [number, number] = [15.4217996, 74.2658419];   // OpenStreetMap node 4389545889
let raw: Raw | null = null, asked: Promise<void> | null = null;

function placeOn(d: PanjimData): [number, number] | null {
  if (d.wl !== undefined || (d as { away?: string }).away) return null;
  const [lat, lon] = d.centre, x = (AT[1] - lon) * 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180) + d.W * 10, z = (lat - AT[0]) * 110540 + d.H * 10;
  return x < -200 || z < -200 || x > d.W * 20 + 200 || z > d.H * 20 + 200 ? null : [x, z];
}
/** Fetch it if this map has it (before its Ground is made), and carry OpenStreetMap's trail on, from its last point above
 *  the stream to the open rock where the falls are seen. */
export async function loadGlen(d: PanjimData): Promise<void> {
  const o = placeOn(d); if (!o) return;
  if (!raw) await (asked ??= (async () => {
    const b = `${import.meta.env.BASE_URL}data/goa/tambdifall`;
    try {
      const [m, a] = await Promise.all([fetch(b + '.json').then(r => r.json() as Promise<Meta>), fetch(b + '.bin').then(r => r.arrayBuffer())]), n = m.ns * m.nt;
      if (a.byteLength === n * 4) raw = { m, h: new Uint16Array(a, 0, n), rock: new Uint8Array(a, n * 2, n), wet: new Uint8Array(a, n * 3, n) };
    } catch (e) { console.warn('tambdi surla gorge', e); asked = null; }
  })());
  const g = raw && new Glen(o[0], o[1], raw); if (!g) return;
  for (const [f] of d.p) { const n = f.length, e = g.local(f[n - 2] * 20, f[n - 1] * 20); if (Math.hypot(e[0] - 118, e[1] + 47) < 12) { for (const [s, t] of [[98, -38], [78, -28], [62, -21], [52, -17]]) { const [X, Z] = g.world(s, t); f.push(X / 20, Z / 20); } break; } }
}

export class Glen {
  private rocks: [number, number, number][];
  /** `temple`: the Mahadev temple down the same valley, in the same forest. */
  constructor(readonly x: number, readonly z: number, readonly raw: Raw, readonly temple: TambdiSurla | null = null) { this.rocks = raw.m.boulders.filter(b => b[2] > 1.1).map(b => [b[0], b[1], b[2] * 0.85]); }
  local(X: number, Z: number): [number, number] { const [a, b] = this.raw.m.up, x = X - this.x, z = Z - this.z; return [-(x * a + z * b), z * a - x * b]; }
  world(s: number, t: number): [number, number] { const [a, b] = this.raw.m.up; return [this.x - a * s - b * t, this.z - b * s + a * t]; }
  private at(s: number, t: number): [number, number, number, number] | null {   // its cell, where in it, and how far in from the edge (m)
    const { m } = this.raw, i = (s - m.s0) / m.step, j = (t - m.t0) / m.step; if (!(i >= 0 && j >= 0 && i < m.ns - 1 && j < m.nt - 1)) return null;
    const a = i | 0, b = j | 0; return [a * m.nt + b, i - a, j - b, Math.min(i, j, m.ns - 1 - i, m.nt - 1 - j) * m.step];
  }
  private read(a: Uint16Array | Uint8Array, [k, u, v]: number[]) { const w = this.raw.m.nt; return (a[k] * (1 - v) + a[k + 1] * v) * (1 - u) + (a[k + w] * (1 - v) + a[k + w + 1] * v) * u; }
  height(X: number, Z: number, h: number): number {
    if (Math.abs(X - this.x) > 220 || Math.abs(Z - this.z) > 220) return h; const [s, t] = this.local(X, Z), c = this.at(s, t); if (!c) return h;
    const k = Math.min(1, c[3] / 10); return h + (this.raw.m.h0 + this.read(this.raw.h, c) / 100 - h) * k;
  }
  /** 1 on the bare rock (drawn by the fall's own mesh), 0 in the forest. */
  rock(X: number, Z: number): number { if (Math.abs(X - this.x) > 220 || Math.abs(Z - this.z) > 220) return 0; const c = this.at(...this.local(X, Z)); return c ? this.read(this.raw.rock, c) / 255 : 0; }
  /** In the gorge the 20 m river tiles do not count: the stream is as narrow as it is drawn. */
  owns(X: number, Z: number): boolean { if (Math.abs(X - this.x) > 220 || Math.abs(Z - this.z) > 220) return false; const [s, t] = this.local(X, Z); return s > -186 && s < 208 && Math.abs(t) < 60; }
  /** No walking: the running water, the big boulders, the steep wet rock of the falls. */
  wet(X: number, Z: number): boolean {
    const [s, t] = this.local(X, Z), c = this.at(s, t); if (!c) return false;
    return this.read(this.raw.wet, c) > 0.5 || (s < 30 && this.read(this.raw.rock, c) > 100) || this.rocks.some(b => Math.hypot(b[0] - s, b[1] - t) < b[2]);
  }
  /** The closed, dripping forest round the falls (0..1). */
  jungle(X: number, Z: number): number { return Math.max(this.gorge(X, Z), 0.8 * this.round(X, Z)); }
  private gorge(X: number, Z: number): number { const d = Math.hypot(X - this.x, Z - this.z); return d > GLEN_WOOD + 200 ? 0 : Math.min(1, (GLEN_WOOD + 200 - d) / 200); }
  private round(X: number, Z: number): number { if (!this.temple) return 0; const d = Math.hypot(X - this.temple.x, Z - this.temple.z); return d > TEMPLE_WOOD + 200 ? 0 : Math.min(1, (TEMPLE_WOOD + 200 - d) / 200); }
  /** How far the light is the soft light of that forest (the temple stands on an open lawn: less). */
  mood(X: number, Z: number): number { return Math.max(this.gorge(X, Z), 0.85 * this.round(X, Z)); }
  /** 1 at the temple's open lawn, where the hills behind are seen (0 at the falls, in the thick of the mist). */
  clearing(X: number, Z: number): number { return this.round(X, Z) * (1 - this.gorge(X, Z)); }
  /** How far (X, Z) is from the falls or the temple, whichever is nearer. */
  far(X: number, Z: number): number { const d = Math.hypot(X - this.x, Z - this.z); return this.temple ? Math.min(d, Math.hypot(X - this.temple.x, Z - this.temple.z)) : d; }
  /** Nothing grows here: bare rock, the place to stand, and the gap the falls are seen through. */
  bare(X: number, Z: number): boolean {
    if (this.temple && Math.abs(X - this.temple.x) < 60 && Math.abs(Z - this.temple.z) < 60 && inCompound(this.temple, X, Z, 4)) return true;   // (the temple's lawn)
    if (this.temple && Math.abs(X - this.temple.x) < 240 && Math.abs(Z - this.temple.z) < 240 && onWay(this.temple, X, Z, 4.2)) return true;   // (the cobbled way in: branches over it, no trunks on it)
    if (!this.owns(X, Z) && Math.hypot(X - this.x, Z - this.z) > 140) return false; if (this.rock(X, Z) > 0.25 || this.rock(X + 5, Z) > 0.25 || this.rock(X - 5, Z) > 0.25 || this.rock(X, Z + 5) > 0.25 || this.rock(X, Z - 5) > 0.25) return true;   // (a trunk stands back from the edge; its crown hangs over)
    const [s, t] = this.local(X, Z), [ss, st] = this.raw.m.stand; if (Math.hypot(s - ss, t - st) < 10) return true;
    return s > 6 && s < 128 && t > -20 - Math.max(0, s - 45) * 0.1 && t < 2 + Math.max(0, s - 45) * 0.03;
  }
  /** Where to stand, which way is up the falls, and the whole of them from the air first. */
  arrival(): Arrival {
    const m = this.raw.m, [x, z] = this.world(m.stand[0], m.stand[1]), e = this.world(112, -7), a = this.world(-22, 0), up = Math.atan2(m.up[1], m.up[0]);
    return { x, z, eye: [e[0], 372, e[1]], at: [a[0], 381, a[1]], heading: up, yaw: up - Math.PI, tilt: 0.1 };
  }
  /** Standing at the foot of the falls, with their pin (at x, z) up on the rock: that is having found them. */
  seen(x: number, z: number, px: number, pz: number): boolean { const m = this.raw.m, [sx, sz] = this.world(m.stand[0], m.stand[1]); return Math.hypot(x - this.x, z - this.z) < 60 && Math.hypot(px - sx, pz - sz) < 22; }
  /** How much the view should lift to take in the falls: 0 away from them or looking elsewhere, 1 at the foot facing them. */
  lift(X: number, Z: number, yaw: number): number {
    const [s, t] = this.local(X, Z); if (s < 8 || s > 125 || Math.abs(t) > 60) return 0; const m = this.raw.m, up = Math.atan2(m.up[1], m.up[0]), d = Math.cos(yaw - Math.PI - up);
    return Math.max(0, Math.min(1, (d - 0.6) / 0.25)) * Math.min(1, (s - 8) / 15, (125 - s) / 30, (60 - Math.abs(t)) / 25);
  }
}
/** The forest closes over within this many metres of the falls (and eases out over the next 200). */
export const GLEN_WOOD = 450;
export const TEMPLE_WOOD = 260;   // and round the temple
export interface Arrival { x: number; z: number; eye: [number, number, number]; at: [number, number, number]; heading: number; yaw: number; tilt?: number }
export function glenOf(d: PanjimData): Glen | null { const o = raw && placeOn(d); return o ? new Glen(o[0], o[1], raw!, tambdiSurlaAt(d)) : null; }
/** Coming to the falls (their pin is up on the rock): to the open rock at their foot, facing up them. */
export function glenArrival(d: PanjimData, x: number, z: number): Arrival | null { const g = glenOf(d); return g && Math.hypot(x - g.x, z - g.z) < 170 ? g.arrival() : null; }
