// The view: a perspective camera looking down at the child at an adjustable tilt, following them, turning freely and
// smoothly about them, and zooming. A narrow lens keeps the city readable while streets still recede into the distance.
import * as THREE from 'three';

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  yaw = Math.PI / 4; private yawTarget = Math.PI / 4;
  // the default view: low over the street, looking down it to the skyline (press 0 or the ⌂ button to come back to it)
  static readonly SPAN = 60; static readonly TILT = 0.28;
  // the top view: high and angled a little, the town laid out round the child like a mobile game's map
  static readonly TOP_SPAN = 200; static readonly TOP_TILT = 0.62;
  /** In the top view (the ⌂ button and driving's end come back to it, not to the street). */
  top = false;
  span = CameraRig.SPAN; private spanTarget = CameraRig.SPAN;   // metres of the world across the screen at the child
  tilt = CameraRig.TILT; private tiltTarget = CameraRig.TILT;   // radians above the ground
  private target = new THREE.Vector3(); private placed = false;
  private readonly FOV = 32;

  constructor() { this.camera = new THREE.PerspectiveCamera(this.FOV, 1, 1, 6000); }

  turn(radians: number) { this.yawTarget += radians; }
  /** Where the zoom is heading (metres across). */
  get wanted() { return this.spanTarget; }
  /** Head for a view (null: leave it); `now` without easing. */
  aim(span: number, tilt: number | null, yaw: number | null, now = false) {
    this.maxSpan = Math.max(this.maxSpan, span); this.spanTarget = span; if (tilt !== null) this.tiltTarget = tilt; if (yaw !== null) this.yawTarget = yaw;
    if (now) { this.span = this.spanTarget; this.tilt = this.tiltTarget; this.yaw = this.yawTarget; }
  }
  /** Where the camera would stand to look at `at` from the direction `yaw`, at this zoom. */
  eyeAt(at: THREE.Vector3, yaw: number, aspect: number, tilt = this.tilt) { const d = (this.span / 2) / (Math.tan(THREE.MathUtils.degToRad(this.FOV) / 2) * Math.max(0.2, aspect)), c = Math.cos(tilt) * d; return new THREE.Vector3(at.x + Math.cos(yaw) * c, at.y + Math.sin(tilt) * d, at.z + Math.sin(yaw) * c); }
  /** Look at a spot at once. */
  jump(at: THREE.Vector3) { this.target.copy(at); }
  /** Driving: a chase view, close behind and a little above the car. */
  driveView() { this.spanTarget = 55; this.tiltTarget = 0.55; }
  /** Driving: swing round behind a car heading `h` (radians, along +x at 0), unhurried. */
  chase(h: number, dt: number) { const d = Math.atan2(Math.sin(h + Math.PI - this.yawTarget), Math.cos(h + Math.PI - this.yawTarget)); this.yawTarget += d * Math.min(1, dt * 2.2); }
  /** Back to the default zoom and tilt (the direction stays). */
  reset() { this.spanTarget = this.top ? CameraRig.TOP_SPAN : CameraRig.SPAN; this.tiltTarget = this.top ? CameraRig.TOP_TILT : CameraRig.TILT; }
  /** The street view or the top view. */
  setTop(on: boolean) { this.top = on; this.reset(); }
  /** How far out the view may zoom (further while flying). */
  maxSpan = 600;
  zoom(steps: number) { this.spanTarget = Math.max(30, Math.min(this.maxSpan, this.spanTarget * Math.pow(0.87, steps))); }
  /** Flying: a wide chase view from behind and above the plane. */
  flyView() { this.maxSpan = 1500; this.spanTarget = 170; this.tiltTarget = 0.3; }
  /** Flying: the higher the plane, the further back and more from above the view (a taluka from 3 km up). */
  // in the air the camera looks out, not down: the view points only a little below level (6 degrees low down, 11 at 3 km), so the
  // sea, the far land and the sky always show in the top part of the screen, with the plane a little below the middle
  flyHeight(above: number) { const h = Math.max(0, above - 120); this.spanTarget = 170 + h * 1.15; this.flyAim = 0.1 + Math.min(0.09, h / 32000); this.tiltTarget = this.flyAim + 0.16; this.maxSpan = Math.max(1500, this.spanTarget); this.flying = true; }
  /** At the foot of a high fall the view looks up it (0 to 1; world/glen.ts): set each frame by the game. */
  rise = 0; private riseNow = 0;
  private flyAim = 0.1; private flying = false; private aimW = 0;   // (eased in and out at take-off and landing)
  /** Back on the ground after a flight. */
  groundView() { this.maxSpan = 600; this.reset(); }
  /** Tilt the view: positive looks more from above, negative more from the side. */
  /** The flyover's view: high and angled over the town, like a city-builder's camera (true); back to where it was (false). */
  private before: [number, number, number] | null = null;
  aerial(on: boolean) {
    if (on && !this.before) { this.before = [this.spanTarget, this.tiltTarget, this.maxSpan]; this.maxSpan = Math.max(this.maxSpan, 600); this.spanTarget = 260; this.tiltTarget = 0.62; }
    else if (!on && this.before) { [this.spanTarget, this.tiltTarget, this.maxSpan] = this.before; this.before = null; }
  }
  tiltBy(r: number) { this.tiltTarget = Math.max(0.1, Math.min(1.25, this.tiltTarget + r)); }   // (down to 6 degrees: low enough to look out to the horizon, on a phone too)

  /** Follow `at`, easing the turn, tilt and zoom; `aspect` is the canvas width / height. */
  update(dt: number, at: THREE.Vector3, aspect: number) {
    const k = Math.min(1, dt * 10);
    this.yaw += (this.yawTarget - this.yaw) * k;
    this.span += (this.spanTarget - this.span) * k;
    this.tilt += (this.tiltTarget - this.tilt) * k;
    if (this.placed) this.target.lerp(at, Math.min(1, dt * 8)); else { this.placed = true; this.target.copy(at); }   // (the first frame starts at the player, not gliding in from the map's corner)
    const c = this.camera;
    aspect = Math.max(0.2, aspect);   // (a window shrunk to nothing for a moment: the camera went infinitely far away and drawing threw an error)
    c.aspect = aspect;
    // distance so `span` metres fit across the screen at the child
    const d = (this.span / 2) / (Math.tan(THREE.MathUtils.degToRad(this.FOV) / 2) * aspect);
    c.far = Math.max(1000, d * 4.6 + 300);   // beyond the haze nothing is drawn
    c.updateProjectionMatrix();               // the screen's shape: without this the view is stretched to fit
    const ce = Math.cos(this.tilt);
    c.position.set(this.target.x + Math.cos(this.yaw) * ce * d, this.target.y + Math.sin(this.tilt) * d, this.target.z + Math.sin(this.yaw) * ce * d);
    this.aimW += ((this.flying ? 1 : 0) - this.aimW) * Math.min(1, dt * 2); this.flying = false;
    // look at a point over the plane, so the view points flyAim below level instead of straight at it
    const up = this.aimW * d * (Math.sin(this.tilt) - ce * Math.tan(this.flyAim));
    this.riseNow += (this.rise - this.riseNow) * Math.min(1, dt * 2.5);
    c.lookAt(this.target.x, this.target.y + 2 + Math.max(0, up) + this.riseNow * d * 0.15, this.target.z);
  }

  /** A screen direction (x right, y down) as a world direction on the ground. */
  screenToGround(x: number, y: number): { x: number; z: number } {
    // the camera looks along -(cos yaw, sin yaw); its right is that direction crossed with up: (sin yaw, -cos yaw)
    const rx = Math.sin(this.yaw), rz = -Math.cos(this.yaw), dx = Math.cos(this.yaw), dz = Math.sin(this.yaw);
    return { x: rx * x + dx * y, z: rz * x + dz * y };
  }
}
