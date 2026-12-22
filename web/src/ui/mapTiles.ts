// The big map close up: water, houses and roads as crisp shapes. Drawing every shape of a town again on each frame hung
// phones (Panjim has over ten thousand), so the shapes are drawn once into small square pictures, a few milliseconds' worth
// a frame, nearest the middle first, and the map only lays the finished squares down. Until a square is ready the map's
// own plainer picture (or a coarser square) shows there.
import { T, pts, type PanjimData } from '../world/data';

const PX = 256, BIN = 32, KEEP = 110, LEVELS = [4, 8, 16, 32, 64];   // a square's side in pixels; tiles a bin; squares kept; pixels a tile
interface Shape { p: [number, number][]; x0: number; y0: number; x1: number; y1: number; w: number }
type Bins = Map<number, Shape[]>;

export class MapTiles {
  private kinds: { water: Shape[]; bld: Bins; road: Bins } | null = null;
  private tiles = new Map<string, HTMLCanvasElement>();   // (oldest used first)
  /** Squares in view are still to be drawn. */
  pending = false;
  constructor(private d: PanjimData) {}

  private index() {
    if (this.kinds) return this.kinds;
    const shape = (f: Parameters<typeof pts>[0], w: number): Shape => {
      const p = pts(f) as [number, number][]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { p, x0: x0 - w, y0: y0 - w, x1: x1 + w, y1: y1 + w, w };
    };
    const put = (into: Bins, s: Shape) => { for (let a = Math.floor(s.x0 / BIN); a <= Math.floor(s.x1 / BIN); a++) for (let b = Math.floor(s.y0 / BIN); b <= Math.floor(s.y1 / BIN); b++) { const k = a * 4096 + b, l = into.get(k); if (l) l.push(s); else into.set(k, [s]); } };
    const bld: Bins = new Map(), road: Bins = new Map();
    for (const [f] of this.d.b) put(bld, shape(f, 0));
    for (const [f, w] of this.d.r) put(road, shape(f, Math.round(w * 1.5 / T * 4) / 4));
    return this.kinds = { water: this.d.water.map(f => shape(f, 0)), bld, road };
  }

  /** One square: level `s` pixels a tile, its corner at (cx, cy) squares; `u`: one screen pixel, in tiles. */
  private paint(s: number, cx: number, cy: number, u: number): HTMLCanvasElement {
    const cv = document.createElement('canvas'); cv.width = cv.height = PX; const c = cv.getContext('2d')!, n = PX / s, x0 = cx * n, y0 = cy * n, x1 = x0 + n, y1 = y0 + n, all = this.index();
    c.setTransform(s, 0, 0, s, -x0 * s, -y0 * s); c.lineCap = c.lineJoin = 'round';
    const hit = (q: Shape) => q.x0 <= x1 + 2 * u && q.x1 >= x0 - 2 * u && q.y0 <= y1 + 2 * u && q.y1 >= y0 - 2 * u;
    const near = (from: Bins) => { const got = new Set<Shape>(); for (let a = Math.floor((x0 - 1) / BIN); a <= Math.floor((x1 + 1) / BIN); a++) for (let b = Math.floor((y0 - 1) / BIN); b <= Math.floor((y1 + 1) / BIN); b++) for (const q of from.get(a * 4096 + b) ?? []) if (hit(q)) got.add(q); return [...got]; };
    const trace = (list: Shape[], close: boolean) => { c.beginPath(); for (const q of list) { q.p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); if (close) c.closePath(); } };
    c.fillStyle = '#2b6a8a'; for (const w of all.water) if (hit(w)) { trace([w], true); c.fill(); }
    trace(near(all.bld), true); c.fillStyle = '#c9b89a'; c.fill(); c.strokeStyle = 'rgba(90,70,50,.55)'; c.lineWidth = u; c.stroke();
    const byW = new Map<number, Shape[]>(); for (const r of near(all.road)) { const l = byW.get(r.w); if (l) l.push(r); else byW.set(r.w, [r]); }
    const roads = [...byW.entries()].sort((a, b) => b[0] - a[0]);
    c.strokeStyle = '#8a8478'; for (const [w, l] of roads) { trace(l, false); c.lineWidth = w + 2 * u; c.stroke(); }
    c.strokeStyle = '#ece4cf'; for (const [w, l] of roads) { trace(l, false); c.lineWidth = Math.max(w, 1.2 * u); c.stroke(); }
    return cv;
  }

  /** Lay the squares over the map (screen = o + tiles * k), and draw missing ones for up to `ms`. */
  draw(c: CanvasRenderingContext2D, ox: number, oy: number, k: number, dpr: number, W: number, H: number, ms = 5) {
    const t0 = performance.now(), want = k * dpr, li = Math.max(0, LEVELS.findIndex(q => q >= want * 0.8)), s = want * 0.8 > LEVELS[LEVELS.length - 1] ? LEVELS[LEVELS.length - 1] : LEVELS[li], n = PX / s;
    const a0 = Math.floor(Math.max(0, -ox / k) / n), a1 = Math.floor(Math.min(this.d.W - 1e-6, (W - ox) / k) / n), b0 = Math.floor(Math.max(0, -oy / k) / n), b1 = Math.floor(Math.min(this.d.H - 1e-6, (H - oy) / k) / n);
    const miss: [number, number, number][] = [], side = n * k;
    const use = (key: string) => { const t = this.tiles.get(key); if (t) { this.tiles.delete(key); this.tiles.set(key, t); } return t; };
    const lay = (t: HTMLCanvasElement, a: number, b: number) => c.drawImage(t, ox + a * side, oy + b * side, side + 0.4, side + 0.4);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const t = use(`${s},${a},${b}`); if (t) { lay(t, a, b); continue; }
      miss.push([Math.hypot((a + 0.5) * side + ox - W / 2, (b + 0.5) * side + oy - H / 2), a, b]);
      for (let q = s / 2, f = 2; q >= LEVELS[0]; q /= 2, f *= 2) {   // a coarser square meanwhile
        const A = Math.floor(a / f), B = Math.floor(b / f), up = use(`${q},${A},${B}`); if (!up) continue;
        const w = PX / f; c.drawImage(up, (a - A * f) * w, (b - B * f) * w, w, w, ox + a * side, oy + b * side, side + 0.4, side + 0.4); break;
      }
    }
    miss.sort((p, q) => p[0] - q[0]); let i = 0;
    for (; i < miss.length && (i === 0 || performance.now() - t0 < ms); i++) { const [, a, b] = miss[i], t = this.paint(s, a, b, dpr / s); this.tiles.set(`${s},${a},${b}`, t); lay(t, a, b); }
    this.pending = i < miss.length;
    for (const key of this.tiles.keys()) { if (this.tiles.size <= KEEP) break; this.tiles.delete(key); }
  }
}
