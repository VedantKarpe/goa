// Where the Mahadev temple of Tambdi Surla stands, in world metres for whatever map is loaded (piece r-1c2), and its
// walled lawn, from OpenStreetMap (way 1209242185, the temple; way 1209242187, the compound). Off the map: null.
// Small on purpose: main.ts needs it to keep the plain block and the forest off the lawn before the area loads.
import * as THREE from 'three';
import { T, type PanjimData } from '../world/data';

/** The model's origin (the temple outline's centre) and the compound's corners, metres east and north of it. */
export const TS_ORIGIN: [number, number] = [15.439049, 74.252560];
export const TS_AXIS = 21.9 * Math.PI / 180;   // the temple's axis, north of east (the entrance at the east end)
const COMPOUND: [number, number][] = [[-30.1, 15.8], [-26.6, -32.8], [32.9, -14.6], [16.6, 13.0], [7.5, 28.2], [-11.6, 21.9]];
export const TS_GATE: [number, number] = [16.6, 13.0];   // the gate, at the compound's north-east corner

/** The way in: the map's road from where the cars stop, over the stream, past the gate and along the compound (metres east
 *  and north of the temple; OpenStreetMap). Its cobbles and walls: areas/tambdiPath.ts. */
export const TS_WAY: [number, number][] = [[-84, 217], [-64.7, 197.6], [-50.8, 166.8], [-7.1, 70.7], [24.1, 15.9], [38.9, -9.9]];
/** Within `r` metres of the middle of that way? */
export function onWay(t: TambdiSurla, x: number, z: number, r: number): boolean {
  const e = x - t.x, n = t.z - z;
  for (let i = 1; i < TS_WAY.length; i++) { const [ax, ay] = TS_WAY[i - 1], vx = TS_WAY[i][0] - ax, vy = TS_WAY[i][1] - ay, k = Math.max(0, Math.min(1, ((e - ax) * vx + (n - ay) * vy) / (vx * vx + vy * vy))); if (Math.hypot(e - ax - vx * k, n - ay - vy * k) < r) return true; }
  return false;
}

/** Is the temple's model still on its way? (Arriving there, the loader waits for it: main.ts.) */
export const templeModel = { coming: false };

export interface TambdiSurla { x: number; z: number; compound: [number, number][] }

export function tambdiSurlaAt(d: PanjimData): TambdiSurla | null {
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), ky = 110540;
  const x = (TS_ORIGIN[1] - lon) * kx + d.W * T / 2, z = (lat - TS_ORIGIN[0]) * ky + d.H * T / 2;
  if (x < 0 || z < 0 || x > d.W * T || z > d.H * T) return null;
  return { x, z, compound: COMPOUND.map(([e, n]) => [x + e, z - n]) };   // (world z runs south)
}

/** No motor road to the temple: you leave the car up the hill (by the cold drink stall) and walk the last stretch
 *  down through the forest. Every road within `r` metres becomes a footpath (call before the roads are built). */
export function walkOnly(d: PanjimData, t: TambdiSurla, r = 230) {
  const near = (f: number[], i: number) => Math.hypot(f[i] * T - t.x, f[i + 1] * T - t.z) < r;
  const keep: typeof d.r = [];
  for (const road of d.r) {
    const f = road[0] as unknown as number[];
    let inside = false; for (let i = 0; i < f.length; i += 2) if (near(f, i)) { inside = true; break; }
    if (!inside) { keep.push(road); continue; }
    // split into runs: the stretches near the temple are footpaths, the rest stays road (they share the joining point)
    let run: number[] = [], walking = near(f, 0);
    const flush = (end: boolean) => {
      if (run.length >= 4) { if (walking) d.p.push([run as never, onWay(t, run[run.length - 2] * T, run[run.length - 1] * T, 8) ? 1024 : 0]);   // (1024: laid by areas/tambdiPath.ts, not by world/roads.ts)
      else { const c = road.slice() as typeof road; c[0] = run as never; keep.push(c); } }
      run = end ? [] : run.slice(-2);
    };
    for (let i = 0; i < f.length; i += 2) {
      const w = near(f, i);
      if (w !== walking && run.length) { run.push(f[i], f[i + 1]); flush(false); walking = w; continue; }
      run.push(f[i], f[i + 1]);
    }
    flush(true);
  }
  // the map's path from the gate to the temple is laid by areas/tambdiPath.ts, with the hedges' opening: not drawn twice
  const under = (x: number, y: number) => inCompound(t, x * T, y * T, 0.5) || Math.hypot(x * T - t.x - TS_GATE[0], t.z - y * T - TS_GATE[1]) < 7;
  d.p = d.p.flatMap(q => {
    const f = q[0] as unknown as number[], out: typeof d.p = []; let part: number[] = [], any = false;
    const end = () => { if (part.length > 2) out.push([part as never, q[1]]); part = []; };
    if (!f.some((v, i) => i % 2 === 0 && Math.hypot(v * T - t.x, f[i + 1] * T - t.z) < 80)) return [q];
    for (let i = 0; i + 3 < f.length; i += 2) {
      const n = Math.max(1, Math.ceil(Math.hypot(f[i + 2] - f[i], f[i + 3] - f[i + 1]) * T));   // (a metre at a time)
      for (let k = i ? 1 : 0; k <= n; k++) { const x = f[i] + (f[i + 2] - f[i]) * k / n, y = f[i + 1] + (f[i + 3] - f[i + 1]) * k / n; if (under(x, y)) { any = true; end(); } else if (k === 0 || k === n || !part.length || under(x + (f[i + 2] - f[i]) / n, y + (f[i + 3] - f[i + 1]) / n)) part.push(x, y); }
    }
    end(); return any ? out : [q];
  });
  d.r = keep;
}

/** The temple stands in unbroken forest (the sanctuary): open grass on the map round it, within `r` metres, is forest
 *  (the stream and the paths are left as they are; the lawn itself is cleared again by clearCompound). */
export function forestAround(d: PanjimData, t: TambdiSurla, r = 300) {
  const R = Math.ceil(r / T), cx = Math.floor(t.x / T), cy = Math.floor(t.z / T);
  for (let y = Math.max(0, cy - R); y <= Math.min(d.H - 1, cy + R); y++) {
    const row = d.rows[y]; let out = '';
    for (let x = 0; x < row.length; x++) out += row[x] === 'G' && Math.hypot(x - cx, y - cy) <= R ? 'F' : row[x];
    d.rows[y] = out;
  }
}

/** Is a point inside the compound (with a margin, metres)? */
export function inCompound(t: TambdiSurla, x: number, z: number, margin = 0): boolean {
  const p = t.compound; let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  if (inside || margin <= 0) return inside;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {   // near an edge
    const [ax, az] = p[j], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t2 = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    if (Math.hypot(x - ax - dx * t2, z - az - dz * t2) < margin) return true;
  }
  return false;
}

/** No forest on the lawn: tree instances inside the compound are folded away (call once the trees are built). */
export function clearCompound(t: TambdiSurla, trees: THREE.Object3D) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  trees.traverse(o => {
    const im = o as THREE.InstancedMesh; if (!im.isInstancedMesh) return;
    let hit = false;
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      if (Math.abs(p.x - t.x) < 70 && Math.abs(p.z - t.z) < 70 && inCompound(t, p.x, p.z, 3)) { im.setMatrixAt(i, zero); hit = true; }
    }
    if (hit) im.instanceMatrix.needsUpdate = true;
  });
}
