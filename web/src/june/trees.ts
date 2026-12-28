// Broad-leaved street trees, palms' cousins and clipped hedges: real branching, crowns of leafy sprigs the sun shines through.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bark, rng } from './tex';
import { leafSheet, LONG, SMALL } from './leaves';

let leafM: THREE.MeshStandardMaterial | null = null, barkM: THREE.MeshStandardMaterial | null = null;
/** Light coming through from behind, on what is thin and green. */
export const THROUGH = `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { vec3 L = directionalLights[0].direction, V = normalize(vViewPosition); float through = pow(max(dot(-V, L) * 0.5 + 0.5, 0.0), 3.0), sh = 1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        sh = receiveShadow ? getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]) : 1.0;
        #endif
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.15, 0.3) * directionalLights[0].color * (0.02 + 0.2 * through) * (0.25 + 0.75 * sh) * vColor.g; }
      #endif`;
export function leafMaterial(): THREE.MeshStandardMaterial {
  if (leafM) return leafM; const map = leafSheet();
  const m = leafM = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.4, color: 0xe6e2cf }); m.alphaToCoverage = true;
  m.onBeforeCompile = s => {
    // each leaf is lit as part of the round crown, not by which way its card faces; and light comes through from behind
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', THROUGH);
  };
  return m;
}
export const barkMaterial = () => barkM ??= new THREE.MeshStandardMaterial({ ...bark(), normalScale: new THREE.Vector2(1.6, 1.6), color: 0x8f867a, vertexColors: true, roughness: 1 });

function cards(out: { P: number[]; N: number[]; C: number[]; U: number[] }, cx: number, cy: number, cz: number, rx: number, ry: number, n: number, size: number, r: () => number, mid: THREE.Vector3, tone: number, low = -0.55, kind = SMALL, ragged = 0) {
  const a1 = r() * 9, a2 = r() * 9, a3 = r() * 9, U0 = kind % 2 / 2, V0 = (kind >> 1) / 2;
  const t = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const v = 1 - 2 * (i + 0.5) / n; if (v < low) continue; const a = i * 2.39996 + r() * 0.8, h = Math.sqrt(1 - v * v), deep = Math.pow(r(), 1.8), stray = ragged && r() < 0.1 ? 1.06 + r() * 0.08 : 1; d.set(Math.cos(a) * h, v, Math.sin(a) * h); const q = (1.04 - deep * 0.6) * stray * (1 + ragged * (Math.sin(d.x * 4.2 + a1) * Math.sin(d.z * 4.6 + a2) + 0.6 * Math.sin(d.y * 6 + d.x * 5 + a3))); const px = cx + d.x * rx * q, py = cy + d.y * ry * q, pz = cz + d.z * rx * q;
    t.set(r() - 0.5, (r() - 0.62) * 0.9, r() - 0.5).addScaledVector(d, 0.55).normalize(); b.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(t).normalize(); const L = size * (0.75 + r() * 0.55), W = L * 0.5;
    nn.set(px - mid.x, (py - mid.y) * 1.25 + 0.4, pz - mid.z).normalize().multiplyScalar(0.55).addScaledVector(d, 0.6); { const w = ragged ? 0.95 : 0.6; nn.x += (r() - 0.5) * w; nn.y += (r() - 0.5) * w; nn.z += (r() - 0.5) * w; } nn.normalize();
    const k = tone * (1 - deep * 0.55) * (0.72 + 0.28 * Math.max(0, v * 0.5 + 0.5)) * (0.82 + r() * 0.36), young = r() < 0.12 ? 0.16 : 0, y = (r() - 0.4) * 0.2 + young, c = [k * (1 + y), k, k * (1 - y)];
    const A = [px - b.x * W - t.x * L * 0.4, py - b.y * W - t.y * L * 0.4, pz - b.z * W - t.z * L * 0.4], B = [px + b.x * W - t.x * L * 0.4, py + b.y * W - t.y * L * 0.4, pz + b.z * W - t.z * L * 0.4], C = [px + b.x * W + t.x * L * 0.6, py + b.y * W + t.y * L * 0.6, pz + b.z * W + t.z * L * 0.6], D = [px - b.x * W + t.x * L * 0.6, py - b.y * W + t.y * L * 0.6, pz - b.z * W + t.z * L * 0.6];
    for (const [p, uu, vv] of [[A, 0, 1], [B, 1, 1], [C, 1, 0], [A, 0, 1], [C, 1, 0], [D, 0, 0]] as [number[], number, number][]) { out.P.push(p[0], p[1], p[2]); out.N.push(nn.x, nn.y, nn.z); out.C.push(c[0], c[1], c[2]); out.U.push(U0 + uu * 0.5, V0 + vv * 0.5); } }
}
const pack = (o: { P: number[]; N: number[]; C: number[]; U: number[] }) => { const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(o.P, 3)); g.setAttribute('normal', f(o.N, 3)); g.setAttribute('color', f(o.C, 3)); g.setAttribute('uv', f(o.U, 2)); return g; };

/** A tree `H` metres high, crown `R` in radius: [wood, leaves]. */
export function tree(H: number, R: number, seed: number, tone = 0.8, kind = LONG): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const r = rng(seed * 311 + 7), wood: THREE.BufferGeometry[] = [], out = { P: [] as number[], N: [] as number[], C: [] as number[], U: [] as number[] }, tips: THREE.Vector3[] = [], mid = new THREE.Vector3(0, H * 0.62, 0);
  const limb = (a: THREE.Vector3, dir: THREE.Vector3, L: number, w: number, lvl: number) => {
    const p = [a.clone()], d = dir.clone(); let q = a.clone(); const n = lvl ? 4 : 5; for (let i = 0; i < n; i++) { d.x += (r() - 0.5) * 0.28; d.z += (r() - 0.5) * 0.28; d.y += lvl ? 0.09 : 0.02; d.normalize(); q = q.clone().addScaledVector(d, L / n); p.push(q); }
    const e = w * (lvl > 1 ? 0.35 : 0.6), sides = lvl === 0 ? 14 : lvl === 1 ? 9 : 5, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), n * 3, 1, sides), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, S = n * 3, cur = new THREE.CatmullRomCurve3(p);
    for (let i = 0; i <= S; i++) { const c = cur.getPointAt(i / S), f = i / S, rad = (w + (e - w) * f) + (lvl === 0 ? w * 0.4 * Math.exp(-f * 11) : 0); for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j, bump = lvl === 0 ? 1 + 0.16 * Math.sin(j / sides * Math.PI * 2 * 4 + 1) * Math.exp(-f * 5) + 0.05 * Math.sin(j * 1.9 + i) : 1; P.setXYZ(k, c.x + N.getX(k) * rad * bump, c.y + N.getY(k) * rad * bump, c.z + N.getZ(k) * rad * bump); U.setXY(k, j / sides * Math.max(1, Math.round(w * 6)) * 0.6, f * L); } }
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.count * 3).fill(lvl ? 0.8 : 1), 3)); g.computeVertexNormals(); wood.push(g);
    if (lvl >= 2) { tips.push(q); return; }
    const kids = lvl === 0 ? 5 : 4; for (let i = 0; i < kids; i++) { const an = i / kids * Math.PI * 2 + r() * 1.1, out2 = lvl === 0 ? 0.95 : 0.8, dd = d.clone().multiplyScalar(lvl === 0 ? 0.7 : 0.55); dd.x += Math.cos(an) * out2; dd.z += Math.sin(an) * out2; dd.y += lvl === 0 ? 0.25 + r() * 0.4 : (r() - 0.3) * 0.7; dd.normalize(); limb(cur.getPointAt(lvl === 0 ? 0.86 + r() * 0.14 : 0.62 + r() * 0.38), dd, lvl === 0 ? R * (0.62 + r() * 0.25) : R * (0.42 + r() * 0.2), e * (lvl === 0 ? 0.72 : 0.62), lvl + 1); }
  };
  limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3((r() - 0.5) * 0.14, 1, (r() - 0.5) * 0.14), H * 0.34, H * 0.032, 0);
  for (const t of tips) { const q = R * (0.3 + r() * 0.13); cards(out, t.x, t.y + q * 0.1, t.z, q * 1.04, q * 0.74, 215, 0.82, r, mid, tone * (0.82 + r() * 0.34), -0.5, kind, 0.2); }
  cards(out, 0, H * 0.7, 0, R * 0.74, H * 0.19, 520, 0.95, r, mid, tone * 0.6, -0.8, kind, 0.16);
  return [mergeGeometries(wood)!, pack(out)];
}
/** A clipped hedge or a bushy plant bed: L long, W deep, H high. */
export function hedge(L: number, W: number, H: number, seed: number, tone = 0.85): THREE.BufferGeometry {
  const r = rng(seed * 97 + 3), out = { P: [] as number[], N: [] as number[], C: [] as number[], U: [] as number[] }, n = Math.ceil(L / 0.7); for (let i = 0; i < n; i++) for (const z of W > 1 ? [-0.27, 0.27] : [0]) { const x = -L / 2 + (i + 0.5) * L / n + (r() - 0.5) * 0.2, h = H * (0.8 + r() * 0.35); cards(out, x, h * 0.5, z * W, 0.55, h * 0.52, 200, 0.3, r, new THREE.Vector3(x, h * 0.3, z * W * 0.5), tone * (0.8 + r() * 0.4), -0.7); } return pack(out);
}
export function plant(size: number, seed: number): THREE.BufferGeometry { const r = rng(seed), out = { P: [] as number[], N: [] as number[], C: [] as number[], U: [] as number[] }; cards(out, 0, size * 0.8, 0, size, size, 26, size * 1.5, r, new THREE.Vector3(0, size * 0.4, 0), 0.95, -0.6); return pack(out); }

/** A coconut palm: [trunk, fronds]; each frond an arching rib hung with leaflets. */
export function palm(H: number, seed: number, every = 1): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const r = rng(seed * 57 + 11), lean = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(H * 0.05, H * 0.35, 0.1), new THREE.Vector3(H * 0.13, H * 0.72, 0), new THREE.Vector3(H * 0.17, H, 0)]), g = new THREE.TubeGeometry(lean, 60, 1, 12), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i <= 60; i++) { const c = lean.getPointAt(i / 60), w = 0.13 + 0.09 * Math.exp(-i * 0.25) + (i % 2) * 0.008; for (let j = 0; j <= 12; j++) { const k = i * 13 + j; p.setXYZ(k, c.x + n.getX(k) * w, c.y + n.getY(k) * w, c.z + n.getZ(k) * w); } } g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1.25), 3)); g.computeVertexNormals();
  const P: number[] = [], C: number[] = [], top = lean.getPointAt(1), a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), d = new THREE.Vector3();
  for (let f = 0; f < 26; f++) { const an = f * 2.39996, up = 1.1 - f / 26 * 1.55 + (r() - 0.5) * 0.2, L = 3.6 + r() * 1.1, dry = f > 23; side.set(-Math.sin(an), 0, Math.cos(an)); const at = (t: number, o: THREE.Vector3) => { const h = L * t * Math.cos(up * (1 - t * 0.6)), y = L * (Math.sin(up) * t - 0.62 * t * t * (1.1 - up * 0.3)); return o.set(top.x + Math.cos(an) * h, top.y + y, top.z + Math.sin(an) * h); };
    for (let i = 3; i < 46; i++) { const t = i / 46; at(t, a); at(t + 0.02, b); d.subVectors(b, a).normalize(); const l = 0.95 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) * (0.85 + r() * 0.3); for (const s of [1, -1]) { const q = 0.62 + r() * 0.12, tip = [a.x + side.x * s * l * q + d.x * l * 0.5, a.y - l * (0.42 + 0.3 * t) + d.y * l * 0.3, a.z + side.z * s * l * q + d.z * l * 0.5], w = 0.03 * (every > 1 ? every * 1.15 : 1), k = 0.75 + r() * 0.4; if (every > 1 && i % every) continue; P.push(a.x - d.x * w, a.y - d.y * w, a.z - d.z * w, a.x + d.x * w, a.y + d.y * w, a.z + d.z * w, tip[0], tip[1], tip[2]); for (let j = 0; j < 3; j++) dry ? C.push(0.2 * k, 0.13 * k, 0.05 * k) : C.push(0.105 * k * (0.85 + 0.4 * t), 0.165 * k, 0.034 * k); } } }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); q.computeVertexNormals(); return [g, q];
}
