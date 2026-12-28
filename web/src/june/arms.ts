// The rider's own forearms and hands, as he sees them: a MakeHuman (CC0) arm closed round the grip (tools/people/arms.py), bent at the
// wrist and twisted along the forearm as a real one is, instead of the plain ones he has when seen from further off.
import * as THREE from 'three';
import type { Teen } from '../entities/teen';
import { unzip } from './unzip';
import FILE from './models/rider-arm.binz?url';
import SKIN from './models/rider-skin.jpg?url';

const FORE = 0.245, TURN = 3;   // the forearm's length; in how many steps it twists
/** How far the bar lies from the wrist, along the hand and under it (as in tools/people/arms.py). */
export const HOLD: [number, number] = [0.082, 0.03];
const S = 2048, U0 = 1160 / S, UW = 416 / S, VH = 1808 / S;   // the part of the skin picture that was kept

function made(pos: number[], uv: number[] | null, idx: number[], s: 1 | -1): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1], h = THREE.MathUtils.smoothstep(-y, -0.03, 0.022), t = THREE.MathUtils.clamp((0.21 - y) / 0.17, 0, 1) * TURN, a = Math.min(TURN - 1, Math.floor(t)); si.set([a, a + 1, TURN + 1, 0], i * 4); sw.set([(1 - t + a) * (1 - h), (t - a) * (1 - h), h, 0], i * 4); if (s > 0) pos[i * 3 + 2] *= -1; }
  if (s > 0) for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
/** Normals shared by corners that lie in one place (the skin picture's seams must not show as edges). */
function smooth(g: THREE.BufferGeometry) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, at = new Map<string, number[]>(); for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(5) + p.getY(i).toFixed(5) + p.getZ(i).toFixed(5); (at.get(k) ?? at.set(k, []).get(k)!).push(i); }
  for (const L of at.values()) if (L.length > 1) { const v = new THREE.Vector3(), q = new THREE.Vector3(); for (const i of L) v.add(q.fromBufferAttribute(n, i)); v.normalize(); for (const i of L) n.setXYZ(i, v.x, v.y, v.z); }
}
/** A strap that lies on this very wrist, and the watch's face. */
function strap(pos: number[]): { p: number[]; i: number[] }[] {
  const N = 40, y = 0.034, P: [number, number][] = []; let cx = 0, cz = 0; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - y) < 0.011) { P.push([pos[i], pos[i + 2]]); cx += pos[i]; cz += pos[i + 2]; } cx /= P.length; cz /= P.length;
  const R = Array.from({ length: N }, (_, k) => { const a = k / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return Math.max(...P.map(([x, z]) => (x - cx) * c + (z - cz) * s)); }), p: number[] = [], idx: number[] = [], W = [[-0.0085, 0.0006], [-0.0085, 0.0022], [-0.0068, 0.003], [0.0068, 0.003], [0.0085, 0.0022], [0.0085, 0.0006]];
  // (R is how far the outline reaches in a direction; the strap's own points come from that and its change)
  for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, d = (R[(k + 1) % N] - R[(k + N - 1) % N]) / (4 * Math.PI / N), c = Math.cos(a), s = Math.sin(a); for (const [h, o] of W) p.push(cx + (R[k] + o) * c - d * s, y + h, cz + (R[k] + o) * s + d * c); }
  for (let k = 0; k < N; k++) for (let j = 0; j + 1 < W.length; j++) { const a = k * W.length + j, b = (k + 1) % N * W.length + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const zb = cz - R[Math.round(N * 0.75)] - 0.0015, disc = (r: number[][]) => { const q: number[] = [], t: number[] = [], M = 36; r.forEach(([rad, h]) => { for (let k = 0; k < M; k++) { const a = k / M * Math.PI * 2; q.push(cx + Math.cos(a) * rad, y + Math.sin(a) * rad, zb - h); } }); for (let j = 0; j + 1 < r.length; j++) for (let k = 0; k < M; k++) { const a = j * M + k, b = j * M + (k + 1) % M; t.push(a, a + M, b, b, a + M, b + M); } return { p: q, i: t }; };
  return [{ p, i: idx }, disc([[0.0165, 0], [0.0172, 0.0015], [0.0172, 0.0055], [0.0158, 0.0072], [0.0142, 0.0068]]), disc([[0.0143, 0.0066], [0.0001, 0.0066]])];
}

export class Arms {
  /** The rest of him has real hands too (rider.ts). */ real = false;
  private sets: { mesh: THREE.SkinnedMesh[]; turn: THREE.Object3D[]; end: THREE.Object3D; plain: THREE.Object3D[] }[] = []; private near = false;
  constructor(private boy: Teen) {}
  async load() {
    const [b, map] = await Promise.all([unzip(FILE), new THREE.TextureLoader().loadAsync(SKIN)]); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
    const [n, m] = new Uint32Array(b, 0, 2), I = new Int16Array(b, 8, n * 3), at = 8 + n * 6 + (n % 2 ? 2 : 0), T = new Uint16Array(b, at, n * 2), J = new Uint16Array(b, at + n * 4, m); const pos = Array.from(I, q => q / 30000), uv = Array.from(T, (q, i) => i % 2 ? q / 65535 / VH : (q / 65535 - U0) / UW);
    const skin = new THREE.MeshStandardMaterial({ map, roughness: 0.56, metalness: 0, bumpMap: map, bumpScale: 0.6, side: THREE.DoubleSide }), rubber = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.62 }), steel = new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.28, metalness: 0.9 }), face = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.08 }); rubber.side = steel.side = face.side = THREE.DoubleSide;
    this.boy.arms.forEach((l, i) => {
      const s = i ? -1 : 1, plain = [...l.b.children.filter(c => (c as THREE.Mesh).isMesh), ...l.end.children], turn = Array.from({ length: TURN + 1 }, () => new THREE.Object3D()); l.b.add(...turn); const up = new THREE.Matrix4().makeTranslation(0, -FORE, 0), sk = new THREE.Skeleton([...turn, l.end] as unknown as THREE.Bone[], [...turn.map(() => up.clone()), new THREE.Matrix4()]);
      const put = (g: THREE.BufferGeometry, m: THREE.Material) => { smooth(g); const o = new THREE.SkinnedMesh(g, m); o.bind(sk, new THREE.Matrix4()); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = true; o.visible = false; l.b.add(o); return o; };
      const mesh = [put(made([...pos], uv, [...J], s), skin)]; if (s < 0) strap(pos).forEach((q, k) => mesh.push(put(made(q.p, null, q.i, s), [rubber, steel, face][k]))); this.sets.push({ mesh, turn, end: l.end, plain });
    }); this.show(this.near, true);
  }
  /** Seen from his own eyes, or from outside. */
  show(own: boolean, now = false) { if (own === this.near && !now) return; this.near = own; if (!this.sets.length) return; this.boy.hold = own || this.real ? HOLD : [0.066, 0.0225]; for (const q of this.sets) { for (const o of q.mesh) o.visible = own; for (const o of q.plain) if (own) { o.userData.was = o.visible; o.visible = false; } else o.visible = o.userData.was ?? o.visible; } }
  /** After he has been posed: the forearm takes up the hand's turn little by little from the elbow. */
  pose() { if (!this.near) return; for (const q of this.sets) { for (const o of q.plain) o.visible = false; const e = q.end.quaternion, k = Math.hypot(e.y, e.w) || 1, a = 2 * Math.atan2(e.y / k, e.w / k), w = Math.atan2(Math.sin(a), Math.cos(a)); q.turn.forEach((t, i) => t.rotation.y = w * i / TURN); } }
}
