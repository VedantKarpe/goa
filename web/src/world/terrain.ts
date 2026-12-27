// The land and the water: one mesh for the ground (a vertex at every tile corner, heights from the survey, coloured by
// what the map says grows there) and one flat sheet for the river and the sea.
import { aguadaWalls } from '../areas/aguadaSite';
import { blurWeighted, spreadMax } from './blur';
import * as THREE from 'three';
import { LazyChunks } from './lazy';
import { Ground, T, WATER_Y, pts, inPoly, type PanjimData } from './data';
import { HILL_FOREST, hillWood } from './canopy'; import { farTrees } from './trees'; import { SHADE_GLSL, woodShade } from './forestTree'; import { NEW_LOOK, HORIZON, PAINTED, CLEAR, LIGHT } from './look'; import { jungleOf } from './patch'; import { GLEN_WOOD } from './glen';
import { goaMap } from './goaPic';
import { moonUniforms, MOON_GLINT } from './moon';
import { byBrook } from '../areas/tambdiSurlaSpot';
import { COUNTRY_GLSL, COUNTRY_FRAG, BROOK_FRAG, hasCountry, saltAt, farmAt, brookAt } from './country';

const TILE_COL: Record<string, [number, number, number]> = {
  G: [0.22, 0.38, 0.15], L: [0.22, 0.38, 0.15], R: [0.22, 0.38, 0.15], P: [0.44, 0.56, 0.28],
  F: [0.25, 0.42, 0.22], M: [0.22, 0.33, 0.21], S: [0.78, 0.68, 0.46], B: [0.78, 0.68, 0.46], W: [0.30, 0.40, 0.32],
};

const SUB = 4;

/** The khazan plots, in the graphics card: which plot a ground point is in, shared by the ground's patchwork and the
 *  crops growing on it (crops.ts) so the two always agree. Fields come in blocks of 480 m, each its grid turned its own
 *  way about the block's corner; plots 58 x 21 m. Returns (kind 0..1, shade 0..1, metres to the plot's edge); q: the
 *  point in the block's turned grid; the rice rows run along q.x. Kinds: under 0.22 olive (half grown), 0.55 lush
 *  lime-green rice, 0.67 dry olive, 0.79 ochre stubble, 0.9 bare brown earth, the rest flooded and ploughed. */
export const KHAZAN_GLSL = `
float khH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 khazanPlot(vec2 w, out vec2 q) {
  vec2 blk = floor(w / 480.0); float pa = 0.45 + (khH(blk + 7.7) - 0.5) * 1.4;
  q = mat2(cos(pa), -sin(pa), sin(pa), cos(pa)) * (w - blk * 480.0);
  vec2 cs = vec2(58.0, 21.0), cell = floor(q / cs), f = fract(q / cs), ed = min(f, 1.0 - f) * cs;
  return vec3(khH(cell + 0.37), khH(cell * 1.7 + 9.1), min(ed.x, ed.y));
}
`;

/** A beach's sand by its latitude, from photographs: Calangute and Baga golden-orange, Miramar beige-tan with a grey
 *  cast, Colva, Palolem and the south pale cream. */
function sandAt(lat: number): [number, number, number] {
  const N: [number, number, number] = [0.92, 0.64, 0.32], MID: [number, number, number] = [0.80, 0.69, 0.52], S: [number, number, number] = [0.94, 0.87, 0.70];
  const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const k = (x: number, e0: number, e1: number) => Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return lat >= 15.46 ? mix(MID, N, k(lat, 15.48, 15.51)) : mix(S, MID, k(lat, 15.33, 15.43));
}

/** Soft, irregular patches of red laterite earth: smooth value noise (no repeating bands). */
function hash(x: number, y: number) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - su) + hash(i + 1, j) * su) * (1 - sv) + (hash(i, j + 1) * (1 - su) + hash(i + 1, j + 1) * su) * sv;
}
function blotch(tx: number, ty: number) { const n = vnoise(tx / 6, ty / 6) * 0.65 + vnoise(tx / 2.2, ty / 2.2) * 0.35; return Math.max(0, n - 0.62) * 1.6; }   // ground vertices per tile edge: 5 m apart, so the shore can curve

/** How much land there is around each tile, blurred, so the shoreline comes out as smooth curves, not tile steps. */
/** Land (1) and water (0) at tile centres, smoothed so the shore drawn through them (where it is 0.5) is a smooth
 *  curve, not a staircase along the 20 m tiles. Every tile keeps its side (water stays under 0.5, land over it), so a
 *  creek one tile wide stays open; only the way between neighbouring centres is eased. Cached per ground. */
const fields = new WeakMap<Ground, Float32Array>();
export function landField(g: Ground): Float32Array {
  const got = fields.get(g); if (got) return got;
  const { W, H } = g; let f = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) f[i] = g.wet[i] === 1 ? 0 : 1;   // (ponds up on the land keep the land's height)
  for (let pass = 0; pass < 3; pass++) f = blurWeighted(f, W, H, [1, 2, 1]);   // a soft blur (1-2-1 each way)
  for (let i = 0; i < W * H; i++) f[i] = g.wet[i] === 1 ? Math.min(f[i], 0.4) : Math.max(f[i], 0.6);   // each tile stays on its own side
  fields.set(g, f); return f;
}

/** Ground darkening near buildings (soft contact shadows), 1 = none: set by main once the buildings are indexed. */
export const groundShade: { at: (X: number, Z: number) => number } = { at: () => 1 };

/** Which piece's satellite picture lies under this ground, and where this map sits in it (metres): a neighbouring
 *  block is a crop of its piece. */
export interface SatRef { key: string; ox: number; oz: number; w: number; h: number }

// the satellite pictures of the ground (Copernicus Sentinel-2, 7 February 2026, 10 m a pixel: public/data/sat), one per
// piece, loaded once and shared by every square of ground on it
const satCache = new Map<string, { tex: THREE.Texture; on: { value: number } }>();
/** A piece's picture has come (main.ts sends it to the graphics card then, not on first sight). */
export const satHooks = { loaded: (_t: THREE.Texture) => {} };
export function satTexture(key: string) {
  let s = satCache.get(key);
  if (!s) {
    const on = { value: 0 };
    const url = `${import.meta.env.BASE_URL}data/sat/${key}.jpg`;
    let tex: THREE.Texture;
    if (typeof createImageBitmap === 'function') {   // decoded off the main thread, and handed to the card on arrival: decoded and
      // sent on first sight, the next piece's picture was a quarter-second frame flying into it (17 Dec 2026)
      tex = new THREE.Texture(); tex.flipY = false;
      new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' }).load(url, bmp => { tex.image = bmp; tex.needsUpdate = true; on.value = 1; satHooks.loaded(tex); }, undefined, () => { on.value = 0; });
    } else tex = new THREE.TextureLoader().load(url, () => { on.value = 1; }, undefined, () => { on.value = 0; });
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;   // (the most the card allows: seen at a slant from a plane, the land stays sharp)
    satCache.set(key, s = { tex, on });
  }
  return s;
}

export function buildTerrain(d: PanjimData, g: Ground, solidAt: (X: number, Z: number) => boolean = () => false, roadAt: (X: number, Z: number) => number | null = () => null, sat: SatRef | null = null): THREE.Group {
  const { W, H } = d, field = landField(g), jungle = jungleOf(d);
  const landAt = (tx: number, ty: number) => {   // bilinear, tx/ty in tiles, sampled at tile centres
    const x = Math.max(0, Math.min(W - 1.001, tx - 0.5)), y = Math.max(0, Math.min(H - 1.001, ty - 0.5)), i = x | 0, j = y | 0, u = x - i, v = y - j;
    const F = (a: number, b: number) => field[(j + b) * W + i + a];
    return (F(0, 0) * (1 - u) + F(1, 0) * u) * (1 - v) + (F(0, 1) * (1 - u) + F(1, 1) * u) * v;
  };
  const smooth = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  // the ground in squares of C tiles (300 m), one mesh each, so the camera skips the squares it cannot see
  const C = 15, group = new THREE.Group(); group.name = 'terrain';
  // beside a street: how far the slanting sides of the ground's triangles would stand over the ground they are drawn for (a
  // twisting slope), and so come up through the road
  const D = T / SUB, sag = (x: number, z: number) => { const h = g.groundAt(x, z), f = (d: number) => (h + g.groundAt(x + d, z - d)) / 2 - g.groundAt(x + d / 2, z - d / 2); return Math.max(0, f(D) - 0.02, f(-D) - 0.02); };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (NEW_LOOK) groundDetail(mat, sat, g.patch ? [g.patch.ox + 4200, g.patch.oz + 1950, 800] : g.glen ? [g.glen.x, g.glen.z, GLEN_WOOD] : null, !g.patch && g.glen?.temple ? [g.glen.temple.x, g.glen.temple.z, 3000] : null);   // (the hills round the temple are green to their tops in the monsoon)
  // the bank where you stand before the Tambdi Surla falls, made again in metre squares: drawn every 5 m, it met the rock in long straight edges
  const bank = g.glen ? (() => { const [s, t] = g.glen.raw.m.stand, [x, z] = g.glen.world(s + 14, t - 8); return { x: Math.round(x / D) * D, z: Math.round(z / D) * D, r: 45 }; })() : null;
  const lazy = new LazyChunks();
  // which squares are made: the trees on a square wait for its ground (flying fast, a whole block's trees were up while
  // its ground was still coming, a slice a frame on a phone, and they stood on tall bare trunks over the far land below)
  const SW = Math.ceil(W / C), SH = Math.ceil(H / C), made = new Uint8Array(SW * SH);
  // which way each river tile runs, and how steeply (for the water drawn on it): from the heights of the river's own
  // tiles round it only, so a stream in a steep-sided valley runs down the valley, not across it towards its banks
  const isRiv = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && g.wet[j * W + i] === 2;
  const rivH = new Float32Array(W * H).fill(NaN), flow = new Float32Array(W * H * 2).fill(NaN);
  const riverH = (i: number, j: number) => {
    const k = j * W + i; if (!Number.isNaN(rivH[k])) return rivH[k];
    let s = 0, w = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (isRiv(i + a, j + b)) { const wt = 1 / (1 + a * a + b * b); s += g.heightAt((i + a + 0.5) * T, (j + b + 0.5) * T) * wt; w += wt; }
    return (rivH[k] = w ? s / w : 0);
  };
  const flowAt = (i: number, j: number): [number, number] => {   // the river's rise per metre (east, south)
    const k = (j * W + i) * 2; if (!Number.isNaN(flow[k])) return [flow[k], flow[k + 1]];
    const c = riverH(i, j), d1 = (a: number, b: number) => isRiv(i + a, j + b) ? riverH(i + a, j + b) : NaN;
    const one = (p: number, m: number) => !Number.isNaN(p) && !Number.isNaN(m) ? (p - m) / (2 * T) : !Number.isNaN(p) ? (p - c) / T : !Number.isNaN(m) ? (c - m) / T : 0;
    flow[k] = one(d1(1, 0), d1(-1, 0)); flow[k + 1] = one(d1(0, 1), d1(0, -1));
    return [flow[k], flow[k + 1]];
  };
  for (let j0 = 0; j0 < H; j0 += C) for (let i0 = 0; i0 < W; i0 += C) lazy.add(j0 * 4096 + i0, (i0 + C / 2) * T, (j0 + C / 2) * T, function* () {   // a few hundred points at a time
  const cw = Math.min(C, W - i0), chh = Math.min(C, H - j0);
  { let land = false; for (let j = Math.max(0, j0 - 1); j < Math.min(H, j0 + chh + 1) && !land; j++) for (let i = Math.max(0, i0 - 1); i < Math.min(W, i0 + cw + 1); i++) if (g.wet[j * W + i] !== 1) { land = true; break; } if (!land) { made[(j0 / C) * SW + i0 / C] = 1; return; } }   // all sea: no ground to draw
  for (const fine of bank && bank.x >= i0 * T && bank.x < (i0 + cw) * T && bank.z >= j0 * T && bank.z < (j0 + chh) * T ? [null, bank] : [null]) {
  const geo = fine ? new THREE.PlaneGeometry(fine.r * 2, fine.r * 2, LIGHT ? 60 : 90, LIGHT ? 60 : 90) : new THREE.PlaneGeometry(cw * T, chh * T, cw * SUB, chh * SUB);
  geo.rotateX(-Math.PI / 2);                     // lie flat: the plane's rows run along +Z (south)
  if (fine) geo.translate(fine.x, 0, fine.z); else geo.translate((i0 + cw / 2) * T, 0, (j0 + chh / 2) * T);
  const pos = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(pos.count * 3), aoc = new Float32Array(pos.count), wpk = new Float32Array(pos.count), wfl = new Float32Array(pos.count * 2), sdw = new Float32Array(pos.count * 2), pmg = new Float32Array(pos.count * 2), cty = new Float32Array(pos.count * 4);
  const country = NEW_LOOK && hasCountry(d);
  const SAND: [number, number, number] = [0.80, 0.70, 0.48];
  for (let v = 0; v < pos.count; v++) {
    if (v % 300 === 299) yield;
    const X = pos.getX(v), Z = pos.getZ(v), tx = X / T, ty = Z / T;
    const land = solidAt(X, Z) ? 1 : landAt(tx, ty), k = smooth(0.42, 0.58, land);   // the bank is built up under riverside streets
    const hl = g.drawnAt(X, Z);
    // under a street the ground sits a little lower than the road surface, so grass never pokes through it
    // under a street the ground lies just under its surface (it was dropped 0.35 m everywhere, and a wide road, level
    // from side to side over a slope, hung in the air at its edges: it read as a raised road with walls)
    const rs = roadAt(X, Z);
    pos.setY(v, rs !== null ? rs - 0.04 - sag(X, Z) : -2.2 + (hl + 2.2) * k - (solidAt(X, Z) ? 0.35 : 0) - (g.wild ? 7 * smooth(0.12, 0.5, g.wild.rock(X, Z)) + 9 * smooth(0.9, 0.99, g.wild.rock(X, Z)) : 0));   // (bare rock has a finer mesh of its own over it: world/dudhsagarFalls.ts)
    if (g.quay?.(X, Z)) pos.setY(v, -2.2);
    if (bank) { const e = Math.max(Math.abs(X - bank.x), Math.abs(Z - bank.z)); if (fine) {   // (humps underfoot; it breaks off raggedly where the rock comes out)
        const n = vnoise(X / 2.3, Z / 2.3) * 0.6 + vnoise(X / 0.9 + 40, Z / 0.9) * 0.4; pos.setY(v, pos.getY(v) + (n - 0.5) * 0.16 - 1.5 * smooth(0.10, 0.62, g.glen!.rock(X, Z) + (n - 0.5) * 0.8) - (e > bank.r - 0.1 ? 0.35 : 0));
      } else if (e < bank.r - D + 0.1) pos.setY(v, pos.getY(v) - 1.2); }
    const i = Math.min(W - 1, Math.floor(tx)), j = Math.min(H - 1, Math.floor(ty));
    const c = TILE_COL[d.rows[j][i]] || TILE_COL.G;
    const hk = 1 + Math.min(0.12, g.rawHeight(tx, ty) / 400);
    const jit = 0.94 + ((i * 73 + j * 37) % 11) / 90;
    const lat = c === TILE_COL.G || c === TILE_COL.L || c === TILE_COL.R ? blotch(tx, ty) : 0;
    // the colour blends between neighbouring tiles, the boundary wobbled by noise, so sand meets grass in an irregular
    // natural line rather than the 20 m squares of the map
    const wx = tx + (vnoise(tx / 1.7 + 11, ty / 1.7) - 0.5) * 1.3, wy = ty + (vnoise(tx / 1.7, ty / 1.7 + 7) - 0.5) * 1.3;
    const bx = Math.max(0, Math.min(W - 1.001, wx - 0.5)), by = Math.max(0, Math.min(H - 1.001, wy - 0.5)), bi = bx | 0, bj = by | 0, bu = bx - bi, bv = by - bj;
    const tc = (a: number, b2: number) => TILE_COL[d.rows[bj + b2][bi + a]] || TILE_COL.G;
    const c00 = tc(0, 0), c10 = tc(1, 0), c01 = tc(0, 1), c11 = tc(1, 1), sm2 = (t: number) => t * t * (3 - 2 * t), u2 = sm2(bu), v2 = sm2(bv);
    const mixc = (k2: number) => (c00[k2] * (1 - u2) + c10[k2] * u2) * (1 - v2) + (c01[k2] * (1 - u2) + c11[k2] * u2) * v2;
    let r0 = mixc(0) + (0.55 - mixc(0)) * lat, g0 = mixc(1) + (0.36 - mixc(1)) * lat, b0 = mixc(2) + (0.22 - mixc(2)) * lat;
    if (jungle) { const jg = jungle(X, Z) * 0.85; if (jg) { r0 += (0.10 - r0) * jg; g0 += (0.135 - g0) * jg; b0 += (0.05 - b0) * jg; } }   // the jungle floor at Dudhsagar: deep shade
    // a band of sand or mud along the water's edge
    const beach = (1 - smooth(0.58, 0.85, land)) * 0.85;
    // the new look: sand only where the map has a beach; elsewhere the shore is dark laterite rock
    let sandy = !NEW_LOOK;
    if (!sandy) for (let dj = -2; dj <= 2 && !sandy; dj++) for (let di = -2; di <= 2; di++) { const ch = d.rows[Math.max(0, Math.min(H - 1, j + dj))][Math.max(0, Math.min(W - 1, i + di))]; if (ch === 'B' || ch === 'S') { sandy = true; break; } }
    // each beach's own sand, as in the photographs: golden-orange and coarse in the north (Calangute, Baga), beige-tan
    // at Miramar, pale cream in the south (Colva, Palolem)
    const sandHere = NEW_LOOK ? sandAt(d.centre[0] - (Z - H * T / 2) / 110540) : SAND;
    const SH = sandy ? sandHere : [0.40, 0.29, 0.23];
    r0 += (SH[0] - r0) * beach; g0 += (SH[1] - g0) * beach; b0 += (SH[2] - b0) * beach;
    if (NEW_LOOK) {   // the map's sand tiles themselves, in that sand; and for the shader, how sandy and how wet it is here
      const ps = (a: number, b2: number) => { const ch = d.rows[bj + b2][bi + a]; return ch === 'S' || ch === 'B' ? 1 : 0; };
      const sa = (ps(0, 0) * (1 - u2) + ps(1, 0) * u2) * (1 - v2) + (ps(0, 1) * (1 - u2) + ps(1, 1) * u2) * v2;
      r0 += (sandHere[0] - r0) * sa; g0 += (sandHere[1] - g0) * sa; b0 += (sandHere[2] - b0) * sa;
      const s2 = Math.max(sa, sandy ? beach / 0.85 : 0);
      sdw[v * 2] = s2; sdw[v * 2 + 1] = sandy ? 1 - smooth(0.52, 0.8, land) : 0;   // the strip the waves wash over: dark, wet, shining
    }
    { // how much paddy (khazan fields) and mangrove the map has here, blended like the colours: for the shader's patchwork
      const pk2 = (a: number, b2: number, ch: string) => d.rows[bj + b2][bi + a] === ch ? 1 : 0, bl = (ch: string) => (pk2(0, 0, ch) * (1 - u2) + pk2(1, 0, ch) * u2) * (1 - v2) + (pk2(0, 1, ch) * (1 - u2) + pk2(1, 1, ch) * u2) * v2;
      pmg[v * 2] = bl('P'); pmg[v * 2 + 1] = bl('M');
    }
    if (country) { // the countryside from OpenStreetMap (world/country.ts): salt pans (not in the yards: OpenStreetMap's outlines take in houses at Batim), fields up on the land, streams in the woods
      const sa = saltAt(d, X, Z) && groundShade.at(X, Z) > 0.99 ? 1 : 0, fk = sa ? 0 : farmAt(d, X, Z);
      cty[v * 4] = sa; cty[v * 4 + 1] = fk === 1 ? 1 : 0; cty[v * 4 + 2] = fk === 2 ? 1 : 0; cty[v * 4 + 3] = brookAt(d, X, Z);
      if (sa || fk) { pmg[v * 2] = 0; pmg[v * 2 + 1] *= 1 - sa; }   // (not a khazan: its own fields)
    }
    { // a pond or tank up on the land: its water drawn on the ground (the sea's water sheet lies far below it)
      const pw = (a: number, b2: number) => g.wet[(bj + b2) * W + bi + a] === 2 ? 1 : 0, pk = g.glen?.owns(X, Z) || (g.glen?.temple && byBrook(d, g.glen.temple, X, Z)) ? 0 : (pw(0, 0) * (1 - u2) + pw(1, 0) * u2) * (1 - v2) + (pw(0, 1) * (1 - u2) + pw(1, 1) * u2) * v2;
      if (pk > 0) { const k3 = pk * 0.85; r0 += (0.2 - r0) * k3; g0 += (0.36 - g0) * k3; b0 += (0.36 - b0) * k3; }   // (a calm, green-tinged pond or wet field)
      // the new look draws the water itself over it (in the ground's shader): not under a bridge, a street or a house
      wpk[v] = rs !== null || solidAt(X, Z) ? 0 : pk;
      if (wpk[v] > 0.3) {   // the way it runs here: the river tiles' own slopes, blended like the water's outline
        let fx = 0, fz = 0, fw = 0;
        for (const [a, b2, wt] of [[0, 0, (1 - u2) * (1 - v2)], [1, 0, u2 * (1 - v2)], [0, 1, (1 - u2) * v2], [1, 1, u2 * v2]] as [number, number, number][]) if (pw(a, b2) && wt > 0) { const f = flowAt(bi + a, bj + b2); fx += f[0] * wt; fz += f[1] * wt; fw += wt; }
        if (fw > 0) { wfl[v * 2] = fx / fw; wfl[v * 2 + 1] = fz / fw; }
      }
    }
    aoc[v] = groundShade.at(X, Z);   // soft shadow pooling at the foot of walls (applied last, in the shader)
    col[v * 3] = r0 * hk * jit; col[v * 3 + 1] = g0 * hk * jit; col[v * 3 + 2] = b0 * hk * jit;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aoc', new THREE.BufferAttribute(aoc, 1)); geo.setAttribute('wpk', new THREE.BufferAttribute(wpk, 1)); geo.setAttribute('wfl', new THREE.BufferAttribute(wfl, 2)); geo.setAttribute('sdw', new THREE.BufferAttribute(sdw, 2)); geo.setAttribute('pmg', new THREE.BufferAttribute(pmg, 2)); geo.setAttribute('cty', new THREE.BufferAttribute(cty, 4));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData.cx = (i0 + cw / 2) * T; mesh.userData.cz = (j0 + chh / 2) * T;
  group.add(mesh); }
  made[(j0 / C) * SW + i0 / C] = 1;
  });
  group.userData.lazy = lazy;   // the ground's squares are made as the child comes near (main asks for them)
  /** Is the ground made all over the square of `half` metres round (x, z)? (this map's own metres; off the map: yes) */
  group.userData.ready = (x: number, z: number, half = 0): boolean => {
    const a = Math.max(0, Math.floor((x - half) / (C * T))), b = Math.min(SW - 1, Math.floor((x + half) / (C * T)));
    const c = Math.max(0, Math.floor((z - half) / (C * T))), e = Math.min(SH - 1, Math.floor((z + half) / (C * T)));
    for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) if (!made[j * SW + i]) return false;
    return true;
  };
  return group;
}

/** The water's clock (seconds), advanced by the game each frame. */
export const waterTime = { value: 0 };
/** Where the detailed 3D land ends (x, z, radius; radius 0: everywhere), set by main with the clip ring. The ground
 *  dissolves over the ring's outer quarter into the map picture drawn behind it, so there is no edge where the two meet
 *  (the user, 17 Dec 2026: the line seen from the plane once the haze no longer hid it). */
export const ringFade = { value: new THREE.Vector3(0, 0, 0) };
/** The ring the ground now being made dissolves by: a neighbouring block has one of its own (world/neighbours.ts). */
export const ringOf: { at: { value: THREE.Vector3 } } = { at: ringFade };
/** Past this piece's edges the sea sheet is water only where the picture of all of Goa (40 m a pixel) has water: the
 *  real sea and rivers of the next piece until its own ground comes in. It used to take each edge tile and stretch it
 *  out 2 km, so a river at the edge became a straight-edged band of water over the land (17 Dec 2026). Until the
 *  picture is in, only edges with no piece beyond (the open sea) carry on: uOpen is west, east, north, south. */
const waterPast = { uPic: { value: null as THREE.Texture | null }, uPicOn: { value: 0 }, uPicXf: { value: new THREE.Vector4() }, uOpen: { value: new THREE.Vector4(1, 1, 1, 1) } };
function watchWaterPast(d: PanjimData) {
  if ((d as { away?: string }).away) return;   // a day trip: not on the Goa grid
  const pc = d.piece ?? { r: 0, c: 0 };
  goaMap.then(got => {
    if (!got) return;
    const { m, idx, img } = got, has = (dr: number, dc: number) => idx.some(p => p.r === pc.r + dr && p.c === pc.c + dc);
    waterPast.uOpen.value.set(+!has(0, -1), +!has(0, 1), +!has(1, 0), +!has(-1, 0));
    const tex = new THREE.Texture(img); tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;   // (raw colours: only blue against green is asked)
    const tw = m.w * m.px, th = m.h * m.px, dx = pc.c * d.W, dy = -pc.r * d.H;   // the same placing as the far land's (horizon.ts)
    waterPast.uPicXf.value.set((dx - m.x0) / tw, 1 / (T * tw), 1 - (dy - m.y0) / th, -1 / (T * th));
    waterPast.uPic.value = tex; waterPast.uPicOn.value = 1;
  });
}

export function buildWater(d: PanjimData, g?: Ground, pad = 2000): THREE.Mesh { const it = waterSteps(d, g, pad); for (;;) { const r = it.next(); if (r.done) return r.value; } }
/** The same in small steps (a neighbouring block's water was 74 ms in one frame). */
export function* waterSteps(d: PanjimData, g?: Ground, pad = 2000): Generator<void, THREE.Mesh> {   // pad: metres of sea past the map's edges
  const geo = new THREE.PlaneGeometry(d.W * T + pad * 2, d.H * T + pad * 2);
  geo.rotateX(-Math.PI / 2); geo.translate((d.W * T) / 2, WATER_Y, (d.H * T) / 2);
  if (NEW_LOOK && g) { if (pad > 0) watchWaterPast(d); const m = new THREE.Mesh(geo, yield* newWater(d, g)); m.receiveShadow = true; m.name = 'water'; return m; }
  // moving waves: bands of lighter and darker water drifting with the current, and small sparkling crests
  const mat = new THREE.MeshLambertMaterial({ color: 0x2f7a9a });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime;
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    // smooth value noise drifting with the current: irregular ripples and thin, broken crest lines (no repeating pattern)
    sh.fragmentShader = `uniform float uTime;
varying vec3 vW;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vW.xz * vec2(0.025, 0.06) + vec2(uTime * 0.06, uTime * 0.015);
      float n = wn(q) * 0.6 + wn(q * 2.7 + vec2(-uTime * 0.09, uTime * 0.04)) * 0.4;
      float line = 1.0 - abs(n - 0.62) * 22.0;
      diffuseColor.rgb *= 0.9 + 0.18 * (n - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.86, 0.92), clamp(line, 0.0, 1.0) * 0.35);`);
  };
  mat.customProgramCacheKey = () => 'water-waves';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'water';
  return mesh;
}

/** The new look's ground: grass that changes shade across the land (lush, dry, yellowed), small tufts and dapples up
 *  close, and bare laterite and dark rock where the ground is steep (cliffs, the Dona Paula headland). All in the shader. */
function groundDetail(mat: THREE.MeshLambertMaterial, sat: SatRef | null, wild: [number, number, number] | null, wild2: [number, number, number] | null = null) {   // wild: the middle of the jungle round Dudhsagar (or the Tambdi Surla falls; wild2: round the temple there)
  const st = sat ? satTexture(sat.key) : null, ring = ringOf.at;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime; sh.uniforms.uRing = ring; sh.uniforms.uJg2 = { value: new THREE.Vector3(...(wild2 ?? [0, 0, 0])) }; sh.uniforms.uJgl = { value: new THREE.Vector3(wild?.[0] ?? 0, wild?.[1] ?? 0, wild?.[2] ?? 0) };
    sh.uniforms.uSat = { value: st?.tex ?? null }; sh.uniforms.uSatOn = st?.on ?? { value: 0 };
    sh.uniforms.uSatXf = { value: new THREE.Vector4(sat?.ox ?? 0, sat?.oz ?? 0, sat?.w ?? 1, sat?.h ?? 1) };
    sh.vertexShader = 'attribute float aoc; attribute float wpk; uniform vec4 uSatXf; varying vec2 vSatUv; attribute vec2 wfl; attribute vec2 sdw; attribute vec2 pmg; varying vec2 vPm; attribute vec4 cty; varying vec4 vCt; varying vec2 vSd; varying float vAo; varying float vWp; varying vec2 vFl; varying vec3 vGW; varying vec3 vGN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAo = aoc; vWp = wpk; vFl = wfl; vSd = sdw; vPm = pmg; vCt = cty; vSatUv = (position.xz + uSatXf.xy) / uSatXf.zw; vGW = (modelMatrix * vec4(position, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * normal);');
    sh.uniforms.uHillWood = hillWood; sh.uniforms.uTreeAt = farTrees.eye; sh.uniforms.uTreeR = farTrees.near; Object.assign(sh.uniforms, woodShade);
    sh.fragmentShader = SHADE_GLSL + HILL_FOREST + `uniform vec4 uHillWood; uniform vec2 uTreeAt; uniform float uTreeR; uniform vec3 uRing, uJgl, uJg2; uniform sampler2D uSat; uniform float uSatOn; uniform vec4 uSatXf; varying vec2 vSatUv; varying vec2 vPm; varying vec4 vCt; varying vec2 vSd; varying float vAo; varying float vWp; varying vec2 vFl; varying vec3 vGW; varying vec3 vGN; uniform float uTime;
float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
float gfbm(vec2 p) { return gn(p) * 0.5 + gn(p * 2.03) * 0.25 + gn(p * 4.01) * 0.125 + gn(p * 8.0) * 0.0625; }
${KHAZAN_GLSL}${COUNTRY_GLSL}` + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (uShadeAt.z + uShadeGlen.w > 0.0) reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.62, 0.65, 0.56), woodCover(vGW.xz));   // (under the closed trees of the Tambdi Surla forest)').replace('#include <lights_lambert_fragment>', `if (uShadeAt.z + uShadeGlen.w > 0.0) {   // the forest's floor: fallen leaves on dark earth, moss and seedlings between them, no lawn
        float wc = woodCover(vGW.xz) * smoothstep(0.35, 0.7, woodCover(vGW.xz)); wc = max(wc, uShadeAt.z * 0.82 * (1.0 - smoothstep(190.0, 250.0, distance(vGW.xz, uShadeAt.xy)))); if (wc > 0.0) { float px = length(fwidth(vGW.xz)), nr = 1.0 - smoothstep(0.02, 0.16, px); vec2 p = vGW.xz + vGW.y * vec2(0.83, -0.64); float big = hfN(p * 0.22), mid = hfN(p * 1.3 + 9.0), lf = hfN(p * vec2(9.0, 13.0)) * 0.55 + hfN(p.yx * vec2(21.0, 15.0) + 4.0) * 0.45;
          vec3 litter = mix(vec3(0.115, 0.075, 0.042), vec3(0.235, 0.155, 0.085), mix(0.5, lf, nr)), green = mix(vec3(0.040, 0.066, 0.020), vec3(0.082, 0.128, 0.034), mid);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(litter, green, smoothstep(0.44, 0.66, big * 0.52 + mid * 0.34 + (hfN(p * 5.1 + 3.0) - 0.5) * 0.42 * (1.0 - smoothstep(0.10, 0.45, px)) + 0.09)) * (0.72 + 0.4 * mid + 0.34 * (lf - 0.5) * nr + 0.08), wc * 0.94); } }\n#include <lights_lambert_fragment>`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uRing.z > 0.0) {   // dissolving into the map picture towards the edge of the detailed land (a fine dither: no seam)
        float fk = smoothstep(uRing.z * 0.72, uRing.z * 0.98, length(vGW.xz - uRing.xy));
        if (fk > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < fk) discard;
      }`).replace('#include <color_fragment>', `#include <color_fragment>
      vec3 base = diffuseColor.rgb;
      float green = clamp((base.g - max(base.r, base.b)) * 6.0, 0.0, 1.0);          // how grassy this ground is (not sand, not road)
      float big = gfbm(vGW.xz * 0.012), mid = gfbm(vGW.xz * 0.06), fine = gn(vGW.xz * 0.9);
      vec3 lush = vec3(0.20, 0.40, 0.13), dry = vec3(0.47, 0.50, 0.22), yellowed = vec3(0.58, 0.52, 0.26);
      vec3 grass = mix(lush, dry, smoothstep(0.35, 0.75, big));
      grass = mix(grass, yellowed, smoothstep(0.62, 0.85, mid) * 0.5);
      grass *= 0.86 + 0.24 * fine;                                                    // tufts and dapples up close
      // painted strokes: short dabs of grass leaning one way, darker tufts, and clover-dark clumps
      vec2 sp = vec2(vGW.x * 0.9 + vGW.z * 0.35, vGW.z * 2.6 - vGW.x * 0.2);
      float stroke = gn(sp) * 0.6 + gn(sp * 2.1 + 3.7) * 0.4;
      grass *= 0.72 + 0.52 * stroke;
      float tuft = smoothstep(0.78, 0.9, gn(vGW.xz * 1.9 + 11.0));
      grass = mix(grass, grass * vec3(0.55, 0.66, 0.48), tuft * 0.8);
      float clump = smoothstep(0.58, 0.74, gfbm(vGW.xz * 0.18 + 21.0));
      grass = mix(grass, vec3(0.16, 0.30, 0.11), clump * 0.5);
      vec3 col = mix(base * (0.92 + 0.16 * fine), grass, green * 0.85);
      // red laterite earth where the grass wears thin, and rock on steep ground
      float earth = smoothstep(0.68, 0.82, gfbm(vGW.xz * 0.03 + 7.0)) * green;
      col = mix(col, vec3(0.55, 0.28, 0.17) * (0.85 + 0.3 * mid), earth * 0.7);
      float steep = smoothstep(0.86, 0.62, vGN.y);
      vec3 rock = mix(vec3(0.42, 0.30, 0.24), vec3(0.30, 0.27, 0.26), gn(vGW.xz * 0.25 + vGW.y * 0.3)) * (0.8 + 0.4 * fine);
      col = mix(col, rock, steep);
      float wildK = step(1.0, uJgl.z) * (1.0 - smoothstep(uJgl.z, uJgl.z + 200.0, distance(vSatUv * uSatXf.zw - uSatXf.xy, uJgl.xy))); wildK = max(wildK, step(1.0, uJg2.z) * (1.0 - smoothstep(uJg2.z, uJg2.z + 200.0, distance(vSatUv * uSatXf.zw - uSatXf.xy, uJg2.xy))));   // round Dudhsagar undergrowth covers the steepest bank too
      // the land's own colours, from the satellite: the hue of each 10 m of Goa (forest, dry grass, red laterite
      // earth, paddy, the grey of a town) on the game's own brightness and fine detail
      if (uSatOn > 0.5) {
        vec3 sat = texture2D(uSat, vSatUv).rgb;
        float sl = dot(sat, vec3(0.3, 0.55, 0.15)), cl = dot(col, vec3(0.3, 0.55, 0.15));
        vec3 hue = sat / max(sl, 1e-4);
        float roof = smoothstep(0.25, 0.6, hue.r - hue.g) * smoothstep(0.03, 0.08, sl);   // bright orange-red from space is a roof, not the earth under it
        hue = mix(vec3(1.0), hue, 0.75 - 0.45 * roof);
        vec3 satCol = hue * cl * mix(1.0, clamp(sl / 0.045, 0.7, 1.4), 0.35);   // a little of its light and dark too
        float k = 0.58 * (1.0 - steep * 0.6);
        col = mix(col, satCol, k);
        ${PAINTED ? `{   // the painted look: the satellite's soft 10 m blobs (blurred when seen close or from a plane) read as flat
          // painted patches with crisp, hand-drawn edges instead: woods and paddy, grass and fields, dry ground, red earth
          vec2 wob = (vec2(gn(vGW.xz * 0.06), gn(vGW.xz * 0.06 + 17.0)) - 0.5) * 16.0 / uSatXf.zw;
          vec3 sp = texture2D(uSat, vSatUv + wob).rgb; float sL = dot(sp, vec3(0.3, 0.55, 0.15)); vec3 h2 = sp / max(sL, 1e-4);
          float gr = h2.g - 0.5 * (h2.r + h2.b), rd = h2.r - h2.g;
          // (tones from the user's satellite references, 17 Dec 2026: warm and dry, never neon; dark deep forest)
          vec3 pc = mix(vec3(0.46, 0.40, 0.30), vec3(0.42, 0.40, 0.35), gn(vGW.xz * 0.01 + 4.0));   // dry tan ground, lanes, the town's grey-beige
          pc = mix(pc, vec3(0.50, 0.28, 0.16), smoothstep(0.55, 0.85, rd) * smoothstep(0.3, 0.1, gr));   // red-brown laterite (the plateaus, clearings and mine scars; the reddest, roofs, stay out by gr)
          pc = mix(pc, vec3(0.31, 0.39, 0.15), smoothstep(-0.06, 0.04, gr));          // grass and fields, olive
          float hill = smoothstep(60.0, 350.0, vGW.y);                                // up in the Ghats the forest is darker still
          vec3 wood = mix(vec3(0.07, 0.22, 0.06), vec3(0.14, 0.31, 0.09), gfbm(vGW.xz * 0.004 + 9.0));   // canopy varying wood to wood
          wood *= 1.0 - 0.25 * hill;
          pc = mix(pc, wood, smoothstep(0.44, 0.52, gr));                             // woods and green paddy
          pc *= 0.93 + 0.14 * fine;
          col = mix(col, pc, 0.85 * (1.0 - steep * 0.6));
        }` : ''}
      }
${CLEAR ? `      {   // the clear look, close up: real rough ground instead of painted patches. Grass in tufts, thin and dry in places,
          // trodden red earth, leaf litter; everything finer than a pixel fades to its mean. Far off the painted land stays
        float px = max(fwidth(vGW.x), fwidth(vGW.z)), cn = 1.0 - smoothstep(0.7, 2.6, px), fn = 1.0 - smoothstep(0.1, 0.4, px);
        float n1 = gn(vGW.xz * 0.21 + 5.0), n2 = gn(vGW.xz * 0.8 + 9.0), n3 = gn(vGW.xz * 3.1), n4 = gn(vGW.xz * 9.7), slow = gfbm(vGW.xz * 0.022 + 40.0) / 0.94;
        vec3 g1 = mix(vec3(0.075, 0.125, 0.030), vec3(0.150, 0.185, 0.058), n1 * 0.55 + n2 * 0.45);
        g1 = mix(g1, vec3(0.25, 0.215, 0.105), smoothstep(0.52, 0.8, slow * 0.55 + n1 * 0.3 + n2 * 0.15) * 0.75);
        g1 *= 0.80 + 0.26 * n3 + (0.34 * n4 - 0.06) * fn;
        vec3 e1 = mix(vec3(0.27, 0.165, 0.105), vec3(0.33, 0.245, 0.17), n1) * (0.84 + 0.18 * n3 + 0.2 * (n4 - 0.3) * fn);
        float dryk = 0.0; if (uSatOn > 0.5) { vec3 s2 = texture2D(uSat, vSatUv).rgb; vec3 h3 = s2 / max(dot(s2, vec3(0.3, 0.55, 0.15)), 1e-4); dryk = 1.0 - smoothstep(-0.10, 0.12, h3.g - 0.5 * (h3.r + h3.b)); }   // (bare where the satellite sees bare ground)
        float bare = smoothstep(0.60 - 0.17 * dryk, 0.74 - 0.13 * dryk, gfbm(vGW.xz * 0.055 + 13.0) / 0.94 * 0.8 + n2 * 0.14 + n3 * 0.09);
        vec3 lo = mix(g1, e1, bare);
        col = mix(col, lo, cn * max(green, 0.35) * (1.0 - 0.7 * steep));
      }` : ''}
      if (wildK > 0.0) col = mix(col, mix(vec3(0.085, 0.092, 0.020), vec3(0.165, 0.175, 0.034), gn(vGW.xz * 0.35 + vGW.y * 0.2) * 0.55 + gn(vGW.xz * 1.7 + vGW.y) * 0.45), wildK * 0.85);
      if (uHillWood.z > 0.0) { float hfK = uHillWood.z * (1.0 - smoothstep(2700.0, 3200.0, distance(vGW.xz, uHillWood.xy))) * smoothstep(uTreeR - 180.0, uTreeR - 60.0, distance(vGW.xz, uTreeAt)) * step(vPm.x, 0.02); if (hfK > 0.0) col = mix(col, hillForest(vGW, 11.0) * 1.15, hfK); }   // the hills round the temple, past the last trees (and over the edge of this piece): their forest painted
      // khazan paddy (the map's paddy tiles): a patchwork of plots, olive, ochre, brown and a few still green, in long
      // strips between a fine grid of earth bunds, cut by the odd dark channel (Borim, Chorao, Divar from the air). The
      // grid turns from block to block; its lines fade out where they would be finer than a pixel (17 Dec 2026)
      if (vPm.x > 0.02) {
        vec2 q; vec3 kp = khazanPlot(vGW.xz, q);                                           // (each block its grid turned about its own
        vec2 cs = vec2(58.0, 21.0);                                                        // corner: turned about the map's, it twisted into arcs)
        float hh = kp.x, h2 = kp.y;
        vec3 plot = hh < 0.22 ? vec3(0.25, 0.35, 0.12) : hh < 0.55 ? vec3(0.17, 0.40, 0.06) : hh < 0.67 ? vec3(0.37, 0.38, 0.20) : hh < 0.79 ? vec3(0.44, 0.38, 0.20) : hh < 0.9 ? vec3(0.32, 0.26, 0.16) : vec3(0.25, 0.22, 0.15);
        plot *= 0.9 + 0.2 * h2;
        if (hh >= 0.9) { vec3 vdf = normalize(cameraPosition - vGW); plot = mix(plot * 0.8, vec3(0.42, 0.46, 0.46), 0.08 + 0.35 * pow(1.0 - clamp(vdf.y, 0.0, 1.0), 3.0)); }   // flooded for ploughing: muddy water with the sky in it
        float pm = max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y))));   // metres per pixel here
        // far off a plot is a pixel or two: its own colour would shimmer in rings, so it melts into the fields' mean,
        // broken only by the slow patches of greener and drier ground
        vec3 mean = mix(vec3(0.22, 0.36, 0.11), vec3(0.34, 0.35, 0.18), gfbm(vGW.xz * 0.006 + 2.0));
        vec2 cpx = fwidth(q / cs); plot = mix(plot, mean, smoothstep(0.22, 0.55, max(cpx.x, cpx.y)));   // (a plot under ~3 pixels across)
        plot *= 1.0 + 0.09 * sin(q.y * 8.976) * (1.0 - smoothstep(0.06, 0.2, pm)) * step(hh, 0.79);   // the planted rows (0.7 m apart), only up close
        plot *= 1.0 + (0.1 * gn(vec2(q.x * 0.9, q.y * 0.08)) - 0.05) * (1.0 - smoothstep(0.4, 1.0, pm));
        float bund = (1.0 - smoothstep(0.5, 0.5 + max(0.8, pm), kp.z)) * (1.0 - smoothstep(1.5, 4.0, pm));   // earth bunds, ~1 m, fading out before they alias
        plot = mix(plot, vec3(0.22, 0.21, 0.13), bund * 0.7);
        vec2 big = q / vec2(232.0, 168.0), fb = min(fract(big), 1.0 - fract(big)) * vec2(232.0, 168.0);   // channels every few plots
        float chan = (1.0 - smoothstep(1.2, 1.2 + max(1.0, pm), min(fb.x, fb.y))) * step(0.45, gh(floor(big) + 3.3)) * (1.0 - smoothstep(3.0, 7.0, pm));
        plot = mix(plot, vec3(0.16, 0.24, 0.21), chan * 0.85);
        col = mix(col, plot, smoothstep(0.02, 0.5, vPm.x) * (1.0 - steep));
      }
      // mangroves along the creeks and river banks: a dark, deep green fringe, clumped
      if (vPm.y > 0.02) {
        vec3 mg = mix(vec3(0.07, 0.17, 0.08), vec3(0.13, 0.24, 0.10), gfbm(vGW.xz * 0.08 + 31.0)) * (0.85 + 0.3 * fine);
        col = mix(col, mg, smoothstep(0.02, 0.45, vPm.y));
      }
      ${COUNTRY_FRAG}
      // the beach: grains and wind ripples in the dry sand, the tracks of feet and tyres; down by the sea the strip the
      // waves wash over, darker and shining with the sky (Miramar, Calangute, Palolem in photographs)
      if (vSd.x > 0.01) {
        float s = smoothstep(0.0, 0.6, vSd.x);
        float grain = gn(vGW.xz * 2.7), rip = sin(dot(vGW.xz, vec2(0.83, 0.55)) * 1.9 + gn(vGW.xz * 0.15) * 7.0) * 0.5 + 0.5;
        float track = smoothstep(0.82, 0.95, gn(vec2(vGW.x * 0.08 + vGW.z * 0.02, vGW.z * 0.9 - vGW.x * 0.3)));   // trodden lines along the beach
        vec3 sand = base * (0.9 + 0.12 * grain) * (0.97 + 0.05 * rip) * (1.0 - 0.07 * track) * (0.95 + 0.1 * mid);
        vec3 vd2 = normalize(cameraPosition - vGW);
        float fr2 = pow(1.0 - clamp(vd2.y, 0.0, 1.0), 3.0);
        vec3 wet = base * vec3(0.6, 0.6, 0.64) * (0.94 + 0.08 * grain);
        wet = mix(wet, vec3(0.72, 0.8, 0.86), 0.18 + fr2 * 0.45);                   // the film of water mirrors the sky
        float wetK = smoothstep(0.05, 0.7, vSd.y + (gn(vGW.xz * 0.06 + uTime * 0.05) - 0.5) * 0.25);   // its edge creeps as the waves come and go
        sand = mix(sand, wet, wetK);
        col = mix(col, sand, s);
      }
      col *= mix(vec3(0.45, 0.47, 0.56), vec3(1.0), vAo);   // soft contact shadow by the walls, a little cool
      // rivers, tanks and lakes up on the land (the sea's sheet lies far below them): their water on the ground. Calm
      // where it is level (ripples drifting, darker in the middle, the sky's sheen at a low angle); where the river runs
      // steep it breaks white, streaks of foam pouring downhill: rapids, and over a fall the whole face of it white
      float wat = smoothstep(0.46, 0.54, vWp);
      if (wat > 0.0) {
        float grade = length(vFl);   // the river's own fall per metre, and which way it runs (vFl: its rise east and south)
        vec2 down = grade > 1e-4 ? -vFl / grade : vec2(0.0, 1.0), side = vec2(-down.y, down.x);
        float al = dot(vGW.xz, down), ac = dot(vGW.xz, side);
        float rip = gn(vGW.xz * 0.11 + uTime * vec2(0.05, 0.02)) * 0.6 + gn(vGW.xz * 0.37 - uTime * vec2(0.07, 0.03)) * 0.4;
        vec3 wcol = mix(vec3(0.24, 0.38, 0.33), vec3(0.08, 0.22, 0.24), smoothstep(0.55, 0.9, vWp));   // muddy-green shallows, the deep middle
        wcol *= 0.9 + 0.22 * rip;
        float crest = clamp(1.0 - abs(rip - 0.62) * 20.0, 0.0, 1.0);
        wcol = mix(wcol, vec3(0.62, 0.74, 0.74), crest * 0.25);
        vec3 vd = normalize(cameraPosition - vGW);
        float fres = pow(1.0 - clamp(vd.y, 0.0, 1.0), 4.0);
        wcol = mix(wcol, vec3(0.66, 0.76, 0.82), fres * 0.55);
        float run = smoothstep(0.06, 0.16, grade), fall = smoothstep(0.3, 0.5, grade);   // rapids from about 1 in 10; over 1 in 3, a fall
        float spd = 3.0 + 14.0 * fall;
        float st = gn(vec2(ac * 0.45, (al - uTime * spd) * 0.09)) * 0.65 + gn(vec2(ac * 1.3 + 5.0, (al - uTime * spd * 1.3) * 0.25)) * 0.35;
        float foam = run * smoothstep(0.62 - 0.1 * run, 0.85, st) * (1.0 - 0.6 * fall);   // rapids: whitecaps over the rocks, not a white sheet
        // over a fall: ropes of white water pouring down (fine streaks racing down the face), thinner at the sides
        float ropes = gn(vec2(ac * 0.9, (al - uTime * spd * 1.6) * 0.05)) * 0.5 + gn(vec2(ac * 2.6 + 9.0, (al - uTime * spd * 2.0) * 0.12)) * 0.5;
        wcol = mix(wcol, mix(vec3(0.3, 0.31, 0.29), vec3(0.42, 0.55, 0.57), smoothstep(0.55, 0.8, vWp)) * (0.85 + 0.3 * ropes), fall * 0.85);   // between the ropes: thin water over dark wet rock
        foam = max(foam, fall * smoothstep(0.4, 0.62, ropes) * smoothstep(0.6, 0.85, vWp));   // the white mostly down its middle
        vec3 white = mix(vec3(0.72, 0.8, 0.83), vec3(0.97, 0.98, 0.98), smoothstep(0.45, 0.8, max(st, ropes)));
        wcol = mix(wcol, white, clamp(foam, 0.0, 1.0));
        wcol = mix(wcol, vec3(0.6, 0.66, 0.62), (1.0 - smoothstep(0.5, 0.6, vWp)) * 0.4);   // wet stones where it laps the bank
        ${PAINTED ? `if (fall < 0.5) {   // the painted look: ponds, tanks and creeks green-teal, clear and lighter at the edge where the
          // laterite shows through, deep green-teal in the middle (forest pools and village tanks in the user's photos: not the
          // sea's turquoise), and a thin pale rim
          wcol = mix(vec3(0.30, 0.36, 0.22), vec3(0.06, 0.26, 0.22), smoothstep(0.55, 0.9, vWp)) * (0.96 + 0.08 * step(0.55, rip));
          float rimE = vWp + (gn(vGW.xz * 0.2 + uTime * 0.1) - 0.5) * 0.08;
          wcol = mix(wcol, vec3(0.62, 0.66, 0.6), 0.7 * (1.0 - smoothstep(0.56, 0.6, rimE)));
          ${CLEAR ? `wcol = mix(vec3(0.150, 0.140, 0.070), vec3(0.030, 0.055, 0.036), smoothstep(0.52, 0.85, vWp)) * (0.9 + 0.2 * rip);   // a tank's real water: dark, green-brown, the sky's sheen on it
          wcol = mix(wcol, vec3(0.42, 0.50, 0.55), 0.10 + 0.4 * fres);
          wcol = mix(wcol, vec3(0.24, 0.20, 0.13), 0.8 * (1.0 - smoothstep(0.5, 0.6, vWp)));` : ''}
          ${BROOK_FRAG}
        }` : ''}
        col = mix(col, wcol * mix(vec3(0.7), vec3(1.0), vAo), wat);
      }
      diffuseColor.rgb = col;`);
  };
  mat.customProgramCacheKey = () => 'ground-new';
}

/** The new look's sea and river: turquoise over the shallows by the shore, deep blue further out, a band of foam where
 *  the waves meet the land, small waves catching the sun, and the far water paling into the haze. */
function* newWater(d: PanjimData, g: Ground): Generator<void, THREE.MeshPhongMaterial> {
  // how near the land is, from each tile (blurred out a few tiles): drives the shallows and the foam
  const { W, H } = g; let f = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) f[i] = g.wet[i] === 1 ? 0 : 1;
  for (let pass = 0; pass < 4; pass++) {
    const o = blurWeighted(f, W, H, [1, 1, 1]);   // the mean of the 3 x 3 round each tile, kept up on the land
    for (let i = 0; i < W * H; i++) o[i] = Math.max(f[i] * (g.wet[i] === 1 ? 0 : 1), o[i]);
    f = o; yield;
  }
  const data = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) data[i] = Math.round(Math.min(1, f[i]) * 255);
  const tex = new THREE.DataTexture(data, W, H, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  // exactly which tiles are water (for a lake map, where the land below the lake must stay dry)
  yield; const soft = landField(g); yield; const wd = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) wd[i] = Math.round((1 - soft[i]) * 255);   // the same smoothed shore as the ground's
  const wetTex = new THREE.DataTexture(wd, W, H, THREE.RedFormat); wetTex.magFilter = wetTex.minFilter = THREE.LinearFilter; wetTex.needsUpdate = true;
  // the sea off a sandy beach (a few hundred metres out): where the waves come in in lines and break white, not along
  // the rivers' banks or under the rocky headlands
  let bf = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = d.rows[y][x]; bf[y * W + x] = ch === 'S' || ch === 'B' ? 1 : 0; }
  for (let pass = 0; pass < 2; pass++) {   // spread out to sea: a box blur 7 tiles wide, twice
    const m = spreadMax(bf, W, H, [-3, -1, 1, 3], [-3, -2, -1, 0, 1, 2, 3]), o = new Float32Array(W * H);   // the most beach 3 tiles round (every other column)
    for (let k = 0; k < W * H; k++) o[k] = m[k] * 0.85 + bf[k] * 0.15;
    bf = o; yield;
  }
  const bd = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) bd[i] = Math.round(Math.min(1, bf[i]) * 255);
  const beachTex = new THREE.DataTexture(bd, W, H, THREE.RedFormat); beachTex.magFilter = beachTex.minFilter = THREE.LinearFilter; beachTex.needsUpdate = true;
  yield; const riverTex = riverness(g); yield; const shoreTex = shoreDistance(g, soft); yield;
  // sea walls standing in the surf (the bastion of Fort Aguada), too narrow for the 20 m tiles: their edges, one by one
  const aw = aguadaWalls(d), walls = Array.from({ length: WALLS }, () => new THREE.Vector4()), wallAt = new THREE.Vector3(0, 0, 0);
  if (aw && aw.ring.length <= WALLS) { aw.ring.forEach((p, i) => { const q = aw.ring[(i + 1) % aw.ring.length]; walls[i].set(p[0], p[1], q[0], q[1]); }); const r = aw.ring.reduce((m, p) => Math.max(m, Math.hypot(p[0] - aw.x, p[1] - aw.z)), 0); wallAt.set(aw.x, aw.z, r + 60); }
  const mat = new THREE.MeshPhongMaterial({ color: 0x1f6a86, specular: 0x4a5c66, shininess: 140 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = waterTime; Object.assign(sh.uniforms, moonUniforms); sh.uniforms.uLand = { value: tex }; sh.uniforms.uSize = { value: new THREE.Vector2(d.W * T, d.H * T) }; sh.uniforms.uLake = { value: d.wl !== undefined ? 1 : 0 }; sh.uniforms.uWet = { value: wetTex }; sh.uniforms.uDry = { value: HORIZON ? 1 : 0 }; sh.uniforms.uBeach = { value: beachTex }; sh.uniforms.uRiver = { value: riverTex }; sh.uniforms.uShore = { value: shoreTex }; sh.uniforms.uWall = { value: walls }; sh.uniforms.uWallAt = { value: wallAt }; Object.assign(sh.uniforms, waterPast);
    sh.vertexShader = 'varying vec3 vW; varying vec2 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz; vL = position.xz;');   // vL: on the map itself (a block of the rest of Goa is moved into place)
    sh.fragmentShader = MOON_GLINT + `uniform float uTime; uniform sampler2D uLand; uniform vec2 uSize; uniform float uLake; uniform sampler2D uWet; uniform float uDry; uniform sampler2D uBeach; uniform vec4 uOpen; uniform sampler2D uRiver; uniform sampler2D uPic; uniform float uPicOn; uniform vec4 uPicXf; uniform sampler2D uShore; uniform vec4 uWall[${WALLS}]; uniform vec3 uWallAt;
varying vec3 vW; varying vec2 vL;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
float vein(vec2 p) { return 1.0 - abs(2.0 * wn(p) - 1.0); }   // thin joined threads, as the lace of foam a wave leaves
float waves(vec2 p) { return wn(p * 0.09 + vec2(uTime * 0.05, uTime * 0.02)) * 0.55 + wn(p * 0.23 + vec2(-uTime * 0.08, uTime * 0.06)) * 0.3 + wn(p * 0.7 + vec2(uTime * 0.2, -uTime * 0.1)) * 0.15; }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 uv = vL / uSize;
      vec2 cuv = clamp(uv, 0.0, 1.0); float pastEdge = length((uv - cuv) * uSize);
      float near = pastEdge > 0.0 ? min(texture2D(uLand, cuv).r, 0.5) * (1.0 - smoothstep(0.0, 500.0, pastEdge)) : texture2D(uLand, uv).r;   // past the edge the shallows fade out over 500 m (no line where the colour jumps), and no foam
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {   // past the edge: water where the map of Goa has it (see waterPast)
        if (uPicOn > 0.5) { vec3 pc = texture2D(uPic, vec2(uPicXf.x + vL.x * uPicXf.y, uPicXf.z + vL.y * uPicXf.w)).rgb; if (pc.b < pc.g + 0.05) discard; }
        else if ((uv.x < 0.0 && uOpen.x < 0.5) || (uv.x > 1.0 && uOpen.y < 0.5) || (uv.y < 0.0 && uOpen.z < 0.5) || (uv.y > 1.0 && uOpen.w < 0.5) || ((uLake > 0.5 || uDry > 0.5) && texture2D(uWet, uv).r < 0.5)) discard;
      } else if ((uLake > 0.5 || uDry > 0.5) && texture2D(uWet, uv).r < 0.5) discard;   // a lake map: the valleys below the lake are dry land, not under it; with the far land behind, the sheet is only over the water (land not built yet shows the far land, not bare water)
      vec3 deep = vec3(0.07, 0.30, 0.42), mid = vec3(0.10, 0.45, 0.52), shallow = vec3(0.28, 0.66, 0.62);
      vec3 col = mix(deep, mid, smoothstep(0.0, 0.25, near));
      col = mix(col, shallow, smoothstep(0.25, 0.55, near));
      float wv = waves(vW.xz);
      col *= 0.9 + 0.2 * wv;
      // foam: broken white lines rolling in along the shore
      float band = smoothstep(0.52, 0.64, near) * (1.0 - smoothstep(0.8, 0.95, near));
      float roll = sin(near * 40.0 - uTime * 1.6 + wn(vW.xz * 0.15) * 6.0) * 0.5 + 0.5;
      float foam = band * smoothstep(0.55, 0.95, roll * (0.6 + 0.6 * wn(vW.xz * 0.4 + uTime * 0.3)));
      col = mix(col, vec3(0.90, 0.95, 0.94), clamp(foam * 0.75 + smoothstep(0.68, 0.8, near) * 0.5, 0.0, 0.85));
      // off a sandy beach: the surf, lines of waves breaking white one behind another, rolling in to the shore (as at
      // Calangute), and the sea there a little greener and paler with the churned-up sand
      float bch = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? 0.0 : texture2D(uBeach, uv).r;
      if (bch > 0.02) {
        float zone = smoothstep(0.06, 0.22, near) * (1.0 - smoothstep(0.6, 0.72, near));
        float ph = near * 11.0 - uTime * 0.2 + (wn(vW.xz * 0.012) - 0.5) * 2.2 + (wn(vW.xz * 0.05) - 0.5) * 0.4;
        float f = fract(ph);
        float crestL = smoothstep(0.66, 0.88, f) * (1.0 - smoothstep(0.94, 1.0, f));          // the breaking lip
        float trail = smoothstep(0.25, 0.7, f) * (1.0 - smoothstep(0.7, 0.9, f)) * smoothstep(0.45, 0.8, wn(vW.xz * 0.35 + uTime * 0.2));   // the lace of foam it leaves
        float broken = smoothstep(0.25, 0.55, wn(vW.xz * 0.04 + vec2(floor(ph) * 3.1, uTime * 0.05)));
        float surf = max(crestL, trail * 0.45) * broken * zone * bch;
        col = mix(col, mix(col, vec3(0.34, 0.6, 0.56), 0.4), zone * bch * 0.6);
        col = mix(col, vec3(0.93, 0.96, 0.95), clamp(surf * 1.1, 0.0, 0.9));
      }
      ${PAINTED ? `{   // the painted look: the Arabian Sea as from space (the user's satellite references, 17 Dec 2026; was a
        // saturated turquoise): deep slate-blue offshore (the far sea's own tone, so the two meet without a line), turning
        // grey-green and then murky olive with silt towards the coast, and painted foam hugging the shore
        col = mix(vec3(0.022, 0.078, 0.135), vec3(0.05, 0.13, 0.14), smoothstep(0.0, 0.3, near));
        col = mix(col, vec3(0.17, 0.23, 0.15), smoothstep(0.25, 0.6, near));
        col *= 0.92 + 0.16 * wn(vW.xz * 0.003 + uTime * 0.004);   // slow drifts of silt and deeper water
        col *= 0.96 + 0.08 * step(0.55, wv);   // the waves as two flat tones
        // the surf (23 Dec 2026, the user's photographs of Fort Aguada; it was a flat white band): swells roll in one behind
        // another, break in stretches further out and all along close in, leave a lace of foam, and wash up the sand; on
        // rock and on a sea wall they burst white. dS: metres from the water's edge.
        float dS = texture2D(uShore, cuv).r, onWall = 0.0;
        if (distance(vL, uWallAt.xy) < uWallAt.z) {
          float dw = 1e4; for (int i = 0; i < ${WALLS}; i++) { vec2 a = uWall[i].xy, b = uWall[i].zw - a, p = vL - a; dw = min(dw, length(p - b * clamp(dot(p, b) / max(dot(b, b), 1e-4), 0.0, 1.0))); }
          onWall = 1.0 - smoothstep(-4.0, 10.0, dw - dS); dS = min(dS, dw);
        }
        float sea = (1.0 - smoothstep(0.0, 0.12, texture2D(uRiver, cuv).r)) * step(pastEdge, 0.0), sandy = bch * (1.0 - onWall), px = length(fwidth(vW.xz)), foamS = 0.0;
        if (sea > 0.01 && dS < 150.0) {
          vec2 q = vW.xz;
          col = mix(col, vec3(0.055, 0.215, 0.205), sandy * 0.6 * (1.0 - smoothstep(60.0, 150.0, dS)));                      // off a beach: green, the light through it
          col = mix(col, vec3(0.36, 0.36, 0.24), sandy * 0.55 * (1.0 - smoothstep(1.0, 20.0, dS)));                          // and the sand stirred up at the edge
          float warp = (wn(q * 0.011) - 0.5) * 34.0 + (wn(q * 0.045 + 9.0) - 0.5) * 9.0;
          float ph = (dS + warp * smoothstep(3.0, 40.0, dS)) / 30.0 + uTime * 0.12, id = floor(ph), f = ph - id;             // f: 0 at a crest, growing seaward behind it; close to 1 just before the next one arrives
          float amt = mix(0.45, 1.0, sandy), out1 = smoothstep(12.0, 75.0, dS);
          float brk = smoothstep(mix(0.12, 0.6, out1), mix(0.3, 0.76, out1), wn(q * 0.019 + id * vec2(7.3, 3.1))) * (1.0 - smoothstep(70.0, 115.0, dS)) * smoothstep(1.0, 8.0, dS) * amt;
          float ragged = (wn(q * 0.33 + id) - 0.5) * 0.07 + (wn(q * 1.1) - 0.5) * 0.03;
          float lip = smoothstep(-0.02, 0.015, f + ragged) * (1.0 - smoothstep(0.06, 0.15, f + ragged * 1.6));
          float fine = 1.0 - smoothstep(0.7, 2.6, px);
          vec2 qb = q + vec2(wn(q * 0.13 + 5.0), wn(q * 0.13 + 31.0)) * 9.0 + vec2(wn(q * 0.4 + uTime * 0.1), wn(q * 0.4 + 17.0 - uTime * 0.1)) * 2.4;   // bent about, so the threads never run along the noise's own squares
          float net = mix(0.34, smoothstep(0.66, 0.92, vein(mat2(0.8, 0.6, -0.6, 0.8) * qb * 0.17 + uTime * 0.03) * 0.55 + vein(mat2(0.45, 0.893, -0.893, 0.45) * qb * 0.43 - uTime * 0.05) * 0.45), fine);
          float trail = net * exp(-f * 2.6) * 1.15;
          col *= 1.0 - 0.34 * smoothstep(0.80, 0.985, f) * (1.0 - smoothstep(110.0, 150.0, dS)) * mix(0.5, 1.0, brk);        // the dark face of the wave coming
          foamS = max(lip, trail) * brk;
          // the water's edge: each wave runs in and draws back
          float beat = fract(uTime * 0.12 + (wn(q * 0.011) - 0.5) * 1.1 + (wn(q * 0.03 + 4.0) - 0.5) * 0.6), run = exp(-beat * 3.2) * smoothstep(0.0, 0.06, beat);
          float edge = dS + (wn(q * 0.26 + 3.0) - 0.5) * 5.0 + (wn(q * 0.9) - 0.5) * 1.6;
          float wash = (1.0 - smoothstep(0.5 + run * 6.0, 1.6 + run * 9.0, edge)) * mix(0.55 + 0.45 * net, 1.0, run);
          wash = max(wash, net * 0.8 * (1.0 - smoothstep(4.0, 17.0, edge)));
          // rock and walls: a white burst as each one hits, churned water round their foot
          float hit = (1.0 - smoothstep(0.8, 3.5 + 15.0 * run * (0.4 + wn(q * 0.07 + 2.0)), edge)) * (0.35 + 0.65 * run) + net * (1.0 - smoothstep(6.0, 34.0, dS)) * (0.35 + 0.5 * run);
          foamS = max(foamS, mix(hit, wash, sandy)) * sea;
        }
        // a river or creek (the Zuari at Borim, the Mandovi up past Old Goa): muddy olive-teal, as it is in Goa, and no
        // painted surf along its mangrove banks; the open sea and the wide bays stay turquoise (17 Dec 2026)
        float riv = texture2D(uRiver, cuv).r;
        vec3 rc = mix(vec3(0.12, 0.24, 0.20), vec3(0.21, 0.33, 0.25), smoothstep(0.0, 0.35, near));
        rc = mix(rc, vec3(0.34, 0.39, 0.25), smoothstep(0.35, 0.65, near));
        rc *= 0.95 + 0.1 * step(0.55, wv) + 0.06 * (wn(vW.xz * 0.02 + uTime * 0.01) - 0.5);   // slow silt swirls
        col = mix(col, rc, riv);
        col = mix(col, vec3(0.86, 0.91, 0.92), clamp(foamS, 0.0, 0.94));
      }` : ''}
      diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float e = 0.6; float h0 = waves(vW.xz), hx = waves(vW.xz + vec2(e, 0.0)), hz = waves(vW.xz + vec2(0.0, e));
        vec3 wn3 = normalize(vec3(-(hx - h0) * 1.6, 1.0, -(hz - h0) * 1.6));
        normal = normalize((viewMatrix * vec4(wn3, 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight += moonGlint(vW);   // the moon\'s path on the water (world/moon.ts)\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => PAINTED ? 'water-painted-surf' : 'water-new';
  return mat;
}

const WALLS = 56;
/** How far each bit of water is from the water's edge as drawn, in metres (below zero on the land), up to 300 m: the
 *  edge's own line through the smoothed shore field, and from each tile the nearest piece of it. */
function shoreDistance(g: Ground, soft: Float32Array): THREE.DataTexture {
  const { W, H } = g, E = 0.53, N = W * H, sx: number[] = [], near = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e6);   // E: where the ground comes up through the water (buildTerrain)
  const far = (k: number, i: number, j: number) => { const o = k * 4, ax = sx[o], ay = sx[o + 1], bx = sx[o + 2] - ax, by = sx[o + 3] - ay, px = i - ax, py = j - ay, t = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1e-9))); return Math.hypot(px - bx * t, py - by * t); };
  const cut: number[] = [];
  for (let j = 0; j + 1 < H; j++) for (let i = 0; i + 1 < W; i++) {
    const a = soft[j * W + i] - E, b = soft[j * W + i + 1] - E, c = soft[(j + 1) * W + i + 1] - E, e = soft[(j + 1) * W + i] - E;
    if ((a < 0) === (b < 0) && (b < 0) === (c < 0) && (c < 0) === (e < 0)) continue;
    cut.length = 0;
    if ((a < 0) !== (b < 0)) cut.push(i + a / (a - b), j); if ((b < 0) !== (c < 0)) cut.push(i + 1, j + b / (b - c));
    if ((c < 0) !== (e < 0)) cut.push(i + 1 - c / (c - e), j + 1); if ((e < 0) !== (a < 0)) cut.push(i, j + 1 - e / (e - a));
    for (let q = 0; q + 3 < cut.length; q += 4) {
      const k = sx.length / 4; sx.push(cut[q], cut[q + 1], cut[q + 2], cut[q + 3]);
      for (const [u, v] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) { const m = far(k, u, v); if (m < dist[v * W + u]) { dist[v * W + u] = m; near[v * W + u] = k; } }
    }
  }
  // each tile asks its neighbours which piece is nearest to them, once down the map and once up
  const ask = (k: number, i: number, j: number, n: number) => { const p = near[n]; if (p < 0 || p === near[k] || dist[n] > 15) return; const m = far(p, i, j); if (m < dist[k]) { dist[k] = m; near[k] = p; } };
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) { const k = j * W + i; if (i) ask(k, i, j, k - 1); if (j) { ask(k, i, j, k - W); if (i) ask(k, i, j, k - W - 1); if (i < W - 1) ask(k, i, j, k - W + 1); } } for (let i = W - 2; i >= 0; i--) ask(j * W + i, i, j, j * W + i + 1); }
  for (let j = H - 1; j >= 0; j--) { for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (i < W - 1) ask(k, i, j, k + 1); if (j < H - 1) { ask(k, i, j, k + W); if (i < W - 1) ask(k, i, j, k + W + 1); if (i) ask(k, i, j, k + W - 1); } } for (let i = 1; i < W; i++) ask(j * W + i, i, j, j * W + i - 1); }
  const out = new Uint16Array(N); for (let k = 0; k < N; k++) out[k] = THREE.DataUtils.toHalfFloat(Math.min(300, dist[k] * T) * (soft[k] < E ? 1 : -1));
  const tex = new THREE.DataTexture(out, W, H, THREE.RedFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; return tex;
}

/** How much each bit of water is a river or creek rather than the open sea (1 river, 0 sea), from how wide the water
 *  gets within about 1.2 km: a channel a few hundred metres across is a river; the sea, and bays a few km wide, are not. */
function riverness(g: Ground): THREE.DataTexture {
  const { W, H } = g, BIG = 1e6, D = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) D[i] = g.wet[i] === 1 ? BIG : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!D[i]) continue;   // distance to land, in tiles (chamfer, two passes)
    if (x > 0) D[i] = Math.min(D[i], D[i - 1] + 1); if (y > 0) D[i] = Math.min(D[i], D[i - W] + 1);
    if (x > 0 && y > 0) D[i] = Math.min(D[i], D[i - W - 1] + 1.414); if (x < W - 1 && y > 0) D[i] = Math.min(D[i], D[i - W + 1] + 1.414); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!D[i]) continue;
    if (x < W - 1) D[i] = Math.min(D[i], D[i + 1] + 1); if (y < H - 1) D[i] = Math.min(D[i], D[i + W] + 1);
    if (x < W - 1 && y < H - 1) D[i] = Math.min(D[i], D[i + W + 1] + 1.414); if (x > 0 && y < H - 1) D[i] = Math.min(D[i], D[i + W - 1] + 1.414); }
  // off the map's edge the water may go on: water touching the edge counts as wide (the sea runs off the map)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (D[i] && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) D[i] = Math.max(D[i], 40); }
  // the widest water within ~1.2 km: a max over 4 x 4 blocks, then over 15 blocks each way
  const S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S); let M = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = ((y / S) | 0) * w + ((x / S) | 0); M[k] = Math.max(M[k], D[y * W + x]); }
  const R = 15; let T2 = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); k++) m = Math.max(m, M[y * w + k]); T2[y * w + x] = m; }
  M = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, y - R); k <= Math.min(h - 1, y + R); k++) m = Math.max(m, T2[k * w + x]); M[y * w + x] = m; }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const t = Math.max(0, Math.min(1, (M[i] - 18) / (34 - 18))); out[i] = Math.round((1 - t * t * (3 - 2 * t)) * 255); }   // half-width under ~360 m: river; over ~680 m: sea
  const tex = new THREE.DataTexture(out, w, h, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

/** Rivers, canals and streams on a lake map (below the lake, or in the hills): a ribbon of water lying on the ground
 *  along each one's line from OpenStreetMap, its banks a little darker, all in one mesh. */
export function buildStreams(d: PanjimData, g: Ground): THREE.Mesh {
  const P: number[] = [], C: number[] = [], water = new THREE.Color(0x2f7f96), bank = new THREE.Color(0x5a6a48);
  const dam = d.crest ? pts(d.crest.poly) : null;
  const push = (x: number, z: number, c: THREE.Color) => { P.push(x, g.heightAt(x, z) + 0.25, z); C.push(c.r, c.g, c.b); };
  for (const [f, w] of d.streams ?? []) {
    const p: [number, number][] = []; for (let i = 0; i + 1 < f.length; i += 2) p.push([f[i] * T, f[i + 1] * T]);
    // a point every 8 m, so the ribbon follows the ground
    const q: [number, number][] = [];
    for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 8)); for (let k = 0; k < n; k++) q.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    if (p.length) q.push(p[p.length - 1]);
    for (let i = 1; i < q.length; i++) {
      const [ax, az] = q[i - 1], [bx, bz] = q[i], L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
      if (dam && (inPoly(dam, ax / T, az / T) || inPoly(dam, bx / T, bz / T))) continue;   // through the dam it runs in its tunnel
      const wet = (x: number, z: number) => g.wet[Math.min(g.H - 1, Math.max(0, Math.floor(z / T))) * g.W + Math.min(g.W - 1, Math.max(0, Math.floor(x / T)))] === 1;
      if (wet(ax, az) && wet(bx, bz)) continue;   // under the lake: nothing to draw
      for (const [h0, h1, c] of [[-w / 2 - 1, -w / 2, bank], [-w / 2, w / 2, water], [w / 2, w / 2 + 1, bank]] as [number, number, THREE.Color][]) {
        push(ax + nx * h0, az + nz * h0, c); push(bx + nx * h0, bz + nz * h0, c); push(bx + nx * h1, bz + nz * h1, c);
        push(ax + nx * h0, az + nz * h0, c); push(bx + nx * h1, bz + nz * h1, c); push(ax + nx * h1, az + nz * h1, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true; m.name = 'streams'; return m;
}
