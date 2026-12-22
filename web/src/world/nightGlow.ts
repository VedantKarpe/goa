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
