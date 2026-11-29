// The things you can bump into besides buildings and water: tree trunks, lamp posts, signals and bollards (taken from
// the scenery once it is built), the cars parked along the kerbs, and whatever is moving (traffic, the taxis and cars
// you can drive, the cows). Each is a circle (a car is a few circles along its length). Kept in a grid of 10 m cells so
// a check only looks at what is close.
import * as THREE from 'three';

export interface Circle { x: number; z: number; r: number; tag?: unknown }
const CELL = 10;
const key = (cx: number, cz: number) => cx * 100003 + cz;

export class Obstacles {
  private grid = new Map<number, Circle[]>();
  /** Things that move: asked for their circles at each check. */
  moving: (() => Iterable<Circle>)[] = [];

  add(c: Circle) {
    const x0 = Math.floor((c.x - c.r) / CELL), x1 = Math.floor((c.x + c.r) / CELL), z0 = Math.floor((c.z - c.r) / CELL), z1 = Math.floor((c.z + c.r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = key(i, j); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(c); }
  }

  /** The first obstacle a circle of radius r at (x, z) touches (skip: one to leave out, such as your own car). */
  hit(x: number, z: number, r: number, skip?: unknown, alive?: (c: Circle) => boolean): Circle | null {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const c of this.grid.get(key(i, j)) ?? [])
      if ((c.tag === undefined || c.tag !== skip) && (x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2 && (!alive || alive(c))) return c;
    for (const m of this.moving) for (const c of m())
      if ((c.tag === undefined || c.tag !== skip) && Math.abs(x - c.x) < r + c.r && Math.abs(z - c.z) < r + c.r && (x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2) return c;
    return null;
  }

  /** Take the tall, thin things out of the built scenery: every instance (or child) taller than `minH` metres becomes a
   *  circle of radius r at its foot. */
  addFrom(obj: THREE.Object3D, r: number, minH = 2.2) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    obj.updateMatrixWorld(true);
    obj.traverse(o => {
      if (o.name === 'grass') return;
      if (o instanceof THREE.InstancedMesh) {
        o.geometry.computeBoundingBox(); const h = o.geometry.boundingBox!.max.y;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m); m.premultiply(o.matrixWorld).decompose(p, q, s);
          if (h * s.y < minH || p.y < -30) continue;   // grass, shrubs and things folded away
          this.add({ x: p.x, z: p.z, r });
        }
      }
    });
  }
}

/** A car's body as circles along its length (x, z its middle, h its heading, len its length). */
export function carCircles(x: number, z: number, h: number, len: number, r: number, tag?: unknown): Circle[] {
  const n = Math.max(1, Math.round(len / (r * 1.6))), hx = Math.cos(h), hz = Math.sin(h), out: Circle[] = [];
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (len - r * 2); out.push({ x: x + hx * t, z: z + hz * t, r, tag }); }
  return out;
}
