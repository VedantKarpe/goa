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

type Kind = 'car' | 'pilot' | 'bus';
interface Vehicle { kind: Kind; obj: THREE.Group; e: number; s: number; v: number; vmax: number; len: number; x: number; z: number; hx: number; hz: number; honk: number; roll: (metres: number) => void }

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
  /** Where its streets are (min x, min z, max x, max z): walked out past them (into the next piece of Goa), no new ones. */
  private box = [Infinity, Infinity, -Infinity, -Infinity];
  signals: Signals | null = null;
  onEvent: (kind: 'crash' | 'honk' | 'hop' | 'drop', text: string) => void = () => {};

  constructor(private net: Network, private g: Ground, public count = 42) {
    this.group.name = 'traffic';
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
    const lo = far ? 180 * 180 : -1, R = far ? 320 : 300, hi = R * R, G = 160, x0 = Math.floor((cx - R) / G), x1 = Math.floor((cx + R) / G), z0 = Math.floor((cz - R) / G), z1 = Math.floor((cz + R) / G);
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
    let at = this.rnd() * E.len; { const p = this.net.at(e, at); if (Math.hypot(p.x - cx, p.z - cz) > 400) at = E.len / 2; }   // (put down past 420 m it was taken away the next frame, and another one made, for ever)
    const spare = FAST ? this.spare[kind].pop() : undefined, obj = spare ?? makeVehicle(kind, this.rnd); this.group.add(obj); if (FAST && !spare) roughFar(obj, 0.09, 45);
    this.list.push({ kind, obj, e, s: at, v: vmax * 0.6, vmax, len: (kind === 'bus' ? 17 : kind === 'car' ? 7.5 : 3.2) * CAR_K, x: 0, z: 0, hx: 1, hz: 0, honk: 0, roll: roller(obj) });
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
  update(dt: number, cx: number, cz: number, night: boolean): { kx: number; kz: number } | null {
    // top up a few at a time; out past the streets there may be nowhere to put one, so never insist
    // (after a try that found nowhere, wait half a second: trying four times every frame, each a look over every road in
    // town, never stopped where the roads round the child were full or out of reach)
    this.spawnWait -= dt;
    if (this.spawnWait <= 0) for (let k = 0; k < (FAST ? 1 : 4) && this.list.length < this.count; k++) if (!this.spawn(cx, cz, this.list.length > this.count / 2 && this.list.length > 0)) { this.spawnWait = 0.5; break; }
    if (FAST && this.spawnWait <= 0 && this.list.length > this.count / 3) this.spawnWait = 0.12;   // (the last ones come in one by one)
    let hit: { kx: number; kz: number } | null = null;
    for (const v of [...this.list]) {
      if (v !== this.riding && Math.hypot(v.x - cx, v.z - cz) > 420 && v.x !== 0) { this.remove(v); continue; }
      // fewer vehicles off-peak: the extras leave once out of sight
      if (v !== this.riding && this.list.length > this.count && Math.hypot(v.x - cx, v.z - cz) > 160) { this.remove(v); continue; }
      // look ahead: a vehicle in front, the child in front, a pothole in front
      let want = v.vmax;
      for (const o of this.list) {
        if (o === v) continue;
        const dx = o.x - v.x, dz = o.z - v.z, ahead = dx * v.hx + dz * v.hz, side = Math.abs(dx * v.hz - dz * v.hx);
        // a pilot squeezes past anything not right in front of him; cars and buses queue
        if (ahead > 0 && ahead < v.len + 9 + v.v * 0.4 && side < (v.kind === 'pilot' ? 1.1 : 2.6) && o.hx * v.hx + o.hz * v.hz > 0.3) want = Math.min(want, Math.max(0, (ahead - v.len) * 0.9));
      }
      if (v !== this.riding) {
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
      if (this.signals && v !== this.riding) {
        const left = this.net.edge(v.e).len - v.s;
        if (this.signals.mustStop(v.e, left, v.hx, v.hz)) want = Math.min(want, Math.max(0, (left - 7) * 0.7));
        else if (left < 14 && this.signals.unsignalled(v.e)) want = Math.min(want, 4);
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
      for (let k = 0; k < 8 && v.s > this.net.edge(v.e).len; k++) { v.s -= this.net.edge(v.e).len; v.e = this.net.next(v.e, this.rnd); }
      const p = this.net.at(v.e, v.s), w = this.net.edge(v.e).width;
      const off = w * (w >= 9 ? 0.24 : 0.2) + (v.kind === 'pilot' ? Math.sin(v.s * 0.04 + v.len * 7) * Math.min(1.4, w * 0.08) : 0);   // keep left (pilots weave about in the lane)
      const lx = p.dz, lz = -p.dx;
      v.x = p.x + lx * off; v.z = p.z + lz * off; v.hx += (p.dx - v.hx) * Math.min(1, dt * 8); v.hz += (p.dz - v.hz) * Math.min(1, dt * 8);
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
