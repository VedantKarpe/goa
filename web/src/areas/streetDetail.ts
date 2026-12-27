// The street-detail pilot (?detail=street): one real street, Rua 31 de Janeiro in Fontainhas, dressed for the close-up
// camera. On top of the lane the town already draws:
//  - raised pavements with kerbstones and paving, an open gutter along each kerb, gaps where side lanes join
//  - concrete electricity poles with a crossarm, a street lamp on a bracket, the sagging wires and cable bundles from
//    pole to pole, and the service wires to the houses
//  - a zebra and a stop line where the lane meets a bigger road, and the street's name on a plate at each end
//  - a few things in the street: scooters parked at an angle to the kerb, municipal bins, pot plants, and at one spot
//    with room in front of the houses a few café tables under umbrellas
//  - soft shading where things meet: along the foot of the kerbs and of the house walls, and under the eaves
// All of it on the street's real line and width from the map, and the houses' real outlines and heights.
// Built in squares like the house kit, each square drawn only near the child (phones: nearer, and fewer things).
import { KERB_BIKE } from '../world/lifeSize';
import * as THREE from 'three';
import { CLEAR } from '../world/look'; import { onCorner } from '../world/roads';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, pts, type PanjimData, type Ground } from '../world/data';
import type { Building } from '../world/buildings';
import { carParts } from '../entities/carBody';
import { SPECS } from '../entities/cars';
import { LIGHT, detailView } from '../world/look';
import { room, slicer } from '../world/slice';

import { RIDE, onLine, rideHouse } from '../entities/rideFlag';
import { wireMesh } from '../world/wires';
export { STREET_DETAIL } from '../world/look';   // the pilot is behind a flag until it is approved: ?detail=street
export const PHONE = LIGHT || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
/** The town scooters at the kerb, fetched along with the places that use them (areas/registry.ts); without them, the plain one below. */
let kerb: typeof import('../entities/scooterKerb') | null = null;
export const fetchKerb = () => PHONE || kerb ? Promise.resolve() : import('../entities/scooterKerb').then(m => { kerb = m; }).catch(() => {});
const CELL = 60, SHOW = PHONE ? 90 : 130;
/** How far the detail is drawn from the child: `near` in the street view; in the high view (the reel's, 45 m or more up)
 *  out to the edge of what it sees, then the town's own simpler forms (phones: not as far). */
export const reach = (near: number) => detailView.high ? (PHONE ? 170 : 280) : near;
const ROAD = 0.2, KERB = 0.15, PAVE = 1.5, KTOP = 0.18;   // the road's lift (as roads.ts draws it), kerb height, pavement width, kerbstone width
type P2 = [number, number];

/** A bag of triangles: positions, colours (with alpha if asked), texture coordinates if asked. */
export class Geo {
  P: number[] = []; C: number[] = []; U: number[] = []; I: number[] = [];
  constructor(readonly alpha = false, readonly uv = false) {}
  v(x: number, y: number, z: number, c: THREE.Color, a = 1, u = 0, w = 0) {
    this.P.push(x, y, z); this.C.push(c.r, c.g, c.b); if (this.alpha) this.C.push(a); if (this.uv) this.U.push(u, w);
    return this.P.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.I.push(a, b, c, a, c, d); }
  get empty() { return this.I.length === 0; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, this.alpha ? 4 : 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setIndex(this.I); g.computeVertexNormals(); return g;
  }
}
interface Cell { solid: Geo; flat: Geo; pave: Geo; ao: Geo; signs: Geo; parts: THREE.BufferGeometry[]; wires: number[]; plates: THREE.Mesh[]; /** scooters at the kerb */ scoots: THREE.Matrix4[] }
/** What else a place's streets get: shop fronts on the ground floors facing them (a town centre). */
export interface DetailOpts { shops?: boolean; /** the market: autos wait in a row and hand-carts crowd the pavements near it */ market?: { x: number; z: number } }

const col = (hex: number) => new THREE.Color(hex);
const TAR = col(0x26262a), KERB_FACE = col(0xb9b4aa), KERB_TOP = col(0xd6d1c6), PAVE_SIDE = col(0xaaa395), GUTTER = col(0x4d4f53), WHITE = col(0xf1f0ea), BLACK = col(0x000000), TINT = col(0xffffff);

/** Concrete pavers: square slabs with dark joints, a little uneven in tone. */
function paverTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!;
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const t = 196 + Math.floor(rnd() * 22); c.fillStyle = `rgb(${t},${t - 6},${t - 16})`; c.fillRect(x * 32, y * 32, 32, 32); }
  c.fillStyle = '#8f887b'; for (let k = 0; k <= 4; k++) { c.fillRect(k * 32 - 1, 0, 2, 128); c.fillRect(0, k * 32 - 1, 128, 2); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The street's name on a wall plate: dark letters on white, a dark border. */
function plateTexture(name: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d')!;
  c.fillStyle = '#f4f2ea'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#1d2a44'; c.lineWidth = 10; c.strokeRect(8, 8, 496, 112);
  c.fillStyle = '#1d2a44'; c.font = '700 52px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name.toUpperCase(), 256, 68, 470);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Shop signboards, generic (no real business names): 2 columns of 16 boards, each 256 x 64. */
const SIGNS = ['GENERAL STORES', 'BAKERY', 'MEDICAL STORES', 'CLOTH HOUSE', 'TAILORS', 'HARDWARE', 'BAR & RESTAURANT', 'SWEETS',
  'XEROX & STD', 'FRUIT STALL', 'PHOTO STUDIO', 'JEWELLERS', 'MOBILE REPAIRS', 'CAFE & SNACKS', 'FOOTWEAR', 'BOOK DEPOT',
  'PROVISION STORES', 'CHEMIST', 'OPTICIANS', 'ELECTRICALS', 'CASHEW & FENI', 'TEA STALL', 'BEAUTY PARLOUR', 'STATIONERY',
  'TRAVELS', 'FANCY STORES', 'RICE & FISH THALI', 'WATCH REPAIRS', 'TEXTILES', 'PAAN SHOP', 'CYCLE MART', 'KIRANA'];
const SIGN_COLS = ['#1f4f8a', '#b8282a', '#f2c230', '#2f7a4a', '#f4f0e6', '#6a2a6a', '#e06a1c', '#14141a'];
function signTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024; const c = cv.getContext('2d')!;
  for (let i = 0; i < 32; i++) {
    const x = (i % 2) * 256, y = Math.floor(i / 2) * 64, bg = SIGN_COLS[(i * 5) % SIGN_COLS.length], light = bg === '#f2c230' || bg === '#f4f0e6';
    c.fillStyle = bg; c.fillRect(x, y, 256, 64); c.strokeStyle = light ? '#7a1f1f' : '#f4f0e6'; c.lineWidth = 3; c.strokeRect(x + 4, y + 4, 248, 56);
    c.fillStyle = light ? '#7a1f1f' : (i % 3 ? '#ffffff' : '#ffe27a'); c.font = '700 30px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(SIGNS[i], x + 128, y + 34, 232);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** An auto-rickshaw (parts and colours), facing +x, standing on y = 0. */
// (a town centre) an auto-rickshaw, facing +x: black below, yellow hood and canopy, three wheels
export function autoParts(): [THREE.BufferGeometry, number][] {
  return [
    [new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10).rotateX(Math.PI / 2).translate(0.95, 0.22, 0), 0x1c1c1e],
    [new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10).rotateX(Math.PI / 2).translate(-0.75, 0.22, 0.6), 0x1c1c1e],
    [new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10).rotateX(Math.PI / 2).translate(-0.75, 0.22, -0.6), 0x1c1c1e],
    [new THREE.BoxGeometry(2.1, 0.5, 1.2).translate(-0.05, 0.6, 0), 0x1f1f22],
    [new THREE.BoxGeometry(0.4, 0.95, 0.9).translate(0.85, 0.85, 0), 0xf2c230],
    [new THREE.BoxGeometry(0.05, 0.5, 0.95).translate(0.68, 1.42, 0), 0xbcd6de],
    [new THREE.BoxGeometry(0.9, 0.95, 1.26).translate(-0.62, 1.3, 0), 0xf2c230],
    [new THREE.BoxGeometry(1.75, 0.08, 1.32).translate(-0.18, 1.8, 0), 0xf2c230],
    [new THREE.BoxGeometry(0.05, 0.55, 0.05).translate(0.66, 1.5, 0.6), 0x2a2a2c],
    [new THREE.BoxGeometry(0.05, 0.55, 0.05).translate(0.66, 1.5, -0.6), 0x2a2a2c],
    [new THREE.BoxGeometry(0.08, 0.12, 0.16).translate(1.06, 1.0, 0), 0xf4f0dc],
    [new THREE.BoxGeometry(0.03, 0.42, 0.9).translate(-1.08, 1.42, 0), 0x2a2a2e],   // the back window of the canopy
    [new THREE.BoxGeometry(0.03, 0.1, 0.5).translate(-1.08, 0.72, 0), 0xf2c230],    // the number plate
    [new THREE.BoxGeometry(0.03, 0.08, 0.12).translate(-1.12, 0.62, 0.5), 0xc8282a], [new THREE.BoxGeometry(0.03, 0.08, 0.12).translate(-1.12, 0.62, -0.5), 0xc8282a],   // tail lamps
  ];
}

/** Painted copy of a geometry (vertex colour, no texture coordinates), placed by a matrix. */
export function painted(geo: THREE.BufferGeometry, hex: number, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = col(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}

/** The streets that get the detail: every lane and side street (5-7 m, not a bridge) of the Fontainhas quarter.
 *  A way that runs mostly among the quarter's houses (within 20 m of one) is taken whole, named or not. A named
 *  street with 30 m or more among them is taken as well, out to 80 m past the quarter's houses (the edge streets:
 *  their far ends run on into the town), unless half of all of it is among them: then it is taken end to end. */
export interface Way { ri: number; line: P2[]; w: number; name: string }
const waysOf = new WeakMap<PanjimData, Way[]>();
const NEAR = 4;   // (20 m squares out from a quarter house: how far a named street's detail runs past them)
export function detailWays(d: PanjimData, houses: Building[]): Way[] {
  let out = waysOf.get(d); if (out) return out;
  out = [];
  const cells = new Set<number>(), near = new Set<number>(), key = (x: number, z: number) => (x + 4096) * 8192 + z + 4096, K = (x: number, z: number) => key(Math.floor(x / 20), Math.floor(z / 20));
  for (const h of houses) if (h.quarter) for (let x = Math.floor(h.bb[0] / 20) - NEAR; x <= Math.floor(h.bb[2] / 20) + NEAR; x++) for (let z = Math.floor(h.bb[1] / 20) - NEAR; z <= Math.floor(h.bb[3] / 20) + NEAR; z++) {
    near.add(key(x, z));
    if (x >= Math.floor(h.bb[0] / 20) - 1 && x <= Math.floor(h.bb[2] / 20) + 1 && z >= Math.floor(h.bb[1] / 20) - 1 && z <= Math.floor(h.bb[3] / 20) + 1) cells.add(key(x, z));
  }
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const h of houses) if (h.quarter) { x0 = Math.min(x0, h.bb[0]); z0 = Math.min(z0, h.bb[1]); x1 = Math.max(x1, h.bb[2]); z1 = Math.max(z1, h.bb[3]); }
  const cand: { ri: number; f: number[]; w: number; name: string; inL: number; all: number }[] = [], byName = new Map<string, number>(), total = new Map<string, number>();
  if (cells.size) for (let ri = 0; ri < d.r.length; ri++) {
    const [f, w, flags, , ni] = d.r[ri];
    if (w < 5 || w > 7 || (flags & 1)) continue;
    const fx = f[0] * T, fz = f[1] * T; if (fx < x0 - 600 || fx > x1 + 600 || fz < z0 - 600 || fz > z1 + 600) continue;   // (no lane is that long)
    let inL = 0, all = 0, by = false;
    for (let i = 2; i < f.length; i += 2) {
      const ax = f[i - 2] * T, az = f[i - 1] * T, bx = f[i] * T, bz = f[i + 1] * T, L = Math.hypot(bx - ax, bz - az);
      all += L; if (cells.has(K((ax + bx) / 2, (az + bz) / 2))) inL += L;
      if (!by) for (let t = 0; t <= 1 && !by; t += 0.25) by = near.has(K(ax + (bx - ax) * t, az + (bz - az) * t));
    }
    const name = d.names[ni] ?? '';
    if (name) total.set(name, (total.get(name) ?? 0) + all);
    if (by || name) { cand.push({ ri, f: f as unknown as number[], w, name, inL, all }); if (name) byName.set(name, (byName.get(name) ?? 0) + inL); }
  }
  for (const c of cand) {
    const line = pts(c.f).map(([x, y]) => [x * T, y * T] as P2);
    const inName = c.name ? byName.get(c.name) ?? 0 : 0;
    // a way mostly among the houses, or any part of a street that is itself mostly among them (Rua 31 de Janeiro, end to end)
    if ((c.inL > 8 && c.inL >= c.all * 0.5) || (inName >= 30 && inName >= (total.get(c.name) ?? 1e9) * 0.5)) { out.push({ ri: c.ri, line, w: c.w, name: c.name }); continue; }
    if (!c.name || inName < 30) continue;
    // an edge street: the runs of it (in pieces of 8 m or less) that lie near the quarter
    let run: P2[] = [];
    const flush = () => { let L = 0; for (let i = 1; i < run.length; i++) L += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]); if (L >= 12) out!.push({ ri: c.ri, line: run, w: c.w, name: c.name }); run = []; };
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
      for (let k = 0; k < n; k++) {
        const p0: P2 = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], p1: P2 = [ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n];
        if (near.has(K((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2))) { if (!run.length) run.push(p0); run.push(p1); } else if (run.length) flush();
      }
    }
    if (run.length) flush();
  }
  waysOf.set(d, out); return out;
}

/** The houses within 45 m of a detailed street (their sides are dressed too: the high view sees them). */
export function detailHouses(d: PanjimData, houses: Building[]): Set<Building> {
  const out = new Set<Building>(), lines = detailWays(d, houses).map(w => w.line);
  if (!lines.length) return out;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const l of lines) for (const [x, z] of l) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  for (const h of houses) {
    if (!h.quarter || h.bb[2] < x0 - 60 || h.bb[0] > x1 + 60 || h.bb[3] < z0 - 60 || h.bb[1] > z1 + 60) continue;   // (only the quarter's houses wear the kit)
    const mx = (h.bb[0] + h.bb[2]) / 2, mz = (h.bb[1] + h.bb[3]) / 2, r = 45 + Math.hypot(h.bb[2] - h.bb[0], h.bb[3] - h.bb[1]) / 2;
    let hit = false;
    for (const l of lines) { for (let i = 1; i < l.length && !hit; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((mx - ax) * vx + (mz - az) * vz) / L2)); hit = Math.hypot(ax + vx * t - mx, az + vz * t - mz) < r; } if (hit) break; }
    if (hit) out.add(h);
  }
  return out;
}
/** How many walls of a house the kit dresses: two nearest a street; near a detailed street, its sides as well (phones: one more). */
export const DETAIL_FRONTS = PHONE ? 3 : 4;

export interface StreetDetail { /** all built? */ readonly done: boolean; group: THREE.Group; near(px: number, pz: number, build?: boolean): void }

/** Panjim's centre, the grid of streets west of Fontainhas round Church Square and the market: every street of
 *  5-10 m (one carriageway, not a bridge) within `R` metres of the middle, cut to that circle, and not one the
 *  Fontainhas detail already has. */
export function* centreWays(d: PanjimData, houses: Building[], cx: number, cz: number, R: number, due: () => boolean = () => false): Generator<void, Way[]> {
  const out: Way[] = [], quarter = new Set(detailWays(d, houses).map(w => w.ri));
  yield;
  for (let ri = 0; ri < d.r.length; ri++) {
    if ((ri & 255) === 255 && due()) yield;
    const [f, w, flags, , ni, , dw] = d.r[ri];
    if (w < 5 || w > 10 || (flags & 1) || quarter.has(ri)) continue;
    const width = dw ?? w; if (Math.abs(width - w) > 0.3) continue;   // (one half of a divided road, or a square drawn wider: not a street)
    const fx = f[0] * T, fz = f[1] * T; if (Math.hypot(fx - cx, fz - cz) > R + 600) continue;
    const line = pts(f).map(([x, y]) => [x * T, y * T] as P2), name = d.names[ni] ?? '';
    let run: P2[] = [];
    const flush = () => { let L = 0; for (let i = 1; i < run.length; i++) L += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]); if (L >= 12) out.push({ ri, line: run, w: width, name }); run = []; };
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
      for (let k = 0; k < n; k++) {
        const p0: P2 = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], p1: P2 = [ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n];
        if (Math.hypot((p0[0] + p1[0]) / 2 - cx, (p0[1] + p1[1]) / 2 - cz) < R) { if (!run.length) run.push(p0); run.push(p1); } else if (run.length) flush();
      }
    }
    if (run.length) flush();
  }
  return out;
}

/** The close-up detail along some streets (`ways`, worked out on the first step): built a little each frame. */
export function buildStreetDetail(d: PanjimData, g: Ground, houses: Building[], free: (x: number, z: number) => boolean, ways: (due: () => boolean) => Generator<void, Way[]> = function* () { return detailWays(d, houses); }, seed0 = 31, opts: DetailOpts = {}): StreetDetail {
  const group = new THREE.Group(); group.name = 'street detail';
  const groups: THREE.Group[] = [], it = streetSteps(d, g, houses, free, group, groups, ways, seed0, opts);
  let done = false;
  return {
    group, get done() { return done; },
    near(px, pz, build = true) {
      if (!done && build) room.near = performance.now(); if (!done && build && room.credit > 0) do done = !!it.next().done; while (!done && room.used < room.more);   // (built a few milliseconds a frame: in one go it held a frame 40 ms)
      const R = reach(SHOW);
      for (const c of groups) { const [x, z] = c.userData.at as [number, number]; const dd = Math.hypot(x - px, z - pz); c.visible = Math.abs(x - px) < R + CELL / 2 && Math.abs(z - pz) < R + CELL / 2 && dd < R + CELL * 0.4; if (c.visible) for (const f of c.userData.fine as THREE.Object3D[]) f.visible = dd < SHOW + CELL * 0.4; }   // (the wires and name plates: near only, from up high the wires were a scribble)
    },
  };
}

function* streetSteps(d: PanjimData, g: Ground, houses: Building[], free: (x: number, z: number) => boolean, group: THREE.Group, groups: THREE.Group[], ways: (due: () => boolean) => Generator<void, Way[]>, seed0: number, opts: DetailOpts): Generator<void, void> {
  const due = slicer(3);
  const cells = new Map<string, Cell>();
  const cellAt = (x: number, z: number) => {
    const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = cells.get(k);
    if (!c) cells.set(k, c = { solid: new Geo(), flat: new Geo(), pave: new Geo(false, true), ao: new Geo(true), parts: [], wires: [], plates: [], scoots: [], signs: new Geo(false, true) });
    return c;
  };
  let seed = seed0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // the quarter's streets, and every road near them (for the gaps where another road joins or crosses)
  yield; const pilot = yield* ways(due), others: { ax: number; az: number; bx: number; bz: number; half: number; ri: number }[] = [];
  if (!pilot.length) return;
  yield;
  const bb = pilot.reduce((m, p) => { for (const [x, z] of p.line) { m[0] = Math.min(m[0], x); m[1] = Math.min(m[1], z); m[2] = Math.max(m[2], x); m[3] = Math.max(m[3], z); } return m; }, [1e9, 1e9, -1e9, -1e9]);
  for (let ri = 0; ri < d.r.length; ri++) {
    if ((ri & 255) === 255 && due()) yield;
    const [f, w0, , , , , dw] = d.r[ri], w = dw ?? w0, q = pts(f);   // (the width as drawn)
    for (let i = 1; i < q.length; i++) {
      const ax = q[i - 1][0] * T, az = q[i - 1][1] * T, bx = q[i][0] * T, bz = q[i][1] * T;
      if (Math.max(ax, bx) < bb[0] - 30 || Math.min(ax, bx) > bb[2] + 30 || Math.max(az, bz) < bb[1] - 30 || Math.min(az, bz) > bb[3] + 30) continue;
      others.push({ ax, az, bx, bz, half: w / 2, ri });
    }
  }
  // (a 20 m grid of those, for quick look-ups)
  const oGrid = new Map<number, typeof others>(), gk = (x: number, z: number) => (x + 4096) * 8192 + z + 4096;
  for (const o of others) for (let x = Math.floor((Math.min(o.ax, o.bx) - 16) / 20); x <= Math.floor((Math.max(o.ax, o.bx) + 16) / 20); x++) for (let z = Math.floor((Math.min(o.az, o.bz) - 16) / 20); z <= Math.floor((Math.max(o.az, o.bz) + 16) / 20); z++) { let a = oGrid.get(gk(x, z)); if (!a) oGrid.set(gk(x, z), a = []); a.push(o); }
  /** Is this spot on another road (not the street's own way) that crosses it (not one running along it)? */
  const crossing = (x: number, z: number, dx: number, dz: number, pad: number, self = -1) => {
    for (const o of oGrid.get(gk(Math.floor(x / 20), Math.floor(z / 20))) ?? []) {
      if (o.ri === self) continue;
      const r = o.half + pad;
      if ((x < o.ax - r && x < o.bx - r) || (x > o.ax + r && x > o.bx + r) || (z < o.az - r && z < o.bz - r) || (z > o.az + r && z > o.bz + r)) continue;
      const vx = o.bx - o.ax, vz = o.bz - o.az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - o.ax) * vx + (z - o.az) * vz) / L2));
      const ex = o.ax + vx * t - x, ez = o.az + vz * t - z;
      const q = ex * ex + ez * ez; if (q > (o.half + pad) ** 2) continue;
      if (Math.abs((vx * dx + vz * dz) / Math.sqrt(L2)) < 0.85 || q < (o.half - 0.2) ** 2) return o;   // (well out on its carriageway, at whatever angle it comes in: where two streets part like a Y, slabs of pavement lay across the road)
    }
    return null;
  };

  // the houses along the street (their real outlines)
  const near0: Building[] = [];
  for (let i = 0; i < houses.length; i++) { if ((i & 1023) === 1023 && due()) yield; const h = houses[i]; if (h.bb[2] > bb[0] - 50 && h.bb[0] < bb[2] + 50 && h.bb[3] > bb[1] - 50 && h.bb[1] < bb[3] + 50) near0.push(h); }
  // (the streets' pieces in 20 m squares: how far is a spot from the nearest street, looking no further than `reach`)
  const sGrid = new Map<number, [number, number, number, number, number][]>();
  for (const p of pilot) for (let i = 1; i < p.line.length; i++) {
    const [ax, az] = p.line[i - 1], [bx, bz] = p.line[i], sg: [number, number, number, number, number] = [ax, az, bx, bz, p.w / 2];
    for (let x = Math.floor(Math.min(ax, bx) / 20); x <= Math.floor(Math.max(ax, bx) / 20); x++) for (let z = Math.floor(Math.min(az, bz) / 20); z <= Math.floor(Math.max(az, bz) / 20); z++) { let a = sGrid.get(gk(x, z)); if (!a) sGrid.set(gk(x, z), a = []); a.push(sg); }
  }
  const distToStreet = (x: number, z: number, reach = 14) => {
    let best = 1e9; const r = Math.ceil(reach / 20), cx = Math.floor(x / 20), cz = Math.floor(z / 20);
    for (let gx = cx - r; gx <= cx + r; gx++) for (let gz = cz - r; gz <= cz + r; gz++) for (const [ax, az, bx, bz, hw] of sGrid.get(gk(gx, gz)) ?? []) {
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z) - hw);
    }
    return best;
  };

  // (only the houses within 20 m of the street: their corners, or their middle)
  const along = near0.filter(h => { const r = 20 + Math.hypot(h.bb[2] - h.bb[0], h.bb[3] - h.bb[1]) / 2; return distToStreet((h.bb[0] + h.bb[2]) / 2, (h.bb[1] + h.bb[3]) / 2, r + 4) < r; });
  const ups = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const place = (x: number, y: number, z: number, yaw: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(ups, yaw), one);
  const poles: { x: number; z: number; y: number; nx: number; nz: number; ri: number }[] = [];
  const ends: { x: number; z: number; dx: number; dz: number; y: number; w: number; ri: number; name: string }[] = [];
  const kerbLines: { x: number; z: number; y: number; nx: number; nz: number; s: number; e: number; dx: number; dz: number; on: boolean }[][] = [];

  for (const p of pilot) {
    // the same points and heights as the road's own surface (roads.ts: a point every 6 m or less, level side to side)
    const pl: P2[] = [p.line[0]];
    for (let i = 1; i < p.line.length; i++) {
      const [ax, az] = p.line[i - 1], [bx, bz] = p.line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
      for (let k = 1; k <= n; k++) pl.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    const nrm = pl.map((_, i) => { const a = pl[Math.max(0, i - 1)], b = pl[Math.min(pl.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L] as P2; });
    const ys = pl.map(([x, z]) => g.groundAt(x, z) + ROAD);
    const e = p.w / 2;
    // finer steps (a quarter of each piece), each with its edge points interpolated as the road's own edges are
    const S = 4, fine: { x: number; z: number; y: number; nx: number; nz: number; dx: number; dz: number }[] = [];
    for (let i = 0; i + 1 < pl.length; i++) for (let k = 0; k < (i + 2 === pl.length ? S + 1 : S); k++) {
      const t = k / S, x = pl[i][0] + (pl[i + 1][0] - pl[i][0]) * t, z = pl[i][1] + (pl[i + 1][1] - pl[i][1]) * t;
      const nx = nrm[i][0] + (nrm[i + 1][0] - nrm[i][0]) * t, nz = nrm[i][1] + (nrm[i + 1][1] - nrm[i][1]) * t;
      fine.push({ x, z, y: ys[i] + (ys[i + 1] - ys[i]) * t, nx, nz, dx: nz, dz: -nx });
    }
    ends.push({ x: pl[0][0], z: pl[0][1], dx: -fine[0].dx, dz: -fine[0].dz, y: ys[0], w: p.w, ri: p.ri, name: p.name });
    const lf = fine[fine.length - 1]; ends.push({ x: lf.x, z: lf.z, dx: lf.dx, dz: lf.dz, y: lf.y, w: p.w, ri: p.ri, name: p.name });

    for (const s of [-1, 1]) {
      if (due()) yield;
      // which steps have pavement: not where a side lane joins
      const on = fine.map(f => { const m = e + PAVE / 2; if (onCorner(d, f.x + f.nx * (e + 0.12) * s, f.z + f.nz * (e + 0.12) * s, 0.2)) return false; return ![m, e + 0.1, e + PAVE].some((q, k) => crossing(f.x + f.nx * q * s, f.z + f.nz * q * s, f.dx, f.dz, k ? 0.1 : 0.6, p.ri)); });
      kerbLines.push(fine.map((f, i) => ({ ...f, s, e, on: on[i] })));
      for (let i = 0; i + 1 < fine.length; i++) {
        if (!on[i] || !on[i + 1]) continue;
        const A = fine[i], B = fine[i + 1], c = cellAt((A.x + B.x) / 2, (A.z + B.z) / 2);
        const at = (F: typeof A, off: number): [number, number] => [F.x + F.nx * off * s, F.z + F.nz * off * s];
        const yA = A.y, yB = B.y, top = KERB;
        // the kerb's face, from just under the road to the kerb top
        { const [ax, az] = at(A, e), [bx, bz] = at(B, e), G = c.solid;
          const kf = RIDE && p.name === '18th June Road' && onLine(ax, az).d < 7 ? (i % 2 ? WHITE : TAR) : KERB_FACE;   // (?ride=1: painted in black and white)
          G.quad(G.v(ax, yA - 0.03, az, kf), G.v(bx, yB - 0.03, bz, kf), G.v(bx, yB + top, bz, kf), G.v(ax, yA + top, az, kf)); }
        // the kerbstone's top
        { const [ax, az] = at(A, e), [bx, bz] = at(B, e), [cx, cz] = at(B, e + KTOP), [dx, dz] = at(A, e + KTOP), G = c.solid;
          G.quad(G.v(ax, yA + top, az, KERB_TOP), G.v(bx, yB + top, bz, KERB_TOP), G.v(cx, yB + top, cz, KERB_TOP), G.v(dx, yA + top, dz, KERB_TOP)); }
        // the paving (textured: the slabs line up with the street, a metre to a texture repeat... half a metre a slab)
        { const [ax, az] = at(A, e + KTOP), [bx, bz] = at(B, e + KTOP), [cx, cz] = at(B, e + PAVE), [dx, dz] = at(A, e + PAVE), G = c.pave;
          const sa = i * 1.5 / 2, sb = (i + 1) * 1.5 / 2;
          G.quad(G.v(ax, yA + top, az, TINT, 1, sa, 0), G.v(bx, yB + top, bz, TINT, 1, sb, 0), G.v(cx, yB + top, cz, TINT, 1, sb, (PAVE - KTOP) / 2), G.v(dx, yA + top, dz, TINT, 1, sa, (PAVE - KTOP) / 2)); }
        // the pavement's back edge, down to the ground beside it
        { const [ax, az] = at(A, e + PAVE), [bx, bz] = at(B, e + PAVE), G = c.solid;
          G.quad(G.v(ax, yA + top, az, PAVE_SIDE), G.v(bx, yB + top, bz, PAVE_SIDE), G.v(bx, yB - 0.12, bz, PAVE_SIDE), G.v(ax, yA - 0.12, az, PAVE_SIDE)); }
        // the open gutter on the road along the kerb
        { const [ax, az] = at(A, e - 0.36), [bx, bz] = at(B, e - 0.36), [cx, cz] = at(B, e), [dx, dz] = at(A, e), G = c.flat;
          G.quad(G.v(ax, yA + 0.012, az, GUTTER), G.v(bx, yB + 0.012, bz, GUTTER), G.v(cx, yB + 0.012, cz, GUTTER), G.v(dx, yA + 0.012, dz, GUTTER)); }
        // soft shade at the foot of the kerb
        { const [ax, az] = at(A, e - 0.65), [bx, bz] = at(B, e - 0.65), [cx, cz] = at(B, e), [dx, dz] = at(A, e), G = c.ao;
          G.quad(G.v(ax, yA + 0.02, az, BLACK, 0), G.v(bx, yB + 0.02, bz, BLACK, 0), G.v(cx, yB + 0.02, cz, BLACK, 0.32), G.v(dx, yA + 0.02, dz, BLACK, 0.32)); }
      }
      // ends of each run of pavement: close the slab
      for (let i = 0; i < fine.length; i++) {
        if (!on[i] || (on[i - 1] && on[i + 1])) continue;
        const F = fine[i], c = cellAt(F.x, F.z), G = c.solid, a = [F.x + F.nx * e * s, F.z + F.nz * e * s], b = [F.x + F.nx * (e + PAVE) * s, F.z + F.nz * (e + PAVE) * s];
        G.quad(G.v(a[0], F.y - 0.03, a[1], KERB_FACE), G.v(b[0], F.y - 0.12, b[1], KERB_FACE), G.v(b[0], F.y + KERB, b[1], KERB_FACE), G.v(a[0], F.y + KERB, a[1], KERB_FACE));
      }
    }
    // a pole every 30 m or so on one side, at the back of the pavement (not across a side lane's mouth)
    let acc = 14;
    for (let i = 1; i < fine.length; i++) {
      acc += Math.hypot(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z);
      if (acc < 30) continue;
      const F = fine[i], s = 1, off = e + PAVE - 0.28, x = F.x + F.nx * off * s, z = F.z + F.nz * off * s;
      if (crossing(x, z, F.dx, F.dz, 2, p.ri)) continue;
      poles.push({ x, z, y: F.y + KERB, nx: F.nx * s, nz: F.nz * s, ri: p.ri }); acc = 0;
    }
  }

  // the poles: tapered concrete, a steel crossarm with three insulators, a lamp on a bracket over the road
  const POLE = new THREE.CylinderGeometry(0.09, 0.14, 8.6, 6).translate(0, 4.3, 0);
  const ARM = new THREE.BoxGeometry(0.09, 0.09, 1.7), INS = new THREE.CylinderGeometry(0.05, 0.05, 0.16, 6);
  const BRACKET = new THREE.BoxGeometry(0.06, 0.06, 1.7), LAMP = new THREE.BoxGeometry(0.28, 0.12, 0.55), GLASS = new THREE.BoxGeometry(0.22, 0.02, 0.45);
  for (const P of poles) {
    if (due()) yield;
    const c = cellAt(P.x, P.z), yaw = Math.atan2(P.nx, P.nz), m = (dy: number, out: number) => place(P.x + P.nx * out, P.y + dy, P.z + P.nz * out, yaw);
    c.parts.push(painted(POLE.clone(), 0xbab6ad, m(0, 0)), painted(ARM.clone(), 0x3a3a3c, m(8.1, 0)));
    for (const o of [-0.75, 0, 0.75]) c.parts.push(painted(INS.clone(), 0xeeeeea, m(8.24, o)));
    c.parts.push(painted(BRACKET.clone(), 0x5a5a5c, m(6.4, -0.85)), painted(LAMP.clone(), 0xd8d8d2, m(6.3, -1.65)), painted(GLASS.clone(), 0xfff6d8, m(6.23, -1.65)));
  }
  // the wires: three conductors between poles (a little sag), a heavier bundle of cables lower down that sags more,
  // and a service wire from a pole to a house or two nearby
  const wire = (c: Cell, a: THREE.Vector3, b: THREE.Vector3, sag: number, thick = 0.02, n = 8) => {
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, s0 = 4 * sag * t0 * (1 - t0), s1 = 4 * sag * t1 * (1 - t1);
      c.wires.push(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0 - s0, a.z + (b.z - a.z) * t0, a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1 - s1, a.z + (b.z - a.z) * t1, thick);
    }
  };
  for (let i = 0; i < poles.length; i++) {
    if (due()) yield;
    const P = poles[i], c = cellAt(P.x, P.z), Q = poles[i + 1];
    const tip = (q: typeof P, o: number, h: number) => new THREE.Vector3(q.x + q.nx * o, q.y + h, q.z + q.nz * o);
    if (Q && Q.ri === P.ri && Math.hypot(Q.x - P.x, Q.z - P.z) < 45) {
      for (const o of [-0.75, 0, 0.75]) wire(c, tip(P, o, 8.3), tip(Q, o, 8.3), 0.35);
      wire(c, tip(P, 0.12, 6.9), tip(Q, 0.12, 6.9), 0.75, 0.05); wire(c, tip(P, 0.16, 6.75), tip(Q, 0.16, 6.75), 0.8, 0.035);
    }
    // service wires: to the nearest wall points of the nearest houses
    const drops: { x: number; z: number; d: number; h: Building }[] = [];
    for (const h of along) {
      if (h.top - h.base < 2.4 || h.bb[0] > P.x + 16 || h.bb[2] < P.x - 16 || h.bb[1] > P.z + 16 || h.bb[3] < P.z - 16) continue;
      let best = { x: 0, z: 0, d: 1e9 };
      for (let k = 0; k < h.p.length; k++) {
        const [ax, az] = h.p[k], [bx, bz] = h.p[(k + 1) % h.p.length], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0.2, Math.min(0.8, ((P.x - ax) * vx + (P.z - az) * vz) / L2));
        const x = ax + vx * t, z = az + vz * t, dd = Math.hypot(x - P.x, z - P.z); if (dd < best.d) best = { x, z, d: dd };
      }
      if (best.d > 3 && best.d < 16) drops.push({ ...best, h });
    }
    drops.sort((a, b) => a.d - b.d);
    for (const dr of drops.slice(0, PHONE ? 1 : 2)) wire(c, tip(P, 0, 7.3), new THREE.Vector3(dr.x, Math.min(dr.h.top - 0.6, dr.h.base + 5.2), dr.z), 0.3, 0.016, 6);
  }
  // the poles and wires go up first: everything used to appear together at the very end, and on a slow computer or phone the
  // street had no wires for minutes (26 Dec 2026). The poles here only stand in until their square is finished, below.
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const squares = new Map<Cell, { cg: THREE.Group; early: THREE.Mesh | null }>();
  const square = (k: string, c: Cell) => {
    let q = squares.get(c); if (q) return q;
    const cg = new THREE.Group(); cg.name = 'street detail square'; cg.userData.at = k.split(',').map(v => (Number(v) + 0.5) * CELL); cg.userData.fine = [];
    squares.set(c, q = { cg, early: null }); groups.push(cg); group.add(cg); return q;
  };
  for (const [k, c] of cells) {
    if (!c.wires.length) continue;
    if (due()) yield;
    const q = square(k, c), w = wireMesh(c.wires); q.cg.add(w); q.cg.userData.fine.push(w);
    if (c.parts.length) { q.early = new THREE.Mesh(mergeGeometries(c.parts.map(s => s.index ? s.toNonIndexed() : s))!, solidMat); q.early.castShadow = q.early.receiveShadow = true; q.cg.add(q.early); }
  }

  // where a street meets another: its name on a corner wall; where it meets a bigger road, a zebra across the lane
  // and a stop line before it (once a named street)
  const spots: Record<string, number[][]> = { zebra: [], plate: [], cafe: [], auto: [], cart: [], car: [], pole: poles.map(p => [Math.round(p.x), Math.round(p.z)]) };   // (where things are: for checking)
  const plateMats = new Map<string, THREE.MeshBasicMaterial>(), plated: { name: string; x: number; z: number }[] = [], zebraed = new Set<string>();
  const plateMat = (name: string) => { let m = plateMats.get(name); if (!m) plateMats.set(name, m = new THREE.MeshBasicMaterial({ map: plateTexture(name) })); return m; };
  for (const E of ends) {
    if (due()) yield;
    const o = crossing(E.x + E.dx * 2, E.z + E.dz * 2, E.dx, E.dz, 3, E.ri);
    if (!o) continue;
    const ux = -E.dx, uz = -E.dz, nx = -uz, nz = ux;   // u: into the lane, away from the junction
    const c = cellAt(E.x, E.z);
    if (E.name && o.half >= 4 && !zebraed.has(E.name)) {
      zebraed.add(E.name);
      // the crossing: 2.5 m deep, starting a metre and a half inside the lane from the bigger road's edge
      const vx = o.bx - o.ax, vz = o.bz - o.az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((E.x - o.ax) * vx + (E.z - o.az) * vz) / L2));
      const gap = o.half - Math.hypot(o.ax + vx * t - E.x, o.az + vz * t - E.z);
      const back = Math.max(0, gap) + 1.5;
      const cx = E.x + ux * back, cz = E.z + uz * back, y = g.groundAt(cx, cz) + ROAD + 0.014, G = cellAt(cx, cz).flat;
      const rect = (a0: number, a1: number, b0: number, b1: number) => {
        const p = (a: number, b: number) => G.v(cx + ux * a + nx * b, y, cz + uz * a + nz * b, WHITE);
        G.quad(p(a0, b0), p(a1, b0), p(a1, b1), p(a0, b1));
      };
      spots.zebra.push([Math.round(cx), Math.round(cz)]);
      for (let b = -E.w / 2 + 0.3; b + 0.45 <= E.w / 2 - 0.2; b += 0.9) rect(0, 2.5, b, b + 0.45);
      rect(3.4, 3.7, -E.w / 2 + 0.3, E.w / 2 - 0.3);   // the stop line
    }
    // the name plate: on the nearest wall facing the corner (a named street, not twice within 60 m)
    if (!E.name || plated.some(q => q.name === E.name && Math.hypot(q.x - E.x, q.z - E.z) < 60)) continue;
    plated.push({ name: E.name, x: E.x, z: E.z });
    let best: { x: number; z: number; nx: number; nz: number; y: number; d: number } | null = null;
    for (const h of along) {
      let a2 = 0; for (let k = 0; k < h.p.length; k++) { const a = h.p[k], b = h.p[(k + 1) % h.p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
      for (let k = 0; k < h.p.length; k++) {
        let a = h.p[k], b = h.p[(k + 1) % h.p.length]; if (a2 < 0) [a, b] = [b, a];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue;
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, wnx = (b[1] - a[1]) / L, wnz = -(b[0] - a[0]) / L, dd = Math.hypot(mx - (E.x + ux * 6), mz - (E.z + uz * 6));
        if ((wnx * nx + wnz * nz) ** 2 < 0.5 || dd > 14) continue;   // a wall facing across the lane
        if (!best || dd < best.d) best = { x: mx, z: mz, nx: wnx, nz: wnz, y: h.base + 2.9, d: dd };
      }
    }
    if (best) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), plateMat(E.name));
      pm.position.set(best.x + best.nx * 0.1, best.y, best.z + best.nz * 0.1); pm.rotation.y = Math.atan2(best.nx, best.nz); c.plates.push(pm); spots.plate.push([Math.round(best.x), Math.round(best.z)]);
    }
  }

  // soft shade where the houses meet the ground, and under their eaves on the walls that face the street
  for (const h of along) {
    if (due()) yield;
    if (h.top - h.base < 2.4) continue;
    let a2 = 0; for (let k = 0; k < h.p.length; k++) { const a = h.p[k], b = h.p[(k + 1) % h.p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
    for (let k = 0; k < h.p.length; k++) {
      let a = h.p[k], b = h.p[(k + 1) % h.p.length]; if (a2 < 0) [a, b] = [b, a];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.2) continue;
      const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const dS = distToStreet(mx + nx, mz + nz); if (dS > 12) continue;
      if (!free(mx + nx * 0.8, mz + nz * 0.8)) continue;   // against a neighbour's wall: nothing to shade
      const c = cellAt(mx, mz), G = c.ao;
      const surf = (x: number, z: number) => { const ds = distToStreet(x, z); return (ds > -0.2 && ds < PAVE + 0.1 ? g.groundAt(x, z) + ROAD + KERB : g.heightAt(x, z) + 0.12) + 0.03; };
      const W = 1.1, ya = surf(a[0] + nx * 0.3, a[1] + nz * 0.3), yb = surf(b[0] + nx * 0.3, b[1] + nz * 0.3);
      G.quad(G.v(a[0] + nx * 0.02, ya, a[1] + nz * 0.02, BLACK, 0.42), G.v(b[0] + nx * 0.02, yb, b[1] + nz * 0.02, BLACK, 0.42), G.v(b[0] + nx * W, yb, b[1] + nz * W, BLACK, 0), G.v(a[0] + nx * W, ya, a[1] + nz * W, BLACK, 0));
      // (under the eaves: areas/highDetail.ts, on every wall)
    }
  }

  // a town centre: shops on the ground floors that face the street. Each bay of 3.5-4.5 m: the open front (a dark room
  // with a counter) or a rolled-down shutter, a striped canvas awning over it, and a signboard above
  if (opts.shops) {
    const AWN = [0x2f7a4a, 0xb8282a, 0x1f4f8a, 0xe0a020, 0x6a2a6a, 0x2a8a8a], STRIPE = col(0xf4f0e6);
    for (const h of along) {
      if (due()) yield;
      if (h.quarter || h.top - h.base < 5.5 || rideHouse(h.p)) continue;
      let a2 = 0; for (let k = 0; k < h.p.length; k++) { const a = h.p[k], b = h.p[(k + 1) % h.p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
      for (let k = 0; k < h.p.length; k++) {
        let a = h.p[k], b = h.p[(k + 1) % h.p.length]; if (a2 < 0) [a, b] = [b, a];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4) continue;
        const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        const fd = distToStreet(mx + nx * 0.3, mz + nz * 0.3, 12); if (fd > 7 || fd < 0 || !free(mx + nx * 1.2, mz + nz * 1.2)) continue;   // (a wall facing the street within a few metres, open ground in front)
        { const sx = mx + nx * (fd + 1), sz = mz + nz * (fd + 1); if (distToStreet(sx, sz, 12) > fd) continue; }   // (and it faces the street, not away from it)
        const n = Math.max(1, Math.round((L - 0.8) / 4)), bw = (L - 0.8) / n, y0 = h.base;
        for (let i = 0; i < n; i++) {
          if (rnd() < 0.15) continue;   // (here and there a plain wall)
          const t0 = 0.4 + i * bw + 0.15, t1 = 0.4 + (i + 1) * bw - 0.15, P = (t: number, out: number, y: number): [number, number, number] => [a[0] + ux * t + nx * out, y0 + y, a[1] + uz * t + nz * out];
          const c = cellAt(a[0] + ux * (t0 + t1) / 2, a[1] + uz * (t0 + t1) / 2), G = c.solid;
          const q = (p0: number[], p1: number[], p2: number[], p3: number[], cl: THREE.Color) => G.quad(G.v(p0[0], p0[1], p0[2], cl), G.v(p1[0], p1[1], p1[2], cl), G.v(p2[0], p2[1], p2[2], cl), G.v(p3[0], p3[1], p3[2], cl));
          const shut = rnd() < 0.25;
          // the front: a dark room with a lit back, a counter across it; or a rolled-down grey shutter
          q(P(t0, 0.03, 0.05), P(t1, 0.03, 0.05), P(t1, 0.03, 2.6), P(t0, 0.03, 2.6), shut ? col(0x8c9096) : col(0x2a2420));
          if (shut && !PHONE) { for (let y = 0.35; y < 2.6; y += 0.3) q(P(t0, 0.04, y), P(t1, 0.04, y), P(t1, 0.04, y + 0.04), P(t0, 0.04, y + 0.04), col(0x6c7076)); }
          else {
            q(P(t0 + 0.3, 0.04, 1.1), P(t1 - 0.3, 0.04, 1.1), P(t1 - 0.3, 0.04, 2.2), P(t0 + 0.3, 0.04, 2.2), col(0x8a6a3a));   // shelves of goods at the back
            if (!PHONE) for (let y = 1.4; y < 2.2; y += 0.35) q(P(t0 + 0.3, 0.05, y), P(t1 - 0.3, 0.05, y), P(t1 - 0.3, 0.05, y + 0.05), P(t0 + 0.3, 0.05, y + 0.05), col(0xd8c8a0));
            const cc = col(0x6a4a2a);   // the counter
            q(P(t0, 0.75, 0.05), P(t1, 0.75, 0.05), P(t1, 0.75, 0.95), P(t0, 0.75, 0.95), cc); q(P(t0, 0.03, 0.95), P(t1, 0.03, 0.95), P(t1, 0.75, 0.95), P(t0, 0.75, 0.95), col(0x8a6a4a));
          }
          // the awning: striped canvas sloping out over the pavement, with a hanging valance
          const aw = col(AWN[Math.floor(rnd() * AWN.length)]), out = 1.3, hi = 2.95, lo = 2.55, S = Math.max(2, Math.round((t1 - t0) / (PHONE ? 0.9 : 0.45)));   // (phones: broader stripes, half the pieces)
          for (let s2 = 0; s2 < S; s2++) {
            const ta = t0 - 0.1 + (t1 - t0 + 0.2) * s2 / S, tb = t0 - 0.1 + (t1 - t0 + 0.2) * (s2 + 1) / S, cl = s2 % 2 ? STRIPE : aw;
            q(P(ta, 0.02, hi), P(tb, 0.02, hi), P(tb, out, lo), P(ta, out, lo), cl);
            q(P(ta, out, lo), P(tb, out, lo), P(tb, out, lo - 0.25), P(ta, out, lo - 0.25), cl);
          }
          // the signboard (its own texture: a board from the atlas)
          const si = Math.floor(rnd() * 32), u0 = (si % 2) * 0.5, v1 = 1 - Math.floor(si / 2) / 16, v0 = v1 - 1 / 16, SG = c.signs;
          const s0 = P(t0, 0.06, 3.05), s1 = P(t1, 0.06, 3.05), s3 = P(t1, 0.06, 3.05 + Math.min(0.7, (t1 - t0) / 4.2)), s4 = P(t0, 0.06, 3.05 + Math.min(0.7, (t1 - t0) / 4.2));
          // (seen from the street, the wall runs from t1 on the left to t0 on the right: the text reads that way)
          SG.quad(SG.v(s0[0], s0[1], s0[2], TINT, 1, u0 + 0.5, v0), SG.v(s1[0], s1[1], s1[2], TINT, 1, u0, v0), SG.v(s3[0], s3[1], s3[2], TINT, 1, u0, v1), SG.v(s4[0], s4[1], s4[2], TINT, 1, u0 + 0.5, v1));
        }
      }
    }
  }

  // (the roofs' ridge tiles and the walls' weathering, seen from above: areas/highDetail.ts, for every house round here)

  // things in the street, sparingly
  const SCOOTER = (() => {   // a scooter, facing +x: wheels, floorboard, body, leg shield, seat, handlebar, headlamp
    const parts: [THREE.BufferGeometry, number | 'body'][] = [
      [new THREE.CylinderGeometry(0.21, 0.21, 0.1, 10).rotateX(Math.PI / 2).translate(0.52, 0.21, 0), 0x1c1c1e],
      [new THREE.CylinderGeometry(0.21, 0.21, 0.1, 10).rotateX(Math.PI / 2).translate(-0.5, 0.21, 0), 0x1c1c1e],
      [new THREE.BoxGeometry(0.6, 0.08, 0.34).translate(0.05, 0.3, 0), 0x2a2a2c],
      [new THREE.BoxGeometry(0.62, 0.36, 0.36).translate(-0.42, 0.52, 0), 'body'],
      [new THREE.BoxGeometry(0.12, 0.62, 0.4).translate(0.4, 0.62, 0).rotateZ(-0.12), 'body'],
      [new THREE.BoxGeometry(0.62, 0.1, 0.3).translate(-0.38, 0.76, 0), 0x241e1a],
      [new THREE.BoxGeometry(0.08, 0.06, 0.62).translate(0.5, 1.02, 0), 0x2a2a2c],
      [new THREE.BoxGeometry(0.08, 0.1, 0.14).translate(0.56, 0.92, 0), 0xf4f0dc],
    ];
    return parts;
  })();
  const KERB_STAND = new THREE.Matrix4().makeRotationX(-0.14).scale(new THREE.Vector3(KERB_BIKE, KERB_BIKE, KERB_BIKE));   // (leaning on its side stand)
  const SCOOT_COLS = [0xb8282a, 0xf0efea, 0x1f1f22, 0x2a4f8a, 0x8a8f96, 0x7a1f2a, 0x3f6f4a];
  const BIN = new THREE.CylinderGeometry(0.28, 0.25, 0.78, 10).translate(0, 0.39, 0), LID = new THREE.CylinderGeometry(0.3, 0.3, 0.06, 10).translate(0, 0.8, 0);
  const POT = new THREE.CylinderGeometry(0.24, 0.17, 0.4, 8).translate(0, 0.2, 0), LEAVES = new THREE.IcosahedronGeometry(0.42, 0).translate(0, 0.72, 0);
  const AUTO = autoParts();
  // a hand-cart: a wooden bed on two big wheels, legs at the front, handles behind, a heap of fruit or veg on it
  const CART: [THREE.BufferGeometry, number][] = [
    [new THREE.BoxGeometry(1.8, 0.1, 0.95).translate(0, 0.85, 0), 0x8a5a2a],
    [new THREE.BoxGeometry(1.8, 0.14, 0.05).translate(0, 0.95, 0.46), 0x6a4420], [new THREE.BoxGeometry(1.8, 0.14, 0.05).translate(0, 0.95, -0.46), 0x6a4420],
    [new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12).rotateX(Math.PI / 2).translate(-0.25, 0.38, 0.52), 0x3a2a1a],
    [new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12).rotateX(Math.PI / 2).translate(-0.25, 0.38, -0.52), 0x3a2a1a],
    [new THREE.BoxGeometry(0.06, 0.8, 0.06).translate(0.82, 0.4, 0.4), 0x6a4420], [new THREE.BoxGeometry(0.06, 0.8, 0.06).translate(0.82, 0.4, -0.4), 0x6a4420],
    [new THREE.BoxGeometry(0.6, 0.05, 0.05).translate(-1.15, 0.85, 0.4), 0x6a4420], [new THREE.BoxGeometry(0.6, 0.05, 0.05).translate(-1.15, 0.85, -0.4), 0x6a4420],
  ];
  const FRUIT = [0xf08a1c, 0x3f8a2e, 0xf2d23a, 0xc8282a, 0x7a3a8a, 0x8ac83a], LUMP = new THREE.IcosahedronGeometry(0.17, 0);
  const UMBR = new THREE.ConeGeometry(0.95, 0.35, 8, 1, true).translate(0, 2.25, 0), STICK = new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5).translate(0.3, 1.55, 0);
  // a car parked along the kerb, facing +x: body, dark glass, roof, wheels (from above: a coloured block with its roof and glass)
  const CAR: [THREE.BufferGeometry, number | 'body'][] = [
    [new THREE.BoxGeometry(4.1, 0.7, 1.7).translate(0, 0.62, 0), 'body'], [new THREE.BoxGeometry(2.2, 0.55, 1.52).translate(-0.2, 1.24, 0), 0x26303a],
    [new THREE.BoxGeometry(1.9, 0.07, 1.46).translate(-0.25, 1.53, 0), 'body'],
    ...[[1.35, 0.78], [1.35, -0.78], [-1.35, 0.78], [-1.35, -0.78]].map(([wx, wz]) => [new THREE.BoxGeometry(0.62, 0.56, 0.22).translate(wx, 0.3, wz), 0x18181a] as [THREE.BufferGeometry, number]),
  ];
  const CAR_COLS = [0xf2f2f0, 0xf2f2f0, 0xb8bcc2, 0x8a8f96, 0xb8282a, 0x1f2a44, 0x1c1c1e, 0x7a1f2a, 0x2a5a8a];
  const CLEAR_CARS = CLEAR ? (['swift', 'alto', 'wagonr', 'i20', 'creta', 'innova'] as const).map(k => carParts(SPECS[k], 0.31, true)) : null;
  const carAt = (x: number, y: number, z: number, yaw: number) => { const c = cellAt(x, z), m = place(x, y, z, yaw), body = CAR_COLS[Math.floor(rnd() * CAR_COLS.length)]; for (const [geo, hex] of CLEAR_CARS ? CLEAR_CARS[(spots.car.length * 7 + Math.abs(Math.round(x))) % CLEAR_CARS.length] : CAR) c.parts.push(painted(geo.clone(), hex === 'body' ? body : hex, m)); spots.car.push([Math.round(x), Math.round(z)]); };
  const autoAt = (x: number, y: number, z: number, yaw: number) => { const c = cellAt(x, z), m = place(x, y, z, yaw); for (const [geo, hex] of AUTO) c.parts.push(painted(geo.clone(), hex, m)); spots.auto.push([Math.round(x), Math.round(z)]); };
  const cartAt = (x: number, y: number, z: number, yaw: number) => {
    const c = cellAt(x, z), m = place(x, y, z, yaw); for (const [geo, hex] of CART) c.parts.push(painted(geo.clone(), hex, m)); spots.cart.push([Math.round(x), Math.round(z)]);
    const n = PHONE ? 4 : 8, tone = Math.floor(rnd() * FRUIT.length);
    for (let k = 0; k < n; k++) c.parts.push(painted(LUMP.clone().translate(-0.7 + 1.4 * ((k + 0.5) / n), 1.02 + (k % 2) * 0.12, (rnd() - 0.5) * 0.5), FRUIT[(tone + (k % 3 === 0 ? 1 : 0)) % FRUIT.length], m));
    if (rnd() < 0.5) c.parts.push(painted(STICK.clone(), 0x6a6a6a, m), painted(UMBR.clone().translate(0.3, 0, 0), [0xd8402a, 0x2f7a4a, 0x1f4f8a, 0xf2c230][Math.floor(rnd() * 4)], m));
  };
  let autos = 0, carts = 0, cars = 0;
  let bins = 0, pots = 0;
  const want = PHONE ? 0.5 : 1, km = pilot.reduce((s2, p) => { for (let i = 1; i < p.line.length; i++) s2 += Math.hypot(p.line[i][0] - p.line[i - 1][0], p.line[i][1] - p.line[i - 1][1]); return s2; }, 0) / 1000;
  const BINS = Math.max(3, Math.round(6 * km)), POTS = 16 * km * want, CAFES = Math.max(1, Math.round(km));   // (as many as the pilot street had, a kilometre for a kilometre)
  for (const K of kerbLines) {
    let acc = rnd() * 9;
    for (let i = 1; i < K.length; i++) {
      if (due()) yield;
      acc += Math.hypot(K[i].x - K[i - 1].x, K[i].z - K[i - 1].z); if (acc < 8.5) continue; acc = 0;
      const F = K[i]; if (!F.on || !K[i - 1].on || !K[Math.min(K.length - 1, i + 1)].on) continue;
      const r = rnd();
      if (r < 0.3 * want) {   // a scooter parked on the road at an angle to the kerb, its back wheel to the gutter
        const off = F.e - 0.75, x = F.x + F.nx * off * F.s, z = F.z + F.nz * off * F.s, c = cellAt(x, z);
        const ox = -F.nx * F.s, oz = -F.nz * F.s, yaw = Math.atan2(-oz, ox) + 0.5 + rnd() * 0.25;   // nose out to the road, turned a little along it
        const m = place(x, F.y, z, yaw), body = SCOOT_COLS[Math.floor(rnd() * SCOOT_COLS.length)];
        if (kerb) c.scoots.push(m.multiply(KERB_STAND)); else for (const [geo, hex] of SCOOTER) c.parts.push(painted(geo.clone(), hex === 'body' ? body : hex, m));
      } else if (r < 0.36 && bins < BINS) {   // a municipal bin at the back of the pavement
        const off = F.e + PAVE - 0.4, x = F.x + F.nx * off * F.s, z = F.z + F.nz * off * F.s, c = cellAt(x, z), m = place(x, F.y + KERB, z, 0);
        c.parts.push(painted(BIN.clone(), 0x2f6b3a, m), painted(LID.clone(), 0x24442a, m)); bins++;
      } else if (r < 0.46 && pots < POTS) {   // a pot plant by the wall
        const off = F.e + PAVE - 0.35, x = F.x + F.nx * off * F.s, z = F.z + F.nz * off * F.s, c = cellAt(x, z), m = place(x, F.y + KERB, z, rnd() * 6);
        c.parts.push(painted(POT.clone(), 0xa4573c, m), painted(LEAVES.clone(), rnd() < 0.5 ? 0x3f7a2e : 0x4f8a34, m)); pots++;
      }
      // cars parked along the kerb, on streets with room for them (two lanes: 6 m or more), not across a side street's mouth
      let parked = false;
      if (F.e >= 2.9 && r >= 0.46 && r < 0.46 + 0.2 * want && cars < 40 * want) {
        const off = F.e - 1.05, x = F.x + F.nx * off * F.s, z = F.z + F.nz * off * F.s;
        if (!crossing(x + F.dx * 2.6, z + F.dz * 2.6, F.dx, F.dz, 1.5) && !crossing(x - F.dx * 2.6, z - F.dz * 2.6, F.dx, F.dz, 1.5)) { carAt(x, F.y, z, Math.atan2(-F.dz, F.dx) + (rnd() < 0.5 ? 0 : Math.PI)); cars++; parked = true; }
      }
      // a town centre: autos parked along the kerb (by the market, a row of them waiting), and hand-carts on the pavement
      if (opts.shops && r >= 0.3 * want && !parked) {
        const mk = opts.market, byMarket = !!mk && Math.hypot(F.x - mk.x, F.z - mk.z) < 140, r2 = rnd(), along = Math.atan2(-F.dz, F.dx) + (rnd() < 0.5 ? 0 : Math.PI);
        if (r2 < (byMarket ? 0.3 : 0.06) * want && autos < 24 * want && spots.auto.every(([qx, qz]) => Math.hypot(qx - F.x, qz - F.z) > (byMarket ? 45 : 30)) && spots.car.every(([qx, qz]) => Math.hypot(qx - F.x, qz - F.z) > 7)) {   // (a stand of autos now and then, not a queue the length of the street)
          const n = byMarket ? 2 + Math.floor(rnd() * 2) : 1, off = F.e - 0.8, fwd = Math.atan2(-F.dz, F.dx);
          for (let k = 0; k < n; k++) { const x = F.x + F.nx * off * F.s + F.dx * k * 2.9, z = F.z + F.nz * off * F.s + F.dz * k * 2.9; if (crossing(x, z, F.dx, F.dz, 1.5)) break; autoAt(x, F.y, z, fwd); autos++; }
        } else if (r2 < (byMarket ? 0.65 : 0.11) * want && carts < 30 * want) {
          const off = F.e + KTOP + 0.6, x = F.x + F.nx * off * F.s, z = F.z + F.nz * off * F.s; cartAt(x, F.y + KERB, z, along); carts++;
        }
      }
      // café tables under umbrellas: here and there (150 m apart at least), where there is open ground in front of the houses
      if (spots.cafe.length < CAFES && i > K.length * 0.3 && spots.cafe.every(([qx, qz]) => Math.hypot(qx - F.x, qz - F.z) > 150) && rnd() < 0.5) {
        const off = F.e + PAVE + 2.4, ok = [-3, 0, 3].every(t => { const x = F.x + F.nx * off * F.s + F.dx * t, z = F.z + F.nz * off * F.s + F.dz * t; return free(x, z) && free(x + F.nx * F.s * 1.5, z + F.nz * F.s * 1.5); });
        if (ok) {
          spots.cafe.push([Math.round(F.x), Math.round(F.z)]);
          const UMB = [0xd8402a, 0xf2c230, 0x2f7a4a];
          for (let k = -1; k <= 1; k++) {
            const x = F.x + F.nx * off * F.s + F.dx * k * 2.6, z = F.z + F.nz * off * F.s + F.dz * k * 2.6, y = g.heightAt(x, z) + 0.12, c = cellAt(x, z), m = place(x, y, z, rnd());
            c.parts.push(painted(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12).translate(0, 0.74, 0), 0xf2efe6, m),
              painted(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6).translate(0, 1.15, 0), 0x6a6a6a, m),
              painted(new THREE.ConeGeometry(1.15, 0.42, 8, 1, true).translate(0, 2.3, 0), UMB[(k + 1) % 3], m));
            for (const s2 of [-1, 1]) {
              const cm = place(x + Math.cos(s2) * 0.7 * s2, y, z + Math.sin(s2) * 0.7 * s2, rnd() * 6);
              c.parts.push(painted(new THREE.BoxGeometry(0.4, 0.04, 0.4).translate(0, 0.45, 0), 0x2a2a2c, cm), painted(new THREE.BoxGeometry(0.4, 0.42, 0.04).translate(0, 0.66, -0.18), 0x2a2a2c, cm),
                painted(new THREE.BoxGeometry(0.04, 0.45, 0.04).translate(0, 0.22, 0), 0x2a2a2c, cm));
            }
          }
        }
      }
    }
  }

  // the squares: each its own meshes, shown near the child only
  const paveMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: paverTexture() });
  const signMat = opts.shops ? new THREE.MeshLambertMaterial({ map: signTexture(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) : null;
  const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const aoMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  for (const [k, c] of cells) {
    if (due()) yield;
    const q = square(k, c), cg = q.cg, [cx, cz] = cg.userData.at as [number, number];
    const solid = [c.solid.empty ? null : c.solid.build(), ...c.parts].filter(Boolean) as THREE.BufferGeometry[];
    for (const s of solid) if (!s.attributes.normal) s.computeVertexNormals();
    if (solid.length) { const m = new THREE.Mesh(mergeGeometries(solid.map(s => s.index ? s.toNonIndexed() : s))!, solidMat); m.castShadow = m.receiveShadow = true; cg.add(m); }
    if (!c.pave.empty) { const m = new THREE.Mesh(c.pave.build(), paveMat); m.receiveShadow = true; cg.add(m); }
    if (signMat && !c.signs.empty) { const sg = c.signs.build(); sg.deleteAttribute('color'); const m = new THREE.Mesh(sg, signMat); m.receiveShadow = true; cg.add(m); }
    if (!c.flat.empty) { const m = new THREE.Mesh(c.flat.build(), flatMat); m.receiveShadow = true; cg.add(m); }
    if (!c.ao.empty) { const m = new THREE.Mesh(c.ao.build(), aoMat); m.renderOrder = 6; cg.add(m); }
    if (q.early) { cg.remove(q.early); q.early.geometry.dispose(); q.early = null; }
    const fine = cg.userData.fine as THREE.Object3D[];
    for (const p of c.plates) { cg.add(p); fine.push(p); }
    if (kerb && c.scoots.length) for (const m of kerb.parkedScooters(c.scoots, Math.abs(Math.round(cx / CELL - 0.5) * 3 + Math.round(cz / CELL - 0.5)))) { m.castShadow = true; cg.add(m); }   // (one kind to a square: two draws)
  }
  group.userData.spots = spots;
}
