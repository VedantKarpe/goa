// Birds by day: brahminy kites wheeling high up, crows flapping from roof to roof, egrets crossing in a line. They roost at dark and in rain.
import * as THREE from 'three';
import { hash } from './land';

const N = 34;
export class Birds {
  private mesh: THREE.InstancedMesh; private flap: THREE.InstancedBufferAttribute; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private t = 0;
  constructor(scene: THREE.Scene) {
    // a body along x, and two wings of two joints each
    const P: number[] = [], tri = (...a: number[][]) => a.forEach(v => P.push(...v)), B = [[0.28, 0, 0], [0.08, 0.05, 0], [0.08, 0, 0.05], [0.08, -0.05, 0], [0.08, 0, -0.05], [-0.2, 0, 0]]; for (let i = 0; i < 4; i++) { const a = B[1 + i], b = B[1 + (i + 1) % 4]; tri(B[0], a, b); tri(B[5], b, a); } tri([-0.15, 0, 0], [-0.4, 0, 0.09], [-0.4, 0, -0.09]);
    for (const s of [1, -1]) { const a = [0.13, 0.02, s * 0.03], b = [-0.1, 0.02, s * 0.03], c = [0.15, 0.02, s * 0.3], d = [-0.1, 0.02, s * 0.3], e = [0.0, 0.02, s * 0.66], f = [-0.12, 0.02, s * 0.5]; tri(a, b, c); tri(b, d, c); tri(c, d, e); tri(d, f, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); this.flap = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); g.setAttribute('flap', this.flap);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float flap;').replace('#include <begin_vertex>', 'vec3 transformed = position; { float w = abs(position.z), k = smoothstep(0.03, 0.66, w); transformed.y += flap * w * 0.75 + flap * k * k * 0.12; transformed.z *= 1.0 - abs(flap) * 0.22; }'); };
    this.mesh = new THREE.InstancedMesh(g, mat, N); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const c = new THREE.Color(); for (let i = 0; i < N; i++) this.mesh.setColorAt(i, i < 6 ? c.setRGB(0.2, 0.085, 0.035) : i < 22 ? c.setRGB(0.02, 0.02, 0.024) : c.setRGB(0.8, 0.8, 0.77)); this.mesh.name = 'birds'; scene.add(this.mesh);
  }
  /** x, z: where you are on the map; ox, oz: the scene's middle; `out`: how many are about, 0 to 1. */
  update(dt: number, x: number, z: number, ox: number, oz: number, ground: (x: number, z: number) => number, out: number) {
    this.t += dt; const t = this.t; this.mesh.visible = out > 0.05; if (!this.mesh.visible) return; const S = 260, gx = Math.round(x / S), gz = Math.round(z / S);
    for (let i = 0; i < N; i++) { const cx = (gx + (i % 3) - 1) * S, cz = (gz + ((i / 3 | 0) % 3) - 1) * S, a = hash(cx, cz, i), b = hash(cz, cx, i + 50); let X: number, Z: number, y: number, h: number, roll = 0, size: number, f: number;
      if (i < 6) { const r = 28 + a * 46, w = 7.5 / r, u = t * w + b * 6.28; X = cx + a * 120 - 60 + Math.cos(u) * r; Z = cz + b * 120 - 60 + Math.sin(u) * r; y = 42 + a * 40 + Math.sin(t * 0.13 + b * 9) * 6; h = u + Math.PI / 2; roll = 0.38; size = 1.5; const g = (t * 0.11 + b) % 1; f = g < 0.12 ? Math.sin(t * 11) * 0.5 : 0.17; }
      else if (i < 22) { const T = 11 + a * 9, k = Math.floor(t / T + b), u = (t / T + b) % 1, at = (n: number): [number, number] => [cx + (hash(i, n, 3) - 0.5) * 170, cz + (hash(n, i, 4) - 0.5) * 170], [x0, z0] = at(k), [x1, z1] = at(k + 1), e = u * u * (3 - 2 * u); X = x0 + (x1 - x0) * e; Z = z0 + (z1 - z0) * e; y = 9 + Math.sin(u * Math.PI) * 9 + a * 6; h = Math.atan2(z1 - z0, x1 - x0); size = 0.72; f = Math.sin(t * (13 + a * 3) + i) * 0.85; }
      else { const L = 900, j = i - 22, u = (t * 9 + 300) % L - L / 2, q = 0.6; X = gx * S + u * Math.cos(q) - (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 1.6 * Math.sin(q) - Math.ceil(j / 2) * 1.9 * Math.cos(q); Z = gz * S + u * Math.sin(q) + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 1.6 * Math.cos(q) - Math.ceil(j / 2) * 1.9 * Math.sin(q); y = 30 + Math.sin(t * 0.4 + j) * 0.5; h = q; size = 1.05; f = Math.sin(t * 7.5 + j * 0.9) * 0.7; }
      const g = ground(X, Z); this.p.set(X - ox, Math.max(0, g) + y, Z - oz); this.e.set(roll, -h, 0); this.q.setFromEuler(this.e); this.s.setScalar(i / N < out ? size : 0.0001); this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(i, this.m); this.flap.array[i] = f; }
    this.mesh.instanceMatrix.needsUpdate = true; this.flap.needsUpdate = true;
  }
}
