// A place measured finer than the rest: a grid of heights every 2 m laid over the 20 m ground, with where its rock is
// bare, wet or mossy (Dudhsagar Falls: tools/build_dudhsagar.py). The Ground reads it (data.ts), so everything standing
// there (people, trees, the railway) stands on it; world/dudhsagarFalls.ts draws its rock, water and bridge.
import type { PanjimData } from './data';
import { fortOf } from '../areas/aguadaGround';
import { fitOldGoa } from '../areas/oldgoaSites';
import { glenArrival, glenOf, loadGlen, type Arrival } from './glen';

interface Meta { x0: number; z0: number; step: number; nx: number; nz: number; h0: number; water: { n: string; k: number; p: [number, number, number][] }[]; pool: [number, number][]; poolY: number; mid: [number, number][]; midY: number; rail: [number, number, number][]; lookout: [number, number][] }
interface Raw { m: Meta; h: Uint16Array; rock: Uint8Array; wet: Uint8Array; moss: Uint8Array; flow?: Uint16Array }

const PIECE = { r: -2, c: 3, W: 18960, H: 12800 }, HOME: [number, number] = [15.504804, 73.833079];   // the piece its numbers are in
let raw: Raw | null = null, asked: Promise<void> | null = null;

/** Where that piece's corner is on map `d` (its metres), or null if the patch is not on `d`. */
function offset(d: PanjimData): [number, number] | null {
  if (d.wl !== undefined || (d as { away?: string }).away) return null;
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), T = 20;
  const lat0 = HOME[0] - (-PIECE.r * PIECE.H - PIECE.H / 2) / 110540, lon0 = HOME[1] + (PIECE.c * PIECE.W - PIECE.W / 2) / (111320 * Math.cos(HOME[0] * Math.PI / 180));
  const x = (lon0 - lon) * kx + d.W * T / 2, z = (lat - lat0) * 110540 + d.H * T / 2;
  return x + 4400 < 0 || z + 2220 < 0 || x + 4040 > d.W * T || z + 1600 > d.H * T ? null : [x, z];
}

/** Fetch it if this map has it (before its Ground is made). Without it the plain ground stays. */
export function loadPatch(d: PanjimData): Promise<void> {
  fitOldGoa(d);
  const fort = fortOf(d); if (fort) d.p = d.p.flatMap(q => {
    const [f, flags] = q, out: PanjimData['p'] = []; let part: number[] = [], any = false;
    for (let i = 0; i < f.length; i += 2) { if (fort.floor(f[i] * 20, f[i + 1] * 20)) { any = true; if (part.length > 2) out.push([part, flags]); part = []; } else part.push(f[i], f[i + 1]); }
    if (part.length > 2) out.push([part, flags]); return any ? out : [q];
  });   // the paths on Fort Aguada's walls and court: its models have them
  const road = Promise.all([loadRoad(d), loadGlen(d)]).then(() => {}); if (raw || !offset(d)) return road;
  const falls = asked ??= (async () => {
    const b = `${import.meta.env.BASE_URL}data/goa/dudhsagar`;
    try {
      const [m, a] = await Promise.all([fetch(b + '.json').then(r => r.json() as Promise<Meta>), fetch(b + '.bin').then(r => r.arrayBuffer())]), n = m.nx * m.nz, fl = await fetch(b + '-flow.bin').then(r => r.arrayBuffer()).catch(() => null);
      if (a.byteLength === n * 5) raw = { m, h: new Uint16Array(a, 0, n), rock: new Uint8Array(a, n * 2, n), wet: new Uint8Array(a, n * 3, n), moss: new Uint8Array(a, n * 4, n), flow: fl && fl.byteLength === 91 * 273 * 4 ? new Uint16Array(fl) : undefined };
    } catch (e) { console.warn('dudhsagar ground', e); asked = null; }
  })();
  return Promise.all([falls, road]).then(() => {});
}

// the forest along the jeep road from Collem (public/data/goa/jeeptrack.json): the map has much of it as open grass and
// thin wood with palms, and the real road runs under closed trees (the user's photos, 23 Dec 2026)
let line: [number, number][] | null = null, stand: [number, number] = [0, 0];
let roadAsked: Promise<void> | null = null; const woods = new WeakMap<PanjimData, Uint8Array | 0>();
function onMap(d: PanjimData, [la, lo]: [number, number]): [number, number] { const [lat, lon] = d.centre; return [(lo - lon) * 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180) + d.W * 10, (lat - la) * 110540 + d.H * 10]; }
const ENDS: [number, number][] = [[15.345, 74.243], [15.303, 74.316]];   // the corners of the land it crosses
function loadRoad(d: PanjimData): Promise<void> {
  if (d.wl !== undefined || (d as { away?: string }).away) return Promise.resolve();
  const [x0, z0] = onMap(d, ENDS[0]), [x1, z1] = onMap(d, ENDS[1]); if (x1 < 0 || z1 < 0 || x0 > d.W * 20 || z0 > d.H * 20) return Promise.resolve();
  // the track is one 10 km line on the map: in lengths of about 300 m each is drawn with its own part of the land
  // (whole, it was filed under its middle, and was gone at both ends)
  const cut: PanjimData['p'] = [];
  for (const q of d.p) {
    const [f, flags] = q; if (!(flags & 4) || f.length < 40) { cut.push(q); continue; }
    let part: number[] = [f[0], f[1]], l = 0;
    for (let i = 2; i < f.length; i += 2) { part.push(f[i], f[i + 1]); l += Math.hypot(f[i] - f[i - 2], f[i + 1] - f[i - 1]) * 20; if (l > 300 && i + 2 < f.length) { cut.push([part, flags]); part = [f[i], f[i + 1]]; l = 0; } }
    cut.push([part, flags]);
  }
  d.p = cut; if (line) return Promise.resolve();
  return roadAsked ??= fetch(`${import.meta.env.BASE_URL}data/goa/jeeptrack.json`).then(r => r.json()).then((j: { line: [number, number][]; fords: { s: number }[]; park: [number, number][] }) => {
    let s = 0; const out: [number, number][] = [];   // from the river at the sanctuary's gate on: the village keeps its fields
    for (let i = 1; i < j.line.length; i++) { const a = j.line[i - 1], b = j.line[i]; s += Math.hypot((b[0] - a[0]) * 110540, (b[1] - a[1]) * 107340); if (s > j.fords[0].s + 25) out.push(b); }
    line = out; stand = [j.park.reduce((a, q) => a + q[0], 0) / j.park.length, j.park.reduce((a, q) => a + q[1], 0) / j.park.length];
  }).catch(e => { console.warn('jeep road', e); roadAsked = null; });
}
/** No trees here: on the jeep road (its branches meet overhead, its trunks stand clear) and on the stand below the falls. */
export function roadClear(d: PanjimData): (X: number, Z: number) => boolean {
  if (!line) return () => false; const L = line.map(q => onMap(d, q)), [sx, sz] = onMap(d, stand);
  return (X, Z) => {
    if (Math.hypot(X - sx, Z - sz) < 27) return true;
    for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], vx = L[i][0] - ax, vz = L[i][1] - az; if (Math.abs(X - ax) > 6 + Math.abs(vx) || Math.abs(Z - az) > 6 + Math.abs(vz)) continue; const t = Math.max(0, Math.min(1, ((X - ax) * vx + (Z - az) * vz) / (vx * vx + vz * vz || 1))); if (Math.hypot(X - ax - vx * t, Z - az - vz * t) < 5.5) return true; }
    return false;
  };
}
/** Is (X, Z) (this map's metres, also past its edge) in that jungle? There the trees between you and the camera step aside. */
export function inJungle(d: PanjimData): (X: number, Z: number) => boolean {
  let L: [number, number][] | null = null;
  const glen = glenOf(d); return (X, Z) => { if (glen && glen.far(X, Z) < 420) return true; if (!line) return false; L ??= line.map(q => onMap(d, q)); const e = L[L.length - 1]; if (Math.hypot(X - e[0], Z - e[1]) < 1200) return true; for (const [x, z] of L) if (Math.abs(X - x) < 190 && Math.abs(Z - z) < 190) return true; return false; };
}
/** How closed the jungle is at (X, Z) of map `d`: 1 round the falls and along the jeep road, 0 elsewhere. Null: none on this map. */
export function jungleOf(d: PanjimData): ((X: number, Z: number) => number) | null {
  const p = patchOf(d), gl = glenOf(d); let w = woods.get(d);
  if (w === undefined && line) {
    const W = d.W, H = d.H, R = 9; let a: Uint8Array | 0 = 0;
    const L = line.map(q => onMap(d, q));
    for (let i = 1; i < L.length; i++) {
      const [ax, az] = L[i - 1], [bx, bz] = L[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 20));
      for (let k = 0; k < n; k++) {
        const cx = Math.floor((ax + (bx - ax) * k / n) / 20), cz = Math.floor((az + (bz - az) * k / n) / 20);
        for (let z = Math.max(0, cz - R); z <= Math.min(H - 1, cz + R); z++) for (let x = Math.max(0, cx - R); x <= Math.min(W - 1, cx + R); x++) { const v = Math.min(255, Math.max(0, (R - Math.hypot(x - cx, z - cz)) / 3) * 255); if (v > 0) { a ||= new Uint8Array(W * H); if (v > a[z * W + x]) a[z * W + x] = v; } }
      }
    }
    woods.set(d, w = a);
  }
  if (!p && !w && !gl) return null;
  return (X, Z) => { const x = Math.floor(X / 20), z = Math.floor(Z / 20), r = w && x >= 0 && z >= 0 && x < d.W && z < d.H ? w[z * d.W + x] / 255 * 0.85 : 0; return Math.max(r, p ? p.jungle(X, Z) : 0, gl ? gl.jungle(X, Z) : 0); };
}

export class Patch {
  constructor(readonly ox: number, readonly oz: number, readonly raw: Raw) {}
  private at(X: number, Z: number): [number, number, number, number, number] | null {   // its cell and where in it, and how far in from the patch's edge
    const { m } = this.raw, x = (X - this.ox - m.x0) / m.step, z = (Z - this.oz - m.z0) / m.step; if (!(x >= 0 && z >= 0 && x < m.nx - 1 && z < m.nz - 1)) return null;
    const i = x | 0, j = z | 0; return [j * m.nx + i, x - i, z - j, Math.min(x, m.nx - 1 - x) * m.step, Math.min(z, m.nz - 1 - z) * m.step];
  }
  private read(a: Uint16Array | Uint8Array, [k, u, v]: number[]) { const w = this.raw.m.nx; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + w] * (1 - u) + a[k + w + 1] * u) * v; }
  /** Its height at (X, Z), eased into the plain ground's `h` over its outer 30 m. */
  height(X: number, Z: number, h: number): number {
    const c = this.at(X, Z); if (!c) return h;
    const t = Math.min(1, Math.min(c[3], c[4]) / 30), k = t * t * (3 - 2 * t); return h + (this.raw.m.h0 + this.read(this.raw.h, c) / 100 - h) * k;
  }
  rock(X: number, Z: number): number { const c = this.at(X, Z); return c ? this.read(this.raw.rock, c) / 255 : 0; }
  /** The closed jungle round the falls (0..1): the map has half of it as open grass. */
  jungle(X: number, Z: number): number { const d = Math.hypot(X - this.ox - 4200, Z - this.oz - 1950); return d > 1000 ? 0 : Math.min(1, (1000 - d) / 200); }
  /** Nothing grows here: bare rock, water, the railway's shelf. */
  bare(X: number, Z: number): boolean {
    if (this.rock(X, Z) > 0.3) return true;
    const { rail, lookout } = this.raw.m, x = X - this.ox, z = Z - this.oz;
    for (let i = 1; i < rail.length; i++) { const [ax, az] = rail[i - 1], vx = rail[i][0] - ax, vz = rail[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); if (Math.hypot(x - ax - vx * t, z - az - vz * t) < 6.5) return true; }
    return lookout.some(([a, b]) => Math.hypot(x - a, z - b) < 7);
  }
}
export function patchOf(d: PanjimData): Patch | null { const o = raw && offset(d); return o ? new Patch(o[0], o[1], raw!) : null; }
/** Coming to the falls (their pin on the map is up on the rock face): stand on the pool's south shore instead, the
 *  whole of the falls ahead, seen first from the air in front of them (`eye`, looking at `at`). Null: not coming to the falls. */
export function fallsArrival(d: PanjimData, x: number, z: number): Arrival | null {
  const o = raw && offset(d); if (!o || Math.hypot(x - o[0] - 4200, z - o[1] - 1890) > 330) return glenArrival(d, x, z);
  return { x: o[0] + 4186, z: o[1] + 2146, eye: [o[0] + 4206, 352, o[1] + 2425], at: [o[0] + 4206, 312, o[1] + 2025], heading: -Math.PI / 2, yaw: Math.PI / 2 };
}
/** The keeper's hut and the shelter at Dudhsagar have models of their own (world/dudhsagarFalls.ts), and Fort Aguada
 *  with its lighthouse: is this outline
 *  (tiles, x y x y...) one of them? */
export function hasOwnModel(d: PanjimData, f: number[]): boolean {
  const o = raw && offset(d), fort = fortOf(d); if (!o && !fort) return false;
  let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; } x = x / (f.length / 2) * 20; z = z / (f.length / 2) * 20;
  if (fort?.owns(x, z)) return true; if (!o) return false; x -= o[0]; z -= o[1];
  return Math.hypot(x - 4154.5, z - 1984) < 7 || Math.hypot(x - 4248.5, z - 2045.5) < 7;
}
