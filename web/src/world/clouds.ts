// The clouds over Goa, to fly past and through: heaped cumulus from about 400 m up (lower in the monsoon), as many as
// the live weather's cloud cover says (systems/weather.ts), drifting with the real wind, lit by the time of day (white
// at noon, gold at dusk, dark at night). Each cloud is a cluster of soft puffs, all drawn as one batch of camera-facing
// sprites; the sky round you is cut into 2 km squares and each square decides, the same every visit, whether it has a
// cloud and what shape.
import * as THREE from 'three';
import { AAA } from './aaa';

const CELL = 2000, REACH = 5, PUFFS = 14, MAX = (REACH * 2 + 1) ** 2 * PUFFS;

function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 9; i++) {   // a lumpy puff, not a perfect disc
    const a = i * 0.7, r = 26 + (i % 3) * 8, cx = 64 + Math.cos(a) * 18, cy = 64 + Math.sin(a) * 14;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const hash = (i: number, j: number, k: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

export class Clouds {
  readonly mesh: THREE.Mesh;
  private off: Float32Array; private size: Float32Array; private shade: Float32Array;
  private geo: THREE.InstancedBufferGeometry;
  private drift = new THREE.Vector2();
  readonly uniforms = { uTex: { value: puffTexture() }, uLit: { value: new THREE.Color(1, 1, 1) }, uShadow: { value: new THREE.Color(0.7, 0.74, 0.8) }, uAlpha: { value: 0.9 } };
  /** 0 to 1: how much of the sky is cloud (from the weather). */
  cover = 0.4;
  /** Wind, m/s, and the way it blows towards (radians, x east / z south). */
  wind = 3; windTo = 0;
  /** Monsoon heaps: lower, darker and bigger. */
  heavy = 0;

  constructor() {
    const base = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = base.index; this.geo.setAttribute('position', base.attributes.position); this.geo.setAttribute('uv', base.attributes.uv);
    this.off = new Float32Array(MAX * 3); this.size = new Float32Array(MAX); this.shade = new Float32Array(MAX);
    this.geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(this.off, 3)); this.geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(this.size, 1)); this.geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(this.shade, 1));
    this.geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 aOff; attribute float aSize; attribute float aShade; varying vec2 vUv; varying float vShade; varying float vFade;
        void main() { vUv = uv; vShade = aShade;
          vec4 mv = viewMatrix * vec4(aOff, 1.0);
          float d = -mv.z; vFade = smoothstep(4.0, 60.0, d) * (1.0 - smoothstep(9000.0, 12000.0, d));   // flying into one: it thins round you; far off: gone into the haze
          mv.xy += position.xy * aSize;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uLit; uniform vec3 uShadow; uniform float uAlpha; varying vec2 vUv; varying float vShade; varying float vFade;
        void main() { vec4 t = texture2D(uTex, vUv);
          vec3 c = mix(uShadow, uLit, clamp(vShade + (vUv.y - 0.5) * 0.6, 0.0, 1.0));   // brighter tops, greyer bases
          gl_FragColor = vec4(c, t.a * uAlpha * vFade); }`,
    });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.name = 'clouds'; this.mesh.renderOrder = 2;
  }

  /** Each frame: the clouds round (x, z), drifted by the wind; `minute` is the time of day, `ground` the sea-level offset. */
  update(dt: number, x: number, z: number, minute: number) {
    this.drift.x += Math.cos(this.windTo) * this.wind * dt * 8; this.drift.y += Math.sin(this.windTo) * this.wind * dt * 8;   // (8x: the game's day runs fast)
    const ci = Math.floor((x - this.drift.x) / CELL), cj = Math.floor((z - this.drift.y) / CELL);
    let n = 0;
    const base = 240 - this.heavy * 60;   // (bases at the height the plane flies, so you fly among them; the heaps rise above)
    for (let j = cj - REACH; j <= cj + REACH; j++) for (let i = ci - REACH; i <= ci + REACH; i++) {
      if (hash(i, j, 1) > this.cover * 0.85 + 0.05) continue;   // this square of sky is clear
      const cx = (i + hash(i, j, 2)) * CELL + this.drift.x, cz = (j + hash(i, j, 3)) * CELL + this.drift.y;
      const big = 0.6 + hash(i, j, 4) * 0.9 + this.heavy * 0.6, tall = 0.5 + hash(i, j, 5) * (1 + this.heavy);
      for (let k = 0; k < PUFFS && n < MAX; k++) {
        const a = hash(i, j, 10 + k) * 6.283, r = hash(i, j, 30 + k) * 380 * big, up = hash(i, j, 50 + k) * 320 * tall * (1 - r / (400 * big + 1) * 0.5);
        this.off[n * 3] = cx + Math.cos(a) * r; this.off[n * 3 + 1] = base + up; this.off[n * 3 + 2] = cz + Math.sin(a) * r * 0.8;
        this.size[n] = (260 + hash(i, j, 70 + k) * 300) * big; this.shade[n] = 0.35 + up / (320 * tall + 1) * 0.65;
        n++;
      }
    }
    this.geo.instanceCount = n;
    for (const k of ['aOff', 'aSize', 'aShade']) (this.geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    // lit by the time of day
    const dusk = Math.max(0, 1 - Math.abs(minute - 1110) / 70) + Math.max(0, 1 - Math.abs(minute - 380) / 60) * 0.7;
    const night = minute < 330 || minute > 1180 ? 1 : minute < 390 ? (390 - minute) / 60 : minute > 1120 ? (minute - 1120) / 60 : 0;
    const lit = new THREE.Color(1, 1, 1).lerp(new THREE.Color(1, 0.72, 0.5), Math.min(1, dusk)).lerp(new THREE.Color(0.16, 0.19, 0.3), night);
    const sh = new THREE.Color(0.66, 0.7, 0.78).lerp(new THREE.Color(0.55, 0.42, 0.48), Math.min(1, dusk)).lerp(new THREE.Color(0.07, 0.08, 0.14), night).multiplyScalar(1 - this.heavy * 0.55);   // monsoon heaps: dark grey bases
    this.uniforms.uLit.value.copy(lit.multiplyScalar(1 - this.heavy * 0.45)); this.uniforms.uShadow.value.copy(sh);
    this.uniforms.uAlpha.value = 0.75 + this.heavy * 0.2;
    if (AAA) { this.uniforms.uLit.value.multiplyScalar(2.6); this.uniforms.uShadow.value.multiplyScalar(1.5); }   // (the realistic pilot's film grade: sunlit cloud is the brightest thing in the sky)
  }
}
