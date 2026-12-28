// Streets and footpaths: ribbons laid on the ground (bridges held level above the water), each kind merged into one
// mesh. Also the lookup used to keep the streets walkable and to stand people and vehicles on bridges.
import { NEW_LOOK, CLEAR } from './look';
import * as THREE from 'three';
import { Ground, T, pts, bridgeProfiles, type PanjimData } from './data';

/** Each of Atal Setu's two carriageways: two lanes, 8.5 m kerb to kerb (a 3 m median between them). */
const ATAL_LANE = 8.5;
import { wear } from './wear';
import { LazyChunks } from './lazy';
import { slicer } from './slice';
import { Corners } from './roadCorners';

const ROAD_K = 1.0;                 // streets are drawn at their mapped width (the houses are cut back to it)
/** A path that an area lays itself (the cobbles at Tambdi Surla): on the maps and in the routes, not drawn here. */
export const LAID = 1024;
export interface Seg { ax: number; az: number; bx: number; bz: number; half: number; deck: number | null; deckAt?: (X: number, Z: number) => number; wallAt?: (X: number, Z: number) => boolean }   // (wallAt: walls on it you can't walk through)
type Deck = number | null | ((s: number) => number);

/** Points every `step` metres along a line of world points. */
function resample(line: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}

/** A ribbon `width` metres wide along `line`, `lift` above the ground (or at `deck` height on a bridge). It lies on the
 *  ground: two points a row and a row every 6 m where that is flat, and more across and along only where the ground under it
 *  bends (Dec 2026: with two points a row everywhere, the pavement and the grass came up through the road on a steep bend, a
 *  metre at the worst). So road, pavement, paint and ground all follow one height, and what stands on them does too.
 *  `U`: metres along at each point; `V`: where across, -1..1. */
const BEND = 0.04;
function ribbon(line: [number, number][], width: number, g: Ground, lift: number, deck: Deck, P: number[], I: number[], s0 = 0, U?: number[], V?: number[]) {
  type Row = { ax: number; az: number; bx: number; bz: number; s: number; y: number[] };   // its two edges, metres along, and the heights across
  const pl = resample(line, 6), h = width / 2, parts = width < 1 ? 1 : width < 5 ? 4 : 8;
  let acc = s0, last: Row | null = null, base = 0;
  const at = (r: Row, u: number) => g.groundAt(r.ax + (r.bx - r.ax) * u, r.az + (r.bz - r.az) * u);
  const row = (ax: number, az: number, bx: number, bz: number, s: number): Row => {
    const r: Row = { ax, az, bx, bz, s, y: [] }, dk = typeof deck === 'function' ? deck(s) : deck;
    // a bridge's deck never dips under the ground beside it: where a ramp's profile ran into a rising bank the road went into the ground at the bridge's end
    if (dk !== null) { r.y = [Math.max(dk, at(r, 0) + lift), Math.max(dk, at(r, 1) + lift)]; return r; }
    const y = Array.from({ length: parts + 1 }, (_, k) => at(r, k / parts) + lift);
    let m = 1; for (; m < parts; m *= 2) { const q = parts / m; if (y.every((v, k) => { const a = Math.min(m - 1, Math.floor(k / q)) * q; return Math.abs(v - y[a] - (y[a + q] - y[a]) * (k - a) / q) <= BEND; })) break; }
    r.y = y.filter((_, k) => k % (parts / m) === 0); return r;
  };
  const put = (r: Row) => {
    const n = r.y.length - 1, b = P.length / 3;
    r.y.forEach((y, k) => { const u = k / n; P.push(r.ax + (r.bx - r.ax) * u, y, r.az + (r.bz - r.az) * u); U?.push(r.s); V?.push(u * 2 - 1); });
    if (last) { const m = last.y.length - 1; for (let a = 0, c = 0; a < m || c < n;) if (a < m && (c >= n || (a + 1) * n <= (c + 1) * m)) { I.push(base + a, b + c, base + a + 1); a++; } else { I.push(base + a, b + c, b + c + 1); c++; } }
    last = r; base = b;
  };
  /** Rows between p and q where the ground bends along the ribbon (or twists: its two triangles share the slanting side). */
  const between = (p: Row, q: Row, depth: number) => {
    if (depth <= 0) return;
    const mid = row((p.ax + q.ax) / 2, (p.az + q.az) / 2, (p.bx + q.bx) / 2, (p.bz + q.bz) / 2, (p.s + q.s) / 2), n = parts === 1 ? 1 : Math.max(2, p.y.length - 1, q.y.length - 1);
    const h1 = (r: Row, u: number) => { const k = u * (r.y.length - 1), a = Math.min(r.y.length - 2, Math.floor(k)); return r.y[a] + (r.y[a + 1] - r.y[a]) * (k - a); };
    let off = 0; for (let k = 0; k <= n; k++) { const u = k / n; off = Math.max(off, Math.abs(at(mid, u) + lift - (h1(p, u) + h1(q, u)) / 2)); if (k < n) off = Math.max(off, Math.abs(at(mid, u + 0.5 / n) + lift - (h1(p, u + 1 / n) + h1(q, u)) / 2)); }
    if (off <= BEND) return;
    between(p, mid, depth - 1); put(mid); between(mid, q, depth - 1);
  };
  for (let i = 0; i < pl.length; i++) {
    if (i) acc += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]);
    const a = pl[Math.max(0, i - 1)], b = pl[Math.min(pl.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / L * h, nz = (b[0] - a[0]) / L * h, [x, z] = pl[i], r = row(x - nx, z - nz, x + nx, z + nz, acc);
    if (last && deck === null) between(last, r, 2);
    put(r);
  }
}

/** The painted kerb along the main roads: black and white stripes a metre long (drawn by the shader along the strip). */
let kerbMat: THREE.MeshLambertMaterial | null = null;
function kerbMesh(P: number[], I: number[], U: number[], Tn: number[]): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('along', new THREE.Float32BufferAttribute(U, 1)); geo.setAttribute('tone', new THREE.Float32BufferAttribute(Tn, 1)); geo.setIndex(I); geo.computeVertexNormals();
  if (kerbMat) { const m = new THREE.Mesh(geo, kerbMat); m.receiveShadow = true; m.renderOrder = 4; return m; }
  const mat = kerbMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float along; attribute float tone; varying float vAlong; varying float vTone;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = along; vTone = tone;');
    sh.fragmentShader = 'varying float vAlong; varying float vTone;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat fw = max(fwidth(vAlong), 1e-3), x0 = vAlong - fw * 0.5, x1 = vAlong + fw * 0.5;\n#define KSQ(x) (floor((x) * 0.5) + max(0.0, fract((x) * 0.5) * 2.0 - 1.0))\nfloat lit = clamp((KSQ(x1) - KSQ(x0)) / fw, 0.0, 1.0);\ndiffuseColor.rgb *= mix(mix(vec3(0.09, 0.09, 0.1), vec3(0.78, 0.16, 0.12), min(vTone, 1.0)), vec3(0.96, 0.95, 0.92), lit);\nif (vTone > 1.5) diffuseColor.rgb = vec3(0.56, 0.55, 0.52);   // the stripes averaged over each pixel: far off they blend to grey instead of crawling');
  };
  mat.customProgramCacheKey = () => 'kerb';
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 4; return m;
}

/** Country tracks and earth paths (the user's photos, 17 Dec 2026): packed red-orange laterite, a track with two
 *  wheel ruts and a strip of grass down its middle, both with grassy verges fading into the ground. `side` runs -1..1
 *  across the ribbon; kind 0 a track, 1 a path. */
let trackMat: THREE.MeshLambertMaterial | null = null;
function trackMesh(P: number[], I: number[], S: number[]): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('side', new THREE.Float32BufferAttribute(S, 2)); geo.setIndex(I); geo.computeVertexNormals();
  const mat = trackMat ??= (() => {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute vec2 side; varying vec2 vSide; varying vec3 vTw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = side; vTw = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = `varying vec2 vSide; varying vec3 vTw;
float tH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tH(i), tH(i + vec2(1, 0)), f.x), mix(tH(i + vec2(0, 1)), tH(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float a = abs(vSide.x), n = tN(vTw.xz * 0.7), n2 = tN(vTw.xz * 2.3 + 7.0), wob = (n - 0.5) * 0.16;
        vec3 earth = mix(vec3(0.66, 0.34, 0.18), vec3(0.58, 0.29, 0.16), tN(vTw.xz * 0.12)) * (0.88 + 0.16 * n2);   // packed red-orange laterite
        vec3 grass = mix(vec3(0.28, 0.40, 0.13), vec3(0.40, 0.44, 0.17), n) * (0.85 + 0.25 * n2);
        float g;
        if (vSide.y < 0.5) {   // a track: verges, two ruts, the grass strip down the middle
          float rut = smoothstep(0.62, 0.5, abs(a - 0.42 + wob));   // (each rut about 1.1 m wide, 1.8 m apart)
          earth *= 1.0 - 0.12 * smoothstep(0.2, 0.0, abs(a - 0.42));   // worn darker down the wheel lines
          g = 1.0 - rut; g = max(g, smoothstep(0.12, 0.05, a + wob * 0.5) * 0.9);
        } else g = smoothstep(0.55, 0.85, a + wob);   // a path: one trodden line, grass at its edges
        diffuseColor.rgb = mix(earth, grass, clamp(g, 0.0, 1.0));
        diffuseColor.a = 1.0 - smoothstep(0.78, 1.0, a + wob * 0.6);   // the verges melt into the ground`);
    };
    m.customProgramCacheKey = () => 'country-track';
    return m;
  })();
  const me = new THREE.Mesh(geo, mat); me.receiveShadow = true; me.renderOrder = 1; return me;
}

/** The road materials, one of each (shared by every square of road, here and in the neighbouring pieces). */
const mats = new Map<string, THREE.MeshLambertMaterial>();
function meshOf(P: number[], I: number[], color: number, offset: number, look?: Parameters<typeof wear>[1], solid = false): THREE.Mesh {
  // the layers are drawn in a fixed order, pavement, then path, asphalt, markings, each over the one before, and do not
  // fight each other for depth: so one street's pavement can never show through another street's road surface
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const key = `${color}|${offset}|${look ?? ''}|${solid}`;
  let mat = mats.get(key);
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset * 2 });
    mat.depthWrite = solid || offset >= 3; if (look) wear(mat, look); mats.set(key, mat);
  }
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = offset; return m;
}

/** The line `d` metres to the left of `line` (negative: to the right), following its bends. */
function offsetLine(line: [number, number][], d: number): [number, number][] {
  const pl = resample(line, 4);
  return pl.map((q, i) => {
    const a = pl[Math.max(0, i - 1)], b = pl[Math.min(pl.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - (b[1] - a[1]) / L * d, q[1] + (b[0] - a[0]) / L * d] as [number, number];
  });
}

/** The roads built in one go (the piece's own, under the loading screen). */
export function buildRoads(d: PanjimData, g: Ground): { group: THREE.Group; segs: Seg[] } { const it = roadSteps(d, g); let r = it.next(); while (!r.done) r = it.next(); return r.value; }

/** The same, in small steps (it pauses at each `yield`): a neighbouring piece is built a few milliseconds a frame. */
/** What every part of one map's roads needs, worked out once a map: the grid of road lines, the paired halves of the
 *  divided roads, the bridges' profiles. */
interface Prep { grid: Map<number, [number, number, number, number, number, number][]>; pair: Map<number, { D: number; side: number }>; profiles: ReturnType<typeof bridgeProfiles>; plazas: Plaza[]; cap: Map<number, number>; corners: Corners | null }
/** A street's drawn width, and what stands beside it: `pr` a real dual carriageway's other half, `one` the other half of one ordinary road. */
function drawnWidth(d: PanjimData, ri: number, pair: Prep['pair'], cap: Prep['cap']) {
  const [, w, flags] = d.r[ri], pq = pair.get(ri), bridge = (flags & 1) !== 0, one = !!pq && pq.D < 13, pr = one ? undefined : pq;
  return Math.min(cap.get(ri) ?? Infinity, (flags & 8) ? ATAL_LANE : bridge ? w * 1.15 : one ? Math.max(5, pq!.D * 1.02) : pr ? Math.max(6.5, Math.min(w * ROAD_K, pr.D - MEDIAN)) : w * ROAD_K);
}
const MEDIAN = 1.8;
/** Is this spot on a rounded corner's ground? (the clear look; false before the map's roads are laid) */
export const onCorner = (d: PanjimData, x: number, z: number, pad?: number) => preps.get(d)?.corners?.at(x, z, pad) ?? false;

/** A square or promenade (tools/plaza_tags.py: a closed highway=pedestrian area in OpenStreetMap), in metres. */
interface Plaza { q: [number, number][]; x0: number; z0: number; x1: number; z1: number }
function plazasOf(d: PanjimData): Plaza[] {
  return (d.plaza ?? []).map(f => {
    const q = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { q, x0, z0, x1, z1 };
  }).filter(p => p.q.length >= 3);
}
function inPlaza(p: Plaza, x: number, z: number): boolean {
  if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) return false;
  let c = false; const q = p.q;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
  return c;
}
/** How far (x, z) is from the plaza's edge (only looked at within `r` of its box: past that, Infinity). */
function plazaEdge(p: Plaza, x: number, z: number, r: number): number {
  if (x < p.x0 - r || x > p.x1 + r || z < p.z0 - r || z > p.z1 + r) return Infinity;
  let best = Infinity; const q = p.q;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const ax = q[j][0], az = q[j][1], vx = q[i][0] - ax, vz = q[i][1] - az, L2 = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
    best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
  }
  return best;
}
/** Each street layout's squares, for the street index that is made from it (StreetIndex.fill). */
const plazaSegs = new WeakMap<Seg[], Plaza[]>();
const KERB_GAP = 0.3;   // between a carriageway's edge and the paving of the square beside it: the kerb stone
const preps = new WeakMap<PanjimData, Prep>();
function* prepSteps(d: PanjimData, g: Ground): Generator<void, Prep> {
  const due = slicer(2), profiles = bridgeProfiles(d, g); yield;
  // squares and promenades: no road is drawn over one. A road running beside a square is as wide as the ground between
  // its middle line and the square's edge (Panjim's Church Square: its two one-way carriageways either side of the
  // promenade), and two halves of a road with a square between them are two roads, not one wide one.
  const plazas = plazasOf(d), cap = new Map<number, number>();
  if (plazas.length) for (let ri = 0; ri < d.r.length; ri++) {
    if (due()) yield;
    const [f, w, fl] = d.r[ri]; if (fl & 9) continue;   // (bridges and Atal Setu keep theirs)
    const h = w * ROAD_K / 2, q = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]); if (q.length < 2) continue;
    // only the squares this road comes near (every road against every square was a second and a half of work, on the way into Panjim)
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const by = plazas.filter(p => x1 >= p.x0 - h && x0 <= p.x1 + h && z1 >= p.z0 - h && z0 <= p.z1 + h); if (!by.length) continue;
    const S = resample(q, 3), near: number[] = [];
    for (const [x, z] of S) { let e = Infinity; for (const p of by) if (!inPlaza(p, x, z)) e = Math.min(e, plazaEdge(p, x, z, h)); if (e < h) near.push(e); }
    if (near.length >= Math.max(3, S.length * 0.3)) { near.sort((a, b) => a - b); cap.set(ri, Math.max(3, 2 * (near[Math.floor(near.length * 0.1)] - KERB_GAP))); }
  }
  const across = (x: number, z: number, nx: number, nz: number) => plazas.some(p => inPlaza(p, (x + nx) / 2, (z + nz) / 2));
  // where roads lie on top of each other (dual carriageways, slip roads, service roads at a big junction), only the
  // road actually underneath keeps its markings: otherwise every road's dashes are painted across the others
  const C = 25, grid = new Map<number, [number, number, number, number, number, number][]>();
  for (let ri = 0; ri < d.r.length; ri++) {   // (a step every 60 roads: Panjim's block was one 150 ms step, flying in)
    if (ri % 8 === 7 && due()) yield;
    const [f, w] = d.r[ri], q = pts(f).map(([x, y]) => [x * T, y * T]);
    for (let i = 1; i < q.length; i++) {
      const sg: [number, number, number, number, number, number] = [q[i - 1][0], q[i - 1][1], q[i][0], q[i][1], Math.min(w * ROAD_K, cap.get(ri) ?? Infinity) / 2, ri];
      for (let x = Math.floor((Math.min(sg[0], sg[2]) - 12) / C); x <= Math.floor((Math.max(sg[0], sg[2]) + 12) / C); x++)
        for (let z = Math.floor((Math.min(sg[1], sg[3]) - 12) / C); z <= Math.floor((Math.max(sg[1], sg[3]) + 12) / C); z++) { const k = x * 65536 + z; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(sg); }
    }
  }
  // divided roads: OpenStreetMap draws each direction of a main road as its own one-way line. Pair each with the one
  // running the other way beside it (within 35 m) and note how far apart they are and on which side the other lies:
  // the two halves are sized to fit side by side, with a raised median between them.
  const pair = new Map<number, { D: number; side: number }>();
  let work = 0;   // (a step every so many points looked at, not every so many roads: a long main road is hundreds)
  for (let i = 0; i < d.r.length; i++) { const [f, , fl, cl] = d.r[i]; if (work > 40) { work = 0; if (due()) yield; }
    if (!(fl & 4) || cl > 7 || cl % 2 === 1 || (fl & 3)) continue;   // main roads only, not their slip roads
    const q = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]); if (q.length < 2) continue;
    const S = resample(q, 20), Ds: number[] = []; let side = 0; work += S.length;
    for (let k = 0; k < S.length; k++) {
      const [x, z] = S[k], a = S[Math.max(0, k - 1)], b = S[Math.min(S.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      let best = 1e9, nx = 0, nz = 0;
      for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) for (const [ax, az, cx, cz, , rj] of grid.get((Math.floor(x / C) + gx) * 65536 + Math.floor(z / C) + gz) ?? []) {
        if (rj === i) continue; const o = d.r[rj]; if (!(o[2] & 4) || o[3] > 7 || o[3] % 2 === 1) continue;
        const vx = cx - ax, vz = cz - az, sl = Math.hypot(vx, vz) || 1; if ((vx * dx + vz * dz) / sl > -0.7) continue;   // only one running the other way
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (sl * sl))), px = ax + vx * t, pz = az + vz * t, dd = Math.hypot(px - x, pz - z);
        if (dd < best) { best = dd; nx = px; nz = pz; }
      }
      if (best < 35 && !(plazas.length && across(x, z, nx, nz))) { Ds.push(best); side += Math.sign((nx - x) * -dz + (nz - z) * dx); }
    }
    if (Ds.length && Ds.length >= S.length * 0.5) { Ds.sort((p, q2) => p - q2); pair.set(i, { D: Ds[Ds.length >> 1], side: Math.sign(side) || 1 }); }
  }
  const MED = 1.8;   // the median: a raised kerb with a planted strip down the middle
  // the halves are narrower now: the check for 'is this spot on another road' uses their new widths
  let seen = 0; for (const cell of grid.values()) { if (++seen % 200 === 0 && due()) yield; for (const sg of cell) { const pr = pair.get(sg[5]); if (pr) sg[4] = Math.min(sg[4], Math.max(6.5, pr.D - MED) / 2); } }
  let corners: Corners | null = null;
  if (CLEAR) {
    for (const cell of grid.values()) { if (++seen % 200 === 0 && due()) yield; for (const sg of cell) sg[4] = drawnWidth(d, sg[5], pair, cap) / 2; } yield;   // (every width as it is drawn)
    corners = yield* new Corners().fill(d, ri => [drawnWidth(d, ri, pair, cap), pair.get(ri)?.side ?? 0]);
  }
  const pp: Prep = { grid, pair, profiles, plazas, cap, corners }; preps.set(d, pp); return pp;
}

/** The deck of a footbridge's piece from point i - 1 to point i (none for a path on the ground). */
function footSeg(foot: ((at: number) => number) | null, line: [number, number][], run: number[], i: number): { deck: number | null; deckAt?: (X: number, Z: number) => number } {
  if (!foot) return { deck: null };
  const [ax, az] = line[i - 1], [bx, bz] = line[i], len = run[i] - run[i - 1] || 1;
  return { deck: Math.max(foot(run[i - 1]), foot(run[i])), deckAt: (X, Z) => foot(run[i - 1] + Math.max(0, Math.min(len, ((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / len))) };
}
/** Which part of the roads to build: some roads and footpaths only (the rest left out), and whether to give the street
 *  layout and the median bollards too. Left empty: everything. */
export interface RoadPart { roads?: Set<number>; paths?: Set<number>; segs?: boolean; bollards?: boolean }

export function* roadSteps(d: PanjimData, g: Ground, part: RoadPart = {}): Generator<void, { group: THREE.Group; segs: Seg[] }> {
  const group = new THREE.Group(); group.name = 'roads';
  const all = !part.roads && !part.paths, drawRoad = (i: number) => all || !!part.roads?.has(i), drawPath = (i: number) => all || !!part.paths?.has(i);
  const wantSegs = part.segs !== false, wantBollards = part.bollards !== false;
  const pave: number[] = [], paveI: number[] = [], asph: number[] = [], asphI: number[] = [], path: number[] = [], pathI: number[] = [], dash: number[] = [], dashI: number[] = [], yel: number[] = [], yelI: number[] = [], kerb: number[] = [], kerbI: number[] = [], green: number[] = [], greenI: number[] = [], kb: number[] = [], kbI: number[] = [], kbU: number[] = [], bAs: number[] = [], bAsI: number[] = [], bPv: number[] = [], bPvI: number[] = [], kbT: number[] = [], bollards: THREE.Matrix4[] = [], trk: number[] = [], trkI: number[] = [], trkS: number[] = [];
  const segs: Seg[] = [];
  // out in the country a road's shoulder is red laterite earth, not a footpath (Borim, NH566): told by how many houses
  // stand round it, 100 m squares (a town's roads keep their pavements)
  const verge: number[] = [], vergeI: number[] = [], VC = 100, houses = new Map<number, number>();
  for (const b of d.b) { const [x, y] = pts(b[0])[0], k = Math.floor(x * T / VC) * 65536 + Math.floor(y * T / VC); houses.set(k, (houses.get(k) ?? 0) + 1); }
  const country = (line: [number, number][]) => {
    let n = 0, m = 0;
    for (const [x, z] of resample(line, 50)) { const cx = Math.floor(x / VC), cz = Math.floor(z / VC); m++;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += houses.get((cx + a) * 65536 + cz + b) ?? 0; }
    return m > 0 && n / m < 45;   // a village or open country: under ~45 houses in the 300 m square round each point (a town centre has 100+)
  };
  const { grid, pair, profiles, plazas, cap, corners } = preps.get(d) ?? (yield* prepSteps(d, g)), C = 25;
  const onOther = (x: number, z: number, self: number, pad = -0.3) => {
    for (const [ax, az, bx, bz, h, ri] of grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) ?? []) {
      if (ri === self) continue;
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      if (Math.hypot(ax + vx * t - x, az + vz * t - z) < h + pad) return true;
    }
    return false;
  };
  const otherHalf = (x: number, z: number, dx: number, dz: number, self: number) => {
    let best = 1e9;
    for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) for (const [ax, az, cx, cz, , rj] of grid.get((Math.floor(x / C) + gx) * 65536 + Math.floor(z / C) + gz) ?? []) {
      if (rj === self || !pair.has(rj)) continue;
      const vx = cx - ax, vz = cz - az, sl = Math.hypot(vx, vz) || 1; if ((vx * dx + vz * dz) / sl > -0.7) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (sl * sl))); best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
    }
    return best;
  };
  const MED = 1.8;   // the median: a raised kerb with a planted strip down the middle
  const redKerb = (ni: number) => ni >= 0 && /Jack de Sequeira|Bandodkar/i.test(d.names[ni] ?? '');   // Miramar's red-and-white kerbs
  let ri = -1;
  for (const [f, , flags, cls, nameI, lanes = 0] of d.r) {
    ri++; if (ri % 8 === 7) yield;
    const line = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]);
    if (line.length < 2) continue;
    let run = 0; for (let i = 1; i < line.length; i++) run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const long = run > 800;   // (a long road, Atal Setu's carriageways: its parts a step each, not 120 ms in one go)
    const pq = pair.get(ri), bridge = (flags & 1) !== 0;
    const one = !!pq && pq.D < 13;            // the two halves of one ordinary road (OSM splits some): meet in the middle, a broken centre line
    const pr = one ? undefined : pq;          // a real dual carriageway: a median between the halves
    const width = d.r[ri][6] = drawnWidth(d, ri, pair, cap);   // (cap: no wider than the ground beside a square)   // the drawn width, kept for the traffic lanes and parked cars   // a half of a divided road fits beside its other half
    // a bridge is held level: at the height of the higher of its two ends, and never lower than 5 m over the water
    d.r[ri][7] = pr ? pr.side : one ? pq!.side * 2 : 0;   // (for the people walking it: a divided road's half has its pavement on the outer side only; each half of a road split in two (2), its own outer side)
    const prof = bridge ? profiles.get(f) ?? null : null;
    const deck: Deck = prof, shift = (k: number): Deck => (prof ? (s: number) => prof(s) + k : null);
    const draw = drawRoad(ri);
    if (draw) {
    if (bridge) ribbon(line, width + 1.6, g, 0.12, shift(-0.05), bPv, bPvI);   // a deck: its own solid surface (hides what is under it)
    else if (!pr) { const cy = country(line); ribbon(line, width + (width >= 12 ? 5 : 3), g, 0.12, shift(-0.05), cy ? verge : pave, cy ? vergeI : paveI); }
    else {
      ribbon(offsetLine(line, -pr.side * (width / 2 + 1.4)), 2.8, g, 0.12, shift(-0.05), pave, paveI);   // the pavement on the outer side only
    } }
    if (pr && !bridge && (draw || (wantBollards && pr.D < 20 && pr.side > 0))) {
      {   // the median on the inner side: this half's share of the kerb, and of the planted strip
        const ml = resample(line, 4), ko = offsetLine(line, pr.side * (width / 2 + MED / 4)), go = offsetLine(line, pr.side * (width / 2 + MED / 2 - 0.2));
        for (let i = 0; i + 1 < ml.length && i + 1 < ko.length && i + 1 < go.length; i++) {
          const a = ml[i], b = ml[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, oh = otherHalf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / L, (b[1] - a[1]) / L, ri);
          if (oh > pr.D * 1.35 || oh < width / 2) continue;   // the halves part here (a junction, a slip road): no median
          if (pr.D >= 20) { if (draw) { ribbon([ko[i], ko[i + 1]], MED / 2, g, 0.36, null, kerb, kerbI); ribbon([go[i], go[i + 1]], 0.4, g, 0.4, null, green, greenI); } }
          else {   // a low striped kerb down the middle, orange bollards on it (as at Miramar)
            if (draw) { const n0 = kbU.length; ribbon([ko[i], ko[i + 1]], MED / 2, g, 0.3, null, kb, kbI, i * 4, kbU); for (let q = n0; q < kbU.length; q++) kbT.push(redKerb(nameI) ? 1 : 0); }
            if (wantBollards && pr.side > 0) for (let t = 0; t < 1; t += 0.75) { const x = go[i][0] + (go[i + 1][0] - go[i][0]) * t, z = go[i][1] + (go[i + 1][1] - go[i][1]) * t; bollards.push(new THREE.Matrix4().makeTranslation(x, g.groundAt(x, z) + 0.3, z)); }
          }
        }
      }
    }
    if (draw) { if (bridge) ribbon(line, width, g, 0.2, deck, bAs, bAsI); else ribbon(line, width, g, 0.2, deck, asph, asphI); }
    if (long) yield;
    // road markings as on the real road (OpenStreetMap's type, lanes and one-way), the Indian way:
    //  - the lanes and side streets (residential, service, unclassified): none, as in Goa
    //  - a two-lane two-way road: one broken white centre line
    //  - four lanes or more, two-way: a double solid yellow centre line, broken white lines between the lanes
    //  - a one-way carriageway (each half of a divided road like D. B. Marg): broken white lines between its lanes
    //  - trunk, primary and secondary roads: solid white edge lines as well
    const main = cls <= 7, oneway = (flags & 4) !== 0, round = (flags & 2) !== 0;
    if (draw && main && !round && width >= 6) {
      const L = lanes > 0 ? lanes : oneway ? (cls <= 3 ? 2 : 1) : cls <= 1 ? 4 : 2, lw = width / L;
      const byCorner = (a: [number, number], b: [number, number], off: number) => { if (!corners || Math.abs(off) < 1) return false; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.sign(off) * 0.75 / L, nx = -(b[1] - a[1]) * k, nz = (b[0] - a[0]) * k; return corners.at(a[0] + nx, a[1] + nz) || corners.at(b[0] + nx, b[1] + nz); };   // (an edge line stops where the kerb turns away)
      const broken = (off: number) => { const pl = resample(offsetLine(line, off), 1.5); for (let i = 0; i + 2 < pl.length; i += 5) if (!onOther((pl[i][0] + pl[i + 2][0]) / 2, (pl[i][1] + pl[i + 2][1]) / 2, ri)) ribbon([pl[i], pl[i + 1], pl[i + 2]], 0.2, g, 0.28, shift(0.05), dash, dashI, i * 1.5); };   // 3 m of line, 4.5 m gap
      const solid = (off: number, P: number[], I: number[], w2 = 0.2) => { const el = resample(offsetLine(line, off), 3); for (let i = 0; i + 1 < el.length; i++) if (!onOther((el[i][0] + el[i + 1][0]) / 2, (el[i][1] + el[i + 1][1]) / 2, ri, corners ? 0.4 : -0.3) && !byCorner(el[i], el[i + 1], off)) ribbon([el[i], el[i + 1]], w2, g, 0.28, shift(0.05), P, I, i * 3); };
      if (one) { for (let k = 1; k < L; k++) { broken(-width / 2 + k * lw); if (long) yield; } broken(pq!.side * width / 2); }   // its lane lines, and its half of the centre line
      else if (oneway) for (let k = 1; k < L; k++) { broken(-width / 2 + k * lw); if (long) yield; }                          // between the lanes of one direction
      else if (L <= 2) broken(0);                                                                   // the centre line
      else { solid(-0.22, yel, yelI, 0.16); solid(0.22, yel, yelI, 0.16); if (long) yield; for (let k = 1; k < L / 2; k++) { broken(k * lw); broken(-k * lw); if (long) yield; } }
      // the painted kerb (black and white) along the outer edges, left out across side-street mouths
      if (!bridge && !corners) for (const sd of [-1, 1]) {
        if ((pr || one) && sd === (pr ?? pq)!.side) continue;
        if (long) yield;
        const kl = resample(offsetLine(line, sd * (width / 2 + 0.2)), 6);
        let along = 0;
        for (let i = 0; i + 1 < kl.length; i++) {
          const seg = Math.hypot(kl[i + 1][0] - kl[i][0], kl[i + 1][1] - kl[i][1]);
          if (!onOther((kl[i][0] + kl[i + 1][0]) / 2, (kl[i][1] + kl[i + 1][1]) / 2, ri)) { const n0 = kbU.length; ribbon([kl[i], kl[i + 1]], 0.4, g, 0.32, shift(0.1), kb, kbI, along, kbU); for (let q = n0; q < kbU.length; q++) kbT.push(redKerb(nameI) ? 1 : 0); }
          along += seg;
        }
      }
      if (long) yield;
      if (cls <= 5 && width >= 9) for (const sd of [-1, 1]) solid(sd * (width / 2 - 0.55), pr && sd === pr.side ? yel : dash, pr && sd === pr.side ? yelI : dashI);   // edge lines on the main roads (yellow by the median)
      else if (pr) solid(pr.side * (width / 2 - 0.45), yel, yelI, 0.16);
    }
    // the clear look's kerbs: along every town street (black and white on the main ones, plain concrete on the rest), broken
    // exactly where another street or a rounded corner begins
    if (corners && draw && !bridge && !round && width >= 3.4 && !(cls > 7 && country(line))) {
      const mainK = main && width >= 6, kw = mainK ? 0.4 : 0.24, tone = mainK ? (redKerb(nameI) ? 1 : 0) : 2;
      for (const sd of [-1, 1]) {
        if (pq && sd === pq.side) continue;
        if (long) yield;
        const kl = resample(offsetLine(line, sd * (width / 2 + kw / 2)), 1.5), n0 = kbU.length; let run: [number, number][] = [], from = 0, along = 0;
        const flush = () => { if (run.length > 1) ribbon(run.filter((_, i) => i % 4 === 0 || i === run.length - 1), kw, g, 0.32, null, kb, kbI, from, kbU); run = []; };
        for (let i = 0; i < kl.length; i++) {
          if (i) along += Math.hypot(kl[i][0] - kl[i - 1][0], kl[i][1] - kl[i - 1][1]);
          if (onOther(kl[i][0], kl[i][1], ri, 0.12) || corners.at(kl[i][0], kl[i][1])) flush(); else { if (!run.length) from = along; run.push(kl[i]); }
        }
        flush(); for (let q = n0; q < kbU.length; q++) kbT.push(tone);
      }
    }
    if (corners && draw) for (const k of corners.byRoad.get(ri) ?? []) {   // its rounded corners: carriageway, pavement and kerb on one curve
      const fan = (c: [number, number], arc: [number, number][], lift: number, P: number[], I: number[]) => { const b = P.length / 3; for (const [x, z] of [c, ...arc]) P.push(x, g.groundAt(x, z) + lift, z); for (let i = 1; i < arc.length; i++) { const up = (arc[i - 1][1] - c[1]) * (arc[i][0] - c[0]) - (arc[i - 1][0] - c[0]) * (arc[i][1] - c[1]) > 0; up ? I.push(b, b + i, b + i + 1) : I.push(b, b + i + 1, b + i); } };
      const cy = country(line); fan(k.pc, k.parc, 0.12, cy ? verge : pave, cy ? vergeI : paveI); fan(k.c, k.arc, 0.2, asph, asphI);
      if (k.main || !cy) { const n0 = kbU.length, kw = k.main ? 0.4 : 0.24; ribbon(k.arc, kw, g, 0.32, null, kb, kbI, 0, kbU); for (let q = n0; q < kbU.length; q++) kbT.push(k.main ? (redKerb(nameI) ? 1 : 0) : 2); }
    }
    let s0 = 0;
    if (wantSegs) for (let i = 1; i < line.length; i++) {
      const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], len = Math.hypot(bx - ax, bz - az), from = s0;
      const deckAt = prof ? (X: number, Z: number) => prof(from + Math.max(0, Math.min(len, ((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / (len || 1)))) : undefined;
      segs.push({ ax, az, bx, bz, half: width / 2 + 1, deck: prof ? Math.max(prof(from), prof(from + len)) : null, deckAt });
      s0 += len;
    }
  }
  let fpn = 0;
  for (const [f, flags] of d.p) { if (++fpn % 40 === 0) yield;
    if (!wantSegs && !drawPath(fpn - 1)) continue;
    const line = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]);
    if (line.length < 2) continue;
    // a footbridge: from bank to bank at their own height, clear of the water (they were held 4 m up, a strip in the air)
    const run = [0]; for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const total = run[run.length - 1], z0 = line[line.length - 1], y0 = Math.max(0.9, g.groundAt(...line[0]) + 0.16), y1 = Math.max(0.9, g.groundAt(...z0) + 0.16), foot = (flags & 2) ? (at: number) => y0 + (y1 - y0) * at / (total || 1) : null;
    // a track (highway=track) or an earth path (highway=path), off the bridges: red laterite earth (country tracks)
    if (drawPath(fpn - 1) && !(flags & LAID)) { if (NEW_LOOK && (flags & 12) && !(flags & 3)) { const side: number[] = []; ribbon(line, (flags & 4) ? 4.2 : 2.0, g, 0.14, null, trk, trkI, 0, undefined, side); for (const v of side) trkS.push(v, (flags & 4) ? 0 : 1); }
      else ribbon(line, 2.2, g, 0.16, foot, path, pathI); }
    if (wantSegs) for (let i = 1; i < line.length; i++) segs.push({ ax: line[i - 1][0], az: line[i - 1][1], bx: line[i][0], bz: line[i][1], half: 1.6, ...footSeg(foot, line, run, i) });
  }
  // squares and promenades: paved open ground, the pavements' stone (with the layout: once a map, not a square at a time).
  // Cut into triangles no more than 2.5 m a side, each corner on the ground, so the paving follows a slope (the west end
  // of Panjim's Church Square climbs 0.7 m in 15 m) and never dips under the ground's own mesh.
  if (wantSegs) for (const p of plazas) {
    const ring = resample([...p.q, p.q[0]], 4).slice(0, -1);
    if (ring.length < 3) continue;
    const put = (a: [number, number], b: [number, number], c: [number, number], n: number): void => {
      const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]), L = Math.max(ab, bc, ca);
      if (L > 2.5 && n < 14) {   // halve the longest side
        if (L === ab) { const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; put(a, m, c, n + 1); put(m, b, c, n + 1); }
        else if (L === bc) { const m: [number, number] = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]; put(a, b, m, n + 1); put(a, m, c, n + 1); }
        else { const m: [number, number] = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2]; put(a, b, m, n + 1); put(m, b, c, n + 1); }
        return;
      }
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0, k = pave.length / 3;   // (each face turned to look up)
      for (const [x, z] of up ? [a, b, c] : [a, c, b]) pave.push(x, g.groundAt(x, z) + 0.2, z);   // (a kerb's height over the road)
      paveI.push(k, k + 1, k + 2);
    };
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) put(ring[a], ring[b], ring[c], 0);
  }
  // (worn, as Panjim's are; each layer only if this part has any of it)
  const layers: [number[], number[], number, number, Parameters<typeof wear>[1] | undefined][] = [
    [pave, paveI, NEW_LOOK ? 0xd6cbb6 : 0xa65a46, 1, 'pavement'], [verge, vergeI, CLEAR ? 0x8a6a52 : 0x9a5634, 1, undefined], [path, pathI, 0xcdb98e, 1, CLEAR ? 'pavement' : undefined], [asph, asphI, NEW_LOOK ? 0x6a6c71 : 0x5c5e62, 2, 'asphalt'],
    [dash, dashI, NEW_LOOK ? 0xfbf8f0 : 0xf2efe6, 3, 'paint'], [yel, yelI, 0xf2c230, 3, 'paint'], [kerb, kerbI, 0xe2dccd, 4, undefined], [green, greenI, 0x5e9440, 5, undefined]];
  for (const [P, I, col, off, look] of layers) if (I.length) { group.add(meshOf(P, I, col, off, look)); yield; }   // (a step each: all seven at once was 150 ms for Panjim's block)
  if (kbI.length) group.add(kerbMesh(kb, kbI, kbU, kbT));
  if (trkI.length) group.add(trackMesh(trk, trkI, trkS));
  yield;
  // bridge decks: solid (they write depth), so the streets, markings and kerbs under a flyover do not show through it
  for (const [P, I, col] of [[bPv, bPvI, NEW_LOOK ? 0xcfc6b4 : 0xa65a46], [bAs, bAsI, NEW_LOOK ? 0x6a6c71 : 0x5c5e62]] as [number[], number[], number][]) {
    if (!I.length) continue; group.add(meshOf(P, I, col, 3, col !== 0xcfc6b4 && col !== 0xa65a46 ? 'asphalt' : undefined, true));
  }
  // the orange bollards on the narrow medians (one instanced mesh)
  if (bollards.length) {
    const bg = new THREE.CylinderGeometry(0.07, 0.08, 0.9, 6).translate(0, 0.45, 0), bm = new THREE.MeshLambertMaterial({ color: 0xf07a22 });
    const im = new THREE.InstancedMesh(bg, bm, bollards.length); bollards.forEach((m, i) => im.setMatrixAt(i, m)); im.name = 'bollards'; im.castShadow = true; group.add(im);
  }
  // in map squares, so only the streets near the child are drawn (one mesh for all of them was millions of triangles,
  // drawn every frame however far away)
  for (const m of [...group.children]) if ((m as THREE.Mesh).isMesh && !(m as THREE.InstancedMesh).isInstancedMesh) { const sq = yield* chunkSteps(m as THREE.Mesh); group.remove(m); group.add(sq); }
  if (plazas.length) plazaSegs.set(segs, plazas);   // (the street index lays the ground under them too)
  return { group, segs };
}

const SQUARE = 1200;
/** One mesh split into a group of meshes, one per map square (each triangle goes to the square its middle is in); each
 *  knows its square's centre (userData.cx/cz, as cullChunks wants). Same material, same drawing order. */
function* chunkSteps(mesh: THREE.Mesh): Generator<void, THREE.Group> {
  const geo = mesh.geometry, idx = geo.index!.array, pos = geo.attributes.position.array, out = new THREE.Group(); out.name = mesh.name;
  const buckets = new Map<number, { i: number; j: number; tri: number[] }>(), due = slicer(2);   // (a look at the clock every few thousand corners: a town's streets took 30 ms in one step)
  for (let t = 0; t < idx.length; t += 3) {
    if (t % 6000 === 5997 && due()) yield;
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const i = Math.floor((pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3 / SQUARE), j = Math.floor((pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3 / SQUARE), k = (i + 4096) * 16384 + j + 4096;
    let l = buckets.get(k); if (!l) buckets.set(k, l = { i, j, tri: [] }); l.tri.push(a, b, c);
  }
  const names = Object.keys(geo.attributes), at = new Int32Array(geo.attributes.position.count);   // (at: a corner's new number in this square, plus one)
  for (const { i, j, tri } of buckets.values()) {
    const src: number[] = [], ix = new Uint32Array(tri.length); at.fill(0);
    for (let t = 0; t < tri.length; t++) { const v = tri[t]; let n = at[v]; if (!n) { src.push(v); n = at[v] = src.length; } ix[t] = n - 1; if (t % 6000 === 5999 && due()) yield; }
    const g2 = new THREE.BufferGeometry();
    for (const nm of names) {
      const A = geo.attributes[nm] as THREE.BufferAttribute, sz = A.itemSize, arr = new Float32Array(src.length * sz), from = A.array;
      for (let n = 0; n < src.length; n++) { const o = src[n] * sz; for (let q = 0; q < sz; q++) arr[n * sz + q] = from[o + q]; if (n % 6000 === 5999 && due()) yield; }
      g2.setAttribute(nm, new THREE.BufferAttribute(arr, sz));
    }
    g2.setIndex(new THREE.BufferAttribute(src.length > 65535 ? ix : new Uint16Array(ix), 1));
    const m = new THREE.Mesh(g2, mesh.material); m.renderOrder = mesh.renderOrder; m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow;
    m.userData.cx = (i + 0.5) * SQUARE; m.userData.cz = (j + 0.5) * SQUARE;
    out.add(m); yield;
  }
  geo.dispose();
  return out;
}

/** A grid of street segments for quick "is this on a street?" lookups. */
export class StreetIndex {
  private cells = new Map<number, Seg[]>();
  private plazas: Plaza[] = [];
  /** Walkable places that aren't streets (the church's stairway: world/churchSteps.ts), looked at first. */
  places: ((X: number, Z: number) => Seg | null)[] = [];
  private static C = 20;
  /** Made at once (`segs` given), or empty, to be filled a few milliseconds a frame with `fill`. */
  constructor(segs?: Seg[]) { if (segs) { const it = this.fill(segs); while (!it.next().done); } }
  *fill(segs: Seg[]): Generator<void, void> {
    const C = StreetIndex.C, due = slicer();
    this.plazas.push(...(plazaSegs.get(segs) ?? []));
    for (const s of segs) {
      if (due()) yield;
      const x0 = Math.floor((Math.min(s.ax, s.bx) - s.half) / C), x1 = Math.floor((Math.max(s.ax, s.bx) + s.half) / C);
      const z0 = Math.floor((Math.min(s.az, s.bz) - s.half) / C), z1 = Math.floor((Math.max(s.az, s.bz) + s.half) / C);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 65536 + z; let a = this.cells.get(k); if (!a) this.cells.set(k, a = []); a.push(s); }
    }
  }
  /** The street segment under (X, Z), if any. */
  /** The street surface's height at (X, Z), on a street or its pavement (`pave` metres past its edge), else null:
   *  the ground there is laid just under it, so a road never floats over a slope with a gap under its edge. */
  surface(X: number, Z: number, g: { groundAt(x: number, z: number): number }, pave = 7.8): number | null {   // (pave: the pavement reaches 2.8 m past the road's edge, and the ground's points are 5 m apart, so every ground triangle under a pavement lies at the road's own height; at 2.6 m the pavements stood up to half a metre in the air over the dropped ground beside them)
    // under a square (and a metre round it) the ground lies well under the paving: a slope's own bumps never show through
    for (const p of this.plazas) if (inPlaza(p, X, Z) || plazaEdge(p, X, Z, 1) < 1) return g.groundAt(X, Z) - 0.3;
    const a = this.cells.get(Math.floor(X / StreetIndex.C) * 65536 + Math.floor(Z / StreetIndex.C));
    if (!a) return null;
    let best: number | null = null, bd = 1e9;
    for (const s of a) {
      if (s.deck !== null) continue;
      const ex = s.bx - s.ax, ez = s.bz - s.az, L2 = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((X - s.ax) * ex + (Z - s.az) * ez) / L2));
      const cx = s.ax + ex * t, cz = s.az + ez * t, dd = Math.hypot(X - cx, Z - cz);
      if (dd < s.half + pave && dd < bd) { bd = dd; best = g.groundAt(X, Z) + 0.08; }   // just under the road's own surface at this very spot (the road follows the same ground), so road and ground never part
    }
    return best;
  }

  /** The street under someone whose feet are at height y: where a road passes under a bridge, the deck for who is up on
   *  it and the road for who is below (`at` alone gives whichever comes first). The highest they could step on to;
   *  `rail`: only what is inside a bridge's parapets counts. */
  level(X: number, Z: number, y: number, ground: number, rail = false): Seg | null {
    for (const p of this.places) { const s = p(X, Z); if (s) return s; }
    // a road; a deck you are along; a deck you are just past the end of (its rounded end, where a bend or the road beyond takes over)
    let road: Seg | null = null, on: Seg | null = null, end: Seg | null = null, oh = -1e9, eh = -1e9;
    for (const s of this.cells.get(Math.floor(X / StreetIndex.C) * 65536 + Math.floor(Z / StreetIndex.C)) ?? []) {
      const ex = s.bx - s.ax, ez = s.bz - s.az, L2 = ex * ex + ez * ez || 1e-9, u = ((X - s.ax) * ex + (Z - s.az) * ez) / L2, t = Math.max(0, Math.min(1, u));
      if (Math.hypot(X - s.ax - ex * t, Z - s.az - ez * t) >= s.half - (rail && s.deck !== null ? 0.7 : 0)) continue;
      if (s.deck === null) { road ??= s; continue; }
      const h = s.deckAt ? s.deckAt(X, Z) : s.deck; if (h > y + 1.2) continue;
      if (u === t) { if (h > oh) { oh = h; on = s; } } else if (h > eh) { eh = h; end = s; }
    }
    // (with a road here too, a ramp is got on to at its foot, not from the side)
    if (road && on && oh > y + 0.5) on = null; if (road && end && (eh > y + 0.5 || ground > y - 1.2)) end = null;
    return on && (oh > y - 1.2 || !end) ? on : end ?? on ?? road;
  }

  at(X: number, Z: number): Seg | null {
    for (const p of this.places) { const s = p(X, Z); if (s) return s; }
    const a = this.cells.get(Math.floor(X / StreetIndex.C) * 65536 + Math.floor(Z / StreetIndex.C));
    if (!a) return null;
    for (const s of a) {
      const ex = s.bx - s.ax, ez = s.bz - s.az, L2 = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((X - s.ax) * ex + (Z - s.az) * ez) / L2));
      if (Math.hypot(X - s.ax - ex * t, Z - s.az - ez * t) < s.half) return s;
    }
    return null;
  }
}

/** A map's own roads, built as the child comes near them (the houses and the ground are too: world/lazy.ts). The street
 *  layout (for walking, the traffic and the ground) and the median bollards come at once, for the whole map; the road
 *  surfaces, pavements and paint a square at a time, a few milliseconds a frame, nearest first. `ready` is called on
 *  each square's meshes before they join the scene. */
export function lazyRoads(d: PanjimData, g: Ground, ready: (part: THREE.Group) => void = () => {}): { group: THREE.Group; segs: Seg[]; lazy: LazyChunks } {
  const it = roadSteps(d, g, { roads: new Set(), paths: new Set() }); let r = it.next(); while (!r.done) r = it.next();
  const { group, segs } = r.value, lazy = new LazyChunks();
  // each road and footpath to the square its middle (of its outline's box) is in
  const cells = new Map<number, { cx: number; cz: number; roads: Set<number>; paths: Set<number> }>();
  const cellOf = (f: number[]) => {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    const i = Math.floor((x0 + x1) / 2 * T / SQUARE), j = Math.floor((z0 + z1) / 2 * T / SQUARE), k = (i + 512) * 4096 + j + 512;
    let c = cells.get(k); if (!c) cells.set(k, c = { cx: (i + 0.5) * SQUARE, cz: (j + 0.5) * SQUARE, roads: new Set(), paths: new Set() });
    return c;
  };
  d.r.forEach(([f], i) => cellOf(f).roads.add(i));
  d.p.forEach(([f], i) => cellOf(f).paths.add(i));
  for (const [k, c] of cells) lazy.add(k, c.cx, c.cz, function* () {
    const part = yield* roadSteps(d, g, { roads: c.roads, paths: c.paths, segs: false, bollards: false });
    ready(part.group); for (const layer of [...part.group.children]) group.add(layer);
  });
  return { group, segs, lazy };
}
