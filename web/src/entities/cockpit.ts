// The inside of the car you drive, seen from the driver's seat: right-hand drive, as in Goa. Dashboard, wheel with your hands
// on it, a speedometer that reads, pillars, doors, bonnet in the car's own colour, and mirrors that show the street behind.
// Built to the proportions of each car (cars.ts); no maker's name anywhere. Metres: x forward, y up, z to the right.
import * as THREE from 'three';
import type { Spec } from './cars';
import { Mirrors } from './mirrors';
import { PHONE_RIDE } from '../world/look';
import { ball, box, join, matt, pipe, rod, type Part, type V3 } from './scooters/kit';

// (the phones' plainer light left a dark dashboard, the wheel and the dial one black shape)
const DASH = PHONE_RIDE ? 0x5d6066 : 0x34373c, DARK = PHONE_RIDE ? 0x3f4146 : 0x222327, GRIP = PHONE_RIDE ? 0x85888e : 0x4a4d52, LINING = 0xa39c8e, SEAT = 0x5a5650, TRIM = 0x8d9095, SKIN = 0xa86f49, SLEEVE = 0xd9a021, RIM = 0.185, TILT = 0.42;
const quad = (a: V3, b: V3, c: V3, d: V3): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return g; };
/** A flat bar between two points: `w` across, `t` thick. */
const bar = (a: V3, b: V3, r: number): THREE.BufferGeometry => rod(a, b, r, r, 8);

/** The speedometer: 0 to 140 km/h over three quarters of a circle. */
const A0 = Math.PI * 1.25, turnOf = (kmh: number) => A0 - Math.min(140, Math.max(0, kmh)) / 140 * Math.PI * 1.5;
function face(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d')!; c.fillStyle = '#0b0d11'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.strokeStyle = '#c9ccd0'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 122, 0, 7); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 25px Mukta, sans-serif';
  for (let v = 0; v <= 140; v += 10) { const a = turnOf(v), x = Math.cos(a), y = -Math.sin(a), big = v % 20 === 0; c.strokeStyle = v >= 100 ? '#ff5a3c' : '#f4f2ea'; c.lineWidth = big ? 5 : 3; c.beginPath(); c.moveTo(x * 112, y * 112); c.lineTo(x * (big ? 95 : 102), y * (big ? 95 : 102)); c.stroke(); if (big) { c.fillStyle = '#f4f2ea'; c.fillText(String(v), x * 75, y * 75); } }
  c.fillStyle = '#b9bcc2'; c.font = '600 19px Mukta, sans-serif'; c.fillText('km/h', 0, 52); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** A mirror's glass, facing back: a rounded oblong. */
function pane(w: number, h: number, r: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return new THREE.ShapeGeometry(s, 5).rotateY(-Math.PI / 2);
}

export class Cockpit {
  readonly obj = new THREE.Group(); readonly eye: THREE.Vector3;
  private wheel = new THREE.Group(); private needle: THREE.Mesh; private glass = new THREE.MeshBasicMaterial({ color: 0x5f6c78, side: THREE.DoubleSide }); private inside = new THREE.Group(); private right = new THREE.Group(); private left = new THREE.Group();
  private hands: { hand: THREE.Object3D; arm: THREE.Mesh; elbow: THREE.Vector3 }[] = []; private lit: [THREE.MeshBasicMaterial, THREE.Color][] = []; private places: { inside: V3; right: V3; left: V3 }; private tall = false;
  private stems = [0, 1].map(() => new THREE.Mesh(join([[new THREE.CylinderGeometry(0.007, 0.007, 1, 8), 0x222327]], 0), matt())); private roof: V3 = [0, 0, 0]; private sill: V3 = [0, 0, 0];

  constructor(S: Spec, paint: number) {
    const w = S.W / 2, b = S.clear + (S.H - S.clear) * (S.boxy ? 0.56 : 0.53), H = S.H, cx = (S.boot - S.bonnet) * S.L / 2 + (S.boxy ? 0.05 : 0), x0 = cx - S.L * S.cabin / 2, x1 = cx + S.L * S.cabin / 2;   // (as carBody.ts has them)
    const rf = x1 - (H - b) * (S.boxy ? 0.62 : 1), ex = Math.min(rf - 0.3, x1 - 1.02), ey = H - 0.27, ez = S.W * 0.23; this.eye = new THREE.Vector3(ex, ey, ez); this.obj.name = 'cockpit';
    const P: Part[] = [], both = (f: (s: number) => Part[]) => { P.push(...f(1), ...f(-1)); };
    // the bonnet, domed a little, with a crease on each side
    { const nose = S.L / 2 - 0.12, n = 10, m = 12, g = new THREE.PlaneGeometry(1, 1, n, m), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) * 2, x = x1 + 0.03 + (nose - x1 - 0.03) * u, drop = (S.boxy ? 0.1 : 0.17) * u * u + (u > 0.9 ? (u - 0.9) * 0.9 : 0); p.setXYZ(i, x, b - 0.03 - drop + 0.03 * (1 - v * v) + (Math.abs(Math.abs(v) - 0.66) < 0.1 ? 0.012 : 0), v * w * (0.93 - 0.06 * u * u)); } g.computeVertexNormals(); P.push([g, 'paint']); }
    // the dashboard: its top, the lip towards you, the face below it, a hood over the dial, vents, the radio
    const near = ex + 0.63, top = b + 0.015, Z = w * 0.94;
    P.push([quad([x1 + 0.04, top - 0.01, -Z], [near, top + 0.02, -Z], [near, top + 0.02, Z], [x1 + 0.04, top - 0.01, Z]), DASH], [bar([near, top, -Z], [near, top, Z], 0.026), DASH], [box([0.1, 0.42, Z * 2], [near + 0.05, top - 0.23, 0]), DARK], [box([0.02, 0.1, Z * 0.8], [near - 0.004, top - 0.13, -ez - 0.02]), LINING]);
    for (const z of [-Z + 0.12, -0.1, 0.1, Z - 0.1]) { P.push([box([0.016, 0.07, 0.13], [near - 0.008, top - 0.07, z]), TRIM]); for (const k of [-1, 0, 1]) P.push([box([0.018, 0.009, 0.115], [near - 0.012, top - 0.07 + k * 0.018, z]), 0x0d0e10]); }
    P.push([box([0.016, 0.1, 0.2], [near - 0.008, top - 0.2, 0]), 0x0d0e10], [box([0.018, 0.04, 0.12], [near - 0.012, top - 0.19, 0]), 0x3c5a55]); for (const z of [-0.082, 0.082]) P.push([rod([near, top - 0.19, z], [near - 0.035, top - 0.19, z], 0.013), TRIM]);
    const dy = ey - 0.358, dx = near - 0.09; { const arc: V3[] = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; arc.push([dx + 0.01, dy - 0.02 + Math.sin(a) * 0.1, ez + Math.cos(a) * 0.105]); } P.push([pipe(arc, 0.017, 8, 24), DASH], [box([0.03, 0.15, 0.195], [dx + 0.055, dy - 0.02, ez]), DARK]); }
    // pillars, the edge of the roof over the windscreen, the lining above you
    both(s => { const f: V3 = [x1, b, s * w * 0.93], h: V3 = [rf, H - 0.07, s * w * 0.79], r: V3 = [x0 + 0.25, H - 0.08, s * w * 0.79]; return [[bar(f, h, 0.034), LINING], [bar(h, r, 0.03), LINING], [bar([ex - 0.3, b, s * w * 0.95], [ex - 0.32, H - 0.07, s * w * 0.8], 0.045), LINING], [bar([x0 + 0.05, b, s * w * 0.9], r, 0.05), LINING],
      // the doors: the sill where an elbow rests, the panel, an armrest, the wiper and the window's own edge
      [bar([x1, b - 0.015, s * w * 0.95], [x0, b - 0.015, s * w * 0.95], 0.028), DASH], [quad([x1, b, s * w * 0.95], [x0, b, s * w * 0.95], [x0, S.clear + 0.1, s * w * 0.93], [x1, S.clear + 0.1, s * w * 0.93]), SEAT], [box([0.5, 0.05, 0.07], [ex + 0.2, b - 0.2, s * w * 0.9]), DARK]] as Part[]; });
    P.push([bar([rf, H - 0.055, -w * 0.8], [rf, H - 0.055, w * 0.8], 0.034), LINING], [quad([rf, H - 0.045, -w * 0.8], [x0 + 0.2, H - 0.045, -w * 0.8], [x0 + 0.2, H - 0.045, w * 0.8], [rf, H - 0.045, w * 0.8]), LINING], [bar([x0 + 0.03, b, -w * 0.9], [x0 + 0.03, b, w * 0.9], 0.05), DASH], [quad([x0, b, -w * 0.9], [x0, b, w * 0.9], [x0, S.clear + 0.1, w * 0.9], [x0, S.clear + 0.1, -w * 0.9]), SEAT], [quad([x1, S.clear + 0.08, -w], [x0, S.clear + 0.08, -w], [x0, S.clear + 0.08, w], [x1, S.clear + 0.08, w]), DARK]);
    // the seat beside you and the bench behind
    const sb = S.clear + 0.4; P.push([box([0.5, 0.14, 0.48], [ex + 0.12, sb, -ez]), SEAT], [box([0.13, 0.56, 0.46], [ex - 0.17, sb + 0.32, -ez], 0.16), SEAT], [box([0.09, 0.15, 0.24], [ex - 0.24, sb + 0.69, -ez], 0.16), SEAT], [box([0.13, 0.55, S.W * 0.8], [Math.max(x0 + 0.3, ex - 1.05), sb + 0.32, 0], 0.16), SEAT]);
    for (const s of [1, -1]) P.push([rod([ex + 0.12, ey - 0.545, ez + s * 0.267], [ex - 0.12, ey - 0.4, ez + s * 0.24], 0.05, 0.058, 14), SLEEVE]);   // your sleeves
    // wipers, lying on the glass
    for (const z of [ez + 0.1, -ez + 0.2]) P.push([bar([x1 + 0.0, b + 0.03, z], [x1 - 0.045, b + 0.075, z - 0.52], 0.006), 0x0d0e10]);
    const mesh = (p: Part[]) => { const m = new THREE.Mesh(join(p, paint), matt()); m.frustumCulled = false; return m; };
    this.obj.add(mesh(P));

    // the dial, and its needle
    const dm = new THREE.MeshBasicMaterial({ map: face() }), dial = new THREE.Group(), nm = new THREE.MeshBasicMaterial({ color: 0xff4a24 }), nd = this.needle = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.0045, 0.002).translate(0.022, 0, 0.004), nm);
    dial.add(new THREE.Mesh(new THREE.CircleGeometry(0.066, 40), dm), nd, new THREE.Mesh(new THREE.CircleGeometry(0.008, 16).translate(0, 0, 0.006), nm)); dial.position.set(dx, dy, ez); dial.rotation.set(0, -Math.PI / 2, 0); dial.rotateX(-0.42); this.obj.add(dial); for (const q of [dm, nm]) this.lit.push([q, q.color.clone()]);
    // the wheel, facing you; and your hands on it
    const W = this.wheel, hub = new THREE.Group(); hub.position.set(ex + 0.44, ey - 0.405, ez); hub.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.sin(TILT), Math.cos(TILT), 0), new THREE.Vector3(-Math.cos(TILT), Math.sin(TILT), 0))); hub.add(W); this.obj.add(hub);
    W.add(mesh([[new THREE.TorusGeometry(RIM, 0.0155, 12, 56), GRIP, 0.6], [ball([0.055, 0.036, 0.022], [0, -0.016, -0.012]), DASH], [pipe([[-RIM, 0.0, 0], [-0.09, -0.006, -0.018], [0, -0.01, -0.022], [0.09, -0.006, -0.018], [RIM, 0.0, 0]], 0.0125, 8, 20), DASH], [pipe([[0, -0.02, -0.02], [0, -0.1, -0.014], [0, -RIM, 0]], 0.0125, 8, 10), DASH], [rod([0, 0, -0.02], [0, 0, -0.26], 0.026, 0.032), DARK]]));
    for (const s of [1, -1]) {
      const a = Math.PI * 0.16, hand = new THREE.Group(), q: Part[] = [[ball([0.021, 0.043, 0.03], [s * 0.021, 0, 0.012], 14, 10), SKIN]];   // round the rim: the palm outside, four fingers over the top of it, the thumb along it
      for (let i = 0; i < 4; i++) { const y = 0.03 - i * 0.0205; q.push([pipe([[s * 0.03, y, 0.02], [s * 0.012, y, 0.034], [-s * 0.014, y, 0.026], [-s * 0.021, y, 0.004], [-s * 0.012, y, -0.014]], 0.0098, 8, 14), SKIN]); } q.push([pipe([[s * 0.026, 0.02, 0.018], [s * 0.012, 0.045, 0.024], [s * 0.004, 0.058, 0.019]], 0.0105, 8, 10), SKIN], [ball([0.0104, 0.0104, 0.0104], [s * 0.004, 0.058, 0.019]), SKIN]);
      hand.add(mesh(q)); hand.position.set(s * Math.cos(a) * RIM, Math.sin(a) * RIM, 0); hand.rotation.z = s * a; W.add(hand);
      const arm = mesh([[new THREE.CylinderGeometry(0.0265, 0.042, 1, 14).translate(0, -0.5, 0), SKIN]]); this.obj.add(arm); this.hands.push({ hand, arm, elbow: new THREE.Vector3(ex + 0.1, ey - 0.56, ez + s * 0.27) });
    }
    // the mirrors: one over the dashboard, one on each door
    const put = (g: THREE.Group, iw: number, ih: number, r: number, lay: (q: THREE.BufferGeometry) => void) => { const gl = pane(iw, ih, r); lay(gl); const back = pane(iw + 0.022, ih + 0.02, r + 0.008).translate(0.004, 0, 0); g.add(new THREE.Mesh(gl, this.glass), mesh([[back, 0x111214], [ball([0.03, ih * 0.52, iw * 0.5], [0.036, 0, 0]), DARK]])); g.traverse(o => { o.frustumCulled = false; }); this.obj.add(g); };
    put(this.inside, 0.25, 0.068, 0.02, g => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / 0.25, 0.28 + (p.getY(i) / 0.068 + 0.5) * 0.55); }); put(this.right, 0.17, 0.115, 0.03, g => Mirrors.lay(g, false)); put(this.left, 0.17, 0.115, 0.03, g => Mirrors.lay(g, true));
    this.places = { inside: [ex + 0.56, ey + 0.125, ez - 0.36], right: [x1 - 0.1, b + 0.09, w + 0.1], left: [x1 + 0.1, b + 0.09, -w - 0.09] };
    for (const m of this.stems) this.obj.add(m); this.roof = [rf - 0.01, H - 0.06, 0]; this.sill = [x1 - 0.02, b, w * 0.93];
    this.stand(false); this.turn(0); this.speed(0); this.obj.traverse(o => { o.userData.hasInk = true; o.receiveShadow = o.castShadow = false; o.renderOrder = -5; });   // (drawn before the street: what the dashboard hides is then never coloured in) this.obj.visible = false;
  }
  /** On an upright phone the car's own mirrors would be off the screen: two blocks at its edges instead (blocks). */
  stand(tall: boolean) {
    if (tall === this.tall && this.right.userData.set) return; this.tall = tall; this.right.userData.set = true; this.inside.visible = !tall; for (const m of this.stems) m.visible = !tall;
    if (tall) return; const p = this.places; for (const [g, at, r] of [[this.inside, p.inside, 0.3], [this.right, p.right, -0.3], [this.left, p.left, 0.5]] as [THREE.Group, V3, number][]) { g.position.set(...at); g.rotation.set(0, r, 0); g.scale.setScalar(1); }
    const hold = (m: THREE.Mesh, a: V3, q: V3) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...q).sub(A); m.frustumCulled = false; m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); m.scale.y = d.length(); };   // (what each hangs from: the roof's edge, the door)
    hold(this.stems[0], [p.inside[0] + 0.02, p.inside[1] + 0.046, p.inside[2]], [this.roof[0], this.roof[1], p.inside[2]]); hold(this.stems[1], [p.right[0] + 0.03, p.right[1], p.right[2]], this.sill);
  }
  /** The two mirrors of an upright phone, alike, at the screen's left and right edges and just over the dashboard. They keep to the screen, whichever way you turn. */
  blocks(c: THREE.PerspectiveCamera, up = 0) {
    if (!this.tall) return; c.updateMatrixWorld(true); this.obj.updateWorldMatrix(true, false); const D = 0.5, half = D * Math.tan(c.fov * Math.PI / 360), wide = half * c.aspect, k = wide * 0.62 / 0.192, inv = this.obj.matrixWorld.clone().invert().multiply(c.matrixWorld);
    const y = -half * (0.27 - up) + 0.0675 * k, turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);   // (the dashboard's far edge is a little over a quarter of the way down from the middle)
    for (const [g, s] of [[this.right, 1], [this.left, -1]] as [THREE.Group, number][]) { new THREE.Matrix4().makeTranslation(s * (wide - 0.1 * k), y, -D).multiply(turn).premultiply(inv).decompose(g.position, g.quaternion, g.scale); g.scale.setScalar(k); }
  }
  /** The wheel: `a` radians, + to the right. */
  turn(a: number) {
    this.wheel.rotation.z = -a; this.wheel.parent!.updateMatrix(); this.wheel.updateMatrix(); const M = new THREE.Matrix4().multiplyMatrices(this.wheel.parent!.matrix, this.wheel.matrix), up = new THREE.Vector3(0, 1, 0);
    for (const h of this.hands) { const p = h.hand.position.clone().multiplyScalar(1.13).applyMatrix4(M), d = p.clone().sub(h.elbow); h.arm.position.copy(p); h.arm.quaternion.setFromUnitVectors(up, d.clone().normalize()); h.arm.scale.set(1, d.length(), 1); }
  }
  speed(kmh: number) { this.needle.rotation.z = turnOf(kmh); }
  mirror(t: THREE.Texture) { if (this.glass.map !== t) { this.glass.map = t; this.glass.color.setScalar(0.92); this.glass.needsUpdate = true; } }
  night(dark: number) { for (const [m, c] of this.lit) m.color.copy(c).multiplyScalar(1 - 0.3 * dark); }
}

/** Sitting in the car: the camera at the driver's eyes, or behind the car. */
export class Seat {
  on = false; first = true; private look = 0; private chaseH = 0; private bar = 0; private yaw = 0; private was = 0; private nod = 0; private pit: Cockpit | null = null; private car: THREE.Group | null = null; private made = new Map<THREE.Group, Cockpit>();
  /** The way the wheel is turned, eased: a key is all or nothing, a finger's slide is followed at once. */
  steer(dt: number, want: number, touch: boolean): number { const r = touch ? 10 : want * this.bar >= 0 && Math.abs(want) > Math.abs(this.bar) ? 3.4 : 6; this.bar += Math.max(-r * dt, Math.min(r * dt, want - this.bar)); return this.bar; }
  enter(car: THREE.Group, S: Spec, paint: number, h: number) { this.on = true; this.first = true; this.look = this.bar = this.yaw = this.was = this.nod = 0; this.chaseH = h; this.car = car; let p = this.made.get(car); if (!p) { p = new Cockpit(S, paint); car.add(p.obj); this.made.set(car, p); } this.pit = p; this.show(); }
  leave() { this.on = false; this.show(); this.car = this.pit = null; }
  /** From the seat the car's own body is not drawn (you would look at the inside of its panels), only its lamps' light. */
  private show() { if (!this.car || !this.pit) return; const inn = this.on && this.first; for (const o of this.car.children) if (o === this.pit.obj) o.visible = inn; else if (o.name !== 'headlights') o.visible = !inn; else o.traverse(q => { const m = (q as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m?.blending === THREE.AdditiveBlending) m.opacity = inn ? 0.22 : this.on ? 0.5 : 1; }); }   // (the pool of light is made to be seen from high up: this near it was a white sheet)
  swap() { this.first = !this.first; this.show(); }
  get eyeAt() { return this.car!.localToWorld(this.pit!.eye.clone()); }
  mirror(t: THREE.Texture) { this.pit?.mirror(t); }
  camera(c: THREE.PerspectiveCamera, dt: number, turn: number, x: number, z: number, h: number, v: number, free: (x: number, z: number) => boolean, dark: number) {
    const car = this.car!, pit = this.pit!, tall = c.aspect < 0.8, sp = Math.abs(v); this.look = Math.max(-2.4, Math.min(2.4, this.look + turn)); if (Math.abs(turn) < 1e-4) this.look *= Math.pow(0.12, dt);
    const acc = dt > 0 ? Math.max(-9, Math.min(5, (v - this.was) / dt)) : 0; this.was = v; this.nod += (acc * 0.0045 - this.nod) * Math.min(1, dt * 6); this.yaw += (this.bar - this.yaw) * Math.min(1, dt * 5);
    pit.stand(tall); pit.turn(this.bar * 1.15); pit.speed(sp * 3.6); pit.night(dark); car.updateMatrixWorld(true); c.up.set(0, 1, 0);
    if (this.first) {
      const e = this.eyeAt, a = h + this.look + this.yaw * 0.07 * Math.min(1, sp / 4), p = (tall ? -0.1 : -0.17) + this.nod; c.position.copy(e); c.lookAt(e.x + Math.cos(a) * 10, e.y + Math.tan(p) * 10, e.z + Math.sin(a) * 10); c.rotateZ(this.yaw * 0.012 * Math.min(1, sp / 6)); c.near = 0.08; c.fov = (tall ? 78 : 68) + Math.min(1, sp / 19) ** 2 * 5;
    } else {
      this.chaseH += Math.atan2(Math.sin(h - this.chaseH), Math.cos(h - this.chaseH)) * Math.min(1, dt * 3.2); const a = this.chaseH + this.look, ch = Math.cos(a), sh = Math.sin(a); let D = tall ? 8.4 : 6.6; for (let q = 2.4; q < D; q += 0.5) if (!free(x - ch * q, z - sh * q)) { D = Math.max(2.6, q - 0.4); break; }
      const y = car.position.y; c.position.set(x - ch * D, y + 2.7, z - sh * D); c.lookAt(x + ch * 2.6, y + 1.2, z + sh * 2.6); c.near = 0.25; c.fov = (tall ? 64 : 50) + Math.min(1, sp / 19) ** 2 * 6;
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld(true); if (this.first) pit.blocks(c);
  }
}
