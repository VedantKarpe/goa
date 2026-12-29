// The white line along a road's edge, as one unbroken ribbon. The baked outline steps sideways wherever a road's width changes and
// is cut at every square: here its pieces are joined again (with those of the squares around), and each step is drawn out into
// an easy curve that keeps to the tarmac.
type P = [number, number];
const far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The pieces of this square and the eight around it, in this square's metres: joined end to end, also across a sideways step. */
export function join(pieces: P[][]): P[][] {
  const L = pieces.filter(p => p.length > 1).map(p => p.slice()), dir = (p: P[], end: boolean): P => { const n = p.length, a = end ? p[n - 1] : p[0]; let b = a; for (let i = 1; i < n && far(a, b) < 2.5; i++) b = end ? p[n - 1 - i] : p[i]; const d = far(a, b) || 1; return [(a[0] - b[0]) / d, (a[1] - b[1]) / d]; };
  for (const most of [0.07, 4.5]) for (let i = 0; i < L.length; i++) for (let again = true; again;) {
    again = false; let best = most, bj = -1, flip = 0; for (let j = i + 1; j < L.length; j++) for (let k = 0; k < 4; k++) { const A = L[i], B = L[j], ea = k < 2, eb = k % 2 > 0, a = ea ? A[A.length - 1] : A[0], b = eb ? B[B.length - 1] : B[0]; if (Math.abs(a[0] - b[0]) > best || Math.abs(a[1] - b[1]) > best) continue; const d = far(a, b); if (d >= best) continue; if (most > 1) { const u = dir(A, ea), v = dir(B, eb), dx = b[0] - a[0], dz = b[1] - a[1]; if (u[0] * v[0] + u[1] * v[1] > -0.9 || dx * u[0] + dz * u[1] < -0.8 || Math.abs(dx * u[1] - dz * u[0]) > 1.8) continue; } best = d; bj = j; flip = k; }
    if (bj >= 0) { const A = L[i], B = L.splice(bj, 1)[0], ea = flip < 2, eb = flip % 2 > 0; if (!ea) A.reverse(); if (eb) B.reverse(); L[i] = [...A, ...(far(A[A.length - 1], B[0]) < 0.07 ? B.slice(1) : B)]; again = true; } }
  return L;
}
/** A point every metre. */
function even(p: P[]): P[] { const o: P[] = [p[0]]; let run = 1; for (let i = 1; i < p.length; i++) { const L = far(p[i - 1], p[i]); while (run <= L) { o.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * run / L, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * run / L]); run++; } run -= L; } if (far(o[o.length - 1], p[p.length - 1]) > 0.3) o.push(p[p.length - 1]); return o; }
/** Eased out. `side` says which way the tarmac lies from a point: towards it, one metre long. */
export function ease(line: P[], side: (x: number, z: number) => P | null): P[] {
  const p = even(line), n = p.length, R = 7, q = p.map(a => [a[0], a[1]] as P); let s = q; if (n < 5) return p;
  for (let turn = 0; turn < 5; turn++) {
    s = q.map((_, i) => { const r = Math.min(R, i, n - 1 - i); let x = 0, z = 0, w = 0; for (let k = -r; k <= r; k++) { const g = Math.exp(-k * k / (R * R * 0.32)); x += q[i + k][0] * g; z += q[i + k][1] * g; w += g; } return [x / w, z / w] as P; }); if (turn === 4) break;
    // where the easing took it over the edge, it is drawn further in
    for (let i = 1; i < n - 1; i++) { let d = 9, k = i; for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) { const e = far(s[i], p[j]); if (e < d) { d = e; k = j; } } if (d < 0.12) continue; const t = side(s[i][0], s[i][1]); if (!t) continue; const out = (p[k][0] - s[i][0]) * t[0] + (p[k][1] - s[i][1]) * t[1]; if (out > 0.1) { q[i][0] += t[0] * out; q[i][1] += t[1] * out; } }
  }
  return s;
}
/** The ribbon's strips inside a square `size` metres wide: from, to, and which way is across at each. */
export function strips(line: P[], size: number, f: (a: P, b: P, na: P, nb: P) => void) {
  const p: P[] = []; for (let i = 0; i < line.length; i++) { const a = p[p.length - 1], b = line[i], c = line[i + 1]; if (a && c && far(a, b) < 1.6 && Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) < 0.03) continue; p.push(b); }
  const n = p.length, N = p.map((_, i): P => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], d = far(a, b) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; });
  for (let i = 1; i < n; i++) { const a = p[i - 1], b = p[i]; let t0 = 0, t1 = 1; for (const k of [0, 1]) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (a[k] < 0 || a[k] >= size) t1 = -1; continue; } const u = -a[k] / d, v = (size - a[k]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t1 - t0 < 1e-4) continue; const at = (A: P, B: P, t: number): P => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; f(at(a, b, t0), at(a, b, t1), at(N[i - 1], N[i], t0), at(N[i - 1], N[i], t1)); }
}
