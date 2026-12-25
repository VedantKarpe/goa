// The player in the world: the teenage boy (teen.ts) behind the same calls the child had (obj, hand, heading, carry, update),
// and three more: `ride` a scooter, `row` the canoe, `sitAt` a wheel. Changes of pose are eased, never a jump.
import { PLAYER } from '../world/lifeSize';
import * as THREE from 'three';
import { gloss } from './scooters/kit';
import type { ScooterModel } from './scooters';
import { Teen } from './teen';

export const PLAYER_SCALE = PLAYER;   // (world/lifeSize.ts)
type P3 = [number, number, number];
export interface Seat { seat: P3; grips: [P3, P3] | null; feet: [P3, P3]; back?: number }
/** At a wheel, in metres from the floor under the seat (life size): for a picture with the door open or an open jeep. */
export const SEATS: Record<'car' | 'plane', Seat> = {
  car: { seat: [-0.25, 0.3, 0], grips: [[0.24, 0.74, 0.16], [0.24, 0.74, -0.16]], feet: [[0.5, 0.13, 0.1], [0.5, 0.13, -0.1]], back: 0.16 },
  plane: { seat: [-0.25, 0.34, 0], grips: [[0.22, 0.72, 0.13], [0.22, 0.72, -0.13]], feet: [[0.55, 0.13, 0.13], [0.55, 0.13, -0.13]], back: 0.1 },
};
const v = (p: P3) => new THREE.Vector3(...p), two = (a: [P3, P3]) => [v(a[0]), v(a[1])] as [THREE.Vector3, THREE.Vector3];

export class Player {
  readonly obj = new THREE.Group();
  /** What holds the torch: goes where the player goes, but stays in the scene when he is hidden (how many lamps there are is
   *  written into every shader, so this one is dimmed, never hidden). */
  readonly hand = new THREE.Group();
  readonly boy: Teen; heading = 0;   // radians, 0 = facing +X (east)
  private lamp = new THREE.SpotLight(0xfff2d8, 0, 45, 0.45, 0.5, 1.4); private t = 0; private p = 0; private run = 0;
  private on: ScooterModel | null = null; private paddle: THREE.Object3D | null = null; private at: Seat | null = null;
  private joints: THREE.Object3D[]; private was: THREE.Quaternion[]; private low = new THREE.Vector3(); private fresh = true;

  /** The game's own kind of material, unless `env` (a sky to shine with) is given. `fine`: how finely he is cut. */
  constructor(o: { painted?: boolean; env?: THREE.Texture | null; scale?: number; fine?: number } = {}) {
    const k = o.scale ?? PLAYER_SCALE; this.boy = new Teen(o.env && !o.painted ? gloss(o.env, 0.55) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), o.fine ?? 0.5); this.boy.obj.scale.setScalar(k); this.obj.add(this.boy.obj); this.boy.helmet(false);
    const b = this.boy; this.joints = [b.root, b.spine, b.head, ...[...b.arms, ...b.legs].flatMap(l => [l.a, l.b, l.end])]; this.was = this.joints.map(() => new THREE.Quaternion());
    this.lamp.position.set(0.3 * k, 0.95 * k, -0.24 * k); this.lamp.target.position.set(14, -2, -0.24 * k); this.hand.add(this.lamp, this.lamp.target);
  }
  /** Before the picture is drawn. */
  carry() { this.hand.position.copy(this.obj.position); this.hand.quaternion.copy(this.obj.quaternion); this.hand.scale.copy(this.obj.scale); if (!this.obj.visible) this.lamp.intensity = 0; }

  /** Onto a scooter (he moves, leans and dips with it, helmet on), or off it with null. */
  ride(m: ScooterModel | null) { if (m === this.on) return; const k = this.boy.obj.scale; if (m) { this.size ??= k.x; m.obj.add(this.boy.obj); k.setScalar(1); } else { this.obj.add(this.boy.obj); k.setScalar(this.size ?? PLAYER_SCALE); this.boy.own(false); } this.on = m; this.boy.helmet(!!m); this.fresh = true; }
  private size: number | undefined;
  /** Into the canoe: `paddle` is the paddle itself (its shaft along z), which his hands follow; null to stand up again. */
  row(paddle: THREE.Object3D | null) { if (paddle !== this.paddle) { this.paddle = paddle; this.fresh = true; if (PLAYER !== 1.5 && !this.on) this.boy.obj.scale.setScalar(paddle ? 1.5 : PLAYER); } }   // (the canoe was built for him at 1.5)
  /** At a wheel (SEATS), or null. */
  sitAt(s: Seat | null) { if (s !== this.at) { this.at = s; this.fresh = true; } }

  /** Each frame; `speed` in m/s. */
  update(dt: number, speed: number, night: boolean) {
    const b = this.boy, k = b.obj.scale.x; this.t += dt; this.obj.rotation.y = -this.heading; this.lamp.intensity = night ? 900 : 0;
    if (!this.obj.visible && !this.on) return; b.blink(this.t);
    this.joints.forEach((j, i) => this.was[i].copy(j.quaternion)); this.low.copy(b.root.position);
    if (this.on) { const m = this.on, d = m.d; m.obj.updateWorldMatrix(true, true); const g = [1, -1].map(s => b.obj.worldToLocal(m.front.localToWorld(new THREE.Vector3(d.grip[0] - d.steer.at[0], d.grip[1] - d.steer.at[1], d.grip[2] * s)))) as [THREE.Vector3, THREE.Vector3]; b.sit(d.seat, g, [1, -1].map(s => new THREE.Vector3(d.foot[0], d.foot[1] + 0.08, d.foot[2] * s)) as [THREE.Vector3, THREE.Vector3], -0.06); }
    else if (this.paddle) { const q = this.paddle; q.updateWorldMatrix(true, false); b.obj.updateWorldMatrix(true, false); const g = [1, -1].map(s => b.obj.worldToLocal(q.localToWorld(new THREE.Vector3(0, 0, s * 0.36)))) as [THREE.Vector3, THREE.Vector3]; b.sit([-0.27, 0.09, 0], g, two([[0.36, 0.19, 0.12], [0.36, 0.19, -0.12]]), -0.12); }
    else if (this.at) b.sit(this.at.seat, this.at.grips && two(this.at.grips), two(this.at.feet), this.at.back);
    else if (speed > 0.1) { const s = speed / k; this.run += (Math.min(1, Math.max(0, (s - 1.6) / 2.6)) - this.run) * Math.min(1, dt * 6); this.p += dt * Math.min(12.5, 2 * Math.PI * s / (1.35 + this.run * 1.1)); b.stride(this.p, this.run); }
    else { this.run = 0; b.stand(this.t); }
    // ease from the last pose, except on the frame he gets on or off
    if (this.fresh) { this.fresh = false; return; }
    const e = this.on || this.paddle ? 1 : 1 - Math.exp(-dt * 16); if (e < 1) { this.joints.forEach((j, i) => { const to = j.quaternion.clone(); j.quaternion.copy(this.was[i]).slerp(to, e); }); b.root.position.lerpVectors(this.low, b.root.position.clone(), e); }
  }
}
