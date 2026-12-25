// Every building from its real outline: walls extruded to its storeys on a level plot, a flat terrace or a hipped
// Mangalore-tile roof, all merged into one mesh (one draw call) with ink outlines, plus the lookup that makes them solid.
import * as THREE from 'three';
import { LazyChunks } from './lazy';
import { mergeStepped } from './slice';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Ground, T, pts, inPoly, type PanjimData } from './data';
import { BAY, facadeTexture, facadeMaterial } from './facade';
import { NEW_LOOK, REAL, LIGHT, STREET_DETAIL, CLEAR } from './look';
import { rideHouse, rideColour } from '../entities/rideFlag';
import { roofRects, TILES, type RoofRect } from './roofs';
import { civicLook, civicForm, fortWalls, type CivicRec, type Cls } from './civic';
/** Footprints drawn by an area instead (lat, lon of their middle): the Ashoka pillar in Panjim's garden. */
const REPLACED: [number, number][] = [[15.499709, 73.828316]];
const LIME = new THREE.Color(0xf2e8d2);

/** How lit the windows are (0 by day, 1 at night); the clock sets it. */
export const windowsLit = { value: 0 };

/** Walls whose texture coordinates start here are a modern block: the shader draws rows of windows, not the house front (facade.ts). */
export const MODERN_U = 4096;
/** Modern blocks of flats and offices: cream, white, pale yellow, peach, light grey, pale blue, and a few in brick red. */
const BLOCK_COLS = [0xeee4cc, 0xf2efe8, 0xeed9a0, 0xe8b898, 0xcfcfca, 0xbfd2dc, 0xeee4cc, 0xc98a6a, 0xe2dccc];
/** The kit on a flat concrete roof: a parapet round the edge (any shape), and on bigger roofs a stair / lift room, a
 *  water tank or two and air-conditioning units, placed by the roof's own seed so it is the same every visit. */
function roofKit(out: THREE.BufferGeometry[], p: [number, number][], top: number, area: number, seed: number, parapet: boolean) {
  const n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cz = p.reduce((a, q) => a + q[1], 0) / n;
  const rnd = (k: number) => (((seed + 1) * 2654435761 + k * 40503) >>> 0) % 1000 / 1000;
  if (parapet) for (let i = 0; i < n; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
    out.push(solid(new THREE.BoxGeometry(L + 0.25, 0.9, 0.25).rotateY(-Math.atan2(bz - az, bx - ax)).translate((ax + bx) / 2, top + 0.45, (az + bz) / 2), 0xd8d4ca));
  }
  if (area < 120 || LIGHT) return;   // phones: the parapet only (each square builds faster)
  // where things can stand: points part-way in from the corners towards the middle (inside any shape that is not too odd)
  const spot = (k: number, f: number): [number, number] => { const q = p[Math.floor(rnd(k) * n) % n]; return [cx + (q[0] - cx) * f, cz + (q[1] - cz) * f]; };
  const ang = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]);
  if (area > 250) { const [x, z] = spot(1, 0.25), w = 3 + rnd(2) * 2, d = 2.6 + rnd(3) * 1.5, hh = 2.6; out.push(solid(new THREE.BoxGeometry(w, hh, d).rotateY(-ang).translate(x, top + hh / 2, z), 0xcac6bc)); }   // the stair / lift room
  const tanks = area > 600 ? 2 : 1;
  for (let k = 0; k < tanks; k++) { const [x, z] = spot(10 + k, 0.5); out.push(solid(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 10).translate(x, top + 0.7, z), 0x1e1e20)); }   // black water tanks
  const acs = Math.min(8, Math.floor(area / 120));
  for (let k = 0; k < acs; k++) { const [x, z] = spot(20 + k, 0.35 + rnd(30 + k) * 0.4); out.push(solid(new THREE.BoxGeometry(1.0, 0.7, 0.7).rotateY(-ang).translate(x, top + 0.35, z), 0x9c9a96)); }   // AC units
  if (area > 900 && rnd(5) < 0.4) { const [x, z] = spot(40, 0.2); for (let k = 0; k < 6; k++) out.push(solid(new THREE.BoxGeometry(1.8, 0.08, 1.0).rotateX(-0.35).rotateY(-ang).translate(x + (k % 3) * 2.0 - 2, top + 0.6, z + Math.floor(k / 3) * 1.4), 0x2a3448)); }   // solar panels
}

/** Texture coordinates: walls run along the wall in bays and up in storeys from `base`; roofs get a plain spot. */
export function wallUV(geo: THREE.BufferGeometry, base: number, modern = false) {
  const off = modern ? MODERN_U : 0;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    if (Math.abs(ny) > 0.5) { uv[i * 2] = 0.01; uv[i * 2 + 1] = 0.6; continue; }
    uv[i * 2] = off + (p.getX(i) * -nz + p.getZ(i) * nx) / BAY; uv[i * 2 + 1] = (p.getY(i) - base) / BAY;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Goan house colours: ochre, indigo blue, pink, sea green, Goan red, lime yellow, sky blue, cream (a touch weathered)
const PALETTE = [0xd8332b, 0x7cc8ee, 0xf7cc2e, 0xe8483a, 0x52b0e0, 0xf2b42a, 0x48b878, 0xf08aa8, 0xf6edd2, 0xc8302a, 0x88dcc8, 0xf8dc48];
const STOREY = 3.4;           // metres a storey
export interface Building { p: [number, number][]; bb: [number, number, number, number]; base: number; top: number; quarter?: boolean; wall?: number;
  /** A wall of its own (Fort Aguada's): it stops you, but no bank or shade is laid round it. */
  thin?: boolean;
  /** (the street-detail pilot only) the tiled roof's shape: [cx, cz, ux, uz, a, b, kind] with kind 0 hip, 1 gable over a
   *  rectangle; [rise] for a hip roof drawn in from the outline; [rise, depth, 1] for a band of tiles round the eaves (skirtRoof) */
  roof?: number[];
  /** (the clear look) a roof made of several hip roofs run together (roofs.ts). */
  hips?: RoofRect[];
  /** (the street-detail pilot only) what the town drew: 1 a tiled roof, 2 a modern block's rows of windows, 4 a landmark or
   *  hand-styled building (its own form), 8 a block of flats' parapet (1 m, set in 0.1 m), 32 the house details (porch,
   *  balconies, the tank on a flat roof) */
  form?: number }
// Fontainhas, the Latin quarter: deep, saturated colours, every house two storeys with a red-tiled roof
const QUARTER_COLS = [0xe8b028, 0x2a5fb0, 0xb8302a, 0x2f9a78, 0xe0789a, 0xf0c838, 0x3a7ac8, 0xc84a2a];

function colorGeo(geo: THREE.BufferGeometry, wall: THREE.Color, roof: THREE.Color) {
  const n = geo.attributes.normal, c = new Float32Array(n.count * 3), side = wall.clone().multiplyScalar(0.8);
  for (let i = 0; i < n.count; i++) {
    const ny = n.getY(i), cc = ny > 0.5 ? roof : Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? side : wall;
    c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

/** A hipped roof over outline `p` (world XZ) at height y: its slopes rise to the outline drawn in toward the middle. */
export function hipRoof(p: [number, number][], y: number, rise: number, color: THREE.Color): THREE.BufferGeometry {
  const n = p.length, cx = p.reduce((s, q) => s + q[0], 0) / n, cz = p.reduce((s, q) => s + q[1], 0) / n;
  const eave = p.map(([x, z]) => [cx + (x - cx) * 1.12, cz + (z - cz) * 1.12]);
  const ridge = p.map(([x, z]) => [cx + (x - cx) * 0.35, cz + (z - cz) * 0.35]);
  const P: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    P.push(eave[i][0], y, eave[i][1], eave[j][0], y, eave[j][1], ridge[j][0], y + rise, ridge[j][1]);
    P.push(eave[i][0], y, eave[i][1], ridge[j][0], y + rise, ridge[j][1], ridge[i][0], y + rise, ridge[i][1]);
  }
  const tri = THREE.ShapeUtils.triangulateShape(ridge.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [a, b, c] of tri) P.push(ridge[a][0], y + rise, ridge[a][1], ridge[c][0], y + rise, ridge[c][1], ridge[b][0], y + rise, ridge[b][1]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  // keep every face pointing outward/up whichever way round the outline was drawn
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i), bx = pos.getX(i + 1) - ax, by = pos.getY(i + 1) - ay, bz = pos.getZ(i + 1) - az, cx2 = pos.getX(i + 2) - ax, cy = pos.getY(i + 2) - ay, cz2 = pos.getZ(i + 2) - az;
    if (bz * cx2 - bx * cz2 < 0) { const tx = pos.getX(i + 1), ty = pos.getY(i + 1), tz = pos.getZ(i + 1); pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)); pos.setXYZ(i + 2, tx, ty, tz); }
    void by; void cy;
  }
  geo.computeVertexNormals();
  const c = new Float32Array(pos.count * 3), dark = color.clone().multiplyScalar(0.82);
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) { const cc = nrm.getX(i) + nrm.getZ(i) > 0 ? dark : color; c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

/** The rectangle an outline nearly is (most Goan houses): its middle, long axis u, across axis v, half-lengths a >= b.
 *  Null when the outline is not close to a rectangle (fills under 80 % of its best-fitting box). */
interface Rect { cx: number; cz: number; ux: number; uz: number; vx: number; vz: number; a: number; b: number }
export function rectOf(p: [number, number][]): Rect | null {
  if (p.length < 4 || p.length > 10) return null;
  let area = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; }
  area = Math.abs(area) / 2;
  let best: Rect | null = null, bestA = 1e18;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, vx = -uz, vz = ux;
    let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
    for (const q of p) { const s = q[0] * ux + q[1] * uz, t = q[0] * vx + q[1] * vz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const A = (s1 - s0) * (t1 - t0);
    if (A < bestA) {
      bestA = A; const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, hs = (s1 - s0) / 2, ht = (t1 - t0) / 2;
      const cx = ux * sm + vx * tm, cz = uz * sm + vz * tm;
      best = hs >= ht ? { cx, cz, ux, uz, vx, vz, a: hs, b: ht } : { cx, cz, ux: vx, uz: vz, vx: -ux, vz: -uz, a: ht, b: hs };
    }
  }
  return best && area / bestA > 0.8 && best.b > 1.5 ? best : null;
}

/** How high a roof rises over half its width. */
export const roofRise = (B: number) => Math.min(CLEAR ? 6 : 4.2, B * (CLEAR ? 0.5 : 0.55));

/** A Mangalore-tile roof over a rectangle at height y, overhanging the walls by `o`: a hip roof (a ridge along the
 *  middle, four slopes) or a gable roof (two slopes, the wall carried up into a triangle at either end, in `wall`).
 *  `front` (+1 / -1 along the long axis, 0 for none): that gable end faces the street and gets the Goan frontão, a
 *  white-edged pediment with a round vent. Everything is in one geometry with its own colours and blank texture spots. */
export function rectRoof(r: Rect, y: number, kind: 'hip' | 'gable', roof: THREE.Color, wall: THREE.Color, front: number, o = 0.65): THREE.BufferGeometry {
  const A = r.a + o, B = r.b + o, rise = roofRise(B);
  const P = (s: number, t: number, h: number) => [r.cx + r.ux * s + r.vx * t, y + h, r.cz + r.uz * s + r.vz * t];
  const pos: number[] = [], col: number[] = [], dark = roof.clone().multiplyScalar(0.82);
  const ccx = r.cx, ccy = y + rise * 0.3, ccz = r.cz;
  const tri = (a: number[], b: number[], c: number[], cl: THREE.Color | null, shade = true) => {
    // keep the face pointing away from the roof's middle
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const m = [(a[0] + b[0] + c[0]) / 3 - ccx, (a[1] + b[1] + c[1]) / 3 - ccy, (a[2] + b[2] + c[2]) / 3 - ccz];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { const t = b; b = c; c = t; }
    pos.push(...a, ...b, ...c);
    const k = cl ?? (shade && n[0] + n[2] > 0 ? dark : roof);
    for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b);
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], cl: THREE.Color | null = null) => { tri(a, b, c, cl); tri(a, c, d, cl); };
  if (kind === 'hip') {
    const rl = Math.max(0.01, A - B);
    const R0 = P(-rl, 0, rise), R1 = P(rl, 0, rise);
    quad(P(-A, -B, 0), P(A, -B, 0), R1, R0); quad(P(-A, B, 0), P(A, B, 0), R1, R0);
    tri(P(-A, -B, 0), P(-A, B, 0), R0, null); tri(P(A, -B, 0), P(A, B, 0), R1, null);
  } else {
    const R0 = P(-A, 0, rise), R1 = P(A, 0, rise);
    quad(P(-A, -B, 0), P(A, -B, 0), R1, R0); quad(P(-A, B, 0), P(A, B, 0), R1, R0);
    const gr = rise * r.b / B;                                                              // the gable walls, under the eaves
    for (const sd of [-1, 1]) tri(P(sd * r.a, -r.b, 0), P(sd * r.a, r.b, 0), P(sd * r.a, 0, gr), wall);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0).map((_, i) => (i % 2 ? 0.6 : 0.01)), 2));
  geo.computeVertexNormals();
  if (kind !== 'gable' || !front) return geo;
  // the frontão: white mouldings up both rakes of the street end, a white base band, a dark round vent, a finial
  const out: THREE.BufferGeometry[] = [geo], s = front * (r.a + 0.12), gr = rise * r.b / B, L = Math.hypot(r.b, gr), ang = Math.atan2(gr, r.b);
  const yaw = -Math.atan2(r.vz, r.vx);
  const box = (l: number, h: number, w: number, t: number, hh: number, roll: number, hex: number) => {
    const [x, yy, z] = P(s, t, hh);
    out.push(solid(new THREE.BoxGeometry(l, h, w).rotateZ(roll).rotateY(yaw).translate(x, yy, z), hex));
  };
  for (const sd of [-1, 1]) box(L + 0.5, 0.32, 0.36, sd * r.b / 2, gr / 2 + 0.12, -sd * ang, 0xf6f2e8);
  { const [x, yy, z] = P(s + front * 0.06, 0, gr * 0.42); out.push(solid(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 14).rotateX(Math.PI / 2).rotateY(yaw).translate(x, yy, z), 0x2a2220)); }
  box(0.3, 0.9, 0.3, 0, gr + 0.55, 0, 0xf6f2e8);
  return mergeGeometries(out.map(g => g.index ? g.toNonIndexed() : g), false) ?? geo;
}

/** Is the outline convex? (a hip roof only suits a convex one) */
export function convex(p: [number, number][]): boolean {
  let sign = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-6) continue; const s2 = Math.sign(cr); if (sign && s2 !== sign) return false; sign = s2;
  }
  return true;
}

/** A tiled roof for any outline (L, U and courtyard shapes too): a band of tiles sloping up from the eaves all round,
 *  `depth` metres deep, over the flat roof inside. */
export function skirtRoof(p: [number, number][], y: number, depth: number, rise: number, color: THREE.Color): THREE.BufferGeometry {
  let area = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const inw = area > 0 ? 1 : -1, P: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / L * inw, nz = (b[0] - a[0]) / L * inw;   // pointing into the building
    const d0 = -0.8; let d1 = Math.min(depth, L * 0.5);
    // the band's inner edge must stay inside the outline (else a sharp corner throws a spike of tiles out of it)
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const ok = (d: number) => [0.08, 0.5, 0.92].every(t => inPoly(p, a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + nz * d));
    while (d1 > 0.6 && !ok(d1)) d1 *= 0.5;
    if (!inPoly(p, mx + nx * 0.3, mz + nz * 0.3)) continue;
    const A0 = [a[0] + nx * d0, y, a[1] + nz * d0], B0 = [b[0] + nx * d0, y, b[1] + nz * d0], A1 = [a[0] + nx * d1, y + rise, a[1] + nz * d1], B1 = [b[0] + nx * d1, y + rise, b[1] + nz * d1];
    P.push(...A0, ...B0, ...B1, ...A0, ...B1, ...A1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
  const n = P.length / 3, c = new Float32Array(n * 3), uv = new Float32Array(n * 2), dark = color.clone().multiplyScalar(0.85), nr = geo.attributes.normal;
  for (let i = 0; i < n; i++) { const cc = nr.getX(i) + nr.getZ(i) > 0 ? dark : color; c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; uv[i * 2] = 0.01; uv[i * 2 + 1] = 0.6; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

let unit: { p: ArrayLike<number>; n: ArrayLike<number> } | null = null; const paint = new THREE.Color();
/** `solid(new BoxGeometry(l, h, w).rotateY(ang).translate(x, y, z), hex)`, its corners written straight out: a block of flats
 *  has over a thousand railing bars, and made the long way they held a frame 20 ms (24 Dec 2026). */
export function box(l: number, h: number, w: number, x: number, y: number, z: number, ang: number, hex: number): THREE.BufferGeometry {
  if (!unit) { const u = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); unit = { p: u.attributes.position.array, n: u.attributes.normal.array }; }
  const { p, n } = unit, c = Math.cos(ang), s = Math.sin(ang), P = new Float32Array(108), N = new Float32Array(108), C = new Float32Array(108), U = new Float32Array(72); paint.set(hex);
  for (let i = 0; i < 108; i += 3) {
    const a = p[i] * l, b = p[i + 2] * w; P[i] = a * c + b * s + x; P[i + 1] = p[i + 1] * h + y; P[i + 2] = b * c - a * s + z;
    N[i] = n[i] * c + n[i + 2] * s; N[i + 1] = n[i + 1]; N[i + 2] = n[i + 2] * c - n[i] * s; C[i] = paint.r; C[i + 1] = paint.g; C[i + 2] = paint.b;
  }
  for (let i = 0; i < 72; i += 2) { U[i] = 0.01; U[i + 1] = 0.6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}
/** A plain shape painted one colour, with texture coordinates on a blank spot so no facade shows on it. */
export function solid(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; uv[i * 2] = 0.01; uv[i * 2 + 1] = 0.6; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// the named buildings' styles (from tools/export_named.py): Portuguese-era public buildings, churches, temples, modern blocks
// from photographs: Panjim's old public buildings are mostly ochre-yellow with white pilasters (the Old GMC, Maquinez
// Palace), a few cream, sky blue or Goan red
const PUB_COLS = [0xe8b83a, 0xeec04a, 0xe8b83a, 0xf3ead2, 0x8fc8e8, 0xe8b83a, 0xc4302b];
/** Buildings whose photographs show something particular. */
const OVERRIDE: Record<string, { style?: string; storeys?: number; color?: number }> = {
  'Junta House': { style: 'modern', storeys: 11, color: 0xd8b048 },                       // the ochre tower with the mural
  'Corporation of the city of panaji': { style: 'modern', storeys: 4, color: 0x2f6fc8 },  // bright blue, white fins
  'Maquinez Palace': { color: 0xe8b83a }, 'Old GMC Building': { color: 0xeec04a },
  'Mahalakshimi Temple': { style: 'temple' },
};
const MODERN_COLS = [0xdcdcd6, 0xc8ccd0, 0xe8e2d2, 0xb8c4cc, 0xd6d0c4];

/** Panjim's old streets are terraces of narrow houses, each its own colour and height. A long plain box (most of them
 *  guessed, since the map lacks small houses) is split into such a terrace: units 6-10 m wide along its length,
 *  one to three storeys each. */
function terraces(b: PanjimData['b'], named: [string, string, number, number, number][], quarter: [number, number] = [-99, -99]): PanjimData['b'] {
  let seed = 4321; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: PanjimData['b'] = [];
  for (const e of b) {
    const [f, , kind, area] = e;
    if (kind || e.length > 5 || f.length !== 8 || area < 110 || area > 2500) { out.push(e); continue; }   // (a public building keeps its own outline)
    const q = pts(f), cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
    if (named.some(n => Math.hypot(n[2] - cx, n[3] - cy) < 1.5)) { out.push(e); continue; }
    // the long side (a-b) and the short side (b-c), in tiles
    const L01 = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), L12 = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]);
    const [a, bb, c, dd] = L01 >= L12 ? q : [q[1], q[2], q[3], q[0]], long = Math.max(L01, L12) * T;
    if (long < 14) { out.push(e); continue; }
    // separate houses with gaps between them (a Goan street is a line of detached houses and their compounds, not one
    // long block): each 7-11 m wide, set back by a different amount, a different depth, 1 or 2 storeys (now and then 3)
    // ...except in Fontainhas, the Latin quarter: there the houses stand wall to wall along the lane, all flush with it
    const packed = Math.hypot(cx - quarter[0], cy - quarter[1]) < 9;
    let s0 = packed ? 0 : rnd() * 3;
    while (s0 < long - 5) {
      let w = Math.min(long - s0, packed ? 5.5 + rnd() * 3 : 7 + rnd() * 4); if (packed && long - s0 - w < 4) w = long - s0;   // no sliver left at the end of a row
      const t0 = s0 / long, t1 = (s0 + w) / long;
      const P = (u: number, from: [number, number], to: [number, number]) => [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
      const f0 = packed ? 0 : rnd() * 0.15, f1 = packed ? 0.8 + rnd() * 0.2 : 0.6 + rnd() * 0.4;   // how far back the front and the back walls sit, across the plot
      const a0 = P(t0, a, bb), a1 = P(t1, a, bb), d0 = P(t0, dd, c), d1 = P(t1, dd, c);
      const L = (p: number[], q: number[], u: number) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
      const p0 = L(a0, d0, f0), p1 = L(a1, d1, f0), p2 = L(a1, d1, f1), p3 = L(a0, d0, f1);
      const r = rnd(), st = packed ? (r < 0.75 ? 2 : 3) : r < 0.45 ? 1 : r < 0.92 ? 2 : 3;
      out.push([[...p0, ...p1, ...p2, ...p3], st, 0, Math.max(150, area * w / long * (f1 - f0))]);
      s0 += w + (packed ? 0 : 3 + rnd() * 4);
    }
  }
  return out;
}

export const CHUNK = 300;

/** Hide the squares of a chunked group (children with userData.cx/cz) farther than `r` metres from (x, z). */
export function cullChunks(group: THREE.Object3D, x: number, z: number, r: number) {
  for (const c of group.children) if (c.userData.cx !== undefined) c.visible = Math.hypot(c.userData.cx - x, c.userData.cz - z) < r + CHUNK * 0.71;
}


/** The new look's Goan details on a plain building. Houses: white corner pilasters, a white cornice under the eaves,
 *  a darker plinth, and on the side facing the street a balcão: the raised front porch on white pillars with built-in
 *  seats and its own little tiled roof, steps down to the road (a balcony above on two-storey houses). Blocks of flats:
 *  a balcony with a railing at every bay of every floor on the long sides, a parapet round the flat roof, and the black
 *  water tank on top. Everything is pushed into `out` (one merged mesh per map square). */
export function goanDetails(out: THREE.BufferGeometry[], p: [number, number][], base: number, h: number, storeys: number, flats: boolean,
  front: number, roof: THREE.Color, seed: number, clear = 99) {
  const n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cz = p.reduce((a, q) => a + q[1], 0) / n;
  const WHITE = 0xf6f2e8, ROOF = roof.getHex();
  const piece = (l: number, hh: number, w: number, x: number, y: number, z: number, ang: number, col: number) => out.push(box(l, hh, w, x, y, z, ang, col));
  const edge = (i: number) => {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % n], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / (L || 1), dz = (bz - az) / (L || 1);
    let nx = -dz, nz = dx; const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }      // the normal pointing out of the building
    return { ax, az, bx, bz, L, dx, dz, nx, nz, mx, mz, ang: -Math.atan2(dz, dx) };
  };
  if (!flats) {
    for (const [x, z] of p) piece(0.55, h, 0.55, x + (x - cx) * 0.01, base + h / 2, z + (z - cz) * 0.01, 0, WHITE);      // pilasters
    for (let i = 0; i < n; i++) {
      const e = edge(i);
      piece(e.L + 0.5, 0.38, 0.45, e.mx + e.nx * 0.18, base + h - 0.22, e.mz + e.nz * 0.18, e.ang, WHITE);              // cornice
      piece(e.L + 0.2, 0.7, 0.3, e.mx + e.nx * 0.1, base + 0.35, e.mz + e.nz * 0.1, e.ang, 0x8c7a68);                  // plinth
    }
    const e = edge(front);
    if (e.L >= 5 && clear > 3.4) {   // a porch only where there is room before the road's edge
      const W = Math.min(e.L * 0.62, 9), D = 2.6, fx = e.mx + e.nx * (D / 2 + 0.1), fz = e.mz + e.nz * (D / 2 + 0.1), fl = base + 0.6;
      piece(W, 0.6, D, fx, base + 0.3, fz, e.ang, 0xa4573c);                                                         // the porch floor, laterite red
      for (let k = 0; k <= 3; k++) {                                                                                  // its white pillars
        const t = -W / 2 + 0.3 + k * (W - 0.6) / 3, px = fx + e.dx * t + e.nx * (D / 2 - 0.3), pz = fz + e.dz * t + e.nz * (D / 2 - 0.3);
        piece(0.42, 2.7, 0.42, px, fl + 1.35, pz, e.ang, WHITE);
      }
      for (const sd of [-1, 1]) piece(0.4, 0.75, D, fx + e.dx * sd * (W / 2 - 0.2), fl + 0.37, fz + e.dz * sd * (W / 2 - 0.2), e.ang, WHITE);   // the seats
      const r = new THREE.BoxGeometry(W + 0.8, 0.22, D + 0.9).rotateX(0.22).rotateY(e.ang).translate(fx + e.nx * 0.3, fl + 2.95, fz + e.nz * 0.3);   // its tiled roof
      out.push(solid(r, ROOF));
      for (let k = 0; k < 2; k++) piece(1.8, 0.3, 0.7, fx + e.nx * (D / 2 + 0.35 + k * 0.7), base + 0.45 - k * 0.3, fz + e.nz * (D / 2 + 0.35 + k * 0.7), e.ang, 0xc8bfb0);   // steps
      if (storeys >= 2) {                                                                                              // a balcony above
        const by = base + STOREY + 0.1;
        piece(W * 0.7, 0.25, 1.4, e.mx + e.nx * 0.75, by, e.mz + e.nz * 0.75, e.ang, WHITE);
        const bx0 = e.mx + e.nx * 1.4, bz0 = e.mz + e.nz * 1.4;
        piece(W * 0.7, 0.1, 0.12, bx0, by + 1.0, bz0, e.ang, WHITE);
        for (let t = -W * 0.35; t <= W * 0.35; t += 0.3) piece(0.06, 0.9, 0.06, bx0 + e.dx * t, by + 0.55, bz0 + e.dz * t, e.ang, 0x2c2a28);   // wrought-iron bars
      }
    }
  } else {
    // flats: balconies on the two longest sides, every bay, every floor above the ground
    const sides = [...Array(n).keys()].map(edge).sort((a, b) => b.L - a.L).slice(0, 2);
    for (const e of sides) for (let f = 1; f < storeys; f++) for (let t = BAY / 2; t < e.L - BAY / 2; t += BAY) {
      if (((seed + f * 7 + Math.round(t)) % 5) === 0) continue;                                                        // not every bay has one
      const x = e.ax + e.dx * t + e.nx * 0.6, z = e.az + e.dz * t + e.nz * 0.6, y = base + f * STOREY;
      piece(3.0, 0.22, 1.2, x, y, z, e.ang, 0xe8e4dc);
      const rail = (seed % 3) ? 0x4a4a4c : 0xf0ece4, rx = x + e.nx * 0.56, rz = z + e.nz * 0.56;
      piece(3.0, 0.08, 0.1, rx, y + 1.05, rz, e.ang, rail);                                                            // the hand rail
      for (let b = -1.4; b <= 1.41; b += 0.35) piece(0.05, 0.95, 0.05, rx + e.dx * b, y + 0.58, rz + e.dz * b, e.ang, rail);   // its bars
    }
    for (let i = 0; i < n; i++) { const e = edge(i); piece(e.L + 0.3, 1.0, 0.3, e.mx - e.nx * 0.1, base + h + 0.5, e.mz - e.nz * 0.1, e.ang, 0xdedad0); }   // parapet
    out.push(solid(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10).translate(cx + 2, base + h + 0.8, cz + 1), 0x1e1e20));   // the water tank
  }
}

/** The houses all at once (the piece you are on, under the loader). */
export function buildBuildings(d: PanjimData, g: Ground, segs: { ax: number; az: number; bx: number; bz: number; half: number }[] = []): { group: THREE.Group; list: Building[]; lazy: LazyChunks } {
  const it = buildingSteps(d, g, segs); for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** The same a few houses a step (world/neighbours.ts: a block of the next piece, built while the game runs; Panjim's
 *  in one go was a 120 ms frame on a phone, flying in). */
export function* buildingSteps(d: PanjimData, g: Ground, segs: { ax: number; az: number; bx: number; bz: number; half: number }[] = []): Generator<void, { group: THREE.Group; list: Building[]; lazy: LazyChunks }> {
  // which side of a house faces the street: the edge whose middle is nearest a street (a coarse grid over the streets)
  const SG = new Map<number, { ax: number; az: number; bx: number; bz: number; half: number }[]>();
  for (const sg of segs) for (let t = 0; t <= 1; t += 0.25) { const x = sg.ax + (sg.bx - sg.ax) * t, z = sg.az + (sg.bz - sg.az) * t, k = Math.floor(x / 40) * 4096 + Math.floor(z / 40); let a = SG.get(k); if (!a) SG.set(k, a = []); if (!a.includes(sg)) a.push(sg); }
  const streetDist = (x: number, z: number) => { let best = 1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const sg of SG.get((Math.floor(x / 40) + i) * 4096 + Math.floor(z / 40) + j) ?? []) {
    const vx = sg.bx - sg.ax, vz = sg.bz - sg.az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - sg.ax) * vx + (z - sg.az) * vz) / L2)); best = Math.min(best, Math.hypot(sg.ax + vx * t - x, sg.az + vz * t - z) - sg.half); } return best; };   // metres clear of the road's edge (negative: on the road)
  const named = d.named ?? [];
  // buildings are merged by map squares (CHUNK metres across), one mesh each: squares off-screen are skipped by the
  // camera's frustum test, and far ones are hidden (cullChunks), so a big map costs little more than a small one
  const buckets = new Map<number, THREE.BufferGeometry[]>(), list: Building[] = [];
  const jobs = new Map<THREE.BufferGeometry[], (() => void | Generator<void, void>)[]>();
  const jobsFor = (bk: THREE.BufferGeometry[]) => { let j = jobs.get(bk); if (!j) jobs.set(bk, j = []); return j; };
  // each square's light version, drawn from 500 m off: the houses' shells, roofs and landmark forms, without the porches,
  // balconies, water tanks and roof kit nobody can make out from there (they were most of a far square's triangles)
  const loBuckets = new Map<THREE.BufferGeometry[], THREE.BufferGeometry[]>();
  const loOf = (bk: THREE.BufferGeometry[]) => { let l = loBuckets.get(bk); if (!l) loBuckets.set(bk, l = []); return l; };
  let geos: THREE.BufferGeometry[] = [];
  const fq = d.places.find(q => q[0] === 'Fontainhas'), QX = (fq?.[1] ?? -99) * T, QZ = (fq?.[2] ?? -99) * T, QR = 180;
  const roofFlat = new THREE.Color(REAL ? 0xaba8a0 : 0xb8b2a4), roofTile = new THREE.Color(0xa8432a), white = new THREE.Color(0xfaf8f2), ochre = new THREE.Color(0xecd6a0);
  // how built-up the ground round a point is (buildings a hectare, over 300 m): towns are mostly flat concrete roofs,
  // villages mostly Mangalore tiles
  const DC = 100, dens = new Map<number, number>();
  for (const e of d.b) { const f = e[0], n = f.length / 2; let cx = 0, cy = 0; for (let i = 0; i < f.length; i += 2) { cx += f[i]; cy += f[i + 1]; } const k = Math.floor(cx / n * T / DC) * 65536 + Math.floor(cy / n * T / DC); dens.set(k, (dens.get(k) ?? 0) + 1); }
  const flatShare = (x: number, z: number) => {
    const i = Math.floor(x / DC), j = Math.floor(z / DC); let s = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) s += dens.get((i + a) * 65536 + j + b) ?? 0;
    return 0.2 + 0.55 * Math.max(0, Math.min(1, (s / 9 - 10) / 25));   // a village a fifth flat; a town centre three quarters
  };
  // real footprints (Overture) stay as they are; ?plain: the old boxes, for comparisons
  const allB = location.search.includes('plain') || d.ovt ? d.b : terraces(d.b, d.named ?? [], fq ? [fq[1], fq[2]] : undefined);   // ?plain: the old boxes, for comparisons
  yield;
  // (?detail=street) footprints an area draws as something else, not as a house: the Ashoka pillar's plinth in
  // Panjim's municipal garden (areas/churchSquare.ts). Each stays solid, as a low block.
  const replaced = STREET_DETAIL ? REPLACED.map(([la, lo]) => { const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180); return [(lo - clon) * kx + d.W * T / 2, (clat - la) * 110540 + d.H * T / 2]; }) : [];
  const one = (e: (typeof allB)[number], idx: number) => {
    const [f, lv, kind, area] = e, rec = (e as unknown[])[5] as CivicRec | undefined;
    const p = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]);
    if (p.length < 3) return;
    if (rec?.[0] === 'fort') {   // a fort: its walls along the outline, not a block
      const fx = p.reduce((a, q) => a + q[0], 0) / p.length, fz = p.reduce((a, q) => a + q[1], 0) / p.length;
      const k = Math.floor(fx / CHUNK) * 4096 + Math.floor(fz / CHUNK); let bk = buckets.get(k); if (!bk) buckets.set(k, bk = []);
      const into = bk, segs2: [number, number][][] = fortWalls(null, p, g, segs.length ? streetDist : () => 99, rec[2]);   // (the solid pieces, now; the geometry when its square is built)
      jobsFor(bk).push(() => { fortWalls(into, p, g, segs.length ? streetDist : () => 99, rec[2]); });
      for (const q of segs2) { const xs = q.map(v => v[0]), zs = q.map(v => v[1]), b0 = g.heightAt(q[0][0], q[0][1]); list.push({ p: q, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], base: b0, top: b0 + 8 }); }
      return;
    }
    // is this one of the named buildings? (its recorded middle falls inside this outline)
    const mx = p.reduce((a, q) => a + q[0], 0) / p.length, mz = p.reduce((a, q) => a + q[1], 0) / p.length;
    { const k = Math.floor(mx / CHUNK) * 4096 + Math.floor(mz / CHUNK); let b = buckets.get(k); if (!b) buckets.set(k, b = []); geos = b; }
    if (replaced.some(([x, z]) => Math.hypot(x - mx, z - mz) < 4)) { const xs = p.map(v => v[0]), zs = p.map(v => v[1]), b0 = g.heightAt(mx, mz); list.push({ p, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], base: b0, top: b0 + 1 } as Building); return; }
    // a building the road runs through (the map's footprint and the drawn road disagree): leave it out, not over the road
    if (segs.length && !kind && !rec?.[5] && streetDist(mx, mz) < 0.5) return;
    const nm = named.find(n => inPoly(p, n[2] * T, n[3] * T) || Math.hypot(n[2] * T - mx, n[3] * T - mz) < 6);
    const ov = nm ? OVERRIDE[nm[1]] : undefined;
    let style = ov?.style ?? nm?.[0] ?? '';
    // what OpenStreetMap says it is (tools/civic_tags.py): its real form; Panjim's hand-styled old public and modern
    // blocks keep theirs. The map's church / temple marks stand in where there is no record.
    let cls = (rec?.[0] ?? '') as Cls;
    if (!cls && (kind === 1 || style === 'church')) cls = area < 220 ? 'chapel' : 'church';
    if (!cls && (kind === 2 || style === 'temple')) cls = 'temple';
    if ((style === 'pub' || style === 'modern') && cls !== 'church' && cls !== 'chapel' && cls !== 'temple' && cls !== 'mosque') cls = '';
    if (cls) style = '';
    const look = cls ? civicLook(cls, rec, lv, area, idx, rec?.[4] || nm?.[1] || '') : null;
    const small = !kind && !style && area < 260;
    const quarter = !kind && !style && area < 900 && Math.hypot(mx - QX, mz - QZ) < QR;
    let storeys = !kind && area < 150 && !style ? 1 : lv;
    if (quarter) storeys = Math.max(2, Math.min(3, storeys));
    if (style === 'pub') storeys = Math.max(2, nm![4] || lv);
    if (style === 'modern') storeys = ov?.storeys ?? Math.max(3, nm![4] || lv);
    if (style === 'temple') storeys = Math.max(1, Math.min(2, lv));
    if (!cls && rec?.[1]) storeys = rec[1];                        // the map's own levels
    if (look) storeys = look.storeys;
    // its height as measured from space (Google Open Buildings 2.5D, tools/building_heights.py), for every ordinary
    // building, small or large: the town's real skyline. Churches, temples and the hand-made ones keep their own forms.
    const measured = (e as unknown[])[6] as number | null | undefined;
    const useMeasured = !!measured && !look && !kind && style !== 'church' && style !== 'temple' && !ov?.storeys && !rec?.[2];
    if (useMeasured) storeys = Math.max(1, Math.round(measured! / STOREY));
    const h = useMeasured ? Math.max(2.6, measured!) : look ? look.h : !cls && rec?.[2] ? rec[2] : storeys * STOREY * (kind === 1 || style === 'church' ? 1.6 : kind === 2 ? 1.2 : small ? 0.9 : 1);
    // on a slope a house stood at its lowest corner and the hill rose through it (a church on its hillock sank 50 m into
    // it): now it stands halfway up its plot (on a steep one no more than 4 m below its top corner, as on a platform cut
    // into the hill), and its walls go on down to the lowest corner, a plinth or a lower storey on the downhill side
    const gs = p.map(([x, z]) => g.heightAt(x, z)), lo = Math.min(...gs), hi = Math.max(...gs), base = hi - lo <= 8 ? lo + (hi - lo) * 0.5 : hi - 4;
    const wall = look ? new THREE.Color(look.wall) : ov?.color !== undefined ? new THREE.Color(ov.color) : style === 'pub' ? new THREE.Color(PUB_COLS[idx % PUB_COLS.length]) : style === 'modern' ? new THREE.Color(MODERN_COLS[idx % MODERN_COLS.length])
      : kind === 1 || style === 'church' ? white : kind === 2 || style === 'temple' ? ochre : quarter ? new THREE.Color(QUARTER_COLS[(idx * 5 + p.length) % QUARTER_COLS.length]) : new THREE.Color(PALETTE[(idx * 7 + p.length) % PALETTE.length]);
    // tiled hip roofs on houses, the old public buildings and the churches; flat on modern blocks and temples
    if (NEW_LOOK) wall.lerp(LIME, kind || style ? 0.1 : CLEAR && !quarter ? 0.52 : 0.24);   // the new look: lime-washed, sun-faded Goan colours rather than toy primaries
    const roofShape = rec?.[3] ?? '';
    // the roof: what OpenStreetMap says; else flat on blocks of flats, shops, offices, hotels, schools and anything of 3
    // storeys or more; else, house by house, mostly flat in a town and mostly tiled in a village (the same every visit:
    // decided by where the house stands)
    const btype = rec?.[6] ?? '', pick = (((Math.round(mx) * 73856093) ^ (Math.round(mz) * 19349663)) >>> 0) % 1000 / 1000;
    // the roof as seen from space (Sentinel-2, on buildings big enough to make out): red tiles, grey concrete, a blue tarp
    const satRoof = (e as unknown[])[7] as 'tile' | 'flat' | 'tarp' | null | undefined;
    const tiled = look ? look.roof === 'tile' : roofShape ? /gabled|hipped|pyramidal|half-hipped|mansard|gambrel|skillion/.test(roofShape)
      : satRoof === 'tile' || satRoof === 'tarp' ? true : satRoof === 'flat' ? false
      : quarter || style === 'pub' || style === 'church' ? true : kind || style || btype || storeys >= 3 || area >= 1400 ? false : pick >= flatShare(mx, mz);
    // a modern block (flat roof, three storeys or more, or a big flat-roofed block): rows of windows, a block's colours
    const modern = REAL && !tiled && !kind && !quarter && !cls && style !== 'pub' && style !== 'temple' && style !== 'church' && (style === 'modern' || storeys >= 3 || area > 400 || !!btype);
    if (modern && style !== 'modern' && !ov?.color) wall.set(BLOCK_COLS[(idx * 7 + p.length) % BLOCK_COLS.length]).lerp(LIME, 0.1);
    const ride = rideHouse(p); if (ride) wall.set(rideColour(p));   // (?ride=1: its front is dressed by areas/rideStreet.ts)
    const into = geos;   // this building's square
    jobsFor(geos).push(function* () {   // (a big one is a few steps: the walls, the roof, what stands on it)
      const geos = into, loL = loOf(into), k0 = geos.length;
    const shape = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h + (base - lo) + 1.5, bevelEnabled: false });   // down to 1.5 m below the lowest corner, so slopes never show a gap
      geo.rotateX(-Math.PI / 2); geo.translate(0, lo - 1.5, 0);
      wallUV(geo, base, modern);
      if (quarter && NEW_LOOK) { const uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.6); }   // Fontainhas: plain lime-washed walls, the house kit puts the real windows on (areas/fontainhasKit.ts)
      if (cls === 'church' || cls === 'chapel' || cls === 'temple' || cls === 'mosque' || cls === 'market') { const uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.6); }   // no house windows on these
      colorGeo(geo, wall, tiled ? (CLEAR ? new THREE.Color(TILES[((idx * 2654435761) >>> 8) % TILES.length]) : NEW_LOOK ? roofTile.clone().offsetHSL(((idx * 37) % 11 - 5) * 0.004, 0, ((idx * 53) % 9 - 4) * 0.02) : roofTile) : style === 'modern' ? new THREE.Color(0x9a9c9e) : kind === 1 ? white : roofFlat);
      geos.push(geo);
      yield;
      // which side faces the street, and how much room there is before the road's edge
      let front = 0, fd = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], b2 = p[(i + 1) % p.length]; const dd = streetDist((a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2); if (dd < fd) { fd = dd; front = i; } }
      const roofCol = CLEAR && !(satRoof === 'tarp' && !look) ? new THREE.Color(TILES[((idx * 2654435761) >>> 8) % TILES.length]) : satRoof === 'tarp' && !look ? new THREE.Color(0x2f62a8) : NEW_LOOK ? roofTile.clone().offsetHSL(((idx * 37) % 11 - 5) * 0.003, 0, ((idx * 53) % 9 - 4) * 0.012) : roofTile;   // (a monsoon tarpaulin left on)
      if (tiled) {
        // an ordinary house that is (nearly) a rectangle gets a real Goan roof: a hip roof with its ridge, or a gable
        // roof, the gable end on the street dressed as a frontão; other shapes keep the hip/skirt roofs below
        const rc = !kind && !style && !cls ? rectOf(p) : null;
        if (rc) {
          const hsh = ((idx * 2654435761) >>> 0) % 100, gable = storeys <= 2 && area < 400 && hsh < (rc.a / rc.b > 1.25 ? 50 : 25);   // gables on houses; big blocks keep a hip
          const fa = p[front], fb = p[(front + 1) % p.length], el = Math.hypot(fb[0] - fa[0], fb[1] - fa[1]) || 1;
          const along = ((fb[0] - fa[0]) * rc.ux + (fb[1] - fa[1]) * rc.uz) / el;
          const endOn = Math.abs(along) < 0.5 ? Math.sign(((fa[0] + fb[0]) / 2 - rc.cx) * rc.ux + ((fa[1] + fb[1]) / 2 - rc.cz) * rc.uz) : 0;
          geos.push(rectRoof(rc, base + h, gable ? 'gable' : 'hip', roofCol, wall, gable && fd < 30 ? endOn : 0));
          if (STREET_DETAIL) bld.roof = [rc.cx, rc.cz, rc.ux, rc.uz, rc.a, rc.b, gable ? 1 : 0];
        } else if (CLEAR && (bld.hips = roofRects(p) ?? undefined)) {   // any other shape made of rectangles: a hip roof on each, meeting in ridges and valleys
          bld.hips.forEach((r, i) => geos.push(rectRoof(r, base + h + i * 0.012, 'hip', roofCol, wall, 0)));
        } else {
        // a hip roof over simple shapes; a band of tiles all round the eaves over L, U and courtyard shapes
        const rise = style === 'church' ? Math.max(4, Math.sqrt(area) * 0.3) : Math.min(style === 'pub' ? 6 : 3.2, Math.sqrt(area) * 0.22);
        const simple = convex(p) && p.length <= (CLEAR ? 20 : 8), r = simple ? hipRoof(p, base + h, rise, CLEAR ? roofCol : roofTile) : skirtRoof(p, base + h, 7, Math.min(rise, 3.5), CLEAR ? roofCol : roofTile);
        if (STREET_DETAIL) bld.roof = simple ? [rise] : [Math.min(rise, 3.5), 7, 1];
        wallUV(r, 0); if (!simple) { const uv = r.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.6); }
        geos.push(r);
        }
      }
      const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length;
      yield;
      if (look) civicForm(geos, { cls, rec, name: rec?.[4] || nm?.[1] || '', p, base, h, area, idx, wall, roof: roofCol, look, g, street: segs.length ? streetDist : () => 99 });
      yield;
      const k1 = geos.length;   // (from here: the small details, near only)
      if (!look && NEW_LOOK && !kind && !quarter && style !== 'church' && style !== 'temple' && convex(p) && p.length <= 8) {   // (Fontainhas: the house kit instead)
        const flats = style === 'modern' || storeys >= 3 && area > 250;
        if (!ride && (flats || area < 700)) goanDetails(geos, p, base, h, storeys, flats, front, tiled ? roofTile : roofFlat, idx, fd);
        if (!tiled && !flats && area > 40 && area < 700) {   // a flat concrete roof: the black water tank, and on some a stair room
          const tk = (pick * 7919) % 1, sx = cx + (p[0][0] - cx) * 0.45, sz = cz + (p[0][1] - cz) * 0.45;
          geos.push(solid(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10).translate(sx, base + h + 0.65, sz), 0x1e1e1e));
          if (tk < 0.5) { const q = p[Math.floor(p.length / 2)], rx = cx + (q[0] - cx) * 0.35, rz = cz + (q[1] - cz) * 0.35; geos.push(solid(new THREE.BoxGeometry(2.6, 2.5, 2.6).translate(rx, base + h + 1.25, rz), wall.getHex())); }
        }
      }
      yield;
      if (REAL && !tiled && !look && !kind && style !== 'church' && style !== 'temple') {
        const detailed = NEW_LOOK && convex(p) && p.length <= 8, flats = style === 'modern' || storeys >= 3 && area > 250;
        const hasParapet = detailed && flats, hasTank = detailed && !flats && area > 40 && area < 700;   // what goanDetails already put up there
        roofKit(geos, p, base + h, hasTank ? 0 : area, idx, !hasParapet);
      }
      yield;
      const k2 = geos.length;   // (from here: the church fronts, temple towers and modern blocks' forms, far too)
      if (style === 'church') {
        // as St. Inez and the Panjim chapels: a white baroque front at the end of the nave, a scrolled gable with a cross
        // in the middle and a small bell tower either side
        const far = p.reduce((a, q) => (Math.hypot(q[0] - cx, q[1] - cz) > Math.hypot(a[0] - cx, a[1] - cz) ? q : a));
        const fx = far[0] + (cx - far[0]) * 0.15, fz = far[1] + (cz - far[1]) * 0.15;     // the front, a little in from the end
        const ax = cx - fx, az = cz - fz, al = Math.hypot(ax, az) || 1, sx = -az / al, sz = ax / al;   // across the front
        const half = Math.min(9, Math.sqrt(area) * 0.35), ang = Math.atan2(sx, sz);
        const piece = (geo: THREE.BufferGeometry, x: number, y: number, z: number, col: number) => { geo.rotateY(ang); geo.translate(x, y, z); geos.push(solid(geo, col)); };
        piece(new THREE.BoxGeometry(half * 1.2, 4.5, 1.2), fx, base + h + 2.25, fz, 0xfaf8f2);                       // the gable
        piece(new THREE.CylinderGeometry(half * 0.55, half * 0.55, 1.2, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), fx, base + h + 4.5, fz, 0xfaf8f2);
        piece(new THREE.BoxGeometry(0.4, 3, 0.4), fx, base + h + 6.5 + half * 0.4, fz, 0xf2efe6);                   // the cross
        piece(new THREE.BoxGeometry(1.6, 0.4, 0.4), fx, base + h + 7 + half * 0.4, fz, 0xf2efe6);
        for (const side of [-1, 1]) {
          const tx = fx + sx * half * side, tz = fz + sz * half * side, th = Math.min(h + 5, 18);
          piece(new THREE.BoxGeometry(3.2, th, 3.2), tx, base + th / 2, tz, 0xfaf8f2);
          piece(new THREE.BoxGeometry(3.6, 0.5, 3.6), tx, base + th, tz, 0xe8e2d4);
          piece(new THREE.SphereGeometry(1.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), tx, base + th + 0.2, tz, 0xfaf8f2);
        }
      }
      if (style === 'temple') {
        // as the Mahalaxmi and Maruti temples: a tower of saffron-and-white tiers, each ringed with small domes, a dome on top
        // and a golden kalash; a smaller tower over the hall as well
        const tower = (tx: number, tz: number, w0: number, tiers: number) => {
          let y = base + h, w = w0;
          for (let k = 0; k < tiers; k++) {
            const th = 2.6;
            geos.push(solid(new THREE.BoxGeometry(w, th, w).translate(tx, y + th / 2, tz), k % 2 ? 0xf2efe6 : 0xe8742a));
            for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) geos.push(solid(new THREE.SphereGeometry(w * 0.13, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(tx + dx * w * 0.42, y + th, tz + dz * w * 0.42), 0xd8502a));
            y += th; w *= 0.78;
          }
          geos.push(solid(new THREE.SphereGeometry(w * 0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(tx, y, tz), 0xd8502a));
          geos.push(solid(new THREE.ConeGeometry(0.5, 2.4, 8).translate(tx, y + w * 0.62 + 1.2, tz), 0xf2c230));
        };
        const w0 = Math.min(11, Math.sqrt(area) * 0.45);
        const far = p.reduce((a, q) => (Math.hypot(q[0] - cx, q[1] - cz) > Math.hypot(a[0] - cx, a[1] - cz) ? q : a));
        tower(cx + (far[0] - cx) * 0.35, cz + (far[1] - cz) * 0.35, w0, 5);
        tower(cx - (far[0] - cx) * 0.25, cz - (far[1] - cz) * 0.25, w0 * 0.6, 2);
      }
      if (style === 'modern') {
        // a water tank / lift room on the flat roof, and white vertical fins up the walls (as on the Municipal building)
        geos.push(solid(new THREE.BoxGeometry(5, 3, 4).translate(cx, base + h + 1.5, cz), 0xb8b8b4));
        for (let i = 0; i < p.length; i++) {
          const a = p[i], b2 = p[(i + 1) % p.length], L = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
          for (let s2 = 4; s2 < L - 2; s2 += 8) {
            const fx = a[0] + (b2[0] - a[0]) * s2 / L, fz = a[1] + (b2[1] - a[1]) * s2 / L;
            geos.push(solid(new THREE.BoxGeometry(0.8, h, 0.8).translate(fx, base + h / 2, fz), 0xf2efe6));
          }
        }
      }
      for (let i = k0; i < k1; i++) loL.push(geos[i]); for (let i = k2; i < geos.length; i++) loL.push(geos[i]);
    });
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    const bld: Building = { p, bb: [x0, z0, x1, z1], base, top: base + h, quarter, wall: wall.getHex() };
    if (STREET_DETAIL) {
      const own = !look && NEW_LOOK && !kind && !quarter && style !== 'church' && style !== 'temple' && convex(p) && p.length <= 8, flats = style === 'modern' || storeys >= 3 && area > 250;
      bld.form = (tiled ? 1 : 0) | (modern ? 2 : 0) | (look || kind || style || cls ? 4 : 0) | (own && flats && !tiled ? 8 : 0) | (own && (flats || area < 700) ? 32 : 0);
    }
    list.push(bld);
  };
  for (let idx = 0; idx < allB.length; idx++) { one(allB[idx], idx); if (idx % 40 === 39) yield; }
  yield;
  const group = new THREE.Group(); group.name = 'buildings';
  const mat = facadeMaterial(facadeTexture(), windowsLit), ink = new THREE.LineBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.8 });
  const lazy = new LazyChunks();
  for (const [k, all] of buckets) {
    const cx = (Math.floor(k / 4096) + 0.5) * CHUNK, cz = ((k % 4096 + 4096) % 4096 + 0.5) * CHUNK;
    lazy.add(k, cx, cz, function* () {   // a house at a time (a busy square took tens of milliseconds in one go on a phone)
      for (const job of jobs.get(all) ?? []) { const r = job(); if (r) yield* r; yield; }
      const bucket = all.filter(gg => gg && gg.attributes?.position && gg.attributes.position.count > 0);   // an odd footprint can give no geometry: leave it out
      if (!bucket.length) return;
      yield; const merged = yield* mergeStepped(bucket);
      if (!merged) { console.warn('buildings: a square could not be merged', k, bucket.length); return; }
      const loList = (loBuckets.get(all) ?? []).filter(gg => gg && gg.attributes?.position && gg.attributes.position.count > 0);
      const loMerged = loList.length && loList.length < bucket.length ? yield* mergeStepped(loList) : null;
      yield; for (const gg of bucket) gg.dispose();
      all.length = 0; loBuckets.delete(all);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      const chunk = new THREE.Group(); chunk.add(mesh);
      if (loMerged) { const far = new THREE.Mesh(loMerged, mat); far.castShadow = true; far.receiveShadow = true; far.visible = false; chunk.add(far); chunk.userData.lod = [mesh, far]; }
      if (!NEW_LOOK) chunk.add(new THREE.LineSegments(new THREE.EdgesGeometry(merged, 35), ink));
      chunk.userData.cx = cx; chunk.userData.cz = cz;
      group.add(chunk);
    });
  }
  return { group, list, lazy };
}

/** Each square of houses near the camera (within `r` m, the camera at (x, y, z) in the group's own metres) in full,
 *  the rest in their light version. */
export function lodBuildings(group: THREE.Group, x: number, y: number, z: number, r = 500) {
  for (const c of group.children) {
    const l = c.userData.lod as THREE.Mesh[] | undefined; if (!l || !c.visible) continue;
    const near = Math.hypot((c.userData.cx as number) - x, (c.userData.cz as number) - z, y * 0.5) < r + 150;   // (a square's middle; 150: half a square)
    if (l[0].visible !== near) { l[0].visible = near; l[1].visible = !near; }
  }
}

/** A grid over the buildings, so walking into one is a quick check. */
export class BuildingIndex {
  private cells = new Map<number, Building[]>();
  private static C = 30;
  constructor(list: Building[]) {
    const C = BuildingIndex.C;
    for (const b of list)
      for (let x = Math.floor(b.bb[0] / C); x <= Math.floor(b.bb[2] / C); x++)
        for (let z = Math.floor(b.bb[1] / C); z <= Math.floor(b.bb[3] / C); z++) { const k = x * 65536 + z; let a = this.cells.get(k); if (!a) this.cells.set(k, a = []); a.push(b); }
  }
  /** Is (X, Z) inside a building, or within r metres of its wall? */
  solid(X: number, Z: number, r: number): boolean {
    const a = this.cells.get(Math.floor(X / BuildingIndex.C) * 65536 + Math.floor(Z / BuildingIndex.C));
    if (!a) return false;
    for (const b of a) {
      if (X < b.bb[0] - r || X > b.bb[2] + r || Z < b.bb[1] - r || Z > b.bb[3] + r || (b.thin && r > 2.5)) continue;
      if (inPoly(b.p, X, Z)) return true;
      const p = b.p;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const ex = p[i][0] - p[j][0], ez = p[i][1] - p[j][1], L2 = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((X - p[j][0]) * ex + (Z - p[j][1]) * ez) / L2));
        if (Math.hypot(X - p[j][0] - ex * t, Z - p[j][1] - ez * t) < r) return true;
      }
    }
    return false;
  }
}
