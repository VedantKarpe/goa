// Which way the view faces as you arrive: the usual way, unless a tree or a house stands right in front of the camera
// (the screen was all leaves). Then the nearest direction from which you can be seen.
import * as THREE from 'three';
import type { Building } from '../world/buildings';
import type { CameraRig } from './cameraRig';

type Crown = [x: number, y: number, z: number, r: number, h: number];   // its middle, half-width and half-height
const REACH = 0.6, TOO_MUCH = 0.25;   // what stands nearer than this share of the way to you is "in front of the camera"; how much of the screen it may fill

/** The crowns of the trees within `far` metres of (x, z). Call before the trees' first drawing (world/cull.ts reorders them). */
function crowns(trees: THREE.Object3D, x: number, z: number, far: number): Crown[] {
  const out: Crown[] = [], v = new THREE.Vector3(); trees.updateMatrixWorld(true);
  const add = (o: THREE.Object3D) => {
    if (o.name === 'grass' || o.name === 'far trees') return;
    if (o instanceof THREE.InstancedMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox!, ht = b.max.y - b.min.y, a = o.instanceMatrix.array, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
      for (let i = 0; i < o.count; i++) {
        const k = i * 16, s = Math.hypot(a[k + 4], a[k + 5], a[k + 6]); if (ht * s < 4) continue;   // (bushes and pots are low)
        v.set(a[k + 12], a[k + 13], a[k + 14]).applyMatrix4(o.matrixWorld);
        if (Math.abs(v.x - x) < far && Math.abs(v.z - z) < far) out.push([v.x, v.y + (b.max.y - ht * 0.3) * s, v.z, w * s, ht * 0.32 * s]);
      }
    }
    o.children.forEach(add);
  };
  add(trees); return out;
}

/** The share of the screen filled by what is right in front of the camera, and whether you are hidden. */
function look(eye: THREE.Vector3, at: THREE.Vector3, fov: number, aspect: number, cs: Crown[], hs: Building[]): { near: number; hidden: boolean } {
  const f = at.clone().sub(eye), d = f.length(); f.divideScalar(d);
  const r = new THREE.Vector3(-f.z, 0, f.x).normalize(), u = r.clone().cross(f), th = Math.tan(THREE.MathUtils.degToRad(fov) / 2), v = new THREE.Vector3();
  /** Is anything met along v within `t1` metres? */
  const meets = (t1: number) => {
    for (const [x, y, z, w, h] of cs) {   // (an ellipsoid)
      const ox = (eye.x - x) / w, oy = (eye.y - y) / h, oz = (eye.z - z) / w, dx = v.x / w, dy = v.y / h, dz = v.z / w;
      const A = dx * dx + dy * dy + dz * dz, B = ox * dx + oy * dy + oz * dz, C = ox * ox + oy * oy + oz * oz - 1; if (C < 0) return true;
      const D = B * B - A * C; if (D > 0 && B < 0 && (-B - Math.sqrt(D)) / A < t1) return true;
    }
    for (const b of hs) {   // (walls, up to the roof)
      let inside = false;
      for (let i = 0, p = b.p, j = p.length - 1; i < p.length; j = i++) {
        const ax = p[j][0] - eye.x, az = p[j][1] - eye.z, ex = p[i][0] - p[j][0], ez = p[i][1] - p[j][1], q = v.x * ez - v.z * ex;
        if ((p[i][1] > eye.z) !== (p[j][1] > eye.z) && eye.x < (p[j][0] - p[i][0]) * (eye.z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
        if (Math.abs(q) < 1e-9) continue;
        const t = (ax * ez - az * ex) / q, s = (ax * v.z - az * v.x) / q; if (t > 0 && t < t1 && s >= 0 && s <= 1 && eye.y + v.y * t < b.top && eye.y + v.y * t > b.base) return true;
      }
      if (inside && eye.y < b.top) return true;
    }
    return false;
  };
  let n = 0; const X = 9, Y = 5;
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { v.copy(f).addScaledVector(r, ((i + 0.5) / X * 2 - 1) * th * aspect).addScaledVector(u, ((j + 0.5) / Y * 2 - 1) * th).normalize(); if (meets(d * REACH)) n++; }
  v.copy(f); return { near: n / (X * Y), hidden: meets(d - 1.5) };
}

export interface OpenView { at: THREE.Vector3; yaw: number; tilt: number }
/** Where to open the view: at the first of `spots`, in the rig's own direction where nothing is in the way, else turned to
 *  the nearest clear one. Walls hide you there whichever way it turns? Then the next spot, nearest first. */
export function openView(rig: CameraRig, spots: THREE.Vector3[], aspect: number, trees: THREE.Object3D, houses: Building[], ground: (x: number, z: number) => number): OpenView {
  const o = spots[0], far = rig.eyeAt(o, 0, aspect).distanceTo(o) + 20 + Math.max(...spots.map(s => s.distanceTo(o))), fov = rig.camera.fov;
  const cs = crowns(trees, o.x, o.z, far), hs = houses.filter(b => b.bb[0] < o.x + far && b.bb[2] > o.x - far && b.bb[1] < o.z + far && b.bb[3] > o.z - far);
  let first: OpenView | null = null; const t0 = performance.now();
  for (const at of spots) {
    const to = at.clone().setY(at.y + 2), from = (yaw: number, tilt: number) => { const e = rig.eyeAt(at, yaw, aspect, tilt); e.y = Math.max(e.y, ground(e.x, e.z) + 4); return look(e, to, fov, aspect, cs, hs); };
    let l = from(rig.yaw, rig.tilt), best = { at, yaw: rig.yaw, tilt: rig.tilt }, was = l, least = l.near + (l.hidden ? 0.3 : 0);
    for (const up of [0, 0.25]) {   // (from higher up only where no direction is clear at the usual height)
      if (was.near <= TOO_MUCH) break;
      for (let k = up ? 0 : 1; k <= 12; k++) for (const s of k % 12 ? [1, -1] : [1]) {   // (every 15 degrees, the smallest turn first)
        const yaw = rig.yaw + s * k * Math.PI / 12, tilt = rig.tilt + up; l = from(yaw, tilt);
        const c = l.near + (l.hidden ? 0.3 : 0) + k * 0.012 + up * 0.4; if (c < least) { least = c; was = l; best = { at, yaw, tilt }; }
      }
    }
    if (was.near <= TOO_MUCH && !was.hidden) return best;
    first ??= best; if (performance.now() - t0 > 500) break;   // (never a long wait)
  }
  return first!;
}
