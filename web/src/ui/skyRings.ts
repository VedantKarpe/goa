// Rings in the sky: flying with a place to go (the trail, What's on, a waypoint), a big golden ring hangs over it, turned
// to meet the plane. Flying through it is arriving there, just as walking up to it is: the place is ticked off, the
// trail's stamp given, a chime and a burst of sparks. Missing it costs nothing: circle round, or land and walk in.
import * as THREE from 'three';

const R = 32, HIGH = 90;   // the ring's radius, and how high over the place it hangs (metres)

export class SkyRings {
  readonly group = new THREE.Group();
  private ring: THREE.Mesh;
  private glow: THREE.Mesh;
  private sparks: THREE.Points;
  private sparkT = -1;
  private key = '';                   // which place the ring is for
  private axis = new THREE.Vector3(1, 0, 0);
  private side = 0;                   // which side of the ring the plane was on last frame
  constructor(private groundAt: (x: number, z: number) => number) {
    this.group.name = 'sky rings';
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(R, 2.4, 12, 64), new THREE.MeshBasicMaterial({ color: 0xffc83a, fog: false }));
    this.glow = new THREE.Mesh(new THREE.TorusGeometry(R, 6, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    const n = 160, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), s = 30 + Math.random() * 50; vel[i * 3] = Math.sin(b) * Math.cos(a) * s; vel[i * 3 + 1] = Math.cos(b) * s; vel[i * 3 + 2] = Math.sin(b) * Math.sin(a) * s; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.userData.vel = vel;
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffe080, size: 3.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.sparks.visible = false; this.sparks.frustumCulled = false;
    this.group.add(this.ring, this.glow, this.sparks); this.ring.visible = this.glow.visible = false;
  }

  /** Each frame. `target`: where the player is heading (null: nowhere); `plane`: its position while flying (null: on the
   *  ground). Returns true on the frame the plane flies through the ring. */
  update(dt: number, t: number, target: { name: string; x: number; z: number } | null, plane: THREE.Vector3 | null): boolean {
    this.updateSparks(dt);
    const show = !!target && !!plane;
    this.ring.visible = this.glow.visible = show;
    if (!show) { this.key = ''; return false; }
    const c = new THREE.Vector3(target!.x, this.groundAt(target!.x, target!.z) + HIGH, target!.z);
    const k = `${target!.name}|${Math.round(target!.x)}|${Math.round(target!.z)}`;
    const toPlane = plane!.clone().sub(c); toPlane.y = 0;
    // turned to meet the plane, until it is close (then held still, so it does not swing round as you pass)
    if (k !== this.key || toPlane.length() > 260) { if (toPlane.lengthSq() > 1) this.axis.copy(toPlane).normalize(); }
    if (k !== this.key) { this.key = k; this.side = 0; }
    this.ring.position.copy(c); this.glow.position.copy(c);
    this.ring.lookAt(c.clone().add(this.axis)); this.glow.quaternion.copy(this.ring.quaternion);
    const pulse = 1 + Math.sin(t * 3) * 0.04; this.glow.scale.setScalar(pulse);
    (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(t * 3) * 0.08;
    // through it? the plane crosses the ring's plane within its opening (with some room to spare)
    const d = plane!.clone().sub(c), along = d.dot(this.axis), across = d.clone().sub(this.axis.clone().multiplyScalar(along)).length();
    const now = Math.sign(along) || this.side;
    const through = this.side !== 0 && now !== this.side && across < R * 1.35;
    this.side = now;
    if (through) { this.burst(c); return true; }
    return false;
  }

  private burst(at: THREE.Vector3) {
    const g = this.sparks.geometry, p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const a = (i / p.count) * Math.PI * 2; p.setXYZ(i, at.x + Math.cos(a) * R, at.y + Math.sin(a) * R, at.z); }
    p.needsUpdate = true; this.sparks.visible = true; this.sparkT = 0; this.ring.visible = this.glow.visible = false;
  }

  private updateSparks(dt: number) {
    if (this.sparkT < 0) return;
    this.sparkT += dt;
    const g = this.sparks.geometry, p = g.attributes.position as THREE.BufferAttribute, v = g.userData.vel as Float32Array;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + v[i * 3] * dt, p.getY(i) + (v[i * 3 + 1] - 20 * this.sparkT) * dt, p.getZ(i) + v[i * 3 + 2] * dt);
    p.needsUpdate = true;
    (this.sparks.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - this.sparkT / 1.6);
    if (this.sparkT > 1.6) { this.sparkT = -1; this.sparks.visible = false; }
  }
}
