// After dark: the light under the street lamps nearest you, your own headlamp, and the glow of every lamp and vehicle further off.
import * as THREE from 'three';
import { LAMPS } from './sky';
import type { World } from './world';
import type { Ride1 } from './life';

export class Lamps {
  private mesh: THREE.Mesh; private at: THREE.InstancedBufferAttribute; private col: THREE.InstancedBufferAttribute; private near: { x: number; y: number; z: number; d: number }[] = []; private wait = 0; static readonly N = 700;
  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = new THREE.InstancedBufferAttribute(new Float32Array(Lamps.N * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(Lamps.N * 3), 3); this.at.setUsage(THREE.DynamicDrawUsage); this.col.setUsage(THREE.DynamicDrawUsage); g.setAttribute('s', this.at); g.setAttribute('c', this.col); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, vertexShader: 'attribute vec4 s; attribute vec3 c; varying vec2 v; varying vec3 vC; void main() { v = position.xy; vec4 m = viewMatrix * vec4(s.xyz, 1.0); float d = -m.z; float r = s.w * (1.0 + d * 0.012); m.xyz *= 1.0 - min(0.5, 0.35 / max(d, 0.7)); m.xy += position.xy * r; vC = c * (1.0 - smoothstep(240.0, 420.0, d)); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 v; varying vec3 vC; void main() { float r = length(v); if (r > 1.0) discard; float a = pow(1.0 - r, 3.0) * 0.55 + smoothstep(0.22, 0.08, r) * 2.2; gl_FragColor = vec4(vC * a, 1.0); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.visible = false; this.mesh.userData.noAO = true; scene.add(this.mesh);
  }
  update(W: World, night: number, x: number, y: number, z: number, h: number, cars: Ride1[], own: boolean) {
    const on = night > 0.03; this.mesh.visible = on; if (!on) { LAMPS.fill(0); return; } const fx = x + Math.cos(h) * 26, fz = z + Math.sin(h) * 26;
    if (--this.wait < 0) { this.wait = 6; this.near = []; for (const c of W.cells.values()) for (let i = 0; i < c.lamps.length; i += 3) { const d = Math.hypot(c.lamps[i] - fx, c.lamps[i + 2] - fz); if (d < 400) this.near.push({ x: c.lamps[i], y: c.lamps[i + 1], z: c.lamps[i + 2], d }); } this.near.sort((a, b) => a.d - b.d); }
    const L = this.near, edge = L[12]?.d ?? 90; for (let i = 0; i < 12; i++) { const l = L[i]; if (!l) { LAMPS[i * 4 + 3] = 0; continue; } LAMPS[i * 4] = l.x - W.ox; LAMPS[i * 4 + 1] = l.y; LAMPS[i * 4 + 2] = l.z - W.oz; LAMPS[i * 4 + 3] = 330 * Math.min(1, Math.max(0, (edge - l.d) / 14)); }
    LAMPS.set([x - W.ox + Math.cos(h) * 0.7, y + 0.95, z - W.oz + Math.sin(h) * 0.7, own ? 260 : 0, Math.cos(h) * 0.985, -0.13, Math.sin(h) * 0.985, 0], 48);
    let n = 0; const A = this.at.array as Float32Array, C = this.col.array as Float32Array, put = (X: number, Y: number, Z: number, r: number, a: number, b: number, c: number) => { if (n >= Lamps.N) return; A.set([X - W.ox, Y, Z - W.oz, r], n * 4); C.set([a * night, b * night, c * night], n * 3); n++; };
    for (const c of cars) { const X = Math.cos(c.h), Z = Math.sin(c.h), f = c.m.len / 2, w = c.m.wide * 0.72, one = c.m.len < 2, up = c.m.len > 6 ? 0.95 : 0.78; for (const s of one ? [0] : [-1, 1]) { put(c.x + X * f - Z * w * s, c.y + up + (one ? 0.15 : 0), c.z + Z * f + X * w * s, 0.42, 1.5, 1.3, 0.95); put(c.x - X * f - Z * w * s, c.y + up, c.z - Z * f + X * w * s, 0.2, 1.3, 0.05, 0.02); } }
    for (const l of L) put(l.x, l.y - 0.05, l.z, 0.5, 1.7, 1.15, 0.6); (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n; for (const a of [this.at, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
