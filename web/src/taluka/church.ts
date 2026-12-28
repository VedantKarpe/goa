// Goa's parish churches and chapels, on their real outlines: a tall plain nave and, across one end, the white front with its
// gable, cross and (on a church) two bell towers. The general form is shared; which end is the front is our reading of the
// map (the end with open ground and a road before it: `facing` in tools/taluka/bake.py), since the map does not say.
import * as THREE from 'three';
import { louvred, Wall } from '../june/fronts';
import { mul, type C3, type Kit, type V3 } from '../june/kit';
import type { Front } from '../entities/rideFlag';
import type { V2 } from './land';

const WHITE: C3 = [0.86, 0.85, 0.81], STONE: C3 = [0.62, 0.59, 0.53], DARK: C3 = [0.025, 0.025, 0.028], GREEN: C3 = [0.05, 0.13, 0.09], BROWN: C3 = [0.15, 0.075, 0.035];
/** How far the front stands out from the nave: clear of the nave's own eaves. */
const OUT = 0.85;
export interface Face { f: Front; /** width of each tower, none on a chapel */ tower: number; gable: number; bell: number; /** how far it stands out from the nave: less, and no steps, where a road runs right by */ out: number }

/** Where the front goes: across one end of the outline's long side. */
export function churchFace(p: V2[], face: number, H: number, gap: number[] = []): Face | null {
  let best = 1e18, ax = 1, az = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], L = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); if (L < 1) continue; const x = (q[0] - p[i][0]) / L, z = (q[1] - p[i][1]) / L, T = p.map(a => a[0] * x + a[1] * z), S = p.map(a => a[1] * x - a[0] * z), t = Math.max(...T) - Math.min(...T), s = Math.max(...S) - Math.min(...S); if (t * s < best) { best = t * s; if (t >= s) { ax = x; az = z; } else { ax = -z; az = x; } } }
  if (ax * Math.cos(face * Math.PI / 180) + az * Math.sin(face * Math.PI / 180) < 0) { ax = -ax; az = -az; }
  // how wide the outline is just behind that end
  const T = p.map(q => q[0] * ax + q[1] * az), end = Math.max(...T), at = end - Math.min(2.5, (end - Math.min(...T)) * 0.25); let lo = 1e9, hi = -1e9; const rx = az, rz = -ax;
  p.forEach((A, i) => { const j = (i + 1) % p.length, B = p[j]; if ((T[i] - at) * (T[j] - at) < 0) { const t = (at - T[i]) / (T[j] - T[i]), s = (A[0] + (B[0] - A[0]) * t) * rx + (A[1] + (B[1] - A[1]) * t) * rz; lo = Math.min(lo, s); hi = Math.max(hi, s); } });
  if (hi - lo < 2.5) return null; const tight = p.some((A, i) => { const B = p[(i + 1) % p.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]); return l > 2 && gap[i] >= 0 && gap[i] < 25 && ((B[1] - A[1]) * ax - (B[0] - A[0]) * az) / l > 0.7; }), out = tight ? 0.3 : OUT, mid = (lo + hi) / 2, L = Math.min(hi - lo + 0.4, 26), s0 = mid - L / 2, o = end + out, tower = L >= 10 && H > 5 ? Math.min(4.6, L * 0.24) : 0, c = L - 2 * tower;
  return { f: { ax: ax * o + rx * s0, az: az * o + rz * s0, rx, rz, nx: ax, nz: az, L, gap: 99, s: 0 }, tower, gable: Math.max(1.8, Math.min(6.5, c * (tower ? 0.5 : 0.42))), bell: Math.min(4.6, Math.max(2.8, H * 0.38)), out };
}
/** The gable's outline: up from each shoulder in a scroll, a step, and a round head. */
function scroll(c: number, g: number, steps: number) { const s = new THREE.Shape(), h = c / 2; s.moveTo(-h, 0); s.lineTo(h, 0); s.lineTo(h, g * 0.12); s.bezierCurveTo(h * 0.62, g * 0.14, h * 0.72, g * 0.52, h * 0.44, g * 0.56); s.lineTo(h * 0.44, g * 0.68); s.bezierCurveTo(h * 0.4, g * 0.9, h * 0.2, g, 0, g); s.bezierCurveTo(-h * 0.2, g, -h * 0.4, g * 0.9, -h * 0.44, g * 0.68); s.lineTo(-h * 0.44, g * 0.56); s.bezierCurveTo(-h * 0.72, g * 0.52, -h * 0.62, g * 0.14, -h, g * 0.12); s.closePath(); void steps; return s; }
const basis = (w: Wall, u: number, y: number, o: number) => new THREE.Matrix4().makeBasis(new THREE.Vector3(w.f.rx, 0, w.f.rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(w.f.nx, 0, w.f.nz)).setPosition(...w.at(u, y, o));
function cross(w: Wall, u: number, y: number, o: number, h: number) { const t = h * 0.07; w.block('trim', u - t * 2.4, y - 0.05, u + t * 2.4, y + h * 0.16, o - t * 2.4, o + t * 2.4, WHITE); w.block('trim', u - t, y, u + t, y + h, o - t, o + t, WHITE); w.block('trim', u - h * 0.3, y + h * 0.62, u + h * 0.3, y + h * 0.62 + t * 2, o - t, o + t, WHITE); }
/** An opening with its white surround and hood; shutters or a door in it. */
function opening(w: Wall, U0: number, Y0: number, U1: number, Y1: number, m: number, wide: number, y0: number, y1: number, col: C3, c: C3, door = false) {
  const a = m - wide / 2, b = m + wide / 2; w.hole('wall', U0, Y0, U1, Y1, a, y0, b, y1, 0.3, col); louvred(w, a, y0, b, y1, 0.22, c); for (const [p, q, s, t] of [[a - 0.2, y0, a, y1], [b, y0, b + 0.2, y1], [a - 0.2, y1, b + 0.2, y1 + 0.22]]) w.block('trim', p, q, s, t, 0, 0.09, STONE);
  w.block('trim', a - 0.34, y1 + 0.22, b + 0.34, y1 + 0.34, 0, 0.26, STONE); if (!door) w.block('trim', a - 0.28, y0 - 0.14, b + 0.28, y0, 0, 0.18, STONE);
}

/** The whole church close up, walls and front (not its roof); returns the height of the eaves. */
export function church(k: Kit, p: V2[], H: number, F: Face | null, seed: number, col: C3): number {
  let a2 = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }); const q = a2 < 0 ? [...p].reverse() : p, shut = seed % 3 ? GREEN : BROWN;
  // the nave: high shuttered windows between flat buttresses, a cornice under the eaves
  q.forEach((A, i) => { const B = q[(i + 1) % q.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.15) return; const w = new Wall(k, { ax: B[0], az: B[1], rx: (A[0] - B[0]) / L, rz: (A[1] - B[1]) / L, nx: (B[1] - A[1]) / L, nz: -(B[0] - A[0]) / L, L, gap: 99, s: 0 }, seed % 7), front = !!F && w.f.nx * F.f.nx + w.f.nz * F.f.nz > 0.9;
    const n = front ? 0 : Math.floor(L / 4.6); if (!n) w.flat('wall', 0, 0, L, H, 0, col); else for (let j = 0; j < n; j++) { const u0 = j * L / n, u1 = u0 + L / n, m = (u0 + u1) / 2, y1 = Math.min(H - 0.9, H * 0.84), y0 = Math.max(1.1, y1 - Math.min(2.6, H * 0.36)); opening(w, u0, 0, u1, H, m, 1.05, y0, y1, col, shut); if (j) w.block('wall', u0 - 0.3, 0, u0 + 0.3, H - 0.4, 0, 0.26, WHITE); }
    w.block('trim', 0, H - 0.4, L, H - 0.1, 0, 0.2, WHITE); w.block('wall', 0, 0, L, 0.7, 0, 0.05, mul(col, 0.62)); });
  if (!F) return H; const w = new Wall(k, F.f, 3), L = F.f.L, tw = F.tower, c0 = tw, c1 = L - tw, cw = c1 - c0, mid = L / 2, low = H < 5.5, s = low ? H : H * 0.54, back = -F.out - 0.4;
  // the front's middle: the great door, windows above it, and on a wide one a smaller door and window either side
  const cols = cw > 8.5 ? 3 : 1, dh = Math.min(3.6, s - 0.95), wh = Math.min(2.4, H - s - 1.1);
  for (let j = 0; j < cols; j++) { const u0 = c0 + cw * j / cols, u1 = c0 + cw * (j + 1) / cols, m = (u0 + u1) / 2, main = j === (cols >> 1); opening(w, u0, 0, u1, s, m, main ? Math.min(low ? 1.6 : 2.1, cw * 0.34) : 1.2, main || !low ? 0.02 : 0.95, main ? dh : dh * 0.82, col, BROWN, true); if (wh > 0.7) opening(w, u0, s, u1, H, m, main ? 1.35 : 1.1, s + 0.5, s + 0.5 + wh, col, shut); else if (!low) w.flat('wall', u0, s, u1, H, 0, col); }
  // the towers' lower storeys, one window in each
  if (tw) for (const u of [0, c1]) { w.flat('wall', u, 0, u + tw, s, 0, col); if (wh > 0.7) opening(w, u, s, u + tw, H, u + tw / 2, 0.85, s + 0.5, s + 0.5 + wh * 0.85, col, shut); else w.flat('wall', u, s, u + tw, H, 0, col); }
  for (const u of tw ? [0, c0 - 0.28, c1 - 0.28, L - 0.56] : [0, L - 0.56]) w.block('trim', u, 0, u + 0.56, H - 0.35, 0, 0.16, WHITE);
  // its two ends, and the ledges that run right across
  { const b = k.b('wall'), a = w.at.bind(w); b.quad(a(0, 0, back), a(0, 0, 0), a(0, H, 0), a(0, H, back), col); b.quad(a(L, 0, 0), a(L, 0, back), a(L, H, back), a(L, H, 0), col); }
  if (!low) w.block('trim', -0.1, s - 0.16, L + 0.1, s + 0.12, 0, 0.3, WHITE); w.block('trim', -0.15, H - 0.35, L + 0.15, H - 0.12, 0, 0.3, WHITE); w.block('trim', -0.25, H - 0.12, L + 0.25, H + 0.1, back, 0.45, WHITE);
  if (F.out > 0.5) for (let j = 0; j < 3; j++) w.block('conc', mid - 2.4 + j * 0.25 - (cols > 1 ? cw * 0.2 : 0), -0.75, mid + 2.4 - j * 0.25 + (cols > 1 ? cw * 0.2 : 0), -0.02 - (2 - j) * 0.16, 0, 1.5 - j * 0.36, [0.4, 0.33, 0.27]);
  // the gable
  const g = F.gable, S = scroll(cw, g, 1); k.b('wall').geo(new THREE.ExtrudeGeometry(S, { depth: 0.6, bevelEnabled: false, curveSegments: 10 }), col, basis(w, mid, H + 0.08, -0.5));
  k.b('trim').geo(new THREE.ExtrudeGeometry(scroll(cw * 1.02, g * 1.05, 1), { depth: 0.12, bevelEnabled: false, curveSegments: 10 }), WHITE, basis(w, mid, H + 0.08, -0.68)); { const r = Math.min(0.62, g * 0.15); k.b('trim').geo(new THREE.TorusGeometry(r, 0.1, 6, 22), STONE, basis(w, mid, H + g * 0.42, 0.12)); k.b('glass').geo(new THREE.CircleGeometry(r, 22), DARK, basis(w, mid, H + g * 0.42, 0.115)); }
  cross(w, mid, H + g, -0.2, tw ? 1.7 : 1.15);
  if (!tw) { for (const u of [0.35, L - 0.35]) { w.block('trim', u - 0.24, H + 0.1, u + 0.24, H + 0.85, -0.45, 0.05, WHITE); k.b('trim').geo(new THREE.ConeGeometry(0.26, 0.6, 8), WHITE, basis(w, u, H + 1.15, -0.2)); } return H; }
  // the bell towers: four open sides, a ledge, a small dome and its cross
  const B = F.bell, y0 = H + 0.1, y1 = y0 + B; for (const u of [0, c1]) { const f = w.f, side = (ax: V3, rx: number, rz: number): Front => ({ ax: ax[0], az: ax[2], rx, rz, nx: -rz, nz: rx, L: tw, gap: 99, s: 0 }), at = (a: number, o: number): V3 => [f.ax + f.rx * a + f.nx * o, 0, f.az + f.rz * a + f.nz * o];
    for (const fr of [side(at(u, 0), f.rx, f.rz), side(at(u + tw, 0), -f.nx, -f.nz), side(at(u + tw, -tw), -f.rx, -f.rz), side(at(u, -tw), f.nx, f.nz)]) { const v = new Wall(k, fr, 1), ow = tw * 0.4, a = tw / 2 - ow / 2, b = a + ow; v.hole('wall', 0, y0, tw, y1, a, y0 + 0.7, b, y1 - 0.8, 0.35, col); v.flat('wood', a, y0 + 0.7, b, y1 - 0.8, -0.33, DARK); v.block('trim', a, y0 + 0.7, b, y0 + 0.82, -0.2, 0.12, STONE); v.block('trim', a - 0.16, y1 - 0.8, b + 0.16, y1 - 0.62, 0, 0.12, STONE); for (const e of [0, tw - 0.34]) v.block('trim', e, y0, e + 0.34, y1 - 0.3, 0, 0.1, WHITE); v.block('trim', -0.22, y1 - 0.3, tw + 0.22, y1, 0, 0.22, WHITE);
      k.b('metal').geo(new THREE.CylinderGeometry(0.12, 0.3, 0.5, 10), [0.2, 0.13, 0.05], basis(v, tw / 2, y0 + 0.7 + (B - 1.5) * 0.62, -0.05)); }
    const m = u + tw / 2; w.block('trim', u - 0.2, y1 - 0.02, u + tw + 0.2, y1 + 0.1, -tw - 0.2, 0.2, WHITE); k.b('trim').geo(new THREE.CylinderGeometry(tw * 0.4, tw * 0.43, 0.5, 8), WHITE, basis(w, m, y1 + 0.35, -tw / 2)); k.b('wall').geo(new THREE.SphereGeometry(tw * 0.4, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), WHITE, basis(w, m, y1 + 0.6, -tw / 2)); for (const [a, o] of [[0.3, -0.3], [tw - 0.3, -0.3], [0.3, -tw + 0.3], [tw - 0.3, -tw + 0.3]]) k.b('trim').geo(new THREE.ConeGeometry(0.2, 0.8, 6), WHITE, basis(w, u + a, y1 + 0.48, o)); cross(w, m, y1 + 0.58 + tw * 0.4, -tw / 2, 1.1); }
  return H;
}
/** The same front from further off, as plain blocks: `box` takes left, foot, right, head, back, front. */
export function farChurch(F: Face, H: number, box: (u0: number, y0: number, u1: number, y1: number, o0: number, o1: number) => void) {
  const L = F.f.L, tw = F.tower, g = F.gable, c = L - 2 * tw; box(0, 0, L, H + 0.1, -F.out - 0.4, 0); for (const [e, y, z] of [[0.04, 0, 0.16], [0.13, 0.16, 0.36], [0.22, 0.36, 0.58], [0.29, 0.58, 0.8], [0.36, 0.8, 0.93], [0.43, 0.93, 1]]) box(tw + c * e, H + g * y, L - tw - c * e, H + g * z, -0.6, 0); box(L / 2 - 0.13, H + g * 0.9, L / 2 + 0.13, H + g + 1.7, -0.33, -0.07); box(L / 2 - 0.5, H + g + 1.05, L / 2 + 0.5, H + g + 1.3, -0.33, -0.07);
  if (tw) for (const u of [0, L - tw]) { box(u, H, u + tw, H + F.bell + 0.1, -tw, 0); box(u + tw * 0.16, H + F.bell, u + tw * 0.84, H + F.bell + 0.6 + tw * 0.25, -tw * 0.84, -tw * 0.16); }
}
