// The Tambdi Surla waterfall, after the user's monsoon photograph: water coming down out of the mist in narrow steps, two
// strands meeting at a lip, one wide main chute, two thin strands over a dark ledge on its left, a thread by the bare
// shoulder on its right, blocks of rock standing in its foot, brown boulders below, and the forest pressed close on both
// sides. The gorge is world/glen.ts; the rock's relief and where the water runs were worked out beforehand by
// tools/build_tambdi_fall.py, and the game only makes the water move (as at Dudhsagar, whose shaders it shares).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ground } from './data';
import { waterTime } from './terrain';
import { floorPlant, forestMaterial, woodShade } from './forestTree';
import { GLEN_WOOD } from './glen';
import { framePlants } from './tambdiLeaves';
import { GRAIN, STONE, broken, worn, grainTexture } from './ghatStone';
import { LIGHT } from './look';
import { nightGlow } from './nightGlow';
import { hsh, mistTexture, sprayPoints } from './dudhsagarFalls';

type U = Record<string, { value: unknown }>;
/** Light thrown back from bright water and an open sky, so that the shaded gorge is not black; stone keeps its own warm
 *  grey under a blue sky, and white water stays without a tint. At night both sink into the dark of the forest about them:
 *  the water a dim blue-grey, just light enough to be seen moving. */
const GLOW = (wa: string) => `
        #if NUM_HEMI_LIGHTS > 0
        { float sh = 1.0 - clamp(dot(outgoingLight, vec3(0.333)) / max(0.01, dot(diffuseColor.rgb, vec3(0.333))) / 0.75, 0.0, 1.0); outgoingLight += diffuseColor.rgb * vec3(1.02, 1.0, 0.95) * min(1.0, dot(hemisphereLights[0].skyColor, vec3(0.333))) * smoothstep(0.0, 0.9, dot(hemisphereLights[0].skyColor, vec3(0.333))) * sh * mix(0.55, 0.75, ${wa}); }
        #endif
        { float ol = dot(outgoingLight, vec3(0.333)), dl = max(0.004, dot(diffuseColor.rgb, vec3(0.333))); outgoingLight = mix(mix(outgoingLight, diffuseColor.rgb / dl * ol * vec3(1.03, 1.0, 0.95), 0.8), vec3(ol) * vec3(0.975, 1.0, 1.02), ${wa} * 0.9); }
        outgoingLight *= mix(vec3(1.0), mix(vec3(0.20, 0.25, 0.34), vec3(0.25, 0.32, 0.44), ${wa}), uNight);
#include <opaque_fragment>`;

/** The passing water, out of one picture (tools/build_fall_foam.py): `f`: where across the stream, and the second the water gets
 *  here; `w`: how much of it there is. Two throngs of it go down at their own speeds, so that no shape comes down whole. */
const WHITE = `uniform sampler2D uFoam;
struct White { float boil, fine, lace, drops, lit, soft; };
White white(vec2 f, float t) { vec2 p = vec2(f.x / 9.0, (f.y - t * 1.08) / 1.75), q = vec2(f.x / 6.3 + 0.37, (f.y - t * 0.80) / 1.35), l = vec2(0.012, -0.030);
  vec3 a = texture2D(uFoam, p).rgb, b = texture2D(uFoam, q).rgb, c = texture2D(uFoam, vec2(f.x / 2.9 + 0.11, (f.y - t * 0.95) / 0.62)).rgb, e = texture2D(uFoam, vec2(f.x / 9.0 + 0.6, (f.y - t * 0.95) / 2.1)).rgb, g = texture2D(uFoam, vec2(f.x / 5.2, (f.y - t * 1.10) / 1.5)).rgb;
  float h = a.r * 0.52 + b.r * 0.48, s0 = texture2D(uFoam, p, 2.0).r * 0.75, up = texture2D(uFoam, p + l, 2.0).r * 0.75, slow = texture2D(uFoam, vec2(f.x / 23.0, (f.y - t * 0.9) / 3.1), 2.0).r;
  return White(smoothstep(0.22, 0.80, h), c.r, max(e.g, g.g * 0.9), max(a.b, b.b), clamp(0.52 + (s0 - up) * 2.2 + (h - 0.5) * 0.85 + (c.r - 0.5) * 0.16 + (slow - 0.5) * 1.25, 0.0, 1.0), clamp(0.58 + (s0 - up) * 1.7 + (h - 0.5) * 0.30 + (slow - 0.5) * 1.5, 0.0, 1.0)); }   // (lit: the light from above and a little from the side, on heads and in creases)
`;

/** Rock and water in one: dark broken stone, near black where it is wet, and the white running over it. */
function faceMaterial(u: U): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime; sh.uniforms.uNight = nightGlow.on; sh.uniforms.uGrain = { value: grainTexture() };
    sh.vertexShader = 'uniform vec3 uOrg; attribute vec4 aAt; attribute float aEdge; varying vec4 vAt; varying float vEd; varying vec3 vNw, vPw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = aAt; vEd = aEdge; vNw = normal; vPw = position - uOrg;');
    sh.fragmentShader = 'uniform float uNight; uniform sampler2D uRk, uWt; uniform vec4 uBox; uniform vec3 uRight; uniform float uTime; varying vec4 vAt; varying float vEd; varying vec3 vNw, vPw;\n' + GRAIN + WHITE + STONE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 P = vAt.xy, uvF = (P - uBox.xy) / uBox.zw, fl = vAt.zw; float px = length(fwidth(vPw)), nr = 1.0 - smoothstep(0.02, 0.14, px), md = 1.0 - smoothstep(0.15, 0.9, px);
        vec3 rk = texture2D(uRk, uvF).rgb, wt = texture2D(uWt, uvF).rgb;
        float wa = 0.0; vec3 wc = vec3(0.0), rc = vec3(0.0); vec4 st = vec4(0.0);
        // the water on the rock itself: where there is little, lace, the stone showing through it; where there is much, closed and white
        if (wt.r > 0.012) { White wh = white(fl, uTime); wt.r = mix(wt.r, texture2D(uWt, uvF + vec2((wh.boil - 0.5) * 1.5 + (wh.fine - 0.5) * 0.7, 0.0) / uBox.zw).r, 0.85); float run = wt.r * 0.86 + wh.lace * 0.52 + (wh.boil - 0.5) * 0.42 + (wh.fine - 0.5) * 0.16 * nr;
        wa = smoothstep(0.50, 0.74, run) * smoothstep(0.012, 0.07, wt.r); wa = max(wa, wh.drops * smoothstep(0.03, 0.2, wt.r) * 0.9);
        float thin = 1.0 - smoothstep(0.4, 0.8, wt.r); wc = mix(vec3(0.270, 0.292, 0.330), vec3(0.775, 0.800, 0.835), clamp(mix(wh.lit, 0.35 + 0.55 * wh.lace + 0.3 * wh.fine, thin), 0.0, 1.0)); }
        // the rock: dry and brown-grey away from the water, green with moss at the forest's edge, dark and shining beside it
        if (wa < 0.985) { float side = smoothstep(0.45, 0.8, abs(dot(normalize(vNw), uRight)));
        st = stone(vPw, nr, md); rc = st.rgb; rc = mix(rc, rc * vec3(0.42, 0.44, 0.47), clamp(wt.g * 1.1, 0.0, 0.92)); rc *= mix(1.0, 0.45 + 0.8 * rk.b, 1.0 - 0.6 * side);
        float moss = smoothstep(0.40, 0.72, (1.0 - vEd) * 1.05 + (n3(vPw * 0.4 + 9.0) - 0.5) * 0.9 + (n3(vPw * 1.9) - 0.5) * 0.5 + (n3(vPw * 6.0) - 0.5) * 0.3 * nr) * (1.0 - 0.75 * wt.g);
        rc = mix(rc, mix(vec3(0.026, 0.042, 0.010), vec3(0.082, 0.112, 0.026), n3(vPw * 1.3) * 0.5 + n3(vPw * 5.0) * 0.5), moss * 0.85);
        float leaf = smoothstep(0.62, 0.30, vEd + (n3(vPw * 0.9 + 21.0) - 0.5) * 0.55 + (n3(vPw * 3.7) - 0.5) * 0.35) * (1.0 - wt.g);   // the forest's fallen leaves lying in over the edge of the rock
        rc = mix(rc, mix(mix(vec3(0.058, 0.041, 0.026), vec3(0.112, 0.080, 0.050), n3(vPw * 9.0)), vec3(0.028, 0.048, 0.014), smoothstep(0.45, 0.65, n3(vPw * 0.8 + 5.0) * 0.6 + n3(vPw * 4.0) * 0.4)), leaf * 0.9); }
        diffuseColor.rgb = mix(rc, wc, wa);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 N = normalize(vNw); if (N.y < 0.0) N = -N; vec3 dn0 = normalize(cross(uRight, vec3(0.0, 1.0, 0.0)));
          vec3 NW = normalize(mix(N, normalize(dn0 * 0.55 + vec3(0.0, 0.85, 0.0)), 0.80)), vn = (viewMatrix * vec4(N, 0.0)).xyz; vn *= dot(vn, vViewPosition) < 0.0 ? -1.0 : 1.0;   // (light goes into foam and comes back from all of it: its own small folds hardly shade it)
          vec3 rn = bumped(vn, -vViewPosition, st.a); normal = normalize(mix(rn, (viewMatrix * vec4(NW, 0.0)).xyz, wa)); }`)
      .replace('#include <opaque_fragment>', GLOW('wa'));
  };
  m.customProgramCacheKey = () => 'tambdi-face11'; return m;
}

/** The foam that stands out from the rock, in layers one above the other: only the biggest heads reach the outermost, so the
 *  water has a thickness you can look into, and no clean edge. */
const LAYERS = LIGHT ? 2 : 3;
function foamMaterial(u: U): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'uniform sampler2D uWt; uniform vec4 uBox; attribute vec4 aAt; attribute float aLayer; varying vec4 vAt; varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt = aAt; vH = aLayer; float deep = textureLod(uWt, (aAt.xy - uBox.xy) / uBox.zw, 3.0).r; transformed += normal * (0.12 + smoothstep(0.15, 0.95, deep) * (0.25 + 1.25 * aLayer));`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 near = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.7 * smoothstep(0.35, 0.8, deep), 0.0)); gl_Position.z = near.z / near.w * gl_Position.w; }`);   // (deep water is never pierced by the small steps of the rock under it)
    sh.fragmentShader = 'uniform sampler2D uWt; uniform vec4 uBox; uniform float uTime; varying vec4 vAt; varying float vH;\n' + WHITE + sh.fragmentShader.replace('#include <color_fragment>', `
      { float w = texture2D(uWt, (vAt.xy - uBox.xy) / uBox.zw, 1.5).r; if (w < 0.03 || smoothstep(0.02, 0.75, w) * 0.62 + 0.43 < vH * 0.62) discard; White wh = white(vAt.zw + vec2(vH * 17.3, vH * 9.1), uTime);
      w = texture2D(uWt, (vAt.xy + vec2((wh.boil - 0.5) * 1.9 + (wh.fine - 0.5) * 0.9, 0.0) - uBox.xy) / uBox.zw, 1.5).r;
      float heads = wh.boil * 0.66 + wh.fine * 0.34, high = smoothstep(0.10, 0.85, w) * 0.62 + heads * 0.75 - 0.32, a = smoothstep(vH * 0.62, vH * 0.62 + 0.34, high) * smoothstep(0.30, 0.72, w);
      a = max(a * (0.92 - 0.30 * vH), wh.drops * smoothstep(0.04, 0.30, w) * 0.85); if (a < 0.01) discard;
      diffuseColor.rgb *= mix(vec3(0.300, 0.330, 0.380), vec3(0.790, 0.818, 0.855), clamp(mix(wh.lit, wh.soft, smoothstep(0.55, 0.95, w) * 0.8) * 0.95 + 0.16 * (vH - 0.3), 0.0, 1.0)); diffuseColor.a = a; }`);
  };
  m.customProgramCacheKey = () => 'tambdi-foam9'; return m;
}

/** A puff has depth: it veils whatever stands within it, and no rock or water cuts it along a hard line. */
const TALL = { value: new THREE.Vector4(0, 0, 0, 6) };   // the tall rock in the foot, and how far round it nothing may cut: mist behind it stays behind all of it
function veil(m: THREE.SpriteMaterial): THREE.SpriteMaterial {
  m.onBeforeCompile = sh => { sh.uniforms.uTall = TALL; sh.vertexShader = 'uniform vec4 uTall;\n' + sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;
    { float far = max(0.1, -modelViewMatrix[3].z), to = -(viewMatrix * vec4(uTall.xyz, 1.0)).z, by = max(0.3 * far, far - 0.42 * length(modelMatrix[1].xyz)); if (to > 0.0) { if (far > to) by = max(by, min(far, to + uTall.w)); else by = max(0.15 * far, min(by, to - uTall.w)); } vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * by / far, 1.0); gl_Position.z = nearer.z / nearer.w * gl_Position.w; }`); };
  m.customProgramCacheKey = () => 'tambdi-veil4'; return m;
}

/** Where the photograph is seen from: down the stream, across it, and how high (m). */
export const LENS = [57, -15.5, 354] as const;

export class TambdiFall {
  private plants: THREE.Object3D[] = [];
  readonly group = new THREE.Group();
  private mist: { s: THREE.Sprite; at: THREE.Vector3; r: number; up: number; a: number; k: number; blown: number; white: number }[] = [];
  private spray: THREE.Points | null = null; private sky: THREE.HemisphereLight | null = null; private asked = false;
  private waiting = false; private foam: THREE.MeshBasicMaterial | null = null;
  /** Built, or not to be had. */
  done = false;
  constructor(private g: Ground) { this.group.name = 'tambdi surla waterfall'; const G = g.glen!; woodShade.uShadeGlen.value.set(G.x, G.z, GLEN_WOOD + 60, 1); }

  /** Its parts come when you are near enough to see them. */
  private async load() {
    this.asked = true; const b = `${import.meta.env.BASE_URL}data/goa/tambdifall-`;
    try {
      const a = await fetch(b + 'face.bin').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }), load = new THREE.TextureLoader();
      const tex = async (n: string) => { const t = await load.loadAsync(`${b}${n}.webp`); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return { value: t }; };
      const fm = load.loadAsync(`${import.meta.env.BASE_URL}data/goa/fall-foam.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return { value: t }; }), st = load.loadAsync(`${import.meta.env.BASE_URL}data/goa/ghat-stone.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return { value: t }; }), [rk, wt, sn, fo] = await Promise.all([tex('rock'), tex('water'), st, fm]); this.build(a, rk, wt, sn, fo); this.done = true;
    } catch (e) { console.warn('tambdi surla falls', e); this.asked = false; this.done = true; }
  }

  private build(a: ArrayBuffer, uRk: { value: THREE.Texture }, uWt: { value: THREE.Texture }, uSt: { value: THREE.Texture }, uFoam: { value: THREE.Texture }) {
    const G = this.g.glen!, m = G.raw.m, f = m.face, n = f.nt * f.nv, y = new Uint16Array(a, 0, n), out = new Uint8Array(a, n * 2, n), side = new Uint8Array(a, n * 3, n), rock = new Uint8Array(a, n * 4, n);
    const pos = new Float32Array(n * 3), at = new Float32Array(n * 4), edge = new Float32Array(n), idx: number[] = [];
    for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nt; i++) {
      const k = j * f.nt + i, t = f.t0 + (f.t1 - f.t0) * i / (f.nt - 1), [X, Z] = G.world(f.s[j] + (out[k] - 128) / 40, t + (side[k] - 128) / 40), q = t - f.mid[j];
      pos.set([X, y[k] / 100 + m.h0 - (rock[k] < 60 ? 0.6 * (1 - rock[k] / 60) : 0), Z], k * 3); edge[k] = rock[k] / 255;
      at.set([t, f.len * j / (f.nv - 1), q * 9 / Math.max(5, f.wide[j]), f.sec[j]], k * 4);   // (threads keep together as the stream narrows and widens)
      if (!i || !j) continue; const p = k - 1, r = k - f.nt, s = r - 1; if (Math.max(rock[k], rock[p], rock[r], rock[s]) < 6) continue;
      idx.push(s, p, r, r, p, k);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aAt', new THREE.BufferAttribute(at, 4)); geo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1)); geo.setIndex(idx); geo.computeVertexNormals();
    if (geo.attributes.normal.getY(Math.floor(f.nv * 0.62) * f.nt + (f.nt >> 1)) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; geo.setIndex(idx); geo.computeVertexNormals(); }
    const u: U = { uRk, uWt, uFoam, uBox: { value: new THREE.Vector4(f.t0, 0, f.t1 - f.t0, f.len) }, uOrg: { value: new THREE.Vector3(G.x, 350, G.z) }, uRight: { value: new THREE.Vector3(-m.up[1], 0, m.up[0]) } };
    const face = new THREE.Mesh(geo, faceMaterial(u)); face.name = 'rock and water'; face.receiveShadow = true; this.group.add(face);
    this.waiting = true; face.onAfterRender = r => { if ((r.properties.get(face.material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady()) { this.waiting = false; face.onAfterRender = () => {}; } };   // (no water hanging in the air while the card is still making the rock)
    this.froth(u, pos, at, rock);
    this.boulders(uSt); this.shrubs(); this.air();
    { const [s0, t0] = LENS, k = framePlants((f, r) => this.on(s0 - f * 0.985 + r * 0.17, t0 + f * 0.17 + r * 0.985), LENS[2]); this.group.add(k); this.plants.push(k); }
  }

  /** The layers of foam: the face again where the water runs, its steps eased, for falling water leaps off a ledge and does not
   *  follow it. */
  private froth(u: U, pos: Float32Array, at: Float32Array, rock: Uint8Array) {
    const f = this.g.glen!.raw.m.face, P: number[] = [], A: number[] = [], H: number[] = [], idx: number[] = [], rows: number[] = [], cols: number[] = [], soft = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06];
    for (let j = 6; j < f.nv - 4; j += LIGHT ? 3 : 2) if (f.s[j] < 64) rows.push(j); for (let i = 1; i < f.nt - 1; i++) if (f.t0 + (f.t1 - f.t0) * i / (f.nt - 1) > -24 && f.t0 + (f.t1 - f.t0) * i / (f.nt - 1) < 13) cols.push(i);
    for (let l = 0; l < LAYERS; l++) { const base = P.length / 3; rows.forEach((j, a) => cols.forEach((i, b) => {
      let x = 0, y = 0, z = 0; for (let e = -3; e <= 3; e++) { const k = Math.min(f.nv - 1, j + e) * f.nt + i, q = soft[e + 3]; x += pos[k * 3] * q; y += pos[k * 3 + 1] * q; z += pos[k * 3 + 2] * q; }
      const k = j * f.nt + i; P.push(x, y, z); A.push(at[k * 4], at[k * 4 + 1], at[k * 4 + 2], at[k * 4 + 3]); H.push((l + 0.3) / LAYERS);
      const off = f.s[j] < -16 && Math.abs(at[k * 4] - f.mid[j]) > 10; if (a && b && rock[k] > 40 && !off) { const n = cols.length, d = base + a * n + b; idx.push(d - n - 1, d - 1, d - n, d - n, d - 1, d); } })); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aLayer', new THREE.Float32BufferAttribute(H, 1)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; let up = 0; for (let i = 0; i < N.count; i += 7) up += N.getY(i); if (up < 0) for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    const o = new THREE.Mesh(g, this.foam = foamMaterial(u)); o.name = 'foam'; o.renderOrder = 3; this.group.add(o);
  }

  private on(s: number, t: number): THREE.Vector3 { const [X, Z] = this.g.glen!.world(s, t); return new THREE.Vector3(X, this.g.heightAt(X, Z), Z); }

  /** Slabs broken from the cliff, big and small thrown together: a warm pinkish brown on the left bank, grey down the stream, dark and wet in the chute. */
  private boulders(uSt: { value: THREE.Texture }) {
    const G = this.g.glen!, parts: THREE.BufferGeometry[] = [], TINT = [[0xa89a98, 0x948886, 0xb0a29e], [0x9b9896, 0xa8a5a2, 0x8a8785], [0x6a5f64, 0x746a6e, 0x5c5357]];
    const lay = (geo: THREE.BufferGeometry, c: THREE.Color, low: number) => { const f = geo.attributes.aFace, a = new Float32Array(f.count * 4); for (let i = 0; i < f.count; i++) { const k = f.getX(i); a.set([c.r * k, c.g * k, c.b * k, low], i * 4); } geo.deleteAttribute('aFace'); geo.setAttribute('aCol', new THREE.BufferAttribute(a, 4)); parts.push(geo); };
    // the tall dark rock standing in the foot of the chute, the water breaking on it
    const all0 = [...G.raw.m.boulders.map(b => [...b, 1]), [24.5, -0.6, 4.0, 1.0, 2, 2.0], [26.5, 5.2, 4.2, 0.9, 2, 1.7], [29.6, -3.4, 1.6, 0.7, 2, 1.05], [31.5, 1.2, 2.4, 0.7, 2, 1.1]];
    { const p = this.on(25.5, 2); TALL.value.set(p.x, p.y + 5, p.z, 7); }
    all0.forEach(([s, t, r, flat, kind, tall], b) => {
      const p = this.on(s, t); let low = p.y; for (let a = 0; a < 6; a++) low = Math.min(low, this.on(s + Math.cos(a) * r * 0.7, t + Math.sin(a) * r * 0.7).y);
      const h = (k: number) => hsh(b * 7.13 + k * 3.31), geo = tall > 1 ? worn(b, LIGHT ? 14 : 26) : broken(b); if (tall > 1) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - 0.20 * y; p.setXYZ(i, p.getX(i) * k + 0.16 * y, y, p.getZ(i) * k); } } geo.scale(r * (0.95 + 0.6 * h(1)) * 1.15, r * flat * 1.2 * tall, r * (0.75 + 0.4 * h(2)) * 1.15).rotateX((h(80) - 0.5) * 0.8).rotateZ((h(81) - 0.5) * 0.7).rotateY(h(82) * 6.28).translate(p.x, low + r * flat * 0.42 * tall, p.z);
      const c = new THREE.Color(TINT[kind][b % 3]).multiplyScalar(tall > 1 ? 1.25 : 0.8 + 0.4 * hsh(b * 7.7)); lay(geo, c, low);
      for (let i = 0; r > 1.2 && tall === 1 && i < (LIGHT ? 1 : 3); i++) {   // a big one is split: more slabs of it lean on its sides
        const a = h(i * 9 + 11) * 6.28, z = r * (0.34 + 0.34 * h(i * 9 + 12)), o = r * (0.55 + 0.35 * h(i * 9 + 13)), g2 = broken(300 + b * 3 + i); g2.scale(z * 1.5, z * 0.75, z).rotateX((h(i * 9 + 14) - 0.5) * 1.3).rotateZ((h(i * 9 + 15) - 0.5) * 1.1).rotateY(h(i * 9 + 16) * 6.28).translate(p.x + Math.cos(a) * o, low + r * flat * (0.15 + 0.65 * h(i * 9 + 17)), p.z + Math.sin(a) * o);
        lay(g2, c.clone().multiplyScalar(0.8 + 0.4 * h(i * 9 + 18)), low);
      }
    });
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = sh => { sh.uniforms.uGrain = { value: grainTexture() }; sh.uniforms.uNight = nightGlow.on; sh.uniforms.uSt = uSt; sh.uniforms.uTall = TALL; sh.uniforms.uTime = waterTime;
      sh.vertexShader = 'uniform vec4 uTall; attribute vec4 aCol; varying vec4 vBc; varying vec3 vBw, vBn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBc = aCol; vBw = position - uTall.xyz; vBc.a -= uTall.y; vBn = normal;   /* (measured from the tall rock: metres from the far corner of the map are too long for fine noise) */');
      sh.fragmentShader = 'uniform float uNight, uTime; uniform vec4 uTall; uniform sampler2D uSt; varying vec4 vBc; varying vec3 vBw, vBn;\n' + GRAIN + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bn = normalize(vBn), bw = pow(abs(bn), vec3(5.0)); bw /= bw.x + bw.y + bw.z; float foot = smoothstep(0.0, 1.5, vBw.y - vBc.a + (n3(vBw * 1.4) - 0.5) * 0.6);
        vec3 sx = texture2D(uSt, vBw.zy / 2.4).rgb, sy = texture2D(uSt, vBw.xz / 2.4).rgb, sz = texture2D(uSt, vBw.xy / 2.4).rgb; float wide = dot(bw, vec3(texture2D(uSt, vBw.zy / 8.3).r, texture2D(uSt, vBw.xz / 8.3).r, texture2D(uSt, vBw.xy / 8.3).r)), tone = dot(bw, vec3(sx.r, sy.r, sz.r));
        vec3 lean = vec3(0.0, sx.b, sx.g) * bw.x + vec3(sy.g, 0.0, sy.b) * bw.y + vec3(sz.g, sz.b, 0.0) * bw.z - 0.5 * vec3(bw.y + bw.z, bw.x + bw.z, bw.x + bw.y); lean -= bn * dot(lean, bn);
        diffuseColor.rgb = vBc.rgb * pow(mix(0.5, tone, 0.72), 1.7) * (0.35 + 1.3 * wide) * 1.35 * mix(vec3(0.94, 1.0, 1.05), vec3(1.10, 1.0, 0.90), smoothstep(0.35, 0.65, n3(vBw * 0.45 + 12.0)) * smoothstep(1.01, 1.12, vBc.r / vBc.b));   // (rust in some of the brown ones)
        float ms = smoothstep(0.52, 0.72, n3(vBw * 0.8 + 30.0) * 0.6 + n3(vBw * 3.5) * 0.3 + 0.1 * n3(vBw * 11.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.075, 0.020) * (0.6 + 0.8 * n3(vBw * 6.0)), ms * mix(0.5, 0.14, smoothstep(1.03, 1.15, vBc.r / vBc.b)) * foot);   // (the fresh brown breaks have hardly any moss)
        float hz = 1.0 - smoothstep(6.0, 9.5, length(vBw.xz)); diffuseColor.rgb *= mix(mix(0.42, 0.8, hz), 1.0, foot);   // (dark where the water has wet them)
        if (hz > 0.0) { float dr = n3(vBw * vec3(0.30, 0.22, 0.30) - vec3(0.0, uTime * 0.35, 0.0)) * 0.6 + n3(vBw * vec3(0.8, 0.55, 0.8) - vec3(0.0, uTime * 0.6, 0.0)) * 0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.385, 0.405), hz * (0.06 + 0.42 * smoothstep(0.35, 0.75, dr))); }   // (spray drifting over the tall one)`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(normalize(bn + lean * 1.25), 0.0)).xyz);`).replace('#include <opaque_fragment>', GLOW('0.0'));
    };
    mat.customProgramCacheKey = () => 'tambdi-boulder10';
    // and what lies between them: slabs a man could not lift, broken stone, and rubble, thickest down the left bank
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let j = 0, n = LIGHT ? 420 : 900; j < n; j++) {
      const k = (a: number) => hsh(j * 3.7 + a * 1.9 + 400), left = j % 3 > 0, s = left ? 7 + 42 * k(1) : 8 + 92 * k(1), t = left ? -25 + 18 * k(2) : -26 + 44 * k(2), [X, Z] = G.world(s, t); if (G.rock(X, Z) < 0.35 || G.wet(X, Z) || Math.hypot(s - G.raw.m.stand[0], t - G.raw.m.stand[1]) < 3) continue;
      const r = left ? 0.22 + 1.15 * k(3) ** 2.6 : 0.16 + 0.55 * k(3) ** 2.2, y = this.g.heightAt(X, Z), geo = broken(200 + j % 37, r > 0.6); geo.applyMatrix4(M.compose(new THREE.Vector3(X, y + r * 0.22, Z), q.setFromEuler(e.set((k(5) - 0.5) * 1.1, k(6) * 6.28, (k(7) - 0.5) * 1.1)), new THREE.Vector3(r * (1.0 + 0.7 * k(8)), r * (0.5 + 0.4 * k(4)), r)));
      lay(geo, new THREE.Color(TINT[t < -8 ? 0 : 1][j % 3]).multiplyScalar(0.72 + 0.5 * k(9)), y - 0.35);
    }
    const all = new THREE.Mesh(mergeGeometries(parts)!, mat); all.name = 'boulders'; all.castShadow = all.receiveShadow = true; this.group.add(all);
  }

  /** The forest's edge hanging over the rock, and tufts in its cracks. */
  private shrubs() {
    const D5 = 5, G = this.g.glen!, ground = (X: number, Z: number) => {   // the slope as it is drawn (every 5 m), or bushes on its steep parts are buried under it
      const h = this.g.heightAt(X, Z), i = Math.floor(X / D5), j = Math.floor(Z / D5), u = X / D5 - i, v = Z / D5 - j, d = (a: number, b: number) => this.g.drawnAt((i + a) * D5, (j + b) * D5); return G.local(X, Z)[0] > 8 ? h : Math.max(h, (d(0, 0) * (1 - u) + d(1, 0) * u) * (1 - v) + (d(0, 1) * (1 - u) + d(1, 1) * u) * v); };
    const at: [THREE.Vector3, number, number, number][] = [], m = G.raw.m;
    for (let s = -184; s < 208; s += 1.7) for (let t = -34; t < 32; t += 1.7) {
      const e = s * 3.1 + t * 7.7, S = s + (hsh(e) - 0.5) * 1.7, D = t + (hsh(e + 1) - 0.5) * 1.7, [X, Z] = G.world(S, D), r = G.rock(X, Z); if (Math.hypot(S - m.stand[0], D - m.stand[1]) < 5.5) continue;
      const open = S > 34 && S < 70 && D < 2, rim = r > 0.03 && r < 0.9, hang = r >= 0.9 && !G.wet(X, Z) && S > -30 && S < 40 && D > 9; /* the jungle coming down over the right-hand rock */ if (hsh(e + 2) > (rim ? open ? 0.10 : 0.72 : hang ? D > 12.5 ? 0.88 : 0.55 : r >= 0.9 && !G.wet(X, Z) && S > 0 ? 0.02 : 0)) continue;
      const k = (rim ? 0.45 + 0.75 * hsh(e + 3) : hang ? (D > 12.5 ? 0.6 : 0.4) + 0.6 * hsh(e + 3) : 0.3) * (open ? 0.5 : 1); at.push([new THREE.Vector3(X, ground(X, Z) - 0.35 * k, Z), k, hsh(e + 4) * 6.28, hsh(e + 5)]);
    }
    // and the undergrowth under the trees on both sides, thick beside the water
    const deep: typeof at = []; for (let s = -130; s < 206; s += LIGHT ? 3.6 : 2.3) for (let t = -56; t < 56; t += LIGHT ? 3.6 : 2.3) {
      const e = s * 5.3 + t * 2.9 + 11, S = s + (hsh(e) - 0.5) * 3, D = t + (hsh(e + 1) - 0.5) * 3, [X, Z] = G.world(S, D); if (G.rock(X, Z) > 0.03 || hsh(e + 2) > 0.92 - Math.max(0, Math.abs(D) - 26) * 0.018) continue;
      if (S > 30 && Math.hypot(S - m.stand[0], (D - m.stand[1]) * 1.2) < 13 || S > 40 && D > -30 && D < 4) continue;
      const k = (0.9 + 1.7 * hsh(e + 3)) * (S > 34 && S < 72 ? 0.75 : 1); deep.push([new THREE.Vector3(X, ground(X, Z) - 0.3 * k, Z), k, hsh(e + 4) * 6.28, hsh(e + 5)]);
      // where the bank is steep, its bare earth is hidden under bushes growing one over another
      { const y = ground(X, Z), [xa, za] = G.world(S, D + 1.5), [xb, zb] = G.world(S + 1.5, D), st = Math.hypot(ground(xa, za) - y, ground(xb, zb) - y) / 1.5; for (let i = 0, n = Math.min(LIGHT ? 3 : 6, Math.floor(st * 4)); i < n; i++) { const [x1, z1] = G.world(S + (hsh(e + 20 + i) - 0.5) * 2.6, D + (hsh(e + 30 + i) - 0.5) * 2.6), k1 = 1.0 + 1.2 * hsh(e + 40 + i); if (G.rock(x1, z1) < 0.15) deep.push([new THREE.Vector3(x1, ground(x1, z1) - 0.25 * k1, z1), k1, hsh(e + 50 + i) * 6.28, hsh(e + 60 + i)]); } }
      if (!G.bare(X, Z)) continue;   // the strip along the rock's edge, where no trunk stands: twice as thick
      const [x2, z2] = G.world(S + 1.7, D + 1.3), k2 = 0.7 + 0.9 * hsh(e + 6); if (G.rock(x2, z2) < 0.2) deep.push([new THREE.Vector3(x2, ground(x2, z2) - 0.3 * k2, z2), k2, hsh(e + 7) * 6.28, hsh(e + 8)]);
    }
    for (let j = 0; j < (LIGHT ? 60 : 150); j++) { const e = j * 3.9 + 700, r = 1.8 + 12 * Math.sqrt(hsh(e)), a = hsh(e + 1) * 6.28, [X, Z] = G.world(m.stand[0] + Math.cos(a) * r, m.stand[1] + Math.sin(a) * r), k = 0.16 + 0.42 * hsh(e + 2) * Math.min(1, r / 7); if (G.rock(X, Z) < 0.3) at.push([new THREE.Vector3(X, ground(X, Z) - 0.06 * k, Z), k, hsh(e + 3) * 6.28, hsh(e + 4)]); }   // seedlings and ferns about your feet
    for (let j = 0; j < (LIGHT ? 420 : 900); j++) {   // and all along the bank's edge, where the earth breaks off over the rock
      const e = j * 5.7 + 1900, S = 24 + 72 * hsh(e), D = -42 + 40 * hsh(e + 1), [X, Z] = G.world(S, D), r = G.rock(X, Z); if (r < 0.08 || r > 0.62 || Math.hypot(S - m.stand[0], D - m.stand[1]) < 2.2) continue;
      const k = 0.16 + 0.34 * hsh(e + 2); at.push([new THREE.Vector3(X, ground(X, Z) - 0.12 - 0.05 * k, Z), k, hsh(e + 3) * 6.28, hsh(e + 4)]);
    }
    // the bushes of the forest's floor (world/forestTree.ts): sprays of small leaves, a fine make near where you stand
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), mat = forestMaterial(), here = this.on(m.stand[0], m.stand[1]);
    const plant = (all: typeof at, geo: THREE.BufferGeometry, name: string) => {
      const im = new THREE.InstancedMesh(geo, mat, all.length);
      all.forEach(([p, k, a, t], i) => { const s = k * 1.8; im.setMatrixAt(i, M.compose(p, q.setFromAxisAngle(up, a), new THREE.Vector3(s, s * (0.9 + 0.6 * t), s))); im.setColorAt(i, c.setRGB(0.62 + 0.72 * t, 0.66 + 0.42 * t, 0.50 + 0.1 * t)); });
      im.name = name; im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im); this.plants.push(im);
    };
    const all = [...at, ...deep], near = (a: (typeof at)[0]) => a[0].distanceTo(here) < 42; for (let k = 0; k < 2; k++) { plant(all.filter((a, i) => near(a) && i % 2 === k), floorPlant(0, 31 + k * 8, 1 + 0.6 * k), 'bushes close by'); plant(all.filter((a, i) => !near(a) && i % 2 === k), floorPlant(1, 47 + k * 8, 1.1 + 0.5 * k), 'undergrowth'); }
  }

  /** Mist hanging in the steps above and blown off the foot, and the spray where the water strikes. */
  private air() {
    const tex = mistTexture(), puff = (s: number, t: number, n: number, r: number, wide: number, up: number, a: number, lift = 0, blown = 1, white = 0.52) => { if (LIGHT) { n = Math.ceil(n * 0.6); a *= 1.35; } for (let i = 0; i < n; i++) {
      const S = new THREE.Sprite(veil(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, rotation: hsh(i * 7.7 + s) * 6.28 }))), k = hsh(i * 3.3 + s), p = this.on(s + (hsh(i * 1.9 + s) - 0.5) * wide * 0.6, t + (hsh(i * 2.7 + s) - 0.5) * wide); S.renderOrder = 5; p.y += lift; this.mist.push({ s: S, at: p, r, up, a, k, blown, white }); this.group.add(S); } };
    puff(-150, 0, 11, 50, 70, 18, 0.42, 9); puff(-105, 0, 11, 38, 46, 15, 0.38, 6); puff(-68, 0, 9, 26, 28, 11, 0.30, 4); puff(-34, 0, 6, 15, 16, 8, 0.18, 2); puff(17, 0, 10, 13, 18, 10, 0.30, 3, 0.12, 0.66); puff(16, 0, 9, 11, 10, 7, 0.22, 3, 0.12, 0.66); puff(0, 0, 8, 10, 13, 7, 0.24, 2, 0.3); puff(9, 8, 7, 14, 12, 12, 0.09, 1, 0.12); puff(36, 0, 7, 18, 24, 13, 0.06, 2); puff(-4, 0, 5, 7, 9, 6, 0.24, 2, 0.4);   // (behind the blocks in its foot, or their planes would cut each other; and before the chute itself, white on white: its edges melt into the air)
    // the spray thrown up where it strikes, billowing white before the blocks and drifting off down the stream (as in the photograph, where the whole foot is lost in it)
    puff(18, -1, 9, 9, 11, 9, 0.36, 2.5, 0.3, 0.80); puff(21, -6, 7, 7, 6, 7, 0.32, 2, 0.25, 0.80); puff(31, 4, 8, 10, 13, 8, 0.09, 2, 0.45, 0.78); puff(37, 2, 9, 10, 15, 6, 0.05, 2, 0.7, 0.70); puff(13, 0, 7, 6, 6, 9, 0.28, 3, 0.2, 0.76);
    const at: number[] = [], dir: number[] = []; let q = 1; const rnd = () => hsh(q++ * 1.37);
    for (const [s, t, wide, deep, n, size, up] of [[21, 3, 15, 8, 240, 1.7, 5.6], [31, 4, 13, 10, 130, 1.3, 3.6], [6, 6, 3, 13, 110, 1.3, 2.4], [4, -6.5, 3, 12, 80, 1.2, 2.4], [18, 1, 20, 5, 190, 1.9, 4], [4, 0, 11, 6, 50, 1.4, 3], [-13, 1, 7, 3, 50, 1.6, 3.5], [-28, 0, 9, 3, 40, 1.7, 3.5], [-43, 1, 12, 3, 40, 1.8, 3.5], [-60, 0, 12, 3, 40, 2, 3.5], [9, -15, 12, 3, 50, 1.0, 2.6], [27, 5, 8, 8, 40, 1.2, 2.6], [40, 1, 7, 12, 40, 0.8, 2]]) for (let i = 0; i < n; i++) {
      const p = this.on(s + (rnd() - 0.5) * deep, t + (rnd() - 0.5) * wide), out = up * (0.1 + 0.6 * rnd()), [ux, uz] = this.g.glen!.raw.m.up, side = (rnd() - 0.5) * up * 0.7; at.push(p.x, p.y + 0.3, p.z, size * (0.5 + 0.8 * rnd())); dir.push(-ux * out - uz * side, up * (0.25 + 0.65 * rnd()), -uz * out + ux * side, rnd());
    }
    this.group.add(this.spray = sprayPoints(at, dir));
  }

  update(t: number, px: number, pz: number, eye?: THREE.Vector3) {
    const G = this.g.glen!, d = Math.hypot(G.x - px, G.z - pz), e = eye ? Math.hypot(G.x - eye.x, G.z - eye.z) : d; this.group.visible = Math.min(d, e) < 4500; if (!this.group.visible) return; for (const o of this.plants) o.visible = Math.min(d, e) < 1400;
    if (!this.asked && Math.min(d, e) < 3000) void this.load();
    if (!this.sky) { let o: THREE.Object3D = this.group; while (o.parent) o = o.parent; o.traverse(q => { if ((q as THREE.HemisphereLight).isHemisphereLight) this.sky ??= q as THREE.HemisphereLight; }); }   // (mist and spray take no light of their own: they go dark with the sky)
    const S = this.sky, lit = S ? Math.max(0.06, Math.min(1, S.intensity * (S.color.r + S.color.g + S.color.b) / 3 / 0.8)) * (1 - 0.84 * nightGlow.on.value) : 1; if (this.spray) { this.spray.visible = d < 900; (this.spray.material as THREE.PointsMaterial).color.setRGB(0.74 * lit, 0.77 * lit, 0.79 * lit); }
    if (this.spray && this.waiting) this.spray.visible = false;
    if (this.foam) { const n = nightGlow.on.value; this.foam.color.setRGB(lit * (1 - 0.28 * n), lit, lit * (1 + 0.35 * n)); this.foam.visible = !this.waiting; }
    const [ux, uz] = G.raw.m.up;
    for (const f of this.mist) {
      f.s.visible = d < 1800 && !this.waiting; if (!f.s.visible) continue; const life = (t * (0.035 + 0.03 * f.k) + f.k * 7) % 1, w = life * 9 * (0.4 + f.k) * f.blown, r = f.r * (0.7 + 0.8 * life);
      f.s.position.set(f.at.x - ux * w, f.at.y + life * f.up, f.at.z - uz * w); f.s.scale.set(r * 1.25, r, 1); const mt = f.s.material as THREE.SpriteMaterial; mt.color.setRGB(f.white * 0.97 * lit * (1 - 0.28 * nightGlow.on.value), f.white * lit, f.white * 1.04 * lit * (1 + 0.35 * nightGlow.on.value)); mt.opacity = f.a * (1 - 0.35 * nightGlow.on.value) * Math.sin(Math.PI * life) * (eye ? Math.max(0, Math.min(1, (f.s.position.distanceTo(eye) - r * 0.45) / 16)) : 1);   // (thin where you stand in it)
    }
  }
}
