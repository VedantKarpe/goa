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
import { GRAIN, STONE, block, grainTexture } from './ghatStone';
import { LIGHT } from './look';
import { nightGlow } from './nightGlow';
import { FLOW, hsh, mistTexture, sprayPoints } from './dudhsagarFalls';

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

/** Rock and water in one: dark broken stone, near black where it is wet, and the white running over it. */
function faceMaterial(u: U): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = waterTime; sh.uniforms.uNight = nightGlow.on; sh.uniforms.uGrain = { value: grainTexture() };
    sh.vertexShader = 'uniform vec3 uOrg; attribute vec4 aAt; attribute float aEdge; varying vec4 vAt; varying float vEd; varying vec3 vNw, vPw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = aAt; vEd = aEdge; vNw = normal; vPw = position - uOrg;');
    sh.fragmentShader = 'uniform float uNight; uniform sampler2D uRk, uWt; uniform vec4 uBox; uniform vec3 uRight; uniform float uTime; varying vec4 vAt; varying float vEd; varying vec3 vNw, vPw;\n' + GRAIN + FLOW + STONE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 P = vAt.xy, uvF = (P - uBox.xy) / uBox.zw, fl = vAt.zw; float px = length(fwidth(vPw)), nr = 1.0 - smoothstep(0.02, 0.14, px), md = 1.0 - smoothstep(0.15, 0.9, px);
        vec3 rk = texture2D(uRk, uvF).rgb, wt = texture2D(uWt, uvF).rgb;
        wt.r = texture2D(uWt, uvF + vec2(sway(fl, uTime) * 0.32, 0.0) / uBox.zw, 1.2).r;                         // the strands swing a little as the water comes down them
        float wa = 0.0; vec3 wc = vec3(0.0), rc = vec3(0.0); vec4 st = vec4(0.0);
        // the water: thickly white where it is deep, coming apart into threads at its edges. Everything in it runs along the
        // fall: long fine threads, slow soft swells between them, clumps passing down; nothing lies across it
        if (wt.r > 0.015) { float ag = fl.y - uTime, wob = (dn(vec2(fl.x * 0.5, ag * 0.8)) - 0.5) * 1.1, tx = fl.x + wob;
        float cl = clumps(fl, uTime, max(px, 0.06));
        float t1 = dn(vec2(tx * 2.1, ag * 0.42)), t2 = dn(vec2(tx * 5.7 + 9.0, ag * 0.8)), t3 = dn(vec2(tx * 14.0 + 3.0, ag * 1.5)), thr = mix(t1, t1 * 0.45 + t2 * 0.55, md); thr = mix(thr, thr * 0.68 + t3 * 0.32, nr);
        float rag = wt.r + ((thr - 0.5) * 0.85 + (cl - 0.45) * 0.40) * smoothstep(0.02, 0.20, wt.r) * (1.0 - 0.6 * smoothstep(0.6, 1.0, wt.r)), body = smoothstep(0.16, 0.60, rag), thick = smoothstep(0.50, 1.0, rag);   // (the edges ragged with threads)
        float swell = dn(vec2(tx * 0.55 + 31.0, ag * 1.15)) * 0.65 + dn(vec2(tx * 1.3 + 5.0, ag * 2.3)) * 0.35;                            // where it billows
        wa = body * mix(0.35 + 0.65 * smoothstep(0.35, 0.62, thr * 0.7 + cl * 0.4), 1.0, thick);
        float lum = mix(0.52 + 0.55 * thr + 0.22 * cl, 0.52 + 0.48 * smoothstep(0.24, 0.70, swell) + mix(0.46, 0.32, smoothstep(0.75, 1.1, rag)) * (thr - 0.5) + 0.12 * cl, thick) * (0.90 + 0.14 * smoothstep(0.2, 0.8, rk.b));   // (the rock under it still shows as shade)
        wc = mix(vec3(0.250, 0.285, 0.300), vec3(0.830, 0.845, 0.850), smoothstep(0.35, 1.05, lum)); }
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
  m.customProgramCacheKey = () => 'tambdi-face5'; return m;
}

/** A puff has depth: it veils whatever stands within it, and no rock or water cuts it along a hard line. */
function veil(m: THREE.SpriteMaterial): THREE.SpriteMaterial {
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;
    { float far = length(mvPosition.xyz); vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * max(0.3, 1.0 - 0.42 * length(modelMatrix[1].xyz) / far), 1.0); gl_Position.z = nearer.z / nearer.w * gl_Position.w; }`); };
  m.customProgramCacheKey = () => 'tambdi-veil1'; return m;
}

export class TambdiFall {
  private plants: THREE.Object3D[] = [];
  readonly group = new THREE.Group();
  private mist: { s: THREE.Sprite; at: THREE.Vector3; r: number; up: number; a: number; k: number; blown: number; white: number }[] = [];
  private spray: THREE.Points | null = null; private sky: THREE.HemisphereLight | null = null; private asked = false;
  private waiting = false;
  /** Built, or not to be had. */
  done = false;
  constructor(private g: Ground) { this.group.name = 'tambdi surla waterfall'; const G = g.glen!; woodShade.uShadeGlen.value.set(G.x, G.z, GLEN_WOOD + 60, 1); }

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
    const u: U = { uRk, uWt, uBox: { value: new THREE.Vector4(f.t0, 0, f.t1 - f.t0, f.len) }, uOrg: { value: new THREE.Vector3(G.x, 350, G.z) }, uRight: { value: new THREE.Vector3(-m.up[1], 0, m.up[0]) } };
    const face = new THREE.Mesh(geo, faceMaterial(u)); face.name = 'rock and water'; face.receiveShadow = true; this.group.add(face);
    this.waiting = true; face.onAfterRender = r => { if ((r.properties.get(face.material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady()) { this.waiting = false; face.onAfterRender = () => {}; } };   // (no water hanging in the air while the card is still making the rock)
    this.boulders(); this.shrubs(); this.air();
  }

  private on(s: number, t: number): THREE.Vector3 { const [X, Z] = this.g.glen!.world(s, t); return new THREE.Vector3(X, this.g.heightAt(X, Z), Z); }

  /** Broken blocks, their corners only a little rounded: brown on the left bank, grey down the stream, black and wet in the chute. */
  private boulders() {
    const G = this.g.glen!, parts: THREE.BufferGeometry[] = [], TINT = [[0x93877d, 0x82786f, 0x9d8d80], [0x908d88, 0x9c9993, 0x807d79], [0x5e5c59, 0x66635f, 0x53514e]];
    G.raw.m.boulders.forEach(([s, t, r, flat, kind], b) => {
      const p = this.on(s, t); let low = p.y; for (let a = 0; a < 6; a++) low = Math.min(low, this.on(s + Math.cos(a) * r * 0.7, t + Math.sin(a) * r * 0.7).y);
      const h = (k: number) => hsh(b * 7.13 + k * 3.31), geo = block(b, r > 1.4 ? LIGHT ? 6 : 9 : r > 0.8 ? 5 : 3); geo.scale(r * (0.85 + 0.45 * h(1)) * 1.1, r * flat * 1.15, r * (0.8 + 0.4 * h(2)) * 1.1).rotateX((h(80) - 0.5) * 0.7).rotateZ((h(81) - 0.5) * 0.6).rotateY(h(82) * 6.28).translate(p.x, low + r * flat * 0.42, p.z);
      const c = new THREE.Color(TINT[kind][b % 3]).multiplyScalar(0.85 + 0.3 * hsh(b * 7.7)), a = new Float32Array(geo.attributes.position.count * 4); for (let i = 0; i < a.length; i += 4) a.set([c.r, c.g, c.b, low], i);
      geo.setAttribute('aCol', new THREE.BufferAttribute(a, 4)); parts.push(geo);
    });
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = sh => { sh.uniforms.uGrain = { value: grainTexture() }; sh.uniforms.uNight = nightGlow.on;
      sh.vertexShader = 'attribute vec4 aCol; varying vec4 vBc; varying vec3 vBw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBc = aCol; vBw = position;');
      sh.fragmentShader = 'uniform float uNight; varying vec4 vBc; varying vec3 vBw;\n' + GRAIN + STONE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float bpx = length(fwidth(vBw)), nr = 1.0 - smoothstep(0.012, 0.09, bpx), md = 1.0 - smoothstep(0.1, 0.6, bpx), foot = smoothstep(0.1, 1.0, vBw.y - vBc.a + (n3(vBw * 1.4) - 0.5) * 0.6);
        vec4 sb = stone(vBw + 60.0, nr, md * 0.45); diffuseColor.rgb = sb.rgb * vBc.rgb * 3.4;
        float ms = smoothstep(0.52, 0.72, n3(vBw * 0.8 + 30.0) * 0.6 + n3(vBw * 3.5) * 0.3 + 0.1 * n3(vBw * 11.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.075, 0.020) * (0.6 + 0.8 * n3(vBw * 6.0)), ms * 0.6 * foot);
        diffuseColor.rgb *= mix(0.42, 1.0, foot);   // (dark where the water has wet them)`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = bumped(normal, -vViewPosition, sb.a * 0.8);`).replace('#include <opaque_fragment>', GLOW('0.0'));
    };
    mat.customProgramCacheKey = () => 'tambdi-boulder2';
    // and the rubble lying between them and down the left bank
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), small: THREE.BufferGeometry[] = [];
    for (let j = 0, n = LIGHT ? 170 : 420; j < n; j++) {
      const k = (a: number) => hsh(j * 3.7 + a * 1.9 + 400), s = 8 + 92 * k(1), t = -26 + 44 * k(2), [X, Z] = G.world(s, t); if (G.rock(X, Z) < 0.35 || G.wet(X, Z) || Math.hypot(s - G.raw.m.stand[0], t - G.raw.m.stand[1]) < 3) continue;
      const r = 0.16 + 0.55 * k(3) ** 2.2, y = this.g.heightAt(X, Z), geo = block(200 + j % 23, 1); geo.applyMatrix4(M.compose(new THREE.Vector3(X, y + r * 0.15, Z), q.setFromEuler(e.set(k(5) - 0.5, k(6) * 6.28, k(7) - 0.5)), new THREE.Vector3(r * (0.9 + 0.5 * k(8)), r * 0.75, r)));
      const c = new THREE.Color(TINT[t < -8 ? 0 : 1][j % 3]).multiplyScalar(0.8 + 0.4 * k(9)), a = new Float32Array(geo.attributes.position.count * 4); for (let i = 0; i < a.length; i += 4) a.set([c.r, c.g, c.b, y - 0.35], i); geo.setAttribute('aCol', new THREE.BufferAttribute(a, 4)); small.push(geo);
    }
    const all = new THREE.Mesh(mergeGeometries([...parts, ...small])!, mat); all.name = 'boulders'; all.castShadow = all.receiveShadow = true; this.group.add(all);
  }

  /** The forest's edge hanging over the rock, and tufts in its cracks. */
  private shrubs() {
    const G = this.g.glen!, at: [THREE.Vector3, number, number, number][] = [], m = G.raw.m;
    for (let s = -184; s < 208; s += 1.7) for (let t = -34; t < 32; t += 1.7) {
      const e = s * 3.1 + t * 7.7, S = s + (hsh(e) - 0.5) * 1.7, D = t + (hsh(e + 1) - 0.5) * 1.7, [X, Z] = G.world(S, D), r = G.rock(X, Z); if (Math.hypot(S - m.stand[0], D - m.stand[1]) < 5.5) continue;
      const open = S > 34 && S < 70 && D < 2, rim = r > 0.03 && r < 0.9, hang = r >= 0.9 && !G.wet(X, Z) && S > -30 && S < 40 && D > 9; /* the jungle coming down over the right-hand rock */ if (hsh(e + 2) > (rim ? open ? 0.10 : 0.72 : hang ? D > 12.5 ? 0.80 : 0.42 : r >= 0.9 && !G.wet(X, Z) && S > 0 ? 0.02 : 0)) continue;
      const k = (rim ? 0.45 + 0.75 * hsh(e + 3) : hang ? (D > 12.5 ? 0.6 : 0.4) + 0.6 * hsh(e + 3) : 0.3) * (open ? 0.5 : 1); at.push([new THREE.Vector3(X, this.g.heightAt(X, Z) - 0.35 * k, Z), k, hsh(e + 4) * 6.28, hsh(e + 5)]);
    }
    // and the undergrowth under the trees on both sides, thick beside the water
    const deep: typeof at = []; for (let s = -130; s < 206; s += LIGHT ? 3.6 : 2.3) for (let t = -56; t < 56; t += LIGHT ? 3.6 : 2.3) {
      const e = s * 5.3 + t * 2.9 + 11, S = s + (hsh(e) - 0.5) * 3, D = t + (hsh(e + 1) - 0.5) * 3, [X, Z] = G.world(S, D); if (G.rock(X, Z) > 0.03 || hsh(e + 2) > 0.92 - Math.max(0, Math.abs(D) - 26) * 0.018) continue;
      if (S > 30 && Math.hypot(S - m.stand[0], (D - m.stand[1]) * 1.2) < 13 || S > 40 && D > -30 && D < 4) continue;
      const k = (0.9 + 1.7 * hsh(e + 3)) * (S > 34 && S < 72 ? 0.75 : 1); deep.push([new THREE.Vector3(X, this.g.heightAt(X, Z) - 0.3 * k, Z), k, hsh(e + 4) * 6.28, hsh(e + 5)]);
      if (!G.bare(X, Z)) continue;   // the strip along the rock's edge, where no trunk stands: twice as thick
      const [x2, z2] = G.world(S + 1.7, D + 1.3), k2 = 0.7 + 0.9 * hsh(e + 6); if (G.rock(x2, z2) < 0.2) deep.push([new THREE.Vector3(x2, this.g.heightAt(x2, z2) - 0.3 * k2, z2), k2, hsh(e + 7) * 6.28, hsh(e + 8)]);
    }
    for (let j = 0; j < (LIGHT ? 60 : 150); j++) { const e = j * 3.9 + 700, r = 1.8 + 12 * Math.sqrt(hsh(e)), a = hsh(e + 1) * 6.28, [X, Z] = G.world(m.stand[0] + Math.cos(a) * r, m.stand[1] + Math.sin(a) * r), k = 0.16 + 0.42 * hsh(e + 2) * Math.min(1, r / 7); if (G.rock(X, Z) < 0.3) at.push([new THREE.Vector3(X, this.g.heightAt(X, Z) - 0.06 * k, Z), k, hsh(e + 3) * 6.28, hsh(e + 4)]); }   // seedlings and ferns about your feet
    for (let j = 0; j < (LIGHT ? 420 : 900); j++) {   // and all along the bank's edge, where the earth breaks off over the rock
      const e = j * 5.7 + 1900, S = 24 + 72 * hsh(e), D = -42 + 40 * hsh(e + 1), [X, Z] = G.world(S, D), r = G.rock(X, Z); if (r < 0.08 || r > 0.62 || Math.hypot(S - m.stand[0], D - m.stand[1]) < 2.2) continue;
      const k = 0.16 + 0.34 * hsh(e + 2); at.push([new THREE.Vector3(X, this.g.heightAt(X, Z) - 0.12 - 0.05 * k, Z), k, hsh(e + 3) * 6.28, hsh(e + 4)]);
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
    puff(-150, 0, 11, 50, 70, 18, 0.42, 9); puff(-105, 0, 11, 38, 46, 15, 0.38, 6); puff(-68, 0, 9, 26, 28, 11, 0.30, 4); puff(-34, 0, 6, 15, 16, 8, 0.18, 2); puff(17, 0, 14, 13, 18, 10, 0.24, 3, 0.12, 0.66); puff(16, 3, 9, 12, 14, 7, 0.22, 3, 0.12, 0.66); puff(0, 0, 8, 10, 13, 7, 0.24, 2, 0.3); puff(9, 8, 7, 14, 12, 12, 0.22, 1, 0.12); puff(36, 0, 7, 18, 24, 13, 0.13, 2); puff(-4, 0, 5, 7, 9, 6, 0.24, 2, 0.4);   // (behind the blocks in its foot, or their planes would cut each other; and before the chute itself, white on white: its edges melt into the air)
    // the spray thrown up where it strikes, billowing white before the blocks and drifting off down the stream (as in the photograph, where the whole foot is lost in it)
    puff(25, 0, 12, 10, 14, 10, 0.24, 3.5, 0.3, 0.80); puff(22, -5, 11, 9, 9, 10, 0.22, 3, 0.25, 0.84); puff(31, 4, 13, 11, 13, 9, 0.20, 3, 0.45, 0.76); puff(37, 2, 9, 10, 15, 6, 0.13, 2, 0.7, 0.70); puff(14, 6, 7, 9, 6, 9, 0.20, 3, 0.2, 0.76);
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
    const [ux, uz] = G.raw.m.up;
    for (const f of this.mist) {
      f.s.visible = d < 1800 && !this.waiting; if (!f.s.visible) continue; const life = (t * (0.035 + 0.03 * f.k) + f.k * 7) % 1, w = life * 9 * (0.4 + f.k) * f.blown, r = f.r * (0.7 + 0.8 * life);
      f.s.position.set(f.at.x - ux * w, f.at.y + life * f.up, f.at.z - uz * w); f.s.scale.set(r * 1.25, r, 1); const mt = f.s.material as THREE.SpriteMaterial; mt.color.setRGB(f.white * 0.97 * lit * (1 - 0.28 * nightGlow.on.value), f.white * lit, f.white * 1.04 * lit * (1 + 0.35 * nightGlow.on.value)); mt.opacity = f.a * (1 - 0.35 * nightGlow.on.value) * Math.sin(Math.PI * life) * (eye ? Math.max(0, Math.min(1, (f.s.position.distanceTo(eye) - r * 0.45) / 40)) : 1);   // (thin where you stand in it)
    }
  }
}
