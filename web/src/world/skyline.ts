// What the houses round you hide. In a street the rows on both sides cover nearly everything beyond them, yet the trees
// and street things of half the town were drawn behind their walls: half the triangles of the scooter ride lay over
// 300 m off (25 Dec 2026). For each direction the height the near houses reach is noted, seen from the camera; a tree
// farther off that stays below it on its whole width is left out. Told low on purpose, so nothing in sight ever goes.
import type * as THREE from 'three';
import type { Building } from './buildings';

const BINS = 512, NEAR = 100, PAST = 130, C = 60, TAU = Math.PI * 2;   // (houses up to 100 m off hide what is 130 m off or more)
const cells = new Map<number, Building[]>(), rise = new Float32Array(BINS), cam = { x: 1e9, y: 0, z: 0, on: false };
const key = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;

/** The plain houses, as they are drawn (not the outlines of landmarks: those have no true height). */
export function skylineHouses(list: Building[]) {
  cells.clear();
  for (const b of list) { if (b.thin || b.wall === undefined) continue; const k = key(Math.floor((b.bb[0] + b.bb[2]) / 2 / C), Math.floor((b.bb[1] + b.bb[3]) / 2 / C)); let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(b); }
}

export const skylineOn = () => cam.on;
/** Seen from here. */
export function skylineFrom(p: THREE.Vector3, on: boolean) {
  cam.on = on && cells.size > 0; if (!cam.on) return;
  cam.x = p.x; cam.y = p.y; cam.z = p.z; rise.fill(-1e9);
  const n = Math.ceil(NEAR / C), ci = Math.floor(p.x / C), cj = Math.floor(p.z / C);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) for (const b of cells.get(key(i, j)) ?? []) {
    if (p.x > b.bb[0] - 0.5 && p.x < b.bb[2] + 0.5 && p.z > b.bb[1] - 0.5 && p.z < b.bb[3] + 0.5) continue;   // (up against it, or in it)
    // the directions it covers: from its first corner, turned to the farthest corner either way (it is seen from outside: under half a turn)
    const a0 = Math.atan2(b.p[0][1] - p.z, b.p[0][0] - p.x); let lo = 0, hi = 0, far = 0;
    for (const [x, z] of b.p) { let a = Math.atan2(z - p.z, x - p.x) - a0; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; if (a < lo) lo = a; if (a > hi) hi = a; far = Math.max(far, Math.hypot(x - p.x, z - p.z)); }
    if (far > PAST - 5 || hi - lo > Math.PI * 0.9) continue;
    const up = (b.top - 0.8 - p.y) / far, s = Math.ceil((a0 + lo) / TAU * BINS), e = Math.floor((a0 + hi) / TAU * BINS);   // (whole steps of direction only)
    for (let q = s; q < e; q++) { const w = ((q % BINS) + BINS) % BINS; if (up > rise[w]) rise[w] = up; }
  }
}

/** Is a ball at (x, y, z), r across the half, all behind the near houses? */
export function skylineHides(x: number, y: number, z: number, r: number): boolean {
  if (!cam.on) return false;
  const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz); if (d - r < PAST) return false;
  const over = y + r - cam.y, up = over / (over > 0 ? d - r : d + r), a = Math.atan2(dz, dx), w = Math.asin(r / d), s = Math.floor((a - w) / TAU * BINS), e = Math.floor((a + w) / TAU * BINS);
  for (let q = s; q <= e; q++) if (rise[((q % BINS) + BINS) % BINS] < up) return false;
  return true;
}
