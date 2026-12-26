// Panjim's map data (written by tools/export_web.py from the canvas game) and the ground's height.
// Map coordinates are tiles (x east, y south; one tile is 20 m). In the 3D world: X = x * T east, Z = y * T south, Y up, metres.
import { loadPatch, patchOf, type Patch } from './patch'; import { glenOf, type Glen } from './glen'; import { fortOf, type FortGround } from '../areas/aguadaGround'; import { onPad, padsOf, type Pad } from './pads';

export const T = 20;            // metres a tile
export const EXAG = 1;          // heights are drawn as they are (Copernicus GLO-30)
export const WATER_Y = 0;
/** ?ground=raw: the ground as surveyed, unlevelled (to compare). */
export const RAW_GROUND = typeof location !== 'undefined' && location.search.includes('ground=raw');       // the river and the sea

type Flat = number[];           // [x0, y0, x1, y1, ...] in tiles
export interface Landmark { name: string; file: string; at: [number, number][]; cov: number[]; deck: number }
export interface PanjimData {
  W: number; H: number; tile: number; rows: string[]; centre: [number, number];
  ox?: number;
  oy?: number;                                       // tiles the map was widened to the north (old Panjim map y + oy = y)                                       // tiles the map was widened to the west (old Panjim map x + ox = x)
  b: [Flat, number, number, number, number?][];      // building: outline, storeys, kind (0 house, 1 church, 2 temple), area m², guessed
  r: [Flat, number, number, number, number, number?, number?, number?][];   // ... and (set when the roads are built) the width as drawn, metres, and a road's half: the side its only pavement is on (0: both sides; 1 / -1 a divided road's, 2 / -2 a road split down the middle)
  /* street fields: */   // street: line, width m, flags (1 bridge, 2 roundabout, 4 one-way, 8 Atal Setu), class (trunk 0 ... service 11), name index, lanes (OSM; 0 unknown)
  p: [Flat, number][];                               // footpath: line, flags (1 steps, 2 bridge)
  water: Flat[]; mang: Flat[]; marsh: Flat[];
  eg: number; ew: number; eh: number; elev: number[];  // heights in metres on a grid every eg tiles
  names: string[]; places: [string, number, number][]; lm: Landmark[];
  ovt?: number;                                      // 1: every building is a real footprint (Overture), so nothing is filled in
  wl?: number;                                       // a lake map: the lake's level above the sea (m); it is the water level here, heights are true
  streams?: [Flat, number][];                        // ... rivers and streams below it, drawn on the ground: line (tiles), width m
  crest?: { p: Flat; top: number; slope: number; poly: Flat };   // ... an earth dam: its crest line, height over the lake, face slope, outline
  named?: [string, string, number, number, number][];   // style, name, x, y (tiles), storeys (0 = unknown)
  casinos?: [string, number, number, number, number][]; // name, x, y (tiles), heading (rad), length (m)
  shops?: [string, string, number, number, number][];   // name, kind, x, y (tiles), famous (1), from OpenStreetMap
  piece?: { r: number; c: number };
  cliff?: Flat[];                                      // cliffs from OpenStreetMap (tools/osm_terrain.py): lines, tiles
  peaks?: [number, number, number][];                  // surveyed hilltops: x, y (tiles), height m
  plaza?: Flat[];                                      // squares and promenades (tools/plaza_tags.py: closed highway=pedestrian areas): outlines, tiles; paved, and no road on them
  salt?: Flat[]; farm?: [Flat, number][]; brook?: Flat[];   // the countryside (tools/country_tags.py): salt pans, upland fields (1 vegetables, 2 hill paddy), streams in the woods
  kxLat?: number;                                       // the latitude whose east-west scale the map is drawn at (all pieces of Goa share the home map's)                     // a piece of Goa (tools/build_piece.sh): r pieces north and c east of the home one
}

/** The piece of Goa asked for (?piece=r1c0), or null for the home one (Panjim, r0c0). */
export function pieceKey(): string | null {
  const k = new URLSearchParams(location.search).get('piece');
  return k && /^r-?\d+c-?\d+$/.test(k) && k !== 'r0c0' ? k : null;
}

/** Load the map, telling `progress` how far along it is (0 to 1). The file comes compressed with no size given, so the
 *  share is of its known unpacked size (about 2.2 MB). */
async function fetchJson(url: string, progress: (f: number) => void, guess: number): Promise<any> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not load the map (${res.status})`);
  if (!res.body) return res.json();
  const total = Number(res.headers.get('content-length')) || guess, reader = res.body.getReader(), chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; progress(Math.min(0.99, got / total)); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  progress(1);
  return JSON.parse(new TextDecoder().decode(all));
}

/** A piece of Goa that joins on to the south of the map (tools/pack_region.py): its rows, features and heights, already
 *  in the whole map's tile coordinates. */
interface Region { name: string; dy: number; H: number; W: number; rows: string[]; names: string[]; eh: number; elev: number[]; [k: string]: any }

/** Join a region on to the south of the map: the map grows downwards, so everything already there keeps its place. */
function joinRegion(d: PanjimData, g: Region) {
  if (g.W !== d.W || g.dy !== d.H) { console.warn('map piece does not fit, left out:', g.name); return; }
  const D = d as any;
  d.rows.push(...g.rows);
  const off = d.names.length; d.names.push(...g.names);
  for (const r of g.r) { if (r[4] >= 0) r[4] += off; D.r.push(r); }
  for (const k of ['b', 'p', 'water', 'mang', 'marsh', 'lm', 'places', 'named', 'casinos', 'shops']) if (g[k]) (D[k] ??= []).push(...g[k]);
  D.elev.push(...g.elev); D.eh += g.eh;
  // the map's middle moves south by half the new piece (lat/lon to tiles is measured from the middle)
  d.centre = [d.centre[0] - g.H * T / 2 / 110540, d.centre[1]];
  d.H += g.H;
}

/** The map: the home piece (Panjim and around) and the pieces of Goa that join on to it, downloaded together, its
 *  heights taken down to the bare earth (bareEarth). */
export async function loadPanjim(progress: (f: number) => void = () => {}): Promise<PanjimData> {
  const d = await loadMap(progress); bareEarth(d); await loadPatch(d); return d;
}
async function loadMap(progress: (f: number) => void): Promise<PanjimData> {
  const base = import.meta.env.BASE_URL;
  // a separate piece of Goa (a day trip: ?map=selaulim): its own map file, nothing joined on
  const away = new URLSearchParams(location.search).get('map');
  if (away && /^[a-z0-9-]+$/.test(away)) return fetchJson(`${base}data/maps/${away}.json`, progress, 2_000_000);
  // another piece of Goa: its own map file, built the same way as the home one
  const pk = pieceKey();
  if (pk) return fetchJson(`${base}data/goa/${pk}.json`, progress, 6_000_000);
  let list: string[] = [];
  try { const r = await fetch(`${base}data/regions.json`); if (r.ok) list = await r.json(); } catch { /* just the home piece */ }
  const parts = new Array(list.length + 1).fill(0), tell = () => progress(parts.reduce((a, b) => a + b, 0) / parts.length);
  const [home, ...more] = await Promise.all([
    fetchJson(`${base}data/panjim.json`, f => { parts[0] = f; tell(); }, 2_200_000),
    ...list.map((n, i) => fetchJson(`${base}data/regions/${n}.json`, f => { parts[i + 1] = f; tell(); }, 2_000_000).catch(e => { console.warn('map piece', n, e); return null; })),
  ]);
  const d = home as PanjimData;
  for (const g of more) if (g) joinRegion(d, g as Region);
  return d;
}

export const pts = (f: Flat): [number, number][] => { const o: [number, number][] = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };

export function inPoly(p: [number, number][], x: number, y: number): boolean {
  let s = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1] + 1e-12) + p[i][0]) s = !s;
  return s;
}

/** ?bare=off: the heights as Copernicus measured them, tree tops and roofs included (to compare). */
const BARE = typeof location === 'undefined' || !location.search.includes('bare=off');

/** The heights are Copernicus GLO-30's, a surface model: it measures the tops of the trees and the roofs, not the
 *  ground. A palm belt behind a beach stood 8 m over the sand, a town 5 to 10 m over its streets, a road through the
 *  forest ran in a trench the depth of the trees. This takes them down to the bare earth, once, on the whole map (before
 *  it is cut into blocks, so the blocks meet), in three ways, the biggest cut winning:
 *  - things narrower than about 200 m standing up from the land round them (a grove, a block of houses): taken off,
 *    up to 18 m, less on a steep slope (where that test also bites into the hill itself);
 *  - wide groves and towns on the low, level coastal plain: the same with a window about 500 m across, up to 15 m;
 *  - mapped forest and plantations (OpenStreetMap): their canopy, 12 m and 6 m, eased in over a hundred metres at their
 *    edges (a forest wider than any window stood as a plateau of tree tops).
 *  The cut is smoothed so it never leaves a step, and never goes below the lowest ground round about. Run once per map
 *  (marked on it); any height grid (Copernicus, CartoDEM) goes through it the same. */
export function bareEarth(d: PanjimData) {
  const D = d as PanjimData & { bare?: number };
  if (D.bare || !BARE || RAW_GROUND || d.wl !== undefined || !d.elev?.length) return;
  D.bare = 1;
  const w = d.ew, h = d.eh, n = w * h, cell = d.eg * T, E = Float32Array.from(d.elev);
  // a min or max over a square r cells out, done along the rows then the columns
  const pass = (A: Float32Array, r: number, mx: boolean) => {
    const B = new Float32Array(n), C = new Float32Array(n), sg = mx ? -1 : 1;   // (a max is a min of the negated heights)
    for (let j = 0; j < h; j++) { const o = j * w; for (let i = 0; i < w; i++) { let v = 1e9; const k1 = i + r < w ? i + r : w - 1; for (let k = i - r > 0 ? i - r : 0; k <= k1; k++) { const a = sg * A[o + k]; if (a < v) v = a; } B[o + i] = v; } }
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { let v = 1e9; const k1 = j + r < h ? j + r : h - 1; for (let k = j - r > 0 ? j - r : 0; k <= k1; k++) { const a = B[k * w + i]; if (a < v) v = a; } C[j * w + i] = sg * v; }
    return C;
  };
  const open = (r: number) => pass(pass(E, r, false), r, true);   // the land with everything narrower than 2r + 1 cells taken off
  const blur = (A: Float32Array, times: number) => {   // 1-2-1 across, then down (the edges keep their own weight)
    let a = A;
    for (let t = 0; t < times; t++) {
      const b = new Float32Array(n), c = new Float32Array(n);
      for (let j = 0; j < h; j++) { const o = j * w; for (let i = 0; i < w; i++) { const l = i > 0 ? a[o + i - 1] : a[o + i], r = i < w - 1 ? a[o + i + 1] : a[o + i]; b[o + i] = (l + 2 * a[o + i] + r) / 4; } }
      for (let j = 0; j < h; j++) { const o = j * w, u = j > 0 ? o - w : o, dn = j < h - 1 ? o + w : o; for (let i = 0; i < w; i++) c[o + i] = (b[u + i] + 2 * b[o + i] + b[dn + i]) / 4; }
      a = c;
    }
    return a;
  };
  const slope = (A: Float32Array, i: number, j: number) => {
    const a = (x: number, y: number) => A[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
    return Math.hypot(a(i + 1, j) - a(i - 1, j), a(i, j + 1) - a(i, j - 1)) / (2 * cell);
  };
  const o2 = open(2), o6 = open(6), low = pass(E, 4, false);   // low: the lowest height within about 160 m
  // how much of each height cell is mapped forest or plantation (its tiles in the map's rows)
  const cover = new Float32Array(n), g = d.eg;   // (each tile counted in the height cell nearest it)
  const cnt = new Float32Array(n);
  for (let y = 0; y < d.H; y++) { const row = d.rows[y], j = Math.min(h - 1, Math.round(y / g)); for (let x = 0; x < d.W; x++) { const c = row.charCodeAt(x), k = j * w + Math.min(w - 1, Math.round(x / g)); cover[k] += c === 70 ? 12 : c === 80 ? 6 : 0; cnt[k]++; } }   // (F, P)
  for (let k = 0; k < n; k++) if (cnt[k]) cover[k] /= cnt[k];
  const canopy = blur(cover, 2);
  const cut = new Float32Array(n);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, s2 = slope(o2, i, j), s6 = slope(o6, i, j);
    const small = Math.min(E[k] - o2[k], 18) * Math.max(0.2, Math.min(1, 1 - s2 / 0.4));
    const wide = o6[k] < 30 && s6 < 0.06 ? Math.min(E[k] - o6[k], 15) * Math.max(0, Math.min(1, (30 - o6[k]) / 10)) * (1 - s6 / 0.06) : 0;
    cut[k] = Math.max(small, wide, canopy[k]);
  }
  const cs = blur(cut, 2);
  const out = new Array<number>(n);
  for (let k = 0; k < n; k++) out[k] = Math.round(Math.max(0, E[k] - cs[k], low[k] - 0.5) * 10) / 10;
  d.elev = out;
}

/** Water up on the land at its own height (?ponds=off: all water at sea level, as before, for comparisons). */
const PONDS = typeof location === 'undefined' || !location.search.includes('ponds=off');

/** The ground: which tiles are water, and the height (metres, already exaggerated) at every tile corner. */
export class Ground {
  readonly W: number; readonly H: number;
  readonly wet: Uint8Array;            // 1 where a tile is the sea's water (the sea, the rivers and creeks it reaches), 2 a pond or stream up on the land (at its own height)
  /** A place measured finer than the tiles (Dudhsagar Falls), if this map has it: world/patch.ts. */
  readonly patch: Patch | null = null;
  /** The gorge of the Tambdi Surla waterfall, if this map has it: world/glen.ts. */
  readonly glen: Glen | null = null;
  /** Whichever of the two this map has: how closed its forest is, where nothing grows, its middle. */
  get wild(): { jungle(X: number, Z: number): number; bare(X: number, Z: number): boolean; rock(X: number, Z: number): number } | null { return this.patch ?? this.glen; }
  /** Fort Aguada's court, moat and sea walls, if this map has them: areas/aguadaGround.ts. */
  readonly fort: FortGround | null = null;
  /** Close to a river wall (world/promenade.ts): the ground there stays under the water, or its bank stuck out past the stones. */
  quay?: (X: number, Z: number) => boolean;
  /** Level ground under the Old Secretariat: world/pads.ts. */
  pads: Pad[] = [];
  readonly corner: Float32Array;       // height at each tile corner, (W + 1) x (H + 1)

  /** A ground worked out elsewhere (world/groundWorker.ts, off the main thread): its water and corner heights. */
  static from(d: PanjimData, wet: Uint8Array, corner: Float32Array): Ground {
    const g = Object.create(Ground.prototype) as Ground; Object.assign(g, { d, W: d.W, H: d.H, wet, corner, patch: patchOf(d), glen: glenOf(d), fort: fortOf(d), pads: [] }); g.pads = padsOf(d, (X, Z) => g.plainAt(X, Z)); return g;
  }

  constructor(readonly d: PanjimData) {
    const W = this.W = d.W, H = this.H = d.H;
    this.wet = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d.rows[y][x] === 'W') this.wet[y * W + x] = 1;
    // mapped water inside the land (Ourém creek, ponds): a tile whose middle is in it is water too
    const by = new Int32Array(W * H).fill(-1), fill: number[] = [], inW: number[] = [];   // (which outline filled each tile; each outline's tiles, and how many the tile map has as water)
    for (const [fi, f] of d.water.entries()) {
      fill.push(0); inW.push(0);
      const p = pts(f); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      // row by row: where the row's centre line crosses the outline, then the tiles between (the same test as inPoly at
      // each tile's middle, without going round the whole outline for every tile: a river is a thousand points)
      const xs: number[] = [];
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.floor(y1)); y++) {
        const cy = y + 0.5; xs.length = 0;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > cy) !== (p[j][1] > cy)) xs.push((p[j][0] - p[i][0]) * (cy - p[i][1]) / (p[j][1] - p[i][1] + 1e-12) + p[i][0]);
        if (!xs.length) continue;
        xs.sort((a, b) => a - b);
        let k = 0;   // how many crossings are at or left of the tile's middle (inside: an odd number to its right)
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.floor(x1)); x++) {
          const cx = x + 0.5; while (k < xs.length && xs[k] <= cx) k++;
          if ((xs.length - k) % 2 === 1) { this.wet[y * W + x] = 1; by[y * W + x] = fi; fill[fi]++; if (d.rows[y][x] === 'W') inW[fi]++; }
        }
      }
    }
    // islands (Dec 2026): a river's outline is sent without its holes, so filled alone it drowned the islands inside it
    // (Divar and Chorao, 9 km2 and their villages, stood in the Mandovi). The tile map, painted from the same OpenStreetMap
    // outlines with their holes, has them as land: a patch the outlines filled that the tile map holds as land (fields,
    // ground, woods) is land again, if the outline round it is water the tile map does have (a river, its islands left
    // out). Water the tile map has not got at all (a pond, a creek too narrow for it) stays water, and so do a road's
    // tiles over the water (a bridge) and a few tiles of rounding.
    if (d.rows.some(r => r.includes('W'))) {
      const seen = new Uint8Array(W * H), LAND = 'GPFMBSC', st: number[] = [], comp: number[] = [];
      for (let i0 = 0; i0 < W * H; i0++) {
        if (seen[i0] || this.wet[i0] !== 1 || d.rows[(i0 / W) | 0][i0 % W] === 'W') continue;
        st.length = comp.length = 0; st.push(i0); seen[i0] = 1; let land = 0;
        while (st.length) {
          const k = st.pop()!, x = k % W, y = (k / W) | 0; comp.push(k); if (LAND.includes(d.rows[y][x])) land++;
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay, n = ny * W + nx; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[n] && this.wet[n] === 1 && d.rows[ny][nx] !== 'W') { seen[n] = 1; st.push(n); } }
        }
        const votes = new Map<number, number>(); for (const k of comp) if (by[k] >= 0) votes.set(by[k], (votes.get(by[k]) ?? 0) + 1);
        let fo = -1, fv = 0; for (const [o, v] of votes) if (v > fv) { fv = v; fo = o; }
        const river = fo >= 0 && inW[fo] >= fill[fo] * 0.3;   // the tile map has this outline as water: what it left out is its islands
        if (comp.length >= 8 && land >= comp.length * 0.5 && river) for (const k of comp) this.wet[k] = 0;
      }
    }
    // which water is the sea's (the sea, the rivers and creeks it reaches up) and which is inland, up on the land (a pond
    // or a tank on a hill, a stream): each body of water joined tile to tile, inland when even its lowest tile stands
    // over 4 m. All water was taken to lie at sea level: every hill pond was dug into a pit down to the sea, the ground
    // round it eased down too, and the roads beside it ran down into the crater
    // up on the land a tile marked water with a house standing on it is land (a paddy field or an old tank built over):
    // the houses stood in ponds
    if (d.wl === undefined && PONDS) for (const [f] of d.b) {
      const p = pts(f); let cx = 0, cy = 0; for (const [x, y] of p) { cx += x; cy += y; } cx /= p.length; cy /= p.length;
      const tx = Math.floor(cx), ty = Math.floor(cy), i = ty * W + tx; if (cx < 0 || cy < 0 || cx >= W || cy >= H || !this.wet[i]) continue;
      // low down too, where the water is a speckle among dry land (salt pans, wet paddy, a fish pond): the house stands on
      // the bund; in open water (the river, the sea: a casino boat, a jetty) it stays on the water
      let dry = 0; for (let b2 = -1; b2 <= 1; b2++) for (let a2 = -1; a2 <= 1; a2++) { const x2 = tx + a2, y2 = ty + b2; if ((a2 || b2) && x2 >= 0 && y2 >= 0 && x2 < W && y2 < H && !this.wet[y2 * W + x2]) dry++; }
      if (this.rawHeight(tx + 0.5, ty + 0.5) > 4 || dry >= 3) this.wet[i] = 0;
    }
    const body = new Int32Array(W * H).fill(-1), level: number[] = [];   // level: an inland body's height (null-ish -1e9: the sea's)
    if (d.wl === undefined && PONDS) for (let i0 = 0; i0 < W * H; i0++) {
      if (!this.wet[i0] || body[i0] >= 0) continue;
      const id = level.length, st = [i0], tiles: number[] = []; body[i0] = id; let lo = 1e9;
      while (st.length) {
        const i = st.pop()!, x = i % W, y = (i / W) | 0; tiles.push(i); lo = Math.min(lo, this.rawHeight(x + 0.5, y + 0.5));
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (this.wet[n] && body[n] < 0) { body[n] = id; st.push(n); } }
      }
      level.push(lo > 4 ? lo : -1e9);
    }
    // and a stretch of a stream high up on the land is at its own height too, even where it runs down to the river (it
    // was cut down to sea level through land 15 m up); the low reaches of the rivers (heights a few metres off) stay the sea's
    const own = new Float32Array(W * H).fill(-1e9);
    if (d.wl === undefined && PONDS) for (let i = 0; i < W * H; i++) if (this.wet[i]) { const r = this.rawHeight(i % W + 0.5, ((i / W) | 0) + 0.5); if (r > 8 || (body[i] >= 0 && level[body[i]] > -1e9)) own[i] = r; }   // (each tile at its own height: a stream runs downhill; the whole of one at its lowest point cut a 60 m trench down a hillside)
    const inland = (i: number) => own[i] > -1e9;
    // (kept in `wet` as 2: water for what may stand there, land for the shape of the ground and the sea's shore)
    // how far each land tile is from the sea's water, so the ground eases down to the shore (not to a pond up a hill)
    const dist = new Float32Array(W * H).fill(99), q: number[] = [];
    for (let i = 0; i < W * H; i++) if (this.wet[i] && !inland(i)) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, y = (i / W) | 0, nd = dist[i] + 1;
      if (nd > 40) continue;   // (out to 800 m: the low shore's slope below)
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, ny = y + ay; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (dist[n] > nd) { dist[n] = nd; q.push(n); }
      }
    }
    // near a cliff the ground keeps its own steep drop (the gentle shore below stops there)
    const cliffy = new Uint8Array(W * H);
    for (const f of d.cliff ?? []) { const p = pts(f); for (let k = 1; k < p.length; k++) { const [ax, ay] = p[k - 1], [bx, by] = p[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2)); for (let s2 = 0; s2 <= n; s2++) { const x = ax + (bx - ax) * s2 / n, y = ay + (by - ay) * s2 / n; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy; if (tx >= 0 && ty >= 0 && tx < W && ty < H) cliffy[ty * W + tx] = 1; } } } }
    this.corner = new Float32Array((W + 1) * (H + 1));
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      let land = 0, dm = 99, n = 0, sand = false, nearCliff = false, pond = 1e9;
      for (const [ax, ay] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const tx = i + ax, ty = j + ay;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
        n++; const ti = ty * W + tx; if (!this.wet[ti] || inland(ti)) land++; if (inland(ti)) pond = Math.min(pond, own[ti]);
        dm = Math.min(dm, dist[ty * W + tx]);
        const ch = d.rows[ty][tx]; if (ch === 'S' || ch === 'B') sand = true;
        if (cliffy[ty * W + tx]) nearCliff = true;
      }
      const raw = this.rawHeight(i, j) - (d.wl ?? 0), flat = RAW_GROUND || d.ovt || d.wl !== undefined ? raw : raw < 12 ? raw * 0.33 : 4 + (raw - 12);   // true heights on the accurate maps; the old ones flatten the lowlands
      let h = flat * EXAG * Math.min(1, dm / 3) + 0.6;
      // the low shore rises gently from the water: a beach about 1 in 30; a river bank or other low shore 1 in 20 for its
      // first 60 m (the Mandovi's and the Zuari's banks are a few metres over the water, not a 10 m bank), then 1 in 7
      // (the heights there are a surface model's: bumps of a few metres from trees and huts made beaches stand above the
      // sea in a step). High ground (a headland, a fort on its cliff) keeps its own heights.
      if (d.wl === undefined && !RAW_GROUND && dm < 99 && !nearCliff) {
        const m = Math.max(0, dm - 0.5) * T, cap = sand ? 0.6 + m * 0.033 : 0.6 + Math.min(m, 60) * 0.05 + Math.max(0, m - 60) * 0.14, k = Math.max(0, Math.min(1, (25 - raw) / 10));
        if (h > cap) h = h + (cap - h) * k;
      }
      // an inland pond's ground: a little under its own level (its shore a gentle dip, not a pit to the sea)
      if (pond < 1e9) { const r2 = pond - (d.wl ?? 0), lv = (RAW_GROUND || d.ovt ? r2 : r2 < 12 ? r2 * 0.33 : 4 + (r2 - 12)) * EXAG + 0.6; h = Math.min(h, lv - 0.8); }
      // a corner touching more water than land sits under the water; between, it slopes down to it
      const f = land / n;   // of the tiles round the corner that are on this map (a corner on the edge has only two: it sank into a trench where blocks of Goa meet)
      this.corner[j * (W + 1) + i] = f >= 0.75 ? h : f <= 0.25 ? -2.2 : -2.2 + (h + 2.2) * (f - 0.25) / 0.5;
    }
    for (let i = 0; i < W * H; i++) if (inland(i)) this.wet[i] = 2;
    if (d.crest) this.dam(d.crest);
    if (!RAW_GROUND) this.levelStreets(d);
    this.patch = patchOf(d); this.glen = glenOf(d); this.fort = fortOf(d); this.pads = padsOf(d, (X, Z) => this.plainAt(X, Z));
  }

  /** An earth dam: the ground inside its outline (and close to its crest) is raised to a bank, level along the crest
   *  and sloping down its face at `slope`, never lower than the ground already there. */
  private dam(c: NonNullable<PanjimData['crest']>) {
    const line = pts(c.p), poly = pts(c.poly), W = this.W;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const dl = (x: number, y: number) => { let b = 1e9; for (let k = 1; k < line.length; k++) { const [ax, ay] = line[k - 1], [bx, by] = line[k], vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)); b = Math.min(b, Math.hypot(ax + vx * t - x, ay + vy * t - y)); } return b * T; };
    for (let j = Math.max(0, Math.floor(y0) - 6); j <= Math.min(this.H, Math.ceil(y1) + 6); j++) for (let i = Math.max(0, Math.floor(x0) - 6); i <= Math.min(W, Math.ceil(x1) + 6); i++) {
      const k = j * (W + 1) + i; if (this.corner[k] < -1) continue;    // the lake's side stays in the lake
      const dd = dl(i, j); if (dd > 30 && !inPoly(poly, i, j)) continue;   // a crest 14 m wide: wider than a ground square, so it shows
      this.corner[k] = Math.max(this.corner[k], c.top - c.slope * Math.max(0, dd - 14));
    }
  }

  /** Streets lie flat in the ground: each street's height is smoothed along its length, and the ground under it (and a
   *  little either side) is set to that, so a road never tilts sideways or cuts into a bank. Past that the ground eases
   *  back to its own height over the next 40 m (it met the road in a step: on a hillside a road stood on a shelf with a
   *  bank above it and a drop below). Bridges keep their decks. */
  private levelStreets(d: PanjimData) {
    const W = this.W, w = W + 1, C = this.corner, best = new Float32Array(C.length).fill(1e9), tgt = new Float32Array(C.length), edge = new Float32Array(C.length), BLEND = 2;
    for (const [f, width, flags] of d.r) {
      if (flags & 1) continue;                                          // a bridge: its own deck
      const p = pts(f), S: [number, number][] = [];
      for (let k = 1; k < p.length; k++) { const [ax, ay] = p[k - 1], [bx, by] = p[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25)); for (let t = k === 1 ? 0 : 1; t <= n; t++) S.push([ax + (bx - ax) * t / n, ay + (by - ay) * t / n]); }
      if (!S.length) continue;
      const span = flags & 48 ? 40 : 8;   // on an embankment or in a cutting (OpenStreetMap): a steadier line over the dips and rises (about 400 m)
      const raw = S.map(([x, y]) => this.heightAt(x * T, y * T)), hs = raw.map((_, k) => { let s = 0, n = 0; for (let q = Math.max(0, k - span); q <= Math.min(raw.length - 1, k + span); q++) { s += raw[q]; n++; } return s / n; });   // smoothed along the street (about 80 m)
      const r = width / 2 / T + 0.75, R = r + BLEND;
      S.forEach(([x, y], k) => {
        for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(this.H, Math.ceil(y + R)); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(W, Math.ceil(x + R)); i++) {
          const dd = Math.hypot(i - x, j - y), idx = j * w + i;
          if (dd < R && dd - r < best[idx] - edge[idx]) { best[idx] = dd; edge[idx] = r; tgt[idx] = hs[k]; }   // (the nearest road, measured from its edge)
        }
      });
    }
    for (let idx = 0; idx < C.length; idx++) {
      if (best[idx] >= 1e9 || !(d.wl !== undefined ? C[idx] > -1 : C[idx] > 0)) continue;   // (a lake map's valleys lie below the water)
      const t = d.wl !== undefined ? tgt[idx] : Math.max(0.6, tgt[idx]), past = best[idx] - edge[idx];
      if (past <= 0) { C[idx] = t; continue; }
      const u = 1 - past / BLEND, f = u * u * (3 - 2 * u);   // eased: level at the road, the ground's own height 40 m out
      C[idx] = C[idx] + (t - C[idx]) * f;
    }
  }

  /** The surveyed height in metres at tile position (x, y). */
  rawHeight(x: number, y: number): number {
    const d = this.d, g = d.eg, fx = Math.max(0, Math.min(d.ew - 1.001, x / g)), fy = Math.max(0, Math.min(d.eh - 1.001, y / g));
    const i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j, e = (a: number, b: number) => d.elev[(j + b) * d.ew + i + a];
    return Math.max(0, (e(0, 0) * (1 - tx) + e(1, 0) * tx) * (1 - ty) + (e(0, 1) * (1 - tx) + e(1, 1) * tx) * ty);
  }

  /** Where things stand: the ground's height, but never under the shore line (0.6 m) on the sea maps; on a lake map the
   *  valleys below the lake are really lower, so there is no floor. */
  groundAt(X: number, Z: number): number { return this.d.wl !== undefined ? this.heightAt(X, Z) : Math.max(0.6, this.heightAt(X, Z)); }

  /** As groundAt, for drawing the ground itself: under Fort Aguada's models it keeps out of the way of their own floors. */
  drawnAt(X: number, Z: number): number { return this.fort ? Math.max(this.d.wl !== undefined ? -1e9 : 0.6, this.fort.drawn(X, Z, this.plainAt(X, Z))) : this.groundAt(X, Z); }

  /** The ground's drawn height (metres) at world position (X, Z). */
  heightAt(X: number, Z: number): number { const h = this.plainAt(X, Z); return this.fort ? this.fort.height(X, Z, h) : h; }
  private plainAt(X: number, Z: number): number {
    const W = this.W, x = Math.max(0, Math.min(W - 0.001, X / T)), y = Math.max(0, Math.min(this.H - 0.001, Z / T));
    const i = x | 0, j = y | 0, tx = x - i, ty = y - j, w = W + 1, k = j * w + i, c = this.corner;
    const h = (c[k] * (1 - tx) + c[k + 1] * tx) * (1 - ty) + (c[k + w] * (1 - tx) + c[k + w + 1] * tx) * ty;
    for (const p of this.pads) if (Math.abs(X - p.x) < 60 && Math.abs(Z - p.z) < 40) return onPad(p, X, Z, h);
    return this.patch ? this.patch.height(X, Z, h) : this.glen ? this.glen.height(X, Z, h) : h;
  }

  /** 0 on water, 1 on land, blending smoothly between tile centres: the drawn shoreline is where this is 0.5. */
  landAt(X: number, Z: number): number {
    const W = this.W, H = this.H, x = Math.max(0, Math.min(W - 1.001, X / T - 0.5)), y = Math.max(0, Math.min(H - 1.001, Z / T - 0.5));
    const i = x | 0, j = y | 0, u = x - i, v = y - j, L = (a: number, b: number) => this.wet[(j + b) * W + i + a] === 1 ? 0 : 1;   // (a pond up on the land is land here: only the sea's water)
    return (L(0, 0) * (1 - u) + L(1, 0) * u) * (1 - v) + (L(0, 1) * (1 - u) + L(1, 1) * u) * v;
  }

  isWet(X: number, Z: number): boolean { if (this.fort?.dry(X, Z)) return false; if (this.glen?.owns(X, Z)) return this.glen.wet(X, Z);
    const x = Math.floor(X / T), y = Math.floor(Z / T);
    return x < 0 || y < 0 || x >= this.W || y >= this.H || this.wet[y * this.W + x] !== 0;   // the sea's water or a pond
  }
}

/** How high a bridge's deck is (world points along it). The long river bridges stand 5 m over the water (Atal Setu
 *  14 m more); a short creek bridge in town is level with the road at its two ends, so the street runs straight on. */
export function bridgeDeck(g: Ground, line: [number, number][], flags: number): number {
  let L = 0; for (let i = 1; i < line.length; i++) L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  const end = (p: [number, number]) => g.groundAt(p[0], p[1]) + 0.2;
  const ends = Math.max(end(line[0]), end(line[line.length - 1]));
  if (L < 160 && !(flags & 8)) return ends;
  return Math.max(5, ends + 0.1) + ((flags & 8) ? 14 : 0);
}

/** Atal Setu: its deck over the river (metres; it stands about 15 m higher than the two older Mandovi bridges) and the
 *  grade of its approach viaducts. */
export const ATAL_DECK = 26, ATAL_GRADE = 0.045;
/** The ends of Atal Setu's cable-stayed main bridge (from its outline in OpenStreetMap), Panjim end first, in world metres. */
export function atalMain(d: PanjimData): [[number, number], [number, number]] {
  const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
  const w = (la: number, lo: number): [number, number] => [(lo - clon) * kx + d.W * T / 2, (clat - la) * ky + d.H * T / 2];
  return [w(15.4979, 73.83733), w(15.50591, 73.83662)];
}
/** The point `s` metres along a line. */
export function pointOn(line: [number, number][], s: number): [number, number] {
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az);
    if (acc + l >= s) { const t = (s - acc) / (l || 1); return [ax + (bx - ax) * t, az + (bz - az) * t]; }
    acc += l;
  }
  return line[line.length - 1];
}

/** Height profiles for every bridge (keyed by its line in the map data): a function of the distance along the line.
 *  A bridge rises from road level over a ramp where it meets an ordinary road, and stays at the shared height where it
 *  joins another bridge piece, so flyovers made of several pieces run as one deck. A short creek bridge between two
 *  ordinary roads stays level with them. */
export function bridgeProfiles(d: PanjimData, g: Ground): Map<Flat, (s: number) => number> {
  const key = (x: number, y: number) => `${Math.round(x * 50)},${Math.round(y * 50)}`;
  const B = d.r.filter(r => (r[2] & 1) !== 0).map(r => {
    const line = pts(r[0]).map(([x, y]) => [x * T, y * T] as [number, number]);
    let L = 0; for (let i = 1; i < line.length; i++) L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const p = pts(r[0]);
    return { f: r[0], flags: r[2], line, L, k0: key(p[0][0], p[0][1]), k1: key(p[p.length - 1][0], p[p.length - 1][1]), D: 0 };
  });
  const at = new Map<string, number[]>(); B.forEach((b, i) => { for (const k of [b.k0, b.k1]) { const a = at.get(k) ?? []; a.push(i); at.set(k, a); } });
  const ground = (p: [number, number]) => g.groundAt(p[0], p[1]) + 0.2;
  const joined = (b: typeof B[number], k: string) => (at.get(k) ?? []).length > 1;
  for (const b of B) {
    const atal = (b.flags & 8) !== 0, ends = Math.max(ground(b.line[0]), ground(b.line[b.line.length - 1]));
    const low = b.L < 160 && !atal && !joined(b, b.k0) && !joined(b, b.k1);
    b.D = low ? ends : Math.max(5, ends + 0.1) + (atal ? 14 : 0);
  }
  const out = new Map<Flat, (s: number) => number>();
  // Atal Setu and everything built on to it (its approach viaducts, slip roads and the Porvorim elevated corridor) as one
  // structure, as built: the deck stands ATAL_DECK m over the river along the cable-stayed main bridge and comes down the
  // viaducts at a steady grade to each place where it lands on an ordinary road; elsewhere it runs on piers a few metres
  // over the ground.
  const inAtal = new Set<number>();
  B.forEach((b, i) => { if (b.flags & 8) inAtal.add(i); });   // both carriageways
  if (inAtal.size) {
    const todo = [...inAtal];
    while (todo.length) { const i = todo.pop()!; for (const k of [B[i].k0, B[i].k1]) for (const j of at.get(k) ?? []) if (!inAtal.has(j)) { inAtal.add(j); todo.push(j); } }
    // the lowest the deck may be at each joint: rising from each landing at the grade (shortest way along the structure)
    const V = new Map<string, number>(), ptOf = new Map<string, [number, number]>();
    for (const i of inAtal) { const b = B[i]; ptOf.set(b.k0, b.line[0]); ptOf.set(b.k1, b.line[b.line.length - 1]); }
    for (const [k, p] of ptOf) if ((at.get(k) ?? []).filter(j => inAtal.has(j)).length === 1) V.set(k, ground(p));
    for (let pass = 0; pass < 80; pass++) {   // Bellman-Ford over the few dozen pieces
      let moved = false;
      for (const i of inAtal) {
        const b = B[i], v0 = V.get(b.k0) ?? Infinity, v1 = V.get(b.k1) ?? Infinity;
        if (v0 + ATAL_GRADE * b.L < v1 - 1e-6) { V.set(b.k1, v0 + ATAL_GRADE * b.L); moved = true; }
        if (v1 + ATAL_GRADE * b.L < v0 - 1e-6) { V.set(b.k0, v1 + ATAL_GRADE * b.L); moved = true; }
      }
      if (!moved) break;
    }
    const main = atalMain(d), mainD = (x: number, z: number) => {
      const [ax, az] = main[0], [bx, bz] = main[1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - ax - dx * t, z - az - dz * t);
    };
    // the ground under the structure, with the bumps of the tree canopy in the elevation data taken out (the highest
    // point within 60 m either way: the deck then rides over the hillside in one smooth line, never into it)
    const step = 4, W = 15, raw = new Map<number, number[]>(), env = new Map<number, number[]>();
    for (const i of inAtal) {
      const b = B[i], n = Math.max(1, Math.ceil(b.L / step)), G: number[] = [];
      for (let q = 0; q <= n; q++) G.push(ground(pointOn(b.line, b.L * q / n)));
      raw.set(i, G); env.set(i, G.map((_, q) => { let m = -Infinity; for (let k = Math.max(0, q - W); k <= Math.min(n, q + W); k++) m = Math.max(m, G[k]); return m; }));
    }
    const Hs = new Map<number, number[]>();
    for (const i of inAtal) {
      const b = B[i], v0 = V.get(b.k0) ?? 5, v1 = V.get(b.k1) ?? 5, G = raw.get(i)!, E = env.get(i)!, n = G.length - 1, H: number[] = [];
      for (let q = 0; q <= n; q++) {
        const sq = b.L * q / n, p = pointOn(b.line, sq);
        const rise = Math.min(v0 + ATAL_GRADE * sq, v1 + ATAL_GRADE * (b.L - sq));          // up from the landings
        const top = Math.max(E[q] + 6, ATAL_DECK - ATAL_GRADE * mainD(p[0], p[1]));          // over the river, or on piers over the land
        H.push(Math.min(rise, top));
      }
      // no dips (a valley between two ridges is bridged straight across), then smoothed over 40 m
      for (let pass = 0; pass < 2; pass++) { for (let q = 1; q <= n; q++) H[q] = Math.max(H[q], H[q - 1] - ATAL_GRADE * b.L / n); for (let q = n - 1; q >= 0; q--) H[q] = Math.max(H[q], H[q + 1] - ATAL_GRADE * b.L / n); }
      const S = H.map((_, q) => { let a = 0, c = 0; for (let k = Math.max(0, q - 5); k <= Math.min(n, q + 5); k++) { a += H[k]; c++; } return a / c; });
      S[0] = H[0]; S[n] = H[n];
      Hs.set(i, S);
    }
    // where pieces meet, they meet at one height: each end eases to the joint's average over its last 30 m
    const jointH = new Map<string, number[]>();
    for (const i of inAtal) { const b = B[i], H = Hs.get(i)!; for (const [k, h] of [[b.k0, H[0]], [b.k1, H[H.length - 1]]] as [string, number][]) { const a = jointH.get(k) ?? []; a.push(h); jointH.set(k, a); } }
    for (const i of inAtal) {
      const b = B[i], H = Hs.get(i)!, G = raw.get(i)!, n = H.length - 1, avg = (k: string) => { const a = jointH.get(k)!; return a.reduce((x, y) => x + y, 0) / a.length; };
      const d0 = avg(b.k0) - H[0], d1 = avg(b.k1) - H[n], ease = Math.max(1, Math.min(n, Math.round(30 / (b.L / n))));
      for (let q = 0; q <= n; q++) H[q] += d0 * Math.max(0, 1 - q / ease) + d1 * Math.max(0, 1 - (n - q) / ease);
      for (let q = 0; q <= n; q++) H[q] = Math.max(H[q], G[q] + 0.2);   // never into the ground
      out.set(b.f, sq => { const u = Math.max(0, Math.min(n, sq / b.L * n)), q = Math.min(n - 1, Math.floor(u)), t = u - q; return H[q] + (H[q + 1] - H[q]) * t; });
    }
  }
  for (const b of B) {
    if (inAtal.has(B.indexOf(b))) continue;
    const endH = (k: string, p: [number, number]) => joined(b, k) ? Math.max(...(at.get(k) ?? []).map(i => B[i].D)) : ground(p);
    const H0 = endH(b.k0, b.line[0]), H1 = endH(b.k1, b.line[b.line.length - 1]), D = b.D, L = b.L;
    if (L > 500 && !(b.flags & 8)) {
      // a long stretch marked as a bridge (a highway over a creek or two): it runs on the ground and only rises over
      // the water, ramping at 1 in 12; where it joins another bridge piece it starts at that piece's height
      const step = 10, samples: [number, number][] = [];
      const pointAt = (s: number): [number, number] => {
        let acc = 0;
        for (let i = 1; i < b.line.length; i++) {
          const [ax, az] = b.line[i - 1], [bx, bz] = b.line[i], l = Math.hypot(bx - ax, bz - az);
          if (acc + l >= s) { const t = (s - acc) / (l || 1); return [ax + (bx - ax) * t, az + (bz - az) * t]; }
          acc += l;
        }
        return b.line[b.line.length - 1];
      };
      for (let s = 0; s <= L; s += step) { const p = pointAt(s); samples.push([s, g.landAt(p[0], p[1]) < 0.5 ? Math.max(5, ground(p) + 3) : ground(p)]); }
      samples.push([0, H0], [L, H1]);
      out.set(b.f, s => { let h = 0; for (const [sj, tj] of samples) h = Math.max(h, tj - Math.abs(s - sj) / 12); return h; });
      continue;
    }
    const ramp = Math.max(1, Math.min(120, L * 0.45)), sm = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    out.set(b.f, s => D + (H0 - D) * (1 - sm(s / ramp)) + (H1 - D) * (1 - sm((L - s) / ramp)));
  }
  return out;
}
