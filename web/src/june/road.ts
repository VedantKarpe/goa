// The road itself: rolled asphalt with patches and worn paint, painted kerbs, brick paving, drains, and Church Square's promenade.
import * as THREE from 'three';
import { Kit, O, P, LEN, hex, mul, type C3, type V3 } from './kit';
import { rng } from './tex';
import { onLine } from '../entities/rideFlag';

import { buildSquare } from './square';
const HW = 5, KH = 0.17;
/** Where the compound walls stand: (metres along, side). */
export const walls: [number, number][] = [];
export function buildRoad(k: Kit, d: any, outlines: [number, number][][]) {
  const r = rng(91), G = 260, road = k.b('road'), soil = k.b('soil'); { const m = P(130, 0); soil.quad([m.x - G * 2, -0.05, m.z + G * 2], [m.x + G * 2, -0.05, m.z + G * 2], [m.x + G * 2, -0.05, m.z - G * 2], [m.x - G * 2, -0.05, m.z - G * 2], [0.5, 0.5, 0.5]); }
  const strip = (b: ReturnType<Kit['b']>, s0: number, s1: number, a: number, c: number, y: number, col: C3, step = 2.5) => { for (let s = s0; s < s1 - 0.01; s += step) { const e = Math.min(s1, s + step), A = P(s, a), B = P(e, a), C = P(e, c), D = P(s, c); b.quad([A.x, y, A.z], [B.x, y, B.z], [C.x, y, C.z], [D.x, y, D.z], col, [A.x, A.z, B.x, B.z, C.x, C.z, D.x, D.z]); } };   // (a < c: the right-hand edge first, going west)
  // side streets first (from the map), a hair under the main road
  const mouths: [number, number, number][] = [];   // (s, side, half width)
  for (const f of d.r) { const w = d.names[f[4]] === 'Praça da Igreja' ? 3.85 : (f[6] ?? f[1]) / 2, p: [number, number][] = []; for (let i = 0; i < f[0].length; i += 2) p.push([f[0][i] * 20, f[0][i + 1] * 20]); const main = d.names[f[4]] === '18th June Road';
    for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.1 || Math.min(onLine(ax, az).d, onLine(bx, bz).d) > 260) continue; const nx = -(bz - az) / L * w, nz = (bx - ax) / L * w; if (!main || Math.max(onLine(ax, az).d, onLine(bx, bz).d) > 6) { const y = main ? 0.005 : 0.002 + 0.0004 * (i % 3); road.quad([ax - O[0] + nx, y, az - O[1] + nz], [bx - O[0] + nx, y, bz - O[1] + nz], [bx - O[0] - nx, y, bz - O[1] - nz], [ax - O[0] - nx, y, az - O[1] - nz], [1, 1, 1], [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz].map(v => v - 8000)); }
      if (!main) for (let t = 0; t <= L; t += 0.5) { const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L, o = onLine(x, z); if (o.d > HW + 0.6 && o.d < HW + 1.8 && o.s > 1 && o.s < LEN - 1) { const side = o.dx * (z - o.z) - o.dz * (x - o.x) > 0 ? -1 : 1, m = mouths.find(q => q[1] === side && Math.abs(q[0] - o.s) < 6); if (!m) mouths.push([o.s, side, w + 0.8]); } } } }
  strip(road, -8, LEN + 40, -HW, HW, 0.02, [1, 1, 1]);
  // patches where it was dug up, a manhole or two
  for (const [s, q, l, w, t] of [[92, 1.2, 7, 1.7, 0.62], [118, -2.6, 4.2, 2.1, 0.7], [139, 0.4, 11, 1.1, 0.6], [163, 2.4, 5, 2, 0.74], [186, -1.4, 6, 1.5, 0.6], [66, -1, 9, 1.2, 0.66], [30, 1.5, 6, 2, 0.7]] as number[][]) strip(road, s, s + l, q, q + w, 0.0245, [t, t, t]);
  for (const [s, q] of [[110, 1.9], [151, -1.8], [81, -1.5], [40, 2]]) { const c = P(s, q); k.b('metal').geo(new THREE.CylinderGeometry(0.33, 0.33, 0.01, 24).translate(c.x, 0.028, c.z), [0.1, 0.095, 0.09]); k.b('conc').geo(new THREE.RingGeometry(0.33, 0.44, 24).rotateX(-Math.PI / 2).translate(c.x, 0.029, c.z), [0.55, 0.53, 0.5]); }
  const inMouth = (s: number, side: number) => mouths.some(m => m[1] === side && Math.abs(m[0] - s) < m[2]);
  // paint
  for (const e of [-1, 1]) for (let s = 2; s < LEN; s += 2) if (!inMouth(s + 1, e)) strip(k.b('paint'), s, s + 2, e * 4.5 - 0.06, e * 4.5 + 0.06, 0.03, [0.62, 0.6, 0.55]);
  for (let s = 6; s < LEN; s += 7.5) strip(k.b('paint'), s, s + 3, -0.06, 0.06, 0.03, [0.66, 0.64, 0.58]);
  for (let i = 0; i < 9; i++) strip(k.b('paint'), 20, 23.2, -4.3 + i * 1.02, -4.3 + i * 1.02 + 0.5, 0.03, [0.66, 0.64, 0.6], 4);
  // kerbs, a stone at a time, yellow and black; the pavement behind them
  const Y = hex(0xd9a018), K: C3 = [0.03, 0.03, 0.03];
  for (const side of [1, -1]) { let i = 0; for (let s = 1; s < LEN; s += 0.92, i++) { if (inMouth(s + 0.46, side)) continue; const c = mul(i % 2 ? Y : K, 0.8 + r() * 0.3), g = 0.012, dy = (r() - 0.5) * 0.012, e = (a: number, q: number, y: number): V3 => { const p = P(a, side * q); return [p.x, y, p.z]; }, a = s + g, b = s + 0.92 - g, B = k.b('trim'), f = (p: V3, q: V3, u: V3, v: V3, col: C3) => side > 0 ? B.quad(q, p, v, u, col) : B.quad(p, q, u, v, col), h = KH + dy;
      f(e(b, HW, 0), e(a, HW, 0), e(a, HW + 0.012, h - 0.03), e(b, HW + 0.012, h - 0.03), c); f(e(b, HW + 0.012, h - 0.03), e(a, HW + 0.012, h - 0.03), e(a, HW + 0.04, h), e(b, HW + 0.04, h), mul(c, 1.08)); f(e(b, HW + 0.04, h), e(a, HW + 0.04, h), e(a, HW + 0.17, h), e(b, HW + 0.17, h), c);
      for (const [x, o] of [[a, 1], [b, -1]]) { const q0 = e(x, HW, 0), q1 = e(x, HW + 0.17, 0), q2 = e(x, HW + 0.17, h), q3 = e(x, HW + 0.04, h); (side * o > 0 ? B.quad(q0, q1, q2, q3, mul(c, 0.6)) : B.quad(q1, q0, q3, q2, mul(c, 0.6))); } }
    for (let s = 0; s < LEN; s += 1) { if (inMouth(s + 0.5, side)) continue; const far = 9 + (walls.length ? 0 : 0) + 6; if (side > 0) strip(k.b('paver'), s, s + 1, HW + 0.16, far, KH - 0.004, [1, 1, 1], 1); else strip(k.b('paver'), s, s + 1, -far, -HW - 0.16, KH - 0.004, [1, 1, 1], 1); } }
  // where no house stands along the road: a compound wall, plaster over laterite, with a coping
  const inside = (x: number, z: number) => outlines.some(p => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; });
  for (const side of [1, -1]) for (let s = 34; s < LEN; s += 2) { if (inMouth(s + 1, side) || inMouth(s - 1, side) || inMouth(s + 3, side)) continue; let hit = false; for (let q = 6; q < 15; q += 1) for (const e of [0, 1, 2]) { const p = P(s + e, side * q); if (inside(p.x + O[0], p.z + O[1])) hit = true; } if (hit) continue;
    const a = P(s, side * 8.2), b = P(s + 2, side * 8.2), a2 = P(s, side * 8.42), b2 = P(s + 2, side * 8.42), c: C3 = side > 0 ? [0.7, 0.62, 0.45] : [0.5, 0.56, 0.52], h = 1.75, B = k.b('wall'), T = k.b('trim'), y = (p: { x: number; z: number }, v: number): V3 => [p.x, v, p.z]; walls.push([s + 1, side]);
    if (side > 0) { B.quad(y(b, 0), y(a, 0), y(a, h), y(b, h), c, [-s - 2, 0, -s, 0, -s, h, -s - 2, h]); B.quad(y(a2, 0), y(b2, 0), y(b2, h), y(a2, h), c); T.quad(y(b, h), y(a, h), y(a2, h), y(b2, h), c); } else { B.quad(y(a, 0), y(b, 0), y(b, h), y(a, h), c, [s, 0, s + 2, 0, s + 2, h, s, h]); B.quad(y(b2, 0), y(a2, 0), y(a2, h), y(b2, h), c); T.quad(y(a, h), y(b, h), y(b2, h), y(a2, h), c); }
    const p = P(s, side * 8.31); T.geo(new THREE.BoxGeometry(0.34, h + 0.16, 0.34).rotateY(Math.atan2(-p.dz, p.dx)).translate(p.x, h / 2 + 0.08, p.z), [0.7, 0.68, 0.62]); }
  buildSquare(k); return mouths;
}
