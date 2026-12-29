// Asking more of the tyres than they have: the back steps out and squeals, and if you keep at it you go down, slide, and get up again.
// Or from running into something hard. The scooter lies until the rider (thrown.ts) lifts it. (The sums are here; ride.ts moves the scooter by them.)
import * as THREE from 'three';

/** What the tyres can hold, m/s2, both ways together: less with speed, on a wet road and off it. (The bars ask 4.6 to 5.2 at most, the brakes up to 6.6, of which three quarters counts.) */
export const grip = (v: number, wet: number, off: boolean) => Math.max(2.2, 6.4 - 0.22 * Math.max(0, Math.abs(v) - 8)) * (1 - 0.35 * wet) * (off ? 0.74 : 1);

export class Fall {
  /** 0 all well ... 1 down you go. */ skid = 0; /** Seconds since you went down, or -1. */ t = -1; side = 1; /** Which way it slides. */ way = 0; private spin = 0; private spun = 0; private cry = 0; view = true; wet = 0;
  onSound: (what: 'skid' | 'scrape' | 'down', k: number) => void = () => {};
  readonly bits: THREE.Points; private P = new Float32Array(48 * 3).fill(-9e3); private C = new Float32Array(48 * 3); private V = new Float32Array(48 * 3); private L = new Float32Array(48); private n = 0;
  constructor() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.C, 3)); this.bits = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })); this.bits.frustumCulled = false; }
  get down() { return this.t >= 0; }
  clear() { this.skid = 0; this.t = -1; }
  /** Riding: true at the moment you go down. `lat`, `slow`: what is asked sideways and of the brakes, m/s2. */
  ask(dt: number, v: number, h: number, lat: number, slow: number, off: boolean): boolean {
    const s = Math.abs(v), over = Math.hypot(lat, slow * 0.75) - grip(v, this.wet, off); if (s < 7 || over <= 0) { this.skid = Math.max(0, this.skid - dt * 1.6); return false; }
    this.skid = Math.min(Math.abs(lat) < 1.6 ? 0.6 : 1, this.skid + dt * (0.55 + 0.45 * Math.min(2.5, over)) * (slow > 2 ? 1.7 : 1));   // (braking in a straight line slides, but does not throw you)
    this.side = Math.sign(lat) || 1; if (this.skid < 1) return false; this.t = 0; this.way = h; this.spin = this.side * 0.11; this.spun = 0; this.onSound('down', 1); return true;
  }
  /** Run into something: sliding off the way `h`, falling to that side, spun round by `spin` (radians a metre). */
  knock(h: number, side: number, spin = 0) { this.skid = 1; this.t = this.spun = 0; this.way = h; this.side = side; this.spin = spin; this.onSound('down', 1); }
  /** Lying and sliding: the new speed, how far round it turned, how far over it lies. It ends when it has been lifted (`up` 1). */
  slide(dt: number, v: number, off: boolean, up: number): { v: number; way: number; turn: number; lean: number; lift: number } {
    this.t += dt; const s = Math.max(0, Math.abs(v) - (off ? 9.5 : 8 - 2 * this.wet) * dt); const turn = Math.max(-3, Math.min(3, s * this.spin)) * dt * (this.spun < 2 ? 1 : 0); this.spun += Math.abs(turn);
    const k = Math.min(1, this.t / 0.38), lie = k * k * (3 - 2 * k) * (1 - up); if (up >= 1) { this.t = -1; this.skid = 0; } return { v: s, way: this.way, turn, lean: this.side * 1.28 * lie, lift: 0.27 * lie };
  }
  /** Smoke, dust, spray or sparks where it touches, and their noise. */
  show(dt: number, x: number, y: number, z: number, h: number, v: number, off: boolean) {
    const s = Math.abs(v), on = this.down ? s > 0.8 : this.skid > 0.12 && s > 4; if (on) { this.cry -= dt; if (this.cry <= 0) { this.cry = 0.09; this.onSound(this.down || off ? 'scrape' : 'skid', this.down ? Math.min(1, s / 12) : this.skid * (1 - 0.6 * this.wet)); } for (let i = 0; i < 2; i++) { const q = (this.n = (this.n + 1) % 48), k = q * 3, spark = this.down && !off && this.wet < 0.4, back = this.down ? 0 : 0.62; this.P[k] = x - Math.cos(h) * back + (Math.random() - 0.5) * 0.3; this.P[k + 1] = y + 0.05; this.P[k + 2] = z - Math.sin(h) * back + (Math.random() - 0.5) * 0.3; const c = off ? [0.5, 0.36, 0.22] : spark ? [2.6, 1.0, 0.18] : [0.72, 0.74, 0.76]; for (let j = 0; j < 3; j++) { this.C[k + j] = c[j]; this.V[k + j] = (Math.random() - 0.5) * (spark ? 3.4 : 1.4) + (j === 0 ? Math.cos(h) : j === 2 ? Math.sin(h) : 0) * v * 0.35; } this.V[k + 1] = 0.5 + Math.random() * (spark ? 2.4 : 0.9); this.L[q] = spark ? 0.45 : 0.6; } }
    let any = false; for (let q = 0; q < 48; q++) { if (this.L[q] <= 0) continue; any = true; this.L[q] -= dt; const k = q * 3; if (this.L[q] <= 0) { this.P[k + 1] = -9e3; continue; } this.V[k + 1] -= 5.5 * dt; for (let j = 0; j < 3; j++) this.P[k + j] += this.V[k + j] * dt; if (this.P[k + 1] < y + 0.02) this.P[k + 1] = y + 0.02; }
    if (any) { this.bits.geometry.attributes.position.needsUpdate = true; this.bits.geometry.attributes.color.needsUpdate = true; }
  }
}
