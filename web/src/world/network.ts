// The street network as a graph: a node wherever streets share a point, an edge for each piece of street between.
// Vehicles drive it (keeping left, as in India); townspeople walk its pavements.
import { T, pts, bridgeProfiles, type PanjimData } from './data';
import type { Ground } from './data';
import { slicer } from './slice';
import { ROAD } from '../entities/settle';
type Heights = { groundAt(x: number, z: number): number };

export interface Edge { a: number; b: number; line: [number, number][]; len: number; width: number; oneWay: boolean; cls: number; deck: number | null; deckAt?: (s: number) => number; pave: number; lanes: number }   // pave: a divided road's half, the side its only pavement is on (0: both); lanes: as painted, both ways together
export interface Node { x: number; z: number; out: number[] }   // out: edge ids leaving (both directions for two-way)

export class Network {
  nodes: Node[] = [];
  /** Every street out of each node either way (on foot, one-way streets go both ways); made when first needed. */
  private both: number[][] | null = null;
  edges: Edge[] = [];

  /** Made at once (`d`, `g` given), or empty, to be filled a few milliseconds a frame with `fill`. */
  constructor(d?: PanjimData, g?: Ground) { if (d && g) { const it = this.fill(d, g); while (!it.next().done); } }

  /** The streets made into nodes and edges, yielding whenever its few milliseconds are up (a piece made while you play). */
  *fill(d: PanjimData, g: Ground): Generator<void, void> {
    const due = slicer();
    // count how many streets use each point: a point used twice or more (or a street's end) is a node
    const key = (x: number, y: number) => `${Math.round(x * 50)},${Math.round(y * 50)}`;
    const uses = new Map<string, number>();
    const streets = d.r.filter(([f, w]) => f.length >= 4 && w >= 5);
    const profiles = bridgeProfiles(d, g);
    if (due()) yield;
    for (const [f] of streets) { for (const [x, y] of pts(f)) uses.set(key(x, y), (uses.get(key(x, y)) ?? 0) + 1); if (due()) yield; }
    const id = new Map<string, number>();
    const node = (x: number, y: number) => {
      const k = key(x, y); let i = id.get(k);
      if (i === undefined) { i = this.nodes.length; id.set(k, i); this.nodes.push({ x: x * T, z: y * T, out: [] }); }
      return i;
    };
    for (const [f, w, flags, cls, , lanes = 0, drawn, paveSide] of streets) {
      if (due()) yield;
      const p = pts(f); let start = 0;
      const bridge = (flags & 1) !== 0;
      const prof = bridge ? profiles.get(f) ?? null : null;
      let sAlong = 0;
      for (let i = 1; i < p.length; i++) {
        if (i < p.length - 1 && (uses.get(key(p[i][0], p[i][1])) ?? 0) < 2) continue;
        const line = p.slice(start, i + 1).map(([x, y]) => [x * T, y * T] as [number, number]);
        let len = 0; for (let k = 1; k < line.length; k++) len += Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]);
        if (len > 1) {
          const a = node(p[start][0], p[start][1]), b = node(p[i][0], p[i][1]), oneWay = (flags & 4) !== 0;
          const from = sAlong, deckAt = prof ? (s: number) => prof(from + s) : undefined;
          const e = this.edges.length; this.edges.push({ a, b, line, len, width: drawn ?? w * 1.5, oneWay, cls, deck: prof ? Math.max(prof(from), prof(from + len)) : null, deckAt, pave: paveSide ?? 0, lanes: lanes > 0 ? lanes : oneWay ? (cls <= 3 ? 2 : 1) : cls <= 1 ? 4 : 2 });   // (the count roads.ts paints)
          this.nodes[a].out.push(e);
          if (!oneWay) this.nodes[b].out.push(~e);   // ~e: the same edge driven backwards
        }
        sAlong += len; start = i;
      }
    }
  }

  /** Point and heading at distance s along edge `e` (negative id = driven backwards). */
  at(e: number, s: number): { x: number; z: number; dx: number; dz: number } {
    const E = this.edges[e < 0 ? ~e : e], L = E.line, back = e < 0;
    let rem = back ? E.len - s : s;
    for (let i = 1; i < L.length; i++) {
      const [ax, az] = L[i - 1], [bx, bz] = L[i], l = Math.hypot(bx - ax, bz - az);
      if (rem <= l || i === L.length - 1) {
        const t = Math.max(0, Math.min(1, rem / (l || 1))), dx = (bx - ax) / (l || 1), dz = (bz - az) / (l || 1);
        return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: back ? -dx : dx, dz: back ? -dz : dz };
      }
      rem -= l;
    }
    return { x: L[0][0], z: L[0][1], dx: 1, dz: 0 };
  }
  end(e: number): number { const E = this.edges[e < 0 ? ~e : e]; return e < 0 ? E.a : E.b; }
  /** The node nearest (x, z) that has a way out. */
  nearestNode(x: number, z: number): number {
    let best = 0, bd = 1e18;
    this.nodes.forEach((n, i) => { if (!n.out.length) return; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  }

  /** The shortest way along the streets from node a to node b, as a list of edges (Dijkstra with a heap). */
  route(a: number, b: number, walk = false): number[] {
    if (walk && !this.both) { this.both = this.nodes.map(() => [] as number[]); this.edges.forEach((E, e) => { this.both![E.a].push(e); this.both![E.b].push(~e); }); }
    const n = this.nodes.length, dist = new Float64Array(n).fill(Infinity), via = new Int32Array(n).fill(-1), viaE = new Int32Array(n);
    const heap: [number, number][] = [[0, a]]; dist[a] = 0;
    const push = (d: number, v: number) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [d, u] = pop(); if (d > dist[u]) continue; if (u === b) break;
      for (const e of walk ? this.both![u] : this.nodes[u].out) { const v = this.end(e), nd = d + this.edge(e).len; if (nd < dist[v]) { dist[v] = nd; via[v] = u; viaE[v] = e; push(nd, v); } }
    }
    const out: number[] = []; for (let v = b; v !== a && via[v] >= 0; v = via[v]) out.push(viaE[v]);
    return out.reverse();
  }

  /** The deck height at distance s along edge e (in its direction of travel), or null off bridges. */
  deckY(e: number, s: number): number | null { const E = this.edge(e); if (!E.deckAt) return E.deck; return E.deckAt(e < 0 ? E.len - s : s); }

  /** A bridge's surface as roads.ts draws it: a strip from edge to edge, a pair of points every 6 m at most (how far along,
   *  the height at either edge). */
  private strips = new Map<number, [number[], number[], number[]]>();
  private strip(i: number, g: Heights): [number[], number[], number[]] {
    let st = this.strips.get(i); if (st) return st;
    const E = this.edges[i], P: [number, number][] = [E.line[0]], S = [0], A: number[] = [], B: number[] = [], h = E.width / 2;
    for (let k = 1; k < E.line.length; k++) { const [ax, az] = E.line[k - 1], [bx, bz] = E.line[k], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 6)); for (let q = 1; q <= n; q++) { P.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]); S.push(S[S.length - 1] + l / n); } }
    P.forEach(([x, z], k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * h, nz = (b[0] - a[0]) / l * h, dk = this.deckY(i, S[k]) ?? -1e9; A.push(Math.max(dk, g.groundAt(x - nx, z - nz) + ROAD)); B.push(Math.max(dk, g.groundAt(x + nx, z + nz) + ROAD)); });
    this.strips.set(i, st = [S, A, B]); return st;
  }
  /** The road's height for a wheel at (x, z), `s` along edge e: a street lies on the ground, a bridge has its deck. */
  topY(e: number, s: number, x: number, z: number, g: Heights): number {
    const i = e < 0 ? ~e : e, y = this.ownY(i, e < 0 ? this.edges[i].len - s : s, x, z, g); let top = y;
    // (where two ramps run into each other, the one lying a little higher is the road one sees)
    for (const [k, n, from] of this.deckGrid().get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)) ?? []) { if (k === i) continue; const E = this.edges[k], [ax, az] = E.line[n - 1], [bx, bz] = E.line[n], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1e-9, t = ((x - ax) * vx + (z - az) * vz) / l2; if (t < 0 || t > 1 || Math.abs((x - ax) * vz - (z - az) * vx) / Math.sqrt(l2) > E.width / 2) continue; const h = this.ownY(k, from + t * Math.sqrt(l2), x, z, g); if (h > top && h < y + 1.8) top = h; }
    return top;
  }
  /** The bridges' pieces by the 16 m square they touch: edge, piece, how far along it starts. */
  private decks: Map<number, [number, number, number][]> | null = null;
  private deckGrid() { if (this.decks) return this.decks; const M = this.decks = new Map<number, [number, number, number][]>(); this.edges.forEach((E, k) => { if (E.deck === null) return; let run = 0; const w = E.width / 2; for (let n = 1; n < E.line.length; n++) { const [ax, az] = E.line[n - 1], [bx, bz] = E.line[n]; for (let a = Math.floor((Math.min(ax, bx) - w) / 16); a <= (Math.max(ax, bx) + w) / 16; a++) for (let b = Math.floor((Math.min(az, bz) - w) / 16); b <= (Math.max(az, bz) + w) / 16; b++) { const q = a * 65536 + b, l = M.get(q); if (l) l.push([k, n, run]); else M.set(q, [[k, n, run]]); } run += Math.hypot(bx - ax, bz - az); } }); return M; }
  /** The same for edge i alone, `s` along it from its start. */
  private ownY(i: number, s: number, x: number, z: number, g: Heights): number {
    const E = this.edges[i]; if (E.deck === null) return g.groundAt(x, z) + ROAD;
    const c = Math.max(0, Math.min(E.len, s)), p = this.at(i, c), [S, A, B] = this.strip(i, g);
    const t = Math.max(0, Math.min(1, ((z - p.z) * p.dx - (x - p.x) * p.dz) / E.width + 0.5)); let k = 1; while (k < S.length - 1 && S[k] < c) k++;
    const u = Math.max(0, Math.min(1, (c - S[k - 1]) / (S[k] - S[k - 1] || 1))), a = A[k - 1] + (A[k] - A[k - 1]) * u, b = B[k - 1] + (B[k] - B[k - 1]) * u;
    return a + (b - a) * t;
  }
  /** Is (x, z) on a street (not a bridge)? */
  onStreet(x: number, z: number): boolean { return this.onOther(x, z, -1); }

  edge(e: number): Edge { return this.edges[e < 0 ? ~e : e]; }

  // ---- on foot: the pavement each side of a street (Dec 2026) ------------------------------------------------------
  // Walkers keep to the pavement the roads draw, 0.75 m in from the kerb (it is 1.5 m wide, 2.5 m by a wide road; a village
  // road's verge the same: no pavement there, so they keep to its edge). Near a junction their line would run
  // out over the crossing street, so each street's walk stops short where the pavement meets the next; from there they
  // round the corner, or cross once, straight over at the junction, to the next street's pavement.
  /** How far from a street's middle its walkers go. */
  footOff(e: number): number { return this.edge(e).width / 2 + 0.75; }   // (the street lamps stand 1.5 m out: passed, not walked through)
  /** Is (x, z) in a building? (set by the piece: then walkers keep off the walls of houses built right up to the street) */
  solid: ((x: number, z: number) => boolean) | null = null;
  /** The side of `e` (as walked) someone must keep to, or 0 if either. */
  footSide(e: number): number { const p = Math.sign(this.edge(e).pave); return e < 0 ? -p : p; }
  /** A walker's place `s` along `e` on its `side` (1 / -1: as the street's own left / right), and the way they face. */
  footAt(e: number, s: number, side: number): { x: number; z: number; dx: number; dz: number } {
    const w = this.solid ? this.span(e, side)[3] : null, k = w ? w[Math.max(0, Math.min(w.length - 1, Math.round(s / 2)))] : 0.75;
    const p = this.at(e, s), o = (this.edge(e).width / 2 + k) * side; return { x: p.x + p.dz * o, z: p.z - p.dx * o, dx: p.dx, dz: p.dz };
  }
  private foot0(e: number, s: number, side: number) { const p = this.at(e, s), o = this.footOff(e) * side; return { x: p.x + p.dz * o, z: p.z - p.dx * o }; }
  private spans = new Map<number, [number, number, number, Float32Array | null]>();
  private grid: Map<number, number[]> | null = null;
  private onOther(x: number, z: number, own: number): boolean {
    const G = 25;
    if (!this.grid) { this.grid = new Map(); this.edges.forEach((Q, i) => { for (const [x, z] of resampled(Q.line, 10)) { const k = Math.floor(x / G) * 65536 + Math.floor(z / G); let l = this.grid!.get(k); if (!l) this.grid!.set(k, l = []); if (l[l.length - 1] !== i) l.push(i); } }); }
    const cx = Math.floor(x / G), cz = Math.floor(z / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.grid.get((cx + a) * 65536 + cz + b) ?? []) {
      if (i === own) continue; const Q = this.edges[i]; if (Q.deck !== null) continue;
      if (distTo(x, z, Q.line) < Q.width / 2 + 0.3) return true;
    }
    return false;
  }
  private span(e: number, side: number): [number, number, number, Float32Array | null] {
    const key = e * 2 + (side > 0 ? 1 : 0); let sp = this.spans.get(key); if (sp) return sp;
    const E = this.edge(e), own = e < 0 ? ~e : e;
    const lim = Math.min(E.len / 2, 30); let s0 = 0, s1 = E.len;
    for (let s = 0; s <= lim; s += 0.5) { const p = this.foot0(e, s, side); s0 = s; if (!this.onOther(p.x, p.z, own)) break; }
    for (let s = 0; s <= lim; s += 0.5) { const p = this.foot0(e, E.len - s, side); s1 = E.len - s; if (!this.onOther(p.x, p.z, own)) break; }
    s1 = Math.max(s0, s1); let n = 0, bad = 0;   // and how much of what is left lies over another road (one running alongside)
    for (let s = s0; s <= s1; s += 2) { const p = this.foot0(e, s, side); n++; if (this.onOther(p.x, p.z, own)) bad++; }
    // where a house stands right up to the street, nearer the kerb (every 2 m: how far in from it, 0.75 m or less, never under 0.25)
    let keep: Float32Array | null = null;
    if (this.solid) {
      keep = new Float32Array(Math.floor(E.len / 2) + 1).fill(0.75);
      for (let i = 0; i < keep.length; i++) {
        const p = this.at(e, i * 2);
        for (let k = 0.75; k >= 0.25; k -= 0.1) { const o = (E.width / 2 + k + 0.35) * side; keep[i] = k; if (!this.solid(p.x + p.dz * o, p.z - p.dx * o)) break; }
      }
      for (let i = 1; i < keep.length; i++) keep[i] = Math.min(keep[i], keep[i - 1] + 0.1);   // eased, not a step
      for (let i = keep.length - 2; i >= 0; i--) keep[i] = Math.min(keep[i], keep[i + 1] + 0.1);
    }
    sp = [s0, s1, n ? bad / n : 0, keep]; this.spans.set(key, sp); return sp;
  }
  /** The stretch of `e` (as walked) whose pavement on `side` is clear of every other street's carriageway. */
  footSpan(e: number, side: number): [number, number] { const s = this.span(e, side); return [s[0], s[1]]; }
  /** `side`, or the other side of `e` if this one's pavement lies mostly over another road beside it and that one's not. */
  footClear(e: number, side: number): number {
    if (this.footSide(e)) return this.footSide(e);
    const a = this.span(e, side)[2]; if (a < 0.25) return side;
    return this.span(e, -side)[2] < a ? -side : side;
  }
  /** Rounding a corner (the same side kept, `e` into `n`): the corner of the pavements, where the two walking lines meet; null
   *  when they cross the street instead (straight over at the junction). */
  corner(e: number, n: number, side: number, side2: number): { x: number; z: number } | null {
    if (side !== side2 || n === ~e) return null;
    const a = this.footAt(e, this.edge(e).len, side), b = this.footAt(n, 0, side), cr = a.dx * b.dz - a.dz * b.dx;
    if (Math.abs(cr) < 0.35) return null;
    const t = ((b.x - a.x) * b.dz - (b.z - a.z) * b.dx) / cr, x = a.x + a.dx * t, z = a.z + a.dz * t;   // the two lines' meeting
    return Math.abs(t) < 15 ? { x, z } : null;
  }
  /** The side to walk `n` on, coming off `e` on `side`: the same corner if it can be kept, else across one street only. */
  turnSide(e: number, n: number, side: number): number {
    return this.footClear(n, this.turnSide0(e, n, side));
  }
  private turnSide0(e: number, n: number, side: number): number {
    const f = this.footSide(n); if (f) return f;
    if (n === ~e) return -side;   // back the way they came: over the road
    const a = this.at(e, this.edge(e).len), b = this.at(n, 0), turn = a.dx * b.dz - a.dz * b.dx;   // > 0: a turn to the walker's side -1 ... (see footAt)
    // footAt puts side 1 at (dz, -dx): to the right of the way walked when z runs down the screen; a turn towards one's
    // own side keeps the corner; a sharp turn away from it would cross both streets, so they change sides (one crossing)
    if (Math.abs(turn) < 0.35) return side;   // straight on: over the side street's mouth
    return (turn > 0) === (side < 0) ? side : -side;
  }

  /** The next edge out of the end of `e`, not straight back if there is any other way. */
  next(e: number, rnd: () => number): number {
    const n = this.nodes[this.end(e)], back = ~e, opts = n.out.filter(o => o !== back);
    if (!opts.length) return n.out.includes(back) ? back : n.out[0] ?? back;
    return opts[Math.floor(rnd() * opts.length)];
  }

  /** The edge nearest (X, Z), and how far along it. */
  nearest(X: number, Z: number): { e: number; s: number; d: number } {
    let best = { e: 0, s: 0, d: 1e18 };
    this.edges.forEach((E, i) => {
      let acc = 0;
      for (let k = 1; k < E.line.length; k++) {
        const [ax, az] = E.line[k - 1], [bx, bz] = E.line[k], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
        const t = Math.max(0, Math.min(1, ((X - ax) * ex + (Z - az) * ez) / l2)), dd = Math.hypot(X - ax - ex * t, Z - az - ez * t);
        if (dd < best.d) best = { e: i, s: acc + Math.sqrt(l2) * t, d: dd };
        acc += Math.sqrt(l2);
      }
    });
    return best;
  }
}

function resampled(line: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [line[0]];
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  return out;
}
function distTo(x: number, z: number, line: [number, number][]): number {
  let b = 1e9;
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); b = Math.min(b, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
  return b;
}

/** Is the road clear to cross from (ax, az) to (bx, bz)? No vehicle within `r` metres of the crossing (a car at town speed
 *  covers a crossing's few seconds in some 30 m). After a long wait (`waited`, seconds) a smaller gap will do, as anyone
 *  waiting to cross a busy Goan road knows; never under 9 m. */
export function roadClear(cars: readonly { x: number; z: number }[] | undefined, ax: number, az: number, bx: number, bz: number, waited: number): boolean {
  if (!cars || !cars.length) return true;
  const r = Math.max(9, 30 - waited * 1.2), ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
  for (const c of cars) { const t = Math.max(0, Math.min(1, ((c.x - ax) * ex + (c.z - az) * ez) / l2)); if (Math.hypot(c.x - ax - ex * t, c.z - az - ez * t) < r) return false; }
  return true;
}
