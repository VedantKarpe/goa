// The rental scooter (?ride=1 only): a plain, unbranded town scooter to get on and ride, seen from the saddle or from
// behind. It gathers speed quickly and then ever more slowly, rolls on when you let go, leans into its turns, dips when
// braked, and shivers a little on rough ground. All its shapes are made here; nothing is loaded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HALF, onLine } from './rideFlag';
import mirrorPic from './mirror.jpg';
import { wetGlass } from '../areas/rideRain';

const S = 1.2;                       // a little over life size, between the houses (life size) and the game's people (1.5 x)
const EYE = new THREE.Vector3(-0.42, 1.5, 0);   // the rider's eyes, in the scooter's own metres
const VMAX = 12.5, GO = 5.2, BRAKE = 8.5;     // m/s, m/s2
const WHITE = 0xf1efe9, TEAL = 0x2c8c88, BLACK = 0x17181a, RUBBER = 0x101011, STEEL = 0xb9bdc0, SKIN = 0xa56c46, SHIRT = 0xf2c230;

type Part = [THREE.BufferGeometry, number];
/** Shapes of many colours as one shape, one draw. */
function join(parts: Part[], mat: THREE.Material): THREE.Mesh {
  const gs = parts.map(([g0, hex]) => { const g = g0.index ? g0.toNonIndexed() : g0; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
  const m = new THREE.Mesh(mergeGeometries(gs)!, mat); m.castShadow = true; m.userData.hasInk = true; return m;
}
const box = (w: number, h: number, d: number, x: number, y: number, z = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 20, 14).scale(sx, sy, sz).translate(x, y, z);
const rod = (a: [number, number, number], b: [number, number, number], r: number, r2 = r, n = 10) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); return new THREE.CylinderGeometry(r2, r, L, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L))).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
/** A side outline (x forward, y up) given thickness and soft edges. */
const slab = (pts: [number, number][], w: number, soft = 0.03) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); const v = pts.slice(1).map(p => new THREE.Vector2(...p)); s.splineThru(v); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: w - soft * 2, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 3, curveSegments: 20 }).translate(0, 0, -w / 2 + soft); };

function dial(): THREE.CanvasTexture {
  const c0 = document.createElement('canvas'); c0.width = c0.height = 256; const c = c0.getContext('2d')!; c.fillStyle = '#101214'; c.fillRect(0, 0, 256, 256); c.translate(128, 128);
  c.strokeStyle = '#d8dcdc'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 118, 0, 7); c.stroke(); c.fillStyle = '#f2f2ec'; c.font = '700 25px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let v = 0; v <= 80; v += 5) { const a = (135 + v / 80 * 270) * Math.PI / 180, L = v % 20 ? 10 : 20; c.lineWidth = v % 20 ? 3 : 5; c.strokeStyle = v >= 60 ? '#e8503a' : '#f2f2ec'; c.beginPath(); c.moveTo(Math.cos(a) * 108, Math.sin(a) * 108); c.lineTo(Math.cos(a) * (108 - L), Math.sin(a) * (108 - L)); c.stroke(); if (v % 20 === 0) c.fillText(String(v), Math.cos(a) * 70, Math.sin(a) * 70); }
  c.font = '600 18px Arial'; c.fillText('km/h', 0, 44); c.fillStyle = '#5cc27a'; c.fillRect(-34, 84, 40, 9); c.fillStyle = '#3a4044'; c.fillRect(8, 84, 26, 9);
  const t = new THREE.CanvasTexture(c0); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** What the mirrors show: this street looking back, a still picture taken in the game itself (a true reflection would mean
 *  drawing the street twice). */
function behind(): THREE.Texture { const t = new THREE.TextureLoader().load(mirrorPic); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** The soft dark patch on the ground under a scooter. */
export function blobs(at: THREE.Matrix4[]): THREE.InstancedMesh {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.45, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.5, 1.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), at.length); at.forEach((a, i) => m.setMatrixAt(i, a)); m.renderOrder = 1; m.userData.hasInk = true; m.computeBoundingSphere(); return m;
}
/** Scooters standing at the kerb: a plainer copy, all of them drawn at once; what is painted takes each one's own colour. */
export function parkedScooters(at: THREE.Matrix4[], colours: number[]): THREE.InstancedMesh[] {
  const lamb = () => new THREE.MeshLambertMaterial({ vertexColors: true }), W = 0xffffff, plain = (pts: [number, number][], w: number) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -w / 2); };
  const wheel = (x: number) => new THREE.TorusGeometry(0.165, 0.055, 6, 14).translate(x, 0.225, 0);
  const paint = join([[plain([[0.36, 0.25], [0.36, 0.31], [0, 0.31], [-0.12, 0.42], [-0.2, 0.68], [-0.86, 0.74], [-0.92, 0.66], [-0.72, 0.47], [-0.45, 0.32], [-0.2, 0.25]], 0.26), W], [plain([[0.36, 0.3], [0.4, 0.55], [0.38, 0.92], [0.46, 0.98], [0.57, 0.72], [0.6, 0.48], [0.5, 0.34]], 0.3), W], [new THREE.SphereGeometry(0.16, 10, 7).scale(0.95, 0.65, 1.2).translate(0.44, 1.02, 0), W], [plain([[0.36, 0.37], [0.5, 0.48], [0.72, 0.5], [0.88, 0.32], [0.72, 0.43], [0.5, 0.42]], 0.11), W]], lamb());
  const rest = join([[wheel(-0.62), RUBBER], [wheel(0.64), RUBBER], [box(0.05, 0.2, 0.05, 0.6, 0.36, 0, 0.5), STEEL], [plain([[-0.16, 0.73], [-0.18, 0.79], [-0.85, 0.83], [-0.88, 0.77]], 0.24), 0x2a2523], [rod([0.38, 1.07, -0.38], [0.38, 1.07, 0.38], 0.018, 0.018, 6), BLACK], [box(0.03, 0.08, 0.12, 0.59, 1.02), 0xfff6d8], [box(0.03, 0.08, 0.18, -0.93, 0.7), 0xb8201c], [box(0.02, 0.11, 0.2, -0.9, 0.52, 0, 0.25), 0xf2c21c], ...[-1, 1].flatMap(s => [[rod([0.4, 1.07, s * 0.22], [0.48, 1.26, s * 0.33], 0.009, 0.009, 5), BLACK], [box(0.02, 0.1, 0.15, 0.48, 1.29, s * 0.35), BLACK]] as Part[])], lamb());
  return [paint, rest].map((m, q) => { const i = new THREE.InstancedMesh(m.geometry, m.material, at.length); at.forEach((a, k) => { i.setMatrixAt(k, a); if (!q) i.setColorAt(k, new THREE.Color(colours[(k * 3 + (k >> 2)) % colours.length])); }); i.name = 'parked scooter'; i.receiveShadow = true; i.userData.hasInk = true; i.computeBoundingSphere(); return i; });
}

export class Scooter {
  readonly obj = new THREE.Group();
  /** Ridden now? Seen from the saddle (or from behind)? */
  on = false; first = true;
  x = 0; z = 0; h = 0; v = 0; lean = 0; pitch = 0; bump = 0;
  private yaw = 0; private y = NaN; private t = 0; private rough = 0; private look = 0; private a = 0; private chaseH = 0; private spin = 0;
  private body = new THREE.Group(); private front = new THREE.Group(); private arms = new THREE.Group(); private needle: THREE.Object3D; private wheels: THREE.Object3D[] = []; private limbs: { m: THREE.Mesh; f: () => [THREE.Vector3, THREE.Vector3] }[] = [];
  readonly seat = new THREE.Object3D(); private glass: THREE.MeshBasicMaterial; private face: THREE.MeshBasicMaterial;

  constructor() {
    this.obj.name = 'ride vehicle'; this.obj.add(this.body); this.body.scale.setScalar(S); this.body.rotation.order = 'YXZ';
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true }), hub = 0.225;
    const wheel = (parent: THREE.Object3D, x: number, y: number) => { const w = join([[new THREE.TorusGeometry(hub - 0.055, 0.055, 12, 28), RUBBER], [new THREE.CylinderGeometry(0.115, 0.115, 0.07, 18).rotateX(Math.PI / 2), STEEL], [box(0.3, 0.035, 0.05, 0, 0), STEEL], [box(0.035, 0.3, 0.05, 0, 0), STEEL]], paint); w.position.set(x, y, 0); parent.add(w); this.wheels.push(w); };
    // what does not turn with the bars: floorboard, seat, tail and the rear wheel
    this.body.add(join([
      [slab([[0.34, 0.3], [0.05, 0.29], [-0.14, 0.34], [-0.2, 0.62], [-0.32, 0.72], [-0.86, 0.76], [-0.92, 0.66], [-0.72, 0.48], [-0.5, 0.36], [-0.2, 0.25], [0.3, 0.24]], 0.34, 0.05), TEAL],
      [box(0.46, 0.03, 0.36, 0.1, 0.315), BLACK], [box(0.4, 0.012, 0.04, 0.1, 0.336, 0.1), 0x3a3c3e], [box(0.4, 0.012, 0.04, 0.1, 0.336, 0), 0x3a3c3e], [box(0.4, 0.012, 0.04, 0.1, 0.336, -0.1), 0x3a3c3e],
      [slab([[-0.14, 0.72], [-0.16, 0.79], [-0.45, 0.8], [-0.62, 0.84], [-0.88, 0.83], [-0.9, 0.77], [-0.5, 0.74]], 0.3, 0.045), 0x2a2523],
      [rod([-0.7, 0.86, 0.15], [-0.98, 0.9, 0.12], 0.014), STEEL], [rod([-0.7, 0.86, -0.15], [-0.98, 0.9, -0.12], 0.014), STEEL], [rod([-0.98, 0.9, -0.12], [-0.98, 0.9, 0.12], 0.014), STEEL],
      [box(0.04, 0.09, 0.2, -0.93, 0.7), 0xb8201c], [box(0.02, 0.12, 0.22, -0.9, 0.5, 0, 0.25), 0xf2c21c],   // (a rental's plate is yellow on black in Goa: plain here, no number)
      [rod([-0.3, 0.24, 0.16], [-0.82, 0.3, 0.18], 0.045, 0.05), 0x55585b], [box(0.3, 0.1, 0.1, -0.5, 0.26, -0.14), 0x44474a], [slab([[-0.42, 0.4], [-0.5, 0.5], [-0.62, 0.52], [-0.78, 0.46], [-0.84, 0.36], [-0.8, 0.36], [-0.72, 0.42], [-0.6, 0.46], [-0.5, 0.42]], 0.13, 0.015), BLACK],
      [rod([-0.12, 0.24, 0.14], [-0.2, 0.03, 0.22], 0.012), STEEL],
    ], paint)); wheel(this.body, -0.62, hub);
    // what does: apron, headlamp, bars, mirrors, dial, front wheel and guard, about a raked steering stem
    this.front.position.set(0.5, 0, 0); this.body.add(this.front); const f = this.front;
    f.add(join([
      [slab([[-0.14, 0.3], [-0.1, 0.55], [-0.12, 0.88], [-0.08, 0.98], [0.0, 0.96], [0.07, 0.72], [0.1, 0.5], [0.02, 0.36]], 0.36, 0.05), TEAL], [box(0.02, 0.36, 0.26, -0.165, 0.62, 0, 0.05), 0x2b2d2f], [rod([-0.18, 0.8, 0], [-0.24, 0.8, 0], 0.012), STEEL],
      [ball(0.17, -0.06, 1.02, 0, 1.0, 0.62, 1.25), WHITE], [box(0.16, 0.03, 0.2, -0.13, 1.105, 0, 0.42), BLACK], [ball(0.085, 0.09, 1.02, 0, 0.5, 1, 1.15), 0xfff6d8], [ball(0.035, 0.07, 0.8, 0.13, 0.6, 1, 1.4), 0xf08a1c], [ball(0.035, 0.07, 0.8, -0.13, 0.6, 1, 1.4), 0xf08a1c],
      [rod([0.0, 0.5, 0.075], [0.14, hub, 0.075], 0.022), STEEL], [rod([0.0, 0.5, -0.075], [0.14, hub, -0.075], 0.022), STEEL],
      [slab([[-0.13, 0.36], [-0.05, 0.47], [0.12, 0.5], [0.29, 0.44], [0.38, 0.3], [0.33, 0.31], [0.24, 0.41], [0.12, 0.45], [-0.02, 0.42]], 0.15, 0.02), WHITE],
      [rod([-0.08, 1.06, -0.12], [-0.15, 1.08, -0.35], 0.014), STEEL], [rod([-0.08, 1.06, 0.12], [-0.15, 1.08, 0.35], 0.014), STEEL], [rod([-0.14, 1.077, -0.24], [-0.18, 1.085, -0.4], 0.021), RUBBER], [rod([-0.14, 1.077, 0.24], [-0.18, 1.085, 0.4], 0.021), RUBBER],
      [rod([-0.07, 1.075, -0.2], [-0.105, 1.06, -0.39], 0.008), STEEL], [rod([-0.07, 1.075, 0.2], [-0.105, 1.06, 0.39], 0.008), STEEL], [box(0.06, 0.05, 0.06, -0.12, 1.085, 0.19), BLACK], [box(0.06, 0.05, 0.06, -0.12, 1.085, -0.19), BLACK], [ball(0.012, -0.15, 1.1, 0.19, 1, 1, 1), 0xd83a2a], [ball(0.012, -0.15, 1.1, -0.19, 1, 1, 1), 0xf0c020],
      ...[-1, 1].flatMap(s => [[rod([-0.1, 1.08, s * 0.22], [-0.02, 1.27, s * 0.34], 0.009), BLACK], [ball(0.085, -0.015, 1.31, s * 0.37, 0.22, 0.78, 1.15), BLACK]] as Part[]),
    ], paint)); wheel(f, 0.14, hub);
    const flat = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map }), face = new THREE.Mesh(new THREE.CircleGeometry(0.062, 32), this.face = flat(dial())), g2 = new THREE.Group();
    g2.add(face); this.needle = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.005).translate(0.018, 0, 0.002), new THREE.MeshBasicMaterial({ color: 0xff5a30 })); g2.add(this.needle, wetGlass(0.062, 0.062, 1)); g2.position.set(-0.142, 1.128, 0); g2.rotation.set(0, -Math.PI / 2, 0); g2.rotateX(-1.12); f.add(g2);
    const mm = this.glass = flat(behind()); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24).scale(1.12, 0.76, 1), mm); m.position.set(-0.037, 1.31, s * 0.37); m.rotation.y = -Math.PI / 2 - s * 0.1; m.add(wetGlass(0.084, 0.057, 2 + s)); f.add(m); }
    // the rider's arms: hands closed round the grips, joined each frame to elbows and shoulders wherever the bars are
    f.add(this.arms); for (const s of [-1, 1]) { const at = (x: number, y: number, z: number): [number, number, number] => [-0.162 + x, 1.083 + y, s * (0.325 + z)];
      this.arms.add(join([[ball(0.044, ...at(-0.012, 0.014, 0), 1.05, 0.72, 1.12), SKIN], ...[0, 1, 2, 3].map(i => [rod(at(0.004, 0.034, -0.036 + i * 0.024), at(0.04, -0.004, -0.036 + i * 0.024), 0.0115, 0.0105, 8), SKIN] as Part), ...[0, 1, 2, 3].map(i => [ball(0.0112, ...at(0.008, 0.031, -0.036 + i * 0.024), 1.5, 0.8, 1), SKIN] as Part), [rod(at(-0.02, 0.0, -0.045), at(0.012, -0.012, -0.07), 0.013, 0.011, 8), SKIN]], paint)); }
    const arm = (r0: number, r1: number, hex: number, f2: () => [THREE.Vector3, THREE.Vector3]) => { const m = join([[new THREE.CylinderGeometry(r1, r0, 1, 14).translate(0, 0.5, 0), hex]], paint); this.body.add(m); this.limbs.push({ m, f: f2 }); };
    for (const s of [-1, 1]) { const hand = () => { const q = new THREE.Vector3(-0.19, 1.092, s * 0.325).applyEuler(f.rotation); return q.add(f.position); }, shoulder = () => this.first ? new THREE.Vector3(EYE.x - 0.1, EYE.y - 0.24, s * 0.2) : new THREE.Vector3(-0.36, 1.05, s * 0.17), elbow = () => { const h2 = hand(); return this.first ? new THREE.Vector3(h2.x - 0.24, h2.y - 0.09, h2.z + s * 0.1) : h2.lerp(shoulder(), 0.5).add(new THREE.Vector3(0, -0.05, s * 0.05)); };   // (from behind the rider is the game's own child, who is smaller)
      arm(0.047, 0.03, SKIN, () => [elbow(), hand()]); arm(0.066, 0.056, SHIRT, () => [shoulder(), elbow()]); }
    this.obj.add(blobs([new THREE.Matrix4().makeTranslation(0, 0.03, 0)])); this.seat.position.set(-0.35, 0.72, 0); this.body.add(this.seat);
  }

  place(x: number, z: number, h: number, ground: (x: number, z: number) => number) { this.x = x; this.z = z; this.h = this.chaseH = h; this.v = 0; this.y = ground(x, z); this.pose(0); }
  near(x: number, z: number) { return !this.on && Math.hypot(x - this.x, z - this.z) < 5; }
  mount() { this.on = true; this.v = 0; this.look = 0; this.chaseH = this.h; }
  dismount() { this.on = false; this.v = 0; this.lean = this.pitch = this.a = 0; this.front.rotation.y = 0; this.pose(0); }
  get kmh() { return Math.abs(this.v) * 3.6; }

  /** go 0..1, brake 0..1, steer -1 (left) .. 1; `touch`: a finger steers, so the road helps it a little. */
  update(dt: number, go: number, brake: number, steer: number, touch: boolean, open: (x: number, z: number) => boolean, ground: (x: number, z: number) => number, paved: (x: number, z: number) => boolean) {
    this.t += dt; const was = this.v, q = onLine(this.x, this.z), road = paved(this.x, this.z);
    if (brake > 0) { if (this.v > 0.15) this.v = Math.max(0, this.v - BRAKE * brake * dt); else this.v = Math.max(-1.4, this.v - 2 * brake * dt); }   // (stopped and still braking: pushed back with the feet)
    else if (go > 0) this.v += GO * go * Math.max(0, 1 - this.v / (VMAX * (road ? 1 : 0.55))) * dt * (this.v < 0 ? 3 : 1);
    else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), (0.55 + 0.035 * Math.abs(this.v)) * dt);
    if (!road && this.v > VMAX * 0.55) this.v -= 5 * dt;
    if (touch && Math.abs(steer) < 0.12 && this.v > 1.5 && q.d < HALF + 1) {   // a finger held still: along the road, and drifting back to its left side
      const along = Math.cos(this.h) * q.dx + Math.sin(this.h) * q.dz, d = along >= 0 ? 1 : -1, dx = q.dx * d, dz = q.dz * d, off = (this.x - q.x) * dz - (this.z - q.z) * dx, want = Math.atan2(dz, dx) - Math.max(-0.22, Math.min(0.22, (2.2 - off) * 0.1));
      steer = Math.abs(along) > 0.6 ? Math.max(-0.35, Math.min(0.35, Math.atan2(Math.sin(want - this.h), Math.cos(want - this.h)) * 1.6)) : steer;
    }
    const sp = Math.abs(this.v), rate = steer * Math.min(sp * 0.42, 4.6 / Math.max(sp, 1)) * Math.sign(this.v || 1); this.yaw += (rate - this.yaw) * Math.min(1, dt * 6); this.h += this.yaw * dt;
    const step = this.v * dt, nx = this.x + Math.cos(this.h) * step, nz = this.z + Math.sin(this.h) * step; this.bump = 0;
    const nose = Math.sign(this.v || 1) * 0.8, ok = (x: number, z: number) => open(x, z) && open(x + Math.cos(this.h) * nose, z + Math.sin(this.h) * nose);
    if (ok(nx, nz) || !ok(this.x, this.z)) { this.x = nx; this.z = nz; }
    else { let slid = false; for (const a of [0.3, -0.3, 0.6, -0.6]) { const X = this.x + Math.cos(this.h + a) * step * 0.7, Z = this.z + Math.sin(this.h + a) * step * 0.7; if (open(X, Z)) { this.x = X; this.z = Z; this.h += a * 0.12; slid = true; break; } } if (sp > 2) this.bump = sp / VMAX; this.v *= slid ? 0.86 : -0.12; }
    // the body's answer: lean, dip and squat, shiver
    const acc = dt > 0 ? (this.v - was) / dt : 0; this.a += (Math.max(-9, Math.min(6, acc)) - this.a) * Math.min(1, dt * 7);
    this.lean += (Math.atan(this.v * this.yaw / 9.8) - this.lean) * Math.min(1, dt * 7); this.pitch = this.a * 0.0085;
    this.rough += ((road ? 0.35 : 1) - this.rough) * Math.min(1, dt * 6);
    this.front.rotation.y = -Math.max(-0.5, Math.min(0.5, steer * 0.42 / (1 + sp * 0.28)));
    const gy = ground(this.x, this.z); this.y = Number.isFinite(this.y) && Math.abs(gy - this.y) < 2 ? this.y + (gy - this.y) * Math.min(1, dt * 14) : gy; this.spin -= step / (0.225 * S); this.pose(sp);
  }
  private shake(sp: number) { const k = this.rough * Math.min(1, sp / 8), s = this.t * (6 + sp); return k * (Math.sin(s * 3.1) * 0.5 + Math.sin(s * 5.3 + 1) * 0.3 + Math.sin(s * 1.27) * 0.6); }
  private pose(sp: number) {
    this.obj.position.set(this.x, this.y + this.shake(sp) * 0.012, this.z); this.obj.rotation.y = -this.h; this.body.rotation.x = this.on ? this.lean : 0.16 * -1; this.body.rotation.z = this.on ? this.pitch : 0;
    for (const w of this.wheels) w.rotation.z = this.spin;
    this.needle.rotation.z = -(135 + Math.min(80, this.kmh + (sp > 0.5 ? Math.sin(this.t * 19) * 0.4 : 0)) / 80 * 270) * Math.PI / 180;
    const arms = this.on; this.arms.visible = arms; for (const l of this.limbs) { l.m.visible = arms; if (!arms) continue; const [a, b] = l.f(); l.m.position.copy(a); const d = b.sub(a), L = d.length(); l.m.scale.set(1, L, 1); l.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)); }
  }

  /** Puts the camera in the saddle, or behind. `turn`: looking about (springs back). */
  camera(c: THREE.PerspectiveCamera, dt: number, turn: number, free: (x: number, z: number) => boolean, dark: number, wet = 0) {
    this.glass.color.setRGB(1 - 0.58 * wet, 1 - 0.52 * wet, 1 - 0.46 * wet).multiplyScalar(1 - 0.85 * dark); this.face.color.setScalar(1 - 0.35 * dark);
    this.look = Math.max(-1.9, Math.min(1.9, this.look + turn)); if (Math.abs(turn) < 1e-4) this.look *= Math.pow(0.12, dt);
    const sp = Math.abs(this.v), k = sp / VMAX, tall = c.aspect < 0.8; this.obj.updateMatrixWorld(true);
    if (this.first) {
      const e = this.body.localToWorld(EYE.clone()), h = this.h + this.look, r = this.shake(sp); c.position.copy(e); c.position.y += r * 0.008;
      // the head stays nearer upright than the scooter, turns into the bend, nods with the brakes
      const hd = h + this.yaw * 0.22, p = (tall ? -0.04 : -0.2) + this.pitch * 1.6 + r * 0.0022; c.up.set(0, 1, 0); c.lookAt(e.x + Math.cos(hd) * 10, c.position.y + Math.tan(p) * 10, e.z + Math.sin(hd) * 10); c.rotateZ(-this.lean * 0.5); c.near = 0.08;
      c.fov = (tall ? 78 : 60) + k * k * 7;
    } else {
      this.chaseH += Math.atan2(Math.sin(this.h - this.chaseH), Math.cos(this.h - this.chaseH)) * Math.min(1, dt * 3.2); const h = this.chaseH + this.look, ch = Math.cos(h), sh = Math.sin(h); let D = (tall ? 6.2 : 4.6) + k * 1.1; for (let q = 1; q < D; q += 0.5) if (!free(this.x - ch * q, this.z - sh * q)) { D = Math.max(1.6, q - 0.4); break; }   // (never inside a wall)
     
      c.position.set(this.x - Math.cos(h) * D, this.y + 2.3, this.z - Math.sin(h) * D); c.up.set(0, 1, 0); c.lookAt(this.x + Math.cos(h) * 2.4, this.y + 1.45, this.z + Math.sin(h) * 2.4); c.rotateZ(-this.lean * 0.14); c.near = 0.25; c.fov = (tall ? 64 : 50) + k * k * 6;
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  }
}
