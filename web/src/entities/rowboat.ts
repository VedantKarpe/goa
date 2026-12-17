// The player's own canoe: walk into the river or the sea and you step into a little Goan fishing canoe (a dark wooden
// hull with an outrigger float, as the fishermen's on the Mandovi), and paddle about; paddle onto a bank and you step out
// again (the user, 17 Dec 2026: "board a boat"). It bobs on the swell and rocks as you paddle.
import * as THREE from 'three';
import { WATER_Y } from '../world/data';

const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });

function canoe(): THREE.Group {
  const g = new THREE.Group();
  // the hull: a half-round dugout, long and narrow, pointed at both ends (lies along x, the way the child faces)
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 5.2, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI), lam(0x5b3220));
  hull.position.y = 0.45; hull.castShadow = true; g.add(hull);
  for (const s of [-1, 1]) {   // the pointed ends
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 10, 1, false, 0, Math.PI).rotateX(Math.PI).rotateZ(-s * Math.PI / 2), lam(0x5b3220));
    tip.position.set(s * 3.15, 0.45, 0); g.add(tip);
  }
  const rim = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.08, 1.16), lam(0x8a5a36)); rim.position.y = 0.47; g.add(rim);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 1.0), lam(0x9a6a40)); seat.position.set(-0.4, 0.3, 0); g.add(seat);
  // the outrigger: a float on two arms out to one side
  const float = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 6).rotateZ(Math.PI / 2), lam(0x4a2a18)); float.position.set(0, 0.15, 1.7); g.add(float);
  for (const x of [-1.1, 1.1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.8), lam(0x6a4228)); a.position.set(x, 0.55, 0.85); g.add(a); }
  // the paddle, held across
  const pad = new THREE.Group(); pad.name = 'paddle';
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 5), lam(0x9a6a40)); shaft.rotation.x = Math.PI / 2; pad.add(shaft);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.45), lam(0x9a6a40)); blade.position.z = -0.95; pad.add(blade);
  pad.position.set(-0.1, 1.0, 0); g.add(pad);
  return g;
}

export class Rowboat {
  readonly obj = canoe();
  on = false;
  private t = 0; private stroke = 0;

  constructor() { this.obj.visible = false; this.obj.name = 'my canoe'; }

  /** Step into the canoe at (x, z). */
  board() { this.on = true; this.obj.visible = true; }
  /** Step out onto the bank. */
  leave() { this.on = false; this.obj.visible = false; }

  /** How high the child sits (in the canoe, on the water). */
  get seat() { return WATER_Y + 0.25 + Math.sin(this.t * 1.7) * 0.06; }

  /** Each frame while in it: follow the child, bob on the swell, rock and paddle while moving. */
  update(dt: number, x: number, z: number, heading: number, moving: boolean) {
    if (!this.on) return;
    this.t += dt; if (moving) this.stroke += dt * 4.5;
    this.obj.position.set(x, WATER_Y - 0.12 + Math.sin(this.t * 1.7) * 0.06, z);
    this.obj.rotation.set(Math.sin(this.t * 1.3) * 0.04 + (moving ? Math.sin(this.stroke) * 0.05 : 0), -heading, Math.sin(this.t * 0.9) * 0.025);
    const p = this.obj.getObjectByName('paddle')!;
    p.rotation.x = moving ? Math.sin(this.stroke) * 0.9 : 0.2;   // dipping one side, then the other
  }
}
