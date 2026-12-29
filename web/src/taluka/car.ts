// The car you drive in the realistic ride: a small blue hatchback, from behind its wheel (the town's own cockpit, entities/cockpit.ts)
// or from behind it (drawn with the rest of the traffic, life.ts). To ride.ts it is one more thing to ride, with the scooter's own names
// for its place, speed and lean; it cannot fall over, and it is wider and longer than one.
import * as THREE from 'three';
import { Cockpit } from '../entities/cockpit';
import { SPECS } from '../entities/cars';
import { gloss } from '../entities/scooters/kit';

/** Which of the traffic's cars it is (props.ts): the blue hatchback; and its paint. */
export const MINE = 24, PAINT = 0x2a4f8c;
/** Half its length and half its breadth, metres. */
export const HALF = 1.93, SIDE = 0.8;
/** km/h at which it goes up from each gear, and comes back down. */
const UP = [16, 32, 50, 70], DOWN = [11, 24, 40, 58];
/** Sideways, m/s2: as much as is asked of its tyres at the most, and less the faster it goes. */
const hold = (v: number) => 5.4 - 0.1 * Math.max(0, v - 9);

export class Car {
  readonly car = true; readonly obj = new THREE.Group(); on = false; first = true; x = 0; z = 0; h = 0; v = 0; lean = 0; pitch = 0; bump = 0; gear = 1;
  readonly feel = { top: 28, go: 4.6, brake: 8, turn: 1, quick: 7 }; readonly pit = new Cockpit(SPECS.swift, PAINT);
  /** Metres its wheels have rolled. */ far = 0;
  private yaw = 0; private y = NaN; private bar = 0; private look = 0; private chaseH = 0; private a = 0; private t = 0; private rough = 0; private spare = new THREE.Vector3();
  constructor() {
    const shiny = gloss(null); shiny.envMapIntensity = 0.7; this.obj.name = 'ride vehicle'; this.obj.rotation.order = 'YXZ'; this.obj.add(this.pit.obj);
    this.pit.obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).type === 'MeshLambertMaterial') m.material = shiny; if (m.isMesh) m.receiveShadow = true; });
  }
  get kmh() { return Math.abs(this.v) * 3.6; }
  get eyeAt() { return this.obj.localToWorld(this.spare.copy(this.pit.eye)).clone(); }
  mirror(t: THREE.Texture) { this.pit.mirror(t); }
  mount() { this.on = true; this.v = this.bar = this.look = 0; this.chaseH = this.h; }
  place(x: number, z: number, h: number, ground: (x: number, z: number) => number) { this.x = x; this.z = z; this.h = this.chaseH = h; this.v = this.yaw = this.bar = 0; this.y = ground(x, z); this.pose(); }
  /** The gear for this speed, from the one it is in. */
  shift() { const v = this.kmh, g = this.gear; return g < 5 && v > UP[g - 1] ? g + 1 : g > 1 && v < DOWN[g - 2] ? g - 1 : g; }

  update(dt: number, go: number, brake: number, steer: number, touch: boolean, _open: unknown, ground: (x: number, z: number) => number, paved: (x: number, z: number) => boolean) {
    const F = this.feel, was = this.v, road = paved(this.x, this.z), top = F.top * (road ? 1 : 0.5); this.t += dt; this.bump = 0;
    if (brake > 0) this.v = was > 0.2 ? Math.max(0, was - F.brake * brake * dt) : Math.max(-4, was - 2.6 * brake * dt);
    else if (go > 0) this.v += (was < 0 ? 7 : F.go * Math.max(0, 1 - was / top)) * go * dt;
    else this.v -= Math.sign(was) * Math.min(Math.abs(was), (0.6 + 0.03 * Math.abs(was)) * dt);
    if (!road && this.v > top) this.v -= 5 * dt;
    const sp = Math.abs(this.v), r = touch ? 9 : steer * this.bar >= 0 && Math.abs(steer) > Math.abs(this.bar) ? 3 : 6; this.bar += Math.max(-r * dt, Math.min(r * dt, steer - this.bar));
    // how fast it comes round: by its turning circle when slow, by its tyres when fast, one easing into the other
    const a = sp * 0.25, b = hold(sp) / Math.max(sp, 0.5), rate = this.bar * (a * b) / Math.hypot(a, b || 1) * Math.sign(this.v || 1); this.yaw += ((sp < 0.05 ? 0 : rate) - this.yaw) * Math.min(1, dt * F.quick); this.h += this.yaw * dt;
    this.x += Math.cos(this.h) * this.v * dt; this.z += Math.sin(this.h) * this.v * dt; this.far += this.v * dt;
    const acc = dt > 0 ? (this.v - was) / dt : 0; this.a += (Math.max(-9, Math.min(5, acc)) - this.a) * Math.min(1, dt * 6); this.pitch = this.a * 0.004;
    this.lean += (-this.v * this.yaw * 0.006 - this.lean) * Math.min(1, dt * 5);   // (it rolls outward, a little)
    this.rough += ((road ? 0.25 : 1) - this.rough) * Math.min(1, dt * 6); const gy = ground(this.x, this.z); this.y = Number.isFinite(this.y) && Math.abs(gy - this.y) < 2 ? this.y + (gy - this.y) * Math.min(1, dt * 12) : gy; this.pose();
  }
  private shake() { const sp = Math.abs(this.v), s = this.t * (5 + sp * 0.8); return this.rough * Math.min(1, sp / 9) * (Math.sin(s * 2.7) * 0.6 + Math.sin(s * 4.9 + 1) * 0.4); }
  private pose() { this.obj.position.set(this.x, this.y + this.shake() * 0.007, this.z); this.obj.rotation.y = -this.h; this.obj.rotation.x = this.lean; }

  camera(c: THREE.PerspectiveCamera, dt: number, turn: number, free: (x: number, z: number) => boolean, dark: number) {
    const tall = c.aspect < 0.8, sp = Math.abs(this.v), k = Math.min(1, sp / 24) ** 2; this.look = Math.max(-2.4, Math.min(2.4, this.look + turn)); if (Math.abs(turn) < 1e-4) this.look *= Math.pow(0.12, dt);
    this.pit.obj.visible = this.first; this.pit.stand(tall); this.pit.turn(this.bar * 1.15); this.pit.speed(this.kmh); this.pit.night(dark); this.obj.updateMatrixWorld(true); c.up.set(0, 1, 0);
    if (this.first) {
      const e = this.eyeAt, a = this.h + this.look + this.yaw * 0.16, p = (tall ? -0.1 : -0.15) + this.pitch * 1.2; c.position.copy(e); c.lookAt(e.x + Math.cos(a) * 10, e.y + Math.tan(p) * 10, e.z + Math.sin(a) * 10); c.rotateZ(-this.lean * 0.6); c.near = 0.08; c.fov = (tall ? 78 : 66) + k * 6;
    } else {
      this.chaseH += Math.atan2(Math.sin(this.h - this.chaseH), Math.cos(this.h - this.chaseH)) * Math.min(1, dt * 3.6); const a = this.chaseH + this.look, C = Math.cos(a), S = Math.sin(a); let D = (tall ? 8.6 : 6.4) + k; for (let q = 2.2; q < D; q += 0.5) if (!free(this.x - C * q, this.z - S * q)) { D = Math.max(2.6, q - 0.4); break; }
      c.position.set(this.x - C * D, this.y + 2.5, this.z - S * D); c.lookAt(this.x + C * 2.6, this.y + 1.2, this.z + S * 2.6); c.near = 0.25; c.fov = (tall ? 64 : 50) + k * 6;
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  }
  /** The eye is where it stays this time: an upright phone's mirrors go to the screen's edges. */
  last(c: THREE.PerspectiveCamera) { if (this.first) this.pit.blocks(c, 0.24); }   // (clear of the round buttons)
}
