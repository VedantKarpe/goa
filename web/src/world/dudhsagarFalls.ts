// Dudhsagar Falls, from the user's photographs and the measured ground (world/patch.ts, tools/build_dudhsagar.py): the
// bare rock face, the strands of white water where they really run, the green pool behind the railway viaduct, the viaduct
// itself, the last fall into the swimming pool, its boulders, the swimmers in red life jackets, and the mist.
// After the monsoon (October to December): plenty of water, and the jeeps are running.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ground } from './data';
import { waterTime } from './terrain';
import { shrubGeo } from './trees';
import { WHITE_TALL, foamPicture } from './fallFoam';
import { LIGHT } from './look';

export const hsh = (a: number) => { const s = Math.sin(a * 91.7) * 43758.5; return s - Math.floor(s); };
export const NOISE = `float dh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float dn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dh(i), dh(i + vec2(1, 0)), f.x), mix(dh(i + vec2(0, 1)), dh(i + vec2(1, 1)), f.x), f.y); }
`;

/** How falling water moves. Every point of the rock knows its thread (metres across, `c`) and how many seconds the water
 *  took to get there (tools/build_dudhsagar_flow.py); a pattern of (thread, now - seconds) then runs down the strands,
 *  faster where it is steep. As in films of real falls the white comes in clumps that keep together: a pointed tip in
 *  front, a torn tail behind; the strands' edges swell and shrink as they pass. */
export const FLOW = `
float tongue(vec2 q, float s) {   // q: thread in columns, age in clumps
  float c = floor(q.x), r = dh(vec2(c, s)), y = q.y * (0.8 + 0.4 * r) + r * 17.0, k = floor(y), f = y - k, h = dh(vec2(c + s, k)), dx = abs(fract(q.x) - 0.5 - (h - 0.5) * 0.45) * 2.0;
  return smoothstep(0.0, 0.10, f - dx * dx * 0.42) * (1.0 - smoothstep(0.30, 1.0, f)) * (1.0 - smoothstep(0.35, 1.0, dx + 0.25 * f)) * (0.35 + 0.65 * h);
}
float sway(vec2 v, float t) { return dn(vec2(v.x * 0.22, (t - v.y) * 0.75)) + 0.5 * dn(vec2(v.x * 0.6 + 9.0, (t - v.y) * 1.7)) - 0.75; }
float clumps(vec2 v, float t, float px) {   // 0..1: how white the passing water is; px: metres to a pixel, small ones rest when they cannot be seen
  float a = t - v.y, w = (dn(vec2(v.x * 0.45, a * 1.5)) - 0.5) * 1.5, x = v.x + w;
  float k1 = 1.0 - smoothstep(0.5, 1.6, px), k2 = 1.0 - smoothstep(0.18, 0.6, px), k3 = 1.0 - smoothstep(0.04, 0.16, px);
  float big = max(tongue(vec2(x * 0.17, a * 0.62), 1.0), tongue(vec2(x * 0.17 + 0.5, a * 0.70), 2.0));
  float mid = max(tongue(vec2(x * 0.42, a * 0.85), 3.0), tongue(vec2(x * 0.42 + 0.5, a * 0.98), 4.0)) * k1;
  float sml = max(tongue(vec2(x * 1.2 + w, a * 1.5), 5.0), tongue(vec2(x * 1.2 + 0.5 - w, a * 1.75), 6.0)) * k2;
  float far = smoothstep(0.12, 0.6, px), silk = dn(vec2(v.x * 1.1 + w * 0.4, a * 0.55)) * 0.6 + dn(vec2(v.x * 2.9, a * 1.0)) * 0.4;   // long threads between the clumps
  float fine = (dn(vec2(x * 5.0, a * 5.0)) * 0.6 + dn(vec2(x * 13.0, a * 9.0)) * 0.4 - 0.5) * k3;
  return clamp((big * 0.45 + mid * 0.50 + sml * 0.40) * (1.0 - 0.45 * far) + (silk - 0.42) * (0.75 + 0.55 * far) + fine * 0.45 + 0.10 + 0.27 * far, 0.0, 1.0);
}
`;

/** The long joints of the slab (the drone film): dark cracks slanting down to the right across the whole face, branching,
 *  open here and closed there, with green growing out of them. `seam` is the same line for the bushes (shrubs()). An
 *  estimate of their spacing and slant from the film, not a survey. x = how deep in a crack, y = how green it is there. */
const seam = (x: number, y: number, z: number): number => { const c = (z - y) * 0.7, u = x * 0.74 + c * 0.67, v = c * 0.74 - x * 0.67, k = v / 19 + 0.28 * Math.sin(u * 0.04) + 0.06 * Math.sin(u * 0.13 + 2); return Math.abs(k - Math.floor(k) - 0.5) * 19; };
const JOINTS = `
vec2 joints(vec3 w, float px) {
  float c = (w.z - w.y) * 0.7, u = w.x * 0.74 + c * 0.67, v = c * 0.74 - w.x * 0.67, wob = (dn(vec2(u * 0.35, v * 0.2)) - 0.5) * 1.6;
  float k1 = v / 19.0 + 0.28 * sin(u * 0.04) + 0.06 * sin(u * 0.13 + 2.0), d1 = abs(fract(k1) - 0.5) * 19.0 + wob * 0.6;   // the great ones
  float k2 = (v + u * 0.22) / 6.5 + (dn(vec2(u * 0.05, floor(v / 13.0) * 3.1)) - 0.5) * 1.0, d2 = abs(fract(k2) - 0.5) * 6.5 + wob * 0.35;   // finer ones between
  float k3 = (u - v * 0.35) / 11.0 + (dn(vec2(v * 0.09, 7.0)) - 0.5) * 0.9, d3 = abs(fract(k3) - 0.5) * 11.0 + wob * 0.4;   // and across
  float o1 = smoothstep(0.25, 0.5, dn(vec2(u * 0.05, floor(k1) * 5.3))), o2 = smoothstep(0.42, 0.62, dn(vec2(u * 0.09 + 30.0, floor(k2) * 3.7))), o3 = smoothstep(0.5, 0.68, dn(vec2(v * 0.11 + 60.0, floor(k3) * 4.1)));
  float w1 = 0.10 + 0.42 * dn(vec2(u * 0.4, 3.0)) + px * 0.6, w2 = 0.05 + 0.14 * dn(vec2(u * 0.6, v * 0.6)) + px * 0.6, a = (1.0 - smoothstep(w1 * 0.4, w1 * 1.6, abs(d1))) * o1;
  a = max(a, (1.0 - smoothstep(w2 * 0.4, w2 * 1.8, abs(d2))) * o2 * 0.75 * min(1.0, 0.45 / w2)); a = max(a, (1.0 - smoothstep(w2 * 0.4, w2 * 1.8, abs(d3))) * o3 * 0.65 * min(1.0, 0.45 / w2));
  return vec2(a, (1.0 - smoothstep(0.6, 3.2, abs(d1))) * o1 * smoothstep(0.42, 0.62, dn(vec2(u * 0.12 + 11.0, v * 0.3))));
}
`;

/** Bare basalt: warm grey-brown, cracked and stained, near black where it is wet, green with moss at its edges. Works on
 *  any mesh with `aRock` (wet, moss); the relief finer than the mesh is in the shading. */
function rockMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 aRock; varying vec2 vRk; varying vec3 vRw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRk = aRock; vRw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec2 vRk; varying vec3 vRw;\n' + NOISE + JOINTS + `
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
        vec3 dry = mix(vec3(0.118, 0.090, 0.069), vec3(0.215, 0.163, 0.120), dn(ra * 0.07 + 5.0));
        dry = mix(dry, vec3(0.215, 0.125, 0.07), smoothstep(0.55, 0.85, dn(ra * vec2(0.13, 0.035) + 60.0)) * 0.5); dry = mix(dry, vec3(dot(dry, vec3(0.333))) * vec3(1.03, 0.98, 0.98), smoothstep(230.0, 243.0, vRw.y));      // rust-brown stains running down
        vec3 wetc = mix(vec3(0.022, 0.023, 0.027), vec3(0.055, 0.053, 0.055), dn(ra * 0.3));
        vec3 rc = mix(dry, wetc, clamp(vRk.x * 1.15 - 0.1 + (dn(ra * 0.2) - 0.5) * 0.3, 0.0, 0.92));
        rc *= mix(0.92, 0.72 + 0.28 * rel, rf); vec2 jt = joints(vRw, rpx); rc *= 1.0 - 0.78 * jt.x; rc = mix(rc, vec3(0.075, 0.115, 0.022), jt.y * 0.7 * (1.0 - jt.x));
        rc = mix(rc, mix(vec3(0.045, 0.085, 0.016), vec3(0.13, 0.18, 0.035), dn(ra * 0.5) * 0.6 + dn(ra * 2.2) * 0.4), smoothstep(0.25, 0.75, vRk.y + (dn(ra * 0.25 + 9.0) - 0.5) * 0.7));
        diffuseColor.rgb = rc;`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float hx = dFdx(rel), hy = dFdy(rel); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); normal = normalize(abs(dt) * normal - 0.6 * rf * sign(dt) * (hx * r1 + hy * r2)); }`);
  };
  m.customProgramCacheKey = () => 'dudh-rock'; return m;
}

/** The falls' face: broken basalt with the water running on it, both worked out beforehand by tools/build_dudhsagar_face.py
 *  (drops run down the broken rock along the strands of the photographs). Two pairs of pictures laid on it from above: the
 *  whole face at 0.4 m, the last fall over the swimming pool at 0.125 m. The game only makes the water move. */
const FACE = { face: [4120, 1600, 4300, 2144], low: [4162, 2004, 4238, 2110], threads: [4200, 1840, 4264, 1968] };
type Face = Record<string, { value: unknown }>;
function faceTextures(ox: number, oz: number): Face {
  const load = new THREE.TextureLoader(), b = `${import.meta.env.BASE_URL}data/goa/dudhsagar-`;
  const plain = (c: number[]): { value: THREE.Texture } => { const t = new THREE.DataTexture(new Uint8Array([...c, 255]), 1, 1); t.needsUpdate = true; return { value: t }; };   // what stands in until a picture is here: plain grey rock, no water, even foam
  const tex = (n: string, c: number[]) => { const u = plain(c); load.loadAsync(`${b}${n}.webp`).then(t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; u.value = t; }).catch(e => console.warn('dudhsagar', n, e)); return u; };
  const uFoam = plain([90, 60, 0]); void foamPicture().then(f => { uFoam.value = f.value; }).catch(e => console.warn('dudhsagar foam', e));
  return { uFoam, uFR: tex('face-rock', [127, 127, 158]), uFW: tex('face-water', [0, 127, 100]), uLR: tex('low-rock', [127, 127, 158]), uLW: tex('low-water', [0, 127, 100]), uTW: tex('threads', [0, 0, 0]), uTx: { value: new THREE.Vector4(...FACE.threads) }, uO: { value: new THREE.Vector2(ox, oz) }, uFx: { value: new THREE.Vector4(...FACE.face) }, uLx: { value: new THREE.Vector4(...FACE.low) } };
}
function faceMaterial(u: Face): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'attribute vec2 aRock, aFlow; varying vec2 vRk, vFl; varying vec3 vRw; varying vec3 vRn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRk = aRock; vFl = aFlow; vRw = (modelMatrix * vec4(position, 1.0)).xyz; vRn = normal;');
    sh.fragmentShader = 'uniform sampler2D uFR, uFW, uLR, uLW, uTW; uniform vec2 uO; uniform vec4 uFx, uLx, uTx; uniform float uTime; varying vec2 vRk, vFl; varying vec3 vRw; varying vec3 vRn;\n' + NOISE + JOINTS + FLOW + WHITE_TALL + `vec2 fsl;
float fcr;
vec3 facet(vec2 p) { vec2 i = floor(p), f = fract(p), at = vec2(0.0); float d1 = 9.0, d2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = o + vec2(dh(i + o), dh(i + o + 71.0)) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; at = i + o; } else if (d < d2) d2 = d; } fcr = smoothstep(0.0, 0.10, sqrt(d2) - sqrt(d1)); return vec3(dh(at + 5.0) - 0.5, dh(at + 23.0) - 0.5, dh(at + 47.0)); }   // which block this is: its tilt and its tone
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 P = vRw.xz - uO, lo = min(P - uLx.xy, uLx.zw - P); float inL = smoothstep(0.0, 3.0, min(lo.x, uLx.w - P.y)) * smoothstep(2006.0, 2009.0, P.y);
        vec2 uf = (P - uFx.xy) / (uFx.zw - uFx.xy), ul = (P - uLx.xy) / (uLx.zw - uLx.xy);
        vec3 rk = mix(texture2D(uFR, uf).rgb, texture2D(uLR, ul).rgb, inL), wt;
        // the strands themselves swing and swell as the water comes down them: the picture is read a little to the side
        vec2 sw = vec2(sway(vFl, uTime), 0.0) * mix(0.45, 0.30, inL); vec4 wf = texture2D(uFW, uf + sw / (uFx.zw - uFx.xy), 1.6), wl = texture2D(uLW, ul + sw / (uLx.zw - uLx.xy), 1.6); wt = vec3(mix(wf.r, wl.r, inL), mix(texture2D(uFW, uf).gb, texture2D(uLW, ul).gb, inL));
        vec2 ut = (P + sw * 0.25 - uTx.xy) / (uTx.zw - uTx.xy); float th = texture2D(uTW, ut, -0.6).r * step(abs(ut.x - 0.5), 0.499) * step(abs(ut.y - 0.5), 0.499);   // the fine threads
        float px = length(fwidth(P)), near = 1.0 - smoothstep(0.05, 0.3, px), onF = step(abs(uf.x - 0.5), 0.5) * step(abs(uf.y - 0.5), 0.5); wt.r *= onF; if (onF < 0.5) { rk = vec3(0.5, 0.5, 0.62); wt.b = 0.5; }
        // the rock: near black where it is wet, grey-brown slabs, ochre where it is dry
        float tn = wt.b + (dn(P * 0.9) - 0.5) * 0.12, gr = dn(P * 5.0) * 0.6 + dn(P * 14.0) * 0.4;
        float upr = smoothstep(230.0, 243.0, vRw.y);   // above the line grey with a violet cast, below it warm brown (the drone film)
        vec3 rc = mix(mix(vec3(0.022, 0.023, 0.028), vec3(0.046, 0.043, 0.042), inL), mix(vec3(0.205, 0.154, 0.114), vec3(0.122, 0.112, 0.114), upr), smoothstep(0.05, 0.55, tn)); rc = mix(rc, mix(vec3(0.350, 0.240, 0.165), vec3(0.196, 0.176, 0.172), upr), smoothstep(0.55, 0.95, tn));
        // the slab under the line, as in the drone film: orange where it stands beside the water, darker and browner away from it, stained in streaks down the slope; above it a little brown among the grey
        { float dw = (vRw.z - vRw.y) * 0.7, st = dn(vec2(vRw.x * 0.42 + dn(vec2(vRw.x * 0.1, dw * 0.08)) * 3.0, dw * 0.045)), pt = dn(P * vec2(0.055, 0.045) + 8.0), og = exp(-dot((P - vec2(4191.0, 2036.0)) * vec2(0.055, 0.032), (P - vec2(4191.0, 2036.0)) * vec2(0.055, 0.032)));
          rc *= mix(vec3(1.0), mix(vec3(0.58, 0.60, 0.62), vec3(1.16, 1.10, 1.02), clamp(pt * 0.75 + st * 0.5 - 0.12 + og * 0.6, 0.0, 1.0)), 1.0 - 0.45 * upr);
          rc *= mix(vec3(1.0), vec3(1.18, 1.04, 0.96), (og * (0.55 + 0.6 * st) + 0.35 * smoothstep(0.55, 0.8, pt)) * (1.0 - upr)); rc = mix(rc, rc * vec3(1.18, 0.98, 0.80), smoothstep(0.55, 0.78, dn(P * 0.06 + 40.0)) * upr); }
        // smaller breaks than the pictures hold, on every steepness: blocks each tilted and toned its own way
        vec2 fq = vec2(vRw.x + vRw.y * 0.45, (vRw.z - vRw.y) * 0.62 + vRw.x * 0.3); fq += (vec2(dn(fq * 0.7), dn(fq * 0.7 + 31.0)) - 0.5) * 1.6;
        vec2 fk = mix(vec2(1.0), vec2(1.25, 0.48), inL); float brk = smoothstep(0.38, 0.72, dn(fq * vec2(0.16, 0.07) + 70.0)) * inL; vec3 fa = facet(fq * vec2(0.55, 0.26) * fk); float ca = fcr; vec3 fb = facet(fq * vec2(1.5, 0.7) * fk + 11.0); float cb = fcr; float ka = 1.0 - smoothstep(0.25, 1.2, px), kb = 1.0 - smoothstep(0.07, 0.4, px);
        fsl = (fa.xy * ka * 0.55 + fb.xy * kb * 0.40);
        fsl *= mix(0.45, 0.85, inL); vec2 jt = joints(vRw, px); rc *= mix(0.62 + 0.62 * rk.b, 0.20 + 1.25 * rk.b, inL) * (1.0 + near * (gr - 0.5) * 0.5) * (1.0 + (fa.z - 0.5) * mix(0.22, 0.50, inL) * ka + (fb.z - 0.5) * mix(0.20, 0.42, inL) * kb) * mix(1.0, ca, (0.12 + 0.40 * brk) * ka * inL) * mix(1.0, cb, 0.38 * brk * kb) * (0.86 + 0.28 * dn(P * vec2(0.09, 0.05) + 3.0));
        rc *= 1.0 - 0.80 * jt.x; rc = mix(rc, vec3(0.075, 0.115, 0.022), jt.y * 0.75 * (1.0 - jt.x) * (1.0 - smoothstep(0.1, 0.4, wt.r)));
        rc = mix(rc, mix(vec3(0.030, 0.065, 0.012), vec3(0.115, 0.155, 0.030), dn(P * 0.5) * 0.6 + dn(P * 2.2) * 0.4), smoothstep(0.35, 0.7, vRk.y + (dn(P * 0.25 + 9.0) - 0.5) * 0.7) * 0.9);
        // the water on the rock itself: where there is little, lace, the stone showing through it; where there is much, closed and white
        float wa = 0.0, nr = 1.0 - smoothstep(0.02, 0.14, px); vec3 wc = vec3(0.0); th = min(1.0, th * (1.0 + 1.2 * smoothstep(0.12, 0.6, px)));
        if (wt.r > 0.012 || th > 0.01) { White wh = whiteTall(vFl, uTime, px); vec2 push = sw + vec2((wh.boil - 0.5) * 1.5 + (wh.fine - 0.5) * 0.7, 0.0) * mix(1.0, 0.6, inL);
          wt.r = mix(wt.r, mix(texture2D(uFW, uf + push / (uFx.zw - uFx.xy)).r, texture2D(uLW, ul + push / (uLx.zw - uLx.xy)).r, inL) * onF, 0.85) * mix(0.80, 1.0, inL);
          float run = wt.r * 0.86 + wh.lace * 0.52 + (wh.boil - 0.5) * 0.42 + (wh.fine - 0.5) * 0.16 * nr; wa = smoothstep(0.50, 0.74, run) * smoothstep(0.012, 0.07, wt.r); wa = max(wa, wh.drops * smoothstep(0.03, 0.2, wt.r) * 0.9);
          float bead = th * mix(0.35 + 1.1 * wh.lace + 0.5 * wh.fine, 1.0, smoothstep(0.2, 0.7, px)); wa = max(wa, smoothstep(0.04, 0.85, bead));   // the fine threads, white beads running down them
          float thin = 1.0 - smoothstep(0.4, 0.8, max(wt.r, 0.0)); wc = mix(vec3(0.225, 0.250, 0.290), vec3(0.700, 0.725, 0.755), clamp(mix(wh.lit, 0.35 + 0.55 * wh.lace + 0.3 * wh.fine, thin), 0.0, 1.0)); }
        diffuseColor.rgb = mix(rc, wc, wa);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 gn3 = normalize(vRn); vec2 sl = (rk.rg * 255.0 - 127.5) / 85.0; gn3 = normalize(gn3 / max(gn3.y, 0.25) - vec3(sl.x, 0.0, sl.y) * (1.0 - 0.45 * wa) * mix(0.62, 1.05, inL) - vec3(fsl.x, 0.0, fsl.y) * 1.7 * (1.0 - wa)); normal = normalize((viewMatrix * vec4(gn3, 0.0)).xyz); }`)
        .replace('#include <opaque_fragment>', `
        #if NUM_HEMI_LIGHTS > 0
        { float sh = 1.0 - clamp(dot(outgoingLight, vec3(0.333)) / max(0.01, dot(diffuseColor.rgb, vec3(0.333))) / 0.75, 0.0, 1.0); outgoingLight += diffuseColor.rgb * vec3(1.05, 1.0, 0.92) * min(1.0, dot(hemisphereLights[0].skyColor, vec3(0.333))) * sh * mix(0.75, 0.58, wa); }
        #endif
          // light thrown back from the bright water and the open sky: the shaded bank is not black
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.333))) * vec3(0.95, 1.0, 1.06), wa * 0.8);   // white water scatters the light: brighter than what it runs on, without a tint
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'dudh-face5'; return m;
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
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.155, 0.175, 0.125), fr * 0.5 + smoothstep(0.66, 0.82, r) * 0.08);     // the sky and the bright rock in it
        float fz = dn(q * 0.45 + uTime * 0.25) * 0.4 + dn(q * 1.3 - uTime * 0.5) * 0.35 + dn(q * 3.7 + uTime * 0.9) * 0.25, foam = (1.0 - smoothstep(-4.0, 6.0, hd + (fz - 0.5) * 13.0)) * (0.62 + 0.45 * fz); foam = max(foam, (1.0 - smoothstep(2.0, 16.0, hd)) * smoothstep(0.40, 0.95, dn(q * 0.9 - uTime * 0.2) * 0.45 + dn(q * 2.6 + uTime * 0.25) * 0.55) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.83, 0.83), min(1.0, foam));`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.333))) * vec3(1.12, 1.15, 1.17), min(1.0, foam) * 0.9);\n#include <opaque_fragment>');   // (foam is white in the shade too, not sky blue)
  };
  m.customProgramCacheKey = () => 'dudh-pool2' + hit.length; return m;
}

/** The foam that stands out from the rock, in layers one above the other (as at Tambdi Surla): only the biggest heads reach the
 *  outermost, so the water has a thickness you can look into, and no clean edge. */
const LAYERS = LIGHT ? 2 : 3;
function foamMaterial(u: Face): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime;
    const MAP = `uniform sampler2D uFW, uLW; uniform vec2 uO; uniform vec4 uFx, uLx;
float wet(vec2 P, float l) { vec2 lo = min(P - uLx.xy, uLx.zw - P); float inL = smoothstep(0.0, 3.0, min(lo.x, uLx.w - P.y)) * smoothstep(2006.0, 2009.0, P.y); vec2 uf = (P - uFx.xy) / (uFx.zw - uFx.xy);
  return mix(textureLod(uFW, uf, l).r, textureLod(uLW, (P - uLx.xy) / (uLx.zw - uLx.xy), l + 1.0).r, inL) * mix(0.80, 1.0, inL) * step(abs(uf.x - 0.5), 0.49) * step(abs(uf.y - 0.5), 0.499); }
`;
    sh.vertexShader = MAP + 'attribute vec2 aFlow; attribute float aLayer; varying vec2 vFl; varying vec3 vRw; varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vFl = aFlow; vH = aLayer; vRw = (modelMatrix * vec4(position, 1.0)).xyz; float deep = wet(vRw.xz - uO, 3.0); transformed += normalize(normal * vec3(1.0, 0.6, 1.0) + vec3(0.0, 0.1, 0.25)) * (0.15 + smoothstep(0.10, 0.80, deep) * (0.3 + 1.5 * aLayer));`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 near = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.8, 0.0)); gl_Position.z = near.z / near.w * gl_Position.w; }`);
    sh.fragmentShader = MAP + 'uniform float uTime; varying vec2 vFl; varying vec3 vRw; varying float vH;\n' + WHITE_TALL + sh.fragmentShader.replace('#include <color_fragment>', `
      { vec2 P = vRw.xz - uO; float px = length(fwidth(P)), l = max(0.0, log2(max(px, 0.01) / 0.3)), w = wet(P, l); if (w < 0.03 || smoothstep(0.02, 0.75, w) * 0.62 + 0.43 < vH * 0.62) discard; White wh = whiteTall(vFl + vec2(vH * 17.3, vH * 9.1), uTime, px);
      w = wet(P + vec2((wh.boil - 0.5) * 1.5 + (wh.fine - 0.5) * 0.45, 0.0), l);
      float heads = wh.boil * 0.66 + wh.fine * 0.34, high = smoothstep(0.10, 0.85, w) * 0.62 + heads * 0.75 - 0.32, a = smoothstep(vH * 0.62, vH * 0.62 + 0.34, high) * smoothstep(0.30, 0.72, w);
      a = max(a * (0.92 - 0.30 * vH), wh.drops * smoothstep(0.04, 0.30, w) * 0.85); if (a < 0.01) discard;
      diffuseColor.rgb *= mix(vec3(0.300, 0.330, 0.380), vec3(0.790, 0.818, 0.855), clamp(mix(wh.lit, wh.soft, smoothstep(0.55, 0.95, w) * 0.8) * 0.95 + 0.16 * (vH - 0.3) - 0.42 * (1.0 - smoothstep(0.45, 1.0, w)), 0.0, 1.0)); diffuseColor.a = a; }`);
  };
  m.customProgramCacheKey = () => 'dudh-foam4'; return m;
}

/** Spray: puffs of torn water thrown off the ledges and the foot, rising, falling and thinning out. All on the graphics
 *  chip. at: x, y, z, size; dir: the throw (m/s) and where in its life it starts. */
export function sprayPoints(at: number[], dir: number[]): THREE.Points {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 4 < 3), 3)); geo.setAttribute('aS', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 4 === 3), 1)); geo.setAttribute('aV', new THREE.Float32BufferAttribute(dir, 4)); geo.computeBoundingSphere();
  const m = new THREE.PointsMaterial({ color: 0xc9d0d2, transparent: true, depthWrite: false, size: 1 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'uniform float uTime; attribute float aS; attribute vec4 aV; varying float vL; varying float vR;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float L = 0.9 + 0.8 * fract(aV.w * 7.3), t = fract(uTime / L + aV.w) * L; vL = t / L; vR = aV.w; transformed += aV.xyz * t; transformed.y -= 3.2 * t * t;`)
      .replace('gl_PointSize = size;', 'gl_PointSize = 1.0;').replace('#include <fog_vertex>', '#include <fog_vertex>\n gl_PointSize = clamp(aS * (0.5 + 1.6 * vL) * projectionMatrix[1][1] * scale / -mvPosition.z, 1.0, 160.0);');
    sh.fragmentShader = 'uniform float uTime; varying float vL; varying float vR;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0, n = dn(q * 3.0 + vR * 90.0) * 0.7 + dn(q * 7.0 + vR * 50.0) * 0.3; diffuseColor.a = (1.0 - smoothstep(0.0, 0.95, r + (n - 0.5) * 0.7)) * smoothstep(0.0, 0.12, vL) * (1.0 - vL) * 0.26; if (diffuseColor.a < 0.01) discard;`);
  };
  m.customProgramCacheKey = () => 'dudh-spray'; const p = new THREE.Points(geo, m); p.name = 'spray'; p.renderOrder = 4; return p;
}

export function mistTexture(): THREE.Texture {   // a torn wisp, not a round ball
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!;
  for (let k = 0; k < 60; k++) { const a = hsh(k) * 6.28, r = Math.pow(hsh(k * 3.1), 0.7) * 38, R = 10 + hsh(k * 5.7) * 16, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r * 0.75, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,255,255,0.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Dudhsagar {
  readonly group = new THREE.Group();
  private mist: { s: THREE.Sprite; at: THREE.Vector3; r: number; up: number; a: number; k: number }[] = [];
  private spray: THREE.Points | null = null; private foam: THREE.MeshBasicMaterial | null = null;
  private sky: THREE.HemisphereLight | null = null;
  private shore: THREE.Object3D[] = [];
  private seats: [number, number, number, number][] = [];   // the tops of the bigger boulders by the pool: x, height, z, size
  private people: { m: THREE.InstancedMesh; at: number[][] } | null = null;

  /** Where the falls are on this ground (its metres), or null: the patch is not here. */
  static at(g: Ground): { x: number; z: number } | null { return g.patch ? { x: g.patch.ox + 4200, z: g.patch.oz + 1950 } : null; }

  constructor(private g: Ground) {
    this.group.name = 'dudhsagar falls'; const P = g.patch!, { m } = P.raw, ox = P.ox, oz = P.oz;
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast = false) => { const q = new THREE.Mesh(geo, mat); q.name = name; q.receiveShadow = true; q.castShadow = cast; this.group.add(q); return q; };
    const rockMat = rockMaterial();

    // ---- the rock face, every 2 m, where it is bare
    { const pos: number[] = [], ar: number[] = [], fl: number[] = [], idx: number[] = [], id = new Int32Array(m.nx * m.nz).fill(-1), { rock, wet, moss, flow } = P.raw, fw = 91, fi = (FACE.face[0] - m.x0) / m.step, fj = (FACE.face[1] - m.z0) / m.step;
      const use = (k: number) => rock[k] > 8;
      const v = (i: number, j: number) => { const k = j * m.nx + i; if (id[k] < 0) { id[k] = pos.length / 3; const X = ox + m.x0 + i * m.step, Z = oz + m.z0 + j * m.step; pos.push(X, g.heightAt(X, Z) - 0.5 * (1 - Math.min(1, rock[k] / 60)), Z); ar.push(wet[k] / 255, moss[k] / 255); const e = (Math.max(0, Math.min(272, j - fj)) * fw + Math.max(0, Math.min(fw - 1, i - fi))) * 2; fl.push(flow ? flow[e] / 100 : X, flow ? flow[e + 1] / 500 : (Z - oz) / 9); } return id[k]; };
      for (let j = 0; j + 1 < m.nz; j++) for (let i = 0; i + 1 < m.nx; i++) { const k = j * m.nx + i; if (!(use(k) || use(k + 1) || use(k + m.nx) || use(k + m.nx + 1))) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), e = v(i + 1, j + 1); idx.push(a, c, b, b, c, e); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aRock', new THREE.Float32BufferAttribute(ar, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 2)); const u = faceTextures(ox, oz); mesh(geo, faceMaterial(u), 'rock face', true); { const f = this.group.getObjectByName('rock face'); if (f) f.renderOrder = 0.5; }   // (last of the solid things: its pattern is dear, and most of it is behind trees)
      // the veil hangs only where water runs (the strands and a few metres beside them)
      const near = (x: number, z: number) => m.water.some(w => w.n !== 'out' && w.p.some((p, i) => { if (!i) return false; const a = w.p[i - 1], vx = p[0] - a[0], vz = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t) < Math.max(a[2], p[2]) + 4; })), ok = fl.map(() => false); for (let i = 0; i < pos.length / 3; i++) ok[i] = near(pos[i * 3] - ox, pos[i * 3 + 2] - oz);
      const vi: number[] = []; for (let i = 0; i < idx.length; i += 3) if (ok[idx[i]] || ok[idx[i + 1]] || ok[idx[i + 2]]) vi.push(idx[i], idx[i + 1], idx[i + 2]);
      const vg = new THREE.BufferGeometry(), nv = pos.length / 3, many = (a: ArrayLike<number>, n: number) => { const o = new Float32Array(a.length * LAYERS); for (let l = 0; l < LAYERS; l++) o.set(a, l * a.length); return new THREE.BufferAttribute(o, n); };
      vg.setAttribute('position', many(pos, 3)); vg.setAttribute('normal', many(geo.attributes.normal.array, 3)); vg.setAttribute('aFlow', many(fl, 2)); vg.setAttribute('aLayer', new THREE.BufferAttribute(new Float32Array(nv * LAYERS).map((_, i) => (Math.floor(i / nv) + 0.3) / LAYERS), 1));
      const li: number[] = []; for (let l = 0; l < LAYERS; l++) for (const i of vi) li.push(i + l * nv); vg.setIndex(li); this.foam = foamMaterial(u); const veil = mesh(vg, this.foam, 'the falling foam'); veil.receiveShadow = false; veil.renderOrder = 3; }

    // ---- the water
    mesh(this.sheets(0.35, 1), fallMaterial(false), 'the stream out of the pool').renderOrder = 2;
    const flat = (poly: [number, number][], y: number, grow: number) => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length; const sh = new THREE.Shape(poly.map(([x, z]) => { const L = Math.hypot(x - cx, z - cz) || 1; return new THREE.Vector2(x + (x - cx) / L * grow + ox, -(z + (z - cz) / L * grow + oz)); })); return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, y, 0); };
    mesh(flat(m.pool, m.poolY, 5), poolMaterial([[ox + 4189, oz + 2092, 6], [ox + 4202, oz + 2093, 7], [ox + 4215, oz + 2096, 6], [ox + 4176, oz + 2089, 1]], 0x1c2612), 'swimming pool');
    mesh(flat(m.mid, m.midY, 1.5), poolMaterial([[ox + 4206, oz + 1985, 5], [ox + 4203, oz + 1997, 1], [ox + 4198, oz + 2009, 1]], 0x0d2f33), 'pool behind the viaduct');

    this.viaduct(rockMat); this.boulders(rockMat); this.swimmers(); this.bathers(); this.shrubs();

    // ---- the mist: thick where the great fan lands on its ledge and where the strands meet, thin off the last fall
    const tex = mistTexture(), puff = (x: number, z: number, y: number, n: number, r: number, wide: number, up: number, a: number) => { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xf3f7f7, rotation: hsh(i * 7.7 + x) * 6.28 })); s.renderOrder = 5; const k = hsh(i * 3.3 + z); this.mist.push({ s, at: new THREE.Vector3(ox + x + (hsh(i * 1.9) - 0.5) * wide, y + hsh(i * 2.7) * 6, oz + z + (hsh(i * 4.1) - 0.5) * 12), r: r * (0.7 + 0.6 * k), up, a, k }); this.group.add(s); } };
    const y = (x: number, z: number) => g.heightAt(ox + x, oz + z);
    // the haze the wind carries off the falls, hanging over the whole hillside: a few big, thin clouds
    puff(4178, 1956, y(4178, 1956), 10, 74, 80, 30, 0.24); puff(4148, 1880, y(4148, 1880), 7, 110, 100, 40, 0.24); puff(4262, 1800, y(4262, 1800), 8, 105, 90, 44, 0.28); puff(4216, 1690, y(4216, 1690), 9, 100, 140, 48, 0.30);
    puff(4226, 1794, y(4226, 1794), 22, 54, 90, 32, 0.42); puff(4204, 1968, y(4210, 1970), 18, 46, 52, 30, 0.22); puff(4195, 2094, m.poolY, 14, 20, 46, 13, 0.26); puff(4210, 2064, y(4210, 2064), 7, 13, 12, 9, 0.24); puff(4199, 2096, m.poolY - 2, 18, 9, 44, 4, 0.46); puff(4196, 1880, y(4196, 1880), 11, 42, 46, 26, 0.19); puff(4256, 1935, y(4256, 1935), 7, 32, 30, 20, 0.24);

    // ---- the spray, where the water strikes: x, z, how wide and deep, how many, size, throw
    const at: number[] = [], dir: number[] = []; let q = 1; const rnd = () => hsh(q++ * 1.37);
    for (const [x, z, wide, deep, n, size, up] of [[4213, 1788, 74, 8, 150, 5.5, 7], [4196, 1884, 18, 12, 60, 4, 5], [4277, 1905, 8, 14, 40, 3.5, 5], [4212, 1974, 20, 8, 70, 3.4, 6], [4207, 1988, 14, 4, 40, 2.4, 4], [4213, 2066, 9, 3, 40, 1.3, 3], [4200, 2094, 42, 3, 260, 2.8, 4.5], [4180, 2090, 6, 2, 25, 0.9, 2.5]]) for (let i = 0; i < n; i++) {
      const X = x + (rnd() - 0.5) * wide, Z = z + (rnd() - 0.5) * deep; at.push(X + ox, Math.max(m.poolY, y(X, Z)) + 0.3, Z + oz, size * (0.5 + 0.8 * rnd())); dir.push((rnd() - 0.5) * up * 0.7, up * (0.25 + 0.65 * rnd()), up * (0.1 + 0.6 * rnd()), rnd());
    }
    this.group.add(this.spray = sprayPoints(at, dir));
  }

  /** The strands as sheets lying on the rock, `lift` metres off it. */
  private sheets(lift: number, w: number): THREE.BufferGeometry {
    const g = this.g, P = g.patch!, { m } = P.raw, pos: number[] = [], af: number[] = [], idx: number[] = [];
    for (const st of m.water) { if (st.n !== 'out') continue;   // (the falls themselves are in the face's own pictures)
      const c = new THREE.CatmullRomCurve3(st.p.map(([x, z, h]) => new THREE.Vector3(x + P.ox, h, z + P.oz)), false, 'centripetal'), n = Math.ceil(c.getLength() / 2.2), q = c.getSpacedPoints(n);
      const wide = Math.max(...st.p.map(p => p[2])), A = Math.max(4, Math.min(28, Math.ceil(wide / 1.7))), base = pos.length / 3; let s = 0, py = 0;
      for (let i = 0; i <= n; i++) {
        const a = q[Math.max(0, i - 1)], b = q[Math.min(n, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, yc = g.heightAt(q[i].x, q[i].z);
        if (i) s += Math.hypot(q[i].x - q[i - 1].x, q[i].z - q[i - 1].z, yc - py); py = yc;
        const end = Math.min(1, i / 2, (n - i) / 4);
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
      geo.computeVertexNormals(); geo = geo.toNonIndexed().scale(r * (1.05 + 0.5 * hsh(seed * 3.1)), r * flat, r).rotateY(hsh(seed * 5.3) * 6.28).rotateX((hsh(seed * 6.1) - 0.5) * 0.35).translate(X, low + r * flat * 0.42, Z); if (r > 1.5 && z < 2152 && Math.hypot(x - 4180, z - 2152) > 5) { const q = geo.attributes.position; let t = -1e9; for (let i = 0; i < q.count; i++) if (Math.hypot(q.getX(i) - X, q.getZ(i) - Z) < 0.7) t = Math.max(t, q.getY(i)); this.seats.push([X, t - 0.05, Z, r]); }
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

  /** Shrubs in the crannies of the rock and all along its edge, where the forest hangs over it (photographs 2, 3 and 9). */
  private shrubs() {
    const g = this.g, P = g.patch!, { m, rock, wet, moss } = P.raw, at: number[][] = [], bridge = m.rail;
    for (let j = 2; j < m.nz - 2; j++) for (let i = 2; i < m.nx - 2; i++) {
      const k = j * m.nx + i, r = rock[k] / 255, w = wet[k] / 255, mo = moss[k] / 255, s = k * 1.37, x = m.x0 + (i + hsh(s + 1) - 0.5) * m.step, z = m.z0 + (j + hsh(s + 2) - 0.5) * m.step; if (r < 0.06 || w > 0.3) continue;
      const edge = r < 0.7 ? 0.34 : seam(x + P.ox, g.heightAt(x + P.ox, z + P.oz), z + P.oz) < 1.6 && hsh(Math.floor(x / 14) * 3.1 + Math.floor(z / 14) * 7.7) > 0.45 ? 0.30 : 0.004; if (hsh(s) > Math.max(edge, mo > 0.45 && z < 1960 ? mo * 0.55 : mo > 0.45 ? mo * 0.2 : 0)) continue;
      if (z > 2098 && z < 2150 || bridge.some(([a, b]) => Math.hypot(a - x, b - z) < 9)) continue;   // (the pool's shore stays open)
      at.push([x + P.ox, z + P.oz, 0.55 + 0.75 * hsh(s + 3) * (r < 0.7 ? 1.5 : 1), hsh(s + 4) * 6.28, hsh(s + 5)]);
    }
    const im = new THREE.InstancedMesh(shrubGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), at.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    at.forEach(([X, Z, k, a, t], i) => { M.compose(new THREE.Vector3(X, g.heightAt(X, Z) - 0.5 * k, Z), q.setFromAxisAngle(up, a), new THREE.Vector3(k, k * (0.8 + 0.4 * t), k)); im.setMatrixAt(i, M); im.setColorAt(i, c.setRGB(0.95 + 0.6 * t, 1.0 + 0.4 * t, 0.6)); });
    im.name = 'shrubs on the rock'; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
  }

  /** People out of the water on the rocks (photographs 2 and 6): sitting on the boulders, standing at the edge, all in the
   *  red jackets; and the yellow floats. */
  private bathers() {
    const g = this.g, P = g.patch!, skin = 0x7d4e34, red = 0x8f1519, hair = 0x16110e;
    const make = (parts: [THREE.BufferGeometry, number][]) => mergeGeometries(parts.map(([q, hex]) => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); const c = new THREE.Color(hex), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; }))!;
    const limb = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) => { const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), d = b.clone().sub(a), L = d.length(); return new THREE.CapsuleGeometry(r, L, 2, 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L))).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); };
    const top = (y: number, arms: THREE.BufferGeometry[]): [THREE.BufferGeometry, number][] => [[new THREE.CylinderGeometry(0.215, 0.18, 0.5, 10).scale(1, 1, 0.68).translate(0, y + 0.29, 0), red], [new THREE.SphereGeometry(0.215, 10, 5, 0, 6.3, 0, 1.57).scale(1, 0.42, 0.68).translate(0, y + 0.54, 0), red], [new THREE.CylinderGeometry(0.055, 0.06, 0.12, 7).translate(0, y + 0.64, 0), skin], [new THREE.CylinderGeometry(0.17, 0.165, 0.14, 10).scale(1, 1, 0.72).translate(0, y - 0.02, 0), 0x202226], [new THREE.CylinderGeometry(0.21, 0.207, 0.035, 10).scale(1, 1, 0.7).translate(0, y + 0.36, 0), 0x1b1b1e], [new THREE.CylinderGeometry(0.2, 0.197, 0.035, 10).scale(1, 1, 0.7).translate(0, y + 0.17, 0), 0x1b1b1e], [new THREE.SphereGeometry(0.115, 10, 8).scale(0.92, 1.14, 1).translate(0, y + 0.74, 0), skin], [new THREE.SphereGeometry(0.124, 10, 6, 0, 6.3, 0, 1.6).scale(0.96, 1.08, 1.06).translate(0, y + 0.765, -0.015), hair], ...arms.map(a => [a, skin] as [THREE.BufferGeometry, number])];
    const stand = (short: number, arms: THREE.BufferGeometry[]) => make([...top(0.86, arms), [limb(-0.1, 0.78, 0, -0.12, 0.5, 0.01, 0.095), short], [limb(0.1, 0.78, 0, 0.12, 0.5, 0.01, 0.095), short], [limb(-0.12, 0.46, 0.01, -0.12, 0.06, 0, 0.055), skin], [limb(0.12, 0.46, 0.01, 0.12, 0.06, 0, 0.055), skin]]);
    const sit = (short: number) => make([...top(0.06, [limb(-0.24, 0.5, 0, -0.27, 0.24, 0.2, 0.045), limb(0.24, 0.5, 0, 0.27, 0.24, 0.2, 0.045), limb(-0.27, 0.24, 0.2, -0.12, 0.3, 0.42, 0.04), limb(0.27, 0.24, 0.2, 0.12, 0.3, 0.42, 0.04)]), [limb(-0.1, 0.1, 0.05, -0.14, 0.34, 0.42, 0.09), short], [limb(0.1, 0.1, 0.05, 0.14, 0.34, 0.42, 0.09), short], [limb(-0.14, 0.32, 0.44, -0.14, 0.0, 0.56, 0.052), skin], [limb(0.14, 0.32, 0.44, 0.14, 0.0, 0.56, 0.052), skin]]);
    const down = () => [limb(-0.25, 1.3, 0, -0.3, 1.02, 0.03, 0.045), limb(0.25, 1.3, 0, 0.3, 1.02, 0.03, 0.045), limb(-0.3, 1.02, 0.03, -0.28, 0.78, 0.09, 0.038), limb(0.3, 1.02, 0.03, 0.28, 0.78, 0.09, 0.038)];
    const photo = () => [limb(-0.25, 1.32, 0, -0.27, 1.3, 0.26, 0.045), limb(0.25, 1.32, 0, 0.27, 1.3, 0.26, 0.045), limb(-0.27, 1.3, 0.26, -0.07, 1.58, 0.3, 0.038), limb(0.27, 1.3, 0.26, 0.07, 1.58, 0.3, 0.038)];   // taking a picture of the fall
    const kinds = [stand(0x22364f, down()), stand(0x1c1c20, photo()), stand(0x2b6f7a, down()), sit(0x22364f), sit(0x1c1c20)], at: number[][][] = kinds.map(() => []);
    const face = (x: number, z: number, s: number) => Math.atan2(P.ox + 4200 - x, P.oz + 2085 - z) + (hsh(s) - 0.5) * 1.1;   // most look at the fall
    this.seats.filter(q => q[3] > 1.5).slice(0, 13).forEach(([x, y, z], i) => at[i % 4 === 3 ? 1 : 3 + i % 2].push([x, y, z, face(x, z, i * 3.3), 0.94 + 0.12 * hsh(i * 9.1)]));
    for (let k = 0, n = 0; k < 400 && n < 16; k++) {   // on the shore between them, a pace or two from the water
      const a = 0.15 + hsh(k * 2.7) * 2.9, R = 26 + hsh(k * 4.1) * 7, x = P.ox + 4190 + Math.cos(a) * R, z = P.oz + 2113 + Math.sin(a) * R, y = g.heightAt(x, z), up = y - P.raw.m.poolY; if (up < 0.15 || up > 2.4 || Math.abs(g.heightAt(x + 0.7, z) - y) > 0.5 || Math.abs(g.heightAt(x, z + 0.7) - y) > 0.5) continue;
      if (this.seats.some(q => Math.hypot(q[0] - x, q[2] - z) < q[3] * 1.35 + 0.3) || at.flat().some(q => Math.hypot(q[0] - x, q[2] - z) < 1.1)) continue; n++; at[n % 3].push([x, y, z, face(x, z, k * 5.9), 0.92 + 0.14 * hsh(k * 7.7)]);
    }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    at.forEach((list, i) => { if (!list.length) return; const im = new THREE.InstancedMesh(kinds[i], mat, list.length); list.forEach(([x, y, z, a, k], j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, a), new THREE.Vector3(k, k, k)))); im.name = 'people on the rocks'; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im); this.shore.push(im); });
    const fl = new THREE.Mesh(mergeGeometries([[4183, 2121, 0.4], [4203, 2117, 2.2]].map(([x, z, a]) => mergeGeometries([new THREE.CapsuleGeometry(0.19, 2.1, 4, 9).rotateZ(Math.PI / 2).translate(0, 0, -0.17), new THREE.CapsuleGeometry(0.19, 2.1, 4, 9).rotateZ(Math.PI / 2).translate(0, 0, 0.17)])!.rotateY(a).translate(P.ox + x, P.raw.m.poolY + 0.12, P.oz + z)))!, new THREE.MeshLambertMaterial({ color: 0xf0b400 })); fl.name = 'floats'; this.group.add(fl); this.shore.push(fl);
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
    // mist and spray take no light of their own: they go dark with the sky
    if (!this.sky) { let o: THREE.Object3D = this.group; while (o.parent) o = o.parent; o.traverse(q => { if ((q as THREE.HemisphereLight).isHemisphereLight) this.sky ??= q as THREE.HemisphereLight; }); }
    const S = this.sky, lit = S ? Math.max(0.06, Math.min(1, S.intensity * (S.color.r + S.color.g + S.color.b) / 3 / 0.8)) : 1; if (this.spray) { this.spray.visible = d < 1500; (this.spray.material as THREE.PointsMaterial).color.setRGB(0.58 * lit, 0.62 * lit, 0.64 * lit); }
    if (this.foam) this.foam.color.setRGB(lit, lit, lit);
    for (const f of this.mist) {
      const life = (t * (0.035 + 0.03 * f.k) + f.k * 7) % 1; f.s.visible = d < 3000; f.s.position.set(f.at.x - life * 22 * (f.k - 0.1), f.at.y + life * f.up, f.at.z + life * 5); const r = f.r * (0.7 + 0.9 * life); f.s.scale.set(r * 1.25, r, 1);
      (f.s.material as THREE.SpriteMaterial).color.setRGB(0.47 * lit, 0.485 * lit, 0.525 * lit); (f.s.material as THREE.SpriteMaterial).opacity = f.a * Math.sin(Math.PI * life) * (eye ? Math.max(0, Math.min(1, (f.s.position.distanceTo(eye) - r * 0.5) / 90)) : 1);   // (thin where you stand in it)
    }
    const w = this.people!; w.m.visible = d < 900; for (const o of this.shore) o.visible = d < 900; if (!w.m.visible) return;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), y = this.g.patch!.raw.m.poolY;
    w.at.forEach(([x, z, a, k], i) => { const b = t * (0.1 + 0.1 * k) + a; e.set(0.25 * Math.sin(t * 1.3 + k * 9), b, 0.08 * Math.sin(t * 1.7 + a)); M.compose(p.set(x + Math.cos(b) * 2.2, y - 0.12 + 0.05 * Math.sin(t * 2 + k * 20), z + Math.sin(b) * 1.8), q.setFromEuler(e), one); w.m.setMatrixAt(i, M); }); w.m.instanceMatrix.needsUpdate = true;
  }
}
