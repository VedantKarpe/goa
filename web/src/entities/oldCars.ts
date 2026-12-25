// The three old workhorses of Goa's roads, each modelled after the user's photos (24 Dec 2026), with no maker's names or
// badges on them: the long flat-sided jeep with its hexagon nose (`trax`: the jeeps of the Dudhsagar road), the white
// box with the black bumper and guard (`sumo`), and the round-shouldered silver family wagon (`qualis`). For any road of
// the map: buildCar('trax' | 'sumo' | 'qualis', ...) in cars.ts. Metres; x runs forward, y = 0 is the road.
import { CARS } from '../world/lifeSize';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hub } from './roll';

export type OldCar = 'trax' | 'sumo' | 'qualis';
type P2 = [number, number];
type V3 = [number, number, number];

/** The body at one place along the car: x, the height of its middle line, of its top's side edge and of the waist, half its
 *  width at the waist and at the top edge, and how round that edge is. */
type Key = [x: number, top: number, edge: number, belt: number, wb: number, wt: number, r: number];

const SKY = 0x40525d, INSIDE = 0x10161a, RUBBER = 0x17181a, SEAM = 0x3a3b3c, IRON = 0x232427;

/** One car being drawn: its pieces, and its body as a shape other parts can lie on. */
type Paint = number | ((x: number, y: number, z: number, i: number) => number);
const mix = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, t)), f = (n: number) => Math.round((a >> n & 255) + ((b >> n & 255) - (a >> n & 255)) * k) << n; return f(16) | f(8) | f(0); };
let far = false;   // (a car's plain copy is being drawn, for when it is far away: no small parts, no relief)
class Shell {
  private parts: THREE.BufferGeometry[] = [];
  constructor(private keys: Key[], private under: P2[], private paint: number) {}

  add(g: THREE.BufferGeometry, hex: Paint, x = 0, y = 0, z = 0) {
    if (far) { g.computeBoundingBox(); const e = g.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => b - a); if (e[1] < 0.07 || e[0] < 0.16) return; }
    const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(), P = n.attributes.position, a = new Float32Array(P.count * 3); if (typeof hex === 'number') c.set(hex);
    if (typeof hex !== 'number') for (let i = 0; i < P.count; i++) c.set(hex(P.getX(i), P.getY(i), P.getZ(i), i)).toArray(a, i * 3); n.translate(x, y, z);
    if (typeof hex === 'number') for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (n.attributes.uv) n.deleteAttribute('uv'); this.parts.push(n);
  }
  box(l: number, h: number, w: number, hex: Paint, x: number, y: number, z = 0) { this.add(new THREE.BoxGeometry(l, h, w), hex, x, y, z); }
  /** The same box on both sides. */
  pair(l: number, h: number, w: number, hex: number, x: number, y: number, z: number) { this.box(l, h, w, hex, x, y, z); this.box(l, h, w, hex, x, y, -z); }
  rod(a: V3, b: V3, r: number, hex: Paint, n = 6) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); this.add(g, hex, A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
  }
  tris(p: number[], hex: Paint) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); this.add(g, hex); }

  private at(x: number): Key {
    const K = this.keys; let i = 1; while (i < K.length - 1 && K[i][0] < x) i++;
    const a = K[i - 1], b = K[i], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0] || 1))); return a.map((v, k) => v + (b[k] - v) * t) as Key;
  }
  private low(x: number): number { const U = this.under; let i = 1; while (i < U.length - 1 && U[i][0] < x) i++; const [a, b] = [U[i - 1], U[i]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0] || 1))); }
  /** The outline of half the body at x, from the sill over the waist and the rounded edge to the middle of the top: half width, height. */
  private section(x: number): P2[] {
    const [, top, edge, belt, wb, wt, r] = this.at(x), y = this.low(x);
    return [[wb - 0.035, y], [wb, Math.min(y + 0.1, belt - 0.02)], [wb, belt], [wt, edge - r], [wt - r * 0.13, edge - r * 0.5], [wt - r * 0.5, edge - r * 0.13], [wt - r, edge], [wt * 0.5, top - (top - edge) * 0.28], [0, top]];
  }
  /** Half the body's width at (x, y), on its side. */
  side(x: number, y: number): number { const s = this.section(x); for (let k = 1; k < 7; k++) if (y <= s[k][1] || k === 6) { const [a, b] = [s[k - 1], s[k]]; return a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1))); } return s[2][0]; }
  /** The height of the body's top at (x, z): bonnet, windscreen, roof. */
  over(x: number, z: number): number { const s = this.section(x), w = Math.abs(z); for (let k = 8; k > 3; k--) if (w <= s[k - 1][0] || k === 4) { const [a, b] = [s[k], s[k - 1]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (w - a[0]) / (b[0] - a[0] || 1))); } return s[8][1]; }

  /** The painted body: sections along the car, closed at both ends. */
  body(crease = 0.55) {
    const xs = [...new Set([...this.keys.map(k => k[0]), ...this.under.map(u => u[0])])].sort((a, b) => a - b), S = xs.map(x => this.section(x)), p: number[] = [], n = S[0].length;
    const quad = (a: V3, b: V3, c: V3, d: V3) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); };
    for (let i = 1; i < xs.length; i++) for (let k = 1; k < n; k++) {
      const [a, b, c, d] = [S[i - 1][k - 1], S[i][k - 1], S[i][k], S[i - 1][k]], [x0, x1] = [xs[i - 1], xs[i]]; if (x1 - x0 < 1e-4) continue;
      quad([x0, a[1], a[0]], [x1, b[1], b[0]], [x1, c[1], c[0]], [x0, d[1], d[0]]); quad([x0, d[1], -d[0]], [x1, c[1], -c[0]], [x1, b[1], -b[0]], [x0, a[1], -a[0]]);
    }
    for (const [i, f] of [[0, -1], [xs.length - 1, 1]] as const) for (let k = 1; k < n; k++) {
      const a = S[i][k - 1], b = S[i][k], x = xs[i], q: V3[] = [[x, a[1], a[0]], [x, a[1], -a[0]], [x, b[1], -b[0]], [x, b[1], b[0]]]; if (f > 0) quad(q[0], q[1], q[2], q[3]); else quad(q[3], q[2], q[1], q[0]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const low = mix(this.paint, 0x4a453e, 0.42); this.add(toCreasedNormals(g, crease), (_x, y) => mix(low, this.paint, (y - 0.42) / 0.6));
  }
  /** A flat shape lying on both sides of the body, `out` proud of it: a window, a stripe. */
  on(shape: P2[], hex: Paint, out = 0.008) {
    const tri = THREE.ShapeUtils.triangulateShape(shape.map(q => new THREE.Vector2(...q)), []), p: number[] = [];
    for (const [a, b, c] of tri) {
      const A = shape[a], B = shape[b], C = shape[c], ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0, L = ccw ? [A, B, C] : [A, C, B];
      for (const q of L) p.push(q[0], q[1], this.side(...q) + out); for (const q of [L[0], L[2], L[1]]) p.push(q[0], q[1], -this.side(...q) - out);
    }
    this.tris(p, hex);
  }
  /** A line of `w` metres along the sides: the gap round a door, a pressed crease. */
  line(pts: P2[], w: number, hex = SEAM, out = 0.004) {
    if (far && w < 0.04) return;
    const run = (a: P2, b: P2, deep: number) => {
      if (deep < 5) for (const t of [0.5, 0.25, 0.75]) { const m: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (Math.abs(this.side(...m) - this.side(...a) * (1 - t) - this.side(...b) * t) > 0.0025) { run(a, m, deep + 1); run(m, b, deep + 1); return; } }   // (bent there: in two)
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * w / 2, ny = (b[0] - a[0]) / L * w / 2; this.on([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], hex, out);
    };
    for (let i = 1; i < pts.length; i++) run(pts[i - 1], pts[i], 0);
  }
  /** A pane lying on the top of the body from x0 (its back) to x1, z from za to zb at each end: a windscreen, a stripe down the bonnet. */
  top(x0: number, x1: number, z0: P2, z1: P2, hex: Paint, out = 0.01, nx = 1, nz = 6) {
    const p: number[] = [], at = (u: number, v: number): V3 => { const x = x0 + (x1 - x0) * u, a = z0[0] + (z1[0] - z0[0]) * u, b = z0[1] + (z1[1] - z0[1]) * u, z = a + (b - a) * v; return this.lay(x, z, out); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = at(i / nx, j / nz), b = at(i / nx, (j + 1) / nz), c = at((i + 1) / nx, (j + 1) / nz), d = at((i + 1) / nx, j / nz); p.push(...a, ...b, ...c, ...a, ...c, ...d); }
    this.tris(p, hex);
  }
  /** The point on the top of the body at (x, z), `out` proud of it. */
  private lay(x: number, z: number, out: number): V3 { const d = (this.over(x + 0.02, z) - this.over(x - 0.02, z)) / 0.04, L = Math.hypot(1, d); return [x - d / L * out, this.over(x, z) + out / L, z]; }
  /** A flat shape, points (x, z), lying on the top of the body: what is seen through the windscreen. */
  lie(shape: P2[], hex: Paint, out: number) {
    const p: number[] = []; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape.map(q => new THREE.Vector2(...q)), [])) { const A = shape[a], B = shape[b], C = shape[c], up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; for (const q of up ? [A, B, C] : [A, C, B]) p.push(...this.lay(q[0], q[1], out)); }
    this.tris(p, hex);
  }
  /** A pressed panel standing `out` proud of the sides, its edges sloped over `bevel`. */
  rise(shape: P2[], hex: Paint, out: number, bevel: number, base = 0) {
    const q = THREE.ShapeUtils.area(shape.map(v => new THREE.Vector2(...v))) > 0 ? shape : [...shape].reverse(), t = grow(q, -bevel), p: number[] = []; this.on(t, hex, base + out);
    q.forEach((a, i) => { const j = (i + 1) % q.length, b = q[j], c = t[j], d = t[i]; for (const s of [1, -1]) { const Q: V3[] = [[...a, s * (this.side(...a) + base)], [...b, s * (this.side(...b) + base)], [...c, s * (this.side(...c) + base + out)], [...d, s * (this.side(...d) + base + out)]]; for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) p.push(...Q[k]); } });
    if (!far) this.tris(p, hex);
  }
  /** A pressed rib along the sides. */
  rib(x0: number, x1: number, y: number, h = 0.03, out = 0.011) { if (!far) this.rise([[x0, y - h / 2], [x1, y - h / 2], [x1, y + h / 2], [x0, y + h / 2]], mix(this.paint, 0xffffff, 0.12), out, h * 0.36); }
  /** A bar bent along `path` (points x, z, its outside to the left of the way it runs... see `bar`), from y0 to y1. */
  sweep(path: P2[], y0: number, y1: number, hex: Paint, deep = 0.1, soft = 0.02) {
    const prof: P2[] = [[-deep, y0], [-soft, y0], [0, y0 + soft], [0, y1 - soft], [-soft, y1], [-deep, y1]], n = path.length, p: number[] = [];
    const N = path.map((_, i): P2 => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }), at = (i: number, k: number): V3 => [path[i][0] + N[i][0] * prof[k][0], prof[k][1], path[i][1] + N[i][1] * prof[k][0]];
    for (let i = 1; i < n; i++) for (let k = 1; k < 6; k++) { const a = at(i - 1, k - 1), b = at(i, k - 1), c = at(i, k), d = at(i - 1, k); p.push(...a, ...b, ...c, ...a, ...c, ...d); }
    for (const [i, f] of [[0, 1], [n - 1, 0]] as const) for (let k = 1; k < 5; k++) { const a = at(i, 0), b = at(i, k), c = at(i, k + 1); p.push(...a, ...(f ? b : c), ...(f ? c : b)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.add(toCreasedNormals(g, 0.7), hex);
  }
  /** A painted streak along the sides, its colours running into each other across it. */
  streak(path: P2[], wide: number[], cols: number[], out = 0.007) {
    const p: number[] = [], c: number[] = [], n = path.length, m = cols.length - 1, at = (i: number, k: number): P2 => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (k / m - 0.5) * wide[i]; return [path[i][0] - (b[1] - a[1]) / L * w, path[i][1] + (b[0] - a[0]) / L * w]; };
    for (let i = 1; i < n; i++) for (let k = 1; k <= m; k++) { const q = [at(i - 1, k - 1), at(i, k - 1), at(i, k), at(i - 1, k)], h = [cols[k - 1], cols[k - 1], cols[k], cols[k]], ccw = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0; for (const s of [1, -1]) for (const j of (s > 0) === ccw ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { p.push(...q[j], s * (this.side(...q[j]) + out)); c.push(h[j]); } }
    this.tris(p, (_x, _y, _z, i) => c[i]);
  }
  /** Round the wheel arches: a lip standing `out` proud of the side, and the inside of the arch behind it. */
  arch(pts: P2[], hex: number, out: number, wide: number) {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], off = (k: number): P2 => { const u = pts[Math.max(0, k - 1)], v = pts[Math.min(pts.length - 1, k + 1)], L = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [pts[k][0] - (v[1] - u[1]) / L * wide, pts[k][1] + (v[0] - u[0]) / L * wide]; };
      const c = off(i), d = off(i - 1), za = this.side(...a), zb = this.side(...b), lip: number[] = [], well: number[] = [];
      for (const s of [1, -1]) {
        const Q = (l: number[], q: V3[]) => { for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) l.push(...q[k]); };
        Q(lip, [[a[0], a[1], s * (za + out)], [b[0], b[1], s * (zb + out)], [c[0], c[1], s * (this.side(...c) + 0.003)], [d[0], d[1], s * (this.side(...d) + 0.003)]]);
        Q(well, [[a[0], a[1], s * (za - 0.34)], [b[0], b[1], s * (zb - 0.34)], [b[0], b[1], s * (zb + out)], [a[0], a[1], s * (za + out)]]);
      }
      this.tris(lip, hex); this.tris(well, IRON);
    }
  }
  done(): THREE.BufferGeometry { const g = mergeGeometries(this.parts)!; this.parts = []; return g; }
}

/** The points of a round wheel arch, from its back foot to its front. */
const round = (x: number, y: number, r: number, foot: number, n = 12): P2[] => { const a0 = Math.asin(Math.max(-1, Math.min(1, (foot - y) / r))); return Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - a0 - (Math.PI - 2 * a0) * i / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }); };
/** A shape made larger by d all round (smaller where d < 0). */
const grow = (q: P2[], d: number): P2[] => { const f = THREE.ShapeUtils.area(q.map(v => new THREE.Vector2(...v))) > 0 ? 1 : -1, n = q.length, N = q.map((a, i) => { const b = q[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L * f, -(b[0] - a[0]) / L * f]; }); return q.map((a, i) => { const m = N[(i + n - 1) % n], k = N[i], w = d / Math.max(0.35, 1 + m[0] * k[0] + m[1] * k[1]); return [a[0] + (m[0] + k[0]) * w, a[1] + (m[1] + k[1]) * w]; }); };
/** The shape with its corners rounded over r. */
const soft = (q: P2[], r: number): P2[] => q.flatMap((b, i) => { const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length], to = (e: P2): P2 => { const L = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, k = Math.min(r, L * 0.45) / L; return [b[0] + (e[0] - b[0]) * k, b[1] + (e[1] - b[1]) * k]; }, u = to(a), v = to(c); return [0, 0.35, 0.65, 1].map((t): P2 => [u[0] * (1 - t) ** 2 + b[0] * 2 * t * (1 - t) + v[0] * t * t, u[1] * (1 - t) ** 2 + b[1] * 2 * t * (1 - t) + v[1] * t * t]); });
/** A bumper's line seen from above: out along one side, round the corner of radius r, across the front (bowed out in the middle), and back. */
const bar = (x: number, half: number, r: number, back: number, bow = 0): P2[] => { const h: P2[] = [[x - back, half]]; for (let i = 0; i <= 5; i++) { const a = (1 - i / 5) * Math.PI / 2; h.push([x - r + Math.cos(a) * r, half - r + Math.sin(a) * r]); } h.push([x + bow * 0.7, half * 0.42]); return [...h, [x + bow, 0], ...h.map(([a, z]): P2 => [a, -z]).reverse()]; };
/** The same at the back of the car. */
const tail = (x: number, half: number, r: number, back: number): P2[] => bar(-x, half, r, back).map(([a, z]): P2 => [-a, -z]);
/** A box with all its corners rounded: a mirror, a lamp. */
function pillow(l: number, h: number, w: number): THREE.BufferGeometry { const g = new THREE.SphereGeometry(1, far ? 6 : 12, far ? 4 : 8), p = g.attributes.position, f = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * l / 2, f(p.getY(i)) * h / 2, f(p.getZ(i)) * w / 2); g.computeVertexNormals(); return g; }
/** A round lamp facing forward: chrome ring, ribbed glass with the reflector's dark rim and bright middle. */
function lamp(s: Shell, x: number, y: number, z: number, r: number) {
  if (far) { s.add(new THREE.CircleGeometry(r, 8).rotateY(Math.PI / 2), 0xdfe6e8, x + 0.03, y, z); return; }
  s.add(new THREE.TorusGeometry(r, r * 0.11, 6, 20).rotateY(Math.PI / 2), 0xaeb4b6, x, y, z);
  s.add(new THREE.LatheGeometry([[0, r * 0.34], [r * 0.34, r * 0.31], [r * 0.7, r * 0.2], [r, 0]].reverse().map(q => new THREE.Vector2(...(q as P2))), 20).rotateZ(-Math.PI / 2), (_x, a, b) => { const d = Math.hypot(a, b) / r; return d < 0.2 ? 0xffffff : d < 0.5 ? 0xb9c7cc : d < 0.8 ? 0xf0f5f5 : 0x8d9ba1; }, x, y, z);
}
/** A window: the black rubber, the glass with the sky in its upper part, a soft reflection, the bar where it slides. */
function pane(s: Shell, q: P2[], rim: number, slide = 0, base = 0, r = 0.05) {
  const g = soft(q, r), X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), w = x1 - x0, tint = (y: number) => mix(INSIDE, 0x33434d, (y - y0) / (y1 - y0));
  s.on(grow(g, rim), RUBBER, base + 0.006); s.on(g, (_x, y) => tint(y), base + 0.011);
  s.on([[x0 + w * 0.12, y0 + 0.02], [x0 + w * 0.36, y0 + 0.02], [x0 + w * 0.56, y1 - 0.02], [x0 + w * 0.3, y1 - 0.02]], (_x, y) => mix(tint(y), SKY, 0.12 + 0.5 * (y - y0) / (y1 - y0)), base + 0.013);
  if (slide) { s.line([[x0 + w * slide, y0], [x0 + w * slide, y1]], 0.02, 0x8d9294, base + 0.015); s.line([[x0 + w * slide + 0.018, y0], [x0 + w * slide + 0.018, y1]], 0.016, RUBBER, base + 0.015); }
}
/** The windscreen, on the slope between the roof (x0) and the bonnet (x1): the seats and the wheel seen through it, the
 *  sky in its upper part, the wipers lying low across it. */
function screen(s: Shell, x0: number, x1: number, z0: number, z1: number, band: number | null) {
  const m = (a: number, b: number, t: number) => a + (b - a) * t, tint = (t: number) => mix(0x3a4a54, 0x18211f, t * 1.3);
  s.top(x0 - 0.012, x1 + 0.014, [-z0 - 0.035, z0 + 0.035], [-z1 - 0.035, z1 + 0.035], RUBBER, 0.008, 2);
  s.top(x0, x1, [-z0, z0], [-z1, z1], (x) => tint((x - x0) / (x1 - x0)), 0.014, 4);
  const at = (t: number, z: number): P2 => [m(x0, x1, t), z];
  for (const z of [0.36, -0.36]) { s.lie(soft([at(0.98, z - 0.24), at(0.55, z - 0.21), at(0.55, z + 0.21), at(0.98, z + 0.24)], 0.06), 0x0e1315, 0.0165); s.lie(soft([at(0.52, z - 0.12), at(0.26, z - 0.1), at(0.26, z + 0.1), at(0.52, z + 0.12)], 0.05), 0x11181b, 0.0165); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI, b = (i + 1) / 12 * Math.PI, P = (g: number, k: number) => at(0.98 - Math.sin(g) * k * 0.42, 0.36 + Math.cos(g) * k * 0.19); s.lie([P(a, 1), P(b, 1), P(b, 0.84), P(a, 0.84)], 0x39444a, 0.018); }
  s.lie(soft([at(0.07, -0.13), at(0.2, -0.13), at(0.2, 0.13), at(0.07, 0.13)], 0.03), 0x0c1012, 0.018);
  s.top(m(x0, x1, 0.04), m(x0, x1, 0.96), [-z0 * 0.72, -z0 * 0.3], [-z1 * 0.95, -z1 * 0.62], (x) => mix(tint((x - x0) / (x1 - x0)), 0x5a6d78, 0.55 * (1 - (x - x0) / (x1 - x0))), 0.019, 2, 2);
  if (band !== null) s.top(x0 + 0.004, m(x0, x1, 0.15), [-z0, z0], [-m(z0, z1, 0.15), m(z0, z1, 0.15)], band, 0.02, 1);
  for (const z of [0.6, 0.02]) { const xa = x1 + 0.012, a: V3 = [xa, s.over(xa, z) + 0.03, z], w = (t: number, zz: number): V3 => [m(x0, x1, t), s.over(m(x0, x1, t), zz) + 0.035, zz]; s.rod(a, w(0.82, z - 0.24), 0.011, RUBBER, 4); s.rod(w(0.93, z - 0.02), w(0.76, z - 0.5), 0.009, RUBBER, 4); }
}
type Rim = 'steel' | 'disc' | 'star';
/** A wheel, lying at the origin with its outside towards +z. */
function wheel(r: number, w: number, rim: Rim, metal: number): THREE.BufferGeometry {
  const s = new Shell([[0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]], [[0, 0], [1, 0]], 0), R = r * 0.64, turn = (p: P2[], n = 22) => new THREE.LatheGeometry((far ? p.filter((_, i) => i % 3 === 0 || i === p.length - 1) : p).map(q => new THREE.Vector2(...q)), far ? 10 : n).rotateX(Math.PI / 2);
  const lug = (x: number, y: number, z: number) => { const d = Math.hypot(x, y); return far ? 0x1d1d1d : d > r - 0.03 ? (Math.round((Math.atan2(y, x) / Math.PI / 2 + 1) * 36) % 2 ? 0x0f0f10 : 0x2b2a29) : Math.abs(z) > w / 2 - 0.012 ? 0x262627 : 0x1b1b1c; };
  s.add(turn([[R * 0.98, -w / 2 + 0.02], [r - 0.05, -w / 2], [r - 0.012, -w / 2 + 0.03], [r, -w / 4], [r, w / 4], [r - 0.012, w / 2 - 0.03], [r - 0.045, w / 2 - 0.002], [(r + R) / 2, w / 2 + 0.006], [R + 0.02, w / 2 - 0.004], [R, w / 2 - 0.03]], 36), lug);
  s.add(new THREE.CylinderGeometry(R, R, w * 0.36, 16).rotateX(Math.PI / 2), 0x101011);
  const f = w / 2 - 0.02, D = (rr: number, z: number, hex: number, n = 20) => s.add(new THREE.CylinderGeometry(rr, rr, 0.012, n).rotateX(Math.PI / 2), hex, 0, 0, z);
  s.add(turn([[R * 0.2, f - 0.004], [R * 0.4, f - 0.008], [R * 0.5, f - 0.03], [R * 0.68, f - 0.042], [R * 0.8, f - 0.062], [R * 0.86, f - 0.03], [R * 0.93, f - 0.004], [R, f + 0.012], [R + 0.014, f]].reverse() as P2[]), (x, y) => { const d = Math.hypot(x, y) / R; return d > 0.72 && d < 0.84 ? mix(metal, 0x1a1512, 0.62) : d < 0.55 && d > 0.45 ? mix(metal, 0x1a1512, 0.3) : metal; });
  const ring = (n: number, rr: number, rad: number, z: number, hex: number, k = 7) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; s.add(new THREE.CylinderGeometry(rad, rad, 0.014, k).rotateX(Math.PI / 2), hex, Math.cos(a) * rr, Math.sin(a) * rr, z); } };
  if (rim === 'star') { D(R * 0.95, f - 0.012, metal); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, g = new THREE.CircleGeometry(R * 0.36, 3, -0.52, 1.04).translate(R * 0.42, 0, 0).scale(1.18, 1.15, 1).rotateZ(a); s.add(g, 0x26282a, 0, 0, f + 0.0); } D(R * 0.26, f + 0.008, metal); D(R * 0.13, f + 0.016, 0x8b9092, 10); }
  else { ring(rim === 'steel' ? 8 : 10, R * 0.69, R * (rim === 'steel' ? 0.125 : 0.1), f - 0.036, 0x0c0c0d);   // (big enough that you see them go round)
     ring(5, R * 0.36, R * 0.05, f + 0.002, rim === 'steel' ? 0x5a4232 : 0x6b6c6d, 6); s.add(new THREE.CylinderGeometry(R * 0.15, R * 0.19, 0.05, 10).rotateX(Math.PI / 2), rim === 'steel' ? 0x6e5140 : 0x9a9d9f, 0, 0, f + 0.03); }
  return s.done();
}

interface Made { s: Shell; r: number; axles: P2; track: number; wide: number; rim: Rim; metal: number; L: number }
interface Look { paint: number; plate: number }

/** The long jeep: flat pressed sides, a short upright windscreen over a high cowl, a six-cornered black nose round the
 *  lamps, bent-steel arches, and the hard top's back part standing proud of the body. */
function trax({ paint, plate }: Look): Made {
  const W = 0.87, back: P2[] = [[-1.84, 0.74], [-1.68, 0.99], [-1.02, 0.99], [-0.74, 0.56]], front: P2[] = [[0.76, 0.56], [1.05, 0.97], [1.75, 0.97], [1.96, 0.76]], RUST = 0x7a4a2c;
  const s = new Shell([[-2.24, 1.98, 1.93, 1.3, W, 0.8, 0.07], [-2.2, 2.0, 1.95, 1.3, W, 0.81, 0.07], [0.36, 2.02, 1.97, 1.3, W, 0.81, 0.07], [0.43, 1.995, 1.96, 1.3, W, 0.81, 0.06], [0.455, 1.91, 1.895, 1.3, W, 0.815, 0.05], [0.64, 1.43, 1.415, 1.29, W, 0.835, 0.03], [0.69, 1.35, 1.335, 1.28, W, 0.84, 0.03], [0.88, 1.33, 1.31, 1.265, W, 0.84, 0.03], [2.02, 1.21, 1.185, 1.14, W, 0.84, 0.03], [2.08, 1.19, 1.165, 1.12, 0.85, 0.82, 0.03], [2.2, 1.14, 1.115, 1.08, 0.8, 0.77, 0.03]],
    [[-2.24, 0.74], ...back, ...front, [2.2, 0.78]], paint);
  s.body(0.4); s.arch(back, paint, 0.035, 0.055); s.arch(front, paint, 0.035, 0.055);
  s.box(3.9, 0.5, 1.02, IRON, -0.1, 0.72); s.box(4.1, 0.12, 0.8, IRON, -0.02, 0.5);
  // the bonnet: its raised middle, narrower towards the nose, the catch, the gap behind it, the slot in the cowl
  for (const [o, a, b, hex] of [[0.012, 0.56, 0.5, mix(paint, 0x4a453e, 0.45)], [0.026, 0.545, 0.485, paint]] as const) s.top(0.93, 1.97, [-a, a], [-b, b], hex, o, 1, 2);
  for (const z of [0.42, -0.42]) s.top(1.02, 1.9, [z - 0.012, z + 0.012], [z * 0.9 - 0.012, z * 0.9 + 0.012], mix(paint, 0x4a453e, 0.3), 0.029, 1, 1);
  s.top(0.89, 0.905, [-0.82, 0.82], [-0.82, 0.82], SEAM, 0.008, 1, 4); s.rod([1.93, 1.265, 0.3], [1.93, 1.265, 0.42], 0.02, 0xb9bcbd); s.box(0.03, 0.035, 0.17, RUBBER, 0.678, 1.385, -0.52);
  // the doors with their windows; the hard top's back part, bulging out, with its own
  pane(s, [[-0.1, 1.39], [0.5, 1.39], [0.36, 1.84], [-0.1, 1.84]], 0.028, 0.44); pane(s, [[-0.92, 1.39], [-0.25, 1.39], [-0.25, 1.84], [-0.92, 1.84]], 0.028, 0.5);
  s.rise(soft([[-2.21, 1.31], [-1.13, 1.31], [-1.13, 1.88], [-2.21, 1.88]], 0.06), paint, 0.045, 0.045); s.line([[-2.24, 1.295], [-1.1, 1.295]], 0.022, 0x6d675c); pane(s, [[-2.04, 1.42], [-1.3, 1.42], [-1.3, 1.82], [-2.0, 1.82]], 0.026, 0.5, 0.045);
  s.line([[-1.05, 1.88], [-1.05, 1.02]], 0.014); s.line([[-0.175, 1.88], [-0.175, 0.6]], 0.016); s.line([[0.555, 1.32], [0.6, 1.2], [0.6, 0.59], [-0.74, 0.59]], 0.016); s.line([[0.405, 1.87], [0.565, 1.34]], 0.045, RUBBER, 0.007);
  for (const [a, b, y] of [[-0.1, 0.53, 1.1], [-0.1, 0.53, 0.8], [-0.94, -0.26, 1.1], [-0.79, -0.26, 0.8]]) s.rib(a, b, y); s.rib(-2.14, -1.14, 1.14);
  s.rise([[0.86, 1.04], [1.8, 1.04], [1.74, 1.14], [0.8, 1.17]], mix(paint, 0xffffff, 0.1), 0.014, 0.018);
  for (const x of [-0.92, -0.02]) { s.pair(0.05, 0.05, 0.02, 0x4a4b4c, x, 1.225, W + 0.012); s.pair(0.13, 0.026, 0.02, 0x303133, x + 0.05, 1.225, W + 0.034); }
  for (const [x, y] of [[0.6, 1.2], [0.6, 0.72], [-0.16, 1.2], [-0.16, 0.72]]) { s.pair(0.15, 0.06, 0.016, mix(paint, 0x4a453e, 0.25), x, y, W + 0.006); s.rod([x, y - 0.04, W + 0.018], [x, y + 0.04, W + 0.018], 0.011, 0x77736a, 5); s.rod([x, y - 0.04, -W - 0.018], [x, y + 0.04, -W - 0.018], 0.011, 0x77736a, 5); }
  // rust where the water sits: the sill, the foot of the arches
  s.line([[0.72, 0.575], [-0.72, 0.575]], 0.02, RUST, 0.006); s.line([[0.64, 0.66], [0.72, 0.6]], 0.05, mix(paint, RUST, 0.7), 0.006); s.line([[-1.84, 0.78], [-2.2, 0.765]], 0.02, RUST, 0.006);
  s.pair(0.075, 0.1, 0.03, 0x5b5248, 1.89, 1.08, 0.876); s.pair(0.06, 0.085, 0.04, 0xd98b2b, 1.89, 1.08, 0.876);
  // the nose: a black six-cornered frame, lamps in painted panels, the barred grille, the louvres under it
  const face = (pts: P2[], hex: number, x: number) => { const p: number[] = []; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(...q)), [])) { const [A, B, C] = [pts[a], pts[b], pts[c]], k = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0 ? [A, C, B] : [A, B, C]; for (const q of k) p.push(x, q[1], q[0]); } s.tris(p, hex); };
  const q = [[-0.62, 0.71], [0.62, 0.71], [0.84, 0.84], [0.84, 1.13], [-0.84, 1.13], [-0.84, 0.84]] as P2[], inn = grow(q, -0.035), rim: number[] = [];
  face(inn, 0x101112, 2.2); q.forEach((a, i) => { const j = (i + 1) % 6, b = q[j], c = inn[j], d = inn[i], V = (v: P2, x: number): V3 => [x, v[1], v[0]], quad = (A: V3, B: V3, C: V3, D: V3) => rim.push(...A, ...C, ...B, ...A, ...D, ...C); quad(V(a, 2.26), V(b, 2.26), V(c, 2.26), V(d, 2.26)); quad(V(a, 2.1), V(b, 2.1), V(b, 2.26), V(a, 2.26)); quad(V(d, 2.26), V(c, 2.26), V(c, 2.2), V(d, 2.2)); }); s.tris(rim, 0x232426);
  for (const z of [1, -1]) { face([[z * 0.44, 0.745], [z * 0.61, 0.745], [z * 0.805, 0.86], [z * 0.805, 1.095], [z * 0.44, 1.095]], paint, 2.215); lamp(s, 2.22, 0.935, z * 0.575, 0.115); s.add(new THREE.SphereGeometry(0.034, 10, 6).scale(0.7, 1, 1), 0xb4431c, 2.225, 0.955, z * 0.752); }
  for (let i = 0; i < 9; i++) s.box(0.03, 0.013, 0.86, 0x3b3d40, 2.225, 0.765 + i * 0.039); for (const z of [-0.42, -0.21, 0, 0.21, 0.42]) s.box(0.036, 0.34, 0.014, 0x2a2b2e, 2.228, 0.925, z);
  s.box(0.08, 0.2, 1.06, mix(paint, 0x4a453e, 0.12), 2.17, 0.62); for (const y of [0.56, 0.6, 0.64, 0.68]) for (const z of [-0.25, 0.25]) { s.box(0.02, 0.018, 0.4, 0x1c1c1d, 2.205, y, z); s.box(0.03, 0.008, 0.4, paint, 2.21, y + 0.013, z); }
  // the steel channel of a bumper on its two irons, rust along its lips; the plate at its left end
  s.sweep(bar(2.47, 0.84, 0.12, 0.24, 0.02), 0.45, 0.62, 0x55626c, 0.03, 0.006); for (const y of [0.45, 0.61]) s.sweep(bar(2.487, 0.857, 0.13, 0.25, 0.02), y, y + 0.016, mix(0x55626c, RUST, 0.75), 0.05, 0.004); for (const z of [0.42, -0.42]) s.box(0.34, 0.09, 0.06, IRON, 2.3, 0.53, z);
  s.box(0.014, 0.12, 0.4, 0x2a2a2a, 2.484, 0.535, -0.5); s.box(0.018, 0.1, 0.38, plate, 2.487, 0.535, -0.5);
  // the windscreen, its painted line, the two black flaps on the forehead above
  screen(s, 0.468, 0.622, 0.71, 0.745, null); s.top(0.497, 0.503, [-0.7, 0.7], [-0.7, 0.7], 0xd8602a, 0.021, 1); for (const z of [0.42, -0.42]) { s.add(new THREE.BoxGeometry(0.03, 0.085, 0.36).rotateZ(0.29), 0x1f1c1a, 0.447, 1.945, z); s.add(new THREE.BoxGeometry(0.012, 0.06, 0.32).rotateZ(0.29), 0x3a322c, 0.466, 1.95, z); }
  // the roof's edges, the steps, small mirrors on their stalks
  for (const z of [1, -1]) { s.rod([-2.2, 1.905, z * 0.825], [0.4, 1.925, z * 0.825], 0.014, mix(paint, 0x4a453e, 0.2), 5); s.rod([0.5, 1.36, z * 0.86], [0.56, 1.5, z * 0.98], 0.01, IRON, 4); s.add(pillow(0.05, 0.19, 0.12), 0x1b1c1d, 0.565, 1.55, z * 1.0); }
  for (const z of [1, -1]) { s.box(1.42, 0.035, 0.19, 0x54392c, -0.02, 0.41, z * 0.95); s.box(1.42, 0.06, 0.02, 0x6a4631, -0.02, 0.4, z * 1.045); } for (const x of [-0.5, 0.5]) s.pair(0.05, 0.08, 0.36, IRON, x, 0.45, 0.72);
  // the back: spare wheel on the door, glass, lamps, bumper
  s.add(wheel(0.36, 0.2, 'steel', 0x8b8174).rotateY(-Math.PI / 2), 0x1f1f20, -2.36, 1.12, -0.12);
  s.box(0.014, 0.4, 1.06, RUBBER, -2.246, 1.62); s.box(0.014, 0.34, 1.0, (_x, y) => mix(INSIDE, 0x33434d, y * 3 + 0.5), -2.254, 1.62); s.pair(0.016, 1.05, 0.016, SEAM, -2.246, 1.3, 0.66);
  for (const z of [1, -1]) { s.box(0.04, 0.24, 0.12, 0xa3241f, -2.255, 1.02, z * 0.76); s.box(0.042, 0.08, 0.12, 0xd07a1c, -2.256, 1.18, z * 0.76); }
  s.sweep(tail(-2.34, 0.82, 0.08, 0.12), 0.5, 0.63, IRON, 0.06, 0.01); s.box(0.02, 0.12, 0.4, plate, -2.35, 0.565, 0.5);
  for (const z of [-0.5, -0.17, 0.17, 0.5]) s.top(-2.1, 0.3, [z - 0.02, z + 0.02], [z - 0.02, z + 0.02], mix(paint, 0x4a453e, 0.14), 0.01, 1, 1);
  return { s, r: 0.385, axles: [1.42, -1.35], track: 0.76, wide: 0.23, rim: 'steel', metal: 0x86705a, L: 4.75 };
}

/** The white box: a tall glasshouse, a black grille between square lamps, a deep black bumper with a guard over it, fat
 *  grey flares round the wheels. */
function sumo({ paint, plate }: Look): Made {
  const W = 0.85, back = round(-1.28, 0.36, 0.47, 0.5), front = round(1.36, 0.36, 0.47, 0.5), GREY = 0x6a6d6f, BLACK = 0x242527;
  const s = new Shell([[-2.2, 1.24, 1.21, 1.13, 0.83, 0.8, 0.04], [-2.17, 1.34, 1.31, 1.17, W, 0.8, 0.05], [-2.09, 1.86, 1.81, 1.18, W, 0.735, 0.08], [-2.02, 1.9, 1.855, 1.18, W, 0.735, 0.08], [0.14, 1.92, 1.875, 1.18, W, 0.735, 0.08], [0.25, 1.89, 1.85, 1.18, W, 0.735, 0.08], [0.29, 1.85, 1.815, 1.18, W, 0.735, 0.07], [0.76, 1.27, 1.25, 1.18, W, 0.8, 0.04], [0.8, 1.24, 1.215, 1.165, W, 0.8, 0.05], [1.4, 1.2, 1.17, 1.11, W, 0.8, 0.06], [1.9, 1.13, 1.1, 1.04, W, 0.79, 0.06], [2.06, 1.08, 1.05, 1.0, 0.84, 0.78, 0.05], [2.13, 1.02, 1.0, 0.96, 0.82, 0.77, 0.04]],
    [[-2.2, 0.55], [-1.76, 0.5], ...back, ...front, [1.84, 0.5], [2.13, 0.55]], paint);
  s.body(); s.arch(back, GREY, 0.075, 0.11); s.arch(front, GREY, 0.075, 0.11);
  s.box(3.9, 0.46, 1.0, IRON, 0, 0.62);
  pane(s, [[-0.16, 1.25], [0.62, 1.25], [0.27, 1.71], [-0.16, 1.71]], 0.022); pane(s, [[-1.02, 1.25], [-0.29, 1.25], [-0.29, 1.71], [-1.02, 1.71]], 0.022, 0.72); pane(s, [[-2.0, 1.25], [-1.17, 1.25], [-1.17, 1.71], [-1.95, 1.71]], 0.022, 0.5);
  s.line([[-0.225, 1.77], [-0.225, 0.52]], 0.013); s.line([[0.33, 1.74], [0.72, 1.23], [0.72, 0.74], [0.8, 0.54], [-0.74, 0.54]], 0.013); s.line([[-1.09, 1.77], [-1.09, 0.95], [-0.9, 0.7]], 0.013);
  s.rib(-2.14, 0.66, 1.12, 0.022, 0.009); s.rib(-0.72, 0.68, 0.74, 0.05, 0.014); s.line([[0.86, 1.05], [1.95, 0.97]], 0.012, 0xb4b5b2);
  for (const x of [-0.94, -0.06]) { s.pair(0.17, 0.055, 0.012, 0x3a3b3d, x, 1.06, W + 0.006); s.pair(0.15, 0.028, 0.022, RUBBER, x, 1.066, W + 0.016); } s.pair(0.07, 0.035, 0.02, 0xe07a1e, 0.98, 0.98, W + 0.006);
  screen(s, 0.315, 0.735, 0.635, 0.71, null); for (const z of [0.44, -0.44]) s.top(0.32, 0.375, [z - 0.17, z + 0.17], [z - 0.17, z + 0.17], 0x2f7a7c, 0.021, 1, 2);
  s.lie([[0.33, -0.6], [0.4, -0.6], [0.4, -0.5], [0.33, -0.5]], 0xdfe6e4, 0.022); s.lie([[0.41, -0.6], [0.45, -0.6], [0.45, -0.52], [0.41, -0.52]], 0x7fb6b8, 0.022);
  for (const z of [1, -1]) { s.rod([0.56, 1.29, z * 0.81], [0.6, 1.33, z * 0.93], 0.02, RUBBER, 5); s.add(pillow(0.1, 0.17, 0.22), 0x1d1e20, 0.61, 1.38, z * 1.0); s.box(0.006, 0.13, 0.17, 0x8c9aa0, 0.558, 1.38, z * 1.0); s.rod([-2.02, 1.785, z * 0.752], [0.26, 1.8, z * 0.752], 0.013, mix(paint, 0x4a453e, 0.25), 5); }
  // the bonnet's shut lines, two washers, and the red swooshes spreading back from the nose
  for (const z of [1, -1]) {
    s.top(0.85, 2.1, [z * 0.735 - 0.006, z * 0.735 + 0.006], [z * 0.7 - 0.006, z * 0.7 + 0.006], SEAM, 0.007, 4, 1); s.box(0.03, 0.012, 0.03, RUBBER, 1.0, 1.235, z * 0.3);
    const c: P2[] = [[2.11, 0.068], [2.06, 0.072], [1.9, 0.095], [1.75, 0.13], [1.5, 0.21], [1.25, 0.34], [1.05, 0.52]], w = [0.034, 0.034, 0.033, 0.028, 0.02, 0.012, 0.004]; for (let i = 1; i < 7; i++) s.lie([[c[i - 1][0], z * (c[i - 1][1] - w[i - 1])], [c[i][0], z * (c[i][1] - w[i])], [c[i][0], z * (c[i][1] + w[i])], [c[i - 1][0], z * (c[i - 1][1] + w[i - 1])]], mix(0xc9372a, 0xe0934a, i / 7), 0.012);
  }
  // the face: the ribbed black grille, lamps with their reflectors, orange corners
  s.sweep(bar(2.155, 0.83, 0.07, 0.12), 0.78, 1.0, 0x1c1d1f, 0.05); for (const y of [0.83, 0.87, 0.91, 0.95]) s.box(0.024, 0.016, 0.76, 0x404347, 2.16, y); s.box(0.03, 0.03, 0.8, 0x35383b, 2.158, 0.985);
  for (const z of [1, -1]) {
    s.box(0.02, 0.17, 0.28, 0x3b3f42, 2.155, 0.89, z * 0.55); s.add(new THREE.BoxGeometry(0.016, 0.145, 0.25, 1, 4, 4), (_x, y, zz) => mix(0xffffff, 0xa3b1b6, Math.hypot(y * 1.5, zz) * 7), 2.166, 0.89, z * 0.55); s.add(new THREE.SphereGeometry(0.024, 8, 6).scale(0.3, 1, 1), 0xffffff, 2.174, 0.89, z * 0.55);
    s.sweep(z > 0 ? [[2.03, 0.842], [2.1, 0.835], [2.145, 0.8], [2.17, 0.69]] : [[2.17, -0.69], [2.145, -0.8], [2.1, -0.835], [2.03, -0.842]], 0.815, 0.965, 0xe07f22, 0.03, 0.01);
  }
  // the deep bumper wrapped round the corners, its slots and lower lip, fog lamps, the guard, the plate
  s.sweep(bar(2.3, 0.885, 0.2, 0.44, 0.03), 0.44, 0.75, (_x, y) => mix(0x17181a, 0x303236, (y - 0.44) / 0.3), 0.2, 0.035); s.sweep(bar(2.24, 0.76, 0.16, 0.34, 0.03), 0.3, 0.45, 0x18191b, 0.12, 0.03); s.sweep(bar(2.315, 0.9, 0.2, 0.44, 0.03), 0.7, 0.735, 0x37393d, 0.05, 0.012);
  for (const z of [1, -1]) { s.box(0.03, 0.05, 0.3, 0x0b0b0c, 2.312, 0.51, z * 0.5); lamp(s, 2.272, 0.37, z * 0.42, 0.055); }
  { const R = (a: V3, b: V3) => s.rod(a, b, 0.017, BLACK, 6), hi = bar(2.36, 0.86, 0.1, 0.24).map(([x, z]): V3 => [x, 1.03, z]), lo = hi.map(([x, , z]): V3 => [x, 0.8, z]); for (const L of [hi, lo]) for (let i = 1; i < L.length; i++) R(L[i - 1], L[i]); for (const z of [0.345, -0.345, 0.77, -0.77]) R([2.36, z > 0.7 || z < -0.7 ? 0.8 : 0.42, z], [2.36, 1.03, z]); for (const z of [1, -1]) R([2.12, 0.8, z * 0.86], [2.12, 1.03, z * 0.86]); }
  s.box(0.014, 0.15, 0.52, 0x111112, 2.335, 0.61); s.box(0.018, 0.12, 0.49, plate, 2.338, 0.61);
  // the tube steps, the mudflaps
  for (const z of [1, -1]) { s.rod([-0.7, 0.4, z * 0.95], [0.78, 0.4, z * 0.95], 0.032, 0x8b8f91, 8); for (const x of [-0.5, 0.05, 0.6]) s.rod([x, 0.44, z * 0.7], [x, 0.4, z * 0.95], 0.018, IRON, 5); s.box(0.012, 0.24, 0.2, 0x17181a, -1.76, 0.36, z * 0.76); }
  // the back: its door, glass, tall lamps, bumper
  s.add(new THREE.BoxGeometry(0.016, 0.42, 1.16).rotateZ(-0.15), RUBBER, -2.14, 1.55); s.add(new THREE.BoxGeometry(0.016, 0.37, 1.1).rotateZ(-0.15), (_x, y) => mix(INSIDE, 0x33434d, y * 3 + 0.5), -2.15, 1.55); s.pair(0.014, 0.62, 0.014, SEAM, -2.206, 0.86, 0.66);
  for (const z of [1, -1]) { s.box(0.04, 0.3, 0.12, 0xa8231f, -2.2, 0.95, z * 0.745); s.box(0.042, 0.09, 0.12, 0xe07a1e, -2.202, 1.06, z * 0.745); }
  s.sweep(tail(-2.3, 0.86, 0.12, 0.3), 0.45, 0.63, 0x232426, 0.1, 0.02); s.box(0.02, 0.12, 0.5, plate, -2.215, 0.78);
  for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) s.top(-1.9, 0.05, [z - 0.03, z + 0.03], [z - 0.03, z + 0.03], mix(paint, 0x4a453e, 0.12), 0.01, 1, 1);
  return { s, r: 0.365, axles: [1.36, -1.28], track: 0.75, wide: 0.23, rim: 'disc', metal: 0xa9adaf, L: 4.65 };
}

/** The silver family wagon: round shoulders, a high flat bonnet with two dark stripes, big lamps bent round the corners,
 *  painted flames along the doors. */
function qualis({ paint, plate }: Look): Made {
  const W = 0.83, back = round(-1.3, 0.33, 0.41, 0.42), front = round(1.42, 0.33, 0.42, 0.42), DARK = 0x2d3033, LINE = mix(paint, 0x4a5058, 0.4);
  const s = new Shell([[-2.3, 1.1, 1.07, 0.98, 0.79, 0.75, 0.06], [-2.27, 1.26, 1.23, 1.03, 0.82, 0.76, 0.06], [-2.18, 1.7, 1.64, 1.08, W, 0.72, 0.1], [-2.1, 1.8, 1.745, 1.08, W, 0.715, 0.12], [-1.95, 1.845, 1.79, 1.08, W, 0.715, 0.12], [-1.0, 1.865, 1.81, 1.08, W, 0.715, 0.12], [0.0, 1.86, 1.805, 1.08, W, 0.715, 0.12], [0.18, 1.825, 1.775, 1.08, W, 0.715, 0.11], [0.26, 1.775, 1.735, 1.08, W, 0.72, 0.1], [0.84, 1.18, 1.155, 1.08, W, 0.78, 0.06], [0.88, 1.16, 1.135, 1.07, W, 0.78, 0.07], [1.4, 1.115, 1.085, 1.01, W, 0.77, 0.08], [1.8, 1.06, 1.03, 0.95, 0.825, 0.76, 0.08], [2.04, 1.0, 0.97, 0.9, 0.805, 0.74, 0.08], [2.15, 0.95, 0.925, 0.86, 0.785, 0.725, 0.07], [2.2, 0.89, 0.87, 0.82, 0.76, 0.71, 0.05]],
    [[-2.3, 0.48], [-1.74, 0.42], ...back, ...front, [1.87, 0.42], [2.2, 0.48]], paint);
  s.body(0.7); s.arch(back, paint, 0.03, 0.07); s.arch(front, paint, 0.045, 0.09);
  s.box(4.0, 0.4, 0.98, IRON, 0, 0.52);
  pane(s, [[-0.2, 1.15], [0.62, 1.15], [0.24, 1.6], [-0.2, 1.6]], 0.016, 0, 0, 0.07); pane(s, [[-1.12, 1.15], [-0.38, 1.15], [-0.38, 1.61], [-1.08, 1.61]], 0.02, 0.45, 0, 0.07); pane(s, [[-2.08, 1.17], [-1.28, 1.15], [-1.28, 1.59], [-2.0, 1.59]], 0.018, 0, 0, 0.09);
  s.line([[-0.29, 1.68], [-0.29, 0.44]], 0.012); s.line([[0.33, 1.63], [0.75, 1.13], [0.8, 0.6], [0.84, 0.46], [-0.82, 0.46]], 0.012); s.line([[-1.2, 1.68], [-1.2, 0.9], [-0.9, 0.66]], 0.012); s.rib(-2.22, 0.74, 1.085, 0.02, 0.008); s.line([[-2.24, 0.62], [-1.8, 0.6]], 0.01, LINE); s.line([[-0.8, 0.58], [0.95, 0.58]], 0.01, LINE);
  for (const x of [-1.04, -0.13]) { s.pair(0.17, 0.055, 0.01, mix(paint, 0x2a2c2e, 0.55), x, 1.0, W + 0.006); s.pair(0.15, 0.03, 0.022, 0x242628, x, 1.004, W + 0.014); }
  // the painted flames, orange running into yellow and into the silver; a dark violet streak behind each
  const HOT = [paint, 0xd9703e, 0xe59a45, 0xe8c25c, mix(paint, 0xe8c25c, 0.4), paint];
  s.streak([[-2.2, 0.99], [-1.9, 1.0], [-1.6, 0.995], [-1.35, 0.975], [-1.16, 0.94], [-1.08, 0.9], [-1.14, 0.865], [-1.3, 0.855], [-1.6, 0.85], [-1.9, 0.83], [-2.24, 0.81]], [0.01, 0.05, 0.08, 0.12, 0.14, 0.14, 0.12, 0.09, 0.08, 0.07, 0.04], HOT);
  s.streak([[0.92, 0.83], [0.6, 0.85], [0.3, 0.845], [0.08, 0.825], [-0.06, 0.785], [-0.02, 0.74], [0.12, 0.715], [0.3, 0.7]], [0.04, 0.09, 0.13, 0.15, 0.14, 0.11, 0.06, 0.01], [...HOT].reverse()); s.streak([[0.05, 0.775], [-0.25, 0.77], [-0.68, 0.79]], [0.07, 0.05, 0.01], [paint, 0xe8c25c, 0xd9703e, paint]);
  s.on([[-2.24, 0.9], [-1.5, 0.915], [-2.24, 0.935]], 0x5a5468, 0.007); s.on([[0.78, 0.69], [0.12, 0.79], [0.78, 0.745]], 0x5a5468, 0.009);
  screen(s, 0.29, 0.805, 0.585, 0.675, null);
  for (const z of [1, -1]) { s.rod([0.6, 1.17, z * 0.81], [0.66, 1.2, z * 0.92], 0.024, 0x2a2c2e, 5); s.add(pillow(0.11, 0.22, 0.15), 0xb3babf, 0.66, 1.29, z * 0.96); s.box(0.006, 0.17, 0.11, 0x73828a, 0.603, 1.29, z * 0.96); s.rod([-2.08, 1.675, z * 0.742], [0.2, 1.705, z * 0.742], 0.013, LINE, 5); }
  // the bonnet: the dark air slot under the glass, the two stripes, the shut lines
  s.top(0.87, 0.93, [-0.5, 0.5], [-0.48, 0.48], 0x25272a, 0.008, 1, 4); for (const z of [1, -1]) { s.top(0.95, 2.13, z > 0 ? [0.36, 0.65] : [-0.65, -0.36], z > 0 ? [0.32, 0.6] : [-0.6, -0.32], DARK, 0.011, 16, 3); s.top(0.9, 2.14, [z * 0.72 - 0.005, z * 0.72 + 0.005], [z * 0.665 - 0.005, z * 0.665 + 0.005], SEAM, 0.009, 14, 1); }
  // the face: the netted grille, narrower below, in its dark frame; big lamps bent round the corners
  const GY = [0.655, 0.865];
  { const p: number[] = [], Z = [0.36, 0.4]; p.push(2.225, GY[0], Z[0], 2.225, GY[0], -Z[0], 2.215, GY[1], -Z[1], 2.225, GY[0], Z[0], 2.215, GY[1], -Z[1], 2.215, GY[1], Z[1]); s.tris(p, 0x141618); }
  for (const y of [0.655, 0.76, 0.865]) s.box(0.03, 0.02, 0.72 + (y - 0.655) * 0.38, 0x2c2f32, 2.228, y); for (let k = 0; k < 2; k++) for (let i = 0; i < 11; i++) for (const f of [1, -1]) s.add(new THREE.BoxGeometry(0.012, 0.115, 0.008).rotateX(f * 0.55), 0x43474b, 2.23, 0.707 + k * 0.105, -0.33 + i * 0.066);
  for (const z of [1, -1]) {
    const wrap = (X: number[], y0: number, y1: number, out: number, hex: Paint) => { const Y = [y0, (y0 + y1) / 2, y1], p: number[] = [], at = (i: number, k: number): V3 => X[i] < 0 ? [2.206 + out, Y[k], z * -X[i]] : [X[i] + out * 0.5, Y[k], z * (s.side(X[i], Y[k]) + out)]; for (let i = 1; i < X.length; i++) for (let k = 1; k < 3; k++) { const q = [at(i - 1, k - 1), at(i, k - 1), at(i, k), at(i - 1, k)]; for (const j of z > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) p.push(...q[j]); } s.tris(p, hex); };   // (a number below 0: a place on the front, that far from the middle)
    wrap([-0.4, -0.6, -0.745, 2.19, 2.15, 2.08, 1.97], 0.65, 0.872, 0.01, 0x3a3e41); wrap([-0.42, -0.5, -0.58, -0.655], 0.665, 0.857, 0.02, (_x, y, zz) => mix(0xffffff, 0xaebabd, Math.hypot((y - 0.76) * 1.4, Math.abs(zz) - 0.55) * 7)); wrap([-0.675, -0.735, 2.185, 2.15, 2.08, 1.99], 0.665, 0.857, 0.022, (_x, y) => mix(0xf3f5f2, 0xc6cdcc, Math.abs(y - 0.76) * 9));
    s.add(new THREE.SphereGeometry(0.03, 8, 6).scale(0.3, 1, 1), 0xffffff, 2.227, 0.765, z * 0.545);
  }
  // the bumper: black round the corners, silver across the middle with a dark slot; the plate
  s.sweep(bar(2.35, 0.86, 0.22, 0.52, 0.05), 0.36, 0.625, (_x, y) => mix(0x17191b, 0x303337, (y - 0.36) / 0.25), 0.18, 0.04); s.sweep([[2.35, 0.69], [2.37, 0.62], [2.402, 0.36], [2.42, 0], [2.402, -0.36], [2.37, -0.62], [2.35, -0.69]], 0.365, 0.63, (_x, y) => mix(0x949ca2, 0xc9d0d4, (y - 0.36) / 0.2), 0.14, 0.035);
  s.sweep([[2.397, 0.46], [2.409, 0.36], [2.427, 0], [2.409, -0.36], [2.397, -0.46]], 0.42, 0.47, 0x151617, 0.02, 0.006); s.box(0.014, 0.13, 0.5, 0x1a1a1a, 2.428, 0.545); s.box(0.018, 0.11, 0.48, plate, 2.432, 0.545);
  // the silver steps with their ribs, the mudflaps
  for (const z of [1, -1]) { s.box(1.62, 0.035, 0.22, 0xc4c8c9, 0.06, 0.34, z * 0.87); s.box(1.62, 0.07, 0.025, 0xd6d9d9, 0.06, 0.325, z * 0.985); s.box(0.012, 0.26, 0.18, 0x17181a, 0.95, 0.3, z * 0.75); s.box(0.012, 0.24, 0.18, 0x17181a, -1.76, 0.32, z * 0.75); } for (const o of [0.8, 0.85, 0.9, 0.95]) s.pair(1.54, 0.008, 0.016, 0x8d9294, 0.06, 0.36, o);
  // the back: glass, lamps, bumper
  s.add(new THREE.BoxGeometry(0.016, 0.44, 1.14).rotateZ(-0.21), RUBBER, -2.235, 1.45); s.add(new THREE.BoxGeometry(0.016, 0.39, 1.08).rotateZ(-0.21), (_x, y) => mix(INSIDE, 0x33434d, y * 3 + 0.5), -2.247, 1.45); s.box(0.014, 0.014, 1.3, SEAM, -2.305, 0.62);
  for (const z of [1, -1]) { s.box(0.05, 0.34, 0.13, 0xad2622, -2.29, 0.88, z * 0.715); s.box(0.052, 0.08, 0.13, 0xe9e4da, -2.292, 0.82, z * 0.715); }
  s.sweep(tail(-2.42, 0.83, 0.14, 0.34), 0.36, 0.56, 0x8f98a0, 0.14, 0.03); s.box(0.02, 0.12, 0.5, plate, -2.31, 0.76);
  return { s, r: 0.335, axles: [1.42, -1.3], track: 0.74, wide: 0.2, rim: 'star', metal: 0xc3c7c6, L: 4.8 };
}

const MAKE: Record<OldCar, (l: Look) => Made> = { trax, sumo, qualis };
/** All of one car's pieces: the body with its fixed wheels in it, or the wheels apart. */
function draw(model: OldCar, look: Look, spin: boolean) {
  const m = MAKE[model](look), one = wheel(m.r, m.wide, m.rim, m.metal), other = one.clone().rotateY(Math.PI), all = [hub(m.s.done())], loose: [THREE.BufferGeometry, number, number][] = [];
  for (const x of m.axles) for (const z of [m.track, -m.track]) { const g = z > 0 ? one : other; if (spin) loose.push([g, x, z]); else all.push(hub(g.clone().translate(x, m.r, z), x, m.r, m.r)); }
  return { m, body: mergeGeometries(all)!, loose };
}
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Build one: the body as a single mesh with its wheels in it, or apart where they need to turn; from `FAR` metres on, a
 *  plain copy of about a third of the triangles stands in for it (so the group holds a THREE.LOD, not a mesh: traffic.ts and
 *  streetlife.ts, which take a car's own mesh, need its near copy). `plate`: the number plate's colour (left blank: no real number). */
const FAR = 75;
/** Where each one's lamps are, for headlights() in drive.ts: front x, y, z, height, width (round where they are equal), then the tail lamps' x, y, z. */
const LAMPS: Record<OldCar, number[]> = { trax: [2.262, 0.935, 0.575, 0.22, 0.22, -2.28, 1.02, 0.76], sumo: [2.18, 0.89, 0.55, 0.14, 0.24, -2.225, 0.95, 0.745], qualis: [2.232, 0.76, 0.545, 0.18, 0.21, -2.32, 0.93, 0.715] };
export function oldCar(model: OldCar, paint: number, plate: number, spin: boolean): { obj: THREE.Group; wheels: THREE.Object3D[]; len: number } {
  const { m, body, loose } = draw(model, { paint, plate }, spin), obj = new THREE.Group(), lod = new THREE.LOD(), near = new THREE.Group();
  far = true; let plain: THREE.BufferGeometry; try { plain = draw(model, { paint, plate }, false).body; } finally { far = false; }
  const wheels: THREE.Object3D[] = loose.map(([g, x, z]) => { const w = new THREE.Mesh(g, mat); w.position.set(x, m.r, z); return w; });
  const a = new THREE.Mesh(body, mat), b = new THREE.Mesh(plain, mat); a.castShadow = a.receiveShadow = b.castShadow = b.receiveShadow = true;
  near.add(a, ...wheels); lod.addLevel(near, 0); lod.addLevel(b, FAR); obj.add(lod); obj.userData.lamps = LAMPS[model]; obj.scale.setScalar(CARS); return { obj, wheels, len: m.L * CARS };
}
