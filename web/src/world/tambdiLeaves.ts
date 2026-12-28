// The plants you look through at the Tambdi Surla waterfall, as in the user's photograph: a dark bough hanging in from the
// left, creepers let down on the right, the tops of saplings below, and ferns on the ground. Every leaf is a leaf here,
// folded along its rib, for they are three metres from your eyes. One mesh, one draw.
import * as THREE from 'three';
import { waterTime } from './terrain';
import { farTrees } from './trees';
import { LIGHT } from './look';
import { nightGlow } from './nightGlow';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
function rnds(seed: number) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; }; }

/** A leaf's edge from stalk to drawn-out tip: how far along, how wide. */
const LEAF_EDGE = [[0, 0], [0.10, 0.52], [0.26, 0.92], [0.45, 1.0], [0.64, 0.82], [0.80, 0.48], [0.92, 0.17], [1.08, 0]], LEAF_FEW = [[0, 0], [0.20, 0.84], [0.52, 0.95], [0.84, 0.36], [1.08, 0]];

class Green {
  P: number[] = []; N: number[] = []; C: number[] = []; W: number[] = []; root = V(); r: () => number; private c = new THREE.Color();
  constructor(seed: number) { this.r = rnds(seed); for (let i = 0; i < 6; i++) this.r(); }
  private v(p: V3, n: V3, k: number, loose: number) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.C.push(this.c.r * k, this.c.g * k, this.c.b * k); this.W.push(this.root.x, this.root.y, this.root.z, loose); }
  /** A leaf from its stalk at `p`, pointing along `d`, `l` long: oval, drawn out to a tip, folded a little along the rib. */
  leaf(p: V3, d: V3, l: number, wide: number, col: number, loose: number) {
    const r = this.r, side = V().crossVectors(d, V((r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9)).normalize(), up = V().crossVectors(side, d).normalize(), hw = l * wide, k = 0.72 + 0.56 * r(); this.c.set(col);
    const at = (e: number, s: number, h: number) => p.clone().addScaledVector(d, l * e).addScaledVector(side, s * hw).addScaledVector(up, h * hw).add(V(0, -0.30 * l * e * e, 0));
    const nl = up.clone().addScaledVector(side, -0.3).normalize(), nr = up.clone().addScaledVector(side, 0.3).normalize(), E = LIGHT || l < 0.13 || wide < 0.2 ? LEAF_FEW : LEAF_EDGE, rib = E.map(([e, w]) => at(e, 0, -0.17 * Math.sqrt(w)));
    for (const [z, n, q] of [[1, nl, 1], [-1, nr, 0.84]] as const) { const rim = E.map(([e, w]) => at(e, z * w, 0.13 * w)); for (let i = 1; i < E.length; i++) { const T = z > 0 ? [rib[i - 1], rim[i - 1], rim[i], rib[i - 1], rim[i], rib[i]] : [rib[i - 1], rim[i], rim[i - 1], rib[i - 1], rib[i], rim[i]]; for (let j = i === 1 ? 3 : 0; j < (i === E.length - 1 ? 3 : 6); j++) this.v(T[j], n, k * q, loose); } }
  }
  /** A stem through these points. */
  stem(pts: V3[], r0: number, r1: number, col: number, loose: number, S = 5) {
    this.c.set(col); const ring = pts.map((p, i) => { const d = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), u = V().crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), w = V().crossVectors(d, u), q = r0 + (r1 - r0) * i / (pts.length - 1); return Array.from({ length: S + 1 }, (_, s) => { const a = s / S * 6.2832, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); return { p: p.clone().addScaledVector(n, q), n }; }); });
    for (let i = 1; i < pts.length; i++) for (let s = 0; s < S; s++) { const f = loose * i / pts.length; for (const q of [ring[i - 1][s], ring[i][s], ring[i - 1][s + 1], ring[i - 1][s + 1], ring[i][s], ring[i][s + 1]]) this.v(q.p, q.n, 0.8 + 0.3 * ((i * 7 + s * 3) % 5) / 5, f); }
  }
  /** A line that sets out along `d` and sinks under its own weight. */
  line(p: V3, d: V3, len: number, sink: number, n: number, wob = 0.25): V3[] { const r = this.r, q = p.clone(), e = d.clone().normalize(), out = [q.clone()]; for (let i = 0; i < n; i++) { e.y -= sink / n; e.x += (r() - 0.5) * wob; e.z += (r() - 0.5) * wob; e.normalize(); q.addScaledVector(e, len / n); out.push(q.clone()); } return out; }
  /** A twig with its leaves, one this side, one that, and one at the end. */
  twig(p: V3, d: V3, len: number, sink: number, leaves: number, size: number, wide: number, cols: number[], loose: number) {
    const r = this.r, pts = this.line(p, d, len, sink, 5); this.stem(pts, 0.007, 0.003, 0x3a3826, loose, 3);
    for (let i = 0; i < leaves; i++) { const t = 0.12 + 0.88 * (i + 0.4 * r()) / leaves, f = t * 5, j = Math.min(4, Math.floor(f)), at = pts[j].clone().lerp(pts[j + 1], f - j), al = pts[j + 1].clone().sub(pts[j]).normalize(), s = V().crossVectors(al, UP).normalize().multiplyScalar(i % 2 ? 1 : -1), e = i === leaves - 1 ? al : al.multiplyScalar(0.55).addScaledVector(s, 0.85).add(V(0, -0.42 + 0.62 * r(), (r() - 0.5) * 0.4)).normalize(); this.leaf(at, e, size * (0.7 + 0.5 * r()), wide, cols[Math.floor(r() * cols.length)], loose * (0.4 + 0.6 * t)); }
  }
}

const DARK = [0x2f3a17, 0x39451b, 0x283212, 0x465423], LEAF = [0x4a5f26, 0x586e2c, 0x3f5222, 0x677d34], BARK = 0x3b342a;

/** `on(forward, right)`: the ground there, metres from the place the photograph is seen from; `eye`: how high that is. The
 *  young trees stand on the slope below, so it is their tops you look through. */
export function framePlants(on: (f: number, r: number) => V3, eye: number): THREE.Mesh {
  const G = new Green(77), r = G.r, o = on(0, 0), F = on(1, 0).sub(o).setY(0).normalize(), R = on(0, 1).sub(o).setY(0).normalize(), way = (f: number, s: number, u: number) => V(0, u, 0).addScaledVector(F, f).addScaledVector(R, s), few = LIGHT ? 0.6 : 1;
  const pick = (pts: V3[], t: number) => { const f = Math.max(0, Math.min(1, t)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return pts[i].clone().lerp(pts[i + 1], f - i); };
  // a tree at the side, its low boughs reaching in over the view (their height, which way, how long: heights from the eye)
  const tree = (f: number, s: number, over: number, boughs: [number, number, number, number, number][], hang: number, size: number) => {
    const p = on(f, s), high = eye + over - p.y; G.root = p.clone(); const tr: V3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; tr.push(p.clone().add(way(0.25 * Math.sin(t * 4), 0.18 * Math.sin(t * 6 + s), high * t - 0.3 * (1 - t)))); } G.stem(tr, 0.12, 0.03, BARK, 0.05, 8);
    for (const [y, bf, bs, bu, len] of boughs) { const a = pick(tr, (eye + y - p.y) / high), b = G.line(a, way(bf, bs, bu), len, 0.8, 9, 0.2); G.stem(b, 0.032, 0.007, BARK, 0.3, 5);
      const n = Math.round(len * hang * few); for (let i = 0; i < n; i++) { const t = 0.22 + 0.78 * (i + r() * 0.6) / n, q = pick(b, t), d = pick(b, t + 0.1).sub(pick(b, t - 0.1)).normalize(), sd = V().crossVectors(d, UP).normalize().multiplyScalar(i % 2 ? 0.8 : -0.8); G.twig(q, d.multiplyScalar(0.6).add(sd).add(V(0, 0.15 - 0.7 * r(), 0)), 0.45 + 0.45 * r(), 1.3, 8, size, 0.27, DARK, 0.6); } }
  };
  tree(2.6, -2.7, 4.2, [[1.75, 0.55, 1, 0.10, 2.5], [2.3, 0.75, 0.9, 0.12, 2.9], [1.2, 0.8, 0.55, 0.10, 2.0], [2.8, 0.2, 1, 0.2, 2.6], [3.3, 0.9, 0.3, 0.4, 2.0], [0.6, 0.9, 0.2, 0.15, 1.6], [2.6, -0.5, -0.8, 0.4, 2.0]], 7, 0.17);
  tree(4.4, 3.4, 5.0, [[3.4, -0.1, -1, 0.15, 2.6], [2.9, 0.6, -0.7, 0.2, 2.2], [3.8, 0.8, 0.5, 0.3, 2.2], [2.0, -0.5, -0.7, 0.1, 1.7]], 5, 0.15);
  // creepers let down from the tree on the right
  for (const [f, s, y1, y0] of [[4.3, 1.36, 3.2, -1.1], [4.6, 1.66, 3.1, -0.4]]) { const g = on(f, s); G.root = g.clone(); const n = 14, pts: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(g.x, eye + y1 + (y0 - y1) * t, g.z).add(way(0.05 * Math.sin(t * 9), 0.07 * Math.sin(t * 6 + s * 5), 0))); } G.stem(pts, 0.010, 0.005, 0x2f2d20, 0.5, 4);
    for (let i = 0; i < 30 * few; i++) { const t = 0.1 + 0.9 * r(), a = r() * 6.28; G.leaf(pick(pts, t), way(Math.cos(a), Math.sin(a), -0.7).normalize(), 0.075 + 0.05 * r(), 0.36, DARK[Math.floor(r() * 4)], 0.5 * t); } }
  // saplings below, only their tops in the view: thick on the right, a few in the middle and at the left (`top`: from the eye)
  const sapling = (f: number, s: number, top: number, stems: number, crown: number, cols: number[]) => { const p = on(f, s), high = eye + top - p.y; G.root = p.clone(); for (let i = 0; i < Math.max(2, stems * few); i++) { const a = i * 2.4 + r(), out = (0.35 + 0.6 * r()) / high, h = high * (0.90 + 0.12 * r()), b = G.line(p.clone().add(V(Math.cos(a) * 0.1, -0.1, Math.sin(a) * 0.1)), V(Math.cos(a) * out, 1, Math.sin(a) * out), h, 0.05, 14, 0.07); G.stem(b, 0.020, 0.004, 0x3a3525, 0.4, 4);
    const m = LIGHT ? 9 : 13; for (let j = 0; j < m; j++) { const t = 1 - crown / high * Math.max(0, 1 - (j + (r() - 0.5) * 0.9) / (m - 1)) ** 1.1, aa = a + j * 2.4; G.twig(pick(b, t), V(Math.cos(aa), 0.05 + 1.1 * r(), Math.sin(aa)), 0.20 + 0.42 * r(), 0.7, 7, 0.135, 0.33, cols, 0.25 + 0.4 * t); } } };
  for (const [f, s, top, n, c] of [[3.6, 0.95, -0.55, 4, 2.0], [4.0, 1.55, 0.30, 4, 2.6], [3.0, 0.62, -1.00, 5, 1.4], [3.2, 1.30, -0.25, 5, 2.0], [4.6, 0.50, -1.30, 4, 1.2], [3.3, 1.05, -0.80, 5, 1.6], [2.9, 0.85, -1.00, 5, 1.3], [3.7, 0.60, -1.15, 5, 1.2], [4.2, 1.20, -0.30, 4, 2.0], [4.8, 1.95, 0.75, 5, 2.8],
    [2.8, 0.15, -1.45, 5, 0.8], [3.4, -0.25, -1.75, 4, 0.7], [3.1, -0.95, -1.35, 4, 1.0], [3.8, -1.55, -0.95, 4, 1.4], [3.0, -0.55, -1.65, 4, 0.6]]) sapling(f, s, top, n, c, s > 0.7 ? DARK : DARK.concat(LEAF.slice(0, 2)));
  // ferns on the ground about your feet: arching fronds, their leaflets shorter towards the tip
  for (const [f, s, l] of [[2.8, -1.15, 1.0], [3.6, -1.7, 1.1], [1.9, -0.95, 0.7], [3.4, 1.0, 0.9]]) { const p = on(f, s); G.root = p.clone(); for (let i = 0; i < 9 * few; i++) { const a = i * 2.4 + r() * 0.6, b = G.line(p.clone().add(V(0, 0.02, 0)), V(Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75), l * (0.8 + 0.35 * r()), 1.9, 9, 0.1); G.stem(b, 0.007, 0.002, 0x4b5a2c, 0.35, 3);
    for (let j = 1; j < 17; j++) { const t = 0.16 + 0.84 * j / 17, q = pick(b, t), d = pick(b, t + 0.06).sub(pick(b, t - 0.06)).normalize(), sd = V().crossVectors(d, UP).normalize(), sz = 0.24 * l * Math.sin(Math.PI * (0.15 + 0.80 * t)) * (0.9 + 0.2 * r()); for (const e of [1, -1]) G.leaf(q, sd.clone().multiplyScalar(e).addScaledVector(d, 0.45).normalize(), sz, 0.115, LEAF[(i + j) % 2], 0.35 * t); } } }

  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(G.N, v => Math.round(v * 127)), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(G.C, v => Math.min(255, Math.round(v * 510))), 3, true)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(G.W, 4)); g.computeBoundingSphere();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: waterTime, uClear: farTrees.clear, uFold: farTrees.fold, uNight: nightGlow.on }); sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader;
    sh.vertexShader = 'uniform float uTime, uClear, uFold; attribute vec4 aRoot;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vColor *= 0.5;   // (kept twice as bright, for finer steps in the dark greens)
      { float ph = dot(position.xz, vec2(1.7, 2.3)), sw = aRoot.w * (0.6 + 0.4 * sin(uTime * 0.37 + position.x * 0.2)); transformed += vec3(sin(uTime * 1.3 + ph) * 0.022, sin(uTime * 2.1 + ph * 1.7) * 0.013, cos(uTime * 1.1 + ph * 1.3) * 0.022) * sw; }   // (a breath of air off the water)
      if (uFold > 0.0) { vec3 cv = (viewMatrix * vec4(aRoot.xyz + vec3(0.0, 2.0, 0.0), 1.0)).xyz; float inWay = uFold * smoothstep(-uClear + 0.5, -uClear + 3.0, cv.z) * (1.0 - smoothstep(3.0, 6.0, length(cv.xy))); transformed = mix(transformed, aRoot.xyz, inWay); }   // (never between the camera and you)`);
    // waxy leaves: a dull shine of the sky on those that face it, and the light that comes through a leaf held against it
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      #if NUM_HEMI_LIGHTS > 0
      { vec3 V1 = normalize(vViewPosition), upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float f = 1.0 - abs(dot(V1, normal)); outgoingLight += hemisphereLights[0].skyColor * vec3(1.0, 1.0, 0.92) * (0.004 + 0.030 * f * f) * smoothstep(0.1, 0.9, dot(reflect(-V1, normal), upV)) + diffuseColor.rgb * vec3(1.0, 1.1, 0.4) * hemisphereLights[0].skyColor * 0.16; { float ol = dot(outgoingLight, vec3(0.333)), dl = max(0.004, dot(diffuseColor.rgb, vec3(0.333))); outgoingLight = mix(outgoingLight, diffuseColor.rgb / dl * ol, 0.6 - 0.4 * uNight) * mix(0.60, 0.40, uNight); } /* dark against the white water */ }
      #endif
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'tambdi-frame7';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'leaves before the view'; mesh.receiveShadow = true; return mesh;
}
