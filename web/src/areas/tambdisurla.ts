// Tambdi Surla: the Mahadev temple (Kadamba, 13th century by the Archaeological Survey's boards there), Goa's oldest
// temple still standing, deep in the Bhagwan Mahavir sanctuary. The temple is its own Blender model
// (assets/structures/tambdi-surla-mahadev, loaded only when you come near), its grain, lichen and streaks drawn here; and
// here is its garden: the granite posts and iron rails, the clipped, rolling hedges round the paving, the red crotons, the
// three hero stones in their bed, the stony stream beside it, and the people who are there most days.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';
import { tambdiSurlaAt, templeModel, inCompound, onWay, TS_AXIS, TS_GATE } from './tambdiSurlaSpot';
import { loadModel } from '../world/models';
import { floorPlant, forestMaterial } from '../world/forestTree';
import { stream } from './tambdiStream';
import { pathIn } from './tambdiPath';
import { LIGHT } from '../world/look';

const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const NOISE = `float th(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float tn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(th(i), th(i + vec2(1, 0)), f.x), mix(th(i + vec2(0, 1)), th(i + vec2(1, 1)), f.x), f.y); }
`;

function painted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}

/** The temple's stone: the model gives each slab its own shade; this lays the centuries over it: mottling, a coarse grain,
 *  the rain's dark streaks down the walls, grey lichen in patches (thickest on what faces the sky). */
function stone(): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vTp; varying vec3 vTn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTp = position; vTn = normal;');
    sh.fragmentShader = 'varying vec3 vTp; varying vec3 vTn;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= vec3(0.49, 0.515, 0.475);   // (the model's colours are stored doubled: build.py; and a touch of green against the violet of the shade)
      float tNear; vec2 tq; {
        vec3 n = normalize(vTn); float up = n.y, wall = 1.0 - smoothstep(0.3, 0.7, abs(up)); vec2 h = normalize(vec2(-n.z, n.x) + 1e-4);
        tq = wall > 0.5 ? vec2(dot(vTp.xz, h), vTp.y) : vTp.xz + vTp.y * vec2(0.7, 0.4); tq += 17.0;
        float px = length(fwidth(vTp)); tNear = 1.0 - smoothstep(0.015, 0.09, px); float mid = 1.0 - smoothstep(0.08, 0.5, px);
        float a = tn(tq * 0.8), b = tn(tq * 3.7 + 5.0), c = tn(tq * 15.0), d = tn(tq * 46.0);
        if (diffuseColor.r > diffuseColor.b * 1.45) diffuseColor.rgb *= 0.78 + 0.3 * a + mid * 0.22 * (b - 0.5) + tNear * 0.2 * (c - 0.5);   // the paving
        else {
          diffuseColor.rgb *= 0.70 + 0.55 * a + mid * 0.45 * (b - 0.5) + tNear * (0.55 * (c - 0.5) + 0.4 * (d - 0.5));
          diffuseColor.rgb *= mix(1.0, 0.62 + 0.75 * tn(vec2(tq.x * 4.3, tq.y * 0.45)), wall * mid);
          float l = smoothstep(0.52, 0.74, a * 0.35 + b * 0.4 + c * 0.25) * (0.10 + 0.42 * max(up, 0.0) + 0.10 * wall);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.275, 0.25), l * smoothstep(0.012, 0.05, diffuseColor.g));
        } }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 k = vec3(tn(tq * 9.0) - 0.5, tn(tq * 9.0 + 31.0) - 0.5, tn(tq * 9.0 + 67.0) - 0.5) * 0.5 + vec3(tn(tq * 31.0) - 0.5, tn(tq * 31.0 + 31.0) - 0.5, tn(tq * 31.0 + 67.0) - 0.5) * 0.45;
        normal = normalize(normal + (viewMatrix * vec4(k * tNear, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'tambdi-temple'; return m;
}

/** The mown lawn: greens that differ from patch to patch, drier where the sun lies longest, blades close to, dead leaves
 *  here and there. Its little tufts (instances) are coloured by the same patches. */
function turf(): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vTp; varying float vTip;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTp = position; vTip = 0.0;
      #ifdef USE_INSTANCING
        vTp = (instanceMatrix * vec4(position, 1.0)).xyz; vTip = position.y;
      #endif`);
    sh.fragmentShader = 'varying vec3 vTp; varying float vTip;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vTp.xz; float px = length(fwidth(q)), nr = 1.0 - smoothstep(0.010, 0.05, px), md = 1.0 - smoothstep(0.05, 0.35, px);
        float a = tn(q * 0.16), b = tn(q * 0.55 + 7.0), c = tn(q * 2.1 + 3.0), e = tn(q * 7.0);
        vec3 g = mix(vec3(0.084, 0.158, 0.020), vec3(0.142, 0.206, 0.030), smoothstep(0.25, 0.75, a * 0.6 + b * 0.4));
        g = mix(g, vec3(0.225, 0.205, 0.062), smoothstep(0.56, 0.80, b * 0.55 + c * 0.45) * 0.55);                 // drier
        g = mix(g, vec3(0.052, 0.112, 0.018), smoothstep(0.60, 0.78, tn(q * 0.9 + 60.0) * 0.6 + c * 0.4) * 0.6);   // clover and moss
        g *= 1.0 + md * 0.55 * (e - 0.5) + md * 0.35 * (c - 0.5);
        #ifndef USE_INSTANCING
          float bl = tn(vec2(q.x * 95.0 + c * 6.0, q.y * 38.0)) * 0.55 + tn(vec2(q.x * 40.0, q.y * 110.0 + b * 6.0)) * 0.45; g *= 1.0 + nr * 1.5 * (bl - 0.5);
          vec2 i = floor(q * 2.6), f = fract(q * 2.6) - 0.5; float h = th(i + 11.0); f -= (vec2(th(i + 3.0), th(i + 5.0)) - 0.5) * 0.6; float an = h * 40.0; f = vec2(f.x * cos(an) - f.y * sin(an), f.x * sin(an) + f.y * cos(an));
          g = mix(g, mix(vec3(0.17, 0.085, 0.030), vec3(0.24, 0.17, 0.055), fract(h * 7.0)), step(0.80, h) * (1.0 - smoothstep(0.7, 1.0, length(f * vec2(7.0, 15.0)))) * md);   // a dead leaf
        #else
          g *= 0.62 + 9.0 * vTip;
        #endif
        diffuseColor.rgb = g; }`);
  };
  m.customProgramCacheKey = () => 'tambdi-turf'; return m;
}

/** The hedge's clipped face: small leaves lying every way, dark between them. */
function clipped(): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vTp; varying vec3 vTn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTp = position; vTn = normal;');
    sh.fragmentShader = 'varying vec3 vTp; varying vec3 vTn;\n' + NOISE + `vec3 leaves(vec2 p) { vec2 i = floor(p), f = fract(p); float best = -9.0; vec3 o = vec3(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float n = th(i + g + 31.0), an = n * 6.283; vec2 r = f - g - 0.2 - 0.6 * vec2(th(i + g), th(i + g + 57.0)); r = vec2(r.x * cos(an) + r.y * sin(an), r.y * cos(an) - r.x * sin(an)); float d = 1.0 - length(r * vec2(1.05, 2.1)), k = step(0.0, d) * (0.3 + n); if (k > best) { best = k; o = vec3(max(d, 0.0), n, an); } } return o; }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 lf; float hk; {
        vec3 n = abs(normalize(vTn)); vec2 q = n.y > max(n.x, n.z) ? vTp.xz : n.x > n.z ? vTp.zy : vTp.xy; float px = length(fwidth(vTp)); hk = 1.0 - smoothstep(0.006, 0.03, px); float md = 1.0 - smoothstep(0.03, 0.2, px);
        lf = leaves(q * 26.0); float gap = smoothstep(0.02, 0.22, lf.x);
        diffuseColor.rgb *= (0.80 + 0.45 * tn(q * 0.7 + vTp.xz * 0.3)) * (1.0 + md * 0.75 * (tn(q * 8.0) - 0.5));
        diffuseColor.rgb *= mix(0.88, mix(0.20, 0.72 + 0.75 * lf.y, gap), hk);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.075, 0.030), smoothstep(0.70, 0.86, tn(q * 2.3 + 20.0)) * 0.5); }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + (viewMatrix * vec4(cos(lf.z), 0.35, sin(lf.z), 0.0)).xyz * hk * 0.65);`);
  };
  m.customProgramCacheKey = () => 'tambdi-hedge'; return m;
}

/** Clipped leaves: a hedge's or a lawn's fine mottling, close to. */
function leafy(size: number, deep: number, key: string): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vTp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTp = position;');
    sh.fragmentShader = 'varying vec3 vTp;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vTp.xz + vTp.y * vec2(0.83, 0.61); float px = length(fwidth(vTp)) * ${size.toFixed(1)}, k = 1.0 - smoothstep(0.35, 1.2, px);
        diffuseColor.rgb *= 0.82 + 0.36 * tn(q * 0.55) + k * ${deep.toFixed(2)} * (tn(q * ${size.toFixed(1)}) * 0.6 + tn(q * ${(size * 2.3).toFixed(1)}) * 0.4 - 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.1, 0.8), smoothstep(0.55, 0.85, tn(q * 0.23 + 9.0)) * 0.35); }`);
  };
  m.customProgramCacheKey = () => 'tambdi-leafy' + key; return m;
}

/** A low bush of one plant: long leaves standing out of a mound every way, darker inside. `r`: how big (m). */
function bush(r: number, n: number, leaf: [number, number], cols: number[], seed: number): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], C: number[] = [], c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const h = (k: number) => hsh(i * 3.71 + k * 1.37 + seed), a = h(1) * 6.283, el = Math.asin(0.08 + 0.92 * h(2)), d = r * (0.35 + 0.65 * Math.sqrt(h(3))) * (0.86 + 0.2 * Math.sin(a * 3 + seed)), ce = Math.cos(el), o = [Math.cos(a) * ce, Math.sin(el), Math.sin(a) * ce];
    const x = o[0] * d, y = o[1] * d * 0.95 + r * 0.1, z = o[2] * d, l = leaf[0] * (0.7 + 0.6 * h(4)), w = leaf[1] * (0.7 + 0.6 * h(5)), t = [o[0] + (h(6) - 0.5) * 1.1, o[1] + 0.35 + (h(7) - 0.5) * 0.8, o[2] + (h(8) - 0.5) * 1.1], tl = Math.hypot(t[0], t[1], t[2]); for (let k = 0; k < 3; k++) t[k] /= tl;
    const sx = -t[2], sz = t[0], sl = Math.hypot(sx, sz) || 1, u = [sx / sl * w, (h(9) - 0.5) * w, sz / sl * w];
    const A = [x, y, z], B = [x + t[0] * l * 0.5 + u[0], y + t[1] * l * 0.5 + u[1], z + t[2] * l * 0.5 + u[2]], D = [x + t[0] * l, y + t[1] * l - l * 0.12, z + t[2] * l], E = [x + t[0] * l * 0.5 - u[0], y + t[1] * l * 0.5 - u[1], z + t[2] * l * 0.5 - u[2]];
    c.set(cols[Math.floor(h(10) * cols.length)]).multiplyScalar((0.35 + 0.65 * d / r) * (0.7 + 0.5 * h(11)));
    for (const q of [A, B, D, A, D, E]) { P.push(q[0], q[1], q[2]); N.push(o[0], o[1] + 0.3, o[2]); C.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}


export function build(ctx: AreaContext): AreaInstance {
  const group = new THREE.Group(); group.name = 'tambdi surla';
  const at = tambdiSurlaAt(ctx.d); if (!at) return { group };
  const g = ctx.g, ca = Math.cos(TS_AXIS), sa = Math.sin(TS_AXIS);
  // temple frame (metres along the axis, to its north) to world
  const W = (u: number, v: number) => ({ x: at.x + u * ca - v * sa, z: at.z - (u * sa + v * ca) });
  // the temple stands level at the highest corner of its apron (the apron goes down into the ground where it is lower)
  const y0 = Math.max(...[[-9.5, -6], [10.2, -6], [10.2, 6], [-9.5, 6], [0, 0]].map(([u, v]) => { const p = W(u, v); return g.heightAt(p.x, p.z); }));

  templeModel.coming = true;
  loadModel('tambdisurla').then(m => {
    if (!m) return; const mat = stone();
    m.position.set(at.x, y0, at.z); m.traverse(o => { o.castShadow = o.receiveShadow = true; if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat; }); group.add(m);
  }).catch(e => console.warn('tambdi surla model', e)).finally(() => { templeModel.coming = false; });

  const BED: [number, number] = [-10.6, -10.8];   // the round bed of the hero stones: off the paving's south-west corner (the user's picture from above, 26 Dec 2026)
  const parts: THREE.BufferGeometry[] = [];
  const put = (geo: THREE.BufferGeometry, hex: number, x: number, z: number, y: number, rot = 0) =>
    parts.push(painted(geo.rotateY(rot).translate(x, y, z), hex));
  // the lawn: the compound's own shape, a clipped green over the ground
  {
    // in 2 m squares following the ground, each corner on it (one big shape cut corners off the ground's own shape)
    const S = 2, pos: number[] = [], xs = at.compound.map(q => q[0]), zs = at.compound.map(q => q[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += S) for (let z = Math.min(...zs); z < Math.max(...zs); z += S) {
      if (!inCompound(at, x + S / 2, z + S / 2, 0.6)) continue;
      const h = (a: number, b: number) => g.heightAt(a, b) + 0.05;
      pos.push(x, h(x, z), z, x, h(x, z + S), z + S, x + S, h(x + S, z + S), z + S, x, h(x, z), z, x + S, h(x + S, z + S), z + S, x + S, h(x + S, z), z);
    }
    const lawn = new THREE.BufferGeometry(); lawn.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lawn.computeVertexNormals();
    const grass = turf(), mesh = new THREE.Mesh(painted(lawn, 0xffffff), grass); mesh.name = 'lawn'; mesh.receiveShadow = true; group.add(mesh);
    // short blades standing out of it: tufts of a few, thicker in some places than in others
    const B: number[] = [], N: number[] = [], C: number[] = []; for (let k = 0; k < 9; k++) { const a = hsh(k * 3.3) * 6.283, r = 0.11 * Math.sqrt(hsh(k * 5.7)), x = Math.cos(k * 2.4) * r, z = Math.sin(k * 2.4) * r, h2 = 0.045 + 0.045 * hsh(k * 7.9), w = 0.0055, lx = (hsh(k * 2.9) - 0.5) * 0.06, lz = (hsh(k * 4.1) - 0.5) * 0.06; B.push(x - Math.cos(a) * w, 0, z - Math.sin(a) * w, x + Math.cos(a) * w, 0, z + Math.sin(a) * w, x + lx, h2, z + lz); for (let q = 0; q < 3; q++) { N.push(0, 1, 0); C.push(1, 1, 1); } }
    const tuft = new THREE.BufferGeometry(); tuft.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); tuft.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); tuft.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const spots: [number, number, number][] = [], many = LIGHT ? 5000 : 17000; for (let k = 0; k < many; k++) { const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * hsh(k * 1.137), z = Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * hsh(k * 2.719 + 4), dx = x - at.x, dz = z - at.z, u = dx * ca - dz * sa, v = -dx * sa - dz * ca; if (inCompound(at, x, z, -1.2) && !(u > -11.4 && u < 12.1 && Math.abs(v) < 7.9)) spots.push([x, z, k]); }
    const im = new THREE.InstancedMesh(tuft, grass, spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); spots.forEach(([x, z, k], j) => { const s = 0.7 + 0.8 * hsh(k * 3.9); im.setMatrixAt(j, M.compose(new THREE.Vector3(x, g.heightAt(x, z) + 0.045, z), Q.setFromAxisAngle(up, hsh(k * 5.1) * 6.283), new THREE.Vector3(s * 1.3, s, s * 1.3))); });
    im.name = 'grass tufts'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // the railing: grey granite posts with rounded heads every 2.6 m, dark iron bars between, round the compound (the gate left open)
  const pts = at.compound;
  const [gx, gz] = [at.x + TS_GATE[0], at.z - TS_GATE[1]];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.6)), rot = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      if (Math.hypot(x - gx, z - gz) < 2) continue;   // the gate
      const h = g.heightAt(x, z), grey = [0x8e8d88, 0x9a9892, 0x83837f][Math.floor(hsh(x * 3.1 + z) * 3)];
      put(new THREE.BoxGeometry(0.26, 1.4, 0.26), grey, x, z, h + 0.7, rot);
      put(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), grey, x, z, h + 1.4, rot);
      if (k < n) {
        const mx = ax + (bx - ax) * (k + 0.5) / n, mz = az + (bz - az) * (k + 0.5) / n, hm = g.heightAt(mx, mz);
        if (Math.hypot(mx - gx, mz - gz) < 2.4) continue;
        put(new THREE.BoxGeometry(L / n - 0.26, 0.4, 0.2), 0x8d7f74, mx, mz, hm + 0.14, rot);   // a low wall under the bars
        for (const ry of [0.5, 1.12]) put(new THREE.BoxGeometry(L / n - 0.26, 0.05, 0.05), 0x2c3236, mx, mz, hm + ry, rot);
        for (let b = 1; b < 14; b++) { const f = b / 14 - 0.5; put(new THREE.BoxGeometry(0.025, 0.92, 0.025), 0x2c3236, mx + (bx - ax) / n * f, mz + (bz - az) / n * f, hm + 0.82); }
      }
    }
  }
  // the hero stones (memorial stones of the Kadamba time, found nearby), leaning, in a round bed of red leaves on the lawn
  {
    const c = W(BED[0], BED[1]), h = g.heightAt(c.x, c.z);
    put(new THREE.CylinderGeometry(2.7, 2.75, 0.3, 28), 0x8d857a, c.x, c.z, h + 0.03); put(new THREE.CylinderGeometry(2.5, 2.5, 0.3, 28), 0x4a3324, c.x, c.z, h + 0.07);
    for (const [du, s, t] of [[-0.9, 1.0, 0.1], [0, 1.25, -0.06], [0.9, 0.9, 0.14]]) { const p = W(BED[0] + du, BED[1] + 0.2); put(new THREE.CylinderGeometry(0.26 * s, 0.32 * s, 1.3 * s, 7).scale(1, 1, 0.42).rotateZ(t), 0x3c3a36, p.x, p.z, h + 0.7 * s, TS_AXIS); }
  }
  const merged = mergeGeometries(parts);
  if (merged) { const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh); }

  // the clipped hedges round the paving, their tops rolling like a slow wave, open at the hall's three entrances
  {
    const P: number[] = [], C: number[] = [], I: number[] = [], sprig: number[] = [], sprigC: number[] = [], top = new THREE.Color(0x7c8a36), side = new THREE.Color(0x4d612a), foot = new THREE.Color(0x222c12), c = new THREE.Color();
    const K = 13;   // points across: up one side, over, down the other
    const hedge = (...at2: [number, number][]) => {
      // along the line in steps of 0.3 m, its corners rounded off
      const line: [number, number][] = []; for (let i = 0; i + 1 < at2.length; i++) { const [a, b] = [at2[i], at2[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3)); for (let k = i ? 1 : 0; k <= n; k++) line.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
      for (let r = 0; r < 4; r++) for (let i = 1; i + 1 < line.length; i++) line[i] = [(line[i - 1][0] + 2 * line[i][0] + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * line[i][1] + line[i + 1][1]) / 4];
      const base = P.length / 3, N = line.length;
      line.forEach(([u, v], i) => {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nu = -(b[1] - a[1]) / l, nv = (b[0] - a[0]) / l, e = Math.min(1, 0.35 + Math.min(i, N - 1 - i) * 0.33);
        const s = u * 1.0 + v * 1.7, high = 0.80 + 0.075 * Math.sin(s * 0.95) + 0.035 * Math.sin(s * 2.3 + 1), wide = (0.47 + 0.035 * Math.sin(s * 1.5 + 2)) * (0.82 + 0.18 * e) * (i && i < N - 1 ? 1 : 0.05);   // (cut square: flat sides, a flat top that rolls, soft corners)
        for (let k = 0; k < K; k++) {
          const [X0, Y0] = [[1, 0], [1.01, 0.3], [1.02, 0.62], [1, 0.86], [0.93, 0.955], [0.62, 1], [0, 1.012], [-0.62, 1], [-0.93, 0.955], [-1, 0.86], [-1.02, 0.62], [-1.01, 0.3], [-1, 0]][k], X = X0 * wide, Y = Y0 * high, j = (hsh(i * 7.1 + k * 3.7 + u) - 0.5) * 0.045;
          const w = W(u + nu * (X + j), v + nv * (X + j)); P.push(w.x, g.heightAt(w.x, w.z) - 0.05 + Y + j, w.z);
          c.copy(foot).lerp(side, Math.min(1, Y / 0.4)).lerp(top, Math.pow(Math.min(1, Y / high), 5) * 0.9); C.push(c.r, c.g, c.b);
          if (i && k) { const q = base + i * K + k; I.push(q - K - 1, q - K, q - 1, q - 1, q - K, q); }
        }
      });
    };
    const U0 = -10.1, U1 = 10.8, V = 6.6, O0 = 0.6, O1 = 2.7;   // (O0 to O1: across from the north and south steps)
    hedge([O0, -V], [U0, -V], [U0, V], [O0, V]);
    hedge([O1, -V], [U1, -V], [U1, -1.4]); hedge([U1, 1.4], [U1, V], [O1, V]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeVertexNormals();
    { const n = geo.attributes.normal, mid = P.length / 3 >> 1; if (n.getY(mid - mid % K + 6) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; geo.setIndex(I); geo.computeVertexNormals(); } }
    // little shoots standing out of the clipped face, so its edge is leaves and not a line
    const n = geo.attributes.normal, many = Math.round(P.length / 3 * (LIGHT ? 4 : 11)), sN: number[] = [];
    for (let i = 0; i < many; i++) {
      const t = Math.floor(hsh(i * 1.7) * (I.length / 3)) * 3, a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3; let r1 = hsh(i * 2.3 + 1), r2 = hsh(i * 3.1 + 2); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const f = (q: ArrayLike<number>, k: number) => q[a + k] + (q[b + k] - q[a + k]) * r1 + (q[d + k] - q[a + k]) * r2, ns = n.array;
      const p = [f(P, 0), f(P, 1), f(P, 2)], m = [f(ns, 0), f(ns, 1), f(ns, 2)], col = [f(C, 0), f(C, 1), f(C, 2)], l = 0.028 + 0.04 * hsh(i * 5.3), an = hsh(i * 7.7) * 6.28, sx = Math.cos(an) * 0.013, sz = Math.sin(an) * 0.013, lx = (hsh(i * 9.1) - 0.5) * l, lz = (hsh(i * 8.3) - 0.5) * l, v = 0.6 + 0.75 * hsh(i * 4.9);
      sprig.push(p[0] - sx, p[1] - 0.01, p[2] - sz, p[0] + sx, p[1] - 0.01, p[2] + sz, p[0] + m[0] * l + lx, p[1] + m[1] * l * 0.8 + 0.012, p[2] + m[2] * l + lz);
      for (let k = 0; k < 3; k++) { sprigC.push(col[0] * v, col[1] * v, col[2] * v); sN.push(m[0], m[1] + 0.2, m[2]); }
    }
    // a strip of bare red earth along both feet of the hedge, where the grass is cut away
    {
      const E: number[] = [], strip = (u0: number, v0: number, u1: number, v1: number) => { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 0.8), du = (u1 - u0) / n, dv = (v1 - v0) / n, l = Math.hypot(du, dv), nu = -dv / l, nv = du / l, q = (i: number, s: number) => { const wd = 0.72 + 0.09 * Math.sin((u0 + v0 + i) * 1.7 + s * 2), w2 = W(u0 + du * i + nu * s * wd, v0 + dv * i + nv * s * wd); return [w2.x, g.heightAt(w2.x, w2.z) + 0.085, w2.z]; }; for (let i = 0; i < n; i++) E.push(...q(i, -1), ...q(i + 1, 1), ...q(i + 1, -1), ...q(i, -1), ...q(i, 1), ...q(i + 1, 1)); };
      strip(U0 - 0.6, -V, O0 + 0.2, -V); strip(U0 - 0.6, V, O0 + 0.2, V); strip(U0, -V, U0, V); strip(O1 - 0.2, -V, U1 + 0.6, -V); strip(O1 - 0.2, V, U1 + 0.6, V); strip(U1, -V, U1, -1.3); strip(U1, 1.3, U1, V);
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(E, 3)); eg.setAttribute('normal', new THREE.Float32BufferAttribute(E.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); const em = leafy(22, 0.6, 'soil'); em.side = THREE.DoubleSide; const earth = new THREE.Mesh(painted(eg, 0x4b4439), em); earth.name = 'earth by the hedge'; earth.receiveShadow = true; group.add(earth);
    }
    const hm = new THREE.Mesh(geo, clipped()); hm.name = 'hedge'; hm.castShadow = hm.receiveShadow = true; group.add(hm);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sprig, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(sN, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sprigC, 3));
    const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); sm.name = 'hedge shoots'; sm.receiveShadow = true; group.add(sm);
  }
  // red crotons and flowering shrubs by the hedges, and red leaves round the hero stones
  {
    const q = LIGHT ? 0.5 : 1, w = LIGHT ? 1.4 : 1, kinds = [bush(0.62, 2400 * q, [0.075 * w, 0.024 * w], [0x74301f, 0x5a241a, 0x8a4528, 0x46231a, 0x5c4c22, 0x6e2a1e, 0x3f4a20], 3), bush(0.55, 1300 * q, [0.09 * w, 0.02 * w], [0x4c7030, 0x5c8038, 0x3d5c28, 0x4c7030, 0x5c8038, 0x4c7030, 0xd8a028], 7), bush(0.36, 260 * q, [0.16 * w, 0.035 * w], [0x6a2430, 0x7e3040, 0x4e1c26], 11)];
    const spots: [number, number, number, number][] = [[11.9, -8.2, 0, 1.15], [13.1, -7.4, 0, 0.8], [11.8, 7.7, 0, 1.1], [-11.2, 7.9, 1, 1.1], [12.3, 3.2, 1, 0.9], [12.4, -3.6, 1, 0.8], [2.9, -7.9, 1, 0.8], [0.3, 7.9, 1, 0.9], [14.4, 5.6, 0, 0.9]];
    for (let k = 0; k < 13; k++) { const a = k / 13 * 6.283, r = 1.95; if (Math.abs(Math.sin(a)) < 0.3) continue; spots.push([BED[0] + Math.cos(a) * r, BED[1] + Math.sin(a) * r, 2, 0.8 + 0.3 * hsh(k)]); }
    const out = spots.map(([u, v, k, s], i) => { const p = W(u, v), q = kinds[k].clone(); for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(n)) q.deleteAttribute(n); return q.scale(s, s, s).rotateY(i * 2.1).translate(p.x, g.heightAt(p.x, p.z), p.z); });
    const mesh = new THREE.Mesh(mergeGeometries(out)!, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); mesh.name = 'garden shrubs'; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  }

  const brook = stream(ctx.d, g, at); if (brook) group.add(brook);
  // the cobbled way in, and from it through the gate to the temple's steps
  const E = (e: number, n: number): [number, number] => [at.x + e, at.z - n], door = W(10.4, 0);
  group.add(pathIn(g, at, [E(24.1, 15.9), E(16.6, 13), E(13.0, 7.2), [door.x, door.z]], (x, z) => !inCompound(at, x, z, 1)));
  // inside the rails: a strip of red earth along the foot of the wall, round clipped bushes standing in it, one small tree
  {
    const soil: number[] = [], balls: [number, number, number][] = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, s = inCompound(at, (a[0] + b[0]) / 2 - dz, (a[1] + b[1]) / 2 + dx) ? 1 : -1, nx = -dz * s, nz = dx * s;
      for (let k = 0; k < n; k++) {
        const q = (t: number, w: number) => { const x = a[0] + dx * t * L / n + nx * w, z = a[1] + dz * t * L / n + nz * w; return [x, g.heightAt(x, z) + 0.075, z]; }, w = 1.05 + 0.25 * Math.sin(k * 0.9), w2 = 1.05 + 0.25 * Math.sin((k + 1) * 0.9), x = a[0] + dx * k * L / n, z = a[1] + dz * k * L / n;
        if (Math.hypot(x - gx, z - gz) < 2.6) continue; const A = q(k, 0), B = q(k + 1, 0), C = q(k + 1, w2), D = q(k, w); soil.push(...(s > 0 ? [...A, ...C, ...B, ...A, ...D, ...C] : [...A, ...B, ...C, ...A, ...C, ...D]));
        if (k > 1 && k < n - 1 && hsh(k * 3.7 + i * 11) < 0.24) balls.push([x + nx * 1.3, z + nz * 1.3, hsh(k + i * 5)]);
      }
    });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(soil, 3)); sg.computeVertexNormals(); if (sg.attributes.normal.getY(0) < 0) { const N = sg.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
    const sm = leafy(22, 0.5, 'soil'); sm.side = THREE.DoubleSide; const earth = new THREE.Mesh(painted(sg, 0x5f4030), sm); earth.name = 'bed along the wall'; earth.receiveShadow = true; group.add(earth);
    const ball = bush(0.55, LIGHT ? 260 : 620, [LIGHT ? 0.11 : 0.085, LIGHT ? 0.03 : 0.022], [0x4a7028, 0x5a8232, 0x3b5c22], 21), out = balls.map(([x, z, k]) => ball.clone().scale(0.8 + 0.5 * k, 0.75 + 0.4 * k, 0.8 + 0.5 * k).rotateY(k * 6.28).translate(x, g.heightAt(x, z), z));
    const tp = W(8.5, 13.5), th = g.heightAt(tp.x, tp.z), crown = bush(1.6, LIGHT ? 500 : 1100, [0.24, 0.07], [0x4f7a2c, 0x638f38, 0x3f6424], 31); out.push(crown.translate(tp.x, th + 2.5, tp.z), (() => { const t = painted(new THREE.CylinderGeometry(0.09, 0.14, 2.8, 7).translate(tp.x, th + 1.3, tp.z), 0x5b4a3a); return t; })());
    const m = new THREE.Mesh(mergeGeometries(out)!, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'round bushes'; m.castShadow = m.receiveShadow = true; group.add(m);
    const gp: THREE.BufferGeometry[] = []; for (const s of [-1, 1]) { const x = gx + s * 1.75 * 0.87, z = gz + s * 1.75 * 0.49 * -1, h = g.heightAt(x, z); gp.push(painted(new THREE.BoxGeometry(0.42, 1.9, 0.42).translate(x, h + 0.95, z), 0x8e8d88), painted(new THREE.BoxGeometry(0.54, 0.14, 0.54).translate(x, h + 1.95, z), 0x9a9892)); }
    const gm = new THREE.Mesh(mergeGeometries(gp)!, new THREE.MeshLambertMaterial({ vertexColors: true })); gm.name = 'gate posts'; gm.castShadow = gm.receiveShadow = true; group.add(gm);
  }
  // bushes under the trees behind the rails
  {
    const at2: [number, number, number][] = []; for (let i = 0; i < 1400 && at2.length < (LIGHT ? 90 : 210); i++) { const a = hsh(i * 1.31) * 6.283, r = 24 + 40 * hsh(i * 2.17), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; if (!inCompound(at, x, z, 2.2) && inCompound(at, x, z, 16) && !g.isWet(x, z) && !onWay(at, x, z, 4.6)) at2.push([x, z, i]); }
    const im = new THREE.InstancedMesh(floorPlant(0, 78, 1.6), forestMaterial(), at2.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    at2.forEach(([x, z, i], j) => { const s = 1.2 + 1.3 * hsh(i * 3.3), k = hsh(i * 5.1); im.setMatrixAt(j, M.compose(new THREE.Vector3(x, g.heightAt(x, z) - 0.2 * s, z), q.setFromAxisAngle(up, k * 6.28), new THREE.Vector3(s, s * (0.75 + 0.4 * k), s))); im.setColorAt(j, c.setRGB(0.75 + 0.45 * k, 0.8 + 0.35 * k, 0.65)); });
    im.name = 'bushes'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }

  const near = (u: number, v: number) => W(u, v);
  const cast: Cast[] = [
    { name: 'Mr. Velip', job: 'caretaker, Archaeological Survey', outfit: 'shirt', top: 0xd8c89a, bottom: 0x5a5040, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'precise', workAt: near(12.5, -3),
      lines: ['Kadamba time, patrao, thirteenth century. Eight hundred years, nearly, and still standing.', 'Our hills here are red laterite. This stone is dark and close, so the carving stayed sharp.', 'So few old temples are left in Goa. This one the forest hid.', 'See the tower? Two tiers, and gods in the panels on every side. Walk round and look.', 'Go inside and look up, patrao. Lotus flowers, carved in the ceiling, over four pillars.'] },
    { name: 'Savita', job: 'sells kokum sherbet at the gate', outfit: 'sari', top: 0x7a2a6a, bottom: 0x7a2a6a, hair: 'bun', skin: 2, prop: 'basket', hint: 'kind', workAt: near(20, 9),
      lines: ['Kokum sherbet, patrao! Cold cold. Long drive from Mollem, no?', 'On Mahashivratri the whole forest fills up. Bhajans all night, lamps everywhere.', 'Take your chappals off before the steps. The stone is cool, nice on the feet.'] },
    { name: 'Anant', job: 'guide, Tambdi Surla waterfall trail', outfit: 'tee', top: 0x3a6a3a, bottom: 0x2b2b33, hair: 'cap', skin: 2, prop: 'bag', hint: 'chatty', workAt: near(-14, -4),
      lines: ['The waterfall is two and a half kilometres in, patrao, through the forest. Go early, before the heat.', 'Leeches in the monsoon, aga! Salt in your socks, that is the trick.', 'Walk soft. Sometimes you see a gaur on the trail. Big like a tempo!'] },
    { name: 'Dr. Menezes', job: 'birdwatcher, Bhagwan Mahavir sanctuary', outfit: 'shirt', top: 0x8a9a6a, bottom: 0x5a5a4a, hair: 'bald', skin: 1, prop: 'phone', old: true, hint: 'vague', workAt: near(-4, 13),
      lines: ['Shh, patrao. A Malabar trogon, there, in that tree. Red belly. Don\'t move.', 'Hornbills come here in the mornings. You hear the wings before you see them.', 'Thirty years I come to this temple. The birds, the stone, the quiet. Best place in Goa.'] },
  ];
  return { group, cast };
}
