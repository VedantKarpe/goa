// Crops on the khazan fields (the map's paddy tiles): tufts of rice and grass standing on the ground's patchwork near
// the player, so a field up close is growing, not paint (the user, 17 Dec 2026: "no vegetation still on the farms").
// Which plot each tuft stands in comes from the same function as the ground's patchwork (KHAZAN_GLSL), worked out on the
// graphics card: green plots tall rice, olive ones a medium crop, dry olive shorter, ochre ones short golden stubble,
// brown ones bare earth, and nothing on the bunds between them. Only round the player: further off the ground's own
// colours do the work.
import * as THREE from 'three';
import { T, type Ground, type PanjimData } from './data';
import { KHAZAN_GLSL } from './terrain';
import { COUNTRY_GLSL, farmAt, saltAt, hasCountry } from './country';

const STEP = 0.9;   // metres between tufts (each jittered within its square)

/** One tuft: eleven blades fanning out from a point, darker at the foot. About 0.6 m tall at scale 1. */
function tuftGeo(): THREE.BufferGeometry {
  const P: number[] = [], C: number[] = [], N: number[] = [];
  const blades = 11;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + i * 0.7, lean = 0.1 + ((i * 37) % 5) * 0.06, h = 0.5 + ((i * 53) % 7) * 0.04, w = 0.06;
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * w, sz = dx * w;
    const ox = dx * 0.12, oz = dz * 0.12;
    P.push(ox - sx, 0, oz - sz, ox + sx, 0, oz + sz, ox + dx * lean, h, oz + dz * lean);
    C.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.05, 1.05, 1.0);   // (a shade: the plot's colour comes in the shader)
    for (let k = 0; k < 3; k++) N.push(0, 1, 0);   // lit like the ground under it, not each blade on its own
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}

export class Crops {
  readonly mesh: THREE.InstancedMesh;
  private cx = Infinity; private cz = Infinity;
  private readonly radius: number;
  private readonly centre = { value: new THREE.Vector3() };
  private readonly m = new THREE.Matrix4();
  private readonly kind: THREE.InstancedBufferAttribute;   // per tuft: 0 a khazan, 1 a vegetable plot, 2 hill paddy (world/country.ts)

  constructor(private d: PanjimData, private g: Ground, light = false) {
    this.radius = light ? 50 : 75;
    const max = Math.ceil(Math.PI * this.radius * this.radius / (STEP * STEP));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uCentre = this.centre;
      sh.vertexShader = `uniform vec3 uCentre; attribute float ckind; varying vec3 vCrop;\n${KHAZAN_GLSL}${COUNTRY_GLSL}` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 foot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec2 q; vec3 kp;
        if (ckind > 0.5) {   // the fields up on the land: their own plots (the ground's uplandPlot)
          float paddy = step(1.5, ckind), tall; vec3 up = uplandPlot(foot.xz, paddy, q); float k = up.x, sp = 0.9, wide = 1.0;
          if (paddy > 0.5) {   // hill paddy: ripe gold, growing green, short stubble; in rows 0.7 m apart
            sp = 0.7;
            if (k < 0.45) { tall = 0.95; vCrop = vec3(0.66, 0.54, 0.20); } else if (k < 0.8) { tall = 0.9; vCrop = vec3(0.22, 0.50, 0.06); } else { tall = 0.25; vCrop = vec3(0.50, 0.42, 0.22); }
          } else {             // vegetables: small leafy plants on the raised rows (0.9 m apart), none on the dug plots
            if (k < 0.25) tall = 0.0; else tall = k < 0.6 ? 0.28 : 0.42; vCrop = mix(vec3(0.20, 0.46, 0.10), vec3(0.34, 0.52, 0.14), up.y); wide = 1.7;
          }
          vec2 blk = floor((foot.xz + 113.0) / 480.0); float pa = 0.3 + fract((blk.x * 7.0 + blk.y * 13.0) * 0.618034) * 1.2;
          float dy = (floor(q.y / sp) + (paddy > 0.5 ? 0.5 : 0.25)) * sp - q.y; vec2 off = vec2(-sin(pa), cos(pa)) * dy;
          vec3 rowOff = inverse(mat3(modelMatrix * instanceMatrix)) * vec3(off.x, 0.0, off.y);
          vCrop *= 0.9 + 0.2 * up.y;
          tall *= smoothstep(0.6, 1.2, up.z);                                    // none on the bunds and edges
          tall *= 1.0 - smoothstep(0.75, 1.0, distance(foot.xz, uCentre.xz) / uCentre.y);
          transformed = transformed * vec3(wide * tall, tall, wide * tall) + rowOff;
        } else {
        kp = khazanPlot(foot.xz, q);
        float k = kp.x, tall;
        if (k < 0.22) { tall = 0.7; vCrop = vec3(0.24, 0.38, 0.11); }         // olive: a crop half grown
        else if (k < 0.55) { tall = 1.0; vCrop = vec3(0.16, 0.54, 0.04); }   // lush rice, bright lime green (photos of Goan fields)
        else if (k < 0.67) { tall = 0.5; vCrop = vec3(0.36, 0.40, 0.18); }   // dry olive: shorter, yellowing
        else if (k < 0.79) { tall = 0.3; vCrop = vec3(0.50, 0.42, 0.20); }   // ochre: golden stubble after the harvest
        else { tall = 0.0; vCrop = vec3(0.0); }                               // bare, or flooded for ploughing
        vec3 rowOff = vec3(0.0);
        if (k < 0.79) {   // planted in rows 0.7 m apart, along the plot (q.x): each tuft slides across onto its row
          float dy = (floor(q.y / 0.7) + 0.5) * 0.7 - q.y, pa = 0.45 + (khH(floor(foot.xz / 480.0) + 7.7) - 0.5) * 1.4;
          vec2 off = vec2(-sin(pa), cos(pa)) * dy;   // (q.y = -sin(pa) w.x + cos(pa) w.z: the grid's y axis, in the world)
          rowOff = inverse(mat3(modelMatrix * instanceMatrix)) * vec3(off.x, 0.0, off.y);
        }
        vCrop *= 0.9 + 0.2 * kp.y;
        tall *= smoothstep(0.6, 1.4, kp.z);                                    // none on the bunds
        tall *= 1.0 - smoothstep(0.75, 1.0, distance(foot.xz, uCentre.xz) / uCentre.y);   // thinning out at the edge of the ring
        transformed = transformed * tall + rowOff;
        }`);
      sh.fragmentShader = 'varying vec3 vCrop;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vCrop * 1.6;');
    };
    mat.customProgramCacheKey = () => 'khazan-crops';
    const geo = tuftGeo(); this.kind = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); geo.setAttribute('ckind', this.kind);
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.name = 'crops';
    this.mesh.receiveShadow = true;
  }

  /** A few times a second: the tufts round (px, pz), laid out again once the player has moved a fair way. */
  update(px: number, pz: number, on: boolean) {
    this.mesh.visible = on;
    if (!on || Math.hypot(px - this.cx, pz - this.cz) < this.radius * 0.3) return;
    this.cx = px; this.cz = pz; this.centre.value.set(px, this.radius, pz);
    const { d, g, m } = this, R = this.radius, W = d.W, H = d.H;
    let n = 0; const country = hasCountry(d);
    const x0 = Math.floor((px - R) / STEP), x1 = Math.ceil((px + R) / STEP), z0 = Math.floor((pz - R) / STEP), z1 = Math.ceil((pz + R) / STEP);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      // jittered in its square (the same every time for the same square: a hash of where it is)
      let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
      const u = (h & 1023) / 1024, v = ((h >>> 10) & 1023) / 1024, s = 1.0 + ((h >>> 20) & 255) / 255 * 0.6, rot = ((h >>> 3) & 1023) / 1024 * Math.PI * 2;
      const x = (i + u) * STEP, z = (j + v) * STEP;
      if ((x - px) ** 2 + (z - pz) ** 2 > R * R) continue;
      const tx = Math.floor(x / T), tz = Math.floor(z / T);
      if (tx < 0 || tz < 0 || tx >= W || tz >= H || g.isWet(x, z)) continue;
      // which field: a salt pan grows nothing; the fields up on the land are their own, whatever the map's tile says
      const fk = country ? (saltAt(d, x, z) ? -1 : farmAt(d, x, z)) : 0;
      if (fk < 0 || (fk === 0 && d.rows[tz][tx] !== 'P')) continue;
      m.makeRotationY(rot); m.scale(new THREE.Vector3(s, s, s)); m.setPosition(x, g.groundAt(x, z), z);
      this.kind.setX(n, fk); this.mesh.setMatrixAt(n++, m);
      if (n >= this.mesh.instanceMatrix.count) break;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.kind.needsUpdate = true;
  }
}
