// The rider off his scooter: thrown by a blow (or low-sided), through the air, along the ground, up again, back to the scooter, which he
// lifts and gets on. It runs by itself; holding "go" hurries him. ride.ts asks `lift` how far the scooter is up again.
import * as THREE from 'three';
import type { Player } from '../entities/player';
import type { ScooterModel } from '../entities/scooters';

type Pose = { y: number; r: number; spine: number; head: [number, number]; arms: [number, number, number][]; legs: [number, number, number][] };   // (the hips' height and tilt; then splay, swing and bend of each arm and leg, his right first)
const AIR: Pose = { y: 0, r: 0, spine: -0.1, head: [0, 0.35], arms: [[0.25, 2.1, 0.5], [0.35, 1.7, 0.8]], legs: [[0.12, 0.5, -1.0], [0.2, -0.1, -0.6]] };
const FLAT: Pose = { y: 0.13, r: -1.53, spine: 0, head: [0.95, 0.12], arms: [[1.75, 0.1, 0.12], [2.3, 0.1, 0.2]], legs: [[0.16, 0, -0.06], [0.3, 0.04, -0.12]] };
const FOURS: Pose = { y: 0.44, r: -1.22, spine: 0, head: [0, 0.35], arms: [[0.12, 1.2, 0.06], [0.12, 1.25, 0.1]], legs: [[0.08, 1.2, -1.5], [0.08, 1.35, -1.6]] };
const KNEEL: Pose = { y: 0.47, r: -0.3, spine: -0.12, head: [0.2, 0.1], arms: [[0.1, 0.95, 0.7], [0.14, 0.3, 0.3]], legs: [[0.1, 1.72, -1.5], [0.06, 0.25, -1.5]] };
const BEND: Pose = { y: 0.7, r: -0.72, spine: -0.32, head: [0, 0.4], arms: [[0.22, 1.35, 0.1], [0.22, 1.35, 0.1]], legs: [[0.16, 1.5, -1.28], [0.16, 1.42, -1.2]] };
const HELD: Pose = { y: 0.885, r: -0.1, spine: -0.08, head: [0, -0.1], arms: [[0.2, 0.85, 0.45], [0.2, 0.85, 0.45]], legs: [[0.1, 0.28, -0.3], [0.1, -0.05, -0.12]] };
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), smooth = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

export interface Ground { /** The surface at (x, z). */ y: (x: number, z: number) => number; /** Is something solid there, for a man whose middle is `up` above the ground? */ solid: (x: number, z: number, up: number) => boolean }
type Stage = 'air' | 'slide' | 'lie' | 'rise' | 'walk' | 'lift' | 'on';

export class Thrown {
  /** What he is doing, or '' when he rides. */ stage: Stage | '' = ''; x = 0; z = 0; y = 0; h = 0; /** 0 the scooter lies, 1 it stands. */ lift = 0; onLand: (k: number) => void = () => {};
  private vx = 0; private vy = 0; private vz = 0; private up = 0; private t = 0; private all = 0; private step = 0; private roll = 0; private rolls = 0; private tip = 0; private stuck = 0; private model: ScooterModel | null = null; private lost = 0;
  private joints: THREE.Object3D[]; private was: THREE.Quaternion[]; private low = new THREE.Vector3();
  constructor(private man: Player, private at: Ground) { const b = man.boy; this.joints = [b.root, b.spine, b.head, ...[...b.arms, ...b.legs].flatMap(l => [l.a, l.b, l.end])]; this.was = this.joints.map(() => new THREE.Quaternion()); }
  get active() { return this.stage !== ''; }
  /** Off he goes, from the saddle at (x, y, z) facing h, with a speed of his own (vx, vy up, vz). */
  go(m: ScooterModel, x: number, y: number, z: number, h: number, vx: number, vy: number, vz: number) {
    if (this.active) return; this.model = m; this.man.ride(null); this.man.boy.helmet(true); this.stage = 'air'; this.x = x; this.y = y; this.z = z; this.h = h; this.vx = vx; this.vy = vy; this.vz = vz; this.up = 0.86; this.t = this.all = this.lift = this.tip = this.roll = this.lost = this.stuck = 0; this.rolls = Math.hypot(vx, vz) > 6.5 ? 1 : 0; this.place(0, 60);
  }
  /** Back on at once (a new start). */
  clear() { if (!this.active) return; this.stage = ''; this.lift = 0; this.man.ride(this.model); }
  /** One moment. The scooter lies at (bx, bz) facing bh, on its `side`. */
  update(dt: number, bx: number, bz: number, bh: number, side: number, hurry: boolean) {
    if (!this.active) return; this.all += dt; const q = hurry && this.stage !== 'air' && this.stage !== 'slide' ? 1.7 : 1; this.t += dt * q; const s = Math.hypot(this.vx, this.vz);
    const move = (vx: number, vz: number, r: number) => { const nx = this.x + vx * dt, nz = this.z + vz * dt, L = Math.hypot(vx, vz) || 1; if (this.at.solid(nx + vx / L * r, nz + vz / L * r, this.up)) return false; this.x = nx; this.z = nz; return true; };
    if (this.stage === 'air') {
      if (s > 0.1 && !move(this.vx, this.vz, 0.3)) { let k = -side; const rx = -Math.sin(bh), rz = Math.cos(bh); if (this.at.solid(this.x + rx * k * 1.4, this.z + rz * k * 1.4, 0.3)) k = -k; this.vx = this.vx * -0.1 + rx * k * 2.4; this.vz = this.vz * -0.1 + rz * k * 2.4; this.rolls = 0; this.onLand(0.6); }   // (stopped short: off to one side, clear of the scooter)
      const g = this.at.y(this.x, this.z); this.vy -= 9.8 * dt; this.up += this.vy * dt; if (this.up < 1.4) this.up += this.y - g; this.y = g; this.tip += (1 - this.tip) * Math.min(1, dt * (2.2 + s * 0.35));
      if (this.up < 0.16 + 0.3 * (1 - this.tip) && this.vy < 0) { this.onLand(Math.min(1, (Math.abs(this.vy) + s * 0.4) / 8)); this.next('slide'); } this.place(dt, 9);
    } else if (this.stage === 'slide') {
      const v = Math.max(0, s - 7.5 * dt); if (s > 0.05) { if (!move(this.vx, this.vz, 0.35)) { this.vx = this.vz = 0; this.onLand(0.35); } else { this.vx *= v / s; this.vz *= v / s; } } if (this.rolls) this.roll = Math.min(Math.PI * 2, this.roll + dt * (1.5 + s * 1.1)); this.tip = 1; this.up = 0.13; if (v < 0.1 && (!this.rolls || this.roll >= Math.PI * 2)) this.next('lie'); this.place(dt, 14);
    } else if (this.stage === 'lie') { if (this.t > 0.55) this.next('rise'); this.place(dt, 9); }
    else if (this.stage === 'rise') { if (this.t > 1.35) this.next('walk'); this.place(dt, this.t < 0.5 ? 6.5 : 8); }
    else if (this.stage === 'walk') {
      // to the side its wheels point to; the other one if that is shut
      const rx = -Math.sin(bh), rz = Math.cos(bh); let k = -side; if (this.at.solid(bx + rx * k * 0.6, bz + rz * k * 0.6, 0.9)) k = side; const tx = bx + rx * k * 0.6 + Math.cos(bh) * 0.12, tz = bz + rz * k * 0.6 + Math.sin(bh) * 0.12, dx = tx - this.x, dz = tz - this.z, D = Math.hypot(dx, dz), far = D > 5 || hurry, pace = Math.min(far ? 3.4 : 1.7, 0.5 + D * 2.4);
      // round the scooter itself, not through it
      const over = (this.x - bx) * rx + (this.z - bz) * rz, along = (this.x - bx) * Math.cos(bh) + (this.z - bz) * Math.sin(bh); let gx = dx, gz = dz; if (over * k < 0.35 && Math.abs(along) < 1.5 && D > 0.5) { const e = along >= 0 ? 1.7 : -1.7; gx = bx + Math.cos(bh) * e + rx * k * 0.4 - this.x; gz = bz + Math.sin(bh) * e + rz * k * 0.4 - this.z; if (Math.hypot(gx, gz) < 0.3) { gx = rx * k; gz = rz * k; } }
      const L = Math.hypot(gx, gz) || 1, to = Math.atan2(gz, gx); let ok = false; for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) if (move(Math.cos(to + a) * pace, Math.sin(to + a) * pace, 0.2)) { this.turn(to + a, dt); ok = Math.abs(a) < 1.2; break; } this.stuck = ok && L > 0 ? Math.max(0, this.stuck - dt) : this.stuck + dt; this.lost += dt;
      this.step += dt * 2 * Math.PI * pace / (far ? 1.9 : 1.35); if (D < 0.12 || this.stuck > 1.2 || this.lost > 9) { if (D > 0.12) { this.x = tx; this.z = tz; } this.next('lift'); } this.y = this.at.y(this.x, this.z); this.place(dt, 14, far ? 0.45 : 0);
    } else if (this.stage === 'lift') {
      const over = (this.x - bx) * -Math.sin(bh) + (this.z - bz) * Math.cos(bh); this.turn(Math.atan2(Math.cos(bh) * -Math.sign(over), Math.sin(bh) * Math.sign(over)), dt, 9); this.lift = smooth((this.t - 0.45) / 0.95); if (this.t > 1.6) { this.mount(); return; } this.place(dt, 9);
    } else if (this.stage === 'on' && this.t > 0.5) { this.stage = ''; this.lift = 0; }
  }
  /** After the seated pose was taken: eased into it from how he stood beside it. */
  settle() { if (this.stage !== 'on') return; const k = smooth(this.t / 0.5), r = this.man.boy.root; this.joints.forEach((j, i) => { const to = j.quaternion.clone(); j.quaternion.copy(this.was[i]).slerp(to, k); }); const y = Math.sin(k * Math.PI) * 0.16; r.position.lerpVectors(this.low, r.position.clone(), k); r.position.y += y; }
  private next(s: Stage) { this.stage = s; this.t = 0; }
  private turn(to: number, dt: number, k = 7) { this.h += Math.atan2(Math.sin(to - this.h), Math.cos(to - this.h)) * Math.min(1, dt * k); }
  private mount() {
    const b = this.man.boy; b.root.updateWorldMatrix(true, false); const M = b.root.matrixWorld.clone(); this.joints.forEach((j, i) => this.was[i].copy(j.quaternion)); this.man.ride(this.model); this.lift = 1; b.obj.updateWorldMatrix(true, false); M.premultiply(b.obj.matrixWorld.clone().invert()); M.decompose(this.low, this.was[0], new THREE.Vector3()); this.next('on');
  }
  private place(dt: number, rate: number, run = 0) {
    const m = this.man, b = m.boy; m.obj.position.set(this.x, this.y, this.z); m.obj.rotation.y = -this.h; m.heading = this.h; const fly = this.stage === 'air' || this.stage === 'slide';
    this.joints.forEach((j, i) => this.was[i].copy(j.quaternion)); this.low.copy(b.root.position); b.stand(this.all);
    if (this.stage === 'walk') b.stride(this.step, run); else { let P: Pose = FLAT; if (this.stage === 'air') P = AIR; else if (this.stage === 'rise') P = this.t < 0.5 ? FOURS : this.t < 0.95 ? KNEEL : HELD; else if (this.stage === 'lift') P = this.t < 0.6 ? BEND : HELD; this.pose(P); }
    if (fly) { const up = this.stage === 'air' ? this.up : 0.13 + 0.08 * Math.sin(this.roll / 2); b.root.position.y = up; b.root.quaternion.setFromAxisAngle(Z, -1.53 * this.tip).multiply(new THREE.Quaternion().setFromAxisAngle(Y, this.roll)); }
    const e = 1 - Math.exp(-dt * rate); this.joints.forEach((j, i) => { if (i === 0 && fly) return; const to = j.quaternion.clone(); j.quaternion.copy(this.was[i]).slerp(to, e); }); if (!fly) b.root.position.lerpVectors(this.low, b.root.position.clone(), e); b.blink(this.all);
  }
  private pose(p: Pose) {
    const b = this.man.boy, set = (l: { a: THREE.Object3D; b: THREE.Object3D; end: THREE.Object3D }, q: [number, number, number], s: number, foot: boolean) => { l.a.rotation.set(-s * q[0], 0, q[1]); l.b.rotation.set(0, 0, q[2]); l.end.rotation.set(0, 0, foot ? (this.stage === 'lie' || this.stage === 'slide' ? -1.1 : -(p.r + q[1] + q[2]) * (Math.abs(p.r + q[1] + q[2]) < 1 ? 1 : 0.55)) : 0); };
    b.root.position.set(0, p.y, 0); b.root.rotation.set(0, 0, p.r); b.spine.rotation.set(0, 0, p.spine); b.head.rotation.set(0, p.head[0], p.head[1]); b.arms.forEach((l, i) => set(l, p.arms[i], i ? -1 : 1, false)); b.legs.forEach((l, i) => set(l, p.legs[i], i ? -1 : 1, true));
  }
}
