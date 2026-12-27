// The house and shop fronts of 18th June Road, each on its real outline and storeys (OpenStreetMap/Overture): real depth
// in every window, balcony, ledge, shop and shutter. What the map does not say (colours, which window where) is ours.
import * as THREE from 'three';
import { rng, SIGNS } from './tex';
import { Kit, hex, mul, O, type C3, type Mat, type V3 } from './kit';
import { fronts, onLine, type Front } from '../entities/rideFlag';

const WALLS = [0xf0dfae, 0xe9c46a, 0xc4d8d4, 0xf2e8d2, 0xe8b48c, 0xa9c6d8, 0xf0ead8, 0xdd8f5c, 0xc9d8b4, 0xe8d3a0], CLOTHS = [0xb23a34, 0xe8e2d4, 0x2f5f96, 0xe0a33a, 0x3f7d5a, 0x8a3f7a, 0x5b6470, 0xd77f5a];
const WHITE: C3 = [0.8, 0.78, 0.74], IRON: C3 = [0.05, 0.05, 0.055];

export class Wall {
  constructor(readonly k: Kit, readonly f: Front, readonly shift: number) {}
  at(u: number, y: number, o: number): V3 { const f = this.f; return [f.ax - O[0] + f.rx * u + f.nx * o, y, f.az - O[1] + f.rz * u + f.nz * o]; }
  /** Flat, facing the road; `hi`, `lo`: how bright its head and foot are. */
  flat(m: Mat, u0: number, y0: number, u1: number, y1: number, o: number, c: C3, hi = 1, lo = 1, uv?: number[]) { const s = this.shift; this.k.b(m).quad(this.at(u0, y0, o), this.at(u1, y0, o), this.at(u1, y1, o), this.at(u0, y1, o), c, uv ?? [u0 + s, y0 + s, u1 + s, y0 + s, u1 + s, y1 + s, u0 + s, y1 + s], [lo, lo, hi, hi]); }
  block(m: Mat, u0: number, y0: number, u1: number, y1: number, o0: number, o1: number, c: C3) {
    const b = this.k.b(m), a = this.at.bind(this); this.flat(m, u0, y0, u1, y1, o1, c);
    b.quad(a(u0, y1, o1), a(u1, y1, o1), a(u1, y1, o0), a(u0, y1, o0), c); b.quad(a(u0, y0, o0), a(u1, y0, o0), a(u1, y0, o1), a(u0, y0, o1), c);
    b.quad(a(u0, y0, o0), a(u0, y0, o1), a(u0, y1, o1), a(u0, y1, o0), c); b.quad(a(u1, y0, o1), a(u1, y0, o0), a(u1, y1, o0), a(u1, y1, o1), c);
  }
  /** A patch of wall with a hole in it, the hole's four sides `deep` metres in. */
  hole(m: Mat, U0: number, Y0: number, U1: number, Y1: number, u0: number, y0: number, u1: number, y1: number, deep: number, c: C3, inside = c) {
    const F = (a: number, b: number, d: number, e: number, hi = 1) => { if (d - a > 0.005 && e - b > 0.005) this.flat(m, a, b, d, e, 0, c, hi); };
    F(U0, Y0, u0, Y1, 0.84); F(u1, Y0, U1, Y1, 0.84); F(u0, Y0, u1, y0); F(u0, y1, u1, Y1, 0.8);
    const b = this.k.b(m), a = this.at.bind(this), D = -deep; b.quad(a(u0, y0, 0), a(u0, y0, D), a(u0, y1, D), a(u0, y1, 0), inside); b.quad(a(u1, y0, D), a(u1, y0, 0), a(u1, y1, 0), a(u1, y1, D), inside); b.quad(a(u0, y1, D), a(u1, y1, D), a(u1, y1, 0), a(u0, y1, 0), inside); b.quad(a(u0, y0, 0), a(u1, y0, 0), a(u1, y0, D), a(u0, y0, D), inside);
  }
  tube(m: Mat, pts: [number, number, number][], r: number, c: C3, sides = 6) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...this.at(...p))), false, 'centripetal'), Math.max(1, pts.length * 3 - 3), r, sides); this.k.b(m).geo(g, c); }
}

function windowIn(w: Wall, u0: number, y0: number, u1: number, y1: number, d: number, frame: C3, r: () => number, grille: boolean) {
  const W = u1 - u0, n = W > 1.4 ? 3 : 2, t = 0.055, curtain = r(); w.flat('glass', u0, y0, u1, y1, -d + 0.012, r() < 0.5 ? [0.018, 0.024, 0.028] : [0.035, 0.04, 0.042]);
  if (curtain > 0.45) { const c = mul(hex(CLOTHS[Math.floor(r() * 8)]), 0.35), k = Math.floor(r() * n), a = u0 + W * k / n; w.flat('glass', a, y0, a + W / n, y1, -d + 0.02, c, 0.7, 1); }
  for (const [a, b, c, e] of [[u0, y0, u1, y0 + t], [u0, y1 - t, u1, y1], [u0, y0, u0 + t, y1], [u1 - t, y0, u1, y1]]) w.block('wood', a, b, c, e, -d, -d + 0.07, frame);
  for (let k = 1; k < n; k++) { const x = u0 + W * k / n; w.block('wood', x - t / 2, y0, x + t / 2, y1, -d, -d + 0.06, frame); } if (y1 - y0 > 1.5) w.block('wood', u0, y1 - 0.45, u1, y1 - 0.4, -d, -d + 0.06, frame);
  if (grille) { const c: C3 = r() < 0.5 ? [0.5, 0.49, 0.46] : IRON; for (let x = u0 + 0.12; x < u1 - 0.05; x += 0.125) w.block('wood', x, y0 - 0.02, x + 0.012, y1, 0.02, 0.034, c); for (let q = 0; q < 4; q++) { const y = y0 + (y1 - y0) * (q + 0.5) / 4; w.block('wood', u0 - 0.02, y, u1 + 0.02, y + 0.016, 0.016, 0.036, c); } }
}
export function louvred(w: Wall, u0: number, y0: number, u1: number, y1: number, d: number, c: C3) { w.flat('wood', u0, y0, u1, y1, -d, mul(c, 0.5)); const t = 0.06, m = (u0 + u1) / 2; for (const [a, b] of [[u0, m - 0.006], [m + 0.006, u1]]) { w.block('wood', a, y0, a + t, y1, -d, -d + 0.05, c); w.block('wood', b - t, y0, b, y1, -d, -d + 0.05, c); for (const y of [y0, (y0 + y1) / 2, y1 - t]) w.block('wood', a, y, b, y + t, -d, -d + 0.05, c);
    const B = w.k.b('wood'); for (let y = y0 + 0.09; y < y1 - 0.1; y += 0.065) B.quad(w.at(a + t, y, -d + 0.045), w.at(b - t, y, -d + 0.045), w.at(b - t, y + 0.055, -d + 0.008), w.at(a + t, y + 0.055, -d + 0.008), c); } }
function shutter(w: Wall, u0: number, y0: number, u1: number, y1: number, d: number, c: C3) { const B = w.k.b('metal'), n = Math.max(1, Math.round((y1 - y0) / 0.085)), h = (y1 - y0) / n; for (let k = 0; k < n; k++) { const y = y0 + k * h; B.quad(w.at(u0, y, -d + 0.028), w.at(u1, y, -d + 0.028), w.at(u1, y + h * 0.5, -d + 0.012), w.at(u0, y + h * 0.5, -d + 0.012), c); B.quad(w.at(u0, y + h * 0.5, -d + 0.012), w.at(u1, y + h * 0.5, -d + 0.012), w.at(u1, y + h, -d + 0.028), w.at(u0, y + h, -d + 0.028), c); } w.block('metal', u0, y0, u1, y0 + 0.07, -d, -d + 0.06, mul(c, 0.8)); }

const Z = 0.17;   // the pavement's height
function shop(w: Wall, a: number, b: number, H: number, kind: number, col: C3, r: () => number) {
  const u0 = a + 0.24, u1 = b - 0.24, y0 = Z + 0.16, y1 = 2.72, open = r() > 0.17, D = open ? 1.9 : 0.16, W = u1 - u0; w.hole('trim', a, 0, b, H, u0, y0, u1, y1, D, col, open ? [0.62, 0.56, 0.47] : col);
  w.block('conc', a + 0.1, 0, b - 0.1, y0, 0, 0.42, [0.62, 0.58, 0.54]); w.block('conc', a + 0.2, 0, b - 0.2, Z + 0.08, 0.42, 0.7, [0.55, 0.52, 0.48]);
  if (!open) shutter(w, u0, y0, u1, y1, 0.14, [[0.32, 0.36, 0.38], [0.12, 0.25, 0.4], [0.42, 0.4, 0.36]][Math.floor(r() * 3)] as C3);
  else {
    const inn = [0, 1, 2, 3, 4, 2, 6, 5, 7, 6, 5, 7, 3, 6, 2, 3][kind], ux = (inn % 4) / 4, vy = 1 - (inn >> 2) / 2 - 0.5, cut = Math.min(1, W / 3.6) * 0.25; w.flat('shop', u0, y0, u1, y1, -D + 0.01, [1, 1, 1], 1, 1, [ux, vy, ux + cut, vy, ux + cut, vy + 0.5, ux, vy + 0.5]);
    for (const s of [0, 1]) { const x = s ? u1 : u0, B = w.k.b('shop'), q = [ux + 0.02, vy, ux + 0.13, vy, ux + 0.13, vy + 0.5, ux + 0.02, vy + 0.5]; if (s) B.quad(w.at(x - 0.02, y0, -D), w.at(x - 0.02, y0, -0.5), w.at(x - 0.02, y1, -0.5), w.at(x - 0.02, y1, -D), [0.8, 0.8, 0.8], q); else B.quad(w.at(x + 0.02, y0, -0.5), w.at(x + 0.02, y0, -D), w.at(x + 0.02, y1, -D), w.at(x + 0.02, y1, -0.5), [0.8, 0.8, 0.8], q); }
    shopLamps.push(w.at((u0 + u1) / 2, 2.3, 0.55)); w.block('lamp', u0 + W * 0.25, y1 - 0.09, u1 - W * 0.25, y1 - 0.05, -0.95, -0.91, [1, 1, 1]); w.block('wood', u0, y1 - 0.26, u1, y1, -0.14, -0.02, [0.24, 0.25, 0.26]);
    if (r() < 0.7) { const c0 = u0 + W * (r() < 0.5 ? 0.02 : 0.42), c1 = c0 + W * 0.55; w.block('wood', c0, y0, c1, y0 + 0.92, -0.85, -0.3, [0.2, 0.11, 0.05]); w.block('glass', c0 + 0.02, y0 + 0.2, c1 - 0.02, y0 + 0.86, -0.3, -0.285, [0.12, 0.1, 0.07]); w.block('wood', c0 - 0.03, y0 + 0.92, c1 + 0.03, y0 + 0.96, -0.9, -0.26, [0.42, 0.38, 0.32]); }
    // what stands and hangs out in front
    if ([0, 10, 8].includes(kind)) for (let k = 0; k < Math.floor(W / 0.55); k++) { const x = u0 + 0.12 + k * 0.55, h = 0.32 + r() * 0.25, c = hex([0xc9a368, 0xa9753d, 0x8a5a2e, 0xb84a2a, 0xd7b25a, 0x5a7a34][Math.floor(r() * 6)]); w.block('cloth', x, y0, x + 0.46, y0 + h, 0.02, 0.4, hex([0x9a7a4a, 0x2f6fa8, 0xb03028, 0xcfc6b0][Math.floor(r() * 4)])); const g = new THREE.SphereGeometry(0.21, 10, 6).scale(1, 0.45, 0.85), p = w.at(x + 0.23, y0 + h, 0.21); w.k.b('cloth').geo(g, c, new THREE.Matrix4().makeTranslation(...p)); }
    if ([4, 6, 7].includes(kind)) for (let k = 0; k < Math.floor(W / 0.3); k++) { if (r() < 0.25) continue; const x = u0 + 0.1 + k * 0.3, L = 0.9 + r() * 0.5, c = hex(CLOTHS[Math.floor(r() * 8)]); for (let q = 0; q < 3; q++) w.k.b('cloth').quad(w.at(x + q * 0.08, y1 - L, 0.1 + (q % 2) * 0.05), w.at(x + q * 0.08 + 0.08, y1 - L, 0.1 + ((q + 1) % 2) * 0.05), w.at(x + q * 0.08 + 0.08, y1 - 0.02, 0.1 + ((q + 1) % 2) * 0.03), w.at(x + q * 0.08, y1 - 0.02, 0.1 + (q % 2) * 0.03), c); }
    if ([2, 5, 11, 13].includes(kind)) for (let k = 0; k < 3; k++) if (r() < 0.7) { const x = r() < 0.5 ? u0 + k * 0.34 : u1 - 0.3 - k * 0.34; for (let q = 0; q < 1 + r() * 3; q++) w.block('cloth', x, y0 + q * 0.27, x + 0.3 + r() * 0.03, y0 + q * 0.27 + 0.26, 0.03 + r() * 0.03, 0.34, [0.42, 0.28, 0.15]); }
  }
  const cx = kind % 2, cy = kind >> 1, sy1 = Math.min(H - 0.12, 3.62), sy0 = 2.86, v1 = 1 - cy / 8, v0 = v1 - 1 / 8, sw = Math.min(W, 4.6) / 2, mid = (a + b) / 2, uv = [cx / 2, v0, cx / 2 + 0.5, v0, cx / 2 + 0.5, v1, cx / 2, v1]; w.block('metal', mid - sw - 0.03, sy0 - 0.03, mid + sw + 0.03, sy1 + 0.03, 0, 0.17, [0.3, 0.3, 0.3]); w.flat('sign', mid - sw, sy0, mid + sw, sy1, 0.175, [1, 1, 1], 1, 1, uv);
  if (r() < 0.45) { // a cloth awning, let down over the pavement, its edge scalloped
    const c1 = hex([0x2d6a4a, 0xa8302a, 0x2b5a92, 0xc9822a][Math.floor(r() * 4)]), n = Math.round(W / 0.26), B = w.k.b('cloth'); for (let k = 0; k < n; k++) { const x0 = u0 + W * k / n, x1 = u0 + W * (k + 1) / n, c = k % 2 ? WHITE : c1, sag = (x: number) => 0.05 * Math.sin((x - u0) / W * Math.PI); B.quad(w.at(x0, 2.28 - sag(x0), 1.45), w.at(x1, 2.28 - sag(x1), 1.45), w.at(x1, 2.83, 0.05), w.at(x0, 2.83, 0.05), c); B.quad(w.at(x0, 2.1 - sag(x0), 1.46), w.at(x1, 2.1 - sag(x1), 1.46), w.at(x1, 2.28 - sag(x1), 1.45), w.at(x0, 2.28 - sag(x0), 1.45), mul(c, 0.9)); } for (const x of [u0 + 0.05, u1 - 0.05]) w.tube('metal', [[x, 2.27, 1.44], [x, 2.15, 0.02]], 0.014, [0.3, 0.3, 0.3]); }
  if (r() < 0.45) { const x = b - 0.1, k2 = (kind * 7 + 3) % 16, cx2 = (k2 % 2) / 2, v3 = 1 - (k2 >> 1) / 8, B = w.k.b('sign'), Y0 = 2.98, Y1 = Math.min(H + 1.9, 5.3), o0 = 0.24, o1 = 0.72, L2 = cx2 + 0.03, R2 = cx2 + 0.47, t = v3 - 0.004, d = v3 - 0.121; w.block('metal', x - 0.05, Y0 - 0.02, x + 0.05, Y1 + 0.02, o0 - 0.02, o1 + 0.02, [0.25, 0.25, 0.25]);   // a tall board side on to the road, its words running up it
    B.quad(w.at(x + 0.055, Y0, o1), w.at(x + 0.055, Y0, o0), w.at(x + 0.055, Y1, o0), w.at(x + 0.055, Y1, o1), [1, 1, 1], [L2, t, L2, d, R2, d, R2, t]); B.quad(w.at(x - 0.055, Y0, o0), w.at(x - 0.055, Y0, o1), w.at(x - 0.055, Y1, o1), w.at(x - 0.055, Y1, o0), [1, 1, 1], [L2, t, L2, d, R2, d, R2, t]); for (const y of [Y0 + 0.25, Y1 - 0.25]) w.block('metal', x - 0.02, y, x + 0.02, y + 0.04, 0, o0, [0.2, 0.2, 0.2]); }
}
function balcony(w: Wall, a: number, b: number, y: number, H: number, col: C3, trim: C3, r: () => number) {
  const u0 = a + 0.15, u1 = b - 0.15, D = 1.15, W = u1 - u0; w.hole('wall', a, y, b, y + H, u0 + W * 0.12, y + 0.05, u0 + W * 0.62, y + 2.2, 0.16, col); windowIn(w, u0 + W * 0.12, y + 0.05, u0 + W * 0.62, y + 2.2, 0.16, hex(0x5a3a22), r, false);
  w.block('trim', u0, y - 0.14, u1, y + 0.02, 0, D, trim); w.block('trim', u0 - 0.04, y - 0.04, u1 + 0.04, y + 0.03, D - 0.1, D + 0.05, trim);
  if (r() < 0.5) { w.block('wall', u0, y, u1, y + 0.82, D - 0.11, D, col); w.block('trim', u0 - 0.03, y + 0.82, u1 + 0.03, y + 0.9, D - 0.15, D + 0.04, trim); for (const s of [u0, u1 - 0.1]) w.block('wall', s, y, s + 0.1, y + 0.82, 0, D - 0.1, col); }
  else { for (let x = u0 + 0.05; x < u1; x += 0.115) w.block('metal', x, y, x + 0.016, y + 0.92, D - 0.06, D - 0.044, IRON); w.block('metal', u0, y + 0.92, u1, y + 0.965, D - 0.075, D - 0.03, IRON); w.block('metal', u0, y + 0.1, u1, y + 0.125, D - 0.065, D - 0.04, IRON); for (const s of [u0, u1 - 0.02]) { for (let q = 0.1; q < D - 0.1; q += 0.12) w.block('metal', s, y, s + 0.016, y + 0.92, q, q + 0.016, IRON); w.block('metal', s, y + 0.92, s + 0.03, y + 0.965, 0, D - 0.04, IRON); } }
  if (r() < 0.62) { w.tube('metal', [[u0 + 0.1, y + 1.95, D - 0.2], [(u0 + u1) / 2, y + 1.9, D - 0.2], [u1 - 0.1, y + 1.95, D - 0.2]], 0.004, [0.4, 0.4, 0.4], 4); let x = u0 + 0.2; while (x < u1 - 0.5) { const ww = 0.28 + r() * 0.42, L = 0.45 + r() * 0.65, c = hex(CLOTHS[Math.floor(r() * 8)]); if (r() < 0.75) w.k.b('cloth').quad(w.at(x, y + 1.92 - L, D - 0.17), w.at(x + ww, y + 1.92 - L + 0.03, D - 0.24), w.at(x + ww, y + 1.92, D - 0.2), w.at(x, y + 1.92, D - 0.2), c); x += ww + 0.08; } }
  if (r() < 0.6) for (let k = 0; k < 4; k++) { const x = u0 + 0.25 + r() * (W - 0.5), p = w.at(x, y + 0.02, D - 0.32), g = new THREE.CylinderGeometry(0.12, 0.085, 0.2, 10); w.k.b('trim').geo(g, [0.5, 0.21, 0.12], new THREE.Matrix4().makeTranslation(p[0], p[1] + 0.1, p[2])); plants.push([p[0], p[1] + 0.2, p[2], 0.2 + r() * 0.18]); }
}
/** Just inside each open shop's mouth. */
export const shopLamps: V3[] = [];
/** Where pots and planters want leaves: x, y, z, size. */
export const plants: [number, number, number, number][] = [];
function cooler(w: Wall, u: number, y: number) { const c: C3 = [0.68, 0.67, 0.63]; w.block('plastic', u, y, u + 0.82, y + 0.56, 0.1, 0.4, c); const p = w.at(u + 0.3, y + 0.28, 0.405), g = new THREE.CircleGeometry(0.21, 20), m = new THREE.Matrix4().lookAt(new THREE.Vector3(w.f.nx, 0, w.f.nz), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(...p); w.k.b('plastic').geo(g, [0.06, 0.06, 0.065], m); for (const s of [0.1, 0.68]) w.block('metal', u + s, y - 0.05, u + s + 0.04, y, 0, 0.42, [0.2, 0.2, 0.2]); w.tube('plastic', [[u + 0.75, y + 0.1, 0.2], [u + 0.95, y - 0.2, 0.05], [u + 0.95, y - 1.6, 0.04]], 0.018, [0.55, 0.53, 0.48]); }

let sign = 0;
function modern(w: Wall, n: number, r: () => number, col: C3, trim: C3) {
  const L = w.f.L, G = 3.85, H = 3.15, bays = Math.max(1, Math.round(L / 3.9)), bw = L / bays, top = G + (n - 1) * H, plan = Array.from({ length: bays }, () => r()), far = w.f.gap > 13;
  for (let k = 0; k < bays; k++) { const a = k * bw, b = a + bw; sign = (sign + 5) % 16; if (far) { w.hole('wall', a, 0, b, G, a + 0.6, 1.1, b - 0.6, 2.5, 0.16, col); windowIn(w, a + 0.6, 1.1, b - 0.6, 2.5, 0.16, WHITE, r, true); } else shop(w, a, b, G, sign, mul(col, 0.92), r);
    for (let f = 1; f < n; f++) { const y = G + (f - 1) * H; if (plan[k] < 0.42) balcony(w, a, b, y, H, col, trim, r); else { const ww = plan[k] < 0.75 ? 1.75 : 1.25, m = (a + b) / 2 + (plan[k] > 0.88 ? 0.4 : 0), y0 = y + 0.95, y1 = y + 2.3; w.hole('wall', a, y, b, y + H, m - ww / 2, y0, m + ww / 2, y1, 0.17, col); windowIn(w, m - ww / 2, y0, m + ww / 2, y1, 0.17, r() < 0.6 ? WHITE : [0.2, 0.12, 0.07], r, r() < 0.7); w.block('trim', m - ww / 2 - 0.2, y1 + 0.1, m + ww / 2 + 0.2, y1 + 0.18, 0, 0.55, trim); w.block('trim', m - ww / 2 - 0.06, y0 - 0.08, m + ww / 2 + 0.06, y0, 0, 0.1, trim); if (r() < 0.4) cooler(w, r() < 0.5 && bw > 3.4 ? a + 0.12 : m - 0.41, r() < 0.5 && bw > 3.4 ? y + 1.2 : y + 0.24); } }
    if (k) w.block('wall', a - 0.13, G, a + 0.13, top, 0, 0.09, mul(trim, 0.95)); }
  w.block('trim', -0.02, G - 0.1, L + 0.02, G + 0.03, 0, 0.72, trim); for (let f = 2; f < n; f++) w.block('trim', 0, G + (f - 1) * H - 0.07, L, G + (f - 1) * H + 0.05, 0, 0.07, trim);
  w.flat('wall', 0, top, L, top + 0.95, 0, col, 1, 0.8); w.block('trim', -0.05, top - 0.06, L + 0.05, top + 0.08, 0, 0.45, trim); w.block('trim', -0.04, top + 0.95, L + 0.04, top + 1.06, -0.2, 0.07, trim);
  for (const u of [0.16, L - 0.22]) if (r() < 0.8) w.tube('plastic', [[u, top + 0.2, 0.1], [u, G + 0.4, 0.1], [u, 0.3, 0.1]], 0.045, r() < 0.5 ? [0.42, 0.4, 0.36] : [0.2, 0.13, 0.09], 8);
  if (r() < 0.75) { const u = 1 + r() * (L - 2), p = w.at(u, top + 1.8, -2.4), g = new THREE.CylinderGeometry(0.62, 0.66, 1.5, 18), d = new THREE.CylinderGeometry(0.22, 0.6, 0.22, 18); w.k.b('plastic').geo(g, [0.03, 0.03, 0.032], new THREE.Matrix4().makeTranslation(...p)); w.k.b('plastic').geo(d, [0.03, 0.03, 0.032], new THREE.Matrix4().makeTranslation(p[0], p[1] + 0.86, p[2])); }
  for (let q = 0; q < 2; q++) if (r() < 0.7) { const y = G - 0.25 - q * 0.07; w.tube('plastic', Array.from({ length: Math.ceil(L / 2) + 1 }, (_, i) => [i * L / Math.ceil(L / 2), y - (i % 2) * (0.05 + r() * 0.07), 0.08] as [number, number, number]), 0.011, [0.02, 0.02, 0.02], 4); }
  return top + 1.0;
}
/** A public office or a bank's block: a wide window in every bay of every floor, white fins up the wall between them, a plain parapet. */
function office(w: Wall, n: number, r: () => number, col: C3) {
  const L = w.f.L, G = 3.85, H = 3.15, bays = Math.max(1, Math.round(L / 3.4)), bw = L / bays, top = G + (n - 1) * H;
  for (let k = 0; k < bays; k++) for (let f = 0; f < n; f++) { const a = k * bw, b = a + bw, y = f ? G + (f - 1) * H : 0, h = f ? H : G, y0 = y + (f ? 0.95 : 1), y1 = y + (f ? 2.45 : 2.8); if (bw < 2.2) { w.flat('wall', a, y, b, y + h, 0, col); continue; } w.hole('wall', a, y, b, y + h, a + 0.5, y0, b - 0.5, y1, 0.22, col); windowIn(w, a + 0.5, y0, b - 0.5, y1, 0.22, WHITE, r, false); w.block('trim', a + 0.4, y1 + 0.02, b - 0.4, y1 + 0.12, 0, 0.5, WHITE); w.block('trim', a + 0.42, y0 - 0.09, b - 0.42, y0, 0, 0.09, WHITE); }
  for (let k = 0; k <= bays; k++) { const u = Math.min(L - 0.09, Math.max(0.09, k * bw)); w.block('trim', u - 0.09, 0.4, u + 0.09, top + 0.3, 0, 0.42, WHITE); }
  for (let f = 1; f < n; f++) w.block('trim', 0, G + (f - 1) * H - 0.12, L, G + (f - 1) * H + 0.06, 0, 0.12, WHITE);
  w.flat('wall', 0, top, L, top + 0.95, 0, col, 1, 0.9); w.block('trim', -0.05, top + 0.93, L + 0.05, top + 1.06, -0.2, 0.09, WHITE); w.block('wall', 0, 0, L, 0.6, 0, 0.03, mul(col, 0.5));
  return top + 1.0;
}
function old(w: Wall, n: number, r: () => number, col: C3, trim: C3, roofed = true) {
  const L = w.f.L, G = 3.7, H = 3.4, bays = Math.max(1, Math.round(L / 3.3)), bw = L / bays, top = G + (n - 1) * H, sh = hex([0x3f5f4a, 0x6a3d22, 0x35556e, 0x7a2f26][Math.floor(r() * 4)]);
  for (let k = 0; k < bays; k++) { const a = k * bw, b = a + bw, m = (a + b) / 2; sign = (sign + 5) % 16; if (w.f.gap < 12 && (n > 1 || r() < 0.7)) shop(w, a, b, G, sign, col, r); else tall(a, b, 0, G, m);
    for (let f = 1; f < n; f++) tall(a, b, G + (f - 1) * H, H, m); }
  function tall(a: number, b: number, y: number, h: number, m: number) { const y0 = y + (y ? 0.12 : 0.9), y1 = y + 2.55, x0 = m - 0.58, x1 = m + 0.58; w.hole('wall', a, y, b, y + h, x0, y0, x1, y1, 0.2, col); if (r() < 0.62) louvred(w, x0, y0, x1, y1, 0.14, sh); else windowIn(w, x0, y0, x1, y1, 0.17, sh, r, false); for (const [p, q, s, t] of [[x0 - 0.15, y0, x0, y1], [x1, y0, x1 + 0.15, y1], [x0 - 0.15, y1, x1 + 0.15, y1 + 0.16]]) w.block('trim', p, q, s, t, 0, 0.055, WHITE); w.block('trim', x0 - 0.24, y1 + 0.16, x1 + 0.24, y1 + 0.24, 0, 0.17, WHITE);
    if (y) { w.block('trim', x0 - 0.28, y - 0.02, x1 + 0.28, y + 0.08, 0, 0.48, WHITE); for (let x = x0 - 0.24; x < x1 + 0.26; x += 0.1) w.block('metal', x, y + 0.08, x + 0.014, y + 0.95, 0.43, 0.444, IRON); w.block('metal', x0 - 0.27, y + 0.95, x1 + 0.27, y + 0.99, 0.41, 0.46, IRON); for (const x of [x0 - 0.27, x1 + 0.25]) w.block('metal', x, y + 0.95, x + 0.02, y + 0.99, 0, 0.45, IRON); } else w.block('trim', x0 - 0.18, y0 - 0.1, x1 + 0.18, y0, 0, 0.13, WHITE); }
  if (n > 1) w.block('trim', 0, G - 0.14, L, G - 0.02, 0, 0.13, WHITE); w.block('trim', 0, top - 0.24, L, top - 0.08, 0, 0.16, WHITE); w.block('trim', 0, top - 0.08, L, top, 0, 0.26, WHITE); for (const u of [0, L - 0.32]) w.block('trim', u, 0, u + 0.32, top - 0.24, 0, 0.045, WHITE);
  if (!roofed) return top - 0.1;   // (its roof is made over the whole outline)
  // the tiled roof: out over the wall, up to its ridge and down behind
  const B = w.k.b('tile'), D = 4.6, rise = 2.5, C: C3 = [1, 1, 1], e = 0.75, y = top - 0.1, sl = Math.hypot(D + e, rise + 0.35), a = w.at.bind(w), q = [0, sl, L + 1, sl, L + 1, 0, 0, 0].map(v => v); B.quad(a(-0.5, y - 0.25, e), a(L + 0.5, y - 0.25, e), a(L + 0.5, y + rise, -D), a(-0.5, y + rise, -D), C, [0, 0, L + 1, 0, L + 1, sl, 0, sl]); B.quad(a(L + 0.5, y - 0.25, -2 * D - e), a(-0.5, y - 0.25, -2 * D - e), a(-0.5, y + rise, -D), a(L + 0.5, y + rise, -D), C, [0, 0, L + 1, 0, L + 1, sl, 0, sl]); void q;
  w.block('wood', -0.5, y - 0.36, L + 0.5, y - 0.24, e - 0.05, e - 0.02, [0.12, 0.07, 0.04]); for (const u of [0, L]) { const W = w.k.b('wall'); const p = [a(u, y - 0.1, 0), a(u, y + rise - 0.12, -D), a(u, y - 0.1, -2 * D)]; W.quad(u ? p[0] : p[2], u ? p[2] : p[0], p[1], p[1], col); }
  w.k.b('tile').geo(new THREE.CylinderGeometry(0.13, 0.13, L + 1, 8, 1, false, 0, Math.PI * 2).rotateZ(Math.PI / 2).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(w.f.rx, 0, w.f.rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(w.f.nx, 0, w.f.nz)).setPosition(...a(L / 2, y + rise, -D))), [0.8, 0.8, 0.8]);
  return top - 0.1;
}

/** One building: its street fronts in full, its other walls plainer. `far`: only a backdrop. */
/** A house anywhere in the taluka (src/taluka): its street fronts, seed, colour and kind come from the map's bake instead of this one road. */
export interface Own { F: Front[]; seed: number; old: boolean; col: C3; /** a public office, not flats */ office?: boolean }
export function house(k: Kit, p: [number, number][], storeys: number, far = false, own?: Own): number {
  const seed = own ? own.seed : Math.round(p[0][0] * 7 + p[0][1] * 13), r = rng(seed); r(); if (own) sign = seed % 16; const s = own ? 0 : onLine(p[0][0], p[0][1]).s, col = own ? own.col : mul(hex(WALLS[(Math.round(s / 13) + (onLine(p[0][0], p[0][1]).z > p[0][1] ? 4 : 0) + (far ? seed : 0)) % WALLS.length]), 0.95), trim: C3 = r() < 0.6 ? [0.72, 0.69, 0.63] : mul(col, 1.12), oldie = own ? own.old : storeys <= 2, F = own ? own.F : far ? [] : fronts(p);
  let top = oldie ? 3.7 + (storeys - 1) * 3.4 - 0.1 : 3.85 + (storeys - 1) * 3.15 + 1;
  for (const f of F) { const w = new Wall(k, f, r() * 7); top = oldie ? old(w, storeys, r, col, trim, !own) : own?.office ? office(w, storeys, r, col) : modern(w, storeys, r, col, trim); }
  let a2 = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
  const q = a2 < 0 ? [...p].reverse() : p;
  for (let i = 0; i < q.length; i++) { const A = q[i], B = q[(i + 1) % q.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.2) continue; if (F.some(f => Math.hypot(f.ax - B[0], f.az - B[1]) < 0.05 && Math.abs(f.L - L) < 0.05)) continue;
    const f: Front = { ax: B[0], az: B[1], rx: (A[0] - B[0]) / L, rz: (A[1] - B[1]) / L, nx: (B[1] - A[1]) / L, nz: -(B[0] - A[0]) / L, L, gap: 99, s: 0 }, w = new Wall(k, f, r() * 9), n = Math.floor(L / 3.4), g = far ? 3.4 : oldie ? 3.7 : 3.85, h = oldie ? 3.4 : 3.15; if (!n) { w.flat('wall', 0, 0, L, top, 0, col); continue; }
    if (!far) for (let j = 1; j < n; j++) if (r() < 0.4) { const u = j * L / n; w.tube('plastic', [[u, top - 0.3, 0.09], [u, top / 2, 0.09], [u, 0.2, 0.09]], 0.05, r() < 0.5 ? [0.36, 0.33, 0.28] : [0.16, 0.1, 0.07], 8); } else if (r() < 0.3 && L > 6) cooler(w, j * L / n - 0.4, 3.9 + Math.floor(r() * Math.max(1, storeys - 1)) * 3.15 + 0.6);
    if (!far && L > 5) { // a side wall as it is lived with: a darker foot, floor bands, a repaired patch or two, cables, bills pasted low down
      const dk = mul(col, 0.5), fl = oldie ? 3.4 : 3.15; w.block('wall', 0, 0, L, 0.85 + r() * 0.3, 0, 0.022, dk); for (let y = g; y < top - 1.2; y += fl) w.block('trim', 0, y - 0.09, L, y + 0.05, 0, 0.06, mul(trim, 0.92)); w.block('trim', 0, top - 0.12, L, top, 0, 0.12, trim);
      for (let q = 0; q < L / 6; q++) { const y = 1.2 + r() * (top - 3.5), W2 = Math.min(0.5 + r() * 0.9, L / n / 2 - 0.75), u = Math.floor(r() * n) * L / n + 0.02; if (W2 < 0.3) continue; const H2 = 0.4 + r() * 1.1; w.flat('conc', u, y, u + W2, y + H2, 0.006, mul([0.72, 0.69, 0.64], 0.8 + r() * 0.3)); }
      const N = Math.ceil(L / 2.2); for (let q = 0; q < 3; q++) { const y = g - 0.3 - q * 0.09; w.tube('plastic', Array.from({ length: N + 1 }, (_, i) => [i * L / N, y - (i % 2) * (0.03 + r() * 0.09), 0.075] as [number, number, number]), 0.01 + (q === 1 ? 0.006 : 0), [0.02, 0.02, 0.022], 4); } { const u = Math.floor(r() * n) * L / n + 0.1; w.block('plastic', u, 1.35, u + 0.42, 2, 0, 0.17, [0.36, 0.38, 0.38]); w.tube('plastic', [[u + 0.2, 2, 0.06], [u + 0.2, g - 0.4, 0.06]], 0.02, [0.05, 0.05, 0.05], 5); }
      const S0 = 0.6 + r() * Math.max(0.1, L - 7), kinds = Math.floor(r() * 16), nb = 3 + Math.floor(r() * 5); for (let q = 0; q < nb && S0 + q * 0.62 < L - 0.7; q++) { const k2 = q % 3 === 2 ? (kinds + 5) % 16 : kinds, cx = (k2 % 2) / 2, v1 = 1 - (k2 >> 1) / 8, y = 1.05 + r() * 0.12, tl = (r() - 0.5) * 0.03, a = w.at.bind(w), u = S0 + q * 0.62, B2 = w.k.b('sign'); if (Math.abs((u + 0.28) % (L / n) - L / n / 2) < 1) continue; B2.quad(a(u, y, 0.03), a(u + 0.56, y + tl, 0.03), a(u + 0.56 - tl, y + 0.78 + tl, 0.03), a(u - tl, y + 0.78, 0.03), [0.62, 0.6, 0.56], [cx + 0.05, v1 - 0.12, cx + 0.45, v1 - 0.12, cx + 0.45, v1 - 0.004, cx + 0.05, v1 - 0.004]); } }
    const bw = L / n; for (let j = 0; j < n; j++) for (let y = 0, fl = 0; y < top - 0.3; fl++) { const H = Math.min(fl ? h : g, top - y), a = j * bw, m = a + bw / 2; if (H < 2.6 || r() < (far ? 0.25 : 0.08)) w.flat('wall', a, y, a + bw, y + H, 0, col, 0.88); else if (far) { w.flat('wall', a, y, a + bw, y + H, 0, col, 0.86); w.flat('glass', m - 0.7, y + 1, m + 0.7, y + 2.3, 0.02, [0.03, 0.035, 0.04]); w.block('trim', m - 0.85, y + 2.36, m + 0.85, y + 2.44, 0, 0.4, trim); } else { w.hole('wall', a, y, a + bw, y + H, m - 0.6, y + 1, m + 0.6, y + 2.25, 0.15, col); windowIn(w, m - 0.6, y + 1, m + 0.6, y + 2.25, 0.15, WHITE, r, true); w.block('trim', m - 0.7, y + 0.92, m + 0.7, y + 1, 0, 0.1, trim); if (r() < 0.3) cooler(w, m - 0.41, y + 0.3); if (fl && r() < 0.35 && bw > 2.6) { const v0 = a + 0.15; w.block('wood', v0, y + 1.75, v0 + 0.5, y + 2.2, -0.02, 0.03, [0.6, 0.59, 0.55]); for (let q = 0; q < 5; q++) w.block('glass', v0 + 0.05, y + 1.79 + q * 0.08, v0 + 0.45, y + 1.84 + q * 0.08, 0.03, 0.045, [0.16, 0.19, 0.2]); w.tube('plastic', [[v0 + 0.62, y + 2.4, 0.08], [v0 + 0.62, y - 0.5, 0.08]], 0.05, [0.3, 0.27, 0.23], 8); } w.block('trim', m - 0.8, y + 2.33, m + 0.8, y + 2.41, 0, 0.45, trim); } y += H; }
  }
  if (own && oldie) return top;
  const sh = new THREE.Shape(q.map(([x, z]) => new THREE.Vector2(x - O[0], -(z - O[1])))), roof = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, top - (oldie ? 0.05 : 0.95), 0); k.b('conc').geo(roof, [0.6, 0.58, 0.55]); return top;
}
void SIGNS;
