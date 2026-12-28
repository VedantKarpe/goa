// Finding the way: every road of Goa as one net (data/ride/roads.bin, made by tools/taluka/routes.py), the quickest way over it
// from where you are to where you want to be, and what to do at each corner. Metres of the home map: x east, z south.
import { unzip } from '../june/unzip';

export interface Turn { /** metres from the start */ at: number; way: 'left' | 'right' | 'slight left' | 'slight right' | 'round'; /** onto which road */ name: string }
export interface Way { /** x, z, x, z ... */ p: number[]; /** metres from the start at each corner */ s: number[]; turns: Turn[]; long: number; secs: number }
/** Metres a second one makes on each class of road (1 trunk ... 8 minor, 9 lanes, 10 and over tracks). */
const PACE = [11, 14, 13, 12, 11, 10.5, 10, 9, 7.5, 6, 3.6, 3.2, 3, 3, 3, 3], G = 200;

export class Net {
  private constructor(readonly names: string[], readonly X: Float64Array, readonly Z: Float64Array, readonly a: Uint32Array, readonly b: Uint32Array, readonly name: Uint16Array, readonly wide: Uint8Array, readonly kind: Uint8Array, private from: Uint32Array, private D: Int16Array) {
    const n = X.length, m = a.length; this.long = new Float32Array(m); this.head = new Uint32Array(n + 1); this.out = new Uint32Array(m * 2);
    for (let e = 0; e < m; e++) { this.head[a[e] + 1]++; this.head[b[e] + 1]++; } for (let i = 0; i < n; i++) this.head[i + 1] += this.head[i]; const at = this.head.slice(); for (let e = 0; e < m; e++) { this.out[at[a[e]]++] = e; this.out[at[b[e]]++] = e; }
    for (let e = 0; e < m; e++) { const p = this.line(e); let L = 0; for (let i = 2; i < p.length; i += 2) { L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); for (let t = 0, q = Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 90); t <= q; t++) { const k = Net.key(p[i - 2] + (p[i] - p[i - 2]) * t / q, p[i - 1] + (p[i + 1] - p[i - 1]) * t / q), l = this.cell.get(k); if (!l) this.cell.set(k, [e]); else if (l[l.length - 1] !== e) l.push(e); } } this.long[e] = L; }
  }
  readonly long: Float32Array; private head: Uint32Array; private out: Uint32Array; private cell = new Map<number, number[]>();
  private static key(x: number, z: number) { return (Math.floor(x / G) + 2000) * 5000 + Math.floor(z / G) + 2000; }
  static async load(url: string): Promise<Net> {
    const buf = await unzip(url), v = new DataView(buf), n = v.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { names: string[]; nodes: number; edges: number; points: number }; let o = 4 + n;
    const X = new Float64Array(h.nodes), Z = new Float64Array(h.nodes); for (let i = 0; i < h.nodes; i++, o += 8) { X[i] = v.getInt32(o, true) / 10; Z[i] = v.getInt32(o + 4, true) / 10; }
    const a = new Uint32Array(h.edges), b = new Uint32Array(h.edges), name = new Uint16Array(h.edges), w = new Uint8Array(h.edges), k = new Uint8Array(h.edges), from = new Uint32Array(h.edges + 1);
    for (let e = 0; e < h.edges; e++, o += 14) { a[e] = v.getUint32(o, true); b[e] = v.getUint32(o + 4, true); name[e] = v.getUint16(o + 8, true); w[e] = v.getUint8(o + 10); k[e] = v.getUint8(o + 11); from[e + 1] = from[e] + v.getUint16(o + 12, true); }
    const D = new Int16Array(h.points * 2); for (let i = 0; i < D.length; i++, o += 2) D[i] = v.getInt16(o, true); return new Net(h.names, X, Z, a, b, name, w, k, from, D);
  }
  called(e: number) { const n = this.name[e]; return n ? this.names[n - 1] : ''; }
  /** An edge's corners, from its a to its b. */
  line(e: number): number[] { const p = [this.X[this.a[e]], this.Z[this.a[e]]]; let x = Math.round(p[0] * 10), z = Math.round(p[1] * 10); for (let i = this.from[e]; i < this.from[e + 1]; i++) { x += this.D[i * 2]; z += this.D[i * 2 + 1]; p.push(x / 10, z / 10); } p.push(this.X[this.b[e]], this.Z[this.b[e]]); return p; }
  /** The edges in a square of the map (some a little outside it). */
  within(x0: number, z0: number, x1: number, z1: number): Set<number> { const s = new Set<number>(); for (let x = Math.floor(x0 / G); x <= x1 / G; x++) for (let z = Math.floor(z0 / G); z <= z1 / G; z++) for (const e of this.cell.get((x + 2000) * 5000 + z + 2000) ?? []) s.add(e); return s; }
  /** The road nearest (x, z): the edge, the spot on it, how far along it. With a heading, one that runs your way is taken before one that crosses. */
  nearest(x: number, z: number, h?: number, big = false): { e: number; x: number; z: number; s: number; d: number } | null {
    for (const R of [1, 3, 8, 20]) { let best: { e: number; x: number; z: number; s: number; d: number } | null = null, bd = 1e9; for (const e of this.within(x - R * G, z - R * G, x + R * G, z + R * G)) { if (big && (this.kind[e] & 15) > 9) continue; const p = this.line(e); let s = 0; for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2], az = p[i - 1], vx = p[i] - ax, vz = p[i + 1] - az, L = Math.hypot(vx, vz) || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (L * L))), X = ax + vx * t, Z = az + vz * t, D = Math.hypot(X - x, Z - z), odd = h === undefined ? 0 : 9 * (1 - Math.abs(Math.cos(h) * vx + Math.sin(h) * vz) / L); if (D + odd < bd) { bd = D + odd; best = { e, x: X, z: Z, s: s + L * t, d: D }; } s += L; } } if (best && best.d < R * G) return best; } return null;
  }
  /** The quickest way, or null where there is none. */
  find(x: number, z: number, h: number, tx: number, tz: number): Way | null {
    const A = this.nearest(x, z, h), B = this.nearest(tx, tz, undefined, true) ?? this.nearest(tx, tz); if (!A || !B) return null;
    const n = this.X.length, cost = new Float64Array(n).fill(Infinity), by = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap: [number, number][] = [], guess = (i: number) => Math.hypot(this.X[i] - B.x, this.Z[i] - B.z) / 14, pace = (e: number) => PACE[this.kind[e] & 15], one = (e: number) => !!(this.kind[e] & 16);
    const push = (f: number, i: number) => { let k = heap.length; heap.push([f, i]); while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= f) break; heap[k] = heap[q]; k = q; } heap[k] = [f, i]; }, pop = () => { const top = heap[0], l = heap.pop()!; if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[k] = heap[c]; k = c; } heap[k] = l; } return top; };
    const set = (i: number, c: number, e: number) => { if (c < cost[i]) { cost[i] = c; by[i] = e; push(c + guess(i), i); } }; const bx = this.dir(A.e, A.s), ahead = Math.cos(h) * bx[0] + Math.sin(h) * bx[1] >= 0;   // (turning round where you stand costs a little; against a one-way more)
    set(this.b[A.e], (this.long[A.e] - A.s) / pace(A.e) + (ahead ? 0 : 12), -2); set(this.a[A.e], A.s / pace(A.e) * (one(A.e) ? 6 : 1) + (ahead ? 12 : 0) + (one(A.e) ? 25 : 0), -3);
    let last = Infinity, end = -1; if (A.e === B.e && (B.s >= A.s || !one(A.e))) { last = Math.abs(B.s - A.s) / pace(A.e) + ((B.s >= A.s) === ahead ? 0 : 12); end = -9; }
    while (heap.length) { const [f, i] = pop(); if (f >= last) break; if (done[i]) continue; done[i] = 1;
      if (i === this.a[B.e]) { const c = cost[i] + B.s / pace(B.e); if (c < last) { last = c; end = i; } } if (i === this.b[B.e]) { const c = cost[i] + (this.long[B.e] - B.s) / pace(B.e) * (one(B.e) ? 6 : 1); if (c < last) { last = c; end = i; } }
      for (let k = this.head[i]; k < this.head[i + 1]; k++) { const e = this.out[k], fwd = this.a[e] === i, j = fwd ? this.b[e] : this.a[e]; if (done[j] || (one(e) && !fwd)) continue; set(j, cost[i] + this.long[e] / pace(e) + 1.5, e); } }
    if (end === -1) return null;
    // the pieces put together, from the end back to the start
    const cut = (e: number, s0: number, s1: number) => { const p = this.line(e), o: number[] = [], back = s1 < s0, lo = Math.min(s0, s1), hi = Math.max(s0, s1); let s = 0; const at = (i: number, t: number) => o.push(p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t); for (let i = 2; i < p.length; i += 2) { const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) || 1e-6; if (s + L >= lo && s <= hi) { if (!o.length) at(i, Math.max(0, (lo - s) / L)); at(i, Math.min(1, (hi - s) / L)); } s += L; } if (back) { const r: number[] = []; for (let i = o.length - 2; i >= 0; i -= 2) r.push(o[i], o[i + 1]); return r; } return o; };
    const parts: { p: number[]; e: number; node: number }[] = []; if (end === -9) parts.push({ p: cut(A.e, A.s, B.s), e: A.e, node: -1 });
    else { parts.push({ p: cut(B.e, end === this.a[B.e] ? 0 : this.long[B.e], B.s), e: B.e, node: end }); let i = end; while (by[i] >= 0) { const e = by[i], fwd = this.b[e] === i, j = fwd ? this.a[e] : this.b[e]; parts.push({ p: cut(e, fwd ? 0 : this.long[e], fwd ? this.long[e] : 0), e, node: j }); i = j; } parts.push({ p: cut(A.e, A.s, by[i] === -2 ? this.long[A.e] : 0), e: A.e, node: -1 }); parts.reverse(); }
    const p: number[] = [], s: number[] = [], marks: { k: number; node: number; e: number; was: number }[] = []; parts.forEach((q, m) => { if (m && p.length) marks.push({ k: p.length / 2 - 1, node: q.node, e: q.e, was: parts[m - 1].e }); for (let i = 0; i < q.p.length; i += 2) { const l = p.length; if (l && Math.hypot(q.p[i] - p[l - 2], q.p[i + 1] - p[l - 1]) < 0.05) continue; s.push(l ? s[s.length - 1] + Math.hypot(q.p[i] - p[l - 2], q.p[i + 1] - p[l - 1]) : 0); p.push(q.p[i], q.p[i + 1]); } });
    if (p.length < 4) { p.push(B.x, B.z); s.push((s[s.length - 1] ?? 0) + 0.1); } const long = s[s.length - 1], way: Way = { p, s, turns: [], long, secs: last };
    for (const m of marks) { if (m.node < 0 || this.head[m.node + 1] - this.head[m.node] < 3) continue; const d = s[m.k], a = Net.along(way, Math.max(0, d - 14)), c = Net.along(way, d), b = Net.along(way, Math.min(long, d + 14)), h0 = Math.atan2(c[1] - a[1], c[0] - a[0]), h1 = Math.atan2(b[1] - c[1], b[0] - c[0]), t = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)), on = this.called(m.e), same = !!on && on === this.called(m.was); if (Math.abs(t) < (same ? 0.75 : 0.42)) continue; const l = way.turns[way.turns.length - 1]; if (l && d - l.at < 9) continue; way.turns.push({ at: d, way: Math.abs(t) > 2.6 ? 'round' : t < 0 ? (t > -0.8 ? 'slight left' : 'left') : t < 0.8 ? 'slight right' : 'right', name: on }); }
    return way;
  }
  private dir(e: number, s: number): [number, number] { const p = this.line(e); let d = 0; for (let i = 2; i < p.length; i += 2) { const x = p[i] - p[i - 2], z = p[i + 1] - p[i - 1], L = Math.hypot(x, z) || 1e-6; if (d + L >= s || i === p.length - 2) return [x / L, z / L]; d += L; } return [1, 0]; }
  /** The spot so many metres along a way. */
  static along(w: Way, d: number): [number, number] { let lo = 0, hi = w.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (w.s[m] <= d) lo = m; else hi = m; } const t = Math.max(0, Math.min(1, (d - w.s[lo]) / (w.s[hi] - w.s[lo] || 1))); return [w.p[lo * 2] + (w.p[hi * 2] - w.p[lo * 2]) * t, w.p[lo * 2 + 1] + (w.p[hi * 2 + 1] - w.p[lo * 2 + 1]) * t]; }
}
/** How far along a way you are, and how far off it: looked for near where you were. */
export function progress(w: Way, x: number, z: number, was: number): { s: number; off: number } {
  let bs = was, bd = 1e9; for (let i = 1; i < w.s.length; i++) { if (w.s[i] < was - 60) continue; if (w.s[i - 1] > was + 260) break; const k = i * 2, ax = w.p[k - 2], az = w.p[k - 1], vx = w.p[k] - ax, vz = w.p[k + 1] - az, q = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / q)), d = Math.hypot(ax + vx * t - x, az + vz * t - z); if (d < bd - 0.01) { bd = d; bs = w.s[i - 1] + (w.s[i] - w.s[i - 1]) * t; } } return { s: bs, off: bd };
}
