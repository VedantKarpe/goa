// Building blocks: bags of faces per material, in metres, about the street's own corner (Church Square end).
import * as THREE from 'three';
import * as X from './tex';
import { LINE } from '../entities/rideFlag';

export const O: [number, number] = [8919.2, 7062.9];
export type V3 = [number, number, number];
export type C3 = [number, number, number];
export const hex = (h: number): C3 => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const mul = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k];

const L: { x: number; z: number; dx: number; dz: number; s: number; len: number }[] = []; let run = 0;
for (let i = 1; i < LINE.length; i++) { const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], len = Math.hypot(bx - ax, bz - az); L.push({ x: ax - O[0], z: az - O[1], dx: (bx - ax) / len, dz: (bz - az) / len, s: run, len }); run += len; }
export const LEN = run;
/** A point `s` metres down the road from Church Square, `q` metres to its north side (minus: south). */
export function P(s: number, q: number): { x: number; z: number; dx: number; dz: number } {
  let k = 0; while (k < L.length - 1 && s > L[k + 1].s) k++; const g = L[k], t = s - g.s;
  let dx = g.dx, dz = g.dz; const near = (a: number, b: typeof g | undefined) => { if (b && a < 4) { const w = 0.5 * (1 - a / 4); dx = dx * (1 - w) + b.dx * w; dz = dz * (1 - w) + b.dz * w; } }; near(t, L[k - 1]); near(g.len - t, L[k + 1]); const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  return { x: g.x + g.dx * t + dz * q, z: g.z + g.dz * t - dx * q, dx, dz };
}

export class Bag {
  P: number[] = []; N: number[] = []; C: number[] = []; U: number[] = [];
  /** A face by its corners as seen from outside: left foot, right foot, right head, left head. `k`: brightness at each corner. */
  quad(a: V3, b: V3, c: V3, d: V3, col: C3, uv?: number[], k?: number[]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz), U = uv ?? [0, 0, w, 0, w, h, 0, h], Q = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.P.push(...Q[i]); this.N.push(nx, ny, nz); const m = k ? k[i] : 1; this.C.push(col[0] * m, col[1] * m, col[2] * m); this.U.push(U[i * 2], U[i * 2 + 1]); }
  }
  geo(g0: THREE.BufferGeometry, col: C3, m?: THREE.Matrix4) { let g = g0.index ? g0.toNonIndexed() : g0; if (m) g = g.clone().applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color; for (let i = 0; i < p.count; i++) { this.P.push(p.getX(i), p.getY(i), p.getZ(i)); this.N.push(n.getX(i), n.getY(i), n.getZ(i)); this.U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); this.C.push(col[0] * (c ? c.getX(i) : 1), col[1] * (c ? c.getY(i) : 1), col[2] * (c ? c.getZ(i) : 1)); } }
  mesh(mat: THREE.Material): THREE.Mesh { const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('uv', f(this.U, 2)); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}

export type Mat = 'wall' | 'trim' | 'conc' | 'wood' | 'metal' | 'glass' | 'sign' | 'shop' | 'tile' | 'cloth' | 'paver' | 'slab' | 'road' | 'soil' | 'plastic' | 'paint' | 'lamp';
/** Rain stains, splashed feet and slow blotches, by where a point is in the street (so no two walls match). */
export function weathered(m: THREE.MeshStandardMaterial, code: string) {
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; varying vec3 vWN;
float jh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float jn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(jh(i), jh(i + vec2(1, 0)), f.x), mix(jh(i + vec2(0, 1)), jh(i + vec2(1, 1)), f.x), f.y); }
float jf(vec2 p) { return jn(p) * 0.5 + jn(p * 2.1 + 7.0) * 0.28 + jn(p * 4.3 + 3.0) * 0.15 + jn(p * 9.1) * 0.07; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + code); };
  m.customProgramCacheKey = () => 'june' + code.length; return m;
}
export function materials(): Record<Mat, THREE.MeshStandardMaterial> {
  const S = (s: X.Skin | null, o: THREE.MeshStandardMaterialParameters = {}, n = 1) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...(s ?? {}), ...(s ? { normalScale: new THREE.Vector2(n, n) } : {}), ...o });
  const pl = X.plaster(), wallCode = `{ float u = dot(vW.xz, normalize(vec2(-vWN.z, vWN.x) + vec2(1e-5, 0.0))); float up = abs(vWN.y); if (up < 0.5) { float st = jf(vec2(u * 2.6, vW.y * 0.16)) * 0.6 + jf(vec2(u * 9.0, vW.y * 0.3 + 9.0)) * 0.4; float run = smoothstep(0.52, 0.8, st) * 0.7; float bl = jf(vec2(u, vW.y) * 0.45);
      float foot = smoothstep(1.3, 0.0, vW.y + jn(vec2(u * 3.0, 1.0)) * 0.7); float uw = u + 0.22 * jf(vec2(u * 1.7, vW.y * 1.3)); float mon = smoothstep(0.46, 0.78, jf(vec2(u * 0.8, vW.y * 0.22 + 4.0))) * smoothstep(0.3, 0.8, jf(vec2(uw * 6.0, vW.y * 0.4))) * smoothstep(1.5, 4.5, vW.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.08, 0.07), mon * 0.6); diffuseColor.rgb *= 1.0 - 0.3 * run; diffuseColor.rgb *= 0.84 + 0.34 * bl; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.1), foot * 0.42); } else { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.095, 0.085), 0.35 + 0.3 * jf(vW.xz * 0.8)); } }`;
  const roadCode = `{ float b = jf(vW.xz * 0.22), c = jf(vW.xz * vec2(1.1, 1.1) + 20.0); vec2 al = normalize(vec2(-0.866, 0.5)); float q = dot(vW.xz, vec2(al.y, -al.x)), s = dot(vW.xz, al); float strip = jf(vec2(q * 1.4, s * 0.05)); diffuseColor.rgb *= (0.72 + 0.55 * b) * (0.88 + 0.24 * strip); float oil = smoothstep(0.62, 0.78, c) * 0.35; diffuseColor.rgb *= 1.0 - oil; roughnessFactor = clamp(roughnessFactor * 0.92 - oil * 0.45 - (b - 0.5) * 0.35 - 0.06, 0.38, 1.0);
      // cracks, some sealed with tar, and wheel tracks polished by traffic
      vec2 cp = vW.xz * 0.55 + 0.35 * vec2(jf(vW.xz * 1.7), jf(vW.xz * 1.7 + 40.0)); float cn = abs(jn(cp * 1.3) - 0.5), wide = max(fwidth(cn), 1e-4), zone = smoothstep(0.5, 0.6, jf(vW.xz * 0.13 + 60.0)); float crack = (1.0 - smoothstep(0.004, 0.004 + wide, cn)) * zone; float tn = abs(jf(vec2(q * 0.5, s * 0.11) + 90.0) - 0.5); float tar = 1.0 - smoothstep(0.0028, 0.0028 + fwidth(tn), tn); diffuseColor.rgb *= 1.0 - crack * 0.6 - tar * 0.3 * smoothstep(0.5, 0.62, jf(vW.xz * 0.09 + 5.0));
      float track = exp(-pow(abs(abs(q) - 1.0), 2.0) * 9.0) + exp(-pow(abs(abs(q) - 2.6), 2.0) * 9.0); roughnessFactor -= track * 0.12; diffuseColor.rgb *= 1.0 - track * 0.1;
      float dust = smoothstep(3.6, 5.2, abs(vUvR)) * (0.35 + 0.5 * c); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.165, 0.13), dust * 0.4); }`.replace('abs(vUvR)', 'abs(q + 0.0)');
  const sign = X.signSheet(), shop = X.shopSheet(), glass = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, metalness: 0, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.03 });
  return {
    wall: weathered(S(pl, {}, 1), wallCode), trim: weathered(S(pl, {}, 0.6), wallCode + ' '), conc: weathered(S(X.concrete(), {}, 1), wallCode + '  '), wood: S(null, { roughness: 0.55 }), metal: S(null, { roughness: 0.42, metalness: 0.75 }), glass: glass as unknown as THREE.MeshStandardMaterial,
    sign: S(null, { map: sign, roughness: 0.38, emissiveMap: sign, emissive: new THREE.Color(0.42, 0.39, 0.35), polygonOffset: true, polygonOffsetFactor: -1 }), shop: S(null, { map: shop, emissiveMap: shop, emissive: new THREE.Color(1.5, 1.12, 0.72), roughness: 0.8 }),
    tile: S(X.tiles(), { side: THREE.DoubleSide }, 1.3), cloth: S(null, { roughness: 0.92, side: THREE.DoubleSide }), paver: weathered(S(X.pavers(), {}, 1.1), '{ float b = jf(vW.xz * 0.5); diffuseColor.rgb *= 0.68 + 0.62 * b; }'), slab: weathered(S(X.slabs(), {}, 0.9), '{ float b = jf(vW.xz * 0.5); diffuseColor.rgb *= 0.7 + 0.58 * b;  }'), road: weathered(S(X.asphalt(), {}, 0.45), roadCode), soil: S(X.soil(), {}, 1), plastic: S(null, { roughness: 0.35 }), paint: weathered(S(null, { roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), '{ float w = jf(vW.xz * 3.1) * 0.6 + jn(vW.xz * 23.0) * 0.4; if (abs(vWN.y) > 0.5 && w > 0.66) discard; diffuseColor.rgb *= 0.6 + 0.6 * w; }'),
    lamp: S(null, { emissive: new THREE.Color(3, 2.6, 2), roughness: 0.4 }),
  };
}
export class Kit {
  bags = new Map<Mat, Bag>(); constructor(readonly m: Record<Mat, THREE.MeshStandardMaterial>) {}
  b(k: Mat): Bag { let b = this.bags.get(k); if (!b) this.bags.set(k, b = new Bag()); return b; }
  build(): THREE.Group { const g = new THREE.Group(); for (const [k, b] of this.bags) if (b.P.length) { const m = b.mesh(this.m[k]); m.name = k; if (k === 'paint' || k === 'road') m.castShadow = false; if (k === 'metal') m.userData.leafy = true; g.add(m); } return g; }
}
