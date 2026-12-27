// The tall trees of the Western Ghats forest round Tambdi Surla: each one grown, not put together from balls. A trunk that
// leans and thins, limbs that fork and fork again, and at the end of every twig a few sprays of small leaves, cut out of a
// picture drawn in code. Three kinds (a tall straight one, a low forked one, a slim young one), each in three makes
// for near, some way off and far, and a picture of itself for beyond that (world/trees.ts, world/cull.ts).
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { farTrees } from './trees';
import { LIGHT } from './look';

const rnds = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- the picture: four twigs with their leaves, light and shade only (the green is each tree's own) ----
const TW = 256, TH = 512, N = 4;
let twigs: { tex: THREE.DataTexture; img: HTMLCanvasElement[] } | null = null;
function twigPicture() {
  if (twigs) return twigs;
  const img: HTMLCanvasElement[] = [], px = new Uint8Array(TW * N * TH * 4);
  for (let n = 0; n < N; n++) {
    const c = document.createElement('canvas'); c.width = TW; c.height = TH; const x = c.getContext('2d', { willReadFrequently: true })!, r = rnds(911 + n * 77);
    const leaf = (X: number, Y: number, a: number, L: number) => {   // pointed, a little curved, one half darker, a pale midrib
      const v = 120 + r() * 120, w = L * (0.17 + 0.06 * r()), g = (k: number) => { const q = Math.min(255, v * k); return `rgb(${q * (0.90 + 0.16 * r())},${q},${q * 0.84})`; };
      x.save(); x.translate(X, Y); x.rotate(a); const b = (r() - 0.5) * w * 0.7;
      for (const s of [-1, 1]) { x.fillStyle = g(s < 0 ? 0.80 : 1.04); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.22, s * w * 1.15 + b, L * 0.66, s * w * 0.95 + b, L, b); x.quadraticCurveTo(L * 0.5, b * 0.7, 0, 0); x.fill(); }
      x.strokeStyle = g(1.22); x.lineWidth = 1.3; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.5, b * 0.7, L * 0.94, b); x.stroke(); x.restore();
    };
    const twig = (X: number, Y: number, a: number, L: number, deep: number) => {
      const bend = (r() - 0.5) * 0.5, steps = Math.round(L / 21); let u = X, w = Y; const at: [number, number, number][] = [];
      x.strokeStyle = '#6f6250'; x.lineWidth = deep ? 2 : 3.4; x.beginPath(); x.moveTo(u, w);
      for (let i = 0; i < steps; i++) { const q = a + bend * i / steps; u += Math.cos(q) * L / steps; w += Math.sin(q) * L / steps; x.lineTo(u, w); at.push([u, w, q]); } x.stroke();
      if (!deep) for (const [i, s] of [[0.10, 1], [0.2, -1], [0.34, 1], [0.46, -1], [0.6, 1], [0.7, -1]] as [number, number][]) { const p = at[Math.floor(i * steps)]; twig(p[0], p[1], p[2] + s * (0.75 + 0.25 * r()), L * (0.36 - 0.18 * i) , 1); }
      at.forEach(([p, q, d], i) => { if (!deep && i < 2) return; for (const s of [-1, 1]) if (r() < 0.93) leaf(p, q, d + s * (0.65 + 0.45 * r()), 43 * (0.8 + 0.45 * r()) * (1 - 0.25 * i / steps)); }); leaf(u, w, a + bend, 44);
    };
    twig(TW / 2, TH - 4, -Math.PI / 2, TH * 0.80, 0); img.push(c);
    const a = x.getImageData(0, 0, TW, TH).data; let m = [0, 0, 0, 0]; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) m = [m[0] + a[i], m[1] + a[i + 1], m[2] + a[i + 2], m[3] + 1];
    for (let y = 0; y < TH; y++) for (let k = 0; k < TW; k++) { const i = (y * TW + k) * 4, o = ((TH - 1 - y) * TW * N + n * TW + k) * 4, on = a[i + 3] > 8; for (let q = 0; q < 3; q++) px[o + q] = on ? a[i + q] : m[q] / m[3]; px[o + 3] = a[i + 3]; }   // (the empty parts in the leaves' mean colour, or the small copies get black edges)
  }
  for (let y = 0; y < 10; y++) for (let k = 0; k < 10; k++) px.fill(255, (y * TW * N + k) * 4, (y * TW * N + k) * 4 + 4);   // a white corner: what the wood is drawn with
  const tex = new THREE.DataTexture(px, TW * N, TH); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true;
  return twigs = { tex, img };
}

// ---- the shade under the trees: how closed the leaves are over each 2 m round the temple ----
const CS = 256, CELL = 2, cover = new Float32Array(CS * CS), shadePx = new Uint8Array(CS * CS);
const shadeTex = new THREE.DataTexture(shadePx, CS, CS, THREE.RedFormat); shadeTex.minFilter = shadeTex.magFilter = THREE.LinearFilter; shadeTex.needsUpdate = true;
export const woodShade = { uShadeMap: { value: shadeTex }, uShadeAt: { value: new THREE.Vector3(0, 0, 0) }, uShadeGlen: { value: new THREE.Vector4(0, 0, 0, 0) } };   // (z: 1 when there is such a forest)
const counted = new Set<number>();   // (a square of trees let go and made again counts once)
export function shadeFrom(cx: number, cz: number, trees: [number, number, number][]): void {
  const x0 = cx - CS * CELL / 2, z0 = cz - CS * CELL / 2, at = woodShade.uShadeAt.value; if (at.x !== cx || at.y !== cz) { cover.fill(0); counted.clear(); }
  for (const [X, Z, r] of trees) { const id = Math.round(X * 8) * 1e7 + Math.round(Z * 8); if (counted.has(id)) continue; counted.add(id); const u = (X - x0) / CELL, v = (Z - z0) / CELL, R = r * 1.25 / CELL; if (u < -R || v < -R || u > CS + R || v > CS + R) continue; for (let j = Math.max(0, Math.ceil(v - R)); j <= Math.min(CS - 1, v + R); j++) for (let i = Math.max(0, Math.ceil(u - R)); i <= Math.min(CS - 1, u + R); i++) { const d = Math.hypot(i - u, j - v) / R; cover[j * CS + i] += 0.75 * (1 - d * d); } }
  for (let i = 0; i < cover.length; i++) shadePx[i] = 255 * (1 - Math.exp(-1.5 * cover[i])); shadeTex.needsUpdate = true; woodShade.uShadeAt.value.set(cx, cz, 1);
}
/** The same for the camera's own place, smoothed over a few metres (0..1). */
export function coverAt(x: number, z: number): number {
  const at = woodShade.uShadeAt.value; if (!at.z) return 0; let s = 0;
  for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) { const i = Math.round((x + a - at.x) / CELL + CS / 2), j = Math.round((z + b - at.y) / CELL + CS / 2); if (i >= 0 && j >= 0 && i < CS && j < CS) s += shadePx[j * CS + i] / 1275; }
  return s;
}
export const SHADE_GLSL = `uniform sampler2D uShadeMap; uniform vec3 uShadeAt; uniform vec4 uShadeGlen;   // (uShadeGlen: round the waterfall, closed all over: middle, radius, on)
/** How closed the forest is over a place on the ground (0..1). */
float woodCover(vec2 p) { vec2 q = (p - uShadeAt.xy) / ${(CS * CELL).toFixed(1)}; vec2 e = abs(q); return max(uShadeAt.z * texture2D(uShadeMap, q + 0.5).r * (1.0 - smoothstep(0.42, 0.49, max(e.x, e.y))), uShadeGlen.w * 0.86 * (1.0 - smoothstep(uShadeGlen.z * 0.8, uShadeGlen.z, distance(p, uShadeGlen.xy)))); }
`;
/** The light under closed trees: a third of the open sky's, and greener. */
export const SHADE_LIGHT = (at: string, much = '1.0') => `{ float wc = woodCover(${at}) * ${much}; reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.90, 0.84, 0.66), wc); }`;

// ---- a tree ----
interface Kind { crook: number; vine?: number; side?: number; h: number; r: number; first: number; limbs: number; reach: number; rise: number; leaders: number; lean: number; col: number; leaf: number; seed: number }
const KINDS: Kind[] = [
  { h: 16.5, r: 0.27, first: 0.42, limbs: 12, reach: 5.2, rise: 0.50, leaders: 1, lean: 0.9, col: 0x5a7c3c, leaf: 1.35, seed: 5, crook: 0.17, vine: 70 },    // tall
  { h: 13.5, r: 0.33, first: 0.40, limbs: 6, reach: 4.6, rise: 0.62, leaders: 3, lean: 1.9, col: 0x4b6d35, leaf: 1.3, seed: 23, crook: 0.34, vine: 50 },     // forked low, spreading
  { h: 9.0, r: 0.10, first: 0.40, limbs: 9, reach: 2.7, rise: 0.42, leaders: 1, lean: 1.0, col: 0x688a42, leaf: 1.15, seed: 41, crook: 0.22 },      // young, slim, in the half light
  { h: 15.5, r: 0.21, first: 0.36, limbs: 12, reach: 5.3, rise: 0.62, leaders: 1, lean: 2.0, col: 0x587c3c, leaf: 1.3, seed: 67, side: 0.5, crook: 0.25, vine: 150 },   // along the path: its long low limbs reach out over it (towards +x)
  { h: 13.0, r: 0.20, first: 0.40, limbs: 7, reach: 4.9, rise: 0.75, leaders: 2, lean: 2.4, col: 0x4f7236, leaf: 1.3, seed: 101, side: 0.45, crook: 0.42, vine: 40 },
  { h: 14.0, r: 0.24, first: 0.33, limbs: 11, reach: 5.0, rise: 0.58, leaders: 1, lean: 1.6, col: 0x53773a, leaf: 1.3, seed: 211, side: 0.4, crook: 0.50 },   // the most crooked of them
  { h: 16.5, r: 0.17, first: 0.30, limbs: 7, reach: 4.6, rise: 0.80, leaders: 2, lean: 1.8, col: 0x5f8240, leaf: 1.3, seed: 307, side: 0.5, crook: 0.32, vine: 190 },   // slim, grown over with creepers
];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

interface Card { flat?: boolean; p: THREE.Vector3; d: THREE.Vector3; w: THREE.Vector3; l: number; k: number; ao: number; n: THREE.Vector3; tone: number }
interface Limb { pts: THREE.Vector3[]; r0: number; r1: number; deep: number }
const grown = new Map<number, { limbs: Limb[]; cards: Card[]; mid: THREE.Vector3; R: number }>();
function grow(kind: number) {
  const had = grown.get(kind); if (had) return had;
  const K = KINDS[kind], r = rnds(K.seed * 7919 + 13), limbs: Limb[] = [], tips: { p: THREE.Vector3; d: THREE.Vector3; s: number }[] = [];
  for (let i = 0; i < 7; i++) r();
  const bough = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, deep: number, wob: number, lift: number) => {
    const n = deep === 0 ? 12 : deep === 1 ? 6 : 4, pts = [from.clone()], d = dir.clone().normalize(), p = from.clone(), way = r() * 6.28, turn = 0.75 + 0.5 * r(), at = r() * 6.28;
    for (let i = 0; i < n; i++) { if (deep === 0 && i) { const c = K.crook * Math.sin(at + i * turn), w2 = way + i * 0.35; d.x += Math.cos(w2) * c; d.z += Math.sin(w2) * c; d.y += K.crook * 0.32; }   // (a trunk grows this way, then that, and up again)
      d.x += (r() - 0.5) * wob; d.z += (r() - 0.5) * wob; d.y += (r() - 0.5) * wob * 0.6 + lift; d.normalize(); p.addScaledVector(d, len / n); pts.push(p.clone()); }
    limbs.push({ pts, r0, r1, deep }); return { pts, d };
  };
  const pick = (pts: THREE.Vector3[], t: number) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return pts[i].clone().lerp(pts[i + 1], f - i); };
  const arm = (at: THREE.Vector3, a: number, reach: number, rr: number, rise: number) => {
    if (K.side) reach *= 1 + K.side * Math.cos(a);
    const b = bough(at, V(Math.cos(a), rise * (0.7 + 0.6 * r()), Math.sin(a)), reach, rr * 0.85, rr * 0.16, 1, K.side ? 0.75 : 0.55, -0.01);
    const subs = kind === 2 ? 3 : 5; for (let j = 0; j < subs; j++) { const t = 0.38 + 0.6 * (j + 0.5 * r()) / subs, q = pick(b.pts, t), s = j % 2 ? 1 : -1, aa = a + s * (0.5 + 0.6 * r()), L = reach * (0.50 - 0.22 * t) * (0.8 + 0.5 * r()); const e = bough(q, V(Math.cos(aa), 0.28 + 0.4 * r(), Math.sin(aa)), L, rr * 0.34, rr * 0.10, 2, 0.5, 0.0); tips.push({ p: e.pts[e.pts.length - 1], d: e.d, s: 1 }, { p: pick(e.pts, 0.5), d: e.d, s: 0.8 }); }
    tips.push({ p: b.pts[b.pts.length - 1], d: b.d, s: 1.1 });
  };
  const a0 = K.side ? 0 : r() * 6.28, stem = bough(V(0, -0.4, 0), V(Math.cos(a0) * 0.06 * K.lean, 1, Math.sin(a0) * 0.06 * K.lean), K.leaders > 1 ? K.h * K.first : K.h, K.r, K.leaders > 1 ? K.r * 0.72 : K.r * 0.16, 0, 0.10 * K.lean, 0.02);
  if (K.leaders > 1) for (let l = 0; l < K.leaders; l++) { const a = a0 + l * 6.28 / K.leaders + r() * 0.5, s = bough(stem.pts[stem.pts.length - 1], V(Math.cos(a) * 0.62, 1, Math.sin(a) * 0.62), K.h * (1 - K.first) * (0.8 + 0.3 * r()), K.r * 0.6, K.r * 0.14, 0, 0.26, 0.05); for (let i = 0; i < K.limbs; i++) { const t = 0.28 + 0.7 * i / K.limbs; arm(pick(s.pts, t), a + (i % 2 ? 1.2 : -1.2) + (r() - 0.5) * 1.6, K.reach * (0.72 - 0.34 * t) * (0.8 + 0.4 * r()), K.r * 0.26 * (1.15 - t * 0.6), K.rise * (0.6 + 0.8 * r())); } }
  else for (let i = 0; i < K.limbs; i++) { const t = i / (K.limbs - 1), y = K.first + (0.97 - K.first) * t; arm(pick(stem.pts, y), a0 + i * 2.39996 + (r() - 0.5) * 0.6, K.reach * (0.74 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.72)) - 0.62 * t * t) * (0.85 + 0.3 * r()), K.r * (0.36 - 0.18 * t), K.rise * (0.55 + 1.1 * t)); }
  // creepers up the trunk: a stem or two winding round it, their leaves flat on the bark in patches, thinning out higher up, and a loose vine hanging from a bough
  const creep: Card[] = [], T = stem.pts, topY = K.leaders > 1 ? 1 : 0.62;
  if (K.vine) {
    for (let v = 0; v < 2; v++) { const pts: THREE.Vector3[] = [], a1 = r() * 6.28, w = (v ? -1 : 1) * (2.2 + 2 * r()); for (let i = 0; i <= 12; i++) { const t = i / 12 * topY * (0.75 + 0.25 * v), c = pick(T, t), rr = K.r * (1.12 - 0.62 * t), a = a1 + w * t + 0.25 * Math.sin(i * 1.7); pts.push(c.add(V(Math.cos(a) * rr, 0, Math.sin(a) * rr))); } limbs.push({ pts, r0: 0.034, r1: 0.012, deep: 1 }); }
    for (let i = 0; i < K.vine; i++) { const t = 0.02 + topY * 0.95 * Math.pow(r(), 1.35), a = 6.28 * r() + 1.1 * Math.sin(t * 9 + K.seed), c = pick(T, t), rr = K.r * (1.10 - 0.62 * t) + 0.02, o = V(Math.cos(a), 0, Math.sin(a)), s = V(-o.z, 0, o.x), d = V(0, r() < 0.7 ? -1 : 0.8, 0).addScaledVector(o, 0.42).addScaledVector(s, (r() - 0.5) * 1.3).normalize(), l = 0.34 + 0.34 * r(); creep.push({ flat: true, p: c.addScaledVector(o, rr), d, w: s, l, k: Math.floor(r() * N), ao: 0.42 + 0.3 * r(), n: o.clone().multiplyScalar(0.8).add(V(0, 0.6, 0)).normalize(), tone: r() }); }
  }
  if (K.side) for (let v = 0; v < 3; v++) { const b = limbs.filter(l => l.deep === 1)[Math.floor(r() * 4) + 2], a = pick(b.pts, 0.35 + 0.4 * r()), z = pick(b.pts, 0.05), low = 1.2 + 2.6 * r(), pts: THREE.Vector3[] = [], loop = v === 0; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(loop ? a.clone().lerp(z, t).add(V(0, -low * 4 * t * (1 - t) * 0.6, 0)) : a.clone().add(V(0.12 * Math.sin(t * 5 + v), -low * t, 0.12 * Math.cos(t * 4)))); } limbs.push({ pts, r0: 0.017, r1: 0.011, deep: 1 }); }
  // the crown's middle and size, for its light and shade
  const box = new THREE.Box3().setFromPoints(tips.map(t => t.p)), mid = box.getCenter(V()), size = box.getSize(V()).multiplyScalar(0.5).addScalar(0.6), cards: Card[] = [];
  mid.y = box.min.y + (box.max.y - box.min.y) * 0.34;
  for (const t of tips) for (let j = 0, m = kind === 2 ? 4 : 5; j < m; j++) {
    const a = j * 2.4 + r() * 1.2, out = V(Math.cos(a), 0, Math.sin(a)), d = t.d.clone().multiplyScalar(0.55).add(out.multiplyScalar(0.9)); d.y = d.y * 0.6 + (r() - 0.36) * 0.95; d.normalize();
    const face = V((r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9).normalize(), w = V().crossVectors(d, face).normalize(), p = t.p.clone().addScaledVector(d, -0.18).add(V((r() - 0.5) * 0.5, (r() - 0.5) * 0.45, (r() - 0.5) * 0.5));
    const e = p.clone().addScaledVector(d, 0.5), q = V((e.x - mid.x) / size.x, (e.y - mid.y) / size.y, (e.z - mid.z) / size.z), far = Math.min(1.15, q.length()), up = THREE.MathUtils.clamp((e.y - box.min.y) / (box.max.y - box.min.y), 0, 1);
    cards.push({ p, d, w, l: K.leaf * t.s * (0.92 + 0.5 * r()), k: Math.floor(r() * N), ao: (0.30 + 0.70 * THREE.MathUtils.smoothstep(far, 0.25, 1.0)) * (0.50 + 0.62 * up), n: q.multiplyScalar(0.85).add(V((r() - 0.5) * 0.45, 0.55, (r() - 0.5) * 0.45)).normalize(), tone: r() });
  }
  cards.push(...creep);
  const out = { limbs, cards, mid, R: Math.max(size.x, size.z) }; grown.set(kind, out); return out;
}

/** lv 2: up close; 1: from some way off; 0: far. One geometry, wood and leaves together. */
function make(kind: number, lv: 0 | 1 | 2): THREE.BufferGeometry {
  const t = grow(kind), K = KINDS[kind], P: number[] = [], Nn: number[] = [], C: number[] = [], U: number[] = [], A4: number[] = [], w0 = 0.003;
  // `aLod`: where each leaf spray (or the wood's core) springs from, and which makes have it (2: only this near one; 3: the middle one too; 4: all). The shader
  // lets those the next make lacks shrink away, and the rest widen, before the makes change over: nothing jumps
  const vert = (p: THREE.Vector3, n: THREE.Vector3, r: number, g: number, b: number, u: number, v: number, o: THREE.Vector3, rank: number) => { A4.push(o.x, o.y, o.z, rank); P.push(p.x, p.y, p.z); Nn.push(n.x, n.y, n.z); C.push(r, g, b); U.push(u, v); };
  const near = lv === 2, base = new THREE.Color(K.col), warm = base.clone().lerp(new THREE.Color(0x98a04a), 0.32), cool = base.clone().lerp(new THREE.Color(0x24502c), 0.3), c = new THREE.Color();
  for (const L of t.limbs) {
    if (lv === 0 && L.deep > 0 || lv === 1 && L.deep > 1) continue;
    const S = L.deep === 0 ? (near ? LIGHT ? 7 : 10 : lv ? 6 : 4) : L.deep === 1 ? (near ? 5 : 3) : 3, step = near ? 1 : L.deep === 0 ? (lv ? 1 : 2) : 2, ring: { p: THREE.Vector3; n: THREE.Vector3; o: THREE.Vector3 }[][] = [], pts = L.pts.filter((_, i) => i % step === 0 || i === L.pts.length - 1), M = pts.length;
    pts.forEach((p, i) => { const d = pts[Math.min(M - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), a = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), u = V().crossVectors(d, a).normalize(), v = V().crossVectors(d, u), f = i / (M - 1), foot = L.deep === 0 && L.pts[0].y < 0.5 ? 0.75 * Math.exp(-Math.max(0, p.y) * 1.5) : 0; ring.push(Array.from({ length: S + 1 }, (_, s) => { const g = s / S * 6.2832, n = u.clone().multiplyScalar(Math.cos(g)).addScaledVector(v, Math.sin(g)), rr = (L.r0 + (L.r1 - L.r0) * f) * (1 + foot * (1 + 0.5 * Math.cos(g * 4 + kind))); return { p: p.clone().addScaledVector(n, rr), n, o: p }; })); });
    for (let i = 1; i < M; i++) for (let s = 0; s < S; s++) { const A = ring[i - 1][s], B = ring[i - 1][s + 1], D = ring[i][s], E = ring[i][s + 1]; for (const q of [A, D, B, B, D, E]) vert(q.p, q.n, 0.092, 0.086, 0.074, w0, w0, q.o, 4 - L.deep); }
  }
  const E1 = LIGHT ? 6 : 3, E0 = LIGHT ? 12 : 9, every = lv === 2 ? (LIGHT ? 2 : 1) : lv ? E1 : E0, wide = LIGHT ? 1.3 : 1;
  t.cards.forEach((q, i) => {
    if (i % every) return; const rank = i % E0 ? i % E1 ? 2 : 3 : 4, l = q.l * wide, hw = l * 0.27, k = (q.k + 0.02) / N, k1 = (q.k + 0.98) / N; c.copy(q.flat ? cool : q.tone < 0.25 ? warm : q.tone > 0.75 ? cool : base).multiplyScalar(q.ao * (0.85 + 0.3 * q.tone));
    const at = (s: number, e: number) => q.p.clone().addScaledVector(q.d, l * e).addScaledVector(q.w, s * hw).add(V(0, -l * 0.16 * e * e, 0)), put = (s: number, e: number) => vert(at(s, e), q.n, c.r, c.g, c.b, s < 0 ? k : k1, 0.03 + 0.96 * e, q.p, rank);
    for (const [a, b] of near ? [[0, 0.5], [0.5, 1]] : [[0, 1]]) { put(-1, a); put(1, a); put(1, b); put(-1, a); put(1, b); put(-1, b); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aLod', new THREE.Float32BufferAttribute(A4, 4));
  const g2 = mergeVertices(g, 1e-5); g2.userData.forest = true; g2.computeBoundingSphere(); return g2;   // (each corner once: a third fewer for the graphics card, nothing to see)
}

/** A tree of the forest in all its makes, as world/trees.ts places them (`hi`: close by; `wild`, `mid`: far). */
export function forestTree(kind: number): THREE.BufferGeometry { const lo = make(kind, 1); lo.userData.hi = make(kind, 2); lo.userData.far = lo.userData.wild = lo.userData.mid = make(kind, 0); lo.userData.kind = kind; return lo; }
export const crownOf = (kind: number) => grow(kind).R;

/** Its own picture, for the hills beyond: the same twigs, drawn from the back to the front, seen from a little above. */
export function forestPicture(kind: number): { map: THREE.DataTexture; hw: number; hh: number; y: number } {
  const t = grow(kind), S = 256, EL = 0.35, ce = Math.cos(EL), se = Math.sin(EL), im = twigPicture().img, K = KINDS[kind], sun = V(0.45, 0.8, 0.4).normalize();
  let x0 = 1e9, x1 = -1e9, v0 = 1e9, v1 = -1e9; const to = (p: THREE.Vector3): [number, number, number] => [p.x, p.y * ce - p.z * se, p.z * ce + p.y * se], grow1 = (p: THREE.Vector3, r: number) => { const [a, b] = to(p); x0 = Math.min(x0, a - r); x1 = Math.max(x1, a + r); v0 = Math.min(v0, b - r); v1 = Math.max(v1, b + r); };
  for (const q of t.cards) grow1(q.p.clone().addScaledVector(q.d, q.l * 0.5), q.l * 0.5); grow1(V(0, 0, 0), 0.2);
  const hw = (x1 - x0) / 2, hh = (v1 - v0) / 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!, X = (a: number) => 2 + (a - x0) / (2 * hw) * (S - 4), Y = (b: number) => S - 2 - (b - v0) / (2 * hh) * (S - 4), sx = (S - 4) / (2 * hw), sy = (S - 4) / (2 * hh);
  x.lineCap = 'round'; for (const L of t.limbs) if (L.deep < 2) for (let i = 1; i < L.pts.length; i++) { const a = to(L.pts[i - 1]), b = to(L.pts[i]); x.strokeStyle = '#3a352d'; x.lineWidth = Math.max(0.8, (L.r0 + (L.r1 - L.r0) * i / L.pts.length) * 2 * sx); x.beginPath(); x.moveTo(X(a[0]), Y(a[1])); x.lineTo(X(b[0]), Y(b[1])); x.stroke(); }
  const base = new THREE.Color(K.col), Q = 12, toned = new Map<string, HTMLCanvasElement>(), tint = new THREE.Color();
  const twig = (k: number, l: number) => { const id = k + ':' + l; let o = toned.get(id); if (o) return o; o = document.createElement('canvas'); o.width = 64; o.height = 128; const y = o.getContext('2d')!; y.drawImage(im[k], 0, 0, 64, 128); tint.copy(base).multiplyScalar(l / Q * 1.15); y.globalCompositeOperation = 'multiply'; y.fillStyle = '#' + tint.getHexString(); y.fillRect(0, 0, 64, 128); y.globalCompositeOperation = 'destination-in'; y.drawImage(im[k], 0, 0, 64, 128); toned.set(id, o); return o; };
  for (const q of [...t.cards].sort((a, b) => to(a.p)[2] - to(b.p)[2])) {
    const e = to(q.p.clone().addScaledVector(q.d, q.l)), a = to(q.p), w = to(q.w.clone().multiplyScalar(q.l * 0.27)), li = (0.42 + 0.20 * q.n.y + 0.42 * Math.max(0, q.n.dot(sun))) * q.ao * (0.85 + 0.3 * q.tone);
    let ux = w[0] * 2 * sx, uy = -w[1] * 2 * sy; const vx = (a[0] - e[0]) * sx, vy = -(a[1] - e[1]) * sy; if (Math.hypot(ux, uy) < 5) { const f = Math.hypot(vx, vy) || 1; ux = -vy / f * 5; uy = vx / f * 5; }   // (seen edge on, still a sliver of leaves)
    x.setTransform(ux / 64, uy / 64, vx / 128, vy / 128, X(e[0]) - ux / 2, Y(e[1]) - uy / 2); x.drawImage(twig(q.k, Math.max(1, Math.min(Q, Math.round(li * Q)))), 0, 0);
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  const a = x.getImageData(0, 0, S, S).data, px = new Uint8Array(S * S * 4); let m = [0, 0, 0, 0]; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) m = [m[0] + a[i], m[1] + a[i + 1], m[2] + a[i + 2], m[3] + 1];
  for (let y = 0; y < S; y++) for (let k = 0; k < S; k++) { const i = (y * S + k) * 4, o = ((S - 1 - y) * S + k) * 4, on = a[i + 3] > 8; for (let q = 0; q < 3; q++) px[o + q] = on ? a[i + q] : m[q] / m[3]; px[o + 3] = a[i + 3]; }
  const map = new THREE.DataTexture(px, S, S); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  return { map, hw, hh, y: (v0 + v1) / 2 / ce };
}

/** A low bush of the forest floor: twigs of small leaves arching out from one root (`lv` 1: few and wide, for some way off). */
export function floorPlant(lv: 0 | 1, seed: number, tall = 1): THREE.BufferGeometry {
  const r = rnds(seed * 137 + 11), P: number[] = [], Nn: number[] = [], C: number[] = [], U: number[] = [], c = new THREE.Color(), n = lv ? 13 : 26;
  for (let i = 0; i < 5; i++) r();
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.7, k = (i + 0.5) / n, up = 1.25 - 0.95 * k, d = V(Math.cos(a), up, Math.sin(a)).normalize(), p = V(Math.cos(a) * 0.35 * k * r(), 0.04 + 0.55 * tall * r() * (1 - 0.5 * k), Math.sin(a) * 0.35 * k * r()), l = (0.55 + 0.45 * r()) * (lv ? 1.35 : 1), hw = l * (lv ? 0.32 : 0.26), w = V().crossVectors(d, V((r() - 0.5) * 0.6, 1, (r() - 0.5) * 0.6)).normalize(), m = Math.floor(r() * N), nn = V(d.x * 0.5, 1, d.z * 0.5).normalize();
    const put = (s: number, e: number) => { const q = p.clone().addScaledVector(d, l * e).addScaledVector(w, s * hw); q.y -= l * 0.42 * e * e; P.push(q.x, q.y, q.z); Nn.push(nn.x, nn.y, nn.z); const v = (0.42 + 0.58 * Math.min(1, q.y / 0.55)) * (0.85 + 0.3 * k); C.push(c.r * v, c.g * v, c.b * v); U.push((m + (s < 0 ? 0.02 : 0.98)) / N, 0.03 + 0.96 * e); };
    c.set([0x4c763c, 0x5a8442, 0x416836, 0x6f9450][i % 4]); for (const [e, f] of lv || i % 3 ? [[0, 1]] : [[0, 0.5], [0.5, 1]]) { put(-1, e); put(1, e); put(1, f); put(-1, e); put(1, f); put(-1, f); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); const g2 = mergeVertices(g, 1e-5); g2.computeBoundingSphere(); return g2;
}

/** The slim weeping ashoka by the path: a thin straight stem, its twigs all hanging down close round it. */
export function weepingTree(seed: number): THREE.BufferGeometry {
  const r = rnds(seed * 331 + 7), P: number[] = [], Nn: number[] = [], C: number[] = [], U: number[] = [], c = new THREE.Color(), n = LIGHT ? 46 : 84, H = 5.4;
  const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number, u: number, v: number) => { P.push(x, y, z); Nn.push(nx, ny, nz); C.push(c.r * k, c.g * k, c.b * k); U.push(u, v); };
  c.set(0x8a7f6c); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, b = (i + 1) / 6 * 6.2832, q = [[a, 0.045, -0.3], [a, 0.015, H], [b, 0.045, -0.3], [b, 0.045, -0.3], [a, 0.015, H], [b, 0.015, H]]; for (const [g, e, y] of q) vert(Math.cos(g) * e, y, Math.sin(g) * e, Math.cos(g), 0, Math.sin(g), 1, 0.003, 0.003); }
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n, y = 1.3 + (H - 1.2) * t, a = i * 2.39996 + r(), wide = 0.10 + 0.30 * Math.min(1, (1 - t) * 1.8 + 0.1), ox = Math.cos(a), oz = Math.sin(a), l = 0.8 + 0.5 * r(), hw = l * 0.20, m = Math.floor(r() * N), tw = a + 1.57 + (r() - 0.5) * 1.4, sx = Math.cos(tw) * hw, sz = Math.sin(tw) * hw, k = 0.65 + 0.5 * r();
    c.set([0x5f8a48, 0x6c9552, 0x527b40][i % 3]); const put = (s: number, e: number) => vert(ox * wide * (0.35 + 0.65 * e) + sx * s, y - l * e, oz * wide * (0.35 + 0.65 * e) + sz * s, ox * 0.8, 0.6, oz * 0.8, k, (m + (s < 0 ? 0.02 : 0.98)) / N, 0.03 + 0.96 * e);
    put(-1, 0); put(1, 0); put(1, 1); put(-1, 0); put(1, 1); put(-1, 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeBoundingSphere(); return g;
}

let mat: THREE.MeshLambertMaterial | null = null;
export function forestMaterial(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: twigPicture().tex, alphaTest: 0.42, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, woodShade, { uEye: farTrees.eye, uNear: farTrees.near, uBand: farTrees.band, uClear: farTrees.clear, uFold: farTrees.fold });
    sh.vertexShader = 'uniform vec2 uEye; uniform float uNear, uBand, uClear, uFold; attribute vec4 aLod; varying vec3 vHp; varying vec3 vFw; varying float vWood;\n' + sh.vertexShader.replace('#include <project_vertex>', `
    vHp = position; vWood = uv.x < 0.004 && uv.y < 0.004 ? 1.0 : 0.0;
    vec4 fadeAt = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float vFade = 1.0 - smoothstep(uNear - uBand * 0.5, uNear, distance(fadeAt.xz, uEye)), fadeS = sqrt(max(vFade, 0.0));
    if (uFold > 0.0) { vec3 cv = (viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 6.0, 0.0, 1.0)).xyz; float inWay = uFold * smoothstep(-uClear + 4.0, -uClear + 13.0, cv.z); fadeS *= 1.0 - inWay * (1.0 - smoothstep(5.0, 11.0, length(vec3(cv.xy, max(cv.z, 0.0))))); if (aLod.w > 1.5) fadeS *= 1.0 - uFold * smoothstep(0.0, 1.0, (uClear - 14.0) / 20.0) * (1.0 - smoothstep(0.58, 0.72, length(cv) / min(uClear, 58.0))); }   // the trees between you and the camera step aside
    if (aLod.w > 1.5) {   // (cull.ts changes the makes at 42 and 110 m: all is done a few metres before)
      float ld = distance(cameraPosition.xz, fadeAt.xz), la = smoothstep(24.0, 38.0, ld), lb = smoothstep(74.0, 104.0, ld);
      float lk = vWood > 0.5 ? (aLod.w < 2.5 ? 1.0 - la : aLod.w < 3.5 ? 1.0 - lb : 1.0) : aLod.w < 2.5 ? 1.0 - la : mix(1.0, ${LIGHT ? '1.5' : '1.6'}, la) * (aLod.w < 3.5 ? 1.0 - lb : mix(1.0, ${LIGHT ? '1.38' : '1.6'}, lb));
      transformed = aLod.xyz + (transformed - aLod.xyz) * lk; }
    transformed *= fadeS; vFw = vec3((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz, transformed.y);
#include <project_vertex>
    if (vFade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    sh.fragmentShader = `varying vec3 vHp; varying vec3 vFw; varying float vWood;
float bh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + vec2(1, 1)), f.x), f.y); }
float bn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(bn(p.xy + i.z * vec2(37.0, 17.0)), bn(p.xy + (i.z + 1.0) * vec2(37.0, 17.0)), f.z); }
` + SHADE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `
    if (vWood > 0.5) {   // bark: long rough plates, grey lichen in patches, moss at the foot
      vec3 b = vHp.xzy; float nr = 1.0 - smoothstep(0.02, 0.12, length(fwidth(vHp)));
      diffuseColor.rgb = vec3(0.350, 0.385, 0.400) * (0.75 + 0.5 * vColor.g / max(vColor.g + 0.05, 0.001));
      float rough = smoothstep(0.22, 0.78, bn3(b * vec3(13.0, 13.0, 2.4)) * 0.62 + bn3(b * vec3(34.0, 34.0, 9.0)) * 0.38), lichen = smoothstep(0.58, 0.74, bn3(b * vec3(3.1, 3.1, 1.6) + 7.0));
      diffuseColor.rgb *= mix(1.0, 0.22 + 1.25 * rough, 0.35 + 0.65 * nr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.43, 0.37) * (0.7 + 0.6 * rough), lichen * 0.55);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.085, 0.025), (1.0 - smoothstep(0.3, 2.6, vFw.z + bn3(b * 3.0) * 1.6)) * 0.55);
    } else {
      vec4 tw = texture2D(map, vMapUv); vec2 du = dFdx(vMapUv) * vec2(${(TW * N).toFixed(1)}, ${TH.toFixed(1)}), dv = dFdy(vMapUv) * vec2(${(TW * N).toFixed(1)}, ${TH.toFixed(1)});
      float lod = max(0.0, 0.5 * log2(max(dot(du, du), dot(dv, dv)))); tw.a *= 1.0 + 0.24 * lod;   // (the small copies thin out: a crown far off stays as full)
      diffuseColor *= vec4(tw.rgb * 1.35, min(tw.a, 1.0)); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15))), diffuseColor.rgb, 0.52);
    }`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n    if (vWood < 0.5) normal = normalize(vNormal);   // (a leaf is lit as part of the crown, whichever side is seen)')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { vec3 look = -normalize(vViewPosition), upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float wc = woodCover(vFw.xy);
      if (vWood > 0.5) reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.74, 0.72, 0.60), wc * (1.0 - smoothstep(7.0, 15.0, vFw.z)));
      else {   // light coming through the leaves: against the sky, and against the sun
        reflectedLight.indirectDiffuse *= mix(1.0, 0.62, wc * (1.0 - smoothstep(3.0, 13.0, vFw.z)));
        #if NUM_HEMI_LIGHTS > 0
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 1.12, 0.62) * hemisphereLights[0].skyColor * 0.20 * smoothstep(0.0, 0.8, dot(look, upV));
        reflectedLight.indirectDiffuse += hemisphereLights[0].skyColor * vec3(0.0185, 0.0175, 0.0095) * (0.35 + 0.65 * vColor.g / max(vColor.g + 0.06, 0.001)) * (1.0 - 0.5 * wc);   // the leaves' waxy shine, the sky's own grey
        #endif
        #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.3, 0.4) * directionalLights[0].color * 0.30 * pow(max(0.0, dot(look, directionalLights[0].direction)), 3.0);
        #endif
      } }`);
  };
  mat.customProgramCacheKey = () => 'forest-trees'; return mat;
}
