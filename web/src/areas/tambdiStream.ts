// The stream beside the Mahadev temple of Tambdi Surla: shallow, clear and brown over cobbles, between banks of grey stones,
// under the trees. The map's river tiles are 20 m wide; this lies over them along the river's own line (OpenStreetMap)
// for the stretch round the temple, and fades into them at both ends.
import * as THREE from 'three';
import type { Ground, PanjimData } from '../world/data';
import type { TambdiSurla } from './tambdiSurlaSpot';
import { waterTime } from '../world/terrain';
import { shrubGeo } from '../world/trees';
import { LIGHT } from '../world/look';

const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const HALF = 17, REACH = 300;

/** The river's line round the temple, a point every 2.5 m, its corners rounded. */
function lineOf(d: PanjimData, t: TambdiSurla): [number, number][] {
  let best: [number, number][] = [], bd = 260;
  for (const f of d.brook ?? []) {
    const p: [number, number][] = []; for (let i = 0; i + 1 < f.length; i += 2) p.push([f[i] * 20, f[i + 1] * 20]);
    const m = Math.min(...p.map(q => Math.hypot(q[0] - t.x, q[1] - t.z))); if (m < bd) { bd = m; best = p; }
  }
  let out: [number, number][] = [];
  for (let i = 1; i < best.length; i++) { const [a, b] = [best[i - 1], best[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  for (let r = 0; r < 30; r++) out = out.map((q, i) => i && i + 1 < out.length ? [(out[i - 1][0] + 2 * q[0] + out[i + 1][0]) / 4, (out[i - 1][1] + 2 * q[1] + out[i + 1][1]) / 4] : q);
  const near = out.map((q, i) => Math.hypot(q[0] - t.x, q[1] - t.z) < REACH ? i : -1).filter(i => i >= 0); return near.length ? out.slice(near[0], near[near.length - 1] + 1) : [];
}

const NOISE = `float sh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }
// rounded stones lying loose: how much of a stone is here (0 between them, 1 on top of it), and the stone's own number
vec2 cobble(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 0.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(sh(i + g), sh(i + g + 57.0)) * 0.8 + 0.1, r = g + o - f; float n = sh(i + g + 91.0), an = n * 6.28; r = vec2(r.x * cos(an) - r.y * sin(an), r.x * sin(an) + r.y * cos(an)) * vec2(1.0, 1.25 + 0.5 * n); float R = 0.36 + 0.26 * sh(i + g + 11.0), d = 1.0 - dot(r, r) / (R * R); if (d > a) { a = d; id = n; } }
  return vec2(sqrt(a), id); }
`;

export function stream(d: PanjimData, g: Ground, t: TambdiSurla): THREE.Group | null {
  const L = lineOf(d, t); if (L.length < 8) return null;
  if (g.heightAt(...L[0]) < g.heightAt(...L[L.length - 1])) L.reverse();   // (down the stream)
  const group = new THREE.Group(); group.name = 'tambdi surla stream';
  const N = L.length, X = [-HALF, -14, -11, -8.5, -6.5, -4.5, -2.5, 0, 2.5, 4.5, 6.5, 8.5, 11, 14, HALF], K = X.length, nor = L.map((_, i) => { const a = L[Math.max(0, i - 2)], b = L[Math.min(N - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  // the water's level: the ground along its middle, never rising on the way down
  let lev = L.map(([x, z], i) => Math.max(g.heightAt(x, z), g.heightAt(x + nor[i][0] * 4, z + nor[i][1] * 4), g.heightAt(x - nor[i][0] * 4, z - nor[i][1] * 4)) + 0.12);
  for (let r = 0; r < 12; r++) lev = lev.map((v, i) => i && i + 1 < N ? (lev[i - 1] + v + lev[i + 1]) / 3 : v);
  const mid = (i: number) => 2.2 * Math.sin(i * 0.071) + 1.2 * Math.sin(i * 0.19 + 1), wide = (i: number) => 3.9 + 1.3 * Math.sin(i * 0.11 + 2) + 0.7 * Math.sin(i * 0.31);
  const P: number[] = [], A: number[] = [], B: number[] = [], I: number[] = [];
  L.forEach(([x, z], i) => X.forEach((q, k) => {
    const px = x + nor[i][0] * q, pz = z + nor[i][1] * q, off = Math.abs(q - mid(i)) - wide(i), bar = Math.max(0, Math.min(1, off / 3)) * (0.18 + 0.35 * hsh(Math.floor(i / 3) + k * 9.7));
    const edge = Math.min(1, (HALF - Math.abs(q)) / 5), h = g.heightAt(px, pz) + 0.07; P.push(px, Math.max(h, (lev[i] + bar) * edge + h * (1 - edge)), pz);
    A.push(i * 2.5, q, off); B.push(Math.min(1, i / 10, (N - 1 - i) / 10)); if (i && k) { const v = i * K + k; I.push(v - K - 1, v - K, v - 1, v - 1, v - K, v); }
  }));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.Float32BufferAttribute(A, 3)); geo.setAttribute('aE', new THREE.Float32BufferAttribute(B, 1)); geo.setIndex(I); geo.computeVertexNormals();
  if (geo.attributes.normal.getY(K * 4 + 7) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; geo.setIndex(I); geo.computeVertexNormals(); }
  const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'attribute vec3 aS; attribute float aE; varying vec3 vS; varying float vE; varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS = aS; vE = aE; vP = position;');
    sh.fragmentShader = 'uniform float uTime; varying vec3 vS; varying float vE; varying vec3 vP;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vP.xz; float px = length(fwidth(q)), nr = 1.0 - smoothstep(0.05, 0.3, px), md = 1.0 - smoothstep(0.3, 1.2, px);
      float off = vS.z + (sn(q * 0.35) - 0.5) * 3.0 + (sn(q * 1.3) - 0.5) * 1.2;                       // metres out from the water's edge
      vec2 c1 = cobble(q * 1.7), c2 = cobble(q * 4.6 + 7.0), c3 = cobble(q * 12.0 + 3.0); bool b1 = c1.x > 0.25 && c1.y < 0.45 + 0.4 * sn(q * 0.4), b2 = c2.x > 0.15; vec2 c = b1 ? vec2(c1.x, c1.y / 0.7) : b2 ? c2 : vec2(c3.x * 0.55, c3.y);   // big stones on smaller ones on gravel
      float dome = smoothstep(0.0, 0.85, c.x), tone = mix(0.8, 0.70 + 0.48 * c.y + 0.25 * (sn(q * 21.0) - 0.5) * nr, md);
      vec3 dry = mix(vec3(0.20, 0.19, 0.175), vec3(0.27, 0.235, 0.19), sn(q * 0.9)) * tone * mix(0.85, 0.46 + 0.56 * dome, nr);   // grey and brown stones
      vec3 litter = mix(vec3(0.085, 0.062, 0.034), vec3(0.15, 0.10, 0.05), sn(q * 2.3)) * (0.75 + 0.5 * mix(0.5, sn(q * 11.0), nr));     // the bank: leaf litter and earth
      vec3 land = mix(dry, litter, smoothstep(3.0, 6.0, off + (sn(q * 0.8 + 5.0) - 0.5) * 3.0));
      land *= mix(0.45, 1.0, smoothstep(0.0, 0.7, off));                                                // wet where the water laps
      float deep = smoothstep(0.0, 4.2, -off), s = vS.x, x = vS.y;
      vec3 bed = mix(vec3(0.150, 0.105, 0.048), vec3(0.080, 0.070, 0.040), sn(q * 0.5)) * tone * mix(0.85, 0.55 + 0.5 * dome, nr);
      vec3 wat = mix(bed, vec3(0.022, 0.034, 0.022), deep * 0.8);
      vec2 f = vec2(x * 1.3 + (sn(q * 0.7) - 0.5) * 1.5, s * 0.42 - uTime * 0.55); float r1 = sn(f * 1.6), r2 = sn(f * 4.1 + 9.0);
      vec3 vd = normalize(cameraPosition - vP); float fr = pow(1.0 - clamp(vd.y + (r1 - 0.5) * 0.22 * md, 0.0, 1.0), 3.0);
      vec3 sky = mix(vec3(0.045, 0.075, 0.030), vec3(0.33, 0.36, 0.33), smoothstep(0.48, 0.80, sn(vec2(x * 0.22, s * 0.10) + (r1 - 0.5) * 0.5) ));   // the trees over it, and the sky between them
      wat = mix(wat, sky, 0.06 + 0.55 * fr);
      float riffle = smoothstep(0.55, 0.75, sn(vec2(s * 0.055, 3.0))) * smoothstep(0.56, 0.86, r1 * 0.5 + r2 * 0.5) * (0.5 + 0.5 * sn(q * 9.0)) * md;   // where it runs over a shallow bar
      wat = mix(wat, vec3(0.55, 0.58, 0.56), riffle * 0.5); wat *= 0.88 + 0.24 * r2;
      float w = 1.0 - smoothstep(-0.12, 0.10, off); w *= 1.0 - 0.95 * md * smoothstep(1.4, 0.2, -off) * (b1 ? 1.0 : 0.0) * smoothstep(0.35, 0.55, c1.x);   // stones breaking the edge
      diffuseColor.rgb = mix(land, wat, w);
      diffuseColor.a = vE * (1.0 - smoothstep(12.5, 16.5, abs(x) + (sn(q * 0.5 + 20.0) - 0.5) * 3.0));`);
  };
  mat.customProgramCacheKey = () => 'tambdi-stream';
  const bed = new THREE.Mesh(geo, mat); bed.name = 'stream bed'; bed.receiveShadow = true; bed.renderOrder = 1; group.add(bed);

  // the bigger stones, rounded by the monsoon floods, in the water and along it
  const stoneOf = (seed: number) => { const q = new THREE.IcosahedronGeometry(1, 2), p = q.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.16 * Math.sin(v.x * 2.3 + seed) + 0.13 * Math.sin(v.y * 3.1 + seed * 2) + 0.12 * Math.sin(v.z * 2.7 + seed * 3); p.setXYZ(i, v.x * k, Math.max(-0.5, Math.min(0.62, v.y * k)), v.z * k); } q.deleteAttribute('uv'); q.computeVertexNormals(); return q; };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), sm = new THREE.MeshLambertMaterial({ color: 0xffffff });
  sm.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vP; varying float vY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = (instanceMatrix * vec4(position, 1.0)).xyz; vY = position.y;'); sh.fragmentShader = 'varying vec3 vP; varying float vY;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n vec2 q = vP.xz + vP.y * vec2(0.7, 0.5); float nr = 1.0 - smoothstep(0.03, 0.2, length(fwidth(vP))); diffuseColor.rgb *= (0.7 + 0.5 * sn(q * 1.7)) * (1.0 + nr * (0.5 * sn(q * 13.0) + 0.3 * sn(q * 37.0) - 0.4)) * mix(0.4, 1.0, smoothstep(-0.12, 0.22, vY)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.085, 0.025), smoothstep(0.62, 0.8, sn(q * 1.1 + 40.0)) * 0.5);'); };
  sm.customProgramCacheKey = () => 'tambdi-stones';
  for (let v = 0; v < 3; v++) {
    const n = Math.round(N * (LIGHT ? 0.6 : 1.1)), im = new THREE.InstancedMesh(stoneOf(v * 2.7 + 1), sm, n);
    for (let j = 0; j < n; j++) {
      const e = j * 3.17 + v * 101, i = Math.min(N - 1, Math.floor(hsh(e) * N)), side = hsh(e + 1) < 0.5 ? -1 : 1, off = -2.6 + 7.0 * hsh(e + 2) * hsh(e + 6) * 1.4, q = mid(i) + side * (wide(i) + off), big = hsh(e + 3), s = 0.16 + 0.42 * big * big + (big > 0.94 ? 0.7 : 0);
      const x = L[i][0] + nor[i][0] * q + hsh(e + 7), z = L[i][1] + nor[i][1] * q + hsh(e + 8), y = Math.max(lev[i] + (off > 0 ? Math.min(0.3, off * 0.1) : 0), g.heightAt(x, z)) + 0.06 * s;
      im.setMatrixAt(j, M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(up, hsh(e + 4) * 6.28), new THREE.Vector3(s * (0.85 + 0.4 * hsh(e + 5)), s * 0.8, s))); const k = 0.14 + 0.14 * hsh(e + 9); im.setColorAt(j, c.setRGB(k * 0.94, k, k * (0.84 + 0.10 * hsh(e + 10))));
    }
    im.name = 'stream stones'; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // and the small ones, a scatter of them everywhere along the water
  {
    const n = Math.round(N * (LIGHT ? 1.5 : 3.2)), q = new THREE.IcosahedronGeometry(1, 1), im = new THREE.InstancedMesh(q, sm, n); q.deleteAttribute('uv');
    for (let j = 0; j < n; j++) { const e = j * 1.93 + 900, i = Math.min(N - 1, Math.floor(hsh(e) * N)), o = -1.2 + 6 * hsh(e + 1) * hsh(e + 2), a = mid(i) + (hsh(e + 3) < 0.5 ? -1 : 1) * (wide(i) + o), x = L[i][0] + nor[i][0] * a + hsh(e + 4) * 2, z = L[i][1] + nor[i][1] * a + hsh(e + 5) * 2, s = 0.07 + 0.15 * hsh(e + 6) ** 2, k = 0.13 + 0.17 * hsh(e + 7);
      im.setMatrixAt(j, M.compose(new THREE.Vector3(x, Math.max(lev[i] + (o > 0 ? Math.min(0.3, o * 0.1) : 0), g.heightAt(x, z) + 0.07) + s * 0.15, z), Q.setFromAxisAngle(up, hsh(e + 8) * 6.28), new THREE.Vector3(s * 1.3, s * 0.6, s))); im.setColorAt(j, c.setRGB(k * 0.96, k, k * 0.88)); }
    im.name = 'stream pebbles'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // bushes leaning in along both banks
  {
    const n = Math.round(N * (LIGHT ? 0.5 : 0.9)), im = new THREE.InstancedMesh(shrubGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), n);
    for (let j = 0; j < n; j++) { const e = j * 2.71 + 500, i = Math.min(N - 1, Math.floor((j + hsh(e)) / n * N)), q = (hsh(e + 1) < 0.5 ? -1 : 1) * (11.5 + 5 * hsh(e + 2)), x = L[i][0] + nor[i][0] * q, z = L[i][1] + nor[i][1] * q, s = 0.6 + 0.9 * hsh(e + 3), k = hsh(e + 5);
      im.setMatrixAt(j, M.compose(new THREE.Vector3(x, g.heightAt(x, z) - 0.2 * s, z), Q.setFromAxisAngle(up, hsh(e + 4) * 6.28), new THREE.Vector3(s, s * (0.8 + 0.4 * k), s))); im.setColorAt(j, c.setRGB(0.95 + 0.6 * k, 1.05 + 0.4 * k, 0.7)); }
    im.name = 'stream bushes'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  return group;
}
