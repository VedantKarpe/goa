// The player: a Goan boy in a mustard T-shirt, denim shorts and trainers, made in code. An invented person. Life size
// (1.70 m), facing +x, feet at y = 0; the game draws its people larger, so scale `obj`. Each limb is a chain of joints,
// so that he can walk, run, sit, and hold real handlebars.
import * as THREE from 'three';
import { DATA, PARTS } from './teen-head';
import { Loft, ball, hull, join, level, pipe, rod, tower, type Part, type V3 } from './scooters/kit';

const SKIN = 0xa86f49, SHIRT = 0xd9a021, TRIM = 0xf1ece0, DENIM = 0x34486a, DENIM_D = 0x25344e, SHOE = 0xe8e6e0, SOLE = 0xf7f6f2, SHOE_D = 0x2f5d7c;
const HIP = 0.905, THIGH = 0.42, SHIN = 0.405, SH_Y = 1.375, SH_Z = 0.168, UP = 0.27, FORE = 0.245, HEAD = 1.572, D = Math.PI / 180;

let bytes: Uint8Array | null = null;
/** A piece of the head: shaped beforehand (tools/teen_head), kept as differences between small whole numbers, with its own colours. */
function baked(name: string): THREE.BufferGeometry {
  const [at, n, t] = PARTS[name], u8 = bytes ??= Uint8Array.from(atob(DATA), c => c.charCodeAt(0)); let o = at;
  const row = (rows: number, len: number) => { const a = new Int32Array(rows * len), N = a.length; for (let r = 0; r < rows; r++) { let v = 0; for (let i = r * len; i < (r + 1) * len; i++) { const z = u8[o + i] | u8[o + N + i] << 8; v += z & 1 ? -(z + 1) / 2 : z / 2; a[i] = v; } } o += N * 2; return a; };
  const p = row(3, n), c = row(4, n), idx = Uint16Array.from(row(1, t * 3)), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), surf = new Float32Array(n * 2), k = new THREE.Color();
  for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) pos[i * 3 + a] = p[a * n + i] / 24000; k.setRGB(c[i] / 255, c[n + i] / 255, c[2 * n + i] / 255, THREE.SRGBColorSpace).toArray(col, i * 3); surf[i * 2] = c[3 * n + i] / 20; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); return g;
}
/** A hand hanging down, palm inwards; `curl` closes it round a bar. */
function hand(s: 1 | -1, curl: number): Part[] {
  const out: Part[] = [[new THREE.SphereGeometry(1, 14, 10).scale(0.036, 0.046, 0.0155).translate(0.002, -0.045, 0), SKIN, 0.62], [rod([0, 0.012, 0], [0, -0.03, 0], 0.0235, 0.026), SKIN, 0.62], [ball([0.0272, 0.0262, 0.0222], [0, 0.002, 0]), SKIN, 0.62]];
  const L = [0.066, 0.075, 0.07, 0.055]; for (let i = 0; i < 4; i++) { let x = 0.0255 - i * 0.0165, y = -0.079 + (i === 3 ? 0.008 : i === 0 ? 0.003 : 0), z = 0, a = 0.08 + curl * 0.35; const P: V3[] = [[x, y + 0.02, z]]; for (let k = 0; k < 4; k++) { P.push([x, y, z]); const l = L[i] / 3; y -= Math.cos(a) * l; z -= s * Math.sin(a) * l; a += 0.12 + curl * 0.95; } out.push([pipe(P, 0.0085 - i * 0.0004, 8, 12), SKIN, 0.62], [ball([0.0082, 0.0082, 0.0082], P[4]), SKIN, 0.62]); }
  out.push([pipe([[0.018, -0.018, 0], [0.04, -0.04, -s * 0.008], [0.046, -0.062, -s * (0.012 + curl * 0.012)], [0.043 - curl * 0.012, -0.08, -s * (0.014 + curl * 0.024)]], 0.0098, 8, 14), SKIN, 0.62], [ball([0.0095, 0.0095, 0.0095], [0.043 - curl * 0.012, -0.08, -s * (0.014 + curl * 0.024)]), SKIN, 0.62]); return out;
}
const cloth = (l: Loft, from: number, to: number) => new Loft((u, v) => { const p = l.at(u, v), k = Math.max(0, Math.min(1, (to - p[1]) / (to - from))), a = u * Math.PI * 2, w = 1 + k * (0.016 * Math.sin(a * 5 + p[1] * 26) + 0.01 * Math.sin(a * 9 - p[1] * 34 + 1)); return [p[0] * w, p[1] + k * k * 0.005 * Math.sin(a * 3 + 1), p[2] * w]; }, true);
const torso = (): Part[] => [
  [cloth(tower([[0.868, -0.137, 0.116, -0.006, 0.174, 2.4], [0.88, -0.139, 0.118, -0.006, 0.176, 2.4], [0.94, -0.131, 0.112, -0.005, 0.169, 2.3], [1.03, -0.117, 0.103, -0.005, 0.16, 2.4], [1.14, -0.112, 0.106, -0.004, 0.166, 2.4], [1.25, -0.118, 0.114, -0.004, 0.18, 2.4], [1.325, -0.113, 0.103, -0.004, 0.188, 2.3], [1.365, -0.099, 0.084, -0.006, 0.18, 2.1], [1.395, -0.085, 0.066, -0.009, 0.168, 2], [1.42, -0.076, 0.052, -0.012, 0.124, 2], [1.445, -0.068, 0.043, -0.013, 0.069, 2]]), 0.868, 1.16).mesh(56, 34, false), SHIRT, 0.85],
  [pipe([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k / 8 * Math.PI * 2; return [-0.014 + Math.cos(a) * 0.058, 1.446 - Math.cos(a) * 0.007, Math.sin(a) * 0.0685] as V3; }), 0.0062, 8, 40, true), 0xb98516, 0.85],
  // the shoulders, rounding the shirt into the sleeves whichever way the arms go
  ...[1, -1].map(s => [new THREE.SphereGeometry(1, 20, 14).scale(0.047, 0.043, 0.062).rotateX(s * 0.5).translate(-0.008, 1.3615, s * 0.15), SHIRT, 0.85] as Part),
  // two plain stripes across the chest
  ...[1.2, 1.226].map((y, i) => [tower([[y, -0.1175 - i * 0.0012, 0.1125 + i * 0.0018, -0.004, 0.1765 + i * 0.0025, 2.4], [y + 0.016, -0.1187 - i * 0.0012, 0.114 + i * 0.0018, -0.004, 0.1786 + i * 0.0025, 2.4]]).mesh(44, 2, false), i ? TRIM : DENIM, 0.85] as Part),
];
const pelvis = (): Part[] => [[tower([[HIP - 0.075, -0.11, 0.08, -0.01, 0.13], [HIP - 0.03, -0.126, 0.098, -0.008, 0.158, 2.4], [HIP + 0.04, -0.122, 0.102, -0.005, 0.158, 2.4], [HIP + 0.09, -0.112, 0.096, -0.005, 0.15, 2.4]]).mesh(36, 10), DENIM, 0.9]];
const thigh = (s: 1 | -1): Part[] => [[tower([[-0.435, -0.076, 0.082, 0, 0.082], [-0.428, -0.08, 0.086, 0, 0.086], [-0.3, -0.083, 0.088, 0, 0.0865], [-0.16, -0.092, 0.092, 0, 0.0855], [-0.05, -0.098, 0.088, -0.004, 0.08], [0.015, -0.07, 0.062, -0.004, 0.056]]).mesh(28, 18), DENIM, 0.9], [tower([[-0.437, -0.081, 0.087, 0, 0.0868], [-0.41, -0.0815, 0.0875, 0, 0.0872]]).mesh(28, 2, false), DENIM_D, 0.9], [pipe([[0, -0.42, s * 0.0885], [0, -0.2, s * 0.0885], [-0.004, -0.02, s * 0.083]], 0.0016, 5, 16), 0xb98a4a, 0.9],
  [tower([[-0.42, -0.0505, 0.0535, 0.0015, 0.0505], [-0.38, -0.056, 0.058, 0.001, 0.055], [-0.34, -0.06, 0.063, 0.001, 0.058]]).mesh(26, 6, false), SKIN, 0.62]];
const shin = (): Part[] => [[tower([[-0.375, -0.034, 0.031, 0, 0.0315], [-0.33, -0.04, 0.032, -0.002, 0.034], [-0.24, -0.06, 0.038, -0.008, 0.045], [-0.14, -0.071, 0.043, -0.01, 0.053], [-0.05, -0.056, 0.0515, 0, 0.0515], [0.0, -0.0505, 0.0535, 0.0015, 0.0505]]).mesh(26, 24, false), SKIN, 0.62], [ball([0.052, 0.052, 0.0503], [0.0015, 0, 0], 26, 16), SKIN, 0.62], [ball([0.02, 0.03, 0.03], [0.037, -0.012, 0], 16, 10), SKIN, 0.62], [tower([[-0.395, -0.042, 0.038, 0, 0.038], [-0.345, -0.0425, 0.0355, 0, 0.037], [-0.335, -0.0425, 0.0355, 0, 0.0365]]).mesh(22, 4, false), 0xf3f1ec, 0.95]];
const foot = (s: 1 | -1): Part[] => { const zz = s * 0.006; return [ // the ankle is the origin; the sole 0.08 below
  [hull([[-0.088, 0.0, -0.062, -0.03, 0.018], [-0.076, 0.03, -0.066, -0.03, 0.034], [-0.03, 0.038, -0.066, -0.032, 0.04], [0.03, 0.02, -0.066, -0.036, 0.042], [0.085, -0.012, -0.066, -0.043, 0.046], [0.135, -0.03, -0.065, -0.05, 0.044], [0.168, -0.038, -0.064, -0.054, 0.032], [0.18, -0.05, -0.062, -0.056, 0.014]]).mesh(26, 24).translate(0, 0, zz), SHOE, 0.7],
  [hull([[-0.096, -0.055, -0.08, -0.068, 0.022, 5, 5], [-0.08, -0.05, -0.08, -0.066, 0.04, 5, 5], [0.0, -0.054, -0.08, -0.068, 0.043, 5, 5], [0.09, -0.056, -0.08, -0.069, 0.05, 5, 5], [0.15, -0.056, -0.079, -0.068, 0.043, 5, 5], [0.186, -0.055, -0.076, -0.066, 0.018, 5, 5]]).mesh(26, 16).translate(0, 0, zz), SOLE, 0.8],
  [pipe([[-0.07, -0.015, zz + s * 0.039], [-0.02, -0.03, zz + s * 0.0435], [0.05, 0.0, zz + s * 0.036]], 0.005, 6), SHOE_D, 0.7], [pipe([[-0.06, -0.04, zz - s * 0.04], [0.0, -0.03, zz - s * 0.043], [0.05, 0.0, zz - s * 0.036]], 0.005, 6), SHOE_D, 0.7], ...[0, 1, 2, 3].map(i => [pipe([[0.028 + i * 0.02, 0.019 - i * 0.011, zz - 0.024], [0.032 + i * 0.02, 0.027 - i * 0.0115, zz], [0.028 + i * 0.02, 0.019 - i * 0.011, zz + 0.024]], 0.003, 5, 8), 0xffffff, 0.9] as Part)]; };
const upper = (): Part[] => [[tower([[-UP, -0.0345, 0.0345, 0, 0.0335], [-0.2, -0.04, 0.038, 0, 0.0365], [-0.1, -0.044, 0.043, 0, 0.0405], [-0.02, -0.043, 0.042, 0, 0.039]]).mesh(24, 14, false), SKIN, 0.62], [tower([[-0.172, -0.057, 0.056, 0, 0.053], [-0.165, -0.0585, 0.0575, 0, 0.0545], [-0.09, -0.0555, 0.0535, 0, 0.0485], [-0.03, -0.049, 0.0465, -0.001, 0.0425], [0.0, -0.037, 0.0345, -0.002, 0.031], [0.014, -0.024, 0.021, -0.003, 0.018]]).mesh(26, 18), SHIRT, 0.85], [tower([[-0.1735, -0.0585, 0.0575, 0, 0.0545], [-0.158, -0.0592, 0.0582, 0, 0.0552]]).mesh(26, 2, false), 0xb98516, 0.85]];
const fore = (): Part[] => [[tower([[-FORE - 0.01, -0.0265, 0.0265, 0, 0.0205], [-0.19, -0.0305, 0.0305, 0, 0.0255], [-0.09, -0.041, 0.04, 0, 0.0365], [-0.035, -0.0385, 0.038, 0, 0.0355], [0, -0.0345, 0.0345, 0, 0.0335]]).mesh(24, 16, false), SKIN, 0.62], [ball([0.0345, 0.0345, 0.0335], [0, 0, 0], 24, 14), SKIN, 0.62]];
const watch = (): Part[] => [[tower([[-0.222, -0.0315, 0.0315, 0, 0.026], [-0.202, -0.0325, 0.0325, 0, 0.0268]]).mesh(22, 2), 0x1b1c1e, 0.6], [new THREE.CylinderGeometry(0.0155, 0.0155, 0.008, 20).rotateX(Math.PI / 2).translate(0, -0.212, -0.029), 0x2a2c30, 0.3, 0.5]];
/** An open-faced helmet: shell, rim, peak, strap. */
const helmet = (): Part[] => [[new Loft((u, v) => { const az = (u - 0.5) * 360, a = Math.abs(az), lo = a < 50 ? 31 : a < 85 ? 31 - (a - 50) * 1.66 : -27.1 - (a - 85) * 0.05, el = lo + (89.9 - lo) * v, c = Math.cos(el * D); return [c * Math.cos(az * D) * (az > -90 && az < 90 ? 0.123 : 0.13) - 0.006, Math.sin(el * D) * 0.134 + 0.012, c * Math.sin(az * D) * 0.108]; }, true).mesh(72, 24, false), 0x1f2226, 0.18, 0.1],
  [pipe(Array.from({ length: 40 }, (_, i) => { const az = i * 9 - 180, a = Math.abs(az), lo = a < 50 ? 31 : a < 85 ? 31 - (a - 50) * 1.66 : -27.1 - (a - 85) * 0.05, c = Math.cos(lo * D); return [c * Math.cos(az * D) * (a < 90 ? 0.123 : 0.13) - 0.006, Math.sin(lo * D) * 0.134 + 0.012, c * Math.sin(az * D) * 0.108] as V3; }), 0.0052, 7, 120, true), 0x0c0d0e, 0.6],
  ...[1, -1].map(s => [pipe([[0.0, -0.045, s * 0.0985], [0.02, -0.085, s * 0.066], [0.03, -0.112, s * 0.025], [0.032, -0.116, 0]], 0.0052, 6, 18), 0x141516, 0.8] as Part), [new Loft((u, v) => { const az = (u - 0.5) * 92, r = 0.122 + v * 0.05, c = Math.cos(33 * D); return [c * Math.cos(az * D) * r - 0.006, Math.sin(33 * D) * 0.134 + 0.014 + v * 0.006 - 0.012 * (az / 46) ** 2, c * Math.sin(az * D) * (0.108 + v * 0.018)]; }, false).mesh(24, 4, false), 0x141618, 0.35], [ball([0.009, 0.009, 0.004], [-0.004, 0.02, 0.1085]), 0x8d9094, 0.3, 0.8], [ball([0.009, 0.009, 0.004], [-0.004, 0.02, -0.1085]), 0x8d9094, 0.3, 0.8]];

interface Limb { a: THREE.Group; b: THREE.Group; end: THREE.Group }
export class Teen {
  readonly obj = new THREE.Group(); readonly root = new THREE.Group(); readonly spine = new THREE.Group(); readonly head = new THREE.Group();
  readonly arms: [Limb, Limb]; readonly legs: [Limb, Limb]; private hair: THREE.Mesh; private shirt: THREE.Mesh; private shorts: THREE.Mesh; readonly hat: THREE.Mesh; private open: THREE.Mesh[] = []; private shut: THREE.Mesh[] = []; private shutEyes: THREE.Mesh;
  /** `fine`: how finely he is cut, 1 for a close-up; half that cannot be told apart at play. */
  constructor(mat: THREE.Material, fine = 1) {
    const was = level(fine);
    const M = (p: Part[] | string) => { const m = new THREE.Mesh(typeof p === 'string' ? baked(p) : join(p, 0xffffff), mat); m.castShadow = m.receiveShadow = true; return m; };
    this.obj.add(this.root); this.root.position.y = HIP; const pv = this.shorts = M(pelvis()); pv.position.y = -HIP; this.root.add(pv, this.spine); const t = this.shirt = M(torso()); t.position.y = -HIP; this.spine.add(t, this.head); this.head.position.set(0.012, HEAD - HIP, 0); this.head.scale.setScalar(1.05); this.head.add(M('bare'), this.hair = M('hair'), this.hat = M(helmet()), this.shutEyes = M('lids')); this.hat.visible = this.shutEyes.visible = this.shutEyes.castShadow = this.hair.castShadow = false;   // (the head under the hair throws the same shadow)
    const limb = (parent: THREE.Group, at: V3, a: Part[], b: Part[], c: Part[][], la: number, lb: number): Limb => { const A = new THREE.Group(), B = new THREE.Group(), C = new THREE.Group(); A.position.set(...at); B.position.y = -la; C.position.y = -lb; A.add(M(a), B); B.add(M(b), C); c.forEach((p, i) => { const m = M(p); C.add(m); if (c.length > 1) (i ? this.shut : this.open).push(m); }); parent.add(A); return { a: A, b: B, end: C }; };
    const arm = (s: 1 | -1) => limb(this.spine, [-0.006, SH_Y - HIP, s * SH_Z], upper(), s < 0 ? [...fore(), ...watch()] : fore(), [hand(s, 0.25), hand(s, 1)], UP, FORE), leg = (s: 1 | -1) => limb(this.root, [-0.008, 0, s * 0.082], thigh(s), shin(), [foot(s)], THIGH, SHIN);
    this.arms = [arm(1), arm(-1)]; this.legs = [leg(1), leg(-1)]; level(was); this.stand(0);
  }
  /** How far a held bar lies from the wrist: along the hand, and under it. */
  hold: [number, number] = [0.066, 0.0225];
  helmet(on: boolean) { this.hat.visible = on; this.hair.visible = !on; }
  /** Seen from his own eyes: only forearms, hands and legs are drawn (the upper arms are too near the eye). */
  own(on: boolean) { this.head.visible = !on; this.shirt.visible = this.shorts.visible = !on; for (const l of this.arms) l.a.children[0].visible = !on; }
  private grip(on: boolean) { this.open.forEach(m => m.visible = !on); this.shut.forEach(m => m.visible = on); }
  private rest() { this.root.position.set(0, HIP - 0.004, 0); this.root.rotation.set(0, 0, 0); this.spine.rotation.set(0, 0, 0); this.head.rotation.set(0, 0, 0); this.grip(false); for (const l of [...this.arms, ...this.legs]) { l.a.quaternion.identity(); l.b.quaternion.identity(); l.end.quaternion.identity(); } }
  /** Standing easy: his weight on the right leg, the left knee loose; breathing, looking about a little. */
  stand(t: number) {
    this.rest(); const b = Math.sin(t * 1.7), roll = 0.05; this.root.position.set(0, HIP - 0.006, 0.02); this.root.rotation.x = roll; this.spine.rotation.set(-roll * 1.55, 0.05, 0.012 + b * 0.006); this.head.rotation.set(roll * 0.75, 0.1 + Math.sin(t * 0.37) * 0.17 + Math.sin(t * 0.91) * 0.05, -0.015 - b * 0.004 + Math.sin(t * 0.53) * 0.02);
    const [R, L] = this.legs; R.a.rotation.set(-roll - 0.03, 0, -0.01); R.end.rotation.set(0.03, -0.12, 0.01); L.a.rotation.set(-roll + 0.055, 0, 0.17); L.b.rotation.z = -0.27; L.end.rotation.set(-0.05, 0.24, 0.1);
    this.arms.forEach((l, i) => { const s = i ? -1 : 1; l.a.rotation.set(-s * (0.1 + b * 0.006) + roll * 0.6, 0, i ? 0.07 : -0.05); l.b.rotation.z = i ? 0.3 : 0.24; l.end.rotation.y = s * 0.2; });
  }
  /** Blinks now and then; call it every frame with the time in seconds. */
  blink(t: number) { const q = (t * 0.29 + 0.4 * Math.sin(t * 0.21)) % 1; this.shutEyes.visible = q > 0 && q < 0.036; }
  /** One stride is 2 pi; `run` 0 (walking) to 1 (running). */
  stride(p: number, run: number) {
    this.rest(); const A = 0.44 + run * 0.34; this.root.position.y = HIP - 0.012 - run * 0.02 + Math.abs(Math.cos(p)) * (0.018 + run * 0.045); this.root.rotation.y = Math.sin(p) * (0.06 + run * 0.05); this.spine.rotation.set(0, -Math.sin(p) * (0.13 + run * 0.12), -0.03 - run * 0.15); this.head.rotation.set(0, Math.sin(p) * (0.07 + run * 0.06), 0.02 + run * 0.11);
    this.legs.forEach((l, i) => { const q = p + (i ? Math.PI : 0), sw = Math.sin(q), lift = Math.max(0, Math.cos(q)), th = sw * A + 0.06 + run * 0.12, kn = -(0.07 + lift * (0.95 + run * 0.85) + Math.max(0, -sw) * (0.12 + run * 0.3) + Math.max(0, sw) * 0.05); l.a.rotation.z = th; l.b.rotation.z = kn; l.end.rotation.z = -(th + kn) * 0.75 + Math.max(0, -sw) * -0.3 + Math.max(0, sw) * 0.16; });
    this.arms.forEach((l, i) => { const s = i ? -1 : 1, sw = Math.sin(p + (i ? 0 : Math.PI)); l.a.rotation.set(-s * (0.1 + run * 0.06), 0, sw * (0.42 + run * 0.42) - run * 0.08); l.b.rotation.z = 0.22 + run * 1.25 + Math.max(0, sw) * 0.25; });
  }
  /** Bends a limb so that its end reaches `to`, the joint pushed towards `pole` (both in the limb's parent's frame). */
  private reach(l: Limb, la: number, lb: number, to: THREE.Vector3, pole: THREE.Vector3) {
    const S = l.a.position, d = to.clone().sub(S), L = Math.min(la + lb - 1e-3, d.length()); d.normalize(); const c = (la * la + L * L - lb * lb) / (2 * la * L), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, la * c).addScaledVector(n, la * Math.sqrt(Math.max(0, 1 - c * c))), T = S.clone().addScaledVector(d, L);
    const face = (from: THREE.Vector3, t: THREE.Vector3) => { const y = from.clone().sub(t).normalize(), z = new THREE.Vector3(0, 0, 1), x = y.clone().cross(z).normalize(); z.crossVectors(x, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
    const qa = face(S, E), qb = face(E, T); l.a.quaternion.copy(qa); l.b.quaternion.copy(qa.clone().invert().multiply(qb)); return qb;
  }
  /** Sitting at `seat` with hands on the two `grips` and feet on the two `feet` (all in obj's frame): on a scooter, at a wheel, with a paddle. */
  sit(seat: V3, grips: [THREE.Vector3, THREE.Vector3] | null, feet: [THREE.Vector3, THREE.Vector3], back = -0.1, look = 0) {
    this.rest(); this.root.position.set(seat[0], seat[1] + 0.095, seat[2]); this.root.rotation.z = 0; this.spine.rotation.z = back; this.head.rotation.set(0, look, -back * 0.8); this.grip(!!grips); this.root.updateMatrix(); this.spine.updateMatrix(); const inv = this.root.matrix.clone().invert(), invS = this.root.matrix.clone().multiply(this.spine.matrix).invert();
    this.legs.forEach((l, i) => { const s = i ? -1 : 1, q = this.reach(l, THIGH, SHIN, feet[i].clone().applyMatrix4(inv), new THREE.Vector3(0.5, 1, s * 0.16)); l.end.quaternion.copy(q.invert()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -s * 0.12)); });
    this.arms.forEach((l, i) => { const s = i ? -1 : 1; if (!grips) { l.a.rotation.set(-s * 0.12, 0, 0.45); l.b.rotation.z = 0.9; return; } const F = new THREE.Vector3(0.9, -0.436, 0), P = new THREE.Vector3(-0.436, -0.9, 0), w = grips[i].clone().addScaledVector(F, -this.hold[0]).addScaledVector(P, -this.hold[1]), q = this.reach(l, UP, FORE, w.applyMatrix4(invS), new THREE.Vector3(-0.35, -1, s * 0.75)); // (F: along the hand; P: out of the palm)
      const y = F.negate(), z = P.multiplyScalar(-s), x = y.clone().cross(z), want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), have = new THREE.Quaternion().setFromEuler(this.spine.rotation).premultiply(new THREE.Quaternion().setFromEuler(this.root.rotation)).multiply(q); l.end.quaternion.copy(have.invert().multiply(want)); });
  }
}
