// The compounds of a Goan town (the clear look, December 2026): every house stands in its own plot, with a boundary wall
// of laterite blocks or plaster, a gate and a drive on the street side, a yard of lawn, swept red earth, pavers or
// concrete, beds with crotons and bougainvillea along the walls, and what a yard holds: a well, a shed, a washing line,
// a table under an umbrella. Blocks of flats get a paved compound with parking bays.
// The houses, their outlines and the streets are the real map's. The map has no compound walls or gardens: each plot is
// fitted to the real room round its house (half way to the neighbours, up to the pavement), and what is in it is chosen
// house by house.
// Built in squares, a few milliseconds a frame, only round the view.
import * as THREE from 'three';
import { T, inPoly, type Ground } from './data';
import type { Building, BuildingIndex } from './buildings';
import type { Seg } from './roads';
import { LazyChunks } from './lazy';
import { slicer } from './slice';
import { leaves, shrub } from './leaves'; import { LEAFY } from './aaa';
import { yardTrees } from './trees';

export const PLOT_CELL = 100;
const PHONE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
/** What a surface is made of (the material's `kind`): see SURFACE. */
const PLASTER = 0, LATERITE = 1, HEDGE = 2, LAWN = 3, PAVERS = 4, CONCRETE = 5, EARTH = 6, SOIL = 7, TIN = 8;
type V3 = [number, number, number];
interface Plot { h: Building; cx: number; cz: number; ux: number; uz: number; /** the plot's edges in the house's own axes */ s0: number; s1: number; t0: number; t1: number; a: number; b: number; front: number; room: number; seed: number }

const C = (hex: number) => new THREE.Color(hex);
const WALLS: [number, number, number, number][] = [   // kind, colour, coping, height
  [LATERITE, 0x9a5c46, 0x8c5440, 1.25], [LATERITE, 0xa3664e, 0xd8d2c4, 1.35], [PLASTER, 0xe6dcc4, 0xb0563c, 1.4], [PLASTER, 0xf0ece0, 0xc9c3b4, 1.3],
  [PLASTER, 0xd9c08a, 0xf0ece0, 1.35], [PLASTER, 0xb9b5aa, 0xa5a197, 1.5], [PLASTER, 0xe9e4d6, 0xe9e4d6, 0.9], [HEDGE, 0x3f5f28, 0, 1.25]];
const GREEN = new THREE.Color(0x4a6a2e);
const SHRUBS = [0x3f6a2c, 0x54782f, 0xb8862a, 0xa8501f, 0x37602a, 0x6b8436, 0xc49a34, 0x466f30];
const BLOOMS = [0xc22a78, 0xd44a92, 0xe07a2c, 0xf0ece4, 0xc8324a];

class Mesh {
  P: number[] = []; N: number[] = []; C: number[] = []; K: number[] = []; I: number[] = [];
  /** Four corners in order round the face, its normal worked out from them (towards `up` if given). */
  quad(a: V3, b: V3, c: V3, d: V3, cl: THREE.Color, k: number, out?: V3) {
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - a[0], by = d[1] - a[1], bz = d[2] - a[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const o = out ?? [0, 1, 0], flip = nx * o[0] + ny * o[1] + nz * o[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const i = this.P.length / 3; for (const v of [a, b, c, d]) { this.P.push(...v); this.N.push(nx, ny, nz); this.C.push(cl.r, cl.g, cl.b); this.K.push(k); }
    if (flip) this.I.push(i, i + 2, i + 1, i, i + 3, i + 2); else this.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** A box standing at (x, y, z), its length along (ux, uz). */
  box(x: number, y: number, z: number, ux: number, uz: number, l: number, h: number, w: number, cl: THREE.Color, k: number, top = cl, kt = k) {
    const vx = -uz, vz = ux, p = (s: number, t: number, hh: number): V3 => [x + ux * s * l / 2 + vx * t * w / 2, y + hh, z + uz * s * l / 2 + vz * t * w / 2];
    this.quad(p(-1, -1, h), p(1, -1, h), p(1, 1, h), p(-1, 1, h), top, kt);
    this.quad(p(-1, -1, 0), p(1, -1, 0), p(1, -1, h), p(-1, -1, h), cl, k, [-vx, 0, -vz]); this.quad(p(-1, 1, 0), p(1, 1, 0), p(1, 1, h), p(-1, 1, h), cl, k, [vx, 0, vz]);
    this.quad(p(-1, -1, 0), p(-1, 1, 0), p(-1, 1, h), p(-1, -1, h), cl, k, [-ux, 0, -uz]); this.quad(p(1, -1, 0), p(1, 1, 0), p(1, 1, h), p(1, -1, h), cl, k, [ux, 0, uz]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(this.K, 1)); g.setIndex(this.I); return g;
  }
}

/** One material for every surface of a plot: grass, pavers, laterite blocks, hedge leaves, all drawn by the graphics card and faded out before they are finer than a pixel. */
function surfaces(offset: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: offset, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float kind; varying float vK; varying vec3 vW; varying vec3 vNw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = kind; vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vNw = normal;');
    sh.fragmentShader = `varying float vK; varying vec3 vW; varying vec3 vNw; vec3 bump = vec3(0.0);
float pH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float pN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pH(i), pH(i + vec2(1, 0)), f.x), mix(pH(i + vec2(0, 1)), pH(i + vec2(1, 1)), f.x), f.y); }
float joint(vec2 q, float w, vec2 px) { vec2 f = min(fract(q), 1.0 - fract(q)), s = smoothstep(vec2(w) - px, vec2(w) + px, f); return 1.0 - min(s.x, s.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float k = floor(vK + 0.5), px = max(fwidth(vW.x), fwidth(vW.z)) + 1e-4, near = 1.0 - smoothstep(0.12, 0.45, px), mid = pN(vW.xz * 0.35), big = pN(vW.xz * 0.09 + 3.0); vec3 c = diffuseColor.rgb;
        vec2 wall = vec2(abs(vNw.x) > abs(vNw.z) ? vW.z : vW.x, vW.y);
        if (k == 0.0) c *= 0.93 + 0.1 * mid + 0.05 * (pN(vW.xz * 6.0) - 0.5) * near;
        else if (k == 1.0) { vec2 q = wall / vec2(0.42, 0.24); q.x += 0.5 * mod(floor(q.y), 2.0); if (vNw.y > 0.5) q = vW.xz / 0.42; c *= (0.8 + 0.36 * pH(floor(q))) * (1.0 - 0.35 * joint(q, 0.06, fwidth(q)) * near); }
        else if (k == 2.0) { float n = pN(vW.xz * 5.0 + vW.y * 4.0), n2 = pN(vW.zx * 11.0 + vW.y * 9.0); c *= 0.55 + 0.6 * n + 0.35 * n2 * near; bump = (vec3(n, n2, pN(vW.xz * 7.0 + 9.0)) - 0.5) * 1.3; }
        else if (k == 3.0) { float n = pN(vW.xz * 2.2), n2 = pN(vW.xz * 9.0); c *= 0.84 + 0.2 * mid + 0.14 * n + 0.2 * (n2 - 0.5) * near; c = mix(c, vec3(0.33, 0.29, 0.13), smoothstep(0.58, 0.85, big * 0.6 + n * 0.4) * 0.45); }
        else if (k == 4.0) { vec2 q = vW.xz / 0.62; c *= (0.88 + 0.2 * pH(floor(q))) * (1.0 - 0.42 * joint(q, 0.045, fwidth(q)) * near) * (0.9 + 0.16 * mid); }
        else if (k == 5.0) { vec2 q = vW.xz / 2.6; c *= (0.84 + 0.2 * mid + 0.08 * pN(vW.xz * 4.0) * near) * (1.0 - 0.35 * joint(q, 0.012, fwidth(q))); c *= 1.0 - 0.22 * smoothstep(0.55, 0.8, big * 0.5 + mid * 0.5); }
        else if (k == 6.0) { float n = pN(vW.xz * 1.3); c *= 0.8 + 0.22 * mid + 0.16 * n + 0.28 * (pH(floor(vW.xz * 9.0)) - 0.5) * near; }
        else if (k == 7.0) c *= 0.7 + 0.5 * pN(vW.xz * 5.0);
        else if (k == 8.0) { float r = sin((abs(vNw.x) > abs(vNw.z) ? vW.z : vW.x) * 40.0); c *= 1.0 + 0.16 * r * near; c = mix(c, vec3(0.22, 0.1, 0.05), smoothstep(0.6, 0.85, mid) * 0.5); }
        else if (k == 9.0) { vec2 q = vW.xz / 0.24; c *= 1.0 + 0.5 * joint(q, 0.06, fwidth(q)) * near; c += vec3(0.02, 0.035, 0.06) * mid; }   // solar cells
        if (abs(vNw.y) < 0.5 && k < 2.0) c *= 1.0 - 0.25 * smoothstep(0.35, 0.8, pN(vec2(wall.x * 1.7, wall.y * 0.6)));   // rain-streaked walls
        diffuseColor.rgb = c; }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n      normal = normalize(normal + mat3(viewMatrix) * bump);');
  };
  m.customProgramCacheKey = () => 'plots';
  return m;
}

/** Which half metres are taken, in tiles of 32 m (one set of them all grew to hundreds of thousands, and each time it outgrew itself a frame stood still 45 ms). */
class Marks {
  private tiles = new Map<number, Uint8Array>();
  has(x: number, z: number) { const i = Math.floor(x * 2), j = Math.floor(z * 2), t = this.tiles.get((i >> 6) * 65536 + (j >> 6)); return !!t && t[(i & 63) * 64 + (j & 63)] === 1; }
  add(x: number, z: number) { const i = Math.floor(x * 2), j = Math.floor(z * 2), k = (i >> 6) * 65536 + (j >> 6); let t = this.tiles.get(k); if (!t) this.tiles.set(k, t = new Uint8Array(4096)); t[(i & 63) * 64 + (j & 63)] = 1; }
}
export class Plots {
  readonly group = new THREE.Group();
  readonly lazy = new LazyChunks();
  /** Every cell's houses, and the ground already taken by a plot (half-metre cells). */
  private taken = new Marks();
  private roads = new Map<number, Seg[]>();
  private plots = new Map<number, Plot[]>();
  private by = new Map<number, Building[]>();
  private groundMat = surfaces(true); private wallMat = surfaces(false); private leafMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private shrub = LEAFY ? shrub(0.78, 11, 84, 0.17) : leaves(0.62, 0, 0.5, 0, 0xffffff, PHONE ? 26 : 60, 0.24, 11); private low = LEAFY ? shrub(0.46, 5, 48, 0.12) : leaves(0.36, 0, 0.26, 0, 0xffffff, PHONE ? 14 : 30, 0.17, 5);

  constructor(private g: Ground, private bi: BuildingIndex, houses: Building[], segs: Seg[], private wet: (x: number, z: number) => boolean, skip: (h: Building) => boolean, private kept: (x: number, z: number) => boolean) {
    this.group.name = 'plots';
    for (const s of segs) {
      if (s.deck !== null || s.deckAt) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(s.bx - s.ax, s.bz - s.az) / 10));
      for (let i = 0; i <= n; i++) { const k = this.rk(s.ax + (s.bx - s.ax) * i / n, s.az + (s.bz - s.az) * i / n); let a = this.roads.get(k); if (!a) this.roads.set(k, a = []); if (!a.includes(s)) a.push(s); }
    }
    const by = this.by;
    for (const h of houses) { if (h.form === undefined || skip(h)) continue; const k = Math.floor((h.bb[0] + h.bb[2]) / 2 / PLOT_CELL) * 4096 + Math.floor((h.bb[1] + h.bb[3]) / 2 / PLOT_CELL); let a = by.get(k); if (!a) by.set(k, a = []); a.push(h); }
    for (const k of by.keys()) this.lazy.add(k, (Math.floor(k / 4096) + 0.5) * PLOT_CELL, (k % 4096 + 0.5) * PLOT_CELL, () => this.make(k));
  }
  /** Open ground: no house, plot, street or water within r metres. */
  private open(x: number, z: number, r: number) { if (this.wet(x, z) || this.kept(x, z) || this.bi.solid(x, z, r) || this.street(x, z) < r * 0.5) return false; for (const [i, j] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.taken.has(x + i, z + j)) return false; return true; }
  private rk(x: number, z: number) { return Math.floor(x / 25) * 65536 + Math.floor(z / 25); }
  /** How far from the nearest pavement's outer edge (negative: on it), up to 20 m. */
  private street(x: number, z: number) {
    let best = 20; const cx = Math.floor(x / 25), cz = Math.floor(z / 25);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.roads.get((cx + i) * 65536 + cz + j) ?? []) {
      const vx = s.bx - s.ax, vz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz || 1)));
      best = Math.min(best, Math.hypot(s.ax + vx * t - x, s.az + vz * t - z) - s.half - (s.half >= 6 ? 2.6 : 1.6));
    }
    return best;
  }

  /** The house's plot: its box along its own walls, let out on each side until it meets the pavement, water, another plot, or half way to a neighbour. */
  private lay(h: Building): Plot | null {
    const p = h.p; let best = 1e18, ux = 1, uz = 0, box = [0, 0, 0, 0];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue;
      const x = (b[0] - a[0]) / L, z = (b[1] - a[1]) / L; let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
      for (const q of p) { const s = q[0] * x + q[1] * z, t = -q[0] * z + q[1] * x; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
      const A = (s1 - s0) * (t1 - t0); if (A < best) { best = A; ux = x; uz = z; box = [s0, s1, t0, t1]; }
    }
    if (best > 6000 || best < 22) return null;
    const vx = -uz, vz = ux, sm = (box[0] + box[1]) / 2, tm = (box[2] + box[3]) / 2, cx = ux * sm + vx * tm, cz = uz * sm + vz * tm, a = (box[1] - box[0]) / 2, b = (box[3] - box[2]) / 2;
    const e = [-a, a, -b, b], flats = !!((h.form ?? 0) & 2) || best > 700, seed = ((Math.round(cx * 10) * 73856093) ^ (Math.round(cz * 10) * 19349663)) >>> 0;
    const near = [0, 0, 0, 0];   // how far each side is from a street
    const at = (s: number, t: number): [number, number] => [cx + ux * s + vx * t, cz + uz * s + vz * t];
    for (let side = 0; side < 4; side++) {
      const along = side < 2, sg = side % 2 ? 1 : -1, half = along ? b : a, most = flats ? 10 : 7 + (seed >> side * 3) % 7, from = along ? a : b; let m = 0, hit = 0;
      for (let k = 0.5; k <= most; k += 0.5) {
        for (let q = -half + 0.3; q <= half - 0.29 && !hit; q += Math.min(1.5, Math.max(0.5, half * 2 - 0.6))) {
          const [x, z] = along ? at(sg * (from + k), q) : at(q, sg * (from + k));
          if (this.street(x, z) < 0.15 || this.wet(x, z)) hit = 1; else if (this.taken.has(x, z)) hit = 3; else if (k > 0.6 && !inPoly(p, x, z) && this.bi.solid(x, z, 0.3)) hit = 2;
        }
        if (hit) break; m = k;
      }
      if (hit === 2) m = m * 0.5; else if (hit) m = Math.max(0, m - 0.1);
      e[side] = sg * (from + m); const [x, z] = along ? at(sg * (from + m + 0.4), 0) : at(0, sg * (from + m + 0.4)); near[side] = this.street(x, z);
    }
    // the corners, let out both ways, may still run into something: draw the longer sides in until they are clear
    for (let tries = 0; tries < 24; tries++) {
      let bad = -1; for (const [i, j] of [[0, 2], [0, 3], [1, 2], [1, 3]]) { const [x, z] = at(e[i], e[j]); if (this.street(x, z) < 0.05 || this.wet(x, z) || this.taken.has(x, z) || (!inPoly(p, x, z) && this.bi.solid(x, z, 0.2))) { bad = Math.abs(e[i]) - a > Math.abs(e[j]) - b ? i : j; break; } }
      if (bad < 0) break; const lim = bad < 2 ? a : b; if (Math.abs(e[bad]) <= lim + 0.4) break; e[bad] -= Math.sign(e[bad]) * 0.5;
    }
    const room = [-e[0] - a, e[1] - a, -e[2] - b, e[3] - b];
    for (let s = e[0]; s <= e[1]; s += 0.45) for (let t = e[2]; t <= e[3]; t += 0.45) { const [x, z] = at(s, t); this.taken.add(x, z); }
    let front = -1, fd = 6; for (let k = 0; k < 4; k++) if (near[k] < fd && room[k] > 0.8) { fd = near[k]; front = k; }
    return { h, cx, cz, ux, uz, s0: e[0], s1: e[1], t0: e[2], t1: e[3], a, b, front, room: Math.max(...room), seed };
  }

  /** Give the houses of a square their plots (once), so a square's planting knows the plots next door. */
  private *layAll(key: number): Generator<void, void> {
    if (this.plots.has(key)) return; const out: Plot[] = []; this.plots.set(key, out); const due = slicer(2.5);
    for (const h of this.by.get(key) ?? []) { const q = this.lay(h); if (q) out.push(q); if (due()) yield; }
  }
  private *make(key: number): Generator<void, void> {
    const due = slicer(2.5), G = new Mesh(), S = new Mesh(), g = this.g, bushes: [number, number, number, number, number][] = [], trees: [number, number, number, number, number][] = [], lows: [number, number, number, number, number][] = [];
    for (const o of [0, -4097, -4096, -4095, -1, 1, 4095, 4096, 4097]) yield* this.layAll(key + o); const plots = this.plots.get(key)!;
    for (const q of plots) { this.fill(q, G, S, bushes, lows, trees); if (due()) yield; }
    // the open ground between the plots: scrub and self-sown trees, thick here and thin there
    { let sd = (key * 7919) % 2147483646 + 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, X0 = Math.floor(key / 4096) * PLOT_CELL, Z0 = key % 4096 * PLOT_CELL; rnd();
      for (let i = 0; i < 60; i++) { const mx = X0 + rnd() * PLOT_CELL, mz = Z0 + rnd() * PLOT_CELL, n = 2 + Math.floor(rnd() * 7), spread = 1.5 + rnd() * 4, hex = SHRUBS[Math.floor(rnd() * SHRUBS.length)];
        if (rnd() < 0.45 && this.open(mx, mz, 3)) trees.push([mx, mz, 0.5 + rnd() * 0.55, 0, rnd()]);
        for (let k = 0; k < n; k++) { const x = mx + (rnd() - 0.5) * spread * 2, z = mz + (rnd() - 0.5) * spread * 2; if (this.open(x, z, 0.6)) (rnd() < 0.55 ? bushes : lows).push([x, z, 0.7 + rnd() * 1.1, rnd() < 0.7 ? 0x4a6630 : hex, rnd()]); } if (due()) yield; } }
    const cell = new THREE.Group(); cell.userData.at = [(Math.floor(key / 4096) + 0.5) * PLOT_CELL, (key % 4096 + 0.5) * PLOT_CELL]; void g;
    if (G.I.length) { const m = new THREE.Mesh(G.build(), this.groundMat); m.receiveShadow = true; m.renderOrder = 1; cell.add(m); yield; }
    if (S.I.length) { const m = new THREE.Mesh(S.build(), this.wallMat); m.castShadow = m.receiveShadow = true; cell.add(m); }
    yield;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), cl = new THREE.Color();
    for (const [geo, l] of [[this.shrub, bushes], [this.low, lows]] as const) if (l.length) {
      const im = new THREE.InstancedMesh(geo, this.leafMat, l.length);
      l.forEach(([x, z, s, hex, r], i) => { M.compose(new THREE.Vector3(x, this.g.heightAt(x, z), z), Q.setFromAxisAngle(U, r * 6.28), new THREE.Vector3(s, s * (0.8 + r * 0.4), s)); im.setMatrixAt(i, M); im.setColorAt(i, LEAFY ? cl.set(hex).lerp(GREEN, BLOOMS.includes(hex) ? 0.3 : 0.62).multiplyScalar(0.42 + r * 0.2) : cl.set(hex)); });
      im.name = 'shrub'; yield; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); cell.add(im); yield;
    }
    yield;
    for (const [n, geo] of this.kinds().entries()) { const l = trees.filter((_, i) => i % 3 === n); if (!l.length) continue;
      const im = new THREE.InstancedMesh(geo, this.leafMat, l.length); l.forEach(([x, z, s, , r], i) => { M.compose(new THREE.Vector3(x, this.g.heightAt(x, z), z), Q.setFromAxisAngle(U, r * 6.28), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, M); im.setColorAt(i, cl.setScalar(0.85 + r * 0.3)); });
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); cell.add(im); yield; }
    this.group.add(cell);
  }

  /** What stands on a flat roof: a tin shade over half the terrace, rows of solar panels, a paved or red-waterproofed floor, a table under an umbrella. */
  private terrace(q: Plot, S: Mesh, rnd: () => number) {
    const { h, cx, cz, ux, uz, a, b } = q, F = h.form ?? 0, vx = -uz, vz = ux, y = h.top + 0.03, big = a * b * 4 > 420; if (F & 1 || (F & 4 && !(big && (F & 2 || h.top - h.base > 9))) || h.roof || h.hips || a < 2.4 || b < 2.4) return;   // (a landmark's own roof stays as it is, but for the big plain blocks)
    const P = (s: number, t: number, hh: number): V3 => [cx + ux * s + vx * t, y + hh, cz + uz * s + vz * t], ok = (s0: number, s1: number, t0: number, t1: number) => [[s0, t0], [s1, t0], [s1, t1], [s0, t1], [(s0 + s1) / 2, (t0 + t1) / 2]].every(([s, t]) => { const p = P(s, t, 0); return inPoly(h.p, p[0], p[2]); });
    const floor = rnd(); if (floor < 0.55 && ok(-a + 0.4, a - 0.4, -b + 0.4, b - 0.4)) S.quad(P(-a + 0.35, -b + 0.35, 0), P(a - 0.35, -b + 0.35, 0), P(a - 0.35, b - 0.35, 0), P(-a + 0.35, b - 0.35, 0), C(floor < 0.16 ? 0x9a5a48 : floor < 0.36 ? 0xbdb09a : 0xd2c6a6), floor < 0.16 ? CONCRETE : PAVERS);
    if (big) {   // a big block's roof: the slab's joints, pipes, plant rooms, rows of air-conditioning units, tanks on a frame, a field of panels
      const grey = C(0xc4bfb2), pale = C(0xe2e0da), n = Math.min(16, Math.floor(a * b * 4 / 110)), south = vz > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const s = (rnd() - 0.5) * 2 * (a - 3.5), t = (rnd() - 0.5) * 2 * (b - 3.5), k = rnd(); if (!ok(s - 3, s + 3, t - 2.4, t + 2.4)) continue; const p = P(s, t, 0);
        if (k < 0.3) for (let j = -2; j <= 2; j++) for (const r of [-0.7, 0.7]) { const w = P(s + j * 1.25, t + r, 0); S.box(w[0], w[1], w[2], ux, uz, 0.95, 0.75, 0.4, pale, PLASTER, C(0xb9b8b2)); }
        else if (k < 0.45) { S.box(p[0], p[1], p[2], ux, uz, 3.6, 2.5, 3, C(0xd4cebf), PLASTER, grey); S.box(p[0], p[1] + 2.5, p[2], ux, uz, 4.1, 0.14, 3.5, grey, CONCRETE); }
        else if (k < 0.62) for (let j = 0; j < 4; j++) { const w = P(s - 2 + j * 1.35, t, 0); S.box(w[0], w[1], w[2], ux, uz, 1.05, 0.35, 1.05, grey, PLASTER); S.box(w[0], w[1] + 0.35, w[2], ux, uz, 0.95, 1.15, 0.95, C(j % 2 ? 0x1d1d20 : 0x28324a), PLASTER); }
        else if (k < 0.84) for (let r = -1; r <= 1; r++) for (let j = -3; j < 3; j++) { const hi = (o: number) => o * south < 0 ? 0.85 : 0.3, x = s + j * 1.02, z = t + r * 1.65; S.quad(P(x, z - 0.6, hi(-1)), P(x + 0.96, z - 0.6, hi(-1)), P(x + 0.96, z + 0.6, hi(1)), P(x, z + 0.6, hi(1)), C(0x16243c), 9); }
        else { S.box(p[0], p[1] + 0.12, p[2], ux, uz, 6, 0.14, 0.14, C(0xa8a8a4), PLASTER); S.box(p[0], p[1] + 0.12, p[2], vx, vz, 4.6, 0.14, 0.14, C(0xa8a8a4), PLASTER); }
      }
      return;
    }
    const sg = rnd() < 0.5 ? 1 : -1, kind = rnd(), st = 0x8a8d90;
    if (kind < 0.36) {   // the tin shade every Goan terrace grows against the rain
      const w = Math.min(a * 0.95, 9), s0 = sg > 0 ? a - 0.5 - w : -a + 0.5, s1 = s0 + w, t0 = -b + 0.5, t1 = b - 0.5; if (!ok(s0, s1, t0, t1)) return;
      const col = C([0x7d8a92, 0x4c6f88, 0x9a5a48, 0x5f7f68, 0xa9adae][Math.floor(rnd() * 5)]);
      for (const s of [s0 + 0.1, s1 - 0.1]) for (const t of [t0 + 0.1, t1 - 0.1]) { const p = P(s, t, 0); S.box(p[0], p[1], p[2], ux, uz, 0.1, 2.5, 0.1, C(st), PLASTER); }
      const tm = (t0 + t1) / 2; for (const o of [-1, 1]) { const e = o < 0 ? t0 - 0.4 : t1 + 0.4; S.quad(P(s0 - 0.3, e, 2.45), P(s1 + 0.3, e, 2.45), P(s1 + 0.3, tm, 3.15), P(s0 - 0.3, tm, 3.15), col, TIN); }
    } else if (kind < 0.62) {   // solar panels, tilted south, in rows
      const south = vz > 0 ? 1 : -1, rows = Math.min(3, Math.floor((b * 2 - 1.6) / 2.1)), len = Math.min(a * 0.9, 7), s0 = sg > 0 ? a - 0.8 - len : -a + 0.8, frame = C(0xc8ccd0);
      for (let r = 0; r < rows; r++) { const t = -b + 1.7 + r * 2.1; if (!ok(s0, s0 + len, t - 0.8, t + 0.8)) continue; const hi = (o: number) => o * south < 0 ? 0.95 : 0.3; S.quad(P(s0 - 0.05, t - 0.8, hi(-1) - 0.02), P(s0 + len + 0.05, t - 0.8, hi(-1) - 0.02), P(s0 + len + 0.05, t + 0.8, hi(1) - 0.02), P(s0 - 0.05, t + 0.8, hi(1) - 0.02), frame, PLASTER);
        for (let s = s0; s + 0.98 <= s0 + len; s += 1.02) S.quad(P(s, t - 0.75, hi(-1)), P(s + 0.96, t - 0.75, hi(-1)), P(s + 0.96, t + 0.75, hi(1)), P(s, t + 0.75, hi(1)), C(0x16243c), 9); }
    } else if (kind < 0.8 && !(F & 8)) {   // somewhere to sit in the evening
      const s = sg * a * 0.5, t = (rnd() - 0.5) * b, p = P(s, t, 0), hex = C([0xe8c02c, 0x5fa6ba, 0xb8442f, 0xece6d8][Math.floor(rnd() * 4)]); S.box(p[0], p[1], p[2], ux, uz, 0.06, 2.4, 0.06, C(0xd0ccc0), PLASTER); S.box(p[0], p[1] + 0.68, p[2], ux, uz, 1, 0.05, 1, C(0xe8e4da), PLASTER);
      for (let i = 0; i < 8; i++) { const A = i / 8 * 6.283, B = (i + 1) / 8 * 6.283; S.quad([p[0] + Math.cos(A) * 1.45, y + 2.1, p[2] + Math.sin(A) * 1.45], [p[0] + Math.cos(B) * 1.45, y + 2.1, p[2] + Math.sin(B) * 1.45], [p[0], y + 2.55, p[2]], [p[0], y + 2.55, p[2]], hex, PLASTER); }
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) S.box(p[0] + i * 0.95, y + 0.22, p[2] + j * 0.95, ux, uz, 0.45, 0.22, 0.45, C(0xe8e4da), PLASTER);
    }
  }

  private treeKinds: THREE.BufferGeometry[] | null = null;
  private kinds() { return this.treeKinds ??= yardTrees(PHONE); }

  private fill(q: Plot, G: Mesh, S: Mesh, bushes: number[][], lows: number[][], trees: number[][]) {
    const { cx, cz, ux, uz, s0, s1, t0, t1, a, b, h } = q, vx = -uz, vz = ux, g = this.g;
    let sd = q.seed % 2147483646 + 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; rnd(); rnd();
    const at = (s: number, t: number): [number, number] => [cx + ux * s + vx * t, cz + uz * s + vz * t];
    const flats = !!((h.form ?? 0) & 2) || a * b * 4 > 700, w = s1 - s0, d = t1 - t0, inHouse = (s: number, t: number) => { const [x, z] = at(s, t); return inPoly(h.p, x, z); };
    /** A piece of ground, laid on the land. */
    const lay = (p0: number, p1: number, q0: number, q1: number, kind: number, hex: number, up: number) => {
      if (p1 - p0 < 0.15 || q1 - q0 < 0.15) return; const n = Math.ceil((p1 - p0) / 2.4), m = Math.ceil((q1 - q0) / 2.4), cl = C(hex);
      const P = (i: number, j: number): V3 => { const [x, z] = at(p0 + (p1 - p0) * i / n, q0 + (q1 - q0) * j / m); return [x, g.heightAt(x, z) + up, z]; };
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        const c = [[0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95], [0.5, 0.5]].every(([u, v]) => inHouse(p0 + (p1 - p0) * (i + u) / n, q0 + (q1 - q0) * (j + v) / m)); if (c) continue;
        G.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), cl, kind);
      }
    };
    const pick = rnd(), small = q.room < 1.6;
    const yard: [number, number] = flats ? (pick < 0.55 ? [PAVERS, 0x9c958a] : [CONCRETE, 0x8f8c85]) : small ? (pick < 0.5 ? [CONCRETE, 0x96928a] : [PAVERS, 0xa1897a])
      : pick < 0.42 ? [LAWN, [0x55702f, 0x5f7634, 0x4c682c][Math.floor(rnd() * 3)]] : pick < 0.66 ? [EARTH, [0x96634a, 0x8b5b46, 0xa0765a][Math.floor(rnd() * 3)]] : pick < 0.86 ? [PAVERS, [0xa89a88, 0xa67862, 0x9a948a][Math.floor(rnd() * 3)]] : [CONCRETE, 0x99958c];
    lay(s0, s1, t0, t1, yard[0], yard[1], 0.05);
    // a paved apron round the house, as every Goan house has against the monsoon
    if (!small && !flats) lay(Math.max(s0, -a - 0.9), Math.min(s1, a + 0.9), Math.max(t0, -b - 0.9), Math.min(t1, b + 0.9), CONCRETE, 0xa8a296, 0.065);
    this.terrace(q, S, rnd);
    if (small) return;
    // ---- the wall, with the gate on the street side ----
    const wt = flats ? WALLS[2 + Math.floor(rnd() * 4)] : WALLS[Math.floor(rnd() * WALLS.length)], [wk, wc, cop, wh] = wt, wall = C(wc), cap = C(cop || wc), lat = q.front < 2;   // lat: the front runs along t
    const gw = flats ? 4.6 : 3, sides: [number, number, number, number, number][] = [[s0, t0, s0, t1, 0], [s1, t0, s1, t1, 1], [s0, t0, s1, t0, 2], [s0, t1, s1, t1, 3]], fl = lat ? d : w, gc = q.front < 0 ? 0 : fl < gw + 2 ? fl / 2 : rnd() < 0.5 ? gw / 2 + 0.9 : fl - gw / 2 - 0.9;
    for (const [p0, q0, p1, q1, k] of sides) {
      const room = k === 0 ? -s0 - a : k === 1 ? s1 - a : k === 2 ? -t0 - b : t1 - b; if (room < 0.55) continue;   // the house itself is the edge there
      const L = Math.hypot(p1 - p0, q1 - q0), run = (from: number, to: number) => {
        const n = Math.max(1, Math.ceil((to - from) / 3));
        for (let i = 0; i < n; i++) {
          const u0 = from + (to - from) * i / n, u1 = from + (to - from) * (i + 1) / n, [x0, z0] = at(p0 + (p1 - p0) * u0 / L, q0 + (q1 - q0) * u0 / L), [x1, z1] = at(p0 + (p1 - p0) * u1 / L, q0 + (q1 - q0) * u1 / L), l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.05) continue;
          const dx = (x1 - x0) / l, dz = (z1 - z0) / l, y0 = g.heightAt(x0, z0), y1 = g.heightAt(x1, z1), th = wk === HEDGE ? 0.75 : 0.2;
          // a length of wall following the ground: its two faces, and its coping
          const F = (x: number, y: number, z: number, o: number, hh: number): V3 => [x - dz * o, y + hh, z + dx * o];
          for (const o of [-1, 1]) S.quad(F(x0, y0, z0, o * th / 2, -0.3), F(x1, y1, z1, o * th / 2, -0.3), F(x1, y1, z1, o * th / 2, wh), F(x0, y0, z0, o * th / 2, wh), wall, wk, [-dz * o, 0, dx * o]);
          const ct = wk === HEDGE ? th : th + 0.12, ch = wk === HEDGE ? wh : wh + 0.08;
          S.quad(F(x0, y0, z0, -ct / 2, ch), F(x1, y1, z1, -ct / 2, ch), F(x1, y1, z1, ct / 2, ch), F(x0, y0, z0, ct / 2, ch), cap, wk === HEDGE ? HEDGE : PLASTER);
          if (wk !== HEDGE) for (const o of [-1, 1]) S.quad(F(x0, y0, z0, o * ct / 2, wh), F(x1, y1, z1, o * ct / 2, wh), F(x1, y1, z1, o * ct / 2, ch), F(x0, y0, z0, o * ct / 2, ch), cap, PLASTER, [-dz * o, 0, dx * o]);
        }
      };
      const post = (u: number) => { const [x, z] = at(p0 + (p1 - p0) * u / L, q0 + (q1 - q0) * u / L), y = g.heightAt(x, z); S.box(x, y - 0.3, z, ux, uz, 0.42, wh + 0.65, 0.42, wk === HEDGE ? C(0xe6dcc4) : wall, wk === HEDGE ? PLASTER : wk); S.box(x, y + wh + 0.35, z, ux, uz, 0.56, 0.1, 0.56, cap, PLASTER); };
      if (k === q.front && L > gw + 0.8) {
        run(0, gc - gw / 2); run(gc + gw / 2, L); post(gc - gw / 2); post(gc + gw / 2);
        // the gate, its two leaves half open
        const [gx, gz] = at(p0 + (p1 - p0) * gc / L, q0 + (q1 - q0) * gc / L), iron = C([0x2e2e30, 0x5a3a2a, 0x3c4a5a, 0xd8d4c8][Math.floor(rnd() * 4)]), dx = lat ? vx : ux, dz = lat ? vz : uz, y = g.heightAt(gx, gz) + 0.1;
        for (const o of [-1, 1]) { const px = gx + dx * o * gw * 0.26, pz = gz + dz * o * gw * 0.26; for (const hh of [0.05, 0.55, 1.1]) S.box(px, y + hh, pz, dx, dz, gw * 0.46, 0.06, 0.05, iron, PLASTER); for (let i = -3; i <= 3; i++) S.box(px + dx * i * gw * 0.07, y, pz + dz * i * gw * 0.07, dx, dz, 0.035, 1.15, 0.035, iron, PLASTER); }
      } else run(0, L);
    }
    // ---- the drive, from the gate to the house ----
    const sg = q.front % 2 ? 1 : -1, off = (lat ? t0 : s0) + gc;
    if (q.front >= 0) {
      const pv: [number, number] = rnd() < 0.5 ? [PAVERS, 0xa39887] : rnd() < 0.5 ? [CONCRETE, 0x9a968d] : [PAVERS, 0xa06c56], e0 = lat ? (sg > 0 ? a : s0) : (sg > 0 ? b : t0), e1 = lat ? (sg > 0 ? s1 : -a) : (sg > 0 ? t1 : -b);
      if (lat) lay(e0 - 0.2, e1 + (sg > 0 ? 0.35 : 0), off - gw / 2, off + gw / 2, ...pv, 0.08); else lay(off - gw / 2, off + gw / 2, e0 - 0.2, e1 + (sg > 0 ? 0.35 : 0), ...pv, 0.08);
    }
    const inDrive = (s: number, t: number) => q.front >= 0 && Math.abs((lat ? t : s) - off) < gw / 2 + 0.4 && (lat ? s * sg > a - 0.5 : t * sg > b - 0.5);
    // ---- beds along the walls, with shrubs, and bougainvillea spilling over ----
    const beds = flats ? 1 : 2 + Math.floor(rnd() * 2), order = [0, 1, 2, 3].sort(() => rnd() - 0.5);
    for (const k of order.slice(0, beds)) {
      const room = k === 0 ? -s0 - a : k === 1 ? s1 - a : k === 2 ? -t0 - b : t1 - b; if (room < 1.9) continue;
      const o = k % 2 ? -1 : 1, along = k < 2, len = along ? d : w, bw = 0.95, e = k === 0 ? s0 : k === 1 ? s1 : k === 2 ? t0 : t1, lo = 0.3, hi = len - 0.3, one = SHRUBS[Math.floor(rnd() * SHRUBS.length)], mixed = rnd() < 0.55;
      const e0 = Math.min(e + o * 0.12, e + o * bw), e1 = Math.max(e + o * 0.12, e + o * bw);
      if (yard[0] !== EARTH) { if (along) lay(e0, e1, t0 + lo, t0 + hi, SOIL, 0x4a3326, 0.075); else lay(s0 + lo, s0 + hi, e0, e1, SOIL, 0x4a3326, 0.075); }
      for (let u = lo + 0.4; u < hi - 0.3; u += 0.7 + rnd() * 0.7) {
        const s = along ? e + o * (0.45 + rnd() * 0.25) : s0 + u, t = along ? t0 + u : e + o * (0.45 + rnd() * 0.25); if (inDrive(s, t) || rnd() < 0.12) continue; const [x, z] = at(s, t);
        (rnd() < 0.6 ? bushes : lows).push([x, z, 0.65 + rnd() * 0.75, mixed ? (rnd() < 0.14 ? BLOOMS[Math.floor(rnd() * BLOOMS.length)] : SHRUBS[Math.floor(rnd() * SHRUBS.length)]) : one, rnd()]);
      }
    }
    if (!flats && rnd() < 0.4) { const s = rnd() < 0.5 ? s0 + 0.35 : s1 - 0.35, t = t0 + 0.6 + rnd() * (d - 1.2), hex = BLOOMS[Math.floor(rnd() * 3)]; if (!inDrive(s, t) && !inHouse(s, t)) for (let k = 0; k < 5; k++) { const [x, z] = at(s + (rnd() - 0.5) * 0.7, t + (k - 2) * 0.55); bushes.push([x, z, 1.5 + rnd() * 0.7, rnd() < 0.7 ? hex : 0x44702e, rnd()]); } }
    // ---- what the yard holds, each in a clear spot ----
    const used: [number, number, number][] = [];
    const spot = (r: number, street = false): [number, number] | null => {
      for (let k = 0; k < 14; k++) {
        const s = s0 + r + rnd() * (w - 2 * r), t = t0 + r + rnd() * (d - 2 * r); if (w < 2 * r || d < 2 * r) return null;
        if (Math.abs(s) < a + r * 0.8 && Math.abs(t) < b + r * 0.8 || inDrive(s, t) || used.some(([x, z, rr]) => Math.hypot(x - s, z - t) < r + rr)) continue;
        if (!street && q.front >= 0 && (lat ? s * sg > a : t * sg > b)) continue;
        used.push([s, t, r]); return at(s, t);
      }
      return null;
    };
    const Y = (x: number, z: number) => g.heightAt(x, z), y0 = (x: number, z: number) => Y(x, z) + 0.06;
    if (flats) {   // parking bays marked on the paving, along the longest open side
      const k = [-s0 - a, s1 - a, -t0 - b, t1 - b].reduce((m, r, i, l) => r > l[m] ? i : m, 0), room = [-s0 - a, s1 - a, -t0 - b, t1 - b][k];
      if (room > 4.6) { const along = k < 2, len = along ? d : w, o = k % 2 ? -1 : 1, e = k === 0 ? s0 : k === 1 ? s1 : k === 2 ? t0 : t1; for (let u = 1.2; u < len - 1; u += 2.6) { const e0 = Math.min(e + o * 0.5, e + o * 4.7), e1 = Math.max(e + o * 0.5, e + o * 4.7); if (along) lay(e0, e1, t0 + u, t0 + u + 0.16, PLASTER, 0xe4e0d6, 0.085); else lay(s0 + u, s0 + u + 0.16, e0, e1, PLASTER, 0xe4e0d6, 0.085); } }
      return;
    }
    let c: [number, number] | null;
    for (let k = 0; k < 3; k++) if (rnd() < 0.5 && (c = spot(1.9))) trees.push([c[0], c[1], 0.38 + rnd() * 0.32, 0, rnd()]);   // a mango, a jackfruit, a chikoo
    if (rnd() < 0.2 && (c = spot(1.2))) {   // the well: a round laterite kerb, a post and pulley
      const [x, z] = c, y = y0(x, z), n = 10; for (let i = 0; i < n; i++) { const A = i / n * 6.283; S.box(x + Math.cos(A) * 0.85, y - 0.2, z + Math.sin(A) * 0.85, -Math.sin(A), Math.cos(A), 0.6, 1, 0.24, C(0x9a5c46), LATERITE, C(0xc8c0b0), PLASTER); }
      G.quad([x - 0.7, y + 0.25, z - 0.7], [x + 0.7, y + 0.25, z - 0.7], [x + 0.7, y + 0.25, z + 0.7], [x - 0.7, y + 0.25, z + 0.7], C(0x10181a), PLASTER); S.box(x, y, z, ux, uz, 0.1, 2, 0.1, C(0x5a4030), PLASTER); S.box(x, y + 1.9, z, ux, uz, 1.9, 0.1, 0.1, C(0x5a4030), PLASTER);
    }
    if (rnd() < 0.34 && (c = spot(1.7))) {   // a shed or an outhouse against the wall, under tin or tiles
      const [x, z] = c, y = Y(x, z), l = 2.4 + rnd() * 1.1, t = 1.8 + rnd() * 0.5, tin = rnd() < 0.65; S.box(x, y - 0.3, z, ux, uz, l, 2.4, t, C([0xcfc4ae, 0x9a5c46, 0xb8b4aa][Math.floor(rnd() * 3)]), PLASTER);
      const P = (s: number, v: number, hh: number): V3 => [x + ux * s + vx * v, y + hh, z + uz * s + vz * v], rc = C(tin ? [0x8a9094, 0x4a6a80, 0x8a5a48][Math.floor(rnd() * 3)] : 0x8c4c38); S.quad(P(-l / 2 - 0.3, -t / 2 - 0.3, 2.5), P(l / 2 + 0.3, -t / 2 - 0.3, 2.5), P(l / 2 + 0.3, t / 2 + 0.3, 2.05), P(-l / 2 - 0.3, t / 2 + 0.3, 2.05), rc, TIN);
    }
    if (rnd() < 0.17 && (c = spot(2, true))) {   // a wooden pergola over a paved corner
      const [x, z] = c, y = y0(x, z), wd = C(0x7a5236); for (const i of [-1, 1]) for (const j of [-1, 1]) S.box(x + ux * i * 1.4 + vx * j * 1.2, y - 0.2, z + uz * i * 1.4 + vz * j * 1.2, ux, uz, 0.14, 2.6, 0.14, wd, PLASTER);
      for (const j of [-1, 1]) S.box(x + vx * j * 1.2, y + 2.35, z + vz * j * 1.2, ux, uz, 3.4, 0.16, 0.1, wd, PLASTER); for (let i = -5; i <= 5; i++) S.box(x + ux * i * 0.31, y + 2.5, z + uz * i * 0.31, vx, vz, 3, 0.1, 0.07, wd, PLASTER);
    }
    if (rnd() < 0.24 && (c = spot(1.5, true))) {   // a table and chairs, half of them under an umbrella
      const [x, z] = c, y = y0(x, z), wd = C(rnd() < 0.5 ? 0xe8e4da : 0x7a5236); S.box(x, y, z, ux, uz, 0.08, 0.7, 0.08, wd, PLASTER); S.box(x, y + 0.7, z, ux, uz, 1, 0.05, 1, wd, PLASTER);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + ux * i * 0.95 + vx * j * 0.95, Z = z + uz * i * 0.95 + vz * j * 0.95; S.box(X, y + 0.25, Z, ux, uz, 0.45, 0.2, 0.45, wd, PLASTER); }
      if (rnd() < 0.6) { const hex = C([0xe8c02c, 0x4f9fb8, 0xb03a2c, 0xece6d8][Math.floor(rnd() * 4)]); S.box(x, y + 0.7, z, ux, uz, 0.06, 1.7, 0.06, C(0xd0ccc0), PLASTER); for (let i = 0; i < 8; i++) { const A = i / 8 * 6.283, B = (i + 1) / 8 * 6.283; S.quad([x + Math.cos(A) * 1.35, y + 2.1, z + Math.sin(A) * 1.35], [x + Math.cos(B) * 1.35, y + 2.1, z + Math.sin(B) * 1.35], [x, y + 2.5, z], [x, y + 2.5, z], hex, PLASTER); } }
    }
    if (rnd() < 0.3 && (c = spot(1.6))) {   // the washing
      const [x, z] = c, y = y0(x, z); for (const i of [-1, 1]) S.box(x + ux * i * 1.5, y, z + uz * i * 1.5, ux, uz, 0.07, 1.8, 0.07, C(0x8a8a86), PLASTER); S.box(x, y + 1.72, z, ux, uz, 3, 0.02, 0.02, C(0xd8d8d4), PLASTER);
      for (let i = 0; i < 5; i++) if (rnd() < 0.85) S.box(x + ux * (i - 2) * 0.56, y + 1.05, z + uz * (i - 2) * 0.56, ux, uz, 0.45, 0.66, 0.03, C([0xd8402a, 0xf2c230, 0x2a5fb0, 0xf4f2ec, 0xe06a9a, 0x2f7a4a][Math.floor(rnd() * 6)]), PLASTER);
    }
    const pots = Math.floor(rnd() * 5); for (let k = 0; k < pots; k++) { const s = (rnd() < 0.5 ? -1 : 1) * (a + 0.45), t = (rnd() - 0.5) * 2 * b; if (s < s0 + 0.2 || s > s1 - 0.2 || inDrive(s, t)) continue; const [x, z] = at(s, t), y = y0(x, z); S.box(x, y, z, ux, uz, 0.34, 0.32, 0.34, C(0xa4573c), PLASTER); lows.push([x, z, 0.9, SHRUBS[Math.floor(rnd() * 8)], rnd()]); }
  }

  /** Every frame: build the nearest waiting square a little, and show the squares round the view. */
  near(x: number, z: number, r: number, budget = 2.5, air = false) {
    if (budget > 0) this.lazy.ensureOne(x, z, r + 60, budget);
    for (const c of this.group.children) { const [cx, cz] = c.userData.at as [number, number]; const q = Math.hypot(cx - x, cz - z); c.visible = q < r + 70; if (c.visible) { const sh = !air || q < 90; if (c.userData.sh !== sh) { c.userData.sh = sh; for (const m of c.children) if (m.name === 'shrub') m.castShadow = sh; } } }   // (from the air a shrub's own shadow, two hundred metres down, is not seen; they were the most of the shadow pass)
  }
}
void T;

/** No tree growing out of a landmark's own steps or roof: the trees standing in a box (min x, min z, max x, max z) are taken away. */
export function clearTrees(trees: THREE.Object3D, [x0, z0, x1, z1]: [number, number, number, number]) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0);
  trees.traverse(o => { const im = o as THREE.InstancedMesh; if (!im.isInstancedMesh) return; for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) { im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; } } });
}
