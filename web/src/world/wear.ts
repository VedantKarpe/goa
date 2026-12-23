// Worn streets: Panjim's asphalt is never one smooth grey. Faded patches, darker squares where it was dug up and
// patched, thin cracks; road paint worn away in places; pavement slabs each a slightly different red, some broken.
import type * as THREE from 'three';
import { NEW_LOOK, CLEAR } from './look';

const NOISE = `
varying vec3 vWp;
float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wH(i), wH(i + vec2(1, 0)), f.x), mix(wH(i + vec2(0, 1)), wH(i + vec2(1, 1)), f.x), f.y); }
`;
const WORN: Record<'asphalt' | 'paint' | 'pavement', string> = {
  asphalt: `{ vec2 p = vWp.xz; float a = wN(p * 0.07), b = wN(p * 0.5), c = wN(p * 2.3);
    diffuseColor.rgb *= 0.8 + 0.32 * a + 0.12 * b + 0.06 * c;
    vec2 cell = floor(p / 3.2); if (wH(cell) > 0.94) diffuseColor.rgb *= 0.7;
    if (abs(wN(p * 0.32) - 0.5) < 0.011 || abs(wN(p * 0.9 + 17.0) - 0.5) < 0.006) diffuseColor.rgb *= 0.7; }`,
  paint: `{ float n = wN(vWp.xz * 0.45) * 0.7 + wN(vWp.xz * 3.0) * 0.3; if (n < 0.36) discard; diffuseColor.rgb *= 0.8 + 0.25 * n; }`,
  pavement: `{ vec2 cell = floor(vWp.xz / 1.1); float h = wH(cell); diffuseColor.rgb *= 0.85 + 0.25 * h;
    vec2 f = fract(vWp.xz / 1.1); if (min(f.x, f.y) < 0.06) diffuseColor.rgb *= 0.75; if (h > 0.96) diffuseColor.rgb = vec3(0.42, 0.4, 0.36); }`,
};

// the painted look: tidy and clean, like a hand-painted city-builder (a faint even grain only)
const CLEAN: Record<'asphalt' | 'paint' | 'pavement', string> = {
  asphalt: `{ vec2 p = vWp.xz; diffuseColor.rgb *= 0.95 + 0.07 * wN(p * 0.05) + 0.03 * wN(p * 0.6); }`,
  paint: `{ }`,
  pavement: `{ vec2 q = vWp.xz / 1.4, f = fract(q), w = max(fwidth(q), vec2(1e-4)); diffuseColor.rgb *= 0.97 + 0.05 * wH(floor(q));
    float j = 1.0 - min(smoothstep(0.04 - w.x, 0.04 + w.x, f.x), smoothstep(0.04 - w.y, 0.04 + w.y, f.y));   // the joints, their edges smoothed over a pixel
    diffuseColor.rgb *= 1.0 - 0.1 * j * (1.0 - smoothstep(0.03, 0.12, max(w.x, w.y))); }`,   // (and gone once a joint is thinner than a pixel: far off they sparkled as the camera moved)
};
// the clear look: sun-bleached grey asphalt with its grain, long soft stains, tar-sealed cracks and dug-up patches; slabs with dirt in the joints
const FINE: Record<'asphalt' | 'paint' | 'pavement', string> = {
  asphalt: `{ vec2 p = vWp.xz; float px = max(fwidth(p.x), fwidth(p.y)), fn = 1.0 - smoothstep(0.05, 0.3, px), md = 1.0 - smoothstep(0.25, 0.9, px); float a = wN(p * 0.06), b = wN(p * 0.4), c = wN(p * 1.9);
    vec3 as = mix(vec3(0.185, 0.180, 0.172), vec3(0.245, 0.238, 0.225), a) * (0.88 + 0.16 * b + 0.08 * c); as *= 1.0 + (wH(floor(p * 14.0)) - 0.5) * 0.3 * fn;
    float pa = step(0.955, wH(floor(p / vec2(3.7, 2.6)))); as *= 1.0 - 0.24 * pa * md;
    float cr = min(abs(wN(p * 0.27) - 0.5) / 0.009, abs(wN(p * 0.55 + 17.0) - 0.5) / 0.008); as *= 1.0 - 0.2 * (1.0 - smoothstep(0.4, 1.3, cr)) * md * smoothstep(0.55, 0.75, wN(p * 0.03 + 8.0));
    as *= 1.0 - 0.25 * smoothstep(0.78, 0.95, wN(p * 0.7 + 31.0)); diffuseColor.rgb = as; }`,
  paint: `{ float n = wN(vWp.xz * 0.45) * 0.6 + wN(vWp.xz * 4.0) * 0.4; diffuseColor.rgb *= 0.6 + 0.3 * smoothstep(0.2, 0.55, n); }`,
  pavement: `{ vec2 q = vWp.xz / 0.9, f = fract(q), w = max(fwidth(q), vec2(1e-4)); float far = 1.0 - smoothstep(0.12, 0.45, max(w.x, w.y)), a = wN(vWp.xz * 0.12), b = wN(vWp.xz * 0.9);
    vec3 s = mix(vec3(0.34, 0.31, 0.27), vec3(0.45, 0.42, 0.37), a) * (0.86 + 0.18 * b) * (1.0 + (wH(floor(q)) - 0.5) * 0.2 * far);
    float j = 1.0 - min(smoothstep(0.04 - w.x, 0.04 + w.x, f.x), smoothstep(0.04 - w.y, 0.04 + w.y, f.y)); s *= 1.0 - 0.4 * j * far; diffuseColor.rgb = s; }`,
};
const LOOK = CLEAR ? FINE : NEW_LOOK ? CLEAN : WORN;

export function wear(m: THREE.Material, kind: keyof typeof LOOK) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = NOISE + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + LOOK[kind]);
  };
  m.customProgramCacheKey = () => 'wear-' + kind;
}
