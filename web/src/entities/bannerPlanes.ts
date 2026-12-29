// Banner planes: while you fly, now and then a little plane comes by ahead of you towing a long cloth banner: the same
// invitation as on the loading screens. It weaves gently from side to side so that the words can be read, then flies off.
import * as THREE from 'three';
import { planeBody } from './planeBody';

const WORDS = ['ADVERTISE YOUR BUSINESS', 'POST A STORY OR A MESSAGE', 'SHARE A PLACE OF INTEREST'], LAST = 'FREE!  DM @goabuilder';
const LONG = 74, TALL = 11, ROPE = 16, STAY = 26, REST = 22;   // metres; seconds it stays, and until the next one

/** All the banners on one picture, one above the other. */
function cloth(small: boolean): THREE.CanvasTexture {
  const W = small ? 1024 : 2048, H = Math.round(W * TALL / LONG), cv = document.createElement('canvas'); cv.width = W; cv.height = H * WORDS.length; const c = cv.getContext('2d')!; c.textAlign = 'center'; c.textBaseline = 'middle';
  WORDS.forEach((w, i) => {
    c.save(); c.translate(0, i * H); c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W, H); c.fillStyle = '#ff5a5f'; c.fillRect(0, 0, W, H * 0.06); c.fillRect(0, H * 0.94, W, H * 0.06);
    const fit = (t: string, y: number, h: number, col: string) => { c.font = `900 ${h}px Arial, sans-serif`; const k = Math.min(1, W * 0.93 / c.measureText(t).width); c.font = `900 ${h * k}px Arial, sans-serif`; c.fillStyle = col; c.fillText(t, W / 2, y); };
    fit(w, H * 0.33, H * 0.42, '#14263f'); fit(LAST, H * 0.73, H * 0.38, '#d81f5a'); c.restore();
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** One banner's cloth, flying behind its plane along −x: two faces, so that the words are the right way round from either side. */
function sheet(row: number): THREE.BufferGeometry {
  const N = 36, P: number[] = [], U: number[] = [], I: number[] = [], n = WORDS.length;
  for (const s of [1, -1]) { const o = P.length / 3; for (let i = 0; i <= N; i++) for (const y of [0, 1]) { P.push(-ROPE - i / N * LONG, (y - 0.5) * TALL, s * 0.04); U.push(s > 0 ? 1 - i / N : i / N, 1 - (row + 1 - y) / n); } for (let i = 0; i < N; i++) { const a = o + i * 2; s > 0 ? I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) : I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

export class BannerPlanes {
  group = new THREE.Group(); private body: THREE.Group | null = null; private cloths: THREE.Mesh[] = []; private wave = { value: 0 }; private mat!: THREE.MeshBasicMaterial; private rope!: THREE.LineBasicMaterial;
  private t = 0; private rest = 7; private n = 0; private on = false; private side = 1; private way = 0; private pace = 0; private x = 0; private y = 0; private z = 0; private was = 0; private bank = 0;
  constructor(private small: boolean) { this.group.visible = false; this.group.name = 'banner plane'; if (small) this.group.scale.setScalar(1.5); }   // (larger on a phone, to be read there)
  /** Made when you first take off, so that nobody else waits for it. */
  private make() {
    const b = this.body = planeBody(); b.scale.setScalar(1.6); this.group.add(b);
    const wave = this.wave; this.mat = new THREE.MeshBasicMaterial({ map: cloth(this.small), fog: true });
    this.mat.onBeforeCompile = s => { s.uniforms.uWave = wave; s.vertexShader = 'uniform float uWave;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float d = max(0.0, -position.x - ${ROPE.toFixed(1)}) / ${LONG.toFixed(1)}; transformed.z += sin(position.x * 0.19 + uWave * 5.0) * (0.25 + d * 1.3); transformed.y += sin(position.x * 0.07 + uWave * 1.7) * d * 1.1 - d * 1.5; }`); };
    this.rope = new THREE.LineBasicMaterial({ color: 0x40444a }); const h = TALL / 2;
    WORDS.forEach((_, i) => { const m = new THREE.Mesh(sheet(i), this.mat); m.visible = false; m.frustumCulled = false; this.cloths.push(m); this.group.add(m); });
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-7, 0.8, 0, -ROPE + 4, 0, 0, -ROPE + 4, 0, 0, -ROPE, h, 0, -ROPE + 4, 0, 0, -ROPE, -h, 0], 3)), this.rope); this.group.add(l);
  }
  /** How far over you. */ private get up() { return this.small ? 62 : 22; }
  /** Is one in the sky? */ get shown() { return this.on; }
  /** The next one now (for trying it out). */ soon() { this.rest = 0; }
  /** Each frame. `me`: the plane you fly; `lit` 0 day to 1 night. */
  update(dt: number, me: { flying: boolean; phase: string; x: number; y: number; z: number; h: number; speed: number; above: number }, lit: number, groundAt: (x: number, z: number) => number) {
    const g = this.group; if (!me.flying) { if (this.on) { this.on = false; g.visible = false; } this.rest = Math.max(this.rest, 7); return; }
    if (!this.on) {
      if (me.phase !== 'cruise' || me.above > 420 || (this.rest -= dt) > 0) return;   // (from high up it would be a speck)
      if (!this.body) this.make(); this.cloths.forEach((m, i) => { m.visible = i === this.n; }); this.n = (this.n + 1) % WORDS.length; this.on = g.visible = true; this.t = 0; this.side = -this.side; this.pace = me.speed; this.way = me.h; this.bank = 0;
      const a = 300, l = -this.side * (this.small ? 120 : 190); this.x = me.x + Math.cos(me.h) * a - Math.sin(me.h) * l; this.z = me.z + Math.sin(me.h) * a + Math.cos(me.h) * l; this.y = me.y + this.up; this.was = me.h + this.side;
    }
    this.t += dt; this.wave.value += dt; const t = this.t, going = t > STAY || me.above > 480;
    // it keeps ahead of you while you read, swinging across and back; then it holds its way and climbs off
    const f = (this.x - me.x) * Math.cos(me.h) + (this.z - me.z) * Math.sin(me.h), l = -(this.x - me.x) * Math.sin(me.h) + (this.z - me.z) * Math.cos(me.h), turn = Math.atan2(Math.sin(me.h - this.way), Math.cos(me.h - this.way));
    if (!going) this.way += turn * Math.min(1, dt * 0.7);
    const swing = this.side * 0.76 * Math.tanh(2.4 * Math.cos(t * 0.85)) - (going ? 0 : Math.max(-0.4, Math.min(0.4, (l + (this.small ? 14 : 0)) * (this.small ? 0.008 : 0.003)))), h = this.way + swing, want = going ? this.pace : Math.max(45, me.speed / Math.cos(swing) + Math.max(-40, Math.min(40, ((this.small ? 175 : 150) - f) * 0.5))); this.pace += (want - this.pace) * Math.min(1, dt * 1.6);
    const on = Math.cos(swing) * this.pace * dt, over = Math.sin(swing) * this.pace * dt * (going ? 1 : this.small ? 0.4 : 0.7), C = Math.cos(this.way), S = Math.sin(this.way);   // (it slips sideways a little less than it points, to stay in your picture)
    this.x += C * on - S * over; this.z += S * on + C * over; const low = groundAt(this.x, this.z) + 55; this.y += (Math.max(low, me.y + this.up + (going ? (t - STAY) * 16 : 0)) - this.y) * Math.min(1, dt * 0.9);
    let dh = Math.atan2(Math.sin(h - this.was), Math.cos(h - this.was)) / Math.max(dt, 1e-3); this.was = h; if (t < 0.2) dh = 0; this.bank += (Math.max(-0.5, Math.min(0.5, dh * 0.9)) - this.bank) * Math.min(1, dt * 3);
    g.position.set(this.x, this.y, this.z); g.rotation.set(0, -h, 0); this.body!.rotation.set(this.bank, 0, 0, 'YXZ'); this.body!.getObjectByName('prop')!.rotation.x += dt * 40;
    const k = 1 - 0.42 * lit; this.mat.color.setRGB(k, k, k * (1 - 0.06 * lit));
    if (Math.hypot(this.x - me.x, this.z - me.z) > 1500 || t > STAY + 14) { this.on = g.visible = false; this.rest = REST; }
  }
}
