// Lamplight that lights things (the clear look's nights). Every street lamp round the view, and the glow that spills from
// the houses' windows and doors, are added up on one small map of the ground; every surface then looks up how much light
// reaches it there: roads, walls, trees, cars and people alike, fading above the lamp's own height so roofs stay dark. One
// light and one texture in place of a light per lamp (each real light costs every pixel on screen).
// It rides on three.js's own spot light with a picture in front of it, its shader line changed to read the map from above.
import * as THREE from 'three';
import type { Building } from './buildings';

const N = 512, R = 340, TOP = 4000;   // the map: texels a side, half its width in metres; how high the light hangs (the alpha is the lamp head's height)

let patched = false;
/** Before any material is made: the shader line that puts a spot light's picture on things, read as the lamp map. */
export function patchLampShader() {
  if (patched) return; patched = true;
  const line = 'directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;', C = THREE.ShaderChunk as Record<string, string>;
  if (!C.lights_fragment_begin.includes(line)) return;   // (another three.js: the nights keep the painted pools)
  C.lights_fragment_begin = C.lights_fragment_begin.replace(line, `
      { vec3 rel = transpose(mat3(viewMatrix)) * (geometryPosition - spotLight.position), up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); vec2 luv = rel.xz / ${(2 * R).toFixed(1)} + 0.5;
        vec4 lm = texture2D(spotLightMap[i], luv); float edge = 1.0 - smoothstep(0.44, 0.5, max(abs(luv.x - 0.5), abs(luv.y - 0.5)));
        float below = 1.0 - smoothstep(-1.5, 3.5, rel.y + ${TOP.toFixed(1)} - lm.a);
        directLight.color *= lm.rgb * edge * below * (0.62 + 0.38 * dot(geometryNormal, up));
        directLight.direction = geometryNormal; }`);
  ready = true;
}
export let ready = false;

export class LampLight {
  readonly light = new THREE.SpotLight(0xffffff, 0, 0, Math.PI / 2.2, 0, 0);
  private data = new Float32Array(N * N * 4); private tex: THREE.DataTexture; private half = new Uint16Array(N * N * 4);
  private cx = NaN; private cz = NaN; private key = '';
  private cells = new Map<number, [number, number, number, number, number][]>();   // the spill from the houses, by 80 m square: x, z, y, strength, tint

  constructor(houses: Building[]) {
    this.tex = new THREE.DataTexture(this.half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    this.light.map = this.tex; this.light.castShadow = false; this.light.shadow.camera.far = TOP * 2;
    for (const h of houses) {
      const p = h.p, seed = Math.abs(Math.round(h.bb[0] * 13 + h.bb[1] * 7)); let area = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; }
      const o = area > 0 ? 1 : -1; let n = seed;
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
        for (let s = Math.min(3, L / 2); s < L; s += 6) { n = (n * 1103515245 + 12345) & 0x7fffffff; const r = (n >> 8) % 100 / 100; if (r < 0.45) continue;   // about half the rooms are lit
          const x = a[0] + ux * s + uz * o * 0.9, z = a[1] + uz * s - ux * o * 0.9, k = Math.floor(x / 80) * 4096 + Math.floor(z / 80); let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push([x, z, h.base + 3.2, 0.12 + 0.3 * (r - 0.45), r]); } }
    }
  }

  /** Each frame: how dark it is, the view's middle, and the lamps that are lit. */
  update(dark: number, x: number, z: number, lamps: () => THREE.Vector3[], key: string) {
    const k = Math.max(0, Math.min(1, (dark - 0.3) / 0.35)); this.light.intensity = 2.7 * k; if (k === 0) return;
    if (key !== this.key || !(Math.hypot(x - this.cx, z - this.cz) < 70)) {
      // the new picture of the light is painted over a few frames, the old one shown until it is ready (in one go it held a frame 70 ms, every 70 m of a walk at night)
      const first = !this.key || !(Math.hypot(x - this.cx, z - this.cz) < 200); if (key !== this.key) this.job = null; this.key = key;
      if (!this.job) this.job = this.draw(lamps(), Math.round(x / 4) * 4, Math.round(z / 4) * 4);
      if (first) while (!this.job.next().done);
    }
    if (this.job?.next().done !== false) this.job = null;
    this.light.position.set(this.cx, TOP, this.cz); this.light.target.position.set(this.cx, 0, this.cz + 0.01); this.light.target.updateMatrixWorld();
  }

  private job: Generator<void, void> | null = null;
  private *draw(lamps: THREE.Vector3[], cx: number, cz: number): Generator<void, void> {
    let t = performance.now(); const due = () => performance.now() - t > 2.5;
    const D = this.data, px = 2 * R / N; D.fill(0);
    const put = (x: number, z: number, top: number, r: number, cr: number, cg: number, cb: number) => {
      const u = (x - cx + R) / px, v = (z - cz + R) / px, q = r / px; if (u < -q || v < -q || u > N + q || v > N + q) return;
      for (let j = Math.max(0, Math.ceil(v - q)); j <= Math.min(N - 1, v + q); j++) for (let i = Math.max(0, Math.ceil(u - q)); i <= Math.min(N - 1, u + q); i++) {
        const d2 = ((i + 0.5 - u) ** 2 + (j + 0.5 - v) ** 2) / (q * q); if (d2 >= 1) continue;
        const f = (1 - d2) * (1 - d2) / (1 + 7 * d2), o = (j * N + i) * 4; D[o] += cr * f; D[o + 1] += cg * f; D[o + 2] += cb * f; D[o + 3] = Math.max(D[o + 3], top);   // bright under the lamp, a long soft fall to nothing
      }
    };
    for (const p of lamps) { put(p.x, p.z, p.y, 28, 1.0, 0.64, 0.29); if (due()) { yield; t = performance.now(); } }   // sodium-warm, as Panjim's streets are
    for (let a = Math.floor((cx - R) / 80); a <= Math.floor((cx + R) / 80); a++) for (let b = Math.floor((cz - R) / 80); b <= Math.floor((cz + R) / 80); b++) {
      if (due()) { yield; t = performance.now(); }
      for (const [x, z, y, s, t] of this.cells.get(a * 4096 + b) ?? []) put(x, z, y, 7.5, s * 2, s * (t > 0.9 ? 1.9 : 1.35), s * (t > 0.9 ? 1.8 : 0.72)); }   // (a tubelight's white here and there)
    const to = THREE.DataUtils.toHalfFloat, H = this.half; for (let i = 0; i < H.length; i += 4) { if ((i & 16383) === 0 && due()) { yield; t = performance.now(); } if (D[i] === 0 && D[i + 3] === 0) { H[i] = H[i + 1] = H[i + 2] = 0; H[i + 3] = 0x5800; continue; } H[i] = to(Math.min(3, D[i])); H[i + 1] = to(Math.min(3, D[i + 1])); H[i + 2] = to(Math.min(3, D[i + 2])); H[i + 3] = to(D[i + 3]); }
    this.cx = cx; this.cz = cz; this.tex.needsUpdate = true;
  }
}
