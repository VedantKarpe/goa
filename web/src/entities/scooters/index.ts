// Four scooters the town knows, each drawn in code and made only when asked for.
import { buildDial, type Dial } from './dials';
import * as THREE from 'three';
import { detail, foldedIn, gloss, join, matt, mirrorAt, soft, type Mirror, type Part, type V3 } from './kit';
import { activa } from './activa';
import { chetak } from './chetak';
import { dio } from './dio';
import { fascino } from './fascino';
import { SHADES } from './shade-data';
import { thinned } from './thinned';

export interface Design {
  name: string; size: V3; wheels: [[number, number], [number, number]]; paints: Record<string, number>; body: Part[]; front: Part[]; rear: Part[]; fore: Part[];
  /** The steering stem, by two points on it (x, y). */ steer: { at: [number, number]; down: [number, number] };
  dial: Dial; mirror: Mirror;
  eye: V3; seat: V3; pillion: V3; grip: V3; foot: V3; /** How far it leans on its side stand. */ lean: number;
}
/** Each is drawn the first time it is asked for, then kept. */
export const KINDS = { activa, dio, fascino, chetak }; export type Kind = keyof typeof KINDS;
const made: Partial<Record<Kind, Design>> = {};
export const DESIGNS = Object.defineProperties({}, Object.fromEntries((Object.keys(KINDS) as Kind[]).map(k => [k, { enumerable: true, get: () => made[k] ??= KINDS[k]() }]))) as Record<Kind, Design>;
/** The same scooter cut less finely, to ride on a weak phone (0.55: about 20,000 triangles, well under half). */
export const lighter = (kind: Kind, fine = 0.55): Design => detail(fine, () => KINDS[kind]());
/** A plain shape (about 340 triangles) to throw the shadow of a whole scooter. */
export const shade = (kind: Kind): THREE.BufferGeometry => thinned(SHADES[kind], false);
let unseen: THREE.Material | null = null;

export class ScooterModel {
  readonly obj = new THREE.Group(); readonly front = new THREE.Group(); readonly rearWheel: THREE.Mesh; readonly foreWheel: THREE.Mesh; private dial: (kmh: number) => void;
  readonly material: THREE.Material; readonly glass: THREE.Mesh[] = []; dialObj!: THREE.Group; private stem = new THREE.Group(); private axis: THREE.Vector3;
  /** Give `env` for the shiny look on its own; without it, the game's plain material. */
  constructor(readonly d: Design, paint: number, o: { env?: THREE.Texture | null; material?: THREE.Material } = {}) {
    const mat = this.material = o.material ?? (o.env ? gloss(o.env) : matt()), mesh = (p: Part[]) => { const m = new THREE.Mesh(join(p, paint), mat); m.receiveShadow = true; return m; };
    const [rx, ry] = d.wheels[0], [fx, fy] = d.wheels[1], a = new THREE.Vector3(...d.steer.at, 0), b = new THREE.Vector3(...d.steer.down, 0); this.axis = a.clone().sub(b).normalize(); this.obj.name = 'scooter';
    this.rearWheel = mesh(d.rear); this.rearWheel.userData.axle = ry; this.rearWheel.position.set(rx, ry, 0); this.foreWheel = mesh(d.fore); this.foreWheel.userData.axle = fy; this.foreWheel.position.set(fx, fy, 0).sub(a);
    const f = mesh(d.front); f.position.copy(a).negate(); this.stem.position.copy(a); this.stem.add(this.front); this.front.add(this.foreWheel); this.obj.add(mesh(d.body), this.rearWheel, this.stem);
    const sh = new THREE.Mesh(shade(d.name as Kind), unseen ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); sh.castShadow = true; sh.name = 'shade'; this.obj.add(sh);   // one plain shape throws the shadow for all of it
    const g = new THREE.Group(); g.position.set(...d.dial.at).sub(a); g.rotation.set(0, -Math.PI / 2, 0); g.rotateX(-Math.PI / 2 + d.dial.tilt); this.front.add(g);
    const dl = buildDial(d.dial); g.add(dl.obj); this.dialObj = dl.obj; this.dial = dl.speed; this.speed(0);
    this.glass.push(...this.glasses(this.wide)); this.wide.add(f); this.front.add(this.wide);
  }
  private wide = new THREE.Group(); private tall: THREE.Group | null = null;
  private glasses(at: THREE.Group): THREE.Mesh[] {
    const d = this.d, out: THREE.Mesh[] = [], off = new THREE.Matrix4().makeTranslation(-d.steer.at[0], -d.steer.at[1], 0), lo = [0, 1].map(i => Math.min(...d.mirror.shape.map(p => p[i]))), hi = [0, 1].map(i => Math.max(...d.mirror.shape.map(p => p[i])));
    for (const s of [1, -1] as const) { const g = new THREE.ShapeGeometry(new THREE.Shape(soft(d.mirror.shape, 2).map(p => new THREE.Vector2(p[0] * 0.93 * -s, p[1] * 0.93)))), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * -s - lo[0]) / (hi[0] - lo[0]), (uv.getY(i) - lo[1]) / (hi[1] - lo[1]));
      const m = new THREE.Mesh(g.rotateY(-Math.PI / 2).translate(-0.0078, 0, 0), new THREE.MeshBasicMaterial({ map: behind(), side: THREE.DoubleSide })); m.applyMatrix4(mirrorAt(d.mirror, s).premultiply(off)); at.add(m); out.push(m); }
    return out;
  }
  /** The bars with the mirrors folded in, for a phone held upright; made when first asked for: gives the new glasses to dress. */
  upright(on: boolean, weak: boolean, paint: number): THREE.Mesh[] | null {
    let fresh: THREE.Mesh[] | null = null;
    if (on && !this.tall) { const g = this.tall = new THREE.Group(), k = this.d.name as Kind; fresh = foldedIn(() => { const d = weak ? lighter(k) : KINDS[k](), f = new THREE.Mesh(join(d.front, paint), this.material); f.position.set(-d.steer.at[0], -d.steer.at[1], 0); f.userData.hasInk = true; g.add(f); return this.glasses(g); }); this.front.add(g); }
    this.wide.visible = !on; if (this.tall) this.tall.visible = on; return fresh;
  }
  /** Turns the bars (radians, + to the left) about the real, raked stem. */
  turn(a: number) { this.front.quaternion.setFromAxisAngle(this.axis, a); }
  roll(a: number) { this.rearWheel.rotation.z = this.foreWheel.rotation.z = -a; }
/** What the speedometer reads. */
  speed(kmh: number) { this.dial(kmh); }
  get triangles() { let n = 0; this.obj.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g) n += (g.index ? g.index.count : g.attributes.position.count) / 3; }); return n; }
}
/** What a mirror shows until the game gives it a picture of the street: sky, trees, road. */
let back: THREE.Texture | null = null;
function behind(): THREE.Texture { if (back) return back; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 64); for (const [k, h] of [[0, '#a9c4da'], [0.46, '#dfe6e8'], [0.5, '#5e7350'], [0.6, '#4f6146'], [0.62, '#8b867f'], [1, '#6f6b66']] as [number, string][]) g.addColorStop(k, h); c.fillStyle = g; c.fillRect(0, 0, 64, 64); back = new THREE.CanvasTexture(cv); back.colorSpace = THREE.SRGBColorSpace; return back; }
