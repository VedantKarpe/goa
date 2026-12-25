// Shapes for the town's scooters, made in code: smooth panels drawn from a few measured sections, and lamps, grilles and
// trim laid on those panels so that they follow them. Metres, life size; x forward, y up, z to the rider's right. The
// ground is y = 0 and the middle of the wheelbase x = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
/** A part: its shape, colour ('paint': the scooter's own), and how rough and how metallic it is. */
export type Part = [THREE.BufferGeometry, number | 'paint', number?, number?];
const spline = (p: number[][], t: number): number[] => {            // through every row, evenly in t (0..1)
  const n = p.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), s = f - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return b.map((_, k) => { const m0 = i ? (c[k] - a[k]) / 2 : c[k] - b[k], m1 = i < n - 1 ? (d[k] - b[k]) / 2 : c[k] - b[k], s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * b[k] + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * c[k] + (s3 - s2) * m1; });
};
/** How finely curves are cut: 1 for the scooter being ridden, less for parked ones. */
let fine = 1; export const level = (k: number) => { const was = fine; fine = k; return was; };
export const detail = <T>(k: number, make: () => T): T => { const was = level(k); try { return make(); } finally { level(was); } };
export const cut = (n: number, least: number) => Math.min(n, Math.max(least, Math.round(n * fine)));
type Surface = (u: number, v: number) => V3;
/** A grid over a surface. */
export function sheet(f: Surface, nu: number, nv: number, flip = false): THREE.BufferGeometry {
  const P: number[] = [], I: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const sp = (c: number, e: number) => Math.sign(c) * Math.pow(Math.abs(c), e);

/** A panel: closed sections one after another, joined smoothly. */
export class Loft {
  constructor(private f: Surface, private flip: boolean) {}
  at(u: number, v: number) { return this.f(u, v); }
  mesh(nu = 32, nv = 24, ends = true) {
    nu = cut(nu, 8); nv = cut(nv, 5);
    const g = sheet(this.f, nu, nv, this.flip); if (!ends) return g;
    const cap = (v: number, flip: boolean) => { let c: V3 = [0, 0, 0]; for (let i = 0; i < nu; i++) { const p = this.f(i / nu, v); c = [c[0] + p[0] / nu, c[1] + p[1] / nu, c[2] + p[2] / nu]; } return sheet((u, k) => { const p = this.f(u, v); return [p[0] + (c[0] - p[0]) * k, p[1] + (c[1] - p[1]) * k, p[2] + (c[2] - p[2]) * k]; }, nu, 1, flip); };
    return mergeGeometries([g, cap(0, !this.flip), cap(1, this.flip)])!;
  }
  /** Only part of the way round, so that a panel can be in two colours. */
  strip(u0: number, u1: number, nu: number, nv: number, v0 = 0, v1 = 1) { return sheet((u, v) => this.f(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v), cut(nu, 4), cut(nv, 6), this.flip); }
  /** Closes the end of a panel. */
  lid(v: 0 | 1, nu = 20) { nu = cut(nu, 8); const c = [0, 0, 0]; for (let i = 0; i < nu; i++) this.f(i / nu, v).forEach((q, j) => c[j] += q / nu); return sheet((u, t) => this.f(u, v).map((q, j) => q + (c[j] - q) * t) as V3, nu, 1, v ? this.flip : !this.flip); }
  /** A thin line drawn on the panel through [u, v] points: a seam, a crease, a strip. */
  line(pts: [number, number][], r = 0.002, up = 0, sides = 5) { const n = cut(pts.length * 7, 3), P: V3[] = []; for (let i = 0; i <= n; i++) { const [u, v] = spline(pts, i / n) as [number, number]; P.push(this.off(u, v, up)); } return pipe(P, r, sides, n); }
  private off(u: number, v: number, h: number): V3 { const e = 0.002, p = this.f(u, v), a = this.f(u + e, v), a0 = this.f(u - e, v), b = this.f(u, v + e), b0 = this.f(u, v - e), x = [a[0] - a0[0], a[1] - a0[1], a[2] - a0[2]], y = [b[0] - b0[0], b[1] - b0[1], b[2] - b0[2]], N = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], L = (Math.hypot(...N) || 1) * (this.flip ? -1 : 1); return [p[0] + N[0] / L * h, p[1] + N[1] / L * h, p[2] + N[2] / L * h]; }
  /** A piece of the panel between corners [u, v] (going round), lifted off it by `up`, its edges bent outward by `bow`. */
  patch(c: [number, number][], up = 0.004, n = 10, m = 10, bow: [number, number] = [0, 0]) {
    n = cut(n, 2); m = cut(m, 2); const [A, B, C, D] = c, e = 0.002;
    const uv = (s: number, t: number): [number, number] => { const k = 4 * s * (1 - s) * (2 * t - 1), l = 4 * t * (1 - t) * (2 * s - 1); return [0, 1].map(q => (A[q] * (1 - s) + B[q] * s) * (1 - t) + (D[q] * (1 - s) + C[q] * s) * t + (q ? k * bow[1] : l * bow[0])) as [number, number]; };
    const g = (s: number, t: number): V3 => { const [u, v] = uv(s, t), p = this.f(u, v), a = this.f(u + e, v), b = this.f(u, v + e), a0 = this.f(u - e, v), b0 = this.f(u, v - e);
      const x = [a[0] - a0[0], a[1] - a0[1], a[2] - a0[2]], y = [b[0] - b0[0], b[1] - b0[1], b[2] - b0[2]]; let N = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const L = (Math.hypot(...N) || 1) * (this.flip ? -1 : 1);
      const edge = Math.min(1, 9 * Math.min(s, 1 - s, t, 1 - t)), h = up * (0.12 + 0.88 * edge); return [p[0] + N[0] / L * h, p[1] + N[1] / L * h, p[2] + N[2] / L * h]; };
    const cross = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); return sheet(g, n, m, this.flip !== (cross < 0));
  }
}
/** Sections across the scooter, one behind another: [x, top, bottom, height of the widest place, half width, squareness above, below].
 *  u goes right round: 0 the bottom, 0.25 the right side (+z), 0.5 the top, 0.75 the left. */
export function hull(st: number[][]): Loft {
  return new Loft((u, v) => { const [x, yt, yb, yw, w, n = 2.4, m = 2.4] = spline(st.map(s => [s[0], s[1], s[2], s[3], s[4], s[5] ?? 2.4, s[6] ?? 2.4]), v), a = (u - 0.25) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 2 / (s > 0 ? n : m); return [x, yw + sp(s, k) * (s > 0 ? yt - yw : yw - yb), sp(c, k) * Math.max(0.0004, w)]; }, true);
}
/** Sections lying flat, one above another: [y, back x, front x, x of the widest place, half width, squareness in front, behind].
 *  u: 0 the back, 0.25 the left side (-z), 0.5 the front, 0.75 the right. */
export function tower(st: number[][]): Loft {
  return new Loft((u, v) => { const [y, xb, xf, xw, w, n = 2.4, m = 2.4] = spline(st.map(s => [s[0], s[1], s[2], s[3], s[4], s[5] ?? 2.4, s[6] ?? 2.4]), v), a = (u - 0.25) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 2 / (s > 0 ? n : m); return [xw + sp(s, k) * (s > 0 ? xf - xw : xw - xb), y, -sp(c, k) * Math.max(0.0004, w)]; }, true);
}
/** A mudguard about an axle: [degrees from straight ahead, radius, half width, depth of its sides]. u: across, v: along. */
export function guard(ax: number, ay: number, st: number[][], n = 3): Loft {
  return new Loft((u, v) => { const [d, R, w, h] = spline(st, v), a = d * Math.PI / 180, q = (u - 0.5) * Math.PI, z = sp(Math.sin(q), 2 / n) * w, r = R - (1 - sp(Math.cos(q), 2 / n)) * h; return [ax + Math.cos(a) * r, ay + Math.sin(a) * r, z]; }, true);
}
export const pipe = (pts: V3[], r: number, sides = 8, seg = pts.length * 5, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'centripetal'), cut(seg, 4), r, cut(sides, 4), closed);
export const rod = (a: V3, b: V3, r: number, r2 = r, n = 12) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); return new THREE.CylinderGeometry(r2, r, L, cut(n, 5)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
export const ball = (r: V3, at: V3, w = 16, h = 10) => new THREE.SphereGeometry(1, cut(w, 6), cut(h, 4)).scale(...r).translate(...at);
export const box = (s: V3, at: V3, rz = 0, ry = 0) => new THREE.BoxGeometry(...s).rotateY(ry).rotateZ(rz).translate(...at);
/** A flat side outline (x, y), given thickness from z0 to z1 and soft edges. */
export const slab = (pts: [number, number][], z0: number, z1: number, soft = 0.008, round = true) => { const s = new THREE.Shape(), q = Math.min(soft, Math.abs(z1 - z0) / 2 - 1e-4); if (round) { s.moveTo(...pts[0]); s.splineThru([...pts.slice(1), pts[0]].map(p => new THREE.Vector2(...p))); } else { s.setFromPoints(pts.map(p => new THREE.Vector2(...p))); } return new THREE.ExtrudeGeometry(s, { depth: Math.abs(z1 - z0) - q * 2, bevelEnabled: true, bevelSize: q, bevelThickness: q, bevelSegments: fine < 1 ? 1 : 3, curveSegments: cut(5, 1) }).translate(0, 0, Math.min(z0, z1) + q); };
export const both = (f: (s: 1 | -1) => Part[]): Part[] => [...f(1), ...f(-1)];

/** A pressed-steel wheel and its tyre about its own axle. `holes`: how many openings; `drum`: the brake drum behind it. */
export function wheel(R: number, width: number, holes = 6, rim = 0xb9bcc0): Part[] {
  const w = width / 2, r0 = R - width * 0.9, L = (p: [number, number][], n = 40) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), cut(n, 14)).rotateX(Math.PI / 2);
  const out: Part[] = [[L([[r0, -w * 0.72], [r0 + 0.012, -w * 0.94], [R - 0.03, -w], [R - 0.009, -w * 0.7], [R, -w * 0.3], [R, w * 0.3], [R - 0.009, w * 0.7], [R - 0.03, w], [r0 + 0.012, w * 0.94], [r0, w * 0.72]]), 0x17181a, 0.92, 0]];
  if (fine === 1) for (let k = 0; k < 44; k++) { const a = k / 44 * Math.PI * 2, s = k % 2 ? 1 : -1; out.push([new THREE.BoxGeometry(0.004, 0.003, w * 0.62).rotateY(s * 0.5).translate(0, R - 0.0008, s * w * 0.3).rotateZ(a), 0x0b0b0c, 1, 0]); }
  for (const s of [-1, 1]) out.push([L(([[r0 + 0.006, w * 0.8], [r0 - 0.004, w * 0.86], [r0 - 0.012, w * 0.7], [r0 - 0.02, w * 0.35], [r0 - 0.034, w * 0.3], [r0 * 0.5, w * 0.5], [r0 * 0.4, w * 0.62], [0.03, w * 0.62], [0.026, w * 0.95], [0.0, w * 1.0]] as [number, number][]).map(([a, b]) => [a, b * s] as [number, number]).sort((a, b) => s > 0 ? b[0] - a[0] : a[0] - b[0])), rim, 0.34, 0.75]);
  for (const s of [-1, 1]) for (let k = 0; k < holes; k++) { const a = (k + 0.5) / holes * Math.PI * 2; out.push([new THREE.CylinderGeometry(1, 1, 0.004, 14).scale(r0 * 0.1, 1, r0 * 0.2).rotateX(Math.PI / 2).translate(0, r0 * 0.68, s * w * 0.43).rotateZ(a), 0x1d1e20, 0.9, 0]); }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4; out.push([new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 6).rotateX(Math.PI / 2).translate(0, r0 * 0.4 - 0.006, s * w * 0.66).rotateZ(a), 0x8b8f94, 0.35, 0.9]); }
  return out;
}

/** A cast wheel with open spokes, and its tyre. `swirl`: how far each spoke leans round. */
export function alloy(R: number, width: number, rim: number, spokes: number, colour = 0x2c2d30, swirl = 0): Part[] {
  const w = width / 2, L = (p: [number, number][], n = 44) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), cut(n, 14)).rotateX(Math.PI / 2), out: Part[] = [
    [L([[rim, -w * 0.7], [rim + 0.012, -w * 0.94], [R - 0.028, -w], [R - 0.009, -w * 0.7], [R, -w * 0.28], [R, w * 0.28], [R - 0.009, w * 0.7], [R - 0.028, w], [rim + 0.012, w * 0.94], [rim, w * 0.7]]), 0x17181a, 0.92, 0],
    [L([[rim + 0.004, -w * 0.78], [rim - 0.018, -w * 0.72], [rim - 0.022, -w * 0.4], [rim - 0.022, w * 0.4], [rim - 0.018, w * 0.72], [rim + 0.004, w * 0.78]]), colour, 0.42, 0.5], [rod([0, 0, -w * 0.8], [0, 0, w * 0.8], 0.032, 0.032, 18), colour, 0.42, 0.5], [rod([0, 0, -w * 1.15], [0, 0, w * 1.15], 0.011), 0x8b8f94, 0.35, 0.9]];
  if (fine === 1) for (let k = 0; k < 44; k++) { const a = k / 44 * Math.PI * 2, s = k % 2 ? 1 : -1; out.push([new THREE.BoxGeometry(0.004, 0.003, w * 0.62).rotateY(s * 0.5).translate(0, R - 0.0008, s * w * 0.3).rotateZ(a), 0x0b0b0c, 1, 0]); }
  for (let k = 0; k < spokes; k++) out.push([slab([[-0.013, 0.02], [-0.01 + swirl * 0.5, rim * 0.55], [-0.017 + swirl, rim - 0.006], [0.017 + swirl, rim - 0.006], [0.01 + swirl * 0.5, rim * 0.55], [0.013, 0.02]], -w * 0.38, w * 0.38, 0.004, false).rotateZ(k / spokes * Math.PI * 2), colour, 0.42, 0.5]);
  return out;
}
/** A cover lying across the scooter, from one grip to the other: its outline in side view [x, y] at each distance z from the
 *  middle (the middle first), the same number of points in each, going round from below by the rider's side, the top and the
 *  front. u: round the outline; v: 0 the left end, 0.5 the middle, 1 the right end. */
export function cross(rows: { z: number; p: [number, number][] }[]): Loft {
  const half = rows.map(r => [r.z, ...r.p.flat()]), all = [...half.slice(1).reverse().map(r => [-r[0], ...r.slice(1)]), ...half], n = rows[0].p.length;
  return new Loft((u, v) => { const r = spline(all, Math.min(1, Math.max(0, v))), f = (((u % 1) + 1) % 1) * n, i = Math.floor(f), s = f - i, at = (j: number, c: number) => r[1 + ((j + n) % n) * 2 + c], q = (c: number) => { const a = at(i - 1, c), b = at(i, c), d = at(i + 1, c), e = at(i + 2, c); return b + 0.5 * s * (d - a + s * (2 * a - 5 * b + 4 * d - e + s * (3 * (b - d) + e - a))); }; return [q(0), q(1), r[0]]; }, true);
}
/** Rounds the corners of a flat outline. */
export const soft = (p: [number, number][], times = 2): [number, number][] => { for (; times > 0; times--) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]] as [number, number][]; }); return p; };
/** The rim round a speedometer set into the cover (`tilt`: how far it is raised from lying flat). */
export const dialRim = (d: { at: V3; tilt: number; w: number; h: number; shape: [number, number][] }, r = 0.0055, out = 1.05): THREE.BufferGeometry => { const c = Math.cos(d.tilt), s = Math.sin(d.tilt); return pipe(soft(d.shape, 1).map(([z, y]) => [d.at[0] + y * d.h / 2 * out * c, d.at[1] + y * d.h / 2 * out * s, z * d.w / 2 * out + d.at[2]] as V3), r, 6, 48, true); };
/** A flat outline ([across, up]) with a domed front, facing forward: a lamp. `deep`: how far it bulges. */
export const lens = (shape: [number, number][], at: V3, lean: number, deep: number, size = 1): THREE.BufferGeometry => { const o = soft(shape, 2), n = o.length; return sheet((u, v) => { const f = u * n, i = Math.floor(f) % n, q = f - Math.floor(f), a = o[i], b = o[(i + 1) % n], K = Math.cos(v * Math.PI / 2) * size; return [v ? deep * Math.sin(v * Math.PI / 2) : -0.012, (a[1] * (1 - q) + b[1] * q) * K, (a[0] * (1 - q) + b[0] * q) * K]; }, cut(n, 10), cut(6, 3), true).rotateZ(lean).translate(...at); };
/** A mirror's place, its outline on the right side ([outward, up] from its middle), and how far it is turned in to the rider. */
export interface Mirror { at: V3; shape: [number, number][]; yaw: number; tip: number }
/** Puts something made at the origin, facing back, where a mirror is. */
let folded = false;
/** Runs `make` with the mirrors folded in: straight above their boots, a little higher, so that an upright phone's narrow view has them. */
export const foldedIn = <T>(make: () => T): T => { folded = true; try { return make(); } finally { folded = false; } };
export const mirrorAt = (m: Mirror, s: 1 | -1) => new THREE.Matrix4().makeTranslation(m.at[0] + (folded ? 0.05 : 0), m.at[1] + (folded ? 0.035 : 0), (folded ? 0.142 : m.at[2]) * s).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -s * m.yaw, m.tip, 'YZX')));
/** Handlebar ends, each side: a ribbed grip from `inner` to `outer`; a long lever in front of it, `reach` ahead and `drop` below;
 *  and a flat-backed mirror on a stalk out of a rubber boot. */
export function bars(o: { inner: V3; outer: V3; root: V3; boot: V3; mirror: Mirror; reach?: number; drop?: number; stalk?: number; lever?: number; collar?: number }): Part[] {
  const { reach = 0.05, drop = 0.02, stalk = 0.0055, lever = 0x2b2d30, collar = 0.0225 } = o;
  return both(s => { const z = (p: V3): V3 => [p[0], p[1], p[2] * s], A = new THREE.Vector3(...z(o.inner)), B = new THREE.Vector3(...z(o.outer)), L = A.distanceTo(B), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    const pr: [number, number][] = [[0, collar], [0.006, collar], [0.009, 0.0168]]; for (let i = 0; i < 9; i++) { const y = 0.014 + (L - 0.028) * i / 9, d = (L - 0.028) / 9; pr.push([y + d * 0.2, 0.0178], [y + d * 0.62, 0.0178], [y + d * 0.8, 0.0163]); } pr.push([L - 0.01, 0.0172], [L - 0.007, 0.0208], [L - 0.002, 0.0208], [L + 0.001, 0.016], [L + 0.001, 0]);
    const mix = (t: number, dx: number, dy: number): V3 => [A.x + (B.x - A.x) * t + dx, A.y + (B.y - A.y) * t - dy, A.z + (B.z - A.z) * t], P: V3[] = [z(o.root), mix(0.06, reach * 0.98, drop * 0.75), mix(0.45, reach * 1.04, drop), mix(0.85, reach * 0.92, drop * 1.12), mix(1.1, reach * 0.86, drop * 1.2)];
    const [bx, by, bz] = z(o.boot), m = o.mirror, M = mirrorAt(m, s), foot = new THREE.Vector3(0.012, m.shape.reduce((q, p) => Math.min(q, p[1]), 0) * 0.55, s * m.shape.reduce((q, p) => Math.min(q, p[0]), 0) * 0.62).applyMatrix4(M).toArray() as V3, up = foot[1] - by;
    const ring = soft(m.shape, 2), n = ring.length, R = [[0.95, -0.007], [1, -0.005], [1, 0.006], [0.93, 0.017], [0.72, 0.027], [0.4, 0.033], [0.001, 0.035]], shell = sheet((u, v) => { const f = u * n, i = Math.floor(f) % n, q = f - Math.floor(f), a = ring[i], b = ring[(i + 1) % n], t = Math.min(R.length - 1.0001, v * (R.length - 1)), j = Math.floor(t), w = t - j, K = R[j][0] * (1 - w) + R[j + 1][0] * w, x = R[j][1] * (1 - w) + R[j + 1][1] * w; return [x, (a[1] * (1 - q) + b[1] * q) * K, s * (a[0] * (1 - q) + b[0] * q) * K]; }, cut(n, 8), R.length - 1, s > 0).applyMatrix4(M);
    return [[new THREE.LatheGeometry(pr.map(([y, r]) => new THREE.Vector2(r, y)), cut(16, 7)).applyQuaternion(turn).translate(A.x, A.y, A.z), 0x18191b, 0.88],
      [pipe(P, 0.0062, 7, 18), lever, 0.4, 0.5], [ball([0.0095, 0.0095, 0.0095], P[4], 10, 7), lever, 0.4, 0.5], [rod([bx - 0.002, by - 0.012, bz - s * 0.002], [bx, by + 0.02, bz + s * 0.002], 0.0155, 0.0085, 12), 0x17181a, 0.8],
      [pipe([[bx, by + 0.012, bz], [bx + 0.002, by + up * 0.45, bz + (foot[2] - bz) * 0.22], [bx * 0.55 + foot[0] * 0.45, by + up * 0.82, bz + (foot[2] - bz) * 0.62], foot], stalk, 7, 14), 0x1c1d1f, 0.45, 0.3], [shell, 0x1c1d1f, 0.5]] as Part[]; });
}
/** Works in the units of a side view that was measured: k metres to a unit, x0 the middle of the wheelbase, y0 the ground
 *  (y counted downward). Half widths and everything across the scooter are in metres, times `wide`. */
export const traced = (k: number, x0: number, y0: number, wide = 1) => { const X = (x: number) => (x - x0) * k, Y = (y: number) => (y0 - y) * k; return { X, Y,
  hull: (r: number[][]) => hull(r.map(([x, t, b, w, z, ...q]) => [X(x), Y(t), Y(b), Y(w), z * wide, ...q])), tower: (r: number[][]) => tower(r.map(([y, b, f, w, z, ...q]) => [Y(y), X(b), X(f), X(w), z * wide, ...q])),
  p: (x: number, y: number, z = 0): V3 => [X(x), Y(y), z * wide], side: (r: [number, number][]) => r.map(([x, y]) => [X(x), Y(y)] as [number, number]) }; };
export const coil = (a: V3, b: V3, r: number, turns: number, wire = 0.0048): THREE.BufferGeometry => pipe(Array.from({ length: turns * 6 + 1 }, (_, i) => { const t = i / (turns * 6), q = i / 6 * Math.PI * 2; return [a[0] + (b[0] - a[0]) * t + Math.cos(q) * r, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + Math.sin(q) * r] as V3; }), wire, 5, turns * 10);

/** Parts of many colours as one shape: `color`, and `surf` (how rough, how metallic). */
export function join(parts: Part[], paint: number): THREE.BufferGeometry {
  const gs = parts.map(([g0, hex, rough, metal]) => { const g = g0.index ? g0.toNonIndexed() : g0.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.clearGroups();
    const p = hex === 'paint', c = new THREE.Color(p ? paint : hex), n = g.attributes.position.count, a = new Float32Array(n * 3), s = new Float32Array(n * 2), r = rough ?? (p ? 0.3 : 0.7), m = metal ?? (p ? 0.25 : 0);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; s[i * 2] = r; s[i * 2 + 1] = m; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('surf', new THREE.BufferAttribute(s, 2)); return g; });
  const g = mergeGeometries(gs)!; gs.forEach(q => q.dispose()); return g;
}
/** The game's own kind of material, one for all scooters: the game's look then lights it as it lights the cars. */
let plain: THREE.MeshLambertMaterial | null = null; export const matt = () => plain ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
/** The realistic look's material: paint, rubber, chrome and glass in one draw. */
export function gloss(env: THREE.Texture | null, strength = 1): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMap: env, envMapIntensity: strength, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surf; varying vec2 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurf;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;'); };
  m.customProgramCacheKey = () => 'scooter-gloss'; return m;
}
