// The rider seen from outside: a MakeHuman (CC0) young man in clothes that have fallen in the riding pose (tools/people/rider.py), moved by
// the plain boy's own joints, so that he sits, holds the bars and leans on every scooter just as the plain one does. The helmet stays his.
import * as THREE from 'three';
import type { Teen } from '../entities/teen';
import { unzip } from './unzip';
import FILE from './models/rider-body.binz?url';
import PIC from './models/rider-body.webp?url';
import FOLDS from './models/rider-folds.webp?url';

const JOINTS = 15;
export class Body {
  private mesh: THREE.SkinnedMesh | null = null; private legs = 0; private all = 0; private own = false;
  constructor(private boy: Teen) {}
  get ready() { return !!this.mesh; }
  async load() {
    const L = new THREE.TextureLoader(), [b, map, folds] = await Promise.all([unzip(FILE), L.loadAsync(PIC), L.loadAsync(FOLDS)]); map.colorSpace = THREE.SRGBColorSpace; for (const t of [map, folds]) { t.flipY = false; t.anisotropy = 8; }
    const [n, m, legs] = new Uint32Array(b, 0, 3), B = new Float32Array(b, 12, JOINTS * 16); let at = 12 + JOINTS * 64; const take = <T>(A: new (b: ArrayBuffer, o: number, n: number) => T, k: number, size: number) => { const a = new A(b, at, n * k); at += n * k * size; return a; };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(take(Int16Array, 3, 2), v => v / 15000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(take(Int16Array, 3, 2), v => v / 32000), 3)); g.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, 2, 2), 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4, 1), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4, 1), 4, true)); at += at % 2; g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, at, m), 1)); this.legs = legs; this.all = m;
    // how rough each part of the picture is: skin, shirt, shorts, shoes, eyes
    const R = new Uint8Array(8 * 8 * 4).fill(255); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) R[(y * 8 + x) * 4 + 1] = 255 * (x > 3 ? (y < 3 ? 0.94 : 0.88) : y < 4 ? 0.6 : y < 7 ? 0.62 : x ? 0.9 : 0.12); const rough = new THREE.DataTexture(R, 8, 8); rough.needsUpdate = true;
    const t = this.boy, bones = [t.root, t.spine, t.head, ...t.arms.flatMap(l => [l.a, l.b, l.end]), ...t.legs.flatMap(l => [l.a, l.b, l.end])], sk = new THREE.Skeleton(bones as unknown as THREE.Bone[], bones.map((_, i) => new THREE.Matrix4().fromArray(B, i * 16).invert()));
    const o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ map, normalMap: folds, normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: rough, roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 })); o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
    t.obj.traverse(q => { const p = q as THREE.Mesh; if (p.isMesh && !(p as unknown as THREE.SkinnedMesh).isSkinnedMesh && p !== t.hat) p.layers.mask = 0; }); this.cap(t.hat); t.obj.add(o); o.bind(sk, new THREE.Matrix4()); this.mesh = o; this.show(this.own);
  }
  /** The helmet on a real head: a little further forward; lacquer, a rubber edge, a lining at the nape, and the strip that shines in a headlamp. */
  private cap(hat: THREE.Mesh) {
    hat.position.set(0.03, -0.012, 0); const on = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = true; hat.add(o); };
    // a patch of the shell itself: from az0 to az1 round it (180 is behind), el0 to el1 up it, `r` proud of it
    const patch = (az0: number, az1: number, el0: number, el1: number, r: number) => { const N = 28, M = 6, p: number[] = [], idx: number[] = [], D = Math.PI / 180; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = (az0 + (az1 - az0) * i / N) * D, e = (el0 + (el1 - el0) * j / M) * D, c = Math.cos(e); p.push(c * Math.cos(a) * (0.13 + r) - 0.006, Math.sin(e) * (0.134 + r) + 0.012, c * Math.sin(a) * (0.108 + r)); if (i < N && j < M) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const S = THREE.DoubleSide; on(patch(108, 252, -31, -25.5, 0.0035), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.95, side: S })); on(patch(96, 264, -25.5, -23.6, 0.0022), new THREE.MeshStandardMaterial({ color: 0x8b8e92, roughness: 0.35, metalness: 0.8, side: S }));
    on(patch(163, 197, -12, -7.5, 0.0008), new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: 0.4, emissive: 0x222222, side: S })); for (const s of [-1, 1]) on(patch(180 + s * 9 - 2.2, 180 + s * 9 + 2.2, 38, 56, 0.0012), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.9, side: S }));
  }
  /** From his own eyes only his legs are drawn. */
  show(own: boolean) { this.own = own; this.mesh?.geometry.setDrawRange(0, own ? this.legs : this.all); }
}
