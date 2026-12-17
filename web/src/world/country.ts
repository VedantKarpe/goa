// The Goan countryside from OpenStreetMap (tools/country_tags.py; the user's photos, 17 Dec 2026): salt pans, fields up
// on the land (vegetable plots in raised rows of red earth, hill paddy), streams in the woods. Where each is, for the
// ground (terrain.ts), the crops (crops.ts) and the salt heaps and palms; and the plot grids, shared with the graphics
// card so the ground's pattern and the things standing on it always agree.
import * as THREE from 'three';
import { T, pts, inPoly, type Ground, type PanjimData } from './data';

type Flat = number[];


/** The plot grids, in the graphics card. Each 480 m block of land turns its grid its own way (about the block's
 *  corner); the angle comes from a plain fraction, not a sine, so the code here (saltCell) finds the same cells.
 *  saltPan: pans 14 x 9 m. uplandPlot: vegetable beds 11 x 7 m, rows along q.x; hill paddy terraces 26 x 13 m.
 *  Each returns (kind 0..1, shade 0..1, metres to the plot's edge). */
export const COUNTRY_GLSL = `
float ctH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 ctGrid(vec2 w, out vec2 blk) { blk = floor(w / 480.0); float pa = 0.3 + fract((blk.x * 7.0 + blk.y * 13.0) * 0.618034) * 1.2;
  return mat2(cos(pa), -sin(pa), sin(pa), cos(pa)) * (w - blk * 480.0); }
vec3 ctCell(vec2 q, vec2 cs, float seed) { vec2 cell = floor(q / cs), f = fract(q / cs), ed = min(f, 1.0 - f) * cs;
  return vec3(ctH(cell + seed), ctH(cell * 1.7 + 9.1 + seed), min(ed.x, ed.y)); }
vec3 saltPan(vec2 w, out vec2 q) { vec2 b; q = ctGrid(w, b); return ctCell(q, vec2(14.0, 9.0), 0.0); }
vec3 uplandPlot(vec2 w, float paddy, out vec2 q) { vec2 b; q = ctGrid(w + 113.0, b); return ctCell(q, paddy > 0.5 ? vec2(26.0, 13.0) : vec2(11.0, 7.0), 3.3); }
`;

interface Poly { f: [number, number][]; x0: number; z0: number; x1: number; z1: number; kind: number }
interface Index { salt: Map<number, Poly[]>; farm: Map<number, Poly[]>; brook: Map<number, [number, number, number, number][]>; any: boolean }
const C = 100;   // index squares, metres
const cache = new WeakMap<PanjimData, Index>();

function index(d: PanjimData): Index {
  let ix = cache.get(d); if (ix) return ix;
  const cd = d;
  const polys = (list: [Flat, number][]) => {
    const m = new Map<number, Poly[]>();
    for (const [f, kind] of list) {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i] * T); x1 = Math.max(x1, f[i] * T); z0 = Math.min(z0, f[i + 1] * T); z1 = Math.max(z1, f[i + 1] * T); }
      const p: Poly = { f: pts(f), x0, z0, x1, z1, kind };
      for (let x = Math.floor(x0 / C); x <= Math.floor(x1 / C); x++) for (let z = Math.floor(z0 / C); z <= Math.floor(z1 / C); z++) { const k = (x + 1024) * 4096 + z + 1024; let a = m.get(k); if (!a) m.set(k, a = []); a.push(p); }
    }
    return m;
  };
  const brook = new Map<number, [number, number, number, number][]>(), R = 30;
  for (const f of cd.brook ?? []) for (let i = 2; i + 1 < f.length; i += 2) {
    const s: [number, number, number, number] = [f[i - 2] * T, f[i - 1] * T, f[i] * T, f[i + 1] * T];
    for (let x = Math.floor((Math.min(s[0], s[2]) - R) / C); x <= Math.floor((Math.max(s[0], s[2]) + R) / C); x++)
      for (let z = Math.floor((Math.min(s[1], s[3]) - R) / C); z <= Math.floor((Math.max(s[1], s[3]) + R) / C); z++) { const k = (x + 1024) * 4096 + z + 1024; let a = brook.get(k); if (!a) brook.set(k, a = []); a.push(s); }
  }
  ix = { salt: polys((cd.salt ?? []).map(f => [f, 1])), farm: polys(cd.farm ?? []), brook, any: !!(cd.salt?.length || cd.farm?.length || cd.brook?.length) };
  cache.set(d, ix); return ix;
}

function inside(m: Map<number, Poly[]>, X: number, Z: number): number {
  for (const p of m.get((Math.floor(X / C) + 1024) * 4096 + Math.floor(Z / C) + 1024) ?? [])
    if (X >= p.x0 && X <= p.x1 && Z >= p.z0 && Z <= p.z1 && inPoly(p.f, X / T, Z / T)) return p.kind;
  return 0;
}

/** Does this map have any of the countryside? (else the ground skips the lookups) */
export function hasCountry(d: PanjimData) { return index(d).any; }
/** Is (X, Z) (this map's metres) in a salt pan? */
export function saltAt(d: PanjimData, X: number, Z: number) { return inside(index(d).salt, X, Z) > 0; }
/** The upland field at (X, Z): 0 none, 1 vegetable plots, 2 hill paddy. */
export function farmAt(d: PanjimData, X: number, Z: number) { return inside(index(d).farm, X, Z); }
/** How near a stream in the woods: 1 within 12 m of its line, 0 past 30 m. */
export function brookAt(d: PanjimData, X: number, Z: number) {
  let best = 1e9;
  for (const [ax, az, bx, bz] of index(d).brook.get((Math.floor(X / C) + 1024) * 4096 + Math.floor(Z / C) + 1024) ?? []) {
    const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((X - ax) * vx + (Z - az) * vz) / L2));
    best = Math.min(best, Math.hypot(ax + vx * t - X, az + vz * t - Z));
  }
  return best >= 30 ? 0 : best <= 12 ? 1 : 1 - (best - 12) / 18;
}

/** The salt pans' grid cell at a world point, as saltPan in COUNTRY_GLSL works it out (to the float's precision). */
function saltCell(wx: number, wz: number): { q: [number, number]; pa: number; bx: number; bz: number } {
  const bx = Math.floor(wx / 480), bz = Math.floor(wz / 480), fr = (bx * 7 + bz * 13) * 0.618034, pa = 0.3 + (fr - Math.floor(fr)) * 1.2;
  const lx = wx - bx * 480, lz = wz - bz * 480, c = Math.cos(pa), s = Math.sin(pa);
  return { q: [c * lx + s * lz, -s * lx + c * lz], pa, bx, bz };   // (GLSL's mat2 is by columns: q = (c x + s z, -s x + c z))
}
function h01(a: number, b: number, salt: number) { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

/** The heaps of white salt raked up at the corners of the pans, and the coconut palms along the pans' edges (as at
 *  Agarvado and Ribandar). Positions in this map's metres; `world` is where the map's corner lies in all of Goa. */
export function saltScenery(d: PanjimData, g: Ground, world: [number, number] = [0, 0]): { heaps: [number, number, number][]; palms: [number, number][] } {
  const cd = d, heaps: [number, number, number][] = [], palms: [number, number][] = [];
  const [ox, oz] = world;
  for (const f of cd.salt ?? []) {
    const tp = pts(f), p = tp.map(([x, y]) => [x * T, y * T] as [number, number]);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    // heaps: on the bund corners of a pan here and there
    const seen = new Set<string>();
    for (let z = z0; z <= z1; z += 3) for (let x = x0; x <= x1; x += 3) {
      if (!inPoly(tp, x / T, z / T) || g.isWet(x, z)) continue;
      const { q, pa } = saltCell(x + ox, z + oz), ci = Math.floor(q[0] / 14), cj = Math.floor(q[1] / 9), key = `${ci},${cj}`;
      if (seen.has(key)) continue; seen.add(key);
      if (h01(ci, cj, 7) > 0.12) continue;   // (one pan in eight or so: most are still brine)
      // the heap stands on the bund at the pan's corner, where the salt is raked up to dry; back in world metres
      const qx = ci * 14 + (h01(ci, cj, 8) < 0.5 ? 0 : 7), qz = cj * 9, c = Math.cos(pa), s = Math.sin(pa);
      const bx = Math.floor((x + ox) / 480), bz = Math.floor((z + oz) / 480), hx = c * qx - s * qz + bx * 480 - ox, hz = s * qx + c * qz + bz * 480 - oz;
      if (inPoly(tp, hx / T, hz / T)) heaps.push([hx, hz, 0.7 + h01(ci, cj, 9) * 0.6]);
    }
    // palms: a ragged line just outside the edge, every 7 to 12 m, a few gaps
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let s = 0; s < L; s += 7 + h01(Math.round(ax + s), Math.round(az), 3) * 5) {
        const r = h01(Math.round(ax + s + ox), Math.round(az + oz), 4); if (r < 0.25) continue;
        const out = 3 + r * 3;
        for (const sd of [1, -1]) {   // (the ring may run either way round: stand on the side outside the pan)
          const x = ax + (bx - ax) * s / L + nx * out * sd, z = az + (bz - az) * s / L + nz * out * sd;
          if (!inPoly(tp, x / T, z / T)) { if (!g.isWet(x, z)) palms.push([x, z]); break; }
        }
      }
    }
  }
  const mine = (x: number, z: number) => x >= 0 && z >= 0 && x < d.W * T && z < d.H * T;   // (a block of a neighbouring piece: only its own)
  return { heaps: heaps.filter(([x, z]) => mine(x, z)), palms: palms.filter(([x, z]) => mine(x, z)) };
}

/** A heap of raked salt: a low white cone, a little grey at the foot. About 2 m across and 0.8 m high. */
export function saltHeapGeo(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1.1, 0.8, 9, 2).translate(0, 0.36, 0), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const y = geo.attributes.position.getY(i), k = 0.84 + 0.16 * Math.min(1, y / 0.5); col[i * 3] = 0.97 * k; col[i * 3 + 1] = 0.97 * k; col[i * 3 + 2] = 0.95 * k; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.deleteAttribute('uv');
  return geo;
}

/** The ground's shader, after the khazans and mangroves (terrain.ts): salt pans, upland fields, red banks by the
 *  streams in the woods. Patterns fade to their mean where a plot would be under ~3 pixels (no shimmer from the plane). */
export const COUNTRY_FRAG = `
      if (vCt.x > 0.02) {   // salt pans (Batim, Agarvado): shallow grey-brown pans in a grid, low mud bunds, white salt
        vec2 q; vec3 sp = saltPan(vGW.xz, q);
        float pm = max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y))));   // metres per pixel
        vec3 vdS = normalize(cameraPosition - vGW); float frS = pow(1.0 - clamp(vdS.y, 0.0, 1.0), 3.0);
        float k = sp.x;
        vec3 brine = mix(vec3(0.21, 0.18, 0.13), vec3(0.15, 0.19, 0.17), sp.y);                                   // each pan's water its own: muddy brown to grey-green
        brine *= 0.85 + 0.3 * gfbm(vGW.xz * 0.08 + sp.y * 5.0);                                                  // silt and shallows across it
        vec3 pan = k < 0.72 ? brine : k < 0.93 ? vec3(0.34, 0.30, 0.24) : vec3(0.78, 0.77, 0.73);   // mostly shallow brine over dark mud; some drying brown; the odd raked white (17 Dec: the user, 'too grey')
                if (k < 0.72) pan = mix(pan, vec3(0.55, 0.62, 0.66), 0.06 + 0.3 * frS);                                  // a little sky in the shallow brine
        else if (k < 0.93) pan = mix(pan, vec3(0.80, 0.79, 0.75), smoothstep(0.55, 0.8, gfbm(vGW.xz * 0.45 + sp.y * 9.0)) * 0.35);   // a thin crust coming in patches
        vec2 cpx = fwidth(q / vec2(14.0, 9.0)); pan = mix(pan, vec3(0.26, 0.25, 0.21), smoothstep(0.22, 0.55, max(cpx.x, cpx.y)));   // from the air: dark wet pans
        float bund = (1.0 - smoothstep(0.45, 0.45 + max(0.5, pm), sp.z)) * (1.0 - smoothstep(1.5, 4.0, pm));
        pan = mix(pan, vec3(0.27, 0.21, 0.16) * (0.9 + 0.2 * fine), bund * 0.85);   // low bunds of dark wet mud
        col = mix(col, pan, smoothstep(0.02, 0.5, vCt.x) * (1.0 - steep));
      }
      float upl = max(vCt.y, vCt.z);
      if (upl > 0.02) {   // fields up on the land: red laterite earth, never the khazans' grey mud
        float paddy = step(vCt.y, vCt.z);
        vec2 q; vec3 up = uplandPlot(vGW.xz, paddy, q);
        float pm = max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y))));
        float near = 1.0 - smoothstep(0.06, 0.2, pm), k = up.x;
        vec3 plot, mean, edge; vec2 cs;
        if (paddy > 0.5) {   // hill paddy: golden or green terraces between red-brown bunds
          cs = vec2(26.0, 13.0);
          plot = k < 0.45 ? vec3(0.64, 0.53, 0.20) : k < 0.8 ? vec3(0.27, 0.46, 0.09) : vec3(0.47, 0.39, 0.21);   // ripe, growing, stubble
          plot *= (0.9 + 0.2 * up.y) * (1.0 + 0.08 * sin(q.y * 8.976) * near);
          mean = mix(vec3(0.46, 0.45, 0.17), vec3(0.36, 0.44, 0.14), gfbm(vGW.xz * 0.006 + 5.0));
          edge = vec3(0.50, 0.27, 0.16);
        } else {             // vegetable plots: raised rows of red earth with small plants on them, a few dug and bare
          cs = vec2(11.0, 7.0);
          float ridge = smoothstep(-0.3, 0.7, sin(q.y * 6.98));                                   // rows 0.9 m apart, along q.x
          vec3 soil = vec3(0.55, 0.27, 0.15) * mix(1.0, 0.72 + 0.38 * ridge, near);
          float cover = k < 0.25 ? 0.0 : k < 0.6 ? 0.3 : 0.55;
          vec3 leaf = mix(vec3(0.22, 0.42, 0.10), vec3(0.32, 0.48, 0.14), up.y);
          plot = mix(soil, leaf, cover * mix(1.0, ridge * smoothstep(0.4, 0.7, gn(vec2(q.x * 1.6, q.y * 0.4))), near));
          mean = mix(vec3(0.50, 0.29, 0.16), vec3(0.30, 0.42, 0.13), 0.3);
          edge = vec3(0.30, 0.40, 0.15);   // grass along the plots' edges
        }
        vec2 cpx = fwidth(q / cs); plot = mix(plot, mean, smoothstep(0.22, 0.55, max(cpx.x, cpx.y)));
        float bund = (1.0 - smoothstep(0.4, 0.4 + max(0.6, pm), up.z)) * (1.0 - smoothstep(1.5, 4.0, pm));
        plot = mix(plot, edge * (0.88 + 0.24 * fine), bund * 0.85);
        col = mix(col, plot, smoothstep(0.02, 0.5, upl) * (1.0 - steep * 0.7));
      }
      if (vCt.w > 0.02) {   // a stream in the woods: banks of red laterite earth down to the water
        float bank = vCt.w * smoothstep(0.03, 0.3, vWp + (gn(vGW.xz * 0.3) - 0.5) * 0.12);
        col = mix(col, vec3(0.52, 0.26, 0.15) * (0.8 + 0.3 * mid + 0.15 * fine), bank * 0.9);
      }`;

/** The painted water, on a stream in the woods: shallow and clear over a brown-gold bed of sand and pebbles, green-teal
 *  in the deeper pools (the user's photos of forest streams, 17 Dec 2026). */
export const BROOK_FRAG = `if (vCt.w > 0.02) {
            float pool = smoothstep(0.56, 0.8, vWp) * smoothstep(0.3, 0.5, gn(vGW.xz * 0.03 + 5.0));
            vec3 bed = vec3(0.47, 0.37, 0.19) * (0.85 + 0.2 * gn(vGW.xz * 1.3)) * (0.95 + 0.1 * step(0.55, rip));   // pebbles, ripples
            vec3 bw = mix(bed, vec3(0.07, 0.29, 0.24), pool);
            bw = mix(bw, vec3(0.70, 0.76, 0.74), 0.06 + fres * 0.4);   // (a film of water over the bed, the sky in it)
            wcol = mix(wcol, bw, vCt.w * smoothstep(0.5, 0.6, vWp));
          }`;

/** The pans' mud bunds as real ridges (17 Dec 2026: the user, 'salt pans are looking 2D'): along every edge of every
 *  pan the ground's pattern draws, a low bank of wet mud about 0.4 m high, 1.6 m across at the foot and 0.7 m on top,
 *  following the ground. One mesh to a 240 m square of all Goa (shown and hidden with the trees). Positions in this
 *  map's metres; `world` is where the map's corner lies in all of Goa; `ok` keeps them off houses and roads. */
export function saltBunds(d: PanjimData, g: Ground, world: [number, number], ok: (x: number, z: number) => boolean): THREE.Mesh[] {
  const [ox, oz] = world, C = 240, HI = 0.4, TOP = 0.35, FOOT = 0.8;
  const squares = new Map<number, { p: number[]; c: number[] }>(), done = new Set<string>();
  const mine = (x: number, z: number) => x >= 0 && z >= 0 && x < d.W * T && z < d.H * T;
  const toWorld = (bx: number, bz: number, pa: number, qx: number, qz: number): [number, number] => {
    const c = Math.cos(pa), s = Math.sin(pa); return [c * qx - s * qz + bx * 480 - ox, s * qx + c * qz + bz * 480 - oz];
  };
  const wall = (a: [number, number], b: [number, number]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, n = Math.max(1, Math.round(L / 7));   // (pans lie flat: two pieces to a 14 m edge, one to a 9 m)
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, k = (Math.floor((mx + ox) / C) + 2048) * 4096 + Math.floor((mz + oz) / C) + 2048;
    let sq = squares.get(k); if (!sq) squares.set(k, sq = { p: [], c: [] });
    const tone = 0.85 + h01(Math.round(mx), Math.round(mz), 11) * 0.3;
    // the cross-section: foot, top, top, foot (four strips along the edge: two slopes and the top)
    const off = [-FOOT, -TOP, TOP, FOOT], up = [0, HI, HI, 0], sh = [0.62, 1.0, 1.0, 0.62];   // (darker and wetter at the foot)
    const P = (t: number, j: number): [number, number, number] => { const x = a[0] + (b[0] - a[0]) * t + nx * off[j], z = a[1] + (b[1] - a[1]) * t + nz * off[j]; return [x, g.heightAt(x, z) + up[j] - 0.05, z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const p00 = P(i / n, j), p10 = P((i + 1) / n, j), p01 = P(i / n, j + 1), p11 = P((i + 1) / n, j + 1);
      for (const v of [p00, p01, p10, p10, p01, p11]) { sq.p.push(...v); }
      const r = 0.215 * tone, gg = 0.165 * tone, bb = 0.12 * tone, s0 = sh[j], s1 = sh[j + 1];
      for (const s of [s0, s1, s0, s0, s1, s1]) sq.c.push(r * s, gg * s, bb * s);
    }
  };
  for (const f of d.salt ?? []) {
    const tp = pts(f); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, y] of tp) { x0 = Math.min(x0, x * T); x1 = Math.max(x1, x * T); z0 = Math.min(z0, y * T); z1 = Math.max(z1, y * T); }
    for (let z = z0; z <= z1; z += 3) for (let x = x0; x <= x1; x += 3) {
      if (!mine(x, z) || !inPoly(tp, x / T, z / T) || g.isWet(x, z)) continue;
      const { q, pa, bx, bz } = saltCell(x + ox, z + oz), ci = Math.floor(q[0] / 14), cj = Math.floor(q[1] / 9);
      if (done.has(`${bx},${bz},${ci},${cj}`)) continue; done.add(`${bx},${bz},${ci},${cj}`);
      const cn = [toWorld(bx, bz, pa, ci * 14, cj * 9), toWorld(bx, bz, pa, ci * 14 + 14, cj * 9), toWorld(bx, bz, pa, ci * 14 + 14, cj * 9 + 9), toWorld(bx, bz, pa, ci * 14, cj * 9 + 9)];
      const keys = [`${bx},${bz},h${ci},${cj}`, `${bx},${bz},v${ci + 1},${cj}`, `${bx},${bz},h${ci},${cj + 1}`, `${bx},${bz},v${ci},${cj}`];
      for (let e = 0; e < 4; e++) {   // each edge once (shared by the pans either side); only where both ends are in the salt pan
        if (done.has(keys[e])) continue; done.add(keys[e]);
        const a = cn[e], b = cn[(e + 1) % 4];
        if (!inPoly(tp, a[0] / T, a[1] / T) || !inPoly(tp, b[0] / T, b[1] / T) || !ok(a[0], a[1]) || !ok(b[0], b[1]) || g.isWet(a[0], a[1]) || g.isWet(b[0], b[1])) continue;
        wall(a, b);
      }
    }
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), out: THREE.Mesh[] = [];
  for (const [k, sq] of squares) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sq.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(sq.c, 3));
    geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat); m.name = 'salt bunds';
    m.userData.cell = [(Math.floor(k / 4096) - 2048 + 0.5) * C - ox, ((k % 4096) - 2048 + 0.5) * C - oz];
    m.visible = false; m.receiveShadow = true; m.castShadow = false; out.push(m);
  }
  return out;
}
