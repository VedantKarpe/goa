// Lights that belong to a thing, not to the street: a ship's strings of bulbs and lit windows, Atal Setu's coloured
// cables, and how they shine on the water. One material does for them all: every point of a model carries the colour it
// glows in once it is dark (`aNight`), or a place on the colour wheel (x below zero), which drifts slowly.
import * as THREE from 'three';

export const nightGlow = { on: { value: 0 }, time: { value: 0 } };
/** The attribute's value for a slowly changing colour: `hue` 0 to 1 round the wheel, its strength. */
export const hueLight = (hue: number, k = 1): [number, number, number] => [-1 - (((hue % 1) + 1) % 1), k, 0];

const HUE = `vec3 nHue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
vec3 nLight(vec3 a, float t) { return a.x < 0.0 ? mix(vec3(0.06), nHue(-a.x - 1.0 + 0.045 * sin(t * 0.35)), 0.94) * a.y : a; }
`;
let mat: THREE.MeshLambertMaterial | null = null;
export function glowMaterial(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uNightOn = nightGlow.on; sh.uniforms.uNightT = nightGlow.time;
    sh.vertexShader = 'attribute vec3 aNight; varying vec3 vNight; uniform float uNightT;\n' + HUE + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNight = nLight(aNight, uNightT);');
    sh.fragmentShader = 'varying vec3 vNight; uniform float uNightOn;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vNight * uNightOn;');
  };
  mat.customProgramCacheKey = () => 'night-glow'; return mat;
}

/** A pool of light on the water: centre, half-length and half-width (turned by `yaw`), its colour (as `aNight`). */
export interface Pool { x: number; z: number; a: number; b: number; yaw?: number; c: [number, number, number]; soft?: boolean }
let poolMat: THREE.ShaderMaterial | null = null;
/** The lights' reflections: long broken streaks that run toward whoever looks, as on a rippled river. */
export function waterPools(pools: Pool[]): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], mid: number[] = [], idx: number[] = [];
  pools.forEach((p, k) => {
    const c = Math.cos(p.yaw ?? 0), s = Math.sin(p.yaw ?? 0);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p.x + c * u * p.a - s * v * p.b, 0, p.z + s * u * p.a + c * v * p.b); uv.push(p.soft === false ? 0 : u, v); col.push(...p.c); mid.push(p.x, p.z); }
    idx.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4, k * 4 + 3, k * 4 + 2);
  });
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aNight', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 2));
  poolMat ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNightOn: nightGlow.on, uNightT: nightGlow.time },
    vertexShader: `attribute vec3 aNight; attribute vec2 aMid; varying vec3 vN; varying vec2 vU; varying vec3 vW; varying vec2 vDir; uniform float uNightT;
${HUE}void main() { vU = uv; vN = nLight(aNight, uNightT); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec2 m = (modelMatrix * vec4(aMid.x, 0.0, aMid.y, 1.0)).xz; vDir = cameraPosition.xz - m; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN; varying vec2 vU; varying vec3 vW; varying vec2 vDir; uniform float uNightOn; uniform float uNightT;
float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 d = normalize(vW.xz - cameraPosition.xz); float r = length(vW.xz - cameraPosition.xz), a = atan(d.y, d.x);
  float across = a * max(30.0, length(vDir)), pr = fwidth(r), pa = fwidth(across);             // streaks run along the line of sight
  float s = 0.3 + 0.7 * smoothstep(0.25, 0.85, n(vec2(across / 3.4, r / 60.0 + 4.0)));
  // the ripples break them up: long low ones and short quick ones, each gone before it is finer than a pixel
  float w1 = n(vec2(across / 1.9 + uNightT * 0.1, r / 0.8 + uNightT * 0.7)), w2 = n(vec2(across / 0.8 - uNightT * 0.15, r / 0.3 + uNightT * 1.3 + 7.0));
  float rip = smoothstep(0.3, 0.85, mix(0.55, w1, 1.0 - smoothstep(0.3, 0.9, max(pr / 0.8, pa / 1.9))) * 0.62 + mix(0.5, w2, 1.0 - smoothstep(0.3, 0.9, max(pr / 0.3, pa / 0.8))) * 0.42);
  float f = max(0.0, 1.0 - vU.x * vU.x) * pow(max(0.0, 1.0 - abs(vU.y)), 2.2);
  gl_FragColor = vec4(vN * f * s * (0.12 + 1.15 * rip) * uNightOn, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(g, poolMat); m.renderOrder = 3; m.name = 'waterPools'; return m;
}

/** A lit bridge mirrored in the river (Atal Setu): from `a`, `len` metres along `u`, its deck `deck` m over the water, masts
 *  at `masts` with their cables, lamps every `lamp` m, over the water from `from` to `to` metres along it. */
export interface Mirrored { a: [number, number]; u: [number, number]; len: number; deck: number; masts: number[]; lamp: number; from: number; to: number }
/** One sheet over the river beside the bridge. Each point of it finds what the water mirrors there: the line of sight,
 *  turned up off the water, met with the bridge's own upright plane. So the streaks hang under the lights that make them
 *  and run toward whoever looks, with dark water between and beyond. */
export function bridgeMirror(b: Mirrored, reach = 1100): THREE.Mesh {
  const [ux, uz] = b.u, nx = -uz, nz = ux, pos: number[] = [];
  for (const [t, q] of [[b.from, -reach], [b.to, -reach], [b.to, reach], [b.from, -reach], [b.to, reach], [b.from, reach]]) pos.push(b.a[0] + ux * t + nx * q, 0, b.a[1] + uz * t + nz * q);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60,
    uniforms: { uNightOn: nightGlow.on, uNightT: nightGlow.time, uA: { value: new THREE.Vector2(...b.a) }, uU: { value: new THREE.Vector2(...b.u) }, uL: { value: new THREE.Vector4(b.len, b.deck, b.from, b.to) }, uM: { value: b.masts }, uLamp: { value: b.lamp } },
    vertexShader: `uniform vec2 uA, uU; varying vec2 vP; varying vec3 vC;
void main() { vec2 a = position.xz - uA; vP = vec2(dot(a, uU), dot(a, vec2(-uU.y, uU.x)));
  vec3 e = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vec2 c = e.xz - uA; vC = vec3(dot(c, uU), dot(c, vec2(-uU.y, uU.x)), e.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uNightOn, uNightT, uLamp; uniform vec4 uL; uniform float uM[${b.masts.length}]; varying vec2 vP; varying vec3 vC;
${HUE}float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  if (uNightOn < 0.002) discard;
  vec2 ray = vP - vC.xy; float r = length(ray), high = max(vC.z, 0.5), drift = 0.045 * sin(uNightT * 0.35);
  // the ripples: long low ones and short quick ones across the river, each gone before it is finer than a pixel
  float pr = fwidth(vP.y), pa = fwidth(vP.x);
  float k1 = 1.0 - smoothstep(0.3, 0.9, max(pr / 0.9, pa / 2.2)), k2 = 1.0 - smoothstep(0.3, 0.9, max(pr / 0.35, pa / 0.9));
  float w1 = n(vec2(vP.x / 2.2 + uNightT * 0.1, vP.y / 0.9 + uNightT * 0.7)), w2 = n(vec2(vP.x / 0.9 - uNightT * 0.15, vP.y / 0.35 + uNightT * 1.3 + 7.0));
  float rip = smoothstep(0.3, 0.85, mix(0.55, w1, k1) * 0.62 + mix(0.5, w2, k2) * 0.42);
  vec3 sum = vec3(0.0);
  float k = -vP.y / (abs(ray.y) < 0.01 ? 0.01 : ray.y);          // how far on, past the water, the mirrored line of sight meets the bridge
  if (k > 0.0 && k < 60.0) {
    float s = vP.x + ray.x * k + (w1 - 0.5) * k1 * 3.0, y = high * k, far = r * k, D = uL.y;
    float in1 = smoothstep(uL.z - 4.0, uL.z + 8.0, s) * (1.0 - smoothstep(uL.w - 8.0, uL.w + 4.0, s));
    float up = 6.0 + 0.1 * far, low = 17.0 + 0.05 * far;         // (ripples stretch a light toward you far more than sideways)
    float e = y > D ? (y - D) / up : (D - y) / low, line = exp(-e * e);
    float st = n(vec2(s / 3.1, 4.0)) * 0.65 + n(vec2(s / 1.3, 9.0)) * 0.35; st = 0.12 + 0.88 * smoothstep(0.38, 0.8, st);   // no two streaks alike
    sum += nHue(0.46 + 0.5 * clamp(s / uL.x, 0.0, 1.0) + drift) * line * st * 0.62;
    float lp = abs(fract((s - 18.0) / uLamp + 0.5) - 0.5) * uLamp; sum += vec3(1.0, 0.86, 0.62) * exp(-lp * lp / (1.0 + 0.00012 * far * far)) * line * (0.12 + 0.34 * h(vec2(floor((s - 18.0) / uLamp + 0.5), 3.0)));
    for (int i = 0; i < ${b.masts.length}; i++) {
      float m = s - uM[i], a = abs(m); if (a > 82.0) continue;
      float top = D + 42.0 * (1.0 - a / 80.0), body = smoothstep(top + up, top - up, y) * exp(-pow(max(0.0, D - y) / low, 2.0)), c = clamp((a - 10.0) / 6.2, 0.0, 10.0);
      sum += nHue((m < 0.0 ? 0.64 - 0.017 * c : 0.78 + 0.02 * c) + drift) * body * st * 0.3 * (1.0 - smoothstep(60.0, 80.0, a));
      sum += vec3(0.35, 0.95, 1.0) * exp(-a * a / 7.0) * smoothstep(D + 44.0 + up, D + 44.0 - up, y) * exp(-pow(max(0.0, D - y) / low, 2.0)) * 0.55;
    }
    sum *= in1 * (0.1 + 1.25 * rip);
  }
  float graze = 1.0 - high / length(vec2(r, high)); sum *= 0.3 + 0.7 * graze;                    // water mirrors most when seen along it
  // and what falls straight down on the water beside the deck
  sum += nHue(0.46 + 0.5 * clamp(vP.x / uL.x, 0.0, 1.0) + drift) * exp(-vP.y * vP.y / 420.0) * 0.1 * (0.4 + rip);
  gl_FragColor = vec4(sum * uNightOn * (1.0 - smoothstep(${(reach * 0.6).toFixed(1)}, ${reach.toFixed(1)}, abs(vP.y))), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 3; m.name = 'bridgeMirror'; return m;
}
