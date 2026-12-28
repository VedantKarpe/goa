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
  const b = await (bytes ??= unzip(FILE).then(a => new Uint8Array(a))); o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const n = m.geometry.attributes.position.count, at = who[i].at[(m.material as THREE.Material).name], L = new Float32Array(n * 4), A = new Float32Array(n * 2); if (at && at[1] === n) for (let k = 0; k < n; k++) { const s = (at[0] + k) * 6; for (let c = 0; c < 4; c++) L[k * 4 + c] = b[s + c] / 255; A[k * 2] = b[s + 4] / 255; A[k * 2 + 1] = b[s + 5] / 255; } m.geometry.setAttribute('limb', new THREE.BufferAttribute(L, 4)); m.geometry.setAttribute('arm', new THREE.BufferAttribute(A, 2)); });
}
/** Seconds, for those who stand. */
export const TIME = { value: 0 };
/** Those whose own pose is a standing one. */
export const STANDERS = Array.from({ length: 18 }, (_, i) => i).filter(i => !(who[i].j[19] > 0));
/** What an instance says: its stride `f`, and how much of a walk it is (0 to 1) in steps of eight. */
export const gaitOf = (f: number, go: number) => f + 8 * Math.round(Math.max(0, Math.min(1, go)) * 15);
/** The same movement for the shadow it throws. */
export const shades = (i: number) => walks(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), i);
const HEAD = `
attribute vec4 limb; attribute vec2 arm; uniform vec4 uJ[5]; uniform float uTime;
#ifdef USE_INSTANCING
float gait() { return instanceMatrix[0].w; } mat4 plainIM() { mat4 m = instanceMatrix; m[0].w = 0.0; return m; }
float seed() { return instanceMatrix[0].x + instanceMatrix[2].x; }
#define instanceMatrix plainIM()
#else
float gait() { return 0.0; } float seed() { return 0.0; }
#endif
vec2 turnAt(vec2 p, vec2 c, float a) { float s = sin(a), k = cos(a); p -= c; return c + vec2(k * p.x - s * p.y, s * p.x + k * p.y); }
vec3 stride(vec3 p) {
  float G = gait(), go = min(1.0, floor(G / 8.0) / 15.0), f = mod(G, 8.0), ph = f * 7.0 + seed() * 5.0, A = uJ[4].z * go, idle = 1.0 - go, now = 9.0, was = 9.0; bool can = uJ[4].w > 0.5; vec2 o = p.xy, r = p.xy;
  float shift = sin(uTime * 0.55 + ph) * 0.8 + sin(uTime * 0.23 + ph * 1.7) * 0.5, hand = idle * smoothstep(0.35, 0.8, sin(uTime * 0.47 + ph * 2.1)) * (0.45 + 0.22 * sin(uTime * 3.1 + ph));
  for (int s = 0; s < 2; s++) { float q = f + float(s) * 3.14159265, side = float(s) * 2.0 - 1.0, t0 = uJ[2][s * 2], s0 = uJ[2][s * 2 + 1], th = A * sin(q) + 0.05 + idle * side * 0.05, kn = 0.07 + 2.2 * A * pow(max(0.0, cos(q - 0.25)), 1.6) + idle * max(0.0, shift * side) * 0.09; vec2 hip = uJ[s].xy, knee = uJ[s].zw; if (!can) { th = t0; kn = t0 - s0; } vec2 k2 = turnAt(knee, hip, th - t0); float l = distance(hip, knee);
    r += limb[s] * (turnAt(o, hip, th - t0) - o) + limb[2 + s] * (turnAt(o, knee, th - kn - s0) + k2 - knee - o); now = min(now, -l * cos(th) - l * cos(th - kn)); was = min(was, -l * cos(t0) - l * cos(s0));
    vec2 sh = s == 0 ? uJ[3].xy : uJ[3].zw; float a0 = uJ[4][s], a1 = can ? mix(0.1, (uJ[4].x + uJ[4].y) * 0.5 - A * 0.85 * sin(q), go) + (s == 0 ? hand : 0.0) : a0; a1 += idle * 0.035 * sin(uTime * 1.3 + ph + float(s) * 2.0); r += arm[s] * (turnAt(o, sh, a1 - a0) - o); }
  r.y += was - now; float up = smoothstep(0.0, uJ[0].y, p.y), top = max(0.0, p.y - uJ[0].y); vec3 v = vec3(r.x + idle * top * 0.03 * sin(uTime * 0.4 + ph * 1.3), r.y, p.z + idle * shift * (0.028 * up - 0.03 * top));
  float turn = idle * smoothstep(uJ[3].y + 0.03, uJ[3].y + 0.13, p.y) * 0.55 * clamp(1.7 * sin(uTime * 0.37 + ph * 1.9) + 0.6 * sin(uTime * 0.9 + ph), -1.0, 1.0), c = cos(turn), k = sin(turn); vec2 n = vec2(uJ[3].x + 0.01, idle * shift * (0.028 - 0.03 * top)); v.xz = n + mat2(c, k, -k, c) * (v.xz - n); return v; }
`;
const done = new WeakSet<THREE.Material>();
/** Teaches one of person `i`'s materials to walk. Materials alike share one program. */
export function walks(m: THREE.Material, i: number) {
  if (done.has(m)) return m; done.add(m); const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), j = new Float32Array(who[i].j);
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uJ = { value: j }; s.uniforms.uTime = TIME; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = stride(transformed);'); }; m.customProgramCacheKey = () => 'walk' + key; return m;
}
