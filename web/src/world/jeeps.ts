// The jeep ride from Collem to Dudhsagar (the user's photos, 23 Dec 2026): the long white and silver jeeps, red with
// the track's mud, on the real forest road (tools/build_jeeptrack.py, from OpenStreetMap), through the river at the
// sanctuary's gate and three more fords. Board one at either stand and ride the whole way, or get off where you like.
// The road runs over several pieces of Goa, so all of this stands in the game's own metres and asks for the ground as
// the land streams in.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCar } from '../entities/cars';
import { headlights } from '../entities/drive';
import { T } from './data';

type P2 = [number, number];
interface Ford { s: number; kind: 'river' | 'stream'; line: P2[]; half: number; y: number; made: boolean }
interface Jeep { obj: THREE.Group; s: number; dir: 1 | -1; v: number; parked: number | null; wet: number; sink: number; ph: number; wake?: THREE.Mesh }

const PACE = 13, WADE = 4.5, RIDE = 20, SEE = 900;

/** A long jeep, its lower half red with mud, with the yellow plates of a hired car and the sanctuary's round pass. */
function jeep(col: number, seed: number): THREE.Group {
  const { obj } = buildCar('trax', col, 'rental'), body = obj.children[0] as THREE.Mesh, g = body.geometry as THREE.BufferGeometry, p = g.attributes.position, c = g.attributes.color as THREE.BufferAttribute;
  const mud = new THREE.Color(0x9a4f22);
  for (let i = 0; i < p.count; i++) {
    const n = Math.sin(p.getX(i) * 7.3 + seed) * Math.sin(p.getZ(i) * 5.1 + p.getX(i) * 2.2 + seed * 3) * 0.16, k = Math.max(0, Math.min(1, (0.98 + n - p.getY(i)) / 0.6)) * 0.72;
    c.setXYZ(i, c.getX(i) + (mud.r - c.getX(i)) * k, c.getY(i) + (mud.g - c.getY(i)) * k, c.getZ(i) + (mud.b - c.getZ(i)) * k);
  }
  const bits: THREE.BufferGeometry[] = [], box = (l: number, h: number, w: number, x: number, y: number, z: number, hex: number) => {
    const b = new THREE.BoxGeometry(l, h, w).translate(x, y, z).toNonIndexed(), cc = new THREE.Color(hex), a = new Float32Array(b.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = cc.r; a[i + 1] = cc.g; a[i + 2] = cc.b; } b.setAttribute('color', new THREE.BufferAttribute(a, 3)); b.deleteAttribute('uv'); bits.push(b);
  };
  const L = 4.6 / 2;
  box(0.03, 0.13, 0.5, L + 0.05, 0.62, 0, 0xf0b81a); box(0.03, 0.13, 0.5, -L - 0.03, 0.55, -0.5, 0xf0b81a);   // yellow plates
  for (const y of [0.86, 0.95, 1.04]) box(0.03, 0.035, 0.86, L + 0.03, y, 0, 0x2a2b2e);                      // the grille's bars
  for (const z of [-0.6, 0.6]) { box(0.03, 0.27, 0.42, L - 0.01, 1.0, z, 0x26282b); box(0.05, 0.19, 0.31, L + 0.02, 1.0, z, 0xe9ecec); }   // the lamps in their dark frames
  box(0.02, 0.1, 0.9, L * 0.44, 1.86, 0, 0xd8641c); box(0.02, 0.13, 0.13, L * 0.46, 1.8, -0.62, 0xd9e23a);   // the banner and the round pass on the windscreen
  box(0.12, 0.12, 1.7, L + 0.08, 0.5, 0, 0x8d9094);                                                             // the front bumper
  for (const z of [-0.5, 0.5]) box(1.5, 0.04, 0.05, -0.5, 2.03, z, 0x9a9da0);                                   // ribs along the roof
  const m = new THREE.Mesh(mergeGeometries(bits)!, body.material); obj.add(m);
  return obj;
}

const GLSL = `
float jh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float jn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(jh(i), jh(i + vec2(1, 0)), f.x), mix(jh(i + vec2(0, 1)), jh(i + vec2(1, 1)), f.x), f.y); }
// a pebble's roundness (0 in the gaps, 1 on top) and its own number
vec2 peb(vec2 p) { vec2 i = floor(p), f = fract(p), id = i; float a = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = i + o; float g = jh(c + 5.0) * 3.14, sz = 0.36 + 0.26 * jh(c + 77.0); vec2 q = o + 0.2 + 0.6 * vec2(jh(c), jh(c + 31.0)) - f; q = vec2(q.x * cos(g) - q.y * sin(g), (q.x * sin(g) + q.y * cos(g)) * 1.35) / sz; float d = dot(q, q); if (d < a) { a = d; id = c; } } return vec2(smoothstep(1.15, 0.25, a), jh(id + 13.0)); }
`;
/** A ford's bed and banks (kind 0) and the water over it (kind 1). `aF`: across the stream (-1 to 1 at the water's edge), how far
 *  the point lies from the wheels' line along it (metres), and 1 for a river. */
function fordMaterial(water: boolean, time: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: water ? -6 : -4, polygonOffsetUnits: water ? -6 : -4 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = time;
    sh.vertexShader = 'attribute vec3 aF; varying vec3 vF; varying vec3 vJw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vJw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vF; varying vec3 vJw; uniform float uT;\n${GLSL}` + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + (water ? `
      float a = abs(vF.x), n = jn(vJw.xz * 0.5), e = smoothstep(1.0, 0.8, a + (n - 0.5) * 0.24) * smoothstep(66.0, 48.0, abs(vF.y));
      float rip = jn(vec2(vF.x * 9.0 + n * 2.0, vF.y * 0.55 - uT * 1.1)) * 0.6 + jn(vec2(vF.x * 21.0, vF.y * 1.5 - uT * 1.7)) * 0.4;
      float deep = smoothstep(1.0, 0.25, a);
      vec2 pb = peb(vJw.xz * 2.6); float far = smoothstep(18.0, 70.0, length(cameraPosition - vJw));
      vec3 bed = mix(vec3(0.05, 0.04, 0.022), mix(vec3(0.15, 0.115, 0.065), vec3(0.09, 0.085, 0.07), pb.y), mix(pb.x, 0.55, far));
      vec3 w = mix(bed, mix(vec3(0.060, 0.075, 0.035), vec3(0.035, 0.055, 0.032), vF.z), smoothstep(0.95, 0.45, a) * 0.88);
      float mud = smoothstep(-3.0, 4.0, vF.y) * smoothstep(34.0, 6.0, vF.y) * (0.55 + 0.45 * n) * (1.0 - vF.z * 0.6);   // the red mud the wheels stir up, drifting downstream
      w = mix(w, vec3(0.40, 0.165, 0.028), mud * 0.8);
      // ripples tilt the surface: the sky in some, the dark trees in others, and the sun's glitter
      vec3 vd = normalize(cameraPosition - vJw); float fr = pow(1.0 - clamp(vd.y, 0.0, 1.0), 2.2), tilt = jn(vec2(vF.x * 14.0 + n * 3.0, vF.y * 1.3 - uT * 1.6)) - jn(vec2(vF.x * 14.0 + 0.6 + n * 3.0, vF.y * 1.3 + 0.35 - uT * 1.6));
      vec3 sky = mix(vec3(0.045, 0.075, 0.035), vec3(0.30, 0.43, 0.60), smoothstep(-0.16, 0.14, tilt + (n - 0.5) * 0.25));
      w = mix(w, sky, clamp(0.08 + fr * 0.62, 0.0, 0.66) * (1.0 - mud * 0.35));
      w += vec3(0.9, 0.88, 0.8) * smoothstep(0.27, 0.38, tilt) * 0.30 + smoothstep(0.80, 0.95, rip) * 0.16;
      diffuseColor = vec4(w, e * mix(0.72, 0.94, deep));` : `
      float a = abs(vF.x), n = jn(vJw.xz * 0.33), n2 = jn(vJw.xz * 1.7), ed = a + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.16;
      vec2 p = peb(vJw.xz * 3.1), q = peb(vJw.xz * 1.15 + 9.0); float far = smoothstep(18.0, 75.0, length(cameraPosition - vJw)), big = step(0.55, q.y) * q.x;
      vec3 tone = mix(vec3(0.27, 0.215, 0.155), vec3(0.14, 0.135, 0.13), mix(p.y, q.y, big));
      vec3 st = mix(vec3(0.11, 0.070, 0.040), tone * (0.75 + 0.45 * mix(p.x, 1.0, big)), max(mix(p.x, 0.62, far), big));   // round river pebbles in red silt
      vec3 earth = mix(vec3(0.36, 0.145, 0.055), vec3(0.27, 0.105, 0.04), n2);
      float trk = smoothstep(7.0, 2.5, abs(vF.y));   // the wheels have worn the pebbles down to red earth
      vec3 c = mix(st, earth, max(trk * 0.85, smoothstep(0.55, 0.8, n) * 0.4));
      c *= mix(0.62, 1.0, smoothstep(0.95, 1.25, a));    // wet by the water
      diffuseColor = vec4(c, smoothstep(2.35, 1.75, ed) * smoothstep(62.0, 44.0, abs(vF.y)));`));
  };
  m.customProgramCacheKey = () => 'ford-' + water; return m;
}

/** The foam round a wading jeep: a bow wave and two trails spreading behind it (the jeep runs along +x). */
function wakeShape() { return new THREE.PlaneGeometry(17, 9).rotateX(-Math.PI / 2).translate(-3.2, 0, 0); }
function wakeMaterial(time: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = time; sh.vertexShader = 'varying vec2 vWk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWk = position.xz;');
    sh.fragmentShader = `varying vec2 vWk; uniform float uT;\n${GLSL}` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = vWk; float a = abs(p.y), back = max(0.0, 3.6 - p.x), arm = 1.35 + back * 0.20;
      float n = jn(vec2(p.x * 1.6 + uT * 5.0, p.y * 3.2)) * 0.6 + jn(vec2(p.x * 4.5 + uT * 8.0, p.y * 7.0)) * 0.4;
      float edge = smoothstep(0.75, 0.0, abs(a - arm)) * smoothstep(12.5, 1.0, back) * step(p.x, 4.4);
      float bow = smoothstep(1.3, 0.0, abs(length(vec2(p.x - 2.4, p.y * 0.95)) - 1.75)) * smoothstep(1.6, 3.2, p.x);
      float churn = smoothstep(1.5, 0.4, a) * smoothstep(9.0, 3.0, back) * step(p.x, -2.0) * 0.6;
      diffuseColor = vec4(vec3(0.66, 0.67, 0.64), clamp((edge + bow + churn) * smoothstep(0.32, 0.72, n) * 1.15, 0.0, 0.9));`);
  };
  m.customProgramCacheKey = () => 'jeep-wake'; return m;
}

export class Jeeps {
  readonly group = new THREE.Group();
  riding: Jeep | null = null;
  /** You got off (or the ride ended at a stand): where, and whether it was the end of the road. */
  onOff: (x: number, z: number, end: 0 | 1 | null) => void = () => {};
  /** A line to say while riding. */
  onSay: (line: string) => void = () => {};
  readonly list: Jeep[] = [];
  private line: P2[] = []; private S: number[] = []; private fords: Ford[] = []; private slots: [number, number, number][][] = [[], []];
  private time = { value: 0 }; private box: [number, number, number, number] = [0, 0, 0, 0]; private gate: THREE.Group | null = null; private said = new Set<string>();
  private drops: { p: Float32Array; v: Float32Array; life: Float32Array; pts: THREE.Points; at: number } | null = null; private wakeGeo?: THREE.BufferGeometry; private wakeMat?: THREE.Material; private bedMat?: THREE.Material; private waterMat?: THREE.Material;

  constructor(private ground: (x: number, z: number) => number | null) { this.group.name = 'jeep ride'; }

  async load(d: { centre: [number, number]; W: number; H: number; kxLat?: number }) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}data/goa/jeeptrack.json`); if (!r.ok) return;
      const raw = await r.json() as { line: P2[]; fords: { s: number; kind: 'river' | 'stream'; line: P2[] }[]; park: P2[]; stand: P2 };
      const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180);
      const to = ([la, lo]: P2): P2 => [(lo - clon) * kx + d.W * T / 2, (clat - la) * 110540 + d.H * T / 2];
      const line = raw.line.map(to); this.S = [0]; for (let i = 1; i < line.length; i++) this.S.push(this.S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      const k = this.S[this.S.length - 1];
      this.fords = raw.fords.map(f => ({ s: f.s, kind: f.kind, line: f.line.map(to), half: f.kind === 'river' ? 9 : 5.5, y: 0, made: false }));
      for (const f of this.fords) { let best = 1e9, at = f.s; const m = this.mid(f); for (let s = Math.max(0, f.s - 80); s < Math.min(k, f.s + 80); s += 1) { const [x, z] = this.atOn(line, s), q = Math.hypot(x - m[0], z - m[1]); if (q < best) { best = q; at = s; } } f.s = at; }
      this.line = line;
      this.box = line.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)] as [number, number, number, number], [1e9, 1e9, -1e9, -1e9] as [number, number, number, number]);
      // where they wait: in the village beside the road, at the falls in rows on the stand
      const park = raw.park.map(to), cx = park.reduce((a, q) => a + q[0], 0) / park.length, cz = park.reduce((a, q) => a + q[1], 0) / park.length;
      for (const [dx, dz] of [[-9, -11], [-4, -11], [1, -11], [6, -11], [-9, 6], [-4, 6]]) this.slots[1].push([cx + dx, cz + dz, Math.PI / 2 + (dz < 0 ? 0 : Math.PI)]);
      const [ax, az, ah] = this.at(22); for (let i = 0; i < 5; i++) { const nx = -Math.sin(ah), nz = Math.cos(ah), u = (i - 2) * 9; this.slots[0].push([ax + Math.cos(ah) * u + nx * 6.5, az + Math.sin(ah) * u + nz * 6.5, ah]); }
      const COL = [0xf0efea, 0xc3c6c9, 0xf0efea, 0xb4b8bb, 0xe6e4dc, 0xcfd1d2]; let n = 0, lamps: THREE.Group | null = null;
      const add = (s: number, dir: 1 | -1, parked: number | null) => { const obj = jeep(COL[n % COL.length], n * 1.7); obj.visible = false; if (lamps) obj.add(lamps.clone()); else lamps = headlights(obj); this.group.add(obj); this.list.push({ obj, s, dir, v: 0, parked, wet: 0, sink: 0, ph: n * 2.1 }); n++; };
      for (let e = 0; e < 2; e++) for (let i = 0; i < this.slots[e].length; i++) add(i, e ? -1 : 1, e);
      for (let i = 0; i < 9; i++) { const s = (i + 0.4) / 9 * k; add(s, i % 2 ? 1 : -1, null); if (i % 3 === 0) add(Math.min(k - 5, s + 16), i % 2 ? 1 : -1, null); }   // some in pairs, one behind the other
    } catch { /* no jeeps today */ }
  }
  private mid(f: Ford): P2 { const L = f.line; let len = 0; const S = [0]; for (let i = 1; i < L.length; i++) S.push(len += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return this.along(L, S, Math.min(70, len / 2 + (len > 130 ? 0 : 0))); }
  private along(L: P2[], S: number[], s: number): P2 { let i = 1; while (i < L.length - 1 && S[i] < s) i++; const l = S[i] - S[i - 1] || 1, t = Math.max(0, Math.min(1, (s - S[i - 1]) / l)); return [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * t, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t]; }
  private atOn(L: P2[], s: number): P2 { return this.along(L, this.S, s); }
  get length() { return this.S[this.S.length - 1] ?? 0; }
  /** The road at `s` metres from the village: x, z and the way it runs (corners rounded off). */
  at(s: number): [number, number, number] {
    const L = this.line.length ? this.line : [[0, 0], [1, 0]] as P2[], k = this.length, a = this.along(L, this.S, Math.max(0, s - 5)), b = this.along(L, this.S, Math.min(k, s + 5)), m = this.along(L, this.S, s);
    return [m[0] * 0.5 + (a[0] + b[0]) * 0.25, m[1] * 0.5 + (a[1] + b[1]) * 0.25, Math.atan2(b[1] - a[1], b[0] - a[0])];
  }

  /** The bed, banks, stones and water of a ford, once its ground has come. */
  private makeFord(f: Ford) {
    const L = f.line, S = [0]; for (let i = 1; i < L.length; i++) S.push(S[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
    const [cx, cz] = this.at(f.s), len = S[S.length - 1]; let mid = 0, bd = 1e9; for (let s = 0; s <= len; s++) { const [x, z] = this.along(L, S, s), q = Math.hypot(x - cx, z - cz); if (q < bd) { bd = q; mid = s; } }
    const row = (s: number): [P2, P2] => { const a = this.along(L, S, Math.max(0, s - 7)), b = this.along(L, S, Math.min(len, s + 7)), m = this.along(L, S, s), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [[m[0] * 0.4 + (a[0] + b[0]) * 0.3, m[1] * 0.4 + (a[1] + b[1]) * 0.3], [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]]; };
    for (const s of [0, mid, len]) { const [[x, z]] = row(s); if (this.ground(x, z) === null) return; }
    f.made = true; const g = (x: number, z: number) => this.ground(x, z) ?? 0;
    const strip = (reach: number, across: number, lift: (u: number, x: number, z: number, low: number) => number, mat: THREE.Material, order: number) => {
      const P: number[] = [], F: number[] = [], I: number[] = [], n = Math.ceil(len / 2.5);
      for (let i = 0; i <= n; i++) {
        const s = i / n * len, [[mx, mz], [nx, nz]] = row(s); let low = 1e9; for (let k = -2; k <= 2; k++) low = Math.min(low, g(mx + nx * f.half * k / 2, mz + nz * f.half * k / 2));
        for (let k = 0; k <= across; k++) { const u = (k / across * 2 - 1) * reach, x = mx + nx * u * f.half, z = mz + nz * u * f.half; P.push(x, lift(u, x, z, low), z); F.push(u, s - mid, f.kind === 'river' ? 1 : 0); if (i < n && k < across) { const a = i * (across + 1) + k; I.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1); } }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aF', new THREE.Float32BufferAttribute(F, 3)); geo.setIndex(I); geo.computeVertexNormals();
      if (geo.attributes.normal.getY(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; geo.setIndex(I); geo.computeVertexNormals(); }
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = order; m.name = 'ford'; this.group.add(m);
    };
    strip(2.4, 14, (_u, x, z) => g(x, z) + 0.12, this.bedMat ??= fordMaterial(false, this.time), 5);
    strip(1, 8, (_u, x, z) => g(x, z) + 0.42, this.waterMat ??= fordMaterial(true, this.time), 6);   // (laid along the bed, half a metre deep)
    f.y = 0.42;
    // stones along the banks and a few in the water, clear of the wheels
    let sd = Math.round(f.s) + 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, N = f.kind === 'river' ? 130 : 110, geo = new THREE.IcosahedronGeometry(1, 1); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 5 + p.getY(i) * 3) * Math.cos(p.getZ(i) * 4); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.62, p.getZ(i) * k); } geo.computeVertexNormals(); }
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), N), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); let k = 0;
    for (let tries = 0; k < N && tries < 900; tries++) {
      const s = rnd() * len, side = rnd() < 0.5 ? -1 : 1, u = side * (rnd() < 0.12 ? rnd() * 0.8 : 0.95 + rnd() * rnd() * 1.1), [[mx, mz], [nx, nz]] = row(s), x = mx + nx * u * f.half, z = mz + nz * u * f.half; if (Math.abs(s - mid) < 7 || this.offRoad(x, z, f.s) < 5.5) continue;
      const r = 0.25 + rnd() * rnd() * rnd() * 2.1; M.compose(new THREE.Vector3(x, g(x, z) + r * 0.2, z), q.setFromEuler(e.set(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5)), new THREE.Vector3(r * (0.8 + rnd() * 0.5), r, r)); im.setMatrixAt(k, M);
      im.setColorAt(k++, c.setHex([0x3c3b38, 0x4a4640, 0x5d5245, 0x6e5236, 0x35373a][Math.floor(rnd() * 5)]));
    }
    im.count = k; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
  }
  /** How far (x, z) is from the road near `s`. */
  private offRoad(x: number, z: number, s: number) { let b = 1e9; for (let q = s - 45; q <= s + 45; q += 3) { const [a, c] = this.at(q); b = Math.min(b, Math.hypot(a - x, c - z)); } return b; }

  /** The sanctuary's gate: two posts and the green and red board over the track, a little way up from the river. */
  private makeGate() {
    const f = this.fords[0]; if (!f) return; const s = f.s + 46, [x, z, h] = this.at(s), y = this.ground(x, z); if (y === null) return;
    const g = new THREE.Group(), mat = (c: number) => new THREE.MeshLambertMaterial({ color: c }), post = new THREE.BoxGeometry(0.5, 7.6, 0.5).translate(0, 3.8, 0);
    for (const u of [-5, 5]) { const p = new THREE.Mesh(post, mat(0x8f8f88)); p.position.z = u; p.castShadow = true; g.add(p); }
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 200; const c = cv.getContext('2d')!;
    c.fillStyle = '#1d4a3c'; c.fillRect(0, 0, 1024, 104); c.fillStyle = '#a8202c'; c.fillRect(0, 104, 1024, 96); c.fillStyle = '#f4f1e6'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 64px Arial, sans-serif'; c.fillText('BHAGWAN MAHAVIR SANCTUARY', 512, 55, 980); c.font = '700 58px Arial, sans-serif'; c.fillText('AND MOLLEM NATIONAL PARK', 512, 154, 980);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const face = new THREE.MeshLambertMaterial({ map: tex }), edge = mat(0x4a4a46);
    const b = new THREE.Mesh(new THREE.BoxGeometry(11, 2.15, 0.18), [edge, edge, edge, edge, face, face]); b.position.y = 6.7; b.rotation.y = Math.PI / 2; b.castShadow = true; g.add(b);
    g.position.set(x, y - 0.2, z); g.rotation.y = -h; this.group.add(g); this.gate = g;
  }

  /** Drops thrown up by the wheels. */
  private splash(x: number, y: number, z: number, hx: number, hz: number, v: number) {
    const N = 1500; let d = this.drops;
    if (!d) {
      const p = new Float32Array(N * 3).fill(-999), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d')!, gr = c.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.3, map: new THREE.CanvasTexture(cv), color: 0xeef0ea, transparent: true, depthWrite: false })); pts.frustumCulled = false; pts.renderOrder = 7; this.group.add(pts);
      d = this.drops = { p, v: new Float32Array(N * 3), life: new Float32Array(N), pts, at: 0 };
    }
    for (let k = 0; k < 16; k++) {
      const i = d.at = (d.at + 1) % N, side = k % 2 ? 1 : -1, r = Math.random();
      d.p[i * 3] = x + hx * (2.4 - r * 1.6) - hz * side * 1.5; d.p[i * 3 + 1] = y + 0.1; d.p[i * 3 + 2] = z + hz * (2.4 - r * 1.6) + hx * side * 1.5;
      const out = (0.6 + Math.random() * 3.2) * v / WADE; d.v[i * 3] = -hz * side * out + hx * v * 0.5; d.v[i * 3 + 1] = (0.5 + Math.random() * Math.random() * 4.2) * v / WADE; d.v[i * 3 + 2] = hx * side * out + hz * v * 0.5; d.life[i] = 0.35 + Math.random() * 0.6;
    }
  }

  /** The jeep you can board near (x, z), standing or creeping past, if any. */
  near(x: number, z: number, r = 16): Jeep | null { let b: Jeep | null = null, bd = r; if (!this.line.length || this.riding) return null; for (const j of this.list) if (j.obj.visible) { const q = Math.hypot(j.obj.position.x - x, j.obj.position.z - z); if (q < bd) { bd = q; b = j; } } return b; }
  board(j: Jeep) { if (j.parked !== null) { j.s = j.parked ? this.length - 8 : 30; j.dir = j.parked ? -1 : 1; j.parked = null; } this.riding = j; this.said.clear(); }
  off(end: 0 | 1 | null = null) { const j = this.riding; if (!j) return; this.riding = null; const h = j.obj.rotation.y; this.onOff(j.obj.position.x + Math.sin(-h) * 4, j.obj.position.z - Math.cos(-h) * 4, end); }
  hold(): { x: number; z: number; y: number; heading: number } | null { const j = this.riding; if (!j) return null; const [, , h] = this.at(j.s); return { x: j.obj.position.x, z: j.obj.position.z, y: j.obj.position.y + 2.6, heading: j.dir > 0 ? h : h + Math.PI }; }

  update(dt: number, px: number, pz: number, dark = 0) {
    const b = this.box; this.group.visible = !!this.line.length && px > b[0] - 1500 && px < b[2] + 1500 && pz > b[1] - 1500 && pz < b[3] + 1500; if (!this.group.visible) return;
    this.time.value += dt; const k = this.length;
    for (const f of this.fords) if (!f.made) { const [x, z] = this.at(f.s); if (Math.hypot(x - px, z - pz) < SEE) this.makeFord(f); }
    if (!this.gate && this.fords[0]) { const [x, z] = this.at(this.fords[0].s); if (Math.hypot(x - px, z - pz) < SEE) this.makeGate(); }
    for (const j of this.list) {
      let x: number, z: number, h: number;
      if (j.parked !== null) { [x, z, h] = this.slots[j.parked][j.s] ?? this.slots[j.parked][0]; }
      else {
        let near = 1e9; for (const f of this.fords) near = Math.min(near, Math.abs(f.s - j.s) - f.half); const mine = j === this.riding, want = near < 4 ? WADE : near < 40 ? WADE + (near - 4) / 36 * ((mine ? RIDE : PACE) - WADE) : mine ? RIDE : PACE;
        let bend = 0; { const a = this.at(j.s)[2], c = this.at(j.s + j.dir * 14)[2]; bend = Math.abs(Math.atan2(Math.sin(c - a), Math.cos(c - a))); }
        const aim = Math.min(want, Math.max(4.5, (mine ? RIDE : PACE) * (1 - bend * 0.75))); j.v += Math.max(-7 * dt, Math.min(3.2 * dt, aim - j.v)); j.s += j.dir * j.v * dt; j.wet = near < 0 ? 1 : 0; j.sink += (j.wet - j.sink) * Math.min(1, dt * 2.5);
        if (j.s < 24 || j.s > k - 6) {
          const end: 0 | 1 = j.s < 24 ? 0 : 1; j.s = Math.max(24, Math.min(k - 6, j.s));
          if (mine) this.off(end); j.dir = end ? -1 : 1; j.v = 0;
        }
        [x, z, h] = this.at(j.s); const nx = -Math.sin(h), nz = Math.cos(h), keep = -j.dir * 1.9; x += nx * keep; z += nz * keep; if (j.dir < 0) h += Math.PI;   // (they keep left, as all of India does)
      }
      const away = Math.hypot(x - px, z - pz), y = away < SEE ? this.ground(x, z) : null; j.obj.visible = y !== null; if (y === null) { j.obj.position.set(x, j.obj.position.y, z); continue; }
      const hx = Math.cos(h), hz = Math.sin(h), G = (a: number, c: number) => this.ground(x + hx * a - hz * c, z + hz * a + hx * c) ?? y, f1 = G(2.4, 0), f0 = G(-2.4, 0), l1 = G(0, 1.3), l0 = G(0, -1.3), t = this.time.value * (1.4 + j.v * 0.5) + j.ph, shake = Math.min(1, j.v / 8);
      j.obj.rotation.set(0, -h, 0, 'YXZ'); j.obj.rotation.z = Math.atan2(f1 - f0, 4.8) + Math.sin(t * 1.9) * 0.022 * shake; j.obj.rotation.x = -Math.atan2(l1 - l0, 2.6) + Math.sin(t * 1.3 + 1) * 0.03 * shake;
      j.obj.position.set(x, (f1 + f0) / 2 + 0.06 - j.sink * 0.34 + Math.abs(Math.sin(t * 1.6)) * 0.06 * shake, z);
      { const lit = j.obj.getObjectByName('headlights'); if (lit) lit.visible = dark > 0.35 && j.parked === null; }
      if (j.sink > 0.05 && away < 400) { if (!j.wake) { const m = new THREE.Mesh(this.wakeGeo ??= wakeShape(), this.wakeMat ??= wakeMaterial(this.time)); m.renderOrder = 7; this.group.add(m); j.wake = m; } j.wake.visible = true; j.wake.position.set(x, 0, z); j.wake.rotation.y = -h; j.wake.position.y = y + 0.5; j.wake.scale.setScalar(0.5 + j.sink * 0.5); } else if (j.wake) j.wake.visible = false;
      if (j.wet && away < 260 && dt > 0) this.splash(x, y + 0.42, z, hx, hz, Math.max(2, j.v));
    }
    const d = this.drops; if (d) { for (let i = 0; i < d.life.length; i++) if (d.life[i] > 0) { d.life[i] -= dt; d.v[i * 3 + 1] -= 7 * dt; for (let a = 0; a < 3; a++) d.p[i * 3 + a] += d.v[i * 3 + a] * dt; if (d.life[i] <= 0) d.p[i * 3 + 1] = -999; } d.pts.geometry.attributes.position.needsUpdate = true; (d.pts.material as THREE.PointsMaterial).color.setScalar(0.93 * (1 - 0.78 * dark)); }
    const r = this.riding; if (r) for (const [i, f] of this.fords.entries()) if ((f.s - r.s) * r.dir > 0 && (f.s - r.s) * r.dir < 60 && !this.said.has('f' + i)) { this.said.add('f' + i); this.onSay(['The Dudhsagar river, by the sanctuary gate. Feet up, patrao!', 'The river again. Hold tight, patrao, it is all stones below.', 'A small stream. Windows up, no?', 'One more stream. Red water everywhere!'][i] ?? 'Water ahead. Hold on, patrao!'); }
  }
}
