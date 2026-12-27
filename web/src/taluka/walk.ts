// The people's walk: thighs, shins and arms turned at their joints on the graphics card, each corner by how much it follows them
// (limbs.bin and limbs.json, made by tools/taluka/limbs.py). An instance says how far through its stride it is; 0 stands still.
import * as THREE from 'three';
import FILE from './limbs.bin?url';
import J from './limbs.json';

type Who = { j: number[]; at: Record<string, [number, number]> };
const who = J as unknown as Record<string, Who>; let bytes: Promise<Uint8Array> | null = null;
/** Metres walked in one whole stride (two steps), and whether this one's arms swing. */
export const STRIDE = Array.from({ length: 18 }, (_, i) => { const j = who[i].j; return 4 * Math.sin(j[18]) * (j[1] - 0.06); });
/** Those posed to be walking (the others stand and talk or look at a phone, and may stay so). */
export const WALKERS = Array.from({ length: 18 }, (_, i) => i).filter(i => who[i].j[19] > 0);
/** Gives a person's meshes their limb weights, before anything is cut or joined. */
export async function limbs(o: THREE.Object3D, i: number) {
  const b = await (bytes ??= fetch(FILE).then(r => r.arrayBuffer()).then(a => new Uint8Array(a))); o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const n = m.geometry.attributes.position.count, at = who[i].at[(m.material as THREE.Material).name], L = new Float32Array(n * 4), A = new Float32Array(n * 2); if (at && at[1] === n) for (let k = 0; k < n; k++) { const s = (at[0] + k) * 6; for (let c = 0; c < 4; c++) L[k * 4 + c] = b[s + c] / 255; A[k * 2] = b[s + 4] / 255; A[k * 2 + 1] = b[s + 5] / 255; } m.geometry.setAttribute('limb', new THREE.BufferAttribute(L, 4)); m.geometry.setAttribute('arm', new THREE.BufferAttribute(A, 2)); });
}
const HEAD = `
attribute vec4 limb; attribute vec2 arm; uniform vec4 uJ[5];
#ifdef USE_INSTANCING
float gait() { return instanceMatrix[0].w; } mat4 plainIM() { mat4 m = instanceMatrix; m[0].w = 0.0; return m; }
#define instanceMatrix plainIM()
#else
float gait() { return 0.0; }
#endif
vec2 turnAt(vec2 p, vec2 c, float a) { float s = sin(a), k = cos(a); p -= c; return c + vec2(k * p.x - s * p.y, s * p.x + k * p.y); }
vec3 stride(vec3 p) {
  float f = gait(); if (f == 0.0) return p; float A = uJ[4].z, now = 9.0, was = 9.0; vec2 o = p.xy, r = p.xy;
  for (int s = 0; s < 2; s++) { float q = f + float(s) * 3.14159265, th = A * sin(q) + 0.05, kn = 0.07 + 2.2 * A * pow(max(0.0, cos(q - 0.25)), 1.6), t0 = uJ[2][s * 2], s0 = uJ[2][s * 2 + 1]; vec2 hip = uJ[s].xy, knee = uJ[s].zw, k2 = turnAt(knee, hip, th - t0); float l = distance(hip, knee);
    r += limb[s] * (turnAt(o, hip, th - t0) - o) + limb[2 + s] * (turnAt(o, knee, th - kn - s0) + k2 - knee - o); now = min(now, -l * cos(th) - l * cos(th - kn)); was = min(was, -l * cos(t0) - l * cos(s0));
    if (uJ[4].w > 0.5) { vec2 sh = s == 0 ? uJ[3].xy : uJ[3].zw; float a0 = uJ[4][s], a1 = (uJ[4].x + uJ[4].y) * 0.5 - A * 0.85 * sin(q); r += arm[s] * (turnAt(o, sh, a1 - a0) - o); } }
  r.y += was - now; return vec3(r, p.z); }
`;
const done = new WeakSet<THREE.Material>();
/** Teaches one of person `i`'s materials to walk. Materials alike share one program. */
export function walks(m: THREE.Material, i: number) {
  if (done.has(m)) return m; done.add(m); const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), j = new Float32Array(who[i].j);
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uJ = { value: j }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = stride(transformed);'); }; m.customProgramCacheKey = () => 'walk' + key; return m;
}
