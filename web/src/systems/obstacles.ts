// The things you can bump into besides buildings and water: tree trunks, lamp posts, signals and bollards (taken from
// the scenery once it is built), the cars parked along the kerbs, and whatever is moving (traffic, the taxis and cars
// you can drive, the cows). Each is a circle (a car is a few circles along its length). Kept in a grid of 10 m cells so
// a check only looks at what is close.
import * as THREE from 'three';

export interface Circle { x: number; z: number; r: number; tag?: unknown; /** the scenery it was taken from */ from?: THREE.Object3D }
const CELL = 10;
const key = (cx: number, cz: number) => cx * 100003 + cz;

/** Scenery waiting to become circles (world/trees.ts makes a mesh of trees per 240 m square, over a million trunks in
 *  Panjim): each is turned into circles the first time something checks for a bump near it, not all at the start. */
interface Waiting { m: THREE.InstancedMesh; r: number; minH: number; h: number; done: boolean }
const AREA = 240;

export class Obstacles {
  private grid = new Map<number, Circle[]>();
  private waiting = new Map<number, Waiting[]>();   // by AREA-metre square
  /** Things that move: asked for their circles at each check. */
  moving: (() => Iterable<Circle>)[] = [];

  add(c: Circle) {
    const x0 = Math.floor((c.x - c.r) / CELL), x1 = Math.floor((c.x + c.r) / CELL), z0 = Math.floor((c.z - c.r) / CELL), z1 = Math.floor((c.z + c.r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = key(i, j); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(c); }
  }

  /** The first obstacle a circle of radius r at (x, z) touches (skip: one to leave out, such as your own car; `up`: high
   *  on a bridge, where the trees and posts of the ground below are not in the way). */
  hit(x: number, z: number, r: number, skip?: unknown, alive?: (c: Circle) => boolean, up = false): Circle | null {
    if (this.waiting.size && !up) this.wake(x, z, r);
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    if (!up) for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const c of this.grid.get(key(i, j)) ?? [])
      if ((c.tag === undefined || c.tag !== skip) && (x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2 && (!alive || alive(c))) return c;
    for (const m of this.moving) for (const c of m())
      if ((c.tag === undefined || c.tag !== skip) && Math.abs(x - c.x) < r + c.r && Math.abs(z - c.z) < r + c.r && (x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2) return c;
    return null;
  }

  /** Scenery gone again (a block of the next piece of Goa, dropped once far behind): its trunks no longer count, and
   *  nothing of it is kept. */
  forget(obj: THREE.Object3D) {
    const gone = new Set<THREE.Object3D>(); obj.traverse(o => { gone.add(o); });
    for (const [k, l] of this.waiting) { const keep = l.filter(w => !gone.has(w.m)); if (keep.length === l.length) continue; if (keep.length) this.waiting.set(k, keep); else this.waiting.delete(k); }
    for (const [k, l] of this.grid) { if (!l.some(c => c.from && gone.has(c.from))) continue; const keep = l.filter(c => !c.from || !gone.has(c.from)); if (keep.length) this.grid.set(k, keep); else this.grid.delete(k); }
  }

  /** Take the tall, thin things out of the built scenery: every instance (or child) taller than `minH` metres becomes a
   *  circle of radius r at its foot. */
  addFrom(obj: THREE.Object3D, r: number, minH = 2.2) {
    obj.updateMatrixWorld(true);
    const tops = new Map<THREE.BufferGeometry, number>();   // (each shape's height worked out once: the trees share a few shapes)
    const sph = new THREE.Sphere();
    obj.traverse(o => {
      if (o.name === 'grass') return;
      if (o instanceof THREE.InstancedMesh) {
        if (!tops.has(o.geometry)) { o.geometry.computeBoundingBox(); tops.set(o.geometry, o.geometry.boundingBox!.max.y); }
        const w: Waiting = { m: o, r, minH, h: tops.get(o.geometry) ?? 0, done: false };
        // listed under every square its instances may reach (from the mesh's bounding sphere, in the world)
        if (!o.boundingSphere) o.computeBoundingSphere();
        sph.copy(o.boundingSphere!).applyMatrix4(o.matrixWorld);
        const R = sph.radius + r, x0 = Math.floor((sph.center.x - R) / AREA), x1 = Math.floor((sph.center.x + R) / AREA), z0 = Math.floor((sph.center.z - R) / AREA), z1 = Math.floor((sph.center.z + R) / AREA);
        for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = key(i, j); let l = this.waiting.get(k); if (!l) this.waiting.set(k, l = []); l.push(w); }
      }
    });
  }

  /** Turn the scenery waiting near (x, z) into circles. */
  private wake(x: number, z: number, r: number) {
    const x0 = Math.floor((x - r - CELL) / AREA), x1 = Math.floor((x + r + CELL) / AREA), z0 = Math.floor((z - r - CELL) / AREA), z1 = Math.floor((z + r + CELL) / AREA);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = key(i, j), l = this.waiting.get(k); if (!l) continue;
      this.waiting.delete(k);
      for (const w of l) if (!w.done) { w.done = true; this.circlesOf(w); }
    }
  }

  /** Every instance taller than minH: a circle at its foot (read straight from the two matrices, world x instance). */
  private circlesOf({ m: o, r, minH, h }: Waiting) {
    const w = o.matrixWorld.elements, a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const k = i * 16, x = a[k + 12], y = a[k + 13], z = a[k + 14], ux = a[k + 4], uy = a[k + 5], uz = a[k + 6];
      const sy = Math.hypot(w[0] * ux + w[4] * uy + w[8] * uz, w[1] * ux + w[5] * uy + w[9] * uz, w[2] * ux + w[6] * uy + w[10] * uz);
      const py = w[1] * x + w[5] * y + w[9] * z + w[13];
      if (h * sy < minH || py < -30) continue;   // grass, shrubs and things folded away
      this.add({ x: w[0] * x + w[4] * y + w[8] * z + w[12], z: w[2] * x + w[6] * y + w[10] * z + w[14], r, from: o });
    }
  }
}

/** A car's body as circles along its length (x, z its middle, h its heading, len its length). */
export function carCircles(x: number, z: number, h: number, len: number, r: number, tag?: unknown): Circle[] {
  const n = Math.max(1, Math.round(len / (r * 1.6))), hx = Math.cos(h), hz = Math.sin(h), out: Circle[] = [];
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (len - r * 2); out.push({ x: x + hx * t, z: z + hz * t, r, tag }); }
  return out;
}
