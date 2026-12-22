// The little plane: take off from wherever you stand, fly over Goa much faster than any road, and set down wherever you
// like. It steers like the car (push the way you want to go), climbs over the hills on its own, and goes twice as fast
// with Shift. Landing finds the nearest open ground under it.
import * as THREE from 'three';

type Phase = 'up' | 'cruise' | 'down';

function plane(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf6f3ec }), teal = new THREE.MeshLambertMaterial({ color: 0x1f9e95 });
  const yellow = new THREE.MeshLambertMaterial({ color: 0xf2c230 }), glass = new THREE.MeshLambertMaterial({ color: 0x29445a }), dark = new THREE.MeshLambertMaterial({ color: 0x2b2b2b });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o); return o; };
  // along +x (nose forward), wings across z, the high wing of a little Cessna-like plane, a teal and yellow stripe
  add(new THREE.CylinderGeometry(0.75, 0.35, 8.5, 10).rotateZ(Math.PI / 2).translate(-0.6, 0, 0), white);   // fuselage, tapering to the tail
  add(new THREE.CylinderGeometry(0.78, 0.78, 1.6, 10).rotateZ(Math.PI / 2).translate(2.4, 0, 0), teal);
  add(new THREE.CylinderGeometry(0.8, 0.8, 0.35, 10).rotateZ(Math.PI / 2).translate(1.4, 0, 0), yellow);
  add(new THREE.SphereGeometry(0.78, 10, 8).scale(0.8, 1, 1).translate(3.3, 0, 0), white);                  // the nose
  add(new THREE.BoxGeometry(1.5, 0.6, 1.3).translate(1.8, 0.65, 0), glass);                                   // the cabin windows
  add(new THREE.BoxGeometry(1.6, 0.12, 11).translate(1.4, 1.0, 0), white);                                    // the wing
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.62, 0.13, 1.2).translate(1.4, 1.0, s * 4.9), teal);    // wing tips
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5).rotateX(s * 0.75).translate(1.4, 0.2, s * 0.8), dark);   // struts
  add(new THREE.BoxGeometry(1.1, 0.08, 3.6).translate(-4.4, 0.2, 0), white);                                  // tailplane
  add(new THREE.BoxGeometry(1.2, 1.6, 0.1).translate(-4.5, 0.9, 0), teal);                                    // fin
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10).rotateX(Math.PI / 2).translate(1.6, -1.05, s * 1.1), dark);   // wheels
  add(new THREE.CylinderGeometry(0.22, 0.22, 0.15, 10).rotateX(Math.PI / 2).translate(3.0, -1.05, 0), dark);
  const prop = add(new THREE.BoxGeometry(0.08, 2.4, 0.22).translate(0, 0, 0), dark); prop.position.set(3.95, 0, 0); prop.name = 'prop';
  // its lights, lit at dusk and at night: red on the left wing tip, green on the right, a white strobe on the tail and a
  // landing light in the nose with its beam (glows, not lamps: nothing else in the scene has to be redrawn for them)
  const lights = new THREE.Group(); lights.name = 'lights'; lights.visible = false; g.add(lights);
  const glow = (hex: number, x: number, y: number, z: number, size: number, name = '') => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: hex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.position.set(x, y, z); sp.scale.setScalar(size); sp.name = name; lights.add(sp); return sp; };
  glow(0xff2a2a, 1.4, 1.0, -5.6, 2.4); glow(0x2aff5a, 1.4, 1.0, 5.6, 2.4); glow(0xffffff, -5.0, 1.8, 0, 3, 'strobe'); glow(0xfff4d8, 3.9, -0.2, 0, 2.2);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(7, 40, 20, 1, true).translate(0, -20, 0).rotateZ(Math.PI / 2 - 0.32).translate(4, -0.4, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.name = 'beam'; lights.add(beam);
  g.scale.setScalar(1.6);   // a little larger than life, to read from the chase view
  return g;
}

/** A soft round glow (white in the middle, nothing at the edge), for the lights and the pool of light on the ground. */
const GLOW = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!;
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
})();

export class Plane {
  obj = plane();
  flying = false;
  phase: Phase = 'up';
  /** The player's climb (+1) or dive (-1) this frame; the height kept over the ground. */
  climb = 0; above = 120;
  x = 0; z = 0; y = 0; h = 0; speed = 0; private bank = 0; private ground = 0;
  /** Set down: the spot found under the plane, passed on to the game. */
  onLanded: (x: number, z: number) => void = () => {};

  /** The landing light's pool on the ground ahead (add it to the scene: it lies on the ground, not with the plane). */
  pool = new THREE.Mesh(new THREE.CircleGeometry(26, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: GLOW, color: 0xffe9b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));

  constructor() { this.obj.visible = false; this.pool.visible = false; this.pool.renderOrder = 5; }

  /** Each frame: the lights on as it gets dark (0 day .. 1 night), the strobe blinking, the pool of light on the ground
   *  ahead (fading as the plane climbs). */
  lights(dark: number, t: number) {
    const on = this.flying && dark > 0.15, l = this.obj.getObjectByName('lights')!;
    l.visible = on; this.pool.visible = on && this.above < 260;
    if (!on) return;
    const k = Math.min(1, (dark - 0.15) / 0.4);
    (l.getObjectByName('strobe') as THREE.Sprite).visible = (t % 1.2) < 0.09 || ((t - 0.2) % 1.2 + 1.2) % 1.2 < 0.07;   // a double flash
    ((l.getObjectByName('beam') as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.06 * k;
    const ahead = Math.min(60, 12 + this.above * 0.35);
    this.pool.position.set(this.x + Math.cos(this.h) * ahead, this.ground + 0.6, this.z + Math.sin(this.h) * ahead);
    const s = 1 + this.above / 90; this.pool.scale.set(s, 1, s);
    (this.pool.material as THREE.MeshBasicMaterial).opacity = 0.55 * k * Math.max(0, 1 - this.above / 260);
  }

  takeOff(x: number, z: number, y: number, h: number) {
    this.flying = true; this.phase = 'up'; this.above = 120; this.x = x; this.z = z; this.y = y; this.h = h; this.speed = 0; this.bank = 0; this.ground = y;
    this.obj.visible = true;
  }

  land() { if (this.flying && this.phase !== 'down') this.phase = 'down'; }

  /**
   * One step. `want` is the heading the player points at (null: fly straight on); `fast` with Shift. `groundAt` gives the
   * ground's height; `inside` says whether a point is on the map; `freeNear` finds open ground to land on near a point.
   */
  update(dt: number, want: number | null, fast: boolean, groundAt: (x: number, z: number) => number, inside: (x: number, z: number) => boolean,
    freeNear: (x: number, z: number) => [number, number] | null): string | null {
    if (!this.flying) return null;
    let msg: string | null = null;
    // faster the higher it is, so the land goes by at a good pace from any height: some 130 m a second over the roofs, 260 from 700 m up, 600 at the top; twice that with Shift
    const cruise = Math.min(600, 105 + this.above * 0.22) * (fast ? 2 : 1), reach = Math.max(1, this.speed / 90);   // (reach: it looks further ahead the faster it goes)
    // the ground under and ahead (the plane climbs before a hill, not into it)
    let ahead = groundAt(this.x, this.z);
    for (const k of [120, 260, 420]) ahead = Math.max(ahead, groundAt(this.x + Math.cos(this.h) * k * reach, this.z + Math.sin(this.h) * k * reach));
    this.ground += (ahead - this.ground) * Math.min(1, dt * 1.5);
    if (this.phase === 'up') {
      this.speed = Math.min(cruise, this.speed + 45 * dt);
      this.y += Math.min(24, 6 + this.speed * 0.3) * dt;
      if (this.y > this.ground + Math.min(110, this.above - 10)) this.phase = 'cruise';
    } else if (this.phase === 'cruise') {
      this.speed += (cruise - this.speed) * Math.min(1, dt * 0.8);
      this.above = Math.max(35, Math.min(3000, this.above + this.climb * (60 + this.above * 0.5) * dt));   // 35 m over the roofs to 3 km up (a whole taluka below); faster the higher it is
      const alt = this.ground + this.above; this.y += (alt - this.y) * Math.min(1, dt * 2.5);
    } else {
      // landing: slow down and come straight down onto open ground under the plane
      this.speed = Math.max(0, this.speed - Math.max(16, this.speed * 0.5) * dt);
      const g0 = groundAt(this.x, this.z); this.y = Math.max(g0, this.y - Math.max(5, (this.y - g0) * 0.45) * dt);
      if (this.y - g0 < 0.5 && this.speed < 8) {
        const spot = freeNear(this.x, this.z);
        if (spot) { this.flying = false; this.obj.visible = false; this.onLanded(spot[0], spot[1]); return 'landed'; }
        this.phase = 'up'; msg = 'No open ground here, men! Going round again: pick a field or a road.';
      }
    }
    // turning towards where the player points, banking into the turn
    let turn = 0;
    if (want !== null && this.phase !== 'down') { const diff = Math.atan2(Math.sin(want - this.h), Math.cos(want - this.h)); turn = Math.max(-0.9, Math.min(0.9, diff * 1.6)); }
    // the edge of the map: swing round back over Goa
    const nx = this.x + Math.cos(this.h) * 400 * reach, nz = this.z + Math.sin(this.h) * 400 * reach;
    if (!inside(nx, nz) && this.phase !== 'down') { turn = 0.9; msg = msg ?? 'That much only we have built, patrao. Turning back over Goa!'; }
    this.h += turn * dt;
    this.bank += (turn * 0.95 - this.bank) * Math.min(1, dt * 3);   // lean into the turn (right turn: right wing down)
    const step = this.phase === 'down' ? this.speed * 0.4 : this.speed;
    if (inside(this.x + Math.cos(this.h) * step * dt, this.z + Math.sin(this.h) * step * dt)) { this.x += Math.cos(this.h) * step * dt; this.z += Math.sin(this.h) * step * dt; }
    const pitch = this.phase === 'up' ? 0.18 : this.phase === 'down' ? -0.08 : this.climb * 0.2;
    this.obj.position.set(this.x, this.y + 1.8, this.z);
    this.obj.rotation.set(0, 0, 0); this.obj.rotateY(-this.h); this.obj.rotateX(this.bank); this.obj.rotateZ(pitch);
    const prop = this.obj.getObjectByName('prop')!; prop.rotation.x += dt * (20 + Math.min(130, this.speed));
    return msg;
  }
}
