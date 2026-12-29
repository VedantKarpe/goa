// After dark: the light under the street lamps nearest you, your own headlamp, and the glow of every lamp and vehicle further off.
import * as THREE from 'three';
import { LAMPS } from './sky';
import type { World } from './world';
import type { Life } from './life';
import { BRAKE, LEFT, RIGHT } from './roll';

/** Goa's street lamps: most are white by now, but whole streets still burn orange. */
const orange = (x: number, z: number) => { const s = Math.sin(Math.round(x / 420) * 127.1 + Math.round(z / 420) * 311.7) * 43758.5453; return s - Math.floor(s) < 0.3; };
export class Lamps {
  private mesh: THREE.Mesh; private at: THREE.InstancedBufferAttribute; private col: THREE.InstancedBufferAttribute; private near: { x: number; y: number; z: number; d: number }[] = []; private wait = 0; static readonly N = 700;
  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = new THREE.InstancedBufferAttribute(new Float32Array(Lamps.N * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(Lamps.N * 3), 3); this.at.setUsage(THREE.DynamicDrawUsage); this.col.setUsage(THREE.DynamicDrawUsage); g.setAttribute('s', this.at); g.setAttribute('c', this.col); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, vertexShader: 'attribute vec4 s; attribute vec3 c; varying vec2 v; varying vec3 vC; void main() { v = position.xy; vec4 m = viewMatrix * vec4(s.xyz, 1.0); float d = -m.z; float r = s.w * (1.0 + d * 0.012); m.xyz *= 1.0 - min(0.5, 0.35 / max(d, 0.7)); m.xy += position.xy * r; vC = c * (1.0 - smoothstep(240.0, 420.0, d)); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 v; varying vec3 vC; void main() { float r = length(v); if (r > 1.0) discard; float a = pow(1.0 - r, 3.0) * 0.55 + smoothstep(0.22, 0.08, r) * 2.2; gl_FragColor = vec4(vC * a, 1.0); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.visible = false; this.mesh.userData.noAO = true; scene.add(this.mesh);
  }
  update(W: World, night: number, x: number, y: number, z: number, h: number, life: Life, own: boolean) {
    const on = night > 0.03; this.mesh.visible = true; if (!on) { LAMPS.fill(0); this.signals(W, 0, x, z, life, 0); return; } const fx = x + Math.cos(h) * 26, fz = z + Math.sin(h) * 26;
    if (--this.wait < 0) { this.wait = 6; this.near = []; for (const c of W.cells.values()) for (let i = 0; i < c.lamps.length; i += 3) { const d = Math.hypot(c.lamps[i] - fx, c.lamps[i + 2] - fz); if (d < 400) this.near.push({ x: c.lamps[i], y: c.lamps[i + 1], z: c.lamps[i + 2], d }); } this.near.sort((a, b) => a.d - b.d); }
    const L = this.near, edge = L[12]?.d ?? 90; for (let i = 0; i < 12; i++) { const l = L[i]; if (!l) { LAMPS[i * 4 + 3] = 0; continue; } LAMPS[i * 4] = l.x - W.ox; LAMPS[i * 4 + 1] = l.y; LAMPS[i * 4 + 2] = l.z - W.oz; LAMPS[i * 4 + 3] = 330 * Math.min(1, Math.max(0, (edge - l.d) / 14)) + (orange(l.x, l.z) ? 1000 : 0); }
    { const n = life.body[0] > 1 ? 2 : 0.7; LAMPS.set([x - W.ox + Math.cos(h) * n, y + (n > 1 ? 0.75 : 0.95), z - W.oz + Math.sin(h) * n, own ? n > 1 ? 1000 : 700 : 0], 48); } LAMPS.set([Math.cos(h) * 0.996, -0.085, Math.sin(h) * 0.996, 0], 56);
    // the hired car's, high beam: it lights the road from behind you long before it is there
    const w = life.cars.find(c => c.wild && c.id !== 17); if (w) { const C = Math.cos(w.h), S = Math.sin(w.h), f = w.m.len / 2 + 0.1; LAMPS.set([w.x + C * f - W.ox, w.y + 0.85, w.z + S * f - W.oz, 1900], 52); LAMPS.set([C * 0.997, -0.03 + (w.lean ?? 0), S * 0.997, 0], 60); } else LAMPS[55] = 0;
    let n = 0; const A = this.at.array as Float32Array, C = this.col.array as Float32Array, put = (X: number, Y: number, Z: number, r: number, a: number, b: number, c: number) => { if (n >= Lamps.N) return; A.set([X - W.ox, Y, Z - W.oz, r], n * 4); C.set([a * night, b * night, c * night], n * 3); n++; };
    for (const c of life.cars) { const X = Math.cos(c.h), Z = Math.sin(c.h), f = c.m.len / 2, w = c.m.wide * 0.72, one = c.m.len < 2, up = c.m.len > 6 ? 0.95 : 0.78, back = one ? c.id % 4 === 1 ? 0.46 : 0.6 : c.m.len > 6 ? 1.25 : c.m.len > 3 ? 0.98 : 0.78; for (const s of one ? [0] : [-1, 1]) { put(c.x + X * f - Z * w * s, c.y + up + (one ? 0.15 : 0), c.z + Z * f + X * w * s, 0.42, 1.5, 1.3, 0.95); put(c.x - X * f - Z * w * s, c.y + back, c.z - Z * f + X * w * s, 0.2, 1.3, 0.05, 0.02); } }
    for (const g of life.glows) put(g[0], g[1], g[2], g[3], g[4], g[5], g[6]); W.boats.lamps(put); for (const l of L) orange(l.x, l.z) ? put(l.x, l.y - 0.05, l.z, 0.5, 1.8, 0.95, 0.3) : put(l.x, l.y - 0.05, l.z, 0.5, 1.6, 1.4, 1.1); this.signals(W, n, x, z, life, night);
  }
  /** The shine about a lit brake lamp or indicator, faint by day; written after the first `n`. */
  private signals(W: World, n: number, x: number, z: number, life: Life, night: number) {
    const A = this.at.array as Float32Array, C = this.col.array as Float32Array; for (const c of life.cars) { const l = life.lit(c); if (!l || Math.abs(c.x - x) + Math.abs(c.z - z) > 260) continue; const X = Math.cos(c.h), Z = Math.sin(c.h), len = c.m.len, one = len < 2, f = len / 2, w = one ? 0.1 : c.m.wide * 0.8, up = one ? c.id % 4 === 1 ? 0.46 : 0.6 : len > 6 ? 1.25 : len > 3 ? 0.98 : 0.78, k = 0.22 + 0.78 * night;
      const put = (u: number, s: number, y: number, r: number, a: number, b: number, d: number) => { if (n >= Lamps.N) return; A.set([c.x + X * u - Z * s - W.ox, c.y + y + u * (c.lean ?? 0), c.z + Z * u + X * s - W.oz, r], n * 4); C.set([a * k, b * k, d * k], n * 3); n++; }; if (l & BRAKE) for (const s of one ? [0] : [-w, w]) put(-f, s, up, one ? 0.2 : 0.3, 1.7, 0.06, 0.03); for (const [q, s] of [[LEFT, -w], [RIGHT, w]]) if (l & q) for (const u of [-f, f]) put(one && u > 0 ? 0.5 : u, one && u > 0 ? s * 1.9 : s, u > 0 ? one ? 0.95 : up - 0.15 : up - 0.05, one ? 0.13 : 0.2, 1.5, 0.6, 0.03); }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n; for (const a of [this.at, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
