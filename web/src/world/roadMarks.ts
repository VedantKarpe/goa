// The lane arrows painted on the main streets a little before a junction (the clear look). The map has the streets, their
// kinds and which way they run; the arrows themselves are not in it, so they stand where the Indian road code puts them:
// in the left lane, 9 m before the stop, on main streets only.
import * as THREE from 'three';
import { T, type Ground, type PanjimData } from './data';

export function laneArrows(d: PanjimData, g: Ground): THREE.Mesh {
  const ends = new Map<string, number>(), key = (x: number, y: number) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
  for (const [f] of d.r) for (let i = 0; i < f.length; i += 2) { const k = key(f[i], f[i + 1]); ends.set(k, (ends.get(k) ?? 0) + (i === 0 || i === f.length - 2 ? 1 : 2)); }
  const P: number[] = [], I: number[] = [];
  const tri = (pts: [number, number][], x: number, z: number, ux: number, uz: number) => { const n = P.length / 3; for (const [a, b] of pts) { const X = x + ux * a - uz * b, Z = z + uz * a + ux * b; P.push(X, g.groundAt(X, Z) + 0.235, Z); } for (let i = 1; i + 1 < pts.length; i++) I.push(n, n + i, n + i + 1); };
  for (const r of d.r) {
    const [f, w, flags, cls] = r, n = f.length; if (cls > 6 || flags & 3 || n < 4) continue; const W = (r as unknown as number[])[6] ?? w; if (W < 6) continue;
    for (const end of flags & 4 ? [1] : [0, 1]) {
      const at = (i: number): [number, number] => { const k = end ? n - 2 - i * 2 : i * 2; return [f[k] * T, f[k + 1] * T]; };
      if ((ends.get(key(at(0)[0] / T, at(0)[1] / T)) ?? 0) < 3) continue;   // the street only runs on here
      let left = 13; for (let i = 0; i + 1 < n / 2; i++) {
        const [ax, az] = at(i), [bx, bz] = at(i + 1), L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue; if (left > L - 3) { left -= L; if (left < 0) break; continue; }
        const ux = (ax - bx) / L, uz = (az - bz) / L, off = flags & 4 ? 0 : -W / 4, x = ax - ux * left - uz * off, z = az - uz * left + ux * off;   // towards the junction, on the left
        tri([[-2, -0.09], [0.5, -0.09], [0.5, 0.09], [-2, 0.09]], x, z, ux, uz); tri([[0.4, -0.42], [2, 0], [0.4, 0.42]], x, z, ux, uz); break;
      }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xcfccc4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  m.renderOrder = 4; m.receiveShadow = true; m.name = 'lane arrows'; return m;
}
