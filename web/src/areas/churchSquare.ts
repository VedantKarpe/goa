// Church Square, close up (behind ?detail=street, with Panjim's centre): the municipal garden (Jardim Garcia de Orta)
// in front of the church, and the promenade along its south side.
//  - the Ashoka pillar in the middle of the garden: a cement column (about 12 m) on a stepped plinth, the four lions
//    back to back on top (it carried a bust of Vasco da Gama until 1968). Where: the ring path round it in
//    OpenStreetMap (way 406013418); the plinth's footprint is in the map's buildings and is not drawn as a house
//    (world/buildings.ts, REPLACED)
//  - benches: the five on the promenade where OpenStreetMap has them (nodes 4081428415-19), and benches along the
//    garden's paths
//  - cast-iron lamp posts along the garden's paths and the promenade (paths: OpenStreetMap ways 406013421-34)
//  - the auto stand on the square's south side (OpenStreetMap node 6204178105): three autos waiting at the kerb
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, pts, type PanjimData, type Ground } from '../world/data';
import { autoParts, painted } from './streetDetail';

type LL = [number, number];
const PILLAR: LL = [15.499709, 73.828316];
const BENCHES: LL[] = [[15.4986858, 73.8287478], [15.4986833, 73.8286325], [15.4986936, 73.8284903], [15.4987194, 73.8283092], [15.4987337, 73.8281577]];   // (OpenStreetMap nodes 4081428415-19, as mapped: the first stands at the kerb)
const AUTO_STAND: LL = [15.49842, 73.82885];
/** The garden's paths (OpenStreetMap), lat/lon. */
const PATHS: LL[][] = [
  [[15.499721, 73.828249], [15.499738, 73.828082], [15.499743, 73.828039], [15.499751, 73.827958]],
  [[15.499704, 73.828384], [15.499673, 73.828585], [15.499654, 73.828713]],
  [[15.499362, 73.82827], [15.499194, 73.828258], [15.499128, 73.828251]],
  [[15.499673, 73.828585], [15.499946, 73.828626], [15.500059, 73.828542], [15.500074, 73.828392], [15.500079, 73.828352], [15.500086, 73.828204], [15.499986, 73.828061], [15.499894, 73.82805], [15.499839, 73.82809], [15.499738, 73.828082]],
  [[15.499673, 73.828585], [15.499283, 73.828544], [15.499173, 73.828435], [15.499194, 73.828258], [15.499222, 73.828057], [15.499333, 73.828006], [15.499743, 73.828039]],
  [[15.500074, 73.828392], [15.499763, 73.828357]],
  [[15.499645, 73.828307], [15.499466, 73.828284]],
  [[15.500079, 73.828352], [15.499776, 73.828313]],
];
/** The promenade's middle line (OpenStreetMap way 1155877338, the long pedestrian strip called Church Square). */
const PROMENADE: LL[] = [[15.498749, 73.827895], [15.498651, 73.828837]];

const CEMENT = 0xe4dac2, CEMENT_DK = 0xc9bea4, LION = 0xd9cdae, IRON = 0x243a2e, GLOBE = 0xf6f0d8, SEAT = 0x7a4a26, BENCH_IRON = 0x2a2a2c;

function world(d: PanjimData, [lat, lon]: LL): [number, number] {
  const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
  return [(lon - clon) * kx + d.W * T / 2, (clat - lat) * ky + d.H * T / 2];
}

export function buildChurchSquare(d: PanjimData, g: Ground): THREE.Group {
  const group = new THREE.Group(); group.name = 'church square';
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const place = (x: number, y: number, z: number, yaw: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), one);
  const add = (geo: THREE.BufferGeometry, hex: number, m: THREE.Matrix4) => parts.push(painted(geo, hex, m));
  const yawOf = (dx: number, dz: number) => Math.atan2(-dz, dx);   // (turns +x to point along dx, dz)
  // (nothing goes on a drawn street; the promenade's paving (a plaza, tools/plaza_tags.py) is never one, kerb or not)
  const segs: number[][] = [];
  for (const r of d.r) { const f = pts(r[0]), w = r[6] ?? r[1]; for (let i = 1; i < f.length; i++) segs.push([f[i - 1][0] * T, f[i - 1][1] * T, f[i][0] * T, f[i][1] * T, w / 2]); }
  const plazas = (d.plaza ?? []).map(f => pts(f).map(([x, y]) => [x * T, y * T]));
  const onPlaza = (x: number, z: number) => plazas.some(q => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; });
  const onRoad = (x: number, z: number) => !onPlaza(x, z) && segs.some(([x0, z0, x1, z1, h]) => { if (Math.min(x0, x1) - h - 2 > x || Math.max(x0, x1) + h + 2 < x || Math.min(z0, z1) - h - 2 > z || Math.max(z0, z1) + h + 2 < z) return false; const vx = x1 - x0, vz = z1 - z0, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - x0) * vx + (z - z0) * vz) / L2)); return Math.hypot(x - x0 - vx * t, z - z0 - vz * t) < h + 0.8; });

  // ---- the Ashoka pillar, squared to the garden's west path ----
  {
    const [x, z] = world(d, PILLAR), y = g.heightAt(x, z), w = PATHS[0].map(p => world(d, p));
    const m = place(x, y, z, yawOf(w[1][0] - w[0][0], w[1][1] - w[0][1]));
    let h = 0;
    for (const [s, t] of [[5.6, 0.35], [4.7, 0.35], [3.8, 0.35]] as const) { add(new THREE.BoxGeometry(s, t, s).translate(0, h + t / 2, 0), h ? CEMENT : CEMENT_DK, m); h += t; }
    add(new THREE.BoxGeometry(2.4, 2.2, 2.4).translate(0, h + 1.1, 0), CEMENT, m); h += 2.2;          // the pedestal
    add(new THREE.BoxGeometry(2.7, 0.25, 2.7).translate(0, h + 0.12, 0), CEMENT_DK, m); h += 0.25;    // its cornice
    add(new THREE.CylinderGeometry(0.5, 0.6, 7.2, 14).translate(0, h + 3.6, 0), CEMENT, m); h += 7.2;   // the shaft
    add(new THREE.CylinderGeometry(0.85, 0.55, 0.6, 14).translate(0, h + 0.3, 0), CEMENT_DK, m); h += 0.6;   // the bell
    add(new THREE.CylinderGeometry(0.8, 0.8, 0.35, 16).translate(0, h + 0.17, 0), CEMENT, m); h += 0.35;     // the abacus
    for (let k = 0; k < 4; k++) {   // the four lions, back to back, facing out
      const lm = m.clone().multiply(place(0, h, 0, k * Math.PI / 2));
      add(new THREE.BoxGeometry(0.5, 0.75, 0.42).translate(0.38, 0.38, 0), LION, lm);       // chest and forelegs
      add(new THREE.BoxGeometry(0.36, 0.4, 0.38).translate(0.6, 0.85, 0), LION, lm);        // the head and mane
      add(new THREE.BoxGeometry(0.14, 0.12, 0.22).translate(0.82, 0.78, 0), CEMENT_DK, lm); // the muzzle
    }
    add(new THREE.CylinderGeometry(0.12, 0.2, 0.5, 10).translate(0, h + 1.15, 0), LION, m);   // the wheel's hub on top
  }

  // a garden bench: a slatted wooden seat and back on iron ends; it faces -z in its own frame
  const bench = (x: number, z: number, yaw: number) => {
    if (onRoad(x, z)) return;
    const m = place(x, g.heightAt(x, z), z, yaw);
    add(new THREE.BoxGeometry(1.7, 0.06, 0.42).translate(0, 0.44, 0), SEAT, m);
    add(new THREE.BoxGeometry(1.7, 0.32, 0.05).translate(0, 0.72, 0.21), SEAT, m);
    for (const s of [-0.78, 0.78]) { add(new THREE.BoxGeometry(0.06, 0.44, 0.44).translate(s, 0.22, 0), BENCH_IRON, m); add(new THREE.BoxGeometry(0.06, 0.4, 0.05).translate(s, 0.66, 0.22), BENCH_IRON, m); }
  };
  // a cast-iron lamp post: a fluted post, a crosspiece, one white globe
  const lamp = (x: number, z: number) => {
    if (onRoad(x, z)) return;
    const m = place(x, g.heightAt(x, z), z, 0);
    add(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8).translate(0, 0.25, 0), IRON, m);
    add(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6).translate(0, 2.1, 0), IRON, m);
    add(new THREE.CylinderGeometry(0.14, 0.06, 0.2, 8).translate(0, 3.75, 0), IRON, m);
    add(new THREE.IcosahedronGeometry(0.24, 1).translate(0, 4.05, 0), GLOBE, m);
  };

  // ---- the promenade: its five benches where they are, facing the garden; lamps along it ----
  const pr = PROMENADE.map(p => world(d, p)), pdx = pr[1][0] - pr[0][0], pdz = pr[1][1] - pr[0][1], pL = Math.hypot(pdx, pdz), pux = pdx / pL, puz = pdz / pL;
  const north = (puz > 0 ? 1 : -1);   // (the side away from the church road: the garden lies to the north)
  for (const b of BENCHES) { const [x, z] = world(d, b); bench(x, z, yawOf(pux, puz) + (north > 0 ? 0 : Math.PI)); }
  for (let s = 8; s < pL - 4; s += 16) lamp(pr[0][0] + pux * s - puz * 2.4 * north, pr[0][1] + puz * s + pux * 2.4 * north);

  // ---- the garden's paths: lamps every 18 m or so, and a bench now and then beside the path ----
  let n = 0;
  for (const path of PATHS) {
    const p = path.map(q => world(d, q)); let acc = 9;
    for (let i = 1; i < p.length; i++) {
      const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dz); if (L < 1) continue;
      const ux = dx / L, uz = dz / L;
      for (let s = 0; s < L; s++) {
        if (++acc < 18) continue; acc = 0; n++;
        const x = p[i - 1][0] + ux * s, z = p[i - 1][1] + uz * s, side = n % 2 ? 1 : -1;
        lamp(x - uz * 2.4 * side, z + ux * 2.4 * side);   // (on the grass, clear of the path)
        if (n % 3 === 0) { const bx = x + uz * 2.5 * side, bz = z - ux * 2.5 * side; bench(bx + ux * 4, bz + uz * 4, yawOf(ux, uz) + (side > 0 ? Math.PI : 0)); }
      }
    }
  }

  // ---- the auto stand: three autos at the kerb of the nearest street, nose to tail ----
  {
    const [ax, az] = world(d, AUTO_STAND); let best: { x: number; z: number; ux: number; uz: number; half: number; dist: number } | null = null;
    for (const r of d.r) {
      const f = pts(r[0]); const w = r[6] ?? r[1];
      for (let i = 1; i < f.length; i++) {
        const x0 = f[i - 1][0] * T, z0 = f[i - 1][1] * T, x1 = f[i][0] * T, z1 = f[i][1] * T, vx = x1 - x0, vz = z1 - z0, L2 = vx * vx + vz * vz; if (L2 < 1) continue;
        const t = Math.max(0, Math.min(1, ((ax - x0) * vx + (az - z0) * vz) / L2)), x = x0 + vx * t, z = z0 + vz * t, dist = Math.hypot(ax - x, az - z);
        if (!best || dist < best.dist) { const L = Math.sqrt(L2); best = { x, z, ux: vx / L, uz: vz / L, half: w / 2, dist }; }
      }
    }
    if (best && best.dist < 25) {
      const nx = -best.uz, nz = best.ux, sd = (ax - best.x) * nx + (az - best.z) * nz >= 0 ? 1 : -1, off = best.half - 1.0;
      const AUTO = autoParts();
      for (let k = -1; k <= 1; k++) {
        const x = best.x + nx * off * sd + best.ux * k * 2.9, z = best.z + nz * off * sd + best.uz * k * 2.9, m = place(x, g.heightAt(x, z), z, yawOf(best.ux, best.uz));
        for (const [geo, hex] of AUTO) add(geo.clone(), hex, m);
      }
    }
  }

  const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  return group;
}
