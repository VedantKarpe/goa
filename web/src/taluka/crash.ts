// What a blow does to whatever you hit: weights and speeds decide it. Parked things are knocked over or shoved (Loose), a rider falls off
// his scooter, gets up and rides on (Tumble), and marks, bits and scratches stay behind (Marks). ride.ts finds the blows; life.ts moves
// the traffic that was hit.
import * as THREE from 'three';
import { Player } from '../entities/player';
import { DESIGNS, ScooterModel, type Kind } from '../entities/scooters';
import { gloss } from '../entities/scooters/kit';
import { CELL } from './land';
import { dress, STEP, type Group } from './props';
import { Fall } from './fall';
import { Thrown } from './thrown';
import type { World } from './world';
import type { Ride1 } from './life';

/** How heavy things are, kg: you on your scooter, you in your car; then what moves and what is parked, by half its length and half its breadth. */
export const YOU = 185, YOURS = 950;
export const weight = (l: number, w: number, parked = false) => l > 3 ? 8500 : w < 0.5 ? (parked ? 105 : 175) : l < 1.6 ? 430 : 1000;
/** How much of the speed comes back. */ export const BACK = 0.16;
/** Where two boxes press on each other, about: between the nearest point of each to the other's middle. */
export function touchAt(x: number, z: number, C: number, S: number, l: number, w: number, X: number, Z: number, D: number, E: number, L: number, W: number): [number, number] {
  const near = (px: number, pz: number, x: number, z: number, C: number, S: number, l: number, w: number): [number, number] => { const u = Math.max(-l, Math.min(l, (px - x) * C + (pz - z) * S)), v = Math.max(-w, Math.min(w, (pz - z) * C - (px - x) * S)); return [x + C * u - S * v, z + S * u + C * v]; };
  const a = near(X, Z, x, z, C, S, l, w), b = near(x, z, X, Z, D, E, L, W); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
/** How fast a box of this size and weight is spun by a push (jx, jz) at (rx, rz) from its middle, radians a second. */
export const spun = (rx: number, rz: number, jx: number, jz: number, m: number, l: number, w: number) => Math.max(-3.2, Math.min(3.2, (rx * jz - rz * jx) / (m * (4 * l * l + 4 * w * w) / 12)));

/** A parked thing that has been hit, from then on. */
interface Body { id: number; x0: number; x: number; y: number; z: number; h: number; f: number; vx: number; vz: number; w: number; roll: number; rv: number; two: boolean; fell: boolean; /** how far it goes over: all the way, or against the next one */ most: number; passed: boolean; l: number; b: number; cell: unknown; key: string; still: boolean }
export class Loose {
  readonly all: Body[] = []; readonly group: Group = { x: 0, z: 0, r: 400, lo: -5, hi: 60, lists: new Map(), tips: new Map() }; onFall: (x: number, z: number, k: number) => void = () => {};
  constructor(private W: World) {}
  /** The vehicle parked with its middle at (x, z), taken out of its row, if it is one. */
  take(x: number, z: number, l: number, b: number): Body | null {
    const was = this.all.find(q => Math.abs(q.x - x) < 0.02 && Math.abs(q.z - z) < 0.02); if (was) return was; const found = this.find(x, z); if (!found) return null; const [key, c, id, a, i] = found, h = -Math.atan2(a[i + 4], a[i + 3]);
    const q: Body = { id, x0: x, x: a[i] + c.group.x, y: a[i + 1], z: a[i + 2] + c.group.z, h, f: a[i + 6], vx: 0, vz: 0, w: 0, roll: 0, rv: 0, two: id < 16, fell: false, most: 1.3, passed: false, l, b, cell: c, key, still: false }; a[i + 1] = -900;
    const X = x - c.group.x, Z = z - c.group.z; for (const s of c.solid.values()) for (let k = 0; k < s.length; k += 6) if (Math.abs(s[k] - X) < 0.01 && Math.abs(s[k + 1] - Z) < 0.01) { s.splice(k, 6); k -= 6; }
    const n = Math.round(Math.sqrt(c.chart.length)), st = CELL / n, r = Math.ceil((l + 0.4) / st), ci = Math.floor(X / st), cj = Math.floor(Z / st); for (let j = Math.max(0, cj - r); j <= Math.min(n - 1, cj + r); j++) for (let k = Math.max(0, ci - r); k <= Math.min(n - 1, ci + r); k++) { const dx = (k + 0.5) * st - X, dz = (j + 0.5) * st - Z, u = Math.abs(dx * Math.cos(h) + dz * Math.sin(h)), v = Math.abs(dz * Math.cos(h) - dx * Math.sin(h)); if (u < l + 0.3 && v < b + 0.3 && c.chart[j * n + k] === 5) c.chart[j * n + k] = c.base[j * n + k]; }
    this.all.push(q); if (this.all.length > 40) this.all.shift(); return q;
  }
  private find(x: number, z: number) { for (const [key, c] of this.W.cells) { if (Math.abs(c.group.x + CELL / 2 - x) > CELL || Math.abs(c.group.z + CELL / 2 - z) > CELL) continue; for (const [id, a] of c.group.lists) if (id < 32) for (let i = 0; i < a.length; i += STEP) if (Math.abs(a[i] + c.group.x - x) < 0.3 && Math.abs(a[i + 2] + c.group.z - z) < 0.3 && a[i + 1] > -500) return [key, c, id, a, i] as const; } return null; }
  /** Is it a vehicle, that can be moved at all? */ is(x: number, z: number) { return this.all.some(q => Math.abs(q.x - x) < 0.02 && Math.abs(q.z - z) < 0.02) || !!this.find(x, z); }
  push(q: Body, vx: number, vz: number, w: number) {
    q.vx += vx; q.vz += vz; q.w = Math.max(-3.2, Math.min(3.2, q.w + w)); q.still = false; const side = vz * Math.cos(q.h) - vx * Math.sin(q.h), hard = Math.hypot(vx, vz);
    if (q.two) { if (!q.fell && hard > 0.7) { q.fell = true; q.rv = (Math.abs(side) > 0.15 ? Math.sign(side) : 1) * (0.8 + hard * 0.25); } } else q.rv += Math.max(-0.9, Math.min(0.9, side * 0.35 + (Math.abs(side) < 0.2 ? hard * 0.1 : 0)));   // (a scooter goes over; a car rocks on its springs)
  }
  update(dt: number, x: number, z: number) {
    const G = this.group; G.x = x - G.r; G.z = z - G.r; const W = this.W; if (!this.all.length && !G.lists.size) return; let moved = false;
    for (let i = this.all.length - 1; i >= 0; i--) { const q = this.all[i]; if (W.cells.get(q.key) !== q.cell) { this.all.splice(i, 1); continue; } if (q.still) continue; moved = true;
      const s = Math.hypot(q.vx, q.vz), t = Math.max(0, s - (q.two ? 6 : 6.8) * dt); if (s > 0) { q.vx *= t / s; q.vz *= t / s; } q.w -= Math.sign(q.w) * Math.min(Math.abs(q.w), 5 * dt);
      const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt, hit = W.jams(nx, nz, q.h + q.w * dt, q.l, q.b) > W.jams(q.x, q.z, q.h, q.l, q.b); if (hit || this.shut(q, nx, nz)) { q.vx *= -0.15; q.vz *= -0.15; q.w *= hit ? -0.2 : 0.5; } else { q.x = nx; q.z = nz; q.h += q.w * dt; } q.y = W.floor(q.x, q.z, q.y, 0, true) ?? q.y; if (t > 0.3 || Math.abs(q.w) > 0.4) W.drag('p' + q.x0, q.x, q.y, q.z, q.h, q.l, q.b, t / 4 + Math.abs(q.w) * 0.2, q.fell);
      if (q.two) { if (q.fell) { q.rv += Math.sign(q.roll || q.rv) * (3 + 13 * Math.sin(Math.min(1.5, Math.abs(q.roll)))) * dt; q.roll += q.rv * dt; if (!q.passed && Math.abs(q.roll) > 0.3) this.pass(q); if (Math.abs(q.roll) > q.most) { if (Math.abs(q.rv) > 1.2) this.onFall(q.x, q.z, Math.min(1, Math.abs(q.rv) / 5)); q.roll = Math.sign(q.roll) * q.most; q.rv *= -0.18; if (Math.abs(q.rv) < 0.25) q.rv = 0; } } } else { q.rv += (-q.roll * 70 - q.rv * 4.5) * dt; q.roll += q.rv * dt; }
      if (t < 0.02 && Math.abs(q.w) < 0.02 && Math.abs(q.rv) < 0.02 && (q.two ? !q.fell || Math.abs(q.roll) > q.most - 0.05 : Math.abs(q.roll) < 0.002)) { q.still = true; q.vx = q.vz = q.w = q.rv = 0; if (!q.two) q.roll = 0; } }
    if (moved) W.changed = true;
    const n = new Map<number, Body[]>(); for (const q of this.all) { const l = n.get(q.id); if (l) l.push(q); else n.set(q.id, [q]); } G.lists.clear(); G.tips!.clear();
    for (const [id, l] of n) { const a = new Float32Array(l.length * STEP), t = new Float32Array(l.length); l.forEach((q, i) => { const s = Math.abs(Math.sin(q.roll)); a.set([q.x - G.x, q.y + (q.two ? 0.24 * s : 0), q.z - G.z, Math.cos(-q.h), Math.sin(-q.h), 1, q.f], i * STEP); t[i] = q.roll; }); G.lists.set(id, a); G.tips!.set(id, t); }
  }
  /** Down like dominoes: the one standing close by on the side it falls to goes over too, and this one comes to rest against it. */
  private pass(q: Body) {
    q.passed = true; const s = Math.sign(q.roll), C = Math.cos(q.h), S = Math.sin(q.h), o: number[][] = []; this.W.boxes(q.x, q.z, o); let best: number[] | null = null, near = 1.15;
    for (const e of o) { const dx = e[0] - q.x, dz = e[1] - q.z, u = Math.abs(dx * C + dz * S), v = (dz * C - dx * S) * s; if (v > 0.1 && v < near && u < 0.9 && e[5] < 0.6 && e[4] < 1.2) { near = v; best = e; } } if (!best) return;
    const n = this.take(best[0], best[1], best[4], best[5]); if (!n || n === q || !n.two) return; q.most = near < 0.45 ? 0.8 : 1.02; if (n.fell) return; const k = Math.sign(Math.cos(n.h - q.h)) || 1; n.fell = true; n.still = false; n.rv = s * k * Math.max(1.1, Math.abs(q.rv) * 0.8);
  }
  private shut(q: Body, x: number, z: number) { const o: number[][] = []; this.W.boxes(x, z, o); return o.some(e => Math.hypot(e[0] - q.x, e[1] - q.z) > 0.05 && Math.hypot(e[0] - x, e[1] - z) < Math.hypot(e[0] - q.x, e[1] - q.z) && Math.hypot(e[0] - x, e[1] - z) < (e[4] + q.l) * 0.5 + (e[5] + q.b) * 0.5); }
  /** Their outlines, as the standing ones have theirs (world.ts). */
  boxes(x: number, z: number, out: number[][]) { for (const q of this.all) { if (Math.abs(q.x - x) > 7 || Math.abs(q.z - z) > 7 || out.some(o => o[0] === q.x && o[1] === q.z)) continue; out.push([q.x, q.z, Math.cos(q.h), Math.sin(q.h), q.l, q.two && q.fell ? 0.5 : q.b]); } }
  of(x: number, z: number) { return this.all.find(q => q.x === x && q.z === z); }
}

/** One rider of the traffic, off his scooter: as you fall, get up and ride on, so does he. (One at a time.) */
export class Tumble {
  readonly holder = new THREE.Group(); private made = new Map<number, { m: ScooterModel; p: Player; man: Thrown }>(); private now: { m: ScooterModel; p: Player; man: Thrown } | null = null; private c: Ride1 | null = null; private fall = new Fall(); private x = 0; private z = 0; private h = 0; private v = 0; private y = 0; onSound: (what: 'skid' | 'scrape' | 'down', k: number, x: number, z: number) => void = () => {};
  constructor(private W: World, private env: THREE.Texture | null) { this.holder.add(this.fall.bits); this.fall.onSound = (w, k) => this.onSound(w, k * 0.7, this.x, this.z); }
  get busy() { return !!this.c; } get at() { const m = this.now?.man; return this.c && m && m.active && m.stage !== 'on' ? m : null; }
  /** Makes the look of rider `i` ready, off the road. */
  make(i: number) {
    let q = this.made.get(i); if (q) return q; const k = (Object.keys(DESIGNS) as Kind[])[i % 4], ps = Object.values(DESIGNS[k].paints), sm = gloss(null); sm.envMapIntensity = 1.15; const m = new ScooterModel(DESIGNS[k], ps[(i * 3 + 1) % ps.length], { material: sm }), p = new Player({ env: null, scale: 1, fine: 0.4 }); void this.env; m.obj.rotation.order = 'YXZ'; m.turn(0); p.ride(m); p.update(0.4, 8, false); dress(p.boy.obj, i); const W = this.W;
    for (const o of [m.obj, p.boy.obj]) o.traverse(e => { const g = e as THREE.Mesh; if (g.name === 'shade') g.visible = false; if (!g.isMesh) return; g.castShadow = g.receiveShadow = true; if ((g.material as THREE.Material).type === 'MeshLambertMaterial') g.material = sm; });
    const man = new Thrown(p, { y: (x, z) => W.floor(x, z, this.y, 0, true) ?? W.land.h(x, z) + 0.02, solid: (x, z, up) => W.at(x, z) === 3 || (up < 1.4 && !!W.life.hit(x, z, this.y, 0.1) && W.life.hit(x, z, this.y, 0.1) !== this.c) || (up < 1.4 && W.touch(x, z, 0.12) > 0) }); q = { m, p, man }; this.made.set(i, q); m.obj.visible = p.obj.visible = false; this.holder.add(m.obj, p.obj); return q;
  }
  go(c: Ride1, vx: number, vz: number, w: number) {
    if (this.c) return false; const q = this.now = this.make(c.id - 130); this.c = c; c.down = true; this.x = c.x; this.z = c.z; this.h = c.h; this.y = c.y; const C = Math.cos(c.h), S = Math.sin(c.h), side = Math.sign(vz * C - vx * S) || 1, v = Math.min(9, Math.hypot(vx, vz)); this.v = v * 0.8; this.fall.knock(v > 0.2 ? Math.atan2(vz, vx) : c.h, side, Math.max(-0.3, Math.min(0.3, w * 0.2)) || side * 0.1);
    q.m.obj.visible = q.p.obj.visible = true; const s = q.m.d.seat; this.pose(0, 0); q.man.go(q.m, c.x + C * s[0], c.y, c.z + S * s[0], c.h, vx * 0.7, 1 + Math.min(1.8, v * 0.2), vz * 0.7); return true;
  }
  private pose(lean: number, lift: number) { const o = this.now!.m.obj; o.position.set(this.x, this.y + lift, this.z); o.rotation.set(lean, -this.h, 0, 'YXZ'); }
  clear() { if (this.now) { this.now.man.clear(); this.now.m.obj.visible = this.now.p.obj.visible = false; } if (this.c) this.c.down = false; this.c = this.now = null; this.fall.clear(); }
  update(dt: number) {
    const W = this.W, c = this.c, q = this.now; this.holder.position.set(-W.ox, 0, -W.oz); if (!c || !q) { this.fall.show(dt, this.x, this.y, this.z, this.h, 0, false); return; } if (!W.life.cars.includes(c)) { this.clear(); return; } W.changed = true;
    if (this.fall.down) { const e = this.fall.slide(dt, this.v, false, q.man.lift), nx = this.x + Math.cos(e.way) * e.v * dt, nz = this.z + Math.sin(e.way) * e.v * dt; this.v = e.v; if (W.at(nx, nz) === 3 || W.touch(nx, nz, 0.3) > 0) this.v = 0; else { this.x = nx; this.z = nz; } this.h += e.turn; this.y = W.floor(this.x, this.z, this.y, 0, true) ?? this.y; this.pose(this.fall.down ? e.lean : 0, this.fall.down ? e.lift : 0); }
    q.man.update(dt, this.x, this.z, this.h, this.fall.side, false); if (q.man.stage === 'on' || !q.man.active) { q.p.update(dt, 0, false); q.man.settle(); } this.fall.show(dt, this.x, this.y, this.z, this.h, this.v, false); c.x = this.x; c.z = this.z; c.y = this.y; c.h = this.h; c.v = 0;
    if (!q.man.active && !this.fall.down) { q.m.obj.visible = q.p.obj.visible = false; c.down = false; W.life.land(c); this.c = this.now = null; }
  }
}

/** Rubber on the road, bits that fly off, and scratches in your own paint. */
export class Marks {
  readonly holder = new THREE.Group(); private n = 0; private ages = new Float32Array(MANY); private P = new Float32Array(MANY * 12); private A = new Float32Array(MANY * 16); private road: THREE.Mesh; private base = [0, 0]; private last = new Map<string, number[]>(); private t = 0; private stale = false;
  private chips: THREE.InstancedMesh; private C: { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; t: number; s: number; r: THREE.Euler }[] = []; private m4 = new THREE.Matrix4(); private q4 = new THREE.Quaternion(); private todo: { o: THREE.Object3D[]; to: THREE.Object3D; x: number; y: number; z: number; dx: number; dy: number; dz: number; sx: number; sy: number; sz: number; wide: number; dark: boolean; at?: { p: THREE.Vector3; n: THREE.Vector3 }[] }[] = []; private cuts = 0; readonly scratch: THREE.Mesh; private ray = new THREE.Raycaster();
  constructor(private W: World) {
    const g = new THREE.BufferGeometry(), I: number[] = []; for (let i = 0; i < MANY; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.A, 4)); g.setIndex(I); this.road = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.road.frustumCulled = false; this.road.renderOrder = 1; this.holder.add(this.road);
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.3, 0.6, 0, -0.1, -0.1, 0.18, 0.5, -0.5, 0, -0.3, -0.1, 0.18, 0.5, 0.6, 0, -0.1], 3)); c.computeVertexNormals(); this.chips = new THREE.InstancedMesh(c, new THREE.MeshStandardMaterial({ roughness: 0.35, side: THREE.DoubleSide }), CHIPS); this.chips.setColorAt(0, new THREE.Color(1, 1, 1)); this.chips.frustumCulled = false; for (let i = 0; i < CHIPS; i++) this.chips.setMatrixAt(i, this.m4.makeTranslation(0, -9e3, 0)); this.holder.add(this.chips);
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CUTS * 12), 3)); s.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(CUTS * 12), 3)); s.setAttribute('color', new THREE.BufferAttribute(new Float32Array(CUTS * 12), 3)); s.setIndex(I.slice(0, CUTS * 6)); this.scratch = new THREE.Mesh(s, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.scratch.frustumCulled = false; this.scratch.name = 'scratches';
  }
  /** A tyre (or a footboard) named `key` rubs at (x, z) now, `wide` metres; leave out for a moment and the line ends. */
  rub(key: string, x: number, y: number, z: number, wide: number, dark: number) {
    const l = this.last.get(key); if (!l || this.t - l[3] > 0.2 || Math.hypot(x - l[0], z - l[2]) > 3) { this.last.set(key, [x, y, z, this.t]); return; } const dx = x - l[0], dz = z - l[2], D = Math.hypot(dx, dz); if (D < 0.22) { l[3] = this.t; return; }
    if (Math.hypot(x - this.base[0], z - this.base[1]) > 900 || !this.n) { this.P.fill(0); this.A.fill(0); this.ages.fill(0); this.base = [x, z]; } const i = this.n++ % MANY, u = -dz / D * wide / 2, v = dx / D * wide / 2, [bx, bz] = this.base; this.P.set([l[0] - bx + u, l[1] + 0.012, l[2] - bz + v, l[0] - bx - u, l[1] + 0.012, l[2] - bz - v, x - bx - u, y + 0.012, z - bz - v, x - bx + u, y + 0.012, z - bz + v], i * 12); this.ages[i] = this.t; for (let k = 0; k < 4; k++) this.A.set([0.012, 0.011, 0.01, dark], i * 16 + k * 4); this.stale = true; this.last.set(key, [x, y, z, this.t]);
  }
  /** Bits of plastic and glass from (x, y, z), thrown about `vx, vz`. */
  burst(x: number, y: number, z: number, vx: number, vz: number, n: number, paint: number) {
    for (let k = 0; k < n; k++) { const r = Math.random, a = r() * 6.28, s = 0.6 + r() * 2.2, i = this.C.length < CHIPS ? this.C.length : Math.floor(r() * CHIPS), g = this.W.floor(x, z, y - 0.4, 0, true) ?? y - 0.5; this.C[i] = { x, y, z, vx: vx * 0.5 + Math.cos(a) * s, vy: 1 + r() * 2.4, vz: vz * 0.5 + Math.sin(a) * s, g, t: 0, s: 0.025 + r() * 0.06, r: new THREE.Euler(r() * 6, r() * 6, r() * 6) }; this.chips.setColorAt(i, new THREE.Color([paint, 0x17181a, 0xb9c2c6, 0xc24a10, 0xa01512][Math.floor(r() * 5)])); } if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }
  /** Scratches in `o` (shown by `to`), where a ray from (x, y, z) going (dx, 0, dz) meets it; done a few at a time. */
  scrape(o: THREE.Object3D[], to: THREE.Object3D, x: number, y: number, z: number, dx: number, dz: number, k: number, star = false) {
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; if (star) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + Math.random() * 0.4, l = 0.03 + Math.random() * 0.05; this.todo.push({ o, to, x, y, z, dx, dy: 0, dz, sx: -dz * Math.cos(a) * l, sy: Math.sin(a) * l, sz: dx * Math.cos(a) * l, wide: 0.003, dark: true }); } return; }
    for (let i = 0; i < 3 + 5 * k; i++) { const u = (Math.random() - 0.5) * 0.35, v = (Math.random() - 0.5) * 0.22, l = 0.07 + Math.random() * 0.2 * (0.5 + k), t = (Math.random() - 0.5) * 0.35; this.todo.push({ o, to, x: x - dz * u, y: y + v, z: z + dx * u, dx, dy: 0, dz, sx: -dz * l, sy: t * l, sz: dx * l, wide: 0.003 + Math.random() * 0.007, dark: Math.random() < 0.3 }); }
  }
  /** Mended. */
  clean() { this.todo.length = 0; this.cuts = 0; this.scratch.geometry.attributes.position.array.fill(0); this.scratch.geometry.attributes.position.needsUpdate = true; }
  get scars() { return this.cuts; } get lines() { return this.n; } get bits() { return this.C.length; }
  update(dt: number) {
    this.t += dt; const W = this.W; this.holder.position.set(-W.ox, 0, -W.oz); this.road.position.set(this.base[0], 0, this.base[1]);
    if (this.n && Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) for (let i = 0; i < Math.min(this.n, MANY); i++) { const o = this.t - this.ages[i]; if (o > 40 && this.A[i * 16 + 3] > 0) { for (let k = 0; k < 4; k++) this.A[i * 16 + k * 4 + 3] = Math.max(0, this.A[i * 16 + k * 4 + 3] - 0.03); this.stale = true; } }
    if (this.stale) { this.stale = false; this.road.geometry.attributes.position.needsUpdate = true; this.road.geometry.attributes.color.needsUpdate = true; }
    let any = false; this.C.forEach((c, i) => { if (c.t > 31) return; const lies = c.vy === 0 && c.y <= c.g + 0.011; c.t += dt; if (lies && c.t < 28) return; any = true; if (!lies) { c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r.x += c.vx * dt * 5; c.r.z += c.vz * dt * 5; if (c.y < c.g + 0.01) { c.y = c.g + 0.01; c.vx *= 0.55; c.vz *= 0.55; c.vy = c.vy < -0.9 ? -c.vy * 0.3 : 0; if (!c.vy) c.r.x = c.r.z = 0; } } const s = c.t > 28 ? Math.max(0, (31 - c.t) / 3) * c.s : c.s; this.chips.setMatrixAt(i, this.m4.compose(new THREE.Vector3(c.x, c.y, c.z), this.q4.setFromEuler(c.r), new THREE.Vector3(s, s, s))); }); if (any) this.chips.instanceMatrix.needsUpdate = true;
    const j = this.todo[0]; if (j && this.cut(j)) this.todo.shift();
  }
  /** One look at the bodywork each picture (three at once were felt); true when done with it. */
  private cut(j: Marks['todo'][0]) {
    const at = j.at ??= [], back = 1.6; j.to.updateWorldMatrix(true, false); const M = j.to.matrixWorld, inv = M.clone().invert(); { const e = at.length / 2 - 0.5; this.ray.set(new THREE.Vector3(j.x + j.sx * e - j.dx * back, j.y + j.sy * e, j.z + j.sz * e - j.dz * back).applyMatrix4(M), new THREE.Vector3(j.dx, j.dy, j.dz).transformDirection(M)); this.ray.far = 3; const h = this.ray.intersectObjects(j.o, true).find(q => q.object !== this.scratch && q.object.name !== 'shade' && q.face); if (!h) return true; const n = h.face!.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(this.ray.ray.direction) > 0) n.negate(); n.transformDirection(inv); at.push({ p: h.point.applyMatrix4(inv).addScaledVector(n, 0.004), n }); }
    if (at.length < 3) return false; if (at[0].p.distanceTo(at[2].p) > 0.5) return true; if (this.scratch.parent !== j.to) { j.to.add(this.scratch); } const g = this.scratch.geometry, P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array, C = g.attributes.color.array as Float32Array, shade = j.dark ? 0.035 : 0.42 + Math.random() * 0.15;
    for (let k = 0; k < 2; k++) { const a = at[k], b = at[k + 1], i = this.cuts++ % CUTS, d = b.p.clone().sub(a.p).normalize().cross(a.n).multiplyScalar(j.wide / 2), ta = k ? 1 : 0.2, tb = k ? 0.2 : 1; [a.p.clone().addScaledVector(d, ta), a.p.clone().addScaledVector(d, -ta), b.p.clone().addScaledVector(d, -tb), b.p.clone().addScaledVector(d, tb)].forEach((v, q) => { P.set([v.x, v.y, v.z], i * 12 + q * 3); N.set([a.n.x, a.n.y, a.n.z], i * 12 + q * 3); C.set([shade, shade * 0.98, shade * 0.93], i * 12 + q * 3); }); } for (const n of ['position', 'normal', 'color']) g.attributes[n].needsUpdate = true; return true;
  }
}
const MANY = 420, CHIPS = 70, CUTS = 120;
