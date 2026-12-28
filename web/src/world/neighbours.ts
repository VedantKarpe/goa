// The rest of Goa round the piece being played, streamed in as the child (or the plane) comes near it: every piece
// is cut into blocks about 3 km across, and the blocks within sight are built with the same builders as the piece
// itself (ground, water, roads, houses, trees), each in a group shifted to its place on the one Goa grid
// (tools/build_piece.sh lays every piece out at the same scale, so they meet exactly). Far blocks are dropped again.
// The download and the ground's sums run in a worker (world/groundWorker.ts); the rest is built a few milliseconds a
// frame, so the game keeps running while the land streams in.
import { hasOwnModel, loadPatch } from './patch'; import { oldGoaSites, underSite } from '../areas/oldgoaSites'; import { siteSolids } from '../areas/siteSolids';
import * as THREE from 'three';
import { Ground, T, type PanjimData } from './data';
import { nearFirst, room } from './slice';
import { buildTerrain, waterSteps, buildStreams, groundShade, ringFade, ringOf } from './terrain';
import { roadSteps, StreetIndex } from './roads';
import { buildingSteps, BuildingIndex, cullChunks, lodBuildings } from './buildings';
import { treeSteps } from './trees';
import { paintSteps } from '../ui/minimap';
import type { LazyChunks } from './lazy';

export interface PieceInfo { key: string; r: number; c: number; name: string; W: number; H: number; centre: [number, number] }

interface Block {
  key: string; group: THREE.Group; ox: number; oz: number; w: number; h: number; g: Ground;
  terrain: THREE.Group; roads: THREE.Group; blds: { group: THREE.Group; lazy: LazyChunks }; trees: THREE.Group;
  shade: (X: number, Z: number) => number;
  /** Its streets and houses: walking, driving and standing on it (block metres). */
  si: StreetIndex; bi: BuildingIndex;
  /** Its towns and villages (block tiles), for the name of where you are. */
  places: [string, number, number][];
  /** Its map picture (the minimap draws it: as sharp as the piece you are on). */
  pic: HTMLCanvasElement;
  /** Where its ground dissolves into the far land (world metres of the piece being played, and how far out). */
  ring: { value: THREE.Vector3 };
}

/** A block: this many tiles across and down (a piece is 948 x 640: six blocks by four). */
const BX = 158, BY = 160;
/** Phones: the most blocks kept at once (each is tens of megabytes; ten of them, flying, took the page past 1.3 GB). */
const CAP = 6;

/** The longest the game stood still while building a block (ms, for testing). */
export const nbStats = { worst: 0, steps: {} as Record<string, number>, slow: [] as [string, number, number][] };   // (slow: the single steps over 40 ms: which builder, which step, how long)
const note = (step: string, t: number) => { const dt = performance.now() - t; nbStats.steps[step] = Math.max(nbStats.steps[step] ?? 0, Math.round(dt)); nbStats.worst = Math.max(nbStats.worst, dt); };
/** Wait for the next frame (a timer alone came straight back, and the building took most of every frame on phones);
 *  the timeout keeps it going in a tab that is not drawing. */
const later = () => new Promise<void>(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 120); });
/** Run a stepped builder a few milliseconds at a time, letting the game draw its frames in between. */
async function run<R>(it: Generator<void, R>, budget: number, step: string): Promise<R> {
  let n = 0, waited = 0, held = 0;
  for (;;) {
    // (from the frame's one allowance for building, slice.ts; but never kept waiting more than four frames, or the land ahead of a plane would not come)
    // (nor before the street you stand in is dressed: half a minute at the most)
    if ((room.credit <= 0 && waited++ < 4) || (nearFirst() && ++held < 1200)) { await later(); continue; } waited = 0;
    const t = performance.now(), most = Math.min(budget, Math.max(2, room.ms));
    while (performance.now() - t < most) { const t1 = performance.now(), r = it.next(), dt = performance.now() - t1; if (dt > 40 && nbStats.slow.length < 20) nbStats.slow.push([step, n, Math.round(dt)]); n++; if (r.done) { note(step, t); return r.value; } }
    note(step, t); room.credit -= performance.now() - t; await later();
  }
}

/** The worker that fetches a piece and works out a block's ground (one for all of them, made on first use). */
type Prepared = { d: PanjimData; wet: Uint8Array; corner: Float32Array; error?: string };
let worker: Worker | null = null, jobN = 0;
const jobs = new Map<number, (m: Prepared) => void>();
// what the worker sends is only unpacked when its `data` is looked at: a few milliseconds of it at a time, frames in between
const post: MessageEvent[] = [], parts = new Map<number, Record<string, unknown[]>>();
function readPost() {
  const t0 = performance.now();
  while (post.length && performance.now() - t0 < 3) {
    const m = post.shift()!.data as Prepared & { id: number; k?: string; part?: unknown[] };
    if (m.part) { let p = parts.get(m.id); if (!p) parts.set(m.id, p = {}); const l = p[m.k!] ??= []; for (const x of m.part) l.push(x); continue; }
    const p = parts.get(m.id); parts.delete(m.id); if (p && m.d) Object.assign(m.d, p);
    const f = jobs.get(m.id); jobs.delete(m.id); f?.(m);
  }
  if (post.length) setTimeout(readPost, 4);
}
export function prepare(url: string, x0: number, y0: number, x1: number, y1: number, whole = false) {
  if (!worker) { worker = new Worker(new URL('./groundWorker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => { post.push(e); if (post.length === 1) setTimeout(readPost, 0); }; }
  const id = ++jobN; worker.postMessage({ id, url: new URL(url, location.href).href, x0, y0, x1, y1, whole });
  return new Promise<Prepared>(r => jobs.set(id, r));
}

export class Neighbours {
  /** Everything drawn of the rest of Goa (add it to the scene). */
  group = new THREE.Group();
  private live = new Map<string, Block>();
  private loading = '';
  private pieces: PieceInfo[] = [];
  /** A block has come in: its trees (to bump into, as on this piece), its key and the whole of it (to get ready to draw). */
  onBlock: (trees: THREE.Group, key: string, all: THREE.Group) => void = () => {};
  /** A block dropped (far behind): its trees, to forget. */
  onDrop: (trees: THREE.Group, key: string) => void = () => {};

  /** `here`: the piece being played (row, column on the Goa grid); `W`, `H`: its size in tiles. */
  /** `phone`: a phone (full quality, but its memory and frames are tighter: fewer blocks kept, smaller build steps). */
  constructor(private here: { r: number; c: number }, private W: number, private H: number, private light: boolean, private phone = light) {
    this.group.name = 'neighbours';
    fetch(`${import.meta.env.BASE_URL}data/goa/index.json`).then(r => (r.ok ? r.json() : [])).then(p => { this.pieces = p; }).catch(() => {});
  }

  /** The piece of Goa under (x, z) (this piece's metres), with the point in that piece's own metres; null off Goa. */
  pieceAt(x: number, z: number): { p: PieceInfo; x: number; z: number } | null {
    const PW = this.W * T, PH = this.H * T, c = this.here.c + Math.floor(x / PW), r = this.here.r - Math.floor(z / PH);
    const p = this.pieces.find(q => q.r === r && q.c === c); if (!p) return null;
    return { p, x: x - (c - this.here.c) * PW, z: z - (this.here.r - r) * PH };
  }
  private blockAt(x: number, z: number): { b: Block; x: number; z: number } | null {
    for (const b of this.live.values()) { const lx = x - b.ox, lz = z - b.oz; if (lx >= 0 && lz >= 0 && lx < b.w && lz < b.h) return { b, x: lx, z: lz }; }
    return null;
  }
  /** The ground's height past this piece (null: nothing built there yet). */
  groundAt(x: number, z: number): number | null { const a = this.blockAt(x, z); return a ? a.b.g.groundAt(a.x, a.z) : null; }
  /** Water there? (null: nothing built there yet) */
  wetAt(x: number, z: number): boolean | null { const a = this.blockAt(x, z); return a ? a.b.g.isWet(a.x, a.z) : null; }
  /** Open ground to walk on past this piece: a street, or dry land clear of the houses (false where nothing is built yet:
   *  you wait at the edge for a moment rather than walk into nothing). The same rules as systems/movement.ts. */
  freeAt(x: number, z: number, body: number, y?: number): boolean {
    const a = this.blockAt(x, z); if (!a) return false;
    if (y === undefined ? a.b.si.at(a.x, a.z) : a.b.si.level(a.x, a.z, y, Math.max(0.2, a.b.g.heightAt(a.x, a.z)))) return true;
    if (a.b.g.isWet(a.x, a.z)) return false;
    return !a.b.bi.solid(a.x, a.z, body);
  }
  /** The height to stand at past this piece: a bridge's deck, or the ground (null: nothing built there yet). */
  standAt(x: number, z: number, y?: number, rail = false): number | null {
    const a = this.blockAt(x, z); if (!a) return null;
    const s = y === undefined ? a.b.si.at(a.x, a.z) : a.b.si.level(a.x, a.z, y, Math.max(0.2, a.b.g.heightAt(a.x, a.z)), rail);
    return s && s.deck !== null ? (s.deckAt ? s.deckAt(a.x, a.z) : s.deck) : Math.max(0.2, a.b.g.heightAt(a.x, a.z));
  }
  /** A street there, past this piece? */
  streetAt(x: number, z: number): boolean { const a = this.blockAt(x, z); return !!a && !!a.b.si.at(a.x, a.z); }
  /** The nearest town or village past this piece, within `within` metres (empty if none is loaded). */
  placeNear(x: number, z: number, within = 4000): string {
    let best = '', bd = within;
    for (const b of this.live.values()) for (const [n, tx, ty] of b.places) { const dd = Math.hypot(b.ox + tx * T - x, b.oz + ty * T - z); if (dd < bd) { bd = dd; best = n; } }
    return best;
  }

  /** The blocks in sight, nearest first, with the child's spot in each and how far to build (set by update). */
  private near: { n: Block; x: number; z: number; d: number; r: number }[] = [];

  /** The squares waiting to be built in the blocks in sight: each block's ground and houses, the child's spot in the
   *  block, how far out to build, and the block's wall shadows for its ground (for main.ts's builder, every frame). */
  waiting(): { lz: LazyChunks; x: number; z: number; r: number; bias: number; shade: (X: number, Z: number) => number }[] {
    const out = [];
    for (const q of this.near) {
      out.push({ lz: q.n.terrain.userData.lazy as LazyChunks, x: q.x, z: q.z, r: q.r + 300, bias: 150, shade: q.n.shade });
      out.push({ lz: q.n.blds.lazy, x: q.x, z: q.z, r: q.r, bias: 0, shade: q.n.shade });
    }
    return out;
  }

  /** The land past this piece is all there (its blocks, and their ground) out to here round (px, pz), as far as `r`. */
  clearTo(px: number, pz: number, r: number): number {
    if (!this.pieces.length) return Math.min(r, Math.max(0, Math.min(px, pz, this.W * T - px, this.H * T - pz)));
    const PW = this.W * T, PH = this.H * T; let out = r;
    for (const p of this.pieces) {
      if (p.r === this.here.r && p.c === this.here.c) continue; const pox = (p.c - this.here.c) * PW, poz = (this.here.r - p.r) * PH;
      if (Math.max(pox - px, 0, px - pox - PW) > out || Math.max(poz - pz, 0, pz - poz - PH) > out) continue;
      for (let j = 0; j * BY < p.H; j++) for (let i = 0; i * BX < p.W; i++) {
        const ox = pox + i * BX * T, oz = poz + j * BY * T, w = Math.min(BX, p.W - i * BX) * T, h = Math.min(BY, p.H - j * BY) * T, dd = Math.hypot(Math.max(ox - px, 0, px - ox - w), Math.max(oz - pz, 0, pz - oz - h)); if (dd >= out) continue;
        const b = this.live.get(`${p.key}:${i}:${j}`); out = b ? Math.min(out, (b.terrain.userData.lazy as LazyChunks).clearTo(px - ox, pz - oz, out)) : dd;
      }
    }
    return out;
  }

  /** Each frame: the blocks' ground comes in outwards from you as its squares are made (`soft`), or all at once out to `far`. */
  rings(px: number, pz: number, far: number, dt: number, soft: boolean): number {
    let least = far; for (const b of this.live.values()) {
      const v = b.ring.value, x = px - b.ox, z = pz - b.oz; v.x = px; v.y = pz; if (!soft) { v.z = far; continue; }
      const c = (b.terrain.userData.lazy as LazyChunks).clearTo(x, z, far), to = c < far ? Math.max(1, c - 170) : far, from = Math.hypot(Math.max(-x, 0, x - b.w), Math.max(-z, 0, z - b.h));
      if (v.z < from) v.z = Math.min(to, from); v.z += Math.max(-dt * 900, Math.min(dt * 330, to - v.z)); if (from < v.z) least = Math.min(least, v.z);
    }
    return least;   // (how far out it is all in)
  }

  /** The ground of the piece being played (main.ts): where a block meets it, the two are made to meet. */
  home: Ground | null = null;
  /** The survey's two pieces do not always agree along their edge (18 m apart on the ridge behind the Tambdi Surla temple: a white
   *  gap you saw the sky through). The block's ground is brought to this piece's at the edge, easing off over 240 m. */
  private meet(d: PanjimData, corner: Float32Array, ox: number, oz: number) {
    const g = this.home; if (!g) return; const W = d.W, H = d.H, PW = this.W * T, PH = this.H * T, N = 12;
    const edge = (n: number, at: (k: number, i: number) => number, xz: (k: number) => [number, number]) => { for (let k = 0; k <= n; k++) {
      const [X, Z] = xz(k); if (X < 0 || Z < 0 || X > PW || Z > PH) continue; const dh = g.heightAt(Math.min(X, PW - 0.01), Math.min(Z, PH - 0.01)) - corner[at(k, 0)]; if (Math.abs(dh) < 0.05) continue;
      for (let i = 0; i < N; i++) { const s = 1 - i / N; corner[at(k, i)] += dh * s * s * (3 - 2 * s); } } };
    if (Math.abs(oz + H * T) < 1) edge(W, (k, i) => (H - i) * (W + 1) + k, k => [ox + k * T, 0]);
    if (Math.abs(oz - PH) < 1) edge(W, (k, i) => i * (W + 1) + k, k => [ox + k * T, PH]);
    if (Math.abs(ox + W * T) < 1) edge(H, (k, i) => k * (W + 1) + W - i, k => [0, oz + k * T]);
    if (Math.abs(ox - PW) < 1) edge(H, (k, i) => k * (W + 1) + i, k => [PW, oz + k * T]);
  }

  /** Each block's squares of houses in full near the camera, their light version further off (world/buildings.ts). */
  lodBuildings(cam: THREE.Vector3) { for (const n of this.live.values()) if (n.group.visible) lodBuildings(n.blds.group, cam.x - n.ox, cam.y, cam.z - n.oz); }

  /** Phones: each block's squares of trees in their fine make where `fine` (world metres, the game's frame) says so. */
  treeDetail(fine: (x: number, z: number) => boolean, farOff: (x: number, z: number) => boolean = () => false) {
    for (const n of this.live.values()) for (const m of n.trees.children) {
      const c = m.userData.cell as [number, number] | undefined, lod = m.userData.lod as THREE.BufferGeometry[] | undefined;
      if (c && lod && m.visible) { const f = fine(c[0] + n.ox, c[1] + n.oz); (m as THREE.Mesh).geometry = f ? lod[1] : farOff(c[0] + n.ox, c[1] + n.oz) ? lod[2] ?? lod[0] : lod[0]; m.castShadow = f; }
    }
  }

  /** The loaded blocks' map pictures, for the minimap (in the piece-being-played's tiles). */
  pictures() { return [...this.live.values()].map(b => ({ pic: b.pic, lx: b.ox / T, ly: b.oz / T, w: b.w / T, h: b.h / T })); }

  /** A few times a second: load the nearest block within `reach` of the child, drop far ones, build and hide squares. */
  update(px: number, pz: number, far: number, treeFar: number, reach: number, farTree = far, tc: [number, number] = [px, pz]) {   // tc: where the full trees' ring is centred
    const PW = this.W * T, PH = this.H * T, want: [string, PieceInfo, number, number, number][] = [];
    if (this.light) reach = Math.min(reach, far + 150);   // phones: only the blocks actually in sight
    for (const p of this.pieces) {
      if (p.r === this.here.r && p.c === this.here.c) continue;
      const pox = (p.c - this.here.c) * PW, poz = (this.here.r - p.r) * PH;
      if (Math.max(pox - px, 0, px - pox - PW) > reach + 900 || Math.max(poz - pz, 0, pz - poz - PH) > reach + 900) {
        for (const [k, b] of [...this.live]) if (k.startsWith(p.key + ':')) this.drop(b);
        continue;
      }
      for (let j = 0; j * BY < p.H; j++) for (let i = 0; i * BX < p.W; i++) {
        const ox = pox + i * BX * T, oz = poz + j * BY * T, w = Math.min(BX, p.W - i * BX) * T, h = Math.min(BY, p.H - j * BY) * T;
        const dd = Math.hypot(Math.max(ox - px, 0, px - ox - w), Math.max(oz - pz, 0, pz - oz - h)), key = `${p.key}:${i}:${j}`, b = this.live.get(key);
        if (!b && dd < reach) want.push([key, p, i, j, dd]);
        else if (b && dd > reach + (this.light ? 500 : 900)) this.drop(b);
      }
    }
    if (!this.loading && want.length) {
      want.sort((a, b) => a[4] - b[4]); const [key, p, i, j, dd] = want[0];
      // phones: no more than CAP blocks at a time (memory): a nearer one takes the farthest one's place
      let room = !this.phone || this.live.size < CAP;
      if (!room) {
        let far: Block | null = null, fd = -1;
        for (const n of this.live.values()) { const x = px - n.ox, z = pz - n.oz, d2 = Math.hypot(Math.max(-x, 0, x - n.w), Math.max(-z, 0, z - n.h)); if (d2 > fd) { fd = d2; far = n; } }
        if (far && dd < fd - 300) { this.drop(far); room = true; }
      }
      if (room) void this.load(key, p, i, j);
    }
    const near: typeof this.near = [];
    for (const n of this.live.values()) {
      const x = px - n.ox, z = pz - n.oz;
      const dd = Math.hypot(Math.max(-x, 0, x - n.w), Math.max(-z, 0, z - n.h));
      n.group.visible = dd < far + 300;   // out of sight: skipped whole when drawing
      if (!n.group.visible) continue;
      near.push({ n, x, z, d: dd, r: far + 300 });
      cullChunks(n.blds.group, x, z, far); for (const sq of n.roads.children) cullChunks(sq, x, z, far + 250); cullChunks(n.terrain, x, z, far + 100);
      { const tx = tc[0] - n.ox, tz = tc[1] - n.oz, ready = n.terrain.userData.ready as (x: number, z: number, half: number) => boolean; for (const m of n.trees.children) { const c = m.userData.cell as [number, number] | undefined; if (c) m.visible = Math.hypot(c[0] - tx, c[1] - tz) < treeFar && ready(c[0], c[1], 119); } }   // (not before the ground under them is made)
      for (const m of (n.trees.userData.far as THREE.Group).children) { const c = m.userData.cell as [number, number]; m.visible = farTree > 0 && Math.hypot(c[0] - x, c[1] - z) < farTree + 680; }   // far canopies (the near ones fold away on the graphics card)
    }
    this.near = near.sort((a, b) => a.d - b.d);
  }

  private async load(key: string, p: PieceInfo, i: number, j: number) {
    this.loading = key;
    try {
      const url = `${import.meta.env.BASE_URL}data/${p.key === 'r0c0' ? 'panjim' : 'goa/' + p.key}.json`;
      const m = await prepare(url, i * BX, j * BY, (i + 1) * BX, (j + 1) * BY); if (m.error) throw new Error(m.error); await loadPatch(m.d);
      const PW = this.W * T, PH = this.H * T, ox = (p.c - this.here.c) * PW + i * BX * T, oz = (this.here.r - p.r) * PH + j * BY * T;
      let t = performance.now();
      const d = m.d; if (this.home?.glen?.temple) this.meet(d, m.corner, ox, oz); const g = Ground.from(d, m.wet, m.corner); note('ground', t);
      const budget = this.phone ? 3 : 6, roads = await run(roadSteps(d, g), budget, 'roads');
      const si = new StreetIndex(roads.segs); const og = oldGoaSites(d);
      const plain = { ...d, b: d.b.filter(([f]) => { const ch = d.rows[Math.floor(f[1])]?.[Math.floor(f[0])]; return ch !== 'S' && ch !== 'B' && !hasOwnModel(d, f) && !underSite(og, f); }) };
      const blds = await run(buildingSteps(plain, g, roads.segs), budget, 'buildings');
      const bi = new BuildingIndex([...blds.list, ...siteSolids(d, g)]); 
      const solid = (X: number, Z: number) => { const s = si.at(X, Z); return (!!s && s.deck === null) || bi.solid(X, Z, 9); };
      const shade = (X: number, Z: number) => bi.solid(X, Z, 3) ? 0.35 : bi.solid(X, Z, 6) ? 0.6 : bi.solid(X, Z, 10) ? 0.84 : 1;
      t = performance.now(); const prev = groundShade.at, ring = { value: new THREE.Vector3(0, 0, 1) }; groundShade.at = shade; ringOf.at = ring;
      const terrain = buildTerrain(d, g, solid, (X, Z) => si.surface(X, Z, g), { key: p.key, ox: i * BX * T, oz: j * BY * T, w: p.W * T, h: p.H * T });
      groundShade.at = prev; ringOf.at = ringFade; note('terrain', t); await later();
      const water = await run(waterSteps(d, g, 0), budget, 'water');  water.position.y = -0.05;   // just under this piece's own sea where the two overlap
      const trees = await run(treeSteps(d, g, bi, si, blds.list, [p.c * PW + i * BX * T, -p.r * PH + j * BY * T]), budget, 'trees');   // (placed by where they are in Goa: the same trees as when you play that piece)
      const group = new THREE.Group(); group.name = 'block ' + key; group.position.set(ox, 0, oz);
      group.add(terrain, water, roads.group, blds.group, trees); if (d.streams?.length) group.add(buildStreams(d, g));
      const pic = document.createElement('canvas'); await run(paintSteps(pic, d, this.light ? 3 : 4), budget, 'picture'); await later();   // its map picture, once
      this.group.add(group); this.live.set(key, { key, group, ox, oz, w: d.W * T, h: d.H * T, g, terrain, roads: roads.group, blds, trees, shade, si, bi, places: d.places ?? [], pic, ring });
      this.onBlock(trees, key, group); 
    } catch (e) { console.warn('block', key, e); }
    this.loading = '';
  }

  private drop(n: Block) {
    this.group.remove(n.group);
    n.group.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    for (const m of [n.trees, n.terrain]) for (const l of (m.userData.lod ? [m] : m.children)) for (const gg of (l.userData.lod as THREE.BufferGeometry[] | undefined) ?? []) gg.dispose();   // (the trees' other makes, not in the scene)
    this.live.delete(n.key); this.onDrop(n.trees, n.key);
  }

  /** How many blocks are drawn (for testing). */
  get count() { return this.live.size; }
}
