// The Mandovi's big boats, as they are: the offshore casinos moored off Panjim and the evening cruises.
//  - Deltin Royale (white and sand decks stepping up to the bridge) and Big Daddy (white and black bands, the gold
//    pyramids under their arch, the winged lion) are drawn from photographs. Lengths come from the map's outlines.
//  - Of the others (Majestic Pride, Casino Pride, Deltin JAQK, Kings Casino, Neo Majestic) there was no picture to work
//    from: a plain ship of the right length with the right name. Give them their own look when there is one.
//  - The cruises: the Paradise (two decks and an open one under strings of bulbs) and the Princesa (a catamaran with
//    arched windows and a dance floor on top), from photographs; the Santa Monica in the first one's shape.
// Every ship is one mesh and its signs. x runs to the bow, y up from the water, z across.
import * as THREE from 'three';
import { glowMaterial, hueLight, nightGlow, waterPools, type Pool } from '../world/nightGlow';

type V3 = [number, number, number]; type Plan = [number, number][];
const OFF: V3 = [0, 0, 0], WARM: V3 = [1.5, 0.86, 0.34], GOLDEN: V3 = [2.4, 1.35, 0.35], ROOM: V3 = [1.05, 0.66, 0.3];
const WHITE = 0xf3f1ea, SAND = 0xd8bd84, GLASS = 0x1b232c, BLACK = 0x17181b, GOLD = 0xc9962e, GREY = 0x9a9ea2, RAIL = 0xdfe2e2;
const lin = (hex: number) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b] as V3; };

class Hull {
  pos: number[] = []; col: number[] = []; night: number[] = []; seed = 7;
  rnd = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  /** A flat face (its corners in order), turned to look away from `from`. */
  face(p: V3[], hex: number, n: V3 = OFF, from: V3 = [0, 4, 0]) {
    const c = lin(hex), [a, b, d] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, q = (nx * (a[0] - from[0]) + ny * (a[1] - from[1]) + nz * (a[2] - from[2])) >= 0 ? p : [...p].reverse();
    for (let i = 1; i < q.length - 1; i++) for (const v of [q[0], q[i], q[i + 1]]) { this.pos.push(...v); this.col.push(...c); this.night.push(...n); }
  }
  /** From one outline (x, z) at y0 to another at y1, closed on top. */
  loft(p0: Plan, y0: number, p1: Plan, y1: number, hex: number, n: V3 = OFF, top = hex, topN = OFF) {
    const k = p0.length, mx = p0.reduce((s, q) => s + q[0], 0) / k, mz = p0.reduce((s, q) => s + q[1], 0) / k, m: V3 = [mx, (y0 + y1) / 2, mz];
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; if (Math.hypot(p0[i][0] - p0[j][0], p0[i][1] - p0[j][1]) > 0.01) this.face([[p0[i][0], y0, p0[i][1]], [p0[j][0], y0, p0[j][1]], [p1[j][0], y1, p1[j][1]], [p1[i][0], y1, p1[i][1]]], hex, n, m); }
    this.face(p1.map(([x, z]) => [x, y1, z] as V3), top, topN, [mx, y0 - 1, mz]);
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: number, n: V3 = OFF) { const p: Plan = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; this.loft(p, y0, p, y1, hex, n, hex, n); }
  /** A run of windows along both sides: glass by day, most rooms lit at night. */
  panes(x0: number, x1: number, y0: number, y1: number, z: number, w = 1.5, gap = 0.45, lit: V3 = ROOM, share = 0.8) {
    const n = Math.max(1, Math.round((x1 - x0) / (w + gap))), s = (x1 - x0) / n;
    for (const sd of [-1, 1]) for (let i = 0; i < n; i++) { const a = x0 + i * s + gap / 2, b = a + s - gap, k = this.rnd() < share ? 0.55 + this.rnd() * 0.6 : 0.06, zz = sd * (z + 0.05); this.face([[a, y0, zz], [b, y0, zz], [b, y1, zz], [a, y1, zz]], GLASS, [lit[0] * k, lit[1] * k, lit[2] * k], [a, y0, 0]); }
  }
  /** The same across an end wall at x, facing aft (or forward). */
  end(x: number, y0: number, y1: number, hz: number, fwd = false, w = 1.3, lit: V3 = ROOM) {
    const n = Math.max(1, Math.round(hz * 2 / (w + 0.5))), s = hz * 2 / n, X = x + (fwd ? 0.05 : -0.05); for (let i = 0; i < n; i++) { const a = -hz + i * s + 0.25, b = a + s - 0.5, k = this.rnd() < 0.8 ? 0.55 + this.rnd() * 0.6 : 0.06; this.face([[X, y0, a], [X, y0, b], [X, y1, b], [X, y1, a]], GLASS, [lit[0] * k, lit[1] * k, lit[2] * k], [x + (fwd ? -3 : 3), y0, 0]); }
  }
  /** A line of light (or a rail) between two points, a square `r` thick. */
  line(a: V3, b: V3, r: number, hex: number, n: V3 = OFF) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 0.01) return; d.normalize();
    const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = u.clone().cross(d).normalize(), t = d.clone().cross(s), m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const at = (p: V3, i: number, j: number): V3 => [p[0] + s.x * i * r + t.x * j * r, p[1] + s.y * i * r + t.y * j * r, p[2] + s.z * i * r + t.z * j * r];
    for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) this.face([at(a, i, j), at(b, i, j), at(b, k, l), at(a, k, l)], hex, n, m);
  }
  /** Round an outline at one height: a string of light along a deck's edge. */
  ring(p: Plan, y: number, r: number, hex: number, n: V3 = OFF, open = false) { p.forEach((q, i) => { if (open && i === p.length - 1) return; const w = p[(i + 1) % p.length]; this.line([q[0], y, q[1]], [w[0], y, w[1]], r, hex, n); }); }
  rail(p: Plan, y: number, h = 1.05, hex = RAIL, n: V3 = OFF) {
    this.ring(p, y + h, 0.05, hex, n); this.ring(p, y + h * 0.5, 0.03, hex);
    p.forEach((q, i) => { const w = p[(i + 1) % p.length], L = Math.hypot(w[0] - q[0], w[1] - q[1]), k = Math.max(1, Math.round(L / 2.2)); for (let j = 0; j < k; j++) this.line([q[0] + (w[0] - q[0]) * j / k, y, q[1] + (w[1] - q[1]) * j / k], [q[0] + (w[0] - q[0]) * j / k, y + h, q[1] + (w[1] - q[1]) * j / k], 0.04, hex); });
  }
  /** A drooping string of bulbs. */
  bulbs(a: V3, b: V3, n: V3, sag = 0.35, step = 0.9) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(2, Math.round(L / step));
    for (let i = 0; i <= k; i++) { const t = i / k, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), z = a[2] + (b[2] - a[2]) * t, r = 0.1;
      const P: V3[] = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]], T: V3 = [x, y + r, z], B: V3 = [x, y - r, z]; for (let j = 0; j < 4; j++) { this.face([P[j], P[(j + 1) % 4], T], 0xfff2d0, n, [x, y, z]); this.face([P[j], P[(j + 1) % 4], B], 0xfff2d0, n, [x, y, z]); } }
  }
  people(n: number, x0: number, x1: number, y: number, hz: number, light: V3) {
    const cloth = [0xd8432f, 0x2f7fc1, 0xf2c230, 0xf4f1e6, 0x3a9a5a, 0xc04a8a, 0x2a2f45, 0xe88a3a], skin = [0x8a5a3c, 0xa8714c, 0x6e4630];
    for (let i = 0; i < n; i++) { const x = x0 + this.rnd() * (x1 - x0), z = (this.rnd() * 2 - 1) * hz, h = 1.5 + this.rnd() * 0.25, c = cloth[Math.floor(this.rnd() * 8)], s = skin[i % 3], k = 0.35 + this.rnd() * 0.4, by = (hex: number): V3 => { const q = lin(hex); return [q[0] * light[0] * k, q[1] * light[1] * k, q[2] * light[2] * k]; };
      this.box(x - 0.13, x + 0.13, y, y + h * 0.48, z - 0.17, z + 0.17, 0x2c3140, by(0x2c3140)); this.box(x - 0.15, x + 0.15, y + h * 0.48, y + h * 0.84, z - 0.22, z + 0.22, c, by(c)); this.box(x - 0.11, x + 0.11, y + h * 0.86, y + h, z - 0.11, z + 0.11, s, by(s)); }
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aNight', new THREE.Float32BufferAttribute(this.night, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, glowMaterial()); m.castShadow = true; m.receiveShadow = true; return m;
  }
}

/** A deck's outline: square at the stern, drawn in to a point (or a blunt end) at the bow. */
function plan(x0: number, x1: number, hw: number, bow: number, blunt = 0.12, n = 5): Plan {
  const p: Plan = [[x0, -hw]]; for (let i = 0; i <= n; i++) { const t = i / n; p.push([x1 - bow + bow * Math.sin(t * Math.PI / 2), -hw * (blunt + (1 - blunt) * Math.cos(t * Math.PI / 2))]); }
  return [...p, ...p.map(([x, z]) => [x, -z] as [number, number]).reverse()];
}

/** A name in lights: painted by day, glowing at night. `w` metres long. */
function sign(text: string, w: number, h: number, o: { font?: string; ink?: string; ground?: string; glow?: number; outline?: string } = {}): THREE.Mesh {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.max(64, Math.round(1024 * h / w)); const c = cv.getContext('2d')!;
  if (o.ground) { c.fillStyle = o.ground; c.fillRect(0, 0, cv.width, cv.height); }
  let px = cv.height * 0.92; c.textAlign = 'center'; c.textBaseline = 'middle'; const f = (q: number) => (o.font ?? '700 %px Georgia, serif').replace('%', String(Math.round(q))); c.font = f(px);
  const m = c.measureText(text).width; if (m > 990) { px *= 990 / m; c.font = f(px); }
  if (o.outline) { c.lineWidth = px * 0.1; c.strokeStyle = o.outline; c.lineJoin = 'round'; c.strokeText(text, 512, cv.height * 0.54); }
  c.fillStyle = o.ink ?? '#c9962e'; c.fillText(text, 512, cv.height * 0.54); return plate(cv, w, h, o.glow ?? 1.3);
}
const signs: THREE.MeshLambertMaterial[] = [];
function plate(cv: HTMLCanvasElement, w: number, h: number, glow: number): THREE.Mesh {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.35, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 }); m.userData.glow = glow; signs.push(m);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}
/** On both sides of a ship. */
function sides(g: THREE.Group, make: () => THREE.Mesh, x: number, y: number, z: number, lean = 0) { const a = make(), b = new THREE.Mesh(a.geometry, a.material); a.position.set(x, y, z); a.rotation.x = -lean; b.position.set(x, y, -z); b.rotation.set(lean, Math.PI, 0, 'YXZ'); b.rotation.x = -lean; g.add(a, b); }
export function shipsAtNight(on: number, t: number) { nightGlow.on.value = on; nightGlow.time.value = t; for (const m of signs) m.emissiveIntensity = on * (m.userData.glow as number); }

const FLOOD: V3 = [0.30, 0.25, 0.17];                                   // the white walls in the floodlights
function mast(h: Hull, x: number, y: number, k = 5) { h.line([x, y, 0], [x, y + k, 0], 0.09, RAIL); h.line([x - 0.9, y + k * 0.7, 0], [x + 0.9, y + k * 0.7, 0], 0.05, RAIL); h.box(x - 0.14, x + 0.14, y + k, y + k + 0.25, -0.14, 0.14, 0xd8342a, [2.4, 0.2, 0.12]); }

function royale(L: number): THREE.Group {
  const g = new THREE.Group(), h = new Hull(), a = -L / 2, b = L / 2, B = 8.6;
  h.loft(plan(a + 1, b - 9, B - 1.6, 20, 0.05), -1, plan(a, b - 3, B, 24, 0.05), 3.6, WHITE, [0.12, 0.1, 0.08]);
  h.loft(plan(a, b - 3, B, 24, 0.05), 3.6, plan(a, b, B, 25, 0.05), 5.4, WHITE, FLOOD, GREY);
  h.loft(plan(a - 0.05, b - 2.6, B + 0.06, 24.1, 0.05), 3.1, plan(a - 0.05, b - 2.0, B + 0.06, 24.2, 0.05), 3.7, SAND, [0.5, 0.36, 0.14]);
  const D: [number, number, number, number, number][] = [[5.4, 8.2, a + 1, b - 15, 13], [8.2, 11.0, a + 1, b - 20, 11], [11.0, 13.8, a + 2, b - 25, 9], [13.8, 16.4, a + 4, b - 32, 7]];
  D.forEach(([y0, y1, x0, x1, bow], i) => {
    const p = plan(x0, x1, B - 0.25 - i * 0.12, bow, 0.45), q = plan(x0 + 0.3, x1 - 1.6, B - 0.35 - i * 0.12, bow, 0.45);
    h.loft(p, y0, q, y1, WHITE, FLOOD, 0xd9d6cc); const s = plan(x0 - 0.12, x1 + 0.3, B - 0.1 - i * 0.12, bow, 0.45);
    h.loft(s, y1 - 0.75, plan(x0 - 0.12, x1 - 0.1, B - 0.1 - i * 0.12, bow, 0.45), y1 - 0.12, i % 2 ? WHITE : SAND, i % 2 ? FLOOD : [0.62, 0.44, 0.17]); h.ring(s, y1 - 0.02, 0.07, 0xfff2cf, GOLDEN);
    if (i !== 1) h.panes(x0 + 3, x1 - bow, y0 + 0.75, y0 + 1.8, B - 0.27 - i * 0.12, 1.9, 0.5); else h.panes(x1 - bow - 14, x1 - bow, y0 + 0.75, y0 + 1.8, B - 0.39, 1.9, 0.5);
    h.end(x0, y0 + 0.75, y0 + 1.8, B - 1.2); for (let k = 1; k < 5; k++) { const c = p.length / 2 - k, u = p[c], w = p[c - 1], f = (q: [number, number], y: number): V3 => [q[0] + 0.12 - (y - y0) * 0.55, y, q[1]]; for (const m of [1, -1]) h.face([f([u[0], u[1] * m], y0 + 0.75), f([w[0], w[1] * m], y0 + 0.75), f([w[0], w[1] * m], y0 + 1.85), f([u[0], u[1] * m], y0 + 1.85)], GLASS, [0.6, 0.4, 0.2], [x0, y0, 0]); }
  });
  for (const m of [1, -1]) h.face([[b - 44, 5.4, m * (B + 0.02)], [b - 37, 5.4, m * (B + 0.02)], [b - 47, 16.4, m * (B - 0.4)], [b - 53, 16.4, m * (B - 0.4)]], WHITE, [0.5, 0.42, 0.28], [0, 8, 0]);   // the white slash down the side
  const T = plan(a + 5, b - 35, B - 1.2, 6, 0.45); h.rail(T, 16.4, 1.1); h.box(a + 7, a + 20, 16.4, 18.2, -4, 4, 0x2a4a68); h.box(a + 24, a + 30, 16.4, 19.4, -2.2, 2.2, WHITE, FLOOD); for (let k = 0; k < 4; k++) h.box(a + 8 + k * 3, a + 9.6 + k * 3, 18.2, 19.2, -1.6, 1.6, GREY);
  mast(h, a + 27, 19.4, 5); mast(h, b - 37, 16.4, 4); h.line([b - 20, 5.4, 0], [b - 2, 5.6, 0], 0.05, RAIL); h.rail(plan(b - 24, b - 0.6, B - 1.2, 22, 0.06), 5.4, 1);
  g.add(h.mesh()); sides(g, () => sign('DELTIN ROYALE', 24, 1.75, { ink: '#a8701c', glow: 1.7 }), a + 24, 9.35, B - 0.2); return g;
}

function bigDaddy(L: number): THREE.Group {
  const g = new THREE.Group(), h = new Hull(), a = -L / 2, b = L / 2, B = 11, H = 16.5;
  // white bands and black glass, the stern leaning a little out, the bow well in; each side a little in, going up
  const P = (y: number, o = 0): Plan => { const t = y / H, z = B + o - 0.7 * t; return [[a - 0.9 * t - o, -z], [b - 7.5 * t + o, -z], [b - 7.5 * t + o, z], [a - 0.9 * t - o, z]]; };
  h.loft(P(0).map(([x, z]) => [x * 0.99, z * 0.97]), -1, P(0.9), 0.9, 0x8f8a80); let y = 0.9;
  for (const [t, black] of [[2.4, 0], [1.0, 1], [2.7, 0], [1.25, 1], [2.3, 0], [1.6, 1]] as [number, number][]) { h.loft(P(y, black ? -0.25 : 0), y, P(y + t, black ? -0.25 : 0), y + t, black ? BLACK : WHITE, black ? [0.02, 0.02, 0.03] : FLOOD, WHITE); if (!black) for (const e of [y + 0.05, y + t - 0.05]) h.ring(P(e, 0.03), e, 0.06, 0xfff2cf, GOLDEN); else for (let k = 0; k < 26; k++) if (h.rnd() < 0.6) for (const m of [1, -1]) { const x = a + 3 + k * (L - 14) / 26, z = m * (P(y, -0.2)[2][1]); h.face([[x, y + 0.2, z], [x + 1.7, y + 0.2, z], [x + 1.7, y + t - 0.2, z], [x, y + t - 0.2, z]], GLASS, [0.75, 0.46, 0.18], [x, y, 0]); } y += t; }
  // the stern's sand-gold visor
  { const p = P(y), q = P(y + 3.0); h.loft([[a - 1.0, p[0][1]], [a + 15, p[0][1]], [a + 15, p[2][1]], [a - 1.0, p[2][1]]], y, [[a - 3.4, q[0][1]], [a + 17, q[0][1]], [a + 17, q[2][1]], [a - 3.4, q[2][1]]], y + 3.0, WHITE, FLOOD, 0xd9d6cc); h.loft([[a - 1.2, p[0][1] - 0.05], [a - 0.9, p[0][1] - 0.05], [a - 0.9, p[2][1] + 0.05], [a - 1.2, p[2][1] + 0.05]], y, [[a - 3.7, q[0][1] - 0.05], [a - 3.3, q[0][1] - 0.05], [a - 3.3, q[2][1] + 0.05], [a - 3.7, q[2][1] + 0.05]], y + 3.05, GOLD, [0.9, 0.55, 0.12]); }
  const top = y; h.box(a + 17, b - 9, top, top + 0.35, -B + 0.8, B - 0.8, 0xd9d6cc); h.box(a + 19, b - 12, top + 0.35, top + 4.2, -B + 3, B - 3, BLACK, [0.03, 0.03, 0.04]);
  // the arch over the gold pyramids, on both sides
  const c = b - 27, W = 16.5, A = 5.6, n = 18, el = (r: number, k: number): [number, number] => [c - Math.cos(k / n * Math.PI) * W * r, top + 0.2 + Math.sin(k / n * Math.PI) * A * r];
  for (const m of [1, -1]) { const z = m * (B - 0.55), zi = m * (B - 1.6);
    for (let k = 0; k < n; k++) { const [x0, y0] = el(1, k), [x1, y1] = el(1, k + 1), [u0, v0] = el(0.8, k), [u1, v1] = el(0.8, k + 1); h.face([[x0, y0, z], [x1, y1, z], [u1, v1, z], [u0, v0, z]], WHITE, [0.5, 0.42, 0.28], [c, top, 0]); h.face([[x0, y0, z], [x1, y1, z], [x1, y1, zi], [x0, y0, zi]], WHITE, FLOOD, [c, top - 3, z]); h.line([x0, y0, z + m * 0.05], [x1, y1, z + m * 0.05], 0.08, 0xfff2cf, GOLDEN); }
    const s = 1.5; for (let i = -9; i < 9; i++) for (let j = 0; j < 4; j++) { const x = c + (i + 0.5) * s, yy = top + 0.35 + (j + 0.5) * s * 0.75, r = ((x - c) / (W * 0.8)) ** 2 + ((yy - top - 0.2) / (A * 0.8)) ** 2; if (r > 0.98) continue;
      const q = s * 0.5, e = q * 0.75, tip: V3 = [x, yy, z + m * 0.35], C: V3[] = [[x - q, yy - e, z - m * 0.3], [x + q, yy - e, z - m * 0.3], [x + q, yy + e, z - m * 0.3], [x - q, yy + e, z - m * 0.3]]; for (let k = 0; k < 4; k++) h.face([C[k], C[(k + 1) % 4], tip], k === 2 ? 0xf0c85a : k ? 0xc48d28 : 0xa87420, k === 2 ? [1.7, 1.0, 0.24] : [0.85, 0.5, 0.12], [x, yy, z - m * 2]); } }
  h.rail([[a, -B + 1.6], [b - 11, -B + 1.6], [b - 11, B - 1.6], [a, B - 1.6]], top + 3.1, 1); mast(h, a + 20, top + 4.2, 4); mast(h, b - 16, top + 4.2, 4); h.box(b - 13, b - 10, top + 0.35, top + 4.6, -4, 4, BLACK);
  g.add(h.mesh());
  sides(g, () => sign('BIG DADDY', 17, 2.35, { font: '800 %px "Arial Narrow", "Bahnschrift", Impact, sans-serif', ink: '#c08a24', outline: '#3c2606', glow: 1.2 }), a + 28, 5.75, B - 0.12, 0.042); sides(g, () => sign('CASINO', 7, 1.15, { font: '700 %px Georgia, serif', ink: '#a8741a', outline: '#3c2606', glow: 1.0 }), a + 28, 2.5, B + 0.02, 0.042); sides(g, lion, a + 27, 11.1, B - 0.28, 0.042);
  return g;
}
/** The gold winged lion. */
function lion(): THREE.Mesh {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 400; const c = cv.getContext('2d')!; const sh = c.createLinearGradient(0, 0, 0, 400); sh.addColorStop(0, '#e2b04a'); sh.addColorStop(1, '#a5701c'); c.fillStyle = sh; c.strokeStyle = '#6d4710'; c.lineWidth = 5; c.lineJoin = 'round';
  const path = (p: number[], close = true) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); if (close) { c.closePath(); c.fill(); } c.stroke(); };
  path([150, 235, 235, 205, 330, 225, 385, 215, 400, 260, 395, 300, 330, 290, 240, 305, 170, 320, 130, 290, 150, 235]);        // the body
  for (const [x, l] of [[155, 1], [200, 0.92], [330, 0.95], [372, 1]]) path([x - 18, 270, x - 22, 320, x - 12, 345, x - 14, 372 * l, x + 26, 384 * l, x + 14, 330, x + 24, 275, x, 262, x - 18, 270]);   // legs
  path([365, 230, 370, 180, 415, 165, 450, 160, 462, 188, 486, 200, 474, 218, 440, 226, 430, 262, 390, 285, 365, 230]);       // the head and mane
  c.lineWidth = 15; c.strokeStyle = '#c08a2c'; path([145, 275, 70, 290, 50, 240, 40, 190, 75, 195], false); c.lineWidth = 5; c.strokeStyle = '#6d4710';   // the tail
  for (let k = 0; k < 6; k++) path([330 - k * 4, 240, 300 - k * 32, 150 - k * 4, 268 - k * 30, 18 + k * 26, 240 - k * 14, 90 + k * 22, 262 - k * 8, 238, 300, 250, 330 - k * 4, 240]);   // the wing, feather over feather
  return plate(cv, 11, 8.6, 1.5);
}

/** A plain casino ship: decks of lit windows, the name on top. */
function liner(name: string, L: number, accent: number, light: V3, decks = 3): THREE.Group {
  const g = new THREE.Group(), h = new Hull(), a = -L / 2, b = L / 2, B = Math.min(8.5, L * 0.115), bow = L * 0.2;
  h.loft(plan(a + 0.8, b - 5, B - 1.2, bow, 0.08), -1, plan(a, b - 2, B, bow, 0.08), 2.2, accent, [0.05, 0.05, 0.06]); h.loft(plan(a, b - 2, B, bow, 0.08), 2.2, plan(a, b, B, bow, 0.08), 3.8, WHITE, FLOOD, GREY); h.ring(plan(a - 0.06, b - 1.2, B + 0.06, bow, 0.08), 3.0, 0.08, 0xfff2cf, light);
  let y = 3.8, x0 = a + 1, x1 = b - bow * 0.75;
  for (let i = 0; i < decks; i++) {
    const w = B - 0.4 - i * 0.55, p = plan(x0, x1, w, 5, 0.5), e = plan(x0 - 0.5, x1 + 0.6, w + 0.45, 5, 0.5); h.loft(p, y, p, y + 2.7, WHITE, FLOOD, WHITE); h.panes(x0 + 1.5, x1 - 5, y + 0.8, y + 1.95, w, 1.5, 0.5, light[0] < 0 ? ROOM : light); h.end(x0, y + 0.8, y + 1.95, w - 0.6);
    h.loft(e, y + 2.7, e, y + 2.95, i % 2 ? WHITE : accent, OFF, 0xd9d6cc); h.ring(e, y + 2.84, 0.08, 0xfff2cf, light[0] < 0 ? hueLight(-light[0] - 1 + i * 0.12, light[1]) : light); if (i < decks - 1) h.rail(e, y + 2.95, 0.95); y += 2.95; x0 += 2.5; x1 -= L * 0.075;
  }
  const w = B - 1.6 - decks * 0.45; h.rail(plan(x0 - 1, x1 + 4, w + 1.5, 4, 0.5), y, 1); h.box(x1 - 8, x1 - 1, y, y + 2.5, -w * 0.7, w * 0.7, WHITE, FLOOD); h.panes(x1 - 7.6, x1 - 1.4, y + 1.1, y + 1.95, w * 0.7, 1.1, 0.3, ROOM, 1); mast(h, x1 - 5, y + 2.5, 4);
  const sw = Math.min(26, L * 0.36), sx = (x0 + x1) / 2 - 5; h.box(sx - sw / 2 - 0.4, sx + sw / 2 + 0.4, y + 0.7, y + 3.6, -0.25, 0.25, BLACK); for (const k of [-0.4, 0, 0.4]) h.line([sx + sw * k, y, 0], [sx + sw * k, y + 0.8, 0], 0.12, GREY);
  g.add(h.mesh()); sides(g, () => sign(name.toUpperCase(), sw, 2.5, { ink: '#f2c85a', ground: '#15121c', glow: 1.6 }), sx, y + 2.15, 0.28); return g;
}

/** The launch that takes people across, lying alongside. */
function launch(h: Hull, x: number, z: number, L = 17) {
  const s = new Hull(), B = 2.3; s.loft(plan(-L / 2 + 0.4, L / 2 - 1.5, B - 0.5, 4, 0.1), -0.6, plan(-L / 2, L / 2, B, 5, 0.1), 1.3, WHITE, [0.14, 0.12, 0.08], GREY); const p = plan(-L / 2 + 1, L / 2 - 5, B - 0.25, 2, 0.6); s.loft(p, 1.3, p, 3.3, WHITE, [0.2, 0.16, 0.1]); s.panes(-L / 2 + 1.6, L / 2 - 7, 1.95, 2.85, B - 0.25, 1.1, 0.3, ROOM, 1); s.rail(p, 3.3, 0.8); s.box(L / 2 - 9, L / 2 - 6, 3.3, 5, -1.2, 1.2, WHITE, FLOOD); for (let k = 0; k < 5; k++) for (const m of [1, -1]) s.box(-L / 2 + 2 + k * 3, -L / 2 + 2.7 + k * 3, 0.3, 1.0, m > 0 ? B - 0.1 : -B - 0.12, m > 0 ? B + 0.12 : -B + 0.1, BLACK);
  for (let i = 0; i < s.pos.length; i += 3) { h.pos.push(s.pos[i] + x, s.pos[i + 1], s.pos[i + 2] + z); } h.col.push(...s.col); h.night.push(...s.night);
}

export interface Ship { obj: THREE.Group; pools: THREE.Mesh }
export function casinoShip(name: string, L: number): Ship {
  const g = /royale/i.test(name) ? royale(L) : /big daddy/i.test(name) ? bigDaddy(L) : /jaqk/i.test(name) ? liner(name, L, 0x23305a, hueLight(0.6, 1.9), 3) : /casino pride/i.test(name) ? liner(name, L, 0x2a5aa0, hueLight(0.82, 1.9), 3) : /king/i.test(name) ? liner(name, L, 0x7a2430, hueLight(0.98, 1.7), 2) : liner(name, L, 0x2a2f45, GOLDEN, L > 100 ? 5 : 4);
  const B = /big daddy/i.test(name) ? 11 : /royale/i.test(name) ? 8.6 : Math.min(8.5, L * 0.115), h = new Hull(); const big = /big daddy/i.test(name); launch(h, big ? L * 0.1 : -L * 0.12, B + 3.1); if (L > 70) launch(h, L * (big ? 0.33 : 0.14), B + 3.1, 14); g.add(h.mesh());
  const c: V3 = /jaqk/i.test(name) ? hueLight(0.6, 0.7) : /casino pride/i.test(name) ? hueLight(0.82, 0.7) : /king/i.test(name) ? hueLight(0.98, 0.6) : [0.95, 0.55, 0.16];
  return { obj: g, pools: waterPools([{ x: 0, z: 0, a: L * 0.62, b: B + 48, c }]) };
}

function paradise(name: string, ink: string): THREE.Group {
  const g = new THREE.Group(), h = new Hull(), a = -16, b = 17, B = 4.3;
  h.loft(plan(a + 0.6, b - 3.4, B - 0.7, 6, 0.2), -0.7, plan(a, b - 1.4, B, 7, 0.2), 1.3, BLACK, OFF); h.loft(plan(a, b - 1.4, B, 7, 0.2), 1.3, plan(a, b, B, 7.4, 0.2), 2.1, WHITE, [0.2, 0.15, 0.09], 0xb9b2a2);
  const d1 = plan(a + 0.3, b - 7, B - 0.15, 3, 0.55), d2 = plan(a + 0.3, b - 8.5, B - 0.15, 3, 0.55), top = plan(a + 0.1, b - 7.6, B + 0.05, 3.2, 0.55);
  h.loft(d1, 2.1, d1, 4.5, WHITE, [0.26, 0.2, 0.13]); h.loft(d2, 4.5, d2, 6.8, WHITE, [0.26, 0.2, 0.13]); h.loft(top, 6.8, top, 7.0, 0xc9c2b0, OFF, 0x7a5a3c);
  h.panes(a + 1.2, b - 11, 2.75, 3.75, B - 0.15, 1.35, 0.4, [1.3, 0.95, 0.6], 0.8); h.panes(a + 1.2, b - 12, 5.6, 6.45, B - 0.15, 1.35, 0.4, [1.3, 0.95, 0.6], 0.75);
  h.end(a + 0.3, 2.6, 3.7, B - 0.5); h.end(a + 0.3, 5.3, 6.3, B - 0.5); h.ring(plan(a - 0.05, b - 0.5, B + 0.06, 7.2, 0.2), 2.0, 0.07, 0xffe2b0, GOLDEN); h.ring(plan(a + 0.2, b - 7.2, B, 3, 0.55), 4.5, 0.07, 0xffe2b0, GOLDEN); h.ring(top, 7.0, 0.07, 0xffe2b0, GOLDEN); h.rail(top, 7.0, 1.05); h.rail(plan(b - 9, b - 0.4, B - 0.5, 7, 0.2), 2.1, 0.9);
  // the open deck under its frame of bulbs, people dancing
  const F: Plan = [[a + 0.4, -B + 0.2], [b - 12, -B + 0.2], [b - 12, B - 0.2], [a + 0.4, B - 0.2]]; h.ring(F, 9.9, 0.06, 0xffe2b0, WARM); for (let k = 0; k <= 6; k++) { const x = a + 0.4 + k * (b - 12.4 - a) / 6; for (const m of [1, -1]) h.line([x, 7, m * (B - 0.2)], [x, 9.9, m * (B - 0.2)], 0.05, RAIL); h.bulbs([x, 9.8, -B + 0.2], [x, 9.8, B - 0.2], WARM.map(v => v * 1.7) as V3); }
  for (const m of [1, -1]) h.bulbs([a + 0.4, 9.75, m * (B - 0.2)], [b - 12, 9.75, m * (B - 0.2)], WARM.map(v => v * 1.7) as V3, 0.1, 0.8);
  h.people(46, a + 1, b - 12.6, 7.0, B - 0.8, [2.2, 1.3, 0.7]);
  h.box(b - 12, b - 8.6, 7.0, 9.5, -B + 1, B - 1, WHITE, [0.3, 0.24, 0.16]); h.panes(b - 11.6, b - 9, 8.1, 9.0, B - 1, 1.0, 0.25, ROOM, 1); h.face([[b - 8.55, 8.0, -B + 1.3], [b - 8.55, 8.0, B - 1.3], [b - 8.55, 9.1, B - 1.3], [b - 8.55, 9.1, -B + 1.3]], GLASS, [0.3, 0.24, 0.16], [0, 8, 0]); h.ring([[b - 12.2, -B + 0.8], [b - 8.4, -B + 0.8], [b - 8.4, B - 0.8], [b - 12.2, B - 0.8]], 9.6, 0.07, 0xffe2b0, GOLDEN); mast(h, b - 10.4, 9.6, 2);
  g.add(h.mesh()); sides(g, () => sign(name.toUpperCase().split('').join(' '), 15, 1.15, { font: '700 %px Verdana, sans-serif', ink, outline: '#6a1408', glow: 2.0 }), a + 14, 5.02, B + 0.02); return g;
}
function princesa(): THREE.Group {
  const g = new THREE.Group(), h = new Hull(), a = -14, b = 14, B = 5.2, CREAM = 0xefe6cf, lit: V3 = [0.42, 0.34, 0.2];
  for (const m of [1, -1]) { const s = (p: Plan): Plan => p.map(([x, z]) => [x, z + m * (B - 1.35)]); h.loft(s(plan(a, b - 1, 1.0, 6, 0.08)), -0.7, s(plan(a, b + 1, 1.35, 7, 0.08)), 1.9, WHITE, [0.14, 0.12, 0.08]); h.loft(s(plan(a - 0.03, b - 0.2, 1.3, 6.8, 0.08)), 0.9, s(plan(a - 0.03, b + 0.2, 1.4, 6.9, 0.08)), 1.2, 0xa8322a); }
  const deck: Plan = [[a, -B], [b - 3, -B], [b - 3, B], [a, B]], cab: Plan = [[a + 0.6, -B + 0.4], [b - 5, -B + 0.4], [b - 5, B - 0.4], [a + 0.6, B - 0.4]], up: Plan = [[a, -B], [b - 4, -B], [b - 4, B], [a, B]];
  h.loft(deck, 1.7, deck, 2.1, WHITE, [0.2, 0.16, 0.1], 0xb9b2a2); h.loft(cab, 2.1, cab, 5.0, CREAM, lit); h.loft(up, 5.0, up, 5.3, WHITE, lit, 0x3a5a48, [0.03, 0.42, 0.12]);
  const arch = (cx: number, w: number, f: (u: number, y: number) => V3, from: V3) => { const p: V3[] = [f(cx - w / 2, 2.6), f(cx + w / 2, 2.6)]; for (let k = 0; k <= 6; k++) { const t = k / 6 * Math.PI; p.push(f(cx + Math.cos(t) * w / 2, 3.8 + Math.sin(t) * w / 2)); } h.face(p, GLASS, [1.25, 0.85, 0.42], from); };
  for (const m of [1, -1]) for (let k = 0; k < 10; k++) arch(a + 2 + k * 2.05, 1.45, (u, y) => [u, y, m * (B - 0.34)], [0, 3, 0]); for (let k = 0; k < 4; k++) arch(-3.45 + k * 2.3, 1.6, (u, y) => [b - 4.94, y, u], [0, 3, 0]);
  h.rail(up, 5.3, 1.1); for (const m of [1, -1]) h.face([[a, 5.35, m * (B + 0.06)], [b - 4, 5.35, m * (B + 0.06)], [b - 4, 6.1, m * (B + 0.06)], [a, 6.1, m * (B + 0.06)]], CREAM, [0.7, 0.5, 0.24], [0, 5, 0]); h.end(a + 0.6, 2.8, 4.2, B - 1); h.ring(up, 5.28, 0.07, 0xffe2b0, GOLDEN); h.ring(deck, 2.05, 0.06, 0xffe2b0, WARM);
  // a canopy aft over the bar, red and gold bulbs strung forward to the sign, the dance floor between
  const can: Plan = [[a + 0.3, -B + 0.4], [a + 9, -B + 0.4], [a + 9, B - 0.4], [a + 0.3, B - 0.4]]; h.loft(can, 7.9, can, 8.1, 0xe8dcb8, [0.5, 0.36, 0.16]); for (const [x, z] of can) h.line([x, 5.3, z], [x, 7.9, z], 0.07, WHITE); h.box(a + 1, a + 2.2, 5.3, 6.5, -B + 1.5, B - 1.5, 0x6a4a30, [0.3, 0.18, 0.08]);
  for (const m of [1, -1]) h.bulbs([a + 9, 8.1, m * (B - 0.4)], [b - 5, 8.4, m * 3.2], [2.6, 0.5, 0.2], 0.7, 0.8); h.bulbs([a + 9, 8.1, 0], [b - 5, 8.4, 0], [2.4, 1.4, 0.4], 0.8, 0.8); for (const z of [-3.2, 0, 3.2]) h.line([b - 5, 5.3, z], [b - 5, 8.4, z], 0.06, WHITE);
  h.people(40, a + 3, b - 6, 5.3, B - 0.8, [0.9, 1.9, 0.8]); h.box(a + 2, a + 6, 8.1, 9.6, -1.6, 1.6, WHITE, lit); mast(h, a + 4, 9.6, 1.8);
  g.add(h.mesh()); const f = sign('Princesa Cruise', 7.4, 1.7, { font: 'italic 700 %px "Segoe Script", "Brush Script MT", cursive', ink: '#fff6f8', outline: '#c04a86', glow: 2.0 }); f.position.set(b - 4.85, 7.55, 0); f.rotation.y = Math.PI / 2; g.add(f); sides(g, () => sign('PRINCESA', 8, 0.8, { font: '700 %px Georgia, serif', ink: '#8a2a3a', glow: 1.0 }), 0, 1.45, B + 0.03); return g;
}
export const CRUISES = ['Paradise', 'Princesa', 'Santa Monica'] as const;
export function cruiseBoat(name: string): Ship {
  const g = name === 'Princesa' ? princesa() : name === 'Paradise' ? paradise(name, '#ffb648') : paradise(name, '#9fe0ff');
  const pools: Pool[] = [{ x: 0, z: 0, a: 24, b: 38, c: name === 'Princesa' ? [0.7, 0.62, 0.3] : [1.15, 0.56, 0.14] }]; return { obj: g, pools: waterPools(pools) };
}
