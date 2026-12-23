// Dudhsagar Falls, from the user's photographs and the measured ground (world/patch.ts, tools/build_dudhsagar.py): the
// bare rock face, the strands of white water where they really run, the green pool behind the railway viaduct, the viaduct
// itself, the last fall into the swimming pool, its boulders, the swimmers in red life jackets, and the mist.
// After the monsoon (October to December): plenty of water, and the jeeps are running.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ground } from './data';
import { waterTime } from './terrain';

const hsh = (a: number) => { const s = Math.sin(a * 91.7) * 43758.5; return s - Math.floor(s); };
const NOISE = `float dh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float dn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dh(i), dh(i + vec2(1, 0)), f.x), mix(dh(i + vec2(0, 1)), dh(i + vec2(1, 1)), f.x), f.y); }
`;

/** Bare basalt: warm grey-brown, cracked and stained, near black where it is wet, green with moss at its edges. Works on
 *  any mesh with `aRock` (wet, moss); the relief finer than the mesh is in the shading. */
function rockMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 aRock; varying vec2 vRk; varying vec3 vRw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRk = aRock; vRw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec2 vRk; varying vec3 vRw;\n' + NOISE + `
float crack(vec2 p) {   // 0 in the joint between two blocks, 1 inside one
  vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = o + vec2(dh(i + o), dh(i + o + 71.0)) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return smoothstep(0.0, 0.16, sqrt(d2) - sqrt(d1));
}
float relief(vec3 w) {   // height of the small relief: slabs split by cracks that run down and across the face
  vec2 a = vec2(w.x + w.y * 0.2, (w.z - w.y) * 0.75), b = a + (vec2(dn(a * 0.11), dn(a * 0.11 + 40.0)) - 0.5) * 9.0;
  float some = smoothstep(0.35, 0.65, dn(a * 0.045 + 90.0));   // split into blocks in places, in others one smooth slab
  return mix(1.0, crack(b * vec2(0.12, 0.05)), 0.75) * 0.5 + mix(1.0, crack(b * vec2(0.34, 0.17) + 17.0), some * 0.8) * 0.3 + dn(b * vec2(1.1, 0.45)) * 0.34 + dn(a * 2.6) * 0.16;
}
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float rpx = length(fwidth(vRw)), rf = 1.0 - smoothstep(0.6, 3.0, rpx), rel = relief(vRw);
        vec2 ra = vec2(vRw.x + vRw.y * 0.2, (vRw.z - vRw.y) * 0.75);
        vec3 dry = mix(vec3(0.105, 0.088, 0.078), vec3(0.185, 0.158, 0.138), dn(ra * 0.07 + 5.0));
        dry = mix(dry, vec3(0.215, 0.125, 0.07), smoothstep(0.55, 0.85, dn(ra * vec2(0.13, 0.035) + 60.0)) * 0.5);      // rust-brown stains running down
        vec3 wetc = mix(vec3(0.022, 0.023, 0.027), vec3(0.055, 0.053, 0.055), dn(ra * 0.3));
        vec3 rc = mix(dry, wetc, clamp(vRk.x * 1.15 - 0.1 + (dn(ra * 0.2) - 0.5) * 0.3, 0.0, 0.92));
        rc *= mix(0.92, 0.55 + 0.45 * rel, rf);
        rc = mix(rc, mix(vec3(0.045, 0.085, 0.016), vec3(0.13, 0.18, 0.035), dn(ra * 0.5) * 0.6 + dn(ra * 2.2) * 0.4), smoothstep(0.25, 0.75, vRk.y + (dn(ra * 0.25 + 9.0) - 0.5) * 0.7));
        diffuseColor.rgb = rc;`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float hx = dFdx(rel), hy = dFdy(rel); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); normal = normalize(abs(dt) * normal - 1.3 * rf * sign(dt) * (hx * r1 + hy * r2)); }`);
  };
  m.customProgramCacheKey = () => 'dudh-rock'; return m;
}

/** Falling water: long threads pulled down the face, torn at its edges and by the rock under it, thinner in places.
 *  `aFall`: across (-1..1), metres along, how full, half-width. */
function fallMaterial(veil: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: veil ? -6 : -3 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'attribute vec4 aFall; varying vec4 vF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = aFall;');
    sh.fragmentShader = 'uniform float uTime; varying vec4 vF;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float am = vF.x * vF.w, s = vF.y, full = vF.z;                              // metres across, metres along
        float bend = (dn(vec2(am * 0.05, s * 0.02)) - 0.5) * 8.0, x = am + bend;
        float t1 = dn(vec2(x * 0.55, s * 0.045 - uTime * 0.62)), t2 = dn(vec2(x * 1.7 + 3.0, s * 0.10 - uTime * 1.35)), t3 = dn(vec2(x * 4.6 + 9.0, s * 0.30 - uTime * 3.6));
        float fpx = fwidth(am); t3 = mix(t3, 0.5, smoothstep(0.10, 0.35, fpx)); t2 = mix(t2, 0.5, smoothstep(0.3, 1.0, fpx));
        float ropes = t1 * 0.42 + t2 * 0.36 + t3 * 0.22;
        float still = dn(vec2(x * 0.21 + 7.0, s * 0.016)) * 0.6 + dn(vec2(x * 0.62 + 21.0, s * 0.04)) * 0.4;   // where rock stands through it: it does not move
        float ed = (1.0 - abs(vF.x)) * vF.w, torn = smoothstep(0.0, 1.6 + vF.w * 0.10, ed + (dn(vec2(s * 0.13, x * 0.4)) - 0.62) * (1.2 + vF.w * 0.16));
        float cut = 0.60 - full * 0.34, body = smoothstep(cut - 0.07, cut + 0.13, ropes * 0.42 + still * 0.58) * smoothstep(0.0, 0.12, full);
        float lit = smoothstep(0.30, 0.68, ropes);
        diffuseColor.rgb = mix(vec3(0.27, 0.33, 0.37), vec3(0.60, 0.63, 0.645), lit);
        diffuseColor.a = torn * body * ${veil ? 'smoothstep(0.50, 0.74, ropes) * 0.8' : '(0.62 + 0.38 * lit)'};
        if (diffuseColor.a < 0.01) discard;`).replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, diffuseColor.rgb * dot(outgoingLight, vec3(0.333)) / max(0.2, dot(diffuseColor.rgb, vec3(0.333))), 0.35);   // spray scatters the light: no hard shade on it
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'dudh-fall' + veil; return m;
}

/** A still, deep green pool (photographs 2, 6 and 9), rippled, white where the fall strikes it. */
function poolMaterial(hit: [number, number, number][], col: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: col });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime; sh.uniforms.uHit = { value: hit.map(h => new THREE.Vector3(...h)) };
    sh.vertexShader = 'varying vec3 vPw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = `uniform float uTime; uniform vec3 uHit[${hit.length}]; varying vec3 vPw;\n` + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vPw.xz; float hd = 1e3; for (int i = 0; i < ${hit.length}; i++) hd = min(hd, length(q - uHit[i].xy) - uHit[i].z);
        float r = dn(q * 0.8 + uTime * 0.35) * 0.5 + dn(q * 2.1 - uTime * 0.5) * 0.5, ring = sin(hd * 1.5 - uTime * 3.0) * exp(-max(hd, 0.0) * 0.12);
        vec3 V = normalize(cameraPosition - vPw); float fr = pow(1.0 - max(V.y, 0.0), 3.0);
        diffuseColor.rgb *= 0.82 + 0.3 * r + 0.10 * ring;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.19, 0.16), fr * 0.5 + smoothstep(0.66, 0.82, r) * 0.25);     // the sky and the bright rock in it
        float foam = 1.0 - smoothstep(-3.0, 3.5, hd + (dn(q * 0.5 + uTime * 0.3) - 0.5) * 7.0); foam = max(foam, (1.0 - smoothstep(2.0, 16.0, hd)) * smoothstep(0.50, 0.80, dn(q * 0.9 - uTime * 0.2) * 0.45 + dn(q * 2.6 + uTime * 0.25) * 0.55) * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.81), foam * 0.9);`);
  };
  m.customProgramCacheKey = () => 'dudh-pool' + hit.length; return m;
}

function mistTexture(): THREE.Texture {   // a torn wisp, not a round ball
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!;
  for (let k = 0; k < 60; k++) { const a = hsh(k) * 6.28, r = Math.pow(hsh(k * 3.1), 0.7) * 38, R = 10 + hsh(k * 5.7) * 16, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r * 0.75, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,255,255,0.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Dudhsagar {
  readonly group = new THREE.Group();
  private mist: { s: THREE.Sprite; at: THREE.Vector3; r: number; up: number; a: number; k: number }[] = [];
  private people: { m: THREE.InstancedMesh; at: number[][] } | null = null;

  /** Where the falls are on this ground (its metres), or null: the patch is not here. */
  static at(g: Ground): { x: number; z: number } | null { return g.patch ? { x: g.patch.ox + 4200, z: g.patch.oz + 1950 } : null; }

  constructor(private g: Ground) {
    this.group.name = 'dudhsagar falls'; const P = g.patch!, { m } = P.raw, ox = P.ox, oz = P.oz;
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast = false) => { const q = new THREE.Mesh(geo, mat); q.name = name; q.receiveShadow = true; q.castShadow = cast; this.group.add(q); return q; };
    const rockMat = rockMaterial();

    // ---- the rock face, every 2 m, where it is bare
    { const pos: number[] = [], ar: number[] = [], idx: number[] = [], id = new Int32Array(m.nx * m.nz).fill(-1), { rock, wet, moss } = P.raw;
      const use = (k: number) => rock[k] > 8;
      const v = (i: number, j: number) => { const k = j * m.nx + i; if (id[k] < 0) { id[k] = pos.length / 3; const X = ox + m.x0 + i * m.step, Z = oz + m.z0 + j * m.step; pos.push(X, g.heightAt(X, Z) - 0.5 * (1 - Math.min(1, rock[k] / 60)), Z); ar.push(wet[k] / 255, moss[k] / 255); } return id[k]; };
      for (let j = 0; j + 1 < m.nz; j++) for (let i = 0; i + 1 < m.nx; i++) { const k = j * m.nx + i; if (!(use(k) || use(k + 1) || use(k + m.nx) || use(k + m.nx + 1))) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), e = v(i + 1, j + 1); idx.push(a, c, b, b, c, e); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aRock', new THREE.Float32BufferAttribute(ar, 2)); geo.setIndex(idx); geo.computeVertexNormals(); mesh(geo, rockMat, 'rock face', true); }

    // ---- the water
    const sheets = [this.sheets(0.35, 1), this.sheets(1.3, 0.94)];
    mesh(sheets[0], fallMaterial(false), 'falling water').renderOrder = 2; mesh(sheets[1], fallMaterial(true), 'falling water, spray').renderOrder = 3;
    const flat = (poly: [number, number][], y: number, grow: number) => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length; const sh = new THREE.Shape(poly.map(([x, z]) => { const L = Math.hypot(x - cx, z - cz) || 1; return new THREE.Vector2(x + (x - cx) / L * grow + ox, -(z + (z - cz) / L * grow + oz)); })); return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, y, 0); };
    mesh(flat(m.pool, m.poolY, 5), poolMaterial([[ox + 4200, oz + 2094, 9], [ox + 4188, oz + 2093, 8], [ox + 4175, oz + 2090, 1]], 0x142a20), 'swimming pool');
    mesh(flat(m.mid, m.midY, 1.5), poolMaterial([[ox + 4206, oz + 1985, 4]], 0x0d2f33), 'pool behind the viaduct');

    this.viaduct(rockMat); this.boulders(rockMat); this.swimmers();

    // ---- the mist: thick where the great fan lands on its ledge and where the strands meet, thin off the last fall
    const tex = mistTexture(), puff = (x: number, z: number, y: number, n: number, r: number, wide: number, up: number, a: number) => { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xf3f7f7, rotation: hsh(i * 7.7 + x) * 6.28 })); s.renderOrder = 5; const k = hsh(i * 3.3 + z); this.mist.push({ s, at: new THREE.Vector3(ox + x + (hsh(i * 1.9) - 0.5) * wide, y + hsh(i * 2.7) * 6, oz + z + (hsh(i * 4.1) - 0.5) * 12), r: r * (0.7 + 0.6 * k), up, a, k }); this.group.add(s); } };
    const y = (x: number, z: number) => g.heightAt(ox + x, oz + z);
    puff(4215, 1808, y(4215, 1808), 16, 40, 84, 24, 0.55); puff(4212, 1972, y(4212, 1974), 10, 30, 24, 24, 0.44); puff(4195, 2094, m.poolY, 9, 14, 34, 8, 0.36); puff(4205, 1885, y(4205, 1885), 6, 30, 40, 20, 0.34);
  }

  /** The strands as sheets lying on the rock, `lift` metres off it. */
  private sheets(lift: number, w: number): THREE.BufferGeometry {
    const g = this.g, P = g.patch!, { m } = P.raw, pos: number[] = [], af: number[] = [], idx: number[] = [];
    for (const st of m.water) {
      const c = new THREE.CatmullRomCurve3(st.p.map(([x, z, h]) => new THREE.Vector3(x + P.ox, h, z + P.oz)), false, 'centripetal'), n = Math.ceil(c.getLength() / 2.2), q = c.getSpacedPoints(n);
      const wide = Math.max(...st.p.map(p => p[2])), A = Math.max(4, Math.min(28, Math.ceil(wide / 1.7))), base = pos.length / 3; let s = 0, py = 0;
      for (let i = 0; i <= n; i++) {
        const a = q[Math.max(0, i - 1)], b = q[Math.min(n, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, yc = g.heightAt(q[i].x, q[i].z);
        if (i) s += Math.hypot(q[i].x - q[i - 1].x, q[i].z - q[i - 1].z, yc - py); py = yc;
        const end = Math.min(1, i / 2, st.n === 'lower fall' || st.n === 'to the middle pool' ? 1 : (n - i) / (st.n === 'fan' ? 14 : 4));
        for (let k = 0; k <= A; k++) { const u = k / A * 2 - 1, X = q[i].x - nx * u * q[i].y * w, Z = q[i].z - nz * u * q[i].y * w; let h = g.heightAt(X, Z); if (st.n === 'out') h = Math.max(h, 0) + 0.45; pos.push(X, h + lift, Z); af.push(u, s, st.k * end, q[i].y); }
        if (i) for (let k = 0; k < A; k++) { const e = base + i * (A + 1) + k, f = e - A - 1; idx.push(f, f + 1, e, e, f + 1, e + 1); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aFall', new THREE.Float32BufferAttribute(af, 4)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
  }

  /** The railway viaduct (photographs 3, 5, 6 and 9): laterite and basalt masonry green with moss; from the west two small
   *  blind arches, a broad pier, two arches of about 16 m, a long abutment; the deck twice as wide as the one line on it. */
  private viaduct(rockMat: THREE.Material) {
    const g = this.g, P = g.patch!, { rail } = P.raw.m, S: number[] = [0]; for (let i = 1; i < rail.length; i++) S.push(S[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][1] - rail[i - 1][1]));
    const sAt = (x: number) => { for (let i = 1; i < rail.length; i++) if (rail[i][0] >= x) return S[i - 1] + (S[i] - S[i - 1]) * (x - rail[i - 1][0]) / (rail[i][0] - rail[i - 1][0]); return S[S.length - 1]; };
    const on = (s: number): [number, number, number, number, number] => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const dir = (k: number) => { const a = rail[Math.max(0, k - 1)], b = rail[Math.min(rail.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }; const t = (s - S[i - 1]) / (S[i] - S[i - 1]), d0 = dir(i - 1), d1 = dir(i), dx = d0[0] + (d1[0] - d0[0]) * t, dz = d0[1] + (d1[1] - d0[1]) * t; return [rail[i - 1][0] + (rail[i][0] - rail[i - 1][0]) * t + P.ox, rail[i - 1][1] + (rail[i][1] - rail[i - 1][1]) * t + P.oz, rail[i - 1][2] + (rail[i][2] - rail[i - 1][2]) * t, dx, dz]; };
    // shapes are drawn flat (along the line, up from the rails) and bent onto the curve; `o`: metres to the hill side of the rails
    const bend = (geo: THREE.BufferGeometry, o: number) => { const p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const [x, z, y, dx, dz] = on(p.getX(i)), q = o - p.getZ(i); p.setXYZ(i, x + dz * q, y + p.getY(i), z - dx * q); } geo.computeVertexNormals(); return geo; };
    const rockGeo: THREE.BufferGeometry[] = [], put = (geo: THREE.BufferGeometry, wet: number, moss: number) => { geo = geo.index ? geo.toNonIndexed() : geo; for (const k of ['uv', 'normal', 'color']) if (geo.attributes[k] && k !== 'normal') geo.deleteAttribute(k); const n = geo.attributes.position.count, a = new Float32Array(n * 2), p = geo.attributes.position; for (let i = 0; i < n; i++) { a[i * 2] = wet; a[i * 2 + 1] = moss + (hsh(Math.round(p.getX(i) * 0.3) + 0.37) - 0.5) * 0.35; } geo.setAttribute('aRock', new THREE.BufferAttribute(a, 2)); rockGeo.push(geo); };
    const s0 = sAt(4137), s1 = sAt(4224), TOP = -0.42, HALF = 2.9, DEEP = 11.5;   // the wall's face is 2.9 m to the river side of the rails
    const wall = (a: number, b: number, bottom: number, holes: [number, number, number, number][], thick: number, o: number, wet: number, moss: number, top = TOP) => {
      const n = Math.max(2, Math.ceil((b - a) / 2)), line: THREE.Vector2[] = []; for (let i = 0; i <= n; i++) line.push(new THREE.Vector2(a + (b - a) * i / n, top)); for (let i = n; i >= 0; i--) line.push(new THREE.Vector2(a + (b - a) * i / n, bottom));
      const sh = new THREE.Shape(line);
      for (const [c, half, crown, foot] of holes) {   // a segmental arch: crown, springing 0.52 of its half-span lower, straight down to its foot
        const rise = half * 0.52, spring = crown - rise, R = (half * half + rise * rise) / (2 * rise), y0 = crown - R, h: THREE.Vector2[] = [new THREE.Vector2(c - half, foot)], a0 = Math.asin(half / R);
        for (let i = 0; i <= 16; i++) { const t = -a0 + 2 * a0 * i / 16; h.push(new THREE.Vector2(c + Math.sin(t) * R, y0 + Math.cos(t) * R)); } h.push(new THREE.Vector2(c + half, foot)); void spring; sh.holes.push(new THREE.Path(h));
      }
      put(bend(new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, steps: 5, curveSegments: 1 }), o + thick), wet, moss);
    };
    // the body: hollow under the arches (each hole runs right through)
    const arch = (x0: number, x1: number, crown: number, foot: number): [number, number, number, number] => [(sAt(x0) + sAt(x1)) / 2, (sAt(x1) - sAt(x0)) / 2, crown, foot];
    wall(sAt(4166.4), sAt(4210), -15.5, [arch(4170.2, 4187.0, -3.3, -15.4), arch(4191.2, 4207.6, -3.3, -15.4)], DEEP, -HALF, 0.25, 0.62);
    wall(s0, sAt(4166.4), -13, [arch(4148.6, 4155.4, -3.6, -9.5), arch(4157.8, 4164.8, -3.6, -9.5)], 2.2, -HALF, 0.1, 0.5); wall(s0, sAt(4166.4), -13, [], 1, -HALF + 2.2, 0.75, 0.2);
    wall(sAt(4210), s1, -14, [], 2.4, -HALF, 0.1, 0.62);
    // piers standing proud of the face, a string course under the parapet, the parapet
    for (const [a, b] of [[4166.6, 4169.8], [4187.4, 4190.8], [4207.9, 4210.4]]) wall(sAt(a), sAt(b), -15.5, [], 0.8, -HALF - 0.8, 0.2, 0.6, -1.5);
    wall(s0, s1, -1.55, [], 0.3, -HALF - 0.3, 0.1, 0.8, -1.2); wall(s0, s1, -0.6, [], 0.45, -HALF, 0.05, 0.55, 0.45);
    wall(sAt(4155), s1, -0.6, [], 0.4, DEEP - HALF - 0.4, 0.05, 0.3, 0.3);
    const body = new THREE.Mesh(mergeGeometries(rockGeo)!, rockMat); body.name = 'viaduct'; body.castShadow = body.receiveShadow = true; this.group.add(body);
    // the old lattice in the west arch, the iron hand rail (white posts, two rails), the yellow keeper's hut and its steps
    const iron: THREE.BufferGeometry[] = [], col = (geo: THREE.BufferGeometry, hex: number) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); iron.push(geo); };
    const box = (s: number, y: number, o: number, w: number, h: number, t: number, hex: number) => { const [x, z, ry, dx, dz] = on(s); col(new THREE.BoxGeometry(w, h, t).rotateY(-Math.atan2(dz, dx)).translate(x + dz * o, ry + y, z - dx * o), hex); };
    for (let k = 1; k < 9; k++) box(sAt(4170.2) + k * 1.87, -9, 4, 0.14, 11, 0.14, 0x4a4f50); for (let k = 0; k < 5; k++) box(sAt(4178.6), -5.4 - k * 2, 4, 16.6, 0.14, 0.14, 0x4a4f50);
    for (let s = s0; s <= s1; s += 2.4) { box(s, 1.0, -HALF + 0.22, 0.09, 1.1, 0.09, 0xe9e6dc); if (s + 2.4 <= s1) for (const y of [1.0, 1.5]) box(s + 1.2, y, -HALF + 0.22, 2.44, 0.06, 0.06, 0xd9d6cc); }
    // the yellow keeper's hut above the line (photograph 3) and the blue-roofed shelter by the lookout (4, 5 and 8), both
    // where OpenStreetMap has them (the plain house blocks there are left out: DUDH_HUTS)
    { const X = P.ox + 4154.5, Z = P.oz + 1984, y = Math.max(g.heightAt(X - 4, Z), g.heightAt(X + 4, Z + 4)), r = 0.2; col(new THREE.BoxGeometry(7, 7, 9).rotateY(r).translate(X, y - 0.6, Z), 0xd9982a); col(new THREE.BoxGeometry(8, 0.3, 10).rotateY(r).translate(X, y + 3, Z), 0x77726a); for (const a of [-1.8, 1.8]) col(new THREE.BoxGeometry(1.1, 1.5, 0.1).translate(a, 1.1, 4.53).rotateY(r).translate(X, y, Z), 0x2b2f36); }
    { const X = P.ox + 4248.5, Z = P.oz + 2045.5, y = g.heightAt(X, Z), r = -0.4; for (const a of [-6.6, -2.2, 2.2, 6.6]) for (const b of [-2.6, 2.6]) col(new THREE.BoxGeometry(0.16, 3.2, 0.16).translate(a, 1.6, b).rotateY(r).translate(X, y, Z), 0x7d8488); for (const q of [-1, 1]) col(new THREE.BoxGeometry(14.6, 0.12, 3.3).rotateX(q * 0.2).translate(0, 3.35, q * 1.55).rotateY(r).translate(X, y, Z), 0x2a74b5); col(new THREE.BoxGeometry(12, 0.45, 0.45).translate(0, 0.45, -2).rotateY(r).translate(X, y, Z), 0x8f8a80); }
    const im = new THREE.Mesh(mergeGeometries(iron)!, new THREE.MeshLambertMaterial({ vertexColors: true })); im.castShadow = im.receiveShadow = true; im.name = 'viaduct ironwork'; this.group.add(im);
    // the deck: old platform and gravel beside the one line; and the paved lookout east of the bridge
    const dp: number[] = [], di: number[] = [], n = Math.ceil((s1 - s0) / 3); for (let i = 0; i <= n; i++) { const [x, z, y, dx, dz] = on(s0 + (s1 - s0) * i / n); for (const o of [-HALF, DEEP - HALF]) dp.push(x + dz * o, y - 0.62, z - dx * o); if (i) { const k = i * 2; di.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals(); const dm = new THREE.Mesh(dg, new THREE.MeshLambertMaterial({ color: 0x7b756c, side: THREE.DoubleSide })); dm.receiveShadow = true; this.group.add(dm);
  }

  /** The boulders (photograph 2): great smooth brown and grey blocks round the pool's south and west shore and down the
   *  stream, smaller ones between them; none in front of the fall. */
  private boulders(mat: THREE.Material) {
    void mat; const g = this.g, P = g.patch!, { m } = P.raw, parts: THREE.BufferGeometry[] = [], tint = [0x5f5346, 0x57504a, 0x4c4a47, 0x6a5c4a, 0x413f3e], cx = 4190, cz = 2113;
    const one = (x: number, z: number, r: number, flat: number, seed: number) => {
      const X = x + P.ox, Z = z + P.oz; let low = g.heightAt(X, Z); for (let a = 0; a < 6; a++) low = Math.min(low, g.heightAt(X + Math.cos(a) * r * 0.7, Z + Math.sin(a) * r * 0.7)); low = Math.max(low, z < 2146 ? m.poolY - 1 : 0);
      let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, r > 2.2 ? 3 : 2); geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); geo = mergeVertices(geo); const p = geo.attributes.position as THREE.BufferAttribute, w = [hsh(seed) * 6, hsh(seed * 2.3) * 6, hsh(seed * 3.7) * 6];
      for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i); let k = 1 + 0.16 * Math.sin(a * 2.1 + w[0]) * Math.cos(c * 1.7 + w[1]) + 0.08 * Math.sin(b * 4.3 + w[2] + a * 3.0); k *= Math.min(1, 0.92 / Math.max(0.6, Math.abs(a * Math.cos(w[0]) + c * Math.sin(w[0])))) ; k *= Math.min(1, 0.8 / Math.max(0.5, Math.abs(b * 0.9 + a * 0.3))); p.setXYZ(i, a * k, b * k, c * k); }   // worn smooth, a face or two split flat
      geo.computeVertexNormals(); geo = geo.toNonIndexed().scale(r * (1.05 + 0.5 * hsh(seed * 3.1)), r * flat, r).rotateY(hsh(seed * 5.3) * 6.28).rotateX((hsh(seed * 6.1) - 0.5) * 0.35).translate(X, low + r * flat * 0.42, Z);
      const c = new THREE.Color(tint[Math.floor(hsh(seed * 4.9) * 5)]).multiplyScalar(0.85 + 0.35 * hsh(seed * 7.7)), a = new Float32Array(geo.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(geo);
    };
    for (let k = 0; k < 74; k++) { const a = -0.15 + hsh(k * 2.3) * 3.65, big = hsh(k * 1.7), out = hsh(k * 5.1), r = 0.7 + 4.2 * big * big * big + 0.8 * big, R = 27 + out * 17 + r * 0.6; const x = cx + Math.cos(a) * R * 1.02, z = cz + Math.sin(a) * R; if (Math.abs(x - 4200) < 6 && z > 2130) continue; one(x, z, r, 0.55 + 0.3 * hsh(k * 9.1), k + 1); }
    for (let k = 0; k < 60; k++) { const t = hsh(k * 6.7 + 2), z = 2142 + t * 76, x = 4201 - t * 11 + (hsh(k * 3.9) - 0.5) * 30, big = hsh(k * 8.3); one(x, z, 0.6 + 2.8 * big * big, 0.6, k + 200); }
    const bm = new THREE.MeshLambertMaterial({ vertexColors: true });
    bm.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vBw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBw = position;'); sh.fragmentShader = 'varying vec3 vBw;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float bp = 1.0 - smoothstep(0.05, 0.35, length(fwidth(vBw))); vec2 bq = vBw.xz + vBw.y * vec2(0.7, 0.45);
        diffuseColor.rgb *= 0.82 + 0.32 * dn(bq * 0.7) + bp * 0.22 * (dn(bq * 7.0) - 0.5); diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(${(m.poolY + 0.1).toFixed(1)}, ${(m.poolY + 0.9).toFixed(1)}, vBw.y + max(0.0, vBw.z - ${(P.oz + 2140).toFixed(1)}) * 0.12));`); }; bm.customProgramCacheKey = () => 'dudh-boulder' + P.oz;
    const q = new THREE.Mesh(mergeGeometries(parts)!, bm); q.name = 'boulders'; q.castShadow = q.receiveShadow = true; this.group.add(q);
  }

  /** Swimmers in the red life jackets everyone has to wear here, and people sitting on the rocks in them. */
  private swimmers() {
    const P = this.g.patch!, geo = (parts: [THREE.BufferGeometry, number][]) => mergeGeometries(parts.map(([q, hex]) => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); const c = new THREE.Color(hex), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; }))!;
    const skin = 0x8a5638, red = 0xb3121c;
    const body = geo([[new THREE.CapsuleGeometry(0.2, 0.26, 3, 8).scale(1.15, 1, 0.85).translate(0, 0.02, 0), red], [new THREE.SphereGeometry(0.125, 10, 8).scale(0.92, 1.12, 1).translate(0, 0.46, 0), skin], [new THREE.SphereGeometry(0.135, 10, 6, 0, 6.3, 0, 1.5).scale(0.95, 1.05, 1.05).translate(0, 0.49, -0.015), 0x16110e], [new THREE.CapsuleGeometry(0.045, 0.42, 2, 6).rotateZ(1.25).translate(0.42, 0.1, 0.1), skin], [new THREE.CapsuleGeometry(0.045, 0.42, 2, 6).rotateZ(-1.25).translate(-0.42, 0.1, 0.1), skin]]);
    const at: number[][] = []; for (let k = 0; k < 17; k++) at.push([4190 + (hsh(k * 2.9) - 0.5) * 38 + P.ox, 2116 + (hsh(k * 4.7) - 0.5) * 24 + P.oz, hsh(k * 8.8) * 6.28, hsh(k * 1.3)]);
    const im = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ vertexColors: true }), at.length); im.name = 'swimmers'; im.frustumCulled = false; this.group.add(im); this.people = { m: im, at };
  }

  update(t: number, px: number, pz: number, eye?: THREE.Vector3) {
    const c = Dudhsagar.at(this.g)!, d = Math.hypot(c.x - px, c.z - pz); this.group.visible = d < 6000; if (!this.group.visible) return;
    for (const f of this.mist) {
      const life = (t * (0.035 + 0.03 * f.k) + f.k * 7) % 1; f.s.visible = d < 3000; f.s.position.set(f.at.x + life * 10 * (f.k - 0.2), f.at.y + life * f.up, f.at.z + life * 5); const r = f.r * (0.7 + 0.9 * life); f.s.scale.set(r * 1.25, r, 1);
      (f.s.material as THREE.SpriteMaterial).opacity = f.a * Math.sin(Math.PI * life) * (eye ? Math.max(0, Math.min(1, (f.s.position.distanceTo(eye) - r * 0.5) / 90)) : 1);   // (thin where you stand in it)
    }
    const w = this.people!; w.m.visible = d < 900; if (!w.m.visible) return;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), y = this.g.patch!.raw.m.poolY;
    w.at.forEach(([x, z, a, k], i) => { const b = t * (0.1 + 0.1 * k) + a; e.set(0.25 * Math.sin(t * 1.3 + k * 9), b, 0.08 * Math.sin(t * 1.7 + a)); M.compose(p.set(x + Math.cos(b) * 2.2, y - 0.12 + 0.05 * Math.sin(t * 2 + k * 20), z + Math.sin(b) * 1.8), q.setFromEuler(e), one); w.m.setMatrixAt(i, M); }); w.m.instanceMatrix.needsUpdate = true;
  }
}
