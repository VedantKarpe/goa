// Goa's trains, modelled after the real rolling stock: the round-roofed ICF coaches (navy with a pale blue band along the
// windows, barred windows, ventilators on the roof), the LHB coaches, the glass-roofed Vistadome, the white Vande Bharat
// with its long nose, the big diesel with its narrow hood and walkways, and the flat-faced electric. Real sizes: a coach
// is 3.2 m wide and stands 4 m above the rail; under it two bogies, battery boxes and tanks. Metres; x runs along the
// train (towards its front), y = 0 is the top of the rail.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const parts: THREE.BufferGeometry[] = [];
function add(g: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0) {
  const gm = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = new Float32Array(gm.attributes.position.count * 3); gm.translate(x, y, z);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  gm.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (gm.attributes.uv) gm.deleteAttribute('uv'); parts.push(gm);
}
const box = (l: number, h: number, w: number, hex: number, x: number, y: number, z = 0) => add(new THREE.BoxGeometry(l, h, w), hex, x, y, z);
const take = () => { const g = mergeGeometries(parts)!; parts.length = 0; return g; };

/** A shape's cross-section from the sill up to the middle of the roof (one side): half width and height at each corner,
 *  and the colour of the strip that runs from there to the next. */
type Sect = [number, number, number][];
/** A body drawn along x through sections (all with as many corners), both sides, the roof rounded, its ends closed. */
function loft(at: { x: number; s: Sect }[], end: number | null = null) {
  const P: number[] = [], N: number[] = [], C: number[] = [], c = new THREE.Color(), n = at[0].s.length;
  // the outward direction at each corner: strips that meet at a gentle angle share it (a round roof), others keep their own
  const dir = (s: Sect, k: number): [number, number] => { const a = s[k], b = s[k + 1], dw = b[0] - a[0], dh = b[1] - a[1], L = Math.hypot(dw, dh) || 1; return [dh / L, -dw / L]; };
  const corner = (s: Sect, k: number, i: number): [number, number] => { const o = dir(s, k), j = i === k ? k - 1 : k + 1; if (j < 0) return o; if (j > n - 2) return i === n - 1 ? [0, 1] : o; const q = dir(s, j); if (o[0] * q[0] + o[1] * q[1] < 0.75) return o; const x = o[0] + q[0], y = o[1] + q[1], L = Math.hypot(x, y); return [x / L, y / L]; };
  for (let m = 1; m < at.length; m++) {
    const A = at[m - 1], B = at[m];
    for (let k = 0; k < n - 1; k++) for (const sd of [1, -1]) {
      c.setHex(A.s[k][2]);
      const v = [[A, k], [B, k], [B, k + 1], [A, k + 1]].map(([S, i]) => { const T = S as typeof A, [w, h] = T.s[i as number], [nw, nh] = corner(T.s, k, i as number), sl = -(B.s[k][0] - A.s[k][0] + (B.s[k][1] - A.s[k][1])) / (B.x - A.x || 1) * 0.6; return [T.x, h, w * sd, sl, nh, nw * sd]; });
      for (const q of sd > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [x, y, z, nx, ny, nz] = v[q], L = Math.hypot(nx, ny, nz) || 1; P.push(x, y, z); N.push(nx / L, ny / L, nz / L); C.push(c.r, c.g, c.b); }
    }
  }
  if (end !== null) for (const [S, sx] of [[at[0], -1], [at[at.length - 1], 1]] as const) {
    c.setHex(end); const s = S.s;
    for (let k = 0; k < n - 1; k++) {
      const q = [[s[k][1], s[k][0]], [s[k][1], -s[k][0]], [s[k + 1][1], -s[k + 1][0]], [s[k + 1][1], s[k + 1][0]]];
      for (const i of sx > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { P.push(S.x, q[i][0], q[i][1]); N.push(sx, 0, 0); C.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); parts.push(g);
}
/** A flat panel on both sides of a body, `out` metres from the middle. */
function panel(l: number, h: number, hex: number, x: number, y: number, out: number) {
  for (const sd of [1, -1]) add(new THREE.PlaneGeometry(l, h).rotateY(sd > 0 ? 0 : Math.PI), hex, x, y, out * sd);
}
const smooth = (n: number, w: number, y: number, top: number, hex: number): Sect => Array.from({ length: n + 1 }, (_, k) => { const a = k / n * Math.PI / 2; return [w * Math.cos(a), y + (top - y) * Math.sin(a), hex]; });

const IRON = 0x26262a, STEEL = 0x55555a, RUST = 0x4a3a30, GLASS = 0x18222e;
/** A bogie: its two side frames, springs and axle boxes, the wheels between them. */
function bogie(x: number, axles: number, r = 0.46, gap = 2.9) {
  const L = gap * (axles - 1);
  for (const sd of [1, -1]) {
    box(L + 1.2, 0.26, 0.16, IRON, x, 0.66, sd * 1.06);
    for (let k = 0; k < axles; k++) { const X = x - L / 2 + k * gap; add(new THREE.CylinderGeometry(r, r, 0.13, 14).rotateX(Math.PI / 2), STEEL, X, r, sd * 0.82); add(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.03, 12).rotateX(Math.PI / 2), RUST, X, r, sd * 0.9); box(0.34, 0.34, 0.2, 0x35302c, X, r, sd * 1.12); }
    for (let k = 1; k < axles; k++) { const X = x - L / 2 + (k - 0.5) * gap; for (const e of [-0.24, 0.24]) add(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 7), 0x6a5a30, X + e, 0.9, sd * 1.08); }
  }
  for (let k = 0; k < axles; k++) add(new THREE.CylinderGeometry(0.08, 0.08, 1.7, 6).rotateX(Math.PI / 2), IRON, x - L / 2 + k * gap, r);
  box(0.5, 0.3, 2.1, IRON, x, 0.72);
}
/** What joins one coach to the next: the buffers, the coupling and the dark gangway between them. */
function ends(L: number, gang: boolean, both: 1 | 0 = 1) {
  for (const e of both ? [1, -1] : [-1]) {
    for (const z of [0.98, -0.98]) { add(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 8).rotateZ(Math.PI / 2), STEEL, e * (L / 2 + 0.2), 1.08, z); add(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12).rotateZ(Math.PI / 2), 0x3c3c40, e * (L / 2 + 0.42), 1.08, z); }
    box(0.5, 0.2, 0.2, IRON, e * (L / 2 + 0.24), 1.02);
    if (gang) { box(0.44, 2.3, 1.5, 0x232326, e * (L / 2 + 0.22), 2.36); for (const k of [0.08, 0.22, 0.36]) box(0.05, 2.42, 1.64, 0x38383c, e * (L / 2 + k), 2.38); }
  }
}
function under(L: number, acs: boolean) {
  box(L - 0.4, 0.2, 2.7, IRON, 0, 1.12);
  for (const sd of [1, -1]) {
    box(2.2, 0.55, 0.5, 0x3a3a3e, -1.9, 0.76, sd * 1.05); box(1.5, 0.5, 0.5, 0x45403a, 1.0, 0.78, sd * 1.05); box(0.9, 0.4, 0.45, 0x2f3a44, 3.1, 0.82, sd * 1.05);
    if (acs) box(2.6, 0.6, 0.55, 0x505258, 5.3 - 10.6 * (sd > 0 ? 0 : 1), 0.74, sd * 1.05);
  }
  add(new THREE.CylinderGeometry(0.28, 0.28, 2.4, 10).rotateZ(Math.PI / 2), 0x3e3e42, -4.6, 0.72, 0);
}

export interface CoachLook { L: number; body: number; band: number; line: number; roof: number; door: number; kind: 'icf' | 'lhb' | 'dome' }
/** A coach: `L` metres of body. */
export function coachGeo(o: CoachLook): THREE.BufferGeometry {
  const { L, body, band, line, roof } = o, W = 1.62, icf = o.kind === 'icf', y1 = 2.0, y2 = 3.02;
  // the side: the sill, the body below the windows, a thin line, the window band, a thin line, up to the gutter; the roof
  const side: Sect = [[W - 0.07, 1.14, body], [W, 1.42, body], [W, y1 - 0.09, line], [W, y1, band], [W, y2, line], [W, y2 + 0.07, body], [W - 0.03, 3.36, 0x7c7f82], [W - 0.05, 3.42, roof]];
  const arc = smooth(5, W - 0.07, 3.42, icf ? 4.02 : 4.05, roof), sec: Sect = [...side, ...arc.slice(1)]; sec[side.length - 1] = [W - 0.07, 3.42, roof];
  loft([{ x: -L / 2, s: sec }, { x: L / 2, s: sec }], body);
  // the doors: two a side, by the ends, set in dark frames, a small window in each, yellow grab rails, steps below
  const dx = L / 2 - (icf ? 1.15 : 1.35);
  for (const e of [1, -1]) {
    panel(0.92, 2.06, 0x23262b, e * dx, 2.2, W + 0.012); panel(0.78, 1.94, o.door, e * dx, 2.2, W + 0.03); panel(0.42, 0.62, GLASS, e * dx, 2.66, W + 0.05);
    for (const sd of [1, -1]) { for (const g of [-0.56, 0.56]) box(0.05, 1.15, 0.05, 0xe8c23a, e * dx + g, 2.0, sd * (W + 0.07)); box(0.8, 0.05, 0.3, STEEL, e * dx, 0.86, sd * (W - 0.12)); box(0.8, 0.05, 0.26, STEEL, e * dx, 0.55, sd * (W - 0.1)); }
    panel(0.42, 0.42, 0xc9ced2, e * (dx - 1.05), 2.72, W + 0.02);   // the toilet's frosted pane
  }
  // the windows, one by one
  const free = L - 2 * (L / 2 - dx) - 4.0;
  if (o.kind === 'dome') { const n = 7, st = free / n; for (let k = 0; k < n; k++) { const X = -free / 2 + st * (k + 0.5); panel(st - 0.22, 1.5, 0x2a2c30, X, 2.45, W + 0.015); panel(st - 0.36, 1.36, 0x24435a, X, 2.45, W + 0.03); } }
  else if (icf) {
    const n = 20, st = free / n;
    for (let k = 0; k < n; k++) {
      const X = -free / 2 + st * (k + 0.5), w = st * 0.66; panel(w + 0.12, 0.8, 0xaab4bc, X, 2.52, W + 0.012); panel(w, 0.68, GLASS, X, 2.52, W + 0.028);
      for (const b of [-0.2, 0, 0.2]) panel(w, 0.035, 0x9aa2a8, X, 2.52 + b, W + 0.045);   // the bars across an open window
      if (k % 5 === 2) panel(w, 0.3, 0x7f8f98, X, 2.71, W + 0.05);   // a shutter half down here and there
    }
  } else { const n = 9, st = free / n; for (let k = 0; k < n; k++) { const X = -free / 2 + st * (k + 0.5); panel(st - 0.55, 0.92, 0x2a2c30, X, 2.5, W + 0.012); panel(st - 0.68, 0.8, GLASS, X, 2.5, W + 0.028); } }
  panel(1.5, 0.2, 0xf2efe4, 0, 1.7, W + 0.015); panel(0.5, 0.2, 0xf2c230, L / 2 - 3.1, 1.7, W + 0.015);   // the route board and the coach's number
  // the roof
  if (icf) for (let k = 0; k < 10; k++) for (const z of [0.62, -0.62]) add(new THREE.CylinderGeometry(0.13, 0.17, 0.2, 7), 0x8f9294, -L / 2 + 1.6 + k * (L - 3.2) / 9, 3.98, z);
  else if (o.kind === 'dome') { const n = 9, st = (L - 7) / n; for (let k = 0; k < n; k++) for (const sd of [1, -1]) add(new THREE.PlaneGeometry(st - 0.25, 0.95).rotateX(-Math.PI / 2 + sd * 0.42), 0x2f5a74, -(L - 7) / 2 + st * (k + 0.5), 3.95, sd * 0.68); }
  else { for (const e of [1, -1]) { box(2.6, 0.2, 1.7, 0x7e8184, e * (L / 2 - 2.6), 4.06); for (const q of [-0.6, 0.6]) add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), 0x3a3c40, e * (L / 2 - 2.6) + q, 4.18); } for (let k = 0; k < 14; k++) box(0.05, 0.05, 2.0, 0x8a8d90, -L / 2 + 5 + k * (L - 10) / 13, 4.0); }
  under(L, !icf); ends(L, true); for (const e of [1, -1]) bogie(e * (L / 2 - 3.3), 2, 0.457, icf ? 2.9 : 2.56);
  return take();
}

/** The big diesel (the WDG-4 and WDP-4 that work the ghats): a cab near the front behind a short nose, a long hood
 *  narrower than the deck, walkways with hand rails, the radiator flaring out at the back, a fuel tank between the bogies. */
export function dieselGeo(body: number, stripe: number, cream: number): THREE.BufferGeometry {
  const L = 19.6, deck = 1.62, roof = 0x3a3d42;
  box(L, 0.28, 3.0, IRON, 0, deck - 0.14); panel(L, 0.24, stripe, 0, deck - 0.13, 1.512);
  const hood = (w: number, top: number): Sect => [[w, deck, body], [w, 2.05, cream], [w, 2.32, body], [w, top - 0.42, body], ...smooth(3, w, top - 0.32, top, roof).map(q => q)];
  loft([{ x: -L / 2 + 0.9, s: hood(1.02, 3.95) }, { x: 4.6, s: hood(1.02, 3.95) }], body);   // the long hood
  loft([{ x: 7.0, s: hood(1.0, 3.0) }, { x: 8.7, s: hood(1.0, 2.9) }, { x: 9.2, s: hood(0.86, 2.6) }], body);   // the nose
  const cab = (w: number, top: number): Sect => [[w, deck - 0.3, body], [w, 2.05, cream], [w, 2.32, body], [w, 3.5, body], ...smooth(3, w, 3.6, top, roof)];
  loft([{ x: 4.5, s: cab(1.5, 4.12) }, { x: 6.95, s: cab(1.5, 4.12) }, { x: 7.15, s: cab(1.42, 4.02) }], body);   // the cab
  panel(0.85, 0.72, GLASS, 5.2, 3.12, 1.52); panel(0.85, 0.72, GLASS, 6.25, 3.12, 1.52);
  for (const z of [0.95, -0.95]) { box(0.05, 0.72, 0.8, GLASS, 7.17, 3.3, z * 0.78); box(0.05, 0.6, 0.6, GLASS, 4.48, 3.4, z * 1.32); }
  box(0.12, 0.3, 0.7, 0xf6eec4, 7.18, 3.86); for (const z of [0.16, -0.16]) add(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10).rotateZ(Math.PI / 2), 0xfff6d8, 9.24, 2.3, z);   // the headlamps
  box(0.05, 0.26, 1.3, 0xf2c230, 9.24, 1.95);
  // the hood's doors and grilles, its fans, the exhaust, the flared radiator
  for (let k = 0; k < 9; k++) panel(1.0, 1.05, k > 5 ? 0x2c3036 : new THREE.Color(body).multiplyScalar(0.86).getHex(), 3.7 - k * 1.12, 2.92, 1.035);
  loft([{ x: -8.3, s: [[1.02, 3.1, body], [1.42, 3.45, 0x2c3036], [1.42, 3.98, roof], [0.6, 4.08, roof], [0, 4.1, roof]] }, { x: -4.6, s: [[1.02, 3.1, body], [1.42, 3.45, 0x2c3036], [1.42, 3.98, roof], [0.6, 4.08, roof], [0, 4.1, roof]] }], roof);
  for (const X of [-7.4, -5.6]) { add(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 16), 0x55595e, X, 4.13); add(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 14), 0x1c1e20, X, 4.2); }
  add(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 14), 0x55595e, 2.8, 4.0); box(1.1, 0.26, 0.5, 0x1e1e20, 0.4, 4.05); box(1.6, 0.18, 1.5, 0x4a4e54, -1.9, 4.0);
  for (const sd of [1, -1]) {   // the hand rails along the walkways, and at the front
    for (const [a, b] of [[-L / 2 + 0.3, 4.3], [7.3, 9.6]]) { box(b - a, 0.045, 0.045, 0xe8e4d4, (a + b) / 2, deck + 0.98, sd * 1.44); const n = Math.max(1, Math.round((b - a) / 1.6)); for (let k = 0; k <= n; k++) box(0.045, 0.98, 0.045, 0xe8e4d4, a + (b - a) * k / n, deck + 0.49, sd * 1.44); }
    for (const e of [1, -1]) for (const y of [0.55, 0.9, 1.25]) box(0.36, 0.05, 0.5, STEEL, e * (L / 2 - 0.3), y, sd * 1.24);
  }
  add(new THREE.CylinderGeometry(0.62, 0.62, 5.2, 14).rotateZ(Math.PI / 2).scale(1, 0.72, 1.9), 0x34363a, 0, 0.92);
  for (const e of [1, -1]) box(0.16, 0.62, 2.7, e > 0 ? stripe : IRON, e * (L / 2 + 0.02), 0.72);
  ends(L, false); for (const e of [1, -1]) bogie(e * 6.6, 3, 0.546, 1.85); return take();
}

/** The electric (a WAP-7): full width, a flat raked face at each end, a coloured band low along it, two folded pantographs. */
export function electricGeo(body: number, band: number): THREE.BufferGeometry {
  const L = 19.6, sec = (w: number, top: number, lo = 1.2): Sect => [[w - 0.04, lo, band], [w, 1.9, 0xf2f0e8], [w, 2.0, body], [w, 3.3, band], [w, 3.46, body], ...smooth(4, w - 0.02, 3.5, top, 0x6a6e72)];
  loft([{ x: -L / 2, s: sec(1.3, 3.55) }, { x: -L / 2 + 0.75, s: sec(1.55, 3.85) }, { x: -L / 2 + 0.95, s: sec(1.55, 3.88) }, { x: L / 2 - 0.95, s: sec(1.55, 3.88) }, { x: L / 2 - 0.75, s: sec(1.55, 3.85) }, { x: L / 2, s: sec(1.3, 3.55) }], body);
  for (const e of [1, -1]) {
    for (const z of [0.62, -0.62]) box(0.06, 0.72, 1.02, GLASS, e * (L / 2 + 0.015), 2.85, z);
    box(0.06, 0.24, 0.6, 0xfff6d8, e * (L / 2 + 0.02), 3.42); for (const z of [0.85, -0.85]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10).rotateZ(Math.PI / 2), 0xfff6d8, e * (L / 2 + 0.03), 1.75, z);
    panel(0.62, 0.62, GLASS, e * (L / 2 - 1.55), 2.75, 1.57); panel(0.62, 1.85, new THREE.Color(body).multiplyScalar(0.82).getHex(), e * (L / 2 - 2.5), 2.2, 1.565); box(0.16, 0.6, 2.7, band, e * (L / 2 + 0.02), 0.78);
    const X = e * (L / 2 - 4.2); for (const z of [0.7, -0.7]) box(2.6, 0.06, 0.06, 0xb8342a, X, 4.1, z); for (const q of [-1.2, 0, 1.2]) box(0.07, 0.07, 1.9, 0xc8ccd0, X + q, 4.14); for (const q of [-1, 1]) for (const z of [0.6, -0.6]) add(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 7), 0x7a4a34, X + q, 3.94, z);
  }
  for (let k = 0; k < 6; k++) { panel(1.25, 0.62, 0x9a9ea2, -4.4 + k * 1.76, 2.75, 1.565); for (let j = 0; j < 4; j++) panel(1.15, 0.07, 0x5c6066, -4.4 + k * 1.76, 2.53 + j * 0.145, 1.58); }   // the air grilles, slatted
  for (const q of [-2, 0, 2]) box(1.4, 0.24, 1.5, 0x7c8084, q, 3.96);
  box(L - 0.4, 0.24, 2.7, IRON, 0, 1.1); box(4.2, 0.62, 2.5, 0x3a3c40, 0, 0.72); ends(L, false); for (const e of [1, -1]) bogie(e * 6.3, 3, 0.546, 1.85); return take();
}

/** A four-cornered patch on both sides of a body (x and y of each corner, going round), `out` metres from the middle. */
function patch(q: [number, number][], hex: number, out: number) {
  const P: number[] = [], N: number[] = [], C: number[] = [], c = new THREE.Color(hex), turn = q.reduce((a, [x, y], i) => { const [u, v] = q[(i + 1) % 4]; return a + x * v - u * y; }, 0) > 0;
  for (const sd of [1, -1]) for (const i of (sd > 0) === turn ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { P.push(q[i][0], q[i][1], out * sd); N.push(0, 0, sd); C.push(c.r, c.g, c.b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); parts.push(g);
}

/** A car of the Vande Bharat in its orange and grey (from the user's photograph, 24 Dec 2026): dark grey sides broken by
 *  slanting khaki patches, a long line of dark windows, an orange stripe under them, orange end doors and roof, big air
 *  conditioners on top, the running gear in the open. `nose`: its driving end (1 at the front of the car, -1 at the back,
 *  0 a middle car): the dark windscreen in an orange arch that sweeps from the roof down to the lamps, a blunt orange
 *  snout with a khaki middle, a black plough under it. */
export function vandeGeo(nose: 0 | 1 | -1): THREE.BufferGeometry {
  const L = 23.4, W = 1.62, NL = 5.0, f = nose || 1;
  const GREY = 0x5c605a, KHAKI = 0x9c9482, ORANGE = 0xe8541c, BLACK = 0x222428, SHIELD = 0x1a232c, CROWN = 0x7c7c78;
  // the nose, `d` metres from where it starts: how high its top is, how wide it is, how low its foot
  const tab = (t: [number, number][], d: number) => { let i = 1; while (i < t.length - 1 && t[i][0] < d) i++; const [x0, y0] = t[i - 1], [x1, y1] = t[i], k = Math.max(0, Math.min(1, (d - x0) / (x1 - x0))); return y0 + (y1 - y0) * k; };
  const TOP: [number, number][] = [[0, 4], [0.7, 3.95], [1.3, 3.78], [2.0, 3.42], [2.8, 2.94], [3.4, 2.58], [3.9, 2.36], [4.4, 2.14], [4.75, 1.88], [5, 1.5]], WIDE: [number, number][] = [[0, W], [1.6, 1.61], [2.8, 1.55], [3.6, 1.46], [4.2, 1.33], [4.7, 1.12], [5, 0.86]], FOOT: [number, number][] = [[0, 1.05], [1.4, 1.02], [2.4, 0.62], [3.2, 0.34], [4.7, 0.34], [4.94, 0.6], [5, 0.84]];
  const sec = (d: number): Sect => {
    const t = tab(TOP, d), w = tab(WIDE, d), lo = tab(FOOT, d), k = d / NL, belt = Math.min(1.95 - 0.12 * k, t - 0.18), on = d > 0.001;
    const h = (y: number) => y <= 1.95 ? lo + (y - 1.05) / 0.9 * (belt - lo) : belt + (y - 1.95) / 2.05 * (t - belt), front = d > 3.55, glass = d > 0.65 && d < 3.35;
    const low = on ? h(1.24) : 1.24, plough = on && d > 2 ? 0.86 : 1;
    return [[w * 0.95 * plough, lo, BLACK], [w, Math.max(low, on ? Math.min(0.86, belt - 0.4) : 0), front ? ORANGE : on && d > 1.6 ? KHAKI : GREY], [w, h(1.66), ORANGE], [w, h(1.9), d > 4.25 ? ORANGE : on ? BLACK : GREY], [w * (front ? 0.97 : 1), h(2.12), d > 2.7 ? (d > 4.25 ? ORANGE : BLACK) : GREY], [w * (on ? 0.985 : 1), h(3.34 - 0.36 * Math.min(1, d / 1.5)), on ? ORANGE : GREY], [w * 0.95, h(3.4), ORANGE], [w * 0.83, h(3.66), glass ? SHIELD : d > 4.4 ? ORANGE : d > 3.9 ? KHAKI : on ? (d < 0.65 ? CROWN : BLACK) : ORANGE], [w * 0.5, h(3.93), glass ? SHIELD : d > 4.4 ? ORANGE : d > 3.9 ? KHAKI : on ? (d < 0.65 ? CROWN : BLACK) : ORANGE], [0, t, ORANGE]];
  };
  const at: { x: number; s: Sect }[] = [{ x: 0, s: sec(0) }];
  if (nose) { const bx = L - NL; at.push({ x: bx, s: sec(0) }); for (const d of [0.02, 0.35, 0.66, 1.0, 1.3, 1.65, 2.0, 2.4, 2.8, 3.1, 3.36, 3.6, 3.92, 4.2, 4.45, 4.65, 4.82, 4.93, 5]) at.push({ x: bx + d, s: sec(d) }); }
  else at.push({ x: L, s: sec(0) });
  let run = at.map(q => ({ x: (q.x - L / 2) * f, s: q.s }));
  if (nose < 0) { run.reverse(); run = run.map((q, i) => ({ x: q.x, s: q.s.map((c, k) => [c[0], c[1], run[Math.min(run.length - 1, i + 1)].s[k][2]] as [number, number, number]) })); }   // (a strip takes the colour of the section it starts from: turned round, that is the next one)
  loft(run, nose ? ORANGE : GREY);
  // the sides, from the back of the car (0) to where the nose starts
  const len = nose ? L - NL : L, X = (d: number) => (d - L / 2) * f, bit = (l: number, h: number, hex: number, d: number, y: number, o: number) => panel(l, h, hex, X(d), y, W + o);
  const slant = (d0: number, d1: number, y0: number, y1: number, lean: number, hex: number, o: number) => patch([[X(d0), y0], [X(d1), y0], [X(d1 + lean), y1], [X(d0 + lean), y1]], hex, W + o);
  slant(2.6, 5.2, 1.26, 2.08, -0.9, KHAKI, 0.008); slant(8.2, 10.6, 1.26, 3.2, 1.6, KHAKI, 0.008); slant(len - 5.6, len - 3.4, 1.26, 2.08, 0.8, KHAKI, 0.008); if (!nose) slant(15.4, 17.0, 2.05, 3.2, -1.2, KHAKI, 0.008);
  slant(5.0, 6.6, 1.6, 1.96, 0.3, GREY, 0.012); slant(len - 7.6, len - 5.9, 1.6, 1.96, -0.3, GREY, 0.012);   // the stripe is broken here and there
  const w0 = 3.1, w1 = len - 3.5, n = Math.round((w1 - w0) / 2.05), st = (w1 - w0) / n;
  bit(w1 - w0, 0.98, 0x2e3438, (w0 + w1) / 2, 2.55, 0.02); for (let k = 0; k < n; k++) { bit(st - 0.24, 0.82, 0x0e151c, w0 + st * (k + 0.5), 2.55, 0.035); patch([[X(w0 + st * k + 0.3), 2.2], [X(w0 + st * k + 0.7), 2.2], [X(w0 + st * k + 1.25), 2.9], [X(w0 + st * k + 0.85), 2.9]], 0x3e4e5a, W + 0.045); }   // (a streak of sky in each pane)
  for (const d of nose ? [1.2, len - 1.0] : [1.2, len - 1.2]) {   // the doors: grey leaves with a tall pane, long bright handles
    bit(1.0, 2.0, 0x6c706a, d, 2.22, 0.018); bit(0.05, 2.0, BLACK, d, 2.22, 0.03); bit(0.4, 0.95, 0x0e151c, d - 0.24, 2.55, 0.034); bit(0.4, 0.95, 0x0e151c, d + 0.24, 2.55, 0.034);
    for (const sd of [1, -1]) for (const e of [-0.6, 0.6]) box(0.05, 1.2, 0.05, 0xb8bcbe, X(d + e), 2.0, sd * (W + 0.06));
  }
  bit(0.72, 1.98, ORANGE, 2.25, 2.24, 0.022); if (nose) bit(0.8, 1.98, ORANGE, len - 2.75, 2.24, 0.022); else bit(0.72, 1.98, ORANGE, len - 2.25, 2.24, 0.022);   // the orange panels by the doors
  if (nose) {
    const c = (d: number) => X(len + d);
    patch([[c(0.55), 2.32], [c(1.95), 2.3], [c(1.3), 2.86], [c(0.62), 2.98]], 0x0e151c, W + 0.02);   // the driver's side window
    patch([[c(0.66), 2.38], [c(1.2), 2.38], [c(0.95), 2.88], [c(0.7), 2.92]], 0x3a4a55, W + 0.03);
    for (const z of [1, -1]) {   // the lamps, in their black pods at the ends of the arch; the wipers; the horns on the roof
      const lamp = new THREE.SphereGeometry(0.17, 12, 8).scale(1.9, 0.42, 0.42).rotateZ(-f * 0.16).rotateY(z * f * 0.24); add(lamp, 0xe6eef4, c(3.72), 1.93, z * 1.39);
      add(new THREE.BoxGeometry(1.25, 0.03, 0.05).rotateZ(-f * 0.56).rotateY(z * f * 0.32), 0x050607, c(2.55), 3.17, z * 0.42);
      add(new THREE.CylinderGeometry(0.17, 0.05, 0.42, 10).rotateZ(-f * Math.PI / 2), 0x2a2b2d, c(-0.1), 4.2, z * 0.5);
    }
    box(0.12, 0.16, 1.2, 0xffc36a, c(1.02), 3.8);   // where it is going, lit over the windscreen
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 16).rotateZ(-f * 0.42), 0xf0d8d2, c(3.66), 2.475);
    add(new THREE.BoxGeometry(0.5, 0.42, 2.0), BLACK, c(4.35), 0.5);
  }
  // the roof: an air conditioner at each end with its slatted sides, a low spine between them
  for (const d of nose ? [3.4, len - 2.2] : [3.4, len - 3.4]) {
    box(3.4, 0.42, 1.75, 0xcfc8b8, X(d), 4.12); for (const sd of [1, -1]) { box(2.9, 0.26, 0.04, 0x3a3c3e, X(d), 4.14, sd * 0.89); for (let k = -4; k <= 4; k++) box(0.05, 0.26, 0.05, 0xa8a294, X(d) + k * 0.32, 4.14, sd * 0.9); }
    for (const e of [-0.85, 0.85]) add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 14), 0x2e3032, X(d) + e, 4.35);
  }
  // under the floor: the running gear in the open, equipment boxes between the bogies
  box(len - 0.4, 0.16, 2.6, IRON, X(len / 2), 1.0);
  for (const sd of [1, -1]) { box(2.0, 0.62, 0.55, 0x55534c, -2.0, 0.7, sd * 1.1); box(1.5, 0.55, 0.5, 0x3a3a38, 0.4, 0.72, sd * 1.1); box(1.8, 0.62, 0.55, 0x4a4840, 2.7, 0.7, sd * 1.1); for (const x of [-2.5, -1.5, 2.3, 3.1]) box(0.5, 0.4, 0.03, 0x2c2c2a, x, 0.72, sd * 1.385); }
  add(new THREE.CylinderGeometry(0.27, 0.27, 2.0, 10).rotateZ(Math.PI / 2), 0x4a4640, -4.4, 0.7);
  for (const e of [1, -1]) bogie(e * (L / 2 - (nose === e ? 6.0 : 3.6)), 2, 0.457, 2.6);
  for (const e of nose ? [-nose] : [1, -1]) box(0.62, 2.6, 2.3, 0x232326, e * (L / 2 + 0.14), 2.36);
  return take();
}

/** An open wagon heaped with iron ore, or a flat one (`lorry`: null). */
export function wagonGeo(L: number, body: number, ore: boolean): THREE.BufferGeometry {
  if (ore) {
    const s = (w: number): Sect => [[w, 1.15, body], [w, 1.4, body], [w, 2.95, new THREE.Color(body).multiplyScalar(0.8).getHex()], [w + 0.05, 3.05, 0x4a2618], [w - 0.35, 3.1, 0x5a2e1e], [0.5, 3.5, 0x633322], [0, 3.55, 0x633322]];
    loft([{ x: -L / 2, s: s(1.5) }, { x: L / 2, s: s(1.5) }], body); for (let k = 0; k < 7; k++) for (const sd of [1, -1]) box(0.12, 1.75, 0.1, new THREE.Color(body).multiplyScalar(0.72).getHex(), -L / 2 + 0.3 + k * (L - 0.6) / 6, 2.05, sd * 1.54);
  } else { box(L, 0.3, 3.0, body, 0, 1.2); for (const sd of [1, -1]) box(L, 0.36, 0.1, 0x3a342e, 0, 1.12, sd * 1.46); }
  box(L - 0.6, 0.2, 0.7, IRON, 0, 0.98); ends(L, false); for (const e of [1, -1]) bogie(e * (L / 2 - 1.9), 2, 0.46, 2.0); return take();
}
