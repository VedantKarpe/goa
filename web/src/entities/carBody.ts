// The car bodies of the clear look: a pressed-steel shape with a rounded bonnet, raked glass, pillars, wheel arches, door
// lines, lamps and mirrors, made from each model's real proportions (cars.ts). One list of parts by colour, so the moving
// traffic, the parked cars and the pilot street's all paint the same shapes. Metres, facing +x, wheels on y = 0.
import { unshared } from '../world/flat';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Spec } from './cars';
import { STEP } from '../world/aaa';
import { aaaCarParts, aaaWheel } from './aaaCar';

export type CarPart = [THREE.BufferGeometry, number | 'body'];
const GLASS = 0x18222c, DARK = 0x17181b, CHROME = 0xb9bdc2;
type V = [number, number, number];

/** Quads (or triangles) facing away from the line through the middle of the car, smooth where they share points. */
function shell(P: V[], F: number[][], smooth: boolean, my: number): THREE.BufferGeometry {
  const I: number[] = [];
  for (const f of F) for (let i = 1; i + 1 < f.length; i++) {
    const [a, b, c] = [P[f[0]], P[f[i]], P[f[i + 1]]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3 - my, (a[2] + b[2] + c[2]) / 3];
    if (nx * m[0] * 0.3 + ny * m[1] + nz * m[2] >= 0) I.push(f[0], f[i], f[i + 1]); else I.push(f[0], f[i + 1], f[i]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex(I);
  if (smooth) { g.computeVertexNormals(); return unshared(g); }
  const n = unshared(g); n.computeVertexNormals(); return n;
}

export function carParts(S: Spec, wheelR: number, wheels: boolean): CarPart[] {
  if (STEP >= 4) return aaaCarParts(S, wheelR, wheels);   // (the realistic pilot)
  const by = new Map<number | 'body', THREE.BufferGeometry[]>(), add = (g: THREE.BufferGeometry, c: number | 'body') => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); let a = by.get(c); if (!a) by.set(c, a = []); a.push(n); };
  const box = (l: number, h: number, w: number, x: number, y: number, z: number, c: number | 'body') => add(new THREE.BoxGeometry(l, h, w).translate(x, y, z), c);
  const { L, W, H } = S, w = W / 2, y0 = S.clear + 0.06, belt = S.clear + (H - S.clear) * (S.boxy ? 0.56 : 0.53), hh = belt - y0;
  const cabL = L * S.cabin, cabX = (S.boot - S.bonnet) * L / 2 + (S.boxy ? 0.05 : 0), x0 = cabX - cabL / 2, x1 = cabX + cabL / 2;   // the cabin's foot, back and front
  // the lower body: cross-sections from the tail to the nose
  const st: [number, number, number][] = S.boxy   // x, the top's height (share of the belt), the half width's share
    ? [[-L / 2, 0.86, 0.9], [-L / 2 + 0.07, 0.98, 0.985], [x0 + 0.25, 1, 1], [x1 - 0.1, 1, 1], [L / 2 - 0.3, 0.96, 0.98], [L / 2 - 0.07, 0.88, 0.95], [L / 2, 0.68, 0.88]]
    : [[-L / 2, 0.78, 0.84], [-L / 2 + 0.1, 0.95, 0.95], [x0 + 0.2, 1, 1], [cabX, 0.985, 1], [x1 - 0.1, 0.975, 1], [L / 2 - 0.45, 0.88, 0.97], [L / 2 - 0.13, 0.76, 0.9], [L / 2, 0.55, 0.76]];
  const P: V[] = [], F: number[][] = [], ring = 9;
  for (const [x, t, k] of st) { const yt = y0 + hh * t, ww = w * k; for (const [z, y] of [[-0.9, y0], [-1, y0 + hh * 0.3], [-1, y0 + (yt - y0) * 0.72], [-0.93, yt - 0.03], [0, yt + 0.035], [0.93, yt - 0.03], [1, y0 + (yt - y0) * 0.72], [1, y0 + hh * 0.3], [0.9, y0]]) P.push([x, y, z * ww]); }
  for (let i = 0; i + 1 < st.length; i++) for (let k = 0; k + 1 < ring; k++) F.push([i * ring + k, (i + 1) * ring + k, (i + 1) * ring + k + 1, i * ring + k + 1]);
  add(shell(P, F, true, y0 + hh * 0.5), 'body');
  for (const e of [0, st.length - 1]) {   // the tail and the nose closed
    const pts = P.slice(e * ring, e * ring + ring), g = new THREE.BufferGeometry(), I: number[] = []; for (let i = 1; i + 1 < ring; i++) e ? I.push(0, i + 1, i) : I.push(0, i, i + 1);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex(I); g.computeVertexNormals(); const nx = g.attributes.normal.getX(0); if ((nx > 0) !== (e > 0)) { g.setIndex(I.reverse()); g.computeVertexNormals(); } add(g, 'body');
  }
  // the glass house: raked at the windscreen, less at the back
  const rf = S.boxy ? (S.soft ? 0.16 : 0.42) : 0.62, rb = S.boxy ? 0.08 : 0.3, yr = H - 0.07, zb = w * 0.93, zt = w * (S.boxy ? 0.83 : 0.74), by0 = belt - 0.03;
  const G: V[] = [[x0, by0, -zb], [x1, by0, -zb], [x1, by0, zb], [x0, by0, zb], [x0 + rb, yr, -zt], [x1 - rf, yr, -zt], [x1 - rf, yr, zt], [x0 + rb, yr, zt]];
  add(shell(G, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], false, belt), GLASS);
  const roof: number | 'body' = S.soft ? DARK : 'body', R: V[] = [], RF: number[][] = [], xs = [x0 + rb - 0.05, x0 + rb + 0.12, x1 - rf - 0.14, x1 - rf + 0.05];
  for (const [i, x] of xs.entries()) { const d = i === 0 || i === 3 ? 0.045 : 0; for (const [z, y] of [[-1.03, yr - 0.02], [-0.92, H - 0.02 - d], [0, H + 0.015 - d], [0.92, H - 0.02 - d], [1.03, yr - 0.02]]) R.push([x, y, z * zt]); }
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) RF.push([i * 5 + k, (i + 1) * 5 + k, (i + 1) * 5 + k + 1, i * 5 + k + 1]);
  add(shell(R, RF, true, belt), roof);
  // the pillars, along the glass's edges, and one or two between the doors
  const bar = (a: V, b: V, t: number, c: number | 'body') => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); add(new THREE.BoxGeometry(t, l, t * 0.8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c); };
  for (const [i, j] of [[0, 4], [1, 5], [2, 6], [3, 7]]) bar(G[i], G[j], 0.085, roof);
  for (const s of [-1, 1]) for (const u of cabL > 2.9 ? [0.33, 0.62] : [0.5]) bar([x0 + cabL * u, by0, s * zb], [x0 + rb + (cabL - rb - rf) * u, yr, s * zt], 0.07, DARK);
  if (S.rails) for (const s of [-1, 1]) box(cabL * 0.62, 0.04, 0.05, cabX - 0.1, H + 0.04, s * zt * 0.93, CHROME);
  // doors' shut lines and handles, sills, bumpers, grille, lamps, number plates, mirrors
  for (const s of [-1, 1]) {
    for (const u of [0.1, 0.5, 0.9]) box(0.014, hh * 0.72, 0.012, x0 + cabL * u, y0 + hh * 0.52, s * (w + 0.001), DARK);
    for (const u of [0.42, 0.82]) box(0.15, 0.025, 0.03, x0 + cabL * u, y0 + hh * 0.8, s * (w + 0.005), S.soft ? DARK : CHROME);
    box(L * 0.46, 0.09, 0.03, 0, y0 + 0.05, s * w * 0.965, DARK); box(0.1, 0.12, 0.2, x1 - 0.22, belt + 0.09, s * (w + 0.08), S.soft ? DARK : 'body');
    box(0.16, S.round ? 0.2 : 0.13, S.round ? 0.2 : 0.36, L / 2 - (S.boxy ? 0.07 : 0.14), y0 + hh * (S.boxy ? 0.66 : 0.58), s * w * 0.66, 0xf3f1e2); box(0.12, S.boxy ? 0.34 : 0.17, S.boxy ? 0.13 : 0.3, -L / 2 + 0.04, y0 + hh * 0.7, s * w * 0.72, 0xa8161c);
  }
  box(0.1, hh * 0.27, W * 0.52, L / 2 - 0.03, y0 + hh * 0.2, 0, DARK); box(0.06, 0.08, W * 0.4, L / 2 - 0.01, y0 + hh * 0.5, 0, DARK); box(0.08, hh * 0.2, W * 0.7, -L / 2 + 0.01, y0 + hh * 0.12, 0, DARK);
  box(0.02, 0.11, 0.46, L / 2 + 0.03, y0 + hh * 0.32, 0, 0xf4f3ee); box(0.02, 0.11, 0.46, -L / 2 - 0.01, y0 + hh * 0.46, 0, 0xf4f3ee);
  if (S.spare) add(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16).rotateZ(Math.PI / 2).translate(-L / 2 - 0.1, y0 + hh * 0.8, 0), DARK);
  // the wheel arches, and the wheels in them
  for (const x of [L * 0.33, -L * 0.33]) for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(wheelR * 1.2, wheelR * 1.2, 0.02, 16).rotateX(Math.PI / 2).translate(x, wheelR + 0.03, s * (w - 0.002)), 0x0c0c0e);
    if (wheels) wheelParts(wheelR).forEach(([g, c]) => add(g.translate(x, wheelR, s * (w - 0.06)), c));
  }
  return [...by].map(([c, l]) => [mergeGeometries(l)!, c]);
}

/** A tyre, its alloy and hub (an axle along z). */
export function wheelParts(r: number): [THREE.BufferGeometry, number][] {
  if (STEP >= 4) return aaaWheel(r);
  return [[new THREE.CylinderGeometry(r, r, 0.2, 16).rotateX(Math.PI / 2), 0x141416], [new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.215, 10).rotateX(Math.PI / 2), 0x9a9da2], [new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.225, 6).rotateX(Math.PI / 2), 0x3a3b3f]];
}
