// Life on the Mandovi: fishermen's canoes, the Betim ferry, the casino ships that light up at night and the evening
// cruises (the ships themselves: entities/ships.ts).
// Each wanders the open water, turning away before it reaches the bank.
import * as THREE from 'three';
import type { Ground } from '../world/data';
import { WATER_Y } from '../world/data';
import { CRUISES, casinoShip, cruiseBoat, shipsAtNight } from './ships';

type Kind = 'canoe' | 'ferry' | 'casino' | 'cruise' | 'barge';
interface Boat { kind: Kind; obj: THREE.Group; x: number; z: number; h: number; v: number; turn: number; t: number; pools?: THREE.Mesh; cruise?: { s: number; out: boolean; berth: [number, number, number] } }

/** The evening cruises' round: from the Santa Monica jetty down the river, between the casinos and Betim, out to the bay
 *  and back (metres on Panjim's map). They sail from five to half past ten and lie at the jetty the rest of the day. */
const ROUND: [number, number][] = [[9690, 6815], [9560, 6730], [9380, 6590], [9100, 6510], [8700, 6480], [8300, 6480], [7900, 6500], [7560, 6560], [7400, 6480], [7520, 6400], [7850, 6380], [8300, 6400], [8700, 6405], [9100, 6430], [9450, 6500], [9680, 6610], [9760, 6720]];
const BERTHS: [number, number, number][] = [[9600, 6846, 0.05], [9652, 6848, 0.05], [9704, 6850, 0.05]], SAIL = [17 * 60, 22 * 60 + 30];

const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
function block(parent: THREE.Object3D, l: number, h: number, w: number, c: number | THREE.Material, x: number, y: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, w), typeof c === 'number' ? lam(c) : c); m.position.set(x, y, 0); m.castShadow = true; parent.add(m); return m;
}

function make(kind: Kind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'canoe') {
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.5, 9, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI), lam(0x6b3a22));
    hull.scale.set(1, 1, 1.1); hull.position.y = 0.6; g.add(hull);
    block(g, 7, 0.15, 0.15, 0x5a3a20, 0, 0.9).position.z = 2.2;            // the outrigger float and its arms
    for (const x of [-1.5, 1.5]) { const a = block(g, 0.12, 0.12, 2.4, 0x5a3a20, x, 1.0); a.position.z = 1.1; }
    block(g, 0.6, 1.4, 0.6, 0xfdfbf5, 0.5, 1.6); block(g, 0.5, 0.4, 0.5, 0x2a1a10, 0.5, 2.5);   // a fisherman
  } else if (kind === 'ferry') {
    block(g, 22, 2, 7, 0x2f5f9a, 0, 1); block(g, 22.2, 0.5, 7.2, 0xf2efe6, 0, 2.2);
    for (const x of [-9, -3, 3, 9]) for (const z of [-3, 3]) { const p = block(g, 0.25, 3, 0.25, 0xf2efe6, x, 3.8); p.position.z = z; }
    block(g, 20, 0.4, 7.4, 0xf2c230, 0, 5.4);                                   // the yellow roof
    block(g, 3, 2.4, 3, 0xf2efe6, 6, 6.8);                                      // the wheelhouse
  } else if (kind === 'barge') {
    // an ore barge riding low, rust-red, a heap of iron ore in its hold, a little wheelhouse at the stern
    block(g, 46, 2.6, 11, 0x7a3426, 0, 0.9); block(g, 46.2, 0.4, 11.2, 0x2a2a2e, 0, 2.3);
    const ore = new THREE.Mesh(new THREE.ConeGeometry(5, 4, 8).scale(3.6, 1, 0.9), lam(0x4a2a24)); ore.position.set(2, 3.6, 0); g.add(ore);
    block(g, 5, 4, 7, 0xe8e2d4, -19, 4); block(g, 5.2, 0.4, 7.2, 0x1a2a6a, -19, 6.1);
  }
  return g;
}

export class Boats {
  readonly group = new THREE.Group();
  list: Boat[] = [];
  private round: THREE.CatmullRomCurve3 | null = null;
  private length = 1;
  private seed = 2024;
  private rnd = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;

  constructor(private g: Ground, moorings: [string, number, number, number, number][] = []) {
    this.group.name = 'boats';
    const open = (x: number, z: number, r: number) => { for (let a = 0; a < 6.28; a += 0.8) if (!g.isWet(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; return g.isWet(x, z); };
    // the casinos ride at their real moorings off the Panjim waterfront (from the map), turned along the river
    for (const [name, x, y, head, len] of moorings) {
      const { obj, pools } = casinoShip(name, Math.max(45, Math.min(135, len))); this.group.add(obj, pools);
      this.list.push({ kind: 'casino', obj, pools, x: x * 20, z: y * 20, h: head, v: 0, turn: 0, t: this.rnd() * 9 });
      obj.rotation.y = pools.rotation.y = -head; pools.position.set(x * 20, WATER_Y + 0.12, y * 20);
    }
    if (moorings.length > 2) {   // (Panjim's river: its cruises have their round)
      this.round = new THREE.CatmullRomCurve3(ROUND.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'); this.length = this.round.getLength();
      CRUISES.forEach((n, i) => { const { obj, pools } = cruiseBoat(n), berth = BERTHS[i]; obj.userData.cruise = n; this.group.add(obj, pools); this.list.push({ kind: 'cruise', obj, pools, x: berth[0], z: berth[1], h: berth[2], v: 4, turn: 0, t: i * 3, cruise: { s: 0, out: false, berth } }); });
    }
    const want: [Kind, number, number][] = [['canoe', 14, 12], ['ferry', 3, 30], ['cruise', this.round ? 0 : 2, 40], ['barge', 6, 45]];
    for (const [kind, n, clear] of want) {
      for (let i = 0, tries = 0; i < n && tries < 20000; tries++) {
        const x = this.rnd() * g.W * 20, z = this.rnd() * g.H * 20;
        if (!open(x, z, clear)) continue;
        const ship = kind === 'cruise' ? cruiseBoat(CRUISES[i % 3]) : null, obj = ship?.obj ?? make(kind); this.group.add(obj); if (ship) this.group.add(ship.pools);
        this.list.push({ kind, obj, x, z, h: this.rnd() * 6.28, v: kind === 'canoe' ? 2.5 : kind === 'ferry' ? 4 : kind === 'cruise' ? 3 : kind === 'barge' ? 2 : 0, turn: 0, t: this.rnd() * 9, pools: ship?.pools });
        i++;
      }
    }
  }

  /** An evening cruise: out on its round while they sail, then home to its berth. Never jumps where the child can see. */
  private sail(b: Boat, i: number, dt: number, min: number, px: number, pz: number) {
    const c = b.cruise!, on = min >= SAIL[0] && min < SAIL[1], far = (x: number, z: number) => Math.hypot(x - px, z - pz) > 450, P = (s: number) => this.round!.getPointAt(((s / this.length) % 1 + 1) % 1);
    if (on && !c.out) { c.out = true; const s = this.length * i / 3 + 200, p = P(s); c.s = far(b.x, b.z) && far(p.x, p.z) ? s : -i * 160; }
    if (!c.out) { [b.x, b.z, b.h] = c.berth; return; }
    c.s += b.v * dt; if (c.s < 0) { [b.x, b.z, b.h] = c.berth; return; }   // (waiting for the boat ahead to get clear)
    const p = P(c.s), q = P(c.s + 14), home = c.s % this.length < 30 && c.s > this.length; if (!on && (home || (far(b.x, b.z) && far(c.berth[0], c.berth[1])))) { c.out = false; return; }
    const k = Math.min(1, dt * (Math.hypot(p.x - b.x, p.z - b.z) > 60 && far(b.x, b.z) ? 99 : 0.8)), turn = Math.atan2(q.z - p.z, q.x - p.x) - b.h;
    b.x += (p.x - b.x) * k; b.z += (p.z - b.z) * k; b.h += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 0.7);
  }

  update(dt: number, dark: number, min = 720, px = 1e9, pz = 1e9, lit = dark) {
    shipsAtNight(lit, performance.now() / 1000); let nth = 0;
    for (const b of this.list) if (b.pools) b.pools.visible = lit > 0.02;
    for (const b of this.list) {
      b.t += dt;
      if (b.v === 0) { b.obj.position.set(b.x, WATER_Y + Math.sin(b.t * 0.8) * 0.06, b.z); continue; }   // anchored casinos only bob
      if (b.cruise) { this.sail(b, nth++, dt, min, px, pz); b.obj.position.set(b.x, WATER_Y + Math.sin(b.t * 0.9) * 0.07, b.z); b.obj.rotation.set(Math.sin(b.t * 0.7) * 0.008, -b.h, Math.sin(b.t * 0.5) * 0.006); b.pools!.position.set(b.x, WATER_Y + 0.12, b.z); b.pools!.rotation.y = -b.h; continue; }
      const look = b.kind === 'ferry' ? 30 : b.kind === 'canoe' ? 14 : 45;
      const ax = b.x + Math.cos(b.h) * look, az = b.z + Math.sin(b.h) * look;
      if (!this.g.isWet(ax, az)) b.turn = 0.6; else if (this.rnd() < dt * 0.05) b.turn = (this.rnd() - 0.5) * 0.3; else b.turn *= 1 - dt;
      b.h += b.turn * dt;
      const nx = b.x + Math.cos(b.h) * b.v * dt, nz = b.z + Math.sin(b.h) * b.v * dt;
      if (this.g.isWet(nx, nz)) { b.x = nx; b.z = nz; }
      b.obj.position.set(b.x, WATER_Y + Math.sin(b.t * 1.4) * 0.15 - 0.4, b.z);
      b.obj.rotation.set(Math.sin(b.t * 1.1) * 0.02, -b.h, Math.sin(b.t * 0.9) * 0.025);
      if (b.pools) { b.pools.position.set(b.x, WATER_Y + 0.12, b.z); b.pools.rotation.y = -b.h; }
    }
  }
}
