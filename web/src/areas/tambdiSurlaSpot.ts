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

export interface TambdiSurla { x: number; z: number; compound: [number, number][] }

export function tambdiSurlaAt(d: PanjimData): TambdiSurla | null {
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), ky = 110540;
  const x = (TS_ORIGIN[1] - lon) * kx + d.W * T / 2, z = (lat - TS_ORIGIN[0]) * ky + d.H * T / 2;
  if (x < 0 || z < 0 || x > d.W * T || z > d.H * T) return null;
  return { x, z, compound: COMPOUND.map(([e, n]) => [x + e, z - n]) };   // (world z runs south)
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
