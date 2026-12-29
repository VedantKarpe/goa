// Traffic signals, and speed breakers. Signals stand where OpenStreetMap has them; the map knows one breaker, and the others
// are laid outside schools (tools/taluka/street.py). The other vehicles obey both (life.ts); you may do as you like, and are told.
import * as THREE from 'three';
import type { World } from './world';

/** Where one road stops: the middle of its line, which way it is going, how wide, and whose turn it goes with. */
export interface Arm { x: number; z: number; h: number; w: number; turn: number; at: Junction }
interface Junction { x: number; z: number; arms: Arm[]; shift: number; obj?: THREE.Group; lamps?: THREE.BufferAttribute; heads: number[]; faces: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; n: string }[]; was: string; posts: [number, number][] }
interface Hump { x: number; z: number; h: number; w: number; obj?: THREE.Mesh }
export interface StreetData { signals: { x: number; z: number; arms: number[][] }[]; humps: number[][]; /** speed limits the map has: x, z, km/h, kind of road */ limits: [number, number, number, number][] }
/** Seconds: the big road's green, the side road's, amber, and all red between. */
const GO = [18, 11], AMBER = 3, CLEAR = 1.6, ROUND = GO[0] + GO[1] + 2 * (AMBER + CLEAR);
export const enum Light { Green, Amber, Red }
/** A breaker: half its length along the road, and its height, in metres. */
const HALF = 1.3, HIGH = 0.085;
/** As Goa paints them: slanted white bars on the tar between two thin lines. 1.3 m of it, twice as long along the road. */
let bars: THREE.CanvasTexture | null = null; const slanted = () => { if (bars) return bars; const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#4b4a49'; g.fillRect(0, 0, 256, 512); g.fillStyle = '#b9b6ad'; for (let i = -3; i < 5; i++) { const x = i * 128; g.beginPath(); g.moveTo(x, 440); g.lineTo(x + 54, 440); g.lineTo(x + 54 + 128, 72); g.lineTo(x + 128, 72); g.fill(); } g.fillRect(0, 12, 256, 22); g.fillRect(0, 478, 256, 22); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${70 + r() * 20},${68 + r() * 18},${66 + r() * 15},${0.25 + r() * 0.5})`; g.fillRect(r() * 256, r() * 512, 1 + r() * 5, 1 + r() * 6); } bars = new THREE.CanvasTexture(c); bars.wrapS = THREE.RepeatWrapping; bars.colorSpace = THREE.SRGBColorSpace; bars.anisotropy = 8; return bars; };

const PAINT = { post: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), lamp: () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), count: (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map }), breaker: () => new THREE.MeshStandardMaterial({ map: slanted(), vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }) };
/** One of each thing that is only made when you come near it, never seen: what the card needs for them is ready before the ride starts. Without
 *  this the first speed breaker held the picture for half a second, the first signal for a tenth (29 Dec 2026). */
export function samples() {
  const o = new THREE.Group(); o.name = 'samples'; for (const m of [PAINT.post(), PAINT.lamp(), PAINT.count(slanted()), PAINT.breaker()]) { const g = new THREE.PlaneGeometry(0.01, 0.01); if (m.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); if (m.vertexColors && !m.map) g.deleteAttribute('uv'); const q = new THREE.Mesh(g, m); q.visible = false; o.add(q); }
  for (const side of [THREE.FrontSide, THREE.DoubleSide]) { const q = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshStandardMaterial({ side }), 1); q.castShadow = true; q.frustumCulled = false; q.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); o.add(q); }   // (shadows are only made ready by being drawn: main.ts hides these after the first pictures)
  return o;
}
export class Street {
  readonly junctions: Junction[]; readonly humps: Hump[]; private near: Hump[] = []; private close: Junction[] = []; private clock = 0; private tick = 0; private lx = 1e9; private lz = 1e9;
  constructor(private W: World, d: StreetData) {
    this.junctions = d.signals.map((s, i) => { const j: Junction = { x: s.x, z: s.z, arms: [], shift: i * 13, heads: [], faces: [], was: '', posts: [] }; j.arms = s.arms.map(([x, z, h, w, turn]) => ({ x, z, h, w, turn, at: j })); return j; }); this.humps = d.humps.map(([x, z, h, w]) => ({ x, z, h, w }));
  }
  /** What a junction shows one of its two turns, and how many seconds more. */
  light(j: Junction, turn: number): [Light, number] { const t = (this.clock + j.shift) % ROUND, a = turn ? GO[0] + AMBER + CLEAR : 0, u = (t - a + ROUND) % ROUND; return u < GO[turn] ? [Light.Green, GO[turn] - u] : u < GO[turn] + AMBER ? [Light.Amber, GO[turn] + AMBER - u] : [Light.Red, ROUND - u]; }
  /** Metres from (x, z), going `h`, to a line it must stop at; none: 1e9. `v`: too fast to stop for an amber. */
  stop(x: number, z: number, h: number, half: number, v: number): number {
    let best = 1e9; for (const j of this.close) { if (Math.abs(j.x - x) > 60 || Math.abs(j.z - z) > 60) continue; for (const a of j.arms) { const C = Math.cos(a.h), S = Math.sin(a.h), f = (a.x - x) * C + (a.z - z) * S - half; if (f < -0.7 || f > 40 || Math.abs((x - a.x) * S - (z - a.z) * C) > a.w / 2 + 0.6 || Math.cos(h - a.h) < 0.6) continue; const [l] = this.light(j, a.turn); if (l === Light.Green || (l === Light.Amber && f < v * v / 7)) continue; best = Math.min(best, f); } } return best;
  }
  /** Is a junction this near? */
  by(x: number, z: number, r: number): boolean { return this.close.some(j => Math.abs(j.x - x) < r && Math.abs(j.z - z) < r); }
  /** Where along a piece of someone's way (0 to 1) it must stop for a light, `f` metres before that piece begins; none: -1. */
  cross(ax: number, az: number, bx: number, bz: number, f: number, v: number): number { for (const j of this.close) { for (const a of j.arms) { const C = Math.cos(a.h), S = Math.sin(a.h), p = (ax - a.x) * C + (az - a.z) * S, q = (bx - a.x) * C + (bz - a.z) * S; if (p > 0 || q <= 0) continue; const t = p / (p - q); if (Math.abs((ax + (bx - ax) * t - a.x) * S - (az + (bz - az) * t - a.z) * C) > a.w / 2 + 0.6) continue; const [l] = this.light(j, a.turn); if (l === Light.Green || (l === Light.Amber && f + t * Math.hypot(bx - ax, bz - az) < v * v / 7)) continue; return t; } } return -1; }
  /** Did going from (x, z) to (X, Z) take you over a line on red? */
  jumped(x: number, z: number, X: number, Z: number): boolean { for (const j of this.close) for (const a of j.arms) { const C = Math.cos(a.h), S = Math.sin(a.h), f = (x - a.x) * C + (z - a.z) * S, F = (X - a.x) * C + (Z - a.z) * S; if (f >= 0.9 || F < 0.9 || Math.abs((X - a.x) * S - (Z - a.z) * C) > a.w / 2 + 0.8) continue; const [l, left] = this.light(j, a.turn); if (l === Light.Red && left < ROUND - GO[a.turn] - AMBER - 0.35) return true; } return false; }
  /** Metres to the next breaker ahead; none: 1e9. */
  breaker(x: number, z: number, h: number): number { let best = 1e9; const C = Math.cos(h), S = Math.sin(h); for (const b of this.near) { const dx = b.x - x, dz = b.z - z, f = dx * C + dz * S; if (f > -1.5 && f < 30 && Math.abs(dx * S - dz * C) < b.w / 2 && Math.abs(Math.cos(h - b.h)) > 0.7) best = Math.min(best, Math.max(0, f)); } return best; }
  /** How much higher the road is here, for a breaker. */
  rise(x: number, z: number): number { for (const b of this.near) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue; const C = Math.cos(b.h), S = Math.sin(b.h), f = Math.abs(dx * C + dz * S), s = b.w / 2 - 0.1 - Math.abs(dx * S - dz * C); if (f < HALF && s > 0) return HIGH * (0.5 + 0.5 * Math.cos(Math.PI * f / HALF)) * Math.min(1, s / 0.25); } return 0; }
  /** Does a signal's post stand here? */
  post(x: number, z: number): boolean { for (const j of this.close) for (const [a, b] of j.posts) if (Math.abs(a - x) < 0.3 && Math.abs(b - z) < 0.3) return true; return false; }

  update(dt: number, x: number, z: number) {
    this.clock += dt; if (this.tick-- <= 0 || Math.hypot(x - this.lx, z - this.lz) > 60) { this.tick = 20; this.lx = x; this.lz = z; this.near = this.humps.filter(b => Math.hypot(b.x - x, b.z - z) < 330); this.close = this.junctions.filter(j => Math.hypot(j.x - x, j.z - z) < 420);
      for (const b of this.humps) { const on = this.near.includes(b); if (on && !b.obj && this.W.at(b.x, b.z) === 1) this.lay(b); if (b.obj) b.obj.visible = on; } for (const j of this.junctions) { const on = this.close.includes(j); if (on && !j.obj && [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]].every(([a, b]) => this.W.at(j.x + a, j.z + b) !== -1)) this.build(j); if (j.obj) j.obj.visible = on; } }
    for (const j of this.close) if (j.obj) this.show(j);
  }
  /** Light the right lamps and count the seconds down. */
  private show(j: Junction) {
    const L = [0, 1].map(t => this.light(j, t)), say = L.map(([l]) => l).join(); if (say !== j.was) { j.was = say; const c = j.lamps!, on = [[0.02, 1.25, 0.32], [1.9, 0.75, 0.02], [1.9, 0.02, 0.015]], off = [[0.01, 0.05, 0.025], [0.06, 0.035, 0.008], [0.06, 0.01, 0.01]]; j.heads.forEach((turn, i) => { for (let k = 0; k < 3; k++) { const lit = (k === 0 ? Light.Red : k === 1 ? Light.Amber : Light.Green) === L[turn][0], q = (lit ? on : off)[2 - k], n = c.count / j.heads.length / 3; for (let v = 0; v < n; v++) c.setXYZ((i * 3 + k) * n + v, q[0], q[1], q[2]); } }); c.needsUpdate = true; }
    L.forEach(([l, left], t) => { const f = j.faces[t], n = l === Light.Amber ? '' : String(Math.min(99, Math.ceil(left))), key = l + n; if (f.n === key) return; f.n = key; const g = f.c; g.fillStyle = '#050505'; g.fillRect(0, 0, 64, 40); g.fillStyle = l === Light.Green ? '#4dffa0' : '#ff5a40'; g.font = 'bold 36px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 32, 22); f.t.needsUpdate = true; });
  }
  private build(j: Junction) {
    const W = this.W, P: number[] = [], C: number[] = [], I: number[] = [], lp: number[] = [], li: number[] = [], g = j.obj = new THREE.Group(), base = W.land.h(j.x, j.z);
    const quad = (q: number[][], c: number[]) => { const n = P.length / 3; for (const a of q) { P.push(a[0] - j.x, a[1] - base, a[2] - j.z); C.push(c[0], c[1], c[2]); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    /** A block about (x, z), its face towards someone who is going `h`. */
    const block = (x: number, z: number, y0: number, y1: number, wide: number, deep: number, h: number, c: number[]) => { const f = [Math.cos(h) * deep / 2, Math.sin(h) * deep / 2], s = [Math.sin(h) * wide / 2, -Math.cos(h) * wide / 2], at = (a: number, b: number, y: number) => [x + f[0] * a + s[0] * b, y, z + f[1] * a + s[1] * b]; quad([at(-1, 1, y0), at(-1, -1, y0), at(-1, -1, y1), at(-1, 1, y1)], c); quad([at(1, -1, y0), at(1, 1, y0), at(1, 1, y1), at(1, -1, y1)], c); quad([at(-1, -1, y0), at(1, -1, y0), at(1, -1, y1), at(-1, -1, y1)], c); quad([at(1, 1, y0), at(-1, 1, y0), at(-1, 1, y1), at(1, 1, y1)], c); quad([at(-1, 1, y1), at(-1, -1, y1), at(1, -1, y1), at(1, 1, y1)], c); };
    const faces: { x: number; y: number; z: number; h: number; turn: number }[] = [];
    const signal = (x: number, z: number, h: number, turn: number) => {
      const y = W.land.h(x, z); j.posts.push([x, z]); block(x, z, y - 0.3, y + 0.35, 0.34, 0.34, h, [0.36, 0.34, 0.31]); for (let k = 0; k < 6; k++) block(x, z, y + 0.35 + k * 0.42, y + 0.35 + (k + 1) * 0.42, 0.13, 0.13, h, k % 2 ? [0.02, 0.02, 0.022] : [0.72, 0.42, 0.03]); const o = y + 2.87; block(x, z, o, o + 1.5, 0.42, 0.26, h, [0.02, 0.022, 0.024]); block(x, z, o - 0.5, o - 0.04, 0.62, 0.16, h, [0.015, 0.015, 0.016]);
      const fx = -Math.cos(h), fz = -Math.sin(h), rx = -Math.sin(h), rz = Math.cos(h); j.heads.push(turn); for (let k = 0; k < 3; k++) { const cy = o + 1.25 - k * 0.49, n = lp.length / 3; const pt = (a: number, b: number) => lp.push(x + fx * 0.145 + rx * a - j.x, cy + b - base, z + fz * 0.145 + rz * a - j.z); pt(0, 0); for (let q = 0; q <= 16; q++) pt(Math.cos(q / 8 * Math.PI) * 0.165, Math.sin(q / 8 * Math.PI) * 0.165); for (let q = 1; q <= 16; q++) li.push(n, n + q, n + q + 1);
        block(x + fx * 0.22, z + fz * 0.22, cy + 0.17, cy + 0.2, 0.38, 0.2, h, [0.02, 0.022, 0.024]); } faces.push({ x: x + fx * 0.09, y: o - 0.27, z: z + fz * 0.09, h, turn });
    };
    for (const a of j.arms) { const c = Math.cos(a.h), s = Math.sin(a.h), clear = (x: number, z: number) => [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].every(([p, q]) => { const k = W.at(x + p, z + q); return k === 0 || k === 2; }) && !j.posts.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.4);
      const find = (f0: number, f1: number) => { for (const [from, to, side] of [[0.5, 4.5, 1], [0.5, 4.5, -1], [4.5, 13, 1], [4.5, 9, -1]]) for (let e = a.w / 2 + from; e < a.w / 2 + to; e += 0.3) for (let f = f0; f < f1; f += 0.8) { const o = e * side, x = a.x + c * f + s * o, z = a.z + s * f - c * o; if (clear(x, z)) return [x, z]; } return null; };
      for (const q of [find(0.4, 5), find(20, 40)]) if (q) signal(q[0], q[1], a.h, a.turn);
      // the line it stops at, a little over the tarmac
      const y = (x: number, z: number) => W.land.h(x, z) + 0.045, e = a.w / 2 - 0.35, at = (f: number, o: number) => { const x = a.x + c * f + s * o, z = a.z + s * f - c * o; return [x, y(x, z), z]; }; for (let k = 0; k < 4; k++) { const o0 = -e + 2 * e * k / 4, o1 = -e + 2 * e * (k + 1) / 4; quad([at(-0.2, o1), at(-0.2, o0), at(0.2, o0), at(0.2, o1)], [0.6, 0.6, 0.56]); } }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); m.setIndex(I); m.computeVertexNormals(); const body = new THREE.Mesh(m, PAINT.post()); body.castShadow = body.receiveShadow = true; g.add(body);
    const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); j.lamps = new THREE.BufferAttribute(new Float32Array(lp.length), 3); l.setAttribute('color', j.lamps); l.setIndex(li); g.add(new THREE.Mesh(l, PAINT.lamp()));
    for (let t = 0; t < 2; t++) { const c = document.createElement('canvas'); c.width = 64; c.height = 40; const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; j.faces.push({ c: c.getContext('2d')!, t: x, n: '?' }); const mat = PAINT.count(x); mat.color.setScalar(1.6); for (const f of faces) { if (f.turn !== t) continue; const p = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.36), mat); p.position.set(f.x - j.x, f.y - base, f.z - j.z); p.rotation.y = -f.h - Math.PI / 2; g.add(p); } }
    for (const o of g.children) o.position.y += base; g.userData.sight = true; g.name = 'signals'; j.was = ''; this.W.add(g, j.x, j.z); this.W.changed = true;
  }
  private lay(b: Hump) {
    const P: number[] = [], C: number[] = [], U: number[] = [], I: number[] = [], c = Math.cos(b.h), s = Math.sin(b.h), n = Math.max(6, Math.round(b.w / 0.5)), e = b.w / 2 - 0.1; this.near.includes(b) || this.near.push(b);
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const m = P.length / 3; for (const [u, v] of [[k, i], [k, i + 1], [k + 1, i + 1], [k + 1, i]]) { const f = -HALF + 2 * HALF * u / 8, o = -e + 2 * e * v / n, x = b.x + c * f + s * o, z = b.z + s * f - c * o; P.push(x - b.x, this.W.land.h(x, z) + 0.03 + HIGH * (0.5 + 0.5 * Math.cos(Math.PI * f / HALF)) * Math.min(1, (e - Math.abs(o)) / 0.25 + 0.15), z - b.z); C.push(1, 1, 1); U.push(o / 1.3, f / (2 * HALF) + 0.5); } I.push(m, m + 2, m + 1, m, m + 3, m + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); b.obj = new THREE.Mesh(g, PAINT.breaker()); b.obj.receiveShadow = true; b.obj.name = 'breaker'; this.W.add(b.obj, b.x, b.z);
  }
}
