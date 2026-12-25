// The day: a game minute passes every real second (so a day is 24 minutes). The sky, sun and moon follow it; at dusk
// the street tubelights come on, and the few nearest the child light the ground for real.
import * as THREE from 'three';
import { AAA, aaaLight } from '../world/aaa';
import { NEW_LOOK, REAL, PAINTED, CLEAR, PHONE_RIDE } from '../world/look';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Network } from '../world/network';
import type { Ground } from '../world/data';

const SKY: [number, number][] = [[0, 0x1c2c52], [300, 0x1c2c52], [360, 0xe6b89a], [450, 0xd8dcd8], [1000, 0xdcdcd4], [1080, 0xead2b0], [1130, 0xc88a78], [1180, 0x2e3a66], [1440, 0x1c2c52]];

function lerpCol(t: number): THREE.Color {
  for (let i = 1; i < SKY.length; i++) if (t <= SKY[i][0]) {
    const [a, ca] = SKY[i - 1], [b, cb] = SKY[i];
    return new THREE.Color(ca).lerp(new THREE.Color(cb), (t - a) / (b - a));
  }
  return new THREE.Color(SKY[0][1]);
}

export type LampPlan = { iron: THREE.Matrix4[]; tube: THREE.Matrix4[]; spots: THREE.Vector3[]; spotHead: [THREE.InstancedMesh | null, number][]; spotEdge: number[] };

function drain<T>(it: Generator<void, T>): T { for (;;) { const r = it.next(); if (r.done) return r.value; } }

/** Where the street lights stand (yields every so many streets, for a piece made while you play). */
export function* lampPlaces(net: Network, g: Ground, blocked: (x: number, z: number, iron: boolean) => boolean): Generator<void, LampPlan> {
  const spots: THREE.Vector3[] = [], spotHead: [THREE.InstancedMesh | null, number][] = [], spotEdge: number[] = [];
  // a light every 30 m along each street, on its left side: the old cast-iron globe lamps on the main streets, and on
  // the ordinary streets the grey concrete pole with a curved arm and a white tubelight hanging over the road
  const iron: THREE.Matrix4[] = [], tube: THREE.Matrix4[] = [];
  for (let e = 0; e < net.edges.length; e++) {
    if (e % 150 === 149) yield;
    // Panjim's streets are lit by tubelights; the old cast-iron lamps stand only along the Mandovi promenade
    const E = net.edges[e], mid = net.at(e, E.len / 2), mx = mid.x / 20, mz = mid.z / 20;
    let main = mx > 55 && mx < 135 && mz < 32;
    if (main) { main = false; for (const sd of [-1, 1]) for (let k = 4; k <= 34 && !main; k += 3) if (g.landAt(mid.x + mid.dz * sd * (E.width * 0.75 + k), mid.z - mid.dx * sd * (E.width * 0.75 + k)) < 0.5) main = true; }
    for (let s = 10; s < E.len; s += 30) {
      const p = net.at(e, s), off = E.width / 2 + 1.5, x = p.x + p.dz * off, z = p.z - p.dx * off, y = net.deckY(e, s) ?? g.heightAt(x, z);
      if (blocked(x, z, main)) continue;           // no lamp post inside a building
      const ang = Math.atan2(-p.dx, -p.dz);   // turns the arm (local +X) toward the road
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang), new THREE.Vector3(1, 1, 1));
      if (main) { iron.push(m); spots.push(new THREE.Vector3(x, y + 9, z)); spotHead.push([null, iron.length - 1]); }
      else { tube.push(m); spots.push(new THREE.Vector3(x - p.dz * 2.4, y + 8.4, z + p.dx * 2.4)); spotHead.push([null, -tube.length]); }
      spotEdge.push(e);
    }
  }
  return { iron, tube, spots, spotHead, spotEdge };
}

export class Clock {
  min = 17 * 60;            // start in the late afternoon, so dusk comes soon
  rate = 1;                 // game minutes a real second
  readonly lamps = new THREE.Group();
  private spots: THREE.Vector3[] = [];
  private glow: THREE.InstancedMesh | null = null;   // the new look's painted pools of lamplight
  private heads: THREE.InstancedMesh;
  private tubes: THREE.InstancedMesh;
  private pool: THREE.PointLight[] = [];
  private spotEdge: number[] = [];                   // which street each lamp stands on
  private spotHead: [THREE.InstancedMesh | null, number][] = [];   // its glowing part: which mesh, which instance
  /** During a blackout only the lamps on these streets stay on (null: all on). */
  private allowed: Set<number> | null = null;
  private shown = '';

  /** `lights`: the few real lamp lights near the child (false for another piece of Goa's lamps: main.ts; a light more in
   *  the scene remakes every shader). `plan`: where the lamps stand, worked out beforehand (lampPlaces, a little at a time). */
  constructor(net: Network, g: Ground, blocked: (x: number, z: number, iron: boolean) => boolean = () => false, lights = true, plan?: LampPlan) {
    this.lamps.name = 'street lights';
    const P = plan ?? drain(lampPlaces(net, g, blocked)), { iron, tube } = P;
    this.spots = P.spots; this.spotHead = P.spotHead; this.spotEdge = P.spotEdge;
    const ironGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.45, 0.6, 1.2, 6).translate(0, 0.6, 0),
      new THREE.CylinderGeometry(0.14, 0.22, 7, 5).translate(0, 4.6, 0),
      new THREE.CylinderGeometry(0.3, 0.3, 0.3, 5).translate(0, 8.2, 0),
      new THREE.ConeGeometry(0.75, 0.6, 6).translate(0, 9.8, 0),
    ])!;
    const tubeGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.16, 0.26, 9, 6).translate(0, 4.5, 0),                      // the concrete pole
      new THREE.CylinderGeometry(0.2, 0.2, 0.22, 6).translate(0, 8.8, 0),                    // the clamp that holds the arm
      new THREE.CylinderGeometry(0.06, 0.075, 2.56, 6).rotateZ(-1.308).translate(1.22, 9.13, 0),   // the arm: from the clamp out and up to the lamp (it sloped the other way, touching neither)
      new THREE.BoxGeometry(0.5, 0.18, 1.5).translate(2.5, 9.45, 0),                          // the fixture's cover
    ])!;
    const add = (geo: THREE.BufferGeometry, color: number, list: THREE.Matrix4[]) => { const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; this.lamps.add(im); };
    add(ironGeo, 0x1d1e21, iron); add(tubeGeo, 0x9a9a96, tube);
    // the lit parts: globes on the iron lamps, long white tubes under the fixtures
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.62, 8, 5).translate(0, 9.0, 0), new THREE.MeshBasicMaterial({ color: 0xd8d6d0 }), iron.length);
    iron.forEach((m, i) => this.heads.setMatrixAt(i, m));
    this.tubes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6).rotateX(Math.PI / 2).translate(2.5, 9.3, 0), new THREE.MeshBasicMaterial({ color: 0xd8d8d8 }), tube.length);
    tube.forEach((m, i) => this.tubes.setMatrixAt(i, m));
    this.lamps.add(this.heads, this.tubes);
    for (const h of this.spotHead) { if (h[1] < 0) { h[0] = this.tubes; h[1] = -h[1] - 1; } else h[0] = this.heads; }
    (this.heads.material as THREE.MeshBasicMaterial).color.set(0xffffff); (this.tubes.material as THREE.MeshBasicMaterial).color.set(0xffffff);
    // the new look: fewer, warmer lamp lights (each one costs every pixel on screen)
    // the new look: a soft pool of warm light on the ground under every lamp (painted, one draw for all of them), so
    // the streets read as lit at night without a real light per lamp
    if (NEW_LOOK) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c2 = cv.getContext('2d')!;
      const gr = c2.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c2.fillStyle = gr; c2.fillRect(0, 0, 128, 128);
      const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
      this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), mat, this.spots.length);
      const M = new THREE.Matrix4();
      this.spots.forEach((p, k) => {
        const y = g.groundAt(p.x, p.z), road = p.y - (this.spotHead[k][0] === this.heads ? 9 : 8.4), deck = road - y > 1.5;   // (on a bridge its light falls on the deck, not on the river below, and no wider than the deck)
        M.makeScale(deck ? 0.6 : 1, 1, deck ? 0.6 : 1).setPosition(p.x, (deck ? road : y) + 0.25, p.z); this.glow!.setMatrixAt(k, M); this.glow!.setColorAt(k, new THREE.Color(0)); });
      this.glow.frustumCulled = false; this.glow.renderOrder = 2; this.glow.visible = false; this.lamps.add(this.glow);
      for (const m of [this.heads.material, this.tubes.material] as THREE.MeshBasicMaterial[]) m.toneMapped = false;   // the lamps themselves stay bright and glow
    }
    if (lights) for (let i = 0; i < (NEW_LOOK ? 4 : 12); i++) { const l = new THREE.PointLight(NEW_LOOK ? 0xffe2b0 : 0xf0f4ff, 0, 34, 1.3); this.pool.push(l); this.lamps.add(l); }
  }

  get night(): boolean { return this.min < 6 * 60 || this.min > 18 * 60 + 40; }
  /** 0 at noon, 1 deep in the night, easing through dusk and dawn. */
  get dark(): number { const t = this.min; return t < 300 ? 1 : t < 420 ? 1 - (t - 300) / 120 : t < 1050 ? 0 : t < 1170 ? (t - 1050) / 120 : 1; }
  get label(): string { const h = Math.floor(this.min / 60), m = Math.floor(this.min % 60); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }

  /** Rain (0 to 1): the sun goes behind the clouds and the light goes flat. */
  wet = 0;
  /** The night's light from the moon (world/moon.ts: about 0.12 at new moon, 0.7 full and high); the old fixed one was 0.45. */
  moonLight = 0.45;
  update(dt: number, scene: THREE.Scene, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, cx: number, cz: number) {
    this.min = (this.min + dt * this.rate) % 1440;
    const k = this.dark;
    scene.background = lerpCol(this.min);
    hemi.intensity = 1.25 - 0.6 * k; hemi.color.set(0xf1eee4).lerp(new THREE.Color(0x8a9ad0), k); hemi.groundColor.set(0x8a7456).lerp(new THREE.Color(0x3a3a50), k);   // Goan nights are bright: moonlight, sodium glow, lit windows
    // a hazy tropical sun: soft by day, low and golden in the evening
    const eve = Math.max(0, Math.min(1, (this.min - 960) / 150));
    sun.intensity = (1.7 + eve * 0.5) * (1 - k) + 0.45 * k;
    sun.color.set(0xfff0d8).lerp(new THREE.Color(0xffb870), eve).lerp(new THREE.Color(0x8fa6d8), k);
    if (REAL) {   // a cool blue sky light in the shade against a warm, stronger sun: solid, sunlit forms
      hemi.intensity = 0.95 - 0.4 * k; hemi.color.set(0xb4cdf0).lerp(new THREE.Color(0x8a9ad0), k); hemi.groundColor.set(0x7a6a52).lerp(new THREE.Color(0x3a3a50), k);
      sun.intensity = (2.5 + eve * 0.6) * (1 - k) + 0.45 * k; sun.color.set(0xffe9c8).lerp(new THREE.Color(0xffb070), eve).lerp(new THREE.Color(0x8fa6d8), k);
    }
    if (PAINTED) {   // the painted test: shade that is coloured (sky blue-violet above, warm bounce below), never grey
      hemi.intensity = 1.35 - 0.6 * k; hemi.color.set(0xa9c4ff).lerp(new THREE.Color(0x8a9ad0), k); hemi.groundColor.set(0xd9a877).lerp(new THREE.Color(0x3a3a50), k);
      sun.intensity = (2.2 + eve * 0.6) * (1 - k) + 0.45 * k; sun.color.set(0xfff2d6).lerp(new THREE.Color(0xffb070), eve).lerp(new THREE.Color(0x8fa6d8), k);
    }
    if (CLEAR) {   // dusk violet and rose, then a blue night the eye can see by: a town's sky is never black
      const dusk = Math.sin(Math.PI * Math.min(1, k * 1.15)) * (k < 0.87 ? 1 : 0);
      hemi.intensity = 1.35 + 0.55 * k + 0.5 * dusk; hemi.color.set(0xa9c4ff).lerp(new THREE.Color(0x6f8be0), k).lerp(new THREE.Color(0xd59cc0), 0.45 * dusk); hemi.groundColor.set(0xd9a877).lerp(new THREE.Color(0x4a4468), k);
      sun.intensity += 0.5 * k;
    }
    if (PHONE_RIDE) { const d = 1 - k; hemi.intensity += 1.25 * d; hemi.color.lerp(new THREE.Color(0.72, 0.8, 0.95), 0.75 * d); hemi.intensity += 0.9 * k; hemi.color.lerp(new THREE.Color(0.42, 0.44, 0.6), 0.75 * k); sun.color.lerp(new THREE.Color(0.75, 0.75, 0.85), 0.6 * k); }   // (down in the street the shade is where you ride: lighter, and less blue)
    sun.intensity += (this.moonLight - 0.45) * k; sun.color.lerp(new THREE.Color(0xa8bce8), 0.35 * k);   // moonlight: as strong as the moon is full and high, blue-silver
    hemi.intensity *= 1 + (this.moonLight - 0.45) * 0.35 * k;
    if (this.wet > 0) { sun.intensity *= 1 - 0.75 * this.wet; hemi.intensity *= 1 - 0.3 * this.wet; hemi.color.lerp(new THREE.Color(0xa8b4c0), 0.6 * this.wet); }   // the monsoon: grey, flat light
    if (AAA) aaaLight(k, eve, this.wet, hemi, sun);   // (the realistic pilot's daylight)
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color);
    this.lampsNow(cx, cz);
  }

  private thin: { m: THREE.InstancedMesh; all: Float32Array; col: Float32Array; n: number; at: [number, number] }[] | null = null;
  /** Draw only the lamp heads within `r` metres of (x, z): a district's were 600,000 triangles. At night, when they shine from afar, three times as far. */
  thinHeads(x: number, z: number, r: number) {
    if (!this.heads.instanceColor && !this.tubes.instanceColor) return;   // (not coloured yet)
    this.thin ??= [this.heads, this.tubes].filter(m => m.count > 200 && m.instanceColor).map(m => ({ m, all: (m.instanceMatrix.array as Float32Array).slice(), col: (m.instanceColor!.array as Float32Array).slice(), n: m.count, at: [1e9, 1e9] as [number, number] }));
    if (this.dark > 0.3) r *= 3;
    for (const t of this.thin) {
      if (Math.hypot(x - t.at[0], z - t.at[1]) < 40 && t.m.userData.r === r) continue; t.at = [x, z]; t.m.userData.r = r;
      const M = t.m.instanceMatrix.array as Float32Array, C = t.m.instanceColor!.array as Float32Array; let k = 0;
      for (let i = 0; i < t.n; i++) { const dx = t.all[i * 16 + 12] - x, dz = t.all[i * 16 + 14] - z; if (dx * dx + dz * dz < r * r) { M.set(t.all.subarray(i * 16, i * 16 + 16), k * 16); C.set(t.col.subarray(i * 3, i * 3 + 3), k * 3); k++; } }
      t.m.count = k; t.m.instanceMatrix.needsUpdate = true; t.m.instanceColor!.needsUpdate = true;
    }
  }

  /** The street lights at this hour: lit or not, and the nearest few casting real light. */
  lampsNow(cx: number, cz: number) {
    const on = this.dark > (this.mapped ? 0.42 : 0.55);
    // each lamp's glow: lit at night unless a blackout has switched its street off
    const key = `${on}|${this.allowed ? this.allowed.size + ':' + [...this.allowed].slice(0, 3).join(',') : 'all'}`;
    if (key !== this.shown) {
      this.shown = key;
      const c = new THREE.Color();
      const warm = new THREE.Color(0.55, 0.42, 0.24), off = new THREE.Color(0);
      this.spotHead.forEach(([im, i], k) => { const lit = on && (!this.allowed || this.allowed.has(this.spotEdge[k])); c.set(lit ? (im === this.heads ? 0xfff2cc : 0xf2fbff) : 0x8a8a88); { const T = this.thin?.find(q => q.m === im); if (T) { T.col[i * 3] = c.r; T.col[i * 3 + 1] = c.g; T.col[i * 3 + 2] = c.b; T.at[0] = 1e9; } else im!.setColorAt(i, c); } this.glow?.setColorAt(k, lit ? warm : off); });
      if (this.glow) { this.glow.visible = on && !this.mapped; if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true; }
      for (const im of [this.heads, this.tubes]) if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    // the nearest few lamps cast real light
    if (on && this.pool.length) {
      const near = this.spots.map((p, k) => ({ p, k, d: Math.hypot(p.x - cx, p.z - cz) })).filter(a => a.d < 120 && (!this.allowed || this.allowed.has(this.spotEdge[a.k]))).sort((a, b) => a.d - b.d);
      this.pool.forEach((l, i) => { const a = near[i]; if (a) { l.position.set(a.p.x, a.p.y - 0.4, a.p.z); l.intensity = NEW_LOOK ? 120 : 140; } else l.intensity = 0; });
    } else this.pool.forEach(l => (l.intensity = 0));
  }

  /** (the clear look) The lamps light the town by the lamp map (world/lampLight.ts): no painted pools, no real lights. Returns the lamps lit now, and a key that changes when they do. */
  useMap() { this.mapped = true; for (const l of this.pool) this.lamps.remove(l); }
  private mapped = false;
  get litKey() { return this.shown; }
  litLamps(): THREE.Vector3[] { return this.dark > 0.3 ? this.allowed ? this.litSpots() : this.spots : []; }

  /** A blackout: every street light goes out except those on `edges` (the one lit way through). null ends it. */
  setLitStreets(edges: Set<number> | null) { this.allowed = edges; }
  /** The lamps still lit, for drawing the path on the map. */
  litSpots(): THREE.Vector3[] { return this.allowed ? this.spots.filter((_, k) => this.allowed!.has(this.spotEdge[k])) : []; }

  /** Is (x, z) under a lit street light? */
  litAt(x: number, z: number): boolean {
    if (this.dark <= 0.55) return true;
    for (const l of this.pool) if (l.intensity > 0 && Math.hypot(l.position.x - x, l.position.z - z) < 14) return true;
    return false;
  }
}
