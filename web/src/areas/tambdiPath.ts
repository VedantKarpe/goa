// The way in to the Mahadev temple of Tambdi Surla: about 250 m on foot from where the cars stop, along the road's own
// line on the map (OpenStreetMap), over the stream and down through the forest to the gate: rounded stones set in earth,
// tan and pink and blue-grey, a strip of red earth each side, and a low wall of laterite blocks along both edges, with
// slim weeping ashoka trees inside them near the gate and thick green undergrowth beyond.
import * as THREE from 'three';
import type { Ground } from '../world/data';
import { TS_WAY, type TambdiSurla } from './tambdiSurlaSpot';
import { LIGHT } from '../world/look';

const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const NOISE = `float ph(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
`;
const STONES = 2.35, EARTH = 3.1, WALL = 0.42;   // half the width of the stones; out to the wall; the wall's thickness

/** The stones, fitted together: worked out once into a small picture that repeats every 16 stones (worked out for every dot
 *  of the screen, they were missing for the first seconds, while the graphics card made ready). Red: how far in from the
 *  joint; green: the stone's own number. */
function stones(): THREE.DataTexture {
  const S = 256, C = 16, a = new Uint8Array(S * S * 4), px: number[] = [], pz: number[] = [], w = (v: number) => ((v % C) + C) % C;
  for (let i = 0; i < C * C; i++) { px.push(0.14 + 0.72 * hsh(i * 1.31 + 3)); pz.push(0.14 + 0.72 * hsh(i * 2.17 + 57)); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * C, v = y / S * C, i = Math.floor(u), j = Math.floor(v); let best = 9, bx = 0, bz = 0, id = 0, e = 9;
    for (let n = -1; n <= 1; n++) for (let m = -1; m <= 1; m++) { const k = w(i + m) + w(j + n) * C, dx = i + m + px[k] - u, dz = j + n + pz[k] - v, d = dx * dx + dz * dz; if (d < best) { best = d; bx = dx; bz = dz; id = k; } }
    for (let n = -2; n <= 2; n++) for (let m = -2; m <= 2; m++) { const k = w(i + m) + w(j + n) * C; if (k === id) continue; const dx = i + m + px[k] - u, dz = j + n + pz[k] - v, qx = dx - bx, qz = dz - bz, l = Math.hypot(qx, qz); if (l > 0.001) e = Math.min(e, ((dx + bx) * qx + (dz + bz) * qz) / 2 / l); }
    const o = (y * S + x) * 4; a[o] = Math.max(0, Math.min(255, Math.min(e, 0.47 - Math.sqrt(best) * 0.74) * 510)); a[o + 1] = hsh(id * 3.7 + 9) * 255; a[o + 2] = hsh(id * 5.3 + 2) * 255; a[o + 3] = 255;
  }
  const t = new THREE.DataTexture(a, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** A line with a point about every `step` metres, its corners rounded a little. */
function along(p: [number, number][], step: number, soft: number): [number, number][] {
  let out: [number, number][] = [];
  for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = i > 1 ? 1 : 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  for (let r = 0; r < soft; r++) out = out.map((q, i) => i && i + 1 < out.length ? [(out[i - 1][0] + 2 * q[0] + out[i + 1][0]) / 4, (out[i - 1][1] + 2 * q[1] + out[i + 1][1]) / 4] : q);
  return out;
}

/** `gate`: the way from the main path to the temple's own steps (world metres). `bush`: makes a low plant. */
export function pathIn(g: Ground, t: TambdiSurla, gate: [number, number][], bush: (r: number, n: number, leaf: [number, number], cols: number[], seed: number) => THREE.BufferGeometry, clear: (x: number, z: number) => boolean): THREE.Group {
  const group = new THREE.Group(); group.name = 'tambdi surla path';
  const L = along(TS_WAY.map(([e, n]) => [t.x + e, t.z - n]), 1.5, 10), N = L.length, J = gate[0];
  const nor = L.map((_, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  // its level: the ground's, smoothed, so it crosses the stream on a low causeway instead of dipping into it
  let y = L.map(([x, z], i) => Math.max(...[-2.4, 0, 2.4].map(o => g.heightAt(x + nor[i][0] * o, z + nor[i][1] * o))));
  { const top = y.map((_, i) => Math.max(...y.slice(Math.max(0, i - 6), i + 7))); for (let r = 0; r < 8; r++) for (let i = 1; i + 1 < N; i++) top[i] = (top[i - 1] + 2 * top[i] + top[i + 1]) / 4; y = y.map((v, i) => { const wet = [-12, -6, 0, 6, 12].some(k => L[i + k] && g.isWet(L[i + k][0] + nor[Math.min(N - 1, Math.max(0, i + k))][0] * 5, L[i + k][1] + nor[Math.min(N - 1, Math.max(0, i + k))][1] * 5)); return wet ? Math.max(v, top[i]) : v; }); }
  for (let r = 0; r < 3; r++) y = y.map((v, i) => i && i + 1 < N ? Math.max(v - 0.03, (y[i - 1] + 2 * v + y[i + 1]) / 4) : v);
  const P: number[] = [], A: number[] = [], I: number[] = [];
  const lay = (line: [number, number][], lev: (i: number) => number, half: number, X: number[]) => {
    const base = P.length / 3, n = line.length, K = X.length; let s = 0;
    line.forEach(([x, z], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (i) s += Math.hypot(x - a[0], z - a[1]);
      X.forEach((q, k) => { const px = x + nx * q, pz = z + nz * q, h = g.heightAt(px, pz), crown = 0.05 * (1 - (q / half) ** 2); P.push(px, (k === 0 || k === K - 1 ? Math.min(h, lev(i)) - 0.5 : Math.max(lev(i), h - 0.05)) + 0.17 + crown, pz); A.push(s, q, half); if (i && k) { const v = base + i * K + k; I.push(v - K - 1, v - 1, v - K, v - 1, v, v - K); } }); });
  };
  lay(L, i => y[i], STONES, [-3.5, -3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3, 3.5]);
  const G = along(gate, 0.8, 4); lay(G, i => g.heightAt(...G[i]) - 0.06 * Math.max(0, 1 - i / 4), 1.45, [-1.95, -1.8, -0.9, 0, 0.9, 1.8, 1.95]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.Float32BufferAttribute(A, 3)); geo.setIndex(I); geo.computeVertexNormals();
  if (geo.attributes.normal.getY(9 * 4 + 4) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; geo.setIndex(I); geo.computeVertexNormals(); }
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const st = stones();
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSt = { value: st };
    sh.vertexShader = 'attribute vec3 aS; varying vec3 vS; varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS = aS; vP = position;');
    sh.fragmentShader = 'uniform sampler2D uSt; varying vec3 vS; varying vec3 vP;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vP.xz; float px = length(fwidth(q)), nr = 1.0 - smoothstep(0.04, 0.22, px), md = 1.0 - smoothstep(0.12, 0.6, px), slow = pn(q * 0.35);
      vec4 tx = texture2D(uSt, (q * vec2(3.3, 3.7) + (vec2(pn(q * 1.1), pn(q * 1.1 + 40.0)) - 0.5) * 0.6 + (vec2(pn(q * 9.0), pn(q * 9.0 + 40.0)) - 0.5) * 0.16 * nr) / 16.0); vec2 c = vec2(tx.r * 0.5, tx.g);
      float dome = smoothstep(0.045, 0.20, c.x), n = tx.b;
      vec3 st = c.y < 0.27 ? mix(vec3(0.135, 0.128, 0.105), vec3(0.215, 0.200, 0.165), n) : c.y < 0.72 ? mix(vec3(0.40, 0.275, 0.185), vec3(0.53, 0.40, 0.275), n) : mix(vec3(0.33, 0.255, 0.195), vec3(0.44, 0.355, 0.275), n);   // blue-grey, tan and pink, brown
      st *= 0.86 + 0.28 * pn(q * 26.0) * nr; vec3 joint = vec3(0.235, 0.165, 0.112) * (0.8 + 0.4 * pn(q * 15.0));
      vec3 mean = mix(vec3(0.285, 0.225, 0.172), vec3(0.24, 0.20, 0.165), slow);
      vec3 path = mix(mean, mix(joint, st * (0.72 + 0.36 * dome), smoothstep(0.012, 0.06, c.x)), md);
      path = mix(path, vec3(0.085, 0.105, 0.040), smoothstep(0.62, 0.85, pn(q * 0.8 + 11.0)) * (1.0 - dome * 0.7) * 0.6);   // moss in the joints
      vec3 earth = mix(vec3(0.30, 0.135, 0.075), vec3(0.37, 0.205, 0.125), pn(q * 1.7)) * (0.85 + 0.3 * mix(0.5, pn(q * 19.0), nr)); earth = mix(earth, vec3(0.12, 0.085, 0.045), smoothstep(0.62, 0.8, pn(q * 3.3 + 5.0)) * 0.6);   // red earth, fallen leaves on it
      diffuseColor.rgb = mix(path * vec3(1.16, 1.0, 0.76), earth, smoothstep(-0.06, 0.06, abs(vS.y) - vS.z + (pn(q * 2.6) - 0.5) * 0.35 + (c.y - 0.5) * 0.12 * md)) * (0.86 + 0.28 * slow);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float k = nr * (1.0 - smoothstep(vS.z - 0.1, vS.z + 0.1, abs(vS.y))); vec2 e = vec2(dFdx(dome), dFdy(dome)); e *= min(1.0, 0.16 / max(length(e), 1e-4)); normal = normalize(normal - vec3(e, 0.0) * k * 1.6); }`);
  };
  mat.customProgramCacheKey = () => 'tambdi-path';
  const road = new THREE.Mesh(geo, mat); road.name = 'cobbled path'; road.receiveShadow = true; group.add(road);

  // the walls: laterite blocks, two courses and a worn cap, open where the way to the temple leaves
  {
    const VP: number[] = [], C: number[] = [], c = new THREE.Color(), cols = [0x5a4a3c, 0x665444, 0x504134, 0x705e4d, 0x483b30];
    const quad = (a: number[], b: number[], d: number[], e: number[], k: number, col: number) => { c.set(cols[col]).multiplyScalar(k); for (const p of [a, b, d, a, d, e]) { VP.push(p[0], p[1], p[2]); C.push(c.r, c.g, c.b); } };
    for (const side of [-1, 1]) {
      const O = L.map(([x, z], i) => [x + nor[i][0] * side * EARTH, z + nor[i][1] * side * EARTH, nor[i][0] * side, nor[i][1] * side, y[i]]);
      let s = 0, course = 0; const total = (N - 1) * 1.5, at = (d: number) => { const f = Math.max(0, Math.min(N - 1.001, d / 1.5)), i = f | 0, u = f - i; return O[i].map((v, k) => v * (1 - u) + O[i + 1][k] * u); };
      for (const [h0, h1, len, out] of [[-0.9, 0.19, 0.62, 0], [0.19, 0.39, 0.5, 0.012], [0.39, 0.58, 0.56, -0.012]]) {
        s = (course++ % 2) * 0.25;
        while (s < total - 0.2) {
          const l = len * (0.85 + 0.35 * hsh(s * 3.3 + course + side * 7)), a = at(Math.max(0, s - 0.006)), b = at(Math.min(total, s + l + 0.006)), e = s * 1.7 + course * 31 + side * 77; s += l;
          if (Math.hypot(a[0] - J[0], a[1] - J[1]) < 4.6 && (a[2] * (gate[1][0] - J[0]) + a[3] * (gate[1][1] - J[1])) > 0) continue;   // the opening to the gate
          const j = () => 0, d0 = out + (hsh(e) - 0.5) * 0.03, w = WALL + (hsh(e + 1) - 0.5) * 0.03, dz = (hsh(e + 2) - 0.5) * 0.03 + j(), top = h1 + (course === 3 ? dz * 1.5 : 0), k = 1.0 + 0.55 * hsh(e + 3), col = Math.floor(hsh(e + 4) * cols.length), bev = course === 3 ? 0.05 : 0.006;
          const q = (o: number[], r: number, h: number) => [o[0] + o[2] * r, o[4] + 0.17 + h, o[1] + o[3] * r], f = side > 0;
          const A0 = q(a, d0, h0), B0 = q(b, d0, h0), A1 = q(a, d0, top - bev), B1 = q(b, d0, top - bev), A2 = q(a, d0 + bev, top), B2 = q(b, d0 + bev, top), A3 = q(a, w - bev, top), B3 = q(b, w - bev, top), A4 = q(a, w, top - bev), B4 = q(b, w, top - bev), A5 = q(a, w, h0), B5 = q(b, w, h0);
          const qd = (p: number[], r: number[], u: number[], v: number[], m: number) => f ? quad(p, r, u, v, k * m, col) : quad(r, p, v, u, k * m, col);
          qd(A0, B0, B1, A1, 1); qd(A1, B1, B2, A2, 1.05); if (course === 3) qd(A2, B2, B3, A3, 1.0); qd(A3, B3, B4, A4, 1.05); qd(A4, B4, B5, A5, 1); if (hsh(e + 6) < 0.3 || s - l < 0.6) { qd(A5, A0, A1, A4, 0.8); }
        }
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(VP, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); wg.computeVertexNormals();
    const wm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    wm.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position;'); sh.fragmentShader = 'varying vec3 vP;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vP.xz * 1.0 + vP.y * vec2(0.8, 0.6); float nr = 1.0 - smoothstep(0.008, 0.045, length(fwidth(vP))); float pit = pn(q * 34.0) * 0.6 + pn(q * 71.0) * 0.4;
        diffuseColor.rgb *= (0.72 + 0.5 * pn(q * 2.3)) * (1.0 - 0.30 * nr * smoothstep(0.50, 0.80, pit)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.050, 0.060, 0.026), smoothstep(0.46, 0.8, pn(q * 1.4 + 20.0)) * 0.6); }`); };
    wm.customProgramCacheKey = () => 'tambdi-laterite';
    const walls = new THREE.Mesh(wg, wm); walls.name = 'laterite walls'; walls.castShadow = walls.receiveShadow = true; group.add(walls);
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const spread = (geo2: THREE.BufferGeometry, at: [number, number, number, number, number][], name: string, shade: boolean) => {
    const im = new THREE.InstancedMesh(geo2, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), at.length);
    at.forEach(([x, z, h, s, k], i) => { im.setMatrixAt(i, M.compose(new THREE.Vector3(x, h, z), Q.setFromAxisAngle(up, k * 6.28), new THREE.Vector3(s, s * (0.8 + 0.4 * hsh(k * 91)), s))); im.setColorAt(i, c.setRGB(0.8 + 0.5 * k, 0.9 + 0.35 * k, 0.8)); });
    im.name = name; im.castShadow = shade; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  };
  // the weeping ashokas inside the walls, for the last stretch before the gate
  {
    const VP: number[] = [], VN: number[] = [], VC: number[] = [], add = (p: number[][], n: number[], hex: number, k: number) => { c.set(hex).multiplyScalar(k); for (const q of p) { VP.push(q[0], q[1], q[2]); VN.push(n[0], n[1], n[2]); VC.push(c.r, c.g, c.b); } };
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283, r = 0.055; const A = [Math.cos(a) * r, -0.3, Math.sin(a) * r], B = [Math.cos(b) * r, -0.3, Math.sin(b) * r], D = [B[0] * 0.4, 6.6, B[2] * 0.4], E = [A[0] * 0.4, 6.6, A[2] * 0.4]; add([A, D, B, A, E, D], [Math.cos(a), 0, Math.sin(a)], 0x5a4c3c, 1); }
    const n = LIGHT ? 170 : 470; for (let i = 0; i < n; i++) { const h = (k: number) => hsh(i * 2.93 + k * 1.71), v = h(1), yy = 1.5 + 5.4 * v, r = (0.12 + 0.52 * Math.sin(Math.min(1, (1 - v) * 1.5 + 0.12) * 1.57)) * (0.45 + 0.6 * h(2)), a = h(3) * 6.283, o = [Math.cos(a), 0, Math.sin(a)], l = 0.34 + 0.22 * h(4), w = (LIGHT ? 0.075 : 0.036), x = o[0] * r, z = o[2] * r;
      const A = [x, yy, z], T2 = [x + o[0] * 0.13, yy - l, z + o[2] * 0.13], mx = (A[0] + T2[0]) / 2 + o[0] * 0.05, mz = (A[2] + T2[2]) / 2 + o[2] * 0.05, B = [mx - o[2] * w, yy - l * 0.45, mz + o[0] * w], D = [mx + o[2] * w, yy - l * 0.45, mz - o[0] * w]; add([A, B, T2, A, T2, D], [o[0], 0.45, o[2]], [0x4e7a30, 0x3f6828, 0x5f8a3a, 0x6b9440][Math.floor(h(5) * 4)], 0.5 + 0.6 * r / 0.6); }
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(VP, 3)); ag.setAttribute('normal', new THREE.Float32BufferAttribute(VN, 3)); ag.setAttribute('color', new THREE.Float32BufferAttribute(VC, 3));
    const at: [number, number, number, number, number][] = [];
    for (let i = Math.round(N * 0.42); i < N - 14; i += 3) for (const s of [-1, 1]) { const k = hsh(i * 3.1 + s); if (k < 0.2) continue; const o = s * (EARTH - 0.28), x = L[i][0] + nor[i][0] * o, z = L[i][1] + nor[i][1] * o; if (Math.hypot(x - J[0], z - J[1]) < 6) continue; at.push([x, z, y[i] + 0.1, 0.7 + 0.45 * k, hsh(i + s * 9)]); }
    spread(ag, at, 'ashoka trees', true);
  }
  // the undergrowth: low, bright and thick on both sides
  {
    const fern = bush(0.72, LIGHT ? 40 : 74, [LIGHT ? 0.42 : 0.36, LIGHT ? 0.095 : 0.075], [0x3f6e2a, 0x4f8234, 0x34601f, 0x5c8f3a], 5), at: [number, number, number, number, number][] = [], want = LIGHT ? 420 : 1250;
    for (let j = 0; j < want * 2 && at.length < want; j++) { const e = j * 2.39 + 40, i = Math.min(N - 1, Math.floor(hsh(e) * N)), o = (hsh(e + 1) < 0.5 ? -1 : 1) * (EARTH + 0.75 + 13 * Math.pow(hsh(e + 2), 1.5)), x = L[i][0] + nor[i][0] * o, z = L[i][1] + nor[i][1] * o; if (g.isWet(x, z) || !clear(x, z) || L.some((q, k) => k % 3 === 0 && Math.hypot(q[0] - x, q[1] - z) < EARTH + 0.6)) continue; at.push([x, z, g.heightAt(x, z) - 0.05, 0.6 + 0.9 * hsh(e + 3), hsh(e + 4)]); }
    spread(fern, at, 'undergrowth', false);
  }
  // a green bin by the wall, as there is
  { const i = Math.round(N * 0.68), b = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.85, 10), new THREE.MeshLambertMaterial({ color: 0x1f5a4a })), o = EARTH - 0.4; b.position.set(L[i][0] + nor[i][0] * o, y[i] + 0.6, L[i][1] + nor[i][1] * o); b.castShadow = true; b.name = 'bin'; group.add(b); }
  return group;
}
