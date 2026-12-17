// Kula ghars: Goa's areca-nut and spice plantations (Ponda, Sanguem, Quepem, Sattari), where OpenStreetMap has them
// (tools/kula_tags.py writes data/goa/kula.json: the outlines on the one Goa grid). From the user's photo (17 Dec 2026):
// tall thin areca palms in dense regular rows, black-pepper vines up the trunks, bananas under them, small water channels
// between the rows and dark damp ground.
// Phones: everything is instanced, in squares of 80 m; a square's palms are the full make only close by, a plain one
// further off and a few faces far away, and only the near squares cast shadows. The ground is one draped mesh a
// plantation, its soil and channels drawn in the shader.
import * as THREE from 'three';

/** One plantation: its outline in metres on the Goa grid (x east, z south from the home map's corner). */
interface Kula { id: number; pts: [number, number][]; box: [number, number, number, number] }
let KULA: Kula[] = [];

/** Fetched as soon as the game loads (a couple of kilobytes): await it before the trees are made (they keep out of it). */
export const kulaReady: Promise<void> = (typeof fetch === 'undefined' ? Promise.resolve() :
  fetch(`${import.meta.env.BASE_URL}data/goa/kula.json`).then(r => (r.ok ? r.json() : { kula: [] })).then((j: { kula: { id: number; pts: [number, number][] }[] }) => {
    KULA = j.kula.map(k => {
      const xs = k.pts.map(p => p[0]), zs = k.pts.map(p => p[1]);
      return { ...k, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as [number, number, number, number] };
    });
  }).catch(() => {}));

function inPoly(x: number, z: number, p: [number, number][]): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i], [bx, bz] = p[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c;
  }
  return c;
}
/** Distance to the outline, + inside, - outside. */
function edgeDist(x: number, z: number, p: [number, number][]): number {
  let d = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return inPoly(x, z, p) ? d : -d;
}

/** Is this spot of Goa (Goa-grid metres) in a kula ghar? The trees (trees.ts) leave these to the palms here. */
export function kulaAt(gx: number, gz: number): boolean {
  for (const k of KULA) if (gx >= k.box[0] && gx <= k.box[2] && gz >= k.box[1] && gz <= k.box[3] && inPoly(gx, gz, k.pts)) return true;
  return false;
}

// ---- the plants: built straight into flat arrays (position, colour, normal), no indices ----
class Geo {
  P: number[] = []; C: number[] = []; N: number[] = []; U: number[] = [];
  /** uv: where on the frond picture (frondTexture) each corner is; left out, the picture's solid part. */
  tri(a: number[], b: number[], c: number[], col: THREE.Color, n: number[] = [0, 1, 0], uv: number[] = SOLID) {
    this.P.push(...a, ...b, ...c); this.U.push(...uv); for (let k = 0; k < 3; k++) { this.C.push(col.r, col.g, col.b); this.N.push(...n); }
  }
  quad(a: number[], b: number[], c: number[], d: number[], col: THREE.Color, n?: number[], uv?: number[]) { this.tri(a, b, c, col, n, uv && uv.slice(0, 6)); this.tri(a, c, d, col, n, uv && [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]]); }
  /** An open tube from (x, y0) up to (x2, y1), its rings `sides` round. */
  tube(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r0: number, r1: number, sides: number, col: THREE.Color) {
    for (let s = 0; s < sides; s++) {
      const a = s / sides * Math.PI * 2, b = (s + 1) / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const n = [Math.cos((a + b) / 2), 0.2, Math.sin((a + b) / 2)];
      this.quad([x0 + ca * r0, y0, z0 + sa * r0], [x1 + ca * r1, y1, z1 + sa * r1], [x1 + cb * r1, y1, z1 + sb * r1], [x0 + cb * r0, y0, z0 + sb * r0], col, n);
    }
  }
  /** A squashed diamond: a bunch of nuts, a tuft of pepper leaves. */
  blob(x: number, y: number, z: number, r: number, h: number, col: THREE.Color) {
    const top = [x, y + h, z], bot = [x, y - h, z], ring = [0, 1, 2, 3].map(k => [x + Math.cos(k * Math.PI / 2 + 0.4) * r, y, z + Math.sin(k * Math.PI / 2 + 0.4) * r]);
    for (let k = 0; k < 4; k++) { const a = ring[k], b = ring[(k + 1) % 4]; this.tri(top, b, a, col, [0, 1, 0]); this.tri(bot, a, b, col.clone().multiplyScalar(0.75), [0, 0.4, 0]); }
  }
  /** A leaf or frond: a strip from (x, y, z) out along `yaw`, starting at `pitch` (down from level) and bending `bend`
   *  further each piece; `w` wide, narrowing to the tip; its middle a touch raised (a fold, so it catches the light). */
  frond(x: number, y: number, z: number, yaw: number, pitch: number, bend: number, L: number, w: number, pieces: number, c0: THREE.Color, c1: THREE.Color, pinnate = false) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw), sx = -dz, sz = dx, l = L / pieces;
    let px = x, py = y, pz = z, ang = pitch, hw = w / 2;
    for (let i = 0; i < pieces; i++) {
      const nx = px + dx * Math.cos(ang) * l, ny = py - Math.sin(ang) * l, nz = pz + dz * Math.cos(ang) * l, nw = hw * (i === pieces - 1 ? 0.15 : 0.8);
      const col = i % 2 ? c1 : c0, up = [0, 1, 0];
      const v0 = i / pieces, v1 = (i + 1) / pieces, M = 0.375;   // (pinnate: the leaflets drawn on, the frond picture's left part; its rachis down the middle)
      this.quad([px - sx * hw, py - 0.04, pz - sz * hw], [px, py + 0.05, pz], [nx, ny + 0.05, nz], [nx - sx * nw, ny - 0.04, nz - sz * nw], col, up, pinnate ? [0, v0, M, v0, M, v1, 0, v1] : undefined);
      this.quad([px, py + 0.05, pz], [px + sx * hw, py - 0.04, pz + sz * hw], [nx + sx * nw, ny - 0.04, nz + sz * nw], [nx, ny + 0.05, nz], col.clone().multiplyScalar(0.9), up, pinnate ? [M, v0, 2 * M, v0, 2 * M, v1, M, v1] : undefined);
      px = nx; py = ny; pz = nz; hw = nw; ang += bend;
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.computeBoundingSphere(); return g;
  }
}
const col = (h: number) => new THREE.Color(h);
const SOLID = [0.9, 0.5, 0.9, 0.5, 0.9, 0.5];

/** The areca frond's picture: on the left three quarters a rachis with narrow leaflets combed out towards the tip (white,
 *  the vertex colours tint it; the gaps see-through), on the right a solid block for everything else. */
function frondTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d')!; x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
  x.fillRect(52, 0, 12, 128);
  x.lineWidth = 3; x.beginPath(); x.moveTo(24, 128); x.lineTo(24, 0); x.stroke();
  x.lineWidth = 2.2;
  for (let y = 124; y > 2; y -= 3.2) {
    const t = 1 - y / 128, len = 23 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)), 0.55), rise = len * 0.55;   // (longest mid-frond)
    for (const sgn of [-1, 1]) { x.beginPath(); x.moveTo(24, y); x.quadraticCurveTo(24 + sgn * len * 0.6, y - rise * 0.6, 24 + sgn * len, y - rise * 0.4); x.stroke(); }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

/** An areca palm about 10 m tall: a thin grey ringed trunk, the bright green crownshaft, a few arching fronds and its
 *  bunches of nuts; `pepper`: a black-pepper vine climbing the lower trunk. lv 2 close by, 1 off a way, 0 far. */
function arecaGeo(lv: 0 | 1 | 2, pepper: boolean): THREE.BufferGeometry {
  const g = new Geo(), sides = lv === 2 ? 6 : lv === 1 ? 4 : 3, segs = lv === 2 ? 6 : lv === 1 ? 2 : 1, H = 8.5;   // (a medium-old stand; the tallest would put the street view inside the crowns)
  for (let i = 0; i < segs; i++) {   // (close up: rings, a lighter grey band at each old leaf scar)
    const y0 = i / segs * H, y1 = (i + 1) / segs * H, r0 = 0.12 - 0.03 * i / segs, r1 = 0.12 - 0.03 * (i + 1) / segs;
    g.tube(0, y0, 0, 0, y1, 0, r0, r1, sides, col(lv === 2 && i % 2 ? 0xb4b2a2 : 0x9c9a8a));
  }
  g.tube(0, H, 0, 0, H + 1.2, 0, 0.11, 0.1, sides, col(0x6b9b38));   // the crownshaft
  const fr = lv === 2 ? 8 : lv === 1 ? 7 : 5, pieces = lv === 2 ? 3 : 2, wide = lv === 2 ? 1.3 : lv === 1 ? 1.5 : 1.8;   // (off a way the fronds broader: a crown is fewer faces but as full)
  for (let k = 0; k < fr; k++) {
    const yaw = k / fr * Math.PI * 2 + (k % 2) * 0.3, young = k % 3 === 0;
    g.frond(0, H + 1.15, 0, yaw, young ? -0.9 : -0.35, young ? 0.35 : 0.55, young ? 1.8 : 2.2, wide, pieces, col(young ? 0x5f8f30 : 0x4a7a2a), col(young ? 0x557f2b : 0x3e6a24), true);
  }
  if (lv > 0) {   // the bunches of nuts under the crownshaft: ripe orange and green
    g.blob(0.2, H - 0.2, 0.05, 0.17, 0.26, col(lv === 2 ? 0x7f8c32 : 0x87832f));   // mostly green nuts, a few turning
    if (lv === 2) g.blob(-0.14, H - 0.1, -0.16, 0.15, 0.22, col(0xa66e2a));
  }
  if (pepper) {   // dark glossy pepper leaves wound up the lower trunk
    const n = lv === 2 ? 7 : lv === 1 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const a = i * 2.1, y = 0.6 + i * (4.6 / n), r = 0.17;
      g.blob(Math.cos(a) * r, y, Math.sin(a) * r, lv === 0 ? 0.4 : 0.3, lv === 0 ? 1.4 : 0.45, col(i % 2 ? 0x2c5a24 : 0x35662a));
    }
  }
  return g.done();
}

/** A banana plant about 3 m: a green pseudo-stem and big broad leaves standing up and drooping at the ends. */
function bananaGeo(lv: 0 | 1 | 2): THREE.BufferGeometry {
  const g = new Geo();
  g.tube(0, 0, 0, 0.02, 2.1, 0, 0.13, 0.09, lv === 2 ? 5 : 3, col(0x7a8a46));
  const n = lv === 2 ? 7 : lv === 1 ? 5 : 4;
  for (let k = 0; k < n; k++) {
    const yaw = k / n * Math.PI * 2 + k * 0.5, old = k >= n - 2;
    g.frond(0, 2.0 + (k % 3) * 0.15, 0, yaw, old ? 0.2 : -0.7, old ? 0.6 : 0.42, 1.9, 0.62, lv === 2 ? 3 : 2, col(old ? 0x8a9a3e : 0x6aa83a), col(old ? 0x7f8a38 : 0x5c9632));
  }
  return g.done();
}

let GEO: { areca: THREE.BufferGeometry[]; pepper: THREE.BufferGeometry[]; banana: THREE.BufferGeometry[] } | null = null;
const geos = () => GEO ??= { areca: [0, 1, 2].map(l => arecaGeo(l as 0 | 1 | 2, false)), pepper: [0, 1, 2].map(l => arecaGeo(l as 0 | 1 | 2, true)), banana: [0, 1, 2].map(l => bananaGeo(l as 0 | 1 | 2)) };

// ---- the ground: dark damp soil and leaf litter, a water channel between every other pair of rows ----
const S = 2.7;   // metres between palms, along and across the rows (as planted in Goa)
const groundMat = new THREE.MeshLambertMaterial({ vertexColors: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
groundMat.onBeforeCompile = sh => {
  sh.vertexShader = 'attribute vec3 kv; varying vec3 vKv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKv = kv;');
  sh.fragmentShader = `varying vec3 vKv;
    float kH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float kN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kH(i), kH(i + vec2(1, 0)), f.x), mix(kH(i + vec2(0, 1)), kH(i + vec2(1, 1)), f.x), f.y); }
  ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float u = vKv.x, v = vKv.y, e = vKv.z;
    float n = kN(vec2(u, v) * 0.9) * 0.6 + kN(vec2(u, v) * 0.23) * 0.4;
    if (e < n * 2.5 - 0.3) discard;                                         // a ragged edge, not a ruled line
    vec3 soil = mix(vec3(0.13, 0.10, 0.065), vec3(0.24, 0.17, 0.09), smoothstep(0.35, 0.8, n));   // dark damp earth, drier brown litter
    soil = mix(soil, vec3(0.16, 0.20, 0.08), smoothstep(0.62, 0.9, kN(vec2(u, v) * 0.5 + 9.0)) * 0.7);   // moss and seedlings
    float dc = abs(v - floor(v / ${(2 * S).toFixed(2)} + 0.5) * ${(2 * S).toFixed(2)});   // across the rows, to the nearest channel
    vec3 c = soil;
    c = mix(c, vec3(0.09, 0.065, 0.04), 1.0 - smoothstep(0.32, 0.62, dc));   // its wet mud banks
    c = mix(c, vec3(0.10, 0.17, 0.16) + 0.04 * kN(vec2(u * 3.0, v)), 1.0 - smoothstep(0.2, 0.3, dc));   // the water, dark and still
    diffuseColor.rgb = c * 1.25;`);
};
groundMat.customProgramCacheKey = () => 'kula-ground';

const palmMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: frondTexture(), alphaTest: 0.5 });
// no palm between the camera and the player: those within a few metres of the camera fold down into the ground, so the
// street view never looks out through a crown (the palms stand taller than the town's trees)
palmMat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 kFoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    transformed *= smoothstep(7.0, 16.0, distance(kFoot.xz, cameraPosition.xz));`);
  // the leaves are lit as the ground under them on both faces (a frond seen from below went brown as if dead)
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
};
palmMat.customProgramCacheKey = () => 'kula-palms';

/** A square of a plantation: its palms (some with pepper) and bananas, each in the three makes. */
interface Cell { x: number; z: number; meshes: [THREE.InstancedMesh, 0 | 1 | 2][]; lv: number }
interface Built { k: Kula; group: THREE.Group; cells: Cell[]; near: number }

const hash = (a: number, b: number, c: number) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x1b873593); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export class KulaGhars {
  readonly group = new THREE.Group();
  private built = new Map<number, Built>();
  private readonly R: number;

  /** origin: where this piece's corner lies on the Goa grid (as the trees get it). */
  constructor(private origin: [number, number], private light = false) { this.R = light ? 1100 : 1600; this.group.name = 'kula'; }

  /** A few times a second. heightAt: the ground (here or on a streamed-in neighbour; null if not in yet);
   *  blocked: a house or street on this piece. Builds at most one plantation a call. */
  update(px: number, pz: number, heightAt: (x: number, z: number) => number | null, blocked: (x: number, z: number) => boolean) {
    const [ox, oz] = this.origin;
    let made = false;
    for (const k of KULA) {
      const x0 = k.box[0] - ox, z0 = k.box[1] - oz, x1 = k.box[2] - ox, z1 = k.box[3] - oz;
      const dist = Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1));
      const b = this.built.get(k.id);
      if (dist > this.R + 300) { if (b) { this.drop(b); this.built.delete(k.id); } continue; }
      if (!b && dist < this.R && !made) { const nb = this.build(k, heightAt, blocked); if (nb) { this.built.set(k.id, nb); made = true; } }
    }
    // the makes by distance: full close by, plain off a way, a few faces far off (phones a little nearer)
    const hiR = this.light ? 110 : 170, midR = this.light ? 420 : 650;
    for (const b of this.built.values()) for (const c of b.cells) {
      const d = Math.hypot(c.x - px, c.z - pz), lv = d < hiR ? 2 : d < midR ? 1 : 0;
      if (lv === c.lv) continue;
      c.lv = lv;
      for (const [mesh, kind] of c.meshes) { const g = geos(); mesh.geometry = (kind === 0 ? g.areca : kind === 1 ? g.pepper : g.banana)[lv]; mesh.castShadow = lv === 2; }
    }
  }

  private drop(b: Built) {
    this.group.remove(b.group);
    for (const c of b.cells) for (const [m] of c.meshes) m.dispose();
    for (const o of b.group.children) if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.Mesh).geometry.dispose();
  }

  private build(k: Kula, heightAt: (x: number, z: number) => number | null, blocked: (x: number, z: number) => boolean): Built | null {
    const [ox, oz] = this.origin, pts = k.pts.map(([x, z]) => [x - ox, z - oz] as [number, number]);
    const x0 = k.box[0] - ox, z0 = k.box[1] - oz, x1 = k.box[2] - ox, z1 = k.box[3] - oz;
    if (heightAt((x0 + x1) / 2, (z0 + z1) / 2) === null || heightAt(x0, z0) === null || heightAt(x1, z1) === null) return null;   // its ground not in yet
    const h = (x: number, z: number) => heightAt(x, z) ?? 0;
    // the rows run along the outline's longest side (plantations are laid out along their plot)
    let best = 0, ang = 0;
    for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1], L = dx * dx + dz * dz; if (L > best) { best = L; ang = Math.atan2(dz, dx); } }
    const ca = Math.cos(ang), sa = Math.sin(ang), [bx, bz] = pts[0];
    const toU = (x: number, z: number) => (x - bx) * ca + (z - bz) * sa, toV = (x: number, z: number) => -(x - bx) * sa + (z - bz) * ca;
    const fromUV = (u: number, v: number): [number, number] => [bx + u * ca - v * sa, bz + u * sa + v * ca];
    const group = new THREE.Group(); group.name = `kula ${k.id}`;

    // the ground: a 3 m grid over the plot, draped, cut off a little outside the outline (the shader rags the edge)
    { const G = 3, nx = Math.ceil((x1 - x0) / G) + 3, nz = Math.ceil((z1 - z0) / G) + 3, P: number[] = [], KV: number[] = [], I: number[] = [], idx = new Int32Array(nx * nz).fill(-1);
      const e = new Float32Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) e[j * nx + i] = edgeDist(x0 - G + i * G, z0 - G + j * G, pts);
      const vert = (i: number, j: number) => {
        const q = j * nx + i; if (idx[q] >= 0) return idx[q];
        const x = x0 - G + i * G, z = z0 - G + j * G;
        P.push(x, h(x, z) + 0.12, z); KV.push(toU(x, z), toV(x, z), e[q]); return idx[q] = P.length / 3 - 1;
      };
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
        if (Math.max(e[j * nx + i], e[j * nx + i + 1], e[(j + 1) * nx + i], e[(j + 1) * nx + i + 1]) < -0.5) continue;
        const a = vert(i, j), b2 = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
        I.push(a, d, c, a, c, b2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('kv', new THREE.Float32BufferAttribute(KV, 3)); geo.setIndex(I); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, groundMat); mesh.receiveShadow = true; mesh.name = 'kula ground'; group.add(mesh); }

    // the plants: palms on the rows, a banana in some of the gaps between the rows without a channel, in 80 m squares
    const C = 80, cells = new Map<string, { x: number; z: number; items: [number, THREE.Matrix4][] }>();
    const corners = pts.map(([x, z]) => [toU(x, z), toV(x, z)]);
    const u0 = Math.min(...corners.map(c => c[0])), u1 = Math.max(...corners.map(c => c[0])), v0 = Math.min(...corners.map(c => c[1])), v1 = Math.max(...corners.map(c => c[1]));
    const q = new THREE.Quaternion(), e3 = new THREE.Euler(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
    const add = (kind: number, u: number, v: number, i: number, j: number) => {
      const r = (n: number) => hash(k.id, i * 7 + kind, j * 13 + n);
      const [x, z] = fromUV(u + (r(1) - 0.5) * 0.5, v + (r(2) - 0.5) * 0.5);
      if (edgeDist(x, z, pts) < (kind === 2 ? 2 : 1) || blocked(x, z)) return;
      const sc = kind === 2 ? 0.8 + r(3) * 0.45 : 0.85 + r(3) * 0.32;
      e3.set((r(4) - 0.5) * 0.06, r(5) * Math.PI * 2, (r(6) - 0.5) * 0.06); q.setFromEuler(e3);
      const key = `${Math.floor(x / C)},${Math.floor(z / C)}`;
      let cell = cells.get(key); if (!cell) cells.set(key, cell = { x: (Math.floor(x / C) + 0.5) * C, z: (Math.floor(z / C) + 0.5) * C, items: [] });
      cell.items.push([kind, new THREE.Matrix4().compose(p3.set(x, h(x, z), z), q, s3.setScalar(sc))]);
    };
    for (let j = Math.floor(v0 / S); j <= Math.ceil(v1 / S); j++) for (let i = Math.floor(u0 / S); i <= Math.ceil(u1 / S); i++) {
      add(hash(k.id, i, j) < 0.42 ? 1 : 0, (i + 0.5) * S, (j + 0.5) * S, i, j);   // a palm (four in ten with pepper on it)
      if (j % 2 !== 0 && hash(k.id, i + 99, j) < (this.light ? 0.22 : 0.38)) add(2, i * S, j * S, i, j);   // a banana in a dry gap
    }
    const out: Cell[] = [];
    for (const cell of cells.values()) {
      const c: Cell = { x: cell.x, z: cell.z, meshes: [], lv: -1 };
      for (const kind of [0, 1, 2] as const) {
        const items = cell.items.filter(t => t[0] === kind); if (!items.length) continue;
        const g = geos(), mesh = new THREE.InstancedMesh((kind === 0 ? g.areca : kind === 1 ? g.pepper : g.banana)[0], palmMat, items.length);
        items.forEach((t, n) => mesh.setMatrixAt(n, t[1]));
        mesh.computeBoundingSphere();   // (the makes are all the same size: one bound does for each)
        mesh.receiveShadow = true; mesh.name = kind === 2 ? 'kula bananas' : 'kula areca';
        c.meshes.push([mesh, kind]); group.add(mesh);
      }
      out.push(c);
    }
    this.group.add(group);
    return { k, group, cells: out, near: 0 };
  }

  /** How many palms and bananas are standing (for testing). */
  stats() { let palms = 0, bananas = 0; for (const b of this.built.values()) for (const c of b.cells) for (const [m, kind] of c.meshes) { if (kind === 2) bananas += m.count; else palms += m.count; } return { plantations: this.built.size, palms, bananas }; }
}
