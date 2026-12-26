// The horizon: the real land and sea for a hundred kilometres round the map (Goa, the Arabian Sea, the Western Ghats),
// from the Copernicus heights on a 600 m grid (tools/build_horizon.py). It is drawn first, in a scene of its own with
// the sky, and the game is drawn over it: wherever the game has nothing (past the haze, past the map's edge) the
// far hills and the sea show through, in the same haze.
import { moonUniforms, MOON_GLINT } from './moon';
import * as THREE from 'three';
import { tambdiSurlaAt } from '../areas/tambdiSurlaSpot';
import { withCanopy, seaTone, satLand, SAT_GRADE, withHillWood } from './canopy';
import { satTexture } from './terrain';
import { T, type PanjimData } from './data';
import { LIGHT } from './look'; import { patchOf } from './patch';
import { goaMap, goaSat } from './goaPic';

interface Far { s: number; w: number; n: number; e: number; nx: number; ny: number; h: number[] }

const SEA = new THREE.Color(0x1c4560),   // slate blue, as the Arabian Sea off Goa from space (was 0x2b7891)
  SHORE = new THREE.Color(0xa7a06a), LOW = new THREE.Color(0x6f9450), MID = new THREE.Color(0x527d43), HIGH = new THREE.Color(0x4d6e55);

const FAR_NOISE = `float farH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float farN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(farH(i), farH(i + vec2(1, 0)), f.x), mix(farH(i + vec2(0, 1)), farH(i + vec2(1, 1)), f.x), f.y); }
`;

export async function buildHorizon(d: PanjimData): Promise<THREE.Group | null> {
  let f: Far;
  try { const r = await fetch(`${import.meta.env.BASE_URL}data/horizon.json`); if (!r.ok) return null; f = await r.json(); } catch { return null; }
  if (LIGHT) {   // phones: every other point each way (1.2 km), a quarter of the triangles
    const nx = Math.ceil(f.nx / 2), ny = Math.ceil(f.ny / 2), h: number[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h.push(f.h[Math.min(f.ny - 1, j * 2) * f.nx + Math.min(f.nx - 1, i * 2)]);
    f = { ...f, e: f.w + (f.e - f.w) * (nx - 1) * 2 / (f.nx - 1), n: f.s + (f.n - f.s) * (ny - 1) * 2 / (f.ny - 1), nx, ny, h };
  }
  const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
  const X = (lo: number) => (lo - clon) * kx + d.W * T / 2, Z = (la: number) => (clat - la) * ky + d.H * T / 2;
  const { nx, ny } = f, dlo = (f.e - f.w) / (nx - 1), dla = (f.n - f.s) / (ny - 1);
  const H = (i: number, j: number) => f.h[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const pos = new Float32Array(nx * ny * 3), col = new Float32Array(nx * ny * 3), sun = new THREE.Vector3(-0.4, 0.75, 0.5).normalize(), c = new THREE.Color(), lit = new Float32Array(nx * ny).fill(1);
  const temple = tambdiSurlaAt(d);   // round the Tambdi Surla temple too: the real hills are drawn there (their own ground, then the overview)
  const falls = patchOf(d), sink = (x: number, z: number) => temple && !falls ? 190 * Math.max(0, Math.min(1, (2700 - Math.hypot(x - temple.x, z - temple.z)) / 900)) : falls ? 340 * Math.max(0, Math.min(1, (3600 - Math.hypot(x - falls.ox - 4200, z - falls.oz - 1900)) / 1200)) : 0;   // round Dudhsagar's gorge these few points lie up to 300 m over the real ground and showed as a bald hill behind the falls
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, h = f.h[k], x = X(f.w + i * dlo), z = Z(f.s + j * dla);
    const onMap = x > 0 && z > 0 && x < d.W * T && z < d.H * T;
    pos[k * 3] = x; pos[k * 3 + 1] = (h > 0 ? h : -6) - (onMap ? 60 + sink(x, z) : 0); pos[k * 3 + 2] = z;
    // the colour by height, lit by a fixed sun from the slope (the haze does the rest)
    if (h <= 0) c.copy(SEA); else if (h < 8) c.copy(SHORE).lerp(LOW, h / 8); else if (h < 120) c.copy(LOW).lerp(MID, (h - 8) / 112); else c.copy(MID).lerp(HIGH, Math.min(1, (h - 120) / 500));
    if (h > 0) {
      const sx = (H(i + 1, j) - H(i - 1, j)) / (2 * dlo * kx), sz = -(H(i, j + 1) - H(i, j - 1)) / (2 * dla * ky);
      const nrm = new THREE.Vector3(-sx, 1, -sz).normalize(); lit[k] = 0.55 + 0.6 * Math.max(0, nrm.dot(sun)); c.multiplyScalar(lit[k]);
    }
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const idx: number[] = [];
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b = a + 1, cc = a + nx, dd = cc + 1; idx.push(a, cc, b, b, cc, dd); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
  geo.setAttribute('aLit', new THREE.BufferAttribute(lit, 1));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // all of Goa's map picture (tools/build_goa_map.py) laid over the far land, shaded by its slopes: from high up, and past
  // the edge of the piece being played, the villages, roads and rivers below show instead of a smear of green
  const goa = await goaPicture(d);
  if (goa) {
    const uv = new Float32Array(nx * ny * 2);
    for (let k = 0; k < nx * ny; k++) { uv[k * 2] = (pos[k * 3] / T + goa.dx - goa.x0) / goa.tw; uv[k * 2 + 1] = 1 - (pos[k * 3 + 2] / T + goa.dy - goa.y0) / goa.th; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mat.map = goa.tex;
    // and all of Goa from space (tools/goa_sat.py), once it is in: the land in its satellite colours to the horizon
    const satOn = { value: 0 }, satTex = new THREE.Texture();
    satTex.colorSpace = THREE.SRGBColorSpace; satTex.anisotropy = 16;
    goaSat.then(img => { if (img) { satTex.image = img; satTex.needsUpdate = true; satOn.value = 1; } });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uGoaSat = { value: satTex }; sh.uniforms.uGoaSatOn = satOn;
      sh.vertexShader = 'attribute float aLit; varying float vLit;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLit = aLit;');
      sh.fragmentShader = 'varying float vLit; uniform sampler2D uGoaSat; uniform float uGoaSatOn;\n' + SAT_GRADE + FAR_NOISE + sh.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
        vec4 goaC = texture2D(map, vMapUv);
        float goaWater = step(goaC.g + 0.05, goaC.b) * step(0.06, goaC.b);
        goaC.rgb = mix(goaC.rgb, vec3(0.011, 0.058, 0.117), goaWater);   // the picture's sea in the sea's slate
        vec3 sp = texture2D(uGoaSat, vMapUv).rgb; float hasSat = uGoaSatOn * step(0.004, sp.r + sp.g + sp.b);   // black: no satellite there
        goaC.rgb = mix(goaC.rgb, satGrade(sp), hasSat * (1.0 - goaWater) * (1.0 - 0.45 * smoothstep(0.35, 0.6, dot(goaC.rgb, vec3(0.33)))));
        float inGoa = step(0.0, vMapUv.x) * step(vMapUv.x, 1.0) * step(0.0, vMapUv.y) * step(vMapUv.y, 1.0) * step(0.18, goaC.r + goaC.g + goaC.b);
        // past Goa's map (the Konkan to the north, Karnataka's Ghats east and south) there is no picture: a patchwork in
        // the satellite's own colours instead of one flat green, dark forest and olive with red laterite clearings, more
        // forest the higher it is, lit by the slopes (17 Dec 2026: the user's "plain green surface" from Vazare)
        if ((inGoa < 0.5 || (hasSat < 0.5 && goaWater < 0.5 && uGoaSatOn > 0.5)) && vColor.b < vColor.g * 0.9) {   // (land: the sea's vertex colour is bluer)
          vec2 q = vCanWp.xz;
          float n1 = farN(q / 2600.0) * 0.55 + farN(q / 800.0 + 7.3) * 0.3 + farN(q / 230.0 + 1.7) * 0.15;
          float n2 = farN(q / 300.0 + 3.1) * 0.7 + farN(q / 90.0 + 5.9) * 0.3;
          vec3 fc = mix(vec3(0.04, 0.09, 0.032), vec3(0.13, 0.15, 0.065), smoothstep(0.45, 0.7, n1));      // forest to olive
          fc = mix(fc, vec3(0.27, 0.15, 0.085), smoothstep(0.64, 0.74, n2) * smoothstep(0.4, 0.62, n1));   // small laterite clearings
          fc = mix(fc, vec3(0.04, 0.09, 0.032), smoothstep(250.0, 700.0, vCanWp.y) * 0.6);                 // the high Ghats wooded
          goaC.rgb = fc; inGoa = 1.0;   // drawn as the picture is (shaded by the slope below)
        }
        diffuseColor.rgb *= mix(vColor, goaC.rgb * vLit, inGoa);`);
      withCanopy(sh, 'diffuseColor.rgb *= mix(vColor, goaC.rgb * vLit, inGoa);', 'texture2D(map, vMapUv).rgb * inGoa');   withHillWood(sh, 'vLit');   // (woods found from the map's paint)   // the woods with their crowns, matching the 3D trees where they meet
    };
    mat.customProgramCacheKey = () => 'horizon-goa';
  }
  const group = new THREE.Group(); group.name = 'horizon';
  const land = new THREE.Mesh(geo, mat); land.frustumCulled = false; group.add(land);
  // the open sea beyond: one wide sheet, a little under the coast
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000).rotateX(-Math.PI / 2).translate(d.W * T / 2, -14, d.H * T / 2), new THREE.MeshBasicMaterial({ color: SEA }));
  { const sm = sea.material as THREE.MeshBasicMaterial;   // the moon's path on the open sea (world/moon.ts)
    sm.onBeforeCompile = sh => { Object.assign(sh.uniforms, moonUniforms);
      sh.vertexShader = 'varying vec3 vMW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMW = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vMW;\n' + MOON_GLINT + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += moonGlint(vMW);\n#include <opaque_fragment>'); };
    sm.customProgramCacheKey = () => 'sea-moon'; }
  sea.frustumCulled = false; group.add(sea);
  group.userData.mats = [mat, sea.material];
  // clouds: soft cumulus piled up round the horizon, as over Goa most afternoons (a few painted puffs, drawn once)
  const puff = (seed: number) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d')!;
    let r = seed; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 26; i++) {
      const cx = 40 + rnd() * 176, cy = 70 + rnd() * 30 - Math.abs(cx - 128) * 0.15, rad = 18 + rnd() * 30 * (1 - Math.abs(cx - 128) / 160);
      const gr = x.createRadialGradient(cx, cy - rad * 0.3, rad * 0.1, cx, cy, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(244,240,232,0.8)'); gr.addColorStop(1, 'rgba(230,226,220,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const tex = [1, 2, 3, 4].map(k => puff(k * 7919));
  const cmats: THREE.SpriteMaterial[] = [];
  const cxm = d.W * T / 2, czm = d.H * T / 2;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2 + Math.sin(i * 12.9) * 0.08, R = 38000 + ((i * 7) % 11) * 3500, w = 9000 + ((i * 13) % 7) * 1800;
    const m = new THREE.SpriteMaterial({ map: tex[i % 4], transparent: true, depthWrite: false, fog: false, opacity: 0.75 }); cmats.push(m);
    const sp = new THREE.Sprite(m); sp.scale.set(w * 0.75, w * 0.38, 1);
    sp.position.set(cxm + Math.cos(a) * R, 1800 + ((i * 5) % 4) * 500, czm + Math.sin(a) * R); sp.renderOrder = -1; group.add(sp);
  }
  group.userData.clouds = cmats;
  // the far land's height at a point (this piece's metres): for the sharp pictures of the pieces round this one
  group.userData.heightAt = (x: number, z: number) => {
    const fi = ((x - d.W * T / 2) / kx + clon - f.w) / dlo, fj = ((clat - (z - d.H * T / 2) / ky) - f.s) / dla;
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const h = (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
    return h > 0 ? h : -6;
  };
  return group;
}

/** The whole map as seen from high up: its picture (the minimap's: fields, water, houses and roads) draped over the
 *  ground on a 100 m grid. It is drawn behind the town with the far land, so past where the town is drawn in detail
 *  (and from the plane high up) the taluka below still shows its roads, villages and rivers. */
export function buildOverview(d: PanjimData, g: { groundAt(x: number, z: number): number; isWet(x: number, z: number): boolean }, base: HTMLCanvasElement, satKey: string | null = null): THREE.Mesh {
  const k = Math.min(1, 2048 / Math.max(base.width, base.height)), cv = document.createElement('canvas');
  cv.width = Math.round(base.width * k); cv.height = Math.round(base.height * k); cv.getContext('2d')!.drawImage(base, 0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
  const S = 5, nx = Math.floor(d.W / S) + 1, ny = Math.floor(d.H / S) + 1, pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), idx: number[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = Math.min(d.W, i * S) * T, z = Math.min(d.H, j * S) * T, k2 = j * nx + i;
    pos[k2 * 3] = x; pos[k2 * 3 + 1] = g.isWet(x, z) && g.groundAt(x, z) < 1.5 ? -0.5 : g.groundAt(x, z) + 1; pos[k2 * 3 + 2] = z;   // (down to the sea only where it is the sea's water: a pond up on the land lies at its own height)
    uv[k2 * 2] = x / (d.W * T); uv[k2 * 2 + 1] = 1 - z / (d.H * T);
  }
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const om = new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // the land's own colours from the satellite (Sentinel-2, 10 m), as the 3D ground has them: the Ghats' dark forest varying
  // wood to wood, red-brown laterite and the pale mine pits, olive fields, straight from the picture (canopy.ts satLand)
  const st = satKey ? satTexture(satKey) : null;
  om.onBeforeCompile = sh => {
    if (st) satLand(sh, st.tex, st.on);
    withCanopy(sh); seaTone(sh); withHillWood(sh);
  };
  om.customProgramCacheKey = () => st ? 'overview-sat' : 'overview-canopy';   // the woods with their crowns
  const m = new THREE.Mesh(geo, om); m.name = 'overview'; m.frustumCulled = false; m.renderOrder = 1;
  return m;
}

/** The picture of all of Goa and where it lies: x0, y0 its corner in the home map's tiles, tw, th its size in tiles, and
 *  dx, dy this piece's corner in the home map's tiles. Null on a day trip (not on the Goa grid) or if it cannot load. */
async function goaPicture(d: PanjimData) {
  const got = await goaMap; if (!got) return null;   // (a day trip, or it cannot load)
  const { m, img } = got;
  const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; tex.needsUpdate = true;
  const pc = d.piece ?? { r: 0, c: 0 };
  return { tex, x0: m.x0, y0: m.y0, tw: m.w * m.px, th: m.h * m.px, dx: pc.c * d.W, dy: -pc.r * d.H };
}

/** Day and night: the far land darkens with the light. */
export function lightHorizon(g: THREE.Group, dark: number, dusk = 0, moon = 1, wet = 0) {   // moon: the night's light against the old fixed one (world/moon.ts), so the far land and the near ground dim alike
  for (const m of g.userData.mats as THREE.MeshBasicMaterial[]) { const base = (m.userData.base ??= m.color.clone()) as THREE.Color; m.color.copy(base).multiplyScalar(1 - dark + dark * 0.2 * moon); }   // each keeps its own colour (the open sea is blue)
  for (const m of g.userData.clouds as THREE.SpriteMaterial[]) { m.color.setRGB(1, 1 - dusk * 0.4, 1 - dusk * 0.55).multiplyScalar((1 - dark * 0.85) * (1 - wet * 0.55)); m.opacity = (0.75 - dark * 0.45) * (1 - wet * 0.25); }   // (in the rain: grey, under the storm banks)   // lit orange and pink at sunset
}
