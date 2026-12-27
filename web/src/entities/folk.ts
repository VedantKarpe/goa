// Grown-ups made the way the player is: a real body's proportions, his kind of head (teen-head.ts) with other hair, arms that
// bend, and the clothes people wear here: a shirt over trousers, a kurta, a sari with its pleats and border, a frock. For the
// places drawn close to life (Tambdi Surla first), in place of the toy figures; the parts carry the crowd's marks (aPart: 0 its
// own colour, 1 the top, 2 the bottom, 3 skin), so everyone still wears their own. Invented people. Facing +x, feet at y = 0,
// 2 m tall like the toy figures, so that whoever sizes those sizes these.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SKIN, HEAD, baked, hand, cloth } from './teen';
import { Loft, ball, hull, level, pipe, rod, sheet, tower, type V3 } from './scooters/kit';
import type { Cast } from './cast';
import { WOMAN } from './teen-woman';

const HIP = 0.905, UP = 0.275, FORE = 0.25, SY = 1.375, D = Math.PI / 180;
/** Made 1.70 m tall, handed out 2 m tall. */
const K = 2 / 1.7;
/** Where the legs hang, for whoever swings them. */
export const LEG_Y = HIP * K, LEG_Z = 0.084 * K;
export interface Look { wear: 'shirt' | 'kurta' | 'sari' | 'frock' | 'robe'; hair: Cast['hair']; prop?: Cast['prop']; old?: boolean; seed: number }
/** A dye of the everyday kind: the toy figures' paints, washed and worn. */
export function worn(c: THREE.Color): THREE.Color { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, k = 0.82 - 0.25 * l; return c.setRGB((l + (c.r - l) * 0.62) * k, (l + (c.g - l) * 0.62) * k, (l + (c.b - l) * 0.62) * k); }
export interface Colours { top: number; bottom: number; skin: number }
type Tint = number | ((x: number, y: number, z: number) => number);
const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The same shape with fewer corners: those within a small box become one (`cell`: how big it is there). */
function thin(g: THREE.BufferGeometry, cell: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const p = g.attributes.position, c = g.attributes.color, ix = g.index!.array, at = new Map<string, number>(), to: number[] = [], P: number[] = [], C: number[] = [], n: number[] = [], I: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = cell(x, y, z), k = `${s}|${Math.round(x / s)}|${Math.round(y / s)}|${Math.round(z / s)}`; let j = at.get(k);
    if (j === undefined) { at.set(k, j = n.length); n.push(0); P.push(0, 0, 0); C.push(0, 0, 0); }
    n[j]++; to.push(j); P[j * 3] += x; P[j * 3 + 1] += y; P[j * 3 + 2] += z; C[j * 3] += c.getX(i); C[j * 3 + 1] += c.getY(i); C[j * 3 + 2] += c.getZ(i);
  }
  for (let j = 0; j < n.length; j++) for (let a = 0; a < 3; a++) { P[j * 3 + a] /= n[j]; C[j * 3 + a] /= n[j]; }
  for (let i = 0; i < ix.length; i += 3) { const a = to[ix[i]], b = to[ix[i + 1]], d = to[ix[i + 2]]; if (a !== b && b !== d && a !== d) I.push(a, b, d); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); q.setIndex(I); q.computeVertexNormals(); return q;
}
/** The part of the head that hair (or a cap) covers, lifted off it by `up`: above the line `lo` (degrees up, by degrees round from the front). */
function scalp(head: THREE.BufferGeometry, lo: (az: number) => number, up: number): THREE.BufferGeometry {
  const p = head.attributes.position, ix = head.index!.array, P = new Float32Array(p.count * 3), over = new Float32Array(p.count), low = new Float32Array(p.count), I: number[] = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) + 0.006, y = p.getY(i) - 0.012, z = p.getZ(i); const r = Math.hypot(x, y, z) || 1, az = Math.abs(Math.atan2(z, x)) / D, e = lo(az), o = over[i] = Math.atan2(y, Math.hypot(x, z)) / D - e; if (o < 0) { low[i] = az < 80 && o > -9 ? 1 : 0; if (low[i]) { const h = Math.hypot(x, z), c = Math.cos(e * D) * r / h; x *= c; z *= c; y = Math.sin(e * D) * r; } }   // (a point just under the line goes onto it: a clean hairline)
    const k = 1 + up * (0.12 + 0.88 * smooth(0, 14, o)) / r;
    P[i * 3] = x * k - 0.006; P[i * 3 + 1] = y * k + 0.012; P[i * 3 + 2] = z * k;
  }
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2], up = +(over[a] > 0) + +(over[b] > 0) + +(over[c] > 0); if (up && up + low[a] + low[b] + low[c] === 3) I.push(a, b, c); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('color', head.attributes.color.clone()); q.setIndex(I); return q;
}

/** A grown woman's head: the boy's, every point moved to where hers is, in her own colours (tools/teen_head/bake.py). */
function herHead(): THREE.BufferGeometry {
  const g = baked('bare'), p = g.attributes.position, c = g.attributes.color, n = p.count, u8 = Uint8Array.from(atob(WOMAN), q => q.charCodeAt(0)), d = new Int8Array(u8.buffer, 0, n * 3), k = new THREE.Color();
  for (let i = 0; i < n; i++) { p.setXYZ(i, p.getX(i) + d[i] / 8000, p.getY(i) + d[n + i] / 8000, p.getZ(i) + d[2 * n + i] / 8000); k.setRGB(u8[3 * n + i] / 255, u8[4 * n + i] / 255, u8[5 * n + i] / 255, THREE.SRGBColorSpace); c.setXYZ(i, k.r, k.g, k.b); }
  return g;
}

/** Someone: the body in one piece, and one leg hanging from its hip (none under a sari). `fine`: how finely they are cut. */
export function folk(l: Look, fine = 0.5): { body: THREE.BufferGeometry; leg: THREE.BufferGeometry | null } {
  const was = level(fine); let parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, part: number, tint: Tint | 'own' = 1, hex = 0xffffff) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, own = tint === 'own' ? g.attributes.color : null, col = new Float32Array(n * 3), c = new THREE.Color(hex), sk = new THREE.Color(SKIN);
    for (let i = 0; i < n; i++) { const t = typeof tint === 'number' ? tint : typeof tint === 'function' ? tint(p.getX(i), p.getY(i), p.getZ(i)) : 1; if (own) { col[i * 3] = own.getX(i) / sk.r; col[i * 3 + 1] = own.getY(i) / sk.g; col[i * 3 + 2] = own.getZ(i) / sk.b; } else { col[i * 3] = c.r * t; col[i * 3 + 1] = c.g * t; col[i * 3 + 2] = c.b * t; } }
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1)); parts.push(g);
  };
  const own = (geo: THREE.BufferGeometry, hex: number, tint: Tint = 1) => add(geo, 0, tint, hex);
  const sari = l.wear === 'sari', woman = sari || l.wear === 'frock', legs = !sari && l.wear !== 'robe', b = l.old && !woman ? 0.022 : 0;
  // cloth: darker in its folds
  const fold = (x: number, y: number, z: number) => 0.86 + 0.16 * Math.sin(Math.atan2(z, x) * 5 + y * 23) * Math.sin(y * 9 + z * 7);

  // the body
  if (!woman) {
    const hem = l.wear === 'kurta' ? 0.5 : l.wear === 'robe' ? 0.05 : 0.79, rows = [[0.94, -0.132, 0.116 + b, -0.005, 0.168, 2.3], [1.03, -0.119, 0.112 + b, -0.005, 0.162, 2.4], [1.14, -0.114, 0.111 + b * 0.8, -0.004, 0.168, 2.4], [1.25, -0.12, 0.117, -0.004, 0.182, 2.4], [1.325, -0.114, 0.105, -0.004, 0.19, 2.3], [1.365, -0.1, 0.085, -0.006, 0.182, 2.1], [1.395, -0.086, 0.067, -0.009, 0.17, 2], [1.42, -0.077, 0.053, -0.012, 0.126, 2], [1.45, -0.068, 0.043, -0.013, 0.067, 2]];
    const low = l.wear === 'shirt' ? [[0.79, -0.146, 0.13 + b, -0.006, 0.18, 2.4], [0.87, -0.14, 0.123 + b, -0.006, 0.175, 2.4]] : [[hem, -0.175, 0.165, -0.004, 0.215, 2.2], [(hem + 0.9) / 2, -0.158, 0.145 + b * 0.5, -0.005, 0.195, 2.3], [0.85, -0.142, 0.124 + b, -0.006, 0.176, 2.4]];
    add(cloth(tower([...low, ...rows]), hem, 1.2).mesh(44, 30, false), 1, (x, y, z) => fold(x, y, z) * (x > 0 && Math.abs(z) < 0.014 ? 0.86 : 1));
    for (const s of [1, -1]) { add(new THREE.SphereGeometry(1, 12, 8).scale(0.047, 0.043, 0.06).rotateX(s * 0.5).translate(-0.008, 1.3625, s * 0.152), 1, 0.95); add(pipe([[-0.075, 1.462, s * 0.01], [-0.03, 1.462, s * 0.064], [0.03, 1.44, s * 0.052], [0.052, 1.412, s * 0.018]], 0.0085, 5, 12), 1, 1.05); }
    if (fine > 0.2) for (let i = 0; i < 5; i++) own(ball([0.003, 0.005, 0.005], [0.112 + b - Math.max(0, i - 2) * 0.004 + (i === 2 ? 0.003 : 0), 1.0 + i * 0.075, 0], 6, 4), 0xe6e0d0);
    if (legs) add(tower([[HIP - 0.085, -0.108, 0.082, -0.01, 0.13], [HIP - 0.03, -0.126, 0.1, -0.008, 0.16, 2.4], [HIP + 0.05, -0.12, 0.1, -0.005, 0.156, 2.4]]).mesh(24, 5), 2, 0.9);
  } else {
    add(tower([[1.0, -0.104, 0.092, -0.004, 0.14, 2.3], [1.1, -0.1, 0.095, -0.004, 0.136, 2.3], [1.2, -0.106, 0.118, 0, 0.148, 2.2], [1.265, -0.108, 0.128, 0, 0.155, 2.2], [1.33, -0.104, 0.108, -0.003, 0.162, 2.2], [1.37, -0.09, 0.078, -0.008, 0.156, 2], [1.405, -0.080, 0.055, -0.012, 0.110, 2], [1.428, -0.074, 0.047, -0.013, 0.080, 2], [1.446, -0.069, 0.043, -0.013, 0.069, 2]]).mesh(32, 20, false), 1, (x, y) => (sari ? 0.74 : 0.95) * (0.94 + 0.06 * Math.sin(y * 40 + x * 20)));
    if (fine > 0.2) add(pipe([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k / 8 * Math.PI * 2; return [-0.013 + Math.cos(a) * 0.0565, 1.445 - Math.cos(a) * 0.006, Math.sin(a) * 0.069] as V3; }), 0.0055, 5, 24, true), 1, sari ? 0.66 : 0.85);   // the neckline
    for (const s of l.prop === 'basket' ? [-1] : [1, -1]) add(new THREE.SphereGeometry(1, 12, 8).scale(0.042, 0.04, 0.05).rotateX(s * 0.5).translate(-0.008, 1.345, s * 0.134), 1, sari ? 0.74 : 0.95);
    if (sari) {   // pleats to the ground, deepest in front; the pallu across the chest, over the left shoulder and down the back; its gold border
      const skirt = new Loft((u, v) => { const a = u * Math.PI * 2, y = 0.022 + v * 0.985, q = 1 - v, front = Math.max(0, -Math.cos(a)) ** 2, r = 1 + (0.012 + 0.075 * q * front + 0.03 * q) * Math.cos(a * 15 + 1.5 * q); const rx = 0.118 + 0.02 * Math.sin(v * 3.1) + 0.066 * q * q, rz = 0.146 + 0.038 * Math.sin(Math.min(1, v * 1.15) * 3.1) * v + 0.066 * q; return [-0.004 - Math.cos(a) * rx * r, y, -Math.sin(a) * rz * r]; }, true);
      const deep = (x: number, y: number, z: number) => { const a = Math.atan2(z / 0.2, -x / 0.18), q = 1 - y; return 0.88 + 0.16 * Math.cos(a * 15 - 1.5 * q); };
      add(skirt.mesh(120, fine < 0.2 ? 5 : 14, false), 2, deep); own(skirt.strip(0, 1, 120, 2, 0, 0.055).scale(1.012, 1, 1.012), 0xc39a45, (x, y, z) => deep(x, y, z));
      const A: V3[] = [[0.1, 1.13, 0.15], [0.14, 1.28, 0.06], [0.085, 1.4, -0.05], [-0.02, 1.442, -0.07], [-0.105, 1.37, -0.04], [-0.14, 1.1, 0.0], [-0.17, 0.62, 0.03]], B: V3[] = [[0.11, 0.96, 0.15], [0.135, 1.03, -0.04], [0.112, 1.21, -0.14], [-0.005, 1.385, -0.176], [-0.115, 1.23, -0.165], [-0.14, 1.03, -0.17], [-0.17, 0.62, -0.17]];
      const ca = new THREE.CatmullRomCurve3(A.map(p => new THREE.Vector3(...p))), cb = new THREE.CatmullRomCurve3(B.map(p => new THREE.Vector3(...p)));
      const drape = (u: number, v: number): V3 => { const p = ca.getPoint(v).lerp(cb.getPoint(v), u), e = Math.sqrt((p.x / (p.y > 1.2 ? 0.142 : 0.13)) ** 2 + (p.z / 0.172) ** 2), k = p.y < 1.36 ? Math.max(1, 1.02 / Math.max(0.2, e)) : 1, f = 1 + 0.045 * Math.sin(u * 28); return [p.x * k * f, p.y + (p.y > 1.36 ? 0.012 + 0.006 * Math.sin(u * 28) : 0), p.z * k * f]; };
      const lines = (i0: number, i1: number, n: number) => sheet((u, v) => drape(i0 + (i1 - i0) * u, v), n, Math.max(14, Math.round(34 * fine)));
      add(lines(0.07, 0.93, Math.max(8, Math.round(26 * fine))), 2, (_x, y, z) => 0.95 + 0.1 * Math.sin((y * 0.8 + z) * 60)); own(lines(0, 0.07, 1), 0xc39a45); own(lines(0.93, 1, 1), 0xc39a45);
    } else add(cloth(tower([[0.47, -0.2, 0.2, 0, 0.235, 2], [0.62, -0.178, 0.172, 0, 0.212, 2], [0.8, -0.15, 0.135, 0, 0.186, 2], [0.93, -0.124, 0.108, 0, 0.158, 2], [1.03, -0.106, 0.096, 0, 0.142, 2]]), 0.47, 1).mesh(40, 12, false), 2, (x, y, z) => 0.86 + 0.14 * Math.sin(Math.atan2(z, x) * 9));
  }

  // the arms, reaching for wherever the hands are
  const arm = (s: 1 | -1, to: V3, curl: number, out = 0.75) => {
    const up = to[1] > 1.6, S = new THREE.Vector3(-0.006, SY - (woman ? 0.018 : 0) + (up ? 0.012 : 0), s * 0.17 * (woman ? 0.86 : 1) * (up ? 0.86 : 1)), T0 = new THREE.Vector3(...to), d = T0.clone().sub(S), L = Math.min(UP + FORE - 0.004, d.length()); d.normalize();
    const c = (UP * UP + L * L - FORE * FORE) / (2 * UP * L), pole = new THREE.Vector3(-0.5, -0.6, s * out), n = pole.addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, UP * c).addScaledVector(n, UP * Math.sqrt(Math.max(0, 1 - c * c))), T = S.clone().addScaledVector(d, L);
    const lay = (g: THREE.BufferGeometry, a: THREE.Vector3, z: THREE.Vector3) => { const y = a.clone().sub(z).normalize(), Z = new THREE.Vector3(0, 0, 1), x = y.clone().cross(Z).normalize(); Z.crossVectors(x, y); return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, Z).setPosition(a)); }, k = woman ? 0.86 : 1, q = (r: number[][]) => tower(r.map(v => [v[0], v[1] * k, v[2] * k, v[3], v[4] * k]));
    add(lay(q([[-UP, -0.0345, 0.0345, 0, 0.0335], [-0.2, -0.04, 0.038, 0, 0.0365], [-0.1, -0.044, 0.043, 0, 0.0405], [-0.07, -0.042, 0.041, 0, 0.038]]).mesh(16, 8, false), S, E), 3);
    if (up) {   // a raised arm: the side of the chest and the shoulder go up with it, in one sweep
      const A = new THREE.Vector3(-0.008, SY - 0.17, s * 0.098), C = S.clone().addScaledVector(E.clone().sub(S).normalize(), 0.09), ln = new THREE.QuadraticBezierCurve3(A, S.clone().addScaledVector(E.clone().sub(S).normalize(), -0.03), C), g = new THREE.TubeGeometry(ln, 14, 1, 18, false), p = g.attributes.position, m = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 19) / 14, r = (0.058 + 0.004 * Math.sin(t * Math.PI) - 0.020 * t ** 3) * k; ln.getPointAt(t, m); p.setXYZ(i, m.x + (p.getX(i) - m.x) * r, m.y + (p.getY(i) - m.y) * r, m.z + (p.getZ(i) - m.z) * r); }
      g.computeVertexNormals(); add(g, 1, sari ? 0.95 : 0.98);
    }
    const e = l.wear === 'kurta' || l.wear === 'robe' ? -UP - 0.005 : woman ? -0.13 : -0.19;
    add(lay(q([[e, -0.058, 0.057, 0, 0.054], [e * 0.55, -0.0555, 0.0535, 0, 0.0495], [-0.03, -0.049, 0.0465, -0.001, 0.0425], [0.0, -0.037, 0.0345, -0.002, 0.031], [0.014, -0.024, 0.021, -0.003, 0.018]]).mesh(18, 9), S, E), 1, (x, y, z) => (sari ? 0.74 : 1) * (0.93 + 0.07 * Math.sin((y + x) * 55 + z * 20)));
    add(lay(q([[-FORE - 0.008, -0.0265, 0.0265, 0, 0.0205], [-0.19, -0.0305, 0.0305, 0, 0.0255], [-0.09, -0.041, 0.04, 0, 0.0365], [-0.035, -0.0385, 0.038, 0, 0.0355], [0, -0.0345, 0.0345, 0, 0.0335]]).mesh(16, 9, false), E, T), 3); add(new THREE.SphereGeometry(0.0345 * k, 10, 7).translate(E.x, E.y, E.z), 3);
    if (l.wear === 'kurta' || l.wear === 'robe') add(lay(q([[-FORE + 0.012, -0.046, 0.045, 0, 0.041], [-0.1, -0.052, 0.05, 0, 0.047], [0.02, -0.05, 0.048, 0, 0.045]]).mesh(16, 7, false), E, T), 1, fold);
    if (fine >= 0.3) for (const p of hand(s, curl)) add(lay(p[0].scale(k, k, k), T, T.clone().addScaledVector(T.clone().sub(E).normalize(), 0.1)), 3); else add(lay(new THREE.SphereGeometry(1, 7, 6).scale(0.034 * k, 0.082 * k, 0.018 * k).translate(0.002, -0.07, 0), T, T.clone().addScaledVector(T.clone().sub(E).normalize(), 0.1)), 3);
    if (woman && fine > 0.2) for (const j of [0.012, 0.024, 0.036]) own(lay(new THREE.TorusGeometry(0.0255, 0.0026, 4, 12).rotateX(Math.PI / 2).translate(0, -FORE + j + 0.012, 0), E, T), j < 0.02 ? 0xc39a45 : 0x9c2434);   // bangles
  };
  const p = l.prop ?? 'none', pose = p === 'umbrella' ? 5 : p === 'basket' ? 6 : p === 'camera' ? 2 : p === 'phone' ? 7 : p === 'paper' ? 2 : l.old ? 3 : l.seed % 4 === 3 ? 4 : l.seed % 4, easy = (s: 1 | -1): V3 => [0.075, 0.872, s * (woman ? 0.215 : 0.245)];
  if (pose === 0 || pose === 6 || pose === 5 || pose === 7) arm(-1, easy(-1), 0.3);
  if (pose === 0) arm(1, easy(1), 0.3);
  if (pose === 1) { arm(-1, easy(-1), 0.3); arm(1, [0.03, 1.0, 0.178], 0.9, 1.6); }                          // a hand on the hip
  if (pose === 2) { arm(1, [0.27, 1.24, 0.045], 0.9); arm(-1, [0.27, 1.23, -0.045], 0.9); }                 // something held in front
  if (pose === 3) { arm(1, [-0.165, 0.95, 0.03], 0.6, 0.9); arm(-1, [-0.17, 0.93, -0.03], 0.6, 0.9); }      // hands behind the back
  if (pose === 4) { arm(1, [0.175 + b, 1.0, 0.035], 0.6); arm(-1, [0.18 + b, 0.985, -0.02], 0.6); }         // hands folded in front
  if (pose === 5) arm(1, [0.17, 1.24, 0.14], 1);
  if (pose === 6) arm(1, [0.03, 1.815, 0.19], 0.8, 1.2);
  if (pose === 7) arm(1, [0.24, 1.2, 0.1], 0.8);

  // the head, and the hair or hat on it
  const bare = woman ? herHead() : baked('bare');
  const up = 1.05, seat = (g: THREE.BufferGeometry) => g.scale(up, up, up).translate(0.012, HEAD, 0), near = fine > 0.4, HAIR = l.hair === 'grey' || (l.old && l.hair !== 'bun') ? 0x9a9791 : l.old ? 0x5c5854 : 0x17120f;
  const face = (x: number, y: number) => x > 0.03 && y < 0.05 && y > -0.1;
  add(seat(thin(bare, (x, y, z) => face(x, y) ? (near ? woman ? Math.abs(y - 0.0005) < 0.014 && Math.abs(Math.abs(z) - 0.029) < 0.021 ? 0.0011 : 0.0028 : 0.0042 : fine < 0.2 ? 0.013 : 0.0062) : near ? 0.011 : fine < 0.2 ? 0.026 : 0.016)), 3, 'own');
  const line = (az: number) => az < 55 ? 37 - az * 0.12 : az < 88 ? 30 - (az - 55) * 1.0 : az < 104 ? -3 - (az - 88) * 1.75 : -31, strands = (x: number, y: number, z: number) => 0.8 + 0.55 * hsh(Math.round(Math.atan2(z, Math.hypot(x - 0.012, y - HEAD)) * 55)), shell = (lo: (az: number) => number, h: number) => { const g = thin(scalp(bare, lo, h), () => near ? 0.0075 : fine < 0.2 ? 0.024 : 0.013); return seat(g); };
  const cropped = () => { if (near) own(seat(thin(baked('hair'), () => 0.0062)), HAIR, strands); else own(shell(az => line(az) + 5, 0.013), HAIR, strands); };
  const at = (x: number, y: number, z: number): V3 => [0.012 + x * up, HEAD + y * up, z * up];
  if (l.hair === 'black' || l.hair === 'grey') cropped();
  if (l.hair === 'bald') own(shell(az => az < 80 ? 90 : az < 104 ? 14 - (az - 88) * 0.4 : -28, 0.006).toNonIndexed(), HAIR, (_x, y) => y > HEAD + 0.055 ? 1.6 : 1);
  if (l.hair === 'bun' || l.hair === 'long') {
    // parted in the middle, low over the temples and combed back
    own(shell(az => az < 52 ? 38 - az * 0.36 : az < 88 ? 19.3 - (az - 52) * 0.62 : line(az), 0.016), HAIR, strands);
    if (fine > 0.2) { const p = bare.attributes.position, far = (a: number) => { let r = 0; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.006, y = p.getY(i) - 0.012; if (Math.abs(p.getZ(i)) < 0.009 && Math.abs(Math.atan2(y, x) / D - a) < 5) r = Math.max(r, Math.hypot(x, y)); } return r + 0.0150; };
      own(pipe([44, 54, 64, 76, 88, 100].map((a, i) => { const r = far(a) - (i === 0 ? 0.004 : i === 5 ? 0.003 : 0); return at(Math.cos(a * D) * r - 0.006, Math.sin(a * D) * r + 0.012, 0); }), 0.0021, 4, 12), 0x7a4e38); }
    if (l.hair === 'bun') { own(ball([0.036, 0.042, 0.046], at(-0.118, -0.012, 0), 12, 9), HAIR, strands); own(new THREE.TorusGeometry(0.043, 0.0085, 6, 16).rotateY(Math.PI / 2).translate(...at(-0.108, -0.012, 0)), l.seed % 2 ? 0xe89a2c : 0xf2ede0); }   // flowers round the bun
    else for (let i = 0; i < 9; i++) own(ball([0.024 - i * 0.0012, 0.032, 0.03 - i * 0.0016], [-0.1 - Math.min(0.05, i * 0.014), HEAD - 0.045 - i * 0.046, (i % 2 ? 1 : -1) * 0.004], 8, 6), i === 8 ? 0x9c2434 : HAIR, strands);   // a plait
  }
  if (l.hair === 'cap') { const n = (az: number) => az < 60 ? 27 : az < 105 ? 27 - (az - 60) * 0.5 : 2, cloth0 = [0x35507a, 0x7a2f2a, 0x4a5236][l.seed % 3]; own(shell(line, 0.007), HAIR); own(shell(n, 0.017), cloth0, (x, _y, z) => 0.95 + 0.08 * Math.cos(Math.atan2(z, x) * 6)); own(sheet((u, v) => { const a = (u - 0.5) * 2.1, r = 0.1 + 0.075 * v * (1 - 0.35 * (2 * u - 1) ** 2); return at(Math.cos(a) * r - 0.004, 0.062 - 0.016 * v - 0.02 * (2 * u - 1) ** 2, Math.sin(a) * r * 0.82); }, 10, 3), cloth0, 0.8); }
  if (l.hair === 'topi') { own(shell(line, 0.007), HAIR, strands); own(tower([[HEAD + 0.062, -0.1, 0.108, 0, 0.09, 2.2], [HEAD + 0.14, -0.092, 0.1, 0, 0.074, 2.2]]).mesh(18, 3), 0xf1ede2); }
  if (l.hair === 'straw') { own(shell(line, 0.007), HAIR, strands); own(tower([[HEAD + 0.055, -0.105, 0.118, 0.005, 0.098, 2], [HEAD + 0.13, -0.095, 0.108, 0.005, 0.088, 2], [HEAD + 0.165, -0.06, 0.07, 0.005, 0.055, 2]]).mesh(18, 5), 0xc9b27c, (x, y, z) => 0.85 + 0.25 * hsh(Math.round(y * 160) + Math.round(Math.atan2(z, x) * 9) * 7)); own(sheet((u, v) => { const a = u * Math.PI * 2, r = 0.09 + 0.12 * v; return [0.017 + Math.cos(a) * r * 1.08, HEAD + 0.062 - 0.02 * v * v + 0.01 * Math.sin(a * 2) * v, Math.sin(a) * r]; }, 24, 3), 0xc9b27c, (x, _y, z) => 0.8 + 0.25 * hsh(Math.round(Math.hypot(x, z) * 130))); own(tower([[HEAD + 0.062, -0.107, 0.12, 0.005, 0.1, 2], [HEAD + 0.082, -0.105, 0.118, 0.005, 0.098, 2]]).mesh(18, 1, false), 0x5a3a28); }
  if (!woman && (l.old || l.seed % 3 === 1)) own(pipe([at(0.082, -0.055, -0.025), at(0.095, -0.047, -0.012), at(0.099, -0.046, 0), at(0.095, -0.047, 0.012), at(0.082, -0.055, 0.025)], 0.0048, 5, 12), HAIR);   // a moustache
  if (l.old && fine > 0.2) { for (const s of [1, -1]) { own(new THREE.TorusGeometry(0.0185, 0.0013, 4, 14).rotateY(Math.PI / 2).translate(...at(0.1, 0.004, s * 0.031)), 0x2a2622); own(rod(at(0.098, 0.008, s * 0.049), at(0.0, 0.012, s * 0.08), 0.0013, 0.0013, 4), 0x2a2622); } own(rod(at(0.103, 0.006, 0.014), at(0.103, 0.006, -0.014), 0.0013, 0.0013, 4), 0x2a2622); }   // spectacles
  if (woman && fine > 0.2) { for (const s of [1, -1]) own(ball([0.006, 0.009, 0.004], at(0.004, -0.036, s * 0.08), 6, 5), 0xd0a040); if (sari) own(ball([0.0025, 0.0045, 0.0045], at(0.0985, 0.034, 0), 6, 5), 0x9c1a22); }

  // what they carry
  if (p === 'basket') { own(new THREE.TorusGeometry(0.06, 0.02, 6, 14).rotateX(Math.PI / 2).translate(0.01, HEAD + 0.135, 0), 0x9c5a3a); own(tower([[HEAD + 0.15, -0.13, 0.15, 0.01, 0.14, 2], [HEAD + 0.27, -0.2, 0.22, 0.01, 0.21, 2]]).mesh(22, 6, false), 0x9a7244, (x, y, z) => 0.7 + 0.45 * ((Math.round(y * 90) + Math.round(Math.atan2(z, x) * 7)) & 1)); own(new THREE.CircleGeometry(0.2, 18).rotateX(-Math.PI / 2).translate(0.01, HEAD + 0.235, 0), 0x6b4a2c); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.045 * Math.sqrt(i) * 1.15; own(rod([0.01 + Math.cos(a) * r, HEAD + 0.23, Math.sin(a) * r], [0.01 + Math.cos(a) * r, HEAD + 0.36, Math.sin(a) * r], 0.026, 0.02, 9), i % 3 ? 0x7c1f3a : 0xa83a55); own(ball([0.011, 0.013, 0.011], [0.01 + Math.cos(a) * r, HEAD + 0.375, Math.sin(a) * r], 6, 4), 0xe6e0d0); } }   // bottles of kokum
  if (p === 'bag') { own(new THREE.BoxGeometry(0.2, 0.24, 0.085, 2, 2, 2).translate(-0.02, 0.88, 0.235), 0x54402c, (_x, y) => y > 0.93 ? 0.85 : 1); own(pipe([[-0.02, 1.0, 0.225], [0.07, 1.2, 0.13], [0.05, 1.41, -0.06], [-0.05, 1.42, -0.1], [-0.13, 1.2, 0.05], [-0.06, 1.0, 0.21]], 0.0085, 5, 26), 0x3f2f20); }
  if (p === 'schoolbag') own(new THREE.BoxGeometry(0.13, 0.36, 0.27).translate(-0.19, 1.18, 0), 0x9c3a30);
  if (p === 'paper') own(new THREE.BoxGeometry(0.004, 0.3, 0.24).rotateZ(-0.5).translate(0.3, 1.27, 0), 0xe9e5d8);
  if (p === 'camera') { own(new THREE.BoxGeometry(0.05, 0.075, 0.12).translate(0.31, 1.25, 0), 0x1c1c1e); own(rod([0.33, 1.25, 0], [0.4, 1.25, 0], 0.032, 0.03, 10), 0x141415); own(pipe([[0.3, 1.26, 0.06], [0.08, 1.42, 0.08], [-0.07, 1.45, 0], [0.08, 1.42, -0.08], [0.3, 1.26, -0.06]], 0.005, 4, 20), 0x1c1c1e); }
  if (p === 'phone') own(new THREE.BoxGeometry(0.075, 0.008, 0.038).rotateZ(0.6).translate(0.31, 1.235, 0.092), 0x16181c);
  if (p === 'cane') own(rod([0.17, 0.0, 0.26], [0.13, 0.88, 0.24], 0.011, 0.013, 7), 0x5a3a24);
  if (p === 'umbrella') { own(rod([0.24, 1.12, 0.135], [0.13, 2.0, 0.09], 0.007, 0.007, 6), 0x2a2a2c); add(sheet((u, v) => { const a = u * Math.PI * 2, r = v * 0.5, rib = 0.022 * v * Math.abs(Math.sin(a * 4)); return [0.13 + Math.cos(a) * r, 2.0 - 0.2 * v * v - 0.04 * v + rib, 0.09 + Math.sin(a) * r]; }, 32, 5, true), 2, (x, _y, z) => 0.82 + 0.2 * Math.abs(Math.sin(Math.atan2(z - 0.09, x - 0.13) * 4))); }

  const done = () => { const g = mergeGeometries(parts)!; g.scale(K, K, K); parts = []; return g; }, body = done(); let leg: THREE.BufferGeometry | null = null;
  if (legs) {   // trousers to the ankle (or a bare leg under a frock), and sandals
    const bareLeg = l.wear === 'frock';
    if (bareLeg) add(tower([[-0.83, -0.034, 0.031, 0, 0.0315], [-0.74, -0.04, 0.032, -0.002, 0.034], [-0.62, -0.062, 0.038, -0.008, 0.045], [-0.5, -0.058, 0.046, -0.004, 0.05], [-0.42, -0.05, 0.053, 0, 0.05], [-0.25, -0.066, 0.066, 0, 0.064], [0, -0.07, 0.066, 0, 0.06]]).mesh(16, 14, false), 3);
    else add(cloth(tower([[-0.855, -0.06, 0.066, 0.002, 0.06], [-0.78, -0.062, 0.062, 0, 0.0605], [-0.6, -0.068, 0.064, 0, 0.064], [-0.42, -0.068, 0.072, 0, 0.067], [-0.2, -0.086, 0.087, 0, 0.081], [-0.05, -0.098, 0.088, -0.004, 0.084], [0.015, -0.07, 0.062, -0.004, 0.056]]), -0.855, -0.5).mesh(22, 16), 2, (x, y, z) => 0.93 + 0.09 * Math.sin(y * 24 + Math.atan2(z, x) * 3) - (x > 0.04 && Math.abs(z) < 0.01 ? -0.05 : 0));
    add(hull([[-0.07, -0.835, -0.888, -0.865, 0.026], [-0.04, -0.815, -0.888, -0.862, 0.034], [0.03, -0.835, -0.888, -0.868, 0.036], [0.1, -0.862, -0.888, -0.878, 0.042], [0.16, -0.872, -0.888, -0.882, 0.026]]).mesh(14, 10), bareLeg ? 3 : 0, 1, bareLeg ? 0xffffff : 0x6b4a34);
    add(hull([[-0.085, -0.882, -0.905, -0.893, 0.022, 5, 5], [-0.05, -0.882, -0.905, -0.893, 0.04, 5, 5], [0.09, -0.882, -0.905, -0.893, 0.048, 5, 5], [0.175, -0.882, -0.903, -0.892, 0.02, 5, 5]]).mesh(14, 8), 0, 1, 0x3a2a20);
    leg = done();
  }
  level(was); return { body, leg };
}

/** The crowd's nine (world/crowd.ts), in the same order. */
export const CROWD: Look[] = [
  { wear: 'shirt', hair: 'black', seed: 1 }, { wear: 'shirt', hair: 'cap', seed: 0 }, { wear: 'kurta', hair: 'grey', old: true, seed: 2 }, { wear: 'sari', hair: 'bun', seed: 3 }, { wear: 'frock', hair: 'long', seed: 5 },
  { wear: 'sari', hair: 'bun', prop: 'basket', seed: 4 }, { wear: 'sari', hair: 'bun', prop: 'umbrella', seed: 8 }, { wear: 'shirt', hair: 'black', prop: 'bag', seed: 4 }, { wear: 'shirt', hair: 'straw', prop: 'camera', seed: 9 },
];
export const lookOf = (c: Cast): Look => ({ wear: c.outfit === 'sari' ? 'sari' : c.outfit === 'frock' ? 'frock' : c.outfit === 'kurta' ? 'kurta' : c.outfit === 'cassock' ? 'robe' : 'shirt', hair: c.hair, prop: c.prop, old: c.old, seed: [...c.name].reduce((a, q) => a + q.charCodeAt(0), 0) });
/** Dressed: the marks turned into colours of their own. */
export function dressed(g: THREE.BufferGeometry, k: Colours): THREE.BufferGeometry {
  const col = g.attributes.color, p = g.attributes.aPart, c = [null, worn(new THREE.Color(k.top)), worn(new THREE.Color(k.bottom)), new THREE.Color(k.skin)];
  for (let i = 0; i < col.count; i++) { const q = c[p.getX(i)]; if (q) col.setXYZ(i, col.getX(i) * q.r, col.getY(i) * q.g, col.getZ(i) * q.b); }
  g.deleteAttribute('aPart'); return g;
}
