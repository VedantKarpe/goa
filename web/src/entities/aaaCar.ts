// The cars of the realistic pilot (?aaa=1): the same models and measurements (cars.ts), each lofted as one smooth pressed
// body with real cut wheel arches, a curved windscreen, side windows set in dark trim, lamps that wrap round the corners,
// spoked alloys. Same list of parts by colour as carBody.ts. Metres, facing +x, wheels on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Spec } from './cars';

type Part = [THREE.BufferGeometry, number | 'body'];
type V = [number, number, number];
const GLASS = 0x18222c, DARK = 0x1a1b1e, CHROME = 0xb9bdc2, LENS = 0xc4ccd2, RED = 0x8e1015;

/** A smooth curve through points that never overshoots them. */
function curve(K: [number, number][]): (x: number) => number {
  const n = K.length, d = K.slice(1).map((k, i) => (k[1] - K[i][1]) / (k[0] - K[i][0])), m = K.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= K[0][0]) return K[0][1]; if (x >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (x > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], t = (x - K[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * K[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
/** A grid of points (rows of equal length) as a smooth sheet facing away from `mid`; `skip` leaves cells out. */
function sheet(R: V[][], mid: V, skip?: (i: number, k: number) => boolean): THREE.BufferGeometry {
  const n = R[0].length, I: number[] = [], P = R.flat(); let face = 0;
  for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k + 1 < n; k++) {
    const [a, b, c, e] = [i * n + k, (i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1], A = P[a], C = P[c], B = P[b], E = P[e];
    const u = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], v = [E[0] - B[0], E[1] - B[1], E[2] - B[2]];
    face += (u[1] * v[2] - u[2] * v[1]) * ((A[0] + C[0]) / 2 - mid[0]) * 0.3 + (u[2] * v[0] - u[0] * v[2]) * ((A[1] + C[1]) / 2 - mid[1]) + (u[0] * v[1] - u[1] * v[0]) * ((A[2] + C[2]) / 2 - mid[2]);
    I.push(a, b, c, a, c, e);
  }
  if (face < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex(I); g.computeVertexNormals();   // (the normals of the whole sheet, so a cut leaves no crease)
  if (skip) { const J: number[] = []; for (let q = 0, i = 0; i + 1 < R.length; i++) for (let k = 0; k + 1 < n; k++, q += 6) if (!skip(i, k)) J.push(...I.slice(q, q + 6)); g.setIndex(J); }
  return g.toNonIndexed();
}
/** Every face turned away from the wheel's middle line. */
function outward(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); m.copy(a).add(b).add(c); b.sub(a); c.sub(a); if (b.cross(c).dot(m) < 0) { const q = i + 1, w = i + 2; for (const k of ['position', 'normal']) { const t = n.attributes[k]; for (let e = 0; e < 3; e++) { const s = t.getComponent(q, e); t.setComponent(q, e, t.getComponent(w, e)); t.setComponent(w, e, s); } } } }
  const N = n.attributes.normal; for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(N, i); b.fromBufferAttribute(p, i); if (a.dot(b) < 0) N.setXYZ(i, -a.x, -a.y, -a.z); }
  return n;
}

export function aaaCarParts(S: Spec, wheelR: number, wheels: boolean): Part[] {
  const by = new Map<number | 'body', THREE.BufferGeometry[]>(), add = (g: THREE.BufferGeometry, c: number | 'body') => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); let a = by.get(c); if (!a) by.set(c, a = []); a.push(n); };
  const box = (l: number, h: number, w: number, x: number, y: number, z: number, c: number | 'body') => add(new THREE.BoxGeometry(l, h, w).translate(x, y, z), c);
  const { L, W, H } = S, w = W / 2, E = L / 2, y0 = S.clear + 0.03, belt = S.clear + (H - S.clear) * (S.boxy ? 0.57 : 0.55), hh = belt - y0;
  const cabL = L * S.cabin, cabX = (S.boot - S.bonnet) * L / 2 + (S.boxy ? 0.05 : 0), x0 = cabX - cabL / 2, x1 = cabX + cabL / 2;
  const top = curve(S.boxy ? [[-E, 0.88], [-E + 0.08, 0.98], [x0 + 0.25, 1], [x1 - 0.1, 1], [E - 0.35, 0.965], [E - 0.08, 0.9], [E, 0.78]] : [[-E, 0.82], [-E + 0.1, 0.95], [x0 + 0.25, 1], [x1 - 0.1, 0.99], [E - 0.5, 0.9], [E - 0.14, 0.8], [E, 0.66]]);
  const wide = curve(S.boxy ? [[-E, 0.9], [-E + 0.1, 0.975], [-E + 0.4, 1], [0, 1], [E - 0.5, 0.99], [E - 0.14, 0.95], [E, 0.86]] : [[-E, 0.84], [-E + 0.12, 0.945], [-E + 0.5, 0.99], [0, 1], [E - 0.6, 0.985], [E - 0.2, 0.92], [E, 0.78]]);
  const flank = curve([[0, 0.93], [0.1, 0.985], [0.42, 1], [0.7, 0.985], [0.88, 0.945]]);   // the side's bulge by height
  const yt = (x: number) => y0 + hh * top(x), side = (x: number, h: number, s: number, o = 0): V => [x, y0 + (yt(x) - y0) * h, s * (w * wide(x) * flank(h) + o)];
  // ---- the body, its lower edge lifted over the wheels
  const axle = L * 0.33, AR = wheelR * 1.2, foot = (x: number) => { let y = y0 + 0.07 * Math.max(0, Math.abs(x) / E * 6 - 5); for (const c of [axle, -axle]) { const d = Math.abs(x - c); if (d < AR) y = Math.max(y, wheelR + Math.sqrt(AR * AR - d * d)); } return y; };
  const xs: number[] = []; for (const c of [axle, -axle]) { for (let i = 0; i <= 8; i++) xs.push(c + AR * 0.999 * Math.cos(i / 8 * Math.PI)); xs.push(c + AR * 1.002, c - AR * 1.002); }
  for (const x of [-E, -E + 0.03, -E + 0.09, -E + 0.2, -E + 0.36, -0.55, -0.2, 0.2, 0.55, x1 - 0.1, E - 0.4, E - 0.26, E - 0.15, E - 0.07, E - 0.02, E]) if (![axle, -axle].some(c => Math.abs(x - c) < AR * 1.05)) xs.push(x);
  xs.sort((a, b) => a - b);
  const SIDE = 6, CROWN: [number, number][] = [[0.9, 0.955], [0.74, 0.985], [0.4, 1.005]], ring = (x: number): V[] => {
    const yy = yt(x), half = w * wide(x), hb = Math.min(0.8, (foot(x) - y0) / (yy - y0)), Q: [number, number][] = [];
    for (let j = 0; j <= SIDE; j++) { const h = hb + (0.88 - hb) * j / SIDE; Q.push([flank(h), h]); } Q.push(...CROWN);
    const pt = ([z, h]: [number, number], s: number): V => [x, y0 + (yy - y0) * h, s * z * half]; return [...Q.map(q => pt(q, -1)), pt([0, 1.012], 1), ...Q.reverse().map(q => pt(q, 1))]; };
  const rows = xs.map(ring), mid: V = [0, y0 + hh * 0.5, 0]; add(sheet(rows, mid), 'body');
  for (const [r, e] of [[rows[0], -1], [rows[rows.length - 1], 1]] as const) {   // the nose and the tail, gently bowed out
    const cy = y0 + hh * 0.4, R = [[1, 0], [0.95, 0.02], [0.8, 0.036], [0.4, 0.046], [0.02, 0.048]].map(([k, o]) => [...r, r[0]].map((p): V => [p[0] + e * o, cy + (p[1] - cy) * k, p[2] * k]));
    add(sheet(R, [r[0][0] - e * 3, cy, 0]), 'body'); }
  box(L * 0.86, hh * 0.58, W - 0.62, 0, y0 + hh * 0.33, 0, 0x0b0b0c);   // what is dark behind the wheels
  const patch = (a: number, b: number, h0: number, h1: number, s: number, o: number, c: number | 'body', n = 4, m = 3) => { const R: V[][] = []; for (let i = 0; i <= n; i++) { const r: V[] = []; for (let j = 0; j <= m; j++) r.push(side(a + (b - a) * i / n, h0 + (h1 - h0) * j / m, s, o)); R.push(r); } add(sheet(R, mid), c); };
  // ---- the cabin: a silhouette from the boot over the roof to the bonnet, drawn across the car
  const rf = S.boxy ? (S.soft ? 0.2 : 0.5) : 0.74, rb = S.boxy ? 0.1 : 0.34, yr = H - 0.075, yb = belt - 0.035, zb = w * 0.94, zt = w * (S.boxy ? 0.82 : 0.73);
  const half = (y: number) => { const t = Math.min(1, Math.max(0, (y - yb) / (yr - yb))); return zb + (zt - zb) * (t * 0.55 + t * t * 0.45); };
  const sil: [number, number, number][] = [], NB = 4, NR = 7, NF = 5;   // x, y, how far the edge bows
  for (let i = 0; i < NB; i++) { const t = i / NB; sil.push([x0 + rb * (t * 0.8 + t * t * 0.2), yb + (yr - yb) * t, 0.05]); }
  for (let i = 0; i <= NR; i++) { const t = i / NR, k = 2 * t - 1; sil.push([x0 + rb + (cabL - rb - rf) * t, yr + 0.075 * (1 - Math.pow(Math.abs(k), 2.4)), 0.05 * (1 - t) - 0.07 * t]); }
  for (let i = 1; i <= NF; i++) { const t = i / NF; sil.push([x1 - rf + (rf + 0.04) * (t * 0.86 + t * t * 0.14), yr - (yr - yb) * t, -0.07]); }
  const q = [-1, -0.92, -0.62, -0.22, 0.22, 0.62, 0.92, 1], roof: number | 'body' = S.soft ? DARK : 'body', over = sil.map(([x, y, b]) => q.map((z): V => [x + b * z * z, y - 0.03 * z ** 4, z * half(y)]));
  const pane = (i: number, k: number) => k > 0 && k < q.length - 2 && (i < NB || i >= NB + NR), hub: V = [cabX, belt, 0];
  add(sheet(over, hub, pane), roof); add(sheet(over, hub, (i, k) => !pane(i, k)), GLASS);
  const edge = sil.map(([x, y, b]): [number, number] => [x + b, y - 0.03]), edgeY = (x: number) => { let best = yb; for (let i = 0; i + 1 < edge.length; i++) { const [a, c] = [edge[i], edge[i + 1]]; if (x >= a[0] && x <= c[0]) best = Math.max(best, a[1] + (c[1] - a[1]) * (x - a[0]) / Math.max(1e-6, c[0] - a[0])); } return best; };
  const wall = (a: number, b: number, lo: number, gap: number, s: number, o: number, c: number | 'body', n: number) => { const R: V[][] = []; for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n, hi = Math.max(lo + 0.005, edgeY(x) - gap), r: V[] = []; for (let j = 0; j <= 3; j++) { const y = lo + (hi - lo) * j / 3; r.push([x, y, s * (half(y) + o)]); } R.push(r); } add(sheet(R, hub), c); };
  const cuts = cabL > 2.75 ? [0.03, 0.29, 0.62, 0.97] : [0.03, 0.47, 0.97], wx = (u: number) => x0 + 0.1 + (cabL - 0.16) * u;
  for (const s of [-1, 1]) {
    { const R: V[][] = edge.map(([x, y]) => [0, 1, 2, 3].map((j): V => { const yy = yb + (y - yb) * j / 3; return [x, yy, s * half(yy)]; })); add(sheet(R, hub), roof); }
    wall(wx(0.015), wx(0.985), belt + 0.02, 0.05, s, 0.004, DARK, 18);
    for (let i = 0; i + 1 < cuts.length; i++) wall(wx(cuts[i]) + 0.03, wx(cuts[i + 1]) - 0.03, belt + 0.045, 0.085, s, 0.009, GLASS, 9);
    // doors, handles, sills, mirrors
    for (const u of cuts.length > 3 ? [0.1, 0.62, 0.97] : [0.1, 0.47, 0.93]) { const x = wx(u); if (Math.abs(x + axle) > AR && Math.abs(x - axle) > AR) patch(x - 0.006, x + 0.006, 0.1, 0.87, s, 0.002, DARK, 1, 5); }
    for (const u of cuts.length > 3 ? [0.36, 0.68] : [0.2, 0.54]) { const p = side(wx(u), 0.76, s, 0.012); add(new THREE.CapsuleGeometry(0.014, 0.13, 2, 6).rotateZ(Math.PI / 2).translate(p[0] + 0.1, p[1], p[2]), S.soft ? DARK : 'body'); }
    patch(-axle + AR * 1.05, axle - AR * 1.05, 0, S.rails || S.soft ? 0.2 : 0.09, s, 0.006, DARK, 4, 2);
    const mz = s * (zb + 0.1); add(new THREE.SphereGeometry(1, 8, 6).scale(0.07, 0.075, 0.12).translate(x1 - 0.3, belt + 0.09, mz), S.soft ? DARK : 'body'); box(0.012, 0.09, 0.17, x1 - 0.355, belt + 0.09, mz, GLASS); box(0.05, 0.03, 0.12, x1 - 0.29, belt + 0.03, s * zb, DARK);
    // lamps, wrapped round the corners
    if (S.round) { add(new THREE.CylinderGeometry(0.105, 0.105, 0.05, 16).rotateZ(Math.PI / 2).translate(E + 0.02, y0 + hh * 0.56, s * w * 0.6), LENS); add(new THREE.TorusGeometry(0.108, 0.014, 5, 16).rotateY(Math.PI / 2).translate(E + 0.045, y0 + hh * 0.56, s * w * 0.6), DARK); }
    else { patch(E - (S.boxy ? 0.3 : 0.46), E - 0.005, 0.64, 0.87, s, 0.006, LENS, 6, 3); patch(E - (S.boxy ? 0.32 : 0.49), E - 0.005, 0.61, 0.64, s, 0.007, DARK, 6, 1); const t = yt(E) - y0; box(0.03, t * 0.23, w * 0.3, E + 0.022, y0 + t * 0.75, s * w * 0.6, LENS); add(new THREE.CylinderGeometry(t * 0.085, t * 0.085, 0.012, 12).rotateZ(Math.PI / 2).translate(E + 0.036, y0 + t * 0.75, s * w * 0.6), 0x3c444c); }
    { const t = yt(-E) - y0; if (S.boxy) { patch(-E + 0.005, -E + 0.12, 0.5, 0.87, s, 0.006, RED, 3, 3); box(0.03, t * 0.38, w * 0.17, -E - 0.02, y0 + t * 0.68, s * w * 0.74, RED); } else { patch(-E + 0.005, -E + 0.32, 0.66, 0.87, s, 0.006, RED, 5, 3); box(0.03, t * 0.22, w * 0.3, -E - 0.024, y0 + t * 0.76, s * w * 0.62, RED); } }
  }
  // ---- the nose and the tail: grille, bumper intakes, plates, the badge's bar, wipers
  const nt = yt(E) - y0, tt = yt(-E) - y0; box(0.03, nt * 0.16, w * 0.86, E + 0.036, y0 + nt * 0.75, 0, DARK); box(0.035, 0.014, w * 0.86, E + 0.04, y0 + nt * 0.84, 0, CHROME);
  if (S.round) for (let i = -3; i <= 3; i++) box(0.03, nt * 0.5, 0.05, E + 0.044, y0 + nt * 0.62, i * 0.105, 0x0b0b0c);
  box(0.03, nt * 0.24, w * 1.25, E + 0.03, y0 + nt * 0.2, 0, DARK); box(0.03, tt * 0.2, w * 1.4, -E - 0.022, y0 + tt * 0.12, 0, DARK);
  box(0.015, 0.105, 0.44, E + 0.05, y0 + nt * 0.42, 0, 0xf4f3ee); box(0.015, 0.105, 0.44, -E - 0.05, y0 + tt * 0.48, 0, 0xf4f3ee);
  for (const z of [-0.28, 0.2]) add(new THREE.BoxGeometry(0.02, 0.014, 0.5).rotateY(0.12).translate(x1 - 0.015, yb + 0.055, z * w * 1.6), DARK);
  if (S.rails) for (const s of [-1, 1]) add(new THREE.CapsuleGeometry(0.02, cabL * 0.55, 2, 6).rotateZ(Math.PI / 2).translate(cabX - 0.1, H + 0.02, s * zt * 0.9), CHROME);
  if (S.spare) for (const [g, c] of aaaWheel(0.36)) add(g.rotateY(Math.PI / 2).translate(-E - 0.13, y0 + hh * 0.8, 0), c);
  if (wheels) for (const x of [axle, -axle]) for (const s of [-1, 1]) for (const [g, c] of aaaWheel(wheelR)) add(g.translate(x, wheelR, s * (w - 0.115)), c);
  return [...by].map(([c, l]) => [mergeGeometries(l)!, c]);
}

/** A tyre with rounded shoulders, a dark well and a five-spoke alloy (an axle along z). */
export function aaaWheel(r: number): [THREE.BufferGeometry, number][] {
  const lathe = (P: [number, number][], n: number) => { const g = outward(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a * r, b)), n).rotateX(Math.PI / 2)); g.deleteAttribute('uv'); return g; };
  const flat = (g: THREE.BufferGeometry) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); return n; }, alloy: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) alloy.push(flat(new THREE.BoxGeometry(r * 0.16, r * 0.58, 0.02).translate(0, r * 0.34, s * 0.082).rotateZ(k * Math.PI * 0.4))); alloy.push(flat(new THREE.TorusGeometry(r * 0.655, r * 0.035, 4, 20).translate(0, 0, s * 0.088)), flat(new THREE.CylinderGeometry(r * 0.13, r * 0.15, 0.02, 10).rotateX(s * Math.PI / 2).translate(0, 0, s * 0.094))); }
  return [[lathe([[0.66, -0.092], [0.9, -0.1], [0.985, -0.08], [1, -0.045], [1, 0.045], [0.985, 0.08], [0.9, 0.1], [0.66, 0.092]], 22), 0x141416], [flat(new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.11, 20).rotateX(Math.PI / 2)), 0x1b1c1f], [mergeGeometries(alloy)!, 0x9fa3a8]];
}
