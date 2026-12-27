// Traffic on Panjim's real streets: cars, motorcycle pilots and Kadamba buses keep left, turn at junctions, queue
// behind each other, slow for potholes and for the child. Walk into a moving one and there is an accident; stand
// beside one and press F to take a lift, F again to get down.
import { CARS, CAR_K } from '../world/lifeSize';
import { FAST } from '../world/look'; import { roughFar } from '../world/rough';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Network } from '../world/network';
import type { Ground } from '../world/data';
import { model } from '../world/models';
import type { Signals } from '../systems/signals';
import { buildCar, pick, ROAD_MIX } from './cars';
import { settle } from './settle';
import { findHubs, gaps, hub, roller } from './roll';

/** What a vehicle on the road keeps to, km/h, by the kind of road (trunk ... service). */
const KMH = [50, 40, 50, 40, 50, 40, 40, 40, 40, 30, 20, 20];
/** Half a vehicle's length and width, metres, as drawn. */
const HALF: Record<Kind, [number, number]> = { car: [2.1 * CARS, 0.85 * CARS], bus: [5.25 * CARS, 1.25 * CARS], pilot: [1 * CARS, 0.35 * CARS] };
/** The way round a corner: from the lane it comes in by to the lane it leaves by, `r` metres either side of the junction. */
interface Turn { n: number; node: number; r: number; ax: number; az: number; cx: number; cz: number; bx: number; bz: number; sharp: number }

type Kind = 'car' | 'pilot' | 'bus';
interface Vehicle { kind: Kind; obj: THREE.Group; e: number; s: number; v: number; vmax: number; len: number; x: number; z: number; hx: number; hz: number; honk: number; roll: (metres: number) => void; /** which lane, 0 at the left to 1 */ side: number; next: Turn; last: Turn | null; /** the junction it has the right to cross */ claim: number; wait: number }

const box = (w: number, h: number, l: number, c: number, y: number, x = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, w), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, 0); m.castShadow = true; return m;
};

/** The bus's and the motorcycle's wheels, found in their finished models (once each); the bus's, plain discs, get the
 *  round of holes a lorry wheel has. */
function wheelsOf(m: THREE.Object3D, kind: Kind) {
  m.traverse(o => {
    const q = o as THREE.Mesh; if (!q.isMesh || q.geometry.attributes.aHub || !q.geometry.attributes.color) return;
    const at: [number, number, number, number, number][] = kind === 'bus' ? [[-2.95, 0.52, 0.52, 0.8, 1.2], [3.05, 0.52, 0.52, 0.8, 1.2]] : [[-0.62, 0.31, 0.31, -1, 0.062], [0.66, 0.31, 0.31, -1, 0.062]];
    if (!findHubs(q.geometry, at) || kind !== 'bus') return;
    const holes = at.map(([x, y, r]) => { const g = hub(gaps(8, 0.17, 0.26, 1.163, 0.55).translate(x, y, 0), x, y, r); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.012), 3)); return g; });
    const all = mergeGeometries([q.geometry, ...holes]); if (all) for (const k of Object.keys(all.attributes)) q.geometry.setAttribute(k, all.attributes[k]);
  });
}

function makeVehicle(kind: Kind, rnd: () => number): THREE.Group {
  // the Blender models where there is one (how large: world/lifeSize.ts)
  const m = kind === 'pilot' ? model('pilot', { length: 2.0 * CARS }) : kind === 'bus' ? model('bus', { length: 10.5 * CARS }) : null;
  if (m) { wheelsOf(m, kind); return m; }
  if (kind === 'car') return buildCar(pick(ROAD_MIX, rnd()), null, 'private').obj;   // a Swift, an Innova, a Thar...
  const g = new THREE.Group();
  if (kind === 'bus') {
    // Kadamba: white body, the green and yellow bands, dark windows
    g.add(box(2.6, 2.6, 10.5, 0xf2efe6, 1.9), box(2.62, 0.5, 10.52, 0x2f8a3a, 1.0), box(2.62, 0.2, 10.52, 0xf2c230, 1.35), box(2.64, 0.9, 9.6, 0x1b2430, 2.6, -0.2));
    for (const x of [3.6, -3.4]) for (const z of [1.25, -1.25]) { const w = box(0.3, 0.9, 0.9, 0x111111, 0.45, x); w.position.z = z; g.add(w); }
  } else {
    // a pilot: the yellow-and-black motorcycle taxi, rider in a white shirt
    g.add(box(0.5, 0.6, 1.9, 0xf2c230, 0.75), box(0.6, 0.25, 0.8, 0x1d1d22, 1.1, -0.2), box(0.55, 0.9, 0.45, 0xfdfbf5, 1.75, -0.2), box(0.4, 0.4, 0.4, 0x2a1a10, 2.4, -0.15));
    for (const x of [0.75, -0.75]) g.add(box(0.15, 0.6, 0.6, 0x111111, 0.3, x));
  }
  g.scale.setScalar(CARS);
  // merge the boxes into one painted mesh: one draw call a vehicle
  g.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const geo = m.geometry.clone().applyMatrix4(m.matrix).toNonIndexed(), c = (m.material as THREE.MeshLambertMaterial).color, a = new Float32Array(geo.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); parts.push(geo); });
  const one = new THREE.Group(), mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true; mesh.scale.setScalar(CARS); one.add(mesh);
  return one;
}

export class Traffic {
  readonly group = new THREE.Group();
  list: Vehicle[] = [];
  potholes: { x: number; z: number }[] = [];
  cows: { x: number; z: number }[] = [];         // cows in the road: everyone waits (and honks)
  riding: Vehicle | null = null;
  private seed = 99;
  private rnd = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  private mids: { e: number; x: number; z: number }[];
  private spawnWait = 0;
  private streets: number[] = [];   // how many streets meet at each node
  private inside = new Map<number, Vehicle[]>();
  private kerb = new Map<number, number[]>();   // cars parked on the left of each street, as driven: how far along
  /** Where its streets are (min x, min z, max x, max z): walked out past them (into the next piece of Goa), no new ones. */
  private box = [Infinity, Infinity, -Infinity, -Infinity];
  signals: Signals | null = null;
  onEvent: (kind: 'crash' | 'honk' | 'hop' | 'drop', text: string) => void = () => {};

  constructor(private net: Network, private g: Ground, public count = 42) {
    this.group.name = 'traffic';
    this.streets = net.nodes.map(() => 0); for (const E of net.edges) { this.streets[E.a]++; this.streets[E.b]++; }
    this.mids = net.edges.map((E, e) => { const m = E.line[Math.floor(E.line.length / 2)]; return { e, x: m[0], z: m[1] }; });
    for (const m of this.mids) { const k = Math.floor(m.x / 160) * 65536 + Math.floor(m.z / 160), l = this.squares.get(k); if (l) l.push(m); else this.squares.set(k, [m]); }
    for (const m of this.mids) { this.box[0] = Math.min(this.box[0], m.x); this.box[1] = Math.min(this.box[1], m.z); this.box[2] = Math.max(this.box[2], m.x); this.box[3] = Math.max(this.box[3], m.z); }
    // potholes: dark patches on a few streets (vehicles slow down for them)
    const potGeo = new THREE.CircleGeometry(1.4, 10).rotateX(-Math.PI / 2), potMat = new THREE.MeshLambertMaterial({ color: 0x1e1c1a, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < 160; i++) {
      const E = net.edges[Math.floor(this.rnd() * net.edges.length)]; if (E.deck !== null || E.len < 30) continue;
      const p = net.at(net.edges.indexOf(E), this.rnd() * E.len), o = (this.rnd() - 0.5) * E.width * 0.5;
      const x = p.x - p.dz * o, z = p.z + p.dx * o; this.potholes.push({ x, z });
      const m = new THREE.Mesh(potGeo, potMat); m.position.set(x, g.heightAt(x, z) + 0.24, z); m.scale.set(0.7 + this.rnd(), 1, 0.7 + this.rnd()); this.group.add(m);
    }
  }

  private squares = new Map<number, { e: number; x: number; z: number }[]>();   // the roads' middles by 160 m square
  private spawn(cx: number, cz: number, far: boolean): boolean {
    if (cx < this.box[0] - 320 || cz < this.box[1] - 320 || cx > this.box[2] + 320 || cz > this.box[3] + 320) return false;   // (each look was every street in town, four times a frame)
    // a road's middle in the ring round the child, picked at random from the 160 m squares near them: counted, then found
    // again, with no list made (this runs up to four times a frame while the roads are short of cars; looking over every
    // road in town took 6 ms of each frame in Panjim, 24 Dec 2026)
    const lo = far ? 240 * 240 : -1, R = far ? 370 : 300, hi = R * R, G = 160, x0 = Math.floor((cx - R) / G), x1 = Math.floor((cx + R) / G), z0 = Math.floor((cz - R) / G), z1 = Math.floor((cz + R) / G);
    const ok = (m: { x: number; z: number }) => { const dx = m.x - cx, dz = m.z - cz, d2 = dx * dx + dz * dz; return d2 > lo && d2 < hi; };
    let n = 0; for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.squares.get(i * 65536 + j); if (l) for (let k = 0; k < l.length; k++) if (ok(l[k])) n++; }
    if (!n) return false;
    let pick = Math.floor(this.rnd() * n), m: { e: number; x: number; z: number } | null = null;
    for (let i = x0; i <= x1 && !m; i++) for (let j = z0; j <= z1 && !m; j++) { const l = this.squares.get(i * 65536 + j); if (l) for (let k = 0; k < l.length; k++) if (ok(l[k]) && pick-- === 0) { m = l[k]; break; } }
    if (!m) return false;
    const E = this.net.edges[m.e];
    const r = this.rnd(), kind: Kind = E.width < 9 ? (r < 0.6 ? 'pilot' : 'car') : r < 0.12 ? 'bus' : r < 0.5 ? 'pilot' : 'car';
    const e = E.oneWay || this.rnd() < 0.5 ? m.e : ~m.e;
    const vmax = (kind === 'pilot' ? 30 : kind === 'bus' ? 13 : 18) * (E.width < 9 ? 0.75 : 1) * (0.85 + this.rnd() * 0.3);   // pilots zoom; buses lumber
    let at = this.rnd() * E.len; { const p = this.net.at(e, at); const D = Math.hypot(p.x - cx, p.z - cz); if (D > 400 || (far && D < 235)) at = E.len / 2; }   // (put down past 420 m it was taken away the next frame, and another one made, for ever)
    { const p = this.net.at(e, at); for (const o of this.list) if (Math.abs(o.x - p.x) < 24 && Math.abs(o.z - p.z) < 24) return true; }   // (not on top of another)
    const spare = FAST ? this.spare[kind].pop() : undefined, obj = spare ?? makeVehicle(kind, this.rnd); this.group.add(obj); if (FAST && !spare) roughFar(obj, 0.09, 45);
    const side = this.rnd(), p = this.lane(e, at, kind, side);
    this.list.push({ kind, obj, e, s: at, v: this.pace(e, vmax) * 0.6, vmax, len: (kind === 'bus' ? 17 : kind === 'car' ? 7.5 : 3.2) * CAR_K, x: p.x, z: p.z, hx: p.dx, hz: p.dz, honk: 0, roll: roller(obj), side, next: this.turn(e, kind, side), last: null, claim: -1, wait: 0 });
    return true;
  }

  /** The cars parked along the kerbs (world/streetlife.ts): driven round. */
  parked(list: { e?: number; s?: number; side?: number }[]) {
    this.kerb.clear();
    for (const p of list) if (p.e !== undefined && p.s !== undefined) { const e = p.side === 1 ? p.e : ~p.e, s = p.side === 1 ? p.s : this.net.edges[p.e].len - p.s, l = this.kerb.get(e); if (l) l.push(s); else this.kerb.set(e, [s]); }
  }
  /** Its own speed on this street: the limit, a little more or less by driver. */
  private pace(e: number, vmax: number): number { return Math.min(vmax, KMH[this.net.edge(e).cls] / 3.6 * (0.85 + (vmax * 7.3 % 1) * 0.25)); }

  /** The middle of its painted lane at `s` along edge e (keep left), facing as the street does there, bends smoothed. */
  private lane(e: number, s: number, kind: Kind, side: number): { x: number; z: number; dx: number; dz: number } {
    const E = this.net.edge(e), p = this.net.at(e, s), a = this.net.at(e, Math.max(0, s - 3)), b = this.net.at(e, Math.min(E.len, s + 3));
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz); if (l > 0.5) { dx /= l; dz /= l; } else { dx = p.dx; dz = p.dz; }
    const L = Math.max(E.oneWay ? 1 : 2, E.lanes), lw = E.width / L, n = E.oneWay ? L : L >> 1, step = lw < 2 * HALF.car[1] + 0.2 ? 2 : 1;   // (narrow lanes: every other one)
    const k = Math.min(Math.ceil(n / step) - 1, Math.floor(side * Math.ceil(n / step))) * step;
    let off = E.width / 2 - (k + 0.5) * lw + (kind === 'pilot' ? lw * 0.14 : 0);   // a two-wheeler a little to the left in its lane
    const room = E.width / 2 - 2.8 * CAR_K - HALF[kind][1] - 0.3;   // (the furthest left that clears a parked car)
    if (off > room) { const by = this.kerb.get(e); if (by) { let w = 0; for (const q of by) w = Math.max(w, 1 - Math.max(0, Math.abs(s - q) - HALF[kind][0] - 2.2 * CARS) / 9); if (w > 0) { w = w * w * (3 - 2 * w); off += (room - off) * w; } } }
    return { x: p.x + dz * off, z: p.z - dx * off, dx, dz };
  }

  /** Where it goes at the end of edge e, and the curve that takes it there. */
  private turn(e: number, kind: Kind, side: number): Turn {
    const n = this.net.next(e, this.rnd), E = this.net.edge(e), N = this.net.edge(n), r = Math.min(E.len * 0.45, N.len * 0.45, this.streets[this.net.end(e)] < 3 ? 4 : 2.5 + Math.max(E.width, N.width) * 0.6);
    const a = this.lane(e, E.len - r, kind, side), b = this.lane(n, r, kind, side), cross = a.dx * b.dz - a.dz * b.dx, dot = a.dx * b.dx + a.dz * b.dz;
    let cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    if (Math.abs(cross) > 0.2) { const u = ((b.x - a.x) * b.dz - (b.z - a.z) * b.dx) / cross, w = ((b.x - a.x) * a.dz - (b.z - a.z) * a.dx) / cross, far = r * 3; if (u > 0 && u < far && w < 0 && w > -far) { cx = a.x + a.dx * u; cz = a.z + a.dz * u; } }
    return { n, node: this.net.end(e), r, ax: a.x, az: a.z, cx, cz, bx: b.x, bz: b.z, sharp: Math.max(0, 1 - dot) };
  }
  private round(q: Turn, t: number) { const u = 1 - t; return { x: u * u * q.ax + 2 * u * t * q.cx + t * t * q.bx, z: u * u * q.az + 2 * u * t * q.cz + t * t * q.bz, dx: u * (q.cx - q.ax) + t * (q.bx - q.cx), dz: u * (q.cz - q.az) + t * (q.bz - q.cz) }; }

  /** May v cross the junction at the end of its street? Not while someone whose way crosses its own is in it, nor when the
   *  street beyond is full (it would be left standing in the middle). */
  private clear(v: Vehicle): boolean {
    const q = v.next, [hl, hw] = HALF[v.kind];
    for (const o of this.list) if (o !== v && o.e === q.n && o.v < 1 && o.s - HALF[o.kind][0] < q.r + 2 * hl) return false;
    for (const o of this.inside.get(q.node) ?? []) {
      if (o === v) continue;
      const w = o.claim === q.node && o.next.node === q.node && o.last?.n !== o.e ? o.next : o.s < o.next.r + 40 && o.last?.node === q.node ? o.last : o.next, near = hw + HALF[o.kind][1] + 0.4;
      if (Math.abs(w.ax - q.ax) + Math.abs(w.az - q.az) < 1) continue;   // (from the same lane: it follows)
      for (let i = 0; i <= 5; i++) { const a = this.round(q, i / 5); for (let k = 0; k <= 5; k++) { const b = this.round(w, k / 5); if (Math.hypot(a.x - b.x, a.z - b.z) < near) return false; } }
    }
    return true;
  }

  /** Vehicles left behind, driven back in further on: flying over a town made and threw away several a second. */
  private spare: Record<Kind, THREE.Group[]> = { pilot: [], bus: [], car: [] };
  private remove(v: Vehicle) { this.group.remove(v.obj); this.list.splice(this.list.indexOf(v), 1); if (FAST && this.spare[v.kind].length < 10) this.spare[v.kind].push(v.obj); }

  /** The vehicle within reach of (x, z), for taking a lift. */
  nearbyFor(x: number, z: number): Vehicle | null {
    let best: Vehicle | null = null, bd = 9;
    for (const v of this.list) { const d = Math.hypot(v.x - x, v.z - z); if (d < bd && v.kind !== 'car') { bd = d; best = v; } }
    if (!best) for (const v of this.list) { const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } }
    return best;
  }

  /** Move everything; returns a knock (direction and strength) if a vehicle hit the child at (cx, cz). */
  update(dt: number, cx: number, cz: number, night: boolean, cy?: number): { kx: number; kz: number } | null {
    // top up a few at a time; out past the streets there may be nowhere to put one, so never insist
    // (after a try that found nowhere, wait half a second: trying four times every frame, each a look over every road in
    // town, never stopped where the roads round the child were full or out of reach)
    this.spawnWait -= dt;
    if (this.spawnWait <= 0) for (let k = 0; k < (FAST ? 1 : 4) && this.list.length < this.count; k++) if (!this.spawn(cx, cz, this.list.length > this.count / 2 && this.list.length > 0)) { this.spawnWait = 0.5; break; }
    if (FAST && this.spawnWait <= 0 && this.list.length > this.count / 3) this.spawnWait = 0.12;   // (the last ones come in one by one)
    let hit: { kx: number; kz: number } | null = null;
    this.inside.clear(); for (const v of this.list) if (v.claim >= 0) { const l = this.inside.get(v.claim); if (l) l.push(v); else this.inside.set(v.claim, [v]); }
    for (const v of [...this.list]) {
      if (v !== this.riding && Math.hypot(v.x - cx, v.z - cz) > 420 && v.x !== 0) { this.remove(v); continue; }
      // fewer vehicles off-peak: the extras leave once out of sight
      if (v !== this.riding && this.list.length > this.count && Math.hypot(v.x - cx, v.z - cz) > 160) { this.remove(v); continue; }
      // look ahead: a vehicle in front, the child in front, a pothole in front
      let want = v === this.riding ? v.vmax : this.pace(v.e, v.vmax); const [hl, hw] = HALF[v.kind];
      for (const o of this.list) {
        if (o === v) continue;
        const dx = o.x - v.x, dz = o.z - v.z, ahead = dx * v.hx + dz * v.hz, side = Math.abs(dx * v.hz - dz * v.hx);
        const [ol, ow] = HALF[o.kind], room = ahead - hl - ol - 1;   // (between the one's nose and the other's tail)
        if (ahead > 0 && room < 8 + v.v * 1.2 && side < hw + ow + 0.2 && o.hx * v.hx + o.hz * v.hz > 0.3) want = Math.min(want, Math.max(0, room * 0.9));
        else if (o.e === v.next.n && o.last !== null && o.s < 40) { const gap = this.net.edge(v.e).len - v.s + o.s - hl - ol - 1; if (gap > -hl && gap < 8 + v.v * 1.2) want = Math.min(want, Math.max(0, gap * 0.9)); }   // (round the corner)
      }
      if (v !== this.riding && (cy === undefined || Math.abs(cy - v.obj.position.y) < 3)) {   // (not on the bridge over your head)
        const dx = cx - v.x, dz = cz - v.z, ahead = dx * v.hx + dz * v.hz, side = Math.abs(dx * v.hz - dz * v.hx);
        if (ahead > 0 && ahead < 14 + v.v * 0.7 && side < 3.5) {
          want = Math.min(want, Math.max(0, (ahead - 6) * 0.8));
          if (v.honk <= 0 && v.v > 2) { v.honk = 4; this.onEvent('honk', ''); }
        }
        // the child walks into a moving vehicle: an accident
        if (Math.hypot(dx, dz) < v.len * 0.5 + 1 && side < 2.4 * CAR_K && v.v > 3 && !hit) {
          hit = { kx: v.hx * v.v * 1.2 + (dx * v.hz - dz * v.hx > 0 ? v.hz : -v.hz) * 4, kz: v.hz * v.v * 1.2 };
          this.onEvent('crash', v.kind === 'pilot' ? 'Aay deva, bhurgea! Look where you are going, men!' : v.kind === 'bus' ? 'Ho kitem re! The Kadamba driver slams on his brakes.' : 'Screech! Dev borem korum, you are not hurt badly, no?');
          v.v = 0;
        }
      }
      // the traffic lights: stop at the line on red or amber; slow down to look at junctions without lights
      let red = false;
      if (this.signals && v !== this.riding) {
        const nose = this.net.edge(v.e).len - v.s - hl;
        if (v.claim !== v.next.node && this.signals.mustStop(v.e, nose)) { red = true; want = Math.min(want, Math.sqrt(7 * Math.max(0, nose - 13.6))); }
        else if (nose < 16 && this.signals.unsignalled(v.e)) want = Math.min(want, 6);
      }
      const by = v === this.riding ? undefined : this.kerb.get(v.e);
      if (by && this.net.edge(v.e).width / 2 - 2.8 * CAR_K - hw * 2 - 0.3 < 0.2) {   // a car parked ahead and no room for two: wait for the one coming
        let d = 1e9; for (const q of by) { const a = q - v.s - hl - 2.2 * CARS - 8; if (a > -1.5 && a < d) d = a; }
        if (d < 4 + v.v * v.v / 6) for (const o of this.list) if (o.e === ~v.e && o.v > 0.5) { const gap = this.net.edge(v.e).len - o.s - v.s; if (gap > 0 && gap < d + 34) { want = Math.min(want, Math.sqrt(7 * Math.max(0, d))); break; } }
      }
      { // the junction: ease off for the bend, take turns to cross
        const q = v.next, left = this.net.edge(v.e).len - v.s - q.r, slow = q.sharp > 0.15 ? 7.5 - Math.min(4, q.sharp * 3.5) : 99;
        if (left > -2 * q.r) want = Math.min(want, Math.sqrt(slow * slow + 6 * Math.max(0, left)));
        if (v.last && v.s < v.last.r && v.last.sharp > 0.15) want = Math.min(want, 7.5 - Math.min(4, v.last.sharp * 3.5));
        if (v.claim >= 0 && v.claim !== q.node && v.s > (v.last?.r ?? 0) + hl) v.claim = -1;
        if (this.streets[q.node] >= 3 && v.claim !== q.node && left < hl + 2 + v.v * v.v / 6 && (v.claim < 0 || left < hl + 1)) {
          if (!red && (left < -0.5 || v.wait > 9 || this.clear(v))) { v.claim = q.node; v.wait = 0; const l = this.inside.get(q.node); if (l) l.push(v); else this.inside.set(q.node, [v]); }
          else { want = Math.min(want, Math.sqrt(7 * Math.max(0, left - hl - 0.4))); if (v.v < 0.5 && !red) v.wait += dt; }
        }
      }
      for (const c of this.cows) {
        const dx = c.x - v.x, dz = c.z - v.z, ahead = dx * v.hx + dz * v.hz;
        if (ahead > 0 && ahead < v.len + 8 && Math.abs(dx * v.hz - dz * v.hx) < 2.8) { want = Math.min(want, Math.max(0, (ahead - v.len) * 0.4)); if (ahead < v.len + 5 && Math.random() < 0.004) this.onEvent('honk', ''); break; }
      }
      for (const p of this.potholes) {
        const dx = p.x - v.x, dz = p.z - v.z, ahead = dx * v.hx + dz * v.hz;
        if (ahead > 0 && ahead < 12 && Math.abs(dx * v.hz - dz * v.hx) < 2.5) { want = Math.min(want, 3); break; }
      }
      if (night) want *= 0.85;
      v.v += Math.max(-20 * dt, Math.min((v.kind === 'pilot' ? 10 : 4) * dt, want - v.v));
      v.honk -= dt;
      v.s += v.v * dt; v.roll(v.v * dt);
      for (let k = 0; k < 8 && v.s > this.net.edge(v.e).len; k++) { v.s -= this.net.edge(v.e).len; v.last = v.next; v.e = v.next.n; v.next = this.turn(v.e, v.kind, v.side); }
      // on the straight, its lane; at a corner, the curve from lane to lane
      const len = this.net.edge(v.e).len, q = v.next, l = v.last, p = v.s > len - q.r ? this.round(q, (v.s - len + q.r) / (2 * q.r)) : l && v.s < l.r ? this.round(l, (l.r + v.s) / (2 * l.r)) : this.lane(v.e, v.s, v.kind, v.side);
      const mx = p.x - v.x, mz = p.z - v.z; if (mx * v.hx + mz * v.hz > 0.03) { p.dx = mx; p.dz = mz; }   // (facing the way it goes, round a parked car too)
      const pl = Math.hypot(p.dx, p.dz) || 1; v.x = p.x; v.z = p.z; v.hx += (p.dx / pl - v.hx) * Math.min(1, dt * 8); v.hz += (p.dz / pl - v.hz) * Math.min(1, dt * 8);
      settle(v.obj, v.x, v.z, Math.atan2(v.hz, v.hx), (v.kind === 'bus' ? 4.8 : v.kind === 'car' ? 2.1 : 1.02) * CAR_K, (v.kind === 'bus' ? 1.6 : v.kind === 'car' ? 1.2 : 0) * CAR_K, (x, z, a) => this.net.topY(v.e, v.s + a, x, z, this.g), dt * 1.5);
    }
    return hit;
  }

  hopOn(x: number, z: number): boolean {
    const v = this.nearbyFor(x, z); if (!v) return false;
    this.riding = v;
    const line = v.kind === 'pilot' ? 'Boso, boso! Hold tight, men. Where you want to go?' : v.kind === 'bus' ? 'The conductor waves you in. "Panjim-Mapusa, come, come!"' : 'A kind uncle stops. "Get in, patrao. I am going that side only."';
    this.onEvent('hop', line);
    return true;
  }
  hopOff(): { x: number; z: number } | null {
    const v = this.riding; if (!v) return null;
    this.riding = null;
    this.onEvent('drop', v.kind === 'pilot' ? '"Here only? Okay patrao, go carefully."' : '"Rav, rav, let me stop properly first!"');
    // step off to the left, onto the pavement side
    const w = this.net.edge(v.e).width;
    return { x: v.x + v.hz * (w * 0.4 + 2), z: v.z - v.hx * (w * 0.4 + 2) };
  }
}
