// The realistic High look, a pilot (?aaa=1, computers only, 23 Dec 2026). Everyone else sees the approved look unchanged.
//
// Every surface in the game is drawn with a plain matt material: one colour, no roughness, nothing reflected. Here those
// same materials are upgraded where they stand, without swapping them (their own shader code keeps working):
//  - surface detail by what a thing is made of (asphalt, plaster, stone, bark, soil, cloth): bumps, tone and roughness
//    from one small set of tiling textures made in code when the game starts, so nothing is downloaded
//  - the sun's highlight by roughness, and the sky reflected at glancing angles, in window glass and in car paint
//  - leaves cut out of a drawn sprig, with the sun shining through them
// and the light itself: a stronger white sun, a natural blue sky, paler haze, a neutral grade.
import * as THREE from 'three';

const PHONE = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)));
/** Only on our own computers and the test link, never on the live site, whatever the link says (the user, 25 Dec 2026: not ready, worked on apart). */
const TRYOUT = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|(town-)?test\.virtual-goa\.pages\.dev)$/.test(location.hostname);
export const AAA = TRYOUT && /[?&](aaa|ride)=1(&|$)/.test(location.search) && !/[?&]aaa=0(&|$)/.test(location.search) && !PHONE;   // (the scooter ride's test street too)
/** (to see and time one step at a time: ?aaastep=1 light only, 2 and materials, 3 and trees, 4 and cars and people) */
export const STEP = AAA ? Number(new URLSearchParams(location.search).get('aaastep') ?? 4) : 0;

// ---------------------------------------------------------------- the light
const V = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);
const skyTop = { value: V(0.13, 0.3, 0.72) }, skyLow = { value: V(0.62, 0.78, 0.98) }, bounce = { value: V(0.2, 0.17, 0.13) };

/** How the picture is exposed and graded. (26 Dec 2026: a film curve that greys strong colours, AgX, was pulled back with extra colour and contrast on top: washed out in the sun, black in the shade. Now a curve that leaves paint its own colour, and next to nothing on top.) */
export const aaaTone = { expose: 1, sat: 1.06, con: 0.15 };
/** The sun and the sky's light by day (k: 0 day, 1 night; eve: 0..1 towards sunset). The night stays the game's own. */
export function aaaLight(k: number, eve: number, wet: number, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight) {
  const day = (1 - k) * (1 - wet * 0.8);
  sun.intensity = THREE.MathUtils.lerp(sun.intensity, 3.8, day); sun.color.lerp(V(1, 0.93, 0.82).lerp(V(1, 0.6, 0.32), eve), day);
  hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, 3, day); hemi.color.lerp(V(0.84, 0.9, 1), day); hemi.groundColor.lerp(V(0.78, 0.62, 0.45), day);   // (plenty of light from the sky: shade at noon in Goa is open and full of colour, not black, and only a little blue; more thrown up warm from the street)
  aaaTone.expose = 1 - 0.1 * day + 0.3 * wet * (1 - k); aaaTone.sat = 1.06; aaaTone.con = 0.15;
  const b = 0.04 + 0.96 * (1 - k);
  skyTop.value.setRGB(0.13, 0.3, 0.72).multiplyScalar(b); skyLow.value.setRGB(0.62, 0.78, 0.98).lerp(V(1, 0.62, 0.38), eve * 0.6).multiplyScalar(b); bounce.value.setRGB(0.2, 0.17, 0.13).multiplyScalar(b);
}

// ---------------------------------------------------------------- the detail textures (made in code)
const S = 512;
/** Tiling noise: `c` cells across the tile, smooth between them. */
function noise(c: number, seed: number): (x: number, y: number) => number {
  const g = new Float32Array(c * c); let s = seed * 7919 + 13; for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
  return (x, y) => {
    const u = x / S * c, v = y / S * c, i = Math.floor(u), j = Math.floor(v); let fx = u - i, fy = v - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = g[(j % c) * c + i % c], b = g[(j % c) * c + (i + 1) % c], d = g[((j + 1) % c) * c + i % c], e = g[((j + 1) % c) * c + (i + 1) % c];
    return (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
  };
}
/** One surface: its height, tone (1 = as painted) and roughness (0.5 = as the material says) at each point. */
type Tile = { h: Float32Array; t: Float32Array; r: Float32Array };
const blank = (): Tile => ({ h: new Float32Array(S * S), t: new Float32Array(S * S).fill(1), r: new Float32Array(S * S).fill(0.5) });
const each = (f: (x: number, y: number, i: number) => void) => { for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) f(x, y, i); };
function rng(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/** Rolled asphalt: crushed stone of every size in dark binder. */
function asphalt(): Tile {
  const o = blank(), rnd = rng(77), a = noise(6, 1), b = noise(24, 2), c = noise(128, 3);
  each((x, y, i) => { o.h[i] = 0.25 * c(x, y); o.t[i] = 0.66 + 0.12 * a(x, y) + 0.1 * b(x, y); o.r[i] = 0.42; });
  for (let k = 0; k < 15000; k++) {
    const cx = rnd() * S, cy = rnd() * S, R = 1.2 + Math.pow(rnd(), 2.4) * 4.2, top = 0.35 + rnd() * 0.5, tone = 0.8 + Math.pow(rnd(), 1.5) * 0.75, sq = 0.65 + rnd() * 0.35, an = rnd() * 3.14, ca = Math.cos(an), sa = Math.sin(an), n = Math.ceil(R);
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) {
      const u = (dx * ca + dy * sa) / R, v = (-dx * sa + dy * ca) / (R * sq), q = u * u + v * v; if (q > 1) continue;
      const i = ((Math.floor(cy) + dy + S) % S) * S + (Math.floor(cx) + dx + S) % S, h = top * (1 - q * q * 0.7); if (h > o.h[i]) { o.h[i] = h; o.t[i] = tone; o.r[i] = 0.55 + rnd() * 0.06; }
    }
  }
  return o;
}
/** Lime plaster: fine sand, the trowel's slow waves, hairline cracks, rain-worn patches. */
function plaster(): Tile {
  const o = blank(), a = noise(4, 5), b = noise(11, 6), c = noise(40, 7), d = noise(200, 8), e = noise(7, 9);
  each((x, y, i) => { const w = a(x, y) * 0.55 + b(x, y) * 0.3 + c(x, y) * 0.15, crack = Math.abs(e(x, y) * 0.75 + c(x, y) * 0.25 - 0.5) < 0.0035 ? 1 : 0, worn = Math.max(0, w - 0.6) * 2.4;
    o.h[i] = w * 1.5 + d(x, y) * 0.13 - crack * 0.18; o.t[i] = 0.92 + 0.13 * w + 0.05 * d(x, y) - crack * 0.16 - worn * 0.2; o.r[i] = 0.45 + 0.15 * c(x, y); });
  return o;
}
/** Cast concrete and cut stone: grain, pits and stains. */
function stone(): Tile {
  const o = blank(), rnd = rng(31), a = noise(5, 11), b = noise(18, 12), c = noise(70, 13), d = noise(256, 14);
  each((x, y, i) => { o.h[i] = 0.5 * b(x, y) + 0.28 * c(x, y) + 0.2 * d(x, y); o.t[i] = 0.8 + 0.17 * a(x, y) + 0.12 * c(x, y) + 0.1 * d(x, y); o.r[i] = 0.4 + 0.2 * b(x, y); });
  for (let k = 0; k < 900; k++) { const cx = Math.floor(rnd() * S), cy = Math.floor(rnd() * S), R = 1 + Math.floor(rnd() * 2.4); for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) { const i = ((cy + dy + S) % S) * S + (cx + dx + S) % S; o.h[i] -= 0.3; o.t[i] *= 0.8; } }
  return o;
}
/** Bark: long furrows up the trunk between corky ridges. */
function bark(): Tile {
  const o = blank(), a = noise(9, 21), b = noise(26, 22), c = noise(90, 23), d = noise(5, 24);
  each((x, y, i) => { const wx = (x + (a(x, y) - 0.5) * 70 + S) % S, f = Math.abs(Math.sin(wx / S * Math.PI * 11)) * 0.7 + b(wx, (y * 0.35) % S) * 0.6; o.h[i] = Math.min(1, f) * 1.1 + 0.2 * c(x, y); o.t[i] = 0.5 + 0.55 * Math.min(1, f) + 0.15 * c(x, y) + 0.12 * d(x, y); o.r[i] = 0.55; });
  return o;
}
/** Bare soil and mown grass from above: clods, blades, litter. */
function soil(): Tile {
  const o = blank(), rnd = rng(91), a = noise(6, 31), b = noise(30, 32), c = noise(150, 33);
  each((x, y, i) => { o.h[i] = 0.5 * b(x, y) + 0.3 * c(x, y); o.t[i] = 0.62 + 0.2 * a(x, y) + 0.2 * b(x, y) + 0.12 * c(x, y); o.r[i] = 0.6; });
  for (let k = 0; k < 9000; k++) { let x = rnd() * S, y = rnd() * S; const an = rnd() * 6.283, L = 5 + rnd() * 10, tone = 0.75 + rnd() * 0.65, hh = 0.5 + rnd() * 0.5; for (let q = 0; q < L; q++) { const i = (Math.floor(y + S) % S) * S + Math.floor(x + S) % S; o.h[i] = Math.max(o.h[i], hh * (1 - q / L * 0.4)); o.t[i] = tone; x += Math.cos(an + q * 0.05); y += Math.sin(an + q * 0.05); } }
  return o;
}
/** Woven cloth. */
function cloth(): Tile {
  const o = blank(), a = noise(8, 41), b = noise(20, 42);
  each((x, y, i) => { const w = 0.5 + 0.5 * Math.sin(x * Math.PI / 4) * Math.sin(y * Math.PI / 4), f = Math.sin(a(x, y) * 14); o.h[i] = w * 0.25 + f * 0.7; o.t[i] = 0.9 + 0.1 * f + 0.1 * b(x, y); o.r[i] = 0.5; });
  return o;
}
function detail(): THREE.DataArrayTexture {
  const t0 = performance.now(), tiles: [Tile, number][] = [[asphalt(), 2.2], [plaster(), 5], [stone(), 2.6], [bark(), 3.2], [soil(), 2], [cloth(), 2.4]], D = new Uint8Array(S * S * 4 * tiles.length);
  tiles.forEach(([o, k], n) => each((x, y, i) => {
    const l = o.h[y * S + (x + S - 1) % S], r = o.h[y * S + (x + 1) % S], u = o.h[((y + S - 1) % S) * S + x], d = o.h[((y + 1) % S) * S + x], nx = (l - r) * k, ny = (u - d) * k, L = Math.hypot(nx, ny, 1), j = (n * S * S + i) * 4;
    D[j] = 128 + 127 * nx / L; D[j + 1] = 128 + 127 * ny / L; D[j + 2] = Math.max(0, Math.min(255, o.t[i] * 128)); D[j + 3] = Math.max(0, Math.min(255, o.r[i] * 255));
  }));
  const t = new THREE.DataArrayTexture(D, S, S, tiles.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  console.info('aaa detail textures', Math.round(performance.now() - t0), 'ms'); return t;
}
/** A sprig of leaves: fourteen pointed leaves along a twig, each its own green, pale along the rib. */
function sprig(): THREE.CanvasTexture {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d')!, rnd = rng(5);
  const leaf = (x: number, y: number, a: number, L: number, tone: number) => {
    c.save(); c.translate(x, y); c.rotate(a); const w = L * 0.2, g = c.createLinearGradient(0, -w, 0, w), v = (k: number) => `rgb(${Math.round(210 * tone * k)},${Math.round(228 * tone * k)},${Math.round(190 * tone * k)})`;
    g.addColorStop(0, v(1.08)); g.addColorStop(0.49, v(0.96)); g.addColorStop(0.51, v(0.72)); g.addColorStop(1, v(0.84));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.25, -w * 1.5, L * 0.7, -w * 1.1, L, 0); c.bezierCurveTo(L * 0.7, w * 1.1, L * 0.25, w * 1.5, 0, 0); c.fill();
    c.strokeStyle = v(1.18); c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.95, 0); c.stroke(); c.restore();
  };
  // a loose cluster of small leaves, thinning out to a ragged edge: dark ones behind, sunlit ones over them
  for (let k = 0; k < 6; k++) { const a = rnd() * 6.283; c.strokeStyle = 'rgb(96,82,58)'; c.lineWidth = 3; c.beginPath(); c.moveTo(256, 256); c.lineTo(256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); c.stroke(); }
  for (let k = 0; k < 330; k++) {
    const front = k / 330, a = rnd() * 6.283, d = Math.pow(rnd(), 0.75) * 232, L = 24 + rnd() * 18;
    leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (rnd() - 0.5) * 2.6, L, front < 0.4 ? 0.14 + rnd() * 0.24 : 0.42 + front * 0.4 + rnd() * 0.42);
  }
  // (the clear part takes the leaves' green, or a pale rim shows round each leaf from far)
  const im = c.getImageData(0, 0, N, N), p = im.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 250) { const a = p[i + 3] / 255; p[i] = p[i] * a + 150 * (1 - a); p[i + 1] = p[i + 1] * a + 165 * (1 - a); p[i + 2] = p[i + 2] * a + 135 * (1 - a); if (p[i + 3] === 0) p[i + 3] = 1; } c.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t;
}
let det: { value: THREE.DataArrayTexture } | null = null, leafTex: { value: THREE.CanvasTexture } | null = null;
const shared = () => ({ uDet: det ??= { value: detail() }, uLeaf: leafTex ??= { value: sprig() }, uSkyTop: skyTop, uSkyLow: skyLow, uBounce: bounce });

/** Shadows: look at five points first and read all sixteen only at a shadow's edge (most of a street is plainly lit or plainly shaded). */
if (AAA) {
  // a lamp or headlight that is off by day costs nothing (kept in the count, so nothing is compiled anew at dusk)
  const lf = THREE.ShaderChunk as Record<string, string>, l0 = 'spotLight = spotLights[ i ];', lb = 'lights_fragment_begin';
  if (lf[lb].includes(l0)) lf[lb] = lf[lb].replace(l0, l0 + '\n\t\tif ( spotLight.color.r + spotLight.color.g > 0.0 ) {').replace(/(spotLightMap[\s\S]*?RE_Direct\( directLight[^;]*;\n)/, '$1\t\t}\n');
  lf[lb] = lf[lb].replace('directionalLight = directionalLights[ i ];', '$&\n\t\t#ifdef AAA_SUN\n\t\tAAA_SUN\n\t\t#endif');   // (from here on it is the sun, not a lamp)
  lf[lb] = lf[lb].replace(/(directionalLightShadow = [\s\S]*?directLight\.visible && receiveShadow)/, '$1 && dot( geometryNormal, directLight.direction ) > 0.0');   // (turned away from the sun: no need to ask)
  const c = THREE.ShaderChunk as Record<string, string>, k = 'shadowmap_pars_fragment', at = c[k].indexOf('SHADOWMAP_TYPE_PCF_SOFT'), i = c[k].indexOf('shadow = (', at), j = c[k].indexOf('* ( 1.0 / 9.0 );', i);
  if (at > 0 && i > at && j > i) { const e = j + '* ( 1.0 / 9.0 );'.length; c[k] = c[k].slice(0, i) + `
      float s5 = texture2DCompare(shadowMap, uv + vec2(-dx, -dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + vec2(2.0 * dx, -dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + vec2(-dx, 2.0 * dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + 2.0 * texelSize, shadowCoord.z) + texture2DCompare(shadowMap, uv, shadowCoord.z);
      if (s5 < 0.5) shadow = 0.0; else if (s5 < 4.5) ` + c[k].slice(i, e) + c[k].slice(e); }
}

/** The game's shaders work out their random noise by formula, up to forty times a pixel on the ground. The same noise, read from a picture
 *  of 256 x 256 random numbers (the blending between them done by the graphics chip), is one look-up each. */
let noiseTex: { value: THREE.DataTexture } | null = null;
function noiseMap(): { value: THREE.DataTexture } {
  if (noiseTex) return noiseTex; const D = new Uint8Array(65536), r = rng(77); for (let i = 0; i < 65536; i++) D[i] = Math.floor(r() * 256);
  const t = new THREE.DataTexture(D, 256, 256, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return noiseTex = { value: t };
}
const NOISE_FN = /(float \w+\(vec2 p\) \{ vec2 i = floor\(p\), f = fract\(p\); f = f \* f \* \(3\.0 - 2\.0 \* f\);)\s*return mix\(mix\([^;]*f\.y\); \}/g;
const fastNoise = (f: string) => { const g = f.replace(NOISE_FN, '$1 return texture2D(uNoise, (i + f + 0.5) / 256.0).r; }'); return g === f ? f : 'uniform sampler2D uNoise;\n' + g; };

// ---------------------------------------------------------------- the surfaces
/** What a thing is made of: its texture's layer, metres a tile, how bumpy, how much the texture changes its tone, roughness, reflectance. */
interface Kind { layer: number; tile: number; bump: number; tone: number; rough: number; f0: number; code?: string; leaf?: boolean }
const KINDS: Record<string, Kind> = {
  asphalt: { layer: 0, tile: 0.85, bump: 0.24, tone: 0.42, rough: 0.8, f0: 0.04, code: `
    { // long tyre-polished lanes and old oil, and the big slow blotches of a road laid in strips
      float bl = texture(uDet, vec3(q / 23.0, 1.0)).b * 2.0; diffuseColor.rgb *= mix(1.0, bl, 0.9) * vec3(0.92, 0.9, 0.88); aR -= (1.0 - bl) * 0.5; }` },
  paint: { layer: 0, tile: 1.3, bump: 0.45, tone: 0.45, rough: 0.6, f0: 0.04 },
  paving: { layer: 2, tile: 1.1, bump: 0.7, tone: 0.8, rough: 0.75, f0: 0.04 },
  wall: { layer: 1, tile: 2.6, bump: 0.22, tone: 0.65, rough: 0.85, f0: 0.035, code: `
    if (abs(nW.y) < 0.5) { // the monsoon's dark runs down from ledges and eaves
      float st = texture(uDet, vec3(q.x / 2.6, q.y / 19.0, 1.0)).b * 2.0; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.72, 0.68), smoothstep(1.0, 0.86, st) * 0.8); }` },
  front: { layer: 1, tile: 2.6, bump: 0.07, tone: 0.3, rough: 0.8, f0: 0.035 },   // (the ride street's fronts: painted plaster, with their own pictures of doors, goods and signs. As cut stone, every pit in the sides of a doorway was a lump of rock where the sun skims them)
  plain: { layer: 2, tile: 1.7, bump: 0.35, tone: 0.55, rough: 0.7, f0: 0.04 },
  soil: { layer: 4, tile: 1.6, bump: 0.8, tone: 0.95, rough: 0.95, f0: 0.02 },
  leaf: { layer: 3, tile: 1.1, bump: 0.9, tone: 0.9, rough: 0.62, f0: 0.04, leaf: true },
  car: { layer: 2, tile: 3, bump: 0, tone: 0, rough: 0.28, f0: 0.05 },
  cloth: { layer: 5, tile: 0.5, bump: 0.4, tone: 0.7, rough: 0.9, f0: 0.03, code: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.78) * 0.85;' },
};

const PARS = (k: Kind) => `
varying vec3 vViewPosition;
uniform highp sampler2DArray uDet; uniform vec3 uSkyTop; uniform vec3 uSkyLow; uniform vec3 uBounce;${k.leaf ? ' uniform sampler2D uLeaf;' : ''}
float aR = 0.8, aF = 0.04, aGlass = 0.0, aLeaf = 0.0, aLamp = 1.0;
#define AAA_SUN aLamp = 0.0;
struct AMat { vec3 diffuseColor; };
void RE_Direct_A(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in AMat material, inout ReflectedLight reflectedLight) {
  float nl = saturate(dot(geometryNormal, directLight.direction)); if (nl * directLight.color.r <= 0.0) return; vec3 irr = nl * directLight.color;
  reflectedLight.directDiffuse += irr * BRDF_Lambert(material.diffuseColor);
  vec3 h = normalize(directLight.direction + geometryViewDir); float nh = saturate(dot(geometryNormal, h)), nv = saturate(dot(geometryNormal, geometryViewDir)) + 1e-4, vh = saturate(dot(geometryViewDir, h));
  float a = aR * aR, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (3.14159 * d * d), Vis = 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-3), F = aF + (1.0 - aF) * pow(1.0 - vh, 5.0);
  reflectedLight.directDiffuse += irr * min(D * Vis * F, aLamp > 0.5 ? 0.03 : 12.0) * (1.0 - 0.95 * aLeaf);   // (a leaf seen edge on against the sun must not flash white; and the street lamps, all added up as one light, only glint: the scooter's black panel mirrored them as one great bulb, and was brass all night)
}
void RE_IndirectDiffuse_A(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in AMat material, inout ReflectedLight reflectedLight) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}
#define RE_Direct RE_Direct_A
#define RE_IndirectDiffuse RE_IndirectDiffuse_A
/** What a shiny thing in the street mirrors: the sky, the houses across the road round the horizon, the ground. */
vec3 aEnv(vec3 d, float r) {
  vec3 sky = mix(uSkyLow, uSkyTop, sqrt(max(d.y, 0.0)));
  if (r > 0.45) return mix(uBounce, sky, smoothstep(-0.35 - r * 0.3, 0.3 + r * 0.4, d.y));   // (a dull thing: no houses to make out in it)
  float az = atan(d.z, d.x), sk = 0.13 + 0.09 * sin(az * 5.0 + 1.0) + 0.05 * sin(az * 13.0), w = 0.02 + r * 0.6;
  vec3 town = uBounce * (1.0 + 0.5 * sin(az * 21.0)) * 1.3;
  return mix(mix(uBounce, town, smoothstep(-0.12 - w, 0.02 + w, d.y)), sky, smoothstep(sk - w, sk + w, d.y));
}
`;
const SURFACE = (k: Kind, facade: boolean, car: boolean) => `
  vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz), wP = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
  aR = ${k.rough.toFixed(3)}; aF = ${k.f0.toFixed(3)}; ${facade ? 'aGlass = clamp(glass, 0.0, 1.0);' : ''}
  { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); if (${facade ? 'false' : 'true'} && lum < 0.03 && diffuseColor.b > diffuseColor.r * 1.7 && diffuseColor.b > diffuseColor.g * 1.15) aGlass = 1.0; }
  ${k.leaf ? 'aLeaf = step(1.5, vLf.x);\n#ifdef USE_MAP\n aLeaf = 1.0;   // (the palms\' and casuarinas\' own frond cards)\n#endif\n if (aLeaf > 0.5) { aR = 0.8; aF = 0.015; normal = normalize(vNormal); nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz); }' : ''}
  if (aGlass < 0.5 && aLeaf < 0.5) {
    vec2 q; vec3 tU, tV; if (abs(nW.y) > 0.7) { q = wP.xz; tU = vec3(1.0, 0.0, 0.0); tV = vec3(0.0, 0.0, 1.0); } else { vec2 h2 = normalize(nW.xz + 1e-5); tU = vec3(-h2.y, 0.0, h2.x); tV = vec3(0.0, 1.0, 0.0); q = vec2(dot(wP.xz, tU.xz), wP.y); }
    ${k.tone || k.bump ? `vec4 d1 = texture(uDet, vec3(q / ${k.tile.toFixed(2)}, ${k.layer}.0)), d2 = texture(uDet, vec3(q / ${(k.tile * 6.7).toFixed(2)} + 0.37, ${k.layer}.0));
    diffuseColor.rgb *= mix(1.0, d1.b * 2.0, ${k.tone.toFixed(2)}) * mix(1.0, d2.b * 2.0, ${(k.tone * 0.6).toFixed(2)});
    normal = normalize(normal + mat3(viewMatrix) * (tU * (d1.r + d2.r * 0.5 - 0.753) + tV * (d1.g + d2.g * 0.5 - 0.753)) * ${(k.bump * 2).toFixed(2)});
    aR = clamp(aR + (d1.a - 0.5) * 0.4, 0.2, 1.0);` : ''}
    ${k.code ?? ''}
  }
  if (aGlass > 0.5) { aR = 0.09; aF = 0.06; diffuseColor.rgb *= 0.45; }
  ${car ? 'if (aGlass < 0.5) { float l2 = dot(diffuseColor.rgb, vec3(0.33)); if (l2 < 0.012) { aR = 0.7; aF = 0.04; } }' : ''}
`;
const AFTER = (k: Kind) => `
  { vec3 vD = normalize(vViewPosition); float nv2 = saturate(dot(normal, vD)); vec3 rW = (vec4(reflect(-vD, normal), 0.0) * viewMatrix).xyz;
    float fr = aF + (max(1.0 - aR, aF) - aF) * pow(1.0 - nv2, 5.0); reflectedLight.indirectDiffuse *= 1.0 - fr;
    reflectedLight.indirectDiffuse += aEnv(rW, aR) * fr * mix(1.0, 0.55, aR) * (1.0 - 0.8 * aLeaf); }
  ${k.leaf ? `if (aLeaf > 0.5) { // the sun through the leaves: yellow-green, strongest looking towards it, and light scattered about inside the crown
    #if NUM_DIR_LIGHTS > 0
    vec3 sD = directionalLights[0].direction; float thr = pow(saturate(dot(-normalize(vViewPosition), -sD) * -0.5 + 0.5), 2.0), up2 = nW.y * 0.5 + 0.5;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.05, 1.1, 0.4) * directionalLights[0].color * (0.05 + 0.09 * thr) * (0.35 + 0.65 * up2);
    #endif
  }` : ''}
`;

const done = new WeakSet<THREE.Material>();
/** Upgrade one material in place. */
function upgrade(m: THREE.Material, name: string, facade = false) {
  if (done.has(m)) return; done.add(m);
  const k = KINDS[name], was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), toon = (m as THREE.MeshToonMaterial).isMeshToonMaterial, car = name === 'car';
  if (k.leaf) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r); Object.assign(sh.uniforms, shared()); sh.uniforms.uNoise = noiseMap(); sh.fragmentShader = fastNoise(sh.fragmentShader);
    const T = toon ? 'toon' : 'lambert'; let f = sh.fragmentShader;
    if (!f.includes(`#include <lights_${T}_pars_fragment>`)) return;
    if (k.leaf) {
      sh.vertexShader = 'varying vec2 vLf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLf = uv;');
      f = 'varying vec2 vLf;\n' + f.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        if (vLf.x > 1.5) { vec4 lf = texture2D(uLeaf, vLf - 2.0); vec2 lw = fwidth(vLf) * 512.0; float mip = max(0.0, log2(max(lw.x, lw.y) + 1e-4)); if (lf.a * (1.0 + mip * 0.28) < 0.45) discard; diffuseColor.rgb *= lf.rgb * vec3(1.32, 1.5, 0.98); }`);
    }
    sh.fragmentShader = f.replace(`#include <lights_${T}_pars_fragment>`, PARS(k)).replace(`#include <lights_${T}_fragment>`, 'AMat material; material.diffuseColor = diffuseColor.rgb;')
      .replace('#include <emissivemap_fragment>', SURFACE(k, facade, car) + '\n#include <emissivemap_fragment>').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + AFTER(k));
  };
  m.customProgramCacheKey = () => `aaa-${name}-${facade ? 1 : 0}|` + key; m.needsUpdate = true;
}

/** The shadow of a leaf sprig: the leaves, not the square they are drawn on. */
let leafDepth: THREE.MeshDepthMaterial | null = null;
function leafShadow(): THREE.MeshDepthMaterial {
  if (leafDepth) return leafDepth;
  leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  leafDepth.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uLeaf: shared().uLeaf });
    sh.vertexShader = 'varying vec2 vLf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLf = uv;');
    sh.fragmentShader = 'varying vec2 vLf; uniform sampler2D uLeaf;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (vLf.x > 1.5 && texture2D(uLeaf, vLf - 2.0).a < 0.4) discard;'); };
  leafDepth.customProgramCacheKey = () => 'aaa-leaf-depth'; return leafDepth;
}

/** Which surface a mesh is, by its material and where it hangs in the scene. */
function kindOf(m: THREE.Material, path: string, leafy: boolean): string | null {
  if (leafy) return 'leaf';
  let key = String(m.customProgramCacheKey.call(m)); if (key.length > 40) key = '';   // (no key of its own: three.js gives the shader hook's source, whose words mean nothing here)
  if (key.startsWith('wear-asphalt')) return 'asphalt'; if (key.startsWith('wear-paint')) return 'paint'; if (key.startsWith('wear-pavement') || key === 'kerb') return 'paving';
  if (key.startsWith('soft-light')) return 'front';
  if (key === 'near-trees') return STEP >= 3 ? 'leaf' : null;
  if (/ground|terrain|plots/.test(key)) return 'soil';
  if (/crowd|people|child|npc/i.test(path) || (m as THREE.MeshToonMaterial).isMeshToonMaterial) return STEP >= 4 ? 'cloth' : null;
  if (/car|traffic|vehicle|bus|scooter|jeep/i.test(path)) return STEP >= 4 ? 'car' : 'plain';
  if (/building|fontainhas/i.test(path) || key === 'clear-model' || key === 'lit-panes') return 'wall';
  if (/water|sea|sky|cloud|glow|lamp|horizon|far|boat|birds|spray|falls/i.test(path + key)) return null;
  return 'plain';
}
let wait = 0;
/** Is this still in the plain look? Then it is upgraded in the next frame. (Shown plain first, its shader was made twice, the second time in full view: 0.27 s.) */
export function aaaPlain(o: THREE.Object3D): boolean {
  const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (STEP < 2 || !m || Array.isArray(m) || !(o as THREE.Mesh).isMesh || o.userData.ink || done.has(m) || !(m.isMeshLambertMaterial || (m as unknown as THREE.MeshToonMaterial).isMeshToonMaterial)) return false;
  wait = 0; return true;
}
/** Every so often: upgrade what has been built since. */
/** (`all`: under the loader, the trees not shown yet too, so their shaders are made in the right look) */
export function aaaTick(scene: THREE.Scene, dt: number, all = false) {
  if (STEP < 2 || (wait -= dt) > 0) return; wait = 0.7;
  const walk = (o: THREE.Object3D, path: string) => {
    if (o.name) path += '/' + o.name;
    if (o.renderOrder === 0 && (o as THREE.Mesh).isMesh) {   // houses first, then what stands on the ground, the ground itself after: what is behind or under them is then not painted at all
      if (path.startsWith('/buildings')) o.renderOrder = -3; else if (/\/(trees|crowd|traffic|parked cars|people|street lights)/.test(path) || (path.startsWith('/plots') && (o as THREE.InstancedMesh).isInstancedMesh)) o.renderOrder = -2;
    }
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !o.userData.ink) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const lam = (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshToonMaterial).isMeshToonMaterial; if (!lam) continue;
      if (!done.has(m)) { const k = kindOf(m, path, STEP >= 3 && !!mesh.geometry?.userData.leafUv); if (k) upgrade(m, k, k === 'wall' && String(m.onBeforeCompile).includes('float glass')); else done.add(m); }
      if (STEP >= 3 && !o.userData.leafSh && mesh.geometry?.userData.leafUv) { o.userData.leafSh = true; o.customDepthMaterial = leafShadow(); }
    }
    const hid = !all && o.name === 'trees'; for (const c of o.children) if (!hid || c.visible) walk(c, path);   // (tens of thousands of blocks of trees, nearly all out of sight)
  };
  walk(scene, '');
}

// ---------------------------------------------------------------- the trees
export const LEAFY = STEP >= 3;
/** A limb: a tapering tube from a to b, bending up on the way. */
export function limb(a: [number, number, number], b: [number, number, number], r0: number, r1: number, sag: number, sides = 7, segs = 4): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), mid = A.clone().lerp(B, 0.45); mid.y += sag; const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
  const g = new THREE.TubeGeometry(curve, segs, 1, sides, false), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i <= segs; i++) { const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * Math.pow(t, 0.8) + (i === 0 ? r0 * 0.12 : 0); for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j, k = r * (1 + 0.09 * Math.sin(j * 2.1 + i)); p.setXYZ(q, c.x + n.getX(q) * k, c.y + n.getY(q) * k, c.z + n.getZ(q) * k); } }
  return g;
}
