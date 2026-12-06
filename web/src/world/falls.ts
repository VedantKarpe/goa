// The spray of a waterfall: the white water itself is drawn on the river by the ground's shader (world/terrain.ts);
// here, at the foot of each named fall (Dudhsagar, Tambdi Surla, Harvalem...), a cloud of mist rising off the pool and
// drifting, and a thinner haze hanging up the face of the fall. Soft sprites, a few dozen to a fall, only drawn near.
import * as THREE from 'three';
import type { Ground } from './data';
import { T } from './data';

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
  private falls: Fall[] = [];
  private tex = puffTexture();
  constructor(private g: Ground) { this.group.name = 'waterfall spray'; }

  /** A fall near (x, z): its foot is the lowest river tile within reach of the point, its top the highest. */
  add(x: number, z: number, reach = 260) {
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
  }

  /** Each frame: the mist rises and drifts, each puff on its own few-second loop (only the falls within `near` m drawn). */
  update(t: number, px: number, pz: number, near = 2500) {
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
