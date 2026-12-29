// The rental scooter (?ride=1 only): one of the four town scooters (entities/scooters) to get on and ride, seen from the
// saddle or from behind. It gathers speed quickly and then ever more slowly, rolls on when you let go, leans into its turns, dips when
// braked, and shivers a little on rough ground.
import * as THREE from 'three';
import { HALF, onLine } from './rideFlag';
import mirrorPic from './mirror.jpg';
import { wetGlass } from '../areas/rideRain';
import { Mirrors } from './mirrors';
import { DESIGNS, ScooterModel, lighter, type Kind } from './scooters';
import { parked } from './scooters/parked';

const S = 1;                         // its real size, as everything is with the ride (world/lifeSize.ts)
const EYE_TALL = new THREE.Vector3(-0.17, 0.05, 0);   // (upright: further back, for both mirrors)
const EYE = new THREE.Vector3(-0.06, 0.02, 0);   // (a touch back from the rider's eyes, to have the hands in the picture)
/** How each of them rides. `top`: m/s, about what the real ones reach (80 to 86 km/h; until 26 Dec 2026 they stopped at 45, and every hired car left you behind); `go`, `brake`: m/s2; `turn`: how readily it turns; `quick`: how fast it answers the bars. */
interface Feel { top: number; go: number; brake: number; turn: number; quick: number }
const FEEL: Record<Kind, Feel> = {
  activa: { top: 23, go: 5.2, brake: 6.2, turn: 1, quick: 6 },       // the family's: easy, a bit of everything
  dio: { top: 23.6, go: 6.1, brake: 6.6, turn: 1.1, quick: 7.5 },      // light and quick
  fascino: { top: 24, go: 5.5, brake: 6.4, turn: 1.14, quick: 7 },   // the nimblest in a lane
  chetak: { top: 22, go: 4.1, brake: 5.4, turn: 0.9, quick: 4.6 },   // heavy, all steel: slow to start, steady in a bend
};

/** What the mirrors show: this street looking back, a still picture taken in the game itself (a true reflection would mean
 *  drawing the street twice). */
let back: THREE.Texture | null = null;
function behind(): THREE.Texture { if (back) return back; const t = back = new THREE.TextureLoader().load(mirrorPic); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** The soft dark patch on the ground under a scooter. */
export function blobs(at: THREE.Matrix4[]): THREE.InstancedMesh {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.45, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.5, 1.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), at.length); at.forEach((a, i) => m.setMatrixAt(i, a)); m.renderOrder = 1; m.userData.hasInk = true; m.computeBoundingSphere(); return m;
}

let pMat: THREE.Material | null = null; const parkedMat = () => pMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

export class Scooter {
  readonly obj = new THREE.Group();
  /** Ridden now? Seen from the saddle (or from behind)? */
  on = false; first = true;
  x = 0; z = 0; h = 0; v = 0; lean = 0; pitch = 0; bump = 0;
  /** 1 pulls and gives out at 38 km/h, 2 is slow from a stand and goes on to the top. 0: one gear for everything. */ gear = 0;
  private yaw = 0; private y = NaN; private t = 0; private rough = 0; private look = 0; private a = 0; private chaseH = 0; private spin = 0;
  private body = new THREE.Group(); private light: THREE.Group; private plainFace: [THREE.MeshBasicMaterial, THREE.Color][] = []; private glass: THREE.MeshBasicMaterial;
  readonly model: ScooterModel; readonly seat = new THREE.Object3D(); private readonly R: number; readonly feel: Feel; private bar = 0;

  /** One of the four (entities/scooters); `weak`: cut less finely, for a weak phone. */
  private hex: number;
  constructor(readonly kind: Kind, colour: string, private weak: boolean) {
    const d = weak ? lighter(kind) : DESIGNS[kind], hex = d.paints[colour] ?? Object.values(d.paints)[0], m = this.model = new ScooterModel(d, hex); this.R = d.wheels[0][1]; this.hex = hex;
    this.feel = FEEL[kind]; this.obj.name = 'ride vehicle'; this.obj.add(this.body); this.body.scale.setScalar(S); this.body.rotation.order = 'YXZ'; m.obj.traverse(o => { o.receiveShadow = false; }); this.body.add(m.obj, this.seat);   // (as the first one was: under the balconies' shade every colour went navy)
    this.seat.position.set(...d.seat);
    this.obj.add(blobs([new THREE.Matrix4().makeTranslation(0, 0.03, 0)]));
    // the mirrors: the street behind, and drops of rain on them and on the dial
    this.glass = new THREE.MeshBasicMaterial({ map: behind(), side: THREE.DoubleSide });
    this.dress(m.glass);
    m.dialObj.add(wetGlass(d.dial.w * 0.42, d.dial.h * 0.42, 1)); m.dialObj.traverse(o => { const q = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (q?.isMeshBasicMaterial) this.plainFace.push([q, q.color.clone()]); });
    // from further off, the light shape it has at a kerb
    const l = this.light = new THREE.Group(), pk = parked(kind), a = new THREE.Mesh(pk.paint, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: hex })), b = new THREE.Mesh(pk.rest, parkedMat()); a.castShadow = b.castShadow = true; l.add(a, b); l.visible = false; this.body.add(l);
    this.obj.traverse(o => { o.userData.hasInk = true; });
  }
  private dress(glass: THREE.Mesh[]) { const mm = this.glass; glass.forEach((g, i) => { g.material = mm; Mirrors.lay(g.geometry, i === 1); g.geometry.computeBoundingBox(); const b = g.geometry.boundingBox!, w = wetGlass((b.max.z - b.min.z) * 0.47, (b.max.y - b.min.y) * 0.47, 1 + i * 2); w.rotation.y = -Math.PI / 2; w.position.set(b.min.x, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2); g.add(w); }); }
  /** A phone held upright: the mirrors come in to where it can see them. */
  private tall = false; private upright(on: boolean) { if (on === this.tall) return; this.tall = on; const g = this.model.upright(on, this.weak, this.hex); if (g) this.dress(g); }
  /** Standing: the full shape only for who is near enough to see it. */
  seen(d: number) { const far = !this.on && d > 14; this.light.visible = far; this.model.obj.visible = !far; }

  place(x: number, z: number, h: number, ground: (x: number, z: number) => number) { this.x = x; this.z = z; this.h = this.chaseH = h; this.v = 0; this.y = ground(x, z); this.pose(0); }
  near(x: number, z: number) { return !this.on && Math.hypot(x - this.x, z - this.z) < 5; }
  /** The live picture for its mirrors. */
  mirror(t: THREE.Texture) { this.glass.map = t; }
  /** Where the rider's eyes are. */
  get eyeAt() { return this.body.localToWorld(new THREE.Vector3(...this.model.d.eye)); }
  mount() { this.on = true; this.v = this.bar = 0; this.look = 0; this.chaseH = this.h; }
  dismount() { this.on = false; this.v = 0; this.lean = this.pitch = this.a = 0; this.model.turn(0); this.pose(0); }
  get kmh() { return Math.abs(this.v) * 3.6; }

  /** go 0..1, brake 0..1, steer -1 (left) .. 1; `touch`: a finger steers, so the road helps it a little. */
  update(dt: number, go: number, brake: number, steer: number, touch: boolean, open: (x: number, z: number) => boolean, ground: (x: number, z: number) => number, paved: (x: number, z: number) => boolean) {
    const { top: VMAX, brake: BRAKE, turn, quick } = this.feel, low = this.gear === 1, GO = this.feel.go * (low ? 1.45 : this.gear === 2 ? 0.3 + 0.75 * Math.min(1, Math.abs(this.v) / 8) : 1); this.t += dt; const was = this.v, q = onLine(this.x, this.z), road = paved(this.x, this.z);
    if (brake > 0) { if (this.v > 0.15) this.v = Math.max(0, this.v - BRAKE * brake * dt); else this.v = Math.max(-1.4, this.v - 2 * brake * dt); }   // (stopped and still braking: pushed back with the feet)
    else if (low && this.v > 10.8) this.v -= Math.min(this.v - 10.6, (2.6 + (this.v - 10.6) * 0.5) * dt);   // (the engine holds it back)
    else if (go > 0) this.v += GO * go * Math.max(0, 1 - this.v / (low ? 13 : VMAX * (road ? 1 : 0.55))) * dt * (this.v < 0 ? 3 : 1);
    else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), (0.55 + 0.035 * Math.abs(this.v)) * dt);
    if (!road && this.v > VMAX * 0.55) this.v -= 5 * dt;
    if (touch && !this.gear && Math.abs(steer) < 0.12 && this.v > 1.5 && q.d < HALF + 1) {   // a finger held still: along the road, and drifting back to its left side
      const along = Math.cos(this.h) * q.dx + Math.sin(this.h) * q.dz, d = along >= 0 ? 1 : -1, dx = q.dx * d, dz = q.dz * d, off = (this.x - q.x) * dz - (this.z - q.z) * dx, want = Math.atan2(dz, dx) - Math.max(-0.22, Math.min(0.22, (2.2 - off) * 0.1));
      steer = Math.abs(along) > 0.6 ? Math.max(-0.35, Math.min(0.35, Math.atan2(Math.sin(want - this.h), Math.cos(want - this.h)) * 1.6)) : steer;
    }
    // the bars: a key is all or nothing, so they go over in a sixth of a second (a little more, at speed) and come back sooner; a finger's slide is followed at once
    const real = this.gear > 0, sp = Math.abs(this.v), turnIn = touch ? 12 : real ? (Math.abs(steer) > Math.abs(this.bar) && steer * this.bar >= 0 ? 4.6 : 8) : Math.abs(steer) > Math.abs(this.bar) && steer * this.bar >= 0 ? 6.5 - Math.min(2, sp * 0.16) : 9; this.bar += Math.max(-turnIn * dt, Math.min(turnIn * dt, steer - this.bar)); steer = this.bar;
    // (the realistic ride: it comes round harder at town speeds and less so when fast, one easing into the other, and answers in half the time)
    const slow = sp * 0.44, fast = (5.7 - 0.17 * Math.max(0, sp - 9)) / Math.max(sp, 0.5), most = real ? slow * fast / Math.hypot(slow, fast) * Math.min(turn, 1.05) : turn * Math.min(sp * 0.42, 4.6 / Math.max(sp, 1));
    const rate = steer * (real ? most * (0.55 + 0.45 * Math.abs(steer)) : most) * Math.sign(this.v || 1); this.yaw += (rate - this.yaw) * Math.min(1, dt * quick * (real ? 1.9 : 1)); this.h += this.yaw * dt;
    const step = this.v * dt, nx = this.x + Math.cos(this.h) * step, nz = this.z + Math.sin(this.h) * step; this.bump = 0;
    const nose = Math.sign(this.v || 1) * 0.8, ok = (x: number, z: number) => open(x, z) && open(x + Math.cos(this.h) * nose, z + Math.sin(this.h) * nose);
    if (ok(nx, nz) || !ok(this.x, this.z)) { this.x = nx; this.z = nz; }
    else { let slid = false; for (const a of [0.3, -0.3, 0.6, -0.6]) { const X = this.x + Math.cos(this.h + a) * step * 0.7, Z = this.z + Math.sin(this.h + a) * step * 0.7; if (open(X, Z)) { this.x = X; this.z = Z; this.h += a * 0.12; slid = true; break; } } if (sp > 2) this.bump = sp / VMAX; this.v *= slid ? 0.86 : -0.12; }
    // the body's answer: lean, dip and squat, shiver
    const acc = dt > 0 ? (this.v - was) / dt : 0; this.a += (Math.max(-9, Math.min(6, acc)) - this.a) * Math.min(1, dt * 7);
    this.lean += (Math.atan(this.v * this.yaw / 9.8) * (0.3 + 0.7 * Math.min(1, sp / 7.5)) - this.lean) * Math.min(1, dt * (real ? 9 : 7)); this.pitch = this.a * 0.0085;
    this.rough += ((road ? 0.35 : 1) - this.rough) * Math.min(1, dt * 6);
    this.model.turn(-Math.max(-0.5, Math.min(0.5, steer * 0.42 / (1 + sp * 0.28))));
    const gy = ground(this.x, this.z); this.y = Number.isFinite(this.y) && Math.abs(gy - this.y) < 2 ? this.y + (gy - this.y) * Math.min(1, dt * 14) : gy; this.spin += step / (this.R * S); this.pose(sp);
  }
  private shake(sp: number) { const k = this.rough * Math.min(1, sp / 8), s = this.t * (6 + sp); return k * (Math.sin(s * 3.1) * 0.5 + Math.sin(s * 5.3 + 1) * 0.3 + Math.sin(s * 1.27) * 0.6); }
  private pose(sp: number) {
    this.obj.position.set(this.x, this.y + this.shake(sp) * 0.012, this.z); this.obj.rotation.y = -this.h; this.body.rotation.x = this.on ? this.lean : this.model.d.lean; this.body.rotation.z = this.on ? this.pitch : 0;
    this.model.roll(this.spin); this.model.speed(Math.min(99, this.kmh));
  }

  /** Puts the camera in the saddle, or behind. `turn`: looking about (springs back). */
  camera(c: THREE.PerspectiveCamera, dt: number, turn: number, free: (x: number, z: number) => boolean, dark: number, wet = 0) {
    if (this.glass.map === back) this.glass.color.setRGB(1 - 0.58 * wet, 1 - 0.52 * wet, 1 - 0.46 * wet).multiplyScalar(1 - 0.85 * dark); else this.glass.color.setScalar(0.92);   // (the live picture has the hour and the weather in it)
    for (const [q, c0] of this.plainFace) q.color.copy(c0).multiplyScalar(1 - 0.35 * dark);
    this.look = Math.max(-1.9, Math.min(1.9, this.look + turn)); if (Math.abs(turn) < 1e-4) this.look *= Math.pow(0.12, dt);
    const sp = Math.abs(this.v), k = sp / this.feel.top, tall = c.aspect < 0.8; this.upright(tall && this.first); this.obj.updateMatrixWorld(true);
    if (this.first) {
      const e = this.body.localToWorld(new THREE.Vector3(...this.model.d.eye).add(tall ? EYE_TALL : EYE)), h = this.h + this.look, r = this.shake(sp); c.position.copy(e); c.position.y += r * 0.008;
      // the head stays nearer upright than the scooter, turns into the bend, nods with the brakes
      const hd = h + this.yaw * 0.22, p = (tall ? -0.04 : -0.27) + this.pitch * 1.6 + r * 0.0022; c.up.set(0, 1, 0); c.lookAt(e.x + Math.cos(hd) * 10, c.position.y + Math.tan(p) * 10, e.z + Math.sin(hd) * 10); c.rotateZ(-this.lean * 0.5); c.near = 0.08;
      c.fov = (tall ? 78 : 66) + k * k * 7;
    } else {
      this.chaseH += Math.atan2(Math.sin(this.h - this.chaseH), Math.cos(this.h - this.chaseH)) * Math.min(1, dt * 3.2); const h = this.chaseH + this.look, ch = Math.cos(h), sh = Math.sin(h); let D = (tall ? 6.2 : 4.6) + k * 1.1; for (let q = 1; q < D; q += 0.5) if (!free(this.x - ch * q, this.z - sh * q)) { D = Math.max(1.6, q - 0.4); break; }   // (never inside a wall)
     
      c.position.set(this.x - Math.cos(h) * D, this.y + 2.3, this.z - Math.sin(h) * D); c.up.set(0, 1, 0); c.lookAt(this.x + Math.cos(h) * 2.4, this.y + 1.45, this.z + Math.sin(h) * 2.4); c.rotateZ(-this.lean * 0.14); c.near = 0.25; c.fov = (tall ? 64 : 50) + k * k * 6;
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  }
}
