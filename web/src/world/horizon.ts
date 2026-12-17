// The horizon: the real land and sea for a hundred kilometres round the map (Goa, the Arabian Sea, the Western Ghats),
// from the Copernicus heights on a 600 m grid (tools/build_horizon.py). It is drawn first, in a scene of its own with
// the sky, and the game is drawn over it: wherever the game has nothing (past the haze, past the map's edge) the
// far hills and the sea show through, in the same haze.
import * as THREE from 'three';
import { withCanopy, seaTone } from './canopy';
import { satTexture } from './terrain';
import { T, type PanjimData } from './data';
import { LIGHT } from './look';
import { goaMap } from './goaPic';

interface Far { s: number; w: number; n: number; e: number; nx: number; ny: number; h: number[] }

const SEA = new THREE.Color(0x1c4560),   // slate blue, as the Arabian Sea off Goa from space (was 0x2b7891)
  SHORE = new THREE.Color(0xa7a06a), LOW = new THREE.Color(0x6f9450), MID = new THREE.Color(0x527d43), HIGH = new THREE.Color(0x4d6e55);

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
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, h = f.h[k], x = X(f.w + i * dlo), z = Z(f.s + j * dla);
    const onMap = x > 0 && z > 0 && x < d.W * T && z < d.H * T;
    pos[k * 3] = x; pos[k * 3 + 1] = (h > 0 ? h : -6) - (onMap ? 60 : 0); pos[k * 3 + 2] = z;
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
    mat.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute float aLit; varying float vLit;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLit = aLit;');
      sh.fragmentShader = 'varying float vLit;\n' + sh.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
        vec4 goaC = texture2D(map, vMapUv);
        goaC.rgb = mix(goaC.rgb, vec3(0.011, 0.058, 0.117), step(goaC.g + 0.05, goaC.b) * step(0.06, goaC.b));   // the picture's sea in the sea's slate
        float inGoa = step(0.0, vMapUv.x) * step(vMapUv.x, 1.0) * step(0.0, vMapUv.y) * step(vMapUv.y, 1.0) * step(0.18, goaC.r + goaC.g + goaC.b);
        diffuseColor.rgb *= mix(vColor, goaC.rgb * vLit, inGoa);`);
      withCanopy(sh, 'diffuseColor.rgb *= mix(vColor, goaC.rgb * vLit, inGoa);', 'goaC.rgb * inGoa');   // the woods with their crowns, matching the 3D trees where they meet
    };
    mat.customProgramCacheKey = () => 'horizon-goa';
  }
  const group = new THREE.Group(); group.name = 'horizon';
  const land = new THREE.Mesh(geo, mat); land.frustumCulled = false; group.add(land);
  // the open sea beyond: one wide sheet, a little under the coast
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000).rotateX(-Math.PI / 2).translate(d.W * T / 2, -14, d.H * T / 2), new THREE.MeshBasicMaterial({ color: SEA }));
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
  // wood to wood, red-brown laterite clearings and mine scars, dry tan plateaus, olive fields. Water, roads and houses keep
  // the map picture's paint (17 Dec 2026: the user's satellite references)
  const st = satKey ? satTexture(satKey) : null;
  om.onBeforeCompile = sh => {
    withCanopy(sh); seaTone(sh);
    if (!st) return;
    sh.uniforms.uSat = { value: st.tex }; sh.uniforms.uSatOn = st.on; sh.uniforms.uSatWH = { value: new THREE.Vector2(d.W * T, d.H * T) };
    sh.fragmentShader = 'uniform sampler2D uSat; uniform float uSatOn; uniform vec2 uSatWH;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      if (uSatOn > 0.5) {
        vec3 t = texture2D(map, vMapUv).rgb;
        float land = step(t.b * 1.05, t.g) * (1.0 - smoothstep(0.35, 0.55, dot(t, vec3(0.33))));   // not water (blue), not roads or houses (pale)
        vec2 su = vec2(vCanWp.x / uSatWH.x, 1.0 - vCanWp.z / uSatWH.y);
        vec3 sp = texture2D(uSat, su).rgb; float sL = dot(sp, vec3(0.3, 0.55, 0.15)); vec3 h2 = sp / max(sL, 1e-4);
        float gr = h2.g - 0.5 * (h2.r + h2.b), rd = h2.r - h2.g;
        vec3 pc = vec3(0.40, 0.34, 0.24);                                                   // dry tan ground
        pc = mix(pc, vec3(0.44, 0.22, 0.11), smoothstep(0.55, 0.85, rd) * smoothstep(0.3, 0.1, gr));   // red-brown laterite
        pc = mix(pc, vec3(0.22, 0.30, 0.10), smoothstep(-0.06, 0.04, gr));                  // fields and scrub, olive
        float lightW = clamp(sL / 0.06, 0.6, 1.3);                                          // the forest's own light and dark
        pc = mix(pc, vec3(0.05, 0.15, 0.045) * lightW, smoothstep(0.44, 0.52, gr));         // deep forest green
        diffuseColor.rgb = mix(diffuseColor.rgb, pc, 0.85 * land);
      }`);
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
export function lightHorizon(g: THREE.Group, dark: number, dusk = 0) {
  for (const m of g.userData.mats as THREE.MeshBasicMaterial[]) { const base = (m.userData.base ??= m.color.clone()) as THREE.Color; m.color.copy(base).multiplyScalar(1 - dark * 0.8); }   // each keeps its own colour (the open sea is blue)
  for (const m of g.userData.clouds as THREE.SpriteMaterial[]) { m.color.setRGB(1, 1 - dusk * 0.4, 1 - dusk * 0.55).multiplyScalar(1 - dark * 0.85); m.opacity = 0.75 - dark * 0.45; }   // lit orange and pink at sunset
}
