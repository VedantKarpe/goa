// What the scooter's mirrors show: the street behind, drawn small a second time as you ride (every other frame or less), so a
// car coming up from behind is seen in them. Both mirrors look into one picture, the left one into its left part.
import * as THREE from 'three';

const GREY = new THREE.Color(0.42, 0.45, 0.48), FAR = 110, SHARE = 0.62;   // metres; how much of the picture each mirror takes in
/** Too small to make out in a mirror, or drawn whole wherever you are (the bridges' kilometres): together a third of its picture. */
const UNSEEN = new Set(['bridges', 'christmas stars', 'signals', 'street lights', 'overview', 'parked scooter', 'bollards']);
export class Mirrors {
  private rt: THREE.WebGLRenderTarget; private cam: THREE.PerspectiveCamera; private n = 0; private t = 0; private ms = 22; private at = new THREE.Vector3(); private sky = new THREE.Color(); private rest: THREE.Object3D[] = []; private looked = -1e9;
  /** `every`: drawn once in so many frames. */
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private every = 2, w = 512) {
    this.rt = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType }); this.cam = new THREE.PerspectiveCamera(32, 2, 0.3, FAR);
  }
  /** Drawn as often as asked, however busy the game is. */ steady = false;
  /** Metres they show. */ set far(m: number) { this.cam.far = m; this.cam.updateProjectionMatrix(); }
  get picture() { return this.rt.texture; }
  /** (x, y, z): the rider's eye; h: which way the scooter goes; `hide`: what must not be in its own mirrors. Returns whether it was drawn. */
  draw(x: number, y: number, z: number, h: number, lean: number, clip: THREE.Plane[], hide: THREE.Object3D[], dark: number, wet: number, slow = 1): boolean {
    const t = performance.now(), dt = t - this.t; this.t = t; if (dt < 200) this.ms += (dt - this.ms) * 0.05; if (this.steady) slow = 1; else if (this.ms > 31) slow *= 2;   // (when the game is short of time they are drawn half as often)
    const c = this.cam, r = this.renderer, due = this.every * slow; if (++this.n < due || (r.shadowMap.needsUpdate && this.n < due * 2)) return false; this.n = 0;   // (never in a frame that draws the shadows too: every other frame came late, and the ride felt uneven)
    if (t - this.looked > 4000) { this.looked = t; this.rest = []; const find = (o: THREE.Object3D, deep: number) => { for (const q of o.children) if (UNSEEN.has(q.name)) this.rest.push(q); else if (deep) find(q, deep - 1); }; find(this.scene, 3); }
    const ch = Math.cos(h), sh = Math.sin(h); c.position.set(x - ch * 1.2, y, z - sh * 1.2); c.up.set(0, 1, 0); c.lookAt(this.at.set(x - ch * 20, y - 1.1, z - sh * 20)); c.rotateZ(lean * 0.5); c.updateMatrixWorld();
    const seen = [...hide, ...this.rest].filter(o => o.visible), rt = r.getRenderTarget(), cp = r.clippingPlanes, ac = r.autoClear, au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate, bg = this.scene.background;
    this.sky.setRGB(0.3, 0.5, 0.74).lerp(GREY, wet * 0.85).multiplyScalar(1 - 0.94 * dark);   // (the sky is drawn apart from the town: here a plain one does)
    for (const o of seen) o.visible = false;
    try { r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.clippingPlanes = clip; r.autoClear = true; this.scene.background = this.sky; r.setRenderTarget(this.rt); r.render(this.scene, c); }
    finally { for (const o of seen) o.visible = true; r.setRenderTarget(rt); this.scene.background = bg; r.clippingPlanes = cp; r.autoClear = ac; r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu; }
    return true;
  }
  /** Lays the picture over a mirror's glass: as in a real one, what is behind on your left is on the left. `left`: the left mirror. */
  static lay(glass: THREE.BufferGeometry, left: boolean) {
    glass.computeBoundingBox(); const b = glass.boundingBox!, p = glass.attributes.position, uv = glass.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const f = (p.getZ(i) - b.min.z) / (b.max.z - b.min.z), g = f * SHARE + (left ? 0 : 1 - SHARE); uv.setXY(i, 1 - g, (p.getY(i) - b.min.y) / (b.max.y - b.min.y)); }
    uv.needsUpdate = true;
  }
}
