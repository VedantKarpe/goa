// The people's walk: thighs, shins and arms turned at their joints on the graphics card, each corner by how much it follows them
// (limbs.bin and limbs.json, made by tools/taluka/limbs.py). An instance says how far through its stride it is and how briskly
// it walks (`gaitOf`); one that doesn't walk shifts its weight, looks about and moves its hands.
import * as THREE from 'three';
import { unzip } from '../june/unzip';
import FILE from './limbs.bin?url';
import J from './limbs.json';

type Who = { j: number[]; at: Record<string, [number, number]> };
const who = J as unknown as Record<string, Who>; let bytes: Promise<Uint8Array> | null = null;
/** Metres walked in one whole stride (two steps), and whether this one's arms swing. */
export const STRIDE = Array.from({ length: 18 }, (_, i) => { const j = who[i].j; return 4 * Math.sin(j[18]) * (j[1] - 0.06); });
/** Those posed to be walking (the others stand and talk or look at a phone, and may stay so). */
export const WALKERS = Array.from({ length: 18 }, (_, i) => i).filter(i => who[i].j[19] > 0);
/** Asked for early. */
export const fetchLimbs = () => { (bytes ??= unzip(FILE).then(a => new Uint8Array(a))).catch(() => {}); };
/** Gives a person's meshes their limb weights, before anything is cut or joined. */
export async function limbs(o: THREE.Object3D, i: number) {
  const b = await (bytes ??= unzip(FILE).then(a => new Uint8Array(a))), V = new THREE.Vector3(), F = [[0, 0], [0, 0]]; o.updateMatrixWorld(true); tilt(o, i, b); o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const n = m.geometry.attributes.position.count, at = who[i].at[(m.material as THREE.Material).name], L = new Float32Array(n * 4), A = new Float32Array(n * 2); if (at && at[1] === n) for (let k = 0; k < n; k++) { const s = (at[0] + k) * 6; for (let c = 0; c < 4; c++) L[k * 4 + c] = b[s + c] / 255; A[k * 2] = b[s + 4] / 255; A[k * 2 + 1] = b[s + 5] / 255; } if (at) { const P = m.geometry.attributes.position, skirt = /saree|kurti|frock/.test((m.material as THREE.Material).name); for (let k = 0; k < n; k++) { V.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld); const hip = who[i].j[1], e = V.z < 0 ? 0 : 1, knee = who[i].j[3 + e * 4]; if (skirt || V.y > hip * 0.72 || A[k * 2] + A[k * 2 + 1] > 0.2) continue; if (V.y < hip * 0.17) { F[e][0] += V.z; F[e][1]++; }
      const lack = 1 - L[k * 4] - L[k * 4 + 1] - L[k * 4 + 2] - L[k * 4 + 3]; if (lack > 0.02) { const up = Math.max(0, Math.min(1, (V.y - knee) / 0.12 + 0.5)); L[k * 4 + e] += lack * up; L[k * 4 + 2 + e] += lack * (1 - up); } } }   // (straps, toe tips and leggings that no limb had wholly claimed go with their leg)
    if (at) settle(m, who[i].j, L, A);
    // what it wears, told along with the arms: 2 for shirts, sarees and frocks, 4 for trousers and leggings
    { const w = (m.material as THREE.Material).name, c = /shirt|kurti|saree|pallu|frock|own/.test(w) ? 2 : /trousers|leggings|blouse/.test(w) ? 4 : 0; if (c) for (let k = 0; k < n; k++) A[k * 2] = Math.min(1, A[k * 2]) + c; }
    m.geometry.setAttribute('limb', new THREE.BufferAttribute(L, 4)); m.geometry.setAttribute('arm', new THREE.BufferAttribute(A, 2)); });
  feet[i] = [F[0][0] / (F[0][1] || 1), F[1][0] / (F[1][1] || 1)];
}
/** Reads how each sole lies once its shin is upright: the lowest points of heel and toe. */
function tilt(o: THREE.Object3D, i: number, b: Uint8Array) {
  const j = who[i].j, V = new THREE.Vector3(), pts: [number, number][][] = [[], []];
  o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const n = (m.material as THREE.Material).name, at = who[i].at[n]; if (!at || !/skin|shoes|soles/.test(n)) return; const P = m.geometry.attributes.position; if (at[1] !== P.count) return;
    for (let k = 0; k < P.count; k++) for (const e of [0, 1]) { if (b[(at[0] + k) * 6 + 2 + e] < 150) continue; V.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld); const s = -j[9 + e * 2], x = V.x - j[2 + e * 4], y = V.y - j[3 + e * 4]; pts[e].push([x * Math.cos(s) - y * Math.sin(s), x * Math.sin(s) + y * Math.cos(s)]); } });
  for (const e of [0, 1]) { const p = pts[e]; LEVEL[e] = 0; if (p.length < 30) continue; let lo = 9; for (const q of p) lo = Math.min(lo, q[1]); const foot = p.filter(q => q[1] < lo + 0.16); let a = 9, z = -9; for (const q of foot) { a = Math.min(a, q[0]); z = Math.max(z, q[0]); } const L = z - a, under = (u: number, v: number) => { let m: [number, number] = [0, 9]; for (const q of foot) if (q[0] >= a + L * u && q[0] <= a + L * v && q[1] < m[1]) m = q; return m; }, h = under(0, 0.35), t = under(0.6, 0.9); LEVEL[e] = Math.max(-0.7, Math.min(0.7, -Math.atan2(t[1] - h[1], t[0] - h[0]))); }
}
/** Eases the shape a person was made in: shoulders that slope, feet flat under an upright shin, and no skirt that follows a hand. */
function settle(m: THREE.Mesh, j: number[], L: Float32Array, A: Float32Array) {
  const P = m.geometry.attributes.position, V = new THREE.Vector3(), back = m.matrixWorld.clone().invert(), k = j[1] / 0.9, cloth = /saree|pallu|kurti|frock/.test((m.material as THREE.Material).name), skin = /skin/.test((m.material as THREE.Material).name), S = THREE.MathUtils.smoothstep;
  for (let i = 0; i < P.count; i++) {
    V.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); if (cloth && (V.y < j[1] + 0.02 || /pallu/.test((m.material as THREE.Material).name))) A[i * 2] = A[i * 2 + 1] = 0;
    // (a hand by a thigh: each corner goes with the one or the other, never half with both)
    if (skin && V.y < Math.min(j[13], j[15]) - 0.3 * k) for (const s of [0, 1]) { const w = A[i * 2 + s]; if (w > 0.3 && w < 1) { A[i * 2 + s] = 1; L[i * 4] = L[i * 4 + 1] = L[i * 4 + 2] = L[i * 4 + 3] = 0; } else if (w <= 0.3) A[i * 2 + s] = 0; }
    const e = V.z < 0 ? 0 : 1, sy = j[13 + e * 2], arm = Math.min(1, A[i * 2 + e]), f = Math.max(arm, S(V.y, sy - 0.26 * k, sy - 0.04 * k)) * S(Math.abs(V.z), 0.05 * k, 0.2 * k) * (V.y > sy + 0.12 * k ? 0 : 1); V.y -= 0.036 * k * f; V.z -= Math.sign(V.z) * 0.02 * k * f;
    // (made in mid-stride: the shin is stood upright by its own angle, and what hangs from it below the ankle is turned back)
    const shin = L[i * 4 + 2 + e], an = 0.085 * k; if (shin > 0.5 && j[19] > 0) { const s = j[9 + e * 2], x = j[2 + e * 4] + Math.sin(s) * (j[3 + e * 4] - an), low = Math.cos(s) * (V.y - j[3 + e * 4]) - Math.sin(s) * (V.x - j[2 + e * 4]), g = 1 - S(low + (j[3 + e * 4] - an), -0.03 * k, 0.05 * k), a = (LEVEL[e] ?? 0) * g; if (g > 0) { const y = j[3 + e * 4] - Math.cos(s) * (j[3 + e * 4] - an), c = Math.cos(a), q = Math.sin(a), dx = V.x - x, dy = V.y - y; V.x = x + c * dx - q * dy; V.y = y + q * dx + c * dy; } }
    V.applyMatrix4(back); P.setXYZ(i, V.x, V.y, V.z); }
}
/** How far each foot has to be turned to stand flat, for the person being made ready. */
const LEVEL = [0, 0];
/** How far out to each side a person's feet stand in the pose they were made in (left, right). */
const feet: [number, number][] = [];
/** Seconds, for those who stand. */
export const TIME = { value: 0 };
/** Those whose own pose is a standing one. */
export const STANDERS = Array.from({ length: 18 }, (_, i) => i).filter(i => !(who[i].j[19] > 0));
/** What an instance says: its stride `f`, how much of a walk it is (0 to 1) in steps of eight, and which of eight colours it wears in steps of 128. */
export const gaitOf = (f: number, go: number, dress = 0) => f + 8 * Math.round(Math.max(0, Math.min(1, go)) * 15) + 128 * dress;
/** The same movement for the shadow it throws. */
export const shades = (i: number) => walks(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), i);
const HEAD = `
attribute vec4 limb; attribute vec2 arm; uniform vec4 uJ[5]; uniform vec2 uFeet; uniform float uTime; uniform float uWho; varying vec4 vDye;
#ifdef USE_INSTANCING
float gait() { return instanceMatrix[0].w; } mat4 plainIM() { mat4 m = instanceMatrix; m[0].w = 0.0; return m; }
float seed() { return instanceMatrix[0].x + instanceMatrix[2].x; }
#define instanceMatrix plainIM()
#else
float gait() { return 0.0; } float seed() { return 0.0; }
#endif
vec4 dye() { float d = floor(gait() / 128.0), c = floor(arm.x * 0.5 + 0.001); if (d < 0.5 || c < 0.5) return vec4(0.0); float k = mod(d + uWho * 3.0, 8.0);
  if (d > 7.5) return vec4(c < 1.5 ? vec3(0.44, 0.33, 0.17) : vec3(0.36, 0.26, 0.13), 0.94);
  if (c < 1.5) return vec4(k < 1.0 ? vec3(0.62, 0.70, 0.78) : k < 2.0 ? vec3(0.42, 0.07, 0.09) : k < 3.0 ? vec3(0.72, 0.45, 0.10) : k < 4.0 ? vec3(0.10, 0.17, 0.36) : k < 5.0 ? vec3(0.20, 0.30, 0.16) : k < 6.0 ? vec3(0.74, 0.70, 0.62) : k < 7.0 ? vec3(0.08, 0.33, 0.34) : vec3(0.62, 0.25, 0.30), 0.85);
  k = mod(d * 3.0 + uWho, 5.0); return vec4(k < 1.0 ? vec3(0.09, 0.10, 0.13) : k < 2.0 ? vec3(0.34, 0.28, 0.20) : k < 3.0 ? vec3(0.13, 0.18, 0.28) : k < 4.0 ? vec3(0.25, 0.25, 0.26) : vec3(0.20, 0.13, 0.09), 0.8); }
vec2 turnAt(vec2 p, vec2 c, float a) { float s = sin(a), k = cos(a); p -= c; return c + vec2(k * p.x - s * p.y, s * p.x + k * p.y); }
vec3 stride(vec3 p) {
  vec2 aw = vec2(arm.x - 2.0 * floor(arm.x * 0.5 + 0.001), arm.y); float G = mod(gait(), 128.0), go = min(1.0, floor(G / 8.0) / 15.0), f = mod(G, 8.0), ph = f * 7.0 + seed() * 5.0, A = uJ[4].z * go, idle = 1.0 - go, now = 9.0, was = 9.0; bool can = uJ[4].w > 0.5; vec2 o = p.xy, r = p.xy;
  float shift = sin(uTime * 0.55 + ph) * 0.8 + sin(uTime * 0.23 + ph * 1.7) * 0.5, hand = idle * smoothstep(0.35, 0.8, sin(uTime * 0.47 + ph * 2.1)) * (0.45 + 0.22 * sin(uTime * 3.1 + ph));
  for (int s = 0; s < 2; s++) { float q = f + float(s) * 3.14159265, side = float(s) * 2.0 - 1.0, t0 = uJ[2][s * 2], s0 = uJ[2][s * 2 + 1], th = A * sin(q) + 0.05 + idle * side * 0.05, kn = 0.07 + 2.2 * A * pow(max(0.0, cos(q - 0.25)), 1.6) + idle * max(0.0, shift * side) * 0.09; vec2 hip = uJ[s].xy, knee = uJ[s].zw; if (!can) { th = t0; kn = t0 - s0; } vec2 k2 = turnAt(knee, hip, th - t0); float l = distance(hip, knee);
    r += limb[s] * (turnAt(o, hip, th - t0) - o) + limb[2 + s] * (turnAt(o, knee, th - kn - s0) + k2 - knee - o); now = min(now, -l * cos(th) - l * cos(th - kn)); was = min(was, -l * cos(t0) - l * cos(s0));
    vec2 sh = s == 0 ? uJ[3].xy : uJ[3].zw; float a0 = uJ[4][s], a1 = can ? mix(0.1, (uJ[4].x + uJ[4].y) * 0.5 - A * 0.85 * sin(q), go) + (s == 0 ? hand : 0.0) : a0; a1 += idle * 0.035 * sin(uTime * 1.3 + ph + float(s) * 2.0); r += aw[s] * (turnAt(o, sh, a1 - a0) - o); }
  // seen from the front: feet land close to one line under the hips, standing ones a little apart, and the arms hang by the sides
  float in_ = 0.0, low = clamp((uJ[0].y - p.y) / uJ[0].y, 0.0, 1.0); for (int s = 0; s < 2; s++) { float side = float(s) * 2.0 - 1.0, to = side * min(abs(uFeet[s]), mix(0.1, 0.05, go)); in_ += (limb[s] + limb[2 + s]) * (to - uFeet[s]) * low; if (can) in_ -= side * aw[s] * 0.05 * max(0.0, (s == 0 ? uJ[3].y : uJ[3].w) - p.y); }
  r.y += was - now; float up = smoothstep(0.0, uJ[0].y, p.y), top = max(0.0, p.y - uJ[0].y); vec3 v = vec3(r.x + idle * top * 0.03 * sin(uTime * 0.4 + ph * 1.3), r.y, p.z + in_ + idle * shift * (0.028 * up - 0.03 * top));
  float turn = idle * smoothstep(uJ[3].y + 0.03, uJ[3].y + 0.13, p.y) * 0.55 * clamp(1.7 * sin(uTime * 0.37 + ph * 1.9) + 0.6 * sin(uTime * 0.9 + ph), -1.0, 1.0), c = cos(turn), k = sin(turn); vec2 n = vec2(uJ[3].x + 0.01, idle * shift * (0.028 - 0.03 * top)); v.xz = n + mat2(c, k, -k, c) * (v.xz - n); return v; }
`;
const done = new WeakSet<THREE.Material>();
/** Teaches one of person `i`'s materials to walk. Materials alike share one program. */
export function walks(m: THREE.Material, i: number) {
  if (done.has(m)) return m; done.add(m); const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), j = new Float32Array(who[i].j);
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uJ = { value: j }; s.uniforms.uFeet = { value: new THREE.Vector2(...(feet[i] ?? [0, 0])) }; s.uniforms.uTime = TIME; s.uniforms.uWho = { value: i }; if (s.fragmentShader.includes('#include <color_fragment>')) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vDye;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float l = sqrt(max(0.0, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)))); diffuseColor.rgb = mix(diffuseColor.rgb, vDye.rgb * (0.55 + 0.6 * l), vDye.a); }'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = stride(transformed); vDye = dye();'); }; m.customProgramCacheKey = () => 'walk' + key; return m;
}
