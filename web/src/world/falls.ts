// The spray of a waterfall: the white water itself is drawn on the river by the ground's shader (world/terrain.ts);
// here, at the foot of each named fall (Dudhsagar, Tambdi Surla, Harvalem...), a cloud of mist rising off the pool and
// drifting, and a thinner haze hanging up the face of the fall. Soft sprites, a few dozen to a fall, only drawn near.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ground } from './data';
import { T } from './data';
import { Dudhsagar } from './dudhsagarFalls';
import { TambdiFall } from './tambdiFall';

function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

interface Fall { pts: THREE.Points; foot: THREE.Vector3; top: THREE.Vector3; seed: Float32Array; }
const N = 70;

export class FallSpray {
  readonly group = new THREE.Group();
  private falls: Fall[] = []; private dudh: Dudhsagar | null = null; private tambdi: TambdiFall | null = null;
  private tex = puffTexture();
  constructor(private g: Ground) { this.group.name = 'waterfall spray'; }

  /** Starting beside the Tambdi Surla falls, and they are not here yet. */
  coming(px: number, pz: number): boolean { const g = this.g.glen; return !!g && Math.hypot(g.x - px, g.z - pz) < 400 && !this.tambdi?.done; }
  /** A fall near (x, z): its foot is the lowest river tile within reach of the point, its top the highest. */
  add(x: number, z: number, reach = 260) {
    const own = Dudhsagar.at(this.g); if (own && Math.hypot(own.x - x, own.z - z) < 500) { if (!this.dudh) { this.dudh = new Dudhsagar(this.g); this.group.add(this.dudh.group); } return; }   // Dudhsagar is built from measurements
    const gl = this.g.glen; if (gl && Math.hypot(gl.x - x, gl.z - z) < 200) { if (!this.tambdi) { this.tambdi = new TambdiFall(this.g); this.group.add(this.tambdi.group); } return; }   // and Tambdi Surla has a gorge of its own (world/glen.ts)
    const g = this.g, W = g.W, H = g.H, R = Math.ceil(reach / T);
    const tx = Math.floor(x / T), tz = Math.floor(z / T);
    let lo: [number, number, number] | null = null, hi: [number, number, number] | null = null;
    for (let j = tz - R; j <= tz + R; j++) for (let i = tx - R; i <= tx + R; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H || g.wet[j * W + i] !== 2 || Math.hypot(i - tx, j - tz) > R) continue;
      const X = (i + 0.5) * T, Z = (j + 0.5) * T, h = g.heightAt(X, Z);
      if (!lo || h < lo[1]) lo = [X, h, Z]; if (!hi || h > hi[1]) hi = [X, h, Z];
    }
    if (!lo || !hi || hi[1] - lo[1] < 20) return;   // no river there, or hardly a drop: no spray
    const foot = new THREE.Vector3(...lo), top = new THREE.Vector3(...hi);
    const seed = new Float32Array(N * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const mat = new THREE.PointsMaterial({ map: this.tex, size: 26, transparent: true, opacity: 0.4, depthWrite: false, color: 0xf4f8f8, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
    this.group.add(pts); this.falls.push({ pts, foot, top, seed });
    if (hi[1] - lo[1] >= 40) this.face(tx, tz, R, lo[1], hi[1]);
  }

  /** Where a fall's water and bare rock lie (for clearing the trees off them): points along it and the half-width there. */
  private faces: { x: number; z: number; w: number }[] = [];

  /** The face of a big fall, as in photographs of Dudhsagar: a V of bare dark rock slabs down the mountainside, and on it
   *  the white water, narrow where it leaps over the top, fanning out wide down the face, narrowing again to the lower
   *  tier; streaks of it pouring down, ragged at the edges. Then pale rounded boulders round the plunge pool. */
  private face(tx: number, tz: number, R: number, lo: number, hi: number) {
    const g = this.g, W = g.W, H = g.H, drop = hi - lo, scale = Math.max(0.35, Math.min(1, drop / 250));
    // its line: the river's tiles in bands of height, top to foot
    const nb = Math.max(6, Math.min(28, Math.round(drop / 12))), sx = new Float64Array(nb), sz = new Float64Array(nb), sn = new Float64Array(nb);
    for (let j = tz - R; j <= tz + R; j++) for (let i = tx - R; i <= tx + R; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H || g.wet[j * W + i] !== 2) continue;
      const X = (i + 0.5) * T, Z = (j + 0.5) * T, h = g.heightAt(X, Z); if (h < lo - 1 || h > hi + 1) continue;
      const b = Math.min(nb - 1, Math.floor((hi - h) / drop * nb)); sx[b] += X; sz[b] += Z; sn[b]++;
    }
    let line: [number, number][] = []; for (let b = 0; b < nb; b++) if (sn[b]) line.push([sx[b] / sn[b], sz[b] / sn[b]]);
    if (line.length < 3) return;
    line = line.map((p, i) => { const a = line[Math.max(0, i - 1)], c = line[Math.min(line.length - 1, i + 1)]; return [(a[0] + p[0] * 2 + c[0]) / 4, (a[1] + p[1] * 2 + c[1]) / 4]; });
    // points every 6 m along it
    const q: [number, number][] = [];
    for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 6)); for (let k = 0; k < n; k++) q.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    q.push(line[line.length - 1]);
    const n = q.length, ACROSS = 9;
    const waterW = (t: number) => scale * (t < 0.12 ? 16 + 30 * t / 0.12 : t < 0.62 ? 46 + 34 * (t - 0.12) / 0.5 : 80 - 50 * (t - 0.62) / 0.38);
    const hsh = (a: number) => { const s = Math.sin(a * 91.7) * 43758.5; return s - Math.floor(s); };
    const rockP: number[] = [], rockC: number[] = [], wP: number[] = [], wU: number[] = [];
    let along = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = q[i], a = q[Math.max(0, i - 1)], c = q[Math.min(n - 1, i + 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L;
      if (i) along += Math.hypot(x - q[i - 1][0], z - q[i - 1][1]);
      const t = i / (n - 1), ww = waterW(t) * (0.9 + 0.2 * hsh(i * 0.37)), rw = ww + 46 * scale * (0.8 + 0.4 * hsh(i * 1.3 + 4));
      this.faces.push({ x, z, w: rw / 2 + 6 });
      for (let k = 0; k < ACROSS; k++) {
        const u = k / (ACROSS - 1), o = (u - 0.5) * rw, X = x + nx * o, Z = z + nz * o;
        rockP.push(X, g.heightAt(X, Z) + 1.6 - Math.abs(u - 0.5) * 2.2, Z);   // (over the ground: its edges tuck into it)
        const shade = 0.75 + 0.5 * hsh(i * 7.1 + k * 3.3), wet = 1 - Math.abs(u - 0.5) * 1.4;   // darker and wetter towards the water
        rockC.push(...[(0.36 - wet * 0.12) * shade, (0.33 - wet * 0.11) * shade, (0.3 - wet * 0.09) * shade].map(c => Math.pow(c, 2.2)));   // (display colours, in the linear values the renderer wants)
        const o2 = (u - 0.5) * ww, X2 = x + nx * o2, Z2 = z + nz * o2;
        wP.push(X2, g.heightAt(X2, Z2) + 2.4, Z2); wU.push(u, along);
      }
    }
    const idx: number[] = []; for (let i = 0; i + 1 < n; i++) for (let k = 0; k + 1 < ACROSS; k++) { const a = i * ACROSS + k, b = a + 1, c = a + ACROSS, d = c + 1; idx.push(a, c, b, b, c, d); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rockP, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rockC, 3)); rg.setIndex(idx); rg.computeVertexNormals();
    const rock = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); rock.receiveShadow = true; this.group.add(rock);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wP, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wU, 2)); wg.setIndex(idx); wg.computeVertexNormals();
    const wm = new THREE.MeshBasicMaterial({ color: 0xf2f6f6, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    wm.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.time;
      sh.vertexShader = 'varying vec2 vFu;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vFu = uv;');
      sh.fragmentShader = `uniform float uTime; varying vec2 vFu;
float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float ropes = fn(vec2(vFu.x * 14.0, vFu.y * 0.035 - uTime * 1.1)) * 0.55 + fn(vec2(vFu.x * 37.0 + 3.0, vFu.y * 0.09 - uTime * 2.2)) * 0.45;
        float edge = min(vFu.x, 1.0 - vFu.x) * 2.0;
        float ragged = smoothstep(0.0, 0.5, edge + (fn(vec2(vFu.y * 0.08, uTime * 0.3)) - 0.5) * 0.5);
        diffuseColor.rgb *= mix(vec3(0.72, 0.8, 0.82), vec3(1.0), smoothstep(0.3, 0.75, ropes));
        diffuseColor.a = ragged * (0.55 + 0.45 * smoothstep(0.25, 0.7, ropes));`);
    };
    wm.customProgramCacheKey = () => 'fall-water';
    this.group.add(new THREE.Mesh(wg, wm));
    // the boulders, as in the photographs: a field of huge smooth pale granite boulders and slabs round the plunge pool
    // and down the stream below it (some the size of a house, half sunk in the sand and water), darker wet ones along
    // the edges of the face
    const parts: THREE.BufferGeometry[] = [], [fx, fz] = q[n - 1], footH = g.heightAt(fx, fz);
    const boulder = (X: number, Z: number, r: number, flat: number, hex: number, seed: number, onFace = false) => {
      // sat on the lowest ground under it (on a slope a flat slab hung in the air), and not up on the falls' face
      let low = g.heightAt(X, Z); for (let a = 0; a < 6; a++) low = Math.min(low, g.heightAt(X + Math.cos(a) * r, Z + Math.sin(a) * r));
      if (!onFace && low > footH + 16) return;
      let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 2); geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
      geo = mergeVertices(geo);
      const pa = geo.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pa.count; v++) {   // lumpy, not a ball: each one its own shape
        const x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v), k = 0.82 + 0.3 * hsh(seed + Math.round(x * 7) * 0.13 + Math.round(y * 7) * 0.71 + Math.round(z * 7) * 1.37);
        pa.setXYZ(v, x * k, y * k, z * k);
      }
      geo.computeVertexNormals();
      geo = geo.toNonIndexed().scale(r * (1.1 + 0.4 * hsh(seed * 3.1)), r * flat, r).rotateY(hsh(seed * 5.3) * 6.28).translate(X, low + r * flat * 0.25, Z);
      const cc = new THREE.Color(hex).multiplyScalar(0.86 + 0.26 * hsh(seed * 7.7)), ca = new Float32Array(geo.attributes.position.count * 3);
      for (let v = 0; v < ca.length; v += 3) { ca[v] = cc.r; ca[v + 1] = cc.g; ca[v + 2] = cc.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(ca, 3)); parts.push(geo);
      this.faces.push({ x: X, z: Z, w: r * 1.3 + 3 });   // no trees growing out of it
    };
    const PALE = [0xc4b69c, 0xb8ab95, 0xa89c88, 0x9a9184];
    // round the pool
    for (let k = 0; k < 44; k++) {
      const a = hsh(k * 2.3) * Math.PI * 2, r = (14 + 62 * Math.sqrt(hsh(k * 5.1))) * scale, X = fx + Math.cos(a) * r, Z = fz + Math.sin(a) * r;
      const big = hsh(k * 1.7), rad = (2.2 + 7 * big * big) * scale;
      boulder(X, Z, rad, 0.5 + 0.3 * hsh(k * 9.1), PALE[k % PALE.length], k + 1);
    }
    // great flat slabs at the pool's edge
    for (let k = 0; k < 8; k++) {
      const a = hsh(k * 4.9 + 50) * Math.PI * 2, r = (40 + 30 * hsh(k * 6.2 + 50)) * scale;
      boulder(fx + Math.cos(a) * r, fz + Math.sin(a) * r, (8 + 6 * hsh(k * 2.2 + 50)) * scale, 0.22, 0xb5a892, k + 101);
    }
    // down the stream below: in it and along its banks
    const R2 = Math.ceil(520 / T), ftx = Math.floor(fx / T), ftz = Math.floor(fz / T);
    let placed = 0;
    for (let j = ftz - R2; j <= ftz + R2 && placed < 90; j++) for (let i = ftx - R2; i <= ftx + R2 && placed < 90; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H || Math.hypot(i - ftx, j - ftz) < 3 || Math.hypot(i - ftx, j - ftz) > R2) continue;
      const near = (a: number, b: number) => i + a >= 0 && j + b >= 0 && i + a < W && j + b < H && g.wet[(j + b) * W + i + a] === 2;
      let bank = false; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (near(a, b)) bank = true;
      if (!near(0, 0) && !bank) continue;
      const X0 = (i + 0.5) * T, Z0 = (j + 0.5) * T, h = g.heightAt(X0, Z0);
      if (h > footH + 3 || h < footH - 90) continue;   // below the falls, not up on the face or far downstream
      const seed = i * 7.31 + j * 3.17;
      if (hsh(seed) > 0.42) continue;
      const X = X0 + (hsh(seed * 2.1) - 0.5) * 16, Z = Z0 + (hsh(seed * 3.3) - 0.5) * 16, big = hsh(seed * 4.7);
      boulder(X, Z, (1.8 + 5.5 * big * big) * scale, 0.5 + 0.3 * hsh(seed * 5.9), PALE[Math.floor(hsh(seed * 6.1) * 4)], seed);
      placed++;
    }
    // darker wet rocks along the edges of the face
    for (let k = 0; k < 16; k++) {
      const i = Math.floor(hsh(k * 3.9) * n), [x, z] = q[i], side = hsh(k * 8.1) < 0.5 ? -1 : 1, c = q[Math.min(n - 1, i + 1)], L = Math.hypot(c[0] - x, c[1] - z) || 1, o = waterW(i / (n - 1)) / 2 + 4;
      boulder(x - (c[1] - z) / L * side * o, z + (c[0] - x) / L * side * o, (1 + 2.5 * hsh(k * 1.7)) * scale, 0.6, 0x5a544c, k + 201, true);
    }
    const bm = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true })); bm.castShadow = bm.receiveShadow = true; this.group.add(bm);
  }

  private time = { value: 0 };

  /** No trees on a fall's bare rock: the instances standing on it are folded away (call once the trees are built). */
  clearTrees(trees: THREE.Object3D) {
    if (!this.faces.length) return;
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    trees.traverse(o => {
      const im = o as THREE.InstancedMesh; if (!im.isInstancedMesh) return;
      let hit = false;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m); p.setFromMatrixPosition(m);
        for (const f of this.faces) if (Math.abs(p.x - f.x) < f.w + 6 && Math.abs(p.z - f.z) < f.w + 6 && Math.hypot(p.x - f.x, p.z - f.z) < f.w) { im.setMatrixAt(i, zero); hit = true; break; }
      }
      if (hit) im.instanceMatrix.needsUpdate = true;
    });
  }

  /** Each frame: the mist rises and drifts, each puff on its own few-second loop (only the falls within `near` m drawn). */
  update(t: number, px: number, pz: number, near = 2500, eye?: THREE.Vector3) {
    this.time.value = t; this.dudh?.update(t, px, pz, eye); this.tambdi?.update(t, px, pz, eye);
    for (const f of this.falls) {
      f.pts.visible = Math.hypot(f.foot.x - px, f.foot.z - pz) < near;
      if (!f.pts.visible) continue;
      const p = f.pts.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const a = f.seed[i * 3], b = f.seed[i * 3 + 1], c = f.seed[i * 3 + 2];
        const life = (t / (3 + 3 * a) + b) % 1;   // 0..1 through this puff's rise
        if (i < N * 0.7) {   // off the pool: rising, spreading, drifting
          const ang = c * Math.PI * 2, rr = 6 + 30 * life * (0.5 + a);
          p.setXYZ(i, f.foot.x + Math.cos(ang) * rr + life * 8, f.foot.y + 2 + life * (18 + 20 * c), f.foot.z + Math.sin(ang) * rr);
        } else {             // a haze up the face of the fall
          const s = (b + t * 0.02 * (1 + a)) % 1;
          p.setXYZ(i, f.foot.x + (f.top.x - f.foot.x) * s + (c - 0.5) * 14, f.foot.y + (f.top.y - f.foot.y) * s + 4 + life * 6, f.foot.z + (f.top.z - f.foot.z) * s + (a - 0.5) * 14);
        }
      }
      p.needsUpdate = true;
    }
  }
}
