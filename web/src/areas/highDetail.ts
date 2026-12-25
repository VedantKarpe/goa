// The high view (?detail=street, with the street detail): what the reel's camera, 60-150 m up and looking down, makes out
// of a quarter's buildings, on every building of the area (not only those along the detailed streets):
//  - tiled roofs: ridge, hip and verge tiles bedded in white lime, the eave's edge, monsoon moss darkening the slopes
//    towards the eaves, and patches of black and green on the old tiles
//  - flat roofs: a coping along the parapet, shade inside it, water stains, and on the houses' roofs an AC unit or two,
//    a second black water tank, a dish, now and then solar panels
//  - the walls: a sill under each upper window and a hood over it, a cornice at each floor and along the top, as the
//    walls' own painted windows have them (the modern blocks: their floor bands and sills)
//  - the ground: soft shade at the foot of every wall, under the eaves, damp bands and streaks down the walls, and
//    trees in the backyards
// All on the buildings' real outlines and heights; the windows' ledges sit where the walls' texture draws the windows.
// Built a few milliseconds a frame, in squares drawn out to the edge of the high view (areas/streetDetail.ts: reach).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, pts, inPoly, type PanjimData, type Ground } from '../world/data';
import { roofRise, type Building } from '../world/buildings';
import { CLEAR } from '../world/look';
import type { RoofRect } from '../world/roofs';
import { BAY } from '../world/facade';
import { rideHouse } from '../entities/rideFlag';
import { room, slicer } from '../world/slice';
import { Geo, PHONE, painted, reach, type StreetDetail } from './streetDetail';

const CELL = 120;   // (big squares: few draw calls, and the high view sees far anyway)
type P2 = [number, number];
type V3 = [number, number, number];
const col = (hex: number) => new THREE.Color(hex);
const NEWTILE = col(0xc8452e), PROOF = col(0xf4f2ec), PROOF_RED = col(0x9a4a36), DRUM = 0x2a5fb0, BLACK = col(0x000000), LEDGE = col(0xf4f0e6), MOSS = col(0x26301a), SOOT = col(0x231d18), STAIN = col(0x34322e), COPING = col(0xeeeae0);
const TRIMS = [0x2a5fb0, 0x2f7a4a, 0x7a2a2a, 0x3a3a3a];
interface Cell { solid: Geo; ao: Geo; over: Geo; parts: THREE.BufferGeometry[] }

/** The high view's detail on the buildings `mine` picks (and trees in the yards within `yards`; `keep`: only where true). */
export function buildHighDetail(d: PanjimData, g: Ground, houses: Building[], free: (x: number, z: number) => boolean, mine: (h: Building) => boolean, seed0: number,
  yards: { x: number; z: number; R: number; keep?: (x: number, z: number) => boolean }): StreetDetail {
  const group = new THREE.Group(); group.name = 'high detail';
  const groups: THREE.Group[] = [], it = highSteps(d, g, houses, free, mine, seed0, yards, group, groups);
  let done = false;
  return {
    group, get done() { return done; },
    near(px, pz, build = true) {
      if (!done && build) room.near = performance.now(); if (!done && build && room.credit > 0) done = !!it.next().done;
      const R = reach(130) + CELL * 0.4;
      for (const c of groups) { const [x, z] = c.userData.at as [number, number]; c.visible = Math.hypot(x - px, z - pz) < R; }
    },
  };
}

function* highSteps(d: PanjimData, g: Ground, houses: Building[], free: (x: number, z: number) => boolean, mine: (h: Building) => boolean, seed0: number,
  yards: { x: number; z: number; R: number; keep?: (x: number, z: number) => boolean }, group: THREE.Group, groups: THREE.Group[]): Generator<void, void> {
  const due = slicer(3);
  const cells = new Map<string, Cell>();
  const cellAt = (x: number, z: number) => {
    const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = cells.get(k);
    if (!c) cells.set(k, c = { solid: new Geo(), ao: new Geo(true), over: new Geo(true), parts: [] });
    return c;
  };
  let seed = seed0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  yield;
  const list: Building[] = [];
  for (let i = 0; i < houses.length; i++) { if ((i & 2047) === 2047 && due()) yield; if (houses[i].form !== undefined && mine(houses[i])) list.push(houses[i]); }   // (not the solid blocks standing in for landmarks and walls)
  if (!list.length) return;
  const bb = list.reduce((m, h) => [Math.min(m[0], h.bb[0]), Math.min(m[1], h.bb[1]), Math.max(m[2], h.bb[2]), Math.max(m[3], h.bb[3])], [1e9, 1e9, -1e9, -1e9]);
  bb[0] = Math.min(bb[0], yards.x - yards.R); bb[1] = Math.min(bb[1], yards.z - yards.R); bb[2] = Math.max(bb[2], yards.x + yards.R); bb[3] = Math.max(bb[3], yards.z + yards.R);
  // the roads round here, by 20 m square (as drawn: their drawn width), for how far a spot is from the nearest road's edge
  const gk = (x: number, z: number) => (x + 4096) * 8192 + z + 4096;
  const rGrid = new Map<number, [number, number, number, number, number][]>();
  for (let ri = 0; ri < d.r.length; ri++) {
    if ((ri & 255) === 255 && due()) yield;
    const [f, w0, , , , , dw] = d.r[ri], half = (dw ?? w0) / 2, q = pts(f);
    for (let i = 1; i < q.length; i++) {
      const ax = q[i - 1][0] * T, az = q[i - 1][1] * T, bx = q[i][0] * T, bz = q[i][1] * T;
      if (Math.max(ax, bx) < bb[0] - 30 || Math.min(ax, bx) > bb[2] + 30 || Math.max(az, bz) < bb[1] - 30 || Math.min(az, bz) > bb[3] + 30) continue;
      const r = half + 12;
      for (let x = Math.floor((Math.min(ax, bx) - r) / 20); x <= Math.floor((Math.max(ax, bx) + r) / 20); x++) for (let z = Math.floor((Math.min(az, bz) - r) / 20); z <= Math.floor((Math.max(az, bz) + r) / 20); z++) {
        let a = rGrid.get(gk(x, z)); if (!a) rGrid.set(gk(x, z), a = []); a.push([ax, az, bx, bz, half]);
      }
    }
  }
  /** How far from the nearest road's edge (negative: on it); no further than 12 m is looked at. */
  const roadDist = (x: number, z: number) => {
    let best = 12;
    for (const [ax, az, bx, bz, hw] of rGrid.get(gk(Math.floor(x / 20), Math.floor(z / 20))) ?? []) {
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z) - hw);
    }
    return best;
  };
  const V = (x: number, y: number, z: number): V3 => [x, y, z];
  const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ups = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const place = (x: number, y: number, z: number, yaw: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(ups, yaw), one);

  // ---- tiled roofs ----
  const CAP = new THREE.BoxGeometry(1, 0.17, 0.34), LIME = new THREE.BoxGeometry(1, 0.06, 0.5), X = new THREE.Vector3(1, 0, 0);
  const capRun = (c: Cell, a: V3, b: V3, tile: number): void => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), L = dir.length(); if (L < 0.3) return;
    const q = new THREE.Quaternion().setFromUnitVectors(X, dir.divideScalar(L)), mid = A.add(B).multiplyScalar(0.5);
    c.parts.push(painted(CAP.clone().translate(0, 0.1, 0), tile, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(L + 0.2, 1, 1))));
    c.parts.push(painted(LIME.clone().translate(0, 0.03, 0), 0xe4dccb, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(L + 0.1, 1, 1))));
  };
  /** One slope: its eave from e0 to e1, rising to the ridge r0..r1 (one point for a hip end). */
  let age = 0;   // (this roof's: 0 new tiles, 1 old and blackened by forty monsoons)
  const slope = (c: Cell, e0: V3, e1: V3, r0: V3, r1: V3, edge: THREE.Color) => {
    const O = c.over, S = c.solid, up = 0.05;
    // the eave's edge (the tiles' thickness, dark)
    S.quad(S.v(e0[0], e0[1], e0[2], edge), S.v(e1[0], e1[1], e1[2], edge), S.v(e1[0], e1[1] - 0.16, e1[2], edge), S.v(e0[0], e0[1] - 0.16, e0[2], edge));
    // an old roof's tiles blackened all over (more towards the eaves)
    if (age > 0.15) O.quad(O.v(e0[0], e0[1] + up, e0[2], SOOT, age * 0.75), O.v(e1[0], e1[1] + up, e1[2], SOOT, age * 0.75), O.v(r1[0], r1[1] + up, r1[2], SOOT, age * 0.45), O.v(r0[0], r0[1] + up, r0[2], SOOT, age * 0.45));
    // monsoon moss and grime, darkest along the eaves where the water runs off
    const f = 0.4, a = lerp(e0, r0, f), b = lerp(e1, r1, f);
    O.quad(O.v(e0[0], e0[1] + up, e0[2], MOSS, CLEAR ? 0.36 : 0.78), O.v(e1[0], e1[1] + up, e1[2], MOSS, CLEAR ? 0.36 : 0.78), O.v(b[0], b[1] + up, b[2], MOSS, 0), O.v(a[0], a[1] + up, a[2], MOSS, 0));
    // patches of black and green on the old tiles
    const n = rnd() < 0.8 ? 1 + Math.floor(rnd() * (PHONE ? 2 : 4)) : 0;
    for (let k = 0; k < n; k++) {
      const u = 0.15 + rnd() * 0.7, v = 0.12 + rnd() * 0.5, lo = lerp(e0, e1, u), hi = lerp(r0, r1, u), p = lerp(lo, hi, v);
      const ax = new THREE.Vector3(e1[0] - e0[0], e1[1] - e0[1], e1[2] - e0[2]).normalize(), ay = new THREE.Vector3(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]).normalize();
      const fresh = !CLEAR && age > 0.4 && rnd() < 0.35;   // a patch of new tiles where the old ones broke
      const r = fresh ? 0.9 + rnd() * 1.1 : 1.0 + rnd() * 1.6, cl = fresh ? NEWTILE : rnd() < 0.55 ? SOOT : MOSS, al = fresh ? 0.45 : 0.45 + rnd() * 0.2, sx = 1 + rnd() * 0.8;
      if (fresh) {   // a strip of new tiles: a straight-edged patch running up the slope
        const hu = r * 0.6, hv = r * 1.1, P = (su: number, sv: number) => O.v(p[0] + ax.x * su + ay.x * sv, p[1] + up + ax.y * su + ay.y * sv, p[2] + ax.z * su + ay.z * sv, cl, al);
        O.quad(P(-hu, -hv), P(hu, -hv), P(hu, hv), P(-hu, hv)); continue;
      }
      const mid = O.v(p[0], p[1] + up, p[2], cl, al), ring: number[] = [];
      for (let s = 0; s < 7; s++) { const t = s / 7 * Math.PI * 2, cu = Math.cos(t) * r * sx, cv = Math.sin(t) * r; ring.push(O.v(p[0] + ax.x * cu + ay.x * cv, p[1] + up + ax.y * cu + ay.y * cv, p[2] + ax.z * cu + ay.z * cv, cl, 0)); }
      for (let s = 0; s < 7; s++) O.I.push(mid, ring[s], ring[(s + 1) % 7]);
    }
  };
  /** The caps, grime and patches of one roof over a rectangle: the same numbers buildings.ts (rectRoof) builds it from. */
  const over = (c: Cell, R: number[], y: number, _r: RoofRect | null, caps = true, tile = new THREE.Color(CLEAR ? 0x7a4434 : 0x8e3b22).offsetHSL(0, 0, (rnd() - 0.5) * 0.06).getHex(), edge = col(0x4a1c10)) => {
      const [cx, cz, ux, uz, a, b, gable] = R, vx = -uz, vz = ux, A = a + 0.65, B = b + 0.65, rise = roofRise(B);
      const P = (s: number, t: number, hh: number) => V(cx + ux * s + vx * t, y + hh, cz + uz * s + vz * t);
      if (gable) {
        caps && capRun(c, P(-A, 0, rise), P(A, 0, rise), tile);
        for (const sd of [-1, 1]) for (const td of [-1, 1]) caps && capRun(c, P(sd * A, td * B, 0), P(sd * A, 0, rise), tile);   // the verges up each gable end
        for (const td of [-1, 1]) slope(c, P(-A, td * B, 0), P(A, td * B, 0), P(-A, 0, rise), P(A, 0, rise), edge);
      } else {
        const rl = Math.max(0.01, A - B);
        caps && capRun(c, P(-rl, 0, rise), P(rl, 0, rise), tile);
        for (const sd of [-1, 1]) for (const td of [-1, 1]) caps && capRun(c, P(sd * A, td * B, 0), P(sd * rl, 0, rise), tile);
        for (const td of [-1, 1]) slope(c, P(-A, td * B, 0), P(A, td * B, 0), P(-rl, 0, rise), P(rl, 0, rise), edge);
        for (const sd of [-1, 1]) slope(c, P(sd * A, -B, 0), P(sd * A, B, 0), P(sd * rl, 0, rise), P(sd * rl, 0, rise), edge);
      }
  };
  const tiled = (h: Building, c: Cell) => {
    if (h.hips) { age = rnd() ** 1.5 * 0.6; h.hips.forEach((r, i) => over(c, [r.cx, r.cz, r.ux, r.uz, r.a, r.b, 0], h.top + i * 0.012, r)); return; }
    const R = h.roof; if (!R) return;
    age = rnd() ** 1.5 * (CLEAR ? 0.6 : 1);
    const caps = !((h.form ?? 0) & 4);   // (a landmark's roof drawn in from a many-sided outline: its hips would run across it in stripes)
    const y = h.top, tile = new THREE.Color(CLEAR ? 0x7a4434 : 0x8e3b22).offsetHSL(0, 0, (rnd() - 0.5) * 0.06).getHex(), edge = col(0x4a1c10);
    if (R.length >= 7) {   // over a rectangle: the same numbers buildings.ts (rectRoof) builds it from
      over(c, R, y, null, caps, tile, edge);
    } else if (R.length === 3) {   // a band of tiles round the eaves over an L, U or courtyard (skirtRoof: the same steps)
      const [rise, depth] = R, p = h.p; let ar = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; ar += a[0] * b[1] - b[0] * a[1]; }
      const inw = ar > 0 ? 1 : -1;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / L * inw, nz = (b[0] - a[0]) / L * inw, d0 = -0.8; let d1 = Math.min(depth, L * 0.5);
        const ok = (dd: number) => [0.08, 0.5, 0.92].every(t => inPoly(p, a[0] + (b[0] - a[0]) * t + nx * dd, a[1] + (b[1] - a[1]) * t + nz * dd));
        while (d1 > 0.6 && !ok(d1)) d1 *= 0.5;
        if (!inPoly(p, (a[0] + b[0]) / 2 + nx * 0.3, (a[1] + b[1]) / 2 + nz * 0.3) || L < 1.5) continue;
        const A0 = V(a[0] + nx * d0, y, a[1] + nz * d0), B0 = V(b[0] + nx * d0, y, b[1] + nz * d0), A1 = V(a[0] + nx * d1, y + rise, a[1] + nz * d1), B1 = V(b[0] + nx * d1, y + rise, b[1] + nz * d1);
        slope(c, A0, B0, A1, B1, edge);
        if (caps && p.length <= 12 && L > 3) capRun(c, A1, B1, tile);   // the top edge of the band (not on a curved outline's many short sides)
      }
    } else {   // drawn in from the outline (hipRoof): hips from each corner, the ring at the top
      const rise = R[0], n = h.p.length, cx = h.p.reduce((s, q) => s + q[0], 0) / n, cz = h.p.reduce((s, q) => s + q[1], 0) / n;
      const at = (i: number, k: number, hh: number) => V(cx + (h.p[i][0] - cx) * k, y + hh, cz + (h.p[i][1] - cz) * k);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        caps && capRun(c, at(i, 1.12, 0), at(i, 0.35, rise), tile); caps && capRun(c, at(i, 0.35, rise), at(j, 0.35, rise), tile);
        slope(c, at(i, 1.12, 0), at(j, 1.12, 0), at(i, 0.35, rise), at(j, 0.35, rise), edge);
      }
    }
  };

  // ---- flat roofs ----
  const TANK = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 10).translate(0, 0.575, 0), TLID = new THREE.CylinderGeometry(0.3, 0.3, 0.12, 8).translate(0, 1.2, 0);
  const ACU = new THREE.BoxGeometry(0.85, 0.58, 0.32).translate(0, 0.29, 0), FAN = new THREE.CylinderGeometry(0.21, 0.21, 0.02, 8).rotateX(Math.PI / 2).translate(0.12, 0.29, 0.17);
  const DPOLE = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5).translate(0, 0.45, 0), DISH = new THREE.SphereGeometry(0.42, 10, 3, 0, Math.PI * 2, 0, Math.PI / 3).rotateX(-Math.PI / 2 + 0.5).translate(0, 1.0, 0);
  const PANEL = new THREE.BoxGeometry(1.0, 0.05, 1.65).rotateZ(0.3).translate(0, 0.55, 0), PLEGS = new THREE.BoxGeometry(0.8, 0.5, 1.5).translate(0, 0.25, 0);
  // a stair-head room 2.6 x 2.8 m, 2.6 m high, its door, a slab that overhangs, and two tanks standing on it
  const STAIR = new THREE.BoxGeometry(2.6, 2.6, 2.8).translate(0, 1.3, 0), SDOOR = new THREE.BoxGeometry(0.9, 2.0, 0.04).translate(0.5, 1.0, 1.42), SLAB = new THREE.BoxGeometry(3.0, 0.14, 3.2).translate(0, 2.67, 0);
  const TANK2 = mergeGeometries([new THREE.CylinderGeometry(0.55, 0.55, 1.0, 10).translate(-0.6, 3.24, 0), new THREE.CylinderGeometry(0.55, 0.55, 1.0, 10).translate(0.6, 3.24, 0.3)])!;
  const DRUMG = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8).translate(0, 0.45, 0), POT = new THREE.CylinderGeometry(0.22, 0.16, 0.35, 6).translate(0, 0.17, 0), PLANT = new THREE.IcosahedronGeometry(0.38, 0).translate(0, 0.62, 0);
  // a washing line: two posts 3 m apart, the line, and five things hung on it
  const LINE = mergeGeometries([new THREE.BoxGeometry(0.05, 1.7, 0.05).translate(-1.5, 0.85, 0), new THREE.BoxGeometry(0.05, 1.7, 0.05).translate(1.5, 0.85, 0), new THREE.BoxGeometry(3, 0.02, 0.02).translate(0, 1.68, 0)])!;
  const CLOTH = [0, 1, 2, 3, 4].map(k => new THREE.BoxGeometry(0.42 + (k % 2) * 0.2, 0.62, 0.02).translate(-1.15 + k * 0.58, 1.36, 0));
  const WASH = [0xd8402a, 0xf2c230, 0x2a5fb0, 0xf4f2ec, 0xe06a9a, 0x2f7a4a, 0x6a2a6a];
  const flat = (h: Building, c: Cell, ring: P2[], area: number) => {
    const F = h.form ?? 0, y = h.top, ph = F & 8 ? 1.0 : 0.9, inset = F & 8 ? 0.1 : 0, n = ring.length;
    const cx = ring.reduce((s, q) => s + q[0], 0) / n, cz = ring.reduce((s, q) => s + q[1], 0) / n;
    const S = c.solid, A = c.ao;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz, nz = -ux;
      const P = (t: number, off: number, yy: number) => V(a[0] + ux * t + nx * (off - inset), yy, a[1] + uz * t + nz * (off - inset));
      const q = (G: Geo, p0: V3, p1: V3, p2: V3, p3: V3, cl: THREE.Color, al0 = 1, al1 = 1) => G.quad(G.v(...p0, cl, al0), G.v(...p1, cl, al0), G.v(...p2, cl, al1), G.v(...p3, cl, al1));
      // the coping: a pale cap along the parapet's top, a little wider than the wall, with its drip edge outside
      const yt = y + ph + 0.015;
      if (F & 4) { if (L > 1.5) q(A, P(0.2, -0.14, y + 0.03), P(L - 0.2, -0.14, y + 0.03), P(L - 0.2, -1.6, y + 0.03), P(0.2, -1.6, y + 0.03), BLACK, 0.5, 0); continue; }
      q(S, P(-0.1, 0.2, yt), P(L + 0.1, 0.2, yt), P(L + 0.1, -0.2, yt), P(-0.1, -0.2, yt), COPING);
      q(S, P(-0.1, 0.2, yt), P(L + 0.1, 0.2, yt), P(L + 0.1, 0.2, yt - 0.09), P(-0.1, 0.2, yt - 0.09), COPING);
      // shade on the roof inside the parapet
      if (L > 1.5) q(A, P(0.2, -0.14, y + 0.03), P(L - 0.2, -0.14, y + 0.03), P(L - 0.2, -1.6, y + 0.03), P(0.2, -1.6, y + 0.03), BLACK, 0.62, 0);
    }
    // the concrete's weathering: black water stains, and patches of white (or red) waterproofing painted over the cracks
    const blot = (cl: THREE.Color, al: number, r0: number, r1: number) => {
      const x = cx + (rnd() - 0.5) * (h.bb[2] - h.bb[0]) * 0.7, z = cz + (rnd() - 0.5) * (h.bb[3] - h.bb[1]) * 0.7; if (!inPoly(ring, x, z)) return;
      const r = r0 + rnd() * (r1 - r0), sx = 1 + rnd() * 0.8, ang = rnd() * 3, mid = A.v(x, y + 0.025, z, cl, al), rg: number[] = [];
      for (let s = 0; s < 8; s++) { const t = s / 8 * Math.PI * 2, u = Math.cos(t) * r * sx * (0.8 + rnd() * 0.4), v = Math.sin(t) * r * (0.8 + rnd() * 0.4); rg.push(A.v(x + u * Math.cos(ang) - v * Math.sin(ang), y + 0.025, z + u * Math.sin(ang) + v * Math.cos(ang), cl, al * 0.35)); }
      for (let s = 0; s < 8; s++) A.I.push(mid, rg[s], rg[(s + 1) % 8]);
    };
    const blots = PHONE ? 1 : 1 + Math.floor(rnd() * Math.min(4, area / 40));
    for (let k = 0; k < blots; k++) blot(STAIN, 0.42 + rnd() * 0.14, 1.2, 2.8);
    if (!CLEAR && rnd() < 0.65) { const wp = rnd() < 0.3 ? PROOF_RED : PROOF; for (let k = 0; k < (PHONE ? 1 : 2); k++) blot(wp, 0.8, 2.2, 4.6); }
    if (area < 25 || F & 4) return;
    // what stands on a house's roof besides the tank the town put there: spots clear of it (and of its stair room)
    const taken: P2[] = [];
    if (F & 32) { taken.push([cx + (ring[0][0] - cx) * 0.45, cz + (ring[0][1] - cz) * 0.45]); const q = ring[Math.floor(n / 2)]; taken.push([cx + (q[0] - cx) * 0.35, cz + (q[1] - cz) * 0.35]); }
    const spot = (r: number): P2 | null => {
      for (let tries = 0; tries < 8; tries++) {
        const q = ring[Math.floor(rnd() * n)], f = 0.35 + rnd() * 0.4, x = cx + (q[0] - cx) * f, z = cz + (q[1] - cz) * f;
        if (!inPoly(ring, x, z) || taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < r + 1.4)) continue;
        taken.push([x, z]); return [x, z];
      }
      return null;
    };
    const ang = Math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]);
    const put = (geo: THREE.BufferGeometry, hex: number, at: P2, yaw = -ang) => c.parts.push(painted(geo.clone(), hex, place(at[0], y, at[1], yaw)));
    const house = !(F & 8) && (F & 32 || area < 120);
    if (house) {
      const acs = rnd() < 0.8 ? 1 + Math.floor(rnd() * (PHONE ? 2 : 3)) : 0;
      for (let k = 0; k < acs; k++) { const s = spot(0.6); if (s) { put(ACU, 0xe2e0da, s); put(FAN, 0x3a3a3c, s); } }
      if (rnd() < 0.7) for (let k = 0; k < (rnd() < 0.4 ? 2 : 1); k++) { const s = spot(0.7); if (s) { put(TANK, 0x1c1c1e, s); put(TLID, 0x2c2c2e, s); } }
      if (rnd() < 0.5) { const s = spot(0.5); if (s) for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) put(DRUMG, DRUM, [s[0] + k * 0.7, s[1]]); }   // blue plastic drums
      if (rnd() < 0.25 && area > 50) { const s = spot(1.2); if (s) { put(PLEGS, 0x8a8a86, s); put(PANEL, 0x24304a, s); } }
      if (rnd() < 0.45 && !PHONE) { const s = spot(1.6); if (s) { const yaw = rnd() * 3; put(LINE, 0x8a8a86, s, yaw); for (let k = 0; k < 5; k++) if (rnd() < 0.8) put(CLOTH[k], WASH[Math.floor(rnd() * WASH.length)], s, yaw); } }   // the washing on the line
      if (rnd() < 0.45) for (let k = 0; k < 4 + Math.floor(rnd() * 4); k++) { const q = ring[Math.floor(rnd() * n)], f = 0.82 + rnd() * 0.06, x = cx + (q[0] - cx) * f, z = cz + (q[1] - cz) * f; if (inPoly(ring, x, z)) { put(POT, 0xa4573c, [x, z]); put(PLANT, rnd() < 0.5 ? 0x3f7a2e : 0x4f8a34, [x, z], rnd() * 6); } }   // pot plants along the parapet
    } else {   // a block: the stair-head room with its tanks on top (unless buildings.ts gave it one), and rows of AC units
      if (!(F & 32) && area > 60) { const s = spot(1.8); if (s) { put(STAIR, 0xd8d2c4, s); put(SDOOR, 0x5a4a3a, s); put(SLAB, 0xc8c2b4, s); put(TANK2, 0x1c1c1e, s); } }
      if (rnd() < 0.6) { const s = spot(0.5); if (s) for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) put(DRUMG, DRUM, [s[0] + k * 0.7, s[1]]); }
      for (let k = 0; k < Math.min(4, 1 + Math.floor(area / 250)); k++) { const s = spot(0.7); if (s) { put(TANK, 0x1c1c1e, s); put(TLID, 0x2c2c2e, s); } }   // a tank for each few flats
      const acs = Math.min(PHONE ? 6 : 14, Math.floor(area / 45));
      for (let k = 0; k < acs; k++) { const s = spot(0.5); if (s) { put(ACU, 0xe2e0da, s); put(FAN, 0x3a3a3c, s); } }
    }
    if (rnd() < (house ? 0.3 : 0.5)) { const s = spot(0.6); if (s) { put(DPOLE, 0x9a9a96, s, rnd() * 6); put(DISH, 0xe8e6e0, s, rnd() * 6); } }
  };

  // ---- walls ----
  const facade = (h: Building, c: Cell, a: P2, ux: number, uz: number, nx: number, nz: number, L: number, modern: boolean, trim: THREE.Color) => {
    const S = c.solid, ht = h.top - h.base;
    const P = (t: number, off: number, y: number): V3 => [a[0] + ux * t + nx * off, y, a[1] + uz * t + nz * off];
    // a ledge along the wall from t0 to t1 at height y, `out` deep and `thick` high: its top and its front
    const ledge = (t0: number, t1: number, y: number, out: number, thick: number, cl: THREE.Color) => {
      if (t1 - t0 < 0.2) return;
      S.quad(S.v(...P(t0, 0.01, y), cl), S.v(...P(t1, 0.01, y), cl), S.v(...P(t1, out, y), cl), S.v(...P(t0, out, y), cl));
      S.quad(S.v(...P(t0, out, y), cl), S.v(...P(t1, out, y), cl), S.v(...P(t1, out, y - thick), cl), S.v(...P(t0, out, y - thick), cl));
    };
    const s0 = a[0] * -nz + a[1] * nx;   // where the wall's texture starts along it (buildings.ts wallUV: u = (x * -nz + z * nx) / BAY)
    ledge(-0.15, L + 0.15, h.top, 0.35, 0.42, LEDGE);   // the cornice along the top
    if (modern) {   // a modern block (facade.ts): windows every 1.9 m, floors every 3.4 m, a pale slab band at each floor
      for (let fl = 1; h.base + fl * 3.4 + 2.6 < h.top; fl++) {
        const y0 = h.base + fl * 3.4;
        ledge(0, L, y0 + 0.3, 0.14, 0.3, LEDGE);
        if (PHONE) continue;
        for (let k = Math.ceil((s0 - 0.4) / 1.9); ; k++) {
          const t0 = k * 1.9 + 0.35 - s0, t1 = k * 1.9 + 1.55 - s0; if (t1 > L - 0.1) break; if (t0 < 0.1) continue;
          ledge(t0, t1, y0 + 0.95, 0.2, 0.1, LEDGE);
        }
      }
      return;
    }
    // a house (facade.ts): a tall window in each bay of BAY metres, between 0.31 and 0.63 of the bay, from 0.39 m to 3.4 m up
    // each storey of BAY metres, a white band at the top of each storey
    for (let k = 0; h.base + k * BAY + 3.5 <= h.top + 0.1; k++) {
      const y0 = h.base + k * BAY;
      for (let m = Math.ceil(s0 / BAY - 0.3); ; m++) {
        const t0 = (m + 0.25) * BAY - s0, t1 = (m + 0.69) * BAY - s0; if (t1 > L - 0.15) break; if (t0 < 0.15) continue;
        if (k > 0) ledge(t0 - 0.1, t1 + 0.1, y0 + 0.39, 0.22, 0.12, LEDGE);   // the sill (the ground floor's is a step)
        ledge(t0 - 0.08, t1 + 0.08, y0 + 3.66, 0.26, 0.18, trim);                 // the hood over the window
      }
      if ((k + 1) * BAY < ht - 0.4) ledge(0, L, y0 + BAY - 0.02, 0.15, 0.26, LEDGE);   // the band between the floors
    }
  };
  const walls = (h: Building, c: Cell, ring: P2[], F: number) => {
    const A = c.ao, ht = h.top - h.base, trim = rnd() < 0.65 ? col(TRIMS[Math.floor(rnd() * TRIMS.length)]) : LEDGE;
    const relief = !(F & 4) && !h.quarter && ht >= 3;   // (Fontainhas' houses: the house kit has their windows)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.2) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz, nz = -ux, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (!free(mx + nx * 0.8, mz + nz * 0.8)) continue;   // against a neighbour's wall
      const rd = roadDist(mx + nx * 1.2, mz + nz * 1.2), o = 0.1;
      // soft shade on the ground at the wall's foot (not on a road or its pavement: the street detail has those)
      if (rd > 1.6) {
        const W = PHONE ? 1.3 : 1.7, ya = g.heightAt(a[0] + nx * 0.4, a[1] + nz * 0.4) + 0.12, yb = g.heightAt(b[0] + nx * 0.4, b[1] + nz * 0.4) + 0.12;
        A.quad(A.v(a[0] + nx * 0.02, ya, a[1] + nz * 0.02, BLACK, 0.65), A.v(b[0] + nx * 0.02, yb, b[1] + nz * 0.02, BLACK, 0.65), A.v(b[0] + nx * W, yb, b[1] + nz * W, BLACK, 0), A.v(a[0] + nx * W, ya, a[1] + nz * W, BLACK, 0));
      }
      if (ht < 2.4) continue;
      // under the eaves of a tiled roof
      if (F & 1) A.quad(A.v(a[0] + nx * o, h.top - 0.03, a[1] + nz * o, BLACK, 0.6), A.v(a[0] + nx * o, h.top - 2.0, a[1] + nz * o, BLACK, 0), A.v(b[0] + nx * o, h.top - 2.0, b[1] + nz * o, BLACK, 0), A.v(b[0] + nx * o, h.top - 0.03, b[1] + nz * o, BLACK, 0.6));
      // the monsoon: a damp band along the foot of the wall, streaks down from the top
      const y0 = Math.min(g.heightAt(a[0], a[1]), g.heightAt(b[0], b[1]), h.base) - 0.2;
      A.quad(A.v(a[0] + nx * o, y0, a[1] + nz * o, BLACK, 0.3), A.v(b[0] + nx * o, y0, b[1] + nz * o, BLACK, 0.3), A.v(b[0] + nx * o, h.base + 1.2, b[1] + nz * o, BLACK, 0), A.v(a[0] + nx * o, h.base + 1.2, a[1] + nz * o, BLACK, 0));
      for (let t = 0.6; t < L - 0.6; t += 1.1 + rnd() * 1.6) {
        if (rnd() < (PHONE ? 0.5 : 0.2)) continue;
        const w = 0.4 + rnd() * 0.6, len = Math.min(ht - 0.8, 2 + rnd() * 3.5), top = h.top - 0.45, al = 0.2 + rnd() * 0.14;
        const x0 = a[0] + ux * t + nx * o, z0 = a[1] + uz * t + nz * o, x1 = x0 + ux * w, z1 = z0 + uz * w;
        A.quad(A.v(x0, top, z0, BLACK, al), A.v(x0, top - len, z0, BLACK, 0), A.v(x1, top - len, z1, BLACK, 0), A.v(x1, top, z1, BLACK, al));
      }
      if (relief && L >= 2.2) facade(h, c, a, ux, uz, nx, nz, L, !!(F & 2), trim);
    }
  };

  for (const h of list) {
    if (due()) yield;
    const F = h.form ?? 0; if (h.top - h.base < 2.2) continue;
    let a2 = 0; for (let k = 0; k < h.p.length; k++) { const a = h.p[k], b = h.p[(k + 1) % h.p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
    const ring = (a2 < 0 ? [...h.p].reverse() : h.p) as P2[], c = cellAt((h.bb[0] + h.bb[2]) / 2, (h.bb[1] + h.bb[3]) / 2);
    if (!rideHouse(h.p)) walls(h, c, ring, F);   // (the ride's street has fronts of its own)
    if (F & 1) tiled(h, c);
    else flat(h, c, ring, Math.abs(a2) / 2);   // (a landmark's flat roof: only weathered, nothing put on it)
  }

  // ---- trees in the backyards: open ground behind the houses, off the roads, a few metres from a wall ----
  const bGrid = new Map<number, Building[]>();
  for (const h of list) for (let x = Math.floor((h.bb[0] - 9) / 20); x <= Math.floor((h.bb[2] + 9) / 20); x++) for (let z = Math.floor((h.bb[1] - 9) / 20); z <= Math.floor((h.bb[3] + 9) / 20); z++) { let a = bGrid.get(gk(x, z)); if (!a) bGrid.set(gk(x, z), a = []); a.push(h); }
  const nearHouse = (x: number, z: number) => (bGrid.get(gk(Math.floor(x / 20), Math.floor(z / 20))) ?? []).some(h => x > h.bb[0] - 8 && x < h.bb[2] + 8 && z > h.bb[1] - 8 && z < h.bb[3] + 8);
  const TRUNK = new THREE.CylinderGeometry(0.14, 0.22, 1, 5).translate(0, 0.5, 0), BLOB = new THREE.IcosahedronGeometry(1, PHONE ? 0 : 1);   // (rounder canopies on a desktop)
  const GREENS = [0x2f5a24, 0x3a6a2a, 0x46782f, 0x335f28, 0x50803a];
  const step = PHONE ? 9 : 7, R = yards.R;
  if (!CLEAR) for (let gx = -R; gx <= R; gx += step) {   // (the clear look: the compounds bring their own trees, world/plots.ts)
    if (due()) yield;
    for (let gz = -R; gz <= R; gz += step) {
      const x = yards.x + gx + (rnd() - 0.5) * step * 0.7, z = yards.z + gz + (rnd() - 0.5) * step * 0.7;
      if (Math.hypot(x - yards.x, z - yards.z) > R || (yards.keep && !yards.keep(x, z))) continue;
      if (rnd() > 0.2 || roadDist(x, z) < 4 || !nearHouse(x, z)) continue;
      if (!free(x, z) || !free(x + 1.6, z) || !free(x - 1.6, z) || !free(x, z + 1.6) || !free(x, z - 1.6)) continue;
      const c = cellAt(x, z), s = 1.0 + rnd() * 0.6, th = (2.2 + rnd() * 1.4) * s, y = g.heightAt(x, z), gc = GREENS[Math.floor(rnd() * GREENS.length)];
      c.parts.push(painted(TRUNK.clone().scale(s, th, s), 0x5a4030, place(x, y, z, 0)));
      const blobs = PHONE ? 2 : 3;
      for (let k = 0; k < blobs; k++) {
        const r = (1.5 + rnd() * 1.0) * s, ox = (rnd() - 0.5) * 2.2 * s, oz = (rnd() - 0.5) * 2.2 * s;
        c.parts.push(painted(BLOB.clone().scale(r, r * 0.8, r), new THREE.Color(gc).offsetHSL(0, 0, (rnd() - 0.5) * 0.06).getHex(), place(x + ox, y + th + r * 0.5 + k * 0.35 * s, z + oz, rnd() * 6)));
      }
    }
  }

  // ---- the squares: each its own meshes ----
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const shadeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  for (const [k, c] of cells) {
    if (due()) yield;
    const [cx, cz] = k.split(',').map(v => (Number(v) + 0.5) * CELL), cg = new THREE.Group(); cg.name = 'high detail square'; cg.userData.at = [cx, cz];
    const solid = [c.solid.empty ? null : c.solid.build(), ...c.parts].filter(Boolean) as THREE.BufferGeometry[];
    for (const s of solid) if (!s.attributes.normal) s.computeVertexNormals();
    if (solid.length) { const m = new THREE.Mesh(mergeGeometries(solid.map(s => s.index ? s.toNonIndexed() : s))!, solidMat); m.castShadow = m.receiveShadow = true; cg.add(m); }
    const shade = [c.ao, c.over].filter(G => !G.empty).map(G => G.build());   // (the shade and the roofs' grime: one mesh)
    if (shade.length) { const m = new THREE.Mesh(shade.length > 1 ? mergeGeometries(shade)! : shade[0], shadeMat); m.renderOrder = 6; cg.add(m); }
    groups.push(cg); group.add(cg);
  }
}
