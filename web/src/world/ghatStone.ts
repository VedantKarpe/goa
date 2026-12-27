// The stone of the Ghats round Tambdi Surla: what it looks like (worked out in the shader from where a point is, so nothing
// is stretched), and the blocks and river stones it breaks into. Used by the waterfall and by the stream at the temple.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };

/** Random numbers in a picture, made once: noise looked up in it costs a fraction of noise worked out, and the shaders that use it are
 *  ready in a second instead of ten. */
let grain: THREE.DataTexture | null = null;
export function grainTexture(): THREE.DataTexture {
  if (grain) return grain; const S = 256, half = THREE.DataUtils.toHalfFloat, a = new Uint16Array(S * S * 2), v = new Float32Array(S * S); let s = 1234567; for (let i = 0; i < v.length; i++) { s = (s * 16807) % 2147483647; v[i] = s / 2147483647; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { a[(y * S + x) * 2] = half(v[y * S + x]); a[(y * S + x) * 2 + 1] = half(v[((y + 17) % S) * S + (x + 37) % S]); }   // (the second is the first a step on: two layers of depth in one look)
  grain = new THREE.DataTexture(a, S, S, THREE.RGFormat, THREE.HalfFloatType); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.minFilter = grain.magFilter = THREE.LinearFilter; grain.needsUpdate = true; return grain;
}
/** dh, dn and n3 (hash, noise on a plane, noise in space) out of that picture; set the uniform uGrain. */
export const GRAIN = `uniform highp sampler2D uGrain;
float dh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float dn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(uGrain, (i + f + 0.5) / 256.0, 0.0).r; }
float n3(vec3 p) { float i = floor(p.z), f = fract(p.z); f = f * f * (3.0 - 2.0 * f); vec2 q = p.xy + i * vec2(37.0, 17.0), k = floor(q), g = fract(q); g = g * g * (3.0 - 2.0 * g); vec2 r = textureLod(uGrain, (k + g + 0.5) / 256.0, 0.0).rg; return mix(r.x, r.y, f); }
`;
/** Stone, the same on the falls' face, the gorge's sides and the loose blocks, worked out from where a point is (metres):
 *  its colour, and its small relief for the light to catch. Ghat basalt and gneiss: dark brown-grey, split along level
 *  joints, paler where it dries, lichen in patches. */
export const STONE = `
// split into slabs: level beds, each broken across by joints of its own. How far the nearest joint is (m), the slab's number, how it tilts here
vec3 slab(vec3 p, float h) { p += (vec3(dn(p.xy * 0.33 / h), dn(p.yz * 0.33 / h + 31.0), dn(p.zx * 0.33 / h + 57.0)) - 0.5) * 1.7 * h; float y = (p.y + p.x * 0.27 - p.z * 0.19) / h; y += 0.42 * sin(y * 1.9) + 0.2 * sin(y * 0.83 + 2.0); float k = floor(y), r = dh(vec2(k, 7.0 + h)), an = r * 3.1; y -= k;
  vec2 q = vec2(p.x * cos(an) - p.z * sin(an), p.x * sin(an) + p.z * cos(an)) / (h * (1.3 + 2.6 * r)) + r * 19.0, c = floor(q), f = q - c, e = min(f, 1.0 - f) * h * 1.5; float id = dh(c + k * 13.7); return vec3(min(min(e.x, e.y) + h * 0.10 * step(0.45, fract(id * 5.7)), min(y, 1.0 - y) * h), id, (f.x - 0.5) * (id - 0.5) + (f.y - 0.5) * (fract(id * 7.3) - 0.5) + (y - 0.5) * (fract(id * 3.1) - 0.5)); }
/** (colour, relief in metres) */
vec4 stone(vec3 p, float nr, float md) {
  float a = n3(p * 0.6 + 3.0), g = 0.5, h = 0.0; vec3 c = mix(vec3(0.058, 0.052, 0.046), vec3(0.140, 0.122, 0.104), smoothstep(0.2, 0.8, a));
  if (md > 0.0) { vec3 A = slab(p, 1.35), B = slab(p + 40.0, 0.5); float open = smoothstep(0.30, 0.62, a);  c *= mix(1.0, (0.72 + 0.56 * A.y) * (0.86 + 0.28 * B.y) * mix(1.0, 0.45 + 0.55 * smoothstep(0.0, 0.16, A.x), 0.25 + 0.65 * open) * mix(1.0, 0.74 + 0.26 * smoothstep(0.0, 0.07, B.x), open), md); h += md * (0.10 * smoothstep(0.0, 0.10, A.x) + 0.85 * A.z + 0.030 * smoothstep(0.0, 0.05, B.x) + 0.20 * B.z); }
  float li = n3(p * 1.4 + 40.0); c = mix(c, vec3(0.185, 0.180, 0.160), smoothstep(0.62, 0.80, li) * 0.45);
  if (nr > 0.0) { float f1 = n3(p * 6.0), f2 = n3(p * 21.0); c *= 1.0 + nr * ((f1 - 0.5) * 0.6 + (f2 - 0.5) * 0.5); h += nr * (0.050 * f1 + 0.016 * f2); }
  return vec4(c, h); }
vec3 bumped(vec3 N, vec3 vp, float h) { vec3 sx = dFdx(vp), sy = dFdy(vp), r1 = cross(sy, N), r2 = cross(N, sx); float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(dt) * N - gr); }
`;

/** Stone keeps its own grey under a blue sky (goes before opaque_fragment). */
export const STONE_GREY = (much = '0.8') => `{ float ol = dot(outgoingLight, vec3(0.333)), dl = max(0.004, dot(diffuseColor.rgb, vec3(0.333))); outgoingLight = mix(outgoingLight, diffuseColor.rgb / dl * ol * vec3(1.02, 1.0, 0.96), ${much}); }\n#include <opaque_fragment>`;

/** A block split from the ledges and rolled about by the floods: flat breaks, its edges worn round. */
export function block(seed: number, detail: number): THREE.BufferGeometry {
  const g0 = new THREE.IcosahedronGeometry(1, detail); g0.deleteAttribute('uv'); g0.deleteAttribute('normal'); const g = mergeVertices(g0), p = g.attributes.position, h = (k: number) => hsh(seed * 5.77 + k * 2.13), v = new THREE.Vector3(), cut: [THREE.Vector3, number][] = [];
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) cut.push([new THREE.Vector3(x + (h(cut.length) - 0.5) * 0.7, y + (h(cut.length + 20) - 0.5) * 0.7, z + (h(cut.length + 40) - 0.5) * 0.7).normalize(), 0.80 + 0.2 * h(cut.length + 60)]);
  for (let i = 0; i < 7; i++) cut.push([new THREE.Vector3(h(i + 80) - 0.5, h(i + 90) - 0.5, h(i + 100) - 0.5).normalize(), 0.88 + 0.22 * h(i + 110)]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let a = 0; for (const [n, d] of cut) a += Math.max(0, n.dot(v) / d) ** 30; const r = a ** (-1 / 30); p.setXYZ(i, v.x * r, v.y * r, v.z * r); }
  g.computeVertexNormals(); return g;
}
