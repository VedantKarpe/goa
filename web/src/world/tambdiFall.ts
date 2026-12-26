// The Tambdi Surla waterfall, after the user's monsoon photograph: water coming down out of the mist in narrow steps, two
// strands meeting at a lip, one wide main chute, two thin strands over a dark ledge on its left, a thread by the bare
// shoulder on its right, blocks of rock standing in its foot, brown boulders below, and the forest pressed close on both
// sides. The gorge is world/glen.ts; the rock's relief and where the water runs were worked out beforehand by
// tools/build_tambdi_fall.py, and the game only makes the water move (as at Dudhsagar, whose shaders it shares).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import type { Ground } from './data';
import { waterTime } from './terrain';
import { shrubGeo } from './trees';
import { LIGHT } from './look';
import { FLOW, NOISE, hsh, mistTexture, sprayPoints } from './dudhsagarFalls';

type U = Record<string, { value: unknown }>;
/** Light thrown back from bright water and an open sky, so that the shaded gorge is not black; white water without a tint. */
const GLOW = (wa: string) => `
        #if NUM_HEMI_LIGHTS > 0
        { float sh = 1.0 - clamp(dot(outgoingLight, vec3(0.333)) / max(0.01, dot(diffuseColor.rgb, vec3(0.333))) / 0.75, 0.0, 1.0); outgoingLight += diffuseColor.rgb * vec3(1.02, 1.0, 0.95) * min(1.0, dot(hemisphereLights[0].skyColor, vec3(0.333))) * smoothstep(0.0, 0.9, dot(hemisphereLights[0].skyColor, vec3(0.333))) * sh * mix(0.75, 0.62, ${wa}); }
        #endif
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.333))) * vec3(0.96, 1.0, 1.05), ${wa} * 0.85);
#include <opaque_fragment>`;

/** Rock and water in one: dark broken stone, near black where it is wet, and the white running over it. */
function faceMaterial(u: U): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'uniform vec3 uOrg; attribute vec4 aAt; attribute float aEdge; varying vec4 vAt; varying float vEd; varying vec3 vNw, vPw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = aAt; vEd = aEdge; vNw = normal; vPw = position - uOrg;');
    sh.fragmentShader = 'uniform sampler2D uRk, uWt; uniform vec4 uBox; uniform vec3 uRight; uniform float uTime; varying vec4 vAt; varying float vEd; varying vec3 vNw, vPw;\n' + NOISE + FLOW + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 P = vAt.xy, uvF = (P - uBox.xy) / uBox.zw, fl = vAt.zw; float px = length(fwidth(P)), nr = 1.0 - smoothstep(0.05, 0.35, px);
        vec3 rk = texture2D(uRk, uvF).rgb, wt = texture2D(uWt, uvF).rgb;
        wt.r = texture2D(uWt, uvF + vec2(sway(fl, uTime) * 0.32, 0.0) / uBox.zw, 1.2).r;                         // the strands swing a little as the water comes down them
        // the rock: brown-grey and dry away from the water, green with moss at the forest's edge, black and shining beside it
        float side = smoothstep(0.45, 0.8, abs(dot(normalize(vNw), uRight))); float al = dot(vPw.xz, vec2(uRight.z, -uRight.x)); vec2 Q = vec2(P.x * 0.80 + al * 0.62 + vPw.y * 0.22, vPw.y - P.x * 0.30 + al * 0.24); Q += (vec2(dn(Q * 0.33 + 5.0), dn(Q * 0.33 + 71.0)) - 0.5) * 2.2;   // (one slanting projection for the falls' face and the gorge's side walls alike, so the grain runs on round the corner)
        float gr = dn(Q * 5.0) * 0.6 + dn(Q * 14.0) * 0.4, tn = mix(wt.b, dn(Q * vec2(0.35, 0.9)) * 0.7 + 0.12, side) + (dn(Q * 0.8) - 0.5) * 0.2;
        vec3 dry = mix(vec3(0.060, 0.053, 0.048), vec3(0.122, 0.110, 0.100), smoothstep(0.2, 0.85, tn)); dry = mix(dry, vec3(0.17, 0.165, 0.155), smoothstep(0.55, 0.8, dn(Q * vec2(0.5, 0.35) + 60.0)) * 0.45);   // (grey lichen)
        vec3 wetc = mix(vec3(0.016, 0.017, 0.020), vec3(0.050, 0.046, 0.045), tn), rc = mix(dry, wetc, clamp(wt.g * 1.15, 0.0, 0.95));
        rc *= (0.40 + 0.85 * mix(rk.b, 0.25 + 0.6 * smoothstep(0.25, 0.6, dn(Q * vec2(0.5, 1.3) + 17.0)), side * 0.7)) * (1.0 + nr * (gr - 0.5) * 0.55);
        float moss = smoothstep(0.35, 0.75, (1.0 - vEd) * 1.1 + (dn(P * 0.3 + 9.0) - 0.5) * 0.9 + (dn(P * 1.7) - 0.5) * 0.35) * (1.0 - 0.7 * wt.g);
        rc = mix(rc, mix(vec3(0.022, 0.048, 0.010), vec3(0.085, 0.125, 0.026), dn(P * 0.7) * 0.6 + dn(P * 2.6) * 0.4), moss * 0.9);
        // the water: solid white where it is thick, coming apart into threads at its edges, with clumps running down it
        float cl = clumps(fl, uTime, px), body = smoothstep(0.10, 0.75, wt.r), thick = smoothstep(0.50, 0.92, wt.r);
        float strand = smoothstep(0.28, 0.62, dn(vec2(fl.x * 1.6, (fl.y - uTime) * 0.4)) * 0.62 + dn(vec2(fl.x * 4.0, (fl.y - uTime) * 0.9)) * 0.38);
        float wv = body * mix(0.10 + 1.15 * cl, 0.30 + 0.30 * wt.r + 0.85 * cl, thick) * mix(1.0, 0.25 + 0.85 * strand, (1.0 - thick) * 0.85), core = thick * smoothstep(0.62, 0.95, wt.r);
        // where it is thickest it has gone to foam: round billows tumbling over each other, lit from above, softer than the threads
        vec2 bq = vec2(fl.x * 0.62, (fl.y - uTime) * 2.7); bq += (vec2(dn(bq * 0.45 + 3.0), dn(bq * 0.45 + 21.0)) - 0.5) * 1.5; vec2 bl = vec2(0.22, -0.34);
        float b1 = dn(bq) * 0.55 + dn(bq * 2.2 + 7.0) * 0.3 + dn(bq * 4.9 + 3.0) * 0.15, b2 = dn(bq + bl) * 0.55 + dn((bq + bl) * 2.2 + 7.0) * 0.3 + dn((bq + bl) * 4.9 + 3.0) * 0.15, foam = clamp(0.80 + (b1 - b2) * 1.5 + (b1 - 0.5) * 0.45, 0.42, 1.12);
        wv = max(wv, core * (0.62 + 0.45 * b1)); float wa = smoothstep(0.08, 0.55, wv);
        wv *= 0.80 + 0.30 * smoothstep(0.2, 0.75, rk.b);                                                          // (the rock under it shows as shade)
        float lace = dn(vec2(fl.x * 1.3, (fl.y - uTime) * 0.75)) * 0.5 + dn(vec2(fl.x * 3.6 + 9.0, (fl.y - uTime) * 1.9)) * 0.3 + dn(vec2(fl.x * 9.0, (fl.y - uTime) * 3.6)) * 0.2 * nr + 0.1 * (1.0 - nr);   // light and shade within the white: folds of water coming down
        vec3 wc = mix(vec3(0.115, 0.135, 0.150), vec3(0.660, 0.690, 0.710), smoothstep(0.15, 1.0, wv)) * mix(1.0, 0.42 + 0.78 * smoothstep(0.28, 0.68, lace) * (0.75 + 0.35 * rk.b), 0.85 * (1.0 - core * 0.85)) * mix(1.0, foam, core);
        diffuseColor.rgb = mix(rc, wc, wa);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 N = normalize(vNw), Tq = normalize(uRight - N * dot(N, uRight)), Bq = cross(Tq, N); Bq *= Bq.y > 0.0 ? -1.0 : 1.0; vec2 sl = (rk.rg - 0.5) * 5.0 * (1.0 - 0.6 * wa) * 0.75 * (1.0 - 0.85 * side);
          float ka = 1.0 - smoothstep(0.03, 0.2, px); vec2 fine = vec2(dn(Q * 3.1) - 0.5, dn(Q * 3.1 + 40.0) - 0.5) * 1.1 * ka * (1.0 - wa) + side * (vec2(dn(Q * vec2(0.38, 0.8)), dn(Q * vec2(0.38, 0.8) + 40.0)) - 0.5 + (vec2(dn(Q * vec2(1.1, 2.3) + 5.0), dn(Q * vec2(1.1, 2.3) + 50.0)) - 0.5) * 0.6) * 1.8 * (1.0 - wa);
          normal = normalize((viewMatrix * vec4(normalize(N - Tq * (sl.x + fine.x) - Bq * (sl.y + fine.y)), 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', GLOW('wa'));
  };
  m.customProgramCacheKey = () => 'tambdi-face'; return m;
}

/** The water that has left the rock: a loose veil in front of the steep parts, falling at its own pace. */
function veilMaterial(u: U): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'uniform float uTime; attribute vec4 aAt; varying vec4 vAt;\n' + NOISE + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = aAt; transformed += normalize(normal * vec3(1.0, 0.45, 1.0) + vec3(0.0, 0.05, 0.0)) * (0.25 + 1.0 * smoothstep(0.25, 0.8, dn(vec2(aAt.z * 0.3, (uTime - aAt.w) * 0.9))));`);
    sh.fragmentShader = 'uniform sampler2D uWt; uniform vec4 uBox; uniform float uTime; varying vec4 vAt;\n' + NOISE + FLOW + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 P = vAt.xy; float w = texture2D(uWt, (P + vec2(sway(vAt.zw + vec2(40.0, 0.0), uTime) * 0.7, 0.0) - uBox.xy) / uBox.zw, 1.5).r; if (w < 0.10) discard;
        float cl = clumps(vec2(vAt.z + 53.0, vAt.w * 1.06), uTime, max(length(fwidth(P)), 0.10)); diffuseColor.a = smoothstep(0.10, 0.7, w) * smoothstep(0.3, 0.95, cl) * 0.55; if (diffuseColor.a < 0.01) discard;
        diffuseColor.rgb = vec3(0.53, 0.56, 0.58);`).replace('#include <opaque_fragment>', GLOW('1.0'));
  };
  m.customProgramCacheKey = () => 'tambdi-veil'; return m;
}

/** One leaf (two triangles) in every `n` of a clump, each `k` times as big about its middle. */
function thinned(g: THREE.BufferGeometry, n: number, k: number): THREE.BufferGeometry {
  const s = g.index ? g.toNonIndexed() : g, out = new THREE.BufferGeometry(), N = s.attributes.position.count, keep: number[] = []; for (let i = 0; i + 5 < N; i += 6 * n) for (let j = 0; j < 6; j++) keep.push(i + j);
  for (const [name, a] of Object.entries(s.attributes)) { const w = a.itemSize, v = new Float32Array(keep.length * w); keep.forEach((o, i) => { for (let c = 0; c < w; c++) v[i * w + c] = a.getComponent(o, c); }); out.setAttribute(name, new THREE.BufferAttribute(v, w)); }
  const p = out.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 6) for (let c = 0; c < 3; c++) { let m = 0; for (let j = 0; j < 6; j++) m += p.getComponent(i + j, c) / 6; for (let j = 0; j < 6; j++) p.setComponent(i + j, c, m + (p.getComponent(i + j, c) - m) * k); }
  return out;
}

export class TambdiFall {
  readonly group = new THREE.Group();
  private mist: { s: THREE.Sprite; at: THREE.Vector3; r: number; up: number; a: number; k: number }[] = [];
  private spray: THREE.Points | null = null; private sky: THREE.HemisphereLight | null = null; private asked = false;
  private veil: THREE.Mesh | null = null; private waiting = false;
  /** Built, or not to be had. */
  done = false;
  constructor(private g: Ground) { this.group.name = 'tambdi surla waterfall'; }

  /** Its parts come when you are near enough to see them. */
  private async load() {
    this.asked = true; const b = `${import.meta.env.BASE_URL}data/goa/tambdifall-`;
    try {
      const a = await fetch(b + 'face.bin').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }), load = new THREE.TextureLoader();
      const tex = async (n: string) => { const t = await load.loadAsync(`${b}${n}.webp`); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return { value: t }; };
      const [rk, wt] = await Promise.all([tex('rock'), tex('water')]); this.build(a, rk, wt); this.done = true;
    } catch (e) { console.warn('tambdi surla falls', e); this.asked = false; this.done = true; }
  }

  private build(a: ArrayBuffer, uRk: { value: THREE.Texture }, uWt: { value: THREE.Texture }) {
    const G = this.g.glen!, m = G.raw.m, f = m.face, n = f.nt * f.nv, y = new Uint16Array(a, 0, n), out = new Uint8Array(a, n * 2, n), side = new Uint8Array(a, n * 3, n), rock = new Uint8Array(a, n * 4, n);
    const pos = new Float32Array(n * 3), at = new Float32Array(n * 4), edge = new Float32Array(n), idx: number[] = [], vi: number[] = [];
    for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nt; i++) {
      const k = j * f.nt + i, t = f.t0 + (f.t1 - f.t0) * i / (f.nt - 1), [X, Z] = G.world(f.s[j] + (out[k] - 128) / 40, t + (side[k] - 128) / 40), q = t - f.mid[j];
      pos.set([X, y[k] / 100 + m.h0 - (rock[k] < 60 ? 0.6 * (1 - rock[k] / 60) : 0), Z], k * 3); edge[k] = rock[k] / 255;
      at.set([t, f.len * j / (f.nv - 1), q * 9 / Math.max(5, f.wide[j]), f.sec[j]], k * 4);   // (threads keep together as the stream narrows and widens)
      if (!i || !j) continue; const p = k - 1, r = k - f.nt, s = r - 1; if (Math.max(rock[k], rock[p], rock[r], rock[s]) < 6) continue;
      idx.push(s, p, r, r, p, k); if (Math.abs(q) < f.wide[j] + 12 && f.s[j] < 34) vi.push(s, p, r, r, p, k);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aAt', new THREE.BufferAttribute(at, 4)); geo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1)); geo.setIndex(idx); geo.computeVertexNormals();
    if (geo.attributes.normal.getY(Math.floor(f.nv * 0.62) * f.nt + (f.nt >> 1)) < 0) { for (const l of [idx, vi]) for (let i = 0; i < l.length; i += 3) [l[i + 1], l[i + 2]] = [l[i + 2], l[i + 1]]; geo.setIndex(idx); geo.computeVertexNormals(); }
    const u: U = { uRk, uWt, uBox: { value: new THREE.Vector4(f.t0, 0, f.t1 - f.t0, f.len) }, uOrg: { value: new THREE.Vector3(G.x, 350, G.z) }, uRight: { value: new THREE.Vector3(-m.up[1], 0, m.up[0]) } };
    const face = new THREE.Mesh(geo, faceMaterial(u)); face.name = 'rock and water'; face.receiveShadow = true; this.group.add(face);
    this.waiting = true; face.onAfterRender = r => { if ((r.properties.get(face.material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady()) { this.waiting = false; face.onAfterRender = () => {}; } };   // (no water hanging in the air while the card is still making the rock)
    const vg = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aAt']) vg.setAttribute(k, geo.attributes[k]); vg.setIndex(vi);
    const veil = new THREE.Mesh(vg, veilMaterial(u)); veil.name = 'the falling veil'; veil.renderOrder = 3; this.group.add(this.veil = veil);
    this.boulders(); this.shrubs(); this.air();
  }

  private on(s: number, t: number): THREE.Vector3 { const [X, Z] = this.g.glen!.world(s, t); return new THREE.Vector3(X, this.g.heightAt(X, Z), Z); }

  /** Broken blocks, their corners only a little rounded: brown on the left bank, grey down the stream, black and wet in the chute. */
  private boulders() {
    const G = this.g.glen!, parts: THREE.BufferGeometry[] = [], TINT = [[0x57504a, 0x4b4643, 0x625a52], [0x55534f, 0x605d58, 0x494745], [0x262523, 0x2e2c2a, 0x201f1f]];
    G.raw.m.boulders.forEach(([s, t, r, flat, kind], b) => {
      const p = this.on(s, t); let low = p.y; for (let a = 0; a < 6; a++) low = Math.min(low, this.on(s + Math.cos(a) * r * 0.7, t + Math.sin(a) * r * 0.7).y);
      // a block split from the ledges: a skewed box with its corners knocked off, each break a flat face
      const at: THREE.Vector3[] = [], h = (k: number) => hsh(b * 7.13 + k * 3.31), kx = 0.75 + 0.5 * h(1), kz = 0.7 + 0.4 * h(2);
      for (let q = 0; q < 8; q++) { const X = q & 1 ? 1 : -1, Y = q & 2 ? 1 : -1, Z = q & 4 ? 1 : -1, off = 0.10 + 0.42 * h(q + 3);   // (off: how much of this corner is gone)
        const C = new THREE.Vector3(X * (0.78 + 0.26 * h(q + 20)), Y * (0.70 + 0.24 * h(q + 30)), Z * (0.78 + 0.26 * h(q + 40)));
        for (let e = 0; e < 3; e++) { const w = [1, 1, 1]; w[e] -= off * (0.7 + 0.6 * h(q * 3 + e + 50)); const P = new THREE.Vector3(C.x * w[0], C.y * w[1], C.z * w[2]); at.push(P); if (r > 0.9) at.push(P.clone().multiplyScalar(0.955).add(new THREE.Vector3(X * 0.02, Y * 0.045, Z * 0.02))); } }
      const geo = new ConvexGeometry(at); geo.deleteAttribute('uv'); geo.scale(r * kx * 1.12, r * flat * 1.2, r * kz * 1.12).rotateX((h(80) - 0.5) * 0.7).rotateZ((h(81) - 0.5) * 0.6).rotateY(h(82) * 6.28).translate(p.x, low + r * flat * 0.42, p.z);
      const c = new THREE.Color(TINT[kind][b % 3]).multiplyScalar(0.85 + 0.3 * hsh(b * 7.7)), a = new Float32Array(geo.attributes.position.count * 4); for (let i = 0; i < a.length; i += 4) a.set([c.r, c.g, c.b, low], i);
      geo.setAttribute('aCol', new THREE.BufferAttribute(a, 4)); parts.push(geo);
    });
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute vec4 aCol; varying vec4 vBc; varying vec3 vBw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBc = aCol; vBw = position;');
      sh.fragmentShader = 'varying vec4 vBc; varying vec3 vBw;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float bp = 1.0 - smoothstep(0.02, 0.25, length(fwidth(vBw))); vec2 bq = vBw.xz + vBw.y * vec2(0.7, 0.45);
        diffuseColor.rgb = vBc.rgb * (0.72 + 0.5 * dn(bq * 0.9)) * (1.0 + bp * 0.5 * (dn(bq * 8.0) * 0.6 + dn(bq * 23.0) * 0.4 - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.105, 0.028), smoothstep(0.62, 0.8, dn(bq * 0.8 + 30.0)) * 0.55);
        diffuseColor.rgb *= mix(0.38, 1.0, smoothstep(0.15, 0.9, vBw.y - vBc.a + (dn(bq * 1.5) - 0.5) * 0.5));`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float ka = 1.0 - smoothstep(0.03, 0.3, length(fwidth(vBw))); vec2 q1 = vBw.xz * 1.3 + vBw.y * vec2(1.1, -0.8), q2 = vBw.xz * 5.0 + vBw.y * vec2(4.0, -3.0);
          normal = normalize(normal + (viewMatrix * vec4(vec3(dn(q1) - 0.5, dn(q1 + 31.0) - 0.5, dn(q1 + 67.0) - 0.5) * 0.9 + vec3(dn(q2) - 0.5, dn(q2 + 31.0) - 0.5, dn(q2 + 67.0) - 0.5) * 0.8 * ka, 0.0)).xyz); }`).replace('#include <opaque_fragment>', GLOW('0.0'));   // (dark where the water has wet them)
    };
    mat.customProgramCacheKey = () => 'tambdi-boulder';
    const all = new THREE.Mesh(mergeGeometries(parts)!, mat); all.name = 'boulders'; all.castShadow = all.receiveShadow = true; this.group.add(all);
  }

  /** The forest's edge hanging over the rock, and tufts in its cracks. */
  private shrubs() {
    const G = this.g.glen!, at: [THREE.Vector3, number, number, number][] = [], m = G.raw.m;
    for (let s = -184; s < 208; s += 1.7) for (let t = -34; t < 32; t += 1.7) {
      const e = s * 3.1 + t * 7.7, S = s + (hsh(e) - 0.5) * 1.7, D = t + (hsh(e + 1) - 0.5) * 1.7, [X, Z] = G.world(S, D), r = G.rock(X, Z); if (Math.hypot(S - m.stand[0], D - m.stand[1]) < 5.5) continue;
      const open = S > 34 && S < 70 && D < 2, rim = r > 0.03 && r < 0.9, hang = r >= 0.9 && !G.wet(X, Z) && S > -30 && S < 40 && D > 9; /* the jungle coming down over the right-hand rock */ if (hsh(e + 2) > (rim ? open ? 0.10 : 0.62 : hang ? 0.34 : r >= 0.9 && !G.wet(X, Z) && S > 0 ? 0.02 : 0)) continue;
      const k = (rim ? 0.45 + 0.75 * hsh(e + 3) : hang ? 0.4 + 0.5 * hsh(e + 3) : 0.3) * (open ? 0.5 : 1); at.push([new THREE.Vector3(X, this.g.heightAt(X, Z) - 0.35 * k, Z), k, hsh(e + 4) * 6.28, hsh(e + 5)]);
    }
    // and the undergrowth under the trees on both sides, thick beside the water
    const deep: typeof at = []; for (let s = -130; s < 206; s += LIGHT ? 4.6 : 3.1) for (let t = -52; t < 52; t += LIGHT ? 4.6 : 3.1) {
      const e = s * 5.3 + t * 2.9 + 11, S = s + (hsh(e) - 0.5) * 3, D = t + (hsh(e + 1) - 0.5) * 3, [X, Z] = G.world(S, D); if (G.rock(X, Z) > 0.03 || hsh(e + 2) > 0.92 - Math.max(0, Math.abs(D) - 26) * 0.018) continue;
      if (S > 30 && Math.hypot(S - m.stand[0], (D - m.stand[1]) * 1.2) < 13 || S > 40 && D > -30 && D < 4) continue;
      const k = (0.9 + 1.7 * hsh(e + 3)) * (S > 34 && S < 72 ? 0.75 : 1); deep.push([new THREE.Vector3(X, this.g.heightAt(X, Z) - 0.3 * k, Z), k, hsh(e + 4) * 6.28, hsh(e + 5)]);
      if (!G.bare(X, Z)) continue;   // the strip along the rock's edge, where no trunk stands: twice as thick
      const [x2, z2] = G.world(S + 1.7, D + 1.3), k2 = 0.7 + 0.9 * hsh(e + 6); if (G.rock(x2, z2) < 0.2) deep.push([new THREE.Vector3(x2, this.g.heightAt(x2, z2) - 0.3 * k2, z2), k2, hsh(e + 7) * 6.28, hsh(e + 8)]);
    }
    // the bushes under the trees are a lighter make (every third leaf, half as big again): there are many, half hidden
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), fine = shrubGeo(), thin = thinned(fine, 3, 1.55), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const plant = (all: typeof at, geo: THREE.BufferGeometry, name: string) => {
      const im = new THREE.InstancedMesh(geo, mat, all.length);
      all.forEach(([p, k, a, t], i) => { im.setMatrixAt(i, M.compose(p, q.setFromAxisAngle(up, a), new THREE.Vector3(k, k * (0.8 + 0.5 * t), k))); im.setColorAt(i, c.setRGB(1.0 + 0.9 * t, 1.15 + 0.6 * t, 0.6)); });
      im.name = name; im.castShadow = geo === fine; im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
    };
    plant(at.filter(a => a[1] > 0.55), fine, 'shrubs on the rock'); plant([...at.filter(a => a[1] <= 0.55), ...deep], thin, 'undergrowth');
  }

  /** Mist hanging in the steps above and blown off the foot, and the spray where the water strikes. */
  private air() {
    const tex = mistTexture(), puff = (s: number, t: number, n: number, r: number, wide: number, up: number, a: number, lift = 0) => { for (let i = 0; i < n; i++) {
      const S = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, rotation: hsh(i * 7.7 + s) * 6.28 })), k = hsh(i * 3.3 + s), p = this.on(s + (hsh(i * 1.9 + s) - 0.5) * wide * 0.6, t + (hsh(i * 2.7 + s) - 0.5) * wide); S.renderOrder = 5; p.y += lift; this.mist.push({ s: S, at: p, r, up, a, k }); this.group.add(S); } };
    puff(-150, 0, 11, 50, 70, 18, 0.42, 9); puff(-105, 0, 11, 38, 46, 15, 0.38, 6); puff(-68, 0, 9, 26, 28, 11, 0.30, 4); puff(-34, 0, 6, 15, 16, 8, 0.18, 2); puff(16, 1, 14, 13, 22, 9, 0.30); puff(9, 3, 9, 13, 14, 7, 0.26, 2); puff(0, 2, 6, 11, 11, 7, 0.22, 2); puff(20, 9, 8, 15, 14, 12, 0.26, 1); puff(24, 0, 8, 20, 26, 14, 0.18, 2);
    const at: number[] = [], dir: number[] = []; let q = 1; const rnd = () => hsh(q++ * 1.37);
    for (const [s, t, wide, deep, n, size, up] of [[18, 1, 20, 5, 190, 1.9, 4], [4, 0, 11, 6, 50, 1.4, 3], [-13, 1, 7, 3, 50, 1.6, 3.5], [-28, 0, 9, 3, 40, 1.7, 3.5], [-43, 1, 12, 3, 40, 1.8, 3.5], [-60, 0, 12, 3, 40, 2, 3.5], [9, -15, 12, 3, 50, 1.0, 2.6], [27, 5, 8, 8, 40, 1.2, 2.6], [40, 1, 7, 12, 40, 0.8, 2]]) for (let i = 0; i < n; i++) {
      const p = this.on(s + (rnd() - 0.5) * deep, t + (rnd() - 0.5) * wide), out = up * (0.1 + 0.6 * rnd()), [ux, uz] = this.g.glen!.raw.m.up, side = (rnd() - 0.5) * up * 0.7; at.push(p.x, p.y + 0.3, p.z, size * (0.5 + 0.8 * rnd())); dir.push(-ux * out - uz * side, up * (0.25 + 0.65 * rnd()), -uz * out + ux * side, rnd());
    }
    this.group.add(this.spray = sprayPoints(at, dir));
  }

  update(t: number, px: number, pz: number, eye?: THREE.Vector3) {
    const G = this.g.glen!, d = Math.hypot(G.x - px, G.z - pz), e = eye ? Math.hypot(G.x - eye.x, G.z - eye.z) : d; this.group.visible = Math.min(d, e) < 4500; if (!this.group.visible) return;
    if (!this.asked && Math.min(d, e) < 3000) void this.load();
    if (!this.sky) { let o: THREE.Object3D = this.group; while (o.parent) o = o.parent; o.traverse(q => { if ((q as THREE.HemisphereLight).isHemisphereLight) this.sky ??= q as THREE.HemisphereLight; }); }   // (mist and spray take no light of their own: they go dark with the sky)
    const S = this.sky, lit = S ? Math.max(0.06, Math.min(1, S.intensity * (S.color.r + S.color.g + S.color.b) / 3 / 0.8)) : 1; if (this.spray) { this.spray.visible = d < 900; (this.spray.material as THREE.PointsMaterial).color.setRGB(0.58 * lit, 0.62 * lit, 0.64 * lit); }
    if (this.veil) this.veil.visible = !this.waiting; if (this.spray && this.waiting) this.spray.visible = false;
    const [ux, uz] = G.raw.m.up;
    for (const f of this.mist) {
      f.s.visible = d < 1800 && !this.waiting; if (!f.s.visible) continue; const life = (t * (0.035 + 0.03 * f.k) + f.k * 7) % 1, w = life * 9 * (0.4 + f.k), r = f.r * (0.7 + 0.8 * life);
      f.s.position.set(f.at.x - ux * w, f.at.y + life * f.up, f.at.z - uz * w); f.s.scale.set(r * 1.25, r, 1); const mt = f.s.material as THREE.SpriteMaterial; mt.color.setRGB(0.50 * lit, 0.52 * lit, 0.55 * lit); mt.opacity = f.a * Math.sin(Math.PI * life) * (eye ? Math.max(0, Math.min(1, (f.s.position.distanceTo(eye) - r * 0.45) / 40)) : 1);   // (thin where you stand in it)
    }
  }
}
