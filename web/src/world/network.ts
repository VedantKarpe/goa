// The street network as a graph: a node wherever streets share a point, an edge for each piece of street between.
// Vehicles drive it (keeping left, as in India); townspeople walk its pavements.
import { T, pts, bridgeProfiles, type PanjimData } from './data';
import type { Ground } from './data';
import { slicer } from './slice';

export interface Edge { a: number; b: number; line: [number, number][]; len: number; width: number; oneWay: boolean; cls: number; deck: number | null; deckAt?: (s: number) => number }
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
    for (const [f, w, flags, cls, , , drawn] of streets) {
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
          const e = this.edges.length; this.edges.push({ a, b, line, len, width: drawn ?? w * 1.5, oneWay, cls, deck: prof ? Math.max(prof(from), prof(from + len)) : null, deckAt });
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

  edge(e: number): Edge { return this.edges[e < 0 ? ~e : e]; }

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
