// Foliage made of real leaf sprays (the clear look): a clump of small leaf shapes facing every way over a dark heart, so a
// crown has a leafy edge against the sky and the ground, and each spray takes the sun its own way. Its shading follows
// the crown's round shape (light on top, dark below and inside), not each leaf's own tilt.
import * as THREE from 'three';

/** A clump of radius r at (x, y, z): `n` leaf sprays about `size` across; a share `bloom` of them in the flower's colour. */
export function leaves(r: number, x: number, y: number, z: number, hex: number, n: number, size: number, seed: number, sy = 0.9, bloom = 0, flower = 0xe0482a): THREE.BufferGeometry {
  let s = (Math.abs(Math.round(seed * 7919)) % 2147483646) + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; rnd(); rnd();
  const P: number[] = [], N: number[] = [], K: number[] = [], base = new THREE.Color(hex), fl = new THREE.Color(flower), c = new THREE.Color();
  const core = new THREE.IcosahedronGeometry(r * 0.8, 0).scale(1, sy, 1).toNonIndexed(), cp = core.attributes.position;
  for (let i = 0; i < cp.count; i++) { const nx = cp.getX(i), ny = cp.getY(i), nz = cp.getZ(i), L = Math.hypot(nx, ny, nz); P.push(x + nx, y + ny, z + nz); N.push(nx / L, ny / L, nz / L); c.copy(base).multiplyScalar(0.42 + 0.14 * ny / L); K.push(c.r, c.g, c.b); }
  for (let i = 0; i < n; i++) {
    // spread evenly over the ball, a little in and out
    const v = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + rnd() * 0.6, h = Math.sqrt(1 - v * v), nx = Math.cos(a) * h, ny = v, nz = Math.sin(a) * h; if (ny < -0.75) continue;
    const d = r * (0.84 + rnd() * 0.3), px = x + nx * d, py = y + ny * d * sy, pz = z + nz * d;
    // the spray lies half along the crown's surface, tipped at random
    let tx = rnd() - 0.5, ty = rnd() - 0.5, tz = rnd() - 0.5; const dt = tx * nx + ty * ny + tz * nz; tx -= nx * dt * 0.8; ty -= ny * dt * 0.8; tz -= nz * dt * 0.8; let L = Math.hypot(tx, ty, tz) || 1; tx /= L; ty /= L; tz /= L;
    let bx = ny * tz - nz * ty + (rnd() - 0.5) * 0.7, by = nz * tx - nx * tz + (rnd() - 0.5) * 0.7, bz = nx * ty - ny * tx + (rnd() - 0.5) * 0.7; L = Math.hypot(bx, by, bz) || 1; bx /= L; by /= L; bz /= L;
    const l = size * (0.75 + rnd() * 0.6), w = l * 0.62, sun = 0.62 + 0.42 * Math.max(0, ny * 0.6 + 0.4) + (rnd() - 0.5) * 0.36, isF = rnd() < bloom && ny > -0.2;
    c.copy(isF ? fl : base).multiplyScalar(isF ? 0.85 + rnd() * 0.3 : sun); if (!isF) { const y2 = (rnd() - 0.4) * 0.12; c.r *= 1 + y2; c.b *= 1 - y2; }
    // a leaf spray: a pointed diamond, two faces, seen from both sides
    const A = [px - tx * l, py - ty * l, pz - tz * l], B = [px + bx * w, py + by * w, pz + bz * w], D = [px + tx * l, py + ty * l, pz + tz * l], E = [px - bx * w, py - by * w, pz - bz * w];
    const jx = nx + (rnd() - 0.5) * 0.7, jy = ny + 0.25 + (rnd() - 0.5) * 0.7, jz = nz + (rnd() - 0.5) * 0.7, jl = Math.hypot(jx, jy, jz) || 1;
    // wound to face away from the crown's middle
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D[0] - A[0], wy = D[1] - A[1], wz = D[2] - A[2], out = (uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz > 0;
    for (const q of out ? [A, B, D, A, D, E] : [A, D, B, A, E, D]) { P.push(q[0], q[1], q[2]); N.push(jx / jl, jy / jl, jz / jl); K.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return g;
}
