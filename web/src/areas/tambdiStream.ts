// The stream beside the Mahadev temple of Tambdi Surla: shallow, clear and brown over cobbles, between banks of grey stones,
// under the trees. The map's river tiles are 20 m wide; this lies over them along the river's own line (OpenStreetMap)
// for the stretch round the temple, and fades into them at both ends.
import * as THREE from 'three';
import type { Ground, PanjimData } from '../world/data';
import { brookLine, brookMid, brookWide, inCompound, onWay, type TambdiSurla } from './tambdiSurlaSpot';
import { waterTime } from '../world/terrain';
import { floorPlant, forestMaterial } from '../world/forestTree';
import { LIGHT } from '../world/look';
import { GRAIN, STONE_GREY, block, grainTexture } from '../world/ghatStone';

const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const HALF = 17;

const NOISE = `float sh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
uniform highp sampler2D uGrain; float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(uGrain, (i + f + 0.5) / 256.0, 0.0).r; }   // (world/ghatStone.ts)
// rounded stones lying loose: how much of a stone is here (0 between them, 1 on top of it), and the stone's own number
vec2 cobble(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 0.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(sh(i + g), sh(i + g + 57.0)) * 0.8 + 0.1, r = g + o - f; float n = sh(i + g + 91.0), an = n * 6.28; r = vec2(r.x * cos(an) - r.y * sin(an), r.x * sin(an) + r.y * cos(an)) * vec2(1.0, 1.25 + 0.5 * n); float R = 0.36 + 0.26 * sh(i + g + 11.0), d = 1.0 - dot(r, r) / (R * R); if (d > a) { a = d; id = n; } }
  return vec2(sqrt(a), id); }
`;

export function stream(d: PanjimData, g: Ground, t: TambdiSurla): THREE.Group | null {
  const L = brookLine(d, t).slice(); if (L.length < 8) return null;
  const back = g.heightAt(...L[0]) < g.heightAt(...L[L.length - 1]); if (back) L.reverse();   // (down the stream)
  const group = new THREE.Group(); group.name = 'tambdi surla stream';
  const N = L.length, X = [-HALF, -14, -11, -8.5, -6.5, -4.5, -2.5, 0, 2.5, 4.5, 6.5, 8.5, 11, 14, HALF], K = X.length, nor = L.map((_, i) => { const a = L[Math.max(0, i - 2)], b = L[Math.min(N - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  // the water's level: the ground along its middle, never rising on the way down
  let lev = L.map(([x, z], i) => Math.max(g.heightAt(x, z), g.heightAt(x + nor[i][0] * 4, z + nor[i][1] * 4), g.heightAt(x - nor[i][0] * 4, z - nor[i][1] * 4)) + 0.12);
  for (let r = 0; r < 12; r++) lev = lev.map((v, i) => i && i + 1 < N ? (lev[i - 1] + v + lev[i + 1]) / 3 : v);
  const mid = (i: number) => back ? -brookMid(N - 1 - i) : brookMid(i), wide = (i: number) => brookWide(back ? N - 1 - i : i);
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
    sh.uniforms.uTime = waterTime; sh.uniforms.uGrain = { value: grainTexture() };
    sh.vertexShader = 'attribute vec3 aS; attribute float aE; varying vec3 vS; varying float vE; varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS = aS; vE = aE; vP = position;');
    sh.fragmentShader = 'uniform float uTime; varying vec3 vS; varying float vE; varying vec3 vP;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vP.xz; { float in0 = smoothstep(0.3, -0.6, vS.z); q += in0 * 0.07 * (vec2(sn(vP.xz * 2.6 - uTime * 0.7), sn(vP.zx * 2.6 + 9.0 - uTime * 0.6)) - 0.5); } float px = length(fwidth(q)), nr = 1.0 - smoothstep(0.05, 0.3, px), md = 1.0 - smoothstep(0.3, 1.2, px);
      float off = vS.z + (sn(q * 0.35) - 0.5) * 3.0 + (sn(q * 1.3) - 0.5) * 1.2;                       // metres out from the water's edge
      vec2 c1 = cobble(q * 1.7), c2 = cobble(q * 4.6 + 7.0), c3 = cobble(q * 12.0 + 3.0); bool b1 = c1.x > 0.25 && c1.y < (vS.z < 0.0 ? 0.16 : 0.34) + 0.3 * sn(q * 0.4), b2 = c2.x > 0.15; vec2 c = b1 ? vec2(c1.x, c1.y / 0.7) : b2 ? c2 : vec2(c3.x * 0.75, c3.y);   // big stones on smaller ones on gravel
      float dome = smoothstep(0.0, 0.6, c.x), tone = mix(0.85, 0.62 + 0.62 * c.y + 0.35 * (sn(q * 21.0) - 0.5) * nr, md);
      vec3 dry = mix(vec3(0.225, 0.200, 0.160), vec3(0.265, 0.205, 0.135), sn(q * 0.9)) * tone * mix(0.88, 0.68 + 0.34 * dome, nr);   // grey and brown stones
      dry = mix(dry, vec3(0.13, 0.088, 0.045) * (0.7 + 0.6 * sn(q * 13.0)), smoothstep(0.50, 0.68, sn(q * 1.1 + 40.0) + 0.16 * sn(q * 7.0)));   // leaves and silt lying among them
      vec3 litter = mix(vec3(0.085, 0.062, 0.034), vec3(0.15, 0.10, 0.05), sn(q * 2.3)) * (0.62 + 0.5 * mix(0.5, sn(q * vec2(9.0, 13.0)), md) + 0.75 * mix(0.35, smoothstep(0.35, 0.8, sn(q.yx * vec2(23.0, 31.0) + 5.0)), nr));     // the bank: leaf litter and earth
      vec3 land = mix(dry, litter, smoothstep(1.0, 3.6, off + (sn(q * 0.55 + 5.0) - 0.5) * 4.0));
      land *= mix(0.55, 1.0, smoothstep(0.0, 0.7, off));                                                // wet where the water laps
      float deep = smoothstep(0.0, 4.2, -off), s = vS.x, x = vS.y;
      vec3 bed = mix(vec3(0.215, 0.140, 0.055), vec3(0.120, 0.098, 0.048), sn(q * 0.5)) * mix(vec3(1.0), vec3(0.62, 0.78, 1.15), step(0.72, c.y) * 0.8) * mix(vec3(1.0), vec3(1.25, 0.92, 0.62), step(c.y, 0.2) * 0.7) * tone * mix(0.88, 0.70 + 0.34 * dome, nr);
      vec3 wat = mix(bed, vec3(0.030, 0.036, 0.018), deep * 0.72);
      vec2 f = vec2(x * 1.3 + (sn(q * 0.7) - 0.5) * 1.5, s * 0.42 - uTime * 0.55); float r1 = sn(f * 1.6), r2 = sn(f * 4.1 + 9.0);
      vec3 vd = normalize(cameraPosition - vP); float fr = pow(1.0 - clamp(vd.y + (r1 - 0.5) * 0.22 * md, 0.0, 1.0), 3.0);
      vec2 rq = normalize(vd.xz + vec2(1e-4, 0.0)) * 7.0 + vP.xz * 0.11 + (vec2(r1, r2) - 0.5) * vec2(0.55, 0.40) * md; float gap = smoothstep(0.52, 0.80, sn(rq) * 0.62 + sn(rq * vec2(2.7, 1.6) + 7.0) * 0.38);
      vec3 sky = mix(mix(vec3(0.022, 0.034, 0.014), vec3(0.060, 0.085, 0.030), sn(rq * 1.9 + 3.0)), vec3(0.34, 0.37, 0.32), gap * mix(0.6, 0.25 + 0.75 * smoothstep(0.25, 0.75, r2 * 0.6 + sn(f * vec2(9.0, 5.0)) * 0.4), md));   // the trees over it standing on their heads in the water, long and trembling, and the sky between them
      wat = mix(wat, sky, 0.10 + 0.78 * smoothstep(0.02, 0.62, fr));
      float riffle = smoothstep(0.55, 0.75, sn(vec2(s * 0.055, 3.0))) * smoothstep(0.56, 0.86, r1 * 0.5 + r2 * 0.5) * (0.5 + 0.5 * sn(q * 9.0)) * md;   // where it runs over a shallow bar
      wat = mix(wat, vec3(0.55, 0.58, 0.56), riffle * 0.34); wat *= 0.88 + 0.24 * r2;
      float w = 1.0 - smoothstep(-0.12, 0.10, off); w *= 1.0 - 0.95 * md * smoothstep(1.4, 0.2, -off) * (b1 ? 1.0 : 0.0) * smoothstep(0.35, 0.55, c1.x);   // stones breaking the edge
      diffuseColor.rgb = mix(land, wat, w);
      diffuseColor.a = vE * (1.0 - smoothstep(12.5, 16.5, abs(x) + (sn(q * 0.5 + 20.0) - 0.5) * 3.0));`);
  };
  { const had = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { had.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', STONE_GREY('0.7')); }; }
  mat.customProgramCacheKey = () => 'tambdi-stream5';
  const bed = new THREE.Mesh(geo, mat); bed.name = 'stream bed'; bed.receiveShadow = true; bed.renderOrder = 1; group.add(bed);

  // the bigger stones, rounded by the monsoon floods, lying in heaps in the water's edge and out into it, single ones between
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), tip = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), sm = new THREE.MeshLambertMaterial({ color: 0xffffff });
  sm.onBeforeCompile = sh => { sh.uniforms.uGrain = { value: grainTexture() }; sh.vertexShader = 'varying vec3 vP; varying float vY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = (instanceMatrix * vec4(position, 1.0)).xyz; vY = vP.y - instanceMatrix[3].y;'); sh.fragmentShader = 'varying vec3 vP; varying float vY;\n' + GRAIN + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float nr = 1.0 - smoothstep(0.006, 0.05, length(fwidth(vP))), a = n3(vP * 1.9), b = n3(vP * 6.3 + 9.0); diffuseColor.rgb *= (0.62 + 0.5 * a + 0.36 * b) * (1.0 + nr * ((n3(vP * 24.0) - 0.5) * 0.7 + (n3(vP * 61.0) - 0.5) * 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.27, 0.24), smoothstep(0.62, 0.78, n3(vP * 2.6 + 11.0) + 0.2 * (b - 0.5)) * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.02), smoothstep(0.60, 0.80, n3(vP * 1.2 + 40.0)) * 0.5);
    diffuseColor.rgb *= mix(0.32, 1.0, smoothstep(0.02, 0.13, vY + (b - 0.5) * 0.07));`).replace('#include <opaque_fragment>', STONE_GREY()); };   // (dark up to where the water wets them)
  sm.customProgramCacheKey = () => 'tambdi-stones3';
  const heap = (k: number): [number, number] => [Math.floor((k + 0.15 + 0.7 * hsh(k * 5.3)) / 0.16), hsh(k * 7.9) < 0.5 ? -1 : 1], heaps = Math.floor(N * 0.16);
  for (let v = 0; v < 4; v++) {
    const n = Math.round(N * (LIGHT ? 1.6 : 4.5)), large: [THREE.Matrix4, THREE.Color][] = [], small: typeof large = [];   // (only the large ones finely cut and casting a shadow)
    for (let j = 0; j < n; j++) {
      const e = j * 3.17 + v * 101, lone = hsh(e + 12) < 0.3, [hi, hs] = heap(Math.floor(hsh(e) * heaps)), i = Math.max(1, Math.min(N - 2, lone ? Math.floor(hsh(e + 13) * N) : hi + Math.round((hsh(e + 1) + hsh(e + 14) - 1) * 4))), side = lone ? hsh(e + 1) < 0.5 ? -1 : 1 : hs, off = lone ? -3.2 + 5.5 * hsh(e + 2) : -2.4 + 4.6 * (hsh(e + 2) + hsh(e + 6)) / 2, q = mid(i) + side * (wide(i) + off), big = hsh(e + 3), s = 0.13 + 0.40 * big * big + (big > 0.975 ? 0.30 : 0), k = 0.12 + 0.17 * hsh(e + 9);
      const x = L[i][0] + nor[i][0] * q + (hsh(e + 7) - 0.5) * 2, z = L[i][1] + nor[i][1] * q + (hsh(e + 8) - 0.5) * 2, y = Math.max(lev[i] + (off > 0 ? Math.min(0.3, off * 0.1) : 0), g.heightAt(x, z) + 0.05) + 0.22 * s;
      (s > 0.28 ? large : small).push([M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(tip.set((hsh(e + 15) - 0.5) * 0.6, hsh(e + 4) * 6.28, (hsh(e + 16) - 0.5) * 0.6)), new THREE.Vector3(s * (0.95 + 0.6 * hsh(e + 5)), s * (0.55 + 0.3 * hsh(e + 11)), s)).clone(), new THREE.Color().setRGB(k, k * 0.985, k * (0.90 + 0.08 * hsh(e + 10)))]);
    }
    for (const set of [large, small]) { const im = new THREE.InstancedMesh(block(310 + v * 7, LIGHT || set === small ? 1 : 2), sm, set.length); set.forEach(([m, col], j) => { im.setMatrixAt(j, m); im.setColorAt(j, col); }); im.name = 'stream stones'; im.castShadow = set === large; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); }
  }
  // and the small ones, a scatter of them everywhere along the water
  {
    const n = Math.round(N * (LIGHT ? 3 : 8)), q = new THREE.IcosahedronGeometry(1, 1), im = new THREE.InstancedMesh(q, sm, n); q.deleteAttribute('uv');
    for (let j = 0; j < n; j++) { const e = j * 1.93 + 900, i = Math.min(N - 1, Math.floor(hsh(e) * N)), o = -1.4 + 4.6 * hsh(e + 1) * hsh(e + 2), a = mid(i) + (hsh(e + 3) < 0.5 ? -1 : 1) * (wide(i) + o), x = L[i][0] + nor[i][0] * a + hsh(e + 4) * 2, z = L[i][1] + nor[i][1] * a + hsh(e + 5) * 2, s = 0.07 + 0.15 * hsh(e + 6) ** 2, k = 0.13 + 0.17 * hsh(e + 7);
      im.setMatrixAt(j, M.compose(new THREE.Vector3(x, Math.max(lev[i] + (o > 0 ? Math.min(0.3, o * 0.1) : 0), g.heightAt(x, z) + 0.07) + s * 0.15, z), Q.setFromAxisAngle(up, hsh(e + 8) * 6.28), new THREE.Vector3(s * 1.3, s * 0.6, s))); im.setColorAt(j, c.setRGB(k * 1.04, k, k * 0.8)); }
    im.name = 'stream pebbles'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // willow-leaved bushes standing on the bars, in the water's edge
  {
    const n = LIGHT ? 26 : 60, im = new THREE.InstancedMesh(floorPlant(1, 91, 1.1), forestMaterial(), n);
    for (let j = 0; j < n; j++) { const e = j * 4.37 + 1300, i = Math.min(N - 1, Math.floor((Math.floor(j / 3) + 0.2 + 0.05 * hsh(e)) / (n / 3) * N) + j % 3), side = hsh(Math.floor(j / 3) * 9.1) < 0.5 ? -1 : 1, q = mid(i) + side * (wide(i) - 0.7 + 1.4 * hsh(e + 1)), x = L[i][0] + nor[i][0] * q, z = L[i][1] + nor[i][1] * q, s = 0.55 + 0.55 * hsh(e + 3), k = hsh(e + 5);
      im.setMatrixAt(j, M.compose(new THREE.Vector3(x, Math.max(lev[i], g.heightAt(x, z)) - 0.08, z), Q.setFromAxisAngle(up, hsh(e + 4) * 6.28), new THREE.Vector3(s, s * (0.8 + 0.4 * k), s))); im.setColorAt(j, c.setRGB(0.85 + 0.4 * k, 0.9 + 0.35 * k, 0.6)); }
    im.name = 'stream reeds'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // and the green wall along both banks: bushes and saplings from the ground up, leaning in over the stones
  for (let v = 0; v < 3; v++) {
    const n = Math.round(N * (LIGHT ? 1.0 : 2.4)), list: [THREE.Matrix4, number][] = [];
    for (let j = 0; j < n; j++) { const e = j * 2.71 + 500 + v * 333, i = Math.min(N - 1, Math.floor((j + hsh(e)) / n * N)), out = 2.2 + 7.0 * hsh(e + 2) ** 1.4, q = (hsh(e + 1) < 0.5 ? -1 : 1) * (wide(i) + out) + mid(i), x = L[i][0] + nor[i][0] * q, z = L[i][1] + nor[i][1] * q, s = (1.1 + 2.2 * hsh(e + 3) ** 1.3) * Math.min(1, 0.45 + out / 5), k = hsh(e + 5);
      if (inCompound(t, x, z, 3) || onWay(t, x, z, 4)) continue; list.push([new THREE.Matrix4().compose(new THREE.Vector3(x, g.heightAt(x, z) - 0.15 * s, z), Q.setFromAxisAngle(up, hsh(e + 4) * 6.28), new THREE.Vector3(s, s * (0.9 + 0.7 * k), s)), k]); }
    const im = new THREE.InstancedMesh(floorPlant(LIGHT || v === 2 ? 1 : 0, 77 + v * 6, 1.4 + 0.5 * v), forestMaterial(), list.length);
    list.forEach(([m, k], j) => { im.setMatrixAt(j, m); im.setColorAt(j, c.setRGB(0.55 + 0.55 * k, 0.60 + 0.36 * k, 0.50)); });
    im.name = 'stream bushes'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  return group;
}
