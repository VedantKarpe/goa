// Building the world in pieces, as it is needed: each map square's houses, ground or parked cars are made only when the
// child comes near it, nearest first, a few milliseconds' worth each frame. The game starts as soon as the squares
// around the child are ready, instead of building all of Goa up front.
/** How to make a square: all at once, or in small steps (a generator that pauses at each `yield`, so one big square of
 *  houses is spread over several frames instead of holding one up). */
export type Make = () => void | Generator<void, void>;
const isGen = (r: unknown): r is Generator<void, void> => !!r && typeof (r as Generator).next === 'function';

export class LazyChunks {
  private jobs = new Map<number, { cx: number; cz: number; make: Make }>();
  /** A square half built (a stepped one), finished before any other is started. */
  private cur: Generator<void, void> | null = null; private curAt: [number, number] = [0, 0];
  /** The last look for the nearest waiting square, kept while the child is within a few metres of where it was taken and
   *  no square has come or gone since (the game asks many times a frame; looking through every waiting square each time,
   *  thousands of them, was most of the game's garbage in Corlim, 18 Dec 2026). */
  private ver = 0;
  private q = { x: NaN, z: NaN, r: NaN, ver: -1, k: -1, d: Infinity };
  private find(x: number, z: number, r: number) {
    const q = this.q;
    if (q.ver === this.ver && q.r === r && Math.abs(q.x - x) < 8 && Math.abs(q.z - z) < 8) return q;
    let best = -1, bd = r * r;
    for (const [k, j] of this.jobs) { const dx = j.cx - x, dz = j.cz - z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = k; } }
    q.x = x; q.z = z; q.r = r; q.ver = this.ver; q.k = best; q.d = best < 0 ? Infinity : Math.sqrt(bd);
    return q;
  }

  /** A square waiting to be built: its middle (world metres) and how to make it. */
  add(key: number, cx: number, cz: number, make: Make) { if (!this.jobs.has(key)) { this.jobs.set(key, { cx, cz, make }); this.ver++; } }

  get pending() { return this.jobs.size + (this.cur ? 1 : 0); }

  /** Carry on with the half-built square for up to `budget` ms (at least one step). Returns whether there was one. */
  private carry(budget: number): boolean {
    if (!this.cur) return false;
    const t0 = performance.now();
    for (;;) { if (this.cur.next().done) { this.cur = null; break; } if (performance.now() - t0 >= budget) break; }
    return true;
  }
  private start(k: number) { const j = this.jobs.get(k)!; this.jobs.delete(k); this.ver++; this.curAt = [j.cx, j.cz]; const r = j.make(); if (isGen(r)) this.cur = r; }

  /** How far the nearest waiting square within r metres of (x, z) is (0: one is half built; Infinity: none). */
  nearest(x: number, z: number, r: number): number {
    if (this.cur) return 0;
    return this.find(x, z, r).d;
  }

  /** All is built out to here round (x, z), as far as `r` (to the nearest unbuilt square's middle). */
  clearTo(x: number, z: number, r: number): number { return Math.min(r, this.find(x, z, r).d, this.cur ? Math.hypot(this.curAt[0] - x, this.curAt[1] - z) : Infinity); }

  /** A little work on the nearest waiting square within r metres of (x, z): the half-built one first, else the next
   *  one is started (a quick look, no sorting: for every frame). Works for about `budget` ms. Returns whether it did any. */
  ensureOne(x: number, z: number, r: number, budget = 2): boolean {
    if (this.carry(budget)) return true;
    const best = this.find(x, z, r).k;
    if (best < 0) return false;
    this.start(best); this.carry(budget); return true;
  }

  /** Build the waiting squares within r metres of (x, z), nearest first, for at most `budget` ms. Returns how many are
   *  still waiting within r. */
  ensure(x: number, z: number, r: number, budget = Infinity): number {
    const t0 = performance.now();
    while (this.cur) { this.carry(Infinity); }
    const near = [...this.jobs.entries()].map(([k, j]) => [k, Math.hypot(j.cx - x, j.cz - z)] as [number, number]).filter(([, dd]) => dd < r).sort((a, b) => a[1] - b[1]);
    let left = near.length;
    for (const [k] of near) {
      if (performance.now() - t0 > budget) break;
      this.start(k); while (this.cur) this.carry(Infinity); left--;
    }
    return left;
  }
}
